/* Gives every file of the app a mark made from its own content (?v=...), and writes it wherever the file is asked for:
     - index.html      the style file and the scripts of the page
     - js/core.js      APP_FILES: files the app asks for later
     - sw.js           the list the phone keeps, and the version it belongs to
   A phone keeps using the copy it has for as long as the mark is the same, so opening the app downloads nothing again
   and an update only downloads what really changed. A changed file without a new mark never reaches the phones.
   tools/bump.sh runs this, there is no need to run it by hand. */
var fs = require('fs'), path = require('path'), crypto = require('crypto');
var ROOT = path.join(__dirname, '..'), LANGS = /^js\/i18n-[a-z]+\.js$/;
function read(f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }
function write(f, s) { fs.writeFileSync(path.join(ROOT, f), s); }
function mark(f) { return crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex').slice(0, 12); }
function url(f) { return './' + f + '?v=' + mark(f); }
function swap(s, re, by, what) { if (!re.test(s)) throw new Error('marks.js: could not find ' + what); re.lastIndex = 0; return s.replace(re, by); }

/* The order matters: each step writes into a file that the next step marks */
var later = [], core = read('js/core.js');
core = swap(core, /^var APP_FILES=\{([^}]*)\};/m, function(all, inside) {
  later = (inside.match(/'[^']+'(?=:)/g) || []).map(function(k) { return k.slice(1, -1); });
  return 'var APP_FILES={' + later.map(function(f) { return "'" + f + "':'" + mark(f) + "'"; }).join(',') + '};';
}, 'APP_FILES in js/core.js');
write('js/core.js', core);

var first = [];
write('index.html', swap(read('index.html'), /\.\/([\w\/.-]+\.(?:css|js))\?v=[\w.-]+/g, function(all, f) { first.push(f); return url(f); }, 'the scripts in index.html'));

var ver = /^var APP_BUILD_VER='([^']+)';/m.exec(core)[1];
var files = ['index.html'].concat(first, later.filter(function(f) { return !LANGS.test(f); }));
var list = function(a) { return '[\n' + a.map(function(f) { return "  '" + url(f) + "'"; }).join(',\n') + '\n]'; };
var sw = read('sw.js');
sw = swap(sw, /^var APP_VER = '[^']*';/m, "var APP_VER = '" + ver + "';", 'APP_VER in sw.js');
sw = swap(sw, /^var FILES = \[[^\]]*\]/m, 'var FILES = ' + list(files), 'FILES in sw.js');
sw = swap(sw, /^var LANG_FILES = \[[^\]]*\]/m, 'var LANG_FILES = ' + list(later.filter(function(f) { return LANGS.test(f); })), 'LANG_FILES in sw.js');
write('sw.js', sw);
console.log('marked ' + files.length + ' files + ' + (later.length + 1 + first.length - files.length) + ' languages');
