import { useEffect, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Minus, Package, Plus, Trash2, X } from 'lucide-react';
import {
  CATEGORIES,
  formatCurrency,
  getRecommendedQty,
  type CategoryId,
} from '../data/catalog';
import {
  calculateBagSubtotal,
  getSwapAlternatives,
  resolveBagLine,
  type BagLine,
} from '../lib/agent';
import { SafeImage } from './SafeImage';

interface BagDrawerProps {
  open: boolean;
  onClose: () => void;
  bag: BagLine[];
  guestCount: number;
  budget: number;
  bundleDiscountLabel?: string | null;
  bundleDiscountAmount: number;
  onUpdateBudget: (budget: number) => void;
  onUpdateQty: (itemId: string, quantity: number) => void;
  onSwapItem: (oldItemId: string, newItemId: string) => void;
  onClearBag: () => void;
  onProceedToCheckout: () => void;
}

const FREE_DELIVERY_THRESHOLD = 250;

export function BagDrawer({
  open,
  onClose,
  bag,
  guestCount,
  budget,
  bundleDiscountLabel,
  bundleDiscountAmount,
  onUpdateBudget,
  onUpdateQty,
  onSwapItem,
  onClearBag,
  onProceedToCheckout,
}: BagDrawerProps) {
  const [swappingId, setSwappingId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [orderRef, setOrderRef] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setSwappingId(null);
      setOrderRef(null);
    }
  }, [open]);

  if (!open) return null;

  const subtotal = calculateBagSubtotal(bag);
  const netSubtotal = Math.max(0, subtotal - bundleDiscountAmount);
  const deliveryFee = netSubtotal === 0 || netSubtotal >= FREE_DELIVERY_THRESHOLD ? 0 : 18;
  const grandTotal = netSubtotal + deliveryFee;
  const budgetRatio = Math.min(100, Math.round((netSubtotal / Math.max(1, budget)) * 100));
  const remaining = budget - netSubtotal;

  // Spend by category (includes custom items)
  const catTotals = new Map<CategoryId, number>();
  for (const line of bag) {
    const resolved = resolveBagLine(line);
    if (!resolved) continue;
    catTotals.set(resolved.category, (catTotals.get(resolved.category) ?? 0) + resolved.lineTotal);
  }

  const handleCopyList = async () => {
    const lines = bag
      .map((line) => {
        const resolved = resolveBagLine(line);
        if (!resolved) return null;
        return `- ${line.quantity}× ${resolved.name} (${resolved.unitLabel}) — ${formatCurrency(resolved.lineTotal)}`;
      })
      .filter(Boolean);
    const text = [
      `CymbalMart Shopping List (${guestCount} guests, budget ${formatCurrency(budget)})`,
      '',
      ...lines,
      '',
      `Total: ${formatCurrency(grandTotal)}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleConfirmPlan = () => {
    const code = `CM-${Math.floor(1000 + Math.random() * 9000)}`;
    setOrderRef(code);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping bag">
      <button
        type="button"
        onClick={onClose}
        aria-label="Close shopping bag"
        className="absolute inset-0 bg-[#111827]/40 backdrop-blur-[1px]"
      />

      <div className="relative z-10 flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E7E5] px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-normal text-[#111827]">Shopping bag</h2>
            <p className="text-xs text-[#6B7280]">
              {bag.reduce((sum, l) => sum + l.quantity, 0)} packs · Scaled for {guestCount} guests
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-lg p-2 text-[#4B5563] transition-colors hover:bg-[#F3F4F3] hover:text-[#111827]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Interactive Budget Meter */}
        <div className="border-b border-[#E5E7E5] bg-[#FAFAFA] px-6 py-3.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#4B5563]">
              {remaining >= 0
                ? `Within budget (${formatCurrency(remaining)} left)`
                : `Over budget by ${formatCurrency(Math.abs(remaining))}`}
            </span>
            <div className="flex items-center gap-1.5 font-mono tabular-nums">
              <span className={remaining >= 0 ? 'font-medium text-[#143D36]' : 'font-medium text-[#991B1B]'}>
                {formatCurrency(netSubtotal)}
              </span>
              <span className="text-[#6B7280]">/</span>
              <label htmlFor="drawer-budget-input" className="sr-only">
                Target budget
              </label>
              <span className="text-[#6B7280]">$</span>
              <input
                id="drawer-budget-input"
                type="number"
                min={60}
                max={10000}
                step={10}
                value={budget}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val) && val >= 0) onUpdateBudget(Math.min(10000, Math.round(val)));
                }}
                className="w-16 rounded border border-[#D4D8D4] bg-white px-1.5 py-0.5 text-right text-xs text-[#111827] focus:border-[#143D36] focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7E5]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                remaining >= 0 ? 'bg-[#143D36]' : 'bg-[#B91C1C]'
              }`}
              style={{ width: `${budgetRatio}%` }}
            />
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {orderRef ? (
            <div className="rounded-xl border border-[#DCE4E0] bg-[#F4F8F6] p-6 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#143D36] text-white">
                <Check className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-2xl font-normal text-[#111827]">
                Shopping plan saved
              </h3>
              <p className="mt-2 text-sm text-[#4B5563]">
                Sample order reference <span className="font-mono font-medium text-[#111827]">{orderRef}</span> is ready. No payment was processed — this app runs purely from built-in catalog data.
              </p>
              <div className="mt-6 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleCopyList}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#143D36] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0E2C27]"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'List copied to clipboard' : 'Copy shopping list'}
                </button>
                <button
                  type="button"
                  onClick={() => setOrderRef(null)}
                  className="text-xs font-medium text-[#4B5563] hover:text-[#111827]"
                >
                  Back to bag items
                </button>
              </div>
            </div>
          ) : bag.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-display text-xl text-[#111827]">Your shopping bag is empty</p>
              <p className="mt-1.5 text-sm text-[#6B7280]">
                Ask the shopping agent to build a plan, or add items directly from the catalog.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <ul className="divide-y divide-[#ECEEED]">
                {bag.map((line) => {
                  const resolved = resolveBagLine(line);
                  if (!resolved) return null;
                  const alternatives = resolved.catalogItem ? getSwapAlternatives(resolved.catalogItem) : [];
                  const isSwapping = swappingId === line.itemId;

                  return (
                    <li key={line.itemId} className="py-4 first:pt-0">
                      <div className="flex gap-3.5">
                        {resolved.catalogItem ? (
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-[#ECEEEA]">
                            <SafeImage
                              src={resolved.catalogItem.image}
                              alt={resolved.name}
                              className="h-full w-full object-cover"
                              fallbackTone={resolved.catalogItem.accentTone}
                            />
                          </div>
                        ) : (
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-[#F0F2F0] text-[#4B5563]">
                            <Package className="h-5 w-5 stroke-[1.5]" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate text-sm font-medium text-[#111827]">{resolved.name}</p>
                            <p className="shrink-0 font-mono text-sm font-medium tabular-nums text-[#111827]">
                              {formatCurrency(resolved.lineTotal)}
                            </p>
                          </div>
                          <p className="mt-0.5 text-xs text-[#6B7280]">
                            {resolved.unitLabel} · {formatCurrency(resolved.unitPrice)} each · {resolved.tierLabel}
                          </p>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center rounded-md border border-[#D4D8D4]">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(line.itemId, line.quantity - 1)}
                                aria-label={`Decrease quantity of ${resolved.name}`}
                                className="px-2 py-1 text-[#4B5563] hover:text-[#111827]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-[2rem] text-center font-mono text-xs tabular-nums text-[#111827]">
                                {line.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(line.itemId, line.quantity + 1)}
                                aria-label={`Increase quantity of ${resolved.name}`}
                                className="px-2 py-1 text-[#4B5563] hover:text-[#111827]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="flex items-center gap-3">
                              {alternatives.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setSwappingId(isSwapping ? null : line.itemId)}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[#143D36] hover:underline"
                                >
                                  <ArrowLeftRight className="h-3 w-3" />
                                  Swap
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onUpdateQty(line.itemId, 0)}
                                aria-label={`Remove ${resolved.name}`}
                                className="text-[#9CA3AF] hover:text-[#991B1B]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {isSwapping && (
                        <div className="mt-3 space-y-1.5 rounded-lg border border-[#E5E7E5] bg-[#FAFAFA] p-2.5">
                          <p className="text-[11px] font-medium text-[#6B7280]">
                            Swap for another option
                          </p>
                          {alternatives.map((alt) => {
                            const altQty = getRecommendedQty(alt, guestCount);
                            const diff = alt.price * altQty - resolved.lineTotal;
                            return (
                              <button
                                key={alt.id}
                                type="button"
                                onClick={() => {
                                  onSwapItem(line.itemId, alt.id);
                                  setSwappingId(null);
                                }}
                                className="flex w-full items-center justify-between gap-2 rounded-md border border-[#E5E7E5] bg-white px-2.5 py-2 text-left text-xs hover:border-[#143D36]"
                              >
                                <span className="truncate font-medium text-[#111827]">
                                  {alt.name} ({alt.tier})
                                </span>
                                <span className={`shrink-0 font-mono tabular-nums ${diff <= 0 ? 'text-[#143D36]' : 'text-[#4B5563]'}`}>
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

              {/* Category Breakdown */}
              <div className="border-t border-[#E5E7E5] pt-5">
                <p className="text-xs font-medium text-[#4B5563]">Spend breakdown by category</p>
                <div className="mt-3 space-y-2.5">
                  {CATEGORIES.map((cat) => {
                    const amount = catTotals.get(cat.id) ?? 0;
                    if (amount === 0) return null;
                    const pct = Math.round((amount / Math.max(1, subtotal)) * 100);
                    return (
                      <div key={cat.id} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#374151]">{cat.shortLabel}</span>
                          <span className="font-mono tabular-nums text-[#111827]">
                            {formatCurrency(amount)} · {pct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFF1EF]">
                          <div className="h-full rounded-full bg-[#143D36]/80" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Totals */}
        {bag.length > 0 && !orderRef && (
          <div className="space-y-3 border-t border-[#E5E7E5] bg-[#FAFAFA] px-6 py-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#4B5563]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-[#111827]">{formatCurrency(subtotal)}</span>
              </div>
              {bundleDiscountAmount > 0 && bundleDiscountLabel && (
                <div className="flex justify-between text-[#143D36]">
                  <span>{bundleDiscountLabel}</span>
                  <span className="font-mono tabular-nums">−{formatCurrency(bundleDiscountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#4B5563]">
                <span>Delivery (free over {formatCurrency(FREE_DELIVERY_THRESHOLD)})</span>
                <span className="font-mono tabular-nums text-[#111827]">
                  {deliveryFee === 0 ? 'Free' : formatCurrency(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E5E7E5] pt-2 text-base font-medium text-[#111827]">
                <span>Estimated total</span>
                <span className="font-mono tabular-nums">{formatCurrency(grandTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onProceedToCheckout();
              }}
              className="w-full rounded-lg bg-[#143D36] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0E2C27]"
            >
              Review &amp; check out
            </button>

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={handleConfirmPlan}
                className="font-medium text-[#4B5563] hover:text-[#111827]"
              >
                Quick reserve
              </button>
              <button
                type="button"
                onClick={handleCopyList}
                className="inline-flex items-center gap-1.5 font-medium text-[#4B5563] hover:text-[#111827]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#143D36]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy text list'}
              </button>
              <button
                type="button"
                onClick={onClearBag}
                className="font-medium text-[#6B7280] hover:text-[#991B1B]"
              >
                Clear bag
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
