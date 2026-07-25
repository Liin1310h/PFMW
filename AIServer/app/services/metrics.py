from __future__ import annotations

import numpy as np


_EPSILON = 1e-9


def _validate_inputs(
    actual: np.ndarray,
    predicted: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    """Chuẩn hóa và kiểm tra đầu vào của các chỉ số đánh giá."""
    actual_values = np.asarray(
        actual,
        dtype=float,
    ).reshape(-1)

    predicted_values = np.asarray(
        predicted,
        dtype=float,
    ).reshape(-1)

    if actual_values.size != predicted_values.size:
        raise ValueError(
            "Actual và predicted phải có cùng số phần tử.",
        )

    if not np.all(np.isfinite(actual_values)):
        raise ValueError(
            "Actual chứa giá trị không hữu hạn.",
        )

    if not np.all(np.isfinite(predicted_values)):
        raise ValueError(
            "Predicted chứa giá trị không hữu hạn.",
        )

    return actual_values, predicted_values


def mae(
    actual: np.ndarray,
    predicted: np.ndarray,
) -> float:
    """Mean Absolute Error, giữ nguyên đơn vị tiền tệ."""
    actual_values, predicted_values = _validate_inputs(
        actual,
        predicted,
    )

    if actual_values.size == 0:
        return 0.0

    return float(
        np.mean(
            np.abs(
                actual_values - predicted_values,
            ),
        ),
    )


def wape(
    actual: np.ndarray,
    predicted: np.ndarray,
) -> float:
    """
    Weighted Absolute Percentage Error.

    Kết quả ở dạng tỷ lệ, ví dụ 0.25 tương ứng 25%. Khi toàn bộ
    actual bằng 0, WAPE không xác định; quy ước trả 0 nếu dự báo
    cũng bằng 0 và trả 1 nếu mô hình vẫn dự báo phát sinh chi tiêu.
    Việc chọn mô hình trong trường hợp này phải dựa trên MAE.
    """
    actual_values, predicted_values = _validate_inputs(
        actual,
        predicted,
    )

    if actual_values.size == 0:
        return 0.0

    denominator = float(
        np.sum(
            np.abs(actual_values),
        ),
    )

    absolute_error = float(
        np.sum(
            np.abs(
                actual_values - predicted_values,
            ),
        ),
    )

    if denominator <= _EPSILON:
        predicted_total = float(
            np.sum(
                np.abs(predicted_values),
            ),
        )

        return 0.0 if predicted_total <= _EPSILON else 1.0

    return absolute_error / denominator