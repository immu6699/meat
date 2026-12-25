import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Store,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { apiRequest, formatINR, formatWeight, resolveMediaUrl } from '../lib/api';
import type {
  Address,
  BookingSlot,
  Festival,
  OrderRecord,
  PaymentRecord,
  PickupLocation,
  PriceCalcResponse,
} from '../types/api';

export const CheckoutPage: React.FC = () => {
  const { user, settings, openAuthModal } = useAuth();
  const { items, festivalId, setFestivalId, updateQty, removeItem, clearCart } = useCart();
  const navigate = useNavigate();

  const [festivals, setFestivals] = useState<Festival[]>([]);
  const [pickupLocations, setPickupLocations] = useState<PickupLocation[]>([]);
  const [slots, setSlots] = useState<BookingSlot[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);

  const [fulfillmentType, setFulfillmentType] = useState<'STORE_PICKUP' | 'HOME_DELIVERY'>('HOME_DELIVERY');
  const [pickupLocationId, setPickupLocationId] = useState<number | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [pincode, setPincode] = useState('560038');
  const [selectedDate, setSelectedDate] = useState('');
  const [slotId, setSlotId] = useState<number | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE' | 'CASH_ON_PICKUP' | 'CASH_ON_DELIVERY'>('ONLINE');
  const [payDepositOnly, setPayDepositOnly] = useState(false);
  const [notes, setNotes] = useState('');

  const [pricing, setPricing] = useState<PriceCalcResponse | null>(null);
  const [priceError, setPriceError] = useState('');
  const [calculating, setCalculating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest<Festival[]>('/catalog/festivals'),
      apiRequest<PickupLocation[]>('/catalog/pickup-locations'),
    ]).then(([f, l]) => {
      setFestivals(f);
      setPickupLocations(l);
      if (l[0]) setPickupLocationId(l[0].id);
    });
  }, []);

  useEffect(() => {
    if (!user) {
      setAddresses([]);
      return;
    }
    apiRequest<Address[]>('/customer/addresses').then((list) => {
      setAddresses(list);
      const def = list.find((a) => a.is_default) || list[0];
      if (def) {
        setSelectedAddressId(def.id);
        setPincode(def.pincode);
      }
    });
  }, [user]);

  useEffect(() => {
    const params = new URLSearchParams();
    params.set('fulfillment_type', fulfillmentType);
    if (festivalId) params.set('festival_id', String(festivalId));
    if (fulfillmentType === 'STORE_PICKUP' && pickupLocationId) {
      params.set('pickup_location_id', String(pickupLocationId));
    }
    apiRequest<BookingSlot[]>(`/catalog/booking-slots?${params.toString()}`).then((s) => {
      setSlots(s);
      const dates = Array.from(new Set(s.map((x) => x.slot_date)));
      if (dates.length && !dates.includes(selectedDate)) {
        setSelectedDate(dates[0]);
      }
      const firstAvail = s.find((x) => x.is_available && (!selectedDate || x.slot_date === dates[0]));
      if (firstAvail) setSlotId(firstAvail.id);
    });
  }, [fulfillmentType, festivalId, pickupLocationId]);

  useEffect(() => {
    if (fulfillmentType === 'STORE_PICKUP' && paymentMethod === 'CASH_ON_DELIVERY') {
      setPaymentMethod('CASH_ON_PICKUP');
    } else if (fulfillmentType === 'HOME_DELIVERY' && paymentMethod === 'CASH_ON_PICKUP') {
      setPaymentMethod('CASH_ON_DELIVERY');
    }
  }, [fulfillmentType]);

  const recalcPricing = useCallback(async () => {
    if (items.length === 0) {
      setPricing(null);
      return;
    }
    setCalculating(true);
    setPriceError('');
    try {
      const res = await apiRequest<PriceCalcResponse>('/pricing/calculate', {
        method: 'POST',
        body: JSON.stringify({
          items: items.map((it) => ({
            product_id: it.product.id,
            quantity_kg: it.quantity_kg,
            preparation_option_id: it.prep?.id ?? null,
            custom_instructions: it.custom_instructions || null,
          })),
          fulfillment_type: fulfillmentType,
          festival_id: festivalId,
          pickup_location_id: fulfillmentType === 'STORE_PICKUP' ? pickupLocationId : null,
          pincode: fulfillmentType === 'HOME_DELIVERY' ? pincode : null,
          distance_km: 3.5,
          promo_code: appliedPromo || null,
        }),
      });
      setPricing(res);
    } catch (err: any) {
      setPriceError(err.message);
      setPricing(null);
    } finally {
      setCalculating(false);
    }
  }, [items, fulfillmentType, festivalId, pickupLocationId, pincode, appliedPromo]);

  useEffect(() => {
    const t = setTimeout(recalcPricing, 220);
    return () => clearTimeout(t);
  }, [recalcPricing]);

  const availableDates = useMemo(() => Array.from(new Set(slots.map((s) => s.slot_date))), [slots]);
  const slotsForDate = useMemo(() => slots.filter((s) => s.slot_date === selectedDate), [slots, selectedDate]);

  const handlePlaceOrder = async () => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (!slotId) {
      setSubmitError('Please select a booking date and available time slot.');
      return;
    }
    if (fulfillmentType === 'HOME_DELIVERY' && !selectedAddressId && !pincode) {
      setSubmitError('Please enter a delivery pincode or select a saved address.');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const order = await apiRequest<OrderRecord>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: items.map((it) => ({
            product_id: it.product.id,
            quantity_kg: it.quantity_kg,
            preparation_option_id: it.prep?.id ?? null,
            custom_instructions: it.custom_instructions || null,
          })),
          fulfillment_type: fulfillmentType,
          festival_id: festivalId,
          pickup_location_id: fulfillmentType === 'STORE_PICKUP' ? pickupLocationId : null,
          address_id: fulfillmentType === 'HOME_DELIVERY' ? selectedAddressId : null,
          pincode: fulfillmentType === 'HOME_DELIVERY' ? pincode : null,
          slot_id: slotId,
          payment_method: paymentMethod,
          promo_code: appliedPromo || null,
          customer_notes: notes || null,
          idempotency_key: `web_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        }),
      });

      if (paymentMethod === 'ONLINE') {
        const intent = await apiRequest<PaymentRecord>('/payments/create-intent', {
          method: 'POST',
          body: JSON.stringify({
            order_id: order.id,
            payment_kind: payDepositOnly ? 'DEPOSIT' : 'FULL',
          }),
        });
        if (intent.provider === 'sandbox' && intent.provider_order_id) {
          const fakePaymentId = `pay_sbx_${Date.now()}`;
          const { signature } = await apiRequest<{ signature: string }>('/payments/sandbox/simulate-signature', {
            method: 'POST',
            body: JSON.stringify({
              provider_order_id: intent.provider_order_id,
              provider_payment_id: fakePaymentId,
            }),
          });
          await apiRequest('/payments/verify', {
            method: 'POST',
            body: JSON.stringify({
              provider_order_id: intent.provider_order_id,
              provider_payment_id: fakePaymentId,
              signature,
            }),
          });
        }
      }

      clearCart();
      navigate(`/orders?highlight=${order.id}`);
    } catch (err: any) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <div className="card-surface p-12">
          <h1 className="font-display text-3xl font-semibold text-espresso">Your booking basket is empty</h1>
          <p className="mt-2 text-sm text-espresso/65">
            Select a festival campaign or browse fresh cuts to build your advance order.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/festivals" className="btn-secondary">Browse Festivals</Link>
            <Link to="/catalogue" className="btn-primary">Explore Meats & Cuts</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-semibold text-espresso sm:text-4xl">
        Review & Confirm Pre-Booking
      </h1>
      <p className="mt-1 text-sm text-espresso/65">
        Every meat price, cutting charge, delivery fee, and tax is calculated transparently by the server.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left Configuration Column */}
        <div className="space-y-6 lg:col-span-7">
          {/* Festival Selection */}
          <div className="card-surface p-6">
            <h2 className="font-display text-lg font-semibold text-espresso">1. Occasion / Festival</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFestivalId(null)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  festivalId === null
                    ? 'bg-espresso text-white'
                    : 'border border-stone-border bg-white text-espresso/75'
                }`}
              >
                Everyday Pre-Booking
              </button>
              {festivals.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFestivalId(f.id)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    festivalId === f.id
                      ? 'bg-burgundy text-white'
                      : 'border border-stone-border bg-white text-espresso/75 hover:bg-parchment'
                  }`}
                >
                  {f.name}
                </button>
              ))}
            </div>
          </div>

          {/* Basket Items */}
          <div className="card-surface p-6">
            <h2 className="font-display text-lg font-semibold text-espresso">2. Selected Cuts & Preparations</h2>
            <div className="mt-4 divide-y divide-stone-border/70">
              {items.map((it) => (
                <div key={it.key} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                  <img
                    src={resolveMediaUrl(it.product.primary_image_url)}
                    alt={it.product.name}
                    className="h-20 w-24 shrink-0 rounded-xl object-cover bg-parchment"
                  />
                  <div className="flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-espresso">{it.product.name}</p>
                        <p className="text-xs text-burgundy font-medium">
                          Cut: {it.prep?.name || 'Standard Cleaned Cut'}
                        </p>
                        {it.custom_instructions && (
                          <p className="mt-0.5 text-[11px] italic text-espresso/60">
                            "{it.custom_instructions}"
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(it.key)}
                        className="rounded-lg p-1.5 text-espresso/40 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-lg border border-stone-border bg-ivory">
                        <button
                          type="button"
                          onClick={() => updateQty(it.key, it.quantity_kg - (Number(it.product.step_qty_kg) || 0.25))}
                          className="p-1.5"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[64px] text-center text-xs font-bold tabular-nums">
                          {formatWeight(it.quantity_kg)}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(it.key, it.quantity_kg + (Number(it.product.step_qty_kg) || 0.25))}
                          className="p-1.5"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-bold text-espresso tabular-nums">
                        {formatINR(Number(it.product.price_per_kg) * it.quantity_kg)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Fulfillment: Pickup vs Delivery */}
          <div className="card-surface p-6">
            <h2 className="font-display text-lg font-semibold text-espresso">3. Pickup or Home Delivery</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFulfillmentType('HOME_DELIVERY')}
                className={`flex items-center gap-3 rounded-xl border p-4 text-left transition ${
                  fulfillmentType === 'HOME_DELIVERY'
                    ? 'border-burgundy bg-burgundy-soft/50 ring-1 ring-burgundy'
                    : 'border-stone-border hover:bg-parchment/50'
                }`}
              >
                <Truck className="h-5 w-5 text-burgundy" />
                <div>
                  <p className="text-sm font-semibold">Home Delivery</p>
                  <p className="text-[11px] text-espresso/60">Chilled van to doorstep</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setFulfillmentType('STORE_PICKUP')}
                className={`flex items-center gap-3 rounded-xl border p-4 text-left transition ${
                  fulfillmentType === 'STORE_PICKUP'
                    ? 'border-burgundy bg-burgundy-soft/50 ring-1 ring-burgundy'
                    : 'border-stone-border hover:bg-parchment/50'
                }`}
              >
                <Store className="h-5 w-5 text-burgundy" />
                <div>
                  <p className="text-sm font-semibold">Store Pickup</p>
                  <p className="text-[11px] text-sage font-medium">₹0 Delivery Fee</p>
                </div>
              </button>
            </div>

            {fulfillmentType === 'STORE_PICKUP' ? (
              <div className="mt-4 space-y-2.5">
                {pickupLocations.map((loc) => (
                  <label
                    key={loc.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
                      pickupLocationId === loc.id ? 'border-burgundy bg-burgundy-soft/30' : 'border-stone-border'
                    }`}
                  >
                    <input
                      type="radio"
                      name="pickup"
                      checked={pickupLocationId === loc.id}
                      onChange={() => setPickupLocationId(loc.id)}
                      className="mt-1 accent-burgundy"
                    />
                    <div className="text-sm">
                      <p className="font-semibold text-espresso">{loc.name}</p>
                      <p className="text-xs text-espresso/65">{loc.address_line}, {loc.city} ({loc.pincode})</p>
                      <p className="mt-1 text-xs text-sage">{loc.pickup_instructions}</p>
                    </div>
                  </label>
                ))}
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {addresses.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-espresso/75">Saved Delivery Addresses</p>
                    {addresses.map((addr) => (
                      <label
                        key={addr.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm ${
                          selectedAddressId === addr.id ? 'border-burgundy bg-burgundy-soft/30' : 'border-stone-border'
                        }`}
                      >
                        <input
                          type="radio"
                          name="addr"
                          checked={selectedAddressId === addr.id}
                          onChange={() => {
                            setSelectedAddressId(addr.id);
                            setPincode(addr.pincode);
                          }}
                          className="mt-1 accent-burgundy"
                        />
                        <div>
                          <p className="font-semibold">
                            {addr.label} — {addr.recipient_name}
                          </p>
                          <p className="text-xs text-espresso/65">
                            {addr.line1}, {addr.city}, {addr.state} — {addr.pincode}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-espresso/75">
                    <MapPin className="h-3.5 w-3.5 text-burgundy" /> Delivery Pincode (Try 560038, 560102, 560066)
                  </label>
                  <input
                    type="text"
                    value={pincode}
                    onChange={(e) => {
                      setPincode(e.target.value);
                      setSelectedAddressId(null);
                    }}
                    placeholder="560038"
                    className="mt-1.5 w-48 rounded-lg border border-stone-border px-3.5 py-2 text-sm tabular-nums focus:border-burgundy focus:outline-none"
                  />
                  {pricing?.delivery_zone_name && (
                    <p className="mt-1.5 text-xs font-medium text-sage">
                      ✓ Serviceable: {pricing.delivery_zone_name} — {pricing.estimated_delivery_text}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Date & Time Slot */}
          <div className="card-surface p-6">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-burgundy" />
              <h2 className="font-display text-lg font-semibold text-espresso">4. Select Date & Time Slot</h2>
            </div>
            <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
              {availableDates.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setSelectedDate(d);
                    const first = slots.find((s) => s.slot_date === d && s.is_available);
                    setSlotId(first ? first.id : null);
                  }}
                  className={`shrink-0 rounded-xl border px-4 py-2.5 text-center transition ${
                    selectedDate === d
                      ? 'border-burgundy bg-burgundy text-white'
                      : 'border-stone-border bg-white text-espresso hover:bg-parchment'
                  }`}
                >
                  <p className="text-[10px] uppercase tracking-wider opacity-80">
                    {new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short' })}
                  </p>
                  <p className="text-sm font-bold">
                    {new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                  </p>
                </button>
              ))}
            </div>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {slotsForDate.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={!s.is_available}
                  onClick={() => setSlotId(s.id)}
                  className={`rounded-xl border p-3.5 text-left transition ${
                    slotId === s.id
                      ? 'border-burgundy bg-burgundy-soft/50 ring-1 ring-burgundy'
                      : s.is_available
                      ? 'border-stone-border hover:border-brass'
                      : 'cursor-not-allowed border-stone-border/50 bg-parchment/50 opacity-50'
                  }`}
                >
                  <p className="text-sm font-semibold text-espresso">{s.label}</p>
                  <p className="mt-0.5 text-[11px] text-espresso/60">
                    {s.is_available
                      ? `${s.remaining_orders} slots • ${formatWeight(s.remaining_capacity_kg)} capacity left`
                      : 'Slot Full'}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Payment Method & Notes */}
          <div className="card-surface p-6">
            <h2 className="font-display text-lg font-semibold text-espresso">5. Payment Preference</h2>
            <div className="mt-4 space-y-2.5">
              {settings?.online_payment_enabled !== false && (
                <label className={`flex cursor-pointer items-center justify-between rounded-xl border p-3.5 ${paymentMethod === 'ONLINE' ? 'border-burgundy bg-burgundy-soft/30' : 'border-stone-border'}`}>
                  <div className="flex items-center gap-3">
                    <input type="radio" checked={paymentMethod === 'ONLINE'} onChange={() => setPaymentMethod('ONLINE')} className="accent-burgundy" />
                    <div>
                      <p className="text-sm font-semibold">Online Payment (UPI / Card / NetBanking)</p>
                      <p className="text-[11px] text-espresso/60">Verified server-side via HMAC signature</p>
                    </div>
                  </div>
                  <ShieldCheck className="h-4 w-4 text-sage" />
                </label>
              )}
              {paymentMethod === 'ONLINE' && pricing && pricing.deposit_required < pricing.grand_total && (
                <label className="ml-7 flex cursor-pointer items-center gap-2 text-xs text-espresso/80">
                  <input type="checkbox" checked={payDepositOnly} onChange={(e) => setPayDepositOnly(e.target.checked)} className="accent-burgundy" />
                  Pay only advance deposit now ({formatINR(pricing.deposit_required)}) and balance on delivery/pickup
                </label>
              )}
              {fulfillmentType === 'STORE_PICKUP' && settings?.cop_enabled !== false && (
                <label className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 ${paymentMethod === 'CASH_ON_PICKUP' ? 'border-burgundy bg-burgundy-soft/30' : 'border-stone-border'}`}>
                  <input type="radio" checked={paymentMethod === 'CASH_ON_PICKUP'} onChange={() => setPaymentMethod('CASH_ON_PICKUP')} className="accent-burgundy" />
                  <div>
                    <p className="text-sm font-semibold">Cash / UPI on Store Pickup</p>
                    <p className="text-[11px] text-espresso/60">Reserve your slot now, pay at pickup counter</p>
                  </div>
                </label>
              )}
              {fulfillmentType === 'HOME_DELIVERY' && settings?.cod_enabled !== false && (
                <label className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 ${paymentMethod === 'CASH_ON_DELIVERY' ? 'border-burgundy bg-burgundy-soft/30' : 'border-stone-border'}`}>
                  <input type="radio" checked={paymentMethod === 'CASH_ON_DELIVERY'} onChange={() => setPaymentMethod('CASH_ON_DELIVERY')} className="accent-burgundy" />
                  <div>
                    <p className="text-sm font-semibold">Cash on Delivery</p>
                    <p className="text-[11px] text-espresso/60">Pay at doorstep after checking sealed package</p>
                  </div>
                </label>
              )}
            </div>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional delivery note or gate instructions..."
              className="mt-4 w-full rounded-xl border border-stone-border px-3.5 py-2 text-sm focus:border-burgundy focus:outline-none"
            />
          </div>
        </div>

        {/* Right Sticky Price Summary */}
        <div className="lg:col-span-5">
          <div className="card-surface sticky top-24 p-6">
            <h2 className="font-display text-xl font-semibold text-espresso">Transparent Price Breakdown</h2>
            <p className="mt-0.5 text-xs text-espresso/55">
              Live server calculation — zero hidden charges
            </p>

            {/* Promo Input */}
            <div className="mt-5 flex gap-2">
              <div className="relative flex-1">
                <Tag className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-espresso/40" />
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="Promo code (e.g. EIDEARLY10)"
                  className="w-full rounded-lg border border-stone-border py-2 pl-9 pr-3 text-xs font-semibold uppercase tracking-wider focus:border-burgundy focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setAppliedPromo(promoInput.trim())}
                className="btn-secondary px-4 py-2 text-xs"
              >
                Apply
              </button>
            </div>
            {appliedPromo && pricing?.applied_promo_code && (
              <p className="mt-1.5 text-xs font-medium text-sage">
                ✓ Applied promo {pricing.applied_promo_code}
                <button
                  type="button"
                  onClick={() => { setAppliedPromo(''); setPromoInput(''); }}
                  className="ml-2 underline text-espresso/60"
                >
                  Remove
                </button>
              </p>
            )}

            {priceError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{priceError}</span>
              </div>
            )}

            {calculating && !pricing ? (
              <div className="py-12 text-center text-sm text-espresso/50">
                <Loader2 className="mx-auto h-5 w-5 animate-spin" />
              </div>
            ) : pricing ? (
              <div className="mt-5 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-espresso/70">Meat Subtotal ({formatWeight(pricing.total_weight_kg)})</span>
                  <span className="font-semibold tabular-nums">{formatINR(pricing.meat_subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-espresso/70">Preparation & Cutting Charges</span>
                  <span className="font-semibold tabular-nums">{formatINR(pricing.preparation_total)}</span>
                </div>
                {Number(pricing.service_charge) > 0 && (
                  <div className="flex justify-between">
                    <span className="text-espresso/70">{settings?.service_charge_label || 'Service Charge'}</span>
                    <span className="font-semibold tabular-nums">{formatINR(pricing.service_charge)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-espresso/70">Delivery Charges</span>
                  <span className={`font-semibold tabular-nums ${Number(pricing.delivery_charge) === 0 ? 'text-sage' : ''}`}>
                    {Number(pricing.delivery_charge) === 0 ? 'FREE' : formatINR(pricing.delivery_charge)}
                  </span>
                </div>
                {Number(pricing.discount_amount) > 0 && (
                  <div className="flex justify-between text-sage">
                    <span>Festival Promo Discount</span>
                    <span className="font-semibold tabular-nums">−{formatINR(pricing.discount_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-espresso/70">Taxes {pricing.tax_inclusive ? '(Included)' : '(GST)'}</span>
                  <span className="font-semibold tabular-nums">{formatINR(pricing.tax_amount)}</span>
                </div>
                <div className="flex justify-between border-t border-stone-border pt-3.5 text-lg font-bold text-espresso">
                  <span>Final Total</span>
                  <span className="tabular-nums">{formatINR(pricing.grand_total)}</span>
                </div>
                {paymentMethod === 'ONLINE' && payDepositOnly && (
                  <div className="flex justify-between rounded-lg bg-brass-soft px-3 py-2 text-xs font-semibold text-espresso">
                    <span>Due Now (Advance Deposit)</span>
                    <span className="tabular-nums">{formatINR(pricing.deposit_required)}</span>
                  </div>
                )}
              </div>
            ) : null}

            {submitError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {submitError}
              </div>
            )}

            <button
              type="button"
              disabled={submitting || !pricing || !!priceError}
              onClick={handlePlaceOrder}
              className="btn-primary mt-6 w-full py-3.5 text-base"
            >
              {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
              {user
                ? paymentMethod === 'ONLINE'
                  ? `Confirm & Pay ${formatINR(payDepositOnly && pricing ? pricing.deposit_required : pricing?.grand_total || 0)}`
                  : 'Confirm Pre-Booking'
                : 'Sign In to Confirm Booking'}
            </button>

            <p className="mt-3 text-center text-[11px] text-espresso/50">
              Stock & butcher slot are atomically locked when your order is confirmed.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
