// Shared Expo push sender. Extracted from send-nag so nag-scheduler can reuse
// sendExpoPush WITHOUT importing send-nag/index.ts (which calls Deno.serve at
// module load — importing it would start a second server in the scheduler's
// isolate). Both functions import this pure module instead.

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export type ExpoMessage = {
  to: string | string[];
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: "default" | null;
  priority?: "default" | "normal" | "high";
};

export type ExpoPushResult = {
  ok: boolean;
  status: number;
  response: unknown;
};

/**
 * Send one or more Expo push messages. Expo tokens look like
 * "ExponentPushToken[...]". Invalid/empty tokens are dropped. Returns the raw
 * Expo ticket response so callers can inspect DeviceNotRegistered errors and
 * clear stale tokens.
 */
export async function sendExpoPush(msg: ExpoMessage): Promise<ExpoPushResult> {
  const tokens = (Array.isArray(msg.to) ? msg.to : [msg.to])
    .filter((t) => typeof t === "string" && t.startsWith("ExponentPushToken"));

  if (tokens.length === 0) {
    return { ok: false, status: 400, response: { error: "No valid Expo push tokens" } };
  }

  const messages = tokens.map((to) => ({
    to,
    title: msg.title,
    body: msg.body,
    data: msg.data ?? {},
    sound: msg.sound === undefined ? "default" : msg.sound,
    priority: msg.priority ?? "high",
  }));

  const res = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
      "Accept-Encoding": "gzip, deflate",
    },
    body: JSON.stringify(messages),
  });

  const response = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, response };
}
