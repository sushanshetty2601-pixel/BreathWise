import { Compass, Settings } from "lucide-react";

export type PageRoute =
  | "/"
  | "/overview"
  | "/map"
  | "/guidance"
  | "/choices"
  | "/community"
  | "/settings";

interface MobileNavDrawerProps {
  open: boolean;
  currentRoute: PageRoute;
  navItems: readonly { route: PageRoute; label: string }[];
  onNavigate: (route: PageRoute) => void;
  onOpenProvenance: () => void;
  onClose: () => void;
}

/**
 * Mobile drawer navigation panel for small screens.
 */
export function MobileNavDrawer({
  open,
  currentRoute,
  navItems,
  onNavigate,
  onOpenProvenance,
  onClose,
}: MobileNavDrawerProps) {
  if (!open) return null;

  return (
    <nav
      aria-label="Mobile Navigation"
      className="lg:hidden border-t border-[#263A50] bg-[#0D1827] px-4 py-3 space-y-1.5"
    >
      {navItems.map((item) => {
        const active = currentRoute === item.route;
        return (
          <button
            key={item.route}
            type="button"
            onClick={() => {
              onNavigate(item.route);
              onClose();
            }}
            aria-current={active ? "page" : undefined}
            className={`w-full text-left px-3 py-2 rounded-md text-sm font-medium transition-colors ${
              active
                ? "bg-[#182A3F] text-[#EDF4F8] border border-[#263A50]"
                : "text-[#A2B4C5] hover:bg-[#122136] hover:text-[#EDF4F8]"
            }`}
          >
            {item.label}
          </button>
        );
      })}
      <div className="pt-2 border-t border-[#263A50] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            onOpenProvenance();
            onClose();
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#263A50] bg-[#122136] text-xs text-[#A2B4C5]"
        >
          <Compass className="w-3.5 h-3.5 text-[#45C6E8]" aria-hidden="true" />
          Data Sources & Methodology
        </button>
        <button
          type="button"
          onClick={() => {
            onNavigate("/settings");
            onClose();
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#263A50] bg-[#122136] text-xs text-[#A2B4C5]"
        >
          <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          Settings
        </button>
      </div>
    </nav>
  );
}
