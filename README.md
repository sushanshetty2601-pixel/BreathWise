# BreatheWise — Urban Air Quality Intelligence & Action Platform

Full-stack TypeScript (React + Vite + Express + Leaflet + Zod) urban air quality dashboard built for India-first CPCB NAQI and global WHO 2021 air intelligence, winter-smog dispersion monitoring, and practical household decision support.

## Requirement Traceability Matrix

| Requirement | Module / Route | Verification |
| :--- | :--- | :--- |
| Live location search, reverse geocode & station discovery | `src/server/providers.ts`, `src/server/app.ts`, `src/components/TopContextBar.tsx` | `api-routes.test.ts` |
| Interactive station & pollutant layer map | `src/components/InteractiveMap.tsx`, `src/pages/MapView.tsx` | `a11y-components.test.tsx` |
| Country-aware AQI & CPCB `>= 3 pollutants + PM` validity rule | `src/lib/aqi/naqi.ts`, `src/schemas/air-quality.ts` | `domain.test.ts` |
| Winter-smog thermal inversion & lower-pollution ventilation guardrails | `src/lib/aqi/winter-smog.ts` | `domain.test.ts` |
| Room CADR & DIY Corsi-Rosenthal Box math | `src/lib/aqi/cadr.ts`, `src/pages/IndoorView.tsx` | `domain.test.ts` |
| Auditable DEFRA / US EPA / India GHG commute CO₂e simulator | `src/lib/aqi/emissions.ts`, `src/pages/ImpactView.tsx` | `domain.test.ts`, `a11y-components.test.tsx` |
| Server-side grounded Gemini advisor + non-AI rules brief | `src/server/ai-advisor.ts`, `src/pages/AskView.tsx` | `api-routes.test.ts`, `a11y-components.test.tsx` |
| 15-min TTL AQI caching, Zod validation & sliding-window rate limits | `src/server/providers.ts`, `src/lib/security/rate-limit.ts` | `domain.test.ts`, `api-routes.test.ts` |
| WCAG 2.2 AA badges, SVG patterns, Chart/Table toggles & 6 UI states | `src/components/AqiBadge.tsx`, `src/pages/OverviewView.tsx` | `a11y-components.test.tsx` |

## Commands

- `npm run dev` — Start full-stack Express + Vite dev server on port 3000
- `npm run typecheck` — Strict TypeScript check (`strict: true`, `noUncheckedIndexedAccess: true`)
- `npm test` — Run unit, mocked API, cache, and `axe-core` accessibility tests
- `npm run build` — Build production client bundle
