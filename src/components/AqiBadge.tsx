import {
  AlertCircle,
  AlertTriangle,
  Flame,
  HelpCircle,
  OctagonAlert,
  ShieldCheck,
  Wind,
} from "lucide-react";
import type { AqiCategory } from "../schemas/air-quality.ts";
import { getCategoryVisuals } from "../lib/aqi/naqi.ts";

interface AqiBadgeProps {
  category: AqiCategory;
  aqi?: number | null;
  size?: "sm" | "md" | "lg";
}

function CategoryIcon({
  iconKey,
  className,
}: {
  iconKey: ReturnType<typeof getCategoryVisuals>["iconKey"];
  className?: string;
}) {
  switch (iconKey) {
    case "shield-check":
      return <ShieldCheck className={className} aria-hidden="true" />;
    case "wind":
      return <Wind className={className} aria-hidden="true" />;
    case "alert-circle":
      return <AlertCircle className={className} aria-hidden="true" />;
    case "alert-triangle":
      return <AlertTriangle className={className} aria-hidden="true" />;
    case "flame":
      return <Flame className={className} aria-hidden="true" />;
    case "octagon-alert":
      return <OctagonAlert className={className} aria-hidden="true" />;
    default:
      return <HelpCircle className={className} aria-hidden="true" />;
  }
}

/**
 * Accessible dark-observatory AQI category badge pairing crisp color tokens with
 * distinct Lucide severity icons and explicit category text.
 */
export function AqiBadge({ category, aqi, size = "md" }: AqiBadgeProps) {
  const visual = getCategoryVisuals(category);
  const sizeClass =
    size === "lg"
      ? "px-3 py-1.5 text-sm gap-2"
      : size === "sm"
        ? "px-2 py-0.5 text-xs gap-1.5"
        : "px-2.5 py-1 text-xs gap-1.5";

  return (
    <span
      className={`inline-flex items-center rounded-md border font-medium whitespace-nowrap ${visual.bgClass} ${visual.textClass} ${visual.borderClass} ${sizeClass}`}
    >
      <CategoryIcon iconKey={visual.iconKey} className="w-3.5 h-3.5 shrink-0" />
      <span>{visual.label}</span>
      {typeof aqi === "number" && Number.isFinite(aqi) && (
        <span className="font-mono-tabular font-semibold pl-1 border-l border-current/25">
          {aqi}
        </span>
      )}
    </span>
  );
}
