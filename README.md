<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/tumi-mark-gold.png" />
  <source media="(prefers-color-scheme: light)" srcset="./public/tumi-mark-dark.png" />
  <img src="./public/tumi-mark-gold.png" alt="TuMi Emblem" width="68" />
</picture>

# 途觅 · TuMi

**Drive Beyond.** — *Real-Time Nationwide Car Rental Gallery & Cross-City Arbitrage Radar*

<p>
  <a href="https://chang-xinhai.github.io/TuMi/"><img src="https://img.shields.io/badge/Live_Demo-chang--xinhai.github.io%2FTuMi-0E1016?style=flat-square&labelColor=181C24&color=C8AD82" alt="Live Demo" /></a>
  <img src="https://img.shields.io/badge/Coverage-31_Provinces_·_471_Cities-0E1016?style=flat-square&labelColor=181C24&color=8A6D43" alt="471 Cities" />
  <img src="https://img.shields.io/badge/Specs-179_Dongchedi_Models-0E1016?style=flat-square&labelColor=181C24&color=4E84A8" alt="179 Specs" />
  <img src="https://img.shields.io/badge/Stack-React_19_·_Vite_·_Node_22-0E1016?style=flat-square&labelColor=181C24&color=2A303C" alt="Tech Stack" />
  <img src="https://img.shields.io/badge/Privacy-Local--First_·_Zero_Cloud-0E1016?style=flat-square&labelColor=181C24&color=2E6F40" alt="Local-First" />
</p>

<br />

<a href="https://chang-xinhai.github.io/TuMi/"><img src="./docs/banner.jpg" alt="TuMi — Drive Beyond. 471 Cities Live Fleet Radar" width="100%" /></a>

<br />

**[🌐 Open Live Showroom → chang-xinhai.github.io/TuMi](https://chang-xinhai.github.io/TuMi/)** · *Auto-synced every 4h via GitHub Actions*

*Pick the car you actually want — then discover every live store, cross-city price spread, and total trip cost across China in under 25ms.*

</div>

---

<h2 align="center">Why TuMi</h2>

- **Model-first reverse discovery (以车找店).** Rental apps force you to pick one store before showing cars. TuMi flips the flow: choose `小米 SU7`, `方程豹钛 7`, `宝马 3 系`, or `MG Cyberster`, and rank every available store nationwide by **daily rate, distance, or total cost including round-trip taxi**.
- **True nationwide scale, invisible latency.** Covers all **31 provinces and 471 cities** across Shenzhou (`神州租车`) and eHi (`一嗨租车`). A Priority 0–2 background engine silently warms China's 63 core hubs, pre-normalizes per-city snapshots, and serves nationwide radar queries in **< 25ms**.
- **In-app Dongchedi specs & 4-car compare.** Pre-crawled official parameters for **179 models** (`server/specs-db.json`) open directly inside the showroom with zero redirect — plus a 4-way side-by-side matrix comparing **live rental rates × official specs** with one-click diff filtering (`仅看差异项`).
- **Strict taxonomy & local-first sessions.** Two-door roadsters/convertibles stay strictly in `跑车`; body-on-frame & hardcore rigs sit cleanly in `越野车`. Optional local Chrome profiles pull your real member rates and Shenzhou confirmed payable totals — zero credentials ever leave your disk.

---

<h2 align="center">Gallery</h2>

<div align="center">
<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/preview-hero.jpg" alt="Dark Obsidian Coastal Hero & Curated Deals" width="100%" />
      <sub><strong>Grand Touring Hero &amp; Curated Arbitrage</strong> · Dark Obsidian / Light Limestone</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/preview-showroom.jpg" alt="4-Column Architectural Showroom Grid" width="100%" />
      <sub><strong>4-Column Showroom Grid</strong> · Strict 8-Category Taxonomy &amp; Quick Compare</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/preview-map-sync.jpg" alt="Instant Bidirectional Map and Store Sync" width="100%" />
      <sub><strong>Bidirectional Map ↔ Card Sync</strong> · Zero-Drop Single Click &amp; City-Scale Fly-To</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/preview-compare.jpg" alt="Side-by-Side Live Rates and Dongchedi Spec Matrix" width="100%" />
      <sub><strong>4-Car Side-by-Side Matrix</strong> · Live Rental Rates × Official Dongchedi Specs</sub>
    </td>
  </tr>
</table>
</div>

---

<h2 align="center">System Architecture</h2>

<div align="center">
  <img src="./docs/architecture.jpg" alt="TuMi System Architecture" width="100%" />
</div>

<br />

<div align="center">

| Layer | Module | Role |
|---|---|---|
| **Ingestion** | `server/zuche.mjs` · `server/ehi.mjs` · `server/specs-db.json` | Shenzhou 471-city API, isolated Chrome eHi bridge, 179-model offline Dongchedi spec DB |
| **Scheduling** | `server/scheduler.mjs` · `server/regions.mjs` | Priority 0–2 invisible warmup, farthest-point auto-hubs, per-city persistent snapshots |
| **Aggregation** | `server/normalize.mjs` · `server/index.mjs` | Cross-platform model merge, strict 8-category taxonomy, `< 25ms` lean `/api/radar` & on-demand `/api/model` |
| **Interface** | `src/components/*` | Dual-theme showroom, GCJ-02 Leaflet map with instant `pointerdown` sync, in-app specs & 4-car compare |

</div>

---

<h2 align="center">Quick Start</h2>

Requires **Node.js 22+** (and local Google Chrome only if you want optional member-rate binding).

```bash
git clone https://github.com/chang-xinhai/TuMi.git
cd TuMi
npm install
npm run dev
```

<div align="center">

| Service | Address |
|---|---|
| **Showroom UI** | `http://localhost:5178/` |
| **Local Radar API** | `http://127.0.0.1:3890` |

</div>

<details>
<summary><strong>Optional commands</strong> — production build &amp; refreshing the offline Dongchedi spec DB</summary>

```bash
# Type-check & production bundle
npm run build

# Re-crawl official Dongchedi specs for any newly appearing fleet models (while API is running)
node scripts/crawl-dongchedi-specs.mjs
```

</details>

---

<h2 align="center">Privacy &amp; Security</h2>

<div align="center">

`data/` is strictly excluded via `.gitignore`. All browser login profiles (`data/zuche-chrome-profile`, `data/ehi-chrome-profile`), cookies, per-city snapshots, and price history stay exclusively on your local machine — **no telemetry, no cloud sync, no third-party servers**.

<br />

<sub>Built for personal fleet discovery &amp; cross-city self-drive planning · <strong>Drive Beyond.</strong></sub>

</div>
