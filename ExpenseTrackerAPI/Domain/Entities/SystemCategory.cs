using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Domain.Entities;

/// <summary>
/// Danh mục mẫu hệ thống đề xuất
/// </summary>
public class CategoryTemplate
{
    [Key]
    public int Id { get; set; }

    /// <summary>
    /// Mã nghiệp vụ ổn định, ví dụ: FOOD, FOOD_COFFEE, SALARY.
    /// </summary>
    [Required]
    [MaxLength(50)]
    public string Code { get; set; } = string.Empty;

    /// <summary>
    /// Tên mặc định của danh mục.
    /// </summary>
    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [Required]
    [MaxLength(50)]
    public string Icon { get; set; } = "tag";

    [Required]
    [MaxLength(20)]
    public string Color { get; set; } = "#000000";

    /// <summary>
    /// Mô tả danh mục hệ thống.
    /// </summary>
    [MaxLength(500)]
    public string? Description { get; set; }

    /// <summary>
    /// Loại danh mục 
    /// </summary>
    [Required]
    public CategoryType Type { get; set; }
    public SpendingPriority SpendingPriority { get; set; } = SpendingPriority.Essential;
    /// <summary>
    /// SystemCategory cha.
    /// </summary>
    public int? ParentTemplateId  { get; set; }

    [ForeignKey(nameof(ParentTemplateId))]
    [JsonIgnore]
    public virtual CategoryTemplate? ParentTemplate  { get; set; }

    /// <summary>
    /// Danh sách SystemCategory con.
    /// Hệ thống chỉ cho phép tối đa hai cấp.
    /// </summary>
    [JsonIgnore]
    public virtual ICollection<CategoryTemplate> Children { get; set; } = new List<CategoryTemplate>();

    /// <summary>
    /// Đánh dấu đây là danh mục con "Khác".
    /// </summary>
    public bool IsFallback { get; set; } = false;

    /// <summary>
    /// Còn hiển thị trong danh sách đề xuất không
    /// </summary>
    public bool IsActive { get; set; } = false;

    /// <summary>
    /// Thứ tự hiển thị trong danh sách đề xuất.
    /// </summary>
    public int SortOrder { get; set; } = 0;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }
}