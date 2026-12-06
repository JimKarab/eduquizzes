import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

export const signInWithUsernameFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ username: z.string().trim().min(1).max(100), password: z.string().min(6).max(256) }))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const invalid = () => new Error("Λανθασμένο όνομα χρήστη ή κωδικός.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: alias, error: aliasError } = await supabaseAdmin.from("admin_login_aliases").select("user_id, email").eq("username", data.username.toLowerCase()).maybeSingle();
    if (aliasError || !alias) throw invalid();
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    const url = process.env["SUPABASE_URL"];
    if (!key || !url) throw invalid();
    const authClient = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      } },
    });
    const { data: signedIn, error } = await authClient.auth.signInWithPassword({ email: alias.email, password: data.password });
    if (error || !signedIn.session || signedIn.user?.id !== alias.user_id) throw invalid();
    const { data: adminRole, error: roleError } = await authClient.from("user_roles").select("role").eq("user_id", signedIn.user.id).eq("role", "admin").maybeSingle();
    if (roleError || !adminRole) throw invalid();
    return { access_token: signedIn.session.access_token, refresh_token: signedIn.session.refresh_token };
  });