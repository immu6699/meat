import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { adminApi, formatINR, getAdminToken } from '../lib/api';

export const ReportsPage: React.FC = () => {
  const [report, setReport] = useState<any>(null);

  useEffect(() => {
    adminApi('/reports/summary').then(setReport);
  }, []);

  const exportCsv = async () => {
    const token = getAdminToken();
    const res = await fetch('/api/v1/reports/export/orders.csv', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'primecut-orders-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!report) return <div className="h-64 animate-pulse rounded-xl bg-stone-200" />;
  const ct = report.charges_totals;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Reports & Financial Breakdown</h1>
          <p className="text-xs text-stone-500">Itemized revenue across meat sales, preparation fees, delivery, taxes, and refunds.</p>
        </div>
        <button type="button" onClick={exportCsv} className="admin-btn">
          <Download className="h-4 w-4" /> Export Orders CSV
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Net Sales', formatINR(ct.net_sales)],
          ['Meat Revenue', formatINR(ct.meat_subtotal)],
          ['Preparation Charges', formatINR(ct.preparation_charges)],
          ['Delivery Charges', formatINR(ct.delivery_charges)],
          ['Service Charges', formatINR(ct.service_charges)],
          ['Taxes Collected', formatINR(ct.taxes)],
          ['Cancelled Orders', ct.cancelled_orders],
          ['Refunds Total', formatINR(ct.refunds_total)],
        ].map(([label, val]) => (
          <div key={String(label)} className="admin-card p-4">
            <p className="text-xs text-stone-500">{label}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-stone-900">{val}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="admin-card p-5">
          <h2 className="text-sm font-bold text-stone-900">Festival-wise Sales</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.festival_sales}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="festival" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#7F1D2D" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="admin-card p-5 overflow-x-auto">
          <h2 className="text-sm font-bold text-stone-900">Product-wise Performance</h2>
          <table className="mt-3 w-full text-left text-xs">
            <thead className="text-[11px] uppercase text-stone-400">
              <tr><th className="py-2">Product</th><th className="py-2 text-right">Qty (kg)</th><th className="py-2 text-right">Meat</th><th className="py-2 text-right">Prep</th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {report.product_sales.map((p: any) => (
                <tr key={p.product_name}>
                  <td className="py-2 font-medium">{p.product_name}</td>
                  <td className="py-2 text-right tabular-nums">{p.total_qty_kg}</td>
                  <td className="py-2 text-right tabular-nums">{formatINR(p.meat_revenue)}</td>
                  <td className="py-2 text-right tabular-nums">{formatINR(p.prep_revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
