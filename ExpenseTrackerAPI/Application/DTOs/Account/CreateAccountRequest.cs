using System.ComponentModel.DataAnnotations;

namespace ExpenseTrackerAPI.Application.DTOs;

public class CreateAccountRequest
{
    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [Required]
    [MaxLength(30)]
    public string Type { get; set; } = "Cash";

    public decimal Balance { get; set; }

    [Required]
    [MaxLength(10)]
    public string Currency { get; set; } = "VND";

    [MaxLength(20)]
    public string? Color { get; set; }

    [MaxLength(500)]
    public string? Logo { get; set; }
}