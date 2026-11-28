import type {
  AiTelemetryContext,
  AirQualityBundle,
  ApiErrorType,
  AskRequest,
  AskResponse,
  GuidanceRequest,
  GuidanceResponse,
  LocationResult,
  OverviewBriefingRequest,
  OverviewBriefingResponse,
  ProviderStatusItem,
  ThermalMapResponse,
} from "../schemas/air-quality.ts";

/**
 * Typed API fetch error distinguishing browser/server network unreachability
 * from upstream air quality provider errors.
 */
export class ApiClientError extends Error {
  readonly errorType: ApiErrorType;
  readonly httpStatus: number | null;
  readonly providerStatuses: ProviderStatusItem[];

  constructor(
    message: string,
    errorType: ApiErrorType,
    httpStatus: number | null = null,
    providerStatuses: ProviderStatusItem[] = [],
  ) {
    super(message);
    this.name = "ApiClientError";
    this.errorType = errorType;
    this.httpStatus = httpStatus;
    this.providerStatuses = providerStatuses;
  }
}

/**
 * Helper to convert an AirQualityBundle into validated AiTelemetryContext.
 */
export function buildAiContextFromBundle(bundle: AirQualityBundle): AiTelemetryContext {
  const pm25 = bundle.pollutants.find((p) => p.id === "pm25")?.value ?? null;
  const pm10 = bundle.pollutants.find((p) => p.id === "pm10")?.value ?? null;
  const no2 = bundle.pollutants.find((p) => p.id === "no2")?.value ?? null;
  const o3 = bundle.pollutants.find((p) => p.id === "o3")?.value ?? null;
  const primaryProvider =
    bundle.attributions[0]?.provider ??
    (bundle.provenance === "observed"
      ? "Verified Ground Station"
      : "Open-Meteo CAMS Atmospheric Model");

  return {
    city: bundle.location.name,
    country: bundle.location.country,
    countryCode: bundle.location.countryCode,
    latitude: bundle.location.latitude,
    longitude: bundle.location.longitude,
    indexStandardLabel: bundle.indexStandardLabel,
    primaryAqi: bundle.primaryAqi,
    category: bundle.category,
    primaryPollutant: bundle.primaryPollutant,
    pm25,
    pm10,
    no2,
    o3,
    observedAtIso: bundle.observedAtIso,
    stalenessMinutes: bundle.stalenessMinutes,
    dataState: bundle.dataState,
    sourceLabel: primaryProvider,
    stagnationRisk: bundle.winterSmog.stagnationRisk,
    inversionStatus: bundle.winterSmog.inversionStatus,
    ventilationWindowLabel: bundle.winterSmog.ventilationWindow?.label ?? null,
    forecastAvailable: bundle.hourlyForecast.some((h) => h.isForecast && h.pm25 !== null),
    provenance: bundle.provenance,
  };
}

/**
 * Searches matching global or India cities through `/api/locations` with AbortController support.
 */
export async function fetchLocationSearch(
  query: string,
  signal?: AbortSignal,
): Promise<LocationResult[]> {
  const res = await fetch(`/api/locations?q=${encodeURIComponent(query)}`, { signal });
  if (!res.ok) {
    throw new Error(`Location search failed (${res.status})`);
  }
  const data = (await res.json()) as { results?: LocationResult[] };
  return data.results ?? [];
}

/**
 * Resolves browser geolocation coordinates into city/country metadata through `/api/locations/reverse`.
 */
export async function fetchReverseLocation(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<LocationResult> {
  const res = await fetch(
    `/api/locations/reverse?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`,
    { signal },
  );
  if (!res.ok) {
    throw new Error(`Reverse geocoding failed (${res.status})`);
  }
  const data = (await res.json()) as { location: LocationResult };
  return data.location;
}

/**
 * Resolves approximate city metadata via server-side network lookup when
 * browser GPS permission is blocked or unavailable inside an embedded frame.
 */
export async function fetchAutoDetectedLocation(signal?: AbortSignal): Promise<{
  detected: boolean;
  location: LocationResult | null;
  reason?: string;
}> {
  const res = await fetch("/api/locations/auto", { signal });
  if (!res.ok) {
    throw new Error(`Auto location detection failed (${res.status})`);
  }
  return (await res.json()) as {
    detected: boolean;
    location: LocationResult | null;
    reason?: string;
  };
}

/**
 * Fetches latest per-provider health diagnostics from `/api/providers/status`.
 */
export async function fetchProviderStatuses(signal?: AbortSignal): Promise<ProviderStatusItem[]> {
  const res = await fetch("/api/providers/status", { signal });
  if (!res.ok) {
    return [];
  }
  const data = (await res.json()) as { providers?: ProviderStatusItem[] };
  return data.providers ?? [];
}

/**
 * Fetches live normalized air quality telemetry and verified monitoring stations,
 * throwing ApiClientError distinguishing `network_unavailable` vs `upstream_provider_error`.
 */
export async function fetchAirQuality(
  location: LocationResult,
  signal?: AbortSignal,
): Promise<AirQualityBundle> {
  const params = new URLSearchParams({
    lat: String(location.latitude),
    lon: String(location.longitude),
    city: location.name,
    country: location.country,
    countryCode: location.countryCode,
    timezone: location.timezone || "UTC",
    mode: "live",
  });
  if (location.admin1) {
    params.set("admin1", location.admin1);
  }

  let res: Response;
  try {
    res = await fetch(`/api/aqi?${params.toString()}`, { signal });
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      throw err;
    }
    const offlineMsg =
      typeof navigator !== "undefined" && navigator.onLine === false
        ? "Your device appears offline. Check your internet connection and retry."
        : "Network unavailable while contacting the BreatheWise telemetry service.";
    throw new ApiClientError(offlineMsg, "network_unavailable", null, []);
  }

  if (!res.ok) {
    let body: {
      error?: string;
      errorType?: ApiErrorType;
      providerStatuses?: ProviderStatusItem[];
    } = {};
    try {
      body = (await res.json()) as typeof body;
    } catch {
      // Ignore non-JSON error bodies
    }

    const inferredType: ApiErrorType =
      body.errorType ?? (res.status === 503 ? "network_unavailable" : "upstream_provider_error");
    throw new ApiClientError(
      body.error ?? `Upstream provider request failed (${res.status})`,
      inferredType,
      res.status,
      body.providerStatuses ?? [],
    );
  }

  return (await res.json()) as AirQualityBundle;
}

/**
 * Fetches multi-point spatial thermal AQI grid and regional city/zone comparisons (`/api/aqi/thermal`).
 */
export async function fetchThermalMap(
  location: LocationResult,
  signal?: AbortSignal,
): Promise<ThermalMapResponse> {
  const params = new URLSearchParams({
    lat: String(location.latitude),
    lon: String(location.longitude),
    city: location.name,
    country: location.country,
    countryCode: location.countryCode,
    timezone: location.timezone || "UTC",
  });
  const res = await fetch(`/api/aqi/thermal?${params.toString()}`, { signal });
  if (!res.ok) {
    throw new Error(`Thermal map fetch failed (${res.status})`);
  }
  return (await res.json()) as ThermalMapResponse;
}

/**
 * Fetches Overview "What this means today" dynamic AI briefing.
 */
export async function fetchOverviewBriefing(
  payload: OverviewBriefingRequest,
  signal?: AbortSignal,
): Promise<OverviewBriefingResponse> {
  const res = await fetch("/api/ai/briefing", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  const json = (await res.json()) as OverviewBriefingResponse & { error?: string; errorCode?: string };
  if (!res.ok) {
    const err = new Error(json.error ?? `Briefing failed (${res.status})`);
    (err as Error & { errorCode?: string }).errorCode = json.errorCode;
    throw err;
  }
  return json;
}

/**
 * Fetches comprehensive dynamic AI Guidance across outdoor, commute, ventilation, and household advice.
 */
export async function fetchDynamicGuidance(
  payload: GuidanceRequest,
  signal?: AbortSignal,
): Promise<GuidanceResponse> {
  const res = await fetch("/api/ai/guidance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  const json = (await res.json()) as GuidanceResponse & { error?: string; errorCode?: string };
  if (!res.ok) {
    const err = new Error(json.error ?? `Guidance failed (${res.status})`);
    (err as Error & { errorCode?: string }).errorCode = json.errorCode;
    throw err;
  }
  return json;
}

/**
 * Queries the grounded conversational advisor (`/api/ai/ask`).
 */
export async function askBreatheWiseAi(payload: AskRequest): Promise<AskResponse> {
  const res = await fetch("/api/ai/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = (await res.json()) as AskResponse & { error?: string; errorCode?: string };
  if (!res.ok) {
    const err = new Error(json.error ?? `Advisor request failed (${res.status})`);
    (err as Error & { errorCode?: string }).errorCode = json.errorCode;
    throw err;
  }
  return json;
}
