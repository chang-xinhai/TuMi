// Offline-instant Dongchedi (懂车帝) structured vehicle specs repository
// Backed by pre-crawled server/specs-db.json (179+ models, 0ms runtime lookup)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSpecsCache, saveSpecsCache } from './store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SPECS_DB_PATH = path.resolve(__dirname, './specs-db.json');

let SPECS_DB = {};
try {
  if (fs.existsSync(SPECS_DB_PATH)) {
    const raw = JSON.parse(fs.readFileSync(SPECS_DB_PATH, 'utf8'));
    SPECS_DB = raw?.models || {};
    console.log(`[TuMi Specs] Loaded ${Object.keys(SPECS_DB).length} pre-crawled Dongchedi vehicle specs.`);
  }
} catch (err) {
  console.warn('[TuMi Specs] Failed to load specs-db.json:', err.message);
}

let specsCache = loadSpecsCache();

function normKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\s\-_·・()（）]+/g, '')
    .replace(/(?:京牌|沪牌|粤牌|新能源|四驱|两驱|五座版|六座版|七座版|尊享版|豪华版|陆尚)$/g, '')
    .trim();
}

/**
 * Instant 0ms lookup against the pre-crawled Dongchedi specs database.
 * Returns the full structured record (summary, sections, trims, seriesId, doors, bodyStructureType, dcarScore).
 */
export function lookupFullSpec(normalizedKey, displayName = '') {
  const candidates = [
    String(normalizedKey || '').toLowerCase().trim(),
    normKey(normalizedKey),
    String(displayName || '').toLowerCase().replace(/\s+/g, '').trim(),
    normKey(displayName),
  ].filter(Boolean);

  for (const c of candidates) {
    if (SPECS_DB[c]) return SPECS_DB[c];
  }

  // Fallback fuzzy prefix match (longest key wins to avoid e.g. '宝马5系' stealing '宝马5系新能源')
  let best = null;
  let bestLen = 0;
  for (const [bk, val] of Object.entries(SPECS_DB)) {
    if (bk.length < 3) continue;
    for (const c of candidates) {
      if (c.length < 3) continue;
      if ((c.startsWith(bk) || bk.startsWith(c)) && bk.length > bestLen) {
        best = val;
        bestLen = bk.length;
      }
    }
  }
  return best;
}

/**
 * Summary-only helper used by normalize.mjs to attach guidePrice & specHighlight to every showroom card.
 */
export function lookupBuiltinSpec(normalizedKey, displayName = '') {
  const full = lookupFullSpec(normalizedKey, displayName);
  return full?.summary || null;
}

/**
 * Formats a full Dongchedi record into the unified /api/specs response shape.
 */
function formatSpecResponse(key, cleanName, record) {
  const searchUrl = `https://www.dongchedi.com/search?keyword=${encodeURIComponent(cleanName)}`;
  if (!record) {
    return {
      key,
      displayName: cleanName,
      seriesId: null,
      seriesName: cleanName,
      brandName: '',
      subBrandName: '',
      trimName: '',
      dcarScore: null,
      level: '',
      energy: '',
      bodyStruct: '',
      doors: null,
      seats: null,
      bodyStructureType: '',
      dongchediUrl: searchUrl,
      dongchedi3DUrl: searchUrl,
      dongchediSearchUrl: searchUrl,
      specs: null,
      trims: [],
      sections: [],
      source: 'fallback',
    };
  }

  return {
    key,
    displayName: cleanName || record.seriesName,
    seriesId: record.seriesId || null,
    seriesName: record.seriesName || cleanName,
    brandName: record.brandName || '',
    subBrandName: record.subBrandName || '',
    trimName: record.trimName || '',
    dcarScore: record.dcarScore ?? null,
    officialPrice: record.officialPrice || record.summary?.guidePrice || '',
    dealerPrice: record.dealerPrice || record.summary?.dealerPrice || '',
    level: record.level || '',
    energy: record.energy || '',
    bodyStruct: record.bodyStruct || '',
    doors: record.doors ?? null,
    seats: record.seats ?? null,
    bodyStructureType: record.bodyStructureType || '',
    dongchediUrl: record.dongchediUrl || (record.seriesId ? `https://www.dongchedi.com/auto/series/${record.seriesId}` : searchUrl),
    dongchedi3DUrl: record.dongchedi3DUrl || (record.seriesId ? `https://www.dongchedi.com/auto/series/${record.seriesId}` : searchUrl),
    dongchediParamUrl: record.dongchediParamUrl || record.dongchediUrl || searchUrl,
    dongchediSearchUrl: searchUrl,
    specs: record.summary || null,
    trims: Array.isArray(record.trims) ? record.trims : [],
    sections: Array.isArray(record.sections) ? record.sections : [],
    source: 'dongchedi-db',
  };
}

export async function resolveCarSpecs(normalizedKey, displayName) {
  const key = String(normalizedKey || displayName || '').toLowerCase().trim();
  const cleanName = String(displayName || normalizedKey || '').trim();

  // 1. Instant 0ms hit from pre-crawled Dongchedi specs database
  const dbRecord = lookupFullSpec(key, cleanName);
  if (dbRecord) {
    return formatSpecResponse(key, cleanName, dbRecord);
  }

  // 2. Runtime cache fallback for any future newly-introduced rental model
  if (specsCache[key] && specsCache[key].sections?.length) {
    return specsCache[key];
  }

  const entry = formatSpecResponse(key, cleanName, null);
  specsCache[key] = entry;
  saveSpecsCache(specsCache);
  return entry;
}

export function resolveBatchCarSpecs(keys = []) {
  const out = {};
  for (const rawKey of keys.slice(0, 8)) {
    const k = String(rawKey || '').toLowerCase().trim();
    if (!k) continue;
    const record = lookupFullSpec(k, k);
    out[k] = formatSpecResponse(k, record?.seriesName || k, record);
  }
  return out;
}
