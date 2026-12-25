/* Takes an add-on away, for when people do not want it: with the next update it leaves the store, and every phone that has it.
     node tools/remove-addon.js stickers               what was sent with it still shows
     node tools/remove-addon.js stickers --pictures    the pictures of its packs go too. What was sent shows an emoji and words instead
   The second can be done later too. After it: tools/bump.sh, and publish as always. Nothing changes on the server, and the other add-ons
   stay as they are. To bring it back: its entry in tools/addons.json and its folders, from the history of the project, and its packs out of
   GONE in sw.js and js/addons.js. Whoever had it adds it again from the store. */
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
var id = process.argv[2], pictures = process.argv.indexOf('--pictures') > 0, LIST = path.join(ROOT, 'tools/addons.json');
function stop(why) { console.error('remove-addon.js: ' + why); process.exit(1); }
function swap(file, re, by) {
  var f = path.join(ROOT, file), s = fs.readFileSync(f, 'utf8');
  if (!re.test(s)) stop('did not find its place in ' + file);
  fs.writeFileSync(f, s.replace(re, by));
}

var m = JSON.parse(fs.readFileSync(LIST)).find(function(x) { return x.id === id; });
if (!m) stop('there is no add-on with this name in tools/addons.json: ' + id);
if (m.gone && !pictures) stop(id + ' was taken away already, on ' + m.gone);
var dir = path.join(ROOT, 'addons', id), packs = m.packs || [];
if (!m.gone) fs.readdirSync(dir).forEach(function(v) {
  var f = path.join(dir, v, 'pack.json'), p = fs.existsSync(f) && JSON.parse(fs.readFileSync(f)).id;
  if (p && packs.indexOf(p) < 0) packs.push(p);
});
if (pictures && !packs.length) stop(id + ' has no pictures');
if (!m.gone) {
  // Its packs are written down, for whoever takes the pictures away later
  var line = JSON.stringify(Object.assign({ id: id, gone: new Date().toISOString().slice(0, 10) }, packs.length ? { packs: packs } : {}));
  swap('tools/addons.json', new RegExp('^ \\{\\n  "id": "' + id + '",[\\s\\S]*?^ \\}', 'm'), function() { return ' ' + line; });
  fs.rmSync(dir, { recursive: true });
}
if (pictures) {
  var now = JSON.parse(/^var GONE = (\[.*?\]);/m.exec(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'))[1].replace(/'/g, '"'));
  packs.forEach(function(p) { if (now.indexOf(p) < 0) now.push(p); fs.rmSync(path.join(ROOT, 'addons/packs', p), { recursive: true, force: true }); });
  var all = '[' + now.map(function(p) { return "'" + p + "'"; }).join(',') + ']';
  swap('sw.js', /^var GONE = \[.*?\];/m, 'var GONE = ' + all + ';');
  swap('js/addons.js', /^  var GONE=\[.*?\];/m, '  var GONE=' + all + ';');
}
console.log(id + ' is taken away' + (pictures ? ', with the pictures of ' + packs.join(', ') : packs.length ? '. The pictures of ' + packs.join(', ') + ' stay, for what was sent' : '') + '. Now: tools/bump.sh');
