import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ShieldAlert } from 'lucide-react';
import { formatINR, formatWeight, resolveMediaUrl } from '../lib/api';
import type { Product } from '../types/api';

export const ProductCard: React.FC<{ product: Product }> = ({ product }) => {
  return (
    <Link
      to={`/products/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-stone-border bg-white transition hover:-translate-y-0.5 hover:border-brass/60 hover:shadow-lg"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-parchment">
        <img
          src={resolveMediaUrl(product.primary_image_url)}
          alt={product.name}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          loading="lazy"
        />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.is_festival_special && (
            <span className="rounded-full bg-burgundy px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
              Festival Reserve
            </span>
          )}
          {product.is_low_stock && product.is_available && (
            <span className="rounded-full bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
              Limited Stock
            </span>
          )}
        </div>
        {!product.is_available && (
          <div className="absolute inset-0 flex items-center justify-center bg-espresso/55">
            <span className="rounded-full bg-white px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-espresso">
              Sold Out
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-espresso/50">
          <span>{product.category_name}</span>
          <span>Min {formatWeight(product.min_qty_kg)}</span>
        </div>

        <h3 className="mt-1.5 font-display text-lg font-semibold leading-snug text-espresso group-hover:text-burgundy">
          {product.name}
        </h3>

        <p className="mt-2 line-clamp-2 text-sm text-espresso/65">
          {product.short_description || product.description}
        </p>

        {product.requires_legal_permit && (
          <div className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-amber-800">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>Regional legal availability applies</span>
          </div>
        )}

        <div className="mt-auto flex items-end justify-between border-t border-stone-border/60 pt-4">
          <div>
            <p className="text-xl font-bold text-espresso tabular-nums">
              {formatINR(product.price_per_kg)}
              <span className="text-xs font-medium text-espresso/55"> / kg</span>
            </p>
            <p className="text-[11px] text-sage font-medium">
              {product.preparation_options.length} cutting styles available
            </p>
          </div>
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-parchment text-espresso transition group-hover:bg-burgundy group-hover:text-white">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>
      </div>
    </Link>
  );
};
