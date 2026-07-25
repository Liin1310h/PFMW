using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Domain.Entities;

/// <summary>
/// Cấu hình ngân sách mặc định của một danh mục
/// trong một khoảng thời gian có hiệu lực.
/// </summary>
public class DefaultBudget
{
    [Key]
    public int Id { get; set; }

    /// <summary>
    /// Danh mục người dùng được áp dụng
    /// ngân sách mặc định.
    /// </summary>
    public int UserCategoryId { get; set; }

    [ForeignKey(nameof(UserCategoryId))]
    [JsonIgnore]
    public virtual UserCategory UserCategory { get; set; } = null!;

    /// <summary>
    /// Số tiền ngân sách mặc định mỗi tháng.
    /// </summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal Amount { get; set; }

    /// <summary>
    /// Loại tiền tệ của ngân sách mặc định.
    /// </summary>
    [Required]
    [MaxLength(10)]
    public string Currency { get; set; } = "VND";

    /// <summary>
    /// Tháng bắt đầu có hiệu lực.
    ///
    /// Luôn lưu ngày đầu tiên của tháng,
    /// ví dụ 2026-07-01.
    /// </summary>
    [Column(TypeName = "date")]
    public DateOnly EffectiveFromMonth { get; set; }

    /// <summary>
    /// Tháng cuối cùng còn hiệu lực.
    ///
    /// Null nghĩa là ngân sách được áp dụng
    /// không giới hạn thời gian.
    /// </summary>
    [Column(TypeName = "date")]
    public DateOnly? EffectiveToMonth { get; set; }

    /// <summary>
    /// Cách ngân sách được hình thành.
    ///
    /// Individual:
    /// Ngân sách độc lập của danh mục con hoặc
    /// danh mục không có con.
    ///
    /// ManualParent:
    /// Ngân sách cha do người dùng nhập trực tiếp.
    ///
    /// AggregateFromChildren:
    /// Ngân sách cha do hệ thống tính bằng tổng
    /// ngân sách của tất cả danh mục con.
    /// </summary>
    public BudgetAggregationMode AggregationMode { get; set; }
        = BudgetAggregationMode.Individual;

    /// <summary>
    /// Cho biết ngân sách này được hệ thống tự phân bổ
    /// phần tiền còn lại từ ngân sách cha.
    ///
    /// Chỉ áp dụng cho ngân sách của danh mục con.
    /// </summary>
    public bool IsAutoAllocated { get; set; } = false;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }
}