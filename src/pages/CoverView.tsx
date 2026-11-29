import { ArrowRight, Compass, Globe, MapPin, Sparkles, Wind } from "lucide-react";
import type { AirQualityBundle, DataState, LocationResult } from "../schemas/air-quality.ts";
import type { PageRoute } from "../components/TopNav.tsx";
import { AqiBadge } from "../components/AqiBadge.tsx";

interface CoverViewProps {
  location: LocationResult;
  bundle: AirQualityBundle | null;
  effectiveDataState: DataState;
  onNavigate: (route: PageRoute) => void;
}

function CoverLiveReadingBody({
  bundle,
  pm25,
}: {
  bundle: AirQualityBundle;
  pm25: number | null;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-[#263A50] pt-4">
      <div>
        <div className="text-xs text-[#9BB0C5] mb-1">Current Composite Index</div>
        <div className="font-mono-tabular text-4xl font-semibold text-[#EDF4F8]">
          {bundle.primaryAqi !== null ? bundle.primaryAqi : "—"}
        </div>
      </div>
      <div className="text-right space-y-1">
        <div className="text-xs text-[#9BB0C5]">Fine Particulate (PM2.5)</div>
        <div className="font-mono-tabular text-lg font-medium text-[#EDF4F8]">
          {pm25 !== null ? `${pm25} µg/m³` : "Unavailable"}
        </div>
      </div>
    </div>
  );
}

function CoverAwaitingReadingBody({
  effectiveDataState,
  note,
}: {
  effectiveDataState: DataState;
  note: string | null;
}) {
  return (
    <div className="border-t border-[#263A50] pt-4 text-sm text-[#A2B4C5]">
      {effectiveDataState === "loading"
        ? "Connecting to verified air quality stations and atmospheric feeds..."
        : note ?? "Live telemetry is temporarily unavailable for this location."}
    </div>
  );
}

function CoverAtmosphericCard({
  location,
  bundle,
  effectiveDataState,
  onNavigate,
}: {
  location: LocationResult;
  bundle: AirQualityBundle | null;
  effectiveDataState: DataState;
  onNavigate: (route: PageRoute) => void;
}) {
  const activeCity = bundle?.location.name ?? location.name;
  const activeCountry = bundle?.location.country ?? location.country;
  const hasLiveReading =
    bundle !== null && effectiveDataState !== "no_data" && effectiveDataState !== "error";
  const pm25 = bundle?.pollutants.find((p) => p.id === "pm25")?.value ?? null;
  const primaryProvider =
    bundle?.attributions[0]?.provider ??
    (bundle?.provenance === "observed" ? "Ground Monitoring Network" : "Atmospheric Model");

  return (
    <div className="rounded-xl border border-[#263A50] bg-[#080F1B]/80 backdrop-blur-md p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[#A2B4C5]">
          <MapPin className="w-3.5 h-3.5 text-[#45C6E8]" aria-hidden="true" />
          <span>
            {activeCity}
            {activeCountry ? `, ${activeCountry}` : ""}
          </span>
        </div>
        {hasLiveReading ? (
          <AqiBadge category={bundle.category} size="sm" />
        ) : (
          <span className="text-xs text-[#9BB0C5]">
            {effectiveDataState === "loading" ? "Checking telemetry..." : "Awaiting readings"}
          </span>
        )}
      </div>

      {hasLiveReading ? (
        <CoverLiveReadingBody bundle={bundle} pm25={pm25} />
      ) : (
        <CoverAwaitingReadingBody
          effectiveDataState={effectiveDataState}
          note={bundle?.aqiStatusNote ?? null}
        />
      )}

      <div className="border-t border-[#263A50] pt-3 flex items-center justify-between gap-2 text-xs text-[#9BB0C5]">
        <span>{hasLiveReading ? primaryProvider : "Verified multi-feed pipeline"}</span>
        <button
          type="button"
          onClick={() => onNavigate("/guidance")}
          className="text-[#45C6E8] hover:underline font-medium"
        >
          Daily AI Guidance &rarr;
        </button>
      </div>
    </div>
  );
}

function CoverPillars() {
  return (
    <section aria-label="Observatory Capabilities" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 px-1">
      <div className="space-y-2 border-t border-[#263A50] pt-5">
        <div className="flex items-center gap-2 text-[#45C6E8] text-xs font-medium uppercase tracking-wider">
          <Compass className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Verified Telemetry</span>
        </div>
        <h2 className="font-editorial text-xl font-medium text-[#EDF4F8]">
          Honest Ground &amp; Model Data
        </h2>
        <p className="text-sm text-[#A2B4C5] leading-relaxed">
          Combines official monitoring networks with regional atmospheric models, clearly separating
          observed monitors from modelled city conditions.
        </p>
      </div>

      <div className="space-y-2 border-t border-[#263A50] pt-5">
        <div className="flex items-center gap-2 text-[#29B99A] text-xs font-medium uppercase tracking-wider">
          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Spatial Station Map</span>
        </div>
        <h2 className="font-editorial text-xl font-medium text-[#EDF4F8]">
          Explore Real Sensors
        </h2>
        <p className="text-sm text-[#A2B4C5] leading-relaxed">
          Inspect verified monitoring stations around any city worldwide across AQI, PM2.5, PM10,
          nitrogen dioxide, and ozone layers.
        </p>
      </div>

      <div className="space-y-2 border-t border-[#263A50] pt-5">
        <div className="flex items-center gap-2 text-[#45C6E8] text-xs font-medium uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Contextual AI Guidance</span>
        </div>
        <h2 className="font-editorial text-xl font-medium text-[#EDF4F8]">
          Tailored Daily Decisions
        </h2>
        <p className="text-sm text-[#A2B4C5] leading-relaxed">
          Dynamic recommendations for outdoor exertion, commute timing, ventilation, and sensitive
          households grounded strictly in current readings.
        </p>
      </div>

      <div className="space-y-2 border-t border-[#263A50] pt-5">
        <div className="flex items-center gap-2 text-[#F1AC51] text-xs font-medium uppercase tracking-wider">
          <Wind className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Actionable Alternatives</span>
        </div>
        <h2 className="font-editorial text-xl font-medium text-[#EDF4F8]">
          Mobility &amp; Community Briefs
        </h2>
        <p className="text-sm text-[#A2B4C5] leading-relaxed">
          Compare cleaner commute options for current conditions and share location-grounded
          advisories with schools, neighborhoods, and workplaces.
        </p>
      </div>
    </section>
  );
}

/**
 * Editorial Earth Observatory entry view (`/`).
 * Combines a layered orbital Earth-horizon visual with live atmospheric context
 * for the active city and direct entry into Overview or Air Quality Map.
 */
export function CoverView({
  location,
  bundle,
  effectiveDataState,
  onNavigate,
}: CoverViewProps) {
  return (
    <div className="space-y-12 pb-12">
      {/* Orbital Horizon Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[#263A50] bg-[#0D1827] px-6 py-12 sm:px-12 sm:py-16 lg:py-20">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div
            className="absolute -right-24 -top-24 h-[440px] w-[440px] rounded-full opacity-35 blur-3xl"
            style={{
              background:
                "radial-gradient(circle, rgba(69,198,232,0.32) 0%, rgba(41,185,154,0.12) 48%, rgba(8,15,27,0) 75%)",
            }}
          />
          <svg
            viewBox="0 0 1200 420"
            className="absolute bottom-0 left-0 w-full h-auto opacity-85"
            preserveAspectRatio="xMidYMax slice"
          >
            <defs>
              <linearGradient id="earthAtmosphereArc" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#29B99A" stopOpacity="0.05" />
                <stop offset="35%" stopColor="#45C6E8" stopOpacity="0.65" />
                <stop offset="68%" stopColor="#29B99A" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#45C6E8" stopOpacity="0.05" />
              </linearGradient>
              <radialGradient id="planetBody" cx="50%" cy="100%" r="75%">
                <stop offset="0%" stopColor="#122136" stopOpacity="0.95" />
                <stop offset="72%" stopColor="#080F1B" stopOpacity="0.98" />
                <stop offset="100%" stopColor="#080F1B" stopOpacity="1" />
              </radialGradient>
            </defs>
            <ellipse
              cx="600"
              cy="690"
              rx="860"
              ry="430"
              fill="none"
              stroke="#263A50"
              strokeWidth="1"
              strokeDasharray="4 8"
              opacity="0.6"
            />
            <ellipse
              cx="600"
              cy="730"
              rx="820"
              ry="415"
              fill="url(#planetBody)"
              stroke="url(#earthAtmosphereArc)"
              strokeWidth="3"
            />
          </svg>
        </div>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-end">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 text-xs font-medium tracking-wide uppercase text-[#45C6E8]">
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>BreatheWise Atmospheric Observatory</span>
            </div>

            <h1 className="font-editorial text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] tracking-tight text-[#EDF4F8]">
              The atmosphere is telling a story.
            </h1>

            <p className="text-base sm:text-lg text-[#A2B4C5] max-w-xl leading-relaxed">
              Understand the air around you. Discover what is changing. Make informed decisions.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate("/overview")}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#45C6E8] text-[#080F1B] font-semibold text-sm hover:bg-[#6CD4EE] transition-colors"
              >
                Explore Your Air
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate("/map")}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-[#263A50] bg-[#122136]/90 text-[#EDF4F8] font-medium text-sm hover:bg-[#182A3F] hover:border-[#45C6E8]/50 transition-colors"
              >
                Open Air Quality Map
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <CoverAtmosphericCard
              location={location}
              bundle={bundle}
              effectiveDataState={effectiveDataState}
              onNavigate={onNavigate}
            />
          </div>
        </div>
      </section>

      {/* Editorial Pillars */}
      <CoverPillars />
    </div>
  );
}
