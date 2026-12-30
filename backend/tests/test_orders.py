import pytest

from app.orders import to_order, to_store

from .samples import line, model1, model2, option


def test_model1_sample():
    order = to_order(model1())
    assert order.delivery == "own_courier"
    assert (order.code, order.status, order.store_id) == ("1E1", "Created", 153)
    assert (order.address.lat, order.address.lng) == (36.983687, 35.3272959)
    assert order.address.text == "Gündoğdu Koleji Yanı"
    assert (order.customer_name, order.phone, order.pin_code) == ("Oms M", "5554443322", "673985557")
    assert [line.quantity for line in order.lines] == [2, 2, 2]
    # Satır fiyatına seçenekler dahildir.
    assert sum(x.unit_price * x.quantity for x in order.lines) == pytest.approx(order.total)
    assert "a@b.com" not in order.model_dump_json()


def test_model2_has_no_address():
    order = to_order(model2())
    assert order.delivery == "trendyol_courier"
    assert order.address is None
    assert order.delivery_fee is None
    assert sum(x.unit_price * x.quantity for x in order.lines) == pytest.approx(order.total)


def test_pickup_wins_over_delivery_type():
    order = to_order(model1(storePickupSelected=True))
    assert order.delivery == "pickup"
    assert order.address is None


@pytest.mark.parametrize("value", ["TGO Yemek", "", None, "nan", "91"])
def test_bad_coordinates_become_null(value):
    raw = model1()
    raw["address"]["latitude"] = value
    address = to_order(raw).address
    assert (address.lat, address.lng) == (None, None)


def test_cancelled_items_and_nested_options():
    nested = option("Menü", modifierProducts=[option(
        "Burger", modifierProducts=[option("Sos", 5)],
        removedIngredients=[{"id": 1, "name": "Soğan"}], extraIngredients=[{"name": "Peynir"}],
    )])
    result = to_order(model1(lines=[line("Set", 100, 3, [nested], cancelled=1)])).lines[0]
    assert (result.quantity, result.cancelled_quantity) == (2, 1)
    burger = result.options[0].options[0]
    assert burger.options[0].name == "Sos"
    assert (burger.removed, burger.extras) == (["Soğan"], ["Peynir"])


def test_on_delivery_payment_and_unknown_values():
    payment = {"paymentType": "PAY_WITH_ON_DELIVERY", "onDelivery": {"paymentType": "CASH"}}
    order = to_order(model1(payment=payment, packageStatus="Teleported", deliveryType="DRONE",
                            somethingNew={"a": 1}, orderCode="4D5AC"))
    assert (order.payment.type, order.payment.on_delivery) == ("PAY_WITH_ON_DELIVERY", "CASH")
    assert (order.status, order.delivery, order.code) == ("Teleported", "unknown", "4D5AC")


def test_minimal_package():
    order = to_order({"id": "x"})
    assert (order.status, order.lines, order.total, order.address) == ("?", [], None, None)


def test_store_location():
    store = to_store({"id": 1, "name": "R", "location": {"latitude": "41.00", "longitude": "29.00"}})
    assert (store.lat, store.lng) == (41.0, 29.0)
    assert to_store({"id": 2}).lat is None
