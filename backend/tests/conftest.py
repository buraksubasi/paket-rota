import pytest

from app import auth, order_routes, trendyol

VARS = [
    "TGO_SUPPLIER_ID", "TGO_API_KEY", "TGO_API_SECRET", "TGO_EXECUTOR_EMAIL", "TGO_STORE_ID",
    "TGO_BASE_URL", "APP_PASSWORD", "SESSION_SECRET", "COOKIE_SECURE",
    "BASE_LOCATION", "BASE_NAME",
]


@pytest.fixture(autouse=True)
def clean_state(monkeypatch):
    """Geliştiricinin gerçek .env değerleri testlere sızmasın; gerçek ağa çıkılmasın."""
    for name in VARS:
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setattr(trendyol, "transport", None)
    order_routes.orders_cache.clear()
    order_routes.stores_cache.clear()
    auth._failures.clear()
