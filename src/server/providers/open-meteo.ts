import type {
  AttributionRecord,
  DailyForecastPoint,
  HourlyForecastPoint,
  PollutantId,
  PollutantMeasurement,
  ProviderStatusItem,
} from "../../schemas/air-quality.ts";
import {
  computeIndiaSubIndex,
  WHO_2021_GUIDELINES,
} from "../../lib/aqi/naqi.ts";
import { aggregateDailyPollutantForecast } from "../../lib/aqi/forecast.ts";
import { classifyFetchException } from "./cache.ts";

export function buildPollutant(
  id: PollutantId,
  label: string,
  value: number | null,
  unit: string,
  provenance: "observed" | "modelled" | "estimated",
  sourceName: string,
): PollutantMeasurement {
  const clean = value !== null && Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
  const guideline = WHO_2021_GUIDELINES[id];
  const whoLimit = guideline?.limit ?? null;
  return {
    id,
    label,
    value: clean,
    unit,
    subIndex: computeIndiaSubIndex(id, clean),
    who24hGuideline: whoLimit,
    whoRatio: clean !== null && whoLimit ? Math.round((clean / whoLimit) * 10) / 10 : null,
    provenance,
    sourceName,
  };
}

export async function fetchOpenMeteoData(
  lat: number,
  lon: number,
  countryCode: string,
): Promise<{
  data: {
    hourly: HourlyForecastPoint[];
    dailyForecast: DailyForecastPoint[];
    attributions: AttributionRecord[];
    timezone: string | null;
  } | null;
  status: ProviderStatusItem;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  const checkedAtIso = new Date().toISOString();

  try {
    const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,european_aqi,us_aqi&forecast_days=7&past_days=1&timezone=auto`;
    const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,relative_humidity_2m,surface_pressure,precipitation,wind_speed_10m,wind_direction_10m,boundary_layer_height,temperature_1000hPa,temperature_925hPa,temperature_850hPa&forecast_days=2&past_days=1&wind_speed_unit=ms&timezone=auto`;

    const [aqRes, wxRes] = await Promise.all([
      fetch(aqUrl, { signal: controller.signal }),
      fetch(wxUrl, { signal: controller.signal }),
    ]);
    clearTimeout(timer);

    if (!aqRes.ok) {
      return {
        data: null,
        status: {
          id: "open_meteo",
          name: "Open-Meteo CAMS",
          status: "upstream_error",
          httpStatus: aqRes.status,
          detail: `Open-Meteo Air Quality API returned HTTP ${aqRes.status}.`,
          checkedAtIso,
        },
      };
    }

    const aqJson = (await aqRes.json()) as {
      timezone?: string;
      hourly?: {
        time?: string[];
        pm10?: Array<number | null>;
        pm2_5?: Array<number | null>;
        carbon_monoxide?: Array<number | null>;
        nitrogen_dioxide?: Array<number | null>;
        sulphur_dioxide?: Array<number | null>;
        ozone?: Array<number | null>;
        european_aqi?: Array<number | null>;
        us_aqi?: Array<number | null>;
      };
    };

    const wxJson = wxRes.ok
      ? ((await wxRes.json()) as {
          hourly?: {
            time?: string[];
            temperature_2m?: Array<number | null>;
            relative_humidity_2m?: Array<number | null>;
            surface_pressure?: Array<number | null>;
            precipitation?: Array<number | null>;
            wind_speed_10m?: Array<number | null>;
            wind_direction_10m?: Array<number | null>;
            boundary_layer_height?: Array<number | null>;
            temperature_1000hPa?: Array<number | null>;
            temperature_925hPa?: Array<number | null>;
            temperature_850hPa?: Array<number | null>;
          };
        })
      : {};

    const times = aqJson.hourly?.time ?? [];
    if (times.length === 0) {
      return {
        data: null,
        status: {
          id: "open_meteo",
          name: "Open-Meteo CAMS",
          status: "no_stations",
          httpStatus: aqRes.status,
          detail: "Open-Meteo returned an empty hourly timeline.",
          checkedAtIso,
        },
      };
    }

    const nowMs = Date.now();
    // Slice ~12 past hours + 24 forecast hours centered near current hour
    let currentIdx = times.findIndex((t) => new Date(t).getTime() >= nowMs - 30 * 60 * 1000);
    if (currentIdx < 0) currentIdx = Math.max(0, times.length - 24);
    const startIdx = Math.max(0, currentIdx - 12);
    const endIdx = Math.min(times.length, currentIdx + 24);

    const wxByTime = new Map<string, number>();
    const wxTimes = wxJson.hourly?.time ?? [];
    wxTimes.forEach((t, i) => wxByTime.set(t, i));

    const hourly: HourlyForecastPoint[] = [];
    for (let i = startIdx; i < endIdx; i += 1) {
      const timeIso = times[i];
      if (!timeIso) continue;
      const wi = wxByTime.get(timeIso) ?? i;
      const pm25 = aqJson.hourly?.pm2_5?.[i] ?? null;
      const pm10 = aqJson.hourly?.pm10?.[i] ?? null;
      const coUg = aqJson.hourly?.carbon_monoxide?.[i] ?? null;
      const coMg = coUg !== null ? Math.round((coUg / 1000) * 100) / 100 : null;
      const no2 = aqJson.hourly?.nitrogen_dioxide?.[i] ?? null;
      const so2 = aqJson.hourly?.sulphur_dioxide?.[i] ?? null;
      const o3 = aqJson.hourly?.ozone?.[i] ?? null;

      hourly.push({
        timeIso,
        isForecast: i >= currentIdx,
        pm25,
        pm10,
        no2,
        so2,
        co: coMg,
        o3,
        europeanAqi: aqJson.hourly?.european_aqi?.[i] ?? null,
        usAqi: aqJson.hourly?.us_aqi?.[i] ?? null,
        indiaNaqiEstimate: computeIndiaSubIndex("pm25", pm25),
        windSpeedMs: wxJson.hourly?.wind_speed_10m?.[wi] ?? null,
        windDirectionDeg: wxJson.hourly?.wind_direction_10m?.[wi] ?? null,
        relativeHumidity: wxJson.hourly?.relative_humidity_2m?.[wi] ?? null,
        temperatureC: wxJson.hourly?.temperature_2m?.[wi] ?? null,
        surfacePressureHpa: wxJson.hourly?.surface_pressure?.[wi] ?? null,
        precipitationMm: wxJson.hourly?.precipitation?.[wi] ?? null,
        boundaryLayerHeightM: wxJson.hourly?.boundary_layer_height?.[wi] ?? null,
        temp1000hPa: wxJson.hourly?.temperature_1000hPa?.[wi] ?? null,
        temp925hPa: wxJson.hourly?.temperature_925hPa?.[wi] ?? null,
        temp850hPa: wxJson.hourly?.temperature_850hPa?.[wi] ?? null,
      });
    }

    const isEurope = new Set([
      "GB", "FR", "DE", "IT", "ES", "NL", "BE", "PL", "SE", "AT", "DK", "FI", "IE", "PT", "GR",
    ]).has(countryCode.toUpperCase());

    const attributions: AttributionRecord[] = [
      {
        provider: isEurope
          ? "Open-Meteo Air Quality (CAMS Europe ~11 km)"
          : "Open-Meteo Air Quality (CAMS Global ~40 km)",
        license: "CC BY 4.0",
        attributionText: "Air quality forecast via Open-Meteo & Copernicus Atmosphere Monitoring Service (CAMS).",
        documentationUrl: "https://open-meteo.com/en/docs/air-quality-api",
        provenance: "modelled",
      },
      {
        provider: "Open-Meteo Weather & Upper-Air Forecast",
        license: "CC BY 4.0",
        attributionText: "Wind, boundary layer height, and pressure-level temperatures via Open-Meteo.",
        documentationUrl: "https://open-meteo.com/en/docs",
        provenance: "modelled",
      },
    ];

    const dailyForecast = aggregateDailyPollutantForecast(aqJson.hourly, currentIdx, 7);

    return {
      data: {
        hourly,
        dailyForecast,
        attributions,
        timezone: typeof aqJson.timezone === "string" ? aqJson.timezone : null,
      },
      status: {
        id: "open_meteo",
        name: "Open-Meteo CAMS",
        status: "ok",
        httpStatus: aqRes.status,
        detail: wxRes.ok
          ? "Live atmospheric & meteorological feeds active."
          : `Air quality active; weather dispersion feed returned HTTP ${wxRes.status}.`,
        checkedAtIso,
      },
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      data: null,
      status: classifyFetchException(err, "open_meteo", "Open-Meteo CAMS"),
    };
  }
}
