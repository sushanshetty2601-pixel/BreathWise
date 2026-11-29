import { ArrowRight, RefreshCw } from "lucide-react";
import type {
  AirQualityBundle,
  DataState,
  LocationResult,
  ThermalComparisonPlace,
  ThermalMapResponse,
} from "../../schemas/air-quality.ts";
import type { PageRoute } from "../TopNav.tsx";
import { AqiBadge } from "../AqiBadge.tsx";
import { InteractiveMap } from "../InteractiveMap.tsx";
import { getCategoryVisuals } from "../../lib/aqi/naqi.ts";

interface OverviewHeroSectionProps {
  bundle: AirQualityBundle;
  thermalMap: ThermalMapResponse | null;
  effectiveDataState: DataState;
  selectedStationId: string | null;
  onSelectStation: (id: string) => void;
  onSelectLocation?: (location: LocationResult) => void;
  onNavigate: (route: PageRoute) => void;
  onRetry: () => void;
}

function getComparisonExtremes(comparisons: readonly ThermalComparisonPlace[]) {
  const valid = comparisons.filter((c) => c.aqi !== null);
  if (valid.length === 0) return { cleanest: null, highest: null };
  const cleanest = valid.reduce((min, c) => ((c.aqi ?? 999) < (min.aqi ?? 999) ? c : min), valid[0]!);
  const highest = valid.reduce((max, c) => ((c.aqi ?? -1) > (max.aqi ?? -1) ? c : max), valid[0]!);
  return { cleanest, highest };
}

function OverviewNoDataCard({ note, onRetry }: { note: string | null; onRetry: () => void }) {
  return (
    <div className="rounded-xl border border-[#263A50] bg-[#0D1827] p-5 space-y-2.5">
      <AqiBadge category="Unavailable" size="md" />
      <h2 className="font-editorial text-xl font-medium text-[#EDF4F8]">
        No Air Quality Readings Available
      </h2>
      <p className="text-sm text-[#A2B4C5] leading-relaxed">
        {note ?? "No configured provider returned live measurements for this location."}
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
  );
}

function OverviewAqiMetricCard({
  bundle,
  guidanceSummary,
}: {
  bundle: AirQualityBundle;
  guidanceSummary: string;
}) {
  return (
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
        {guidanceSummary}
      </p>

      {bundle.aqiStatusNote && (
        <p className="text-xs text-[#F8CC8E] bg-[#F1AC51]/10 border border-[#F1AC51]/30 rounded-lg px-3.5 py-2.5">
          {bundle.aqiStatusNote}
        </p>
      )}
    </>
  );
}

function HeroMapSection({
  bundle,
  thermalMap,
  selectedStationId,
  isNoData,
  onSelectStation,
  onSelectLocation,
  onNavigate,
}: {
  bundle: AirQualityBundle;
  thermalMap: ThermalMapResponse | null;
  selectedStationId: string | null;
  isNoData: boolean;
  onSelectStation: (id: string) => void;
  onSelectLocation?: (location: LocationResult) => void;
  onNavigate: (route: PageRoute) => void;
}) {
  const comparisons = thermalMap?.comparisons ?? [];
  const { cleanest, highest } = getComparisonExtremes(comparisons);

  const handleComparisonSelect = (place: ThermalComparisonPlace) => {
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
  };

  const emptyNotice = isNoData
    ? "No live ground stations reported readings here."
    : "City readings come from regional atmospheric models; no nearby ground monitors are active within search range.";

  return (
    <div className="lg:col-span-7 flex flex-col justify-between gap-3">
      <InteractiveMap
        location={bundle.location}
        stations={bundle.stations}
        selectedStationId={selectedStationId}
        onSelectStation={onSelectStation}
        activeLayer="aqi"
        thermalPoints={thermalMap?.gridPoints ?? []}
        comparisonPlaces={comparisons}
        showThermal={true}
        onSelectComparisonPlace={handleComparisonSelect}
        heightClassName="h-[340px] sm:h-[400px] lg:h-[420px]"
        compact={true}
        isDataLoading={false}
        emptyNotice={emptyNotice}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#A2B4C5]">
        <span>
          {cleanest && highest ? (
            <>
              Thermal AQI: cleanest{" "}
              <strong className="text-[#6EE7CB]">
                {cleanest.name} ({cleanest.aqi})
              </strong>{" "}
              · highest{" "}
              <strong className="text-[#FCA5A9]">
                {highest.name} ({highest.aqi})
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
  );
}

export function OverviewHeroSection({
  bundle,
  thermalMap,
  effectiveDataState,
  selectedStationId,
  onSelectStation,
  onSelectLocation,
  onNavigate,
  onRetry,
}: OverviewHeroSectionProps) {
  const isNoData = bundle.dataState === "no_data";
  const visual = getCategoryVisuals(bundle.category);
  const observedLabel = new Date(bundle.observedAtIso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const primaryProvider =
    bundle.attributions[0]?.provider ??
    (bundle.provenance === "observed" ? "Ground Station Telemetry" : "Regional Atmospheric Model");

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left Air Quality Metric Hero */}
      <div className="relative overflow-hidden lg:col-span-5 rounded-2xl border border-[#263A50] bg-[#122136] p-6 sm:p-8 flex flex-col justify-between gap-6">
        <div
          className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full opacity-20 blur-3xl"
          style={{ backgroundColor: visual.hex }}
          aria-hidden="true"
        />

        <div className="relative z-10 space-y-4">
          <div className="space-y-1">
            <span className="text-xs font-mono-tabular uppercase tracking-wider text-[#9BB0C5]">
              {bundle.location.country ? `${bundle.location.country} · ` : ""}
              Atmospheric Observatory
            </span>
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#EDF4F8]">
              {bundle.location.name}
            </h1>
          </div>

          {isNoData ? (
            <OverviewNoDataCard note={bundle.aqiStatusNote} onRetry={onRetry} />
          ) : (
            <OverviewAqiMetricCard bundle={bundle} guidanceSummary={visual.guidanceSummary} />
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
      <HeroMapSection
        bundle={bundle}
        thermalMap={thermalMap}
        selectedStationId={selectedStationId}
        isNoData={isNoData}
        onSelectStation={onSelectStation}
        onSelectLocation={onSelectLocation}
        onNavigate={onNavigate}
      />
    </section>
  );
}
