import { Flame, ShieldCheck } from "lucide-react";
import { type CleanCookingOptionItem, CLEAN_COOKING_OPTIONS } from "../../lib/clean-cooking-data.ts";

export type { CleanCookingOptionItem };

interface CleanCookingSectionProps {
  options?: readonly CleanCookingOptionItem[];
}

export function CleanCookingSection({ options = CLEAN_COOKING_OPTIONS }: CleanCookingSectionProps) {
  return (
    <section
      aria-label="Clean cooking and household heating"
      className="rounded-2xl border border-[#263A50] bg-[#122136] p-6 sm:p-7 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263A50] pb-4">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-[#F1AC51]" aria-hidden="true" />
          <h2 className="font-editorial text-xl font-semibold text-[#EDF4F8]">
            Indoor Clean Cooking &amp; Heating
          </h2>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-[#9BB0C5]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#29B99A]" aria-hidden="true" />
          <span>Direct indoor &amp; neighborhood impact</span>
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {options.map((item) => (
          <div
            key={item.habit}
            className="rounded-xl border border-[#263A50] bg-[#0D1827] p-4 space-y-2"
          >
            <h3 className="text-sm font-semibold text-[#EDF4F8]">{item.habit}</h3>
            <p className="text-xs text-[#6EE7CB] font-medium">{item.personalImpact}</p>
            <p className="text-xs text-[#8CE0F7]">{item.communityImpact}</p>
            <p className="text-xs text-[#A2B4C5] leading-relaxed border-t border-[#263A50] pt-2">
              {item.guidance}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
