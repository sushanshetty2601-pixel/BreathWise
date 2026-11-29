import { ArrowRight, Compass, Sparkles, Wind } from "lucide-react";
import type { AirQualityBundle, OverviewBriefingResponse } from "../../schemas/air-quality.ts";
import type { PageRoute } from "../TopNav.tsx";

interface OverviewBriefingSectionProps {
  bundle: AirQualityBundle;
  briefing: OverviewBriefingResponse | null;
  briefingLoading: boolean;
  briefingNotice: string | null;
  visualGuidanceSummary: string;
  onNavigate: (route: PageRoute) => void;
}

export function OverviewBriefingSection({
  bundle,
  briefing,
  briefingLoading,
  briefingNotice,
  visualGuidanceSummary,
  onNavigate,
}: OverviewBriefingSectionProps) {
  return (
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
              {briefing.recommendations.map((rec) => (
                <li key={`briefing-rec-${rec}`} className="flex items-start gap-2.5 text-sm text-[#A2B4C5]">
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
              {briefingNotice ?? visualGuidanceSummary}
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
  );
}
