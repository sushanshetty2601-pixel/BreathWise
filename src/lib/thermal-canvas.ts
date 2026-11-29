import type L from "leaflet";
import type { ThermalGridPoint } from "../schemas/air-quality.ts";
import {
  getThermalValue,
  interpolateThermalRgb,
  type MapLayerOption,
  normalizeThermalIntensity,
} from "./map-utils.ts";

export interface ThermalCanvasState {
  points: readonly ThermalGridPoint[];
  layer: MapLayerOption;
  enabled: boolean;
}

export function drawThermalPlumeCanvas(
  map: L.Map,
  canvas: HTMLCanvasElement,
  state: ThermalCanvasState,
): void {
  const size = map.getSize();
  if (size.x <= 0 || size.y <= 0) return;

  if (canvas.width !== size.x || canvas.height !== size.y) {
    canvas.width = size.x;
    canvas.height = size.y;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, size.x, size.y);

  const { points, layer, enabled } = state;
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
    for (let gx = 0; gx < w; gx += 1) {
      const px = gx * step + step * 0.5;
      const py = gy * step + step * 0.5;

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
      const edgeFade = Math.max(
        0,
        Math.min(1, 1 - Math.max(0, minDist - cellRadius * 0.8) / fadeDist),
      );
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
}
