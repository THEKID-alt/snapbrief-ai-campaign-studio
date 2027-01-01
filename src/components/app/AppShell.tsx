import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  BookMarked,
  Building2,
  CalendarDays,
  ChevronDown,
  Globe,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Palette,
  Plug,
  Plus,
  Rocket,
  Search,
  Settings,
  Shield,
  Target,
  User2,
} from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";

type AppShellProps = {
  children: ReactNode;
  email?: string | null;
  name?: string | null;
  /** Hides the "New campaign" header action on pages that already have one. */
  hideCreate?: boolean;
};

export function AppShell({ children, email, name, hideCreate }: AppShellProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error("Could not sign out", { description: error.message });
      return;
    }
    toast.success("Signed out");
    await navigate({ to: "/auth", replace: true });
  };

  const initials = (name || email || "S").slice(0, 1).toUpperCase();

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/dashboard" className="transition-opacity hover:opacity-80">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <NavLink
              to="/dashboard"
              icon={<LayoutDashboard className="size-4" />}
              label="Dashboard"
            />
            <NavLink
              to="/business-twin"
              icon={<Building2 className="size-4" />}
              label="Business Twin"
            />
            <NavLink to="/memory" icon={<BookMarked className="size-4" />} label="Memory" />
            <NavLink to="/brand-kit" icon={<Palette className="size-4" />} label="Brand Kit" />
            <NavLink
              to="/command-centre"
              icon={<Target className="size-4" />}
              label="Command Centre"
            />
            <DropdownMenu>
              <DropdownMenuTrigger className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
                More <ChevronDown className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem asChild>
                  <Link to="/weekly-plan">
                    <CalendarDays className="size-4" /> Weekly plan
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/providers">
                    <Plug className="size-4" /> Providers
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/research">
                    <Search className="size-4" /> Research
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/performance">
                    <BarChart3 className="size-4" /> Performance
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/reputation">
                    <Shield className="size-4" /> Reputation
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/launch">
                    <Rocket className="size-4" /> Launch
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/localise">
                    <Globe className="size-4" /> Localise
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/replies">
                    <MessageSquare className="size-4" /> Replies
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/settings">
                    <Settings className="size-4" /> Settings
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>

          <div className="flex items-center gap-2">
            {!hideCreate && (
              <Button asChild size="sm" className="hidden sm:inline-flex">
                <Link to="/campaigns/new">
                  <Plus className="size-4" />
                  New campaign
                </Link>
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Account menu"
                  className="flex size-9 items-center justify-center rounded-full border border-border bg-secondary text-sm font-semibold text-secondary-foreground transition-colors hover:bg-muted"
                >
                  {initials}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate">
                  <span className="block text-xs font-normal text-muted-foreground">
                    Signed in as
                  </span>
                  {email ?? "Account"}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild className="md:hidden">
                  <Link to="/business-twin">
                    <Building2 className="size-4" /> Business Twin
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link to="/memory">
                    <BookMarked className="size-4" /> Campaign Memory
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link to="/brand-kit">
                    <Palette className="size-4" /> Brand Kit
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link to="/providers">
                    <Plug className="size-4" /> Providers
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link to="/research">
                    <Search className="size-4" /> Research
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link to="/performance">
                    <BarChart3 className="size-4" /> Performance
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link to="/reputation">
                    <Shield className="size-4" /> Reputation
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link to="/launch">
                    <Rocket className="size-4" /> Launch
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link to="/localise">
                    <Globe className="size-4" /> Localise
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link to="/replies">
                    <MessageSquare className="size-4" /> Replies
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link to="/weekly-plan">
                    <CalendarDays className="size-4" /> Weekly plan
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link to="/command-centre">
                    <Target className="size-4" /> Command Centre
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="sm:hidden">
                  <Link to="/campaigns/new">
                    <Plus className="size-4" /> New campaign
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/dashboard">
                    <LayoutDashboard className="size-4" /> Dashboard
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/settings">
                    <User2 className="size-4" /> Profile &amp; brand
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={signOut}>
                  <LogOut className="size-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">{children}</main>
    </div>
  );
}

function NavLink({ to, icon, label }: { to: string; icon: ReactNode; label: string }) {
  return (
    <Link
      to={to}
      activeProps={{ className: "bg-secondary text-secondary-foreground" }}
      className={cn(
        "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
      )}
    >
      {icon}
      {label}
    </Link>
  );
}
