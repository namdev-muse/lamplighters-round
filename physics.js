// The Lamplighter's Round v1.0.0 — pure deterministic sim.
// Walk the dusk streets, light every lamp from your oil can,
// and be home at the oil store before dawn. No DOM, no
// randomness: movement, lighting, oil, denials and ranks are
// pure functions of the round definition and the action list.
//
// Depth systems, defined and bound here from M1, unsealed in
// M4: wind gusts blow out exposed (ribboned) lamps on a
// schedule from VII, sooty wicks must be trimmed before they
// will light from VIII, and the short can holds one measure
// less from IX. X-XII combine them; I-VI stay plain so each
// system is taught at first contact, one at a time.

export const VERSION = '1.0.0';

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
  {
    // M4: VII-XII unsealed, one system taught at a time then
    // combined. Solver pars under the live rules: VII 55,
    // VIII 59, IX 72, X 62, XI 87, XII 76; dawns set from
    // those pars. Ablation (all sealed) is strictly easier on
    // every one — see tests/bot.js.
    n: 7, name: 'Gale Green', oilCap: 3, dawn: 62,
    hint: 'The wind is up: every 14 turns a gust blows out the ribboned lamps. Light the sheltered lanes first and the ribboned ones after a gust has passed — the job sheet counts the gust down, and . waits.',
    rules: { wind: true, soot: false, shortCan: false },
    gustEvery: 14,
    map: [
      '###############',
      '#....L#.......#',
      '#.##..#.L##L#.#',
      '#.L........#..#',
      '#..##..D..#..E#',
      '#.....#...##..#',
      '#.##..#.......#',
      '#.....#..E..E.#',
      '###############',
    ],
  },
  {
    n: 8, name: 'Chimney Court', oilCap: 3, dawn: 65,
    hint: 'Three lamps wear sooty glass and will not light untrimmed. Stand at one and press T — a turn to trim, and it lights on the same visit if the can has oil.',
    rules: { wind: false, soot: true, shortCan: false },
    gustEvery: 0,
    map: [
      '###############',
      '#D..L.#..S....#',
      '#.###.#..###..#',
      '#..........#L.#',
      '#S###.#...#.#.#',
      '#...L.#...#..S#',
      '#..##.#.##.##.#',
      '#.....#.......#',
      '###############',
    ],
  },
  {
    n: 9, name: 'Measure Lane', oilCap: 3, dawn: 78,
    hint: 'The short can: it holds two measures now, not three — the crossed pip on the job sheet. Six lamps means the refill trips ARE the round; plan them before you spend.',
    rules: { wind: false, soot: false, shortCan: true },
    gustEvery: 0,
    map: [
      '###############',
      '#D..L.........#',
      '#.####.####.#.#',
      '#..L.#...L#...#',
      '#.##.#.##.###.#',
      '#..#.L....#..L#',
      '#..#.####.#.#.#',
      '#........L....#',
      '###############',
    ],
  },
  {
    n: 10, name: "St Swithun's Ring", oilCap: 3, dawn: 69,
    hint: "Wind and soot together round the ring: gusts every 16 turns take the ribboned lamps, and sooty glass wants the trim first. Order is everything.",
    rules: { wind: true, soot: true, shortCan: false },
    gustEvery: 16,
    map: [
      '###############',
      '#.......E..S..#',
      '#.###E###.###.#',
      '#.#.......#.#S#',
      '#.#..#D#..#.#.#',
      '#.#L....E.#.#.#',
      '#.###.###.###L#',
      '#..........L..#',
      '###############',
    ],
  },
  {
    n: 11, name: 'Soot Lane', oilCap: 3, dawn: 94,
    hint: 'Soot and the short can on the long walk: three wicks to trim, two measures at a time, and no shortcut home. Spend the can where the walk is longest.',
    rules: { wind: false, soot: true, shortCan: true },
    gustEvery: 0,
    map: [
      '###############',
      '#D..L.#....L..#',
      '#.###.#..###..#',
      '#.......L..#..#',
      '#S###.#...#.#.#',
      '#.....#S..#.L.#',
      '#..##.#.##.##.#',
      '#.S...#.......#',
      '###############',
    ],
  },
  {
    n: 12, name: "The Lamplighter's Crown", oilCap: 3, dawn: 83,
    hint: 'The Crown: wind, soot and the short can in one round. Gusts every 16 turns, wicks to trim, two measures at a time — walk it like you mean it.',
    rules: { wind: true, soot: true, shortCan: true },
    gustEvery: 16,
    map: [
      '###############',
      '#..L..#.S.....#',
      '#.##..#..##.#.#',
      '#.L........#.E#',
      '#..##..D..#...#',
      '#.....#...##..#',
      '#.##..#.L....E#',
      '#L..S.#.......#',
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

// The short can (live from IX): the can's measure is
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
  // Wind (live from VII): a gust every gustEvery turns blows
  // out every lit exposed lamp. The event fires even when it
  // takes nothing, so the schedule is legible in play.
  const { round } = run;
  if (round.rules.wind && round.gustEvery > 0 &&
      run.turns > 0 && run.turns % round.gustEvery === 0) {
    let out = 0;
    run.parsed.lamps.forEach((l, i) => {
      if (l.exposed && run.lit[i]) { run.lit[i] = false; out++; }
    });
    events.push({ type: 'gust', count: out });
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
    if (!round.rules.soot) {
      return { ok: false, denial: 'No soot binds tonight — that wick wants no trimming.', events };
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
// trimmed-mask / oil / gust-phase, integer-encoded states with
// direct transitions mirroring applyAction step for step (the
// bot tests replay every solver path through the real sim, so
// solver and game cannot drift apart). Returns the shortest
// winning action list, or null. Fast enough to stamp every
// round's par at page load.
export function solve(round, rulesOverride = null) {
  const r = rulesOverride
    ? { ...round, rules: { ...round.rules, ...rulesOverride } }
    : round;
  const p = parseRound(r);
  const L = p.lamps.length;
  const full = (1 << L) - 1;
  const cap = effectiveCap(r);
  const wind = r.rules.wind && r.gustEvery > 0;
  const phaseN = wind ? r.gustEvery : 1;
  const exposedMask = p.lamps.reduce(
    (m, l, i) => (l.exposed ? m | (1 << i) : m), 0);
  const lampAtPos = new Int16Array(p.w * p.h).fill(-1);
  p.lamps.forEach((l, i) => { lampAtPos[l.y * p.w + l.x] = i; });
  const wallAt = new Uint8Array(p.w * p.h);
  for (const k of p.walls) {
    const [x, y] = k.split(',').map(Number);
    wallAt[y * p.w + x] = 1;
  }
  const startPos = p.start.y * p.w + p.start.x;
  const initTrim = p.lamps.reduce(
    (m, l, i) => (l.sooty ? m : m | (1 << i)), 0);
  const keyOf = (pos, mask, trim, oil, turns) =>
    ((((pos * (full + 1) + mask) * (full + 1) + trim) * (cap + 1) + oil)
      * phaseN + (wind ? turns % phaseN : 0));
  // state: [pos, mask, trim, oil, turns]; parent/action parallel
  const states = [[startPos, 0, initTrim, cap, 0]];
  const parent = [-1];
  const via = [null];
  const seen = new Set([keyOf(startPos, 0, initTrim, cap, 0)]);
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let head = 0; head < states.length; head++) {
    const [pos, mask, trim, oil, turns] = states[head];
    if (turns >= r.dawn) continue;
    const x = pos % p.w, y = (pos / p.w) | 0;
    const nt = turns + 1;
    const gust = wind && nt % r.gustEvery === 0;
    const tryState = (npos, nmask, ntrim, noil, action) => {
      if (gust) nmask &= ~exposedMask;
      if (nmask === full && npos === startPos) {
        const path = [action];
        for (let i = head; parent[i] >= 0; i = parent[i]) path.push(via[i]);
        return { par: nt, path: path.reverse() };
      }
      if (nt >= r.dawn) return null;
      const k = keyOf(npos, nmask, ntrim, noil, nt);
      if (seen.has(k)) return null;
      seen.add(k);
      states.push([npos, nmask, ntrim, noil, nt]);
      parent.push(head);
      via.push(action);
      return null;
    };
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= p.w || ny >= p.h) continue;
      const npos = ny * p.w + nx;
      if (wallAt[npos]) continue;
      let nmask = mask, noil = oil;
      if (npos === startPos) noil = cap;
      const li = lampAtPos[npos];
      if (li >= 0 && !(mask & (1 << li))) {
        if (r.rules.soot && !(trim & (1 << li))) { /* sooty: stays dark */ }
        else if (noil > 0) { nmask |= (1 << li); noil--; }
      }
      const won = tryState(npos, nmask, trim, noil,
        { type: 'move', dx, dy });
      if (won) return won;
    }
    // Trim: only where soot binds, standing at an untrimmed lamp.
    const li = lampAtPos[pos];
    if (r.rules.soot && li >= 0 && !(trim & (1 << li))) {
      let nmask = mask, noil = oil;
      if (!(mask & (1 << li)) && noil > 0) { nmask |= (1 << li); noil--; }
      const won = tryState(pos, nmask, trim | (1 << li), noil,
        { type: 'trim' });
      if (won) return won;
    }
    if (wind) {
      const won = tryState(pos, mask, trim, oil, { type: 'wait' });
      if (won) return won;
    }
  }
  return null;
}

// Stamp each shipped round with its solver par.
for (const round of ROUNDS) {
  const s = solve(round);
  round.par = s ? s.par : null;
}
