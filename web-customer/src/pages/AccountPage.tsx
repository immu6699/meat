import React, { useEffect, useState } from 'react';
import { Bell, LogOut, MapPin, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { Address, NotificationItem } from '../types/api';

export const AccountPage: React.FC = () => {
  const { user, logout, openAuthModal, refreshUser } = useAuth();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState(user?.full_name || '');
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    recipient_name: '',
    phone: '',
    line1: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    is_default: true,
  });

  useEffect(() => {
    if (!user) return;
    setName(user.full_name);
    apiRequest<Address[]>('/customer/addresses').then(setAddresses);
    apiRequest<NotificationItem[]>('/customer/notifications').then(setNotifications);
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <div className="card-surface p-10">
          <h1 className="font-display text-3xl font-semibold">Your Account</h1>
          <p className="mt-2 text-sm text-espresso/65">Sign in to manage delivery addresses and notifications.</p>
          <button type="button" onClick={openAuthModal} className="btn-primary mt-6">Sign In</button>
        </div>
      </div>
    );
  }

  const handleSaveName = async () => {
    await apiRequest('/customer/profile', {
      method: 'PATCH',
      body: JSON.stringify({ full_name: name }),
    });
    await refreshUser();
  };

  const handleAddAddr = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await apiRequest<Address>('/customer/addresses', {
      method: 'POST',
      body: JSON.stringify(addrForm),
    });
    setAddresses((prev) => [created, ...prev]);
    setShowForm(false);
  };

  const handleDelAddr = async (id: number) => {
    await apiRequest(`/customer/addresses/${id}`, { method: 'DELETE' });
    setAddresses((prev) => prev.filter((a) => a.id !== id));
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-espresso">Account & Addresses</h1>
          <p className="text-sm text-espresso/65">{user.phone || user.email}</p>
        </div>
        <button type="button" onClick={logout} className="btn-secondary text-red-700 hover:bg-red-50">
          <LogOut className="h-4 w-4" /> Sign Out
        </button>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        {/* Profile & Addresses */}
        <div className="space-y-6">
          <div className="card-surface p-6">
            <h2 className="font-display text-xl font-semibold">Profile Details</h2>
            <div className="mt-4 flex gap-3">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="flex-1 rounded-lg border border-stone-border px-3.5 py-2 text-sm"
              />
              <button type="button" onClick={handleSaveName} className="btn-primary">Save</button>
            </div>
          </div>

          <div className="card-surface p-6">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
                <MapPin className="h-5 w-5 text-burgundy" /> Saved Addresses
              </h2>
              <button type="button" onClick={() => setShowForm((v) => !v)} className="btn-secondary py-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" /> Add New
              </button>
            </div>

            {showForm && (
              <form onSubmit={handleAddAddr} className="mt-4 grid gap-3 rounded-xl bg-parchment/60 p-4 sm:grid-cols-2">
                <input required placeholder="Label (Home / Office)" value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} className="rounded-lg border border-stone-border bg-white px-3 py-2 text-xs" />
                <input required placeholder="Recipient Name" value={addrForm.recipient_name} onChange={(e) => setAddrForm({ ...addrForm, recipient_name: e.target.value })} className="rounded-lg border border-stone-border bg-white px-3 py-2 text-xs" />
                <input required placeholder="Phone" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} className="rounded-lg border border-stone-border bg-white px-3 py-2 text-xs" />
                <input required placeholder="Pincode" value={addrForm.pincode} onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })} className="rounded-lg border border-stone-border bg-white px-3 py-2 text-xs" />
                <input required placeholder="Address Line 1" value={addrForm.line1} onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })} className="rounded-lg border border-stone-border bg-white px-3 py-2 text-xs sm:col-span-2" />
                <input required placeholder="City" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="rounded-lg border border-stone-border bg-white px-3 py-2 text-xs" />
                <input required placeholder="State" value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} className="rounded-lg border border-stone-border bg-white px-3 py-2 text-xs" />
                <button type="submit" className="btn-primary sm:col-span-2 py-2 text-xs">Save Address</button>
              </form>
            )}

            <div className="mt-4 space-y-3">
              {addresses.length === 0 ? (
                <p className="text-xs text-espresso/55">No saved addresses yet.</p>
              ) : (
                addresses.map((a) => (
                  <div key={a.id} className="flex items-start justify-between rounded-xl border border-stone-border p-3.5 text-sm">
                    <div>
                      <p className="font-semibold">{a.label} — {a.recipient_name}</p>
                      <p className="text-xs text-espresso/65">{a.line1}, {a.city}, {a.state} {a.pincode}</p>
                      <p className="text-[11px] text-espresso/50">{a.phone}</p>
                    </div>
                    <button type="button" onClick={() => handleDelAddr(a.id)} className="text-espresso/40 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div className="card-surface p-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
            <Bell className="h-5 w-5 text-burgundy" /> Booking Notifications
          </h2>
          <div className="mt-4 space-y-3">
            {notifications.length === 0 ? (
              <p className="text-xs text-espresso/55">You're all caught up — no notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="rounded-xl border border-stone-border bg-ivory/60 p-4">
                  <p className="text-sm font-semibold text-espresso">{n.title}</p>
                  <p className="mt-1 text-xs text-espresso/70">{n.message}</p>
                  <p className="mt-2 text-[10px] text-espresso/45">
                    {new Date(n.created_at).toLocaleString('en-IN')}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
