import { useState } from 'react';
import { ArrowRight, Check, Plus, Trash2 } from 'lucide-react';
import {
  CHECKLIST_TEMPLATES,
  OCCASIONS,
  type CategoryId,
  type OccasionId,
} from '../data/catalog';
import { getMissingCategories, type BagLine } from '../lib/agent';

export interface CustomChecklistItem {
  id: string;
  label: string;
  timing: '1 week before' | '2 days before' | 'Day of event' | '2 hours before';
}

interface ChecklistViewProps {
  occasion: OccasionId;
  bag: BagLine[];
  completedIds: string[];
  customItems: CustomChecklistItem[];
  onToggleItem: (id: string) => void;
  onAddCustomItem: (label: string, timing: CustomChecklistItem['timing']) => void;
  onDeleteCustomItem: (id: string) => void;
  onBrowseCategory: (category: CategoryId) => void;
}

const TIMINGS: CustomChecklistItem['timing'][] = [
  '1 week before',
  '2 days before',
  'Day of event',
  '2 hours before',
];

export function ChecklistView({
  occasion,
  bag,
  completedIds,
  customItems,
  onToggleItem,
  onAddCustomItem,
  onDeleteCustomItem,
  onBrowseCategory,
}: ChecklistViewProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newTiming, setNewTiming] = useState<CustomChecklistItem['timing']>('2 days before');

  const occasionLabel = OCCASIONS.find((o) => o.id === occasion)?.label ?? 'Event';
  const missingCats = getMissingCategories(bag);

  const activeTemplates = CHECKLIST_TEMPLATES.filter((item) => item.occasions.includes(occasion));
  const totalTasks = activeTemplates.length + customItems.length;
  const doneCount =
    activeTemplates.filter((t) => completedIds.includes(t.id)).length +
    customItems.filter((c) => completedIds.includes(c.id)).length;
  const progress = totalTasks > 0 ? Math.round((doneCount / totalTasks) * 100) : 0;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    onAddCustomItem(trimmed, newTiming);
    setNewLabel('');
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E7E5] pb-6 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-3xl font-normal tracking-tight text-[#111827]">
            Hosting timeline &amp; checklist
          </h1>
          <p className="mt-1.5 text-sm text-[#4B5563]">
            Tailored for your {occasionLabel.toLowerCase()}. Linked items flag categories not yet in your shopping bag.
          </p>
        </div>

        <div className="w-full md:w-64">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-medium text-[#4B5563]">Preparation progress</span>
            <span className="font-mono font-medium tabular-nums text-[#111827]">
              {doneCount} / {totalTasks} ({progress}%)
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E5E7E5]">
            <div
              className="h-full rounded-full bg-[#143D36] transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      {/* Add Custom Task */}
      <form
        onSubmit={handleAdd}
        className="flex flex-col gap-3 rounded-xl border border-[#E5E7E5] bg-white p-4 sm:flex-row"
      >
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Add a custom task (e.g., Pick up fresh sourdough loaf, charge speaker)..."
          className="flex-1 rounded-lg border border-[#D4D8D4] bg-white px-3.5 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#143D36] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#143D36]/20"
        />
        <select
          aria-label="Task timing"
          value={newTiming}
          onChange={(e) => setNewTiming(e.target.value as CustomChecklistItem['timing'])}
          className="rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 text-sm text-[#374151] focus:border-[#143D36] focus:outline-none"
        >
          {TIMINGS.map((timing) => (
            <option key={timing} value={timing}>
              {timing}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#143D36] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0E2C27] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add task
        </button>
      </form>

      {/* Grouped Checklist Sections */}
      <div className="space-y-6">
        {TIMINGS.map((timing) => {
          const groupTemplates = activeTemplates.filter((item) => item.timing === timing);
          const groupCustom = customItems.filter((item) => item.timing === timing);
          if (groupTemplates.length === 0 && groupCustom.length === 0) return null;

          return (
            <section
              key={timing}
              className="overflow-hidden rounded-xl border border-[#E5E7E5] bg-white"
            >
              <div className="border-b border-[#E5E7E5] bg-[#FAFAFA] px-5 py-3">
                <h2 className="text-sm font-semibold text-[#111827]">{timing}</h2>
              </div>

              <ul className="divide-y divide-[#F1F2F1]">
                {groupTemplates.map((item) => {
                  const checked = completedIds.includes(item.id);
                  const needsCategory = item.linkedCategory && missingCats.includes(item.linkedCategory);
                  return (
                    <li key={item.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => onToggleItem(item.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                            checked
                              ? 'border-[#143D36] bg-[#143D36] text-white'
                              : 'border-[#C7CDC7] bg-white'
                          }`}
                        >
                          {checked && <Check className="h-3.5 w-3.5" />}
                        </span>
                        <span
                          className={`text-sm ${
                            checked ? 'text-[#9CA3AF] line-through' : 'text-[#111827]'
                          }`}
                        >
                          {item.label}
                        </span>
                      </button>

                      {needsCategory && item.linkedCategory && !checked && (
                        <button
                          type="button"
                          onClick={() => onBrowseCategory(item.linkedCategory!)}
                          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#9A7B3E] hover:text-[#7A5F2C] whitespace-nowrap"
                        >
                          Shop {item.linkedCategory}
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </li>
                  );
                })}

                {groupCustom.map((item) => {
                  const checked = completedIds.includes(item.id);
                  return (
                    <li key={item.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => onToggleItem(item.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                            checked
                              ? 'border-[#143D36] bg-[#143D36] text-white'
                              : 'border-[#C7CDC7] bg-white'
                          }`}
                        >
                          {checked && <Check className="h-3.5 w-3.5" />}
                        </span>
                        <span
                          className={`text-sm ${
                            checked ? 'text-[#9CA3AF] line-through' : 'text-[#111827]'
                          }`}
                        >
                          {item.label}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteCustomItem(item.id)}
                        aria-label={`Remove ${item.label}`}
                        className="text-[#9CA3AF] transition-colors hover:text-[#991B1B]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
