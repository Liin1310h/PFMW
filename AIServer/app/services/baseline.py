from __future__ import annotations

from datetime import timedelta

import numpy as np
import pandas as pd

from app.schemas.forecast import (
    ColdStartSurvey,
    ForecastPoint,
)


def _robust_scale(values: np.ndarray) -> float:
    """Đo mức giao động của dữ liệu"""
    if values.size <= 1:
        return 0.0

    median = float(
        np.median(values),
    )

    mad = float(
        np.median(
            np.abs(values - median),
        ),
    )

    robust = 1.4826 * mad

    if robust > 0:
        return robust

    return float(
        np.std(values),
    )


def _baseline_prediction(
    history: pd.DataFrame,
    target_date: pd.Timestamp,
) -> float:
    """Hàm dự đoán cho 1 ngày"""
    # 1. Lấy các ngày cùng thứ trong 8 tuần
    weekday_values = history.loc[
        history["ds"].dt.weekday
        == target_date.weekday(),
        "y",
    ].tail(8)

    # Check đủ 3 tuần thì dùng
    if len(weekday_values) >= 3:
        values = weekday_values.to_numpy(
            dtype=float,
        )

        weights = np.arange(
            1,
            len(values) + 1,
            dtype=float,
        )

        return max(
            0.0,
            float(
                np.average(
                    values,
                    weights=weights,
                ),
            ),
        )

    # Lấy trung bình 14 ngày gần nhất
    rolling_values = history["y"].tail(14)

    if len(rolling_values) > 0:
        return max(
            0.0,
            float(
                rolling_values.mean(),
            ),
        )

    return 0.0


def forecast_baseline(
    history: pd.DataFrame,
    periods: int,
) -> list[ForecastPoint]:
    """Dùng baseline để đoán"""
    if history.empty:
        raise ValueError(
            "Baseline yêu cầu ít nhất một ngày dữ liệu.",
        )

    last_date = pd.Timestamp(
        history["ds"].max(),
    )

    residual_scale = _robust_scale(
        history["y"]
        .tail(28)
        .to_numpy(dtype=float),
    )

    if residual_scale <= 0:
        residual_scale = max(
            1.0,
            float(history["y"].mean()) * 0.25,
        )

    interval_distance = 1.28 * residual_scale

    points: list[ForecastPoint] = []

    # Dự đoán từng ngày
    for offset in range(1, periods + 1):
        target = last_date + pd.Timedelta(
            days=offset,
        )

        predicted = _baseline_prediction(
            history,
            target,
        )

        points.append(
            ForecastPoint(
                date=target.date(),
                amount=predicted,
                lower_amount=max(
                    0.0,
                    predicted - interval_distance,
                ),
                upper_amount=max(
                    0.0,
                    predicted + interval_distance,
                ),
            ),
        )

    return points


def forecast_cold_start(
    history: pd.DataFrame,
    periods: int,
    survey: ColdStartSurvey | None,
) -> list[ForecastPoint]:
    """Dự đoán dựa trên survey"""
    last_date = pd.Timestamp(
        history["ds"].max(),
    )

    if survey is not None:
        # Trung bình tuần (4.345 là số tuần tb/ tháng)
        estimated_weekly_budget = (
            survey.monthly_variable_budget
            / 4.345
        )

        active_days = max(
            1,
            survey.active_spending_days_per_week,
        )

        weekend_active_days = min(
            2,
            active_days,
        )

        weekday_active_days = max(
            0,
            active_days - weekend_active_days,
        )

        # Tổng trọng số
        denominator = (
            weekday_active_days
            + weekend_active_days
            * survey.weekend_multiplier
        )

        weekday_amount = (
            estimated_weekly_budget / denominator
            if denominator > 0
            else 0.0
        )

        weekend_amount = (
            weekday_amount
            * survey.weekend_multiplier
        )
    else:
        observed = history["y"].tail(14)

        average = (
            float(observed.mean())
            if len(observed) > 0
            else 0.0
        )

        weekday_amount = average
        weekend_amount = average * 1.2

    points: list[ForecastPoint] = []

    for offset in range(1, periods + 1):
        target = last_date + pd.Timedelta(
            days=offset,
        )

        amount = (
            weekend_amount
            if target.weekday() >= 5
            else weekday_amount
        )

        points.append(
            ForecastPoint(
                date=target.date(),
                amount=max(0.0, amount),
                lower_amount=max(
                    0.0,
                    amount * 0.65,
                ),
                upper_amount=max(
                    0.0,
                    amount * 1.35,
                ),
            ),
        )

    return points
