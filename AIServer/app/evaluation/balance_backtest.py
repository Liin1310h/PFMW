"""Kiểm tra độ phủ của dự báo số dư bằng cách dự báo lại quá khứ.

Tại mỗi mốc, chỉ dùng lịch sử trước mốc để dự báo tổng chi biến động sau
horizon ngày, rồi so với số thật. Khoảng 80% tốt thì chứa số thật khoảng
80% số lần. Số dư = số dư đầu + khoản đã biết - chi biến động, nên độ phủ
của số dư đúng bằng độ phủ của tổng chi biến động.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

import numpy as np

from app.evaluation.synthetic import generate_daily_spending
from app.services.balance_forecast import simulate_variable_spending


@dataclass(slots=True)
class CoverageResult:
    profile: str
    horizon_days: int
    confidence: float
    origins: int
    coverage: float
    # Độ rộng trung bình của khoảng so với tổng chi thật, để biết khoảng có
    # còn dùng được không (khoảng quá rộng thì phủ đủ nhưng vô ích).
    mean_relative_width: float


def interval_hits(
    history: np.ndarray,
    future: np.ndarray,
    forecast_start: date,
    horizon_days: int,
    confidence: float,
    simulations: int,
    rng: np.random.Generator,
) -> tuple[bool, float]:
    simulation = simulate_variable_spending(
        history,
        forecast_start,
        horizon_days,
        simulations,
        rng,
    )
    totals = simulation.paths.sum(axis=1)
    tail = (1.0 - confidence) / 2
    lower, upper = np.quantile(totals, [tail, 1.0 - tail])
    actual = float(future[:horizon_days].sum())
    width = (upper - lower) / actual if actual > 0 else float("nan")
    return bool(lower <= actual <= upper), float(width)


def coverage_on_synthetic_users(
    profile: str,
    horizon_days: int = 30,
    confidence: float = 0.8,
    users: int = 40,
    history_days: int = 120,
    origins_per_user: int = 3,
    simulations: int = 1000,
    seed: int = 0,
) -> CoverageResult:
    rng = np.random.default_rng(seed)
    start = date(2026, 1, 1)
    # Các mốc cách nhau horizon ngày để các lần kiểm tra không trùng nhau.
    total_days = history_days + origins_per_user * horizon_days
    hits: list[bool] = []
    widths: list[float] = []

    for _ in range(users):
        series = generate_daily_spending(profile, start, total_days, rng)
        for origin_index in range(origins_per_user):
            cut = history_days + origin_index * horizon_days
            covered, width = interval_hits(
                series[:cut],
                series[cut:],
                start + timedelta(days=cut),
                horizon_days,
                confidence,
                simulations,
                rng,
            )
            hits.append(covered)
            widths.append(width)

    return CoverageResult(
        profile=profile,
        horizon_days=horizon_days,
        confidence=confidence,
        origins=len(hits),
        coverage=float(np.mean(hits)),
        mean_relative_width=float(np.nanmean(widths)),
    )
