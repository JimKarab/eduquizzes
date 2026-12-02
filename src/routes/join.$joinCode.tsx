import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BrandLogo } from "@/components/BrandLogo";
import { AuthPanel } from "@/components/AuthPanel";
import { setPendingJoinCode, consumePendingJoinCode } from "@/lib/auth-role";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/join/$joinCode")({
  head: () => ({
    meta: [
      { title: "Εγγραφή σε Τάξη — EduQuizzes" },
      { name: "description", content: "Εγγραφή μαθητή σε τάξη στο EduQuizzes με πρόσκληση ή κωδικό." },
      { property: "og:title", content: "Εγγραφή σε Τάξη — EduQuizzes" },
      { property: "og:description", content: "Εγγραφή μαθητή σε τάξη στο EduQuizzes με πρόσκληση ή κωδικό." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: JoinClassPage,
});

function JoinClassPage() {
  const { joinCode } = Route.useParams();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [joinedClassName, setJoinedClassName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function performJoin() {
    setChecking(true);
    setErrorMsg(null);
    const { data, error } = await supabase.rpc("join_class_by_code", {
      _join_code: joinCode,
    });
    if (error) {
      setErrorMsg(error.message || "Δεν βρέθηκε τάξη με αυτόν τον κωδικό.");
      setChecking(false);
      return;
    }
    consumePendingJoinCode();
    const row = Array.isArray(data) ? data[0] : null;
    setJoinedClassName(row?.class_name ?? "η τάξη");
    toast.success(`Εγγράφηκες στην τάξη ${row?.class_name ?? ""}!`);
    setChecking(false);
  }

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        void performJoin();
      } else {
        setPendingJoinCode(joinCode);
        setChecking(false);
      }
    });
  }, [joinCode]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-4xl items-center px-4">
          <Link to="/">
            <BrandLogo />
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-5">
          {checking ? (
            <p className="text-center text-sm text-muted-foreground py-6">
              Γίνεται εγγραφή στην τάξη...
            </p>
          ) : joinedClassName ? (
            <div className="text-center space-y-4 py-2">
              <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
              <h1 className="text-xl font-bold">Εγγράφηκες επιτυχώς!</h1>
              <p className="text-sm text-muted-foreground">
                Είσαι πλέον μέλος της τάξης{" "}
                <span className="font-semibold text-foreground">{joinedClassName}</span>.
              </p>
              <Button className="w-full" onClick={() => navigate({ to: "/student" })}>
                Μετάβαση στις Τάξεις μου
              </Button>
            </div>
          ) : errorMsg ? (
            <div className="text-center space-y-4 py-2">
              <h1 className="text-xl font-bold">Αδυναμία εγγραφής</h1>
              <p className="text-sm text-destructive">{errorMsg}</p>
              <Button variant="outline" className="w-full" onClick={() => navigate({ to: "/student" })}>
                Πίσω στην Πύλη Μαθητή
              </Button>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  <Users className="h-3.5 w-3.5" />
                  Κωδικός Τάξης: {joinCode.toUpperCase()}
                </div>
                <h1 className="text-xl font-bold">Πρόσκληση σε Τάξη</h1>
                <p className="text-sm text-muted-foreground">
                  Συνδέσου ή κάνε εγγραφή ως μαθητής για να ενταχθείς αυτόματα στην τάξη.
                </p>
              </div>
              <AuthPanel defaultRole="student" onAuthenticated={() => void performJoin()} />
            </>
          )}
        </div>
      </main>
    </div>
  );
}