import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Loader2 } from "lucide-react";
import type {
  LocationResult,
  PollutantId,
  StationObservation,
  ThermalComparisonPlace,
  ThermalGridPoint,
} from "../schemas/air-quality.ts";
import { getCategoryVisuals } from "../lib/aqi/naqi.ts";

export type MapLayerOption = "aqi" | "pm25" | "pm10" | "no2" | "o3";

interface InteractiveMapProps {
  location: LocationResult;
  stations: readonly StationObservation[];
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

function getMetricForLayer(
  station: StationObservation,
  layer: MapLayerOption,
): { value: number | null; unit: string; label: string } {
  if (layer === "aqi") {
    return {
      value: station.aqi,
      unit: "AQI",
      label: station.aqi !== null ? `${station.aqi}` : "N/A",
    };
  }
  const pid: PollutantId = layer;
  const found = station.pollutants.find((p) => p.id === pid);
  const val = found?.value ?? null;
  return {
    value: val,
    unit: found?.unit ?? "µg/m³",
    label: val !== null ? `${val}` : "N/A",
  };
}

function getThermalValue(
  pt: Pick<ThermalGridPoint, "aqi" | "pm25" | "pm10" | "no2" | "o3">,
  layer: MapLayerOption,
): number | null {
  switch (layer) {
    case "aqi":
      return pt.aqi;
    case "pm25":
      return pt.pm25;
    case "pm10":
      return pt.pm10;
    case "no2":
      return pt.no2;
    case "o3":
      return pt.o3;
  }
}

function normalizeThermalIntensity(val: number, layer: MapLayerOption): number {
  const maxByLayer: Record<MapLayerOption, number> = {
    aqi: 300,
    pm25: 140,
    pm10: 240,
    no2: 110,
    o3: 150,
  };
  return Math.max(0, Math.min(1, val / maxByLayer[layer]));
}

function interpolateThermalRgb(t: number): [number, number, number] {
  const stops: ReadonlyArray<{ at: number; rgb: [number, number, number] }> = [
    { at: 0.0, rgb: [41, 185, 154] }, // Emerald (Clean)
    { at: 0.25, rgb: [69, 198, 232] }, // Cyan (Satisfactory)
    { at: 0.5, rgb: [241, 172, 81] }, // Amber (Moderate)
    { at: 0.75, rgb: [249, 115, 22] }, // Thermal Orange (Poor)
    { at: 1.0, rgb: [239, 98, 104] }, // Crimson Hot (Very Poor/Severe)
  ];

  const clamped = Math.max(0, Math.min(1, t));
  for (let i = 0; i < stops.length - 1; i += 1) {
    const a = stops[i]!;
    const b = stops[i + 1]!;
    if (clamped >= a.at && clamped <= b.at) {
      const ratio = (clamped - a.at) / (b.at - a.at);
      return [
        Math.round(a.rgb[0] + (b.rgb[0] - a.rgb[0]) * ratio),
        Math.round(a.rgb[1] + (b.rgb[1] - a.rgb[1]) * ratio),
        Math.round(a.rgb[2] + (b.rgb[2] - a.rgb[2]) * ratio),
      ];
    }
  }
  return [239, 98, 104];
}

function colorForLayerValue(station: StationObservation, layer: MapLayerOption): string {
  if (layer === "aqi") {
    return getCategoryVisuals(station.category).hex;
  }
  const val = getMetricForLayer(station, layer).value;
  if (val === null) return "#9BB0C5";
  const [r, g, b] = interpolateThermalRgb(normalizeThermalIntensity(val, layer));
  return `rgb(${r}, ${g}, ${b})`;
}

function hexForThermalValue(val: number | null, layer: MapLayerOption): string {
  if (val === null) return "#9BB0C5";
  const [r, g, b] = interpolateThermalRgb(normalizeThermalIntensity(val, layer));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Builds a DOM element for a Leaflet station popup using safe `.textContent` assignments
 * so external station or provider strings can never inject HTML/script markup.
 */
export function buildStationPopupElement(
  station: StationObservation,
  layer: MapLayerOption,
  metric: { label: string; unit: string },
): HTMLElement {
  const root = document.createElement("div");
  root.style.fontFamily = "'Plus Jakarta Sans', sans-serif";
  root.style.minWidth = "190px";
  root.style.color = "#EDF4F8";

  const titleEl = document.createElement("div");
  titleEl.style.fontWeight = "600";
  titleEl.style.color = "#EDF4F8";
  titleEl.style.fontSize = "13px";
  titleEl.textContent = station.name;

  const sourceEl = document.createElement("div");
  sourceEl.style.color = "#A2B4C5";
  sourceEl.style.fontSize = "11px";
  sourceEl.style.marginTop = "2px";
  sourceEl.textContent = `${station.sourceName} · ${station.provenance}`;

  const metricRow = document.createElement("div");
  metricRow.style.marginTop = "6px";
  metricRow.style.fontSize = "12px";
  metricRow.style.color = "#EDF4F8";

  const layerLabel = document.createElement("strong");
  layerLabel.style.color = "#45C6E8";
  layerLabel.textContent = `${layer.toUpperCase()}: `;
  metricRow.appendChild(layerLabel);
  metricRow.appendChild(
    document.createTextNode(`${metric.label} ${metric.unit} · ${station.category}`),
  );

  const coordEl = document.createElement("div");
  coordEl.style.color = "#9BB0C5";
  coordEl.style.fontSize = "11px";
  coordEl.style.marginTop = "2px";
  coordEl.style.fontFamily = "'JetBrains Mono', monospace";
  coordEl.textContent = `${station.latitude.toFixed(4)}, ${station.longitude.toFixed(4)} (${station.distanceKm} km)`;

  root.appendChild(titleEl);
  root.appendChild(sourceEl);
  root.appendChild(metricRow);
  root.appendChild(coordEl);
  return root;
}

/**
 * Interactive dark-themed Leaflet geospatial map with a smooth IDW Thermal AQI concentration
 * overlay, regional city comparison pins, verified station beacons, and a cartographic
 * placeholder layer rendered while base tiles and telemetry are loading.
 */
export function InteractiveMap({
  location,
  stations,
  selectedStationId,
  onSelectStation,
  activeLayer,
  thermalPoints = [],
  comparisonPlaces = [],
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
  const thermalStateRef = useRef<{
    points: readonly ThermalGridPoint[];
    layer: MapLayerOption;
    enabled: boolean;
  }>({
    points: thermalPoints,
    layer: activeLayer,
    enabled: showThermal,
  });

  const [tileNotice, setTileNotice] = useState<string | null>(null);
  const [tilesLoading, setTilesLoading] = useState(true);

  const drawThermalCanvas = () => {
    const map = mapRef.current;
    const canvas = thermalCanvasRef.current;
    if (!map || !canvas) return;

    const size = map.getSize();
    if (size.x <= 0 || size.y <= 0) return;

    if (canvas.width !== size.x || canvas.height !== size.y) {
      canvas.width = size.x;
      canvas.height = size.y;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, size.x, size.y);

    const { points, layer, enabled } = thermalStateRef.current;
    if (!enabled || points.length === 0) return;

    const projected = points
      .map((pt) => {
        const val = getThermalValue(pt, layer);
        if (val === null) return null;
        const p = map.latLngToContainerPoint([pt.latitude, pt.longitude]);
        return {
          x: p.x,
          y: p.y,
          intensity: normalizeThermalIntensity(val, layer),
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    if (projected.length === 0) return;

    // Render onto downsampled buffer (~6px grid) and upscale smoothly for 60fps pan/zoom
    const step = 6;
    const w = Math.max(1, Math.ceil(size.x / step));
    const h = Math.max(1, Math.ceil(size.y / step));

    const offscreen = document.createElement("canvas");
    offscreen.width = w;
    offscreen.height = h;
    const octx = offscreen.getContext("2d");
    if (!octx) return;

    const imgData = octx.createImageData(w, h);
    const data = imgData.data;

    // Estimate characteristic pixel spacing between grid neighbors so plume blends naturally
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of projected) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    const spanPx = Math.max(80, Math.hypot(maxX - minX, maxY - minY));
    const cellRadius = Math.max(36, spanPx * 0.24);
    const smoothing = cellRadius * cellRadius * 0.55;
    const fadeDist = spanPx * 0.72;

    for (let gy = 0; gy < h; gy += 1) {
      const py = gy * step + step * 0.5;
      for (let gx = 0; gx < w; gx += 1) {
        const px = gx * step + step * 0.5;

        let weightSum = 0;
        let valSum = 0;
        let minDistSq = Infinity;

        for (let k = 0; k < projected.length; k += 1) {
          const pt = projected[k]!;
          const dx = px - pt.x;
          const dy = py - pt.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < minDistSq) minDistSq = d2;
          const wgt = 1 / (d2 + smoothing);
          weightSum += wgt;
          valSum += wgt * pt.intensity;
        }

        const minDist = Math.sqrt(minDistSq);
        const edgeFade = Math.max(0, Math.min(1, 1 - Math.max(0, minDist - cellRadius * 0.8) / fadeDist));
        if (edgeFade <= 0.02 || weightSum <= 0) continue;

        const intensity = valSum / weightSum;
        const [r, g, b] = interpolateThermalRgb(intensity);
        const idx = (gy * w + gx) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = Math.round(edgeFade * (92 + intensity * 68));
      }
    }

    octx.putImageData(imgData, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreen, 0, 0, size.x, size.y);
    ctx.restore();
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    let map: L.Map;
    try {
      map = L.map(el, {
        center: [location.latitude, location.longitude],
        zoom: compact ? 10 : 10,
        zoomControl: !compact,
        attributionControl: true,
      });
    } catch {
      setTilesLoading(false);
      return;
    }

    const darkCartoUrl = "/api/tiles/carto/{z}/{x}/{y}{r}.png";
    const osmUrl = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

    const cartoLayer = L.tileLayer(darkCartoUrl, {
      attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
      maxZoom: 19,
    });

    cartoLayer.on("loading", () => setTilesLoading(true));
    cartoLayer.on("load", () => setTilesLoading(false));

    let switchedToOsm = false;
    cartoLayer.on("tileerror", () => {
      if (!switchedToOsm) {
        switchedToOsm = true;
        setTileNotice("Using OpenStreetMap fallback tiles");
        map.removeLayer(cartoLayer);
        const osmLayer = L.tileLayer(osmUrl, {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        });
        osmLayer.on("load", () => setTilesLoading(false));
        osmLayer.addTo(map);
      } else {
        setTilesLoading(false);
      }
    });

    cartoLayer.addTo(map);

    const tileGraceTimer = window.setTimeout(() => setTilesLoading(false), 2600);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    map.on("move zoom resize viewreset", drawThermalCanvas);

    if (onCoordinateInspect) {
      map.on("click", (evt: L.LeafletMouseEvent) => {
        onCoordinateInspect(
          Math.round(evt.latlng.lat * 10000) / 10000,
          Math.round(evt.latlng.lng * 10000) / 10000,
        );
      });
    }

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            map.invalidateSize();
            drawThermalCanvas();
          })
        : null;
    observer?.observe(el);

    const t1 = window.setTimeout(() => {
      map.invalidateSize();
      drawThermalCanvas();
    }, 120);
    const t2 = window.setTimeout(() => {
      map.invalidateSize();
      drawThermalCanvas();
    }, 450);

    return () => {
      window.clearTimeout(tileGraceTimer);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer?.disconnect();
      map.off("move zoom resize viewreset", drawThermalCanvas);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // Initialize once; view and layers synchronize below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    thermalStateRef.current = {
      points: thermalPoints,
      layer: activeLayer,
      enabled: showThermal,
    };
    drawThermalCanvas();
  }, [thermalPoints, activeLayer, showThermal]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    map.setView([location.latitude, location.longitude], compact ? 9 : 10, { animate: false });
    group.clearLayers();

    // Active city center beacon
    L.circleMarker([location.latitude, location.longitude], {
      radius: 6.5,
      color: "#EDF4F8",
      weight: 2,
      fillColor: "#45C6E8",
      fillOpacity: 1,
    })
      .bindTooltip(`${location.name} (Active Center)`, { direction: "top" })
      .addTo(group);

    // Local & regional comparison markers showing places with lower vs higher AQI
    comparisonPlaces.forEach((place) => {
      const val = getThermalValue(place, activeLayer);
      const color = hexForThermalValue(val, activeLayer);
      const unit = activeLayer === "aqi" ? "AQI" : "µg/m³";
      const isLocal = place.scope === "local_zone";

      const ring = L.circleMarker([place.latitude, place.longitude], {
        radius: isLocal ? 6 : 7,
        color: "#080F1B",
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.9,
      });

      ring.bindTooltip(
        `${place.name}: ${val !== null ? `${val} ${unit}` : "—"} (${place.category})`,
        { direction: "top" },
      );

      if (onSelectComparisonPlace) {
        ring.on("click", () => onSelectComparisonPlace(place));
      }
      ring.addTo(group);
    });

    stations.forEach((station) => {
      const isSelected = station.id === selectedStationId;
      const color = colorForLayerValue(station, activeLayer);
      const metric = getMetricForLayer(station, activeLayer);

      // Subtle atmospheric aura ring
      L.circle([station.latitude, station.longitude], {
        radius: isSelected ? 2200 : 1400,
        color,
        weight: 1,
        opacity: 0.45,
        fillColor: color,
        fillOpacity: isSelected ? 0.24 : 0.12,
        interactive: false,
      }).addTo(group);

      const marker = L.circleMarker([station.latitude, station.longitude], {
        radius: isSelected ? 11 : 8.5,
        color: isSelected ? "#EDF4F8" : "#080F1B",
        weight: isSelected ? 2.5 : 1.75,
        fillColor: color,
        fillOpacity: 0.96,
      });

      marker.bindPopup(buildStationPopupElement(station, activeLayer, metric));
      marker.bindTooltip(`${station.name}: ${metric.label} ${metric.unit}`, { direction: "top" });
      marker.on("click", () => {
        onSelectStation(station.id);
      });
      marker.addTo(group);
    });

    map.invalidateSize();
    drawThermalCanvas();
  }, [
    location,
    stations,
    comparisonPlaces,
    selectedStationId,
    activeLayer,
    compact,
    onSelectStation,
    onSelectComparisonPlace,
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

      {/* Cartographic Placeholder Layer shown while base tiles or API telemetry are fetching */}
      <div
        data-testid="map-placeholder-layer"
        aria-hidden={!showPlaceholder}
        className={`pointer-events-none absolute inset-0 z-[450] transition-opacity duration-300 ${
          showPlaceholder ? "opacity-100" : "opacity-0"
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
                <path
                  d="M 64 0 L 0 0 0 64"
                  fill="none"
                  stroke="#182A3F"
                  strokeWidth="1"
                />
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
            <path
              d="M 110 110 Q 330 185 520 120 T 740 165"
              fill="none"
              stroke="#182A3F"
              strokeWidth="2"
            />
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
                ? `Loading map tiles & thermal AQI for ${location.name}...`
                : `Rendering map tiles for ${location.name}...`}
            </span>
          </div>
        </div>
      </div>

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
