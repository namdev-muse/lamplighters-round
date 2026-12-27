// The Lamplighter's Round v1.0.0 — a dusk parish in Canvas 2D.
// Enamel street signs, cobbled lanes, brick house fronts and a
// lamplighter with pole and oil can, all drawn for this game.
// The sim lives in physics.js; this file is scene, sound, input.
import { VERSION, ROUNDS, newRun, applyAction, litCount, effectiveCap } from './physics.js?v=1.0.0';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const deepLevel = Math.max(1, Math.min(ROUNDS.length,
  parseInt(params.get('level') || '1', 10) || 1));
const unlockAll = params.get('unlock') === '1' || params.has('level');

const store = {
  get(k, d) { try { const v = localStorage.getItem('lamplighter-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('lamplighter-' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const settings = {
  sound: store.get('sound', true),
  volume: store.get('volume', 70),
  shake: store.get('shake', false),
  flash: store.get('flash', false),
};
let ranks = store.get('ranks', {}); // round n -> best rank letter
const RANK_ORDER = { S: 3, A: 2, B: 1 };

let screen = 'menu'; // menu | play
let paused = false;
let run = null;
let roundIdx = 0;
let toastTimer = 0;
let shake = 0;
let particles = [];
let floaters = [];
let stepAnim = null; // {fx,fy,tx,ty,t}
let facing = 1;
let menuDemo = null; // ambient run behind the menu sign

// ---------- audio: small synth, no assets ----------
let audio = null;
function ensureAudio() {
  if (!audio) {
    try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; }
  }
  if (audio && audio.state === 'suspended') audio.resume().catch(() => {});
  return audio;
}
function tone(freq, dur, type = 'sine', gain = 0.16, slide = 0, delay = 0) {
  if (!settings.sound) return;
  const ac = ensureAudio(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(gain * (settings.volume / 100), t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
const sfx = {
  step() { tone(190 + Math.random() * 40, 0.07, 'triangle', 0.07, -70); },
  lit() { tone(880, 0.22, 'sine', 0.14); tone(1318, 0.34, 'sine', 0.11, 0, 0.07); tone(240, 0.09, 'square', 0.05, -90); },
  refill() { tone(320, 0.16, 'sine', 0.12, 180); tone(480, 0.2, 'sine', 0.1, 160, 0.1); },
  dry() { tone(150, 0.16, 'square', 0.08, -50); },
  denial() { tone(128, 0.14, 'triangle', 0.12, -34); },
  trim() { tone(620, 0.1, 'triangle', 0.1, 240); },
  gust() { tone(90, 0.5, 'sawtooth', 0.05, 130); },
  won() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.42, 'sine', 0.13, 0, i * 0.13)); },
  dawned() { tone(392, 0.5, 'sine', 0.11, -120); tone(262, 0.7, 'sine', 0.1, -60, 0.22); },
};

// ---------- layout ----------
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 1.75);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function boardGeom(parsed) {
  const hudW = screen === 'play' && W > 760 ? 360 : 0;
  const availW = W - hudW - 70;
  const availH = H - 150;
  const tile = Math.max(34, Math.min(availW / parsed.w, availH / parsed.h, 92));
  const bw = tile * parsed.w, bh = tile * parsed.h;
  const x0 = hudW + (W - hudW - bw) / 2;
  const y0 = 84 + (H - 84 - bh) / 2;
  return { tile, bw, bh, x0, y0 };
}

// deterministic per-tile variation (no sim randomness)
function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

// ---------- run control ----------
function startRound(idx) {
  roundIdx = Math.max(0, Math.min(ROUNDS.length - 1, idx));
  run = newRun(ROUNDS[roundIdx]);
  screen = 'play'; paused = false;
  particles = []; floaters = []; stepAnim = null; facing = 1;
  $('menu').hidden = true;
  $('settled').hidden = true;
  $('paused').hidden = true;
  $('hud').hidden = false;
  $('controls-bar').hidden = false;
  syncHud();
  toast(ROUNDS[roundIdx].hint, 5200);
}
function toMenu() {
  screen = 'menu'; paused = false;
  menuDemo = newRun(ROUNDS[0]);
  menuDemo.lit = menuDemo.lit.map(() => true);
  menuDemo.pos = { x: 5, y: 3 };
  $('menu').hidden = false;
  $('settled').hidden = true;
  $('paused').hidden = true;
  $('hud').hidden = true;
  $('controls-bar').hidden = true;
  renderMenu();
}
function toast(msg, ms = 3000) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
function floater(x, y, text, color = '#ffe9bb') {
  floaters.push({ x, y, text, color, t: 0 });
}
function burst(x, y, n = 16, color = '#ffb84d') {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 24 + Math.random() * 70;
    particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 34,
      t: 0, life: 0.55 + Math.random() * 0.5, color,
      r: 1.6 + Math.random() * 2.4,
    });
  }
}

function act(action) {
  if (screen !== 'play' || paused || !run) return { ok: false };
  const from = { ...run.pos };
  const res = applyAction(run, action);
  if (!res.ok) {
    toast(res.denial);
    sfx.denial();
    if (!settings.shake) shake = Math.max(shake, 0.12);
    return res;
  }
  if (action.type === 'move') {
    facing = action.dx !== 0 ? action.dx : facing;
    stepAnim = { fx: from.x, fy: from.y, tx: run.pos.x, ty: run.pos.y, t: 0 };
    sfx.step();
  }
  const g = boardGeom(run.parsed);
  const cx = (tx) => g.x0 + (tx + 0.5) * g.tile;
  const cy = (ty) => g.y0 + (ty + 0.5) * g.tile;
  for (const ev of res.events) {
    if (ev.type === 'lit') {
      const lamp = run.parsed.lamps[ev.lamp];
      burst(cx(lamp.x), cy(lamp.y) - g.tile * 0.32, 20);
      floater(cx(lamp.x), cy(lamp.y) - g.tile * 0.62,
        `lit ${ev.lit}/${run.lit.length}`);
      sfx.lit();
      toast(ev.lit === run.lit.length
        ? 'Every lamp lit — home to the oil store before dawn!'
        : 'The lamp catches and steadies.', 2200);
    } else if (ev.type === 'dry') {
      toast('The can is dry — that lamp stays dark. Refill at the oil store.');
      sfx.dry();
    } else if (ev.type === 'sooty') {
      const lamp = run.parsed.lamps[ev.lamp];
      floater(cx(lamp.x), cy(lamp.y) - g.tile * 0.62, 'T — trim the wick', '#ffd98a');
      toast('Soot on the glass — trim the wick (T) before it will light.');
      sfx.dry();
    } else if (ev.type === 'refill') {
      floater(cx(run.pos.x), cy(run.pos.y) - g.tile * 0.6, 'can filled', '#ffd98a');
      burst(cx(run.pos.x), cy(run.pos.y) - g.tile * 0.25, 10, '#ffd98a');
      sfx.refill();
    } else if (ev.type === 'trimmed') {
      toast('Wick trimmed clean.', 1800); sfx.trim();
      burst(cx(run.pos.x), cy(run.pos.y) - g.tile * 0.45, 8, '#dbe7ff');
    } else if (ev.type === 'gust') {
      // wind streaks raking east across the parish
      for (let k = 0; k < 26; k++) {
        particles.push({
          x: g.x0 - 30 + Math.random() * g.bw * 0.5,
          y: g.y0 + Math.random() * g.bh,
          vx: 340 + Math.random() * 260, vy: (Math.random() - 0.5) * 36,
          t: 0, life: 0.7 + Math.random() * 0.5,
          color: 'rgba(219,231,255,0.8)', r: 1.6, streak: true,
        });
      }
      toast(ev.count
        ? `A gust off the green — ${ev.count} ribboned lamp${ev.count > 1 ? 's' : ''} blown out!`
        : 'A gust off the green — no ribboned lamp was lit to lose.');
      sfx.gust();
      if (!settings.shake) shake = Math.max(shake, 0.3);
    } else if (ev.type === 'won') {
      sfx.won();
      const n = ROUNDS[roundIdx].n;
      if (!ranks[n] || RANK_ORDER[ev.rank] > RANK_ORDER[ranks[n]]) {
        ranks[n] = ev.rank; store.set('ranks', ranks);
      }
      burst(cx(run.pos.x), cy(run.pos.y) - g.tile * 0.4, 42);
      setTimeout(showSettled, settings.flash ? 60 : 650);
    } else if (ev.type === 'dawned') {
      sfx.dawned();
      setTimeout(showSettled, 500);
    }
  }
  syncHud();
  return res;
}

function showSettled() {
  if (!run) return;
  const round = ROUNDS[roundIdx];
  const won = run.status === 'won';
  $('settled-seal').textContent = won ? run.rank : '☀';
  $('settled-title').textContent = won ? 'The parish glows' : 'Dawn beats you home';
  $('settled-line').textContent = won
    ? `${round.name} walked in ${run.turns} turns (par ${round.par}, dawn at ${round.dawn}) — every lamp lit and home with the can ${run.oil} measure${run.oil === 1 ? '' : 's'} to spare. Rank ${run.rank}.`
    : `The sky pales over ${round.name} with ${litCount(run)} of ${run.lit.length} lamps lit. The round is cheap to walk again — R, and mind the order.`;
  $('btn-next').hidden = !won || roundIdx >= ROUNDS.length - 1;
  $('settled').hidden = false;
}

// ---------- HUD + menu ----------
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
function chipsHtml(round) {
  const defs = [
    ['wind', 'Wind gusts · VII'], ['soot', 'Sooty wicks · VIII'],
    ['shortCan', 'Short can · IX'],
  ];
  return defs.map(([k, label]) =>
    `<span class="chip ${round.rules[k] ? 'live' : ''}">${round.rules[k] ? '' : '? '}${label}</span>`).join('');
}
function syncHud() {
  if (!run) return;
  const round = ROUNDS[roundIdx];
  $('hud-title').textContent = `Round ${ROMAN[roundIdx]} — ${round.name}`;
  const gustIn = round.rules.wind && round.gustEvery > 0
    ? round.gustEvery - (run.turns % round.gustEvery) : null;
  $('hud-turns').classList.toggle('gust-soon', gustIn !== null && gustIn <= 2);
  $('hud-turns').textContent =
    `${run.turns} turns · par ${round.par} · dawn at ${round.dawn}` +
    (gustIn !== null ? ` · gust in ${gustIn}${gustIn <= 2 ? '!' : ''}` : '');
  const cap = effectiveCap(round);
  $('hud-oil').textContent =
    '◆'.repeat(run.oil) + '◇'.repeat(Math.max(0, cap - run.oil)) +
    (round.rules.shortCan ? ' ⊘' : '');
  $('hud-lamps').textContent = `lamps lit ${litCount(run)} / ${run.lit.length}`;
  $('hud-lamp-pips').textContent =
    run.lit.map((v) => (v ? '✦' : '✧')).join('');
  $('hud-dawnfill').style.width =
    Math.min(100, (run.turns / round.dawn) * 100) + '%';
  $('hud-chips').innerHTML = chipsHtml(round);
  const hint = $('hint');
  hint.textContent = round.hint;
  hint.hidden = run.turns > (round.n >= 7 ? 14 : 6);
}
function unlocked(idx) {
  return unlockAll || idx === 0 || !!ranks[ROUNDS[idx].n] ||
    !!ranks[ROUNDS[idx - 1].n];
}
function renderMenu() {
  const cards = $('menu-cards');
  cards.innerHTML = '';
  ROUNDS.forEach((round, i) => {
    const b = document.createElement('button');
    b.className = 'sign-card';
    b.disabled = !unlocked(i);
    const seal = ranks[round.n]
      ? `<span class="card-seal">${ranks[round.n]}</span>` : '';
    b.innerHTML = `${seal}<div class="card-round">Round ${ROMAN[i]}</div>
      <div class="card-name">${round.name}</div>
      <div class="card-meta">${unlocked(i)
        ? `${(round.map.join('').match(/[LES]/g) || []).length} lamps · can of ${effectiveCap(round)}${round.rules.shortCan ? ' (short)' : ''}<br>par ${round.par} · dawn at ${round.dawn}`
        : 'the lane is dark<br>walk the round before'}</div>`;
    b.addEventListener('click', () => { ensureAudio(); startRound(i); });
    cards.appendChild(b);
  });
  $('menu-chips').innerHTML = chipsHtml({ rules: { wind: true, soot: true, shortCan: true } });
  const done = Object.keys(ranks).length;
  $('menu-foot').textContent = done
    ? `${done} round${done > 1 ? 's' : ''} glowing. The parish thanks the watch.`
    : 'No round walked yet. The lamps are cold and waiting.';
  $('btn-start').textContent = done ? 'Walk the next round' : 'Take up the pole';
}

// ---------- drawing ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

let skyCache = null, vigCache = null;
function drawSky(t, dawnFrac) {
  if (!skyCache || skyCache.h !== H) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1a2347');
    sky.addColorStop(0.42, '#31406e');
    sky.addColorStop(0.74, '#6e4f6e');
    sky.addColorStop(1, '#a06a55');
    skyCache = { h: H, sky };
  }
  ctx.fillStyle = skyCache.sky;
  ctx.fillRect(0, 0, W, H);
  // stars fade as dawn comes
  ctx.fillStyle = '#f3e9d2';
  for (let i = 0; i < 110; i++) {
    const sx = hash(i, 7) * W, sy = hash(i, 13) * H * 0.40;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + i * 1.7));
    ctx.globalAlpha = (1 - dawnFrac) * 0.8 * tw;
    ctx.fillRect(sx, sy, hash(i, 3) > 0.85 ? 2.4 : 1.4, 1.4);
  }
  ctx.globalAlpha = 1;
  // moon with halo + earthshine rim
  const mx = W * 0.86, my = H * 0.13;
  const halo = ctx.createRadialGradient(mx, my, 8, mx, my, 110);
  halo.addColorStop(0, 'rgba(243,233,210,0.55)');
  halo.addColorStop(1, 'rgba(243,233,210,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(mx, my, 110, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6ecd4';
  ctx.beginPath(); ctx.arc(mx, my, 27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(190,175,145,0.55)';
  ctx.beginPath(); ctx.arc(mx - 9, my - 5, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(mx + 8, my + 9, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(mx + 3, my - 12, 3, 0, Math.PI * 2); ctx.fill();
  // two rooftop layers: far indigo ridge, near dark ridge with
  // chimneys, pots and drifting smoke — the parish behind the board
  const ridge = (base, amp, color, salt, chimneys) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, H);
    let x = -20, i = 0;
    const peaks = [];
    while (x < W + 40) {
      const bw = 64 + hash(i, salt) * 120;
      const top = base - hash(i, salt + 1) * amp;
      const peak = top - 22 - hash(i, salt + 2) * 26;
      ctx.lineTo(x, top);
      ctx.lineTo(x + bw * 0.5, peak);
      ctx.lineTo(x + bw, top);
      peaks.push({ x: x + bw * (0.3 + hash(i, salt + 3) * 0.4), y: peak + (top - peak) * 0.35, i });
      x += bw; i++;
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    if (chimneys) {
      for (const pk of peaks) {
        if (hash(pk.i, salt + 4) < 0.45) continue;
        ctx.fillStyle = color;
        ctx.fillRect(pk.x, pk.y - 20, 11, 22);
        ctx.fillRect(pk.x - 2, pk.y - 24, 15, 5);
        // smoke wisps curling east
        for (let k = 0; k < 3; k++) {
          const ph = (t * 0.14 + hash(pk.i, salt + 5 + k)) % 1;
          ctx.fillStyle = `rgba(200,205,225,${0.16 * (1 - ph)})`;
          ctx.beginPath();
          ctx.arc(pk.x + 6 + ph * 46, pk.y - 28 - ph * 30, 4 + ph * 9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  };
  ridge(H * 0.34, H * 0.10, '#2c3763', 21, false);
  // lit windows in the far houses, warm and varied
  for (let k = 0; k < 60; k++) {
    const wx = hash(k, 31) * W, wy = H * 0.325 - hash(k, 32) * Math.min(H * 0.15, W * 0.11);
    const litW = hash(k, 33) > 0.4;
    ctx.fillStyle = litW
      ? `rgba(255,${170 + Math.floor(hash(k, 34) * 50)},90,${0.55 + hash(k, 35) * 0.4})`
      : 'rgba(96,112,158,0.45)';
    ctx.fillRect(wx, wy, 5, 7);
    if (litW) {
      ctx.fillStyle = 'rgba(255,180,90,0.10)';
      ctx.beginPath(); ctx.arc(wx + 2.5, wy + 3.5, 9, 0, Math.PI * 2); ctx.fill();
    }
  }
  ridge(H * 0.42, H * 0.09, '#171f3e', 41, true);
  // church spire, left of the moon; height capped so portrait
  // screens keep a spire, not a needle
  ctx.fillStyle = '#10162e';
  const sx = W * 0.70, spireH = Math.min(H * 0.20, W * 0.16);
  const towerTop = H * 0.42 - spireH * 0.45;
  ctx.fillRect(sx, towerTop, 36, H * 0.42 - towerTop);
  ctx.beginPath();
  ctx.moveTo(sx - 6, towerTop); ctx.lineTo(sx + 18, towerTop - spireH * 0.55);
  ctx.lineTo(sx + 42, towerTop); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#10162e'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(sx + 18, towerTop - spireH * 0.55 - 12);
  ctx.lineTo(sx + 18, towerTop - spireH * 0.55);
  ctx.moveTo(sx + 12, towerTop - spireH * 0.55 - 8);
  ctx.lineTo(sx + 24, towerTop - spireH * 0.55 - 8);
  ctx.stroke();
  const clockGlow = ctx.createRadialGradient(sx + 18, towerTop + 26, 2, sx + 18, towerTop + 26, 26);
  clockGlow.addColorStop(0, 'rgba(255,201,110,0.5)');
  clockGlow.addColorStop(1, 'rgba(255,201,110,0)');
  ctx.fillStyle = clockGlow;
  ctx.beginPath(); ctx.arc(sx + 18, towerTop + 26, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(sx + 18, towerTop + 26, 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5c4322'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(sx + 18, towerTop + 26, 9, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sx + 18, towerTop + 26); ctx.lineTo(sx + 18, towerTop + 20);
  ctx.moveTo(sx + 18, towerTop + 26); ctx.lineTo(sx + 23, towerTop + 29);
  ctx.stroke();
}

function drawBoard(r, t) {
  const g = boardGeom(r.parsed);
  const { tile, x0, y0 } = g;
  // street slab with kerb
  ctx.fillStyle = 'rgba(8,10,22,0.55)';
  rr(x0 - 16, y0 - 10, g.bw + 32, g.bh + 34, 16); ctx.fill();
  ctx.fillStyle = '#2c3350';
  rr(x0 - 12, y0 - 14, g.bw + 24, g.bh + 28, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(201,151,63,0.5)';
  ctx.lineWidth = 1.6;
  rr(x0 - 12, y0 - 14, g.bw + 24, g.bh + 28, 14); ctx.stroke();

  for (let y = 0; y < r.parsed.h; y++) {
    for (let x = 0; x < r.parsed.w; x++) {
      const px = x0 + x * tile, py = y0 + y * tile;
      if (r.parsed.walls.has(x + ',' + y)) {
        drawHouse(px, py, tile, x, y, r);
      } else {
        drawCobbles(px, py, tile, x, y, r);
      }
    }
  }
  // depot + lamps + lamplighter
  drawDepot(r, g, t);
  r.parsed.lamps.forEach((lamp, i) => drawLamp(r, g, lamp, i, t));
  drawLamplighter(r, g, t);
  // standing on a lamp's cobble must not swallow the lantern:
  // its head is redrawn over the lamplighter's shoulder
  r.parsed.lamps.forEach((lamp, i) => {
    if (lamp.x === r.pos.x && lamp.y === r.pos.y) drawLampHead(r, g, lamp, i, t);
  });
  return g;
}

function drawCobbles(px, py, tile, x, y, r) {
  const v = hash(x, y, 41);
  ctx.fillStyle = ['#39415f', '#353d5c', '#3d4566', '#333b58'][Math.floor(v * 4)];
  ctx.fillRect(px, py, tile, tile);
  ctx.strokeStyle = 'rgba(14,18,34,0.7)';
  ctx.lineWidth = 1.4;
  const rows = 3;
  for (let j = 0; j < rows; j++) {
    const off = (j % 2) * tile * 0.22 + hash(x, y, 50 + j) * 4;
    for (let k = -1; k < 3; k++) {
      const sv = hash(x * 3 + k, y * 3 + j, 61);
      rr(px + off + k * tile * 0.44 + 2, py + j * tile / rows + 2,
        tile * 0.40, tile / rows - 4, tile * 0.09);
      // each stone its own dusk: blue-grey, slate, a few warm
      ctx.fillStyle = sv > 0.9
        ? 'rgba(150,120,95,0.20)'
        : `rgba(${120 + sv * 60},${140 + sv * 50},${200 - sv * 40},${0.05 + sv * 0.09})`;
      ctx.fill(); ctx.stroke();
      if (sv > 0.82) { // worn highlight on the crown of the stone
        ctx.fillStyle = 'rgba(240,230,205,0.10)';
        ctx.beginPath();
        ctx.ellipse(px + off + k * tile * 0.44 + tile * 0.22,
          py + j * tile / rows + tile * 0.10, tile * 0.13, tile * 0.045, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // moss creeping from the house walls
  if (r && (r.parsed.walls.has(x + ',' + (y - 1)) || r.parsed.walls.has((x - 1) + ',' + y))) {
    ctx.fillStyle = 'rgba(52,84,58,0.5)';
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.ellipse(px + hash(x, y, 66 + k) * tile,
        py + (r.parsed.walls.has(x + ',' + (y - 1)) ? tile * 0.08 : hash(x, y, 70 + k) * tile),
        tile * 0.09, tile * 0.045, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (hash(x, y, 71) > 0.86) { // a puddle catching the sky
    ctx.fillStyle = 'rgba(150,175,225,0.22)';
    ctx.beginPath();
    ctx.ellipse(px + tile * 0.5, py + tile * 0.68, tile * 0.30, tile * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(243,233,210,0.35)';
    ctx.beginPath();
    ctx.ellipse(px + tile * 0.42, py + tile * 0.65, tile * 0.10, tile * 0.03, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (hash(x, y, 73) > 0.93) { // an iron drain grate
    ctx.fillStyle = '#1c2138';
    rr(px + tile * 0.30, py + tile * 0.62, tile * 0.40, tile * 0.20, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(160,175,215,0.5)'; ctx.lineWidth = 1.6;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(px + tile * (0.37 + k * 0.09), py + tile * 0.65);
      ctx.lineTo(px + tile * (0.37 + k * 0.09), py + tile * 0.79);
      ctx.stroke();
    }
  }
}

function drawHouse(px, py, tile, x, y, r) {
  const v = hash(x, y, 81);
  const brick = ['#5c3a3c', '#65403a', '#55363e', '#5f3d33'][Math.floor(v * 4)];
  const grad = ctx.createLinearGradient(px, py, px, py + tile);
  grad.addColorStop(0, brick);
  grad.addColorStop(1, '#3d272c');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, tile, tile);
  // brick courses with per-brick tone
  ctx.strokeStyle = 'rgba(28,15,17,0.45)';
  ctx.lineWidth = 1;
  for (let j = 0; j < 5; j++) {
    const off = (j % 2) * tile * 0.25;
    for (let k = -1; k < 3; k++) {
      if (hash(x * 5 + k, y * 5 + j, 83) > 0.72) {
        ctx.fillStyle = 'rgba(255,205,160,0.07)';
        ctx.fillRect(px + off + k * tile * 0.5, py + j * tile / 5, tile * 0.5, tile / 5);
      }
    }
    ctx.beginPath();
    ctx.moveTo(px, py + (j + 1) * tile / 5); ctx.lineTo(px + tile, py + (j + 1) * tile / 5);
    ctx.stroke();
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(px + off + k * tile * 0.5, py + j * tile / 5);
      ctx.lineTo(px + off + k * tile * 0.5, py + (j + 1) * tile / 5);
      ctx.stroke();
    }
  }
  const belowWall = r.parsed.walls.has(x + ',' + (y + 1));
  const aboveWall = r.parsed.walls.has(x + ',' + (y - 1));
  if (!aboveWall) {
    // slate roof crowning the block: ridge tiles + a chimney pot
    // on some houses, so a wall cell never reads as walkable street
    const roof = ctx.createLinearGradient(px, py - tile * 0.12, px, py + tile * 0.34);
    roof.addColorStop(0, '#39466e');
    roof.addColorStop(1, '#202947');
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(px - 3, py + tile * 0.34);
    ctx.lineTo(px + tile * 0.5, py - tile * 0.13);
    ctx.lineTo(px + tile + 3, py + tile * 0.34);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(165,185,230,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(12,16,32,0.55)'; ctx.lineWidth = 1.1;
    for (let k = 1; k < 4; k++) { // slate rows down each slope
      const f = k / 4;
      ctx.beginPath();
      ctx.moveTo(px - 3 + (tile * 0.5 + 3) * f, py + tile * 0.34 - tile * 0.47 * f);
      ctx.lineTo(px + tile + 3 - (tile * 0.5 + 3) * f, py + tile * 0.34 - tile * 0.47 * f);
      ctx.stroke();
    }
    if (hash(x, y, 85) > 0.55) { // chimney stack with pots
      const cxp = px + tile * (0.24 + hash(x, y, 86) * 0.5);
      ctx.fillStyle = '#4a2f30';
      ctx.fillRect(cxp, py - tile * 0.30, tile * 0.20, tile * 0.30);
      ctx.fillStyle = '#8a5a44';
      ctx.fillRect(cxp + tile * 0.02, py - tile * 0.38, tile * 0.06, tile * 0.09);
      ctx.fillRect(cxp + tile * 0.12, py - tile * 0.38, tile * 0.06, tile * 0.09);
    }
  }
  if (!belowWall) {
    // cast shadow + stone step where the house meets the lane
    ctx.fillStyle = 'rgba(8,10,22,0.42)';
    ctx.fillRect(px, py + tile - 3, tile, 3);
    ctx.fillStyle = 'rgba(190,175,150,0.35)';
    ctx.fillRect(px, py + tile - 6, tile, 3);
  }
  // a door on some ground-floor fronts, a window on others
  const roll = hash(x, y, 91);
  if (!belowWall && roll > 0.78) {
    const dw = tile * 0.34, dh = tile * 0.62;
    const dx = px + (tile - dw) / 2, dy = py + tile - dh;
    ctx.fillStyle = '#241a12';
    rr(dx - 3, dy - 3, dw + 6, dh + 3, 4); ctx.fill();
    ctx.fillStyle = ['#274036', '#5c2320', '#24365e'][Math.floor(hash(x, y, 94) * 3)];
    rr(dx, dy, dw, dh, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.4;
    rr(dx + 3, dy + 4, dw - 6, dh * 0.42, 2); ctx.stroke();
    rr(dx + 3, dy + dh * 0.52, dw - 6, dh * 0.40, 2); ctx.stroke();
    ctx.fillStyle = '#c9973f';
    ctx.beginPath(); ctx.arc(dx + dw - 5, dy + dh * 0.52, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,196,107,0.9)'; // fanlight over the door
    ctx.fillRect(dx + 2, dy - 8, dw - 4, 5);
  } else if (roll > 0.30) {
    const ww = tile * 0.30, wh = tile * 0.40;
    const wx = px + (tile - ww) / 2, wy = py + tile * 0.40;
    const litW = hash(x, y, 92) > 0.45;
    if (litW) { // lamplight spilling down the brick
      const spill = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 2, wx + ww / 2, wy + wh / 2, tile * 0.62);
      spill.addColorStop(0, 'rgba(255,180,90,0.28)');
      spill.addColorStop(1, 'rgba(255,180,90,0)');
      ctx.fillStyle = spill;
      ctx.beginPath(); ctx.arc(wx + ww / 2, wy + wh / 2, tile * 0.62, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#e6dcc4'; // stone lintel + sill
    ctx.fillRect(wx - 4, wy - 6, ww + 8, 4);
    ctx.fillRect(wx - 4, wy + wh + 2, ww + 8, 4);
    ctx.fillStyle = '#2c2118';
    ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
    if (litW) {
      const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      wg.addColorStop(0, '#ffd98a'); wg.addColorStop(1, '#e8963f');
      ctx.fillStyle = wg;
    } else ctx.fillStyle = '#2e3a5e';
    ctx.fillRect(wx, wy, ww, wh);
    if (litW && hash(x, y, 95) > 0.5) { // curtain silhouette
      ctx.fillStyle = 'rgba(120,60,40,0.55)';
      ctx.fillRect(wx, wy, ww * 0.34, wh);
      ctx.fillRect(wx + ww * 0.66, wy, ww * 0.34, wh);
    }
    ctx.strokeStyle = 'rgba(44,33,24,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh);
    ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2);
    ctx.stroke();
  } else if (hash(x, y, 93) > 0.55) {
    // hedge blob in front of a blank wall, berries and all
    ctx.fillStyle = '#22382b';
    ctx.beginPath();
    ctx.ellipse(px + tile * 0.5, py + tile * 0.86, tile * 0.44, tile * 0.21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f4f39';
    ctx.beginPath();
    ctx.ellipse(px + tile * 0.36, py + tile * 0.77, tile * 0.27, tile * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a83a32';
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.arc(px + tile * (0.2 + hash(x, y, 96 + k) * 0.6),
        py + tile * (0.72 + hash(x, y, 101 + k) * 0.2), 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawDepot(r, g, t) {
  const { tile, x0, y0 } = g;
  const px = x0 + r.parsed.start.x * tile, py = y0 + r.parsed.start.y * tile;
  // enamel OIL sign on a post
  const sx = px + tile * 0.5, sy = py + tile * 0.16;
  ctx.strokeStyle = '#191d2e'; ctx.lineWidth = Math.max(3, tile * 0.06);
  ctx.beginPath(); ctx.moveTo(sx, py + tile * 0.96); ctx.lineTo(sx, sy); ctx.stroke();
  ctx.fillStyle = '#f3e9d2';
  rr(sx - tile * 0.34, sy - tile * 0.17, tile * 0.68, tile * 0.34, 4); ctx.fill();
  ctx.strokeStyle = '#8e2f26'; ctx.lineWidth = 2.4;
  rr(sx - tile * 0.34, sy - tile * 0.17, tile * 0.68, tile * 0.34, 4); ctx.stroke();
  ctx.fillStyle = '#8e2f26';
  ctx.font = `bold ${Math.max(11, tile * 0.24)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('OIL', sx, sy + 1);
  // barrels at the kerb
  for (const [bx, s] of [[0.16, 1], [0.80, 0.82]]) {
    const cxp = px + tile * bx, cyp = py + tile * 0.86, bw = tile * 0.20 * s, bh = tile * 0.30 * s;
    ctx.fillStyle = '#6b4a2e';
    rr(cxp - bw / 2, cyp - bh, bw, bh, bw * 0.28); ctx.fill();
    ctx.strokeStyle = '#3c2a18'; ctx.lineWidth = 1.6;
    rr(cxp - bw / 2, cyp - bh, bw, bh, bw * 0.28); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cxp - bw / 2, cyp - bh * 0.68); ctx.lineTo(cxp + bw / 2, cyp - bh * 0.68);
    ctx.moveTo(cxp - bw / 2, cyp - bh * 0.30); ctx.lineTo(cxp + bw / 2, cyp - bh * 0.30);
    ctx.stroke();
  }
  // home ring, breathing gently
  ctx.strokeStyle = `rgba(255,217,138,${0.45 + 0.25 * Math.sin(t * 2.2)})`;
  ctx.lineWidth = 2.2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.ellipse(px + tile / 2, py + tile * 0.82, tile * 0.40, tile * 0.15, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawLamp(r, g, lamp, i, t) {
  const { tile, x0, y0 } = g;
  const px = x0 + lamp.x * tile, py = y0 + lamp.y * tile;
  const cx = px + tile * 0.5, baseY = py + tile * 0.94;
  const headY = py + tile * 0.20;
  const lit = r.lit[i];
  const flick = lit && !settings.flash
    ? 0.90 + 0.10 * Math.sin(t * 11 + i * 2.4) * Math.sin(t * 5.3 + i) : 1;
  // brass medallion set in the cobbles: this tile is the lamp's —
  // step here to light it. The footprint reads at a glance.
  ctx.strokeStyle = lit ? 'rgba(255,196,107,0.85)' : 'rgba(201,151,63,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, py + tile * 0.80, tile * 0.40, tile * 0.16, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = lit ? 'rgba(255,196,107,0.4)' : 'rgba(201,151,63,0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, py + tile * 0.80, tile * 0.30, tile * 0.115, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (lit) {
    const R = tile * 1.7 * flick;
    const glow = ctx.createRadialGradient(cx, headY, 4, cx, headY, R);
    glow.addColorStop(0, 'rgba(255,196,107,0.58)');
    glow.addColorStop(0.4, 'rgba(255,160,70,0.22)');
    glow.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, headY, R, 0, Math.PI * 2); ctx.fill();
    // cone of light falling to the cobbles + warm pool
    const cone = ctx.createLinearGradient(cx, headY, cx, baseY);
    cone.addColorStop(0, 'rgba(255,205,120,0.20)');
    cone.addColorStop(1, 'rgba(255,205,120,0.02)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(cx - tile * 0.16, headY + tile * 0.1);
    ctx.lineTo(cx + tile * 0.16, headY + tile * 0.1);
    ctx.lineTo(cx + tile * 0.52, baseY);
    ctx.lineTo(cx - tile * 0.52, baseY);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,100,0.20)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 2, tile * 0.56, tile * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // post with ladder bar and collar rings
  ctx.strokeStyle = '#131726';
  ctx.lineWidth = Math.max(3.5, tile * 0.07);
  ctx.beginPath(); ctx.moveTo(cx, baseY); ctx.lineTo(cx, headY); ctx.stroke();
  ctx.strokeStyle = 'rgba(190,205,240,0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(cx - tile * 0.02, baseY); ctx.lineTo(cx - tile * 0.02, headY); ctx.stroke();
  ctx.strokeStyle = '#131726';
  ctx.lineWidth = Math.max(2, tile * 0.04);
  ctx.beginPath();
  ctx.moveTo(cx - tile * 0.17, py + tile * 0.54);
  ctx.lineTo(cx + tile * 0.17, py + tile * 0.54);
  ctx.stroke();
  ctx.fillStyle = '#c9973f';
  ctx.fillRect(cx - tile * 0.045, py + tile * 0.44, tile * 0.09, tile * 0.035);
  ctx.fillStyle = '#131726';
  ctx.beginPath();
  ctx.ellipse(cx, baseY, tile * 0.16, tile * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  if (lamp.exposed) { // wind ribbon pennant, big enough to read
    const wave = Math.sin(t * 6.5 + i * 1.3) * tile * 0.06;
    const ry = py + tile * 0.36;
    for (const [len, dy, col] of [[0.58, 0, '#e8f0ff'], [0.44, 0.11, '#b9cdf2']]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx, ry + tile * dy - tile * 0.075);
      ctx.quadraticCurveTo(cx + tile * len * 0.55, ry + tile * dy - tile * 0.13 + wave,
        cx + tile * len, ry + tile * dy + wave * 1.7);
      ctx.quadraticCurveTo(cx + tile * len * 0.55, ry + tile * dy + tile * 0.05 + wave,
        cx, ry + tile * dy + tile * 0.075);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(70,90,140,0.85)'; ctx.lineWidth = 1.3; ctx.stroke();
    }
    ctx.fillStyle = '#8e2f26';
    ctx.beginPath(); ctx.arc(cx, ry, tile * 0.045, 0, Math.PI * 2); ctx.fill();
  }
  drawLampHead(r, g, lamp, i, t);
}

function drawLampHead(r, g, lamp, i, t) {
  const { tile, x0, y0 } = g;
  const px = x0 + lamp.x * tile, py = y0 + lamp.y * tile;
  const cx = px + tile * 0.5;
  const headY = py + tile * 0.20;
  const lit = r.lit[i];
  const flick = lit && !settings.flash
    ? 0.90 + 0.10 * Math.sin(t * 11 + i * 2.4) * Math.sin(t * 5.3 + i) : 1;
  // lantern head: tapered glass, cap, finial
  const hw = tile * 0.22, hh = tile * 0.32;
  ctx.beginPath();
  ctx.moveTo(cx - hw, headY + hh * 0.5);
  ctx.lineTo(cx - hw * 0.72, headY - hh * 0.5);
  ctx.lineTo(cx + hw * 0.72, headY - hh * 0.5);
  ctx.lineTo(cx + hw, headY + hh * 0.5);
  ctx.closePath();
  const sooty = lamp.sooty && !r.trimmed[i];
  if (lit) {
    const gg = ctx.createLinearGradient(cx, headY - hh / 2, cx, headY + hh / 2);
    gg.addColorStop(0, '#ffe2a0');
    gg.addColorStop(1, `rgba(255,${Math.round(160 * flick)},60,0.98)`);
    ctx.fillStyle = gg;
  } else ctx.fillStyle = sooty ? '#1d1c26' : '#5a6c96';
  ctx.fill();
  ctx.strokeStyle = '#0e1120'; ctx.lineWidth = 2.4; ctx.stroke();
  // glazing bars
  ctx.strokeStyle = 'rgba(14,17,32,0.75)'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx, headY - hh * 0.5); ctx.lineTo(cx, headY + hh * 0.5);
  ctx.moveTo(cx - hw * 0.86, headY); ctx.lineTo(cx + hw * 0.86, headY);
  ctx.stroke();
  if (sooty && !lit) { // soot streaks + a dull brown bloom
    ctx.fillStyle = 'rgba(70,50,30,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, headY + hh * 0.18, hw * 0.8, hh * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(5,5,9,0.9)'; ctx.lineWidth = Math.max(2.4, tile * 0.045);
    for (const off of [-0.5, -0.17, 0.17, 0.5]) {
      ctx.beginPath();
      ctx.moveTo(cx + hw * off, headY - hh * 0.44);
      ctx.lineTo(cx + hw * off * 1.3, headY + hh * 0.46);
      ctx.stroke();
    }
  }
  if (lit) { // flame heart, breathing with the flicker
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.ellipse(cx, headY + hh * 0.10, hw * 0.36, hh * 0.32 * flick, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,140,50,0.85)';
    ctx.beginPath();
    ctx.ellipse(cx, headY + hh * 0.22, hw * 0.20, hh * 0.16 * flick, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#0e1120';
  ctx.beginPath();
  ctx.moveTo(cx - hw * 1.3, headY - hh * 0.5);
  ctx.lineTo(cx, headY - hh * 0.98);
  ctx.lineTo(cx + hw * 1.3, headY - hh * 0.5);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(190,205,240,0.4)'; ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cx - hw * 1.3, headY - hh * 0.5);
  ctx.lineTo(cx, headY - hh * 0.98);
  ctx.stroke();
  ctx.fillStyle = '#c9973f';
  ctx.beginPath(); ctx.arc(cx, headY - hh * 1.06, tile * 0.04, 0, Math.PI * 2); ctx.fill();
}

function drawLamplighter(r, g, t) {
  const { tile, x0, y0 } = g;
  let gx = r.pos.x, gy = r.pos.y;
  if (stepAnim && screen === 'play') {
    const k = Math.min(1, stepAnim.t / 0.16);
    const e = 1 - (1 - k) * (1 - k);
    gx = stepAnim.fx + (stepAnim.tx - stepAnim.fx) * e;
    gy = stepAnim.fy + (stepAnim.ty - stepAnim.fy) * e;
  }
  const bob = stepAnim ? Math.abs(Math.sin(stepAnim.t * 22)) * tile * 0.045
    : Math.sin(t * 2.1) * tile * 0.012;
  const cx = x0 + (gx + 0.5) * tile;
  const feetY = y0 + (gy + 0.94) * tile - bob;
  const s = tile / 72; // figure scale
  ctx.save();
  ctx.translate(cx, feetY);
  ctx.scale(facing * s, s);
  // shadow
  ctx.fillStyle = 'rgba(6,8,18,0.45)';
  ctx.beginPath(); ctx.ellipse(0, 3, 17, 5, 0, 0, Math.PI * 2); ctx.fill();
  // pole over the shoulder, hook at the top
  ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-13, -6); ctx.lineTo(17, -74); ctx.stroke();
  ctx.beginPath(); ctx.arc(19.5, -76, 4.2, Math.PI * 0.9, Math.PI * 2.15); ctx.stroke();
  // legs + boots
  const stride = stepAnim ? Math.sin(stepAnim.t * 22) * 6 : 0;
  ctx.strokeStyle = '#2c2f45'; ctx.lineWidth = 6.5;
  ctx.beginPath(); ctx.moveTo(-2, -24); ctx.lineTo(-4 + stride, -3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3, -24); ctx.lineTo(5 - stride, -3); ctx.stroke();
  ctx.fillStyle = '#17131f';
  ctx.fillRect(-9 + stride, -5, 11, 4.6);
  ctx.fillRect(1 - stride, -5, 11, 4.6);
  // long watch coat
  ctx.fillStyle = '#33406e';
  ctx.beginPath();
  ctx.moveTo(-11, -24); ctx.lineTo(-8.5, -52); ctx.quadraticCurveTo(0, -57, 8.5, -52);
  ctx.lineTo(11.5, -24); ctx.quadraticCurveTo(0, -19.5, -11, -24);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(12,14,28,0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
  // brass buttons + belt
  ctx.fillStyle = '#c9973f';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(2.5, -47 + i * 7, 1.7, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#241a12'; ctx.fillRect(-9.5, -31, 20, 4);
  ctx.fillStyle = '#c9973f'; ctx.fillRect(0.5, -31.6, 5, 5.2);
  // arm to the pole, arm to the can
  ctx.strokeStyle = '#2b3763'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(6, -49); ctx.lineTo(13, -62); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-7, -49); ctx.lineTo(-14, -34); ctx.stroke();
  ctx.fillStyle = '#e8b98d';
  ctx.beginPath(); ctx.arc(13.5, -63, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-14.5, -33, 3.4, 0, Math.PI * 2); ctx.fill();
  // oil can in the trailing hand
  ctx.fillStyle = '#8e2f26';
  rr(-21, -33, 12.5, 15, 2.5); ctx.fill();
  ctx.strokeStyle = '#5c1d16'; ctx.lineWidth = 1.6; rr(-21, -33, 12.5, 15, 2.5); ctx.stroke();
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-18, -33); ctx.quadraticCurveTo(-14.5, -39, -11, -33); ctx.stroke();
  ctx.fillStyle = '#c9973f'; ctx.fillRect(-16.5, -36.5, 4.5, 4);
  // head, cap, scarf
  ctx.fillStyle = '#e8b98d';
  ctx.beginPath(); ctx.arc(1, -60, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8e2f26'; // scarf, tail fluttering in the dusk air
  rr(-6.5, -55.5, 15, 5, 2.4); ctx.fill();
  const flutter = Math.sin(t * 5.2) * 2.2;
  ctx.beginPath();
  ctx.moveTo(-8.5, -52);
  ctx.quadraticCurveTo(-13 + flutter, -46, -11 + flutter * 1.6, -39);
  ctx.lineTo(-6, -40.5);
  ctx.quadraticCurveTo(-5.5, -46, -3.5, -52);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f3e9d2'; ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-11 + flutter * 1.6, -39); ctx.lineTo(-6, -40.5);
  ctx.stroke();
  ctx.fillStyle = '#232a47'; // peaked cap
  ctx.beginPath(); ctx.arc(1, -63.5, 8.4, Math.PI, 0); ctx.closePath(); ctx.fill();
  ctx.fillRect(1, -65, 12.5, 3);
  ctx.fillStyle = '#c9973f';
  ctx.beginPath(); ctx.arc(1, -68.5, 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#23202a'; // eye
  ctx.beginPath(); ctx.arc(5.4, -60, 1.25, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawFx(dt) {
  particles = particles.filter((p) => (p.t += dt) < p.life);
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; if (!p.streak) p.vy -= 26 * dt;
    ctx.globalAlpha = 1 - p.t / p.life;
    if (p.streak) {
      ctx.strokeStyle = p.color; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 34, p.y - p.vy * 0.06); ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  floaters = floaters.filter((f) => (f.t += dt) < 1.25);
  ctx.textAlign = 'center';
  for (const f of floaters) {
    ctx.globalAlpha = 1 - Math.max(0, f.t - 0.7) / 0.55;
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillStyle = 'rgba(10,12,26,0.75)';
    ctx.fillText(f.text, f.x + 1.5, f.y - f.t * 34 + 1.5);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - f.t * 34);
  }
  ctx.globalAlpha = 1;
}

let lastTs = 0;
function frame(ts) {
  const t = ts / 1000;
  const dt = Math.min(0.05, lastTs ? t - lastTs : 0.016);
  lastTs = t;
  if (stepAnim) {
    stepAnim.t += dt;
    if (stepAnim.t > 0.18) stepAnim = null;
  }
  const active = screen === 'play' && run ? run : menuDemo;
  // breath puffs in the cold dusk air
  if (active && !paused && Math.random() < dt * 0.45) {
    const g = boardGeom(active.parsed);
    particles.push({
      x: g.x0 + (active.pos.x + 0.5) * g.tile + facing * g.tile * 0.16,
      y: g.y0 + (active.pos.y + 0.18) * g.tile,
      vx: facing * 14, vy: -9, t: 0, life: 1.1,
      color: 'rgba(230,235,250,0.5)', r: 2.6,
    });
  }
  const dawnFrac = active && screen === 'play'
    ? Math.min(1, active.turns / active.round.dawn) : 0.12;
  ctx.save();
  if (shake > 0.003 && !settings.shake) {
    const m = shake * shake * 46;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
    shake *= Math.pow(0.0018, dt);
  } else shake = 0;
  drawSky(t, dawnFrac);
  if (active) drawBoard(active, t);
  // dawn wash creeping in from the east
  if (dawnFrac > 0.02) {
    const wash = ctx.createLinearGradient(W * 0.4, 0, W, 0);
    wash.addColorStop(0, 'rgba(255,170,100,0)');
    wash.addColorStop(1, `rgba(255,170,100,${0.20 * dawnFrac})`);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W, H);
  }
  drawFx(dt);
  ctx.restore();
  // vignette (cached per viewport size)
  if (!vigCache || vigCache.w !== W || vigCache.h !== H) {
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(6,8,18,0)');
    vg.addColorStop(1, 'rgba(6,8,18,0.5)');
    vigCache = { w: W, h: H, vg };
  }
  ctx.fillStyle = vigCache.vg;
  ctx.fillRect(0, 0, W, H);
  requestAnimationFrame(frame);
}

// ---------- input ----------
const KEYMAP = {
  ArrowUp: { type: 'move', dx: 0, dy: -1 }, w: { type: 'move', dx: 0, dy: -1 },
  ArrowDown: { type: 'move', dx: 0, dy: 1 }, s: { type: 'move', dx: 0, dy: 1 },
  ArrowLeft: { type: 'move', dx: -1, dy: 0 }, a: { type: 'move', dx: -1, dy: 0 },
  ArrowRight: { type: 'move', dx: 1, dy: 0 }, d: { type: 'move', dx: 1, dy: 0 },
  t: { type: 'trim' }, T: { type: 'trim' }, ' ': { type: 'trim' },
  '.': { type: 'wait' },
};
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (screen === 'play') {
    if (key === 'p' || key === 'P') { togglePause(); return; }
    if (key === 'm') { toggleMute(); return; }
    if (key === 'r') { startRound(roundIdx); return; }
    if (key === 'Escape') { toMenu(); return; }
    const action = KEYMAP[e.key] || KEYMAP[key];
    if (action && !paused) { e.preventDefault(); ensureAudio(); act(action); }
  } else if (key === 'Enter' || key === ' ') {
    ensureAudio();
    const firstOpen = ROUNDS.findIndex((r, i) => unlocked(i) && !ranks[r.n]);
    startRound(firstOpen >= 0 ? firstOpen : 0);
  }
});
canvas.addEventListener('pointerdown', (e) => {
  if (screen !== 'play' || paused || !run) return;
  ensureAudio();
  const g = boardGeom(run.parsed);
  const tx = Math.floor((e.clientX - g.x0) / g.tile);
  const ty = Math.floor((e.clientY - g.y0) / g.tile);
  const dx = tx - run.pos.x, dy = ty - run.pos.y;
  if (Math.abs(dx) + Math.abs(dy) === 1) {
    act({ type: 'move', dx, dy });
  } else if (dx === 0 && dy === 0) {
    act({ type: 'trim' });
  } else if (tx >= 0 && ty >= 0 && tx < run.parsed.w && ty < run.parsed.h) {
    toast('One cobble at a time — tap a neighbouring square.');
    sfx.denial();
  }
});
function togglePause() {
  if (screen !== 'play') return;
  paused = !paused;
  $('paused').hidden = !paused;
}
function toggleMute() {
  settings.sound = !settings.sound;
  store.set('sound', settings.sound);
  $('btn-mute').textContent = settings.sound ? 'Sound ♪' : 'Muted ✕';
  toast(settings.sound ? 'Sound on — boots on cobbles.' : 'Sound off — the parish sleeps.', 1600);
}
$('btn-start').addEventListener('click', () => {
  ensureAudio();
  const firstOpen = ROUNDS.findIndex((r, i) => unlocked(i) && !ranks[r.n]);
  startRound(firstOpen >= 0 ? firstOpen : 0);
});
$('btn-restart').addEventListener('click', () => startRound(roundIdx));
$('btn-menu').addEventListener('click', toMenu);
$('btn-pause').addEventListener('click', togglePause);
$('btn-resume').addEventListener('click', togglePause);
$('btn-mute').addEventListener('click', toggleMute);
$('btn-next').addEventListener('click', () => startRound(roundIdx + 1));
$('btn-replay').addEventListener('click', () => startRound(roundIdx));
$('btn-settled-menu').addEventListener('click', toMenu);

// settings wiring
$('set-shake').checked = settings.shake;
$('set-flash').checked = settings.flash;
$('set-volume').value = settings.volume;
$('set-shake').addEventListener('change', (e) => {
  settings.shake = e.target.checked; store.set('shake', settings.shake);
});
$('set-flash').addEventListener('change', (e) => {
  settings.flash = e.target.checked; store.set('flash', settings.flash);
});
$('set-volume').addEventListener('input', (e) => {
  settings.volume = Number(e.target.value); store.set('volume', settings.volume);
});
if (!settings.sound) $('btn-mute').textContent = 'Muted ✕';

// test / playtest hook (deep links: ?level=N, ?unlock=1)
window.__lamplighter = {
  version: VERSION,
  state() {
    const round = ROUNDS[roundIdx];
    return {
      screen, paused,
      level: roundIdx + 1,
      turns: run ? run.turns : 0,
      par: round.par, dawn: round.dawn,
      oil: run ? run.oil : round.oilCap,
      lit: run ? litCount(run) : 0,
      total: run ? run.lit.length : 0,
      status: run ? run.status : 'menu',
      rules: { ...round.rules },
      gustIn: round.rules.wind && round.gustEvery > 0 && run
        ? round.gustEvery - (run.turns % round.gustEvery) : null,
      rank: run ? run.rank : null,
      pos: run ? { ...run.pos } : null,
    };
  },
  start: (n) => startRound(n - 1),
  act: (a) => act(a),
};

menuDemo = newRun(ROUNDS[0]);
menuDemo.lit = menuDemo.lit.map(() => true);
menuDemo.pos = { x: 5, y: 3 };
renderMenu();
if (params.has('level')) startRound(deepLevel - 1);
requestAnimationFrame(frame);
