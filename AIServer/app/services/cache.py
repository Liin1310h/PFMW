from __future__ import annotations

from dataclasses import dataclass
from threading import Lock
import time

from app.schemas.forecast import ForecastResponse


@dataclass(slots=True)
class CacheItem:
    expires_at: float
    response: ForecastResponse


class ForecastCache:
    def __init__(
        self,
        ttl_seconds: int,
    ) -> None:
        self._ttl_seconds = max(
            0,
            ttl_seconds,
        )

        self._items: dict[
            str,
            CacheItem,
        ] = {}

        self._lock = Lock()

    def get(
        self,
        key: str,
    ) -> ForecastResponse | None:
        if self._ttl_seconds <= 0:
            return None

        now = time.monotonic()

        with self._lock:
            item = self._items.get(key)

            if item is None:
                return None

            if item.expires_at <= now:
                self._items.pop(
                    key,
                    None,
                )
                return None

            return item.response.model_copy(
                update={
                    "cache_hit": True,
                },
                deep=True,
            )

    def set(
        self,
        key: str,
        response: ForecastResponse,
    ) -> None:
        if self._ttl_seconds <= 0:
            return

        with self._lock:
            self._items[key] = CacheItem(
                expires_at=(
                    time.monotonic()
                    + self._ttl_seconds
                ),
                response=response.model_copy(
                    update={
                        "cache_hit": False,
                    },
                    deep=True,
                ),
            )
