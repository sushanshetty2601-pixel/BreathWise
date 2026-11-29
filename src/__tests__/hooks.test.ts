import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLocationState } from "../hooks/useLocationState.ts";
import { useAirQualityData } from "../hooks/useAirQualityData.ts";
import { CURATED_LOCATIONS } from "../lib/aqi/locations.ts";
import type { AirQualityBundle, LocationResult } from "../schemas/air-quality.ts";

describe("useLocationState Hook", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("initializes with curated default location when localStorage is empty", () => {
    const { result } = renderHook(() => useLocationState());
    expect(result.current.location.name).toBe(CURATED_LOCATIONS[0]!.name);
    expect(result.current.userPickedLocation).toBe(false);
  });

  it("initializes with saved location from localStorage when available", () => {
    const customLoc: LocationResult = {
      id: "loc-mumbai",
      name: "Mumbai",
      country: "India",
      countryCode: "IN",
      latitude: 19.076,
      longitude: 72.8777,
      timezone: "Asia/Kolkata",
      source: "User Saved",
    };
    window.localStorage.setItem("bw_location", JSON.stringify(customLoc));

    const { result } = renderHook(() => useLocationState());
    expect(result.current.location.name).toBe("Mumbai");
    expect(result.current.userPickedLocation).toBe(true);
  });

  it("updates location and writes to localStorage when handleSelectLocation is called", () => {
    const { result } = renderHook(() => useLocationState());
    const nextLoc = CURATED_LOCATIONS[2]!; // Bengaluru

    act(() => {
      result.current.handleSelectLocation(nextLoc);
    });

    expect(result.current.location.name).toBe(nextLoc.name);
    expect(result.current.userPickedLocation).toBe(true);

    const stored = JSON.parse(window.localStorage.getItem("bw_location") ?? "{}") as LocationResult;
    expect(stored.name).toBe(nextLoc.name);
  });

  it("resets location to default and clears localStorage on resetLocation", () => {
    const { result } = renderHook(() => useLocationState());
    act(() => {
      result.current.handleSelectLocation(CURATED_LOCATIONS[1]!);
    });
    expect(window.localStorage.getItem("bw_location")).not.toBeNull();

    act(() => {
      result.current.resetLocation();
    });

    expect(result.current.location.name).toBe(CURATED_LOCATIONS[0]!.name);
    expect(result.current.userPickedLocation).toBe(false);
    expect(window.localStorage.getItem("bw_location")).toBeNull();
  });
});

describe("useAirQualityData Hook", () => {
  const originalFetch = globalThis.fetch;
  const testLocation: LocationResult = CURATED_LOCATIONS[1]!; // New Delhi

  const mockBundle: AirQualityBundle = {
    location: testLocation,
    dataState: "live",
    indexStandard: "IN_NAQI",
    indexStandardLabel: "India NAQI",
    primaryAqi: 180,
    aqiValid: true,
    aqiStatusNote: null,
    category: "Poor",
    primaryPollutant: "PM2.5",
    observedAtIso: "2026-11-29T10:00:00Z",
    stalenessMinutes: 5,
    provenance: "observed",
    attributions: [],
    stations: [
      {
        id: "st-delhi-1",
        name: "Mandir Marg",
        city: "New Delhi",
        countryCode: "IN",
        latitude: 28.63,
        longitude: 77.2,
        distanceKm: 2.1,
        observedAtIso: "2026-11-29T10:00:00Z",
        stalenessMinutes: 5,
        aqi: 180,
        aqiValid: true,
        indexStandard: "IN_NAQI",
        category: "Poor",
        primaryPollutant: "PM2.5",
        pollutants: [],
        provenance: "observed",
        sourceName: "CPCB",
        license: "GODL-India",
      },
    ],
    pollutants: [],
    hourlyForecast: [],
    dailyForecast: [],
    winterSmog: {
      stagnationRisk: "Low",
      inversionStatus: "Normal Mixing",
      inversionReason: "Good atmospheric mixing",
      boundaryLayerHeightM: 800,
      windSpeedMs: 3.5,
      windDirectionDeg: 180,
      relativeHumidity: 45,
      temperatureC: 22,
      surfacePressureHpa: 1013,
      temp925hPa: 18,
      temp850hPa: 14,
      ventilationWindow: null,
    },
    providerStatuses: [],
    cacheHit: false,
  };

  beforeEach(() => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/aqi/thermal")) {
        return new Response(
          JSON.stringify({
            center: { latitude: 28.6, longitude: 77.2, city: "New Delhi", countryCode: "IN" },
            indexStandard: "IN_NAQI",
            indexStandardLabel: "India NAQI",
            gridPoints: [],
            comparisons: [],
            generatedAtIso: "2026-11-29T10:00:00Z",
            cacheHit: false,
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/aqi")) {
        return new Response(JSON.stringify(mockBundle), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("fetches air quality bundle and updates loading state", async () => {
    const { result } = renderHook(() => useAirQualityData(testLocation));

    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.bundle?.primaryAqi).toBe(180);
    expect(result.current.effectiveDataState).toBe("live");
    expect(result.current.selectedStationId).toBe("st-delhi-1");
    expect(result.current.fetchError).toBeNull();
  });

  it("handles fetch failure gracefully and sets effectiveDataState to error", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response("Service Unavailable", { status: 503 }),
    ) as unknown as typeof fetch;

    const { result } = renderHook(() => useAirQualityData(testLocation));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.effectiveDataState).toBe("error");
    expect(result.current.fetchError).not.toBeNull();
  });

  it("triggers re-fetch when refresh is called", async () => {
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify(mockBundle), { status: 200 }));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const { result } = renderHook(() => useAirQualityData(testLocation));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const callCountBefore = fetchSpy.mock.calls.length;

    act(() => {
      result.current.refresh();
    });

    await waitFor(() => {
      expect(fetchSpy.mock.calls.length).toBeGreaterThan(callCountBefore);
    });
  });
});
