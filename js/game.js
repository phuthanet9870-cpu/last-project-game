'use strict';
/* ============================================================
   RIFTBOUND — engine
   ============================================================ */
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
  cv.width = W * DPR; cv.height = H * DPR; cv.style.width = W + 'px'; cv.style.height = H + 'px';
}
addEventListener('resize', resize); resize();

let P = null, G = null, mode = 'title', panel = null;
const keys = {}, mouse = {x: 0, y: 0, wx: 0, wy: 0, l: false, r: false};
const cam = {x: 0, y: 0, shake: 0};
const SETTINGS = {sound: true, autoSalvage: false};
const SAVE_KEY = 'riftbound_save_v1';

/* ---------------- audio ---------------- */
const AU = {ctx: null, last: {}};
function sfx(t) {
  if (!SETTINGS.sound) return;
  try {
    if (!AU.ctx) AU.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const c = AU.ctx, now = c.currentTime;
    if (AU.last[t] && now - AU.last[t] < .05) return; AU.last[t] = now;
    const tone = (f, d, type, v, f2) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, now); if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + d);
      g.gain.setValueAtTime(v, now); g.gain.exponentialRampToValueAtTime(.0001, now + d);
      o.connect(g); g.connect(c.destination); o.start(now); o.stop(now + d);
    };
    switch (t) {
      case 'hit': tone(180, .08, 'square', .04, 90); break;
      case 'swing': tone(300, .09, 'sawtooth', .025, 120); break;
      case 'cast': tone(420, .14, 'triangle', .05, 760); break;
      case 'boom': tone(110, .35, 'sawtooth', .07, 35); break;
      case 'hurt': tone(140, .18, 'square', .07, 60); break;
      case 'kill': tone(520, .07, 'square', .025, 260); break;
      case 'pick': tone(700, .08, 'triangle', .05, 1000); break;
      case 'gold': tone(1100, .06, 'square', .03, 1500); break;
      case 'level': tone(440, .5, 'triangle', .08, 1320); break;
      case 'leg': tone(330, .8, 'triangle', .09, 990); setTimeout(() => AU.ctx && sfx('level'), 150); break;
      case 'boss': tone(70, 1.2, 'sawtooth', .1, 40); break;
      case 'portal': tone(260, .6, 'sine', .08, 520); break;
    }
  } catch (e) {}
}

/* ---------------- input ---------------- */
function aimA() { return Math.atan2(mouse.wy - P.y, mouse.wx - P.x); }
cv.addEventListener('mousedown', e => { if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; sfx('init'); });
addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
cv.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.l = mouse.r = false; });
addEventListener('keydown', e => {
  if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (keys[e.code]) return;
  keys[e.code] = true;
  if (mode === 'title') return;
  if (e.code === 'Escape') { if (panel) closePanel(); else if (mode === 'play') openPanel('pause'); return; }
  if (e.code === 'KeyI') togglePanel('inv');
  else if (e.code === 'KeyT' || e.code === 'KeyK') togglePanel('skills');
  if (mode !== 'play' || panel) return;
  if (e.code === 'Space') playerDash();
  if (e.code === 'KeyF') usePotion();
  if (e.code === 'KeyM') { SETTINGS.sound = !SETTINGS.sound; toast(SETTINGS.sound ? '🔊 เปิดเสียง' : '🔇 ปิดเสียง'); }
});
addEventListener('keyup', e => { keys[e.code] = false; });

/* ---------------- later() timers ---------------- */
function later(t, fn) { G.timers.push({t, fn}); }

/* ---------------- player ---------------- */
function newPlayer(cls) {
  P = {cls, level: 1, xp: 0, pts: 0, gold: 0, skills: {}, pass: {}, slots: [null, null, null, null], inv: [], eq: {},
    potions: 3, kills: 0, maxFloor: 1, cp: 1, x: 0, y: 0, r: 13, hp: 1, mana: 1, vx: 0, vy: 0,
    cd: {}, cdMax: {}, bcd: 0, dashCd: 0, buffs: [], shield: 0, invT: 0, divine: 0, hitT: 0, pcd: 0, potProg: 0,
    spin: null, dash: null, face: 0, castT: 0, s: null};
  const first = CLASSES[cls].skills[0];
  P.skills[first.id] = 1; P.slots[0] = first.id;
  P.eq.weapon = genItem(1, {slot: 'weapon', rarity: 0, mf: 0});
  recalc(); P.hp = P.maxHp; P.mana = P.maxMana;
}
function saveGame() {
  if (!P) return;
  try {
    const {cls, level, xp, pts, gold, skills, pass, slots, inv, eq, potions, kills, maxFloor} = P;
    const cp = G ? 1 + 5 * Math.floor((G.floor - 1) / 5) : P.cp;
    localStorage.setItem(SAVE_KEY, JSON.stringify({v: 1, P: {cls, level, xp, pts, gold, skills, pass, slots, inv, eq, potions, kills, maxFloor, cp}, settings: SETTINGS}));
  } catch (e) {}
}
function loadSave() {
  try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
}
function loadGame(sv) {
  newPlayer(sv.P.cls);
  Object.assign(P, sv.P);
  P.cd = {}; P.cdMax = {}; P.buffs = [];
  Object.assign(SETTINGS, sv.settings || {});
  recalc(); P.hp = P.maxHp; P.mana = P.maxMana;
}
function giveXp(n) {
  if (P.level >= MAX_LVL) return;
  P.xp += n;
  while (P.xp >= xpNeed(P.level) && P.level < MAX_LVL) {
    P.xp -= xpNeed(P.level); P.level++; P.pts++;
    recalc(); P.hp = P.maxHp; P.mana = P.maxMana;
    sfx('level'); toast(`⬆️ เลเวล ${P.level}! ได้แต้มสกิล +1 (กด T)`, '#ffe14d');
    ftext(P.x, P.y - 40, 'LEVEL UP!', '#ffe14d', 22);
    burst(P.x, P.y, '#ffe14d', 30, 200, .8, 3);
    const unl = CLASSES[P.cls].skills.find(s => s.lvl === P.level);
    if (unl) toast(`🔓 ปลดล็อกสกิลใหม่: ${unl.n}`, '#9fe');
  }
}
function addBuff(b) {
  P.buffs = P.buffs.filter(x => x.n !== b.n);
  P.buffs.push({n: b.n, t: b.dur, max: b.dur, mods: b.mods || {}, col: b.col});
  recalc();
}
function usePotion() {
  if (P.potions <= 0 || P.pcd > 0 || P.hp >= P.maxHp) return;
  P.potions--; P.pcd = 5;
  const h = P.maxHp * .5; P.hp = Math.min(P.maxHp, P.hp + h);
  ftext(P.x, P.y - 30, '+' + fmt(h), '#5aff8a', 18); burst(P.x, P.y, '#ff5a6a', 14, 120, .6, 3); sfx('pick');
}
function healP(n) { if (n <= 0 || P.hp <= 0) return; P.hp = Math.min(P.maxHp, P.hp + n); }

function hurtPlayer(dmg, src) {
  if (P.invT > 0 || P.divine > 0 || P.hp <= 0) return;
  const s = P.s;
  const armorRed = clamp(s.armor / (s.armor + 60 + 22 * G.floor), 0, .85);
  let d = dmg * (1 - armorRed) * (1 - s.dr / 100);
  if (s.leg.manaShield && P.mana > 0) { const m = Math.min(P.mana, d * .2); P.mana -= m; d -= m; }
  if (P.shield > 0) { const a = Math.min(P.shield, d); P.shield -= a; d -= a; }
  d = Math.max(1, d);
  if (d < 1.01 && dmg <= 0) return;
  P.hp -= d; P.hitT = .12; cam.shake = Math.max(cam.shake, 5);
  ftext(P.x + rnd(-10, 10), P.y - 24, fmt(d), '#ff5a5a', 15);
  sfx('hurt');
  if (src && src.hp > 0 && s.leg.thorns && !src.boss) hurtEnemy(src, s.wdmg * 1.5, false, 'phys', {});
  if (P.hp <= 0) playerDie();
}

/* ---------------- floors ---------------- */
function zoneOf(f) { return ZONES[Math.floor((f - 1) / 5) % ZONES.length]; }
function startFloor(f) {
  const boss = f % 5 === 0, z = zoneOf(f);
  const w = boss ? 1500 : 2800, h = boss ? 1200 : 2000;
  G = {floor: f, zone: z, boss, w, h, enemies: [], projs: [], eprojs: [], zones: [], tele: [], beams: [], vfx: [], parts: [], texts: [],
    drops: [], minions: [], obs: [], timers: [], corpses: [], t: 0, killed: 0, total: 0, portal: null, bossE: null, bg: null,
    portalOpen: false, fade: 1, nextPack: 1, bossDone: false};
  P.x = boss ? w / 2 : 260; P.y = boss ? h - 160 : h - 260; P.vx = P.vy = 0; P.dash = null; P.spin = null;
  cam.x = P.x; cam.y = P.y;
  // obstacles
  if (boss) {
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .3; G.obs.push({x: w / 2 + Math.cos(a) * 480, y: h / 2 + Math.sin(a) * 360, r: 30}); }
  } else {
    let tries = 0;
    while (G.obs.length < 42 && tries++ < 400) {
      const o = {x: rnd(120, w - 120), y: rnd(120, h - 120), r: rnd(24, 58)};
      if (dist(o.x, o.y, P.x, P.y) < 300 || dist(o.x, o.y, w - 240, 240) < 260) continue;
      G.obs.push(o);
    }
  }
  buildBg();
  if (boss) spawnBoss(f); else spawnPacks(f);
  recalc();
  if (!boss) G.portalPos = {x: w - 240, y: 240};
  saveGame();
  banner(boss ? '⚠ ' + G.bossDef.n : `ชั้น ${f}`, boss ? G.bossDef.th : z.th, boss);
  sfx(boss ? 'boss' : 'portal');
}
function buildBg() {
  const c = document.createElement('canvas'); c.width = G.w; c.height = G.h;
  const g = c.getContext('2d'), z = G.zone;
  g.fillStyle = z.bg; g.fillRect(0, 0, G.w, G.h);
  for (let x = 0; x < G.w; x += 80) for (let y = 0; y < G.h; y += 80) {
    g.fillStyle = ((x + y) / 80) % 2 ? z.tile : z.bg; g.globalAlpha = .55; g.fillRect(x, y, 80, 80);
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,255,255,${rnd(.01, .04)})`; g.fillRect(rnd(0, G.w), rnd(0, G.h), rnd(1, 3), rnd(1, 3)); }
  g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2;
  for (let i = 0; i < 140; i++) { let x = rnd(0, G.w), y = rnd(0, G.h); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += rnd(-30, 30); y += rnd(-30, 30); g.lineTo(x, y); } g.stroke(); }
  g.globalAlpha = .08; g.fillStyle = z.acc;
  for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(rnd(0, G.w), rnd(0, G.h), rnd(40, 160), 0, TAU); g.fill(); }
  g.globalAlpha = 1;
  const gr = g.createRadialGradient(G.w / 2, G.h / 2, Math.min(G.w, G.h) * .35, G.w / 2, G.h / 2, Math.max(G.w, G.h) * .72);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.65)');
  g.fillStyle = gr; g.fillRect(0, 0, G.w, G.h);
  g.strokeStyle = z.acc; g.globalAlpha = .5; g.lineWidth = 6; g.strokeRect(3, 3, G.w - 6, G.h - 6);
  G.bg = c;
}
function hpBase(f) { return 22 * Math.pow(1.17, f - 1); }
function dmgBase(f) { return 5 * Math.pow(1.13, f - 1); }
function mkEnemy(type, x, y, o = {}) {
  const t = ET[type], f = G.floor;
  const champ = !!o.champ;
  const e = {type, x, y, r: t.r * (champ ? 1.35 : 1), hp: 0, max: 0, dmg: dmgBase(f) * t.dmg * (champ ? 1.4 : 1),
    spd: t.spd * (champ ? 1.08 : 1), ai: t.ai, col: mixCol(t.col, G.zone.acc, .3), st: {}, atk: 0, acd: rnd(0, 1.2),
    pack: o.pack || 0, aggro: false, aggroR: 560, hitT: 0, champ, aff: o.aff || [], add: !!o.add, face: 0, xp: t.xp, shield: 0, name: t.n, dotAcc: 0, dotT: .5};
  e.max = e.hp = hpBase(f) * t.hp * (champ ? 5.5 : 1);
  if (champ) { e.xp *= 6; if (e.aff.includes('shielded')) e.shield = e.max * .6; }
  if (e.aff.includes('swift')) e.spd *= 1.45;
  if (o.aggro) e.aggro = true;
  return e;
}
function spawnPacks(f) {
  const z = G.zone, pool = z.mob.filter(m => ET[m].minF <= f);
  const n = clamp(Math.round(8 + f * .7), 8, 22);
  const placed = [];
  for (let i = 0; i < n; i++) {
    let x, y, tries = 0;
    do { x = rnd(220, G.w - 220); y = rnd(220, G.h - 220); tries++; } while ((dist(x, y, P.x, P.y) < 650 || dist(x, y, G.w - 240, 240) < 240 || placed.some(p => dist(p.x, p.y, x, y) < 260)) && tries < 60);
    placed.push({x, y});
    const main = pick(pool), packId = i + 1;
    const elite = f >= 2 && Math.random() < .2;
    let size = main === 'imp' ? ri(6, 9) : main === 'brute' ? ri(1, 2) : ri(3, 5);
    for (let k = 0; k < size; k++) {
      const type = Math.random() < .25 ? pick(pool) : main;
      const e = mkEnemy(type, x + rnd(-70, 70), y + rnd(-70, 70), {pack: packId});
      pushOut(e); G.enemies.push(e); G.total++;
    }
    if (elite) {
      const nAff = f < 8 ? 1 : 2, aff = [];
      while (aff.length < nAff) { const a = pick(Object.keys(EAFFIX)); if (!aff.includes(a)) aff.push(a); }
      const type = pick(pool.filter(m => m !== 'imp'));
      const e = mkEnemy(type, x, y, {pack: packId, champ: true, aff});
      pushOut(e); G.enemies.push(e); G.total++;
    }
  }
}
function spawnBoss(f) {
  const def = BOSSES[(f / 5 - 1) % BOSSES.length]; G.bossDef = def;
  const e = mkEnemy('husk', G.w / 2, G.h / 2 - 160, {aggro: true});
  Object.assign(e, {boss: true, bid: def.id, name: def.n, r: def.r, col: def.col, ai: 'boss', cdA: 2.5, busy: 0, ph: 1, alpha: 1, aggroR: 99999, xp: 60});
  e.max = e.hp = hpBase(f) * def.hpm; e.dmg = dmgBase(f) * def.dmg; e.spd = def.spd;
  G.enemies.push(e); G.bossE = e; G.total = 1;
}
function pushOut(e) {
  for (const o of G.obs) { const d = dist(e.x, e.y, o.x, o.y); if (d < o.r + e.r) { const a = Math.atan2(e.y - o.y, e.x - o.x); e.x = o.x + Math.cos(a) * (o.r + e.r + 1); e.y = o.y + Math.sin(a) * (o.r + e.r + 1); } }
  e.x = clamp(e.x, e.r + 10, G.w - e.r - 10); e.y = clamp(e.y, e.r + 10, G.h - e.r - 10);
}
function nextFloor() {
  const f = G.floor + 1;
  P.maxFloor = Math.max(P.maxFloor, f);
  P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .3);
  P.potions = Math.min(3, P.potions + 1);
  startFloor(f);
}
function playerDie() {
  mode = 'dead'; P.hp = 0; mouse.l = mouse.r = false;
  sfx('boom'); showDeath();
}
function respawn() {
  const cp = 1 + 5 * Math.floor((G.floor - 1) / 5);
  P.buffs = []; recalc(); P.hp = P.maxHp; P.mana = P.maxMana; P.potions = 3; P.shield = 0; P.invT = 2; P.cd = {}; P.bcd = 0;
  mode = 'play'; hideDeath(); startFloor(cp);
}
function travelTo(f) {
  P.buffs = []; recalc(); P.hp = P.maxHp; P.mana = P.maxMana; P.cd = {};
  closePanel(); mode = 'play'; startFloor(f);
}

/* ---------------- effects ---------------- */
function burst(x, y, col, n, spd, life, size) {
  if (G.parts.length > 700) return;
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), s = rnd(.2, 1) * spd;
    G.parts.push({x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(.5, 1) * life, max: life, col, size: rnd(.6, 1.2) * size});
  }
}
function ftext(x, y, s, col, size) { if (G.texts.length < 70) G.texts.push({x, y, s, col, size: size || 14, t: 0, vx: rnd(-12, 12)}); }
function addVfx(dur, draw) { G.vfx.push({t: 0, dur, draw}); }
function vfxRing(x, y, r, col, dur = .35, w = 5) {
  addVfx(dur, (c, k) => { c.globalAlpha = (1 - k) * .9; c.strokeStyle = col; c.lineWidth = w * (1 - k) + 1; c.beginPath(); c.arc(x, y, r * (.25 + .75 * Math.sqrt(k)), 0, TAU); c.stroke();
    c.globalAlpha = (1 - k) * .18; c.fillStyle = col; c.fill(); });
}
function vfxArc(x, y, a, range, arc, col, dur = .18) {
  addVfx(dur, (c, k) => { c.globalAlpha = (1 - k) * .8; c.fillStyle = col; c.beginPath(); c.moveTo(x, y); c.arc(x, y, range * (.7 + .3 * k), a - arc / 2, a + arc / 2); c.closePath(); c.fill(); });
}
function vfxBolt(x1, y1, x2, y2, col, dur = .2) {
  const pts = [[x1, y1]]; const n = 6, dx = (x2 - x1) / n, dy = (y2 - y1) / n;
  for (let i = 1; i < n; i++) pts.push([x1 + dx * i + rnd(-12, 12), y1 + dy * i + rnd(-12, 12)]); pts.push([x2, y2]);
  addVfx(dur, (c, k) => { c.globalAlpha = 1 - k; c.strokeStyle = col; c.lineWidth = 4 - 2 * k; c.shadowColor = col; c.shadowBlur = 12; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.shadowBlur = 0; });
}
function shake(n) { cam.shake = Math.max(cam.shake, n); }

/* ---------------- combat core ---------------- */
function enemiesIn(x, y, r) { const o = []; for (const e of G.enemies) if (e.hp > 0 && dist(x, y, e.x, e.y) <= r + e.r) o.push(e); return o; }
function areaMul() { return 1 + P.s.area / 100; }
function applyStatus(e, k, a, d) {
  const boss = e.boss, elite = e.champ;
  if (k === 'burn' || k === 'poison' || k === 'bleed') {
    const dps = d * a[1];
    const cur = e.st[k];
    if (k === 'poison' && cur) { cur.n = Math.min(10, cur.n + 1); cur.dps = Math.min(cur.dps + dps, dps * 10 + cur.dps * .01); cur.t = a[0]; }
    else if (!cur || dps >= cur.dps) e.st[k] = {t: a[0], dps, n: 1};
    else cur.t = Math.max(cur.t, a[0]);
  } else if (k === 'stun') {
    if (a[0] <= 0 || boss) return;
    e.st.stun = {t: Math.max((e.st.stun ? e.st.stun.t : 0), a[0] * (elite ? .5 : 1))};
  } else if (k === 'chill') {
    if (a[0] <= 0) return; e.st.chill = {t: a[0] * (boss ? .5 : 1)};
  } else if (k === 'vuln') { e.st.vuln = {t: a[0], m: a[1] || 1.25}; }
  else if (k === 'blind') { e.st.blind = {t: a[0]}; }
}
function strike(e, coef, el, st, o = {}) {
  if (e.hp <= 0) return 0;
  const s = P.s;
  let d = s.wdmg * coef * (1 + s.dmgPct / 100) * (1 + (s.elem[el] || 0) / 100) * rnd(.93, 1.07) * (o.mult || 1);
  if (s.leg.lowLife && P.hp < P.maxHp * .4) d *= 1.6;
  if (s.leg.glass) d *= 1.8;
  if (e.st.vuln) d *= e.st.vuln.m;
  if ((e.st.poison || e.st.bleed) && s.vsDot) d *= 1 + s.vsDot / 100;
  const crit = Math.random() * 100 < s.crit + (o.crit || 0);
  if (crit) d *= 1 + s.critDmg / 100;
  hurtEnemy(e, d, crit, el, o);
  if (st) for (const k in st) applyStatus(e, k, st[k], d);
  if (o.knock && e.hp > 0 && !e.boss) { const a = angTo(P.x, P.y, e.x, e.y); e.x += Math.cos(a) * o.knock * .35; e.y += Math.sin(a) * o.knock * .35; pushOut(e); }
  // on-hit
  if (!o.noProc) {
    if (s.ls > 0) healP(Math.min(d * s.ls / 100, P.maxHp * .04));
    if (s.loh > 0) healP(s.loh);
    if (crit && s.leg.critBurst) explode(e.x, e.y, 70, .5, el, {noProc: true});
    if (s.leg.chainOnHit && Math.random() < .2) chainFrom(e, 3, 200, .8, 'lightning', {noProc: true});
  }
  return d;
}
function hurtEnemy(e, d, crit, el, o = {}) {
  if (e.hp <= 0) return;
  if (e.shield > 0) { const a = Math.min(e.shield, d); e.shield -= a; d -= a; if (d <= 0) { ftext(e.x, e.y - e.r, '🛡', '#b0b8ff', 12); return; } }
  e.hp -= d; e.hitT = .09; e.aggro = true;
  if (e.pack) for (const x of G.enemies) if (x.pack === e.pack) x.aggro = true;
  const ec = ELEM[el] ? ELEM[el].c : '#fff';
  ftext(e.x + rnd(-8, 8), e.y - e.r - 6, fmt(d) + (crit ? '!' : ''), crit ? '#ffe14d' : (el === 'phys' ? '#fff' : ec), crit ? 20 : 13);
  if (G.parts.length < 600) burst(e.x, e.y, ec, crit ? 6 : 2, 140, .35, 2.5);
  sfx('hit');
  if (e.aff.includes('vampiric') && o.src !== 'dot') e.hp = Math.min(e.max, e.hp + d * .03);
  if (e.hp <= 0) killEnemy(e);
}
function explode(x, y, r, coef, el, o = {}) {
  r *= areaMul();
  vfxRing(x, y, r, ELEM[el] ? ELEM[el].c : '#fff', .3, 4);
  for (const e of enemiesIn(x, y, r)) strike(e, coef, el, o.st, o);
}
function chainFrom(e0, jumps, range, coef, el, o = {}, col = '#ffee66') {
  const hit = new Set([e0]); let cur = e0;
  for (let i = 0; i < jumps; i++) {
    let best = null, bd = range * areaMul();
    for (const e of G.enemies) if (e.hp > 0 && !hit.has(e)) { const d = dist(cur.x, cur.y, e.x, e.y); if (d < bd) { bd = d; best = e; } }
    if (!best) break;
    vfxBolt(cur.x, cur.y, best.x, best.y, col); hit.add(best);
    strike(best, coef, el, o.st, o); cur = best;
  }
}
function dropAt(x, y, item, extra) { G.drops.push(Object.assign({x: x + rnd(-14, 14), y: y + rnd(-14, 14), item, t: 0, vz: rnd(60, 110)}, extra || {})); }
function killEnemy(e) {
  if (e.dead) return;
  e.dead = true; e.hp = 0;
  P.kills++;
  if (!e.add) G.killed++;
  G.corpses.push({x: e.x, y: e.y, t: 0, max: e.max});
  if (G.corpses.length > 40) G.corpses.shift();
  burst(e.x, e.y, e.col, e.boss ? 60 : 12, 190, .6, 3);
  sfx('kill');
  const f = G.floor, s = P.s;
  giveXp(5 * Math.pow(1.15, f - 1) * e.xp);
  if (s.leg.killExplode) explode(e.x, e.y, 90, 1.2, 'fire', {noProc: true});
  if (s.leg.killCdr) for (const k in P.cd) P.cd[k] = Math.max(0, P.cd[k] - .4);
  if (P.dash && P.dash.resetId) P.cd[P.dash.resetId] = 0;
  if (e.mark) { explode(e.x, e.y, e.mark.radius, e.mark.coef, e.mark.el, {noProc: true}); }
  if (e.aff.includes('volatile')) teleCirc(e.x, e.y, 110, .9, () => blastP(e.x, e.y, 110, e.dmg * 2, e));
  // drops
  P.potProg++; if (P.potProg >= 40) { P.potProg = 0; if (P.potions < 3) { P.potions++; ftext(P.x, P.y - 40, '+🧪', '#ff7a8a', 16); } }
  if (Math.random() < .55) dropAt(e.x, e.y, null, {gold: Math.round(ri(3, 9) * Math.pow(1.13, f) * (1 + s.gf / 100) * (e.champ ? 4 : 1))});
  if (Math.random() < .07) dropAt(e.x, e.y, null, {globe: true});
  const il = f + (e.champ ? 1 : 0);
  if (e.boss) { bossLoot(e); }
  else if (e.champ) { for (let i = 0; i < ri(2, 3); i++) dropAt(e.x, e.y, genItem(il, {min: 1, boost: 3})); }
  else if (Math.random() < .09 + s.mf / 4000) dropAt(e.x, e.y, genItem(il));
  if (e.boss) {
    G.bossDone = true; openPortal(e.x, e.y); P.maxFloor = Math.max(P.maxFloor, f + 1);
    banner('🏆 พิชิตบอส!', e.name, true); sfx('level'); shake(18);
    for (const x of G.enemies) if (x !== e && x.hp > 0) { x.hp = 0; x.dead = true; burst(x.x, x.y, x.col, 8, 150, .5, 3); }
    G.eprojs.length = 0; G.tele.length = 0; G.beams.length = 0;
  } else if (!G.boss && !G.portalOpen && G.total && G.killed / G.total >= .7) {
    openPortal(G.portalPos.x, G.portalPos.y); toast('🌀 ประตูมิติเปิดแล้ว! (ลูกศรชี้ทาง)', '#9ff');
  }
}
function bossLoot(e) {
  const f = G.floor;
  dropAt(e.x, e.y, genItem(f + 2, {rarity: 3}));
  for (let i = 0; i < 3; i++) dropAt(e.x, e.y, genItem(f + 1, {min: 2, boost: 4}));
  for (let i = 0; i < 4; i++) dropAt(e.x, e.y, genItem(f + 1, {min: 1, boost: 3}));
  for (let i = 0; i < 6; i++) dropAt(e.x, e.y, null, {gold: Math.round(ri(20, 50) * Math.pow(1.13, f) * (1 + P.s.gf / 100))});
}
function openPortal(x, y) { G.portal = {x, y}; G.portalOpen = true; sfx('portal'); }

/* ---------------- skills ---------------- */
function targetPoint(range) {
  const a = aimA(), d = Math.min(dist(P.x, P.y, mouse.wx, mouse.wy), range);
  return {x: P.x + Math.cos(a) * d, y: P.y + Math.sin(a) * d};
}
function spawnProj(x, y, a, q, extra) {
  const pr = {x, y, vx: Math.cos(a) * q.speed, vy: Math.sin(a) * q.speed, a, r: q.r * (q.shape === 'orb' ? areaMul() : 1), coef: q.coef, el: q.el, st: q.st, pierce: q.pierce + P.s.pierce,
    life: q.life, aoe: q.aoe, aoeCoef: q.aoeCoef, pulse: q.pulse, pt: 0, col: q.col, shape: q.shape, hit: new Set(), tr: 0, crit: q.crit};
  G.projs.push(Object.assign(pr, extra || {}));
}
const KIND = {
  arc(q, sk, r, basic) {
    const a = aimA(), range = q.range * (1 + P.s.area / 200), col = ELEM[q.el] ? ELEM[q.el].c : '#fff';
    vfxArc(P.x, P.y, a, range, q.arc, col, .16);
    let any = 0;
    for (const e of G.enemies) {
      if (e.hp <= 0) continue;
      const d = dist(P.x, P.y, e.x, e.y);
      if (d > range + e.r) continue;
      if (Math.abs(angDiff(angTo(P.x, P.y, e.x, e.y), a)) < q.arc / 2 + Math.atan2(e.r, Math.max(d, 1))) { strike(e, q.coef, q.el, q.st, {knock: q.knock, crit: q.crit}); any++; }
    }
    P.face = a; P.lunge = .08;
    sfx('swing');
    if (basic && any) P.mana = Math.min(P.maxMana, P.mana + 2);
  },
  proj(q, sk, r, basic) {
    const a = aimA(), n = q.n + (P.s.xproj ? 1 : 0), waves = q.waves || 1;
    const fire = w => {
      const full = q.spread >= TAU - .01;
      for (let i = 0; i < n; i++) {
        const ang = full ? a + TAU * i / n + (w ? TAU / n / 2 : 0) : a + (n > 1 ? (i / (n - 1) - .5) * q.spread : 0);
        spawnProj(P.x + Math.cos(ang) * 18, P.y + Math.sin(ang) * 18, ang, q);
      }
    };
    fire(0); for (let w = 1; w < waves; w++) later(w * .25, () => fire(w));
    P.face = a; sfx(basic ? 'swing' : 'cast');
    if (basic) P.mana = Math.min(P.maxMana, P.mana + 1.5);
  },
  nova(q) {
    const radius = q.radius * areaMul(), col = q.col || '#fff';
    vfxRing(P.x, P.y, radius, col, .45, 8); shake(q.shake || 4);
    let n = 0;
    for (const e of enemiesIn(P.x, P.y, radius)) { strike(e, q.coef, q.el, q.st, {knock: q.knock}); if (q.heal && n < 6) { healP(P.maxHp * q.heal); } n++; }
    if (q.selfHeal) { healP(P.maxHp * q.selfHeal); ftext(P.x, P.y - 34, '+', '#5aff8a', 16); }
    sfx(q.shake ? 'boom' : 'cast');
  },
  zone(q) {
    const t = q.at === 'self' ? {x: P.x, y: P.y} : targetPoint(q.range);
    G.zones.push({x: t.x, y: t.y, r: q.radius * areaMul(), q, t: 0, tt: 0, fired: 0, follow: q.at === 'self'});
    sfx('cast');
  },
  dash(q, sk) {
    const a = aimA();
    P.dash = {a, t: 0, dur: .18, dist: q.dist, q, hit: new Set(), resetId: q.resetOnKill ? sk.id : null};
    P.invT = Math.max(P.invT, q.inv || .3);
    if (q.buff) addBuff(q.buff);
    P.face = a; sfx('swing');
  },
  buff(q) {
    addBuff({n: q.n, dur: q.dur, mods: q.mods, col: q.col});
    if (q.shield) P.shield = P.maxHp * q.shield;
    if (q.inv) P.divine = q.dur;
    vfxRing(P.x, P.y, 60, q.col || '#fff', .5, 6); sfx('cast');
  },
  spin(q) { P.spin = {t: q.dur, tk: 0, q, ang: 0}; sfx('swing'); },
  chain(q) {
    let best = null, bd = q.start;
    for (const e of G.enemies) if (e.hp > 0) { const dm = dist(mouse.wx, mouse.wy, e.x, e.y); if (dm < bd + 120 && dist(P.x, P.y, e.x, e.y) < 520 && dm < bd + 120) { if (!best || dm < bd) { best = e; bd = dm; } } }
    if (!best) return false;
    vfxBolt(P.x, P.y, best.x, best.y, q.col); strike(best, q.coef, q.el, q.st);
    chainFrom(best, q.jumps + (P.s.xproj ? 2 : 0), q.range, q.coef, q.el, {st: q.st}, q.col);
    sfx('cast');
  },
  summon(q, sk) {
    const cap = q.cap + P.s.minCap;
    const same = G.minions.filter(m => m.type === q.type);
    for (let i = 0; i < q.n; i++) {
      if (same.length + i >= cap) { const old = G.minions.find(m => m.type === q.type); if (old) G.minions.splice(G.minions.indexOf(old), 1); }
      const gol = q.type === 'golem', a = rnd(0, TAU);
      const hp = P.maxHp * (gol ? 1.5 : .35) * (1 + P.s.minHp / 100) + 40;
      const m = {type: q.type, x: P.x + Math.cos(a) * 40, y: P.y + Math.sin(a) * 40, r: gol ? 24 : 11, hp, max: hp, coef: q.coef, life: q.dur, acd: 0, spd: gol ? 150 : 190, atk: 0, gol};
      G.minions.push(m); burst(m.x, m.y, '#c58bff', 10, 100, .5, 3);
    }
    sfx('cast');
  },
  blink(q) {
    const t = targetPoint(q.dist);
    const ox = P.x, oy = P.y;
    explode(ox, oy, q.radius, q.coef, q.el); burst(ox, oy, q.col, 18, 180, .5, 3);
    P.x = t.x; P.y = t.y; resolveObs(P, P.r); P.x = clamp(P.x, 20, G.w - 20); P.y = clamp(P.y, 20, G.h - 20);
    explode(P.x, P.y, q.radius * .8, q.coef * .6, q.el); P.invT = Math.max(P.invT, .2); sfx('cast');
  },
  step(q) {
    let best = null, bd = q.range;
    for (const e of G.enemies) if (e.hp > 0) { const dm = dist(mouse.wx, mouse.wy, e.x, e.y); if (dm < bd && dist(P.x, P.y, e.x, e.y) < q.range + 200) { bd = dm; best = e; } }
    if (!best) return false;
    const a = angTo(P.x, P.y, best.x, best.y), gap = best.r + P.r + 6;
    burst(P.x, P.y, q.col, 14, 150, .4, 3);
    P.x = best.x + Math.cos(a) * gap; P.y = best.y + Math.sin(a) * gap; resolveObs(P, P.r);
    P.invT = Math.max(P.invT, .25);
    strike(best, q.coef, q.el, q.st, {crit: q.crit});
    for (const e of enemiesIn(P.x, P.y, q.radius)) if (e !== best) strike(e, q.coef * .5, q.el, q.st, {crit: q.crit});
    vfxRing(P.x, P.y, q.radius, q.col, .3, 5); burst(P.x, P.y, q.col, 14, 150, .4, 3); sfx('swing');
  },
  strikes(q) {
    const list = G.enemies.filter(e => e.hp > 0 && dist(P.x, P.y, e.x, e.y) < q.range).sort((a, b) => dist(P.x, P.y, a.x, a.y) - dist(P.x, P.y, b.x, b.y)).slice(0, q.n);
    if (!list.length) return false;
    list.forEach((e, i) => G.zones.push({x: e.x, y: e.y, r: q.radius * areaMul(), q: {coef: q.coef, el: q.el, delay: .25 + i * .1, dur: 0, tick: 0, col: q.col, beam: true, st: {stun: [.4]}}, t: 0, tt: 0, fired: 0}));
    sfx('cast');
  },
  mark(q) {
    let best = null, bd = q.range;
    for (const e of G.enemies) if (e.hp > 0) { const dm = dist(mouse.wx, mouse.wy, e.x, e.y); if (dm < bd) { bd = dm; best = e; } }
    if (!best) return false;
    best.mark = {coef: q.coef, radius: q.radius, el: q.el}; applyStatus(best, 'vuln', [q.dur, q.vuln], 0);
    vfxRing(best.x, best.y, 50, q.col, .5, 5); sfx('cast');
  },
};
function castSkill(id) {
  const sk = SK[id], r = skillRank(id);
  if (!r || (P.cd[id] || 0) > 0) return false;
  const free = P.s.leg.freeCast && Math.random() < .15;
  const cost = free ? 0 : sk.mana;
  if (P.mana < cost) { if (!P.noMana) { ftext(P.x, P.y - 30, 'มานาไม่พอ', '#6fa8ff', 13); P.noMana = .6; } return false; }
  const q = sk.p(r);
  if (KIND[sk.kind](q, sk, r) === false) return false;
  P.mana -= cost;
  if (!free) { P.cd[id] = P.cdMax[id] = Math.max(.3, sk.cd * (1 - P.s.cdr / 100)); }
  return true;
}
function playerBasic() {
  if (P.bcd > 0) return;
  const b = CLASSES[P.cls].basic;
  KIND[b.kind](b.p(), b, 1, true);
  P.bcd = b.cd / (1 + P.s.aspd / 100);
}
function playerDash() {
  if (P.dashCd > 0 || P.dash) return;
  let dx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), dy = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  const a = dx || dy ? Math.atan2(dy, dx) : aimA();
  P.dash = {a, t: 0, dur: .17, dist: 230, q: {coef: 0, generic: true}, hit: new Set()};
  P.invT = Math.max(P.invT, .24); P.dashCd = P.cdMax.dash = Math.max(.8, 2.6 * (1 - P.s.cdr / 100));
  burst(P.x, P.y, '#fff', 8, 100, .3, 2.5); sfx('swing');
  if (P.s.leg.dashNova) { vfxRing(P.x, P.y, 130, '#ffe66b', .4, 7); for (const e of enemiesIn(P.x, P.y, 130)) strike(e, 1.5, 'lightning', {stun: [.6]}); shake(6); }
}

/* ---------------- telegraphs / enemy projectiles ---------------- */
function teleCirc(x, y, r, dur, fn, col) { G.tele.push({k: 'c', x, y, r, t: 0, dur, fn, col: col || '#ff3030'}); }
function teleLine(x, y, a, len, w, dur, fn) { G.tele.push({k: 'l', x, y, a, len, w, t: 0, dur, fn, col: '#ff3030'}); }
function blastP(x, y, r, dmg, src, col) {
  vfxRing(x, y, r, col || '#ff6040', .35, 6); shake(5);
  if (dist(x, y, P.x, P.y) < r + P.r * .5) hurtPlayer(dmg, src);
  for (const m of G.minions) if (dist(x, y, m.x, m.y) < r + m.r) m.hp -= dmg;
  sfx('boom');
}
function segDist(px, py, x, y, a, len) {
  const dx = Math.cos(a), dy = Math.sin(a);
  const t = clamp((px - x) * dx + (py - y) * dy, 0, len);
  return dist(px, py, x + dx * t, y + dy * t);
}
function eshot(x, y, a, spd, dmg, r, col, o = {}) {
  G.eprojs.push(Object.assign({x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r, dmg, life: 6, col, spd}, o));
}
function hitTarget(e, t, dmg) {
  if (t === P) { hurtPlayer(dmg, e); if (e.aff.includes('vampiric')) e.hp = Math.min(e.max, e.hp + dmg * .5); }
  else t.hp -= dmg;
}

/* ---------------- movement helpers ---------------- */
function resolveObs(o, r) {
  for (const ob of G.obs) {
    const d = dist(o.x, o.y, ob.x, ob.y), m = ob.r + r;
    if (d < m) { const a = d < .01 ? 0 : Math.atan2(o.y - ob.y, o.x - ob.x); o.x = ob.x + Math.cos(a) * (m + .5); o.y = ob.y + Math.sin(a) * (m + .5); }
  }
  o.x = clamp(o.x, r + 8, G.w - r - 8); o.y = clamp(o.y, r + 8, G.h - r - 8);
}
function moveTo(e, tx, ty, sp, dt) {
  const a = angTo(e.x, e.y, tx, ty); e.face = a;
  e.x += Math.cos(a) * sp * dt; e.y += Math.sin(a) * sp * dt;
}

/* ---------------- enemy AI ---------------- */
function findTarget(e) {
  let best = P, bd = dist(e.x, e.y, P.x, P.y) * 1.0;
  for (const m of G.minions) { const d = dist(e.x, e.y, m.x, m.y); if (d < bd * .75 || d < 110) { if (d < bd + 60) { best = m; bd = d; } } }
  return best;
}
function tickStatus(e, dt) {
  for (const k of ['stun', 'chill', 'vuln', 'blind']) if (e.st[k]) { e.st[k].t -= dt; if (e.st[k].t <= 0) delete e.st[k]; }
  for (const k of ['burn', 'poison', 'bleed']) {
    const s = e.st[k]; if (!s) continue;
    s.t -= dt; const dmg = s.dps * dt * (e.st.vuln ? e.st.vuln.m : 1); e.hp -= dmg; e.dotAcc += dmg;
    if (s.t <= 0) delete e.st[k];
  }
  e.dotT -= dt;
  if (e.dotT <= 0) { e.dotT = .5; if (e.dotAcc >= 1) { ftext(e.x, e.y - e.r - 6, fmt(e.dotAcc), e.st.burn ? '#ff9a50' : e.st.poison ? '#9be85a' : '#ff5a7a', 11); e.dotAcc = 0; } }
  if (e.hp <= 0 && !e.dead) killEnemy(e);
}
function updateEnemy(e, dt) {
  e.hitT = Math.max(0, e.hitT - dt);
  tickStatus(e, dt);
  if (e.dead) return;
  if (e.boss) { bossAI(e, dt); return; }
  if (e.st.stun) return;
  const sp = e.spd * (e.st.chill ? .55 : 1) * (e.st.blind ? .75 : 1);
  const dP = dist(e.x, e.y, P.x, P.y);
  if (!e.aggro) { if (dP < e.aggroR && dP < 520) { e.aggro = true; for (const x of G.enemies) if (x.pack === e.pack) x.aggro = true; } else return; }
  const t = findTarget(e), d = dist(e.x, e.y, t.x, t.y);
  const fr = e.aff.includes('frenzied') ? 1.6 : 1;
  const dm = e.dmg * (e.st.blind ? .4 : 1);
  e.acd -= dt;
  if (e.ai === 'melee') {
    const reach = e.r + t.r + (ET[e.type].reach || 12);
    if (e.atk > 0) { e.atk -= dt; e.face = angTo(e.x, e.y, t.x, t.y); if (e.atk <= 0) { if (dist(e.x, e.y, t.x, t.y) < reach + 18) hitTarget(e, t, dm); e.acd = (e.type === 'imp' ? .8 : 1.1) / fr + rnd(0, .3); } return; }
    if (d > reach * .9) moveTo(e, t.x, t.y, sp, dt); else if (e.acd <= 0) e.atk = .38 / fr;
  } else if (e.ai === 'ranged' || e.ai === 'caster') {
    const rng = ET[e.type].range, cast = e.ai === 'caster';
    if (e.atk > 0) { e.atk -= dt; e.face = angTo(e.x, e.y, t.x, t.y); if (e.atk <= 0) {
      const a = angTo(e.x, e.y, t.x, t.y);
      if (cast) { e.shots = (e.shots || 0) + 1; const n = e.shots % 3 === 0 ? 3 : 1; for (let i = 0; i < n; i++) eshot(e.x, e.y, a + (n > 1 ? (i - 1) * .3 : 0), 200, dm * .9, 10, '#b08aff'); }
      else eshot(e.x, e.y, a, 360, dm, 6, '#e8c890');
      e.acd = (cast ? 2.4 : 1.9) / fr + rnd(0, .5); } return; }
    if (d > rng * .85) moveTo(e, t.x, t.y, sp, dt);
    else if (d < rng * .45) { const a = angTo(t.x, t.y, e.x, e.y); e.x += Math.cos(a) * sp * .7 * dt; e.y += Math.sin(a) * sp * .7 * dt; e.face = a + Math.PI; }
    if (d < rng && e.acd <= 0) e.atk = cast ? .7 : .5;
  } else if (e.ai === 'brute') {
    if (e.atk > 0) { e.atk -= dt; return; }
    if (d > e.r + t.r + 70) moveTo(e, t.x, t.y, sp, dt);
    else if (e.acd <= 0) { e.atk = .95; const x = e.x, y = e.y; teleCirc(x, y, 105, .9, () => blastP(x, y, 105, dm * 1.3, e, '#c08040')); e.acd = 2.4 / fr; }
  } else if (e.ai === 'bloat') {
    if (e.fuse > 0) { e.fuse -= dt; if (e.fuse <= 0) { blastP(e.x, e.y, 105, dm * 1.2, e, '#c8e04a'); killEnemy(e); } return; }
    if (d > 70) moveTo(e, t.x, t.y, sp, dt);
    else { e.fuse = .9; const x = e.x, y = e.y; G.tele.push({k: 'c', x, y, r: 105, t: 0, dur: .9, fn: () => {}, col: '#c8e04a', follow: e}); }
  }
}

/* ---------------- bosses ---------------- */
function bossAI(e, dt) {
  const def = G.bossDef;
  e.cdA -= dt; e.busy -= dt;
  const ratio = e.hp / e.max, ph = ratio > .66 ? 1 : ratio > .33 ? 2 : 3;
  if (ph > e.ph) {
    e.ph = ph; banner('ขั้นที่ ' + ph, e.name, true); shake(14); sfx('boom');
    e.busy = 1.2; e.cdA = 1.5; teleCirc(e.x, e.y, 240, 1.0, () => blastP(e.x, e.y, 240, e.dmg * 1.5, e, '#ff6040'));
  }
  if (e.dash) {
    e.dash.t -= dt; e.x += e.dash.vx * dt; e.y += e.dash.vy * dt; pushOut(e);
    if (!e.dash.hit && dist(e.x, e.y, P.x, P.y) < e.r + P.r + 8) { e.dash.hit = true; hurtPlayer(e.dmg * 2, e); }
    if (e.dash.t <= 0) e.dash = null;
  }
  if (e.spiral) {
    const sp = e.spiral; sp.t -= dt; sp.tk -= dt;
    if (sp.tk <= 0) { sp.tk = sp.rate; sp.a += .23; for (let i = 0; i < sp.arms; i++) eshot(e.x, e.y, sp.a + i * TAU / sp.arms, 210, e.dmg * .7, 8, '#ff8a40'); }
    if (sp.t <= 0) e.spiral = null;
  }
  const tp = P;
  const sp = e.spd * (ph === 3 ? 1.3 : 1);
  if (e.busy <= 0 && !e.dash) {
    // movement
    if (e.bid === 'gorrak') { if (dist(e.x, e.y, tp.x, tp.y) > e.r + 40) moveTo(e, tp.x, tp.y, sp, dt); }
    else if (e.bid === 'vessa') {
      const d = dist(e.x, e.y, tp.x, tp.y);
      if (d > 430) moveTo(e, tp.x, tp.y, sp, dt); else if (d < 270) { const a = angTo(tp.x, tp.y, e.x, e.y); e.x += Math.cos(a) * sp * dt; e.y += Math.sin(a) * sp * dt; }
      else { const a = angTo(e.x, e.y, tp.x, tp.y) + Math.PI / 2; e.x += Math.cos(a) * sp * .6 * dt; e.y += Math.sin(a) * sp * .6 * dt; }
      pushOut(e);
    } else { if (dist(e.x, e.y, tp.x, tp.y) > 300) moveTo(e, tp.x, tp.y, sp * .6, dt); }
    e.alpha = Math.min(1, (e.alpha || 0) + dt * 3);
    if (e.cdA <= 0) bossAttack(e, ph);
  }
  e.face = angTo(e.x, e.y, tp.x, tp.y);
  // adds heal/phase minions ignore
}
function bossAttack(e, ph) {
  const enr = ph === 3 ? .7 : 1, id = e.bid, d = e.dmg;
  e.cdA = (1.6 + rnd(0, .8)) * enr;
  const opts = id === 'gorrak' ? (ph === 1 ? ['slam', 'charge'] : ph === 2 ? ['slam', 'charge', 'summon'] : ['slam', 'charge', 'slam2', 'summon'])
    : id === 'vessa' ? (ph === 1 ? ['spiral', 'meteors', 'ring'] : ['spiral', 'meteors', 'ring', 'imps'])
      : (ph === 1 ? ['blink', 'orbs'] : ph === 2 ? ['beams', 'blink', 'orbs'] : ['beams', 'blink', 'orbs', 'hexers']);
  let a = pick(opts); if (a === e.last) a = pick(opts); e.last = a;
  const ex = e.x, ey = e.y;
  switch (a) {
    case 'slam': case 'slam2': {
      e.busy = 1.5; const shards = 8 + 4 * ph;
      teleCirc(ex, ey, 175, 1.0, () => { blastP(e.x, e.y, 175, d * 2.3, e, '#e5dcc0'); for (let i = 0; i < shards; i++) eshot(e.x, e.y, i / shards * TAU, 250, d * .7, 8, '#efe6d0'); });
      if (a === 'slam2') later(.8, () => { if (e.dead) return; const x = P.x, y = P.y; teleCirc(x, y, 120, .8, () => blastP(x, y, 120, d * 2, e, '#e5dcc0')); });
      break; }
    case 'charge': {
      e.busy = 1.6; const ang = angTo(ex, ey, P.x, P.y), len = 560;
      teleLine(ex, ey, ang, len, 80, .85, () => { e.dash = {vx: Math.cos(ang) * len / .32, vy: Math.sin(ang) * len / .32, t: .32, hit: false}; });
      break; }
    case 'summon': case 'hexers': case 'imps': {
      e.busy = 1.2; const type = a === 'summon' ? 'husk' : a === 'imps' ? 'imp' : 'hexer', n = a === 'imps' ? 4 : 3 + (a === 'summon' ? ph : 0);
      for (let i = 0; i < n; i++) { const an = i / n * TAU, m = mkEnemy(type, ex + Math.cos(an) * 90, ey + Math.sin(an) * 90, {add: true, aggro: true}); pushOut(m); G.enemies.push(m); burst(m.x, m.y, e.col, 10, 120, .5, 3); }
      sfx('cast'); break; }
    case 'spiral': e.busy = 4; e.spiral = {t: 3.6, tk: 0, a: rnd(0, TAU), arms: ph === 3 ? 3 : 2, rate: .08}; break;
    case 'meteors': {
      e.busy = 2.4; const n = 5 + ph * 2;
      for (let i = 0; i < n; i++) later(i * .22, () => { if (e.dead) return; const an = rnd(0, TAU), dd = i === 0 ? 0 : rnd(60, 320), x = clamp(P.x + Math.cos(an) * dd, 60, G.w - 60), y = clamp(P.y + Math.sin(an) * dd, 60, G.h - 60); teleCirc(x, y, 92, 1.1, () => blastP(x, y, 92, d * 2.1, e, '#ff7a3d'), '#ff6a20'); });
      break; }
    case 'ring': {
      e.busy = 2.2;
      for (let w = 0; w < 2; w++) later(w * .9, () => { if (e.dead) return; const n = 28, gap = angTo(e.x, e.y, P.x, P.y) + (w ? rnd(-1, 1) : 0); for (let i = 0; i < n; i++) { const an = i / n * TAU; if (Math.abs(angDiff(an, gap)) < .3) continue; eshot(e.x, e.y, an, 190, d * .75, 8, '#ff8a40'); } });
      break; }
    case 'blink': {
      e.busy = 1.9; e.alpha = 0; burst(ex, ey, e.col, 20, 160, .5, 3);
      later(.55, () => { if (e.dead) return; const an = rnd(0, TAU); e.x = clamp(P.x + Math.cos(an) * 240, 80, G.w - 80); e.y = clamp(P.y + Math.sin(an) * 240, 80, G.h - 80); e.alpha = 1; burst(e.x, e.y, e.col, 20, 160, .5, 3); });
      later(.75, () => { if (e.dead) return; const n = ph === 1 ? 14 : 20; for (let i = 0; i < n; i++) eshot(e.x, e.y, i / n * TAU, 220, d * .75, 8, '#b070ff'); const a0 = angTo(e.x, e.y, P.x, P.y); for (let i = -1; i <= 1; i++) eshot(e.x, e.y, a0 + i * .12, 300, d * .8, 9, '#e0b0ff'); });
      break; }
    case 'orbs': {
      e.busy = 1.4; const n = 3 + ph;
      for (let i = 0; i < n; i++) eshot(e.x, e.y, i / n * TAU, 130, d * .9, 13, '#d090ff', {hom: 1.5, life: 7});
      break; }
    case 'beams': {
      e.busy = 5.6; const n = ph === 1 ? 2 : ph === 2 ? 3 : 4, a0 = angTo(e.x, e.y, P.x, P.y), dir = Math.random() < .5 ? 1 : -1;
      for (let i = 0; i < n; i++) G.beams.push({x: e.x, y: e.y, a: a0 + i * TAU / n, w: 46, len: 1100, t: 0, warm: 1.2, dur: 4.6, om: dir * (.5 + .08 * ph), dmg: d * 1.0, tk: 0, src: e});
      break; }
  }
}

/* ---------------- minions ---------------- */
function updateMinion(m, dt) {
  m.life -= dt;
  if (m.life <= 0 || m.hp <= 0) { m.dead = true; burst(m.x, m.y, '#c58bff', 8, 100, .4, 3); return; }
  let best = null, bd = 420;
  for (const e of G.enemies) if (e.hp > 0) { const d = dist(m.x, m.y, e.x, e.y); if (d < bd) { bd = d; best = e; } }
  m.acd -= dt;
  if (best) {
    const reach = m.r + best.r + 10;
    if (bd > reach * .9) moveTo(m, best.x, best.y, m.spd, dt);
    else if (m.acd <= 0) {
      m.acd = m.gol ? 1.0 : .8;
      const s = P.s, d = s.wdmg * m.coef * (1 + (s.minDmg + s.dmgPct * .5) / 100) * (1 + (s.elem.shadow || 0) / 100);
      hurtEnemy(best, d, false, 'shadow', {}); if (m.gol) explode(best.x, best.y, 60, 0, 'shadow');
      for (const e of enemiesIn(best.x, best.y, m.gol ? 70 : 0)) if (e !== best) hurtEnemy(e, d * .5, false, 'shadow', {});
    }
  } else {
    const d = dist(m.x, m.y, P.x, P.y);
    if (d > 90) moveTo(m, P.x, P.y, m.spd * (d > 300 ? 1.6 : 1), dt);
    if (d > 700) { m.x = P.x; m.y = P.y; }
  }
  resolveObs(m, m.r);
}

/* ---------------- main update ---------------- */
function update(dt) {
  G.t += dt; G.fade = Math.max(0, G.fade - dt * 2);
  mouse.wx = mouse.x + cam.x - W / 2; mouse.wy = mouse.y + cam.y - H / 2;
  // timers
  for (let i = G.timers.length - 1; i >= 0; i--) { const t = G.timers[i]; t.t -= dt; if (t.t <= 0) { G.timers.splice(i, 1); t.fn(); } }
  // player
  const s = P.s;
  P.bcd -= dt; P.dashCd -= dt; P.pcd -= dt; P.invT -= dt; P.divine -= dt; P.hitT -= dt; P.castT -= dt; if (P.noMana) P.noMana -= dt;
  for (const k in P.cd) if (P.cd[k] > 0) P.cd[k] -= dt;
  let rec = false;
  for (const b of P.buffs) { b.t -= dt; if (b.t <= 0) rec = true; }
  if (rec) { P.buffs = P.buffs.filter(b => b.t > 0); recalc(); }
  P.mana = Math.min(P.maxMana, P.mana + s.manaRegenT * dt);
  P.hp = Math.min(P.maxHp, P.hp + (s.regen + P.maxHp * .004) * dt);
  let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), iy = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  if (ix || iy) { const l = Math.hypot(ix, iy); ix /= l; iy /= l; }
  if (P.dash) {
    const d = P.dash; d.t += dt; const step = d.dist / d.dur * dt;
    P.x += Math.cos(d.a) * step; P.y += Math.sin(d.a) * step; resolveObs(P, P.r);
    if (!d.q.generic) for (const e of G.enemies) if (e.hp > 0 && !d.hit.has(e) && dist(P.x, P.y, e.x, e.y) < d.q.radius + e.r) { d.hit.add(e); strike(e, d.q.coef, d.q.el, d.q.st, {knock: 60}); }
    if (G.parts.length < 600) burst(P.x, P.y, '#fff', 1, 40, .25, 3);
    if (d.t >= d.dur) P.dash = null;
  } else {
    const sp = s.speed * (P.spin ? .8 : 1);
    P.vx += (ix * sp - P.vx) * Math.min(1, dt * 14); P.vy += (iy * sp - P.vy) * Math.min(1, dt * 14);
    P.x += P.vx * dt; P.y += P.vy * dt; resolveObs(P, P.r);
  }
  P.face = aimA();
  if (P.spin) {
    const sp = P.spin; sp.t -= dt; sp.tk -= dt; sp.ang += dt * 16;
    if (sp.tk <= 0) { sp.tk = sp.q.tick; const rad = sp.q.radius * areaMul(); for (const e of enemiesIn(P.x, P.y, rad)) strike(e, sp.q.coef, sp.q.el, sp.q.st, {crit: sp.q.crit}); sfx('swing'); }
    if (sp.t <= 0) P.spin = null;
  }
  if (mode === 'play' && !panel) {
    if (mouse.l) playerBasic();
    if (mouse.r) castSlot(0);
    if (keys.KeyQ) castSlot(1); if (keys.KeyE) castSlot(2); if (keys.KeyR) castSlot(3);
    if (keys.Digit1) castSlot(0); if (keys.Digit2) castSlot(1); if (keys.Digit3) castSlot(2); if (keys.Digit4) castSlot(3);
  }
  // zones
  for (let i = G.zones.length - 1; i >= 0; i--) {
    const z = G.zones[i], q = z.q;
    if (z.follow) { z.x = P.x; z.y = P.y; }
    z.t += dt;
    if (z.t < q.delay) continue;
    const fire = () => {
      for (const e of enemiesIn(z.x, z.y, z.r)) {
        if (q.coef > 0) strike(e, q.coef, q.el, q.st); else if (q.st) for (const k in q.st) applyStatus(e, k, q.st[k], 0);
      }
      if (q.heal && dist(P.x, P.y, z.x, z.y) < z.r) healP(P.maxHp * q.heal);
      if (q.corpse) {
        const used = G.corpses.filter(c => dist(c.x, c.y, z.x, z.y) < z.r).slice(0, 12);
        for (const c of used) { explode(c.x, c.y, 85, q.corpse, q.el, {noProc: true}); G.corpses.splice(G.corpses.indexOf(c), 1); }
      }
      if (q.meteor || q.beam) { vfxRing(z.x, z.y, z.r, q.col, .4, 8); burst(z.x, z.y, q.col, 22, 220, .5, 4); shake(q.meteor ? 10 : 4); sfx('boom'); }
      else if (!q.dur) { vfxRing(z.x, z.y, z.r, q.col, .4, 6); }
    };
    if (!z.fired) { z.fired = 1; z.tt = 0; fire(); if (!q.dur) { G.zones.splice(i, 1); continue; } }
    else { z.tt += dt; if (q.tick && z.tt >= q.tick) { z.tt -= q.tick; fire(); } if (z.t - q.delay >= q.dur) G.zones.splice(i, 1); }
  }
  // projectiles
  for (let i = G.projs.length - 1; i >= 0; i--) {
    const p = G.projs[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.pulse) { p.pt += dt; if (p.pt >= p.pulse.every) { p.pt = 0; const rad = p.pulse.radius * areaMul(); vfxRing(p.x, p.y, rad, p.col, .25, 3); for (const e of enemiesIn(p.x, p.y, rad)) strike(e, p.pulse.coef, p.el, p.st, {noProc: true}); } }
    let dead = p.life <= 0 || p.x < 0 || p.y < 0 || p.x > G.w || p.y > G.h;
    if (!dead && p.coef > 0) for (const e of G.enemies) {
      if (e.hp <= 0 || p.hit.has(e)) continue;
      if (dist(p.x, p.y, e.x, e.y) < p.r + e.r) {
        p.hit.add(e); strike(e, p.coef, p.el, p.st, {crit: p.crit});
        if (p.aoe) { explode(p.x, p.y, p.aoe, p.aoeCoef, p.el, {st: p.st, noProc: true}); burst(p.x, p.y, p.col, 10, 150, .4, 3); }
        if (p.pierce-- <= 0) { dead = true; break; }
      }
    }
    if (dead && p.aoe && !p.hit.size && p.life <= 0) explode(p.x, p.y, p.aoe, p.aoeCoef, p.el, {st: p.st, noProc: true});
    if (G.parts.length < 500 && Math.random() < .5) G.parts.push({x: p.x, y: p.y, vx: 0, vy: 0, life: .22, max: .22, col: p.col, size: 2.5});
    if (dead) G.projs.splice(i, 1);
  }
  // enemy projectiles
  for (let i = G.eprojs.length - 1; i >= 0; i--) {
    const p = G.eprojs[i];
    if (p.hom) { const cur = Math.atan2(p.vy, p.vx), want = angTo(p.x, p.y, P.x, P.y), df = clamp(angDiff(want, cur), -p.hom * dt, p.hom * dt); p.vx = Math.cos(cur + df) * p.spd; p.vy = Math.sin(cur + df) * p.spd; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.life <= 0 || p.x < -20 || p.y < -20 || p.x > G.w + 20 || p.y > G.h + 20) { G.eprojs.splice(i, 1); continue; }
    if (dist(p.x, p.y, P.x, P.y) < p.r + P.r * .7) { hurtPlayer(p.dmg, null); G.eprojs.splice(i, 1); }
  }
  // telegraphs
  for (let i = G.tele.length - 1; i >= 0; i--) {
    const t = G.tele[i]; t.t += dt; if (t.follow) { t.x = t.follow.x; t.y = t.follow.y; if (t.follow.dead) { G.tele.splice(i, 1); continue; } }
    if (t.t >= t.dur) { G.tele.splice(i, 1); t.fn(); }
  }
  // beams
  for (let i = G.beams.length - 1; i >= 0; i--) {
    const b = G.beams[i]; b.t += dt;
    if (b.src.dead) { G.beams.splice(i, 1); continue; }
    b.x = b.src.x; b.y = b.src.y;
    if (b.t > b.warm) {
      b.a += b.om * dt; b.tk -= dt;
      if (b.tk <= 0) { b.tk = .2; if (segDist(P.x, P.y, b.x, b.y, b.a, b.len) < b.w / 2 + P.r * .6) hurtPlayer(b.dmg * .5, null); }
    } else b.a += 0;
    if (b.t >= b.dur) G.beams.splice(i, 1);
  }
  // enemies / minions
  for (const e of G.enemies) updateEnemy(e, dt);
  for (const m of G.minions) updateMinion(m, dt);
  G.minions = G.minions.filter(m => !m.dead);
  // separation
  const en = G.enemies;
  for (let i = 0; i < en.length; i++) {
    const a = en[i]; if (a.dead || a.boss) continue;
    for (let j = i + 1; j < en.length; j++) {
      const b = en[j]; if (b.dead || b.boss) continue;
      const dx = b.x - a.x, dy = b.y - a.y, m = a.r + b.r;
      if (Math.abs(dx) < m && Math.abs(dy) < m) { const d = Math.hypot(dx, dy) || .01; if (d < m) { const pu = (m - d) * .5 / d; a.x -= dx * pu; a.y -= dy * pu; b.x += dx * pu; b.y += dy * pu; } }
    }
    resolveObs(a, a.r);
  }
  for (const e of en) if (e.boss) resolveObs(e, e.r * .6);
  G.enemies = en.filter(e => !e.dead);
  // drops
  for (let i = G.drops.length - 1; i >= 0; i--) {
    const d = G.drops[i]; d.t += dt;
    const dd = dist(d.x, d.y, P.x, P.y);
    if (d.gold || d.globe) {
      if (dd < 150 && d.t > .35) { const a = angTo(d.x, d.y, P.x, P.y); d.x += Math.cos(a) * 420 * dt; d.y += Math.sin(a) * 420 * dt; }
      if (dd < 24) {
        if (d.gold) { P.gold += d.gold; sfx('gold'); ftext(P.x, P.y - 30, '+' + d.gold + 'g', '#ffd34d', 12); } else { healP(P.maxHp * .15); sfx('pick'); ftext(P.x, P.y - 30, '+HP', '#ff6a7a', 14); }
        G.drops.splice(i, 1);
      }
    } else if (d.item && dd < 36 && d.t > .5) {
      if (SETTINGS.autoSalvage && d.item.rar === 0) { P.gold += itemValue(d.item); G.drops.splice(i, 1); continue; }
      if (P.inv.length >= 48) { if (!G.fullT || G.t - G.fullT > 2) { G.fullT = G.t; toast('🎒 กระเป๋าเต็ม! (กด I เพื่อจัดการ)', '#ff7a7a'); } continue; }
      P.inv.push(d.item); G.drops.splice(i, 1); sfx(d.item.rar === 3 ? 'leg' : 'pick');
      if (d.item.rar >= 2) toast(`${d.item.icon} ${d.item.name}`, RCOL[RAR[d.item.rar]]);
      if (d.item.rar === 3) { banner('✨ ' + d.item.name, 'ไอเทมระดับตำนาน!', true); shake(8); }
      refreshPanel();
    }
  }
  // portal
  if (G.portal && dist(P.x, P.y, G.portal.x, G.portal.y) < 50 && mode === 'play') { sfx('portal'); nextFloor(); return; }
  // corpses decay
  for (let i = G.corpses.length - 1; i >= 0; i--) { G.corpses[i].t += dt; if (G.corpses[i].t > 12) G.corpses.splice(i, 1); }
  // particles
  for (let i = G.parts.length - 1; i >= 0; i--) { const p = G.parts[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .93; p.vy *= .93; if (p.life <= 0) G.parts.splice(i, 1); }
  for (let i = G.texts.length - 1; i >= 0; i--) { const t = G.texts[i]; t.t += dt; t.y -= 34 * dt; t.x += t.vx * dt; if (t.t > .9) G.texts.splice(i, 1); }
  for (let i = G.vfx.length - 1; i >= 0; i--) { G.vfx[i].t += dt; if (G.vfx[i].t >= G.vfx[i].dur) G.vfx.splice(i, 1); }
  // camera
  const tx = G.w > W ? clamp(P.x, W / 2, G.w - W / 2) : G.w / 2, ty = G.h > H ? clamp(P.y, H / 2, G.h - H / 2) : G.h / 2;
  cam.x += (tx - cam.x) * Math.min(1, dt * 9); cam.y += (ty - cam.y) * Math.min(1, dt * 9);
  cam.shake = Math.max(0, cam.shake - dt * 30);
}
function castSlot(i) { const id = P.slots[i]; if (id) castSkill(id); }

/* ---------------- render ---------------- */
function drawEnemy(e) {
  const c = ctx, {x, y, r} = e;
  c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x, y + r * .7, r * .9, r * .4, 0, 0, TAU); c.fill();
  c.globalAlpha = e.alpha != null ? e.alpha : 1;
  const col = e.hitT > 0 ? '#fff' : e.st.chill ? mixCol(e.col, '#9fe4ff', .6) : e.st.poison ? mixCol(e.col, '#8be04a', .4) : e.col;
  if (e.champ) { c.strokeStyle = EAFFIX[e.aff[0]].c; c.lineWidth = 3; c.globalAlpha *= .8; c.beginPath(); c.arc(x, y, r + 5 + Math.sin(G.t * 5) * 2, 0, TAU); c.stroke(); c.globalAlpha = e.alpha != null ? e.alpha : 1; }
  if (e.boss) { c.shadowColor = e.col; c.shadowBlur = 25; }
  c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 2;
  const ty = e.type;
  if (e.boss) {
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(x, y, r * .65, 0, TAU); c.fill();
    c.fillStyle = e.bid === 'gorrak' ? '#fff' : e.bid === 'vessa' ? '#ffd24a' : '#e0b0ff';
    for (const s of [-1, 1]) { c.beginPath(); c.arc(x + Math.cos(e.face + s * .6) * r * .5, y + Math.sin(e.face + s * .6) * r * .5, r * .13, 0, TAU); c.fill(); }
    c.strokeStyle = e.col; c.lineWidth = 4;
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + G.t * .6; c.beginPath(); c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.lineTo(x + Math.cos(a) * (r + 12), y + Math.sin(a) * (r + 12)); c.stroke(); }
  } else if (ty === 'brute') {
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.arc(x, y, r * .6, 0, TAU); c.fill();
    c.fillStyle = '#ff5030'; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + Math.cos(e.face + s * .5) * r * .55, y + Math.sin(e.face + s * .5) * r * .55, 3, 0, TAU); c.fill(); }
    if (e.atk > 0) { c.strokeStyle = '#ffa060'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r + 4, 0, TAU); c.stroke(); }
  } else if (ty === 'imp') {
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x - r * .6, y - r * .6); c.lineTo(x - r * .9, y - r * 1.5); c.lineTo(x - r * .1, y - r * .9); c.moveTo(x + r * .6, y - r * .6); c.lineTo(x + r * .9, y - r * 1.5); c.lineTo(x + r * .1, y - r * .9); c.fill();
    c.fillStyle = '#ffe14d'; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + Math.cos(e.face + s * .6) * r * .5, y + Math.sin(e.face + s * .6) * r * .5, 1.8, 0, TAU); c.fill(); }
  } else if (ty === 'archer') {
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.arc(x, y, r * .6, Math.PI, 0); c.fill();
    c.strokeStyle = '#ddc'; c.lineWidth = 2; c.beginPath(); c.arc(x + Math.cos(e.face) * r, y + Math.sin(e.face) * r, 8, e.face - 1.2, e.face + 1.2); c.stroke();
  } else if (ty === 'hexer') {
    c.beginPath(); c.moveTo(x, y - r * 1.4); c.lineTo(x + r, y + r); c.lineTo(x - r, y + r); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = e.atk > 0 ? '#fff' : '#b08aff'; c.shadowColor = '#b08aff'; c.shadowBlur = 10; c.beginPath(); c.arc(x, y - r * 1.7 + Math.sin(G.t * 4) * 2, 4, 0, TAU); c.fill(); c.shadowBlur = 0;
  } else if (ty === 'bloat') {
    const pul = 1 + Math.sin(G.t * (e.fuse > 0 ? 24 : 5)) * .08;
    c.beginPath(); c.arc(x, y, r * pul, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = 'rgba(40,60,0,.5)'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(x + Math.cos(i * 2.1) * r * .4, y + Math.sin(i * 2.1) * r * .4, r * .2, 0, TAU); c.fill(); }
  } else {
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#1a1a1a'; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + Math.cos(e.face + s * .55) * r * .5, y + Math.sin(e.face + s * .55) * r * .5, 2.4, 0, TAU); c.fill(); }
    if (e.atk > 0) { c.strokeStyle = '#ff6a50'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r + 3, 0, TAU); c.stroke(); }
  }
  c.shadowBlur = 0; c.globalAlpha = 1;
  if (e.st.stun) { c.fillStyle = '#ffe14d'; c.font = '12px sans-serif'; c.textAlign = 'center'; c.fillText('✦✦', x, y - r - 12); }
  if (e.st.burn) { c.fillStyle = '#ff7a3d'; c.beginPath(); c.arc(x + 4, y - r, 3, 0, TAU); c.fill(); }
  if (e.mark) { c.strokeStyle = '#ff5a8a'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r + 8, 0, TAU); c.moveTo(x - r - 12, y); c.lineTo(x + r + 12, y); c.moveTo(x, y - r - 12); c.lineTo(x, y + r + 12); c.stroke(); }
  if (!e.boss && (e.hp < e.max || e.champ)) {
    const w = Math.max(24, r * 2.2);
    c.fillStyle = 'rgba(0,0,0,.7)'; c.fillRect(x - w / 2, y - r - 10, w, 5);
    c.fillStyle = e.champ ? EAFFIX[e.aff[0]].c : '#d33'; c.fillRect(x - w / 2, y - r - 10, w * Math.max(0, e.hp / e.max), 5);
    if (e.shield > 0) { c.fillStyle = '#b0b8ff'; c.fillRect(x - w / 2, y - r - 12, w * Math.min(1, e.shield / e.max), 2); }
  }
  if (e.champ) { c.font = 'bold 11px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 3; const tx = e.aff.map(a => EAFFIX[a].n).join(' ') + ' ' + e.name; c.strokeText(tx, x, y - r - 16); c.fillText(tx, x, y - r - 16); }
}
function drawPlayer() {
  const c = ctx, cl = CLASSES[P.cls], {x, y, r} = P;
  c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(x, y + r * .8, r, r * .45, 0, 0, TAU); c.fill();
  if (P.divine > 0) { c.strokeStyle = '#fff7c0'; c.lineWidth = 4; c.globalAlpha = .8; c.beginPath(); c.arc(x, y, r + 10, 0, TAU); c.stroke(); c.globalAlpha = 1; }
  if (P.shield > 0) { c.strokeStyle = '#e9e0f7'; c.lineWidth = 3; c.globalAlpha = .7; c.beginPath(); c.arc(x, y, r + 7, 0, TAU); c.stroke(); c.globalAlpha = 1; }
  for (const b of P.buffs) { c.strokeStyle = b.col || '#fff'; c.globalAlpha = .25; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r + 14 + Math.sin(G.t * 4) * 2, 0, TAU); c.stroke(); c.globalAlpha = 1; }
  if (P.spin) { c.strokeStyle = P.spin.q.col || '#fff'; c.lineWidth = 5; c.globalAlpha = .8; const rad = P.spin.q.radius * areaMul(); for (let i = 0; i < 3; i++) { const a = P.spin.ang + i * TAU / 3; c.beginPath(); c.arc(x, y, rad * .8, a, a + 1); c.stroke(); } c.globalAlpha = 1; }
  const inv = P.invT > 0 && !P.dash;
  c.globalAlpha = inv ? .55 : 1;
  c.fillStyle = P.hitT > 0 ? '#fff' : cl.col; c.strokeStyle = '#111'; c.lineWidth = 2.5;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(x - 3, y - 4, r * .55, 0, TAU); c.fill();
  c.fillStyle = '#111'; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + Math.cos(P.face + s * .5) * r * .55, y + Math.sin(P.face + s * .5) * r * .55, 2.4, 0, TAU); c.fill(); }
  const wx = x + Math.cos(P.face) * (r + 9), wy = y + Math.sin(P.face) * (r + 9);
  c.font = '18px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(cl.wicon, wx, wy); c.textBaseline = 'alphabetic';
  c.globalAlpha = 1;
}
function render() {
  const c = ctx; c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  if (!G) return;
  const sx = cam.shake ? rnd(-cam.shake, cam.shake) * .5 : 0, sy = cam.shake ? rnd(-cam.shake, cam.shake) * .5 : 0;
  const ox = W / 2 - cam.x + sx, oy = H / 2 - cam.y + sy;
  c.save(); c.translate(ox, oy);
  c.drawImage(G.bg, 0, 0);
  const vx0 = cam.x - W / 2 - 80, vx1 = cam.x + W / 2 + 80, vy0 = cam.y - H / 2 - 80, vy1 = cam.y + H / 2 + 80;
  const vis = o => o.x > vx0 && o.x < vx1 && o.y > vy0 && o.y < vy1;
  // obstacles
  for (const o of G.obs) { if (!vis(o)) continue; c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(o.x + 6, o.y + 10, o.r, o.r * .8, 0, 0, TAU); c.fill();
    c.fillStyle = mixCol(G.zone.tile, '#000000', .35); c.strokeStyle = G.zone.acc; c.globalAlpha = 1; c.lineWidth = 2; c.beginPath(); c.arc(o.x, o.y, o.r, 0, TAU); c.fill(); c.globalAlpha = .35; c.stroke(); c.globalAlpha = 1;
    c.fillStyle = 'rgba(255,255,255,.07)'; c.beginPath(); c.arc(o.x - o.r * .25, o.y - o.r * .25, o.r * .6, 0, TAU); c.fill(); }
  // corpses
  c.fillStyle = 'rgba(0,0,0,.35)'; for (const k of G.corpses) if (vis(k)) { c.beginPath(); c.ellipse(k.x, k.y, 9, 5, 0, 0, TAU); c.fill(); }
  // portal
  if (G.portal) { const p = G.portal; c.save(); c.translate(p.x, p.y); for (let i = 0; i < 4; i++) { c.strokeStyle = `rgba(120,230,255,${.8 - i * .15})`; c.lineWidth = 4; c.beginPath(); c.ellipse(0, 0, 38 - i * 7 + Math.sin(G.t * 3 + i) * 3, 52 - i * 9, G.t * (i % 2 ? 1 : -1) * .6, 0, TAU); c.stroke(); } c.fillStyle = 'rgba(160,240,255,.25)'; c.beginPath(); c.arc(0, 0, 40, 0, TAU); c.fill(); c.restore(); }
  // zones
  for (const z of G.zones) {
    const q = z.q, act = z.t >= q.delay, col = q.col || '#fff';
    c.globalAlpha = act ? .22 + Math.sin(G.t * 8) * .04 : .35; c.fillStyle = col; c.beginPath(); c.arc(z.x, z.y, z.r, 0, TAU); c.fill();
    c.globalAlpha = .8; c.strokeStyle = col; c.lineWidth = 2; c.setLineDash(act ? [] : [8, 6]); c.beginPath(); c.arc(z.x, z.y, z.r, 0, TAU); c.stroke(); c.setLineDash([]);
    if (!act && (q.meteor)) { const k = z.t / q.delay; c.globalAlpha = .9; c.fillStyle = '#ff7a3d'; c.beginPath(); c.arc(z.x - (1 - k) * 160, z.y - (1 - k) * 600, 26, 0, TAU); c.fill(); }
    if (!act && q.beam) { c.globalAlpha = .5; c.fillStyle = '#fff'; c.fillRect(z.x - 6, z.y - 700 * (1 - z.t / q.delay), 12, 700); }
    c.globalAlpha = 1;
  }
  // telegraphs
  for (const t of G.tele) {
    const k = t.t / t.dur;
    if (t.k === 'c') { c.fillStyle = t.col; c.globalAlpha = .12 + .3 * k; c.beginPath(); c.arc(t.x, t.y, t.r * k, 0, TAU); c.fill(); c.globalAlpha = .75; c.strokeStyle = t.col; c.lineWidth = 3; c.beginPath(); c.arc(t.x, t.y, t.r, 0, TAU); c.stroke(); }
    else { c.save(); c.translate(t.x, t.y); c.rotate(t.a); c.globalAlpha = .15 + .35 * k; c.fillStyle = t.col; c.fillRect(0, -t.w / 2, t.len * Math.min(1, k * 3), t.w); c.globalAlpha = .7; c.strokeStyle = t.col; c.lineWidth = 2; c.strokeRect(0, -t.w / 2, t.len, t.w); c.restore(); }
    c.globalAlpha = 1;
  }
  // drops
  for (const d of G.drops) {
    if (!vis(d)) continue;
    const bounce = Math.max(0, Math.sin(Math.min(d.t, 1) * Math.PI) * d.vz * (1 - Math.min(d.t, 1)) * .5);
    if (d.gold) { c.fillStyle = '#ffd34d'; c.strokeStyle = '#7a5a00'; c.lineWidth = 1.5; c.beginPath(); c.arc(d.x, d.y - bounce, 5, 0, TAU); c.fill(); c.stroke(); }
    else if (d.globe) { c.fillStyle = '#ff3a50'; c.shadowColor = '#ff3a50'; c.shadowBlur = 12; c.beginPath(); c.arc(d.x, d.y - bounce, 7, 0, TAU); c.fill(); c.shadowBlur = 0; }
    else {
      const it = d.item, col = RCOL[RAR[it.rar]];
      if (it.rar >= 2) { const g = c.createLinearGradient(0, d.y - 120, 0, d.y); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, col); c.globalAlpha = it.rar === 3 ? .55 : .35; c.fillStyle = g; c.fillRect(d.x - 6, d.y - 120, 12, 120); c.globalAlpha = 1; }
      c.fillStyle = 'rgba(0,0,0,.6)'; c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(d.x, d.y - bounce, 12, 0, TAU); c.fill(); c.stroke();
      c.font = '14px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(it.icon, d.x, d.y - bounce + 1); c.textBaseline = 'alphabetic';
      if (it.rar >= 1) { c.font = 'bold 11px sans-serif'; c.lineWidth = 3; c.strokeStyle = '#000'; c.fillStyle = col; c.strokeText(it.name, d.x, d.y - 20 - bounce); c.fillText(it.name, d.x, d.y - 20 - bounce); }
    }
  }
  // entities (y-sorted)
  const ents = [];
  for (const e of G.enemies) if (vis(e)) ents.push(e);
  for (const m of G.minions) ents.push(m);
  ents.sort((a, b) => a.y - b.y);
  let pDone = false;
  for (const e of ents) {
    if (!pDone && e.y > P.y) { drawPlayer(); pDone = true; }
    if (e.gol !== undefined) drawMinion(e); else drawEnemy(e);
  }
  if (!pDone) drawPlayer();
  // beams
  for (const b of G.beams) {
    const k = b.t > b.warm; c.save(); c.translate(b.x, b.y); c.rotate(b.a);
    if (!k) { c.globalAlpha = .25 + .3 * (b.t / b.warm); c.fillStyle = '#ff3060'; c.fillRect(0, -3, b.len, 6); }
    else { c.globalAlpha = .9; c.shadowColor = '#d060ff'; c.shadowBlur = 20; c.fillStyle = '#e0b0ff'; c.fillRect(0, -b.w / 2, b.len, b.w); c.fillStyle = '#fff'; c.fillRect(0, -b.w / 5, b.len, b.w / 2.5); }
    c.restore(); c.globalAlpha = 1; c.shadowBlur = 0;
  }
  // player projectiles
  for (const p of G.projs) {
    c.fillStyle = p.col; c.shadowColor = p.col; c.shadowBlur = 10;
    if (p.shape === 'spear') { c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.fillRect(-14, -2.5, 28, 5); c.beginPath(); c.moveTo(14, -6); c.lineTo(24, 0); c.lineTo(14, 6); c.fill(); c.restore(); }
    else if (p.shape === 'hammer') { c.save(); c.translate(p.x, p.y); c.rotate(G.t * 14); c.fillRect(-14, -8, 28, 16); c.restore(); }
    else if (p.shape === 'orb') { c.globalAlpha = .6; c.beginPath(); c.arc(p.x, p.y, p.r + Math.sin(G.t * 10) * 3, 0, TAU); c.fill(); c.globalAlpha = 1; c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x, p.y, p.r * .5, 0, TAU); c.fill(); }
    else { c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill(); }
    c.shadowBlur = 0;
  }
  for (const p of G.eprojs) { c.fillStyle = p.col; c.shadowColor = p.col; c.shadowBlur = 8; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x, p.y, p.r * .4, 0, TAU); c.fill(); c.shadowBlur = 0; }
  for (const v of G.vfx) { c.save(); v.draw(c, v.t / v.dur); c.restore(); }
  for (const p of G.parts) { c.globalAlpha = Math.max(0, p.life / p.max); c.fillStyle = p.col; c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
  c.globalAlpha = 1;
  c.textAlign = 'center';
  for (const t of G.texts) { c.globalAlpha = Math.min(1, (.9 - t.t) * 2); c.font = `bold ${t.size}px sans-serif`; c.lineWidth = 3; c.strokeStyle = '#000'; c.strokeText(t.s, t.x, t.y); c.fillStyle = t.col; c.fillText(t.s, t.x, t.y); }
  c.globalAlpha = 1;
  c.restore();
  // portal arrow
  if (G.portal && mode === 'play') {
    const p = G.portal, sx2 = p.x - cam.x + W / 2, sy2 = p.y - cam.y + H / 2;
    if (sx2 < 0 || sx2 > W || sy2 < 0 || sy2 > H) {
      const a = Math.atan2(sy2 - H / 2, sx2 - W / 2), ex = clamp(W / 2 + Math.cos(a) * W, 40, W - 40), ey = clamp(H / 2 + Math.sin(a) * H, 40, H - 40);
      c.save(); c.translate(ex, ey); c.rotate(a); c.fillStyle = '#7ae6ff'; c.shadowColor = '#7ae6ff'; c.shadowBlur = 12; c.beginPath(); c.moveTo(16, 0); c.lineTo(-10, -11); c.lineTo(-10, 11); c.fill(); c.restore();
    }
  }
  // low hp vignette & hit flash
  if (P.hp < P.maxHp * .3 || P.hitT > 0) { const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .7); g.addColorStop(0, 'rgba(180,0,0,0)'); g.addColorStop(1, `rgba(180,0,0,${P.hitT > 0 ? .45 : .3 + Math.sin(G.t * 6) * .1})`); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  if (G.fade > 0) { c.fillStyle = `rgba(0,0,0,${G.fade})`; c.fillRect(0, 0, W, H); }
  drawMinimap();
}
function drawMinion(m) {
  const c = ctx, {x, y, r} = m;
  c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x, y + r * .7, r * .9, r * .4, 0, 0, TAU); c.fill();
  c.fillStyle = m.gol ? '#cfc6e0' : '#e9e0f7'; c.strokeStyle = '#4a3a66'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = '#7a3aaa'; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * r * .35, y - r * .1, r * .16, 0, TAU); c.fill(); }
  c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(x - r, y - r - 8, r * 2, 3); c.fillStyle = '#a56bd9'; c.fillRect(x - r, y - r - 8, r * 2 * Math.max(0, m.hp / m.max), 3);
}
const mmc = document.getElementById('mm'), mmx = mmc.getContext('2d');
function drawMinimap() {
  const w = mmc.width, h = mmc.height, sx = w / G.w, sy = h / G.h;
  mmx.clearRect(0, 0, w, h); mmx.fillStyle = 'rgba(8,8,14,.8)'; mmx.fillRect(0, 0, w, h);
  mmx.fillStyle = 'rgba(255,255,255,.12)'; for (const o of G.obs) { mmx.beginPath(); mmx.arc(o.x * sx, o.y * sy, Math.max(1.5, o.r * sx), 0, TAU); mmx.fill(); }
  for (const e of G.enemies) { mmx.fillStyle = e.boss ? '#ff40ff' : e.champ ? '#ffb030' : '#e04040'; const s = e.boss ? 5 : e.champ ? 3 : 2; mmx.fillRect(e.x * sx - s / 2, e.y * sy - s / 2, s, s); }
  if (G.portal) { mmx.fillStyle = '#7ae6ff'; mmx.beginPath(); mmx.arc(G.portal.x * sx, G.portal.y * sy, 4, 0, TAU); mmx.fill(); }
  mmx.fillStyle = '#5aff8a'; mmx.fillRect(P.x * sx - 2, P.y * sy - 2, 4, 4);
  mmx.strokeStyle = 'rgba(255,255,255,.25)'; mmx.strokeRect(.5, .5, w - 1, h - 1);
}

/* ---------------- loop ---------------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (G && P) {
    if (mode === 'play' && !panel) update(dt);
    else if (mode === 'dead') { G.t += dt; for (let i = G.parts.length - 1; i >= 0; i--) { const p = G.parts[i]; p.life -= dt; if (p.life <= 0) G.parts.splice(i, 1); } }
    render(); updateHUD();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setInterval(() => { if (mode === 'play') saveGame(); }, 20000);
addEventListener('beforeunload', saveGame);
