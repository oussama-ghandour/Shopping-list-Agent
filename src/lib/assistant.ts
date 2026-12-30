import {
  CATALOG,
  CATEGORIES,
  OCCASIONS,
  PARTY_BUNDLES,
  formatCurrency,
  getRecommendedQty,
  type CatalogItem,
  type CategoryId,
  type PartyBundle,
} from '../data/catalog';
import {
  calculateBagSubtotal,
  getCatalogItem,
  getMissingCategories,
  type BagLine,
  type EventBrief,
} from './agent';

export type AssistantActionType =
  | 'open-define'
  | 'open-review'
  | 'open-checkout'
  | 'open-catalog'
  | 'open-bundles'
  | 'open-checklist'
  | 'open-bag'
  | 'auto-fit-budget'
  | 'apply-constraint'
  | 'add-item'
  | 'apply-bundle';

export interface AssistantAction {
  label: string;
  type: AssistantActionType;
  payload?: string;
  quantity?: number;
}

export interface AssistantMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  timestamp: string;
  actions?: AssistantAction[];
}

export interface AssistantContext {
  brief: EventBrief;
  bag: BagLine[];
  netBagTotal: number;
  bundleDiscountAmount: number;
}

export const ASSISTANT_STARTERS = [
  'Delivery fees & pickup hours',
  'Am I within budget?',
  'Show vegan options',
  'Best bundle for my party',
  'Return policy',
];

function nowTime(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createAssistantWelcome(ctx: AssistantContext): AssistantMessage {
  const occasion = OCCASIONS.find((o) => o.id === ctx.brief.occasion)?.label ?? 'event';
  return {
    id: 'asst-welcome',
    role: 'assistant',
    timestamp: nowTime(),
    text: `Hi, I am the CymbalMart Assistant. I can help with delivery, pickup hours, returns, dietary options, product picks, and fitting your ${occasion.toLowerCase()} list to your ${formatCurrency(ctx.brief.budget)} budget.`,
    actions: [
      { label: 'Check budget status', type: 'open-review' },
      { label: 'Browse bundles', type: 'open-bundles' },
    ],
  };
}

function findMatchingItems(query: string, limit = 3): CatalogItem[] {
  const lower = query.toLowerCase();
  const scored = CATALOG.map((item) => {
    let score = 0;
    const hay = `${item.name} ${item.brand} ${item.category} ${item.description} ${item.dietary.join(' ')} ${item.themes.join(' ')}`.toLowerCase();
    const words = lower.split(/[^a-z0-9-]+/).filter((w) => w.length >= 3);
    for (const w of words) {
      if (['show', 'need', 'want', 'have', 'what', 'with', 'that', 'this', 'your', 'some', 'find', 'give', 'best', 'for', 'the', 'and'].includes(w)) {
        continue;
      }
      if (item.name.toLowerCase().includes(w)) score += 5;
      else if (item.category.toLowerCase().includes(w)) score += 3;
      else if (item.dietary.some((d) => d.includes(w))) score += 4;
      else if (hay.includes(w)) score += 2;
    }
    return { item, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.item.price - b.item.price);

  return scored.slice(0, limit).map((s) => s.item);
}

function pickBestBundle(brief: EventBrief): PartyBundle {
  return (
    PARTY_BUNDLES.find((b) => b.occasion === brief.occasion) ??
    PARTY_BUNDLES.find((b) => b.theme === brief.theme) ??
    PARTY_BUNDLES[0]
  );
}

export function replyFromAssistant(
  rawInput: string,
  ctx: AssistantContext
): { userMessage: AssistantMessage; assistantMessage: AssistantMessage } {
  const input = rawInput.trim();
  const lower = input.toLowerCase();

  const userMessage: AssistantMessage = {
    id: makeId('u'),
    role: 'user',
    text: input,
    timestamp: nowTime(),
  };

  const subtotal = calculateBagSubtotal(ctx.bag);
  const netTotal = ctx.netBagTotal;
  const remaining = ctx.brief.budget - netTotal;
  const guests = Math.max(1, ctx.brief.guestCount);

  // Greeting
  if (/^(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(lower)) {
    return {
      userMessage,
      assistantMessage: {
        id: makeId('a'),
        role: 'assistant',
        timestamp: nowTime(),
        text: `Hello! Ask me about CymbalMart pickup hours, delivery thresholds, returns, dietary picks, or how to trim your ${formatCurrency(netTotal)} shopping list.`,
        actions: [
          { label: 'Review my list', type: 'open-review' },
          { label: 'Open catalog', type: 'open-catalog' },
        ],
      },
    };
  }

  // Thanks / closing
  if (/\b(thanks|thank you|appreciate|great|awesome|perfect)\b/.test(lower) && lower.length < 40) {
    return {
      userMessage,
      assistantMessage: {
        id: makeId('a'),
        role: 'assistant',
        timestamp: nowTime(),
        text: 'Happy to help! When you are ready, you can review quantities against your budget or finalize pickup or delivery at checkout.',
        actions: [{ label: 'Go to checkout', type: 'open-checkout' }],
      },
    };
  }

  // Delivery / shipping / fees
  if (/(deliver|shipping|ship|fee|cost to ship|threshold|cold[- ]?pack|when will|lead time|how fast)/.test(lower)) {
    const away = Math.max(0, 250 - netTotal);
    const eligibility =
      away === 0
        ? `Your current list (${formatCurrency(netTotal)}) qualifies for free local delivery.`
        : `Add ${formatCurrency(away)} more to unlock free local delivery (otherwise $18 flat fee).`;
    return {
      userMessage,
      assistantMessage: {
        id: makeId('a'),
        role: 'assistant',
        timestamp: nowTime(),
        text: `Local delivery is free on orders over $250 ($18 under $250) with cold-packed transit for chilled grazing boxes and drinks. Standard lead times are 1–3 business days depending on the item. ${eligibility}`,
        actions: [
          { label: 'Go to checkout', type: 'open-checkout' },
          { label: 'Review list', type: 'open-review' },
        ],
      },
    };
  }

  // Curbside pickup / store hours / location
  if (/(pickup|curbside|store|hours|location|where|402|open|close|collect)/.test(lower)) {
    return {
      userMessage,
      assistantMessage: {
        id: makeId('a'),
        role: 'assistant',
        timestamp: nowTime(),
        text: 'Curbside pickup is free at CymbalMart Store #402, open daily 8:00 AM – 8:00 PM. Orders placed by 3:00 PM can be prepared within 2 hours inside your chosen pickup window.',
        actions: [{ label: 'Select pickup window', type: 'open-checkout' }],
      },
    };
  }

  // Returns / refunds / cancellations / exchanges
  if (/(return|refund|cancel|exchange|damaged|policy|broken)/.test(lower)) {
    return {
      userMessage,
      assistantMessage: {
        id: makeId('a'),
        role: 'assistant',
        timestamp: nowTime(),
        text: 'Unused tableware, decor, and favor packs can be returned within 30 days with your CymbalMart order number. Chilled food and open beverage cases are non-returnable, though damaged items are replaced at no cost.',
        actions: [{ label: 'View shopping bag', type: 'open-bag' }],
      },
    };
  }

  // Payment / API / privacy / local data
  if (/(payment|card|charge|api key|offline|privacy|real order|charged)/.test(lower)) {
    return {
      userMessage,
      assistantMessage: {
        id: makeId('a'),
        role: 'assistant',
        timestamp: nowTime(),
        text: 'This CymbalMart planner runs completely locally using built-in sample catalog data — no API key, external requests, or real payment processing are involved. Confirming a plan saves a sample order reference right in your browser.',
      },
    };
  }

  // Budget status / cheaper / save money
  if (/(budget|cost|total|price|save|cheaper|expensive|over budget|trim|auto[- ]?fit|how much)/.test(lower)) {
    const perGuest = netTotal / guests;
    if (ctx.bag.length === 0) {
      return {
        userMessage,
        assistantMessage: {
          id: makeId('a'),
          role: 'assistant',
          timestamp: nowTime(),
          text: `Your list is currently empty, and your budget target is ${formatCurrency(ctx.brief.budget)} for ${guests} guests (${formatCurrency(ctx.brief.budget / guests)}/guest). Start in Define event or load a curated bundle.`,
          actions: [
            { label: 'Define event', type: 'open-define' },
            { label: 'Explore bundles', type: 'open-bundles' },
          ],
        },
      };
    }

    if (remaining < 0) {
      return {
        userMessage,
        assistantMessage: {
          id: makeId('a'),
          role: 'assistant',
          timestamp: nowTime(),
          text: `Your current list totals ${formatCurrency(netTotal)} (${formatCurrency(perGuest)}/guest), which is ${formatCurrency(Math.abs(remaining))} over your ${formatCurrency(ctx.brief.budget)} target. I can automatically swap pricier packs down to essential tiers and trim optional extras.`,
          actions: [
            { label: `Auto-fit to ${formatCurrency(ctx.brief.budget)}`, type: 'auto-fit-budget' },
            { label: 'Review items', type: 'open-review' },
          ],
        },
      };
    }

    return {
      userMessage,
      assistantMessage: {
        id: makeId('a'),
        role: 'assistant',
        timestamp: nowTime(),
        text: `You are on target at ${formatCurrency(netTotal)} (${formatCurrency(perGuest)}/guest), leaving ${formatCurrency(remaining)} under your ${formatCurrency(ctx.brief.budget)} budget.${subtotal > netTotal ? ` Bundle savings of ${formatCurrency(ctx.bundleDiscountAmount)} are applied.` : ''}`,
        actions: [
          { label: 'Review list', type: 'open-review' },
          { label: 'Refine & checkout', type: 'open-checkout' },
        ],
      },
    };
  }

  // Missing items / bag summary / checklist
  if (/(missing|forgot|checklist|gap|what(?:'s| is) in my bag|bag status|summary|count|ready)/.test(lower)) {
    const missingCats = getMissingCategories(ctx.bag);
    const totalPacks = ctx.bag.reduce((sum, l) => sum + l.quantity, 0);
    if (missingCats.length === 0) {
      return {
        userMessage,
        assistantMessage: {
          id: makeId('a'),
          role: 'assistant',
          timestamp: nowTime(),
          text: `You have ${totalPacks} packs (${ctx.bag.length} items) covering all 6 hosting categories for ${guests} guests. You can inspect your prep timeline in Checklist or proceed straight to checkout.`,
          actions: [
            { label: 'Open checklist', type: 'open-checklist' },
            { label: 'Refine & checkout', type: 'open-checkout' },
          ],
        },
      };
    }
    const labels = missingCats
      .map((c: CategoryId) => CATEGORIES.find((meta) => meta.id === c)?.shortLabel)
      .filter(Boolean)
      .join(', ');
    return {
      userMessage,
      assistantMessage: {
        id: makeId('a'),
        role: 'assistant',
        timestamp: nowTime(),
        text: `Your bag has ${totalPacks} packs totaling ${formatCurrency(netTotal)}, and is missing these categories: ${labels}. Open Review list to add matching essentials with one click.`,
        actions: [
          { label: 'Review list & fill gaps', type: 'open-review' },
          { label: 'Open checklist', type: 'open-checklist' },
        ],
      },
    };
  }

  // Bundles recommendation
  if (/(bundle|package|pack|deal|discount|combo|preset)/.test(lower)) {
    const bundle = pickBestBundle(ctx.brief);
    const raw = bundle.itemIds.reduce((sum, id) => {
      const item = getCatalogItem(id);
      return sum + (item ? item.price * getRecommendedQty(item, guests) : 0);
    }, 0);
    const discounted = Math.round(raw * (1 - bundle.discountPercent / 100));
    return {
      userMessage,
      assistantMessage: {
        id: makeId('a'),
        role: 'assistant',
        timestamp: nowTime(),
        text: `For your event, I recommend the "${bundle.name}" bundle (${bundle.discountPercent}% off). Scaled for ${guests} guests, it drops from ${formatCurrency(raw)} to ${formatCurrency(discounted)}.`,
        actions: [
          { label: `Load ${bundle.name}`, type: 'apply-bundle', payload: bundle.id },
          { label: 'Compare all bundles', type: 'open-bundles' },
        ],
      },
    };
  }

  // Constraint / special request shortcuts
  const constraintRules: { pattern: RegExp; label: string; text: string }[] = [
    {
      pattern: /plastic[- ]?free|eco|sustainable|compost/,
      label: 'Make it plastic-free',
      text: 'I can shift your shopping list toward bamboo, birchwood, linen, and reusable glassware options.',
    },
    {
      pattern: /no glass|shatterproof|unbreakable|pool/,
      label: 'Switch to shatterproof (no glass)',
      text: 'I can swap fragile glassware and holders for clear shatterproof cups and outdoor-ready lighting.',
    },
    {
      pattern: /no candle|no open flame|flame[- ]?free/,
      label: 'Use flame-free lighting',
      text: 'I can replace beeswax tapers and votives with pleated paper lanterns and warm LED string lights.',
    },
    {
      pattern: /easy cleanup|low[- ]?cleanup|no dishes/,
      label: 'Prioritize easy cleanup',
      text: 'I can select compostable plates, linen-feel napkins, birch cutlery, and include the cleanup kit.',
    },
    {
      pattern: /skip favor|no favor/,
      label: 'Skip party favors to save',
      text: 'I can rebuild your plan without take-home favors to put more budget into food, drinks, or lighting.',
    },
  ];
  for (const rule of constraintRules) {
    if (rule.pattern.test(lower)) {
      return {
        userMessage,
        assistantMessage: {
          id: makeId('a'),
          role: 'assistant',
          timestamp: nowTime(),
          text: rule.text,
          actions: [
            { label: `Apply: ${rule.label}`, type: 'apply-constraint', payload: rule.label },
          ],
        },
      };
    }
  }

  // How it works / journey help
  if (/(how (?:do|does)|help|guide|start|steps|use this)/.test(lower)) {
    return {
      userMessage,
      assistantMessage: {
        id: makeId('a'),
        role: 'assistant',
        timestamp: nowTime(),
        text: 'Planning takes three quick steps: (1) Define event with your party type, theme, budget, guests, and special requests; (2) Review list to align totals and swap items; (3) Refine & checkout to choose curbside pickup or delivery and finalize your list.',
        actions: [
          { label: '1. Define event', type: 'open-define' },
          { label: '2. Review list', type: 'open-review' },
          { label: '3. Checkout', type: 'open-checkout' },
        ],
      },
    };
  }

  // Dietary or product search
  const matches = findMatchingItems(lower, 3);
  if (matches.length > 0) {
    const names = matches
      .map((m) => `${m.name} (${formatCurrency(m.price)}, rec ×${getRecommendedQty(m, guests)})`)
      .join('; ');
    return {
      userMessage,
      assistantMessage: {
        id: makeId('a'),
        role: 'assistant',
        timestamp: nowTime(),
        text: `Here are the closest matches from the CymbalMart catalog for ${guests} guests: ${names}.`,
        actions: matches.map((m) => ({
          label: `Add ${m.name}`,
          type: 'add-item',
          payload: m.id,
          quantity: getRecommendedQty(m, guests),
        })),
      },
    };
  }

  // Polite rule-based fallback
  return {
    userMessage,
    assistantMessage: {
      id: makeId('a'),
      role: 'assistant',
      timestamp: nowTime(),
      text: 'I can help with CymbalMart store hours, delivery fees, returns, budget status, bundle recommendations, special requests (like plastic-free or no glass), and searching our catalog for vegan, gluten-free, or themed items.',
      actions: [
        { label: 'Open catalog', type: 'open-catalog' },
        { label: 'Review my list', type: 'open-review' },
      ],
    },
  };
}
