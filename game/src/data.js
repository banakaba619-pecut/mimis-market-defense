// data.js — every class, foe, map, gear item and name in Mimi's Market Defense.
export const GRID_W = 10;
export const GRID_H = 7;

export const TERRAIN = {
  '.': { name: 'Cobbles', desc: 'Open market lane.' },
  S: { name: 'Stall', desc: 'COVER: blocks shots; defender beside it -20% to be hit, -2 dmg.' },
  H: { name: 'Sambal spill', desc: 'HAZARD: ending here burns 3 HP, +1 Sambal Heat.' },
  C: { name: 'Cart', desc: 'PUSHABLE blocker. Broom Sweep shoves it (and foes) 2 tiles.' },
  R: { name: 'Roof', desc: 'ELEVATION: +1 range, +15% hit, +1 dmg from up here.' },
  K: { name: 'Crates', desc: 'COVER tile: stand here, ranged hits -20%, -2 dmg.' },
  P: { name: 'Spice sacks', desc: 'Ending here: +8 morale, freshness restored.' },
  '~': { name: 'Drain', desc: 'Slow: costs 2 move to enter.' },
};

// Six market defenders — silhouette, colour and job all differ at a glance.
export const CLASSES = [
  { id: 'mimi', name: 'Mimi', role: 'Captain Cat', hp: 24, move: 4, range: 1, dmg: 7, speed: 9, color: '#f28c28', dark: '#9a4d08',
    ability: 'Rally Purr', abilityDesc: 'Heal adjacent allies 5, +12 morale.', glyph: 'CAT' },
  { id: 'sari', name: 'Sari', role: 'Chili Thrower', hp: 17, move: 3, range: 3, dmg: 6, speed: 7, color: '#e23b2e', dark: '#7c1408',
    ability: 'Sambal Bomb', abilityDesc: 'AoE 4 dmg to target + neighbours, +2 Heat.', glyph: 'CHILI' },
  { id: 'bimo', name: 'Bimo', role: 'Broom Sweeper', hp: 21, move: 5, range: 1, dmg: 5, speed: 8, color: '#2e9e6b', dark: '#14532d',
    ability: 'Broom Sweep', abilityDesc: 'Hit + push every adjacent foe 2 tiles.', glyph: 'BROOM' },
  { id: 'nenek', name: 'Nenek', role: 'Basket Guard', hp: 32, move: 3, range: 1, dmg: 5, speed: 4, color: '#8b5cf6', dark: '#4c1d95',
    ability: 'Basket Wall', abilityDesc: 'Shield self + adjacent allies for 6.', glyph: 'BASKET' },
  { id: 'dedi', name: 'Pak Dedi', role: 'Fishmonger', hp: 25, move: 3, range: 2, dmg: 8, speed: 5, color: '#1d7fb8', dark: '#0b3d5c',
    ability: 'Fish Toss', abilityDesc: 'Range 3: 5 dmg, foe slowed (-2 move) 2 rounds.', glyph: 'FISH' },
  { id: 'kiki', name: 'Kiki', role: 'Kid Slinger', hp: 15, move: 4, range: 4, dmg: 5, speed: 10, color: '#f2c230', dark: '#8a6408',
    ability: 'Double Sling', abilityDesc: 'Two shots at 70% for 4 dmg each.', glyph: 'SLING' },
];

export const FOES = {
  rat:    { name: 'Rat Scavenger', hp: 13, move: 4, range: 1, dmg: 5, speed: 8, color: '#7d8590', dark: '#3d444d', glyph: 'RAT', score: 100 },
  crow:   { name: 'Crow Snatcher', hp: 11, move: 5, range: 2, dmg: 4, speed: 9, color: '#2b2f4a', dark: '#12142a', glyph: 'CROW', score: 120 },
  monkey: { name: 'Monkey Thief', hp: 15, move: 5, range: 1, dmg: 6, speed: 9, color: '#a16207', dark: '#573a04', glyph: 'MONKEY', score: 150 },
  boar:   { name: 'Boar Bruiser', hp: 24, move: 3, range: 1, dmg: 8, speed: 4, color: '#9a5b3c', dark: '#4a2a16', glyph: 'BOAR', score: 220 },
  snake:  { name: 'Drain Snake', hp: 12, move: 4, range: 2, dmg: 5, speed: 7, color: '#3f9e4d', dark: '#14532d', glyph: 'SNAKE', score: 160 },
  boss:   { name: 'RAJA TIKUS', hp: 68, move: 3, range: 1, dmg: 10, speed: 6, color: '#5b21b6', dark: '#2e1065', glyph: 'BOSS', score: 1500 },
};

const M = (name, time, objective, foes, rows, reward) => ({ name, time, objective, foes, rows, reward });
export const MAPS = [
  M('First Bell Lane', '05:40', 'Rout every pest', ['rat', 'rat', 'rat', 'crow'],
    ['....S.....', '.K....H...', '....C.....', '..P....S..', '....~~....', '.S....K...', '.....H....'], 60),
  M('Chili Row', '06:05', 'Rout every pest', ['rat', 'rat', 'crow', 'crow', 'rat'],
    ['..H..S....', '.S...H..K.', '....C.....', '.K..HH..S.', '.....C....', '..S....H..', '....K..S..'], 75),
  M('Fish Stall Corner', '06:30', 'Defend the stalls: rout pests, lose <2 stalls', ['rat', 'monkey', 'rat', 'crow', 'rat'],
    ['....S..K..', '.K....~~..', '..S..C....', '....P...S.', '.C....H...', '....S.....', '..K...~~S.'], 90),
  M('Rooftop Awnings', '06:55', 'Rout every pest', ['crow', 'crow', 'rat', 'monkey', 'rat'],
    ['..RR..S...', '.K.RR.....', '....C..H..', '.S....RR..', '.....RR.K.', '..H...C...', '.K..S.....'], 105),
  M('Drain Crossing', '07:20', 'Rout every pest', ['snake', 'rat', 'snake', 'crow', 'monkey'],
    ['....~~.S..', '.S..~~....', '..K.~~..C.', '....~~.P..', '.C..~~....', '....~~..S.', '..H.~~.K..'], 120),
  M('Cart Jam Alley', '07:45', 'Defend the stalls: rout pests, lose <2 stalls', ['boar', 'rat', 'rat', 'crow', 'monkey', 'rat'],
    ['.S..C..K..', '....C.....', '..K...S...', '.C..P..C..', '.....C....', '..S...K...', '.K..C..S..'], 140),
  M('Spice Sack Square', '08:15', 'Rout every pest', ['monkey', 'monkey', 'rat', 'crow', 'snake', 'rat'],
    ['..P..S....', '.K..P...K.', '....C..H..', '.S..PP....', '..H...C.S.', '....P.....', '.K....S.K.'], 160),
  M('Boar at the Gate', '08:45', 'Rout every pest', ['boar', 'boar', 'rat', 'crow', 'crow'],
    ['....S.....', '.K......K.', '..C....C..', '....HH....', '.S......S.', '..K.PP.K..', '....C.....'], 185),
  M('Crow Parliament', '09:15', 'Defend the stalls: rout pests, lose <2 stalls', ['crow', 'crow', 'crow', 'monkey', 'snake', 'rat'],
    ['.RR..S.RR.', '.K......K.', '..S.C.....', '....P...S.', '.....C....', '.K......K.', '.S..H...S.'], 210),
  M('Sambal Flood', '09:50', 'Rout every pest', ['snake', 'monkey', 'boar', 'rat', 'crow', 'snake'],
    ['..H..S.H..', '.S.HH...K.', '...HH.C...', '.K.HP...S.', '....HH....', '..C..HH.S.', '.K...H....'], 240),
  M('The Last Crates', '10:30', 'Defend the stalls: rout pests, lose <2 stalls', ['boar', 'monkey', 'monkey', 'crow', 'snake', 'rat', 'rat'],
    ['.K..S...K.', '....C.....', '..S...K...', '.C..P...C.', '...K...S..', '..C.......', '.K..S..K..'], 280),
  M('RAJA TIKUS Throne', '11:30', 'Defeat RAJA TIKUS, King of Rats', ['boss', 'rat', 'crow', 'monkey', 'rat'],
    ['....S.....', '.K..HH..K.', '..C....C..', '.S..PP..S.', '....HH....', '.K......K.', '..S.C...S.'], 400),
];

export const GEAR = [
  { id: 'wok', name: 'Iron Wok Lid', cost: 80, desc: 'All defenders +4 max HP.' },
  { id: 'sambal-pot', name: 'Sambal Pot', cost: 90, desc: 'Start each map with +3 Heat.' },
  { id: 'sandals', name: 'Swift Sandals', cost: 100, desc: 'All defenders +1 move.' },
  { id: 'sharp', name: 'Sharpened Ladles', cost: 120, desc: 'All defenders +1 damage.' },
  { id: 'snacks', name: 'Morning Snacks', cost: 70, desc: 'Freshness never decays; +10 morale.' },
  { id: 'banner', name: 'Market Banner', cost: 110, desc: 'Chain Burst +1 dmg per ally.' },
  { id: 'glasses', name: 'Slinger Glasses', cost: 95, desc: 'Ranged attacks +10% hit.' },
  { id: 'basket2', name: 'Reinforced Baskets', cost: 130, desc: 'Stalls +10 HP; guards shield +3.' },
];

export const DIFFICULTIES = [
  { id: 'santai', name: 'SANTAI', foeHp: 0.85, foeDmg: -1, gold: 1.2, desc: 'Gentle pests, generous gold.' },
  { id: 'normal', name: 'NORMAL', foeHp: 1, foeDmg: 0, gold: 1, desc: 'The market as intended.' },
  { id: 'pro', name: 'PASAR PRO', foeHp: 1.25, foeDmg: 2, gold: 1.5, desc: 'Hungry pests, rich rewards.' },
];

export const ALLY_SPAWNS = [[0, 1], [0, 3], [0, 5], [1, 2], [1, 4], [2, 3]];
export const FOE_SPAWNS = [[9, 1], [9, 3], [9, 5], [8, 2], [8, 4], [9, 0], [9, 6], [8, 0]];
