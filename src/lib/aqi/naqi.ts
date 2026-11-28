import type {
  AqiCategory,
  IndexStandard,
  PollutantId,
  PollutantMeasurement,
} from "../../schemas/air-quality.ts";

interface Breakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

/**
 * Official CPCB India National Air Quality Index (NAQI) 24-hour / 8-hour breakpoints.
 * Units: PM2.5, PM10, NO2, SO2, O3, NH3 in ug/m3; CO in mg/m3.
 */
const INDIA_NAQI_BREAKPOINTS: Record<PollutantId, readonly Breakpoint[]> = {
  pm25: [
    { cLow: 0, cHigh: 30, iLow: 0, iHigh: 50 },
    { cLow: 31, cHigh: 60, iLow: 51, iHigh: 100 },
    { cLow: 61, cHigh: 90, iLow: 101, iHigh: 200 },
    { cLow: 91, cHigh: 120, iLow: 201, iHigh: 300 },
    { cLow: 121, cHigh: 250, iLow: 301, iHigh: 400 },
    { cLow: 251, cHigh: 500, iLow: 401, iHigh: 500 },
  ],
  pm10: [
    { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
    { cLow: 51, cHigh: 100, iLow: 51, iHigh: 100 },
    { cLow: 101, cHigh: 250, iLow: 101, iHigh: 200 },
    { cLow: 251, cHigh: 350, iLow: 201, iHigh: 300 },
    { cLow: 351, cHigh: 430, iLow: 301, iHigh: 400 },
    { cLow: 431, cHigh: 800, iLow: 401, iHigh: 500 },
  ],
  no2: [
    { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
    { cLow: 41, cHigh: 80, iLow: 51, iHigh: 100 },
    { cLow: 81, cHigh: 180, iLow: 101, iHigh: 200 },
    { cLow: 181, cHigh: 280, iLow: 201, iHigh: 300 },
    { cLow: 281, cHigh: 400, iLow: 301, iHigh: 400 },
    { cLow: 401, cHigh: 800, iLow: 401, iHigh: 500 },
  ],
  so2: [
    { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
    { cLow: 41, cHigh: 80, iLow: 51, iHigh: 100 },
    { cLow: 81, cHigh: 380, iLow: 101, iHigh: 200 },
    { cLow: 381, cHigh: 800, iLow: 201, iHigh: 300 },
    { cLow: 801, cHigh: 1600, iLow: 301, iHigh: 400 },
    { cLow: 1601, cHigh: 2400, iLow: 401, iHigh: 500 },
  ],
  co: [
    { cLow: 0, cHigh: 1.0, iLow: 0, iHigh: 50 },
    { cLow: 1.1, cHigh: 2.0, iLow: 51, iHigh: 100 },
    { cLow: 2.1, cHigh: 10.0, iLow: 101, iHigh: 200 },
    { cLow: 10.1, cHigh: 17.0, iLow: 201, iHigh: 300 },
    { cLow: 17.1, cHigh: 34.0, iLow: 301, iHigh: 400 },
    { cLow: 34.1, cHigh: 60.0, iLow: 401, iHigh: 500 },
  ],
  o3: [
    { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
    { cLow: 51, cHigh: 100, iLow: 51, iHigh: 100 },
    { cLow: 101, cHigh: 168, iLow: 101, iHigh: 200 },
    { cLow: 169, cHigh: 208, iLow: 201, iHigh: 300 },
    { cLow: 209, cHigh: 748, iLow: 301, iHigh: 400 },
    { cLow: 749, cHigh: 1000, iLow: 401, iHigh: 500 },
  ],
  nh3: [
    { cLow: 0, cHigh: 200, iLow: 0, iHigh: 50 },
    { cLow: 201, cHigh: 400, iLow: 51, iHigh: 100 },
    { cLow: 401, cHigh: 800, iLow: 101, iHigh: 200 },
    { cLow: 801, cHigh: 1200, iLow: 201, iHigh: 300 },
    { cLow: 1201, cHigh: 1800, iLow: 301, iHigh: 400 },
    { cLow: 1801, cHigh: 2400, iLow: 401, iHigh: 500 },
  ],
};

/**
 * WHO 2021 24-hour (or 8-hour for O3) Air Quality Guideline reference thresholds.
 */
export const WHO_2021_GUIDELINES: Record<PollutantId, { limit: number; unit: string; window: string }> = {
  pm25: { limit: 15, unit: "µg/m³", window: "24h" },
  pm10: { limit: 45, unit: "µg/m³", window: "24h" },
  no2: { limit: 25, unit: "µg/m³", window: "24h" },
  so2: { limit: 40, unit: "µg/m³", window: "24h" },
  co: { limit: 4, unit: "mg/m³", window: "24h" },
  o3: { limit: 100, unit: "µg/m³", window: "8h" },
  nh3: { limit: 200, unit: "µg/m³", window: "24h (CPCB)" },
};

/**
 * Computes an India NAQI sub-index for a single pollutant concentration via linear interpolation.
 * @param pollutant - Pollutant identifier.
 * @param concentration - Concentration in µg/m³ (or mg/m³ for CO).
 * @returns Rounded sub-index (0-500) or null if invalid.
 */
export function computeIndiaSubIndex(
  pollutant: PollutantId,
  concentration: number | null,
): number | null {
  if (concentration === null || !Number.isFinite(concentration) || concentration < 0) {
    return null;
  }

  const bands = INDIA_NAQI_BREAKPOINTS[pollutant];
  for (const band of bands) {
    if (concentration <= band.cHigh) {
      const spanC = band.cHigh - band.cLow;
      if (spanC <= 0) return band.iLow;
      const ratio = Math.max(0, concentration - band.cLow) / spanC;
      return Math.round(band.iLow + ratio * (band.iHigh - band.iLow));
    }
  }
  return 500;
}

/**
 * Computes official India NAQI from a set of pollutant measurements, strictly enforcing
 * the CPCB validity rule: at least 3 pollutants reported AND at least one must be PM2.5 or PM10.
 * @param pollutants - Normalized pollutant readings.
 * @returns Computed AQI, validity flag, primary pollutant, and explanatory note.
 */
export function computeIndiaNaqi(pollutants: readonly PollutantMeasurement[]): {
  aqi: number | null;
  valid: boolean;
  primaryPollutant: string | null;
  note: string | null;
} {
  const validReadings = pollutants.filter(
    (p) => p.value !== null && Number.isFinite(p.value) && p.value >= 0,
  );
  const hasParticulate = validReadings.some((p) => p.id === "pm25" || p.id === "pm10");

  if (validReadings.length === 0) {
    return {
      aqi: null,
      valid: false,
      primaryPollutant: null,
      note: "No valid pollutant measurements available.",
    };
  }

  let maxSub = -1;
  let primary: string | null = null;
  for (const p of validReadings) {
    const sub = p.subIndex ?? computeIndiaSubIndex(p.id, p.value);
    if (sub !== null && sub > maxSub) {
      maxSub = sub;
      primary = p.label;
    }
  }

  if (validReadings.length < 3 || !hasParticulate) {
    return {
      aqi: null,
      valid: false,
      primaryPollutant: primary,
      note: `CPCB NAQI requires at least 3 pollutants including PM2.5 or PM10 (${validReadings.length} reported). Showing partial pollutant concentrations.`,
    };
  }

  return {
    aqi: maxSub >= 0 ? maxSub : null,
    valid: maxSub >= 0,
    primaryPollutant: primary,
    note: null,
  };
}

/**
 * Maps a numeric AQI value (0-500 scale) and standard to a standardized category label.
 * @param aqi - Numeric AQI value.
 * @param standard - Country-appropriate index standard.
 * @returns Category label.
 */
export function categorizeAqi(aqi: number | null, standard: IndexStandard = "IN_NAQI"): AqiCategory {
  if (aqi === null || !Number.isFinite(aqi) || aqi < 0) {
    return "Unavailable";
  }

  if (standard === "UK_DAQI") {
    if (aqi <= 3) return "Good";
    if (aqi <= 6) return "Moderate";
    if (aqi <= 9) return "Very Poor";
    return "Severe";
  }

  if (standard === "EU_EAQI") {
    if (aqi <= 20) return "Good";
    if (aqi <= 40) return "Satisfactory";
    if (aqi <= 60) return "Moderate";
    if (aqi <= 80) return "Poor";
    if (aqi <= 100) return "Very Poor";
    return "Severe";
  }

  // India NAQI & US EPA 0-500 ranges
  if (aqi <= 50) return "Good";
  if (aqi <= 100) return "Satisfactory";
  if (aqi <= 200) return "Moderate";
  if (aqi <= 300) return "Poor";
  if (aqi <= 400) return "Very Poor";
  return "Severe";
}

export interface CategoryVisualStyle {
  label: AqiCategory;
  hex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  patternId: string;
  iconKey: "shield-check" | "wind" | "alert-circle" | "alert-triangle" | "flame" | "octagon-alert" | "help-circle";
  guidanceSummary: string;
}

/**
 * Returns non-color-reliant visual tokens (color + icon + SVG hatch pattern + plain guidance)
 * for WCAG 2.2 AA accessibility.
 * @param category - Standardized AQI category.
 * @returns Visual and accessibility metadata.
 */
export function getCategoryVisuals(category: AqiCategory): CategoryVisualStyle {
  switch (category) {
    case "Good":
      return {
        label: "Good",
        hex: "#29B99A",
        bgClass: "bg-[#29B99A]/15",
        textClass: "text-[#6EE7CB]",
        borderClass: "border-[#29B99A]/45",
        patternId: "pattern-good",
        iconKey: "shield-check",
        guidanceSummary: "Clean atmospheric conditions suitable for outdoor activities and natural ventilation.",
      };
    case "Satisfactory":
      return {
        label: "Satisfactory",
        hex: "#45C6E8",
        bgClass: "bg-[#45C6E8]/15",
        textClass: "text-[#8CE0F7]",
        borderClass: "border-[#45C6E8]/45",
        patternId: "pattern-satisfactory",
        iconKey: "wind",
        guidanceSummary: "Generally acceptable air quality; sensitive individuals may notice mild irritation near heavy traffic.",
      };
    case "Moderate":
      return {
        label: "Moderate",
        hex: "#F1AC51",
        bgClass: "bg-[#F1AC51]/15",
        textClass: "text-[#F8CC8E]",
        borderClass: "border-[#F1AC51]/45",
        patternId: "pattern-moderate",
        iconKey: "alert-circle",
        guidanceSummary: "Children, older adults, and people with respiratory sensitivity should limit prolonged outdoor exertion.",
      };
    case "Poor":
      return {
        label: "Poor",
        hex: "#F97316",
        bgClass: "bg-[#F97316]/15",
        textClass: "text-[#FDBA74]",
        borderClass: "border-[#F97316]/45",
        patternId: "pattern-poor",
        iconKey: "alert-triangle",
        guidanceSummary: "Elevated particulate matter; keep windows closed during peak traffic and shift strenuous workouts indoors.",
      };
    case "Very Poor":
      return {
        label: "Very Poor",
        hex: "#EF6268",
        bgClass: "bg-[#EF6268]/15",
        textClass: "text-[#FCA5A9]",
        borderClass: "border-[#EF6268]/50",
        patternId: "pattern-very-poor",
        iconKey: "flame",
        guidanceSummary: "High respiratory strain on prolonged exposure. Seal indoor living spaces, filter air if possible, and wear a fitted N95 outdoors.",
      };
    case "Severe":
      return {
        label: "Severe",
        hex: "#C084FC",
        bgClass: "bg-[#EF6268]/20",
        textClass: "text-[#FECDD3]",
        borderClass: "border-[#EF6268]/65",
        patternId: "pattern-severe",
        iconKey: "octagon-alert",
        guidanceSummary: "Hazardous air episode affecting healthy and sensitive groups alike. Avoid outdoor exertion and prioritize filtered indoor air.",
      };
    default:
      return {
        label: "Unavailable",
        hex: "#73899E",
        bgClass: "bg-[#182A3F]",
        textClass: "text-[#A2B4C5]",
        borderClass: "border-[#263A50]",
        patternId: "pattern-unavailable",
        iconKey: "help-circle",
        guidanceSummary: "Composite AQI could not be verified from available station channels; inspect individual pollutant concentrations below.",
      };
  }
}

/**
 * Resolves the appropriate regional air quality index standard from an ISO-3166 country code.
 * Never substitutes a global index for a country's official methodology.
 * @param countryCode - Two-letter ISO country code.
 * @returns Standard identifier and human-readable label.
 */
export function resolveCountryStandard(countryCode: string): {
  standard: IndexStandard;
  label: string;
} {
  const code = countryCode.trim().toUpperCase();
  if (code === "IN") {
    return { standard: "IN_NAQI", label: "India NAQI (CPCB 0–500)" };
  }
  if (code === "US" || code === "CA" || code === "MX") {
    return { standard: "US_EPA", label: "US EPA AQI (0–500)" };
  }
  if (code === "GB") {
    return { standard: "UK_DAQI", label: "UK DAQI / European Context" };
  }
  const euCodes = new Set([
    "FR", "DE", "IT", "ES", "NL", "BE", "PL", "SE", "AT", "DK", "FI", "IE", "PT", "GR", "CZ", "RO", "HU",
  ]);
  if (euCodes.has(code)) {
    return { standard: "EU_EAQI", label: "European AQI (EEA / CAMS)" };
  }
  return { standard: "WHO_2021", label: "WHO 2021 & Local Baseline" };
}
