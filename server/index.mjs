import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CITIES,
  CITIES_BY_ID,
  CORE_WARMUP_CITY_IDS,
  findNearestCity,
  MACRO_REGIONS,
  PROVINCE_ORDER,
  QUICK_ANCHORS,
  REGION_PRESETS,
} from './regions.mjs';
import {
  buildNationwideRadarView,
  buildSingleModelDetail,
  normalizeCitySnapshot,
  rentalDaysBetween,
} from './normalize.mjs';
import { createNationwideScheduler } from './scheduler.mjs';
import { appendHistory, loadAllCitySnapshots, loadHistory, saveCitySnapshot } from './store.mjs';
import { confirmZucheOfferQuote, queryZuchePoint, scanZucheCity } from './zuche.mjs';
import {
  checkZucheSession,
  closeZucheBrowser,
  openZucheLoginWindow,
  readZucheCookieHeader,
  verifyZucheLogin,
} from './zuche-auth.mjs';
import { checkEhiSession, closeEhiBrowser, openEhiLoginWindow, probeEhiNearby, scanEhiCity } from './ehi.mjs';
import { locateByIp, searchPlaces } from './geo.mjs';
import { resolveBatchCarSpecs, resolveCarSpecs } from './specs.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3890);

function defaultRentalWindow() {
  const now = new Date();
  const p = new Date(now.getTime() + 2 * 86400000);
  const r = new Date(p.getTime() + 2 * 86400000);
  const fmt = (d) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 10:00`;
  };
  return { pickupTime: fmt(p), returnTime: fmt(r) };
}

const citySnapshots = loadAllCitySnapshots();
let historyCache = loadHistory();

// Per-city pre-normalized memory cache for sub-25ms nationwide aggregation across 471 cities
const normalizedCache = new Map();
function getNormalizedCity(cityId) {
  const snap = citySnapshots.get(cityId);
  if (!snap) return null;
  const cached = normalizedCache.get(cityId);
  if (cached && cached.updatedAt === snap.updatedAt && cached.rawOfferLen === (snap.offers?.length || 0)) {
    return cached.bundle;
  }
  const bundle = normalizeCitySnapshot(snap, historyCache);
  normalizedCache.set(cityId, {
    updatedAt: snap.updatedAt,
    rawOfferLen: snap.offers?.length || 0,
    bundle,
  });
  return bundle;
}

// Lightweight 15s session status cache so frequent /api/radar polls never block on Chrome CDP checks
let sessionCache = { ts: 0, ehi: null, zuche: null };
async function getCachedSessions(force = false) {
  if (!force && sessionCache.ehi && sessionCache.zuche && Date.now() - sessionCache.ts < 15000) {
    return { ehiSession: sessionCache.ehi, zucheSession: sessionCache.zuche };
  }
  const [ehiSession, zucheSession] = await Promise.all([checkEhiSession(), checkZucheSession()]);
  sessionCache = { ts: Date.now(), ehi: ehiSession, zuche: zucheSession };
  return { ehiSession, zucheSession };
}

// Reusable cached Shenzhou cookie header for background scheduler
let cachedZucheCookie = { ts: 0, value: null };
async function getZucheCookieCached() {
  if (Date.now() - cachedZucheCookie.ts < 60000) return cachedZucheCookie.value;
  let val = null;
  try {
    val = await readZucheCookieHeader();
  } catch {}
  cachedZucheCookie = { ts: Date.now(), value: val };
  return val;
}

const bjInit = citySnapshots.get('beijing');
let activeWindow = {
  pickupTime: bjInit?.pickupTime || defaultRentalWindow().pickupTime,
  returnTime: bjInit?.returnTime || defaultRentalWindow().returnTime,
};

let scanProgress = {
  running: false,
  phase: 'idle',
  completed: 0,
  total: 0,
  message: '',
  startedAt: null,
};

function getOrInitCity(cityId) {
  const meta = CITIES_BY_ID.get(cityId);
  if (!meta) return null;
  let snap = citySnapshots.get(cityId);
  if (!snap) {
    snap = {
      cityId: meta.id,
      cityName: meta.name,
      province: meta.province,
      pickupTime: activeWindow.pickupTime,
      returnTime: activeWindow.returnTime,
      updatedAt: null,
      stores: [],
      offers: [],
      platforms: {
        zuche: { status: 'idle', message: '尚未扫描', updatedAt: null, storeCount: 0, pricedStoreCount: 0, offerCount: 0 },
        ehi: { status: 'idle', message: '尚未同步', updatedAt: null, storeCount: 0, pricedStoreCount: 0, offerCount: 0 },
      },
    };
    citySnapshots.set(cityId, snap);
  }
  return snap;
}

function updateCityPlatform(cityId, platform, newStores, newOffers, metaUpdate) {
  const snap = getOrInitCity(cityId);
  if (!snap) return;
  const nowIso = new Date().toISOString();
  const otherStores = (snap.stores || []).filter((s) => s.platform !== platform);
  const otherOffers = (snap.offers || []).filter((o) => o.platform !== platform);

  const updated = {
    ...snap,
    pickupTime: activeWindow.pickupTime,
    returnTime: activeWindow.returnTime,
    updatedAt: nowIso,
    stores: [...otherStores, ...newStores],
    offers: [...otherOffers, ...newOffers],
    platforms: {
      ...snap.platforms,
      [platform]: {
        ...(snap.platforms?.[platform] || {}),
        ...metaUpdate,
        updatedAt: nowIso,
        storeCount: newStores.length,
        offerCount: newOffers.length,
      },
    },
  };
  citySnapshots.set(cityId, updated);
  normalizedCache.delete(cityId);
  saveCitySnapshot(cityId, updated);
  if (newOffers.length > 0) {
    historyCache = appendHistory(newOffers, nowIso);
  }
}

async function syncSingleCityZucheSilent(cityId) {
  const city = CITIES_BY_ID.get(cityId);
  if (!city) return;
  const cookieHeader = await getZucheCookieCached();
  const zRes = await scanZucheCity(city, activeWindow.pickupTime, activeWindow.returnTime, {
    cookieHeader,
  });
  updateCityPlatform(city.id, 'zuche', zRes.stores, zRes.offers, {
    status: 'ready',
    pricedStoreCount: zRes.pricedStoreCount,
    memberPriced: Boolean(cookieHeader),
    message: `${city.name}已同步 ${zRes.stores.length} 网点，${zRes.pricedStoreCount} 店实时报价`,
  });
}

const scheduler = createNationwideScheduler({
  citiesById: CITIES_BY_ID,
  coreCityIds: CORE_WARMUP_CITY_IDS,
  getCitySnapshot: (cid) => citySnapshots.get(cid),
  syncSingleCityZuche: syncSingleCityZucheSilent,
});

async function runMultiCityScan({ cityIds = ['beijing'], pickupTime, returnTime, platforms = ['zuche'] }) {
  if (scanProgress.running) return { alreadyRunning: true };

  if (pickupTime) activeWindow.pickupTime = pickupTime;
  if (returnTime) activeWindow.returnTime = returnTime;

  const validCities = cityIds.map((id) => CITIES_BY_ID.get(id)).filter(Boolean);
  if (!validCities.length) return { ok: false, error: '未选择有效城市' };

  const totalSteps = validCities.length * platforms.length;
  let completedSteps = 0;

  scanProgress = {
    running: true,
    phase: 'scanning',
    completed: 0,
    total: Math.max(1, totalSteps),
    message: `正在扫描 ${validCities.map((c) => c.name).join('、')} 实时车源...`,
    startedAt: new Date().toISOString(),
  };

  try {
    let zucheCookie = null;
    if (platforms.includes('zuche')) {
      try {
        zucheCookie = await readZucheCookieHeader();
      } catch {}
    }

    for (const city of validCities) {
      if (platforms.includes('zuche')) {
        scanProgress.message = `神州 · 正在扫描 ${city.name}...`;
        try {
          const zRes = await scanZucheCity(city, activeWindow.pickupTime, activeWindow.returnTime, {
            cookieHeader: zucheCookie,
            onProgress: (p) => {
              scanProgress.message = `神州 · ${p.hubName}（${p.done}/${p.total} · ${p.offerCount} 条报价）`;
            },
          });
          updateCityPlatform(city.id, 'zuche', zRes.stores, zRes.offers, {
            status: 'ready',
            pricedStoreCount: zRes.pricedStoreCount,
            memberPriced: Boolean(zucheCookie),
            message: `${city.name}已同步 ${zRes.stores.length} 网点，${zRes.pricedStoreCount} 店实时报价`,
          });
        } catch (err) {
          console.error(`[zuche scan ${city.id}]`, err.message);
        }
        completedSteps += 1;
        scanProgress.completed = completedSteps;
      }

      if (platforms.includes('ehi')) {
        scanProgress.message = `一嗨 · 正在同步 ${city.name}...`;
        try {
          const eRes = await scanEhiCity(city, activeWindow.pickupTime, activeWindow.returnTime, (p) => {
            scanProgress.message = `一嗨 · ${p.hubName}（${p.done}/${p.total} · ${p.offerCount} 条报价）`;
          });
          if (eRes.needsLogin) {
            const snap = getOrInitCity(city.id);
            snap.platforms.ehi = {
              ...(snap.platforms.ehi || {}),
              status: 'needs-login',
              message: eRes.message,
            };
            saveCitySnapshot(city.id, snap);
            // Stop remaining eHi cities if session expired
            completedSteps += 1;
            scanProgress.completed = completedSteps;
            break;
          } else {
            updateCityPlatform(city.id, 'ehi', eRes.stores, eRes.offers, {
              status: eRes.offers.length > 0 ? 'ready' : 'partial',
              pricedStoreCount: eRes.pricedStoreCount || 0,
              message: eRes.message,
            });
          }
        } catch (err) {
          console.error(`[ehi scan ${city.id}]`, err.message);
        }
        completedSteps += 1;
        scanProgress.completed = completedSteps;
      }
    }
  } finally {
    scanProgress = {
      ...scanProgress,
      running: false,
      phase: 'done',
      completed: scanProgress.total,
      message: '扫描完成',
    };
  }
  return { ok: true };
}

function buildCitySummaryCatalog() {
  return CITIES.map((c) => {
    const snap = citySnapshots.get(c.id);
    const stores = snap?.stores || [];
    const offers = snap?.offers || [];
    const pricedStores = new Set(offers.map((o) => `${o.platform}:${o.storeId}`)).size;
    return {
      id: c.id,
      name: c.name,
      enName: c.enName || '',
      province: c.province,
      country: c.country,
      tier: c.tier || 3,
      hot: Boolean(c.hot),
      center: c.center,
      hubCount: c.hubs.length,
      synced: offers.length > 0,
      updatedAt: snap?.updatedAt || null,
      storeCount: stores.length,
      pricedStoreCount: pricedStores,
      offerCount: offers.length,
    };
  });
}

function parseSelectedCitiesParam(citiesParam) {
  const raw = String(citiesParam || '').trim();
  if (raw === 'all') return CITIES.map((c) => c.id);
  if (raw === 'hot') return CITIES.filter((c) => c.tier === 1).map((c) => c.id);
  const preset = REGION_PRESETS.find((p) => p.id === raw);
  if (preset) return preset.cityIds;
  const ids = raw
    ? raw.split(',').map((s) => s.trim()).filter((id) => CITIES_BY_ID.has(id))
    : ['beijing'];
  return ids.length ? ids : ['beijing'];
}

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/regions', (_req, res) => {
  res.json({
    macroRegions: MACRO_REGIONS,
    provinces: PROVINCE_ORDER,
    presets: REGION_PRESETS,
    cities: buildCitySummaryCatalog(),
    anchors: QUICK_ANCHORS,
  });
});

app.get('/api/radar', async (req, res) => {
  const selectedIds = parseSelectedCitiesParam(req.query.cities);
  const originLat = Number(req.query.originLat) || 39.984;
  const originLon = Number(req.query.originLon) || 116.316;

  // Invisible Priority-0 auto-sync: silently warm any unsynced selected cities in the background
  // so users never have to click a manual "拉取 N 城" button or wait behind a blocking spinner!
  scheduler.ensureSelectedCities(selectedIds);

  const cityBundles = [];
  let latestUpdated = null;
  let zuchePricedCount = 0;
  let ehiPricedCount = 0;
  let zucheStoreCount = 0;
  let ehiStoreCount = 0;
  let zucheOfferCount = 0;
  let ehiOfferCount = 0;
  let syncedSelectedCities = 0;

  for (const cid of selectedIds) {
    const bundle = getNormalizedCity(cid);
    if (!bundle) continue;
    cityBundles.push(bundle);
    if (bundle.offers.length > 0) syncedSelectedCities += 1;
    if (bundle.updatedAt && (!latestUpdated || bundle.updatedAt > latestUpdated)) {
      latestUpdated = bundle.updatedAt;
    }
    for (const s of bundle.stores) {
      if (s.platform === 'zuche') {
        zucheStoreCount += 1;
        if (s.pricedModelCount > 0) zuchePricedCount += 1;
      } else {
        ehiStoreCount += 1;
        if (s.pricedModelCount > 0) ehiPricedCount += 1;
      }
    }
    for (const o of bundle.offers) {
      if (o.platform === 'zuche') zucheOfferCount += 1;
      else ehiOfferCount += 1;
    }
  }

  const agg = buildNationwideRadarView(cityBundles, {
    pickupTime: activeWindow.pickupTime,
    returnTime: activeWindow.returnTime,
    originLat,
    originLon,
    maxMapStores: selectedIds.length > 20 ? 480 : 1200,
    includeOffers: false,
  });

  const { ehiSession, zucheSession } = await getCachedSessions();
  const schedStatus = scheduler.getStatus(selectedIds);
  const zucheAnyReady = zucheOfferCount > 0;
  const ehiAnyReady = ehiOfferCount > 0;

  res.json({
    meta: {
      selectedCityIds: selectedIds,
      syncedCityCount: syncedSelectedCities,
      totalRegisteredCities: CITIES.length,
      pickupTime: activeWindow.pickupTime,
      returnTime: activeWindow.returnTime,
      rentalDays: agg.rentalDays,
      updatedAt: latestUpdated,
      backgroundSync: schedStatus,
      platforms: {
        zuche: {
          status: zucheAnyReady ? 'ready' : 'idle',
          message: zucheSession.loggedIn
            ? `会员 · ${zuchePricedCount}/${zucheStoreCount}店`
            : `访客 · ${zuchePricedCount}/${zucheStoreCount}店`,
          updatedAt: latestUpdated,
          storeCount: zucheStoreCount,
          pricedStoreCount: zuchePricedCount,
          offerCount: zucheOfferCount,
          loggedIn: zucheSession.loggedIn,
        },
        ehi: {
          status: ehiAnyReady ? 'ready' : ehiSession.profileExists ? 'partial' : 'needs-login',
          message: ehiAnyReady
            ? `会员 · ${ehiPricedCount}/${ehiStoreCount}店`
            : '访客 · 需登录本地 Chrome 同步',
          updatedAt: latestUpdated,
          storeCount: ehiStoreCount,
          pricedStoreCount: ehiPricedCount,
          offerCount: ehiOfferCount,
          loggedIn: ehiAnyReady || ehiSession.profileExists,
        },
      },
      ehiSession,
      zucheSession,
      scanProgress,
      counts: {
        totalStores: agg.totalStoresCount,
        pricedStores: agg.totalPricedStoresCount,
        uniqueModels: agg.models.length,
        totalOffers: agg.totalOffers,
      },
    },
    macroRegions: MACRO_REGIONS,
    provinces: PROVINCE_ORDER,
    presets: REGION_PRESETS,
    cities: buildCitySummaryCatalog(),
    anchors: QUICK_ANCHORS,
    deals: agg.deals,
    models: agg.models,
    stores: agg.stores,
  });
});

// On-demand single-model full cross-city offers endpoint (< 15ms even across all 471 cities!)
app.get('/api/model', (req, res) => {
  const key = String(req.query.key || '').trim();
  if (!key) return res.status(400).json({ error: '缺少车型 key' });
  const selectedIds = parseSelectedCitiesParam(req.query.cities);
  const bundles = [];
  for (const cid of selectedIds) {
    const b = getNormalizedCity(cid);
    if (b && b.offers.length) bundles.push(b);
  }
  const model = buildSingleModelDetail(key, bundles, activeWindow.pickupTime, activeWindow.returnTime);
  if (!model) return res.status(404).json({ error: '未找到该车型报价' });
  res.json({ model, rentalDays: rentalDaysBetween(activeWindow.pickupTime, activeWindow.returnTime) });
});

// On-demand single-store full offers endpoint for Map Explore sidebar
app.get('/api/store', (req, res) => {
  const platform = String(req.query.platform || '').trim();
  const storeId = String(req.query.storeId || '').trim();
  const cityId = String(req.query.cityId || '').trim();
  if (!platform || !storeId) return res.status(400).json({ error: '缺少门店参数' });

  const searchIds = cityId && CITIES_BY_ID.has(cityId) ? [cityId] : Array.from(citySnapshots.keys());
  const days = rentalDaysBetween(activeWindow.pickupTime, activeWindow.returnTime);
  for (const cid of searchIds) {
    const b = getNormalizedCity(cid);
    if (!b) continue;
    const store = b.stores.find((s) => s.platform === platform && String(s.storeId) === storeId);
    if (!store) continue;
    const offers = b.offers
      .filter((o) => o.platform === platform && String(o.storeId) === storeId)
      .map((o) => ({
        ...o,
        totalRentPrice: Math.round(o.dailyPrice * days),
        rentalDays: days,
      }))
      .sort((a, c) => a.dailyPrice - c.dailyPrice);
    return res.json({ store, offers, rentalDays: days });
  }
  res.status(404).json({ error: '未找到该网点' });
});

app.get('/api/scan/status', (_req, res) => {
  res.json(scanProgress);
});

app.post('/api/scan', (req, res) => {
  const { cityIds, pickupTime, returnTime, platforms } = req.body || {};
  const targetCities = Array.isArray(cityIds) && cityIds.length ? cityIds : ['beijing'];
  const targetPlatforms = Array.isArray(platforms) && platforms.length ? platforms : ['zuche'];

  // Update active rental window immediately if changed
  const windowChanged =
    (pickupTime && pickupTime !== activeWindow.pickupTime) ||
    (returnTime && returnTime !== activeWindow.returnTime);
  if (pickupTime) activeWindow.pickupTime = pickupTime;
  if (returnTime) activeWindow.returnTime = returnTime;

  // For pure Zuche nationwide scans, delegate smoothly to the non-blocking priority scheduler
  // so the user never sees a stalled blocking progress bar even when refreshing 20+ or 471 cities!
  if (targetPlatforms.length === 1 && targetPlatforms[0] === 'zuche') {
    const queued = scheduler.ensureSelectedCities(targetCities, { force: true });
    return res.json({
      started: true,
      silent: true,
      queued,
      windowChanged,
      progress: scanProgress,
    });
  }

  if (scanProgress.running) {
    return res.json({ started: false, alreadyRunning: true, progress: scanProgress });
  }
  runMultiCityScan({
    cityIds: targetCities.slice(0, 12), // Keep serial eHi Chrome probes bounded cleanly
    pickupTime,
    returnTime,
    platforms: targetPlatforms,
  });
  res.json({ started: true, progress: scanProgress });
});

app.post('/api/probe', async (req, res) => {
  const { lat, lon, cityId, pickupTime, returnTime } = req.body || {};
  const pLat = Number(lat);
  const pLon = Number(lon);
  if (!Number.isFinite(pLat) || !Number.isFinite(pLon)) {
    return res.status(400).json({ error: '无效的经纬度坐标' });
  }
  const city = (cityId && CITIES_BY_ID.get(cityId)) || findNearestCity(pLat, pLon);
  const t1 = pickupTime || activeWindow.pickupTime;
  const t2 = returnTime || activeWindow.returnTime;

  try {
    const snap = getOrInitCity(city.id);
    const dirMap = new Map(
      (snap.stores || []).filter((s) => s.platform === 'zuche').map((s) => [s.storeId, s])
    );
    const ehiStores = (snap.stores || []).filter((s) => s.platform === 'ehi');
    let zucheCookie = null;
    try { zucheCookie = await readZucheCookieHeader(); } catch {}

    const [zRes, eRes] = await Promise.all([
      queryZuchePoint(city, pLat, pLon, t1, t2, dirMap, { cookieHeader: zucheCookie }),
      ehiStores.length > 0
        ? probeEhiNearby(city, pLat, pLon, ehiStores, t1, t2, 2).catch(() => ({ stores: [], offers: [] }))
        : Promise.resolve({ stores: [], offers: [] }),
    ]);

    const mergedStores = new Map((snap.stores || []).map((s) => [`${s.platform}:${s.storeId}`, s]));
    for (const s of [...zRes.stores, ...eRes.stores]) {
      const k = `${s.platform}:${s.storeId}`;
      mergedStores.set(k, { ...(mergedStores.get(k) || {}), ...s });
    }
    const mergedOffers = new Map((snap.offers || []).map((o) => [o.id, o]));
    for (const o of [...zRes.offers, ...eRes.offers]) {
      mergedOffers.set(o.id, o);
    }

    const nowIso = new Date().toISOString();
    const updated = {
      ...snap,
      updatedAt: nowIso,
      stores: Array.from(mergedStores.values()),
      offers: Array.from(mergedOffers.values()),
    };
    citySnapshots.set(city.id, updated);
    normalizedCache.delete(city.id);
    saveCitySnapshot(city.id, updated);
    historyCache = appendHistory([...zRes.offers, ...eRes.offers], nowIso);

    res.json({
      ok: true,
      cityName: city.name,
      probedStores: zRes.stores.length + eRes.stores.length,
      probedOffers: zRes.offers.length + eRes.offers.length,
    });
  } catch (err) {
    res.status(500).json({ error: `实时探测失败：${err.message}` });
  }
});

// 3-tier Geolocation & Place Search
app.get('/api/geo/ip', async (_req, res) => {
  const result = await locateByIp();
  res.json(result);
});

app.get('/api/geo/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const items = await searchPlaces(q);
  res.json({ items });
});

// Dongchedi Car Specs & 3D 360° URL (instant offline lookup from server/specs-db.json)
app.get('/api/specs', async (req, res) => {
  const key = String(req.query.key || '').trim();
  const name = String(req.query.name || req.query.model || key).trim();
  if (!name) return res.status(400).json({ error: '缺少车型名称' });
  const info = await resolveCarSpecs(key || name, name);
  res.json(info);
});

app.get('/api/specs/batch', (req, res) => {
  const raw = String(req.query.keys || '').trim();
  const keys = raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [];
  if (!keys.length) return res.json({ specs: {} });
  res.json({ specs: resolveBatchCarSpecs(keys) });
});

// Shenzhou local Chrome account routes
app.get('/api/zuche/status', async (_req, res) => {
  const session = await checkZucheSession();
  res.json({ session });
});

app.post('/api/zuche/connect', async (_req, res) => {
  try {
    const info = await openZucheLoginWindow();
    res.json(info);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/zuche/verify', async (req, res) => {
  try {
    const v = await verifyZucheLogin({ forceRefresh: true });
    if (v.loggedIn && req.body?.syncCities?.length) {
      runMultiCityScan({
        cityIds: req.body.syncCities,
        pickupTime: activeWindow.pickupTime,
        returnTime: activeWindow.returnTime,
        platforms: ['zuche'],
      });
    }
    res.json({ loggedIn: v.loggedIn, message: v.message });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/zuche/disconnect', async (req, res) => {
  await closeZucheBrowser({ clearProfile: Boolean(req.body?.clearProfile) });
  res.json({ ok: true });
});

app.post('/api/zuche/confirm-quote', async (req, res) => {
  const body = req.body || {};
  const offer = body.offer || (body.modelId && body.storeId ? body : null);
  if (!offer?.modelId || !offer?.storeId) {
    return res.status(400).json({ error: '缺少车型或网点参数' });
  }
  const cookieHeader = await readZucheCookieHeader();
  const result = await confirmZucheOfferQuote(
    offer,
    body.pickupTime || activeWindow.pickupTime,
    body.returnTime || activeWindow.returnTime,
    cookieHeader
  );
  res.json(result);
});

// eHi local Chrome account routes
app.get('/api/ehi/status', async (_req, res) => {
  const session = await checkEhiSession();
  res.json({ session });
});

app.post('/api/ehi/connect', async (_req, res) => {
  try {
    const info = await openEhiLoginWindow();
    res.json(info);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ehi/sync', (req, res) => {
  const { cityIds, pickupTime, returnTime } = req.body || {};
  if (scanProgress.running) {
    return res.json({ started: false, alreadyRunning: true, progress: scanProgress });
  }
  const targets = Array.isArray(cityIds) && cityIds.length ? cityIds : ['beijing'];
  runMultiCityScan({
    cityIds: targets,
    pickupTime: pickupTime || activeWindow.pickupTime,
    returnTime: returnTime || activeWindow.returnTime,
    platforms: ['ehi'],
  });
  res.json({ started: true });
});

app.post('/api/ehi/disconnect', async (req, res) => {
  const clearProfile = Boolean(req.body?.clearProfile);
  await closeEhiBrowser({ clearProfile });
  if (clearProfile) {
    for (const cid of citySnapshots.keys()) {
      updateCityPlatform(cid, 'ehi', [], [], {
        status: 'needs-login',
        pricedStoreCount: 0,
        message: '已清除本地一嗨会话',
      });
    }
  }
  res.json({ ok: true });
});

const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(`[TuMi API] listening on http://127.0.0.1:${PORT} (${CITIES.length} cities registered across ${PROVINCE_ORDER.length} provinces)`);
  // Gently pre-warm China's 63 core Tier-1 & Tier-2 cities in the background (completely silent & non-blocking!)
  setTimeout(() => scheduler.startCoreWarmup(), 1200);
});
