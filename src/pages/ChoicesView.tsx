import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import type { AirQualityBundle, HouseholdProfile } from "../schemas/air-quality.ts";
import { CleanCookingSection } from "../components/choices/CleanCookingSection.tsx";
import { CLEAN_COOKING_OPTIONS } from "../lib/clean-cooking-data.ts";
import { IndoorHacksSection } from "../components/choices/IndoorHacksSection.tsx";
import { CommuteAlternativesSection } from "../components/choices/CommuteAlternativesSection.tsx";
import {
  buildIndoorHacks,
  buildRoutineStages,
  computeTripMetrics,
  getMobilityDirectImpact,
  getProfileNote,
  TRANSPORT_FACTORS,
} from "../lib/choices-helpers.ts";

interface ChoicesViewProps {
  bundle: AirQualityBundle | null;
  unitSystem: "metric" | "imperial";
  householdProfile?: HouseholdProfile;
}

/**
 * Sustainable Choices Workspace (`/choices`).
 * Presents location- and lifestyle-tailored low-emission daily routines, indoor air quality
 * hacks, commute alternatives, clean cooking choices, and clear explanations of direct
 * personal exposure vs. neighborhood emission impact.
 */
export function ChoicesView({
  bundle,
  unitSystem,
  householdProfile = "standard",
}: ChoicesViewProps) {
  const [tripKmInput, setTripKmInput] = useState("");

  const { region, displayDistanceKm, soloCarFactor, metroFactor, busFactor } =
    useMemo(
      () => computeTripMetrics(tripKmInput, unitSystem, bundle?.location.countryCode),
      [tripKmInput, unitSystem, bundle?.location.countryCode],
    );

  const highSmog =
    bundle?.category === "Poor" ||
    bundle?.category === "Very Poor" ||
    bundle?.category === "Severe";

  const hasInversion =
    bundle?.winterSmog.inversionStatus === "Likely Thermal Inversion" ||
    bundle?.winterSmog.inversionStatus === "Weak / Shallow Mixing";

  const profileNote = getProfileNote(householdProfile);
  const indoorHacks = useMemo(() => buildIndoorHacks(bundle), [bundle]);
  const routineStages = useMemo(() => buildRoutineStages(bundle), [bundle]);

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#29B99A]">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Practical &amp; High-Leverage Actions</span>
        </div>
        <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#EDF4F8]">
          Sustainable Choices
        </h1>
        <p className="text-sm text-[#A2B4C5] max-w-2xl">
          Actions tailored to {bundle?.location.name ?? "your location"}&apos;s current atmospheric conditions.
          {` `}
          <span className="text-[#EDF4F8]">{profileNote}</span>
        </p>
      </div>

      {/* Indoor Air Hacks & Low-Emission Daily Routine */}
      <IndoorHacksSection
        hasInversion={hasInversion}
        inversionStatus={bundle?.winterSmog.inversionStatus}
        indoorHacks={indoorHacks}
        routineStages={routineStages}
      />

      {/* Mobility Alternatives & Direct Impact */}
      <CommuteAlternativesSection
        highSmog={highSmog}
        transportFactors={TRANSPORT_FACTORS}
        region={region}
        getMobilityDirectImpact={getMobilityDirectImpact}
        tripKmInput={tripKmInput}
        setTripKmInput={setTripKmInput}
        unitSystem={unitSystem}
        displayDistanceKm={displayDistanceKm}
        soloCarFactor={soloCarFactor}
        metroFactor={metroFactor}
        busFactor={busFactor}
      />

      {/* Clean Cooking & Heating Guidance */}
      <CleanCookingSection options={CLEAN_COOKING_OPTIONS} />
    </div>
  );
}
