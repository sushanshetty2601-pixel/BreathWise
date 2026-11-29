import { Compass, MapPin, X } from "lucide-react";
import type { StationObservation } from "../../schemas/air-quality.ts";
import { AqiBadge } from "../AqiBadge.tsx";

interface MapStationInspectorProps {
  station: StationObservation;
  onClose: () => void;
}

export function MapStationInspector({ station, onClose }: MapStationInspectorProps) {
  return (
    <aside
      aria-label="Selected Station Details"
      className="lg:col-span-3 rounded-xl border border-[#263A50] bg-[#122136] p-4 flex flex-col justify-between gap-4"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] text-[#45C6E8] font-medium">
              <MapPin className="w-3 h-3" aria-hidden="true" />
              <span>{station.sourceName}</span>
            </div>
            <h2 className="font-editorial text-lg font-semibold text-[#EDF4F8] mt-0.5">
              {station.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close station details panel"
            className="p-1.5 rounded-md border border-[#263A50] bg-[#0D1827] text-[#A2B4C5] hover:text-[#EDF4F8]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-y border-[#263A50] py-3">
          <div>
            <div className="text-[11px] text-[#9BB0C5]">Station Index</div>
            <div className="font-mono-tabular text-3xl font-semibold text-[#EDF4F8]">
              {station.aqi !== null ? station.aqi : "—"}
            </div>
          </div>
          <AqiBadge category={station.category} size="md" />
        </div>

        <dl className="grid grid-cols-2 gap-2.5 text-xs">
          <div>
            <dt className="text-[#9BB0C5]">Distance</dt>
            <dd className="font-mono-tabular text-[#EDF4F8] mt-0.5">{station.distanceKm} km</dd>
          </div>
          <div>
            <dt className="text-[#9BB0C5]">Coordinates</dt>
            <dd className="font-mono-tabular text-[#EDF4F8] mt-0.5">
              {station.latitude.toFixed(3)}, {station.longitude.toFixed(3)}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="text-[#9BB0C5]">Observed Timestamp</dt>
            <dd className="font-mono-tabular text-[#A2B4C5] mt-0.5">
              {new Date(station.observedAtIso).toLocaleString()}
            </dd>
          </div>
        </dl>

        <div className="space-y-2 border-t border-[#263A50] pt-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#9BB0C5]">
            Reported Pollutants
          </div>
          {station.pollutants.length === 0 ? (
            <p className="text-xs text-[#9BB0C5]">No pollutant breakdown supplied.</p>
          ) : (
            <ul className="divide-y divide-[#263A50] text-xs">
              {station.pollutants.map((p) => (
                <li key={p.id} className="py-1.5 flex items-center justify-between">
                  <span className="text-[#A2B4C5]">{p.label}</span>
                  <span className="font-mono-tabular font-medium text-[#EDF4F8]">
                    {p.value !== null ? `${p.value} ${p.unit}` : "—"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 text-[11px] text-[#9BB0C5] border-t border-[#263A50] pt-3">
        <Compass className="w-3.5 h-3.5 text-[#29B99A] shrink-0" aria-hidden="true" />
        <span>License: {station.license}</span>
      </div>
    </aside>
  );
}
