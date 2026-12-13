// Our chat: "account" Edge Function
// Creates accounts, upgrades old accounts to Supabase Auth on their first
// sign-in, finishes sign-up for people who sign in with Google, deletes an
// account when its owner asks, and handles password reset by email code. It runs with the
// service role key, so none of this logic or data is exposed in the browser.
//
// Deploy with JWT verification OFF (the app uses the new publishable key,
// which is not a JWT):  supabase functions deploy account --no-verify-jwt
//
// Secrets it reads (Supabase sets the first two for you):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//   AUTH_EMAIL_DOMAIN (optional, default "accounts.ourchat.invalid")
//   RESET_EMAIL_FUNCTION (optional, default "send-reset-code")

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const EMAIL_DOMAIN = Deno.env.get("AUTH_EMAIL_DOMAIN") || "accounts.ourchat.invalid";
const RESET_EMAIL_FUNCTION = Deno.env.get("RESET_EMAIL_FUNCTION") || "send-reset-code";

const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_RESEND_MS = 60 * 1000;
const MAX_CODE_TRIES = 5;
const MAX_LOGIN_FAILS = 10;
const LOGIN_LOCK_MS = 15 * 60 * 1000;

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Body = Record<string, unknown>;

function reply(body: Body, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}
const ok = (extra: Body = {}) => reply({ ok: true, ...extra });
const fail = (error: string) => reply({ ok: false, error });

// Same as the app: turn Arabic and Persian digits into 0-9
function normDigits(s: unknown): string {
  return String(s ?? "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
}
const cleanUser = (s: unknown) => String(s ?? "").trim().replace(/\s+/g, " ");
const cleanEmail = (s: unknown) => String(s ?? "").trim().toLowerCase();
const isEmail = (s: string) => /^\S+@\S+\.\S+$/.test(s);
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => "\\" + c);

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The made-up sign-in address. It is random, so looking up a name at
// sign-in reveals nothing about the person (not even their friend code).
function newAuthEmail(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return "u-" + hex + "@" + EMAIL_DOMAIN;
}

function randomFamCode(): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return "FAM-" + Array.from(bytes, (b) => abc[b % abc.length]).join("");
}

// Reset codes are kept as a keyed hash, so the table never holds a code that
// works. The key is the service role key, which only the server has.
let codeKey: CryptoKey | null = null;
async function codeHash(username: string, code: string): Promise<string> {
  if (!codeKey) {
    codeKey = await crypto.subtle.importKey(
      "raw", new TextEncoder().encode("ourchat-reset|" + SERVICE_KEY),
      { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
    );
  }
  const sig = await crypto.subtle.sign("HMAC", codeKey, new TextEncoder().encode(username + "|" + code));
  return "h1:" + Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function random8Digits(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0];
  return String(10000000 + (n % 90000000));
}

interface Lookup { username: string; email: string | null; legacy: boolean; google: boolean }

async function lookup(username: string): Promise<Lookup | null> {
  const { data, error } = await admin.rpc("login_lookup", { p_user: username });
  if (error) throw error;
  return (data && data[0]) || null;
}

async function accountRow(username: string) {
  const { data, error } = await admin.from("accounts")
    .select("user, code, auth_id").eq("user", username).maybeSingle();
  if (error) throw error;
  return data as { user: string; code: string; auth_id: string | null } | null;
}

async function privateRow(username: string) {
  const { data, error } = await admin.from("account_private")
    .select("user, email, legacy_pass, fail_count, fail_at").eq("user", username).maybeSingle();
  if (error) throw error;
  return data as {
    user: string; email: string | null; legacy_pass: string | null;
    fail_count: number; fail_at: string | null;
  } | null;
}

// Create the Supabase Auth user for an old account and link it
async function linkLegacyAccount(username: string, password: string): Promise<string> {
  const email = newAuthEmail();
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { username },
  });
  if (error || !data.user) throw error || new Error("create_user_failed");
  const uid = data.user.id;
  const upd = await admin.from("accounts").update({ auth_id: uid }).eq("user", username).is("auth_id", null);
  if (upd.error) {
    await admin.auth.admin.deleteUser(uid);
    throw upd.error;
  }
  await admin.from("account_private")
    .update({ auth_id: uid, legacy_pass: null, fail_count: 0, fail_at: null }).eq("user", username);
  return email;
}

async function nameTaken(username: string): Promise<boolean> {
  // PostgREST treats "*" as a wildcard, so names with "*" are checked exactly
  const taken = username.includes("*")
    ? await admin.from("accounts").select("user").eq("user", username).limit(1)
    : await admin.from("accounts").select("user").ilike("user", escapeLike(username)).limit(1);
  if (taken.error) throw taken.error;
  return !!(taken.data && taken.data.length);
}

async function freeFamCode(): Promise<string> {
  let code = randomFamCode();
  for (let i = 0; i < 5; i++) {
    const c = await admin.from("accounts").select("code").eq("code", code).maybeSingle();
    if (!c.data) break;
    code = randomFamCode();
  }
  return code;
}

// ---------- actions ----------

// A few new accounts an hour from the same network, and a ceiling for everyone,
// so a program can't make thousands of fake accounts.
const SIGNUPS_PER_IP_HOUR = 5;
const SIGNUPS_ALL_HOUR = 300;
function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") || "";
  return (req.headers.get("cf-connecting-ip") || fwd.split(",")[0] || "unknown").trim();
}
async function signupAllowed(req: Request): Promise<string | null> {
  const ipHash = await sha256Hex("ourchat-signup|" + clientIp(req));
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const mine = await admin.from("signup_log").select("at", { count: "exact", head: true })
    .eq("ip_hash", ipHash).gte("at", since);
  if (mine.error) throw mine.error;
  if ((mine.count ?? 0) >= SIGNUPS_PER_IP_HOUR) return null;
  const all = await admin.from("signup_log").select("at", { count: "exact", head: true }).gte("at", since);
  if (all.error) throw all.error;
  if ((all.count ?? 0) >= SIGNUPS_ALL_HOUR) return null;
  return ipHash;
}
async function noteSignup(ipHash: string) {
  await admin.from("signup_log").insert({ ip_hash: ipHash });
  await admin.from("signup_log").delete().lt("at", new Date(Date.now() - 2 * 86_400_000).toISOString());
}

async function signup(req: Request, b: Body): Promise<Response> {
  const username = cleanUser(b.username);
  const password = normDigits(b.password);
  const email = cleanEmail(b.email);
  if (!username || username.length > 40) return fail("bad_username");
  if (password.length < 8) return fail("short_password");
  if (email && !isEmail(email)) return fail("bad_email");

  if (await nameTaken(username)) return fail("taken");
  const ipHash = await signupAllowed(req);
  if (!ipHash) return fail("too_many");
  const code = await freeFamCode();

  const authEmail = newAuthEmail();
  const created = await admin.auth.admin.createUser({
    email: authEmail, password, email_confirm: true, user_metadata: { username },
  });
  if (created.error || !created.data.user) throw created.error || new Error("create_user_failed");
  const uid = created.data.user.id;

  const ins = await admin.from("accounts").insert({
    user: username, name: username, code, friends: [], auth_id: uid,
    date: new Date().toLocaleDateString("ar"),
  });
  if (ins.error) {
    await admin.auth.admin.deleteUser(uid);
    if (ins.error.code === "23505") return fail("taken");
    throw ins.error;
  }
  const priv = await admin.from("account_private").insert({ user: username, auth_id: uid, email: email || null });
  if (priv.error) console.error("account_private insert failed", priv.error);
  await noteSignup(ipHash);
  return ok({ email: authEmail, username });
}

// Old accounts: check the old password hash once, then move to Supabase Auth
async function migrate(b: Body): Promise<Response> {
  const raw = String(b.password ?? "");
  const lk = await lookup(cleanUser(b.username));
  if (!lk) return fail("not_found");
  if (lk.google) return fail("google_account");
  if (!lk.legacy) return ok({ email: lk.email, username: lk.username });

  const acc = await accountRow(lk.username);
  const priv = await privateRow(lk.username);
  if (!acc || !priv || !priv.legacy_pass) return fail("wrong_password");

  if (priv.fail_count >= MAX_LOGIN_FAILS && priv.fail_at &&
      Date.now() - new Date(priv.fail_at).getTime() < LOGIN_LOCK_MS) {
    return fail("too_many");
  }

  // The stored old hash is wrapped in bcrypt; the database checks it
  const candidates = [...new Set([raw, normDigits(raw), raw.trim(), normDigits(raw.trim())])].filter((c) => c);
  const hashes = await Promise.all(candidates.map((c) => sha256Hex(c)));
  const chk = await admin.rpc("legacy_pass_match", { p_user: lk.username, p_hashes: hashes });
  if (chk.error) throw chk.error;
  const hit = hashes.indexOf(String(chk.data ?? ""));
  const matched: string | null = hit >= 0 ? candidates[hit] : null;
  if (!matched) {
    const recent = priv.fail_at && Date.now() - new Date(priv.fail_at).getTime() < LOGIN_LOCK_MS;
    await admin.from("account_private").update({
      fail_count: recent ? priv.fail_count + 1 : 1, fail_at: new Date().toISOString(),
    }).eq("user", lk.username);
    return fail("wrong_password");
  }

  const email = await linkLegacyAccount(lk.username, normDigits(matched));
  return ok({ email, username: lk.username });
}

async function resetRequest(b: Body): Promise<Response> {
  const email = cleanEmail(b.email);
  const lk = await lookup(cleanUser(b.username));
  if (!lk) return fail("not_found");
  if (lk.google) return fail("google_account");
  const priv = await privateRow(lk.username);
  if (!priv || !priv.email) return fail("no_email");
  if (priv.email.trim().toLowerCase() !== email) return fail("email_mismatch");

  const last = await admin.from("reset_codes").select("created_at")
    .eq("username", lk.username).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (last.data && Date.now() - new Date(last.data.created_at).getTime() < CODE_RESEND_MS) {
    return fail("wait");
  }

  const code = random8Digits();
  const now = new Date();
  await admin.from("reset_codes").delete().eq("username", lk.username);
  const ins = await admin.from("reset_codes").insert({
    username: lk.username, code: await codeHash(lk.username, code), attempts: 0,
    created_at: now.toISOString(), expires_at: new Date(now.getTime() + CODE_TTL_MS).toISOString(),
  });
  if (ins.error) throw ins.error;

  const sent = await fetch(`${SUPABASE_URL}/functions/v1/${RESET_EMAIL_FUNCTION}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${SERVICE_KEY}`,
      "apikey": SERVICE_KEY,
    },
    body: JSON.stringify({ username: lk.username, email: priv.email, code }),
  }).catch(() => null);
  if (!sent || !sent.ok) return fail("send_failed");
  return ok({ username: lk.username });
}

// Checks the code; counts wrong tries
async function checkCode(username: string, code: string): Promise<string | null> {
  const { data, error } = await admin.from("reset_codes").select("*")
    .eq("username", username).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  if (!data) return "bad_code";
  if (Date.now() > new Date(data.expires_at).getTime()) return "expired";
  if ((data.attempts ?? 0) >= MAX_CODE_TRIES) return "too_many";
  if (!sameText(String(data.code), await codeHash(username, code))) {
    await admin.from("reset_codes").update({ attempts: (data.attempts ?? 0) + 1 })
      .eq("username", username).eq("created_at", data.created_at);
    return "bad_code";
  }
  return null;
}

// Someone signed in with Google for the first time: they pick a name, and
// this makes their account. The Google session proves who they are.
async function googleFinish(req: Request, b: Body): Promise<Response> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return fail("no_session");
  const got = await admin.auth.getUser(token);
  const user = got.data && got.data.user;
  if (got.error || !user) return fail("no_session");
  const meta = (user.app_metadata || {}) as { provider?: string; providers?: string[] };
  const providers = meta.providers || (meta.provider ? [meta.provider] : []);
  if (user.is_anonymous || !providers.includes("google")) return fail("not_google");

  const mine = await admin.from("accounts").select("user").eq("auth_id", user.id).maybeSingle();
  if (mine.error) throw mine.error;
  if (mine.data) return ok({ username: mine.data.user });

  const username = cleanUser(b.username);
  if (!username || username.length > 40) return fail("bad_username");
  if (await nameTaken(username)) return fail("taken");
  const ipHash = await signupAllowed(req);
  if (!ipHash) return fail("too_many");
  const code = await freeFamCode();

  const ins = await admin.from("accounts").insert({
    user: username, name: username, code, friends: [], auth_id: user.id,
    date: new Date().toLocaleDateString("ar"),
  });
  if (ins.error) {
    if (ins.error.code === "23505") return fail("taken");
    throw ins.error;
  }
  const priv = await admin.from("account_private").insert({ user: username, auth_id: user.id, email: null });
  if (priv.error) console.error("account_private insert failed", priv.error);
  await noteSignup(ipHash);
  return ok({ username });
}

// Two-step verification: an account with an extra password may only act from a
// session that has entered it. The token was already checked by getUser above;
// here we only read its session id.
function jwtSessionId(token: string): string {
  try {
    const part = token.split(".")[1] || "";
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
    const sid = String((JSON.parse(json) as { session_id?: string }).session_id || "");
    return /^[0-9a-f-]{36}$/i.test(sid) ? sid : "";
  } catch (_) {
    return "";
  }
}
async function tfaPassed(token: string, uid: string): Promise<boolean> {
  const on = await admin.from("account_tfa").select("auth_id").eq("auth_id", uid).maybeSingle();
  if (on.error) throw on.error;
  if (!on.data) return true;
  const sid = jwtSessionId(token);
  if (!sid) return false;
  const ses = await admin.from("tfa_sessions").select("session_id").eq("session_id", sid).eq("auth_id", uid).maybeSingle();
  if (ses.error) throw ses.error;
  return !!ses.data;
}

// Someone deletes their own account from inside the app. Their signed-in
// session proves who they are, and they type their name to confirm.
// Files go first, then the data (one transaction), then the sign-in user.
async function deleteAccount(req: Request, b: Body): Promise<Response> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return fail("no_session");
  const got = await admin.auth.getUser(token);
  const user = got.data && got.data.user;
  if (got.error || !user) return fail("no_session");
  if (user.is_anonymous) return fail("guest");
  if (!(await tfaPassed(token, user.id))) return fail("tfa_required");

  const acc = await admin.from("accounts").select("user").eq("auth_id", user.id).maybeSingle();
  if (acc.error) throw acc.error;
  if (!acc.data) return fail("not_found");
  const username = String(acc.data.user);
  if (cleanUser(b.confirm).toLowerCase() !== username.toLowerCase()) return fail("confirm_mismatch");

  for (let round = 0; round < 50; round++) {
    const paths = await admin.rpc("account_media_paths", { p_uid: user.id });
    if (paths.error) throw paths.error;
    const list = ((paths.data || []) as unknown[]).map(String).filter(Boolean);
    if (!list.length) break;
    for (let i = 0; i < list.length; i += 100) {
      const rm = await admin.storage.from("chat-media").remove(list.slice(i, i + 100));
      if (rm.error) throw rm.error;
    }
  }

  // Check again right before the data goes: another device may have turned on
  // two-step verification while the files were being removed.
  if (!(await tfaPassed(token, user.id))) return fail("tfa_required");
  const del = await admin.rpc("delete_account_data", { p_uid: user.id });
  if (del.error) throw del.error;
  await admin.from("tfa_sessions").delete().eq("auth_id", user.id);
  await admin.from("account_tfa").delete().eq("auth_id", user.id);
  const du = await admin.auth.admin.deleteUser(user.id);
  if (du.error) console.error("delete_account: auth user not removed", du.error);
  return ok({ username });
}

async function resetVerify(b: Body): Promise<Response> {
  const username = cleanUser(b.username);
  const code = normDigits(b.code).replace(/\D/g, "");
  if (!username || !/^\d{8}$/.test(code)) return fail("bad_code");
  const problem = await checkCode(username, code);
  return problem ? fail(problem) : ok();
}

async function resetConfirm(b: Body): Promise<Response> {
  const username = cleanUser(b.username);
  const code = normDigits(b.code).replace(/\D/g, "");
  const password = normDigits(b.password);
  if (!username || !/^\d{8}$/.test(code)) return fail("bad_code");
  if (password.length < 8) return fail("short_password");
  const problem = await checkCode(username, code);
  if (problem) return fail(problem);

  const acc = await accountRow(username);
  if (!acc) return fail("not_found");
  let email: string;
  let tfaCleared = false;
  if (acc.auth_id) {
    const upd = await admin.auth.admin.updateUserById(acc.auth_id, { password });
    if (upd.error || !upd.data.user) throw upd.error || new Error("update_failed");
    email = upd.data.user.email!;
    await admin.from("account_private").update({ fail_count: 0, fail_at: null }).eq("user", username);
    // The email code proves the owner: drop the extra password and sign out every device.
    const tr = await admin.rpc("tfa_admin_email_reset", { p_uid: acc.auth_id });
    if (tr.error) console.error("tfa_admin_email_reset", tr.error.message);
    else tfaCleared = tr.data === true;
  } else {
    email = await linkLegacyAccount(username, password);
  }
  await admin.from("reset_codes").delete().eq("username", username);
  return ok({ email, username, tfa_cleared: tfaCleared });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail("bad_request");
  let body: Body;
  try { body = await req.json(); } catch { return fail("bad_request"); }
  try {
    switch (body.action) {
      case "signup": return await signup(req, body);
      case "migrate": return await migrate(body);
      case "reset_request": return await resetRequest(body);
      case "reset_verify": return await resetVerify(body);
      case "reset_confirm": return await resetConfirm(body);
      case "google_finish": return await googleFinish(req, body);
      case "delete_account": return await deleteAccount(req, body);
      default: return fail("bad_request");
    }
  } catch (e) {
    console.error("account function error", body.action, e);
    return fail("server");
  }
});
