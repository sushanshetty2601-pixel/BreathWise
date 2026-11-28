import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Bus,
  CheckCircle2,
  ExternalLink,
  Globe,
  Home,
  Loader2,
  MapPin,
  Send,
  ShieldAlert,
  Sparkles,
  Sun,
} from "lucide-react";
import type {
  AirQualityBundle,
  AskResponse,
  GroundingMode,
  GuidanceResponse,
  HouseholdProfile,
} from "../schemas/air-quality.ts";
import {
  askBreatheWiseAi,
  buildAiContextFromBundle,
  fetchDynamicGuidance,
} from "../lib/api-client.ts";
import { AqiBadge } from "../components/AqiBadge.tsx";

interface GuidanceViewProps {
  bundle: AirQualityBundle | null;
  householdProfile: HouseholdProfile;
  onChangeHouseholdProfile: (profile: HouseholdProfile) => void;
}

const HOUSEHOLD_OPTIONS: readonly { id: HouseholdProfile; label: string }[] = [
  { id: "standard", label: "General Adult Household" },
  { id: "child", label: "Children & School Commutes" },
  { id: "older_adult", label: "Older Adults (65+)" },
  { id: "sensitive_lungs", label: "Asthma / Sensitive Lungs" },
];

const QUICK_PROMPTS_BY_MODE: Record<GroundingMode, readonly string[]> = {
  telemetry: [
    "What indoor air quality hacks cut winter smog indoors?",
    "Build a low-emission daily routine for today's air.",
    "When should we open windows for fresh air?",
    "How should children commute to school today?",
  ],
  search: [
    "Any active winter smog alerts or school advisories here today?",
    "Check recent local traffic or clean-air restrictions today.",
  ],
  maps: [
    "Find nearby Metro or rail stations for a low-exposure commute.",
    "Suggest enclosed indoor family spots or libraries nearby today.",
  ],
};

/**
 * Dynamic AI Guidance Workspace (`/guidance`).
 * Generates grounded daily guidance from live readings and supports conversational follow-ups
 * grounded in live telemetry, Google Search, or Google Maps place data.
 */
export function GuidanceView({
  bundle,
  householdProfile,
  onChangeHouseholdProfile,
}: GuidanceViewProps) {
  const [activitiesInput, setActivitiesInput] = useState("");
  const [appliedActivities, setAppliedActivities] = useState("");
  const [guidance, setGuidance] = useState<GuidanceResponse | null>(null);
  const [guidanceLoading, setGuidanceLoading] = useState(false);
  const [guidanceError, setGuidanceError] = useState<{
    message: string;
    isKeyMissing: boolean;
  } | null>(null);

  const [groundingMode, setGroundingMode] = useState<GroundingMode>("telemetry");
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<AskResponse | null>(null);

  const aiContext = useMemo(() => (bundle ? buildAiContextFromBundle(bundle) : null), [bundle]);

  const loadGuidance = useCallback(
    (signal?: AbortSignal) => {
      if (!bundle || !aiContext) {
        setGuidance(null);
        return;
      }

      setGuidanceLoading(true);
      setGuidanceError(null);

      fetchDynamicGuidance(
        {
          householdProfile,
          requestedActivities: appliedActivities,
          context: aiContext,
        },
        signal,
      )
        .then((res) => {
          setGuidance(res);
          setGuidanceLoading(false);
        })
        .catch((err: Error & { errorCode?: string }) => {
          if (err.name === "AbortError") return;
          setGuidance(null);
          setGuidanceLoading(false);
          setGuidanceError({
            isKeyMissing: err.errorCode === "AI_KEY_MISSING",
            message:
              err.errorCode === "AI_KEY_MISSING"
                ? "AI Guidance synthesis is currently offline. Verified live location readings remain visible in the context panel."
                : err.message || "Unable to generate AI guidance right now.",
          });
        });
    },
    [bundle, aiContext, householdProfile, appliedActivities],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadGuidance(controller.signal);
    return () => controller.abort();
  }, [loadGuidance]);

  const submitQuestion = async (qText: string, modeOverride?: GroundingMode) => {
    const trimmed = qText.trim();
    const activeMode = modeOverride ?? groundingMode;
    if (!aiContext || trimmed.length < 2) return;
    setAsking(true);
    setAskError(null);

    try {
      const res = await askBreatheWiseAi({
        question: trimmed,
        householdProfile,
        groundingMode: activeMode,
        context: aiContext,
      });
      setAnswer(res);
    } catch (err) {
      const e = err as Error & { errorCode?: string };
      setAskError(
        e.errorCode === "AI_KEY_MISSING"
          ? "Conversational AI synthesis is temporarily offline."
          : e.message || "Unable to get a response right now.",
      );
    } finally {
      setAsking(false);
    }
  };

  const primaryProvider =
    bundle?.attributions[0]?.provider ??
    (bundle?.provenance === "observed" ? "Ground Station" : "Atmospheric Model");

  return (
    <div className="space-y-8 pb-12">
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#45C6E8]">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Atmospheric Decision Intelligence</span>
        </div>
        <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#EDF4F8]">
          AI Guidance
        </h1>
        <p className="text-sm text-[#A2B4C5] max-w-2xl">
          Personalized outdoor, commute, ventilation, and household recommendations synthesized strictly
          from {bundle ? `${bundle.location.name}'s current telemetry` : "verified air readings"}.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Guidance Stream */}
        <div className="lg:col-span-8 space-y-6">
          {/* Dynamic Daily Guidance Panel */}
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
              <div className="space-y-6">
                <p className="text-base text-[#EDF4F8] leading-relaxed font-medium">
                  {guidance.conciseBriefing}
                </p>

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
                      {guidance.householdRecommendations.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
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
                      {guidance.precautions.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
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
            )}
          </section>

          {/* Direct Conversational Q&A */}
          <section className="rounded-2xl border border-[#263A50] bg-[#122136] p-6 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-editorial text-xl font-semibold text-[#EDF4F8]">
                Ask a Specific Question
              </h2>
              <div
                role="radiogroup"
                aria-label="AI grounding mode"
                className="inline-flex flex-wrap rounded-lg border border-[#263A50] bg-[#0D1827] p-1 text-xs"
              >
                {[
                  { id: "telemetry" as const, label: "Live Telemetry", icon: Sparkles },
                  { id: "search" as const, label: "Google Search", icon: Globe },
                  { id: "maps" as const, label: "Google Maps Places", icon: MapPin },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = groundingMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setGroundingMode(opt.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                        active
                          ? "bg-[#182A3F] text-[#EDF4F8] border border-[#45C6E8]/60"
                          : "text-[#A2B4C5] hover:text-[#EDF4F8] border border-transparent"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 text-[#45C6E8]" aria-hidden="true" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitQuestion(question);
              }}
              className="space-y-3"
            >
              <label htmlFor="ai-question-input" className="block text-xs text-[#A2B4C5]">
                {groundingMode === "search"
                  ? "Ask about current local smog alerts, school closures, or regional air quality news (grounded via Google Search)"
                  : groundingMode === "maps"
                    ? "Find nearby Metro hubs, enclosed indoor venues, or low-traffic green spots (grounded via Google Maps)"
                    : "Ask about sports timing, indoor air hacks, transit exposure, or window airing"}
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="ai-question-input"
                  type="text"
                  maxLength={500}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={
                    groundingMode === "maps"
                      ? "e.g., Nearest Metro station or indoor family center?"
                      : groundingMode === "search"
                        ? "e.g., Are there any active winter smog alerts here today?"
                        : "e.g., Should we move evening cricket practice indoors?"
                  }
                  className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-[#263A50] bg-[#080F1B] text-[#EDF4F8] placeholder:text-[#9BB0C5]"
                />
                <button
                  type="submit"
                  disabled={asking || !bundle || question.trim().length < 2}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#45C6E8] text-[#080F1B] text-sm font-semibold hover:bg-[#6CD4EE] disabled:opacity-50 transition-colors"
                >
                  {asking ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{asking ? "Analyzing..." : "Ask AI"}</span>
                </button>
              </div>
            </form>

            <div className="flex flex-wrap gap-2">
              {QUICK_PROMPTS_BY_MODE[groundingMode].map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => {
                    setQuestion(qp);
                    void submitQuestion(qp, groundingMode);
                  }}
                  className="px-3 py-1.5 rounded-md border border-[#263A50] bg-[#0D1827] text-xs text-[#A2B4C5] hover:text-[#EDF4F8] hover:border-[#45C6E8]/45 transition-colors"
                >
                  {qp}
                </button>
              ))}
            </div>

            {askError && (
              <div className="rounded-lg border border-[#EF6268]/45 bg-[#EF6268]/10 p-3.5 text-xs text-[#FCA5A9]">
                {askError}
              </div>
            )}

            {answer && (
              <div className="rounded-xl border border-[#263A50] bg-[#0D1827] p-5 space-y-4">
                <p className="text-sm sm:text-base text-[#EDF4F8] font-medium leading-relaxed">
                  {answer.summary}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-[#6EE7CB] mb-1.5">Recommended Actions</div>
                    <ul className="space-y-1.5 text-[#A2B4C5] list-disc pl-4">
                      {answer.actions.map((a, idx) => (
                        <li key={idx}>{a}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-semibold text-[#8CE0F7] mb-1.5">Verified Context Used</div>
                    <ul className="space-y-1.5 text-[#A2B4C5] list-disc pl-4">
                      {answer.evidence.map((ev, idx) => (
                        <li key={idx}>{ev}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {answer.groundingSources && answer.groundingSources.length > 0 && (
                  <div className="border-t border-[#263A50] pt-3 space-y-2">
                    <div className="text-xs font-semibold text-[#8CE0F7]">
                      {answer.groundingMode === "maps"
                        ? "Google Maps Places & Links"
                        : "Google Search Sources"}
                    </div>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {answer.groundingSources.map((src) => (
                        <li
                          key={src.uri}
                          className="rounded-lg border border-[#263A50] bg-[#122136] p-2.5 space-y-1"
                        >
                          <a
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-medium text-[#45C6E8] hover:underline"
                          >
                            {src.kind === "maps" ? (
                              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span className="truncate">{src.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>
                          {src.snippet && (
                            <p className="text-[11px] text-[#9BB0C5] line-clamp-2">{src.snippet}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="border-t border-[#263A50] pt-3 flex flex-wrap justify-between gap-2 text-xs text-[#9BB0C5]">
                  <span>Next check: {answer.nextCheck}</span>
                  <span>{answer.disclaimer}</span>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Grounded Context & Voluntary Inputs */}
        <aside
          aria-label="Household Profile and Telemetry Context"
          className="lg:col-span-4 space-y-5"
        >
          <section className="rounded-2xl border border-[#263A50] bg-[#0D1827] p-5 space-y-4">
            <h2 className="font-editorial text-lg font-semibold text-[#EDF4F8]">
              Household Context
            </h2>
            <div className="space-y-2" role="radiogroup" aria-label="Household sensitivity focus">
              {HOUSEHOLD_OPTIONS.map((opt) => {
                const selected = householdProfile === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onChangeHouseholdProfile(opt.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                      selected
                        ? "border-[#45C6E8] bg-[#45C6E8]/15 text-[#EDF4F8]"
                        : "border-[#263A50] bg-[#122136] text-[#A2B4C5] hover:text-[#EDF4F8]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedActivities(activitiesInput.trim());
              }}
              className="space-y-2 border-t border-[#263A50] pt-4"
            >
              <label htmlFor="planned-activities-input" className="block text-xs text-[#A2B4C5]">
                Optional: Focus guidance on today&apos;s planned activities
              </label>
              <div className="flex gap-2">
                <input
                  id="planned-activities-input"
                  type="text"
                  maxLength={200}
                  value={activitiesInput}
                  onChange={(e) => setActivitiesInput(e.target.value)}
                  placeholder="e.g., morning jog, bike commute"
                  className="flex-1 px-3 py-2 text-xs rounded-md border border-[#263A50] bg-[#080F1B] text-[#EDF4F8] placeholder:text-[#9BB0C5]"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-md border border-[#263A50] bg-[#182A3F] text-xs font-medium text-[#EDF4F8] hover:border-[#45C6E8]/50"
                >
                  Apply
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-2xl border border-[#263A50] bg-[#0D1827] p-5 space-y-3 text-xs">
            <h2 className="font-editorial text-lg font-semibold text-[#EDF4F8]">
              Verified Telemetry Context
            </h2>
            {bundle ? (
              <dl className="space-y-2">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#9BB0C5]">Location</dt>
                  <dd className="font-medium text-[#EDF4F8]">{bundle.location.name}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#9BB0C5]">AQI ({bundle.category})</dt>
                  <dd className="font-mono-tabular text-[#EDF4F8]">
                    {bundle.primaryAqi !== null ? bundle.primaryAqi : "Unavailable"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#9BB0C5]">Primary Pollutant</dt>
                  <dd className="text-[#EDF4F8]">{bundle.primaryPollutant ?? "None reported"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#9BB0C5]">Feed Source</dt>
                  <dd className="text-[#A2B4C5] text-right">{primaryProvider}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#9BB0C5]">Dispersion</dt>
                  <dd className="text-[#A2B4C5] text-right">{bundle.winterSmog.inversionStatus}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#9BB0C5]">Observed</dt>
                  <dd className="font-mono-tabular text-[#9BB0C5]">
                    {new Date(bundle.observedAtIso).toLocaleTimeString()}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-[#9BB0C5]">No telemetry loaded yet.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
