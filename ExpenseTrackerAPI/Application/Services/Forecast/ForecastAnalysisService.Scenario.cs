using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.DTOs.Forecast.ML;
using ExpenseTrackerAPI.Application.Services.Forecast;

namespace ExpenseTrackerAPI.Application.Services;

/// <summary>
/// Thử tình huống mua: tính lịch trả rồi so số dư khi có và khi không có
/// món đó, dùng chung các đường mô phỏng của dự báo số dư.
/// </summary>
public sealed partial class ForecastAnalysisService
{
    public async Task<PurchaseScenarioDto> GetPurchaseScenarioAsync(
        int userId,
        PurchaseScenarioRequest request,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var currency = NormalizeCurrency(request.Currency);
        var fromDate = VietnamTime.Today.AddDays(1);
        var toDate = VietnamTime.Today.AddDays(request.HorizonDays);
        var purchaseDate = request.PurchaseDate ?? fromDate;

        if (purchaseDate < fromDate || purchaseDate > toDate)
        {
            throw new ArgumentException(
                "Ngày mua phải nằm trong khoảng dự báo.",
                nameof(request));
        }

        var plan = InstallmentPlanCalculator.Build(
            request.Price,
            request.DownPayment,
            request.Months,
            request.AnnualInterestRate,
            request.FeePercent,
            purchaseDate,
            amount => RoundMoney(currency, amount));

        var (forecast, mlRequest) = await PrepareBalanceForecastAsync(
            userId,
            currency,
            request.HorizonDays,
            182,
            null,
            cancellationToken);

        var result = new PurchaseScenarioDto
        {
            Currency = currency,
            GeneratedAt = DateTime.UtcNow,
            HasAccounts = forecast.HasAccounts,
            CurrentBalance = forecast.CurrentBalance,
            HorizonDays = request.HorizonDays,
            Confidence = forecast.Confidence,
            Plan = plan,
            PaymentsAfterHorizon = plan.Payments.Count(x => x.Date > toDate)
        };

        if (mlRequest is null)
            return result;

        var label = string.IsNullOrWhiteSpace(request.Name)
            ? "Món định mua"
            : request.Name.Trim();

        var scenarioRequest = new MlBalanceScenarioRequestDto
        {
            UserId = mlRequest.UserId,
            Currency = mlRequest.Currency,
            AsOfDate = mlRequest.AsOfDate,
            CurrentBalance = mlRequest.CurrentBalance,
            DailySpending = mlRequest.DailySpending,
            ScheduledFlows = mlRequest.ScheduledFlows,
            HorizonDays = mlRequest.HorizonDays,
            Confidence = mlRequest.Confidence,
            TargetDate = mlRequest.TargetDate,
            Survey = mlRequest.Survey,
            ScenarioFlows = plan.Payments
                .Where(x => x.Date <= toDate)
                .Select(x => new MlScheduledFlowDto
                {
                    Date = x.Date,
                    Amount = -x.Amount,
                    Kind = "other",
                    Label = label
                })
                .ToList()
        };

        MlBalanceScenarioResponseDto response;

        if (scenarioRequest.ScenarioFlows.Count == 0)
        {
            // Chưa có kỳ trả nào trong khoảng dự báo: số dư không đổi.
            var plain = await _mlForecastClient.BalanceForecastAsync(
                mlRequest,
                cancellationToken);
            response = new MlBalanceScenarioResponseDto
            {
                UserId = plain.UserId,
                Currency = plain.Currency,
                Method = plain.Method,
                Reliability = plain.Reliability,
                Warnings = plain.Warnings,
                Confidence = plain.Confidence,
                Baseline = ToOutcome(plain),
                WithScenario = ToOutcome(plain)
            };
        }
        else
        {
            response = await _mlForecastClient.BalanceScenarioAsync(
                scenarioRequest,
                cancellationToken);
        }

        foreach (var outcome in new[] { response.Baseline, response.WithScenario })
        {
            ValidateBalanceResponse(
                userId,
                currency,
                fromDate,
                request.HorizonDays,
                response.UserId,
                response.Currency,
                outcome);
        }

        result.Method = response.Method;
        result.Reliability = response.Reliability;
        result.Warnings = response.Warnings;
        result.Baseline = MapOutcome(currency, response.Baseline);
        result.WithPurchase = MapOutcome(currency, response.WithScenario);

        return result;
    }
}
