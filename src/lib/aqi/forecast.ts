import type { DailyForecastPoint } from "../../schemas/air-quality.ts";

export interface OpenMeteoHourlySeries {
  time?: string[];
  pm2_5?: Array<number | null>;
  pm10?: Array<number | null>;
  nitrogen_dioxide?: Array<number | null>;
  ozone?: Array<number | null>;
}

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/**
 * Formats a calendar ISO date (`YYYY-MM-DD`) into a concise weekday/date label
 * deterministically in UTC so server and client formatting never shift across timezones.
 */
export function formatForecastDateLabel(dateIso: string): string {
  const parsed = new Date(`${dateIso}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  return DAY_LABEL_FORMATTER.format(parsed);
}

function meanRounded(values: number[]): number | null {
  if (values.length === 0) return null;
  const total = values.reduce((acc, v) => acc + v, 0);
  return Math.round((total / values.length) * 10) / 10;
}

/**
 * Aggregates hourly Open-Meteo Copernicus CAMS pollutant arrays from `startIndex` onward
 * into daily mean forecast points (up to `maxDays` days).
 *
 * Strictly omits calendar days where all pollutant series are null so unavailable tail days
 * are never fabricated as zeroes or interpolated estimates.
 *
 * @param hourly - Raw hourly object from Open-Meteo Air Quality API.
 * @param startIndex - Index of the current forecast hour in `hourly.time`.
 * @param maxDays - Maximum number of upcoming calendar days to include (default 7).
 * @returns Chronological daily forecast trajectory points.
 */
export function aggregateDailyPollutantForecast(
  hourly: OpenMeteoHourlySeries | undefined,
  startIndex: number,
  maxDays = 7,
): DailyForecastPoint[] {
  const times = hourly?.time ?? [];
  if (times.length === 0 || maxDays <= 0) return [];

  const buckets = new Map<
    string,
    {
      pm25: number[];
      pm10: number[];
      no2: number[];
      o3: number[];
      validHours: number;
    }
  >();

  const begin = Math.max(0, startIndex);
  for (let i = begin; i < times.length; i += 1) {
    const timeIso = times[i];
    if (!timeIso || timeIso.length < 10) continue;
    const dateIso = timeIso.slice(0, 10);

    let bucket = buckets.get(dateIso);
    if (!bucket) {
      if (buckets.size >= maxDays) continue;
      bucket = { pm25: [], pm10: [], no2: [], o3: [], validHours: 0 };
      buckets.set(dateIso, bucket);
    }

    const pm25 = hourly?.pm2_5?.[i];
    const pm10 = hourly?.pm10?.[i];
    const no2 = hourly?.nitrogen_dioxide?.[i];
    const o3 = hourly?.ozone?.[i];

    let hasAny = false;
    if (typeof pm25 === "number" && Number.isFinite(pm25)) {
      bucket.pm25.push(pm25);
      hasAny = true;
    }
    if (typeof pm10 === "number" && Number.isFinite(pm10)) {
      bucket.pm10.push(pm10);
      hasAny = true;
    }
    if (typeof no2 === "number" && Number.isFinite(no2)) {
      bucket.no2.push(no2);
      hasAny = true;
    }
    if (typeof o3 === "number" && Number.isFinite(o3)) {
      bucket.o3.push(o3);
      hasAny = true;
    }

    if (hasAny) {
      bucket.validHours += 1;
    }
  }

  const daily: DailyForecastPoint[] = [];
  for (const [dateIso, bucket] of buckets.entries()) {
    if (bucket.validHours === 0) continue;
    daily.push({
      dateIso,
      label: formatForecastDateLabel(dateIso),
      pm25: meanRounded(bucket.pm25),
      pm10: meanRounded(bucket.pm10),
      no2: meanRounded(bucket.no2),
      o3: meanRounded(bucket.o3),
      sampleHours: bucket.validHours,
    });
  }

  return daily;
}
