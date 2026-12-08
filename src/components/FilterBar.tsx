import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { CategoryFilter, PlatformId, SortOption, ViewMode } from '../types';

interface FilterBarProps {
  viewMode: ViewMode;
  category: CategoryFilter;
  onChangeCategory: (c: CategoryFilter) => void;
  showBeijingPlateFilter?: boolean;
  onlyJingPlate: boolean;
  onToggleJingPlate: () => void;
  onlySelfOr24h: boolean;
  onToggleSelfOr24h: () => void;
  platformFilter: 'all' | PlatformId;
  onChangePlatformFilter: (p: 'all' | PlatformId) => void;
  sortBy: SortOption;
  onChangeSortBy: (s: SortOption) => void;
  categoryCounts: Record<CategoryFilter, number>;
}

const CATEGORIES: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'ev', label: '新能源/混动' },
  { id: 'sedan', label: '轿车' },
  { id: 'suv', label: 'SUV' },
  { id: 'luxury', label: '豪华品牌' },
  { id: 'mpv', label: 'MPV' },
  { id: 'sports', label: '跑车' },
  { id: 'offroad', label: '越野车' },
  { id: 'specialty', label: '个性车' },
];

const PLATFORM_OPTIONS: { value: 'all' | PlatformId; label: string }[] = [
  { value: 'all', label: '全部平台' },
  { value: 'zuche', label: '仅看神州' },
  { value: 'ehi', label: '仅看一嗨' },
];

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'price', label: '日租最低' },
  { value: 'totalCost', label: '综合最省（含交通）' },
  { value: 'distance', label: '离我最近' },
  { value: 'spread', label: '跨店差价最大' },
  { value: 'stores', label: '可租网点最多' },
];

export function FilterBar({
  viewMode,
  category,
  onChangeCategory,
  showBeijingPlateFilter = true,
  onlyJingPlate,
  onToggleJingPlate,
  onlySelfOr24h,
  onToggleSelfOr24h,
  platformFilter,
  onChangePlatformFilter,
  sortBy,
  onChangeSortBy,
  categoryCounts,
}: FilterBarProps) {
  const [openMenu, setOpenMenu] = useState<'platform' | 'sort' | null>(null);
  const menuWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const activePlatformLabel =
    PLATFORM_OPTIONS.find((o) => o.value === platformFilter)?.label || '全部平台';
  const activeSortLabel = SORT_OPTIONS.find((o) => o.value === sortBy)?.label || '日租最低';

  return (
    <section className="relative z-[820] mx-auto max-w-[1420px] px-5 pt-7 pb-1 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] pb-4 xl:flex-nowrap">
        {/* Dual-Theme Editorial Category Tabs */}
        <div className="flex flex-wrap items-center gap-1">
          {CATEGORIES.map((c) => {
            const count = categoryCounts[c.id] ?? 0;
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onChangeCategory(c.id)}
                className={`apple-press inline-flex items-baseline gap-1 rounded-full px-3 py-1.5 text-[13px] whitespace-nowrap transition ${
                  active
                    ? 'bg-[var(--ivory)] font-semibold text-[var(--canvas)]'
                    : 'font-normal text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
                }`}
              >
                <span>{c.label}</span>
                <span
                  className={`text-[11px] tabular-nums ${
                    active ? 'opacity-70' : 'text-[var(--ink-tertiary)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Dual-Theme Right Controls */}
        <div ref={menuWrapRef} className="flex flex-wrap items-center gap-1.5 text-[12px]">
          {showBeijingPlateFilter && (
            <button
              type="button"
              onClick={onToggleJingPlate}
              className={`apple-press rounded-full px-3 py-1.5 font-medium whitespace-nowrap transition ${
                onlyJingPlate
                  ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
              }`}
            >
              仅京牌
            </button>
          )}
          <button
            type="button"
            onClick={onToggleSelfOr24h}
            className={`apple-press rounded-full px-3 py-1.5 font-medium whitespace-nowrap transition ${
              onlySelfOr24h
                ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
            }`}
          >
            自助/24h
          </button>

          <div className="mx-1 h-3.5 w-px bg-[var(--hairline-strong)]" />

          {/* Platform Dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-label="平台筛选"
              onClick={() => setOpenMenu((m) => (m === 'platform' ? null : 'platform'))}
              className="apple-press inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline-strong)] bg-[var(--surface)] px-3.5 py-1.5 font-medium whitespace-nowrap text-[var(--ink)] hover:border-[var(--champagne)]"
            >
              <span>{activePlatformLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-tertiary)]" />
            </button>
            {openMenu === 'platform' && (
              <div className="gt-popover absolute right-0 top-[calc(100%+8px)] z-[960] min-w-[140px] rounded-[14px] p-1.5">
                {PLATFORM_OPTIONS.map((opt) => {
                  const active = platformFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChangePlatformFilter(opt.value);
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-[10px] px-3 py-2 text-left text-[12px] transition ${
                        active
                          ? 'bg-[var(--surface-subtle-hover)] font-semibold text-[var(--ink)]'
                          : 'text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {active && <Check className="h-3.5 w-3.5 text-[var(--champagne-ink)]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sort Dropdown */}
          {viewMode === 'models' && (
            <div className="relative">
              <button
                type="button"
                aria-label="排序方式"
                onClick={() => setOpenMenu((m) => (m === 'sort' ? null : 'sort'))}
                className="apple-press inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline-strong)] bg-[var(--surface)] px-3.5 py-1.5 font-medium whitespace-nowrap text-[var(--ink)] hover:border-[var(--champagne)]"
              >
                <span>{activeSortLabel}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-tertiary)]" />
              </button>
              {openMenu === 'sort' && (
                <div className="gt-popover absolute right-0 top-[calc(100%+8px)] z-[960] min-w-[180px] rounded-[14px] p-1.5">
                  {SORT_OPTIONS.map((opt) => {
                    const active = sortBy === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          onChangeSortBy(opt.value);
                          setOpenMenu(null);
                        }}
                        className={`flex w-full items-center justify-between rounded-[10px] px-3 py-2 text-left text-[12px] whitespace-nowrap transition ${
                          active
                            ? 'bg-[var(--surface-subtle-hover)] font-semibold text-[var(--ink)]'
                            : 'text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {active && <Check className="h-3.5 w-3.5 text-[var(--champagne-ink)]" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
