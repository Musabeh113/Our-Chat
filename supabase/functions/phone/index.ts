// Our chat: "phone" Edge Function
// Someone confirms their own phone number: Google sends a code to it by SMS, and they type it in the app.
//
//   { action: "captcha" }             which robot check Google wants to see before it sends anything
//   { action: "send", phone, token }  sends the code
//   { action: "check", code }         the code was right, so the number is theirs
//
// The app does not ask Google itself. The key stays here, so every message passes the limits in the database first
// (phone_may_send, migration 20261230200000): ten in a day for everybody, which is what Google sends for nothing.
// Of the number the database keeps a fingerprint. The user that Google makes for it is deleted as soon as the code was right.
//
// Secret: GOOGLE_PHONE_KEY, the "Web API key" of the project in Firebase. Never write it here: this project is public.
//
// Deploy with JWT verification OFF (the app uses the publishable key):
//   supabase functions deploy phone --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const KEY = Deno.env.get("GOOGLE_PHONE_KEY") || "";
const GOOGLE = Deno.env.get("GOOGLE_PHONE_URL") || "https://identitytoolkit.googleapis.com"; // another address only to try it out
const SITE = "https://musabeh113.github.io/Our-Chat/"; // for a key that is only good for this site

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Body = Record<string, unknown>;
const reply = (body: Body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const ok = (extra: Body = {}) => reply({ ok: true, ...extra });
const fail = (error: string, extra: Body = {}) => reply({ ok: false, error, ...extra });

// ---------- Google ----------

// Google said no, and why: «CODE» or «CODE : more words»
class Refused extends Error {}
// No answer came. Nobody knows whether the message went out
class Silent extends Error {}

async function google(path: string, body?: Body, lang?: string): Promise<Body> {
  let r: Response;
  try {
    r = await fetch(`${GOOGLE}/${path}${path.includes("?") ? "&" : "?"}key=${encodeURIComponent(KEY)}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "Referer": SITE, ...(lang ? { "X-Firebase-Locale": lang } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    throw new Silent((e as Error)?.name || "network"); // not the message: the address in it holds the key
  }
  const j = await r.json().catch(() => ({})) as Body & { error?: { message?: string }; errorMessage?: string };
  if (!r.ok || j.errorMessage) throw new Refused(String(j.errorMessage || j.error?.message || r.status).replace(/AIza[\w-]+/g, "…"));
  return j;
}

function why(e: unknown): Response {
  if (!(e instanceof Refused)) {
    if (!(e instanceof Silent)) throw e;
    console.error("google did not answer", e.message);
    return fail("google", { detail: "NO_ANSWER" });
  }
  const m = e.message;
  if (/^(INVALID|MISSING)_CODE/.test(m)) return fail("bad_code");
  if (/^SESSION_EXPIRED|SESSION_INFO/.test(m)) return fail("expired");
  if (/PHONE_NUMBER/.test(m)) return fail("bad_phone");
  if (/^OPERATION_NOT_ALLOWED.*region/i.test(m)) return fail("region");
  console.error("google refused", m);
  if (/^(TOO_MANY_ATTEMPTS|QUOTA_EXCEEDED)/.test(m)) return fail("day");
  // The project is not set up yet, or the robot check did not pass. What it says helps whoever sets it up.
  return fail(/CAPTCHA|APP_CREDENTIAL/.test(m) ? "captcha" : "google", { detail: m.slice(0, 90) });
}

// ---------- what the app asks for ----------

// The stricter check only where the project insists on it. Otherwise version 2, which every project has.
async function captcha(): Promise<Response> {
  const c = await google("v2/recaptchaConfig?clientType=CLIENT_TYPE_WEB&version=RECAPTCHA_ENTERPRISE").catch(() => ({})) as {
    recaptchaKey?: string; recaptchaEnforcementState?: { provider: string; enforcementState: string }[];
  };
  const strict = (c.recaptchaEnforcementState || []).some((s) => s.provider === "PHONE_PROVIDER" && s.enforcementState === "ENFORCE");
  if (strict && c.recaptchaKey) return ok({ key: c.recaptchaKey.split("/").pop(), strict: true });
  return ok({ key: (await google("v1/recaptchaParams")).recaptchaSiteKey });
}

async function send(uid: string, b: Body): Promise<Response> {
  const phone = String(b.phone ?? ""), token = String(b.token ?? "");
  // A code reaches a mobile phone only. In the Emirates those begin with 5.
  if (!/^\+[1-9]\d{7,14}$/.test(phone) || phone.startsWith("+971") && !/^\+9715\d{8}$/.test(phone)) return fail("bad_phone");
  if (!token || token.length > 8000) return fail("captcha");
  const may = await admin.rpc("phone_may_send", { p_uid: uid, p_phone: phone });
  if (may.error) throw may.error;
  if (!may.data?.id) return fail(String(may.data?.why || "closed"));
  const sent = async (session: string | null) => {
    const r = await admin.rpc("phone_sent", { p_uid: uid, p_id: may.data.id, p_session: session });
    if (r.error) throw r.error;
  };
  try {
    const g = await google("v1/accounts:sendVerificationCode", {
      phoneNumber: phone, clientType: "CLIENT_TYPE_WEB", recaptchaVersion: "RECAPTCHA_ENTERPRISE",
      ...(b.strict ? { captchaResponse: token } : { captchaResponse: "NO_RECAPTCHA", recaptchaToken: token }),
    }, /^(ar|en|am)$/.test(String(b.lang)) ? String(b.lang) : "ar");
    if (!g.sessionInfo) throw new Refused("NO_SESSION");
    await sent(String(g.sessionInfo));
  } catch (e) {
    if (e instanceof Refused) await sent(null); // it did not go out, so it does not count
    return why(e);
  }
  return ok();
}

async function check(uid: string, b: Body): Promise<Response> {
  const code = String(b.code ?? "").replace(/\D/g, "");
  if (!/^\d{6}$/.test(code)) return fail("bad_code");
  const t = await admin.rpc("phone_try", { p_uid: uid });
  if (t.error) throw t.error;
  if (!t.data) return fail("expired"); // no code is waiting for an answer, or it was tried five times
  let g: Body;
  try {
    g = await google("v1/accounts:signInWithPhoneNumber", { sessionInfo: t.data, code });
  } catch (e) {
    return why(e);
  }
  if (g.idToken) {
    await google("v1/accounts:delete", { idToken: g.idToken })
      .catch((e) => console.error("google kept the number", (e as Error).message));
  }
  const kept = await admin.rpc("phone_keep", { p_uid: uid, p_phone: String(g.phoneNumber || "") });
  if (kept.error) throw kept.error;
  return ok({ tail: kept.data });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ ok: false, error: "bad_request" }, 405);
  let body: Body = {};
  try { body = await req.json(); } catch { /* empty body */ }
  try {
    const auth = req.headers.get("Authorization") || "";
    if (!/^Bearer\s+\S+/.test(auth)) return fail("no_session");
    const user = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // my_code answers only for an account, and only after the second step, if it has one
    const [who, code] = await Promise.all([user.auth.getUser(auth.replace(/^Bearer\s+/, "")), user.rpc("my_code")]);
    if (!who.data?.user || code.error || !code.data) return fail("no_session");
    if (!KEY) return fail("google", { detail: "NO_KEY" });

    switch (body.action) {
      case "captcha": return await captcha().catch(why);
      case "send": return await send(who.data.user.id, body);
      case "check": return await check(who.data.user.id, body);
      default: return fail("bad_request");
    }
  } catch (e) {
    console.error("phone function error", body.action, (e as Error)?.message || e);
    return fail("server");
  }
});
