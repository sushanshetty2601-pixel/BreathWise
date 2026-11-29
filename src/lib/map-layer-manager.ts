import L from "leaflet";
import type {
  LocationResult,
  StationObservation,
  ThermalComparisonPlace,
} from "../schemas/air-quality.ts";
import {
  buildStationPopupElement,
  colorForLayerValue,
  getMetricForLayer,
  getThermalValue,
  hexForThermalValue,
  type MapLayerOption,
} from "./map-utils.ts";

export interface CreateMapInstanceOptions {
  container: HTMLElement;
  location: LocationResult;
  compact: boolean;
  onLoading: () => void;
  onLoad: () => void;
  onTileNotice: (notice: string) => void;
  onMoveZoom: () => void;
  onCoordinateInspect?: (lat: number, lon: number) => void;
}

export function createLeafletMapInstance(options: CreateMapInstanceOptions): {
  map: L.Map | null;
  group: L.LayerGroup | null;
  cleanup: () => void;
} {
  const {
    container,
    location,
    compact,
    onLoading,
    onLoad,
    onTileNotice,
    onMoveZoom,
    onCoordinateInspect,
  } = options;

  let map: L.Map;
  try {
    map = L.map(container, {
      center: [location.latitude, location.longitude],
      zoom: compact ? 10 : 10,
      zoomControl: !compact,
      attributionControl: true,
    });
  } catch {
    onLoad();
    return { map: null, group: null, cleanup: () => {} };
  }

  const darkCartoUrl = "/api/tiles/carto/{z}/{x}/{y}{r}.png";
  const osmUrl = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

  const cartoLayer = L.tileLayer(darkCartoUrl, {
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    maxZoom: 19,
  });

  cartoLayer.on("loading", onLoading);
  cartoLayer.on("load", onLoad);

  let switchedToOsm = false;
  let fallbackOsmLayer: L.TileLayer | null = null;

  const onTileError = () => {
    if (!switchedToOsm) {
      switchedToOsm = true;
      onTileNotice("Using OpenStreetMap fallback tiles");
      map.removeLayer(cartoLayer);
      fallbackOsmLayer = L.tileLayer(osmUrl, {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      });
      fallbackOsmLayer.on("load", onLoad);
      fallbackOsmLayer.addTo(map);
    } else {
      onLoad();
    }
  };
  cartoLayer.on("tileerror", onTileError);
  cartoLayer.addTo(map);

  const tileGraceTimer = window.setTimeout(onLoad, 2600);
  const group = L.layerGroup().addTo(map);

  map.on("move zoom resize viewreset", onMoveZoom);

  const onMapClick = (evt: L.LeafletMouseEvent) => {
    onCoordinateInspect?.(
      Math.round(evt.latlng.lat * 10000) / 10000,
      Math.round(evt.latlng.lng * 10000) / 10000,
    );
  };
  if (onCoordinateInspect) {
    map.on("click", onMapClick);
  }

  const observer =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => {
          map.invalidateSize();
          onMoveZoom();
        })
      : null;
  observer?.observe(container);

  const t1 = window.setTimeout(() => {
    map.invalidateSize();
    onMoveZoom();
  }, 120);
  const t2 = window.setTimeout(() => {
    map.invalidateSize();
    onMoveZoom();
  }, 450);

  const cleanup = () => {
    window.clearTimeout(tileGraceTimer);
    window.clearTimeout(t1);
    window.clearTimeout(t2);
    observer?.disconnect();
    cartoLayer.off("loading", onLoading);
    cartoLayer.off("load", onLoad);
    cartoLayer.off("tileerror", onTileError);
    fallbackOsmLayer?.off("load", onLoad);
    map.off("move zoom resize viewreset", onMoveZoom);
    if (onCoordinateInspect) {
      map.off("click", onMapClick);
    }
    map.remove();
  };

  return { map, group, cleanup };
}

export function syncMapMarkers(
  map: L.Map,
  group: L.LayerGroup,
  location: LocationResult,
  stations: readonly StationObservation[],
  comparisonPlaces: readonly ThermalComparisonPlace[],
  selectedStationId: string | null,
  activeLayer: MapLayerOption,
  compact: boolean,
  onSelectStation: (id: string) => void,
  onSelectComparisonPlace?: (place: ThermalComparisonPlace) => void,
): () => void {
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

  // Local & regional comparison markers
  for (const place of comparisonPlaces) {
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
  }

  for (const station of stations) {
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
  }

  return () => {
    group.eachLayer((layer) => {
      layer.off();
    });
    group.clearLayers();
  };
}
