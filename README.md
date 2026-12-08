# 途觅 · TuMi — Real-Time Multi-Region Car Rental Gallery

> **Drive Beyond.** · 实时车库 · 即刻启程

A personal, local-only real-time car rental showroom, cross-city price radar, and Apple Maps–style spatial explorer aggregating **神州租车 (CAR Inc.)** and **一嗨租车 (eHi)**.

## Highlights

- **Grand Touring Architectural UI** — Frameless editorial top bar, sweeping calligraphic hero signature (`Drive Beyond.`), smoked obsidian architectural glass search bar with warm ivory controls, 4-column dark-obsidian curated spotlight, 4-column warm mineral-limestone showroom grid, and full-bleed map mode with floating frosted inspector sidebar.
- **Model-First Reverse Search ("以车找店")** — Pick the exact car you want (`小米YU7`, `宝马3系`, `坦克300`, `极氪009`, etc.) and compare every live store price, distance, round-trip taxi cost, and cross-store arbitrage spread across multiple cities at once.
- **Scalable Multi-Region Architecture** — Country → Province → City registry (`server/regions.mjs`) with independent per-city snapshots (`data/cities/<cityId>.json`). Pilot covers **Beijing, Tianjin, and 11 Hebei cities (13 cities total)** with single-select, multi-select, province-select, and select-all.
- **Local Isolated Account Bridge** — Optional sign-in via isolated local Chrome profiles (`data/zuche-chrome-profile`, `data/ehi-chrome-profile`, gitignored) to pull real member prices and Shenzhou official confirmed payable totals (`/action/carrctapi/order/confirmOrderInfo/v4`). Zero credentials or cookies leave your machine.
- **3-Tier Smart Geolocation** — Fast browser geolocation with automatic China-direct IP location fallback (`whois.pconline.com.cn`) + live Chinese/global address search with WGS-84 ↔ GCJ-02 conversion.
- **Specs & Dongchedi 3D Viewer** — Built-in Keynote spec strip (MSRP, dimensions, wheelbase, drivetrain, 0–100 km/h, powertrain/range) + direct links to Dongchedi 3D/360° viewer and full specifications.

## Quick Start

Requires **Node.js 22+** and local Google Chrome (optional, for account login bridges).

```bash
npm install
npm run dev
```

- Frontend: `http://localhost:5178/`
- Local API: `http://127.0.0.1:3890`

## Privacy & Security

`data/` is strictly excluded via `.gitignore`. All browser login profiles, cookies, cached city snapshots, and price history stay strictly on your local disk.
