# BreatheWise — Urban Air Quality Intelligence & Action Platform

BreatheWise is a full-stack TypeScript web application (React 19, Vite 8, Express 4, Leaflet, Zod, and Gemini AI) that transforms live atmospheric telemetry into transparent, standard-aware, and actionable public-health guidance for urban residents.

---

## 1. Problem Statement & Objectives

Urban residents frequently face fragmented, hard-to-interpret air quality numbers that mix incompatible regional AQI scales, hide whether data is ground-observed or modelled, and fail to translate pollutant concentrations into practical daily decisions.

**BreatheWise addresses this Urban Air Quality Assistant problem with five core objectives:**

1. **Standard-Accurate Reporting**: Compute India's CPCB National Air Quality Index (NAQI 0–500, enforcing the `>= 3 pollutants` including PM2.5 or PM10 validity rule) for Indian cities, and US EPA / WHO 2021 guideline comparisons globally.
2. **Transparent Data Provenance**: Clearly distinguish ground-observed station readings (CPCB `data.gov.in`, OpenAQ v3) from satellite/chemical-transport modelled data (Open-Meteo Copernicus CAMS) and disclose staleness or unavailable states honestly—never fabricating demo readings in live mode.
3. **Winter Smog & Dispersion Intelligence**: Analyze boundary layer height (BLH), vertical temperature lapse rates (1000 hPa vs. 925/850 hPa), and wind speed to identify thermal inversions, stagnation risk, and lower-pollution ventilation windows without making unsafe "guaranteed clean" claims.
4. **Actionable Household & Commute Decisions**: Provide personalized guidance for sensitive groups (children, older adults, asthma/sensitive lungs), Room CADR & DIY Corsi-Rosenthal Box sizing, and auditable commute CO₂e emission comparisons.
5. **Grounded Conversational AI**: Use Google Gemini (`gemini-4-hydrogen`) strictly grounded in live telemetry (plus optional Google Search or Google Maps grounding) with prompt-injection defenses and schema-validated outputs.

---

## 2. Solution Overview

BreatheWise combines a dark-mode **Earth Observatory** React interface with an Express backend proxy that:

- Aggregates live air quality, weather/dispersion, and monitoring station data with a **15-minute in-memory TTL cache** and normalized provider health reporting.
- Proxies map tiles and external API keys strictly server-side so no secret tokens are ever bundled into the browser.
- Delivers seven dedicated views: **Cover**, **Overview**, **Map**, **Guidance**, **Choices**, **Community**, and **Settings**.

---

## 3. Features & Capabilities

- **Location Discovery & Geolocation**: Instant city search (curated global/Indian cities + Open-Meteo geocoding), browser geolocation with reverse geocoding (OpenStreetMap Nominatim), and approximate IP geolocation (`/api/locations/auto`).
- **Overview Dashboard**: Primary AQI hero badge with WCAG-compliant pattern/color encoding, pollutant strip (PM2.5, PM10, NO₂, O₃, SO₂, CO) with WHO 2021 24h ratios, winter smog inversion & ventilation window card, 7-day pollutant forecast chart (lazy-loaded Recharts) with summary cards, and AI daily briefing.
- **Interactive Station & Thermal Map**: Leaflet map with CARTO Dark Matter server-proxied tiles, clickable ground monitoring station markers (XSS-safe DOM popups), 7×7 spatial thermal AQI heatmap canvas overlay, and regional city cleanliness comparisons.
- **Dynamic AI Guidance & Grounded Q&A**: Household-profile-aware daily guidance across outdoor activity, commute, ventilation, and indoor precautions, plus conversational Q&A supporting **Telemetry-only**, **Google Search grounding**, and **Google Maps grounding** modes.
- **Sustainable Choices & Indoor Air Tools**:
  - Interactive **Room CADR & DIY Corsi-Rosenthal Box** calculator using the US EPA 2/3 smoke CADR rule.
  - Auditable **Commute CO₂e Simulator** comparing car, transit, cycling, and walking using DEFRA, US EPA, and India GHG factors.
  - Clean cooking transition references and household-tailored indoor air quality hacks.
- **Community Advisory & Provider Transparency**: Shareable community health summaries and a **Provenance Drawer** + **Provider Status Panel** showing live upstream API health (`ok`, `unconfigured`, `upstream_error`, `network_unavailable`).
- **6 Explicit UI States**: Clean handling of `cover`, `loading`, `live`, `stale`, `no_data`, and `error` states.

---

## 4. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript (strict), Tailwind CSS v4, Lucide Icons, Motion |
| **Visualization & Maps** | Leaflet (`1.9.4`), HTML5 Canvas (thermal grid), Recharts (`3.11.2`, dynamically imported) |
| **Backend** | Node.js, Express 4, `tsx`, `dotenv` |
| **Validation & Security** | Zod 4, custom sliding-window rate limiter, XML-delimited prompt sanitizer, CSP/security headers |
| **AI Integration** | `@google/genai` SDK (`gemini-4-hydrogen`) |
| **Testing & Quality** | Vitest 5, Testing Library, JSDOM, `axe-core` / `vitest-axe`, React Doctor, TypeScript `tsc --noEmit` |

---

## 5. Project Architecture

```
Browser (React 19 SPA)
  ├── Static/Lazy Views (Overview, Map, Guidance, Choices, Community, Settings)
  └── Calls relative /api/* endpoints only (no API keys in client bundle)
         │
         ▼
Express Server (server.ts -> src/server/app.ts)
  ├── Security Middleware (CSP with frame-ancestors 'none', X-Frame-Options, 64KB body cap)
  ├── Zod Request Validation (src/schemas/air-quality.ts)
  ├── Bounded Sliding-Window Rate Limiter (src/lib/security/rate-limit.ts)
  ├── Telemetry & Tile Proxy (src/server/providers.ts, 15-min TTL cache)
  │     ├── Open-Meteo Air Quality (CAMS) & Weather/Dispersion
  │     ├── Open-Meteo Geocoding & Nominatim Reverse Geocode
  │     ├── CPCB India (data.gov.in), OpenAQ v3, Google Maps Air Quality (optional)
  │     └── CARTO Basemaps Dark Matter Tile Proxy (/api/tiles/carto/:z/:x/:yFile)
  └── Grounded AI Advisor (src/server/ai-advisor.ts)
        └── @google/genai (gemini-4-hydrogen) with telemetry context & Search/Maps grounding
```

---

## 6. Folder Structure

```
BREATHWISE/
├── server.ts                        # Server entry point (Express + Vite dev middleware / dist static)
├── vite.config.ts                   # Vite 8 + Tailwind v4 + Rolldown manualChunks splitting
├── vitest.config.ts                 # Vitest + JSDOM test configuration
├── package.json                     # Scripts and dependencies
├── .env.example                     # Documented environment variables template
├── public/                          # Static assets
└── src/
    ├── App.tsx                      # Root application state, routing, and data lifecycle
    ├── main.tsx                     # React 19 DOM entry point
    ├── index.css                    # Global theme tokens and typography
    ├── schemas/
    │   └── air-quality.ts           # Zod schemas & TypeScript types for API & domain contracts
    ├── server/
    │   ├── app.ts                   # Express app, routes, security headers, rate limiting, error handling
    │   ├── providers.ts             # Upstream telemetry fetchers, 15-min cache, thermal grid, status tracking
    │   └── ai-advisor.ts            # Gemini SDK integration, guardrails, grounding source extraction
    ├── lib/
    │   ├── api-client.ts            # Typed frontend fetch client with AbortSignal support
    │   ├── aqi/                     # Domain math: naqi.ts, winter-smog.ts, cadr.ts, emissions.ts, locations.ts
    │   ├── security/
    │   │   ├── rate-limit.ts        # Bounded in-memory sliding-window rate limiter
    │   │   └── sanitize.ts          # Control-char & XML-delimiter prompt sanitizer
    │   └── ...                      # UI/map helpers (map-utils.ts, thermal-canvas.ts, etc.)
    ├── components/                  # Reusable UI, map, chart, dialog, and workspace subcomponents
    ├── pages/                       # Top-level views (Cover, Overview, Map, Guidance, Choices, Community, Settings)
    └── __tests__/                   # Automated domain, API route, AI mock, security, and axe-core a11y tests
```

---

## 7. Installation & Local Development

### Prerequisites
- **Node.js** 20+ and **npm**

### Install Dependencies
```bash
npm install
```

### Configure Environment
Copy `.env.example` to `.env` and set your keys as needed:
```bash
cp .env.example .env
```

### Run Local Development Server
Starts Express + Vite HMR middleware on `http://localhost:3000`:
```bash
npm run dev
```

---

## 8. Environment Variables

All secret keys are **server-side only** (`process.env`). Only `VITE_*` variables are exposed to the frontend bundle.

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Required for AI features | Authenticates server-side `@google/genai` calls for Overview briefings, Guidance, and Q&A. |
| `DATA_GOV_IN_API_KEY` | Optional | Enables live CPCB India ground monitoring station observations via `data.gov.in`. |
| `OPENAQ_API_KEY` | Optional | Enables global ground monitoring station observations via OpenAQ v3. |
| `GOOGLE_MAPS_AIR_QUALITY_API_KEY` | Optional | Enables Google Maps Air Quality API fallback when ground stations are unavailable. |
| `AIRNOW_API_KEY` | Optional | Reserved for US EPA AirNow station configuration. |
| `CARTO_API_KEY` | Optional | Used by `/api/tiles/carto/...` server proxy to fetch CARTO Dark Matter basemap tiles. |
| `PORT` | Optional (default `3000`) | HTTP port for the Express server. |
| `NODE_ENV` | Production: `"production"` | Controls static `dist/` serving vs. Vite dev middleware and strict `script-src 'self'` CSP. |
| `TRUST_PROXY` | Optional (`"1"` behind proxy) | Enables Express `trust proxy` hop count when deployed behind a verified reverse proxy (auto-enabled on Render via `RENDER=true`). |
| `ALLOWED_FRAME_ANCESTORS` | Optional | Space-separated HTTPS origins allowed to embed BreatheWise in an iframe (e.g. `https://aistudio.google.com`). Leave unset for strict standalone mode (`frame-ancestors 'none'` + `X-Frame-Options: DENY`). |
| `VITE_DEFAULT_DATA_MODE` | Optional (default `"live"`) | Client-side default data mode (`"live"` or `"demo"`). |
| `APP_URL` | Optional | Hosted application URL metadata. |

---

## 9. API Integrations & Data Sources

| Provider | Purpose | Auth |
| :--- | :--- | :--- |
| **Open-Meteo Air Quality (Copernicus CAMS)** | Modelled hourly & 7-day pollutant forecasts + 7×7 thermal grid | Public (no key) |
| **Open-Meteo Weather** | Temperature, humidity, wind, pressure, BLH, 1000/925/850 hPa inversion profile | Public (no key) |
| **Open-Meteo Geocoding & OSM Nominatim** | City search and coordinate reverse geocoding | Public (no key) |
| **CPCB (`api.data.gov.in`)** | Official India ground monitoring station readings | `DATA_GOV_IN_API_KEY` |
| **OpenAQ v3** | Global ground monitoring station discovery & `/latest` sensor readings | `OPENAQ_API_KEY` |
| **Google Maps Air Quality API** | Optional current conditions fallback | `GOOGLE_MAPS_AIR_QUALITY_API_KEY` |
| **GeoJS (`get.geojs.io`)** | Approximate public-IP city detection on `/api/locations/auto` | Public (no key) |
| **CARTO Basemaps** | Dark Matter raster map tiles proxied via Express | `CARTO_API_KEY` |

---

## 10. How AQI & Pollutant Information Is Handled

- **India (`IN_NAQI`)**: Uses CPCB 24-hour concentration breakpoints (`0–500` across Good, Satisfactory, Moderate, Poor, Very Poor, Severe) in `src/lib/aqi/naqi.ts`. Strictly enforces CPCB's validity rule: a valid NAQI requires **at least 3 pollutants**, including **PM2.5 or PM10**.
- **Global (`US_EPA` / `WHO_2021`)**: Computes US EPA AQI sub-indices and compares every pollutant concentration against **WHO 2021 24-hour Air Quality Guidelines** (PM2.5: 15 µg/m³, PM10: 45 µg/m³, NO₂: 25 µg/m³, O₃: 100 µg/m³).
- **No Silent Fabrication**: If upstream providers fail or return incomplete data, BreatheWise transitions to an explicit `no_data` or `error` state rather than inventing numbers.

---

## 11. AI Integration & Role

BreatheWise uses `@google/genai` (`gemini-4-hydrogen`) exclusively on the backend (`src/server/ai-advisor.ts`) for three tasks:

1. **Overview Briefing (`POST /api/ai/briefing`)**: Structured JSON summary ("What this means today") + 3 grounded actions.
2. **Dynamic Guidance (`POST /api/ai/guidance`)**: Structured activity, commute, ventilation, and household recommendations tailored to the selected household profile.
3. **Grounded Q&A (`POST /api/ai/ask`)**: Supports `telemetry` (JSON schema), `search` (Google Search grounding), and `maps` (Google Maps `retrievalConfig.latLng` grounding).

*(Note: Structured JSON calls omit `thinkingConfig` to maintain compatibility with `responseSchema` / `responseMimeType: "application/json"`, while free-text `search` grounding uses `ThinkingLevel.LOW`.)*

---

## 12. Data Validation, Security & Privacy Considerations

- **Schema Validation**: All API queries, request bodies, and AI responses are validated with **Zod** (`src/schemas/air-quality.ts`), with a 64 KB JSON body size limit.
- **Prompt Injection Defense**: User questions and telemetry text fields (`city`, `country`, `sourceLabel`, etc.) are sanitized via `sanitizePromptInput()` (stripping control characters and `<`/`>` tags) and isolated inside `<telemetry_context>` and `<user_question>` XML delimiters. Grounding URLs are filtered to `http:` / `https:` only, and output lengths are bounded.
- **Rate Limiting & Proxy Trust**: Sliding-window rate limits (`checkRateLimit`) protect all API and AI routes with a bounded `DEFAULT_MAX_BUCKETS = 50,000` store, per-bucket window expiration, and fail-closed overflow protection so active limits cannot be reset. Both rate limiting and `/api/locations/auto` IP geolocation use `req.ip` with `trust proxy` disabled by default (preventing `X-Forwarded-For` spoofing) and configurable via `TRUST_PROXY` / `RENDER=true` for verified reverse proxies.
- **Transport & Framing**: Outbound HTTPS uses standard Node.js TLS certificate verification. HTTP responses enforce `Content-Security-Policy` with `frame-ancestors 'none'` and `X-Frame-Options: DENY` by default (or omit `X-Frame-Options` when `ALLOWED_FRAME_ANCESTORS` is explicitly configured so there is no header conflict), plus `X-Content-Type-Options: nosniff`, and `Referrer-Policy`.
- **Privacy**: No user accounts, tracking cookies, or persistent personal location histories are stored on the server; browser geolocation is only used on demand.

---

## 13. Accessibility Features

- **WCAG 2.2 AA Verified**: Tested with `axe-core` / `vitest-axe` across all views (`CoverView`, `OverviewView`, `MapView`, `GuidanceView`, `ChoicesView`, `CommunityView`, `SettingsView`).
- **Accessible Modals**: Native `<dialog>` elements (`LocationSearchDialog`, `ProvenanceDrawer`) with keyboard `Escape` support and focus management.
- **Color-Independent Encoding**: AQI badges and indicators pair colors with text labels and SVG patterns.
- **Chart Alternatives**: `PollutantForecastChart` provides an accessible `role="img"` summary and `aria-pressed` series toggles, alongside structured summary cards.

---

## 14. Testing Commands

| Command | Purpose |
| :--- | :--- |
| `npm test` | Runs the complete Vitest suite (80 tests across `domain.test.ts`, `api-routes.test.ts`, `ai-advisor.test.ts`, `security.test.ts`, `a11y-components.test.tsx`, `coverage-gaps.test.ts`, `hooks.test.ts`) |
| `npm run typecheck` | Runs strict TypeScript compiler check (`tsc --noEmit`) |
| `npm run lint` | Runs ESLint 9 type-aware linter on all source files (`eslint src`) |

All AI and external provider tests use local mocks (`vi.mock` / `globalThis.fetch` stubs) and consume zero paid API credits.

---

## 15. Production Build & Deployment

### Build Client Bundle
```bash
npm run build
```
Outputs optimized, code-split assets into `dist/` (separating `vendor-leaflet`, `vendor-d3`, and lazy-loaded `vendor-recharts` chunks).

### Run Production Server
Set `NODE_ENV=production` in your hosting environment (and `TRUST_PROXY=1` if behind a single-hop reverse proxy such as Render, Fly.io, or Nginx; Render automatically sets `RENDER=true`):
```bash
# Linux / macOS
NODE_ENV=production npm start

# Windows PowerShell
$env:NODE_ENV="production"; npm start
```

---

## 16. Known Limitations

- **In-Memory Caching & Rate Limiting**: The 15-minute AQI cache and sliding-window rate limiter live in single-process memory and are not shared across multi-instance horizontal replicas.
- **Optional Ground Station Keys**: Without `DATA_GOV_IN_API_KEY` or `OPENAQ_API_KEY`, BreatheWise relies on modelled Open-Meteo CAMS readings and discloses that provenance accordingly.
- **AI Offline Fallback**: If `GEMINI_API_KEY` is missing or upstream Gemini quota is exhausted, AI cards display an offline notice while live telemetry and deterministic calculators remain functional.
- **Live Grounding Red-Team**: Indirect prompt injection through live third-party Google Search/Maps snippets has been mitigated structurally (plain-text parsing, URL filtering, length caps, telemetry-only evidence) but requires staging red-team validation with live API access.

---

## 17. Future Improvements

- **Redis-Backed Store**: Shared Redis cache and distributed rate limiter for multi-instance deployments.
- **Progressive Web App (PWA) / Offline Cache**: Service-worker caching for last-viewed telemetry and indoor calculators.
- **Historical Trend Storage**: Optional time-series storage for multi-week city pollution comparisons.
- **E2E Playwright Suite**: Add browser-level end-to-end regression tests in CI pipeline.
