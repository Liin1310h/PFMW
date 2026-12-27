from datetime import date, timedelta

import numpy as np
import pytest
from pydantic import ValidationError

from app.evaluation.balance_backtest import coverage_on_synthetic_users
from app.schemas.balance_forecast import (
    BalanceForecastMethod,
    BalanceScenarioRequest,
    BalanceForecastReliability,
    BalanceForecastRequest,
    ScheduledFlow,
    ScheduledFlowKind,
)
from app.schemas.forecast import ColdStartSurvey, DailySpendingPoint
from app.services.balance_forecast import (
    build_daily_history,
    forecast_balance,
    forecast_balance_scenario,
    simulate_variable_spending,
)

AS_OF = date(2026, 3, 1)  # Chủ nhật


def history(days: int, amount=lambda day: 100_000.0) -> list[DailySpendingPoint]:
    first = AS_OF - timedelta(days=days - 1)
    return [
        DailySpendingPoint(date=first + timedelta(days=i), amount=amount(first + timedelta(days=i)))
        for i in range(days)
    ]


def noisy(seed: int):
    rng = np.random.default_rng(seed)
    return lambda day: float(rng.lognormal(np.log(80_000), 0.6))


def make_request(**overrides) -> BalanceForecastRequest:
    values = {
        "user_id": 1,
        "currency": "vnd",
        "as_of_date": AS_OF,
        "current_balance": 5_000_000.0,
        "daily_spending": history(84, noisy(1)),
        "seed": 42,
        "simulations": 1000,
    }
    values.update(overrides)
    return BalanceForecastRequest(**values)


# ----- Request -----


def test_defaults_to_30_days_at_80_percent():
    request = make_request()
    assert request.horizon_days == 30
    assert request.confidence == 0.8
    assert request.currency == "VND"


def test_horizon_is_capped_at_90_days():
    with pytest.raises(ValidationError):
        make_request(horizon_days=91)


def test_history_after_as_of_date_is_rejected():
    points = history(30) + [DailySpendingPoint(date=AS_OF + timedelta(days=1), amount=1.0)]
    with pytest.raises(ValidationError):
        make_request(daily_spending=points)


def test_target_date_must_be_inside_horizon():
    with pytest.raises(ValidationError):
        make_request(target_date=AS_OF)
    with pytest.raises(ValidationError):
        make_request(target_date=AS_OF + timedelta(days=31))


# ----- Chuỗi lịch sử -----


def test_daily_history_fills_gaps_and_sums_duplicates():
    points = [
        DailySpendingPoint(date=AS_OF - timedelta(days=3), amount=10.0),
        DailySpendingPoint(date=AS_OF - timedelta(days=1), amount=5.0),
        DailySpendingPoint(date=AS_OF - timedelta(days=1), amount=7.0),
    ]
    assert build_daily_history(points, AS_OF).tolist() == [10.0, 0.0, 12.0, 0.0]


# ----- Mô phỏng -----


def test_weekly_bootstrap_keeps_weekday_pattern():
    # Chỉ chi vào thứ hai, đủ dài để phần trộn cold start rất nhỏ.
    series = build_daily_history(
        history(182, lambda day: 70_000.0 if day.weekday() == 0 else 0.0),
        AS_OF,
    )
    rng = np.random.default_rng(0)
    simulation = simulate_variable_spending(series, AS_OF + timedelta(days=1), 28, 2000, rng)
    assert simulation.method == BalanceForecastMethod.WEEKLY_BOOTSTRAP

    weekdays = np.array([(AS_OF + timedelta(days=1 + i)).weekday() for i in range(28)])
    mean_by_day = simulation.paths.mean(axis=0)
    assert mean_by_day[weekdays == 0].min() > 5 * mean_by_day[weekdays != 0].max()


def test_short_history_uses_cold_start_with_survey():
    survey = ColdStartSurvey(monthly_variable_budget=3_000_000, weekend_multiplier=1.5)
    response = forecast_balance(make_request(daily_spending=history(10), survey=survey))
    assert response.method == BalanceForecastMethod.COLD_START
    assert response.reliability == BalanceForecastReliability.LOW
    assert {"COLD_START", "SURVEY_USED"} <= set(response.warnings)
    # Trung vị chi 30 ngày gần với khảo sát (3 triệu/tháng, trộn với 100k/ngày).
    spent = 5_000_000 - response.target.median
    assert 2_000_000 < spent < 4_000_000


def test_short_history_gives_wider_range_than_long_history():
    short = forecast_balance(make_request(daily_spending=history(28, noisy(3))))
    long = forecast_balance(make_request(daily_spending=history(182, noisy(3))))
    short_width = short.target.upper - short.target.lower
    long_width = long.target.upper - long.target.lower
    assert short_width > long_width
    assert "SHORT_HISTORY" in short.warnings
    assert long.reliability == BalanceForecastReliability.HIGH


# ----- Số dư -----


def test_constant_spending_gives_exact_balance():
    response = forecast_balance(make_request(daily_spending=history(182)))
    # Chi đều 100k/ngày thì phần lấy mẫu theo tuần không có sai số; chỉ phần
    # trộn cold start làm khoảng rộng ra.
    assert response.target.median == pytest.approx(5_000_000 - 30 * 100_000, rel=0.02)
    assert response.target.lower <= response.target.median <= response.target.upper


def test_scheduled_flows_land_on_their_day():
    salary_day = AS_OF + timedelta(days=10)
    flows = [
        ScheduledFlow(date=salary_day, amount=8_000_000, kind=ScheduledFlowKind.INCOME),
        # Ngoài kỳ dự báo thì bỏ qua.
        ScheduledFlow(date=AS_OF + timedelta(days=40), amount=-9_000_000),
        ScheduledFlow(date=AS_OF, amount=-9_000_000),
    ]
    base = forecast_balance(make_request(daily_spending=history(182)))
    with_salary = forecast_balance(make_request(daily_spending=history(182), scheduled_flows=flows))

    by_date = {point.date: point for point in with_salary.points}
    base_by_date = {point.date: point for point in base.points}
    day_before = salary_day - timedelta(days=1)
    assert by_date[day_before].median == pytest.approx(base_by_date[day_before].median)
    assert by_date[salary_day].median == pytest.approx(base_by_date[salary_day].median + 8_000_000)
    assert "NO_SCHEDULED_INCOME" not in with_salary.warnings
    assert "NO_SCHEDULED_INCOME" in base.warnings


def test_loan_payment_raises_chance_of_going_negative():
    tight = make_request(current_balance=2_500_000)
    loan = [ScheduledFlow(date=AS_OF + timedelta(days=5), amount=-1_000_000, kind=ScheduledFlowKind.LOAN)]
    without_loan = forecast_balance(tight)
    with_loan = forecast_balance(make_request(current_balance=2_500_000, scheduled_flows=loan))
    assert with_loan.probability_ever_negative > without_loan.probability_ever_negative
    assert with_loan.lowest_balance.median < without_loan.lowest_balance.median


def test_target_summary_matches_point_and_is_repeatable():
    target = AS_OF + timedelta(days=24)
    first = forecast_balance(make_request(target_date=target, seed=None))
    second = forecast_balance(make_request(target_date=target, seed=None))
    point = next(p for p in first.points if p.date == target)
    assert first.target.date == target
    assert (first.target.lower, first.target.upper) == (point.lower, point.upper)
    assert first.target.lower == second.target.lower
    assert first.target.upper == second.target.upper


def test_long_horizon_is_flagged():
    response = forecast_balance(make_request(horizon_days=90))
    assert len(response.points) == 90
    assert "LONG_HORIZON" in response.warnings


# ----- Độ phủ trên dữ liệu giả lập -----


@pytest.mark.parametrize("profile", ["steady", "payday"])
def test_80_percent_range_covers_about_80_percent(profile):
    result = coverage_on_synthetic_users(
        profile,
        horizon_days=30,
        history_days=120,
        users=150,
        origins_per_user=1,
        simulations=600,
        seed=7,
    )
    assert 0.72 <= result.coverage <= 0.94


def test_endpoint_returns_camel_case():
    pytest.importorskip("fastapi")
    pytest.importorskip("httpx")
    from fastapi.testclient import TestClient

    from app.main import app

    request = make_request(target_date=AS_OF + timedelta(days=24))
    response = TestClient(app).post(
        "/api/ai/balance-forecast",
        json=request.model_dump(mode="json", by_alias=True),
    )
    assert response.status_code == 200
    body = response.json()
    assert body["target"]["date"] == str(AS_OF + timedelta(days=24))
    assert {"lower", "median", "upper", "probabilityNegative"} <= set(body["target"])
    assert len(body["points"]) == 30


# ----- Thử tình huống -----


def installment_flows(down: float, monthly: float, months: int = 3):
    flows = [ScheduledFlow(date=AS_OF + timedelta(days=1), amount=-down, kind=ScheduledFlowKind.OTHER)]
    flows += [
        ScheduledFlow(date=AS_OF + timedelta(days=30 * (i + 1)), amount=-monthly, kind=ScheduledFlowKind.LOAN)
        for i in range(months)
    ]
    return flows


def scenario_request(flows, **overrides) -> BalanceScenarioRequest:
    base = make_request(horizon_days=90, **overrides)
    return BalanceScenarioRequest(**base.model_dump(), scenario_flows=flows)


def test_scenario_baseline_matches_plain_forecast():
    request = scenario_request(installment_flows(1_000_000, 1_250_000))
    plain = forecast_balance(make_request(horizon_days=90))
    scenario = forecast_balance_scenario(request)
    assert scenario.baseline.target == plain.target
    assert scenario.baseline.lowest_balance == plain.lowest_balance


def test_installment_lowers_balance_by_exactly_what_is_paid():
    request = scenario_request(installment_flows(1_000_000, 1_250_000))
    result = forecast_balance_scenario(request)
    paid_by_end = 1_000_000 + 3 * 1_250_000
    # Cùng các đường mô phỏng nên mức giữa chênh đúng số tiền đã trả.
    assert result.baseline.target.median - result.with_scenario.target.median == pytest.approx(paid_by_end, abs=1)
    assert result.with_scenario.lowest_balance.median < result.baseline.lowest_balance.median


def test_expensive_purchase_raises_chance_of_going_negative():
    request = scenario_request(installment_flows(3_000_000, 2_000_000), current_balance=4_000_000)
    result = forecast_balance_scenario(request)
    assert result.with_scenario.probability_ever_negative > result.baseline.probability_ever_negative


def test_scenario_needs_at_least_one_flow():
    with pytest.raises(ValidationError):
        scenario_request([])
