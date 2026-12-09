import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Car,
  ExternalLink,
  Loader2,
  Scale,
  Star,
  X,
} from 'lucide-react';
import type { CarSpecsResponse } from '../types';
import type { EnrichedModel } from './ModelGrid';
import { formatDistance } from '../utils/coords';
import { fetchBatchCarSpecs } from '../utils/api';

interface CompareModalProps {
  open: boolean;
  models: EnrichedModel[];
  rentalDays: number;
  onRemoveModel: (key: string) => void;
  onSelectModelDetail: (key: string) => void;
  onClose: () => void;
}

const SECTION_ORDER = [
  '基本信息',
  '车身与空间',
  '动力与性能',
  '续航与能耗',
  '底盘与操控',
  '安全与智能配置',
];

export function CompareModal({
  open,
  models,
  rentalDays,
  onRemoveModel,
  onSelectModelDetail,
  onClose,
}: CompareModalProps) {
  const [specsMap, setSpecsMap] = useState<Record<string, CarSpecsResponse>>({});
  const [loading, setLoading] = useState(false);
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('all');

  const keysParam = useMemo(() => models.map((m) => m.key).join(','), [models]);

  useEffect(() => {
    if (!open || models.length === 0) return;
    let alive = true;
    setLoading(true);
    fetchBatchCarSpecs(keysParam ? keysParam.split(',') : [])
      .then((specs) => {
        if (alive && specs) setSpecsMap(specs);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, keysParam, models.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const minDaily = useMemo(
    () => (models.length ? Math.min(...models.map((m) => m.minDailyPrice)) : 0),
    [models]
  );
  const minTotal = useMemo(
    () => (models.length ? Math.min(...models.map((m) => m.bestTotalCost)) : 0),
    [models]
  );
  const minDist = useMemo(
    () => (models.length ? Math.min(...models.map((m) => m.nearestKm)) : 0),
    [models]
  );

  // Align all Dongchedi parameter sections across compared vehicles
  const specGroups = useMemo(() => {
    return SECTION_ORDER.map((secTitle) => {
      const labelOrder: string[] = [];
      const perModelLookup = models.map((m) => {
        const sp = specsMap[m.key];
        const sec = sp?.sections?.find((s) => s.title === secTitle);
        const map = new Map<string, string>();
        for (const [k, v] of sec?.items || []) {
          if (!labelOrder.includes(k)) labelOrder.push(k);
          map.set(k, v);
        }
        return map;
      });

      const rows = labelOrder
        .map((label) => {
          const values = perModelLookup.map((map) => map.get(label) || '—');
          const uniqueNonDash = new Set(values.filter((v) => v !== '—'));
          const allSame = new Set(values).size <= 1;
          return { label, values, allSame, hasData: uniqueNonDash.size > 0 };
        })
        .filter((r) => r.hasData && (!onlyDiff || !r.allSame));

      return { title: secTitle, rows };
    }).filter((g) => g.rows.length > 0);
  }, [models, specsMap, onlyDiff]);

  if (!open || models.length === 0) return null;

  const rentalRows: {
    label: string;
    values: { text: string; highlight?: boolean }[];
  }[] = [
    {
      label: '全国最低日租',
      values: models.map((m) => ({
        text: `¥${m.minDailyPrice}/天`,
        highlight: models.length >= 2 && m.minDailyPrice === minDaily,
      })),
    },
    {
      label: `${rentalDays}天含打车估算`,
      values: models.map((m) => ({
        text: `约 ¥${m.bestTotalCost}`,
        highlight: models.length >= 2 && m.bestTotalCost === minTotal,
      })),
    },
    {
      label: '跨店价差',
      values: models.map((m) => ({
        text: m.priceSpread > 0 ? `¥${m.priceSpread}/天` : '同价',
      })),
    },
    {
      label: '距起点最近',
      values: models.map((m) => ({
        text: formatDistance(m.nearestKm),
        highlight: models.length >= 2 && m.nearestKm === minDist,
      })),
    },
    {
      label: '全国覆网点',
      values: models.map((m) => ({
        text: `${m.cities.length} 城 · ${m.storeCount} 店`,
      })),
    },
    {
      label: '可租平台',
      values: models.map((m) => ({
        text: m.platforms.map((p) => (p === 'zuche' ? '神州' : '一嗨')).join(' / '),
      })),
    },
    {
      label: '懂车帝评分',
      values: models.map((m) => {
        const sc = specsMap[m.key]?.dcarScore ?? m.dcarScore;
        return { text: sc ? `${sc.toFixed(2)} 分` : '—' };
      }),
    },
  ].filter((row) => !onlyDiff || new Set(row.values.map((v) => v.text)).size > 1);

  const visibleSpecGroups =
    activeSection === 'all'
      ? specGroups
      : activeSection === 'rental'
        ? []
        : specGroups.filter((g) => g.title === activeSection);

  const showRentalSection = activeSection === 'all' || activeSection === 'rental';

  return (
    <div
      className="fixed inset-0 z-[1250] flex items-center justify-center bg-[#080A0F]/68 p-3 backdrop-blur-xl sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex h-[92vh] w-full max-w-[1320px] flex-col overflow-hidden rounded-[22px] bg-[var(--canvas)] shadow-[0_40px_110px_rgba(0,0,0,0.6)] ring-1 ring-white/15"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Architectural Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-4 text-white sm:px-8"
          style={{
            background:
              'radial-gradient(ellipse 60% 80% at 12% 20%, rgba(200,173,130,0.13) 0%, transparent 65%), linear-gradient(160deg, #161920 0%, #101218 100%)',
          }}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#C8AD82]/35 bg-[#C8AD82]/10 text-[#DFC8A2]">
              <Scale className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[10px] font-medium tracking-[0.22em] text-[#C8AD82] uppercase">
                Side-by-Side Comparison
              </div>
              <h2 className="font-display text-[20px] font-semibold tracking-[-0.02em] text-white">
                实时租价 × 懂车帝参数对比（{models.length} 款）
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Highlight / Filter Differences Toggle */}
            <button
              type="button"
              onClick={() => setOnlyDiff((v) => !v)}
              className={`apple-press inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition ${
                onlyDiff
                  ? 'border-[#C8AD82] bg-[#C8AD82]/18 text-[#F2E3C9]'
                  : 'border-white/18 bg-white/[0.05] text-white/75 hover:bg-white/[0.12] hover:text-white'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${onlyDiff ? 'bg-[#C8AD82]' : 'bg-white/35'}`}
              />
              仅看差异项
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭对比"
              className="apple-press flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white/80 hover:bg-white/[0.14] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Section Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--hairline)] bg-[var(--surface)] px-6 py-2.5 sm:px-8">
          {[
            { id: 'all', label: '全部维度' },
            { id: 'rental', label: '实时租车行情' },
            ...SECTION_ORDER.map((s) => ({ id: s, label: s })),
          ].map((tab) => {
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`apple-press shrink-0 rounded-full px-3 py-1 text-[12px] font-medium transition ${
                  active
                    ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                    : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Comparison Matrix */}
        <div className="flex-1 overflow-auto bg-[var(--canvas)]">
          <table className="w-full min-w-[680px] border-collapse text-left">
            {/* Sticky Vehicle Header Columns */}
            <thead className="sticky top-0 z-20 bg-[var(--surface)] shadow-[0_1px_0_var(--hairline)]">
              <tr>
                <th className="w-[168px] border-r border-[var(--hairline)] p-4 align-bottom sm:w-[196px]">
                  <div className="text-[11px] font-medium tracking-[0.16em] text-[var(--ink-tertiary)] uppercase">
                    Specifications
                  </div>
                  <div className="mt-1 text-[12px] text-[var(--ink-secondary)]">
                    预抓取懂车帝官方参数库
                  </div>
                </th>

                {models.map((m) => {
                  const sp = specsMap[m.key];
                  return (
                    <th
                      key={m.key}
                      className="min-w-[200px] border-r border-[var(--hairline)] p-4 align-top last:border-r-0"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                          {m.category} · {m.energyType}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveModel(m.key)}
                          title="移出对比"
                          className="rounded-full p-1 text-[var(--ink-tertiary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2 flex h-20 items-center justify-center rounded-[12px] bg-[var(--surface-subtle)] p-2">
                        {m.imageUrl ? (
                          <img
                            src={m.imageUrl}
                            alt={m.displayName}
                            referrerPolicy="no-referrer"
                            className="max-h-full max-w-full object-contain"
                          />
                        ) : (
                          <Car className="h-8 w-8 text-[var(--ink-tertiary)]" />
                        )}
                      </div>

                      <div className="mt-2.5 flex items-baseline justify-between gap-2">
                        <h3 className="truncate font-display text-[16px] font-semibold text-[var(--ink)]">
                          {m.displayName}
                        </h3>
                        {(sp?.dcarScore ?? m.dcarScore) && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-[var(--champagne-ink)] tabular-nums">
                            <Star className="h-3 w-3 fill-current" />
                            {(sp?.dcarScore ?? m.dcarScore)?.toFixed(2)}
                          </span>
                        )}
                      </div>

                      {sp?.trimName && (
                        <div className="mt-0.5 truncate text-[11px] font-normal text-[var(--ink-tertiary)]">
                          {sp.trimName}
                        </div>
                      )}

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="font-display text-[17px] font-semibold text-[var(--ink)] tabular-nums">
                          ¥{m.minDailyPrice}
                          <span className="text-[10px] font-normal text-[var(--ink-tertiary)]">
                            /天起
                          </span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectModelDetail(m.key);
                            }}
                            className="inline-flex items-center gap-0.5 rounded-full bg-[var(--ivory)] px-2.5 py-1 text-[11px] font-medium text-[var(--canvas)] transition hover:opacity-90"
                          >
                            网点
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                          {sp?.dongchedi3DUrl && (
                            <a
                              href={sp.dongchedi3DUrl}
                              target="_blank"
                              rel="noreferrer"
                              title="懂车帝 3D 看车"
                              className="inline-flex items-center rounded-full border border-[var(--hairline-strong)] p-1 text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-[var(--hairline)] text-[13px]">
              {/* Live Rental Market Section */}
              {showRentalSection && rentalRows.length > 0 && (
                <>
                  <tr className="bg-[var(--surface-subtle)]">
                    <td
                      colSpan={models.length + 1}
                      className="px-5 py-2.5 text-[11px] font-semibold tracking-[0.16em] text-[var(--champagne-ink)] uppercase"
                    >
                      实时租车行情 · Live Rental Rates
                    </td>
                  </tr>
                  {rentalRows.map((row) => (
                    <tr
                      key={`rental-${row.label}`}
                      className="transition hover:bg-[var(--surface-subtle)]/50"
                    >
                      <td className="border-r border-[var(--hairline)] px-5 py-3 text-[12px] font-medium text-[var(--ink-secondary)]">
                        {row.label}
                      </td>
                      {row.values.map((cell, i) => (
                        <td
                          key={i}
                          className={`border-r border-[var(--hairline)] px-5 py-3 tabular-nums last:border-r-0 ${
                            cell.highlight
                              ? 'bg-[var(--champagne)]/[0.08] font-semibold text-[var(--champagne-ink)]'
                              : 'font-medium text-[var(--ink)]'
                          }`}
                        >
                          {cell.text}
                          {cell.highlight && (
                            <span className="ml-1.5 rounded-full bg-[var(--champagne)]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--champagne-ink)]">
                              优
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </>
              )}

              {loading && specGroups.length === 0 && (
                <tr>
                  <td colSpan={models.length + 1} className="py-12 text-center text-[var(--ink-secondary)]">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--champagne-ink)]" />
                      正在加载懂车帝参数库...
                    </span>
                  </td>
                </tr>
              )}

              {/* Pre-Crawled Dongchedi Official Spec Sections */}
              {visibleSpecGroups.map((group) => (
                <Fragment key={group.title}>
                  <tr className="bg-[var(--surface-subtle)]">
                    <td
                      colSpan={models.length + 1}
                      className="px-5 py-2.5 text-[11px] font-semibold tracking-[0.14em] text-[var(--champagne-ink)] uppercase"
                    >
                      {group.title}
                    </td>
                  </tr>
                  {group.rows.map((row) => (
                    <tr
                      key={`${group.title}-${row.label}`}
                      className={`transition hover:bg-[var(--surface-subtle)]/50 ${
                        !row.allSame ? 'bg-[var(--champagne)]/[0.025]' : ''
                      }`}
                    >
                      <td className="border-r border-[var(--hairline)] px-5 py-2.5 text-[12px] font-medium text-[var(--ink-secondary)]">
                        {row.label}
                      </td>
                      {row.values.map((val, idx) => (
                        <td
                          key={idx}
                          className={`border-r border-[var(--hairline)] px-5 py-2.5 tabular-nums last:border-r-0 ${
                            val === '—'
                              ? 'text-[var(--ink-tertiary)]'
                              : !row.allSame
                                ? 'font-medium text-[var(--ink)]'
                                : 'text-[var(--ink-secondary)]'
                          }`}
                        >
                          {val}
                        </td>
                      ))}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
