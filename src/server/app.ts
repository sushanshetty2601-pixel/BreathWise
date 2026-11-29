import express, { type Express, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import {
  AskRequestSchema,
  GuidanceRequestSchema,
  LocationResultSchema,
  OverviewBriefingRequestSchema,
} from "../schemas/air-quality.ts";
import { checkRateLimit } from "../lib/security/rate-limit.ts";
import {
  detectApproximateLocation,
  fetchAirQualityBundle,
  fetchThermalMapData,
  getLastKnownProviderStatuses,
  reverseGeocode,
  searchLocations,
} from "./providers.ts";
import {
  generateDynamicGuidance,
  generateGroundedAdvice,
  generateOverviewBriefing,
} from "./ai-advisor.ts";

// ---------------------------------------------------------------------------
// Rate-limit configuration constants
// Window durations match the sliding-window buckets in rate-limit.ts.
// ---------------------------------------------------------------------------

/** Sliding-window duration for all rate-limit buckets (60 seconds). */
const RATE_WINDOW_MS = 60_000;

/** Max location-search requests per IP per window. */
const RL_LOCATION_SEARCH = 60;
/** Max reverse-geocode requests per IP per window. */
const RL_REVERSE_GEO = 40;
/** Max auto-detect requests per IP per window. */
const RL_AUTO_DETECT = 30;
/** Max map-tile requests per IP per window. */
const RL_TILES = 360;
/** Max AQI requests per IP per window. */
const RL_AQI = 45;
/** Max AI briefing requests per IP per window (shared by /briefing and /guidance). */
const RL_AI_BRIEFING = 20;
/** Max AI ask requests per IP per window. */
const RL_AI_ASK = 15;

/** Upstream tile-fetch abort timeout in milliseconds. */
const CARTO_FETCH_TIMEOUT_MS = 6_000;

const LocationSearchQuerySchema = z.object({
  q: z.string().max(120).optional().default(""),
});

const ReverseGeocodeQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});

const AqiQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  city: z.string().trim().min(1).max(120).optional().default("Selected Location"),
  admin1: z.string().trim().max(120).optional(),
  country: z.string().trim().min(1).max(120).optional().default("Global"),
  countryCode: z
    .string()
    .trim()
    .min(2)
    .max(3)
    .transform((v) => v.toUpperCase())
    .optional()
    .default("XX"),
  timezone: z.string().trim().min(1).max(80).optional().default("UTC"),
  mode: z.enum(["live", "demo"]).optional().default("live"),
});

const CartoTileParamsSchema = z.object({
  z: z.coerce.number().int().min(0).max(20),
  x: z.coerce.number().int().min(0),
  yFile: z.string().regex(/^(\d+)(@2x)?\.png$/),
});

/**
 * Resolves the trusted proxy setting from the deployment environment.
 * On Render (`RENDER=true`) or when `TRUST_PROXY` is configured (e.g. `1`),
 * Express's `trust proxy` is enabled for the verified ingress hop so `req.ip`
 * reflects the real client IP appended by the reverse proxy rather than a
 * shared proxy socket IP or an arbitrary client-spoofed header.
 */
function resolveTrustProxySetting(): number | boolean {
  const raw = process.env.TRUST_PROXY?.trim();
  if (raw) {
    if (raw === "true") return 1;
    if (raw === "false" || raw === "0") return false;
    const hops = Number.parseInt(raw, 10);
    if (Number.isFinite(hops) && hops > 0 && hops <= 5) return hops;
  }
  if (process.env.RENDER === "true") {
    return 1;
  }
  return false;
}

/**
 * Returns the verified client address for both rate-limit keying and approximate
 * geolocation (`/api/locations/auto`).
 *
 * - When `trust proxy` is disabled (default local/direct mode), `req.ip` equals
 *   `req.socket.remoteAddress`, completely ignoring client-supplied `X-Forwarded-For`.
 * - When `trust proxy` is enabled for verified ingress infrastructure (`RENDER=true`
 *   or `TRUST_PROXY=1`), Express's `req.ip` extracts the rightmost trusted hop
 *   appended by the reverse proxy rather than trusting the leftmost raw header.
 */
function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function handleAiError(res: Response, err: unknown): void {
  const msg = err instanceof Error ? err.message : "AI_ADVISOR_ERROR";
  if (msg === "GEMINI_API_KEY_MISSING") {
    res.status(503).json({
      errorCode: "AI_KEY_MISSING",
      error: "AI advisor service is currently unavailable.",
    });
    return;
  }
  console.error("[AI Advisor Error]", msg);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(msg)) {
    res.status(403).json({
      errorCode: "AI_KEY_INVALID",
      error: "Please verify your GEMINI_API_KEY in Settings > Secrets.",
    });
    return;
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
    res.status(429).json({
      errorCode: "AI_QUOTA_EXCEEDED",
      error: "Gemini API quota limit reached. Please retry shortly or check your API tier.",
    });
    return;
  }
  if (/NOT_FOUND|404/i.test(msg)) {
    res.status(502).json({
      errorCode: "AI_MODEL_NOT_FOUND",
      error: "Configured AI model is currently unavailable.",
    });
    return;
  }
  res.status(502).json({
    errorCode: "GEMINI_UPSTREAM_ERROR",
    error: "Grounded AI guidance request could not be completed. Please retry shortly.",
  });
}

/**
 * Creates the Express application with API routes, Zod validation,
 * sliding-window rate limits, and strict security headers.
 *
 * BreatheWise is a standalone application and must not be embedded in third-party
 * iframes. frame-ancestors 'none' enforces this and X-Frame-Options provides a
 * legacy fallback for browsers that do not support CSP Level 3.
 *
 * @returns Configured Express instance.
 */
export function createApp(): Express {
  const app = express();
  app.disable("x-powered-by");
  const trustProxy = resolveTrustProxySetting();
  if (trustProxy !== false) {
    app.set("trust proxy", trustProxy);
  }
  app.use(express.json({ limit: "64kb" }));

  const isProd = process.env.NODE_ENV === "production";
  const scriptSrc = isProd ? "script-src 'self'" : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";
  const allowedFrameAncestors = (process.env.ALLOWED_FRAME_ANCESTORS ?? "")
    .split(/\s+/)
    .map((origin) => origin.trim())
    .filter((origin) => origin === "'self'" || /^https:\/\/[a-z0-9.*-]+(?::\d+)?$/i.test(origin));
  const frameAncestorsDirective =
    allowedFrameAncestors.length > 0
      ? `frame-ancestors 'self' ${allowedFrameAncestors.filter((o) => o !== "'self'").join(" ")}`.trim()
      : "frame-ancestors 'none'";

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-DNS-Prefetch-Control", "off");
    res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "geolocation=(self), camera=(), microphone=()");
    // Only send X-Frame-Options: DENY when frame-ancestors is 'none' so it never
    // conflicts with explicitly allowlisted trusted iframe origins.
    if (allowedFrameAncestors.length === 0) {
      res.setHeader("X-Frame-Options", "DENY");
    }
    res.setHeader(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        scriptSrc,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com",
        "connect-src 'self' ws://localhost:* wss://localhost:* https://air-quality-api.open-meteo.com https://api.open-meteo.com https://geocoding-api.open-meteo.com https://nominatim.openstreetmap.org",
        frameAncestorsDirective,
      ].join("; "),
    );
    next();
  });

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, service: "breathewise", timestamp: new Date().toISOString() });
  });

  app.get("/api/locations", async (req: Request, res: Response) => {
    const parsed = LocationSearchQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid location query", issues: parsed.error.issues });
      return;
    }

    const ip = getClientIp(req);
    const limit = checkRateLimit(`loc:${ip}`, RL_LOCATION_SEARCH, RATE_WINDOW_MS);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({ error: "Too many location search requests. Please wait briefly." });
      return;
    }

    const results = await searchLocations(parsed.data.q);
    res.json({ results });
  });

  app.get("/api/locations/reverse", async (req: Request, res: Response) => {
    const parsed = ReverseGeocodeQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid latitude or longitude", issues: parsed.error.issues });
      return;
    }

    const ip = getClientIp(req);
    const limit = checkRateLimit(`rev:${ip}`, RL_REVERSE_GEO, RATE_WINDOW_MS);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({ error: "Rate limit exceeded for coordinate resolution." });
      return;
    }

    const location = await reverseGeocode(parsed.data.lat, parsed.data.lon);
    res.json({ location });
  });

  app.get("/api/locations/auto", async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`auto:${ip}`, RL_AUTO_DETECT, RATE_WINDOW_MS);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({ error: "Rate limit exceeded for automatic location detection." });
      return;
    }

    const result = await detectApproximateLocation(ip);
    res.json(result);
  });

  app.get("/api/providers/status", (_req: Request, res: Response) => {
    res.json({
      providers: getLastKnownProviderStatuses(),
      timestamp: new Date().toISOString(),
    });
  });

  // Server-side CARTO Basemaps Dark Matter tile proxy so CARTO_API_KEY never leaks to the browser
  app.get("/api/tiles/carto/:z/:x/:yFile", async (req: Request, res: Response) => {
    const parsed = CartoTileParamsSchema.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid map tile coordinates." });
      return;
    }

    const { z: zoom, x, yFile } = parsed.data;
    const match = /^(\d+)(@2x)?\.png$/.exec(yFile);
    if (!match || !match[1]) {
      res.status(400).json({ error: "Invalid map tile filename." });
      return;
    }

    const y = Number.parseInt(match[1], 10);
    const retina = match[2] ?? "";
    const maxTileIndex = 2 ** zoom;
    if (x >= maxTileIndex || y < 0 || y >= maxTileIndex) {
      res.status(400).json({ error: "Tile coordinates out of bounds for zoom level." });
      return;
    }

    const ip = getClientIp(req);
    const limit = checkRateLimit(`tile:${ip}`, RL_TILES, RATE_WINDOW_MS);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({ error: "Too many tile requests. Please pause briefly." });
      return;
    }

    const cartoKey = process.env.CARTO_API_KEY?.trim();
    if (!cartoKey) {
      res.status(503).json({ error: "CARTO_API_KEY is not configured." });
      return;
    }

    const subdomains = ["a", "b", "c", "d"] as const;
    const sub = subdomains[(x + y) % subdomains.length] ?? "a";
    const upstreamUrl = `https://${sub}.basemaps.cartocdn.com/rastertiles/dark_all/${zoom}/${x}/${y}${retina}.png?key=${encodeURIComponent(cartoKey)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CARTO_FETCH_TIMEOUT_MS);

    try {
      const upstream = await fetch(upstreamUrl, { signal: controller.signal });
      clearTimeout(timer);

      if (!upstream.ok) {
        res.status(502).json({ error: `CARTO basemap tile request failed (HTTP ${upstream.status}).` });
        return;
      }

      const contentType = upstream.headers.get("content-type") ?? "image/png";
      if (!/^image\/(png|jpeg|webp)/i.test(contentType)) {
        res.status(502).json({ error: "CARTO basemap returned non-raster image response." });
        return;
      }

      const bytes = Buffer.from(await upstream.arrayBuffer());
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(bytes);
    } catch {
      clearTimeout(timer);
      res.status(503).json({ error: "Network error reaching CARTO basemaps." });
    }
  });

  app.get("/api/aqi", async (req: Request, res: Response, next: NextFunction) => {
    const parsed = AqiQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        errorType: "client_error",
        error: "Invalid AQI query parameters",
        issues: parsed.error.issues,
      });
      return;
    }

    const ip = getClientIp(req);
    const limit = checkRateLimit(`aqi:${ip}`, RL_AQI, RATE_WINDOW_MS);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({
        errorType: "client_error",
        error: "AQI rate limit exceeded. Try again shortly.",
      });
      return;
    }

    try {
      const location = LocationResultSchema.parse({
        id: `loc-${parsed.data.lat.toFixed(3)}-${parsed.data.lon.toFixed(3)}`,
        name: parsed.data.city,
        admin1: parsed.data.admin1,
        country: parsed.data.country,
        countryCode: parsed.data.countryCode,
        latitude: parsed.data.lat,
        longitude: parsed.data.lon,
        timezone: parsed.data.timezone,
        source: parsed.data.mode === "demo" ? "Demonstration Mode" : "Live Telemetry",
      });

      const bundle = await fetchAirQualityBundle(location, parsed.data.mode);
      res.json(bundle);
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/aqi/thermal", async (req: Request, res: Response, next: NextFunction) => {
    const parsed = AqiQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        errorType: "client_error",
        error: "Invalid thermal map query parameters",
        issues: parsed.error.issues,
      });
      return;
    }

    const ip = getClientIp(req);
    const limit = checkRateLimit(`thermal:${ip}`, RL_AQI, RATE_WINDOW_MS);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({
        errorType: "client_error",
        error: "Thermal map rate limit exceeded. Try again shortly.",
      });
      return;
    }

    try {
      const location = LocationResultSchema.parse({
        id: `loc-${parsed.data.lat.toFixed(3)}-${parsed.data.lon.toFixed(3)}`,
        name: parsed.data.city,
        admin1: parsed.data.admin1,
        country: parsed.data.country,
        countryCode: parsed.data.countryCode,
        latitude: parsed.data.lat,
        longitude: parsed.data.lon,
        timezone: parsed.data.timezone,
        source: "Open-Meteo CAMS Spatial Grid",
      });

      const thermal = await fetchThermalMapData(location);
      res.json(thermal);
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/ai/briefing", async (req: Request, res: Response) => {
    const parsed = OverviewBriefingRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid briefing request body", issues: parsed.error.issues });
      return;
    }

    const ip = getClientIp(req);
    const limit = checkRateLimit(`ai:${ip}`, RL_AI_BRIEFING, RATE_WINDOW_MS);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({ error: "Too many AI briefing requests. Please wait a minute." });
      return;
    }

    try {
      const briefing = await generateOverviewBriefing(parsed.data);
      res.json(briefing);
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post("/api/ai/guidance", async (req: Request, res: Response) => {
    const parsed = GuidanceRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid guidance request body", issues: parsed.error.issues });
      return;
    }

    const ip = getClientIp(req);
    const limit = checkRateLimit(`ai:${ip}`, RL_AI_BRIEFING, RATE_WINDOW_MS);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({ error: "Too many guidance requests. Please wait a minute." });
      return;
    }

    try {
      const guidance = await generateDynamicGuidance(parsed.data);
      res.json(guidance);
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post("/api/ai/ask", async (req: Request, res: Response) => {
    const parsed = AskRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid AI advisor request body", issues: parsed.error.issues });
      return;
    }

    const ip = getClientIp(req);
    const limit = checkRateLimit(`ai:${ip}`, RL_AI_ASK, RATE_WINDOW_MS);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({ error: "Too many advisor requests. Please wait a minute." });
      return;
    }

    try {
      const advice = await generateGroundedAdvice(parsed.data);
      res.json(advice);
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // Centralized Express API error middleware distinguishing client payload errors, network, vs upstream provider errors
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith("/api/")) {
      next(err);
      return;
    }

    const bodyErr = err as { status?: number; statusCode?: number; type?: string };
    const clientStatus = bodyErr?.status ?? bodyErr?.statusCode;
    if (clientStatus === 413 || bodyErr?.type === "entity.too.large") {
      res.status(413).json({
        errorType: "client_error",
        error: "Request payload exceeds the 64 KB limit.",
      });
      return;
    }
    if (clientStatus === 400 || bodyErr?.type === "entity.parse.failed") {
      res.status(400).json({
        errorType: "client_error",
        error: "Malformed JSON request payload.",
      });
      return;
    }

    const message = err instanceof Error ? err.message : "Unexpected API failure";
    const name = err instanceof Error ? err.name : "";
    const isNetworkError =
      name === "AbortError" ||
      name === "TypeError" ||
      /fetch failed|econnrefused|enotfound|etimedout|eai_again|network|socket|timeout/i.test(message);

    const errorType = isNetworkError ? "network_unavailable" : "upstream_provider_error";
    const statusCode = isNetworkError ? 503 : 502;
    const providerStatuses = getLastKnownProviderStatuses();

    res.status(statusCode).json({
      errorType,
      error: isNetworkError
        ? "Network connectivity to upstream atmospheric telemetry servers failed or timed out."
        : "An upstream air quality provider returned an invalid response.",
      providerStatuses,
    });
  });

  return app;
}
