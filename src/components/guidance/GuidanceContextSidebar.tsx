import { useState } from "react";
import type { AirQualityBundle, HouseholdProfile } from "../../schemas/air-quality.ts";

const HOUSEHOLD_OPTIONS: Array<{ id: HouseholdProfile; label: string }> = [
  { id: "standard", label: "Standard Household (General Public)" },
  { id: "child", label: "Children & School-Going Youth" },
  { id: "older_adult", label: "Older Adults (65+)" },
  { id: "sensitive_lungs", label: "Asthma & Sensitive Lungs" },
];

interface GuidanceContextSidebarProps {
  bundle: AirQualityBundle | null;
  householdProfile: HouseholdProfile;
  onChangeHouseholdProfile: (profile: HouseholdProfile) => void;
  onApplyActivities: (activities: string) => void;
}

export function GuidanceContextSidebar({
  bundle,
  householdProfile,
  onChangeHouseholdProfile,
  onApplyActivities,
}: GuidanceContextSidebarProps) {
  const [activitiesInput, setActivitiesInput] = useState("");

  const primaryProvider =
    bundle?.attributions[0]?.provider ??
    (bundle?.provenance === "observed" ? "Ground Station" : "Atmospheric Model");

  return (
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
            onApplyActivities(activitiesInput.trim());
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
  );
}
