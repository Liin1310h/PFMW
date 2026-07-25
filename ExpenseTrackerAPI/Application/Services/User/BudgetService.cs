using System.Data;
using System.Globalization;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.Notifications;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

/// <summary>
/// Quản lý ngân sách thực tế theo tháng.
///
/// Quy tắc phân cấp:
///
/// I. Tạo ngân sách cha trước:
/// - Có thể không phân bổ cho con.
/// - Có thể phân bổ một phần hoặc toàn bộ.
/// - Tổng ngân sách con không được vượt ngân sách cha.
/// - Khi đã có ít nhất một con được phân bổ và chỉ còn
///   đúng một con chưa có ngân sách, con đó tự nhận
///   phần ngân sách còn lại.
///
/// II. Tạo ngân sách con trước:
/// - Nếu chưa đủ ngân sách cho tất cả con thì không tạo cha.
/// - Khi toàn bộ con đang hoạt động đều có ngân sách,
///   hệ thống tự tạo cha bằng tổng ngân sách các con.
/// </summary>
public class BudgetService : IBudgetService
{
    private readonly AppDbContext _context;
    private readonly INotificationService _notificationService;
    private readonly IPushNotificationService _pushNotificationService;
    private readonly ICurrencyService _currencyService;

    public BudgetService(
        AppDbContext context,
        INotificationService notificationService,
        IPushNotificationService pushNotificationService,
        ICurrencyService currencyService)
    {
        _context = context;
        _notificationService = notificationService;
        _pushNotificationService = pushNotificationService;
        _currencyService = currencyService;
    }

    /// <summary>
    /// Lấy ngân sách theo tháng.
    /// Các Budget còn thiếu được sinh từ DefaultBudget,
    /// trừ những nhánh đã được người dùng tùy chỉnh trong tháng.
    /// </summary>
    public async Task<List<BudgetResponseDto>> GetBudgets(
        string month,
        int userId)
    {
        ValidateUserId(userId);

        var periodStart = ParseMonth(month);

        await EnsureMonthlyBudgetsAsync(
            userId,
            periodStart);

        var budgets = await _context.Budgets
            .AsNoTracking()
            .Include(x => x.UserCategory)
            .Where(x =>
                x.UserCategory.UserId == userId &&
                x.PeriodStart == periodStart)
            .OrderBy(x =>
                x.UserCategory.ParentCategoryId != null)
            .ThenBy(x => x.UserCategory.SortOrder)
            .ThenBy(x => x.UserCategory.Name)
            .ToListAsync();

        var result = new List<BudgetResponseDto>();

        foreach (var budget in budgets)
        {
            var spent = await CalculateSpentAsync(
                userId,
                budget.UserCategoryId,
                periodStart,
                budget.Currency);

            var remaining =
                budget.Amount - spent;

            var percentage =
                budget.Amount > 0
                    ? spent / budget.Amount * 100
                    : 0;

            result.Add(new BudgetResponseDto
            {
                Id = budget.Id,

                UserCategoryId =
                    budget.UserCategoryId,

                CategoryName =
                    budget.UserCategory.Name,

                CategoryIcon =
                    budget.UserCategory.Icon,

                CategoryColor =
                    budget.UserCategory.Color,

                ParentCategoryId =
                    budget.UserCategory
                        .ParentCategoryId,

                Month =
                    budget.PeriodStart
                        .ToString("yyyy-MM"),

                Amount = budget.Amount,
                Spent = spent,
                Remaining = remaining,
                Percentage = percentage,

                Currency = budget.Currency,

                Source = budget.Source,

                AggregationMode =
                    budget.AggregationMode,

                IsAutoAllocated =
                    budget.IsAutoAllocated,

                IsCustomized =
                    budget.IsCustomized,

                CanEdit =
                    budget.AggregationMode !=
                    BudgetAggregationMode
                        .AggregateFromChildren,

                CanDelete =
                    budget.AggregationMode !=
                        BudgetAggregationMode
                            .AggregateFromChildren &&
                    !budget.IsAutoAllocated
            });
        }

        return result;
    }

    /// <summary>
    /// Tạo hoặc cập nhật ngân sách trong một tháng.
    ///
    /// Cùng UserCategoryId và PeriodStart sẽ được upsert.
    /// </summary>
    public async Task UpsertBudget(
        CreateBudgetDto dto,
        int userId)
    {
        ValidateUserId(userId);
        ValidateManualAmount(dto.Amount);

        var periodStart =
            ParseMonth(dto.Month);

        var currency =
            NormalizeCurrency(dto.Currency);

        await using var transaction =
            await _context.Database
                .BeginTransactionAsync(
                    IsolationLevel.Serializable);

        int resultBudgetId;
        int? parentCategoryId;

        try
        {
            var category =
                await GetValidBudgetCategoryAsync(
                    dto.UserCategoryId,
                    userId);

            Budget result;

            if (IsParentCategory(category))
            {
                result =
                    await UpsertManualParentAsync(
                        category,
                        dto.Amount,
                        currency,
                        periodStart,
                        dto.ChildAllocations);
            }
            else
            {
                result =
                    await UpsertIndividualCategoryAsync(
                        category,
                        dto.Amount,
                        currency,
                        periodStart,
                        userId);
            }

            await _context.SaveChangesAsync();

            resultBudgetId = result.Id;
            parentCategoryId =
                category.ParentCategoryId;

            await transaction.CommitAsync();
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }

        await CheckBudgetAlertByBudgetAsync(
            resultBudgetId);

        if (parentCategoryId.HasValue)
        {
            var parentBudgetId =
                await _context.Budgets
                    .AsNoTracking()
                    .Where(x =>
                        x.UserCategoryId ==
                            parentCategoryId.Value &&
                        x.PeriodStart ==
                            periodStart)
                    .Select(x => (int?)x.Id)
                    .FirstOrDefaultAsync();

            if (parentBudgetId.HasValue)
            {
                await CheckBudgetAlertByBudgetAsync(
                    parentBudgetId.Value);
            }
        }
    }

    /// <summary>
    /// Sinh Budget tháng từ DefaultBudget đang có hiệu lực.
    ///
    /// Nếu một nhánh đã có Budget thủ công hoặc Budget đã
    /// tùy chỉnh trong tháng, không tự chèn thêm cấu hình mặc định
    /// còn thiếu vào nhánh đó.
    /// </summary>
    public async Task EnsureMonthlyBudgetsAsync(
        int userId,
        DateOnly periodStart)
    {
        ValidateUserId(userId);

        periodStart =
            NormalizePeriodStart(periodStart);

        await using var transaction =
            await _context.Database
                .BeginTransactionAsync(
                    IsolationLevel.Serializable);

        try
        {
            var defaultBudgets =
                await _context.DefaultBudgets
                    .AsNoTracking()
                    .Include(x => x.UserCategory)
                    .Where(x =>
                        x.UserCategory.UserId ==
                            userId &&
                        !x.UserCategory.IsArchived &&
                        x.UserCategory.Type ==
                            CategoryType.Expense &&
                        x.EffectiveFromMonth <=
                            periodStart &&
                        (
                            x.EffectiveToMonth == null ||
                            x.EffectiveToMonth >=
                                periodStart
                        ))
                    .OrderBy(x =>
                        x.UserCategory
                            .ParentCategoryId != null)
                    .ThenBy(x =>
                        x.UserCategory.SortOrder)
                    .ToListAsync();

            var duplicatedRules =
                defaultBudgets
                    .GroupBy(x =>
                        x.UserCategoryId)
                    .FirstOrDefault(group =>
                        group.Count() > 1);

            if (duplicatedRules != null)
            {
                throw new InvalidOperationException(
                    $"Danh mục " +
                    $"{duplicatedRules.Key} có nhiều " +
                    "DefaultBudget cùng hiệu lực.");
            }

            var existingBudgets =
                await _context.Budgets
                    .Include(x => x.UserCategory)
                    .Where(x =>
                        x.UserCategory.UserId ==
                            userId &&
                        x.PeriodStart ==
                            periodStart)
                    .ToListAsync();

            var existingByCategory =
                existingBudgets.ToDictionary(
                    x => x.UserCategoryId);

            /*
             * Một Budget thủ công hoặc đã tùy chỉnh được xem
             * là người dùng đã ghi đè toàn bộ nhánh trong tháng.
             */
            var overriddenRootIds =
                existingBudgets
                    .Where(x =>
                        x.Source ==
                            BudgetSource.Manual ||
                        x.IsCustomized)
                    .Select(x =>
                        GetRootCategoryId(
                            x.UserCategory))
                    .ToHashSet();

            foreach (var defaultBudget
                     in defaultBudgets)
            {
                if (existingByCategory.ContainsKey(
                        defaultBudget
                            .UserCategoryId))
                {
                    continue;
                }

                var rootId =
                    GetRootCategoryId(
                        defaultBudget.UserCategory);

                if (overriddenRootIds.Contains(
                        rootId))
                {
                    continue;
                }

                var budget = new Budget
                {
                    UserCategoryId =
                        defaultBudget
                            .UserCategoryId,

                    PeriodStart =
                        periodStart,

                    Amount =
                        defaultBudget.Amount,

                    Currency =
                        NormalizeCurrency(
                            defaultBudget.Currency),

                    Source =
                        BudgetSource.DefaultBudget,

                    AggregationMode =
                        defaultBudget
                            .AggregationMode,

                    IsAutoAllocated =
                        defaultBudget
                            .IsAutoAllocated,

                    IsCustomized = false,

                    CreatedAt =
                        DateTime.UtcNow,

                    UpdatedAt = null
                };

                _context.Budgets.Add(
                    budget);

                existingByCategory[
                    budget.UserCategoryId] =
                    budget;
            }

            await _context.SaveChangesAsync();

            /*
             * Không cân bằng lại ở đây.
             * Cấu trúc cha-con đã được DefaultBudgetService chuẩn hóa.
             * Việc chỉ sao chép nguyên trạng giúp GET không biến
             * Budget mặc định thành Budget tùy chỉnh.
             */
            await transaction.CommitAsync();
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }
    }

    /// <summary>
    /// Xóa ngân sách.
    ///
    /// Budget sinh từ DefaultBudget được đặt Amount = 0
    /// và IsCustomized = true để không tự sinh lại trong tháng.
    /// </summary>
    public async Task DeleteBudget(
        int id,
        int userId)
    {
        ValidateUserId(userId);

        await using var transaction =
            await _context.Database
                .BeginTransactionAsync(
                    IsolationLevel.Serializable);

        try
        {
            var target =
                await _context.Budgets
                    .Include(x => x.UserCategory)
                    .ThenInclude(x => x.Children)
                    .FirstOrDefaultAsync(x =>
                        x.Id == id &&
                        x.UserCategory.UserId ==
                            userId);

            if (target == null)
            {
                throw new KeyNotFoundException(
                    "Không tìm thấy ngân sách.");
            }

            if (target.AggregationMode ==
                BudgetAggregationMode
                    .AggregateFromChildren)
            {
                throw new InvalidOperationException(
                    "Không thể xóa trực tiếp ngân sách cha tổng hợp. " +
                    "Hãy sửa hoặc xóa ngân sách của danh mục con.");
            }

            if (target.IsAutoAllocated)
            {
                throw new InvalidOperationException(
                    "Không thể xóa trực tiếp ngân sách con tự phân bổ. " +
                    "Hãy cập nhật phân bổ từ ngân sách cha.");
            }

            var category =
                target.UserCategory;

            var periodStart =
                target.PeriodStart;

            if (IsParentCategory(category))
            {
                await DeleteManualParentAsync(
                    target,
                    category);
            }
            else if (
                category.ParentCategoryId
                    .HasValue)
            {
                var parent =
                    await GetParentAsync(
                        category
                            .ParentCategoryId
                            .Value,
                        userId);

                await RemoveOrDisableBudgetAsync(
                    target);

                await _context.SaveChangesAsync();

                await SynchronizeParentAfterChildChangeAsync(
                    parent,
                    periodStart);
            }
            else
            {
                await RemoveOrDisableBudgetAsync(
                    target);
            }

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }
    }

    /// <summary>
    /// Kiểm tra cảnh báo sau khi giao dịch chi thay đổi.
    ///
    /// Với giao dịch thuộc danh mục con:
    /// - kiểm tra Budget con nếu có;
    /// - đồng thời kiểm tra Budget cha nếu có.
    ///
    /// Con không có Budget riêng chỉ bị cảnh báo theo cha.
    /// </summary>
    public async Task CheckBudgetAlertAsync(
        int userId,
        int? userCategoryId,
        DateTime transactionDate)
    {
        if (!userCategoryId.HasValue)
        {
            return;
        }

        var periodStart =
            GetBudgetPeriodStart(
                transactionDate);

        await EnsureMonthlyBudgetsAsync(
            userId,
            periodStart);

        var category =
            await _context.UserCategories
                .AsNoTracking()
                .FirstOrDefaultAsync(x =>
                    x.Id ==
                        userCategoryId.Value &&
                    x.UserId == userId);

        if (category == null)
        {
            return;
        }

        var candidateIds =
            new List<int>
            {
                category.Id
            };

        if (category.ParentCategoryId
            .HasValue)
        {
            candidateIds.Add(
                category.ParentCategoryId
                    .Value);
        }

        var budgets =
            await _context.Budgets
                .AsNoTracking()
                .Include(x => x.UserCategory)
                .Where(x =>
                    x.PeriodStart ==
                        periodStart &&
                    candidateIds.Contains(
                        x.UserCategoryId) &&
                    x.Amount > 0)
                .OrderByDescending(x =>
                    x.UserCategoryId ==
                        category.Id)
                .ToListAsync();

        foreach (var budget in budgets)
        {
            await CheckBudgetAlertCoreAsync(
                budget);
        }
    }

    private async Task<Budget>
        UpsertManualParentAsync(
            UserCategory parentCategory,
            decimal amount,
            string currency,
            DateOnly periodStart,
            IReadOnlyCollection<
                BudgetChildAllocationDto>?
                childAllocations)
    {
        var parentBudget =
            await UpsertBudgetCoreAsync(
                parentCategory,
                amount,
                currency,
                periodStart,
                BudgetAggregationMode
                    .ManualParent,
                isAutoAllocated: false,
                sourceForNew:
                    BudgetSource.Manual,
                markCustomized: true,
                allowZeroAmount: false);

        await _context.SaveChangesAsync();

        if (childAllocations != null)
        {
            await ReplaceChildAllocationsAsync(
                parentBudget,
                parentCategory,
                childAllocations);
        }
        else
        {
            await RebalanceManualParentAsync(
                parentBudget,
                parentCategory);
        }

        return parentBudget;
    }

    private async Task<Budget>
        UpsertIndividualCategoryAsync(
            UserCategory category,
            decimal amount,
            string currency,
            DateOnly periodStart,
            int userId)
    {
        UserCategory? parentCategory = null;

        if (category.ParentCategoryId
            .HasValue)
        {
            parentCategory =
                await GetParentAsync(
                    category
                        .ParentCategoryId
                        .Value,
                    userId);

            var parentBudget =
                await _context.Budgets
                    .FirstOrDefaultAsync(x =>
                        x.UserCategoryId ==
                            parentCategory.Id &&
                        x.PeriodStart ==
                            periodStart);

            if (parentBudget?
                    .AggregationMode ==
                BudgetAggregationMode
                    .ManualParent)
            {
                if (!string.Equals(
                        parentBudget.Currency,
                        currency,
                        StringComparison
                            .OrdinalIgnoreCase))
                {
                    throw new InvalidOperationException(
                        "Ngân sách con phải dùng cùng " +
                        "loại tiền với ngân sách cha.");
                }

                currency =
                    parentBudget.Currency;
            }
        }

        var item =
            await UpsertBudgetCoreAsync(
                category,
                amount,
                currency,
                periodStart,
                BudgetAggregationMode
                    .Individual,
                isAutoAllocated: false,
                sourceForNew:
                    BudgetSource.Manual,
                markCustomized: true,
                allowZeroAmount: false);

        await _context.SaveChangesAsync();

        if (parentCategory != null)
        {
            await SynchronizeParentAfterChildChangeAsync(
                parentCategory,
                periodStart);
        }

        return item;
    }

    private async Task
        ReplaceChildAllocationsAsync(
            Budget parentBudget,
            UserCategory parentCategory,
            IReadOnlyCollection<
                BudgetChildAllocationDto>
                allocations)
    {
        var activeChildren =
            GetActiveChildren(
                parentCategory);

        var childMap =
            activeChildren.ToDictionary(
                x => x.Id);

        var duplicatedChild =
            allocations
                .GroupBy(x =>
                    x.UserCategoryId)
                .FirstOrDefault(group =>
                    group.Count() > 1);

        if (duplicatedChild != null)
        {
            throw new ArgumentException(
                $"Danh mục con " +
                $"{duplicatedChild.Key} được " +
                "phân bổ nhiều lần.");
        }

        foreach (var allocation
                 in allocations)
        {
            if (!childMap.ContainsKey(
                    allocation
                        .UserCategoryId))
            {
                throw new ArgumentException(
                    "Một hoặc nhiều danh mục " +
                    "phân bổ không thuộc danh mục cha.");
            }

            ValidateManualAmount(
                allocation.Amount);
        }

        var allocationTotal =
            allocations.Sum(x =>
                x.Amount);

        if (allocationTotal >
            parentBudget.Amount)
        {
            throw new InvalidOperationException("Tổng ngân sách con không được vượt ngân sách cha.");
        }

        var childIds =
            activeChildren
                .Select(x => x.Id)
                .ToList();

        var oldChildBudgets =
            await _context.Budgets
                .Where(x =>
                    childIds.Contains(
                        x.UserCategoryId) &&
                    x.PeriodStart ==
                        parentBudget.PeriodStart)
                .ToListAsync();

        _context.Budgets.RemoveRange(
            oldChildBudgets);

        await _context.SaveChangesAsync();

        foreach (var allocation
                 in allocations)
        {
            var childCategory =
                childMap[
                    allocation.UserCategoryId];

            await UpsertBudgetCoreAsync(
                childCategory,
                allocation.Amount,
                parentBudget.Currency,
                parentBudget.PeriodStart,
                BudgetAggregationMode
                    .Individual,
                isAutoAllocated: false,
                sourceForNew:
                    BudgetSource.Manual,
                markCustomized: true,
                allowZeroAmount: false);
        }

        await _context.SaveChangesAsync();

        await RebalanceManualParentAsync(
            parentBudget,
            parentCategory);
    }

    /// <summary>
    /// Với cha thủ công, xóa phân bổ tự động cũ rồi tính lại.
    ///
    /// Chỉ tự chia phần còn lại khi:
    /// - đã có ít nhất một con được phân bổ thủ công;
    /// - chỉ còn đúng một con chưa có Budget dương.
    /// </summary>
    private async Task RebalanceManualParentAsync(
        Budget parentBudget,
        UserCategory parentCategory)
    {
        if (parentBudget.AggregationMode !=
            BudgetAggregationMode
                .ManualParent)
        {
            return;
        }

        var activeChildren =
            GetActiveChildren(
                parentCategory);

        var childIds =
            activeChildren
                .Select(x => x.Id)
                .ToList();

        if (childIds.Count == 0)
        {
            return;
        }

        var childBudgets =
            await _context.Budgets
                .Where(x =>
                    childIds.Contains(
                        x.UserCategoryId) &&
                    x.PeriodStart ==
                        parentBudget.PeriodStart)
                .ToListAsync();

        var autoAllocated =
            childBudgets
                .Where(x =>
                    x.IsAutoAllocated)
                .ToList();

        if (autoAllocated.Count > 0)
        {
            _context.Budgets.RemoveRange(
                autoAllocated);

            await _context.SaveChangesAsync();

            childBudgets =
                childBudgets
                    .Where(x =>
                        !x.IsAutoAllocated)
                    .ToList();
        }

        var manualChildren =
            childBudgets
                .Where(x => x.Amount > 0)
                .ToList();

        if (manualChildren.Any(x =>
                !string.Equals(
                    x.Currency,
                    parentBudget.Currency,
                    StringComparison
                        .OrdinalIgnoreCase)))
        {
            throw new InvalidOperationException(
                "Các ngân sách con phải dùng " +
                "cùng loại tiền với ngân sách cha.");
        }

        var manualTotal =
            manualChildren.Sum(x =>
                x.Amount);

        if (manualTotal >
            parentBudget.Amount)
        {
            throw new InvalidOperationException(
                "Tổng ngân sách con không được " +
                "vượt ngân sách cha.");
        }

        var allocatedIds =
            manualChildren
                .Select(x =>
                    x.UserCategoryId)
                .ToHashSet();

        var missingChildren =
            activeChildren
                .Where(x =>
                    !allocatedIds.Contains(
                        x.Id))
                .ToList();

        if (manualChildren.Count == 0 ||
            missingChildren.Count != 1)
        {
            return;
        }

        var remainingAmount =
            parentBudget.Amount -
            manualTotal;

        await UpsertBudgetCoreAsync(
            missingChildren[0],
            remainingAmount,
            parentBudget.Currency,
            parentBudget.PeriodStart,
            BudgetAggregationMode
                .Individual,
            isAutoAllocated: true,
            sourceForNew:
                BudgetSource.Manual,
            markCustomized: true,
            allowZeroAmount: true);

        await _context.SaveChangesAsync();
    }

    private async Task
        SynchronizeParentAfterChildChangeAsync(
            UserCategory parentCategory,
            DateOnly periodStart)
    {
        var parentBudget =
            await _context.Budgets
                .FirstOrDefaultAsync(x =>
                    x.UserCategoryId ==
                        parentCategory.Id &&
                    x.PeriodStart ==
                        periodStart);

        if (parentBudget?
                .AggregationMode ==
            BudgetAggregationMode
                .ManualParent)
        {
            await RebalanceManualParentAsync(
                parentBudget,
                parentCategory);

            return;
        }

        await RebuildAggregateParentAsync(
            parentCategory,
            periodStart);
    }

    /// <summary>
    /// Tạo cha tổng hợp khi toàn bộ con đang hoạt động
    /// đều có Budget dương, cùng loại tiền.
    ///
    /// Khi thiếu một con, cha tổng hợp bị xóa.
    /// </summary>
    private async Task RebuildAggregateParentAsync(
        UserCategory parentCategory,
        DateOnly periodStart)
    {
        var activeChildren =
            GetActiveChildren(
                parentCategory);

        var childIds =
            activeChildren
                .Select(x => x.Id)
                .ToList();

        var existingParent =
            await _context.Budgets
                .FirstOrDefaultAsync(x =>
                    x.UserCategoryId ==
                        parentCategory.Id &&
                    x.PeriodStart ==
                        periodStart);

        if (childIds.Count == 0)
        {
            if (existingParent?
                    .AggregationMode ==
                BudgetAggregationMode
                    .AggregateFromChildren)
            {
                _context.Budgets.Remove(
                    existingParent);
            }

            return;
        }

        var childBudgets =
            await _context.Budgets
                .Where(x =>
                    childIds.Contains(
                        x.UserCategoryId) &&
                    x.PeriodStart ==
                        periodStart &&
                    x.Amount > 0)
                .ToListAsync();

        var coveredChildCount =
            childBudgets
                .Select(x =>
                    x.UserCategoryId)
                .Distinct()
                .Count();

        if (coveredChildCount !=
            childIds.Count)
        {
            if (existingParent?
                    .AggregationMode ==
                BudgetAggregationMode
                    .AggregateFromChildren)
            {
                _context.Budgets.Remove(
                    existingParent);
            }

            return;
        }

        var currencies =
            childBudgets
                .Select(x =>
                    NormalizeCurrency(
                        x.Currency))
                .Distinct(
                    StringComparer
                        .OrdinalIgnoreCase)
                .ToList();

        if (currencies.Count != 1)
        {
            throw new InvalidOperationException(
                "Tất cả ngân sách con phải " +
                "dùng cùng loại tiền để tổng hợp cha.");
        }

        if (existingParent?
                .AggregationMode ==
            BudgetAggregationMode
                .ManualParent)
        {
            await RebalanceManualParentAsync(
                existingParent,
                parentCategory);

            return;
        }

        await UpsertBudgetCoreAsync(
            parentCategory,
            childBudgets.Sum(x =>
                x.Amount),
            currencies[0],
            periodStart,
            BudgetAggregationMode
                .AggregateFromChildren,
            isAutoAllocated: false,
            sourceForNew:
                BudgetSource.Manual,
            markCustomized: true,
            allowZeroAmount: true);

        await _context.SaveChangesAsync();
    }

    private async Task<Budget>
        UpsertBudgetCoreAsync(
            UserCategory category,
            decimal amount,
            string currency,
            DateOnly periodStart,
            BudgetAggregationMode
                aggregationMode,
            bool isAutoAllocated,
            BudgetSource sourceForNew,
            bool markCustomized,
            bool allowZeroAmount)
    {
        if (allowZeroAmount)
        {
            if (amount < 0)
            {
                throw new ArgumentException(
                    "Ngân sách không được nhỏ hơn 0.");
            }
        }
        else
        {
            ValidateManualAmount(amount);
        }

        var existing =
            await _context.Budgets
                .FirstOrDefaultAsync(x =>
                    x.UserCategoryId ==
                        category.Id &&
                    x.PeriodStart ==
                        periodStart);

        if (existing != null)
        {
            var changed =
                existing.Amount != amount ||
                !string.Equals(
                    existing.Currency,
                    currency,
                    StringComparison
                        .OrdinalIgnoreCase) ||
                existing.AggregationMode !=
                    aggregationMode ||
                existing.IsAutoAllocated !=
                    isAutoAllocated;

            existing.Amount = amount;
            existing.Currency = currency;

            existing.AggregationMode =
                aggregationMode;

            existing.IsAutoAllocated =
                isAutoAllocated;

            if (changed &&
                markCustomized &&
                existing.Source ==
                    BudgetSource.DefaultBudget)
            {
                existing.IsCustomized =
                    true;
            }

            existing.UpdatedAt =
                DateTime.UtcNow;

            return existing;
        }

        var item = new Budget
        {
            UserCategoryId =
                category.Id,

            UserCategory =
                category,

            PeriodStart =
                periodStart,

            Amount = amount,
            Currency = currency,

            Source =
                sourceForNew,

            AggregationMode =
                aggregationMode,

            IsAutoAllocated =
                isAutoAllocated,

            IsCustomized = false,

            CreatedAt =
                DateTime.UtcNow,

            UpdatedAt = null
        };

        _context.Budgets.Add(item);

        return item;
    }

    private async Task DeleteManualParentAsync(
        Budget parentBudget,
        UserCategory parentCategory)
    {
        var childIds =
            GetActiveChildren(
                    parentCategory)
                .Select(x => x.Id)
                .ToList();

        var autoAllocatedChildren =
            await _context.Budgets
                .Where(x =>
                    childIds.Contains(
                        x.UserCategoryId) &&
                    x.PeriodStart ==
                        parentBudget.PeriodStart &&
                    x.IsAutoAllocated)
                .ToListAsync();

        _context.Budgets.RemoveRange(
            autoAllocatedChildren);

        var wasDefaultGenerated =
            parentBudget.Source ==
                BudgetSource.DefaultBudget;

        await RemoveOrDisableBudgetAsync(
            parentBudget);

        await _context.SaveChangesAsync();

        /*
         * Budget mặc định bị xóa được giữ Amount = 0
         * để ghi nhận việc tắt riêng trong tháng.
         * Không tự tạo lại cha tổng hợp ngay trong trường hợp này.
         */
        if (!wasDefaultGenerated)
        {
            await RebuildAggregateParentAsync(
                parentCategory,
                parentBudget.PeriodStart);
        }
    }

    private Task RemoveOrDisableBudgetAsync(
        Budget budget)
    {
        if (budget.Source ==
            BudgetSource.DefaultBudget)
        {
            budget.Amount = 0;
            budget.IsCustomized = true;
            budget.IsAutoAllocated = false;
            budget.UpdatedAt =
                DateTime.UtcNow;

            return Task.CompletedTask;
        }

        _context.Budgets.Remove(
            budget);

        return Task.CompletedTask;
    }

    private async Task CheckBudgetAlertByBudgetAsync(
        int budgetId)
    {
        var budget =
            await _context.Budgets
                .AsNoTracking()
                .Include(x =>
                    x.UserCategory)
                .FirstOrDefaultAsync(x =>
                    x.Id == budgetId);

        if (budget == null)
        {
            return;
        }

        await CheckBudgetAlertCoreAsync(
            budget);
    }

    private async Task CheckBudgetAlertCoreAsync(Budget budget)
    {
        if (budget.Amount <= 0)
        {
            return;
        }

        var userId =
            budget.UserCategory.UserId;

        var spent =
            await CalculateSpentAsync(
                userId,
                budget.UserCategoryId,
                budget.PeriodStart,
                budget.Currency);

        var percent =
            spent / budget.Amount * 100;

        var month =
            budget.PeriodStart
                .ToString("yyyy-MM");

        if (percent >= 100)
        {
            await CreateBudgetNotificationOnceAsync(
                userId,
                budget.Id,
                month,
                "budget_over",
                "Vượt ngân sách",
                $"Danh mục " +
                $"{budget.UserCategory.Name} " +
                $"đã vượt ngân sách tháng " +
                $"{month}.");

            return;
        }

        if (percent >= 80)
        {
            await CreateBudgetNotificationOnceAsync(
                userId,
                budget.Id,
                month,
                "budget_warning",
                "Sắp vượt ngân sách",
                $"Danh mục " +
                $"{budget.UserCategory.Name} " +
                $"đã dùng {percent:N0}% ngân sách " +
                $"tháng {month}.");
        }
    }

    private async Task CreateBudgetNotificationOnceAsync(
            int userId,
            int budgetId,
            string month,
            string type,
            string title,
            string message)
    {
        var key =
            $"{type}:{budgetId}:{month}";

        var existed =
            await _context.Notifications
                .AnyAsync(x =>
                    x.UserId == userId &&
                    x.Type == type &&
                    x.ReferenceKey == key);

        if (existed)
        {
            return;
        }

        await _notificationService.CreateAsync(
            userId,
            title,
            message,
            type,
            redirectUrl: "/budget",
            referenceKey: key);

        await _pushNotificationService
            .SendToUserAsync(
                userId,
                title,
                message,
                "/budget");
    }

    /// <summary>
    /// Budget cha bao gồm giao dịch trực tiếp của cha
    /// và toàn bộ giao dịch thuộc các danh mục con.
    ///
    /// Budget con chỉ bao gồm giao dịch của chính con đó.
    /// </summary>
    private async Task<decimal> CalculateSpentAsync(
            int userId,
            int budgetCategoryId,
            DateOnly periodStart,
            string budgetCurrency)
    {
        var categoryIds =
            await GetBudgetCategoryScopeIdsAsync(
                budgetCategoryId,
                userId);

        var (startUtc, endUtc) =
            GetUtcRangeFromBudgetMonth(
                periodStart);

        var transactions =
            await _context.Transactions
                .AsNoTracking()
                .Where(x =>
                    x.UserId == userId &&
                    x.Type ==
                        TransactionType.Expense &&
                    x.UserCategoryId.HasValue &&
                    categoryIds.Contains(
                        x.UserCategoryId.Value) &&
                    x.TransactionDate >=
                        startUtc &&
                    x.TransactionDate <
                        endUtc)
                .Select(x => new
                {
                    x.Amount,
                    x.Currency,
                    x.ConvertedAmount,
                    x.ConvertedCurrency
                })
                .ToListAsync();

        decimal total = 0;

        foreach (var transaction
                 in transactions)
        {
            total +=
                await GetAmountInBudgetCurrencyAsync(
                    transaction.Amount,
                    transaction.Currency,
                    transaction.ConvertedAmount,
                    transaction.ConvertedCurrency,
                    budgetCurrency);
        }

        return total;
    }

    private async Task<List<int>>
        GetBudgetCategoryScopeIdsAsync(
            int userCategoryId,
            int userId)
    {
        var category =
            await _context.UserCategories
                .AsNoTracking()
                .Include(x => x.Children)
                .FirstOrDefaultAsync(x =>
                    x.Id == userCategoryId &&
                    x.UserId == userId);

        if (category == null)
        {
            throw new KeyNotFoundException(
                "Danh mục ngân sách không tồn tại.");
        }

        var ids = new List<int>
        {
            category.Id
        };

        if (category.ParentCategoryId ==
            null)
        {
            ids.AddRange(
                category.Children
                    .Where(x =>
                        !x.IsArchived)
                    .Select(x => x.Id));
        }

        return ids;
    }

    private async Task<decimal>
        GetAmountInBudgetCurrencyAsync(
            decimal amount,
            string transactionCurrency,
            decimal? convertedAmount,
            string? convertedCurrency,
            string budgetCurrency)
    {
        var sourceCurrency =
            NormalizeCurrency(
                transactionCurrency);

        var targetCurrency =
            NormalizeCurrency(
                budgetCurrency);

        if (string.Equals(
                sourceCurrency,
                targetCurrency,
                StringComparison
                    .OrdinalIgnoreCase))
        {
            return amount;
        }

        if (convertedAmount.HasValue &&
            string.Equals(
                convertedCurrency,
                targetCurrency,
                StringComparison
                    .OrdinalIgnoreCase))
        {
            return convertedAmount.Value;
        }

        return await _currencyService
            .ConvertAsync(
                amount,
                sourceCurrency,
                targetCurrency);
    }

    private async Task<UserCategory>
        GetValidBudgetCategoryAsync(
            int userCategoryId,
            int userId)
    {
        var category =
            await _context.UserCategories
                .Include(x => x.Children)
                .FirstOrDefaultAsync(x =>
                    x.Id == userCategoryId &&
                    x.UserId == userId);

        if (category == null)
        {
            throw new KeyNotFoundException(
                "Danh mục không tồn tại hoặc " +
                "không thuộc người dùng.");
        }

        if (category.IsArchived)
        {
            throw new InvalidOperationException(
                "Không thể đặt ngân sách cho " +
                "danh mục đã lưu trữ.");
        }

        if (category.Type !=
            CategoryType.Expense)
        {
            throw new InvalidOperationException(
                "Chỉ có thể đặt ngân sách " +
                "cho danh mục chi.");
        }

        return category;
    }

    private async Task<UserCategory>
        GetParentAsync(
            int parentCategoryId,
            int userId)
    {
        var parent =
            await _context.UserCategories
                .Include(x => x.Children)
                .FirstOrDefaultAsync(x =>
                    x.Id == parentCategoryId &&
                    x.UserId == userId);

        if (parent == null)
        {
            throw new KeyNotFoundException(
                "Không tìm thấy danh mục cha.");
        }

        return parent;
    }

    private static bool IsParentCategory(
        UserCategory category)
    {
        return category.ParentCategoryId ==
                   null &&
               GetActiveChildren(category)
                   .Count > 0;
    }

    private static List<UserCategory>
        GetActiveChildren(
            UserCategory parentCategory)
    {
        return parentCategory.Children
            .Where(x =>
                !x.IsArchived &&
                x.Type ==
                    CategoryType.Expense)
            .OrderBy(x =>
                x.SortOrder)
            .ThenBy(x =>
                x.Name)
            .ToList();
    }

    private static int GetRootCategoryId(
        UserCategory category)
    {
        return category.ParentCategoryId ??
               category.Id;
    }

    private static void ValidateManualAmount(
        decimal amount)
    {
        if (amount <= 0)
        {
            throw new ArgumentException(
                "Ngân sách phải lớn hơn 0.");
        }
    }

    private static void ValidateUserId(
        int userId)
    {
        if (userId <= 0)
        {
            throw new UnauthorizedAccessException(
                "Không xác định được người dùng.");
        }
    }

    private static string NormalizeCurrency(string? currency)
    {
        var normalized =
            string.IsNullOrWhiteSpace(currency)
                ? "VND"
                : currency.Trim()
                    .ToUpperInvariant();

        if (normalized.Length > 10)
        {
            throw new ArgumentException(
                "Mã tiền tệ không được " +
                "vượt quá 10 ký tự.");
        }

        return normalized;
    }

    private static DateOnly ParseMonth(
        string month)
    {
        if (string.IsNullOrWhiteSpace(month) ||
            !DateOnly.TryParseExact(
                $"{month.Trim()}-01",
                "yyyy-MM-dd",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var periodStart))
        {
            throw new ArgumentException(
                "Tháng ngân sách phải có " +
                "định dạng yyyy-MM.");
        }

        return periodStart;
    }

    private static DateOnly NormalizePeriodStart(
        DateOnly value)
    {
        return new DateOnly(
            value.Year,
            value.Month,
            1);
    }

    private static DateOnly GetBudgetPeriodStart(DateTime transactionDate)
    {
        var utcDate =
            transactionDate.Kind switch
            {
                DateTimeKind.Utc =>
                    transactionDate,

                DateTimeKind.Local =>
                    transactionDate
                        .ToUniversalTime(),

                _ => DateTime.SpecifyKind(
                    transactionDate,
                    DateTimeKind.Utc)
            };

        var localDate =
            TimeZoneInfo.ConvertTimeFromUtc(
                utcDate,
                GetVietnamTimeZone());

        return new DateOnly(
            localDate.Year,
            localDate.Month,
            1);
    }

    private static (
        DateTime StartUtc,
        DateTime EndUtc)
        GetUtcRangeFromBudgetMonth(
            DateOnly periodStart)
    {
        periodStart =
            NormalizePeriodStart(
                periodStart);

        var localStart =
            periodStart.ToDateTime(
                TimeOnly.MinValue,
                DateTimeKind.Unspecified);

        var localEnd =
            periodStart
                .AddMonths(1)
                .ToDateTime(
                    TimeOnly.MinValue,
                    DateTimeKind.Unspecified);

        var timeZone =
            GetVietnamTimeZone();

        return (
            TimeZoneInfo.ConvertTimeToUtc(
                localStart,
                timeZone),

            TimeZoneInfo.ConvertTimeToUtc(
                localEnd,
                timeZone)
        );
    }

    private static TimeZoneInfo
        GetVietnamTimeZone()
    {
        try
        {
            return TimeZoneInfo
                .FindSystemTimeZoneById(
                    "Asia/Ho_Chi_Minh");
        }
        catch
        {
            return TimeZoneInfo
                .FindSystemTimeZoneById(
                    "SE Asia Standard Time");
        }
    }
}