/* Git asks this file how to put together a file that two branches changed. tools/ready.sh sets it up, there is no need to run it by hand.
   Every update writes the same lines of index.html, js/core.js and sw.js: the version, its time, the ?v= marks and the lists made from them.
   So two changes that have nothing to do with each other always met there. Here those lines are made the same in all the copies, and what is
   left to differ is code that somebody wrote. If both branches changed the same code, it stays a conflict, and somebody has to look at it.
   Files that a tool makes whole (the translations, the list of add-ons) keep the copy of this branch.
   tools/ready.sh writes all of these again right after. */
var fs = require('fs'), cp = require('child_process');
var was = process.argv[2], mine = process.argv[3], main = process.argv[4], name = process.argv[5];
if (/^(js\/i18n-[a-z]+\.js|addons\/catalog\.json)$/.test(name)) process.exit(0);

var LINES = [/^var APP_BUILD_VER='[^']*';/m, /^var APP_BUILD_AT='[^']*';/m, /ourchat-shell-[\d-]+-v\d+/, /^var APP_VER = '[^']*';/m,
  /^var FILES = \[[^\]]*\]/m, /^var LANG_FILES = \[[^\]]*\]/m];
var LATER = /^var APP_FILES=\{([^}]*)\};/m;
var text = [was, mine, main].map(function(f) { return fs.readFileSync(f, 'utf8'); }), site = text[2];

/* The files that the app asks for later are one long line. One that either branch added is in, one that either took away is out */
var list = text.map(function(s) { return (((LATER.exec(s) || [])[1] || '').match(/'[^']+'(?=:)/g) || []); });
var later = list[2].filter(function(f) { return list[1].indexOf(f) >= 0 || list[0].indexOf(f) < 0; })
  .concat(list[1].filter(function(f) { return list[2].indexOf(f) < 0 && list[0].indexOf(f) < 0; }));

[was, mine, main].forEach(function(f, i) {
  var s = text[i];
  LINES.forEach(function(re) { var m = re.exec(site); if (m) s = s.replace(re, function() { return m[0]; }); });
  s = s.replace(/\?v=[\w.-]+/g, '?v=0').replace(LATER, function() { return 'var APP_FILES={' + later.map(function(k) { return k + ":'0'"; }).join(',') + '};'; });
  fs.writeFileSync(f, s);
});
var end = cp.spawnSync('git', ['merge-file', '-L', 'this branch', '-L', 'before', '-L', 'main', mine, was, main], { stdio: 'inherit' });
process.exit(end.status === 0 ? 0 : 1);
