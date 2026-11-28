import { useState } from "react";
import { Bus, Flame, Home, Leaf, ShieldCheck, TrainFront, Wind } from "lucide-react";
import type { AirQualityBundle, HouseholdProfile } from "../schemas/air-quality.ts";
import { TRANSPORT_FACTORS, type RegionFactorSet } from "../lib/aqi/emissions.ts";
import { AqiBadge } from "../components/AqiBadge.tsx";

interface ChoicesViewProps {
  bundle: AirQualityBundle | null;
  unitSystem: "metric" | "imperial";
  householdProfile?: HouseholdProfile;
}

const CLEAN_COOKING_OPTIONS = [
  {
    habit: "Induction / Electric Pressure Cooking + Exhaust",
    personalImpact: "Avoids indoor combustion PM2.5 and NO₂ spikes inside the kitchen.",
    communityImpact: "Eliminates localized domestic fuel smoke during stagnant evenings.",
    guidance: "Pair high-heat frying or sautéing with outdoor exhaust extraction.",
  },
  {
    habit: "Vented LPG Cooking",
    personalImpact: "Avoids solid-fuel soot while emitting moderate NO₂ indoors.",
    communityImpact: "Significantly lower neighborhood fine-particulate load than wood or coal.",
    guidance: "Run kitchen extractor fans and ventilate briefly during lower outdoor pollution hours.",
  },
  {
    habit: "Electric Heating Instead of Biomass / Solid Fuel",
    personalImpact: "Prevents acute indoor carbon monoxide and fine smoke exposure.",
    communityImpact: "Removes ground-level winter smoke plumes that trap under inversions.",
    guidance: "Never burn wood, charcoal, or garden waste during stagnant winter nights.",
  },
];

function resolveRegionForCity(countryCode?: string): RegionFactorSet {
  const cc = (countryCode ?? "").toUpperCase();
  if (cc === "GB") return "uk_defra";
  if (cc === "US" || cc === "CA" || cc === "MX") return "us_epa";
  return "india";
}

function getMobilityDirectImpact(mode: string, highSmog: boolean): {
  personal: string;
  community: string;
} {
  if (mode === "walk_cycle") {
    return {
      personal: highSmog
        ? "Heavy breathing in poor air increases inhaled PM2.5 dose; pause intense rides today."
        : "Zero vehicle cabin accumulation; choose low-traffic side streets away from tailpipes.",
      community: "Zero direct tailpipe NO₂ or particulate emissions.",
    };
  }
  if (mode === "metro_rail") {
    return {
      personal: "Enclosed stations/cars cut direct roadside exhaust exposure vs open streets.",
      community: "Moves dozens of commuters per car with zero street-level tailpipe exhaust.",
    };
  }
  if (mode === "city_bus") {
    return {
      personal: "Higher seating elevation avoids immediate ground-level tailpipe plumes.",
      community: "Replaces multiple solo vehicles per trip, cutting corridor congestion and NO₂.",
    };
  }
  if (mode === "carpool_2" || mode === "carpool_3") {
    return {
      personal: "Recirculate cabin air on congested corridors to limit traffic PM2.5 ingress.",
      community: "Divides vehicle emissions across passengers and reduces peak-hour road idling.",
    };
  }
  if (mode === "two_wheeler") {
    return {
      personal: "Direct exposure to roadside brake dust and exhaust; wear a fitted N95 mask.",
      community: "Lower fuel burn than a solo car, though direct two-stroke/tailpipe emissions remain.",
    };
  }
  return {
    personal: "Closed windows + cabin air recirculation reduce road dust, though CO₂ builds up on long drives.",
    community: "Highest per-person street emissions and traffic idling contribution.",
  };
}

/**
 * Sustainable Choices (`/choices`).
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
  const region = resolveRegionForCity(bundle?.location.countryCode);
  const highSmog =
    bundle?.category === "Poor" ||
    bundle?.category === "Very Poor" ||
    bundle?.category === "Severe";
  const hasInversion =
    bundle?.winterSmog.inversionStatus === "Likely Thermal Inversion" ||
    bundle?.winterSmog.inversionStatus === "Weak / Shallow Mixing";
  const ventLabel = bundle?.winterSmog.ventilationWindow?.label ?? null;

  const parsedKm = Number.parseFloat(tripKmInput);
  const validKm = Number.isFinite(parsedKm) && parsedKm > 0 && parsedKm <= 500 ? parsedKm : null;
  const displayDistanceKm =
    validKm !== null ? (unitSystem === "imperial" ? validKm * 1.60934 : validKm) : null;

  const soloCarFactor =
    TRANSPORT_FACTORS.find((f) => f.mode === "car_petrol")?.factorsKgCo2ePerKm[region] ?? 0.142;
  const metroFactor =
    TRANSPORT_FACTORS.find((f) => f.mode === "metro_rail")?.factorsKgCo2ePerKm[region] ?? 0.023;
  const busFactor =
    TRANSPORT_FACTORS.find((f) => f.mode === "city_bus")?.factorsKgCo2ePerKm[region] ?? 0.0152;

  const profileNote =
    householdProfile === "child"
      ? "Calibrated for children & school runs (higher breathing rate per body weight)."
      : householdProfile === "older_adult"
        ? "Calibrated for older adults (65+) needing lower cardiovascular strain."
        : householdProfile === "sensitive_lungs"
          ? "Calibrated for asthma & sensitive lungs (minimizing indoor/outdoor triggers)."
          : "Calibrated for everyday household routines and urban commuting.";

  const indoorHacks = [
    {
      title: highSmog || hasInversion ? "Seal Drafts & Time Short Airing" : "Cross-Ventilate During Clean Hours",
      action: ventLabel
        ? `Keep outer doors/windows closed during peak morning/evening smog; air rooms briefly during ${ventLabel}.`
        : highSmog
          ? "Keep windows closed when outdoor haze or traffic odor is visible; seal bottom door gaps with damp cloths or weatherstripping."
          : "Open opposite windows briefly during breezy daytime hours to flush indoor CO₂ and cooking VOCs.",
      directImpact:
        "Direct impact: Prevents stagnant outdoor PM2.5 plumes from equilibrating inside sleeping and living rooms.",
    },
    {
      title: "Wet Mopping Instead of Dry Sweeping",
      action:
        "Wipe floors, window sills, and shelves with a damp cloth or wet mop rather than dry brooming or unsealed vacuuming.",
      directImpact:
        "Direct impact: Captures settled soot and coarse dust (PM10) instead of kicking particles back into breathing height.",
    },
    {
      title: "Continuous Filtration & Kitchen Extraction",
      action:
        "Run a HEPA or DIY box-fan MERV-13 filter on medium/high in bedrooms, and vent cooking steam directly outdoors.",
      directImpact:
        "Direct impact: Cuts indoor fine-particulate residency time without adding outdoor smog or ozone.",
    },
    {
      title: "Zero Indoor Smoke Discipline",
      action:
        "Pause incense sticks, scented candles, mosquito coils, and indoor solid-fuel warming during winter stagnation.",
      directImpact:
        "Direct impact: Eliminates concentrated indoor PM2.5 bursts that frequently exceed outdoor street pollution.",
    },
  ];

  const routineStages = [
    {
      window: "Morning",
      title: highSmog ? "Low-Exertion Indoor Start" : "Clean-Air Errands & Transit",
      detail: highSmog
        ? "Shift brisk walks or school sports indoors; check live station readings before opening curtains or vents."
        : "Combine school drop-offs and errands into one Metro, bus, or carpool loop away from peak intersections.",
      impact: "Lowers peak-hour inhalation dose while trimming morning cold-start vehicle exhaust.",
    },
    {
      window: "Midday",
      title: ventLabel ? "Targeted Air Exchange" : "Solar-Warmed Dispersion Check",
      detail: ventLabel
        ? `Use ${ventLabel} for brief 15-minute cross-ventilation only if outdoor visibility and odor look clear.`
        : "Boundary mixing usually peaks in early afternoon; handle necessary outdoor chores then.",
      impact: "Refreshes indoor oxygen during maximum atmospheric dilution without trapping stagnant haze.",
    },
    {
      window: "Evening",
      title: hasInversion ? "Inversion Protection & Clean Cooking" : "Low-Emission Evening Routine",
      detail:
        "Switch to electric/vented cooking, keep car idling off at pickups, and avoid burning yard leaves or waste.",
      impact: "Prevents new smoke emissions right as evening cooling lowers the atmospheric mixing lid.",
    },
  ];

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#29B99A]">
            <Leaf className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Low-Emission Routines &amp; Indoor Hacks</span>
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#EDF4F8]">
            Sustainable Choices
          </h1>
          <p className="text-sm text-[#A2B4C5] max-w-2xl">
            Low-emission daily routines, indoor air quality hacks, and cleaner alternatives for{" "}
            {bundle ? bundle.location.name : "your city"} — with transparent personal exposure and
            neighborhood emission impacts. {profileNote}
          </p>
        </div>

        {bundle && <AqiBadge category={bundle.category} aqi={bundle.primaryAqi} size="md" />}
      </div>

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
              ? `Dispersion alert: ${bundle?.winterSmog.inversionStatus}`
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

      {/* Urban Mobility Comparison */}
      <section
        aria-label="Mobility alternatives"
        className="rounded-2xl border border-[#263A50] bg-[#122136] p-6 sm:p-7 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#263A50] pb-4">
          <div className="flex items-center gap-2">
            <TrainFront className="w-4 h-4 text-[#45C6E8]" aria-hidden="true" />
            <h2 className="font-editorial text-xl font-semibold text-[#EDF4F8]">
              Commute Alternatives &amp; Direct Impact
            </h2>
          </div>
          <span className="text-xs text-[#9BB0C5]">
            {highSmog
              ? "High pollution detected: enclosed transit lowers inhalation exposure vs open roads"
              : "Active modes are favorable when street-level traffic emissions are avoided"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {TRANSPORT_FACTORS.map((row) => {
            const factor = row.factorsKgCo2ePerKm[region];
            const direct = getMobilityDirectImpact(row.mode, highSmog);

            return (
              <div
                key={row.mode}
                className="rounded-xl border border-[#263A50] bg-[#0D1827] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#EDF4F8]">{row.label}</h3>
                    <span className="font-mono-tabular text-xs text-[#6EE7CB]">
                      {factor} kg CO₂e/km
                    </span>
                  </div>
                  <p className="text-xs text-[#A2B4C5] leading-relaxed">
                    <strong className="text-[#EDF4F8]">Your exposure:</strong> {direct.personal}
                  </p>
                  <p className="text-xs text-[#8CE0F7] leading-relaxed">
                    <strong className="text-[#EDF4F8]">Local air impact:</strong> {direct.community}
                  </p>
                </div>
                <div className="text-[11px] text-[#9BB0C5] border-t border-[#263A50] pt-2">
                  {row.sourceCitation[region]}
                </div>
              </div>
            );
          })}
        </div>

        {/* Optional Single-Trip Carbon Comparison (Only computes with valid user input) */}
        <div className="rounded-xl border border-[#263A50] bg-[#080F1B] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#EDF4F8]">
              <Bus className="w-4 h-4 text-[#29B99A]" aria-hidden="true" />
              <span>Optional Trip Emissions Check</span>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="trip-distance-input" className="text-xs text-[#A2B4C5]">
                Round-trip distance ({unitSystem === "imperial" ? "mi" : "km"}):
              </label>
              <input
                id="trip-distance-input"
                type="number"
                min="0"
                max="500"
                step="0.5"
                value={tripKmInput}
                onChange={(e) => setTripKmInput(e.target.value)}
                placeholder="e.g. 12"
                className="w-24 px-2.5 py-1.5 text-xs font-mono-tabular rounded-md border border-[#263A50] bg-[#122136] text-[#EDF4F8] placeholder:text-[#9BB0C5]"
              />
            </div>
          </div>

          {displayDistanceKm !== null ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-[#263A50]">
              <div>
                <span className="text-[#9BB0C5]">Solo Petrol Car:</span>{" "}
                <span className="font-mono-tabular font-semibold text-[#EDF4F8]">
                  {(displayDistanceKm * soloCarFactor).toFixed(2)} kg CO₂e
                </span>
              </div>
              <div>
                <span className="text-[#9BB0C5]">Metro / Rail:</span>{" "}
                <span className="font-mono-tabular font-semibold text-[#6EE7CB]">
                  {(displayDistanceKm * metroFactor).toFixed(2)} kg CO₂e
                </span>
              </div>
              <div>
                <span className="text-[#9BB0C5]">City Bus:</span>{" "}
                <span className="font-mono-tabular font-semibold text-[#8CE0F7]">
                  {(displayDistanceKm * busFactor).toFixed(2)} kg CO₂e
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#9BB0C5]">
              Enter a trip distance above to compare direct per-trip operational emissions without
              inflated annual assumptions.
            </p>
          )}
        </div>
      </section>

      {/* Clean Cooking & Heating Choices */}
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
          {CLEAN_COOKING_OPTIONS.map((item) => (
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
    </div>
  );
}
