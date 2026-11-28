import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Compass, Flame, Layers, MapPin, X } from "lucide-react";
import type {
  AirQualityBundle,
  LocationResult,
  ThermalComparisonPlace,
  ThermalMapResponse,
} from "../schemas/air-quality.ts";
import { InteractiveMap, type MapLayerOption } from "../components/InteractiveMap.tsx";
import { AqiBadge } from "../components/AqiBadge.tsx";
import { CURATED_LOCATIONS } from "../lib/aqi/locations.ts";

interface MapViewProps {
  bundle: AirQualityBundle | null;
  thermalMap?: ThermalMapResponse | null;
  activeLocation: LocationResult;
  isLoading?: boolean;
  selectedStationId: string | null;
  onSelectStation: (id: string) => void;
  onSelectLocation: (loc: LocationResult) => void;
}

const LAYER_OPTIONS: readonly { id: MapLayerOption; label: string; unit: string }[] = [
  { id: "aqi", label: "Composite AQI", unit: "Index" },
  { id: "pm25", label: "PM2.5", unit: "µg/m³" },
  { id: "pm10", label: "PM10", unit: "µg/m³" },
  { id: "no2", label: "NO₂", unit: "µg/m³" },
  { id: "o3", label: "Ozone (O₃)", unit: "µg/m³" },
];

function metricFromPlace(place: ThermalComparisonPlace, layer: MapLayerOption): number | null {
  switch (layer) {
    case "aqi":
      return place.aqi;
    case "pm25":
      return place.pm25;
    case "pm10":
      return place.pm10;
    case "no2":
      return place.no2;
    case "o3":
      return place.o3;
  }
}

/**
 * Mission Control Thermal Air Quality Map (`/map`).
 * Renders a live Copernicus CAMS IDW thermal heatmap, verified monitoring stations,
 * and a regional "Cleaner Air vs Higher Pollution" ranking showing which places
 * currently have less vs more pollution.
 */
export function MapView({
  bundle,
  thermalMap = null,
  activeLocation,
  isLoading = false,
  selectedStationId,
  onSelectStation,
  onSelectLocation,
}: MapViewProps) {
  const [activeLayer, setActiveLayer] = useState<MapLayerOption>("aqi");
  const [showThermal, setShowThermal] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [inspectedCoord, setInspectedCoord] = useState<{ lat: number; lon: number } | null>(null);

  const mapLocation = bundle?.location ?? activeLocation;
  const stations = bundle?.stations ?? [];
  const selectedStation =
    stations.find((s) => s.id === selectedStationId) ?? stations[0] ?? null;
  const comparisons = thermalMap?.comparisons ?? [];

  const { cleanerPlaces, higherPlaces } = useMemo(() => {
    const withMetric = comparisons
      .map((place) => ({
        place,
        value: metricFromPlace(place, activeLayer),
      }))
      .filter((item): item is { place: ThermalComparisonPlace; value: number } => item.value !== null)
      .sort((a, b) => a.value - b.value);

    const cleaner = withMetric.slice(0, 4);
    const higherPool = withMetric.length > 4 ? withMetric.slice(cleaner.length) : withMetric.slice(1);
    const higher = [...higherPool].reverse().slice(0, 4);
    return { cleanerPlaces: cleaner, higherPlaces: higher };
  }, [comparisons, activeLayer]);

  const handleCoordinateInspect = (lat: number, lon: number) => {
    setInspectedCoord({ lat, lon });
  };

  const handleFetchAtCoord = () => {
    if (!inspectedCoord) return;
    onSelectLocation({
      id: `coord-${inspectedCoord.lat}-${inspectedCoord.lon}`,
      name: `${inspectedCoord.lat.toFixed(2)}, ${inspectedCoord.lon.toFixed(2)}`,
      country: mapLocation.country,
      countryCode: mapLocation.countryCode,
      latitude: inspectedCoord.lat,
      longitude: inspectedCoord.lon,
      timezone: mapLocation.timezone || "UTC",
      source: "Map Pin",
    });
    setInspectedCoord(null);
  };

  const handleSelectComparison = (place: ThermalComparisonPlace) => {
    onSelectLocation({
      id: place.id,
      name: place.name,
      country: place.country,
      countryCode: place.countryCode,
      latitude: place.latitude,
      longitude: place.longitude,
      timezone: "auto",
      source: place.scope === "local_zone" ? "Regional Sector" : "Regional Comparison City",
    });
  };

  const metricUnit = activeLayer === "aqi" ? "AQI" : "µg/m³";

  return (
    <div className="space-y-5 pb-12">
      {/* Compact Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#EDF4F8]">
            Thermal Air Quality Map
          </h1>
          <p className="text-sm text-[#A2B4C5] mt-1">
            Live spatial thermal plumes around {mapLocation.name} showing where pollution is lower
            (emerald/cyan) vs higher (amber/crimson), plus verified station beacons.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CURATED_LOCATIONS.slice(0, 4).map((city) => {
            const active =
              city.name === mapLocation.name && city.countryCode === mapLocation.countryCode;
            return (
              <button
                key={city.id}
                type="button"
                onClick={() => onSelectLocation(city)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                  active
                    ? "border-[#45C6E8] bg-[#45C6E8]/15 text-[#8CE0F7]"
                    : "border-[#263A50] bg-[#122136] text-[#A2B4C5] hover:text-[#EDF4F8] hover:bg-[#182A3F]"
                }`}
              >
                {city.name}
              </button>
            );
          })}
          {!drawerOpen && selectedStation && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="px-3 py-1.5 rounded-md text-xs font-medium border border-[#263A50] bg-[#182A3F] text-[#EDF4F8]"
            >
              Show Station Details
            </button>
          )}
        </div>
      </div>

      {/* Mission Control Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Compact Left Layer Controller */}
        <aside
          aria-label="Map Layers and Verified Monitors"
          className="lg:col-span-3 rounded-xl border border-[#263A50] bg-[#122136] p-4 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A2B4C5]">
                <Layers className="w-4 h-4 text-[#45C6E8]" aria-hidden="true" />
                <span>Thermal Layer</span>
              </div>
              <button
                type="button"
                aria-pressed={showThermal}
                onClick={() => setShowThermal((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors ${
                  showThermal
                    ? "border-[#29B99A]/50 bg-[#29B99A]/15 text-[#6EE7CB]"
                    : "border-[#263A50] bg-[#0D1827] text-[#A2B4C5]"
                }`}
              >
                <Flame className="w-3 h-3" aria-hidden="true" />
                {showThermal ? "Thermal ON" : "Thermal OFF"}
              </button>
            </div>

            <div className="space-y-1.5" role="radiogroup" aria-label="Pollutant Layer Selection">
              {LAYER_OPTIONS.map((opt) => {
                const active = activeLayer === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setActiveLayer(opt.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? "border-[#45C6E8] bg-[#45C6E8]/15 text-[#EDF4F8]"
                        : "border-[#263A50] bg-[#0D1827] text-[#A2B4C5] hover:bg-[#182A3F] hover:text-[#EDF4F8]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="font-mono-tabular text-[11px] text-[#9BB0C5]">{opt.unit}</span>
                  </button>
                );
              })}
            </div>

            {inspectedCoord && (
              <div className="rounded-lg border border-[#45C6E8]/40 bg-[#45C6E8]/10 p-3 space-y-2">
                <div className="text-xs font-medium text-[#8CE0F7]">Selected Map Coordinate</div>
                <div className="font-mono-tabular text-xs text-[#EDF4F8]">
                  {inspectedCoord.lat.toFixed(4)}, {inspectedCoord.lon.toFixed(4)}
                </div>
                <button
                  type="button"
                  onClick={handleFetchAtCoord}
                  className="w-full py-1.5 rounded-md bg-[#45C6E8] text-[#080F1B] text-xs font-semibold hover:bg-[#6CD4EE]"
                >
                  Load Air Quality Here
                </button>
              </div>
            )}

            {/* Verified Stations Picker */}
            <div className="space-y-2 border-t border-[#263A50] pt-4">
              <div className="flex items-center justify-between text-xs text-[#A2B4C5]">
                <span className="font-semibold uppercase tracking-wider">Ground Monitors</span>
                <span className="font-mono-tabular text-[#9BB0C5]">{stations.length}</span>
              </div>
              {stations.length === 0 ? (
                <p className="text-xs text-[#9BB0C5] leading-relaxed">
                  Showing live CAMS thermal plumes across the metro grid. Click anywhere on the map
                  or pick a city below to inspect readings.
                </p>
              ) : (
                <ul className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
                  {stations.map((st) => {
                    const selected = selectedStation?.id === st.id;
                    return (
                      <li key={st.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectStation(st.id);
                            setDrawerOpen(true);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                            selected
                              ? "border-[#45C6E8] bg-[#182A3F]"
                              : "border-[#263A50] bg-[#0D1827] hover:bg-[#182A3F]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-[#EDF4F8] truncate">{st.name}</span>
                            <span className="font-mono-tabular text-[#8CE0F7] shrink-0">
                              {st.aqi !== null ? st.aqi : "—"}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#9BB0C5] mt-0.5 flex items-center justify-between">
                            <span>{st.sourceName}</span>
                            <span className="font-mono-tabular">{st.distanceKm} km</span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Crisp Severity Legend */}
          <div className="border-t border-[#263A50] pt-3 space-y-2">
            <div className="text-[11px] font-medium text-[#9BB0C5]">Thermal Intensity Scale</div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#A2B4C5]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#29B99A]" /> Good (Low)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#45C6E8]" /> Satisfactory
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F1AC51]" /> Moderate
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#EF6268]" /> Poor / Severe
              </span>
            </div>
          </div>
        </aside>

        {/* Primary Geospatial Viewport (75%+ area) */}
        <div
          className={`${drawerOpen && selectedStation ? "lg:col-span-6" : "lg:col-span-9"} flex flex-col`}
        >
          <InteractiveMap
            location={mapLocation}
            stations={stations}
            selectedStationId={selectedStation?.id ?? null}
            onSelectStation={(id) => {
              onSelectStation(id);
              setDrawerOpen(true);
            }}
            activeLayer={activeLayer}
            thermalPoints={thermalMap?.gridPoints ?? []}
            comparisonPlaces={comparisons}
            showThermal={showThermal}
            onSelectComparisonPlace={handleSelectComparison}
            onCoordinateInspect={handleCoordinateInspect}
            heightClassName="h-[520px] lg:h-[640px]"
            isDataLoading={isLoading}
            emptyNotice={
              bundle
                ? `No verified ground stations reported within 25 km of ${mapLocation.name}. Click any map point to inspect live CAMS thermal readings.`
                : "Air quality feeds are temporarily unavailable, but the base map remains active."
            }
          />
        </div>

        {/* Expandable Right Station Inspector */}
        {drawerOpen && selectedStation && (
          <aside
            aria-label="Selected Station Details"
            className="lg:col-span-3 rounded-xl border border-[#263A50] bg-[#122136] p-4 flex flex-col justify-between gap-4"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-[#45C6E8] font-medium">
                    <MapPin className="w-3 h-3" aria-hidden="true" />
                    <span>{selectedStation.sourceName}</span>
                  </div>
                  <h2 className="font-editorial text-lg font-semibold text-[#EDF4F8] mt-0.5">
                    {selectedStation.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close station details panel"
                  className="p-1.5 rounded-md border border-[#263A50] bg-[#0D1827] text-[#A2B4C5] hover:text-[#EDF4F8]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 border-y border-[#263A50] py-3">
                <div>
                  <div className="text-[11px] text-[#9BB0C5]">Station Index</div>
                  <div className="font-mono-tabular text-3xl font-semibold text-[#EDF4F8]">
                    {selectedStation.aqi !== null ? selectedStation.aqi : "—"}
                  </div>
                </div>
                <AqiBadge category={selectedStation.category} size="md" />
              </div>

              <dl className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <dt className="text-[#9BB0C5]">Distance</dt>
                  <dd className="font-mono-tabular text-[#EDF4F8] mt-0.5">
                    {selectedStation.distanceKm} km
                  </dd>
                </div>
                <div>
                  <dt className="text-[#9BB0C5]">Coordinates</dt>
                  <dd className="font-mono-tabular text-[#EDF4F8] mt-0.5">
                    {selectedStation.latitude.toFixed(3)}, {selectedStation.longitude.toFixed(3)}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[#9BB0C5]">Observed Timestamp</dt>
                  <dd className="font-mono-tabular text-[#A2B4C5] mt-0.5">
                    {new Date(selectedStation.observedAtIso).toLocaleString()}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2 border-t border-[#263A50] pt-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#9BB0C5]">
                  Reported Pollutants
                </div>
                {selectedStation.pollutants.length === 0 ? (
                  <p className="text-xs text-[#9BB0C5]">No pollutant breakdown supplied.</p>
                ) : (
                  <ul className="divide-y divide-[#263A50] text-xs">
                    {selectedStation.pollutants.map((p) => (
                      <li key={p.id} className="py-1.5 flex items-center justify-between">
                        <span className="text-[#A2B4C5]">{p.label}</span>
                        <span className="font-mono-tabular font-medium text-[#EDF4F8]">
                          {p.value !== null ? `${p.value} ${p.unit}` : "—"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#9BB0C5] border-t border-[#263A50] pt-3">
              <Compass className="w-3.5 h-3.5 text-[#29B99A] shrink-0" aria-hidden="true" />
              <span>License: {selectedStation.license}</span>
            </div>
          </aside>
        )}
      </div>

      {/* Regional & Local "Less vs More AQI" Comparison */}
      {comparisons.length > 0 && (
        <section
          aria-label="Cleaner vs Higher Pollution Places"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="rounded-xl border border-[#29B99A]/35 bg-[#0D1827] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowDownRight className="w-4 h-4 text-[#6EE7CB]" aria-hidden="true" />
                <h2 className="font-editorial text-lg font-semibold text-[#EDF4F8]">
                  Cleaner Air (Lower {activeLayer.toUpperCase()})
                </h2>
              </div>
              <span className="text-[11px] text-[#9BB0C5]">Live regional comparison</span>
            </div>

            <ul className="divide-y divide-[#263A50]">
              {cleanerPlaces.map(({ place, value }) => (
                <li key={place.id} className="py-2.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleSelectComparison(place)}
                    className="text-left group"
                  >
                    <div className="text-sm font-medium text-[#EDF4F8] group-hover:text-[#45C6E8] transition-colors">
                      {place.name}
                    </div>
                    <div className="text-xs text-[#9BB0C5]">
                      {place.scope === "local_zone" ? "Local sector" : place.country} ·{" "}
                      {place.distanceKm} km · {place.category}
                    </div>
                  </button>
                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular text-base font-semibold text-[#6EE7CB]">
                      {value} <span className="text-[11px] font-normal">{metricUnit}</span>
                    </div>
                    {place.pm25 !== null && activeLayer === "aqi" && (
                      <div className="text-[11px] text-[#9BB0C5]">PM2.5 {place.pm25} µg/m³</div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-[#EF6268]/35 bg-[#0D1827] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowUpRight className="w-4 h-4 text-[#FCA5A9]" aria-hidden="true" />
                <h2 className="font-editorial text-lg font-semibold text-[#EDF4F8]">
                  Higher Pollution (More {activeLayer.toUpperCase()})
                </h2>
              </div>
              <span className="text-[11px] text-[#9BB0C5]">Click any place to inspect</span>
            </div>

            <ul className="divide-y divide-[#263A50]">
              {higherPlaces.map(({ place, value }) => (
                <li key={place.id} className="py-2.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleSelectComparison(place)}
                    className="text-left group"
                  >
                    <div className="text-sm font-medium text-[#EDF4F8] group-hover:text-[#45C6E8] transition-colors">
                      {place.name}
                    </div>
                    <div className="text-xs text-[#9BB0C5]">
                      {place.scope === "local_zone" ? "Local sector" : place.country} ·{" "}
                      {place.distanceKm} km · {place.category}
                    </div>
                  </button>
                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular text-base font-semibold text-[#FCA5A9]">
                      {value} <span className="text-[11px] font-normal">{metricUnit}</span>
                    </div>
                    {place.pm25 !== null && activeLayer === "aqi" && (
                      <div className="text-[11px] text-[#9BB0C5]">PM2.5 {place.pm25} µg/m³</div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
