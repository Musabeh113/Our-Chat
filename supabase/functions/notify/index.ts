// Our chat: "notify" Edge Function
// Sends a call or invite notification to someone's phone (Web Push), but only
// to a friend or someone you share a group with, with your real name as the
// sender, and a few times a minute at most. This replaces "dynamic-handler",
// which sent a push to anyone, under any name, for anyone who called it.
//
// Deploy with JWT verification OFF (the app uses the publishable key):
//   supabase functions deploy notify --no-verify-jwt
//
// Secrets it reads:
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (set by Supabase)
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (already set for dynamic-handler)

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
const MAX_PER_MINUTE = 20;

webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);
const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ ok: false, error: "bad_request" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/.test(auth)) return reply({ ok: false, error: "not_signed_in" }, 401);

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty body */ }
  const target = String(body.target_code ?? "").trim().toUpperCase();
  const title = String(body.title ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  // Which group the ring is for, so a phone that muted that group shows it silently
  const groupRaw = String(body.group_id ?? "").trim();
  const group = /^[A-Za-z0-9-]{1,40}$/.test(groupRaw) ? groupRaw : "";
  if (!/^[A-Z]+-[A-Z0-9]{3,20}$/.test(target)) return reply({ ok: false, error: "bad_request" }, 400);

  const user = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: who } = await user.auth.getUser(auth.replace(/^Bearer\s+/, ""));
  if (!who?.user) return reply({ ok: false, error: "not_signed_in" }, 401);

  const { data: rows, error } = await user.rpc("can_notify", { p_target_code: target });
  const row = Array.isArray(rows) ? rows[0] : rows;
  if (error || !row?.ok) return reply({ ok: false, error: "not_allowed" }, 403);

  // Rate limit: a few rings a minute per person
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await admin.from("notify_log").select("id", { count: "exact", head: true })
    .eq("auth_id", who.user.id).gte("at", since);
  if ((count ?? 0) >= MAX_PER_MINUTE) return reply({ ok: false, error: "too_many" }, 429);
  await admin.from("notify_log").insert({ auth_id: who.user.id });
  await admin.from("notify_log").delete().lt("at", new Date(Date.now() - 86_400_000).toISOString());

  const { data: acc } = await admin.from("accounts").select("push_sub").eq("code", target).maybeSingle();
  if (!acc?.push_sub) return reply({ ok: false, reason: "no_subscription" });

  const sender = String(row.sender || "صديق");
  const payload = JSON.stringify({
    title: "دردشتنا 📞",
    body: title ? `${sender}: ${title}` : `مكالمة صوتية واردة من ${sender}`,
    callerCode: String(row.sender_code || ""),
    ...(group ? { group } : {}),
  });
  try {
    await webpush.sendNotification(acc.push_sub, payload);
  } catch (e) {
    const status = (e as { statusCode?: number })?.statusCode;
    if (status === 404 || status === 410) {
      // The phone dropped this subscription; forget it so we stop trying
      await admin.from("accounts").update({ push_sub: null }).eq("code", target);
      return reply({ ok: false, reason: "no_subscription" });
    }
    return reply({ ok: false, error: "push_failed" }, 502);
  }
  return reply({ ok: true });
});
