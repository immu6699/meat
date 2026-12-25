from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError
from app.models.catalog import Festival
from app.models.operations import BookingSlot, Inventory, InventoryReservation


def reserve_stock_atomic(
    db: Session,
    *,
    order_id: int,
    product_qty_map: dict[int, Decimal],
    hold_minutes: int = 30,
) -> list[InventoryReservation]:
    """Atomically reserve stock per product using conditional UPDATEs so concurrent
    festival checkouts can never oversell inventory on PostgreSQL or SQLite.
    """
    reservations: list[InventoryReservation] = []
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=hold_minutes)

    for product_id in sorted(product_qty_map.keys()):
        qty = product_qty_map[product_id]
        result = db.execute(
            update(Inventory)
            .where(
                Inventory.product_id == product_id,
                Inventory.available_qty_kg >= qty,
            )
            .values(
                available_qty_kg=Inventory.available_qty_kg - qty,
                reserved_qty_kg=Inventory.reserved_qty_kg + qty,
                version=Inventory.version + 1,
            )
        )
        if result.rowcount != 1:
            inv = db.scalars(select(Inventory).where(Inventory.product_id == product_id)).first()
            avail = inv.available_qty_kg if inv else Decimal("0.000")
            raise ConflictError(
                f"Insufficient stock for product ID {product_id}. Available: {avail} kg, requested: {qty} kg."
            )
        inv = db.scalars(select(Inventory).where(Inventory.product_id == product_id)).one()
        res = InventoryReservation(
            inventory_id=inv.id,
            order_id=order_id,
            qty_kg=qty,
            status="HELD",
            expires_at=expires_at,
        )
        db.add(res)
        reservations.append(res)

    return reservations


def confirm_order_reservations(db: Session, order_id: int) -> None:
    """Move HELD reservations into CONFIRMED stock once payment/booking is confirmed."""
    holds = db.scalars(
        select(InventoryReservation).where(
            InventoryReservation.order_id == order_id,
            InventoryReservation.status == "HELD",
        )
    ).all()
    for hold in holds:
        db.execute(
            update(Inventory)
            .where(Inventory.id == hold.inventory_id, Inventory.reserved_qty_kg >= hold.qty_kg)
            .values(
                reserved_qty_kg=Inventory.reserved_qty_kg - hold.qty_kg,
                confirmed_qty_kg=Inventory.confirmed_qty_kg + hold.qty_kg,
                version=Inventory.version + 1,
            )
        )
        hold.status = "CONFIRMED"


def release_order_reservations(db: Session, order_id: int) -> None:
    """Return HELD or CONFIRMED stock back to available_qty_kg on cancel/reject."""
    reservations = db.scalars(
        select(InventoryReservation).where(
            InventoryReservation.order_id == order_id,
            InventoryReservation.status.in_(["HELD", "CONFIRMED"]),
        )
    ).all()
    for res in reservations:
        if res.status == "HELD":
            db.execute(
                update(Inventory)
                .where(Inventory.id == res.inventory_id, Inventory.reserved_qty_kg >= res.qty_kg)
                .values(
                    reserved_qty_kg=Inventory.reserved_qty_kg - res.qty_kg,
                    available_qty_kg=Inventory.available_qty_kg + res.qty_kg,
                    version=Inventory.version + 1,
                )
            )
        elif res.status == "CONFIRMED":
            db.execute(
                update(Inventory)
                .where(Inventory.id == res.inventory_id, Inventory.confirmed_qty_kg >= res.qty_kg)
                .values(
                    confirmed_qty_kg=Inventory.confirmed_qty_kg - res.qty_kg,
                    available_qty_kg=Inventory.available_qty_kg + res.qty_kg,
                    version=Inventory.version + 1,
                )
            )
        res.status = "RELEASED"


def reserve_slot_atomic(db: Session, slot_id: int, weight_kg: Decimal) -> BookingSlot:
    result = db.execute(
        update(BookingSlot)
        .where(
            BookingSlot.id == slot_id,
            BookingSlot.is_active.is_(True),
            BookingSlot.booked_orders < BookingSlot.max_orders,
            BookingSlot.booked_prep_capacity_kg + weight_kg <= BookingSlot.max_prep_capacity_kg,
        )
        .values(
            booked_orders=BookingSlot.booked_orders + 1,
            booked_prep_capacity_kg=BookingSlot.booked_prep_capacity_kg + weight_kg,
        )
    )
    if result.rowcount != 1:
        raise ConflictError(
            "Selected time slot is full or lacks sufficient preparation capacity for your quantity."
        )
    return db.get(BookingSlot, slot_id)


def release_slot_capacity(db: Session, slot_id: int | None, weight_kg: Decimal) -> None:
    if not slot_id:
        return
    slot = db.get(BookingSlot, slot_id)
    if not slot:
        return
    slot.booked_orders = max(0, slot.booked_orders - 1)
    slot.booked_prep_capacity_kg = max(Decimal("0.000"), Decimal(str(slot.booked_prep_capacity_kg)) - weight_kg)


def reserve_festival_capacity_atomic(db: Session, festival_id: int | None) -> None:
    if not festival_id:
        return
    result = db.execute(
        update(Festival)
        .where(
            Festival.id == festival_id,
            Festival.is_active.is_(True),
            Festival.booked_orders < Festival.max_orders,
        )
        .values(booked_orders=Festival.booked_orders + 1)
    )
    if result.rowcount != 1:
        raise ConflictError("This festival booking campaign has reached maximum order capacity.")


def release_festival_capacity(db: Session, festival_id: int | None) -> None:
    if not festival_id:
        return
    fest = db.get(Festival, festival_id)
    if fest and fest.booked_orders > 0:
        fest.booked_orders -= 1
