# BreatheWise — Data Source Research & API Feasibility Report

**Date:** 2026-11-26  
**Scope:** Technical, legal, and architectural feasibility for the **BreatheWise Urban Air Quality Assistant** (India-first + global coverage, winter-smog forecasting, transport emission factors, and public-health guidance).  
**Source Policy:** Every endpoint, rate limit, license, and scientific threshold below is grounded in official documentation retrieved during research. Any parameter requiring an authenticated live test (e.g., per-station uptime on `data.gov.in`) is explicitly marked **`Requires Live Key Verification`**.

---

## 1. Air Quality Data Providers

### 1.1 India Central Pollution Control Board (CPCB) Web Portal (`app.cpcbccr.com` / Sameer)
* **Official Portal URL:** https://app.cpcbccr.com/ccr/#/caaqm-dashboard-all/caaqm-landing (Official docs/NAQI methodology via https://cpcb.nic.in/)
* **Programmatic Endpoints:** **No public, documented, unauthenticated REST API** is published directly on `app.cpcbccr.com` for third-party apps; the portal serves the browser SPA and the official *Sameer* app.
* **Authentication & Usage:** Web portal access is free for visual browsing; official programmatic redistribution is routed via **data.gov.in** (Section 1.2) or mirrored via **OpenAQ v3** (Section 1.4).
* **Supported Pollutants:** $\text{PM}_{2.5}$, $\text{PM}_{10}$, $\text{NO}_2$, $\text{SO}_2$, $\text{CO}$, $\text{O}_3$, $\text{NH}_3$, $\text{Pb}$ (varies by Continuous Ambient Air Quality Monitoring Station [CAAQMS]).
* **Data Type:** Ground-truth CAAQMS station observations + derived India National Air Quality Index (NAQI).
* **Known Limitations:** Official NAQI requires **at least 3 pollutants** reported for the averaging window, of which **at least one must be $\text{PM}_{2.5}$ or $\text{PM}_{10}$**; stations failing this check drop out of real-time AQI calculation. Direct scraping of `app.cpcbccr.com` is fragile and **not recommended**.
* **Operational Status:** Operational for browser inspection; programmatic integration should use `data.gov.in` + OpenAQ v3.

### 1.2 India Open Government Data Platform (`data.gov.in`) — CPCB Real-Time AQI Dataset
* **Official Documentation & Dataset URL:** https://data.gov.in/ (Dataset: *Real time Air Quality Index from various location* — Central Pollution Control Board / MoEFCC)
* **Actual API Endpoint:**  
  `GET https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69?api-key={KEY}&format=json&offset=0&limit=100`
* **Authentication:** Mandatory `api-key` query parameter (free registration on https://data.gov.in/).
* **Pricing & Rate Limits:** Free. No rigid published per-minute quota in public OGD docs, though NIC infrastructure throttles/timeouts aggressive concurrent calls (`429`/`503`). Client-side pacing (0.5–1s delay) and server caching (15–30 min) are required.
* **License & Attribution:** **Government Open Data License – India (GODL)** under the National Data Sharing and Accessibility Policy (NDSAP). Permits commercial and non-commercial reuse with mandatory attribution (*"Central Pollution Control Board via data.gov.in, GODL-India"*). Data is provided "as-is".
* **Coverage & Pollutants:** Pan-India CAAQMS stations (`country`, `state`, `city`, `station`, `latitude`, `longitude`, `last_update`, `pollutant_id`, `pollutant_min`, `pollutant_max`, `pollutant_avg`, `pollutant_unit`).
* **Data Type & Frequency:** Ground station **sub-index/derived values** (min/max/avg per pollutant) updated hourly/periodically.
* **History & Forecast:** Current snapshot only on this resource endpoint (no multi-day forecast; historical bulk archives require separate OGD queries).
* **Known Gaps & Unresolved Verification:** Individual stations frequently experience telemetry lag or missing pollutants. Exact live response latency and Bengaluru station count on `3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69` are **`Requires Live Key Verification`**.

### 1.3 Google Maps Platform — Air Quality API
* **Official Documentation URL:** https://developers.google.com/maps/documentation/air-quality/overview
* **Actual API Endpoints (REST / gRPC):**
  * `POST https://airquality.googleapis.com/v1/currentConditions:lookup?key={API_KEY}`
  * `POST https://airquality.googleapis.com/v1/forecast:lookup?key={API_KEY}`
  * `POST https://airquality.googleapis.com/v1/history:lookup?key={API_KEY}`
  * `GET https://airquality.googleapis.com/v1/mapTypes/{mapType}/heatmapTiles/{z}/{x}/{y}?key={API_KEY}`
* **Authentication:** Google Cloud API key or OAuth token with an active billing-enabled Google Cloud project.
* **Pricing & Free Tier:** Pay-as-you-go under Google Maps Platform *Environment* SKUs (~10,000 free monthly requests threshold per SKU tier; paid tiers ~\$5.00 per 1,000 requests at low volume, localized billing in India).
* **Rate Limits:** Default **6,000 requests per minute (RPM)** per method.
* **License & Attribution:** Google Maps Platform Terms of Service. **Strict requirement:** Must display Google branding/data attribution, and **cannot cache/store** Google Maps content beyond limited permitted technical caching rules in the Google Maps Platform ToS.
* **Coverage & Pollutants:** 100+ countries at **500 m × 500 m** resolution; supports 70+ **Local Air Quality Indexes (LAQI)** including **India NAQI** (`IND_CPCB` / localized Indian categories), plus Universal AQI (`UAQI`) and concentrations for $\text{PM}_{2.5}$, $\text{PM}_{10}$, $\text{NO}_2$, $\text{SO}_2$, $\text{CO}$, $\text{O}_3$.
* **Data Type:** **Modelled / multi-source fusion** (blending ground monitors, satellite, weather, and traffic).
* **Frequency / History / Forecast:** Hourly current conditions, multi-day hourly forecast, and up to 30 days hourly history.
* **Operational Status:** Fully operational commercial API.

### 1.4 OpenAQ API v3
* **Official Documentation URL:** https://docs.openaq.org/ (API key registration: https://explore.openaq.org/register)
* **Actual API Endpoints:**
  * `GET https://api.openaq.org/v3/locations?coordinates={lat},{lon}&radius={meters}` (or `&iso=IN`)
  * `GET https://api.openaq.org/v3/locations/{locations_id}/latest`
  * `GET https://api.openaq.org/v3/sensors/{sensors_id}/measurements`
  * `GET https://api.openaq.org/v3/parameters`, `/v3/countries`, `/v3/licenses`
  * *(Note: v1 and v2 are retired.)*
* **Authentication:** Mandatory `X-API-Key: {KEY}` HTTP header (`401 Unauthorized` without it).
* **Pricing & Rate Limits:** Free tier: **60 requests/minute** and **2,000 requests/hour** (exposed via `x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-used`, `x-ratelimit-reset`). Commercial/high-volume access requires custom agreement.
* **License & Attribution:** Aggregator platform—each station carries an explicit license object via `/v3/licenses` reflecting the upstream network (government/research). Upstream attribution is mandatory.
* **Coverage & Pollutants:** Global network including Indian CPCB/state stations, US, EU, UK, etc.; $\text{PM}_{2.5}$, $\text{PM}_{10}$, $\text{NO}_2$, $\text{SO}_2$, $\text{CO}$, $\text{O}_3$, BC (station-dependent).
* **Data Type:** Direct **ground sensor measurements** (plus hourly/daily/monthly averages).
* **History & Forecast:** Extensive historical measurements; **no forecasts**.
* **Known Gaps:** Upstream station dropouts (especially in smaller cities); must inspect `datetimeLast` per sensor for staleness.
* **Operational Status:** Operational.

### 1.5 Open-Meteo Air Quality API
* **Official Documentation URL:** https://open-meteo.com/en/docs/air-quality-api
* **Actual API Endpoint:**  
  `GET https://air-quality-api.open-meteo.com/v1/air-quality?latitude={lat}&longitude={lon}&hourly=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,dust,aerosol_optical_depth,european_aqi,us_aqi&forecast_days=5&past_days=2&timezone=auto`
* **Authentication:** **None required** for non-commercial use; API key used only on paid commercial plans.
* **Pricing & Rate Limits:** Free for non-commercial use up to **10,000 daily calls**; commercial plans start around **\$29/month** (~1M calls/mo) and **\$99/month** (~5M calls/mo).
* **License & Attribution:** **CC BY 4.0** for data (requires attribution to Open-Meteo and CAMS/ECMWF); server software is **AGPLv3**.
* **Coverage & Pollutants:** Global (`cams_global`: ~40–45 km / $0.4^\circ$, 3-hourly native interpolated to hourly in API, up to 5 days) and Europe (`cams_europe`: ~11 km / $0.1^\circ$, hourly, up to 4 days). Supports $\text{PM}_{2.5}$, $\text{PM}_{10}$, $\text{CO}$, $\text{NO}_2$, $\text{SO}_2$, $\text{O}_3$, dust, AOD, UV, `european_aqi`, `us_aqi`, plus EU pollen.
* **Data Type:** **Modelled forecast & reanalysis/archived forecast** (powered by CAMS/ECMWF)—*never raw local street-sensor readings*.
* **Update Frequency:** CAMS Global every 12h; CAMS Europe every 24h.
* **Operational Status:** Operational.

### 1.6 Copernicus Atmosphere Monitoring Service (CAMS) via ADS
* **Official Documentation URL:** https://ads.atmosphere.copernicus.eu/ & https://atmosphere.copernicus.eu/
* **Actual Access Mechanism:** Python `cdsapi` client against the **Atmosphere Data Store (ADS)** (`cams-global-atmospheric-composition-forecasts`), delivering NetCDF/GRIB batches rather than low-latency JSON HTTP requests.
* **Authentication & Price:** Free ADS account + API key; open for commercial & non-commercial use under Copernicus License (attribution: *"Contains modified Copernicus Atmosphere Monitoring Service Information [Year]"*).
* **Coverage & Resolution:** Global $0.4^\circ \times 0.4^\circ$ (~40 km), 137 vertical levels up to 0.1 hPa, twice-daily forecasts up to 120 hours (5 days).
* **Limitations:** Batch NetCDF download latency (minutes) makes ADS unsuitable for direct interactive frontend requests; **use Open-Meteo's API** as the low-latency REST wrapper over CAMS unless running an async backend ingestion pipeline.

### 1.7 US EPA AirNow API
* **Official Documentation URL:** https://docs.airnowapi.org/
* **Actual Endpoints:** `https://www.airnowapi.org/aq/observation/latLong/current/`, `/aq/forecast/latLong/`, `/aq/data/` (bounding box site observations), contour KMLs.
* **Authentication:** Free API key via `&API_KEY={KEY}`.
* **Rate Limits & Caching:** Enforced hourly rate limits per service; EPA **explicitly recommends caching** (observations update ~hourly at :10–:30; forecasts daily).
* **License & Restrictions:** US public domain / federal policy; requires crediting EPA AirNow + state/local/tribal agencies. Data is **preliminary/unvalidated** (not for regulatory/legal enforcement) and forecasts/advisories must not be altered.
* **Coverage:** United States, Canada, Mexico (plus selected US Embassies/consulates globally).

### 1.8 European Environment Agency (EEA) Air Quality Download Service
* **Official Portal URL:** https://www.eea.europa.eu/ (Air Quality Download Service: *E2a* up-to-date & *E1a* validated flows).
* **Architecture:** Batch **Parquet** download workflows + JSON metadata lookups (commonly accessed via `airbase` / `euroaq`), **not** lightweight per-coordinate real-time JSON endpoints.
* **Authentication & License:** No API key required; **CC BY 4.0** (European Environment Agency).
* **Practicality:** Best for batch historical analytics; for real-time EU lookup in web apps, query **OpenAQ v3** (which mirrors EU/EEA feeds) + **Open-Meteo (`cams_europe`)**.

### 1.9 UK DEFRA UK-AIR Sensor Observation Service (SOS)
* **Official Documentation URL:** https://www.gov.uk/government/publications/uk-air-sensor-observation-service
* **Actual Endpoint:** `https://uk-air.defra.gov.uk/sos-ukair/service?service=SOS&request=GetCapabilities` (`GetObservation`, `DescribeSensor`, O&M 2.0 XML/GML).
* **Authentication & License:** No key required; **Open Government Licence v3.0 (OGL)** (requires *"Defra via uk-air.defra.gov.uk, licensed under the Open Government Licence"*).
* **Limitations:** XML/SOS protocol is verbose for JS frontends; OpenAQ v3 provides a cleaner JSON interface for UK AURN stations, while UK-AIR SOS serves as the authoritative direct source.

### 1.10 Geocoding / Location Resolution (Open-Meteo Geocoding API)
* **Official Documentation URL:** https://open-meteo.com/en/docs/geocoding-api
* **Actual Endpoint:** `GET https://geocoding-api.open-meteo.com/v1/search?name={query}&count=10&language=en&format=json`
* **Authentication & License:** No API key for non-commercial tier; **CC BY 4.0** (free up to non-commercial fair-use limits). Returns `name`, `latitude`, `longitude`, `country_code`, `country`, `admin1`, `timezone`.

---

## 2. India-First Data Collection (CPCB, `data.gov.in`, Bengaluru & Major Cities)

* **City & Station Coverage:** CPCB + State PCBs (e.g., KSPCB in Karnataka) operate CAAQMS stations across Delhi-NCR, Mumbai, **Bengaluru** (e.g., *Silk Board, BTM Layout, Saneguruvanahalli, City Railway Station, Hebbal, Peenya, Jayanagar, Whitefield, BWSSB Kadabesanahalli*), Chennai, Kolkata, Hyderabad, Pune, etc.
* **Programmatic Access Strategy for India:**
  1. **Primary Official Feed (`data.gov.in` Resource `3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69`):** Provides `country`, `state`, `city`, `station`, `latitude`, `longitude`, `last_update`, `pollutant_id`, `pollutant_min`, `pollutant_max`, `pollutant_avg`, `pollutant_unit` under **GODL-India**.
  2. **Secondary Ground-Station Feed (`OpenAQ v3`):** Used when `data.gov.in` has missing timestamps, rate-limit errors, or when raw hourly concentrations (`µg/m³` / `mg/m³`) are needed directly from sensors.
  3. **Official India NAQI Computation Rule (CPCB):**
     * BreatheWise computes/validates India NAQI using CPCB linear interpolation breakpoints:
       $$I_i = I_{lo} + \frac{I_{hi} - I_{lo}}{B_{hi} - B_{lo}} (C_i - B_{lo})$$
     * Overall NAQI = $\max(I_1, I_2, \dots, I_n)$ **only if $\ge 3$ pollutants are present AND at least one is $\text{PM}_{2.5}$ or $\text{PM}_{10}$**.
     * If fewer than 3 pollutants or no PM data are available from a station, BreatheWise **must not** fabricate a full official NAQI; instead it marks the AQI as *Partial / Pollutant-Only* and displays raw concentrations + explicit provenance.
* **Known Limitations:**
  * `data.gov.in` records return sub-index summary rows (`pollutant_min/max/avg`) per pollutant rather than guaranteed continuous 24h rolling averages for every station.
  * Stations in Bengaluru and other cities periodically drop offline during maintenance or fail the 3-pollutant validity gate.
  * Exact real-time station uptime and field consistency on `data.gov.in` remain **`Requires Live Key Verification`**.

---

## 3. Global Location & Country-Aware AQI Strategy

BreatheWise **never** substitutes a US/European/Universal AQI as a country's official local AQI:

1. **Resolve City & Country:** Call Open-Meteo Geocoding (`/v1/search`) → obtain `lat`, `lon`, `country_code` (ISO-3166-1 alpha-2), `timezone`.
2. **Country Provider & Index Registry:**
   * **`IN` (India):** Apply **India NAQI (0–500, 6 categories)** (`Good`, `Satisfactory`, `Moderate`, `Poor`, `Very Poor`, `Severe`). Query `data.gov.in` (by city/nearest station coordinates) + OpenAQ v3 (`iso=IN` / radius) + Open-Meteo forecast.
   * **`US` / `CA` / `MX`:** Apply **US EPA AQI (0–500)**. Query AirNow (if key configured) or OpenAQ v3 + Open-Meteo (`us_aqi`).
   * **`GB` (UK):** Apply **UK DAQI (1–10)** or European context via OpenAQ v3 / UK-AIR SOS + Open-Meteo.
   * **`EU` Member States:** Apply **European AQI** (`european_aqi` via Open-Meteo `cams_europe` + OpenAQ v3 ground stations).
   * **Rest of World:** OpenAQ v3 nearest verified ground sensors (within 25 km) + Open-Meteo `cams_global` modelled baseline, explicitly labelling local vs. WHO 2021 guideline comparisons.
3. **Google Air Quality API Comparison for India:**
   * **Pros:** Covers 500 m grid cells nationwide across India including Tier-2/3 towns without CPCB stations, supports India NAQI (`IND_CPCB`), hourly forecast/history.
   * **Cons:** Paid after ~10k monthly free requests, strict **no-persistent-caching** ToS restrictions, mandatory Google attribution, and values are **modelled fusion** rather than raw government station telemetry.
   * **Verdict:** Use **CPCB (`data.gov.in`) + OpenAQ v3 + Open-Meteo** as the zero-cost, open-license core stack; allow **optional** Google Air Quality API as an opt-in commercial/hyperlocal provider if `GOOGLE_MAPS_API_KEY` is supplied.

---

## 4. Pollution Forecast & Winter Smog Meteorological Data

### 4.1 Forecast Capabilities (Open-Meteo / CAMS)
* **Horizon & Resolution:**
  * Global (`cams_global`): 5-day horizon, $0.4^\circ$ (~40–45 km), 3-hourly native (hourly interpolated in Open-Meteo), updated every 12h.
  * Europe (`cams_europe`): 4-day horizon, $0.1^\circ$ (~11 km), hourly, updated every 24h.
* **Pollutants:** `pm2_5`, `pm10`, `nitrogen_dioxide`, `sulphur_dioxide`, `carbon_monoxide`, `ozone`, plus `past_days` (up to recent archive days for yesterday comparisons).
* **Model Limitations:** Coarse 40–45 km grid cells outside Europe smooth out hyper-local street traffic canyons, localized biomass/crop-residue burning plumes, and sudden industrial spikes. Appropriate for **directional diurnal planning**, never pinpoint street guarantees.

### 4.2 Winter Smog & Atmospheric Inversion Meteorology (Open-Meteo Forecast API)
* **Official Endpoint:** `https://api.open-meteo.com/v1/forecast`
* **Verified Variables:**
  * Surface meteorology: `wind_speed_10m`, `wind_direction_10m`, `relative_humidity_2m`, `temperature_2m`, `surface_pressure`, `precipitation`
  * **Vertical / Mixing Indicators:**
    * `boundary_layer_height` (Planetary Boundary Layer height in meters `m`)
    * **Pressure-level temperatures:** `temperature_1000hPa`, `temperature_925hPa`, `temperature_850hPa` (°C)
* **Scientific Inversion Rule:**
  * **Never** claim a temperature inversion exists solely from low surface temperature or high humidity.
  * **Actual Inversion Requirement:** A thermal inversion indicator is triggered **only when** upper-air temperature exceeds surface/lower-level temperature (e.g., `temperature_925hPa > temperature_2m` or `temperature_850hPa > temperature_1000hPa`) **and/or** `boundary_layer_height` is shallow (e.g., `< 250 m`) paired with low `wind_speed_10m` (`< 2.0 m/s` / `< 7.2 km/h`) indicating poor dispersion / **Stagnation Risk**.
  * If upper-air pressure levels or `boundary_layer_height` are `null`/unavailable, hide the inversion badge and show `"Vertical mixing data unavailable"`.
* **Lower-Modelled-Pollution Ventilation Windows:**
  * Supported by scanning the next 24h hourly `pm2_5` forecast for the lowest consecutive 2-hour block relative to the daily curve.
  * **Mandatory Guardrail:** Label strictly as **"Lower Modelled Pollution Window (Estimated)"** with explicit uncertainty note (*"Modelled 40 km forecast — not guaranteed safe; verify outdoor odor/visibility and local sensor before opening windows"*).

---

## 5. Sustainability & Official Emission Factors

**Strict Rules:**
* Do **not** invent $\text{PM}_{2.5}$, $\text{PM}_{10}$, or $\text{NO}_x$ tailpipe factors where datasets only verify $\text{CO}_2$ / $\text{CO}_2\text{e}$.
* Do **not** claim an individual's trip switch causes a measurable drop in neighborhood AQI.
* Do **not** display unverified "health-exposure %" or "cigarette-equivalent" scores.

### 5.1 Verified Transport Emission Factors

| Mode | India Reference (India GHG Program / WRI-CII-TERI) | UK Reference (DESNZ / DEFRA 2024–2025) | US Reference (US EPA Emission Factors Hub 2024–2025, Table 10) | Notes & Assumptions |
| :--- | :--- | :--- | :--- | :--- |
| **Private Car** | Small petrol hatchback: ~`0.113–0.14` kg $\text{CO}_2$/veh-km; Mid-size petrol: ~`0.14–0.18` kg $\text{CO}_2$/veh-km | Average unknown-fuel car: `~0.165–0.173` kg $\text{CO}_2\text{e}$/veh-km | Passenger car: `0.299` kg $\text{CO}_2\text{e}$/veh-mile (`~0.186` kg $\text{CO}_2\text{e}$/veh-km) | Solo occupancy (1 passenger) unless carpool divider applied. |
| **Carpool** | Car factor ÷ occupants (e.g., 2 or 3 passengers) | Car factor ÷ occupants | Car factor ÷ occupants | Linear occupancy split assumption; explicitly shown in UI ledger. |
| **Two-Wheeler** | Commuter scooter/motorcycle (<135cc): `0.035–0.040` kg $\text{CO}_2$/veh-km | Small/Med/Large motorcycles: `0.08–0.13` kg $\text{CO}_2\text{e}$/veh-km | *Not listed separately in EPA Table 10* | India-first simulator uses India GHG Program `0.038` kg $\text{CO}_2$/km midpoint. |
| **City Bus** | Intra-city diesel bus: `~0.01516` kg $\text{CO}_2$/pax-km | Average local bus: `0.10385` kg $\text{CO}_2\text{e}$/pax-km | Bus (national avg): `0.067` kg $\text{CO}_2\text{e}$/pax-mile (`~0.042` kg/pax-km) | India bus factor reflects high average urban SRTU occupancy vs. UK/US. |
| **Metro / Rail** | Urban metro (grid-backed secondary estimate): `0.020–0.025` kg $\text{CO}_2$/pax-km | Light rail/tram: `0.02860` kg $\text{CO}_2\text{e}$/pax-km; National Rail: `0.03546` | Transit rail (subway/tram): `0.0935` kg $\text{CO}_2\text{e}$/pax-mile (`~0.058` kg/pax-km) | Electric traction depends on regional grid intensity; clearly tagged `Estimated`. |
| **Walk / Cycle** | `0.0` kg $\text{CO}_2$/pax-km (direct tailpipe) | `0.0` kg $\text{CO}_2\text{e}$/pax-km | `0.0` kg $\text{CO}_2\text{e}$/pax-mile | Zero direct operational emissions; during Severe smog (`AQI > 300`), warn against heavy outdoor exertion. |

*(Sources: [India GHG Program](https://indiaghgp.org/), [UK GOV Conversion Factors](https://www.gov.uk/government/collections/government-conversion-factors-for-company-reporting), [US EPA GHG Emission Factors Hub](https://www.epa.gov/climateleadership/ghg-emission-factors-hub))*

---

## 6. Public-Health & Household Guidance Sources

* **WHO Global Air Quality Guidelines (2021):** https://www.who.int/publications/i/item/9789240034228
  * 24-hour AQG benchmarks: $\text{PM}_{2.5} \le 15\ \mu\text{g/m}^3$, $\text{PM}_{10} \le 45\ \mu\text{g/m}^3$, $\text{NO}_2 \le 25\ \mu\text{g/m}^3$, $\text{SO}_2 \le 40\ \mu\text{g/m}^3$, $\text{CO} \le 4\ \text{mg/m}^3$; 8-hour $\text{O}_3 \le 100\ \mu\text{g/m}^3$ (with IT-1 to IT-4 interim milestones).
* **CPCB India NAQI Health Advisories:** 6 categories (*Good 0–50*, *Satisfactory 51–100*, *Moderate 101–200*, *Poor 201–300*, *Very Poor 301–400*, *Severe 401–500*) covering sensitive groups (children, older adults, heart/lung disease) vs. general public.
* **US EPA Indoor Air / Wildfire Smoke Guidance:** https://www.epa.gov/indoor-air-quality-iaq & https://www.epa.gov/air-research
  * Supports closing windows/recirculating HVAC during severe smog, creating a sealed **Clean Room**, sizing True HEPA cleaners by **CADR** (~2/3 of room sq ft smoke CADR), upgrading central HVAC to **MERV 13+**, building **DIY Corsi-Rosenthal Boxes** safely (post-2012 UL/ETL box fan, no extension cords, monitor clogged filters), and avoiding indoor combustion (gas/wood cooking, incense, candles).
* **Medical Disclaimer Policy:** All UI and AI responses explicitly state: *"General public-health guidance based on WHO, CPCB, and US EPA frameworks — not personalized medical advice. Consult a clinician for asthma/cardiopulmonary action plans."*

---

## 7. Provider Comparison Matrix

| Provider | Country Coverage | Data Type | Pollutants | Forecast | Historical | Auth | Price | Rate Limits | Licence | Key Limitations |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`data.gov.in` (CPCB)** | India | Observed (station sub-indices) | PM2.5, PM10, NO2, SO2, CO, O3, NH3 | No | No (live snapshot) | `api-key` | Free | Unspecified (throttle risk) | GODL-India | Occasional station dropouts / missing pollutants |
| **OpenAQ v3** | Global (incl. India) | Observed (ground sensors) | PM2.5, PM10, NO2, SO2, CO, O3, BC | No | Yes | `X-API-Key` | Free tier / Custom | 60/min, 2,000/hr | Per-source (`/v3/licenses`) | Sensor gaps; stale sensors must be filtered |
| **Open-Meteo AQ** | Global (`cams_global`) / EU (`cams_europe`) | Modelled (CAMS) | PM2.5, PM10, CO, NO2, SO2, O3, dust, AOD | Yes (4–5d) | Recent past days | None (non-comm.) | Free / \$29+ mo | 10,000/day (free) | CC BY 4.0 | ~40–45 km grid outside Europe smooths street peaks |
| **Open-Meteo Weather** | Global | Modelled NWP | Wind, RH, Temp, Pressure, `boundary_layer_height`, `temperature_{p}hPa` | Yes (up to 16d) | Archive API | None (non-comm.) | Free / \$29+ mo | 10,000/day (free) | CC BY 4.0 | Modelled atmospheric grid |
| **Google Air Quality API** | 100+ countries (incl. India) | Modelled fusion + LAQI | PM2.5, PM10, NO2, SO2, CO, O3 + 70 LAQIs | Yes | Yes (30d) | Cloud API Key | ~10k free/mo, then ~\$5/1k | 6,000 RPM | Google Maps ToS | Strict no-cache rules + mandatory Google attribution |
| **US EPA AirNow** | US, CA, MX (+ embassies) | Observed + Forecast | PM2.5, PM10, O3 | Yes | Yes | `API_KEY` | Free | Hourly cap | US Federal / Attribution | Unvalidated real-time; US-centric |
| **CAMS ADS** | Global | Modelled NetCDF/GRIB | 50+ species + aerosols | Yes (5d) | Reanalysis | ADS Key | Free | Queue-based | Copernicus License | Batch latency; unsuitable for sync web requests |
| **EEA Download** | Europe | Observed (E2a/E1a) | Regulated EU pollutants | No | Yes | None | Free | Fair use | CC BY 4.0 | Parquet batch files; not per-coord JSON |
| **UK-AIR SOS** | UK | Observed (in-situ) | Regulated UK pollutants | No | Yes | None | Free | Fair use | OGL v3.0 | Verbose OGC XML/SOS format |

### Ranked Integration Picks
1. **Primary India Observed Provider:** `data.gov.in` (CPCB Resource `3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69`), falling back to **OpenAQ v3** (`iso=IN` nearest station).
2. **Global Observed Measurement Provider:** **OpenAQ v3** (plus optional **AirNow** for US if key set).
3. **Forecast & Global Baseline Provider:** **Open-Meteo Air Quality API** (CAMS-backed, CC BY 4.0, free non-commercial, zero auth friction).
4. **Winter Smog & Inversion Meteorology Provider:** **Open-Meteo Weather Forecast API** (`boundary_layer_height`, `temperature_1000hPa`, `temperature_925hPa`, `temperature_850hPa`, `wind_speed_10m`, `wind_direction_10m`, `relative_humidity_2m`, `surface_pressure`, `precipitation`).
5. **Optional Commercial Hyperlocal Upgrade:** **Google Maps Air Quality API** (only when `GOOGLE_MAPS_API_KEY` is explicitly enabled and Google attribution + non-caching compliance are met).
6. **Emission-Factor Reference Providers:** **India GHG Program** (for India profiles/two-wheelers) + **UK DESNZ/DEFRA** + **US EPA Emission Factors Hub**.

---

## 8. Final Source-of-Truth Architecture for BreatheWise

1. **Location Resolution (`src/lib/location/`):**
   * Call Open-Meteo Geocoding API (`300ms` debounce + `AbortController`) → extract `name`, `country_code`, `lat`, `lon`, `timezone`.
2. **Country Provider Registry (`src/lib/aqi/registry.ts`):**
   * Maps `country_code` → `{ indexStandard, primaryObservedProvider, fallbackObservedProvider, forecastProvider: 'open-meteo' }`.
   * `IN` → India NAQI (`data.gov.in` → `OpenAQ v3` → `Open-Meteo` modelled-only fallback).
   * `US/CA/MX` → US EPA AQI (`AirNow` → `OpenAQ v3` → `Open-Meteo`).
   * `GB/EU` → UK DAQI / EU AQI (`OpenAQ v3` → `Open-Meteo cams_europe`).
   * Default → WHO 2021 / Local station (`OpenAQ v3` → `Open-Meteo cams_global`).
3. **Data Normalization & Provenance (`src/schemas/air-quality.ts`):**
   * Normalize every record into a strict Zod-validated union carrying: `provenance: 'observed' | 'modelled' | 'estimated'`, `sourceName`, `license`, `attributionText`, `stationName`, `distanceKm`, `observedAtIso`, `stalenessMinutes`.
4. **Freshness, Validation & Failure Policy:**
   * **Fresh:** `< 90 min` since `observedAtIso` → `Live`.
   * **Stale:** `90 min – 6 hours` → `Stale` banner with timestamp & retry action.
   * **Expired / Missing:** `> 6 hours` or `< 3` pollutants for India NAQI → downgrade gracefully to `Partial / Modelled Outlook` or `No Data`.
   * **Demo Mode Fallback:** Deterministic labelled **Demonstration Mode** dataset if user enables Demo Mode or external providers time out and user switches to Demo.
5. **Caching & Attribution:**
   * Server-side in-memory TTL cache keyed by rounded coordinates (`lat.toFixed(2),lon.toFixed(2)`): **15 minutes** for Open-Meteo & OpenAQ/data.gov.in. *(Never persistently cache Google Air Quality payloads if Google provider is active.)*
   * Footer & Provenance Drawer dynamically render mandatory attribution strings (`Open-Meteo & CAMS (CC BY 4.0)`, `CPCB via data.gov.in (GODL-India)`, `OpenAQ`).
6. **Secret Management & Environment Variables (`.env.example` — Never Commit Real Keys):**
   ```env
   # Required for AI assistant (server-side only; NEVER prefix with NEXT_PUBLIC_)
   GEMINI_API_KEY=

   # Recommended for live India CPCB & Global Ground Stations (server-side only)
   DATA_GOV_IN_API_KEY=
   OPENAQ_API_KEY=

   # Optional regional/commercial enhancements (server-side only)
   AIRNOW_API_KEY=
   GOOGLE_MAPS_AIR_QUALITY_API_KEY=

   # App mode: "live" (default with graceful fallback) or "demo" (deterministic demo)
   NEXT_PUBLIC_DEFAULT_DATA_MODE=demo
   ```
7. **Estimated Running Cost:**
   * **\$0/month** for hackathon, evaluation, and non-commercial usage using **Open-Meteo (free tier 10k/day)** + **`data.gov.in` (free)** + **OpenAQ v3 (free 2k/hr)** + **Gemini API free/low-cost tier**.
   * Commercial production upgrades only apply if exceeding Open-Meteo non-commercial terms (\$29/mo) or enabling Google Maps Air Quality API beyond free monthly quota.
