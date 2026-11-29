import { Flame, Layers } from "lucide-react";
import type { StationObservation } from "../../schemas/air-quality.ts";
import { type MapLayerOption, LAYER_OPTIONS } from "../../lib/map-utils.ts";

interface MapLayerSidebarProps {
  showThermal: boolean;
  setShowThermal: (fn: (v: boolean) => boolean) => void;
  activeLayer: MapLayerOption;
  setActiveLayer: (layer: MapLayerOption) => void;
  inspectedCoord: { lat: number; lon: number } | null;
  onFetchAtCoord: () => void;
  stations: readonly StationObservation[];
  selectedStation: StationObservation | null;
  onSelectStation: (id: string) => void;
}

export function MapLayerSidebar({
  showThermal,
  setShowThermal,
  activeLayer,
  setActiveLayer,
  inspectedCoord,
  onFetchAtCoord,
  stations,
  selectedStation,
  onSelectStation,
}: MapLayerSidebarProps) {
  return (
    <aside
      aria-label="Map Layers and Verified Monitors"
      className="lg:col-span-3 rounded-xl border border-[#263A50] bg-[#122136] p-4 flex flex-col justify-between gap-5"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A2B4C5]">
            <Layers className="w-4 h-4 text-[#45C6E8]" aria-hidden="true" />
            <span>Thermal Layer</span>
          </div>
          <button
            type="button"
            aria-pressed={showThermal}
            onClick={() => setShowThermal((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors ${
              showThermal
                ? "border-[#29B99A]/50 bg-[#29B99A]/15 text-[#6EE7CB]"
                : "border-[#263A50] bg-[#0D1827] text-[#A2B4C5]"
            }`}
          >
            <Flame className="w-3 h-3" aria-hidden="true" />
            {showThermal ? "Thermal ON" : "Thermal OFF"}
          </button>
        </div>

        <div className="space-y-1.5" role="radiogroup" aria-label="Pollutant Layer Selection">
          {LAYER_OPTIONS.map((opt) => {
            const active = activeLayer === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setActiveLayer(opt.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                  active
                    ? "border-[#45C6E8] bg-[#45C6E8]/15 text-[#EDF4F8]"
                    : "border-[#263A50] bg-[#0D1827] text-[#A2B4C5] hover:bg-[#182A3F] hover:text-[#EDF4F8]"
                }`}
              >
                <span>{opt.label}</span>
                <span className="font-mono-tabular text-[11px] text-[#9BB0C5]">{opt.unit}</span>
              </button>
            );
          })}
        </div>

        {inspectedCoord && (
          <div className="rounded-lg border border-[#45C6E8]/40 bg-[#45C6E8]/10 p-3 space-y-2">
            <div className="text-xs font-medium text-[#8CE0F7]">Selected Map Coordinate</div>
            <div className="font-mono-tabular text-xs text-[#EDF4F8]">
              {inspectedCoord.lat.toFixed(4)}, {inspectedCoord.lon.toFixed(4)}
            </div>
            <button
              type="button"
              onClick={onFetchAtCoord}
              className="w-full py-1.5 rounded-md bg-[#45C6E8] text-[#080F1B] text-xs font-semibold hover:bg-[#6CD4EE]"
            >
              Load Air Quality Here
            </button>
          </div>
        )}

        {/* Verified Stations Picker */}
        <div className="space-y-2 border-t border-[#263A50] pt-4">
          <div className="flex items-center justify-between text-xs text-[#A2B4C5]">
            <span className="font-semibold uppercase tracking-wider">Ground Monitors</span>
            <span className="font-mono-tabular text-[#9BB0C5]">{stations.length}</span>
          </div>
          {stations.length === 0 ? (
            <p className="text-xs text-[#9BB0C5] leading-relaxed">
              Showing live CAMS thermal plumes across the metro grid. Click anywhere on the map
              or pick a city below to inspect readings.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
              {stations.map((st) => {
                const selected = selectedStation?.id === st.id;
                return (
                  <li key={st.id}>
                    <button
                      type="button"
                      onClick={() => onSelectStation(st.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                        selected
                          ? "border-[#45C6E8] bg-[#182A3F]"
                          : "border-[#263A50] bg-[#0D1827] hover:bg-[#182A3F]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#EDF4F8] truncate">{st.name}</span>
                        <span className="font-mono-tabular text-[#8CE0F7] shrink-0">
                          {st.aqi !== null ? st.aqi : "—"}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#9BB0C5] mt-0.5 flex items-center justify-between">
                        <span>{st.sourceName}</span>
                        <span className="font-mono-tabular">{st.distanceKm} km</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Crisp Severity Legend */}
      <div className="border-t border-[#263A50] pt-3 space-y-2">
        <div className="text-[11px] font-medium text-[#9BB0C5]">Thermal Intensity Scale</div>
        <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#A2B4C5]">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#29B99A]" /> Good (Low)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#45C6E8]" /> Satisfactory
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F1AC51]" /> Moderate
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EF6268]" /> Poor / Severe
          </span>
        </div>
      </div>
    </aside>
  );
}
