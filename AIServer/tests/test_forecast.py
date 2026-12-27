from datetime import date, timedelta

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.schemas.forecast import (
    ColdStartSurvey,
    DailySpendingPoint,
    ForecastMethod,
    ForecastPoint,
    ForecastRequest,
)
from app.services import forecast_service as module
from app.services.baseline import forecast_baseline, forecast_cold_start
from app.services.forecast_service import ForecastService
from app.services.metrics import mae, wape
from app.services.preprocessing import build_daily_series, clip_outliers_for_model

START = date(2026, 1, 5)  # Thứ hai


def weekly_amount(day: date) -> float:
    return 100.0 + 50.0 * day.weekday()


def make_request(days: int, readiness: int, amount=weekly_amount, **extra) -> ForecastRequest:
    points = [
        DailySpendingPoint(date=START + timedelta(days=i), amount=amount(START + timedelta(days=i)))
        for i in range(days)
    ]
    return ForecastRequest(
        user_id=1,
        currency="VND",
        from_date=points[0].date,
        to_date=points[-1].date,
        calendar_day_count=days,
        non_zero_day_count=sum(p.amount > 0 for p in points),
        readiness=readiness,
        daily_spending=points,
        **extra,
    )


def fake_prophet(value):
    """Thay Prophet bằng hàm dự báo cho trước để test luật chọn mô hình."""

    def forecast(history, periods):
        last = pd.Timestamp(history["ds"].max())
        points = []
        for offset in range(1, periods + 1):
            day = (last + pd.Timedelta(days=offset)).date()
            amount = value(day)
            points.append(
                ForecastPoint(date=day, amount=amount, lower_amount=amount, upper_amount=amount)
            )
        return points

    return forecast


# ----- Chọn mô hình -----


@pytest.mark.parametrize(
    ("days", "readiness", "expected"),
    [
        (13, 3, ForecastMethod.COLD_START),
        (60, 1, ForecastMethod.COLD_START),
        (14, 2, ForecastMethod.BASELINE),
        (41, 3, ForecastMethod.BASELINE),
    ],
)
def test_model_depends_on_history_length(days, readiness, expected):
    assert ForecastService().forecast(make_request(days, readiness)).model_used == expected


def test_too_few_spending_days_uses_cold_start():
    request = make_request(60, 3, amount=lambda d: 100.0 if (d - START).days < 4 else 0.0)
    assert ForecastService().forecast(request).model_used == ForecastMethod.COLD_START


def growing(day: date) -> float:
    return 100.0 + 10.0 * (day - START).days


def test_prophet_wins_when_clearly_better(monkeypatch):
    monkeypatch.setattr(module, "forecast_prophet", fake_prophet(growing))
    response = ForecastService().forecast(make_request(60, 3, amount=growing))
    assert response.model_used == ForecastMethod.PROPHET
    assert response.validation.validation_days == 21
    assert response.validation.prophet_wape < response.validation.baseline_wape


def test_baseline_kept_when_prophet_is_not_better(monkeypatch):
    monkeypatch.setattr(module, "forecast_prophet", fake_prophet(lambda day: 0.0))
    response = ForecastService().forecast(make_request(60, 3))
    assert response.model_used == ForecastMethod.BASELINE


def test_baseline_used_when_prophet_fails(monkeypatch):
    def broken(history, periods):
        raise RuntimeError("fit failed")

    monkeypatch.setattr(module, "forecast_prophet", broken)
    response = ForecastService().forecast(make_request(60, 3))
    assert response.model_used == ForecastMethod.BASELINE
    assert "RuntimeError" in response.selection_reason


@pytest.mark.parametrize(("prophet", "wins"), [(95.0, True), (95.1, False)])
def test_prophet_needs_five_percent_improvement(prophet, wins):
    actual = np.array([1000.0])
    better, *_ = ForecastService()._compare_models(
        actual, 100.0, 0.1, prophet, prophet / 1000.0
    )
    assert better is wins


def test_backtest_trains_only_on_the_past(monkeypatch):
    seen = []

    def spy(history, periods):
        seen.append((history["ds"].max().date(), periods))
        return fake_prophet(weekly_amount)(history, periods)

    monkeypatch.setattr(module, "forecast_prophet", spy)
    ForecastService().forecast(make_request(60, 3))
    last = START + timedelta(days=59)
    assert seen[:3] == [(last - timedelta(days=7 * k), 7) for k in (3, 2, 1)]


def test_real_prophet_runs_end_to_end():
    response = TestClient(app).post(
        "/api/ai/forecast-7days",
        json=make_request(60, 3).model_dump(mode="json", by_alias=True),
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert len(body["forecasts"]) == 7
    # Khác None nghĩa là Prophet chạy xong mọi fold.
    assert body["validation"]["prophetWape"] is not None


# ----- Baseline, tiền xử lý, chỉ số -----


def test_baseline_repeats_weekly_pattern():
    frame = build_daily_series(make_request(56, 2).daily_spending, START, START + timedelta(days=55)).frame
    points = forecast_baseline(frame, 7)
    assert [p.amount for p in points] == pytest.approx([weekly_amount(p.date) for p in points])


def test_cold_start_week_matches_survey_budget():
    frame = pd.DataFrame({"ds": [pd.Timestamp(START)], "y": [0.0]})
    survey = ColdStartSurvey(monthly_variable_budget=4_345_000, weekend_multiplier=1.5)
    assert sum(p.amount for p in forecast_cold_start(frame, 7, survey)) == pytest.approx(1_000_000)


def test_missing_days_become_zero():
    points = [
        DailySpendingPoint(date=START, amount=10),
        DailySpendingPoint(date=START + timedelta(days=2), amount=30),
    ]
    frame = build_daily_series(points, START, START + timedelta(days=2)).frame
    assert frame["y"].tolist() == [10, 0, 30]


def test_outlier_is_clipped_but_original_is_kept():
    values = [100.0 + i % 7 for i in range(30)] + [10_000.0]
    frame = pd.DataFrame(
        {"ds": pd.date_range(START, periods=31), "y_original": values}
    )
    clipped, count, bound = clip_outliers_for_model(frame)
    assert count == 1
    assert clipped["y"].iloc[-1] == bound < 200
    assert clipped["y_original"].iloc[-1] == 10_000


def test_metrics():
    actual, predicted = np.array([100.0, 300.0]), np.array([150.0, 250.0])
    assert mae(actual, predicted) == 50
    assert wape(actual, predicted) == 0.25
    assert wape(np.zeros(2), np.ones(2)) == 1
