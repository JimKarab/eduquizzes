import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Sparkles, Link2, Users, BarChart3, GraduationCap, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { TeacherAuthButtons } from "@/components/GoogleSignInButton";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "EduQuiz — Πλατφόρμα Quiz για Καθηγητές" },
      {
        name: "description",
        content:
          "Φτιάξε quiz με AI, στείλε το link στους μαθητές σου, σύνδεσε τάξεις από Google Classroom και δες αποτελέσματα ανά μαθητή.",
      },
      { property: "og:title", content: "EduQuiz — Πλατφόρμα Quiz για Καθηγητές" },
      {
        property: "og:description",
        content:
          "Φτιάξε quiz με AI, στείλε το link στους μαθητές σου, σύνδεσε τάξεις από Google Classroom και δες αποτελέσματα ανά μαθητή.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  {
    icon: Sparkles,
    title: "Παραγωγή Quiz με AI",
    description: "Δώσε το θέμα και την τάξη και πάρε έτοιμες ερωτήσεις πολλαπλής επιλογής, Σωστό/Λάθος, αντιστοίχισης και σύντομης απάντησης.",
  },
  {
    icon: Link2,
    title: "Άμεσο Link για Μαθητές",
    description: "Κάθε quiz αποκτά μοναδικό σύνδεσμο. Οι μαθητές απαντούν από κινητό ή υπολογιστή χωρίς εγγραφή.",
  },
  {
    icon: Users,
    title: "Τάξεις & Google Classroom",
    description: "Οργάνωσε τμήματα, εισήγαγε μαθητές από Google Classroom CSV και κοινοποίησε quiz με ένα κλικ στο Classroom.",
  },
  {
    icon: BarChart3,
    title: "Αποτελέσματα ανά Μαθητή",
    description: "Αυτόματη βαθμολόγηση, αναλυτικές απαντήσεις ανά μαθητή και εξαγωγή βαθμολογίας σε CSV.",
  },
];

function Index() {
  const navigate = useNavigate();
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setSignedInEmail(data.user?.email ?? null);
    });
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="border-b border-border bg-card/80 backdrop-blur-xs sticky top-0 z-20">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight">EduQuiz</span>
          </div>
          {signedInEmail ? (
            <Button asChild size="sm">
              <Link to="/dashboard">
                Άνοιγμα Dashboard
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
          ) : null}
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-20">
          <div className="lg:col-span-7 space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full bg-accent px-3.5 py-1 text-xs font-semibold text-accent-foreground">
              Πλατφόρμα για Καθηγητές &amp; Τάξεις
            </p>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl leading-[1.08]">
              Φτιάξε έξυπνα quiz σε δευτερόλεπτα.
            </h1>
            <p className="max-w-xl text-base sm:text-lg text-muted-foreground leading-relaxed">
              Δημιούργησε διαδραστικά quiz με πολλαπλή επιλογή, Σωστό/Λάθος, αντιστοιχίσεις και
              σύντομες απαντήσεις, παρήγαγε ερωτήσεις με AI και παρακολούθησε τις επιδόσεις κάθε
              μαθητή από το προσωπικό σου dashboard.
            </p>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
              {signedInEmail ? (
                <div className="space-y-4">
                  <h2 className="text-xl font-semibold">Καλώς ήρθες πίσω</h2>
                  <p className="text-sm text-muted-foreground">
                    Έχεις συνδεθεί ως <span className="font-medium text-foreground">{signedInEmail}</span>.
                  </p>
                  <Button asChild size="lg" className="w-full">
                    <Link to="/dashboard">
                      Μετάβαση στο Dashboard
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <h2 className="text-xl font-semibold">Είσοδος Καθηγητή</h2>
                    <p className="text-sm text-muted-foreground">
                      Κάθε καθηγητής έχει τον δικό του ιδιωτικό χώρο με τις τάξεις, τα quiz και τα
                      αποτελέσματα των μαθητών του.
                    </p>
                  </div>
                  <TeacherAuthButtons onAuthenticated={() => navigate({ to: "/dashboard" })} />
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="border-t border-border bg-secondary/40 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((item) => (
                <div key={item.title} className="rounded-xl border border-border bg-card p-5 space-y-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <item.icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-semibold">{item.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
