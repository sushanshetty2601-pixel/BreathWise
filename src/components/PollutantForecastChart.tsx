import { lazy, Suspense, useMemo, useState } from "react";
import { Loader2, TrendingUp } from "lucide-react";
import type { DailyForecastPoint } from "../schemas/air-quality.ts";
import {
  type PollutantKey,
  SERIES_CONFIG,
} from "./forecast-chart-types.ts";

const LazyForecastChartInner = lazy(() => import("./ForecastChartInner.tsx"));

interface PollutantForecastChartProps {
  dailyForecast: DailyForecastPoint[];
  cityName: string;
}

function ChartFallback() {
  return (
    <div className="w-full h-[290px] flex items-center justify-center bg-[#080F1B]/60 rounded-xl border border-[#263A50]">
      <div className="inline-flex items-center gap-2 text-xs text-[#9BB0C5]">
        <Loader2 className="w-4 h-4 animate-spin text-[#45C6E8]" aria-hidden="true" />
        <span>Loading forecast visualization...</span>
      </div>
    </div>
  );
}

/**
 * 7-day pollutant trend line chart powered by dynamically imported Recharts using Copernicus CAMS
 * daily mean forecasts for PM2.5, PM10, NO₂, and O₃.
 */
export function PollutantForecastChart({
  dailyForecast,
  cityName,
}: PollutantForecastChartProps) {
  const [visibleSeries, setVisibleSeries] = useState<Record<PollutantKey, boolean>>({
    pm25: true,
    pm10: true,
    no2: true,
    o3: true,
  });

  const activeKeys = useMemo(
    () => SERIES_CONFIG.filter((s) => visibleSeries[s.key]).map((s) => s.key),
    [visibleSeries],
  );

  const toggleSeries = (key: PollutantKey) => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const count = Object.values(next).filter(Boolean).length;
      return count === 0 ? prev : next;
    });
  };

  const summary = useMemo(() => {
    const pm25Days = dailyForecast.filter((d) => typeof d.pm25 === "number") as Array<
      DailyForecastPoint & { pm25: number }
    >;
    if (pm25Days.length === 0) return null;
    let peak = pm25Days[0]!;
    let cleanest = pm25Days[0]!;
    for (const day of pm25Days) {
      if (day.pm25 > peak.pm25) peak = day;
      if (day.pm25 < cleanest.pm25) cleanest = day;
    }
    return { peak, cleanest };
  }, [dailyForecast]);

  const hasEnoughPoints = dailyForecast.length >= 2;
  const horizonNote =
    dailyForecast.length >= 7
      ? `7-day Copernicus CAMS daily mean forecast (µg/m³) for ${cityName}.`
      : `Showing ${dailyForecast.length} published forecast days from Copernicus CAMS (µg/m³) for ${cityName}; remaining tail days have not been published upstream.`;

  return (
    <section
      aria-labelledby="forecast-chart-heading"
      className="rounded-2xl border border-[#263A50] bg-[#122136] p-6 sm:p-7 space-y-5"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#45C6E8]">
            <TrendingUp className="w-4 h-4" aria-hidden="true" />
            <span>Weekly Atmospheric Outlook</span>
          </div>
          <h2
            id="forecast-chart-heading"
            className="font-editorial text-2xl font-semibold text-[#EDF4F8]"
          >
            7-Day Air Quality Forecast
          </h2>
          <p className="text-xs sm:text-sm text-[#A2B4C5]">
            {hasEnoughPoints
              ? horizonNote
              : `Multi-day pollutant forecast is temporarily unavailable for ${cityName}.`}
          </p>
        </div>

        {hasEnoughPoints && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Toggle pollutant lines">
            {SERIES_CONFIG.map((series) => {
              const active = visibleSeries[series.key];
              return (
                <button
                  key={series.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleSeries(series.key)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors ${
                    active
                      ? "border-[#45C6E8]/60 bg-[#0D1827] text-[#EDF4F8]"
                      : "border-[#263A50] bg-[#0D1827]/40 text-[#9BB0C5] hover:text-[#EDF4F8]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-sm"
                    style={{
                      backgroundColor: active ? series.stroke : "transparent",
                      border: `1.5px solid ${series.stroke}`,
                    }}
                  />
                  <span>{series.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {hasEnoughPoints ? (
        <>
          <div
            className="w-full h-[290px]"
            role="img"
            aria-label={`Line chart of forecasted daily average ${activeKeys.join(", ")} concentrations in micrograms per cubic meter across ${dailyForecast.length} days for ${cityName}`}
          >
            <Suspense fallback={<ChartFallback />}>
              <LazyForecastChartInner
                dailyForecast={dailyForecast}
                visibleSeries={visibleSeries}
                cityName={cityName}
              />
            </Suspense>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#263A50] pt-4 text-xs">
            <div className="bg-[#0D1827] border border-[#263A50] rounded-lg px-4 py-3">
              <div className="text-[#9BB0C5]">Cleanest Forecast Day (PM2.5)</div>
              <div className="mt-1 font-mono-tabular text-sm font-semibold text-[#6EE7CB]">
                {summary
                  ? `${summary.cleanest.label} · ${summary.cleanest.pm25} µg/m³`
                  : "Unavailable"}
              </div>
            </div>
            <div className="bg-[#0D1827] border border-[#263A50] rounded-lg px-4 py-3">
              <div className="text-[#9BB0C5]">Highest Forecast Day (PM2.5)</div>
              <div className="mt-1 font-mono-tabular text-sm font-semibold text-[#F8CC8E]">
                {summary
                  ? `${summary.peak.label} · ${summary.peak.pm25} µg/m³`
                  : "Unavailable"}
              </div>
            </div>
            <div className="bg-[#0D1827] border border-[#263A50] rounded-lg px-4 py-3">
              <div className="text-[#9BB0C5]">WHO 2021 24h Reference</div>
              <div className="mt-1 font-mono-tabular text-sm font-medium text-[#EDF4F8]">
                PM2.5 ≤ 15 · PM10 ≤ 45 · NO₂ ≤ 25 µg/m³
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-[#263A50] bg-[#0D1827] p-5 text-sm text-[#A2B4C5]">
          No multi-day Copernicus CAMS pollutant series was returned for this location. Live current conditions remain shown above.
        </div>
      )}
    </section>
  );
}
