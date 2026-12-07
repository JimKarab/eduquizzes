import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { GraduationCap, BookOpen, Mail } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { ensureUserRole, setPendingRole, type RegistrationRole, type UserRole } from "@/lib/auth-role";
import { signInWithUsernameFn } from "@/lib/username-login.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

interface AuthPanelProps {
  defaultRole?: RegistrationRole;
  onAuthenticated?: (role: UserRole) => void;
}

export function AuthPanel({ defaultRole = "teacher", onAuthenticated }: AuthPanelProps) {
  const signInWithUsername = useServerFn(signInWithUsernameFn);
  const [role, setRole] = useState<RegistrationRole>(defaultRole);
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [checkEmailNotice, setCheckEmailNotice] = useState<string | null>(null);

  async function handleGoogleSignIn() {
    setGoogleLoading(true);
    setPendingRole(role);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        toast.error("Η σύνδεση με Google απέτυχε. Δοκίμασε ξανά.");
        setGoogleLoading(false);
        return;
      }
      if (result.redirected) return;
      const resolvedRole = await ensureUserRole(role);
      onAuthenticated?.(resolvedRole);
    } catch {
      toast.error("Παρουσιάστηκε σφάλμα κατά τη σύνδεση.");
      setGoogleLoading(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanIdentifier = email.trim().toLowerCase();
    if (!cleanIdentifier) {
      toast.error(mode === "signin" ? "Συμπλήρωσε email ή όνομα χρήστη." : "Συμπλήρωσε το email σου.");
      return;
    }
    if (mode !== "signin" && !cleanIdentifier.includes("@")) {
      toast.error("Συμπλήρωσε ένα έγκυρο email.");
      return;
    }

    setLoading(true);
    setCheckEmailNotice(null);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanIdentifier, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setCheckEmailNotice("Στάλθηκε σύνδεσμος επαναφοράς κωδικού στο email σου.");
        toast.success("Έλεγξε το email σου για επαναφορά κωδικού.");
        return;
      }

      if (password.length < 6) {
        toast.error("Ο κωδικός πρέπει να έχει τουλάχιστον 6 χαρακτήρες.");
        return;
      }

      setPendingRole(role);

      if (mode === "signup") {
        const trimmedName = fullName.trim();
        if (!trimmedName) {
          toast.error("Συμπλήρωσε το ονοματεπώνυμό σου.");
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: cleanIdentifier,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: trimmedName, role },
          },
        });
        if (error) throw error;
        if (data.session) {
          const resolvedRole = await ensureUserRole(role, trimmedName);
          toast.success("Ο λογαριασμός δημιουργήθηκε!");
          onAuthenticated?.(resolvedRole);
        } else {
          setCheckEmailNotice(
            "Στάλθηκε email επιβεβαίωσης! Άνοιξε το email σου και πάτησε τον σύνδεσμο για να ολοκληρώσεις την εγγραφή.",
          );
          toast.success("Έλεγξε το email σου για επιβεβαίωση εγγραφής.");
        }
      } else {
        if (cleanIdentifier.includes("@")) {
          const { error } = await supabase.auth.signInWithPassword({
            email: cleanIdentifier,
            password,
          });
          if (error) throw error;
        } else {
          const tokens = await signInWithUsername({
            data: { username: cleanIdentifier, password },
          });
          const { error } = await supabase.auth.setSession(tokens);
          if (error) throw error;
        }
        const resolvedRole = await ensureUserRole(role);
        toast.success("Συνδέθηκες επιτυχώς!");
        onAuthenticated?.(resolvedRole);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Η διαδικασία απέτυχε.";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-secondary p-1">
        <button
          type="button"
          onClick={() => setRole("teacher")}
          className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors ${
            role === "teacher"
              ? "bg-card text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <GraduationCap className="h-4 w-4" />
          Καθηγητής
        </button>
        <button
          type="button"
          onClick={() => setRole("student")}
          className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors ${
            role === "student"
              ? "bg-card text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Μαθητής
        </button>
      </div>

      <p className="text-xs text-muted-foreground">
        {role === "teacher"
          ? "Δημιούργησε τάξεις, quiz με AI και δες αναλυτικά reports ανά τάξη και quiz."
          : "Μπες στις τάξεις σου με κωδικό ή πρόσκληση, απάντησε σε quiz και δες το προσωπικό σου report."}
      </p>

      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={googleLoading}
        onClick={handleGoogleSignIn}
        className="google-signin-btn w-full h-11 rounded-lg justify-center shadow-xs"
      >
        <svg
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          className="h-[18px] w-[18px] shrink-0"
        >
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
          <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
        </svg>
        <span>
          {googleLoading
            ? "Σύνδεση με Google..."
            : role === "student"
              ? "Συνέχεια με Google (Μαθητής)"
              : "Συνέχεια με Google (Καθηγητής)"}
        </span>
      </Button>

      <div className="relative flex items-center py-1">
        <div className="flex-1 border-t border-border" />
        <span className="px-3 text-xs text-muted-foreground">ή με email</span>
        <div className="flex-1 border-t border-border" />
      </div>

      {checkEmailNotice ? (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs text-foreground">
          {checkEmailNotice}
        </div>
      ) : null}

      <form onSubmit={handleEmailSubmit} className="space-y-3">
        {mode === "signup" ? (
          <div className="space-y-1">
            <Label htmlFor="auth-fullname">Ονοματεπώνυμο</Label>
            <Input
              id="auth-fullname"
              placeholder={role === "student" ? "π.χ. Νίκος Παπαδόπουλος" : "π.χ. Δημήτρης Καραμπατάκης"}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>
        ) : null}

        <div className="space-y-1">
          <Label htmlFor="auth-email">{mode === "signin" ? "Email ή όνομα χρήστη" : "Email"}</Label>
          <Input
            id="auth-email"
            type={mode === "signin" ? "text" : "email"}
            placeholder={mode === "signin" ? "name@example.com ή jimkarab" : "name@example.com"}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        {mode !== "forgot" ? (
          <div className="space-y-1">
            <Label htmlFor="auth-password">Κωδικός πρόσβασης</Label>
            <Input
              id="auth-password"
              type="password"
              placeholder="Τουλάχιστον 6 χαρακτήρες"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
        ) : null}

        <Button type="submit" className="w-full" disabled={loading}>
          <Mail className="mr-2 h-4 w-4" />
          {loading
            ? "Παρακαλώ περίμενε..."
            : mode === "signup"
              ? `Εγγραφή ως ${role === "student" ? "Μαθητής" : "Καθηγητής"}`
              : mode === "forgot"
                ? "Αποστολή συνδέσμου επαναφοράς"
                : `Σύνδεση ως ${role === "student" ? "Μαθητής" : "Καθηγητής"}`}
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        {mode === "signin" ? (
          <>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setCheckEmailNotice(null);
              }}
              className="font-medium text-primary hover:underline"
            >
              Νέος χρήστης; Κάνε εγγραφή
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("forgot");
                setCheckEmailNotice(null);
              }}
              className="hover:underline"
            >
              Ξέχασες τον κωδικό;
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setCheckEmailNotice(null);
            }}
            className="font-medium text-primary hover:underline"
          >
            Έχεις ήδη λογαριασμό; Σύνδεση
          </button>
        )}
      </div>
    </div>
  );
}