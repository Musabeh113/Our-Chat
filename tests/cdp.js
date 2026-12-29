'use strict';

const fs = require('fs');
const os = require('os');
const net = require('net');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const SUPABASE_HTTPS = 'https://ssernjzfqktyeatnwvwa.supabase.co';
const SUPABASE_WSS = 'wss://ssernjzfqktyeatnwvwa.supabase.co';

function findChrome() {
  const candidates = [];
  if (process.env.CHROME_BIN) candidates.push(process.env.CHROME_BIN);
  candidates.push(
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  );
  for (const c of candidates) {
    if (path.isAbsolute(c)) {
      if (fs.existsSync(c)) return c;
      continue;
    }
    try {
      const out = execFileSync('which', [c], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
      if (out) return out.split('\n')[0];
    } catch {}
  }
  throw new Error('Could not find Chrome/Chromium binary. Set CHROME_BIN to override.');
}

function encodeClientFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  const maskKey = crypto.randomBytes(4);
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  const masked = Buffer.alloc(len);
  for (let i = 0; i < len; i++) {
    masked[i] = payloadBuf[i] ^ maskKey[i & 3];
  }
  return Buffer.concat([header, maskKey, masked]);
}

function connectWs(wsUrl) {
  return new Promise((resolve, reject) => {
    const u = new URL(wsUrl);
    const port = Number(u.port) || 80;
    const host = u.hostname;
    const wsKey = crypto.randomBytes(16).toString('base64');
    const socket = net.connect(port, host);
    const listeners = new Set();
    let closed = false;
    let upgraded = false;
    let buffer = Buffer.alloc(0);
    let fragOpcode = 0;
    let fragChunks = [];

    function fail(err) {
      if (!upgraded) reject(err);
      closed = true;
      for (const fn of listeners) fn({ type: 'close', error: err });
      listeners.clear();
      try { socket.destroy(); } catch {}
    }

    socket.once('error', fail);
    socket.on('close', () => {
      if (!closed) {
        closed = true;
        for (const fn of listeners) fn({ type: 'close' });
        listeners.clear();
      }
    });

    function parseFrames() {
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
          payloadLen = Number(buffer.readBigUInt64BE(2));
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
          for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i & 3];
        }

        if (opcode === 0x8) {
          closed = true;
          try { socket.write(encodeClientFrame(0x8, Buffer.alloc(0))); } catch {}
          try { socket.end(); } catch {}
          return;
        }
        if (opcode === 0x9) {
          if (!closed) socket.write(encodeClientFrame(0xA, payload));
          continue;
        }
        if (opcode === 0xA) continue;

        if (opcode === 0x1 || opcode === 0x2) {
          if (fin) {
            if (opcode === 0x1) {
              const text = payload.toString('utf8');
              for (const fn of listeners) fn({ type: 'message', data: text });
            }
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
            if (op === 0x1) {
              const text = full.toString('utf8');
              for (const fn of listeners) fn({ type: 'message', data: text });
            }
          }
        }
      }
    }

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!upgraded) {
        const idx = buffer.indexOf('\r\n\r\n');
        if (idx < 0) return;
        const head = buffer.subarray(0, idx).toString('utf8');
        buffer = buffer.subarray(idx + 4);
        if (!/^HTTP\/1\.1 101\b/i.test(head)) {
          return fail(new Error('WebSocket upgrade failed: ' + head.split('\r\n')[0]));
        }
        upgraded = true;
        resolve({
          send(text) {
            if (closed) throw new Error('WebSocket closed');
            socket.write(encodeClientFrame(0x1, Buffer.from(text, 'utf8')));
          },
          on(fn) {
            listeners.add(fn);
          },
          close() {
            if (closed) return;
            closed = true;
            try { socket.write(encodeClientFrame(0x8, Buffer.alloc(0))); } catch {}
            try { socket.end(); } catch {}
          },
        });
      }
      parseFrames();
    });

    socket.once('connect', () => {
      socket.write(
        `GET ${u.pathname}${u.search} HTTP/1.1\r\n` +
        `Host: ${u.host}\r\n` +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Key: ${wsKey}\r\n` +
        'Sec-WebSocket-Version: 13\r\n\r\n'
      );
    });
  });
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
  });
}

function waitForDevToolsUrl(proc, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Timed out waiting for Chrome DevTools endpoint. Stderr:\n' + stderr));
    }, timeoutMs);

    function onData(chunk) {
      stderr += chunk.toString('utf8');
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        cleanup();
        resolve(m[1]);
      }
    }
    function onExit(code, signal) {
      cleanup();
      reject(new Error(`Chrome exited early (code=${code}, signal=${signal}). Stderr:\n${stderr}`));
    }
    function cleanup() {
      clearTimeout(timer);
      proc.stderr.off('data', onData);
      proc.off('exit', onExit);
    }
    proc.stderr.on('data', onData);
    proc.once('exit', onExit);
  });
}

function createCdpClient(ws) {
  let nextId = 1;
  const pending = new Map();
  const eventHandlers = new Map();

  ws.on((ev) => {
    if (ev.type === 'close') {
      for (const { reject } of pending.values()) {
        reject(new Error('CDP connection closed'));
      }
      pending.clear();
      return;
    }
    if (ev.type !== 'message') return;
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg.id != null) {
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    } else if (msg.method) {
      const hs = eventHandlers.get(msg.method);
      if (hs) for (const fn of hs) fn(msg.params || {});
    }
  });

  return {
    send(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        try {
          ws.send(JSON.stringify({ id, method, params }));
        } catch (err) {
          pending.delete(id);
          reject(err);
        }
      });
    },
    on(method, fn) {
      if (!eventHandlers.has(method)) eventHandlers.set(method, new Set());
      eventHandlers.get(method).add(fn);
    },
    close() {
      ws.close();
    },
  };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function buildInitScript({ mockOrigin, mockWsOrigin, initLang }) {
  const parts = [
    '(function(){',
    `  var ORIG_HTTP = ${JSON.stringify(SUPABASE_HTTPS)};`,
    `  var ORIG_WS = ${JSON.stringify(SUPABASE_WSS)};`,
    `  var MOCK_HTTP = ${JSON.stringify(mockOrigin)};`,
    `  var MOCK_WS = ${JSON.stringify(mockWsOrigin)};`,
    '  function rewriteHttp(u) {',
    '    if (typeof u === "string" && u.indexOf(ORIG_HTTP) === 0) return MOCK_HTTP + u.slice(ORIG_HTTP.length);',
    '    return u;',
    '  }',
    '  function rewriteWs(u) {',
    '    if (typeof u === "string" && u.indexOf(ORIG_WS) === 0) return MOCK_WS + u.slice(ORIG_WS.length);',
    '    return u;',
    '  }',
    '  var origFetch = window.fetch.bind(window);',
    '  window.fetch = function(input, init) {',
    '    if (typeof input === "string") {',
    '      input = rewriteHttp(input);',
    '    } else if (input instanceof URL) {',
    '      input = rewriteHttp(input.href);',
    '    } else if (input && typeof input.url === "string") {',
    '      var nextUrl = rewriteHttp(input.url);',
    '      if (nextUrl !== input.url) {',
    '        input = new Request(nextUrl, input);',
    '      }',
    '    }',
    '    return origFetch(input, init);',
    '  };',
    '  var OrigWS = window.WebSocket;',
    '  function PatchedWS(url, protocols) {',
    '    var target = rewriteWs(url instanceof URL ? url.href : String(url));',
    '    return protocols !== undefined ? new OrigWS(target, protocols) : new OrigWS(target);',
    '  }',
    '  PatchedWS.prototype = OrigWS.prototype;',
    '  PatchedWS.CONNECTING = OrigWS.CONNECTING;',
    '  PatchedWS.OPEN = OrigWS.OPEN;',
    '  PatchedWS.CLOSING = OrigWS.CLOSING;',
    '  PatchedWS.CLOSED = OrigWS.CLOSED;',
    '  window.WebSocket = PatchedWS;',
  ];
  if (initLang === 'en' || initLang === 'am') {
    parts.push(`  try { localStorage.setItem('ui_lang', ${JSON.stringify(initLang)}); } catch (e) {}`);
  }
  parts.push('})();');
  return parts.join('\n');
}

async function launchMobilePage({ mockOrigin, mockWsOrigin, initLang }) {
  const chromeBin = findChrome();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ourchat-e2e-'));
  const args = [
    '--headless=new',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--remote-debugging-port=0',
    `--user-data-dir=${tmpDir}`,
    '--window-size=390,844',
    '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1 , EXCLUDE localhost',
    // Through a proxy the rule above does not hold, and the page would reach the real server
    '--no-proxy-server',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
    '--disable-background-networking',
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ];

  const proc = spawn(chromeBin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let cdp = null;
  const pageErrors = [];

  try {
    const browserWsUrl = await waitForDevToolsUrl(proc);
    const u = new URL(browserWsUrl);
    const targets = await httpGetJson(`http://127.0.0.1:${u.port}/json/list`);
    const pageTarget = targets.find((t) => t.type === 'page');
    if (!pageTarget || !pageTarget.webSocketDebuggerUrl) {
      throw new Error('Could not find Chrome page target');
    }

    const ws = await connectWs(pageTarget.webSocketDebuggerUrl);
    cdp = createCdpClient(ws);

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await cdp.send('Emulation.setTouchEmulationEnabled', {
      enabled: true,
      maxTouchPoints: 5,
    });
    await cdp.send('Emulation.setUserAgentOverride', {
      userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    });

    cdp.on('Runtime.exceptionThrown', (params) => {
      const d = params.exceptionDetails || {};
      const ex = d.exception || {};
      const text = ex.description || d.text || 'Unknown exception';
      pageErrors.push(text);
    });

    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: buildInitScript({ mockOrigin, mockWsOrigin, initLang }),
    });
  } catch (err) {
    try { if (cdp) cdp.close(); } catch {}
    try { proc.kill('SIGKILL'); } catch {}
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    throw err;
  }

  async function evalJS(expression) {
    const res = await cdp.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      const ex = res.exceptionDetails.exception || {};
      throw new Error('Page eval error: ' + (ex.description || res.exceptionDetails.text));
    }
    return res.result ? res.result.value : undefined;
  }

  async function waitFor(expr, label, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    let lastVal;
    while (Date.now() < deadline) {
      try {
        lastVal = await evalJS(expr);
        if (lastVal) return lastVal;
      } catch {}
      await sleep(40);
    }
    throw new Error(`Timed out waiting for: ${label} (last value: ${JSON.stringify(lastVal)})`);
  }

  // Chrome now and then refuses to open a page that is open already (net::ERR_ABORTED), and the old page stays as it was.
  // So it is asked again, and nothing goes on before the old page is gone.
  async function goto(url) {
    await evalJS('window.__oldPage = true');
    for (let tries = 1; ; tries++) {
      const { errorText } = await cdp.send('Page.navigate', { url });
      if (!errorText) break;
      if (tries === 5) throw new Error(`could not open ${url}: ${errorText}`);
      await new Promise((r) => setTimeout(r, 400));
    }
    await waitFor('!window.__oldPage && document.readyState === "complete"', `page load ${url}`, 15000);
  }

  async function setViewport(width, height, deviceScaleFactor = 2) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor,
      mobile: true,
    });
    await evalJS('new Promise(function(r){ requestAnimationFrame(function(){ requestAnimationFrame(r); }); })');
  }

  async function screenshot(filePath) {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
  }

  async function click(selector, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    let lastReason = 'element not found';
    let point = null;
    const selJson = JSON.stringify(selector);

    while (Date.now() < deadline) {
      const probe = await evalJS(`(function(){
        var el = document.querySelector(${selJson});
        if (!el) return { ok: false, reason: 'element not found' };
        el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
        // While a sheet slides in, the button leaves the place that was measured, and the tap lands on the one next to it
        var moving = document.getAnimations().some(function (a) {
          var e = a.effect;
          return e && e.target && e.target.contains(el) && a.playState !== 'finished' && e.getComputedTiming().endTime !== Infinity;
        });
        if (moving) return { ok: false, reason: 'element is still moving' };
        var cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) {
          return { ok: false, reason: 'element not visible' };
        }
        if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[disabled]')) {
          return { ok: false, reason: 'element is disabled' };
        }
        var r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) {
          return { ok: false, reason: 'element has zero size' };
        }
        var cx = r.left + r.width / 2;
        var cy = r.top + r.height / 2;
        if (cx < 0 || cy < 0 || cx >= window.innerWidth || cy >= window.innerHeight) {
          return { ok: false, reason: 'element outside viewport' };
        }
        var hit = document.elementFromPoint(cx, cy);
        if (!hit || (hit !== el && !el.contains(hit))) {
          return { ok: false, reason: 'element obscured by ' + (hit ? (hit.tagName + (hit.id ? '#' + hit.id : '') + (hit.className ? '.' + String(hit.className).trim().split(/\\s+/).join('.') : '')) : 'nothing') };
        }
        // The words of a page that has just appeared are still being translated, and what is under them moves
        return new Promise(function (done) {
          requestAnimationFrame(function () { requestAnimationFrame(function () {
            var b = el.getBoundingClientRect();
            var still = Math.abs(b.left - r.left) < 1 && Math.abs(b.top - r.top) < 1 && Math.abs(b.height - r.height) < 1;
            done(still ? { ok: true, x: cx, y: cy } : { ok: false, reason: 'element is still moving' });
          }); });
        });
      })()`);

      if (probe && probe.ok) {
        point = { x: probe.x, y: probe.y };
        break;
      }
      lastReason = (probe && probe.reason) || lastReason;
      await sleep(40);
    }

    if (!point) {
      throw new Error(`Cannot click "${selector}": ${lastReason}`);
    }

    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 });
  }

  async function type(selector, text) {
    await click(selector);
    const selJson = JSON.stringify(selector);
    await evalJS(`(function(){
      var el = document.querySelector(${selJson});
      if (!el) return;
      el.focus();
      if (el.value) {
        el.value = '';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    })()`);
    await cdp.send('Input.insertText', { text });
    await sleep(50);
  }

  async function close() {
    try { if (cdp) cdp.close(); } catch {}
    if (proc.exitCode === null) {
      proc.kill('SIGTERM');
      await new Promise((resolve) => {
        const t = setTimeout(() => {
          try { proc.kill('SIGKILL'); } catch {}
          resolve();
        }, 3000);
        proc.once('exit', () => { clearTimeout(t); resolve(); });
      });
    }
    // Chrome goes on writing there for a moment after it closes
    for (let i = 0; i < 20; i++) {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); break; } catch { await sleep(100); }
    }
  }

  let networkEnabled = false;
  async function setOffline(offline) {
    if (!networkEnabled) {
      await cdp.send('Network.enable');
      networkEnabled = true;
    }
    await cdp.send('Network.emulateNetworkConditions', {
      offline: !!offline,
      latency: 0,
      downloadThroughput: offline ? 0 : -1,
      uploadThroughput: offline ? 0 : -1,
    });
  }

  return {
    evalJS,
    waitFor,
    goto,
    setViewport,
    setOffline,
    screenshot,
    click,
    type,
    getErrors: () => pageErrors.slice(),
    close,
  };
}

module.exports = { launchMobilePage, findChrome };
