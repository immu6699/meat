import React, { useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { adminApi, formatINR } from '../lib/api';

const STATUSES = [
  'BOOKING_CONFIRMED',
  'PAYMENT_CONFIRMED',
  'PREPARATION_PENDING',
  'PREPARING',
  'READY_FOR_PICKUP',
  'READY_FOR_DISPATCH',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'PICKED_UP',
  'COMPLETED',
  'CANCELLED',
  'REJECTED',
];

export const OrdersPage: React.FC = () => {
  const [orders, setOrders] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [nextStatus, setNextStatus] = useState('PREPARING');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => {
    const q = new URLSearchParams();
    if (statusFilter) q.set('status', statusFilter);
    if (search.trim()) q.set('search', search.trim());
    adminApi<any[]>(`/admin/orders?${q.toString()}`).then(setOrders);
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const handleTransition = async () => {
    if (!selected) return;
    setMsg('');
    try {
      const updated = await adminApi<any>(`/admin/orders/${selected.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: nextStatus, note: note || `Updated to ${nextStatus}` }),
      });
      setSelected(updated);
      setNote('');
      setMsg(`Updated ${updated.order_number} to ${updated.status}`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleRefund = async () => {
    if (!selected) return;
    const amt = window.prompt(`Refund amount (max ${selected.amount_paid}):`, String(selected.amount_paid));
    const reason = window.prompt('Refund reason:', 'Customer request');
    if (!amt || !reason) return;
    try {
      await adminApi(`/admin/orders/${selected.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(amt), reason }),
      });
      setMsg('Refund processed successfully.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-stone-900">Order Management</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Search PCR-..."
              className="admin-input pl-8 w-44"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="admin-input w-44">
            <option value="">All Statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
          </select>
          <button type="button" onClick={load} className="admin-btn-secondary">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {msg && <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-2 text-xs text-amber-900">{msg}</div>}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="admin-card overflow-x-auto lg:col-span-7">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Festival</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {orders.map((o) => (
                <tr
                  key={o.id}
                  onClick={() => setSelected(o)}
                  className={`cursor-pointer hover:bg-stone-50 ${selected?.id === o.id ? 'bg-brand-soft/40' : ''}`}
                >
                  <td className="px-4 py-3 font-semibold">{o.order_number}</td>
                  <td className="px-4 py-3">{o.customer_name || `#${o.user_id}`}</td>
                  <td className="px-4 py-3 text-stone-500">{o.festival_name || 'Everyday'}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold">{o.status.replace(/_/g, ' ')}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">{formatINR(o.grand_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="admin-card p-5 lg:col-span-5">
          {!selected ? (
            <p className="py-12 text-center text-xs text-stone-400">Select an order to inspect items, price breakdown, and transition status.</p>
          ) : (
            <div className="space-y-4">
              <div className="border-b border-stone-200 pb-3">
                <p className="text-base font-bold text-stone-900">{selected.order_number}</p>
                <p className="text-xs text-stone-500">
                  {selected.fulfillment_type.replace('_', ' ')} • {selected.slot_date} {selected.slot_label}
                </p>
              </div>

              <div className="space-y-1.5 text-xs">
                {selected.items.map((it: any) => (
                  <div key={it.id} className="flex justify-between rounded-lg bg-stone-50 p-2.5">
                    <div>
                      <p className="font-semibold">{it.product_name} ({it.quantity_kg} kg)</p>
                      <p className="text-brand">{it.preparation_detail?.preparation_name}</p>
                      {it.preparation_detail?.custom_instructions && (
                        <p className="italic text-stone-500">"{it.preparation_detail.custom_instructions}"</p>
                      )}
                    </div>
                    <span className="font-bold tabular-nums">{formatINR(it.line_total)}</span>
                  </div>
                ))}
              </div>

              <div className="rounded-lg bg-stone-50 p-3 text-xs space-y-1">
                <div className="flex justify-between"><span>Meat Subtotal</span><span className="tabular-nums">{formatINR(selected.meat_subtotal)}</span></div>
                <div className="flex justify-between"><span>Prep Charges</span><span className="tabular-nums">{formatINR(selected.preparation_total)}</span></div>
                <div className="flex justify-between"><span>Service / Delivery</span><span className="tabular-nums">{formatINR(Number(selected.service_charge) + Number(selected.delivery_charge))}</span></div>
                <div className="flex justify-between"><span>Tax</span><span className="tabular-nums">{formatINR(selected.tax_amount)}</span></div>
                <div className="flex justify-between border-t border-stone-200 pt-1 font-bold"><span>Total / Paid</span><span className="tabular-nums">{formatINR(selected.grand_total)} / {formatINR(selected.amount_paid)}</span></div>
              </div>

              <div className="space-y-2 border-t border-stone-200 pt-3">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500">Transition Status</label>
                <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} className="admin-input">
                  {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                </select>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional status note for customer & audit trail"
                  className="admin-input"
                />
                <div className="flex gap-2">
                  <button type="button" onClick={handleTransition} className="admin-btn flex-1">Update Status</button>
                  {Number(selected.amount_paid) > 0 && (
                    <button type="button" onClick={handleRefund} className="admin-btn-secondary text-red-700">Refund</button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
