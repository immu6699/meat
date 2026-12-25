import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  CalendarHeart,
  ChefHat,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  Truck,
  X,
} from 'lucide-react';

interface LayoutProps {
  user: { full_name: string; role: string; email?: string | null };
  onLogout: () => void;
  children: React.ReactNode;
}

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/orders', label: 'Orders', icon: ClipboardList },
  { to: '/festivals', label: 'Festivals', icon: CalendarHeart },
  { to: '/products', label: 'Products & Cuts', icon: Package },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/preparation', label: 'Prep Queue', icon: ChefHat },
  { to: '/deliveries', label: 'Deliveries & Zones', icon: Truck },
  { to: '/reports', label: 'Reports & Export', icon: BarChart3 },
  { to: '/settings', label: 'Settings & Audit', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({ user, onLogout, children }) => {
  const [open, setOpen] = useState(false);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
      isActive
        ? 'bg-brand text-white shadow-sm'
        : 'text-stone-400 hover:bg-white/5 hover:text-white'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-sidebar text-white">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-base font-bold">
          P
        </div>
        <div className="leading-tight">
          <p className="text-sm font-bold tracking-tight">PrimeCut Ops</p>
          <p className="text-[10px] uppercase tracking-[0.14em] text-stone-400">Admin Console</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={linkClass} onClick={() => setOpen(false)}>
            <item.icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 rounded-lg bg-white/5 px-3 py-2.5">
          <p className="truncate text-xs font-semibold text-white">{user.full_name}</p>
          <p className="text-[10px] uppercase tracking-wider text-amber-300">{user.role}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-stone-300 transition hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-surface">
      <aside className="hidden w-60 shrink-0 lg:block">{sidebarContent}</aside>

      {open && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64">{sidebarContent}</div>
          <button type="button" className="flex-1 bg-black/50" onClick={() => setOpen(false)}>
            <X className="ml-4 mt-4 h-6 w-6 text-white" />
          </button>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-stone-200 bg-white px-4 py-3 lg:px-8">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setOpen(true)} className="rounded-lg p-1.5 hover:bg-stone-100 lg:hidden">
              <Menu className="h-5 w-5" />
            </button>
            <p className="text-xs font-medium text-stone-500">
              Festival Meat Pre-Booking, Preparation & Delivery Management
            </p>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            API Live
          </span>
        </header>

        <main className="flex-1 overflow-y-auto p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
};
