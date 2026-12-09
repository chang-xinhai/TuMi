import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AnchorPoint,
  CategoryFilter,
  PlatformId,
  RadarResponse,
  SortOption,
  ThemeMode,
  ViewMode,
} from './types';
import { wgs84ToGcj02 } from './utils/coords';
import { fetchGeoIp, fetchRadarData, IS_STATIC_MODE } from './utils/api';
import { TopBar } from './components/TopBar';
import { CommandDock } from './components/CommandDock';
import { DealsRibbon } from './components/DealsRibbon';
import { FilterBar } from './components/FilterBar';
import { enrichModelWithOrigin, ModelGrid, type EnrichedModel } from './components/ModelGrid';
import { ModelDetailDrawer } from './components/ModelDetailDrawer';
import { MapExploreView } from './components/MapExploreView';
import { AccountConnectModal } from './components/AccountConnectModal';
import { CompareTray } from './components/CompareTray';
import { CompareModal } from './components/CompareModal';

const DEFAULT_ORIGIN: AnchorPoint = {
  id: 'bj-haidian',
  name: '北京 · 中关村 / 海淀',
  cityId: 'beijing',
  lat: 39.984,
  lon: 116.306,
};

function encodeCitiesParam(
  ids: string[],
  allCityCount: number,
  presets: { id: string; cityIds: string[] }[] = []
): string {
  if (allCityCount > 0 && ids.length >= allCityCount) return 'all';
  const idSet = new Set(ids);
  for (const p of presets) {
    if (p.cityIds.length === ids.length && p.cityIds.every((x) => idSet.has(x))) {
      return p.id;
    }
  }
  return ids.join(',');
}

function loadSavedCityIds(): string[] {
  try {
    const raw = localStorage.getItem('tumi_selected_cities');
    if (raw === '"all"' || raw === 'all') return ['__all__'];
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length > 0) return arr;
    }
  } catch {}
  return ['__all__'];
}

function fmtDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 86400000);
}

function calcDays(d1: string, d2: string): number {
  const t1 = Date.parse(`${d1}T10:00:00+08:00`);
  const t2 = Date.parse(`${d2}T10:00:00+08:00`);
  if (!Number.isFinite(t1) || !Number.isFinite(t2) || t2 <= t1) return 1;
  return Math.max(1, Math.ceil((t2 - t1) / 86400000));
}

function matchesCategory(
  item: {
    isNewEnergy: boolean;
    isSedan: boolean;
    isSuv: boolean;
    isLuxury: boolean;
    isMpv: boolean;
    isSports: boolean;
    isOffroad: boolean;
    isSpecialty: boolean;
  },
  cat: CategoryFilter
): boolean {
  if (cat === 'all') return true;
  if (cat === 'ev') return item.isNewEnergy;
  if (cat === 'sedan') return item.isSedan;
  if (cat === 'suv') return item.isSuv;
  if (cat === 'luxury') return item.isLuxury;
  if (cat === 'mpv') return item.isMpv;
  if (cat === 'sports') return item.isSports;
  if (cat === 'offroad') return item.isOffroad;
  if (cat === 'specialty') return item.isSpecialty;
  return true;
}

export default function App() {
  const [selectedCityIds, setSelectedCityIds] = useState<string[]>(loadSavedCityIds);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('tumi_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {}
    return 'dark';
  });
  const [data, setData] = useState<RadarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('models');
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [onlyJingPlate, setOnlyJingPlate] = useState(false);
  const [onlySelfOr24h, setOnlySelfOr24h] = useState(false);
  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformId>('all');
  const [sortBy, setSortBy] = useState<SortOption>('price');
  const [origin, setOrigin] = useState<AnchorPoint>(DEFAULT_ORIGIN);
  const [panToOriginKey, setPanToOriginKey] = useState('');
  const [locating, setLocating] = useState(false);
  const [selectedModelKey, setSelectedModelKey] = useState<string | null>(null);
  const [compareKeys, setCompareKeys] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [accountModal, setAccountModal] = useState<{ open: boolean; tab: PlatformId }>({
    open: false,
    tab: 'ehi',
  });
  const [probing, setProbing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [pickupDate, setPickupDate] = useState(() => fmtDate(addDays(new Date(), 2)));
  const [returnDate, setReturnDate] = useState(() => fmtDate(addDays(new Date(), 4)));
  const [datesInitialized, setDatesInitialized] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4200);
  }, []);

  const handleChangeSelectedCities = useCallback(
    (ids: string[]) => {
      const clean = ids.length ? ids : ['beijing'];
      setSelectedCityIds(clean);
      if (!clean.includes('beijing') && !clean.includes('__all__')) {
        setOnlyJingPlate(false);
      }
      try {
        const total = data?.cities?.length || 0;
        if (total > 0 && clean.length >= total) {
          localStorage.setItem('tumi_selected_cities', JSON.stringify('all'));
        } else {
          localStorage.setItem('tumi_selected_cities', JSON.stringify(clean));
        }
      } catch {}
    },
    [data?.cities?.length]
  );

  const handleChangeViewMode = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const citiesQueryParam = useMemo(() => {
    if (selectedCityIds.includes('__all__')) return 'all';
    return encodeCitiesParam(selectedCityIds, data?.cities?.length || 0, data?.presets || []);
  }, [selectedCityIds, data?.cities?.length, data?.presets]);

  const fetchRadar = useCallback(
    async (cityIdsOverride?: string[]) => {
      const effectiveIds = cityIdsOverride || selectedCityIds;
      const param = cityIdsOverride
        ? encodeCitiesParam(cityIdsOverride, data?.cities?.length || 0, data?.presets || [])
        : citiesQueryParam;
      try {
        const json = await fetchRadarData({
          citiesParam: param,
          selectedCityIds: effectiveIds,
          originLat: origin.lat,
          originLon: origin.lon,
        });
        if (!json) return;
        setData(json);
        if (selectedCityIds.includes('__all__') && json.cities.length > 0) {
          setSelectedCityIds(json.cities.map((c) => c.id));
        }
        setLoading(false);
        if (!datesInitialized && json.meta.pickupTime && json.meta.returnTime) {
          setPickupDate(json.meta.pickupTime.slice(0, 10));
          setReturnDate(json.meta.returnTime.slice(0, 10));
          setDatesInitialized(true);
        }
      } catch {}
    },
    [citiesQueryParam, origin.lat, origin.lon, datesInitialized, data?.cities?.length, data?.presets, selectedCityIds]
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('tumi_theme', theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    fetchRadar();
  }, [fetchRadar]);

  // Invisible gentle polling while newly selected cities stream in or explicit scan runs
  const syncingSelected = data?.meta.backgroundSync?.syncingSelected ?? 0;
  const isScanning = data?.meta.scanProgress.running ?? false;
  useEffect(() => {
    if (!isScanning && syncingSelected <= 0) return;
    const interval = isScanning ? 1200 : 2200;
    const timer = setInterval(() => fetchRadar(), interval);
    return () => clearInterval(timer);
  }, [isScanning, syncingSelected, fetchRadar]);

  const handleSelectOrigin = useCallback((a: AnchorPoint) => {
    setOrigin(a);
    setPanToOriginKey(`${a.id}-${Date.now()}`);
  }, []);

  // 3-Tier Rock-Solid Smart Location (Fast browser GPS -> Seamless China-direct IP fallback -> NEVER dead-ends!)
  const handleSmartLocate = useCallback(async () => {
    setLocating(true);

    const fallbackToIp = async (reason?: string) => {
      try {
        const json = await fetchGeoIp();
        if (json.ok && Number.isFinite(json.lat) && Number.isFinite(json.lon)) {
          const ipOrigin: AnchorPoint = {
            id: 'my-location-ip',
            name: json.label || '我的当前城区',
            lat: json.lat!,
            lon: json.lon!,
          };
          setOrigin(ipOrigin);
          setPanToOriginKey(`ip-${Date.now()}`);
          showToast(
            reason
              ? `已自动定位至「${ipOrigin.name}」（${reason}）`
              : `已智能定位至「${ipOrigin.name}」，距离与交通费已实时重算`
          );
          return true;
        }
      } catch {}
      return false;
    };

    if (!('geolocation' in navigator)) {
      const ok = await fallbackToIp('网络定位');
      setLocating(false);
      if (!ok) showToast('无法自动定位，请在出发位置框直接输入地址或商圈搜索');
      return;
    }

    // Try fast low-accuracy OS location first (4s timeout — avoids Chrome hanging on Google Location Services in China!)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const [gcjLat, gcjLon] = wgs84ToGcj02(pos.coords.latitude, pos.coords.longitude);
        const myOrigin: AnchorPoint = {
          id: 'my-location',
          name: '我的精准位置',
          lat: gcjLat,
          lon: gcjLon,
        };
        setOrigin(myOrigin);
        setPanToOriginKey(`gps-${Date.now()}`);
        showToast(
          `已通过系统定位获取当前位置（精度 ±${Math.round(pos.coords.accuracy || 50)}m）`
        );
      },
      async () => {
        // Seamless automatic fallback to China-direct IP geolocation — zero ugly timeout errors!
        const ok = await fallbackToIp('网络城区定位，可随时搜索具体地址微调');
        setLocating(false);
        if (!ok) showToast('定位暂不可用，请直接搜索地址或点击地图设出发点');
      },
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 300000 }
    );
  }, [showToast]);

  const serverPickupDate = data?.meta.pickupTime?.slice(0, 10) || pickupDate;
  const serverReturnDate = data?.meta.returnTime?.slice(0, 10) || returnDate;
  const datesDirty = pickupDate !== serverPickupDate || returnDate !== serverReturnDate;
  const displayRentalDays = calcDays(pickupDate, returnDate);

  const triggerScan = useCallback(
    async (cityIds = selectedCityIds, pDate = pickupDate, rDate = returnDate) => {
      if (IS_STATIC_MODE) {
        showToast('当前为 GitHub Pages 定时快照，按所选城市即时筛选展示；本地运行可自定义任意租期现查');
        await fetchRadar(cityIds);
        return;
      }
      const activePlatforms: PlatformId[] = ['zuche'];
      if (data?.meta.platforms.ehi.status === 'ready' || data?.meta.ehiSession.profileExists) {
        activePlatforms.push('ehi');
      }
      await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cityIds,
          pickupTime: `${pDate} 10:00`,
          returnTime: `${rDate} 10:00`,
          platforms: activePlatforms,
        }),
      });
      await fetchRadar();
    },
    [
      selectedCityIds,
      pickupDate,
      returnDate,
      data?.meta.platforms.ehi.status,
      data?.meta.ehiSession.profileExists,
      fetchRadar,
      showToast,
    ]
  );

  const handleApplyPreset = (offsetDays: number, durationDays: number) => {
    const d1 = fmtDate(addDays(new Date(), offsetDays));
    const d2 = fmtDate(addDays(new Date(), offsetDays + durationDays));
    setPickupDate(d1);
    setReturnDate(d2);
    triggerScan(selectedCityIds, d1, d2);
  };

  const handleProbeCoordinate = async (lat: number, lon: number, label?: string) => {
    if (IS_STATIC_MODE) {
      showToast('在线静态快照暂不支持现查未收录网点，本地运行 npm run dev 可实时探测任意坐标');
      return;
    }
    setProbing(true);
    try {
      const res = await fetch('/api/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat,
          lon,
          pickupTime: `${pickupDate} 10:00`,
          returnTime: `${returnDate} 10:00`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '探测失败');
      await fetchRadar();
      showToast(
        `已在「${label || json.cityName}」周边探测到 ${json.probedStores} 家网点、${json.probedOffers} 条报价`
      );
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : '探测失败');
    } finally {
      setProbing(false);
    }
  };

  const baseModels = data?.models || [];
  const allStores = data?.stores || [];
  const rentalDays = data?.meta.rentalDays || displayRentalDays;

  const categoryCounts = useMemo<Record<CategoryFilter, number>>(() => {
    const counts: Record<CategoryFilter, number> = {
      all: baseModels.length,
      ev: 0,
      sedan: 0,
      suv: 0,
      luxury: 0,
      mpv: 0,
      sports: 0,
      offroad: 0,
      specialty: 0,
    };
    for (const m of baseModels) {
      if (m.isNewEnergy) counts.ev += 1;
      if (m.isSedan) counts.sedan += 1;
      if (m.isSuv) counts.suv += 1;
      if (m.isLuxury) counts.luxury += 1;
      if (m.isMpv) counts.mpv += 1;
      if (m.isSports) counts.sports += 1;
      if (m.isOffroad) counts.offroad += 1;
      if (m.isSpecialty) counts.specialty += 1;
    }
    return counts;
  }, [baseModels]);

  const filteredModels = useMemo<EnrichedModel[]>(() => {
    const q = searchQuery.trim().toLowerCase();

    const matched: EnrichedModel[] = [];
    for (const model of baseModels) {
      if (!matchesCategory(model, category)) continue;
      if (platformFilter !== 'all' && !model.platforms.includes(platformFilter)) continue;
      if (onlyJingPlate && !model.hasJingPlate) continue;
      if (onlySelfOr24h && !model.hasSelfService && !model.has24h) continue;

      if (q) {
        const text = [
          model.displayName,
          model.rawNames.join(' '),
          model.sampleDesc,
          model.category,
          model.energyType,
          model.cities.join(' '),
          model.districts.join(' '),
          model.cheapestStore.cityName,
          model.cheapestStore.storeName,
        ]
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) continue;
      }

      matched.push(enrichModelWithOrigin(model, origin, rentalDays));
    }

    matched.sort((a, b) => {
      if (sortBy === 'price') return a.minDailyPrice - b.minDailyPrice || a.nearestKm - b.nearestKm;
      if (sortBy === 'totalCost') return a.bestTotalCost - b.bestTotalCost;
      if (sortBy === 'distance') return a.nearestKm - b.nearestKm || a.minDailyPrice - b.minDailyPrice;
      if (sortBy === 'spread') return b.priceSpread - a.priceSpread || a.minDailyPrice - b.minDailyPrice;
      return b.storeCount - a.storeCount || a.minDailyPrice - b.minDailyPrice;
    });

    return matched;
  }, [
    baseModels,
    searchQuery,
    category,
    onlyJingPlate,
    onlySelfOr24h,
    platformFilter,
    sortBy,
    origin,
    rentalDays,
  ]);

  const regionSummaryLabel = useMemo(() => {
    const total = data?.cities?.length || 0;
    if (total > 0 && selectedCityIds.length >= total) return `全国 ${total} 城`;
    const matchedPreset = (data?.presets || []).find(
      (p) =>
        p.cityIds.length === selectedCityIds.length &&
        p.cityIds.every((id) => selectedCityIds.includes(id))
    );
    if (matchedPreset) return matchedPreset.label;
    return `${selectedCityIds.length} 城`;
  }, [data?.cities?.length, data?.presets, selectedCityIds]);

  const handleToggleCompare = useCallback(
    (key: string) => {
      setCompareKeys((prev) => {
        if (prev.includes(key)) {
          return prev.filter((k) => k !== key);
        }
        if (prev.length >= 4) {
          showToast('最多同时对比 4 款车型，请先移出 1 款再添加');
          return prev;
        }
        return [...prev, key];
      });
    },
    [showToast]
  );

  const selectedModel = useMemo(() => {
    if (!selectedModelKey) return null;
    return (
      filteredModels.find((m) => m.key === selectedModelKey) ||
      baseModels.find((m) => m.key === selectedModelKey) ||
      null
    );
  }, [selectedModelKey, filteredModels, baseModels]);

  const comparedModels = useMemo<EnrichedModel[]>(() => {
    const out: EnrichedModel[] = [];
    for (const k of compareKeys) {
      const m =
        filteredModels.find((x) => x.key === k) ||
        (() => {
          const base = baseModels.find((x) => x.key === k);
          return base ? enrichModelWithOrigin(base, origin, rentalDays) : null;
        })();
      if (m) out.push(m);
    }
    return out;
  }, [compareKeys, filteredModels, baseModels, origin, rentalDays]);

  const defaultPlatforms = {
    zuche: {
      status: 'idle' as const,
      message: '加载中...',
      updatedAt: null,
      storeCount: 0,
      pricedStoreCount: 0,
      offerCount: 0,
      loggedIn: false,
    },
    ehi: {
      status: 'needs-login' as const,
      message: '需登录本地 Chrome',
      updatedAt: null,
      storeCount: 0,
      pricedStoreCount: 0,
      offerCount: 0,
      loggedIn: false,
    },
  };

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] transition-colors duration-300">
      <TopBar
        viewMode={viewMode}
        onChangeViewMode={handleChangeViewMode}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        platforms={data?.meta.platforms || defaultPlatforms}
        scanProgress={
          data?.meta.scanProgress || {
            running: loading,
            phase: 'idle',
            completed: 0,
            total: 1,
            message: '',
            startedAt: null,
          }
        }
        regionSummaryLabel={regionSummaryLabel}
        uniqueModelCount={data?.meta.counts.uniqueModels || 0}
        silentSyncing={syncingSelected > 0}
        onOpenAccountModal={(tab) => setAccountModal({ open: true, tab })}
        onRefresh={() => triggerScan()}
      />

      {viewMode === 'models' ? (
        <>
          <CommandDock
            macroRegions={data?.macroRegions || []}
            provinces={data?.provinces || ['北京', '上海', '天津', '重庆']}
            presets={data?.presets || []}
            cities={data?.cities || []}
            selectedCityIds={selectedCityIds}
            onChangeSelectedCities={handleChangeSelectedCities}
            onScanCities={(ids) => triggerScan(ids)}
            origin={origin}
            anchors={data?.anchors || [DEFAULT_ORIGIN]}
            onChangeOrigin={handleSelectOrigin}
            onSmartLocate={handleSmartLocate}
            locating={locating}
            pickupDate={pickupDate}
            returnDate={returnDate}
            rentalDays={displayRentalDays}
            datesDirty={datesDirty}
            onChangePickupDate={(v) => {
              setPickupDate(v);
              if (v >= returnDate) {
                setReturnDate(fmtDate(addDays(new Date(`${v}T10:00:00`), 2)));
              }
            }}
            onChangeReturnDate={setReturnDate}
            onApplyPreset={handleApplyPreset}
            searchQuery={searchQuery}
            onChangeSearchQuery={setSearchQuery}
            scanning={Boolean(data?.meta.scanProgress.running)}
          />

          {data?.deals && data.deals.length > 0 && !searchQuery && category === 'all' && (
            <DealsRibbon deals={data.deals} onSelectModelKey={setSelectedModelKey} />
          )}

          <FilterBar
            viewMode={viewMode}
            category={category}
            onChangeCategory={setCategory}
            showBeijingPlateFilter={selectedCityIds.includes('beijing')}
            onlyJingPlate={onlyJingPlate}
            onToggleJingPlate={() => setOnlyJingPlate((v) => !v)}
            onlySelfOr24h={onlySelfOr24h}
            onToggleSelfOr24h={() => setOnlySelfOr24h((v) => !v)}
            platformFilter={platformFilter}
            onChangePlatformFilter={setPlatformFilter}
            sortBy={sortBy}
            onChangeSortBy={setSortBy}
            categoryCounts={categoryCounts}
          />

          <ModelGrid
            models={filteredModels}
            origin={origin}
            rentalDays={rentalDays}
            loading={loading || Boolean(data?.meta.scanProgress.running)}
            compareKeys={compareKeys}
            onToggleCompare={handleToggleCompare}
            onSelectModel={(m) => setSelectedModelKey(m.key)}
          />
        </>
      ) : (
        <MapExploreView
          stores={allStores}
          origin={origin}
          panToOriginKey={panToOriginKey}
          selectedCitiesKey={`${citiesQueryParam}-${allStores.length}`}
          rentalDays={rentalDays}
          platformFilter={platformFilter}
          onChangePlatformFilter={setPlatformFilter}
          category={category}
          onChangeCategory={setCategory}
          searchQuery={searchQuery}
          onChangeSearchQuery={setSearchQuery}
          onChangeOrigin={setOrigin}
          onLocateMe={handleSmartLocate}
          locating={locating}
          onProbeCoordinate={handleProbeCoordinate}
          probing={probing}
          onSelectModelKey={(k) => setSelectedModelKey(k)}
        />
      )}

      <ModelDetailDrawer
        model={selectedModel}
        citiesQueryParam={citiesQueryParam}
        selectedCityIds={selectedCityIds}
        origin={origin}
        rentalDays={rentalDays}
        pickupTime={data?.meta.pickupTime || `${pickupDate} 10:00`}
        returnTime={data?.meta.returnTime || `${returnDate} 10:00`}
        zucheLoggedIn={Boolean(data?.meta.platforms.zuche.loggedIn)}
        isCompared={Boolean(selectedModel && compareKeys.includes(selectedModel.key))}
        onToggleCompare={handleToggleCompare}
        onOpenZucheLogin={() => setAccountModal({ open: true, tab: 'zuche' })}
        onClose={() => setSelectedModelKey(null)}
      />

      <CompareTray
        models={comparedModels}
        onRemove={(k) => setCompareKeys((prev) => prev.filter((x) => x !== k))}
        onClear={() => {
          setCompareKeys([]);
          setCompareModalOpen(false);
        }}
        onOpenCompare={() => setCompareModalOpen(true)}
      />

      <CompareModal
        open={compareModalOpen && comparedModels.length > 0}
        models={comparedModels}
        rentalDays={rentalDays}
        onRemoveModel={(k) => {
          setCompareKeys((prev) => {
            const next = prev.filter((x) => x !== k);
            if (next.length === 0) setCompareModalOpen(false);
            return next;
          });
        }}
        onSelectModelDetail={(k) => setSelectedModelKey(k)}
        onClose={() => setCompareModalOpen(false)}
      />

      <AccountConnectModal
        open={accountModal.open}
        initialTab={accountModal.tab}
        onClose={() => setAccountModal((prev) => ({ ...prev, open: false }))}
        platforms={data?.meta.platforms || defaultPlatforms}
        zucheSession={
          data?.meta.zucheSession || {
            chromeAvailable: true,
            profileExists: false,
            windowOpen: false,
            loggedIn: false,
          }
        }
        ehiSession={
          data?.meta.ehiSession || {
            chromeAvailable: true,
            profileExists: false,
            windowOpen: false,
          }
        }
        selectedCityIds={selectedCityIds}
        scanning={Boolean(data?.meta.scanProgress.running)}
        onRefreshData={() => fetchRadar()}
      />

      {/* Dual-Theme Architectural Floating Toast */}
      {toast && (
        <div className="gt-theme-glass fixed bottom-20 left-1/2 z-[1300] -translate-x-1/2 rounded-full px-5 py-2.5 text-[13px] font-medium text-[var(--ink)]">
          {toast}
        </div>
      )}
    </div>
  );
}
