import { LocateFixed, Search } from "lucide-react";
import type { LocationResult } from "../schemas/air-quality.ts";
import { CURATED_LOCATIONS } from "../lib/aqi/locations.ts";

interface LocationSearchDialogProps {
  open: boolean;
  onClose: () => void;
  location: LocationResult;
  onSelectLocation: (location: LocationResult) => void;
  onUseMyLocation: () => void;
  query: string;
  setQuery: (query: string) => void;
  results: LocationResult[];
  searching: boolean;
  geoMessage: string | null;
}

export function LocationSearchDialog({
  open,
  onClose,
  location,
  onSelectLocation,
  onUseMyLocation,
  query,
  setQuery,
  results,
  searching,
  geoMessage,
}: LocationSearchDialogProps) {
  if (!open) return null;

  return (
    <dialog
      open={open}
      aria-label="City Search and Geolocation"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      className="absolute right-0 mt-2 w-[320px] sm:w-[360px] rounded-xl border border-[#263A50] bg-[#122136] shadow-2xl p-3.5 space-y-3 z-50 text-[#EDF4F8]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#A2B4C5]">Select monitoring region</span>
        <button
          type="button"
          onClick={onUseMyLocation}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#29B99A]/45 bg-[#29B99A]/10 text-xs font-medium text-[#6EE7CB] hover:bg-[#29B99A]/20 transition-colors"
        >
          <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
          Use My Location
        </button>
      </div>

      {geoMessage && (
        <p className="text-xs text-[#8CE0F7] bg-[#182A3F] border border-[#263A50] rounded-md px-2.5 py-1.5">
          {geoMessage}
        </p>
      )}

      <div className="relative">
        <Search
          className="w-4 h-4 text-[#9BB0C5] absolute left-3 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
        <label htmlFor="city-search-input" className="sr-only">
          Search any city globally
        </label>
        <input
          id="city-search-input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search any city (Delhi, Tokyo, London...)"
          className="w-full pl-9 pr-3 py-2 text-xs rounded-md border border-[#263A50] bg-[#080F1B] text-[#EDF4F8] placeholder:text-[#9BB0C5]"
          autoFocus
        />
      </div>

      {searching && <p className="text-xs text-[#9BB0C5] px-1">Searching cities...</p>}

      {results.length > 0 && (
        <ul className="max-h-52 overflow-y-auto divide-y divide-[#263A50] border border-[#263A50] rounded-md bg-[#0D1827]">
          {results.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  onSelectLocation(item);
                  onClose();
                  setQuery("");
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#182A3F] text-xs flex items-center justify-between gap-2 transition-colors"
              >
                <span className="font-medium text-[#EDF4F8]">
                  {item.name}
                  {item.admin1 ? `, ${item.admin1}` : ""}
                </span>
                <span className="text-[#9BB0C5] shrink-0">{item.country}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="pt-2 border-t border-[#263A50]">
        <div className="text-[11px] font-medium text-[#9BB0C5] mb-2">
          Reference Observatory Cities
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CURATED_LOCATIONS.map((city) => {
            const active = city.name === location.name && city.countryCode === location.countryCode;
            return (
              <button
                key={city.id}
                type="button"
                onClick={() => {
                  onSelectLocation(city);
                  onClose();
                }}
                className={`px-2.5 py-1 rounded text-xs transition-colors border ${
                  active
                    ? "border-[#45C6E8] bg-[#45C6E8]/15 text-[#8CE0F7]"
                    : "border-[#263A50] bg-[#0D1827] text-[#A2B4C5] hover:bg-[#182A3F] hover:text-[#EDF4F8]"
                }`}
              >
                {city.name}
              </button>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
