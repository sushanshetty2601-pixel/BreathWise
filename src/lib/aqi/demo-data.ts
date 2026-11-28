import type {
  AirQualityBundle,
  DailyForecastPoint,
  HourlyForecastPoint,
  LocationResult,
  PollutantMeasurement,
  StationObservation,
} from "../../schemas/air-quality.ts";
import {
  categorizeAqi,
  computeIndiaNaqi,
  computeIndiaSubIndex,
  resolveCountryStandard,
  WHO_2021_GUIDELINES,
} from "./naqi.ts";
import { formatForecastDateLabel } from "./forecast.ts";
import { analyzeWinterSmog } from "./winter-smog.ts";

/**
 * Curated high-priority Indian and global city presets for instant selection
 * and deterministic offline/demo fallback.
 */
export const CURATED_LOCATIONS: readonly LocationResult[] = [
  {
    id: "in-bengaluru",
    name: "Bengaluru",
    admin1: "Karnataka",
    country: "India",
    countryCode: "IN",
    latitude: 12.9716,
    longitude: 77.5946,
    timezone: "Asia/Kolkata",
    source: "Curated India Preset",
  },
  {
    id: "in-delhi",
    name: "New Delhi",
    admin1: "Delhi",
    country: "India",
    countryCode: "IN",
    latitude: 28.6139,
    longitude: 77.209,
    timezone: "Asia/Kolkata",
    source: "Curated India Preset",
  },
  {
    id: "in-mumbai",
    name: "Mumbai",
    admin1: "Maharashtra",
    country: "India",
    countryCode: "IN",
    latitude: 19.076,
    longitude: 72.8777,
    timezone: "Asia/Kolkata",
    source: "Curated India Preset",
  },
  {
    id: "in-chennai",
    name: "Chennai",
    admin1: "Tamil Nadu",
    country: "India",
    countryCode: "IN",
    latitude: 13.0827,
    longitude: 80.2707,
    timezone: "Asia/Kolkata",
    source: "Curated India Preset",
  },
  {
    id: "in-pune",
    name: "Pune",
    admin1: "Maharashtra",
    country: "India",
    countryCode: "IN",
    latitude: 18.5204,
    longitude: 73.8567,
    timezone: "Asia/Kolkata",
    source: "Curated India Preset",
  },
  {
    id: "in-kolkata",
    name: "Kolkata",
    admin1: "West Bengal",
    country: "India",
    countryCode: "IN",
    latitude: 22.5726,
    longitude: 88.3639,
    timezone: "Asia/Kolkata",
    source: "Curated India Preset",
  },
  {
    id: "gb-london",
    name: "London",
    admin1: "England",
    country: "United Kingdom",
    countryCode: "GB",
    latitude: 51.5072,
    longitude: -0.1276,
    timezone: "Europe/London",
    source: "Curated Global Preset",
  },
  {
    id: "us-san-francisco",
    name: "San Francisco",
    admin1: "California",
    country: "United States",
    countryCode: "US",
    latitude: 37.7749,
    longitude: -122.4194,
    timezone: "America/Los_Angeles",
    source: "Curated Global Preset",
  },
];

interface DemoCityProfile {
  pm25Base: number;
  pm10Base: number;
  no2Base: number;
  so2Base: number;
  coBase: number;
  o3Base: number;
  windBase: number;
  blhBase: number;
  tempSurface: number;
  temp925: number;
  stations: Array<{ name: string; latOffset: number; lonOffset: number; factor: number }>;
}

const CITY_PROFILES: Record<string, DemoCityProfile> = {
  "New Delhi": {
    pm25Base: 168,
    pm10Base: 284,
    no2Base: 64,
    so2Base: 22,
    coBase: 2.3,
    o3Base: 38,
    windBase: 1.4,
    blhBase: 195,
    tempSurface: 13.8,
    temp925: 15.6,
    stations: [
      { name: "Anand Vihar — CPCB CAAQMS (Demo)", latOffset: 0.037, lonOffset: 0.106, factor: 1.24 },
      { name: "RK Puram — DPCC (Demo)", latOffset: -0.048, lonOffset: -0.025, factor: 1.05 },
      { name: "ITO Junction — CPCB (Demo)", latOffset: 0.015, lonOffset: 0.032, factor: 1.12 },
      { name: "Mandir Marg — DPCC (Demo)", latOffset: 0.024, lonOffset: -0.011, factor: 0.94 },
      { name: "Pusa Road — IMD (Demo)", latOffset: 0.026, lonOffset: -0.042, factor: 0.88 },
    ],
  },
  Bengaluru: {
    pm25Base: 46,
    pm10Base: 92,
    no2Base: 31,
    so2Base: 11,
    coBase: 1.1,
    o3Base: 48,
    windBase: 3.1,
    blhBase: 540,
    tempSurface: 22.4,
    temp925: 18.9,
    stations: [
      { name: "BTM Layout — KSPCB CAAQMS (Demo)", latOffset: -0.055, lonOffset: 0.016, factor: 1.08 },
      { name: "Silk Board — KSPCB (Demo)", latOffset: -0.054, lonOffset: 0.028, factor: 1.22 },
      { name: "Hebbal — KSPCB (Demo)", latOffset: 0.064, lonOffset: -0.004, factor: 0.96 },
      { name: "Jayanagar 5th Block — KSPCB (Demo)", latOffset: -0.049, lonOffset: -0.012, factor: 0.91 },
      { name: "Peenya Industrial — KSPCB (Demo)", latOffset: 0.056, lonOffset: -0.075, factor: 1.15 },
    ],
  },
  Mumbai: {
    pm25Base: 74,
    pm10Base: 146,
    no2Base: 45,
    so2Base: 18,
    coBase: 1.5,
    o3Base: 44,
    windBase: 2.6,
    blhBase: 380,
    tempSurface: 25.1,
    temp925: 22.0,
    stations: [
      { name: "Bandra Kurla Complex — MPCB (Demo)", latOffset: -0.01, lonOffset: -0.012, factor: 1.12 },
      { name: "Colaba — MPCB (Demo)", latOffset: -0.17, lonOffset: -0.06, factor: 0.86 },
      { name: "Worli — MPCB (Demo)", latOffset: -0.068, lonOffset: -0.061, factor: 0.95 },
      { name: "Sion — MPCB (Demo)", latOffset: -0.032, lonOffset: -0.016, factor: 1.19 },
    ],
  },
  London: {
    pm25Base: 14,
    pm10Base: 24,
    no2Base: 29,
    so2Base: 6,
    coBase: 0.4,
    o3Base: 52,
    windBase: 4.5,
    blhBase: 780,
    tempSurface: 8.2,
    temp925: 5.1,
    stations: [
      { name: "Marylebone Road — UK-AURN (Demo)", latOffset: 0.015, lonOffset: -0.027, factor: 1.25 },
      { name: "Bloomsbury — UK-AURN (Demo)", latOffset: 0.014, lonOffset: 0.002, factor: 1.0 },
      { name: "North Kensington — UK-AURN (Demo)", latOffset: 0.014, lonOffset: -0.086, factor: 0.88 },
    ],
  },
  "San Francisco": {
    pm25Base: 9.5,
    pm10Base: 18,
    no2Base: 18,
    so2Base: 3,
    coBase: 0.35,
    o3Base: 46,
    windBase: 5.2,
    blhBase: 860,
    tempSurface: 14.5,
    temp925: 11.4,
    stations: [
      { name: "Arkansas Street — BAAQMD (Demo)", latOffset: -0.009, lonOffset: 0.021, factor: 1.04 },
      { name: "Oakland West — BAAQMD (Demo)", latOffset: 0.039, lonOffset: 0.137, factor: 1.18 },
      { name: "San Rafael — BAAQMD (Demo)", latOffset: 0.198, lonOffset: -0.109, factor: 0.82 },
    ],
  },
};

function buildPollutantList(
  vals: { pm25: number; pm10: number; no2: number; so2: number; co: number; o3: number },
  provenance: "observed" | "modelled" | "estimated",
  sourceName: string,
): PollutantMeasurement[] {
  const specs: Array<{
    id: PollutantMeasurement["id"];
    label: string;
    value: number;
    unit: string;
  }> = [
    { id: "pm25", label: "PM2.5", value: vals.pm25, unit: "µg/m³" },
    { id: "pm10", label: "PM10", value: vals.pm10, unit: "µg/m³" },
    { id: "no2", label: "NO₂", value: vals.no2, unit: "µg/m³" },
    { id: "so2", label: "SO₂", value: vals.so2, unit: "µg/m³" },
    { id: "co", label: "CO", value: vals.co, unit: "mg/m³" },
    { id: "o3", label: "O₃", value: vals.o3, unit: "µg/m³" },
  ];

  return specs.map((s) => {
    const rounded = Math.round(s.value * 10) / 10;
    const guideline = WHO_2021_GUIDELINES[s.id];
    const whoLimit = guideline?.limit ?? null;
    return {
      id: s.id,
      label: s.label,
      value: rounded,
      unit: s.unit,
      subIndex: computeIndiaSubIndex(s.id, rounded),
      who24hGuideline: whoLimit,
      whoRatio: whoLimit ? Math.round((rounded / whoLimit) * 10) / 10 : null,
      provenance,
      sourceName,
    };
  });
}

/**
 * Generates a deterministic, clearly labeled Demonstration Mode AirQualityBundle
 * for any location, preserving strict provenance tags and realistic diurnal smog curves.
 *
 * @param location - Resolved target location.
 * @returns Complete Zod-compatible AirQualityBundle in `demo` state.
 */
export function buildDemoAirQualityBundle(location: LocationResult): AirQualityBundle {
  const profile: DemoCityProfile = CITY_PROFILES[location.name] ?? {
    pm25Base: 36,
    pm10Base: 68,
    no2Base: 28,
    so2Base: 9,
    coBase: 0.9,
    o3Base: 42,
    windBase: 2.9,
    blhBase: 480,
    tempSurface: 20.5,
    temp925: 17.8,
    stations: [
      { name: `${location.name} Central Monitor (Demo)`, latOffset: 0.012, lonOffset: 0.015, factor: 1.0 },
      { name: `${location.name} Ring Road Station (Demo)`, latOffset: -0.025, lonOffset: 0.032, factor: 1.18 },
      { name: `${location.name} Park Reference (Demo)`, latOffset: 0.028, lonOffset: -0.024, factor: 0.84 },
    ],
  };

  const now = new Date();
  now.setMinutes(0, 0, 0);
  const observedAtIso = now.toISOString();
  const { standard, label: standardLabel } = resolveCountryStandard(location.countryCode);

  const pollutants = buildPollutantList(
    {
      pm25: profile.pm25Base,
      pm10: profile.pm10Base,
      no2: profile.no2Base,
      so2: profile.so2Base,
      co: profile.coBase,
      o3: profile.o3Base,
    },
    "estimated",
    "BreatheWise Demonstration Dataset",
  );

  const naqi = computeIndiaNaqi(pollutants);
  const category = categorizeAqi(naqi.aqi, standard);

  const stations: StationObservation[] = profile.stations.map((st, idx) => {
    const stPollutants = buildPollutantList(
      {
        pm25: profile.pm25Base * st.factor,
        pm10: profile.pm10Base * st.factor,
        no2: profile.no2Base * st.factor,
        so2: profile.so2Base * st.factor,
        co: profile.coBase * st.factor,
        o3: profile.o3Base * (2 - st.factor * 0.8),
      },
      "estimated",
      "BreatheWise Demonstration Dataset",
    );
    const stAqi = computeIndiaNaqi(stPollutants);
    const dLat = st.latOffset * 111;
    const dLon = st.lonOffset * 111 * Math.cos((location.latitude * Math.PI) / 180);
    const dist = Math.round(Math.hypot(dLat, dLon) * 10) / 10;

    return {
      id: `demo-st-${idx}`,
      name: st.name,
      city: location.name,
      countryCode: location.countryCode,
      latitude: Math.round((location.latitude + st.latOffset) * 10000) / 10000,
      longitude: Math.round((location.longitude + st.lonOffset) * 10000) / 10000,
      distanceKm: dist,
      observedAtIso,
      stalenessMinutes: 12 + idx * 4,
      aqi: stAqi.aqi,
      aqiValid: stAqi.valid,
      indexStandard: standard,
      category: categorizeAqi(stAqi.aqi, standard),
      primaryPollutant: stAqi.primaryPollutant,
      pollutants: stPollutants,
      provenance: "estimated",
      sourceName: "BreatheWise Demonstration Dataset",
      license: "Sample Data for Demonstration",
    };
  });

  // 12 past hours + 24 forecast hours with realistic diurnal winter-smog curve
  const hourlyForecast: HourlyForecastPoint[] = [];
  for (let offset = -12; offset < 24; offset += 1) {
    const t = new Date(now.getTime() + offset * 60 * 60 * 1000);
    const hour = t.getHours();
    // Morning rush + overnight trapping peaks, afternoon dip
    const diurnalFactor =
      hour >= 13 && hour <= 16
        ? 0.68
        : (hour >= 7 && hour <= 10) || (hour >= 20 && hour <= 23)
          ? 1.24
          : 0.96;

    const pm25 = Math.round(profile.pm25Base * diurnalFactor * 10) / 10;
    const pm10 = Math.round(profile.pm10Base * diurnalFactor * 10) / 10;
    const no2 = Math.round(profile.no2Base * diurnalFactor * 10) / 10;
    const so2 = Math.round(profile.so2Base * 10) / 10;
    const co = Math.round(profile.coBase * diurnalFactor * 100) / 100;
    const o3 = Math.round((hour >= 12 && hour <= 16 ? profile.o3Base * 1.35 : profile.o3Base * 0.75) * 10) / 10;
    const blh = Math.round(profile.blhBase * (hour >= 12 && hour <= 16 ? 1.85 : 0.8));
    const wind = Math.round((profile.windBase * (hour >= 12 && hour <= 16 ? 1.35 : 0.85)) * 10) / 10;

    hourlyForecast.push({
      timeIso: t.toISOString(),
      isForecast: offset >= 0,
      pm25,
      pm10,
      no2,
      so2,
      co,
      o3,
      europeanAqi: Math.min(120, Math.round(pm25 * 0.85)),
      usAqi: Math.min(500, Math.round(pm25 * 2.1)),
      indiaNaqiEstimate: computeIndiaSubIndex("pm25", pm25),
      windSpeedMs: wind,
      windDirectionDeg: (285 + offset * 4) % 360,
      relativeHumidity: hour >= 12 && hour <= 16 ? 48 : 74,
      temperatureC: Math.round((profile.tempSurface + (hour >= 12 && hour <= 16 ? 3.5 : -1.2)) * 10) / 10,
      surfacePressureHpa: 1014,
      precipitationMm: 0,
      boundaryLayerHeightM: blh,
      temp1000hPa: profile.tempSurface,
      temp925hPa: profile.temp925,
      temp850hPa: profile.temp925 - 2.1,
    });
  }

  const dailyForecast: DailyForecastPoint[] = Array.from({ length: 7 }, (_, dayOffset) => {
    const dayDate = new Date(now.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    const dateIso = dayDate.toISOString().slice(0, 10);
    const wave = 1 + Math.sin((dayOffset + 1) * 0.85) * 0.14;
    return {
      dateIso,
      label: formatForecastDateLabel(dateIso),
      pm25: Math.round(profile.pm25Base * wave * 10) / 10,
      pm10: Math.round(profile.pm10Base * wave * 10) / 10,
      no2: Math.round(profile.no2Base * (0.94 + (dayOffset % 3) * 0.05) * 10) / 10,
      o3: Math.round(profile.o3Base * (1.06 - (dayOffset % 3) * 0.04) * 10) / 10,
      sampleHours: 24,
    };
  });

  return {
    location,
    dataState: "demo",
    indexStandard: standard,
    indexStandardLabel: standardLabel,
    primaryAqi: naqi.aqi,
    aqiValid: naqi.valid,
    aqiStatusNote: "Demonstration Mode active — deterministic representative dataset (switch to Live Mode in top bar or Settings).",
    category,
    primaryPollutant: naqi.primaryPollutant,
    observedAtIso,
    stalenessMinutes: 12,
    provenance: "estimated",
    attributions: [
      {
        provider: "BreatheWise Demonstration Dataset",
        license: "Demonstration Only",
        attributionText: "Representative scenario calibrated to CPCB/WHO/CAMS reference patterns.",
        documentationUrl: "https://cpcb.nic.in/",
        provenance: "estimated",
      },
    ],
    stations,
    pollutants,
    hourlyForecast,
    dailyForecast,
    winterSmog: analyzeWinterSmog(hourlyForecast),
    providerStatuses: [],
    cacheHit: false,
  };
}
