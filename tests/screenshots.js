// The Lamplighter's Round v0.4.0 — capture the README/doc
// screenshots (menu, rounds mid-walk, win, dawn, size sweep).
// The render check captures the same set; this is the
// standalone refresh.
import { launchGame } from './browser-harness.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUNDS, solve } from '../physics.js';

const SHOTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/screenshots');
const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const keyFor = (a) => a.type === 'trim' ? 't'
  : a.type === 'wait' ? '.'
  : a.dx === 1 ? 'd' : a.dx === -1 ? 'a' : a.dy === 1 ? 's' : 'w';
async function walk(line, n) {
  for (const a of line.slice(0, n)) {
    await page.keyboard.press(keyFor(a));
    await page.waitForTimeout(80);
  }
}
try {
  await game.goto();
  await game.shot(path.join(SHOTS, 'menu-1280x720.png'));
  await page.click('#btn-start');
  await page.waitForTimeout(400);
  await game.shot(path.join(SHOTS, 'round1-1280x720.png'));
  const line1 = solve(ROUNDS[0]).path;
  await walk(line1, 8);
  await game.shot(path.join(SHOTS, 'round1-mid-1280x720.png'));
  await walk(line1.slice(8), 99);
  await page.waitForTimeout(1000);
  await game.shot(path.join(SHOTS, 'win-1280x720.png'));
  await game.goto('?level=2');
  await page.waitForTimeout(400);
  await game.shot(path.join(SHOTS, 'round2-1280x720.png'));
  await game.goto('?level=3');
  await page.waitForTimeout(400);
  await game.shot(path.join(SHOTS, 'round3-1280x720.png'));
  const line3 = solve(ROUNDS[2]).path;
  await walk(line3, 20);
  await game.shot(path.join(SHOTS, 'round3-mid-1280x720.png'));
  await walk(line3.slice(20), 99);
  await page.waitForTimeout(1000);
  await game.shot(path.join(SHOTS, 'round3-win-1280x720.png'));
  await game.goto('?level=4');
  await page.waitForTimeout(400);
  await game.shot(path.join(SHOTS, 'round4-1280x720.png'));
  await game.goto('?level=6');
  await page.waitForTimeout(400);
  const line6 = solve(ROUNDS[5]).path;
  await walk(line6, 30);
  await game.shot(path.join(SHOTS, 'round6-mid-1280x720.png'));
  await game.goto('?level=7');
  await page.waitForTimeout(400);
  await game.shot(path.join(SHOTS, 'round7-1280x720.png'));
  await game.goto('?level=8');
  await page.waitForTimeout(400);
  await game.shot(path.join(SHOTS, 'round8-1280x720.png'));
  await game.goto('?level=9');
  await page.waitForTimeout(400);
  await game.shot(path.join(SHOTS, 'round9-1280x720.png'));
  await game.goto('?level=12');
  await page.waitForTimeout(400);
  const line12 = solve(ROUNDS[11]).path;
  await walk(line12, 34);
  await game.shot(path.join(SHOTS, 'round12-mid-1280x720.png'));
  await page.setViewportSize({ width: 2560, height: 1080 });
  await game.goto();
  await page.waitForTimeout(500);
  await game.shot(path.join(SHOTS, 'menu-2560x1080.png'));
  await page.click('#btn-start');
  await page.waitForTimeout(500);
  await game.shot(path.join(SHOTS, 'round1-2560x1080.png'));
  await page.setViewportSize({ width: 1080, height: 2340 });
  await game.goto('?level=1');
  await page.waitForTimeout(500);
  await game.shot(path.join(SHOTS, 'round1-1080x2340.png'));
  await game.goto();
  await page.waitForTimeout(500);
  await game.shot(path.join(SHOTS, 'menu-1080x2340.png'));
  console.log('screenshots captured to docs/screenshots/');
} finally {
  await game.close();
}
