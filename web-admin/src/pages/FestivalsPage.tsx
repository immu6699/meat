import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { adminApi, resolveMediaUrl } from '../lib/api';

export const FestivalsPage: React.FC = () => {
  const [festivals, setFestivals] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    occasion_type: 'FESTIVAL',
    description: '',
    event_date: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10),
    booking_start_date: new Date().toISOString().slice(0, 10),
    booking_end_date: new Date(Date.now() + 18 * 86400000).toISOString().slice(0, 10),
    cutoff_datetime: new Date(Date.now() + 18 * 86400000).toISOString().slice(0, 16),
    max_orders: 400,
    deposit_required_pct: 25,
    is_featured: true,
    is_active: true,
  });

  const load = () => adminApi<any[]>('/admin/festivals').then(setFestivals);
  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminApi('/admin/festivals', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        cutoff_datetime: new Date(form.cutoff_datetime).toISOString(),
        slug: form.slug || form.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      }),
    });
    setShowCreate(false);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Festivals & Campaigns</h1>
          <p className="text-xs text-stone-500">Configure booking periods, order capacity caps, deposits, and promo codes.</p>
        </div>
        <button type="button" onClick={() => setShowCreate((v) => !v)} className="admin-btn">
          <Plus className="h-4 w-4" /> New Festival
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="admin-card grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <input required placeholder="Festival Name (e.g. Diwali Feast)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="admin-input" />
          <input placeholder="URL Slug" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} className="admin-input" />
          <select value={form.occasion_type} onChange={(e) => setForm({ ...form, occasion_type: e.target.value })} className="admin-input">
            <option value="FESTIVAL">Festival</option>
            <option value="CELEBRATION">Celebration</option>
            <option value="FAMILY_EVENT">Family Event</option>
          </select>
          <input type="date" required value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} className="admin-input" />
          <input type="number" required value={form.max_orders} onChange={(e) => setForm({ ...form, max_orders: Number(e.target.value) })} placeholder="Max Orders" className="admin-input" />
          <input type="number" value={form.deposit_required_pct} onChange={(e) => setForm({ ...form, deposit_required_pct: Number(e.target.value) })} placeholder="Deposit %" className="admin-input" />
          <input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="admin-input sm:col-span-2 lg:col-span-3" />
          <button type="submit" className="admin-btn sm:col-span-2 lg:col-span-3">Create Festival Campaign</button>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {festivals.map((f) => (
          <div key={f.id} className="admin-card overflow-hidden">
            <div className="relative h-36 bg-stone-900">
              <img src={resolveMediaUrl(f.banner_image_url)} alt={f.name} className="h-full w-full object-cover opacity-70" />
              <div className="absolute bottom-3 left-4 right-4 text-white">
                <span className="rounded bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase">{f.occasion_type}</span>
                <h3 className="mt-1 text-lg font-bold">{f.name}</h3>
              </div>
            </div>
            <div className="p-4 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-stone-500">Event Date</span>
                <span className="font-semibold">{f.event_date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Capacity Booked</span>
                <span className="font-semibold tabular-nums">{f.booked_orders} / {f.max_orders}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Active Promos</span>
                <span className="font-semibold text-brand">{f.campaigns?.map((c: any) => c.promo_code).filter(Boolean).join(', ') || 'None'}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
