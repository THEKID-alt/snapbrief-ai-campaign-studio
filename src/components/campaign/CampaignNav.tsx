import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { Clapperboard, Film, FlaskConical, LayoutList, Share2, Wand2 } from "lucide-react";

type Current = "workspace" | "director" | "builder" | "lab" | "platforms" | "studio";

const ITEMS = [
  { key: "workspace", label: "Workspace", to: "/campaigns/$id", icon: LayoutList },
  { key: "director", label: "AI Director", to: "/director/$id", icon: Clapperboard },
  { key: "builder", label: "Commercial Builder", to: "/builder/$id", icon: Film },
  { key: "lab", label: "Creative Lab", to: "/lab/$id", icon: FlaskConical },
  { key: "platforms", label: "Platforms & health", to: "/platforms/$id", icon: Share2 },
  { key: "studio", label: "Creative Studio", to: "/studio/$id", icon: Wand2 },
] as const;

/** Shared campaign sub-navigation so every campaign surface is reachable. */
export function CampaignNav({ id, current }: { id: string; current: Current }) {
  return (
    <nav aria-label="Campaign sections" className="mt-4 flex flex-wrap gap-2">
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.key === current;
        return (
          <Link
            key={item.key}
            to={item.to}
            params={{ id }}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
              active
                ? "border-primary bg-secondary text-secondary-foreground"
                : "border-border text-muted-foreground hover:border-ring hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
