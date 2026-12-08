// Multi-city live collector for 神州租车 (www.zuche.com)
// Supports both anonymous public queries and authenticated member pricing + confirmed order total!
import { classifyVehicle, normalizeModelKey } from './normalize.mjs';

const ZUCHE_BASE = 'https://www.zuche.com';

const BASE_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Referer: 'https://www.zuche.com/',
  Origin: 'https://www.zuche.com',
  'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function distSqKm(a, b) {
  const dLat = (a.lat - b.lat) * 111;
  const dLon = (a.lon - b.lon) * 85;
  return dLat * dLat + dLon * dLon;
}

/**
 * Automatically selects optimal, geographically spread probe coordinates directly
 * from a city's real Shenzhou store directory (no manual hub lists needed for 471 cities!).
 * Prioritizes airports & high-speed rail stations first (richest inventory & model diversity),
 * then farthest-point-samples remaining distinct districts.
 */
function selectAutoProbePoints(city, dirStores) {
  if (city.hubs?.length) return city.hubs;
  const targetCount =
    city.tier === 1
      ? Math.min(6, Math.max(1, dirStores.length))
      : city.tier === 2
        ? Math.min(3, Math.max(1, dirStores.length))
        : dirStores.length <= 6
          ? 1
          : 2;

  if (!dirStores.length) {
    return [{ id: city.id, name: city.name, ...city.center }];
  }

  const picked = [];
  const usedIds = new Set();

  const priorityRegex = /(机场|高铁|东站|南站|北站|西站|火车站|客运站)/;
  for (const s of dirStores) {
    if (picked.length >= Math.min(2, targetCount)) break;
    if (priorityRegex.test(s.name) && !usedIds.has(s.storeId)) {
      if (picked.every((p) => distSqKm(p, s) > 9)) {
        picked.push({ id: s.storeId, name: s.name, lat: s.lat, lon: s.lon });
        usedIds.add(s.storeId);
      }
    }
  }

  if (picked.length === 0) {
    let best = dirStores[0];
    let bestD = Infinity;
    for (const s of dirStores) {
      const d = distSqKm(s, city.center);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    picked.push({ id: best.storeId, name: best.name, lat: best.lat, lon: best.lon });
    usedIds.add(best.storeId);
  }

  while (picked.length < targetCount) {
    let farthest = null;
    let farthestMinDist = -1;
    for (const s of dirStores) {
      if (usedIds.has(s.storeId)) continue;
      let minD = Infinity;
      for (const p of picked) {
        const d = distSqKm(s, p);
        if (d < minD) minD = d;
      }
      if (minD > farthestMinDist) {
        farthestMinDist = minD;
        farthest = s;
      }
    }
    if (!farthest || farthestMinDist < 4) break;
    picked.push({ id: farthest.storeId, name: farthest.name, lat: farthest.lat, lon: farthest.lon });
    usedIds.add(farthest.storeId);
  }

  return picked;
}

async function postGateway(uri, payload, { cookieHeader = null, retries = 1 } = {}) {
  const url = `${ZUCHE_BASE}/api/gw.do?uri=${encodeURIComponent(uri)}`;
  const body = new URLSearchParams({ data: JSON.stringify(payload) }).toString();
  const headers = cookieHeader ? { ...BASE_HEADERS, Cookie: cookieHeader } : BASE_HEADERS;

  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.code === 5 || json.status === 'NOT_LOGIN') {
        const err = new Error('需要登录神州账号');
        err.code = 'NOT_LOGIN';
        throw err;
      }
      if (json.code !== 1 && json.status !== 'SUCCESS') {
        throw new Error(json.msg || `Zuche code=${json.code}`);
      }
      return json.content;
    } catch (err) {
      lastErr = err;
      if (err.code === 'NOT_LOGIN') throw err;
      if (attempt < retries) await sleep(350);
    }
  }
  throw lastErr;
}

export async function fetchZucheCityDirectory(city, { cookieHeader = null } = {}) {
  const content = await postGateway(
    '/action/carrctapi/order/deptList/v1',
    { cityId: city.zucheCityId, entrance: 1, pickupFlag: 1 },
    { cookieHeader }
  );

  const districts = Array.isArray(content?.districtList) ? content.districtList : [];
  const storeMap = new Map();

  for (const dist of districts) {
    const districtName = String(dist?.districtName || '').trim();
    for (const d of Array.isArray(dist?.deptList) ? dist.deptList : []) {
      const lat = Number(d?.deptLat);
      const lon = Number(d?.deptLon);
      if (!d?.deptId || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const storeId = String(d.deptId);
      storeMap.set(storeId, {
        platform: 'zuche',
        cityId: city.id,
        cityName: city.name,
        province: city.province,
        zucheCityId: city.zucheCityId,
        storeId,
        name: String(d.deptName || '神州网点').trim(),
        address: String(d.deptAddress || '').trim(),
        district: districtName,
        lat,
        lon,
        hours: String(d.workTime || '').trim(),
        is24h: Boolean(d.wholeDayFlag || d.allDayFlag === 1),
        selfService: Boolean(d.selfServiceFlag || String(d.deptName || '').includes('自助')),
        bookingUrl: 'https://www.zuche.com/',
      });
    }
  }

  return Array.from(storeMap.values());
}

export async function queryZuchePoint(
  city,
  lat,
  lon,
  pickupTime,
  returnTime,
  directoryMap = new Map(),
  { cookieHeader = null } = {}
) {
  let content;
  try {
    content = await postGateway(
      '/resource/carrctapi/order/chooseCar/v3',
      {
        pickupCityId: city.zucheCityId,
        pickupTime,
        returnCityId: city.zucheCityId,
        returnTime,
        entrance: 1,
        userChooseLat: String(lat),
        userChooseLon: String(lon),
        holidaysWaitingFlag: 0,
      },
      { cookieHeader }
    );
  } catch (err) {
    // If member cookie expired mid-request, gracefully fall back to anonymous public quote
    if (cookieHeader && err.code === 'NOT_LOGIN') {
      content = await postGateway(
        '/resource/carrctapi/order/chooseCar/v3',
        {
          pickupCityId: city.zucheCityId,
          pickupTime,
          returnCityId: city.zucheCityId,
          returnTime,
          entrance: 1,
          userChooseLat: String(lat),
          userChooseLon: String(lon),
          holidaysWaitingFlag: 0,
        },
        { cookieHeader: null }
      );
    } else {
      throw err;
    }
  }

  const groupNamesByModelId = new Map();
  const groupImageByModelId = new Map();
  for (const grp of content?.modelGroups || []) {
    const gName = String(grp?.name || '').trim();
    for (const item of grp?.modelItems || []) {
      const mid = String(item?.modelId ?? '');
      if (!mid) continue;
      if (gName) {
        if (!groupNamesByModelId.has(mid)) groupNamesByModelId.set(mid, []);
        groupNamesByModelId.get(mid).push(gName);
      }
      if (item?.modelImgUrl && !groupImageByModelId.has(mid)) {
        groupImageByModelId.set(mid, String(item.modelImgUrl));
      }
    }
  }

  const stores = [];
  const offers = [];

  for (const dept of content?.deptHangModels || []) {
    const storeId = String(dept?.deptId ?? '');
    const dLat = Number(dept?.lat);
    const dLon = Number(dept?.lon);
    if (!storeId || !Number.isFinite(dLat) || !Number.isFinite(dLon)) continue;

    const dirEntry = directoryMap.get(storeId);
    const models = Array.isArray(dept?.models) ? dept.models : [];
    const anySelfService =
      dirEntry?.selfService ||
      models.some((m) => Boolean(m?.selfServiceFlag)) ||
      String(dept?.deptName || '').includes('自助');

    const store = {
      platform: 'zuche',
      cityId: city.id,
      cityName: city.name,
      province: city.province,
      zucheCityId: city.zucheCityId,
      storeId,
      name: String(dept.deptName || dirEntry?.name || '神州网点').trim(),
      address: String(dept.deptAddress || dirEntry?.address || '').trim(),
      district: dirEntry?.district || '',
      lat: dLat,
      lon: dLon,
      hours: String(dept.workTime || dirEntry?.hours || '').trim(),
      is24h: Boolean(dept.wholeDayFlag ?? dirEntry?.is24h ?? false),
      selfService: anySelfService,
      bookingUrl: 'https://www.zuche.com/',
    };
    stores.push(store);

    for (const m of models) {
      if (m?.bookFlag === false || m?.havePriceFlag === false) continue;
      const dailyPrice = Number(m?.lowPrice ?? m?.dailyPrice ?? m?.packagePrice);
      if (!Number.isFinite(dailyPrice) || dailyPrice <= 0) continue;

      const modelId = String(m?.modelId ?? '');
      const modelName = String(m?.modelName || '未命名车型').trim();
      const modelDesc = String(m?.modelDesc || '').trim();
      const gNames = groupNamesByModelId.get(modelId) || [];
      const imageUrl = m?.modelImgUrl || groupImageByModelId.get(modelId) || null;
      const meta = classifyVehicle({ modelName, modelDesc, groupNames: gNames });

      offers.push({
        id: `zuche:${city.id}:${storeId}:${modelId}`,
        platform: 'zuche',
        cityId: city.id,
        cityName: city.name,
        province: city.province,
        zucheCityId: city.zucheCityId,
        storeId,
        modelId,
        modelName,
        normalizedKey: normalizeModelKey(modelName),
        modelDesc,
        nativeGroups: gNames,
        dailyPrice: Math.round(dailyPrice),
        packagePrice: Number(m?.packagePrice) || Math.round(dailyPrice),
        imageUrl,
        bookable: true,
        selfService: Boolean(m?.selfServiceFlag ?? anySelfService),
        storeName: store.name,
        storeAddress: store.address,
        district: store.district,
        lat: store.lat,
        lon: store.lon,
        hours: store.hours,
        is24h: store.is24h,
        bookingUrl: 'https://www.zuche.com/',
        pickupWebsite: dept?.pickupWebsite ?? null,
        pickupAppropriate: dept?.pickupAppropriate ?? null,
        chainFlag: Boolean(dept?.chainFlag),
        memberPriced: Boolean(cookieHeader),
        ...meta,
      });
    }
  }

  return { stores, offers };
}

export async function scanZucheCity(
  city,
  pickupTime,
  returnTime,
  { cookieHeader = null, onProgress = () => {} } = {}
) {
  const dirStores = await fetchZucheCityDirectory(city, { cookieHeader });
  const storeMap = new Map(dirStores.map((s) => [s.storeId, s]));
  const offerMap = new Map();
  const errors = [];

  const hubs = selectAutoProbePoints(city, dirStores);
  const queue = [...hubs];
  let done = 0;

  async function worker() {
    while (queue.length > 0) {
      const hub = queue.shift();
      if (!hub) break;
      try {
        const res = await queryZuchePoint(
          city,
          hub.lat,
          hub.lon,
          pickupTime,
          returnTime,
          storeMap,
          { cookieHeader }
        );
        for (const s of res.stores) {
          const prev = storeMap.get(s.storeId);
          storeMap.set(s.storeId, { ...prev, ...s, district: s.district || prev?.district || '' });
        }
        for (const o of res.offers) {
          const prev = offerMap.get(o.id);
          if (!prev || o.dailyPrice < prev.dailyPrice) offerMap.set(o.id, o);
        }
      } catch (err) {
        errors.push(`${city.name}/${hub.name}: ${err.message}`);
      }
      done += 1;
      onProgress({ hubName: `${city.name} · ${hub.name}`, done, total: hubs.length, offerCount: offerMap.size });
      if (queue.length > 0) await sleep(90 + Math.floor(Math.random() * 110));
    }
  }

  const concurrency = Math.min(city.tier === 1 ? 3 : 2, hubs.length);
  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  return {
    stores: Array.from(storeMap.values()),
    offers: Array.from(offerMap.values()),
    errors,
    pricedStoreCount: new Set(Array.from(offerMap.values()).map((o) => o.storeId)).size,
  };
}

// Fetch real logged-in Shenzhou confirmed order total & fee breakdown
export async function confirmZucheOfferQuote(offer, pickupTime, returnTime, cookieHeader) {
  if (!cookieHeader) {
    return { needsLogin: true, message: '请先连接神州账号后核算实付总价' };
  }
  const baseInfo = {
    pickupWay: 0,
    returnWay: 0,
    modelId: Number(offer.modelId),
    prepaidFlag: false,
    priceType: 1,
    allianceBusinessFlag: Boolean(offer.chainFlag),
    estimatedPickupTime: pickupTime,
    estimatedReturnTime: returnTime,
    entrance: 1,
    enterpriseUseCarType: 1,
    pickupDeptId: Number(offer.storeId),
    returnDeptId: Number(offer.storeId),
    pickupCityId: String(offer.zucheCityId || '1'),
    returnCityId: String(offer.zucheCityId || '1'),
  };
  if (offer.pickupWebsite != null) baseInfo.pickUpWebsite = offer.pickupWebsite;
  if (offer.pickupAppropriate != null) baseInfo.pickUpAppropriate = offer.pickupAppropriate;

  try {
    const content = await postGateway(
      '/action/carrctapi/order/confirmOrderInfo/v4',
      { baseInfo },
      { cookieHeader, retries: 0 }
    );
    if (content?.status === -910) {
      return { needsLogin: true, message: '神州登录已过期，请重新登录' };
    }
    const totalPrice = Number(content?.bottomInfo?.totalPrice);
    const items = (content?.feeInfos?.baseFeeInfo || []).map((f) => ({
      name: f?.itemName || '',
      desc: f?.itemDesc || '',
      price: Number(f?.itemPrice) || null,
    }));
    return {
      ok: true,
      needsLogin: false,
      payableTotal: Number.isFinite(totalPrice) ? Math.round(totalPrice) : null,
      items,
    };
  } catch (err) {
    if (err.code === 'NOT_LOGIN') {
      return { needsLogin: true, message: '神州登录态未通过校验，请在神州窗口重新登录' };
    }
    return { ok: false, message: err.message };
  }
}
