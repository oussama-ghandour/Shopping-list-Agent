import { useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Minus,
  Package,
  Plus,
  Scale,
  Trash2,
} from 'lucide-react';
import {
  CATALOG,
  CATEGORIES,
  formatCurrency,
  getRecommendedQty,
  type CatalogItem,
  type CategoryId,
} from '../data/catalog';
import {
  calculateBagSubtotal,
  getMissingCategories,
  getSwapAlternatives,
  resolveBagLine,
  type BagLine,
  type CustomBagItem,
  type EventBrief,
  type ResolvedBagLine,
} from '../lib/agent';
import { SafeImage } from './SafeImage';

interface ReviewStepProps {
  brief: EventBrief;
  bag: BagLine[];
  bundleDiscountAmount: number;
  bundleDiscountLabel: string | null;
  autoScaleGuests: boolean;
  onToggleAutoScaleGuests: (enabled: boolean) => void;
  onUpdateBudget: (budget: number) => void;
  onUpdateQty: (itemId: string, quantity: number) => void;
  onUpdateCustomPrice: (itemId: string, unitPrice: number) => void;
  onAddCustomItem: (item: CustomBagItem, quantity: number) => void;
  onSwapItem: (oldItemId: string, newItemId: string) => void;
  onAddToBag: (itemId: string, quantity: number) => void;
  onAutoFitBudget: () => void;
  onRescaleAllToGuests: () => void;
  onInspectItem: (item: CatalogItem) => void;
  onBackToDefine: () => void;
  onProceedToCheckout: () => void;
}

const FREE_DELIVERY_THRESHOLD = 250;

export function ReviewStep({
  brief,
  bag,
  bundleDiscountAmount,
  bundleDiscountLabel,
  autoScaleGuests,
  onToggleAutoScaleGuests,
  onUpdateBudget,
  onUpdateQty,
  onUpdateCustomPrice,
  onAddCustomItem,
  onSwapItem,
  onAddToBag,
  onAutoFitBudget,
  onRescaleAllToGuests,
  onInspectItem,
  onBackToDefine,
  onProceedToCheckout,
}: ReviewStepProps) {
  const [swappingId, setSwappingId] = useState<string | null>(null);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<CategoryId>('food');
  const [customQty, setCustomQty] = useState(1);
  const [customPrice, setCustomPrice] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const subtotal = calculateBagSubtotal(bag);
  const netSubtotal = Math.max(0, subtotal - bundleDiscountAmount);
  const estDelivery = netSubtotal === 0 || netSubtotal >= FREE_DELIVERY_THRESHOLD ? 0 : 18;
  const estTotalWithDelivery = netSubtotal + estDelivery;
  const remaining = brief.budget - netSubtotal;
  const pct = Math.min(100, Math.round((netSubtotal / Math.max(1, brief.budget)) * 100));
  const perGuest = netSubtotal / Math.max(1, brief.guestCount);
  const missingCategories = getMissingCategories(bag);

  const grouped = CATEGORIES.map((cat) => ({
    ...cat,
    entries: bag
      .map((line) => resolveBagLine(line))
      .filter((entry): entry is ResolvedBagLine => Boolean(entry && entry.category === cat.id)),
  })).filter((g) => g.entries.length > 0);

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    const parsedPrice = Number(customPrice);
    if (!trimmed) {
      setCustomError('Enter an item name to add it to your shopping list.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setCustomError('Enter a valid unit price (0 or higher).');
      return;
    }
    setCustomError(null);
    onAddCustomItem(
      {
        name: trimmed,
        category: customCategory,
        unitPrice: Math.round(parsedPrice * 100) / 100,
        unitLabel: 'Custom unit',
      },
      Math.max(1, Math.round(customQty) || 1)
    );
    setCustomName('');
    setCustomPrice('');
    setCustomQty(1);
  };

  return (
    <div className="space-y-8">
      {/* Live Budget Alignment & Control Panel */}
      <section className="rounded-xl border border-[#E5E7E5] bg-white p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div>
            <p className="text-xs font-medium text-[#6B7280]">
              Step 2 · Live shopping list &amp; budget recalculation
            </p>
            <h2 className="mt-1 font-display text-2xl font-normal text-[#111827]">
              Review your CymbalMart shopping list
            </h2>
            <p className="mt-1 text-sm text-[#4B5563]">
              Edit quantities, swap options, adjust your target budget, or add custom items — every total updates immediately.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onRescaleAllToGuests}
              className="rounded-lg border border-[#D4D8D4] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F4F6F4] whitespace-nowrap"
            >
              Rescale for {brief.guestCount} guests
            </button>
            {remaining < 0 && (
              <button
                type="button"
                onClick={onAutoFitBudget}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#9A7B3E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#826630] whitespace-nowrap"
              >
                <Scale className="h-3.5 w-3.5" />
                Auto-fit to {formatCurrency(brief.budget)}
              </button>
            )}
          </div>
        </div>

        {/* Editable Target Budget + Progress Bar + Totals */}
        <div className="mt-6 grid grid-cols-1 gap-6 border-t border-[#E5E7E5] pt-5 lg:grid-cols-12 lg:items-center">
          <div className="space-y-3 lg:col-span-6">
            <div className="flex items-baseline justify-between text-xs">
              <span
                className={`font-medium ${
                  remaining >= 0 ? 'text-[#143D36]' : 'text-[#991B1B]'
                }`}
              >
                {remaining >= 0
                  ? `On target · ${formatCurrency(remaining)} headroom left`
                  : `Over budget by ${formatCurrency(Math.abs(remaining))}`}
              </span>
              <span className="font-mono tabular-nums text-[#4B5563]">
                {pct}% of {formatCurrency(brief.budget)}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#ECEEED]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  remaining >= 0 ? 'bg-[#143D36]' : 'bg-[#B91C1C]'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B7280]">
              <span>
                {estDelivery === 0 && netSubtotal > 0
                  ? `Qualifies for free delivery (over ${formatCurrency(FREE_DELIVERY_THRESHOLD)})`
                  : netSubtotal > 0
                    ? `Add ${formatCurrency(FREE_DELIVERY_THRESHOLD - netSubtotal)} for free delivery (pickup is always free)`
                    : 'Add items to calculate delivery estimate'}
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#374151]">
                <input
                  type="checkbox"
                  checked={autoScaleGuests}
                  onChange={(e) => onToggleAutoScaleGuests(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[#C7CDC7] accent-[#143D36]"
                />
                Auto-scale on guest change
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:col-span-6">
            <div className="rounded-lg border border-[#E5E7E5] bg-[#FAFAFA] px-3 py-2.5">
              <p className="text-[11px] text-[#6B7280]">Target budget</p>
              <div className="mt-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onUpdateBudget(Math.max(60, brief.budget - 25))}
                  aria-label="Decrease target budget by $25"
                  className="rounded px-1 text-xs font-medium text-[#4B5563] hover:bg-[#E5E7E5]"
                >
                  −
                </button>
                <input
                  type="number"
                  min={60}
                  max={10000}
                  step={10}
                  aria-label="Target budget in dollars"
                  value={brief.budget}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0) onUpdateBudget(Math.min(10000, Math.round(v)));
                  }}
                  className="w-16 bg-transparent text-center font-mono text-sm font-medium tabular-nums text-[#111827] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => onUpdateBudget(Math.min(10000, brief.budget + 25))}
                  aria-label="Increase target budget by $25"
                  className="rounded px-1 text-xs font-medium text-[#4B5563] hover:bg-[#E5E7E5]"
                >
                  +
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-[#E5E7E5] bg-[#FAFAFA] px-3 py-2.5">
              <p className="text-[11px] text-[#6B7280]">List subtotal</p>
              <p className="mt-1 font-mono text-base font-medium tabular-nums text-[#111827]">
                {formatCurrency(netSubtotal)}
              </p>
            </div>

            <div className="rounded-lg border border-[#E5E7E5] bg-[#FAFAFA] px-3 py-2.5">
              <p className="text-[11px] text-[#6B7280]">With delivery</p>
              <p className="mt-1 font-mono text-base font-medium tabular-nums text-[#111827]">
                {formatCurrency(estTotalWithDelivery)}
              </p>
            </div>

            <div className="rounded-lg border border-[#E5E7E5] bg-[#FAFAFA] px-3 py-2.5">
              <p className="text-[11px] text-[#6B7280]">Per guest</p>
              <p className="mt-1 font-mono text-base font-medium tabular-nums text-[#111827]">
                {formatCurrency(perGuest)}
              </p>
            </div>
          </div>
        </div>

        {bundleDiscountLabel && bundleDiscountAmount > 0 && (
          <p className="mt-3 text-xs text-[#143D36]">
            Active savings: {bundleDiscountLabel} (−{formatCurrency(bundleDiscountAmount)})
          </p>
        )}
      </section>

      {/* Add Custom Item Bar */}
      <section className="rounded-xl border border-[#E5E7E5] bg-white p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h3 className="text-sm font-semibold text-[#111827]">Add a custom shopping list item</h3>
          <p className="text-xs text-[#6B7280]">
            Track off-catalog items (e.g., bakery cake, ice bags, flowers) in your live budget
          </p>
        </div>
        <form onSubmit={handleAddCustom} className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Item name (e.g., Local bakery birthday cake)"
            className="rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#143D36] focus:outline-none sm:col-span-5"
          />
          <select
            aria-label="Custom item category"
            value={customCategory}
            onChange={(e) => setCustomCategory(e.target.value as CategoryId)}
            className="rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 text-sm text-[#374151] focus:border-[#143D36] focus:outline-none sm:col-span-2"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.shortLabel}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            max={99}
            aria-label="Custom item quantity"
            value={customQty}
            onChange={(e) => setCustomQty(Math.max(1, Number(e.target.value) || 1))}
            placeholder="Qty"
            className="rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#111827] focus:border-[#143D36] focus:outline-none sm:col-span-1"
          />
          <input
            type="number"
            min={0}
            step="0.01"
            aria-label="Custom item unit price"
            value={customPrice}
            onChange={(e) => setCustomPrice(e.target.value)}
            placeholder="$ Price"
            className="rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#111827] placeholder:font-sans placeholder:text-[#9CA3AF] focus:border-[#143D36] focus:outline-none sm:col-span-2"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#143D36] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0E2C27] sm:col-span-2 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add item
          </button>
        </form>
        {customError && (
          <p role="alert" className="mt-2 text-xs font-medium text-[#991B1B]">
            {customError}
          </p>
        )}
      </section>

      {/* Main Grouped Shopping Table */}
      {grouped.length === 0 ? (
        <div className="rounded-xl border border-[#E5E7E5] bg-white px-6 py-16 text-center">
          <p className="font-display text-xl text-[#111827]">Your shopping list is empty</p>
          <p className="mt-1.5 text-sm text-[#6B7280]">
            Add a custom item above or return to Step 1 to generate a CymbalMart plan.
          </p>
          <button
            type="button"
            onClick={onBackToDefine}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#143D36] px-4 py-2 text-sm font-medium text-white hover:bg-[#0E2C27]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Define event
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map((group) => {
            const groupTotal = group.entries.reduce((sum, entry) => sum + entry.lineTotal, 0);
            const share = Math.round((groupTotal / Math.max(1, subtotal)) * 100);

            return (
              <section
                key={group.id}
                className="overflow-hidden rounded-xl border border-[#E5E7E5] bg-white"
              >
                <div className="flex items-center justify-between border-b border-[#E5E7E5] bg-[#FAFAFA] px-6 py-3">
                  <h3 className="text-sm font-semibold text-[#111827]">{group.label}</h3>
                  <p className="font-mono text-xs tabular-nums text-[#4B5563]">
                    {formatCurrency(groupTotal)} · {share}% of list
                  </p>
                </div>

                <ul className="divide-y divide-[#F0F1F0]">
                  {group.entries.map((entry) => {
                    const { line, catalogItem } = entry;
                    const alternatives = catalogItem ? getSwapAlternatives(catalogItem) : [];
                    const isSwapping = swappingId === line.itemId;
                    const recQty = catalogItem ? getRecommendedQty(catalogItem, brief.guestCount) : null;

                    return (
                      <li key={line.itemId} className="px-6 py-4">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-start gap-4">
                            {catalogItem ? (
                              <button
                                type="button"
                                onClick={() => onInspectItem(catalogItem)}
                                className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-[#ECEEEA]"
                              >
                                <SafeImage
                                  src={catalogItem.image}
                                  alt={entry.name}
                                  className="h-full w-full object-cover"
                                  fallbackTone={catalogItem.accentTone}
                                />
                              </button>
                            ) : (
                              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-[#F0F2F0] text-[#4B5563]">
                                <Package className="h-5 w-5 stroke-[1.5]" />
                              </div>
                            )}

                            <div className="min-w-0">
                              {catalogItem ? (
                                <button
                                  type="button"
                                  onClick={() => onInspectItem(catalogItem)}
                                  className="block truncate text-left text-sm font-semibold text-[#111827] hover:underline"
                                >
                                  {entry.name}
                                </button>
                              ) : (
                                <p className="truncate text-sm font-semibold text-[#111827]">
                                  {entry.name}
                                </p>
                              )}
                              <p className="mt-0.5 text-xs text-[#6B7280]">
                                {entry.brand} · {entry.unitLabel} · {entry.tierLabel}
                                {catalogItem && catalogItem.dietary.length > 0
                                  ? ` · ${catalogItem.dietary.join(', ')}`
                                  : ''}
                              </p>

                              {entry.isCustom ? (
                                <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#4B5563]">
                                  <span>Unit price $</span>
                                  <input
                                    type="number"
                                    min={0}
                                    step="0.50"
                                    aria-label={`Unit price for ${entry.name}`}
                                    value={entry.unitPrice}
                                    onChange={(e) => {
                                      const val = Number(e.target.value);
                                      if (Number.isFinite(val) && val >= 0) {
                                        onUpdateCustomPrice(line.itemId, Math.round(val * 100) / 100);
                                      }
                                    }}
                                    className="w-20 rounded border border-[#D4D8D4] bg-white px-1.5 py-0.5 font-mono text-xs tabular-nums text-[#111827] focus:border-[#143D36] focus:outline-none"
                                  />
                                </div>
                              ) : (
                                <p className="mt-1 text-xs text-[#4B5563]">
                                  {formatCurrency(entry.unitPrice)} each
                                  {recQty !== null && line.quantity !== recQty ? (
                                    <button
                                      type="button"
                                      onClick={() => onUpdateQty(line.itemId, recQty)}
                                      className="ml-2 text-[#9A7B3E] underline-offset-2 hover:underline"
                                    >
                                      Set to rec ×{recQty}
                                    </button>
                                  ) : (
                                    <span className="ml-2 text-[#6B7280]">
                                      Matches {brief.guestCount}-guest count
                                    </span>
                                  )}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-4 sm:justify-end">
                            {/* Stepper with direct numeric input */}
                            <div className="inline-flex items-center rounded-md border border-[#D4D8D4]">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(line.itemId, line.quantity - 1)}
                                aria-label={`Decrease ${entry.name}`}
                                className="px-2 py-1.5 text-[#4B5563] hover:text-[#111827]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <input
                                type="number"
                                min={1}
                                max={99}
                                aria-label={`Quantity of ${entry.name}`}
                                value={line.quantity}
                                onChange={(e) => {
                                  const next = parseInt(e.target.value, 10);
                                  if (Number.isFinite(next) && next >= 1) {
                                    onUpdateQty(line.itemId, Math.min(99, next));
                                  }
                                }}
                                className="w-10 bg-transparent text-center font-mono text-xs font-medium tabular-nums text-[#111827] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => onUpdateQty(line.itemId, line.quantity + 1)}
                                aria-label={`Increase ${entry.name}`}
                                className="px-2 py-1.5 text-[#4B5563] hover:text-[#111827]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <p className="min-w-[4.5rem] text-right font-mono text-sm font-medium tabular-nums text-[#111827]">
                              {formatCurrency(entry.lineTotal)}
                            </p>

                            <div className="flex items-center gap-2.5">
                              {alternatives.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setSwappingId(isSwapping ? null : line.itemId)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#DCE0DC] px-2.5 py-1.5 text-xs font-medium text-[#143D36] transition-colors hover:border-[#143D36] whitespace-nowrap"
                                >
                                  <ArrowLeftRight className="h-3 w-3" />
                                  Swap
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onUpdateQty(line.itemId, 0)}
                                aria-label={`Remove ${entry.name}`}
                                className="p-1 text-[#9CA3AF] hover:text-[#991B1B]"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {isSwapping && catalogItem && (
                          <div className="mt-4 grid grid-cols-1 gap-2 rounded-lg border border-[#E5E7E5] bg-[#FAFAFA] p-3 sm:grid-cols-2">
                            {alternatives.map((alt) => {
                              const altQty = getRecommendedQty(alt, brief.guestCount);
                              const altSpend = alt.price * altQty;
                              const diff = altSpend - entry.lineTotal;
                              return (
                                <button
                                  key={alt.id}
                                  type="button"
                                  onClick={() => {
                                    onSwapItem(line.itemId, alt.id);
                                    setSwappingId(null);
                                  }}
                                  className="flex items-center justify-between gap-3 rounded-lg border border-[#E5E7E5] bg-white px-3 py-2.5 text-left transition-colors hover:border-[#143D36]"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-semibold text-[#111827]">
                                      {alt.name}
                                    </p>
                                    <p className="text-[11px] text-[#6B7280]">
                                      {alt.tier} · ×{altQty} ({formatCurrency(altSpend)})
                                    </p>
                                  </div>
                                  <span
                                    className={`shrink-0 font-mono text-xs font-medium tabular-nums ${
                                      diff <= 0 ? 'text-[#143D36]' : 'text-[#4B5563]'
                                    }`}
                                  >
                                    {diff <= 0 ? formatCurrency(diff) : `+${formatCurrency(diff)}`}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {/* Missing Category Gap Suggestions */}
      {missingCategories.length > 0 && (
        <section className="rounded-xl border border-[#E5E7E5] bg-white p-6">
          <p className="text-xs font-medium text-[#9A7B3E]">Optional gap check</p>
          <h3 className="mt-0.5 font-display text-xl font-normal text-[#111827]">
            Categories not yet in your list
          </h3>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {missingCategories.map((catId: CategoryId) => {
              const catMeta = CATEGORIES.find((c) => c.id === catId);
              const pick = CATALOG.filter((i) => i.category === catId).sort(
                (a, b) => a.price - b.price
              )[0];
              if (!pick) return null;
              const recQty = getRecommendedQty(pick, brief.guestCount);
              return (
                <div
                  key={catId}
                  className="flex flex-col justify-between rounded-lg border border-[#E5E7E5] bg-[#FAFAFA] p-4"
                >
                  <div>
                    <p className="text-[11px] font-medium text-[#6B7280]">
                      {catMeta?.shortLabel}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[#111827]">{pick.name}</p>
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-[#4B5563]">
                      ×{recQty} · {formatCurrency(pick.price * recQty)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddToBag(pick.id, recQty)}
                    className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#143D36] bg-white px-3 py-1.5 text-xs font-medium text-[#143D36] transition-colors hover:bg-[#143D36] hover:text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add to list
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Journey Footer Actions */}
      <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-[#E5E7E5] pt-6 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={onBackToDefine}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4D8D4] bg-white px-4 py-2.5 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F4F6F4]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Define event
        </button>

        <button
          type="button"
          onClick={onProceedToCheckout}
          disabled={bag.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#143D36] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0E2C27] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {remaining >= 0 ? (
            <>
              <Check className="h-4 w-4" />
              Continue to Refine &amp; Checkout ({formatCurrency(netSubtotal)})
            </>
          ) : (
            <>
              Continue to Refine &amp; Checkout ({formatCurrency(netSubtotal)})
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
