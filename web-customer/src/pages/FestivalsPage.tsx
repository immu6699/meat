import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarDays, Clock, Tag } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { apiRequest, formatINR, resolveMediaUrl } from '../lib/api';
import type { Festival } from '../types/api';

export const FestivalsPage: React.FC = () => {
  const [festivals, setFestivals] = useState<Festival[]>([]);
  const [loading, setLoading] = useState(true);
  const { festivalId, setFestivalId } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    apiRequest<Festival[]>('/catalog/festivals')
      .then(setFestivals)
      .finally(() => setLoading(false));
  }, []);

  const chooseFestival = (id: number) => {
    setFestivalId(id);
    navigate('/catalogue');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-burgundy">
          Advance Campaigns
        </p>
        <h1 className="mt-1 font-display text-4xl font-semibold text-espresso">
          Festivals & Celebrations
        </h1>
        <p className="mt-3 text-base text-espresso/70">
          Select your occasion to lock in festival pricing, promo codes, and early-morning butcher
          preparation capacity before cut-off dates close.
        </p>
      </div>

      {loading ? (
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-80 animate-pulse rounded-2xl bg-parchment" />
          ))}
        </div>
      ) : (
        <div className="mt-10 grid gap-8 md:grid-cols-2">
          {festivals.map((fest) => {
            const bookedPct = Math.min(100, Math.round((fest.booked_orders / Math.max(1, fest.max_orders)) * 100));
            const selected = festivalId === fest.id;
            return (
              <div
                key={fest.id}
                className={`card-surface flex flex-col overflow-hidden transition ${selected ? 'ring-2 ring-burgundy' : ''}`}
              >
                <div className="relative h-52 overflow-hidden bg-espresso">
                  <img
                    src={resolveMediaUrl(fest.banner_image_url)}
                    alt={fest.name}
                    className="h-full w-full object-cover opacity-80"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-espresso/80 via-transparent to-transparent" />
                  <div className="absolute left-4 top-4 flex gap-2">
                    <span className="rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-espresso">
                      {fest.occasion_type.replace('_', ' ')}
                    </span>
                    {!fest.is_booking_open && (
                      <span className="rounded-full bg-red-600 px-3 py-1 text-[11px] font-bold text-white">
                        Closed
                      </span>
                    )}
                  </div>
                  <h2 className="absolute bottom-4 left-4 right-4 font-display text-2xl font-semibold text-white">
                    {fest.name}
                  </h2>
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <p className="text-sm leading-relaxed text-espresso/75">{fest.description}</p>

                  <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-parchment/70 p-3.5 text-xs">
                    <div className="flex items-center gap-2 text-espresso/80">
                      <CalendarDays className="h-4 w-4 text-burgundy" />
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-espresso/50">Event Date</p>
                        <p className="font-semibold">
                          {new Date(fest.event_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-espresso/80">
                      <Clock className="h-4 w-4 text-brass" />
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-espresso/50">Last Booking</p>
                        <p className="font-semibold">
                          {new Date(fest.cutoff_datetime).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                        </p>
                      </div>
                    </div>
                  </div>

                  {fest.campaigns.length > 0 && (
                    <div className="mt-4 space-y-2">
                      {fest.campaigns.map((camp) => (
                        <div
                          key={camp.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-brass/30 bg-brass-soft px-3.5 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <Tag className="h-3.5 w-3.5 shrink-0 text-brass" />
                            <span className="font-semibold text-espresso">{camp.title}</span>
                          </div>
                          {camp.promo_code && (
                            <code className="rounded bg-white px-2 py-0.5 font-bold tracking-wider text-burgundy">
                              {camp.promo_code}
                            </code>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-auto pt-5">
                    <div className="flex justify-between text-xs text-espresso/60">
                      <span>{fest.remaining_orders} of {fest.max_orders} bookings remaining</span>
                      <span className="font-semibold tabular-nums">{bookedPct}% filled</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-parchment">
                      <div className="h-full rounded-full bg-burgundy" style={{ width: `${bookedPct}%` }} />
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3">
                      <span className="text-xs text-espresso/60">
                        {fest.deposit_required_pct
                          ? `Deposit: ${fest.deposit_required_pct}% advance available`
                          : 'Full or Pay-on-Pickup options'}
                      </span>
                      <button
                        type="button"
                        onClick={() => chooseFestival(fest.id)}
                        disabled={!fest.is_booking_open}
                        className="btn-primary"
                      >
                        {selected ? 'Selected • Shop Cuts' : 'Select & Pre-Book'}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
