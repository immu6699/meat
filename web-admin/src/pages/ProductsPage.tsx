import React, { useEffect, useState } from 'react';
import { Plus, Upload } from 'lucide-react';
import { adminApi, formatINR, resolveMediaUrl } from '../lib/api';

export const ProductsPage: React.FC = () => {
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [prepOpts, setPrepOpts] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    category_id: 1,
    name: '',
    sku: '',
    short_description: '',
    price_per_kg: 500,
    min_qty_kg: 0.5,
    max_qty_kg: 20,
    tax_rate_pct: 5,
    initial_stock_kg: 50,
    low_stock_threshold_kg: 10,
    is_festival_special: false,
    image_url: '',
  });
  const [uploading, setUploading] = useState(false);

  const load = () => {
    adminApi<any[]>('/admin/products').then(setProducts);
    adminApi<any[]>('/admin/categories').then((c) => {
      setCategories(c);
      if (c[0]) setForm((prev) => ({ ...prev, category_id: c[0].id }));
    });
    adminApi<any[]>('/admin/preparation-options').then(setPrepOpts);
  };
  useEffect(() => { load(); }, []);

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminApi<{ image_url: string }>('/admin/uploads/image', { method: 'POST', body: fd });
      setForm((prev) => ({ ...prev, image_url: res.image_url }));
    } finally {
      setUploading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminApi('/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        slug: form.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        preparation_options: prepOpts.slice(0, 3).map((o, i) => ({
          preparation_option_id: o.id,
          is_default: i === 0,
        })),
      }),
    });
    setShowForm(false);
    load();
  };

  const toggleAvailability = async (p: any) => {
    await adminApi(`/admin/products/${p.id}`, {
      method: 'PUT',
      body: JSON.stringify({ is_available: !p.is_available }),
    });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Products, Prices & Cuts</h1>
          <p className="text-xs text-stone-500">All catalogue items, per-kg pricing, tax rules, and prep options are DB-managed.</p>
        </div>
        <button type="button" onClick={() => setShowForm((v) => !v)} className="admin-btn">
          <Plus className="h-4 w-4" /> Add Product
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="admin-card grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: Number(e.target.value) })} className="admin-input">
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input required placeholder="Product Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="admin-input" />
          <input required placeholder="SKU (e.g. MTN-LEG-09)" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="admin-input" />
          <input type="number" step="0.01" required placeholder="Price/kg" value={form.price_per_kg} onChange={(e) => setForm({ ...form, price_per_kg: Number(e.target.value) })} className="admin-input" />
          <input type="number" step="0.25" required placeholder="Min kg" value={form.min_qty_kg} onChange={(e) => setForm({ ...form, min_qty_kg: Number(e.target.value) })} className="admin-input" />
          <input type="number" step="0.5" required placeholder="Max kg" value={form.max_qty_kg} onChange={(e) => setForm({ ...form, max_qty_kg: Number(e.target.value) })} className="admin-input" />
          <input type="number" step="0.1" placeholder="Tax %" value={form.tax_rate_pct} onChange={(e) => setForm({ ...form, tax_rate_pct: Number(e.target.value) })} className="admin-input" />
          <input type="number" step="0.5" placeholder="Initial Stock kg" value={form.initial_stock_kg} onChange={(e) => setForm({ ...form, initial_stock_kg: Number(e.target.value) })} className="admin-input" />
          <input placeholder="Short description" value={form.short_description} onChange={(e) => setForm({ ...form, short_description: e.target.value })} className="admin-input sm:col-span-2" />
          <label className="admin-btn-secondary cursor-pointer">
            <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading...' : form.image_url ? 'Image Uploaded' : 'Upload Photo'}
            <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} />
          </label>
          <button type="submit" className="admin-btn">Save Product</button>
        </form>
      )}

      <div className="admin-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3 text-right">Price / kg</th>
              <th className="px-4 py-3 text-right">Tax %</th>
              <th className="px-4 py-3 text-right">Avail Stock</th>
              <th className="px-4 py-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {products.map((p) => (
              <tr key={p.id} className="hover:bg-stone-50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <img src={resolveMediaUrl(p.primary_image_url)} alt={p.name} className="h-10 w-12 rounded-md object-cover bg-stone-100" />
                    <div>
                      <p className="font-semibold text-stone-900">{p.name}</p>
                      <p className="text-[10px] text-stone-400">{p.preparation_options?.length || 0} cuts configured</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">{p.category_name}</td>
                <td className="px-4 py-3 font-mono text-[11px] text-stone-500">{p.sku}</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums">{formatINR(p.price_per_kg)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{p.tax_rate_pct}%</td>
                <td className={`px-4 py-3 text-right font-semibold tabular-nums ${p.is_low_stock ? 'text-amber-700' : 'text-emerald-700'}`}>
                  {p.available_qty_kg} kg
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleAvailability(p)}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${p.is_available ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}
                  >
                    {p.is_available ? 'Active' : 'Paused'}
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
