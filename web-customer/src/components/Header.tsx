import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { CalendarDays, Menu, ShoppingBag, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

export const Header: React.FC = () => {
  const { user, openAuthModal } = useAuth();
  const { itemCount } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition ${
      isActive ? 'text-burgundy' : 'text-espresso/75 hover:text-espresso'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-stone-border/80 bg-ivory/95 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-burgundy text-white shadow-sm">
            <span className="font-display text-xl font-bold leading-none">P</span>
          </div>
          <div className="leading-tight">
            <span className="font-display text-lg font-semibold tracking-tight text-espresso">
              PrimeCut <span className="text-burgundy">Reserve</span>
            </span>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-espresso/50">
              Festival Butchery
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          <NavLink to="/" className={navClass} end>
            Home
          </NavLink>
          <NavLink to="/festivals" className={navClass}>
            Festivals
          </NavLink>
          <NavLink to="/catalogue" className={navClass}>
            Meats & Cuts
          </NavLink>
          <NavLink to="/orders" className={navClass}>
            Track Orders
          </NavLink>
        </nav>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/checkout')}
            className="relative inline-flex items-center gap-2 rounded-lg border border-stone-border bg-white px-3.5 py-2 text-sm font-semibold text-espresso transition hover:bg-parchment"
          >
            <ShoppingBag className="h-4 w-4 text-burgundy" />
            <span className="hidden sm:inline">Basket</span>
            {itemCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-burgundy px-1.5 text-[11px] font-bold text-white tabular-nums">
                {itemCount}
              </span>
            )}
          </button>

          {user ? (
            <Link
              to="/account"
              className="hidden items-center gap-2 rounded-lg bg-espresso px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-espresso/90 sm:inline-flex"
            >
              <User className="h-4 w-4" />
              <span className="max-w-[110px] truncate">{user.full_name.split(' ')[0]}</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={openAuthModal}
              className="hidden rounded-lg bg-espresso px-4 py-2 text-sm font-semibold text-white transition hover:bg-espresso/90 sm:inline-flex"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-stone-border bg-white text-espresso md:hidden"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-stone-border bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            <Link to="/" onClick={() => setMobileOpen(false)} className="py-1 text-sm font-medium">
              Home
            </Link>
            <Link to="/festivals" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 py-1 text-sm font-medium">
              <CalendarDays className="h-4 w-4 text-burgundy" /> Festivals & Occasions
            </Link>
            <Link to="/catalogue" onClick={() => setMobileOpen(false)} className="py-1 text-sm font-medium">
              Meats & Cuts
            </Link>
            <Link to="/orders" onClick={() => setMobileOpen(false)} className="py-1 text-sm font-medium">
              Track Orders
            </Link>
            {user ? (
              <Link to="/account" onClick={() => setMobileOpen(false)} className="btn-primary mt-2">
                My Account ({user.full_name.split(' ')[0]})
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  openAuthModal();
                }}
                className="btn-primary mt-2"
              >
                Sign In with OTP / Email
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
