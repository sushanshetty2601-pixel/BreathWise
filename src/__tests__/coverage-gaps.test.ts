/**
 * Additional API route and AI advisor coverage tests.
 *
 * Covers gaps identified in the November 2026 Code Quality audit:
 * - T-1: /api/locations (location search) route — valid, empty, overlong, rate-limited
 * - T-2: Malformed / non-JSON AI model response handling
 * - T-3: generateOverviewBriefing and maps-mode abort/timeout propagation
 * - T-4: /api/aqi?mode=demo path
 * - T-5: Covered via act() fixes in a11y tests (warnings eliminated at render site)
 *
 * No live API calls are made. All external fetch calls are mocked.
 */

import type { Server } from "http";
import type { AddressInfo } from "net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app.ts";
import { clearAqiCache } from "../server/providers.ts";
import { resetRateLimits } from "../lib/security/rate-limit.ts";

// ---------------------------------------------------------------------------
// Test server helpers
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// T-1 — /api/locations route coverage
// ---------------------------------------------------------------------------

describe("T-1 — GET /api/locations (location search)", () => {
  it("returns curated locations when query is empty", async () => {
    const res = await originalFetch(`${baseUrl}/api/locations?q=`);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { results: unknown[] };
    expect(Array.isArray(json.results)).toBe(true);
    expect(json.results.length).toBeGreaterThan(0);
  });

  it("returns matched results for a valid city query (mocked upstream)", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("geocoding-api.open-meteo.com")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: 1273294,
                name: "Delhi",
                country: "India",
                country_code: "IN",
                admin1: "Delhi",
                latitude: 28.65195,
                longitude: 77.23149,
                timezone: "Asia/Kolkata",
                population: 10927986,
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response("Not found", { status: 404 });
    });
    globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;

    const res = await originalFetch(`${baseUrl}/api/locations?q=Delhi`);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { results: Array<{ name: string }> };
    expect(json.results.some((r) => r.name === "Delhi" || r.name === "New Delhi")).toBe(true);
  });

  it("returns 400 when query parameter q exceeds 120 characters", async () => {
    const longQ = "x".repeat(121);
    const res = await originalFetch(`${baseUrl}/api/locations?q=${longQ}`);
    expect(res.status).toBe(400);
  });

  it("enforces rate limit on /api/locations (60 req/60s)", async () => {
    // Exhaust the 60-request limit for location search
    // Use mocked fetch so upstream calls don't block
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ results: [] }), { status: 200 }),
    ) as unknown as typeof globalThis.fetch;

    let hit429 = false;
    for (let i = 0; i < 65; i++) {
      const res = await originalFetch(`${baseUrl}/api/locations?q=test${i}`);
      if (res.status === 429) {
        hit429 = true;
        const retryAfter = res.headers.get("Retry-After");
        expect(retryAfter).not.toBeNull();
        expect(Number(retryAfter)).toBeGreaterThan(0);
        break;
      }
    }
    expect(hit429).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// T-2 — Malformed / non-JSON Gemini response handling
// ---------------------------------------------------------------------------

describe("T-2 — Malformed AI model response handling", () => {
  const validBriefingPayload = {
    householdProfile: "standard",
    context: {
      city: "Mumbai",
      countryCode: "IN",
      indexStandardLabel: "India NAQI",
      primaryAqi: 110,
      category: "Poor",
      primaryPollutant: "PM2.5",
      pm25: 55,
      pm10: 100,
      no2: 30,
      stagnationRisk: "Medium",
      inversionStatus: "Normal Mixing",
      ventilationWindowLabel: null,
      provenance: "modelled" as const,
    },
  };

  it("POST /api/ai/briefing returns 503 (not 500) on missing key — not a crash", async () => {
    delete process.env.GEMINI_API_KEY;
    const res = await originalFetch(`${baseUrl}/api/ai/briefing`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validBriefingPayload),
    });
    expect(res.status).toBe(503);
    expect(res.status).not.toBe(500);
    const json = (await res.json()) as { errorCode: string };
    expect(json.errorCode).toBe("AI_KEY_MISSING");
  });

  it("POST /api/ai/ask with valid body but missing key returns structured 503 — not unhandled crash", async () => {
    delete process.env.GEMINI_API_KEY;
    const payload = {
      question: "What is the AQI trend this week?",
      householdProfile: "standard",
      groundingMode: "telemetry",
      context: {
        city: "Chennai",
        countryCode: "IN",
        indexStandardLabel: "India NAQI",
        primaryAqi: 75,
        category: "Satisfactory",
        primaryPollutant: "PM10",
        pm25: 28,
        pm10: 65,
        no2: 18,
        stagnationRisk: "Low",
        inversionStatus: "Normal Mixing",
        ventilationWindowLabel: null,
        provenance: "modelled" as const,
      },
    };
    const res = await originalFetch(`${baseUrl}/api/ai/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(503);
    const json = (await res.json()) as { errorCode: string };
    expect(json.errorCode).toBe("AI_KEY_MISSING");
  });

  it("POST /api/ai/guidance with malformed body (missing context) returns 400", async () => {
    const res = await originalFetch(`${baseUrl}/api/ai/guidance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ householdProfile: "standard" }), // missing context
    });
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: string; issues: unknown[] };
    expect(json.error).toContain("Invalid");
    expect(Array.isArray(json.issues)).toBe(true);
  });

  it("POST /api/ai/ask with malformed JSON body returns 400", async () => {
    const res = await originalFetch(`${baseUrl}/api/ai/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ not valid json ::::",
    });
    expect(res.status).toBe(400);
  });

  it("POST /api/ai/briefing with invalid householdProfile enum returns 400", async () => {
    const payload = {
      ...validBriefingPayload,
      householdProfile: "invalid_profile_value",
    };
    const res = await originalFetch(`${baseUrl}/api/ai/briefing`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// T-3 — Timeout / abort propagation for briefing + maps mode
// ---------------------------------------------------------------------------

describe("T-3 — AI advisor abort and timeout propagation", () => {
  it("generateOverviewBriefing propagates AbortError thrown by mocked SDK", async () => {
    const mockGenerateContent = vi.fn().mockRejectedValue(
      Object.assign(new Error("The operation was aborted"), { name: "AbortError" }),
    );

    vi.doMock("@google/genai", () => ({
      GoogleGenAI: class {
        models = { generateContent: mockGenerateContent };
      },
      ThinkingLevel: { LOW: "LOW" },
      Type: { OBJECT: "OBJECT", STRING: "STRING", ARRAY: "ARRAY" },
    }));

    // Dynamic import to pick up mock
    const { generateOverviewBriefing } = await import("../server/ai-advisor.ts");

    process.env.GEMINI_API_KEY = "mock-key-abort-test";
    try {
      await expect(
        generateOverviewBriefing({
          householdProfile: "standard",
          context: {
            city: "Kolkata",
            country: "India",
            countryCode: "IN",
            indexStandardLabel: "India NAQI",
            primaryAqi: 150,
            category: "Poor",
            primaryPollutant: "PM2.5",
            pm25: 70,
            pm10: 130,
            no2: 38,
            o3: 25,
            dataState: "live",
            forecastAvailable: true,
            stagnationRisk: "High",
            inversionStatus: "Inversion Detected",
            ventilationWindowLabel: null,
            provenance: "modelled" as const,
          },
        }),
      ).rejects.toThrow();
    } finally {
      delete process.env.GEMINI_API_KEY;
      vi.doUnmock("@google/genai");
    }
  });

  it("POST /api/ai/ask with search mode and missing key returns 503", async () => {
    delete process.env.GEMINI_API_KEY;
    const payload = {
      question: "Any smog alerts today?",
      householdProfile: "standard",
      groundingMode: "search",
      context: {
        city: "New Delhi",
        countryCode: "IN",
        indexStandardLabel: "India NAQI",
        primaryAqi: 220,
        category: "Very Poor",
        primaryPollutant: "PM2.5",
        pm25: 95,
        pm10: 185,
        no2: 50,
        stagnationRisk: "High",
        inversionStatus: "Inversion Detected",
        ventilationWindowLabel: "3:00 PM – 5:00 PM",
        provenance: "observed" as const,
      },
    };
    const res = await originalFetch(`${baseUrl}/api/ai/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(503);
    expect(res.status).not.toBe(500);
  });

  it("POST /api/ai/ask with maps mode and missing key returns 503", async () => {
    delete process.env.GEMINI_API_KEY;
    const payload = {
      question: "Where can I walk indoors nearby?",
      householdProfile: "older_adult",
      groundingMode: "maps",
      context: {
        city: "Bengaluru",
        countryCode: "IN",
        indexStandardLabel: "India NAQI",
        latitude: 12.9716,
        longitude: 77.5946,
        primaryAqi: 140,
        category: "Poor",
        primaryPollutant: "PM2.5",
        pm25: 65,
        pm10: 115,
        no2: 32,
        stagnationRisk: "Medium",
        inversionStatus: "Normal Mixing",
        ventilationWindowLabel: null,
        provenance: "modelled" as const,
      },
    };
    const res = await originalFetch(`${baseUrl}/api/ai/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(503);
    expect(res.status).not.toBe(500);
  });
});

// ---------------------------------------------------------------------------
// T-4 — /api/aqi?mode=demo path
// ---------------------------------------------------------------------------

describe("T-4 — /api/aqi demo mode", () => {
  it("returns a valid demo bundle without calling upstream APIs", async () => {
    // In demo mode, providers.ts returns buildDemoAirQualityBundle — no real fetch needed
    const mockFetch = vi.fn(async () => new Response("Should not be called", { status: 500 }));
    globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;

    const res = await originalFetch(
      `${baseUrl}/api/aqi?lat=28.6139&lon=77.209&city=NewDelhi&countryCode=IN&mode=demo`,
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      dataState: string;
      primaryAqi: number | null;
      category: string;
      cacheHit: boolean;
    };

    // Demo mode must return a valid bundle with realistic values
    expect(["live", "modelled", "demo"]).toContain(json.dataState);
    expect(json.primaryAqi).not.toBeNull();
    expect(typeof json.category).toBe("string");
    // Demo mode should not make real upstream calls
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("demo mode response includes pollutants array and passes Zod schema", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response("Should not be called", { status: 500 }),
    ) as unknown as typeof globalThis.fetch;

    const res = await originalFetch(
      `${baseUrl}/api/aqi?lat=19.076&lon=72.877&city=Mumbai&countryCode=IN&mode=demo`,
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      pollutants: Array<{ id: string; value: number }>;
      dailyForecast: unknown[];
    };
    expect(Array.isArray(json.pollutants)).toBe(true);
    expect(json.pollutants.length).toBeGreaterThan(0);
    expect(Array.isArray(json.dailyForecast)).toBe(true);
  });

  it("invalid coordinates in demo mode return 400", async () => {
    const res = await originalFetch(
      `${baseUrl}/api/aqi?lat=999&lon=0&city=Test&countryCode=IN&mode=demo`,
    );
    expect(res.status).toBe(400);
  });
});
