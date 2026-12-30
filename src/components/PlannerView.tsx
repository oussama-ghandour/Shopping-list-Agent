import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useVoiceControl } from '../hooks/useVoiceControl';
import {
  IMAGES,
  OCCASIONS,
  THEMES,
  formatCurrency,
  getRecommendedQty,
  type CatalogItem,
  type DietaryTag,
} from '../data/catalog';
import {
  QUICK_PROMPTS,
  type AgentMessage,
  type BagLine,
  type CustomBagItem,
  type EventBrief,
  type PlanItemSuggestion,
} from '../lib/agent';
import { CheckoutStep } from './CheckoutStep';
import { ReviewStep } from './ReviewStep';
import { SafeImage } from './SafeImage';

export type JourneyStep = 'define' | 'review' | 'checkout';

interface PlannerViewProps {
  journeyStep: JourneyStep;
  onChangeJourneyStep: (step: JourneyStep) => void;
  brief: EventBrief;
  onUpdateBrief: (next: EventBrief) => void;
  messages: AgentMessage[];
  onSendPrompt: (prompt: string) => void;
  bag: BagLine[];
  bagSubtotal: number;
  bundleDiscountAmount: number;
  bundleDiscountLabel: string | null;
  coveredCount: number;
  autoScaleGuests: boolean;
  onToggleAutoScaleGuests: (enabled: boolean) => void;
  onUpdateBudget: (budget: number) => void;
  onAddToBag: (itemId: string, quantity: number) => void;
  onUpdateQty: (itemId: string, quantity: number) => void;
  onUpdateCustomPrice: (itemId: string, unitPrice: number) => void;
  onAddCustomItem: (item: CustomBagItem, quantity: number) => void;
  onSwapItem: (oldItemId: string, newItemId: string) => void;
  onApplyPlan: (suggestions: PlanItemSuggestion[]) => void;
  onAutoFitBudget: () => void;
  onRescaleAllToGuests: () => void;
  onApplyQuickConstraint: (constraint: string) => void;
  onInspectItem: (item: CatalogItem) => void;
  onNavigateTab: (tab: 'catalog' | 'bundles' | 'checklist') => void;
  onRebuildPlanFromBrief: () => void;
  onResetOrder: () => void;
}

const DIETARY_OPTIONS: { id: DietaryTag; label: string }[] = [
  { id: 'vegan', label: 'Vegan' },
  { id: 'gluten-free', label: 'Gluten-Free' },
  { id: 'non-alcoholic', label: 'Non-Alcoholic' },
  { id: 'kid-friendly', label: 'Kid-Friendly' },
];

const SPECIAL_REQUEST_PRESETS = [
  'Plastic-free / eco',
  'No glass (shatterproof)',
  'Flame-free lighting',
  'Easy cleanup',
  'Reusable tableware',
];

const JOURNEY_STEPS: { id: JourneyStep; index: string; label: string; subtitle: string }[] = [
  { id: 'define', index: '01', label: 'Define event', subtitle: 'Type, theme, budget & notes' },
  { id: 'review', index: '02', label: 'Review list', subtitle: 'Align items with budget' },
  { id: 'checkout', index: '03', label: 'Refine & checkout', subtitle: 'Constraints & finalize' },
];

export function PlannerView({
  journeyStep,
  onChangeJourneyStep,
  brief,
  onUpdateBrief,
  messages,
  onSendPrompt,
  bag,
  bagSubtotal,
  bundleDiscountAmount,
  bundleDiscountLabel,
  coveredCount,
  autoScaleGuests,
  onToggleAutoScaleGuests,
  onUpdateBudget,
  onAddToBag,
  onUpdateQty,
  onUpdateCustomPrice,
  onAddCustomItem,
  onSwapItem,
  onApplyPlan,
  onAutoFitBudget,
  onRescaleAllToGuests,
  onApplyQuickConstraint,
  onInspectItem,
  onNavigateTab,
  onRebuildPlanFromBrief,
  onResetOrder,
}: PlannerViewProps) {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLElement>(null);
  const prevMsgCountRef = useRef(messages.length);
  const voice = useVoiceControl();

  useEffect(() => {
    if (journeyStep === 'define') {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    if (messages.length > prevMsgCountRef.current) {
      const latest = messages[messages.length - 1];
      if (latest?.role === 'agent' && voice.autoSpeak) {
        voice.speak(latest.text);
      }
    }
    prevMsgCountRef.current = messages.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, journeyStep]);

  const bagMap = new Map(bag.map((line) => [line.itemId, line.quantity]));
  const perGuest = bagSubtotal / Math.max(1, brief.guestCount);
  const remaining = brief.budget - bagSubtotal;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    voice.clearError();
    onSendPrompt(trimmed);
    setInput('');
  };

  const handleToggleMic = () => {
    if (voice.isListening) {
      voice.stopListening();
    } else {
      voice.startListening((transcript) => {
        onSendPrompt(transcript);
      });
    }
  };

  const toggleDietary = (tag: DietaryTag) => {
    const exists = brief.dietary.includes(tag);
    onUpdateBrief({
      ...brief,
      dietary: exists ? brief.dietary.filter((t) => t !== tag) : [...brief.dietary, tag],
    });
  };

  const appendSpecialPreset = (preset: string) => {
    const current = brief.specialRequests.trim();
    if (current.toLowerCase().includes(preset.toLowerCase())) return;
    onUpdateBrief({
      ...brief,
      specialRequests: current ? `${current}; ${preset}` : preset,
    });
  };

  const jumpToWorkspace = () => {
    onChangeJourneyStep('define');
    setTimeout(() => workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
  };

  return (
    <div className="space-y-10 pb-16">
      {/* Compact Editorial Hero Split */}
      <section className="overflow-hidden rounded-xl border border-[#E5E7E5] bg-white">
        <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
          <div className="flex flex-col justify-between p-8 sm:p-10 lg:col-span-6 lg:p-11">
            <div className="space-y-4">
              <p className="text-xs font-medium tracking-wide text-[#9A7B3E]">
                CymbalMart Party Planner · Built-in sample catalog
              </p>
              <h1
                className="font-display text-3xl leading-[1.12] font-normal tracking-tight text-[#111827] sm:text-4xl lg:text-[2.6rem]"
                style={{ textWrap: 'balance' }}
              >
                Turn party intent into a budget-ready shopping list.
              </h1>
              <p className="max-w-lg text-[15px] leading-relaxed text-[#4B5563]">
                Built for busy hosts: define your gathering and special requests, align every item to your budget, and finalize pickup or delivery from CymbalMart without external API calls.
              </p>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={jumpToWorkspace}
                className="inline-flex items-center gap-2 rounded-lg bg-[#143D36] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0E2C27] whitespace-nowrap shrink-0"
              >
                Plan your event
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('bundles')}
                className="inline-flex items-center gap-2 rounded-lg border border-[#D4D8D4] bg-white px-5 py-2.5 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F4F6F4] whitespace-nowrap shrink-0"
              >
                Browse party bundles
              </button>
            </div>
          </div>

          <div className="relative min-h-[240px] lg:col-span-6 lg:min-h-full">
            <SafeImage
              src={IMAGES.hero}
              alt="Candlelit dinner party table with linen runner, stoneware plates, and eucalyptus"
              className="h-full w-full object-cover lg:absolute lg:inset-0"
            />
          </div>
        </div>
      </section>

      {/* Full-width 4-column Event Summary Strip */}
      <section aria-label="Event plan summary" className="grid grid-cols-2 divide-y divide-[#E5E7E5] overflow-hidden rounded-xl border border-[#E5E7E5] bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-[#6B7280]">Guest count</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#111827]">
            {brief.guestCount}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">
            {OCCASIONS.find((o) => o.id === brief.occasion)?.label}
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-[#6B7280]">List total vs. budget</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#111827]">
            {formatCurrency(bagSubtotal)}
          </p>
          <p className={`mt-1 text-xs ${remaining >= 0 ? 'text-[#143D36]' : 'text-[#991B1B]'}`}>
            {remaining >= 0
              ? `${formatCurrency(remaining)} under ${formatCurrency(brief.budget)}`
              : `${formatCurrency(Math.abs(remaining))} over ${formatCurrency(brief.budget)}`}
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-[#6B7280]">Estimated per guest</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#111827]">
            {formatCurrency(perGuest)}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Target {formatCurrency(brief.budget / Math.max(1, brief.guestCount))} / guest
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-[#6B7280]">Categories covered</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#111827]">
            {coveredCount} / 6
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">
            {coveredCount === 6 ? 'All hosting essentials stocked' : `${6 - coveredCount} categories remaining`}
          </p>
        </div>
      </section>

      {/* 3-Step Critical User Journey Navigation Bar */}
      <section ref={workspaceRef} className="space-y-6">
        <div
          role="tablist"
          aria-label="CymbalMart party planning steps"
          className="grid grid-cols-1 gap-2 rounded-xl border border-[#E5E7E5] bg-white p-2 sm:grid-cols-3"
        >
          {JOURNEY_STEPS.map((step) => {
            const active = journeyStep === step.id;
            const completed =
              (step.id === 'define' && (journeyStep === 'review' || journeyStep === 'checkout')) ||
              (step.id === 'review' && journeyStep === 'checkout');

            return (
              <button
                key={step.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeJourneyStep(step.id)}
                className={`flex items-center justify-between gap-3 rounded-lg px-4 py-3 text-left transition-colors ${
                  active
                    ? 'bg-[#143D36] text-white'
                    : completed
                      ? 'bg-[#E9F0EE] text-[#0E2C27] hover:bg-[#DCE7E4]'
                      : 'text-[#374151] hover:bg-[#F4F6F4]'
                }`}
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium whitespace-nowrap">
                    <span className="font-mono text-xs opacity-80">{step.index}.</span>
                    <span>{step.label}</span>
                  </p>
                  <p className={`mt-0.5 truncate text-xs ${active ? 'text-white/80' : 'text-[#6B7280]'}`}>
                    {step.subtitle}
                  </p>
                </div>
                {completed && !active && <Check className="h-4 w-4 shrink-0 text-[#143D36]" />}
              </button>
            );
          })}
        </div>

        {/* Step 1: Define Event + Shopping Agent */}
        {journeyStep === 'define' && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left: Event Brief Form */}
            <aside className="rounded-xl border border-[#E5E7E5] bg-white p-6 lg:col-span-4 lg:self-start">
              <div className="flex items-center justify-between border-b border-[#E5E7E5] pb-4">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[#143D36]" />
                  <h2 className="font-display text-lg font-medium text-[#111827]">Event Brief</h2>
                </div>
                <button
                  type="button"
                  onClick={onRebuildPlanFromBrief}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#143D36] hover:text-[#0E2C27] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Rebuild
                </button>
              </div>

              <div className="mt-5 space-y-5">
                {/* Occasion */}
                <div>
                  <label htmlFor="occasion-select" className="block text-xs font-medium text-[#4B5563]">
                    Party type
                  </label>
                  <select
                    id="occasion-select"
                    value={brief.occasion}
                    onChange={(e) => {
                      const occ = OCCASIONS.find((o) => o.id === e.target.value);
                      onUpdateBrief({
                        ...brief,
                        occasion: e.target.value as EventBrief['occasion'],
                        guestCount: occ ? occ.defaultGuests : brief.guestCount,
                        budget: occ ? occ.defaultBudget : brief.budget,
                      });
                    }}
                    className="mt-1.5 w-full rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#143D36] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#143D36]/20"
                  >
                    {OCCASIONS.map((occ) => (
                      <option key={occ.id} value={occ.id}>
                        {occ.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Guest Count */}
                <div>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="guest-range" className="text-xs font-medium text-[#4B5563]">
                      Guest count
                    </label>
                    <span className="font-mono text-sm font-medium tabular-nums text-[#111827]">
                      {brief.guestCount} guests
                    </span>
                  </div>
                  <input
                    id="guest-range"
                    type="range"
                    min={4}
                    max={60}
                    step={1}
                    value={brief.guestCount}
                    onChange={(e) => onUpdateBrief({ ...brief, guestCount: Number(e.target.value) })}
                    className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#E5E7E5] accent-[#143D36]"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-[#6B7280]">
                    <span>4</span>
                    <span>30</span>
                    <span>60</span>
                  </div>
                </div>

                {/* Budget */}
                <div>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="budget-range" className="text-xs font-medium text-[#4B5563]">
                      Total budget
                    </label>
                    <span className="font-mono text-sm font-medium tabular-nums text-[#111827]">
                      {formatCurrency(brief.budget)}
                    </span>
                  </div>
                  <input
                    id="budget-range"
                    type="range"
                    min={120}
                    max={1200}
                    step={20}
                    value={brief.budget}
                    onChange={(e) => onUpdateBrief({ ...brief, budget: Number(e.target.value) })}
                    className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#E5E7E5] accent-[#143D36]"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-[#6B7280]">
                    <span>$120</span>
                    <span>$660</span>
                    <span>$1,200</span>
                  </div>
                </div>

                {/* Theme */}
                <div>
                  <p className="text-xs font-medium text-[#4B5563]">Theme</p>
                  <div className="mt-2 grid grid-cols-1 gap-1.5">
                    {THEMES.map((theme) => {
                      const active = brief.theme === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => onUpdateBrief({ ...brief, theme: theme.id })}
                          className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                            active
                              ? 'border-[#143D36] bg-[#E9F0EE] text-[#0E2C27]'
                              : 'border-[#E5E7E5] bg-white text-[#374151] hover:border-[#C7CDC7]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: theme.swatch }}
                              aria-hidden="true"
                            />
                            <span className="font-medium whitespace-nowrap">{theme.label}</span>
                          </span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#143D36]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Venue */}
                <div>
                  <p className="text-xs font-medium text-[#4B5563]">Venue</p>
                  <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-[#F1F3F1] p-1">
                    {(['indoor', 'outdoor'] as const).map((venue) => {
                      const active = brief.venue === venue;
                      return (
                        <button
                          key={venue}
                          type="button"
                          onClick={() => onUpdateBrief({ ...brief, venue })}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                            active ? 'bg-white text-[#111827] shadow-sm' : 'text-[#4B5563] hover:text-[#111827]'
                          }`}
                        >
                          {venue}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dietary Preferences */}
                <div>
                  <p className="text-xs font-medium text-[#4B5563]">Dietary preferences</p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {DIETARY_OPTIONS.map((opt) => {
                      const active = brief.dietary.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleDietary(opt.id)}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'border-[#143D36] bg-[#143D36] text-white'
                              : 'border-[#E5E7E5] bg-white text-[#374151] hover:border-[#C7CDC7]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Special Requests */}
                <div>
                  <label htmlFor="special-requests" className="block text-xs font-medium text-[#4B5563]">
                    Special requests
                  </label>
                  <textarea
                    id="special-requests"
                    rows={2}
                    value={brief.specialRequests}
                    onChange={(e) => onUpdateBrief({ ...brief, specialRequests: e.target.value })}
                    placeholder="e.g., Plastic-free, no glass, flame-free lighting, easy cleanup..."
                    className="mt-1.5 w-full resize-none rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 text-xs leading-relaxed text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#143D36] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#143D36]/20"
                  />
                  <div className="mt-2 flex flex-wrap gap-1">
                    {SPECIAL_REQUEST_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => appendSpecialPreset(preset)}
                        className="rounded border border-[#DCE0DC] bg-[#FAFAFA] px-2 py-0.5 text-[11px] text-[#4B5563] hover:border-[#143D36] hover:text-[#143D36]"
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={onRebuildPlanFromBrief}
                    className="w-full rounded-lg bg-[#143D36] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0E2C27]"
                  >
                    Generate shopping plan
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeJourneyStep('review')}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D4D8D4] bg-white px-4 py-2 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F4F6F4]"
                  >
                    Next: Review list ({bag.length} items)
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </aside>

            {/* Right: Conversational CymbalMart Shopping Agent */}
            <div className="flex flex-col rounded-xl border border-[#E5E7E5] bg-white lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7E5] px-6 py-4">
                <div>
                  <h2 className="font-display text-lg font-medium text-[#111827]">
                    CymbalMart Shopping Agent
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Voice &amp; text recommendations from built-in catalog rules · Zero external calls
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  {voice.isSynthesisSupported && (
                    <button
                      type="button"
                      onClick={() => voice.setAutoSpeak(!voice.autoSpeak)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        voice.autoSpeak
                          ? 'border-[#143D36] bg-[#E9F0EE] text-[#0E2C27]'
                          : 'border-[#DCE0DC] bg-white text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      {voice.autoSpeak ? (
                        <Volume2 className="h-3.5 w-3.5" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
                      {voice.autoSpeak ? 'Voice replies on' : 'Voice replies off'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigateTab('catalog')}
                    className="text-xs font-medium text-[#143D36] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
                  >
                    Browse full catalog
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6" style={{ maxHeight: '620px' }}>
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={msg.role === 'user' ? 'flex justify-end' : 'space-y-4'}
                  >
                    {msg.role === 'user' ? (
                      <div className="max-w-lg rounded-xl bg-[#143D36] px-4 py-3 text-sm leading-relaxed text-white">
                        <p>{msg.text}</p>
                        <p className="mt-1.5 text-[11px] text-white/70">{msg.timestamp}</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="max-w-2xl">
                          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#6B7280]">
                            <span>CymbalMart Agent · {msg.timestamp}</span>
                            {voice.isSynthesisSupported && (
                              <button
                                type="button"
                                onClick={() =>
                                  voice.isSpeaking ? voice.stopSpeaking() : voice.speak(msg.text)
                                }
                                className="inline-flex items-center gap-1 text-[#143D36] hover:underline"
                              >
                                {voice.isSpeaking ? (
                                  <>
                                    <Square className="h-2.5 w-2.5 fill-current" />
                                    Stop audio
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="h-3 w-3" />
                                    Read aloud
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                          <p className="mt-1 text-[15px] leading-relaxed text-[#1F2937]">{msg.text}</p>
                        </div>

                        {msg.suggestions && msg.suggestions.length > 0 && (
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {msg.suggestions.map(({ item, quantity, reason }) => {
                              const qtyInBag = bagMap.get(item.id) ?? 0;
                              const recommended = getRecommendedQty(item, brief.guestCount);
                              return (
                                <div
                                  key={item.id}
                                  className="flex flex-col justify-between rounded-lg border border-[#E5E7E5] bg-[#FAFAFA] p-3 transition-colors hover:border-[#C7CDC7]"
                                >
                                  <div className="flex gap-3">
                                    <button
                                      type="button"
                                      onClick={() => onInspectItem(item)}
                                      className="h-16 w-16 shrink-0 overflow-hidden rounded-md bg-[#E9ECE9]"
                                    >
                                      <SafeImage
                                        src={item.image}
                                        alt={item.name}
                                        className="h-full w-full object-cover"
                                        fallbackTone={item.accentTone}
                                      />
                                    </button>
                                    <div className="min-w-0 flex-1">
                                      <button
                                        type="button"
                                        onClick={() => onInspectItem(item)}
                                        className="block truncate text-left text-sm font-medium text-[#111827] hover:underline"
                                      >
                                        {item.name}
                                      </button>
                                      <p className="mt-0.5 text-xs text-[#6B7280]">
                                        {item.unitLabel} · {item.tier}
                                      </p>
                                      <p className="mt-1 font-mono text-xs tabular-nums text-[#111827]">
                                        {formatCurrency(item.price)} × {quantity} = {formatCurrency(item.price * quantity)}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E5E7E5] pt-2.5">
                                    <span className="truncate text-[11px] text-[#6B7280]">{reason}</span>
                                    <button
                                      type="button"
                                      onClick={() => onAddToBag(item.id, recommended)}
                                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#143D36] px-2.5 py-1 text-xs font-medium text-[#143D36] transition-colors hover:bg-[#143D36] hover:text-white whitespace-nowrap"
                                    >
                                      {qtyInBag > 0 ? (
                                        <>
                                          <Check className="h-3 w-3" />
                                          In bag ({qtyInBag})
                                        </>
                                      ) : (
                                        <>
                                          <Plus className="h-3 w-3" />
                                          Add ×{quantity}
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {msg.canApplyPlan && (msg.fullPlanItems ?? msg.suggestions) && msg.planLabel && (
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                onApplyPlan(msg.fullPlanItems ?? msg.suggestions!);
                                onChangeJourneyStep('review');
                              }}
                              className="inline-flex items-center gap-2 rounded-lg bg-[#143D36] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0E2C27] whitespace-nowrap shrink-0"
                            >
                              <Check className="h-3.5 w-3.5" />
                              {msg.planLabel} &amp; review
                            </button>
                            <button
                              type="button"
                              onClick={() => onSendPrompt('What am I missing from my bag?')}
                              className="text-xs font-medium text-[#4B5563] underline-offset-4 hover:text-[#111827] hover:underline whitespace-nowrap shrink-0"
                            >
                              Check bag gaps
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                <div ref={endRef} />
              </div>

              {/* Quick Prompt Bar & Input */}
              <div className="rounded-b-xl border-t border-[#E5E7E5] bg-[#FAFAFA] px-6 py-4">
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => onSendPrompt(prompt)}
                      className="rounded-md border border-[#DCE0DC] bg-white px-2.5 py-1 text-xs text-[#374151] transition-colors hover:border-[#143D36] hover:text-[#143D36]"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                {(voice.isListening || voice.isSpeaking || voice.error || !voice.isRecognitionSupported) && (
                  <div className="mb-3 rounded-lg border border-[#E5E7E5] bg-white px-3 py-2 text-xs">
                    {voice.isListening ? (
                      <div className="flex items-center justify-between gap-3 text-[#143D36]">
                        <span className="truncate font-medium">
                          Listening: {voice.interimTranscript || 'Try “Outdoor birthday for 20, $400 budget, no glass”'}
                        </span>
                        <button
                          type="button"
                          onClick={voice.stopListening}
                          className="shrink-0 font-medium underline"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : voice.isSpeaking ? (
                      <div className="flex items-center justify-between gap-3 text-[#143D36]">
                        <span className="font-medium">Reading recommendation aloud...</span>
                        <button
                          type="button"
                          onClick={voice.stopSpeaking}
                          className="shrink-0 font-medium underline"
                        >
                          Stop
                        </button>
                      </div>
                    ) : voice.error ? (
                      <p role="alert" className="text-[#991B1B]">
                        {voice.error}
                      </p>
                    ) : (
                      <p className="text-[#6B7280]">
                        Voice input is unavailable in this browser — type your request below instead.
                      </p>
                    )}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="flex gap-2">
                  <label htmlFor="agent-prompt-input" className="sr-only">
                    Ask the CymbalMart shopping agent
                  </label>
                  <input
                    id="agent-prompt-input"
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={
                      voice.isListening
                        ? 'Listening...'
                        : 'Speak or type: “Outdoor birthday for 20, $400 budget, vegan”'
                    }
                    className="flex-1 rounded-lg border border-[#D4D8D4] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#143D36] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#143D36]/20"
                  />
                  {voice.isRecognitionSupported ? (
                    <button
                      type="button"
                      onClick={handleToggleMic}
                      aria-label={voice.isListening ? 'Stop voice input' : 'Start voice input'}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                        voice.isListening
                          ? 'border-[#991B1B] bg-[#991B1B] text-white'
                          : 'border-[#D4D8D4] bg-white text-[#111827] hover:border-[#143D36] hover:text-[#143D36]'
                      }`}
                    >
                      {voice.isListening ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-current" />
                          Stop
                        </>
                      ) : (
                        <>
                          <Mic className="h-4 w-4" />
                          Speak
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-label="Voice input unavailable in this browser"
                      title="Voice input unavailable — use text input"
                      className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-[#E5E7E5] bg-[#F4F6F4] px-3 py-2.5 text-xs font-medium text-[#9CA3AF] whitespace-nowrap shrink-0"
                    >
                      <MicOff className="h-4 w-4" />
                      Text mode
                    </button>
                  )}
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#143D36] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0E2C27] whitespace-nowrap shrink-0"
                  >
                    <Send className="h-4 w-4" />
                    Ask
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Review List & Align to Budget */}
        {journeyStep === 'review' && (
          <ReviewStep
            brief={brief}
            bag={bag}
            bundleDiscountAmount={bundleDiscountAmount}
            bundleDiscountLabel={bundleDiscountLabel}
            autoScaleGuests={autoScaleGuests}
            onToggleAutoScaleGuests={onToggleAutoScaleGuests}
            onUpdateBudget={onUpdateBudget}
            onUpdateQty={onUpdateQty}
            onUpdateCustomPrice={onUpdateCustomPrice}
            onAddCustomItem={onAddCustomItem}
            onSwapItem={onSwapItem}
            onAddToBag={onAddToBag}
            onAutoFitBudget={onAutoFitBudget}
            onRescaleAllToGuests={onRescaleAllToGuests}
            onInspectItem={onInspectItem}
            onBackToDefine={() => onChangeJourneyStep('define')}
            onProceedToCheckout={() => onChangeJourneyStep('checkout')}
          />
        )}

        {/* Step 3: Refine Constraints & Checkout */}
        {journeyStep === 'checkout' && (
          <CheckoutStep
            brief={brief}
            bag={bag}
            bundleDiscountAmount={bundleDiscountAmount}
            bundleDiscountLabel={bundleDiscountLabel}
            onUpdateQty={onUpdateQty}
            onApplyQuickConstraint={onApplyQuickConstraint}
            onAutoFitBudget={onAutoFitBudget}
            onBackToReview={() => onChangeJourneyStep('review')}
            onOpenChecklist={() => onNavigateTab('checklist')}
            onResetOrder={onResetOrder}
          />
        )}
      </section>
    </div>
  );
}
