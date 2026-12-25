import React, { useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { adminApi, setAdminToken } from '../lib/api';

export const LoginPage: React.FC<{ onSuccess: (user: any) => void }> = ({ onSuccess }) => {
  const [email, setEmail] = useState('admin@primecutreserve.com');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await adminApi<{ access_token: string; user: any }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, device_name: 'Admin Console' }),
      });
      if (!['ADMIN', 'SUPER_ADMIN', 'STAFF_PREP', 'STAFF_DELIVERY'].includes(res.user.role)) {
        throw new Error('This console is restricted to authorized staff and administrators.');
      }
      setAdminToken(res.access_token);
      onSuccess(res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-sidebar p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-xl font-bold text-white">
            P
          </div>
          <div>
            <h1 className="text-xl font-bold text-stone-900">PrimeCut Ops Console</h1>
            <p className="text-xs text-stone-500">Secure Administrator & Butcher Access</p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700">Work Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="admin-input mt-1 py-2.5"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-700">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="admin-input mt-1 py-2.5"
            />
          </div>
          <button type="submit" disabled={busy} className="admin-btn w-full py-3 text-sm">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            Sign In to Console
          </button>
        </form>

        <div className="mt-5 rounded-lg bg-stone-50 p-3 text-[11px] text-stone-500">
          Dev seed admin: <code className="text-stone-800">admin@primecutreserve.com</code> /{' '}
          <code className="text-stone-800">Admin@12345</code>
        </div>
      </div>
    </div>
  );
};
