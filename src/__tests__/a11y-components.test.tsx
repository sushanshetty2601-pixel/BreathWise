import { render, screen } from "@testing-library/react";
import axeCore from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CURATED_LOCATIONS } from "../lib/aqi/locations.ts";
import type { AirQualityBundle, DataState, ThermalMapResponse } from "../schemas/air-quality.ts";
import { CoverView } from "../pages/CoverView.tsx";
import { OverviewView } from "../pages/OverviewView.tsx";
import { MapView } from "../pages/MapView.tsx";
import { GuidanceView } from "../pages/GuidanceView.tsx";
import { ChoicesView } from "../pages/ChoicesView.tsx";
import { CommunityView } from "../pages/CommunityView.tsx";
import { SettingsView } from "../pages/SettingsView.tsx";
import { buildStationPopupElement } from "../lib/map-utils.ts";

const MOCK_BUNDLE: AirQualityBundle = {
  location: CURATED_LOCATIONS[1]!, // New Delhi
  dataState: "live",
  indexStandard: "IN_NAQI",
  indexStandardLabel: "India NAQI (CPCB 0–500)",
  primaryAqi: 245,
  aqiValid: true,
  aqiStatusNote: null,
  category: "Poor",
  primaryPollutant: "PM2.5",
  observedAtIso: "2026-11-27T10:30:00.000Z",
  stalenessMinutes: 8,
  provenance: "observed",
  attributions: [
    {
      provider: "CPCB Continuous Ambient Air Quality (data.gov.in)",
      license: "GODL-India",
      attributionText: "Central Pollution Control Board official monitoring network.",
      documentationUrl: "https://data.gov.in/",
      provenance: "observed",
    },
  ],
  stations: [
    {
      id: "cpcb-anand-vihar",
      name: "Anand Vihar, Delhi - DPCC",
      city: "New Delhi",
      countryCode: "IN",
      latitude: 28.6469,
      longitude: 77.316,
      distanceKm: 11.4,
      observedAtIso: "2026-11-27T10:30:00.000Z",
      stalenessMinutes: 8,
      aqi: 268,
      aqiValid: true,
      indexStandard: "IN_NAQI",
      category: "Poor",
      primaryPollutant: "PM2.5",
      pollutants: [
        {
          id: "pm25",
          label: "PM2.5",
          value: 110,
          unit: "µg/m³",
          subIndex: 268,
          who24hGuideline: 15,
          whoRatio: 7.3,
          provenance: "observed",
          sourceName: "CPCB",
        },
        {
          id: "pm10",
          label: "PM10",
          value: 215,
          unit: "µg/m³",
          subIndex: 177,
          who24hGuideline: 45,
          whoRatio: 4.8,
          provenance: "observed",
          sourceName: "CPCB",
        },
        {
          id: "no2",
          label: "NO₂",
          value: 48,
          unit: "µg/m³",
          subIndex: 60,
          who24hGuideline: 25,
          whoRatio: 1.9,
          provenance: "observed",
          sourceName: "CPCB",
        },
      ],
      provenance: "observed",
      sourceName: "CPCB",
      license: "GODL-India",
    },
  ],
  pollutants: [
    {
      id: "pm25",
      label: "PM2.5",
      value: 103,
      unit: "µg/m³",
      subIndex: 245,
      who24hGuideline: 15,
      whoRatio: 6.9,
      provenance: "observed",
      sourceName: "CPCB",
    },
    {
      id: "pm10",
      label: "PM10",
      value: 205,
      unit: "µg/m³",
      subIndex: 170,
      who24hGuideline: 45,
      whoRatio: 4.6,
      provenance: "observed",
      sourceName: "CPCB",
    },
    {
      id: "no2",
      label: "NO₂",
      value: 44,
      unit: "µg/m³",
      subIndex: 55,
      who24hGuideline: 25,
      whoRatio: 1.8,
      provenance: "observed",
      sourceName: "CPCB",
    },
    {
      id: "o3",
      label: "O₃",
      value: 38,
      unit: "µg/m³",
      subIndex: 38,
      who24hGuideline: 100,
      whoRatio: 0.4,
      provenance: "modelled",
      sourceName: "Open-Meteo CAMS",
    },
  ],
  hourlyForecast: [],
  dailyForecast: [
    { dateIso: "2026-11-28", label: "Sat, Nov 28", pm25: 103, pm10: 205, no2: 44, o3: 38, sampleHours: 24 },
    { dateIso: "2026-11-29", label: "Sun, Nov 29", pm25: 118, pm10: 224, no2: 49, o3: 35, sampleHours: 24 },
    { dateIso: "2026-11-30", label: "Mon, Nov 30", pm25: 94, pm10: 182, no2: 41, o3: 42, sampleHours: 24 },
    { dateIso: "2026-12-01", label: "Tue, Dec 1", pm25: 86, pm10: 168, no2: 38, o3: 44, sampleHours: 24 },
    { dateIso: "2026-12-02", label: "Wed, Dec 2", pm25: 79, pm10: 154, no2: 36, o3: 47, sampleHours: 24 },
    { dateIso: "2026-12-03", label: "Thu, Dec 3", pm25: 92, pm10: 175, no2: 40, o3: 41, sampleHours: 24 },
    { dateIso: "2026-12-04", label: "Fri, Dec 4", pm25: 110, pm10: 212, no2: 46, o3: 39, sampleHours: 24 },
  ],
  winterSmog: {
    stagnationRisk: "Moderate",
    inversionStatus: "Weak / Shallow Mixing",
    inversionReason: "Low morning boundary layer height (280 m) slows dispersion.",
    boundaryLayerHeightM: 280,
    windSpeedMs: 1.9,
    windDirectionDeg: 290,
    relativeHumidity: 68,
    temperatureC: 16.4,
    surfacePressureHpa: 1014,
    temp925hPa: 15.8,
    temp850hPa: 13.1,
    ventilationWindow: {
      startIso: "2026-11-27T13:00:00.000Z",
      endIso: "2026-11-27T16:00:00.000Z",
      avgPm25: 72,
      label: "13:00–16:00 Local (Modelled PM2.5 ~72 µg/m³)",
      disclaimer: "Lowest forecast window (~40 km atmospheric grid); not guaranteed safe.",
    },
  },
  providerStatuses: [
    {
      id: "open_meteo",
      name: "Open-Meteo CAMS & Weather",
      status: "ok",
      httpStatus: 200,
      detail: "Atmospheric CAMS telemetry and boundary-layer forecast live.",
      checkedAtIso: "2026-11-27T10:30:00.000Z",
    },
    {
      id: "cpcb",
      name: "CPCB (data.gov.in)",
      status: "ok",
      httpStatus: 200,
      detail: "1 ground monitoring station(s) within 55 km.",
      checkedAtIso: "2026-11-27T10:30:00.000Z",
    },
    {
      id: "openaq",
      name: "OpenAQ v3",
      status: "unconfigured",
      httpStatus: null,
      detail: "OPENAQ_API_KEY not configured.",
      checkedAtIso: "2026-11-27T10:30:00.000Z",
    },
    {
      id: "google_aq",
      name: "Google Air Quality (Optional)",
      status: "unconfigured",
      httpStatus: null,
      detail: "Optional provider key not set; using CPCB/OpenAQ/Open-Meteo.",
      checkedAtIso: "2026-11-27T10:30:00.000Z",
    },
  ],
  cacheHit: false,
};

async function expectAccessible(container: HTMLElement) {
  const results = await axeCore.run(container, {
    rules: {
      region: { enabled: false },
    },
  });
  expect(results.violations).toEqual([]);
}

describe("Earth Observatory WCAG 2.2 AA Accessibility & View Coverage", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/ai/briefing")) {
        return new Response(
          JSON.stringify({
            whatThisMeansToday:
              "New Delhi air quality is Poor (AQI 245, driven by PM2.5 at 103 µg/m³).",
            recommendations: [
              "Keep vigorous exercise indoors today.",
              "Use Metro or enclosed transit along busy roads.",
            ],
            dataLimitationNote: null,
            modelUsed: "gemini-4-hydrogen",
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/ai/guidance")) {
        return new Response(
          JSON.stringify({
            conciseBriefing: "Elevated particulate matter across New Delhi today.",
            outdoorGuidance: "Limit strenuous outdoor sports.",
            commuteGuidance: "Prefer enclosed Metro transit.",
            ventilationGuidance: "Short airing around 13:00–16:00 when PM2.5 dips.",
            householdRecommendations: ["Keep children's heavy play indoors."],
            precautions: ["Wear a fitted N95 mask near heavy corridors."],
            reasoningExplanation: "PM2.5 is 103 µg/m³ with shallow mixing.",
            dataDisclosure: "Based on CPCB station observation.",
            modelUsed: "gemini-4-hydrogen",
          }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("renders CoverView and all Overview UI states accessibly without raw coordinates or demo clutter", async () => {
    const coverRender = render(
      <CoverView
        location={CURATED_LOCATIONS[0]!}
        bundle={MOCK_BUNDLE}
        effectiveDataState="live"
        onNavigate={vi.fn()}
      />,
    );
    expect(screen.getByText(/The atmosphere is telling a story/i)).toBeInTheDocument();
    await expectAccessible(coverRender.container);
    coverRender.unmount();

    const states: DataState[] = ["loading", "no_data", "stale", "error", "live"];
    for (const st of states) {
      const { container, unmount } = render(
        <OverviewView
          bundle={
            st === "error"
              ? null
              : st === "no_data"
                ? { ...MOCK_BUNDLE, dataState: "no_data", primaryAqi: null, category: "Unavailable", stations: [] }
                : MOCK_BUNDLE
          }
          effectiveDataState={st}
          householdProfile="child"
          selectedStationId={MOCK_BUNDLE.stations[0]?.id ?? null}
          onSelectStation={vi.fn()}
          onNavigate={vi.fn()}
          onRetry={vi.fn()}
        />,
      );

      if (st === "loading") {
        expect(screen.getByText(/Fetching live atmospheric telemetry/i)).toBeInTheDocument();
        const placeholder = container.querySelector('[data-testid="map-placeholder-layer"]');
        expect(placeholder).not.toBeNull();
        expect(placeholder?.className).toContain("opacity-100");
      } else if (st === "error") {
        expect(screen.getByText(/Upstream Telemetry Provider Error/i)).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: /Provider Status/i })).toBeInTheDocument();
      } else if (st === "no_data") {
        expect(screen.getByText(/No Air Quality Readings Available/i)).toBeInTheDocument();
      } else {
        expect(screen.getByRole("heading", { name: /New Delhi/i })).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: /7-Day Air Quality Forecast/i })).toBeInTheDocument();
        expect(screen.getByText(/Wed, Dec 2 · 79 µg\/m³/i)).toBeInTheDocument();
        expect(screen.getByText(/Sun, Nov 29 · 118 µg\/m³/i)).toBeInTheDocument();
        await screen.findByText(/New Delhi air quality is Poor/i);
      }

      await expectAccessible(container);
      unmount();
    }

    const netErrRender = render(
      <OverviewView
        bundle={null}
        effectiveDataState="error"
        fetchError={{
          kind: "network_unavailable",
          message: "Unable to reach the BreatheWise API over the network.",
          providerStatuses: [
            {
              id: "open_meteo",
              name: "Open-Meteo CAMS & Weather",
              status: "network_unavailable",
              httpStatus: null,
              detail: "Network timeout / socket unreachable",
              checkedAtIso: "2026-11-27T10:30:00.000Z",
            },
            {
              id: "openaq",
              name: "OpenAQ v3",
              status: "upstream_error",
              httpStatus: 503,
              detail: "OpenAQ v3 returned HTTP 503.",
              checkedAtIso: "2026-11-27T10:30:00.000Z",
            },
          ],
        }}
        householdProfile="standard"
        selectedStationId={null}
        onSelectStation={vi.fn()}
        onNavigate={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText(/Network Connection Unavailable/i)).toBeInTheDocument();
    expect(screen.getByText(/Open-Meteo CAMS & Weather/i)).toBeInTheDocument();
    expect(screen.getByText(/Network Unreachable/i)).toBeInTheDocument();
    expect(screen.getByText(/Upstream Error \(503\)/i)).toBeInTheDocument();
    await expectAccessible(netErrRender.container);
    netErrRender.unmount();
  });

  it("passes axe-core WCAG checks on MapView, GuidanceView, ChoicesView, CommunityView, and SettingsView", async () => {
    const mockThermal: ThermalMapResponse = {
      center: {
        latitude: 28.6139,
        longitude: 77.209,
        city: "New Delhi",
        countryCode: "IN",
      },
      indexStandard: "IN_NAQI",
      indexStandardLabel: "India NAQI (CPCB 0–500)",
      gridPoints: [
        { latitude: 28.5, longitude: 77.1, aqi: 185, pm25: 85, pm10: 150, no2: 40, o3: 28, category: "Moderate" },
        { latitude: 28.7, longitude: 77.3, aqi: 295, pm25: 120, pm10: 210, no2: 52, o3: 32, category: "Poor" },
      ],
      comparisons: [
        {
          id: "in-kochi",
          name: "Kochi",
          country: "India",
          countryCode: "IN",
          latitude: 9.9312,
          longitude: 76.2673,
          aqi: 44,
          pm25: 13.2,
          pm10: 24.5,
          no2: 12.1,
          o3: 34.0,
          category: "Good",
          distanceKm: 2048,
          scope: "regional_city",
        },
        {
          id: "in-delhi",
          name: "New Delhi",
          country: "India",
          countryCode: "IN",
          latitude: 28.6139,
          longitude: 77.209,
          aqi: 245,
          pm25: 103,
          pm10: 205,
          no2: 44,
          o3: 38,
          category: "Poor",
          distanceKm: 0,
          scope: "regional_city",
        },
      ],
      generatedAtIso: "2026-11-27T10:30:00.000Z",
      cacheHit: false,
    };

    const mapRender = render(
      <MapView
        bundle={MOCK_BUNDLE}
        thermalMap={mockThermal}
        activeLocation={CURATED_LOCATIONS[1]!}
        selectedStationId={MOCK_BUNDLE.stations[0]?.id ?? null}
        onSelectStation={vi.fn()}
        onSelectLocation={vi.fn()}
      />,
    );
    expect(screen.getAllByText(/Anand Vihar/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Cleaner Air \(Lower AQI\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Higher Pollution \(More AQI\)/i)).toBeInTheDocument();
    expect(screen.getByText("Kochi")).toBeInTheDocument();
    expect(mapRender.container.querySelector('[data-testid="map-thermal-canvas"]')).not.toBeNull();
    await expectAccessible(mapRender.container);
    mapRender.unmount();

    const guidanceRender = render(
      <GuidanceView
        bundle={MOCK_BUNDLE}
        householdProfile="standard"
        onChangeHouseholdProfile={vi.fn()}
      />,
    );
    expect(screen.getByRole("heading", { name: /AI Guidance/i })).toBeInTheDocument();
    await screen.findByText(/Elevated particulate matter across New Delhi today/i);
    await expectAccessible(guidanceRender.container);
    guidanceRender.unmount();

    const choicesRender = render(
      <ChoicesView bundle={MOCK_BUNDLE} unitSystem="metric" householdProfile="sensitive_lungs" />,
    );
    expect(screen.getByRole("heading", { name: /Sustainable Choices/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Indoor Air Quality Hacks/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Low-Emission Daily Routine/i })).toBeInTheDocument();
    expect(screen.getByText(/Wet Mopping Instead of Dry Sweeping/i)).toBeInTheDocument();
    expect(screen.getByText(/asthma & sensitive lungs/i)).toBeInTheDocument();
    await expectAccessible(choicesRender.container);
    choicesRender.unmount();

    const communityRender = render(<CommunityView bundle={MOCK_BUNDLE} />);
    expect(screen.getByRole("heading", { name: /Community Advisory/i })).toBeInTheDocument();
    await expectAccessible(communityRender.container);
    communityRender.unmount();

    const settingsRender = render(
      <SettingsView
        location={CURATED_LOCATIONS[1]!}
        householdProfile="standard"
        onChangeProfile={vi.fn()}
        unitSystem="metric"
        onChangeUnitSystem={vi.fn()}
        onResetAll={vi.fn()}
      />,
    );
    expect(screen.getByRole("heading", { name: /Settings/i })).toBeInTheDocument();
    await expectAccessible(settingsRender.container);
    settingsRender.unmount();
  });

  it("escapes untrusted station names inside Leaflet popups without HTML injection", () => {
    const baseStation = MOCK_BUNDLE.stations[0]!;
    const maliciousStation = {
      ...baseStation,
      name: `<img src=x onerror=alert(1)><script>alert(2)</script>Station`,
      sourceName: `<b>EvilProvider</b>`,
    };
    const popupEl = buildStationPopupElement(maliciousStation, "aqi", {
      label: "268",
      unit: "AQI",
    });

    expect(popupEl.querySelectorAll("img, script, b")).toHaveLength(0);
    expect(popupEl.textContent).toContain("<img src=x onerror=alert(1)>");
    expect(popupEl.textContent).toContain("<b>EvilProvider</b>");
  });
});
