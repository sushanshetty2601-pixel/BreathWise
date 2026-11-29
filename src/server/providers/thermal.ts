import type {
  LocationResult,
  PollutantMeasurement,
  ThermalComparisonPlace,
  ThermalGridPoint,
  ThermalMapResponse,
} from "../../schemas/air-quality.ts";
import { CURATED_LOCATIONS } from "../../lib/aqi/locations.ts";
import {
  categorizeAqi,
  computeIndiaNaqi,
  resolveCountryStandard,
} from "../../lib/aqi/naqi.ts";
import { AQI_TTL_MS, haversineKm, thermalCache } from "./cache.ts";
import { buildPollutant } from "./open-meteo.ts";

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
