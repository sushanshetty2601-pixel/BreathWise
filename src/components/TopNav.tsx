import { useEffect, useRef, useState } from "react";
import {
  Compass,
  Database,
  Globe,
  LocateFixed,
  MapPin,
  Menu,
  RefreshCw,
  Search,
  Settings,
  X,
} from "lucide-react";
import type { AirQualityBundle, LocationResult } from "../schemas/air-quality.ts";
import { CURATED_LOCATIONS } from "../lib/aqi/locations.ts";
import {
  fetchAutoDetectedLocation,
  fetchLocationSearch,
  fetchReverseLocation,
} from "../lib/api-client.ts";

export type PageRoute =
  | "/"
  | "/overview"
  | "/map"
  | "/guidance"
  | "/choices"
  | "/community"
  | "/settings";

const PRIMARY_NAV_ITEMS: readonly { route: PageRoute; label: string }[] = [
  { route: "/overview", label: "Overview" },
  { route: "/map", label: "Air Quality Map" },
  { route: "/guidance", label: "AI Guidance" },
  { route: "/choices", label: "Sustainable Choices" },
  { route: "/community", label: "Community Advisory" },
];

interface TopNavProps {
  currentRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
  location: LocationResult;
  bundle: AirQualityBundle | null;
  isLoading: boolean;
  onSelectLocation: (loc: LocationResult) => void;
  onRefresh: () => void;
  onOpenProvenance: () => void;
}

/**
 * Clean 1-row Earth Observatory navigation bar with 5 core destinations,
 * debounced city search, geolocation trigger, and separate Settings access.
 * Omits raw coordinates, "auto", and "demo" badges from the main header.
 */
export function TopNav({
  currentRoute,
  onNavigate,
  location,
  bundle,
  isLoading,
  onSelectLocation,
  onRefresh,
  onOpenProvenance,
}: TopNavProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LocationResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      fetchLocationSearch(trimmed, controller.signal)
        .then((items) => {
          setResults(items);
          setSearching(false);
        })
        .catch((err) => {
          if ((err as Error).name !== "AbortError") {
            setResults([]);
            setSearching(false);
          }
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const fallbackToNetworkLocation = async (gpsErrorCode?: number) => {
    try {
      const auto = await fetchAutoDetectedLocation();
      if (auto.detected && auto.location) {
        onSelectLocation(auto.location);
        setGeoMessage(
          `Exact browser GPS was unavailable; detected approximate city (${auto.location.name}) from your network.`,
        );
        return;
      }
    } catch {
      // Ignore network lookup errors and report actionable GPS guidance
    }

    if (gpsErrorCode === 1) {
      setGeoMessage(
        "Browser or preview frame blocked GPS access. Enable Location in your browser site settings or search your city below.",
      );
    } else if (gpsErrorCode === 3) {
      setGeoMessage("Location request timed out. Retry or search your city below.");
    } else {
      setGeoMessage("Device GPS is unavailable here. Search or choose a city below.");
    }
  };

  const handleUseMyLocation = () => {
    setGeoMessage("Detecting location...");
    if (!("geolocation" in navigator)) {
      void fallbackToNetworkLocation();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const resolved = await fetchReverseLocation(pos.coords.latitude, pos.coords.longitude);
          onSelectLocation(resolved);
          setGeoMessage(null);
          setSearchOpen(false);
        } catch {
          void fallbackToNetworkLocation();
        }
      },
      (err) => {
        void fallbackToNetworkLocation(err.code);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );
  };

  const displayCity = bundle?.location.name ?? location.name;
  const displayRegion = bundle?.location.admin1 || bundle?.location.country || location.country;

  return (
    <header className="sticky top-0 z-40 border-b border-[#263A50] bg-[#080F1B]/90 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="flex items-center gap-2.5 text-left group"
          >
            <span className="w-8 h-8 rounded-lg bg-[#122136] border border-[#263A50] group-hover:border-[#45C6E8]/60 flex items-center justify-center transition-colors">
              <Globe className="w-4 h-4 text-[#45C6E8]" aria-hidden="true" />
            </span>
            <span className="font-editorial text-lg font-semibold tracking-tight text-[#EDF4F8]">
              BreatheWise
            </span>
          </button>
        </div>

        {/* Zone 2: 5 Primary Navigation Links */}
        <nav aria-label="Primary Navigation" className="hidden lg:flex items-center gap-1">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                aria-current={active ? "page" : undefined}
                className={`px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-[#182A3F] text-[#EDF4F8] border border-[#263A50]"
                    : "text-[#A2B4C5] hover:text-[#EDF4F8] hover:bg-[#122136]/70 border border-transparent"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Compact Location Selector & Utility Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative" ref={pickerRef}>
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-expanded={searchOpen}
              aria-label={`Change active city (${displayCity})`}
              className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-[#263A50] bg-[#122136] hover:bg-[#182A3F] hover:border-[#45C6E8]/45 transition-colors text-left"
            >
              <MapPin className="w-3.5 h-3.5 text-[#45C6E8] shrink-0" aria-hidden="true" />
              <span className="text-xs sm:text-sm font-medium text-[#EDF4F8] truncate max-w-[130px] sm:max-w-[180px]">
                {displayCity}
              </span>
              {displayRegion && (
                <span className="hidden md:inline text-xs text-[#9BB0C5] truncate max-w-[110px]">
                  {displayRegion}
                </span>
              )}
            </button>

            {searchOpen && (
              <div
                className="absolute right-0 mt-2 w-[320px] sm:w-[360px] rounded-xl border border-[#263A50] bg-[#122136] shadow-2xl p-3.5 space-y-3 z-50"
                role="dialog"
                aria-label="City Search and Geolocation"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#A2B4C5]">Select monitoring region</span>
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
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
                            setSearchOpen(false);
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
                            setSearchOpen(false);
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
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            aria-label="Refresh air quality readings"
            className="p-2 rounded-md border border-[#263A50] bg-[#122136] text-[#A2B4C5] hover:text-[#EDF4F8] hover:bg-[#182A3F] disabled:opacity-50 transition-colors"
            title="Refresh live readings"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#45C6E8]" : ""}`} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenProvenance}
            aria-label="Open data sources and methodology"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#263A50] bg-[#122136] text-xs font-medium text-[#A2B4C5] hover:text-[#EDF4F8] hover:bg-[#182A3F] transition-colors"
          >
            <Database className="w-3.5 h-3.5 text-[#45C6E8]" aria-hidden="true" />
            <span>Sources</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("/settings")}
            aria-label="Open Settings"
            aria-current={currentRoute === "/settings" ? "page" : undefined}
            className={`p-2 rounded-md border transition-colors ${
              currentRoute === "/settings"
                ? "border-[#45C6E8]/60 bg-[#182A3F] text-[#EDF4F8]"
                : "border-[#263A50] bg-[#122136] text-[#A2B4C5] hover:text-[#EDF4F8] hover:bg-[#182A3F]"
            }`}
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 rounded-md border border-[#263A50] bg-[#122136] text-[#A2B4C5] hover:text-[#EDF4F8]"
          >
            {mobileMenuOpen ? (
              <X className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Menu className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="lg:hidden border-t border-[#263A50] bg-[#0D1827] px-4 py-3 space-y-1.5"
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => {
                  onNavigate(item.route);
                  setMobileMenuOpen(false);
                }}
                aria-current={active ? "page" : undefined}
                className={`w-full text-left px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#182A3F] text-[#EDF4F8] border border-[#263A50]"
                    : "text-[#A2B4C5] hover:bg-[#122136] hover:text-[#EDF4F8]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <div className="pt-2 border-t border-[#263A50] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onOpenProvenance();
                setMobileMenuOpen(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#263A50] bg-[#122136] text-xs text-[#A2B4C5]"
            >
              <Compass className="w-3.5 h-3.5 text-[#45C6E8]" aria-hidden="true" />
              Data Sources & Methodology
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigate("/settings");
                setMobileMenuOpen(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#263A50] bg-[#122136] text-xs text-[#A2B4C5]"
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
              Settings
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
