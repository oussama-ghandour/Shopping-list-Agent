import {
  CATALOG,
  CATEGORIES,
  OCCASIONS,
  THEMES,
  formatCurrency,
  getRecommendedQty,
  type CatalogItem,
  type CategoryId,
  type DietaryTag,
  type OccasionId,
  type ThemeId,
} from '../data/catalog';

export interface EventBrief {
  occasion: OccasionId;
  theme: ThemeId;
  guestCount: number;
  budget: number;
  dietary: DietaryTag[];
  venue: 'indoor' | 'outdoor';
  specialRequests: string;
}

export interface CustomBagItem {
  name: string;
  category: CategoryId;
  unitPrice: number;
  unitLabel?: string;
}

export interface BagLine {
  itemId: string;
  quantity: number;
  custom?: CustomBagItem;
}

export interface ResolvedBagLine {
  line: BagLine;
  name: string;
  brand: string;
  category: CategoryId;
  unitPrice: number;
  unitLabel: string;
  tierLabel: string;
  lineTotal: number;
  isCustom: boolean;
  catalogItem?: CatalogItem;
}

export interface PlanItemSuggestion {
  item: CatalogItem;
  quantity: number;
  reason: string;
}

export interface AgentMessage {
  id: string;
  role: 'agent' | 'user';
  text: string;
  timestamp: string;
  suggestions?: PlanItemSuggestion[];
  fullPlanItems?: PlanItemSuggestion[];
  canApplyPlan?: boolean;
  planLabel?: string;
}

export const DEFAULT_BRIEF: EventBrief = {
  occasion: 'dinner-party',
  theme: 'candlelit',
  guestCount: 12,
  budget: 360,
  dietary: [],
  venue: 'indoor',
  specialRequests: '',
};

export const QUICK_PROMPTS = [
  'Garden brunch for 16, $320 budget, botanical theme, vegan',
  'Rooftop cocktail night for 20 guests, under $450, no glass',
  'Kids birthday party for 15, budget $220, playful theme',
  'Reusable & plastic-free setup, lower the cost',
  'What am I missing from my bag?',
  'Upgrade the drinks and lighting',
];

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getCatalogItem(id: string): CatalogItem | undefined {
  return CATALOG.find((item) => item.id === id);
}

export function getSwapAlternatives(item: CatalogItem): CatalogItem[] {
  return CATALOG.filter((candidate) => candidate.swapGroup === item.swapGroup && candidate.id !== item.id).sort(
    (a, b) => a.price - b.price
  );
}

export function resolveBagLine(line: BagLine): ResolvedBagLine | undefined {
  if (line.custom) {
    const unitPrice = Math.max(0, Number(line.custom.unitPrice) || 0);
    return {
      line,
      name: line.custom.name,
      brand: 'Custom item',
      category: line.custom.category,
      unitPrice,
      unitLabel: line.custom.unitLabel || '1 unit',
      tierLabel: 'custom',
      lineTotal: unitPrice * line.quantity,
      isCustom: true,
    };
  }
  const item = getCatalogItem(line.itemId);
  if (!item) return undefined;
  return {
    line,
    name: item.name,
    brand: item.brand,
    category: item.category,
    unitPrice: item.price,
    unitLabel: item.unitLabel,
    tierLabel: item.tier,
    lineTotal: item.price * line.quantity,
    isCustom: false,
    catalogItem: item,
  };
}

export function calculateBagSubtotal(bag: BagLine[]): number {
  return bag.reduce((sum, line) => {
    const resolved = resolveBagLine(line);
    return sum + (resolved ? resolved.lineTotal : 0);
  }, 0);
}

function scoreItemForBrief(item: CatalogItem, brief: EventBrief): number {
  let score = 0;
  if (item.occasions.includes(brief.occasion)) score += 6;
  if (item.themes.includes(brief.theme)) score += 4;
  if (item.isEssential) score += 3;

  for (const tag of brief.dietary) {
    if (item.dietary.includes(tag)) score += 5;
  }

  if (brief.venue === 'outdoor') {
    if (item.id === 'dc-festoon-lights' || item.id === 'dr-recycled-tumblers' || item.id === 'tw-bamboo-plates') {
      score += 5;
    }
    if (item.id === 'dc-glass-holders' || item.id === 'tw-porcelain-rim') {
      score -= 3;
    }
  } else if (item.id === 'dc-beeswax-tapers' || item.id === 'dr-coupe-glasses') {
    score += 2;
  }

  if (brief.occasion === 'kids-party') {
    if (item.dietary.includes('kid-friendly')) score += 6;
    if (item.tier === 'reserve') score -= 5;
  }

  // Special requests scoring adjustments
  const req = (brief.specialRequests || '').toLowerCase();
  if (req) {
    if (/plastic[- ]?free|eco|sustainable|compost|green/.test(req)) {
      if (['tw-bamboo-plates', 'tw-linen-napkins', 'tw-birch-cutlery', 'dr-coupe-glasses', 'es-cleanup-kit', 'fv-linen-favor-boxes'].includes(item.id)) {
        score += 7;
      }
      if (['dr-recycled-tumblers'].includes(item.id)) score -= 4;
    }
    if (/reusable|no disposable|ceramic|linen/.test(req)) {
      if (['tw-stoneware-plates', 'tw-linen-napkins', 'tw-brass-flatware', 'dr-coupe-glasses', 'tw-linen-runner'].includes(item.id)) {
        score += 8;
      }
      if (['tw-bamboo-plates', 'tw-paper-napkins', 'tw-birch-cutlery'].includes(item.id)) score -= 6;
    }
    if (/no glass|shatterproof|unbreakable|pool/.test(req)) {
      if (item.id === 'dr-recycled-tumblers' || item.id === 'dc-festoon-lights') score += 8;
      if (item.id === 'dr-coupe-glasses' || item.id === 'dc-glass-holders') score -= 9;
    }
    if (/no candle|no open flame|flame[- ]?free/.test(req)) {
      if (item.id === 'dc-festoon-lights' || item.id === 'dc-paper-lanterns') score += 8;
      if (item.id === 'dc-beeswax-tapers' || item.id === 'dc-tea-lights' || item.id === 'dc-glass-holders') score -= 12;
    }
    if (/low[- ]?cleanup|easy cleanup|no dishes|disposable/.test(req)) {
      if (['tw-bamboo-plates', 'tw-paper-napkins', 'tw-birch-cutlery', 'es-cleanup-kit', 'dr-recycled-tumblers'].includes(item.id)) {
        score += 8;
      }
      if (['tw-stoneware-plates', 'tw-linen-napkins', 'tw-porcelain-rim'].includes(item.id)) score -= 5;
    }
    if (/no favor|skip favor/.test(req) && item.category === 'favors') {
      score -= 10;
    }
    if (/extra drink|more drink|mocktail|zero[- ]?proof|sober/.test(req) && item.category === 'drinks') {
      score += 6;
    }
  }

  // Slight preference for mid-tier signature unless budget is tight
  const budgetPerGuest = brief.budget / Math.max(1, brief.guestCount);
  if (budgetPerGuest < 18 && item.tier === 'essential') score += 4;
  if (budgetPerGuest >= 18 && budgetPerGuest <= 36 && item.tier === 'signature') score += 3;
  if (budgetPerGuest > 36 && item.tier === 'reserve') score += 4;

  return score;
}

export function buildOptimizedPlan(brief: EventBrief, tierPreference?: 'budget' | 'upgrade'): PlanItemSuggestion[] {
  const req = (brief.specialRequests || '').toLowerCase();
  const skipFavors = /no favor|skip favor/.test(req);
  const skipCandles = /no candle|no open flame|flame[- ]?free/.test(req);

  const essentialGroups: { swapGroup: string; reason: string; optional?: boolean }[] = [
    { swapGroup: 'plates', reason: `Scaled for ${brief.guestCount} guests` },
    { swapGroup: 'napkins', reason: 'Matches table palette and guest count' },
    { swapGroup: 'flatware', reason: 'Place setting cutlery', optional: brief.occasion === 'cocktail-night' },
    ...(skipCandles
      ? [{ swapGroup: 'hanging-decor', reason: 'Flame-free ambient lighting per request' }]
      : [{ swapGroup: 'lighting', reason: 'Sets atmosphere for the room' }]),
    { swapGroup: 'florals', reason: 'Table centerpiece anchor', optional: brief.occasion === 'kids-party' },
    { swapGroup: 'grazing-main', reason: brief.dietary.includes('vegan') ? 'Matches plant-based preference' : 'Anchor shared food spread' },
    { swapGroup: 'crunch', reason: 'Pairs cleanly with spreads and dips' },
    { swapGroup: 'sweets', reason: 'Easy bite-size finish', optional: brief.budget / Math.max(1, brief.guestCount) < 16 },
    { swapGroup: 'primary-drink', reason: 'Chilled beverage coverage for guests' },
    { swapGroup: 'glassware', reason: /no glass|shatterproof/.test(req) ? 'Shatterproof cups per special request' : 'Pouring vessels scaled for headcount' },
    ...(skipFavors ? [] : [{ swapGroup: 'favors', reason: 'Thoughtful take-home accent', optional: brief.budget < 260 }]),
    { swapGroup: 'games', reason: 'Keeps guests engaged without clutter', optional: brief.budget < 240 },
    { swapGroup: 'cleanup', reason: /low[- ]?cleanup|easy cleanup/.test(req) ? 'Requested easy cleanup kit' : 'Zero-stress end-of-night reset', optional: !/low[- ]?cleanup|easy cleanup/.test(req) && brief.occasion !== 'kids-party' && brief.budget < 220 },
  ];

  if (brief.venue === 'outdoor' && !skipCandles) {
    essentialGroups.splice(4, 0, { swapGroup: 'hanging-decor', reason: 'Weather-ready outdoor ambience' });
  }

  let selected: PlanItemSuggestion[] = [];

  for (const group of essentialGroups) {
    if (group.optional && brief.budget < 250 && selected.length >= 6) continue;
    const candidates = CATALOG.filter((item) => item.swapGroup === group.swapGroup);
    if (candidates.length === 0) continue;

    // Dietary hard preference for food
    let pool = candidates;
    if (group.swapGroup === 'grazing-main' && brief.dietary.includes('vegan')) {
      const veganPool = candidates.filter((c) => c.dietary.includes('vegan'));
      if (veganPool.length > 0) pool = veganPool;
    }
    if (group.swapGroup === 'crunch' && brief.dietary.includes('gluten-free')) {
      const gfPool = candidates.filter((c) => c.dietary.includes('gluten-free'));
      if (gfPool.length > 0) pool = gfPool;
    }

    const ranked = [...pool].sort((a, b) => {
      if (tierPreference === 'budget') return a.price - b.price;
      if (tierPreference === 'upgrade') return b.price - a.price;
      return scoreItemForBrief(b, brief) - scoreItemForBrief(a, brief);
    });

    const chosen = ranked[0];
    selected.push({
      item: chosen,
      quantity: getRecommendedQty(chosen, brief.guestCount),
      reason: group.reason,
    });
  }

  const totalCost = (list: PlanItemSuggestion[]) =>
    list.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);

  // Automatic budget balancing: swap pricier items for cheaper alternatives inside same swapGroup
  if (tierPreference !== 'upgrade' && totalCost(selected) > brief.budget) {
    const sortedBySpend = [...selected].sort(
      (a, b) => b.item.price * b.quantity - a.item.price * a.quantity
    );
    for (const entry of sortedBySpend) {
      if (totalCost(selected) <= brief.budget) break;
      const cheaper = CATALOG.filter(
        (c) =>
          c.swapGroup === entry.item.swapGroup &&
          c.id !== entry.item.id &&
          (!brief.dietary.includes('vegan') || entry.item.category !== 'food' || c.dietary.includes('vegan')) &&
          (!brief.dietary.includes('gluten-free') || entry.item.swapGroup !== 'crunch' || c.dietary.includes('gluten-free'))
      )
        .map((c) => ({ item: c, qty: getRecommendedQty(c, brief.guestCount) }))
        .filter((c) => c.item.price * c.qty < entry.item.price * entry.quantity)
        .sort((a, b) => a.item.price * a.qty - b.item.price * b.qty);

      if (cheaper.length > 0) {
        const replacement = cheaper[0];
        selected = selected.map((s) =>
          s.item.id === entry.item.id
            ? {
                item: replacement.item,
                quantity: replacement.qty,
                reason: `Swapped to fit your ${formatCurrency(brief.budget)} budget`,
              }
            : s
        );
      }
    }

    // If still over budget, trim optional finishing categories (favors -> games -> sweets -> florals)
    const trimOrder = ['favors', 'games', 'hanging-decor', 'sweets', 'cleanup', 'flatware', 'florals'];
    for (const groupName of trimOrder) {
      if (totalCost(selected) <= brief.budget) break;
      selected = selected.filter((s) => s.item.swapGroup !== groupName);
    }
  }

  return selected;
}

export function getMissingCategories(bag: BagLine[]): CategoryId[] {
  const present = new Set<CategoryId>();
  for (const line of bag) {
    const resolved = resolveBagLine(line);
    if (resolved) present.add(resolved.category);
  }
  const core: CategoryId[] = ['tableware', 'decor', 'food', 'drinks', 'favors', 'essentials'];
  return core.filter((cat) => !present.has(cat));
}

export function autoFitBagToBudget(
  bag: BagLine[],
  brief: EventBrief
): {
  nextBag: BagLine[];
  swappedCount: number;
  trimmedCount: number;
  savedAmount: number;
} {
  let working = bag.map((line) => ({ ...line }));
  const startingTotal = calculateBagSubtotal(working);
  if (startingTotal <= brief.budget) {
    return { nextBag: working, swappedCount: 0, trimmedCount: 0, savedAmount: 0 };
  }

  let swappedCount = 0;
  let trimmedCount = 0;

  // Step 1: swap pricier lines for cheaper alternatives in the same swapGroup
  const sortedByLineSpend = [...working].sort((a, b) => {
    const ia = getCatalogItem(a.itemId);
    const ib = getCatalogItem(b.itemId);
    return (ib ? ib.price * b.quantity : 0) - (ia ? ia.price * a.quantity : 0);
  });

  for (const line of sortedByLineSpend) {
    if (calculateBagSubtotal(working) <= brief.budget) break;
    const current = getCatalogItem(line.itemId);
    if (!current) continue;
    const currentSpend = current.price * line.quantity;

    const candidates = CATALOG.filter(
      (c) =>
        c.swapGroup === current.swapGroup &&
        c.id !== current.id &&
        (!brief.dietary.includes('vegan') || current.category !== 'food' || c.dietary.includes('vegan')) &&
        (!brief.dietary.includes('gluten-free') || current.swapGroup !== 'crunch' || c.dietary.includes('gluten-free'))
    )
      .map((c) => ({ item: c, qty: getRecommendedQty(c, brief.guestCount) }))
      .filter((c) => c.item.price * c.qty < currentSpend)
      .sort((a, b) => a.item.price * a.qty - b.item.price * b.qty);

    if (candidates.length > 0) {
      const replacement = candidates[0];
      working = working.map((l) =>
        l.itemId === line.itemId ? { itemId: replacement.item.id, quantity: replacement.qty } : l
      );
      swappedCount += 1;
    }
  }

  // Step 2: trim optional finishing categories if still over budget
  const optionalOrder: CategoryId[] = ['favors', 'essentials', 'decor'];
  for (const cat of optionalOrder) {
    if (calculateBagSubtotal(working) <= brief.budget) break;
    const candidates = working
      .filter((l) => getCatalogItem(l.itemId)?.category === cat)
      .sort((a, b) => {
        const ia = getCatalogItem(a.itemId);
        const ib = getCatalogItem(b.itemId);
        return (ib ? ib.price * b.quantity : 0) - (ia ? ia.price * a.quantity : 0);
      });
    for (const candidate of candidates) {
      if (calculateBagSubtotal(working) <= brief.budget) break;
      // Keep at least one decor item if possible unless heavily over
      if (cat === 'decor' && working.filter((l) => getCatalogItem(l.itemId)?.category === 'decor').length <= 1) {
        continue;
      }
      working = working.filter((l) => l.itemId !== candidate.itemId);
      trimmedCount += 1;
    }
  }

  const endTotal = calculateBagSubtotal(working);
  return {
    nextBag: working,
    swappedCount,
    trimmedCount,
    savedAmount: Math.max(0, startingTotal - endTotal),
  };
}

export function parseBriefFromPrompt(prompt: string, current: EventBrief): {
  brief: EventBrief;
  changedFields: string[];
} {
  const lower = prompt.toLowerCase();
  const next: EventBrief = {
    ...current,
    dietary: [...current.dietary],
  };
  const changed: string[] = [];

  // Guest count extraction
  const guestMatch = lower.match(/\b(\d{1,3})\s*(?:guests?|people|persons?|friends|kids|adults|attendees|ppl)\b/) ||
    lower.match(/\bfor\s+(\d{1,3})\b/);
  if (guestMatch) {
    const n = Math.min(120, Math.max(2, parseInt(guestMatch[1], 10)));
    if (n !== next.guestCount) {
      next.guestCount = n;
      changed.push(`${n} guests`);
    }
  }

  // Relative guest adjustment
  const addGuestMatch = lower.match(/\b(?:add|plus|\+)\s*(\d{1,2})\s*(?:more\s*)?(?:guests?|people|friends)?\b/);
  if (addGuestMatch && !guestMatch) {
    const delta = parseInt(addGuestMatch[1], 10);
    if (delta > 0 && delta <= 60) {
      next.guestCount = Math.min(120, next.guestCount + delta);
      changed.push(`${next.guestCount} guests`);
    }
  }

  // Budget extraction
  const budgetMatch =
    lower.match(/\$\s*(\d{2,5})/) ||
    lower.match(/\b(?:budget|under|max|limit|around|spend)\s*(?:of\s*)?\$?\s*(\d{2,5})\b/);
  if (budgetMatch) {
    const b = Math.min(10000, Math.max(60, parseInt(budgetMatch[1], 10)));
    if (b !== next.budget) {
      next.budget = b;
      changed.push(`${formatCurrency(b)} budget`);
    }
  }

  // Occasion extraction
  const occasionKeywords: Record<OccasionId, string[]> = {
    'dinner-party': ['dinner', 'supper', 'seated meal', 'tasting'],
    birthday: ['birthday', 'bday', 'anniversary', 'milestone'],
    'garden-brunch': ['brunch', 'morning', 'lunch', 'tea party', 'bridal', 'baby shower'],
    'cocktail-night': ['cocktail', 'mixer', 'happy hour', 'aperitif', 'evening drinks', 'rooftop'],
    'kids-party': ['kid', 'child', 'children', 'toddler', 'playdate', 'dinosaur', 'craft'],
    'holiday-soiree': ['holiday', 'christmas', 'thanksgiving', 'new year', 'soiree', 'soirée', 'winter', 'festive'],
  };
  for (const [occ, words] of Object.entries(occasionKeywords) as [OccasionId, string[]][]) {
    if (words.some((w) => lower.includes(w))) {
      if (next.occasion !== occ) {
        next.occasion = occ;
        const label = OCCASIONS.find((o) => o.id === occ)?.label ?? occ;
        changed.push(label);
      }
      break;
    }
  }

  // Theme extraction
  const themeKeywords: Record<ThemeId, string[]> = {
    botanical: ['botanical', 'garden', 'eucalyptus', 'greenery', 'sage', 'nature', 'plant'],
    candlelit: ['candle', 'brass', 'gold', 'warm', 'romantic', 'intimate', 'amber'],
    monochrome: ['monochrome', 'minimal', 'modern', 'black and white', 'sleek', 'minimalist'],
    coastal: ['coastal', 'beach', 'linen', 'summer', 'breezy', 'mediterranean'],
    playful: ['playful', 'colorful', 'bright', 'fun', 'confetti', 'lantern', 'casual'],
  };
  for (const [theme, words] of Object.entries(themeKeywords) as [ThemeId, string[]][]) {
    if (words.some((w) => lower.includes(w))) {
      if (next.theme !== theme) {
        next.theme = theme;
        const label = THEMES.find((t) => t.id === theme)?.label ?? theme;
        changed.push(`${label} theme`);
      }
      break;
    }
  }

  // Venue
  if (lower.includes('outdoor') || lower.includes('garden') || lower.includes('rooftop') || lower.includes('backyard') || lower.includes('patio')) {
    if (next.venue !== 'outdoor') {
      next.venue = 'outdoor';
      changed.push('outdoor setup');
    }
  } else if (lower.includes('indoor') || lower.includes('dining room') || lower.includes('apartment') || lower.includes('living room')) {
    if (next.venue !== 'indoor') {
      next.venue = 'indoor';
      changed.push('indoor setup');
    }
  }

  // Dietary
  const dietaryMap: { tag: DietaryTag; words: string[]; label: string }[] = [
    { tag: 'vegan', words: ['vegan', 'plant-based', 'dairy-free', 'plant based'], label: 'vegan' },
    { tag: 'gluten-free', words: ['gluten-free', 'gluten free', 'celiac', 'gf'], label: 'gluten-free' },
    { tag: 'non-alcoholic', words: ['non-alcoholic', 'zero-proof', 'mocktail', 'alcohol-free', 'no alcohol'], label: 'non-alcoholic' },
    { tag: 'kid-friendly', words: ['kid-friendly', 'kid friendly', 'kids', 'nut-free'], label: 'kid-friendly' },
  ];
  for (const entry of dietaryMap) {
    if (entry.words.some((w) => lower.includes(w)) && !next.dietary.includes(entry.tag)) {
      next.dietary.push(entry.tag);
      changed.push(entry.label);
    }
  }

  // Special requests extraction
  const specialChecks: { pattern: RegExp; label: string }[] = [
    { pattern: /plastic[- ]?free|eco|sustainable|compost/, label: 'Plastic-free / eco' },
    { pattern: /reusable|no disposable/, label: 'Reusable tableware' },
    { pattern: /no glass|shatterproof|unbreakable/, label: 'No glass (shatterproof)' },
    { pattern: /no candle|no open flame|flame[- ]?free/, label: 'Flame-free lighting' },
    { pattern: /easy cleanup|low[- ]?cleanup|no dishes/, label: 'Easy cleanup' },
    { pattern: /no favor|skip favor/, label: 'Skip favors' },
  ];
  const existingReq = next.specialRequests || '';
  const addedNotes: string[] = [];
  for (const check of specialChecks) {
    if (check.pattern.test(lower) && !existingReq.toLowerCase().includes(check.label.toLowerCase())) {
      addedNotes.push(check.label);
      changed.push(check.label.toLowerCase());
    }
  }
  if (addedNotes.length > 0) {
    next.specialRequests = existingReq ? `${existingReq}; ${addedNotes.join('; ')}` : addedNotes.join('; ');
  }

  return { brief: next, changedFields: changed };
}

export function createInitialMessages(brief: EventBrief): AgentMessage[] {
  const initialPlan = buildOptimizedPlan(brief);
  const total = initialPlan.reduce((sum, s) => sum + s.item.price * s.quantity, 0);
  const occasionLabel = OCCASIONS.find((o) => o.id === brief.occasion)?.label ?? 'gathering';
  const themeLabel = THEMES.find((t) => t.id === brief.theme)?.label ?? 'classic';

  return [
    {
      id: 'msg-welcome',
      role: 'agent',
      timestamp: nowTimeLabel(),
      text: `Welcome to CymbalMart. I prepared a starting plan for your ${occasionLabel.toLowerCase()} — ${brief.guestCount} guests, ${themeLabel.toLowerCase()} styling, targeting ${formatCurrency(brief.budget)}. It totals ${formatCurrency(total)} with pack counts scaled automatically. Add any special requests or tell me how you want to adjust the list.`,
      suggestions: initialPlan.slice(0, 6),
      fullPlanItems: initialPlan,
      canApplyPlan: true,
      planLabel: `Apply full ${initialPlan.length}-item plan (${formatCurrency(total)})`,
    },
  ];
}

export function runAgentQuery(
  prompt: string,
  currentBrief: EventBrief,
  bag: BagLine[]
): {
  nextBrief: EventBrief;
  userMessage: AgentMessage;
  agentMessage: AgentMessage;
  fullPlan?: PlanItemSuggestion[];
} {
  const lower = prompt.toLowerCase().trim();
  const userMessage: AgentMessage = {
    id: makeId('usr'),
    role: 'user',
    text: prompt.trim(),
    timestamp: nowTimeLabel(),
  };

  // Intent 1: Gap analysis ("what am I missing", "check bag", "gaps")
  if (/(missing|gap|forgot|forget|still need|check (?:my )?(?:bag|cart|list))/.test(lower)) {
    const missingCats = getMissingCategories(bag);
    if (missingCats.length === 0) {
      return {
        nextBrief: currentBrief,
        userMessage,
        agentMessage: {
          id: makeId('agt'),
          role: 'agent',
          timestamp: nowTimeLabel(),
          text: `Your bag covers all six hosting essentials — tableware, decor, food, drinks, favors, and hosting prep. Current subtotal is ${formatCurrency(calculateBagSubtotal(bag))} (${formatCurrency(calculateBagSubtotal(bag) / Math.max(1, currentBrief.guestCount))} per guest). You can ask me to trim cost or swap any category for a different style.`,
        },
      };
    }

    const recs: PlanItemSuggestion[] = [];
    for (const cat of missingCats) {
      const top = CATALOG.filter((i) => i.category === cat).sort(
        (a, b) => scoreItemForBrief(b, currentBrief) - scoreItemForBrief(a, currentBrief)
      )[0];
      if (top) {
        recs.push({
          item: top,
          quantity: getRecommendedQty(top, currentBrief.guestCount),
          reason: `Fills missing ${CATEGORIES.find((c) => c.id === cat)?.shortLabel.toLowerCase()} slot`,
        });
      }
    }

    const names = missingCats.map((id) => CATEGORIES.find((c) => c.id === id)?.shortLabel.toLowerCase()).join(', ');
    return {
      nextBrief: currentBrief,
      userMessage,
      agentMessage: {
        id: makeId('agt'),
        role: 'agent',
        timestamp: nowTimeLabel(),
        text: `Your bag does not yet include ${names}. Here are matched picks scaled for ${currentBrief.guestCount} guests.`,
        suggestions: recs,
      },
    };
  }

  // Intent 2: Lower cost / cheaper / save money
  if (/(cheaper|lower cost|save|budget-friendly|affordable|cut cost|trim|less expensive)/.test(lower)) {
    const adjustedBudget = Math.max(100, Math.round(currentBrief.budget * 0.8));
    const nextBrief = { ...currentBrief, budget: Math.min(currentBrief.budget, adjustedBudget) };
    const plan = buildOptimizedPlan(nextBrief, 'budget');
    const total = plan.reduce((sum, s) => sum + s.item.price * s.quantity, 0);
    return {
      nextBrief,
      userMessage,
      fullPlan: plan,
      agentMessage: {
        id: makeId('agt'),
        role: 'agent',
        timestamp: nowTimeLabel(),
        text: `I shifted tableware, glassware, and decor toward essential tiers and adjusted your budget target to ${formatCurrency(nextBrief.budget)}. This lean setup covers ${nextBrief.guestCount} guests for ${formatCurrency(total)} (${formatCurrency(total / Math.max(1, nextBrief.guestCount))} per person).`,
        suggestions: plan.slice(0, 6),
        fullPlanItems: plan,
        canApplyPlan: true,
        planLabel: `Apply budget plan (${formatCurrency(total)})`,
      },
    };
  }

  // Intent 3: Upgrade / luxury / elevate
  if (/(upgrade|luxury|elevate|upscale|nicer|fancier|splurge|premium)/.test(lower)) {
    const nextBrief = { ...currentBrief };
    // Check specific category focus
    const mentionsDrinks = lower.includes('drink') || lower.includes('bar') || lower.includes('glass');
    const mentionsLighting = lower.includes('light') || lower.includes('candle') || lower.includes('decor');
    if (mentionsDrinks || mentionsLighting) {
      const targetCats: CategoryId[] = [];
      if (mentionsDrinks) targetCats.push('drinks');
      if (mentionsLighting) targetCats.push('decor');
      const upgrades = CATALOG.filter((i) => targetCats.includes(i.category) && i.tier !== 'essential')
        .sort((a, b) => b.price - a.price)
        .slice(0, 4)
        .map((item) => ({
          item,
          quantity: getRecommendedQty(item, nextBrief.guestCount),
          reason: 'Higher-tier hosting upgrade',
        }));

      return {
        nextBrief,
        userMessage,
        agentMessage: {
          id: makeId('agt'),
          role: 'agent',
          timestamp: nowTimeLabel(),
          text: `Here are the top signature and reserve upgrades for ${targetCats.join(' and ')}, sized for ${nextBrief.guestCount} guests.`,
          suggestions: upgrades,
        },
      };
    }

    const plan = buildOptimizedPlan(nextBrief, 'upgrade');
    const total = plan.reduce((sum, s) => sum + s.item.price * s.quantity, 0);
    return {
      nextBrief,
      userMessage,
      fullPlan: plan,
      agentMessage: {
        id: makeId('agt'),
        role: 'agent',
        timestamp: nowTimeLabel(),
        text: `I curated an elevated reserve-tier lineup featuring porcelain or stoneware, brushed brass, crystal coupes, and corked elderflower bottles. Total comes to ${formatCurrency(total)} for ${nextBrief.guestCount} guests.`,
        suggestions: plan.slice(0, 6),
        fullPlanItems: plan,
        canApplyPlan: true,
        planLabel: `Apply upgraded plan (${formatCurrency(total)})`,
      },
    };
  }

  // Intent 4: Category search (show candles / show drinks / show vegan food)
  const { brief: parsedBrief, changedFields } = parseBriefFromPrompt(prompt, currentBrief);
  const categoryKeywordMap: Record<CategoryId, string[]> = {
    tableware: ['plate', 'napkin', 'cutlery', 'flatware', 'linen', 'runner', 'tableware'],
    decor: ['candle', 'taper', 'lantern', 'vase', 'eucalyptus', 'light', 'decor', 'floral'],
    food: ['food', 'cheese', 'grazing', 'cracker', 'pastry', 'chocolate', 'snack', 'mezze', 'vegan'],
    drinks: ['drink', 'spritz', 'water', 'elderflower', 'coupe', 'glass', 'ice', 'bar'],
    favors: ['favor', 'trivia', 'card', 'match', 'salt', 'crayon', 'game', 'gift'],
    essentials: ['board', 'tong', 'cleanup', 'menu', 'place card', 'serving'],
  };

  if (changedFields.length === 0) {
    const matchedCats = (Object.entries(categoryKeywordMap) as [CategoryId, string[]][])
      .filter(([, words]) => words.some((w) => lower.includes(w)))
      .map(([cat]) => cat);

    if (matchedCats.length > 0) {
      const matches = CATALOG.filter((item) => {
        if (!matchedCats.includes(item.category)) return false;
        if (lower.includes('vegan') && !item.dietary.includes('vegan')) return false;
        if (lower.includes('gluten') && !item.dietary.includes('gluten-free')) return false;
        return true;
      })
        .sort((a, b) => scoreItemForBrief(b, parsedBrief) - scoreItemForBrief(a, parsedBrief))
        .slice(0, 4)
        .map((item) => ({
          item,
          quantity: getRecommendedQty(item, parsedBrief.guestCount),
          reason: `${CATEGORIES.find((c) => c.id === item.category)?.shortLabel} match for ${parsedBrief.guestCount} guests`,
        }));

      if (matches.length > 0) {
        return {
          nextBrief: parsedBrief,
          userMessage,
          agentMessage: {
            id: makeId('agt'),
            role: 'agent',
            timestamp: nowTimeLabel(),
            text: `Here are the strongest catalog matches for your request, with pack quantities calculated for ${parsedBrief.guestCount} guests.`,
            suggestions: matches,
          },
        };
      }
    }
  }

  // Default: Re-plan with updated brief
  const plan = buildOptimizedPlan(parsedBrief);
  const total = plan.reduce((sum, s) => sum + s.item.price * s.quantity, 0);
  const underBy = parsedBrief.budget - total;
  const occasionLabel = OCCASIONS.find((o) => o.id === parsedBrief.occasion)?.label ?? 'gathering';
  const themeLabel = THEMES.find((t) => t.id === parsedBrief.theme)?.label ?? 'classic';

  const summaryBits =
    changedFields.length > 0
      ? `Updated your brief (${changedFields.join(', ')}). `
      : `Refreshed your ${occasionLabel.toLowerCase()} plan. `;

  const budgetNote =
    underBy >= 0
      ? `The full ${plan.length}-item plan lands at ${formatCurrency(total)}, leaving ${formatCurrency(underBy)} of headroom.`
      : `Even trimmed to essential picks, this guest count lands at ${formatCurrency(total)} (${formatCurrency(Math.abs(underBy))} over ${formatCurrency(parsedBrief.budget)}). You can remove favors or lower guest count to hit your target.`;

  return {
    nextBrief: parsedBrief,
    userMessage,
    fullPlan: plan,
    agentMessage: {
      id: makeId('agt'),
      role: 'agent',
      timestamp: nowTimeLabel(),
      text: `${summaryBits}For ${parsedBrief.guestCount} guests with a ${themeLabel.toLowerCase()} ${parsedBrief.venue} setup: ${budgetNote}`,
      suggestions: plan.slice(0, 6),
      fullPlanItems: plan,
      canApplyPlan: true,
      planLabel: `Apply full ${plan.length}-item plan (${formatCurrency(total)})`,
    },
  };
}
