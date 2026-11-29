/**
 * Facade module re-exporting air quality and geocoding providers.
 *
 * Specific implementations are partitioned into focused, single-responsibility modules:
 * - cache.ts: In-memory coordinate TTL caches and provider status registry.
 * - geocoding.ts: Nominatim search, reverse-geocoding, and IP geo-detection.
 * - open-meteo.ts: Open-Meteo CAMS atmospheric dispersion model and weather telemetry.
 * - cpcb.ts: Official India CPCB CAAQMS station integration via data.gov.in.
 * - openaq.ts: Global ground station monitoring observations via OpenAQ v3.
 * - google-aq.ts: Google Maps Air Quality API integration.
 * - bundle.ts: Multi-provider reconciliation and normalization pipeline.
 * - thermal.ts: 7x7 spatial dispersion thermal grid and regional comparisons.
 */

export {
  clearAqiCache,
  classifyFetchException,
  getLastKnownProviderStatuses,
  setLastKnownProviderStatuses,
} from "./providers/cache.ts";

export {
  detectApproximateLocation,
  reverseGeocode,
  searchLocations,
} from "./providers/geocoding.ts";

export { fetchAirQualityBundle } from "./providers/bundle.ts";

export { fetchThermalMapData } from "./providers/thermal.ts";
