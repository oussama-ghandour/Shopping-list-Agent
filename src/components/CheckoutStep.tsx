import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  MapPin,
  Minus,
  Plus,
  Printer,
  Scale,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  OCCASIONS,
  THEMES,
  formatCurrency,
} from '../data/catalog';
import {
  calculateBagSubtotal,
  resolveBagLine,
  type BagLine,
  type EventBrief,
} from '../lib/agent';

interface CheckoutStepProps {
  brief: EventBrief;
  bag: BagLine[];
  bundleDiscountAmount: number;
  bundleDiscountLabel: string | null;
  onUpdateQty: (itemId: string, quantity: number) => void;
  onApplyQuickConstraint: (constraint: string) => void;
  onAutoFitBudget: () => void;
  onBackToReview: () => void;
  onOpenChecklist: () => void;
  onResetOrder: () => void;
}

const FREE_DELIVERY_THRESHOLD = 250;

const CONSTRAINT_ACTIONS = [
  { id: 'plastic-free', label: 'Make it plastic-free' },
  { id: 'no-glass', label: 'Switch to shatterproof (no glass)' },
  { id: 'no-candles', label: 'Use flame-free lighting' },
  { id: 'easy-cleanup', label: 'Prioritize easy cleanup' },
  { id: 'skip-favors', label: 'Skip party favors to save' },
];

export function CheckoutStep({
  brief,
  bag,
  bundleDiscountAmount,
  bundleDiscountLabel,
  onUpdateQty,
  onApplyQuickConstraint,
  onAutoFitBudget,
  onBackToReview,
  onOpenChecklist,
  onResetOrder,
}: CheckoutStepProps) {
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('pickup');
  const [hostName, setHostName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [slot, setSlot] = useState('Friday, 3:00 PM – 5:00 PM');
  const [hostNote, setHostNote] = useState(brief.specialRequests || '');
  const [error, setError] = useState<string | null>(null);
  const [confirmedRef, setConfirmedRef] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const subtotal = calculateBagSubtotal(bag);
  const netSubtotal = Math.max(0, subtotal - bundleDiscountAmount);
  const deliveryFee =
    fulfillment === 'pickup' || netSubtotal === 0 || netSubtotal >= FREE_DELIVERY_THRESHOLD
      ? 0
      : 18;
  const grandTotal = netSubtotal + deliveryFee;
  const remaining = brief.budget - netSubtotal;

  const occasionLabel = OCCASIONS.find((o) => o.id === brief.occasion)?.label ?? 'Event';
  const themeLabel = THEMES.find((t) => t.id === brief.theme)?.label ?? 'Classic';

  const handleCopySummary = async () => {
    const lines = bag
      .map((line) => {
        const resolved = resolveBagLine(line);
        if (!resolved) return null;
        return `- ${line.quantity}× ${resolved.name} (${resolved.unitLabel}) — ${formatCurrency(resolved.lineTotal)}`;
      })
      .filter(Boolean);

    const text = [
      `CymbalMart Party Plan${confirmedRef ? ` · Order ${confirmedRef}` : ''}`,
      `${occasionLabel} · ${themeLabel} · ${brief.guestCount} guests · Budget ${formatCurrency(brief.budget)}`,
      `Fulfillment: ${fulfillment === 'pickup' ? 'Curbside Pickup (Store #402)' : 'Local Delivery'} (${slot})`,
      hostNote ? `Special requests: ${hostNote}` : null,
      '',
      ...lines,
      '',
      `Estimated total: ${formatCurrency(grandTotal)}`,
    ]
      .filter((line): line is string => line !== null)
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleFinalize = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostName.trim()) {
      setError('Please enter your name to reserve this CymbalMart plan.');
      return;
    }
    if (!phone.trim()) {
      setError('Please add a phone number for order readiness updates.');
      return;
    }
    if (fulfillment === 'delivery' && (!address.trim() || !postalCode.trim())) {
      setError('Please provide your street address and postal code for delivery.');
      return;
    }
    setError(null);
    const ref = `CM-${Math.floor(1000 + Math.random() * 9000)}`;
    setConfirmedRef(ref);
  };

  if (confirmedRef) {
    return (
      <section className="mx-auto max-w-2xl rounded-xl border border-[#DCE4E0] bg-white p-8 sm:p-10">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#143D36] text-white">
          <Check className="h-6 w-6" />
        </div>
        <div className="mt-5 text-center">
          <p className="text-xs font-medium text-[#143D36]">
            CymbalMart order simulation confirmed
          </p>
          <h2 className="mt-1 font-display text-3xl font-normal text-[#111827]">
            Order #{confirmedRef}
          </h2>
          <p className="mt-2 text-sm text-[#4B5563]">
            Prepared for <span className="font-medium text-[#111827]">{hostName}</span> ·{' '}
            {fulfillment === 'pickup'
              ? `Curbside Pickup at Store #402 (${slot})`
              : `Local Delivery to ${address}, ${postalCode} (${slot})`}
          </p>
        </div>

        <div className="mt-8 rounded-lg border border-[#E5E7E5] bg-[#FAFAFA] p-5 text-sm">
          <div className="flex items-center justify-between border-b border-[#E5E7E5] pb-3 text-xs font-medium text-[#6B7280]">
            <span>
              {occasionLabel} · {brief.guestCount} guests · {themeLabel}
            </span>
            <span>{bag.length} product lines</span>
          </div>
          <ul className="mt-3 divide-y divide-[#ECEEED]">
            {bag.map((line) => {
              const resolved = resolveBagLine(line);
              if (!resolved) return null;
              return (
                <li key={line.itemId} className="flex items-center justify-between gap-3 py-2">
                  <span className="truncate text-[#1F2937]">
                    {line.quantity}× {resolved.name}
                  </span>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-[#111827]">
                    {formatCurrency(resolved.lineTotal)}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex justify-between border-t border-[#E5E7E5] pt-3 text-base font-medium text-[#111827]">
            <span>Final estimated total</span>
            <span className="font-mono tabular-nums">{formatCurrency(grandTotal)}</span>
          </div>
          {hostNote && (
            <p className="mt-3 text-xs text-[#4B5563]">
              Notes: {hostNote}
            </p>
          )}
        </div>

        <p className="mt-4 text-center text-xs text-[#6B7280]">
          No payment was processed. This CymbalMart checkout uses built-in sample catalog data locally in your browser.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-2 rounded-lg bg-[#143D36] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0E2C27]"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Shopping list copied' : 'Copy receipt list'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D4D8D4] bg-white px-4 py-2.5 text-sm font-medium text-[#111827] hover:bg-[#F4F6F4]"
          >
            <Printer className="h-4 w-4" />
            Print list
          </button>
          <button
            type="button"
            onClick={onOpenChecklist}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D4D8D4] bg-white px-4 py-2.5 text-sm font-medium text-[#111827] hover:bg-[#F4F6F4]"
          >
            Open hosting checklist
          </button>
        </div>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => {
              setConfirmedRef(null);
              onResetOrder();
            }}
            className="text-xs font-medium text-[#6B7280] underline-offset-4 hover:text-[#111827] hover:underline"
          >
            Plan another event
          </button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={handleFinalize} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Left: Refine Constraints & Fulfillment Form */}
      <div className="space-y-6 lg:col-span-7">
        <section className="rounded-xl border border-[#E5E7E5] bg-white p-6">
          <p className="text-xs font-medium text-[#6B7280]">Step 3 · Refine constraints</p>
          <h2 className="mt-1 font-display text-2xl font-normal text-[#111827]">
            Fine-tune before checkout
          </h2>
          <p className="mt-1 text-sm text-[#4B5563]">
            Apply one-click adjustments to rebuild your CymbalMart list for last-minute venue or budget rules.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {CONSTRAINT_ACTIONS.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => onApplyQuickConstraint(action.label)}
                className="rounded-lg border border-[#DCE0DC] bg-[#FAFAFA] px-3 py-1.5 text-xs font-medium text-[#374151] transition-colors hover:border-[#143D36] hover:bg-white hover:text-[#143D36]"
              >
                {action.label}
              </button>
            ))}
            {remaining < 0 && (
              <button
                type="button"
                onClick={onAutoFitBudget}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#9A7B3E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#826630]"
              >
                <Scale className="h-3.5 w-3.5" />
                Auto-fit to {formatCurrency(brief.budget)}
              </button>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[#E5E7E5] bg-white p-6">
          <h3 className="font-display text-xl font-normal text-[#111827]">
            CymbalMart fulfillment details
          </h3>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setFulfillment('pickup')}
              className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                fulfillment === 'pickup'
                  ? 'border-[#143D36] bg-[#E9F0EE]'
                  : 'border-[#E5E7E5] bg-white hover:border-[#C7CDC7]'
              }`}
            >
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#143D36]" />
              <div>
                <p className="text-sm font-medium text-[#111827]">Curbside pickup · Free</p>
                <p className="mt-0.5 text-xs text-[#4B5563]">
                  CymbalMart Store #402 · Ready in 2 hours
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setFulfillment('delivery')}
              className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                fulfillment === 'delivery'
                  ? 'border-[#143D36] bg-[#E9F0EE]'
                  : 'border-[#E5E7E5] bg-white hover:border-[#C7CDC7]'
              }`}
            >
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#143D36]" />
              <div>
                <p className="text-sm font-medium text-[#111827]">
                  Local delivery · {netSubtotal >= FREE_DELIVERY_THRESHOLD ? 'Free' : '$18'}
                </p>
                <p className="mt-0.5 text-xs text-[#4B5563]">
                  Free over {formatCurrency(FREE_DELIVERY_THRESHOLD)} · Cold-packed transit
                </p>
              </div>
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cm-host-name" className="block text-xs font-medium text-[#4B5563]">
                Host full name
              </label>
              <input
                id="cm-host-name"
                type="text"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                placeholder="Jordan Ellis"
                className="mt-1.5 w-full rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#143D36] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#143D36]/20"
              />
            </div>

            <div>
              <label htmlFor="cm-phone" className="block text-xs font-medium text-[#4B5563]">
                Mobile phone
              </label>
              <input
                id="cm-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(555) 234-5678"
                className="mt-1.5 w-full rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#143D36] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#143D36]/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cm-slot" className="block text-xs font-medium text-[#4B5563]">
                Preferred {fulfillment === 'pickup' ? 'pickup' : 'delivery'} window
              </label>
              <select
                id="cm-slot"
                value={slot}
                onChange={(e) => setSlot(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#143D36] focus:outline-none"
              >
                <option>Friday, 12:00 PM – 2:00 PM</option>
                <option>Friday, 3:00 PM – 5:00 PM</option>
                <option>Saturday, 9:00 AM – 11:00 AM</option>
                <option>Saturday, 1:00 PM – 3:00 PM</option>
              </select>
            </div>

            {fulfillment === 'delivery' && (
              <>
                <div>
                  <label htmlFor="cm-address" className="block text-xs font-medium text-[#4B5563]">
                    Street address
                  </label>
                  <input
                    id="cm-address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="742 Evergreen Terrace"
                    className="mt-1.5 w-full rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#143D36] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cm-postal" className="block text-xs font-medium text-[#4B5563]">
                    Postal code
                  </label>
                  <input
                    id="cm-postal"
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="94107"
                    className="mt-1.5 w-full rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#143D36] focus:outline-none"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label htmlFor="cm-note" className="block text-xs font-medium text-[#4B5563]">
                Special requests &amp; packing notes
              </label>
              <textarea
                id="cm-note"
                rows={2}
                value={hostNote}
                onChange={(e) => setHostNote(e.target.value)}
                placeholder="Keep chilled grazing items grouped together; gate code or dietary label note."
                className="mt-1.5 w-full resize-none rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#143D36] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="mt-4 text-xs font-medium text-[#991B1B]">
              {error}
            </p>
          )}
        </section>

        <button
          type="button"
          onClick={onBackToReview}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#4B5563] hover:text-[#111827]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Review list
        </button>
      </div>

      {/* Right: Sticky Summary Receipt with Live Quantity Controls */}
      <aside className="lg:col-span-5 lg:self-start">
        <div className="sticky top-24 rounded-xl border border-[#E5E7E5] bg-white p-6">
          <h3 className="font-display text-xl font-normal text-[#111827]">Order summary</h3>
          <p className="mt-0.5 text-xs text-[#6B7280]">
            {occasionLabel} · {themeLabel} · {brief.guestCount} guests
          </p>

          <ul className="mt-4 max-h-72 divide-y divide-[#F0F1F0] overflow-y-auto text-sm">
            {bag.map((line) => {
              const resolved = resolveBagLine(line);
              if (!resolved) return null;
              return (
                <li key={line.itemId} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-[#111827]">{resolved.name}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="inline-flex items-center rounded border border-[#D4D8D4]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(line.itemId, line.quantity - 1)}
                          aria-label={`Decrease ${resolved.name}`}
                          className="px-1.5 py-0.5 text-[#4B5563] hover:text-[#111827]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[1.5rem] text-center font-mono text-[11px] tabular-nums text-[#111827]">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(line.itemId, line.quantity + 1)}
                          aria-label={`Increase ${resolved.name}`}
                          className="px-1.5 py-0.5 text-[#4B5563] hover:text-[#111827]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(line.itemId, 0)}
                        aria-label={`Remove ${resolved.name}`}
                        className="text-[#9CA3AF] hover:text-[#991B1B]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-[#111827]">
                    {formatCurrency(resolved.lineTotal)}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="mt-4 space-y-2 border-t border-[#E5E7E5] pt-4 text-sm">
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
              <span>{fulfillment === 'pickup' ? 'Curbside pickup' : 'Local delivery'}</span>
              <span className="font-mono tabular-nums text-[#111827]">
                {deliveryFee === 0 ? 'Free' : formatCurrency(deliveryFee)}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#E5E7E5] pt-2.5 text-base font-medium text-[#111827]">
              <span>Estimated total</span>
              <span className="font-mono tabular-nums">{formatCurrency(grandTotal)}</span>
            </div>
            <p className={`text-xs ${remaining >= 0 ? 'text-[#143D36]' : 'text-[#991B1B]'}`}>
              {remaining >= 0
                ? `${formatCurrency(remaining)} under your ${formatCurrency(brief.budget)} budget`
                : `${formatCurrency(Math.abs(remaining))} over your ${formatCurrency(brief.budget)} budget`}
            </p>
          </div>

          <button
            type="submit"
            disabled={bag.length === 0}
            className="mt-6 w-full rounded-lg bg-[#143D36] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-[#0E2C27] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Finalize CymbalMart plan
          </button>

          <button
            type="button"
            onClick={handleCopySummary}
            className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#D4D8D4] bg-white px-4 py-2 text-xs font-medium text-[#374151] hover:bg-[#F4F6F4]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#143D36]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied shopping list' : 'Copy text list'}
          </button>
        </div>
      </aside>
    </form>
  );
}
