import { RefreshCw } from "lucide-react";
import type { ApiErrorType, ProviderStatusItem } from "../../schemas/air-quality.ts";
import type { PageRoute } from "../TopNav.tsx";
import { ProviderStatusPanel } from "../ProviderStatusPanel.tsx";

export interface OverviewErrorState {
  kind: ApiErrorType;
  message: string;
  providerStatuses?: ProviderStatusItem[];
}

interface OverviewErrorViewProps {
  fetchError: OverviewErrorState | null;
  onRetry: () => void;
  onNavigate: (route: PageRoute) => void;
}

export function OverviewErrorView({
  fetchError,
  onRetry,
  onNavigate,
}: OverviewErrorViewProps) {
  const isNetwork = fetchError?.kind === "network_unavailable";
  return (
    <section className="space-y-6 pb-12">
      <div className="rounded-2xl border border-[#EF6268]/45 bg-[#122136] p-8 space-y-4">
        <div className="text-xs font-medium uppercase tracking-wider text-[#FCA5A9]">
          {isNetwork ? "Network Connectivity Error" : "Upstream Provider Failure"}
        </div>
        <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#EDF4F8]">
          {isNetwork
            ? "Network Connection Unavailable"
            : "Upstream Telemetry Provider Error"}
        </h1>
        <p className="text-sm text-[#A2B4C5] max-w-2xl leading-relaxed">
          {fetchError?.message ??
            "Air quality providers could not be reached for this location right now. Review per-provider status below or open the interactive map base layer."}
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#45C6E8] text-[#080F1B] text-sm font-semibold hover:bg-[#6CD4EE] transition-colors"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Retry Live Fetch
          </button>
          <button
            type="button"
            onClick={() => onNavigate("/map")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#263A50] bg-[#182A3F] text-[#EDF4F8] text-sm font-medium hover:border-[#45C6E8]/50 transition-colors"
          >
            Open Map View
          </button>
        </div>
      </div>

      <ProviderStatusPanel
        providers={fetchError?.providerStatuses ?? []}
        errorKind={fetchError?.kind ?? "upstream_provider_error"}
        errorMessage={fetchError?.message ?? null}
      />
    </section>
  );
}
