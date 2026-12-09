// Unified data layer supporting both:
// 1. Live Local Node API (`http://localhost:5178/` -> Express `/api/*`)
// 2. Static GitHub Pages Snapshot (`VITE_STATIC_MODE=true` -> `./static-data/*.json`)
import type {
  AnchorPoint,
  CarSpecsResponse,
  CitySummary,
  DealCard,
  GeoPlace,
  Offer,
  PlatformId,
  RadarResponse,
  VehicleModel,
} from '../types';
import { estimateRoundTripTaxi, haversineKm, wgs84ToGcj02 } from './coords';

export const IS_STATIC_MODE = import.meta.env.VITE_STATIC_MODE === 'true';

export function assetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const clean = relativePath.replace(/^\/+/, '');
  return `${base.endsWith('/') ? base : `${base}/`}${clean}`;
}

// In-memory caches for instant 0ms interaction in Static GitHub Pages mode
let staticRadarCache: RadarResponse | null = null;
let staticSpecsCache: Record<string, CarSpecsResponse> | null = null;
const staticModelOffersCache = new Map<string, Offer[]>();
const staticCityStoresCache = new Map<string, Record<string, Offer[]>>();

async function loadStaticRadarRaw(): Promise<RadarResponse> {
  if (staticRadarCache) return staticRadarCache;
  const res = await fetch(assetUrl('static-data/radar.json'));
  if (!res.ok) throw new Error('无法加载静态全国快照');
  const json: RadarResponse = await res.json();
  staticRadarCache = json;
  return json;
}

async function loadStaticSpecsDb(): Promise<Record<string, CarSpecsResponse>> {
  if (staticSpecsCache) return staticSpecsCache;
  try {
    const res = await fetch(assetUrl('static-data/specs.json'));
    if (!res.ok) return {};
    const json = await res.json();
    staticSpecsCache = json?.models || json || {};
    return staticSpecsCache!;
  } catch {
    return {};
  }
}

function buildStaticDeals(models: VehicleModel[], multiCity: boolean): DealCard[] {
  const deals: DealCard[] = [];
  const cheapestOverall = models[0];
  if (cheapestOverall) {
    deals.push({
      id: 'deal-cheapest',
      badge: multiCity ? '跨城地板价' : '全城地板价',
      accent: 'emerald',
      modelKey: cheapestOverall.key,
      title: cheapestOverall.displayName,
      subtitle: `${cheapestOverall.cheapestStore.cityName ? `${cheapestOverall.cheapestStore.cityName} · ` : ''}${cheapestOverall.cheapestStore.storeName}`,
      guidePrice: cheapestOverall.guidePrice || null,
      specHighlight: cheapestOverall.specHighlight || null,
      dailyPrice: cheapestOverall.minDailyPrice,
      imageUrl: cheapestOverall.imageUrl,
      platform: cheapestOverall.cheapestStore.platform,
    });
  }
  const cheapestLuxury = models.find((m) => m.isLuxury);
  if (cheapestLuxury) {
    deals.push({
      id: 'deal-luxury',
      badge: '低价开豪车',
      accent: 'amber',
      modelKey: cheapestLuxury.key,
      title: cheapestLuxury.displayName,
      subtitle: `${cheapestLuxury.cheapestStore.cityName} · ${cheapestLuxury.cheapestStore.storeName}`,
      guidePrice: cheapestLuxury.guidePrice || null,
      specHighlight: cheapestLuxury.specHighlight || null,
      dailyPrice: cheapestLuxury.minDailyPrice,
      imageUrl: cheapestLuxury.imageUrl,
      platform: cheapestLuxury.cheapestStore.platform,
    });
  }
  const cheapestOffroad = models.find((m) => m.isOffroad) || models.find((m) => m.isSports);
  if (cheapestOffroad) {
    deals.push({
      id: 'deal-offroad',
      badge: cheapestOffroad.isOffroad ? '硬派越野低价' : '跑车/个性低价',
      accent: 'blue',
      modelKey: cheapestOffroad.key,
      title: cheapestOffroad.displayName,
      subtitle: `${cheapestOffroad.cheapestStore.cityName} · ${cheapestOffroad.cheapestStore.storeName}`,
      guidePrice: cheapestOffroad.guidePrice || null,
      specHighlight: cheapestOffroad.specHighlight || null,
      dailyPrice: cheapestOffroad.minDailyPrice,
      imageUrl: cheapestOffroad.imageUrl,
      platform: cheapestOffroad.cheapestStore.platform,
    });
  }
  const biggestSpread = [...models]
    .filter((m) => m.storeCount >= 2 && m.priceSpread > 0)
    .sort((a, b) => b.priceSpread - a.priceSpread)[0];
  if (biggestSpread) {
    deals.push({
      id: 'deal-spread',
      badge: `${multiCity ? '跨店立省' : '同城立省'} ¥${biggestSpread.priceSpread}/天`,
      accent: 'rose',
      modelKey: biggestSpread.key,
      title: biggestSpread.displayName,
      subtitle: `低至 ¥${biggestSpread.minDailyPrice} vs 最高 ¥${biggestSpread.maxDailyPrice}`,
      guidePrice: biggestSpread.guidePrice || null,
      specHighlight: biggestSpread.specHighlight || null,
      dailyPrice: biggestSpread.minDailyPrice,
      imageUrl: biggestSpread.imageUrl,
      platform: biggestSpread.cheapestStore.platform,
    });
  }
  return deals;
}

export async function fetchRadarData({
  citiesParam,
  selectedCityIds,
  originLat,
  originLon,
}: {
  citiesParam: string;
  selectedCityIds: string[];
  originLat: number;
  originLon: number;
}): Promise<RadarResponse | null> {
  if (!IS_STATIC_MODE) {
    const qs = new URLSearchParams({
      cities: citiesParam,
      originLat: originLat.toFixed(5),
      originLon: originLon.toFixed(5),
    });
    const res = await fetch(`/api/radar?${qs.toString()}`);
    if (!res.ok) return null;
    return res.json();
  }

  const raw = await loadStaticRadarRaw();
  const isAll =
    citiesParam === 'all' ||
    selectedCityIds.includes('__all__') ||
    selectedCityIds.length >= raw.cities.length;

  const preset = raw.presets?.find((p) => p.id === citiesParam);
  const activeIdSet = isAll
    ? null
    : new Set(preset ? preset.cityIds : selectedCityIds);

  const cityNameById = new Map(raw.cities.map((c) => [c.id, c.name]));
  const activeNameSet = activeIdSet
    ? new Set(Array.from(activeIdSet).map((id) => cityNameById.get(id)).filter(Boolean) as string[])
    : null;

  const days = raw.meta.rentalDays || 2;

  const filteredModels = (
    activeIdSet
      ? raw.models.filter((m) => {
          if (m.cityIds && m.cityIds.length > 0) {
            return m.cityIds.some((cid) => activeIdSet.has(cid));
          }
          return activeNameSet ? m.cities.some((cn) => activeNameSet.has(cn)) : true;
        })
      : raw.models
  ).map((m) => {
    const dist = haversineKm(originLat, originLon, m.cheapestStore.lat, m.cheapestStore.lon);
    const total = Math.round(m.minDailyPrice * days) + estimateRoundTripTaxi(dist);
    return {
      ...m,
      nearestKm: Number(dist.toFixed(2)),
      bestTotalCost: total,
      bestTotalStoreName: `${m.cheapestStore.cityName} · ${m.cheapestStore.storeName}`,
    };
  });

  const filteredStores = activeIdSet
    ? raw.stores.filter((s) => activeIdSet.has(s.cityId))
    : raw.stores;

  const selectedIdsResolved = isAll
    ? raw.cities.map((c) => c.id)
    : Array.from(activeIdSet || []);

  return {
    ...raw,
    meta: {
      ...raw.meta,
      selectedCityIds: selectedIdsResolved,
      counts: {
        ...raw.meta.counts,
        uniqueModels: filteredModels.length,
        pricedStores: filteredStores.filter((s) => s.pricedModelCount > 0).length,
      },
    },
    deals: buildStaticDeals(filteredModels, selectedIdsResolved.length > 1),
    models: filteredModels,
    stores: filteredStores,
  };
}

export async function fetchModelOffers(
  model: VehicleModel,
  citiesParam: string,
  selectedCityIds: string[]
): Promise<Offer[]> {
  if (!IS_STATIC_MODE) {
    const res = await fetch(
      `/api/model?key=${encodeURIComponent(model.key)}&cities=${encodeURIComponent(citiesParam)}`
    );
    if (!res.ok) return [];
    const json = await res.json();
    return json?.model?.offers || [];
  }

  let offers: Offer[] | undefined = staticModelOffersCache.get(model.key);
  if (!offers) {
    const file = model.staticFile || `${encodeURIComponent(model.key)}.json`;
    const res = await fetch(assetUrl(`static-data/models/${file}`));
    if (!res.ok) return [];
    const json = await res.json();
    const resolved: Offer[] = Array.isArray(json?.offers)
      ? json.offers
      : Array.isArray(json)
        ? json
        : [];
    offers = resolved;
    staticModelOffersCache.set(model.key, resolved);
  }

  const raw = await loadStaticRadarRaw();
  const isAll =
    citiesParam === 'all' ||
    selectedCityIds.includes('__all__') ||
    selectedCityIds.length >= raw.cities.length;
  if (isAll) return offers;

  const preset = raw.presets?.find((p) => p.id === citiesParam);
  const idSet = new Set(preset ? preset.cityIds : selectedCityIds);
  const scoped = offers.filter((o) => idSet.has(o.cityId));
  return scoped.length > 0 ? scoped : offers;
}

export async function fetchStoreOffers(
  platform: PlatformId,
  storeId: string,
  cityId: string
): Promise<Offer[]> {
  if (!IS_STATIC_MODE) {
    const res = await fetch(
      `/api/store?platform=${encodeURIComponent(platform)}&storeId=${encodeURIComponent(storeId)}&cityId=${encodeURIComponent(cityId)}`
    );
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.offers) ? json.offers : [];
  }

  let cityMap = staticCityStoresCache.get(cityId);
  if (!cityMap) {
    const res = await fetch(assetUrl(`static-data/city-stores/${encodeURIComponent(cityId)}.json`));
    if (!res.ok) return [];
    cityMap = await res.json();
    staticCityStoresCache.set(cityId, cityMap || {});
  }
  return cityMap?.[`${platform}:${storeId}`] || [];
}

function formatStaticSpec(key: string, displayName: string, rec: CarSpecsResponse | undefined): CarSpecsResponse {
  const searchUrl = `https://www.dongchedi.com/search?keyword=${encodeURIComponent(displayName)}`;
  if (!rec) {
    return {
      key,
      displayName,
      seriesId: null,
      dongchediUrl: searchUrl,
      dongchedi3DUrl: searchUrl,
      dongchediSearchUrl: searchUrl,
      specs: null,
      trims: [],
      sections: [],
    };
  }
  const summary = (rec as unknown as { summary?: CarSpecsResponse['specs'] }).summary || rec.specs || null;
  return {
    ...rec,
    key,
    displayName: displayName || rec.seriesName || key,
    specs: summary,
    dongchediUrl: rec.dongchediUrl || searchUrl,
    dongchedi3DUrl: rec.dongchedi3DUrl || rec.dongchediUrl || searchUrl,
    dongchediSearchUrl: searchUrl,
  };
}

export async function fetchCarSpecs(key: string, displayName: string): Promise<CarSpecsResponse | null> {
  if (!IS_STATIC_MODE) {
    const res = await fetch(
      `/api/specs?key=${encodeURIComponent(key)}&name=${encodeURIComponent(displayName)}`
    );
    if (!res.ok) return null;
    return res.json();
  }

  const db = await loadStaticSpecsDb();
  const k = key.toLowerCase().trim();
  const rec = db[k] || db[displayName.toLowerCase().replace(/\s+/g, '')];
  return formatStaticSpec(k, displayName, rec);
}

export async function fetchBatchCarSpecs(keys: string[]): Promise<Record<string, CarSpecsResponse>> {
  if (!keys.length) return {};
  if (!IS_STATIC_MODE) {
    const res = await fetch(`/api/specs/batch?keys=${encodeURIComponent(keys.join(','))}`);
    if (!res.ok) return {};
    const json = await res.json();
    return json?.specs || {};
  }

  const db = await loadStaticSpecsDb();
  const out: Record<string, CarSpecsResponse> = {};
  for (const rawKey of keys) {
    const k = rawKey.toLowerCase().trim();
    out[k] = formatStaticSpec(k, db[k]?.seriesName || rawKey, db[k]);
  }
  return out;
}

export async function fetchGeoIp(): Promise<{
  ok: boolean;
  lat?: number;
  lon?: number;
  label?: string;
}> {
  if (!IS_STATIC_MODE) {
    const res = await fetch('/api/geo/ip');
    return res.json();
  }

  try {
    const res = await fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout(4500) });
    if (!res.ok) return { ok: false };
    const j = await res.json();
    if (Number.isFinite(j.latitude) && Number.isFinite(j.longitude)) {
      const [lat, lon] = wgs84ToGcj02(j.latitude, j.longitude);
      return {
        ok: true,
        lat,
        lon,
        label: [j.region, j.city].filter(Boolean).join(' · ') || '我的当前城区',
      };
    }
  } catch {}
  return { ok: false };
}

export async function fetchGeoSearch(
  q: string,
  cities: CitySummary[] = [],
  anchors: AnchorPoint[] = []
): Promise<GeoPlace[]> {
  const query = q.trim();
  if (!query) return [];

  if (!IS_STATIC_MODE) {
    const res = await fetch(`/api/geo/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) return [];
    const json = await res.json();
    return json.items || json.places || [];
  }

  // Static mode: instant local match across 471 cities & hubs + live Nominatim fallback
  const lower = query.toLowerCase();
  const localHits: GeoPlace[] = [];

  for (const a of anchors) {
    if (a.name.toLowerCase().includes(lower)) {
      localHits.push({ id: a.id, name: a.name, subtitle: '热门交通枢纽 / 商圈', lat: a.lat, lon: a.lon });
    }
  }
  for (const c of cities) {
    if (
      c.name.toLowerCase().includes(lower) ||
      (c.enName && c.enName.toLowerCase().includes(lower)) ||
      c.province.toLowerCase().includes(lower)
    ) {
      localHits.push({
        id: `city-${c.id}`,
        name: `${c.name}市中心`,
        subtitle: `${c.province} · ${c.storeCount} 家网点`,
        lat: c.center.lat,
        lon: c.center.lon,
      });
      if (localHits.length >= 6) break;
    }
  }

  if (localHits.length >= 3) return localHits.slice(0, 6);

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=zh-CN&q=${encodeURIComponent(query)}`,
      { signal: AbortSignal.timeout(4500) }
    );
    if (res.ok) {
      const arr = await res.json();
      for (const item of Array.isArray(arr) ? arr : []) {
        const wLat = Number(item.lat);
        const wLon = Number(item.lon);
        if (!Number.isFinite(wLat) || !Number.isFinite(wLon)) continue;
        const [lat, lon] = wgs84ToGcj02(wLat, wLon);
        localHits.push({
          id: `osm-${item.place_id}`,
          name: String(item.display_name || '').split(',')[0] || query,
          subtitle: String(item.display_name || '').slice(0, 48),
          lat,
          lon,
        });
      }
    }
  } catch {}

  return localHits.slice(0, 6);
}
