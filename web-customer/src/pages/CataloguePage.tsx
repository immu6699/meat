import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { apiRequest } from '../lib/api';
import type { Category, Product } from '../types/api';

export const CataloguePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCat = searchParams.get('category') || '';
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [specialOnly, setSpecialOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<Category[]>('/catalog/categories').then(setCategories);
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (activeCat) params.set('category', activeCat);
    if (search.trim()) params.set('search', search.trim());
    if (specialOnly) params.set('festival_special', 'true');
    apiRequest<Product[]>(`/catalog/products?${params.toString()}`)
      .then(setProducts)
      .finally(() => setLoading(false));
  }, [activeCat, search, specialOnly]);

  const setCat = (slug: string) => {
    if (slug) searchParams.set('category', slug);
    else searchParams.delete('category');
    setSearchParams(searchParams);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-burgundy">
            Fresh Dressed Catalogue
          </p>
          <h1 className="mt-1 font-display text-4xl font-semibold text-espresso">
            Meats & Specialty Cuts
          </h1>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-espresso/40" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search biryani cut, chicken, seer fish..."
            className="w-full rounded-xl border border-stone-border bg-white py-2.5 pl-10 pr-4 text-sm focus:border-burgundy focus:outline-none focus:ring-2 focus:ring-burgundy/15"
          />
        </div>
      </div>

      {/* Filters */}
      <div className="mt-8 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setCat('')}
          className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
            !activeCat ? 'bg-espresso text-white' : 'border border-stone-border bg-white text-espresso/75 hover:bg-parchment'
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCat(cat.slug)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
              activeCat === cat.slug
                ? 'bg-espresso text-white'
                : 'border border-stone-border bg-white text-espresso/75 hover:bg-parchment'
            }`}
          >
            {cat.name}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setSpecialOnly((v) => !v)}
          className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
            specialOnly
              ? 'bg-burgundy text-white'
              : 'border border-burgundy/30 bg-burgundy-soft text-burgundy'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" /> Festival Specials
        </button>
      </div>

      {loading ? (
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-96 animate-pulse rounded-2xl bg-parchment" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="mt-16 rounded-2xl border border-dashed border-stone-border bg-white p-12 text-center">
          <SlidersHorizontal className="mx-auto h-8 w-8 text-espresso/30" />
          <p className="mt-3 font-display text-xl text-espresso">No matching cuts found</p>
          <p className="mt-1 text-sm text-espresso/60">Try clearing your search or selecting another category.</p>
          <button type="button" onClick={() => { setSearch(''); setSpecialOnly(false); setCat(''); }} className="btn-secondary mt-5">
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((prod) => (
            <ProductCard key={prod.id} product={prod} />
          ))}
        </div>
      )}
    </div>
  );
};
