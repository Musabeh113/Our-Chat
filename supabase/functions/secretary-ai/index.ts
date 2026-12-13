// Our chat: "secretary-ai" Edge Function
//
// The private Secretary chat's brain. The browser sends a line the user typed,
// and this function uses Google Gemini (free tier) to understand it as one of:
//   - a reminder  -> {note, date (YYYY-MM-DD), time (HH:MM), daily}
//   - a support / FAQ question about the app -> a short answer in the user's language
//   - neither     -> handled on the phone as a plain saved note
//
// The Gemini API key lives ONLY here as a Supabase secret; it is never sent to
// the browser. If the key is missing or Gemini fails, we return ok:false and the
// app silently falls back to its own offline reminder parsing, so the Secretary
// never breaks.
//
// Deploy with JWT verification OFF (the app uses the publishable key); we still
// require and verify the signed-in user below:
//   supabase functions deploy secretary-ai --no-verify-jwt
//
// Secrets it reads:
//   SUPABASE_URL, SUPABASE_ANON_KEY (set by Supabase)
//   GEMINI_API_KEY (you add this one)

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") || "";
const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") || "gemini-2.0-flash";

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Best-effort, per-instance throttle so one signed-in user can't hammer the key.
const hits = new Map<string, number[]>();
const MAX_PER_MIN = 15;
function throttled(uid: string): boolean {
  const now = Date.now();
  const arr = (hits.get(uid) || []).filter((t) => now - t < 60_000);
  if (arr.length >= MAX_PER_MIN) { hits.set(uid, arr); return true; }
  arr.push(now); hits.set(uid, arr);
  if (hits.size > 5000) hits.clear();
  return false;
}

// Short, factual knowledge the model answers support questions from. Keep it
// accurate: the model is told not to invent features beyond this.
const APP_FACTS = `
تطبيق "دردشتنا" (Our-Chat): تطبيق محادثة مجاني يعمل في المتصفح وكتطبيق على الشاشة الرئيسية (PWA).
- التسجيل بالبريد الإلكتروني أو بحساب Google، بدون رقم هاتف.
- الأصدقاء: يُضاف كل صديق برمز صداقة (مثل FAM-XXXX) أو برمز QR، أو عبر "إضافة من بجانبي".
- التشفير التام بين الطرفين (E2EE): الرسائل النصية الفردية ووسائط المحادثات الفردية والجماعية مشفّرة. يوجد "رقم أمان" للتأكد من هوية الطرف الآخر، ونسخ احتياطي للمفتاح بكلمة مرور أو بربط جهاز ثانٍ عبر رمز صالح 9 دقائق.
- تبويب الأمان 🔐: قفل التطبيق برمز من 4 أرقام مع بصمة/وجه، قائمة الأجهزة وتسجيل خروجها، والتحقق بخطوتين (كلمة مرور إضافية). إعادة تعيين كلمة المرور تُرسل رمزاً إلى البريد.
- المراسلة: قصص 24 ساعة، تفاعلات بالإيموجي، رسائل تختفي ⏳، كتم وحظر، مسح المحادثة، تصويت في المجموعات.
- الألعاب والاجتماعيات: إنجازات، ثيمات وإطارات "شكلك"، نسخ احتياطي إلى Google Drive، تحدّيات ولوحة متصدّرين، شطرنج، لعبة Block Blast، قائمة "جاهزون للعب الآن"، تنبيهات الصلاة (تُضاف من المتجر داخل التطبيق).
- اللغات: العربية والإنجليزية والأمهرية.
- السكرتير الخاص: يحفظ الملاحظات ويضبط المُذكّرات على هذا الجهاز وينبّه في وقتها.
`.trim();

function buildPrompt(text: string, nowLocal: string, lang: string): string {
  const langName = lang === "en" ? "English" : lang === "am" ? "Amharic (አማርኛ)" : "Arabic (العربية)";
  return `You are the in-app assistant ("السكرتير الخاص") of the chat app described below.
The user's current local date-time is: ${nowLocal} (ISO, user's own timezone; use it to resolve relative dates like "tomorrow", "in two hours", "next Friday").

Decide what the user's message is and reply with STRICT JSON only, matching this shape:
{"kind":"reminder"|"answer"|"none","reminder":{"note":string,"date":"YYYY-MM-DD","time":"HH:MM","daily":boolean}|null,"answer":string|null}

Rules:
- kind="reminder" when the user is asking to be reminded / to schedule something. Fill reminder: "note" is the thing to remember (short, no date/time words), "date" absolute YYYY-MM-DD, "time" 24h HH:MM (default "09:00" if none given), "daily" true only if they want it every day. The date/time MUST be in the future relative to the current local date-time. reminder=null and answer=null.
- kind="answer" when the user is asking a question about HOW TO USE this app, its features, or needs technical support. Put a short, friendly, correct answer in "answer", written in ${langName}. Answer ONLY from the facts below; if the facts don't cover it, say briefly (in ${langName}) that you're not sure and suggest where in the app to look. Never invent features, prices, or settings. reminder=null.
- kind="none" for anything else (a plain note, chit-chat, something to just save). answer=null, reminder=null.
- Output JSON only. No markdown, no code fences, no extra text.

App facts:
${APP_FACTS}

User message:
${JSON.stringify(text)}`;
}

type AIOut = {
  kind: "reminder" | "answer" | "none";
  reminder: { note: string; date: string; time: string; daily: boolean } | null;
  answer: string | null;
};

function extractJson(s: string): AIOut | null {
  if (!s) return null;
  let t = s.trim();
  // Strip code fences if the model added them despite instructions.
  t = t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  if (a < 0 || b < a) return null;
  try {
    const o = JSON.parse(t.slice(a, b + 1));
    const kind = o.kind === "reminder" || o.kind === "answer" ? o.kind : "none";
    let reminder = null;
    if (kind === "reminder" && o.reminder && typeof o.reminder === "object") {
      const r = o.reminder;
      reminder = {
        note: String(r.note ?? "").slice(0, 200),
        date: String(r.date ?? "").slice(0, 10),
        time: String(r.time ?? "09:00").slice(0, 5),
        daily: !!r.daily,
      };
    }
    const answer = kind === "answer" && o.answer != null ? String(o.answer).slice(0, 1500) : null;
    return { kind, reminder, answer };
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ ok: false, error: "bad_request" }, 405);

  const auth = req.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/.test(auth)) return reply({ ok: false, error: "not_signed_in" }, 401);

  if (!GEMINI_API_KEY) return reply({ ok: false, error: "no_key" });

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty */ }
  const text = String(body.text ?? "").trim().slice(0, 1000);
  const nowLocal = String(body.now ?? "").slice(0, 25) || new Date().toISOString().slice(0, 16);
  const langRaw = String(body.lang ?? "ar");
  const lang = langRaw === "en" || langRaw === "am" ? langRaw : "ar";
  if (!text) return reply({ ok: false, error: "empty" });

  // Verify the caller is a signed-in user of this project.
  const user = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: who } = await user.auth.getUser(auth.replace(/^Bearer\s+/, ""));
  if (!who?.user) return reply({ ok: false, error: "not_signed_in" }, 401);
  if (throttled(who.user.id)) return reply({ ok: false, error: "too_many" }, 429);

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const payload = {
    contents: [{ role: "user", parts: [{ text: buildPrompt(text, nowLocal, lang) }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 700, responseMimeType: "application/json" },
  };

  let gres: Response;
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 12_000);
    gres = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    clearTimeout(to);
  } catch {
    return reply({ ok: false, error: "upstream" });
  }
  if (!gres.ok) return reply({ ok: false, error: "upstream", status: gres.status });

  let gjson: any = null;
  try { gjson = await gres.json(); } catch { return reply({ ok: false, error: "parse" }); }
  const outText = gjson?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? "").join("") ?? "";
  const parsed = extractJson(outText);
  if (!parsed) return reply({ ok: false, error: "parse" });

  return reply({ ok: true, kind: parsed.kind, reminder: parsed.reminder, answer: parsed.answer });
});
