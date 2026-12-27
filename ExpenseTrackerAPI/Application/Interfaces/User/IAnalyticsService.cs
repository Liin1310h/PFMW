using ExpenseTrackerAPI.Application.DTOs;

namespace ExpenseTrackerAPI.Application.Interfaces.User;

public interface IAnalyticsService
{
    Task<BalanceChartDto> GetChartAsync(int userId, string range, string currency);
    Task<CategoryChartDto> GetCategoryChartAsync(int userId, string range, string currency);
    Task<CategoryChartDto> GetCategoryChartAsync(int userId, DateTime fromDate, DateTime toDate, string currency);
    Task<MonthOutlookDto> GetMonthOutlookAsync(int userId, string currency);
    Task<TransactionChartDto> GetDailySummaryAsync(int userId, DateTime fromDate, DateTime toDate, string currency);
}