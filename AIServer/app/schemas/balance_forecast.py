# DTO cho dự báo số dư theo khoảng
from __future__ import annotations

from datetime import date, datetime
from enum import Enum

from pydantic import Field, field_validator, model_validator

from app.schemas.forecast import ApiModel, ColdStartSurvey, DailySpendingPoint


class ScheduledFlowKind(str, Enum):
    INCOME = "income"
    RECURRING = "recurring"
    LOAN = "loan"
    OTHER = "other"


class ScheduledFlow(ApiModel):
    """Một khoản tiền đã biết trước trong tương lai.

    amount > 0 là tiền vào (lương, học bổng), amount < 0 là tiền ra
    (khoản định kỳ, kỳ trả nợ). Các khoản này được cộng thẳng vào số dư,
    không đưa vào phần mô phỏng chi biến động.
    """

    date: date
    amount: float
    kind: ScheduledFlowKind = ScheduledFlowKind.OTHER
    label: str = Field(default="", max_length=200)


class BalanceForecastMethod(str, Enum):
    # Lấy mẫu lại từng tuần trong lịch sử chi biến động
    WEEKLY_BOOTSTRAP = "weekly_bootstrap"
    # Chưa đủ lịch sử: dùng khảo sát hoặc trung bình ngắn, khoảng rộng
    COLD_START = "cold_start"


class BalanceForecastReliability(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class BalanceForecastRequest(ApiModel):
    """Request từ BE: số dư hiện tại, lịch sử chi biến động, các khoản đã biết.

    daily_spending chỉ chứa chi biến động, giống request dự báo 7 ngày
    (BE đã loại khoản định kỳ, khoản bắt buộc và khoản vay).
    as_of_date là ngày cuối đã tính vào current_balance; dự báo bắt đầu
    từ ngày hôm sau.
    """

    user_id: int = Field(gt=0)
    currency: str = Field(min_length=3, max_length=10)

    as_of_date: date
    current_balance: float

    daily_spending: list[DailySpendingPoint] = Field(min_length=1)
    scheduled_flows: list[ScheduledFlow] = Field(default_factory=list)

    horizon_days: int = Field(default=30, ge=1, le=90)
    # Mức tin cậy của khoảng, 0.8 nghĩa là khoảng 80%
    confidence: float = Field(default=0.8, ge=0.5, le=0.95)
    # Ngày người dùng quan tâm, ví dụ ngày 25. Để trống thì lấy ngày cuối.
    target_date: date | None = None

    survey: ColdStartSurvey | None = None

    simulations: int = Field(default=2000, ge=200, le=10000)
    # Đặt seed để kết quả lặp lại được (test, so sánh tình huống)
    seed: int | None = None

    @field_validator("currency")
    @classmethod
    def normalize_currency(cls, value: str) -> str:
        return value.strip().upper()

    @model_validator(mode="after")
    def validate_dates(self) -> BalanceForecastRequest:
        last_history_day = max(point.date for point in self.daily_spending)
        if last_history_day > self.as_of_date:
            raise ValueError("dailySpending không được có ngày sau asOfDate.")

        if self.target_date is not None:
            first_day = self.as_of_date.toordinal() + 1
            last_day = self.as_of_date.toordinal() + self.horizon_days
            if not first_day <= self.target_date.toordinal() <= last_day:
                raise ValueError("targetDate phải nằm trong khoảng dự báo.")

        return self


class BalanceInterval(ApiModel):
    lower: float
    median: float
    upper: float


class BalanceForecastPoint(ApiModel):
    """Số dư cuối ngày: trung vị, cận dưới, cận trên và xác suất bị âm."""

    date: date
    lower: float
    median: float
    upper: float
    probability_negative: float = Field(ge=0, le=1)


class BalanceTargetSummary(ApiModel):
    """Đủ để hiển thị: "80% khả năng còn lower–upper vào ngày date"."""

    date: date
    confidence: float
    lower: float
    median: float
    upper: float
    probability_negative: float = Field(ge=0, le=1)


class BalanceForecastResponse(ApiModel):
    user_id: int
    currency: str
    generated_at: datetime

    method: BalanceForecastMethod
    reliability: BalanceForecastReliability
    # Mã cảnh báo để FE hiển thị lời giải thích, ví dụ COLD_START
    warnings: list[str]

    history_day_count: int = Field(ge=0)
    weeks_used: int = Field(ge=0)
    simulations: int

    confidence: float
    points: list[BalanceForecastPoint]
    target: BalanceTargetSummary
    # Số dư thấp nhất trên cả kỳ dự báo, và xác suất có lúc bị âm
    lowest_balance: BalanceInterval
    probability_ever_negative: float = Field(ge=0, le=1)


class BalanceOutcome(ApiModel):
    """Kết quả dự báo số dư của một tình huống."""

    points: list[BalanceForecastPoint]
    target: BalanceTargetSummary
    lowest_balance: BalanceInterval
    probability_ever_negative: float = Field(ge=0, le=1)


class BalanceScenarioRequest(BalanceForecastRequest):
    """Như dự báo số dư, thêm các khoản của tình huống cần thử.

    scenario_flows là các khoản sẽ phát sinh nếu người dùng quyết định,
    ví dụ tiền trả trước và các kỳ trả góp (số âm).
    """

    scenario_flows: list[ScheduledFlow] = Field(min_length=1)


class BalanceScenarioResponse(ApiModel):
    user_id: int
    currency: str
    generated_at: datetime

    method: BalanceForecastMethod
    reliability: BalanceForecastReliability
    warnings: list[str]
    confidence: float

    # Không có khoản dự định
    baseline: BalanceOutcome
    # Có khoản dự định
    with_scenario: BalanceOutcome
