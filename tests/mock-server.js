'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mockGroups = require('./mock-groups');
const mockPhone = require('./mock-phone');
const mockPosts = require('./mock-posts');

const ROOT = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

const TEST_USER_AUTH_ID = '00000000-0000-4000-8000-000000000001';
const FRIEND_AUTH_ID = '00000000-0000-4000-8000-000000000002';
const GUEST_AUTH_ID = '00000000-0000-4000-8000-000000000009';
const TEST_EMAIL = 'testuser@test.invalid';
const FRIEND_EMAIL = 'frienduser@test.invalid';
const TEST_PASSWORD = 'TestPass1234';
const CHAT_ID = 'FAM-PEER01_FAM-TEST01';

function b64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function makeMockJwt(userId, email) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({
    sub: userId,
    email,
    role: 'authenticated',
    aud: 'authenticated',
    iat: now,
    exp: now + 86400,
  }));
  const sig = b64url('mock-signature-not-a-real-secret');
  return `${header}.${payload}.${sig}`;
}

function makeSession(authId = TEST_USER_AUTH_ID, email = TEST_EMAIL) {
  const nowIso = new Date().toISOString();
  const expiresIn = 3600;
  return {
    access_token: makeMockJwt(authId, email),
    token_type: 'bearer',
    expires_in: expiresIn,
    expires_at: Math.floor(Date.now() / 1000) + expiresIn,
    refresh_token: authId === FRIEND_AUTH_ID ? 'mock-refresh-token-0002' : 'mock-refresh-token-0001',
    user: {
      id: authId,
      aud: 'authenticated',
      role: 'authenticated',
      email,
      email_confirmed_at: nowIso,
      is_anonymous: false,
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: {},
      created_at: nowIso,
      updated_at: nowIso,
    },
  };
}

/* Somebody who opened a link without an account */
function makeGuestSession() {
  const s = makeSession();
  s.access_token = makeMockJwt(GUEST_AUTH_ID, '');
  s.user = Object.assign({}, s.user, { id: GUEST_AUTH_ID, email: '', is_anonymous: true, app_metadata: {} });
  return s;
}
const reqAuthSub = (req) => {
  try {
    const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const part = tok.split('.')[1];
    return part ? JSON.parse(Buffer.from(part, 'base64url').toString('utf8')).sub : null;
  } catch { return null; }
};
const isGuest = (req) => reqAuthSub(req) === GUEST_AUTH_ID;
const callerAcc = (req, state) => {
  const sub = reqAuthSub(req);
  if (sub === GUEST_AUTH_ID) return null;
  return state.accounts.find((a) => a.auth_id === sub) || state.accounts[0];
};

function createInitialState() {
  const nowIso = new Date().toISOString();
  const twoMinAgo = new Date(Date.now() - 120000).toISOString();
  return {
    accounts: [
      {
        auth_id: TEST_USER_AUTH_ID,
        user: 'testuser',
        name: 'أحمد',
        code: 'FAM-TEST01',
        friends: ['FAM-PEER01'],
        avatar_url: null,
        frame_style: 'none',
        last_seen: nowIso,
        e2e_pub: null,
      },
      {
        auth_id: FRIEND_AUTH_ID,
        user: 'frienduser',
        name: 'سارة',
        code: 'FAM-PEER01',
        friends: ['FAM-TEST01'],
        avatar_url: null,
        frame_style: 'none',
        last_seen: nowIso,
        e2e_pub: null,
      },
    ],
    account_private: [
      {
        auth_id: TEST_USER_AUTH_ID,
        email: TEST_EMAIL,
      },
      {
        auth_id: FRIEND_AUTH_ID,
        email: FRIEND_EMAIL,
      },
    ],
    messages: [
      {
        id: 1,
        chat_id: CHAT_ID,
        from_user: 'frienduser',
        text: 'مرحباً! كيف حالك؟',
        msg_type: 'text',
        delivered: true,
        created_at: twoMinAgo,
        reactions: {},
      },
    ],
    groups: [],
    group_asks: [],
    call_peers: [],
    nicknames: [],
    blocks: [],
    stories: [],
    story_views: [],
    chat_reads: [],
    chat_timers: [],
    e2e_keybox: [],
    phones: mockPhone.empty(),
    posts: mockPosts.empty(),
    myStatus: null,
    gameWinsByCode: {},
    tfa: { on: false, ok: true },      // the second password of the account. ok: it was given here
    hold: {},                          // how many milliseconds an answer waits, by the name of the question: { account_private: 3000 }
    asked: [],                         // the names of the questions, in the order they came
    nextMsgId: 2,
    recordedInserts: [],
    recordedBroadcasts: [],
  };
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve(null);
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve(raw);
      }
    });
    req.on('error', () => resolve(null));
  });
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range');
}

function sendJson(res, status, data) {
  setCors(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function sendRows(req, res, rows, status = 200) {
  const accept = String(req.headers.accept || '');
  if (accept.includes('application/vnd.pgrst.object+json')) {
    if (!rows.length) {
      return sendJson(res, 406, {
        code: 'PGRST116',
        details: 'The result contains 0 rows',
        hint: null,
        message: 'JSON object requested, multiple (or no) rows returned',
      });
    }
    return sendJson(res, status, rows[0]);
  }
  return sendJson(res, status, rows);
}

function parseInList(raw) {
  const inner = raw.slice(1, -1);
  if (!inner) return [];
  const items = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (ch === ',' && !inQuotes) {
      items.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  items.push(cur);
  return items;
}

function matchesFilters(row, searchParams) {
  for (const [key, val] of searchParams.entries()) {
    if (key === 'select' || key === 'order' || key === 'limit' || key === 'offset') continue;
    const dot = val.indexOf('.');
    if (dot < 0) continue;
    const op = val.slice(0, dot);
    const target = val.slice(dot + 1);
    const actual = row[key];

    if (op === 'eq') {
      if (String(actual) !== target) return false;
    } else if (op === 'neq') {
      if (String(actual) === target) return false;
    } else if (op === 'in' && target.startsWith('(') && target.endsWith(')')) {
      const list = parseInList(target);
      if (!list.includes(String(actual))) return false;
    } else if (op === 'gt') {
      if (actual == null) return false;
      const aNum = Number(actual);
      const tNum = Number(target);
      if (!Number.isNaN(aNum) && !Number.isNaN(tNum)) {
        if (!(aNum > tNum)) return false;
      } else if (!(String(actual) > target)) {
        return false;
      }
    } else if (op === 'lt') {
      if (actual == null) return false;
      const aNum = Number(actual);
      const tNum = Number(target);
      if (!Number.isNaN(aNum) && !Number.isNaN(tNum)) {
        if (!(aNum < tNum)) return false;
      } else if (!(String(actual) < target)) {
        return false;
      }
    } else if (op === 'cs' && target.startsWith('{') && target.endsWith('}')) {
      const wanted = target.slice(1, -1).split(',').map((s) => s.replace(/^"|"$/g, '')).filter(Boolean);
      if (!Array.isArray(actual)) return false;
      if (!wanted.every((w) => actual.includes(w))) return false;
    }
  }
  return true;
}

function applyOrderAndLimit(rows, searchParams) {
  let out = rows.slice();
  const order = searchParams.get('order');
  if (order) {
    const parts = order.split(',');
    out.sort((a, b) => {
      for (const p of parts) {
        const [col, dir] = p.split('.');
        const desc = dir === 'desc';
        const av = a[col];
        const bv = b[col];
        if (av === bv) continue;
        if (av == null) return 1;
        if (bv == null) return -1;
        if (av < bv) return desc ? 1 : -1;
        if (av > bv) return desc ? -1 : 1;
      }
      return 0;
    });
  }
  const offset = Number(searchParams.get('offset'));
  if (offset > 0) out = out.slice(offset);
  const limit = searchParams.get('limit');
  if (limit !== null) {
    const n = Number(limit);
    if (Number.isFinite(n) && n >= 0) out = out.slice(0, n);
  }
  return out;
}

function wsEncodeFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

function handleWsUpgrade(req, socket, wsSockets) {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  let buffer = Buffer.alloc(0);
  let fragOpcode = 0;
  let fragChunks = [];

  function sendText(str) {
    if (socket.destroyed) return;
    socket.write(wsEncodeFrame(0x1, Buffer.from(str, 'utf8')));
  }

  let lists = true;      // how the app writes its messages, and so how it reads them
  socket.topics = new Set();
  socket.tell = (topic, event, payload) => {
    const say = { type: 'broadcast', event, payload };
    sendText(JSON.stringify(lists ? [null, null, `realtime:${topic}`, 'broadcast', say] : { topic: `realtime:${topic}`, event: 'broadcast', payload: say, ref: null }));
  };
  function relay(topic, payload) {
    if (!wsSockets || !payload) return;
    const rawTopic = String(topic || '').replace(/^realtime:/, '');
    for (const s of wsSockets) {
      if (s !== socket && s.topics && (s.topics.has(topic) || s.topics.has(rawTopic)) && s.tell) {
        s.tell(rawTopic, payload.event, payload.payload);
      }
    }
  }
  function handleBinary(buf) {
    if (!buf || buf.length < 7 || buf[0] !== 3) return;
    const joinRefLen = buf[1], refLen = buf[2], topicLen = buf[3], eventLen = buf[4], metaLen = buf[5], enc = buf[6];
    let off = 7;
    if (buf.length < off + joinRefLen + refLen + topicLen + eventLen + metaLen) return;
    off += joinRefLen + refLen;
    const topic = buf.subarray(off, off + topicLen).toString('utf8'); off += topicLen;
    const event = buf.subarray(off, off + eventLen).toString('utf8'); off += eventLen;
    off += metaLen;
    if (enc !== 1) return;
    let body = {};
    try { body = JSON.parse(buf.subarray(off).toString('utf8')); } catch { return; }
    relay(topic, { event, payload: body });
  }

  function handleMessage(rawText) {
    let msg;
    try {
      msg = JSON.parse(rawText);
    } catch {
      return;
    }

    lists = Array.isArray(msg);
    if (lists) {
      const [joinRef, ref, topic, event, payload] = msg;
      if (event === 'phx_join') {
        socket.topics.add(topic);
        const pgChanges = (payload && payload.config && payload.config.postgres_changes) || [];
        sendText(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: pgChanges } }]));
      } else if (event === 'heartbeat') {
        sendText(JSON.stringify([null, ref, 'phoenix', 'phx_reply', { status: 'ok', response: {} }]));
      } else if (event === 'phx_leave') {
        socket.topics.delete(topic);
        sendText(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]));
      } else if (event === 'broadcast') {
        relay(topic, payload);
        sendText(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]));
      } else if (event === 'access_token') {
        sendText(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]));
      } else if (ref != null) {
        sendText(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]));
      }
      return;
    }

    if (msg && typeof msg === 'object') {
      const { join_ref: joinRef, ref, topic, event, payload } = msg;
      if (event === 'phx_join') {
        socket.topics.add(topic);
        const pgChanges = (payload && payload.config && payload.config.postgres_changes) || [];
        sendText(JSON.stringify({ join_ref: joinRef, ref, topic, event: 'phx_reply', payload: { status: 'ok', response: { postgres_changes: pgChanges } } }));
      } else if (event === 'phx_leave') {
        socket.topics.delete(topic);
        if (ref != null) sendText(JSON.stringify({ join_ref: joinRef, ref, topic, event: 'phx_reply', payload: { status: 'ok', response: {} } }));
      } else if (event === 'broadcast') {
        relay(topic, payload);
        if (ref != null) sendText(JSON.stringify({ join_ref: joinRef, ref, topic, event: 'phx_reply', payload: { status: 'ok', response: {} } }));
      } else if (event === 'heartbeat') {
        sendText(JSON.stringify({ join_ref: null, ref, topic: 'phoenix', event: 'phx_reply', payload: { status: 'ok', response: {} } }));
      } else if (ref != null) {
        sendText(JSON.stringify({ join_ref: joinRef, ref, topic, event: 'phx_reply', payload: { status: 'ok', response: {} } }));
      }
    }
  }

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const byte0 = buffer[0];
      const byte1 = buffer[1];
      const fin = (byte0 & 0x80) !== 0;
      const opcode = byte0 & 0x0f;
      const masked = (byte1 & 0x80) !== 0;
      let payloadLen = byte1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (buffer.length < 4) return;
        payloadLen = buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buffer.length < 10) return;
        const bigLen = buffer.readBigUInt64BE(2);
        if (bigLen > BigInt(10 * 1024 * 1024)) {
          socket.destroy();
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (buffer.length < offset + maskLen + payloadLen) return;

      let maskKey = null;
      if (masked) {
        maskKey = buffer.subarray(offset, offset + 4);
        offset += 4;
      }

      const payload = Buffer.from(buffer.subarray(offset, offset + payloadLen));
      buffer = buffer.subarray(offset + payloadLen);

      if (masked) {
        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= maskKey[i & 3];
        }
      }

      if (opcode === 0x8) {
        if (!socket.destroyed) {
          socket.write(wsEncodeFrame(0x8, payload.subarray(0, 2)));
          socket.end();
        }
        return;
      }
      if (opcode === 0x9) {
        if (!socket.destroyed) socket.write(wsEncodeFrame(0xA, payload));
        continue;
      }
      if (opcode === 0xA) continue;

      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          if (opcode === 0x1) handleMessage(payload.toString('utf8'));
          else handleBinary(payload);
        } else {
          fragOpcode = opcode;
          fragChunks = [payload];
        }
      } else if (opcode === 0x0 && fragOpcode) {
        fragChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(fragChunks);
          const op = fragOpcode;
          fragOpcode = 0;
          fragChunks = [];
          if (op === 0x1) handleMessage(full.toString('utf8'));
          else if (op === 0x2) handleBinary(full);
        }
      }
    }
  });

  socket.on('error', () => {});
}

function createStaticServer(offlineRef = { current: false }) {
  return http.createServer((req, res) => {
    if (offlineRef.current) {
      req.socket.destroy();
      return;
    }
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    let relPath = decodeURIComponent(reqUrl.pathname);
    if (relPath === '/') relPath = '/index.html';

    const resolved = path.resolve(ROOT, '.' + relPath);
    if (resolved !== ROOT && !resolved.startsWith(ROOT + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    fs.stat(resolved, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(resolved).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(resolved).pipe(res);
    });
  });
}

function createMockSupabaseServer(stateRef, offlineRef = { current: false }) {
  const wsSockets = new Set();

  const server = http.createServer(async (req, res) => {
    if (offlineRef.current) {
      req.socket.destroy();
      return;
    }
    if (req.method === 'OPTIONS') {
      setCors(res);
      res.writeHead(204);
      res.end();
      return;
    }

    const state = stateRef.current;
    const groups = mockGroups(state, ROOT);
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const p = url.pathname;

    const unwrapStorageItem = (item) => {
      if (!item) return null;
      let outBuf = item.buf;
      let outType = item.type || 'application/octet-stream';
      const bm = /boundary=([^;\s]+)/i.exec(String(item.type || ''));
      if (bm) {
        const boundary = bm[1].replace(/^"|"$/g, '');
        const at = item.buf.indexOf('filename=');
        if (at >= 0) {
          const from = item.buf.indexOf('\r\n\r\n', at) + 4;
          const to = item.buf.indexOf('\r\n--' + boundary, from);
          const ctm = /Content-Type:\s*([^\r\n;]+)/i.exec(item.buf.toString('latin1', at, from));
          if (from >= 4 && to >= from) {
            outBuf = item.buf.subarray(from, to);
            if (ctm) outType = ctm[1].trim();
          }
        }
      }
      return { buf: outBuf, type: outType };
    };
    const getStorageObject = (bucket, name) => unwrapStorageItem(state.storage && state.storage.get(`${bucket}/${name}`));
    const caller = callerAcc(req, state);
    const postsMod = mockPosts(state, { isGuest: isGuest(req), me: caller, getStorageObject });

    // Storage upload, remove, signed URLs & public download
    if (p.startsWith('/storage/v1/object/')) {
      const rest = p.slice('/storage/v1/object/'.length);
      // Signed URL creation (must run before generic POST upload handler)
      if (req.method === 'POST' && rest.startsWith('sign/')) {
        const signRest = rest.slice('sign/'.length);
        const slash = signRest.indexOf('/');
        const signBody = await readBody(req);
        const canRead = (bucket, objPath) => {
          if (!objPath || !(state.storage && state.storage.has(`${bucket}/${objPath}`))) return false;
          if (bucket === 'posts-media') return postsMod.mediaForMe(objPath);
          return true;
        };
        if (slash < 0) {
          const bucket = decodeURIComponent(signRest);
          const paths = Array.isArray(signBody && signBody.paths) ? signBody.paths : [];
          const out = paths.map((objPath) => {
            const clean = String(objPath || '').replace(/^\/+/, '');
            if (canRead(bucket, clean)) {
              return { error: null, path: objPath, signedURL: `/object/sign/${bucket}/${clean}?token=mock-sign` };
            }
            return { error: 'Object not found', path: objPath, signedURL: null };
          });
          return sendJson(res, 200, out);
        }
        const bucket = decodeURIComponent(signRest.slice(0, slash));
        const clean = decodeURIComponent(signRest.slice(slash + 1)).replace(/^\/+/, '');
        if (!canRead(bucket, clean)) return sendJson(res, 404, { error: 'not_found' });
        return sendJson(res, 200, { signedURL: `/object/sign/${bucket}/${clean}?token=mock-sign` });
      }
      // Signed URL download (raw unwrapped bytes)
      if (req.method === 'GET' && rest.startsWith('sign/')) {
        if (!url.searchParams.get('token')) return sendJson(res, 403, { error: 'invalid_token' });
        const key = decodeURIComponent(rest.slice('sign/'.length));
        const out = unwrapStorageItem(state.storage && state.storage.get(key));
        if (!out) return sendJson(res, 404, { error: 'not_found' });
        setCors(res);
        res.writeHead(200, {
          'Content-Type': out.type,
          'Content-Length': out.buf.length,
          'Accept-Ranges': 'bytes',
        });
        res.end(out.buf);
        return;
      }
      if (req.method === 'POST' || req.method === 'PUT') {
        if (isGuest(req) || (state.posts && state.posts.rejectUpload)) {
          return sendJson(res, 400, { error: 'upload_rejected', message: 'bad_photo' });
        }
        if (rest.startsWith('posts-media/')) {
          const objPath = decodeURIComponent(rest.slice('posts-media/'.length));
          const myCode = caller && caller.code;
          if (!postsMod.postsMediaNameOk(objPath, myCode)) {
            return sendJson(res, 400, { error: 'bad_media', message: 'bad_media' });
          }
        }
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          state.storage = state.storage || new Map();
          state.storage.set(rest, {
            buf: Buffer.concat(chunks),
            type: req.headers['content-type'] || 'application/octet-stream',
          });
          sendJson(res, 200, { Key: rest, Id: rest });
        });
        return;
      }
      if (req.method === 'DELETE') {
        const delBody = await readBody(req);
        const prefixes = Array.isArray(delBody && delBody.prefixes) ? delBody.prefixes : [];
        prefixes.forEach((px) => {
          const full = `${rest}/${px}`;
          if (state.storage) state.storage.delete(full);
          if (state.posts) state.posts.removedMedia.push(full);
        });
        return sendJson(res, 200, prefixes.map((name) => ({ name })));
      }
      if (req.method === 'GET' && rest.startsWith('public/')) {
        const key = rest.slice('public/'.length);
        const out = unwrapStorageItem(state.storage && state.storage.get(key));
        if (!out) return sendJson(res, 404, { error: 'not_found' });
        setCors(res);
        res.writeHead(200, { 'Content-Type': out.type });
        res.end(out.buf);
        return;
      }
    }

    const body = await readBody(req);
    const asked = p.split('/').pop();
    state.asked.push(asked);
    if (state.hold[asked]) await new Promise((r) => setTimeout(r, state.hold[asked]));

    // Auth endpoints
    if (p === '/auth/v1/health') {
      return sendJson(res, 200, {});
    }
    if (p === '/auth/v1/settings') {
      return sendJson(res, 200, { external: { google: false, email: true } });
    }
    if (p === '/auth/v1/token' && req.method === 'POST') {
      const grantType = url.searchParams.get('grant_type') || (body && body.grant_type) || '';
      if (grantType === 'password') {
        const email = String((body && body.email) || '').trim().toLowerCase();
        const password = String((body && body.password) || '');
        if (email === TEST_EMAIL && password === TEST_PASSWORD) {
          return sendJson(res, 200, makeSession(TEST_USER_AUTH_ID, TEST_EMAIL));
        }
        if (email === FRIEND_EMAIL && password === TEST_PASSWORD) {
          return sendJson(res, 200, makeSession(FRIEND_AUTH_ID, FRIEND_EMAIL));
        }
        return sendJson(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
      }
      if (grantType === 'refresh_token') {
        if (body && body.refresh_token === 'mock-refresh-token-0002') {
          return sendJson(res, 200, makeSession(FRIEND_AUTH_ID, FRIEND_EMAIL));
        }
        return sendJson(res, 200, makeSession(TEST_USER_AUTH_ID, TEST_EMAIL));
      }
      return sendJson(res, 400, { error: 'unsupported_grant_type' });
    }
    if (p === '/auth/v1/signup' && req.method === 'POST' && !(body && body.email)) {
      return sendJson(res, 200, makeGuestSession());
    }
    if (p === '/auth/v1/user' && req.method === 'GET') {
      if (isGuest(req)) return sendJson(res, 200, makeGuestSession().user);
      const isFriend = caller && caller.auth_id === FRIEND_AUTH_ID;
      return sendJson(res, 200, makeSession(isFriend ? FRIEND_AUTH_ID : TEST_USER_AUTH_ID, isFriend ? FRIEND_EMAIL : TEST_EMAIL).user);
    }
    if (p === '/auth/v1/logout') {
      setCors(res);
      res.writeHead(204);
      res.end();
      return;
    }

    // Edge Functions
    if (p.startsWith('/functions/v1/')) {
      const fn = p.slice('/functions/v1/'.length);
      if (fn === 'turn') return sendJson(res, 200, { iceServers: [] });
      if (fn === 'notify') return sendJson(res, 200, { ok: true });
      if (fn === 'account') return sendJson(res, 200, { ok: true });
      if (fn === 'phone') return sendJson(res, 200, mockPhone(state).fn(body));
      return sendJson(res, 200, { ok: true });
    }

    // Realtime Broadcast HTTP
    if (p === '/realtime/v1/api/broadcast' && req.method === 'POST') {
      if (body && Array.isArray(body.messages)) {
        state.recordedBroadcasts.push(...body.messages);
        for (const m of body.messages) {
          const rawTopic = String(m.topic || '').replace(/^realtime:/, '');
          for (const s of wsSockets) {
            if (s.topics && (s.topics.has(`realtime:${rawTopic}`) || s.topics.has(rawTopic)) && s.tell) {
              s.tell(rawTopic, m.event, m.payload);
            }
          }
        }
      }
      return sendJson(res, 202, { ok: true });
    }

    // PostgREST RPC
    if (p.startsWith('/rest/v1/rpc/')) {
      const name = p.slice('/rest/v1/rpc/'.length);
      const args = body && typeof body === 'object' ? body : {};
      const ours = groups.call(name, args)
        || mockPhone(state).call(name, args)
        || postsMod.call(name, args);
      if (ours) return sendJson(res, ours.status, ours.body);
      if (name === 'set_block') {
        const meCode = caller ? caller.code : state.accounts[0].code;
        const peer = String(args.p_code || '');
        if (args.p_on) {
          if (!state.blocks.some((b) => b.owner_code === meCode && b.blocked_code === peer)) {
            state.blocks.push({ owner_code: meCode, blocked_code: peer });
          }
        } else {
          state.blocks = state.blocks.filter((b) => !(b.owner_code === meCode && b.blocked_code === peer));
        }
        return sendJson(res, 200, { ok: true });
      }
      if (name === 'remove_friend') {
        const meAcc = caller || state.accounts[0];
        const peer = String(args.p_code || '');
        meAcc.friends = (meAcc.friends || []).filter((c) => c !== peer);
        const pAcc = state.accounts.find((a) => a.code === peer);
        if (pAcc) pAcc.friends = (pAcc.friends || []).filter((c) => c !== meAcc.code);
        return sendJson(res, 200, { ok: true });
      }
      if (name === 'login_lookup') {
        const q = String(args.p_user || '').trim().toLowerCase();
        if (q === 'testuser' || q === 'أحمد') {
          return sendJson(res, 200, [
            { username: 'testuser', email: TEST_EMAIL, legacy: false, google: false },
          ]);
        }
        if (q === 'frienduser' || q === 'سارة') {
          return sendJson(res, 200, [
            { username: 'frienduser', email: FRIEND_EMAIL, legacy: false, google: false },
          ]);
        }
        return sendJson(res, 200, []);
      }
      if (name === 'group_by_code') return sendJson(res, 200, state.groups.filter((g) => g.code === args.p_code));
      if (name === 'join_group_by_code') {      // the link of a call lets everybody in; a group has a door (group_ask)
        const g = state.groups.find((x) => x.code === args.p_code);
        if (!g || !/^CALL-/.test(g.code)) return sendJson(res, 200, []);
        const who = isGuest(req) ? 'Guest 1' : 'testuser';
        if (!g.members.includes(who)) g.members = g.members.concat([who]);
        return sendJson(res, 200, [{ name: who }]);
      }
      if (name === 'tfa_status') return sendJson(res, 200, state.tfa);
      if (name === 'tfa_verify') { state.tfa.ok = true; return sendJson(res, 200, { ok: true }); }
      if (name === 'my_account') return sendJson(res, 200, state.tfa.on && !state.tfa.ok ? [] : (caller ? [caller] : []));
      if (name === 'init_e2e_pub') {
        const meAcc = caller || state.accounts[0];
        if (!meAcc.e2e_pub && args.p_pub) {
          meAcc.e2e_pub = String(args.p_pub);
        }
        return sendJson(res, 200, meAcc.e2e_pub || null);
      }
      if (name === 'my_status') return sendJson(res, 200, state.myStatus || { admin: false, ban: null });
      if (name === 'wallet_get') {
        return sendJson(res, 200, {
          stars: 25,
          wins: {},
          data: { frames: {}, missions: {}, purchases: 0 },
          addons: { own: [] },
        });
      }
      if (name === 'mark_read') {
        const reads = args.p_reads && typeof args.p_reads === 'object' ? args.p_reads : {};
        const out = Object.entries(reads).map(([chat_id, read_at]) => ({ chat_id, read_at }));
        return sendJson(res, 200, out);
      }
      if (name === 'sched_list') return sendJson(res, 200, []);
      if (name === 'auto_reply_get') return sendJson(res, 200, { away_on: false, greet_on: false });
      if (name === 'get_game_wins') return sendJson(res, 200, (state.gameWinsByCode && state.gameWinsByCode[args.p_code]) || []);
      if (name === 'record_game_win') {
        if (!caller) return sendJson(res, 401, { code: 'P0001', message: 'not_signed_in' });
        const game = String(args.p_game || '');
        const opp = String(args.p_opponent || '');
        if (game && opp) {
          state.posts.gameWins.push({
            id: state.posts.nextGameWinId++,
            game,
            winner_code: caller.code,
            opponent_code: opp,
            at: new Date().toISOString(),
          });
        }
        return sendJson(res, 200, { ok: true });
      }
      if (name === 'submit_bb_score') {
        if (!caller) return sendJson(res, 401, { code: 'P0001', message: 'not_signed_in' });
        state.posts.bbBest.push({
          owner_code: caller.code,
          kind: String(args.p_kind || 'solo'),
          score: Number(args.p_score || 0),
          day: new Date().toISOString().slice(0, 10),
        });
        return sendJson(res, 200, { ok: true });
      }
      if (name === 'set_show_game_wins') {
        if (!caller) return sendJson(res, 401, { code: 'P0001', message: 'not_signed_in' });
        const cur = state.posts.gameSettings[caller.code] || { auto_post: 'off', post_audience: 'friends', mention_ok: true, show_wins: true };
        cur.show_wins = !!args.p_show;
        state.posts.gameSettings[caller.code] = cur;
        return sendJson(res, 200, !!args.p_show);
      }
      return sendJson(res, 200, { ok: true });
    }

    // PostgREST Tables
    if (p.startsWith('/rest/v1/')) {
      const table = p.slice('/rest/v1/'.length);
      const validTables = [
        'accounts', 'account_private', 'messages', 'groups', 'nicknames',
        'blocks', 'stories', 'story_views', 'chat_reads', 'chat_timers', 'e2e_keybox',
      ];
      if (!validTables.includes(table)) {
        return sendJson(res, 200, []);
      }
      const rows = state[table];

      if (req.method === 'GET' || req.method === 'HEAD') {
        const filtered = rows.filter((r) => matchesFilters(r, url.searchParams));
        const ordered = applyOrderAndLimit(filtered, url.searchParams);
        return sendRows(req, res, ordered, 200);
      }

      if (req.method === 'POST') {
        const incoming = Array.isArray(body) ? body : [body || {}];
        const why = table === 'messages' && incoming.map((item) => groups.refuses(item)).find(Boolean);
        if (why) return sendJson(res, 400, { code: 'P0001', message: why, details: null, hint: null });
        const inserted = incoming.map((item) => {
          const row = Object.assign({}, item);
          if (table === 'groups') groups.fresh(row);
          if (table === 'messages') {
            if (row.id == null) row.id = state.nextMsgId++;
            if (!row.created_at) row.created_at = new Date().toISOString();
            if (row.delivered == null) row.delivered = false;
            if (!row.reactions) row.reactions = {};
            state.recordedInserts.push(Object.assign({}, row));
          }
          rows.push(row);
          return row;
        });
        return sendRows(req, res, inserted, 201);
      }

      if (req.method === 'PATCH') {
        const patch = body && typeof body === 'object' ? body : {};
        const matched = rows.filter((r) => matchesFilters(r, url.searchParams));
        matched.forEach((r) => Object.assign(r, patch));
        return sendRows(req, res, matched, 200);
      }

      if (req.method === 'DELETE') {
        const kept = [];
        const removed = [];
        for (const r of rows) {
          if (matchesFilters(r, url.searchParams)) removed.push(r);
          else kept.push(r);
        }
        state[table] = kept;
        return sendRows(req, res, removed, 200);
      }
    }

    return sendJson(res, 404, { error: 'not_found', path: p });
  });

  server.on('upgrade', (req, socket) => {
    if (offlineRef.current) {
      socket.destroy();
      return;
    }
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (url.pathname.startsWith('/realtime/v1/websocket')) {
      wsSockets.add(socket);
      socket.on('close', () => wsSockets.delete(socket));
      handleWsUpgrade(req, socket, wsSockets);
      return;
    }
    socket.destroy();
  });

  return { server, wsSockets };
}

function listenOnLocalhost(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve(addr.port);
    });
  });
}

async function startMockServers() {
  const stateRef = { current: createInitialState() };
  const offlineRef = { current: false };
  const staticServer = createStaticServer(offlineRef);
  const { server: mockServer, wsSockets } = createMockSupabaseServer(stateRef, offlineRef);

  const [appPort, mockPort] = await Promise.all([
    listenOnLocalhost(staticServer),
    listenOnLocalhost(mockServer),
  ]);

  return {
    appUrl: `http://127.0.0.1:${appPort}`,
    mockOrigin: `http://127.0.0.1:${mockPort}`,
    mockWsOrigin: `ws://127.0.0.1:${mockPort}`,
    /* what the server holds, to look at or to change in a test */
    get state() {
      return stateRef.current;
    },
    setOffline(on) {
      offlineRef.current = !!on;
      if (on) {
        for (const s of wsSockets) {
          try { s.destroy(); } catch {}
        }
        wsSockets.clear();
      }
    },
    reset() {
      stateRef.current = createInitialState();
    },
    /* the server says something on a live channel of the app: tell('global_unread_testuser', 'fask', {}) */
    tell(topic, event, payload) {
      for (const s of wsSockets) if (s.tell) s.tell(topic, event, payload);
    },
    getInsertedMessages() {
      return stateRef.current.recordedInserts.slice();
    },
    getBroadcasts() {
      return stateRef.current.recordedBroadcasts.slice();
    },
    async close() {
      for (const s of wsSockets) {
        try { s.destroy(); } catch {}
      }
      wsSockets.clear();
      await Promise.all([
        new Promise((r) => staticServer.close(() => r())),
        new Promise((r) => mockServer.close(() => r())),
      ]);
    },
  };
}

module.exports = { startMockServers, CHAT_ID, TEST_EMAIL, FRIEND_EMAIL, TEST_PASSWORD };
