import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import type { CustomTabDef, PastelTone } from '../types';

const cn = (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(' ');

interface TabManagerBarProps {
  /** Tabs to display in order */
  tabs: CustomTabDef[];
  /** Currently active tab ID */
  activeId: string;
  /** Optional counts keyed by tab ID */
  counts?: Record<string, number>;
  /** Called when user selects a tab */
  onSelect: (id: string) => void;
  /** Optional "All" pill shown first */
  allLabel?: string;
  allId?: string;
  allCount?: number;
  /** Optional callback to add a new custom tab */
  onAddTab?: (label: string, tone: PastelTone) => void;
  /** Optional callback to delete a tab (IDs listed in protectedIds cannot be deleted) */
  onDeleteTab?: (id: string) => void;
  /** Optional callback to reorder tabs */
  onReorderTabs?: (next: CustomTabDef[]) => void;
  /** Tab IDs that cannot be deleted (e.g. built-in defaults) */
  protectedIds?: string[];
  /** Accent dot color styling */
  showDots?: boolean;
  /** Placeholder text for new tab input */
  addPlaceholder?: string;
  /** Button label for adding a tab */
  addButtonLabel?: string;
  className?: string;
  /** Compact mode for nested tree bars */
  compact?: boolean;
  /** Hide tab pills when not in Edit mode (useful when rendered alongside UnderlineTabs) */
  hidePillsWhenIdle?: boolean;
  /** Optional reset defaults button shown inside Edit mode */
  onResetTabs?: () => void;
  /** Minimum number of tabs that must remain (prevents deleting the last tab) */
  minTabs?: number;
}

const DOT_COLORS: Record<PastelTone, string> = {
  blue: 'bg-blue-500',
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  purple: 'bg-violet-500',
  red: 'bg-rose-500',
};

const TONE_CYCLE: PastelTone[] = ['blue', 'green', 'amber', 'purple', 'red'];

export const TabManagerBar: React.FC<TabManagerBarProps> = ({
  tabs,
  activeId,
  counts,
  onSelect,
  allLabel,
  allId = 'all',
  allCount,
  onAddTab,
  onDeleteTab,
  onReorderTabs,
  protectedIds = [],
  showDots = false,
  addPlaceholder = 'New tab name…',
  addButtonLabel = 'Add tab',
  className,
  compact = false,
  hidePillsWhenIdle = false,
  onResetTabs,
  minTabs = 0,
}) => {
  const [managing, setManaging] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftTone, setDraftTone] = useState<PastelTone>('blue');

  const canManage = Boolean(onDeleteTab || onReorderTabs);
  const protectedSet = new Set(protectedIds);

  const handleSubmitAdd = (e?: React.FormEvent) => {
    e?.preventDefault();
    const label = draftName.trim();
    if (!label || !onAddTab) return;
    onAddTab(label, draftTone);
    setDraftName('');
    setDraftTone(TONE_CYCLE[(tabs.length + 1) % TONE_CYCLE.length]);
    setAdding(false);
  };

  const moveTab = (index: number, delta: -1 | 1) => {
    if (!onReorderTabs) return;
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= tabs.length) return;
    const next = [...tabs];
    const [moved] = next.splice(index, 1);
    next.splice(nextIdx, 0, moved);
    onReorderTabs(next);
  };

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {allLabel && (
        <button
          type="button"
          onClick={() => onSelect(allId)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border font-semibold transition-all whitespace-nowrap',
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-[12px]',
            activeId === allId
              ? 'bg-[var(--hub-accent)] text-white border-[var(--hub-accent)] shadow-xs'
              : 'bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)] border-[var(--hub-border)] hover:text-[var(--hub-text)] hover:border-[var(--hub-accent)]/40'
          )}
        >
          <span>{allLabel}</span>
          {typeof allCount === 'number' && (
            <span
              className={cn(
                'tabular-nums text-[10px] font-bold',
                activeId === allId ? 'text-white/85' : 'text-[var(--hub-text-muted)]'
              )}
            >
              {allCount}
            </span>
          )}
        </button>
      )}

      {(!hidePillsWhenIdle || managing) && tabs.map((tab, idx) => {
        const isActive = activeId === tab.id;
        const count = counts?.[tab.id];
        const canDelete = Boolean(onDeleteTab && !protectedSet.has(tab.id) && tabs.length > minTabs);
        const dotClass = DOT_COLORS[tab.tone || TONE_CYCLE[idx % TONE_CYCLE.length]];

        if (managing) {
          return (
            <div
              key={tab.id}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border border-[var(--hub-border)] bg-[var(--hub-surface)]',
                compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px]'
              )}
            >
              {showDots && <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', dotClass)} />}
              <span className="font-semibold text-[var(--hub-text)] whitespace-nowrap max-w-[140px] truncate">
                {tab.label}
              </span>
              {onReorderTabs && (
                <>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveTab(idx, -1)}
                    title="Move left"
                    className="p-0.5 rounded-full text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-surface-soft)] disabled:opacity-30"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === tabs.length - 1}
                    onClick={() => moveTab(idx, 1)}
                    title="Move right"
                    className="p-0.5 rounded-full text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-surface-soft)] disabled:opacity-30"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={() => onDeleteTab?.(tab.id)}
                  title={`Delete ${tab.label}`}
                  className="p-0.5 rounded-full text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        }

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelect(tab.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border font-semibold transition-all whitespace-nowrap',
              compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-[12px]',
              isActive
                ? 'bg-[var(--hub-accent)] text-white border-[var(--hub-accent)] shadow-xs'
                : 'bg-[var(--hub-surface)] text-[var(--hub-text)] border-[var(--hub-border)] hover:border-[var(--hub-accent)]/45 hover:bg-[var(--hub-surface-soft)]'
            )}
          >
            {showDots && (
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full shrink-0',
                  isActive ? 'bg-white' : dotClass
                )}
              />
            )}
            <span>{tab.label}</span>
            {typeof count === 'number' && (
              <span
                className={cn(
                  'tabular-nums text-[10px] font-bold',
                  isActive ? 'text-white/85' : 'text-[var(--hub-text-muted)]'
                )}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}

      {onAddTab && !adding && (
        <button
          type="button"
          onClick={() => {
            setDraftTone(TONE_CYCLE[tabs.length % TONE_CYCLE.length]);
            setAdding(true);
          }}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--hub-border)] text-[var(--hub-text-muted)] font-semibold hover:text-[var(--hub-accent)] hover:border-[var(--hub-accent)]/60 transition-colors whitespace-nowrap',
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-[12px]'
          )}
        >
          <Plus className="w-3 h-3" />
          <span>{addButtonLabel}</span>
        </button>
      )}

      {onAddTab && adding && (
        <form onSubmit={handleSubmitAdd} className="inline-flex items-center gap-1.5">
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--hub-accent)] bg-[var(--hub-surface)] px-2 py-0.5">
            {showDots && (
              <button
                type="button"
                title="Cycle dot color"
                onClick={() => {
                  const idx = TONE_CYCLE.indexOf(draftTone);
                  setDraftTone(TONE_CYCLE[(idx + 1) % TONE_CYCLE.length]);
                }}
                className={cn('w-2.5 h-2.5 rounded-full shrink-0', DOT_COLORS[draftTone])}
              />
            )}
            <input
              type="text"
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder={addPlaceholder}
              maxLength={40}
              className="w-28 sm:w-36 bg-transparent text-[12px] text-[var(--hub-text)] outline-none placeholder:text-[var(--hub-text-muted)]"
            />
          </div>
          <button
            type="submit"
            disabled={!draftName.trim()}
            className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[var(--hub-accent)] text-white disabled:opacity-40"
            title="Save tab"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setAdding(false);
              setDraftName('');
            }}
            className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
            title="Cancel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {canManage && tabs.length > 0 && (
        <button
          type="button"
          onClick={() => setManaging((v) => !v)}
          className={cn(
            'cursor-pointer inline-flex items-center gap-1 rounded-full border font-semibold transition-colors whitespace-nowrap',
            compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-[11px]',
            managing
              ? 'bg-[var(--hub-accent)]/12 text-[var(--hub-accent)] border-[var(--hub-accent)]/40'
              : 'border-transparent text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-surface-soft)]'
          )}
          title={managing ? 'Done managing tabs' : 'Reorder or delete tabs'}
        >
          {managing ? <Check className="w-3 h-3" /> : <Settings2 className="w-3 h-3" />}
          <span>{managing ? 'Done' : 'Edit tabs'}</span>
        </button>
      )}
      {managing && onResetTabs && (
        <button
          type="button"
          onClick={onResetTabs}
          className={cn(
            'cursor-pointer inline-flex items-center gap-1 rounded-full border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-surface-soft)] font-semibold transition-colors whitespace-nowrap',
            compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-[11px]'
          )}
        >
          <span>Reset tabs</span>
        </button>
      )}
    </div>
  );
};
