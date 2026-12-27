// The Lamplighter's Round v1.0.0 — headless render check:
// enamel-sign menu, round play, named denial, solver-line win,
// pause, settings, deep links, size sweep screenshots.
import { launchGame, makeChecker } from './browser-harness.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUNDS, solve } from '../physics.js';

const SHOTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/screenshots');
const { check, summary } = makeChecker('render-check');
const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const state = () => page.evaluate(() => window.__lamplighter.state());
async function shot(name) {
  const ok = await game.shot(path.join(SHOTS, name));
  check(`screenshot ${name} captured`, ok);
}
const keyFor = (a) => a.type === 'trim' ? 't'
  : a.type === 'wait' ? '.'
  : a.dx === 1 ? 'd' : a.dx === -1 ? 'a' : a.dy === 1 ? 's' : 'w';

try {
  await game.goto();
  let s = await state();
  check('hook reports version 1.0.0',
    await page.evaluate(() => window.__lamplighter.version) === '1.0.0');
  check('menu first', s.screen === 'menu', s.screen);
  check('menu title visible', await page.locator('#menu-board h1').isVisible());
  check('twelve street signs', await page.locator('#menu-cards .sign-card').count() === 12);
  check('round I open, rest dark until walked',
    await page.locator('#menu-cards .sign-card:disabled').count() === 11);
  check('live rule chips on menu',
    await page.locator('#menu-chips .chip.live').count() === 3);
  await shot('menu-1280x720.png');

  await page.click('#btn-start');
  await page.waitForTimeout(400);
  s = await state();
  check('round I starts in play', s.screen === 'play' && s.level === 1, JSON.stringify(s));
  check('plain-round chips in HUD (none live)',
    await page.locator('#hud-chips .chip').count() === 3 &&
    await page.locator('#hud-chips .chip.live').count() === 0);
  check('hint teaches the round', await page.locator('#hint').isVisible());
  await shot('round1-1280x720.png');

  // named denial is free: house wall above the oil store
  await page.keyboard.press('w');
  await page.waitForTimeout(200);
  s = await state();
  check('house wall denied, no turn spent', s.turns === 0, s.turns);
  check('denial toast named',
    /House wall/.test(await page.locator('#toast').textContent()));

  // walk the solver line with real keys
  const { path: line } = solve(ROUNDS[0]);
  for (const a of line.slice(0, 8)) {
    await page.keyboard.press(keyFor(a));
    await page.waitForTimeout(90);
  }
  s = await state();
  check('mid-round: a lamp lit, oil spent', s.lit >= 1 && s.oil < 3, JSON.stringify(s));
  await shot('round1-mid-1280x720.png');
  for (const a of line.slice(8)) {
    await page.keyboard.press(keyFor(a));
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(1000);
  s = await state();
  check('round I home at par 18, rank S',
    s.status === 'won' && s.turns === 18 && s.rank === 'S', JSON.stringify(s));
  check('settled overlay visible', await page.locator('#settled').isVisible());
  await shot('win-1280x720.png');

  // next round, pause/resume, restart, menu
  await page.click('#btn-next');
  await page.waitForTimeout(400);
  s = await state();
  check('round II starts', s.screen === 'play' && s.level === 2 && s.total === 4,
    JSON.stringify(s));
  await shot('round2-1280x720.png');
  await page.keyboard.press('p');
  await page.waitForTimeout(200);
  check('pause overlay shows', await page.locator('#paused').isVisible());
  await page.click('#btn-resume');
  await page.waitForTimeout(200);
  check('resume hides pause', !(await page.locator('#paused').isVisible()));
  await page.keyboard.press('d');
  await page.keyboard.press('r');
  await page.waitForTimeout(200);
  s = await state();
  check('R walks anew free', s.turns === 0 && s.level === 2);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  s = await state();
  check('Escape returns to street signs', s.screen === 'menu');
  check('round I seal on its sign',
    await page.locator('#menu-cards .card-seal').count() === 1);

  // settings persist
  await page.check('#set-shake');
  await page.waitForTimeout(150);
  check('reduce-shake persists',
    await page.evaluate(() => JSON.parse(localStorage.getItem('lamplighter-shake'))) === true);
  await page.uncheck('#set-shake');

  // deep link to round III, walk it at par
  await game.goto('?level=3');
  await page.waitForTimeout(400);
  s = await state();
  check('deep link starts round III',
    s.screen === 'play' && s.level === 3 && s.total === 5, JSON.stringify(s));
  await shot('round3-1280x720.png');
  const line3 = solve(ROUNDS[2]).path;
  for (const a of line3.slice(0, 20)) {
    await page.keyboard.press(keyFor(a));
    await page.waitForTimeout(70);
  }
  await shot('round3-mid-1280x720.png');
  for (const a of line3.slice(20)) {
    await page.keyboard.press(keyFor(a));
    await page.waitForTimeout(70);
  }
  await page.waitForTimeout(1000);
  s = await state();
  check('round III home at par 46, rank S',
    s.status === 'won' && s.turns === 46 && s.rank === 'S', JSON.stringify(s));
  await shot('round3-win-1280x720.png');

  // deep links to the M2 rounds: IV rest and VI climax
  await game.goto('?level=4');
  await page.waitForTimeout(400);
  s = await state();
  check('deep link starts round IV', s.screen === 'play' && s.level === 4 && s.total === 5,
    JSON.stringify(s));
  await shot('round4-1280x720.png');
  await game.goto('?level=6');
  await page.waitForTimeout(400);
  s = await state();
  check('deep link starts round VI', s.screen === 'play' && s.level === 6 && s.total === 7,
    JSON.stringify(s));
  const line6 = solve(ROUNDS[5]).path;
  for (const a of line6.slice(0, 30)) {
    await page.keyboard.press(keyFor(a));
    await page.waitForTimeout(60);
  }
  s = await state();
  check('round VI mid-walk: lamps catching', s.lit >= 2, JSON.stringify(s));
  await shot('round6-mid-1280x720.png');

  // deep links to the M4 rounds: VII wind, VIII soot, IX short
  // can, XII climax with all three systems live
  await game.goto('?level=7');
  await page.waitForTimeout(400);
  s = await state();
  check('deep link starts round VII, wind live, gust counted down',
    s.screen === 'play' && s.level === 7 && s.total === 7 &&
    s.rules.wind && !s.rules.soot && s.gustIn === 14,
    JSON.stringify(s));
  check('VII HUD shows gust countdown + live wind chip',
    /gust in 14/.test(await page.locator('#hud-turns').textContent()) &&
    await page.locator('#hud-chips .chip.live').count() === 1);
  await shot('round7-1280x720.png');
  await game.goto('?level=8');
  await page.waitForTimeout(400);
  s = await state();
  check('round VIII soot live', s.level === 8 && s.rules.soot && !s.rules.wind,
    JSON.stringify(s));
  await shot('round8-1280x720.png');
  await game.goto('?level=9');
  await page.waitForTimeout(400);
  s = await state();
  check('round IX short can: oil starts at 2',
    s.level === 9 && s.rules.shortCan && s.oil === 2, JSON.stringify(s));
  check('IX HUD oil pips show the crossed measure',
    (await page.locator('#hud-oil').textContent()).includes('⊘'));
  await shot('round9-1280x720.png');
  await game.goto('?level=12');
  await page.waitForTimeout(400);
  s = await state();
  check('deep link starts round XII, all systems live',
    s.screen === 'play' && s.level === 12 && s.total === 8 &&
    s.rules.wind && s.rules.soot && s.rules.shortCan,
    JSON.stringify(s));
  const line12 = solve(ROUNDS[11]).path;
  for (const a of line12.slice(0, 34)) {
    await page.keyboard.press(keyFor(a));
    await page.waitForTimeout(60);
  }
  s = await state();
  check('round XII mid-walk: lamps catching', s.lit >= 3, JSON.stringify(s));
  await shot('round12-mid-1280x720.png');

  // dawn failure state: wait the round away on round I
  await game.goto('?level=1');
  await page.waitForTimeout(300);
  for (let i = 0; i < 24; i++) {
    await page.keyboard.press('.');
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(800);
  s = await state();
  check('waiting out the night dawns the round', s.status === 'dawned', JSON.stringify(s));
  check('dawn overlay names the failure',
    /Dawn beats you/.test(await page.locator('#settled-title').textContent()));
  await shot('dawn-1280x720.png');

  // sign regressions: lamp counts include ribboned/sooty lamps,
  // and a sealed round is open even if the round before is dark
  await game.goto('?unlock=1');
  await page.waitForTimeout(400);
  const cardsText = await page.locator('#menu-cards').textContent();
  check('signs count every lamp (IV 5, VI 7, XII 8)',
    /5 lamps/.test(cardsText) && /7 lamps/.test(cardsText) &&
    /8 lamps/.test(cardsText), cardsText);
  await page.evaluate(() =>
    localStorage.setItem('lamplighter-ranks', JSON.stringify({ 6: 'S' })));
  await game.goto();
  await page.waitForTimeout(400);
  check('sealed round VI sign is open',
    !(await page.locator('#menu-cards .sign-card').nth(5).isDisabled()));
  await page.evaluate(() => localStorage.removeItem('lamplighter-ranks'));

  // size sweep
  await page.setViewportSize({ width: 2560, height: 1080 });
  await game.goto();
  await page.waitForTimeout(500);
  await shot('menu-2560x1080.png');
  await page.click('#btn-start');
  await page.waitForTimeout(500);
  await shot('round1-2560x1080.png');
  await page.setViewportSize({ width: 1080, height: 2340 });
  await game.goto('?level=1');
  await page.waitForTimeout(500);
  s = await state();
  check('portrait round I in play', s.screen === 'play' && s.level === 1);
  await shot('round1-1080x2340.png');
  await game.goto();
  await page.waitForTimeout(500);
  check('portrait menu shows twelve signs',
    await page.locator('#menu-cards .sign-card').count() === 12);
  await shot('menu-1080x2340.png');

  check('no console errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}
summary();
