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
// One or more model ids to try in order (comma-separated via the GEMINI_MODEL
// secret). Google retires model names over time; trying a short list means a
// retired primary model falls back to the next instead of breaking the assistant.
// gemini-3.5-flash-lite barely "thinks" and answers in ~1-3s; gemini-3.8-flash
// thinks at medium by default and takes 15-20s, so it is only a fallback.
const GEMINI_MODELS = (Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite,gemini-3.8-flash")
  .split(",").map((s) => s.trim()).filter(Boolean);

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
- إلغاء مُذكّر: افتح قائمة التذكيرات ("عرض التذكيرات") واحذف ما تريد، أو اكتب للمساعد مثل «ألغِ تذكير الاجتماع» أو «ألغِ كل التذكيرات».
`.trim();

function buildPrompt(text: string, nowLocal: string, lang: string): string {
  const langName = lang === "en" ? "English" : lang === "am" ? "Amharic (አማርኛ)" : "Arabic (العربية)";
  return `You are the in-app assistant ("السكرتير الخاص") of the chat app described below.
The user's current local date-time is: ${nowLocal} (ISO, user's own timezone; use it to resolve relative dates like "tomorrow", "in two hours", "next Friday").

Decide what the user's message is and reply with STRICT JSON only, matching this shape:
{"kind":"reminder"|"answer"|"cancel"|"none","reminder":{"note":string,"date":"YYYY-MM-DD","time":"HH:MM","daily":boolean}|null,"answer":string|null,"cancel":{"all":boolean,"match":string}|null}

Rules:
- kind="reminder" when the user is asking to be reminded / to schedule something NEW. Do NOT use "reminder" when the user is asking to cancel, stop, delete or remove an existing reminder. Fill reminder: "note" is the thing to remember (short, no date/time words), "date" absolute YYYY-MM-DD, "time" 24h HH:MM (default "09:00" if none given), "daily" true only if they want it every day. The date/time MUST be in the future relative to the current local date-time. cancel=null, answer=null.
- kind="cancel" when the user asks to cancel / stop / delete / remove an existing reminder (e.g. "ألغِ التذكير", "احذف تذكير الاجتماع", "أوقف كل التذكيرات", "لا تذكرني بكذا", "cancel the meeting reminder"). Fill cancel: "all" true ONLY if they clearly mean every reminder; "match" = a few keywords naming which reminder (its subject/note), or "" if they didn't specify which. reminder=null, answer=null.
- kind="answer" when the user is asking a question about HOW TO USE this app, its features, or needs technical support. Put a short, friendly, correct answer in "answer", written in ${langName}. Answer ONLY from the facts below; if the facts don't cover it, say briefly (in ${langName}) that you're not sure and suggest where in the app to look. Never invent features, prices, or settings. reminder=null, cancel=null.
- kind="none" for anything else (a plain note, chit-chat, something to just save). answer=null, reminder=null, cancel=null.
- Output JSON only. No markdown, no code fences, no extra text.

App facts:
${APP_FACTS}

User message:
${JSON.stringify(text)}`;
}

type AIOut = {
  kind: "reminder" | "answer" | "cancel" | "none";
  reminder: { note: string; date: string; time: string; daily: boolean } | null;
  answer: string | null;
  cancel: { all: boolean; match: string } | null;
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
    const kind = (o.kind === "reminder" || o.kind === "answer" || o.kind === "cancel") ? o.kind : "none";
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
    let cancel = null;
    if (kind === "cancel") {
      const c = (o.cancel && typeof o.cancel === "object") ? o.cancel : {};
      cancel = { all: !!c.all, match: String(c.match ?? "").slice(0, 100) };
    }
    const answer = kind === "answer" && o.answer != null ? String(o.answer).slice(0, 1500) : null;
    return { kind, reminder, answer, cancel };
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

  const payload = {
    contents: [{ role: "user", parts: [{ text: buildPrompt(text, nowLocal, lang) }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 700, responseMimeType: "application/json" },
  };

  // Try each configured model in order; a retired/unavailable model (404) or a
  // transient error falls through to the next one.
  let gjson: any = null;
  let lastStatus = 0;
  for (const model of GEMINI_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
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
    } catch (e) {
      console.error("secai: fetch threw", model, String(e));
      continue;
    }
    if (!gres.ok) {
      lastStatus = gres.status;
      let errBody = "";
      try { errBody = (await gres.text()).slice(0, 200); } catch { /* ignore */ }
      console.error("secai: model failed", model, gres.status, errBody);
      continue;
    }
    try { gjson = await gres.json(); } catch { console.error("secai: json parse fail", model); continue; }
    break;
  }

  if (!gjson) return reply({ ok: false, error: "upstream", status: lastStatus });

  const outText = gjson?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? "").join("") ?? "";
  const parsed = extractJson(outText);
  if (!parsed) return reply({ ok: false, error: "parse" });

  return reply({ ok: true, kind: parsed.kind, reminder: parsed.reminder, answer: parsed.answer, cancel: parsed.cancel });
});
