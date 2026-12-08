import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CITIES, CITIES_BY_ID, findNearestCity, PROVINCE_ORDER, QUICK_ANCHORS } from './regions.mjs';
import { buildAggregatedView } from './normalize.mjs';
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
import { resolveCarSpecs } from './specs.mjs';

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
  saveCitySnapshot(cityId, updated);
  if (newOffers.length > 0) {
    historyCache = appendHistory(newOffers, nowIso);
  }
}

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
    const zucheStores = stores.filter((s) => s.platform === 'zuche');
    const ehiStores = stores.filter((s) => s.platform === 'ehi');
    const pricedStores = new Set(offers.map((o) => `${o.platform}:${o.storeId}`)).size;
    return {
      id: c.id,
      name: c.name,
      province: c.province,
      country: c.country,
      center: c.center,
      hubCount: c.hubs.length,
      synced: offers.length > 0,
      updatedAt: snap?.updatedAt || null,
      storeCount: stores.length,
      pricedStoreCount: pricedStores,
      offerCount: offers.length,
      zucheStoreCount: zucheStores.length,
      ehiStoreCount: ehiStores.length,
    };
  });
}

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/regions', (_req, res) => {
  res.json({
    provinces: PROVINCE_ORDER,
    cities: buildCitySummaryCatalog(),
    anchors: QUICK_ANCHORS,
  });
});

app.get('/api/radar', async (req, res) => {
  const citiesParam = String(req.query.cities || '').trim();
  const requestedIds =
    citiesParam === 'all'
      ? CITIES.map((c) => c.id)
      : citiesParam
        ? citiesParam.split(',').map((s) => s.trim()).filter((id) => CITIES_BY_ID.has(id))
        : ['beijing'];
  const selectedIds = requestedIds.length ? requestedIds : ['beijing'];

  // Merge stores & offers across all selected cities
  const combinedStores = [];
  const combinedOffers = [];
  let latestUpdated = null;
  let zuchePricedSet = new Set();
  let ehiPricedSet = new Set();
  let zucheStoreCount = 0;
  let ehiStoreCount = 0;
  let ehiAnyReady = false;
  let zucheAnyReady = false;

  for (const cid of selectedIds) {
    const snap = citySnapshots.get(cid);
    if (!snap) continue;
    if (snap.updatedAt && (!latestUpdated || snap.updatedAt > latestUpdated)) {
      latestUpdated = snap.updatedAt;
    }
    for (const s of snap.stores || []) {
      combinedStores.push(s);
      if (s.platform === 'zuche') zucheStoreCount += 1;
      if (s.platform === 'ehi') ehiStoreCount += 1;
    }
    for (const o of snap.offers || []) {
      combinedOffers.push(o);
      if (o.platform === 'zuche') {
        zuchePricedSet.add(`${o.cityId || cid}:${o.storeId}`);
        zucheAnyReady = true;
      }
      if (o.platform === 'ehi') {
        ehiPricedSet.add(`${o.cityId || cid}:${o.storeId}`);
        ehiAnyReady = true;
      }
    }
  }

  const mergedSnapshot = {
    pickupTime: activeWindow.pickupTime,
    returnTime: activeWindow.returnTime,
    stores: combinedStores,
    offers: combinedOffers,
  };

  const agg = buildAggregatedView(mergedSnapshot, historyCache);
  const [ehiSession, zucheSession] = await Promise.all([checkEhiSession(), checkZucheSession()]);

  const zucheOfferCount = combinedOffers.filter((o) => o.platform === 'zuche').length;
  const ehiOfferCount = combinedOffers.filter((o) => o.platform === 'ehi').length;

  res.json({
    meta: {
      selectedCityIds: selectedIds,
      pickupTime: activeWindow.pickupTime,
      returnTime: activeWindow.returnTime,
      rentalDays: agg.rentalDays,
      updatedAt: latestUpdated,
      platforms: {
        zuche: {
          status: zucheAnyReady ? 'ready' : 'idle',
          message: zucheSession.loggedIn
            ? `已登录会员 · ${zuchePricedSet.size}/${zucheStoreCount}店`
            : `公开报价 · ${zuchePricedSet.size}/${zucheStoreCount}店`,
          updatedAt: latestUpdated,
          storeCount: zucheStoreCount,
          pricedStoreCount: zuchePricedSet.size,
          offerCount: zucheOfferCount,
          loggedIn: zucheSession.loggedIn,
        },
        ehi: {
          status: ehiAnyReady ? 'ready' : ehiSession.profileExists ? 'partial' : 'needs-login',
          message: ehiAnyReady
            ? `已连接 · ${ehiPricedSet.size}/${ehiStoreCount}店`
            : '需登录本地 Chrome 同步',
          updatedAt: latestUpdated,
          storeCount: ehiStoreCount,
          pricedStoreCount: ehiPricedSet.size,
          offerCount: ehiOfferCount,
          loggedIn: ehiAnyReady || ehiSession.profileExists,
        },
      },
      ehiSession,
      zucheSession,
      scanProgress,
      counts: {
        totalStores: agg.stores.length,
        pricedStores: agg.stores.filter((s) => s.pricedModelCount > 0).length,
        uniqueModels: agg.models.length,
        totalOffers: agg.offers.length,
      },
    },
    provinces: PROVINCE_ORDER,
    cities: buildCitySummaryCatalog(),
    anchors: QUICK_ANCHORS,
    deals: agg.deals,
    models: agg.models,
    stores: agg.stores,
  });
});

app.get('/api/scan/status', (_req, res) => {
  res.json(scanProgress);
});

app.post('/api/scan', (req, res) => {
  const { cityIds, pickupTime, returnTime, platforms } = req.body || {};
  const targetCities = Array.isArray(cityIds) && cityIds.length ? cityIds : ['beijing'];
  const targetPlatforms = Array.isArray(platforms) && platforms.length ? platforms : ['zuche'];
  if (scanProgress.running) {
    return res.json({ started: false, alreadyRunning: true, progress: scanProgress });
  }
  runMultiCityScan({
    cityIds: targetCities,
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

// Dongchedi Car Specs & 3D 360° URL
app.get('/api/specs', async (req, res) => {
  const key = String(req.query.key || '').trim();
  const name = String(req.query.name || key).trim();
  if (!name) return res.status(400).json({ error: '缺少车型名称' });
  const info = await resolveCarSpecs(key || name, name);
  res.json(info);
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
  const { offer, pickupTime, returnTime } = req.body || {};
  if (!offer?.modelId || !offer?.storeId) {
    return res.status(400).json({ error: '缺少车型或网点参数' });
  }
  const cookieHeader = await readZucheCookieHeader();
  const result = await confirmZucheOfferQuote(
    offer,
    pickupTime || activeWindow.pickupTime,
    returnTime || activeWindow.returnTime,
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
  console.log(`[TuMi API] listening on http://127.0.0.1:${PORT} (${CITIES.length} cities registered)`);
});
