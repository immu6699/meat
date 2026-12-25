import React from 'react';
import { Link } from 'react-router-dom';
import { Mail, Phone, ShieldCheck, Snowflake } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Footer: React.FC = () => {
  const { settings } = useAuth();

  return (
    <footer className="mt-20 border-t border-stone-border bg-espresso text-ivory">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
        <div>
          <p className="font-display text-xl font-semibold text-white">
            PrimeCut <span className="text-amber-300">Reserve</span>
          </p>
          <p className="mt-3 text-sm leading-relaxed text-ivory/70">
            Commercial advance meat booking for festivals, family celebrations, and special
            occasions. Dressed to order, chilled at 2–4°C, and delivered in guaranteed time slots.
          </p>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-ivory/50">
            Pre-Booking
          </h4>
          <ul className="mt-4 space-y-2.5 text-sm text-ivory/80">
            <li><Link to="/festivals" className="hover:text-white">Upcoming Festivals</Link></li>
            <li><Link to="/catalogue" className="hover:text-white">Browse Meat Catalogue</Link></li>
            <li><Link to="/checkout" className="hover:text-white">Booking Basket & Pricing</Link></li>
            <li><Link to="/orders" className="hover:text-white">Track My Order</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-ivory/50">
            Quality & Compliance
          </h4>
          <ul className="mt-4 space-y-2.5 text-sm text-ivory/80">
            <li className="flex items-center gap-2"><Snowflake className="h-4 w-4 text-amber-300" /> Cold-chain vacuum packing</li>
            <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-amber-300" /> Transparent server-verified pricing</li>
            <li className="text-ivory/65">Regional licensing strictly enforced on restricted meats.</li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-ivory/50">
            Booking Concierge
          </h4>
          <ul className="mt-4 space-y-2.5 text-sm text-ivory/80">
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-amber-300" />
              {settings?.support_phone || '+91 80 4000 1920'}
            </li>
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-amber-300" />
              {settings?.support_email || 'concierge@primecutreserve.com'}
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-ivory/50">
        © {new Date().getFullYear()} {settings?.store_name || 'PrimeCut Reserve'}. All prices, taxes, and availability verified in real time.
      </div>
    </footer>
  );
};
