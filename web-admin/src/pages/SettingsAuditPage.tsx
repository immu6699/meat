import React, { useEffect, useState } from 'react';
import { adminApi } from '../lib/api';

export const SettingsAuditPage: React.FC = () => {
  const [settings, setSettings] = useState<Record<string, any>>({});
  const [logs, setLogs] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const load = () => {
    adminApi<Record<string, any>>('/admin/settings').then(setSettings);
    adminApi<any[]>('/admin/audit-logs?limit=50').then(setLogs);
  };
  useEffect(() => { load(); }, []);

  const updateKey = async (key: string, currentVal: any) => {
    const raw = window.prompt(`Update "${key}" (JSON or plain value):`, JSON.stringify(currentVal));
    if (raw === null) return;
    let parsed: any = raw;
    try { parsed = JSON.parse(raw); } catch { /* keep string */ }
    await adminApi(`/admin/settings/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ value: parsed }),
    });
    setMsg(`Updated setting "${key}".`);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Store Configuration & Audit Logs</h1>
        <p className="text-xs text-stone-500">Tax rules, service charges, payment methods, and immutable operational history.</p>
      </div>
      {msg && <div className="rounded-lg bg-emerald-50 px-4 py-2 text-xs text-emerald-700">{msg}</div>}

      <div className="admin-card overflow-x-auto">
        <div className="border-b border-stone-200 px-5 py-3 text-sm font-bold">Global Configuration</div>
        <table className="w-full text-left text-xs">
          <tbody className="divide-y divide-stone-100">
            {Object.entries(settings).map(([k, v]) => (
              <tr key={k}>
                <td className="px-5 py-3 font-mono text-[11px] font-semibold text-stone-700">{k}</td>
                <td className="px-5 py-3 text-stone-600">{JSON.stringify(v)}</td>
                <td className="px-5 py-3 text-right">
                  <button type="button" onClick={() => updateKey(k, v)} className="admin-btn-secondary py-1">Edit</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="admin-card overflow-x-auto">
        <div className="border-b border-stone-200 px-5 py-3 text-sm font-bold">Security & Admin Audit Trail</div>
        <table className="w-full text-left text-xs">
          <thead className="bg-stone-50 text-[11px] uppercase text-stone-500">
            <tr><th className="px-4 py-2.5">Timestamp</th><th className="px-4 py-2.5">Action</th><th className="px-4 py-2.5">Entity</th><th className="px-4 py-2.5">Actor Role</th></tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-2.5 text-stone-500">{new Date(l.created_at).toLocaleString('en-IN')}</td>
                <td className="px-4 py-2.5 font-mono text-[11px] font-semibold">{l.action}</td>
                <td className="px-4 py-2.5">{l.entity_type} #{l.entity_id}</td>
                <td className="px-4 py-2.5">{l.actor_role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
