// Invisible Tiered Nationwide Sync Scheduler
// - Priority 0: Immediate preemption for cities actively requested by the user
// - Priority 1: Silent background pre-warming of China's 63 core Tier-1 & Tier-2 cities
// - Priority 2: Gentle long-tail trickle when user selects large provinces or "全国"
// Polite concurrency + jitter ensures smooth nationwide discovery without tripping rate limits.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STALE_MS = 4 * 60 * 60 * 1000; // 4 hours considered fresh for silent warmup

export function createNationwideScheduler({
  citiesById,
  coreCityIds,
  getCitySnapshot,
  syncSingleCityZuche,
}) {
  // priority queues (ordered Sets so deduplication is O(1) and order preserved)
  const p0 = new Set(); // Immediate user-requested cities
  const p1 = new Set(); // Silent core Tier-1/Tier-2 background warmup
  const p2 = new Set(); // Silent long-tail nationwide trickle
  const inFlight = new Set();
  const recentErrors = new Map(); // cityId -> lastFailTs (backoff 5min on error)

  let activeWorkers = 0;
  let desiredConcurrency = 2;
  let running = false;

  const isFresh = (cityId, force = false) => {
    if (force) return false;
    const snap = getCitySnapshot(cityId);
    if (!snap || !snap.offers || snap.offers.length === 0 || !snap.updatedAt) return false;
    const age = Date.now() - new Date(snap.updatedAt).getTime();
    return Number.isFinite(age) && age < STALE_MS;
  };

  const isInBackoff = (cityId) => {
    const ts = recentErrors.get(cityId);
    return ts ? Date.now() - ts < 5 * 60 * 1000 : false;
  };

  function popNext() {
    for (const [prio, q] of [
      [0, p0],
      [1, p1],
      [2, p2],
    ]) {
      for (const id of q) {
        q.delete(id);
        if (!inFlight.has(id) && citiesById.has(id)) {
          return { cityId: id, priority: prio };
        }
      }
    }
    return null;
  }

  async function workerLoop() {
    activeWorkers += 1;
    try {
      while (true) {
        const job = popNext();
        if (!job) break;
        const { cityId, priority } = job;
        inFlight.add(cityId);
        try {
          await syncSingleCityZuche(cityId);
          recentErrors.delete(cityId);
        } catch {
          recentErrors.set(cityId, Date.now());
        } finally {
          inFlight.delete(cityId);
        }

        // Polite adaptive pacing: fast for P0 user clicks, gentle for silent background warmup
        const delayMs =
          priority === 0
            ? 140 + Math.floor(Math.random() * 140)
            : priority === 1
              ? 360 + Math.floor(Math.random() * 280)
              : 520 + Math.floor(Math.random() * 380);
        await sleep(delayMs);

        // Trim extra workers when only silent background jobs remain
        if (p0.size === 0 && activeWorkers > 2) break;
      }
    } finally {
      activeWorkers -= 1;
      if (activeWorkers === 0) running = false;
    }
  }

  function pump() {
    desiredConcurrency = p0.size > 0 ? 3 : 2;
    while (activeWorkers < desiredConcurrency && p0.size + p1.size + p2.size > 0) {
      running = true;
      workerLoop();
    }
  }

  /**
   * Silently ensures all cities in the user's current view are warm.
   * - Small/medium selections (<= 24 cities): enqueue unsynced into Priority 0 immediately
   * - Huge selections (e.g. 全国 471 cities): enqueue top Tier-1/2 unsynced into P0,
   *   and trickle remaining Tier-3 unsynced gently in P2 so user never waits or feels lag!
   */
  function ensureSelectedCities(cityIds, { force = false } = {}) {
    const unsynced = [];
    for (const id of cityIds) {
      if (!citiesById.has(id)) continue;
      if (!force && (isFresh(id, false) || isInBackoff(id))) continue;
      if (inFlight.has(id)) continue;
      unsynced.push(id);
    }
    if (!unsynced.length) return 0;

    // Sort by tier so major cities land first
    unsynced.sort((a, b) => {
      const ca = citiesById.get(a);
      const cb = citiesById.get(b);
      return (ca?.tier || 3) - (cb?.tier || 3);
    });

    if (unsynced.length <= 24) {
      for (const id of unsynced) {
        p1.delete(id);
        p2.delete(id);
        p0.add(id);
      }
    } else {
      // Large province or 全国: fast-track first 16 highest-tier cities into P0, trickle rest in P2
      const fastBatch = unsynced.slice(0, 16);
      const trickleBatch = unsynced.slice(16);
      for (const id of fastBatch) {
        p1.delete(id);
        p2.delete(id);
        p0.add(id);
      }
      // Replace stale P2 trickle with current selection's long tail
      p2.clear();
      for (const id of trickleBatch) {
        if (!p0.has(id) && !p1.has(id)) p2.add(id);
      }
    }

    pump();
    return unsynced.length;
  }

  /**
   * Kicks off silent background warmup of China's 63 core cities (all provincial capitals
   * + major self-drive hubs) right after server boot, yielding automatically to user clicks.
   */
  function startCoreWarmup() {
    for (const id of coreCityIds) {
      if (!isFresh(id, false) && !p0.has(id) && !inFlight.has(id)) {
        p1.add(id);
      }
    }
    if (p1.size > 0) {
      console.log(`[TuMi Scheduler] Silent background warmup queued for ${p1.size} core cities`);
      pump();
    }
  }

  function getStatus(selectedIds = []) {
    let syncingSelected = 0;
    for (const id of selectedIds) {
      if (inFlight.has(id) || p0.has(id)) syncingSelected += 1;
    }
    return {
      running,
      activeWorkers,
      p0Count: p0.size,
      p1Count: p1.size,
      p2Count: p2.size,
      inFlightCount: inFlight.size,
      syncingSelected,
    };
  }

  return {
    ensureSelectedCities,
    startCoreWarmup,
    getStatus,
  };
}
