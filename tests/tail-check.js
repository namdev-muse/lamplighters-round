// The Lamplighter's Round v0.5.0 — tail check: shipped files,
// version strings, identity hygiene.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

for (const f of ['index.html', 'style.css', 'game.js', 'physics.js', 'README.md',
  'docs/DEVLOG.md', 'favicon.svg', 'LICENSE', 'package.json']) {
  check(`ships ${f}`, fs.existsSync(path.join(ROOT, f)));
}
const pkg = JSON.parse(read('package.json'));
check('package version 0.5.0', pkg.version === '0.5.0', pkg.version);
check('package name lamplighters-round', pkg.name === 'lamplighters-round');
const index = read('index.html');
check('style cache-bust 0.5.0', index.includes('style.css?v=0.5.0'));
check('game cache-bust 0.5.0', index.includes('game.js?v=0.5.0'));
check('title present', index.includes("The Lamplighter's Round"));
check('settings wired in markup',
  index.includes('set-shake') && index.includes('set-flash') &&
  index.includes('set-volume'));
check('HUD oil + dawn shipped',
  index.includes('hud-oil') && index.includes('hud-dawnbar'));
const game = read('game.js');
check('game.js header version 0.5.0', game.includes("Lamplighter's Round v0.5.0"));
check('physics import cache-bust 0.5.0', game.includes('physics.js?v=0.5.0'));
check('test hook window.__lamplighter', game.includes('window.__lamplighter'));
check('DPR capped at 1.75', game.includes('Math.min(window.devicePixelRatio || 1, 1.75)'));
check('deep links supported', game.includes("params.get('level')") &&
  game.includes("params.get('unlock')"));
const physics = read('physics.js');
check('physics header version 0.5.0', physics.includes("Lamplighter's Round v0.5.0"));
check('physics VERSION 0.5.0', physics.includes("VERSION = '0.5.0'"));
check('sim has no DOM', !physics.includes('document.') && !physics.includes('window.'));
check('sim has no Math.random', !physics.includes('Math.random'));
check('depth systems bound in sim',
  physics.includes('rules.wind') && physics.includes('rules.soot') &&
  physics.includes('rules.shortCan'));
check('systems live VII-XII, plain I-VI',
  (physics.match(/wind: true/g) || []).length === 3 &&
  (physics.match(/soot: true/g) || []).length === 4 &&
  (physics.match(/shortCan: true/g) || []).length === 3);
const readme = read('README.md');
check('README play link',
  readme.includes('https://namdev-muse.github.io/lamplighters-round/'));
check('README lists rounds',
  /Marrow Lane/.test(readme) && /Tannery Rows/.test(readme) &&
  /Chapel Green/.test(readme) && /Millpond Walk/.test(readme) &&
  /Ropewalk Rows/.test(readme) && /Cuthbert/.test(readme) && /Gale Green/.test(readme) &&
  /Chimney Court/.test(readme) && /Measure Lane/.test(readme) &&
  /Swithun/.test(readme) && /Soot Lane/.test(readme) &&
  /Crown/.test(readme));
check('README names the depth rules',
  /wind/i.test(readme) && /soot/i.test(readme) && /oil/i.test(readme));
check('DEVLOG has v0.5.0 entry', read('docs/DEVLOG.md').includes('v0.5.0'));
check('DEVLOG keeps v0.3.0 entry', read('docs/DEVLOG.md').includes('v0.3.0'));
check('DEVLOG keeps v0.2.0 entry', read('docs/DEVLOG.md').includes('v0.2.0'));
check('DEVLOG keeps v0.1.0 entry', read('docs/DEVLOG.md').includes('v0.1.0'));
check('LICENSE is MIT', read('LICENSE').includes('MIT License'));
check('favicon is an SVG lamp', read('favicon.svg').includes('<svg'));

const banned = 'ne' + 'on';
for (const f of ['index.html', 'style.css', 'game.js', 'physics.js', 'README.md', 'docs/DEVLOG.md']) {
  check(`no banned glow-word in ${f}`, !read(f).toLowerCase().includes(banned));
  check(`no placeholder text in ${f}`, !/lorem|TODO|FIXME|placeholder/i.test(read(f)));
}

console.log(`tail-check: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
