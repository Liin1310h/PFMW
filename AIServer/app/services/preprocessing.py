from __future__ import annotations

from dataclasses import dataclass
from datetime import date

import numpy as np
import pandas as pd

from app.schemas.forecast import DailySpendingPoint


@dataclass(slots=True)
class PreprocessedSeries:
    frame: pd.DataFrame

    clipped_outlier_count: int
    outlier_upper_bound: float | None


def clip_outliers_for_model(
    source_frame: pd.DataFrame,
) -> tuple[pd.DataFrame, int, float | None]:
    """
    Tạo cột ``y`` dùng cho mô hình từ ``y_original``.

    Hàm được tách riêng để backtesting chỉ ước lượng ngưỡng IQR từ
    tập train của từng fold, tránh rò rỉ thông tin từ tập kiểm tra.
    """
    if "ds" not in source_frame.columns:
        raise ValueError(
            "Dữ liệu phải có cột ds.",
        )

    if "y_original" not in source_frame.columns:
        raise ValueError(
            "Dữ liệu phải có cột y_original.",
        )

    frame = source_frame.copy()

    frame["ds"] = pd.to_datetime(
        frame["ds"],
    )

    frame["y_original"] = (
        pd.to_numeric(
            frame["y_original"],
            errors="coerce",
        )
        .fillna(0.0)
        .clip(lower=0.0)
        .astype(float)
    )

    frame["y"] = frame["y_original"].copy()

    positive_values = frame.loc[
        frame["y_original"] > 0,
        "y_original",
    ]

    clipped_count = 0
    upper_bound: float | None = None

    # Chỉ ước lượng IQR khi tập train có đủ dữ liệu dương.
    if (
        len(frame) >= 28
        and len(positive_values) >= 14
    ):
        q1 = float(
            positive_values.quantile(0.25),
        )

        q3 = float(
            positive_values.quantile(0.75),
        )

        iqr = q3 - q1

        if np.isfinite(iqr) and iqr > 0:
            upper_bound = max(
                0.0,
                q3 + 1.5 * iqr,
            )

            mask = frame["y"] > upper_bound
            clipped_count = int(mask.sum())

            frame.loc[mask, "y"] = upper_bound

    frame["y"] = (
        frame["y"]
        .clip(lower=0.0)
        .astype(float)
    )

    return (
        frame,
        clipped_count,
        upper_bound,
    )


def build_daily_series(
    points: list[DailySpendingPoint],
    from_date: date,
    to_date: date,
) -> PreprocessedSeries:
    """Chuyển danh sách giao dịch theo ngày thành chuỗi liên tục."""
    if from_date > to_date:
        raise ValueError(
            "Khoảng ngày lịch sử không hợp lệ.",
        )

    records = [
        {
            "ds": pd.Timestamp(point.date),
            "y_original": float(point.amount),
        }
        for point in points
        if from_date <= point.date <= to_date
    ]

    if not records:
        raise ValueError(
            "Không có dữ liệu chi tiêu trong khoảng ngày yêu cầu.",
        )

    source = pd.DataFrame.from_records(records)

    source = (
        source.groupby(
            "ds",
            as_index=False,
        )["y_original"]
        .sum()
        .sort_values("ds")
    )

    full_dates = pd.date_range(
        start=pd.Timestamp(from_date),
        end=pd.Timestamp(to_date),
        freq="D",
    )

    raw_frame = (
        source.set_index("ds")
        .reindex(full_dates)
        .rename_axis("ds")
        .reset_index()
    )

    # Không nội suy số tiền. Ngày không phát sinh giao dịch có giá trị 0.
    raw_frame["y_original"] = (
        raw_frame["y_original"]
        .fillna(0.0)
        .clip(lower=0.0)
        .astype(float)
    )

    (
        frame,
        clipped_count,
        upper_bound,
    ) = clip_outliers_for_model(
        raw_frame,
    )

    return PreprocessedSeries(
        frame=frame,
        clipped_outlier_count=clipped_count,
        outlier_upper_bound=upper_bound,
    )