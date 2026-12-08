# CarRentalRadar (途觅 · TuMi)

Personal, local-only multi-region car rental showroom and cross-city price radar aggregating **神州租车 (CAR Inc.)** and **一嗨租车 (eHi)** with model-first ("以车找店") reverse search, cross-store & cross-city arbitrage visibility, total-cost estimation, Dongchedi 3D specs integration, and interactive map exploration.

## Architecture

- `server/`: Node.js (v22+) ESM backend on port `3890`
  - `regions.mjs` & `china-cities.json`: Nationwide Country → MacroRegion → Province → City registry covering **471 official cities across all 31 provinces of China** (121 with official eHi `cityId`s) and curated regional presets (`全国`, `热门 24 城`, `京津冀`, `长三角`, `大湾区`, `川渝`, `自驾圣地`)
  - `scheduler.mjs`: Invisible tiered background sync queue (Priority 0 foreground preemption, Priority 1 silent 63-city core warmup, Priority 2 polite long-tail trickle) with adaptive pacing
  - `zuche.mjs` & `zuche-auth.mjs`: Multi-city `www.zuche.com` gateway collector with farthest-point automatic hub selection + optional isolated local Chrome CDP login (`data/zuche-chrome-profile`) for member pricing & payable quote confirmation (`/action/carrctapi/order/confirmOrderInfo/v4`)
  - `ehi.mjs`: Isolated local Chrome CDP bridge (`data/ehi-chrome-profile`) so the user can sign in to their own eHi account normally and pull live multi-city stores & quotes with official car images
  - `geo.mjs`: 3-tier location backend (China-direct IP geolocation via `whois.pconline.com.cn` with global fallback + live Nominatim place search with WGS-84 → GCJ-02 conversion)
  - `specs.mjs`: Vehicle reference specs cache (`data/car-specs.json`) + Dongchedi 3D/VR viewer URL resolver
  - `normalize.mjs`: Cross-platform model normalization, 8-category multi-label vehicle taxonomy, and multi-city aggregation
  - `store.mjs`: Per-city independent JSON snapshots (`data/cities/<cityId>.json`) and price history (`data/price-history.json`)
- `src/`: React + TypeScript + Tailwind CSS v4 + Leaflet frontend styled with Apple Quiet Luxury / Liquid Glass showroom design (Vite dev server on port `5178`, proxying `/api` to `3890`)

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:5178`.
