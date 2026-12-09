import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Car,
  ExternalLink,
  Loader2,
  MapPin,
  Radar,
  Search,
  X,
} from 'lucide-react';
import type {
  AnchorPoint,
  CategoryFilter,
  Offer,
  PlatformId,
  StoreSummary,
} from '../types';
import { estimateRoundTripTaxi, formatDistance, haversineKm } from '../utils/coords';
import { BeijingMap, type MapFocusTarget, type MapMarkerItem } from './BeijingMap';

interface MapExploreViewProps {
  stores: StoreSummary[];
  origin: AnchorPoint;
  panToOriginKey: string;
  selectedCitiesKey: string;
  rentalDays: number;
  platformFilter: 'all' | PlatformId;
  onChangePlatformFilter: (p: 'all' | PlatformId) => void;
  category: CategoryFilter;
  onChangeCategory: (c: CategoryFilter) => void;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  onChangeOrigin: (a: AnchorPoint) => void;
  onLocateMe: () => void;
  locating: boolean;
  onProbeCoordinate: (lat: number, lon: number, label?: string) => Promise<void>;
  probing: boolean;
  onSelectModelKey: (key: string) => void;
}

const RADIUS_OPTIONS = [
  { label: '10km', value: 10 },
  { label: '30km', value: 30 },
  { label: '100km', value: 100 },
  { label: '全部', value: 99999 },
];

const MAP_CATEGORIES: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'ev', label: '新能源' },
  { id: 'sedan', label: '轿车' },
  { id: 'suv', label: 'SUV' },
  { id: 'luxury', label: '豪华' },
  { id: 'mpv', label: 'MPV' },
  { id: 'offroad', label: '越野' },
  { id: 'sports', label: '跑车' },
];

function offerMatchesCategory(o: Offer, cat: CategoryFilter): boolean {
  if (cat === 'all') return true;
  if (cat === 'ev') return o.isNewEnergy;
  if (cat === 'sedan') return o.isSedan;
  if (cat === 'suv') return o.isSuv;
  if (cat === 'luxury') return o.isLuxury;
  if (cat === 'mpv') return o.isMpv;
  if (cat === 'sports') return o.isSports;
  if (cat === 'offroad') return o.isOffroad;
  if (cat === 'specialty') return o.isSpecialty;
  return true;
}

export function MapExploreView({
  stores,
  origin,
  panToOriginKey,
  selectedCitiesKey,
  rentalDays,
  platformFilter,
  onChangePlatformFilter,
  category,
  onChangeCategory,
  searchQuery,
  onChangeSearchQuery,
  onChangeOrigin,
  onLocateMe,
  locating,
  onProbeCoordinate,
  probing,
  onSelectModelKey,
}: MapExploreViewProps) {
  const [radiusKm, setRadiusKm] = useState<number>(99999);
  const [selectedStoreKey, setSelectedStoreKey] = useState<string | null>(null);
  const [hoveredStoreKey, setHoveredStoreKey] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<MapFocusTarget | null>(null);
  const [showUnprobed, setShowUnprobed] = useState<boolean>(false);
  const [storeOffers, setStoreOffers] = useState<Offer[]>([]);
  const [loadingStoreOffers, setLoadingStoreOffers] = useState(false);

  const visibleStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stores
      .filter((s) => {
        if (platformFilter !== 'all' && s.platform !== platformFilter) return false;
        if (category !== 'all' && s.pricedModelCount > 0) {
          if (s.categories && !s.categories.includes(category)) return false;
        }
        if (q) {
          const blob = `${s.cityName} ${s.province} ${s.name} ${s.address} ${s.sampleModels || ''}`.toLowerCase();
          if (!blob.includes(q)) return false;
        }
        return true;
      })
      .map((s) => ({
        ...s,
        key: `${s.platform}:${s.cityId}:${s.storeId}`,
        distKm: haversineKm(origin.lat, origin.lon, s.lat, s.lon),
      }))
      .filter((s) => s.distKm <= radiusKm)
      .sort((a, b) => {
        const aHas = a.pricedModelCount > 0 ? 0 : 1;
        const bHas = b.pricedModelCount > 0 ? 0 : 1;
        if (aHas !== bHas) return aHas - bHas;
        return a.distKm - b.distKm;
      });
  }, [stores, platformFilter, category, searchQuery, origin, radiusKm]);

  const globalMinMatchedPrice = useMemo(() => {
    let min = Infinity;
    for (const s of visibleStores) {
      if (s.minDailyPrice !== null && s.minDailyPrice < min) min = s.minDailyPrice;
    }
    return Number.isFinite(min) ? min : null;
  }, [visibleStores]);

  const mapMarkers = useMemo<MapMarkerItem[]>(() => {
    return visibleStores
      .filter((s) => s.minDailyPrice !== null || showUnprobed)
      .map((s) => ({
        id: s.key,
        platform: s.platform,
        lat: s.lat,
        lon: s.lon,
        label:
          s.minDailyPrice !== null
            ? `[${s.cityName}] ${s.name} · ¥${s.minDailyPrice}起（${s.pricedModelCount}款）`
            : `[${s.cityName}] ${s.name}（点击探测报价）`,
        price: s.minDailyPrice,
        priceLabel: s.minDailyPrice !== null ? `¥${s.minDailyPrice}起` : undefined,
        isCheapest: s.minDailyPrice !== null && s.minDailyPrice === globalMinMatchedPrice,
        probed: s.minDailyPrice !== null,
      }));
  }, [visibleStores, showUnprobed, globalMinMatchedPrice]);

  const selectedStore = useMemo(
    () => visibleStores.find((s) => s.key === selectedStoreKey) || null,
    [visibleStores, selectedStoreKey]
  );

  // On-demand single-store vehicle fetch (< 5ms) so nationwide Map Explore stays feather-light
  useEffect(() => {
    setStoreOffers([]);
    if (!selectedStore) return;
    let alive = true;
    setLoadingStoreOffers(true);
    fetch(
      `/api/store?platform=${encodeURIComponent(selectedStore.platform)}&storeId=${encodeURIComponent(selectedStore.storeId)}&cityId=${encodeURIComponent(selectedStore.cityId)}`
    )
      .then((r) => r.json())
      .then((json) => {
        if (alive && Array.isArray(json?.offers)) {
          setStoreOffers(json.offers);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoadingStoreOffers(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedStore?.key]);

  const displayedStoreOffers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return storeOffers.filter((o) => {
      if (!offerMatchesCategory(o, category)) return false;
      if (q && !`${o.modelName} ${o.category} ${o.cityName} ${o.storeName}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [storeOffers, category, searchQuery]);

  return (
    <section className="fixed inset-0 z-0 h-screen w-screen overflow-hidden">
      <BeijingMap
        fullBleed
        controlsTopOffsetClass="top-[132px] right-5"
        legendOffsetLeftClass="left-5 lg:left-[428px]"
        markers={mapMarkers}
        origin={origin}
        radiusKm={radiusKm < 500 ? radiusKm : null}
        activeMarkerId={selectedStoreKey}
        hoveredMarkerId={hoveredStoreKey}
        fitToMarkersKey={selectedCitiesKey}
        panToOriginKey={panToOriginKey}
        focusTarget={focusTarget}
        onLocateMe={onLocateMe}
        locating={locating}
        onSelectMarker={(m) => {
          setSelectedStoreKey(m.id);
          setFocusTarget({ lat: m.lat, lon: m.lon, key: `pin-${m.id}-${Date.now()}`, preserveZoom: true, onlyIfNearEdge: true });
          if (!m.probed) onProbeCoordinate(m.lat, m.lon, m.label);
        }}
        onHoverMarker={setHoveredStoreKey}
        onMapClick={(lat, lon) => {
          onChangeOrigin({
            id: 'custom-pin',
            name: `地图选点 (${lat.toFixed(3)}, ${lon.toFixed(3)})`,
            lat,
            lon,
          });
        }}
        hintText="点击地图任意位置重设出发点"
      />

      {/* Top-Right Floating Dual-Theme Radius & Probe Controls */}
      <div className="pointer-events-none fixed top-[80px] right-5 z-[760] flex flex-wrap items-center justify-end gap-2">
        <div className="gt-theme-glass pointer-events-auto inline-flex items-center gap-1 rounded-full p-1">
          {RADIUS_OPTIONS.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setRadiusKm(r.value)}
              className={`apple-press rounded-full px-3 py-1 text-[12px] font-medium transition ${
                radiusKm === r.value
                  ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              {r.label}
            </button>
          ))}
          <div className="mx-0.5 h-3.5 w-px bg-[var(--hairline-strong)]" />
          <button
            type="button"
            onClick={() => setShowUnprobed((v) => !v)}
            className={`apple-press rounded-full px-3 py-1 text-[12px] font-medium transition ${
              showUnprobed
                ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            {showUnprobed ? '含未探测' : '仅报价'}
          </button>
        </div>

        <button
          type="button"
          disabled={probing}
          onClick={() => onProbeCoordinate(origin.lat, origin.lon, origin.name)}
          className="gt-btn-primary pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold disabled:opacity-55"
        >
          {probing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Radar className="h-3.5 w-3.5" />
          )}
          <span>{probing ? '探测中...' : '探测起点周边'}</span>
        </button>
      </div>

      {/* Left Floating Dual-Theme Frosted Sidebar */}
      <aside className="gt-theme-glass fixed top-[80px] bottom-5 left-5 z-[760] flex w-[calc(100vw-40px)] max-w-[392px] flex-col overflow-hidden rounded-[20px]">
        <div className="border-b border-[var(--hairline)] px-4 pt-4 pb-3">
          <div className="relative flex items-center rounded-full bg-[var(--surface-subtle)] px-3.5 py-2 ring-1 ring-[var(--hairline)]">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-tertiary)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onChangeSearchQuery(e.target.value)}
              placeholder="搜全国城市、车型或网点..."
              className="w-full bg-transparent px-2 text-[13px] font-medium text-[var(--ink)] placeholder:font-normal placeholder:text-[var(--ink-tertiary)] outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onChangeSearchQuery('')}
                className="rounded-full p-0.5 text-[var(--ink-tertiary)] hover:text-[var(--ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="mt-2.5 flex items-center gap-1 overflow-x-auto pb-0.5">
            {MAP_CATEGORIES.map((c) => {
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onChangeCategory(c.id)}
                  className={`apple-press shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                      : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle-hover)] hover:text-[var(--ink)]'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
            <div className="flex min-w-0 items-center gap-1 text-[var(--ink-secondary)]">
              <MapPin className="h-3 w-3 shrink-0 text-[var(--champagne-ink)]" />
              <span className="truncate">起点：{origin.name}</span>
            </div>
            <div className="inline-flex shrink-0 items-center gap-1">
              {(
                [
                  { id: 'all', label: '全部' },
                  { id: 'zuche', label: '神州' },
                  { id: 'ehi', label: '一嗨' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChangePlatformFilter(p.id)}
                  className={`rounded-full px-2 py-0.5 font-medium transition ${
                    platformFilter === p.id
                      ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {selectedStore ? (
          <>
            <div className="border-b border-[var(--hairline)] bg-[var(--surface-subtle)] p-4">
              <button
                type="button"
                onClick={() => setSelectedStoreKey(null)}
                className="mb-2 inline-flex items-center gap-1 text-[12px] font-medium text-[var(--champagne-ink)] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回网点列表
              </button>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        selectedStore.platform === 'ehi' ? 'bg-[#4E84A8]' : 'bg-[#C27B24]'
                      }`}
                    />
                    <span>{selectedStore.platform === 'ehi' ? '一嗨' : '神州'}</span>
                    <span>· {selectedStore.cityName}</span>
                  </div>
                  <h3 className="mt-0.5 font-display text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                    {selectedStore.name}
                  </h3>
                  <p className="mt-0.5 text-[12px] text-[var(--ink-secondary)]">
                    {selectedStore.address}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--ink-tertiary)] tabular-nums">
                    距起点 {formatDistance(selectedStore.distKm)} · 估算往返打车约 ¥
                    {estimateRoundTripTaxi(selectedStore.distKm)}
                  </p>
                </div>
                <a
                  href={selectedStore.bookingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="apple-press inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--hairline-strong)] bg-[var(--surface)] px-3 py-1.5 text-[11px] font-medium text-[var(--ink)]"
                >
                  官网
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-3.5">
              {loadingStoreOffers ? (
                <div className="flex items-center justify-center gap-2 py-12 text-[12px] text-[var(--ink-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--champagne-ink)]" />
                  正在读取该网点在租车型...
                </div>
              ) : displayedStoreOffers.length === 0 ? (
                <div className="rounded-[16px] bg-[var(--surface-subtle)] p-7 text-center">
                  <p className="text-[13px] font-medium text-[var(--ink)]">
                    该网点暂无当前筛选条件下的实时报价
                  </p>
                  <button
                    type="button"
                    disabled={probing}
                    onClick={() =>
                      onProbeCoordinate(selectedStore.lat, selectedStore.lon, selectedStore.name)
                    }
                    className="gt-btn-primary mt-4 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold"
                  >
                    {probing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    实时探测该网点周边
                  </button>
                </div>
              ) : (
                displayedStoreOffers.map((offer) => (
                  <div
                    key={offer.id}
                    onClick={() => onSelectModelKey(offer.normalizedKey)}
                    className="apple-press flex cursor-pointer items-center justify-between gap-3 rounded-[14px] border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3 transition hover:border-[var(--champagne)]/40 hover:bg-[var(--surface-subtle-hover)]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-16 shrink-0 items-center justify-center">
                        {offer.imageUrl ? (
                          <img
                            src={offer.imageUrl}
                            alt={offer.modelName}
                            referrerPolicy="no-referrer"
                            className="max-h-full max-w-full object-contain"
                          />
                        ) : (
                          <Car className="h-5 w-5 text-[var(--ink-tertiary)]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-[var(--ink)]">
                          {offer.modelName}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[var(--ink-secondary)]">
                          {offer.category} · {offer.energyType}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <div className="font-display text-[16px] font-semibold text-[var(--ink)]">
                        ¥{offer.dailyPrice}
                        <span className="text-[10px] font-normal text-[var(--ink-tertiary)]">
                          /天
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--ink-tertiary)]">
                        {rentalDays}天 ¥{Math.round(offer.dailyPrice * rentalDays)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-baseline justify-between px-4 pt-3 pb-2">
              <span className="text-[13px] font-semibold text-[var(--ink)]">
                范围内网点（{visibleStores.length}）
              </span>
              <span className="text-[11px] text-[var(--ink-tertiary)] tabular-nums">
                {visibleStores.filter((s) => s.pricedModelCount > 0).length} 家实时报价
              </span>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto px-3.5 pb-4">
              {visibleStores.slice(0, 180).map((s) => {
                const isPriced = s.minDailyPrice !== null;
                return (
                  <div
                    key={s.key}
                    onMouseEnter={() => setHoveredStoreKey(s.key)}
                    onMouseLeave={() => setHoveredStoreKey(null)}
                    onClick={() => {
                      setSelectedStoreKey(s.key);
                      setFocusTarget({ lat: s.lat, lon: s.lon, key: `card-${s.key}-${Date.now()}`, zoom: 10 });
                    }}
                    className={`cursor-pointer rounded-[14px] border p-3.5 transition ${
                      hoveredStoreKey === s.key
                        ? 'border-[var(--champagne)]/45 bg-[var(--surface-subtle-hover)]'
                        : 'border-[var(--hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-subtle-hover)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              s.platform === 'ehi' ? 'bg-[#4E84A8]' : 'bg-[#C27B24]'
                            }`}
                          />
                          <span>{s.platform === 'ehi' ? '一嗨' : '神州'}</span>
                          <span>· {s.cityName}</span>
                          <span className="tabular-nums">· {formatDistance(s.distKm)}</span>
                        </div>
                        <div className="mt-0.5 truncate text-[14px] font-semibold text-[var(--ink)]">
                          {s.name}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--ink-secondary)]">
                          {isPriced
                            ? `${s.pricedModelCount} 款可租 · 最低 ${s.cheapestModelName || '特惠车'}`
                            : s.address || '目录网点（点击探测报价）'}
                        </p>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        {isPriced ? (
                          <div className="font-display text-[17px] font-semibold text-[var(--ink)]">
                            ¥{s.minDailyPrice}
                            <span className="text-[10px] font-normal text-[var(--ink-tertiary)]">
                              起
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[var(--ink-tertiary)]">待探测</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </aside>
    </section>
  );
}
