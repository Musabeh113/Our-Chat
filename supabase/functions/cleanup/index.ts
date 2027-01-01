// Our chat: "cleanup" Edge Function
// Runs every half hour (started by a pg_cron job in the database). It removes
// messages whose time ran out (chats with disappearing messages switched on),
// together with their photos, videos, voice notes and files, stories once
// their selected lifetime has ended, and the files that the database put in
// media_trash (a view-once photo once it has been opened). The database hides timed stories at expiry.
// It also takes out of posts-media the files of posts that are gone (posts_media_trash), and the files
// that reached no post within a day (posts_media_sweep).
// It only ever touches things that have already expired, and it does nothing
// if it already ran in the last few minutes, so it is safe to leave open.
//
// Deploy with JWT verification OFF: supabase functions deploy cleanup --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MEDIA_PREFIX = SUPABASE_URL.replace(/\/+$/, "") + "/storage/v1/object/public/chat-media/";
const MIN_GAP_MS = 5 * 60 * 1000;
const BATCH = 200;
const ROUNDS = 10;
const STORY_GRACE_MS = 0;

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });

// A message's file is removed only when it sits in that chat's own folder,
// so a picture that belongs to a story or a profile is never touched here.
export function chatFilePath(chatId: string, url: unknown): string | null {
  const u = String(url ?? "");
  if (!u.startsWith(MEDIA_PREFIX)) return null;
  let path: string;
  try { path = decodeURIComponent(u.slice(MEDIA_PREFIX.length).split("#")[0].split("?")[0]); } catch { return null; }
  if (!path || path.includes("..") || !path.startsWith(chatId + "/")) return null;
  return path;
}

async function claimRun(): Promise<boolean> {
  const now = new Date();
  const { data, error } = await admin.from("cleanup_runs")
    .update({ at: now.toISOString() })
    .eq("id", 1).lt("at", new Date(now.getTime() - MIN_GAP_MS).toISOString())
    .select("id");
  if (error) throw error;
  return !!(data && data.length);
}

async function removeFiles(paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) {
    const rm = await admin.storage.from("chat-media").remove(paths.slice(i, i + 100));
    if (rm.error) throw rm.error;
  }
}

async function expiredMessages(): Promise<number> {
  let total = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const { data, error } = await admin.from("messages")
      .select("id, chat_id, attachment_url")
      .lt("expires_at", new Date().toISOString())
      .order("expires_at", { ascending: true })
      .limit(BATCH);
    if (error) throw error;
    const rows = data || [];
    if (!rows.length) break;
    const paths = rows.map((r) => chatFilePath(String(r.chat_id), r.attachment_url))
      .filter((p): p is string => !!p);
    if (paths.length) await removeFiles(paths);
    const del = await admin.from("messages").delete().in("id", rows.map((r) => r.id));
    if (del.error) throw del.error;
    total += rows.length;
    if (rows.length < BATCH) break;
  }
  return total;
}

async function expiredStories(): Promise<number> {
  let total = 0;
  const cutoff = new Date(Date.now() - STORY_GRACE_MS).toISOString();
  for (let round = 0; round < ROUNDS; round++) {
    const { data, error } = await admin.from("stories")
      .select("id, owner_code, media_path")
      .lte("expires_at", cutoff)
      .limit(BATCH);
    if (error) throw error;
    const rows = data || [];
    if (!rows.length) break;
    const paths = rows.map((r) => String(r.media_path || ""))
      .filter((p, i) => p.startsWith("stories/" + rows[i].owner_code + "_") && !p.includes(".."));
    if (paths.length) await removeFiles(paths);
    const del = await admin.from("stories").delete().in("id", rows.map((r) => r.id));
    if (del.error) throw del.error;
    total += rows.length;
    if (rows.length < BATCH) break;
  }
  return total;
}

// Files the database asked to remove (media_trash): only paths inside a chat's own folder.
async function trashedFiles(): Promise<number> {
  let total = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const { data, error } = await admin.from("media_trash")
      .select("path").order("at", { ascending: true }).limit(BATCH);
    if (error) throw error;
    const rows = data || [];
    if (!rows.length) break;
    const all = rows.map((r) => String(r.path || ""));
    const paths = all.filter((p) => /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+$/.test(p) && !p.includes("..") && !p.startsWith("stories/"));
    if (paths.length) await removeFiles(paths);
    const del = await admin.from("media_trash").delete().in("path", all);
    if (del.error) throw del.error;
    total += paths.length;
    if (rows.length < BATCH) break;
  }
  return total;
}

// posts-media: files that reached no post within a day are put in posts_media_trash, then all of it goes
async function postsMedia(): Promise<number> {
  const sw = await admin.rpc("posts_media_sweep");
  if (sw.error) throw sw.error;
  let total = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const { data, error } = await admin.from("posts_media_trash")
      .select("path").order("at", { ascending: true }).limit(BATCH);
    if (error) throw error;
    const rows = data || [];
    if (!rows.length) break;
    const all = rows.map((r) => String(r.path || ""));
    const paths = all.filter((p) => /^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(p));
    for (let i = 0; i < paths.length; i += 100) {
      const rm = await admin.storage.from("posts-media").remove(paths.slice(i, i + 100));
      if (rm.error) throw rm.error;
    }
    const del = await admin.from("posts_media_trash").delete().in("path", all);
    if (del.error) throw del.error;
    total += paths.length;
    if (rows.length < BATCH) break;
  }
  return total;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "bad_request" });
  try {
    if (!(await claimRun())) return json({ ok: true, skipped: true });
    const messages = await expiredMessages();
    const stories = await expiredStories();
    const trashed = await trashedFiles();
    const postFiles = await postsMedia();
    return json({ ok: true, messages, stories, trashed, postFiles });
  } catch (e) {
    console.error("cleanup error", e);
    return json({ ok: false, error: "server" });
  }
});
