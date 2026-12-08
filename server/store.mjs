import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(__dirname, '../data');
const CITIES_DIR = path.join(DATA_DIR, 'cities');
const LEGACY_SNAPSHOT = path.join(DATA_DIR, 'snapshot.json');
const HISTORY_FILE = path.join(DATA_DIR, 'price-history.json');
const SPECS_FILE = path.join(DATA_DIR, 'car-specs.json');

function ensureDirs() {
  fs.mkdirSync(CITIES_DIR, { recursive: true });
}

export function loadCitySnapshot(cityId) {
  ensureDirs();
  const file = path.join(CITIES_DIR, `${cityId}.json`);
  try {
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf-8'));
    }
    // Seamless one-time migration from legacy Beijing snapshot.json
    if (cityId === 'beijing' && fs.existsSync(LEGACY_SNAPSHOT)) {
      const legacy = JSON.parse(fs.readFileSync(LEGACY_SNAPSHOT, 'utf-8'));
      const migrated = {
        cityId: 'beijing',
        cityName: '北京',
        province: '北京',
        pickupTime: legacy.pickupTime,
        returnTime: legacy.returnTime,
        updatedAt: legacy.updatedAt,
        stores: (legacy.stores || []).map((s) => ({
          ...s,
          cityId: s.cityId || 'beijing',
          cityName: s.cityName || '北京',
          province: s.province || '北京',
        })),
        offers: (legacy.offers || []).map((o) => ({
          ...o,
          cityId: o.cityId || 'beijing',
          cityName: o.cityName || '北京',
          province: o.province || '北京',
        })),
        platforms: legacy.platforms || {},
      };
      saveCitySnapshot('beijing', migrated);
      return migrated;
    }
  } catch {}
  return null;
}

export function saveCitySnapshot(cityId, snapshot) {
  ensureDirs();
  const file = path.join(CITIES_DIR, `${cityId}.json`);
  fs.writeFileSync(file, JSON.stringify(snapshot, null, 2), 'utf-8');
}

export function loadAllCitySnapshots() {
  ensureDirs();
  const map = new Map();
  // Ensure legacy migration runs if needed
  const bj = loadCitySnapshot('beijing');
  if (bj) map.set('beijing', bj);

  for (const name of fs.readdirSync(CITIES_DIR)) {
    if (!name.endsWith('.json')) continue;
    const id = name.slice(0, -5);
    if (map.has(id)) continue;
    const snap = loadCitySnapshot(id);
    if (snap) map.set(id, snap);
  }
  return map;
}

export function loadHistory() {
  try {
    if (!fs.existsSync(HISTORY_FILE)) return {};
    return JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

export function appendHistory(offers, timestampIso) {
  ensureDirs();
  const history = loadHistory();
  for (const offer of offers) {
    if (!Number.isFinite(offer.dailyPrice) || offer.dailyPrice <= 0) continue;
    const key = `${offer.platform}:${offer.storeId}:${offer.modelId}`;
    const list = history[key] || [];
    const last = list[list.length - 1];
    const shouldAppend =
      !last ||
      last.dailyPrice !== offer.dailyPrice ||
      Date.now() - Date.parse(last.ts) > 30 * 60 * 1000;
    if (shouldAppend) {
      list.push({ ts: timestampIso, dailyPrice: offer.dailyPrice });
      history[key] = list.slice(-40);
    }
  }
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(history), 'utf-8');
  return history;
}

export function loadSpecsCache() {
  try {
    if (!fs.existsSync(SPECS_FILE)) return {};
    return JSON.parse(fs.readFileSync(SPECS_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

export function saveSpecsCache(cache) {
  ensureDirs();
  fs.writeFileSync(SPECS_FILE, JSON.stringify(cache, null, 2), 'utf-8');
}
