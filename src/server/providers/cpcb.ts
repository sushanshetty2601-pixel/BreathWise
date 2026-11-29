import type {
  LocationResult,
  PollutantId,
  PollutantMeasurement,
  ProviderStatusItem,
  StationObservation,
} from "../../schemas/air-quality.ts";
import { categorizeAqi, computeIndiaNaqi } from "../../lib/aqi/naqi.ts";
import { classifyFetchException, haversineKm } from "./cache.ts";
import { buildPollutant } from "./open-meteo.ts";

/**
 * Fetches verified monitoring station telemetry from India's official CPCB / data.gov.in portal.
 *
 * @param location - Target location coordinates and country metadata.
 * @returns Array of station observations and provider health status.
 */
export async function fetchIndiaDataGovStations(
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
