'use strict';
/* Stand-in server module for Phase 1 friend posts, likes, comments, post reports, and admin review
   matching supabase/migrations/20261231210000_friend_posts.sql. */

const fs = require('fs');
const path = require('path');

const REASONS = new Set(['spam', 'abuse', 'sexual', 'danger', 'scam', 'other']);
/* The address post_report writes for a photo: the real server's, the same SURL that the app has (js/core.js) */
const SURL = /^var SURL='([^']+)';/m.exec(fs.readFileSync(path.join(__dirname, '..', 'js', 'core.js'), 'utf8'))[1];
/* to_char(at at time zone 'Asia/Dubai', 'YYYY-MM-DD HH24:MI'). Dubai is UTC+4 all year */
const dubai = (iso) => new Date(Date.parse(iso) + 4 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
const MEDIA_RE = /^posts\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp|gif)$/;

function empty() {
  return {
    items: [],
    likes: [], // { post_id, user }
    comments: [], // { id, post_id, user, body, created_at }
    reports: [], // { id, status, action, reason, note, reporter, target, post_id, comment_id, excerpt, excerpt_src, at }
    removedMedia: [],
    nextId: 1,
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

module.exports = function mockPosts(state, ctx = {}) {
  const P = state.posts;
  const me = state.accounts[0];
  const isGuest = !!ctx.isGuest;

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

  const postForMe = (postId) => {
    const p = P.items.find((x) => Number(x.id) === Number(postId));
    if (!p) return null;
    const o = accByUser(p.owner);
    if (!o || !storyVisible(o.code)) return null;
    return { post: p, owner: o };
  };

  const isSuspended = () => !!(P.suspended || (state.myStatus && state.myStatus.ban));
  const isAdmin = () => !!(state.myStatus && state.myStatus.admin);

  const countCommentsVisible = (postId) => P.comments.filter((c) => {
    if (Number(c.post_id) !== Number(postId)) return false;
    const au = accByUser(c.user);
    if (au && isBlockedPair(me.code, au.code)) return false;
    return true;
  }).length;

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
      P.likes = P.likes.filter((l) => Number(l.post_id) !== Number(p_id));
      P.comments = P.comments.filter((c) => Number(c.post_id) !== Number(p_id));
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
      /* The same words as post_report in 20261231210000_friend_posts.sql: the post, its photo on a line of its own, then the comment */
      const nameOf = (u) => { const a = accByUser(u); return a ? a.name : u; };
      let excerpt = `[${dubai(found.post.created_at)}] ${nameOf(found.post.owner)}: ${found.post.body || ''}`;
      if (found.post.media_path) excerpt += `\n${SURL}/storage/v1/object/public/chat-media/${found.post.media_path}`;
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
        P.likes = P.likes.filter((l) => Number(l.post_id) !== Number(r.post_id));
        P.comments = P.comments.filter((c) => Number(c.post_id) !== Number(r.post_id));
      }
      r.status = 'done';
      r.action = 'deleted';
      return { status: 200, body: null };
    },
  };

  return {
    call: (name, args) => {
      if (!rpc[name]) return null;
      const forced = consumeForcedError(name);
      if (forced) return forced;
      return rpc[name](args || {});
    },
  };
};

module.exports.empty = empty;
