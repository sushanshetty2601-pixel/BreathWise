import type {
  AirQualityBundle,
  AttributionRecord,
  DailyForecastPoint,
  HourlyForecastPoint,
  LocationResult,
  PollutantId,
  PollutantMeasurement,
  ProviderId,
  ProviderStatusItem,
  StationObservation,
  ThermalComparisonPlace,
  ThermalGridPoint,
  ThermalMapResponse,
} from "../schemas/air-quality.ts";
import { buildDemoAirQualityBundle } from "../lib/aqi/demo-data.ts";
import { CURATED_LOCATIONS } from "../lib/aqi/locations.ts";
import {
  categorizeAqi,
  computeIndiaNaqi,
  computeIndiaSubIndex,
  resolveCountryStandard,
  WHO_2021_GUIDELINES,
} from "../lib/aqi/naqi.ts";
import { analyzeWinterSmog } from "../lib/aqi/winter-smog.ts";
import { aggregateDailyPollutantForecast } from "../lib/aqi/forecast.ts";

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const AQI_TTL_MS = 15 * 60 * 1000; // 15-minute coordinate-keyed TTL cache
const aqiCache = new Map<string, CacheEntry<AirQualityBundle>>();
const thermalCache = new Map<string, CacheEntry<ThermalMapResponse>>();
let lastKnownProviderStatuses: ProviderStatusItem[] = [];

/**
 * Returns the most recent upstream provider health statuses observed by the server.
 *
 * @returns Array of provider status records with diagnostic latency and health states.
 */
export function getLastKnownProviderStatuses(): ProviderStatusItem[] {
  return [...lastKnownProviderStatuses];
}

/**
 * Classifies thrown fetch errors into network connectivity failure vs upstream provider error.
 *
 * @param err - Thrown error or rejection value.
 * @param providerId - Stable provider identifier (e.g., 'open_meteo', 'openaq').
 * @param providerName - Human-readable provider name for logging and display.
 * @returns Structured ProviderStatusItem with status classification and timestamp.
 */
export function classifyFetchException(
  err: unknown,
  providerId: ProviderId,
  providerName: string,
): ProviderStatusItem {
  const checkedAtIso = new Date().toISOString();
  const name = err instanceof Error ? err.name : "";
  const msg = err instanceof Error ? err.message : String(err);
  const isNetwork =
    name === "AbortError" ||
    name === "TypeError" ||
    /fetch failed|econnrefused|enotfound|etimedout|eai_again|network|socket|timeout/i.test(msg);

  return {
    id: providerId,
    name: providerName,
    status: isNetwork ? "network_unavailable" : "upstream_error",
    httpStatus: null,
    detail: isNetwork
      ? `Network unavailable or timed out while reaching ${providerName}.`
      : `${providerName} returned an unexpected upstream failure.`,
    checkedAtIso,
  };
}

/**
 * Clears the server-side 15-minute TTL air quality cache (for tests or forced refresh).
 */
export function clearAqiCache(): void {
  aqiCache.clear();
  thermalCache.clear();
  lastKnownProviderStatuses = [];
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

/**
 * Resolves city/neighborhood search queries via Open-Meteo Geocoding API with
 * instant curated fallback if upstream geocoding is unreachable.
 *
 * @param query - User location query string.
 * @returns Ranked list of resolved locations with ISO country codes and timezones.
 */
export async function searchLocations(query: string): Promise<LocationResult[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    return [...CURATED_LOCATIONS];
  }

  const lower = trimmed.toLowerCase();
  const curatedMatches = CURATED_LOCATIONS.filter(
    (loc) =>
      loc.name.toLowerCase().includes(lower) ||
      (loc.admin1?.toLowerCase().includes(lower) ?? false) ||
      loc.country.toLowerCase().includes(lower),
  );

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      trimmed,
    )}&count=8&language=en&format=json`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{
          id?: number;
          name?: string;
          admin1?: string;
          country?: string;
          country_code?: string;
          latitude?: number;
          longitude?: number;
          timezone?: string;
        }>;
      };

      const apiLocations: LocationResult[] = (json.results ?? [])
        .filter(
          (r): r is Required<Pick<typeof r, "name" | "country_code" | "latitude" | "longitude">> & typeof r =>
            typeof r.name === "string" &&
            typeof r.country_code === "string" &&
            typeof r.latitude === "number" &&
            typeof r.longitude === "number",
        )
        .map((r, idx) => ({
          id: `om-${r.id ?? idx}-${r.latitude.toFixed(2)}`,
          name: r.name,
          admin1: r.admin1,
          country: r.country ?? r.country_code,
          countryCode: r.country_code.toUpperCase(),
          latitude: Math.round(r.latitude * 10000) / 10000,
          longitude: Math.round(r.longitude * 10000) / 10000,
          timezone: r.timezone ?? "UTC",
          source: "Open-Meteo Geocoding API (CC BY 4.0)",
        }));

      if (apiLocations.length > 0) {
        return apiLocations;
      }
    }
  } catch {
    // Fall through gracefully to curated matches
  }

  return curatedMatches.length > 0 ? curatedMatches : [...CURATED_LOCATIONS.slice(0, 4)];
}

/**
 * Resolves raw GPS/map coordinates into city, region, and ISO country metadata.
 *
 * @param latitude - Latitude (-90 to 90).
 * @param longitude - Longitude (-180 to 180).
 * @returns Resolved LocationResult.
 */
export async function reverseGeocode(
  latitude: number,
  longitude: number,
): Promise<LocationResult> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=jsonv2&accept-language=en`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "BreatheWise/1.0 (urban-air-quality-research)",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        address?: {
          city?: string;
          town?: string;
          village?: string;
          suburb?: string;
          state?: string;
          country?: string;
          country_code?: string;
        };
      };
      const addr = json.address;
      if (addr && addr.country_code) {
        const name =
          addr.city ?? addr.town ?? addr.village ?? addr.suburb ?? "Selected Coordinates";
        return {
          id: `geo-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
          name,
          admin1: addr.state,
          country: addr.country ?? addr.country_code.toUpperCase(),
          countryCode: addr.country_code.toUpperCase(),
          latitude: Math.round(latitude * 10000) / 10000,
          longitude: Math.round(longitude * 10000) / 10000,
          timezone: "UTC",
          source: "OpenStreetMap Nominatim Reverse Geocode",
        };
      }
    }
  } catch {
    // Fallback to nearest curated preset or coordinate label
  }

  let nearest = CURATED_LOCATIONS[0]!;
  let minKm = Number.POSITIVE_INFINITY;
  for (const preset of CURATED_LOCATIONS) {
    const d = haversineKm(latitude, longitude, preset.latitude, preset.longitude);
    if (d < minKm) {
      minKm = d;
      nearest = preset;
    }
  }

  if (minKm < 80) {
    return {
      ...nearest,
      id: `near-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
      latitude: Math.round(latitude * 10000) / 10000,
      longitude: Math.round(longitude * 10000) / 10000,
    };
  }

  return {
    id: `coord-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
    name: `Location (${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°)`,
    country: "Global",
    countryCode: "XX",
    latitude: Math.round(latitude * 10000) / 10000,
    longitude: Math.round(longitude * 10000) / 10000,
    timezone: "UTC",
    source: "Coordinate Resolution",
  };
}

function normalizeIpAddress(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("::ffff:")) {
    return trimmed.slice(7);
  }
  return trimmed;
}

function isPublicRoutableIp(ip: string): boolean {
  if (!ip || ip === "unknown" || ip === "::1" || ip === "127.0.0.1") {
    return false;
  }
  if (
    ip.startsWith("10.") ||
    ip.startsWith("192.168.") ||
    ip.startsWith("169.254.") ||
    ip.startsWith("fc") ||
    ip.startsWith("fd") ||
    ip.startsWith("fe80:")
  ) {
    return false;
  }
  const m172 = /^172\.(\d+)\./.exec(ip);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return false;
  }
  return true;
}

/**
 * Automatically resolves an approximate city from a public client IP address
 * when browser GPS geolocation is blocked or unavailable in an embedded frame.
 */
export async function detectApproximateLocation(rawIp: string): Promise<{
  detected: boolean;
  location: LocationResult | null;
  reason?: string;
}> {
  const ip = normalizeIpAddress(rawIp);
  if (!isPublicRoutableIp(ip)) {
    return {
      detected: false,
      location: null,
      reason: "local_or_private_network",
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        city?: string;
        region?: string;
        country?: string;
        country_code?: string;
        latitude?: string;
        longitude?: string;
        timezone?: string;
      };
      const lat = Number(json.latitude);
      const lon = Number(json.longitude);
      if (json.city && json.country_code && Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          detected: true,
          location: {
            id: `ip-${lat.toFixed(2)}-${lon.toFixed(2)}`,
            name: json.city,
            admin1: json.region || undefined,
            country: json.country ?? json.country_code,
            countryCode: json.country_code.toUpperCase(),
            latitude: Math.round(lat * 10000) / 10000,
            longitude: Math.round(lon * 10000) / 10000,
            timezone: json.timezone || "UTC",
            source: "Approximate Network Location",
          },
        };
      }
    }
  } catch {
    // Fall through to secondary IP provider
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        success?: boolean;
        city?: string;
        region?: string;
        country?: string;
        country_code?: string;
        latitude?: number;
        longitude?: number;
        timezone?: { id?: string };
      };
      if (
        json.success &&
        json.city &&
        json.country_code &&
        typeof json.latitude === "number" &&
        typeof json.longitude === "number"
      ) {
        return {
          detected: true,
          location: {
            id: `ip-${json.latitude.toFixed(2)}-${json.longitude.toFixed(2)}`,
            name: json.city,
            admin1: json.region || undefined,
            country: json.country ?? json.country_code,
            countryCode: json.country_code.toUpperCase(),
            latitude: Math.round(json.latitude * 10000) / 10000,
            longitude: Math.round(json.longitude * 10000) / 10000,
            timezone: json.timezone?.id || "UTC",
            source: "Approximate Network Location",
          },
        };
      }
    }
  } catch {
    // Ignore errors and return undetected cleanly
  }

  return {
    detected: false,
    location: null,
    reason: "lookup_unavailable",
  };
}

function buildPollutant(
  id: PollutantId,
  label: string,
  value: number | null,
  unit: string,
  provenance: "observed" | "modelled" | "estimated",
  sourceName: string,
): PollutantMeasurement {
  const clean = value !== null && Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
  const guideline = WHO_2021_GUIDELINES[id];
  const whoLimit = guideline?.limit ?? null;
  return {
    id,
    label,
    value: clean,
    unit,
    subIndex: computeIndiaSubIndex(id, clean),
    who24hGuideline: whoLimit,
    whoRatio: clean !== null && whoLimit ? Math.round((clean / whoLimit) * 10) / 10 : null,
    provenance,
    sourceName,
  };
}

async function fetchOpenMeteoData(
  lat: number,
  lon: number,
  countryCode: string,
): Promise<{
  data: {
    hourly: HourlyForecastPoint[];
    dailyForecast: DailyForecastPoint[];
    attributions: AttributionRecord[];
    timezone: string | null;
  } | null;
  status: ProviderStatusItem;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  const checkedAtIso = new Date().toISOString();

  try {
    const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,european_aqi,us_aqi&forecast_days=7&past_days=1&timezone=auto`;
    const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,relative_humidity_2m,surface_pressure,precipitation,wind_speed_10m,wind_direction_10m,boundary_layer_height,temperature_1000hPa,temperature_925hPa,temperature_850hPa&forecast_days=2&past_days=1&wind_speed_unit=ms&timezone=auto`;

    const [aqRes, wxRes] = await Promise.all([
      fetch(aqUrl, { signal: controller.signal }),
      fetch(wxUrl, { signal: controller.signal }),
    ]);
    clearTimeout(timer);

    if (!aqRes.ok) {
      return {
        data: null,
        status: {
          id: "open_meteo",
          name: "Open-Meteo CAMS",
          status: "upstream_error",
          httpStatus: aqRes.status,
          detail: `Open-Meteo Air Quality API returned HTTP ${aqRes.status}.`,
          checkedAtIso,
        },
      };
    }

    const aqJson = (await aqRes.json()) as {
      timezone?: string;
      hourly?: {
        time?: string[];
        pm10?: Array<number | null>;
        pm2_5?: Array<number | null>;
        carbon_monoxide?: Array<number | null>;
        nitrogen_dioxide?: Array<number | null>;
        sulphur_dioxide?: Array<number | null>;
        ozone?: Array<number | null>;
        european_aqi?: Array<number | null>;
        us_aqi?: Array<number | null>;
      };
    };

    const wxJson = wxRes.ok
      ? ((await wxRes.json()) as {
          hourly?: {
            time?: string[];
            temperature_2m?: Array<number | null>;
            relative_humidity_2m?: Array<number | null>;
            surface_pressure?: Array<number | null>;
            precipitation?: Array<number | null>;
            wind_speed_10m?: Array<number | null>;
            wind_direction_10m?: Array<number | null>;
            boundary_layer_height?: Array<number | null>;
            temperature_1000hPa?: Array<number | null>;
            temperature_925hPa?: Array<number | null>;
            temperature_850hPa?: Array<number | null>;
          };
        })
      : {};

    const times = aqJson.hourly?.time ?? [];
    if (times.length === 0) {
      return {
        data: null,
        status: {
          id: "open_meteo",
          name: "Open-Meteo CAMS",
          status: "no_stations",
          httpStatus: aqRes.status,
          detail: "Open-Meteo returned an empty hourly timeline.",
          checkedAtIso,
        },
      };
    }

    const nowMs = Date.now();
    // Slice ~12 past hours + 24 forecast hours centered near current hour
    let currentIdx = times.findIndex((t) => new Date(t).getTime() >= nowMs - 30 * 60 * 1000);
    if (currentIdx < 0) currentIdx = Math.max(0, times.length - 24);
    const startIdx = Math.max(0, currentIdx - 12);
    const endIdx = Math.min(times.length, currentIdx + 24);

    const wxByTime = new Map<string, number>();
    const wxTimes = wxJson.hourly?.time ?? [];
    wxTimes.forEach((t, i) => wxByTime.set(t, i));

    const hourly: HourlyForecastPoint[] = [];
    for (let i = startIdx; i < endIdx; i += 1) {
      const timeIso = times[i];
      if (!timeIso) continue;
      const wi = wxByTime.get(timeIso) ?? i;
      const pm25 = aqJson.hourly?.pm2_5?.[i] ?? null;
      const pm10 = aqJson.hourly?.pm10?.[i] ?? null;
      const coUg = aqJson.hourly?.carbon_monoxide?.[i] ?? null;
      const coMg = coUg !== null ? Math.round((coUg / 1000) * 100) / 100 : null;
      const no2 = aqJson.hourly?.nitrogen_dioxide?.[i] ?? null;
      const so2 = aqJson.hourly?.sulphur_dioxide?.[i] ?? null;
      const o3 = aqJson.hourly?.ozone?.[i] ?? null;

      hourly.push({
        timeIso,
        isForecast: i >= currentIdx,
        pm25,
        pm10,
        no2,
        so2,
        co: coMg,
        o3,
        europeanAqi: aqJson.hourly?.european_aqi?.[i] ?? null,
        usAqi: aqJson.hourly?.us_aqi?.[i] ?? null,
        indiaNaqiEstimate: computeIndiaSubIndex("pm25", pm25),
        windSpeedMs: wxJson.hourly?.wind_speed_10m?.[wi] ?? null,
        windDirectionDeg: wxJson.hourly?.wind_direction_10m?.[wi] ?? null,
        relativeHumidity: wxJson.hourly?.relative_humidity_2m?.[wi] ?? null,
        temperatureC: wxJson.hourly?.temperature_2m?.[wi] ?? null,
        surfacePressureHpa: wxJson.hourly?.surface_pressure?.[wi] ?? null,
        precipitationMm: wxJson.hourly?.precipitation?.[wi] ?? null,
        boundaryLayerHeightM: wxJson.hourly?.boundary_layer_height?.[wi] ?? null,
        temp1000hPa: wxJson.hourly?.temperature_1000hPa?.[wi] ?? null,
        temp925hPa: wxJson.hourly?.temperature_925hPa?.[wi] ?? null,
        temp850hPa: wxJson.hourly?.temperature_850hPa?.[wi] ?? null,
      });
    }

    const isEurope = new Set([
      "GB", "FR", "DE", "IT", "ES", "NL", "BE", "PL", "SE", "AT", "DK", "FI", "IE", "PT", "GR",
    ]).has(countryCode.toUpperCase());

    const attributions: AttributionRecord[] = [
      {
        provider: isEurope
          ? "Open-Meteo Air Quality (CAMS Europe ~11 km)"
          : "Open-Meteo Air Quality (CAMS Global ~40 km)",
        license: "CC BY 4.0",
        attributionText: "Air quality forecast via Open-Meteo & Copernicus Atmosphere Monitoring Service (CAMS).",
        documentationUrl: "https://open-meteo.com/en/docs/air-quality-api",
        provenance: "modelled",
      },
      {
        provider: "Open-Meteo Weather & Upper-Air Forecast",
        license: "CC BY 4.0",
        attributionText: "Wind, boundary layer height, and pressure-level temperatures via Open-Meteo.",
        documentationUrl: "https://open-meteo.com/en/docs",
        provenance: "modelled",
      },
    ];

    const dailyForecast = aggregateDailyPollutantForecast(aqJson.hourly, currentIdx, 7);

    return {
      data: {
        hourly,
        dailyForecast,
        attributions,
        timezone: typeof aqJson.timezone === "string" ? aqJson.timezone : null,
      },
      status: {
        id: "open_meteo",
        name: "Open-Meteo CAMS",
        status: "ok",
        httpStatus: aqRes.status,
        detail: wxRes.ok
          ? "Live atmospheric & meteorological feeds active."
          : `Air quality active; weather dispersion feed returned HTTP ${wxRes.status}.`,
        checkedAtIso,
      },
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      data: null,
      status: classifyFetchException(err, "open_meteo", "Open-Meteo CAMS"),
    };
  }
}

async function fetchIndiaDataGovStations(
  location: LocationResult,
): Promise<{ stations: StationObservation[]; status: ProviderStatusItem }> {
  const apiKey = process.env.DATA_GOV_IN_API_KEY?.trim();
  const checkedAtIso = new Date().toISOString();
  if (!apiKey) {
    return {
      stations: [],
      status: {
        id: "cpcb",
        name: "CPCB (data.gov.in)",
        status: "unconfigured",
        httpStatus: null,
        detail: "CPCB API key is not configured on this server.",
        checkedAtIso,
      },
    };
  }
  if (location.countryCode.toUpperCase() !== "IN") {
    return {
      stations: [],
      status: {
        id: "cpcb",
        name: "CPCB (data.gov.in)",
        status: "no_stations",
        httpStatus: null,
        detail: "India-only monitoring network (outside coverage area).",
        checkedAtIso,
      },
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const cityFilter = encodeURIComponent(location.name);
    const url = `https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69?api-key=${encodeURIComponent(
      apiKey,
    )}&format=json&limit=100&filters[city]=${cityFilter}`;

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        stations: [],
        status: {
          id: "cpcb",
          name: "CPCB (data.gov.in)",
          status: "upstream_error",
          httpStatus: res.status,
          detail: `CPCB (data.gov.in) returned HTTP ${res.status}.`,
          checkedAtIso,
        },
      };
    }

    const json = (await res.json()) as {
      records?: Array<{
        station?: string;
        city?: string;
        latitude?: string;
        longitude?: string;
        last_update?: string;
        pollutant_id?: string;
        pollutant_avg?: string;
      }>;
    };

    const grouped = new Map<
      string,
      {
        name: string;
        lat: number;
        lon: number;
        lastUpdate: string;
        readings: Map<PollutantId, number>;
      }
    >();

    for (const rec of json.records ?? []) {
      const stationName = rec.station?.trim();
      const lat = Number(rec.latitude);
      const lon = Number(rec.longitude);
      const val = Number(rec.pollutant_avg);
      if (!stationName || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(val)) {
        continue;
      }

      const rawId = (rec.pollutant_id ?? "").toUpperCase();
      let pid: PollutantId | null = null;
      if (rawId === "PM2.5") pid = "pm25";
      else if (rawId === "PM10") pid = "pm10";
      else if (rawId === "NO2") pid = "no2";
      else if (rawId === "SO2") pid = "so2";
      else if (rawId === "CO") pid = "co";
      else if (rawId === "OZONE" || rawId === "O3") pid = "o3";
      else if (rawId === "NH3") pid = "nh3";

      if (!pid) continue;

      const entry = grouped.get(stationName) ?? {
        name: stationName,
        lat,
        lon,
        lastUpdate: rec.last_update ?? new Date().toISOString(),
        readings: new Map<PollutantId, number>(),
      };
      entry.readings.set(pid, val);
      grouped.set(stationName, entry);
    }

    const stations: StationObservation[] = [];
    let idx = 0;
    for (const entry of grouped.values()) {
      const pollutants: PollutantMeasurement[] = [
        buildPollutant("pm25", "PM2.5", entry.readings.get("pm25") ?? null, "µg/m³", "observed", "CPCB via data.gov.in"),
        buildPollutant("pm10", "PM10", entry.readings.get("pm10") ?? null, "µg/m³", "observed", "CPCB via data.gov.in"),
        buildPollutant("no2", "NO₂", entry.readings.get("no2") ?? null, "µg/m³", "observed", "CPCB via data.gov.in"),
        buildPollutant("so2", "SO₂", entry.readings.get("so2") ?? null, "µg/m³", "observed", "CPCB via data.gov.in"),
        buildPollutant("co", "CO", entry.readings.get("co") ?? null, "mg/m³", "observed", "CPCB via data.gov.in"),
        buildPollutant("o3", "O₃", entry.readings.get("o3") ?? null, "µg/m³", "observed", "CPCB via data.gov.in"),
      ].filter((p) => p.value !== null);

      const naqi = computeIndiaNaqi(pollutants);
      const parsedDate = new Date(entry.lastUpdate);
      const observedIso = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();
      const stalenessMinutes = Math.max(
        0,
        Math.round((Date.now() - new Date(observedIso).getTime()) / 60000),
      );

      stations.push({
        id: `cpcb-${idx++}`,
        name: entry.name,
        city: location.name,
        countryCode: "IN",
        latitude: entry.lat,
        longitude: entry.lon,
        distanceKm: haversineKm(location.latitude, location.longitude, entry.lat, entry.lon),
        observedAtIso: observedIso,
        stalenessMinutes,
        aqi: naqi.aqi,
        aqiValid: naqi.valid,
        indexStandard: "IN_NAQI",
        category: categorizeAqi(naqi.aqi, "IN_NAQI"),
        primaryPollutant: naqi.primaryPollutant,
        pollutants,
        provenance: "observed",
        sourceName: "CPCB via data.gov.in",
        license: "GODL-India",
      });
    }

    const sorted = stations.sort((a, b) => a.distanceKm - b.distanceKm);
    return {
      stations: sorted,
      status: {
        id: "cpcb",
        name: "CPCB (data.gov.in)",
        status: sorted.length > 0 ? "ok" : "no_stations",
        httpStatus: res.status,
        detail:
          sorted.length > 0
            ? `${sorted.length} official CPCB monitoring ${sorted.length === 1 ? "station" : "stations"} returned.`
            : `No CPCB stations found matching ${location.name}.`,
        checkedAtIso,
      },
    };
  } catch (err) {
    return {
      stations: [],
      status: classifyFetchException(err, "cpcb", "CPCB (data.gov.in)"),
    };
  }
}

async function fetchOpenAqStations(
  location: LocationResult,
): Promise<{ stations: StationObservation[]; status: ProviderStatusItem }> {
  const apiKey = process.env.OPENAQ_API_KEY?.trim();
  const checkedAtIso = new Date().toISOString();
  if (!apiKey) {
    return {
      stations: [],
      status: {
        id: "openaq",
        name: "OpenAQ v3",
        status: "unconfigured",
        httpStatus: null,
        detail: "OpenAQ API key is not configured on this server.",
        checkedAtIso,
      },
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://api.openaq.org/v3/locations?coordinates=${location.latitude},${location.longitude}&radius=25000&limit=10`;
    const res = await fetch(url, {
      headers: { "X-API-Key": apiKey },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        stations: [],
        status: {
          id: "openaq",
          name: "OpenAQ v3",
          status: "upstream_error",
          httpStatus: res.status,
          detail: `OpenAQ v3 API returned HTTP ${res.status}.`,
          checkedAtIso,
        },
      };
    }

    const json = (await res.json()) as {
      results?: Array<{
        id: number;
        name?: string;
        locality?: string;
        coordinates?: { latitude: number; longitude: number };
        datetimeLast?: { utc?: string };
        sensors?: Array<{
          id?: number;
          parameter?: { name?: string; units?: string };
          latest?: { value?: number };
        }>;
      }>;
    };

    const { standard } = resolveCountryStandard(location.countryCode);
    const nowMs = Date.now();
    const rawResults = json.results ?? [];

    // OpenAQ v3 /v3/locations often omits inline sensor.latest values; fetch /locations/:id/latest
    // in parallel for up to 5 nearest non-stale stations so real ground readings plot on the map.
    const candidates = rawResults
      .map((loc) => {
        const lat = loc.coordinates?.latitude;
        const lon = loc.coordinates?.longitude;
        if (typeof lat !== "number" || typeof lon !== "number") return null;
        const observedIso = loc.datetimeLast?.utc ?? new Date().toISOString();
        const stalenessMinutes = Math.max(
          0,
          Math.round((nowMs - new Date(observedIso).getTime()) / 60000),
        );
        return {
          loc,
          lat,
          lon,
          observedIso,
          stalenessMinutes,
          distanceKm: haversineKm(location.latitude, location.longitude, lat, lon),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    const latestByLocId = new Map<
      number,
      Array<{ sensorsId?: number; value?: number; datetime?: { utc?: string } }>
    >();

    const recentNeedingLatest = candidates
      .filter(
        (c) =>
          c.stalenessMinutes <= 360 &&
          !(c.loc.sensors ?? []).some((s) => typeof s.latest?.value === "number"),
      )
      .slice(0, 5);

    if (recentNeedingLatest.length > 0) {
      await Promise.allSettled(
        recentNeedingLatest.map(async (c) => {
          const latestCtrl = new AbortController();
          const latestTimer = setTimeout(() => latestCtrl.abort(), 3500);
          try {
            const latestRes = await fetch(
              `https://api.openaq.org/v3/locations/${c.loc.id}/latest`,
              {
                headers: { "X-API-Key": apiKey },
                signal: latestCtrl.signal,
              },
            );
            clearTimeout(latestTimer);
            if (!latestRes.ok) return;
            const latestJson = (await latestRes.json()) as {
              results?: Array<{ sensorsId?: number; value?: number; datetime?: { utc?: string } }>;
            };
            if (Array.isArray(latestJson.results)) {
              latestByLocId.set(c.loc.id, latestJson.results);
            }
          } catch {
            clearTimeout(latestTimer);
          }
        }),
      );
    }

    const stations: StationObservation[] = [];

    for (const item of candidates) {
      const { loc, lat, lon, distanceKm } = item;
      let observedIso = item.observedIso;
      const sensorParamById = new Map<number, string>();
      const readings = new Map<PollutantId, number>();

      const recordValue = (paramName: string, val: number) => {
        if (!Number.isFinite(val) || val < 0) return;
        if (paramName === "pm25") readings.set("pm25", val);
        else if (paramName === "pm10") readings.set("pm10", val);
        else if (paramName === "no2") readings.set("no2", val);
        else if (paramName === "so2") readings.set("so2", val);
        else if (paramName === "co") readings.set("co", val > 20 ? val / 1000 : val);
        else if (paramName === "o3") readings.set("o3", val);
      };

      for (const s of loc.sensors ?? []) {
        const pname = (s.parameter?.name ?? "").toLowerCase();
        if (typeof s.id === "number" && pname) {
          sensorParamById.set(s.id, pname);
        }
        if (typeof s.latest?.value === "number") {
          recordValue(pname, s.latest.value);
        }
      }

      const latestReadings = latestByLocId.get(loc.id);
      if (latestReadings) {
        for (const r of latestReadings) {
          if (typeof r.sensorsId === "number" && typeof r.value === "number") {
            const pname = sensorParamById.get(r.sensorsId);
            if (pname) recordValue(pname, r.value);
            if (r.datetime?.utc) observedIso = r.datetime.utc;
          }
        }
      }

      const stalenessMinutes = Math.max(
        0,
        Math.round((Date.now() - new Date(observedIso).getTime()) / 60000),
      );

      const pollutants: PollutantMeasurement[] = [
        buildPollutant("pm25", "PM2.5", readings.get("pm25") ?? null, "µg/m³", "observed", "OpenAQ v3"),
        buildPollutant("pm10", "PM10", readings.get("pm10") ?? null, "µg/m³", "observed", "OpenAQ v3"),
        buildPollutant("no2", "NO₂", readings.get("no2") ?? null, "µg/m³", "observed", "OpenAQ v3"),
        buildPollutant("so2", "SO₂", readings.get("so2") ?? null, "µg/m³", "observed", "OpenAQ v3"),
        buildPollutant("co", "CO", readings.get("co") ?? null, "mg/m³", "observed", "OpenAQ v3"),
        buildPollutant("o3", "O₃", readings.get("o3") ?? null, "µg/m³", "observed", "OpenAQ v3"),
      ].filter((p) => p.value !== null);

      const naqi = computeIndiaNaqi(pollutants);

      stations.push({
        id: `openaq-${loc.id}`,
        name: loc.name ?? `OpenAQ Station #${loc.id}`,
        city: loc.locality ?? location.name,
        countryCode: location.countryCode,
        latitude: lat,
        longitude: lon,
        distanceKm,
        observedAtIso: observedIso,
        stalenessMinutes,
        aqi: naqi.aqi,
        aqiValid: naqi.valid,
        indexStandard: standard,
        category: categorizeAqi(naqi.aqi, standard),
        primaryPollutant: naqi.primaryPollutant,
        pollutants,
        provenance: "observed",
        sourceName: "OpenAQ v3",
        license: "Upstream Station License via OpenAQ",
      });
    }

    const activeCount = stations.filter(
      (s) => s.stalenessMinutes <= 360 && s.pollutants.some((p) => p.value !== null),
    ).length;
    return {
      stations,
      status: {
        id: "openaq",
        name: "OpenAQ v3",
        status: activeCount > 0 ? "ok" : "no_stations",
        httpStatus: res.status,
        detail:
          activeCount > 0
            ? `${activeCount} live OpenAQ monitoring ${activeCount === 1 ? "station" : "stations"} within 25 km.`
            : stations.length > 0
              ? `Found ${stations.length} OpenAQ locations nearby, without active readings in the last 6 hours.`
              : "No OpenAQ monitors reporting within 25 km.",
        checkedAtIso,
      },
    };
  } catch (err) {
    return {
      stations: [],
      status: classifyFetchException(err, "openaq", "OpenAQ v3"),
    };
  }
}

async function fetchGoogleAirQuality(
  location: LocationResult,
): Promise<{ station: StationObservation | null; status: ProviderStatusItem }> {
  const apiKey = process.env.GOOGLE_MAPS_AIR_QUALITY_API_KEY?.trim();
  const checkedAtIso = new Date().toISOString();
  if (!apiKey) {
    return {
      station: null,
      status: {
        id: "google_aq",
        name: "Google Air Quality (Optional)",
        status: "unconfigured",
        httpStatus: null,
        detail: "Optional Google Air Quality key not set; skipped cleanly.",
        checkedAtIso,
      },
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `https://airquality.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(
      apiKey,
    )}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: {
          latitude: location.latitude,
          longitude: location.longitude,
        },
        extraComputations: ["LOCAL_AQI", "POLLUTANT_CONCENTRATION"],
        languageCode: "en",
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        station: null,
        status: {
          id: "google_aq",
          name: "Google Air Quality (Optional)",
          status: "upstream_error",
          httpStatus: res.status,
          detail: `Google Air Quality API returned HTTP ${res.status}.`,
          checkedAtIso,
        },
      };
    }

    const json = (await res.json()) as {
      dateTime?: string;
      indexes?: Array<{ code?: string; aqi?: number; dominantPollutant?: string }>;
      pollutants?: Array<{
        code?: string;
        concentration?: { value?: number; units?: string };
      }>;
    };

    const readings = new Map<PollutantId, number>();
    for (const item of json.pollutants ?? []) {
      const code = (item.code ?? "").toLowerCase();
      const rawVal = item.concentration?.value;
      const units = (item.concentration?.units ?? "").toUpperCase();
      if (typeof rawVal !== "number" || !Number.isFinite(rawVal)) continue;

      if (code === "pm25") {
        readings.set("pm25", rawVal);
      } else if (code === "pm10") {
        readings.set("pm10", rawVal);
      } else if (code === "no2") {
        readings.set("no2", units === "PARTS_PER_BILLION" ? rawVal * 1.88 : rawVal);
      } else if (code === "so2") {
        readings.set("so2", units === "PARTS_PER_BILLION" ? rawVal * 2.62 : rawVal);
      } else if (code === "o3") {
        readings.set("o3", units === "PARTS_PER_BILLION" ? rawVal * 1.96 : rawVal);
      } else if (code === "co") {
        readings.set("co", units === "PARTS_PER_BILLION" ? rawVal * 0.001145 : rawVal);
      }
    }

    const pollutants: PollutantMeasurement[] = [
      buildPollutant("pm25", "PM2.5", readings.get("pm25") ?? null, "µg/m³", "modelled", "Google Air Quality"),
      buildPollutant("pm10", "PM10", readings.get("pm10") ?? null, "µg/m³", "modelled", "Google Air Quality"),
      buildPollutant("no2", "NO₂", readings.get("no2") ?? null, "µg/m³", "modelled", "Google Air Quality"),
      buildPollutant("so2", "SO₂", readings.get("so2") ?? null, "µg/m³", "modelled", "Google Air Quality"),
      buildPollutant("co", "CO", readings.get("co") ?? null, "mg/m³", "modelled", "Google Air Quality"),
      buildPollutant("o3", "O₃", readings.get("o3") ?? null, "µg/m³", "modelled", "Google Air Quality"),
    ].filter((p) => p.value !== null);

    if (pollutants.length === 0 && (!json.indexes || json.indexes.length === 0)) {
      return {
        station: null,
        status: {
          id: "google_aq",
          name: "Google Air Quality (Optional)",
          status: "no_stations",
          httpStatus: res.status,
          detail: "Google Air Quality returned no readings for this coordinate.",
          checkedAtIso,
        },
      };
    }

    const { standard } = resolveCountryStandard(location.countryCode);
    const naqi = computeIndiaNaqi(pollutants);
    const localIdx = json.indexes?.find((i) => i.code !== "uaqi") ?? json.indexes?.[0];
    const resolvedAqi =
      standard === "IN_NAQI" ? naqi.aqi : localIdx?.aqi ?? naqi.aqi;
    const observedIso = json.dateTime ?? new Date().toISOString();
    const stalenessMinutes = Math.max(
      0,
      Math.round((Date.now() - new Date(observedIso).getTime()) / 60000),
    );

    return {
      station: {
        id: "google-aq-current",
        name: `${location.name} (Google Air Quality Grid)`,
        city: location.name,
        countryCode: location.countryCode,
        latitude: location.latitude,
        longitude: location.longitude,
        distanceKm: 0,
        observedAtIso: observedIso,
        stalenessMinutes,
        aqi: resolvedAqi ?? null,
        aqiValid: resolvedAqi !== null && (standard !== "IN_NAQI" || naqi.valid),
        indexStandard: standard,
        category: categorizeAqi(resolvedAqi ?? null, standard),
        primaryPollutant: naqi.primaryPollutant ?? localIdx?.dominantPollutant?.toUpperCase() ?? null,
        pollutants,
        provenance: "modelled",
        sourceName: "Google Maps Air Quality API",
        license: "Google Maps Platform",
      },
      status: {
        id: "google_aq",
        name: "Google Air Quality (Optional)",
        status: "ok",
        httpStatus: res.status,
        detail: "Live regional index and pollutant concentrations active.",
        checkedAtIso,
      },
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      station: null,
      status: classifyFetchException(err, "google_aq", "Google Air Quality (Optional)"),
    };
  }
}

/**
 * Fetches normalized air quality, verified monitoring stations, dispersion telemetry,
 * and granular per-provider health diagnostics. Never generates fake stations or fake readings.
 *
 * @param location - Target coordinates, name, and administrative region.
 * @param mode - 'live' for real atmospheric provider telemetry, 'demo' for synthetic demonstration.
 * @returns Fully resolved AirQualityBundle adhering to AirQualityBundleSchema.
 */
export async function fetchAirQualityBundle(
  location: LocationResult,
  mode: "live" | "demo" = "live",
): Promise<AirQualityBundle> {
  if (mode === "demo") {
    return buildDemoAirQualityBundle(location);
  }

  const cacheKey = `${location.latitude.toFixed(2)},${location.longitude.toFixed(2)},${location.countryCode}`;
  const cached = aqiCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    lastKnownProviderStatuses = cached.value.providerStatuses ?? [];
    return { ...cached.value, cacheHit: true };
  }

  const [openMeteoRes, cpcbRes, openAqRes, googleAqRes] = await Promise.all([
    fetchOpenMeteoData(location.latitude, location.longitude, location.countryCode),
    fetchIndiaDataGovStations(location),
    fetchOpenAqStations(location),
    fetchGoogleAirQuality(location),
  ]);

  const openMeteo = openMeteoRes.data;
  const dataGovStations = cpcbRes.stations;
  const openAqStations = openAqRes.stations;
  const googleAqStation = googleAqRes.station;

  const providerStatuses: ProviderStatusItem[] = [
    openMeteoRes.status,
    openAqRes.status,
    cpcbRes.status,
    googleAqRes.status,
  ];
  lastKnownProviderStatuses = providerStatuses;

  const resolvedLocation: LocationResult =
    openMeteo?.timezone && (location.timezone === "UTC" || location.timezone === "auto")
      ? { ...location, timezone: openMeteo.timezone }
      : location.timezone === "auto"
        ? { ...location, timezone: "UTC" }
        : location;

  const { standard, label: standardLabel } = resolveCountryStandard(resolvedLocation.countryCode);
  const hourlyForecast = openMeteo?.hourly ?? [];
  const currentForecast =
    hourlyForecast.find((h) => h.isForecast) ?? hourlyForecast[0];

  const hasForecastReadings =
    currentForecast !== undefined &&
    (currentForecast.pm25 !== null ||
      currentForecast.pm10 !== null ||
      currentForecast.no2 !== null ||
      currentForecast.o3 !== null);

  const observedStations = [...dataGovStations, ...openAqStations];
  const hasObservedReadings = observedStations.some((s) =>
    s.pollutants.some((p) => p.value !== null),
  );
  const hasGoogleReadings = googleAqStation !== null;

  if (!hasForecastReadings && !hasObservedReadings && !hasGoogleReadings) {
    const failingSummaries = providerStatuses
      .filter((p) => p.status === "network_unavailable" || p.status === "upstream_error")
      .map((p) => `${p.name}: ${p.detail}`);

    return {
      location: resolvedLocation,
      dataState: "no_data",
      indexStandard: standard,
      indexStandardLabel: standardLabel,
      primaryAqi: null,
      aqiValid: false,
      aqiStatusNote:
        failingSummaries.length > 0
          ? failingSummaries.join(" ")
          : `No live air quality readings were returned for ${resolvedLocation.name}.`,
      category: "Unavailable",
      primaryPollutant: null,
      observedAtIso: new Date().toISOString(),
      stalenessMinutes: 0,
      provenance: "observed",
      attributions: [],
      stations: [],
      pollutants: [],
      hourlyForecast: [],
      dailyForecast: [],
      winterSmog: analyzeWinterSmog([]),
      providerStatuses,
      cacheHit: false,
    };
  }

  const activeObservedStations = observedStations.filter(
    (s) => s.stalenessMinutes <= 360 && s.pollutants.some((p) => p.value !== null),
  );

  // Only verified stations (CPCB / OpenAQ with recent readings) or explicitly configured
  // Google Air Quality appear as map station markers—never synthetic grid stations.
  const stations: StationObservation[] = [...activeObservedStations];
  if (googleAqStation) {
    stations.push(googleAqStation);
  }

  const primaryStation =
    activeObservedStations.find((s) => s.aqi !== null) ?? googleAqStation;

  let pollutants: PollutantMeasurement[] = [];
  let provenance: "observed" | "modelled" = "modelled";
  let observedAtIso = currentForecast?.timeIso ?? new Date().toISOString();
  let stalenessMinutes = 15;
  let primaryAqi: number | null = null;
  let aqiValid = false;
  let primaryPollutant: string | null = null;
  let aqiStatusNote: string | null = null;

  if (primaryStation) {
    pollutants = primaryStation.pollutants;
    provenance = primaryStation.provenance === "observed" ? "observed" : "modelled";
    observedAtIso = primaryStation.observedAtIso;
    stalenessMinutes = primaryStation.stalenessMinutes;
    primaryAqi = primaryStation.aqi;
    aqiValid = primaryStation.aqiValid;
    primaryPollutant = primaryStation.primaryPollutant;
  } else if (currentForecast) {
    pollutants = [
      buildPollutant("pm25", "PM2.5", currentForecast.pm25, "µg/m³", "modelled", "Open-Meteo CAMS"),
      buildPollutant("pm10", "PM10", currentForecast.pm10, "µg/m³", "modelled", "Open-Meteo CAMS"),
      buildPollutant("no2", "NO₂", currentForecast.no2, "µg/m³", "modelled", "Open-Meteo CAMS"),
      buildPollutant("so2", "SO₂", currentForecast.so2, "µg/m³", "modelled", "Open-Meteo CAMS"),
      buildPollutant("co", "CO", currentForecast.co, "mg/m³", "modelled", "Open-Meteo CAMS"),
      buildPollutant("o3", "O₃", currentForecast.o3, "µg/m³", "modelled", "Open-Meteo CAMS"),
    ];
    const naqi = computeIndiaNaqi(pollutants);
    primaryAqi =
      standard === "US_EPA"
        ? currentForecast.usAqi ?? naqi.aqi
        : standard === "EU_EAQI"
          ? currentForecast.europeanAqi ?? naqi.aqi
          : naqi.aqi;
    aqiValid = primaryAqi !== null;
    primaryPollutant = naqi.primaryPollutant;
    aqiStatusNote =
      "Modelled atmospheric conditions via Open-Meteo CAMS (no recent ground monitoring stations reported within 25 km).";
  }

  const dataState: AirQualityBundle["dataState"] =
    stalenessMinutes > 360 || (!primaryAqi && pollutants.every((p) => p.value === null))
      ? "no_data"
      : stalenessMinutes > 90
        ? "stale"
        : "live";

  if (dataState === "no_data" && !aqiStatusNote) {
    aqiStatusNote = `No recent live air quality readings were returned for ${resolvedLocation.name}.`;
  }

  const attributions: AttributionRecord[] = [...(openMeteo?.attributions ?? [])];
  if (googleAqStation) {
    attributions.unshift({
      provider: "Google Maps Air Quality API",
      license: "Google Maps Platform",
      attributionText: "Current air quality conditions and local index via Google Air Quality API.",
      documentationUrl: "https://developers.google.com/maps/documentation/air-quality",
      provenance: "modelled",
    });
  }
  if (dataGovStations.length > 0) {
    attributions.unshift({
      provider: "Central Pollution Control Board via data.gov.in",
      license: "GODL-India",
      attributionText: "Observed CAAQMS station telemetry via CPCB / data.gov.in (GODL-India).",
      documentationUrl: "https://data.gov.in/",
      provenance: "observed",
    });
  }
  if (openAqStations.length > 0) {
    attributions.unshift({
      provider: "OpenAQ v3 Ground Stations",
      license: "Upstream Station Licenses",
      attributionText: "Observed station readings mirrored via OpenAQ v3.",
      documentationUrl: "https://docs.openaq.org/",
      provenance: "observed",
    });
  }

  const bundle: AirQualityBundle = {
    location: resolvedLocation,
    dataState,
    indexStandard: standard,
    indexStandardLabel: standardLabel,
    primaryAqi,
    aqiValid,
    aqiStatusNote,
    category: categorizeAqi(primaryAqi, standard),
    primaryPollutant,
    observedAtIso,
    stalenessMinutes,
    provenance,
    attributions,
    stations,
    pollutants,
    hourlyForecast,
    dailyForecast: openMeteo?.dailyForecast ?? [],
    winterSmog: analyzeWinterSmog(hourlyForecast),
    providerStatuses,
    cacheHit: false,
  };

  aqiCache.set(cacheKey, {
    expiresAt: Date.now() + AQI_TTL_MS,
    value: bundle,
  });

  return bundle;
}

const REGIONAL_BENCHMARK_CITIES: readonly {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
}[] = [
  ...CURATED_LOCATIONS.map((c) => ({
    id: c.id,
    name: c.name,
    country: c.country,
    countryCode: c.countryCode,
    latitude: c.latitude,
    longitude: c.longitude,
  })),
  { id: "in-hyderabad", name: "Hyderabad", country: "India", countryCode: "IN", latitude: 17.385, longitude: 78.4867 },
  { id: "in-mysuru", name: "Mysuru", country: "India", countryCode: "IN", latitude: 12.2958, longitude: 76.6394 },
  { id: "in-kochi", name: "Kochi", country: "India", countryCode: "IN", latitude: 9.9312, longitude: 76.2673 },
  { id: "in-ahmedabad", name: "Ahmedabad", country: "India", countryCode: "IN", latitude: 23.0225, longitude: 72.5714 },
  { id: "jp-tokyo", name: "Tokyo", country: "Japan", countryCode: "JP", latitude: 35.6762, longitude: 139.6503 },
  { id: "sg-singapore", name: "Singapore", country: "Singapore", countryCode: "SG", latitude: 1.3521, longitude: 103.8198 },
];

/**
 * Fetches live multi-point Copernicus CAMS thermal heatmap points across the active region (7x7 grid)
 * plus regional and local sector comparison points showing which places currently have lower vs higher AQI.
 *
 * @param location - Active geographic center for the 7x7 spatial dispersion grid.
 * @returns ThermalMapResponse containing grid coordinates, AQI values, and sorted comparison places.
 */
export async function fetchThermalMapData(location: LocationResult): Promise<ThermalMapResponse> {
  const cacheKey = `thermal:${location.latitude.toFixed(2)},${location.longitude.toFixed(2)},${location.countryCode}`;
  const cached = thermalCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.value, cacheHit: true };
  }

  const { standard, label: standardLabel } = resolveCountryStandard(location.countryCode);

  // Build 7x7 spatial atmospheric grid (~+-0.66 deg around center = ~145 km x 145 km thermal span)
  const gridCoords: Array<{ lat: number; lon: number }> = [];
  const halfSpan = 0.66;
  const steps = 7;
  for (let r = 0; r < steps; r += 1) {
    for (let c = 0; c < steps; c += 1) {
      const lat = Math.max(-85, Math.min(85, location.latitude - halfSpan + (2 * halfSpan * r) / (steps - 1)));
      const lon = Math.max(-180, Math.min(180, location.longitude - halfSpan + (2 * halfSpan * c) / (steps - 1)));
      gridCoords.push({
        lat: Math.round(lat * 1000) / 1000,
        lon: Math.round(lon * 1000) / 1000,
      });
    }
  }

  // Local quadrant zones (~24 km N/S/E/W) + regional cities for "less vs more AQI" comparisons
  const zoneMeta: Array<{
    id: string;
    name: string;
    country: string;
    countryCode: string;
    latitude: number;
    longitude: number;
    scope: "local_zone" | "regional_city";
  }> = [
    {
      id: "zone-north",
      name: `${location.name} North`,
      country: location.country,
      countryCode: location.countryCode,
      latitude: Math.min(85, Math.round((location.latitude + 0.22) * 1000) / 1000),
      longitude: location.longitude,
      scope: "local_zone",
    },
    {
      id: "zone-east",
      name: `${location.name} East`,
      country: location.country,
      countryCode: location.countryCode,
      latitude: location.latitude,
      longitude: Math.min(180, Math.round((location.longitude + 0.22) * 1000) / 1000),
      scope: "local_zone",
    },
    {
      id: "zone-south",
      name: `${location.name} South`,
      country: location.country,
      countryCode: location.countryCode,
      latitude: Math.max(-85, Math.round((location.latitude - 0.22) * 1000) / 1000),
      longitude: location.longitude,
      scope: "local_zone",
    },
    {
      id: "zone-west",
      name: `${location.name} West`,
      country: location.country,
      countryCode: location.countryCode,
      latitude: location.latitude,
      longitude: Math.max(-180, Math.round((location.longitude - 0.22) * 1000) / 1000),
      scope: "local_zone",
    },
    ...REGIONAL_BENCHMARK_CITIES.map((city) => ({ ...city, scope: "regional_city" as const })),
  ];

  const allCoords = [
    ...gridCoords.map((g) => ({ latitude: g.lat, longitude: g.lon })),
    ...zoneMeta.map((z) => ({ latitude: z.latitude, longitude: z.longitude })),
  ];

  const latParam = allCoords.map((p) => p.latitude).join(",");
  const lonParam = allCoords.map((p) => p.longitude).join(",");
  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latParam}&longitude=${lonParam}&current=pm2_5,pm10,nitrogen_dioxide,ozone,european_aqi,us_aqi&timezone=auto`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        center: {
          latitude: location.latitude,
          longitude: location.longitude,
          city: location.name,
          countryCode: location.countryCode,
        },
        indexStandard: standard,
        indexStandardLabel: standardLabel,
        gridPoints: [],
        comparisons: [],
        generatedAtIso: new Date().toISOString(),
        cacheHit: false,
      };
    }

    type OpenMeteoBatchItem = {
      current?: {
        pm2_5?: number | null;
        pm10?: number | null;
        nitrogen_dioxide?: number | null;
        ozone?: number | null;
        european_aqi?: number | null;
        us_aqi?: number | null;
      };
    };

    const raw = (await res.json()) as OpenMeteoBatchItem | OpenMeteoBatchItem[];
    const items = Array.isArray(raw) ? raw : [raw];

    const resolveMetric = (c: OpenMeteoBatchItem["current"], targetStandard: typeof standard) => {
      const pm25 = typeof c?.pm2_5 === "number" ? Math.round(c.pm2_5 * 10) / 10 : null;
      const pm10 = typeof c?.pm10 === "number" ? Math.round(c.pm10 * 10) / 10 : null;
      const no2 = typeof c?.nitrogen_dioxide === "number" ? Math.round(c.nitrogen_dioxide * 10) / 10 : null;
      const o3 = typeof c?.ozone === "number" ? Math.round(c.ozone * 10) / 10 : null;

      const pollutants: PollutantMeasurement[] = [
        buildPollutant("pm25", "PM2.5", pm25, "µg/m³", "modelled", "Open-Meteo CAMS"),
        buildPollutant("pm10", "PM10", pm10, "µg/m³", "modelled", "Open-Meteo CAMS"),
        buildPollutant("no2", "NO₂", no2, "µg/m³", "modelled", "Open-Meteo CAMS"),
        buildPollutant("o3", "O₃", o3, "µg/m³", "modelled", "Open-Meteo CAMS"),
      ];
      const naqi = computeIndiaNaqi(pollutants);
      const aqi =
        targetStandard === "US_EPA"
          ? c?.us_aqi ?? naqi.aqi
          : targetStandard === "EU_EAQI"
            ? c?.european_aqi ?? naqi.aqi
            : naqi.aqi;

      return {
        aqi,
        pm25,
        pm10,
        no2,
        o3,
        category: categorizeAqi(aqi, targetStandard),
      };
    };

    const gridPoints: ThermalGridPoint[] = gridCoords.map((coord, idx) => {
      const metrics = resolveMetric(items[idx]?.current, standard);
      return {
        latitude: coord.lat,
        longitude: coord.lon,
        ...metrics,
      };
    });

    const comparisons: ThermalComparisonPlace[] = zoneMeta
      .map((meta, offset) => {
        const item = items[gridCoords.length + offset];
        const metrics = resolveMetric(item?.current, standard);
        return {
          id: meta.id,
          name: meta.name,
          country: meta.country,
          countryCode: meta.countryCode,
          latitude: meta.latitude,
          longitude: meta.longitude,
          ...metrics,
          distanceKm: haversineKm(location.latitude, location.longitude, meta.latitude, meta.longitude),
          scope: meta.scope,
        };
      })
      .filter((c) => c.aqi !== null)
      .sort((a, b) => (a.aqi ?? 9999) - (b.aqi ?? 9999));

    const payload: ThermalMapResponse = {
      center: {
        latitude: location.latitude,
        longitude: location.longitude,
        city: location.name,
        countryCode: location.countryCode,
      },
      indexStandard: standard,
      indexStandardLabel: standardLabel,
      gridPoints,
      comparisons,
      generatedAtIso: new Date().toISOString(),
      cacheHit: false,
    };

    thermalCache.set(cacheKey, {
      expiresAt: Date.now() + AQI_TTL_MS,
      value: payload,
    });

    return payload;
  } catch {
    clearTimeout(timer);
    return {
      center: {
        latitude: location.latitude,
        longitude: location.longitude,
        city: location.name,
        countryCode: location.countryCode,
      },
      indexStandard: standard,
      indexStandardLabel: standardLabel,
      gridPoints: [],
      comparisons: [],
      generatedAtIso: new Date().toISOString(),
      cacheHit: false,
    };
  }
}
