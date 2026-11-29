import { AlertCircle, Loader2 } from "lucide-react";
import type { AirQualityBundle, GuidanceResponse } from "../../schemas/air-quality.ts";
import { AqiBadge } from "../AqiBadge.tsx";
import { DailyGuidanceCard } from "./DailyGuidanceCard.tsx";

interface GuidanceBriefingPanelProps {
  bundle: AirQualityBundle | null;
  guidance: GuidanceResponse | null;
  guidanceLoading: boolean;
  guidanceError: { message: string; isKeyMissing: boolean } | null;
}

export function GuidanceBriefingPanel({
  bundle,
  guidance,
  guidanceLoading,
  guidanceError,
}: GuidanceBriefingPanelProps) {
  return (
    <section className="rounded-2xl border border-[#263A50] bg-[#122136] p-6 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#263A50] pb-4">
        <div>
          <h2 className="font-editorial text-xl font-semibold text-[#EDF4F8]">
            Live Daily Briefing
          </h2>
          <p className="text-xs text-[#9BB0C5] mt-0.5">
            Updates automatically when your city, air quality, or household profile changes.
          </p>
        </div>
        {bundle && <AqiBadge category={bundle.category} aqi={bundle.primaryAqi} size="md" />}
      </div>

      {!bundle && (
        <p className="text-sm text-[#A2B4C5]">
          Waiting for live location readings before generating guidance.
        </p>
      )}

      {bundle && guidanceLoading && (
        <div className="flex items-center gap-3 py-6 text-sm text-[#A2B4C5]">
          <Loader2 className="w-5 h-5 animate-spin text-[#45C6E8]" aria-hidden="true" />
          <span>Analyzing {bundle.location.name} conditions for your household...</span>
        </div>
      )}

      {bundle && !guidanceLoading && guidanceError && (
        <div className="rounded-xl border border-[#F1AC51]/40 bg-[#F1AC51]/10 p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F8CC8E]">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {guidanceError.isKeyMissing
                ? "AI Synthesis Offline"
                : "Guidance Temporarily Unavailable"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#EDF4F8]/90 leading-relaxed">
            {guidanceError.message}
          </p>
        </div>
      )}

      {bundle && !guidanceLoading && guidance && (
        <DailyGuidanceCard guidance={guidance} />
      )}
    </section>
  );
}
