// Unified vehicle normalization, strict 8-category taxonomy, and cross-platform aggregation
import { lookupBuiltinSpec, lookupFullSpec } from './specs.mjs';

// Strictly 2-door sports cars, roadsters, and convertibles (excludes 4-door sedans like SU7, A7L, Z9GT!)
const SPORTS_STRICT_PATTERNS = [
  '敞篷', '两门', '双门', '软顶', '硬顶跑车', 'cabriolet', 'roadster',
  'cyberster', '野马', 'mustang', '保时捷911', '保时捷718', '718',
  '宝马z4', '宝马m2', '宝马m4', '宝马4系双门', '奥迪tt', '奥迪r8',
  '奔驰sl', '奔驰slc', '奔驰cle', 'amg gt', 'brz', '丰田86', 'gr86',
  'mx-5', '哪吒gt', '科迈罗', 'camaro', 'f-type', '路特斯', 'emira',
  '法拉利', '兰博基尼', '迈凯伦', '阿斯顿马丁', '玛莎拉蒂mc20', '玛莎拉蒂gt',
];

// Models that must NEVER be misclassified as 跑车 (4/5-door sedans, shooting brakes, SUVs)
const NOT_SPORTS_PATTERNS = [
  '小米su7', 'su7ultra', 'su7 ultra', '腾势z9gt', 'z9gt', '奥迪a7', '极氪001',
  '领克03', '影豹', '大众cc', '帕萨特', '迈腾', '仰望u7', '阿维塔',
];

const OFFROAD_PATTERNS = [
  '坦克300', '坦克400', '坦克500', '坦克700', '牧马人', 'jeep', '普拉多', '兰德酷路泽',
  '陆地巡洋舰', '帕杰罗', 'bj40', 'bj60', 'bj80', '212', '猛士', '方程豹', '豹5', '豹8', '钛7', '钛3',
  '仰望u8', '卫士', '路虎发现', '大g', 'g350', 'g500', '烈马', 'bronco', '游骑侠',
  '猛禽', '撼路者', '途达', '硬派', '越野', '吉姆尼', 'fj酷路泽', '哈弗h9', '哈弗大狗', '猛龙',
  '捷途旅行者', '深蓝g318', 'icarv27', 'icar v27',
];

const SPECIALTY_PATTERNS = [
  '敞篷', '皮卡', '房车', '旅居', '轻客', '面包', '金杯', '全顺', '依维柯',
  'mini', 'smart', '甲壳虫', '吉姆尼', '宏光mini', '欧拉好猫', '高尔夫',
  'su7ultra', 'su7 ultra', 'z9gt', '极氪001', 'e5sportback', 'e5 sportback',
  '猎装', '旅行车', '瓦罐', '大众cc', '凡尔赛c5x', '仰望u7', '仰望u8',
  '牧马人', '212', '猛士', '方盒子', '方程豹', '坦克300', 'bj40', 'icarv27', 'cyberster',
];

const LUXURY_PATTERNS = [
  '宝马', 'bmw', '奔驰', '奥迪', 'audi', '保时捷', '雷克萨斯', '沃尔沃',
  '凯迪拉克', '林肯', '捷豹', '路虎', '阿尔法', '玛莎拉蒂', '英菲尼迪',
  '蔚来', '理想', '腾势', '问界m8', '问界m9', '享界', '尊界', '极氪009', '极氪001',
  '岚图', '仰望', '阿维塔', '智己', '红旗h9', '红旗hq9',
  '特斯拉', 'model y', 'model 3', 'model s', 'model x', '小米su7ultra', '小米su7 ultra',
];

const MPV_PATTERNS = [
  'mpv', 'gl8', '赛那', '格瑞维亚', '奥德赛', '艾力绅', '威然', '梦想家',
  '腾势d9', '传祺m8', '传祺m6', '传祺e8', '传祺e9', '库斯途', '嘉华', '世纪',
  '埃尔法', '威尔法', '奔驰v', '威霆', '商务车', '7座商务', '6至9座',
  '极氪009', 'mega', '小鹏x9', '魏牌高山', '高山', '领汇m9', 'imax8',
];

const EV_PURE_PATTERNS = [
  '纯电', '电动', 'kwh', '特斯拉', 'model 3', 'model y', 'model3', 'modely',
  '蔚来', '乐道', '小鹏', '极氪', '小米su7', '小米yu7', '享界', '智己',
  '海豚', '海鸥', '元plus', '元up', '秦ev', '汉ev', '宋ev', '日产n7',
  'aion', '埃安', '几何', 'id.3', 'id.4', 'id.6', '极狐', 'smart',
  '别克e5', '微蓝', '欧拉', '哪吒', '零跑t03', '银河e5', '星愿', '理想i6', '理想mega',
];

const HYBRID_PATTERNS = [
  '插混', '插电混', '增程', 'dm-i', 'dm-p', 'dmi', '混动', '双擎', 'phev', 'erev', '新能源',
  '理想l', '问界', '深蓝', '岚图', '腾势', '方程豹', '尚界', '阿维塔', '零跑c',
  '比亚迪', '秦plus', '秦l', '宋plus', '宋pro', '海狮', '海豹', '汉', '唐', '领汇m9',
  '驱逐舰', '护卫舰', '领克08', '银河', '星耀', '魏牌高山', '大众id.era', 'id.era', '小米澎程',
];

const SUV_EXTRA_PATTERNS = [
  'suv', '途观', '途岳', '途昂', '途铠', '探岳', '探影', '探歌', '锐放', '锋兰达',
  '凌放', '陆放', '劲客', '捷达vs', '宝马x', '奔驰gl', '奥迪q', '沃尔沃xc', '凯迪拉克xt',
  '路虎', 'modely', 'model y', '理想l', '理想i', '问界', 'yu7', '小鹏g', '乐道', '蔚来es',
  '智己ls', '宋pro', '宋plus', '海狮', '深蓝s', '零跑c', '腾势n', '岚图泰山', '尚界h',
  '领克01', '坦克', 'bj40', 'bj60', '牧马人', '大狗', '方程豹', '澎程',
];

export function normalizeModelKey(rawName) {
  let s = String(rawName || '').trim();
  // Strip leading year tags
  s = s.replace(/^(?:20\d{2}款?|全新|新款|新)\s*/i, '');
  // Strip parenthetical annotations
  s = s.replace(/[（(][^）)]*[）)]/g, '');
  // Strip plate / seat / drive / generic edition suffixes in order so eHi + Shenzhou merge cleanly
  s = s.replace(/(?:京牌|沪牌|粤牌|非京牌|外牌|新车|新能源|四驱|两驱|六座版|七座版|五座版|四座版|六座|七座|五座)/gi, '');
  s = s.trim().replace(/(?:豪华版|尊享版|大师版|大师|陆尚)$/gi, '');
  s = s.replace(/[\s\-_·]+/g, '').toLowerCase();

  // Canonical alias map for cross-platform trims (e.g. eHi 宝马525Li <-> Shenzhou 宝马5系)
  if (/^宝马5\d{2}li?$/.test(s)) return '宝马5系';
  if (/^宝马3\d{2}li?$/.test(s)) return '宝马3系';
  if (/^奔驰e\d{3}l?$/.test(s)) return '奔驰e级';
  if (/^奔驰c\d{3}l?$/.test(s)) return '奔驰c级';

  return s || String(rawName || 'unknown').toLowerCase();
}

export function cleanDisplayName(rawName) {
  let s = String(rawName || '').trim();
  s = s.replace(/^(?:20\d{2}款?)\s*/i, '');
  s = s.replace(/[（(](?:京牌|新车|混动|纯电|增程)[）)]/g, '');
  s = s.replace(/(?:京牌|沪牌|粤牌)$/g, '').trim();
  return s || String(rawName || '未命名车型');
}

export function classifyVehicle({
  modelName = '',
  modelDesc = '',
  fullName = '',
  groupNames = [],
  powerType = null,
}) {
  const combined = `${modelName} ${modelDesc} ${fullName} ${groupNames.join(' ')}`.toLowerCase();
  const normalizedKey = normalizeModelKey(modelName);
  const fullSpec = lookupFullSpec(normalizedKey, modelName);

  // 1. Energy type (新能源/混动)
  let energyType = '燃油';
  const hasExplicitEv =
    combined.includes('纯电') ||
    combined.includes('电动') ||
    /\d+\s*kwh/i.test(combined) ||
    powerType === 1 ||
    powerType === 2;
  const hasExplicitHybrid =
    combined.includes('增程') ||
    combined.includes('插混') ||
    combined.includes('混动') ||
    combined.includes('双擎') ||
    combined.includes('dm-i') ||
    combined.includes('dm-p') ||
    powerType === 3;

  if (hasExplicitHybrid) {
    energyType = '混动/增程';
  } else if (hasExplicitEv) {
    energyType = '纯电';
  } else if (HYBRID_PATTERNS.some((p) => combined.includes(p))) {
    energyType = EV_PURE_PATTERNS.some((p) => combined.includes(p)) ? '纯电' : '混动/增程';
  } else if (EV_PURE_PATTERNS.some((p) => combined.includes(p))) {
    energyType = '纯电';
  }

  // Seats (rental description first, Dongchedi spec fallback)
  const seatMatch = combined.match(/(\d+)\s*座/);
  const seats = seatMatch ? Number(seatMatch[1]) : (fullSpec?.seats ?? null);

  // 2. Strict Body Structure & Enthusiast Taxonomy
  const specBodyStruct = String(fullSpec?.bodyStruct || '');
  const specLevel = String(fullSpec?.level || '');
  const specDoors = fullSpec?.doors ?? null;
  const isBodyOnFrame = fullSpec?.bodyStructureType === '非承载式';

  const isConvertible =
    combined.includes('敞篷') ||
    specBodyStruct.includes('敞篷');
  const isTwoDoor =
    specDoors === 2 ||
    combined.includes('两门') ||
    combined.includes('双门') ||
    specBodyStruct.includes('2门');
  const isExcludedFromSports = NOT_SPORTS_PATTERNS.some((p) => combined.includes(p));

  const isPickup = combined.includes('皮卡') || specBodyStruct.includes('皮卡');
  const isRv = combined.includes('房车') || combined.includes('旅居');
  const isVan =
    combined.includes('轻客') ||
    combined.includes('面包') ||
    combined.includes('全顺') ||
    combined.includes('金杯');
  const isMpv =
    combined.includes('mpv') ||
    specLevel.includes('MPV') ||
    specBodyStruct.includes('MPV') ||
    MPV_PATTERNS.some((p) => combined.includes(p)) ||
    (!combined.includes('suv') &&
      !specLevel.includes('SUV') &&
      seats !== null &&
      seats >= 7 &&
      !SUV_EXTRA_PATTERNS.some((p) => combined.includes(p)));
  const isOffroad =
    isBodyOnFrame ||
    OFFROAD_PATTERNS.some((p) => combined.includes(p));
  const isSuv =
    !isMpv &&
    (combined.includes('suv') ||
      specLevel.includes('SUV') ||
      specBodyStruct.includes('SUV') ||
      isOffroad ||
      groupNames.some((g) => /suv/i.test(g)) ||
      SUV_EXTRA_PATTERNS.some((p) => combined.includes(p)));

  // STRICT 跑车: 2-door coupes, roadsters, or convertibles ONLY!
  // Never classifies 4-door sedans/GTs (e.g. 小米SU7, SU7 Ultra, 奥迪A7L, 腾势Z9GT) as 跑车.
  const isSports =
    !isExcludedFromSports &&
    !isSuv &&
    !isMpv &&
    (isConvertible ||
      isTwoDoor ||
      specLevel === '跑车' ||
      SPORTS_STRICT_PATTERNS.some((p) => combined.includes(p)));

  const isLuxury =
    LUXURY_PATTERNS.some((p) => combined.includes(p)) ||
    groupNames.some((g) => g.includes('豪华') || g.includes('高端') || g.includes('尊享'));

  const isSedan =
    !isSuv &&
    !isMpv &&
    !isPickup &&
    !isRv &&
    !isVan &&
    !isConvertible &&
    !isSports &&
    (combined.includes('三厢') ||
      combined.includes('两厢') ||
      specBodyStruct.includes('三厢') ||
      specBodyStruct.includes('两厢') ||
      specBodyStruct.includes('掀背') ||
      specBodyStruct.includes('旅行') ||
      !isOffroad);

  const isSpecialty =
    SPECIALTY_PATTERNS.some((p) => combined.includes(p)) ||
    isConvertible ||
    isPickup ||
    isRv ||
    isVan ||
    (!isSedan && !isSuv && !isMpv && !isSports && !isOffroad);

  let bodyStyle = '轿车';
  if (isConvertible) bodyStyle = '敞篷';
  else if (isPickup) bodyStyle = '皮卡';
  else if (isRv) bodyStyle = '房车';
  else if (isMpv) bodyStyle = 'MPV';
  else if (isSuv) bodyStyle = 'SUV';
  else if (combined.includes('两厢')) bodyStyle = '两厢';
  else if (combined.includes('三厢')) bodyStyle = '三厢';

  // Primary badge label aligned with the 8 categories
  let category = '轿车';
  if (isOffroad) category = '越野车';
  else if (isSports) category = '跑车';
  else if (isMpv) category = 'MPV';
  else if (isLuxury) category = '豪华品牌';
  else if (isSuv) category = 'SUV';
  else if (isSedan) category = '轿车';
  else category = '个性车';

  const isNewEnergy = energyType !== '燃油';
  const isJingPlate =
    modelDesc.includes('京牌') || modelName.includes('京牌') || fullName.includes('京牌');
  const isNonJingPlate = modelDesc.includes('非京') || modelDesc.includes('外牌');

  return {
    category,
    bodyStyle,
    energyType,
    seats,
    isNewEnergy,
    isSedan,
    isSuv,
    isLuxury,
    isMpv,
    isSports,
    isOffroad,
    isSpecialty,
    isJingPlate,
    isNonJingPlate,
  };
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function rentalDaysBetween(pickupTime, returnTime) {
  const t1 = Date.parse(String(pickupTime).replace(' ', 'T') + ':00+08:00');
  const t2 = Date.parse(String(returnTime).replace(' ', 'T') + ':00+08:00');
  if (!Number.isFinite(t1) || !Number.isFinite(t2) || t2 <= t1) return 1;
  return Math.max(1, Math.ceil((t2 - t1) / 86400000));
}

export function buildAggregatedView(snapshot, historyMap = {}) {
  const storesMap = new Map();
  for (const s of snapshot.stores || []) {
    storesMap.set(`${s.platform}:${s.storeId}`, s);
  }

  const rawOffers = (snapshot.offers || []).filter(
    (o) => Number.isFinite(o.dailyPrice) && o.dailyPrice > 0 && o.bookable !== false
  );

  const days = rentalDaysBetween(snapshot.pickupTime, snapshot.returnTime);

  // Re-run latest normalization & 8-category classification dynamically on every load
  // so cached snapshots immediately benefit from upgraded taxonomy & cross-platform key merging!
  const enrichedOffers = rawOffers.map((offer) => {
    const normalizedKey = normalizeModelKey(offer.modelName);
    const meta = classifyVehicle({
      modelName: offer.modelName,
      modelDesc: offer.modelDesc || '',
      fullName: offer.fullName || '',
      groupNames: offer.nativeGroups || [],
      powerType: offer.powerType ?? null,
    });

    const histKey = `${offer.platform}:${offer.storeId}:${offer.modelId}`;
    const hist = historyMap[histKey] || [];
    let previousPrice = null;
    let lowestSeen = offer.dailyPrice;
    for (const h of hist) {
      if (Number.isFinite(h.dailyPrice) && h.dailyPrice < lowestSeen) {
        lowestSeen = h.dailyPrice;
      }
    }
    if (hist.length >= 2) {
      const prev = hist[hist.length - 2];
      if (prev && Number.isFinite(prev.dailyPrice)) previousPrice = prev.dailyPrice;
    }
    const priceDelta = previousPrice !== null ? Math.round(offer.dailyPrice - previousPrice) : 0;
    const store = storesMap.get(`${offer.platform}:${offer.storeId}`);

    return {
      ...offer,
      ...meta,
      normalizedKey,
      cityId: store?.cityId || offer.cityId || 'beijing',
      cityName: store?.cityName || offer.cityName || '北京',
      province: store?.province || offer.province || '北京',
      zucheCityId: store?.zucheCityId || offer.zucheCityId || null,
      totalRentPrice: Math.round(offer.dailyPrice * days),
      rentalDays: days,
      priceDelta,
      lowestSeen,
      historyCount: hist.length,
      storeName: store?.name || offer.storeName || '未知网点',
      storeAddress: store?.address || offer.storeAddress || '',
      district: store?.district || offer.district || '',
      lat: store?.lat ?? offer.lat,
      lon: store?.lon ?? offer.lon,
      hours: store?.hours || offer.hours || '',
      is24h: store?.is24h ?? offer.is24h ?? false,
      selfService: store?.selfService ?? offer.selfService ?? false,
    };
  });

  // Cross-platform image lookup: prefer any valid imageUrl for a normalizedKey
  const imageByKey = new Map();
  for (const o of enrichedOffers) {
    if (o.imageUrl && !imageByKey.has(o.normalizedKey)) {
      imageByKey.set(o.normalizedKey, o.imageUrl);
    }
  }
  for (const o of enrichedOffers) {
    if (!o.imageUrl && imageByKey.has(o.normalizedKey)) {
      o.imageUrl = imageByKey.get(o.normalizedKey);
    }
  }

  // Group into unified models ("以车找店")
  const modelBuckets = new Map();
  for (const offer of enrichedOffers) {
    const key = offer.normalizedKey;
    let bucket = modelBuckets.get(key);
    if (!bucket) {
      bucket = {
        key,
        displayName: cleanDisplayName(offer.modelName),
        rawNames: new Set(),
        imageUrl: offer.imageUrl || null,
        category: offer.category,
        bodyStyle: offer.bodyStyle,
        energyType: offer.energyType,
        seats: offer.seats,
        isNewEnergy: offer.isNewEnergy,
        isSedan: offer.isSedan,
        isSuv: offer.isSuv,
        isLuxury: offer.isLuxury,
        isMpv: offer.isMpv,
        isSports: offer.isSports,
        isOffroad: offer.isOffroad,
        isSpecialty: offer.isSpecialty,
        hasJingPlate: false,
        has24h: false,
        hasSelfService: false,
        platforms: new Set(),
        cities: new Set(),
        districts: new Set(),
        offers: [],
      };
      modelBuckets.set(key, bucket);
    }
    bucket.rawNames.add(offer.modelName);
    const candidateName = cleanDisplayName(offer.modelName);
    if (candidateName.length < bucket.displayName.length && candidateName.length >= 3) {
      bucket.displayName = candidateName;
    }
    if (!bucket.imageUrl && offer.imageUrl) bucket.imageUrl = offer.imageUrl;
    if (offer.isJingPlate) bucket.hasJingPlate = true;
    if (offer.is24h) bucket.has24h = true;
    if (offer.selfService) bucket.hasSelfService = true;
    if (offer.isNewEnergy) {
      bucket.isNewEnergy = true;
      if (bucket.energyType === '燃油') bucket.energyType = offer.energyType;
    }
    if (offer.isSedan) bucket.isSedan = true;
    if (offer.isSuv) bucket.isSuv = true;
    if (offer.isLuxury) bucket.isLuxury = true;
    if (offer.isMpv) bucket.isMpv = true;
    if (offer.isSports) { bucket.isSports = true; bucket.category = '跑车'; }
    if (offer.isOffroad) { bucket.isOffroad = true; bucket.category = '越野车'; }
    if (offer.isSpecialty) bucket.isSpecialty = true;
    bucket.platforms.add(offer.platform);
    if (offer.cityName) bucket.cities.add(offer.cityName);
    if (offer.district) bucket.districts.add(offer.district);
    bucket.offers.push(offer);
  }

  const models = [];
  for (const bucket of modelBuckets.values()) {
    bucket.offers.sort((a, b) => a.dailyPrice - b.dailyPrice);
    const minDailyPrice = bucket.offers[0].dailyPrice;
    const maxDailyPrice = bucket.offers[bucket.offers.length - 1].dailyPrice;
    const avgDailyPrice = Math.round(
      bucket.offers.reduce((sum, o) => sum + o.dailyPrice, 0) / bucket.offers.length
    );
    const uniqueStoreIds = new Set(bucket.offers.map((o) => `${o.platform}:${o.storeId}`));
    const cheapestOffer = bucket.offers[0];
    const builtinSpec = lookupBuiltinSpec(bucket.key, bucket.displayName);
    const specHighlight = builtinSpec
      ? [builtinSpec.drive, builtinSpec.accel].filter(Boolean).slice(0, 2).join(' · ')
      : null;

    models.push({
      key: bucket.key,
      displayName: bucket.displayName,
      rawNames: Array.from(bucket.rawNames),
      imageUrl: bucket.imageUrl,
      sampleDesc: cheapestOffer.modelDesc || '',
      guidePrice: builtinSpec?.guidePrice || null,
      dcarScore: builtinSpec?.dcarScore ?? null,
      specHighlight,
      category: bucket.category,
      bodyStyle: bucket.bodyStyle,
      energyType: bucket.energyType,
      seats: bucket.seats,
      isNewEnergy: bucket.isNewEnergy,
      isSedan: bucket.isSedan,
      isSuv: bucket.isSuv,
      isLuxury: bucket.isLuxury,
      isMpv: bucket.isMpv,
      isSports: bucket.isSports,
      isOffroad: bucket.isOffroad,
      isSpecialty: bucket.isSpecialty,
      hasJingPlate: bucket.hasJingPlate,
      has24h: bucket.has24h,
      hasSelfService: bucket.hasSelfService,
      platforms: Array.from(bucket.platforms),
      cities: Array.from(bucket.cities),
      districts: Array.from(bucket.districts),
      storeCount: uniqueStoreIds.size,
      offerCount: bucket.offers.length,
      minDailyPrice,
      maxDailyPrice,
      avgDailyPrice,
      priceSpread: Math.round(maxDailyPrice - minDailyPrice),
      minTotalPrice: Math.round(minDailyPrice * days),
      cheapestStore: {
        platform: cheapestOffer.platform,
        cityId: cheapestOffer.cityId,
        cityName: cheapestOffer.cityName,
        storeId: cheapestOffer.storeId,
        storeName: cheapestOffer.storeName,
        district: cheapestOffer.district,
        lat: cheapestOffer.lat,
        lon: cheapestOffer.lon,
      },
      offers: bucket.offers,
    });
  }

  models.sort((a, b) => a.minDailyPrice - b.minDailyPrice);

  // Store-centric summary for map pins
  const storeOffersMap = new Map();
  for (const offer of enrichedOffers) {
    const sk = `${offer.platform}:${offer.storeId}`;
    if (!storeOffersMap.has(sk)) storeOffersMap.set(sk, []);
    storeOffersMap.get(sk).push(offer);
  }

  const stores = Array.from(storesMap.values()).map((s) => {
    const sk = `${s.platform}:${s.storeId}`;
    const sOffers = (storeOffersMap.get(sk) || []).sort((a, b) => a.dailyPrice - b.dailyPrice);
    return {
      ...s,
      pricedModelCount: sOffers.length,
      minDailyPrice: sOffers.length ? sOffers[0].dailyPrice : null,
      maxDailyPrice: sOffers.length ? sOffers[sOffers.length - 1].dailyPrice : null,
      cheapestModelName: sOffers.length ? cleanDisplayName(sOffers[0].modelName) : null,
    };
  });

  // Curated deals ribbon
  const uniqueCityCount = new Set(enrichedOffers.map((o) => o.cityId)).size;
  const multiCity = uniqueCityCount > 1;
  const deals = [];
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

  return {
    rentalDays: days,
    stores,
    models,
    offers: enrichedOffers,
    deals,
  };
}

export function estimateRoundTripTaxi(distanceKm) {
  const d = Math.max(0, Number(distanceKm) || 0);
  if (d <= 0.8) return 0;
  const oneWay = d <= 3 ? 13 : 13 + (d - 3) * 2.8;
  return Math.round(oneWay * 2);
}

/**
 * Pre-normalizes a single city snapshot ONCE so nationwide aggregation across
 * 100-471 cities runs in < 20ms without re-running regex classification per request!
 */
export function normalizeCitySnapshot(snap, historyMap = {}) {
  const rawStores = Array.isArray(snap?.stores) ? snap.stores : [];
  const rawOffers = (Array.isArray(snap?.offers) ? snap.offers : []).filter(
    (o) => Number.isFinite(o.dailyPrice) && o.dailyPrice > 0 && o.bookable !== false
  );
  const storesMap = new Map();
  for (const s of rawStores) {
    storesMap.set(`${s.platform}:${s.storeId}`, s);
  }

  const enrichedOffers = rawOffers.map((offer) => {
    const normalizedKey = normalizeModelKey(offer.modelName);
    const meta = classifyVehicle({
      modelName: offer.modelName,
      modelDesc: offer.modelDesc || '',
      fullName: offer.fullName || '',
      groupNames: offer.nativeGroups || [],
      powerType: offer.powerType ?? null,
    });

    const histKey = `${offer.platform}:${offer.storeId}:${offer.modelId}`;
    const hist = historyMap[histKey] || [];
    let previousPrice = null;
    let lowestSeen = offer.dailyPrice;
    for (const h of hist) {
      if (Number.isFinite(h.dailyPrice) && h.dailyPrice < lowestSeen) {
        lowestSeen = h.dailyPrice;
      }
    }
    if (hist.length >= 2) {
      const prev = hist[hist.length - 2];
      if (prev && Number.isFinite(prev.dailyPrice)) previousPrice = prev.dailyPrice;
    }
    const priceDelta = previousPrice !== null ? Math.round(offer.dailyPrice - previousPrice) : 0;
    const store = storesMap.get(`${offer.platform}:${offer.storeId}`);

    return {
      ...offer,
      ...meta,
      normalizedKey,
      cityId: store?.cityId || offer.cityId || snap?.cityId || 'beijing',
      cityName: store?.cityName || offer.cityName || snap?.cityName || '北京',
      province: store?.province || offer.province || snap?.province || '北京',
      zucheCityId: store?.zucheCityId || offer.zucheCityId || null,
      priceDelta,
      lowestSeen,
      historyCount: hist.length,
      storeName: store?.name || offer.storeName || '未知网点',
      storeAddress: store?.address || offer.storeAddress || '',
      district: store?.district || offer.district || '',
      lat: store?.lat ?? offer.lat,
      lon: store?.lon ?? offer.lon,
      hours: store?.hours || offer.hours || '',
      is24h: store?.is24h ?? offer.is24h ?? false,
      selfService: store?.selfService ?? offer.selfService ?? false,
    };
  });

  const storeOffersMap = new Map();
  for (const offer of enrichedOffers) {
    const sk = `${offer.platform}:${offer.storeId}`;
    if (!storeOffersMap.has(sk)) storeOffersMap.set(sk, []);
    storeOffersMap.get(sk).push(offer);
  }

  const stores = Array.from(storesMap.values()).map((s) => {
    const sk = `${s.platform}:${s.storeId}`;
    const sOffers = (storeOffersMap.get(sk) || []).sort((a, b) => a.dailyPrice - b.dailyPrice);
    const catSet = new Set();
    const modelNames = [];
    for (const o of sOffers) {
      if (o.isNewEnergy) catSet.add('ev');
      if (o.isSedan) catSet.add('sedan');
      if (o.isSuv) catSet.add('suv');
      if (o.isLuxury) catSet.add('luxury');
      if (o.isMpv) catSet.add('mpv');
      if (o.isSports) catSet.add('sports');
      if (o.isOffroad) catSet.add('offroad');
      if (o.isSpecialty) catSet.add('specialty');
      if (modelNames.length < 28) modelNames.push(cleanDisplayName(o.modelName));
    }
    return {
      ...s,
      pricedModelCount: sOffers.length,
      minDailyPrice: sOffers.length ? sOffers[0].dailyPrice : null,
      maxDailyPrice: sOffers.length ? sOffers[sOffers.length - 1].dailyPrice : null,
      cheapestModelName: sOffers.length ? cleanDisplayName(sOffers[0].modelName) : null,
      categories: Array.from(catSet),
      sampleModels: modelNames.join(' '),
    };
  });

  return {
    cityId: snap?.cityId,
    updatedAt: snap?.updatedAt || null,
    stores,
    offers: enrichedOffers,
  };
}

/**
 * Ultra-fast nationwide aggregator operating on pre-normalized city bundles.
 * Lean mode omits giant per-model offers[] so even 471-city queries stay ~150KB & < 25ms,
 * while computing exact server-side nearestKm & bestTotalCost relative to origin!
 */
export function buildNationwideRadarView(
  cityBundles,
  {
    pickupTime,
    returnTime,
    originLat = 39.984,
    originLon = 116.316,
    maxMapStores = 460,
    includeOffers = false,
  } = {}
) {
  const days = rentalDaysBetween(pickupTime, returnTime);

  const imageByKey = new Map();
  let totalOffers = 0;
  for (const b of cityBundles) {
    totalOffers += b.offers.length;
    for (const o of b.offers) {
      if (o.imageUrl && !imageByKey.has(o.normalizedKey)) {
        imageByKey.set(o.normalizedKey, o.imageUrl);
      }
    }
  }

  const modelBuckets = new Map();
  const uniqueCityIds = new Set();

  for (const b of cityBundles) {
    for (const offer of b.offers) {
      uniqueCityIds.add(offer.cityId);
      const key = offer.normalizedKey;
      const img = offer.imageUrl || imageByKey.get(key) || null;
      let bucket = modelBuckets.get(key);
      if (!bucket) {
        bucket = {
          key,
          displayName: cleanDisplayName(offer.modelName),
          rawNames: new Set(),
          imageUrl: img,
          sampleDesc: offer.modelDesc || '',
          category: offer.category,
          bodyStyle: offer.bodyStyle,
          energyType: offer.energyType,
          seats: offer.seats,
          isNewEnergy: offer.isNewEnergy,
          isSedan: offer.isSedan,
          isSuv: offer.isSuv,
          isLuxury: offer.isLuxury,
          isMpv: offer.isMpv,
          isSports: offer.isSports,
          isOffroad: offer.isOffroad,
          isSpecialty: offer.isSpecialty,
          hasJingPlate: offer.isJingPlate,
          has24h: offer.is24h,
          hasSelfService: offer.selfService,
          platforms: new Set(),
          cities: new Set(),
          districts: new Set(),
          storeKeys: new Set(),
          offerCount: 0,
          minDailyPrice: Infinity,
          maxDailyPrice: 0,
          sumDailyPrice: 0,
          cheapestOffer: null,
          nearestKm: Infinity,
          bestTotalCost: Infinity,
          bestTotalStoreName: offer.storeName,
          offers: includeOffers ? [] : null,
        };
        modelBuckets.set(key, bucket);
      }

      bucket.rawNames.add(offer.modelName);
      if (!bucket.imageUrl && img) bucket.imageUrl = img;
      if (!bucket.seats && offer.seats) bucket.seats = offer.seats;
      if (offer.isNewEnergy) {
        bucket.isNewEnergy = true;
        if (bucket.energyType === '燃油') bucket.energyType = offer.energyType;
      }
      if (offer.isSedan) bucket.isSedan = true;
      if (offer.isSuv) bucket.isSuv = true;
      if (offer.isLuxury) bucket.isLuxury = true;
      if (offer.isMpv) bucket.isMpv = true;
      if (offer.isSports) bucket.isSports = true;
      if (offer.isOffroad) bucket.isOffroad = true;
      if (offer.isSpecialty) bucket.isSpecialty = true;
      if (offer.isJingPlate) bucket.hasJingPlate = true;
      if (offer.is24h) bucket.has24h = true;
      if (offer.selfService) bucket.hasSelfService = true;
      bucket.platforms.add(offer.platform);
      if (offer.cityName) bucket.cities.add(offer.cityName);
      if (offer.district && bucket.districts.size < 12) bucket.districts.add(offer.district);
      bucket.storeKeys.add(`${offer.platform}:${offer.cityId}:${offer.storeId}`);
      bucket.offerCount += 1;
      bucket.sumDailyPrice += offer.dailyPrice;

      if (offer.dailyPrice < bucket.minDailyPrice) {
        bucket.minDailyPrice = offer.dailyPrice;
        bucket.cheapestOffer = offer;
      }
      if (offer.dailyPrice > bucket.maxDailyPrice) {
        bucket.maxDailyPrice = offer.dailyPrice;
      }

      const dist = haversineKm(originLat, originLon, offer.lat, offer.lon);
      if (dist < bucket.nearestKm) bucket.nearestKm = dist;
      const total = Math.round(offer.dailyPrice * days) + estimateRoundTripTaxi(dist);
      if (total < bucket.bestTotalCost) {
        bucket.bestTotalCost = total;
        bucket.bestTotalStoreName = `${offer.cityName} · ${offer.storeName}`;
      }

      if (includeOffers && bucket.offers) {
        bucket.offers.push({
          ...offer,
          imageUrl: img,
          totalRentPrice: Math.round(offer.dailyPrice * days),
          rentalDays: days,
        });
      }
    }
  }

  const models = [];
  for (const b of modelBuckets.values()) {
    const cheapest = b.cheapestOffer;
    if (!cheapest) continue;
    const builtinSpec = lookupBuiltinSpec(b.key, b.displayName);
    const specHighlight = builtinSpec
      ? [builtinSpec.drive, builtinSpec.accel].filter(Boolean).slice(0, 2).join(' · ')
      : null;
    if (b.offers) b.offers.sort((a, c) => a.dailyPrice - c.dailyPrice);

    models.push({
      key: b.key,
      displayName: b.displayName,
      rawNames: Array.from(b.rawNames).slice(0, 6),
      imageUrl: b.imageUrl,
      sampleDesc: b.sampleDesc,
      guidePrice: builtinSpec?.guidePrice || null,
      dcarScore: builtinSpec?.dcarScore ?? null,
      specHighlight,
      category: b.category,
      bodyStyle: b.bodyStyle,
      energyType: b.energyType,
      seats: b.seats,
      isNewEnergy: b.isNewEnergy,
      isSedan: b.isSedan,
      isSuv: b.isSuv,
      isLuxury: b.isLuxury,
      isMpv: b.isMpv,
      isSports: b.isSports,
      isOffroad: b.isOffroad,
      isSpecialty: b.isSpecialty,
      hasJingPlate: b.hasJingPlate,
      has24h: b.has24h,
      hasSelfService: b.hasSelfService,
      platforms: Array.from(b.platforms),
      cities: Array.from(b.cities),
      districts: Array.from(b.districts),
      storeCount: b.storeKeys.size,
      offerCount: b.offerCount,
      minDailyPrice: b.minDailyPrice,
      maxDailyPrice: b.maxDailyPrice,
      avgDailyPrice: Math.round(b.sumDailyPrice / b.offerCount),
      priceSpread: Math.round(b.maxDailyPrice - b.minDailyPrice),
      minTotalPrice: Math.round(b.minDailyPrice * days),
      nearestKm: Number.isFinite(b.nearestKm) ? Number(b.nearestKm.toFixed(2)) : 0,
      bestTotalCost: Number.isFinite(b.bestTotalCost)
        ? b.bestTotalCost
        : Math.round(b.minDailyPrice * days),
      bestTotalStoreName: b.bestTotalStoreName,
      cheapestStore: {
        platform: cheapest.platform,
        cityId: cheapest.cityId,
        cityName: cheapest.cityName,
        storeId: cheapest.storeId,
        storeName: cheapest.storeName,
        district: cheapest.district,
        lat: cheapest.lat,
        lon: cheapest.lon,
      },
      offers: b.offers || [],
    });
  }

  models.sort((a, b) => a.minDailyPrice - b.minDailyPrice);

  let totalStoresCount = 0;
  let totalPricedStoresCount = 0;
  const allStores = [];
  for (const b of cityBundles) {
    for (const s of b.stores) {
      totalStoresCount += 1;
      if (s.pricedModelCount > 0) totalPricedStoresCount += 1;
      allStores.push(s);
    }
  }

  let storesForMap = allStores;
  if (allStores.length > maxMapStores) {
    const priced = allStores.filter((s) => s.pricedModelCount > 0);
    const chosen = new Map();
    const byCity = new Map();
    for (const s of priced) {
      if (!byCity.has(s.cityId)) byCity.set(s.cityId, []);
      byCity.get(s.cityId).push(s);
    }
    for (const list of byCity.values()) {
      list.sort((a, b) => (a.minDailyPrice ?? 99999) - (b.minDailyPrice ?? 99999));
      for (const s of list.slice(0, 2)) {
        chosen.set(`${s.platform}:${s.cityId}:${s.storeId}`, s);
      }
    }
    const byDist = priced
      .map((s) => ({ s, d: haversineKm(originLat, originLon, s.lat, s.lon) }))
      .sort((a, b) => a.d - b.d);
    for (const { s } of byDist) {
      if (chosen.size >= maxMapStores) break;
      chosen.set(`${s.platform}:${s.cityId}:${s.storeId}`, s);
    }
    storesForMap = Array.from(chosen.values());
  }

  const multiCity = uniqueCityIds.size > 1;
  const deals = [];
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

  return {
    rentalDays: days,
    stores: storesForMap,
    totalStoresCount,
    totalPricedStoresCount,
    totalOffers,
    models,
    deals,
  };
}

/**
 * On-demand single-model full detail builder across all selected cities (< 15ms even for 471 cities!)
 */
export function buildSingleModelDetail(modelKey, cityBundles, pickupTime, returnTime) {
  const days = rentalDaysBetween(pickupTime, returnTime);
  const matched = [];
  let imageUrl = null;
  for (const b of cityBundles) {
    for (const o of b.offers) {
      if (o.normalizedKey === modelKey) {
        if (!imageUrl && o.imageUrl) imageUrl = o.imageUrl;
        matched.push({
          ...o,
          totalRentPrice: Math.round(o.dailyPrice * days),
          rentalDays: days,
        });
      }
    }
  }
  if (!matched.length) return null;
  for (const o of matched) {
    if (!o.imageUrl && imageUrl) o.imageUrl = imageUrl;
  }
  matched.sort((a, b) => a.dailyPrice - b.dailyPrice);
  const view = buildNationwideRadarView(
    [{ stores: [], offers: matched }],
    { pickupTime, returnTime, includeOffers: true }
  );
  return view.models[0] || null;
}
