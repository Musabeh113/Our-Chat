'use strict';
/* Stand-in server module for Phase 1 friend posts and albums, likes, comments, post reports, and admin review
   matching supabase/migrations/20261231210000_friend_posts.sql and 20270101170000_albums.sql. */

const fs = require('fs');
const path = require('path');

const REASONS = new Set(['spam', 'abuse', 'sexual', 'danger', 'scam', 'other']);
const AUDIENCES = new Set(['friends', 'chosen', 'me']);
/* The address post_report writes for a photo: the real server's, the same SURL that the app has (js/core.js) */
const SURL = /^var SURL='([^']+)';/m.exec(fs.readFileSync(path.join(__dirname, '..', 'js', 'core.js'), 'utf8'))[1];
/* to_char(at at time zone 'Asia/Dubai', 'YYYY-MM-DD HH24:MI'). Dubai is UTC+4 all year */
const dubai = (iso) => new Date(Date.parse(iso) + 4 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
const MEDIA_RE = /^posts\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp|gif)$/;
const ALBUM_NAME_RE = /^[A-Za-z0-9_-]{8,64}\.(webp|jpg|jpeg|png|mp4|webm|mov)$/;
const ALBUM_IMG_RE = /\.(webp|jpg|jpeg|png)$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const GP_GAMES = new Set(['xo', 'uno', 'snakes', 'chess', 'sudoku', 'blockblast', 'memory', 'numtrack']);
const GP_RESULTS = new Set(['win', 'loss', 'record']);
const GP_VS = new Set(['friend', 'bot', 'solo']);
const GP_LEVELS = new Set(['easy', 'medium', 'hard']);
const GP_RECORD_GAMES = new Set(['blockblast', 'sudoku', 'numtrack']);
const GP_AUTOS = new Set(['off', 'wins', 'all', 'records']);
const GP_AUDS = new Set(['friends', 'me']);
const GP_NAMES = {
  xo: 'إكس أو', uno: 'أونو', snakes: 'السلم والثعبان', chess: 'الشطرنج',
  sudoku: 'سودوكو', blockblast: 'بلوك بلاست', memory: 'الذاكرة', numtrack: 'تتبّع الأرقام',
};
const GP_LVLS = { hard: ' (صعب)', medium: ' (متوسط)', easy: ' (سهل)' };
const arDig = (v) => String(v == null ? '' : v).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.charAt(+d));

function empty() {
  return {
    items: [],
    likes: [], // { post_id, user }
    comments: [], // { id, post_id, user, body, created_at }
    reports: [], // { id, status, action, reason, note, reporter, target, post_id, comment_id, excerpt, excerpt_src, at }
    removedMedia: [],
    mediaAssets: [], // { id, owner, path, thumb_path, kind, bytes, thumb_bytes, width, height, duration_s, sha256, at }
    postMedia: [], // { post_id, asset_id, pos, kind, alt_text }
    postAudience: [], // { post_id, user }
    postsMediaTrash: [], // paths from posts-media queued for cleanup
    gameSettings: {}, // owner_code -> { auto_post, post_audience, mention_ok, show_wins }
    gameWins: [], // { id, game, winner_code, opponent_code, at }
    gamePostWins: [], // { win_id, side, post_id }
    bbBest: [], // { owner_code, kind, score, day }
    gamePostCalls: [], // { rpc, user, code, args }
    nextGameWinId: 1,
    nextId: 1,
    nextAssetId: 1,
    nextCommentId: 1,
    nextReportId: 1,
    suspended: false,
    rejectUpload: false,
    nextError: null, // string OR { rpc: name, message: string }
  };
}

function fail(message, status = 400) {
  return { status, body: { code: 'P0001', message, details: null, hint: null } };
}

function trimBody(v) {
  return String(v == null ? '' : v).replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
}

function postsMediaNameOk(name, code) {
  return code != null
    && typeof name === 'string'
    && name.startsWith(code + '/')
    && ALBUM_NAME_RE.test(name.slice(code.length + 1));
}

module.exports = function mockPosts(state, ctx = {}) {
  const P = state.posts;
  const me = ctx.me !== undefined ? ctx.me : state.accounts[0];
  const isGuest = !!ctx.isGuest;
  const getStorageObject = typeof ctx.getStorageObject === 'function' ? ctx.getStorageObject : () => null;

  const accByUser = (u) => state.accounts.find((a) => a.user === u) || null;
  const accByCode = (c) => state.accounts.find((a) => a.code === c) || null;

  const isBlockedPair = (codeA, codeB) => {
    if (!codeA || !codeB) return false;
    return (state.blocks || []).some((b) => (
      (b.owner_code === codeA && b.blocked_code === codeB) ||
      (b.owner_code === codeB && b.blocked_code === codeA)
    ));
  };

  const storyVisible = (ownerCode) => {
    if (!me || !ownerCode) return false;
    if (ownerCode === me.code) return true;
    const other = accByCode(ownerCode);
    if (!other) return false;
    if (isBlockedPair(me.code, ownerCode)) return false;
    return (me.friends || []).includes(ownerCode) && (other.friends || []).includes(me.code);
  };

  const accountVisible = (acc) => {
    if (!acc || !me) return false;
    if (acc.user === me.user) return true;
    if (isBlockedPair(me.code, acc.code)) return false;
    if ((me.friends || []).includes(acc.code)) return true;
    return (state.groups || []).some((g) => {
      const members = Array.isArray(g.members) ? g.members : [];
      return members.includes(me.user) && members.includes(acc.user);
    });
  };

  const mediaCountOf = (p) => {
    if (p.media_count != null) return Number(p.media_count);
    return P.postMedia.filter((pm) => Number(pm.post_id) === Number(p.id)).length;
  };

  const postForMe = (postId) => {
    const p = P.items.find((x) => Number(x.id) === Number(postId));
    if (!p) return null;
    const o = accByUser(p.owner);
    if (!o || !storyVisible(o.code)) return null;
    const aud = p.audience || 'friends';
    const canSee = p.owner === me.user
      || aud === 'friends'
      || (aud === 'chosen' && P.postAudience.some((a) => Number(a.post_id) === Number(p.id) && a.user === me.user));
    if (!canSee) return null;
    return { post: p, owner: o };
  };

  const isSuspended = () => !!(P.suspended || (state.myStatus && state.myStatus.ban));
  const isAdmin = () => !!(state.myStatus && state.myStatus.admin);

  const mediaForMe = (name) => {
    if (isGuest || !me || typeof name !== 'string') return false;
    if (postsMediaNameOk(name, me.code)) return true;
    return P.postMedia.some((pm) => {
      const m = P.mediaAssets.find((a) => Number(a.id) === Number(pm.asset_id));
      if (!m || (m.path !== name && m.thumb_path !== name)) return false;
      if (postForMe(pm.post_id)) return true;
      return isAdmin() && P.reports.some((r) => Number(r.post_id) === Number(pm.post_id));
    });
  };

  const countCommentsVisible = (postId) => P.comments.filter((c) => {
    if (Number(c.post_id) !== Number(postId)) return false;
    const au = accByUser(c.user);
    if (au && isBlockedPair(me.code, au.code)) return false;
    return true;
  }).length;

  const mediaOut = (postId) => P.postMedia
    .filter((pm) => Number(pm.post_id) === Number(postId))
    .sort((a, b) => Number(a.pos) - Number(b.pos))
    .map((pm) => {
      const m = P.mediaAssets.find((a) => Number(a.id) === Number(pm.asset_id));
      if (!m) return null;
      return {
        kind: pm.kind,
        path: m.path,
        thumb: m.thumb_path || null,
        w: m.width != null ? Number(m.width) : null,
        h: m.height != null ? Number(m.height) : null,
        dur: m.duration_s != null ? Number(m.duration_s) : null,
        alt: pm.alt_text || null,
      };
    })
    .filter(Boolean);

  const gameSettingsOf = (code) => Object.assign(
    { auto_post: 'off', post_audience: 'friends', mention_ok: true, show_wins: true },
    code && P.gameSettings[code] ? P.gameSettings[code] : null
  );

  const gamePostName = (ownerUser, gameObj) => {
    if (!gameObj || !gameObj.oc) return null;
    const w = accByUser(ownerUser);
    const o = accByCode(gameObj.oc);
    if (!w || !o) return null;
    if (!(w.friends || []).includes(o.code) || !(o.friends || []).includes(w.code)) return null;
    if (isBlockedPair(w.code, o.code)) return null;
    const s = gameSettingsOf(o.code);
    if (s.mention_ok === false) return null;
    if (gameObj.r === 'loss' && s.show_wins === false) return null;
    return o.name || null;
  };

  const gamePostBody = (g, name) => {
    const gName = GP_NAMES[g.g] || 'لعبة';
    const lvl = GP_LVLS[g.lvl] || '';
    const sc = g.sc != null ? arDig(g.sc) : '';
    const n = Math.max(1, Number(g.n) || 1);
    const times = n > 1 ? ` ${arDig(n)} مرات` : '';
    const who = g.vs === 'bot' ? (`الروبوت${lvl}`) : (name || 'صديق');
    if (g.r === 'record') {
      return `🎉 رقم قياسي جديد في ${gName}${lvl}: ${sc}${(g.g === 'sudoku' || g.g === 'numtrack') ? ' ث' : ''}`;
    }
    if (g.r === 'loss') {
      return `💪 خسرت أمام ${who} في ${gName}${times}، والجولة القادمة لي`;
    }
    if (g.vs === 'solo') {
      return `🏆 أنهيت ${gName}${lvl}${times}${sc !== '' ? ` في ${sc} ث` : ''}`;
    }
    return `🏆 فزت على ${who} في ${gName}${times}${(sc !== '' && g.g === 'blockblast') ? ` (${sc} نقطة)` : ''}`;
  };

  const gameOut = (ownerUser, gameObj) => {
    if (!gameObj) return null;
    const out = Object.assign({}, gameObj);
    delete out.oc;
    delete out.auto;
    const name = gamePostName(ownerUser, gameObj);
    if (name !== null) out.on = name;
    return out;
  };

  const postsOut = (ids) => {
    const idSet = new Set(ids.map(Number));
    return P.items
      .filter((p) => idSet.has(Number(p.id)))
      .sort((a, b) => Number(b.id) - Number(a.id))
      .map((p) => {
        const o = accByUser(p.owner);
        const mine = p.owner === me.user;
        const aud = p.audience || 'friends';
        const chosen = mine && aud === 'chosen'
          ? P.postAudience
            .filter((a) => Number(a.post_id) === Number(p.id))
            .map((a) => {
              const u = accByUser(a.user);
              return u ? u.code : null;
            })
            .filter(Boolean)
            .sort()
          : null;
        return {
          id: Number(p.id),
          at: p.created_at,
          code: o ? o.code : null,
          mine,
          body: p.body,
          audience: mine ? aud : null,
          chosen,
          media_path: p.media_path || null,
          media: mediaOut(p.id),
          likes: P.likes.filter((l) => Number(l.post_id) === Number(p.id)).length,
          liked: P.likes.some((l) => Number(l.post_id) === Number(p.id) && l.user === me.user),
          comments: countCommentsVisible(p.id),
          game: p.game ? gameOut(p.owner, p.game) : null,
        };
      });
  };

  const validateChosen = (p_chosen) => {
    const list = Array.isArray(p_chosen) ? p_chosen : [];
    if (list.some((c) => c == null)) return null;
    const distinct = [...new Set(list)];
    const users = [...new Set(
      state.accounts
        .filter((a) => distinct.includes(a.code) && a.code !== me.code && storyVisible(a.code))
        .map((a) => a.user)
    )];
    if (!users.length || users.length > 300 || users.length !== distinct.length) return null;
    return users;
  };

  const cascadePostMedia = (postId) => {
    const pid = Number(postId);
    P.postAudience = P.postAudience.filter((a) => Number(a.post_id) !== pid);
    const removedPm = P.postMedia.filter((pm) => Number(pm.post_id) === pid);
    P.postMedia = P.postMedia.filter((pm) => Number(pm.post_id) !== pid);
    const assetIds = [...new Set(removedPm.map((pm) => Number(pm.asset_id)))];
    for (const aid of assetIds) {
      if (P.postMedia.some((pm) => Number(pm.asset_id) === aid)) continue;
      const idx = P.mediaAssets.findIndex((m) => Number(m.id) === aid);
      if (idx >= 0) {
        const [m] = P.mediaAssets.splice(idx, 1);
        if (m.path && !P.postsMediaTrash.includes(m.path)) P.postsMediaTrash.push(m.path);
        if (m.thumb_path && !P.postsMediaTrash.includes(m.thumb_path)) P.postsMediaTrash.push(m.thumb_path);
      }
    }
  };

  const consumeForcedError = (name) => {
    if (!P.nextError) return null;
    if (typeof P.nextError === 'string') {
      const m = P.nextError;
      P.nextError = null;
      return fail(m);
    }
    if (P.nextError && P.nextError.rpc === name) {
      const m = P.nextError.message;
      P.nextError = null;
      return fail(m);
    }
    return null;
  };

  const rpc = {
    media_register: ({ p_path, p_thumb = null, p_kind, p_bytes, p_w = null, p_h = null, p_dur = null, p_sha }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      if (isSuspended()) return fail('account_suspended');
      const kind = String(p_kind || '');
      const sha = String(p_sha || '');
      const isImgPath = typeof p_path === 'string' && ALBUM_IMG_RE.test(p_path);
      const wBad = p_w != null && (!Number.isFinite(Number(p_w)) || Number(p_w) < 1 || Number(p_w) > 10000);
      const hBad = p_h != null && (!Number.isFinite(Number(p_h)) || Number(p_h) < 1 || Number(p_h) > 10000);
      const dBad = p_dur != null && (!Number.isFinite(Number(p_dur)) || Number(p_dur) < 0);
      if ((kind !== 'image' && kind !== 'video')
        || !SHA_RE.test(sha)
        || !postsMediaNameOk(p_path, me.code)
        || (kind === 'image') !== isImgPath
        || (p_thumb != null && (!postsMediaNameOk(p_thumb, me.code) || p_thumb === p_path || !ALBUM_IMG_RE.test(p_thumb)))
        || (kind === 'video' && (p_thumb == null || p_dur == null))
        || wBad || hBad || dBad) {
        return fail('bad_media');
      }
      const existing = P.mediaAssets.find((m) => m.owner === me.user && (m.sha256 === sha || m.path === p_path));
      if (existing) return { status: 200, body: existing.id };

      const obj = getStorageObject('posts-media', p_path);
      const vSize = obj ? obj.buf.length : null;
      const vType = obj ? String(obj.type || '') : '';
      if (vSize == null || vSize !== Number(p_bytes) || !vType.startsWith(kind + '/')) {
        return fail('bad_media');
      }
      let vTsize = 0;
      if (p_thumb != null) {
        const tobj = getStorageObject('posts-media', p_thumb);
        if (!tobj || tobj.buf.length > 400000 || !String(tobj.type || '').startsWith('image/')) {
          return fail('bad_media');
        }
        vTsize = tobj.buf.length;
      }
      if (kind === 'video' && Number(p_dur) > 30) return fail('too_long');
      if (vSize > (kind === 'image' ? 6291456 : 26214400)) return fail('too_big');
      const dayAgo = Date.now() - 86400e3;
      const recent = P.mediaAssets.filter((m) => m.owner === me.user && Date.parse(m.at) > dayAgo).length;
      if (recent >= 200) return fail('too_many');
      const used = P.mediaAssets
        .filter((m) => m.owner === me.user)
        .reduce((sum, m) => sum + Number(m.bytes || 0) + Number(m.thumb_bytes || 0), 0);
      if (used + vSize + vTsize > 157286400) return fail('quota');

      const id = P.nextAssetId++;
      P.mediaAssets.push({
        id,
        owner: me.user,
        path: p_path,
        thumb_path: p_thumb,
        kind,
        bytes: vSize,
        thumb_bytes: vTsize,
        width: p_w != null ? Number(p_w) : null,
        height: p_h != null ? Number(p_h) : null,
        duration_s: kind === 'video' ? Number(p_dur) : null,
        sha256: sha,
        at: new Date().toISOString(),
      });
      return { status: 200, body: id };
    },

    media_used: () => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      const used = P.mediaAssets
        .filter((m) => m.owner === me.user)
        .reduce((sum, m) => sum + Number(m.bytes || 0) + Number(m.thumb_bytes || 0), 0);
      return { status: 200, body: used };
    },

    post_publish: ({ p_body = null, p_assets = null, p_alts = null, p_audience = 'friends', p_chosen = null }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      if (isSuspended()) return fail('account_suspended');
      const body = trimBody(p_body) || null;
      const aud = p_audience == null ? 'friends' : String(p_audience);
      const assets = Array.isArray(p_assets) ? p_assets : [];
      const n = assets.length;
      if (!body && n === 0) return fail('empty');
      if (body && body.length > 2000) return fail('too_long');
      if (assets.some((a) => a == null) || new Set(assets.map(Number)).size !== n) return fail('bad_media');
      const resolved = assets.map((aid) => P.mediaAssets.find((m) => Number(m.id) === Number(aid) && m.owner === me.user));
      if (resolved.some((m) => !m)) return fail('bad_media');
      const imgCount = resolved.filter((m) => m.kind === 'image').length;
      const vidCount = resolved.filter((m) => m.kind === 'video').length;
      if (imgCount > 20 || vidCount > 1) return fail('too_many_media');
      const alts = Array.isArray(p_alts) ? p_alts : [];
      if (alts.length > n || alts.some((t) => trimBody(t).length > 300)) return fail('too_long');
      if (!AUDIENCES.has(aud)) return fail('bad_audience');
      let chosenUsers = [];
      if (aud === 'chosen') {
        chosenUsers = validateChosen(p_chosen);
        if (!chosenUsers) return fail('bad_audience');
      }
      const dayAgo = Date.now() - 86400e3;
      const recent = P.items.filter((x) => x.owner === me.user && Date.parse(x.created_at) > dayAgo).length;
      if (recent >= 30) return fail('too_many');

      const id = P.nextId++;
      P.items.push({
        id,
        owner: me.user,
        body,
        audience: aud,
        media_count: n,
        media_path: null,
        created_at: new Date().toISOString(),
      });
      resolved.forEach((m, i) => {
        P.postMedia.push({
          post_id: id,
          asset_id: m.id,
          pos: i,
          kind: m.kind,
          alt_text: trimBody(alts[i]) || null,
        });
      });
      if (aud === 'chosen') {
        chosenUsers.forEach((u) => P.postAudience.push({ post_id: id, user: u }));
      }
      return { status: 200, body: id };
    },

    post_edit: ({ p_id, p_body, p_alts = null, p_audience = null, p_chosen = null }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      if (isSuspended()) return fail('account_suspended');
      const post = P.items.find((x) => Number(x.id) === Number(p_id) && x.owner === me.user);
      if (!post) return fail('not_found');
      const body = trimBody(p_body) || null;
      const mc = mediaCountOf(post);
      if (body && body.length > 2000) return fail('too_long');
      if (!body && !post.media_path && mc === 0) return fail('empty');
      if (p_alts != null) {
        const alts = Array.isArray(p_alts) ? p_alts : [];
        if (alts.length > mc || alts.some((t) => trimBody(t).length > 300)) return fail('too_long');
      }
      let chosenUsers = null;
      if (p_audience != null) {
        const aud = String(p_audience);
        if (!AUDIENCES.has(aud)) return fail('bad_audience');
        if (aud === 'chosen') {
          chosenUsers = validateChosen(p_chosen);
          if (!chosenUsers) return fail('bad_audience');
        }
      }
      post.body = body;
      if (p_audience != null) post.audience = String(p_audience);
      if (p_alts != null && Array.isArray(p_alts)) {
        P.postMedia
          .filter((pm) => Number(pm.post_id) === Number(post.id))
          .forEach((pm) => {
            pm.alt_text = trimBody(p_alts[pm.pos]) || null;
          });
      }
      if (p_audience != null) {
        const pid = Number(post.id);
        P.postAudience = P.postAudience.filter((a) => Number(a.post_id) !== pid);
        if (String(p_audience) === 'chosen') {
          chosenUsers.forEach((u) => P.postAudience.push({ post_id: pid, user: u }));
        }
      }
      return { status: 200, body: null };
    },

    post_list2: ({ p_code = null, p_before = null, p_limit = 20 }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      const max = Math.max(1, Math.min(50, Number(p_limit) || 20));
      const codes = p_code != null ? [p_code] : [...(me.friends || []), me.code];
      const ids = P.items
        .map((p) => ({ p, o: accByUser(p.owner) }))
        .filter(({ p, o }) => {
          if (!o || !codes.includes(o.code) || !storyVisible(o.code)) return false;
          if (p_before != null && Number(p.id) >= Number(p_before)) return false;
          const aud = p.audience || 'friends';
          return p.owner === me.user
            || aud === 'friends'
            || (aud === 'chosen' && P.postAudience.some((a) => Number(a.post_id) === Number(p.id) && a.user === me.user));
        })
        .sort((a, b) => Number(b.p.id) - Number(a.p.id))
        .slice(0, max)
        .map(({ p }) => p.id);
      return { status: 200, body: postsOut(ids) };
    },

    post_get: ({ p_id }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      if (!postForMe(p_id)) return fail('not_found');
      return { status: 200, body: postsOut([p_id]) };
    },

    post_new: ({ p_body, p_media }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      if (isSuspended()) return fail('account_suspended');
      const body = trimBody(p_body) || null;
      const media = trimBody(p_media) || null;
      if (body && body.length > 2000) return fail('too_long');
      if (media) {
        if (!MEDIA_RE.test(media) || !media.startsWith(`posts/${me.code}_`)) return fail('bad_photo');
        if (P.items.some((x) => x.media_path === media)) return fail('bad_photo');
      }
      if (!body && !media) return fail('empty');
      const dayAgo = Date.now() - 86400e3;
      const recent = P.items.filter((x) => x.owner === me.user && Date.parse(x.created_at) > dayAgo).length;
      if (recent >= 30) return fail('too_many');
      const id = P.nextId++;
      P.items.push({
        id,
        owner: me.user,
        body,
        audience: 'friends',
        media_count: 0,
        media_path: media,
        created_at: new Date().toISOString(),
      });
      return { status: 200, body: id };
    },

    post_delete: ({ p_id }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      const idx = P.items.findIndex((x) => Number(x.id) === Number(p_id) && x.owner === me.user);
      if (idx < 0) return fail('not_found');
      const [removed] = P.items.splice(idx, 1);
      if (removed.media_path) P.removedMedia.push(removed.media_path);
      cascadePostMedia(p_id);
      P.likes = P.likes.filter((l) => Number(l.post_id) !== Number(p_id));
      P.comments = P.comments.filter((c) => Number(c.post_id) !== Number(p_id));
      P.gamePostWins = P.gamePostWins.filter((x) => Number(x.post_id) !== Number(p_id));
      return { status: 200, body: null };
    },

    post_list: ({ p_code = null, p_before = null, p_limit = 20 }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      const max = Math.max(1, Math.min(50, Number(p_limit) || 20));
      const rows = P.items
        .map((p) => ({ p, o: accByUser(p.owner) }))
        .filter(({ p, o }) => {
          if (!o || !storyVisible(o.code)) return false;
          if (p_code && o.code !== p_code) return false;
          if (p_before != null && Number(p.id) >= Number(p_before)) return false;
          if (mediaCountOf(p) > 0 || (p.audience || 'friends') !== 'friends') return false;
          return true;
        })
        .sort((a, b) => Number(b.p.id) - Number(a.p.id))
        .slice(0, max)
        .map(({ p, o }) => ({
          id: Number(p.id),
          at: p.created_at,
          code: o.code,
          mine: p.owner === me.user,
          body: p.body,
          media_path: p.media_path,
          likes: P.likes.filter((l) => Number(l.post_id) === Number(p.id)).length,
          liked: P.likes.some((l) => Number(l.post_id) === Number(p.id) && l.user === me.user),
          comments: countCommentsVisible(p.id),
        }));
      return { status: 200, body: rows };
    },

    post_like: ({ p_id, p_on }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      if (isSuspended()) return fail('account_suspended');
      if (!postForMe(p_id)) return fail('not_found');
      const pid = Number(p_id);
      const exists = P.likes.some((l) => Number(l.post_id) === pid && l.user === me.user);
      if (p_on && !exists) P.likes.push({ post_id: pid, user: me.user });
      if (!p_on && exists) P.likes = P.likes.filter((l) => !(Number(l.post_id) === pid && l.user === me.user));
      const count = P.likes.filter((l) => Number(l.post_id) === pid).length;
      return { status: 200, body: count };
    },

    post_comment: ({ p_post, p_body }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      if (isSuspended()) return fail('account_suspended');
      const body = trimBody(p_body);
      if (!body) return fail('empty');
      if (body.length > 500) return fail('too_long');
      if (!postForMe(p_post)) return fail('not_found');
      const hrAgo = Date.now() - 3600e3;
      const recent = P.comments.filter((c) => c.user === me.user && Date.parse(c.created_at) > hrAgo).length;
      if (recent >= 60) return fail('too_many');
      const id = P.nextCommentId++;
      P.comments.push({
        id,
        post_id: Number(p_post),
        user: me.user,
        body,
        created_at: new Date().toISOString(),
      });
      return { status: 200, body: id };
    },

    post_comments_list: ({ p_post, p_after = null }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      const found = postForMe(p_post);
      if (!found) return fail('not_found');
      const after = p_after == null ? 0 : Number(p_after);
      const rows = P.comments
        .filter((c) => {
          if (Number(c.post_id) !== Number(p_post)) return false;
          if (Number(c.id) <= after) return false;
          const au = accByUser(c.user);
          if (au && isBlockedPair(me.code, au.code)) return false;
          return true;
        })
        .sort((a, b) => Number(a.id) - Number(b.id))
        .slice(0, 100)
        .map((c) => {
          const au = accByUser(c.user) || { user: c.user, name: c.user, code: null, avatar_url: null, frame_style: 'none' };
          const vis = au.code ? accountVisible(au) : false;
          return {
            id: Number(c.id),
            at: c.created_at,
            body: c.body,
            name: au.name || au.user,
            mine: c.user === me.user,
            can_delete: c.user === me.user || found.post.owner === me.user,
            code: vis ? au.code : null,
            avatar_url: vis ? (au.avatar_url || null) : null,
            frame_style: vis ? (au.frame_style || 'none') : null,
          };
        });
      return { status: 200, body: rows };
    },

    post_comment_delete: ({ p_id }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      const idx = P.comments.findIndex((c) => {
        if (Number(c.id) !== Number(p_id)) return false;
        const p = P.items.find((x) => Number(x.id) === Number(c.post_id));
        return c.user === me.user || (p && p.owner === me.user);
      });
      if (idx < 0) return fail('not_found');
      P.comments.splice(idx, 1);
      return { status: 200, body: null };
    },

    post_report: ({ p_post, p_comment = null, p_reason, p_note = null }) => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      if (!REASONS.has(String(p_reason || ''))) return fail('bad_reason');
      const dayAgo = Date.now() - 86400e3;
      if (P.reports.filter((r) => r.reporter === me.user && Date.parse(r.at) > dayAgo).length >= 20) return fail('too_many');
      const found = postForMe(p_post);
      if (!found) return fail('not_found');
      let target = found.post.owner;
      let comment = null;
      if (p_comment != null) {
        comment = P.comments.find((c) => Number(c.id) === Number(p_comment) && Number(c.post_id) === Number(p_post));
        if (!comment) return fail('not_found');
        target = comment.user;
      }
      if (target === me.user) return fail('not_allowed');
      /* The same words as post_report in 20270101170000_albums.sql: the post, its photo or album count, then the comment */
      const nameOf = (u) => { const a = accByUser(u); return a ? a.name : u; };
      let excerpt = `[${dubai(found.post.created_at)}] ${nameOf(found.post.owner)}: ${found.post.body || ''}`;
      if (found.post.media_path) excerpt += `\n${SURL}/storage/v1/object/public/chat-media/${found.post.media_path}`;
      const mc = mediaCountOf(found.post);
      if (mc > 0) excerpt += `\n[${mc} صورة أو فيديو]`;
      if (comment) excerpt += `\n[${dubai(comment.created_at)}] ${nameOf(comment.user)}: ${comment.body}`;
      const id = P.nextReportId++;
      P.reports.push({
        id,
        status: 'new',
        action: null,
        reason: String(p_reason),
        note: trimBody(p_note) || null,
        reporter: me.user,
        target,
        post_id: Number(p_post),
        comment_id: p_comment != null ? Number(p_comment) : null,
        excerpt: excerpt.slice(0, 3000),
        excerpt_src: 'server',
        at: new Date().toISOString(),
      });
      return { status: 200, body: id };
    },

    admin_post_media: ({ p_report }) => {
      if (!isAdmin()) return fail('not_allowed', 403);
      const r = P.reports.find((x) => Number(x.id) === Number(p_report));
      if (!r || r.post_id == null) return fail('not_found');
      const items = mediaOut(r.post_id).map((m) => ({
        kind: m.kind,
        path: m.path,
        thumb: m.thumb,
        alt: m.alt,
      }));
      return { status: 200, body: items };
    },

    admin_reports: ({ p_limit = 100 }) => {
      if (!isAdmin()) return fail('not_allowed', 403);
      const rows = P.reports.slice().reverse().slice(0, Number(p_limit) || 100).map((r) => {
        const rep = accByUser(r.reporter) || {};
        const tgt = accByUser(r.target) || {};
        const exists = r.comment_id != null
          ? P.comments.some((c) => Number(c.id) === Number(r.comment_id))
          : r.post_id != null
            ? P.items.some((p) => Number(p.id) === Number(r.post_id))
            : false;
        return {
          id: r.id,
          status: r.status,
          action: r.action,
          reason: r.reason,
          note: r.note,
          at: r.at,
          reporter: r.reporter,
          reporter_name: rep.name || r.reporter,
          reporter_code: rep.code || '',
          target: r.target,
          target_name: tgt.name || r.target,
          target_code: tgt.code || '',
          target_reports: P.reports.filter((x) => x.target === r.target).length,
          target_banned: false,
          target_ban_until: null,
          excerpt: r.excerpt,
          excerpt_src: r.excerpt_src,
          claimed: r.claimed || null,
          post_id: r.post_id,
          comment_id: r.comment_id,
          msg_exists: exists,
        };
      });
      return { status: 200, body: rows };
    },

    admin_delete_reported: ({ p_id }) => {
      if (!isAdmin()) return fail('not_allowed', 403);
      const r = P.reports.find((x) => Number(x.id) === Number(p_id));
      if (!r) return fail('not_found');
      if (r.comment_id != null) {
        P.comments = P.comments.filter((c) => Number(c.id) !== Number(r.comment_id));
      } else if (r.post_id != null) {
        const idx = P.items.findIndex((p) => Number(p.id) === Number(r.post_id));
        if (idx >= 0) {
          const [rem] = P.items.splice(idx, 1);
          if (rem.media_path) P.removedMedia.push(rem.media_path);
        }
        cascadePostMedia(r.post_id);
        P.likes = P.likes.filter((l) => Number(l.post_id) !== Number(r.post_id));
        P.comments = P.comments.filter((c) => Number(c.post_id) !== Number(r.post_id));
        P.gamePostWins = P.gamePostWins.filter((x) => Number(x.post_id) !== Number(r.post_id));
      }
      r.status = 'done';
      r.action = 'deleted';
      return { status: 200, body: null };
    },

    game_post_settings: () => {
      if (isGuest || !me) return fail('not_signed_in', 401);
      const s = gameSettingsOf(me.code);
      return { status: 200, body: { auto: s.auto_post, audience: s.post_audience, mention: !!s.mention_ok } };
    },

    set_game_post_settings: (args = {}) => {
      P.gamePostCalls.push({ rpc: 'set_game_post_settings', user: me && me.user, code: me && me.code, args: Object.assign({}, args) });
      if (isGuest || !me) return fail('not_signed_in', 401);
      const { p_auto = null, p_audience = null, p_mention = null } = args;
      if ((p_auto != null && !GP_AUTOS.has(String(p_auto))) || (p_audience != null && !GP_AUDS.has(String(p_audience)))) {
        return fail('bad_setting');
      }
      const prev = gameSettingsOf(me.code);
      const next = {
        auto_post: p_auto != null ? String(p_auto) : prev.auto_post,
        post_audience: p_audience != null ? String(p_audience) : prev.post_audience,
        mention_ok: p_mention != null ? !!p_mention : !!prev.mention_ok,
        show_wins: prev.show_wins !== false,
      };
      P.gameSettings[me.code] = next;
      if (p_mention != null && next.mention_ok !== !!prev.mention_ok) {
        P.items.forEach((p) => {
          if (p.game && p.game.oc === me.code) {
            p.body = gamePostBody(p.game, gamePostName(p.owner, p.game));
          }
        });
      }
      return { status: 200, body: { auto: next.auto_post, audience: next.post_audience, mention: next.mention_ok } };
    },

    post_game_result: (args = {}) => {
      P.gamePostCalls.push({ rpc: 'post_game_result', user: me && me.user, code: me && me.code, args: Object.assign({}, args) });
      if (isGuest || !me) return fail('not_signed_in', 401);
      if (isSuspended()) return fail('account_suspended');
      const g = args.p_game;
      const res = args.p_result;
      const vs = args.p_vs;
      const opp = args.p_opponent == null ? null : String(args.p_opponent);
      const lvl = args.p_level == null ? null : String(args.p_level);
      const scRaw = args.p_score == null ? null : Number(args.p_score);
      const auto = !!args.p_auto;
      const audArg = args.p_audience == null ? null : String(args.p_audience);
      const finalCall = args.p_final !== false;

      if (!GP_GAMES.has(g) || !GP_RESULTS.has(res) || !GP_VS.has(vs)
        || (lvl != null && !GP_LEVELS.has(lvl))
        || (scRaw != null && (!Number.isInteger(scRaw) || scRaw < 0 || scRaw > 200000))
        || (res === 'record' && (vs !== 'solo' || scRaw == null || !GP_RECORD_GAMES.has(g)))
        || (res === 'loss' && vs === 'solo')) {
        return fail('bad_result');
      }

      const s = gameSettingsOf(me.code);
      let aud;
      if (auto) {
        if (s.auto_post === 'off'
          || (s.auto_post === 'records' && res !== 'record')
          || (s.auto_post === 'wins' && res === 'loss')) {
          return { status: 200, body: { skipped: 'off' } };
        }
        aud = s.post_audience;
      } else {
        aud = audArg || s.post_audience;
        if (!GP_AUDS.has(aud)) return fail('bad_audience');
      }

      let winId = null;
      let side = null;
      let oc = null;
      if (vs === 'friend' && opp && opp !== me.code && storyVisible(opp)) {
        side = res === 'win' ? 'w' : 'l';
        const tenMinAgo = Date.now() - 600e3;
        const found = P.gameWins
          .filter((w) => w.game === g
            && Date.parse(w.at) > tenMinAgo
            && ((res === 'win' && w.winner_code === me.code && w.opponent_code === opp)
              || (res === 'loss' && w.winner_code === opp && w.opponent_code === me.code))
            && !P.gamePostWins.some((x) => Number(x.win_id) === Number(w.id) && x.side === side))
          .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
        if (found) {
          winId = found.id;
          oc = opp;
        } else if (res === 'loss' && !finalCall) {
          return fail('not_yet');
        }
      }

      if (res === 'record' && g === 'blockblast') {
        const yesterday = new Date(Date.now() - 86400e3).toISOString().slice(0, 10);
        const ok = P.bbBest.some((b) => b.owner_code === me.code && Number(b.score) >= scRaw && String(b.day) >= yesterday);
        if (!ok) return fail('bad_result');
      }

      const gameObj = { g, r: res, vs, n: 1 };
      if (lvl != null) gameObj.lvl = lvl;
      if (scRaw != null) gameObj.sc = scRaw;
      if (oc != null) gameObj.oc = oc;
      if (auto) gameObj.auto = true;

      const threeHrAgo = Date.now() - 3 * 3600e3;
      const last = P.items
        .filter((p) => p.owner === me.user)
        .sort((a, b) => Number(b.id) - Number(a.id))[0];
      if (last && last.game && Date.parse(last.created_at) > threeHrAgo && (last.audience || 'friends') === aud
        && last.game.g === g && last.game.r === res && last.game.vs === vs
        && (last.game.lvl || '') === (lvl || '') && (last.game.oc || '') === (oc || '')) {
        const mergedGame = Object.assign({}, last.game);
        if (res === 'record') {
          mergedGame.sc = scRaw;
        } else {
          mergedGame.n = (Number(last.game.n) || 1) + 1;
          if (scRaw != null) mergedGame.sc = scRaw;
        }
        const name = gamePostName(me.user, mergedGame);
        last.game = mergedGame;
        last.body = gamePostBody(mergedGame, name);
        if (winId != null) P.gamePostWins.push({ win_id: winId, side, post_id: last.id });
        return { status: 200, body: { id: last.id, merged: true, named: name !== null } };
      }

      const dayAgo = Date.now() - 86400e3;
      const recent = P.items.filter((p) => p.owner === me.user && Date.parse(p.created_at) > dayAgo).length;
      if (recent >= 30) {
        if (auto) return { status: 200, body: { skipped: 'cap' } };
        return fail('too_many');
      }
      if (auto) {
        const autoRecent = P.items.filter((p) => p.owner === me.user && Date.parse(p.created_at) > dayAgo && p.game && p.game.auto === true).length;
        if (autoRecent >= 3) return { status: 200, body: { skipped: 'cap' } };
      }

      const name = gamePostName(me.user, gameObj);
      const id = P.nextId++;
      P.items.push({
        id,
        owner: me.user,
        body: gamePostBody(gameObj, name),
        audience: aud,
        media_count: 0,
        media_path: null,
        game: gameObj,
        created_at: new Date().toISOString(),
      });
      if (winId != null) P.gamePostWins.push({ win_id: winId, side, post_id: id });
      return { status: 200, body: { id, merged: false, named: name !== null } };
    },
  };

  return {
    call: (name, args) => {
      if (!rpc[name]) return null;
      const forced = consumeForcedError(name);
      if (forced) return forced;
      return rpc[name](args || {});
    },
    mediaForMe,
    postsMediaNameOk,
  };
};

module.exports.empty = empty;
module.exports.postsMediaNameOk = postsMediaNameOk;
