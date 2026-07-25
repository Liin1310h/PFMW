using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.Interfaces;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

public sealed class ForecastSurveyService : IForecastSurveyService
{
    private readonly AppDbContext _context;

    public ForecastSurveyService(
        AppDbContext context)
    {
        _context = context;
    }

    public async Task<ForecastSurveyDto> GetAsync(
        int userId,
        CancellationToken cancellationToken = default)
    {
        if (userId <= 0)
            throw new ArgumentOutOfRangeException(nameof(userId));

        var profile = await _context.UserForecastProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(
                profile => profile.UserId == userId,
                cancellationToken);

        /*
         * Chưa có survey thì trả cấu hình mặc định.
         * Frontend dựa vào IsCompleted để mở onboarding.
         */
        if (profile is null)
        {
            return new ForecastSurveyDto
            {
                Currency = "VND",
                MonthlyVariableBudget = 0,
                WeekendMultiplier = 1m,
                ActiveSpendingDaysPerWeek = 7,
                IsCompleted = false
            };
        }

        return MapDto(profile);
    }

    public async Task<ForecastSurveyDto> SaveAsync(
        int userId,
        SaveForecastSurveyRequest request,
        CancellationToken cancellationToken = default)
    {
        if (userId <= 0)
            throw new ArgumentOutOfRangeException(nameof(userId));

        ArgumentNullException.ThrowIfNull(request);

        var currency = NormalizeCurrency(request.Currency);

        var userExists = await _context.Users
            .AsNoTracking()
            .AnyAsync(
                user => user.Id == userId,
                cancellationToken);

        if (!userExists)
        {
            throw new KeyNotFoundException(
                "Không tìm thấy người dùng.");
        }

        var profile = await _context.UserForecastProfiles
            .FirstOrDefaultAsync(
                profile => profile.UserId == userId,
                cancellationToken);

        var now = DateTime.UtcNow;

        if (profile is null)
        {
            profile = new UserForecastProfile
            {
                UserId = userId,
                Currency = currency,

                MonthlyVariableBudget =
                    request.MonthlyVariableBudget,

                WeekendMultiplier =
                    request.WeekendMultiplier,

                ActiveSpendingDaysPerWeek =
                    request.ActiveSpendingDaysPerWeek,

                SurveyCompletedAt = now,
                CreatedAt = now
            };

            _context.UserForecastProfiles.Add(profile);
        }
        else
        {
            profile.Currency = currency;

            profile.MonthlyVariableBudget =
                request.MonthlyVariableBudget;

            profile.WeekendMultiplier =
                request.WeekendMultiplier;

            profile.ActiveSpendingDaysPerWeek =
                request.ActiveSpendingDaysPerWeek;

            /*
             * Nếu survey cũ chưa hoàn thành thì đánh dấu hoàn thành.
             * Khi chỉnh sửa sau này không đổi ngày hoàn thành ban đầu.
             */
            profile.SurveyCompletedAt ??= now;
            profile.UpdatedAt = now;
        }

        await _context.SaveChangesAsync(
            cancellationToken);

        return MapDto(profile);
    }

    private static ForecastSurveyDto MapDto(
        UserForecastProfile profile)
    {
        return new ForecastSurveyDto
        {
            Currency = NormalizeCurrency(profile.Currency),

            MonthlyVariableBudget =
                profile.MonthlyVariableBudget,

            WeekendMultiplier =
                profile.WeekendMultiplier,

            ActiveSpendingDaysPerWeek =
                profile.ActiveSpendingDaysPerWeek,

            IsCompleted =
                profile.SurveyCompletedAt.HasValue,

            SurveyCompletedAt =
                profile.SurveyCompletedAt,

            UpdatedAt =
                profile.UpdatedAt
        };
    }

    private static string NormalizeCurrency(string? currency)
    {
        if (string.IsNullOrWhiteSpace(currency))
            return "VND";

        var normalized = currency.Trim().ToUpperInvariant();

        if (normalized.Length is < 3 or > 10)
        {
            throw new ArgumentException(
                "Đơn vị tiền tệ không hợp lệ.",
                nameof(currency));
        }

        return normalized;
    }
}