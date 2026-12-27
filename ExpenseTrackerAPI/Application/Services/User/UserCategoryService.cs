using System.Data;
using System.Globalization;
using System.Text;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

public class UserCategoryService : IUserCategoryService
{
    private readonly AppDbContext _context;

    public UserCategoryService(AppDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<UserCategory>> GetCategoriesByUserIdAsync(int userId, bool includeArchived = false)
    {
        return await _context.UserCategories
            .AsNoTracking()
            .Where(category =>
                category.UserId == userId &&
                (includeArchived ||
                !category.IsArchived))
            .OrderBy(category =>
                category.ParentCategoryId == null
                    ? 0
                    : 1)
            .ThenBy(category =>
                category.ParentCategoryId)
            .ThenBy(category =>
                category.SortOrder)
            .ThenBy(category =>
                category.Name)
            .ToListAsync();
    }

    public async Task<UserCategory?> GetCategoryByIdAsync(
        int id,
        int userId)
    {
        return await _context.UserCategories
            .AsNoTracking()
            .Include(c => c.Children)
            .FirstOrDefaultAsync(c =>
                c.Id == id &&
                c.UserId == userId);
    }

    /// <summary>
    /// Tạo Category gốc hoặc Category độc lập.
    /// Việc thêm Category con được thực hiện bằng AddChildrenAsync.
    /// </summary>
    public async Task<UserCategory> CreateCategoryAsync(
        CreateUserCategoryRequest request,
        int userId)
    {
        ValidateName(request.Name);
        ValidateCategoryType(request.Type);

        var spendingPriority = ResolveSpendingPriority(
            request.Type,
            request.SpendingPriority);

        var name = request.Name.Trim();
        var normalizedName = NormalizeName(name);

        var duplicated = await IsNameDuplicatedAsync(
            userId,
            parentCategoryId: null,
            normalizedName);

        if (duplicated)
        {
            throw new InvalidOperationException(
                "Tên danh mục đã tồn tại.");
        }

        var category = new UserCategory
        {
            UserId = userId,
            Name = name,
            NormalizedName = normalizedName,
            Icon = NormalizeIcon(request.Icon),
            Color = NormalizeColor(request.Color),
            Description = request.Description?.Trim(),
            Type = request.Type,
            SpendingPriority = spendingPriority,
            ParentCategoryId = null,
            IsFallback = false,
            IsArchived = false,
            SortOrder = request.SortOrder,
            CreatedAt = DateTime.UtcNow
        };

        _context.UserCategories.Add(category);
        await _context.SaveChangesAsync();

        return category;
    }

    /// <summary>
    /// Thêm một hoặc nhiều Category con.
    /// Nếu chưa có Category con "Khác", hệ thống tự động tạo.
    /// </summary>
    public async Task<IReadOnlyList<UserCategory>> AddChildrenAsync(
        int parentCategoryId,
        AddCategoryChildrenRequest request,
        int userId)
    {
        if (request.Children == null ||
            request.Children.Count == 0)
        {
            throw new ArgumentException(
                "Phải thêm ít nhất một danh mục con.");
        }

        var parent = await _context.UserCategories
            .Include(c => c.Children)
            .FirstOrDefaultAsync(c =>
                c.Id == parentCategoryId &&
                c.UserId == userId);

        if (parent == null)
        {
            throw new KeyNotFoundException(
                "Không tìm thấy danh mục cha.");
        }

        if (parent.IsArchived)
        {
            throw new InvalidOperationException(
                "Không thể thêm danh mục con vào danh mục đã lưu trữ.");
        }

        if (parent.ParentCategoryId != null)
        {
            throw new InvalidOperationException(
                "Hệ thống chỉ cho phép danh mục tối đa hai cấp.");
        }

        ValidateCategoryType(parent.Type);

        var requestedNames = request.Children
            .Select(c =>
            {
                ValidateName(c.Name);
                return NormalizeName(c.Name);
            })
            .ToList();

        if (requestedNames.Count != requestedNames.Distinct().Count())
        {
            throw new InvalidOperationException(
                "Danh sách có các danh mục con bị trùng tên.");
        }

        var fallbackNormalizedName = NormalizeName("Khác");

        if (requestedNames.Contains(fallbackNormalizedName))
        {
            throw new InvalidOperationException(
                "Danh mục 'Khác' được hệ thống tự động tạo.");
        }

        var existingNames = parent.Children
            .Select(c => c.NormalizedName)
            .ToHashSet(StringComparer.Ordinal);

        if (requestedNames.Any(existingNames.Contains))
        {
            throw new InvalidOperationException(
                "Một hoặc nhiều tên danh mục con đã tồn tại.");
        }

        var hasDirectTransactions = await _context.Transactions
            .AnyAsync(t => t.UserCategoryId == parent.Id);

        var hasDirectRecurringTransactions =
            await _context.RecurringTransactions
                .AnyAsync(recurringTransaction =>
                    recurringTransaction.UserCategoryId ==
                    parent.Id);

        var hasDirectData =
            hasDirectTransactions ||
            hasDirectRecurringTransactions;

        if (hasDirectData &&
            string.IsNullOrWhiteSpace(
                request.MoveExistingTransactionsToChildName))
        {
            throw new InvalidOperationException(
                "Danh mục đang có giao dịch hoặc khoản chi định kỳ. " +
                "Bạn phải chọn danh mục con nhận dữ liệu cũ.");
        }

        await using var dbTransaction =
            await _context.Database.BeginTransactionAsync();

        try
        {
            var createdChildren = request.Children
                .Select(child => new UserCategory
                {
                    UserId = userId,
                    Name = child.Name.Trim(),
                    NormalizedName = NormalizeName(child.Name),
                    Icon = NormalizeIcon(child.Icon),
                    Color = NormalizeColor(child.Color),
                    Description = child.Description?.Trim(),
                    Type = parent.Type,
                    SpendingPriority = ResolveSpendingPriority(
                        parent.Type,
                        child.SpendingPriority,
                        parent.SpendingPriority),
                    ParentCategoryId = parent.Id,
                    IsFallback = false,
                    IsArchived = false,
                    SortOrder = child.SortOrder,
                    CreatedAt = DateTime.UtcNow
                })
                .ToList();

            var fallback = parent.Children
                .FirstOrDefault(c => c.IsFallback);

            if (fallback == null)
            {
                fallback = new UserCategory
                {
                    UserId = userId,
                    Name = "Khác",
                    NormalizedName = fallbackNormalizedName,
                    Icon = "Ellipsis",
                    Color = parent.Color,
                    Description = "Các giao dịch khác trong nhóm.",
                    Type = parent.Type,
                    SpendingPriority = parent.SpendingPriority,
                    ParentCategoryId = parent.Id,
                    IsFallback = true,
                    IsArchived = false,
                    SortOrder = int.MaxValue,
                    CreatedAt = DateTime.UtcNow
                };

                createdChildren.Add(fallback);
            }
            else
            {
                fallback.SpendingPriority =
                    parent.SpendingPriority;

                fallback.UpdatedAt =
                    DateTime.UtcNow;
            }

            _context.UserCategories.AddRange(createdChildren);
            await _context.SaveChangesAsync();

            if (hasDirectData)
            {
                var targetNormalizedName = NormalizeName(
                    request.MoveExistingTransactionsToChildName!);

                var destination = parent.Children
                    .Concat(createdChildren)
                    .FirstOrDefault(c =>
                        !c.IsArchived &&
                        c.NormalizedName == targetNormalizedName);

                if (destination == null)
                {
                    throw new InvalidOperationException(
                        "Danh mục nhận dữ liệu cũ không hợp lệ.");
                }

                if (hasDirectTransactions)
                {
                    await _context.Transactions
                        .Where(t => t.UserCategoryId == parent.Id)
                        .ExecuteUpdateAsync(setters => setters
                            .SetProperty(
                                t => t.UserCategoryId,
                                destination.Id));
                }

                if (hasDirectRecurringTransactions)
                {
                    await _context.RecurringTransactions
                        .Where(recurringTransaction =>
                            recurringTransaction.UserCategoryId ==
                            parent.Id)
                        .ExecuteUpdateAsync(setters => setters
                            .SetProperty(
                                recurringTransaction =>
                                    recurringTransaction.UserCategoryId,
                                destination.Id));
                }
            }

            parent.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            await dbTransaction.CommitAsync();

            return createdChildren;
        }
        catch
        {
            await dbTransaction.RollbackAsync();
            throw;
        }
    }

    public async Task UpdateCategoryAsync(
        int id,
        UpdateUserCategoryRequest request,
        int userId)
    {
        var category = await _context.UserCategories
            .FirstOrDefaultAsync(c =>
                c.Id == id &&
                c.UserId == userId);

        if (category == null)
        {
            throw new KeyNotFoundException(
                "Không tìm thấy danh mục.");
        }

        if (category.IsFallback)
        {
            throw new InvalidOperationException(
                "Không thể chỉnh sửa danh mục 'Khác'.");
        }

        if (category.IsArchived)
        {
            throw new InvalidOperationException(
                "Không thể chỉnh sửa danh mục đã lưu trữ.");
        }

        ValidateName(request.Name);

        var spendingPriority = ResolveSpendingPriority(
            category.Type,
            request.SpendingPriority,
            category.SpendingPriority);

        var name = request.Name.Trim();
        var normalizedName = NormalizeName(name);

        var duplicated = await IsNameDuplicatedAsync(
            userId,
            category.ParentCategoryId,
            normalizedName,
            excludeCategoryId: id);

        if (duplicated)
        {
            throw new InvalidOperationException(
                "Tên danh mục đã tồn tại.");
        }

        category.Name = name;
        category.NormalizedName = normalizedName;
        category.Icon = NormalizeIcon(request.Icon);
        category.Color = NormalizeColor(request.Color);
        category.Description = request.Description?.Trim();
        category.SortOrder = request.SortOrder;
        category.SpendingPriority = spendingPriority;
        category.UpdatedAt = DateTime.UtcNow;

        if (category.ParentCategoryId == null)
        {
            var fallback = await _context.UserCategories
                .FirstOrDefaultAsync(c =>
                    c.ParentCategoryId == category.Id &&
                    c.UserId == userId &&
                    c.IsFallback);

            if (fallback != null)
            {
                fallback.SpendingPriority =
                    spendingPriority;

                fallback.UpdatedAt =
                    DateTime.UtcNow;
            }
        }

        // Không sửa Type, ParentCategoryId hoặc IsFallback tại đây.
        await _context.SaveChangesAsync();
    }

    /// <summary>
    /// Lưu trữ Category.
    /// Nếu là Category cha thì lưu trữ cả các Category con.
    /// </summary>
    public async Task ArchiveCategoryAsync(int id, int userId)
    {
        var category = await _context.UserCategories
            .Include(c => c.Children)
            .FirstOrDefaultAsync(c =>
                c.Id == id &&
                c.UserId == userId);

        if (category == null)
        {
            throw new KeyNotFoundException("Không tìm thấy danh mục.");
        }

        if (category.IsArchived)
            return;

        var affectedIds = new List<int>
        {
            category.Id
        };

        if (category.ParentCategoryId == null)
        {
            affectedIds.AddRange(
                category.Children.Select(c => c.Id));
        }

        var hasActiveRecurringTransactions =
            await _context.RecurringTransactions
                .AnyAsync(recurringTransaction =>
                    affectedIds.Contains(
                        recurringTransaction.UserCategoryId) &&
                    recurringTransaction.IsActive);

        if (hasActiveRecurringTransactions)
        {
            throw new InvalidOperationException(
                "Danh mục đang được sử dụng bởi khoản chi định kỳ. " +
                "Hãy tắt hoặc chuyển khoản chi định kỳ trước khi lưu trữ.");
        }

        if (category.ParentCategoryId != null)
        {
            if (category.IsFallback)
            {
                throw new InvalidOperationException(
                    "Không thể lưu trữ riêng danh mục 'Khác'.");
            }

            var remainingActiveNormalSiblings =
                await _context.UserCategories.CountAsync(c =>
                    c.ParentCategoryId ==
                        category.ParentCategoryId &&
                    c.Id != category.Id &&
                    !c.IsArchived &&
                    !c.IsFallback);

            if (remainingActiveNormalSiblings == 0)
            {
                throw new InvalidOperationException(
                    "Không thể gỡ danh mục con cuối cùng. " +
                    "Hãy lưu trữ toàn bộ nhóm danh mục.");
            }

            category.IsArchived = true;
            category.UpdatedAt = DateTime.UtcNow;
        }
        else
        {
            category.IsArchived = true;
            category.UpdatedAt = DateTime.UtcNow;

            foreach (var child in category.Children)
            {
                child.IsArchived = true;
                child.UpdatedAt = DateTime.UtcNow;
            }
        }

        await _context.SaveChangesAsync();
    }

    /// <summary>
    /// Khôi phục Category cha và toàn bộ Category con.
    /// </summary>
    public async Task RestoreCategoryAsync(int id, int userId)
    {
        var category = await _context.UserCategories
            .Include(c => c.Children)
            .FirstOrDefaultAsync(c =>
                c.Id == id &&
                c.UserId == userId);

        if (category == null)
        {
            throw new KeyNotFoundException(
                "Không tìm thấy danh mục.");
        }

        if (category.ParentCategoryId != null)
        {
            var parentIsArchived = await _context.UserCategories
                .AnyAsync(c =>
                    c.Id == category.ParentCategoryId &&
                    c.UserId == userId &&
                    c.IsArchived);

            if (parentIsArchived)
            {
                throw new InvalidOperationException(
                    "Danh mục cha đang được lưu trữ. " +
                    "Hãy khôi phục danh mục cha.");
            }

            category.IsArchived = false;
            category.UpdatedAt = DateTime.UtcNow;
        }
        else
        {
            category.IsArchived = false;
            category.UpdatedAt = DateTime.UtcNow;

            foreach (var child in category.Children)
            {
                child.IsArchived = false;
                child.UpdatedAt = DateTime.UtcNow;
            }
        }

        await _context.SaveChangesAsync();
    }

    /// <summary>
    /// Chỉ xóa cứng Category chưa có dữ liệu liên quan.
    /// </summary>
    public async Task DeleteCategoryAsync(int id, int userId)
    {
        var category = await _context.UserCategories
            .Include(c => c.Children)
            .FirstOrDefaultAsync(c =>
                c.Id == id &&
                c.UserId == userId);

        if (category == null)
        {
            throw new KeyNotFoundException(
                "Không tìm thấy danh mục.");
        }

        if (category.IsFallback)
        {
            throw new InvalidOperationException(
                "Không thể xóa riêng danh mục 'Khác'.");
        }

        var affectedIds = new List<int> { category.Id };

        if (category.ParentCategoryId == null)
        {
            affectedIds.AddRange(
                category.Children.Select(c => c.Id));
        }
        else
        {
            var remainingActiveNormalSiblings =
                await _context.UserCategories.CountAsync(c =>
                    c.ParentCategoryId ==
                        category.ParentCategoryId &&
                    c.Id != category.Id &&
                    !c.IsArchived &&
                    !c.IsFallback);

            if (remainingActiveNormalSiblings == 0)
            {
                throw new InvalidOperationException(
                    "Không thể gỡ danh mục con cuối cùng. " +
                    "Hãy lưu trữ toàn bộ nhóm danh mục.");
            }
        }

        var hasTransactions = await _context.Transactions
            .AnyAsync(t =>
                t.UserCategoryId.HasValue &&
                affectedIds.Contains(t.UserCategoryId.Value));

        var hasBudgets = await _context.Budgets
            .AnyAsync(b =>
                affectedIds.Contains(b.UserCategoryId));

        var hasDefaultBudgets = await _context.DefaultBudgets
            .AnyAsync(b =>
                affectedIds.Contains(b.UserCategoryId));

        var hasRecurringTransactions =
            await _context.RecurringTransactions
                .AnyAsync(recurringTransaction =>
                    affectedIds.Contains(
                        recurringTransaction.UserCategoryId));

        if (hasTransactions ||
            hasBudgets ||
            hasDefaultBudgets ||
            hasRecurringTransactions)
        {
            throw new InvalidOperationException(
                "Danh mục đã có dữ liệu liên quan và không thể xóa. " +
                "Hãy lưu trữ danh mục.");
        }

        if (category.ParentCategoryId == null)
        {
            _context.UserCategories.RemoveRange(category.Children);
        }

        _context.UserCategories.Remove(category);
        await _context.SaveChangesAsync();
    }

   public async Task<IReadOnlyList<UserCategory>> InitializeFromTemplatesAsync(
            int userId,
            InitializeCategoriesFromTemplatesRequest request)
    {
        if (userId <= 0)
        {
            throw new ArgumentException(
                "Người dùng không hợp lệ.");
        }

        if (request.TemplateIds == null ||
            request.TemplateIds.Count == 0)
        {
            throw new ArgumentException(
                "Vui lòng chọn ít nhất một danh mục.");
        }

        var selectedIds = request.TemplateIds
            .Where(id => id > 0)
            .Distinct()
            .ToHashSet();

        if (selectedIds.Count == 0)
        {
            throw new ArgumentException(
                "Danh sách danh mục được chọn không hợp lệ.");
        }

        if (selectedIds.Count > 100)
        {
            throw new ArgumentException(
                "Số lượng danh mục được chọn vượt quá giới hạn.");
        }

        await using var transaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable);

        try
        {
            /*
            * Phải kiểm tra bên trong transaction để hạn chế
            * hai request đồng thời cùng khởi tạo.
            */
            var userAlreadyHasCategories =
                await _context.UserCategories.AnyAsync(
                    category =>
                        category.UserId == userId);

            if (userAlreadyHasCategories)
            {
                throw new InvalidOperationException(
                    "Người dùng đã có danh mục và không thể khởi tạo lại.");
            }

            var selectedTemplates =
                await _context.CategoryTemplates
                    .AsNoTracking()
                    .Where(template =>
                        selectedIds.Contains(template.Id) &&
                        template.IsActive &&
                        !template.IsFallback)
                    .ToListAsync();

            if (selectedTemplates.Count != selectedIds.Count)
            {
                throw new ArgumentException(
                    "Một hoặc nhiều danh mục mẫu không tồn tại " +
                    "hoặc đã ngừng đề xuất.");
            }

            /*
            * Tự bổ sung template cha nếu frontend chỉ gửi con.
            */
            var requiredParentIds = selectedTemplates
                .Where(template =>
                    template.ParentTemplateId.HasValue)
                .Select(template =>
                    template.ParentTemplateId!.Value)
                .Distinct()
                .ToList();

            var parentTemplates =
                await _context.CategoryTemplates
                    .AsNoTracking()
                    .Where(template =>
                        requiredParentIds.Contains(template.Id) &&
                        template.IsActive &&
                        !template.IsFallback &&
                        template.ParentTemplateId == null)
                    .ToListAsync();

            if (parentTemplates.Count != requiredParentIds.Count)
            {
                throw new InvalidOperationException(
                    "Không thể xác định đầy đủ danh mục cha.");
            }

            var rootTemplates = selectedTemplates
                .Where(template =>
                    template.ParentTemplateId == null)
                .Concat(parentTemplates)
                .DistinctBy(template => template.Id)
                .OrderBy(template => template.SortOrder)
                .ThenBy(template => template.Name)
                .ToList();

            var selectedChildTemplates = selectedTemplates
                .Where(template =>
                    template.ParentTemplateId.HasValue)
                .OrderBy(template => template.SortOrder)
                .ThenBy(template => template.Name)
                .ToList();

            var rootTemplateMap =
                rootTemplates.ToDictionary(
                    template => template.Id);

            /*
            * Kiểm tra template con thực sự thuộc cha gốc
            * và có cùng loại thu/chi.
            */
            foreach (var childTemplate in selectedChildTemplates)
            {
                var parentTemplateId =
                    childTemplate.ParentTemplateId!.Value;

                if (!rootTemplateMap.TryGetValue(
                        parentTemplateId,
                        out var parentTemplate))
                {
                    throw new InvalidOperationException(
                        $"Không xác định được danh mục cha của " +
                        $"'{childTemplate.Name}'.");
                }

                if (childTemplate.Type != parentTemplate.Type)
                {
                    throw new InvalidOperationException(
                        $"Loại của danh mục '{childTemplate.Name}' " +
                        "không khớp với danh mục cha.");
                }
            }

            ValidateTemplateNames(
                rootTemplates,
                selectedChildTemplates);

            var now = DateTime.UtcNow;

            var rootCategoryMap =
                new Dictionary<int, UserCategory>();

            /*
            * Tạo cha trước để có ID.
            */
            foreach (var template in rootTemplates)
            {
                var name = template.Name.Trim();

                var category = new UserCategory
                {
                    UserId = userId,

                    Name = name,
                    NormalizedName =
                        NormalizeName(name),

                    Type = template.Type,
                    SpendingPriority =
                        ResolveSpendingPriority(
                            template.Type,
                            template.SpendingPriority),
                    ParentCategoryId = null,

                    Icon = NormalizeIcon(
                        template.Icon),

                    Color = NormalizeColor(
                        template.Color),

                    Description =
                        template.Description?.Trim(),

                    IsFallback = false,
                    IsArchived = false,

                    SortOrder = template.SortOrder,

                    CreatedAt = now
                };

                _context.UserCategories.Add(category);

                rootCategoryMap[template.Id] =
                    category;
            }

            await _context.SaveChangesAsync();

            var rootTemplateIds =
                rootTemplates
                    .Select(template => template.Id)
                    .ToList();

            var fallbackTemplateList =
                await _context.CategoryTemplates
                    .AsNoTracking()
                    .Where(template =>
                        template.IsActive &&
                        template.IsFallback &&
                        template.ParentTemplateId.HasValue &&
                        rootTemplateIds.Contains(
                            template.ParentTemplateId.Value))
                    .ToListAsync();

            /*
            * Mỗi template cha chỉ được có một fallback.
            */
            var duplicatedFallbackParent =
                fallbackTemplateList
                    .GroupBy(template =>
                        template.ParentTemplateId!.Value)
                    .FirstOrDefault(group =>
                        group.Count() > 1);

            if (duplicatedFallbackParent != null)
            {
                throw new InvalidOperationException(
                    "Một danh mục mẫu cha đang có nhiều hơn " +
                    "một danh mục dự phòng.");
            }

            var fallbackTemplates =
                fallbackTemplateList.ToDictionary(
                    template =>
                        template.ParentTemplateId!.Value);

            /*
            * Tạo các danh mục con được chọn.
            */
            foreach (var template in selectedChildTemplates)
            {
                var parentTemplateId =
                    template.ParentTemplateId!.Value;

                var parentCategory =
                    rootCategoryMap[parentTemplateId];

                var childName =
                    template.Name.Trim();

                _context.UserCategories.Add(
                    new UserCategory
                    {
                        UserId = userId,

                        Name = childName,
                        NormalizedName =
                            NormalizeName(childName),

                        Type = parentCategory.Type,

                        SpendingPriority =
                            ResolveSpendingPriority(
                                parentCategory.Type,
                                template.SpendingPriority,
                                parentCategory.SpendingPriority),

                        ParentCategoryId =
                            parentCategory.Id,

                        Icon = NormalizeIcon(
                            template.Icon),

                        Color = NormalizeColor(
                            template.Color),

                        Description =
                            template.Description?.Trim(),

                        IsFallback = false,
                        IsArchived = false,

                        SortOrder =
                            template.SortOrder,

                        CreatedAt = now
                    });
            }

            /*
            * Chỉ những cha có con được chọn mới cần mục Khác.
            */
            var rootsHavingSelectedChildren =
                selectedChildTemplates
                    .Select(template =>
                        template.ParentTemplateId!.Value)
                    .Distinct()
                    .ToList();

            foreach (var rootTemplateId
                    in rootsHavingSelectedChildren)
            {
                var parentCategory =
                    rootCategoryMap[rootTemplateId];

                fallbackTemplates.TryGetValue(
                    rootTemplateId,
                    out var fallbackTemplate);

                var fallbackName =
                    string.IsNullOrWhiteSpace(
                        fallbackTemplate?.Name)
                        ? "Khác"
                        : fallbackTemplate!.Name.Trim();

                _context.UserCategories.Add(
                    new UserCategory
                    {
                        UserId = userId,

                        Name = fallbackName,
                        NormalizedName =
                            NormalizeName(fallbackName),

                        Type = parentCategory.Type,

                        SpendingPriority =
                            parentCategory.SpendingPriority,

                        ParentCategoryId =
                            parentCategory.Id,

                        Icon = NormalizeIcon(
                            fallbackTemplate?.Icon ??
                            "Ellipsis"),

                        Color = NormalizeColor(
                            fallbackTemplate?.Color ??
                            parentCategory.Color),

                        Description =
                            fallbackTemplate?.Description
                                ?.Trim()
                            ?? "Các giao dịch khác trong nhóm.",

                        IsFallback = true,
                        IsArchived = false,

                        SortOrder =
                            fallbackTemplate?.SortOrder
                            ?? int.MaxValue,

                        CreatedAt = now
                    });
            }

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }

        return await GetCategoriesByUserIdAsync(
            userId);
    }

    private static void ValidateTemplateNames(IReadOnlyCollection<CategoryTemplate> rootTemplates, IReadOnlyCollection<CategoryTemplate> childTemplates)
    {
        var duplicatedRootName = rootTemplates
            .GroupBy(template =>
                NormalizeName(template.Name))
            .FirstOrDefault(group =>
                group.Count() > 1);

        if (duplicatedRootName != null)
        {
            throw new InvalidOperationException(
                "Danh sách mẫu có các danh mục cha bị trùng tên.");
        }

        var childGroups = childTemplates
            .GroupBy(template =>
                template.ParentTemplateId!.Value);

        foreach (var childGroup in childGroups)
        {
            var duplicatedChildName = childGroup
                .GroupBy(template =>
                    NormalizeName(template.Name))
                .FirstOrDefault(group =>
                    group.Count() > 1);

            if (duplicatedChildName != null)
            {
                throw new InvalidOperationException(
                    "Danh sách mẫu có các danh mục con bị trùng tên.");
            }

            if (childGroup.Any(template =>
                    NormalizeName(template.Name) ==
                    NormalizeName("Khác")))
            {
                throw new InvalidOperationException(
                    "Danh mục 'Khác' phải do hệ thống tự động tạo.");
            }
        }
    }

    private static void ValidateCategoryType(
        CategoryType categoryType)
    {
        if (!Enum.IsDefined(
                typeof(CategoryType),
                categoryType))
        {
            throw new ArgumentException(
                "Loại danh mục không hợp lệ.");
        }
    }

    private static SpendingPriority ResolveSpendingPriority(
        CategoryType categoryType,
        SpendingPriority? requestedPriority,
        SpendingPriority defaultPriority =
            SpendingPriority.Essential)
    {
        ValidateCategoryType(categoryType);

        if (categoryType != CategoryType.Expense)
        {
            return SpendingPriority.Essential;
        }

        var spendingPriority =
            requestedPriority ??
            defaultPriority;

        if (!Enum.IsDefined(
                typeof(SpendingPriority),
                spendingPriority))
        {
            throw new ArgumentException(
                "Mức độ ưu tiên chi tiêu không hợp lệ.");
        }

        return spendingPriority;
    }

    private async Task<bool> IsNameDuplicatedAsync(
        int userId,
        int? parentCategoryId,
        string normalizedName,
        int? excludeCategoryId = null)
    {
        return await _context.UserCategories.AnyAsync(c =>
            c.UserId == userId &&
            c.ParentCategoryId == parentCategoryId &&
            c.NormalizedName == normalizedName &&
            (!excludeCategoryId.HasValue ||
             c.Id != excludeCategoryId.Value));
    }

    private static void ValidateName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new ArgumentException(
                "Tên danh mục không được để trống.");
        }

        if (name.Trim().Length > 100)
        {
            throw new ArgumentException(
                "Tên danh mục không được vượt quá 100 ký tự.");
        }
    }

    private static string NormalizeIcon(string? icon)
    {
        return string.IsNullOrWhiteSpace(icon)
            ? "Tag"
            : icon.Trim();
    }

    private static string NormalizeColor(string? color)
    {
        return string.IsNullOrWhiteSpace(color)
            ? "#000000"
            : color.Trim().ToUpperInvariant();
    }

    internal static string NormalizeName(string value)
    {
        var decomposed = value
            .Trim()
            .Normalize(NormalizationForm.FormD);

        var builder = new StringBuilder();

        foreach (var character in decomposed)
        {
            var category = CharUnicodeInfo.GetUnicodeCategory(character);

            if (category != UnicodeCategory.NonSpacingMark)
            {
                builder.Append(character);
            }
        }

        return builder
            .ToString()
            .Normalize(NormalizationForm.FormC)
            .ToUpperInvariant();
    }
}