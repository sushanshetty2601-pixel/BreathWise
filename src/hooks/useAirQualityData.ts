import { useCallback, useEffect, useState } from "react";
import type {
  AirQualityBundle,
  ApiErrorType,
  DataState,
  LocationResult,
  ProviderStatusItem,
  ThermalMapResponse,
} from "../schemas/air-quality.ts";
import {
  ApiClientError,
  fetchAirQuality,
  fetchProviderStatuses,
  fetchThermalMap,
} from "../lib/api-client.ts";

export interface AirQualityFetchError {
  kind: ApiErrorType;
  message: string;
  providerStatuses: ProviderStatusItem[];
}

/**
 * Encapsulates air quality bundle telemetry fetching, thermal map fetching,
 * retry nonce coordination, and error status tracking.
 */
export function useAirQualityData(
  location: LocationResult,
  onTimezoneResolved?: (tz: string) => void,
) {
  const [bundle, setBundle] = useState<AirQualityBundle | null>(null);
  const [thermalMap, setThermalMap] = useState<ThermalMapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AirQualityFetchError | null>(null);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const refresh = useCallback(() => {
    setRefreshNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setFetchError(null);

    fetchAirQuality(location, controller.signal)
      .then((data) => {
        if (cancelled) return;
        setBundle(data);
        setSelectedStationId(data.stations[0]?.id ?? null);
        // Notify parent if timezone resolved from upstream weather differs
        if (
          data.location.timezone &&
          data.location.timezone !== "auto" &&
          data.location.timezone !== location.timezone
        ) {
          onTimezoneResolved?.(data.location.timezone);
        }
        setLoading(false);
      })
      .catch(async (err: unknown) => {
        if (cancelled) return;
        if ((err as Error).name === "AbortError") return;
        if (err instanceof ApiClientError) {
          let statuses = err.providerStatuses;
          if (statuses.length === 0 && err.errorType === "upstream_provider_error") {
            try {
              statuses = await fetchProviderStatuses(controller.signal);
            } catch {
              // ignore secondary status fetch failure
            }
          }
          if (cancelled) return;
          setFetchError({
            kind: err.errorType,
            message: err.message,
            providerStatuses: statuses,
          });
        } else {
          setFetchError({
            kind: "network_unavailable",
            message: "Unable to connect to air quality telemetry services.",
            providerStatuses: [],
          });
        }
        setLoading(false);
      });

    fetchThermalMap(location, controller.signal)
      .then((thermal) => {
        if (cancelled) return;
        setThermalMap(thermal);
      })
      .catch(() => {
        // Non-blocking: thermal map gracefully falls back to base map + verified stations
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [location, refreshNonce, onTimezoneResolved]);

  const effectiveDataState: DataState = loading
    ? "loading"
    : fetchError || !bundle
      ? "error"
      : bundle.dataState;

  return {
    bundle,
    thermalMap,
    loading,
    fetchError,
    selectedStationId,
    setSelectedStationId,
    effectiveDataState,
    refresh,
  };
}
