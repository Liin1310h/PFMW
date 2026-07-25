from fastapi import FastAPI

from app.api.routes.forecast import router as forecast_router
from app.core.config import settings


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
)


@app.get("/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
    }


app.include_router(
    forecast_router,
    prefix="/api/ai",
)
