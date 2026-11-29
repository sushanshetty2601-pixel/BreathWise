import { AlertTriangle, CheckCircle2, CloudOff, MinusCircle, ServerCrash, WifiOff } from "lucide-react";
import type { ApiErrorType, ProviderStatusItem } from "../schemas/air-quality.ts";

interface ProviderStatusPanelProps {
  providers: readonly ProviderStatusItem[];
  errorKind?: ApiErrorType | null;
  errorMessage?: string | null;
  compact?: boolean;
}

function StatusBadge({ status, httpStatus }: { status: ProviderStatusItem["status"]; httpStatus?: number | null }) {
  switch (status) {
    case "ok":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border border-[#29B99A]/40 bg-[#29B99A]/15 text-[#6EE7CB]">
          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
          Healthy
        </span>
      );
    case "network_unavailable":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border border-[#EF6268]/45 bg-[#EF6268]/15 text-[#FCA5A9]">
          <WifiOff className="w-3 h-3" aria-hidden="true" />
          Network Unreachable
        </span>
      );
    case "upstream_error":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border border-[#F1AC51]/45 bg-[#F1AC51]/15 text-[#F8CC8E]">
          <ServerCrash className="w-3 h-3" aria-hidden="true" />
          Upstream Error{httpStatus ? ` (${httpStatus})` : ""}
        </span>
      );
    case "no_stations":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border border-[#45C6E8]/35 bg-[#45C6E8]/10 text-[#8CE0F7]">
          <MinusCircle className="w-3 h-3" aria-hidden="true" />
          No Nearby Stations
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border border-[#263A50] bg-[#182A3F] text-[#9BB0C5]">
          <CloudOff className="w-3 h-3" aria-hidden="true" />
          Not Configured
        </span>
      );
  }
}

function HeaderStatusBadge({
  errorKind,
  failingCount,
}: {
  errorKind: ApiErrorType | null;
  failingCount: number;
}) {
  if (errorKind === "network_unavailable") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-[#EF6268]/50 bg-[#EF6268]/15 text-[#FCA5A9]">
        <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Network Unavailable</span>
      </span>
    );
  }
  if (errorKind) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-[#F1AC51]/50 bg-[#F1AC51]/15 text-[#F8CC8E]">
        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Upstream Provider Error</span>
      </span>
    );
  }
  if (failingCount > 0) {
    return (
      <span className="text-xs text-[#F8CC8E] font-medium">
        {failingCount} {failingCount === 1 ? "provider" : "providers"} degraded
      </span>
    );
  }
  return <span className="text-xs text-[#6EE7CB] font-medium">All active feeds checked</span>;
}

function ProviderCard({ provider }: { provider: ProviderStatusItem }) {
  return (
    <li className="rounded-lg border border-[#263A50] bg-[#122136] p-3.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#EDF4F8]">{provider.name}</span>
        <StatusBadge status={provider.status} httpStatus={provider.httpStatus} />
      </div>
      <p className="text-xs text-[#A2B4C5] leading-relaxed">{provider.detail}</p>
    </li>
  );
}

/**
 * Provider Status dashboard distinguishing network unreachability from upstream
 * provider failures (Open-Meteo CAMS, OpenAQ v3, CPCB, and optional Google Air Quality).
 */
export function ProviderStatusPanel({
  providers,
  errorKind = null,
  errorMessage = null,
  compact = false,
}: ProviderStatusPanelProps) {
  const failingCount = providers.filter(
    (p) => p.status === "network_unavailable" || p.status === "upstream_error",
  ).length;

  return (
    <section
      aria-label="Provider Status"
      className="rounded-xl border border-[#263A50] bg-[#0D1827] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263A50] pb-3">
        <div className="space-y-0.5">
          <h2 className="font-editorial text-base sm:text-lg font-semibold text-[#EDF4F8]">
            Provider Status
          </h2>
          <p className="text-xs text-[#9BB0C5]">
            Live feed health across atmospheric models and ground monitoring networks
          </p>
        </div>

        <HeaderStatusBadge errorKind={errorKind} failingCount={failingCount} />
      </div>

      {errorMessage && (
        <p className="text-xs sm:text-sm text-[#EDF4F8]/90 bg-[#122136] border border-[#263A50] rounded-lg px-3.5 py-2.5">
          {errorMessage}
        </p>
      )}

      {providers.length === 0 ? (
        <p className="text-xs text-[#A2B4C5]">
          {errorKind === "network_unavailable"
            ? "Browser could not reach the telemetry API to inspect individual upstream providers."
            : "No provider diagnostics have been recorded for this session yet."}
        </p>
      ) : (
        <ul className={`grid grid-cols-1 ${compact ? "" : "md:grid-cols-2"} gap-3`}>
          {providers.map((provider) => (
            <ProviderCard key={provider.id} provider={provider} />
          ))}
        </ul>
      )}
    </section>
  );
}
