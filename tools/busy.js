/* Who is changing what right now: the open pull requests, and the files that each one changes. Run it before you start, so that two do not
   write in the same file at the same time.
     node tools/busy.js             all of them
     node tools/busy.js <number>    what this pull request shares with the others (.github/workflows/check.yml shows it on the pull request)
   The lines that the tools write do not count, and neither do the lists of translations: tools/ready.sh puts those together by itself.
   A pull request that nobody touched for three days holds nothing. */
var cp = require('child_process'), only = +process.argv[2] || 0;
var ALONE = /^(sw\.js|js\/i18n-[a-z]+\.js|addons\/catalog\.json|tools\/i18n\/[\w-]+\.tsv)$/, MADE = /\?v=[\w.-]+|^.var APP_(BUILD_VER|BUILD_AT|FILES)=/;
function run(cmd, args) { var r = cp.spawnSync(cmd, args, { maxBuffer: 1 << 28 }); return r.status === 0 ? String(r.stdout) : null; }
var repo = process.env.GITHUB_REPOSITORY || (/github\.com[:\/]([^\/]+\/[^\/]+?)(\.git)?\s*$/.exec(run('git', ['remote', 'get-url', 'origin'])) || [])[1];
function api(what) {
  var s = run('gh', ['api', 'repos/' + repo + '/' + what]) || run('curl', ['-sfL', 'https://api.github.com/repos/' + repo + '/' + what]);
  if (!s) { console.log('busy.js: GitHub did not answer. Look at https://github.com/' + repo + '/pulls'); process.exit(only ? 0 : 1); }
  return JSON.parse(s);
}
/* index.html and js/core.js are changed by every update. They count when something else than the marks and the version changed in them */
function written(f) {
  if (ALONE.test(f.filename)) return false;
  if (!/^(index\.html|js\/core\.js)$/.test(f.filename) || !f.patch) return true;
  return f.patch.split('\n').some(function(l) { return /^[+-]/.test(l) && !MADE.test(l); });
}
var open = api('pulls?state=open&per_page=100').map(function(p) {
  return { no: p.number, branch: p.head.ref, draft: p.draft, old: Date.now() - Date.parse(p.updated_at) > 3 * 864e5, files: api('pulls/' + p.number + '/files?per_page=100').filter(written).map(function(f) { return f.filename; }) };
});
var busy = open.filter(function(p) { return !p.old; }), old = open.filter(function(p) { return p.old; });
if (!only) {
  console.log(busy.length ? 'Being changed now:' : 'Nobody is changing anything now. All the files are free');
  busy.forEach(function(p) { console.log('#' + p.no + ' ' + p.branch + (p.draft ? ' (draft)' : '') + '\n  ' + p.files.join('\n  ')); });
  if (old.length) console.log('Open, but not touched for three days: ' + old.map(function(p) { return '#' + p.no + ' ' + p.branch; }).join(', '));
} else {
  var mine = open.filter(function(p) { return p.no === only; })[0], n = 0;
  if (mine) busy.forEach(function(p) {
    var both = p === mine ? [] : p.files.filter(function(f) { return mine.files.indexOf(f) >= 0; });
    if (both.length) { n++; console.log('::warning title=Two are changing the same files::#' + p.no + ' (' + p.branch + ') changes them too: ' + both.join(', ')); }
  });
  if (!n) console.log('Nobody else is changing these files');
}
