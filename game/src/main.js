// main.js — screens, input, HUD and the battle loop for Mimi's Market Defense.
import { GRID_W, GRID_H, CLASSES, MAPS, GEAR, DIFFICULTIES, TERRAIN } from './data.js';
import * as E from './engine.js';
import { drawUnitFigure, drawTerrainTile, roundRectPath as rr, fillCircle as circle } from './art.js';
import { sfx, setMuted, isMuted } from './audio.js';

const cv = document.getElementById('game');
const c = cv.getContext('2d');
const W = 1280, H = 800;
const BX = 16, BY = 176, TW = 86, TH = 67; // board: 10x7 tiles -> 860x469, objective + big SAMBAL HEAT banners above
const PX = 888, PW = 376; // right panel
const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'pasar-pagi';

const G = {
  screen: 'title', difficulty: 1, gold: 120, gear: [], unlocked: 1,
  stars: Array(12).fill(0), totalScore: 0, ledger: ['Market opens 05:40 — squad assembled.'],
  battle: null, mapIndex: 0, target: null, mode: 'move', moved: false, acted: false,
  cursor: { x: 0, y: 3 }, hover: null, particles: [], floaters: [], lines: [], koBanner: null, starFx: null,
  buttons: [], busyUntil: 0, foeTimer: 0, paused: false, help: false, t: 0, endShown: false,
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function text(str, x, y, size = 16, color = '#2b1c08', align = 'left', weight = 700) {
  c.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
  c.fillText(str, x, y);
}
function panel(x, y, w, h, fill = '#fffaf0', stroke = '#d9b878') {
  rr(c, x, y, w, h, 12); c.fillStyle = fill; c.fill();
  c.strokeStyle = stroke; c.lineWidth = 2; c.stroke();
}
function bar(x, y, w, h, frac, fill, bg = 'rgba(0,0,0,0.18)') {
  rr(c, x, y, w, h, h / 2); c.fillStyle = bg; c.fill();
  if (frac > 0) { rr(c, x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2); c.fillStyle = fill; c.fill(); }
}
function button(x, y, w, h, label, action, opts = {}) {
  const dis = opts.disabled;
  rr(c, x, y, w, h, 10);
  c.fillStyle = dis ? '#cfc4ae' : opts.color || '#0e7c5b'; c.fill();
  c.strokeStyle = dis ? '#a89a7d' : opts.stroke || '#084c38'; c.lineWidth = 2; c.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 17, dis ? '#6d6250' : opts.textColor || '#ffffff', 'center', 800);
  if (!dis) G.buttons.push({ x, y, w, h, label, action });
}
const tileCX = (x) => BX + x * TW + TW / 2;
const tileCY = (y) => BY + y * TH + TH / 2;

// Class badge glyphs + display level (stars grow with campaign mornings; no stat change).
const CLASS_BADGE = { mimi: '🐱', sari: '🌶', bimo: '🧹', nenek: '🧺', dedi: '🐟', kiki: '🎯',
  rat: '🐀', crow: '🐦', monkey: '🐒', boar: '🐗', snake: '🐍', boss: '👑' };
const FOE_TIER = { rat: 1, crow: 1, monkey: 2, snake: 2, boar: 2, boss: 3 };
const allyLevelForMap = (mapIndex) => Math.min(3, 1 + Math.floor(mapIndex / 4));
function unitLevel(b, u) {
  return u.side === 'ally' ? allyLevelForMap(b.mapIndex) : (FOE_TIER[u.classId] || 1);
}

// Live star forecast, mirroring engine checkEnd exactly: 1 star for the win,
// +1 with 5+ defenders standing, +1 for a win by round 6 with no stall lost.
// No score thresholds exist in the engine, so the HUD shows these real
// conditions instead of an invented "next star at X points".
function starForecast(b) {
  const standing = E.alive(b, 'ally').length;
  const stallsLost = b.stalls.filter((s) => s.hp <= 0).length;
  const fast = b.round <= 6 && stallsLost === 0;
  const projected = 1 + (standing >= 5 ? 1 : 0) + (fast ? 1 : 0);
  const stars = '★'.repeat(projected) + '☆'.repeat(3 - projected);
  let label;
  if (b.result) label = b.result.win ? `${'★'.repeat(b.result.stars)}${'☆'.repeat(3 - b.result.stars)} EARNED` : '☆☆☆ DEFEAT';
  else if (projected === 3) label = `${stars} TARGET · WIN BY RND 6`;
  else if (standing < 5 && fast) label = `${stars} MAX · SQUAD STAR LOST`;
  else if (standing >= 5 && stallsLost > 0) label = `${stars} MAX · STALL STAR LOST`;
  else if (standing >= 5) label = `${stars} MAX · FAST STAR GONE`;
  else label = `${stars} MAX · WIN FOR 1★`;
  return { projected, standing, stallsLost, fast, stars, label,
    chip: `MAP ${G.mapIndex + 1} · ${stars} ${projected === 3 ? 'TARGET' : 'MAX'} · ${b.map.time}` };
}

// The nearest pest to the active defender (or the active pest itself on its
// turn) and its real attack tiles from the engine — range, roof bonus and
// line-of-sight included, never a hand-drawn diamond.
function nearestFoeRange(b) {
  const cur = E.currentUnit(b);
  if (!cur || b.result) return null;
  const foes = E.alive(b, 'foe');
  if (!foes.length) return null;
  const foe = cur.side === 'foe' ? cur
    : foes.slice().sort((p, q) => E.dist(cur, p) - E.dist(cur, q) || p.uid.localeCompare(q.uid))[0];
  const short = { rat: 'RAT', crow: 'CROW', monkey: 'MONKEY', boar: 'BOAR', snake: 'SNAKE', boss: 'RAJA' }[foe.classId] || foe.name.toUpperCase();
  return { foe, tiles: E.attackTiles(b, foe), label: `${short} RANGE ${E.effectiveRange(b, foe)}` };
}

// Glowing lightning arc between two points — the CHAIN BURST link made visible.
function drawChainArc(x1, y1, x2, y2, t, alpha = 1, width = 1) {
  const segs = 7;
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const jag = i === 0 || i === segs ? 0
      : Math.sin(i * 2.4 + t / 85 + x1 * 0.01) * 8 * Math.sin(Math.PI * f);
    pts.push([x1 + dx * f + nx * jag, y1 + dy * f + ny * jag]);
  }
  const flicker = 0.82 + 0.18 * Math.sin(t / 70 + x1);
  c.save();
  c.globalAlpha = alpha * flicker;
  c.lineJoin = 'round'; c.lineCap = 'round';
  for (const [w, style, blur] of [[9 * width, 'rgba(255,122,26,0.38)', 18],
    [4 * width, '#ff7a1a', 12], [1.8 * width, '#fff3d6', 0]]) {
    c.beginPath();
    pts.forEach(([px, py], i) => { if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); });
    c.strokeStyle = style; c.lineWidth = w;
    c.shadowColor = '#ff7a1a'; c.shadowBlur = blur;
    c.stroke();
  }
  c.shadowBlur = 0;
  for (const [px, py] of [pts[0], pts[segs]]) {
    circle(c, px, py, 5.5 * width, '#ffd94d');
    circle(c, px, py, 2.6 * width, '#ffffff');
  }
  c.restore();
}

// Market depth behind the grid: floor texture, back awnings, pennants, shoppers.
// Everything here is low-alpha backdrop — the grid and units stay on top and readable.
function drawMarketDepth() {
  const bw = GRID_W * TW, bh = GRID_H * TH;
  // cobble floor texture, deterministic per tile
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const px = BX + x * TW, py = BY + y * TH;
    c.strokeStyle = 'rgba(150,105,45,0.11)'; c.lineWidth = 2;
    c.beginPath(); c.arc(px + TW / 2, py + TH + 6, TW * 0.42, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
    const h1 = ((x * 37 + y * 61) % 23) / 23, h2 = ((x * 53 + y * 29) % 19) / 19;
    circle(c, px + 12 + h1 * (TW - 24), py + 10 + h2 * (TH - 20), 2.2, 'rgba(150,105,45,0.18)');
    circle(c, px + TW - 12 - h2 * (TW - 24), py + TH - 12 - h1 * (TH - 24), 1.8, 'rgba(255,250,240,0.5)');
  }
  // woven lane rugs running across the market floor
  for (const row of [1, 4]) {
    const py = BY + row * TH + TH - 7;
    c.fillStyle = 'rgba(179,38,30,0.13)'; c.fillRect(BX, py, bw, 5);
    c.fillStyle = 'rgba(14,124,91,0.13)'; c.fillRect(BX, py + 5, bw, 3);
  }
  // distant awning skyline along the back (top) edge
  const cols = ['#e23b2e', '#0e7c5b', '#f28c28', '#1d7fb8', '#8b5cf6', '#e85d04'];
  c.save();
  c.globalAlpha = 0.20;
  for (let i = 0; i < 10; i++) {
    const x = BX + i * (bw / 10);
    for (let j = 0; j < 4; j++) {
      c.fillStyle = j % 2 ? '#fff3d6' : cols[i % cols.length];
      c.beginPath();
      const ax = x + j * (bw / 40);
      c.moveTo(ax, BY + 30); c.lineTo(ax + 4, BY); c.lineTo(ax + bw / 40 - 4, BY); c.lineTo(ax + bw / 40, BY + 30);
      c.closePath(); c.fill();
    }
    c.fillStyle = '#a86a32'; c.fillRect(x + 3, BY + 30, bw / 10 - 6, 5);
  }
  c.restore();
  // shopper silhouettes drifting behind the side lanes
  c.save();
  c.fillStyle = 'rgba(90,55,20,0.13)';
  const shoppers = [[BX + 26, BY + 150, 1], [BX + 20, BY + 380, 0.85], [BX + bw - 26, BY + 210, 0.95],
    [BX + bw - 20, BY + 440, 0.8], [BX + 150, BY + 34, 0.7], [BX + bw - 170, BY + 34, 0.75]];
  for (const [sx, sy, s] of shoppers) {
    circle(c, sx, sy - 34 * s, 11 * s, 'rgba(90,55,20,0.13)');
    c.beginPath(); c.ellipse(sx, sy + 6 * s, 15 * s, 26 * s, 0, 0, Math.PI * 2); c.fill();
    c.fillRect(sx - 13 * s, sy - 46 * s, 26 * s, 5 * s); // hat brim
  }
  c.restore();
  // pennant bunting strung across the top corners
  for (const [x0, x1, sag] of [[BX, BX + bw * 0.52, 30], [BX + bw * 0.48, BX + bw, 30]]) {
    c.strokeStyle = 'rgba(101,67,20,0.55)'; c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i <= 24; i++) {
      const f = i / 24;
      const px = x0 + (x1 - x0) * f, py = BY + 4 + Math.sin(Math.PI * f) * sag;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.stroke();
    for (let i = 0; i < 9; i++) {
      const f = (i + 0.5) / 9;
      const px = x0 + (x1 - x0) * f, py = BY + 4 + Math.sin(Math.PI * f) * sag;
      c.beginPath();
      c.moveTo(px - 9, py); c.lineTo(px + 9, py); c.lineTo(px, py + 17);
      c.closePath(); c.fillStyle = cols[i % cols.length]; c.globalAlpha = 0.75; c.fill(); c.globalAlpha = 1;
    }
  }
}

// Morning weather over the board: angled sun rays from the top-right and
// thin mist banks drifting low — atmosphere only, alpha kept subordinate
// so grid, units and intent bubbles stay perfectly readable.
function drawMorningWeather() {
  const bw = GRID_W * TW, bh = GRID_H * TH;
  c.save();
  c.beginPath(); c.rect(BX, BY, bw, bh); c.clip();
  // sun rays slanting down-left across the market
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const x0 = BX + bw * (0.52 + i * 0.17) + Math.sin(G.t / 2400 + i) * 10;
    const grad = c.createLinearGradient(x0, BY, x0 - 190, BY + bh);
    grad.addColorStop(0, 'rgba(255,217,77,0.20)');
    grad.addColorStop(1, 'rgba(255,217,77,0)');
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(x0, BY); c.lineTo(x0 + 64, BY);
    c.lineTo(x0 + 64 - 190, BY + bh); c.lineTo(x0 - 190, BY + bh);
    c.closePath(); c.fill();
  }
  c.globalCompositeOperation = 'source-over';
  // thin mist banks, thicker near the top rows, drifting slowly sideways
  for (let i = 0; i < 7; i++) {
    const row = i % 4;
    const drift = ((G.t / (90 + i * 17) + i * 173) % (bw + 360)) - 180;
    const mx = BX + drift, my = BY + 26 + row * TH * 0.92 + Math.sin(G.t / 1500 + i * 2.1) * 5;
    const mw = 150 + (i % 3) * 70;
    const grad = c.createRadialGradient(mx, my, 8, mx, my, mw);
    grad.addColorStop(0, `rgba(255,252,240,${0.17 - row * 0.028})`);
    grad.addColorStop(1, 'rgba(255,252,240,0)');
    c.fillStyle = grad;
    c.beginPath(); c.ellipse(mx, my, mw, 21, 0, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

// ---------- campaign / battle flow ----------
function startMap(i) {
  G.mapIndex = i;
  G.battle = E.createBattle(i, { seed, difficulty: G.difficulty, gear: G.gear });
  G.screen = 'battle'; G.target = null; G.mode = 'move';
  G.moved = false; G.acted = false; G.endShown = false; G.paused = false;
  G.particles = []; G.floaters = []; G.lines = []; G.koBanner = null; G.starFx = null;
  const cur = E.currentUnit(G.battle);
  if (cur) G.cursor = { x: cur.x, y: cur.y };
  // Level-up star burst: squad level rises entering maps 5 and 9 (the same
  // unitLevel the name labels show), celebrated on Mimi with a star ring.
  const level = allyLevelForMap(i);
  if (i > 0 && level > allyLevelForMap(i - 1)) {
    const mimi = G.battle.units.find((u) => u.classId === 'mimi');
    G.starFx = { uid: mimi.uid, level, ttl: 2200, still: false };
    G.floaters.push({ x: tileCX(mimi.x), y: tileCY(mimi.y) - 82,
      str: `LEVEL UP! Lv${level} ${'★'.repeat(level)}`, color: '#b8860b', ttl: 2200, size: 25 });
    spawnBurst(tileCX(mimi.x), tileCY(mimi.y) - 10, '#ffd94d', 30);
  }
  sfx.turn();
}
function finishBattle() {
  const b = G.battle, r = b.result;
  if (!r || G.endShown) return;
  G.endShown = true;
  G.gold += r.gold;
  G.totalScore += b.score;
  if (r.win) {
    G.stars[G.mapIndex] = Math.max(G.stars[G.mapIndex], r.stars);
    G.unlocked = Math.max(G.unlocked, Math.min(12, G.mapIndex + 2));
    G.ledger.unshift(`${b.map.time} ${b.map.name}: WIN ★${r.stars} +${r.gold}g (round ${b.round})`);
    sfx.win();
  } else {
    G.ledger.unshift(`${b.map.time} ${b.map.name}: lost in round ${b.round} (+${r.gold}g pity)`);
    sfx.lose();
  }
  if (G.ledger.length > 8) G.ledger.length = 8;
}
function endActivation() {
  const b = G.battle;
  if (!b || b.result) return;
  G.target = null; G.mode = 'move'; G.moved = false; G.acted = false;
  E.advanceTurn(b);
  const cur = E.currentUnit(b);
  if (cur) G.cursor = { x: cur.x, y: cur.y };
  if (b.result) { finishBattle(); return; }
  if (cur && cur.side === 'foe') G.foeTimer = 620;
  else sfx.turn();
}
function applyEvents(events) {
  for (const ev of events) {
    if (ev.type === 'hit') {
      spawnBurst(tileCX(ev.target.x), tileCY(ev.target.y), ev.chain ? '#ff7a1a' : '#e23b2e', ev.chain ? 26 : 16);
      G.floaters.push({ x: tileCX(ev.target.x), y: tileCY(ev.target.y) - 44, str: `-${ev.dmg}`, color: '#b3261e', ttl: 1300, size: 26 });
      if (ev.chain) { sfx.chain(); G.floaters.push({ x: tileCX(ev.target.x), y: tileCY(ev.target.y) - 74, str: `CHAIN ×${ev.chain}!`, color: '#e85d04', ttl: 1400, size: 22 }); }
      else sfx.hit();
      // KO juice: a kill (chain kills biggest) bursts particles + a big KO! banner.
      if (ev.target.hp <= 0) {
        const kx = tileCX(ev.target.x), ky = tileCY(ev.target.y) - 10;
        spawnBurst(kx, ky, '#ffd94d', ev.chain ? 34 : 22);
        spawnBurst(kx, ky, '#ff7a1a', ev.chain ? 30 : 18);
        spawnBurst(kx, ky, '#ffffff', 16);
        G.koBanner = { x: kx, y: ky - 62, str: ev.chain ? `CHAIN KO!` : 'KO!', ttl: 1600, chain: ev.chain || 0 };
        sfx.burst();
      }
    } else if (ev.type === 'miss') {
      G.floaters.push({ x: tileCX(ev.target.x), y: tileCY(ev.target.y) - 46, str: 'MISS', color: '#5b5344', ttl: 1300, size: 24 });
      G.floaters.push({ x: tileCX(ev.target.x), y: tileCY(ev.target.y) - 72, str: ev.reason, color: '#5b5344', ttl: 1500, size: 15 });
      sfx.miss();
    } else if (ev.type === 'heal' || ev.type === 'shield') {
      G.floaters.push({ x: tileCX(ev.unit.x), y: tileCY(ev.unit.y) - 44, str: `+${ev.dmg}${ev.type === 'shield' ? ' shield' : ' HP'}`, color: ev.type === 'heal' ? '#0e7c5b' : '#1d7fb8', ttl: 1200, size: 20 });
      spawnBurst(tileCX(ev.unit.x), tileCY(ev.unit.y), ev.type === 'heal' ? '#2e9e6b' : '#7fc4e8', 12);
      sfx.heal();
    } else if (ev.type === 'hazard' || ev.type === 'slam') {
      G.floaters.push({ x: tileCX(ev.unit.x), y: tileCY(ev.unit.y) - 44, str: `-${ev.dmg} ${ev.type === 'hazard' ? 'SAMBAL' : 'SLAM'}`, color: '#c62014', ttl: 1200, size: 19 });
      spawnBurst(tileCX(ev.unit.x), tileCY(ev.unit.y), '#ff5a3c', 14);
    } else if (ev.type === 'burst') {
      spawnBurst(tileCX(ev.target.x), tileCY(ev.target.y), '#ff7a1a', 70);
      G.floaters.push({ x: tileCX(ev.target.x), y: tileCY(ev.target.y) - 80, str: 'SAMBAL BURST!', color: '#e85d04', ttl: 1600, size: 30 });
      sfx.burst();
    } else if (ev.type === 'stallhit') {
      G.floaters.push({ x: tileCX(ev.stall.x), y: tileCY(ev.stall.y) - 40, str: `STALL -${ev.dmg}`, color: '#8a4d08', ttl: 1200, size: 19 });
      spawnBurst(tileCX(ev.stall.x), tileCY(ev.stall.y), '#c98d45', 14); sfx.hit();
    } else if (ev.type === 'summon') {
      G.floaters.push({ x: tileCX(ev.unit.x), y: tileCY(ev.unit.y) - 50, str: 'REINFORCEMENTS!', color: '#5b21b6', ttl: 1500, size: 20 });
    } else if (ev.type === 'spice') {
      G.floaters.push({ x: tileCX(ev.unit.x), y: tileCY(ev.unit.y) - 44, str: '+MORALE', color: '#b8860b', ttl: 1100, size: 18 });
    } else if (ev.type === 'swing' && ev.chain && ev.chain.length) {
      for (const ally of ev.chain) {
        G.lines.push({ x1: tileCX(ally.x), y1: tileCY(ally.y), x2: tileCX(ev.target.x), y2: tileCY(ev.target.y), ttl: 900 });
      }
    }
  }
  if (G.battle && G.battle.result) finishBattle();
}
function spawnBurst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 190;
    G.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, ttl: 450 + Math.random() * 550, color, r: 2.5 + Math.random() * 4 });
  }
}
function afterAction() {
  G.acted = true; G.target = null; G.mode = 'move';
  if (G.battle.result) { finishBattle(); return; }
  if (G.moved) G.busyUntil = performance.now() + 650;
}
function confirmAttack() {
  const b = G.battle, cur = E.currentUnit(b);
  if (!cur || !G.target || G.acted) return;
  if (G.mode === 'burst') { applyEvents(E.sambalBurst(b, cur, G.target)); }
  else if (G.mode === 'ability') { applyEvents(E.useAbility(b, cur, G.target)); }
  else { const r = E.resolveAttack(b, cur, G.target); applyEvents(r.events); }
  afterAction();
}
function abilityRange(unit) { return { sari: 3, dedi: 3, kiki: 4 }[unit.classId] || 0; }
function pressAbility() {
  const b = G.battle, cur = E.currentUnit(b);
  if (!cur || cur.side !== 'ally' || G.acted || cur.cooldown > 0) return;
  if (abilityRange(cur) === 0) { applyEvents(E.useAbility(b, cur, null)); afterAction(); }
  else { G.mode = 'ability'; G.target = null; sfx.select(); }
}
function pressBurst() {
  const b = G.battle, cur = E.currentUnit(b);
  if (!cur || cur.side !== 'ally' || G.acted || b.heat < 6) return;
  G.mode = 'burst'; G.target = null; sfx.select();
}

function clickTile(tx, ty) {
  const b = G.battle;
  if (!b || b.result || G.paused || G.help) return;
  const cur = E.currentUnit(b);
  if (!cur || cur.side !== 'ally') return;
  G.cursor = { x: tx, y: ty };
  const clicked = E.unitAt(b, tx, ty);
  // Confirm a previewed target by clicking it again.
  if (G.target && clicked && clicked.uid === G.target.uid && !G.acted) { confirmAttack(); return; }
  if (clicked && clicked.side === 'foe' && !G.acted) {
    if (G.mode === 'move' && E.canAttack(b, cur, clicked)) { G.target = clicked; sfx.select(); return; }
    if (G.mode === 'ability' && E.dist(cur, clicked) <= abilityRange(cur) && E.hasLineOfSight(b, cur, clicked)) { G.target = clicked; sfx.select(); return; }
    if (G.mode === 'burst' && E.dist(cur, clicked) <= 4) { G.target = clicked; sfx.select(); return; }
    G.target = clicked; // still show its card + why it cannot be hit yet
    return;
  }
  if (clicked && clicked.side === 'ally') { G.target = null; return; }
  if (!G.moved && G.mode === 'move') {
    const reach = E.reachableTiles(b, cur);
    if (reach.has(E.key(tx, ty))) {
      applyEvents(E.moveUnit(b, cur, tx, ty));
      G.moved = true; G.target = null; sfx.move();
      spawnBurst(tileCX(tx), tileCY(ty), '#e8c766', 8);
      if (G.acted && !b.result) G.busyUntil = performance.now() + 500;
      if (b.result) finishBattle();
    }
  }
}

// ---------- update ----------
let lastTs = 0;
function update(ts) {
  const dt = Math.min(50, ts - lastTs || 16);
  lastTs = ts; G.t = ts;
  for (const p of G.particles) { p.x += (p.vx * dt) / 1000; p.y += (p.vy * dt) / 1000; p.vy += 260 * dt / 1000; p.ttl -= dt; }
  G.particles = G.particles.filter((p) => p.ttl > 0);
  for (const f of G.floaters) { if (!f.still) { f.y -= dt * 0.035; f.ttl -= dt; } }
  G.floaters = G.floaters.filter((f) => f.ttl > 0);
  for (const l of G.lines) l.ttl -= dt;
  G.lines = G.lines.filter((l) => l.ttl > 0);
  if (G.koBanner && !G.koBanner.still) { G.koBanner.ttl -= dt; if (G.koBanner.ttl <= 0) G.koBanner = null; }
  if (G.starFx && !G.starFx.still) { G.starFx.ttl -= dt; if (G.starFx.ttl <= 0) G.starFx = null; }
  const b = G.battle;
  if (G.screen === 'battle' && b && !b.result && !G.paused && !G.help) {
    if (G.busyUntil && ts >= G.busyUntil) { G.busyUntil = 0; endActivation(); }
    else if (G.foeTimer > 0) {
      G.foeTimer -= dt;
      if (G.foeTimer <= 0) {
        const cur = E.currentUnit(b);
        if (cur && cur.side === 'foe') {
          applyEvents(E.runFoeTurn(b, cur));
          if (!b.result) G.busyUntil = ts + 700;
        }
      }
    }
  }
  render();
  requestAnimationFrame(update);
}

// ---------- render ----------
function render() {
  G.buttons = [];
  c.fillStyle = '#f7e8c8'; c.fillRect(0, 0, W, H);
  if (G.screen === 'title') renderTitle();
  else if (G.screen === 'campaign') renderCampaign();
  else if (G.screen === 'shop') renderShop();
  else renderBattle();
  if (G.help) renderHelp();
  if (G.paused && G.screen === 'battle') renderPause();
}
function header(title, sub) {
  c.fillStyle = '#0b4f4a'; c.fillRect(0, 0, W, 58);
  c.fillStyle = '#e23b2e'; c.fillRect(0, 58, W, 5);
  text(title, 18, 30, 26, '#fff7e0', 'left', 900);
  const titleW = c.measureText(title).width;
  if (G.screen === 'battle') {
    // Scale chips in the top HUD: the game's honest size, readable at a glance.
    let cx = 18 + titleW + 20;
    c.font = '900 12px "Segoe UI", system-ui, sans-serif';
    for (const label of ['6 CLASSES', '12 MORNINGS', '6 PESTS']) {
      const w = c.measureText(label).width + 16;
      rr(c, cx, 17, w, 25, 12); c.fillStyle = '#fff3d6'; c.fill();
      c.strokeStyle = '#f2b705'; c.lineWidth = 2; c.stroke();
      text(label, cx + w / 2, 30, 12, '#0b4f4a', 'center', 900);
      cx += w + 6;
    }
  } else if (sub) text(sub, 18 + titleW + 26, 32, 16, '#bfe8d8', 'left', 700);
  const b = G.battle;
  const score = G.totalScore + (G.screen === 'battle' && b && !G.endShown ? b.score : 0);
  // Giant SCORE pill: the number at banner size, with the live star target
  // under it (real checkEnd conditions in battle, stars earned elsewhere).
  const starLine = G.screen === 'battle' && b ? starForecast(b).label
    : `★ ${G.stars.reduce((a, s) => a + s, 0)}/36 STARS EARNED`;
  rr(c, 660, 4, 252, 50, 14); c.fillStyle = '#083f3a'; c.fill();
  c.strokeStyle = '#ffd94d'; c.lineWidth = 2.5; c.stroke();
  text(`SCORE ${score}`, 786, 21, 32, '#ffd94d', 'center', 900);
  text(starLine, 786, 44, 12.5, '#fff3d6', 'center', 900);
  text(`🪙 ${G.gold} gold`, 1058, 19, 17, '#fff7e0', 'right', 800);
  text(DIFFICULTIES[G.difficulty].name, 1058, 42, 14.5, '#bfe8d8', 'right', 800);
  button(1070, 10, 58, 38, isMuted() ? '🔇' : '🔊', () => setMuted(!isMuted()), { color: '#0e7c5b', size: 18 });
  button(1136, 10, 58, 38, '? HELP', () => { G.help = true; }, { color: '#14665e', size: 14 });
  if (G.screen === 'battle') button(1202, 10, 62, 38, '❚❚', () => { G.paused = true; }, { color: '#14665e', size: 16 });
}

function renderBattle() {
  const b = G.battle;
  header(`🌶 MIMI'S MARKET DEFENSE`, `Map ${G.mapIndex + 1}/12 · ${b.map.time}`);
  renderTurnStrip(b);
  renderForecastBanner(b);
  renderObjectiveBanner(b);
  renderBoard(b);
  renderSidePanel(b);
  renderBottomBar(b);
  if (b.result && G.endShown) renderEndOverlay(b);
}

// The sambal clock, forecast in plain sight: Heat rises +1 every round
// (engine startRound), BURST spends 6 — the banner text is engine truth.
function renderForecastBanner(b) {
  const foes = E.alive(b, 'foe').length;
  const stallsUp = b.stalls.filter((s) => s.hp > 0).length;
  const grad = c.createLinearGradient(16, 0, 1264, 0);
  grad.addColorStop(0, '#b3261e'); grad.addColorStop(0.6, '#e85d04'); grad.addColorStop(1, '#b3261e');
  // Big strip, second-largest text on screen after the objective banner:
  // the heat clock is the signature mechanic, so it reads at thumbnail size.
  rr(c, 16, 92, 1248, 38, 10); c.fillStyle = grad; c.fill();
  c.strokeStyle = b.heat >= 6 ? '#ffd94d' : '#7c1408';
  c.lineWidth = b.heat >= 6 ? 3 + Math.sin(G.t / 200) * 0.8 : 2; c.stroke();
  const main = b.heat >= 10 ? `🌶 SAMBAL HEAT ${b.heat}/10 · FULL!`
    : b.heat >= 6 ? `🌶 SAMBAL HEAT ${b.heat}/10 · BURST READY!`
    : `🌶 SAMBAL HEAT ${b.heat}/10`;
  const clock = b.heat >= 10 ? 'spend 6 on BURST (key 3)'
    : b.heat >= 6 ? '+1 next round · spend 6 (key 3)'
    : `+1 next round · BURST at 6 (${6 - b.heat} to go)`;
  text(main, 32, 111.5, 27, '#ffffff', 'left', 900);
  c.font = '900 27px "Segoe UI", system-ui, sans-serif';
  text(clock, 46 + c.measureText(main).width, 112.5, 16.5, '#ffe9c9', 'left', 900);
  text(`🐀 ${foes} pest${foes === 1 ? '' : 's'} left · 🏪 stalls ${stallsUp}/${b.stalls.length}`,
    1248, 111.5, 16.5, '#ffe9c9', 'right', 900);
}

// Giant objective banner directly above the board — live counts, readable
// at contact-sheet size: what must be defended and what must be routed.
function renderObjectiveBanner(b) {
  const foes = E.alive(b, 'foe').length;
  const stallsUp = b.stalls.filter((s) => s.hp > 0).length;
  const grad = c.createLinearGradient(16, 0, 1264, 0);
  grad.addColorStop(0, '#0b4f4a'); grad.addColorStop(0.55, '#0e7c5b'); grad.addColorStop(1, '#0b4f4a');
  rr(c, 16, 133, 1248, 40, 10); c.fillStyle = grad; c.fill();
  c.strokeStyle = '#ffd94d'; c.lineWidth = 2.5; c.stroke();
  const headline = b.map.objective.startsWith('Defend')
    ? `🎯 DEFEND ${stallsUp} STALLS · ROUT ${foes} PESTS`
    : b.map.objective.startsWith('Defeat')
      ? `🎯 DEFEAT RAJA TIKUS · ${foes} PESTS LEFT`
      : `🎯 ROUT ${foes} PESTS · SAVE THE MARKET`;
  text(headline, 640, 153.5, 30, '#ffffff', 'center', 900);
  // Campaign progress chip: live map number + star target, left of the headline.
  const chip = starForecast(b).chip;
  c.font = '900 15px "Segoe UI", system-ui, sans-serif';
  const chipW = c.measureText(chip).width + 28;
  rr(c, 24, 139, chipW, 29, 14); c.fillStyle = '#fff3d6'; c.fill();
  c.strokeStyle = '#ffd94d'; c.lineWidth = 2.5; c.stroke();
  text(chip, 24 + chipW / 2, 154, 15, '#0b4f4a', 'center', 900);
  text(b.map.name.toUpperCase(), 1244, 153.5, 15, '#ffd94d', 'right', 900);
}

function renderTurnStrip(b) {
  panel(16, 62, 1248, 27, '#fff3d6');
  text('TURN ORDER', 28, 76, 15, '#8a4d08', 'left', 900);
  const cur = E.currentUnit(b);
  let x = 150;
  for (const uid of b.queue) {
    const u = b.units.find((v) => v.uid === uid);
    if (!u) continue;
    const isCur = cur && u.uid === cur.uid;
    const dead = u.hp <= 0;
    const w = isCur ? 118 : 82;
    if (x + w > 1130) break;
    rr(c, x, 64, w, 23, 11);
    c.fillStyle = dead ? '#d8cdb4' : isCur ? '#ffd94d' : u.side === 'ally' ? '#d9f2e2' : '#fbe0dc';
    c.fill();
    c.strokeStyle = isCur ? '#b8860b' : u.side === 'ally' ? '#0e7c5b' : '#b3261e';
    c.lineWidth = isCur ? 3 : 2; c.stroke();
    circle(c, x + 15, 75.5, 9, dead ? '#a89a7d' : u.color);
    text(({rat:'Rat',crow:'Crow',monkey:'Monkey',boar:'Boar',snake:'Snake',boss:'RAJA'}[u.classId] || u.name.split(' ').pop()), x + 29, 76, isCur ? 15 : 13, dead ? '#8a7d63' : '#2b1c08', 'left', 800);
    if (u.done && !dead) text('✓', x + w - 12, 76, 15, '#0e7c5b', 'center', 900);
    if (dead) text('KO', x + w - 14, 76, 12, '#8a7d63', 'center', 900);
    x += w + 6;
  }
  rr(c, 1140, 64, 112, 23, 11); c.fillStyle = '#0b4f4a'; c.fill();
  text(`ROUND ${b.round}`, 1196, 76, 16, '#ffd94d', 'center', 900);
}

function renderBoard(b) {
  const cur = E.currentUnit(b);
  const playerTurn = cur && cur.side === 'ally' && !b.result;
  const reach = playerTurn && !G.moved && G.mode === 'move' ? E.reachableTiles(b, cur) : new Map();
  const rangeTiles = playerTurn && !G.acted ? E.attackTiles(b, cur) : [];
  // tiles: floor first, market-depth backdrop, then terrain on top
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    c.fillStyle = (x + y) % 2 ? '#f2d49b' : '#f9e7bd';
    c.fillRect(BX + x * TW, BY + y * TH, TW, TH);
  }
  drawMarketDepth();
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const px = BX + x * TW, py = BY + y * TH;
    const ch = b.terrain[y][x];
    if (ch !== '.') {
      const stall = b.stalls.find((s) => s.x === x && s.y === y);
      drawTerrainTile(c, ch, px, py, TW, TH, stall);
      const label = { S: 'STALL·COVER', C: 'CART·PUSH', R: 'ROOF +1', K: 'CRATES', P: 'SPICE', '~': 'DRAIN' }[ch]; // H gets its own pulsing +3 DMG hazard label below
      if (label) {
        rr(c, px + TW / 2 - 34, py + TH - 17, 68, 14, 7);
        c.fillStyle = 'rgba(43,28,8,0.72)'; c.fill();
        text(label, px + TW / 2, py + TH - 9.5, 10.5, '#fff3d6', 'center', 900);
      }
    }
  }
  // move overlay (transparent blue) + attack range (red dashed outline only)
  for (const k of reach.keys()) {
    const [x, y] = k.split(',').map(Number);
    c.fillStyle = 'rgba(29,127,184,0.34)';
    c.fillRect(BX + x * TW + 2, BY + y * TH + 2, TW - 4, TH - 4);
    circle(c, tileCX(x), tileCY(y), 6, 'rgba(11,61,92,0.75)'); c.strokeStyle='rgba(11,61,92,0.8)'; c.lineWidth=2; c.strokeRect(BX+x*TW+3,BY+y*TH+3,TW-6,TH-6);
  }
  c.strokeStyle = 'rgba(179,38,30,0.85)'; c.lineWidth = 3; c.setLineDash([8, 6]);
  for (const t of rangeTiles) c.strokeRect(BX + t.x * TW + 4, BY + t.y * TH + 4, TW - 8, TH - 8);
  c.setLineDash([]);
  // Nearest pest's attack range: transparent red fill + dashed border, low
  // alpha so terrain and units stay readable, labelled on a free tile.
  const foeRange = nearestFoeRange(b);
  if (foeRange) {
    for (const t of foeRange.tiles) {
      c.fillStyle = 'rgba(220,38,38,0.20)';
      c.fillRect(BX + t.x * TW + 2, BY + t.y * TH + 2, TW - 4, TH - 4);
    }
    c.strokeStyle = 'rgba(179,38,30,0.95)'; c.lineWidth = 3; c.setLineDash([9, 6]);
    for (const t of foeRange.tiles) c.strokeRect(BX + t.x * TW + 6, BY + t.y * TH + 6, TW - 12, TH - 12);
    c.setLineDash([]);
    // The label pill itself draws last (drawFoeRangeLabel) so big figures
    // like the boss never cover the legend text.
  }
  // sambal spill hazards pulse orange with the real damage value (+3, engine truth)
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    if (b.terrain[y][x] !== 'H') continue;
    const px = BX + x * TW, py = BY + y * TH;
    const pulse = 0.5 + 0.5 * Math.sin(G.t / 240 + x * 1.3 + y);
    c.fillStyle = `rgba(255,106,0,${0.20 + pulse * 0.22})`;
    c.fillRect(px + 2, py + 2, TW - 4, TH - 4);
    c.strokeStyle = `rgba(232,93,4,${0.65 + pulse * 0.35})`;
    c.lineWidth = 3 + pulse * 2.5;
    c.strokeRect(px + 3.5, py + 3.5, TW - 7, TH - 7);
    rr(c, px + TW / 2 - 39, py + TH - 23, 78, 20, 10);
    c.fillStyle = '#e85d04'; c.fill();
    c.strokeStyle = '#fffaf0'; c.lineWidth = 2; c.stroke();
    text('🌶 +3 DMG', px + TW / 2, py + TH - 12.5, 13.5, '#ffffff', 'center', 900);
  }
  // grid lines on top, always readable
  c.strokeStyle = 'rgba(101,67,20,0.45)'; c.lineWidth = 1.5;
  for (let x = 0; x <= GRID_W; x++) { c.beginPath(); c.moveTo(BX + x * TW, BY); c.lineTo(BX + x * TW, BY + GRID_H * TH); c.stroke(); }
  for (let y = 0; y <= GRID_H; y++) { c.beginPath(); c.moveTo(BX, BY + y * TH); c.lineTo(BX + GRID_W * TW, BY + y * TH); c.stroke(); }
  rr(c, BX - 3, BY - 3, GRID_W * TW + 6, GRID_H * TH + 6, 8);
  c.strokeStyle = '#6d3f12'; c.lineWidth = 4; c.stroke();
  // enemy intent target lines under units: red dashes to the threatened stall / ally
  if (!b.result) {
    for (const u of E.alive(b, 'foe')) {
      const intent = E.foeIntent(b, u);
      const dest = intent.kind === 'stall' && intent.stall ? intent.stall
        : intent.kind === 'attack' && intent.target ? intent.target : null;
      if (!dest) continue;
      const x1 = tileCX(u.x), y1 = tileCY(u.y) - 6;
      const x2 = tileCX(dest.x), y2 = tileCY(dest.y) - 6;
      c.save();
      c.strokeStyle = 'rgba(179,38,30,0.85)'; c.lineWidth = 3.5; c.setLineDash([7, 6]);
      c.shadowColor = 'rgba(179,38,30,0.8)'; c.shadowBlur = 6;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
      c.setLineDash([]); c.shadowBlur = 0;
      // arrowhead + pulsing reticle on the threatened tile
      const ang = Math.atan2(y2 - y1, x2 - x1);
      c.beginPath();
      c.moveTo(x2 - Math.cos(ang) * 16, y2 - Math.sin(ang) * 16);
      c.lineTo(x2 - Math.cos(ang - 0.45) * 30, y2 - Math.sin(ang - 0.45) * 30);
      c.lineTo(x2 - Math.cos(ang + 0.45) * 30, y2 - Math.sin(ang + 0.45) * 30);
      c.closePath(); c.fillStyle = '#b3261e'; c.fill();
      const pulse = 30 + Math.sin(G.t / 220) * 4;
      c.beginPath(); c.arc(x2, y2 + 6, pulse, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(179,38,30,0.75)'; c.lineWidth = 3; c.setLineDash([6, 5]); c.stroke(); c.setLineDash([]);
      circle(c, x2 + 26, y2 - 24, 11, '#b3261e');
      text('!', x2 + 26, y2 - 23.5, 15, '#ffffff', 'center', 900);
      c.restore();
    }
  }
  // level-star halo behind the figures, so labels and HP bars stay on top
  drawStarBurst(b);
  // units
  const sorted = E.alive(b).slice().sort((p, q) => p.y - q.y);
  for (const u of sorted) {
    const cx = tileCX(u.x), cy = tileCY(u.y);
    if (cur && u.uid === cur.uid) {
      const pulse = 3 + Math.sin(G.t / 180) * 1.6;
      c.beginPath(); c.ellipse(cx, cy + 30, 34, 12, 0, 0, Math.PI * 2);
      c.strokeStyle = '#f2b705'; c.lineWidth = pulse; c.stroke();
      text('▼', cx, cy - 68, 19, '#f2b705', 'center', 900);
    }
    if (G.target && u.uid === G.target.uid) {
      c.beginPath(); c.arc(cx, cy - 4, u.classId === 'boss' ? 60 : 40, 0, Math.PI * 2);
      c.strokeStyle = '#b3261e'; c.lineWidth = 3.5; c.setLineDash([7, 5]); c.stroke(); c.setLineDash([]);
    }
    c.save();
    if (u.done && (!cur || u.uid !== cur.uid)) c.globalAlpha = 0.62;
    const pose = u.classId === 'mimi' && cur && u.uid === cur.uid && G.target ? 'attack' : null;
    drawUnitFigure(c, u, cx, cy, u.classId === 'boss' ? 124 : u.classId === 'boar' ? 94 : 84, G.t, pose);
    c.restore();
    // facing arrow
    const fa = { E: [30, 0], W: [-30, 0], N: [0, -34], S: [0, 34] }[u.facing];
    text({ E: '▶', W: '◀', N: '▲', S: '▼' }[u.facing], cx + fa[0], cy + fa[1] + 8, 13, u.side === 'ally' ? '#0e7c5b' : '#b3261e', 'center', 900);
    // HP bar with the exact numbers on it
    const hpW = u.classId === 'boss' ? 92 : 66, hpY = cy - (u.classId === 'boss' ? 90 : 56);
    bar(cx - hpW / 2, hpY, hpW, 14, u.hp / u.maxHp, u.side === 'ally' ? '#2e9e6b' : '#e23b2e', 'rgba(43,28,8,0.6)');
    c.strokeStyle = 'rgba(255,250,240,0.85)'; c.lineWidth = 1.2;
    rr(c, cx - hpW / 2, hpY, hpW, 14, 7); c.stroke();
    text(`${u.hp}/${u.maxHp}`, cx, hpY + 7.5, 11.5, '#ffffff', 'center', 900);
    if (u.shield > 0) text(`🛡${u.shield}`, cx + 38, cy - 50, 12, '#1d7fb8', 'left', 900);
    if (u.slow > 0) text('🐌', cx - 44, cy - 50, 13, '#14532d', 'center');
    // class badge: colour disc + class glyph, top-left of the figure
    circle(c, cx - 33, cy - 28, 13, u.color);
    c.beginPath(); c.arc(cx - 33, cy - 28, 13, 0, Math.PI * 2);
    c.strokeStyle = '#fffaf0'; c.lineWidth = 2.5; c.stroke();
    c.strokeStyle = u.side === 'ally' ? '#0e7c5b' : '#b3261e'; c.lineWidth = 1.4;
    c.beginPath(); c.arc(cx - 33, cy - 28, 14.6, 0, Math.PI * 2); c.stroke();
    text(CLASS_BADGE[u.classId] || '★', cx - 33, cy - 27, 14, '#ffffff', 'center', 900);
    // foe intent bubble — big enough to read at contact-sheet size
    if (u.side === 'foe' && u.classId !== 'boss' && !b.result && !(G.target && u.uid === G.target.uid)) { // preview target shows giant HP instead
      const intent = E.foeIntent(b, u);
      const label = intent.label;
      c.font = '900 13.5px "Segoe UI", system-ui, sans-serif';
      const w = c.measureText(label).width + 22;
      const top = Math.max(BY + 3, cy - (u.classId === 'boss' ? 122 : 88));
      c.save();
      c.shadowColor = 'rgba(43,28,8,0.45)'; c.shadowBlur = 5; c.shadowOffsetY = 2;
      rr(c, cx - w / 2, top, w, 24, 12);
      c.fillStyle = intent.kind === 'attack' || intent.kind === 'stall' ? '#b3261e' : 'rgba(43,28,8,0.85)';
      c.fill();
      c.restore();
      rr(c, cx - w / 2, top, w, 24, 12);
      c.strokeStyle = '#fffaf0'; c.lineWidth = 2; c.stroke();
      // little tail pointing at the foe
      c.beginPath();
      c.moveTo(cx - 6, top + 23); c.lineTo(cx + 6, top + 23); c.lineTo(cx, top + 31);
      c.closePath();
      c.fillStyle = intent.kind === 'attack' || intent.kind === 'stall' ? '#b3261e' : 'rgba(43,28,8,0.85)';
      c.fill();
      text(label, cx, top + 12.5, 13.5, '#ffffff', 'center', 900);
    }
  }
  // glowing chain arcs over the figures: chained allies link to the attacker,
  // and the attacker arcs into the previewed target
  for (const l of G.lines) {
    drawChainArc(l.x1, l.y1 - 8, l.x2, l.y2 - 8, G.t, clamp(l.ttl / 900, 0, 1));
  }
  if (G.target && cur && cur.side === 'ally' && G.mode === 'move') {
    for (const ally of E.chainAllies(b, cur)) {
      drawChainArc(tileCX(ally.x), tileCY(ally.y) - 8, tileCX(cur.x), tileCY(cur.y) - 8, G.t, 0.95);
    }
    drawChainArc(tileCX(cur.x), tileCY(cur.y) - 8, tileCX(G.target.x), tileCY(G.target.y) - 8, G.t, 1, 1.35);
  }
  drawMorningWeather();
  drawStarBurst(b, true); // front stars only; ring already drawn behind figures
  // name labels + level stars last, so neighbours never cover them
  for (const u of sorted) {
    const cx = tileCX(u.x), cy = tileCY(u.y);
    const label = ({ rat: 'RAT', crow: 'CROW', monkey: 'MONKEY', boar: 'BOAR', snake: 'SNAKE', boss: 'RAJA TIKUS' }[u.classId] || u.name.toUpperCase());
    const stars = '★'.repeat(unitLevel(b, u));
    c.font = '900 11.5px "Segoe UI", system-ui, sans-serif';
    const w = Math.max(68, c.measureText(label).width + c.measureText(stars).width + 18);
    const ly = cy + (u.classId === 'boss' ? 46 : 32);
    rr(c, cx - w / 2, ly, w, 17, 8); c.fillStyle = 'rgba(255,250,240,0.94)'; c.fill();
    c.strokeStyle = u.side === 'ally' ? 'rgba(14,124,91,0.65)' : 'rgba(179,38,30,0.65)'; c.lineWidth = 1.3; c.stroke();
    const labelW = c.measureText(label).width;
    text(label, cx - c.measureText(stars).width / 2 - 2, ly + 8.5, 11.5, '#2b1c08', 'center', 900);
    text(stars, cx + labelW / 2 + 3, ly + 8.5, 11, u.side === 'ally' ? '#e8a00c' : '#b3261e', 'left', 900);
  }
  // cursor brackets
  const cxp = BX + G.cursor.x * TW, cyp = BY + G.cursor.y * TH;
  c.strokeStyle = '#ffffff'; c.lineWidth = 3.5;
  for (const [dx, dy, sx, sy] of [[2, 2, 1, 1], [TW - 2, 2, -1, 1], [2, TH - 2, 1, -1], [TW - 2, TH - 2, -1, -1]]) {
    c.beginPath(); c.moveTo(cxp + dx + sx * 14, cyp + dy); c.lineTo(cxp + dx, cyp + dy); c.lineTo(cxp + dx, cyp + dy + sy * 14); c.stroke();
  }
  // particles + floaters
  for (const p of G.particles) { c.globalAlpha = clamp(p.ttl / 600, 0, 1); circle(c, p.x, p.y, p.r, p.color); }
  c.globalAlpha = 1;
  for (const f of G.floaters) {
    c.globalAlpha = clamp(f.ttl / 700, 0, 1);
    c.font = `900 ${f.size}px "Segoe UI", system-ui, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 4; c.strokeStyle = 'rgba(255,250,240,0.9)';
    c.strokeText(f.str, f.x, f.y);
    c.fillStyle = f.color; c.fillText(f.str, f.x, f.y);
  }
  c.globalAlpha = 1;
  drawKoBanner();
  drawPreviewCallouts(b, cur);
  drawFoeRangeLabel(b, cur);
}

// Legend pill for the enemy-range overlay, drawn last: a free overlay tile
// farthest from the pest, nearest the active unit, same row preferred.
function drawFoeRangeLabel(b, cur) {
  const foeRange = nearestFoeRange(b);
  if (!foeRange) return;
  const free = foeRange.tiles.filter((t) => !E.unitAt(b, t.x, t.y))
    .sort((p, q) => E.dist(foeRange.foe, q) - E.dist(foeRange.foe, p)
      || (cur ? E.dist(cur, p) - E.dist(cur, q) : 0)
      || Math.abs(p.y - foeRange.foe.y) - Math.abs(q.y - foeRange.foe.y) || p.x - q.x)[0]
    || foeRange.tiles[0];
  if (!free) return;
  c.font = '900 12.5px "Segoe UI", system-ui, sans-serif';
  const w = c.measureText(foeRange.label).width + 20;
  const lx = clamp(tileCX(free.x) - w / 2, BX + 3, BX + GRID_W * TW - w - 3);
  const ly = BY + free.y * TH + TH - 25;
  rr(c, lx, ly, w, 22, 11); c.fillStyle = 'rgba(179,38,30,0.94)'; c.fill();
  c.strokeStyle = '#fffaf0'; c.lineWidth = 2; c.stroke();
  text(foeRange.label, lx + w / 2, ly + 11.5, 12.5, '#ffffff', 'center', 900);
}

// Level-star burst: a ring of gold stars around the unit whose level just
// rose (maps 5/9 in play; frozen on Mimi in the cover shot, tied to the
// Lv1 ★ her name label and side panel already show). Fixed angles when
// still, so the cover capture is deterministic.
function drawStarBurst(b, frontStars = false) {
  const fx = G.starFx;
  if (!fx) return;
  const u = b.units.find((v) => v.uid === fx.uid && v.hp > 0);
  if (!u) return;
  const cx = tileCX(u.x), cy = tileCY(u.y) - 6;
  const spin = fx.still ? 0 : G.t / 700;
  const alpha = fx.still ? 1 : clamp(fx.ttl / 600, 0, 1);
  c.save();
  c.globalAlpha = alpha;
  if (!frontStars) {
    c.beginPath(); c.ellipse(cx, cy, 64, 46, 0, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(242,183,5,0.85)'; c.lineWidth = 2.5; c.setLineDash([7, 6]); c.stroke();
    c.setLineDash([]);
  }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i < 10; i++) {
    const a = spin + (i / 10) * Math.PI * 2;
    // Front layer skips near-vertical stars: they would cover HP bars above
    // and name labels below; side/diagonal stars carry the burst.
    if (frontStars && Math.abs(Math.sin(a)) > 0.85) continue;
    if (!frontStars && Math.abs(Math.sin(a)) <= 0.85) continue;
    const rx = i % 2 ? 56 : 66, ry = i % 2 ? 40 : 48;
    const px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * ry;
    const size = i % 2 ? 19 : 25;
    c.font = `900 ${size}px "Segoe UI", system-ui, sans-serif`;
    c.lineWidth = 3.5; c.strokeStyle = 'rgba(255,250,240,0.95)';
    c.strokeText('★', px, py);
    c.fillStyle = '#f2b705'; c.fillText('★', px, py);
  }
  c.restore();
}

// Preview callouts, drawn last so nothing covers them: a giant HP number
// above the preview-targeted pest, and Mimi's speech bubble while a chain
// strike is being previewed (target + at least one chained ally).
function drawPreviewCallouts(b, cur) {
  if (!G.target || !cur || cur.side !== 'ally' || b.result) return;
  const t = G.target;
  if (t.side === 'foe' && t.hp > 0) {
    const cx = tileCX(t.x), cy = tileCY(t.y);
    const label = `HP ${t.hp}`;
    c.font = '900 31px "Segoe UI", system-ui, sans-serif';
    const w = c.measureText(label).width + 34, h = 40;
    const px = clamp(cx - w / 2 - (t.classId === 'boss' ? 36 : 0), BX + 2, BX + GRID_W * TW - w - 2); // boss pill shifted clear of the BURST floater
    const py = Math.max(BY + 2, cy - (t.classId === 'boss' ? 138 : 102));
    c.save();
    c.shadowColor = 'rgba(43,28,8,0.5)'; c.shadowBlur = 7; c.shadowOffsetY = 3;
    rr(c, px, py, w, h, 14); c.fillStyle = '#b3261e'; c.fill();
    c.restore();
    rr(c, px, py, w, h, 14); c.strokeStyle = '#fffaf0'; c.lineWidth = 3.5; c.stroke();
    c.beginPath(); // tail down to the targeted pest
    c.moveTo(cx - 9, py + h - 2); c.lineTo(cx + 9, py + h - 2); c.lineTo(cx, py + h + 12);
    c.closePath(); c.fillStyle = '#b3261e'; c.fill();
    text(label, px + w / 2, py + h / 2 + 1, 31, '#ffffff', 'center', 900);
  }
  if (G.mode !== 'move' || !E.chainAllies(b, cur).length) return;
  const mimi = b.units.find((u) => u.classId === 'mimi' && u.hp > 0);
  if (!mimi) return;
  const mx = tileCX(mimi.x), my = tileCY(mimi.y);
  const label = 'Chain them!';
  c.font = '900 19px "Segoe UI", system-ui, sans-serif';
  const w = c.measureText(label).width + 30, h = 34;
  // bubble in the open lane beside Mimi (west, or east near the left edge)
  const bx = clamp(mx < 280 ? mx + 86 : mx - 86 - w, BX + 4, BX + GRID_W * TW - w - 4);
  const by = clamp(my - h / 2, BY + 4, BY + GRID_H * TH - h - 4);
  c.save();
  c.shadowColor = 'rgba(43,28,8,0.45)'; c.shadowBlur = 6; c.shadowOffsetY = 3;
  rr(c, bx, by, w, h, 16); c.fillStyle = '#fffaf0'; c.fill();
  c.restore();
  rr(c, bx, by, w, h, 16); c.strokeStyle = '#e85d04'; c.lineWidth = 3; c.stroke();
  const tailX = mx < 280 ? bx + 4 : bx + w - 4;
  c.beginPath(); // tail pointing at Mimi
  c.moveTo(tailX, by + h / 2 - 8); c.lineTo(tailX, by + h / 2 + 8);
  c.lineTo(mx + (mx < 280 ? -24 : 24), my - 16);
  c.closePath(); c.fillStyle = '#fffaf0'; c.fill();
  c.strokeStyle = '#e85d04'; c.lineWidth = 2.5; c.stroke();
  text(label, bx + w / 2, by + h / 2 + 1, 19, '#b3261e', 'center', 900);
}

// Next-enemy forecast: the next two pests in turn order and exactly whom/what
// each one intends to hit — read live from foeIntent, never invented.
function nextFoeForecast(b) {
  const short = { rat: 'Rat', crow: 'Crow', monkey: 'Monkey', boar: 'Boar', snake: 'Snake', boss: 'RAJA TIKUS' };
  const out = [];
  for (let i = b.turnIdx + 1; i < b.queue.length && out.length < 2; i++) {
    const u = b.units.find((v) => v.uid === b.queue[i]);
    if (!u || u.hp <= 0 || u.side !== 'foe') continue;
    const intent = E.foeIntent(b, u);
    let dest = '…';
    if (intent.kind === 'attack') dest = `${intent.target.name} -${intent.dmg}`;
    else if (intent.kind === 'stall') dest = `Stall ${b.stalls.indexOf(intent.stall) + 1} -${u.dmg}`;
    else if (intent.kind === 'move') dest = intent.target.name;
    out.push(`${short[u.classId] || u.name} → ${dest}`);
  }
  return out;
}

// Campaign mini-map: all 12 mornings, stars earned, current morning ringed,
// locked mornings grey — straight from G.stars / G.unlocked / G.mapIndex.
function renderCampaignMiniMap(x, y, w) {
  const totalStars = G.stars.reduce((a, s) => a + s, 0);
  panel(x, y, w, 58, '#fdf6e3');
  text(`CAMPAIGN · Map ${G.mapIndex + 1}/12 · ${G.battle ? G.battle.map.time : ''}`, x + 12, y + 11, 13, '#0b4f4a', 'left', 900);
  text(`★ ${totalStars}/36`, x + w - 12, y + 11, 13, '#b8860b', 'right', 900);
  // winding path through the 12 nodes (6 across, snake back)
  const pos = MAPS.map((m, i) => {
    const col = i % 6, row = Math.floor(i / 6);
    return { x: x + 30 + (row === 0 ? col : 5 - col) * ((w - 60) / 5), y: y + (row === 0 ? 29 : 48) };
  });
  c.strokeStyle = 'rgba(138,77,8,0.5)'; c.lineWidth = 3; c.setLineDash([5, 4]);
  c.beginPath();
  pos.forEach((p, i) => { if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); });
  c.stroke(); c.setLineDash([]);
  MAPS.forEach((m, i) => {
    const p = pos[i];
    const locked = i >= G.unlocked, current = i === G.mapIndex, boss = i === 11;
    circle(c, p.x, p.y, 9.5, locked ? '#cfc4ae' : boss ? '#7c3aed' : G.stars[i] ? '#0e7c5b' : '#fffaf0');
    c.beginPath(); c.arc(p.x, p.y, 9.5, 0, Math.PI * 2);
    c.strokeStyle = current ? '#e85d04' : locked ? '#a89a7d' : '#0b4f4a';
    c.lineWidth = current ? 3.5 : 1.6; c.stroke();
    text(boss && !locked ? '👑' : `${i + 1}`, p.x, p.y + 0.5, boss && !locked ? 10 : 10.5,
      locked ? '#8a7d63' : G.stars[i] || boss ? '#ffffff' : '#0b4f4a', 'center', 900);
    if (G.stars[i]) text('★'.repeat(G.stars[i]), p.x + 12, p.y + 0.5, 9.5, '#e8a00c', 'left', 900);
    if (current) text('▼', p.x, p.y - 15, 10, '#e85d04', 'center', 900);
  });
}

// Big KO! banner with a starburst — pops on a kill, frozen in the cover shot.
function drawKoBanner() {
  const k = G.koBanner;
  if (!k) return;
  const pop = k.still ? 1 : clamp((1600 - k.ttl) / 160, 0, 1);
  const scale = 0.6 + 0.4 * pop;
  c.save();
  c.translate(k.x, k.y); c.scale(scale, scale);
  c.globalAlpha = k.still ? 1 : clamp(k.ttl / 500, 0, 1);
  // starburst rays behind the pill
  c.fillStyle = 'rgba(255,183,3,0.85)';
  c.beginPath();
  const rays = 12, R1 = 86, R2 = 58;
  for (let i = 0; i < rays * 2; i++) {
    const a = (i / (rays * 2)) * Math.PI * 2 + G.t / 900;
    const r = i % 2 ? R2 : R1;
    const px = Math.cos(a) * r, py = Math.sin(a) * r * 0.52;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath(); c.fill();
  c.strokeStyle = '#e85d04'; c.lineWidth = 3; c.stroke();
  const grad = c.createLinearGradient(-70, 0, 70, 0);
  grad.addColorStop(0, '#b3261e'); grad.addColorStop(0.55, '#e23b2e'); grad.addColorStop(1, '#e85d04');
  rr(c, -72, -27, 144, 54, 16); c.fillStyle = grad; c.fill();
  c.strokeStyle = '#fffaf0'; c.lineWidth = 4; c.stroke();
  text(k.str, 0, 2, k.str.length > 4 ? 30 : 40, '#ffffff', 'center', 900);
  c.restore();
}

function renderSidePanel(b) {
  const cur = E.currentUnit(b);
  const boardH = GRID_H * TH;
  panel(PX, BY, PW, boardH);
  let y = BY + 8;
  const foesLeft = E.alive(b, 'foe').length;
  // objective lives in the giant banner above the board + the bottom bar
  // next-enemy forecast strip: two pests ahead in turn order, real intents
  const next = nextFoeForecast(b);
  rr(c, PX + 12, y, PW - 24, 29, 9);
  const ngrad = c.createLinearGradient(PX, 0, PX + PW, 0);
  ngrad.addColorStop(0, '#7c1408'); ngrad.addColorStop(1, '#b3261e');
  c.fillStyle = ngrad; c.fill();
  c.strokeStyle = '#ffd94d'; c.lineWidth = 1.6; c.stroke();
  text(next.length ? `⏭ NEXT: ${next.join('  ·  ')}` : '⏭ NEXT: no pests left — finish it!',
    PX + 24, y + 15, 14.5, '#ffffff', 'left', 900);
  y += 35;
  const show = cur;
  if (show) {
    panel(PX + 12, y, PW - 24, 56, show.side === 'ally' ? '#eaf7ee' : '#fdecea', show.side === 'ally' ? '#0e7c5b' : '#b3261e');
    drawUnitFigure(c, show, PX + 46, y + 30, show.classId === 'boss' ? 72 : 56, G.t,
      show.classId === 'mimi' && G.target ? 'attack' : null);
    text(show.name, PX + 84, y + 14, 20, '#2b1c08', 'left', 900);
    text(`MV${show.move} RNG${E.effectiveRange(b, show)} DMG${show.dmg} SPD${show.speed}`,
      PX + PW - 24, y + 14, 13, '#6d4c1a', 'right', 800);
    text(`${show.role} · ${show.glyph} · Lv${unitLevel(b, show)} ${'★'.repeat(unitLevel(b, show))}`, PX + 84, y + 32, 13.5, '#6d4c1a', 'left', 800);
    bar(PX + 84, y + 42, 160, 11, show.hp / show.maxHp, show.side === 'ally' ? '#2e9e6b' : '#e23b2e');
    text(`HP ${show.hp}/${show.maxHp}${show.shield ? ' +' + show.shield + '🛡' : ''}`, PX + 252, y + 48, 13.5, '#2b1c08', 'left', 900);
  }
  y += 62;
  const giantRow = (cols) => {
    cols.forEach(([num, label, color], i) => {
      const cx = PX + 24 + i * 118 + 52;
      if (i > 0) { c.strokeStyle = 'rgba(179,38,30,0.35)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(PX + 24 + i * 118 - 7, y + 30); c.lineTo(PX + 24 + i * 118 - 7, y + 84); c.stroke(); }
      text(num, cx, y + 54, num.length >= 4 ? 36 : 44, color, 'center', 900);
      text(label, cx, y + 84, 12.5, '#6d4c1a', 'center', 900);
    });
  };
  panel(PX + 12, y, PW - 24, 148, '#fff3d6', '#e85d04');
  c.lineWidth = 3; rr(c, PX + 12, y, PW - 24, 148, 12); c.strokeStyle = '#e85d04'; c.stroke();
  if (G.target && cur && cur.side === 'ally' && G.target.side === 'foe') {
    const t = G.target;
    if (G.mode === 'burst') {
      const victims = E.alive(b, 'foe').filter((f) => E.dist(f, t) <= 2);
      text(`🌶 SAMBAL BURST → ${t.name}`, PX + 24, y + 16, 16, '#b3261e', 'left', 900);
      giantRow([['5', 'DMG EACH', '#b3261e'], [`${victims.length}`, 'PESTS BURN', '#e85d04'], ['100%', 'NO MISS', '#0e7c5b']]);
      text(`spend 6 Heat → 5 dmg, every pest within 2`, PX + 24, y + 104, 14.5, '#6d4c1a', 'left', 800);
      text(`Heat ${b.heat}/10 → ${b.heat - 6}/10 · rises +1 next round`, PX + 24, y + 122, 14.5, '#b3261e', 'left', 900);
      text('Click target again / ENTER to unleash!', PX + 24, y + 139, 14, '#b3261e', 'left', 900);
    } else if (G.mode === 'ability') {
      const cls = CLASSES.find((k) => k.id === cur.classId);
      text(`★ ${cls.ability.toUpperCase()} → ${t.name} HP ${t.hp}/${t.maxHp}`, PX + 24, y + 16, 15.5, '#b3261e', 'left', 900);
      text(cls.abilityDesc, PX + 24, y + 48, 16.5, '#2b1c08', 'left', 800);
      const adj = E.chainAllies(b, cur);
      text(adj.length ? `🔗 ${adj.length} allies adjacent — CHAIN +${adj.length * (2 + (b.gear.has('banner') ? 1 : 0))} dmg on attacks`
        : '🔗 Stand beside allies: CHAIN +2 dmg each.', PX + 24, y + 84, 14, '#e85d04', 'left', 900);
      text(`🌶 Heat ${b.heat}/10 — rises +1 next round`, PX + 24, y + 110, 14.5, '#6d4c1a', 'left', 800);
      text('Click target again / ENTER to use!', PX + 24, y + 134, 15, '#b3261e', 'left', 900);
    } else if (E.canAttack(b, cur, t)) {
      const fc = E.forecastAttack(b, cur, t);
      text(`⚔ ${cur.name} → ${t.name}  HP ${t.hp}/${t.maxHp}${t.shield ? ' +' + t.shield + '🛡' : ''}`,
        PX + 24, y + 16, 16, '#b3261e', 'left', 900);
      giantRow([[`${fc.total}`, 'DMG', '#b3261e'], [`${fc.hit}%`, 'HIT', fc.hit >= 80 ? '#0e7c5b' : '#e85d04'],
        [`${fc.koChance}%`, 'KO CHANCE', fc.kill ? '#b3261e' : '#8a7d63']]);
      const shortMath = fc.dmgMath.replace('FLANK +', 'FLANK ').replace('BACK +', 'BACK ')
        .replace('morale high +', 'morale ').replace('=+', '=').replace(/^base /, '');
      text(`${shortMath} = ${fc.total}${fc.kill ? ' → KO!' : ` → ${t.hp + t.shield - fc.total} HP left`}`,
        PX + 24, y + 104, 13.5, '#6d4c1a', 'left', 800);
      text(`hit: ${fc.hitMath} = ${fc.hit}%`, PX + 24, y + 122, 14.5, '#2b1c08', 'left', 800);
      text(`miss: ${fc.missReason} (${100 - fc.hit}%) · click = ATTACK!`,
        PX + 24, y + 139, 13.5, '#b3261e', 'left', 900);
    } else {
      text(`⚔ OUT OF RANGE — ${t.name} HP ${t.hp}/${t.maxHp}`, PX + 24, y + 16, 16, '#b3261e', 'left', 900);
      giantRow([[`${t.dmg}`, 'FOE DMG', '#b3261e'], [`${t.move}`, 'FOE MOVE', '#e85d04'], [`${E.dist(cur, t)}`, 'TILES AWAY', '#0b4f4a']]);
      text(`Your range ${E.effectiveRange(b, cur)}${E.dist(cur, t) > 1 && !E.hasLineOfSight(b, cur, t) ? ' · line blocked by stall/cart!' : ''} — move into the red dashed range.`,
        PX + 24, y + 110, 14, '#6d4c1a', 'left', 800);
      text('Blue tiles = move · red dashed = attack range.', PX + 24, y + 134, 14, '#b3261e', 'left', 900);
    }
  } else if (cur && cur.side === 'ally') {
    const cls = CLASSES.find((k) => k.id === cur.classId);
    text(G.mode === 'ability' ? `★ ${cls.ability.toUpperCase()}: pick a pest` : G.mode === 'burst' ? '🌶 SAMBAL BURST: pick a pest' : `${cur.name}'S TURN — pick a move`,
      PX + 24, y + 16, 16, '#b3261e', 'left', 900);
    giantRow([[`${cur.dmg}`, 'DMG', '#b3261e'], [`${cur.move}`, 'MOVE', '#1d7fb8'], [`${E.effectiveRange(b, cur)}`, 'RANGE', '#0e7c5b']]);
    text(G.acted ? 'Action spent — move, then END TURN.' : G.moved ? 'Moved ✓ — now attack / ability / burst.' : 'Blue tiles = move · red dashed = range · click pest = forecast.',
      PX + 24, y + 104, 14, '#2b1c08', 'left', 800);
    text(`★ ${cls.ability}: ${cls.abilityDesc}`, PX + 24, y + 122, 13.5, '#6d4c1a', 'left', 700);
    const adj = E.chainAllies(b, cur);
    text(adj.length ? `🔗 ${adj.length} allies adjacent → CHAIN +${adj.length * (2 + (b.gear.has('banner') ? 1 : 0))} dmg on hit!`
      : '🔗 Beside allies: CHAIN BURST +2 dmg each.', PX + 24, y + 139, 14, '#e85d04', 'left', 900);
  } else if (cur) {
    const intent = E.foeIntent(b, cur);
    text(`🐀 ${cur.name} is moving…`, PX + 24, y + 16, 16, '#b3261e', 'left', 900);
    giantRow([[`${cur.dmg}`, 'FOE DMG', '#b3261e'], [`${cur.move}`, 'FOE MOVE', '#e85d04'], [`${foesLeft}`, 'PESTS LEFT', '#0b4f4a']]);
    text(`Intent: ${intent.label} — bubbles show every plan.`, PX + 24, y + 110, 14, '#2b1c08', 'left', 800);
    text(`🌶 Heat ${b.heat}/10 — rises +1 next round.`, PX + 24, y + 134, 14, '#b3261e', 'left', 900);
  }
  y += 154;
  panel(PX + 12, y, PW - 24, 42, b.heat >= 6 ? '#ffe3d3' : '#fffaf0', '#e85d04');
  text(`🌶 SAMBAL HEAT ${b.heat}/10`, PX + 24, y + 12, 15.5, '#b3261e', 'left', 900);
  text(b.heat >= 6 ? 'BURST READY!' : '+1/round · burst at 6', PX + PW - 24, y + 12, 12.5, '#e85d04', 'right', 900);
  for (let i = 0; i < 10; i++) {
    rr(c, PX + 24 + i * 33, y + 22, 27, 15, 5);
    c.fillStyle = i < b.heat ? (i >= 6 ? '#e85d04' : '#f2b705') : '#e8dcc0'; c.fill();
    if (i < b.heat) text('🌶', PX + 37.5 + i * 33, y + 30, 11, '#fff', 'center');
  }
  y += 48;
  text(`💪 MORALE ${b.morale}`, PX + 24, y + 8, 14, '#2b1c08', 'left', 900);
  bar(PX + 128, y + 2, 92, 12, b.morale / 100, b.morale >= 80 ? '#2e9e6b' : b.morale < 35 ? '#e23b2e' : '#f2b705');
  text(`🥬 FRESH ${b.freshness}%`, PX + 232, y + 8, 14, '#2b1c08', 'left', 900);
  y += 20;
  const allies = E.alive(b, 'ally').length;
  const stallsUp = b.stalls.filter((s) => s.hp > 0).length;
  text(`🛡 Defenders ${allies}/6`, PX + 24, y + 8, 14.5, '#0e7c5b', 'left', 900);
  text(`🐀 Pests ${foesLeft}/${b.map.foes.length}`, PX + 158, y + 8, 14.5, '#b3261e', 'left', 900);
  text(`🏪 Stalls ${stallsUp}/${b.stalls.length}`, PX + 258, y + 8, 14.5, '#8a4d08', 'left', 900);
  y += 24;
  renderCampaignMiniMap(PX + 12, y, PW - 24);
  y += 64;
  panel(PX + 12, y, PW - 24, BY + boardH - y - 6, '#fdf6e3');
  text('📜 BATTLE LOG — why hits & misses happened', PX + 24, y + 11, 12.5, '#8a4d08', 'left', 900);
  b.log.slice(0, 2).forEach((line, i) => {
    text(line.length > 46 ? line.slice(0, 46) + '…' : line, PX + 24, y + 25 + i * 15, 13.5, '#4a3510', 'left', 650);
  });
}

function renderBottomBar(b) {
  const cur = E.currentUnit(b);
  const foesLeft = E.alive(b, 'foe').length;
  panel(16, 655, 1248, 132, '#fffaf0');
  text(`🎯 ${b.map.objective} — ${foesLeft} pest${foesLeft === 1 ? '' : 's'} left`, 32, 678, 19, '#0b4f4a', 'left', 900);
  // overlay legend with real swatches: MOVE blue / RANGE red dashed
  c.fillStyle = 'rgba(29,127,184,0.45)'; c.fillRect(32, 698, 26, 20);
  c.strokeStyle = 'rgba(11,61,92,0.85)'; c.lineWidth = 2; c.strokeRect(32, 698, 26, 20);
  circle(c, 45, 708, 4, 'rgba(11,61,92,0.8)');
  text('MOVE', 66, 708.5, 16, '#0b3d5c', 'left', 900);
  c.strokeStyle = 'rgba(179,38,30,0.9)'; c.lineWidth = 3; c.setLineDash([6, 4]);
  c.strokeRect(140, 698, 26, 20); c.setLineDash([]);
  text('YOUR RANGE', 174, 708.5, 16, '#b3261e', 'left', 900);
  text('click pest = forecast · click again = attack · SPACE · 1/2/3', 290, 708.5, 14.5, '#6d4c1a', 'left', 700);
  const terrain = TERRAIN[b.terrain[G.cursor.y][G.cursor.x]];
  text(`Cursor: ${terrain.name} — ${terrain.desc}`, 32, 740, 14.5, '#4a3510', 'left', 700);
  text('6 classes · 12 mornings · 6 pest kinds · 8 gear · 3 difficulties', 32, 766, 13.5, '#8a6a35', 'left', 700);
  const allyTurn = cur && cur.side === 'ally' && !b.result;
  const cls = allyTurn ? CLASSES.find((k) => k.id === cur.classId) : null;
  button(760, 672, 118, 92, G.target ? '⚔ ATTACK!' : '⚔ ATTACK', () => { if (G.target) confirmAttack(); },
    { disabled: !allyTurn || G.acted || !G.target, color: '#b3261e', stroke: '#7c1408', size: 17 });
  button(886, 672, 140, 92, cls ? `★ ${cls.ability.split(' ')[0].toUpperCase()}` : '★ ABILITY', pressAbility,
    { disabled: !allyTurn || G.acted || (cur && cur.cooldown > 0), color: '#7c3aed', stroke: '#4c1d95', size: 16 });
  button(1034, 672, 118, 92, `🌶 BURST ${b.heat}/6`, pressBurst,
    { disabled: !allyTurn || G.acted || b.heat < 6, color: '#e85d04', stroke: '#9a3d02', size: 16 });
  button(1160, 672, 88, 92, 'END ▶', endActivation,
    { disabled: !allyTurn, color: '#0b4f4a', stroke: '#06332f', size: 17 });
}

function renderEndOverlay(b) {
  const r = b.result;
  c.fillStyle = 'rgba(43,28,8,0.55)'; c.fillRect(0, 0, W, H);
  panel(340, 170, 600, 430, '#fffaf0', r.win ? '#f2b705' : '#b3261e');
  text(r.win ? '🏆 MARKET SAVED!' : '🐀 MARKET OVERRUN', 640, 228, 40, r.win ? '#0e7c5b' : '#b3261e', 'center', 900);
  text(`${b.map.name} · ${b.map.time} · Round ${b.round}`, 640, 268, 18, '#6d4c1a', 'center', 800);
  if (r.win) text('★★★'.slice(0, r.stars) + '☆☆☆'.slice(0, 3 - r.stars), 640, 312, 44, '#f2b705', 'center', 900);
  text(r.reason, 640, 356, 17, '#2b1c08', 'center', 700);
  text(`SCORE +${b.score}   ·   🪙 +${r.gold} gold   ·   pests KO'd ${b.kills}`, 640, 392, 19, '#0b4f4a', 'center', 900);
  text(`Defenders standing ${E.alive(b, 'ally').length}/6 · stalls intact ${b.stalls.filter((s) => s.hp > 0).length}/${b.stalls.length} · morale ${b.morale}`,
    640, 424, 15.5, '#6d4c1a', 'center', 700);
  if (r.win && G.mapIndex < 11) {
    button(420, 466, 200, 58, '🛒 SHOP + NEXT', () => { G.screen = 'shop'; }, { size: 17 });
    button(640, 466, 200, 58, `▶ MAP ${G.mapIndex + 2}`, () => startMap(G.mapIndex + 1), { color: '#e85d04', stroke: '#9a3d02', size: 17 });
  } else if (r.win) {
    button(490, 466, 300, 58, '🏆 CAMPAIGN COMPLETE!', () => { G.screen = 'campaign'; }, { size: 17 });
  } else {
    button(420, 466, 200, 58, '↻ RETRY MAP', () => startMap(G.mapIndex), { color: '#e85d04', stroke: '#9a3d02', size: 17 });
    button(640, 466, 200, 58, '🗺 CAMPAIGN', () => { G.screen = 'campaign'; }, { size: 17 });
  }
  if (r.win && G.mapIndex < 11) button(545, 536, 190, 44, '🗺 CAMPAIGN MAP', () => { G.screen = 'campaign'; }, { color: '#14665e', size: 14 });
}

function skyBand(pennantY = 148) {
  const grad = c.createLinearGradient(0, 63, 0, 800);
  grad.addColorStop(0, '#bfe8f7'); grad.addColorStop(0.45, '#fff3d6'); grad.addColorStop(1, '#f7e8c8');
  c.fillStyle = grad; c.fillRect(0, 63, W, H - 63);
  circle(c, 1160, 140, 52, '#ffd94d'); circle(c, 1160, 140, 68, 'rgba(255,217,77,0.3)');
  for (const [x, y, s] of [[180, 130, 1], [520, 105, 0.8], [880, 150, 0.9]]) {
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.beginPath(); c.ellipse(x, y, 58 * s, 20 * s, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(x + 34 * s, y + 6 * s, 40 * s, 15 * s, 0, 0, Math.PI * 2); c.fill();
  }
  // pennant bunting + shopper silhouettes for market depth
  const cols = ['#e23b2e', '#0e7c5b', '#f28c28', '#1d7fb8', '#8b5cf6', '#e85d04'];
  for (const [x0, x1] of [[0, 660], [620, 1280]]) {
    c.strokeStyle = 'rgba(101,67,20,0.5)'; c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i <= 32; i++) {
      const f = i / 32;
      const px = x0 + (x1 - x0) * f, py = pennantY + Math.sin(Math.PI * f) * 30;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.stroke();
    for (let i = 0; i < 11; i++) {
      const f = (i + 0.5) / 11;
      const px = x0 + (x1 - x0) * f, py = pennantY + Math.sin(Math.PI * f) * 30;
      c.beginPath();
      c.moveTo(px - 11, py); c.lineTo(px + 11, py); c.lineTo(px, py + 20);
      c.closePath(); c.fillStyle = cols[i % cols.length]; c.globalAlpha = 0.8; c.fill(); c.globalAlpha = 1;
    }
  }
  c.fillStyle = 'rgba(90,55,20,0.16)';
  for (const [sx, sy, s] of [[70, 660, 1.1], [1210, 650, 1], [180, 680, 0.85], [1100, 685, 0.8]]) {
    circle(c, sx, sy - 40 * s, 13 * s, 'rgba(90,55,20,0.16)');
    c.beginPath(); c.ellipse(sx, sy + 8 * s, 18 * s, 32 * s, 0, 0, Math.PI * 2); c.fill();
    c.fillRect(sx - 16 * s, sy - 54 * s, 32 * s, 6 * s);
  }
  // awning skyline along the bottom
  for (let i = 0; i < 8; i++) {
    const x = i * 165 - 10;
    rr(c, x, 700, 150, 100, 6); c.fillStyle = '#a86a32'; c.fill();
    for (let j = 0; j < 6; j++) {
      c.fillStyle = j % 2 ? '#fff3d6' : cols[i % cols.length];
      c.beginPath();
      c.moveTo(x + j * 25, 706); c.lineTo(x + j * 25 + 5, 672); c.lineTo(x + j * 25 + 20, 672); c.lineTo(x + j * 25 + 25, 706);
      c.closePath(); c.fill();
    }
  }
}
function renderTitle() {
  header(`🌶 MIMI'S MARKET DEFENSE`, 'turn-based tactics');
  skyBand(74);
  text("MIMI'S MARKET", 640, 168, 74, '#0b4f4a', 'center', 900);
  text('DEFENSE', 640, 240, 74, '#e85d04', 'center', 900);
  text('Bright morning-market grid tactics: 1 cat captain, 6 classes, 12 mornings, 1 Raja Tikus.', 640, 292, 20, '#4a3510', 'center', 800);
  text('SAMBAL HEAT +1/round → CHAIN BURST: allies beside you add +2 dmg each — DMG/HIT/KO forecast before you strike.', 640, 322, 16.5, '#b3261e', 'center', 900);
  // squad row
  CLASSES.forEach((cls, i) => {
    const x = 250 + i * 156;
    panel(x - 68, 352, 136, 168, '#fffaf0');
    drawUnitFigure(c, { ...cls, classId: cls.id, side: 'ally' }, x, 424, 92, G.t + i * 300);
    text(cls.name, x, 480, 17, '#2b1c08', 'center', 900);
    text(cls.role, x, 500, 13, '#6d4c1a', 'center', 800);
  });
  DIFFICULTIES.forEach((d, i) => {
    button(400 + i * 170, 544, 156, 48, d.name, () => { G.difficulty = i; sfx.select(); },
      { color: G.difficulty === i ? '#e85d04' : '#14665e', stroke: '#0b4f4a', size: 16 });
  });
  text(DIFFICULTIES[G.difficulty].desc, 640, 610, 15, '#6d4c1a', 'center', 700);
  button(465, 628, 350, 62, '▶  START 12-MORNING CAMPAIGN', () => { G.screen = 'campaign'; sfx.coin(); }, { size: 19 });
}
function renderCampaign() {
  header(`🗺 12 MORNINGS CAMPAIGN`, '05:40 → 11:30');
  skyBand();
  const totalStars = G.stars.reduce((a, s) => a + s, 0);
  panel(40, 84, 1200, 62);
  text(`⭐ ${totalStars}/36 stars`, 70, 115, 21, '#b8860b', 'left', 900);
  text(`🪙 ${G.gold} gold`, 300, 115, 20, '#8a4d08', 'left', 900);
  text(`🎒 Gear ${G.gear.length}/8`, 500, 115, 20, '#0e7c5b', 'left', 900);
  text(`SCORE ${G.totalScore}`, 690, 115, 20, '#0b4f4a', 'left', 900);
  button(930, 94, 140, 44, '🛒 SHOP', () => { G.screen = 'shop'; }, { color: '#e85d04', stroke: '#9a3d02', size: 17 });
  button(1084, 94, 140, 44, '🏠 TITLE', () => { G.screen = 'title'; }, { color: '#14665e', size: 16 });
  // winding path of 12 market mornings
  const pos = MAPS.map((m, i) => {
    const col = i % 6, row = Math.floor(i / 6);
    const x = row === 0 ? 140 + col * 200 : 1140 - col * 200;
    return { x, y: row === 0 ? 300 : 540 };
  });
  c.strokeStyle = 'rgba(138,77,8,0.55)'; c.lineWidth = 7; c.setLineDash([14, 10]);
  c.beginPath();
  pos.forEach((p, i) => { if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); });
  c.stroke(); c.setLineDash([]);
  MAPS.forEach((m, i) => {
    const p = pos[i];
    const locked = i >= G.unlocked;
    const boss = i === 11;
    panel(p.x - 88, p.y - 88, 176, 176, locked ? '#e8dcc0' : boss ? '#f3e8ff' : '#fffaf0', boss ? '#7c3aed' : '#d9b878');
    text(m.time, p.x, p.y - 66, 16, '#e85d04', 'center', 900);
    if (locked) {
      text('🔒', p.x, p.y - 18, 40, '#8a7d63', 'center');
      text('locked', p.x, p.y + 22, 15, '#8a7d63', 'center', 800);
    } else if (boss) {
      drawUnitFigure(c, { classId: 'boss', side: 'foe', color: '#5b21b6', dark: '#2e1065' }, p.x, p.y - 8, 78, G.t);
    } else {
      const cls = CLASSES[i % 6];
      drawUnitFigure(c, { ...cls, classId: cls.id, side: 'ally' }, p.x, p.y - 12, 72, G.t + i * 250);
    }
    text(m.name, p.x, p.y + 44, m.name.length > 16 ? 13.5 : 15, '#2b1c08', 'center', 900);
    text(G.stars[i] ? '★★★'.slice(0, G.stars[i]) + '☆☆☆'.slice(0, 3 - G.stars[i]) : `reward ${m.reward}g`,
      p.x, p.y + 66, 15, G.stars[i] ? '#f2b705' : '#6d4c1a', 'center', 900);
    if (!locked) G.buttons.push({ x: p.x - 88, y: p.y - 88, w: 176, h: 176, label: 'map' + i, action: () => startMap(i) });
  });
  text('Click an unlocked morning to defend it · win to unlock the next · stars for standing squad + fast, stall-safe wins',
    640, 668, 16, '#4a3510', 'center', 800);
}
function renderShop() {
  header('🛒 MARKET SHOP', 'gear + ledger between mornings');
  skyBand();
  panel(40, 84, 820, 62);
  text(`🪙 ${G.gold} gold`, 70, 115, 23, '#8a4d08', 'left', 900);
  text(`🎒 Owned ${G.gear.length}/8 · gear applies to every map`, 300, 115, 17, '#0e7c5b', 'left', 800);
  button(900, 94, 150, 44, '🗺 CAMPAIGN', () => { G.screen = 'campaign'; }, { size: 15 });
  button(1064, 94, 150, 44, `▶ MAP ${Math.min(12, G.unlocked)}`, () => startMap(Math.min(11, G.unlocked - 1)), { color: '#e85d04', stroke: '#9a3d02', size: 16 });
  GEAR.forEach((g, i) => {
    const x = 40 + (i % 4) * 212, y = 170 + Math.floor(i / 4) * 210;
    const owned = G.gear.includes(g.id);
    const afford = G.gold >= g.cost;
    panel(x, y, 196, 190, owned ? '#eaf7ee' : '#fffaf0', owned ? '#0e7c5b' : '#d9b878');
    text(['🍲', '🌶', '🩴', '🥄', '🍙', '🚩', '👓', '🧺'][i], x + 98, y + 44, 42, '#2b1c08', 'center');
    text(g.name, x + 98, y + 86, 16.5, '#2b1c08', 'center', 900);
    // wrap desc to two lines
    const words = g.desc.split(' ');
    let l1 = '', l2 = '';
    for (const w of words) { if ((l1 + ' ' + w).length <= 24) l1 = (l1 + ' ' + w).trim(); else l2 = (l2 + ' ' + w).trim(); }
    text(l1, x + 98, y + 110, 13.5, '#6d4c1a', 'center', 700);
    text(l2, x + 98, y + 128, 13.5, '#6d4c1a', 'center', 700);
    if (owned) text('✓ OWNED', x + 98, y + 162, 17, '#0e7c5b', 'center', 900);
    else button(x + 28, y + 142, 140, 38, `BUY ${g.cost}g`, () => {
      if (G.gold >= g.cost) { G.gold -= g.cost; G.gear.push(g.id); G.ledger.unshift(`Bought ${g.name} for ${g.cost}g.`); sfx.coin(); }
    }, { disabled: !afford, color: '#e85d04', stroke: '#9a3d02', size: 16 });
  });
  // ledger
  panel(896, 170, 344, 400, '#fdf6e3');
  text('📒 MARKET LEDGER', 920, 196, 18, '#8a4d08', 'left', 900);
  text(`⭐ ${G.stars.reduce((a, s) => a + s, 0)}/36 · SCORE ${G.totalScore}`, 920, 226, 15.5, '#0b4f4a', 'left', 900);
  G.ledger.slice(0, 8).forEach((line, i) => {
    const short = line.length > 44 ? line.slice(0, 44) + '…' : line;
    text('· ' + short, 920, 262 + i * 34, 12.5, '#4a3510', 'left', 600);
  });
  text('Next morning reward grows each map.', 920, 548, 14, '#6d4c1a', 'left', 700);
}
function renderHelp() {
  c.fillStyle = 'rgba(43,28,8,0.6)'; c.fillRect(0, 0, W, H);
  panel(240, 90, 800, 620);
  text('HOW TO DEFEND THE MARKET', 640, 132, 30, '#0b4f4a', 'center', 900);
  const lines = [
    'TURN ORDER strip (top) + ⏭ NEXT strip (panel) forecast the next two pests and their targets.',
    'MOVE: blue tile. ATTACK: click a pest in red-dashed range (red fill = nearest pest range)',
    '  (base + flank/back + cover + roof + CHAIN = total, hit % named) → click again to strike.',
    '🔗 CHAIN BURST: allies standing beside the attacker add +2 dmg each and +1 Heat per chain.',
    '🌶 SAMBAL HEAT: +1 every round, hits/chains build more; at 6+, BURST (key 3) burns',
    '  every pest within 2 of a target. The red banner forecasts the clock.',
    '★ ABILITIES (key 2): Rally heal · Sambal Bomb AoE · Broom push · Basket shield ·',
    '  Fish slow · Double Sling. Cooldown 3 rounds.',
    'TERRAIN: stall = cover + blocks shots · crates = cover · roof = +1 range/+15% hit ·',
    '  sambal spill = 3 dmg hazard · cart = pushable blocker · spice = +morale · drain = slow.',
    'FACING ▶◀▲▼: flank +2 dmg/+10%, back +3/+15%. Intent bubbles show each pest\'s plan.',
    'Stars: win ★ · 5 standing ★ · win by round 6 stall-safe ★. Morale ≥80: +1 dmg.',
    'Keys: Arrows/WASD cursor · ENTER confirm · SPACE end turn · 1/2/3 attack/ability/burst',
    '  H help · P pause · M mute. Seed via ?seed= — same seed, same battle.',
  ];
  lines.forEach((l, i) => text(l, 290, 182 + i * 34, 16.5, '#2b1c08', 'left', 650));
  button(540, 636, 200, 50, 'CLOSE (H)', () => { G.help = false; }, { size: 17 });
}
function renderPause() {
  c.fillStyle = 'rgba(43,28,8,0.55)'; c.fillRect(0, 0, W, H);
  panel(440, 240, 400, 320);
  text('❚❚ PAUSED', 640, 300, 36, '#0b4f4a', 'center', 900);
  text(G.battle ? `${G.battle.map.name} · Round ${G.battle.round}` : '', 640, 340, 17, '#6d4c1a', 'center', 800);
  button(520, 376, 240, 54, '▶ RESUME (P)', () => { G.paused = false; }, { size: 17 });
  button(520, 444, 240, 54, '🗺 QUIT TO CAMPAIGN', () => { G.paused = false; G.screen = 'campaign'; }, { color: '#14665e', size: 15 });
}

// ---------- input ----------
function canvasPos(ev) {
  const r = cv.getBoundingClientRect();
  return { x: ((ev.clientX - r.left) / r.width) * W, y: ((ev.clientY - r.top) / r.height) * H };
}
cv.addEventListener('pointerdown', (ev) => {
  const p = canvasPos(ev);
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    const btn = G.buttons[i];
    if (p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h) { btn.action(); return; }
  }
  if (G.screen === 'battle' && !G.help && !G.paused) {
    const tx = Math.floor((p.x - BX) / TW), ty = Math.floor((p.y - BY) / TH);
    if (tx >= 0 && ty >= 0 && tx < GRID_W && ty < GRID_H) clickTile(tx, ty);
  }
});
window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'h') { G.help = !G.help; return; }
  if (k === 'm') { setMuted(!isMuted()); return; }
  if (k === 'p' || k === 'escape') { if (G.screen === 'battle') G.paused = !G.paused; return; }
  if (G.screen !== 'battle' || G.help || G.paused) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    ev.preventDefault();
    G.cursor.x = clamp(G.cursor.x + moves[k][0], 0, GRID_W - 1);
    G.cursor.y = clamp(G.cursor.y + moves[k][1], 0, GRID_H - 1);
  } else if (k === 'enter') { clickTile(G.cursor.x, G.cursor.y); }
  else if (k === ' ') { ev.preventDefault(); const cur = E.currentUnit(G.battle); if (cur && cur.side === 'ally') endActivation(); }
  else if (k === '1') { if (G.target) confirmAttack(); }
  else if (k === '2') pressAbility();
  else if (k === '3') pressBurst();
});

// ---------- deterministic screenshot setups (?shot=cover|campaign|shop|boss) ----------
function place(b, uid, x, y, hp, facing) {
  const u = b.units.find((v) => v.uid === uid);
  if (!u) return null;
  u.x = x; u.y = y;
  if (hp) u.hp = hp;
  if (facing) u.facing = facing;
  return u;
}
function shotCover() {
  G.gold = 340; G.totalScore = 2450; G.unlocked = 4; G.stars = [3, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  startMap(2); // Fish Stall Corner — defend the stalls
  const b = G.battle;
  b.round = 3; b.heat = 7; b.morale = 82; b.freshness = 88; b.score = 0; b.kills = 1;
  place(b, 'a0', 4, 3, 19, 'E');           // Mimi, active
  place(b, 'a1', 4, 2, 17, 'E');           // Sari above -> chain
  place(b, 'a2', 3, 2, 16, 'E');           // Bimo diagonal, west lane open
  place(b, 'a3', 4, 4, 28, 'E');           // Nenek below -> chain
  place(b, 'a4', 2, 5, 21, 'E');           // Pak Dedi
  place(b, 'a5', 2, 1, 15, 'E');           // Kiki on the flank
  const rat = place(b, 'e0', 5, 3, 13, 'S'); // target: flanked by Mimi
  place(b, 'e1', 7, 2, 15, 'W');           // monkey
  place(b, 'e2', 7, 4, 9, 'W');            // rat, hurt — beside the pulsing +3 DMG sambal spill
  place(b, 'e3', 8, 1, 11, 'W');           // crow
  place(b, 'e4', 8, 5, 13, 'W');           // rat
  b.queue = ['a0', 'e1', 'a5', 'a1', 'e3', 'a2', 'e0', 'a4', 'e2', 'a3', 'e4'];
  b.turnIdx = 0;
  for (const u of b.units) u.done = false;
  G.moved = false; G.acted = false; G.mode = 'move';
  G.target = rat;
  G.cursor = { x: 5, y: 3 };
  b.log = ['Mimi flanked the rat — CHAIN ×2 ready!', 'Crow missed Kiki — stall cover -20%.', 'Rat smashes a stall for 5! Stall 13/18.'];
  const stall = b.stalls[0]; if (stall) stall.hp = 13;
  G.lines = []; // preview chain arcs draw the ally links live
  spawnBurst(tileCX(5), tileCY(3), '#ff7a1a', 22);
  spawnBurst(tileCX(5), tileCY(3) - 10, '#ffd94d', 26);
  // frozen KO juice: the previewed chain kill (14 dmg vs 13 HP) as a big banner
  G.koBanner = { x: tileCX(5) + 84, y: tileCY(3) - 124, str: 'KO!', ttl: 999999, chain: 2, still: true };
  // frozen level-star burst on Mimi (Lv1 ★, as her label/panel show)
  G.starFx = { uid: 'a0', level: unitLevel(b, b.units[0]), ttl: 999999, still: true };
  G.floaters = [
    { x: tileCX(5) - 92, y: tileCY(3) - 112, str: '-14', color: '#b3261e', ttl: 999999, size: 34, still: true },
    { x: tileCX(3), y: tileCY(3) + 42, str: 'CHAIN ×2', color: '#e85d04', ttl: 999999, size: 21, still: true },
  ];
}
function shotBoss() {
  G.gold = 620; G.totalScore = 9840; G.unlocked = 12;
  G.stars = [3, 3, 2, 3, 2, 3, 2, 2, 3, 2, 2, 0];
  G.gear = ['wok', 'sambal-pot', 'banner'];
  startMap(11);
  const b = G.battle;
  b.round = 5; b.heat = 10; b.morale = 88; b.freshness = 76; b.kills = 2;
  place(b, 'a0', 4, 3, 17, 'E');
  place(b, 'a1', 4, 2, 13, 'E');
  place(b, 'a2', 3, 2, 14, 'E');
  place(b, 'a3', 4, 4, 30, 'E');
  place(b, 'a4', 2, 4, 19, 'E');
  place(b, 'a5', 2, 1, 11, 'E');
  const boss = place(b, 'e0', 7, 3, 46, 'S'); // giant Raja Tikus, burst centre
  place(b, 'e1', 8, 2, 13, 'W');
  place(b, 'e2', 9, 3, 8, 'W');
  place(b, 'e3', 7, 5, 15, 'W');
  const dead = place(b, 'e4', 9, 6, 13, 'W'); if (dead) dead.hp = 0;
  b.queue = ['a0', 'e2', 'a5', 'a1', 'e3', 'a2', 'e0', 'a4', 'e1', 'a3'];
  b.turnIdx = 0;
  for (const u of b.units) u.done = false;
  G.target = boss; G.cursor = { x: 7, y: 3 }; G.mode = 'burst';
  b.log = ['RAJA TIKUS at 46 HP — Heat FULL 10/10!', 'Monkey missed Nenek — basket shield held.', 'Burst preview: 4 pests in the splash.'];
  G.lines = ['a1', 'a3'].map((uid) => {
    const u = b.units.find((v) => v.uid === uid);
    return { x1: tileCX(u.x), y1: tileCY(u.y), x2: tileCX(7), y2: tileCY(3), ttl: 999999 };
  });
  spawnBurst(tileCX(7), tileCY(3), '#ff7a1a', 40);
  spawnBurst(tileCX(7), tileCY(3), '#ffd94d', 24);
  G.floaters = [
    { x: tileCX(7) + 86, y: tileCY(3) - 126, str: 'BURST -5', color: '#b3261e', ttl: 999999, size: 32, still: true },
    { x: tileCX(3), y: tileCY(3) + 42, str: 'CHAIN ×2', color: '#e85d04', ttl: 999999, size: 21, still: true },
  ];
}
function shotCampaign() {
  G.gold = 455; G.totalScore = 6120; G.unlocked = 8;
  G.stars = [3, 3, 2, 3, 2, 2, 3, 0, 0, 0, 0, 0];
  G.gear = ['wok', 'sambal-pot', 'sandals'];
  G.screen = 'campaign';
}
function shotShop() {
  G.gold = 420; G.totalScore = 6120; G.unlocked = 8;
  G.stars = [3, 3, 2, 3, 2, 2, 3, 0, 0, 0, 0, 0];
  G.gear = ['wok', 'sambal-pot', 'sandals'];
  G.ledger = [
    '08:15 Spice Square: WIN ★3 +205g',
    'Bought Swift Sandals for 100g.',
    '07:45 Cart Jam: WIN ★2 +180g',
    '07:20 Drain Crossing: WIN ★2 +155g',
    'Bought Sambal Pot for 90g.',
    '06:55 Rooftops: WIN ★3 +140g',
  ];
  G.screen = 'shop';
}
const shot = params.get('shot');
if (shot === 'cover') shotCover();
else if (shot === 'boss') shotBoss();
else if (shot === 'campaign') shotCampaign();
else if (shot === 'shop') shotShop();

// QA hook: headless tests drive the real game through these.
window.__defense = {
  snapshot() {
    const b = G.battle;
    const cur = b ? E.currentUnit(b) : null;
    return {
      screen: G.screen, map: G.mapIndex, gold: G.gold, gear: G.gear.length,
      round: b ? b.round : null, heat: b ? b.heat : null, morale: b ? b.morale : null,
      score: G.totalScore + (b && !G.endShown ? b.score : 0),
      current: cur ? cur.name + '/' + cur.side : null,
      allies: b ? E.alive(b, 'ally').length : null, foes: b ? E.alive(b, 'foe').length : null,
      target: G.target ? G.target.name : null, mode: G.mode, moved: G.moved, acted: G.acted,
      result: b && b.result ? { win: b.result.win, stars: b.result.stars } : null,
      preview: b && cur && G.target && cur.side === 'ally' && E.canAttack(b, cur, G.target)
        ? E.forecastAttack(b, cur, G.target).math : null,
      next: b ? nextFoeForecast(b) : null,
      koBanner: G.koBanner ? G.koBanner.str : null,
      starForecast: b ? starForecast(b) : null,
      enemyRange: b ? (() => { const r = nearestFoeRange(b); return r ? { label: r.label, foe: r.foe.name, tiles: r.tiles.map((t) => [t.x, t.y]) } : null; })() : null,
      starFx: G.starFx ? { uid: G.starFx.uid, level: G.starFx.level, still: G.starFx.still } : null,
      stars: G.stars.slice(), unlocked: G.unlocked,
    };
  },
  startMap, clickTile, endActivation, pressAbility, pressBurst, confirmAttack,
  openCampaign() { G.screen = 'campaign'; },
  openShop() { G.screen = 'shop'; },
  setPaused(v) { G.paused = v; },
  setHelp(v) { G.help = v; },
  forceWin() { const b = G.battle; for (const u of E.alive(b, 'foe')) u.hp = 0; E.checkEnd(b); finishBattle(); },
  forceLose() { const b = G.battle; for (const u of E.alive(b, 'ally')) u.hp = 0; E.checkEnd(b); finishBattle(); },
  engine: E, state: G,
};
requestAnimationFrame(update);
