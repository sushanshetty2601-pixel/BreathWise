import { useEffect, useRef, useState } from "react";
import type { LocationResult } from "../schemas/air-quality.ts";
import {
  fetchAutoDetectedLocation,
  fetchLocationSearch,
  fetchReverseLocation,
} from "../lib/api-client.ts";

interface UseLocationPickerOptions {
  onSelectLocation: (loc: LocationResult) => void;
}

/**
 * Hook managing location picker dialog state, debounced remote search,
 * and GPS / IP geolocation fallback sequence.
 */
export function useLocationPicker({ onSelectLocation }: UseLocationPickerOptions) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LocationResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      fetchLocationSearch(trimmed, controller.signal)
        .then((items) => {
          setResults(items);
          setSearching(false);
        })
        .catch((err) => {
          if ((err as Error).name !== "AbortError") {
            setResults([]);
            setSearching(false);
          }
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const fallbackToNetworkLocation = async (gpsErrorCode?: number) => {
    try {
      const auto = await fetchAutoDetectedLocation();
      if (auto.detected && auto.location) {
        onSelectLocation(auto.location);
        setGeoMessage(
          `Exact browser GPS was unavailable; detected approximate city (${auto.location.name}) from your network.`,
        );
        return;
      }
    } catch {
      // Ignore network lookup errors and report actionable GPS guidance
    }

    if (gpsErrorCode === 1) {
      setGeoMessage(
        "Browser or preview frame blocked GPS access. Enable Location in your browser site settings or search your city below.",
      );
    } else if (gpsErrorCode === 3) {
      setGeoMessage("Location request timed out. Retry or search your city below.");
    } else {
      setGeoMessage("Device GPS is unavailable here. Search or choose a city below.");
    }
  };

  const handleUseMyLocation = () => {
    setGeoMessage("Detecting location...");
    if (!("geolocation" in navigator)) {
      void fallbackToNetworkLocation();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const resolved = await fetchReverseLocation(pos.coords.latitude, pos.coords.longitude);
          onSelectLocation(resolved);
          setGeoMessage(null);
          setSearchOpen(false);
        } catch {
          void fallbackToNetworkLocation();
        }
      },
      (err) => {
        void fallbackToNetworkLocation(err.code);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );
  };

  return {
    searchOpen,
    setSearchOpen,
    query,
    setQuery,
    results,
    searching,
    geoMessage,
    pickerRef,
    handleUseMyLocation,
  };
}
