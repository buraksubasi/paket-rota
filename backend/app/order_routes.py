"""Sipariş ve şube uçları. Sonuçlar kısa süre bellekte tutulur, diske yazılmaz."""
import threading
import time
from enum import Enum, IntEnum

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel

from .auth import require_session
from .config import trendyol_settings
from .orders import ACTIVE_STATUSES, Order, Store, to_order, to_store
from .trendyol import TrendyolClient, TrendyolError

ORDERS_TTL_S = 10
STORES_TTL_S = 3600

router = APIRouter(dependencies=[Depends(require_session)])


class Hours(IntEnum):
    day = 24
    three_days = 72
    week = 168


class StatusFilter(str, Enum):
    active = "active"
    all = "all"


class OrdersResponse(BaseModel):
    fetched_at: int
    truncated: bool
    orders: list[Order]


class Cache:
    """Kilit sayesinde aynı anda gelen istekler tek Trendyol çağrısı yapar."""

    def __init__(self):
        self._items: dict = {}
        self._lock = threading.Lock()

    def get(self, key, ttl, load):
        with self._lock:
            hit = self._items.get(key)
            if hit and time.monotonic() - hit[0] < ttl:
                return hit[1]
            value = load()
            self._items[key] = (time.monotonic(), value)
            return value

    def clear(self):
        with self._lock:
            self._items.clear()


orders_cache = Cache()
stores_cache = Cache()


def _call(cache: Cache, key, ttl: int, load):
    settings = trendyol_settings()
    try:
        client = TrendyolClient(settings)
        return cache.get((settings, key), ttl, lambda: load(client))
    except TrendyolError as error:
        raise HTTPException(error.status_code, error.message) from error


@router.get("/api/orders", response_model=OrdersResponse)
def list_orders(
    response: Response, hours: Hours = Hours.day, status: StatusFilter = StatusFilter.active
):
    def load(client: TrendyolClient):
        now = int(time.time() * 1000)
        statuses = ACTIVE_STATUSES if status is StatusFilter.active else None
        raw, truncated = client.packages(now - hours * 3_600_000, now, statuses)
        orders = [to_order(item) for item in raw if item.get("id")]
        orders.sort(key=lambda o: o.created_at or 0, reverse=True)
        return OrdersResponse(fetched_at=now, truncated=truncated, orders=orders)

    response.headers["Cache-Control"] = "no-store"
    return _call(orders_cache, (hours, status), ORDERS_TTL_S, load)


@router.get("/api/stores", response_model=list[Store])
def list_stores():
    return _call(
        stores_cache,
        "stores",
        STORES_TTL_S,
        lambda client: [to_store(s) for s in client.stores() if s.get("id") is not None],
    )
