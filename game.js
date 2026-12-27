// The Lamplighter's Round v0.4.0 — a dusk parish in Canvas 2D.
// Enamel street signs, cobbled lanes, brick house fronts and a
// lamplighter with pole and oil can, all drawn for this game.
// The sim lives in physics.js; this file is scene, sound, input.
import { VERSION, ROUNDS, newRun, applyAction, litCount, effectiveCap } from './physics.js?v=0.4.0';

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
  menuDemo.lit = menuDemo.lit.map((_, i) => i !== 1);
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
      sfx.refill();
    } else if (ev.type === 'trimmed') {
      toast('Wick trimmed clean.', 1800); sfx.trim();
    } else if (ev.type === 'gust') {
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

function drawSky(t, dawnFrac) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#1d2749');
  sky.addColorStop(0.45, '#33406e');
  sky.addColorStop(0.78, '#6b4d6e');
  sky.addColorStop(1, '#9a6758');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // stars fade as dawn comes
  ctx.fillStyle = '#f3e9d2';
  for (let i = 0; i < 90; i++) {
    const sx = hash(i, 7) * W, sy = hash(i, 13) * H * 0.42;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + i * 1.7));
    ctx.globalAlpha = (1 - dawnFrac) * 0.75 * tw;
    ctx.fillRect(sx, sy, hash(i, 3) > 0.85 ? 2.4 : 1.4, 1.4);
  }
  ctx.globalAlpha = 1;
  // moon with halo
  const mx = W * 0.86, my = H * 0.13;
  const halo = ctx.createRadialGradient(mx, my, 8, mx, my, 90);
  halo.addColorStop(0, 'rgba(243,233,210,0.5)');
  halo.addColorStop(1, 'rgba(243,233,210,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(mx, my, 90, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6ecd4';
  ctx.beginPath(); ctx.arc(mx, my, 27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(190,175,145,0.55)';
  ctx.beginPath(); ctx.arc(mx - 9, my - 5, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(mx + 8, my + 9, 4, 0, Math.PI * 2); ctx.fill();
  // distant rooftops + chimneys silhouette
  ctx.fillStyle = '#232c52';
  ctx.beginPath();
  ctx.moveTo(0, H * 0.30);
  let x = 0, i = 0;
  while (x < W) {
    const bw = 70 + hash(i, 21) * 110;
    const bh = H * (0.20 + hash(i, 22) * 0.09);
    ctx.lineTo(x, H * 0.30 - bh + H * 0.20);
    ctx.lineTo(x + bw * 0.5, H * 0.30 - bh + H * 0.20 - 26 - hash(i, 23) * 20);
    ctx.lineTo(x + bw, H * 0.30 - bh + H * 0.20);
    x += bw; i++;
  }
  ctx.lineTo(W, H * 0.30); ctx.lineTo(W, H); ctx.lineTo(0, H);
  ctx.closePath(); ctx.fill();
  // lit windows in the far houses
  for (let k = 0; k < 46; k++) {
    const wx = hash(k, 31) * W, wy = H * 0.16 + hash(k, 32) * H * 0.13;
    ctx.fillStyle = hash(k, 33) > 0.42
      ? 'rgba(255,184,77,0.85)' : 'rgba(90,105,150,0.5)';
    ctx.fillRect(wx, wy, 5, 7);
  }
  // church spire, left of the moon
  ctx.fillStyle = '#161d3a';
  const sx = W * 0.70;
  ctx.fillRect(sx, H * 0.16, 34, H * 0.16);
  ctx.beginPath();
  ctx.moveTo(sx - 5, H * 0.16); ctx.lineTo(sx + 17, H * 0.045);
  ctx.lineTo(sx + 39, H * 0.16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,201,110,0.95)';
  ctx.fillRect(sx + 12, H * 0.20, 10, 18);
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
        drawCobbles(px, py, tile, x, y);
      }
    }
  }
  // depot + lamps + lamplighter
  drawDepot(r, g, t);
  r.parsed.lamps.forEach((lamp, i) => drawLamp(r, g, lamp, i, t));
  drawLamplighter(r, g, t);
  return g;
}

function drawCobbles(px, py, tile, x, y) {
  const v = hash(x, y, 41);
  ctx.fillStyle = ['#39415f', '#353d5c', '#3d4566', '#333b58'][Math.floor(v * 4)];
  ctx.fillRect(px, py, tile, tile);
  ctx.strokeStyle = 'rgba(16,20,38,0.65)';
  ctx.lineWidth = 1.4;
  const rows = 3;
  for (let j = 0; j < rows; j++) {
    const off = (j % 2) * tile * 0.22 + hash(x, y, 50 + j) * 4;
    for (let k = -1; k < 3; k++) {
      rr(px + off + k * tile * 0.44 + 2, py + j * tile / rows + 2,
        tile * 0.40, tile / rows - 4, tile * 0.09);
      ctx.fillStyle = `rgba(255,235,200,${0.03 + hash(x + k, y + j, 61) * 0.05})`;
      ctx.fill(); ctx.stroke();
    }
  }
  if (hash(x, y, 71) > 0.86) { // a puddle catching the sky
    ctx.fillStyle = 'rgba(140,165,220,0.20)';
    ctx.beginPath();
    ctx.ellipse(px + tile * 0.5, py + tile * 0.68, tile * 0.30, tile * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHouse(px, py, tile, x, y, r) {
  const v = hash(x, y, 81);
  const brick = ['#5c3a3c', '#65403a', '#55363e', '#5f3d33'][Math.floor(v * 4)];
  ctx.fillStyle = brick;
  ctx.fillRect(px, py, tile, tile);
  // brick courses
  ctx.strokeStyle = 'rgba(30,16,18,0.4)';
  ctx.lineWidth = 1;
  for (let j = 1; j < 5; j++) {
    ctx.beginPath();
    ctx.moveTo(px, py + j * tile / 5); ctx.lineTo(px + tile, py + j * tile / 5);
    ctx.stroke();
  }
  for (let j = 0; j < 5; j++) {
    const off = (j % 2) * tile * 0.25;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(px + off + k * tile * 0.5, py + j * tile / 5);
      ctx.lineTo(px + off + k * tile * 0.5, py + (j + 1) * tile / 5);
      ctx.stroke();
    }
  }
  // slate cap where the wall meets street below
  const belowWall = r.parsed.walls.has(x + ',' + (y + 1));
  if (!belowWall) {
    ctx.fillStyle = '#232a47';
    ctx.beginPath();
    ctx.moveTo(px - 2, py + tile * 0.16);
    ctx.lineTo(px + tile * 0.5, py - tile * 0.10);
    ctx.lineTo(px + tile + 2, py + tile * 0.16);
    ctx.lineTo(px + tile + 2, py + tile * 0.30);
    ctx.lineTo(px - 2, py + tile * 0.30);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(150,170,220,0.35)';
    ctx.stroke();
  }
  // a window, sometimes lamplit, with cross frame
  if (hash(x, y, 91) > 0.34) {
    const ww = tile * 0.30, wh = tile * 0.40;
    const wx = px + (tile - ww) / 2, wy = py + tile * 0.38;
    ctx.fillStyle = '#2c2118';
    ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
    ctx.fillStyle = hash(x, y, 92) > 0.45 ? '#ffc46b' : '#2e3a5e';
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeStyle = 'rgba(44,33,24,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh);
    ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2);
    ctx.stroke();
  } else if (hash(x, y, 93) > 0.6) {
    // hedge blob in front of a blank wall
    ctx.fillStyle = '#24382c';
    ctx.beginPath();
    ctx.ellipse(px + tile * 0.5, py + tile * 0.86, tile * 0.42, tile * 0.20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f4a38';
    ctx.beginPath();
    ctx.ellipse(px + tile * 0.38, py + tile * 0.78, tile * 0.26, tile * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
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
  if (lit) {
    const R = tile * 1.55 * flick;
    const glow = ctx.createRadialGradient(cx, headY, 4, cx, headY, R);
    glow.addColorStop(0, 'rgba(255,196,107,0.55)');
    glow.addColorStop(0.4, 'rgba(255,160,70,0.20)');
    glow.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, headY, R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,100,0.16)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 2, tile * 0.52, tile * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // post with ladder bar
  ctx.strokeStyle = '#151927';
  ctx.lineWidth = Math.max(3.5, tile * 0.07);
  ctx.beginPath(); ctx.moveTo(cx, baseY); ctx.lineTo(cx, headY); ctx.stroke();
  ctx.lineWidth = Math.max(2, tile * 0.04);
  ctx.beginPath();
  ctx.moveTo(cx - tile * 0.16, py + tile * 0.52);
  ctx.lineTo(cx + tile * 0.16, py + tile * 0.52);
  ctx.stroke();
  ctx.fillStyle = '#151927';
  ctx.beginPath();
  ctx.ellipse(cx, baseY, tile * 0.15, tile * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();
  // lantern head: tapered glass, cap, finial
  const hw = tile * 0.21, hh = tile * 0.30;
  ctx.beginPath();
  ctx.moveTo(cx - hw, headY + hh * 0.5);
  ctx.lineTo(cx - hw * 0.72, headY - hh * 0.5);
  ctx.lineTo(cx + hw * 0.72, headY - hh * 0.5);
  ctx.lineTo(cx + hw, headY + hh * 0.5);
  ctx.closePath();
  const sooty = lamp.sooty && !r.trimmed[i];
  ctx.fillStyle = lit ? `rgba(255,${Math.round(196 * flick)},107,0.96)`
    : sooty ? '#23222b' : '#54648c';
  ctx.fill();
  ctx.strokeStyle = '#10131f'; ctx.lineWidth = 2.2; ctx.stroke();
  if (sooty && !lit) { // soot streaks down the glass
    ctx.strokeStyle = 'rgba(8,8,12,0.85)'; ctx.lineWidth = Math.max(2, tile * 0.035);
    for (const off of [-0.45, 0, 0.45]) {
      ctx.beginPath();
      ctx.moveTo(cx + hw * off, headY - hh * 0.42);
      ctx.lineTo(cx + hw * off * 1.25, headY + hh * 0.44);
      ctx.stroke();
    }
  }
  if (lit) { // flame heart
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.ellipse(cx, headY + hh * 0.08, hw * 0.34, hh * 0.30 * flick, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#10131f';
  ctx.beginPath();
  ctx.moveTo(cx - hw * 1.25, headY - hh * 0.5);
  ctx.lineTo(cx, headY - hh * 0.95);
  ctx.lineTo(cx + hw * 1.25, headY - hh * 0.5);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(cx, headY - hh * 1.02, tile * 0.035, 0, Math.PI * 2); ctx.fill();
  if (lamp.exposed) { // wind ribbon pennant on the post
    const wave = Math.sin(t * 6 + i) * tile * 0.05;
    const ry = py + tile * 0.38;
    ctx.fillStyle = '#dbe7ff';
    ctx.beginPath();
    ctx.moveTo(cx, ry - tile * 0.055);
    ctx.quadraticCurveTo(cx + tile * 0.24, ry - tile * 0.09 + wave,
      cx + tile * 0.40, ry + wave * 1.6);
    ctx.quadraticCurveTo(cx + tile * 0.24, ry + tile * 0.03 + wave,
      cx, ry + tile * 0.055);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,90,140,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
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
  ctx.fillStyle = '#8e2f26'; // scarf
  rr(-6.5, -55.5, 15, 5, 2.4); ctx.fill();
  ctx.fillRect(-8.5, -52, 5, 10);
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
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 26 * dt;
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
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
  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
  vg.addColorStop(0, 'rgba(6,8,18,0)');
  vg.addColorStop(1, 'rgba(6,8,18,0.5)');
  ctx.fillStyle = vg;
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
menuDemo.lit = menuDemo.lit.map((_, i) => i !== 1);
menuDemo.pos = { x: 5, y: 3 };
renderMenu();
if (params.has('level')) startRound(deepLevel - 1);
requestAnimationFrame(frame);
