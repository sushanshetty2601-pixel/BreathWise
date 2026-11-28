import type {
  AirQualityBundle,
  AskResponse,
  GuidanceResponse,
  HouseholdProfile,
  OverviewBriefingResponse,
} from "../../schemas/air-quality.ts";

export interface ProfileGuidance {
  title: string;
  outdoorSummary: string;
  schoolOrCommuteNote: string;
  indoorNote: string;
}

/**
 * Generates deterministic, public-health household-specific guidance grounded in CPCB India NAQI,
 * US EPA, and WHO (2021) pollutant thresholds. Distinguishes public-health guidance from clinical care.
 */
export function buildProfileGuidance(
  bundle: AirQualityBundle,
  profile: HouseholdProfile,
): ProfileGuidance {
  const cat = bundle.category;
  const isHighRiskCategory = cat === "Poor" || cat === "Very Poor" || cat === "Severe";
  const isModerate = cat === "Moderate";

  const profileLabel =
    profile === "child"
      ? "Children & Schools"
      : profile === "older_adult"
        ? "Older Adults (65+)"
        : profile === "sensitive_lungs"
          ? "Asthma / Sensitive Lungs"
          : "General Household";

  if (isHighRiskCategory) {
    return {
      title: `${profileLabel} — Elevated Exposure Precautions`,
      outdoorSummary:
        profile === "standard"
          ? "Shift vigorous workouts indoors; wear a snug-fitting N95/FFP2 respirator along arterial roads."
          : `Minimise prolonged outdoor exposure (${cat} air). Keep quick-relief inhalers accessible and avoid peak rush-hour plumes.`,
      schoolOrCommuteNote:
        profile === "child"
          ? "Recommend moving school PE and recess indoors and closing classroom corridor doors during morning inversion."
          : "Prefer closed-cabin transit (Metro/AC bus) over open two-wheeler or brisk roadside walking.",
      indoorNote:
        bundle.winterSmog.ventilationWindow
          ? `Keep windows sealed now; limit brief cross-ventilation strictly to ${bundle.winterSmog.ventilationWindow.label}, then resume HEPA filtration.`
          : "Run HEPA or DIY MERV-13 filtration on medium-high continuously and pause incense/indoor frying exhaust without hood extraction.",
    };
  }

  if (isModerate) {
    return {
      title: `${profileLabel} — Moderate Vigilance`,
      outdoorSummary:
        profile === "standard"
          ? "Light outdoor activity is generally tolerated; monitor exertion near busy junctions."
          : "Shorten prolonged strenuous outdoor play or brisk walks if coughing or throat irritation occurs.",
      schoolOrCommuteNote:
        "Time outdoor errands away from 07:00–10:00 and 20:00–23:00 rush-hour dispersion troughs.",
      indoorNote:
        "Use kitchen exhaust hoods when cooking and run portable air cleaning during evening stagnation.",
    };
  }

  return {
    title: `${profileLabel} — Favorable Conditions`,
    outdoorSummary:
      "Current air quality allows normal outdoor exercise, school athletics, and walking commutes.",
    schoolOrCommuteNote:
      "Walking, cycling, or public transit are good low-emission commute options today.",
    indoorNote:
      "Cross-ventilate bedrooms and kitchens while ambient PM2.5 remains low; check afternoon ozone if sunny.",
  };
}

/**
 * Generates an explicit Non-AI, purely deterministic rules-based response matching the AskResponse
 * contract so users remain unblocked even when GEMINI_API_KEY is unset on the server.
 */
export function buildRulesBasedFallbackBrief(
  bundle: AirQualityBundle,
  profile: HouseholdProfile,
  question: string,
): AskResponse {
  const guidance = buildProfileGuidance(bundle, profile);
  const pm25 = bundle.pollutants.find((p) => p.id === "pm25")?.value;
  const no2 = bundle.pollutants.find((p) => p.id === "no2")?.value;

  return {
    summary: `Rules-Based Brief for ${bundle.location.name} (${bundle.category}${bundle.primaryAqi !== null ? `, AQI ${bundle.primaryAqi}` : ""}): ${guidance.outdoorSummary}`,
    actions: [
      guidance.schoolOrCommuteNote,
      guidance.indoorNote,
      `For "${question.slice(0, 80)}": target indoor air cleaning (4.8+ ACH) and plan outdoor errands around lower modelled PM2.5 windows.`,
    ],
    evidence: [
      `PM2.5: ${pm25 !== null && pm25 !== undefined ? `${pm25} µg/m³` : "Unavailable"} (WHO 2021 24h guideline: 15 µg/m³) · Provenance: ${bundle.provenance}`,
      `NO₂: ${no2 !== null && no2 !== undefined ? `${no2} µg/m³` : "Unavailable"} · Dispersion: ${bundle.winterSmog.inversionStatus} (Stagnation risk: ${bundle.winterSmog.stagnationRisk})`,
      bundle.winterSmog.ventilationWindow
        ? `${bundle.winterSmog.ventilationWindow.label} — avg ~${bundle.winterSmog.ventilationWindow.avgPm25} µg/m³ (modelled, not guaranteed safe)`
        : "No lower-pollution ventilation window computed from hourly forecast.",
    ],
    nextCheck: "Re-check local station PM2.5 and wind speed in 2 hours or before opening windows.",
    disclaimer:
      "Non-AI Rules-Based Brief: general public-health guidance only, not individualized medical advice. Consult a clinician for respiratory symptoms.",
    modelUsed: "rules-based-cpcb-who-engine",
    groundingMode: "telemetry",
    groundingSources: [],
  };
}

/**
 * Generates a complete deterministic GuidanceResponse matching the AI Guidance contract
 * strictly from active telemetry and established CPCB / WHO / US EPA guidelines.
 */
export function buildDeterministicGuidanceResponse(
  bundle: AirQualityBundle,
  profile: HouseholdProfile,
  activities?: string,
): GuidanceResponse {
  const guidance = buildProfileGuidance(bundle, profile);
  const cat = bundle.category;
  const aqi = bundle.primaryAqi;
  const city = bundle.location.name;
  const primaryPollutant = bundle.primaryPollutant ?? "PM2.5";
  const isHighRisk = cat === "Poor" || cat === "Very Poor" || cat === "Severe";
  const isModerate = cat === "Moderate";

  const activityNote = activities?.trim()
    ? ` For planned activities ("${activities.trim().slice(0, 60)}"): adjust timing away from peak inversion/stagnation hours.`
    : "";

  const conciseBriefing = isHighRisk
    ? `Air quality in ${city} is currently ${cat}${aqi !== null ? ` (AQI ${aqi})` : ""}, dominated by ${primaryPollutant}. High particulate exposure requires proactive shielding for indoor and outdoor routines.${activityNote}`
    : isModerate
      ? `Air quality in ${city} is Moderate${aqi !== null ? ` (AQI ${aqi})` : ""}. Ambient conditions permit regular schedules, though prolonged heavy exertion outdoors should be paced.${activityNote}`
      : `Air quality in ${city} is ${cat}${aqi !== null ? ` (AQI ${aqi})` : ""}. Atmospheric dispersion is favorable, supporting unrestricted outdoor activities and natural home airing.${activityNote}`;

  const householdRecs = isHighRisk
    ? [
        "Operate portable HEPA filtration continuously in occupied living and sleeping zones.",
        "Keep perimeter doors and exterior windows sealed during morning and evening stagnation.",
        bundle.winterSmog.ventilationWindow
          ? `Restrict any window airing strictly to ${bundle.winterSmog.ventilationWindow.label}.`
          : "Avoid natural cross-ventilation until ambient particulate levels decline.",
        "Ensure kitchen range hoods are vented outside during cooking; avoid indoor incense or smoking.",
      ]
    : isModerate
      ? [
          "Run air cleaners during evening hours when boundary layer compression concentrates pollutants.",
          "Ventilate cooking spaces promptly with active extraction.",
          "Check window seals and dust accumulation around high-traffic entry points.",
        ]
      : [
          "Take advantage of current low PM2.5 to cross-ventilate bedrooms and common areas.",
          "Keep air purifier filters inspected and ready for seasonal shifts.",
          "Enjoy outdoor recreation and open-air natural ventilation.",
        ];

  const precautions = isHighRisk
    ? [
        profile === "sensitive_lungs" || profile === "child"
          ? "Keep rescue inhalers accessible and avoid proximity to major traffic arterial roads."
          : "Wear a snug-fitting N95/FFP2 respirator when spending extended periods outdoors.",
        "Reschedule high-intensity outdoor cardio (running, cycling) to indoor facilities.",
      ]
    : isModerate
      ? [
          "Sensitive individuals should take breaks during extended outdoor cardio if throat irritation occurs.",
          "Avoid idling vehicles or heavy traffic intersections during peak rush hours.",
        ]
      : [
          "No special exposure restrictions are needed for healthy or active individuals today.",
          "Check afternoon ozone trends during bright sunny periods in high-traffic corridors.",
        ];

  const reasoningExplanation = `Grounded in CPCB India NAQI and WHO (2021) guidelines for ${primaryPollutant}. Atmospheric state reflects ${bundle.winterSmog.inversionStatus.toLowerCase()} with stagnation risk rated as ${bundle.winterSmog.stagnationRisk.toLowerCase()}.`;

  const dataDisclosure = `Synthesized from live verified atmospheric telemetry (${bundle.provenance} via ${bundle.attributions[0]?.provider ?? "observatory feeds"}, observed at ${new Date(bundle.observedAtIso).toLocaleTimeString()}).`;

  return {
    conciseBriefing,
    outdoorGuidance: guidance.outdoorSummary,
    commuteGuidance: guidance.schoolOrCommuteNote,
    ventilationGuidance: guidance.indoorNote,
    householdRecommendations: householdRecs.slice(0, 4),
    precautions: precautions.slice(0, 3),
    reasoningExplanation,
    dataDisclosure,
    modelUsed: "rules-based-cpcb-who-engine",
  };
}

/**
 * Generates a complete deterministic OverviewBriefingResponse matching the Overview briefing contract
 * strictly from active telemetry and established CPCB / WHO / US EPA guidelines.
 */
export function buildDeterministicOverviewBriefing(
  bundle: AirQualityBundle,
  profile: HouseholdProfile,
): OverviewBriefingResponse {
  const guidance = buildProfileGuidance(bundle, profile);
  const cat = bundle.category;
  const aqi = bundle.primaryAqi;
  const city = bundle.location.name;
  const isHighRisk = cat === "Poor" || cat === "Very Poor" || cat === "Severe";
  const isModerate = cat === "Moderate";

  const whatThisMeansToday = isHighRisk
    ? `Conditions in ${city} are currently ${cat}${aqi !== null ? ` (AQI ${aqi})` : ""}. Sensitive individuals and active adults should shift intense exercise indoors and protect breathing air along arterial roads.`
    : isModerate
      ? `Air in ${city} is Moderate${aqi !== null ? ` (AQI ${aqi})` : ""}. General daily activities can proceed normally, but those with respiratory sensitivities should moderate prolonged outdoor exertion.`
      : `Air quality in ${city} is ${cat}${aqi !== null ? ` (AQI ${aqi})` : ""}. Atmospheric dispersion is favorable, making today a good day for outdoor exercise, walking commutes, and natural home ventilation.`;

  const recommendations = [
    guidance.outdoorSummary,
    guidance.schoolOrCommuteNote,
    guidance.indoorNote,
  ].slice(0, 3);

  return {
    whatThisMeansToday,
    recommendations,
    dataLimitationNote:
      bundle.provenance === "modelled"
        ? "Readings are based on regional CAMS atmospheric models; local microclimates may vary."
        : null,
    modelUsed: "rules-based-cpcb-who-engine",
  };
}
