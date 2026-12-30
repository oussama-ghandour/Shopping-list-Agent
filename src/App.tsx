import { useEffect, useMemo, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import {
  PARTY_BUNDLES,
  formatCurrency,
  getRecommendedQty,
  type CatalogItem,
  type CategoryId,
  type PartyBundle,
} from './data/catalog';
import {
  DEFAULT_BRIEF,
  autoFitBagToBudget,
  buildOptimizedPlan,
  calculateBagSubtotal,
  createInitialMessages,
  getCatalogItem,
  getMissingCategories,
  parseBriefFromPrompt,
  runAgentQuery,
  type AgentMessage,
  type BagLine,
  type CustomBagItem,
  type EventBrief,
  type PlanItemSuggestion,
} from './lib/agent';
import { AssistantWidget } from './components/AssistantWidget';
import { BagDrawer } from './components/BagDrawer';
import { BundlesView } from './components/BundlesView';
import { CatalogView } from './components/CatalogView';
import { ChecklistView, type CustomChecklistItem } from './components/ChecklistView';
import { PlannerView, type JourneyStep } from './components/PlannerView';
import { ProductModal } from './components/ProductModal';
import type { AssistantAction } from './lib/assistant';

type TabId = 'planner' | 'catalog' | 'bundles' | 'checklist';

interface StoredState {
  brief: EventBrief;
  bag: BagLine[];
  activeBundleId: string | null;
  bundleDiscountPercent: number;
  bundleLabel: string | null;
  completedChecklist: string[];
  customChecklist: CustomChecklistItem[];
  autoScaleGuests?: boolean;
}

const STORAGE_KEY = 'cymbalmart_party_planner_v1';

function loadState(): StoredState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredState;
    if (parsed.brief && typeof parsed.brief.specialRequests !== 'string') {
      parsed.brief.specialRequests = '';
    }
    return parsed;
  } catch {
    return null;
  }
}

const NAV_TABS: { id: TabId; label: string }[] = [
  { id: 'planner', label: 'Planner' },
  { id: 'catalog', label: 'Catalog' },
  { id: 'bundles', label: 'Bundles' },
  { id: 'checklist', label: 'Checklist' },
];

export default function App() {
  const saved = useMemo(() => loadState(), []);

  const [tab, setTab] = useState<TabId>('planner');
  const [journeyStep, setJourneyStep] = useState<JourneyStep>('define');
  const [catalogInitialCategory, setCatalogInitialCategory] = useState<CategoryId | 'all'>('all');
  const [brief, setBrief] = useState<EventBrief>(saved?.brief ?? DEFAULT_BRIEF);
  const [bag, setBag] = useState<BagLine[]>(() => {
    if (saved?.bag && saved.bag.length > 0) return saved.bag;
    const starter = buildOptimizedPlan(DEFAULT_BRIEF);
    return starter.slice(0, 6).map((entry) => ({
      itemId: entry.item.id,
      quantity: entry.quantity,
    }));
  });
  const [activeBundle, setActiveBundle] = useState<{
    id: string | null;
    percent: number;
    label: string | null;
  }>({
    id: saved?.activeBundleId ?? null,
    percent: saved?.bundleDiscountPercent ?? 0,
    label: saved?.bundleLabel ?? null,
  });
  const [messages, setMessages] = useState<AgentMessage[]>(() =>
    createInitialMessages(saved?.brief ?? DEFAULT_BRIEF)
  );
  const [completedChecklist, setCompletedChecklist] = useState<string[]>(
    saved?.completedChecklist ?? []
  );
  const [customChecklist, setCustomChecklist] = useState<CustomChecklistItem[]>(
    saved?.customChecklist ?? []
  );
  const [autoScaleGuests, setAutoScaleGuests] = useState<boolean>(
    saved?.autoScaleGuests ?? true
  );
  const [bagOpen, setBagOpen] = useState(false);
  const [inspectedItem, setInspectedItem] = useState<CatalogItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      const payload: StoredState = {
        brief,
        bag,
        activeBundleId: activeBundle.id,
        bundleDiscountPercent: activeBundle.percent,
        bundleLabel: activeBundle.label,
        completedChecklist,
        customChecklist,
        autoScaleGuests,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }
  }, [brief, bag, activeBundle, completedChecklist, customChecklist, autoScaleGuests]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2800);
  };

  const bagItemCount = useMemo(
    () => bag.reduce((sum, line) => sum + line.quantity, 0),
    [bag]
  );
  const bagSubtotal = useMemo(() => calculateBagSubtotal(bag), [bag]);
  const bundleDiscountAmount = useMemo(() => {
    if (!activeBundle.id || activeBundle.percent <= 0) return 0;
    return Math.round(bagSubtotal * (activeBundle.percent / 100));
  }, [activeBundle, bagSubtotal]);
  const netBagTotal = Math.max(0, bagSubtotal - bundleDiscountAmount);
  const coveredCount = 6 - getMissingCategories(bag).length;

  const handleAddToBag = (itemId: string, quantity: number) => {
    const item = getCatalogItem(itemId);
    if (!item) return;
    setBag((prev) => {
      const existing = prev.find((line) => line.itemId === itemId);
      if (existing) {
        return prev.map((line) =>
          line.itemId === itemId ? { ...line, quantity: line.quantity + quantity } : line
        );
      }
      return [...prev, { itemId, quantity }];
    });
    showToast(`Added ${quantity}× ${item.name}`);
  };

  const handleUpdateBagQty = (itemId: string, quantity: number) => {
    setBag((prev) => {
      if (quantity <= 0) return prev.filter((line) => line.itemId !== itemId);
      return prev.map((line) => (line.itemId === itemId ? { ...line, quantity } : line));
    });
  };

  const handleSwapItem = (oldItemId: string, newItemId: string) => {
    const nextItem = getCatalogItem(newItemId);
    if (!nextItem) return;
    const recommendedQty = getRecommendedQty(nextItem, brief.guestCount);
    setBag((prev) => {
      const hasNew = prev.some((line) => line.itemId === newItemId);
      if (hasNew) {
        return prev
          .filter((line) => line.itemId !== oldItemId)
          .map((line) =>
            line.itemId === newItemId
              ? { ...line, quantity: Math.max(line.quantity, recommendedQty) }
              : line
          );
      }
      return prev.map((line) =>
        line.itemId === oldItemId ? { itemId: newItemId, quantity: recommendedQty } : line
      );
    });
    setActiveBundle({ id: null, percent: 0, label: null });
    showToast(`Swapped to ${nextItem.name}`);
  };

  const handleApplyPlan = (suggestions: PlanItemSuggestion[]) => {
    setBag(suggestions.map((s) => ({ itemId: s.item.id, quantity: s.quantity })));
    setActiveBundle({ id: null, percent: 0, label: null });
    const total = suggestions.reduce((sum, s) => sum + s.item.price * s.quantity, 0);
    showToast(`Applied ${suggestions.length}-item plan (${formatCurrency(total)})`);
  };

  const handleAutoFitBudget = () => {
    const result = autoFitBagToBudget(bag, brief);
    setBag(result.nextBag);
    setActiveBundle({ id: null, percent: 0, label: null });
    if (result.savedAmount > 0) {
      const actions: string[] = [];
      if (result.swappedCount > 0) actions.push(`swapped ${result.swappedCount}`);
      if (result.trimmedCount > 0) actions.push(`trimmed ${result.trimmedCount}`);
      showToast(`Saved ${formatCurrency(result.savedAmount)} (${actions.join(', ')})`);
    } else {
      showToast('List is already within your budget target');
    }
  };

  const handleUpdateQtyAndRecalc = (itemId: string, quantity: number) => {
    setBag((prev) => {
      if (quantity <= 0) return prev.filter((line) => line.itemId !== itemId);
      return prev.map((line) => (line.itemId === itemId ? { ...line, quantity } : line));
    });
  };

  const handleUpdateBudget = (budget: number) => {
    setBrief((prev) => ({ ...prev, budget }));
  };

  const handleUpdateBrief = (next: EventBrief) => {
    const guestChanged = next.guestCount !== brief.guestCount;
    setBrief(next);
    if (guestChanged && autoScaleGuests) {
      setBag((prev) =>
        prev.map((line) => {
          if (line.custom) return line;
          const item = getCatalogItem(line.itemId);
          if (!item) return line;
          return { ...line, quantity: getRecommendedQty(item, next.guestCount) };
        })
      );
    }
  };

  const handleAddCustomItem = (custom: CustomBagItem, quantity: number) => {
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setBag((prev) => [...prev, { itemId: id, quantity, custom }]);
    showToast(`Added ${quantity}× ${custom.name} (${formatCurrency(custom.unitPrice * quantity)})`);
  };

  const handleUpdateCustomPrice = (itemId: string, unitPrice: number) => {
    setBag((prev) =>
      prev.map((line) =>
        line.itemId === itemId && line.custom
          ? { ...line, custom: { ...line.custom, unitPrice } }
          : line
      )
    );
  };

  const handleRescaleAllToGuests = () => {
    setBag((prev) =>
      prev.map((line) => {
        if (line.custom) return line;
        const item = getCatalogItem(line.itemId);
        if (!item) return line;
        return { ...line, quantity: getRecommendedQty(item, brief.guestCount) };
      })
    );
    showToast(`Rescaled quantities for ${brief.guestCount} guests`);
  };

  const handleApplyQuickConstraint = (constraint: string) => {
    const { brief: updatedBrief } = parseBriefFromPrompt(constraint, brief);
    setBrief(updatedBrief);
    const plan = buildOptimizedPlan(updatedBrief);
    setBag(plan.map((s) => ({ itemId: s.item.id, quantity: s.quantity })));
    setActiveBundle({ id: null, percent: 0, label: null });
    showToast(`Updated list: ${constraint}`);
  };

  const handleApplyBundle = (bundle: PartyBundle) => {
    const nextBag: BagLine[] = [];
    for (const itemId of bundle.itemIds) {
      const item = getCatalogItem(itemId);
      if (!item) continue;
      nextBag.push({ itemId, quantity: getRecommendedQty(item, brief.guestCount) });
    }
    setBag(nextBag);
    setBrief((prev) => ({
      ...prev,
      occasion: bundle.occasion,
      theme: bundle.theme,
    }));
    setActiveBundle({
      id: bundle.id,
      percent: bundle.discountPercent,
      label: `${bundle.name} (${bundle.discountPercent}% off)`,
    });
    setTab('planner');
    setJourneyStep('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`Loaded ${bundle.name} into Review list`);
  };

  const handleSendPrompt = (prompt: string) => {
    const result = runAgentQuery(prompt, brief, bag);
    setBrief(result.nextBrief);
    setMessages((prev) => [...prev, result.userMessage, result.agentMessage]);
  };

  const handleRebuildPlanFromBrief = () => {
    const plan = buildOptimizedPlan(brief);
    const total = plan.reduce((sum, s) => sum + s.item.price * s.quantity, 0);
    const timestamp = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    setBag(plan.map((s) => ({ itemId: s.item.id, quantity: s.quantity })));
    setActiveBundle({ id: null, percent: 0, label: null });
    setMessages((prev) => [
      ...prev,
      {
        id: `agt-rebuild-${Date.now()}`,
        role: 'agent',
        timestamp,
        text: `Built a fresh CymbalMart list for ${brief.guestCount} guests (${brief.venue}, ${formatCurrency(brief.budget)} target${brief.specialRequests ? `, notes: ${brief.specialRequests}` : ''}). Total is ${formatCurrency(total)}.`,
        suggestions: plan.slice(0, 6),
        fullPlanItems: plan,
        canApplyPlan: true,
        planLabel: `Apply full ${plan.length}-item plan (${formatCurrency(total)})`,
      },
    ]);
    setJourneyStep('review');
    showToast('Shopping list updated — ready to review');
  };

  const handleResetOrder = () => {
    setBrief(DEFAULT_BRIEF);
    const starter = buildOptimizedPlan(DEFAULT_BRIEF);
    setBag(starter.map((s) => ({ itemId: s.item.id, quantity: s.quantity })));
    setActiveBundle({ id: null, percent: 0, label: null });
    setMessages(createInitialMessages(DEFAULT_BRIEF));
    setJourneyStep('define');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('Started a fresh CymbalMart event plan');
  };

  const handleBrowseCategory = (category: CategoryId) => {
    setCatalogInitialCategory(category);
    setTab('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleClearBag = () => {
    setBag([]);
    setActiveBundle({ id: null, percent: 0, label: null });
    showToast('Shopping bag cleared');
  };

  const handleAssistantAction = (action: AssistantAction) => {
    switch (action.type) {
      case 'open-define':
        setTab('planner');
        setJourneyStep('define');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'open-review':
        setTab('planner');
        setJourneyStep('review');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'open-checkout':
        setTab('planner');
        setJourneyStep('checkout');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'open-catalog':
        setCatalogInitialCategory('all');
        setTab('catalog');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'open-bundles':
        setTab('bundles');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'open-checklist':
        setTab('checklist');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'open-bag':
        setBagOpen(true);
        break;
      case 'auto-fit-budget':
        handleAutoFitBudget();
        setTab('planner');
        setJourneyStep('review');
        break;
      case 'apply-constraint':
        if (action.payload) {
          handleApplyQuickConstraint(action.payload);
          setTab('planner');
          setJourneyStep('review');
        }
        break;
      case 'add-item':
        if (action.payload) {
          handleAddToBag(action.payload, action.quantity ?? 1);
        }
        break;
      case 'apply-bundle':
        if (action.payload) {
          const bundle = PARTY_BUNDLES.find((b) => b.id === action.payload);
          if (bundle) handleApplyBundle(bundle);
        }
        break;
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F9F8] text-[#111827]">
      {/* Strict 3-Zone Single-Row Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-[#E5E7E5] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setTab('planner');
              setJourneyStep('define');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-xl font-medium tracking-tight text-[#111827] whitespace-nowrap shrink-0"
          >
            CymbalMart
          </button>

          {/* Zone 2: 4 Single-line Navigation Links */}
          <nav className="hidden items-center gap-7 md:flex" aria-label="Primary navigation">
            {NAV_TABS.map((nav) => {
              const active = tab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => {
                    if (nav.id === 'catalog') setCatalogInitialCategory('all');
                    setTab(nav.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`border-b-2 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#143D36] text-[#111827]'
                      : 'border-transparent text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {nav.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <button
            type="button"
            onClick={() => setBagOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#143D36] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0E2C27] whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span className="font-mono tabular-nums">Bag ({bagItemCount})</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        {/* Compact mobile navigation switcher */}
        <div className="mb-6 flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EFF1EF] p-1 md:hidden">
          {NAV_TABS.map((nav) => {
            const active = tab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => {
                  if (nav.id === 'catalog') setCatalogInitialCategory('all');
                  setTab(nav.id);
                }}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active ? 'bg-white text-[#111827] shadow-sm' : 'text-[#4B5563]'
                }`}
              >
                {nav.label}
              </button>
            );
          })}
        </div>

        {tab === 'planner' && (
          <PlannerView
            journeyStep={journeyStep}
            onChangeJourneyStep={(step) => {
              setJourneyStep(step);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            brief={brief}
            onUpdateBrief={handleUpdateBrief}
            messages={messages}
            onSendPrompt={handleSendPrompt}
            bag={bag}
            bagSubtotal={netBagTotal}
            bundleDiscountAmount={bundleDiscountAmount}
            bundleDiscountLabel={activeBundle.label}
            coveredCount={coveredCount}
            autoScaleGuests={autoScaleGuests}
            onToggleAutoScaleGuests={setAutoScaleGuests}
            onUpdateBudget={handleUpdateBudget}
            onAddToBag={handleAddToBag}
            onUpdateQty={handleUpdateQtyAndRecalc}
            onUpdateCustomPrice={handleUpdateCustomPrice}
            onAddCustomItem={handleAddCustomItem}
            onSwapItem={handleSwapItem}
            onApplyPlan={handleApplyPlan}
            onAutoFitBudget={handleAutoFitBudget}
            onRescaleAllToGuests={handleRescaleAllToGuests}
            onApplyQuickConstraint={handleApplyQuickConstraint}
            onInspectItem={setInspectedItem}
            onNavigateTab={(nextTab) => {
              if (nextTab === 'catalog') setCatalogInitialCategory('all');
              setTab(nextTab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onRebuildPlanFromBrief={handleRebuildPlanFromBrief}
            onResetOrder={handleResetOrder}
          />
        )}

        {tab === 'catalog' && (
          <CatalogView
            key={catalogInitialCategory}
            guestCount={brief.guestCount}
            bag={bag}
            initialCategory={catalogInitialCategory}
            onAddToBag={handleAddToBag}
            onInspectItem={setInspectedItem}
          />
        )}

        {tab === 'bundles' && (
          <BundlesView
            guestCount={brief.guestCount}
            onApplyBundle={handleApplyBundle}
            onInspectItem={setInspectedItem}
          />
        )}

        {tab === 'checklist' && (
          <ChecklistView
            occasion={brief.occasion}
            bag={bag}
            completedIds={completedChecklist}
            customItems={customChecklist}
            onToggleItem={(id) =>
              setCompletedChecklist((prev) =>
                prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
              )
            }
            onAddCustomItem={(label, timing) =>
              setCustomChecklist((prev) => [
                ...prev,
                { id: `custom-${Date.now()}`, label, timing },
              ])
            }
            onDeleteCustomItem={(id) => {
              setCustomChecklist((prev) => prev.filter((item) => item.id !== id));
              setCompletedChecklist((prev) => prev.filter((item) => item !== id));
            }}
            onBrowseCategory={handleBrowseCategory}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E5E7E5] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 py-6 text-xs text-[#6B7280] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>
            CymbalMart Party Planner — Built-in sample catalog. Runs locally in your browser without external APIs.
          </p>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => setTab('planner')} className="hover:text-[#111827]">
              Planner
            </button>
            <button type="button" onClick={() => setTab('catalog')} className="hover:text-[#111827]">
              Catalog
            </button>
            <button type="button" onClick={() => setTab('bundles')} className="hover:text-[#111827]">
              Bundles
            </button>
            <button type="button" onClick={() => setBagOpen(true)} className="hover:text-[#111827]">
              Shopping bag ({bagItemCount})
            </button>
          </div>
        </div>
      </footer>

      {/* Slide-over Bag Drawer */}
      <BagDrawer
        open={bagOpen}
        onClose={() => setBagOpen(false)}
        bag={bag}
        guestCount={brief.guestCount}
        budget={brief.budget}
        bundleDiscountLabel={activeBundle.label}
        bundleDiscountAmount={bundleDiscountAmount}
        onUpdateBudget={handleUpdateBudget}
        onUpdateQty={handleUpdateQtyAndRecalc}
        onSwapItem={handleSwapItem}
        onClearBag={handleClearBag}
        onProceedToCheckout={() => {
          setTab('planner');
          setJourneyStep('review');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Product Detail Modal */}
      <ProductModal
        item={inspectedItem}
        guestCount={brief.guestCount}
        qtyInBag={
          inspectedItem
            ? bag.find((line) => line.itemId === inspectedItem.id)?.quantity ?? 0
            : 0
        }
        onClose={() => setInspectedItem(null)}
        onAddToBag={handleAddToBag}
        onSelectItem={setInspectedItem}
      />

      {/* Built-in Rule-Based CymbalMart Assistant */}
      <AssistantWidget
        context={{
          brief,
          bag,
          netBagTotal,
          bundleDiscountAmount,
        }}
        onAction={handleAssistantAction}
      />

      {/* Subtle Toast Confirmation */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-[#111827] px-4 py-2.5 text-xs font-medium text-white shadow-lg sm:bottom-5 whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
