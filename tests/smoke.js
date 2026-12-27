// The Lamplighter's Round v0.4.0 — sim smoke tests: movement,
// lighting, oil, denials, dawn, ranks, unsealed depth systems.
import {
  VERSION, ROUNDS, parseRound, newRun, applyAction, litCount, solve,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}
const mv = (dx, dy) => ({ type: 'move', dx, dy });

check('version 0.4.0', VERSION === '0.4.0', VERSION);
check('twelve rounds shipped', ROUNDS.length === 12);
for (const round of ROUNDS) {
  const p = parseRound(round);
  check(`round ${round.n} has a start`, !!p.start);
  check(`round ${round.n} lamps >= 3`, p.lamps.length >= 3, p.lamps.length);
  check(`round ${round.n} par solved`, round.par > 0 && round.par < round.dawn,
    `par ${round.par} dawn ${round.dawn}`);
  const LIVE = [
    [], [], [], [], [], [],
    ['wind'], ['soot'], ['shortCan'],
    ['wind', 'soot'], ['soot', 'shortCan'],
    ['wind', 'soot', 'shortCan'],
  ][round.n - 1];
  check(`round ${round.n} depth rules live: ${LIVE.join('+') || 'plain'}`,
    ['wind', 'soot', 'shortCan'].every(
      (k) => round.rules[k] === LIVE.includes(k)));
  // solver line wins at par through the real sim
  const run = newRun(round);
  const { path } = solve(round);
  for (const a of path) applyAction(run, a);
  check(`round ${round.n} solver line wins at par rank S`,
    run.status === 'won' && run.turns === round.par && run.rank === 'S',
    `${run.status} ${run.turns} ${run.rank}`);
  check(`round ${round.n} all lamps lit on win`,
    litCount(run) === run.lit.length);
}

// M2: depth seeds visible (exposed + sooty placed, plain rules)
// and sawtooth slack IV rest > V spike, VI climax largest parish
for (const round of ROUNDS.slice(3, 6)) {
  const p = parseRound(round);
  check(`round ${round.n} seeds visible: exposed + sooty placed`,
    p.lamps.some((l) => l.exposed) && p.lamps.some((l) => l.sooty));
}
{
  const slack = ROUNDS.map((r) => r.dawn - r.par);
  check('sawtooth: IV rest slack > V spike slack', slack[3] > slack[4],
    slack.join('/'));
  check('VI climax: seven lamps, largest parish',
    parseRound(ROUNDS[5]).lamps.length === 7 &&
    parseRound(ROUNDS[5]).w === 15);
}

// M4: VII-XII depth seeds match their live systems:
// VII/X/XII carry ribbons, VIII/X/XI/XII sooty glass, XII is the
// eight-lamp climax, XI the long spike.
{
  const seeds = ROUNDS.slice(6).map((r) => {
    const p = parseRound(r);
    return [p.lamps.filter((l) => l.exposed).length,
      p.lamps.filter((l) => l.sooty).length, p.lamps.length];
  });
  check('VII wind seeds: 3 exposed of 7', seeds[0].join() === '3,0,7', seeds[0]);
  check('VIII soot seeds: 3 sooty of 6', seeds[1].join() === '0,3,6', seeds[1]);
  check('IX short-can round: 6 plain lamps', seeds[2].join() === '0,0,6', seeds[2]);
  check('X wind+soot seeds: 3 exposed 2 sooty of 8',
    seeds[3].join() === '3,2,8', seeds[3]);
  check('XI soot+short spike: 3 sooty of 7, par 87',
    seeds[4].join() === '0,3,7' && ROUNDS[10].par === 87, seeds[4]);
  check('XII climax: 2 exposed 2 sooty of 8',
    seeds[5].join() === '2,2,8', seeds[5]);
  check('gust schedules set on wind rounds VII/X/XII',
    ROUNDS[6].gustEvery === 14 && ROUNDS[9].gustEvery === 16 &&
    ROUNDS[11].gustEvery === 16);
}

// movement + named free denial
{
  const run = newRun(ROUNDS[0]);
  const r = applyAction(run, mv(0, -1)); // house wall above depot
  check('wall denial named and free',
    !r.ok && /House wall/.test(r.denial) && run.turns === 0, r.denial);
  const r2 = applyAction(run, mv(1, 0));
  check('step east spends a turn', r2.ok && run.turns === 1 && run.pos.x === 2);
}

// lighting costs oil; dry can leaves lamp dark; refill at depot
{
  const round = { ...ROUNDS[0], oilCap: 1 };
  const run = newRun(round);
  // walk to first lamp (4,1)
  applyAction(run, mv(1, 0)); applyAction(run, mv(1, 0));
  const res = applyAction(run, mv(1, 0));
  check('stepping to a lamp lights it, oil spent',
    run.lit[0] && run.oil === 0 &&
    res.events.some((e) => e.type === 'lit'));
  // second lamp with a dry can
  run.pos = { x: 7, y: 1 };
  const res2 = applyAction(run, mv(1, 0)); // lamp at (8,1)
  check('dry can: lamp stays dark, event named',
    !run.lit[1] && res2.events.some((e) => e.type === 'dry'));
  // home refills
  run.pos = { x: 2, y: 1 };
  const res3 = applyAction(run, mv(-1, 0));
  check('oil store refills the can',
    run.oil === 1 && res3.events.some((e) => e.type === 'refill'));
}

// dawn ends the round; actions after are denied by name
{
  const round = { ...ROUNDS[0], dawn: 3 };
  const run = newRun(round);
  applyAction(run, { type: 'wait' });
  applyAction(run, { type: 'wait' });
  const res = applyAction(run, { type: 'wait' });
  check('dawn ends an unfinished round',
    run.status === 'dawned' && res.events.some((e) => e.type === 'dawned'));
  const after = applyAction(run, mv(1, 0));
  check('post-dawn action denied by name', !after.ok && /round is over/.test(after.denial));
}

// trim denials + sooty system bound in sim (sealed in rounds)
{
  const run = newRun(ROUNDS[0]);
  const r = applyAction(run, { type: 'trim' });
  check('trim with no lamp denied by name', !r.ok && /No lamp here/.test(r.denial));
  const sootyRound = {
    n: 99, name: 'Soot Test', oilCap: 2, dawn: 20, gustEvery: 0,
    rules: { wind: false, soot: true, shortCan: false },
    map: ['#####', '#DSL#', '#####'],
  };
  const srun = newRun(sootyRound);
  const step = applyAction(srun, mv(1, 0)); // onto sooty lamp
  check('sooty lamp will not light untrimmed',
    !srun.lit[0] && step.events.some((e) => e.type === 'sooty'));
  const trim = applyAction(srun, { type: 'trim' });
  check('trim lights the sooty lamp same visit',
    srun.lit[0] && srun.oil === 1 &&
    trim.events.some((e) => e.type === 'trimmed'));
  const again = applyAction(srun, { type: 'trim' });
  check('re-trim denied by name', !again.ok && /already trimmed/.test(again.denial));
}

// wind system bound in sim (sealed in rounds): gust blows out
// exposed lamps only, on schedule
{
  const windy = {
    n: 98, name: 'Wind Test', oilCap: 3, dawn: 30, gustEvery: 4,
    rules: { wind: true, soot: false, shortCan: false },
    map: ['#######', '#D.E.L#', '#######'],
  };
  const run = newRun(windy);
  applyAction(run, mv(1, 0));
  applyAction(run, mv(1, 0)); // light exposed at turn 2
  check('exposed lamp lit before gust', run.lit[0]);
  applyAction(run, mv(1, 0));
  const gust = applyAction(run, mv(1, 0)); // turn 4: light L, gust
  check('gust blows out the exposed lamp, sheltered stays',
    !run.lit[0] && run.lit[1] &&
    gust.events.some((e) => e.type === 'gust'));
  const solved = solve(windy);
  check('wind round still solver-certified', !!solved && solved.par <= windy.dawn,
    solved && solved.par);
}

// rank ladder deterministic
{
  const round = ROUNDS[0];
  const run = newRun(round);
  const { path } = solve(round);
  // waste two waits at the start, then walk the line: still home
  // before dawn, rank below S
  applyAction(run, { type: 'wait' });
  applyAction(run, { type: 'wait' });
  for (const a of path) applyAction(run, a);
  check('two wasted turns: won, rank A or B',
    run.status === 'won' && run.rank !== 'S', `${run.turns} ${run.rank}`);
}

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
