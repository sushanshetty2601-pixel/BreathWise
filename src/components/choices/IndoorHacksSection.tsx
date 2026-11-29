import { Home, Wind } from "lucide-react";

interface IndoorHacksSectionProps {
  hasInversion: boolean;
  inversionStatus?: string;
  indoorHacks: ReadonlyArray<{
    title: string;
    action: string;
    directImpact: string;
  }>;
  routineStages: ReadonlyArray<{
    window: string;
    title: string;
    detail: string;
    impact: string;
  }>;
}

export function IndoorHacksSection({
  hasInversion,
  inversionStatus,
  indoorHacks,
  routineStages,
}: IndoorHacksSectionProps) {
  return (
    <>
      {/* Indoor Air Quality Hacks */}
      <section
        aria-label="Indoor air quality hacks"
        className="rounded-2xl border border-[#263A50] bg-[#122136] p-6 sm:p-7 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#263A50] pb-4">
          <div className="flex items-center gap-2">
            <Home className="w-4 h-4 text-[#45C6E8]" aria-hidden="true" />
            <h2 className="font-editorial text-xl font-semibold text-[#EDF4F8]">
              Indoor Air Quality Hacks
            </h2>
          </div>
          <span className="text-xs text-[#9BB0C5]">
            {hasInversion
              ? `Dispersion alert: ${inversionStatus}`
              : "Practical home steps to cut indoor PM2.5 and dust"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {indoorHacks.map((hack) => (
            <div
              key={hack.title}
              className="rounded-xl border border-[#263A50] bg-[#0D1827] p-4 space-y-2"
            >
              <h3 className="text-sm font-semibold text-[#EDF4F8]">{hack.title}</h3>
              <p className="text-xs text-[#A2B4C5] leading-relaxed">{hack.action}</p>
              <p className="text-xs text-[#6EE7CB] border-t border-[#263A50] pt-2 leading-relaxed">
                {hack.directImpact}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Low-Emission Daily Routine */}
      <section
        aria-label="Low-emission daily routine"
        className="rounded-2xl border border-[#263A50] bg-[#0D1827] p-6 sm:p-7 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#263A50] pb-4">
          <div className="flex items-center gap-2">
            <Wind className="w-4 h-4 text-[#29B99A]" aria-hidden="true" />
            <h2 className="font-editorial text-xl font-semibold text-[#EDF4F8]">
              Low-Emission Daily Routine
            </h2>
          </div>
          <span className="text-xs text-[#9BB0C5]">
            Timed around atmospheric mixing &amp; traffic peaks
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {routineStages.map((stage) => (
            <div
              key={stage.window}
              className="rounded-xl border border-[#263A50] bg-[#122136] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#45C6E8]">
                  {stage.window}
                </div>
                <h3 className="text-sm font-semibold text-[#EDF4F8]">{stage.title}</h3>
                <p className="text-xs text-[#A2B4C5] leading-relaxed">{stage.detail}</p>
              </div>
              <div className="text-[11px] text-[#8CE0F7] border-t border-[#263A50] pt-2 leading-relaxed">
                Direct impact: {stage.impact}
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
