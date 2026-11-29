import type { LocationResult } from "../../schemas/air-quality.ts";
import { CURATED_LOCATIONS } from "../../lib/aqi/locations.ts";
import { haversineKm } from "./cache.ts";

export function normalizeIpAddress(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("::ffff:")) {
    return trimmed.slice(7);
  }
  return trimmed;
}

export function isPublicRoutableIp(ip: string): boolean {
  if (!ip || ip === "unknown" || ip === "::1" || ip === "127.0.0.1") {
    return false;
  }
  if (
    ip.startsWith("10.") ||
    ip.startsWith("192.168.") ||
    ip.startsWith("169.254.") ||
    ip.startsWith("fc") ||
    ip.startsWith("fd") ||
    ip.startsWith("fe80:")
  ) {
    return false;
  }
  const m172 = /^172\.(\d+)\./.exec(ip);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return false;
  }
  return true;
}

/**
 * Resolves city/neighborhood search queries via Open-Meteo Geocoding API with
 * instant curated fallback if upstream geocoding is unreachable.
 *
 * @param query - User location query string.
 * @returns Ranked list of resolved locations with ISO country codes and timezones.
 */
export async function searchLocations(query: string): Promise<LocationResult[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    return [...CURATED_LOCATIONS];
  }

  const lower = trimmed.toLowerCase();
  const curatedMatches = CURATED_LOCATIONS.filter(
    (loc) =>
      loc.name.toLowerCase().includes(lower) ||
      (loc.admin1?.toLowerCase().includes(lower) ?? false) ||
      loc.country.toLowerCase().includes(lower),
  );

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      trimmed,
    )}&count=8&language=en&format=json`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{
          id?: number;
          name?: string;
          admin1?: string;
          country?: string;
          country_code?: string;
          latitude?: number;
          longitude?: number;
          timezone?: string;
        }>;
      };

      const apiLocations: LocationResult[] = (json.results ?? [])
        .filter(
          (r): r is Required<Pick<typeof r, "name" | "country_code" | "latitude" | "longitude">> & typeof r =>
            typeof r.name === "string" &&
            typeof r.country_code === "string" &&
            typeof r.latitude === "number" &&
            typeof r.longitude === "number",
        )
        .map((r, idx) => ({
          id: `om-${r.id ?? idx}-${r.latitude.toFixed(2)}`,
          name: r.name,
          admin1: r.admin1,
          country: r.country ?? r.country_code,
          countryCode: r.country_code.toUpperCase(),
          latitude: Math.round(r.latitude * 10000) / 10000,
          longitude: Math.round(r.longitude * 10000) / 10000,
          timezone: r.timezone ?? "UTC",
          source: "Open-Meteo Geocoding API (CC BY 4.0)",
        }));

      if (apiLocations.length > 0) {
        return apiLocations;
      }
    }
  } catch {
    // Fall through gracefully to curated matches
  }

  return curatedMatches.length > 0 ? curatedMatches : [...CURATED_LOCATIONS.slice(0, 4)];
}

/**
 * Resolves raw GPS/map coordinates into city, region, and ISO country metadata.
 *
 * @param latitude - Latitude (-90 to 90).
 * @param longitude - Longitude (-180 to 180).
 * @returns Resolved LocationResult.
 */
export async function reverseGeocode(
  latitude: number,
  longitude: number,
): Promise<LocationResult> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=jsonv2&accept-language=en`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "BreatheWise/1.0 (urban-air-quality-research)",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        address?: {
          city?: string;
          town?: string;
          village?: string;
          suburb?: string;
          state?: string;
          country?: string;
          country_code?: string;
        };
      };
      const addr = json.address;
      if (addr && addr.country_code) {
        const name =
          addr.city ?? addr.town ?? addr.village ?? addr.suburb ?? "Selected Coordinates";
        return {
          id: `geo-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
          name,
          admin1: addr.state,
          country: addr.country ?? addr.country_code.toUpperCase(),
          countryCode: addr.country_code.toUpperCase(),
          latitude: Math.round(latitude * 10000) / 10000,
          longitude: Math.round(longitude * 10000) / 10000,
          timezone: "UTC",
          source: "OpenStreetMap Nominatim Reverse Geocode",
        };
      }
    }
  } catch {
    // Fallback to nearest curated preset or coordinate label
  }

  let nearest = CURATED_LOCATIONS[0]!;
  let minKm = Number.POSITIVE_INFINITY;
  for (const preset of CURATED_LOCATIONS) {
    const d = haversineKm(latitude, longitude, preset.latitude, preset.longitude);
    if (d < minKm) {
      minKm = d;
      nearest = preset;
    }
  }

  if (minKm < 80) {
    return {
      ...nearest,
      id: `near-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
      latitude: Math.round(latitude * 10000) / 10000,
      longitude: Math.round(longitude * 10000) / 10000,
    };
  }

  return {
    id: `coord-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
    name: `Location (${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°)`,
    country: "Global",
    countryCode: "XX",
    latitude: Math.round(latitude * 10000) / 10000,
    longitude: Math.round(longitude * 10000) / 10000,
    timezone: "UTC",
    source: "Coordinate Resolution",
  };
}

/**
 * Automatically resolves an approximate city from a public client IP address
 * when browser GPS geolocation is blocked or unavailable in an embedded frame.
 *
 * @param rawIp - Public IP address of the client request.
 * @returns Status of detection and approximate LocationResult if detected.
 */
export async function detectApproximateLocation(rawIp: string): Promise<{
  detected: boolean;
  location: LocationResult | null;
  reason?: string;
}> {
  const ip = normalizeIpAddress(rawIp);
  if (!isPublicRoutableIp(ip)) {
    return {
      detected: false,
      location: null,
      reason: "local_or_private_network",
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        city?: string;
        region?: string;
        country?: string;
        country_code?: string;
        latitude?: string;
        longitude?: string;
        timezone?: string;
      };
      const lat = Number(json.latitude);
      const lon = Number(json.longitude);
      if (json.city && json.country_code && Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          detected: true,
          location: {
            id: `ip-${lat.toFixed(2)}-${lon.toFixed(2)}`,
            name: json.city,
            admin1: json.region || undefined,
            country: json.country ?? json.country_code,
            countryCode: json.country_code.toUpperCase(),
            latitude: Math.round(lat * 10000) / 10000,
            longitude: Math.round(lon * 10000) / 10000,
            timezone: json.timezone || "UTC",
            source: "Approximate Network Location",
          },
        };
      }
    }
  } catch {
    // Fall through to secondary IP provider
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        success?: boolean;
        city?: string;
        region?: string;
        country?: string;
        country_code?: string;
        latitude?: number;
        longitude?: number;
        timezone?: { id?: string };
      };
      if (
        json.success &&
        json.city &&
        json.country_code &&
        typeof json.latitude === "number" &&
        typeof json.longitude === "number"
      ) {
        return {
          detected: true,
          location: {
            id: `ip-${json.latitude.toFixed(2)}-${json.longitude.toFixed(2)}`,
            name: json.city,
            admin1: json.region || undefined,
            country: json.country ?? json.country_code,
            countryCode: json.country_code.toUpperCase(),
            latitude: Math.round(json.latitude * 10000) / 10000,
            longitude: Math.round(json.longitude * 10000) / 10000,
            timezone: json.timezone?.id || "UTC",
            source: "Approximate Network Location",
          },
        };
      }
    }
  } catch {
    // Ignore errors and return undetected cleanly
  }

  return {
    detected: false,
    location: null,
  };
}
