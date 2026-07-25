namespace ExpenseTrackerAPI.Application.DTOs;
public class AccountDto
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    public string Currency { get; set; } = string.Empty;
    public string Type { get; set; } = "Cash";
    public string? Color { get; set; }
    public string? Logo { get; set; }
    public decimal Balance { get; set; }
    public bool IsArchived { get; set; }
}
public class AccountsResponseDto
{
    public IEnumerable<AccountDto> Accounts { get; set; }
        = new List<AccountDto>();

    public decimal TotalBalance { get; set; }
}