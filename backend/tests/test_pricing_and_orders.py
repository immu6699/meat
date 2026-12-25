from decimal import Decimal

from conftest import login_token


def test_transparent_pricing_breakdown_pickup_and_delivery(client):
    products = client.get("/api/v1/catalog/products").json()
    mutton = next(p for p in products if p["slug"] == "prime-goat-biryani-cut")
    biryani_prep = next(o for o in mutton["preparation_options"] if o["code"] == "BIRYANI")

    # Store pickup: delivery charge must be 0.00
    pickup_res = client.post(
        "/api/v1/pricing/calculate",
        json={
            "items": [
                {
                    "product_id": mutton["id"],
                    "quantity_kg": 5,
                    "preparation_option_id": biryani_prep["id"],
                }
            ],
            "fulfillment_type": "STORE_PICKUP",
        },
    )
    assert pickup_res.status_code == 200, pickup_res.text
    p = pickup_res.json()
    assert Decimal(str(p["meat_subtotal"])) == Decimal("4300.00")
    assert Decimal(str(p["preparation_total"])) == Decimal("60.00")
    assert Decimal(str(p["delivery_charge"])) == Decimal("0.00")
    assert Decimal(str(p["grand_total"])) > Decimal(str(p["meat_subtotal"]))

    # Home delivery in serviceable pincode below free delivery threshold
    deliv_res = client.post(
        "/api/v1/pricing/calculate",
        json={
            "items": [
                {
                    "product_id": mutton["id"],
                    "quantity_kg": 2,
                    "preparation_option_id": biryani_prep["id"],
                }
            ],
            "fulfillment_type": "HOME_DELIVERY",
            "pincode": "560038",
            "distance_km": 3,
        },
    )
    assert deliv_res.status_code == 200, deliv_res.text
    d = deliv_res.json()
    assert Decimal(str(d["delivery_charge"])) == Decimal("50.00")
    assert d["delivery_zone_name"] == "Central & East Bengaluru"

    # Unserviceable pincode rejected cleanly
    bad_pin = client.post(
        "/api/v1/pricing/calculate",
        json={
            "items": [{"product_id": mutton["id"], "quantity_kg": 1}],
            "fulfillment_type": "HOME_DELIVERY",
            "pincode": "999999",
        },
    )
    assert bad_pin.status_code == 400
    assert bad_pin.json()["error"]["code"] == "PINCODE_NOT_SERVICEABLE"


def test_overbooking_prevention_and_stock_release_on_cancel(client):
    token = login_token(client, "customer@example.com", "Customer@123")
    headers = {"Authorization": f"Bearer {token}"}

    products = client.get("/api/v1/catalog/products").json()
    tenderloin = next(p for p in products if p["slug"] == "beef-tenderloin-medallions")
    initial_avail = Decimal(str(tenderloin["available_qty_kg"]))  # 8.000 kg
    slots = client.get("/api/v1/catalog/booking-slots").json()
    slot_id = slots[0]["id"]

    # First booking takes 6 kg -> succeeds
    r1 = client.post(
        "/api/v1/orders",
        headers=headers,
        json={
            "items": [{"product_id": tenderloin["id"], "quantity_kg": 6}],
            "fulfillment_type": "STORE_PICKUP",
            "slot_id": slot_id,
            "payment_method": "CASH_ON_PICKUP",
        },
    )
    assert r1.status_code == 201, r1.text
    order_id = r1.json()["id"]

    # Second booking tries 5 kg (only 2 kg left) -> blocked cleanly
    r2 = client.post(
        "/api/v1/orders",
        headers=headers,
        json={
            "items": [{"product_id": tenderloin["id"], "quantity_kg": 5}],
            "fulfillment_type": "STORE_PICKUP",
            "slot_id": slot_id,
            "payment_method": "CASH_ON_PICKUP",
        },
    )
    assert r2.status_code in (400, 409)

    # Cancel first order -> stock returns to initial_avail
    rc = client.post(
        f"/api/v1/orders/{order_id}/cancel",
        headers=headers,
        json={"reason": "Family plan changed"},
    )
    assert rc.status_code == 200, rc.text
    refreshed = client.get(f"/api/v1/catalog/products/{tenderloin['id']}").json()
    assert Decimal(str(refreshed["available_qty_kg"])) == initial_avail
