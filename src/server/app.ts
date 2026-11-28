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

function getClientIp(req: Request): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length > 0) {
    return fwd.split(",")[0]?.trim() || "unknown";
  }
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
 * sliding-window rate limits, and iframe-compatible security headers.
 *
 * @returns Configured Express instance.
 */
export function createApp(): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "64kb" }));

  const isProd = process.env.NODE_ENV === "production";
  const scriptSrc = isProd ? "script-src 'self'" : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-DNS-Prefetch-Control", "off");
    res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "geolocation=(self), camera=(), microphone=()");
    res.setHeader(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        scriptSrc,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com",
        "connect-src 'self' ws://localhost:* wss://localhost:* https://air-quality-api.open-meteo.com https://api.open-meteo.com https://geocoding-api.open-meteo.com https://nominatim.openstreetmap.org",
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
    const limit = checkRateLimit(`loc:${ip}`, 60, 60_000);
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
    const limit = checkRateLimit(`rev:${ip}`, 40, 60_000);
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
    const limit = checkRateLimit(`auto:${ip}`, 30, 60_000);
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
    const limit = checkRateLimit(`tile:${ip}`, 360, 60_000);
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
    const timer = setTimeout(() => controller.abort(), 6000);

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
    const limit = checkRateLimit(`aqi:${ip}`, 45, 60_000);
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
    const limit = checkRateLimit(`thermal:${ip}`, 45, 60_000);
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
    const limit = checkRateLimit(`ai:${ip}`, 20, 60_000);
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
    const limit = checkRateLimit(`ai:${ip}`, 20, 60_000);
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
    const limit = checkRateLimit(`ai:${ip}`, 15, 60_000);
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
