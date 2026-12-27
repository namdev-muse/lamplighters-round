// The Lamplighter's Round v0.2.0 — pure deterministic sim.
// Walk the dusk streets, light every lamp from your oil can,
// and be home at the oil store before dawn. No DOM, no
// randomness: movement, lighting, oil, denials and ranks are
// pure functions of the round definition and the action list.
//
// Depth systems are defined and bound here from M1 but sealed
// in the shipped rounds (rules flags false): wind gusts that
// blow out exposed lamps, sooty wicks that must be trimmed
// before they will light, and a short oil can that forces
// refill trips. They unseal one at a time in later rounds.

export const VERSION = '0.2.0';

// Map legend: # house wall / hedge, . cobbled street,
// D oil store (start, refill, home), L lamp, E exposed lamp
// (wind lane), S sooty lamp (wick wants trimming).
export const ROUNDS = [
  {
    n: 1, name: 'Marrow Lane', oilCap: 3, dawn: 24,
    hint: 'Walk with WASD or arrows — stepping to a lamp lights it from your can. Light all three and be home before dawn.',
    rules: { wind: false, soot: false, shortCan: false },
    gustEvery: 0,
    map: [
      '###########',
      '#D..L...L.#',
      '#.##.##.#.#',
      '#....L....#',
      '###########',
    ],
  },
  {
    n: 2, name: 'The Tannery Rows', oilCap: 3, dawn: 42,
    hint: 'Four lamps, three measures of oil — the can will not stretch. Plan the refill at the oil store into your round.',
    rules: { wind: false, soot: false, shortCan: false },
    gustEvery: 0,
    map: [
      '#############',
      '#D...#...L..#',
      '#.L..#.#.##.#',
      '#....#.#....#',
      '#.##...##.#.#',
      '#..L....L...#',
      '#############',
    ],
  },
  {
    n: 3, name: 'Chapel Green', oilCap: 2, dawn: 49,
    hint: 'Five lamps round the green and a short can. The nearest lamp is not always the next lamp — walk the round, not the itch.',
    rules: { wind: false, soot: false, shortCan: false },
    gustEvery: 0,
    map: [
      '#############',
      '#L....#....L#',
      '#.##..#..##.#',
      '#..#..D..#..#',
      '#.##..#..##.#',
      '#L....#....L#',
      '#.....L.....#',
      '#############',
    ],
  },
  {
    n: 4, name: 'Millpond Walk', oilCap: 3, dawn: 54,
    hint: 'A longer parish and time to breathe — but the can still holds three. Ribbons and sooty glass mark some lamps; the parish swears they will matter before winter.',
    rules: { wind: false, soot: false, shortCan: false },
    gustEvery: 0,
    map: [
      '#############',
      '#D....#....E#',
      '#.##..#..##.#',
      '#..L......S.#',
      '#.##..#..##.#',
      '#L....#....L#',
      '#############',
    ],
  },
  {
    n: 5, name: 'Ropewalk Rows', oilCap: 3, dawn: 52,
    hint: 'Six lamps, three measures, and dawn in no mood to wait. Spend the can where the walk is longest.',
    rules: { wind: false, soot: false, shortCan: false },
    gustEvery: 0,
    map: [
      '#############',
      '#.....#L....#',
      '#.##..#..##.#',
      '#S.........L#',
      '#.##..#..##.#',
      '#D.L..#..L.E#',
      '#############',
    ],
  },
  {
    n: 6, name: "St Cuthbert's Close", oilCap: 3, dawn: 78,
    hint: 'Seven lamps across the whole close. Decide which side of the parish your oil belongs to before you spend a measure of it.',
    rules: { wind: false, soot: false, shortCan: false },
    gustEvery: 0,
    map: [
      '###############',
      '#D.....#.L....#',
      '#.###..#..###.#',
      '#..S.......L..#',
      '#.###..#..###.#',
      '#L.....#...E..#',
      '#..##..#..##..#',
      '#......#.L...L#',
      '###############',
    ],
  },
];


export function parseRound(round) {
  const walls = new Set();
  const lamps = [];
  let start = null;
  round.map.forEach((row, y) => {
    [...row].forEach((c, x) => {
      if (c === '#') walls.add(x + ',' + y);
      if (c === 'D') start = { x, y };
      if (c === 'L' || c === 'E' || c === 'S') {
        lamps.push({ x, y, exposed: c === 'E', sooty: c === 'S' });
      }
    });
  });
  return {
    w: round.map[0].length, h: round.map.length,
    walls, lamps, start,
  };
}

// The short can (sealed in M1 rounds): the can's measure is
// one less than the round's nominal capacity, so refill trips
// come oftener and route order bites harder.
export function effectiveCap(round) {
  return Math.max(1, round.oilCap - (round.rules.shortCan ? 1 : 0));
}

export function newRun(round) {
  const p = parseRound(round);
  return {
    round, parsed: p,
    pos: { ...p.start },
    lit: p.lamps.map(() => false),
    trimmed: p.lamps.map((l) => !l.sooty),
    oil: effectiveCap(round),
    turns: 0,
    status: 'walking', // walking | won | dawned
    rank: null,
    lastEvent: null,
  };
}

export function litCount(run) { return run.lit.filter(Boolean).length; }

function lampAt(run, x, y) {
  return run.parsed.lamps.findIndex((l) => l.x === x && l.y === y);
}

function finishTurn(run, events) {
  // Wind (sealed in M1 rounds): a gust every gustEvery turns
  // blows out every lit exposed lamp.
  const { round } = run;
  if (round.rules.wind && round.gustEvery > 0 &&
      run.turns > 0 && run.turns % round.gustEvery === 0) {
    let out = 0;
    run.parsed.lamps.forEach((l, i) => {
      if (l.exposed && run.lit[i]) { run.lit[i] = false; out++; }
    });
    if (out) events.push({ type: 'gust', count: out });
  }
  if (litCount(run) === run.lit.length &&
      run.pos.x === run.parsed.start.x &&
      run.pos.y === run.parsed.start.y) {
    run.status = 'won';
    run.rank = rankFor(round, run.turns);
    events.push({ type: 'won', rank: run.rank, turns: run.turns });
  } else if (run.turns >= round.dawn) {
    run.status = 'dawned';
    events.push({ type: 'dawned', lit: litCount(run), total: run.lit.length });
  }
}

// Rank is deterministic on turns against par: S at par,
// A within a quarter of the dawn slack past par, B home at all.
export function rankFor(round, turns) {
  const par = round.par ?? turns;
  if (turns <= par) return 'S';
  if (turns <= par + Math.max(2, Math.round((round.dawn - par) / 2))) return 'A';
  return 'B';
}

// Actions: {type:'move',dx,dy} | {type:'trim'} | {type:'wait'}.
// Returns {ok, events, denial?}. Denials are named and free:
// no turn is spent.
export function applyAction(run, action) {
  const events = [];
  if (run.status !== 'walking') {
    return { ok: false, denial: 'The round is over — walk it again with R.', events };
  }
  const { round, parsed } = run;
  if (action.type === 'move') {
    const nx = run.pos.x + action.dx, ny = run.pos.y + action.dy;
    if (parsed.walls.has(nx + ',' + ny)) {
      return { ok: false, denial: 'House wall — the lane does not go that way.', events };
    }
    run.pos = { x: nx, y: ny };
    run.turns++;
    events.push({ type: 'move', x: nx, y: ny });
    if (nx === parsed.start.x && ny === parsed.start.y &&
        run.oil < effectiveCap(round)) {
      run.oil = effectiveCap(round);
      events.push({ type: 'refill', oil: run.oil });
    }
    const li = lampAt(run, nx, ny);
    if (li >= 0 && !run.lit[li]) {
      if (round.rules.soot && !run.trimmed[li]) {
        events.push({ type: 'sooty', lamp: li });
      } else if (run.oil <= 0) {
        events.push({ type: 'dry', lamp: li });
      } else {
        run.lit[li] = true;
        run.oil--;
        events.push({ type: 'lit', lamp: li, oil: run.oil, lit: litCount(run) });
      }
    }
  } else if (action.type === 'trim') {
    const li = lampAt(run, run.pos.x, run.pos.y);
    if (li < 0) {
      return { ok: false, denial: 'No lamp here to trim — stand at a lamp first.', events };
    }
    if (run.trimmed[li]) {
      return { ok: false, denial: 'That wick is already trimmed clean.', events };
    }
    run.trimmed[li] = true;
    run.turns++;
    events.push({ type: 'trimmed', lamp: li });
    // Trimming a sooty lamp with oil in the can lights it on
    // the same visit if the can is not dry.
    if (!run.lit[li] && run.oil > 0) {
      run.lit[li] = true;
      run.oil--;
      events.push({ type: 'lit', lamp: li, oil: run.oil, lit: litCount(run) });
    }
  } else if (action.type === 'wait') {
    run.turns++;
    events.push({ type: 'wait' });
  } else {
    return { ok: false, denial: 'The lamplighter does not know that step.', events };
  }
  finishTurn(run, events);
  run.lastEvent = events[events.length - 1] || null;
  return { ok: true, events };
}

// Exact solver (tests + par): BFS over pos / lit-mask /
// trimmed-mask / oil / turn-phase for gusts. Returns the
// shortest winning action list, or null.
export function solve(round, rulesOverride = null) {
  const r = rulesOverride
    ? { ...round, rules: { ...round.rules, ...rulesOverride } }
    : round;
  const p = parseRound(r);
  const lampIndex = new Map(p.lamps.map((l, i) => [l.x + ',' + l.y, i]));
  const full = (1 << p.lamps.length) - 1;
  const phase = (t) => (r.rules.wind && r.gustEvery > 0 ? t % r.gustEvery : 0);
  const key = (s) => [s.x, s.y, s.mask, s.trim, s.oil, phase(s.turns)].join('|');
  const initTrim = p.lamps.reduce(
    (m, l, i) => (l.sooty ? m : m | (1 << i)), 0);
  const init = {
    x: p.start.x, y: p.start.y, mask: 0, trim: initTrim,
    oil: effectiveCap(r), turns: 0,
  };
  const seen = new Map([[key(init), null]]);
  const queue = [init];
  let qHead = 0;
  const actions = [
    { type: 'move', dx: 1, dy: 0 }, { type: 'move', dx: -1, dy: 0 },
    { type: 'move', dx: 0, dy: 1 }, { type: 'move', dx: 0, dy: -1 },
    { type: 'trim' }, { type: 'wait' },
  ];
  while (qHead < queue.length) {
    const s = queue[qHead++];
    if (s.mask === full && s.x === p.start.x && s.y === p.start.y &&
        s.turns > 0) {
      const line = [];
      let cur = s;
      while (seen.get(key(cur))) {
        const { prev, action } = seen.get(key(cur));
        line.push(action);
        cur = prev;
      }
      return { par: s.turns, path: line.reverse() };
    }
    if (s.turns >= r.dawn) continue;
    for (const a of actions) {
      // Reuse the real sim for each step so solver and game
      // can never drift apart.
      const run = newRun(r);
      run.pos = { x: s.x, y: s.y };
      run.lit = p.lamps.map((_, i) => !!(s.mask & (1 << i)));
      run.trimmed = p.lamps.map((_, i) => !!(s.trim & (1 << i)));
      run.oil = s.oil;
      run.turns = s.turns;
      const res = applyAction(run, a);
      if (!res.ok) continue;
      const ns = {
        x: run.pos.x, y: run.pos.y,
        mask: run.lit.reduce((m, v, i) => (v ? m | (1 << i) : m), 0),
        trim: run.trimmed.reduce((m, v, i) => (v ? m | (1 << i) : m), 0),
        oil: run.oil, turns: run.turns,
      };
      if (run.status === 'dawned') continue;
      const k = key(ns);
      if (!seen.has(k)) {
        seen.set(k, { prev: s, action: a });
        queue.push(ns);
      }
    }
  }
  return null;
}

// Stamp each shipped round with its solver par.
for (const round of ROUNDS) {
  const s = solve(round);
  round.par = s ? s.par : null;
}
