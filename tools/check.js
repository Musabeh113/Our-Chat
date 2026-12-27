/* What has to be true before anything goes into main. GitHub runs it on every pull request, on what main would be after the merge
   (.github/workflows/check.yml), and tools/ready.sh runs it on the branch. It changes nothing:
     - nothing is left of a conflict, every script can be read, and no name is given to two functions of one file
     - what the tools write was written after the last change: the translations, the list of add-ons, the marks of the files
     - a change to the app has a version of its own, newer than the one on the site
     - a branch of Antigravity (ag/...) keeps out of the files in NOT_FOR_AG. AGENTS.md says who does what
   While a pull request is a draft, the version and what the tools write are not looked at: they come at the end.
   Usage: node tools/check.js          (BASE, BRANCH and DRAFT come from GitHub: what to compare with, the name of the branch, is it a draft)
          node tools/check.js --app    (only prints the changed files that are part of the app) */
var fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm'), cp = require('child_process');
var ROOT = path.join(__dirname, '..'), bad = [];
var NOT_FOR_AG = /^(supabase\/|\.github\/|js\/vendor\/|js\/(e2e|security)\.js$|tools\/[\w-]+\.(js|sh)$|AGENTS\.md$)/;
var NOT_THE_APP = /^(tools|supabase|tests)\/|^\.|\.md$/;
var MADE = ['js/i18n-en.js', 'js/i18n-am.js', 'addons/catalog.json', 'js/core.js', 'index.html', 'sw.js'];
function git() { return cp.execFileSync('git', [].slice.call(arguments), { cwd: ROOT, maxBuffer: 1 << 28 }).toString(); }
function read(f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }
function names(s) { return s.split('\0').filter(Boolean); }

var base = process.env.BASE || git('merge-base', 'origin/main', 'HEAD').trim();
var branch = process.env.BRANCH || git('branch', '--show-current').trim(), draft = process.env.DRAFT === 'true';
var changed = names(git('diff', '--name-only', '--no-renames', '-z', base));
var app = changed.filter(function(f) { return !NOT_THE_APP.test(f); });
if (process.argv[2] === '--app') { console.log(app.join('\n')); process.exit(0); }

/* Nothing left of a conflict */
changed.filter(function(f) { return /\.(js|mjs|ts|css|html|json|sql|tsv|md|sh|yml|toml)$/.test(f) && fs.existsSync(path.join(ROOT, f)); }).forEach(function(f) {
  if (/^(<{7}|>{7}) /m.test(read(f))) bad.push(f + ': a conflict was left inside');
});

/* Every script can be read. An add-on is a module, and node only reads those from a file named .mjs */
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'check-'));
function script(code, f) {
  try { new vm.Script(code, { filename: f }); } catch (e) { bad.push(f + ': ' + e.message + ' (' + String(e.stack).split('\n')[0].split(':').pop() + ')'); }
  /* The second of two functions with one name takes the place of the first, and nobody says so. In v143 this kept sw.js from being
     installed in any browser that was new to the app: no alerts there, and no opening without internet */
  var all = (code.match(/^(async )?function\*? *[\w$]+/gm) || []).map(function(l) { return /[\w$]+$/.exec(l)[0]; });
  all.forEach(function(n, i) { if (all.indexOf(n) < i) bad.push(f + ': two functions are named ' + n); });
}
names(git('ls-files', '-z')).filter(function(f) { return /\.js$/.test(f) && !/^(js\/vendor|tests)\//.test(f) && fs.existsSync(path.join(ROOT, f)); }).forEach(function(f) {
  if (!/^addons\//.test(f)) return script(read(f).replace(/^#!.*/, ''), f);
  var copy = path.join(tmp, 'a.mjs'); fs.writeFileSync(copy, read(f));
  var r = cp.spawnSync(process.execPath, ['--check', copy]);
  if (r.status) bad.push(f + ': ' + (/^\w*Error: .*/m.exec(String(r.stderr)) || ['cannot be read'])[0]);
});
read('index.html').replace(/<script>([\s\S]*?)<\/script>/g, function(all, code) { script(code, 'index.html'); });
fs.rmSync(tmp, { recursive: true });

/* What the tools write. They run again here, and nothing should come out different */
var had = MADE.map(read), stop = draft;
['tools/i18n/build.js', 'tools/addons.js', 'tools/marks.js'].forEach(function(t) {
  if (stop) return;
  var r = cp.spawnSync(process.execPath, [t], { cwd: ROOT });
  if (r.status) { stop = true; bad.push(String(r.stderr).trim().split('\n').slice(0, 12).join('\n    ')); }
});
var old = MADE.filter(function(f, i) { return read(f) !== had[i]; });
MADE.forEach(function(f, i) { fs.writeFileSync(path.join(ROOT, f), had[i]); });
if (old.length) bad.push('not written again after the last change: ' + old.join(', ') + '. The change would not reach the phones. Run tools/ready.sh');

/* A version of its own */
function ver(s) { return +(/^var APP_BUILD_VER='.*-v(\d+)';/m.exec(s) || [])[1]; }
function shell(s) { return +(/ourchat-shell-[\d-]+-v(\d+)/.exec(s) || [])[1]; }
if (app.length && !draft) {
  var now = ver(read('js/core.js')), site = ver(git('show', base + ':js/core.js'));
  if (!(now > site)) bad.push('the app changed (' + app.slice(0, 3).join(', ') + (app.length > 3 ? '...' : '') + '), and its version is still v' + now + ', like the one on the site. Run tools/ready.sh');
  else if (!(shell(read('sw.js')) > shell(git('show', base + ':sw.js')))) bad.push('sw.js: the name of the cache did not change. Run tools/ready.sh');
}

/* Who does what */
if (/^ag\//.test(branch)) changed.filter(function(f) { return NOT_FOR_AG.test(f); }).forEach(function(f) { bad.push(f + ': not for a branch of Antigravity. See "Who does what" in AGENTS.md'); });

if (bad.length) { console.error('check.js:\n  ' + bad.join('\n  ')); process.exit(1); }
console.log('check.js: all good. ' + changed.length + ' files changed, ' + app.length + ' of them in the app');
