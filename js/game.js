// Little Leaps — state, simulation, spider behaviour, rendering loop
'use strict';

const SAVE_KEY = 'littleleaps-save-v1';
let S = null;                 // persistent state
const R = {                   // runtime-only state
  bugs: [], droplets: [], mist: [], draglines: [], hearts: [],
  pointer: null, drag: null, perches: [], hammockSpot: null,
  sp: null, lastSave: 0, animT: 0, uid: 1,
};

// ---------------- State ----------------
function newState(name) {
  return {
    v: 1, name, phase: 'build', money: START_BUDGET, day: 1, time: 8 / 24, speed: 1,
    owned: {}, off: {}, enclosure: null, substrate: null, placed: [],
    feeders: { fruitfly: 0, cricket: 0, mealworm: 0 },
    spider: { stage: 0, health: 85, sat: 60, fullness: 55, hydration: 70, mealsSinceMolt: 0, daysSinceMolt: 0,
      molt: null, moltTimer: 0, totalMeals: 0, molts: 0, exuvia: false },
    env: { humidity: 45, mold: 0, dirt: 0 },
    hammock: { built: false, progress: 0 },
    bugsSaved: [], log: [], lifetime: 0, seen: {}, today: freshToday(),
  };
}
function saveGame() {
  if (!S || !S.started) return;
  S.bugsSaved = R.bugs.filter(b => !b.caught).map(b => ({ type: b.type, onLedge: b.onLedge }));
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked */ }
}
function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s && s.v === 1 && s.started ? s : null;
  } catch (e) { return null; }
}

// ---------------- Helpers ----------------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const has = id => (S.owned[id] || 0) > 0 && !S.off[id];
const enc = () => (S.enclosure ? ITEMS[S.enclosure] : null);
const stageDef = () => STAGES[S.spider.stage];
const hour = () => S.time * 24;
const isNight = () => hour() < 6.5 || hour() >= 20.5;
const itemScale = () => clamp(enc().box.h / 440, 0.5, 1.05);
const floorY = () => { const b = enc().box; return b.y + b.h - substrateHeight(enc()) + 8; };

function unlocked(id) {
  const u = ITEMS[id].unlock;
  if (!u) return true;
  if (u === 'juvenile') return S.spider.stage >= 1 && S.phase === 'care';
  if (u.startsWith('day')) return S.phase === 'care' && S.day >= +u.slice(3);
  return true;
}
function unlockText(id) {
  const u = ITEMS[id].unlock;
  if (u === 'juvenile') return 'Unlocks when your spider becomes a Juvenile';
  if (u && u.startsWith('day')) return `Unlocks on Day ${u.slice(3)}`;
  return '';
}

function placedCount(id) { return S.placed.filter(p => p.id === id).length; }

function itemPos(p) {
  const b = enc().box, def = ITEMS[p.id], sc = itemScale();
  const hw = (def.w * sc) / 2;
  const x = clamp(b.x + p.fx * b.w, b.x + Math.min(hw, b.w / 2), b.x + b.w - Math.min(hw, b.w / 2));
  let y;
  if (def.ground) y = floorY();
  else y = clamp(b.y + p.fy * b.h, b.y + def.h * sc + 6, floorY() - 4);
  return { x, y, sc, w: def.w * sc, h: def.h * sc };
}

function log(text, kind) {
  S.log.unshift({ day: S.day, h: Math.floor(hour()), text, kind });
  if (S.log.length > 60) S.log.length = 60;
  UI.dirty();
}
function earn(n, why) {
  if (n <= 0) return;
  S.money += n; S.lifetime += n;
  floatText(`+${n}`, '#3d7a2a');
  if (why) log(`+${n} credits: ${why}`, 'money');
  UI.dirty();
}

// ---------------- Habitat evaluation ----------------
function hasAnchor() {
  const e = enc(); if (!e) return false;
  if (e.shape === 'deli') return true; // slings happily hammock against the lid
  const b = e.box;
  return S.placed.some(p => {
    const d = ITEMS[p.id]; if (!(d.climb || d.cover)) return false;
    const pos = itemPos(p);
    return pos.y - pos.h <= b.y + b.h * 0.42;
  });
}

function computeHabitat() {
  const checks = []; let score = 0;
  const e = enc(); const stage = S.spider.stage;
  const add = (ok, pts, label, tip) => { checks.push({ ok, label, tip, pts }); score += pts; };
  if (!e) { add(false, 0, 'No enclosure yet', 'Buy an enclosure from the shop.'); return { score: 0, checks }; }
  if (e.shape === 'tall') add(true, 20, 'Taller than wide, opens from the front', e.tip);
  else if (e.shape === 'deluxe') add(true, 25, 'Spacious front-opening glass home', e.tip);
  else if (e.shape === 'deli') {
    if (stage === 0) add(true, 18, 'Deli cup is a fine size for a spiderling', e.tip);
    else add(false, 5, 'Deli cup is too cramped now', 'He has outgrown it. Move him to a taller enclosure.');
  } else add(false, 6, 'Wide, low tank with a top-opening lid', e.tip);
  const vent = Math.round(e.vent * 15);
  add(e.vent >= 0.95, vent, e.vent >= 0.95 ? 'Great top ventilation' : 'Ventilation could be better', 'Good airflow from the top prevents stale, moldy air.');
  if (S.substrate === 'coco') add(true, 10, 'Coco fiber substrate', ITEMS.coco.tip);
  else if (S.substrate === 'towel') add(true, 6, 'Paper towel substrate', ITEMS.towel.tip);
  else add(false, 0, 'No substrate', 'Add a thin substrate layer at the bottom.');
  const climbs = S.placed.filter(p => ITEMS[p.id].climb).length + (has('panel') ? 1 : 0);
  add(climbs >= 2, Math.min(2, climbs) * 7.5, climbs ? `Climbing decor (${climbs})` : 'Nothing to climb', 'Branches and cork give him paths to explore and hunt from. Two or more is ideal.');
  const covers = S.placed.filter(p => ITEMS[p.id].cover).length;
  add(covers >= 2, Math.min(2, covers) * 5, covers ? `Leafy cover (${covers})` : 'No plants for cover', 'Plants make him feel safe and give him places to perch.');
  const anchor = hasAnchor();
  add(anchor, anchor ? 10 : 0, anchor ? 'Hammock anchor points up high' : 'No anchor points near the top',
    'Put a plant or the top of a branch in the upper part of the enclosure so he can spin his sleeping hammock.');
  add(has('led'), has('led') ? 10 : 4, has('led') ? 'Bright LED lighting' : 'Room light only', ITEMS.led.tip);
  if (has('panel')) add(true, 5, 'Cork background wall', ITEMS.panel.tip);
  if (has('springtails')) add(true, 5, 'Springtail cleanup crew', ITEMS.springtails.tip);
  if (has('heat')) add(false, -12, 'Heat lamp: overheating risk!', ITEMS.heat.tip);
  const cap = { deli: 3, tank: 7, tall: 6, deluxe: 9 }[e.shape];
  if (S.placed.length > cap) add(false, -5, 'A bit cluttered', 'Leave open space so he can jump between perches.');
  return { score: clamp(Math.round(score), 0, 100), checks };
}

// ---------------- Perches & hammock spot ----------------
function rebuildPerches() {
  R.perches = []; R.hammockSpot = null;
  const e = enc(); if (!e) return;
  const b = e.box, fy = floorY();
  for (let i = 1; i < 5; i++) R.perches.push({ x: b.x + (b.w * i) / 5, y: fy, w: 1, kind: 'floor' });
  const s = spiderScale();
  const wallTop = b.y + 135 * s;
  for (const side of [0, 1]) {
    const m = sideMargin();
    const wx = side ? b.x + b.w - m : b.x + m;
    R.perches.push({ x: wx, y: (wallTop + fy) / 2, w: 1.2, kind: 'wall' });
    R.perches.push({ x: wx, y: wallTop, w: 2.2, kind: 'corner' });
  }
  for (const p of S.placed) {
    const d = ITEMS[p.id], pos = itemPos(p);
    if (p.id === 'branch') {
      R.perches.push({ x: pos.x + 16 * pos.sc, y: pos.y - 290 * pos.sc, w: 3, kind: 'top' });
      R.perches.push({ x: pos.x + 50 * pos.sc, y: pos.y - 168 * pos.sc, w: 2, kind: 'mid' });
    } else if (d.climb || d.cover) {
      R.perches.push({ x: pos.x, y: pos.y - pos.h * 0.95, w: 2.6, kind: 'top' });
      R.perches.push({ x: pos.x + pos.w * 0.25, y: pos.y - pos.h * 0.5, w: 1.6, kind: 'mid' });
    } else if (p.id === 'ledge') R.perches.push({ x: pos.x, y: pos.y - 30 * pos.sc, w: 1.5, kind: 'ledge' });
    else if (p.id === 'moss') R.perches.push({ x: pos.x, y: pos.y - pos.h * 0.6, w: 0.8, kind: 'moss' });
  }
  // keep perches inside the box
  for (const p of R.perches) { p.x = clampX(p.x); p.y = clamp(p.y, wallTop, fy); }
  // hammock: highest anchor near the top, else top corner
  let best = null;
  for (const p of S.placed) {
    const d = ITEMS[p.id]; if (!(d.climb || d.cover)) continue;
    const pos = itemPos(p); const top = pos.y - pos.h;
    if (top <= b.y + b.h * 0.42 && (!best || top < best.y)) best = { x: pos.x + (p.id === 'branch' ? 16 * pos.sc : 0), y: top + pos.h * 0.3 };
  }
  if (!best && hasAnchor()) best = { x: b.x + sideMargin(), y: b.y + 100 * s };
  if (!best) best = { x: b.x + sideMargin(), y: b.y + 100 * s, poor: true };
  best.x = clampX(best.x);
  best.y = clamp(best.y, b.y + 135 * s, fy - 20);
  R.hammockSpot = best;
}

function spiderScale() { return stageDef().scale; }
// keep his whole leg span inside the side walls
function sideMargin() { return 182 * spiderScale() + 8; }
function clampX(x) {
  const b = enc().box, m = Math.min(sideMargin(), b.w / 2);
  return clamp(x, b.x + m, b.x + b.w - m);
}

// ---------------- Spider runtime ----------------
function resetSpider() {
  const e = enc(); if (!e) return;
  const b = e.box;
  R.sp = { x: b.x + b.w / 2, y: floorY(), mode: 'idle', timer: 1.5, walk: 0, crouch: 0, legPhase: 0,
    lookX: 0, lookY: 0, jump: null, next: null, bug: null, eat: 0, eating: null, excited: 0, alpha: 1 };
}

function pickPerch() {
  const ps = R.perches; if (!ps.length) return null;
  const sp = R.sp; let tot = 0;
  const ws = ps.map(p => { const d = Math.hypot(p.x - sp.x, p.y - sp.y); const w = d < 20 ? 0.05 : p.w; tot += w; return w; });
  let r = Math.random() * tot;
  for (let i = 0; i < ps.length; i++) { r -= ws[i]; if (r <= 0) return ps[i]; }
  return ps[ps.length - 1];
}

function moveTo(x, y, next) {
  x = clampX(x);
  const sp = R.sp; const d = Math.hypot(x - sp.x, y - sp.y);
  sp.next = next || null; sp.tx = x; sp.ty = y;
  if (d < 6) { arrive(); return; }
  if (d < 70 * (0.6 + spiderScale()) && Math.abs(y - sp.y) < 30) { sp.mode = 'walk'; }
  else { sp.mode = 'prejump'; sp.timer = 0.28; }
}

function arrive() {
  const sp = R.sp; sp.jump = null;
  const next = sp.next; sp.next = null;
  if (next === 'stalk') { sp.mode = 'stalk'; sp.timer = rnd(0.9, 1.6); }
  else if (next === 'pounce') resolvePounce();
  else if (next === 'sleep') { sp.mode = 'sleep'; }
  else { sp.mode = 'idle'; sp.timer = rnd(2, 6); }
}

function startJump(x, y) {
  x = clampX(x);
  const sp = R.sp; const d = Math.hypot(x - sp.x, y - sp.y);
  sp.mode = 'jump';
  sp.jump = { x0: sp.x, y0: sp.y, x1: x, y1: y, t: 0, dur: 0.3 + d / 1100, h: 20 + d * 0.22 };
  R.draglines.push({ x0: sp.x, y0: sp.y - 40 * spiderScale(), x1: x, y1: y, life: 1, live: true });
}

function canHunt() {
  const s = S.spider;
  return !s.molt && !isNight() && s.fullness < 88;
}

function nearestBug() {
  const sp = R.sp; let best = null, bd = 1e9;
  for (const b of R.bugs) {
    if (b.caught || b.falling || b.burrowed || !preyOK(b.type)) continue;
    const d = Math.hypot(b.x - sp.x, b.y - sp.y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

function approachBug(bug) {
  const sp = R.sp; const s = spiderScale();
  const dir = sp.x < bug.x ? -1 : 1;
  const off = (70 + 60 * s);
  const b = enc().box;
  let ax = clampX(bug.x + dir * off);
  if (Math.abs(ax - bug.x) < 40) ax = clampX(bug.x - dir * off);
  sp.bug = bug;
  moveTo(ax, bug.y, 'stalk');
}

function resolvePounce() {
  const sp = R.sp, bug = sp.bug;
  if (bug && !bug.caught && Math.hypot(bug.x - sp.x, bug.y - sp.y) < 34) {
    bug.caught = true;
    R.bugs = R.bugs.filter(b => b !== bug);
    sp.mode = 'eat'; sp.eat = 5; sp.eating = bug.type;
    if (!S.seen.firstHunt) { S.seen.firstHunt = true; toast(`${S.name} caught his first meal! 🎉`); }
  } else {
    sp.mode = 'idle'; sp.timer = rnd(0.6, 1.4);
    if (bug) S.today.misses++;
    if (bug && !bug.caught && Math.random() < 0.6) toast('Missed! He\'ll try again.', 'soft');
  }
  sp.bug = null;
}

function finishMeal(type) {
  const s = S.spider; const f = FEEDERS[type];
  const food = Array.isArray(f.food) ? f.food[s.stage] : f.food * (1.15 - s.stage * 0.1);
  s.fullness = clamp(s.fullness + food, 0, 100);
  s.mealsSinceMolt++; s.totalMeals++; S.today.meals++;
  S.env.dirt = clamp(S.env.dirt + (f.size === 0 ? 4 : 14), 0, 100);
  s.sat = clamp(s.sat + 4, 0, 100);
  earn(1, null);
  if (type === 'mealworm' && s.totalMeals % 4 === 0) log('Tip: mealworms are filling but fatty. Mix in crickets for a balanced diet.', 'tip');
  UI.dirty();
}

function updateSpider(dt) {
  const sp = R.sp; if (!sp) return;
  const s = S.spider, sc = spiderScale();
  sp.excited = Math.max(0, sp.excited - dt);
  // look target
  let lx = 0, ly = 0;
  const p = R.pointer;
  const target = sp.bug || (R.bugs.length ? nearestBug() : null);
  if (target) { lx = target.x - sp.x; ly = target.y - (sp.y - 60 * sc); }
  else if (p) { lx = p.x - sp.x; ly = p.y - (sp.y - 60 * sc); }
  const ll = Math.hypot(lx, ly) || 1;
  const k = ll > 600 ? 0 : 1;
  sp.lookX += ((lx / ll) * k - sp.lookX) * Math.min(1, dt * 6);
  sp.lookY += ((ly / ll) * k - sp.lookY) * Math.min(1, dt * 6);

  // global behaviour overrides
  const wantSleep = isNight() || s.molt === 'premolt' || s.molt === 'molting';
  if (wantSleep && !['sleep', 'jump', 'prejump', 'walk', 'eat'].includes(sp.mode) && R.hammockSpot) {
    moveTo(R.hammockSpot.x, R.hammockSpot.y + 10, 'sleep');
  }
  if (sp.mode === 'sleep' && !wantSleep) { sp.mode = 'idle'; sp.timer = rnd(0.5, 2); }

  switch (sp.mode) {
    case 'idle': {
      sp.walk = Math.max(0, sp.walk - dt * 4); sp.crouch = Math.max(0, sp.crouch - dt * 3);
      sp.timer -= dt;
      if (canHunt() && nearestBug()) {
        if (sp.timer < 1.2) approachBug(nearestBug());
      } else if (sp.timer <= 0) {
        const pp = pickPerch(); if (pp) moveTo(pp.x, pp.y); else sp.timer = 3;
      }
      break;
    }
    case 'walk': {
      const dx = sp.tx - sp.x, dy = sp.ty - sp.y, d = Math.hypot(dx, dy);
      const spd = 45 + 60 * sc;
      sp.walk = Math.min(1, sp.walk + dt * 5); sp.legPhase += dt * 14;
      if (d < spd * dt + 1) { sp.x = sp.tx; sp.y = sp.ty; arrive(); }
      else { sp.x += (dx / d) * spd * dt; sp.y += (dy / d) * spd * dt; }
      break;
    }
    case 'prejump':
      sp.crouch = Math.min(1, sp.crouch + dt * 6); sp.timer -= dt;
      if (sp.timer <= 0) startJump(sp.tx, sp.ty);
      break;
    case 'jump': {
      const j = sp.jump; j.t += dt / j.dur; sp.crouch = 0; sp.walk = 0.3;
      const t = Math.min(1, j.t);
      sp.x = j.x0 + (j.x1 - j.x0) * t;
      sp.y = Math.max(enc().box.y + 135 * sc, j.y0 + (j.y1 - j.y0) * t - Math.sin(t * Math.PI) * j.h);
      const dl = R.draglines[R.draglines.length - 1]; if (dl && dl.live) { dl.x1 = sp.x; dl.y1 = sp.y - 40 * sc; }
      if (j.t >= 1) { if (dl) dl.live = false; arrive(); }
      break;
    }
    case 'stalk': {
      const bug = sp.bug;
      sp.walk = Math.max(0, sp.walk - dt * 4);
      sp.crouch = Math.min(1, sp.crouch + dt * 2); sp.excited = 0.3; sp.timer -= dt;
      if (!bug || bug.caught || bug.burrowed || !canHunt()) { sp.bug = null; sp.mode = 'idle'; sp.timer = 1; break; }
      if (sp.timer <= 0) {
        if (Math.hypot(bug.x - sp.x, bug.y - sp.y) > 220) { approachBug(bug); break; }
        if (bug.type === 'cricket' && Math.random() < 0.25) cricketHop(bug, true);
        sp.next = 'pounce'; sp.tx = bug.x; sp.ty = bug.y; startJump(bug.x, bug.y);
        // pounce tracks prey position at launch; crickets may hop away
      }
      break;
    }
    case 'eat':
      sp.eat -= dt; sp.crouch = Math.max(0, sp.crouch - dt * 2); sp.walk = 0;
      if (sp.eat <= 0) { finishMeal(sp.eating); sp.eating = null; sp.mode = 'idle'; sp.timer = rnd(3, 6); }
      break;
    case 'sleep':
      sp.walk = Math.max(0, sp.walk - dt * 4); sp.crouch = Math.min(0.6, sp.crouch + dt);
      if (!S.hammock.built) {
        S.hammock.progress += dt / 6;
        if (S.hammock.progress >= 1) {
          S.hammock.built = true;
          log(R.hammockSpot.poor ? `${S.name} spun a hammock in a corner, but he'd prefer leafy anchor points up high.`
            : `${S.name} spun a cozy silk hammock to sleep in.`, 'good');
        }
      }
      break;
  }
}

// ---------------- Feeder bugs ----------------
function spawnBug(type, opts = {}) {
  const b = enc().box;
  const ledge = type === 'mealworm' ? S.placed.find(p => p.id === 'ledge') : null;
  const [x0, x1] = bugBounds();
  const bug = { id: R.uid++, type, x: rnd(x0, x1), y: b.y + 20, vy: 0, falling: true,
    onLedge: false, t: Math.random() * 10, age: 0, hop: rnd(1, 4), dir: Math.random() < 0.5 ? -1 : 1, flip: false };
  if (ledge && opts.onLedge !== false) {
    const pos = itemPos(ledge); bug.x = pos.x + rnd(-20, 20) * pos.sc; bug.ledgeY = pos.y - 30 * pos.sc; bug.onLedge = true;
  }
  if (opts.instant) { bug.falling = false; bug.y = bug.onLedge ? bug.ledgeY : floorY() - 2; }
  R.bugs.push(bug);
  return bug;
}

// prey stays where the spider can reach it without leaving the view
function bugBounds() {
  const b = enc().box, m = Math.min(sideMargin(), b.w / 2 - 10);
  return [b.x + m, b.x + b.w - m];
}
// spiderlings only take tiny prey
function preyOK(type) { return S.spider.stage > 0 || FEEDERS[type].size === 0; }

function cricketHop(bug, away) {
  const [x0, x1] = bugBounds();
  const dir = away ? (R.sp && R.sp.x < bug.x ? 1 : -1) : (Math.random() < 0.5 ? -1 : 1);
  bug.hopping = { x0: bug.x, y0: bug.y, x1: clamp(bug.x + dir * rnd(50, 110), x0, x1), t: 0 };
  bug.flip = dir < 0;
}

function flyTarget(bug) {
  const b = enc().box, [x0, x1] = bugBounds();
  bug.tx = rnd(x0, x1);
  bug.ty = Math.random() < 0.4 ? floorY() - 2 : rnd(b.y + 135 * spiderScale(), floorY() - 2);
  bug.pause = 0;
}

function updateBugs(dt, dtDays) {
  const fy = floorY() - 2;
  const [bx0, bx1] = bugBounds();
  const b = { x: bx0 - 20, w: bx1 - bx0 + 40 };
  for (const bug of R.bugs) {
    bug.t += dt;
    if (bug.falling) {
      bug.vy += 900 * dt; bug.y += bug.vy * dt;
      const ground = bug.onLedge ? bug.ledgeY : fy;
      if (bug.y >= ground) { bug.y = ground; bug.falling = false; }
      continue;
    }
    bug.age += dtDays;
    if (bug.type === 'fruitfly') {
      // flightless fruit flies scurry over every surface, pausing to groom
      if (bug.tx == null) flyTarget(bug);
      if (bug.pause > 0) { bug.pause -= dt; continue; }
      const dx = bug.tx - bug.x, dy = bug.ty - bug.y, d = Math.hypot(dx, dy);
      const spd = 32;
      if (d < spd * dt + 1) { flyTarget(bug); bug.pause = rnd(0.4, 2.2); }
      else { bug.x += (dx / d) * spd * dt; bug.y += (dy / d) * spd * dt; bug.flip = dx < 0; }
    } else if (bug.type === 'cricket') {
      if (bug.hopping) {
        const h = bug.hopping; h.t += dt / 0.4;
        const t = Math.min(1, h.t);
        bug.x = h.x0 + (h.x1 - h.x0) * t; bug.y = h.y0 - Math.sin(t * Math.PI) * 40;
        if (t >= 1) { bug.y = fy; bug.hopping = null; }
      } else {
        bug.hop -= dt;
        bug.x += bug.dir * 12 * dt; bug.flip = bug.dir < 0;
        if (bug.x < b.x + 20 || bug.x > b.x + b.w - 20) bug.dir *= -1;
        if (bug.hop <= 0) { bug.hop = rnd(2, 6); if (Math.random() < 0.5) cricketHop(bug); else bug.dir *= -1; }
      }
    } else {
      if (!bug.onLedge) {
        bug.x += bug.dir * 6 * dt; bug.flip = bug.dir < 0;
        if (bug.x < b.x + 20 || bug.x > b.x + b.w - 20) bug.dir *= -1;
        if (bug.age > 0.12 && S.substrate) {
          bug.burrowed = true; S.today.burrowed++;
          log('A mealworm burrowed into the substrate and escaped. A feeding ledge keeps them in view.', 'tip');
        }
      }
    }
  }
  R.bugs = R.bugs.filter(b => !b.burrowed);
}

// ---------------- Simulation ----------------
function simulate(dtDays) {
  const s = S.spider, e = S.env, st = stageDef();
  const vent = enc().vent;
  const moltSlow = s.molt ? 0.35 : 1;
  s.fullness = clamp(s.fullness - st.hungerRate * moltSlow * dtDays, 0, 100);
  const hydLoss = 30 * (has('heat') ? 1.6 : 1) * (e.humidity < 35 ? 1.25 : 1);
  s.hydration = clamp(s.hydration - hydLoss * dtDays, 0, 100);

  let base = S.substrate ? ITEMS[S.substrate].humidity : 25;
  for (const p of S.placed) base += ITEMS[p.id].humidity || 0;
  if (has('heat')) base -= 15;
  e.humidity += (base - e.humidity) * Math.min(1, dtDays * (2 + vent * 3));
  e.humidity = clamp(e.humidity, 10, 100);
  if (e.humidity > 75) e.mold += (e.humidity - 75) * 0.9 * (1.4 - vent) * dtDays;
  if (e.dirt > 40) e.mold += (e.dirt - 40) * 0.25 * dtDays;
  if (has('springtails')) { e.mold -= 35 * dtDays; e.dirt -= 18 * dtDays; }
  else if (e.humidity < 60) e.mold -= 4 * dtDays;
  e.mold = clamp(e.mold, 0, 100); e.dirt = clamp(e.dirt, 0, 100);

  const hab = computeHabitat().score;
  const needs = (Math.min(100, s.fullness * 1.5) + Math.min(100, s.hydration * 1.5)) / 2;
  let stress = 0;
  const loose = R.bugs.filter(b => b.type === 'cricket').length;
  if (isNight() && loose) { stress += 15; S.today.nightCrickets = true; }
  const bigPrey = s.stage === 0 && R.bugs.some(b => FEEDERS[b.type].size > 0);
  if (bigPrey) { stress += 12; S.today.bigPrey = true; }
  if (e.dirt > 55) stress += 8;
  if (e.mold > 40) stress += 10;
  const target = clamp(hab * 0.55 + needs * 0.45 - stress, 0, 100);
  s.sat += (target - s.sat) * Math.min(1, dtDays * 3);

  let dh = 0;
  if (s.fullness > 22 && s.hydration > 22 && e.mold < 50) dh += 10;
  if (s.fullness < 10) dh -= 18;
  if (s.hydration < 10) dh -= 24;
  if (e.mold > 50) dh -= 10;
  if (has('heat')) dh -= 6;
  if (s.molt === 'molting' && loose) dh -= 60;
  if (s.molt === 'molting' && e.humidity < 35) dh -= 25;
  s.health = clamp(s.health + dh * dtDays, 5, 100);

  // molt progression
  if (s.molt) {
    s.moltTimer -= dtDays;
    if (s.moltTimer <= 0) advanceMolt();
  }

  S.time += dtDays;
  if (S.time >= 1) { S.time -= 1; newDay(); }
}

function advanceMolt() {
  const s = S.spider;
  if (s.molt === 'premolt') {
    s.molt = 'molting'; s.moltTimer = 0.5;
    log(`${S.name} is molting! Don't feed him, and keep crickets out. Some humidity helps.`, 'warn');
    toast(`${S.name} is molting 🕸️`);
  } else if (s.molt === 'molting') {
    s.molt = 'postmolt'; s.moltTimer = 0.8; s.exuvia = true;
    s.stage = Math.min(STAGES.length - 1, s.stage + 1);
    s.molts++; s.mealsSinceMolt = 0; s.daysSinceMolt = 0;
    if (!hasAnchor()) { s.health = clamp(s.health - 10, 5, 100); log('Without good anchor points up high, the molt was a struggle. Add plants or branches near the top.', 'warn'); }
    rebuildPerches();
    log(`${S.name} molted and is now a ${stageDef().name}! His new fangs need about a day to harden before he eats.`, 'good');
    toast(`🎉 ${S.name} is now a ${stageDef().name}!`, 'big');
    earn(25, `${S.name} reached a new life stage`);
  } else {
    s.molt = null;
    log(`${S.name}'s fangs have hardened. He's hungry again!`, 'good');
  }
  UI.dirty();
}

function freshToday() { return { meals: 0, mists: 0, cleans: 0, misses: 0, burrowed: 0, nightCrickets: false, disturbed: 0 }; }

function addCareReport(day, pay) {
  const s = S.spider, e = S.env, t = S.today || freshToday();
  const hab = computeHabitat();
  const stats = [
    ['❤️ Health', Math.round(s.health)], ['😊 Happiness', Math.round(s.sat)],
    ['🍽️ Fullness', Math.round(s.fullness)], ['💧 Hydration', Math.round(s.hydration)],
    ['🌫️ Humidity', Math.round(e.humidity) + '%'], ['🌿 Habitat', hab.score + '/100'],
  ];
  const activity = [
    `${t.meals} meal${t.meals === 1 ? '' : 's'} eaten` + (t.misses ? ` (${t.misses} missed pounce${t.misses === 1 ? '' : 's'})` : ''),
    `Misted ${t.mists} time${t.mists === 1 ? '' : 's'}`,
    `Cleaned ${t.cleans} time${t.cleans === 1 ? '' : 's'}`,
  ];
  if (t.burrowed) activity.push(`${t.burrowed} mealworm${t.burrowed === 1 ? '' : 's'} escaped into the substrate`);
  const tips = [];
  if (s.health < 40) tips.push('His health is low. Keep him fed and hydrated, keep the enclosure clean, and remove hazards like a heat lamp.');
  if (t.bigPrey) tips.push('Prey too big for a spiderling stressed him out. Stick to fruit flies until he molts into a juvenile.');
  if (t.nightCrickets) tips.push('Crickets were loose overnight, which stresses him. Use Clean to remove leftovers before bedtime.');
  if (t.disturbed) tips.push('His hammock was torn down when the top lid opened. A front-opening enclosure keeps it intact.');
  if (s.hydration < 40) tips.push('He\'s getting thirsty. Mist the enclosure.');
  if (s.fullness < 30 && !s.molt) tips.push('He\'s hungry. Offer a cricket or mealworm.');
  if (s.fullness > 92) tips.push('He\'s very full. Skip a feeding or two.');
  if (e.humidity > 80) tips.push('Humidity is high. Ease up on misting to avoid mold.');
  if (e.dirt > 40 || e.mold > 25) tips.push('The enclosure needs a spot-clean.');
  const miss = hab.checks.find(c => !c.ok);
  if (miss && tips.length < 3) tips.push(miss.tip);
  if (!tips.length) tips.push(`${S.name} had a great day. Keep it up!`);
  const happy = Math.round(s.sat / 10), healthy = Math.round(s.health / 25);
  S.log.unshift({ day, kind: 'report', text: `Day ${day} care report`, report: {
    pay, breakdown: `2 base + ${happy} happiness + ${healthy} health`, stats, activity, tips } });
  if (S.log.length > 60) S.log.length = 60;
  S.today = freshToday();
  toast(`📋 Day ${day} care report: +${pay} credits. See the Journal!`, 'soft');
  UI.dirty();
}

function newDay() {
  const s = S.spider;
  S.day++;
  s.daysSinceMolt++;
  const pay = Math.round(2 + s.sat / 10 + s.health / 25);
  earn(pay, null);
  addCareReport(S.day - 1, pay);
  if (!s.molt && s.daysSinceMolt >= stageDef().moltAfterDays && s.mealsSinceMolt >= stageDef().mealsNeeded && s.health > 40) {
    s.molt = 'premolt'; s.moltTimer = 1;
    log(`${S.name} is in premolt: he's refusing food and sealing himself in his hammock. This is normal!`, 'warn');
  }
  if (s.fullness > 95) log(`${S.name} is very full. Skip a feeding or two.`, 'tip');
  for (const id of Object.keys(ITEMS)) {
    if (ITEMS[id].unlock && unlocked(id) && !S.seen['unlock_' + id]) {
      S.seen['unlock_' + id] = true; log(`New in the shop: ${ITEMS[id].name}`, 'good');
    }
  }
  saveGame();
}

// ---------------- Player actions ----------------
function disturbIfTopOpening(action) {
  if (enc().shape === 'tank' && S.hammock.built) {
    S.hammock.built = false; S.hammock.progress = 0; S.today.disturbed++;
    S.spider.sat = clamp(S.spider.sat - 8, 0, 100);
    log(`Opening the top lid to ${action} tore down ${S.name}'s hammock. Front-opening enclosures avoid this.`, 'bad');
  }
}

function actMist() {
  if (S.phase !== 'care') return;
  if (!has('mister')) { toast('You need a spray bottle (Shop → Gear).', 'bad'); return; }
  disturbIfTopOpening('mist');
  const e = S.env, s = S.spider, b = enc().box;
  e.humidity = clamp(e.humidity + 20, 0, 100);
  const before = s.hydration;
  S.today.mists++;
  s.hydration = clamp(s.hydration + 35, 0, 100);
  if (before < 45) earn(1, null);
  if (e.humidity > 85) log('It\'s getting very humid. Too much misting plus poor airflow leads to mold.', 'tip');
  const side = Math.random() < 0.5 ? 0 : 1;
  for (let i = 0; i < 40; i++) R.mist.push({ x: side ? b.x + b.w - 20 : b.x + 20, y: b.y + 20, vx: (side ? -1 : 1) * rnd(40, 220), vy: rnd(-40, 60), life: 1 });
  for (let i = 0; i < 26; i++) R.droplets.push({ x: rnd(b.x + 8, b.x + b.w - 8), y: rnd(b.y + 10, b.y + b.h - 40), r: rnd(1.5, 4), life: 1, vy: 0 });
  if (R.sp) R.sp.excited = 1;
  UI.dirty();
}

function actFeed(type) {
  if (S.phase !== 'care') return;
  if (!(S.feeders[type] > 0)) { toast(`No ${FEEDERS[type].plural} left. Buy more in the shop!`, 'bad'); return; }
  const s = S.spider;
  disturbIfTopOpening('add food');
  const n = Math.min(FEEDERS[type].perFeed || 1, S.feeders[type]);
  S.feeders[type] -= n;
  for (let i = 0; i < n; i++) spawnBug(type);
  if (!preyOK(type)) {
    log(`That ${FEEDERS[type].name.toLowerCase()} is too big for a spiderling! Large prey can scare or even hurt him. Offer fruit flies, and remove it with Clean.`, 'bad');
    toast(`Too big for a spiderling! Try fruit flies 🪰`, 'bad');
  } else if (s.molt === 'molting' && type === 'cricket') log('Careful! A live cricket near a molting spider is dangerous. Remove it with Clean.', 'bad');
  else if (s.molt) log(`${S.name} won't eat while ${s.molt === 'postmolt' ? 'his new fangs harden' : 'in premolt'}. Use Clean to remove uneaten bugs.`, 'tip');
  else if (s.fullness >= 88) log(`${S.name} is full and ignores the food. Overfeeding isn't healthy. Remove leftovers with Clean.`, 'tip');
  else if (isNight()) log('Jumping spiders hunt by sight during the day. He\'ll ignore food at night.', 'tip');
  UI.dirty();
}

function actClean() {
  if (S.phase !== 'care') return;
  disturbIfTopOpening('clean');
  const e = S.env;
  let returned = 0;
  for (const b of R.bugs) { if (!b.caught) { S.feeders[b.type]++; returned++; } }
  R.bugs = [];
  if (R.sp && R.sp.bug) { R.sp.bug = null; R.sp.mode = 'idle'; R.sp.timer = 2; }
  const wasDirty = e.dirt > 30 || e.mold > 20;
  S.today.cleans++;
  e.dirt = 0; e.mold = Math.max(0, e.mold - 35);
  if (S.spider.exuvia) { S.spider.exuvia = false; log('You removed the shed exoskeleton (exuvia). Some keepers save them as keepsakes!', 'good'); }
  if (wasDirty) earn(1, null);
  toast(returned ? `Spot-cleaned, and ${returned} uneaten bug${returned > 1 ? 's' : ''} returned to your supply.` : 'Spot-cleaned the enclosure ✨', 'soft');
  UI.dirty();
}

function buy(id) {
  const d = ITEMS[id];
  if (!unlocked(id)) return;
  if (S.money < d.price) { toast('Not enough credits.', 'bad'); return; }
  if ((d.kind === 'equipment' || d.kind === 'upgrade' || d.kind === 'enclosure' || d.kind === 'substrate') && (S.owned[id] || 0) > 0) {
    toast('You already own this.', 'soft'); return;
  }
  S.money -= d.price;
  if (d.kind === 'feeder') { for (const [k, n] of Object.entries(d.gives)) S.feeders[k] += n; }
  else S.owned[id] = (S.owned[id] || 0) + 1;
  if (d.kind === 'enclosure' && (!S.enclosure || S.phase === 'build' || id === 'deluxe' || id === 'tall')) useEnclosure(id, true);
  if (d.kind === 'substrate') useSubstrate(id);
  if (d.kind === 'decor') {
    if (S.enclosure) { autoPlace(id); }
    if (!S.seen.dragTip) { S.seen.dragTip = true; toast('Drag decor around inside the enclosure. Drag it outside to put it back in storage.', 'soft'); }
  }
  delete S.off[id];
  if (d.hazard && !S.seen['hz_' + id]) { S.seen['hz_' + id] = true; }
  log(`Bought ${d.name} (−${d.price})`);
  afterLayoutChange();
}

function sellValue(id) { return Math.floor(ITEMS[id].price / 2); }
function sell(id) {
  const d = ITEMS[id];
  if (!(S.owned[id] > 0)) return;
  if (d.kind === 'enclosure' && S.enclosure === id && S.phase === 'care') { toast('Move him to another enclosure before selling this one.', 'bad'); return; }
  if (d.kind === 'decor' && placedCount(id) >= S.owned[id]) {
    const idx = S.placed.map(p => p.id).lastIndexOf(id); S.placed.splice(idx, 1);
  }
  S.owned[id]--;
  if (S.owned[id] <= 0) { delete S.owned[id]; if (S.enclosure === id) S.enclosure = null; if (S.substrate === id) S.substrate = null; }
  S.money += sellValue(id);
  log(`Sold ${d.name} (+${sellValue(id)})`);
  afterLayoutChange();
}

function useEnclosure(id, silent) {
  if (!(S.owned[id] > 0)) return;
  S.enclosure = id;
  S.hammock.built = false; S.hammock.progress = 0;
  rebuildPerches();
  if (S.phase === 'care') { resetSpider(); R.bugs.forEach(b => { b.falling = true; b.y = enc().box.y + 20; b.vy = 0; }); if (!silent) log(`Moved ${S.name} into the ${ITEMS[id].name}.`); }
  afterLayoutChange();
}
function useSubstrate(id) { if (S.owned[id] > 0) { S.substrate = id; afterLayoutChange(); } }
function toggleEquip(id) { if (S.owned[id] > 0) { if (S.off[id]) delete S.off[id]; else S.off[id] = true; afterLayoutChange(); } }

function autoPlace(id) {
  const used = S.placed.map(p => p.fx);
  let fx = 0.5;
  for (const c of [0.25, 0.75, 0.5, 0.15, 0.85, 0.35, 0.65]) { if (!used.some(u => Math.abs(u - c) < 0.08)) { fx = c; break; } }
  S.placed.push({ uid: R.uid++, id, fx, fy: ITEMS[id].ground ? 1 : 0.3 });
}
function freeCount(id) { return (S.owned[id] || 0) - placedCount(id); }

function afterLayoutChange() {
  if (S.enclosure) rebuildPerches();
  UI.dirty(); saveGame();
}

function moveIn() {
  if (!S.enclosure || !S.substrate) return;
  S.phase = 'care';
  resetSpider();
  rebuildPerches();
  const b = enc().box;
  R.sp.x = b.x + b.w / 2; R.sp.y = b.y + 30; R.sp.mode = 'idle'; R.sp.timer = 1;
  startJump(b.x + b.w / 2, floorY()); R.sp.next = null;
  log(`Welcome home, ${S.name}! 🕷️`, 'good');
  const hab = computeHabitat().score;
  log(`Habitat score: ${hab}/100. As he stays healthy and happy you'll earn credits every day.`);
  if (!has('mister')) log('You don\'t have a spray bottle yet. He needs misting to drink!', 'bad');
  if (!S.feeders.fruitfly) log('You have no fruit flies. Spiderlings need tiny prey, so pick up a culture in the Feeders shop.', 'bad');
  UI.closeModal(); UI.setTab('habitat'); UI.dirty(); saveGame();
}

// ---------------- Effects ----------------
function floatText(text, color) {
  if (!S.enclosure) return;
  const b = enc().box;
  R.hearts.push({ x: b.x + b.w / 2, y: b.y + 30, text, color, life: 1 });
}

// ---------------- Rendering ----------------
let canvas, g, backdrop, corkTex, dpr = 1;

// ---------------- Camera / zoom ----------------
const ZOOM_KEY = 'littleleaps-zoom';
let zoomOn = (() => {
  const v = localStorage.getItem(ZOOM_KEY);
  return v == null ? window.innerWidth < 700 : v === '1';
})();
let view = { x: 0, y: 0, w: W, h: H };

// the part of the scene to show: everything, or just the enclosure and its gear
function targetView() {
  const e = S && S.enclosure ? enc() : null;
  if (!zoomOn || !e) return { x: 0, y: 0, w: W, h: H };
  const b = e.box;
  const x0 = Math.max(0, b.x - 45), x1 = Math.min(W, b.x + b.w + 45);
  const y0 = Math.max(0, b.y - (has('heat') ? 85 : 50)), y1 = Math.min(H, TABLE_Y + 28);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function setZoom(on) {
  zoomOn = on;
  try { localStorage.setItem(ZOOM_KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
  updateView(); UI.renderZoomBtn();
}

function updateView() {
  const v = targetView();
  if (v.x === view.x && v.y === view.y && v.w === view.w && v.h === view.h && canvas.width) return;
  view = v; resizeCanvas();
}

function resizeCanvas() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(view.w * dpr); canvas.height = Math.round(view.h * dpr);
  document.getElementById('frame').style.setProperty('--ar', view.w / view.h);
}

function render() {
  updateView();
  g.setTransform(dpr, 0, 0, dpr, -view.x * dpr, -view.y * dpr);
  g.drawImage(backdrop, 0, 0, W, H);
  const t = R.animT;
  const night = S.phase === 'care' && isNight();
  const e = enc();
  if (!e) {
    g.fillStyle = 'rgba(60,40,10,0.55)'; g.font = '600 22px Nunito, sans-serif'; g.textAlign = 'center';
    g.fillText('Pick an enclosure from the shop to get started', W / 2, 300);
    drawSpider(g, W / 2, 470, 0.36, { time: t, shadow: true, lookX: R.pointer ? clamp((R.pointer.x - W / 2) / 300, -1, 1) : 0, lookY: 0.2 });
    return;
  }
  const st = { has: { panel: has('panel'), led: has('led'), heat: has('heat') }, substrate: S.substrate, mold: S.env.mold, droplets: R.droplets };
  drawEnclosureBack(g, e, st, corkTex);
  g.save(); clipEnclosure(g, e);
  // decor
  for (const p of S.placed) {
    const pos = itemPos(p);
    if (R.drag && R.drag.uid === p.uid) g.globalAlpha = 0.75;
    drawDecor(g, p.id, pos.x, pos.y, pos.sc, t, p.uid * 7 + 3);
    g.globalAlpha = 1;
  }
  // exuvia
  if (S.spider.exuvia && R.hammockSpot) {
    const os = STAGES[Math.max(0, S.spider.stage - 1)].scale;
    drawSpider(g, R.hammockSpot.x + 60 * os, R.hammockSpot.y + 20 * os, os * 0.9, { time: 0, fullness: 0, ghost: true, crouch: 1 });
    g.globalAlpha = 1;
  }
  // draglines
  for (const d of R.draglines) {
    g.strokeStyle = `rgba(255,255,255,${0.5 * d.life})`; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(d.x0, d.y0); g.lineTo(d.x1, d.y1); g.stroke();
  }
  // bugs
  for (const b of R.bugs) drawBug(g, { ...b, angle: 0 }, 1.3);
  // spider
  if (S.phase === 'care' && R.sp) {
    const sp = R.sp, s = S.spider;
    const sleeping = sp.mode === 'sleep';
    const hsh = (k) => {
      const hs = R.hammockSpot, ss = spiderScale(), w = (150 * ss + 10) * k;
      return { x1: hs.x - w, y1: hs.y - 95 * ss, x2: hs.x + w, y2: hs.y - 100 * ss, sag: 80 * ss * Math.max(0.3, k) };
    };
    if (sleeping && S.hammock.built && R.hammockSpot) drawHammock(g, hsh(1), 0.6);
    g.globalAlpha = s.molt === 'molting' ? 0.75 : 1;
    drawSpider(g, sp.x, sp.y, spiderScale(), {
      time: t, walk: sp.walk, crouch: sp.crouch, legPhase: sp.legPhase, lookX: sp.lookX, lookY: sp.lookY,
      shadow: Math.abs(sp.y - floorY()) < 4, excited: sp.excited > 0 || sp.mode === 'stalk',
      eating: sp.mode === 'eat' ? sp.eating : null, fullness: s.fullness / 100, night,
    });
    g.globalAlpha = 1;
    if (S.hammock.built && R.hammockSpot) drawHammock(g, hsh(1), sleeping ? 0.75 : 0.5);
    else if (sp.mode === 'sleep' && R.hammockSpot) drawHammock(g, hsh(Math.min(1, S.hammock.progress)), 0.6);
    if (sp.mode === 'sleep') {
      g.fillStyle = 'rgba(255,255,255,0.8)'; g.font = '600 16px Nunito, sans-serif';
      const zz = (t * 0.6) % 1;
      g.globalAlpha = 1 - zz; g.fillText('z', sp.x + 30 * spiderScale() + 20 + zz * 12, sp.y - 120 * spiderScale() - zz * 26); g.globalAlpha = 1;
    }
  }
  // mist particles
  for (const m of R.mist) { g.fillStyle = `rgba(235,248,255,${0.6 * m.life})`; g.beginPath(); g.arc(m.x, m.y, 2.2, 0, 7); g.fill(); }
  g.restore();
  drawEnclosureFront(g, e, st, t);
  drawEquipment(g, e, st, night);
  // night overlay
  if (S.phase === 'care') {
    const hr = hour();
    let dark = 0;
    if (hr < 5.5 || hr >= 21.5) dark = 1;
    else if (hr < 7.5) dark = 1 - (hr - 5.5) / 2;
    else if (hr >= 19.5) dark = (hr - 19.5) / 2;
    if (dark > 0) { g.fillStyle = `rgba(18,24,58,${0.42 * dark})`; g.fillRect(0, 0, W, H); }
  }
  // floating text
  for (const f of R.hearts) {
    g.globalAlpha = f.life; g.fillStyle = f.color; g.font = '800 22px Nunito, sans-serif'; g.textAlign = 'center';
    g.fillText(f.text, f.x, f.y); g.globalAlpha = 1;
  }
  // drag hint: enclosure outline
  if (R.drag) {
    const b = e.box; g.setLineDash([8, 6]); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2;
    g.strokeRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8); g.setLineDash([]);
  }
  if (R.drag && R.drag.ghost && R.pointer) {
    g.globalAlpha = 0.7;
    const def = ITEMS[R.drag.id], sc = itemScale();
    drawDecor(g, R.drag.id, R.pointer.x, R.pointer.y + (def.ground ? 0 : def.h * sc / 2), sc, t, 5);
    g.globalAlpha = 1;
  }
}

// ---------------- Input (canvas) ----------------
function toCanvas(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: view.x + ((ev.clientX - r.left) / r.width) * view.w, y: view.y + ((ev.clientY - r.top) / r.height) * view.h, inside: ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom };
}
function hitItem(pt) {
  for (let i = S.placed.length - 1; i >= 0; i--) {
    const p = S.placed[i], pos = itemPos(p);
    if (pt.x > pos.x - pos.w / 2 && pt.x < pos.x + pos.w / 2 && pt.y > pos.y - pos.h && pt.y < pos.y + 4) return p;
  }
  return null;
}
function insideBox(pt, m = 0) { const b = enc().box; return pt.x > b.x - m && pt.x < b.x + b.w + m && pt.y > b.y - m && pt.y < b.y + b.h + m; }

function placeAt(p, pt) {
  const b = enc().box, def = ITEMS[p.id], sc = itemScale();
  p.fx = clamp((pt.x - b.x) / b.w, 0, 1);
  p.fy = clamp((pt.y + (def.ground ? 0 : (def.h * sc) / 2) - b.y) / b.h, 0, 1);
}

function setupInput() {
  canvas.addEventListener('pointerdown', ev => {
    const pt = toCanvas(ev); R.pointer = pt;
    if (!S.enclosure) return;
    if (R.sp && S.phase === 'care') {
      const sc = spiderScale();
      if (Math.abs(pt.x - R.sp.x) < 90 * sc && pt.y < R.sp.y + 10 && pt.y > R.sp.y - 130 * sc) {
        R.sp.excited = 1.5;
        if (!S.seen.poke) { S.seen.poke = true; toast(`${S.name} waves his pedipalps at you 👋`, 'soft'); }
        return;
      }
    }
    const it = hitItem(pt);
    if (it) {
      const pos = itemPos(it);
      R.drag = { uid: it.uid, id: it.id, offx: pos.x - pt.x, offy: pos.y - pt.y };
      canvas.setPointerCapture(ev.pointerId);
    }
  });
  canvas.addEventListener('pointermove', ev => {
    const pt = toCanvas(ev); R.pointer = pt;
    if (R.drag && !R.drag.ghost) {
      const p = S.placed.find(q => q.uid === R.drag.uid);
      if (p) {
        const def = ITEMS[p.id], sc = itemScale();
        placeAt(p, { x: pt.x + R.drag.offx, y: pt.y + R.drag.offy - (def.ground ? 0 : (def.h * sc) / 2) });
        R.drag.out = !insideBox(pt, 30);
      }
    }
  });
  const end = ev => {
    if (R.drag && !R.drag.ghost) {
      const pt = toCanvas(ev);
      if (!insideBox(pt, 30)) {
        S.placed = S.placed.filter(q => q.uid !== R.drag.uid);
        toast(`${ITEMS[R.drag.id].name} moved to storage.`, 'soft');
      }
      R.drag = null; afterLayoutChange();
    }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', () => { R.drag = null; });
  canvas.addEventListener('pointerleave', () => { if (!R.drag) R.pointer = null; });
}

// drag from storage card (called by UI)
function startStorageDrag(id, ev) {
  if (!S.enclosure) { toast('Buy an enclosure first.', 'bad'); return; }
  ev.preventDefault();
  R.drag = { id, ghost: true };
  const move = e2 => { R.pointer = toCanvas(e2); };
  const up = e2 => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
    const pt = toCanvas(e2);
    if (pt.inside && insideBox(pt, 20) && freeCount(id) > 0) {
      const p = { uid: R.uid++, id, fx: 0.5, fy: 0.5 }; placeAt(p, pt); S.placed.push(p);
    }
    R.drag = null; afterLayoutChange();
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  move(ev);
}

// ---------------- Main loop ----------------
let lastT = 0, statTimer = 0;
function frame(ts) {
  const realDt = Math.min(0.1, (ts - lastT) / 1000 || 0); lastT = ts;
  const speed = S.speed;
  const animDt = realDt * (speed === 0 ? 0 : Math.min(speed, 2));
  R.animT += realDt;
  if (S.phase === 'care' && S.enclosure) {
    const dtDays = (realDt * speed) / DAY_SECONDS;
    if (dtDays > 0) simulate(dtDays);
    if (animDt > 0) { updateSpider(animDt); updateBugs(animDt, dtDays); }
  }
  // particles
  for (const m of R.mist) { m.x += m.vx * realDt; m.y += m.vy * realDt; m.vy += 120 * realDt; m.life -= realDt * 0.9; }
  R.mist = R.mist.filter(m => m.life > 0);
  for (const d of R.droplets) { d.life -= realDt * 0.05 * Math.max(1, speed); d.y += d.r > 3.4 ? realDt * 6 : 0; }
  R.droplets = R.droplets.filter(d => d.life > 0);
  for (const d of R.draglines) if (!d.live) d.life -= realDt * 0.35;
  R.draglines = R.draglines.filter(d => d.life > 0).slice(-6);
  for (const f of R.hearts) { f.y -= realDt * 30; f.life -= realDt * 0.7; }
  R.hearts = R.hearts.filter(f => f.life > 0);

  render();
  statTimer += realDt;
  if (statTimer > 0.25) { statTimer = 0; UI.tick(); }
  if (ts - R.lastSave > 5000) { R.lastSave = ts; saveGame(); }
  requestAnimationFrame(frame);
}

function startGame(state) {
  S = state;
  if (!S.today) S.today = freshToday();
  if (S.feeders.fruitfly == null) S.feeders.fruitfly = 0;
  // the water dish was retired: refund any owned ones
  if (S.owned.dish) {
    S.money += S.owned.dish * 3; delete S.owned.dish;
    S.placed = S.placed.filter(p => p.id !== 'dish');
    S.log.unshift({ day: S.day, text: 'The deep water dish was removed from the game, and you were refunded. He drinks mist droplets instead!', kind: 'tip' });
  }
  S.placed = S.placed.filter(p => ITEMS[p.id]);
  for (const l of S.log) if (!l.report) l.text = l.text.replace(/^\+(\d+) credits: Day \d+ care report$/, '+$1 credits (daily earnings)');
  if (S.enclosure) { rebuildPerches(); if (S.phase === 'care') resetSpider(); }
  for (const b of S.bugsSaved || []) spawnBug(b.type, { instant: true, onLedge: b.onLedge });
  for (const p of S.placed) R.uid = Math.max(R.uid, (p.uid || 0) + 1);
  UI.init();
}

window.addEventListener('load', () => {
  canvas = document.getElementById('view'); g = canvas.getContext('2d');
  backdrop = makeBackdrop(); corkTex = makeCorkTexture();
  resizeCanvas(); window.addEventListener('resize', resizeCanvas);
  setupInput();
  const saved = loadGame();
  if (saved) startGame(saved);
  else { S = newState('Pip'); UI.init(); UI.showStart(); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
  window.addEventListener('beforeunload', saveGame);
  requestAnimationFrame(frame);
});
