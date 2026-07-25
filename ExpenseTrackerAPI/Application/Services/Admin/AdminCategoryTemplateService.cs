using System.Text.RegularExpressions;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.Admin;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services.Admin;

public class AdminCategoryTemplateService : IAdminCategoryTemplateService
{
    private readonly AppDbContext _context;

    public AdminCategoryTemplateService(AppDbContext context)
    {
        _context = context;
    }

    /// <summary>
    /// Lấy danh sách CategoryTemplate cấp gốc kèm các template con.
    /// </summary>
    public async Task<IReadOnlyList<AdminCategoryTemplateDto>>
        GetTemplatesAsync(
            string? search,
            bool includeInactive = true)
    {
        var roots = await _context.CategoryTemplates
            .AsNoTracking()
            .Where(x => x.ParentTemplateId == null)
            .Include(x => x.Children)
            .OrderBy(x => x.SortOrder)
            .ThenBy(x => x.Name)
            .ToListAsync();

        if (!includeInactive)
        {
            roots = roots
                .Where(x => x.IsActive)
                .ToList();
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var keyword = search.Trim();

            roots = roots
                .Where(root =>
                    MatchesSearch(root, keyword) ||
                    root.Children.Any(child =>
                        (includeInactive || child.IsActive) &&
                        MatchesSearch(child, keyword)))
                .ToList();
        }

        return roots
            .Select(root => MapToDto(root, includeInactive))
            .ToList();
    }

    /// <summary>
    /// Lấy chi tiết một CategoryTemplate.
    /// </summary>
    public async Task<AdminCategoryTemplateDto>
        GetTemplateByIdAsync(int id)
    {
        var template = await _context.CategoryTemplates
            .AsNoTracking()
            .Include(x => x.Children)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (template == null)
        {
            throw new KeyNotFoundException(
                "Danh mục mẫu không tồn tại.");
        }

        return MapToDto(template, includeInactive: true);
    }

    /// <summary>
    /// Tạo CategoryTemplate cha hoặc con.
    ///
    /// Khi thêm CategoryTemplate con đầu tiên,
    /// hệ thống tự tạo hoặc khôi phục template "Khác".
    /// </summary>
    public async Task<AdminCategoryTemplateDto>
        CreateTemplateAsync(
            CreateCategoryTemplateRequest request)
    {
        ValidateCreateRequest(request);

        var code = NormalizeCode(request.Code);
        var name = NormalizeName(request.Name);
        var icon = NormalizeIcon(request.Icon);
        var color = NormalizeColor(request.Color);
        var description = NormalizeDescription(request.Description);

        var codeExists = await _context.CategoryTemplates
            .AnyAsync(x => x.Code == code);

        if (codeExists)
        {
            throw new InvalidOperationException(
                "Mã danh mục mẫu đã tồn tại.");
        }

        CategoryTemplate? parent = null;

        if (request.ParentTemplateId.HasValue)
        {
            parent = await _context.CategoryTemplates
                .Include(x => x.Children)
                .FirstOrDefaultAsync(x =>
                    x.Id == request.ParentTemplateId.Value);

            if (parent == null)
            {
                throw new KeyNotFoundException(
                    "Danh mục mẫu cha không tồn tại.");
            }

            if (!parent.IsActive)
            {
                throw new InvalidOperationException(
                    "Không thể thêm danh mục con vào danh mục mẫu đã ngừng đề xuất.");
            }

            if (parent.ParentTemplateId != null)
            {
                throw new InvalidOperationException(
                    "Hệ thống chỉ cho phép danh mục mẫu tối đa hai cấp.");
            }

            if (parent.Type != request.Type)
            {
                throw new InvalidOperationException(
                    "Danh mục con phải cùng loại với danh mục cha.");
            }

            if (string.Equals(
                    name,
                    "Khác",
                    StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException(
                    "Danh mục 'Khác' được hệ thống tự động quản lý.");
            }
        }

        var nameExists = await IsNameDuplicatedAsync(
            name,
            request.Type,
            request.ParentTemplateId);

        if (nameExists)
        {
            throw new InvalidOperationException(
                "Tên danh mục mẫu đã tồn tại trong cùng nhóm.");
        }

        var spendingPriority = ResolveSpendingPriority(
            request.Type,
            request.SpendingPriority,
            parent?.SpendingPriority ??
            SpendingPriority.Essential);

        await using var dbTransaction =
            await _context.Database.BeginTransactionAsync();

        try
        {
            var template = new CategoryTemplate
            {
                Code = code,
                Name = name,
                Type = request.Type,
                ParentTemplateId = request.ParentTemplateId,
                Icon = icon,
                Color = color,
                Description = description,
                SpendingPriority = spendingPriority,
                IsFallback = false,
                IsActive = true,
                SortOrder = request.SortOrder,
                CreatedAt = DateTime.UtcNow
            };

            _context.CategoryTemplates.Add(template);
            await _context.SaveChangesAsync();

            if (parent != null)
            {
                var fallback = parent.Children
                    .FirstOrDefault(x => x.IsFallback);

                if (fallback == null)
                {
                    var fallbackCode = $"{parent.Code}_OTHER";

                    var fallbackCodeExists =
                        await _context.CategoryTemplates.AnyAsync(x =>
                            x.Code == fallbackCode);

                    if (fallbackCodeExists)
                    {
                        throw new InvalidOperationException(
                            $"Không thể tự tạo danh mục 'Khác' vì mã " +
                            $"'{fallbackCode}' đã tồn tại.");
                    }

                    fallback = new CategoryTemplate
                    {
                        Code = fallbackCode,
                        Name = "Khác",
                        Type = parent.Type,
                        ParentTemplateId = parent.Id,
                        Icon = "ellipsis",
                        Color = parent.Color,
                        Description =
                            $"Các khoản khác thuộc nhóm {parent.Name}.",
                        SpendingPriority =
                            parent.SpendingPriority,
                        IsFallback = true,
                        IsActive = true,
                        SortOrder = int.MaxValue,
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.CategoryTemplates.Add(fallback);
                }
                else
                {
                    fallback.SpendingPriority =
                        parent.SpendingPriority;

                    if (!fallback.IsActive)
                    {
                        fallback.IsActive = true;
                    }

                    fallback.UpdatedAt = DateTime.UtcNow;
                }

                parent.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();
            }

            await dbTransaction.CommitAsync();

            return await GetTemplateByIdAsync(template.Id);
        }
        catch
        {
            await dbTransaction.RollbackAsync();
            throw;
        }
    }

    /// <summary>
    /// Chỉ cập nhật thông tin hiển thị.
    /// Không thay đổi Code, Type, ParentTemplateId hoặc IsFallback.
    /// SpendingPriority được cập nhật riêng cho template hiện tại.
    /// Nếu là template cha thì fallback "Khác" được đồng bộ theo cha.
    /// </summary>
    public async Task<AdminCategoryTemplateDto>
        UpdateTemplateAsync(
            int id,
            UpdateCategoryTemplateRequest request)
    {
        var template = await _context.CategoryTemplates
            .Include(x => x.Children)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (template == null)
        {
            throw new KeyNotFoundException(
                "Danh mục mẫu không tồn tại.");
        }

        ValidateName(request.Name);

        var name = NormalizeName(request.Name);

        var nameExists = await IsNameDuplicatedAsync(
            name,
            template.Type,
            template.ParentTemplateId,
            excludeTemplateId: id);

        if (nameExists)
        {
            throw new InvalidOperationException(
                "Tên danh mục mẫu đã tồn tại trong cùng nhóm.");
        }

        SpendingPriority spendingPriority;

        if (template.IsFallback)
        {
            if (!template.ParentTemplateId.HasValue)
            {
                throw new InvalidOperationException(
                    "Danh mục mẫu 'Khác' không có danh mục cha hợp lệ.");
            }

            var parentPriority = await _context.CategoryTemplates
                .AsNoTracking()
                .Where(x =>
                    x.Id == template.ParentTemplateId.Value)
                .Select(x =>
                    (SpendingPriority?)x.SpendingPriority)
                .SingleOrDefaultAsync();

            if (!parentPriority.HasValue)
            {
                throw new InvalidOperationException(
                    "Danh mục mẫu cha không còn tồn tại.");
            }

            spendingPriority =
                parentPriority.Value;
        }
        else
        {
            spendingPriority =
                ResolveSpendingPriority(
                    template.Type,
                    request.SpendingPriority,
                    template.SpendingPriority);
        }

        var priorityChanged =
            template.SpendingPriority !=
            spendingPriority;

        template.Name = name;
        template.Icon = NormalizeIcon(request.Icon);
        template.Color = NormalizeColor(request.Color);
        template.Description =
            NormalizeDescription(request.Description);
        template.SortOrder = request.SortOrder;
        template.SpendingPriority =
            spendingPriority;
        template.UpdatedAt = DateTime.UtcNow;

        if (template.ParentTemplateId == null &&
            priorityChanged)
        {
            var fallback = template.Children
                .FirstOrDefault(x =>
                    x.IsFallback);

            if (fallback != null)
            {
                fallback.SpendingPriority =
                    spendingPriority;
                fallback.UpdatedAt =
                    DateTime.UtcNow;
            }
        }

        await _context.SaveChangesAsync();

        return await GetTemplateByIdAsync(template.Id);
    }

    /// <summary>
    /// Ngừng đề xuất CategoryTemplate.
    ///
    /// Nếu ngừng Category con cuối cùng thì template "Khác"
    /// cũng được ngừng để Category cha trở thành template độc lập.
    /// </summary>
    public async Task DeactivateTemplateAsync(int id)
    {
        var template = await _context.CategoryTemplates
            .FirstOrDefaultAsync(x => x.Id == id);

        if (template == null)
        {
            throw new KeyNotFoundException(
                "Danh mục mẫu không tồn tại.");
        }

        if (!template.IsActive)
            return;

        if (template.ParentTemplateId == null)
        {
            // Không thay đổi trạng thái từng child.
            // Khi parent inactive, toàn bộ nhánh không được đề xuất.
            template.IsActive = false;
            template.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return;
        }

        var siblings = await _context.CategoryTemplates
            .Where(x =>
                x.ParentTemplateId == template.ParentTemplateId)
            .ToListAsync();

        if (template.IsFallback)
        {
            var hasActiveRegularChild = siblings.Any(x =>
                !x.IsFallback &&
                x.IsActive);

            if (hasActiveRegularChild)
            {
                throw new InvalidOperationException(
                    "Không thể ngừng danh mục 'Khác' khi nhóm vẫn còn danh mục con đang hoạt động.");
            }

            template.IsActive = false;
            template.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return;
        }

        template.IsActive = false;
        template.UpdatedAt = DateTime.UtcNow;

        var hasOtherActiveRegularChild = siblings.Any(x =>
            x.Id != template.Id &&
            !x.IsFallback &&
            x.IsActive);

        if (!hasOtherActiveRegularChild)
        {
            var fallback = siblings.FirstOrDefault(x =>
                x.IsFallback &&
                x.IsActive);

            if (fallback != null)
            {
                fallback.IsActive = false;
                fallback.UpdatedAt = DateTime.UtcNow;
            }
        }

        await _context.SaveChangesAsync();
    }

    /// <summary>
    /// Khôi phục CategoryTemplate đã ngừng đề xuất.
    /// </summary>
    public async Task RestoreTemplateAsync(int id)
    {
        var template = await _context.CategoryTemplates
            .FirstOrDefaultAsync(x => x.Id == id);

        if (template == null)
        {
            throw new KeyNotFoundException(
                "Danh mục mẫu không tồn tại.");
        }

        if (template.IsActive)
            return;

        if (template.ParentTemplateId == null)
        {
            template.IsActive = true;
            template.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return;
        }

        var parent = await _context.CategoryTemplates
            .FirstOrDefaultAsync(x =>
                x.Id == template.ParentTemplateId.Value);

        if (parent == null)
        {
            throw new InvalidOperationException(
                "Danh mục mẫu cha không còn tồn tại.");
        }

        if (!parent.IsActive)
        {
            throw new InvalidOperationException(
                "Danh mục mẫu cha đang ngừng đề xuất. " +
                "Hãy khôi phục danh mục cha trước.");
        }

        var siblings = await _context.CategoryTemplates
            .Where(x =>
                x.ParentTemplateId == template.ParentTemplateId)
            .ToListAsync();

        if (template.IsFallback)
        {
            var hasActiveRegularChild = siblings.Any(x =>
                !x.IsFallback &&
                x.IsActive);

            if (!hasActiveRegularChild)
            {
                throw new InvalidOperationException(
                    "Chỉ khôi phục danh mục 'Khác' khi nhóm có ít nhất một danh mục con đang hoạt động.");
            }

            template.IsActive = true;
            template.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return;
        }

        template.IsActive = true;
        template.UpdatedAt = DateTime.UtcNow;

        var fallback = siblings.FirstOrDefault(x => x.IsFallback);

        if (fallback != null && !fallback.IsActive)
        {
            fallback.IsActive = true;
            fallback.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();
    }

    /// <summary>
    /// Xóa cứng CategoryTemplate.
    ///
    /// Template phải được ngừng đề xuất trước khi xóa.
    /// Vì CategoryTemplate độc lập với UserCategory nên thao tác này
    /// không làm mất danh mục hoặc giao dịch của người dùng.
    /// </summary>
    public async Task DeleteTemplateAsync(int id)
    {
        var template = await _context.CategoryTemplates
            .Include(x => x.Children)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (template == null)
        {
            throw new KeyNotFoundException(
                "Danh mục mẫu không tồn tại.");
        }

        if (template.IsActive)
        {
            throw new InvalidOperationException(
                "Hãy ngừng đề xuất danh mục mẫu trước khi xóa.");
        }

        await using var dbTransaction =
            await _context.Database.BeginTransactionAsync();

        try
        {
            if (template.ParentTemplateId == null)
            {
                // Quan hệ self-reference đang dùng Restrict,
                // vì vậy phải xóa children trước.
                _context.CategoryTemplates.RemoveRange(
                    template.Children);

                _context.CategoryTemplates.Remove(template);

                await _context.SaveChangesAsync();
                await dbTransaction.CommitAsync();
                return;
            }

            var siblings = await _context.CategoryTemplates
                .Where(x =>
                    x.ParentTemplateId == template.ParentTemplateId)
                .ToListAsync();

            if (template.IsFallback)
            {
                var hasRegularChild = siblings.Any(x =>
                    !x.IsFallback);

                if (hasRegularChild)
                {
                    throw new InvalidOperationException(
                        "Không thể xóa riêng danh mục 'Khác' khi nhóm vẫn còn danh mục con.");
                }

                _context.CategoryTemplates.Remove(template);
            }
            else
            {
                var hasOtherRegularChild = siblings.Any(x =>
                    x.Id != template.Id &&
                    !x.IsFallback);

                _context.CategoryTemplates.Remove(template);

                // Nếu xóa Category con cuối cùng,
                // xóa luôn fallback để parent trở thành template độc lập.
                if (!hasOtherRegularChild)
                {
                    var fallback = siblings.FirstOrDefault(x =>
                        x.IsFallback);

                    if (fallback != null)
                    {
                        _context.CategoryTemplates.Remove(fallback);
                    }
                }
            }

            await _context.SaveChangesAsync();
            await dbTransaction.CommitAsync();
        }
        catch
        {
            await dbTransaction.RollbackAsync();
            throw;
        }
    }

    private async Task<bool> IsNameDuplicatedAsync(
        string name,
        CategoryType type,
        int? parentTemplateId,
        int? excludeTemplateId = null)
    {
        var normalizedName = NormalizeName(name)
            .ToLowerInvariant();

        return await _context.CategoryTemplates.AnyAsync(x =>
            x.Type == type &&
            x.ParentTemplateId == parentTemplateId &&
            x.Name.ToLower() == normalizedName &&
            (!excludeTemplateId.HasValue ||
             x.Id != excludeTemplateId.Value));
    }

    private static AdminCategoryTemplateDto MapToDto(
        CategoryTemplate template,
        bool includeInactive)
    {
        return new AdminCategoryTemplateDto
        {
            Id = template.Id,
            Code = template.Code,
            Name = template.Name,
            Type = template.Type,
            ParentTemplateId = template.ParentTemplateId,
            Icon = template.Icon,
            Color = template.Color,
            Description = template.Description,
            SpendingPriority =
                template.SpendingPriority,
            IsFallback = template.IsFallback,
            IsActive = template.IsActive,
            SortOrder = template.SortOrder,
            CreatedAt = template.CreatedAt,
            UpdatedAt = template.UpdatedAt,

            Children = template.Children
                .Where(x => includeInactive || x.IsActive)
                .OrderBy(x => x.SortOrder)
                .ThenBy(x => x.Name)
                .Select(x => MapToDto(
                    x,
                    includeInactive))
                .ToList()
        };
    }

    private static bool MatchesSearch(
        CategoryTemplate template,
        string keyword)
    {
        return template.Name.Contains(
                   keyword,
                   StringComparison.OrdinalIgnoreCase) ||
               template.Code.Contains(
                   keyword,
                   StringComparison.OrdinalIgnoreCase) ||
               (
                   template.Description != null &&
                   template.Description.Contains(
                       keyword,
                       StringComparison.OrdinalIgnoreCase)
               );
    }

    private static void ValidateCreateRequest(
        CreateCategoryTemplateRequest request)
    {
        ValidateName(request.Name);

        if (string.IsNullOrWhiteSpace(request.Code))
        {
            throw new ArgumentException(
                "Mã danh mục mẫu không được để trống.");
        }

        if (!Enum.IsDefined(request.Type))
        {
            throw new ArgumentException(
                "Loại danh mục mẫu không hợp lệ.");
        }

        _ = ResolveSpendingPriority(
            request.Type,
            request.SpendingPriority);
    }

    private static SpendingPriority ResolveSpendingPriority(
        CategoryType categoryType,
        SpendingPriority? requestedPriority,
        SpendingPriority defaultPriority =
            SpendingPriority.Essential)
    {
        if (requestedPriority.HasValue &&
            !Enum.IsDefined(
                typeof(SpendingPriority),
                requestedPriority.Value))
        {
            throw new ArgumentException(
                "Mức độ ưu tiên chi tiêu không hợp lệ.");
        }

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

    private static void ValidateName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new ArgumentException(
                "Tên danh mục mẫu không được để trống.");
        }

        if (NormalizeName(name).Length > 100)
        {
            throw new ArgumentException(
                "Tên danh mục mẫu không được vượt quá 100 ký tự.");
        }
    }

    private static string NormalizeName(string value)
    {
        return string.Join(
            " ",
            value.Trim().Split(
                ' ',
                StringSplitOptions.RemoveEmptyEntries));
    }

    private static string NormalizeCode(string value)
    {
        var code = value
            .Trim()
            .ToUpperInvariant()
            .Replace("-", "_")
            .Replace(" ", "_");

        code = Regex.Replace(
            code,
            @"[^A-Z0-9_]",
            string.Empty);

        code = Regex.Replace(
            code,
            @"_+",
            "_");

        code = code.Trim('_');

        if (string.IsNullOrWhiteSpace(code))
        {
            throw new ArgumentException(
                "Mã danh mục mẫu không hợp lệ.");
        }

        if (code.Length > 50)
        {
            throw new ArgumentException(
                "Mã danh mục mẫu không được vượt quá 50 ký tự.");
        }

        return code;
    }

    private static string NormalizeIcon(string? value)
    {
        var icon = string.IsNullOrWhiteSpace(value)
            ? "tag"
            : value.Trim();

        if (icon.Length > 50)
        {
            throw new ArgumentException(
                "Tên icon không được vượt quá 50 ký tự.");
        }

        return icon;
    }

    private static string NormalizeColor(string? value)
    {
        var color = string.IsNullOrWhiteSpace(value)
            ? "#000000"
            : value.Trim().ToUpperInvariant();

        if (!Regex.IsMatch(
                color,
                "^#[0-9A-F]{6}$"))
        {
            throw new ArgumentException(
                "Màu phải có định dạng hex, ví dụ #FF0000.");
        }

        return color;
    }

    private static string? NormalizeDescription(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;

        var description = value.Trim();

        if (description.Length > 500)
        {
            throw new ArgumentException(
                "Mô tả không được vượt quá 500 ký tự.");
        }

        return description;
    }
}