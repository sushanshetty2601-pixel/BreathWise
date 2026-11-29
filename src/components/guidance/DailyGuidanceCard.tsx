import { Bus, CheckCircle2, Home, ShieldAlert, Sun } from "lucide-react";
import type { GuidanceResponse } from "../../schemas/air-quality.ts";

interface DailyGuidanceCardProps {
  guidance: GuidanceResponse;
}

export function DailyGuidanceCard({ guidance }: DailyGuidanceCardProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-base sm:text-lg text-[#EDF4F8] font-medium leading-relaxed">
          {guidance.conciseBriefing}
        </p>
      </div>

      {/* Three Core Activity Dimensions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#263A50] bg-[#0D1827] p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#45C6E8]">
            <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Outdoor Activity</span>
          </div>
          <p className="text-xs sm:text-sm text-[#A2B4C5] leading-relaxed">
            {guidance.outdoorGuidance}
          </p>
        </div>

        <div className="rounded-xl border border-[#263A50] bg-[#0D1827] p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#29B99A]">
            <Bus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Commute &amp; Travel</span>
          </div>
          <p className="text-xs sm:text-sm text-[#A2B4C5] leading-relaxed">
            {guidance.commuteGuidance}
          </p>
        </div>

        <div className="rounded-xl border border-[#263A50] bg-[#0D1827] p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F1AC51]">
            <Home className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Home Ventilation</span>
          </div>
          <p className="text-xs sm:text-sm text-[#A2B4C5] leading-relaxed">
            {guidance.ventilationGuidance}
          </p>
        </div>
      </div>

      {/* Household Actions & Precautions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 border-t border-[#263A50] pt-5">
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6EE7CB]">
            Tailored Recommendations
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm text-[#EDF4F8]">
            {guidance.householdRecommendations.map((item) => (
              <li key={`rec-${item}`} className="flex items-start gap-2">
                <CheckCircle2
                  className="w-4 h-4 text-[#29B99A] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F8CC8E]">
            Key Precautions
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm text-[#A2B4C5]">
            {guidance.precautions.map((item) => (
              <li key={`prec-${item}`} className="flex items-start gap-2">
                <ShieldAlert
                  className="w-4 h-4 text-[#F1AC51] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Reasoning & Honest Data Disclosure */}
      <div className="rounded-xl border border-[#263A50] bg-[#080F1B] p-4 space-y-2 text-xs text-[#A2B4C5]">
        <div>
          <strong className="text-[#EDF4F8]">Why this guidance:</strong>{" "}
          {guidance.reasoningExplanation}
        </div>
        <div className="text-[#9BB0C5]">{guidance.dataDisclosure}</div>
      </div>
    </div>
  );
}
