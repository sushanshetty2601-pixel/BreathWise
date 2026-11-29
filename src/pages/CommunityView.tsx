import { useMemo, useState } from "react";
import { Building2, Check, Copy, School, Users } from "lucide-react";
import type { AirQualityBundle } from "../schemas/air-quality.ts";
import { AqiBadge } from "../components/AqiBadge.tsx";
import {
  type AudienceKey,
  generateCommunityAdvisory,
} from "../lib/community-advisory.ts";

interface CommunityViewProps {
  bundle: AirQualityBundle | null;
}

const AUDIENCE_TABS = [
  { id: "school", label: "Schools & Parents" },
  { id: "residential", label: "Residential" },
  { id: "workplace", label: "Workplaces" },
] as const;

/**
 * Data-Driven Community Advisory (`/community`).
 * Generates location-specific advisories for Schools & Parents, Residential Communities,
 * and Workplaces strictly from active telemetry with explicit data limitations.
 */
export function CommunityView({ bundle }: CommunityViewProps) {
  const [audience, setAudience] = useState<AudienceKey>("school");
  const [copied, setCopied] = useState(false);

  const advisory = useMemo(
    () => generateCommunityAdvisory(bundle, audience),
    [bundle, audience],
  );

  const schoolSummary = useMemo(
    () => generateCommunityAdvisory(bundle, "school").actionText,
    [bundle],
  );
  const residentialSummary = useMemo(
    () => generateCommunityAdvisory(bundle, "residential").actionText,
    [bundle],
  );
  const workplaceSummary = useMemo(
    () => generateCommunityAdvisory(bundle, "workplace").actionText,
    [bundle],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(advisory.draftText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked in non-HTTPS test runners
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#45C6E8]">
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Location-Grounded Outreach</span>
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#EDF4F8]">
            Community Advisory
          </h1>
          <p className="text-sm text-[#A2B4C5] max-w-2xl">
            Prepare shareable, telemetry-grounded advisories for schools, residential neighborhoods,
            and workplaces in {advisory.city}.
          </p>
        </div>

        {bundle && <AqiBadge category={bundle.category} aqi={bundle.primaryAqi} size="md" />}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Advisory Composer */}
        <section
          aria-label="Community advisory composer"
          className="lg:col-span-7 rounded-2xl border border-[#263A50] bg-[#122136] p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-editorial text-xl font-semibold text-[#EDF4F8]">
              Shareable Advisory Draft
            </h2>
            <div className="inline-flex rounded-lg border border-[#263A50] bg-[#0D1827] p-1 text-xs">
              {AUDIENCE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAudience(tab.id as AudienceKey)}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                    audience === tab.id
                      ? "bg-[#182A3F] text-[#EDF4F8] border border-[#263A50]"
                      : "text-[#A2B4C5] hover:text-[#EDF4F8]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            aria-label="Generated community advisory text"
            readOnly
            rows={7}
            value={advisory.draftText}
            className="w-full p-4 text-xs sm:text-sm font-mono-tabular rounded-xl border border-[#263A50] bg-[#080F1B] text-[#EDF4F8] leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#45C6E8] text-[#080F1B] text-xs font-semibold hover:bg-[#6CD4EE] transition-colors"
            >
              {copied ? (
                <Check className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{copied ? "Copied to Clipboard" : "Copy Advisory Text"}</span>
            </button>
            <span className="text-xs text-[#9BB0C5]">{advisory.limitationNote}</span>
          </div>
        </section>

        {/* Live Role Summaries */}
        <section
          aria-label="Audience-specific live briefings"
          className="lg:col-span-5 space-y-4"
        >
          <div className="rounded-xl border border-[#263A50] bg-[#0D1827] p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#45C6E8]">
              <School className="w-4 h-4" aria-hidden="true" />
              <span>Schools &amp; Parents</span>
            </div>
            <p className="text-xs sm:text-sm text-[#A2B4C5] leading-relaxed">{schoolSummary}</p>
          </div>

          <div className="rounded-xl border border-[#263A50] bg-[#0D1827] p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#29B99A]">
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Residential Communities</span>
            </div>
            <p className="text-xs sm:text-sm text-[#A2B4C5] leading-relaxed">{residentialSummary}</p>
          </div>

          <div className="rounded-xl border border-[#263A50] bg-[#0D1827] p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F1AC51]">
              <Building2 className="w-4 h-4" aria-hidden="true" />
              <span>Workplaces &amp; Transit</span>
            </div>
            <p className="text-xs sm:text-sm text-[#A2B4C5] leading-relaxed">{workplaceSummary}</p>
          </div>
        </section>
      </div>
    </div>
  );
}
