import { Check, Plus, X } from 'lucide-react';
import {
  formatCurrency,
  getRecommendedQty,
  type CatalogItem,
} from '../data/catalog';
import { getSwapAlternatives } from '../lib/agent';
import { SafeImage } from './SafeImage';

interface ProductModalProps {
  item: CatalogItem | null;
  guestCount: number;
  qtyInBag: number;
  onClose: () => void;
  onAddToBag: (itemId: string, quantity: number) => void;
  onSelectItem: (item: CatalogItem) => void;
}

export function ProductModal({
  item,
  guestCount,
  qtyInBag,
  onClose,
  onAddToBag,
  onSelectItem,
}: ProductModalProps) {
  if (!item) return null;

  const recommended = getRecommendedQty(item, guestCount);
  const alternatives = getSwapAlternatives(item);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close product detail"
        className="absolute inset-0 bg-[#111827]/45 backdrop-blur-[1px]"
      />

      <div className="relative z-10 grid w-full max-w-3xl grid-cols-1 overflow-hidden rounded-xl bg-white shadow-2xl md:grid-cols-12">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-3 right-3 z-20 rounded-full bg-white/90 p-1.5 text-[#374151] shadow-sm hover:bg-white hover:text-[#111827]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="aspect-[4/3] bg-[#ECEEEA] md:col-span-6 md:aspect-auto">
          <SafeImage
            src={item.image}
            alt={item.name}
            className="h-full w-full object-cover"
            fallbackTone={item.accentTone}
          />
        </div>

        <div className="flex flex-col p-6 md:col-span-6 md:p-7">
          <p className="text-xs text-[#6B7280]">
            {item.brand} · {item.tier} · {item.sku}
          </p>
          <h2 className="mt-1 font-display text-2xl font-normal leading-snug text-[#111827]">
            {item.name}
          </h2>
          <p className="mt-2 font-mono text-lg font-medium tabular-nums text-[#111827]">
            {formatCurrency(item.price)}
            <span className="ml-2 font-sans text-xs font-normal text-[#6B7280]">
              {item.unitLabel}
            </span>
          </p>

          <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
            {item.description}
          </p>

          <ul className="mt-4 space-y-1.5 text-sm text-[#374151]">
            {item.highlights.map((h) => (
              <li key={h} className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-[#143D36]" />
                <span>{h}</span>
              </li>
            ))}
          </ul>

          <div className="mt-5 rounded-lg border border-[#E5E7E5] bg-[#FAFAFA] px-3.5 py-2.5 text-xs text-[#4B5563]">
            Recommended for <span className="font-mono font-medium text-[#111827]">{guestCount}</span> guests:{' '}
            <span className="font-mono font-medium text-[#111827]">{recommended} pack{recommended > 1 ? 's' : ''}</span>{' '}
            ({formatCurrency(item.price * recommended)} total). Ships in {item.leadDays} business day{item.leadDays > 1 ? 's' : ''}.
          </div>

          <button
            type="button"
            onClick={() => {
              onAddToBag(item.id, recommended);
              onClose();
            }}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#143D36] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0E2C27]"
          >
            <Plus className="h-4 w-4" />
            {qtyInBag > 0
              ? `Add ${recommended} more (currently ${qtyInBag} in bag)`
              : `Add ${recommended} pack${recommended > 1 ? 's' : ''} — ${formatCurrency(item.price * recommended)}`}
          </button>

          {alternatives.length > 0 && (
            <div className="mt-5 border-t border-[#E5E7E5] pt-4">
              <p className="text-xs font-medium text-[#6B7280]">Compare alternatives</p>
              <div className="mt-2 space-y-1.5">
                {alternatives.map((alt) => (
                  <button
                    key={alt.id}
                    type="button"
                    onClick={() => onSelectItem(alt)}
                    className="flex w-full items-center justify-between gap-2 rounded-md border border-[#E5E7E5] px-3 py-1.5 text-left text-xs hover:border-[#143D36]"
                  >
                    <span className="truncate font-medium text-[#111827]">
                      {alt.name} · {alt.tier}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-[#4B5563]">
                      {formatCurrency(alt.price)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
