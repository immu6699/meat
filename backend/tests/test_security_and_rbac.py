from conftest import login_token


def test_otp_login_and_rbac_isolation(client):
    # OTP flow
    req = client.post("/api/v1/auth/otp/request", json={"phone": "+919900112233"})
    assert req.status_code == 200, req.text
    debug_otp = req.json()["debug_otp"]
    assert debug_otp and len(debug_otp) == 6

    ver = client.post(
        "/api/v1/auth/otp/verify",
        json={"phone": "+919900112233", "code": debug_otp, "full_name": "Test Buyer"},
    )
    assert ver.status_code == 200, ver.text
    customer2_token = ver.json()["access_token"]

    # Customer 2 cannot access admin endpoints
    adm_resp = client.get(
        "/api/v1/admin/dashboard",
        headers={"Authorization": f"Bearer {customer2_token}"},
    )
    assert adm_resp.status_code == 403

    # Customer 1 places an order
    c1_token = login_token(client, "customer@example.com", "Customer@123")
    products = client.get("/api/v1/catalog/products").json()
    slots = client.get("/api/v1/catalog/booking-slots").json()
    chicken = next(p for p in products if p["category_slug"] == "chicken")
    order = client.post(
        "/api/v1/orders",
        headers={"Authorization": f"Bearer {c1_token}"},
        json={
            "items": [{"product_id": chicken["id"], "quantity_kg": 1}],
            "fulfillment_type": "STORE_PICKUP",
            "slot_id": slots[0]["id"],
            "payment_method": "CASH_ON_PICKUP",
        },
    )
    assert order.status_code == 201
    order_id = order.json()["id"]

    # Customer 2 cannot view or cancel Customer 1's order
    peek = client.get(
        f"/api/v1/orders/{order_id}",
        headers={"Authorization": f"Bearer {customer2_token}"},
    )
    assert peek.status_code == 403

    # Admin CAN access dashboard and order
    admin_token = login_token(client, "admin@primecutreserve.com", "Admin@12345")
    dash = client.get(
        "/api/v1/admin/dashboard",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert dash.status_code == 200
    assert dash.json()["kpis"]["total_bookings"] >= 1
