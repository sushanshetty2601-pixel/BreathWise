export type TransportModeId =
  | "car_petrol"
  | "carpool_2"
  | "carpool_3"
  | "two_wheeler"
  | "city_bus"
  | "metro_rail"
  | "walk_cycle";

export type RegionFactorSet = "india" | "uk_defra" | "us_epa";

export interface TransportFactorSpec {
  mode: TransportModeId;
  label: string;
  factorsKgCo2ePerKm: Record<RegionFactorSet, number>;
  sourceCitation: Record<RegionFactorSet, string>;
  assumptions: string;
}

/**
 * Verified operational CO2 / CO2e emission factors per passenger-km.
 * Sources:
 * - India GHG Program (WRI / CII / TERI)
 * - UK DESNZ / DEFRA Conversion Factors (2024–2025)
 * - US EPA GHG Emission Factors Hub (2024–2025, Table 10, converted from miles via 1.60934)
 *
 * Note: Does NOT fabricate PM2.5/NOx tailpipe factors or health-exposure percentages.
 */
export const TRANSPORT_FACTORS: readonly TransportFactorSpec[] = [
  {
    mode: "car_petrol",
    label: "Private Petrol Car (Solo)",
    factorsKgCo2ePerKm: {
      india: 0.142,
      uk_defra: 0.168,
      us_epa: 0.186,
    },
    sourceCitation: {
      india: "India GHG Program (Small/Mid-size Petrol Hatchback midpoint, 0.113–0.17 kg CO2/veh-km)",
      uk_defra: "UK DESNZ / DEFRA 2024–2025 (Average unknown-fuel passenger car)",
      us_epa: "US EPA GHG Emission Factors Hub Table 10 (0.299 kg CO2e/veh-mile ÷ 1.60934)",
    },
    assumptions: "1 occupant per vehicle; tank-to-wheel / operational direct emissions.",
  },
  {
    mode: "carpool_2",
    label: "Carpool (2 Occupants)",
    factorsKgCo2ePerKm: {
      india: 0.071,
      uk_defra: 0.084,
      us_epa: 0.093,
    },
    sourceCitation: {
      india: "India GHG Program petrol car factor ÷ 2 occupants",
      uk_defra: "UK DESNZ / DEFRA average car factor ÷ 2 occupants",
      us_epa: "US EPA passenger car factor ÷ 2 occupants",
    },
    assumptions: "Linear split across 2 passengers sharing an existing route.",
  },
  {
    mode: "carpool_3",
    label: "Carpool (3 Occupants)",
    factorsKgCo2ePerKm: {
      india: 0.047,
      uk_defra: 0.056,
      us_epa: 0.062,
    },
    sourceCitation: {
      india: "India GHG Program petrol car factor ÷ 3 occupants",
      uk_defra: "UK DESNZ / DEFRA average car factor ÷ 3 occupants",
      us_epa: "US EPA passenger car factor ÷ 3 occupants",
    },
    assumptions: "Linear split across 3 passengers sharing an existing route.",
  },
  {
    mode: "two_wheeler",
    label: "Two-Wheeler (Commuter <135cc)",
    factorsKgCo2ePerKm: {
      india: 0.038,
      uk_defra: 0.085,
      us_epa: 0.095,
    },
    sourceCitation: {
      india: "India GHG Program (Commuter motorcycle/scooter <135cc, 0.035–0.040 kg CO2/km)",
      uk_defra: "UK DESNZ / DEFRA (Small motorcycle)",
      us_epa: "Secondary reference (US EPA Table 10 omits separate two-wheeler class)",
    },
    assumptions: "Single rider; India commuter two-wheelers have lower fuel burn than UK/US large bikes.",
  },
  {
    mode: "city_bus",
    label: "City Bus",
    factorsKgCo2ePerKm: {
      india: 0.0152,
      uk_defra: 0.1039,
      us_epa: 0.0416,
    },
    sourceCitation: {
      india: "India GHG Program (Intra-city diesel bus ~0.01516 kg CO2/pax-km)",
      uk_defra: "UK DESNZ / DEFRA 2024–2025 (Average local bus 0.10385 kg CO2e/pax-km)",
      us_epa: "US EPA Table 10 (0.067 kg CO2e/pax-mile ÷ 1.60934)",
    },
    assumptions: "Regional average urban bus load factor; India SRTU buses carry high passenger density.",
  },
  {
    mode: "metro_rail",
    label: "Metro / Urban Rail",
    factorsKgCo2ePerKm: {
      india: 0.023,
      uk_defra: 0.0286,
      us_epa: 0.0581,
    },
    sourceCitation: {
      india: "Secondary grid-backed estimate (~0.020–0.025 kg CO2/pax-km, tagged Estimated)",
      uk_defra: "UK DESNZ / DEFRA (Light rail and tram 0.02860 kg CO2e/pax-km)",
      us_epa: "US EPA Table 10 (Transit rail 0.0935 kg CO2e/pax-mile ÷ 1.60934)",
    },
    assumptions: "Electric traction emissions depend on regional electricity grid mix.",
  },
  {
    mode: "walk_cycle",
    label: "Walking / Cycling",
    factorsKgCo2ePerKm: {
      india: 0,
      uk_defra: 0,
      us_epa: 0,
    },
    sourceCitation: {
      india: "Zero direct tailpipe operational emissions",
      uk_defra: "Zero direct tailpipe operational emissions",
      us_epa: "Zero direct tailpipe operational emissions",
    },
    assumptions:
      "Zero tailpipe CO2. During Poor/Severe AQI (>200), avoid strenuous outdoor cycling/running.",
  },
];

export interface ImpactCalculationInput {
  fromMode: TransportModeId;
  toMode: TransportModeId;
  roundTripKm: number;
  daysPerWeek: number;
  weeksPerYear: number;
  region: RegionFactorSet;
}

export interface ImpactCalculationResult {
  annualKm: number;
  fromFactor: number;
  toFactor: number;
  baselineAnnualKgCo2e: number;
  switchedAnnualKgCo2e: number;
  annualSavingsKgCo2e: number;
  formulaText: string;
  fromCitation: string;
  toCitation: string;
}

/**
 * Calculates transparent, auditable annual CO2e emission differences when switching commute modes.
 *
 * @param input - Mode pair, round-trip distance (km), days/week, weeks/year, and dataset region.
 * @returns Auditable emission ledger with exact formula and source citations.
 */
export function calculateCommuteImpact(
  input: ImpactCalculationInput,
): ImpactCalculationResult {
  const fromSpec =
    TRANSPORT_FACTORS.find((f) => f.mode === input.fromMode) ?? TRANSPORT_FACTORS[0]!;
  const toSpec =
    TRANSPORT_FACTORS.find((f) => f.mode === input.toMode) ?? TRANSPORT_FACTORS[5]!;

  const safeKm = Math.max(0, Math.min(500, input.roundTripKm));
  const safeDays = Math.max(1, Math.min(7, input.daysPerWeek));
  const safeWeeks = Math.max(1, Math.min(52, input.weeksPerYear));

  const annualKm = Math.round(safeKm * safeDays * safeWeeks * 10) / 10;
  const fromFactor = fromSpec.factorsKgCo2ePerKm[input.region];
  const toFactor = toSpec.factorsKgCo2ePerKm[input.region];

  const baselineAnnualKgCo2e = Math.round(annualKm * fromFactor * 10) / 10;
  const switchedAnnualKgCo2e = Math.round(annualKm * toFactor * 10) / 10;
  const annualSavingsKgCo2e =
    Math.round((baselineAnnualKgCo2e - switchedAnnualKgCo2e) * 10) / 10;

  const formulaText = `${annualKm.toLocaleString("en-US")} km/yr × (${fromFactor} − ${toFactor}) kg CO₂e/km = ${annualSavingsKgCo2e.toLocaleString("en-US")} kg CO₂e/yr`;

  return {
    annualKm,
    fromFactor,
    toFactor,
    baselineAnnualKgCo2e,
    switchedAnnualKgCo2e,
    annualSavingsKgCo2e,
    formulaText,
    fromCitation: fromSpec.sourceCitation[input.region],
    toCitation: toSpec.sourceCitation[input.region],
  };
}
