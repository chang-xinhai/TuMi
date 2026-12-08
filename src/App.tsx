import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AnchorPoint,
  CategoryFilter,
  Offer,
  PlatformId,
  RadarResponse,
  SortOption,
  ThemeMode,
  ViewMode,
} from './types';
import { wgs84ToGcj02 } from './utils/coords';
import { TopBar } from './components/TopBar';
import { CommandDock } from './components/CommandDock';
import { DealsRibbon } from './components/DealsRibbon';
import { FilterBar } from './components/FilterBar';
import { enrichModelWithOrigin, ModelGrid, type EnrichedModel } from './components/ModelGrid';
import { ModelDetailDrawer } from './components/ModelDetailDrawer';
import { MapExploreView } from './components/MapExploreView';
import { AccountConnectModal } from './components/AccountConnectModal';

const DEFAULT_ORIGIN: AnchorPoint = {
  id: 'bj-haidian',
  name: '北京 · 中关村 / 海淀',
  cityId: 'beijing',
  lat: 39.984,
  lon: 116.306,
};

function loadSavedCityIds(): string[] {
  try {
    const raw = localStorage.getItem('tumi_selected_cities');
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length > 0) return arr;
    }
  } catch {}
  return ['beijing', 'tianjin'];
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

  const handleChangeSelectedCities = useCallback((ids: string[]) => {
    const clean = ids.length ? ids : ['beijing'];
    setSelectedCityIds(clean);
    if (!clean.includes('beijing')) {
      setOnlyJingPlate(false);
    }
    try {
      localStorage.setItem('tumi_selected_cities', JSON.stringify(clean));
    } catch {}
  }, []);

  const handleChangeViewMode = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const fetchRadar = useCallback(
    async (cityIdsOverride?: string[]) => {
      const ids = cityIdsOverride || selectedCityIds;
      try {
        const res = await fetch(`/api/radar?cities=${encodeURIComponent(ids.join(','))}`);
        if (!res.ok) return;
        const json: RadarResponse = await res.json();
        setData(json);
        setLoading(false);
        if (!datesInitialized && json.meta.pickupTime && json.meta.returnTime) {
          setPickupDate(json.meta.pickupTime.slice(0, 10));
          setReturnDate(json.meta.returnTime.slice(0, 10));
          setDatesInitialized(true);
        }
      } catch {}
    },
    [selectedCityIds, datesInitialized]
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('tumi_theme', theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    fetchRadar(selectedCityIds);
  }, [selectedCityIds, fetchRadar]);

  // Smooth polling while backend scan is active
  useEffect(() => {
    const isRunning = data?.meta.scanProgress.running ?? false;
    if (!isRunning) return;
    const timer = setInterval(() => fetchRadar(), 1200);
    return () => clearInterval(timer);
  }, [data?.meta.scanProgress.running, fetchRadar]);

  const handleSelectOrigin = useCallback((a: AnchorPoint) => {
    setOrigin(a);
    setPanToOriginKey(`${a.id}-${Date.now()}`);
  }, []);

  // 3-Tier Rock-Solid Smart Location (Fast browser GPS -> Seamless China-direct IP fallback -> NEVER dead-ends!)
  const handleSmartLocate = useCallback(async () => {
    setLocating(true);

    const fallbackToIp = async (reason?: string) => {
      try {
        const res = await fetch('/api/geo/ip');
        const json = await res.json();
        if (json.ok && Number.isFinite(json.lat) && Number.isFinite(json.lon)) {
          const ipOrigin: AnchorPoint = {
            id: 'my-location-ip',
            name: json.label || '我的当前城区',
            lat: json.lat,
            lon: json.lon,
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

      const validOffers = model.offers.filter((o) => {
        if (platformFilter !== 'all' && o.platform !== platformFilter) return false;
        if (onlyJingPlate && !o.isJingPlate) return false;
        if (onlySelfOr24h && !o.selfService && !o.is24h) return false;
        return true;
      });
      if (validOffers.length === 0) continue;

      if (q) {
        const text = [
          model.displayName,
          model.rawNames.join(' '),
          model.sampleDesc,
          model.category,
          model.energyType,
          model.cities.join(' '),
          model.districts.join(' '),
          validOffers.map((o) => `${o.cityName} ${o.storeName} ${o.storeAddress}`).join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) continue;
      }

      const sortedOffers = [...validOffers].sort((a, b) => a.dailyPrice - b.dailyPrice);
      const minP = sortedOffers[0].dailyPrice;
      const maxP = sortedOffers[sortedOffers.length - 1].dailyPrice;
      const storeIds = new Set(sortedOffers.map((o) => `${o.platform}:${o.storeId}`));
      const scopedCities = Array.from(new Set(sortedOffers.map((o) => o.cityName)));

      const scopedModel = {
        ...model,
        offers: sortedOffers,
        cities: scopedCities,
        storeCount: storeIds.size,
        offerCount: sortedOffers.length,
        minDailyPrice: minP,
        maxDailyPrice: maxP,
        priceSpread: Math.round(maxP - minP),
        minTotalPrice: Math.round(minP * rentalDays),
        cheapestStore: {
          platform: sortedOffers[0].platform,
          cityId: sortedOffers[0].cityId,
          cityName: sortedOffers[0].cityName,
          storeId: sortedOffers[0].storeId,
          storeName: sortedOffers[0].storeName,
          district: sortedOffers[0].district,
          lat: sortedOffers[0].lat,
          lon: sortedOffers[0].lon,
        },
      };

      matched.push(enrichModelWithOrigin(scopedModel, origin, rentalDays));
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

  const filteredOffers = useMemo<Offer[]>(() => {
    return filteredModels.flatMap((m) => m.offers);
  }, [filteredModels]);

  const selectedModel = useMemo(() => {
    if (!selectedModelKey) return null;
    return (
      filteredModels.find((m) => m.key === selectedModelKey) ||
      baseModels.find((m) => m.key === selectedModelKey) ||
      null
    );
  }, [selectedModelKey, filteredModels, baseModels]);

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
        selectedCityCount={selectedCityIds.length}
        uniqueModelCount={data?.meta.counts.uniqueModels || 0}
        onOpenAccountModal={(tab) => setAccountModal({ open: true, tab })}
        onRefresh={() => triggerScan()}
      />

      {viewMode === 'models' ? (
        <>
          <CommandDock
            provinces={data?.provinces || ['北京', '天津', '河北']}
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
            onSelectModel={(m) => setSelectedModelKey(m.key)}
          />
        </>
      ) : (
        <MapExploreView
          stores={allStores}
          filteredOffers={filteredOffers}
          origin={origin}
          panToOriginKey={panToOriginKey}
          selectedCitiesKey={`${selectedCityIds.join(',')}-${allStores.length}`}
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
        origin={origin}
        rentalDays={rentalDays}
        pickupTime={data?.meta.pickupTime || `${pickupDate} 10:00`}
        returnTime={data?.meta.returnTime || `${returnDate} 10:00`}
        zucheLoggedIn={Boolean(data?.meta.platforms.zuche.loggedIn)}
        onOpenZucheLogin={() => setAccountModal({ open: true, tab: 'zuche' })}
        onClose={() => setSelectedModelKey(null)}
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

      {/* Apple Liquid Glass Floating Toast */}
      {toast && (
        <div className="liquid-glass-popover fixed bottom-6 left-1/2 z-[1300] -translate-x-1/2 rounded-full px-5 py-2.5 text-[13px] font-medium text-[#1D1D1F]">
          {toast}
        </div>
      )}
    </div>
  );
}
