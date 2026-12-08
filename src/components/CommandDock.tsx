import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Crosshair,
  Globe,
  Loader2,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import type { AnchorPoint, CitySummary, GeoPlace } from '../types';

interface CommandDockProps {
  compact?: boolean;
  provinces: string[];
  cities: CitySummary[];
  selectedCityIds: string[];
  onChangeSelectedCities: (ids: string[]) => void;
  onScanCities: (ids: string[]) => void;
  origin: AnchorPoint;
  anchors: AnchorPoint[];
  onChangeOrigin: (a: AnchorPoint) => void;
  onSmartLocate: () => void;
  locating: boolean;
  pickupDate: string;
  returnDate: string;
  rentalDays: number;
  datesDirty: boolean;
  onChangePickupDate: (d: string) => void;
  onChangeReturnDate: (d: string) => void;
  onApplyPreset: (daysFromNow: number, duration: number) => void;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  scanning: boolean;
}

type PopoverKind = 'cities' | 'origin' | 'dates' | null;

export function CommandDock({
  compact = false,
  provinces,
  cities,
  selectedCityIds,
  onChangeSelectedCities,
  onScanCities,
  origin,
  anchors,
  onChangeOrigin,
  onSmartLocate,
  locating,
  pickupDate,
  returnDate,
  rentalDays,
  datesDirty,
  onChangePickupDate,
  onChangeReturnDate,
  onApplyPreset,
  searchQuery,
  onChangeSearchQuery,
  scanning,
}: CommandDockProps) {
  const [openPop, setOpenPop] = useState<PopoverKind>(null);
  const [placeInput, setPlaceInput] = useState('');
  const [placeResults, setPlaceResults] = useState<GeoPlace[]>([]);
  const [placeLoading, setPlaceLoading] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: globalThis.MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setOpenPop(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPop(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    const q = placeInput.trim();
    if (!q || openPop !== 'origin') {
      setPlaceResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setPlaceLoading(true);
      try {
        const res = await fetch(`/api/geo/search?q=${encodeURIComponent(q)}`);
        const json = await res.json();
        setPlaceResults(json.places || []);
      } catch {
        setPlaceResults([]);
      } finally {
        setPlaceLoading(false);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [placeInput, openPop]);

  const selectedCityObjects = useMemo(
    () => cities.filter((c) => selectedCityIds.includes(c.id)),
    [cities, selectedCityIds]
  );

  const cityLabel = useMemo(() => {
    if (selectedCityIds.length === cities.length && cities.length > 0) {
      return `全部 ${cities.length} 城`;
    }
    if (selectedCityObjects.length <= 2) {
      return selectedCityObjects.map((c) => c.name).join(' · ') || '选择城市';
    }
    return `${selectedCityObjects
      .slice(0, 2)
      .map((c) => c.name)
      .join(' · ')} +${selectedCityObjects.length - 2}`;
  }, [selectedCityIds, selectedCityObjects, cities.length]);

  const unsyncedSelected = useMemo(
    () => selectedCityObjects.filter((c) => !c.synced),
    [selectedCityObjects]
  );

  const toggleCity = (id: string) => {
    if (selectedCityIds.includes(id)) {
      if (selectedCityIds.length === 1) return;
      onChangeSelectedCities(selectedCityIds.filter((c) => c !== id));
    } else {
      onChangeSelectedCities([...selectedCityIds, id]);
    }
  };

  const toggleProvince = (prov: string) => {
    const provIds = cities.filter((c) => c.province === prov).map((c) => c.id);
    const allIn = provIds.every((id) => selectedCityIds.includes(id));
    if (allIn) {
      const remaining = selectedCityIds.filter((id) => !provIds.includes(id));
      onChangeSelectedCities(remaining.length ? remaining : [provIds[0]]);
    } else {
      onChangeSelectedCities(Array.from(new Set([...selectedCityIds, ...provIds])));
    }
  };

  const selectAllCities = () => {
    onChangeSelectedCities(cities.map((c) => c.id));
  };

  const visibleAnchors = useMemo(() => {
    const set = new Set(selectedCityIds);
    const matched = anchors.filter((a) => !a.cityId || set.has(a.cityId));
    return matched.length ? matched.slice(0, 10) : anchors.slice(0, 8);
  }, [anchors, selectedCityIds]);

  const capsuleContent = (
    <div ref={dockRef} className={`relative ${compact ? 'w-full' : 'mx-auto max-w-[1180px]'}`}>
      {/* Sleek Smoked Obsidian Architectural Bar (Zero bubbly toy glass, zero candy blue) */}
      <div className="gt-smoked-glass flex flex-wrap items-center gap-1 rounded-[20px] p-1.5 text-white sm:flex-nowrap sm:rounded-full">
        {/* 1. Multi-City Selector Trigger */}
        <button
          type="button"
          onClick={() => setOpenPop((p) => (p === 'cities' ? null : 'cities'))}
          className={`apple-press flex min-w-[148px] items-center gap-2.5 rounded-full px-4 py-2.5 text-left transition ${
            openPop === 'cities' ? 'bg-white/[0.14]' : 'hover:bg-white/[0.08]'
          }`}
        >
          <Globe className="h-4 w-4 shrink-0 text-[#C8AD82]" />
          <div className="min-w-0">
            <div className="text-[10px] font-medium tracking-[0.08em] text-white/48 uppercase">
              Region · 区域
            </div>
            <div className="flex items-center gap-1 truncate text-[13px] font-medium text-white">
              <span className="truncate">{cityLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-white/48" />
            </div>
          </div>
        </button>

        <div className="hidden h-7 w-px bg-white/[0.12] sm:block" />

        {/* 2. Origin & Smart Location Trigger */}
        <button
          type="button"
          onClick={() => setOpenPop((p) => (p === 'origin' ? null : 'origin'))}
          className={`apple-press flex min-w-[162px] items-center gap-2.5 rounded-full px-4 py-2.5 text-left transition ${
            openPop === 'origin' ? 'bg-white/[0.14]' : 'hover:bg-white/[0.08]'
          }`}
        >
          <MapPin className="h-4 w-4 shrink-0 text-[#C8AD82]" />
          <div className="min-w-0">
            <div className="text-[10px] font-medium tracking-[0.08em] text-white/48 uppercase">
              Origin · 起点
            </div>
            <div className="flex items-center gap-1 truncate text-[13px] font-medium text-white">
              <span className="max-w-[142px] truncate">{origin.name}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-white/48" />
            </div>
          </div>
        </button>

        <div className="hidden h-7 w-px bg-white/[0.12] sm:block" />

        {/* 3. Date Range Trigger */}
        <button
          type="button"
          onClick={() => setOpenPop((p) => (p === 'dates' ? null : 'dates'))}
          className={`apple-press flex shrink-0 items-center gap-2.5 rounded-full px-4 py-2.5 text-left transition ${
            openPop === 'dates' ? 'bg-white/[0.14]' : 'hover:bg-white/[0.08]'
          }`}
        >
          <Calendar className="h-4 w-4 shrink-0 text-[#C8AD82]" />
          <div>
            <div className="text-[10px] font-medium tracking-[0.08em] text-white/48 uppercase">
              Dates · 租期
            </div>
            <div className="text-[13px] font-medium text-white tabular-nums">
              {pickupDate.slice(5)} → {returnDate.slice(5)}
              <span className="ml-1.5 text-[11px] font-normal text-white/55">
                {rentalDays}天
              </span>
            </div>
          </div>
        </button>

        <div className="hidden h-7 w-px bg-white/[0.12] sm:block" />

        {/* 4. Seamless Vehicle Search Input */}
        <div className="relative flex min-w-[160px] flex-1 items-center px-3">
          <Search className="h-4 w-4 shrink-0 text-white/45" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            placeholder="搜索车型、品牌或门店..."
            className="w-full bg-transparent px-2.5 py-2 text-[13px] font-normal text-white placeholder:text-white/45 outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearchQuery('')}
              className="rounded-full p-1 text-white/50 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* 5. Matte Warm Ivory Architectural CTA (Zero toy candy blue!) */}
        <button
          type="button"
          disabled={scanning}
          onClick={() => onScanCities(selectedCityIds)}
          className="gt-btn-ivory inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-6 py-2.5 text-[13px] font-semibold tracking-[0.02em] disabled:opacity-55"
        >
          {scanning ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>同步中</span>
            </>
          ) : unsyncedSelected.length > 0 ? (
            <span>同步 {unsyncedSelected.length} 城</span>
          ) : datesDirty ? (
            <span>更新租期</span>
          ) : (
            <span>实时检索</span>
          )}
        </button>
      </div>

      {/* ==================== POPOVER 1: MULTI-CITY SELECTOR ==================== */}
      {openPop === 'cities' && (
        <div className="gt-popover absolute top-[calc(100%+12px)] left-0 z-[950] w-full max-w-[680px] rounded-[20px] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
                选择联搜城市与区域
              </h3>
              <p className="mt-0.5 text-[12px] text-[var(--ink-secondary)]">
                每城独立快照，支持单选、自由跨省多选或全选联搜
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeSelectedCities(['beijing'])}
                className="apple-press rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-[12px] font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle-hover)]"
              >
                仅北京
              </button>
              <button
                type="button"
                onClick={() => onChangeSelectedCities(['beijing', 'tianjin', 'langfang', 'baoding'])}
                className="apple-press rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-[12px] font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle-hover)]"
              >
                环京 4 城
              </button>
              <button
                type="button"
                onClick={selectAllCities}
                className="gt-btn-primary rounded-full px-3 py-1 text-[12px] font-semibold"
              >
                全选 ({cities.length})
              </button>
            </div>
          </div>

          <div className="max-h-[min(320px,calc(100vh-360px))] space-y-4 overflow-y-auto border-t border-[var(--hairline)] pt-4 pr-1">
            {provinces.map((prov) => {
              const provCities = cities.filter((c) => c.province === prov);
              const allSelected = provCities.every((c) => selectedCityIds.includes(c.id));
              return (
                <div key={prov}>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[12px] font-semibold tracking-[0.04em] text-[var(--ink-secondary)]">
                      {prov}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleProvince(prov)}
                      className="text-[11px] font-medium text-[var(--champagne-ink)] hover:underline"
                    >
                      {allSelected ? '取消全选' : `全选${prov}`}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                    {provCities.map((c) => {
                      const active = selectedCityIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleCity(c.id)}
                          className={`apple-press flex items-center justify-between rounded-[12px] px-3 py-2.5 text-left transition ${
                            active
                              ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                              : 'bg-[var(--surface-subtle)] text-[var(--ink)] hover:bg-[var(--surface-subtle-hover)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-semibold">{c.name}</div>
                            <div
                              className={`mt-0.5 truncate text-[10px] tabular-nums ${
                                active ? 'opacity-70' : 'text-[var(--ink-tertiary)]'
                              }`}
                            >
                              {c.synced
                                ? `${c.pricedStoreCount} 店 · ${c.offerCount} 报价`
                                : '待同步报价'}
                            </div>
                          </div>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--champagne)]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[var(--hairline)] pt-3.5">
            <span className="text-[12px] text-[var(--ink-secondary)]">
              已选 <strong className="text-[var(--ink)]">{selectedCityIds.length}</strong> 个城市
              {unsyncedSelected.length > 0 && (
                <span className="ml-1.5 text-[var(--champagne-ink)]">
                  （其中 {unsyncedSelected.map((c) => c.name).join('、')} 待同步）
                </span>
              )}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpenPop(null)}
                className="apple-press rounded-full px-4 py-1.5 text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]"
              >
                完成
              </button>
              <button
                type="button"
                disabled={scanning}
                onClick={() => {
                  const targets = unsyncedSelected.length
                    ? unsyncedSelected.map((c) => c.id)
                    : selectedCityIds;
                  setOpenPop(null);
                  onScanCities(targets);
                }}
                className="gt-btn-primary rounded-full px-4 py-1.5 text-[12px] font-semibold disabled:opacity-50"
              >
                {unsyncedSelected.length > 0
                  ? `同步未拉取的 ${unsyncedSelected.length} 城`
                  : '重新同步所选城市'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== POPOVER 2: SMART LOCATION & PLACE SEARCH ==================== */}
      {openPop === 'origin' && (
        <div className="gt-popover absolute top-[calc(100%+12px)] left-0 z-[950] w-full max-w-[440px] rounded-[20px] p-5 sm:left-[120px]">
          <div className="flex items-center justify-between pb-3">
            <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
              设定出发位置
            </h3>
            <button
              type="button"
              disabled={locating}
              onClick={() => {
                onSmartLocate();
                setOpenPop(null);
              }}
              className="gt-btn-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold disabled:opacity-60"
            >
              {locating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Crosshair className="h-3.5 w-3.5" />
              )}
              <span>{locating ? '定位中...' : '一键智能定位'}</span>
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-tertiary)]" />
            <input
              type="text"
              value={placeInput}
              onChange={(e) => setPlaceInput(e.target.value)}
              placeholder="输入任意地址、车站、商圈（如 望京、天津站、石家庄站）"
              className="w-full rounded-[12px] bg-[var(--surface-subtle)] py-2.5 pr-9 pl-9 text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-tertiary)] outline-none focus:ring-1 focus:ring-[var(--hairline-strong)]"
            />
            {placeLoading && (
              <Loader2 className="absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[var(--champagne-ink)]" />
            )}
          </div>

          {placeResults.length > 0 && (
            <div className="mt-2.5 max-h-48 space-y-1 overflow-y-auto rounded-[14px] bg-[var(--surface-subtle)] p-1.5">
              {placeResults.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onChangeOrigin({ id: p.id, name: p.name, lat: p.lat, lon: p.lon });
                    setPlaceInput('');
                    setPlaceResults([]);
                    setOpenPop(null);
                  }}
                  className="flex w-full items-start gap-2.5 rounded-[10px] px-3 py-2 text-left hover:bg-[var(--surface-subtle-hover)]"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--champagne-ink)]" />
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-[var(--ink)]">{p.name}</div>
                    <div className="truncate text-[11px] text-[var(--ink-secondary)]">{p.subtitle}</div>
                  </div>
                </button>
              ))}
            </div>
          )}

          <div className="mt-4">
            <div className="mb-2 text-[11px] font-medium text-[var(--ink-tertiary)]">常用枢纽与地标</div>
            <div className="flex flex-wrap gap-1.5">
              {visibleAnchors.map((a) => {
                const active = origin.id === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      onChangeOrigin(a);
                      setOpenPop(null);
                    }}
                    className={`apple-press rounded-full px-3 py-1.5 text-[12px] font-medium transition ${
                      active
                        ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--ink)] hover:bg-[var(--surface-subtle-hover)]'
                    }`}
                  >
                    {a.name}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-3.5 text-[11px] text-[var(--ink-tertiary)]">
            如浏览器系统定位较慢，将自动切换国内网络定位，也可随时在地图上点击任意点精确定位。
          </p>
        </div>
      )}

      {/* ==================== POPOVER 3: RENTAL DATES ==================== */}
      {openPop === 'dates' && (
        <div className="gt-popover absolute top-[calc(100%+12px)] left-0 z-[950] w-full max-w-[380px] rounded-[20px] p-5 sm:left-[280px]">
          <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
            取还车日期（10:00 取还）
          </h3>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {[
              { label: '后天 2 天', offset: 2, dur: 2 },
              { label: '本周末 2 天', offset: 4, dur: 2 },
              { label: '下周 3 天', offset: 7, dur: 3 },
              { label: '长租 7 天', offset: 2, dur: 7 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => onApplyPreset(p.offset, p.dur)}
                className="apple-press rounded-full bg-[var(--surface-subtle)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle-hover)]"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--ink-secondary)]">取车日期</span>
              <input
                type="date"
                value={pickupDate}
                onChange={(e) => onChangePickupDate(e.target.value)}
                className="mt-1 w-full rounded-[10px] bg-[var(--surface-subtle)] px-3 py-2 text-[13px] font-medium text-[var(--ink)] outline-none focus:ring-1 focus:ring-[var(--hairline-strong)]"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--ink-secondary)]">还车日期</span>
              <input
                type="date"
                value={returnDate}
                min={pickupDate}
                onChange={(e) => onChangeReturnDate(e.target.value)}
                className="mt-1 w-full rounded-[10px] bg-[var(--surface-subtle)] px-3 py-2 text-[13px] font-medium text-[var(--ink)] outline-none focus:ring-1 focus:ring-[var(--hairline-strong)]"
              />
            </label>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[var(--hairline)] pt-3">
            <span className="text-[12px] text-[var(--ink-secondary)]">共 {rentalDays} 天</span>
            <button
              type="button"
              onClick={() => {
                setOpenPop(null);
                onScanCities(selectedCityIds);
              }}
              className="gt-btn-primary rounded-full px-4 py-1.5 text-[12px] font-semibold"
            >
              按新租期查询
            </button>
          </div>
        </div>
      )}
    </div>
  );

  if (compact) {
    return capsuleContent;
  }

  return (
    <section className="relative bg-[#101218]">
      {/* Vivid Full-Bleed Architectural Coastal Pavilion Stage */}
      <div className="relative h-[545px] w-full overflow-hidden sm:h-[600px]">
        <img
          src="/hero-stage.jpg"
          alt="TuMi Grand Touring"
          className="h-full w-full object-cover object-[center_72%] select-none"
        />

        {/* Subtle editorial scrims: leaves sky, pavilion, and silver GT untouched; smooth dark melt at bottom */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(10,14,20,0.20) 0%, rgba(10,14,20,0.00) 20%, rgba(16,18,24,0.00) 74%, rgba(16,18,24,0.72) 92%, #101218 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-2/5"
          style={{
            background:
              'linear-gradient(90deg, rgba(10,14,20,0.28) 0%, rgba(10,14,20,0.06) 62%, transparent 100%)',
          }}
        />

        {/* Sweeping Free-Spirited Calligraphic Signature Lockup (English + Chinese Calligraphy) */}
        <div className="absolute inset-x-0 top-[118px] mx-auto max-w-[1420px] px-5 sm:top-[136px] sm:px-8">
          <div className="max-w-[640px]">
            <p className="text-[11px] font-medium tracking-[0.34em] text-white/78 uppercase drop-shadow-[0_1px_10px_rgba(0,0,0,0.30)]">
              TuMi · Grand Touring
            </p>
            <h1
              className="font-signature mt-1 -ml-1 text-[70px] font-normal leading-[1.06] tracking-[0.01em] text-white sm:text-[96px]"
              style={{
                textShadow:
                  '0 12px 38px rgba(8, 12, 20, 0.44), 0 2px 10px rgba(8, 12, 20, 0.24)',
              }}
            >
              Drive Beyond.
            </h1>
            <p
              className="font-zh-script mt-1.5 text-[24px] font-normal tracking-[0.16em] text-white/92 sm:text-[28px]"
              style={{
                textShadow:
                  '0 6px 24px rgba(8, 12, 20, 0.45), 0 1px 6px rgba(8, 12, 20, 0.26)',
              }}
            >
              实时车库 · 即刻启程
            </p>
          </div>
        </div>
      </div>

      {/* Smoked Architectural Glass Search Bar resting cleanly over the dark obsidian slate */}
      <div className="relative z-[850] mx-auto -mt-[78px] max-w-[1420px] px-5 pb-4 sm:px-8">
        {capsuleContent}
      </div>
    </section>
  );
}
