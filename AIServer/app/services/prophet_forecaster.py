from __future__ import annotations

import warnings

import numpy as np
import pandas as pd

from app.schemas.forecast import ForecastPoint


def forecast_prophet(
    history: pd.DataFrame,
    periods: int,
) -> list[ForecastPoint]:
    try:
        from prophet import Prophet
    except ImportError as error:
        raise RuntimeError(
            "Thư viện prophet chưa được cài đặt.",
        ) from error

    train = history[
        ["ds", "y"]
    ].copy()

    train["y"] = np.log1p(
        train["y"].clip(lower=0.0),
    )

    model = Prophet(
        yearly_seasonality=False,
        weekly_seasonality=True,
        daily_seasonality=False,
        seasonality_mode="additive",
        changepoint_prior_scale=0.05,
        seasonality_prior_scale=1.0,
        interval_width=0.80,
        uncertainty_samples=200,
    )

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        model.fit(train)

    future = pd.DataFrame(
        {
            "ds": pd.date_range(
                start=pd.Timestamp(
                    history["ds"].max(),
                )
                + pd.Timedelta(days=1),
                periods=periods,
                freq="D",
            ),
        },
    )

    forecast = model.predict(future)

    amount = np.maximum(
        0.0,
        np.expm1(
            forecast["yhat"].to_numpy(
                dtype=float,
            ),
        ),
    )

    lower = np.maximum(
        0.0,
        np.expm1(
            forecast["yhat_lower"].to_numpy(
                dtype=float,
            ),
        ),
    )

    upper = np.maximum(
        0.0,
        np.expm1(
            forecast["yhat_upper"].to_numpy(
                dtype=float,
            ),
        ),
    )

    points: list[ForecastPoint] = []

    for index, row in forecast.iterrows():
        point_amount = float(amount[index])
        point_lower = min(
            point_amount,
            float(lower[index]),
        )
        point_upper = max(
            point_amount,
            float(upper[index]),
        )

        points.append(
            ForecastPoint(
                date=pd.Timestamp(
                    row["ds"],
                ).date(),
                amount=point_amount,
                lower_amount=point_lower,
                upper_amount=point_upper,
            ),
        )

    return points
