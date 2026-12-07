import { createFileRoute, Link, Outlet, redirect, useNavigate, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Users, PlusCircle, LogOut, BookOpen, FileBarChart, Shield } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BrandLogo } from "@/components/BrandLogo";
import { ensureUserRole, getPortalPath, type UserRole } from "@/lib/auth-role";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      throw redirect({ to: "/" });
    }
    const role: UserRole = await ensureUserRole();
    return { user, role };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user, role, queryClient } = Route.useRouteContext();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    toast.success("Αποσυνδέθηκες επιτυχώς.");
    navigate({ to: "/", replace: true });
  }

  const navItems =
    role === "admin"
      ? [{ to: "/admin" as const, label: "Διαχείριση", icon: Shield }]
      : role === "student"
      ? [
          { to: "/student" as const, label: "Οι Τάξεις μου", icon: BookOpen },
          { to: "/student/report" as const, label: "Το Report μου", icon: FileBarChart },
        ]
      : [
          { to: "/dashboard" as const, label: "Επισκόπηση", icon: LayoutDashboard },
          { to: "/classes" as const, label: "Τάξεις", icon: Users },
          { to: "/quizzes/new" as const, label: "Νέο Quiz", icon: PlusCircle },
        ];

  const homeLink = getPortalPath(role);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-6 min-w-0">
            <Link to={homeLink} className="shrink-0">
              <BrandLogo compact />
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const active = pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <span className="hidden sm:inline truncate max-w-[200px] text-xs text-muted-foreground">
              {user.email}
            </span>
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 sm:mr-1.5" />
              <span className="hidden sm:inline">Έξοδος</span>
            </Button>
          </div>
        </div>

        <nav className="flex md:hidden border-t border-border bg-card px-2 py-1.5 justify-around">
          {navItems.map((item) => {
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                  active ? "bg-primary/10 text-primary" : "text-muted-foreground"
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}