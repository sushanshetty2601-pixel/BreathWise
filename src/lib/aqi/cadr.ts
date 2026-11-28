export interface RoomCadrInput {
  lengthFt: number;
  widthFt: number;
  ceilingFt: number;
  targetAch: number;
}

export interface RoomCadrResult {
  areaSqFt: number;
  volumeCuFt: number;
  recommendedSmokeCadrCfm: number;
  epaTwoThirdsRuleCfm: number;
  recommendedM3PerHour: number;
  corsiRosenthalBoxEstimate: string;
}

/**
 * Calculates required Clean Air Delivery Rate (CADR) for indoor particulate reduction
 * using US EPA / AHAM sizing formulas (2/3 area rule & Air Changes per Hour formula).
 *
 * Formula:
 * - Required CFM = (Volume_ft3 * Target_ACH) / 60
 * - EPA 2/3 Smoke Rule CFM = Area_ft2 * (2 / 3)
 *
 * @param input - Room dimensions in feet and target air changes per hour (typically 4.8–6 ACH during smog).
 * @returns Computed area, volume, CADR (CFM & m³/h), and DIY Corsi-Rosenthal guidance.
 */
export function calculateRoomCadr(input: RoomCadrInput): RoomCadrResult {
  const length = Math.max(4, Math.min(100, input.lengthFt));
  const width = Math.max(4, Math.min(100, input.widthFt));
  const ceiling = Math.max(6, Math.min(25, input.ceilingFt));
  const ach = Math.max(2, Math.min(10, input.targetAch));

  const areaSqFt = Math.round(length * width);
  const volumeCuFt = Math.round(areaSqFt * ceiling);
  const recommendedSmokeCadrCfm = Math.round((volumeCuFt * ach) / 60);
  const epaTwoThirdsRuleCfm = Math.round((areaSqFt * 2) / 3);
  const recommendedM3PerHour = Math.round(recommendedSmokeCadrCfm * 1.699);

  const crBoxesNeeded = Math.max(1, Math.ceil(recommendedSmokeCadrCfm / 400));
  const corsiRosenthalBoxEstimate = `${crBoxesNeeded} × 4-filter MERV-13 DIY Corsi-Rosenthal Box (use post-2012 UL/ETL fused box fan; typical ~350–500 CFM CADR on medium speed)`;

  return {
    areaSqFt,
    volumeCuFt,
    recommendedSmokeCadrCfm,
    epaTwoThirdsRuleCfm,
    recommendedM3PerHour,
    corsiRosenthalBoxEstimate,
  };
}
