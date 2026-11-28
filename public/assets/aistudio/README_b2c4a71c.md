# BreatheWise — Urban Air Quality Intelligence & Action Platform

> **Challenge 6 Submission:** A GenAI-powered climate-tech command center helping families and communities navigate severe winter smog and urban air pollution through grounded telemetry, forecast-informed daily routines, indoor air engineering, and transparent emissions math.

---

## Architecture Overview

```mermaid
flowchart LR
  UI["Next.js App Router (10 Pages + WCAG 2.2 AA Shell)"] --> API_AQI["/api/aqi (Zod + 15m TTL Cache)"]
  UI --> API_LOC["/api/locations (Debounced + AbortController)"]
  UI --> API_AI["/api/ai/ask (Rate Limit + Sanitizer)"]

  API_AQI --> REG["Country Provider Registry (IN_NAQI / US_EPA / UK_DAQI / EU_EAQI)"]
  REG --> DGOV["India CPCB via data.gov.in (Observed)"]
  REG --> OAQ["OpenAQ v3 Stations (Observed)"]
  REG --> OMETEO["Open-Meteo AQ & Weather / CAMS (Modelled)"]
  API_LOC --> GEO["Open-Meteo Geocoding API"]
  API_AI --> GEM["Gemini 2.5 Flash (Structured JSON) + Deterministic Fallback"]
```

---

## Challenge 6 & Evaluation Parameter Alignment

| Evaluation Criterion | Implementation & Verification |
| :--- | :--- |
| **Code Quality** | Strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`, zero `any`), Zod runtime schemas (`src/schemas/`), modular pure business logic (`src/lib/`), ESLint + Prettier (`npm run lint`). |
| **Security** | Server-only `GEMINI_API_KEY` & data keys, IP sliding-window rate limiting (`src/lib/security/rate-limit.ts`), XML prompt-injection sanitization (`src/lib/security/sanitize.ts`), strict CSP & HTTP security headers (`next.config.ts`), `.env.example` only. |
| **Efficiency** | 15-minute coordinate-keyed TTL cache (`src/lib/aqi/providers.ts`), debounced geocoding with `AbortController`, lightweight bespoke SVG visualizations (no heavy charting/3D bundles), repo kept **< 2 MB** (well below 10 MB limit). |
| **Testing** | Offline-deterministic Vitest unit, API route, and `vitest-axe` accessibility suite (`npm run test:coverage`) + GitHub Actions CI (`.github/workflows/ci.yml`). |
| **Accessibility** | WCAG 2.2 AA target: non-color AQI indicators (color + icon + text + **Colorblind SVG Pattern Mode**), **`Chart \| Table` toggles**, keyboard-navigable map stations, `aria-live="polite"` alerts, `prefers-reduced-motion`, skip link, and 1-page `@media print` Fridge Brief. |
| **Problem Alignment** | India-first CPCB NAQI + global coverage, winter smog stagnation & upper-air inversion indicators, lower-modelled-pollution ventilation windows (explicitly *not guaranteed safe*), CADR / DIY Corsi-Rosenthal calculator, and auditable DEFRA/EPA/India GHG emission math. |

---

## Data Provenance & Scientific Guardrails

* **Observed vs. Modelled vs. Estimated:** Every metric displays a clickable provenance badge opening the **Data Provenance & Audit Drawer** with exact source URL, license (`GODL-India`, `CC BY 4.0`, `OGL v3.0`), and timestamp.
* **6 UI Data States:** `Live`, `Demonstration Mode`, `Stale Data`, `No Data`, `API Error`, and `Loading` are all first-class states previewable in **Settings** (`State Diagnostics`).
* **Winter Smog Integrity:** Atmospheric inversions are evaluated strictly from `boundary_layer_height` and upper-air pressure-level temperatures (`temperature_925hPa`, `temperature_850hPa`) rather than surface temperature alone.
* **No Fabricated Claims:** The Impact Simulator calculates operational $\text{CO}_2\text{e}$ using cited **India GHG Program**, **UK DESNZ/DEFRA**, and **US EPA** factors—omitting unverified PM2.5 tailpipe estimates and never claiming single trips alter neighborhood AQI.

---

## Local Setup & Verification

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Optional environment configuration:** Copy `.env.example` to `.env.local`. Even without keys, **Demonstration Mode**, **Open-Meteo Live forecasts**, and the **Grounded AI Fallback** run seamlessly.
   ```bash
   cp .env.example .env.local
   ```
3. **Run development server:**
   ```bash
   npm run dev
   ```
4. **Run full verification suite:**
   ```bash
   npm run verify
   ```

See [BREATHEWISE_DATA_SOURCE_AND_API_RESEARCH.md](./BREATHEWISE_DATA_SOURCE_AND_API_RESEARCH.md) for the complete provider feasibility, endpoint, licensing, and emission-factor specification.
