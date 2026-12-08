// Multi-city Local Chrome CDP bridge for 一嗨租车 (booking.1hai.cn)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './store.mjs';
import { classifyVehicle, haversineKm, normalizeModelKey } from './normalize.mjs';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const EHI_PROFILE_DIR = path.join(DATA_DIR, 'ehi-chrome-profile');
const CDP_PORT = 19333;
const EHI_URL = 'https://booking.1hai.cn/order/firstStep';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromeProc = null;
let browserMode = null;

function isChromeAvailable() {
  return fs.existsSync(CHROME_PATH);
}

async function findCdpPageWs() {
  try {
    const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    const targets = await res.json();
    const page =
      targets.find((t) => t.type === 'page' && String(t.url || '').includes('1hai.cn')) ||
      targets.find((t) => t.type === 'page');
    return page?.webSocketDebuggerUrl || null;
  } catch {
    return null;
  }
}

async function stopChrome() {
  if (chromeProc && !chromeProc.killed) {
    try {
      chromeProc.kill('SIGTERM');
    } catch {}
    await sleep(400);
  }
  chromeProc = null;
  browserMode = null;
}

async function ensureChrome({ visible = false } = {}) {
  if (!isChromeAvailable()) {
    throw new Error('未检测到本地 Google Chrome (/Applications/Google Chrome.app)');
  }
  fs.mkdirSync(EHI_PROFILE_DIR, { recursive: true });

  const existingWs = await findCdpPageWs();
  if (existingWs) {
    if (!visible || browserMode === 'visible') return existingWs;
    await stopChrome();
  }

  const args = [
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${EHI_PROFILE_DIR}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1120,780',
  ];
  if (!visible) args.push('--headless=new', '--disable-gpu');
  args.push(EHI_URL);

  chromeProc = spawn(CHROME_PATH, args, { stdio: 'ignore', detached: false });
  browserMode = visible ? 'visible' : 'headless';
  chromeProc.on('exit', () => {
    chromeProc = null;
    browserMode = null;
  });

  for (let i = 0; i < 35; i++) {
    const ws = await findCdpPageWs();
    if (ws) return ws;
    await sleep(300);
  }
  throw new Error('无法连接到本地 Chrome 调试端口');
}

async function runInEhiPage(expression, { visible = false, navigateIfNeeded = true } = {}) {
  const wsUrl = await ensureChrome({ visible });
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('CDP 连接超时')), 8000);
    ws.onopen = () => { clearTimeout(t); resolve(); };
    ws.onerror = (e) => { clearTimeout(t); reject(e); };
  });

  let msgId = 1;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const data = JSON.parse(ev.data);
    if (data.id && pending.has(data.id)) {
      const { resolve } = pending.get(data.id);
      pending.delete(data.id);
      resolve(data);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = msgId++;
      const t = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP ${method} 超时`));
      }, 45000);
      pending.set(id, { resolve: (v) => { clearTimeout(t); resolve(v); } });
      ws.send(JSON.stringify({ id, method, params }));
    });

  try {
    if (navigateIfNeeded) {
      const locRes = await send('Runtime.evaluate', { returnByValue: true, expression: 'location.href' });
      const currentUrl = String(locRes?.result?.result?.value || '');
      if (!currentUrl.startsWith('https://booking.1hai.cn/order/firstStep')) {
        await send('Page.navigate', { url: EHI_URL });
        await sleep(3200);
      }
    }

    const evalRes = await send('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression,
    });
    if (evalRes?.result?.exceptionDetails) {
      throw new Error(evalRes.result.exceptionDetails.exception?.description || '页面脚本执行异常');
    }
    return evalRes?.result?.result?.value;
  } finally {
    try { ws.close(); } catch {}
  }
}

export async function openEhiLoginWindow() {
  await ensureChrome({ visible: true });
  return {
    opened: true,
    url: EHI_URL,
    message: '已在本地打开一嗨租车登录窗口，请用手机号或账号登录后点击“同步一嗨数据”。',
  };
}

export async function closeEhiBrowser({ clearProfile = false } = {}) {
  await stopChrome();
  if (clearProfile && fs.existsSync(EHI_PROFILE_DIR)) {
    fs.rmSync(EHI_PROFILE_DIR, { recursive: true, force: true });
  }
  return { ok: true };
}

export async function checkEhiSession() {
  const hasProfile = fs.existsSync(EHI_PROFILE_DIR);
  const runningWs = await findCdpPageWs();
  return {
    chromeAvailable: isChromeAvailable(),
    profileExists: hasProfile,
    windowOpen: Boolean(runningWs && browserMode === 'visible'),
  };
}

const FIND_EHI_MODULES_JS = `
  for (let i = 0; i < 45 && !window.webpackChunkbooking; i++) {
    await new Promise(r => setTimeout(r, 120));
  }
  if (!window.webpackChunkbooking) {
    return { ok: false, reason: 'no-webpack', message: '一嗨预订页面尚未加载完成，请稍后重试。' };
  }
  let requireFn;
  window.webpackChunkbooking.push([[Math.floor(Math.random() * 1e9)], {}, (r) => { requireFn = r; }]);
  let httpMod = null, utilMod = null;
  for (const k of Object.keys(requireFn.m || {})) {
    try {
      const m = requireFn(k);
      const c = m && (m.A || m.default || m);
      if (c && typeof c.getEncrypt === 'function' && typeof c.postEncrypt === 'function') httpMod = c;
      if (c && typeof c.getGD === 'function') utilMod = c;
    } catch {}
  }
  if (!httpMod) {
    return { ok: false, reason: 'no-http', message: '未找到一嗨页面接口模块。' };
  }
  const decodeDigits = (val) => String(val ?? '').split('').map(ch => {
    const code = ch.charCodeAt(0);
    return code >= 57345 && code <= 57354 ? String(code - 57345) : ch;
  }).join('');
  const parseNum = (val) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(decodeDigits(val).replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) ? n : null;
  };
  const bodyOf = (resp) => (resp && resp.data && (resp.data.result ?? resp.data.data ?? resp.data)) ?? (resp && (resp.result ?? resp.data)) ?? resp ?? {};
  const is401 = (resp) => {
    const objs = [resp, resp?.data, resp?.result, resp?.data?.result, resp?.data?.data].filter(Boolean);
    return objs.some(o => Number(o.code) === 401 || Number(o.status) === 401);
  };
`;

function normalizeEhiImageUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('/')) return `https://externalimage.1hai.cn${trimmed}`;
  return `https://externalimage.1hai.cn/${trimmed}`;
}

function pickRepresentativeStores(allStores, city) {
  const maxStores = city.ehiMaxStores || 4;
  if (allStores.length <= maxStores) return allStores;
  const picked = new Map();
  const hubs = city.hubs?.length ? city.hubs : [{ ...city.center }];
  for (const hub of hubs) {
    if (picked.size >= maxStores) break;
    let best = null;
    let bestDist = Infinity;
    for (const s of allStores) {
      if (picked.has(s.storeId)) continue;
      const d = haversineKm(hub.lat, hub.lon, s.lat, s.lon);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    if (best) picked.set(best.storeId, best);
  }
  return Array.from(picked.values());
}

async function querySingleEhiStore(city, store, pickupTime, returnTime, navigateIfNeeded = false) {
  const stockRes = await runInEhiPage(
    `(async () => {
      ${FIND_EHI_MODULES_JS}
      const payload = {
        stockType: 1,
        whereFilter: null,
        pickupDto: { cityId: ${city.ehiCityId}, storeId: ${Number(store.storeId)}, operationTime: ${JSON.stringify(pickupTime)}, isService: false },
        pickupAddressDto: null,
        returnDto: { cityId: ${city.ehiCityId}, storeId: ${Number(store.storeId)}, operationTime: ${JSON.stringify(returnTime)}, isService: false },
        returnAddressDto: null,
        requestContext: {
          platform: utilMod ? utilMod.getGD('platform') : 1,
          platformSource: null, operatorId: null, userId: null, channelId: null, enterpriseId: null,
          optionTag: { isRecalculation: false, isChargeFee: false, choose: 3, isEnterprise: false, moduleIds: null }
        }
      };
      const vResp = await httpMod.postEncrypt('/Verify/Step1', '', payload);
      if (is401(vResp)) return { ok: false, needsLogin: true };
      const vData = bodyOf(vResp);
      if (vData && vData.isSuccess === false) {
        return { ok: true, cars: [], note: vData.message || '暂不可订' };
      }
      const sResp = await httpMod.postEncrypt('/Stock/Step2', '', payload);
      if (is401(sResp)) return { ok: false, needsLogin: true };
      const sData = bodyOf(sResp);
      const rawCars = [];
      const walkCars = (v) => {
        if (!v) return;
        if (Array.isArray(v)) { v.forEach(walkCars); return; }
        if (typeof v !== 'object') return;
        const c = v.carType || v.car || v.vehicle || v.model || v;
        const nm = String(c.name || c.carTypeName || c.modelName || v.carTypeName || v.name || '').trim();
        const hasPrice = ['baseAvgAmount', 'avgAmount', 'baseAmount', 'price', 'dailyPrice', 'lowPrice'].some(k => v[k] !== undefined || c[k] !== undefined);
        if (nm && (v.carType || hasPrice)) {
          const daily = parseNum(v.baseAvgAmount ?? v.avgAmount ?? v.baseAmount ?? v.price ?? v.dailyPrice ?? c.baseAvgAmount ?? c.avgAmount ?? c.price);
          if (Number.isFinite(daily) && daily > 0) {
            const img =
              c.carImagePath ||
              c.carMoreImagePath ||
              (Array.isArray(v.videoList?.headImageUrls) ? v.videoList.headImageUrls[0] : null) ||
              c.imageUrl ||
              c.imgUrl ||
              c.picUrl ||
              c.picture ||
              v.carImagePath ||
              v.imageUrl ||
              null;
            rawCars.push({
              modelId: String(c.id ?? c.carTypeId ?? v.carTypeId ?? nm),
              modelName: nm,
              fullName: String(c.fullName || v.videoList?.carTypeName || ''),
              abbrName: String(c.abbrName || ''),
              dailyPrice: Math.round(daily),
              imageUrl: img,
              gearName: String(c.gearName || v.gearName || ''),
              structureName: String(c.structureName || v.structureName || ''),
              displacement: c.carDisplacement ? (String(c.carDisplacement) + String(c.intakeAbbr || '')) : '',
              seats: c.maxPassenger || v.maxPassenger || null,
              groupName: String(c.categoryName || c.groupName || v.categoryName || ''),
              plateTag: String(c.carNoTypeName || c.plateDesc || v.plateDesc || ''),
              powerType: typeof c.powerType === 'number' ? c.powerType : null,
              stockCount: typeof v.stockCount === 'number' ? v.stockCount : null,
              carYear: c.carYear || null,
            });
          }
        }
        for (const k of ['bookingAvailableCarTypes', 'availableCarTypes', 'carTypes', 'carTypeList', 'vehicleList', 'list', 'items']) {
          if (v[k]) walkCars(v[k]);
        }
      };
      walkCars(sData);
      return { ok: true, cars: rawCars };
    })()`,
    { visible: browserMode === 'visible', navigateIfNeeded }
  );

  if (stockRes?.needsLogin) return { needsLogin: true, offers: [] };

  const offers = [];
  for (const car of stockRes?.cars || []) {
    const descParts = [
      car.displacement,
      car.gearName,
      car.plateTag,
      car.structureName,
      car.seats ? `${car.seats}座` : '',
      car.stockCount ? `余${car.stockCount}辆` : '',
    ].filter(Boolean);
    const modelDesc = descParts.join(' · ');
    const meta = classifyVehicle({
      modelName: car.modelName,
      modelDesc,
      fullName: `${car.fullName} ${car.abbrName}`,
      groupNames: car.groupName ? [car.groupName] : [],
      powerType: car.powerType,
    });
    const id = `ehi:${city.id}:${store.storeId}:${car.modelId}`;
    offers.push({
      id,
      platform: 'ehi',
      cityId: city.id,
      cityName: city.name,
      province: city.province,
      storeId: store.storeId,
      modelId: car.modelId,
      modelName: car.modelName,
      fullName: `${car.fullName} ${car.abbrName}`.trim(),
      powerType: car.powerType,
      normalizedKey: normalizeModelKey(car.modelName),
      modelDesc,
      nativeGroups: car.groupName ? [car.groupName] : [],
      dailyPrice: car.dailyPrice,
      packagePrice: car.dailyPrice,
      imageUrl: normalizeEhiImageUrl(car.imageUrl),
      bookable: true,
      selfService: store.selfService,
      storeName: store.name,
      storeAddress: store.address,
      district: store.district,
      lat: store.lat,
      lon: store.lon,
      hours: store.hours,
      is24h: store.is24h,
      bookingUrl: EHI_URL,
      memberPriced: true,
      ...meta,
    });
  }
  return { needsLogin: false, offers };
}

export async function probeEhiNearby(city, lat, lon, knownStores, pickupTime, returnTime, maxStores = 2) {
  if (!fs.existsSync(EHI_PROFILE_DIR) || !knownStores?.length) {
    return { stores: [], offers: [] };
  }
  const nearest = [...knownStores]
    .map((s) => ({ store: s, dist: haversineKm(lat, lon, s.lat, s.lon) }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, maxStores);

  const probedStores = [];
  const offers = [];
  for (let i = 0; i < nearest.length; i++) {
    const { store } = nearest[i];
    try {
      const res = await querySingleEhiStore(city, store, pickupTime, returnTime, i === 0);
      if (res.needsLogin) break;
      probedStores.push(store);
      offers.push(...res.offers);
    } catch {}
  }
  return { stores: probedStores, offers };
}

export async function scanEhiCity(city, pickupTime, returnTime, onProgress = () => {}) {
  if (!fs.existsSync(EHI_PROFILE_DIR)) {
    return {
      needsLogin: true,
      stores: [],
      offers: [],
      errors: [],
      message: '尚未连接一嗨账号，点击右上角“一嗨账号”登录后即可同步。',
    };
  }

  const storeFetchRes = await runInEhiPage(
    `(async () => {
      ${FIND_EHI_MODULES_JS}
      const resp = await httpMod.getEncrypt('/Address/ReservationBooking/List', { cityId: ${city.ehiCityId}, operationTime: ${JSON.stringify(pickupTime)} });
      if (is401(resp)) return { ok: false, needsLogin: true, message: '一嗨登录态已失效，请重新登录。' };
      const data = bodyOf(resp);
      const stores = [];
      const walk = (v, districtHint = '') => {
        if (!v) return;
        if (Array.isArray(v)) { v.forEach(item => walk(item, districtHint)); return; }
        if (typeof v !== 'object') return;
        const nextDist = v.districtName || v.areaName || (typeof v.name === 'string' && !v.storeId && !v.amapPickupLatitude && v.children ? v.name : districtHint);
        const lat = parseNum(v.amapPickupLatitude ?? v.pickupLatitude ?? v.latitude ?? v.lat ?? v.storeLat);
        const lng = parseNum(v.amapPickupLongitude ?? v.pickupLongitude ?? v.longitude ?? v.lng ?? v.storeLng);
        const id = v.id ?? v.storeId ?? v.manageStoreId ?? v.managerId;
        const name = String(v.name || v.shortName || v.storeName || '').trim();
        if (id !== undefined && name && Number.isFinite(lat) && Number.isFinite(lng) && lat > 15 && lat < 55 && lng > 70 && lng < 140) {
          stores.push({
            storeId: String(id),
            name,
            address: String(v.address || v.pickupAddress || v.pickupDropoffAddress || '').trim(),
            district: String(v.districtName || v.district || nextDist || '').trim(),
            lat,
            lon: lng,
            hours: v.fromTime && v.toTime ? (String(v.fromTime).slice(11, 16) + '-' + String(v.toTime).slice(11, 16)) : String(v.businessHours || '08:00-22:00'),
            is24h: Boolean(v.is24Hour || v.allDay || (String(v.fromTime || '').includes('00:00') && String(v.toTime || '').includes('23:59'))),
            selfService: Boolean(v.isSelfService || name.includes('自助') || name.includes('蜂巢')),
          });
        }
        for (const k of ['stores', 'storeList', 'children', 'items', 'list', 'records', 'data', 'result']) {
          if (v[k]) walk(v[k], nextDist);
        }
      };
      walk(data);
      const dedup = {};
      for (const s of stores) dedup[s.storeId] = s;
      return { ok: true, stores: Object.values(dedup) };
    })()`,
    { visible: browserMode === 'visible' }
  );

  if (!storeFetchRes || storeFetchRes.needsLogin) {
    return {
      needsLogin: true,
      stores: [],
      offers: [],
      errors: [],
      message: storeFetchRes?.message || '一嗨需要登录账号后才能查看门店与报价。',
    };
  }
  if (!storeFetchRes.ok) {
    return {
      needsLogin: false,
      stores: [],
      offers: [],
      errors: [storeFetchRes.message || `${city.name}一嗨门店拉取失败`],
      message: storeFetchRes.message || `${city.name}一嗨门店拉取失败`,
    };
  }

  const allStores = (storeFetchRes.stores || []).map((s) => ({
    ...s,
    platform: 'ehi',
    cityId: city.id,
    cityName: city.name,
    province: city.province,
    bookingUrl: EHI_URL,
  }));

  const selectedStores = pickRepresentativeStores(allStores, city);
  const offersMap = new Map();
  const errors = [];

  for (let i = 0; i < selectedStores.length; i++) {
    const store = selectedStores[i];
    try {
      const res = await querySingleEhiStore(city, store, pickupTime, returnTime, false);
      if (res.needsLogin) {
        return {
          needsLogin: true,
          stores: allStores,
          offers: Array.from(offersMap.values()),
          errors,
          message: '一嗨报价接口返回 401，请重新登录。',
        };
      }
      for (const offer of res.offers) {
        offersMap.set(offer.id, offer);
      }
    } catch (err) {
      errors.push(`${city.name}/${store.name}: ${err.message}`);
    }
    onProgress({
      hubName: `${city.name} · ${store.name}`,
      done: i + 1,
      total: selectedStores.length,
      offerCount: offersMap.size,
    });
    await sleep(200);
  }

  return {
    needsLogin: false,
    stores: allStores,
    offers: Array.from(offersMap.values()),
    errors,
    pricedStoreCount: new Set(Array.from(offersMap.values()).map((o) => o.storeId)).size,
    message: `${city.name}一嗨已同步 ${allStores.length} 网点，${offersMap.size} 条报价`,
  };
}
