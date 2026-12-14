// Our chat: "turn" Edge Function
// Hands out short-lived call relay (TURN) credentials to signed-in people and
// approved guests. The provider key stays here on the server, never in the
// public page. Two free providers are supported; pick one by setting its
// secrets. Cloudflare is recommended (1000 GB/month free, global, reliable).
//
// Deploy with JWT verification OFF (the app sends the publishable key; this
// function checks the user's token itself):
//   supabase functions deploy turn --no-verify-jwt
//
// Secrets it reads (set these in Supabase, never in chat):
//   SUPABASE_URL, SUPABASE_ANON_KEY   (set by Supabase automatically)
//   -- Cloudflare (recommended) --
//   CF_TURN_KEY_ID        the TURN key id from Cloudflare (Realtime > TURN keys)
//   CF_TURN_API_TOKEN     the API token paired with that TURN key
//   -- Metered (alternative) --
//   METERED_API_KEY       your Metered API key
//   METERED_DOMAIN        your Metered app domain, e.g. "dardashatna.metered.live"
// If both are set, Cloudflare is used. If neither, the app falls back to the
// public STUN/TURN list it already ships with.

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const CF_TURN_KEY_ID = Deno.env.get("CF_TURN_KEY_ID") || "";
const CF_TURN_API_TOKEN = Deno.env.get("CF_TURN_API_TOKEN") || "";
const METERED_API_KEY = Deno.env.get("METERED_API_KEY") || "";
const METERED_DOMAIN = (Deno.env.get("METERED_DOMAIN") || "").replace(/^https?:\/\//, "").replace(/\/+$/, "");

// How long the handed-out credentials stay valid (seconds). A day is plenty for
// a call and keeps the app from asking again mid-conversation.
const TTL = 86400;

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Fetch a provider and read its JSON under one deadline. The timeout stays
// active through the body read (not just the headers), so a provider that
// sends headers and then stalls still returns null in time for the caller to
// fall back. Any transport failure (DNS, reset, timeout) returns null too.
const FETCH_TIMEOUT_MS = 5000;
async function fetchJsonOrNull(url: string, init?: RequestInit): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...(init || {}), signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch (_e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// A URL a browser accepts for RTCPeerConnection: a stun:/turn:/turns: string.
function iceUrlOk(u: unknown): boolean {
  return typeof u === "string" && /^(stuns?|turns?):/i.test(u);
}

// Keep only entries a browser can actually use: "urls" must be a valid
// stun/turn URL, or an array whose every entry is one. A response with an
// empty or malformed URL otherwise counts as success, skips the fallback, and
// makes RTCPeerConnection reject the whole ICE config in the browser.
function validIce(list: unknown): unknown[] | null {
  if (!Array.isArray(list)) return null;
  const good = list.filter((s) => {
    if (!s || typeof s !== "object") return false;
    const u = (s as { urls?: unknown }).urls;
    if (typeof u === "string") return iceUrlOk(u);
    return Array.isArray(u) && u.length > 0 && u.every(iceUrlOk);
  });
  return good.length > 0 ? good : null;
}

// Cloudflare Realtime: ask for short-lived ICE servers tied to our TURN key.
async function cloudflareIce(): Promise<unknown[] | null> {
  const data = await fetchJsonOrNull(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(CF_TURN_KEY_ID)}/credentials/generate-ice-servers`,
    {
      method: "POST",
      headers: { "Authorization": `Bearer ${CF_TURN_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: TTL }),
    },
  );
  if (!data || typeof data !== "object") return null;
  // The endpoint returns { iceServers: {...} } or { iceServers: [...] }.
  let ice = (data as { iceServers?: unknown }).iceServers;
  if (ice && !Array.isArray(ice)) ice = [ice];
  return validIce(ice);
}

// Metered: fetch its ready-made list of ICE servers.
async function meteredIce(): Promise<unknown[] | null> {
  const list = await fetchJsonOrNull(
    `https://${METERED_DOMAIN}/api/v1/turn/credentials?apiKey=${encodeURIComponent(METERED_API_KEY)}`,
  );
  return validIce(list);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ ok: false, error: "bad_request" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/.test(auth)) return reply({ ok: false, error: "not_signed_in" }, 401);

  const user = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: who } = await user.auth.getUser(auth.replace(/^Bearer\s+/, ""));
  if (!who?.user) return reply({ ok: false, error: "not_signed_in" }, 401);
  const { data: allowed, error } = await user.rpc("can_use_turn");
  if (error || allowed !== true) return reply({ ok: false, error: "not_allowed" }, 403);

  const haveCloudflare = !!CF_TURN_KEY_ID && !!CF_TURN_API_TOKEN;
  const haveMetered = !!METERED_API_KEY && !!METERED_DOMAIN;
  if (!haveCloudflare && !haveMetered) return reply({ ok: false, error: "not_configured" }, 500);

  let ice: unknown[] | null = null;
  if (haveCloudflare) ice = await cloudflareIce();
  if (!ice && haveMetered) ice = await meteredIce();
  if (!ice) return reply({ ok: false, error: "relay_unavailable" }, 502);
  return reply({ ok: true, iceServers: ice });
});
