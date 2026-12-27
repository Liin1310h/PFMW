"""Dự báo số dư theo khoảng bằng mô phỏng.

Ý tưởng:
- Số dư tương lai = số dư hiện tại + các khoản đã biết (lương, khoản định kỳ,
  kỳ trả nợ) - chi biến động.
- Các khoản đã biết được cộng thẳng, không có sai số.
- Chi biến động được mô phỏng nhiều lần bằng cách lấy mẫu lại từng tuần
  trong lịch sử (giữ nguyên thói quen theo thứ trong tuần và các ngày chi lớn
  thỉnh thoảng mới có). Mỗi đường mô phỏng còn tự lấy mẫu lại cả tập tuần
  (bootstrap Bayes), nên khi lịch sử ngắn thì khoảng tự rộng ra. Một phần
  đường được thay bằng mô hình cold start có đuôi dày, phần này nhỏ dần khi
  lịch sử dài ra.
- Chưa đủ lịch sử thì dùng khảo sát lúc bắt đầu (hoặc trung bình ngắn) với
  sai số lớn, và báo rõ là độ tin cậy thấp.

Từ các đường mô phỏng lấy phân vị để ra câu kiểu
"80% khả năng còn 1,2–2 triệu vào ngày 25".
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
import hashlib
import math

import numpy as np

from app.schemas.balance_forecast import (
    BalanceForecastMethod,
    BalanceOutcome,
    BalanceScenarioRequest,
    BalanceScenarioResponse,
    BalanceForecastPoint,
    BalanceForecastReliability,
    BalanceForecastRequest,
    BalanceForecastResponse,
    BalanceInterval,
    BalanceTargetSummary,
)
from app.schemas.forecast import ColdStartSurvey, DailySpendingPoint

# Cần ít nhất 3 tuần đầy đủ và vài ngày có chi mới lấy mẫu theo tuần.
MIN_BOOTSTRAP_DAYS = 21
MIN_BOOTSTRAP_SPENDING_DAYS = 5
# Chỉ dùng nửa năm gần nhất, thói quen cũ hơn ít liên quan.
MAX_HISTORY_WEEKS = 26
MEDIUM_RELIABILITY_WEEKS = 6
HIGH_RELIABILITY_WEEKS = 12
# Kỳ dự báo đã được kiểm tra độ phủ trên dữ liệu giả lập.
VALIDATED_HORIZON_DAYS = 30

# Trộn thêm một phần đường mô phỏng kiểu cold start (đuôi dày hơn) vào kết
# quả lấy mẫu theo tuần. Tỉ lệ = PARAMETRIC_PRIOR_WEEKS / (số tuần + hằng số
# này): 4 tuần lịch sử thì trộn 50%, 26 tuần thì khoảng 13%. Không trộn thì
# khoảng 80% chỉ phủ khoảng 60% khi lịch sử 4 tuần (xem
# app/evaluation/balance_backtest.py).
PARAMETRIC_PRIOR_WEEKS = 4

# Cold start: số ngày lịch sử "đáng giá" bằng khảo sát khi trộn hai nguồn.
SURVEY_PRIOR_DAYS = 14
# Độ lệch của mức chi cả kỳ (log) khi chỉ có khảo sát hoặc lịch sử rất ngắn.
SURVEY_LEVEL_SIGMA = 0.35
SHORT_HISTORY_LEVEL_SIGMA = 0.5
# Hình dạng phân phối Gamma cho số tiền một ngày có chi (CV khoảng 0.9).
DAY_AMOUNT_GAMMA_SHAPE = 1.2
AVERAGE_DAYS_PER_MONTH = 30.44


@dataclass(slots=True)
class SpendingSimulation:
    """Kết quả mô phỏng chi biến động: mảng (số đường, số ngày)."""

    paths: np.ndarray
    method: BalanceForecastMethod
    weeks_used: int
    survey_used: bool


def build_daily_history(
    points: list[DailySpendingPoint],
    as_of_date: date,
) -> np.ndarray:
    """Chuỗi chi theo ngày từ ngày đầu tiên đến as_of_date, ngày trống là 0."""
    first_day = min(point.date for point in points)
    length = (as_of_date - first_day).days + 1
    series = np.zeros(length, dtype=float)

    for point in points:
        index = (point.date - first_day).days
        if 0 <= index < length:
            series[index] += max(0.0, float(point.amount))

    return series


def can_bootstrap(history: np.ndarray) -> bool:
    return (
        len(history) >= MIN_BOOTSTRAP_DAYS
        and int((history > 0).sum()) >= MIN_BOOTSTRAP_SPENDING_DAYS
    )


def simulate_variable_spending(
    history: np.ndarray,
    forecast_start: date,
    horizon_days: int,
    simulations: int,
    rng: np.random.Generator,
    survey: ColdStartSurvey | None = None,
) -> SpendingSimulation:
    """Mô phỏng chi biến động cho horizon_days ngày bắt đầu từ forecast_start.

    history kết thúc ở ngày ngay trước forecast_start.
    """
    if can_bootstrap(history):
        paths, weeks_used = _weekly_bootstrap(
            history,
            horizon_days,
            simulations,
            rng,
        )
        # Lịch sử ngắn thường chưa có đủ các khoản lớn hiếm gặp, nên trộn
        # thêm đường mô phỏng có đuôi dày để khoảng không quá hẹp.
        prior_share = PARAMETRIC_PRIOR_WEEKS / (weeks_used + PARAMETRIC_PRIOR_WEEKS)
        use_prior = rng.random(simulations) < prior_share
        prior_paths = _cold_start(
            history,
            forecast_start,
            horizon_days,
            simulations,
            rng,
            survey,
        )
        paths = np.where(use_prior[:, None], prior_paths, paths)
        return SpendingSimulation(
            paths=paths,
            method=BalanceForecastMethod.WEEKLY_BOOTSTRAP,
            weeks_used=weeks_used,
            survey_used=survey is not None,
        )

    paths = _cold_start(
        history,
        forecast_start,
        horizon_days,
        simulations,
        rng,
        survey,
    )
    return SpendingSimulation(
        paths=paths,
        method=BalanceForecastMethod.COLD_START,
        weeks_used=0,
        survey_used=survey is not None,
    )


def _weekly_bootstrap(
    history: np.ndarray,
    horizon_days: int,
    simulations: int,
    rng: np.random.Generator,
) -> tuple[np.ndarray, int]:
    weeks_used = min(len(history) // 7, MAX_HISTORY_WEEKS)
    # Các khối 7 ngày kết thúc đúng ở ngày cuối lịch sử, nên ngày thứ j của
    # mỗi khối luôn rơi vào cùng thứ với ngày dự báo thứ j.
    blocks = history[-weeks_used * 7:].reshape(weeks_used, 7)

    weeks_needed = math.ceil(horizon_days / 7)
    # Bootstrap Bayes: mỗi đường có bộ trọng số riêng cho các tuần lịch sử,
    # thể hiện việc chưa chắc mức chi trung bình thật là bao nhiêu.
    weights = rng.dirichlet(np.ones(weeks_used), size=simulations)
    cumulative = np.cumsum(weights, axis=1)
    draws = rng.random((simulations, weeks_needed))
    indices = (draws[:, :, None] > cumulative[:, None, :]).sum(axis=2)
    indices = np.minimum(indices, weeks_used - 1)

    paths = blocks[indices].reshape(simulations, weeks_needed * 7)
    return paths[:, :horizon_days], weeks_used


def _cold_start(
    history: np.ndarray,
    forecast_start: date,
    horizon_days: int,
    simulations: int,
    rng: np.random.Generator,
    survey: ColdStartSurvey | None,
) -> np.ndarray:
    history_days = len(history)
    history_mean = float(history.mean()) if history_days else 0.0
    weekdays = np.array(
        [
            (forecast_start + timedelta(days=offset)).weekday()
            for offset in range(horizon_days)
        ],
    )

    if survey is not None:
        survey_daily = survey.monthly_variable_budget / AVERAGE_DAYS_PER_MONTH
        # Trộn khảo sát với lịch sử ngắn, lịch sử càng dài càng được tin hơn.
        daily_mean = (
            survey_daily * SURVEY_PRIOR_DAYS + history_mean * history_days
        ) / (SURVEY_PRIOR_DAYS + history_days)
        weekend_multiplier = survey.weekend_multiplier
        active_probability = survey.active_spending_days_per_week / 7
        level_sigma = SURVEY_LEVEL_SIGMA
    else:
        daily_mean = history_mean
        weekend_multiplier = 1.0
        spending_days = int((history > 0).sum())
        active_probability = max(
            1 / 7,
            spending_days / history_days if history_days else 1.0,
        )
        level_sigma = SHORT_HISTORY_LEVEL_SIGMA

    # Giữ trung bình tuần không đổi khi cuối tuần chi nhiều hơn.
    day_weights = np.where(weekdays >= 5, weekend_multiplier, 1.0)
    day_weights = day_weights * 7 / (5 + 2 * weekend_multiplier)
    expected_per_day = daily_mean * day_weights

    # Mức chi cả kỳ có thể cao hay thấp hơn ước tính: lognormal, trung bình 1.
    level = rng.lognormal(
        mean=-(level_sigma**2) / 2,
        sigma=level_sigma,
        size=(simulations, 1),
    )
    active = rng.random((simulations, horizon_days)) < active_probability
    amount_when_active = rng.gamma(
        shape=DAY_AMOUNT_GAMMA_SHAPE,
        scale=1.0 / DAY_AMOUNT_GAMMA_SHAPE,
        size=(simulations, horizon_days),
    ) * (expected_per_day / active_probability)

    return np.where(active, amount_when_active, 0.0) * level


def scheduled_daily_amounts(
    request: BalanceForecastRequest,
) -> np.ndarray:
    """Tổng các khoản đã biết theo từng ngày dự báo (ngoài kỳ thì bỏ qua)."""
    amounts = np.zeros(request.horizon_days, dtype=float)
    for flow in request.scheduled_flows:
        index = (flow.date - request.as_of_date).days - 1
        if 0 <= index < request.horizon_days:
            amounts[index] += flow.amount
    return amounts


def _reliability(
    simulation: SpendingSimulation,
) -> BalanceForecastReliability:
    if simulation.method == BalanceForecastMethod.COLD_START:
        return BalanceForecastReliability.LOW
    if simulation.weeks_used >= HIGH_RELIABILITY_WEEKS:
        return BalanceForecastReliability.HIGH
    if simulation.weeks_used >= MEDIUM_RELIABILITY_WEEKS:
        return BalanceForecastReliability.MEDIUM
    return BalanceForecastReliability.LOW


def _warnings(
    request: BalanceForecastRequest,
    simulation: SpendingSimulation,
) -> list[str]:
    warnings: list[str] = []
    if simulation.method == BalanceForecastMethod.COLD_START:
        warnings.append("COLD_START")
        if simulation.survey_used:
            warnings.append("SURVEY_USED")
    elif simulation.weeks_used < MEDIUM_RELIABILITY_WEEKS:
        warnings.append("SHORT_HISTORY")
    if request.horizon_days > VALIDATED_HORIZON_DAYS:
        # Khoảng sau 30 ngày chưa được kiểm tra đủ, FE nên ghi chú.
        warnings.append("LONG_HORIZON")
    if not any(flow.amount > 0 for flow in request.scheduled_flows):
        # Không có thu nhập đã biết thì số dư chỉ đi xuống: nên nhắc người
        # dùng thêm lương hoặc trợ cấp như khoản định kỳ.
        warnings.append("NO_SCHEDULED_INCOME")
    return warnings


def _seed_for(request: BalanceForecastRequest) -> int:
    """Cùng một request luôn cho cùng kết quả, để màn hình không nhảy số."""
    if request.seed is not None:
        return request.seed
    payload = request.model_dump_json(by_alias=True, exclude_none=True)
    digest = hashlib.sha256(payload.encode("utf-8")).digest()
    return int.from_bytes(digest[:8], "big")


def _money(value: float) -> float:
    return round(float(value), 2)


@dataclass(slots=True)
class _SimulatedBalances:
    balances: np.ndarray
    simulation: SpendingSimulation
    history_day_count: int
    forecast_start: date


def _simulate_balances(
    request: BalanceForecastRequest,
) -> _SimulatedBalances:
    rng = np.random.default_rng(_seed_for(request))
    history = build_daily_history(request.daily_spending, request.as_of_date)
    forecast_start = request.as_of_date + timedelta(days=1)

    simulation = simulate_variable_spending(
        history,
        forecast_start,
        request.horizon_days,
        request.simulations,
        rng,
        request.survey,
    )

    daily_net = scheduled_daily_amounts(request)[None, :] - simulation.paths
    balances = request.current_balance + np.cumsum(daily_net, axis=1)

    return _SimulatedBalances(
        balances=balances,
        simulation=simulation,
        history_day_count=len(history),
        forecast_start=forecast_start,
    )


def _summarize(
    request: BalanceForecastRequest,
    balances: np.ndarray,
    forecast_start: date,
) -> BalanceOutcome:
    """Phân vị từng ngày, ngày mục tiêu và số dư thấp nhất của các đường."""
    tail = (1.0 - request.confidence) / 2
    lower, median, upper = np.quantile(
        balances,
        [tail, 0.5, 1.0 - tail],
        axis=0,
    )
    probability_negative = (balances < 0).mean(axis=0)

    points = [
        BalanceForecastPoint(
            date=forecast_start + timedelta(days=offset),
            lower=_money(lower[offset]),
            median=_money(median[offset]),
            upper=_money(upper[offset]),
            probability_negative=float(probability_negative[offset]),
        )
        for offset in range(request.horizon_days)
    ]

    target_date = request.target_date or points[-1].date
    target_point = points[(target_date - forecast_start).days]

    lowest = balances.min(axis=1)
    lowest_lower, lowest_median, lowest_upper = np.quantile(
        lowest,
        [tail, 0.5, 1.0 - tail],
    )

    return BalanceOutcome(
        points=points,
        target=BalanceTargetSummary(
            date=target_point.date,
            confidence=request.confidence,
            lower=target_point.lower,
            median=target_point.median,
            upper=target_point.upper,
            probability_negative=target_point.probability_negative,
        ),
        lowest_balance=BalanceInterval(
            lower=_money(lowest_lower),
            median=_money(lowest_median),
            upper=_money(lowest_upper),
        ),
        probability_ever_negative=float((lowest < 0).mean()),
    )


def forecast_balance(
    request: BalanceForecastRequest,
) -> BalanceForecastResponse:
    simulated = _simulate_balances(request)
    outcome = _summarize(request, simulated.balances, simulated.forecast_start)

    return BalanceForecastResponse(
        user_id=request.user_id,
        currency=request.currency,
        generated_at=datetime.now(timezone.utc),
        method=simulated.simulation.method,
        reliability=_reliability(simulated.simulation),
        warnings=_warnings(request, simulated.simulation),
        history_day_count=simulated.history_day_count,
        weeks_used=simulated.simulation.weeks_used,
        simulations=request.simulations,
        confidence=request.confidence,
        points=outcome.points,
        target=outcome.target,
        lowest_balance=outcome.lowest_balance,
        probability_ever_negative=outcome.probability_ever_negative,
    )


def forecast_balance_scenario(
    request: BalanceScenarioRequest,
) -> BalanceScenarioResponse:
    """So số dư khi có và khi không có một khoản dự định (ví dụ mua trả góp).

    Hai kết quả dùng chung các đường mô phỏng chi biến động, nên chênh lệch
    giữa chúng chỉ đến từ khoản dự định, không lẫn sai số ngẫu nhiên.
    Phần "không có" trùng với dự báo số dư thường cho cùng dữ liệu.
    """
    base_request = BalanceForecastRequest.model_validate(
        request.model_dump(exclude={"scenario_flows"}),
    )
    simulated = _simulate_balances(base_request)

    scenario_daily = np.zeros(request.horizon_days, dtype=float)
    for flow in request.scenario_flows:
        index = (flow.date - request.as_of_date).days - 1
        if 0 <= index < request.horizon_days:
            scenario_daily[index] += flow.amount
    with_scenario = simulated.balances + np.cumsum(scenario_daily)[None, :]

    return BalanceScenarioResponse(
        user_id=request.user_id,
        currency=request.currency,
        generated_at=datetime.now(timezone.utc),
        method=simulated.simulation.method,
        reliability=_reliability(simulated.simulation),
        warnings=_warnings(base_request, simulated.simulation),
        confidence=request.confidence,
        baseline=_summarize(
            base_request,
            simulated.balances,
            simulated.forecast_start,
        ),
        with_scenario=_summarize(
            base_request,
            with_scenario,
            simulated.forecast_start,
        ),
    )
