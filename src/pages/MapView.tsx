import { useMemo, useState } from "react";
import type {
  AirQualityBundle,
  LocationResult,
  StationObservation,
  ThermalComparisonPlace,
  ThermalGridPoint,
  ThermalMapResponse,
} from "../schemas/air-quality.ts";
import { InteractiveMap } from "../components/InteractiveMap.tsx";
import { computeComparisonSlices, type MapLayerOption } from "../lib/map-utils.ts";
import { MapLayerSidebar } from "../components/map/MapLayerSidebar.tsx";
import { MapStationInspector } from "../components/map/MapStationInspector.tsx";
import { MapComparisonSection } from "../components/map/MapComparisonSection.tsx";
import { MapLocationHeader } from "../components/map/MapLocationHeader.tsx";

interface MapViewProps {
  bundle: AirQualityBundle | null;
  thermalMap?: ThermalMapResponse | null;
  activeLocation: LocationResult;
  isLoading?: boolean;
  selectedStationId: string | null;
  onSelectStation: (stationId: string) => void;
  onSelectLocation: (location: LocationResult) => void;
}

const EMPTY_STATIONS: readonly StationObservation[] = Object.freeze([]);
const EMPTY_COMPARISONS: readonly ThermalComparisonPlace[] = Object.freeze([]);
const EMPTY_GRID_POINTS: readonly ThermalGridPoint[] = Object.freeze([]);

/**
 * Thermal Mission Control Air Quality Map (`/map`).
 * Visualizes live spatial dispersion plumes (Copernicus CAMS IDW surface)
 * alongside verified ground stations and comparative regional cities that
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
  const stations = bundle?.stations ?? EMPTY_STATIONS;
  const selectedStation =
    stations.find((s) => s.id === selectedStationId) ?? stations[0] ?? null;
  const comparisons = thermalMap?.comparisons ?? EMPTY_COMPARISONS;
  const gridPoints = thermalMap?.gridPoints ?? EMPTY_GRID_POINTS;

  const { cleanerPlaces, higherPlaces } = useMemo(
    () => computeComparisonSlices(comparisons, activeLayer),
    [comparisons, activeLayer],
  );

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
      <MapLocationHeader
        mapLocation={mapLocation}
        onSelectLocation={onSelectLocation}
        drawerOpen={drawerOpen}
        selectedStation={selectedStation}
        onOpenDrawer={() => setDrawerOpen(true)}
      />

      {/* Mission Control Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <MapLayerSidebar
          showThermal={showThermal}
          setShowThermal={setShowThermal}
          activeLayer={activeLayer}
          setActiveLayer={setActiveLayer}
          inspectedCoord={inspectedCoord}
          onFetchAtCoord={handleFetchAtCoord}
          stations={stations}
          selectedStation={selectedStation}
          onSelectStation={(id) => {
            onSelectStation(id);
            setDrawerOpen(true);
          }}
        />

        {/* Primary Geospatial Viewport */}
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
            thermalPoints={gridPoints}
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
          <MapStationInspector
            station={selectedStation}
            onClose={() => setDrawerOpen(false)}
          />
        )}
      </div>

      {/* Regional & Local "Less vs More AQI" Comparison */}
      {comparisons.length > 0 && (
        <MapComparisonSection
          activeLayer={activeLayer}
          cleanerPlaces={cleanerPlaces}
          higherPlaces={higherPlaces}
          metricUnit={metricUnit}
          onSelectPlace={handleSelectComparison}
        />
      )}
    </div>
  );
}
