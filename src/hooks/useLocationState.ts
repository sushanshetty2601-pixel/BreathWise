import { useCallback, useEffect, useState } from "react";
import type { LocationResult } from "../schemas/air-quality.ts";
import { CURATED_LOCATIONS } from "../lib/aqi/locations.ts";
import {
  fetchAutoDetectedLocation,
  fetchReverseLocation,
} from "../lib/api-client.ts";

function readStoredLocation(): { location: LocationResult; hasSaved: boolean } {
  try {
    const raw = window.localStorage.getItem("bw_location");
    if (raw) {
      const parsed = JSON.parse(raw) as LocationResult;
      if (parsed && typeof parsed.latitude === "number" && typeof parsed.longitude === "number") {
        return { location: parsed, hasSaved: true };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { location: CURATED_LOCATIONS[0]!, hasSaved: false };
}

/**
 * Manages observatory active location, persistence in localStorage,
 * and seamless first-visit GPS/IP approximate detection without intrusive prompts.
 */
export function useLocationState() {
  const [initialState] = useState(readStoredLocation);
  const [location, setLocation] = useState<LocationResult>(initialState.location);
  const [userPickedLocation, setUserPickedLocation] = useState(initialState.hasSaved);

  const handleSelectLocation = useCallback((nextLoc: LocationResult) => {
    setUserPickedLocation(true);
    setLocation(nextLoc);
  }, []);

  const resetLocation = useCallback(() => {
    setUserPickedLocation(false);
    setLocation(CURATED_LOCATIONS[0]!);
    try {
      window.localStorage.removeItem("bw_location");
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!userPickedLocation) return;
    try {
      window.localStorage.setItem("bw_location", JSON.stringify(location));
    } catch {
      // ignore storage errors
    }
  }, [location, userPickedLocation]);

  // Automatic first-visit location detection without intrusive permission dead-ends
  useEffect(() => {
    if (initialState.hasSaved) return;
    const controller = new AbortController();
    let cancelled = false;

    const tryAutoDetect = async () => {
      try {
        if ("permissions" in navigator && "geolocation" in navigator) {
          const perm = await navigator.permissions.query({ name: "geolocation" });
          if (perm.state === "granted") {
            const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: false,
                timeout: 6000,
                maximumAge: 300000,
              });
            });
            if (!cancelled) {
              const resolved = await fetchReverseLocation(
                pos.coords.latitude,
                pos.coords.longitude,
                controller.signal,
              );
              if (!cancelled) {
                setLocation(resolved);
                return;
              }
            }
          }
        }
      } catch {
        // Silent fallthrough to IP network lookup
      }

      try {
        const auto = await fetchAutoDetectedLocation(controller.signal);
        if (!cancelled && auto.detected && auto.location) {
          setLocation(auto.location);
        }
      } catch {
        // Retain curated default cleanly if network lookup is unavailable
      }
    };

    void tryAutoDetect();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [initialState.hasSaved]);

  return {
    location,
    setLocation,
    userPickedLocation,
    handleSelectLocation,
    resetLocation,
  };
}
