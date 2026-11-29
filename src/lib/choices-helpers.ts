import type { AirQualityBundle, HouseholdProfile } from "../schemas/air-quality.ts";
import {
  TRANSPORT_FACTORS,
  type RegionFactorSet,
  type TransportFactorSpec,
} from "./aqi/emissions.ts";

export { TRANSPORT_FACTORS };

export function resolveRegionForCity(countryCode?: string): RegionFactorSet {
  const cc = (countryCode ?? "").toUpperCase();
  if (cc === "GB") return "uk_defra";
  if (cc === "US" || cc === "CA" || cc === "MX") return "us_epa";
  return "india";
}

export function getMobilityDirectImpact(
  mode: string,
  highSmog: boolean,
): { personal: string; community: string } {
  if (mode === "walk_cycle") {
    return {
      personal: highSmog
        ? "Caution: Active exertion increases deep lung inhalation dose during peak smog."
        : "Lowest personal vehicle exposure when using green or segregated routes.",
      community: "Zero tailpipe exhaust, zero brake dust, zero congestion burden.",
    };
  }
  if (mode === "metro_rail") {
    return {
      personal:
        "Low inhalation dose: air-conditioned or filtered cars isolate riders from roadway particulate.",
      community:
        "High efficiency per passenger-km; displaces high-emission street vehicles.",
    };
  }
  if (mode === "city_bus") {
    return {
      personal:
        "Moderate exposure: bus cabin filters cut exhaust, though open-door stops introduce road air.",
      community:
        "Takes up to 40 personal vehicles off the road, smoothing localized traffic choke points.",
    };
  }
  if (mode === "two_wheeler") {
    return {
      personal:
        "High direct roadway exposure: head-level tailpipe exhaust breathing without cabin filtration.",
      community:
        "Emits localized VOCs and fine particulate in stop-and-go urban street traffic.",
    };
  }
  if (mode.startsWith("carpool")) {
    return {
      personal: "Cabin air filter cuts street particles, but in-cabin CO₂ rises without fresh air.",
      community: "Halves per-person vehicular emissions for that specific trip corridor.",
    };
  }
  return {
    personal:
      "Cabin air recirculation reduces direct road ingestion if HEPA/cabin filter is clean.",
    community:
      "Single-occupancy car adds direct street-level exhaust and thermal road congestion.",
  };
}

export function getProfileNote(profile: HouseholdProfile): string {
  switch (profile) {
    case "child":
      return "Calibrated for children & school runs (higher breathing rate per body weight).";
    case "older_adult":
      return "Calibrated for older adults (65+) needing lower cardiovascular strain.";
    case "sensitive_lungs":
      return "Calibrated for asthma & sensitive lungs (minimizing indoor/outdoor triggers).";
    default:
      return "Calibrated for everyday household routines and urban commuting.";
  }
}

export function computeTripMetrics(
  tripKmInput: string,
  unitSystem: "metric" | "imperial",
  countryCode?: string,
) {
  const region = resolveRegionForCity(countryCode);
  const parsedKm = Number.parseFloat(tripKmInput);
  const validKm = Number.isFinite(parsedKm) && parsedKm > 0 && parsedKm <= 500 ? parsedKm : null;
  const displayDistanceKm =
    validKm !== null ? (unitSystem === "imperial" ? validKm * 1.60934 : validKm) : null;

  const soloCarFactor =
    TRANSPORT_FACTORS.find((f: TransportFactorSpec) => f.mode === "car_petrol")?.factorsKgCo2ePerKm[region] ?? 0.142;
  const metroFactor =
    TRANSPORT_FACTORS.find((f: TransportFactorSpec) => f.mode === "metro_rail")?.factorsKgCo2ePerKm[region] ?? 0.023;
  const busFactor =
    TRANSPORT_FACTORS.find((f: TransportFactorSpec) => f.mode === "city_bus")?.factorsKgCo2ePerKm[region] ?? 0.0152;

  return { region, displayDistanceKm, soloCarFactor, metroFactor, busFactor };
}

export function buildIndoorHacks(bundle: AirQualityBundle | null) {
  const highSmog =
    bundle?.category === "Poor" ||
    bundle?.category === "Very Poor" ||
    bundle?.category === "Severe";
  const hasInversion =
    bundle?.winterSmog.inversionStatus === "Likely Thermal Inversion" ||
    bundle?.winterSmog.inversionStatus === "Weak / Shallow Mixing";
  const ventLabel = bundle?.winterSmog.ventilationWindow?.label ?? null;

  return [
    {
      title:
        highSmog || hasInversion
          ? "Seal Drafts & Time Short Airing"
          : "Cross-Ventilate During Clean Hours",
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
}

export function buildRoutineStages(bundle: AirQualityBundle | null) {
  const highSmog =
    bundle?.category === "Poor" ||
    bundle?.category === "Very Poor" ||
    bundle?.category === "Severe";

  return [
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
      title: "Ventilation & Active Movement",
      detail:
        bundle?.winterSmog.ventilationWindow?.label
          ? `Best window: ${bundle.winterSmog.ventilationWindow.label}. Air living spaces or take outdoor steps while boundary mixing peaks.`
          : "Check live PM2.5 before opening windows; solar heating usually lifts boundary inversion around noon.",
      impact: "Balances indoor oxygen and aerosol clearance before evening cooling traps surface smoke.",
    },
    {
      window: "Evening",
      title: "Sealed Rooms & Filtered Living",
      detail: highSmog
        ? "Close balcony doors before sunset traffic builds; switch air purifier or DIY box filter to continuous bedroom mode."
        : "Turn off vehicle idling at school or market stops; prepare dinner with kitchen exhaust fan running.",
      impact: "Preserves healthy sleeping quarters against evening temperature inversion trapping.",
    },
  ];
}
