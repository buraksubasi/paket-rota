"""Trendyol Go Yemek API istemcisi. Yalnızca GET isteği atar."""
import httpx

from .config import Settings

TIMEOUT_S = 10.0
PAGE_SIZE = 50
MAX_PAGES = 20

transport: httpx.BaseTransport | None = None  # testler sahte yanıt için değiştirir


class TrendyolError(Exception):
    """`status_code` bizim API'nin döneceği koddur; Trendyol'unki aynen iletilmez."""

    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


class TrendyolClient:
    def __init__(self, settings: Settings):
        if settings.missing:
            names = ", ".join(settings.missing)
            raise TrendyolError(503, f"Trendyol bağlantısı ayarlanmamış. Eksik: {names}")
        self.settings = settings

    def _get(self, client: httpx.Client, path: str, params: dict) -> dict:
        try:
            response = client.get(path, params=params)
        except httpx.HTTPError as error:
            raise TrendyolError(502, "Trendyol'a ulaşılamıyor.") from error

        code = response.status_code
        if code == 401:
            raise TrendyolError(502, "Trendyol API bilgileri hatalı.")
        if code == 403:
            raise TrendyolError(502, "Trendyol erişimi reddetti.")
        if code == 429:
            raise TrendyolError(503, "Trendyol istek sınırı aşıldı, birazdan denenecek.")
        if code >= 500:
            raise TrendyolError(502, "Trendyol'a ulaşılamıyor.")
        if code != 200:
            raise TrendyolError(502, f"Trendyol isteği kabul etmedi (hata {code}).")
        try:
            data = response.json()
        except ValueError as error:
            raise TrendyolError(502, "Trendyol'dan anlaşılmayan bir yanıt geldi.") from error
        if not isinstance(data, dict):
            raise TrendyolError(502, "Trendyol'dan anlaşılmayan bir yanıt geldi.")
        return data

    def _pages(self, path: str, items_key: str, params: dict) -> tuple[list[dict], bool]:
        """Tüm sayfaları dolaşır. İkinci değer: sayfa sınırı yüzünden liste eksik mi."""
        s = self.settings
        items: dict = {}
        with httpx.Client(
            base_url=s.base_url,
            auth=(s.api_key, s.api_secret),
            headers={
                "User-Agent": f"{s.supplier_id} - SelfIntegration",
                "x-agentname": "SelfIntegration",
                "x-executor-user": s.executor_email,
            },
            timeout=TIMEOUT_S,
            transport=transport,
        ) as client:
            for page in range(MAX_PAGES):
                data = self._get(client, path, {**params, "page": page, "size": PAGE_SIZE})
                content = data.get(items_key) or []
                for item in content:
                    items[item.get("id")] = item  # sayfalar kayarsa tekrarı ayıklar
                if not content or page + 1 >= (data.get("totalPages") or 0):
                    return list(items.values()), False
        return list(items.values()), True

    def packages(
        self, start_ms: int, end_ms: int, statuses: list[str] | None = None
    ) -> tuple[list[dict], bool]:
        params: dict = {
            "packageModificationStartDate": start_ms,
            "packageModificationEndDate": end_ms,
        }
        if statuses:
            params["packageStatuses"] = ",".join(statuses)
        if self.settings.store_id:
            params["storeId"] = self.settings.store_id
        path = f"/order/meal/suppliers/{self.settings.supplier_id}/packages"
        return self._pages(path, "content", params)

    def stores(self) -> list[dict]:
        path = f"/store/meal/suppliers/{self.settings.supplier_id}/stores"
        return self._pages(path, "restaurants", {})[0]
