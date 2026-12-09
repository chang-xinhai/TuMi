import { Car, Scale, Trash2, X } from 'lucide-react';
import type { EnrichedModel } from './ModelGrid';

interface CompareTrayProps {
  models: EnrichedModel[];
  maxItems?: number;
  onRemove: (key: string) => void;
  onClear: () => void;
  onOpenCompare: () => void;
}

export function CompareTray({
  models,
  maxItems = 4,
  onRemove,
  onClear,
  onOpenCompare,
}: CompareTrayProps) {
  if (models.length === 0) return null;

  const canCompare = models.length >= 2;

  return (
    <div
      role="region"
      aria-label="车型对比栏"
      className="fixed right-4 bottom-5 left-4 z-[1050] mx-auto max-w-[920px]"
    >
      <div className="gt-theme-glass flex flex-wrap items-center justify-between gap-3 rounded-full px-4 py-2.5 shadow-[0_24px_64px_rgba(0,0,0,0.45)] sm:flex-nowrap sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto">
          <div className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-medium text-[var(--ink)]">
            <Scale className="h-3.5 w-3.5 text-[var(--champagne-ink)]" />
            <span className="tabular-nums">
              已选 <strong className="text-[var(--champagne-ink)]">{models.length}</strong>/{maxItems}
            </span>
          </div>

          <span className="h-4 w-px shrink-0 bg-[var(--hairline-strong)]" />

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {models.map((m) => (
              <span
                key={m.key}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--hairline-strong)] bg-[var(--surface-subtle)] py-1 pr-2 pl-2 text-[12px] font-medium text-[var(--ink)]"
              >
                {m.imageUrl ? (
                  <img
                    src={m.imageUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-4 w-6 object-contain"
                  />
                ) : (
                  <Car className="h-3.5 w-3.5 text-[var(--ink-tertiary)]" />
                )}
                <span className="max-w-[96px] truncate">{m.displayName}</span>
                <span className="text-[10px] text-[var(--ink-tertiary)] tabular-nums">
                  ¥{m.minDailyPrice}
                </span>
                <button
                  type="button"
                  onClick={() => onRemove(m.key)}
                  aria-label={`移出对比 ${m.displayName}`}
                  className="ml-0.5 rounded-full p-0.5 text-[var(--ink-tertiary)] transition hover:bg-[var(--surface-subtle-hover)] hover:text-[var(--ink)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onClear}
            title="清空对比列表"
            className="apple-press inline-flex items-center gap-1 rounded-full border border-[var(--hairline)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink-secondary)] transition hover:border-[var(--hairline-strong)] hover:text-[var(--ink)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">清空</span>
          </button>

          <button
            type="button"
            disabled={!canCompare}
            onClick={onOpenCompare}
            className={`apple-press inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12px] font-semibold transition ${
              canCompare
                ? 'gt-btn-ivory cursor-pointer'
                : 'cursor-not-allowed border border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--ink-tertiary)]'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            <span>{canCompare ? `对比 ${models.length} 款车` : '再选 1 款即可对比'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
