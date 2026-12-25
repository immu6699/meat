import React, { useEffect, useState } from 'react';
import { AlertTriangle, PlusCircle } from 'lucide-react';
import { adminApi } from '../lib/api';

export const InventoryPage: React.FC = () => {
  const [rows, setRows] = useState<any[]>([]);
  const load = () => adminApi<any[]>('/admin/inventory').then(setRows);
  useEffect(() => { load(); }, []);

  const adjust = async (productId: number, current: number) => {
    const val = window.prompt(`New available stock (kg) [current: ${current} kg]:`, String(current + 20));
    if (val === null) return;
    const num = Number(val);
    if (Number.isNaN(num) || num < 0) return;
    await adminApi(`/admin/inventory/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify({ available_qty_kg: num, reason: 'Manual admin stock update' }),
    });
    load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Inventory Control</h1>
        <p className="text-xs text-stone-500">Track available, held (reserved), and confirmed kg with atomic overbooking protection.</p>
      </div>

      <div className="admin-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3 text-right">Available (kg)</th>
              <th className="px-4 py-3 text-right">Reserved (Held)</th>
              <th className="px-4 py-3 text-right">Confirmed Orders</th>
              <th className="px-4 py-3 text-right">Low-Stock Alert</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map((r) => (
              <tr key={r.id} className={r.is_low_stock ? 'bg-amber-50/50' : ''}>
                <td className="px-4 py-3 font-semibold text-stone-900">
                  <div className="flex items-center gap-2">
                    {r.is_low_stock && <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />}
                    <span>{r.product_name}</span>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono text-[11px] text-stone-500">{r.sku}</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums">{r.available_qty_kg}</td>
                <td className="px-4 py-3 text-right text-amber-700 tabular-nums">{r.reserved_qty_kg}</td>
                <td className="px-4 py-3 text-right text-blue-700 tabular-nums">{r.confirmed_qty_kg}</td>
                <td className="px-4 py-3 text-right text-stone-500 tabular-nums">≤ {r.low_stock_threshold_kg} kg</td>
                <td className="px-4 py-3 text-right">
                  <button type="button" onClick={() => adjust(r.product_id, r.available_qty_kg)} className="admin-btn-secondary py-1.5">
                    <PlusCircle className="h-3.5 w-3.5" /> Adjust
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
