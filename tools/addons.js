/* Writes addons/catalog.json, the list of add-ons the app reads, from tools/addons.json. It adds to each one the size of its files, and what
   each file must be: a phone refuses a file that is anything else (js/addons.js).
   It stops the update when something is wrong with an add-on:
     - a file changed after it was published. Phones that have it would never get the change: a change needs a new version, in a new folder
     - nobody is written down as its owner, or it is too big, or its words have no English or Amharic
     - it keeps things in a store that is not emptied when it goes, or when someone signs out (forget in js/addons.js)
     - one that people have is missing. To take it away, tools/remove-addon.js: then the phones know that it has to go
   An add-on with stickers has a pack.json, which says what is in the pack and who owns it. Its pictures are in addons/packs/<pack>/<version>:
   a published one never changes, because messages that were sent long ago still show it. They only go with tools/remove-addon.js.
   tools/bump.sh runs this, there is no need to run it by hand. */
var fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
var ROOT = path.join(__dirname, '..'), KB = 1024, bad = [];
function read(f) { return fs.readFileSync(path.join(ROOT, f)); }
function gz(f) { return zlib.gzipSync(read(f), { level: 9 }).length; }
function git(what) { try { return require('child_process').execSync('git ' + what, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) { return ''; } }
function lines(f) { return read('tools/i18n/' + f).toString().split('\n').map(function(l) { return l.split('\t')[0].trim(); }); }
/* The list as it is on the site now */
function published() { try { return JSON.parse(git('show origin/main:addons/catalog.json')); } catch (e) { return []; } }

var before = published(), en = lines('en.tsv'), am = lines('am.tsv');
// The names have to be ones that the phone accepts (STK in js/addons.js). The still picture is what the panel and a slow phone show.
function pack(file, no) {
  var p = JSON.parse(read(file)), l = p.license || {}, dir = 'addons/packs/' + p.id + '/' + p.v + '/', words = [p.name];
  var size = function(f, most) { var n = 0; try { n = read(dir + f).length / KB; } catch (e) { no('there is no ' + dir + f); } if (n > most) no(dir + f + ' is ' + Math.round(n) + ' KB, and the most is ' + most); };
  if (!/^[a-z0-9-]{2,24}$/.test(p.id) || !/^\d{1,4}$/.test(p.v)) no('its pack is not named right');
  if (!l.type || !l.holder || !l.proof || l.until === undefined) no('its licence needs: type, holder, proof, until');
  if (l.until && !(Date.parse(l.until) > Date.now())) no('its licence ended. Take the pack out of the store, and leave its pictures');
  p.list.forEach(function(s) {
    if (!/^[a-z0-9-]{1,32}$/.test(s[0]) || !/^\p{Extended_Pictographic}\S* \S/u.test(s[1])) no('a sticker needs a name, and an emoji before its words: ' + s[0]);
    words.push(s[1]); size(s[0] + '.webp', 25); if (s[2]) size(s[0] + '.a.webp', 120);
  });
  return words;
}
var list = JSON.parse(read('tools/addons.json')).map(function(m) {
  if (m.gone) return { id: m.id, gone: 1 };
  var dir = 'addons/' + m.id + '/' + m.version + '/', say = m.say || {}, no = function(why) { bad.push(m.id + ' ' + m.version + ': ' + why); };
  if (!/^[a-z][a-z0-9-]{1,31}$/.test(m.id) || !/^\d+\.\d+\.\d+$/.test(m.version)) no('its name or version is not written right');
  m.integrityHash = {}; m.bytes = 0;
  fs.readdirSync(path.join(ROOT, dir)).sort().forEach(function(f) {
    m.integrityHash[f] = 'sha384-' + crypto.createHash('sha384').update(read(dir + f)).digest('base64'); m.bytes += gz(dir + f);
  });
  if (!m.integrityHash[m.entry]) no('there is no ' + m.entry);
  if (!m.license || !m.license.type || !m.license.holder) no('its owner is not written down');
  if (m.bytes > 40 * KB) no(Math.round(m.bytes / KB) + ' KB, and the most is 40');
  if (/indexedDB/.test(read(dir + m.entry)) && read(dir + m.entry).indexOf("'ourchat_ax_" + m.id + "'") < 0) no('it keeps things on the phone in a store that nobody empties. Its name has to be ourchat_ax_' + m.id);
  var tabs = [].concat.apply([], Object.keys(m.ui || {}).map(function(k) { return m.ui[k].map(function(x) { return x.label; }); }));
  [m.name, m.about].concat(tabs, Object.keys(say).map(function(k) { return say[k]; }), m.integrityHash['pack.json'] ? pack(dir + 'pack.json', no) : []).forEach(function(t) {
    if (!t) no('some of its words are missing'); else if (en.indexOf(t) < 0 || am.indexOf(t) < 0) no('not translated: ' + t);
  });
  before.forEach(function(b) {
    if (b.id === m.id && b.version === m.version && JSON.stringify(b.integrityHash) !== JSON.stringify(m.integrityHash)) no('changed after it was published. Give it a new version');
  });
  return m;
});
before.forEach(function(b) {
  if (list.some(function(m) { return m.id === b.id; })) return;
  bad.push(b.id + (b.gone ? ': the line that says it was taken away has to stay, for phones that were not opened since' : ' is on phones, and it is missing here. To take it away: node tools/remove-addon.js ' + b.id));
});
// The packs whose pictures were taken away. The two lists are the same (tools/remove-addon.js), and nothing of these packs is left
var gone = ['sw.js', 'js/addons.js'].map(function(f) { return (/^ *var GONE ?= ?(\[.*?\]);/m.exec(read(f)) || [])[1]; });
if (!gone[0] || gone[0] !== gone[1]) bad.push('GONE in sw.js and in js/addons.js are not the same');
gone = JSON.parse(String(gone[0] || '[]').replace(/'/g, '"'));
gone.forEach(function(p) { if (fs.existsSync(path.join(ROOT, 'addons/packs', p))) bad.push('the pictures of ' + p + ' are still here, and GONE says that they went'); });
git('diff --name-only --no-renames --diff-filter=MD origin/main -- addons/packs').split('\n').filter(Boolean).forEach(function(f) {
  if (gone.indexOf(f.split('/')[2]) < 0) bad.push(f + ' was published. It cannot change or go: old messages show it. Give the new one another name');
});
if (gz('js/addons.js') > 5 * KB) bad.push('js/addons.js is over 5 KB. Every phone gets it, so what only some need belongs in an add-on');
if (bad.length) { console.error('addons.js:\n  ' + bad.join('\n  ')); process.exit(1); }
fs.writeFileSync(path.join(ROOT, 'addons/catalog.json'), JSON.stringify(list));
console.log(list.map(function(m) { return 'add-on ' + m.id + (m.gone ? ' was taken away' : ' ' + m.version + ', ' + m.bytes + ' bytes'); }).join('\n'));
