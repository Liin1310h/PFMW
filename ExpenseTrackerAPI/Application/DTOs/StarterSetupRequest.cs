namespace ExpenseTrackerAPI.Application.DTOs;

public class StarterSetupRequest
{
    /// <summary>Số tiền mặt người dùng đang có.</summary>
    public decimal OpeningBalance { get; set; }

    public string Currency { get; set; } = "VND";

    /// <summary>"en" thì tạo tên tiếng Anh, còn lại là tiếng Việt.</summary>
    public string Language { get; set; } = "vi";
}
