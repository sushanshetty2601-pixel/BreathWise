import type { LocationResult } from "../../schemas/air-quality.ts";
import { InteractiveMap } from "../InteractiveMap.tsx";

interface OverviewLoadingViewProps {
  location: LocationResult;
  onSelectStation: (id: string) => void;
}

export function OverviewLoadingView({
  location,
  onSelectStation,
}: OverviewLoadingViewProps) {
  return (
    <section aria-busy="true" className="space-y-8 pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 rounded-2xl border border-[#263A50] bg-[#122136] p-8 animate-pulse space-y-4">
          <div className="h-4 w-36 bg-[#182A3F] rounded" />
          <div className="h-10 w-56 bg-[#182A3F] rounded" />
          <div className="h-14 w-28 bg-[#182A3F] rounded" />
          <div className="h-4 w-full bg-[#182A3F] rounded" />
          <p className="text-sm text-[#A2B4C5] pt-2">
            Fetching live atmospheric telemetry and verified monitoring stations...
          </p>
        </div>
        <div className="lg:col-span-7">
          <InteractiveMap
            location={location}
            stations={[]}
            selectedStationId={null}
            onSelectStation={onSelectStation}
            activeLayer="aqi"
            heightClassName="h-[340px] sm:h-[400px] lg:h-[420px]"
            compact={true}
            isDataLoading={true}
          />
        </div>
      </div>
    </section>
  );
}
