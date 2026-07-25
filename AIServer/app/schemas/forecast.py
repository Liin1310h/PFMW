#Định nghĩa DTO/ schema
from __future__ import annotations

from datetime import date, datetime
from enum import Enum, IntEnum

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

# ! Chuyển từ _ => viết hoa
def to_camel(value: str) -> str:
    first, *rest = value.split("_")
    return first + "".join(part.capitalize() for part in rest)

# Base class
class ApiModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="ignore",
    )

# BE đánh giá AI sẽ dùng gì
class ForecastReadinessLevel(IntEnum):
    COLD_START = 1
    BASELINE = 2
    PROPHET_READY = 3

# AI dùng mô hình gì thực tế
class ForecastMethod(str, Enum):
    COLD_START = "cold_start"
    BASELINE = "baseline"
    PROPHET = "prophet"

# ! DTO 1 dòng data
class DailySpendingPoint(ApiModel):
    date: date
    amount: float = Field(ge=0)

# !DTO thống kê
class ForecastDatasetStatistics(ApiModel):
    """Thống kê input
    (total trans, trans dùng để train, recurring trans bị loại, trans bất thường bị loại, khoản bắt buộc bị loại, khoản vay bị loại, k có category, total bị loại)"""
    total_expense_transactions: int = Field(default=0, ge=0)
    included_transactions: int = Field(default=0, ge=0)

    excluded_recurring_transactions: int = Field(default=0, ge=0)
    excluded_exceptional_transactions: int = Field(default=0, ge=0)
    excluded_mandatory_transactions: int = Field(default=0, ge=0)
    excluded_loan_transactions: int = Field(default=0, ge=0)
    excluded_missing_category_transactions: int = Field(default=0, ge=0)

    excluded_transactions: int = Field(default=0, ge=0)

# !DTO survey của người dùng
class ColdStartSurvey(ApiModel):
    """Survey của user (mức chi tiêu mỗi tháng, mức chi cuối tuần, 1 tuần chi mấy ngày)"""
    monthly_variable_budget: float = Field(gt=0)

    weekend_multiplier: float = Field(
        default=1.25,
        ge=0.1,
        le=5.0,
    )

    active_spending_days_per_week: int = Field(
        default=7,
        ge=1,
        le=7,
    )


class ForecastRequest(ApiModel):
    """Request nhận từ BE
    user_id, currency, from_data, to_data, tổng số ngày, số ngày phát sinh chi tiêu, mức sẵn sàng của dữ liệu, lý do, danh sách chi tiêu, số ngày cần dự đoán, dữ liệu khảo sát"""
    user_id: int = Field(gt=0)

    currency: str = Field(
        min_length=3,
        max_length=10,
    )

    from_date: date
    to_date: date

    calendar_day_count: int = Field(ge=1)
    non_zero_day_count: int = Field(ge=0)

    readiness: ForecastReadinessLevel
    readiness_reason: str = ""

    statistics: ForecastDatasetStatistics | None = None
    daily_spending: list[DailySpendingPoint] = Field(min_length=1)

    forecast_days: int = Field(
        default=7,
        ge=1,
        le=31,
    )

    survey: ColdStartSurvey | None = None

    @field_validator("currency")
    @classmethod
    def normalize_currency(cls, value: str) -> str:
        return value.strip().upper()

    @model_validator(mode="after")
    def validate_date_range(self) -> ForecastRequest:
        if self.from_date > self.to_date:
            raise ValueError(
                "fromDate không được lớn hơn toDate.",
            )

        if not self.daily_spending:
            raise ValueError(
                "dailySpending không được để trống.",
            )

        return self


class ForecastPoint(ApiModel):
    """Kết quả dự đoán của 1 ngày"""
    date: date

    amount: float = Field(ge=0)
    lower_amount: float = Field(ge=0)
    upper_amount: float = Field(ge=0)


class ModelValidationResult(ApiModel):
    """Lưu kết quả đánh giá mô hình của tập validation"""
    validation_days: int = Field(default=0, ge=0)

    baseline_mae: float | None = Field(default=None, ge=0)
    baseline_wape: float | None = Field(default=None, ge=0)

    prophet_mae: float | None = Field(default=None, ge=0)
    prophet_wape: float | None = Field(default=None, ge=0)


class ForecastResponse(ApiModel):
    """Response trả về cho BE
    id user, tiền tệ, time tạo,
    model đã dùng, lý do, 
    số ngày lịch sử, số ngày có chi tiêu, số điểm ngoại lại, ngưỡng ngoại lai,
    kết quả MAE/WAPE
    list dự đoán theo ngày,
    tổng chi tiêu dự đoán, cận dưới và cận trên, lấy từ cache hay k """
    user_id: int
    currency: str

    generated_at: datetime

    model_used: ForecastMethod
    selection_reason: str

    history_day_count: int = Field(ge=1)
    non_zero_day_count: int = Field(ge=0)

    clipped_outlier_count: int = Field(ge=0)
    outlier_upper_bound: float | None = Field(default=None, ge=0)

    validation: ModelValidationResult

    forecasts: list[ForecastPoint]

    total_amount: float = Field(ge=0)
    total_lower_amount: float = Field(ge=0)
    total_upper_amount: float = Field(ge=0)

    cache_hit: bool = False
