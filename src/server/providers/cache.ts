import type {
  AirQualityBundle,
  ProviderId,
  ProviderStatusItem,
  ThermalMapResponse,
} from "../../schemas/air-quality.ts";

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

export const AQI_TTL_MS = 15 * 60 * 1000; // 15-minute coordinate-keyed TTL cache
export const aqiCache = new Map<string, CacheEntry<AirQualityBundle>>();
export const thermalCache = new Map<string, CacheEntry<ThermalMapResponse>>();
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
 * Updates the recorded provider health statuses observed during a telemetry fetch.
 *
 * @param statuses - Array of updated provider status items.
 */
export function setLastKnownProviderStatuses(statuses: ProviderStatusItem[]): void {
  lastKnownProviderStatuses = statuses;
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

/**
 * Computes great-circle distance between two geographic coordinates using Haversine formula.
 *
 * @param lat1 - Latitude of origin point.
 * @param lon1 - Longitude of origin point.
 * @param lat2 - Latitude of destination point.
 * @param lon2 - Longitude of destination point.
 * @returns Distance in kilometers, rounded to 1 decimal place.
 */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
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
