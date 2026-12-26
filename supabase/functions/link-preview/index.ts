// Our chat: "link-preview" Edge Function
// A signed-in person sends one web address ({ url }) and gets back the page's title, a few of its words and the site's name.
// No picture: the phone shows only words, so the site never sees who reads the chat.
//
// Care for the server's own network: only http(s) on the usual ports, never an address that leads inside
// (the host's every IP is looked up first, and again after each redirect), at most 3 redirects, 5 seconds, 400 KB.
// A few times a minute for each person.
//
// Deploy with JWT verification OFF (the function checks the sign-in itself, like notify):
//   supabase functions deploy link-preview --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const PER_MINUTE = 30;
const MAX_BYTES = 400_000;
const hits = new Map<string, number[]>();
function tooMany(id: string): boolean {
  const now = Date.now(), list = (hits.get(id) || []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(id, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < 60_000)) hits.delete(k);
  return list.length > PER_MINUTE;
}

function privateV4(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}
function privateV6(ip: string): boolean {
  const s = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (s === "::" || s === "::1") return true;
  const v4 = /::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (v4) return privateV4(v4[1]);
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(s) || s.startsWith("64:ff9b") || s.startsWith("2001:db8");
}
async function safeHost(host: string): Promise<boolean> {
  const h = host.toLowerCase().replace(/\.$/, "");
  if (!h || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".")) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) return !privateV4(h);
  if (h.includes(":") || h.startsWith("[")) return !privateV6(h);
  if (/^[0-9x.]+$/.test(h)) return false; // odd ways of writing a number
  const ips: string[] = [];
  for (const kind of ["A", "AAAA"] as const) {
    try { ips.push(...(await Deno.resolveDns(h, kind)) as string[]); } catch { /* none of this kind */ }
  }
  return ips.length > 0 && ips.every((ip) => (ip.includes(":") ? !privateV6(ip) : !privateV4(ip)));
}
async function okUrl(raw: string): Promise<URL | null> {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== "80" && u.port !== "443") return null;
  return (await safeHost(u.hostname)) ? u : null;
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function unent(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}
const tidy = (s: string | undefined, max: number) => unent(String(s ?? "")).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, max);
function meta(html: string, names: string[]): string | undefined {
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const key = /\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    if (!key || !names.includes(key)) continue;
    const val = /\bcontent\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? /\bcontent\s*=\s*'([^']*)'/i.exec(tag)?.[1];
    if (val && val.trim()) return val;
  }
  return undefined;
}

async function readSome(res: Response): Promise<string> {
  const r = res.body?.getReader();
  if (!r) return "";
  const parts: Uint8Array[] = [];
  let n = 0;
  while (n < MAX_BYTES) {
    const { value, done } = await r.read();
    if (done || !value) break;
    parts.push(value);
    n += value.length;
  }
  try { await r.cancel(); } catch { /* already done */ }
  const all = new Uint8Array(Math.min(n, MAX_BYTES));
  let at = 0;
  for (const p of parts) { const take = p.subarray(0, all.length - at); all.set(take, at); at += take.length; if (at >= all.length) break; }
  const cs = /charset=([\w-]+)/i.exec(res.headers.get("content-type") || "")?.[1] || "utf-8";
  try { return new TextDecoder(cs).decode(all); } catch { return new TextDecoder().decode(all); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ ok: false, error: "bad_request" }, 405);
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const who = token ? await admin.auth.getUser(token).catch(() => null) : null;
  const uid = who?.data?.user?.id;
  if (!uid) return reply({ ok: false, error: "sign_in" }, 401);
  if (tooMany(uid)) return reply({ ok: false, error: "busy" }, 429);

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty */ }
  const raw = String(body.url ?? "").trim();
  if (!raw || raw.length > 2000) return reply({ ok: false, error: "bad_url" }, 400);

  try {
    let u = await okUrl(raw);
    const until = Date.now() + 5000;
    for (let hop = 0; u && hop <= 3; hop++) {
      const left = until - Date.now();
      if (left <= 0) break;
      const res = await fetch(u, {
        redirect: "manual",
        signal: AbortSignal.timeout(left),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; OurChatPreview/1.0; +https://musabeh113.github.io/Our-Chat/)", "Accept": "text/html,application/xhtml+xml" },
      });
      if (res.status >= 300 && res.status < 400) {
        const to = res.headers.get("location");
        try { await res.body?.cancel(); } catch { /* nothing */ }
        u = to ? await okUrl(new URL(to, u).toString()) : null;
        continue;
      }
      if (!res.ok || !/text\/html|application\/xhtml/i.test(res.headers.get("content-type") || "")) {
        try { await res.body?.cancel(); } catch { /* nothing */ }
        break;
      }
      const html = await readSome(res);
      const t = tidy(meta(html, ["og:title", "twitter:title"]) ?? /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1], 160);
      const d = tidy(meta(html, ["og:description", "twitter:description", "description"]), 300);
      const s = tidy(meta(html, ["og:site_name", "application-name"]), 60);
      if (!t && !d) break;
      return reply({ ok: true, t, d, s });
    }
  } catch (e) {
    console.error("link-preview", (e as Error)?.message || e);
  }
  return reply({ ok: false, error: "none" });
});
