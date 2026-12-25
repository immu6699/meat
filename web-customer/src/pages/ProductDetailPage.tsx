import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Minus,
  Plus,
  Scissors,
  ShieldAlert,
  ShoppingBag,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { apiRequest, formatINR, formatPrepCharge, formatWeight, resolveMediaUrl } from '../lib/api';
import type { PrepOption, Product } from '../types/api';

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { addItem } = useCart();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [selectedPrep, setSelectedPrep] = useState<PrepOption | null>(null);
  const [instructions, setInstructions] = useState('');
  const [added, setAdded] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiRequest<Product>(`/catalog/products/${slug}`)
      .then((p) => {
        setProduct(p);
        setQty(Math.max(Number(p.min_qty_kg), 1));
        const def = p.preparation_options.find((o) => o.is_default) || p.preparation_options[0] || null;
        setSelectedPrep(def);
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));
  }, [slug]);

  const prepChargePreview = useMemo(() => {
    if (!selectedPrep) return 0;
    const amt = Number(selectedPrep.charge_amount);
    if (selectedPrep.charge_type === 'PER_KG') return amt * qty;
    if (selectedPrep.charge_type === 'TIERED') {
      const th = Number(selectedPrep.tier_threshold_kg) || 2;
      if (qty <= th) return amt;
      const extra = Math.ceil((qty - th) / th);
      return amt + amt * 0.5 * extra;
    }
    return amt;
  }, [selectedPrep, qty]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="h-[520px] animate-pulse rounded-2xl bg-parchment" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-24 text-center">
        <h1 className="font-display text-3xl text-espresso">Product not found</h1>
        <Link to="/catalogue" className="btn-primary mt-6">Back to Catalogue</Link>
      </div>
    );
  }

  const step = Number(product.step_qty_kg) || 0.25;
  const minQty = Number(product.min_qty_kg);
  const maxQty = Math.min(Number(product.max_qty_kg), Number(product.available_qty_kg) || Number(product.max_qty_kg));
  const meatSubtotal = Number(product.price_per_kg) * qty;
  const estTax = ((meatSubtotal + prepChargePreview) * Number(product.tax_rate_pct)) / 100;

  const handleAdd = () => {
    addItem(product, qty, selectedPrep, instructions);
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Link to="/catalogue" className="inline-flex items-center gap-2 text-sm font-medium text-espresso/65 hover:text-espresso">
        <ArrowLeft className="h-4 w-4" /> Back to Catalogue
      </Link>

      <div className="mt-6 grid gap-10 lg:grid-cols-12">
        {/* Image Column */}
        <div className="lg:col-span-6">
          <div className="overflow-hidden rounded-2xl border border-stone-border bg-parchment">
            <img
              src={resolveMediaUrl(product.primary_image_url)}
              alt={product.name}
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-border bg-white px-4 py-3 text-xs text-espresso/75">
            <span>{product.origin_label || 'Farm Verified • Fresh Chilled'}</span>
            <span className="font-semibold text-sage">
              {formatWeight(product.available_qty_kg)} available to reserve
            </span>
          </div>
          {product.requires_legal_permit && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Regional Legal Compliance</p>
                <p className="mt-0.5">
                  This product can only be fulfilled in legally permitted states:{' '}
                  <strong>{product.permitted_regions.join(', ')}</strong>. Validated automatically at checkout.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Configuration Column */}
        <div className="lg:col-span-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-burgundy">
            {product.category_name} • SKU {product.sku}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-espresso sm:text-4xl">
            {product.name}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-espresso/70">{product.description}</p>

          <div className="mt-5 flex items-baseline gap-2 border-b border-stone-border pb-5">
            <span className="text-3xl font-bold text-espresso tabular-nums">
              {formatINR(product.price_per_kg)}
            </span>
            <span className="text-sm text-espresso/55">/ kg (excl. prep & delivery)</span>
            {Number(product.tax_rate_pct) > 0 && (
              <span className="ml-auto rounded-full bg-parchment px-2.5 py-1 text-[11px] font-semibold text-espresso/70">
                Tax: {product.tax_rate_pct}%
              </span>
            )}
          </div>

          {/* Quantity Stepper */}
          <div className="mt-6">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-espresso">Select Quantity</label>
              <span className="text-xs text-espresso/55">
                Min {formatWeight(minQty)} • Max {formatWeight(maxQty)}
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center rounded-xl border border-stone-border bg-white">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(minQty, Number((q - step).toFixed(3))))}
                  className="p-3 text-espresso/70 hover:text-espresso"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-[84px] text-center text-base font-bold tabular-nums">
                  {formatWeight(qty)}
                </span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(maxQty, Number((q + step).toFixed(3))))}
                  className="p-3 text-espresso/70 hover:text-espresso"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0.5, 1, 2, 3, 5].filter((v) => v >= minQty && v <= maxQty).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setQty(preset)}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      qty === preset
                        ? 'bg-espresso text-white'
                        : 'border border-stone-border bg-white text-espresso/75 hover:bg-parchment'
                    }`}
                  >
                    {formatWeight(preset)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Preparation & Cutting Options */}
          {product.preparation_options.length > 0 && (
            <div className="mt-7">
              <div className="flex items-center gap-2">
                <Scissors className="h-4 w-4 text-burgundy" />
                <label className="text-sm font-semibold text-espresso">
                  Choose Preparation & Cutting Style
                </label>
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {product.preparation_options.map((opt) => {
                  const active = selectedPrep?.id === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedPrep(opt)}
                      className={`flex flex-col rounded-xl border p-3.5 text-left transition ${
                        active
                          ? 'border-burgundy bg-burgundy-soft/50 ring-1 ring-burgundy'
                          : 'border-stone-border bg-white hover:border-brass'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-espresso">{opt.name}</span>
                        <span className="shrink-0 text-xs font-bold text-burgundy tabular-nums">
                          {formatPrepCharge(opt.charge_type, opt.charge_amount)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-espresso/60">{opt.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom Cutting Instructions */}
          <div className="mt-5">
            <label className="block text-xs font-semibold text-espresso/75">
              Custom Cutting / Packing Instructions (Optional)
            </label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g. Keep fat trimmed medium, pack into two 1 kg pouches, retain liver separately..."
              className="mt-1.5 w-full rounded-xl border border-stone-border bg-white px-3.5 py-2.5 text-sm focus:border-burgundy focus:outline-none"
            />
          </div>

          {/* Itemized Estimate */}
          <div className="mt-6 rounded-2xl border border-stone-border bg-parchment/60 p-5 text-sm">
            <div className="flex justify-between py-1">
              <span className="text-espresso/70">
                Meat ({formatWeight(qty)} × {formatINR(product.price_per_kg)})
              </span>
              <span className="font-semibold tabular-nums">{formatINR(meatSubtotal)}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-espresso/70">
                Preparation ({selectedPrep?.name || 'Standard'})
              </span>
              <span className="font-semibold tabular-nums">{formatINR(prepChargePreview)}</span>
            </div>
            {estTax > 0 && (
              <div className="flex justify-between py-1">
                <span className="text-espresso/70">Estimated Tax ({product.tax_rate_pct}%)</span>
                <span className="font-semibold tabular-nums">{formatINR(estTax)}</span>
              </div>
            )}
            <div className="mt-2 flex justify-between border-t border-stone-border pt-2.5 text-base font-bold text-espresso">
              <span>Item Estimate</span>
              <span className="tabular-nums">{formatINR(meatSubtotal + prepChargePreview + estTax)}</span>
            </div>
            <p className="mt-1 text-[11px] text-espresso/55">
              Final total including cold-chain packaging, delivery charges, and festival promo is
              verified server-side at checkout.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!product.is_available}
              onClick={handleAdd}
              className="btn-primary flex-1 py-3 text-base"
            >
              {added ? <Check className="h-5 w-5" /> : <ShoppingBag className="h-5 w-5" />}
              {added ? 'Added to Basket!' : 'Add to Booking Basket'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (product.is_available) addItem(product, qty, selectedPrep, instructions);
                navigate('/checkout');
              }}
              disabled={!product.is_available}
              className="btn-secondary px-6 py-3"
            >
              Proceed to Checkout
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
