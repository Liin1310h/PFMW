namespace ExpenseTrackerAPI.Domain.Entities;

public sealed class UserForecastProfile
{
    public int Id { get; set; }

    public int UserId { get; set; }

    public User User { get; set; } = null!;

    /// <summary>
    /// Ngân sách dành cho các khoản chi biến đổi
    /// trong một tháng.
    /// </summary>
    public decimal MonthlyVariableBudget { get; set; }

    /// <summary>
    /// Hệ số chi tiêu cuối tuần so với ngày thường.
    /// Ví dụ 1.2 nghĩa là cuối tuần chi nhiều hơn 20%.
    /// </summary>
    public decimal WeekendMultiplier { get; set; } = 1m;

    /// <summary>
    /// Số ngày người dùng thường phát sinh chi tiêu
    /// trong một tuần.
    /// </summary>
    public int ActiveSpendingDaysPerWeek { get; set; } = 7;

    /// <summary>
    /// Có giá trị khi người dùng đã hoàn thành survey.
    /// </summary>
    public DateTime? SurveyCompletedAt { get; set; }
    public string Currency {get;set;}="VND";
    public DateTime CreatedAt { get; set; }

    public DateTime? UpdatedAt { get; set; }
}