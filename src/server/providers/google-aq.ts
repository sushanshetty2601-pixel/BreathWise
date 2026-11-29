import type {
  LocationResult,
  PollutantId,
  PollutantMeasurement,
  ProviderStatusItem,
  StationObservation,
} from "../../schemas/air-quality.ts";
import {
  categorizeAqi,
  computeIndiaNaqi,
  resolveCountryStandard,
} from "../../lib/aqi/naqi.ts";
import { classifyFetchException } from "./cache.ts";
import { buildPollutant } from "./open-meteo.ts";

/**
 * Fetches current modelled conditions and pollutant concentrations from Google Maps Air Quality API.
 * Returns null cleanly if the API key is unconfigured.
 *
 * @param location - Target coordinates and metadata.
 * @returns Optional StationObservation representing the local grid cell, plus provider health status.
 */
export async function fetchGoogleAirQuality(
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
