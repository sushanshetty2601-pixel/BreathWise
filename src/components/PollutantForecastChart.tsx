import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingUp } from "lucide-react";
import type { DailyForecastPoint } from "../schemas/air-quality.ts";

interface PollutantForecastChartProps {
  dailyForecast: DailyForecastPoint[];
  cityName: string;
}

type PollutantKey = "pm25" | "pm10" | "no2" | "o3";

interface SeriesMeta {
  key: PollutantKey;
  label: string;
  stroke: string;
  dashArray?: string;
  who24h?: number;
}

const SERIES_CONFIG: readonly SeriesMeta[] = [
  { key: "pm25", label: "PM2.5", stroke: "#45C6E8", who24h: 15 },
  { key: "pm10", label: "PM10", stroke: "#F1AC51", who24h: 45 },
  { key: "no2", label: "NO₂", stroke: "#29B99A", dashArray: "5 3", who24h: 25 },
  { key: "o3", label: "O₃", stroke: "#C084FC", dashArray: "2 3", who24h: 100 },
] as const;

interface CustomTooltipPayloadItem {
  dataKey?: string | number;
  value?: number | null;
  color?: string;
  payload?: DailyForecastPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: CustomTooltipPayloadItem[];
}

function ForecastTooltip({ active, label, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;

  return (
    <div className="rounded-lg border border-[#263A50] bg-[#080F1B]/95 px-3.5 py-2.5 text-xs shadow-lg">
      <div className="font-semibold text-[#EDF4F8] mb-1.5">{label}</div>
      <div className="space-y-1">
        {payload.map((entry) => {
          const meta = SERIES_CONFIG.find((s) => s.key === entry.dataKey);
          if (!meta) return null;
          return (
            <div key={meta.key} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-[#A2B4C5]">
                <span
                  aria-hidden="true"
                  className="inline-block w-2.5 h-0.5 rounded-full"
                  style={{ backgroundColor: meta.stroke }}
                />
                {meta.label}
              </span>
              <span className="font-mono-tabular font-medium text-[#EDF4F8]">
                {typeof entry.value === "number" ? `${entry.value} µg/m³` : "—"}
              </span>
            </div>
          );
        })}
      </div>
      {point && (
        <div className="mt-2 pt-1.5 border-t border-[#263A50] text-[11px] text-[#9BB0C5] font-mono-tabular">
          Based on {point.sampleHours} modelled {point.sampleHours === 1 ? "hour" : "hours"}
        </div>
      )}
    </div>
  );
}

/**
 * 7-day pollutant trend line chart powered by Recharts using Copernicus CAMS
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
            <ResponsiveContainer
              width="100%"
              height={290}
              initialDimension={{ width: 680, height: 290 }}
            >
              <LineChart
                data={dailyForecast}
                margin={{ top: 12, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid stroke="#1E3148" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#9BB0C5"
                  tick={{ fill: "#9BB0C5", fontSize: 12 }}
                  tickLine={false}
                  axisLine={{ stroke: "#263A50" }}
                />
                <YAxis
                  stroke="#9BB0C5"
                  tick={{ fill: "#9BB0C5", fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  width={56}
                  tickFormatter={(val: number) => `${val}`}
                  label={{
                    value: "µg/m³",
                    angle: -90,
                    position: "insideLeft",
                    fill: "#9BB0C5",
                    fontSize: 11,
                  }}
                />
                <Tooltip content={<ForecastTooltip />} />
                {visibleSeries.pm25 && (
                  <ReferenceLine
                    y={15}
                    stroke="#45C6E8"
                    strokeOpacity={0.35}
                    strokeDasharray="4 4"
                    label={{
                      value: "WHO PM2.5 (15)",
                      position: "insideTopRight",
                      fill: "#9BB0C5",
                      fontSize: 10,
                    }}
                  />
                )}
                {SERIES_CONFIG.map((series) =>
                  visibleSeries[series.key] ? (
                    <Line
                      key={series.key}
                      type="monotone"
                      dataKey={series.key}
                      name={series.label}
                      stroke={series.stroke}
                      strokeWidth={series.key === "pm25" ? 2.5 : 2}
                      strokeDasharray={series.dashArray}
                      dot={{ r: 3.5, fill: "#0D1827", strokeWidth: 2 }}
                      activeDot={{ r: 5.5, strokeWidth: 2 }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  ) : null,
                )}
              </LineChart>
            </ResponsiveContainer>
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
