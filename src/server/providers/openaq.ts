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
import { classifyFetchException, haversineKm } from "./cache.ts";
import { buildPollutant } from "./open-meteo.ts";

/**
 * Fetches verified ground station observations from OpenAQ v3 within a 25km radius.
 * Queries individual station /latest sub-endpoints for active monitors if needed.
 *
 * @param location - Target coordinates and country metadata.
 * @returns List of active station observations and provider health status.
 */
export async function fetchOpenAqStations(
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
