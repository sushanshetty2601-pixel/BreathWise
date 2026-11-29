import type { Server } from "http";
import type { AddressInfo } from "net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app.ts";
import { clearAqiCache } from "../server/providers.ts";
import { resetRateLimits } from "../lib/security/rate-limit.ts";

describe("Express API Security, Caching & Mocked Providers", () => {
  let server: Server;
  let baseUrl: string;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    clearAqiCache();
    resetRateLimits();
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it("returns 400 on malformed coordinates and invalid AI request bodies", async () => {
    const badAqi = await originalFetch(`${baseUrl}/api/aqi?lat=999&lon=77`);
    expect(badAqi.status).toBe(400);

    const badAsk = await originalFetch(`${baseUrl}/api/ai/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "a" }),
    });
    expect(badAsk.status).toBe(400);

    const badBriefing = await originalFetch(`${baseUrl}/api/ai/briefing`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ householdProfile: "child" }),
    });
    expect(badBriefing.status).toBe(400);

    const badGuidance = await originalFetch(`${baseUrl}/api/ai/guidance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestedActivities: "x".repeat(450) }),
    });
    expect(badGuidance.status).toBe(400);
  });

  it("enforces HTTP security headers, removes X-Powered-By, and rejects >64kb JSON bodies", async () => {
    const health = await originalFetch(`${baseUrl}/api/health`);
    expect(health.status).toBe(200);
    expect(health.headers.get("x-powered-by")).toBeNull();
    expect(health.headers.get("x-content-type-options")).toBe("nosniff");
    expect(health.headers.get("x-dns-prefetch-control")).toBe("off");
    expect(health.headers.get("x-permitted-cross-domain-policies")).toBe("none");
    expect(health.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    // CSP must include frame-ancestors 'none' to prevent clickjacking (P2 security fix)
    expect(health.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    // X-Frame-Options legacy fallback for browsers without CSP Level 3
    expect(health.headers.get("x-frame-options")).toBe("DENY");
    expect(health.headers.get("content-security-policy")).toContain("default-src 'self'");

    const oversized = await originalFetch(`${baseUrl}/api/ai/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "a".repeat(80_000) }),
    });
    expect(oversized.status).toBe(413);
  });

  it("returns 429 when rate limit on AI endpoints is exceeded", async () => {
    const validPayload = {
      question: "Should my child walk to school today?",
      householdProfile: "child",
      context: {
        city: "Bengaluru",
        countryCode: "IN",
        indexStandardLabel: "India NAQI",
        primaryAqi: 95,
        category: "Satisfactory",
        primaryPollutant: "PM2.5",
        pm25: 44,
        pm10: 82,
        no2: 28,
        stagnationRisk: "Low",
        inversionStatus: "Normal Mixing",
        ventilationWindowLabel: null,
        provenance: "modelled",
      },
    };

    delete process.env.GEMINI_API_KEY;

    let hit429 = false;
    for (let i = 0; i < 18; i += 1) {
      const res = await originalFetch(`${baseUrl}/api/ai/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validPayload),
      });
      if (res.status === 429) {
        hit429 = true;
        break;
      }
      expect(res.status).toBe(503);
    }
    expect(hit429).toBe(true);
  });

  it("caches Open-Meteo responses for 15 minutes and never fabricates station pins", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("air-quality-api.open-meteo.com")) {
        return new Response(
          JSON.stringify({
            timezone: "Asia/Kolkata",
            hourly: {
              time: ["2026-11-26T10:00", "2026-11-26T11:00", "2026-11-26T12:00"],
              pm2_5: [42, 38, 34],
              pm10: [80, 74, 68],
              carbon_monoxide: [900, 850, 800],
              nitrogen_dioxide: [30, 28, 25],
              sulphur_dioxide: [10, 9, 9],
              ozone: [44, 48, 52],
              european_aqi: [38, 34, 30],
              us_aqi: [112, 104, 96],
            },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          timezone: "Asia/Kolkata",
          hourly: {
            time: ["2026-11-26T10:00", "2026-11-26T11:00", "2026-11-26T12:00"],
            temperature_2m: [21, 22, 23],
            relative_humidity_2m: [60, 56, 52],
            surface_pressure: [1012, 1012, 1011],
            precipitation: [0, 0, 0],
            wind_speed_10m: [3.2, 3.6, 4.0],
            wind_direction_10m: [240, 245, 250],
            boundary_layer_height: [450, 620, 790],
            temperature_1000hPa: [21, 22, 23],
            temperature_925hPa: [17, 18, 19],
            temperature_850hPa: [14, 15, 16],
          },
        }),
        { status: 200 },
      );
    });

    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const first = await originalFetch(
      `${baseUrl}/api/aqi?lat=12.9716&lon=77.5946&city=Bengaluru&countryCode=IN&mode=live`,
    );
    expect(first.status).toBe(200);
    const firstJson = (await first.json()) as {
      cacheHit: boolean;
      stations: unknown[];
      pollutants: unknown[];
      dailyForecast: Array<{ dateIso: string; pm25: number | null }>;
      location: { timezone: string };
    };
    expect(firstJson.cacheHit).toBe(false);
    expect(firstJson.stations).toHaveLength(0);
    expect(firstJson.pollutants.length).toBeGreaterThan(0);
    expect(firstJson.dailyForecast.length).toBeGreaterThan(0);
    expect(firstJson.dailyForecast[0]?.dateIso).toBe("2026-11-26");
    expect(firstJson.location.timezone).toBe("Asia/Kolkata");
    expect(mockFetch).toHaveBeenCalledTimes(2);
    const aqFetchCall = mockFetch.mock.calls.find(([u]) => String(u).includes("air-quality-api.open-meteo.com"));
    expect(String(aqFetchCall?.[0])).toContain("forecast_days=7");

    const second = await originalFetch(
      `${baseUrl}/api/aqi?lat=12.9716&lon=77.5946&city=Bengaluru&countryCode=IN&mode=live`,
    );
    expect(second.status).toBe(200);
    const secondJson = (await second.json()) as { cacheHit: boolean };
    expect(secondJson.cacheHit).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("returns honest no_data state (never fake demo readings) when no provider has readings", async () => {
    delete process.env.GOOGLE_MAPS_AIR_QUALITY_API_KEY;
    delete process.env.DATA_GOV_IN_API_KEY;
    delete process.env.OPENAQ_API_KEY;

    const mockFetch = vi.fn(async (_input: RequestInfo | URL) => new Response("Upstream unavailable", { status: 503 }));
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const res = await originalFetch(
      `${baseUrl}/api/aqi?lat=12.9716&lon=77.5946&city=Bengaluru&countryCode=IN&mode=live`,
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      dataState: string;
      primaryAqi: number | null;
      aqiValid: boolean;
      category: string;
      stations: unknown[];
      aqiStatusNote: string | null;
    };

    expect(json.dataState).toBe("no_data");
    expect(json.primaryAqi).toBeNull();
    expect(json.aqiValid).toBe(false);
    expect(json.category).toBe("Unavailable");
    expect(json.stations).toHaveLength(0);
    expect(json.aqiStatusNote).toContain("Open-Meteo");
    expect(json.aqiStatusNote).toContain("503");
    expect(mockFetch.mock.calls.every(([u]) => !String(u).includes("airquality.googleapis.com"))).toBe(true);
  });

  it("uses optional Google Air Quality provider when its key is configured and no ground station overrides", async () => {
    process.env.GOOGLE_MAPS_AIR_QUALITY_API_KEY = "test-google-aq-key";
    delete process.env.DATA_GOV_IN_API_KEY;
    delete process.env.OPENAQ_API_KEY;

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("airquality.googleapis.com")) {
        return new Response(
          JSON.stringify({
            dateTime: new Date().toISOString(),
            indexes: [{ code: "ind_cpcb", aqi: 128, dominantPollutant: "pm25" }],
            pollutants: [
              { code: "pm25", concentration: { value: 68, units: "MICROGRAMS_PER_CUBIC_METER" } },
              { code: "pm10", concentration: { value: 112, units: "MICROGRAMS_PER_CUBIC_METER" } },
              { code: "no2", concentration: { value: 20, units: "PARTS_PER_BILLION" } },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response("Unavailable", { status: 503 });
    });

    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const res = await originalFetch(
      `${baseUrl}/api/aqi?lat=12.9716&lon=77.5946&city=Bengaluru&countryCode=IN&mode=live`,
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      dataState: string;
      primaryAqi: number | null;
      stations: Array<{ id: string; sourceName: string }>;
      attributions: Array<{ provider: string }>;
    };

    delete process.env.GOOGLE_MAPS_AIR_QUALITY_API_KEY;

    expect(json.dataState).toBe("live");
    expect(json.primaryAqi).not.toBeNull();
    expect(json.stations.some((s) => s.id === "google-aq-current")).toBe(true);
    expect(json.attributions.some((a) => a.provider.includes("Google Maps Air Quality"))).toBe(true);
  });

  it("auto-detects approximate city from verified proxy IP (TRUST_PROXY=1) and ignores forged X-Forwarded-For", async () => {
    const localRes = await originalFetch(`${baseUrl}/api/locations/auto`, {
      headers: { "X-Forwarded-For": "103.21.244.10" },
    });
    expect(localRes.status).toBe(200);
    const localJson = (await localRes.json()) as { detected: boolean; reason?: string };
    expect(localJson.detected).toBe(false);
    expect(localJson.reason).toBe("local_or_private_network");

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("get.geojs.io")) {
        expect(url).toContain("103.21.244.10");
        expect(url).not.toContain("198.51.100.99");
        return new Response(
          JSON.stringify({
            city: "Mumbai",
            region: "Maharashtra",
            country: "India",
            country_code: "IN",
            latitude: "19.0760",
            longitude: "72.8777",
            timezone: "Asia/Kolkata",
          }),
          { status: 200 },
        );
      }
      return new Response("Not found", { status: 404 });
    });

    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const prevTrust = process.env.TRUST_PROXY;
    process.env.TRUST_PROXY = "1";
    const proxyApp = createApp();
    let proxyServer!: Server;
    await new Promise<void>((resolve) => {
      proxyServer = proxyApp.listen(0, () => resolve());
    });
    const proxyAddr = proxyServer.address() as AddressInfo;
    const proxyUrl = `http://127.0.0.1:${proxyAddr.port}`;

    try {
      const pubRes = await originalFetch(`${proxyUrl}/api/locations/auto`, {
        headers: { "X-Forwarded-For": "198.51.100.99, 103.21.244.10" },
      });
      expect(pubRes.status).toBe(200);
      const pubJson = (await pubRes.json()) as {
        detected: boolean;
        location: { name: string; countryCode: string; timezone: string } | null;
      };
      expect(pubJson.detected).toBe(true);
      expect(pubJson.location?.name).toBe("Mumbai");
      expect(pubJson.location?.countryCode).toBe("IN");
      expect(pubJson.location?.timezone).toBe("Asia/Kolkata");
    } finally {
      if (prevTrust === undefined) delete process.env.TRUST_PROXY;
      else process.env.TRUST_PROXY = prevTrust;
      await new Promise<void>((resolve) => {
        proxyServer.close(() => resolve());
      });
    }
  });

  it("distinguishes upstream_error vs network_unavailable per provider (Open-Meteo vs OpenAQ) and serves /api/providers/status", async () => {
    delete process.env.GOOGLE_MAPS_AIR_QUALITY_API_KEY;
    delete process.env.DATA_GOV_IN_API_KEY;
    process.env.OPENAQ_API_KEY = "test-openaq-key";

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("air-quality-api.open-meteo.com") || url.includes("api.open-meteo.com")) {
        return new Response("Bad Gateway", { status: 502 });
      }
      if (url.includes("api.openaq.org")) {
        throw new TypeError("fetch failed: ECONNREFUSED");
      }
      return new Response("Not found", { status: 404 });
    });

    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const aqiRes = await originalFetch(
      `${baseUrl}/api/aqi?lat=12.9716&lon=77.5946&city=Bengaluru&countryCode=IN&mode=live`,
    );
    expect(aqiRes.status).toBe(200);
    const aqiJson = (await aqiRes.json()) as {
      dataState: string;
      providerStatuses: Array<{
        id: string;
        status: string;
        httpStatus?: number | null;
        detail: string;
      }>;
    };

    delete process.env.OPENAQ_API_KEY;

    expect(aqiJson.dataState).toBe("no_data");
    const openMeteo = aqiJson.providerStatuses.find((p) => p.id === "open_meteo");
    const openAq = aqiJson.providerStatuses.find((p) => p.id === "openaq");
    expect(openMeteo?.status).toBe("upstream_error");
    expect(openMeteo?.httpStatus).toBe(502);
    expect(openAq?.status).toBe("network_unavailable");
    expect(openAq?.detail).toContain("Network unavailable or timed out while reaching OpenAQ v3");

    const statusRes = await originalFetch(`${baseUrl}/api/providers/status`);
    expect(statusRes.status).toBe(200);
    const statusJson = (await statusRes.json()) as {
      providers: Array<{ id: string; status: string }>;
      timestamp: string;
    };
    expect(statusJson.providers.find((p) => p.id === "open_meteo")?.status).toBe("upstream_error");
    expect(statusJson.providers.find((p) => p.id === "openaq")?.status).toBe("network_unavailable");
  });

  it("validates tile coordinates and proxies CARTO Dark Matter tiles server-side without exposing CARTO_API_KEY", async () => {
    delete process.env.CARTO_API_KEY;

    const badZoom = await originalFetch(`${baseUrl}/api/tiles/carto/3/99/0.png`);
    expect(badZoom.status).toBe(400);

    const badName = await originalFetch(`${baseUrl}/api/tiles/carto/3/0/invalid.svg`);
    expect(badName.status).toBe(400);

    const unconfigured = await originalFetch(`${baseUrl}/api/tiles/carto/3/4/2.png`);
    expect(unconfigured.status).toBe(503);

    process.env.CARTO_API_KEY = "test-carto-secret-key";
    let capturedUpstreamUrl = "";
    const pngStub = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      capturedUpstreamUrl = String(input);
      return new Response(pngStub, {
        status: 200,
        headers: { "Content-Type": "image/png" },
      });
    }) as unknown as typeof fetch;

    const okRes = await originalFetch(`${baseUrl}/api/tiles/carto/11/1465/942@2x.png`);
    delete process.env.CARTO_API_KEY;

    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("content-type")).toContain("image/png");
    expect(capturedUpstreamUrl).toContain("basemaps.cartocdn.com/rastertiles/dark_all/11/1465/942@2x.png");
    expect(capturedUpstreamUrl).toContain("key=test-carto-secret-key");
  });

  it("fetches thermal AQI grid + sorted regional comparisons via /api/aqi/thermal and caches for 15 minutes", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("air-quality-api.open-meteo.com")) {
        const latList = (new URL(url).searchParams.get("latitude") ?? "").split(",");
        const payload = latList.map((_, idx) => ({
          current: {
            pm2_5: 12 + (idx % 10) * 6,
            pm10: 22 + (idx % 10) * 9,
            nitrogen_dioxide: 15 + (idx % 6) * 5,
            ozone: 30 + (idx % 4) * 5,
            european_aqi: 25 + idx,
            us_aqi: 42 + idx * 2,
          },
        }));
        return new Response(JSON.stringify(payload), { status: 200 });
      }
      return new Response("Not found", { status: 404 });
    });

    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const first = await originalFetch(
      `${baseUrl}/api/aqi/thermal?lat=12.9716&lon=77.5946&city=Bengaluru&countryCode=IN`,
    );
    expect(first.status).toBe(200);
    const json1 = (await first.json()) as {
      gridPoints: Array<{ aqi: number | null }>;
      comparisons: Array<{ name: string; aqi: number | null }>;
      cacheHit: boolean;
    };

    expect(json1.cacheHit).toBe(false);
    expect(json1.gridPoints).toHaveLength(49);
    expect(json1.comparisons.length).toBeGreaterThan(5);
    // Comparisons are sorted ascending from cleanest (lowest AQI) to highest pollution
    for (let i = 1; i < json1.comparisons.length; i += 1) {
      expect(json1.comparisons[i]!.aqi ?? 0).toBeGreaterThanOrEqual(
        json1.comparisons[i - 1]!.aqi ?? 0,
      );
    }

    const second = await originalFetch(
      `${baseUrl}/api/aqi/thermal?lat=12.9716&lon=77.5946&city=Bengaluru&countryCode=IN`,
    );
    const json2 = (await second.json()) as { cacheHit: boolean };
    expect(json2.cacheHit).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("enriches OpenAQ v3 locations with /locations/:id/latest readings when summary sensors omit values", async () => {
    process.env.OPENAQ_API_KEY = "test-openaq-key";
    delete process.env.DATA_GOV_IN_API_KEY;
    delete process.env.GOOGLE_MAPS_AIR_QUALITY_API_KEY;

    const nowUtc = new Date().toISOString();
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/v3/locations?coordinates=")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: 5510,
                name: "Hebbal, Bengaluru - KSPCB",
                locality: "Bengaluru",
                coordinates: { latitude: 13.035, longitude: 77.597 },
                datetimeLast: { utc: nowUtc },
                sensors: [
                  { id: 901, parameter: { name: "pm25", units: "µg/m³" } },
                  { id: 902, parameter: { name: "pm10", units: "µg/m³" } },
                  { id: 903, parameter: { name: "no2", units: "µg/m³" } },
                ],
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/v3/locations/5510/latest")) {
        return new Response(
          JSON.stringify({
            results: [
              { sensorsId: 901, value: 42.5, datetime: { utc: nowUtc } },
              { sensorsId: 902, value: 78.0, datetime: { utc: nowUtc } },
              { sensorsId: 903, value: 28.0, datetime: { utc: nowUtc } },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response("Unavailable", { status: 503 });
    }) as unknown as typeof fetch;

    const res = await originalFetch(
      `${baseUrl}/api/aqi?lat=13.0378&lon=77.5916&city=Bengaluru&countryCode=IN&mode=live`,
    );
    delete process.env.OPENAQ_API_KEY;

    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      dataState: string;
      primaryAqi: number | null;
      stations: Array<{ id: string; name: string; pollutants: Array<{ id: string; value: number }> }>;
    };
    expect(json.dataState).toBe("live");
    expect(json.stations).toHaveLength(1);
    expect(json.stations[0]?.name).toBe("Hebbal, Bengaluru - KSPCB");
    expect(json.stations[0]?.pollutants.find((p) => p.id === "pm25")?.value).toBe(42.5);
    expect(json.primaryAqi).not.toBeNull();
  });
});
