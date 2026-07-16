// send-nag — thin, reusable Expo push sender.
//
// Input JSON: { to: string | string[], title: string, body: string, data?: object }
// POSTs to the Expo push API. Used by the app's done-loop (assignee marks done →
// assigner gets "✓ Done") and proposal approve/decline notifications (spec §4).
// nag-scheduler reuses the exported `sendExpoPush` helper directly.

import { corsHeaders, json } from "../_shared/supabase.ts";
import { sendExpoPush } from "../_shared/push.ts";

// Re-exported for backwards compatibility with earlier imports.
export { sendExpoPush } from "../_shared/push.ts";
export type { ExpoMessage, ExpoPushResult } from "../_shared/push.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const { to, title, body, data } = await req.json();
    if (!to || !title || !body) {
      return json({ error: "Required: to, title, body" }, 400);
    }
    const result = await sendExpoPush({ to, title, body, data });
    return json(result, result.ok ? 200 : result.status);
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
