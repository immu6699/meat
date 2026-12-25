import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, PackageCheck, RefreshCw, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, formatINR, formatWeight } from '../lib/api';
import type { OrderRecord } from '../types/api';

const STATUS_BADGE: Record<string, string> = {
  BOOKING_CREATED: 'bg-slate-100 text-slate-700',
  BOOKING_CONFIRMED: 'bg-blue-50 text-blue-700',
  PAYMENT_PENDING: 'bg-amber-50 text-amber-800',
  PAYMENT_CONFIRMED: 'bg-emerald-50 text-emerald-700',
  PREPARATION_PENDING: 'bg-indigo-50 text-indigo-700',
  PREPARING: 'bg-purple-50 text-purple-700',
  READY_FOR_PICKUP: 'bg-teal-50 text-teal-700',
  READY_FOR_DISPATCH: 'bg-teal-50 text-teal-700',
  OUT_FOR_DELIVERY: 'bg-sky-50 text-sky-700',
  DELIVERED: 'bg-emerald-100 text-emerald-800',
  PICKED_UP: 'bg-emerald-100 text-emerald-800',
  COMPLETED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-red-50 text-red-700',
  REJECTED: 'bg-red-50 text-red-700',
  PAYMENT_FAILED: 'bg-red-50 text-red-700',
  REFUNDED: 'bg-amber-100 text-amber-900',
};

export const OrdersPage: React.FC = () => {
  const { user, openAuthModal } = useAuth();
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<OrderRecord | null>(null);
  const [error, setError] = useState('');

  const loadOrders = () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    apiRequest<OrderRecord[]>('/orders')
      .then((list) => {
        setOrders(list);
        if (highlightId) {
          const match = list.find((o) => String(o.id) === highlightId);
          if (match) setSelected(match);
        } else if (!selected && list[0]) {
          setSelected(list[0]);
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOrders();
  }, [user]);

  const handleCancel = async (orderId: number) => {
    const reason = window.prompt('Please provide a reason for cancelling this pre-booking:');
    if (!reason || reason.trim().length < 3) return;
    setError('');
    try {
      const updated = await apiRequest<OrderRecord>(`/orders/${orderId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      setSelected(updated);
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <div className="card-surface p-12">
          <PackageCheck className="mx-auto h-10 w-10 text-burgundy" />
          <h1 className="mt-4 font-display text-3xl font-semibold">Track Your Bookings</h1>
          <p className="mt-2 text-sm text-espresso/65">
            Sign in with your mobile OTP or email to view live butcher preparation & delivery status.
          </p>
          <button type="button" onClick={openAuthModal} className="btn-primary mt-6">
            Sign In to View Orders
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-espresso sm:text-4xl">My Pre-Bookings</h1>
          <p className="mt-1 text-sm text-espresso/65">Real-time status history from booking confirmation to feast table.</p>
        </div>
        <button type="button" onClick={loadOrders} className="btn-secondary">
          <RefreshCw className="h-4 w-4" /> Refresh Status
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-8 h-64 animate-pulse rounded-2xl bg-parchment" />
      ) : orders.length === 0 ? (
        <div className="card-surface mt-8 p-12 text-center">
          <p className="font-display text-xl text-espresso">No orders yet</p>
          <p className="mt-1 text-sm text-espresso/60">Your confirmed festival bookings will appear here.</p>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          {/* Orders List */}
          <div className="space-y-3 lg:col-span-5">
            {orders.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setSelected(o)}
                className={`w-full rounded-2xl border p-4 text-left transition ${
                  selected?.id === o.id
                    ? 'border-burgundy bg-white shadow-md ring-1 ring-burgundy'
                    : 'border-stone-border bg-white hover:border-brass'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-espresso">{o.order_number}</p>
                    <p className="text-xs text-espresso/60">{o.festival_name || 'Everyday Booking'}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${STATUS_BADGE[o.status] || 'bg-parchment text-espresso'}`}>
                    {o.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-espresso/65">
                  <span>{o.slot_date} • {o.slot_label}</span>
                  <span className="text-sm font-bold text-espresso tabular-nums">{formatINR(o.grand_total)}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Detail Panel */}
          {selected && (
            <div className="card-surface p-6 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-border pb-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-espresso">{selected.order_number}</h2>
                  <p className="text-xs text-espresso/60">
                    {selected.fulfillment_type === 'STORE_PICKUP'
                      ? `Store Pickup — ${selected.pickup_location_name}`
                      : `Home Delivery — ${selected.delivery_zone_name}`}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${STATUS_BADGE[selected.status] || 'bg-parchment'}`}>
                  {selected.status.replace(/_/g, ' ')}
                </span>
              </div>

              {/* Items */}
              <div className="mt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-espresso/50">Order Items</h3>
                <div className="mt-2 divide-y divide-stone-border/60">
                  {selected.items.map((it) => (
                    <div key={it.id} className="flex items-start justify-between py-3 text-sm">
                      <div>
                        <p className="font-semibold text-espresso">
                          {it.product_name} <span className="text-espresso/55">({formatWeight(it.quantity_kg)})</span>
                        </p>
                        <p className="text-xs text-burgundy">
                          {it.preparation_detail?.preparation_name || 'Standard Cut'}
                          {Number(it.preparation_charge) > 0 && ` (+${formatINR(it.preparation_charge)})`}
                        </p>
                        {it.preparation_detail?.custom_instructions && (
                          <p className="text-[11px] italic text-espresso/60">"{it.preparation_detail.custom_instructions}"</p>
                        )}
                      </div>
                      <span className="font-semibold tabular-nums">{formatINR(it.line_total)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Transparent Billing */}
              <div className="mt-4 rounded-xl bg-parchment/60 p-4 text-xs space-y-1.5">
                <div className="flex justify-between"><span>Meat Subtotal</span><span className="font-semibold tabular-nums">{formatINR(selected.meat_subtotal)}</span></div>
                <div className="flex justify-between"><span>Preparation Charges</span><span className="font-semibold tabular-nums">{formatINR(selected.preparation_total)}</span></div>
                <div className="flex justify-between"><span>Service / Packaging</span><span className="font-semibold tabular-nums">{formatINR(selected.service_charge)}</span></div>
                <div className="flex justify-between"><span>Delivery Charge</span><span className="font-semibold tabular-nums">{formatINR(selected.delivery_charge)}</span></div>
                {Number(selected.discount_amount) > 0 && (
                  <div className="flex justify-between text-sage"><span>Promo Discount</span><span className="font-semibold tabular-nums">−{formatINR(selected.discount_amount)}</span></div>
                )}
                <div className="flex justify-between"><span>Taxes</span><span className="font-semibold tabular-nums">{formatINR(selected.tax_amount)}</span></div>
                <div className="flex justify-between border-t border-stone-border pt-2 text-sm font-bold text-espresso">
                  <span>Grand Total</span><span className="tabular-nums">{formatINR(selected.grand_total)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-espresso/65">
                  <span>Payment: {selected.payment_method.replace(/_/g, ' ')} ({selected.payment_status})</span>
                  <span>Paid: {formatINR(selected.amount_paid)}</span>
                </div>
              </div>

              {/* Status Timeline */}
              <div className="mt-6">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-espresso/50">Order Timeline</h3>
                <ol className="mt-3 space-y-3 border-l-2 border-stone-border pl-4">
                  {selected.status_history.map((h) => (
                    <li key={h.id} className="relative">
                      <span className="absolute -left-[22px] top-1 flex h-3 w-3 items-center justify-center rounded-full bg-burgundy">
                        <CheckCircle2 className="h-2 w-2 text-white" />
                      </span>
                      <p className="text-xs font-bold text-espresso">{h.to_status.replace(/_/g, ' ')}</p>
                      {h.note && <p className="text-xs text-espresso/65">{h.note}</p>}
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] text-espresso/45">
                        <Clock className="h-3 w-3" /> {new Date(h.created_at).toLocaleString('en-IN')}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>

              {['BOOKING_CREATED', 'BOOKING_CONFIRMED', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'PREPARATION_PENDING'].includes(selected.status) && (
                <div className="mt-6 flex justify-end border-t border-stone-border pt-4">
                  <button
                    type="button"
                    onClick={() => handleCancel(selected.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <XCircle className="h-4 w-4" /> Cancel Booking
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
