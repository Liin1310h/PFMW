using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Domain.Entities;

/// <summary>
/// Danh mục người dùng.
/// </summary>
public class UserCategory
{
    [Key]
    public int Id { get; set; }

    /// <summary>
    /// Người dùng sở hữu danh mục.
    /// </summary>
    [Required]
    public int UserId { get; set; }

    [ForeignKey(nameof(UserId))]
    [JsonIgnore]
    public virtual User User { get; set; } = null!;

    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Tên đã chuẩn hóa để kiểm tra trùng lặp.
    /// </summary>
    [Required]
    [MaxLength(100)]
    public string NormalizedName { get; set; } = string.Empty;

    [Required]
    [MaxLength(50)]
    public string Icon { get; set; } = "tag";

    [Required]
    [MaxLength(20)]
    public string Color { get; set; } = "#000000";

    [MaxLength(500)]
    public string? Description { get; set; }

    [Required]
    public CategoryType Type { get; set; }

    /// <summary>
    /// UserCategory cha.
    /// </summary>
    public int? ParentCategoryId { get; set; }

    [ForeignKey(nameof(ParentCategoryId))]
    [JsonIgnore]
    public virtual UserCategory? ParentCategory { get; set; }

    /// <summary>
    /// Danh sách UserCategory con.
    /// </summary>
    [JsonIgnore]
    public virtual ICollection<UserCategory> Children { get; set; }
        = new List<UserCategory>();

    public SpendingPriority SpendingPriority { get; set; } = SpendingPriority.Essential;
    /// <summary>
    /// Đánh dấu danh mục con mang ý nghĩa "Khác".
    /// </summary>
    public bool IsFallback { get; set; } = false;

    /// <summary>
    /// Category đã được lưu trữ và không hiển thị khi tạo giao dịch mới.
    /// Dữ liệu giao dịch cũ vẫn giữ nguyên.
    /// </summary>
    public bool IsArchived { get; set; } = false;

    /// <summary>
    /// Thứ tự hiển thị của danh mục đối với người dùng.
    /// </summary>
    public int SortOrder { get; set; } = 0;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }

    /// <summary>
    /// Các giao dịch thuộc danh mục này.
    /// </summary>
    [JsonIgnore]
    public virtual ICollection<Transaction> Transactions { get; set; } = new List<Transaction>();

    [JsonIgnore]
    public virtual ICollection<Budget> Budgets { get; set; } = new List<Budget>();

    [JsonIgnore]
    public virtual ICollection<DefaultBudget> DefaultBudgets { get; set; } = new List<DefaultBudget>();
}