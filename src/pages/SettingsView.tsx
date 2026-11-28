import { Database, RotateCcw, ShieldCheck } from "lucide-react";
import type { HouseholdProfile, LocationResult } from "../schemas/air-quality.ts";

interface SettingsViewProps {
  location: LocationResult;
  householdProfile: HouseholdProfile;
  onChangeProfile: (p: HouseholdProfile) => void;
  unitSystem: "metric" | "imperial";
  onChangeUnitSystem: (u: "metric" | "imperial") => void;
  onResetAll: () => void;
}

/**
 * Clean Earth Observatory Settings (`/settings`).
 * Focuses strictly on location context, household guidance preferences,
 * units, privacy reset, and data provenance transparency.
 */
export function SettingsView({
  location,
  householdProfile,
  onChangeProfile,
  unitSystem,
  onChangeUnitSystem,
  onResetAll,
}: SettingsViewProps) {
  return (
    <div className="space-y-8 pb-12 max-w-4xl">
      <div className="space-y-1.5">
        <h1 className="font-editorial text-3xl font-semibold text-[#EDF4F8]">Settings</h1>
        <p className="text-sm text-[#A2B4C5]">
          Manage your active region, household health focus, measurement units, and saved browser
          preferences.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Household Guidance Profile */}
        <section className="rounded-2xl border border-[#263A50] bg-[#122136] p-6 space-y-4">
          <h2 className="font-editorial text-lg font-semibold text-[#EDF4F8]">
            Household Guidance Profile
          </h2>
          <div className="space-y-2.5" role="radiogroup" aria-label="Household sensitivity profile">
            {[
              { id: "standard", label: "General Adult Household" },
              { id: "child", label: "Children & School Commutes" },
              { id: "older_adult", label: "Older Adults (65+)" },
              { id: "sensitive_lungs", label: "Asthma / Sensitive Lungs / Cardiovascular" },
            ].map((opt) => (
              <label
                key={opt.id}
                className="flex items-center gap-3 p-3 rounded-xl border border-[#263A50] bg-[#0D1827] hover:bg-[#182A3F] cursor-pointer text-xs text-[#EDF4F8]"
              >
                <input
                  type="radio"
                  name="household-profile"
                  checked={householdProfile === opt.id}
                  onChange={() => onChangeProfile(opt.id as HouseholdProfile)}
                  className="accent-[#45C6E8]"
                />
                <span className="font-medium">{opt.label}</span>
              </label>
            ))}
          </div>
        </section>

        {/* Units, Location & Privacy */}
        <section className="rounded-2xl border border-[#263A50] bg-[#122136] p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <h2 className="font-editorial text-lg font-semibold text-[#EDF4F8]">
              Units &amp; Location
            </h2>

            <div className="rounded-xl border border-[#263A50] bg-[#0D1827] p-3.5 text-xs space-y-1">
              <div className="text-[#9BB0C5]">Active Monitoring Region</div>
              <div className="font-medium text-[#EDF4F8] text-sm">
                {location.name}, {location.country}
              </div>
              <div className="text-[#9BB0C5]">
                Change location anytime using the city selector in the top bar.
              </div>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-[#A2B4C5]">Distance Units</span>
              <select
                value={unitSystem}
                onChange={(e) => onChangeUnitSystem(e.target.value as "metric" | "imperial")}
                className="w-full px-3 py-2.5 rounded-lg border border-[#263A50] bg-[#080F1B] text-[#EDF4F8]"
              >
                <option value="metric">Metric (kilometers, µg/m³)</option>
                <option value="imperial">Imperial (miles, µg/m³)</option>
              </select>
            </label>
          </div>

          <div className="pt-4 border-t border-[#263A50] space-y-3">
            <div className="flex items-center gap-2 text-xs text-[#6EE7CB]">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Preferences stay locally in your browser.</span>
            </div>
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#263A50] bg-[#0D1827] text-xs font-medium text-[#EDF4F8] hover:border-[#45C6E8]/50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Saved Preferences</span>
            </button>
          </div>
        </section>
      </div>

      {/* About & Data Sources */}
      <section className="rounded-2xl border border-[#263A50] bg-[#0D1827] p-6 space-y-3 text-xs text-[#A2B4C5]">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#EDF4F8]">
          <Database className="w-4 h-4 text-[#45C6E8]" aria-hidden="true" />
          <span>About &amp; Data Sources</span>
        </div>
        <p className="leading-relaxed">
          BreatheWise synthesizes live air quality and meteorological observations from India&apos;s
          Central Pollution Control Board (CPCB), OpenAQ ground sensors, Open-Meteo Copernicus CAMS
          atmospheric models, and optional Google Air Quality feeds. Composite indices are never
          fabricated when local sensors or providers are unavailable.
        </p>
      </section>
    </div>
  );
}
