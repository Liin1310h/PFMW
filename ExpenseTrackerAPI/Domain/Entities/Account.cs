using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace ExpenseTrackerAPI.Domain.Entities;

public class Account
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [Required]
    [MaxLength(30)]
    public string Type { get; set; } = "Cash";

    [Required]
    [Column(TypeName = "decimal(18,2)")]
    public decimal Balance { get; set; }

    [Required]
    [MaxLength(10)]
    public string Currency { get; set; } = "VND";

    [MaxLength(20)]
    public string? Color { get; set; }

    [MaxLength(500)]
    public string? Logo { get; set; }
    public bool IsArchived { get; set; } = false;
     public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }
    [Required]
    public int UserId { get; set; }
    [ForeignKey("UserId")]
    [JsonIgnore]
    public virtual User User { get; set; } = null!;
    [JsonIgnore]
    public virtual ICollection<Transaction> TransactionsFrom { get; set; } = new List<Transaction>();

    [JsonIgnore]
    public virtual ICollection<Transaction> TransactionsTo { get; set; } = new List<Transaction>();
}