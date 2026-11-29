import { useEffect, useMemo, useState } from "react";
import type {
  AirQualityBundle,
  ApiErrorType,
  DataState,
  HouseholdProfile,
  LocationResult,
  OverviewBriefingResponse,
  ThermalMapResponse,
} from "../schemas/air-quality.ts";
import { CURATED_LOCATIONS } from "../lib/aqi/locations.ts";
import { fetchOverviewBriefing, buildAiContextFromBundle } from "../lib/api-client.ts";
import { getCategoryVisuals } from "../lib/aqi/naqi.ts";
import type { PageRoute } from "../components/TopNav.tsx";
import { ProviderStatusPanel } from "../components/ProviderStatusPanel.tsx";
import { PollutantForecastChart } from "../components/PollutantForecastChart.tsx";
import { OverviewLoadingView } from "../components/overview/OverviewLoadingView.tsx";
import { OverviewErrorView, type OverviewErrorState } from "../components/overview/OverviewErrorView.tsx";
import { OverviewHeroSection } from "../components/overview/OverviewHeroSection.tsx";
import { OverviewPollutantStrip } from "../components/overview/OverviewPollutantStrip.tsx";
import { OverviewBriefingSection } from "../components/overview/OverviewBriefingSection.tsx";

export type { OverviewErrorState };

interface OverviewViewProps {
  bundle: AirQualityBundle | null;
  thermalMap?: ThermalMapResponse | null;
  activeLocation?: LocationResult;
  effectiveDataState: DataState;
  fetchError?: OverviewErrorState | null;
  householdProfile: HouseholdProfile;
  selectedStationId: string | null;
  onSelectStation: (stationId: string) => void;
  onSelectLocation?: (location: LocationResult) => void;
  onNavigate: (route: PageRoute) => void;
  onRetry: () => void;
}

/**
 * Primary BreatheWise Atmospheric Overview (`Overview`).
 * Includes the Leaflet map placeholder layer while loading and surfaces exact
 * per-provider diagnostics distinguishing network unreachability vs upstream provider failures.
 */
export function OverviewView({
  bundle,
  thermalMap = null,
  activeLocation,
  effectiveDataState,
  fetchError = null,
  householdProfile,
  selectedStationId,
  onSelectStation,
  onSelectLocation,
  onNavigate,
  onRetry,
}: OverviewViewProps) {
  const [briefing, setBriefing] = useState<OverviewBriefingResponse | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingNotice, setBriefingNotice] = useState<string | null>(null);

  const aiContext = useMemo(() => (bundle ? buildAiContextFromBundle(bundle) : null), [bundle]);
  const mapLocation = bundle?.location ?? activeLocation ?? CURATED_LOCATIONS[0]!;

  useEffect(() => {
    if (!bundle || !aiContext || effectiveDataState === "loading" || effectiveDataState === "error") {
      setBriefing(null);
      setBriefingNotice(null);
      return;
    }

    const controller = new AbortController();
    setBriefingLoading(true);
    setBriefingNotice(null);

    fetchOverviewBriefing({ householdProfile, context: aiContext }, controller.signal)
      .then((res) => {
        setBriefing(res);
        setBriefingLoading(false);
      })
      .catch((err: Error & { errorCode?: string }) => {
        if (err.name === "AbortError") return;
        setBriefing(null);
        setBriefingLoading(false);
        setBriefingNotice(
          err.errorCode === "AI_KEY_MISSING" || err.errorCode === "AI_KEY_INVALID"
            ? "Live AI briefing requires a valid GEMINI_API_KEY in Settings > Secrets. Review the verified telemetry summary and atmospheric conditions alongside."
            : err.errorCode === "AI_QUOTA_EXCEEDED"
              ? "Live AI briefing paused temporarily due to API quota limits. Verified atmospheric telemetry remains live."
              : "Live AI briefing could not be generated right now.",
        );
      });

    return () => controller.abort();
  }, [bundle, aiContext, householdProfile, effectiveDataState]);

  if (effectiveDataState === "loading") {
    return (
      <OverviewLoadingView
        location={mapLocation}
        onSelectStation={onSelectStation}
      />
    );
  }

  if (effectiveDataState === "error" || !bundle) {
    return (
      <OverviewErrorView
        fetchError={fetchError}
        onRetry={onRetry}
        onNavigate={onNavigate}
      />
    );
  }

  const isNoData = bundle.dataState === "no_data";
  const visual = getCategoryVisuals(bundle.category);

  const keyPollutants = [
    bundle.pollutants.find((p) => p.id === "pm25") ?? null,
    bundle.pollutants.find((p) => p.id === "pm10") ?? null,
    bundle.pollutants.find((p) => p.id === "no2") ?? null,
    bundle.pollutants.find((p) => p.id === "o3") ?? null,
  ];

  return (
    <div className="space-y-8 pb-12">
      {/* 2-Column Responsive Hero Section */}
      <OverviewHeroSection
        bundle={bundle}
        thermalMap={thermalMap}
        effectiveDataState={effectiveDataState}
        selectedStationId={selectedStationId}
        onSelectStation={onSelectStation}
        onSelectLocation={onSelectLocation}
        onNavigate={onNavigate}
        onRetry={onRetry}
      />

      {/* Surface Provider Status Dashboard automatically only when no data returns */}
      {isNoData && bundle.providerStatuses.length > 0 && (
        <ProviderStatusPanel providers={bundle.providerStatuses} />
      )}

      {/* Concise 1-Row Pollutant Telemetry Strip */}
      <OverviewPollutantStrip pollutants={keyPollutants} />

      {/* Atmospheric Conditions & Dynamic AI "What This Means Today" Split */}
      <OverviewBriefingSection
        bundle={bundle}
        briefing={briefing}
        briefingLoading={briefingLoading}
        briefingNotice={briefingNotice}
        visualGuidanceSummary={visual.guidanceSummary}
        onNavigate={onNavigate}
      />

      {/* 7-Day Pollutant Forecast Line Chart */}
      <PollutantForecastChart
        dailyForecast={bundle.dailyForecast ?? []}
        cityName={bundle.location.name}
      />
    </div>
  );
}
