// art.js — hand-drawn canvas silhouettes: six defenders, five pests, market terrain.
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function circle(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); }
function tri(c, x1, y1, x2, y2, x3, y3, fill) {
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.closePath(); c.fillStyle = fill; c.fill();
}
function line(c, x1, y1, x2, y2, stroke, w) {
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = stroke; c.lineWidth = w; c.lineCap = 'round'; c.stroke();
}

// One defender/pest figure centred at (cx, cy), s = tile size. Silhouette first.
export function drawUnitFigure(c, unit, cx, cy, s, t = 0, pose = null) {
  const bob = Math.sin(t / 420 + cx * 0.05) * s * 0.02;
  const y = cy + bob;
  const u = s / 80; // unit scale
  c.save();
  c.translate(cx, y);
  // shadow + team ring
  c.beginPath(); c.ellipse(0, 30 * u, 24 * u, 7 * u, 0, 0, Math.PI * 2);
  c.fillStyle = 'rgba(60,35,10,0.25)'; c.fill();
  c.beginPath(); c.ellipse(0, 30 * u, 25 * u, 8 * u, 0, 0, Math.PI * 2);
  c.strokeStyle = unit.side === 'ally' ? '#0e7c5b' : '#b3261e'; c.lineWidth = 3.5 * u; c.stroke();
  const col = unit.color, dark = unit.dark;
  const skin = '#f2c49b';
  switch (unit.classId) {
    case 'mimi': { // orange tabby captain: ears, stripes, tail, scarf
      const atk = pose === 'attack';
      if (atk) { // lean into the strike, tail up for balance
        c.translate(0, 26 * u); c.rotate(0.17); c.translate(0, -26 * u);
        c.beginPath(); c.moveTo(-14 * u, 24 * u);
        c.quadraticCurveTo(-34 * u, 10 * u, -30 * u, -16 * u);
        c.strokeStyle = col; c.lineWidth = 7 * u; c.lineCap = 'round'; c.stroke();
        circle(c, -30 * u, -17 * u, 4.5 * u, dark);
      } else {
        line(c, 16 * u, 24 * u, 34 * u, 2 * u, col, 7 * u);
      }
      circle(c, 0, 12 * u, 17 * u, col);
      tri(c, -15 * u, -14 * u, -6 * u, -30 * u, -2 * u, -12 * u, col);
      tri(c, 15 * u, -14 * u, 6 * u, -30 * u, 2 * u, -12 * u, col);
      circle(c, 0, -8 * u, 16 * u, col);
      for (const dx of [-8, 0, 8]) line(c, dx * u, -22 * u, dx * u, -15 * u, dark, 3 * u);
      if (atk) { // determined brows slanting down toward the target
        line(c, -11 * u, -16 * u, -3 * u, -12.5 * u, dark, 3.2 * u);
        line(c, 11 * u, -16 * u, 3 * u, -12.5 * u, dark, 3.2 * u);
      }
      circle(c, -6 * u, -9 * u, 2.4 * u, '#1c1c1c'); circle(c, 6 * u, -9 * u, 2.4 * u, '#1c1c1c');
      tri(c, -2.5 * u, -3 * u, 2.5 * u, -3 * u, 0, 0, '#d94f70');
      rr(c, -13 * u, 4 * u, 26 * u, 7 * u, 3 * u); c.fillStyle = '#0e7c5b'; c.fill();
      circle(c, 0, 16 * u, 4 * u, '#ffd94d');
      if (atk) { // raised claw arm, paw open, claw arcs flashing
        line(c, 12 * u, 10 * u, 30 * u, -14 * u, col, 8 * u);
        circle(c, 32 * u, -17 * u, 8 * u, col);
        circle(c, 32 * u, -17 * u, 4.5 * u, '#f7c8d0');
        for (const a of [-0.9, -0.35, 0.2]) {
          c.beginPath();
          c.arc(32 * u, -17 * u, 15 * u, a - 0.42, a + 0.42);
          c.strokeStyle = '#ffffff'; c.lineWidth = 3 * u; c.lineCap = 'round'; c.stroke();
        }
        for (const [dx, dy] of [[38, -26], [41, -16], [38, -6]]) {
          tri(c, dx * u, dy * u, (dx + 7) * u, (dy + 2) * u, dx * u, (dy + 5) * u, '#fff8e6');
        }
      }
      break;
    }
    case 'sari': { // chili thrower: red headscarf, chili in hand, basket of chilies
      rr(c, -13 * u, 2 * u, 26 * u, 28 * u, 8 * u); c.fillStyle = col; c.fill();
      circle(c, 0, -10 * u, 13 * u, skin);
      c.beginPath(); c.arc(0, -13 * u, 14 * u, Math.PI, Math.PI * 2); c.fillStyle = '#b3261e'; c.fill();
      circle(c, 13 * u, -22 * u, 5 * u, '#b3261e');
      circle(c, -5 * u, -10 * u, 2 * u, '#1c1c1c'); circle(c, 5 * u, -10 * u, 2 * u, '#1c1c1c');
      line(c, 12 * u, 8 * u, 26 * u, -8 * u, skin, 6 * u);
      c.beginPath(); c.ellipse(29 * u, -14 * u, 5 * u, 11 * u, 0.6, 0, Math.PI * 2); c.fillStyle = '#e23b2e'; c.fill();
      line(c, 26 * u, -23 * u, 30 * u, -28 * u, '#2e9e6b', 3.5 * u);
      rr(c, -24 * u, 16 * u, 18 * u, 14 * u, 3 * u); c.fillStyle = '#b07a3f'; c.fill();
      circle(c, -19 * u, 15 * u, 4 * u, '#e23b2e'); circle(c, -12 * u, 14 * u, 4 * u, '#f28c28');
      break;
    }
    case 'bimo': { // broom sweeper: tall broom, green shirt, cap
      line(c, 18 * u, 30 * u, 10 * u, -26 * u, '#8a5a2b', 5 * u);
      tri(c, 2 * u, -24 * u, 20 * u, -30 * u, 13 * u, -8 * u, '#e8c766');
      rr(c, -13 * u, 0, 26 * u, 30 * u, 8 * u); c.fillStyle = col; c.fill();
      circle(c, 0, -13 * u, 13 * u, skin);
      rr(c, -14 * u, -27 * u, 28 * u, 8 * u, 4 * u); c.fillStyle = '#14532d'; c.fill();
      rr(c, 6 * u, -21 * u, 16 * u, 4 * u, 2 * u); c.fillStyle = '#14532d'; c.fill();
      circle(c, -5 * u, -13 * u, 2 * u, '#1c1c1c'); circle(c, 5 * u, -13 * u, 2 * u, '#1c1c1c');
      line(c, 10 * u, 10 * u, 16 * u, -2 * u, skin, 6 * u);
      break;
    }
    case 'nenek': { // basket guard: huge woven basket shield, purple kebaya, bun
      rr(c, -12 * u, 4 * u, 24 * u, 26 * u, 8 * u); c.fillStyle = col; c.fill();
      circle(c, -2 * u, -12 * u, 12 * u, skin);
      circle(c, -12 * u, -22 * u, 6 * u, '#e8e8e8');
      c.beginPath(); c.arc(-2 * u, -15 * u, 12.5 * u, Math.PI * 1.05, Math.PI * 1.95); c.fillStyle = '#d9d9d9'; c.fill();
      circle(c, -7 * u, -12 * u, 2 * u, '#1c1c1c'); circle(c, 3 * u, -12 * u, 2 * u, '#1c1c1c');
      // the basket: big trapezoid with weave lines
      c.beginPath();
      c.moveTo(8 * u, -16 * u); c.lineTo(30 * u, -10 * u); c.lineTo(26 * u, 28 * u); c.lineTo(10 * u, 28 * u);
      c.closePath(); c.fillStyle = '#c98d45'; c.fill(); c.strokeStyle = '#7c4a12'; c.lineWidth = 2.5 * u; c.stroke();
      for (let i = 0; i < 4; i++) line(c, (9 + i) * u, (-4 + i * 9) * u, (29 - i) * u, (2 + i * 9) * u, '#7c4a12', 2 * u);
      circle(c, 19 * u, -14 * u, 5 * u, '#e23b2e'); circle(c, 26 * u, -11 * u, 4 * u, '#2e9e6b');
      break;
    }
    case 'dedi': { // fishmonger: blue apron, big fish over shoulder
      rr(c, -14 * u, 0, 28 * u, 30 * u, 8 * u); c.fillStyle = '#f4f1e6'; c.fill();
      rr(c, -11 * u, 6 * u, 22 * u, 24 * u, 4 * u); c.fillStyle = col; c.fill();
      circle(c, 0, -14 * u, 13 * u, skin);
      rr(c, -13 * u, -28 * u, 26 * u, 7 * u, 3 * u); c.fillStyle = '#0b3d5c'; c.fill();
      circle(c, -5 * u, -14 * u, 2 * u, '#1c1c1c'); circle(c, 5 * u, -14 * u, 2 * u, '#1c1c1c');
      c.beginPath(); c.ellipse(24 * u, -2 * u, 9 * u, 17 * u, 0.5, 0, Math.PI * 2); c.fillStyle = '#7fc4e8'; c.fill();
      tri(c, 30 * u, -18 * u, 40 * u, -28 * u, 36 * u, -10 * u, '#1d7fb8');
      circle(c, 20 * u, -12 * u, 2.4 * u, '#0b3d5c');
      line(c, 12 * u, 12 * u, 22 * u, 4 * u, skin, 6 * u);
      break;
    }
    case 'kiki': { // kid slinger: small, yellow tee, slingshot raised
      rr(c, -10 * u, 8 * u, 20 * u, 22 * u, 7 * u); c.fillStyle = col; c.fill();
      circle(c, 0, -4 * u, 12 * u, skin);
      c.beginPath(); c.arc(0, -8 * u, 12.5 * u, Math.PI, Math.PI * 2); c.fillStyle = '#3a2a18'; c.fill();
      circle(c, -4.5 * u, -4 * u, 2 * u, '#1c1c1c'); circle(c, 4.5 * u, -4 * u, 2 * u, '#1c1c1c');
      line(c, 8 * u, 14 * u, 22 * u, -6 * u, skin, 5.5 * u);
      line(c, 22 * u, -6 * u, 17 * u, -18 * u, '#8a5a2b', 4 * u);
      line(c, 22 * u, -6 * u, 28 * u, -18 * u, '#8a5a2b', 4 * u);
      line(c, 17 * u, -18 * u, 28 * u, -18 * u, '#b3261e', 2.5 * u);
      circle(c, 22.5 * u, -19 * u, 3.5 * u, '#8d8d8d');
      break;
    }
    case 'rat': case 'boss': { // rat / Raja Tikus: long tail, ears, crown + robe for boss
      const boss = unit.classId === 'boss';
      const k = boss ? 1.45 : 1;
      const fur = boss ? '#8a93a1' : col; // grey rat fur, purple only on the robe
      c.scale(k, k);
      if (boss) { // royal robe flaring behind the body
        c.beginPath();
        c.moveTo(-13 * u, -6 * u); c.lineTo(13 * u, -6 * u); c.lineTo(22 * u, 32 * u); c.lineTo(-22 * u, 32 * u);
        c.closePath(); c.fillStyle = col; c.fill();
        c.strokeStyle = '#ffd94d'; c.lineWidth = 2.5 * u; c.stroke();
      }
      c.beginPath(); c.moveTo(14 * u, 26 * u);
      c.quadraticCurveTo(38 * u, 30 * u, 36 * u, 4 * u);
      c.strokeStyle = '#d9a0a8'; c.lineWidth = 4.5 * u; c.stroke();
      c.beginPath(); c.ellipse(0, 14 * u, 19 * u, 15 * u, 0, 0, Math.PI * 2); c.fillStyle = fur; c.fill();
      circle(c, -8 * u, -8 * u, 8 * u, fur); circle(c, 8 * u, -8 * u, 8 * u, fur);
      circle(c, -8 * u, -8 * u, 4 * u, '#e8b4bc'); circle(c, 8 * u, -8 * u, 4 * u, '#e8b4bc');
      c.beginPath(); c.ellipse(0, -2 * u, 14 * u, 12 * u, 0, 0, Math.PI * 2); c.fillStyle = fur; c.fill();
      tri(c, -7 * u, 4 * u, 7 * u, 4 * u, 0, 15 * u, '#aab2bb');
      circle(c, 0, 13 * u, 3 * u, '#d94f70');
      circle(c, -6 * u, -4 * u, 2.6 * u, '#b3261e'); circle(c, 6 * u, -4 * u, 2.6 * u, '#b3261e');
      rr(c, -4 * u, 13 * u, 8 * u, 6 * u, 1 * u); c.fillStyle = '#fff'; c.fill();
      if (unit.classId === 'boss') {
        tri(c, -13 * u, -16 * u, -13 * u, -30 * u, -5 * u, -19 * u, '#ffd94d');
        tri(c, -5 * u, -19 * u, 0, -34 * u, 5 * u, -19 * u, '#ffd94d');
        tri(c, 5 * u, -19 * u, 13 * u, -30 * u, 13 * u, -16 * u, '#ffd94d');
        rr(c, -14 * u, -19 * u, 28 * u, 6 * u, 2 * u); c.fillStyle = '#f2c230'; c.fill();
        circle(c, 0, -16 * u, 3.5 * u, '#e23b2e');
        rr(c, -16 * u, 8 * u, 32 * u, 8 * u, 3 * u); c.fillStyle = '#ffd94d'; c.fill();
      }
      break;
    }
    case 'crow': { // crow: black body, spread wings, orange beak
      tri(c, -8 * u, 0, -34 * u, -18 * u, -26 * u, 14 * u, dark);
      tri(c, 8 * u, 0, 34 * u, -18 * u, 26 * u, 14 * u, dark);
      c.beginPath(); c.ellipse(0, 10 * u, 14 * u, 18 * u, 0, 0, Math.PI * 2); c.fillStyle = col; c.fill();
      circle(c, 0, -12 * u, 11 * u, col);
      tri(c, -4 * u, -8 * u, 4 * u, -8 * u, 0, 4 * u, '#f28c28');
      circle(c, -5 * u, -14 * u, 2.4 * u, '#ffd94d'); circle(c, 5 * u, -14 * u, 2.4 * u, '#ffd94d');
      tri(c, -7 * u, 24 * u, 7 * u, 24 * u, 0, 34 * u, dark);
      break;
    }
    case 'monkey': { // monkey thief: ears, curled tail, stolen banana
      c.beginPath(); c.moveTo(14 * u, 24 * u);
      c.quadraticCurveTo(36 * u, 18 * u, 30 * u, -8 * u);
      c.strokeStyle = dark; c.lineWidth = 5 * u; c.stroke();
      rr(c, -13 * u, 2 * u, 26 * u, 28 * u, 10 * u); c.fillStyle = col; c.fill();
      c.beginPath(); c.ellipse(0, 16 * u, 9 * u, 11 * u, 0, 0, Math.PI * 2); c.fillStyle = '#f2d5a8'; c.fill();
      circle(c, -15 * u, -12 * u, 7 * u, col); circle(c, 15 * u, -12 * u, 7 * u, col);
      circle(c, 0, -12 * u, 14 * u, col);
      c.beginPath(); c.ellipse(0, -9 * u, 10 * u, 9 * u, 0, 0, Math.PI * 2); c.fillStyle = '#f2d5a8'; c.fill();
      circle(c, -4.5 * u, -13 * u, 2 * u, '#1c1c1c'); circle(c, 4.5 * u, -13 * u, 2 * u, '#1c1c1c');
      c.beginPath(); c.arc(-22 * u, 2 * u, 12 * u, 0.4, 2.2); c.strokeStyle = '#ffd94d'; c.lineWidth = 6 * u; c.stroke();
      break;
    }
    case 'boar': { // boar bruiser: bulky, tusks, snout
      c.beginPath(); c.ellipse(0, 14 * u, 24 * u, 17 * u, 0, 0, Math.PI * 2); c.fillStyle = col; c.fill();
      tri(c, -16 * u, -12 * u, -10 * u, -26 * u, -4 * u, -12 * u, dark);
      tri(c, 16 * u, -12 * u, 10 * u, -26 * u, 4 * u, -12 * u, dark);
      circle(c, 0, -4 * u, 17 * u, col);
      for (const dx of [-6, 0, 6]) line(c, dx * u, -20 * u, dx * u, -13 * u, dark, 3.5 * u);
      c.beginPath(); c.ellipse(0, 6 * u, 10 * u, 7 * u, 0, 0, Math.PI * 2); c.fillStyle = '#d9a0a8'; c.fill();
      circle(c, -3.5 * u, 6 * u, 2 * u, '#7c2d3e'); circle(c, 3.5 * u, 6 * u, 2 * u, '#7c2d3e');
      tri(c, -13 * u, 8 * u, -9 * u, 8 * u, -14 * u, -4 * u, '#fff8e6');
      tri(c, 13 * u, 8 * u, 9 * u, 8 * u, 14 * u, -4 * u, '#fff8e6');
      circle(c, -8 * u, -7 * u, 2.6 * u, '#1c1c1c'); circle(c, 8 * u, -7 * u, 2.6 * u, '#1c1c1c');
      break;
    }
    case 'snake': { // drain snake: coils, raised head, tongue
      c.beginPath(); c.ellipse(0, 24 * u, 22 * u, 9 * u, 0, 0, Math.PI * 2); c.fillStyle = dark; c.fill();
      c.beginPath(); c.ellipse(0, 17 * u, 16 * u, 8 * u, 0, 0, Math.PI * 2); c.fillStyle = col; c.fill();
      c.beginPath(); c.moveTo(0, 16 * u); c.quadraticCurveTo(-4 * u, -6 * u, 2 * u, -16 * u);
      c.strokeStyle = col; c.lineWidth = 11 * u; c.lineCap = 'round'; c.stroke();
      c.beginPath(); c.ellipse(4 * u, -18 * u, 11 * u, 8 * u, 0.3, 0, Math.PI * 2); c.fillStyle = col; c.fill();
      circle(c, 0, -20 * u, 2.4 * u, '#ffd94d'); circle(c, 9 * u, -19 * u, 2.4 * u, '#ffd94d');
      line(c, 13 * u, -15 * u, 22 * u, -13 * u, '#e23b2e', 2.5 * u);
      line(c, 22 * u, -13 * u, 26 * u, -17 * u, '#e23b2e', 2 * u);
      line(c, 22 * u, -13 * u, 26 * u, -9 * u, '#e23b2e', 2 * u);
      break;
    }
    default: circle(c, 0, 0, 16 * u, col);
  }
  c.restore();
}

// Terrain tile art. stallHp shows damage on stalls.
export function drawTerrainTile(c, ch, x, y, w, h, stall) {
  const cx = x + w / 2, cy = y + h / 2;
  if (ch === 'S') { // striped awning stall with produce
    rr(c, x + 4, y + h * 0.34, w - 8, h * 0.6, 5); c.fillStyle = '#a86a32'; c.fill();
    c.strokeStyle = '#6d3f12'; c.lineWidth = 2; c.stroke();
    const cols = ['#e23b2e', '#fff3d6'];
    for (let i = 0; i < 6; i++) {
      c.fillStyle = cols[i % 2];
      const ax = x + 2 + (i * (w - 4)) / 6, aw = (w - 4) / 6;
      c.beginPath();
      c.moveTo(ax, y + h * 0.42); c.lineTo(ax + aw * 0.18, y + 6); c.lineTo(ax + aw * 0.82, y + 6); c.lineTo(ax + aw, y + h * 0.42);
      c.closePath(); c.fill();
    }
    rr(c, x + 2, y + h * 0.4, w - 4, 7, 3); c.fillStyle = '#b3261e'; c.fill();
    const produce = ['#f28c28', '#2e9e6b', '#e23b2e', '#ffd94d', '#8b5cf6'];
    produce.forEach((p, i) => circle(c, x + 14 + i * (w - 28) / 4, y + h * 0.58, 6, p));
    produce.forEach((p, i) => circle(c, x + 20 + i * (w - 40) / 3, y + h * 0.78, 5.5, produce[(i + 2) % 5]));
    if (stall && stall.hp < stall.maxHp) {
      rr(c, x + 8, y + h - 12, w - 16, 7, 3); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill();
      rr(c, x + 8, y + h - 12, (w - 16) * (stall.hp / stall.maxHp), 7, 3); c.fillStyle = '#ffd94d'; c.fill();
    }
  } else if (ch === 'H') { // sambal spill: glossy red puddle + chilies
    c.beginPath(); c.ellipse(cx, cy, w * 0.36, h * 0.27, 0.2, 0, Math.PI * 2);
    c.fillStyle = 'rgba(198,32,20,0.82)'; c.fill();
    c.beginPath(); c.ellipse(cx - w * 0.12, cy - h * 0.08, w * 0.15, h * 0.09, 0.2, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,110,80,0.75)'; c.fill();
    for (const [dx, dy] of [[-14, 6], [10, -8], [16, 10]]) {
      c.beginPath(); c.ellipse(cx + dx, cy + dy, 4, 9, 0.7, 0, Math.PI * 2); c.fillStyle = '#e23b2e'; c.fill();
    }
  } else if (ch === 'C') { // pushable wooden cart with sacks + wheels
    rr(c, x + 8, y + h * 0.3, w - 16, h * 0.42, 4); c.fillStyle = '#b07a3f'; c.fill();
    c.strokeStyle = '#6d3f12'; c.lineWidth = 2.5; c.stroke();
    for (let i = 1; i < 4; i++) line(c, x + 8 + (i * (w - 16)) / 4, y + h * 0.3, x + 8 + (i * (w - 16)) / 4, y + h * 0.72, '#6d3f12', 2);
    circle(c, cx - 14, y + h * 0.3, 11, '#e8dcc0'); circle(c, cx + 12, y + h * 0.28, 12, '#d9c9a3');
    circle(c, x + 18, y + h * 0.82, 9, '#5b3a16'); circle(c, x + w - 18, y + h * 0.82, 9, '#5b3a16');
    circle(c, x + 18, y + h * 0.82, 3.5, '#e8c766'); circle(c, x + w - 18, y + h * 0.82, 3.5, '#e8c766');
    line(c, x + w - 10, y + h * 0.45, x + w + 2, y + h * 0.3, '#6d3f12', 4);
  } else if (ch === 'R') { // raised roof platform: side face, ridge, elevation chevrons
    // cast shadow + the platform's front face, so the tile reads as higher ground
    rr(c, x + 6, y + 12, w - 6, h - 8, 6); c.fillStyle = 'rgba(80,40,8,0.35)'; c.fill();
    c.beginPath();
    c.moveTo(x + 4, y + h - 16); c.lineTo(x + w - 4, y + h - 16);
    c.lineTo(x + w - 10, y + h - 2); c.lineTo(x + 10, y + h - 2);
    c.closePath(); c.fillStyle = '#8a3a1c'; c.fill();
    for (let i = 0; i < 5; i++) line(c, x + 14 + i * (w - 28) / 4, y + h - 15, x + 12 + i * (w - 24) / 4, y + h - 3, 'rgba(60,24,6,0.7)', 2.5);
    // roof deck, lifted toward the top of the tile
    rr(c, x + 3, y + 2, w - 6, h - 18, 6); c.fillStyle = '#d96f45'; c.fill();
    c.strokeStyle = '#7c2d12'; c.lineWidth = 2.5; c.stroke();
    line(c, x + 6, y + 9, x + w - 6, y + 9, '#a34a28', 4); // ridge beam
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(x + 13 + i * (w - 26) / 3, y + 16 + r * (h - 34) / 2, 8, 0, Math.PI);
      c.strokeStyle = 'rgba(124,45,18,0.7)'; c.lineWidth = 2.5; c.stroke();
    }
    // double chevron = elevation, plus a +1 range badge
    tri(c, cx - 11, cy + 8, cx + 11, cy + 8, cx, cy - 6, 'rgba(255,243,214,0.95)');
    tri(c, cx - 11, cy + 18, cx + 11, cy + 18, cx, cy + 4, 'rgba(255,243,214,0.75)');
    circle(c, x + w - 15, y + 16, 11, '#0b4f4a');
    c.font = '900 11px "Segoe UI", system-ui, sans-serif';
    c.fillStyle = '#ffd94d'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('+1', x + w - 15, y + 16.5);
  } else if (ch === 'K') { // crates
    rr(c, x + 8, y + h * 0.42, w * 0.52, h * 0.5, 3); c.fillStyle = '#c98d45'; c.fill();
    c.strokeStyle = '#7c4a12'; c.lineWidth = 2.5; c.stroke();
    line(c, x + 8, y + h * 0.42, x + 8 + w * 0.52, y + h * 0.92, '#7c4a12', 2);
    line(c, x + 8 + w * 0.52, y + h * 0.42, x + 8, y + h * 0.92, '#7c4a12', 2);
    rr(c, x + w * 0.44, y + h * 0.16, w * 0.46, h * 0.44, 3); c.fillStyle = '#b07a3f'; c.fill(); c.stroke();
    circle(c, x + w * 0.62, y + h * 0.14, 6, '#f28c28'); circle(c, x + w * 0.78, y + h * 0.12, 6, '#e23b2e');
  } else if (ch === 'P') { // spice sacks: turmeric, chili, pandan mounds
    const mounds = [['#f2c230', -18], ['#e23b2e', 0], ['#2e9e6b', 18]];
    for (const [col, dx] of mounds) {
      c.beginPath(); c.ellipse(cx + dx, cy + 12, 15, 10, 0, 0, Math.PI * 2); c.fillStyle = '#e8dcc0'; c.fill();
      tri(c, cx + dx - 11, cy + 10, cx + dx + 11, cy + 10, cx + dx, cy - 12, col);
    }
  } else if (ch === '~') { // drain channel
    rr(c, x + 2, y + h * 0.3, w - 4, h * 0.4, 8); c.fillStyle = '#5db8d6'; c.fill();
    c.strokeStyle = '#1d7fb8'; c.lineWidth = 2; c.stroke();
    for (let i = 0; i < 3; i++) {
      c.beginPath(); c.arc(x + 16 + i * (w - 32) / 2, cy, 7, Math.PI * 0.15, Math.PI * 0.85);
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2.5; c.stroke();
    }
  }
}
export { rr as roundRectPath, circle as fillCircle };
