// Our chat: "notify" Edge Function
// Tells a phone that something happened while the app is closed (Web Push).
//
// Six ways in:
//   1. { mid } from the database itself, right after a message is saved (trigger messages_push).
//      It needs no sign-in: the database says who to tell, once for each message. Someone who has the app open
//      in front of them gets a few seconds to read it there, before their other devices are told.
//   2. { clear } from the database too: something was read or answered on one device, so its alert leaves
//      this person's others (ring_taken and mark_read). The database says which, once for each number.
//   3. { kind, target_codes, ... } from a signed-in person who calls or invites. Only friends and
//      people who share a group with them, and a few times a minute at most.
//   4. { report } from the database: someone sent a report, so the admins are told (migration 20261226120000).
//      Once for each report. It says how many wait, never what the report says.
//   5. { fask } from the database: someone who has this person's phone number asks to add them (migration 20261230200000).
//      Once for each request.
//   6. { kind: "gjoin", group_id } from a signed-in person, or a guest, who just came into a group call: the managers who are in it
//      now are told, so a phone that lies locked on the table still rings (js/joinbell.js, migration 20261231140000).
//
// What goes out says what happened and who did it, never what a message says. The phone puts it into
// words in its own language (sw.js).
//
// The key that signs the alerts is made here the first time, and kept in the database's vault
// (see migration 20261223200000). There is no secret to set by hand.
// Which device may still show which alert is kept in push_devices.told (see migration 20261224180000).
//
// Deploy with JWT verification OFF (the app uses the publishable key):
//   supabase functions deploy notify --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE = "https://musabeh113.github.io/Our-Chat/"; // who sends the alerts, for the browsers' services
const MAX_PER_MINUTE = 20;

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Device = { endpoint: string; sub: webpush.PushSubscription; sender: string };
type Alert = Record<string, unknown>;

// How long an alert is worth delivering if the phone is off (seconds). A call from an hour ago should not ring.
const LIFE: Record<string, number> = { gjoin: 60, rep: 86400, fask: 259200, call: 35, vcall: 35, gcall: 60, game: 60, chal: 60, ginv: 86400, msg: 86400, test: 60, note: 3600, clear: 86400 };
const READING = 4000; // for someone who may be reading it now. Longer than the breath in messages_push (3 seconds)
const AWAKE = 3000; // an app that is open behind something else takes its alert down by itself meanwhile (push_took)

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
// Goes on after the answer was given. (EdgeRuntime is there on Supabase only.)
async function later(job: () => Promise<unknown>) {
  const p = job().catch((e) => console.error("notify error", (e as Error)?.message || e));
  const edge = (globalThis as unknown as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
  if (edge) edge.waitUntil(p);
  else await p;
}

let ready: Promise<string> | null = null;
function serverKey(): Promise<string> {
  ready ??= (async () => {
    let got = await admin.rpc("push_key");
    if (got.error) throw got.error;
    if (!got.data) {
      const made = webpush.generateVAPIDKeys();
      got = await admin.rpc("push_key_keep", { p_public: made.publicKey, p_private: made.privateKey });
      if (got.error) throw got.error;
    }
    webpush.setVapidDetails(SITE, got.data.public, got.data.private);
    return got.data.public as string;
  })();
  ready.catch(() => { ready = null; }); // ask again next time
  return ready;
}

async function send(devices: Device[], kind: string, alert: (d: Device) => Alert): Promise<number> {
  const gone: string[] = [];
  const done = await Promise.all(devices.map(async (d) => {
    try {
      await webpush.sendNotification(d.sub, JSON.stringify({ k: kind, at: Date.now(), from: d.sender, ...alert(d) }), {
        TTL: LIFE[kind] ?? 3600, urgency: "high", timeout: 8000, // «clear» too: they may be picking up the other phone this very moment
      });
      return true;
    } catch (e) {
      const status = (e as { statusCode?: number })?.statusCode;
      // The browser dropped this address (404, 410), or it belongs to another key (403): it will never work again
      if (status === 404 || status === 410 || status === 403) gone.push(d.endpoint);
      console.error("alert not delivered", kind, new URL(d.endpoint).hostname, status ?? (e as Error)?.message);
      return false;
    }
  }));
  if (gone.length) await admin.rpc("push_gone", { p_endpoints: gone });
  return done.filter(Boolean).length;
}

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ ok: false, error: "bad_request" }, 405);
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty body */ }

  try {
    const key = await serverKey();

    // 1. A message was saved
    if (body.mid !== undefined) {
      const mid = Number(body.mid);
      if (!Number.isSafeInteger(mid) || mid <= 0) return reply({ ok: false, error: "bad_request" }, 400);
      const { data, error } = await admin.rpc("push_targets", { p_mid: mid, p_key: key });
      if (error) throw error;
      const rows = (data || []) as (Device & { chat: string; group_name: string | null; mention?: boolean })[];
      if (!rows.length) return reply({ ok: true, sent: 0 });
      const tell = (list: typeof rows) => send(list, "msg", (d) => {
        const r = d as typeof rows[number];
        return { chat: r.chat, ...(r.group_name ? { gname: r.group_name } : {}), ...(r.mention ? { men: 1 } : {}) };
      });
      // Which of them now, and which after a moment. If that cannot be asked, everybody is told at once: better twice than never.
      const ask = async (list: typeof rows, late: boolean) => {
        const a = await admin.rpc("push_tell", { p_mid: mid, p_endpoints: list.map((r) => r.endpoint), p_late: late });
        if (a.error) console.error("push_tell", a.error.message);
        const who = new Map(((a.data || []) as { endpoint: string; later: boolean }[]).map((x) => [x.endpoint, x.later]));
        const pick = (l: boolean) => a.error ? (l ? [] : list) : list.filter((r) => who.get(r.endpoint) === l);
        return { now: pick(false), wait: pick(true) };
      };
      const { now, wait } = await ask(rows, false);
      const sent = await tell(now);
      if (wait.length) await later(async () => { await sleep(READING); await tell((await ask(wait, true)).now); });
      return reply({ ok: true, sent, wait: wait.length });
    }

    // 2. Something was read or answered on one device: its alert leaves the others
    if (body.clear !== undefined) {
      const id = String(body.clear);
      if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return reply({ ok: false, error: "bad_request" }, 400);
      await later(async () => {
        await sleep(AWAKE);
        const at = Date.now(); // an alert that goes out after this is about something new. It stays, whichever of the two arrives first
        const { data, error } = await admin.rpc("push_clear_targets", { p_id: id, p_key: key });
        if (error) throw error;
        await send((data || []) as Device[], "clear", (d) => ({ at, tags: (d as Device & { tags: string[] }).tags }));
      });
      return reply({ ok: true });
    }

    // 4. A new report: the admins' devices
    if (body.report !== undefined) {
      const id = Number(body.report);
      if (!Number.isSafeInteger(id) || id <= 0) return reply({ ok: false, error: "bad_request" }, 400);
      const { data, error } = await admin.rpc("push_report_targets", { p_id: id, p_key: key });
      if (error) throw error;
      const rows = (data || []) as (Device & { open: number })[];
      if (!rows.length) return reply({ ok: true, sent: 0 });
      const sent = await send(rows.map((r) => ({ ...r, sender: "Our chat" })), "rep", (d) => ({ n: Number((d as Device & { open: number }).open) || 1, note: "🚩 بلاغ جديد" }));
      return reply({ ok: true, sent });
    }

    // 5. Someone asks to be added
    if (body.fask !== undefined) {
      const id = Number(body.fask);
      if (!Number.isSafeInteger(id) || id <= 0) return reply({ ok: false, error: "bad_request" }, 400);
      const { data, error } = await admin.rpc("push_ask_targets", { p_id: id, p_key: key });
      if (error) throw error;
      const sent = await send((data || []) as Device[], "fask", () => ({ note: "يريد إضافتك" })); // the note is for phones with an older sw.js
      return reply({ ok: true, sent });
    }

    // 3. A call or an invitation
    const auth = req.headers.get("Authorization") || "";
    if (!/^Bearer\s+\S+/.test(auth)) return reply({ ok: false, error: "not_signed_in" }, 401);
    const user = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: who } = await user.auth.getUser(auth.replace(/^Bearer\s+/, ""));
    if (!who?.user) return reply({ ok: false, error: "not_signed_in" }, 401);

    const kind = ["call", "vcall", "gcall", "ginv", "game", "chal", "test", "gjoin"].includes(String(body.kind)) ? String(body.kind) : "";
    const title = clean(body.title, 60); // apps from before 2026-12-23 send a sentence, or nothing for a call
    const list = Array.isArray(body.target_codes) ? body.target_codes : [body.target_code];
    const codes = [...new Set(list.map((c) => String(c ?? "").trim().toUpperCase()))]
      .filter((c) => /^[A-Z]+-[A-Z0-9]{3,20}$/.test(c)).slice(0, 60);
    if (!codes.length && kind !== "gjoin") return reply({ ok: false, error: "bad_request" }, 400);

    const since = new Date(Date.now() - 60_000).toISOString();
    const { count } = await admin.from("notify_log").select("id", { count: "exact", head: true })
      .eq("auth_id", who.user.id).gte("at", since);
    if ((count ?? 0) >= MAX_PER_MINUTE) return reply({ ok: false, error: "too_many" }, 429);
    await admin.from("notify_log").insert({ auth_id: who.user.id });
    await admin.from("notify_log").delete().lt("at", new Date(Date.now() - 86_400_000).toISOString());

    // To myself, to see that it works: only the device that asked
    if (kind === "test") {
      const mine = await user.rpc("my_code");
      const { data, error } = await admin.rpc("push_people", { p_codes: [mine.data], p_sender: "", p_sender_code: null, p_key: key });
      if (error) throw error;
      const here = ((data || []) as Device[]).filter((d) => d.endpoint === String(body.endpoint ?? ""));
      const sent = await send(here, "test", () => ({}));
      return reply(sent ? { ok: true, sent } : { ok: false, reason: here.length ? "push_failed" : "no_subscription" });
    }

    // 6. Somebody came into a group call: the managers who are in it now
    if (kind === "gjoin") {
      const gid = String(body.group_id ?? "").trim();
      if (!/^[0-9]{1,20}$/.test(gid)) return reply({ ok: false, error: "bad_request" }, 400);
      const t = await admin.rpc("call_join_targets", { p_gid: gid, p_auth: who.user.id });
      if (t.error) throw t.error;
      const rows = (t.data || []) as { code: string; sender: string; sender_code: string | null; gname: string | null }[];
      if (!rows.length) return reply({ ok: true, sent: 0 });
      const { data, error } = await admin.rpc("push_people", {
        p_codes: rows.map((r) => r.code), p_sender: rows[0].sender || "", p_sender_code: rows[0].sender_code, p_key: key,
      });
      if (error) throw error;
      const sent = await send((data || []) as Device[], "gjoin", () => ({ group: gid, note: "🔔 دخل المكالمة", ...(rows[0].gname ? { gname: clean(rows[0].gname, 60) } : {}) })); // the note is for phones with an older sw.js
      return reply({ ok: true, sent });
    }

    const may = await user.rpc("can_notify_all", { p_codes: codes });
    const allowed = (may.data || []) as { code: string; sender: string; sender_code: string | null }[];
    if (may.error || !allowed.length) return reply({ ok: false, error: "not_allowed" }, 403);
    const from = allowed[0];
    const { data, error } = await admin.rpc("push_people", {
      p_codes: allowed.map((a) => a.code), p_sender: from.sender || "", p_sender_code: from.sender_code, p_key: key,
    });
    if (error) throw error;
    const devices = (data || []) as Device[];
    if (!devices.length) return reply({ ok: false, reason: "no_subscription" });

    // Which group the ring is for, so a phone that muted that group shows it silently
    const groupRaw = String(body.group_id ?? "").trim();
    const group = /^[A-Za-z0-9-]{1,40}$/.test(groupRaw) ? groupRaw : "";
    const extra: Alert = {
      code: from.sender_code || "",
      ...(group ? { group } : {}),
      ...(clean(body.group_name, 60) ? { gname: clean(body.group_name, 60) } : {}),
      ...(/^[a-z]{2,12}$/.test(String(body.game ?? "")) ? { game: body.game } : {}),
      ...(!kind && title ? { note: title } : {}),
    };
    // Under which name the phone keeps it (pushTag in sw.js), so it can be taken away once it was answered elsewhere
    const tag = kind === "call" || kind === "vcall" ? `call-${extra.code}` : kind === "game" || kind === "chal" ? `game-${extra.code}`
      : (kind === "gcall" || kind === "ginv") && group ? `${kind}-${group}` : "";
    const [sent] = await Promise.all([
      send(devices, kind || (title ? "note" : "call"), () => extra),
      tag ? admin.rpc("push_rang", { p_endpoints: devices.map((d) => d.endpoint), p_tag: tag }).then((r) => { if (r.error) console.error("push_rang", r.error.message); }) : null,
    ]);
    return reply(sent ? { ok: true, sent } : { ok: false, error: "push_failed" }, sent ? 200 : 502);
  } catch (e) {
    console.error("notify error", (e as Error)?.message || e);
    return reply({ ok: false, error: "server" }, 500);
  }
});
