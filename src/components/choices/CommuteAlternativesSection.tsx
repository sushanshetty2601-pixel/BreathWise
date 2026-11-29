import { Bus, TrainFront } from "lucide-react";

export type UnitSystem = "metric" | "imperial";

export interface TransportFactorItem {
  mode: string;
  label: string;
  factorsKgCo2ePerKm: Record<string, number>;
  sourceCitation: Record<string, string>;
}

interface CommuteAlternativesSectionProps {
  highSmog: boolean;
  transportFactors: readonly TransportFactorItem[];
  region: string;
  getMobilityDirectImpact: (
    mode: string,
    highSmog: boolean,
  ) => { personal: string; community: string };
  tripKmInput: string;
  setTripKmInput: (val: string) => void;
  unitSystem: UnitSystem;
  displayDistanceKm: number | null;
  soloCarFactor: number;
  metroFactor: number;
  busFactor: number;
}

export function CommuteAlternativesSection({
  highSmog,
  transportFactors,
  region,
  getMobilityDirectImpact,
  tripKmInput,
  setTripKmInput,
  unitSystem,
  displayDistanceKm,
  soloCarFactor,
  metroFactor,
  busFactor,
}: CommuteAlternativesSectionProps) {
  return (
    <section
      aria-label="Mobility alternatives"
      className="rounded-2xl border border-[#263A50] bg-[#122136] p-6 sm:p-7 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#263A50] pb-4">
        <div className="flex items-center gap-2">
          <TrainFront className="w-4 h-4 text-[#45C6E8]" aria-hidden="true" />
          <h2 className="font-editorial text-xl font-semibold text-[#EDF4F8]">
            Commute Alternatives &amp; Direct Impact
          </h2>
        </div>
        <span className="text-xs text-[#9BB0C5]">
          {highSmog
            ? "High pollution detected: enclosed transit lowers inhalation exposure vs open roads"
            : "Active modes are favorable when street-level traffic emissions are avoided"}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {transportFactors.map((row) => {
          const factor = row.factorsKgCo2ePerKm[region] ?? 0.1;
          const direct = getMobilityDirectImpact(row.mode, highSmog);

          return (
            <div
              key={row.mode}
              className="rounded-xl border border-[#263A50] bg-[#0D1827] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#EDF4F8]">{row.label}</h3>
                  <span className="font-mono-tabular text-xs text-[#6EE7CB]">
                    {factor} kg CO₂e/km
                  </span>
                </div>
                <p className="text-xs text-[#A2B4C5] leading-relaxed">
                  <strong className="text-[#EDF4F8]">Your exposure:</strong> {direct.personal}
                </p>
                <p className="text-xs text-[#8CE0F7] leading-relaxed">
                  <strong className="text-[#EDF4F8]">Local air impact:</strong> {direct.community}
                </p>
              </div>
              <div className="text-[11px] text-[#9BB0C5] border-t border-[#263A50] pt-2">
                {row.sourceCitation[region] ?? "Regional transport emission database"}
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-[#263A50] bg-[#080F1B] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-[#EDF4F8]">
            <Bus className="w-4 h-4 text-[#29B99A]" aria-hidden="true" />
            <span>Optional Trip Emissions Check</span>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="trip-distance-input" className="text-xs text-[#A2B4C5]">
              Round-trip distance ({unitSystem === "imperial" ? "mi" : "km"}):
            </label>
            <input
              id="trip-distance-input"
              type="number"
              min="0"
              max="500"
              step="0.5"
              value={tripKmInput}
              onChange={(e) => setTripKmInput(e.target.value)}
              placeholder="e.g. 12"
              className="w-24 px-2.5 py-1.5 text-xs font-mono-tabular rounded-md border border-[#263A50] bg-[#122136] text-[#EDF4F8] placeholder:text-[#9BB0C5]"
            />
          </div>
        </div>

        {displayDistanceKm !== null ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-[#263A50]">
            <div>
              <span className="text-[#9BB0C5]">Solo Petrol Car:</span>{" "}
              <span className="font-mono-tabular font-semibold text-[#EDF4F8]">
                {(displayDistanceKm * soloCarFactor).toFixed(2)} kg CO₂e
              </span>
            </div>
            <div>
              <span className="text-[#9BB0C5]">Metro / Rail:</span>{" "}
              <span className="font-mono-tabular font-semibold text-[#6EE7CB]">
                {(displayDistanceKm * metroFactor).toFixed(2)} kg CO₂e
              </span>
            </div>
            <div>
              <span className="text-[#9BB0C5]">City Bus:</span>{" "}
              <span className="font-mono-tabular font-semibold text-[#8CE0F7]">
                {(displayDistanceKm * busFactor).toFixed(2)} kg CO₂e
              </span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#9BB0C5]">
            Enter a trip distance above to compare direct per-trip operational emissions without
            inflated annual assumptions.
          </p>
        )}
      </div>
    </section>
  );
}
