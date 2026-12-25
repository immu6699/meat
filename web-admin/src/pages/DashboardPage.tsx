import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarHeart,
  ChefHat,
  ClipboardList,
  CreditCard,
  IndianRupee,
  PackageCheck,
  Truck,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { adminApi, formatINR } from '../lib/api';

export const DashboardPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi('/admin/dashboard')
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>;
  if (!data) return <div className="h-72 animate-pulse rounded-xl bg-stone-200" />;

  const k = data.kpis;
  const cards = [
    { label: 'Total Bookings', value: k.total_bookings, icon: ClipboardList, tone: 'text-stone-900' },
    { label: "Today's Orders", value: k.todays_orders, icon: PackageCheck, tone: 'text-blue-700' },
    { label: 'Festival Bookings', value: k.upcoming_festival_bookings, icon: CalendarHeart, tone: 'text-brand' },
    { label: 'Pending Payments', value: k.pending_payments, icon: CreditCard, tone: 'text-amber-700' },
    { label: 'Under Preparation', value: k.orders_under_preparation, icon: ChefHat, tone: 'text-purple-700' },
    { label: 'Ready for Pickup', value: k.ready_for_pickup, icon: PackageCheck, tone: 'text-teal-700' },
    { label: 'Delivery Orders', value: k.delivery_orders, icon: Truck, tone: 'text-sky-700' },
    { label: 'Total Net Sales', value: formatINR(k.total_sales), icon: IndianRupee, tone: 'text-emerald-700' },
  ];

  const chartData = Object.entries(data.status_breakdown || {}).map(([name, count]) => ({
    name: name.replace(/_/g, ' '),
    count,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Operations Overview</h1>
          <p className="text-xs text-stone-500">Live snapshot of bookings, preparation load, and inventory alerts.</p>
        </div>
        <Link to="/orders" className="admin-btn">Manage All Orders</Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="admin-card flex items-start justify-between p-5">
            <div>
              <p className="text-xs font-medium text-stone-500">{c.label}</p>
              <p className={`mt-2 text-2xl font-bold tabular-nums ${c.tone}`}>{c.value}</p>
            </div>
            <div className="rounded-lg bg-stone-100 p-2.5 text-stone-600">
              <c.icon className="h-5 w-5" />
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="admin-card p-5 lg:col-span-7">
          <h2 className="text-sm font-bold text-stone-900">Orders by Lifecycle Status</h2>
          <div className="mt-4 h-64">
            {chartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-stone-400">
                No orders placed yet. New bookings will appear here.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#7F1D2D" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="admin-card p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-stone-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" /> Low-Stock Alerts
            </h2>
            <Link to="/inventory" className="text-xs font-semibold text-brand hover:underline">Update Stock</Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {data.low_stock_alerts.length === 0 ? (
              <p className="rounded-lg bg-emerald-50 p-4 text-xs text-emerald-700">All meat inventory is above alert thresholds.</p>
            ) : (
              data.low_stock_alerts.map((al: any) => (
                <div key={al.product_id} className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-stone-900">{al.product_name}</p>
                    <p className="text-stone-500">Alert at {al.low_stock_threshold_kg} kg</p>
                  </div>
                  <span className="font-bold text-amber-800 tabular-nums">{al.available_qty_kg} kg left</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="admin-card overflow-hidden">
        <div className="border-b border-stone-200 px-5 py-4">
          <h2 className="text-sm font-bold text-stone-900">Recent Bookings</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-5 py-3">Order #</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Fulfillment</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Payment</th>
                <th className="px-5 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.recent_orders.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-stone-400">No bookings yet.</td></tr>
              ) : (
                data.recent_orders.map((o: any) => (
                  <tr key={o.id} className="hover:bg-stone-50">
                    <td className="px-5 py-3 font-semibold text-stone-900">{o.order_number}</td>
                    <td className="px-5 py-3">{o.customer_name || `User #${o.user_id}`}</td>
                    <td className="px-5 py-3">{o.fulfillment_type.replace('_', ' ')}</td>
                    <td className="px-5 py-3"><span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold">{o.status.replace(/_/g, ' ')}</span></td>
                    <td className="px-5 py-3">{o.payment_status}</td>
                    <td className="px-5 py-3 text-right font-bold tabular-nums">{formatINR(o.grand_total)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
