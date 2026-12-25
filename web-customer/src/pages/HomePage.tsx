import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  Scissors,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { useCart } from '../context/CartContext';
import { apiRequest, resolveMediaUrl } from '../lib/api';
import type { Category, Festival, PickupLocation, Product } from '../types/api';

export const HomePage: React.FC = () => {
  const [festivals, setFestivals] = useState<Festival[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [locations, setLocations] = useState<PickupLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const { setFestivalId } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([
      apiRequest<Festival[]>('/catalog/festivals'),
      apiRequest<Category[]>('/catalog/categories'),
      apiRequest<Product[]>('/catalog/products?festival_special=true'),
      apiRequest<PickupLocation[]>('/catalog/pickup-locations'),
    ])
      .then(([f, c, p, l]) => {
        setFestivals(f);
        setCategories(c);
        setProducts(p.slice(0, 6));
        setLocations(l);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleBookFestival = (festId: number) => {
    setFestivalId(festId);
    navigate('/catalogue');
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-espresso text-ivory">
        <img
          src={resolveMediaUrl('/static/images/hero-feast.jpg')}
          alt="Festival meat feast platter"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-espresso via-espresso/80 to-espresso/30" />

        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/40 bg-amber-400/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-amber-200">
              <Sparkles className="h-3.5 w-3.5" /> Advance Festival Pre-Booking
            </span>
            <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-6xl">
              Precision-cut meats, reserved for your feast.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ivory/80 sm:text-lg">
              Pre-book Eid, Christmas, New Year, Ugadi, and family celebration cuts in advance.
              Select exact weights, custom cutting styles, and guaranteed chilled delivery or pickup
              slots — with transparent itemized pricing.
            </p>
            <div className="mt-8 flex flex-wrap gap-3.5">
              <Link to="/festivals" className="btn-primary px-6 py-3 text-sm">
                Explore Festival Campaigns <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/catalogue"
                className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                Browse All Cuts
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Value Pillars */}
      <section className="border-b border-stone-border bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-4 lg:px-8">
          {[
            { icon: CalendarCheck, title: 'Guaranteed Slots', sub: 'No festival-morning stockouts' },
            { icon: Scissors, title: 'Custom Butcher Cuts', sub: 'Curry, biryani, boneless & custom' },
            { icon: ShieldCheck, title: 'Transparent Billing', sub: 'Meat, prep, delivery & tax itemized' },
            { icon: Truck, title: 'Chilled Delivery', sub: '2–4°C insulated van or free pickup' },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-burgundy-soft text-burgundy">
                <item.icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-espresso">{item.title}</p>
                <p className="text-xs text-espresso/60">{item.sub}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Upcoming Festivals */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-burgundy">
              Seasonal Booking Windows
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold text-espresso">
              Upcoming Festivals & Occasions
            </h2>
          </div>
          <Link to="/festivals" className="text-sm font-semibold text-burgundy hover:underline">
            View all campaigns →
          </Link>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {loading
            ? [1, 2].map((n) => (
                <div key={n} className="h-72 animate-pulse rounded-2xl bg-parchment" />
              ))
            : festivals.slice(0, 2).map((fest) => {
                const pct = Math.min(100, Math.round((fest.booked_orders / Math.max(1, fest.max_orders)) * 100));
                return (
                  <div
                    key={fest.id}
                    className="group relative flex min-h-[290px] flex-col justify-end overflow-hidden rounded-2xl border border-stone-border bg-espresso p-7 text-white"
                  >
                    <img
                      src={resolveMediaUrl(fest.banner_image_url)}
                      alt={fest.name}
                      className="absolute inset-0 h-full w-full object-cover opacity-55 transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-espresso via-espresso/65 to-transparent" />
                    <div className="relative">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider backdrop-blur-sm">
                          {fest.occasion_type.replace('_', ' ')}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-semibold text-amber-200">
                          <Clock className="h-3 w-3" /> Cutoff: {new Date(fest.cutoff_datetime).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                        </span>
                      </div>
                      <h3 className="mt-3 font-display text-2xl font-semibold sm:text-3xl">
                        {fest.name}
                      </h3>
                      <p className="mt-2 line-clamp-2 max-w-lg text-sm text-ivory/80">
                        {fest.description}
                      </p>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                        <div className="min-w-[160px]">
                          <div className="flex justify-between text-[11px] text-ivory/75">
                            <span>{fest.remaining_orders} slots left</span>
                            <span>{pct}% booked</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/20">
                            <div className="h-full rounded-full bg-amber-300" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleBookFestival(fest.id)}
                          disabled={!fest.is_booking_open}
                          className="btn-primary px-5 py-2"
                        >
                          Reserve for Festival <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
        <h2 className="font-display text-3xl font-semibold text-espresso">Shop by Meat Category</h2>
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/catalogue?category=${cat.slug}`}
              className="group overflow-hidden rounded-2xl border border-stone-border bg-white transition hover:border-brass"
            >
              <div className="aspect-[4/3] overflow-hidden bg-parchment">
                <img
                  src={resolveMediaUrl(cat.image_url)}
                  alt={cat.name}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              </div>
              <div className="p-4">
                <h3 className="font-display text-lg font-semibold text-espresso group-hover:text-burgundy">
                  {cat.name}
                </h3>
                <p className="mt-0.5 line-clamp-1 text-xs text-espresso/60">{cat.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Festival Specials */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-burgundy">
              Butcher's Selection
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold text-espresso">
              Popular Pre-Booking Cuts
            </h2>
          </div>
          <Link to="/catalogue" className="text-sm font-semibold text-burgundy hover:underline">
            View full catalogue →
          </Link>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((prod) => (
            <ProductCard key={prod.id} product={prod} />
          ))}
        </div>
      </section>

      {/* Pickup Hubs */}
      {locations.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-stone-border bg-parchment/70 p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brass">
              Complimentary Store Pickup
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-espresso sm:text-3xl">
              Skip delivery fees at our cold-chain hubs
            </h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {locations.map((loc) => (
                <div key={loc.id} className="rounded-xl border border-stone-border bg-white p-5">
                  <h3 className="font-semibold text-espresso">{loc.name}</h3>
                  <p className="mt-1 text-sm text-espresso/65">
                    {loc.address_line}, {loc.city} — {loc.pincode}
                  </p>
                  <p className="mt-2 text-xs font-medium text-sage">Open: {loc.opening_hours}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
