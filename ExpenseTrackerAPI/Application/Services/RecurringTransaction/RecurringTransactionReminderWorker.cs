using System.Globalization;
using ExpenseTrackerAPI.Application.Interfaces.Notifications;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace ExpenseTrackerAPI.Application.Services;

/// <summary>
/// Tạo thông báo khi khoản chi định kỳ đến ngày phát sinh.
/// Worker không tự tạo Transaction, không trừ số dư
/// và không thay đổi NextOccurrenceDate.
/// </summary>
public sealed class RecurringTransactionReminderWorker
    : BackgroundService
{
    private const string NotificationType =
        "RECURRING_TRANSACTION_DUE";

    private const string RedirectUrl =
        "/recurring-transactions";

    private static readonly TimeSpan CheckInterval =
        TimeSpan.FromMinutes(15);

    private readonly IServiceScopeFactory _scopeFactory;

    private readonly ILogger<
        RecurringTransactionReminderWorker> _logger;

    public RecurringTransactionReminderWorker(
        IServiceScopeFactory scopeFactory,
        ILogger<RecurringTransactionReminderWorker> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(
        CancellationToken stoppingToken)
    {
        _logger.LogInformation(
            "Recurring transaction reminder worker started.");

        /*
         * Chạy ngay khi backend khởi động.
         */
        await ProcessSafelyAsync(stoppingToken);

        using var timer =
            new PeriodicTimer(CheckInterval);

        try
        {
            while (await timer.WaitForNextTickAsync(
                       stoppingToken))
            {
                await ProcessSafelyAsync(stoppingToken);
            }
        }
        catch (OperationCanceledException)
            when (stoppingToken.IsCancellationRequested)
        {
            // Backend dừng bình thường.
        }

        _logger.LogInformation(
            "Recurring transaction reminder worker stopped.");
    }

    private async Task ProcessSafelyAsync(
        CancellationToken cancellationToken)
    {
        try
        {
            var today = GetVietnamToday();

            var candidates =
                await GetDueCandidatesAsync(
                    today,
                    cancellationToken);

            foreach (var candidate in candidates)
            {
                if (cancellationToken.IsCancellationRequested)
                {
                    return;
                }

                await SendReminderSafelyAsync(
                    candidate,
                    today,
                    cancellationToken);
            }
        }
        catch (OperationCanceledException)
            when (cancellationToken.IsCancellationRequested)
        {
            // Backend dừng bình thường.
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "Failed to process recurring transaction reminders.");
        }
    }

    private async Task<List<ReminderCandidate>>
        GetDueCandidatesAsync(
            DateOnly today,
            CancellationToken cancellationToken)
    {
        await using var scope =
            _scopeFactory.CreateAsyncScope();

        var context =
            scope.ServiceProvider
                .GetRequiredService<AppDbContext>();

        /*
         * Không query trực tiếp NextOccurrenceDate == today,
         * vì giá trị trong DB có thể đã cũ.
         */
        var rows = await context.RecurringTransactions
            .AsNoTracking()
            .Where(recurring =>
                recurring.IsActive &&
                recurring.IsReminderEnabled &&
                (
                    !recurring.EndDate.HasValue ||
                    recurring.EndDate.Value >= today
                ))
            .Select(recurring => new ReminderCandidate
            {
                Id = recurring.Id,
                UserId = recurring.UserId,
                Name = recurring.Name,
                Amount = recurring.Amount,
                Currency = recurring.Currency,
                Frequency = recurring.Frequency,
                Interval = recurring.Interval,
                StartDate = recurring.StartDate,
                NextOccurrenceDate =
                    recurring.NextOccurrenceDate,
                EndDate = recurring.EndDate
            })
            .ToListAsync(cancellationToken);

        var dueCandidates =
            new List<ReminderCandidate>();

        foreach (var row in rows)
        {
            var searchFrom =
                row.NextOccurrenceDate > today
                    ? row.NextOccurrenceDate
                    : today;

            var effectiveOccurrence =
                RecurrenceCalculator
                    .GetFirstOccurrenceOnOrAfter(
                        row.StartDate,
                        searchFrom,
                        row.Frequency,
                        row.Interval);

            if (effectiveOccurrence != today)
            {
                continue;
            }

            if (row.EndDate.HasValue &&
                effectiveOccurrence > row.EndDate.Value)
            {
                continue;
            }

            dueCandidates.Add(row);
        }

        return dueCandidates;
    }

    private async Task SendReminderSafelyAsync(
        ReminderCandidate candidate,
        DateOnly occurrenceDate,
        CancellationToken cancellationToken)
    {
        /*
         * Mỗi khoản dùng một scope riêng để một lỗi DB
         * không ảnh hưởng các khoản còn lại.
         */
        await using var scope =
            _scopeFactory.CreateAsyncScope();

        var context =
            scope.ServiceProvider
                .GetRequiredService<AppDbContext>();

        var notificationService =
            scope.ServiceProvider
                .GetRequiredService<INotificationService>();

        var pushNotificationService =
            scope.ServiceProvider
                .GetRequiredService<IPushNotificationService>();

        var referenceKey =
            $"{NotificationType}:" +
            $"{candidate.Id}:" +
            $"{occurrenceDate:yyyy-MM-dd}";

        var notificationExists =
            await context.Notifications
                .AsNoTracking()
                .AnyAsync(
                    notification =>
                        notification.UserId == candidate.UserId &&
                        notification.Type == NotificationType &&
                        notification.ReferenceKey == referenceKey,
                    cancellationToken);

        if (notificationExists)
        {
            return;
        }

        var title =
            "Đến hạn khoản chi định kỳ";

        var formattedAmount =
            candidate.Amount.ToString(
                "N0",
                CultureInfo.GetCultureInfo("vi-VN"));

        var message =
            $"Hôm nay đến hạn \"{candidate.Name}\" " +
            $"với số tiền {formattedAmount} " +
            $"{candidate.Currency}.";

        try
        {
            await notificationService.CreateAsync(
                userId: candidate.UserId,
                title: title,
                message: message,
                type: NotificationType,
                redirectUrl: RedirectUrl,
                referenceKey: referenceKey);

            await pushNotificationService.SendToUserAsync(
                userId: candidate.UserId,
                title: title,
                message: message,
                url: RedirectUrl);

            _logger.LogInformation(
                "Sent recurring reminder {RecurringId} " +
                "for user {UserId} on {Date}.",
                candidate.Id,
                candidate.UserId,
                occurrenceDate);
        }
        catch (DbUpdateException ex)
        {
            /*
             * Unique index UserId + Type + ReferenceKey
             * sẽ chặn khi nhiều instance tạo cùng lúc.
             */
            _logger.LogWarning(
                ex,
                "Recurring reminder {RecurringId} " +
                "for user {UserId} may already exist.",
                candidate.Id,
                candidate.UserId);
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "Failed to send recurring reminder " +
                "{RecurringId} for user {UserId}.",
                candidate.Id,
                candidate.UserId);
        }
    }

    private static DateOnly GetVietnamToday()
    {
        var zone = ResolveVietnamTimeZone();

        var localTime =
            TimeZoneInfo.ConvertTimeFromUtc(
                DateTime.UtcNow,
                zone);

        return DateOnly.FromDateTime(localTime);
    }

    private static TimeZoneInfo ResolveVietnamTimeZone()
    {
        foreach (var id in new[]
                 {
                     "Asia/Bangkok",
                     "SE Asia Standard Time"
                 })
        {
            try
            {
                return TimeZoneInfo
                    .FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        return TimeZoneInfo.Utc;
    }

    private sealed class ReminderCandidate
    {
        public int Id { get; init; }

        public int UserId { get; init; }

        public string Name { get; init; } =
            string.Empty;

        public decimal Amount { get; init; }

        public string Currency { get; init; } =
            "VND";

        public RecurringFrequency Frequency
        {
            get;
            init;
        }

        public int Interval { get; init; }

        public DateOnly StartDate { get; init; }

        public DateOnly NextOccurrenceDate
        {
            get;
            init;
        }

        public DateOnly? EndDate { get; init; }
    }
}