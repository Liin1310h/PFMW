using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Domain.Entities;

/// <summary>
/// Ngân sách thực tế của một danh mục
/// trong một tháng cụ thể.
/// </summary>
public class Budget
{
    [Key]
    public int Id { get; set; }

    /// <summary>
    /// Danh mục người dùng được đặt ngân sách.
    /// </summary>
    public int UserCategoryId { get; set; }

    [ForeignKey(nameof(UserCategoryId))]
    [JsonIgnore]
    public virtual UserCategory UserCategory { get; set; } = null!;

    /// <summary>
    /// Tháng áp dụng ngân sách.
    ///
    /// Luôn lưu ngày đầu tiên của tháng,
    /// ví dụ 2026-07-01.
    /// </summary>
    [Column(TypeName = "date")]
    public DateOnly PeriodStart { get; set; }

    /// <summary>
    /// Số tiền ngân sách của tháng.
    ///
    /// Giá trị 0 có thể được sử dụng để tắt ngân sách
    /// được sinh từ DefaultBudget trong riêng tháng này.
    /// </summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal Amount { get; set; }

    /// <summary>
    /// Loại tiền tệ của ngân sách.
    /// </summary>
    [Required]
    [MaxLength(10)]
    public string Currency { get; set; } = "VND";

    /// <summary>
    /// Nguồn tạo ngân sách:
    /// do người dùng tạo thủ công hoặc được sinh
    /// từ cấu hình DefaultBudget.
    /// </summary>
    public BudgetSource Source { get; set; }
        = BudgetSource.Manual;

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
    /// Cho biết ngân sách danh mục con được hệ thống
    /// tự gán bằng phần tiền còn lại của ngân sách cha.
    ///
    /// Ví dụ ngân sách cha là 10 triệu, các con đã được
    /// chia 8 triệu và chỉ còn một con chưa được chia,
    /// con cuối cùng được tự gán 2 triệu.
    /// </summary>
    public bool IsAutoAllocated { get; set; } = false;

    /// <summary>
    /// Cho biết Budget được sinh từ DefaultBudget
    /// đã bị người dùng thay đổi trong tháng này.
    /// </summary>
    public bool IsCustomized { get; set; } = false;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }
}