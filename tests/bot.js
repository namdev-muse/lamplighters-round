// The Lamplighter's Round v0.3.0 — solver certification + bot
// gates. Every shipped round is BFS-certified at par; greedy
// nearest-lamp, farthest-first, left-to-right, random-walk and
// no-input bots must fail to beat dawn where the design says so
// (greedy is allowed the teaching round only).
import { ROUNDS, parseRound, newRun, applyAction, solve } from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

// BFS path on the street grid (walls only), for bot steering.
function streetPath(parsed, from, to) {
  const key = (x, y) => x + ',' + y;
  const prev = new Map([[key(from.x, from.y), null]]);
  const q = [from];
  while (q.length) {
    const p = q.shift();
    if (p.x === to.x && p.y === to.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = { x: p.x + dx, y: p.y + dy };
      if (parsed.walls.has(key(n.x, n.y)) || prev.has(key(n.x, n.y))) continue;
      prev.set(key(n.x, n.y), p);
      q.push(n);
    }
  }
  if (!prev.has(key(to.x, to.y))) return null;
  const out = [];
  let cur = to;
  while (cur.x !== from.x || cur.y !== from.y) {
    out.push(cur);
    cur = prev.get(key(cur.x, cur.y));
  }
  return out.reverse();
}

// A strategy bot: repeatedly pick a target lamp by `pick`
// (nearest / farthest / leftmost), refill at the depot when
// dry, go home when all lit. Returns the run.
function strategyBot(round, pick) {
  const run = newRun(round);
  const parsed = run.parsed;
  let guard = 0;
  while (run.status === 'walking' && guard++ < 600) {
    const li = parsed.lamps.findIndex(
      (l) => l.x === run.pos.x && l.y === run.pos.y);
    if (li >= 0 && !run.lit[li] && round.rules.soot &&
        !run.trimmed[li] && run.oil > 0) {
      applyAction(run, { type: 'trim' });
      continue;
    }
    const unlit = parsed.lamps
      .map((l, i) => ({ ...l, i }))
      .filter((l) => !run.lit[l.i]);
    let target;
    if (!unlit.length) target = parsed.start;
    else if (run.oil <= 0) target = parsed.start;
    else {
      const scored = unlit.map((l) => ({
        l, d: (streetPath(parsed, run.pos, l) || []).length,
      }));
      target = pick(scored).l;
    }
    const path = streetPath(parsed, run.pos, target);
    if (!path || !path.length) {
      // standing on target but not done (dry at a lamp): head home
      if (target === parsed.start) break;
      const home = streetPath(parsed, run.pos, parsed.start);
      if (!home || !home.length) break;
      const step = home[0];
      applyAction(run, { type: 'move', dx: step.x - run.pos.x, dy: step.y - run.pos.y });
      continue;
    }
    const step = path[0];
    applyAction(run, { type: 'move', dx: step.x - run.pos.x, dy: step.y - run.pos.y });
  }
  return run;
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function randomBot(round, seed) {
  const run = newRun(round);
  const rnd = seededRandom(seed);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let guard = 0;
  while (run.status === 'walking' && guard++ < 400) {
    const [dx, dy] = dirs[Math.floor(rnd() * 4)];
    applyAction(run, { type: 'move', dx, dy });
  }
  return run;
}

console.log('bot: solver certification');
for (const round of ROUNDS) {
  const s = solve(round);
  check(`round ${round.n} ${round.name} certified par ${round.par} < dawn ${round.dawn}`,
    !!s && s.par === round.par && s.par < round.dawn);
  const slack = round.dawn - round.par;
  console.log(`  round ${round.n}: par ${round.par}, dawn ${round.dawn}, slack ${slack}, lamps ${parseRound(round).lamps.length}, can ${round.oilCap}`);
}

console.log('bot: one-strategy gates');
const picks = {
  'greedy-nearest': (scored) => scored.sort((a, b) => a.d - b.d || a.l.i - b.l.i)[0],
  'farthest-first': (scored) => scored.sort((a, b) => b.d - a.d || a.l.i - b.l.i)[0],
  'left-to-right': (scored) => scored.sort((a, b) => a.l.x - b.l.x || a.l.y - b.l.y)[0],
};
for (const [name, pick] of Object.entries(picks)) {
  ROUNDS.forEach((round, i) => {
    const run = strategyBot(round, pick);
    const won = run.status === 'won';
    console.log(`  ${name} round ${round.n}: ${run.status} at ${run.turns} turns (dawn ${round.dawn})`);
    if (name === 'greedy-nearest' && i === 0) {
      check('greedy may clear the teaching round', true);
    } else if (name === 'greedy-nearest') {
      check(`greedy-nearest fails round ${round.n}`, !won, `${run.status} ${run.turns}`);
    } else if (name === 'farthest-first') {
      check(`farthest-first fails round ${round.n}`, !won, `${run.status} ${run.turns}`);
    } else if (name === 'left-to-right' && i >= 3) {
      check(`left-to-right fails round ${round.n}`, !won, `${run.status} ${run.turns}`);
    }
  });
}

console.log('bot: random + no-input gates');
for (const round of ROUNDS) {
  let wins = 0;
  const trials = 300;
  for (let seed = 1; seed <= trials; seed++) {
    if (randomBot(round, seed * 7919 + round.n).status === 'won') wins++;
  }
  console.log(`  random round ${round.n}: ${wins}/${trials} wins`);
  check(`random walk fails round ${round.n} (>=99%)`, wins / trials <= 0.01,
    `${wins}/${trials}`);
  const idle = newRun(round);
  let guard = 0;
  while (idle.status === 'walking' && guard++ < 200) {
    applyAction(idle, { type: 'wait' });
  }
  check(`no-input fails round ${round.n}`, idle.status === 'dawned');
}

// M3: VII–XII par lines verified under their M4 unsealed rules.
// Dawn is tight for sealed play; M4 extends dawn where unsealing
// lengthens the round. Greedy must dawn under unsealed rules too.
console.log('bot: VII-XII under M4 unsealed rules');
const M4 = [
  { wind: true }, { soot: true }, { shortCan: true },
  { wind: true, soot: true }, { soot: true, shortCan: true },
  { wind: true, soot: true, shortCan: true },
];
const M4_PAR = [55, 59, 72, 62, 87, 76];
const M4_DAWN = [62, 65, 78, 69, 94, 83];
ROUNDS.slice(6).forEach((round, i) => {
  const live = {
    ...round, dawn: M4_DAWN[i],
    rules: { ...round.rules, ...M4[i] },
  };
  const s = solve(live);
  check(`round ${round.n} unsealed par ${M4_PAR[i]} < M4 dawn ${M4_DAWN[i]}`,
    !!s && s.par === M4_PAR[i] && s.par < M4_DAWN[i],
    s && s.par);
  const run = newRun(live);
  for (const a of s.path) applyAction(run, a);
  check(`round ${round.n} unsealed solver line wins at par`,
    run.status === 'won' && run.turns === M4_PAR[i],
    `${run.status} ${run.turns}`);
  const greedy = strategyBot(live, picks['greedy-nearest']);
  console.log(`  greedy unsealed round ${round.n}: ${greedy.status} at ${greedy.turns} turns (M4 dawn ${M4_DAWN[i]})`);
  check(`greedy-nearest fails round ${round.n} unsealed`,
    greedy.status !== 'won');
});

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
