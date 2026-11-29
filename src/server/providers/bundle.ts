import type {
  AirQualityBundle,
  AttributionRecord,
  LocationResult,
  PollutantMeasurement,
  ProviderStatusItem,
  StationObservation,
} from "../../schemas/air-quality.ts";
import { buildDemoAirQualityBundle } from "../../lib/aqi/demo-data.ts";
import {
  categorizeAqi,
  computeIndiaNaqi,
  resolveCountryStandard,
} from "../../lib/aqi/naqi.ts";
import { analyzeWinterSmog } from "../../lib/aqi/winter-smog.ts";
import { aqiCache, AQI_TTL_MS, setLastKnownProviderStatuses } from "./cache.ts";
import { buildPollutant, fetchOpenMeteoData } from "./open-meteo.ts";
import { fetchIndiaDataGovStations } from "./cpcb.ts";
import { fetchOpenAqStations } from "./openaq.ts";
import { fetchGoogleAirQuality } from "./google-aq.ts";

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
    setLastKnownProviderStatuses(cached.value.providerStatuses ?? []);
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
  setLastKnownProviderStatuses(providerStatuses);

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
