// Little Leaps — procedural painterly art (canvas 2D)
'use strict';

const W = 800, H = 600, TABLE_Y = 530;

const PAL = {
  wallA: '#c8942c', wallB: '#b98222', wallC: '#d6a640',
  table: '#efe2c6', tableDark: '#d9c7a3',
  furLight: '#f7e7c4', fur: '#e6c793', furMid: '#d3aa70', furDark: '#a87a45',
  tip: '#2a2321', chel: '#1c1817', rim: '#ebc53c', eye: '#120e10',
};

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Painterly backdrop (generated once) ----------
function makeBackdrop() {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const r = mulberry32(7);
  const grad = g.createLinearGradient(0, 0, 0, TABLE_Y);
  grad.addColorStop(0, '#c08a26'); grad.addColorStop(1, '#cf9c35');
  g.fillStyle = grad; g.fillRect(0, 0, W, TABLE_Y);
  const wallCols = ['#d7a843', '#b57f20', '#c99530', '#e0b456', '#a9731b', '#c48c2a'];
  for (let i = 0; i < 2600; i++) {
    const x = r() * W, y = r() * TABLE_Y, len = 10 + r() * 40;
    g.strokeStyle = wallCols[(r() * wallCols.length) | 0];
    g.globalAlpha = 0.12 + r() * 0.18;
    g.lineWidth = 1 + r() * 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (r() - 0.5) * 4); g.stroke();
  }
  // table
  g.globalAlpha = 1;
  const tg = g.createLinearGradient(0, TABLE_Y, 0, H);
  tg.addColorStop(0, '#f3e7cd'); tg.addColorStop(1, '#e2d0aa');
  g.fillStyle = tg; g.fillRect(0, TABLE_Y, W, H - TABLE_Y);
  const tCols = ['#fbf3df', '#d8c39b', '#e9d9b6', '#c9b48a', '#f6ead0'];
  for (let i = 0; i < 1200; i++) {
    const x = r() * W, y = TABLE_Y + r() * (H - TABLE_Y), len = 14 + r() * 50;
    g.strokeStyle = tCols[(r() * tCols.length) | 0];
    g.globalAlpha = 0.2 + r() * 0.3; g.lineWidth = 1 + r() * 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (r() - 0.5) * 3); g.stroke();
  }
  g.globalAlpha = 0.35; g.fillStyle = '#8a5c1c'; g.fillRect(0, TABLE_Y - 2, W, 3);
  g.globalAlpha = 1;
  return c;
}

// cork texture pattern
function makeCorkTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d'); const r = mulberry32(21);
  g.fillStyle = '#7b5232'; g.fillRect(0, 0, 128, 128);
  const cols = ['#8f6340', '#5e3b22', '#a2764f', '#6d4628'];
  for (let i = 0; i < 400; i++) {
    g.fillStyle = cols[(r() * cols.length) | 0]; g.globalAlpha = 0.5 + r() * 0.5;
    g.beginPath(); g.ellipse(r() * 128, r() * 128, 1 + r() * 5, 1 + r() * 3, r() * 3, 0, 7); g.fill();
  }
  return c;
}

// ---------- Helpers ----------
function fuzzLine(g, x1, y1, x2, y2, count, len, rand, colors, alpha = 0.8) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  for (let i = 0; i < count; i++) {
    const t = rand(), side = rand() < 0.5 ? -1 : 1;
    const px = x1 + dx * t, py = y1 + dy * t;
    const l = len * (0.5 + rand() * 0.8);
    g.strokeStyle = colors[(rand() * colors.length) | 0];
    g.globalAlpha = alpha * (0.5 + rand() * 0.5);
    g.beginPath(); g.moveTo(px, py);
    g.lineTo(px + nx * side * l + dx / L * l * 0.6, py + ny * side * l + dy / L * l * 0.6);
    g.stroke();
  }
  g.globalAlpha = 1;
}

// ---------- Spider ----------
// Drawn front-facing, feet at (0,0), in unit space scaled by s.
function drawSpider(g, x, y, s, o) {
  o = o || {};
  const walk = o.walk || 0, crouch = o.crouch || 0, phase = o.legPhase || 0;
  const t = o.time || 0;
  const lookX = o.lookX || 0, lookY = o.lookY || 0;
  if (o.ghost) { drawGhostSpider(g, x, y, s); return; }
  const rand = mulberry32(1234);
  g.save();
  g.translate(x, y); g.scale(s, s);

  if (o.shadow) {
    g.fillStyle = 'rgba(60,35,10,0.22)';
    g.beginPath(); g.ellipse(0, 4, 135, 16, 0, 0, Math.PI * 2); g.fill();
  }

  const breathe = Math.sin(t * 2.2) * 1.5;
  const bodyY = -64 + crouch * 16 + breathe;

  // legs
  // leg geometry: knee (up & out), mid joint (out & down), tip on the ground
  const KN = [[60, -30], [90, -38], [116, -30], [136, -18]];
  const MD = [[74, 22], [120, 6], [148, 10], [164, 22]];
  const TP = [[68, 0], [116, -2], [150, -6], [170, -10]];
  const legs = [];
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const ph = phase + i * 1.7 + (sd > 0 ? Math.PI : 0);
      const lift = Math.max(0, Math.sin(ph)) * walk;
      const sw = Math.cos(ph) * 7 * walk;
      legs.push({ sd, i,
        ax: sd * (26 + i * 6), ay: bodyY + 12 + i * 2,
        kx: sd * KN[i][0], ky: bodyY + KN[i][1] - crouch * 10 - lift * 6,
        mx: sd * MD[i][0] + sw * 0.6, my: bodyY + MD[i][1] - lift * 10 + crouch * 6,
        tx: sd * TP[i][0] + sw, ty: TP[i][1] - lift * 14 });
    }
  }
  const drawLeg = (L) => {
    const lr = mulberry32(100 + L.i * 10 + (L.sd > 0 ? 5 : 0));
    const back = L.i >= 2;
    const { mx, my } = L;
    g.lineCap = 'round'; g.lineJoin = 'round';
    const path = () => { g.beginPath(); g.moveTo(L.ax, L.ay); g.lineTo(L.kx, L.ky); g.lineTo(mx, my); g.lineTo(L.tx, L.ty); };
    // dark velvety legs
    const lw = 14.5 - L.i * 1.3;   // front legs are the thickest
    g.strokeStyle = back ? '#0e0d0d' : '#121010'; g.lineWidth = lw; path(); g.stroke();
    g.strokeStyle = back ? '#26221f' : '#2e2926'; g.lineWidth = lw - 4;
    g.beginPath(); g.moveTo(L.ax, L.ay); g.lineTo(L.kx, L.ky); g.lineTo(mx, my); g.stroke();
    g.lineWidth = lw - 6.5; g.beginPath(); g.moveTo(mx, my); g.lineTo(L.tx, L.ty); g.stroke();
    // slim the lower leg toward the foot
    g.strokeStyle = back ? '#0e0d0d' : '#121010'; g.lineWidth = lw - 4.5;
    g.beginPath(); g.moveTo(L.tx + (mx - L.tx) * 0.35, L.ty + (my - L.ty) * 0.35); g.lineTo(L.tx, L.ty); g.stroke();
    // soft sheen along the top
    g.strokeStyle = 'rgba(150,140,135,0.35)'; g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(L.ax, L.ay - 3); g.lineTo(L.kx, L.ky - 3); g.lineTo(mx + L.sd * 2, my - 2); g.stroke();
    // white hair bands at the joints (regal markings)
    const band = (px, py, qx, qy, at, wid) => {
      const dx = qx - px, dy = qy - py, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      const bx = px + dx * at, by = py + dy * at;
      for (let k = 0; k < 10; k++) {
        const off = (lr() - 0.5) * wid, side = lr() < 0.5 ? -1 : 1, len = 3 + lr() * 5;
        const sx = bx + ux * off - uy * side * 2, sy = by + uy * off + ux * side * 2;
        g.strokeStyle = lr() < 0.75 ? '#efece5' : '#9d978f'; g.globalAlpha = 0.55 + lr() * 0.3; g.lineWidth = 1.1;
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - uy * side * len + ux * 3, sy + ux * side * len + uy * 3); g.stroke();
      }
      g.globalAlpha = 1;
    };
    band(L.kx, L.ky, mx, my, 0.15, 8);
    band(mx, my, L.tx, L.ty, 0.18, 7);
    // sparse dark-grey fuzz
    g.lineWidth = 1;
    const furC = ['#4a4441', '#1a1817', '#6b6460'];
    fuzzLine(g, L.ax, L.ay, L.kx, L.ky, 9, 5, lr, furC, 0.7);
    fuzzLine(g, L.kx, L.ky, mx, my, 10, 6, lr, furC, 0.7);
    fuzzLine(g, mx, my, L.tx, L.ty, 9, 5, lr, furC, 0.7);
    // a few long setae
    g.strokeStyle = '#0d0c0c'; g.lineWidth = 1; g.globalAlpha = 0.7;
    for (let k = 0; k < 3; k++) {
      const tt = 0.2 + lr() * 0.7; const px = L.kx + (mx - L.kx) * tt, py = L.ky + (my - L.ky) * tt;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + L.sd * (5 + lr() * 7), py - 6 - lr() * 7); g.stroke();
    }
    g.globalAlpha = 1;
  };
  legs.slice().sort((a, b) => b.i - a.i).forEach(drawLeg);

  // abdomen peeking behind (shows fullness)
  const full = o.fullness == null ? 0.6 : o.fullness;
  // black abdomen with white spots
  const aw = 38 + full * 10, ah = 26 + full * 8, ay0 = bodyY - 30;
  g.fillStyle = '#1b1918';
  g.beginPath(); g.ellipse(0, ay0, aw, ah, 0, Math.PI, Math.PI * 2); g.fill();
  g.fillStyle = '#f2efe8';
  for (const [sx, sy, r] of [[-20, -14, 5], [20, -14, 5], [-9, -22, 3.5], [9, -22, 3.5], [0, -6, 4]]) {
    g.beginPath(); g.ellipse(sx * (aw / 44), ay0 + sy * (ah / 30), r, r * 0.8, 0, 0, Math.PI * 2); g.fill();
  }

  // cephalothorax: velvety black
  const bg = g.createRadialGradient(-16, bodyY - 24, 4, 0, bodyY, 62);
  bg.addColorStop(0, '#57504c'); bg.addColorStop(0.5, '#2a2624'); bg.addColorStop(1, '#141212');
  g.fillStyle = bg;
  g.beginPath(); g.ellipse(0, bodyY, 56, 50, 0, 0, Math.PI * 2); g.fill();
  // fuzzy rim: mostly dark, white along the lower sides
  g.lineWidth = 1.5;
  for (let k = 0; k < 120; k++) {
    const a = (k / 120) * Math.PI * 2 + rand() * 0.05;
    const px = Math.cos(a) * 54, py = bodyY + Math.sin(a) * 48;
    const l = 5 + rand() * 7;
    const sideLow = Math.sin(a) > 0.1 && Math.abs(Math.cos(a)) > 0.45;
    g.strokeStyle = sideLow ? (rand() < 0.75 ? '#f3f0e9' : '#9c958f') : (rand() < 0.7 ? '#3d3835' : '#0f0e0e');
    g.globalAlpha = 0.85;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke();
  }
  // interior fur strokes
  for (let k = 0; k < 70; k++) {
    const a = rand() * Math.PI * 2, rr = rand() * 44;
    const px = Math.cos(a) * rr, py = bodyY + Math.sin(a) * rr * 0.9;
    g.strokeStyle = rand() < 0.5 ? '#6a625d' : '#0f0e0e'; g.globalAlpha = 0.35;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * 6, py + Math.sin(a) * 6); g.stroke();
  }
  g.globalAlpha = 1;
  // top setae ("eyelashes")
  g.strokeStyle = '#0c0b0b'; g.lineWidth = 1.5;
  for (let k = 0; k < 18; k++) {
    const px = -40 + k * (80 / 17) + (rand() - 0.5) * 3;
    const baseY = bodyY - Math.sqrt(Math.max(0, 1 - (px / 56) ** 2)) * 48 + 4;
    const len = 16 + rand() * 16;
    const lean = px * 0.25 + (rand() - 0.5) * 6;
    g.beginPath(); g.moveTo(px, baseY);
    g.quadraticCurveTo(px + lean * 0.3, baseY - len * 0.6, px + lean, baseY - len); g.stroke();
  }
  // white "eyebrow" fringe above the main eyes
  g.lineWidth = 1.3;
  for (let k = 0; k < 34; k++) {
    const px = -38 + rand() * 76, baseY = bodyY - 30 - Math.abs(px) * 0.12 + rand() * 4;
    g.strokeStyle = rand() < 0.8 ? '#f6f3ec' : '#a9a29b'; g.globalAlpha = 0.8;
    g.beginPath(); g.moveTo(px, baseY); g.lineTo(px + px * 0.08 + (rand() - 0.5) * 3, baseY - 5 - rand() * 6); g.stroke();
  }
  g.globalAlpha = 1;

  // chelicerae: iridescent black
  const cy = bodyY + 34;
  for (const sd of [-1, 1]) {
    const cg = g.createRadialGradient(sd * 12, cy - 6, 2, sd * 13, cy, 22);
    cg.addColorStop(0, '#2c3a3a'); cg.addColorStop(1, '#0d0c0c');
    g.fillStyle = cg;
    g.beginPath(); g.ellipse(sd * 13, cy, 16, 21, sd * 0.12, 0, Math.PI * 2); g.fill();
    // teal/violet sheen
    const sh = g.createLinearGradient(sd * 6, cy - 14, sd * 20, cy + 10);
    sh.addColorStop(0, 'rgba(90,200,180,0.55)'); sh.addColorStop(0.5, 'rgba(120,110,210,0.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh;
    g.beginPath(); g.ellipse(sd * 11, cy - 4, 7, 13, sd * 0.15, 0, Math.PI * 2); g.fill();
  }
  // white clypeus hairs (mustache under the eyes)
  g.lineWidth = 1.3;
  for (let k = 0; k < 36; k++) {
    const sd = rand() < 0.5 ? -1 : 1;
    const px = sd * (2 + rand() * 26), py = cy - 22 + rand() * 6;
    g.strokeStyle = rand() < 0.8 ? '#f4f1ea' : '#8f8984'; g.globalAlpha = 0.75;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + sd * (1 + rand() * 3), py + 6 + rand() * 6); g.stroke();
  }
  g.globalAlpha = 1;

  // eyes
  const drawEye = (ex, ey, r, big) => {
    g.fillStyle = PAL.rim;
    g.beginPath(); g.arc(ex, ey, r + (big ? 3.2 : 2.2), 0, Math.PI * 2); g.fill();
    const eg = g.createRadialGradient(ex, ey + r * 0.45, r * 0.1, ex, ey, r);
    eg.addColorStop(0, '#6a3a2a'); eg.addColorStop(0.45, '#2a1a18'); eg.addColorStop(1, PAL.eye);
    g.fillStyle = eg; g.beginPath(); g.arc(ex, ey, r, 0, Math.PI * 2); g.fill();
    // moving retina hint
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.beginPath(); g.arc(ex + lookX * r * 0.35, ey + lookY * r * 0.3, r * 0.45, 0, Math.PI * 2); g.fill();
    // highlights
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.beginPath(); g.ellipse(ex - r * 0.32 + lookX * 1.5, ey - r * 0.38 + lookY, r * 0.3, r * 0.22, -0.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(ex + r * 0.35, ey - r * 0.1, r * 0.09, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(210,140,110,0.35)';
    g.beginPath(); g.ellipse(ex, ey + r * 0.55, r * 0.55, r * 0.2, 0, 0, Math.PI * 2); g.fill();
  };
  const eyeDim = o.ghost ? 0.15 : (o.night ? 0.85 : 1);
  g.globalAlpha = eyeDim;
  drawEye(-45, bodyY - 14, 9, false);
  drawEye(45, bodyY - 14, 9, false);
  drawEye(-20, bodyY - 6, 19, true);
  drawEye(20, bodyY - 6, 19, true);
  g.globalAlpha = 1;

  // prey being eaten
  if (o.eating) drawBug(g, { type: o.eating, x: 0, y: cy + 22, angle: 0.4, t }, 1.6);

  // pedipalps
  for (const sd of [-1, 1]) {
    const wig = Math.sin(t * (o.excited ? 14 : 3) + (sd > 0 ? 1.4 : 0)) * (o.excited ? 6 : 2.5);
    const px0 = sd * 24, py0 = cy - 8;
    const px1 = sd * 31 + wig * 0.4, py1 = cy + 8;
    const px2 = sd * 25 + wig, py2 = cy + 24;
    g.lineCap = 'round';
    g.strokeStyle = '#0e0d0d'; g.lineWidth = 11;
    g.beginPath(); g.moveTo(px0, py0); g.lineTo(px1, py1); g.lineTo(px2, py2); g.stroke();
    g.strokeStyle = '#2b2725'; g.lineWidth = 8;
    g.beginPath(); g.moveTo(px0, py0); g.lineTo(px1, py1); g.stroke();
    // fluffy white palp tips
    g.strokeStyle = '#f1eee7'; g.lineWidth = 9;
    g.beginPath(); g.moveTo(px1 + (px2 - px1) * 0.25, py1 + (py2 - py1) * 0.25); g.lineTo(px2, py2); g.stroke();
    const pr = mulberry32(77 + sd);
    g.lineWidth = 1;
    fuzzLine(g, px1, py1, px2, py2, 14, 5, pr, ['#ffffff', '#e8e4dc', '#bcb6ae'], 0.8);
    fuzzLine(g, px0, py0, px1, py1, 6, 4, pr, ['#4a4441', '#1a1817'], 0.7);
  }
  g.restore();
}

// Shed exoskeleton: rendered once per size into a pale, translucent image
const ghostCache = {};
function drawGhostSpider(g, x, y, s) {
  const key = s.toFixed(3);
  let img = ghostCache[key];
  if (!img) {
    const w = Math.ceil(400 * s), h = Math.ceil(200 * s);
    const a = document.createElement('canvas'); a.width = w; a.height = h;
    drawSpider(a.getContext('2d'), w / 2, h - 10 * s, s, { time: 0, crouch: 1, fullness: 0 });
    img = document.createElement('canvas'); img.width = w; img.height = h;
    const ig = img.getContext('2d');
    ig.drawImage(a, 0, 0);
    // turn every pixel a pale grey-cream while keeping its shape
    ig.globalCompositeOperation = 'source-atop';
    ig.fillStyle = 'rgba(228,222,208,0.82)'; ig.fillRect(0, 0, w, h);
    ghostCache[key] = img;
  }
  g.save(); g.globalAlpha = 0.6;
  g.drawImage(img, x - img.width / 2, y - img.height + 10 * s);
  g.restore();
}

// ---------- Feeder bugs ----------
function drawBug(g, b, s = 1) {
  g.save();
  g.translate(b.x, b.y); g.scale(s * (b.flip ? -1 : 1), s);
  g.rotate(b.angle || 0);
  const t = b.t || 0;
  if (b.type === 'fruitfly') {
    // tiny flightless fruit fly: tan body, banded abdomen, red eyes, stubby wings
    g.strokeStyle = '#3b2a1c'; g.lineWidth = 0.7; g.lineCap = 'round';
    for (let k = -1; k <= 1; k++) {
      const wig = Math.sin(t * 18 + k) * 0.8;
      g.beginPath(); g.moveTo(k * 1.6, 0.5); g.lineTo(k * 2.6 - 1, 3 + wig); g.stroke();
    }
    g.fillStyle = 'rgba(235,240,245,0.65)';
    g.beginPath(); g.ellipse(-2.5, -2.2, 2.6, 1.1, -0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#b98a4e';
    g.beginPath(); g.ellipse(-1.8, 0, 3.2, 2, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(60,35,15,0.7)'; g.lineWidth = 0.6;
    for (const xx of [-3.4, -2.2, -1]) { g.beginPath(); g.moveTo(xx, -1.6); g.lineTo(xx, 1.6); g.stroke(); }
    g.fillStyle = '#a8763e'; g.beginPath(); g.arc(1.6, -0.3, 1.7, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c42a1c'; g.beginPath(); g.arc(2.6, -0.6, 1.05, 0, Math.PI * 2); g.fill();
  } else if (b.type === 'cricket') {
    g.strokeStyle = '#4a3220'; g.lineWidth = 1; g.lineCap = 'round';
    // antennae
    g.beginPath(); g.moveTo(8, -3); g.quadraticCurveTo(18, -14, 26, -10 + Math.sin(t * 6) * 2); g.stroke();
    g.beginPath(); g.moveTo(8, -3); g.quadraticCurveTo(16, -16, 22, -16 + Math.sin(t * 5) * 2); g.stroke();
    // legs
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(-2, 1); g.lineTo(-10, -6); g.lineTo(-14, 4); g.stroke();
    g.beginPath(); g.moveTo(2, 2); g.lineTo(4, 6); g.moveTo(5, 2); g.lineTo(8, 6); g.stroke();
    // body
    const cg = g.createLinearGradient(0, -5, 0, 4);
    cg.addColorStop(0, '#9a6d40'); cg.addColorStop(1, '#5e3f24');
    g.fillStyle = cg;
    g.beginPath(); g.ellipse(-2, 0, 9, 4.2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6e4a2a'; g.beginPath(); g.arc(8, -1, 3.4, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.arc(9.5, -2, 0.9, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,230,190,0.4)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(-8, -2); g.lineTo(4, -3); g.stroke();
  } else {
    const n = 8;
    for (let i = n - 1; i >= 0; i--) {
      const px = -10 + i * 2.8, py = Math.sin(t * 5 + i * 0.8) * 1.2;
      g.fillStyle = i % 2 ? '#d8a448' : '#c58f36';
      g.beginPath(); g.ellipse(px, py, 2.4, 2.6, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#7a4c1c'; g.beginPath(); g.arc(11.5, Math.sin(t * 5 + 6.4) * 1.2, 2.1, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

// ---------- Decor ----------
function drawDecor(g, id, x, y, s, t, seed) {
  const def = ITEMS[id];
  const r = mulberry32(seed || 3);
  g.save(); g.translate(x, y); g.scale(s, s);
  const h = def.h, w = def.w;
  if (id === 'branch') {
    g.lineCap = 'round'; g.lineJoin = 'round';
    const pts = [[0, 0], [-14, -70], [10, -150], [-8, -220], [18, -296]];
    const stroke = (col, wd) => {
      g.strokeStyle = col; g.lineWidth = wd;
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        const [px, py] = pts[i - 1], [qx, qy] = pts[i];
        g.quadraticCurveTo(px + (qx - px) * 0.2 + 8, (py + qy) / 2, qx, qy);
      }
      g.stroke();
    };
    stroke('#4b301c', 20); stroke('#7a5132', 15); stroke('rgba(190,150,100,0.5)', 4);
    // side twigs
    g.strokeStyle = '#5e3d23'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(4, -120); g.quadraticCurveTo(30, -140, 52, -170); g.stroke();
    g.beginPath(); g.moveTo(-6, -200); g.quadraticCurveTo(-30, -215, -48, -240); g.stroke();
    g.fillStyle = '#4b301c';
    g.beginPath(); g.ellipse(-12, -90, 4, 6, 0, 0, 7); g.fill();
  } else if (id === 'cork') {
    const cg = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    cg.addColorStop(0, '#4d311d'); cg.addColorStop(0.4, '#8a5e3a'); cg.addColorStop(1, '#5a3a22');
    g.fillStyle = cg;
    g.beginPath();
    g.moveTo(-w / 2, 0); g.quadraticCurveTo(-w / 2 - 8, -h / 2, -w / 2 + 6, -h);
    g.quadraticCurveTo(0, -h - 14, w / 2 - 4, -h + 6);
    g.quadraticCurveTo(w / 2 + 8, -h / 2, w / 2, 0); g.closePath(); g.fill();
    for (let i = 0; i < 70; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(40,24,12,0.5)' : 'rgba(180,140,95,0.45)';
      g.beginPath(); g.ellipse((r() - 0.5) * (w - 14), -r() * (h - 6), 1.5 + r() * 4, 1 + r() * 2, r(), 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(30,18,8,0.5)'; g.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const xx = (r() - 0.5) * (w - 20);
      g.beginPath(); g.moveTo(xx, -10); g.quadraticCurveTo(xx + 6, -h / 2, xx - 2, -h + 14); g.stroke();
    }
  } else if (id === 'plant' || id === 'pothos') {
    const live = id === 'pothos';
    if (live) {
      // pot
      g.fillStyle = '#b5653a';
      g.beginPath(); g.moveTo(-26, 0); g.lineTo(-30, -34); g.lineTo(30, -34); g.lineTo(26, 0); g.closePath(); g.fill();
      g.fillStyle = '#c97a4a'; g.fillRect(-33, -40, 66, 9);
    } else {
      g.fillStyle = 'rgba(220,235,240,0.7)';
      g.beginPath(); g.ellipse(0, -10, 10, 7, 0, 0, 7); g.fill();
    }
    const leaves = live ? 9 : 11;
    const base = live ? -38 : -10;
    for (let i = 0; i < leaves; i++) {
      const a = -Math.PI / 2 + (r() - 0.5) * 2.6;
      const len = (live ? 60 : 40) + r() * (live ? 90 : 60);
      const sway = Math.sin(t * 1.3 + i) * 0.03;
      const lx = Math.cos(a + sway) * len, ly = base + Math.sin(a + sway) * len;
      g.strokeStyle = live ? '#4f7a33' : '#5a8a46'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, base); g.quadraticCurveTo(lx * 0.3, base + (ly - base) * 0.7, lx, ly); g.stroke();
      const lg = g.createLinearGradient(lx - 14, ly - 14, lx + 14, ly + 14);
      if (live) { lg.addColorStop(0, '#9ccf5f'); lg.addColorStop(1, '#4b8a2e'); }
      else { lg.addColorStop(0, '#8fc27a'); lg.addColorStop(1, '#3f7a4a'); }
      g.fillStyle = lg;
      g.save(); g.translate(lx, ly); g.rotate(a + Math.PI / 2 + sway);
      const ls = live ? 1.25 : 1;
      g.beginPath();
      g.moveTo(0, 12 * ls); g.bezierCurveTo(-16 * ls, 4 * ls, -14 * ls, -14 * ls, 0, -20 * ls);
      g.bezierCurveTo(14 * ls, -14 * ls, 16 * ls, 4 * ls, 0, 12 * ls); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(0, 10 * ls); g.lineTo(0, -16 * ls); g.stroke();
      if (live && i % 2) { g.fillStyle = 'rgba(240,240,170,0.35)'; g.beginPath(); g.ellipse(-4, -4, 4, 7, 0.3, 0, 7); g.fill(); }
      g.restore();
    }
  } else if (id === 'moss') {
    for (let i = 0; i < 26; i++) {
      g.fillStyle = ['#5f8f3a', '#7aa84a', '#486f2c', '#93bd5c'][(r() * 4) | 0];
      g.beginPath(); g.arc((r() - 0.5) * w * 0.9, -r() * h * 0.8, 6 + r() * 9, 0, 7); g.fill();
    }
  } else if (id === 'dish') {
    g.fillStyle = '#9aa7b0';
    g.beginPath(); g.moveTo(-30, -24); g.lineTo(-24, 0); g.lineTo(24, 0); g.lineTo(30, -24); g.closePath(); g.fill();
    g.fillStyle = '#6fa6c8';
    g.beginPath(); g.ellipse(0, -24, 30, 7, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.ellipse(-8, -25, 10, 2, 0, 0, 7); g.fill();
  } else if (id === 'ledge') {
    g.fillStyle = '#e9e2d4';
    g.beginPath(); g.moveTo(-45, -30); g.lineTo(45, -30); g.lineTo(38, -16); g.lineTo(-38, -16); g.closePath(); g.fill();
    g.fillStyle = '#cbbfa8'; g.fillRect(-38, -16, 76, 5);
    g.fillStyle = '#888'; g.fillRect(-6, -11, 12, 8);
  }
  g.restore();
}

// ---------- Enclosure ----------
function drawEnclosureBack(g, enc, st, cork) {
  const b = enc.box;
  // drop shadow on table
  g.fillStyle = 'rgba(90,60,20,0.18)';
  g.beginPath(); g.ellipse(b.x + b.w / 2 + 12, TABLE_Y + 4, b.w / 2 + 26, 10, 0, 0, 7); g.fill();
  g.save();
  clipEnclosure(g, enc);
  g.fillStyle = 'rgba(255,245,220,0.10)'; g.fillRect(b.x, b.y, b.w, b.h);
  g.fillStyle = 'rgba(80,50,10,0.08)'; g.fillRect(b.x, b.y, b.w, b.h);
  if (st.has.panel && cork) {
    g.globalAlpha = 0.95;
    g.fillStyle = g.createPattern(cork, 'repeat');
    g.fillRect(b.x + 6, b.y + 6, b.w - 12, b.h - 10);
    g.globalAlpha = 1;
  }
  // substrate
  const subH = substrateHeight(enc);
  if (st.substrate) {
    const sy = b.y + b.h - subH;
    const r = mulberry32(9);
    if (st.substrate === 'coco') {
      const sg = g.createLinearGradient(0, sy, 0, b.y + b.h);
      sg.addColorStop(0, '#7a4f30'); sg.addColorStop(1, '#4a2e1a');
      g.fillStyle = sg;
      g.beginPath(); g.moveTo(b.x, sy + 4);
      for (let i = 0; i <= 20; i++) g.lineTo(b.x + (b.w * i) / 20, sy + Math.sin(i * 1.7) * 3);
      g.lineTo(b.x + b.w, b.y + b.h); g.lineTo(b.x, b.y + b.h); g.closePath(); g.fill();
      for (let i = 0; i < b.w * 0.8; i++) {
        g.strokeStyle = r() < 0.5 ? 'rgba(160,110,70,0.6)' : 'rgba(40,22,10,0.6)';
        g.lineWidth = 1; const px = b.x + r() * b.w, py = sy + 3 + r() * (subH - 4);
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + (r() - 0.5) * 8, py + (r() - 0.5) * 3); g.stroke();
      }
    } else {
      g.fillStyle = '#f6f1e6'; g.fillRect(b.x, sy + 6, b.w, subH - 6);
      g.strokeStyle = 'rgba(170,160,140,0.5)'; g.lineWidth = 1;
      for (let i = 0; i < 14; i++) {
        const px = b.x + r() * b.w;
        g.beginPath(); g.moveTo(px, sy + 8); g.lineTo(px + 10, sy + subH - 2); g.stroke();
      }
    }
  }
  if (st.mold > 25) {
    const r = mulberry32(55);
    g.globalAlpha = Math.min(0.8, (st.mold - 25) / 60);
    for (let i = 0; i < 18; i++) {
      g.fillStyle = r() < 0.5 ? '#e8efe0' : '#c7d8b4';
      g.beginPath(); g.arc(b.x + r() * b.w, b.y + b.h - subH + r() * 8, 3 + r() * 7, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }
  g.restore();
}

function clipEnclosure(g, enc) {
  const b = enc.box;
  g.beginPath();
  if (enc.shape === 'deli') {
    g.moveTo(b.x - 8, b.y); g.lineTo(b.x + b.w + 8, b.y);
    g.lineTo(b.x + b.w - 6, b.y + b.h); g.lineTo(b.x + 6, b.y + b.h); g.closePath();
  } else g.rect(b.x, b.y, b.w, b.h);
  g.clip();
}

function substrateHeight(enc) { return Math.round(enc.box.h * 0.075) + 10; }

function drawEnclosureFront(g, enc, st, t) {
  const b = enc.box;
  g.save();
  // glass reflections
  g.save(); clipEnclosure(g, enc);
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.beginPath(); g.moveTo(b.x + b.w * 0.12, b.y); g.lineTo(b.x + b.w * 0.25, b.y);
  g.lineTo(b.x + b.w * 0.02, b.y + b.h); g.lineTo(b.x - b.w * 0.1, b.y + b.h); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.07)';
  g.beginPath(); g.moveTo(b.x + b.w * 0.3, b.y); g.lineTo(b.x + b.w * 0.34, b.y);
  g.lineTo(b.x + b.w * 0.14, b.y + b.h); g.lineTo(b.x + b.w * 0.1, b.y + b.h); g.fill();
  // water droplets on glass
  if (st.droplets) for (const d of st.droplets) {
    g.fillStyle = `rgba(230,245,255,${0.55 * d.life})`;
    g.beginPath(); g.ellipse(d.x, d.y, d.r, d.r * 1.25, 0, 0, 7); g.fill();
    g.fillStyle = `rgba(255,255,255,${0.8 * d.life})`;
    g.beginPath(); g.arc(d.x - d.r * 0.3, d.y - d.r * 0.4, d.r * 0.3, 0, 7); g.fill();
  }
  g.restore();
  g.lineJoin = 'round';
  if (enc.shape === 'deli') {
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(b.x - 8, b.y); g.lineTo(b.x + 6, b.y + b.h); g.lineTo(b.x + b.w - 6, b.y + b.h); g.lineTo(b.x + b.w + 8, b.y); g.stroke();
    g.fillStyle = 'rgba(245,245,240,0.92)';
    roundRect(g, b.x - 14, b.y - 16, b.w + 28, 18, 6); g.fill();
    g.fillStyle = '#9b927f';
    for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(b.x + 14 + i * ((b.w - 28) / 8), b.y - 7, 2.2, 0, 7); g.fill(); }
  } else if (enc.shape === 'tank') {
    g.strokeStyle = '#2c2622'; g.lineWidth = 7; g.strokeRect(b.x, b.y, b.w, b.h);
    g.fillStyle = '#3a332e'; g.fillRect(b.x - 6, b.y - 12, b.w + 12, 12);
    g.strokeStyle = 'rgba(40,35,30,0.55)'; g.lineWidth = 1;
    for (let x = b.x; x < b.x + b.w; x += 5) { g.beginPath(); g.moveTo(x, b.y - 11); g.lineTo(x, b.y - 2); g.stroke(); }
    g.fillStyle = '#2c2622'; g.fillRect(b.x - 6, b.y + b.h - 4, b.w + 12, 10);
  } else {
    const deluxe = enc.shape === 'deluxe';
    g.strokeStyle = deluxe ? 'rgba(40,40,40,0.9)' : 'rgba(255,255,255,0.7)';
    g.lineWidth = deluxe ? 6 : 4; g.strokeRect(b.x, b.y, b.w, b.h);
    // top vent strip
    g.fillStyle = deluxe ? '#2d2b29' : 'rgba(250,250,250,0.85)';
    g.fillRect(b.x - 4, b.y - 14, b.w + 8, 16);
    g.fillStyle = deluxe ? '#151413' : '#8f8b84';
    for (let x = b.x + 12; x < b.x + b.w - 12; x += 10) g.fillRect(x, b.y - 10, 5, 8);
    // front door seam
    g.strokeStyle = deluxe ? 'rgba(30,30,30,0.6)' : 'rgba(255,255,255,0.5)'; g.lineWidth = 2;
    if (deluxe) { g.beginPath(); g.moveTo(b.x + b.w / 2, b.y); g.lineTo(b.x + b.w / 2, b.y + b.h); g.stroke(); }
    // door knob
    g.fillStyle = deluxe ? '#b49a5a' : '#dcdcdc';
    g.beginPath(); g.arc(b.x + b.w - 18, b.y + b.h * 0.5, 5, 0, 7); g.fill();
    g.fillStyle = deluxe ? '#2d2b29' : 'rgba(250,250,250,0.85)';
    g.fillRect(b.x - 4, b.y + b.h - 4, b.w + 8, 10);
  }
  g.restore();
}

function drawEquipment(g, enc, st, night) {
  const b = enc.box;
  if (st.has.led) {
    const lx = b.x + b.w / 2;
    if (!night) {
      g.save(); clipEnclosure(g, enc);
      const lg = g.createLinearGradient(0, b.y, 0, b.y + b.h);
      lg.addColorStop(0, 'rgba(255,255,235,0.22)'); lg.addColorStop(1, 'rgba(255,255,235,0)');
      g.fillStyle = lg; g.fillRect(b.x, b.y, b.w, b.h);
      g.restore();
    }
    g.fillStyle = '#3b3b3e'; roundRect(g, lx - b.w * 0.35, b.y - 30, b.w * 0.7, 16, 6); g.fill();
    g.fillStyle = night ? '#55555a' : '#fffbe6';
    roundRect(g, lx - b.w * 0.33, b.y - 18, b.w * 0.66, 4, 2); g.fill();
  }
  if (st.has.heat) {
    const hx = b.x + b.w * 0.75;
    g.fillStyle = 'rgba(255,140,40,0.18)';
    g.beginPath(); g.moveTo(hx - 20, b.y - 10); g.lineTo(hx + 20, b.y - 10); g.lineTo(hx + 90, b.y + 200); g.lineTo(hx - 90, b.y + 200); g.closePath(); g.fill();
    g.fillStyle = '#6b6b70';
    g.beginPath(); g.arc(hx, b.y - 22, 30, Math.PI, Math.PI * 2); g.fill();
    g.fillStyle = '#ffb347'; g.beginPath(); g.ellipse(hx, b.y - 22, 22, 6, 0, 0, 7); g.fill();
    g.strokeStyle = '#444'; g.lineWidth = 3; g.beginPath(); g.moveTo(hx, b.y - 52); g.lineTo(hx, b.y - 70); g.stroke();
  }
}

function drawHammock(g, hm, alpha = 1) {
  g.save();
  g.globalAlpha = 0.85 * alpha;
  const { x1, y1, x2, y2, sag } = hm;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + sag;
  const hg = g.createLinearGradient(0, Math.min(y1, y2), 0, my + 10);
  hg.addColorStop(0, 'rgba(255,255,255,0.15)'); hg.addColorStop(1, 'rgba(255,255,255,0.75)');
  g.fillStyle = hg;
  g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(mx, my + sag * 0.6, x2, y2);
  g.quadraticCurveTo(mx, my - sag * 0.6, x1, y1); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 0.8;
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    g.beginPath(); g.moveTo(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t - 4);
    g.lineTo(mx + (t - 0.5) * 30, my + sag * 0.3); g.stroke();
  }
  g.restore();
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// Small spider portrait for UI
function drawPortrait(canvas, stageIdx) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  drawSpider(g, canvas.width / 2, canvas.height * 0.92, canvas.width / 330, { time: 0, fullness: 0.6 });
}
