import type { LocationResult, StationObservation } from "../../schemas/air-quality.ts";
import { CURATED_LOCATIONS } from "../../lib/aqi/locations.ts";

interface MapLocationHeaderProps {
  mapLocation: LocationResult;
  onSelectLocation: (location: LocationResult) => void;
  drawerOpen: boolean;
  selectedStation: StationObservation | null;
  onOpenDrawer: () => void;
}

export function MapLocationHeader({
  mapLocation,
  onSelectLocation,
  drawerOpen,
  selectedStation,
  onOpenDrawer,
}: MapLocationHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#EDF4F8]">
          Thermal Air Quality Map
        </h1>
        <p className="text-sm text-[#A2B4C5] mt-1">
          Live spatial thermal plumes around {mapLocation.name} showing where pollution is lower
          (emerald/cyan) vs higher (amber/crimson), plus verified station beacons.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {CURATED_LOCATIONS.slice(0, 4).map((city) => {
          const active =
            city.name === mapLocation.name && city.countryCode === mapLocation.countryCode;
          return (
            <button
              key={city.id}
              type="button"
              onClick={() => onSelectLocation(city)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                active
                  ? "border-[#45C6E8] bg-[#45C6E8]/15 text-[#8CE0F7]"
                  : "border-[#263A50] bg-[#122136] text-[#A2B4C5] hover:text-[#EDF4F8] hover:bg-[#182A3F]"
              }`}
            >
              {city.name}
            </button>
          );
        })}
        {!drawerOpen && selectedStation && (
          <button
            type="button"
            onClick={onOpenDrawer}
            className="px-3 py-1.5 rounded-md text-xs font-medium border border-[#263A50] bg-[#182A3F] text-[#EDF4F8]"
          >
            Show Station Details
          </button>
        )}
      </div>
    </div>
  );
}
