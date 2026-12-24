/* Writes addons/catalog.json, the list of add-ons the app reads, from tools/addons.json. It adds to each one the size of its files, and what
   each file must be: a phone refuses a file that is anything else (js/addons.js).
   It stops the update when something is wrong with an add-on:
     - a file changed after it was published. Phones that have it would never get the change: a change needs a new version, in a new folder
     - nobody is written down as its owner, or it is too big, or its words have no English or Amharic
   tools/bump.sh runs this, there is no need to run it by hand. */
var fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
var ROOT = path.join(__dirname, '..'), KB = 1024, bad = [];
function read(f) { return fs.readFileSync(path.join(ROOT, f)); }
function gz(f) { return zlib.gzipSync(read(f), { level: 9 }).length; }
function lines(f) { return read('tools/i18n/' + f).toString().split('\n').map(function(l) { return l.split('\t')[0].trim(); }); }
/* The list as it is on the site now */
function published() {
  try { return JSON.parse(require('child_process').execSync('git show origin/main:addons/catalog.json', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] })); } catch (e) { return []; }
}

var before = published(), en = lines('en.tsv'), am = lines('am.tsv');
var list = JSON.parse(read('tools/addons.json')).map(function(m) {
  var dir = 'addons/' + m.id + '/' + m.version + '/', say = m.say || {}, no = function(why) { bad.push(m.id + ' ' + m.version + ': ' + why); };
  if (!/^[a-z][a-z0-9-]{1,31}$/.test(m.id) || !/^\d+\.\d+\.\d+$/.test(m.version)) no('its name or version is not written right');
  m.integrityHash = {}; m.bytes = 0;
  fs.readdirSync(path.join(ROOT, dir)).sort().forEach(function(f) {
    m.integrityHash[f] = 'sha384-' + crypto.createHash('sha384').update(read(dir + f)).digest('base64'); m.bytes += gz(dir + f);
  });
  if (!m.integrityHash[m.entry]) no('there is no ' + m.entry);
  if (!m.license || !m.license.type || !m.license.holder) no('its owner is not written down');
  if (m.bytes > 40 * KB) no(Math.round(m.bytes / KB) + ' KB, and the most is 40');
  [m.name, m.about].concat(Object.keys(say).map(function(k) { return say[k]; })).forEach(function(t) {
    if (!t) no('some of its words are missing'); else if (en.indexOf(t) < 0 || am.indexOf(t) < 0) no('not translated: ' + t);
  });
  before.forEach(function(b) {
    if (b.id === m.id && b.version === m.version && JSON.stringify(b.integrityHash) !== JSON.stringify(m.integrityHash)) no('changed after it was published. Give it a new version');
  });
  return m;
});
if (gz('js/addons.js') > 5 * KB) bad.push('js/addons.js is over 5 KB. Every phone gets it, so what only some need belongs in an add-on');
if (bad.length) { console.error('addons.js:\n  ' + bad.join('\n  ')); process.exit(1); }
fs.writeFileSync(path.join(ROOT, 'addons/catalog.json'), JSON.stringify(list));
console.log(list.map(function(m) { return 'add-on ' + m.id + ' ' + m.version + ', ' + m.bytes + ' bytes'; }).join('\n'));
