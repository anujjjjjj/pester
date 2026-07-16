// parse-voice — voice/text → structured task (spec §0 "record → Whisper → one
// LLM call returning {task, assignee, due, priority}", spec §4/§S7).
//
// Input JSON: { audio_base64?: string, transcript?: string, pair_id: string }
//   - If audio_base64 is provided, transcribe it with OpenAI Whisper (whisper-1).
//   - Otherwise use the supplied transcript (typing fallback, spec S7).
// Then ONE OpenAI chat completion (gpt-4o-mini, JSON mode) resolves the task,
// assignee, due, and priority against the pair's member names.
//
// Output JSON (matches src/domain/types.ts ParsedTask):
//   { task: string, assignee: string | null, due: string | null, priority: "normal"|"high" }
//
// NEVER guess the assignee. If the WHO is ambiguous or missing, assignee is null
// and the app renders an unresolved (dashed) ParsedChip → person picker (spec S7).

import { corsHeaders, json, serviceClient } from "../_shared/supabase.ts";

const OPENAI_TRANSCRIBE_URL = "https://api.openai.com/v1/audio/transcriptions";
const OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions";

type Member = { id: string; name: string };

function decodeBase64(b64: string): Uint8Array {
  // Strip a possible data URI prefix ("data:audio/m4a;base64,...").
  const clean = b64.includes(",") ? b64.split(",")[1] : b64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function transcribe(audioBase64: string, apiKey: string): Promise<string> {
  const bytes = decodeBase64(audioBase64);
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "audio/m4a" }), "audio.m4a");
  form.append("model", "whisper-1");
  form.append("response_format", "json");

  const res = await fetch(OPENAI_TRANSCRIBE_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) {
    throw new Error(`Whisper failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  return (data.text ?? "").trim();
}

async function parseTask(
  transcript: string,
  members: Member[],
  apiKey: string,
): Promise<{ task: string; assignee: string | null; due: string | null; priority: "normal" | "high" }> {
  const nowIso = new Date().toISOString();
  const roster = members.map((m) => `- ${m.name} (id: ${m.id})`).join("\n");

  const system = [
    "You extract a single task from a short spoken/typed instruction in the Pester app.",
    "One person is assigning a task to the OTHER member of their pair.",
    "",
    "Return STRICT JSON with exactly these keys:",
    '  "task": a short noun phrase for the thing to do, e.g. "the milk" or "book the dentist". Lowercase unless a proper noun. This is the punchy phrase used in reminders, NOT the full sentence.',
    '  "assignee": the user id (from the roster) of the person the task is FOR, or null.',
    '  "due": an ISO 8601 datetime for the deadline, or null if none was stated.',
    '  "priority": "high" if the speaker signals urgency/importance ("urgent", "asap", "really need", "!!"), otherwise "normal".',
    "",
    "CRITICAL — NEVER GUESS THE ASSIGNEE. Set assignee to null unless a member is",
    "clearly named or unambiguously implied. If two members could match, or none is",
    "named, assignee MUST be null. The app will ask the user to pick.",
    "",
    `Current time is ${nowIso}. Resolve relative dates ("Friday", "tomorrow", "before",`,
    '"tonight") against it, in the user\'s implied local sense. If only a day is given,',
    "use a sensible default time (e.g. 18:00). If no deadline is stated at all, due is null.",
    "",
    "Pair members (roster):",
    roster || "(none)",
  ].join("\n");

  const res = await fetch(OPENAI_CHAT_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: transcript },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`Chat completion failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  const raw = data.choices?.[0]?.message?.content ?? "{}";
  const parsed = JSON.parse(raw);

  // Validate assignee against the roster — never trust a hallucinated id.
  const validIds = new Set(members.map((m) => m.id));
  const assignee = parsed.assignee && validIds.has(parsed.assignee)
    ? parsed.assignee
    : null;
  const priority = parsed.priority === "high" ? "high" : "normal";
  const due = typeof parsed.due === "string" && parsed.due ? parsed.due : null;
  const task = typeof parsed.task === "string" ? parsed.task.trim() : "";

  return { task, assignee, due, priority };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) {
    return json({ error: "OPENAI_API_KEY not configured" }, 500);
  }

  try {
    const { audio_base64, transcript: typedTranscript, pair_id } = await req.json();
    if (!pair_id) {
      return json({ error: "pair_id is required" }, 400);
    }

    // Load the pair's members so the LLM can resolve the WHO to a real user id.
    const supabase = serviceClient();
    const { data: pair, error: pairErr } = await supabase
      .from("pairs")
      .select("member_a, member_b")
      .eq("id", pair_id)
      .single();
    if (pairErr || !pair) {
      return json({ error: "Pair not found" }, 404);
    }
    const memberIds = [pair.member_a, pair.member_b].filter(Boolean) as string[];
    const { data: userRows } = await supabase
      .from("users")
      .select("id, name")
      .in("id", memberIds);
    const members: Member[] = (userRows ?? []).map((u) => ({
      id: u.id,
      name: u.name ?? "",
    }));

    // Transcript: transcribe audio if given, else use the typed fallback.
    let transcript = (typedTranscript ?? "").trim();
    if (audio_base64) {
      transcript = await transcribe(audio_base64, apiKey);
    }
    if (!transcript) {
      return json({ error: "No transcript (provide audio_base64 or transcript)" }, 400);
    }

    const result = await parseTask(transcript, members, apiKey);
    return json({ transcript, ...result });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
