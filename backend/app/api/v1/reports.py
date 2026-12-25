import csv
import io

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.security import require_admin
from app.db.session import get_db
from app.models.catalog import Festival
from app.models.operations import Inventory
from app.models.order import Order, OrderItem, Refund
from app.models.user import User

router = APIRouter(prefix="/reports", tags=["Reports & Analytics"])


@router.get("/summary")
def reports_summary(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    valid_orders = db.scalars(
        select(Order).where(Order.status.not_in(["CANCELLED", "REJECTED", "REFUNDED"]))
    ).all()

    daily_map: dict[str, dict] = {}
    for o in valid_orders:
        day = o.created_at.date().isoformat()
        entry = daily_map.setdefault(
            day,
            {
                "date": day,
                "orders": 0,
                "meat_sales": 0.0,
                "preparation_charges": 0.0,
                "delivery_charges": 0.0,
                "tax_collected": 0.0,
                "grand_total": 0.0,
            },
        )
        entry["orders"] += 1
        entry["meat_sales"] += float(o.meat_subtotal)
        entry["preparation_charges"] += float(o.preparation_total)
        entry["delivery_charges"] += float(o.delivery_charge)
        entry["tax_collected"] += float(o.tax_amount)
        entry["grand_total"] += float(o.grand_total)

    daily_sales = sorted(daily_map.values(), key=lambda x: x["date"])

    festivals = {f.id: f.name for f in db.scalars(select(Festival)).all()}
    fest_map: dict[str, dict] = {}
    for o in valid_orders:
        fname = festivals.get(o.festival_id, "Everyday Orders") if o.festival_id else "Everyday Orders"
        entry = fest_map.setdefault(fname, {"festival": fname, "orders": 0, "revenue": 0.0, "weight_kg": 0.0})
        entry["orders"] += 1
        entry["revenue"] += float(o.grand_total)
        entry["weight_kg"] += float(o.total_weight_kg)

    product_rows = db.execute(
        select(
            OrderItem.product_name,
            OrderItem.category_name,
            func.sum(OrderItem.quantity_kg),
            func.sum(OrderItem.meat_amount),
            func.sum(OrderItem.preparation_charge),
        )
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.status.not_in(["CANCELLED", "REJECTED", "REFUNDED"]))
        .group_by(OrderItem.product_name, OrderItem.category_name)
    ).all()
    product_sales = [
        {
            "product_name": r[0],
            "category_name": r[1],
            "total_qty_kg": float(r[2] or 0),
            "meat_revenue": float(r[3] or 0),
            "prep_revenue": float(r[4] or 0),
        }
        for r in product_rows
    ]

    cancelled_count = db.scalar(
        select(func.count(Order.id)).where(Order.status.in_(["CANCELLED", "REJECTED"]))
    ) or 0
    refund_total = db.scalar(select(func.coalesce(func.sum(Refund.amount), 0))) or 0

    charges_totals = {
        "meat_subtotal": round(sum(float(o.meat_subtotal) for o in valid_orders), 2),
        "preparation_charges": round(sum(float(o.preparation_total) for o in valid_orders), 2),
        "service_charges": round(sum(float(o.service_charge) for o in valid_orders), 2),
        "delivery_charges": round(sum(float(o.delivery_charge) for o in valid_orders), 2),
        "discounts": round(sum(float(o.discount_amount) for o in valid_orders), 2),
        "taxes": round(sum(float(o.tax_amount) for o in valid_orders), 2),
        "net_sales": round(sum(float(o.grand_total) for o in valid_orders), 2),
        "cancelled_orders": cancelled_count,
        "refunds_total": float(refund_total),
    }

    inventories = db.scalars(select(Inventory).options(joinedload(Inventory.product))).all()
    inventory_report = [
        {
            "product_name": i.product.name if i.product else "",
            "available_qty_kg": float(i.available_qty_kg),
            "reserved_qty_kg": float(i.reserved_qty_kg),
            "confirmed_qty_kg": float(i.confirmed_qty_kg),
            "low_stock": float(i.available_qty_kg) <= float(i.low_stock_threshold_kg),
        }
        for i in inventories
    ]

    return {
        "charges_totals": charges_totals,
        "daily_sales": daily_sales,
        "festival_sales": list(fest_map.values()),
        "product_sales": sorted(product_sales, key=lambda x: x["meat_revenue"], reverse=True),
        "inventory_report": inventory_report,
    }


@router.get("/export/orders.csv")
def export_orders_csv(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    orders = db.scalars(select(Order).order_by(Order.created_at.desc())).all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Order Number",
            "Date",
            "Status",
            "Fulfillment",
            "Payment Method",
            "Payment Status",
            "Weight (kg)",
            "Meat Subtotal",
            "Prep Charges",
            "Service Charge",
            "Delivery Charge",
            "Discount",
            "Tax",
            "Grand Total",
            "Amount Paid",
        ]
    )
    for o in orders:
        writer.writerow(
            [
                o.order_number,
                o.created_at.isoformat(),
                o.status,
                o.fulfillment_type,
                o.payment_method,
                o.payment_status,
                str(o.total_weight_kg),
                str(o.meat_subtotal),
                str(o.preparation_total),
                str(o.service_charge),
                str(o.delivery_charge),
                str(o.discount_amount),
                str(o.tax_amount),
                str(o.grand_total),
                str(o.amount_paid),
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=primecut-orders-report.csv"},
    )
