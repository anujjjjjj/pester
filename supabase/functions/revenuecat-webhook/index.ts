// revenuecat-webhook — server-authoritative flip of users.is_pro (spec §5).
//
// RevenueCat POSTs subscription lifecycle events here. We map the event type to
// Pro on/off and write it with the service client (bypasses RLS). The row is
// keyed by app_user_id, which the client sets to the Supabase uid via
// Purchases.configure({ appUserID }) (src/lib/purchases.ts) — so no extra lookup.
//
// Auth: RevenueCat sends the exact Authorization header value configured in its
// dashboard. We compare it to REVENUECAT_WEBHOOK_SECRET (supabase secret) so only
// RevenueCat can flip entitlements.
//
// Setup: supabase secrets set REVENUECAT_WEBHOOK_SECRET=…  (same value in the RC
// dashboard → Integrations → Webhooks → Authorization header).

import { corsHeaders, json, serviceClient } from "../_shared/supabase.ts";

// Events that GRANT access (Pro on). CANCELLATION is deliberately excluded: a
// cancelled sub keeps access until it EXPIREs, so we leave is_pro true and let
// the later EXPIRATION event revoke it.
const GRANT = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "UNCANCELLATION",
  "NON_RENEWING_PURCHASE",
  "PRODUCT_CHANGE",
  "SUBSCRIPTION_EXTENDED",
]);
// Events that REVOKE access (Pro off).
const REVOKE = new Set(["EXPIRATION"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const secret = Deno.env.get("REVENUECAT_WEBHOOK_SECRET");
  if (!secret) return json({ error: "REVENUECAT_WEBHOOK_SECRET not configured" }, 500);
  if (req.headers.get("Authorization") !== secret) {
    return json({ error: "Unauthorized" }, 401);
  }

  try {
    const body = await req.json();
    const event = body?.event ?? {};
    const type: string = event.type ?? "";
    const appUserId: string | undefined = event.app_user_id;

    if (!appUserId) return json({ error: "Missing app_user_id" }, 400);

    // Ignore RevenueCat's pre-identity anonymous ids — those aren't our users.
    if (appUserId.startsWith("$RCAnonymousID")) {
      return json({ ok: true, skipped: "anonymous app_user_id" });
    }

    let isPro: boolean | null = null;
    if (GRANT.has(type)) isPro = true;
    else if (REVOKE.has(type)) isPro = false;

    // Non-entitlement events (BILLING_ISSUE, TRANSFER, TEST, etc.) → acknowledge
    // without changing state; grace/holds shouldn't drop access mid-period.
    if (isPro === null) return json({ ok: true, ignored: type });

    const supabase = serviceClient();
    const { error } = await supabase
      .from("users")
      .update({ is_pro: isPro })
      .eq("id", appUserId);
    if (error) return json({ error: error.message }, 500);

    return json({ ok: true, app_user_id: appUserId, is_pro: isPro, type });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
