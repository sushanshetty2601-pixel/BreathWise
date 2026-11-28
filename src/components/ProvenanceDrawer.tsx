import { ExternalLink, X } from "lucide-react";
import type { AirQualityBundle, ProviderStatusItem } from "../schemas/air-quality.ts";
import { ProviderStatusPanel } from "./ProviderStatusPanel.tsx";

interface ProvenanceDrawerProps {
  open: boolean;
  onClose: () => void;
  bundle: AirQualityBundle | null;
  fallbackProviderStatuses?: readonly ProviderStatusItem[];
}

/**
 * Dark Earth Observatory provenance drawer displaying per-provider health diagnostics,
 * upstream feeds, attribution obligations, and scientific guardrails.
 */
export function ProvenanceDrawer({
  open,
  onClose,
  bundle,
  fallbackProviderStatuses = [],
}: ProvenanceDrawerProps) {
  if (!open) return null;

  const statuses =
    bundle?.providerStatuses && bundle.providerStatuses.length > 0
      ? bundle.providerStatuses
      : fallbackProviderStatuses;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#080F1B]/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="provenance-title"
    >
      <div className="w-full max-w-lg bg-[#0D1827] h-full border-l border-[#263A50] flex flex-col overflow-hidden text-[#EDF4F8]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#263A50]">
          <div>
            <h2 id="provenance-title" className="text-lg font-semibold text-[#EDF4F8]">
              Data Provenance &amp; Provider Status
            </h2>
            <p className="text-xs text-[#A2B4C5] mt-0.5">
              Verified upstream feeds, timestamps, and live feed health
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md border border-[#263A50] bg-[#122136] text-[#A2B4C5] hover:text-[#EDF4F8] hover:bg-[#182A3F]"
            aria-label="Close provenance drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm text-[#A2B4C5]">
          {statuses.length > 0 && <ProviderStatusPanel providers={statuses} compact={true} />}

          {bundle ? (
            <>
              <section className="space-y-2.5 border-b border-[#263A50] pb-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#73899E]">
                  Observation Metadata
                </h3>
                <dl className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
                  <dt className="text-[#73899E]">Location</dt>
                  <dd className="font-medium text-[#EDF4F8]">
                    {bundle.location.name}, {bundle.location.countryCode}
                  </dd>
                  <dt className="text-[#73899E]">Coordinates</dt>
                  <dd className="font-mono-tabular text-[#EDF4F8]">
                    {bundle.location.latitude.toFixed(4)}, {bundle.location.longitude.toFixed(4)}
                  </dd>
                  <dt className="text-[#73899E]">Index Standard</dt>
                  <dd className="font-medium text-[#EDF4F8]">{bundle.indexStandardLabel}</dd>
                  <dt className="text-[#73899E]">Primary Provenance</dt>
                  <dd className="capitalize font-medium text-[#EDF4F8]">{bundle.provenance}</dd>
                  <dt className="text-[#73899E]">Timestamp</dt>
                  <dd className="font-mono-tabular text-[#EDF4F8]">
                    {new Date(bundle.observedAtIso).toLocaleString()}
                  </dd>
                  <dt className="text-[#73899E]">Server Cache</dt>
                  <dd className="font-mono-tabular text-[#EDF4F8]">
                    {bundle.cacheHit ? "15-min TTL Cache Hit" : "Fresh Upstream Fetch"}
                  </dd>
                </dl>
              </section>

              <section className="space-y-3 border-b border-[#263A50] pb-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#73899E]">
                  Configured Upstream Providers
                </h3>
                {bundle.attributions.length === 0 ? (
                  <p className="text-xs text-[#A2B4C5] p-3 rounded-lg border border-[#263A50] bg-[#122136]">
                    No configured upstream provider returned air quality readings for this request
                    (CPCB, OpenAQ, Open-Meteo, and optional Google Air Quality).
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {bundle.attributions.map((attr, idx) => (
                      <li
                        key={`${attr.provider}-${idx}`}
                        className="p-3.5 rounded-lg border border-[#263A50] bg-[#122136] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#EDF4F8]">{attr.provider}</span>
                          <span className="text-xs font-mono-tabular text-[#8CE0F7]">
                            {attr.license} · {attr.provenance}
                          </span>
                        </div>
                        <p className="text-xs text-[#A2B4C5]">{attr.attributionText}</p>
                        <a
                          href={attr.documentationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#45C6E8] hover:underline"
                        >
                          Documentation <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#73899E]">
                  Scientific &amp; Validity Guardrails
                </h3>
                <ul className="list-disc pl-4 space-y-1.5 text-xs text-[#A2B4C5]">
                  <li>
                    India NAQI requires at least 3 pollutants with either PM2.5 or PM10 present;
                    stations with fewer readings show raw concentrations rather than a composite index.
                  </li>
                  <li>
                    Only verified ground monitors from CPCB, OpenAQ, or optional Google Air Quality
                    are plotted on the map—modelled grid points are never fabricated into station pins.
                  </li>
                  <li>
                    Atmospheric dispersion and thermal inversion assessments use pressure-level
                    temperatures (925 / 850 hPa) and boundary layer height from Open-Meteo weather feeds.
                  </li>
                </ul>
              </section>
            </>
          ) : (
            <p className="text-[#A2B4C5]">No telemetry loaded yet for this session.</p>
          )}
        </div>
      </div>
    </div>
  );
}
