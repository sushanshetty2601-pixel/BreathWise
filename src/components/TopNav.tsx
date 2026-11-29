import { useState } from "react";
import {
  Database,
  Globe,
  MapPin,
  Menu,
  RefreshCw,
  Settings,
  X,
} from "lucide-react";
import type { AirQualityBundle, LocationResult } from "../schemas/air-quality.ts";
import { useLocationPicker } from "../hooks/useLocationPicker.ts";
import { LocationSearchDialog } from "./LocationSearchDialog.tsx";
import { MobileNavDrawer, type PageRoute } from "./MobileNavDrawer.tsx";

export type { PageRoute };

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const {
    searchOpen,
    setSearchOpen,
    query,
    setQuery,
    results,
    searching,
    geoMessage,
    pickerRef,
    handleUseMyLocation,
  } = useLocationPicker({ onSelectLocation });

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

            <LocationSearchDialog
              open={searchOpen}
              onClose={() => setSearchOpen(false)}
              location={location}
              onSelectLocation={onSelectLocation}
              onUseMyLocation={handleUseMyLocation}
              query={query}
              setQuery={setQuery}
              results={results}
              searching={searching}
              geoMessage={geoMessage}
            />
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

      <MobileNavDrawer
        open={mobileMenuOpen}
        currentRoute={currentRoute}
        navItems={PRIMARY_NAV_ITEMS}
        onNavigate={onNavigate}
        onOpenProvenance={onOpenProvenance}
        onClose={() => setMobileMenuOpen(false)}
      />
    </header>
  );
}
