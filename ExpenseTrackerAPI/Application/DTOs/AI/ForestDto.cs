namespace ExpenseTrackerAPI.Application.DTOs;

public class ForecastResponseDto
{
    public string Date { get; set; } = string.Empty;
    public decimal PredictedAmount { get; set; }
    public decimal MinAmount { get; set; }
    public decimal MaxAmount { get; set; }
    public bool IsAiTrained { get; set; }
}

public class ForecastPayloadDto
{
    public int UserId { get; set; }
    public List<TransactionAiDto> Transactions { get; set; } = new();
    public OnboardingSurveyDto? Survey { get; set; }
}

public class TransactionAiDto
{
    public string Date { get; set; } = string.Empty;
    public decimal Amount { get; set; }
}

public class OnboardingSurveyDto
{
    public decimal MonthlySpend { get; set; }
    public string WeekendHabit { get; set; } = "Normal"; 
    public string FixedExpenseTiming { get; set; } = "None";
    public decimal FixedExpenseAmount { get; set; }
}