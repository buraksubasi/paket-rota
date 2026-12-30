"""Trendyol yanıtını uygulamanın sade modeline çevirir. Eksik veya yeni alanlarda hata vermez."""
import math

from pydantic import BaseModel

ACTIVE_STATUSES = ["Created", "Picking", "Invoiced", "Shipped"]
# Model 2 ve gel-al siparişlerinde adres alanlarına gelen yer tutucular.
PLACEHOLDERS = {"tgo yemek", "trendyol yemek"}


class Option(BaseModel):
    name: str
    price: float | None
    options: list["Option"]
    extras: list[str]
    removed: list[str]


class Line(BaseModel):
    name: str
    quantity: int
    cancelled_quantity: int
    unit_price: float | None
    options: list[Option]
    extras: list[str]
    removed: list[str]


class Address(BaseModel):
    text: str | None
    detail: str | None
    directions: str | None
    district: str | None
    neighborhood: str | None
    lat: float | None
    lng: float | None


class Payment(BaseModel):
    type: str | None
    on_delivery: str | None
    meal_card: str | None


class Order(BaseModel):
    id: str
    store_id: int | None
    code: str | None
    order_number: str | None
    status: str
    delivery: str  # own_courier | trendyol_courier | pickup | unknown
    created_at: int | None
    customer_name: str | None
    note: str | None
    phone: str | None
    pin_code: str | None
    address: Address | None
    payment: Payment
    total: float | None
    delivery_fee: float | None
    eta: str | None
    app: str | None
    is_test: bool
    cancel_reason: str | None
    lines: list[Line]


class Store(BaseModel):
    id: int
    name: str | None
    lat: float | None
    lng: float | None


def _text(value) -> str | None:
    if value is None or isinstance(value, (dict, list)):
        return None
    text = str(value).strip()
    return text if text and text.lower() not in PLACEHOLDERS else None


def _number(value) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def coordinates(lat, lng) -> tuple[float | None, float | None]:
    lat, lng = _number(lat), _number(lng)
    if lat is None or lng is None or abs(lat) > 90 or abs(lng) > 180 or (lat == 0 and lng == 0):
        return None, None
    return lat, lng


def _ingredients(values) -> list[str]:
    names = (_text(v.get("name") if isinstance(v, dict) else v) for v in values or [])
    return [name for name in names if name]


def _option(raw: dict) -> Option:
    return Option(
        name=_text(raw.get("name")) or "?",
        price=_number(raw.get("price")),
        options=[_option(o) for o in raw.get("modifierProducts") or [] if o],
        extras=_ingredients(raw.get("extraIngredients")),
        removed=_ingredients(raw.get("removedIngredients")),
    )


def _line(raw: dict) -> Line:
    items = raw.get("items") or []
    cancelled = sum(1 for item in items if item.get("isCancelled"))
    # Serviste adet alanı yok: her birim `items` içinde ayrı bir kayıttır.
    quantity = len(items) - cancelled if items else 1
    base = _option(raw)
    return Line(
        name=base.name,
        quantity=quantity,
        cancelled_quantity=cancelled,
        unit_price=base.price,
        options=base.options,
        extras=base.extras,
        removed=base.removed,
    )


def _delivery(raw: dict) -> str:
    if raw.get("storePickupSelected"):  # gel-al siparişte deliveryType STORE gelir
        return "pickup"
    return {"STORE": "own_courier", "GO": "trendyol_courier"}.get(raw.get("deliveryType"), "unknown")


def to_order(raw: dict) -> Order:
    customer = raw.get("customer") or {}
    address = raw.get("address") or {}
    payment = raw.get("payment") or {}
    on_delivery = payment.get("onDelivery") or {}
    meal_card = payment.get("mealCard") or {}
    cancel = raw.get("cancelInfo") or {}
    delivery = _delivery(raw)

    target = None
    if delivery == "own_courier":
        lat, lng = coordinates(address.get("latitude"), address.get("longitude"))
        target = Address(
            text=_text(address.get("address1")),
            detail=_text(address.get("address2")),
            directions=_text(address.get("addressDescription")),
            district=_text(address.get("district")),
            neighborhood=_text(address.get("neighborhood")),
            lat=lat,
            lng=lng,
        )

    name = " ".join(
        filter(None, (_text(customer.get("firstName")), _text(customer.get("lastName"))))
    )
    created = _number(raw.get("packageCreationDate"))
    store_id = _number(raw.get("storeId"))
    return Order(
        id=str(raw["id"]),
        store_id=None if store_id is None else int(store_id),
        code=_text(raw.get("orderCode")),
        order_number=_text(raw.get("orderNumber")),
        status=_text(raw.get("packageStatus")) or "?",
        delivery=delivery,
        created_at=None if created is None else int(created),
        customer_name=name or None,
        note=_text(raw.get("customerNote")),
        phone=_text(address.get("phone")) or _text(raw.get("callCenterPhone")),
        pin_code=_text(address.get("pinCode")),
        address=target,
        payment=Payment(
            type=_text(payment.get("paymentType")),
            on_delivery=_text(on_delivery.get("paymentType")),
            meal_card=_text(meal_card.get("cardSourceType") or meal_card.get("mealCardName")),
        ),
        total=_number(raw.get("totalPrice")),
        delivery_fee=_number(raw.get("totalDeliveryPrice")),
        eta=_text(raw.get("eta")),
        app=_text((raw.get("userInformation") or {}).get("appName")),
        is_test=bool(raw.get("testPackage")),
        cancel_reason=_text(cancel.get("reason")) or _text(cancel.get("reasonCode")),
        lines=[_line(line) for line in raw.get("lines") or []],
    )


def to_store(raw: dict) -> Store:
    location = raw.get("location") or {}
    lat, lng = coordinates(location.get("latitude"), location.get("longitude"))
    return Store(id=int(raw["id"]), name=_text(raw.get("name")), lat=lat, lng=lng)
