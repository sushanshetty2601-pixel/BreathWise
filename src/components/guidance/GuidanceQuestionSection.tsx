import { ExternalLink, Globe, Loader2, MapPin, Send, Sparkles } from "lucide-react";
import type { AskResponse, GroundingMode } from "../../schemas/air-quality.ts";

interface GuidanceQuestionSectionProps {
  groundingMode: GroundingMode;
  setGroundingMode: (mode: GroundingMode) => void;
  question: string;
  setQuestion: (q: string) => void;
  onSubmit: (text: string, modeOverride?: GroundingMode) => void;
  asking: boolean;
  askError: string | null;
  answer: AskResponse | null;
  sampleQuestions: Record<GroundingMode, string[]>;
}

export function GuidanceQuestionSection({
  groundingMode,
  setGroundingMode,
  question,
  setQuestion,
  onSubmit,
  asking,
  askError,
  answer,
  sampleQuestions,
}: GuidanceQuestionSectionProps) {
  const getLabelForMode = (mode: GroundingMode) => {
    if (mode === "search") {
      return "Ask about current local smog alerts, school closures, or regional air quality news (grounded via Google Search)";
    }
    if (mode === "maps") {
      return "Ask for nearby low-exposure commute routes, parks, or indoor transit centers (grounded via Google Maps places)";
    }
    return "Ask any question about today's air quality, health risk, or tailored routines (grounded in live telemetry)";
  };

  return (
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
          onSubmit(question);
        }}
        className="space-y-3"
      >
        <label htmlFor="ai-question-input" className="block text-xs text-[#A2B4C5]">
          {getLabelForMode(groundingMode)}
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="ai-question-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              groundingMode === "search"
                ? "e.g. Any government pollution health advisories or odd-even rules in Delhi today?"
                : groundingMode === "maps"
                  ? "e.g. Which nearby Metro station provides an underground commute route?"
                  : "e.g. Can my asthmatic child attend an outdoor football match at 4 PM?"
            }
            className="flex-1 px-4 py-2.5 rounded-lg border border-[#263A50] bg-[#080F1B] text-xs sm:text-sm text-[#EDF4F8] placeholder:text-[#9BB0C5]"
          />
          <button
            type="submit"
            disabled={asking || question.trim().length < 2}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#45C6E8] text-[#080F1B] font-semibold text-xs sm:text-sm hover:bg-[#6CD4EE] disabled:opacity-50 transition-colors"
          >
            {asking ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{asking ? "Synthesizing..." : "Ask AI"}</span>
          </button>
        </div>
      </form>

      {/* Suggested Prompts */}
      <div className="space-y-1.5 pt-1">
        <div className="text-[11px] font-medium text-[#9BB0C5]">Grounded prompt ideas:</div>
        <div className="flex flex-wrap gap-2">
          {sampleQuestions[groundingMode].map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setQuestion(q);
                onSubmit(q, groundingMode);
              }}
              className="text-left text-xs px-3 py-1.5 rounded-md border border-[#263A50] bg-[#0D1827] text-[#A2B4C5] hover:text-[#EDF4F8] hover:bg-[#182A3F] transition-colors"
            >
              &ldquo;{q}&rdquo;
            </button>
          ))}
        </div>
      </div>

      {askError && (
        <div className="rounded-xl border border-[#EF6268]/45 bg-[#EF6268]/15 p-4 text-xs sm:text-sm text-[#FCA5A9]">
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
                {answer.actions.map((a) => (
                  <li key={`action-${a}`}>{a}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-semibold text-[#8CE0F7] mb-1.5">Verified Context Used</div>
              <ul className="space-y-1.5 text-[#A2B4C5] list-disc pl-4">
                {answer.evidence.map((ev) => (
                  <li key={`evidence-${ev}`}>{ev}</li>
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
  );
}
