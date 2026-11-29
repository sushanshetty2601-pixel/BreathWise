import type { AirQualityBundle } from "../schemas/air-quality.ts";

export type AudienceKey = "school" | "residential" | "workplace";

export interface CommunityAdvisoryData {
  city: string;
  hasReadings: boolean;
  aqiText: string;
  pm25: number | null;
  sourceLabel: string;
  observedTime: string;
  actionText: string;
  limitationNote: string;
  draftText: string;
}

export function generateCommunityAdvisory(
  bundle: AirQualityBundle | null,
  audience: AudienceKey,
): CommunityAdvisoryData {
  const city = bundle?.location.name ?? "Selected Location";
  const hasReadings =
    bundle !== null && bundle.dataState !== "no_data" && bundle.dataState !== "error";
  const pm25 = bundle?.pollutants.find((p) => p.id === "pm25")?.value ?? null;
  const sourceLabel =
    bundle?.attributions[0]?.provider ??
    (bundle?.provenance === "observed" ? "Verified Ground Network" : "Atmospheric Model");
  const observedTime = bundle?.observedAtIso
    ? new Date(bundle.observedAtIso).toLocaleString()
    : "Unavailable";

  const aqiText = hasReadings
    ? bundle.primaryAqi !== null
      ? `${bundle.primaryAqi} (${bundle.category})`
      : `${bundle.category} (Partial pollutant readings only)`
    : "No live readings currently available";

  const highSmog =
    hasReadings &&
    (bundle.category === "Poor" ||
      bundle.category === "Very Poor" ||
      bundle.category === "Severe");

  const ventWindow = bundle?.winterSmog.ventilationWindow?.label ?? null;

  let actionText = "";
  if (audience === "school") {
    if (!hasReadings) {
      actionText =
        "Live local AQI is unavailable right now; verify nearby station feeds before scheduling heavy outdoor athletics.";
    } else if (highSmog) {
      actionText =
        "Shift intense physical education and prolonged outdoor assemblies indoors; enforce zero bus-idling in drop-off lanes.";
    } else if (bundle.category === "Moderate") {
      actionText =
        "Allow normal outdoor play while offering indoor breaks for students with asthma or respiratory sensitivity.";
    } else {
      actionText = "Current atmospheric conditions support regular outdoor recess and sports.";
    }
  } else if (audience === "residential") {
    if (!hasReadings) {
      actionText =
        "No live local air index returned; avoid open-air leaf or waste burning as a precaution.";
    } else if (highSmog) {
      actionText = `Avoid outdoor leaf/garbage burning and dry sweeping; keep windows sealed until air improves${ventWindow ? ` (lower particulate forecast window: ${ventWindow})` : ""}.`;
    } else {
      actionText = `Good conditions for courtyard errands and routine airing${ventWindow ? `; lowest particulate window noted around ${ventWindow}` : ""}.`;
    }
  } else {
    if (!hasReadings) {
      actionText =
        "Readings temporarily unavailable; encourage carpooling or public transit where practical.";
    } else if (highSmog) {
      actionText =
        "Encourage Metro/rail transit or carpooling, approve flexible shifts where feasible, and advise fitted N95 masks for roadside staff.";
    } else {
      actionText =
        "Encourage transit, cycling, or carpool options to keep local corridor emissions low.";
    }
  }

  let limitationNote = "";
  if (!hasReadings) {
    limitationNote =
      "Limitation: Live provider feeds returned no current measurements for this coordinate.";
  } else if (bundle.provenance === "modelled") {
    limitationNote =
      "Limitation: City-level reading comes from regional atmospheric modelling rather than a street-level ground monitor.";
  } else if (bundle.dataState === "stale") {
    limitationNote = "Limitation: Latest ground observation is delayed (>90 min old).";
  } else {
    limitationNote = "Note: Ground sensor conditions can vary near major traffic corridors.";
  }

  const prefix =
    audience === "school"
      ? `[BreatheWise School & Parent Advisory — ${city}]\nObserved Status: ${aqiText}${pm25 !== null ? ` · PM2.5 ${pm25} µg/m³` : ""}\nSource: ${sourceLabel} (${observedTime})\nGuidance: ${actionText}\n${limitationNote}`
      : audience === "residential"
        ? `[BreatheWise Neighborhood Notice — ${city}]\nObserved Status: ${aqiText}${pm25 !== null ? ` · PM2.5 ${pm25} µg/m³` : ""}\nSource: ${sourceLabel} (${observedTime})\nCommunity Action: ${actionText}\n${limitationNote}`
        : `[BreatheWise Workplace & Commute Advisory — ${city}]\nObserved Status: ${aqiText}${pm25 !== null ? ` · PM2.5 ${pm25} µg/m³` : ""}\nSource: ${sourceLabel} (${observedTime})\nWorkplace Action: ${actionText}\n${limitationNote}`;

  return {
    city,
    hasReadings,
    aqiText,
    pm25,
    sourceLabel,
    observedTime,
    actionText,
    limitationNote,
    draftText: prefix,
  };
}
