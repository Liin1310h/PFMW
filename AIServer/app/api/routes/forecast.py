from fastapi import (
    APIRouter,
    HTTPException,
    status,
)

from app.schemas.balance_forecast import (
    BalanceForecastRequest,
    BalanceForecastResponse,
    BalanceScenarioRequest,
    BalanceScenarioResponse,
)
from app.schemas.forecast import (
    ForecastRequest,
    ForecastResponse,
)
from app.services.balance_forecast import (
    forecast_balance,
    forecast_balance_scenario,
)
from app.services.forecast_service import (
    ForecastBusyError,
    forecast_service,
)


router = APIRouter(
    tags=["Forecast"],
)


@router.post(
    "/forecast-7days",
    response_model=ForecastResponse,
    response_model_by_alias=True,
)
def forecast_7_days(
    request: ForecastRequest,
) -> ForecastResponse:
    try:
        return forecast_service.forecast(
            request,
        )

    except ForecastBusyError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error

    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(error),
        ) from error


@router.post(
    "/balance-forecast",
    response_model=BalanceForecastResponse,
    response_model_by_alias=True,
)
def balance_forecast(
    request: BalanceForecastRequest,
) -> BalanceForecastResponse:
    """Dự báo số dư theo khoảng cho 1–90 ngày tới."""
    return forecast_balance(
        request,
    )


@router.post(
    "/balance-scenario",
    response_model=BalanceScenarioResponse,
    response_model_by_alias=True,
)
def balance_scenario(
    request: BalanceScenarioRequest,
) -> BalanceScenarioResponse:
    """So số dư khi có và khi không có một khoản dự định."""
    return forecast_balance_scenario(
        request,
    )
