import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Compass,
  Map as MapIcon,
  RefreshCw,
  Sparkles,
  Wind,
} from "lucide-react";
import type {
  AirQualityBundle,
  ApiErrorType,
  DataState,
  HouseholdProfile,
  LocationResult,
  OverviewBriefingResponse,
  ProviderStatusItem,
  ThermalMapResponse,
} from "../schemas/air-quality.ts";
import type { PageRoute } from "../components/TopNav.tsx";
import { getCategoryVisuals } from "../lib/aqi/naqi.ts";
import { CURATED_LOCATIONS } from "../lib/aqi/locations.ts";
import { buildAiContextFromBundle, fetchOverviewBriefing } from "../lib/api-client.ts";
import { AqiBadge } from "../components/AqiBadge.tsx";
import { InteractiveMap } from "../components/InteractiveMap.tsx";
import { PollutantForecastChart } from "../components/PollutantForecastChart.tsx";
import { ProviderStatusPanel } from "../components/ProviderStatusPanel.tsx";

export interface OverviewErrorState {
  kind: ApiErrorType;
  message: string;
  providerStatuses: ProviderStatusItem[];
}

interface OverviewViewProps {
  bundle: AirQualityBundle | null;
  thermalMap?: ThermalMapResponse | null;
  activeLocation?: LocationResult;
  effectiveDataState: DataState;
  fetchError?: OverviewErrorState | null;
  householdProfile: HouseholdProfile;
  selectedStationId: string | null;
  onSelectStation: (stationId: string) => void;
  onSelectLocation?: (loc: LocationResult) => void;
  onNavigate: (route: PageRoute) => void;
  onRetry: () => void;
}

function formatObservedTime(iso: string, timezone?: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "Recent";
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
      ...(timezone && timezone !== "UTC" && timezone !== "auto" ? { timeZone: timezone } : {}),
    }).format(date);
  } catch {
    return new Date(iso).toLocaleString();
  }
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
      <section aria-busy="true" className="space-y-8 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 rounded-2xl border border-[#263A50] bg-[#122136] p-8 animate-pulse space-y-4">
            <div className="h-4 w-36 bg-[#182A3F] rounded" />
            <div className="h-10 w-56 bg-[#182A3F] rounded" />
            <div className="h-14 w-28 bg-[#182A3F] rounded" />
            <div className="h-4 w-full bg-[#182A3F] rounded" />
            <p className="text-sm text-[#A2B4C5] pt-2">
              Fetching live atmospheric telemetry and verified monitoring stations...
            </p>
          </div>
          <div className="lg:col-span-7">
            <InteractiveMap
              location={mapLocation}
              stations={[]}
              selectedStationId={null}
              onSelectStation={onSelectStation}
              activeLayer="aqi"
              heightClassName="h-[340px] sm:h-[400px] lg:h-[420px]"
              compact={true}
              isDataLoading={true}
            />
          </div>
        </div>
      </section>
    );
  }

  if (effectiveDataState === "error" || !bundle) {
    const isNetwork = fetchError?.kind === "network_unavailable";
    return (
      <section className="space-y-6 pb-12">
        <div className="rounded-2xl border border-[#EF6268]/45 bg-[#122136] p-8 space-y-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[#FCA5A9]">
            {isNetwork ? "Network Connectivity Error" : "Upstream Provider Failure"}
          </div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#EDF4F8]">
            {isNetwork
              ? "Network Connection Unavailable"
              : "Upstream Telemetry Provider Error"}
          </h1>
          <p className="text-sm text-[#A2B4C5] max-w-2xl leading-relaxed">
            {fetchError?.message ??
              "Air quality providers could not be reached for this location right now. Review per-provider status below or open the interactive map base layer."}
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#45C6E8] text-[#080F1B] text-sm font-semibold hover:bg-[#6CD4EE] transition-colors"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Retry Live Fetch
            </button>
            <button
              type="button"
              onClick={() => onNavigate("/map")}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#263A50] bg-[#182A3F] text-[#EDF4F8] text-sm font-medium hover:border-[#45C6E8]/50 transition-colors"
            >
              <MapIcon className="w-4 h-4" aria-hidden="true" />
              Open Air Quality Map
            </button>
          </div>
        </div>

        <ProviderStatusPanel
          providers={fetchError?.providerStatuses ?? []}
          errorKind={fetchError?.kind ?? "upstream_provider_error"}
          errorMessage={fetchError?.message ?? null}
        />
      </section>
    );
  }

  const visual = getCategoryVisuals(bundle.category);
  const keyPollutants = (["pm25", "pm10", "no2", "o3"] as const).map((id) =>
    bundle.pollutants.find((p) => p.id === id),
  );
  const primaryProvider =
    bundle.attributions[0]?.provider ??
    (bundle.provenance === "observed" ? "Ground Monitoring Station" : "Open-Meteo CAMS Model");
  const observedLabel = formatObservedTime(bundle.observedAtIso, bundle.location.timezone);
  const isNoData = effectiveDataState === "no_data" || bundle.dataState === "no_data";

  const rankedComparisons = (thermalMap?.comparisons ?? []).filter((c) => c.aqi !== null);
  const cleanestComparison = rankedComparisons[0] ?? null;
  const highestComparison =
    rankedComparisons.length > 1 ? rankedComparisons[rankedComparisons.length - 1] ?? null : null;

  return (
    <div className="space-y-8 pb-12">
      {/* Asymmetric Observatory Hero + Live Interactive Map */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Hero Telemetry Column */}
        <div className="lg:col-span-5 rounded-2xl border border-[#263A50] bg-[#122136] p-6 sm:p-8 flex flex-col justify-between gap-6 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full opacity-20 blur-3xl"
            style={{ backgroundColor: visual.hex }}
          />

          <div className="space-y-5 relative z-10">
            <div className="space-y-1">
              <div className="text-xs font-medium uppercase tracking-wider text-[#45C6E8]">
                {bundle.location.country}
              </div>
              <h1 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#EDF4F8]">
                {bundle.location.name}
              </h1>
            </div>

            {isNoData ? (
              <div className="rounded-xl border border-[#263A50] bg-[#0D1827] p-5 space-y-2.5">
                <AqiBadge category="Unavailable" size="md" />
                <h2 className="font-editorial text-xl font-medium text-[#EDF4F8]">
                  No Air Quality Readings Available
                </h2>
                <p className="text-sm text-[#A2B4C5] leading-relaxed">
                  {bundle.aqiStatusNote ??
                    "No configured provider returned live measurements for this location."}
                </p>
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#45C6E8] hover:underline pt-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Try Refreshing Feeds
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-5 pt-1">
                  <div>
                    <div className="text-xs text-[#9BB0C5] mb-1">Air Quality Index</div>
                    <div className="font-mono-tabular text-5xl sm:text-6xl font-semibold leading-none text-[#EDF4F8]">
                      {bundle.primaryAqi !== null ? bundle.primaryAqi : "—"}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <AqiBadge category={bundle.category} size="lg" />
                    <div className="text-xs text-[#A2B4C5]">
                      {bundle.primaryPollutant
                        ? `Primary driver: ${bundle.primaryPollutant}`
                        : bundle.indexStandardLabel}
                    </div>
                  </div>
                </div>

                <p className="text-sm sm:text-base text-[#EDF4F8]/90 leading-relaxed">
                  {visual.guidanceSummary}
                </p>

                {bundle.aqiStatusNote && (
                  <p className="text-xs text-[#F8CC8E] bg-[#F1AC51]/10 border border-[#F1AC51]/30 rounded-lg px-3.5 py-2.5">
                    {bundle.aqiStatusNote}
                  </p>
                )}
              </>
            )}
          </div>

          <div className="relative z-10 pt-4 border-t border-[#263A50] flex flex-wrap items-center justify-between gap-2 text-xs text-[#A2B4C5]">
            <span>{primaryProvider}</span>
            <span className="font-mono-tabular text-[#9BB0C5]">
              Updated {observedLabel}
              {effectiveDataState === "stale" ? " (Delayed)" : ""}
            </span>
          </div>
        </div>

        {/* Right Primary Visual Element: Live Thermal AQI Map */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-3">
          <InteractiveMap
            location={bundle.location}
            stations={bundle.stations}
            selectedStationId={selectedStationId}
            onSelectStation={onSelectStation}
            activeLayer="aqi"
            thermalPoints={thermalMap?.gridPoints ?? []}
            comparisonPlaces={thermalMap?.comparisons ?? []}
            showThermal={true}
            onSelectComparisonPlace={(place) => {
              onSelectLocation?.({
                id: place.id,
                name: place.name,
                country: place.country,
                countryCode: place.countryCode,
                latitude: place.latitude,
                longitude: place.longitude,
                timezone: "auto",
                source: place.scope === "local_zone" ? "Regional Sector" : "Regional City",
              });
            }}
            heightClassName="h-[340px] sm:h-[400px] lg:h-[420px]"
            compact={true}
            isDataLoading={false}
            emptyNotice={
              isNoData
                ? "No live ground stations reported readings here."
                : "City readings come from regional atmospheric models; no nearby ground monitors are active within search range."
            }
          />
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#A2B4C5]">
            <span>
              {cleanestComparison && highestComparison ? (
                <>
                  Thermal AQI: cleanest{" "}
                  <strong className="text-[#6EE7CB]">
                    {cleanestComparison.name} ({cleanestComparison.aqi})
                  </strong>{" "}
                  · highest{" "}
                  <strong className="text-[#FCA5A9]">
                    {highestComparison.name} ({highestComparison.aqi})
                  </strong>
                </>
              ) : bundle.stations.length > 0 ? (
                `${bundle.stations.length} verified monitoring ${bundle.stations.length === 1 ? "station" : "stations"} plotted around ${bundle.location.name}`
              ) : (
                "Interactive thermal atmospheric map"
              )}
            </span>
            <button
              type="button"
              onClick={() => onNavigate("/map")}
              className="inline-flex items-center gap-1.5 font-medium text-[#45C6E8] hover:underline"
            >
              Inspect Full Thermal Map
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Surface Provider Status Dashboard automatically only when no data returns */}
      {isNoData && bundle.providerStatuses.length > 0 && (
        <ProviderStatusPanel providers={bundle.providerStatuses} />
      )}

      {/* Concise 1-Row Pollutant Telemetry Strip */}
      <section aria-label="Key Pollutants" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {keyPollutants.map((item, idx) => {
          const fallbackNames = ["PM2.5", "PM10", "NO₂", "O₃"];
          const label = item?.label ?? fallbackNames[idx] ?? "Pollutant";
          const val = item?.value ?? null;
          const unit = item?.unit ?? "µg/m³";
          return (
            <div
              key={label}
              className="border-t border-[#263A50] bg-[#0D1827]/70 px-4 py-3.5 rounded-b-lg"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#9BB0C5]">
                <span className="font-medium text-[#A2B4C5]">{label}</span>
                <span>{unit}</span>
              </div>
              <div className="mt-1.5 font-mono-tabular text-2xl font-semibold text-[#EDF4F8]">
                {val !== null ? val : "—"}
              </div>
            </div>
          );
        })}
      </section>

      {/* Atmospheric Conditions & Dynamic AI "What This Means Today" Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-2xl border border-[#263A50] bg-[#122136] p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#45C6E8]" aria-hidden="true" />
              <h2 className="font-editorial text-2xl font-semibold text-[#EDF4F8]">
                What this means today
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("/guidance")}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#45C6E8] text-[#080F1B] text-xs font-semibold hover:bg-[#6CD4EE] transition-colors"
            >
              Ask BreatheWise AI
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {briefingLoading && (
            <div className="space-y-2.5 animate-pulse py-2">
              <div className="h-4 w-full bg-[#182A3F] rounded" />
              <div className="h-4 w-5/6 bg-[#182A3F] rounded" />
              <p className="text-xs text-[#9BB0C5] pt-1">
                Synthesizing live atmospheric conditions for your location...
              </p>
            </div>
          )}

          {!briefingLoading && briefing && (
            <div className="space-y-4">
              <p className="text-sm sm:text-base text-[#EDF4F8] leading-relaxed">
                {briefing.whatThisMeansToday}
              </p>
              <ul className="space-y-2 border-t border-[#263A50] pt-4">
                {briefing.recommendations.map((rec, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-[#A2B4C5]">
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#29B99A] shrink-0" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
              {briefing.dataLimitationNote && (
                <p className="text-xs text-[#9BB0C5] border-t border-[#263A50] pt-3">
                  {briefing.dataLimitationNote}
                </p>
              )}
            </div>
          )}

          {!briefingLoading && !briefing && (
            <div className="space-y-3">
              <p className="text-sm text-[#A2B4C5] leading-relaxed">
                {briefingNotice ?? visual.guidanceSummary}
              </p>
              <button
                type="button"
                onClick={() => onNavigate("/guidance")}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#45C6E8] hover:underline"
              >
                Open Full AI Guidance Workspace
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-[#263A50] bg-[#0D1827] p-6 sm:p-7 space-y-4">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#29B99A]">
            <Wind className="w-4 h-4" aria-hidden="true" />
            <span>Atmospheric Dispersion</span>
          </div>

          <h2 className="font-editorial text-xl font-medium text-[#EDF4F8]">
            {bundle.winterSmog.inversionStatus}
          </h2>

          <p className="text-sm text-[#A2B4C5] leading-relaxed">
            {bundle.winterSmog.inversionReason}
          </p>

          <dl className="grid grid-cols-2 gap-3 border-t border-[#263A50] pt-4 text-xs">
            <div>
              <dt className="text-[#9BB0C5]">Surface Wind</dt>
              <dd className="font-mono-tabular text-sm font-medium text-[#EDF4F8] mt-0.5">
                {bundle.winterSmog.windSpeedMs !== null
                  ? `${bundle.winterSmog.windSpeedMs} m/s`
                  : "Unavailable"}
              </dd>
            </div>
            <div>
              <dt className="text-[#9BB0C5]">Boundary Mixing Layer</dt>
              <dd className="font-mono-tabular text-sm font-medium text-[#EDF4F8] mt-0.5">
                {bundle.winterSmog.boundaryLayerHeightM !== null
                  ? `${Math.round(bundle.winterSmog.boundaryLayerHeightM)} m`
                  : "Unavailable"}
              </dd>
            </div>
          </dl>

          {bundle.winterSmog.ventilationWindow && (
            <div className="rounded-lg border border-[#29B99A]/35 bg-[#29B99A]/10 px-3.5 py-2.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6EE7CB]">
                <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lower-PM2.5 Window</span>
              </div>
              <div className="text-xs font-medium text-[#EDF4F8]">
                {bundle.winterSmog.ventilationWindow.label}
              </div>
              <p className="text-[11px] text-[#A2B4C5]">
                {bundle.winterSmog.ventilationWindow.disclaimer}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 7-Day Pollutant Forecast Line Chart */}
      <PollutantForecastChart
        dailyForecast={bundle.dailyForecast ?? []}
        cityName={bundle.location.name}
      />
    </div>
  );
}
