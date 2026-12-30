"""Trendyol dökümanındaki Model 1 ve Model 2 örneklerinden kısaltılmış veriler."""


def option(name, price=0, **extra):
    return {
        "name": name, "price": price, "productId": 1, "modifierGroupId": 1,
        "modifierProducts": [], "extraIngredients": [], "removedIngredients": [], **extra,
    }


def items(count, cancelled=0):
    return [
        {"packageItemId": str(i), "lineItemId": i, "isCancelled": i < cancelled}
        for i in range(count)
    ]


def line(name, price, count, options=(), cancelled=0):
    return {
        "price": price, "unitSellingPrice": price, "name": name,
        "items": items(count, cancelled), "modifierProducts": list(options),
        "extraIngredients": [], "removedIngredients": [],
    }


def model1(**changes):
    return {
        "id": "4dc2e9573983ce9fb97aa905df33f06fc3717b775a1d8391de1ca3750a9de6a4",
        "supplierId": 107385, "storeId": 153, "orderCode": "1E1", "storePickupSelected": False,
        "deliveryType": "STORE", "packageCreationDate": 1783520347138,
        "orderNumber": "1199521762", "totalPrice": 602.7, "callCenterPhone": "0212 365 34 03",
        "customer": {"id": 1, "firstName": "Oms", "lastName": "M", "email": "a@b.com"},
        "payment": {"paymentType": "PAY_WITH_CARD", "mealCard": None, "onDelivery": None},
        "address": {
            "address1": "Gündoğdu Koleji Yanı", "address2": "İş Adresi", "district": "Kadıköy",
            "neighborhood": "Caferağa", "apartmentNumber": "TGO Yemek", "floor": "2TGO Yemek",
            "addressDescription": "Kadıköy - ISA2", "latitude": "36.983687",
            "longitude": "35.3272959", "phone": "5554443322", "pinCode": "673985557",
        },
        "packageStatus": "Created",
        "lines": [
            line("Big King Menü", 145, 2, [option("Big King"), option("Sprite", 30.5)]),
            line("Çiğ Köfte Menü", 75, 2),
            line("Tavuklu Salatalı Pilav", 81.35, 2),
        ],
        "customerNote": "Servis İstiyorum", "cancelInfo": None, "eta": "15 - 36 dk",
        "testPackage": False, "userInformation": {"appName": "Trendyol"},
        "totalDeliveryPrice": 15.99,
        **changes,
    }


def model2(**changes):
    placeholder = "TGO Yemek"
    return model1(
        id="425adca7", orderCode="1E2", deliveryType="GO", totalPrice=371.5,
        totalDeliveryPrice=None,
        address={
            "address1": placeholder, "address2": placeholder, "district": placeholder,
            "neighborhood": placeholder, "addressDescription": placeholder,
            "latitude": placeholder, "longitude": placeholder, "phone": "0212 365 34 03",
        },
        lines=[line("Penne Menü", 91.0, 1), line("Kıymalı Pide", 159.25, 1),
               line("Tavuk Dürüm", 121.25, 1)],
        **changes,
    )
