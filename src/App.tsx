import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import type {
  AirQualityBundle,
  ApiErrorType,
  DataState,
  HouseholdProfile,
  LocationResult,
  ProviderStatusItem,
  ThermalMapResponse,
} from "./schemas/air-quality.ts";
import { CURATED_LOCATIONS } from "./lib/aqi/locations.ts";
import {
  ApiClientError,
  fetchAirQuality,
  fetchAutoDetectedLocation,
  fetchProviderStatuses,
  fetchReverseLocation,
  fetchThermalMap,
} from "./lib/api-client.ts";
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

function readStoredLocation(): { location: LocationResult; hasSaved: boolean } {
  try {
    const raw = window.localStorage.getItem("bw_location");
    if (raw) {
      const parsed = JSON.parse(raw) as LocationResult;
      if (parsed && typeof parsed.latitude === "number" && typeof parsed.longitude === "number") {
        return { location: parsed, hasSaved: true };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { location: CURATED_LOCATIONS[0]!, hasSaved: false };
}

/**
 * Root BreatheWise Atmospheric Observatory application.
 * Orchestrates Cover (`/`), Overview, Air Quality Map, AI Guidance,
 * Sustainable Choices, Community Advisory, and Settings cleanly without fake data.
 */
export default function App() {
  const [initialState] = useState(readStoredLocation);
  const [route, setRoute] = useState<PageRoute>(readInitialRoute);
  const [location, setLocation] = useState<LocationResult>(initialState.location);
  const [userPickedLocation, setUserPickedLocation] = useState(initialState.hasSaved);
  const [householdProfile, setHouseholdProfile] = useState<HouseholdProfile>("standard");
  const [unitSystem, setUnitSystem] = useState<"metric" | "imperial">("metric");

  const [bundle, setBundle] = useState<AirQualityBundle | null>(null);
  const [thermalMap, setThermalMap] = useState<ThermalMapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<{
    kind: ApiErrorType;
    message: string;
    providerStatuses: ProviderStatusItem[];
  } | null>(null);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [provenanceOpen, setProvenanceOpen] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const handleSelectLocation = useCallback((nextLoc: LocationResult) => {
    setUserPickedLocation(true);
    setLocation(nextLoc);
  }, []);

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

  useEffect(() => {
    if (!userPickedLocation) return;
    try {
      window.localStorage.setItem("bw_location", JSON.stringify(location));
    } catch {
      // ignore storage errors
    }
  }, [location, userPickedLocation]);

  // Automatic first-visit location detection without intrusive permission dead-ends
  useEffect(() => {
    if (initialState.hasSaved) return;
    const controller = new AbortController();
    let cancelled = false;

    const tryAutoDetect = async () => {
      try {
        if ("permissions" in navigator && "geolocation" in navigator) {
          const perm = await navigator.permissions.query({ name: "geolocation" });
          if (perm.state === "granted") {
            const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: false,
                timeout: 6000,
                maximumAge: 300000,
              });
            });
            if (!cancelled) {
              const resolved = await fetchReverseLocation(
                pos.coords.latitude,
                pos.coords.longitude,
                controller.signal,
              );
              if (!cancelled) {
                setLocation(resolved);
                return;
              }
            }
          }
        }
      } catch {
        // Silent fallthrough to IP network lookup
      }

      try {
        const auto = await fetchAutoDetectedLocation(controller.signal);
        if (!cancelled && auto.detected && auto.location) {
          setLocation(auto.location);
        }
      } catch {
        // Retain curated default cleanly if network lookup is unavailable
      }
    };

    void tryAutoDetect();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [initialState.hasSaved]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setFetchError(null);

    fetchAirQuality(location, controller.signal)
      .then((data) => {
        if (cancelled) return;
        setBundle(data);
        setSelectedStationId(data.stations[0]?.id ?? null);
        // Update stored location timezone cleanly once resolved from upstream weather
        if (
          data.location.timezone &&
          data.location.timezone !== "auto" &&
          data.location.timezone !== location.timezone
        ) {
          setLocation((prev) => {
            if (prev.timezone === data.location.timezone) return prev;
            return { ...prev, timezone: data.location.timezone };
          });
        }
        setLoading(false);
      })
      .catch(async (err) => {
        if (cancelled) return;
        if ((err as Error).name === "AbortError") return;
        if (err instanceof ApiClientError) {
          let statuses = err.providerStatuses;
          if (statuses.length === 0 && err.errorType === "upstream_provider_error") {
            try {
              statuses = await fetchProviderStatuses(controller.signal);
            } catch {
              // ignore secondary status fetch failure
            }
          }
          if (cancelled) return;
          setFetchError({
            kind: err.errorType,
            message: err.message,
            providerStatuses: statuses,
          });
        } else {
          setFetchError({
            kind: "network_unavailable",
            message: "Unable to connect to air quality telemetry services.",
            providerStatuses: [],
          });
        }
        setLoading(false);
      });

    fetchThermalMap(location, controller.signal)
      .then((thermal) => {
        if (cancelled) return;
        setThermalMap(thermal);
      })
      .catch(() => {
        // Non-blocking: thermal map gracefully falls back to base map + verified stations
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [location, refreshNonce]);

  const effectiveDataState: DataState = loading
    ? "loading"
    : fetchError || !bundle
      ? "error"
      : bundle.dataState;

  const handleResetAll = () => {
    setHouseholdProfile("standard");
    setUnitSystem("metric");
    setUserPickedLocation(false);
    setLocation(CURATED_LOCATIONS[0]!);
    try {
      window.localStorage.removeItem("bw_location");
    } catch {
      // ignore
    }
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
        onRefresh={() => setRefreshNonce((n) => n + 1)}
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
              onRetry={() => setRefreshNonce((n) => n + 1)}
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
