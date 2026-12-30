"""Bağlantı kontrolü: `python -m app.trendyol_check`. Kişisel veri yazdırmaz."""
import sys
import time
from collections import Counter

from .config import load_env_file, trendyol_settings
from .orders import to_order, to_store
from .trendyol import TrendyolClient, TrendyolError


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    load_env_file()
    try:
        client = TrendyolClient(trendyol_settings())
        stores = client.stores()
        now = int(time.time() * 1000)
        raw, truncated = client.packages(now - 24 * 3_600_000, now)
    except TrendyolError as error:
        print(f"HATA: {error.message}")
        return 1

    print(f"Şube sayısı: {len(stores)}")
    for item in stores:
        store = to_store(item)
        location = "konum var" if store.lat is not None else "KONUM YOK"
        print(f"  {store.id} {store.name}: teslimat={item.get('deliveryType')}, {location}")

    orders = [to_order(item) for item in raw if item.get("id")]
    print(f"Son 24 saat: {len(orders)} sipariş" + (" (liste eksik)" if truncated else ""))
    print(f"  Statü: {dict(Counter(o.status for o in orders))}")
    print(f"  Teslimat: {dict(Counter(o.delivery for o in orders))}")
    own = [o for o in orders if o.delivery == "own_courier"]
    print(f"  Kendi kuryen, konumu olan: {sum(o.address.lat is not None for o in own)}/{len(own)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
