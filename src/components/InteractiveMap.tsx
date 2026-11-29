import { useCallback, useEffect, useRef, useState } from "react";
import type L from "leaflet";
import { Loader2 } from "lucide-react";
import type {
  LocationResult,
  StationObservation,
  ThermalComparisonPlace,
  ThermalGridPoint,
} from "../schemas/air-quality.ts";
import { type MapLayerOption } from "../lib/map-utils.ts";
import { drawThermalPlumeCanvas } from "../lib/thermal-canvas.ts";
import { createLeafletMapInstance, syncMapMarkers } from "../lib/map-layer-manager.ts";

export type { MapLayerOption };

interface InteractiveMapProps {
  location: LocationResult;
  stations?: readonly StationObservation[];
  selectedStationId: string | null;
  onSelectStation: (stationId: string) => void;
  activeLayer: MapLayerOption;
  thermalPoints?: readonly ThermalGridPoint[];
  comparisonPlaces?: readonly ThermalComparisonPlace[];
  showThermal?: boolean;
  onSelectComparisonPlace?: (place: ThermalComparisonPlace) => void;
  onCoordinateInspect?: (lat: number, lon: number) => void;
  heightClassName?: string;
  compact?: boolean;
  isDataLoading?: boolean;
  emptyNotice?: string | null;
}

const EMPTY_STATIONS: readonly StationObservation[] = Object.freeze([]);
const EMPTY_THERMAL_POINTS: readonly ThermalGridPoint[] = Object.freeze([]);
const EMPTY_COMPARISONS: readonly ThermalComparisonPlace[] = Object.freeze([]);

function MapPlaceholder({
  show,
  isDataLoading,
  cityName,
}: {
  show: boolean;
  isDataLoading: boolean;
  cityName: string;
}) {
  return (
    <div
      data-testid="map-placeholder-layer"
      aria-hidden={!show}
      className={`pointer-events-none absolute inset-0 z-[450] transition-opacity duration-300 ${
        show ? "opacity-100" : "opacity-0"
      }`}
    >
      <div className="relative w-full h-full bg-[#080F1B]/88 backdrop-blur-[2px] overflow-hidden flex items-center justify-center">
        <svg
          viewBox="0 0 800 480"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full opacity-55"
          aria-hidden="true"
        >
          <defs>
            <pattern id="map-graticule" width="64" height="64" patternUnits="userSpaceOnUse">
              <path d="M 64 0 L 0 0 0 64" fill="none" stroke="#182A3F" strokeWidth="1" />
            </pattern>
            <radialGradient id="map-scan-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#45C6E8" stopOpacity="0.24" />
              <stop offset="55%" stopColor="#29B99A" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#080F1B" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="800" height="480" fill="url(#map-graticule)" />
          <path
            d="M 40 320 Q 210 260 390 300 T 760 220"
            fill="none"
            stroke="#263A50"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <path d="M 110 110 Q 330 185 520 120 T 740 165" fill="none" stroke="#182A3F" strokeWidth="2" />
          <circle cx="400" cy="240" r="150" fill="url(#map-scan-glow)" />
          <circle
            cx="400"
            cy="240"
            r="95"
            fill="none"
            stroke="#45C6E8"
            strokeOpacity="0.3"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <circle cx="400" cy="240" r="5" fill="#45C6E8" />
        </svg>

        <div className="relative z-10 inline-flex items-center gap-2.5 px-4 py-2 rounded-lg border border-[#263A50] bg-[#122136]/95 text-xs text-[#EDF4F8] shadow-lg">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#45C6E8]" aria-hidden="true" />
          <span>
            {isDataLoading
              ? `Loading map tiles & thermal AQI for ${cityName}...`
              : `Rendering map tiles for ${cityName}...`}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive dark-themed Leaflet geospatial map with a smooth IDW Thermal AQI concentration
 * overlay, regional city comparison pins, verified station beacons, and a cartographic
 * placeholder layer rendered while base tiles and telemetry are loading.
 */
export function InteractiveMap({
  location,
  stations = EMPTY_STATIONS,
  selectedStationId,
  onSelectStation,
  activeLayer,
  thermalPoints = EMPTY_THERMAL_POINTS,
  comparisonPlaces = EMPTY_COMPARISONS,
  showThermal = true,
  onSelectComparisonPlace,
  onCoordinateInspect,
  heightClassName = "h-[480px] min-h-[380px]",
  compact = false,
  isDataLoading = false,
  emptyNotice = null,
}: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const thermalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const thermalStateRef = useRef({
    points: thermalPoints,
    layer: activeLayer,
    enabled: showThermal,
  });

  const [tileNotice, setTileNotice] = useState<string | null>(null);
  const [tilesLoading, setTilesLoading] = useState(true);

  const initPropsRef = useRef({ location, compact, onCoordinateInspect });

  const drawThermalCanvas = useCallback(() => {
    const map = mapRef.current;
    const canvas = thermalCanvasRef.current;
    if (!map || !canvas) return;
    drawThermalPlumeCanvas(map, canvas, thermalStateRef.current);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const { location: initLocation, compact: initCompact, onCoordinateInspect: initInspect } =
      initPropsRef.current;

    const instance = createLeafletMapInstance({
      container: el,
      location: initLocation,
      compact: initCompact,
      onLoading: () => setTilesLoading(true),
      onLoad: () => setTilesLoading(false),
      onTileNotice: setTileNotice,
      onMoveZoom: drawThermalCanvas,
      onCoordinateInspect: initInspect,
    });

    if (!instance.map || !instance.group) {
      return instance.cleanup;
    }

    mapRef.current = instance.map;
    layerGroupRef.current = instance.group;

    return () => {
      instance.cleanup();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [drawThermalCanvas]);

  useEffect(() => {
    thermalStateRef.current = {
      points: thermalPoints,
      layer: activeLayer,
      enabled: showThermal,
    };
    drawThermalCanvas();
  }, [thermalPoints, activeLayer, showThermal, drawThermalCanvas]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    const cleanup = syncMapMarkers(
      map,
      group,
      location,
      stations,
      comparisonPlaces,
      selectedStationId,
      activeLayer,
      compact,
      onSelectStation,
      onSelectComparisonPlace,
    );

    map.invalidateSize();
    drawThermalCanvas();

    return cleanup;
  }, [
    location,
    stations,
    comparisonPlaces,
    selectedStationId,
    activeLayer,
    compact,
    onSelectStation,
    onSelectComparisonPlace,
    drawThermalCanvas,
  ]);

  const showPlaceholder = tilesLoading || isDataLoading;

  return (
    <div className="relative w-full border border-[#263A50] rounded-xl overflow-hidden bg-[#0D1827]">
      <div className={`relative w-full ${heightClassName}`}>
        <div
          ref={containerRef}
          className="w-full h-full"
          role="region"
          aria-label={`Interactive thermal air quality map centered on ${location.name}`}
        />

        {/* Real-time IDW Thermal AQI concentration canvas overlay */}
        <canvas
          ref={thermalCanvasRef}
          data-testid="map-thermal-canvas"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[350] w-full h-full"
        />
      </div>

      {/* Cartographic Placeholder Layer */}
      <MapPlaceholder
        show={showPlaceholder}
        isDataLoading={isDataLoading}
        cityName={location.name}
      />

      {/* Thermal AQI Gradient Key Overlay */}
      {!showPlaceholder && showThermal && thermalPoints.length > 0 && (
        <div
          aria-label="Thermal AQI gradient scale"
          className="pointer-events-none absolute bottom-10 left-3 z-[400] rounded-lg border border-[#263A50] bg-[#080F1B]/88 backdrop-blur-md px-3 py-2 text-[11px] text-[#EDF4F8] space-y-1"
        >
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#6EE7CB] font-medium">Less (Cleaner)</span>
            <span className="text-[#FCA5A9] font-medium">More (Polluted)</span>
          </div>
          <div
            className="h-2 w-44 rounded-full"
            style={{
              background:
                "linear-gradient(90deg, #29B99A 0%, #45C6E8 25%, #F1AC51 50%, #F97316 75%, #EF6268 100%)",
            }}
          />
        </div>
      )}

      {!showPlaceholder && stations.length === 0 && thermalPoints.length === 0 && emptyNotice && (
        <div className="pointer-events-none absolute top-3 left-3 right-3 sm:right-auto sm:max-w-md z-[400] rounded-lg border border-[#263A50] bg-[#080F1B]/85 backdrop-blur-md px-3.5 py-2.5 text-xs text-[#A2B4C5]">
          {emptyNotice}
        </div>
      )}

      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[#0D1827] border-t border-[#263A50] text-xs text-[#A2B4C5]">
          <span className="font-mono-tabular">
            {location.name} ·{" "}
            {showThermal && thermalPoints.length > 0
              ? `Live Thermal Surface (${thermalPoints.length} CAMS points)`
              : "Base Layer"}{" "}
            · {stations.length} {stations.length === 1 ? "station" : "stations"}
          </span>
          <span className="text-[11px] text-[#9BB0C5]">
            {tileNotice ??
              "Layer: " +
                activeLayer.toUpperCase() +
                (onCoordinateInspect ? " · Click map to inspect any point" : "")}
          </span>
        </div>
      )}
    </div>
  );
}
