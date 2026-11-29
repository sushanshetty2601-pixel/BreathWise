import { useEffect, useState } from "react";
import type { DailyForecastPoint } from "../schemas/air-quality.ts";
import { type PollutantKey, SERIES_CONFIG } from "./forecast-chart-types.ts";

export type { PollutantKey };

// Use type import for dynamic recharts import to satisfy consistent-type-imports rule.
// The module is loaded lazily via import() in useEffect below.
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
type RechartsModule = typeof import("recharts");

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

export interface ForecastChartInnerProps {
  dailyForecast: DailyForecastPoint[];
  visibleSeries: Record<PollutantKey, boolean>;
  cityName: string;
}

export default function ForecastChartInner({
  dailyForecast,
  visibleSeries,
}: ForecastChartInnerProps) {
  const [rc, setRc] = useState<RechartsModule | null>(null);

  useEffect(() => {
    let active = true;
    import("recharts")
      .then((mod) => {
        if (active) setRc(mod);
      })
      .catch(() => {
        // Silently handle dynamic import failures
      });
    return () => {
      active = false;
    };
  }, []);

  if (!rc) {
    return null;
  }

  const {
    ResponsiveContainer,
    LineChart,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    ReferenceLine,
    Line,
  } = rc;

  return (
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
              strokeWidth={2}
              strokeDasharray={series.dashArray}
              dot={{ r: 3.5, fill: series.stroke, stroke: "#080F1B", strokeWidth: 1.5 }}
              activeDot={{ r: 5, fill: series.stroke, stroke: "#EDF4F8", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ) : null,
        )}
      </LineChart>
    </ResponsiveContainer>
  );
}
