# Cấu hình server
from dataclasses import dataclass
import os


def _read_int(name: str, default: int, minimum: int = 0) -> int:
    raw = os.getenv(name)

    if raw is None:
        return default

    try:
        value = int(raw)
    except ValueError:
        return default

    return max(minimum, value)

# frozen=True: k sửa cấu hình sau khởi tạo, slots=True: tối ưu bộ nhớ
@dataclass(frozen=True, slots=True)
class Settings:
    app_name: str = os.getenv(
        "APP_NAME",
        "Expense Tracker Forecast Service",
    )

    # Số ngày dự đoán
    forecast_days: int = _read_int(
        "FORECAST_DAYS",
        default=7,
        minimum=1,
    )

    # Số ngày tối thiểu để đoán
    minimum_prophet_calendar_days: int = _read_int(
        "MINIMUM_PROPHET_CALENDAR_DAYS",
        default=42,
        minimum=28,
    )

    # Số ngày có phát sinh giao dịch
    minimum_prophet_non_zero_days: int = _read_int(
        "MINIMUM_PROPHET_NON_ZERO_DAYS",
        default=14,
        minimum=7,
    )

    # Số ngày đánh giá mô hình
    validation_days: int = _read_int(
        "VALIDATION_DAYS",
        default=7,
        minimum=3,
    )

    # Time lưu cache
    cache_ttl_seconds: int = _read_int(
        "FORECAST_CACHE_TTL_SECONDS",
        default=900,
        minimum=0,
    )

    # Số model được train cùng lúc
    max_concurrent_training: int = _read_int(
        "MAX_CONCURRENT_TRAINING",
        default=2,
        minimum=1,
    )

    # Time chờ tối đa
    training_wait_timeout_seconds: int = _read_int(
        "TRAINING_WAIT_TIMEOUT_SECONDS",
        default=60,
        minimum=1,
    )


settings = Settings()
