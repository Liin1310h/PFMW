using System.Data;
using System.Globalization;
using ExpenseTrackerAPI.Application.DTOs.Budget;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

/// <summary>
/// Quản lý cấu hình ngân sách mặc định theo thời gian.
///
/// Quy tắc phân cấp:
///
/// I. Tạo ngân sách cha trước:
/// - Có thể không phân bổ cho danh mục con.
/// - Có thể phân bổ một phần hoặc toàn bộ.
/// - Tổng ngân sách con không được vượt ngân sách cha.
/// - Khi đã có ít nhất một phân bổ con và chỉ còn đúng
///   một con chưa được phân bổ, con đó tự nhận phần còn lại.
///
/// II. Tạo ngân sách con trước:
/// - Nếu chưa đủ ngân sách cho tất cả con thì không tạo cha.
/// - Khi tất cả con đang hoạt động có ngân sách cùng kỳ,
///   cùng loại tiền, hệ thống tự tạo cha bằng tổng các con.
/// </summary>
public class DefaultBudgetService : IDefaultBudgetService
{
    private readonly AppDbContext _context;

    public DefaultBudgetService(AppDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<DefaultBudgetResponseDto>>
        GetDefaultBudgetsAsync(int userId)
    {
        ValidateUserId(userId);

        var items = await _context.DefaultBudgets
            .AsNoTracking()
            .Include(x => x.UserCategory)
            .Where(x => x.UserCategory.UserId == userId)
            .OrderBy(x => x.UserCategory.SortOrder)
            .ThenBy(x => x.UserCategory.Name)
            .ThenByDescending(x => x.EffectiveFromMonth)
            .ToListAsync();

        return items
            .Select(MapToResponse)
            .ToList();
    }

    public async Task<DefaultBudgetResponseDto>
        CreateDefaultBudgetAsync(
            CreateDefaultBudgetRequest request,
            int userId)
    {
        ValidateUserId(userId);
        ValidateManualAmount(request.Amount);

        var effectiveFrom = ParseMonth(
            request.EffectiveFromMonth,
            "Tháng bắt đầu");

        var requestedEffectiveTo = ParseNullableMonth(
            request.EffectiveToMonth,
            "Tháng kết thúc");

        ValidatePeriod(
            effectiveFrom,
            requestedEffectiveTo);

        var currency = NormalizeCurrency(
            request.Currency);

        await using var transaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable);

        try
        {
            var category = await GetValidCategoryAsync(
                request.UserCategoryId,
                userId);

            DefaultBudget result;

            if (IsParentCategory(category))
            {
                result = await UpsertManualParentAsync(
                    category,
                    request.Amount,
                    currency,
                    effectiveFrom,
                    requestedEffectiveTo,
                    request.ChildAllocations);
            }
            else
            {
                result = await UpsertIndividualCategoryAsync(
                    category,
                    request.Amount,
                    currency,
                    effectiveFrom,
                    requestedEffectiveTo,
                    userId);
            }

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();

            return MapToResponse(
                result,
                category);
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }
    }

    public async Task<DefaultBudgetResponseDto>
        UpdateDefaultBudgetAsync(
            int id,
            UpdateDefaultBudgetRequest request,
            int userId)
    {
        ValidateUserId(userId);
        ValidateManualAmount(request.Amount);

        var requestedEffectiveTo = ParseNullableMonth(
            request.EffectiveToMonth,
            "Tháng kết thúc");

        var currency = NormalizeCurrency(
            request.Currency);

        await using var transaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable);

        try
        {
            var target = await _context.DefaultBudgets
                .Include(x => x.UserCategory)
                .ThenInclude(x => x.Children)
                .FirstOrDefaultAsync(x =>
                    x.Id == id &&
                    x.UserCategory.UserId == userId);

            if (target == null)
            {
                throw new KeyNotFoundException(
                    "Không tìm thấy ngân sách mặc định.");
            }

            if (target.UserCategory.IsArchived)
            {
                throw new InvalidOperationException(
                    "Không thể cập nhật ngân sách mặc định " +
                    "của danh mục đã lưu trữ.");
            }

            if (target.AggregationMode ==
                BudgetAggregationMode.AggregateFromChildren)
            {
                throw new InvalidOperationException(
                    "Ngân sách cha tổng hợp được tính tự động " +
                    "từ các danh mục con và không thể sửa trực tiếp.");
            }

            ValidatePeriod(
                target.EffectiveFromMonth,
                requestedEffectiveTo);

            DefaultBudget result;

            if (IsParentCategory(target.UserCategory))
            {
                result = await UpsertManualParentAsync(
                    target.UserCategory,
                    request.Amount,
                    currency,
                    target.EffectiveFromMonth,
                    requestedEffectiveTo,
                    request.ChildAllocations);
            }
            else
            {
                /*
                 * Cập nhật một con tự phân bổ được hiểu là
                 * người dùng chuyển nó thành phân bổ thủ công.
                 */
                result = await UpsertIndividualCategoryAsync(
                    target.UserCategory,
                    request.Amount,
                    currency,
                    target.EffectiveFromMonth,
                    requestedEffectiveTo,
                    userId);
            }

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();

            return MapToResponse(
                result,
                target.UserCategory);
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }
    }

    public async Task DeleteDefaultBudgetAsync(
        int id,
        int userId)
    {
        ValidateUserId(userId);

        await using var transaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable);

        try
        {
            var target = await _context.DefaultBudgets
                .Include(x => x.UserCategory)
                .ThenInclude(x => x.Children)
                .FirstOrDefaultAsync(x =>
                    x.Id == id &&
                    x.UserCategory.UserId == userId);

            if (target == null)
            {
                throw new KeyNotFoundException(
                    "Không tìm thấy ngân sách mặc định.");
            }

            if (target.AggregationMode ==
                BudgetAggregationMode.AggregateFromChildren)
            {
                throw new InvalidOperationException(
                    "Không thể xóa trực tiếp ngân sách cha tổng hợp. " +
                    "Hãy sửa hoặc xóa ngân sách của danh mục con.");
            }

            if (target.IsAutoAllocated)
            {
                throw new InvalidOperationException(
                    "Không thể xóa trực tiếp ngân sách con tự phân bổ. " +
                    "Hãy cập nhật phân bổ của ngân sách cha.");
            }

            var category = target.UserCategory;
            var effectiveFrom =
                target.EffectiveFromMonth;

            if (IsParentCategory(category))
            {
                await DeleteManualParentAsync(
                    target,
                    category);
            }
            else if (category.ParentCategoryId.HasValue)
            {
                var parent = await GetParentAsync(
                    category.ParentCategoryId.Value,
                    userId);

                _context.DefaultBudgets.Remove(target);
                await _context.SaveChangesAsync();

                await SynchronizeParentAfterChildChangeAsync(
                    parent,
                    effectiveFrom);
            }
            else
            {
                _context.DefaultBudgets.Remove(target);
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
    /// Upsert ngân sách cha do người dùng nhập.
    /// </summary>
    private async Task<DefaultBudget>
        UpsertManualParentAsync(
            UserCategory parentCategory,
            decimal amount,
            string currency,
            DateOnly effectiveFrom,
            DateOnly? requestedEffectiveTo,
            IReadOnlyCollection<
                DefaultBudgetChildAllocationRequest>?
                childAllocations)
    {
        var parentBudget = await UpsertRuleCoreAsync(
            parentCategory,
            amount,
            currency,
            effectiveFrom,
            requestedEffectiveTo,
            BudgetAggregationMode.ManualParent,
            isAutoAllocated: false,
            allowZeroAmount: false);

        await _context.SaveChangesAsync();

        /*
         * null: chỉ sửa thông tin cha, giữ phân bổ con.
         * []: xóa toàn bộ phân bổ con cùng kỳ.
         * có dữ liệu: thay thế phân bổ cũ.
         */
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

    /// <summary>
    /// Upsert ngân sách danh mục con hoặc
    /// danh mục độc lập không có con.
    /// </summary>
    private async Task<DefaultBudget>
        UpsertIndividualCategoryAsync(
            UserCategory category,
            decimal amount,
            string currency,
            DateOnly effectiveFrom,
            DateOnly? requestedEffectiveTo,
            int userId)
    {
        UserCategory? parentCategory = null;

        if (category.ParentCategoryId.HasValue)
        {
            parentCategory = await GetParentAsync(
                category.ParentCategoryId.Value,
                userId);

            var parentBudget =
                await _context.DefaultBudgets
                    .FirstOrDefaultAsync(x =>
                        x.UserCategoryId ==
                            parentCategory.Id &&
                        x.EffectiveFromMonth ==
                            effectiveFrom);

            if (parentBudget?.AggregationMode ==
                BudgetAggregationMode.ManualParent)
            {
                if (!string.Equals(
                        parentBudget.Currency,
                        currency,
                        StringComparison.OrdinalIgnoreCase))
                {
                    throw new InvalidOperationException(
                        "Ngân sách con phải sử dụng cùng loại tiền " +
                        "với ngân sách cha.");
                }

                currency = parentBudget.Currency;
                requestedEffectiveTo =
                    parentBudget.EffectiveToMonth;
            }
        }

        var item = await UpsertRuleCoreAsync(
            category,
            amount,
            currency,
            effectiveFrom,
            requestedEffectiveTo,
            BudgetAggregationMode.Individual,
            isAutoAllocated: false,
            allowZeroAmount: false);

        await _context.SaveChangesAsync();

        if (parentCategory != null)
        {
            await SynchronizeParentAfterChildChangeAsync(
                parentCategory,
                effectiveFrom);
        }

        return item;
    }

    /// <summary>
    /// Xóa cha thủ công và các con do hệ thống
    /// tự phân bổ từ cha đó.
    ///
    /// Các con do người dùng nhập thủ công được giữ lại.
    /// Nếu toàn bộ con vẫn còn ngân sách, cha tổng hợp
    /// sẽ được tạo lại.
    /// </summary>
    private async Task DeleteManualParentAsync(
        DefaultBudget parentBudget,
        UserCategory parentCategory)
    {
        var childIds = GetActiveChildren(parentCategory)
            .Select(x => x.Id)
            .ToList();

        var autoAllocatedChildren =
            await _context.DefaultBudgets
                .Where(x =>
                    childIds.Contains(x.UserCategoryId) &&
                    x.EffectiveFromMonth ==
                        parentBudget.EffectiveFromMonth &&
                    x.IsAutoAllocated)
                .ToListAsync();

        _context.DefaultBudgets.RemoveRange(
            autoAllocatedChildren);

        _context.DefaultBudgets.Remove(
            parentBudget);

        await _context.SaveChangesAsync();

        await RebuildAggregateParentAsync(
            parentCategory,
            parentBudget.EffectiveFromMonth);
    }

    /// <summary>
    /// Thay thế toàn bộ phân bổ con trong kỳ của cha.
    /// </summary>
    private async Task ReplaceChildAllocationsAsync(
        DefaultBudget parentBudget,
        UserCategory parentCategory,
        IReadOnlyCollection<
            DefaultBudgetChildAllocationRequest>
            allocations)
    {
        var activeChildren =
            GetActiveChildren(parentCategory);

        var childMap = activeChildren
            .ToDictionary(x => x.Id);

        var duplicatedChild = allocations
            .GroupBy(x => x.UserCategoryId)
            .FirstOrDefault(x => x.Count() > 1);

        if (duplicatedChild != null)
        {
            throw new ArgumentException(
                $"Danh mục con {duplicatedChild.Key} " +
                "được phân bổ nhiều lần.");
        }

        foreach (var allocation in allocations)
        {
            if (!childMap.ContainsKey(
                    allocation.UserCategoryId))
            {
                throw new ArgumentException(
                    "Một hoặc nhiều danh mục phân bổ " +
                    "không thuộc danh mục cha.");
            }

            ValidateManualAmount(
                allocation.Amount);
        }

        var allocationTotal =
            allocations.Sum(x => x.Amount);

        if (allocationTotal >
            parentBudget.Amount)
        {
            throw new InvalidOperationException(
                "Tổng ngân sách con không được " +
                "vượt ngân sách cha.");
        }

        var childIds = activeChildren
            .Select(x => x.Id)
            .ToList();

        var oldChildBudgets =
            await _context.DefaultBudgets
                .Where(x =>
                    childIds.Contains(x.UserCategoryId) &&
                    x.EffectiveFromMonth ==
                        parentBudget.EffectiveFromMonth)
                .ToListAsync();

        _context.DefaultBudgets.RemoveRange(
            oldChildBudgets);

        await _context.SaveChangesAsync();

        foreach (var allocation in allocations)
        {
            var childCategory =
                childMap[allocation.UserCategoryId];

            await UpsertRuleCoreAsync(
                childCategory,
                allocation.Amount,
                parentBudget.Currency,
                parentBudget.EffectiveFromMonth,
                parentBudget.EffectiveToMonth,
                BudgetAggregationMode.Individual,
                isAutoAllocated: false,
                allowZeroAmount: false);
        }

        await _context.SaveChangesAsync();

        await RebalanceManualParentAsync(
            parentBudget,
            parentCategory);
    }

    /// <summary>
    /// Cân bằng phân bổ của cha thủ công.
    ///
    /// Chỉ tự phân bổ khi:
    /// - đã có ít nhất một con được người dùng nhập;
    /// - chỉ còn đúng một con chưa có ngân sách.
    /// </summary>
    private async Task RebalanceManualParentAsync(
        DefaultBudget parentBudget,
        UserCategory parentCategory)
    {
        if (parentBudget.AggregationMode !=
            BudgetAggregationMode.ManualParent)
        {
            return;
        }

        var activeChildren =
            GetActiveChildren(parentCategory);

        var childIds = activeChildren
            .Select(x => x.Id)
            .ToList();

        if (childIds.Count == 0)
        {
            return;
        }

        var childBudgets =
            await _context.DefaultBudgets
                .Where(x =>
                    childIds.Contains(x.UserCategoryId) &&
                    x.EffectiveFromMonth ==
                        parentBudget.EffectiveFromMonth)
                .ToListAsync();

        /*
         * Phân bổ tự động luôn được tính lại từ đầu.
         */
        var oldAutoAllocated = childBudgets
            .Where(x => x.IsAutoAllocated)
            .ToList();

        if (oldAutoAllocated.Count > 0)
        {
            _context.DefaultBudgets.RemoveRange(
                oldAutoAllocated);

            await _context.SaveChangesAsync();

            childBudgets = childBudgets
                .Where(x => !x.IsAutoAllocated)
                .ToList();
        }

        if (childBudgets.Any(x =>
                !string.Equals(
                    x.Currency,
                    parentBudget.Currency,
                    StringComparison.OrdinalIgnoreCase)))
        {
            throw new InvalidOperationException(
                "Các ngân sách con phải sử dụng cùng " +
                "loại tiền với ngân sách cha.");
        }

        var manualTotal =
            childBudgets.Sum(x => x.Amount);

        if (manualTotal > parentBudget.Amount)
        {
            throw new InvalidOperationException(
                "Tổng ngân sách con không được " +
                "vượt ngân sách cha.");
        }

        var allocatedIds = childBudgets
            .Select(x => x.UserCategoryId)
            .ToHashSet();

        var missingChildren = activeChildren
            .Where(x => !allocatedIds.Contains(x.Id))
            .ToList();

        /*
         * Không tự chia khi người dùng chưa phân bổ
         * cho bất kỳ danh mục con nào.
         */
        if (childBudgets.Count == 0 ||
            missingChildren.Count != 1)
        {
            return;
        }

        var remainingAmount =
            parentBudget.Amount - manualTotal;

        await UpsertRuleCoreAsync(
            missingChildren[0],
            remainingAmount,
            parentBudget.Currency,
            parentBudget.EffectiveFromMonth,
            parentBudget.EffectiveToMonth,
            BudgetAggregationMode.Individual,
            isAutoAllocated: true,
            allowZeroAmount: true);

        await _context.SaveChangesAsync();
    }

    /// <summary>
    /// Đồng bộ cha sau khi một ngân sách con thay đổi.
    /// </summary>
    private async Task
        SynchronizeParentAfterChildChangeAsync(
            UserCategory parentCategory,
            DateOnly effectiveFrom)
    {
        var parentBudget =
            await _context.DefaultBudgets
                .FirstOrDefaultAsync(x =>
                    x.UserCategoryId ==
                        parentCategory.Id &&
                    x.EffectiveFromMonth ==
                        effectiveFrom);

        if (parentBudget?.AggregationMode ==
            BudgetAggregationMode.ManualParent)
        {
            await RebalanceManualParentAsync(
                parentBudget,
                parentCategory);

            return;
        }

        await RebuildAggregateParentAsync(
            parentCategory,
            effectiveFrom);
    }

    /// <summary>
    /// Tạo cha tổng hợp khi toàn bộ con đang hoạt động
    /// đều có ngân sách cùng kỳ, cùng loại tiền.
    ///
    /// Nếu thiếu một con, cha tổng hợp hiện tại bị xóa.
    /// </summary>
    private async Task RebuildAggregateParentAsync(
        UserCategory parentCategory,
        DateOnly effectiveFrom)
    {
        var activeChildren =
            GetActiveChildren(parentCategory);

        var childIds = activeChildren
            .Select(x => x.Id)
            .ToList();

        var existingParent =
            await _context.DefaultBudgets
                .FirstOrDefaultAsync(x =>
                    x.UserCategoryId ==
                        parentCategory.Id &&
                    x.EffectiveFromMonth ==
                        effectiveFrom);

        if (childIds.Count == 0)
        {
            if (existingParent?.AggregationMode ==
                BudgetAggregationMode
                    .AggregateFromChildren)
            {
                _context.DefaultBudgets.Remove(
                    existingParent);
            }

            return;
        }

        var childBudgets =
            await _context.DefaultBudgets
                .Where(x =>
                    childIds.Contains(x.UserCategoryId) &&
                    x.EffectiveFromMonth ==
                        effectiveFrom)
                .ToListAsync();

        var coveredChildCount =
            childBudgets
                .Select(x => x.UserCategoryId)
                .Distinct()
                .Count();

        if (coveredChildCount != childIds.Count)
        {
            if (existingParent?.AggregationMode ==
                BudgetAggregationMode
                    .AggregateFromChildren)
            {
                _context.DefaultBudgets.Remove(
                    existingParent);
            }

            return;
        }

        var currencies = childBudgets
            .Select(x =>
                NormalizeCurrency(x.Currency))
            .Distinct(
                StringComparer.OrdinalIgnoreCase)
            .ToList();

        if (currencies.Count != 1)
        {
            throw new InvalidOperationException(
                "Tất cả ngân sách con phải dùng cùng " +
                "loại tiền để tổng hợp ngân sách cha.");
        }

        var effectiveToValues = childBudgets
            .Select(x => x.EffectiveToMonth)
            .Distinct()
            .ToList();

        if (effectiveToValues.Count != 1)
        {
            throw new InvalidOperationException(
                "Tất cả ngân sách con phải có cùng " +
                "thời gian hiệu lực để tổng hợp ngân sách cha.");
        }

        if (existingParent?.AggregationMode ==
            BudgetAggregationMode.ManualParent)
        {
            await RebalanceManualParentAsync(
                existingParent,
                parentCategory);

            return;
        }

        await UpsertRuleCoreAsync(
            parentCategory,
            childBudgets.Sum(x => x.Amount),
            currencies[0],
            effectiveFrom,
            effectiveToValues[0],
            BudgetAggregationMode
                .AggregateFromChildren,
            isAutoAllocated: false,
            allowZeroAmount: true);

        await _context.SaveChangesAsync();
    }

    /// <summary>
    /// Upsert theo UserCategoryId + EffectiveFromMonth.
    /// </summary>
    private async Task<DefaultBudget>
        UpsertRuleCoreAsync(
            UserCategory category,
            decimal amount,
            string currency,
            DateOnly effectiveFrom,
            DateOnly? requestedEffectiveTo,
            BudgetAggregationMode aggregationMode,
            bool isAutoAllocated,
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
            await _context.DefaultBudgets
                .FirstOrDefaultAsync(x =>
                    x.UserCategoryId == category.Id &&
                    x.EffectiveFromMonth ==
                        effectiveFrom);

        var effectiveTo =
            await ResolveEffectiveToAsync(
                category.Id,
                effectiveFrom,
                requestedEffectiveTo,
                existing?.Id);

        ValidatePeriod(
            effectiveFrom,
            effectiveTo);

        var previousRuleChanged =
            await ClosePreviousRuleAsync(
                category.Id,
                effectiveFrom,
                existing?.Id);

        /*
         * Tránh vi phạm unique index:
         * mỗi danh mục chỉ có một rule chưa kết thúc.
         */
        if (existing == null &&
            previousRuleChanged)
        {
            await _context.SaveChangesAsync();
        }

        if (existing != null)
        {
            existing.Amount = amount;
            existing.Currency = currency;
            existing.EffectiveToMonth =
                effectiveTo;
            existing.AggregationMode =
                aggregationMode;
            existing.IsAutoAllocated =
                isAutoAllocated;
            existing.UpdatedAt =
                DateTime.UtcNow;

            return existing;
        }

        var item = new DefaultBudget
        {
            UserCategoryId = category.Id,
            UserCategory = category,

            Amount = amount,
            Currency = currency,

            EffectiveFromMonth =
                effectiveFrom,
            EffectiveToMonth =
                effectiveTo,

            AggregationMode =
                aggregationMode,
            IsAutoAllocated =
                isAutoAllocated,

            CreatedAt = DateTime.UtcNow,
            UpdatedAt = null
        };

        _context.DefaultBudgets.Add(item);

        return item;
    }

    private async Task<UserCategory>
        GetValidCategoryAsync(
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
                "Không thể đặt ngân sách mặc định " +
                "cho danh mục đã lưu trữ.");
        }

        if (category.Type !=
            CategoryType.Expense)
        {
            throw new InvalidOperationException(
                "Chỉ có thể đặt ngân sách mặc định " +
                "cho danh mục chi tiêu.");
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
        return category.ParentCategoryId == null &&
               GetActiveChildren(category).Count > 0;
    }

    private static List<UserCategory>
        GetActiveChildren(
            UserCategory parentCategory)
    {
        return parentCategory.Children
            .Where(x =>
                !x.IsArchived &&
                x.Type == CategoryType.Expense)
            .OrderBy(x => x.SortOrder)
            .ThenBy(x => x.Name)
            .ToList();
    }

    private async Task<DateOnly?>
        ResolveEffectiveToAsync(
            int userCategoryId,
            DateOnly effectiveFrom,
            DateOnly? requestedEffectiveTo,
            int? excludeId)
    {
        var nextRule =
            await _context.DefaultBudgets
                .AsNoTracking()
                .Where(x =>
                    x.UserCategoryId ==
                        userCategoryId &&
                    x.EffectiveFromMonth >
                        effectiveFrom &&
                    (
                        !excludeId.HasValue ||
                        x.Id != excludeId.Value
                    ))
                .OrderBy(x =>
                    x.EffectiveFromMonth)
                .FirstOrDefaultAsync();

        if (nextRule == null)
        {
            return requestedEffectiveTo;
        }

        var maximumEffectiveTo =
            nextRule.EffectiveFromMonth
                .AddMonths(-1);

        if (!requestedEffectiveTo.HasValue)
        {
            return maximumEffectiveTo;
        }

        if (requestedEffectiveTo.Value >
            maximumEffectiveTo)
        {
            throw new InvalidOperationException(
                $"Ngân sách tiếp theo bắt đầu từ " +
                $"{nextRule.EffectiveFromMonth:yyyy-MM}. " +
                $"Tháng kết thúc tối đa là " +
                $"{maximumEffectiveTo:yyyy-MM}.");
        }

        return requestedEffectiveTo;
    }

    private async Task<bool>
        ClosePreviousRuleAsync(
            int userCategoryId,
            DateOnly effectiveFrom,
            int? excludeId)
    {
        var previousRule =
            await _context.DefaultBudgets
                .Where(x =>
                    x.UserCategoryId ==
                        userCategoryId &&
                    x.EffectiveFromMonth <
                        effectiveFrom &&
                    (
                        !excludeId.HasValue ||
                        x.Id != excludeId.Value
                    ))
                .OrderByDescending(x =>
                    x.EffectiveFromMonth)
                .FirstOrDefaultAsync();

        if (previousRule == null)
        {
            return false;
        }

        if (!previousRule.EffectiveToMonth.HasValue ||
            previousRule.EffectiveToMonth.Value >=
                effectiveFrom)
        {
            previousRule.EffectiveToMonth =
                effectiveFrom.AddMonths(-1);

            previousRule.UpdatedAt =
                DateTime.UtcNow;

            return true;
        }

        return false;
    }

    private static DefaultBudgetResponseDto
        MapToResponse(DefaultBudget item)
    {
        return MapToResponse(
            item,
            item.UserCategory);
    }

    private static DefaultBudgetResponseDto
        MapToResponse(
            DefaultBudget item,
            UserCategory category)
    {
        return new DefaultBudgetResponseDto
        {
            Id = item.Id,
            UserCategoryId =
                item.UserCategoryId,

            CategoryName = category.Name,
            CategoryIcon = category.Icon,
            CategoryColor = category.Color,
            ParentCategoryId =
                category.ParentCategoryId,

            Amount = item.Amount,
            Currency = item.Currency,

            EffectiveFromMonth =
                item.EffectiveFromMonth
                    .ToString("yyyy-MM"),

            EffectiveToMonth =
                item.EffectiveToMonth?
                    .ToString("yyyy-MM"),

            AggregationMode =
                item.AggregationMode,

            IsAutoAllocated =
                item.IsAutoAllocated,

            CanEdit =
                item.AggregationMode !=
                BudgetAggregationMode
                    .AggregateFromChildren,

            CanDelete =
                item.AggregationMode !=
                    BudgetAggregationMode
                        .AggregateFromChildren &&
                !item.IsAutoAllocated,

            CreatedAt = item.CreatedAt,
            UpdatedAt = item.UpdatedAt
        };
    }

    private static void ValidateManualAmount(
        decimal amount)
    {
        if (amount <= 0)
        {
            throw new ArgumentException(
                "Ngân sách mặc định phải lớn hơn 0.");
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

    private static void ValidatePeriod(
        DateOnly effectiveFrom,
        DateOnly? effectiveTo)
    {
        if (effectiveTo.HasValue &&
            effectiveTo.Value < effectiveFrom)
        {
            throw new ArgumentException(
                "Tháng kết thúc không được " +
                "trước tháng bắt đầu.");
        }
    }

    private static string NormalizeCurrency(
        string? currency)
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
        string value,
        string fieldName)
    {
        if (string.IsNullOrWhiteSpace(value) ||
            !DateOnly.TryParseExact(
                $"{value.Trim()}-01",
                "yyyy-MM-dd",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var month))
        {
            throw new ArgumentException(
                $"{fieldName} phải có định dạng yyyy-MM.");
        }

        return month;
    }

    private static DateOnly?
        ParseNullableMonth(
            string? value,
            string fieldName)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        return ParseMonth(
            value,
            fieldName);
    }
}