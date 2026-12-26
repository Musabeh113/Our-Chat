#!/usr/bin/env node
/* Draws ideas for a screen as one picture, with the app's own styles and icons, so that the owner can choose before the app is changed.

   node .agents/skills/ourchat-design/scripts/ideas.js one.html two.html three.html [--out ideas.png] [--as ar,ar-dark,en] [--size 360x640]

   An idea is a piece of HTML: only what is inside the screen, with its own <style> if it needs one. Keep the pieces outside the repository.
     <!-- idea: name | what is new in it, in one sentence -->      the first line. It is written above the pictures
     <i data-ic="phone"></i>                                       an icon of the app. The names are in ICONS, in js/core.js
     <b data-en="Chats" data-am="ውይይቶች">المحادثات</b>                the same words in the other languages
     <input placeholder="ابحث" data-en="Search">                    the same for a field

   With one kind of picture (--as ar) the ideas stand side by side, to compare them. With more, each idea gets a row.
   --as says which pictures each idea gets: a language (ar, en, am), and after it dark, xl (the largest text), a look (night, candy, neon...)
   or a shape (majlis, barq), as in ar-dark, en-xl, ar-candy, ar-barq. */
var fs = require('fs'), os = require('os'), path = require('path'), url = require('url'), cp = require('child_process');
var ROOT = path.join(__dirname, '..', '..', '..', '..'), files = [], opt = { out: 'ideas.png', as: 'ar,ar-dark,en', size: '360x640' };
for (var a = process.argv.slice(2), i = 0; i < a.length; i++) { if (/^--(out|as|size)$/.test(a[i])) opt[a[i].slice(2)] = a[++i]; else files.push(a[i]); }
if (!files.length || files[0] === '--help') { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^[^]*?\/\* ?/, '')); process.exit(files.length ? 0 : 1); }

var core = fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8'), at = core.indexOf('var ICONS={');
var ICONS = new Function('return ' + core.slice(at + 10, core.indexOf('\n};', at) + 2))();
var css = fs.readFileSync(path.join(ROOT, 'css/app.css'), 'utf8'), size = opt.size.split('x').map(Number), DIR = { ar: 'rtl', en: 'ltr', am: 'ltr' };
var FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@300..700&amp;display=swap">';
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ideas-')), bad = [];
process.on('uncaughtException', function(e) { console.error('ideas.js: ' + e.message); process.exit(1); });
/* Chrome goes on writing in its folder for a moment after it closes */
process.on('exit', function() { for (var i = 0; i < 20; i++) { try { fs.rmSync(tmp, { recursive: true, force: true }); break; } catch (e) { cp.spawnSync('sleep', ['0.1']); } } });
function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

/* 'ar-dark-xl' -> the language, and what to put on <html> */
function kind(k) {
  var p = k.split('-'), o = { lang: p[0], dark: false, html: '', name: k };
  if (!DIR[p[0]]) throw new Error('--as: "' + k + '" has to begin with ar, en or am');
  p.slice(1).forEach(function(x) {
    if (x === 'dark') o.dark = true;
    else if (x === 'l' || x === 'xl') o.html += ' data-fs="' + x + '"';
    else if (css.indexOf('data-look="' + x + '"') >= 0) o.html += ' data-look="' + x + '"';
    else if (css.indexOf('data-shape="' + x + '"') >= 0 || x === 'majlis') o.html += ' data-shape="' + x + '"';
    else throw new Error('--as: "' + x + '" is not a look or a shape of the app');
  });
  return o;
}
var kinds = opt.as.split(',').map(kind);

function screen(piece, k) {
  var s = piece.replace(/<i\b([^>]*?)\bdata-ic="([^"]+)"([^>]*)><\/i>/g, function(all, b, n, c) {
    if (!ICONS[n]) bad.push('there is no icon named "' + n + '"');
    var cls = (/data-c="([^"]+)"/.exec(b + c) || [])[1] || 'svg-ic';
    return '<svg class="' + cls + (n === 'back' ? ' ic-back' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (ICONS[n] || '') + '"/></svg>';
  });
  var words = k.lang === 'ar' ? '' : '<script>document.querySelectorAll("[data-' + k.lang + ']").forEach(function(e){var w=e.getAttribute("data-' + k.lang + '");if("placeholder" in e)e.placeholder=w;else e.textContent=w})</script>';
  return '<!doctype html><html lang="' + k.lang + '" dir="' + DIR[k.lang] + '"' + k.html + '><head><meta charset="utf-8"><meta name="color-scheme" content="light dark">' + FONT +
    '<link rel="stylesheet" href="' + url.pathToFileURL(path.join(ROOT, 'css/app.css')) + '"><style>html,body{overflow:hidden}*,*::before,*::after{animation-delay:-9s!important;animation-play-state:paused!important}</style></head><body>' + s + words + '</body></html>';
}

var beside = kinds.length === 1, head = beside ? 124 : 72;
var parts = files.map(function(f, n) {
  var piece = fs.readFileSync(f, 'utf8'), t = (/<!--\s*idea:\s*([^|]*?)\s*(?:\|\s*([^]*?)\s*)?-->/.exec(piece) || [0, path.basename(f, '.html'), '']);
  return '<section><header><h1>' + (files.length > 1 ? n + 1 + '. ' : '') + esc(t[1]) + '</h1><p>' + esc(t[2] || '') + '</p></header><div>' + kinds.map(function(k) {
    var name = n + '-' + k.name + '.html'; fs.writeFileSync(path.join(tmp, name), screen(piece, k));
    return '<iframe src="' + name + '" style="color-scheme:' + (k.dark ? 'dark' : 'light') + '"></iframe>';
  }).join('') + '</div></section>';
});
if (bad.length) { console.error('ideas.js: ' + bad.filter(function(x, i) { return bad.indexOf(x) === i; }).join('; ') + '. The names are: ' + Object.keys(ICONS).join(' ')); process.exit(1); }

var across = beside ? files.length : kinds.length, down = beside ? 1 : files.length;
var W = across * (size[0] + 24) + 24, H = down * (size[1] + head + 24) + 16;
fs.writeFileSync(path.join(tmp, 'sheet.html'), '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">' + FONT + '<style>body{margin:0;padding:8px 24px;background:#d5dae3;color:#16202c;font-family:"Readex Pro",system-ui,sans-serif;' + (beside ? 'display:flex;gap:24px' : '') + '}' +
  'section{flex:none;height:' + (size[1] + head + 24) + 'px}header{height:' + head + 'px;box-sizing:border-box;padding:8px 4px 0;overflow:hidden;' + (beside ? 'width:' + size[0] + 'px' : '') + '}h1{font-size:21px;line-height:30px;margin:0}p{font-size:15px;line-height:24px;margin:0;color:#445063}' +
  'div{display:flex;gap:24px}iframe{flex:none;width:' + size[0] + 'px;height:' + size[1] + 'px;border:0;border-radius:22px;box-shadow:0 0 0 1px rgba(22,32,44,.18)}</style>' + parts.join('') + '</html>');

var chrome = process.env.CHROME_BIN || 'google-chrome';
try { chrome = require(path.join(ROOT, 'tests/cdp.js')).findChrome(); } catch (e) {}
var out = path.resolve(opt.out); fs.rmSync(out, { force: true });
var r = cp.spawnSync(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--user-data-dir=' + path.join(tmp, 'chrome'),
  '--force-device-scale-factor=2', '--virtual-time-budget=5000', '--window-size=' + W + ',' + H, '--screenshot=' + out, String(url.pathToFileURL(path.join(tmp, 'sheet.html')))], { timeout: 90000 });
if (!fs.existsSync(out) || r.error) { console.error('ideas.js: Chrome did not draw the picture. ' + (r.error || String(r.stderr).split('\n').slice(-3).join(' '))); process.exit(1); }
console.log(out);
