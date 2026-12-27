using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Domain.Entities;

public class Transaction
{
    [Key]
    public int Id { get; set; }
    /// <summary>
    /// Tiền tệ trước khi đổi
    /// </summary>
    [Required]
    [MaxLength(5)]
    public string Currency { get; set; } = "VND";
    /// <summary>
    /// Tiền tệ sau khi đổi
    /// </summary>
    [MaxLength(5)]
    public string? ConvertedCurrency { get; set; }
    /// <summary>
    /// Tiền gốc
    /// </summary>
    [Required]
    [Column(TypeName = "decimal(18,2)")]
    public decimal Amount { get; set; }
    /// <summary>
    /// Tiền sau khi đổi (nếu khác tiền tệ)
    /// </summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal? ConvertedAmount { get; set; }
    /// <summary>
    /// Số dư của fromAccount trước khi giao dịch
    /// </summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal BalanceBefore { get; set; }
    /// <summary>
    /// Số dư sau khi giao dịch
    /// </summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal BalanceAfter { get; set; }
    /// <summary>
    /// Note
    /// </summary>
    [MaxLength(500)]
    public string Note { get; set; } = string.Empty;
    /// <summary>
    /// Ngày giao dịch
    /// </summary>
    [Required]
    public DateTime TransactionDate { get; set; } = DateTime.UtcNow;
    /// <summary>
    /// Danh sách ảnh hóa đơn
    /// </summary>
    [JsonIgnore]
    public virtual ICollection<TransactionImage> TransactionImages { get; set; } = new List<TransactionImage>();
    /// <summary>
    /// Loại giao dịch
    /// "expense", "income", "lend", "borrow", "transfer"
    /// </summary>
    [Required]
    public TransactionType Type { get; set; } = TransactionType.Expense;

    public ForecastTreatment ForecastTreatment { get; set; } = ForecastTreatment.Normal;

    /// <summary>
    /// Chủ sở hữu giao dịch
    /// </summary>
    [Required]
    public int UserId { get; set; }
    [JsonIgnore]
    [ForeignKey("UserId")]
    public virtual User? User { get; set; }

    public int? FromAccountId { get; set; }
    [JsonIgnore]
    [ForeignKey("FromAccountId")]
    public virtual Account? FromAccount { get; set; }

    public int? ToAccountId { get; set; }
    [JsonIgnore]
    [ForeignKey("ToAccountId")]
    public virtual Account? ToAccount { get; set; }

    public int? UserCategoryId { get; set; }
    [JsonIgnore]
    [ForeignKey("UserCategoryId")]
    public virtual UserCategory? UserCategory { get; set; }

    public int? LoanId { get; set; }
    [ForeignKey("LoanId")]
    [JsonIgnore]
    public virtual Loan? Loan { get; set; }
}