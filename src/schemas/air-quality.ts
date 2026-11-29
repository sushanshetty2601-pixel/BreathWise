import { z } from "zod";

export const DataProvenanceSchema = z.enum(["observed", "modelled", "estimated"]);
export type DataProvenance = z.infer<typeof DataProvenanceSchema>;

export const DataStateSchema = z.enum([
  "live",
  "demo",
  "stale",
  "no_data",
  "error",
  "loading",
]);
export type DataState = z.infer<typeof DataStateSchema>;

export const IndexStandardSchema = z.enum([
  "IN_NAQI",
  "US_EPA",
  "UK_DAQI",
  "EU_EAQI",
  "WHO_2021",
]);
export type IndexStandard = z.infer<typeof IndexStandardSchema>;

export const HouseholdProfileSchema = z.enum([
  "standard",
  "child",
  "older_adult",
  "sensitive_lungs",
]);
export type HouseholdProfile = z.infer<typeof HouseholdProfileSchema>;

export const LocationResultSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  admin1: z.string().optional(),
  country: z.string().min(1),
  countryCode: z.string().min(2).max(3),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().default("UTC"),
  source: z.string(),
});
export type LocationResult = z.infer<typeof LocationResultSchema>;

export const PollutantIdSchema = z.enum([
  "pm25",
  "pm10",
  "no2",
  "so2",
  "co",
  "o3",
  "nh3",
]);
export type PollutantId = z.infer<typeof PollutantIdSchema>;

export const PollutantMeasurementSchema = z.object({
  id: PollutantIdSchema,
  label: z.string(),
  value: z.number().nullable(),
  unit: z.string(),
  subIndex: z.number().nullable(),
  who24hGuideline: z.number().nullable(),
  whoRatio: z.number().nullable(),
  provenance: DataProvenanceSchema,
  sourceName: z.string(),
});
export type PollutantMeasurement = z.infer<typeof PollutantMeasurementSchema>;

export const AqiCategorySchema = z.enum([
  "Good",
  "Satisfactory",
  "Moderate",
  "Poor",
  "Very Poor",
  "Severe",
  "Unavailable",
]);
export type AqiCategory = z.infer<typeof AqiCategorySchema>;

export const StationObservationSchema = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  countryCode: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  distanceKm: z.number(),
  observedAtIso: z.string(),
  stalenessMinutes: z.number(),
  aqi: z.number().nullable(),
  aqiValid: z.boolean(),
  indexStandard: IndexStandardSchema,
  category: AqiCategorySchema,
  primaryPollutant: z.string().nullable(),
  pollutants: z.array(PollutantMeasurementSchema),
  provenance: DataProvenanceSchema,
  sourceName: z.string(),
  license: z.string(),
});
export type StationObservation = z.infer<typeof StationObservationSchema>;

export const HourlyForecastPointSchema = z.object({
  timeIso: z.string(),
  isForecast: z.boolean(),
  pm25: z.number().nullable(),
  pm10: z.number().nullable(),
  no2: z.number().nullable(),
  so2: z.number().nullable(),
  co: z.number().nullable(),
  o3: z.number().nullable(),
  europeanAqi: z.number().nullable(),
  usAqi: z.number().nullable(),
  indiaNaqiEstimate: z.number().nullable(),
  windSpeedMs: z.number().nullable(),
  windDirectionDeg: z.number().nullable(),
  relativeHumidity: z.number().nullable(),
  temperatureC: z.number().nullable(),
  surfacePressureHpa: z.number().nullable(),
  precipitationMm: z.number().nullable(),
  boundaryLayerHeightM: z.number().nullable(),
  temp1000hPa: z.number().nullable(),
  temp925hPa: z.number().nullable(),
  temp850hPa: z.number().nullable(),
});
export type HourlyForecastPoint = z.infer<typeof HourlyForecastPointSchema>;

export const VentilationWindowSchema = z.object({
  startIso: z.string(),
  endIso: z.string(),
  avgPm25: z.number(),
  label: z.string(),
  disclaimer: z.string(),
});
export type VentilationWindow = z.infer<typeof VentilationWindowSchema>;

export const WinterSmogAnalysisSchema = z.object({
  stagnationRisk: z.enum(["Low", "Moderate", "High", "Unavailable"]),
  inversionStatus: z.enum([
    "Likely Thermal Inversion",
    "Weak / Shallow Mixing",
    "Normal Mixing",
    "Vertical mixing data unavailable",
  ]),
  inversionReason: z.string(),
  boundaryLayerHeightM: z.number().nullable(),
  windSpeedMs: z.number().nullable(),
  windDirectionDeg: z.number().nullable(),
  relativeHumidity: z.number().nullable(),
  temperatureC: z.number().nullable(),
  surfacePressureHpa: z.number().nullable(),
  temp925hPa: z.number().nullable(),
  temp850hPa: z.number().nullable(),
  ventilationWindow: VentilationWindowSchema.nullable(),
});
export type WinterSmogAnalysis = z.infer<typeof WinterSmogAnalysisSchema>;

export const ProviderIdSchema = z.enum(["open_meteo", "openaq", "cpcb", "google_aq"]);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export const ProviderHealthStateSchema = z.enum([
  "ok",
  "upstream_error",
  "network_unavailable",
  "unconfigured",
  "no_stations",
]);
export type ProviderHealthState = z.infer<typeof ProviderHealthStateSchema>;

export const ProviderStatusItemSchema = z.object({
  id: ProviderIdSchema,
  name: z.string(),
  status: ProviderHealthStateSchema,
  httpStatus: z.number().nullable().optional(),
  detail: z.string(),
  checkedAtIso: z.string(),
});
export type ProviderStatusItem = z.infer<typeof ProviderStatusItemSchema>;

export const ApiErrorTypeSchema = z.enum([
  "network_unavailable",
  "upstream_provider_error",
  "client_error",
]);
export type ApiErrorType = z.infer<typeof ApiErrorTypeSchema>;

export const DailyForecastPointSchema = z.object({
  dateIso: z.string(),
  label: z.string(),
  pm25: z.number().nullable(),
  pm10: z.number().nullable(),
  no2: z.number().nullable(),
  o3: z.number().nullable(),
  sampleHours: z.number().int().min(0),
});
export type DailyForecastPoint = z.infer<typeof DailyForecastPointSchema>;

export const AttributionRecordSchema = z.object({
  provider: z.string(),
  license: z.string(),
  attributionText: z.string(),
  documentationUrl: z.string(),
  provenance: DataProvenanceSchema,
});
export type AttributionRecord = z.infer<typeof AttributionRecordSchema>;

export const AirQualityBundleSchema = z.object({
  location: LocationResultSchema,
  dataState: DataStateSchema,
  indexStandard: IndexStandardSchema,
  indexStandardLabel: z.string(),
  primaryAqi: z.number().nullable(),
  aqiValid: z.boolean(),
  aqiStatusNote: z.string().nullable(),
  category: AqiCategorySchema,
  primaryPollutant: z.string().nullable(),
  observedAtIso: z.string(),
  stalenessMinutes: z.number(),
  provenance: DataProvenanceSchema,
  attributions: z.array(AttributionRecordSchema),
  stations: z.array(StationObservationSchema),
  pollutants: z.array(PollutantMeasurementSchema),
  hourlyForecast: z.array(HourlyForecastPointSchema),
  dailyForecast: z.array(DailyForecastPointSchema).optional().default([]),
  winterSmog: WinterSmogAnalysisSchema,
  providerStatuses: z.array(ProviderStatusItemSchema).optional().default([]),
  cacheHit: z.boolean().default(false),
});
export type AirQualityBundle = z.infer<typeof AirQualityBundleSchema>;

export const AiTelemetryContextSchema = z.object({
  city: z.string().min(1).max(120),
  country: z.string().min(1).max(120).optional().default(""),
  countryCode: z.string().min(2).max(3),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  indexStandardLabel: z.string().min(1).max(80),
  primaryAqi: z.number().nullable(),
  category: AqiCategorySchema,
  primaryPollutant: z.string().max(40).nullable(),
  pm25: z.number().nullable(),
  pm10: z.number().nullable(),
  no2: z.number().nullable(),
  o3: z.number().nullable().optional().default(null),
  observedAtIso: z.string().max(64).optional(),
  stalenessMinutes: z.number().min(0).optional(),
  dataState: DataStateSchema.optional().default("live"),
  sourceLabel: z.string().max(120).optional(),
  stagnationRisk: z.string().max(80),
  inversionStatus: z.string().max(80),
  ventilationWindowLabel: z.string().max(120).nullable(),
  forecastAvailable: z.boolean().optional().default(false),
  provenance: DataProvenanceSchema,
});
export type AiTelemetryContext = z.infer<typeof AiTelemetryContextSchema>;

export const GroundingModeSchema = z.enum(["telemetry", "search", "maps"]);
export type GroundingMode = z.infer<typeof GroundingModeSchema>;

export const GroundingSourceSchema = z.object({
  kind: z.enum(["web", "maps"]),
  title: z.string(),
  uri: z.string(),
  snippet: z.string().optional(),
});
export type GroundingSource = z.infer<typeof GroundingSourceSchema>;

export const AskRequestSchema = z.object({
  question: z.string().trim().min(2).max(600),
  householdProfile: HouseholdProfileSchema.default("standard"),
  groundingMode: GroundingModeSchema.optional().default("telemetry"),
  context: AiTelemetryContextSchema,
});
export type AskRequest = z.infer<typeof AskRequestSchema>;

export const AskResponseSchema = z.object({
  summary: z.string(),
  actions: z.array(z.string()).min(1).max(5),
  evidence: z.array(z.string()).min(1).max(5),
  nextCheck: z.string(),
  disclaimer: z.string(),
  modelUsed: z.string(),
  groundingMode: GroundingModeSchema.optional().default("telemetry"),
  groundingSources: z.array(GroundingSourceSchema).optional().default([]),
});
export type AskResponse = z.infer<typeof AskResponseSchema>;

export const OverviewBriefingRequestSchema = z.object({
  householdProfile: HouseholdProfileSchema.default("standard"),
  context: AiTelemetryContextSchema,
});
export type OverviewBriefingRequest = z.infer<typeof OverviewBriefingRequestSchema>;

export const OverviewBriefingResponseSchema = z.object({
  whatThisMeansToday: z.string(),
  recommendations: z.array(z.string()).min(1).max(3),
  dataLimitationNote: z.string().nullable(),
  modelUsed: z.string(),
});
export type OverviewBriefingResponse = z.infer<typeof OverviewBriefingResponseSchema>;

export const GuidanceRequestSchema = z.object({
  householdProfile: HouseholdProfileSchema.default("standard"),
  requestedActivities: z.string().trim().max(300).optional().default(""),
  context: AiTelemetryContextSchema,
});
export type GuidanceRequest = z.infer<typeof GuidanceRequestSchema>;

export const GuidanceResponseSchema = z.object({
  conciseBriefing: z.string(),
  outdoorGuidance: z.string(),
  commuteGuidance: z.string(),
  ventilationGuidance: z.string(),
  householdRecommendations: z.array(z.string()).min(1).max(4),
  precautions: z.array(z.string()).min(1).max(4),
  reasoningExplanation: z.string(),
  dataDisclosure: z.string(),
  modelUsed: z.string(),
});
export type GuidanceResponse = z.infer<typeof GuidanceResponseSchema>;

export const ThermalGridPointSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  aqi: z.number().nullable(),
  pm25: z.number().nullable(),
  pm10: z.number().nullable(),
  no2: z.number().nullable(),
  o3: z.number().nullable(),
  category: AqiCategorySchema,
});
export type ThermalGridPoint = z.infer<typeof ThermalGridPointSchema>;

export const ThermalComparisonPlaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  country: z.string(),
  countryCode: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  aqi: z.number().nullable(),
  pm25: z.number().nullable(),
  pm10: z.number().nullable(),
  no2: z.number().nullable(),
  o3: z.number().nullable(),
  category: AqiCategorySchema,
  distanceKm: z.number(),
  scope: z.enum(["local_zone", "regional_city"]),
});
export type ThermalComparisonPlace = z.infer<typeof ThermalComparisonPlaceSchema>;

export const ThermalMapResponseSchema = z.object({
  center: z.object({
    latitude: z.number(),
    longitude: z.number(),
    city: z.string(),
    countryCode: z.string(),
  }),
  indexStandard: IndexStandardSchema,
  indexStandardLabel: z.string(),
  gridPoints: z.array(ThermalGridPointSchema),
  comparisons: z.array(ThermalComparisonPlaceSchema),
  generatedAtIso: z.string(),
  cacheHit: z.boolean().default(false),
});
export type ThermalMapResponse = z.infer<typeof ThermalMapResponseSchema>;


