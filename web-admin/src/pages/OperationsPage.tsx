import React, { useEffect, useState } from 'react';
import { adminApi, formatINR } from '../lib/api';

export const PreparationPage: React.FC = () => {
  const [queue, setQueue] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);

  const load = () => {
    adminApi<any[]>('/admin/preparation-queue').then(setQueue);
    adminApi<any[]>('/admin/staff').then((s) => setStaff(s.filter((u) => ['STAFF_PREP', 'ADMIN', 'SUPER_ADMIN'].includes(u.role))));
  };
  useEffect(() => { load(); }, []);

  const updateItem = async (id: number, prep_status: string, assigned_staff_id?: number) => {
    await adminApi(`/admin/preparation-queue/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ prep_status, assigned_staff_id }),
    });
    load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Butcher Preparation Queue</h1>
        <p className="text-xs text-stone-500">Assign cutting jobs to master butchers and automatically promote orders to Ready status.</p>
      </div>
      <div className="admin-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Item & Qty</th>
              <th className="px-4 py-3">Cut / Instructions</th>
              <th className="px-4 py-3">Assign Butcher</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {queue.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-stone-400">No active preparation tasks.</td></tr>
            ) : (
              queue.map((q) => (
                <tr key={q.id}>
                  <td className="px-4 py-3 font-semibold">{q.order_number}</td>
                  <td className="px-4 py-3">{q.product_name} ({q.quantity_kg} kg)</td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-brand">{q.preparation_name}</span>
                    {q.custom_instructions && <p className="text-[11px] italic text-stone-500">{q.custom_instructions}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={q.assigned_staff_id || ''}
                      onChange={(e) => updateItem(q.id, 'ASSIGNED', Number(e.target.value))}
                      className="admin-input w-40 py-1"
                    >
                      <option value="">Unassigned</option>
                      {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={q.prep_status}
                      onChange={(e) => updateItem(q.id, e.target.value, q.assigned_staff_id || undefined)}
                      className="admin-input w-36 py-1"
                    >
                      <option value="PENDING">PENDING</option>
                      <option value="ASSIGNED">ASSIGNED</option>
                      <option value="IN_PROGRESS">IN PROGRESS</option>
                      <option value="COMPLETED">COMPLETED</option>
                    </select>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const DeliveriesPage: React.FC = () => {
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [zones, setZones] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);

  const load = () => {
    adminApi<any[]>('/admin/deliveries').then(setDeliveries);
    adminApi<any[]>('/admin/delivery-zones').then(setZones);
    adminApi<any[]>('/admin/staff').then((s) => setStaff(s.filter((u) => ['STAFF_DELIVERY', 'ADMIN', 'SUPER_ADMIN'].includes(u.role))));
  };
  useEffect(() => { load(); }, []);

  const updateDelivery = async (orderId: number, status: string, delivery_staff_id?: number) => {
    let recipient_signature_name: string | undefined;
    if (status === 'DELIVERED') {
      recipient_signature_name = window.prompt('Proof of delivery — recipient name:', 'Received at doorstep') || undefined;
    }
    await adminApi(`/admin/deliveries/${orderId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, delivery_staff_id, recipient_signature_name }),
    });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Deliveries & Zones</h1>
        <p className="text-xs text-stone-500">Dispatch chilled riders, capture proof of delivery, and inspect configured service zones.</p>
      </div>

      <div className="admin-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Address</th>
              <th className="px-4 py-3">Fee</th>
              <th className="px-4 py-3">Rider</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {deliveries.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-stone-400">No delivery assignments yet.</td></tr>
            ) : (
              deliveries.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3 font-semibold">{d.order_number}</td>
                  <td className="px-4 py-3 text-stone-600">
                    {d.address_snapshot ? `${d.address_snapshot.line1}, ${d.address_snapshot.pincode}` : 'Zone Pincode'}
                  </td>
                  <td className="px-4 py-3 tabular-nums font-semibold">{formatINR(d.delivery_charge)}</td>
                  <td className="px-4 py-3">
                    <select
                      value={d.delivery_staff_id || ''}
                      onChange={(e) => updateDelivery(d.order_id, 'ASSIGNED', Number(e.target.value))}
                      className="admin-input w-40 py-1"
                    >
                      <option value="">Unassigned</option>
                      {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={d.status}
                      onChange={(e) => updateDelivery(d.order_id, e.target.value, d.delivery_staff_id || undefined)}
                      className="admin-input w-40 py-1"
                    >
                      <option value="UNASSIGNED">UNASSIGNED</option>
                      <option value="ASSIGNED">ASSIGNED</option>
                      <option value="OUT_FOR_DELIVERY">OUT FOR DELIVERY</option>
                      <option value="DELIVERED">DELIVERED</option>
                      <option value="FAILED">FAILED</option>
                    </select>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {zones.map((z) => (
          <div key={z.id} className="admin-card p-4 text-xs space-y-1.5">
            <p className="font-bold text-stone-900">{z.name}</p>
            <p className="text-stone-500">{z.city}, {z.state} • Base {formatINR(z.base_fee)}</p>
            <p className="text-emerald-700 font-medium">Free above {formatINR(z.free_delivery_above)}</p>
            <p className="text-[11px] text-stone-400">Pincodes: {(z.pincodes || []).join(', ')}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
