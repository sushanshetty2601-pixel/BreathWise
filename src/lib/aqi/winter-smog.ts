import type {
  HourlyForecastPoint,
  VentilationWindow,
  WinterSmogAnalysis,
} from "../../schemas/air-quality.ts";

/**
 * Analyzes hourly forecast and upper-air meteorological profiles for winter-smog stagnation
 * and atmospheric thermal inversions.
 *
 * Scientific Guardrail: Never claims a temperature inversion exists solely from surface
 * temperature or relative humidity. Requires vertical temperature profiles (925 hPa / 850 hPa
 * vs. surface / 1000 hPa) and/or planetary boundary layer height.
 *
 * @param hourlyForecast - Hourly modelled CAMS + weather forecast array.
 * @returns Structured winter smog analysis and lower-modelled-pollution ventilation window.
 */
export function analyzeWinterSmog(
  hourlyForecast: readonly HourlyForecastPoint[],
): WinterSmogAnalysis {
  const current = hourlyForecast.find((h) => h.isForecast) ?? hourlyForecast[0];

  if (!current) {
    return {
      stagnationRisk: "Unavailable",
      inversionStatus: "Vertical mixing data unavailable",
      inversionReason: "No hourly meteorological forecast points are currently available.",
      boundaryLayerHeightM: null,
      windSpeedMs: null,
      windDirectionDeg: null,
      relativeHumidity: null,
      temperatureC: null,
      surfacePressureHpa: null,
      temp925hPa: null,
      temp850hPa: null,
      ventilationWindow: null,
    };
  }

  const blh = current.boundaryLayerHeightM;
  const wind = current.windSpeedMs;
  const t2m = current.temperatureC;
  const t1000 = current.temp1000hPa;
  const t925 = current.temp925hPa;
  const t850 = current.temp850hPa;

  let inversionStatus: WinterSmogAnalysis["inversionStatus"] = "Vertical mixing data unavailable";
  let inversionReason =
    "Upper-air pressure-level temperatures and boundary layer height are unavailable for this feed.";

  const hasUpperAir =
    (t925 !== null && (t2m !== null || t1000 !== null)) ||
    (t850 !== null && t1000 !== null);

  if (hasUpperAir || blh !== null) {
    const aloftWarmerThanSurface =
      (t925 !== null && t2m !== null && t925 > t2m) ||
      (t925 !== null && t1000 !== null && t925 > t1000) ||
      (t850 !== null && t1000 !== null && t850 > t1000);

    if (aloftWarmerThanSurface) {
      inversionStatus = "Likely Thermal Inversion";
      inversionReason = `Modelled upper-air temperature (${t925 ?? t850}°C at 925/850 hPa) exceeds lower-layer air (${t2m ?? t1000}°C), trapping surface emissions.`;
    } else if (blh !== null && blh < 300) {
      inversionStatus = "Weak / Shallow Mixing";
      inversionReason = `Boundary layer height is shallow (${Math.round(blh)} m), limiting vertical dilution of particulate matter.`;
    } else {
      inversionStatus = "Normal Mixing";
      inversionReason =
        blh !== null
          ? `Vertical temperature lapse is negative and boundary layer height is ${Math.round(blh)} m.`
          : "Upper-air temperatures decrease normally with altitude.";
    }
  }

  let stagnationRisk: WinterSmogAnalysis["stagnationRisk"] = "Unavailable";
  if (wind !== null || blh !== null) {
    const lowWind = wind !== null && wind < 2.2;
    const modWind = wind !== null && wind < 4.0;
    const shallowLayer = blh !== null && blh < 350;

    if ((lowWind && shallowLayer) || (lowWind && inversionStatus === "Likely Thermal Inversion")) {
      stagnationRisk = "High";
    } else if (lowWind || shallowLayer || modWind) {
      stagnationRisk = "Moderate";
    } else {
      stagnationRisk = "Low";
    }
  }

  const ventilationWindow = findLowerPollutionVentilationWindow(hourlyForecast);

  return {
    stagnationRisk,
    inversionStatus,
    inversionReason,
    boundaryLayerHeightM: blh,
    windSpeedMs: wind,
    windDirectionDeg: current.windDirectionDeg,
    relativeHumidity: current.relativeHumidity,
    temperatureC: t2m,
    surfacePressureHpa: current.surfacePressureHpa,
    temp925hPa: t925,
    temp850hPa: t850,
    ventilationWindow,
  };
}

/**
 * Scans the next 24 hours of modelled hourly PM2.5 forecasts to identify the lowest-pollution
 * consecutive 2-hour window for brief cross-ventilation.
 *
 * Guardrail: Never labels any window "guaranteed safe" — strictly tagged as a lower-modelled-pollution estimate.
 *
 * @param hourlyForecast - Hourly modelled forecast array.
 * @returns Lowest 2-hour PM2.5 window or null if forecast PM2.5 is missing.
 */
export function findLowerPollutionVentilationWindow(
  hourlyForecast: readonly HourlyForecastPoint[],
): VentilationWindow | null {
  const upcoming = hourlyForecast.filter((h) => h.isForecast && h.pm25 !== null).slice(0, 24);
  if (upcoming.length < 2) {
    return null;
  }

  let bestIndex = 0;
  let bestAvg = Number.POSITIVE_INFINITY;

  for (let i = 0; i < upcoming.length - 1; i += 1) {
    const first = upcoming[i];
    const second = upcoming[i + 1];
    if (!first || !second || first.pm25 === null || second.pm25 === null) {
      continue;
    }
    const avg = (first.pm25 + second.pm25) / 2;
    if (avg < bestAvg) {
      bestAvg = avg;
      bestIndex = i;
    }
  }

  const startPoint = upcoming[bestIndex];
  const endPoint = upcoming[bestIndex + 1];
  if (!startPoint || !endPoint || !Number.isFinite(bestAvg)) {
    return null;
  }

  const startLabel = formatHourRange(startPoint.timeIso, endPoint.timeIso);

  return {
    startIso: startPoint.timeIso,
    endIso: endPoint.timeIso,
    avgPm25: Math.round(bestAvg * 10) / 10,
    label: `Lower Modelled Pollution Window (${startLabel})`,
    disclaimer:
      "Modelled ~40 km CAMS outlook — not guaranteed safe. Check outdoor visibility, odor, and nearby observed sensors before opening windows.",
  };
}

function formatHourRange(startIso: string, endIso: string): string {
  const startDate = new Date(startIso);
  const endDate = new Date(endIso);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return `${startIso} – ${endIso}`;
  }
  const endPlus1 = new Date(endDate.getTime() + 60 * 60 * 1000);
  const fmt = (d: Date) =>
    d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${fmt(startDate)}–${fmt(endPlus1)}`;
}
