import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { ThermalComparisonPlace } from "../../schemas/air-quality.ts";
import type { MapLayerOption } from "../../lib/map-utils.ts";

interface ComparisonItem {
  place: ThermalComparisonPlace;
  value: number;
}

interface MapComparisonSectionProps {
  activeLayer: MapLayerOption;
  cleanerPlaces: readonly ComparisonItem[];
  higherPlaces: readonly ComparisonItem[];
  metricUnit: string;
  onSelectPlace: (place: ThermalComparisonPlace) => void;
}

export function MapComparisonSection({
  activeLayer,
  cleanerPlaces,
  higherPlaces,
  metricUnit,
  onSelectPlace,
}: MapComparisonSectionProps) {
  return (
    <section
      aria-label="Cleaner vs Higher Pollution Places"
      className="grid grid-cols-1 md:grid-cols-2 gap-4"
    >
      <div className="rounded-xl border border-[#29B99A]/35 bg-[#0D1827] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ArrowDownRight className="w-4 h-4 text-[#6EE7CB]" aria-hidden="true" />
            <h2 className="font-editorial text-lg font-semibold text-[#EDF4F8]">
              Cleaner Air (Lower {activeLayer.toUpperCase()})
            </h2>
          </div>
          <span className="text-[11px] text-[#9BB0C5]">Live regional comparison</span>
        </div>

        <ul className="divide-y divide-[#263A50]">
          {cleanerPlaces.map(({ place, value }) => (
            <li key={place.id} className="py-2.5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onSelectPlace(place)}
                className="text-left group"
              >
                <div className="text-sm font-medium text-[#EDF4F8] group-hover:text-[#45C6E8] transition-colors">
                  {place.name}
                </div>
                <div className="text-xs text-[#9BB0C5]">
                  {place.scope === "local_zone" ? "Local sector" : place.country} ·{" "}
                  {place.distanceKm} km · {place.category}
                </div>
              </button>
              <div className="text-right shrink-0">
                <div className="font-mono-tabular text-base font-semibold text-[#6EE7CB]">
                  {value} <span className="text-[11px] font-normal">{metricUnit}</span>
                </div>
                {place.pm25 !== null && activeLayer === "aqi" && (
                  <div className="text-[11px] text-[#9BB0C5]">PM2.5 {place.pm25} µg/m³</div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl border border-[#EF6268]/35 bg-[#0D1827] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ArrowUpRight className="w-4 h-4 text-[#FCA5A9]" aria-hidden="true" />
            <h2 className="font-editorial text-lg font-semibold text-[#EDF4F8]">
              Higher Pollution (More {activeLayer.toUpperCase()})
            </h2>
          </div>
          <span className="text-[11px] text-[#9BB0C5]">Click any place to inspect</span>
        </div>

        <ul className="divide-y divide-[#263A50]">
          {higherPlaces.map(({ place, value }) => (
            <li key={place.id} className="py-2.5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onSelectPlace(place)}
                className="text-left group"
              >
                <div className="text-sm font-medium text-[#EDF4F8] group-hover:text-[#45C6E8] transition-colors">
                  {place.name}
                </div>
                <div className="text-xs text-[#9BB0C5]">
                  {place.scope === "local_zone" ? "Local sector" : place.country} ·{" "}
                  {place.distanceKm} km · {place.category}
                </div>
              </button>
              <div className="text-right shrink-0">
                <div className="font-mono-tabular text-base font-semibold text-[#FCA5A9]">
                  {value} <span className="text-[11px] font-normal">{metricUnit}</span>
                </div>
                {place.pm25 !== null && activeLayer === "aqi" && (
                  <div className="text-[11px] text-[#9BB0C5]">PM2.5 {place.pm25} µg/m³</div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
