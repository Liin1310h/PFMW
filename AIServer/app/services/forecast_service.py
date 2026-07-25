from __future__ import annotations

from datetime import datetime, timezone
import hashlib
from threading import BoundedSemaphore

import numpy as np
import pandas as pd

from app.core.config import settings
from app.schemas.forecast import (
    ForecastMethod,
    ForecastPoint,
    ForecastReadinessLevel,
    ForecastRequest,
    ForecastResponse,
    ModelValidationResult,
)
from app.services.baseline import (
    forecast_baseline,
    forecast_cold_start,
)
from app.services.cache import ForecastCache
from app.services.metrics import mae, wape
from app.services.preprocessing import (
    build_daily_series,
    clip_outliers_for_model,
)
from app.services.prophet_forecaster import forecast_prophet


class ForecastBusyError(RuntimeError):
    pass


class ForecastService:
    """Điều phối tiền xử lý, lựa chọn mô hình và dự báo."""

    _MODEL_SELECTION_VERSION = "rolling-backtest-v2"
    _DEFAULT_MAX_BACKTEST_FOLDS = 3
    _MAX_BACKTEST_HORIZON_DAYS = 7
    _MIN_BACKTEST_TRAIN_DAYS = 28
    _DEFAULT_PROPHET_IMPROVEMENT_RATIO = 0.05
    _MAX_ALLOWED_MAE_DEGRADATION_RATIO = 0.05

    def __init__(self) -> None:
        self._cache = ForecastCache(
            settings.cache_ttl_seconds,
        )

        self._training_slots = BoundedSemaphore(
            settings.max_concurrent_training,
        )

    def forecast(
        self,
        request: ForecastRequest,
    ) -> ForecastResponse:
        """Nhận request và trả kết quả dự báo."""
        cache_key = self._build_cache_key(
            request,
        )

        cached = self._cache.get(
            cache_key,
        )

        if cached is not None:
            return cached

        acquired = self._training_slots.acquire(
            timeout=settings.training_wait_timeout_seconds,
        )

        if not acquired:
            raise ForecastBusyError(
                "ML service đang xử lý quá nhiều lượt huấn luyện.",
            )

        try:
            response = self._forecast_uncached(
                request,
            )

            self._cache.set(
                cache_key,
                response,
            )

            return response
        finally:
            self._training_slots.release()

    def _forecast_uncached(
        self,
        request: ForecastRequest,
    ) -> ForecastResponse:
        """Dự báo khi chưa có kết quả trong cache."""
        preprocessed = build_daily_series(
            request.daily_spending,
            request.from_date,
            request.to_date,
        )

        frame = preprocessed.frame
        periods = request.forecast_days

        non_zero_days = int(
            (
                frame["y_original"] > 0
            ).sum(),
        )

        validation = ModelValidationResult()

        if self._should_use_cold_start(
            request,
            frame,
            non_zero_days,
        ):
            points = forecast_cold_start(
                frame,
                periods,
                request.survey,
            )

            model_used = ForecastMethod.COLD_START
            selection_reason = (
                "Dữ liệu chưa đủ cho mô hình chuỗi thời gian; "
                "sử dụng khảo sát hoặc heuristic."
            )

        elif not self._can_try_prophet(
            request,
            frame,
            non_zero_days,
        ):
            points = forecast_baseline(
                frame,
                periods,
            )

            model_used = ForecastMethod.BASELINE
            selection_reason = (
                "Dữ liệu đủ cho baseline nhưng chưa đủ điều kiện "
                "để backtesting Prophet."
            )

        else:
            (
                points,
                model_used,
                selection_reason,
                validation,
            ) = self._select_validated_model(
                frame,
                periods,
            )

        return self._build_response(
            request=request,
            frame=frame,
            points=points,
            model_used=model_used,
            selection_reason=selection_reason,
            validation=validation,
            clipped_outlier_count=(
                preprocessed.clipped_outlier_count
            ),
            outlier_upper_bound=(
                preprocessed.outlier_upper_bound
            ),
        )

    @staticmethod
    def _should_use_cold_start(
        request: ForecastRequest,
        frame: pd.DataFrame,
        non_zero_days: int,
    ) -> bool:
        """Kiểm tra trường hợp phải dùng ước lượng khởi đầu."""
        return (
            request.readiness
            == ForecastReadinessLevel.COLD_START
            or len(frame) < 14
            or non_zero_days < 5
        )

    @staticmethod
    def _can_try_prophet(
        request: ForecastRequest,
        frame: pd.DataFrame,
        non_zero_days: int,
    ) -> bool:
        """Kiểm tra dữ liệu có đủ điều kiện thử Prophet hay không."""
        return (
            request.readiness
            == ForecastReadinessLevel.PROPHET_READY
            and len(frame)
            >= settings.minimum_prophet_calendar_days
            and non_zero_days
            >= settings.minimum_prophet_non_zero_days
        )

    def _select_validated_model(
        self,
        frame: pd.DataFrame,
        periods: int,
    ) -> tuple[
        list[ForecastPoint],
        ForecastMethod,
        str,
        ModelValidationResult,
    ]:
        """
        So sánh Baseline và Prophet bằng rolling-origin backtesting.

        Mỗi fold chỉ sử dụng dữ liệu trước thời điểm kiểm tra để huấn
        luyện. Ngưỡng cắt ngoại lệ cũng được tính riêng từ tập train,
        tránh rò rỉ dữ liệu tương lai.
        """
        splits = self._build_backtest_splits(
            frame,
            periods,
        )

        baseline_actual_parts: list[np.ndarray] = []
        baseline_prediction_parts: list[np.ndarray] = []
        prophet_prediction_parts: list[np.ndarray] = []

        prophet_error: Exception | None = None

        for train_end, test_end in splits:
            raw_train = frame.iloc[
                :train_end
            ][["ds", "y_original"]].copy()

            train, _, _ = clip_outliers_for_model(
                raw_train,
            )

            test = frame.iloc[
                train_end:test_end
            ]

            fold_days = len(test)

            actual = test[
                "y_original"
            ].to_numpy(
                dtype=float,
            )

            baseline_holdout = forecast_baseline(
                train,
                fold_days,
            )

            baseline_predicted = self._point_amounts(
                baseline_holdout,
            )

            baseline_actual_parts.append(
                actual,
            )
            baseline_prediction_parts.append(
                baseline_predicted,
            )

            # Prophet phải chạy ổn định ở tất cả các fold mới được chọn.
            if prophet_error is not None:
                continue

            try:
                prophet_holdout = forecast_prophet(
                    train,
                    fold_days,
                )

                prophet_prediction_parts.append(
                    self._point_amounts(
                        prophet_holdout,
                    ),
                )
            except Exception as error:  # noqa: BLE001
                prophet_error = error

        actual_all = np.concatenate(
            baseline_actual_parts,
        )

        baseline_all = np.concatenate(
            baseline_prediction_parts,
        )

        baseline_mae = mae(
            actual_all,
            baseline_all,
        )

        baseline_wape = wape(
            actual_all,
            baseline_all,
        )

        validation_days = int(
            actual_all.size,
        )

        validation = ModelValidationResult(
            validation_days=validation_days,
            baseline_mae=baseline_mae,
            baseline_wape=baseline_wape,
        )

        fold_count = len(splits)

        if (
            prophet_error is not None
            or len(prophet_prediction_parts) != fold_count
        ):
            points = forecast_baseline(
                frame,
                periods,
            )

            error_name = (
                type(prophet_error).__name__
                if prophet_error is not None
                else "IncompleteBacktest"
            )

            return (
                points,
                ForecastMethod.BASELINE,
                (
                    "Prophet không hoàn thành rolling backtesting trên "
                    f"{fold_count} fold; fallback sang baseline "
                    f"({error_name})."
                ),
                validation,
            )

        prophet_all = np.concatenate(
            prophet_prediction_parts,
        )

        prophet_mae = mae(
            actual_all,
            prophet_all,
        )

        prophet_wape = wape(
            actual_all,
            prophet_all,
        )

        validation.prophet_mae = prophet_mae
        validation.prophet_wape = prophet_wape

        (
            prophet_is_better,
            metric_name,
            baseline_score,
            prophet_score,
            improvement_ratio,
        ) = self._compare_models(
            actual=actual_all,
            baseline_mae=baseline_mae,
            baseline_wape=baseline_wape,
            prophet_mae=prophet_mae,
            prophet_wape=prophet_wape,
        )

        if prophet_is_better:
            points = forecast_prophet(
                frame,
                periods,
            )

            return (
                points,
                ForecastMethod.PROPHET,
                (
                    "Prophet được chọn sau rolling backtesting "
                    f"{fold_count} fold/{validation_days} ngày: "
                    f"{metric_name}={self._format_metric(metric_name, prophet_score)} "
                    "so với baseline="
                    f"{self._format_metric(metric_name, baseline_score)}, "
                    f"cải thiện {improvement_ratio * 100:.2f}%."
                ),
                validation,
            )

        points = forecast_baseline(
            frame,
            periods,
        )

        required_improvement = (
            self._get_prophet_improvement_ratio()
        )

        return (
            points,
            ForecastMethod.BASELINE,
            (
                "Baseline được chọn sau rolling backtesting "
                f"{fold_count} fold/{validation_days} ngày. "
                f"Prophet có {metric_name}="
                f"{self._format_metric(metric_name, prophet_score)}, "
                "baseline="
                f"{self._format_metric(metric_name, baseline_score)}; "
                f"mức cải thiện {improvement_ratio * 100:.2f}% "
                "chưa đáp ứng ngưỡng "
                f"{required_improvement * 100:.0f}% hoặc MAE kém ổn định."
            ),
            validation,
        )

    def _build_backtest_splits(
        self,
        frame: pd.DataFrame,
        periods: int,
    ) -> list[tuple[int, int]]:
        """Tạo các cửa sổ train/test theo kiểu expanding window."""
        configured_validation_days = max(
            1,
            int(
                getattr(
                    settings,
                    "validation_days",
                    self._MAX_BACKTEST_HORIZON_DAYS,
                ),
            ),
        )

        horizon = max(
            1,
            min(
                periods,
                configured_validation_days,
                self._MAX_BACKTEST_HORIZON_DAYS,
            ),
        )

        max_folds = max(
            1,
            int(
                getattr(
                    settings,
                    "backtest_folds",
                    self._DEFAULT_MAX_BACKTEST_FOLDS,
                ),
            ),
        )

        possible_folds = (
            len(frame) - self._MIN_BACKTEST_TRAIN_DAYS
        ) // horizon

        fold_count = min(
            max_folds,
            max(1, possible_folds),
        )

        splits: list[tuple[int, int]] = []

        for fold_from_end in range(
            fold_count - 1,
            -1,
            -1,
        ):
            test_end = len(frame) - fold_from_end * horizon
            train_end = test_end - horizon

            if train_end < self._MIN_BACKTEST_TRAIN_DAYS:
                continue

            minimum_fold_non_zero_days = max(
                5,
                int(
                    settings.minimum_prophet_non_zero_days
                    // 2
                ),
            )

            train_non_zero_days = int(
                (
                    frame.iloc[:train_end]["y_original"]
                    > 0
                ).sum(),
            )

            if train_non_zero_days < minimum_fold_non_zero_days:
                continue

            splits.append(
                (
                    train_end,
                    test_end,
                ),
            )

        if not splits:
            validation_days = min(
                horizon,
                max(
                    1,
                    len(frame) // 5,
                ),
            )

            train_end = len(frame) - validation_days

            if train_end <= 0:
                raise ValueError(
                    "Không đủ dữ liệu để backtesting.",
                )

            splits.append(
                (
                    train_end,
                    len(frame),
                ),
            )

        return splits

    def _compare_models(
        self,
        actual: np.ndarray,
        baseline_mae: float,
        baseline_wape: float,
        prophet_mae: float,
        prophet_wape: float,
    ) -> tuple[
        bool,
        str,
        float,
        float,
        float,
    ]:
        """So sánh mô hình với biên cải thiện tối thiểu."""
        actual_total = float(
            np.sum(
                np.abs(actual),
            ),
        )

        if actual_total > 1e-9:
            metric_name = "WAPE"
            baseline_score = baseline_wape
            prophet_score = prophet_wape
        else:
            # WAPE không có ý nghĩa khi toàn bộ actual bằng 0.
            metric_name = "MAE"
            baseline_score = baseline_mae
            prophet_score = prophet_mae

        if baseline_score <= 1e-9:
            improvement_ratio = (
                0.0
                if prophet_score <= 1e-9
                else -1.0
            )
        else:
            improvement_ratio = (
                baseline_score - prophet_score
            ) / baseline_score

        required_improvement = (
            self._get_prophet_improvement_ratio()
        )

        mae_is_stable = (
            prophet_mae
            <= baseline_mae
            * (
                1.0
                + self._MAX_ALLOWED_MAE_DEGRADATION_RATIO
            )
        )

        prophet_is_better = (
            improvement_ratio >= required_improvement
            and mae_is_stable
        )

        return (
            prophet_is_better,
            metric_name,
            baseline_score,
            prophet_score,
            improvement_ratio,
        )

    @classmethod
    def _get_prophet_improvement_ratio(
        cls,
    ) -> float:
        configured = float(
            getattr(
                settings,
                "prophet_min_improvement_ratio",
                cls._DEFAULT_PROPHET_IMPROVEMENT_RATIO,
            ),
        )

        return min(
            0.50,
            max(
                0.0,
                configured,
            ),
        )

    @staticmethod
    def _point_amounts(
        points: list[ForecastPoint],
    ) -> np.ndarray:
        return np.asarray(
            [
                point.amount
                for point in points
            ],
            dtype=float,
        )

    @staticmethod
    def _format_metric(
        metric_name: str,
        value: float,
    ) -> str:
        if metric_name == "WAPE":
            return f"{value * 100:.2f}%"

        return f"{value:.2f}"

    @staticmethod
    def _build_response(
        request: ForecastRequest,
        frame: pd.DataFrame,
        points: list[ForecastPoint],
        model_used: ForecastMethod,
        selection_reason: str,
        validation: ModelValidationResult,
        clipped_outlier_count: int,
        outlier_upper_bound: float | None,
    ) -> ForecastResponse:
        total_amount = sum(
            point.amount
            for point in points
        )

        total_lower = sum(
            point.lower_amount
            for point in points
        )

        total_upper = sum(
            point.upper_amount
            for point in points
        )

        return ForecastResponse(
            user_id=request.user_id,
            currency=request.currency,
            generated_at=datetime.now(
                timezone.utc,
            ),
            model_used=model_used,
            selection_reason=selection_reason,
            history_day_count=len(frame),
            non_zero_day_count=int(
                (
                    frame["y_original"] > 0
                ).sum(),
            ),
            clipped_outlier_count=(
                clipped_outlier_count
            ),
            outlier_upper_bound=(
                outlier_upper_bound
            ),
            validation=validation,
            forecasts=points,
            total_amount=max(
                0.0,
                float(total_amount),
            ),
            total_lower_amount=max(
                0.0,
                float(total_lower),
            ),
            total_upper_amount=max(
                0.0,
                float(total_upper),
            ),
            cache_hit=False,
        )

    @classmethod
    def _build_cache_key(
        cls,
        request: ForecastRequest,
    ) -> str:
        """Sinh cache key có kèm phiên bản thuật toán lựa chọn mô hình."""
        payload = request.model_dump_json(
            by_alias=True,
            exclude_none=True,
        )

        versioned_payload = (
            f"{cls._MODEL_SELECTION_VERSION}|{payload}"
        )

        return hashlib.sha256(
            versioned_payload.encode("utf-8"),
        ).hexdigest()


forecast_service = ForecastService()