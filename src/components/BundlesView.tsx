import { ArrowRight, Check } from 'lucide-react';
import {
  PARTY_BUNDLES,
  formatCurrency,
  getRecommendedQty,
  type CatalogItem,
  type PartyBundle,
} from '../data/catalog';
import { getCatalogItem } from '../lib/agent';
import { SafeImage } from './SafeImage';

interface BundlesViewProps {
  guestCount: number;
  onApplyBundle: (bundle: PartyBundle) => void;
  onInspectItem: (item: CatalogItem) => void;
}

export function BundlesView({ guestCount, onApplyBundle, onInspectItem }: BundlesViewProps) {
  return (
    <div className="space-y-8 pb-16">
      <div className="border-b border-[#E5E7E5] pb-6">
        <h1 className="font-display text-3xl font-normal tracking-tight text-[#111827]">
          Curated party bundles
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#4B5563]">
          Complete hosting setups matched by palette, tableware, lighting, and food. Each bundle automatically scales pack quantities to your current count of {guestCount} guests.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {PARTY_BUNDLES.map((bundle) => {
          const items = bundle.itemIds
            .map((id) => getCatalogItem(id))
            .filter((item): item is CatalogItem => Boolean(item));

          const rawTotal = items.reduce(
            (sum, item) => sum + item.price * getRecommendedQty(item, guestCount),
            0
          );
          const discounted = Math.round(rawTotal * (1 - bundle.discountPercent / 100));
          const savings = rawTotal - discounted;

          return (
            <article
              key={bundle.id}
              className="flex flex-col overflow-hidden rounded-xl border border-[#E5E7E5] bg-white"
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#ECEEEA]">
                <SafeImage
                  src={bundle.image}
                  alt={bundle.name}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex flex-1 flex-col p-6">
                <p className="text-xs font-medium text-[#6B7280]">
                  {bundle.subtitle} · Designed for ~{bundle.recommendedGuests} guests · Save {bundle.discountPercent}%
                </p>
                <h2 className="mt-1 font-display text-2xl font-normal text-[#111827]">
                  {bundle.name}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                  {bundle.description}
                </p>

                <div className="mt-5 border-t border-[#E5E7E5] pt-4">
                  <p className="text-xs font-medium text-[#4B5563]">
                    Included ({items.length} products scaled for {guestCount} guests)
                  </p>
                  <ul className="mt-2.5 divide-y divide-[#F1F2F1] text-sm">
                    {items.map((item) => {
                      const qty = getRecommendedQty(item, guestCount);
                      return (
                        <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                          <button
                            type="button"
                            onClick={() => onInspectItem(item)}
                            className="flex items-center gap-2 truncate text-left text-[#1F2937] hover:underline"
                          >
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#143D36]" />
                            <span className="truncate">{item.name}</span>
                          </button>
                          <span className="shrink-0 font-mono text-xs tabular-nums text-[#6B7280]">
                            ×{qty} · {formatCurrency(item.price * qty)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-[#E5E7E5] pt-5">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-xl font-medium tabular-nums text-[#111827]">
                        {formatCurrency(discounted)}
                      </span>
                      <span className="font-mono text-sm tabular-nums text-[#9CA3AF] line-through">
                        {formatCurrency(rawTotal)}
                      </span>
                    </div>
                    <p className="text-xs text-[#143D36]">
                      Saves {formatCurrency(savings)} · {formatCurrency(discounted / Math.max(1, guestCount))} / guest
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onApplyBundle(bundle)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#143D36] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0E2C27] whitespace-nowrap shrink-0"
                  >
                    Add bundle to bag
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
