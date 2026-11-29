import { useCallback, useEffect, useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import type {
  AirQualityBundle,
  AskResponse,
  GroundingMode,
  GuidanceResponse,
  HouseholdProfile,
} from "../schemas/air-quality.ts";
import { askBreatheWiseAi, fetchDynamicGuidance, buildAiContextFromBundle } from "../lib/api-client.ts";
import { GuidanceBriefingPanel } from "../components/guidance/GuidanceBriefingPanel.tsx";
import { GuidanceQuestionSection } from "../components/guidance/GuidanceQuestionSection.tsx";
import { GuidanceContextSidebar } from "../components/guidance/GuidanceContextSidebar.tsx";

interface GuidanceViewProps {
  bundle: AirQualityBundle | null;
  householdProfile: HouseholdProfile;
  onChangeHouseholdProfile: (profile: HouseholdProfile) => void;
}

const SAMPLE_QUESTIONS: Record<GroundingMode, string[]> = {
  telemetry: [
    "Should my children do outdoor physical education this morning?",
    "When is the best time today to air out my apartment?",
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
          <GuidanceBriefingPanel
            bundle={bundle}
            guidance={guidance}
            guidanceLoading={guidanceLoading}
            guidanceError={guidanceError}
          />

          <GuidanceQuestionSection
            groundingMode={groundingMode}
            setGroundingMode={setGroundingMode}
            question={question}
            setQuestion={setQuestion}
            onSubmit={submitQuestion}
            asking={asking}
            askError={askError}
            answer={answer}
            sampleQuestions={SAMPLE_QUESTIONS}
          />
        </div>

        {/* Right Grounded Context & Voluntary Inputs */}
        <GuidanceContextSidebar
          bundle={bundle}
          householdProfile={householdProfile}
          onChangeHouseholdProfile={onChangeHouseholdProfile}
          onApplyActivities={setAppliedActivities}
        />
      </div>
    </div>
  );
}
