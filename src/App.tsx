import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import type { HouseholdProfile } from "./schemas/air-quality.ts";
import { useLocationState } from "./hooks/useLocationState.ts";
import { useAirQualityData } from "./hooks/useAirQualityData.ts";
import { TopNav, type PageRoute } from "./components/TopNav.tsx";
import { ProvenanceDrawer } from "./components/ProvenanceDrawer.tsx";
import { CoverView } from "./pages/CoverView.tsx";

const OverviewView = lazy(() =>
  import("./pages/OverviewView.tsx").then((m) => ({ default: m.OverviewView })),
);
const MapView = lazy(() =>
  import("./pages/MapView.tsx").then((m) => ({ default: m.MapView })),
);
const GuidanceView = lazy(() =>
  import("./pages/GuidanceView.tsx").then((m) => ({ default: m.GuidanceView })),
);
const ChoicesView = lazy(() =>
  import("./pages/ChoicesView.tsx").then((m) => ({ default: m.ChoicesView })),
);
const CommunityView = lazy(() =>
  import("./pages/CommunityView.tsx").then((m) => ({ default: m.CommunityView })),
);
const SettingsView = lazy(() =>
  import("./pages/SettingsView.tsx").then((m) => ({ default: m.SettingsView })),
);

const VALID_ROUTES = new Set<PageRoute>([
  "/",
  "/overview",
  "/map",
  "/guidance",
  "/choices",
  "/community",
  "/settings",
]);

function readInitialRoute(): PageRoute {
  if (typeof window === "undefined") return "/";
  const pathname = window.location.pathname;
  if (VALID_ROUTES.has(pathname as PageRoute)) {
    return pathname as PageRoute;
  }
  if (pathname === "/ask" || pathname === "/planner") {
    return "/guidance";
  }
  return "/";
}

/**
 * Root BreatheWise Atmospheric Observatory application.
 * Orchestrates Cover (`/`), Overview, Air Quality Map, AI Guidance,
 * Sustainable Choices, Community Advisory, and Settings cleanly without fake data.
 */
export default function App() {
  const [route, setRoute] = useState<PageRoute>(readInitialRoute);
  const [householdProfile, setHouseholdProfile] = useState<HouseholdProfile>("standard");
  const [unitSystem, setUnitSystem] = useState<"metric" | "imperial">("metric");
  const [provenanceOpen, setProvenanceOpen] = useState(false);

  const {
    location,
    setLocation,
    handleSelectLocation,
    resetLocation,
  } = useLocationState();

  const handleTimezoneResolved = useCallback((timezone: string) => {
    setLocation((prev) => {
      if (prev.timezone === timezone) return prev;
      return { ...prev, timezone };
    });
  }, [setLocation]);

  const {
    bundle,
    thermalMap,
    loading,
    fetchError,
    selectedStationId,
    setSelectedStationId,
    effectiveDataState,
    refresh,
  } = useAirQualityData(location, handleTimezoneResolved);

  const navigate = useCallback((nextRoute: PageRoute) => {
    setRoute(nextRoute);
    try {
      window.history.pushState(null, "", nextRoute);
    } catch {
      // ignore in restricted environments
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(readInitialRoute());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const handleResetAll = () => {
    setHouseholdProfile("standard");
    setUnitSystem("metric");
    resetLocation();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#080F1B] text-[#EDF4F8]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:bg-[#45C6E8] focus:text-[#080F1B] focus:font-semibold focus:rounded"
      >
        Skip to main content
      </a>

      <TopNav
        currentRoute={route}
        onNavigate={navigate}
        location={location}
        bundle={bundle}
        isLoading={loading}
        onSelectLocation={handleSelectLocation}
        onRefresh={refresh}
        onOpenProvenance={() => setProvenanceOpen(true)}
      />

      <main
        id="main-content"
        className="flex-1 px-4 sm:px-6 pt-6 sm:pt-8 max-w-[1440px] w-full mx-auto"
      >
        {route === "/" && (
          <CoverView
            location={location}
            bundle={bundle}
            effectiveDataState={effectiveDataState}
            onNavigate={navigate}
          />
        )}

        <Suspense
          fallback={
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl border border-[#263A50] bg-[#122136] p-8 text-sm text-[#A2B4C5]"
            >
              Loading observatory module...
            </div>
          }
        >
          {route === "/overview" && (
            <OverviewView
              bundle={bundle}
              thermalMap={thermalMap}
              activeLocation={location}
              effectiveDataState={effectiveDataState}
              fetchError={fetchError}
              householdProfile={householdProfile}
              selectedStationId={selectedStationId}
              onSelectStation={setSelectedStationId}
              onSelectLocation={handleSelectLocation}
              onNavigate={navigate}
              onRetry={refresh}
            />
          )}

          {route === "/map" && (
            <MapView
              bundle={bundle}
              thermalMap={thermalMap}
              activeLocation={location}
              isLoading={loading}
              selectedStationId={selectedStationId}
              onSelectStation={setSelectedStationId}
              onSelectLocation={handleSelectLocation}
            />
          )}

          {route === "/guidance" && (
            <GuidanceView
              bundle={bundle}
              householdProfile={householdProfile}
              onChangeHouseholdProfile={setHouseholdProfile}
            />
          )}

          {route === "/choices" && (
            <ChoicesView
              bundle={bundle}
              unitSystem={unitSystem}
              householdProfile={householdProfile}
            />
          )}

          {route === "/community" && <CommunityView bundle={bundle} />}

          {route === "/settings" && (
            <SettingsView
              location={location}
              householdProfile={householdProfile}
              onChangeProfile={setHouseholdProfile}
              unitSystem={unitSystem}
              onChangeUnitSystem={setUnitSystem}
              onResetAll={handleResetAll}
            />
          )}
        </Suspense>
      </main>

      <ProvenanceDrawer
        open={provenanceOpen}
        onClose={() => setProvenanceOpen(false)}
        bundle={bundle}
        fallbackProviderStatuses={fetchError?.providerStatuses ?? []}
      />
    </div>
  );
}
