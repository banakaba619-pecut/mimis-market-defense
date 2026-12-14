// engine.js — pure tactics rules: grid, movement, forecast, chain burst, foe AI.
import { GRID_W, GRID_H, CLASSES, FOES, MAPS, ALLY_SPAWNS, FOE_SPAWNS, DIFFICULTIES } from './data.js';
import { makeRng } from './rng.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
const BLOCKERS = new Set(['S', 'C']);

export function createBattle(mapIndex, opts = {}) {
  const map = MAPS[mapIndex];
  const diff = DIFFICULTIES[opts.difficulty ?? 1];
  const gear = new Set(opts.gear || []);
  const rng = makeRng((opts.seed || 'pasar-pagi') + ':map' + mapIndex);
  const units = [];
  CLASSES.forEach((c, i) => {
    const maxHp = c.hp + (gear.has('wok') ? 4 : 0);
    units.push({
      uid: 'a' + i, side: 'ally', classId: c.id, name: c.name, role: c.role, glyph: c.glyph,
      x: ALLY_SPAWNS[i][0], y: ALLY_SPAWNS[i][1], hp: maxHp, maxHp,
      move: c.move + (gear.has('sandals') ? 1 : 0), range: c.range,
      dmg: c.dmg + (gear.has('sharp') ? 1 : 0), speed: c.speed,
      color: c.color, dark: c.dark, facing: 'E', shield: 0, cooldown: 0, slow: 0, done: false,
    });
  });
  map.foes.forEach((fid, i) => {
    const f = FOES[fid];
    const maxHp = Math.round(f.hp * diff.foeHp * (1 + mapIndex * 0.05)) + Math.floor(mapIndex / 3);
    units.push({
      uid: 'e' + i, side: 'foe', classId: fid, name: f.name, role: fid === 'boss' ? 'King of Rats' : 'Pest', glyph: f.glyph,
      x: FOE_SPAWNS[i][0], y: FOE_SPAWNS[i][1], hp: maxHp, maxHp,
      move: f.move, range: f.range, dmg: Math.max(1, f.dmg + diff.foeDmg), speed: f.speed,
      color: f.color, dark: f.dark, facing: 'W', shield: 0, cooldown: 0, slow: 0, done: false, score: f.score,
    });
  });
  const stalls = [];
  map.rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === 'S') stalls.push({ x, y, hp: 18 + (gear.has('basket2') ? 10 : 0), maxHp: 18 + (gear.has('basket2') ? 10 : 0) });
  }));
  const battle = {
    mapIndex, map, diff, gear, rng, units, stalls,
    terrain: map.rows.map((r) => [...r]),
    round: 1, queue: [], turnIdx: 0, phase: 'battle',
    heat: gear.has('sambal-pot') ? 3 : 0, morale: gear.has('snacks') ? 80 : 70, freshness: 100,
    score: 0, kills: 0, log: [], summoned: false, result: null,
  };
  startRound(battle);
  log(battle, `Map ${mapIndex + 1}/12 · ${map.name} · ${map.time} — ${map.objective}.`);
  return battle;
}

export function log(b, text) { b.log.unshift(text); if (b.log.length > 7) b.log.length = 7; }
export const alive = (b, side) => b.units.filter((u) => u.hp > 0 && (!side || u.side === side));
export const unitAt = (b, x, y) => b.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
export const terrainAt = (b, x, y) => (inGrid(x, y) ? b.terrain[y][x] : '.');
export const currentUnit = (b) => b.units.find((u) => u.uid === b.queue[b.turnIdx]) || null;

export function startRound(b) {
  b.queue = alive(b).sort((p, q) => q.speed - p.speed || (p.side === 'ally' ? -1 : 1) || p.uid.localeCompare(q.uid)).map((u) => u.uid);
  b.turnIdx = 0;
  for (const u of b.units) { u.done = false; if (u.cooldown > 0) u.cooldown--; if (u.slow > 0) u.slow--; }
  if (b.round > 1) {
    // The sambal clock: Heat rises +1 every round, so BURST is always coming.
    b.heat = Math.min(10, b.heat + 1);
    if (!b.gear.has('snacks')) b.freshness = Math.max(0, b.freshness - 3);
  }
}

export function advanceTurn(b) {
  const cur = currentUnit(b);
  if (cur) cur.done = true;
  do { b.turnIdx++; } while (b.turnIdx < b.queue.length && !(b.units.find((u) => u.uid === b.queue[b.turnIdx])?.hp > 0));
  if (b.turnIdx >= b.queue.length) { b.round++; startRound(b); log(b, `— Round ${b.round}: Heat +1 → ${b.heat}/10 · fresh ${b.freshness}% —`); }
  checkEnd(b);
  return currentUnit(b);
}

// Breadth-first movement with terrain costs; blockers and bodies stop the path.
export function reachableTiles(b, unit) {
  const budget = Math.max(1, unit.move - (unit.slow > 0 ? 2 : 0));
  const cost = new Map([[key(unit.x, unit.y), 0]]);
  const frontier = [{ x: unit.x, y: unit.y, c: 0 }];
  while (frontier.length) {
    frontier.sort((p, q) => p.c - q.c);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inGrid(x, y) || BLOCKERS.has(terrainAt(b, x, y))) continue;
      const occ = unitAt(b, x, y);
      if (occ && occ.uid !== unit.uid) continue;
      const step = terrainAt(b, x, y) === '~' ? 2 : terrainAt(b, x, y) === 'R' ? 2 : 1;
      const nc = cur.c + step;
      if (nc > budget) continue;
      if (cost.has(key(x, y)) && cost.get(key(x, y)) <= nc) continue;
      cost.set(key(x, y), nc);
      frontier.push({ x, y, c: nc });
    }
  }
  cost.delete(key(unit.x, unit.y));
  return cost;
}

export function hasLineOfSight(b, a, t) {
  let x = a.x, y = a.y;
  const steps = Math.max(Math.abs(t.x - a.x), Math.abs(t.y - a.y)) * 2;
  for (let i = 1; i < steps; i++) {
    x = Math.round(a.x + ((t.x - a.x) * i) / steps);
    y = Math.round(a.y + ((t.y - a.y) * i) / steps);
    if ((x !== a.x || y !== a.y) && (x !== t.x || y !== t.y) && BLOCKERS.has(terrainAt(b, x, y))) return false;
  }
  return true;
}

export function effectiveRange(b, unit) {
  return unit.range + (terrainAt(b, unit.x, unit.y) === 'R' ? 1 : 0);
}
export function canAttack(b, attacker, target) {
  if (!target || target.hp <= 0 || attacker.side === target.side) return false;
  const d = dist(attacker, target);
  if (d < 1 || d > effectiveRange(b, attacker)) return false;
  if (d > 1 && !hasLineOfSight(b, attacker, target)) return false;
  return true;
}
export function attackTiles(b, unit) {
  const tiles = [];
  const r = effectiveRange(b, unit);
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= 1 && d <= r && (d === 1 || hasLineOfSight(b, unit, { x, y }))) tiles.push({ x, y });
  }
  return tiles;
}

function facingBonus(attacker, target) {
  const dx = Math.sign(attacker.x - target.x), dy = Math.sign(attacker.y - target.y);
  const front = { E: [1, 0], W: [-1, 0], N: [0, -1], S: [0, 1] }[target.facing];
  if (dx === front[0] && dy === front[1]) return { dmg: 0, hit: 0, label: 'front' };
  if (dx === -front[0] && dy === -front[1] && (dx || dy)) return { dmg: 3, hit: 15, label: 'BACK +3' };
  return { dmg: 2, hit: 10, label: 'FLANK +2' };
}
function coverOf(b, attacker, target) {
  if (dist(attacker, target) <= 1) return null;
  if (terrainAt(b, target.x, target.y) === 'K') return 'crate cover';
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (terrainAt(b, target.x + dx, target.y + dy) === 'S') return 'stall cover';
  }
  return null;
}
export function chainAllies(b, attacker) {
  if (attacker.side !== 'ally') return [];
  return alive(b, 'ally').filter((u) => u.uid !== attacker.uid && dist(u, attacker) === 1).slice(0, 3);
}

// Exact damage preview: every modifier named, so a miss always has a reason.
export function forecastAttack(b, attacker, target) {
  const lines = [];
  const hitParts = ['base 85%'];
  let dmg = attacker.dmg;
  lines.push(`base ${attacker.dmg}`);
  const face = facingBonus(attacker, target);
  if (face.dmg) { dmg += face.dmg; lines.push(face.label); }
  let hit = 85;
  if (face.hit) { hit += face.hit; hitParts.push(`${face.label.split(' ')[0].toLowerCase()} +${face.hit}%`); }
  const cover = coverOf(b, attacker, target);
  if (cover) { hit -= 20; dmg = Math.max(1, dmg - 2); lines.push(`${cover} -20%/-2`); hitParts.push(`${cover} -20%`); }
  if (terrainAt(b, attacker.x, attacker.y) === 'R') { hit += 15; dmg += 1; lines.push('roof +15%/+1'); hitParts.push('roof +15%'); }
  if (terrainAt(b, target.x, target.y) === 'R') { hit -= 10; lines.push('target on roof -10%'); hitParts.push('target roof -10%'); }
  if (attacker.side === 'ally') {
    if (b.morale >= 80) { dmg += 1; lines.push('morale high +1'); }
    if (b.morale < 35) { hit -= 10; lines.push('morale low -10%'); hitParts.push('morale low -10%'); }
    if (attacker.range > 1 && b.gear.has('glasses')) { hit += 10; lines.push('glasses +10%'); hitParts.push('glasses +10%'); }
  }
  const chain = chainAllies(b, attacker);
  const perChain = 2 + (b.gear.has('banner') ? 1 : 0);
  const chainDmg = chain.length * perChain;
  if (chain.length) lines.push(`CHAIN ${chain.length}×${perChain}=+${chainDmg}`);
  hit = Math.max(35, Math.min(98, hit));
  const total = dmg + chainDmg;
  const kill = total >= target.hp + target.shield;
  return {
    dmg, chainDmg, total, hit, cover, chain, kill,
    // KO chance is exact: a landed hit KOs iff total >= HP+shield.
    koChance: kill ? hit : 0,
    dmgMath: lines.join(' + '),
    hitMath: hitParts.join(' '),
    math: `${lines.join(' + ')} = ${total} dmg · ${hit}% hit${kill ? ' · KO!' : ''}`,
    missReason: cover ? `${cover} (-20%)` : terrainAt(b, target.x, target.y) === 'R' ? 'roof height (-10%)' : 'dodged the swing',
  };
}

export function faceToward(unit, x, y) {
  const dx = x - unit.x, dy = y - unit.y;
  if (Math.abs(dx) >= Math.abs(dy) && dx) unit.facing = dx > 0 ? 'E' : 'W';
  else if (dy) unit.facing = dy > 0 ? 'S' : 'N';
}

export function moveUnit(b, unit, x, y) {
  faceToward(unit, x, y);
  unit.x = x; unit.y = y;
  const t = terrainAt(b, x, y);
  const events = [];
  if (t === 'H') { hurt(b, unit, 3, 'sambal spill'); if (unit.side === 'ally') b.heat = Math.min(10, b.heat + 1); events.push({ type: 'hazard', unit, dmg: 3 }); }
  if (t === 'P' && unit.side === 'ally') { b.morale = Math.min(100, b.morale + 8); b.freshness = Math.min(100, b.freshness + 6); events.push({ type: 'spice', unit }); }
  return events;
}

export function hurt(b, unit, dmg, source) {
  let left = dmg;
  if (unit.shield > 0) { const absorbed = Math.min(unit.shield, left); unit.shield -= absorbed; left -= absorbed; }
  unit.hp = Math.max(0, unit.hp - left);
  if (unit.side === 'foe') b.score += left * 10;
  if (unit.hp <= 0) {
    if (unit.side === 'foe') { b.kills++; b.score += unit.score || 100; b.morale = Math.min(100, b.morale + 6); }
    else b.morale = Math.max(0, b.morale - 12);
    log(b, `${unit.name} is KO'd (${source}).`);
  }
  return left;
}

// Resolve one attack; returns events for particles/floaters/sound.
export function resolveAttack(b, attacker, target, opts = {}) {
  const fc = forecastAttack(b, attacker, target);
  faceToward(attacker, target.x, target.y);
  const events = [{ type: 'swing', attacker, target, chain: fc.chain }];
  const hitRoll = opts.forceHit ? true : b.rng.chance(fc.hit);
  if (!hitRoll) {
    events.push({ type: 'miss', target, reason: fc.missReason });
    log(b, `${attacker.name} misses ${target.name} — ${fc.missReason}.`);
    return { fc, events, hit: false };
  }
  const dealt = hurt(b, target, fc.total, attacker.name);
  events.push({ type: 'hit', target, dmg: dealt, chain: fc.chain.length });
  if (attacker.side === 'ally') b.heat = Math.min(10, b.heat + 1 + fc.chain.length);
  log(b, `${attacker.name} hits ${target.name} for ${dealt}${fc.chain.length ? ` (CHAIN BURST ×${fc.chain.length})` : ''}. Heat ${b.heat}/10.`);
  maybeBossSummon(b, events);
  checkEnd(b);
  return { fc, events, hit: true };
}

function maybeBossSummon(b, events) {
  const boss = b.units.find((u) => u.classId === 'boss' && u.hp > 0);
  if (boss && !b.summoned && boss.hp <= boss.maxHp / 2) {
    b.summoned = true;
    const spot = [[boss.x - 1, boss.y], [boss.x, boss.y - 1], [boss.x, boss.y + 1], [boss.x + 1, boss.y]]
      .find(([x, y]) => inGrid(x, y) && !BLOCKERS.has(terrainAt(b, x, y)) && !unitAt(b, x, y));
    if (spot) {
      const f = FOES.rat;
      const rat = { uid: 'e-summon', side: 'foe', classId: 'rat', name: 'Rat Reinforcements', role: 'Pest', glyph: 'RAT',
        x: spot[0], y: spot[1], hp: f.hp, maxHp: f.hp, move: f.move, range: 1, dmg: f.dmg, speed: f.speed,
        color: f.color, dark: f.dark, facing: 'W', shield: 0, cooldown: 0, slow: 0, done: true, score: f.score };
      b.units.push(rat);
      b.morale = Math.max(0, b.morale - 8);
      events.push({ type: 'summon', unit: rat });
      log(b, 'RAJA TIKUS roars — a rat squeezes from the drain! Morale -8.');
    }
  }
}

// Class abilities + the Heat cash-out. target may be null for self/area skills.
export function useAbility(b, unit, target) {
  const events = [];
  const adj = (side) => alive(b, side).filter((u) => dist(u, unit) === 1);
  if (unit.classId === 'mimi') {
    for (const u of [unit, ...adj('ally')]) { u.hp = Math.min(u.maxHp, u.hp + 5); events.push({ type: 'heal', unit: u, dmg: 5 }); }
    b.morale = Math.min(100, b.morale + 12);
    log(b, 'Mimi Rally Purr: allies +5 HP, morale +12.');
  } else if (unit.classId === 'sari' && target) {
    for (const u of alive(b, 'foe').filter((f) => dist(f, target) <= 1)) {
      hurt(b, u, 4, 'Sambal Bomb'); events.push({ type: 'hit', target: u, dmg: 4, chain: 0 });
    }
    b.heat = Math.min(10, b.heat + 2);
    log(b, `Sari Sambal Bomb splashes ${target.name}'s tile. Heat ${b.heat}/10.`);
  } else if (unit.classId === 'bimo') {
    for (const foe of adj('foe')) {
      hurt(b, foe, 3, 'Broom Sweep');
      pushUnit(b, foe, Math.sign(foe.x - unit.x), Math.sign(foe.y - unit.y), 2, events);
      events.push({ type: 'hit', target: foe, dmg: 3, chain: 0 });
    }
    log(b, 'Bimo Broom Sweep shoves every adjacent pest!');
  } else if (unit.classId === 'nenek') {
    const amt = 6 + (b.gear.has('basket2') ? 3 : 0);
    for (const u of [unit, ...adj('ally')]) { u.shield += amt; events.push({ type: 'shield', unit: u, dmg: amt }); }
    log(b, `Nenek Basket Wall: +${amt} shield to the front line.`);
  } else if (unit.classId === 'dedi' && target) {
    hurt(b, target, 5, 'Fish Toss'); target.slow = 2;
    events.push({ type: 'hit', target, dmg: 5, chain: 0 });
    log(b, `Pak Dedi Fish Toss: ${target.name} slowed (-2 move).`);
  } else if (unit.classId === 'kiki' && target) {
    for (let i = 0; i < 2 && target.hp > 0; i++) {
      if (b.rng.chance(70)) { hurt(b, target, 4, 'Double Sling'); events.push({ type: 'hit', target, dmg: 4, chain: 0 }); }
      else events.push({ type: 'miss', target, reason: 'sling stone wide (70%)' });
    }
    log(b, `Kiki Double Sling on ${target.name}.`);
  }
  unit.cooldown = 3;
  maybeBossSummon(b, events);
  checkEnd(b);
  return events;
}

export function pushUnit(b, unit, dx, dy, steps, events) {
  for (let i = 0; i < steps; i++) {
    const nx = unit.x + dx, ny = unit.y + dy;
    if (!inGrid(nx, ny)) { hurt(b, unit, 2, 'wall slam'); events.push({ type: 'slam', unit, dmg: 2 }); break; }
    if (terrainAt(b, nx, ny) === 'C') { // shove the cart too, if the tile beyond is free
      const cx = nx + dx, cy = ny + dy;
      if (inGrid(cx, cy) && terrainAt(b, cx, cy) === '.' && !unitAt(b, cx, cy)) {
        b.terrain[ny][nx] = '.'; b.terrain[cy][cx] = 'C';
        events.push({ type: 'cart', x: cx, y: cy });
      } else { hurt(b, unit, 2, 'cart slam'); events.push({ type: 'slam', unit, dmg: 2 }); break; }
    }
    if (BLOCKERS.has(terrainAt(b, nx, ny)) || unitAt(b, nx, ny)) {
      hurt(b, unit, 2, 'slam'); events.push({ type: 'slam', unit, dmg: 2 }); break;
    }
    unit.x = nx; unit.y = ny;
    if (terrainAt(b, nx, ny) === 'H') { hurt(b, unit, 3, 'pushed into sambal'); events.push({ type: 'hazard', unit, dmg: 3 }); }
  }
}

// Spend 6 Heat: every foe within 2 of the target burns; chain math on screen.
export function sambalBurst(b, unit, target) {
  if (b.heat < 6 || !target) return [];
  b.heat -= 6;
  const victims = alive(b, 'foe').filter((f) => dist(f, target) <= 2);
  const events = [{ type: 'burst', target, victims }];
  for (const v of victims) { hurt(b, v, 5, 'SAMBAL BURST'); events.push({ type: 'hit', target: v, dmg: 5, chain: 0 }); }
  b.morale = Math.min(100, b.morale + 5);
  log(b, `SAMBAL BURST! ${victims.length} pests burn for 5. Heat ${b.heat}/10.`);
  maybeBossSummon(b, events);
  checkEnd(b);
  return events;
}

// What a foe intends to do — shown as icons so the player can plan around it.
export function foeIntent(b, foe) {
  const defend = b.map.objective.startsWith('Defend');
  const allies = alive(b, 'ally');
  if (!allies.length) return { kind: 'wait', label: '…' };
  const nearest = allies.slice().sort((p, q) => dist(foe, p) - dist(foe, q))[0];
  if (canAttack(b, foe, nearest)) {
    const fc = forecastAttack(b, foe, nearest);
    return { kind: 'attack', target: nearest, label: `⚔ ${nearest.name} -${fc.total}`, dmg: fc.total };
  }
  if (defend) {
    const stall = b.stalls.find((s) => s.hp > 0 && Math.abs(s.x - foe.x) + Math.abs(s.y - foe.y) === 1);
    if (stall) return { kind: 'stall', stall, label: `⚔ STALL -${foe.dmg}` };
  }
  return { kind: 'move', target: nearest, label: `➜ ${nearest.name}` };
}

// One foe activation: path toward its target, then strike (or smash a stall).
export function runFoeTurn(b, foe) {
  const events = [];
  if (foe.hp <= 0) return events;
  const allies = alive(b, 'ally');
  if (!allies.length) return events;
  const defend = b.map.objective.startsWith('Defend');
  let target = allies.slice().sort((p, q) => dist(foe, p) - dist(foe, q) || p.hp - q.hp)[0];
  // Greedy step-wise pathing toward the tile that enables an attack.
  let steps = Math.max(1, foe.move - (foe.slow > 0 ? 2 : 0));
  while (steps > 0 && !canAttack(b, foe, target)) {
    const reach = reachableTiles(b, { ...foe, move: 1 });
    let best = null;
    for (const k of reach.keys()) {
      const [x, y] = k.split(',').map(Number);
      const d = Math.abs(x - target.x) + Math.abs(y - target.y);
      const hazard = terrainAt(b, x, y) === 'H' ? 3 : 0;
      if (!best || d + hazard < best.score) best = { x, y, score: d + hazard };
    }
    if (!best || best.score >= dist(foe, target)) break;
    faceToward(foe, best.x, best.y);
    foe.x = best.x; foe.y = best.y;
    steps--;
    if (terrainAt(b, foe.x, foe.y) === 'H' && steps === 0) { hurt(b, foe, 3, 'sambal spill'); events.push({ type: 'hazard', unit: foe, dmg: 3 }); }
  }
  if (foe.hp <= 0) { checkEnd(b); return events; }
  const inRange = allies.filter((a) => canAttack(b, foe, a)).sort((p, q) => p.hp - q.hp)[0];
  if (inRange) {
    const r = resolveAttack(b, foe, inRange);
    events.push(...r.events);
  } else if (defend) {
    const stall = b.stalls.find((s) => s.hp > 0 && Math.abs(s.x - foe.x) + Math.abs(s.y - foe.y) === 1);
    if (stall) {
      stall.hp = Math.max(0, stall.hp - foe.dmg);
      events.push({ type: 'stallhit', stall, dmg: foe.dmg });
      log(b, `${foe.name} smashes a stall for ${foe.dmg}! Stall ${stall.hp}/${stall.maxHp}.`);
      if (stall.hp <= 0) { b.terrain[stall.y][stall.x] = '.'; log(b, 'A stall collapses into crates and chili!'); }
      checkEnd(b);
    }
  }
  return events;
}

export function checkEnd(b) {
  if (b.result) return b.result;
  const alliesLeft = alive(b, 'ally').length;
  const foesLeft = alive(b, 'foe').length;
  const bossMap = b.mapIndex === MAPS.length - 1;
  const bossDead = bossMap && !b.units.some((u) => u.classId === 'boss' && u.hp > 0);
  const stallsLost = b.stalls.filter((s) => s.hp <= 0).length;
  if (alliesLeft === 0) b.result = { win: false, reason: 'The squad is scattered. The pests take the lane.' };
  else if (b.map.objective.startsWith('Defend') && stallsLost >= 2) b.result = { win: false, reason: 'Two stalls smashed — the market closes early.' };
  else if (bossDead) b.result = { win: true, reason: 'RAJA TIKUS flees down the drain. The market is yours!' };
  else if (foesLeft === 0) b.result = { win: true, reason: 'Every pest routed. Stalls safe, sambal hot.' };
  if (b.result) {
    const standing = alliesLeft;
    b.result.stars = b.result.win ? Math.min(3, 1 + (standing >= 5 ? 1 : 0) + (b.round <= 6 && stallsLost === 0 ? 1 : 0)) : 0;
    b.result.gold = b.result.win ? Math.round(b.map.reward * b.diff.gold) + b.kills * 5 : 15;
    b.score += b.result.win ? 500 + standing * 100 + b.result.stars * 250 : 0;
    log(b, b.result.win ? `VICTORY ★${b.result.stars} · +${b.result.gold} gold` : 'DEFEAT — regroup at the spice sacks.');
  }
  return b.result;
}
