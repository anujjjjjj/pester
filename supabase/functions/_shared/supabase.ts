// Shared service-role Supabase client for edge functions.
//
// Uses the SERVICE ROLE key, so the returned client BYPASSES RLS. Only use it in
// trusted server contexts (nag-scheduler, parse-voice member lookups). Never
// expose the service-role key to the client.
//
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected automatically in the
// hosted edge runtime; for `supabase functions serve` they come from the local
// stack / your .env (see supabase/README.md).

import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

export function serviceClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in the function environment.",
    );
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Standard CORS headers for functions the app calls directly. */
export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/** JSON response helper with CORS. */
export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
