import type { PollutantMeasurement } from "../../schemas/air-quality.ts";

interface OverviewPollutantStripProps {
  pollutants: readonly (PollutantMeasurement | null)[];
}

export function OverviewPollutantStrip({ pollutants }: OverviewPollutantStripProps) {
  const fallbackNames = ["PM2.5", "PM10", "NO₂", "O₃"];

  return (
    <section aria-label="Key Pollutants" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {pollutants.map((item, idx) => {
        const label = item?.label ?? fallbackNames[idx] ?? "Pollutant";
        const val = item?.value ?? null;
        const unit = item?.unit ?? "µg/m³";
        return (
          <div
            key={label}
            className="border-t border-[#263A50] bg-[#0D1827]/70 px-4 py-3.5 rounded-b-lg"
          >
            <div className="flex items-center justify-between gap-2 text-xs text-[#9BB0C5]">
              <span className="font-medium text-[#A2B4C5]">{label}</span>
              <span>{unit}</span>
            </div>
            <div className="mt-1.5 font-mono-tabular text-2xl font-semibold text-[#EDF4F8]">
              {val !== null ? val : "—"}
            </div>
          </div>
        );
      })}
    </section>
  );
}
