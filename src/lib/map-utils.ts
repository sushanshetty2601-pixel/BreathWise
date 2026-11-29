import type {
  PollutantId,
  StationObservation,
  ThermalComparisonPlace,
  ThermalGridPoint,
} from "../schemas/air-quality.ts";
import { getCategoryVisuals } from "./aqi/naqi.ts";

export type MapLayerOption = "aqi" | "pm25" | "pm10" | "no2" | "o3";

export interface LayerOptionItem {
  id: MapLayerOption;
  label: string;
  unit: string;
}

export const LAYER_OPTIONS: readonly LayerOptionItem[] = [
  { id: "aqi", label: "Composite AQI", unit: "Index" },
  { id: "pm25", label: "PM2.5 (Fine)", unit: "µg/m³" },
  { id: "pm10", label: "PM10 (Coarse)", unit: "µg/m³" },
  { id: "no2", label: "Nitrogen Dioxide (NO₂)", unit: "µg/m³" },
  { id: "o3", label: "Ozone (O₃)", unit: "µg/m³" },
] as const;

export function getMetricForLayer(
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

export function getThermalValue(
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
    default:
      return null;
  }
}

export function normalizeThermalIntensity(val: number, layer: MapLayerOption): number {
  const maxByLayer: Record<MapLayerOption, number> = {
    aqi: 300,
    pm25: 140,
    pm10: 240,
    no2: 110,
    o3: 150,
  };
  return Math.max(0, Math.min(1, val / maxByLayer[layer]));
}

export function interpolateThermalRgb(t: number): [number, number, number] {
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

export function colorForLayerValue(station: StationObservation, layer: MapLayerOption): string {
  if (layer === "aqi") {
    return getCategoryVisuals(station.category).hex;
  }
  const val = getMetricForLayer(station, layer).value;
  if (val === null) return "#9BB0C5";
  const [r, g, b] = interpolateThermalRgb(normalizeThermalIntensity(val, layer));
  return `rgb(${r}, ${g}, ${b})`;
}

export function hexForThermalValue(val: number | null, layer: MapLayerOption): string {
  if (val === null) return "#9BB0C5";
  const [r, g, b] = interpolateThermalRgb(normalizeThermalIntensity(val, layer));
  return `rgb(${r}, ${g}, ${b})`;
}

export function metricFromPlace(place: ThermalComparisonPlace, layer: MapLayerOption): number | null {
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
    default:
      return null;
  }
}

export interface ComparisonSliceItem {
  place: ThermalComparisonPlace;
  value: number;
}

export function computeComparisonSlices(
  comparisons: readonly ThermalComparisonPlace[],
  activeLayer: MapLayerOption,
): { cleanerPlaces: ComparisonSliceItem[]; higherPlaces: ComparisonSliceItem[] } {
  const withMetric = comparisons
    .map((place) => ({
      place,
      value: metricFromPlace(place, activeLayer),
    }))
    .filter((item): item is ComparisonSliceItem => item.value !== null)
    .sort((a, b) => a.value - b.value);

  const cleaner = withMetric.slice(0, 4);
  const higherPool = withMetric.length > 4 ? withMetric.slice(cleaner.length) : withMetric.slice(1);
  const higher = [...higherPool].reverse().slice(0, 4);
  return { cleanerPlaces: cleaner, higherPlaces: higher };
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
