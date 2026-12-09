#!/usr/bin/env node
// Exports a lean, zero-backend static JSON bundle into `dist/static-data/` (or `--out-dir`)
// for 0-cost GitHub Pages hosting of TuMi (途觅).
// STRICT PRIVACY: Only exports public Shenzhou (神州公开报价) data + offline Dongchedi specs.
// Never reads or emits any personal Chrome profile, cookie, member session, or eHi private offers.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CITIES,
  CITIES_BY_ID,
  CORE_WARMUP_CITY_IDS,
  MACRO_REGIONS,
  PROVINCE_ORDER,
  QUICK_ANCHORS,
  REGION_PRESETS,
} from '../server/regions.mjs';
import {
  buildNationwideRadarView,
  normalizeCitySnapshot,
} from '../server/normalize.mjs';
import { loadAllCitySnapshots } from '../server/store.mjs';
import { scanZucheCity } from '../server/zuche.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {
    mode: 'live', // 'live' (fetch fresh public Shenzhou core cities) | 'local' (export from local data/cities cache)
    outDir: path.join(ROOT, 'dist/static-data'),
    maxCities: 63,
    concurrency: 4,
    persistCache: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--local' || a === '--from-local') args.mode = 'local';
    else if (a === '--live') args.mode = 'live';
    else if (a === '--persist-cache') args.persistCache = true;
    else if (a === '--out-dir' && argv[i + 1]) args.outDir = path.resolve(argv[++i]);
    else if (a === '--max-cities' && argv[i + 1]) args.maxCities = Number(argv[++i]) || 63;
    else if (a === '--concurrency' && argv[i + 1]) args.concurrency = Math.max(1, Number(argv[++i]) || 4);
  }
  return args;
}

function defaultWindow() {
  const now = new Date();
  const p = new Date(now.getTime() + 2 * 86400000);
  const r = new Date(p.getTime() + 2 * 86400000);
  const fmt = (d) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 10:00`;
  };
  return { pickupTime: fmt(p), returnTime: fmt(r) };
}

// Strip all non-public/personal offers so static export is 100% public & anonymous
function sanitizePublicCitySnapshot(snap) {
  if (!snap) return null;
  const stores = (snap.stores || []).filter((s) => s.platform === 'zuche');
  const offers = (snap.offers || [])
    .filter((o) => o.platform === 'zuche' && Number.isFinite(o.dailyPrice) && o.dailyPrice > 0 && o.bookable !== false)
    .map((o) => {
      const { memberPriced: _mp, ...rest } = o;
      return rest;
    });
  return {
    ...snap,
    stores,
    offers,
  };
}

async function fetchLivePublicSnapshots(targetCityIds, pickupTime, returnTime, concurrency) {
  const snapshots = new Map();
  let okCount = 0;
  let failCount = 0;

  for (let i = 0; i < targetCityIds.length; i += concurrency) {
    const batch = targetCityIds.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (cid) => {
        const city = CITIES_BY_ID.get(cid);
        if (!city) return;
        try {
          const zRes = await scanZucheCity(city, pickupTime, returnTime, { cookieHeader: null });
          if (zRes.offers && zRes.offers.length > 0) {
            snapshots.set(cid, {
              cityId: city.id,
              cityName: city.name,
              province: city.province,
              pickupTime,
              returnTime,
              updatedAt: new Date().toISOString(),
              stores: zRes.stores,
              offers: zRes.offers,
            });
            okCount++;
          } else {
            failCount++;
          }
        } catch (err) {
          failCount++;
          console.warn(`  ! [live ${city.name}] ${err.message}`);
        }
      })
    );
    if ((i + concurrency) % 16 === 0 || i + concurrency >= targetCityIds.length) {
      console.log(`  -> Live public sync progress: ${Math.min(i + concurrency, targetCityIds.length)}/${targetCityIds.length} (ok=${okCount}, fail=${failCount})`);
    }
    await new Promise((r) => setTimeout(r, 120));
  }

  return { snapshots, okCount, failCount };
}

function trimOfferForStatic(o) {
  return {
    id: o.id,
    platform: o.platform,
    cityId: o.cityId,
    cityName: o.cityName,
    province: o.province,
    zucheCityId: o.zucheCityId || null,
    storeId: o.storeId,
    modelId: o.modelId,
    modelName: o.modelName,
    normalizedKey: o.normalizedKey,
    modelDesc: o.modelDesc || '',
    nativeGroups: [],
    dailyPrice: o.dailyPrice,
    packagePrice: o.packagePrice || o.dailyPrice,
    totalRentPrice: o.totalRentPrice,
    rentalDays: o.rentalDays,
    priceDelta: 0,
    lowestSeen: o.dailyPrice,
    historyCount: 1,
    imageUrl: o.imageUrl || null,
    bookable: true,
    selfService: Boolean(o.selfService),
    storeName: o.storeName,
    storeAddress: o.storeAddress || '',
    district: o.district || '',
    lat: o.lat,
    lon: o.lon,
    hours: o.hours || '',
    is24h: Boolean(o.is24h),
    bookingUrl: o.bookingUrl || 'https://m.zuche.com/',
    category: o.category,
    bodyStyle: o.bodyStyle,
    energyType: o.energyType,
    seats: o.seats,
    isNewEnergy: o.isNewEnergy,
    isSedan: o.isSedan,
    isSuv: o.isSuv,
    isLuxury: o.isLuxury,
    isMpv: o.isMpv,
    isSports: o.isSports,
    isOffroad: o.isOffroad,
    isSpecialty: o.isSpecialty,
    isJingPlate: o.isJingPlate,
    isNonJingPlate: o.isNonJingPlate,
  };
}

async function run() {
  const args = parseArgs(process.argv.slice(2));
  const win = defaultWindow();
  let pickupTime = win.pickupTime;
  let returnTime = win.returnTime;

  const cityMap = new Map();

  // 1. Load local disk cache if present (e.g. from --local or GitHub Actions restore cache)
  const localRaw = loadAllCitySnapshots();
  for (const [cid, snap] of localRaw.entries()) {
    const clean = sanitizePublicCitySnapshot(snap);
    if (clean && clean.offers.length > 0) {
      cityMap.set(cid, clean);
      if (args.mode === 'local' && clean.pickupTime && clean.returnTime) {
        pickupTime = clean.pickupTime;
        returnTime = clean.returnTime;
      }
    }
  }
  console.log(`[Static Export] Local public cache loaded: ${cityMap.size} cities.`);

  // 2. If --live mode, refresh core cities directly from Shenzhou public API (no login/cookie)
  if (args.mode === 'live') {
    const targetIds = CORE_WARMUP_CITY_IDS.slice(0, args.maxCities);
    console.log(`[Static Export] Fetching live public Shenzhou quotes for ${targetIds.length} core cities (${pickupTime} -> ${returnTime})...`);
    const { snapshots, okCount } = await fetchLivePublicSnapshots(
      targetIds,
      pickupTime,
      returnTime,
      args.concurrency
    );
    for (const [cid, snap] of snapshots.entries()) {
      cityMap.set(cid, snap);
      if (args.persistCache) {
        const dir = path.join(ROOT, 'data/cities');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `${cid}.json`), JSON.stringify(snap), 'utf8');
      }
    }
    console.log(`[Static Export] Live sync finished: ${okCount}/${targetIds.length} cities refreshed, total available=${cityMap.size}.`);
  }

  if (cityMap.size === 0) {
    console.error('[Static Export] ERROR: 0 cities available to export (live sync failed and no cached snapshots found).');
    process.exit(1);
  }

  // 3. Pre-normalize all cities using the exact same production normalizer & strict 8-category taxonomy
  const bundles = [];
  let latestUpdated = null;
  for (const snap of cityMap.values()) {
    const b = normalizeCitySnapshot(snap, {});
    if (b.offers.length > 0) {
      bundles.push(b);
      if (b.updatedAt && (!latestUpdated || b.updatedAt > latestUpdated)) {
        latestUpdated = b.updatedAt;
      }
    }
  }

  const agg = buildNationwideRadarView(bundles, {
    pickupTime,
    returnTime,
    originLat: 39.984,
    originLon: 116.306,
    maxMapStores: 520,
    includeOffers: true,
  });

  // 4. Prepare output directories cleanly
  const outDir = args.outDir;
  const modelsDir = path.join(outDir, 'models');
  const cityStoresDir = path.join(outDir, 'city-stores');
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(modelsDir, { recursive: true });
  fs.mkdirSync(cityStoresDir, { recursive: true });

  // 5. Write per-model offer files using safe ASCII filenames (m001.json ...)
  // Keep up to 260 diverse offers per model (top 2 cheapest per city first, then cheapest overall)
  // so every covered city is represented while keeping the static Pages artifact ultra-light!
  const leanModels = [];
  let modelIdx = 1;
  for (const m of agg.models) {
    const fileId = `m${String(modelIdx++).padStart(3, '0')}.json`;
    const cityIds = Array.from(new Set(m.offers.map((o) => o.cityId)));
    let selectedOffers = m.offers;
    if (m.offers.length > 260) {
      const picked = [];
      const seen = new Set();
      const byCity = new Map();
      for (const o of m.offers) {
        if (!byCity.has(o.cityId)) byCity.set(o.cityId, []);
        byCity.get(o.cityId).push(o);
      }
      for (const list of byCity.values()) {
        for (const o of list.slice(0, 2)) {
          if (picked.length < 260 && !seen.has(o.id)) {
            picked.push(o);
            seen.add(o.id);
          }
        }
      }
      for (const o of m.offers) {
        if (picked.length >= 260) break;
        if (!seen.has(o.id)) {
          picked.push(o);
          seen.add(o.id);
        }
      }
      selectedOffers = picked;
    }
    const trimmedOffers = selectedOffers.map(trimOfferForStatic);
    fs.writeFileSync(
      path.join(modelsDir, fileId),
      JSON.stringify({ key: m.key, offers: trimmedOffers }),
      'utf8'
    );
    const { offers: _omitted, ...summaryModel } = m;
    leanModels.push({
      ...summaryModel,
      cityIds,
      staticFile: fileId,
      offers: [],
    });
  }

  // 6. Write per-city store offer maps ONLY for stores visible in Map Explore (keeps artifact tiny & fast)
  const visibleStoreKeys = new Set(agg.stores.map((s) => `${s.platform}:${s.cityId}:${s.storeId}`));
  const days = agg.rentalDays;
  for (const b of bundles) {
    const byStore = {};
    let count = 0;
    for (const o of b.offers) {
      if (!visibleStoreKeys.has(`${o.platform}:${b.cityId}:${o.storeId}`)) continue;
      const sk = `${o.platform}:${o.storeId}`;
      if (!byStore[sk]) byStore[sk] = [];
      byStore[sk].push(
        trimOfferForStatic({
          ...o,
          totalRentPrice: Math.round(o.dailyPrice * days),
          rentalDays: days,
        })
      );
      count++;
    }
    if (count === 0) continue;
    for (const list of Object.values(byStore)) {
      list.sort((a, c) => a.dailyPrice - c.dailyPrice);
    }
    fs.writeFileSync(
      path.join(cityStoresDir, `${b.cityId}.json`),
      JSON.stringify(byStore),
      'utf8'
    );
  }

  // 7. Build city summary catalog
  const citySummaries = CITIES.map((c) => {
    const snap = cityMap.get(c.id);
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

  // 8. Write main radar.json
  const syncedCityCount = bundles.length;
  const nowIso = latestUpdated || new Date().toISOString();
  const radarPayload = {
    meta: {
      selectedCityIds: CITIES.map((c) => c.id),
      syncedCityCount,
      totalRegisteredCities: CITIES.length,
      pickupTime,
      returnTime,
      rentalDays: days,
      updatedAt: nowIso,
      platforms: {
        zuche: {
          status: 'ready',
          message: `公开快照 · ${agg.totalPricedStoresCount} 店`,
          updatedAt: nowIso,
          storeCount: agg.totalStoresCount,
          pricedStoreCount: agg.totalPricedStoresCount,
          offerCount: agg.totalOffers,
          loggedIn: false,
        },
        ehi: {
          status: 'needs-login',
          message: '本地版支持登录同步',
          updatedAt: null,
          storeCount: 0,
          pricedStoreCount: 0,
          offerCount: 0,
          loggedIn: false,
        },
      },
      ehiSession: { chromeAvailable: false, profileExists: false, windowOpen: false, loggedIn: false },
      zucheSession: { chromeAvailable: false, profileExists: false, windowOpen: false, loggedIn: false },
      scanProgress: { running: false, phase: 'done', completed: 1, total: 1, message: '', startedAt: null },
      counts: {
        totalStores: agg.totalStoresCount,
        pricedStores: agg.totalPricedStoresCount,
        uniqueModels: leanModels.length,
        totalOffers: agg.totalOffers,
      },
    },
    macroRegions: MACRO_REGIONS,
    provinces: PROVINCE_ORDER,
    presets: REGION_PRESETS,
    cities: citySummaries,
    anchors: QUICK_ANCHORS,
    deals: agg.deals,
    models: leanModels,
    stores: agg.stores,
  };

  fs.writeFileSync(path.join(outDir, 'radar.json'), JSON.stringify(radarPayload), 'utf8');

  // 9. Copy pre-crawled Dongchedi specs DB cleanly (minified)
  const specsSrc = path.join(ROOT, 'server/specs-db.json');
  if (fs.existsSync(specsSrc)) {
    const specsParsed = JSON.parse(fs.readFileSync(specsSrc, 'utf8'));
    fs.writeFileSync(path.join(outDir, 'specs.json'), JSON.stringify(specsParsed), 'utf8');
  }

  const radarKb = Math.round(fs.statSync(path.join(outDir, 'radar.json')).size / 1024);
  const specsKb = fs.existsSync(path.join(outDir, 'specs.json'))
    ? Math.round(fs.statSync(path.join(outDir, 'specs.json')).size / 1024)
    : 0;

  console.log(
    `\n[Static Export] SUCCESS -> ${outDir}\n` +
      `  Cities synced: ${syncedCityCount} / ${CITIES.length}\n` +
      `  Models: ${leanModels.length} (radar.json=${radarKb} KB, specs.json=${specsKb} KB)\n` +
      `  Map stores: ${agg.stores.length}, Total public offers: ${agg.totalOffers}`
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
