import { useMemo, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import {
  CATALOG,
  CATEGORIES,
  formatCurrency,
  getRecommendedQty,
  type CatalogItem,
  type CategoryId,
  type DietaryTag,
  type PriceTier,
} from '../data/catalog';
import type { BagLine } from '../lib/agent';
import { SafeImage } from './SafeImage';

interface CatalogViewProps {
  guestCount: number;
  bag: BagLine[];
  initialCategory?: CategoryId | 'all';
  onAddToBag: (itemId: string, quantity: number) => void;
  onInspectItem: (item: CatalogItem) => void;
}

export function CatalogView({
  guestCount,
  bag,
  initialCategory = 'all',
  onAddToBag,
  onInspectItem,
}: CatalogViewProps) {
  const [category, setCategory] = useState<CategoryId | 'all'>(initialCategory);
  const [tier, setTier] = useState<PriceTier | 'all'>('all');
  const [dietary, setDietary] = useState<DietaryTag | 'all'>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');

  const bagMap = useMemo(() => new Map(bag.map((b) => [b.itemId, b.quantity])), [bag]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = CATALOG.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (tier !== 'all' && item.tier !== tier) return false;
      if (dietary !== 'all' && !item.dietary.includes(dietary)) return false;
      if (
        q &&
        !`${item.name} ${item.brand} ${item.description} ${item.category} ${item.themes.join(' ')}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sort === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sort === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [category, tier, dietary, query, sort]);

  const resetFilters = () => {
    setCategory('all');
    setTier('all');
    setDietary('all');
    setQuery('');
    setSort('featured');
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E7E5] pb-6 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-3xl font-normal tracking-tight text-[#111827]">
            Built-in party catalog
          </h1>
          <p className="mt-1.5 text-sm text-[#4B5563]">
            {CATALOG.length} curated items across tableware, decor, food, drinks, and favors. Quantities auto-scale for {guestCount} guests.
          </p>
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search plates, candles, vegan..."
            className="w-full rounded-lg border border-[#D4D8D4] bg-white py-2 pr-8 pl-9 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#143D36] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#143D36]/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#6B7280] hover:text-[#111827]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Filter Toolbar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EFF1EF] p-1">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              category === 'all' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            All ({CATALOG.length})
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === cat.id ? 'bg-white text-[#111827] shadow-sm' : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {cat.shortLabel}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by price tier"
            value={tier}
            onChange={(e) => setTier(e.target.value as PriceTier | 'all')}
            className="rounded-lg border border-[#D4D8D4] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] focus:border-[#143D36] focus:outline-none"
          >
            <option value="all">All tiers</option>
            <option value="essential">Essential (value)</option>
            <option value="signature">Signature</option>
            <option value="reserve">Reserve (elevated)</option>
          </select>

          <select
            aria-label="Filter by dietary tag"
            value={dietary}
            onChange={(e) => setDietary(e.target.value as DietaryTag | 'all')}
            className="rounded-lg border border-[#D4D8D4] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] focus:border-[#143D36] focus:outline-none"
          >
            <option value="all">All dietary</option>
            <option value="vegan">Vegan</option>
            <option value="gluten-free">Gluten-free</option>
            <option value="non-alcoholic">Non-alcoholic</option>
            <option value="kid-friendly">Kid-friendly</option>
          </select>

          <select
            aria-label="Sort catalog"
            value={sort}
            onChange={(e) => setSort(e.target.value as 'featured' | 'price-asc' | 'price-desc')}
            className="rounded-lg border border-[#D4D8D4] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] focus:border-[#143D36] focus:outline-none"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price-asc">Price: Low to high</option>
            <option value="price-desc">Price: High to low</option>
          </select>
        </div>
      </div>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E5E7E5] bg-white px-6 py-16 text-center">
          <p className="font-display text-xl text-[#111827]">No matching items found</p>
          <p className="mt-1.5 text-sm text-[#6B7280]">
            Try clearing a dietary filter or searching with broader terms.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 rounded-lg bg-[#143D36] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0E2C27]"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const qtyInBag = bagMap.get(item.id) ?? 0;
            const recommended = getRecommendedQty(item, guestCount);
            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#E5E7E5] bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => onInspectItem(item)}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-[#ECEEEA] text-left"
                >
                  <SafeImage
                    src={item.image}
                    alt={item.name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    fallbackTone={item.accentTone}
                  />
                </button>

                <div className="flex flex-1 flex-col p-5">
                  <p className="text-xs text-[#6B7280]">
                    {item.brand} · {item.tier}
                    {item.dietary.length > 0 ? ` · ${item.dietary[0]}` : ''}
                  </p>

                  <button
                    type="button"
                    onClick={() => onInspectItem(item)}
                    className="mt-1 text-left text-base font-semibold leading-snug text-[#111827] hover:underline"
                  >
                    {item.name}
                  </button>

                  <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#4B5563]">
                    {item.description}
                  </p>

                  <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                    <div>
                      <p className="font-mono text-base font-medium tabular-nums text-[#111827]">
                        {formatCurrency(item.price)}
                      </p>
                      <p className="text-xs text-[#6B7280]">
                        {item.unitLabel} · Rec: ×{recommended}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onAddToBag(item.id, recommended)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        qtyInBag > 0
                          ? 'border border-[#143D36] bg-[#E9F0EE] text-[#0E2C27] hover:bg-[#143D36] hover:text-white'
                          : 'bg-[#143D36] text-white hover:bg-[#0E2C27]'
                      }`}
                    >
                      {qtyInBag > 0 ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          In bag ({qtyInBag})
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          Add ×{recommended}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
