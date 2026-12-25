from decimal import Decimal

from conftest import login_token


def test_payment_signature_verification_idempotency_and_refund(client):
    cust_token = login_token(client, "customer@example.com", "Customer@123")
    admin_token = login_token(client, "admin@primecutreserve.com", "Admin@12345")
    cust_headers = {"Authorization": f"Bearer {cust_token}"}
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    products = client.get("/api/v1/catalog/products").json()
    slots = client.get("/api/v1/catalog/booking-slots").json()
    chicken = next(p for p in products if p["slug"] == "free-range-country-chicken")

    order_resp = client.post(
        "/api/v1/orders",
        headers=cust_headers,
        json={
            "items": [{"product_id": chicken["id"], "quantity_kg": 2}],
            "fulfillment_type": "STORE_PICKUP",
            "slot_id": slots[0]["id"],
            "payment_method": "ONLINE",
        },
    )
    assert order_resp.status_code == 201, order_resp.text
    order = order_resp.json()
    order_id = order["id"]
    grand_total = Decimal(str(order["grand_total"]))

    intent_resp = client.post(
        "/api/v1/payments/create-intent",
        headers=cust_headers,
        json={"order_id": order_id, "payment_kind": "FULL"},
    )
    assert intent_resp.status_code == 201, intent_resp.text
    intent = intent_resp.json()
    prov_order_id = intent["provider_order_id"]

    # Forged signature MUST be rejected
    bad_verify = client.post(
        "/api/v1/payments/verify",
        headers=cust_headers,
        json={
            "provider_order_id": prov_order_id,
            "provider_payment_id": "pay_fake_001",
            "signature": "invalid-signature-hex",
        },
    )
    assert bad_verify.status_code == 400
    assert bad_verify.json()["error"]["code"] == "INVALID_SIGNATURE"

    # Re-create fresh intent and verify with valid HMAC signature
    intent2 = client.post(
        "/api/v1/payments/create-intent",
        headers=cust_headers,
        json={"order_id": order_id, "payment_kind": "FULL"},
    ).json()
    sig = client.post(
        "/api/v1/payments/sandbox/simulate-signature",
        headers=cust_headers,
        json={"provider_order_id": intent2["provider_order_id"], "provider_payment_id": "pay_real_123"},
    ).json()["signature"]

    v1 = client.post(
        "/api/v1/payments/verify",
        headers=cust_headers,
        json={
            "provider_order_id": intent2["provider_order_id"],
            "provider_payment_id": "pay_real_123",
            "signature": sig,
        },
    )
    assert v1.status_code == 200, v1.text
    assert v1.json()["status"] == "CAPTURED"

    # Duplicate verification is idempotent — does NOT double charge
    v2 = client.post(
        "/api/v1/payments/verify",
        headers=cust_headers,
        json={
            "provider_order_id": intent2["provider_order_id"],
            "provider_payment_id": "pay_real_123",
            "signature": sig,
        },
    )
    assert v2.status_code == 200
    updated_order = client.get(f"/api/v1/orders/{order_id}", headers=cust_headers).json()
    assert Decimal(str(updated_order["amount_paid"])) == grand_total
    assert updated_order["payment_status"] == "PAID"

    # Admin transitions preparation -> ready for pickup -> picked up -> completed
    for st in ("PREPARING", "READY_FOR_PICKUP", "PICKED_UP", "COMPLETED"):
        tr = client.post(
            f"/api/v1/admin/orders/{order_id}/status",
            headers=admin_headers,
            json={"status": st, "note": f"Moved to {st}"},
        )
        assert tr.status_code == 200, tr.text

    # Admin issues full refund
    ref = client.post(
        f"/api/v1/admin/orders/{order_id}/refund",
        headers=admin_headers,
        json={"amount": float(grand_total), "reason": "Quality goodwill refund"},
    )
    assert ref.status_code == 200, ref.text
    final_order = client.get(f"/api/v1/orders/{order_id}", headers=admin_headers).json()
    assert final_order["status"] == "REFUNDED"
    assert final_order["payment_status"] == "REFUNDED"
