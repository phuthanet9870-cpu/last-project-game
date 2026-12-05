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
const SETTINGS = {sound: true, music: true, autoSalvage: false, touch: null};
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


/* ---------------- procedural music ---------------- */
const MZ = [
  {root: 45, sc: [0,2,3,5,7,8,10], prog: [0,5,3,6], bpm: 76},    // Ashen Crypt — A minor
  {root: 38, sc: [0,1,3,5,7,8,10], prog: [0,0,5,4], bpm: 86},    // Ember Depths — D phrygian
  {root: 40, sc: [0,2,3,5,7,8,10], prog: [0,2,5,4], bpm: 68},    // Frozen Hollow — E minor, sparse
  {root: 43, sc: [0,2,3,5,7,9,10], prog: [0,3,0,4], bpm: 82},    // Rotwood — G dorian
  {root: 36, sc: [0,2,4,6,8,10], prog: [0,1,3,2], bpm: 72},      // Void Spire — whole tone
];
const MBOSS = {root: 33, sc: [0,1,3,5,7,8,10], prog: [0,0,1,0,5,4,1,0], bpm: 118};
const MUS = {step: 0, bar: 0, next: 0, inten: 0, tgt: 0, zone: null, noise: null, mg: null};
function mnote(z, deg, oct) { const n = z.sc.length, i = deg + oct * n; return z.root + 12 * Math.floor(i / n) + z.sc[((i % n) + n) % n]; }
const mhz = m => 440 * Math.pow(2, (m - 69) / 12);
function audioReady() {
  if (!AU.ctx) { try { AU.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return false; } }
  if (AU.ctx.state === 'suspended') AU.ctx.resume().catch(() => {});
  const c = AU.ctx;
  if (!MUS.mg) {
    MUS.mg = c.createGain(); MUS.mg.gain.value = .5; MUS.mg.connect(c.destination);
    const len = c.sampleRate * .5, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; MUS.noise = b;
  }
  return c.state === 'running';
}
function mTone(t, f, dur, type, vol, atk = .01, dst) {
  const c = AU.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g); g.connect(dst || MUS.mg); o.start(t); o.stop(t + dur + .05);
}
function mKick(t, vol) {
  const c = AU.ctx, o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(40, t + .14);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + .2);
  o.connect(g); g.connect(MUS.mg); o.start(t); o.stop(t + .22);
}
function mHat(t, vol) {
  const c = AU.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = MUS.noise; f.type = 'highpass'; f.frequency.value = 7000;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + .05);
  s.connect(f); f.connect(g); g.connect(MUS.mg); s.start(t); s.stop(t + .06);
}
function musicStep(t) {
  const boss = G && G.bossE && !G.bossE.dead, z = boss ? MBOSS : MZ[G.zone.mi != null ? G.zone.mi : Math.max(0, ZONES.indexOf(G.zone))] || MZ[0];
  const st = MUS.step, inten = MUS.inten, sd = 60 / z.bpm / 4, deg = z.prog[MUS.bar % z.prog.length];
  if (st === 0) {          // pad: root–third–fifth, one bar long
    const lp = AU.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700 + inten * 900; lp.connect(MUS.mg);
    for (const k of [0, 2, 4]) mTone(t, mhz(mnote(z, deg + k, 1)), sd * 16, 'triangle', .035, sd * 5, lp);
  }
  const bassHits = boss ? [0, 3, 6, 8, 11, 14] : inten > .4 ? [0, 6, 8, 14] : [0, 8];
  if (bassHits.includes(st)) mTone(t, mhz(mnote(z, deg, 0)), sd * (boss ? 2.2 : 3.2), boss ? 'sawtooth' : 'triangle', boss ? .05 : .11, .01);
  if (inten > .25 || boss) {   // arpeggio on 8ths
    if (st % 2 === 0) {
      const pat = [0, 2, 4, 2, 7, 4, 2, 4], k = pat[(st / 2 + MUS.bar) % 8], oct = (MUS.bar % 2) + 1;
      mTone(t, mhz(mnote(z, deg + k, oct + 1)), sd * 1.8, boss ? 'square' : 'triangle', (boss ? .018 : .03) * (.5 + inten), .005);
    }
  }
  if ((inten > .5 || boss) ? st % 4 === 0 : (inten > .15 && st % 8 === 0)) mKick(t, boss ? .22 : .16);
  if (boss && (st === 4 || st === 12)) mKick(t, .12);
  if ((inten > .65 || boss) && st % 2 === 1) mHat(t, .035);
  MUS.step = (st + 1) % 16; if (MUS.step === 0) MUS.bar++;
  MUS.sd = sd;
}
function musicTick() {
  if (!SETTINGS.music || !SETTINGS.sound || mode !== 'play' || !G || !P) return;
  if (!audioReady()) return;
  const c = AU.ctx; if (MUS.mg && MUS.mg.gain.value === 0) MUS.mg.gain.value = .5;
  // intensity follows how much is hunting the player
  let n = 0; for (const e of G.enemies) if (e.hp > 0 && e.aggro && dist(e.x, e.y, P.x, P.y) < 560) n++;
  MUS.tgt = G.bossE && !G.bossE.dead ? 1 : clamp(n / 10, 0, 1);
  MUS.inten += (MUS.tgt - MUS.inten) * .12;
  if (MUS.next < c.currentTime - .5) MUS.next = c.currentTime + .05;
  while (MUS.next < c.currentTime + .3) { musicStep(MUS.next); MUS.next += MUS.sd || .2; }
}
function toggleMusic() { SETTINGS.music = !SETTINGS.music; if (!SETTINGS.music && MUS.mg) MUS.mg.gain.value = 0; else if (MUS.mg) MUS.mg.gain.value = .5; }
setInterval(musicTick, 90);

/* ---------------- input ---------------- */
function aimA() { return Math.atan2(mouse.wy - P.y, mouse.wx - P.x); }
cv.addEventListener('mousedown', e => { if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; sfx('init'); if (mode === 'play') audioReady(); });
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
  if (e.code === 'Enter') { if (mode === 'play' && !panel) { e.preventDefault(); netChatOpen(); } return; }
  if (e.code === 'Escape') { if (panel) closePanel(); else if (mode === 'play') openPanel('pause'); return; }
  if (e.code === 'KeyI') togglePanel('inv');
  else if (e.code === 'KeyT' || e.code === 'KeyK') togglePanel('skills');
  else if (e.code === 'KeyN') { if (G && G.tiles) togglePanel('map'); }
  else if (e.code === 'KeyV') { if (G) togglePanel('warp'); }
  if (mode !== 'play' || panel) return;
  if (e.code === 'Space') playerDash();
  if (e.code === 'KeyF') usePotion();
  if (e.code === 'Digit7' || e.code === 'Digit8' || e.code === 'Digit9') loadPreset(+e.code.slice(5) - 7);
  if (e.code === 'KeyM') { SETTINGS.sound = !SETTINGS.sound; if (MUS.mg) MUS.mg.gain.value = SETTINGS.sound && SETTINGS.music ? .5 : 0; toast(SETTINGS.sound ? '🔊 เปิดเสียง' : '🔇 ปิดเสียง'); }
});
addEventListener('keyup', e => { keys[e.code] = false; });


/* ---------------- touch controls (virtual sticks + tap skill buttons) ---------------- */
const TOUCH = {on: false, mv: null, aim: null, mx: 0, my: 0, ax: 0, ay: 0, basicHold: false};
function detectTouch() {
  const want = SETTINGS.touch === true || (SETTINGS.touch !== false && window.matchMedia && matchMedia('(pointer: coarse)').matches);
  TOUCH.on = !!want; document.body.classList.toggle('touch', TOUCH.on);
  return TOUCH.on;
}
function nearestEnemy(range) {
  let best = null, bd = range;
  for (const e of G.enemies) if (e.hp > 0) { const d = dist(P.x, P.y, e.x, e.y) - e.r; if (d < bd) { bd = d; best = e; } }
  return best;
}
// Point the (virtual) cursor: aim stick > nearest enemy > facing direction
function touchAim() {
  let ax, ay;
  if (TOUCH.aim && (TOUCH.ax || TOUCH.ay)) { ax = P.x + TOUCH.ax * 260; ay = P.y + TOUCH.ay * 260; }
  else { const e = nearestEnemy(520); if (e) { ax = e.x; ay = e.y; } else { ax = P.x + Math.cos(P.face) * 200; ay = P.y + Math.sin(P.face) * 200; } }
  mouse.x = ax - cam.x + W / 2; mouse.y = ay - cam.y + H / 2; mouse.wx = ax; mouse.wy = ay;
}
function touchUpdate() {
  if (!TOUCH.on || mode !== 'play' || panel) { if (TOUCH.on) mouse.l = false; return; }
  touchAim();
  const br = (CLASSES[P.cls].basic.p().range || 420) + 24;
  const auto = !!nearestEnemy(br);
  mouse.l = !!(TOUCH.aim || TOUCH.basicHold || auto);
}
function touchBtn(i) {   // 0 basic(hold) · 1..10 hotbar · 11 dash · 12 potion
  if (mode !== 'play' || panel) return;
  if (i === 0) { TOUCH.basicHold = true; return; }
  touchAim();
  if (i <= 10) castSlot(i - 1); else if (i === 11) playerDash(); else if (i === 12) usePotion();
}
(function initTouch() {
  const zoneOf_ = t => t.clientX < innerWidth * .45 ? 'L' : t.clientX > innerWidth * .5 && t.clientX < innerWidth - 130 ? 'R' : null;
  const stick = (id, t) => {
    const el = document.getElementById(id === 'L' ? 'stickL' : 'stickR'), st = id === 'L' ? TOUCH.mv : TOUCH.aim;
    el.style.display = 'block'; el.style.left = st.ox + 'px'; el.style.top = st.oy + 'px';
    const dx = t.clientX - st.ox, dy = t.clientY - st.oy, r = 52, l = Math.hypot(dx, dy), k = l > r ? r / l : 1;
    el.firstElementChild.style.transform = `translate(${dx * k}px,${dy * k}px)`;
    const nx = l > 8 ? dx / Math.max(l, r) : 0, ny = l > 8 ? dy / Math.max(l, r) : 0;
    if (id === 'L') { TOUCH.mx = nx; TOUCH.my = ny; } else { const m = Math.hypot(nx, ny) || 1; TOUCH.ax = l > 14 ? nx / m : 0; TOUCH.ay = l > 14 ? ny / m : 0; }
  };
  const end = id => { const el = document.getElementById(id === 'L' ? 'stickL' : 'stickR'); el.style.display = 'none'; if (id === 'L') { TOUCH.mv = null; TOUCH.mx = TOUCH.my = 0; } else { TOUCH.aim = null; TOUCH.ax = TOUCH.ay = 0; } };
  const ok = e => TOUCH.on && mode === 'play' && !panel && !(e.target.closest && e.target.closest('.slot,button,#menuBtns,#panel,#title,#dead'));
  document.addEventListener('touchstart', e => {
    if (!ok(e)) return;
    for (const t of e.changedTouches) {
      const z = zoneOf_(t); if (!z) continue;
      if (z === 'L' && !TOUCH.mv) { TOUCH.mv = {id: t.identifier, ox: t.clientX, oy: t.clientY}; stick('L', t); }
      if (z === 'R' && !TOUCH.aim) { TOUCH.aim = {id: t.identifier, ox: t.clientX, oy: t.clientY}; stick('R', t); }
    }
    e.preventDefault();
  }, {passive: false});
  document.addEventListener('touchmove', e => {
    if (!TOUCH.on) return;
    for (const t of e.changedTouches) { if (TOUCH.mv && t.identifier === TOUCH.mv.id) stick('L', t); if (TOUCH.aim && t.identifier === TOUCH.aim.id) stick('R', t); }
    if (TOUCH.mv || TOUCH.aim) e.preventDefault();
  }, {passive: false});
  const up = e => { for (const t of e.changedTouches) { if (TOUCH.mv && t.identifier === TOUCH.mv.id) end('L'); if (TOUCH.aim && t.identifier === TOUCH.aim.id) end('R'); } };
  document.addEventListener('touchend', up); document.addEventListener('touchcancel', up);
  // tap buttons (skill bar) — pointer events so it also works with mouse in touch mode
  document.addEventListener('pointerdown', e => {
    if (!TOUCH.on) return; const el = e.target.closest && e.target.closest('#skillbar .slot'); if (!el) return;
    touchBtn(+el.id.slice(2)); e.preventDefault();
  });
  document.addEventListener('pointerup', () => { TOUCH.basicHold = false; });
  document.addEventListener('pointercancel', () => { TOUCH.basicHold = false; });
  addEventListener('resize', detectTouch);
})();

/* ---------------- later() timers ---------------- */
function later(t, fn) { G.timers.push({t, fn}); }

/* ---------------- player ---------------- */
function newPlayer(cls) {
  P = {cls, level: 1, xp: 0, pts: 0, gold: 0, skills: {}, pass: {}, slots: Array(10).fill(null), inv: [], eq: {},
    potions: 3, kills: 0, maxFloor: 1, cp: 1, presets: [null, null, null], tor: 0, torMax: 0, lastMap: 0, bossClaimed: {}, riftBest: 0, para: 0, pxp: 0, ppts: 0, pstat: {}, x: 0, y: 0, r: 13, hp: 1, mana: 1, vx: 0, vy: 0,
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
    const {cls, level, xp, pts, gold, skills, pass, slots, inv, eq, potions, kills, maxFloor, presets, tor, torMax, bossClaimed, riftBest, para, pxp, ppts, pstat, lastMap} = P;
    const cp = G && !G.rift && !G.tiles ? 1 + 5 * Math.floor((G.floor - 1) / 5) : P.cp;
    P.cp = cp;
    if (NET.on) { netQueueSave(); localStorage.setItem(SAVE_KEY + '_set', JSON.stringify(SETTINGS)); return; }
    localStorage.setItem(SAVE_KEY, JSON.stringify({v: 1, P: {cls, level, xp, pts, gold, skills, pass, slots, inv, eq, potions, kills, maxFloor, cp, presets, tor, torMax, bossClaimed, riftBest, para, pxp, ppts, pstat, lastMap}, settings: SETTINGS}));
  } catch (e) {}
}
function loadSave() {
  try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
}
function loadGame(sv) {
  newPlayer(sv.P.cls);
  Object.assign(P, sv.P);
  P.cd = {}; P.cdMax = {}; P.buffs = [];
  while (P.slots.length < 10) P.slots.push(null);
  P.presets = (P.presets || []).concat([null, null, null]).slice(0, 3); P.bossClaimed = P.bossClaimed || {}; P.pstat = P.pstat || {}; P.para = P.para || 0; P.pxp = P.pxp || 0; P.ppts = P.ppts || 0;
  // re-sync skill points with the current economy (older saves had 1 pt/level)
  let spent = 0; for (const k in P.skills) spent += P.skills[k]; for (const k in P.pass) spent += P.pass[k];
  P.pts = Math.max(0, ptsForLevel(P.level) + Object.keys(P.bossClaimed).length - spent);
  Object.assign(SETTINGS, sv.settings || {});
  recalc(); P.hp = P.maxHp; P.mana = P.maxMana;
}
const paraNeed = () => Math.round(20000 * Math.pow(1.05, P.para || 0));
function giveXp(n) {
  if (P.level >= MAX_LVL) {      // Paragon: endless levels after 50
    P.pxp = (P.pxp || 0) + n;
    while (P.pxp >= paraNeed()) {
      P.pxp -= paraNeed(); P.para++; P.ppts++;
      sfx('level'); toast(`🌟 Paragon ${P.para}! ได้แต้ม Paragon +1 (กด T)`, '#ffe14d'); ftext(P.x, P.y - 40, 'PARAGON ' + P.para, '#ffe14d', 20); burst(P.x, P.y, '#ffe14d', 24, 200, .8, 3);
    }
    return;
  }
  P.xp += n;
  while (P.xp >= xpNeed(P.level) && P.level < MAX_LVL) {
    P.xp -= xpNeed(P.level); P.level++; const gp = P.level > 20 ? 2 : 1; P.pts += gp;
    recalc(); P.hp = P.maxHp; P.mana = P.maxMana;
    sfx('level'); toast(`⬆️ เลเวล ${P.level}! ได้แต้มสกิล +${gp} (กด T)`, '#ffe14d');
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
  ftext(P.x, P.y - 30, '+' + fmt(h), '#5aff8a', 18); burst(P.x, P.y, '#ff5a6a', 14, 120, .6, 3); healFx(P.x, P.y); sfx('pick');
}
function savePreset(i) { P.presets[i] = {slots: P.slots.slice()}; toast(`💾 บันทึก Hotbar เป็นบิลด์ ${i + 1} แล้ว`, '#9fe'); }
function loadPreset(i) {
  const pr = P.presets && P.presets[i];
  if (!pr) { toast(`บิลด์ ${i + 1} ยังว่าง — เปิดหน้าสกิล (T) แล้วกดบันทึก`, '#ffb060'); return false; }
  P.slots = Array(10).fill(null).map((_, k) => { const id = pr.slots[k]; return id && P.skills[id] ? id : null; });
  toast(`🔁 สลับเป็น Hotbar บิลด์ ${i + 1}`, '#9fe'); sfx('pick'); refreshPanel(); return true;
}
function healFx(x, y) { if (G && G.vfx.length < 90) fxPlay('heal', x, y - 16, 1.8, .6); }
function healP(n) { if (n <= 0 || P.hp <= 0) return; P.hp = Math.min(P.maxHp, P.hp + n); if (n >= P.maxHp * .03 && (G.t - (P.hfx || -9)) > .4) { P.hfx = G.t; healFx(P.x, P.y); } }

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
function startFloor(f, rift) {
  netJoin(null);
  const boss = !rift && f % 5 === 0, z = zoneOf(f);
  const w = boss ? 1500 : rift ? 3600 : 2800, h = boss ? 1200 : rift ? 2600 : 2000;
  G = {floor: f, zone: z, boss, w, h, enemies: [], projs: [], eprojs: [], zones: [], tele: [], beams: [], vfx: [], parts: [], texts: [],
    drops: [], minions: [], obs: [], timers: [], corpses: [], t: 0, killed: 0, total: 0, portal: null, bossE: null, bg: null,
    portalOpen: false, fade: 1, nextPack: 1, bossDone: false, hitstop: 0, flash: 0, tor: P.tor || 0, rift: rift ? {lvl: rift.lvl, ret: rift.ret, t: 240, stage: 'clear', mt: 3, muts: riftMuts(rift.lvl)} : null, props: []};
  P.x = boss ? w / 2 : 260; P.y = boss ? h - 160 : h - 260; P.vx = P.vy = 0; P.dash = null; P.spin = null;
  cam.x = G.w > W ? clamp(P.x, W / 2, G.w - W / 2) : G.w / 2; cam.y = G.h > H ? clamp(P.y, H / 2, G.h - H / 2) : G.h / 2;
  // obstacles
  if (boss) {
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .3; G.obs.push({x: w / 2 + Math.cos(a) * 480, y: h / 2 + Math.sin(a) * 360, r: 30}); }
  } else {
    let tries = 0;
    while (G.obs.length < (rift ? 60 : 42) && tries++ < 600) {
      const o = {x: rnd(120, w - 120), y: rnd(120, h - 120), r: rnd(24, 58)};
      if (dist(o.x, o.y, P.x, P.y) < 300 || dist(o.x, o.y, w - 240, 240) < 260) continue;
      G.obs.push(o);
    }
  }
  buildBg();
  if (boss) spawnBoss(f); else spawnPacks(f, rift ? Math.round(clamp(26 + rift.lvl * 2, 26, 44) * (G.rift.muts.includes('swarm') ? 1.6 : 1)) : 0);
  if (!boss) spawnProps(f, !!rift);
  recalc();
  if (!boss) G.portalPos = {x: w - 240, y: 240};
  saveGame();
  const tt = G.tor ? ` · Torment ${G.tor}` : '';
  if (rift) banner(`🌀 Rift ${rift.lvl}`, `เคลียร์ศัตรูทั้งหมดใน 4 นาที แล้วล่าผู้พิทักษ์${tt}`, true);
  else banner(boss ? '⚠ ' + G.bossDef.n : `ชั้น ${f}`, (boss ? G.bossDef.th : z.th) + tt, boss);
  sfx(boss ? 'boss' : 'portal');
}
function hpBase(f) { return 22 * Math.pow(1.17, f - 1) * Math.pow(1.35, G.tor || 0); }
function dmgBase(f) { return 5 * Math.pow(1.13, f - 1) * Math.pow(1.2, G.tor || 0); }
const torXp = () => 1 + .3 * (G.tor || 0), torGold = () => 1 + .25 * (G.tor || 0);
function mkEnemy(type, x, y, o = {}) {
  const t = ET[type], f = G.floor;
  const champ = !!o.champ;
  const e = {id: (G.eid = (G.eid || 0) + 1), type, x, y, r: t.r * (champ ? 1.35 : 1), hp: 0, max: 0, dmg: dmgBase(f) * t.dmg * (champ ? 1.4 : 1),
    spd: t.spd * (champ ? 1.08 : 1), ai: t.ai, col: mixCol(t.col, G.zone.acc, .3), st: {}, atk: 0, acd: rnd(0, 1.2),
    pack: o.pack || 0, aggro: false, aggroR: 560, hitT: 0, champ, aff: o.aff || [], add: !!o.add, face: 0, xp: t.xp, shield: 0, name: t.n, dotAcc: 0, dotT: .5, spr: t.spr || type, eacc: t.acc || null};
  e.max = e.hp = hpBase(f) * t.hp * (champ ? 5.5 : 1);
  if (champ) { e.xp *= 6; if (e.aff.includes('shielded')) e.shield = e.max * .6; }
  if (e.aff.includes('swift')) e.spd *= 1.45;
  const M = G.rift && G.rift.muts;
  if (M) {
    if (M.includes('swift')) e.spd *= 1.3;
    if (M.includes('brutal')) { e.dmg *= 1.6; e.max = e.hp = e.max * .75; }
    if (M.includes('swarm')) { e.max = e.hp = e.max * .65; }
    if (M.includes('volatile') && !champ && !o.add && Math.random() < .35) e.aff.push('volatile');
  }
  if (o.aggro) e.aggro = true;
  if (G.emap) G.emap.set(e.id, e);
  return e;
}
function spawnPacks(f, count) {
  const z = G.zone, pool = z.mob.filter(m => ET[m].minF <= f);
  const n = count || clamp(Math.round(8 + f * .7), 8, 22);
  const placed = [];
  for (let i = 0; i < n; i++) {
    let x, y, tries = 0;
    do { x = rnd(220, G.w - 220); y = rnd(220, G.h - 220); tries++; } while ((dist(x, y, P.x, P.y) < 650 || dist(x, y, G.w - 240, 240) < 240 || placed.some(p => dist(p.x, p.y, x, y) < 260)) && tries < 60);
    placed.push({x, y});
    const main = pick(pool), packId = i + 1;
    const elite = f >= 2 && Math.random() < Math.min(.7, .2 + .03 * (G.tor || 0) + (G.rift && G.rift.muts.includes('elite') ? .3 : 0));
    let size = main === 'imp' ? ri(6, 9) : main === 'brute' ? ri(1, 2) : ri(3, 5);
    for (let k = 0; k < size; k++) {
      const type = Math.random() < .25 ? pick(pool) : main;
      const e = mkEnemy(type, x + rnd(-70, 70), y + rnd(-70, 70), {pack: packId});
      pushOut(e); G.enemies.push(e); G.total++;
    }
    if (elite) {
      const nAff = (f < 8 && (G.tor || 0) < 5) ? 1 : 2, aff = [];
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
  if (G.tiles) { resolveObs(e, e.r); return; }
  for (const o of G.obs) { const d = dist(e.x, e.y, o.x, o.y); if (d < o.r + e.r) { const a = Math.atan2(e.y - o.y, e.x - o.x); e.x = o.x + Math.cos(a) * (o.r + e.r + 1); e.y = o.y + Math.sin(a) * (o.r + e.r + 1); } }
  e.x = clamp(e.x, WALL + e.r * .5, G.w - WALL - e.r * .5); e.y = clamp(e.y, WALL + e.r * .9, G.h - WALL - e.r * .5);
}
function nextFloor() {
  if (G.rift) { exitRift(true); return; }
  const f = G.floor + 1;
  P.maxFloor = Math.max(P.maxFloor, f);
  P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .3);
  P.potions = Math.min(3, P.potions + 1);
  startFloor(f);
}
function playerDie() {
  mode = 'dead'; P.hp = 0; mouse.l = mouse.r = false;
  sfx('boom'); showDeath(); netYield();
}
function respawn() {
  const cp = G.rift ? G.rift.ret : G.tiles ? 'hub' : 1 + 5 * Math.floor((G.floor - 1) / 5);
  P.buffs = []; recalc(); P.hp = P.maxHp; P.mana = P.maxMana; P.potions = 3; P.shield = 0; P.invT = 2; P.cd = {}; P.bcd = 0;
  mode = 'play'; hideDeath(); goWhere(cp);
}

/* ---------------- floor events: shrines, cursed chests, treasure imp ---------------- */
function freeSpot(minP) {
  for (let t = 0; t < 120; t++) {
    const x = rnd(220, G.w - 220), y = rnd(220, G.h - 220);
    if (dist(x, y, P.x, P.y) < minP) continue;
    if (G.portalPos && dist(x, y, G.portalPos.x, G.portalPos.y) < 220) continue;
    if (G.obs.some(o => dist(x, y, o.x, o.y) < o.r + 60) || G.props.some(p => dist(x, y, p.x, p.y) < 260)) continue;
    return {x, y};
  }
  return null;
}
function spawnProps(f, rift) {
  const kinds = Object.keys(SHRINES);
  for (let i = 0, n = rift ? 3 : ri(1, 2); i < n; i++) { const sp = freeSpot(380); if (sp) G.props.push({k: 'shrine', type: pick(kinds), x: sp.x, y: sp.y, r: 30, used: false}); }
  for (let i = 0, n = rift ? 2 : (Math.random() < .5 ? 1 : 0); i < n; i++) { const sp = freeSpot(420); if (sp) G.props.push({k: 'chest', x: sp.x, y: sp.y, r: 26, used: false}); }
  if (Math.random() < (rift ? .7 : .4)) {
    const sp = freeSpot(700);
    if (sp) {
      const e = mkEnemy('imp', sp.x, sp.y, {aggro: true, add: true});
      Object.assign(e, {gob: true, ai: 'goblin', name: 'Treasure Imp', dmg: 0, spd: 150, r: 11, gt: 0, gs: 1, col: '#ffd34d'});
      e.max = e.hp = hpBase(f) * 3.2; G.enemies.push(e);
      later(1.2, () => toast('💰 พบ Treasure Imp! จับให้ได้ก่อนมันหนี', '#ffd34d'));
    }
  }
}
function goblinAI(e, dt) {
  e.gt += dt;
  if (e.st.stun) return;
  const sp = e.spd * (e.st.chill ? .55 : 1), nt = nearT(e.x, e.y), d = dist(e.x, e.y, nt.x, nt.y);
  if (e.gt > 30) { e.dead = true; e.hp = 0; burst(e.x, e.y, '#ffd34d', 20, 200, .6, 3); toast('💨 Treasure Imp หนีไปแล้ว…', '#aaa'); return; }
  if (((e.gswap = (e.gswap || 0) - dt) <= 0)) { e.gswap = rnd(.8, 1.8); e.gs = Math.random() < .5 ? 1 : -1; }
  if (d < 460) {
    const a = angTo(nt.x, nt.y, e.x, e.y) + e.gs * .7; e.face = a;
    e.x += Math.cos(a) * sp * dt; e.y += Math.sin(a) * sp * dt;
  }
  pushOut(e);
}
function activateProp(p) {
  p.used = true; if (G.tiles) p.rt = G.t + (p.k === 'chest' ? 420 : 240);
  if (p.k === 'shrine') {
    const S = SHRINES[p.type]; addBuff(S.buff); sfx('level');
    toast(`⛩ ${S.n}: ${S.buff.n} ${S.buff.dur} วิ`, S.col); vfxRing(p.x, p.y, 120, S.col, .6, 7); burst(p.x, p.y, S.col, 24, 200, .8, 3);
    if (p.type === 'ward') { P.shield = Math.max(P.shield, P.maxHp * .3); }
  } else {
    sfx('boss'); shake(6);
    const n = clamp(6 + Math.floor(G.floor / 3), 6, 14), w = {left: 0, x: p.x, y: p.y};
    toast('📦 หีบถูกสาป! ศัตรูซุ่มโจมตี — ฆ่าให้หมดเพื่อรับของ', '#ff8a8a');
    if (NET.guest) { netChest(p.x, p.y); vfxRing(p.x, p.y, 140, '#ff4040', .5, 6); return; }
    ambush(p.x, p.y);
  }
}
function ambush(x, y) {
  {
    const p = {x, y}, n = clamp(6 + Math.floor(G.floor / 3), 6, 14), w = {left: 0, x: p.x, y: p.y};
    const pool = G.zone.mob.filter(m => ET[m].minF <= G.floor && m !== 'bloat');
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, e = mkEnemy(pick(pool), p.x + Math.cos(a) * 110, p.y + Math.sin(a) * 110, {aggro: true, add: true});
      e.wave = w; w.left++; pushOut(e); G.enemies.push(e);
    }
    const a2 = pick(Object.keys(EAFFIX)), ch = mkEnemy(pick(pool.filter(m => m !== 'imp')), p.x, p.y + 90, {aggro: true, add: true, champ: true, aff: [a2]});
    ch.wave = w; w.left++; pushOut(ch); G.enemies.push(ch);
    vfxRing(p.x, p.y, 140, '#ff4040', .5, 6);
  }
}
function chestLoot(w) {
  const il = G.floor + 1 + 2 * (G.tor || 0);
  for (let i = 0; i < 2; i++) dropAt(w.x, w.y, genItem(il, {min: 2, boost: 4}));
  dropAt(w.x, w.y, genItem(il, {min: 1, boost: 3}));
  for (let i = 0; i < 4; i++) dropAt(w.x, w.y, null, {gold: Math.round(ri(10, 26) * Math.pow(1.13, G.floor) * (1 + P.s.gf / 100) * torGold())});
  toast('🎁 ปราบผู้ซุ่มโจมตีสำเร็จ! หีบเปิดแล้ว', '#9fe'); sfx('level');
}
function goblinLoot(e) {
  const f = G.floor, il = f + 2 * (G.tor || 0);
  for (let i = 0; i < 14; i++) dropAt(e.x, e.y, null, {gold: Math.round(ri(12, 30) * Math.pow(1.13, f) * (1 + P.s.gf / 100) * torGold())});
  for (let i = 0; i < 3; i++) dropAt(e.x, e.y, genItem(il, {min: 1, boost: 4}));
  if (Math.random() < .25) dropAt(e.x, e.y, genItem(il + 1, {rarity: 3}));
  toast('💰 จับ Treasure Imp ได้!', '#ffd34d'); sfx('level');
}

/* ---------------- Rift (timed challenge) ---------------- */
function dayKey() { return Math.floor(Date.now() / 864e5); }
function riftMuts(lvl) {      // same mutators for everyone on a given day
  let a = (dayKey() * 131 + lvl * 7919) >>> 0;
  const rnd_ = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pool = Object.keys(MUTS), out = [], n = lvl <= 2 ? 1 : lvl <= 5 ? 2 : 3;
  while (out.length < n) { const k = pool[Math.floor(rnd_() * pool.length)]; if (!out.includes(k)) out.push(k); }
  return out;
}
function startRift(lvl) {
  const ret = G ? whereNow() : P.cp || 1;
  const f = Math.max(5, P.maxFloor + 2 * (lvl - 1));
  P.buffs = []; recalc(); P.hp = P.maxHp; P.mana = P.maxMana; P.cd = {};
  closePanel(); mode = 'play';
  startFloor(f, {lvl, ret});
}
function exitRift(won) {
  const ret = G.rift.ret;
  mode = 'play'; P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .3);
  goWhere(ret);
  if (won === false) toast('⏱ Rift ล้มเหลว — หมดเวลา', '#ff8a8a');
}
function riftLoot(e) {
  const L = G.rift.lvl, f = G.floor + 3 + 2 * (G.tor || 0), tb = 1 + .25 * (G.tor || 0);
  const nm = G.rift.muts.length;
  for (let i = 0; i < 2 + (nm >= 3 ? 1 : 0); i++) dropAt(e.x, e.y, genItem(f, {rarity: 3}));
  for (let i = 0; i < 4 + nm * 2; i++) dropAt(e.x, e.y, genItem(f, {min: 2, boost: 5 * tb}));
  for (let i = 0; i < 8; i++) dropAt(e.x, e.y, null, {gold: Math.round(ri(30, 70) * Math.pow(1.13, G.floor) * (1 + P.s.gf / 100) * torGold())});
  if (L > (P.riftBest || 0)) { P.riftBest = L; toast(`🌀 Rift ${L} สำเร็จ! ปลดล็อก Rift ${L + 1}`, '#7ae6ff'); }
  else toast(`🌀 Rift ${L} สำเร็จ!`, '#7ae6ff');
  G.rift.stage = 'done';
}
function riftTick(dt) {
  const R_ = G.rift; if (!R_ || R_.stage === 'done') return;
  R_.t -= dt;
  if (R_.muts.includes('meteor') && R_.stage !== 'done') {
    R_.mt -= dt;
    if (R_.mt <= 0) { R_.mt = 3; const x = clamp(P.x + rnd(-280, 280), WALL + 60, G.w - WALL - 60), y = clamp(P.y + rnd(-280, 280), WALL + 60, G.h - WALL - 60); teleCirc(x, y, 95, 1.1, () => blastP(x, y, 95, dmgBase(G.floor) * 2.4, null, '#ff6a30'), '#ff6a30'); }
  }
  if (R_.stage === 'clear') {
    const left = G.enemies.filter(e => e.hp > 0).length;
    if (left <= Math.max(0, Math.round(G.total * .03))) {
      R_.stage = 'boss';
      for (const e of G.enemies) if (e.hp > 0) { e.hp = 0; e.dead = true; }
      spawnBoss(Math.ceil(G.floor / 5) * 5 || 5);
      const b = G.bossE; b.max = b.hp = b.max * (1 + .12 * R_.lvl); b.xp *= 2;
      G.eprojs.length = 0; banner('⚠ ผู้พิทักษ์ Rift', b.name, true); sfx('boss'); shake(10);
    }
  }
  if (R_.t <= 0 && R_.stage !== 'done') exitRift(false);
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
  addVfx(dur, (c, k) => { c.globalAlpha = 1 - k; c.strokeStyle = col; c.lineWidth = 4 - 2 * k; c.shadowColor = col; c.shadowBlur = 4; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.shadowBlur = 0; });
}
function shake(n) { cam.shake = Math.max(cam.shake, n); }

/* ---------------- combat core ---------------- */
function enemiesIn(x, y, r) { const o = []; for (const e of G.enemies) if (e.hp > 0 && dist(x, y, e.x, e.y) <= r + e.r) o.push(e); return o; }
function areaMul() { return 1 + P.s.area / 100; }
function applyStatus(e, k, a, d) {
  if (e.puppet) netStatus(e, k, a, d);        // the host owns the real status; keep a local copy for reactions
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
const RXM = {shatter: 1.5, superc: 1.35, steam: 1.25, decay: 1.3, judge: 1.5, stagger: 1.25};
function reactionFor(e, el) {
  const st = e.st;
  if (st.chill && el === 'phys') return 'shatter';
  if (st.chill && el === 'lightning') return 'superc';
  if (st.burn && el === 'cold') return 'steam';
  if ((st.poison && el === 'fire') || (st.burn && el === 'poison')) return 'toxic';
  if (st.poison && el === 'shadow') return 'decay';
  if (st.bleed && (el === 'shadow' || el === 'lightning')) return 'hemo';
  if (st.stun && el === 'holy') return 'judge';
  if (st.stun && el === 'phys') return 'stagger';
  return null;
}
function applyReaction(id, e, d) {
  const R_ = REACTIONS[id], o = {noProc: true, noReact: true};
  e.rxT = .45;
  ftext(e.x, e.y - e.r - 34, R_.n, R_.col, 15);
  const x = e.x, y = e.y;
  switch (id) {
    case 'shatter': delete e.st.chill; vfxRing(x, y, 46, R_.col, .3, 4); burst(x, y - 8, '#aee9ff', 14, 200, .5, 3); break;
    case 'superc': chainFrom(e, 2, 190, .5, 'lightning', o); break;
    case 'steam': delete e.st.burn; explode(x, y, 85, .5, 'cold', o); break;
    case 'toxic': explode(x, y, 95, .7, 'poison', Object.assign({st: {poison: [4, .3]}}, o)); break;
    case 'decay': { let n = 0; for (const t of G.enemies) if (t !== e && t.hp > 0 && n < 2 && dist(x, y, t.x, t.y) < 170) { applyStatus(t, 'poison', [4, .3], d * .5); vfxBolt(x, y, t.x, t.y, '#b070ff', .2); n++; } break; }
    case 'hemo': { const b = e.st.bleed; if (b) { const ex = b.dps * Math.min(b.t, 4); delete e.st.bleed; if (ex > 1) hurtEnemy(e, ex, true, 'phys', {src: 'dot'}); } vfxRing(x, y, 50, R_.col, .3, 4); break; }
    case 'judge': healP(P.maxHp * .02); vfxRing(x, y, 55, R_.col, .35, 5); break;
    case 'stagger': vfxRing(x, y, 38, R_.col, .25, 3); break;
  }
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
  const rx = (!o.noReact && !(e.rxT > 0)) ? reactionFor(e, el) : null;
  if (rx) d *= RXM[rx] || 1;
  hurtEnemy(e, d, crit, el, o);
  if (rx && e.hp > -1e18) applyReaction(rx, e, d);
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
  const pup = !!e.puppet, quiet = NET.rem;          // pup: guest hitting a host-owned monster · quiet: host applying a guest's hit
  if (pup) netDamage(e, d, crit, el, o);
  else {
    if (e.shield > 0) { const a = Math.min(e.shield, d); e.shield -= a; d -= a; if (d <= 0) { ftext(e.x, e.y - e.r, '🛡', '#b0b8ff', 12); fxPlay('hit', e.x, e.y - e.r * .6, .6, .25); return; } }
    e.hp -= d; e.aggro = true;
  }
  e.hitT = crit ? .17 : .11;
  if (e.dummy && G.dmgLog) G.dmgLog.push([G.t, d]);
  if (e.pack && !pup) for (const x of G.enemies) if (x.pack === e.pack) x.aggro = true;
  const dot = o.src === 'dot';
  // knockback away from the attacker — heavier hits and crits fly further
  const heavy = (e.boss || e.dummy || pup) ? 0 : (e.ai === 'brute' || e.champ) ? .45 : 1, at = NET.atk || P;
  if (heavy && !dot) { const a = angTo(at.x, at.y, e.x, e.y), f = (crit ? 360 : 220) * heavy * (o.kb || 1); e.kx = (e.kx || 0) + Math.cos(a) * f; e.ky = (e.ky || 0) + Math.sin(a) * f; }
  const ec = ELEM[el] ? ELEM[el].c : '#fff';
  ftext(e.x + rnd(-8, 8), e.y - e.r - 14, fmt(d) + (crit ? '!' : ''), crit ? '#ffe14d' : (el === 'phys' ? '#fff' : ec), crit ? 32 : 13);
  if (G.vfx.length < 90) { fxPlay('hit', e.x, e.y - e.r * .5, crit ? 1.7 : .85, crit ? .38 : .25); if (el !== 'phys' && EL_FX[el]) fxPlay(EL_FX[el], e.x, e.y - e.r * .4, crit ? 1.2 : .7, .4); }
  if (G.parts.length < 600) burst(e.x, e.y - 8, crit ? '#ffe14d' : ec, crit ? 10 : 3, 160, .35, 3);
  if (!quiet) { if (crit && !NET.sync) G.hitstop = Math.max(G.hitstop || 0, .03); shake(crit ? 4 : .8); sfx('hit'); }
  if (pup) return;
  if (e.aff.includes('vampiric') && !dot) e.hp = Math.min(e.max, e.hp + d * .03);
  if (e.hp <= 0) killEnemy(e);
}
function explode(x, y, r, coef, el, o = {}) {
  r *= areaMul();
  vfxRing(x, y, r, ELEM[el] ? ELEM[el].c : '#fff', .3, 4);
  if (G.vfx.length < 90) fxPlay(EL_FX[el] || 'hit', x, y - 6, clamp(r / 48, .6, 3.2), .45);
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
function deathFx(e) {
  G.corpses.push({x: e.x, y: e.y, t: 0, max: e.max});
  if (G.corpses.length > 40) G.corpses.shift();
  burst(e.x, e.y, e.col, e.boss ? 60 : 12, 190, .6, 3);
  const near = dist(e.x, e.y, P.x, P.y) < 900 && !NET.rem;
  sfx('kill'); if (near) { if (!NET.sync && (e.boss || e.champ)) G.hitstop = Math.max(G.hitstop || 0, e.boss ? .12 : .05); shake(e.boss ? 14 : e.champ ? 6 : 2); }
  fxPlay('hit', e.x, e.y - e.r * .5, e.boss ? 4 : e.champ ? 2.4 : 1.5, .4);
  if (e.boss && G.tiles) {
    banner('🏆 พิชิตบอสประจำแมพ!', e.name + ' · เกิดใหม่ใน 5 นาที', true); sfx('level'); shake(18); G.flash = .55;
    G.bossE = null; G.eprojs.length = 0; G.tele.length = 0; G.beams.length = 0;
  }
}
// everything a player earns from a kill (each nearby player rolls their own loot)
function killReward(e) {
  P.kills++;
  if (!e.add) G.killed++;
  const f = G.floor, s = P.s;
  giveXp(5 * Math.pow(1.15, f - 1) * e.xp * torXp());
  if (s.leg.killExplode) explode(e.x, e.y, 90, 1.2, 'fire', {noProc: true});
  if (s.leg.killCdr) for (const k in P.cd) P.cd[k] = Math.max(0, P.cd[k] - .4);
  if (P.dash && P.dash.resetId) P.cd[P.dash.resetId] = 0;
  if (e.mark) { explode(e.x, e.y, e.mark.radius, e.mark.coef, e.mark.el, {noProc: true}); }
  P.potProg++; if (P.potProg >= 40) { P.potProg = 0; if (P.potions < 3) { P.potions++; ftext(P.x, P.y - 40, '+🧪', '#ff7a8a', 16); } }
  if (Math.random() < .55) dropAt(e.x, e.y, null, {gold: Math.round(ri(3, 9) * Math.pow(1.13, f) * (1 + s.gf / 100) * (e.champ ? 4 : 1) * torGold())});
  if (Math.random() < .07) dropAt(e.x, e.y, null, {globe: true});
  const il = f + (e.champ ? 1 : 0) + 2 * (G.tor || 0), tb = 1 + .25 * (G.tor || 0), tmf = 25 * (G.tor || 0);
  if (e.gob) goblinLoot(e);
  if (e.boss) { if (G.rift) riftLoot(e); else bossLoot(e); }
  else if (e.champ) { for (let i = 0; i < ri(2, 3); i++) dropAt(e.x, e.y, genItem(il, {min: 1, boost: 3 * tb, mf: s.mf + tmf})); }
  else if (Math.random() < .09 + (s.mf + tmf) / 4000) dropAt(e.x, e.y, genItem(il, {boost: tb, mf: s.mf + tmf}));
}
function killEnemy(e) {
  if (e.dead) return;
  if (e.puppet) { e.hp = Math.max(e.hp, 1); return; }       // only the host decides a monster is dead
  e.dead = true; e.hp = 0;
  const sync = netSim();
  if (sync) netDie(e);
  deathFx(e);
  if (e.aff.includes('volatile')) teleCirc(e.x, e.y, 110, .9, () => blastP(e.x, e.y, 110, e.dmg * 2, e));
  if (e.wave && --e.wave.left <= 0) { if (sync) netFx('wave', {x: e.wave.x, y: e.wave.y}); if (!sync || dist(e.wave.x, e.wave.y, P.x, P.y) < 1500) chestLoot(e.wave); }
  if (!sync || dist(e.x, e.y, P.x, P.y) < 1600) killReward(e);
  if (e.boss && G.tiles) { if (G.mapBoss) { G.mapBoss.t = 300; G.mapBoss.e = null; } }
  else if (e.boss) {
    const f = G.floor;
    G.bossDone = true; openPortal(e.x, e.y); if (!G.rift) P.maxFloor = Math.max(P.maxFloor, f + 1);
    banner('🏆 พิชิตบอส!', e.name, true); sfx('level'); shake(18); G.flash = .55;
    for (const x of G.enemies) if (x !== e && x.hp > 0) { x.hp = 0; x.dead = true; burst(x.x, x.y, x.col, 8, 150, .5, 3); }
    G.eprojs.length = 0; G.tele.length = 0; G.beams.length = 0;
  } else if (!G.boss && !G.rift && !G.portalOpen && G.total && G.killed / G.total >= .7) {
    openPortal(G.portalPos.x, G.portalPos.y); toast('🌀 ประตูมิติเปิดแล้ว! (ลูกศรชี้ทาง)', '#9ff');
  }
}
// guest side: the host reported this monster dead
function puppetDie(e) {
  if (e.dead) return;
  e.dead = true; e.hp = 0;
  deathFx(e);
  if (dist(e.x, e.y, P.x, P.y) < 1600) killReward(e);
}
function bossLoot(e) {
  const f = G.floor + 2 * (G.tor || 0), tb = 1 + .25 * (G.tor || 0);
  dropAt(e.x, e.y, genItem(f + 2, {rarity: 3}));
  for (let i = 0; i < 3; i++) dropAt(e.x, e.y, genItem(f + 1, {min: 2, boost: 4 * tb}));
  for (let i = 0; i < 4; i++) dropAt(e.x, e.y, genItem(f + 1, {min: 1, boost: 3 * tb}));
  for (let i = 0; i < 6; i++) dropAt(e.x, e.y, null, {gold: Math.round(ri(20, 50) * Math.pow(1.13, G.floor) * (1 + P.s.gf / 100) * torGold())});
  // first kill of each boss floor = bonus skill point; clearing the top Torment tier unlocks the next
  const bk = G.map ? 'm' + G.map.id : G.floor;
  if (!P.bossClaimed[bk]) { P.bossClaimed[bk] = 1; P.pts++; toast('⭐ พิชิตบอสครั้งแรก — ได้แต้มสกิลโบนัส +1', '#ffe14d'); }
  if (G.floor >= 10 && (P.tor || 0) === (P.torMax || 0) && P.torMax < 10) { P.torMax++; toast(`🔥 ปลดล็อกความยาก Torment ${P.torMax}! (เมนู Esc)`, '#ff9a50'); }
}
function openPortal(x, y) { G.portal = {x, y}; G.portalOpen = true; sfx('portal'); }

/* ---------------- skills ---------------- */
function targetPoint(range) {
  const a = aimA(), d = Math.min(dist(P.x, P.y, mouse.wx, mouse.wy), range);
  return {x: P.x + Math.cos(a) * d, y: P.y + Math.sin(a) * d};
}
function spawnProj(x, y, a, q, extra) {
  const pr = {x, y, vx: Math.cos(a) * q.speed, vy: Math.sin(a) * q.speed, a, r: q.r * (q.shape === 'orb' ? areaMul() : 1), coef: q.coef, el: q.el, st: q.st, pierce: q.pierce + P.s.pierce,
    life: q.life, aoe: q.aoe, aoeCoef: q.aoeCoef, pulse: q.pulse, pt: 0, col: q.col, shape: q.shape, hit: new Set(), tr: 0, crit: q.crit, homing: q.homing, ret: q.ret, split: q.split, age: 0, life0: q.life};
  G.projs.push(Object.assign(pr, extra || {}));
}
const KIND = {
  arc(q, sk, r, basic) {
    if (q.hits > 1) { const q2 = Object.assign({}, q, {hits: 1}); for (let i = 1; i < q.hits; i++) later(i * .11, () => KIND.arc(q2, sk, r, basic)); }
    const a = aimA(), range = q.range * (1 + P.s.area / 200), col = ELEM[q.el] ? ELEM[q.el].c : '#fff';
    vfxArc(P.x, P.y, a, range, q.arc, col, .16);
    if (G.vfx.length < 90) fxPlay('slash', P.x + Math.cos(a) * range * .55, P.y + Math.sin(a) * range * .55, Math.max(.9, range / 62), .22, 0, a);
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
        const ang = q.rand ? a + (Math.random() - .5) * q.spread : full ? a + TAU * i / n + (w ? TAU / n / 2 : 0) : a + (n > 1 ? (i / (n - 1) - .5) * q.spread : 0);
        spawnProj(P.x + Math.cos(ang) * 18, P.y + Math.sin(ang) * 18, ang, q);
      }
    };
    fire(0); for (let w = 1; w < waves; w++) later(w * (q.wi || .25), () => fire(w));
    P.face = a; sfx(basic ? 'swing' : 'cast');
    if (basic) P.mana = Math.min(P.maxMana, P.mana + 1.5);
  },
  nova(q) {
    for (let w = 1; w < (q.waves || 1); w++) later(w * .26, () => KIND.nova(Object.assign({}, q, {waves: 1})));
    const radius = q.radius * areaMul(), col = q.col || '#fff';
    vfxRing(P.x, P.y, radius, col, .45, 8); shake(q.shake || 4);
    let n = 0;
    for (const e of enemiesIn(P.x, P.y, radius)) { strike(e, q.coef, q.el, q.st, {knock: q.knock}); if (q.pull && !e.boss) { const a = angTo(e.x, e.y, P.x, P.y), f = q.pull * 7 * (e.champ ? .5 : 1); e.kx = (e.kx || 0) + Math.cos(a) * f; e.ky = (e.ky || 0) + Math.sin(a) * f; } if (q.heal && n < 6) { healP(P.maxHp * q.heal); } n++; }
    if (q.selfHeal) { healP(P.maxHp * q.selfHeal); ftext(P.x, P.y - 34, '+', '#5aff8a', 16); }
    sfx(q.shake ? 'boom' : 'cast');
  },
  zone(q) {
    const t = q.at === 'self' ? {x: P.x, y: P.y} : targetPoint(q.range);
    const cnt = q.count || 1;
    for (let i = 0; i < cnt; i++) {
      const o = cnt > 1 ? {x: rnd(-q.spread, q.spread), y: rnd(-q.spread, q.spread)} : {x: 0, y: 0};
      G.zones.push({x: clamp(t.x + o.x, WALL, G.w - WALL), y: clamp(t.y + o.y, WALL, G.h - WALL), r: q.radius * areaMul(), q: cnt > 1 ? Object.assign({}, q, {delay: q.delay + i * (q.stag || .12)}) : q, t: 0, tt: 0, fired: 0, follow: q.at === 'self'});
    }
    sfx('cast');
  },
  dash(q, sk) {
    const a = aimA() + (q.rev ? Math.PI : 0);
    P.dash = {a, t: 0, dur: .18, dist: q.dist, q, hit: new Set(), resetId: q.resetOnKill ? sk.id : null, land: q.land};
    P.invT = Math.max(P.invT, q.inv || .3);
    if (q.buff) addBuff(q.buff);
    P.face = a; sfx('swing');
  },
  buff(q) {
    addBuff({n: q.n, dur: q.dur, mods: q.mods, col: q.col});
    if (q.shield) P.shield = P.maxHp * q.shield;
    if (q.inv) P.divine = q.dur;
    if (q.heal) { healP(P.maxHp * q.heal); ftext(P.x, P.y - 34, '+' + fmt(P.maxHp * q.heal), '#5aff8a', 16); }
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
    const T = {skel: {r: 11, hp: .35, spd: 190}, golem: {r: 24, hp: 1.5, spd: 150}, mage: {r: 10, hp: .25, spd: 150, rng: 340, rate: 1.1}, hound: {r: 9, hp: .2, spd: 300}, totem: {r: 12, hp: .3, spd: 0, rng: 470, rate: q.rate || .5}}[q.type];
    for (let i = 0; i < q.n; i++) {
      if (same.length + i >= cap) { const old = G.minions.find(m => m.type === q.type); if (old) G.minions.splice(G.minions.indexOf(old), 1); }
      const gol = q.type === 'golem', a = rnd(0, TAU), tp = q.type === 'totem' ? targetPoint(260) : {x: P.x + Math.cos(a) * 40, y: P.y + Math.sin(a) * 40};
      const hp = P.maxHp * T.hp * (1 + P.s.minHp / 100) + 40;
      const m = {type: q.type, x: tp.x, y: tp.y, r: T.r, hp, max: hp, coef: q.coef, life: q.dur, acd: 0, spd: T.spd, atk: 0, gol, rng: T.rng, rate: T.rate, el: q.el || 'shadow', sk: sk && sk.id};
      G.minions.push(m); burst(m.x, m.y, '#c58bff', 10, 100, .5, 3);
    }
    sfx('cast');
  },
  blink(q) {
    const t = targetPoint(q.dist);
    const ox = P.x, oy = P.y;
    explode(ox, oy, q.radius, q.coef, q.el); burst(ox, oy, q.col, 18, 180, .5, 3);
    P.x = t.x; P.y = t.y; resolveObs(P, P.r); P.x = clamp(P.x, WALL + 10, G.w - WALL - 10); P.y = clamp(P.y, WALL + 14, G.h - WALL - 10);
    if (G.tiles && !losClear(ox, oy, P.x, P.y)) { P.x = ox; P.y = oy; }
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
  let cdm = 1;
  for (const l of (MODS_BY[id] || [])) if (P.s.leg[l]) { SKMOD[l].fn(q); cdm *= SKMOD[l].cd; }
  if (KIND[sk.kind](q, sk, r) === false) return false;
  P.mana -= cost; P.castT = .3;
  if (!free) { P.cd[id] = P.cdMax[id] = Math.max(.3, sk.cd * cdm * (1 - P.s.cdr / 100)); }
  return true;
}
function playerBasic() {
  if (P.bcd > 0) return;
  const b = CLASSES[P.cls].basic;
  KIND[b.kind](b.p(), b, 1, true); P.castT = .2;
  P.bcd = b.cd / (1 + P.s.aspd / 100);
}
function playerDash() {
  if (P.dashCd > 0 || P.dash) return;
  let dx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), dy = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  if (TOUCH.mv && (TOUCH.mx || TOUCH.my)) { dx = TOUCH.mx; dy = TOUCH.my; }
  const a = dx || dy ? Math.atan2(dy, dx) : aimA();
  P.dash = {a, t: 0, dur: .17, dist: 230, q: {coef: 0, generic: true}, hit: new Set()};
  P.invT = Math.max(P.invT, .24); P.dashCd = P.cdMax.dash = Math.max(.8, 2.6 * (1 - P.s.cdr / 100));
  burst(P.x, P.y, '#fff', 8, 100, .3, 2.5); sfx('swing');
  if (P.s.leg.dashNova) { vfxRing(P.x, P.y, 130, '#ffe66b', .4, 7); for (const e of enemiesIn(P.x, P.y, 130)) strike(e, 1.5, 'lightning', {stun: [.6]}); shake(6); }
}

/* ---------------- telegraphs / enemy projectiles ---------------- */
function teleCirc(x, y, r, dur, fn, col) { if (netSim()) netFx('tc', {x, y, r, dur, col}); G.tele.push({k: 'c', x, y, r, t: 0, dur, fn, col: col || '#ff3030'}); }
function teleLine(x, y, a, len, w, dur, fn) { if (netSim()) netFx('tl', {x, y, a, len, w, dur}); G.tele.push({k: 'l', x, y, a, len, w, t: 0, dur, fn, col: '#ff3030'}); }
function blastP(x, y, r, dmg, src, col) {
  vfxRing(x, y, r, col || '#ff6040', .35, 6); shake(5);
  if (netSim()) { netFx('bl', {x, y, r, col}); for (const o of netRemotes()) if (dist(x, y, o.x, o.y) < r + o.r * .5) netHit(o, dmg, src); }
  if (dist(x, y, P.x, P.y) < r + P.r * .5) hurtPlayer(dmg, src);
  for (const m of G.minions) if (!m.ghost && dist(x, y, m.x, m.y) < r + m.r) m.hp -= dmg;
  sfx('boom');
}
function segDist(px, py, x, y, a, len) {
  const dx = Math.cos(a), dy = Math.sin(a);
  const t = clamp((px - x) * dx + (py - y) * dy, 0, len);
  return dist(px, py, x + dx * t, y + dy * t);
}
function eshot(x, y, a, spd, dmg, r, col, o = {}) {
  if (netSim()) netFx('es', {x, y, a, spd, r, col, hom: o.hom || 0, life: o.life || 6});
  G.eprojs.push(Object.assign({x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r, dmg, life: 6, col, spd}, o));
}
function hitTarget(e, t, dmg) {
  if (t.remote) { netHit(t, dmg, e); return; }
  if (t === P) { hurtPlayer(dmg, e); if (e.aff.includes('vampiric')) e.hp = Math.min(e.max, e.hp + dmg * .5); }
  else t.hp -= dmg;
}

/* ---------------- movement helpers ---------------- */
function resolveObs(o, r) {
  if (G.tiles) { resolveTiles(o, r * .85); o.x = clamp(o.x, r, G.w - r); o.y = clamp(o.y, r, G.h - r); return; }
  for (const ob of G.obs) {
    const d = dist(o.x, o.y, ob.x, ob.y), m = ob.r + r;
    if (d < m) { const a = d < .01 ? 0 : Math.atan2(o.y - ob.y, o.x - ob.x); o.x = ob.x + Math.cos(a) * (m + .5); o.y = ob.y + Math.sin(a) * (m + .5); }
  }
  o.x = clamp(o.x, WALL + r * .5, G.w - WALL - r * .5); o.y = clamp(o.y, WALL + r * .9, G.h - WALL - r * .5);
}
function moveTo(e, tx, ty, sp, dt) {
  let a = angTo(e.x, e.y, tx, ty);
  if (G.tiles && !losClear(e.x, e.y, tx, ty)) { const n = flowNext(e); if (n) a = angTo(e.x, e.y, n.x, n.y); }
  e.face = a;
  e.x += Math.cos(a) * sp * dt; e.y += Math.sin(a) * sp * dt;
  if (G.tiles) resolveObs(e, e.r);
}

/* ---------------- enemy AI ---------------- */
function findTarget(e) {
  let best = nearT(e.x, e.y), bd = dist(e.x, e.y, best.x, best.y);
  for (const m of G.minions) { if (m.ghost) continue; const d = dist(e.x, e.y, m.x, m.y); if (d < bd * .75 || d < 110) { if (d < bd + 60) { best = m; bd = d; } } }
  return best;
}
function tickStatus(e, dt) {
  if (e.rxT > 0) e.rxT -= dt;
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
  if (e.kx || e.ky) { e.x += e.kx * dt; e.y += e.ky * dt; const dc = Math.pow(.0008, dt); e.kx *= dc; e.ky *= dc; if (Math.abs(e.kx) + Math.abs(e.ky) < 8) e.kx = e.ky = 0; pushOut(e); }
  if (e.puppet) { puppetTick(e, dt); return; }
  if (e.dummy) { e.hp = e.max; e.st = {}; e.kx = e.ky = 0; return; }
  tickStatus(e, dt);
  if (e.dead) return;
  if (e.boss) {
    if (e.sleep) { if (nearD(e.x, e.y) < 780) { e.sleep = false; G.bossE = e; banner('⚠ ' + e.name, G.bossDef.th, true); sfx('boss'); shake(10); netFx('ban', {a: '⚠ ' + e.name, b: G.bossDef.th}); } else return; }
    else if (G.tiles && nearD(e.x, e.y) > 1600) { e.sleep = true; e.hp = e.max; e.x = e.home.x; e.y = e.home.y; e.ph = 1; e.dash = null; e.spiral = null; G.bossE = null; G.eprojs.length = 0; toast('บอสกลับไปหลับใหม่…', '#aaa'); return; }
    bossAI(e, dt); return;
  }
  if (G.tiles && e.aggro && !e.gob && nearD(e.x, e.y) > 1000) e.aggro = false;
  if (e.ai === 'goblin') { goblinAI(e, dt); return; }
  if (e.st.stun) return;
  const sp = e.spd * (e.st.chill ? .55 : 1) * (e.st.blind ? .75 : 1);
  const dP = nearD(e.x, e.y);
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
    e.ph = ph; banner('ขั้นที่ ' + ph, e.name, true); netFx('ban', {a: 'ขั้นที่ ' + ph, b: e.name}); shake(14); sfx('boom');
    e.busy = 1.2; e.cdA = 1.5; teleCirc(e.x, e.y, 240, 1.0, () => blastP(e.x, e.y, 240, e.dmg * 1.5, e, '#ff6040'));
  }
  if (e.dash) {
    e.dash.t -= dt; e.x += e.dash.vx * dt; e.y += e.dash.vy * dt; pushOut(e);
    if (!e.dash.hit) for (const t of allT()) if (dist(e.x, e.y, t.x, t.y) < e.r + t.r + 8) { e.dash.hit = true; hitTarget(e, t, e.dmg * 2); break; }
    if (e.dash.t <= 0) e.dash = null;
  }
  if (e.spiral) {
    const sp = e.spiral; sp.t -= dt; sp.tk -= dt;
    if (sp.tk <= 0) { sp.tk = sp.rate; sp.a += .23; for (let i = 0; i < sp.arms; i++) eshot(e.x, e.y, sp.a + i * TAU / sp.arms, 210, e.dmg * .7, 8, '#ff8a40'); }
    if (sp.t <= 0) e.spiral = null;
  }
  const tp = nearT(e.x, e.y);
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
      if (a === 'slam2') later(.8, () => { if (e.dead) return; const x = nearT(e.x, e.y).x, y = nearT(e.x, e.y).y; teleCirc(x, y, 120, .8, () => blastP(x, y, 120, d * 2, e, '#e5dcc0')); });
      break; }
    case 'charge': {
      e.busy = 1.6; const ang = angTo(ex, ey, nearT(e.x, e.y).x, nearT(e.x, e.y).y), len = 560;
      teleLine(ex, ey, ang, len, 80, .85, () => { e.dash = {vx: Math.cos(ang) * len / .32, vy: Math.sin(ang) * len / .32, t: .32, hit: false}; });
      break; }
    case 'summon': case 'hexers': case 'imps': {
      e.busy = 1.2; const type = a === 'summon' ? 'husk' : a === 'imps' ? 'imp' : 'hexer', n = a === 'imps' ? 4 : 3 + (a === 'summon' ? ph : 0);
      for (let i = 0; i < n; i++) { const an = i / n * TAU, m = mkEnemy(type, ex + Math.cos(an) * 90, ey + Math.sin(an) * 90, {add: true, aggro: true}); pushOut(m); G.enemies.push(m); burst(m.x, m.y, e.col, 10, 120, .5, 3); }
      sfx('cast'); break; }
    case 'spiral': e.busy = 4; e.spiral = {t: 3.6, tk: 0, a: rnd(0, TAU), arms: ph === 3 ? 3 : 2, rate: .08}; break;
    case 'meteors': {
      e.busy = 2.4; const n = 5 + ph * 2;
      for (let i = 0; i < n; i++) later(i * .22, () => { if (e.dead) return; const an = rnd(0, TAU), dd = i === 0 ? 0 : rnd(60, 320), x = clamp(nearT(e.x, e.y).x + Math.cos(an) * dd, 60, G.w - 60), y = clamp(nearT(e.x, e.y).y + Math.sin(an) * dd, 60, G.h - 60); teleCirc(x, y, 92, 1.1, () => blastP(x, y, 92, d * 2.1, e, '#ff7a3d'), '#ff6a20'); });
      break; }
    case 'ring': {
      e.busy = 2.2;
      for (let w = 0; w < 2; w++) later(w * .9, () => { if (e.dead) return; const n = 28, gap = angTo(e.x, e.y, nearT(e.x, e.y).x, nearT(e.x, e.y).y) + (w ? rnd(-1, 1) : 0); for (let i = 0; i < n; i++) { const an = i / n * TAU; if (Math.abs(angDiff(an, gap)) < .3) continue; eshot(e.x, e.y, an, 190, d * .75, 8, '#ff8a40'); } });
      break; }
    case 'blink': {
      e.busy = 1.9; e.alpha = 0; burst(ex, ey, e.col, 20, 160, .5, 3);
      later(.55, () => { if (e.dead) return; const an = rnd(0, TAU); e.x = clamp(nearT(e.x, e.y).x + Math.cos(an) * 240, 80, G.w - 80); e.y = clamp(nearT(e.x, e.y).y + Math.sin(an) * 240, 80, G.h - 80); e.alpha = 1; burst(e.x, e.y, e.col, 20, 160, .5, 3); });
      later(.75, () => { if (e.dead) return; const n = ph === 1 ? 14 : 20; for (let i = 0; i < n; i++) eshot(e.x, e.y, i / n * TAU, 220, d * .75, 8, '#b070ff'); const a0 = angTo(e.x, e.y, nearT(e.x, e.y).x, nearT(e.x, e.y).y); for (let i = -1; i <= 1; i++) eshot(e.x, e.y, a0 + i * .12, 300, d * .8, 9, '#e0b0ff'); });
      break; }
    case 'orbs': {
      e.busy = 1.4; const n = 3 + ph;
      for (let i = 0; i < n; i++) eshot(e.x, e.y, i / n * TAU, 130, d * .9, 13, '#d090ff', {hom: 1.5, life: 7});
      break; }
    case 'beams': {
      e.busy = 5.6; const n = ph === 1 ? 2 : ph === 2 ? 3 : 4, a0 = angTo(e.x, e.y, nearT(e.x, e.y).x, nearT(e.x, e.y).y), dir = Math.random() < .5 ? 1 : -1;
      for (let i = 0; i < n; i++) { const bm = {x: e.x, y: e.y, a: a0 + i * TAU / n, w: 46, len: 1100, t: 0, warm: 1.2, dur: 4.6, om: dir * (.5 + .08 * ph), dmg: d * 1.0, tk: 0, src: e}; G.beams.push(bm); netFx('bm', {x: bm.x, y: bm.y, a: bm.a, w: bm.w, len: bm.len, warm: bm.warm, dur: bm.dur, om: bm.om, src: e.id}); }
      break; }
  }
}

/* ---------------- minions ---------------- */
function updateMinion(m, dt) {
  const ox = m.x; updateMinion0(m, dt); if (Math.abs(m.x - ox) > .3) m.face = m.x > ox ? 1 : -1;
}
function updateMinion0(m, dt) {
  m.life -= dt;
  if (m.ghost) {            // another player's minion: purely visual, follows its owner
    if (m.life <= 0) { m.dead = true; burst(m.x, m.y, '#c58bff', 8, 100, .4, 3); return; }
    const o = NET.others.get(m.ghost); if (!o) { m.dead = true; return; }
    const tx = o.tx + (m.wx || 0), ty = o.ty + (m.wy || 0), d = dist(m.x, m.y, tx, ty);
    if (m.spd > 0 && d > 50) { const a = angTo(m.x, m.y, tx, ty), sp = m.spd * (d > 300 ? 1.6 : 1) * dt; m.x += Math.cos(a) * Math.min(sp, d); m.y += Math.sin(a) * Math.min(sp, d); }
    if (d > 700) { m.x = tx; m.y = ty; }
    return;
  }
  if (m.life <= 0 || m.hp <= 0) { m.dead = true; burst(m.x, m.y, '#c58bff', 8, 100, .4, 3); return; }
  let best = null, bd = m.rng || 420;
  for (const e of G.enemies) if (e.hp > 0) { const d = dist(m.x, m.y, e.x, e.y); if (d < bd) { bd = d; best = e; } }
  m.acd -= dt;
  const s = P.s, dmg = () => s.wdmg * m.coef * (1 + (s.minDmg + s.dmgPct * .5) / 100) * (1 + (s.elem[m.el] || 0) / 100);
  if (m.rng) {            // ranged minions: totem (stationary) / skeletal mage
    if (best && m.acd <= 0) { m.acd = m.rate; vfxBolt(m.x, m.y - 12, best.x, best.y, ELEM[m.el] ? ELEM[m.el].c : '#c58bff', .14); hurtEnemy(best, dmg(), false, m.el, {}); }
    if (m.spd > 0) {
      const d = dist(m.x, m.y, P.x, P.y);
      if (best && bd < 160) { const a = angTo(best.x, best.y, m.x, m.y); m.x += Math.cos(a) * m.spd * dt; m.y += Math.sin(a) * m.spd * dt; }
      else if (!best && d > 90) moveTo(m, P.x, P.y, m.spd * (d > 300 ? 1.6 : 1), dt);
      if (d > 700) { m.x = P.x; m.y = P.y; }
      resolveObs(m, m.r);
    }
    return;
  }
  if (best) {
    const reach = m.r + best.r + 10;
    if (bd > reach * .9) moveTo(m, best.x, best.y, m.spd, dt);
    else if (m.acd <= 0) {
      m.acd = m.gol ? 1.0 : m.type === 'hound' ? .5 : .8;
      const d = dmg();
      hurtEnemy(best, d, false, m.el, {}); if (m.gol) explode(best.x, best.y, 60, 0, 'shadow');
      for (const e of enemiesIn(best.x, best.y, m.gol ? 70 : 0)) if (e !== best) hurtEnemy(e, d * .5, false, m.el, {});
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
  refreshT();
  G.t += dt; G.fade = Math.max(0, G.fade - dt * 2); G.flash = Math.max(0, (G.flash || 0) - dt * 1.6);
  touchUpdate();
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
  if (TOUCH.mv && (TOUCH.mx || TOUCH.my)) { ix = TOUCH.mx; iy = TOUCH.my; }
  if (ix || iy) { const l = Math.hypot(ix, iy); if (l > 1 || !TOUCH.mv) { ix /= l; iy /= l; } }
  if (P.dash) {
    const d = P.dash; d.t += dt; const step = d.dist / d.dur * dt;
    P.x += Math.cos(d.a) * step; P.y += Math.sin(d.a) * step; resolveObs(P, P.r);
    if (!d.q.generic && d.q.coef > 0) for (const e of G.enemies) if (e.hp > 0 && !d.hit.has(e) && dist(P.x, P.y, e.x, e.y) < d.q.radius + e.r) { d.hit.add(e); strike(e, d.q.coef, d.q.el, d.q.st, {knock: 60}); }
    if (G.parts.length < 600) burst(P.x, P.y, '#fff', 1, 40, .25, 3);
    if (d.t >= d.dur) { if (d.land) { const L = d.land; vfxRing(P.x, P.y, L.radius * areaMul(), L.col || '#fff', .4, 8); shake(9); sfx('boom'); for (const e of enemiesIn(P.x, P.y, L.radius * areaMul())) strike(e, L.coef, L.el || 'phys', L.st, {knock: 80}); } P.dash = null; }
  } else {
    const sp = s.speed * (P.spin ? .8 : 1);
    P.vx += (ix * sp - P.vx) * Math.min(1, dt * 14); P.vy += (iy * sp - P.vy) * Math.min(1, dt * 14);
    P.x += P.vx * dt; P.y += P.vy * dt; resolveObs(P, P.r);
  }
  if (G.tiles) updateFlow();
  P.face = aimA();
  if (P.spin) {
    const sp = P.spin; sp.t -= dt; sp.tk -= dt; sp.ang += dt * 16;
    if (sp.tk <= 0) { sp.tk = sp.q.tick; const rad = sp.q.radius * areaMul(); for (const e of enemiesIn(P.x, P.y, rad)) strike(e, sp.q.coef, sp.q.el, sp.q.st, {crit: sp.q.crit}); sfx('swing'); }
    if (sp.t <= 0) P.spin = null;
  }
  if (mode === 'play' && !panel) {
    if (mouse.l) playerBasic();
    if (mouse.r) castSlot(0);
    for (let i = 1; i < 10; i++) if (keys[SLOT_KEYS[i]]) castSlot(i);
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
      if (q.pull) for (const e of enemiesIn(z.x, z.y, z.r)) if (!e.boss) { const a = angTo(e.x, e.y, z.x, z.y), f = q.pull * 7; e.kx = (e.kx || 0) + Math.cos(a) * f; e.ky = (e.ky || 0) + Math.sin(a) * f; }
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
    if (p.homing) {
      let nb = null, nd = 420; for (const e of G.enemies) if (e.hp > 0 && !p.hit.has(e)) { const d = dist(p.x, p.y, e.x, e.y); if (d < nd) { nd = d; nb = e; } }
      if (nb) { const sp = Math.hypot(p.vx, p.vy), cur = Math.atan2(p.vy, p.vx), df = clamp(angDiff(angTo(p.x, p.y, nb.x, nb.y), cur), -p.homing * dt, p.homing * dt); p.vx = Math.cos(cur + df) * sp; p.vy = Math.sin(cur + df) * sp; p.a = cur + df; }
    }
    p.age += dt;
    if (p.ret && p.age > p.life0 * .45) {
      if (!p.rt) { p.rt = 1; p.hit.clear(); p.pierce = 99; p.life = Math.max(p.life, .9); }
      const sp = Math.hypot(p.vx, p.vy) || 600, a = angTo(p.x, p.y, P.x, P.y); p.vx = Math.cos(a) * sp * 1.1; p.vy = Math.sin(a) * sp * 1.1; p.a = a;
      if (dist(p.x, p.y, P.x, P.y) < 22) p.life = 0;
    }
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.pulse) { p.pt += dt; if (p.pt >= p.pulse.every) { p.pt = 0; const rad = p.pulse.radius * areaMul(); vfxRing(p.x, p.y, rad, p.col, .25, 3); for (const e of enemiesIn(p.x, p.y, rad)) strike(e, p.pulse.coef, p.el, p.st, {noProc: true}); } }
    let dead = p.life <= 0 || p.x < 0 || p.y < 0 || p.x > G.w || p.y > G.h || (G.tiles && shotBlockedXY(p.x, p.y));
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
    if (dead) {
      if (p.split && !p.child && !p.ret) { for (let k = 0; k < p.split; k++) { const an = k / p.split * TAU; spawnProj(p.x, p.y, an, {speed: 520, r: 5, coef: p.coef * .55, el: p.el, st: p.st, pierce: 0, life: .45, col: p.col}, {child: true}); } explode(p.x, p.y, 60, p.coef * .3, p.el, {noProc: true}); }
      G.projs.splice(i, 1);
    }
  }
  // enemy projectiles
  for (let i = G.eprojs.length - 1; i >= 0; i--) {
    const p = G.eprojs[i];
    const ht = p.vis ? P : nearT(p.x, p.y);
    if (p.hom) { const cur = Math.atan2(p.vy, p.vx), want = angTo(p.x, p.y, ht.x, ht.y), df = clamp(angDiff(want, cur), -p.hom * dt, p.hom * dt); p.vx = Math.cos(cur + df) * p.spd; p.vy = Math.sin(cur + df) * p.spd; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.life <= 0 || p.x < -20 || p.y < -20 || p.x > G.w + 20 || p.y > G.h + 20 || (G.tiles && shotBlockedXY(p.x, p.y))) { G.eprojs.splice(i, 1); continue; }
    if (p.vis) continue;                                  // visual copy of a host-owned shot: the host decides who it hits
    if (dist(p.x, p.y, P.x, P.y) < p.r + P.r * .7) { hurtPlayer(p.dmg, null); G.eprojs.splice(i, 1); continue; }
    if (netSim()) for (const o of netRemotes()) if (dist(p.x, p.y, o.x, o.y) < p.r + o.r * .7) { netHit(o, p.dmg, null); G.eprojs.splice(i, 1); break; }
  }
  // telegraphs
  for (let i = G.tele.length - 1; i >= 0; i--) {
    const t = G.tele[i]; t.t += dt; if (t.follow) { t.x = t.follow.x; t.y = t.follow.y; if (t.follow.dead) { G.tele.splice(i, 1); continue; } }
    if (t.t >= t.dur) { G.tele.splice(i, 1); t.fn(); }
  }
  // beams
  for (let i = G.beams.length - 1; i >= 0; i--) {
    const b = G.beams[i]; b.t += dt;
    if (!b.src || b.src.dead) { G.beams.splice(i, 1); continue; }
    b.x = b.src.x; b.y = b.src.y;
    if (b.t > b.warm) {
      b.a += b.om * dt; b.tk -= dt;
      if (b.tk <= 0) {
        b.tk = .2;
        if (!b.ghost) {
          if (segDist(P.x, P.y, b.x, b.y, b.a, b.len) < b.w / 2 + P.r * .6) hurtPlayer(b.dmg * .5, null);
          if (netSim()) for (const o of netRemotes()) if (segDist(o.x, o.y, b.x, b.y, b.a, b.len) < b.w / 2 + o.r * .6) netHit(o, b.dmg * .5, null);
        }
      }
    } else b.a += 0;
    if (b.t >= b.dur) G.beams.splice(i, 1);
  }
  // enemies / minions
  if (G.tiles) { for (const e of G.enemies) { if (!e.boss && !e.puppet && !nearBox(e, 1500, 1300)) continue; updateEnemy(e, dt); } }
  else for (const e of G.enemies) updateEnemy(e, dt);
  for (const m of G.minions) updateMinion(m, dt);
  G.minions = G.minions.filter(m => !m.dead);
  // separation
  const en = G.enemies, sep = G.tiles ? en.filter(e => !e.puppet && nearBox(e, 1100, 900)) : en;
  for (let i = 0; i < sep.length; i++) {
    const a = sep[i]; if (a.dead || a.boss || a.dummy) continue;
    for (let j = i + 1; j < sep.length; j++) {
      const b = sep[j]; if (b.dead || b.boss || b.dummy) continue;
      const dx = b.x - a.x, dy = b.y - a.y, m = a.r + b.r;
      if (Math.abs(dx) < m && Math.abs(dy) < m) { const d = Math.hypot(dx, dy) || .01; if (d < m) { const pu = (m - d) * .5 / d; a.x -= dx * pu; a.y -= dy * pu; b.x += dx * pu; b.y += dy * pu; } }
    }
    resolveObs(a, a.r);
  }
  for (const e of en) if (e.boss) resolveObs(e, e.r * .6);
  G.enemies = en.filter(e => { if (e.dead && G.emap) G.emap.delete(e.id); return !e.dead; });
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
      if (d.item.rar >= 2) toast(`${d.item.icon} ${d.item.name}`, itemCol(d.item));
      if (d.item.rar === 3) { banner('✨ ' + d.item.name, 'ไอเทมระดับตำนาน!', true); shake(8); G.flash = .3; }
      refreshPanel();
    }
  }
  for (const pr of G.props) if (!pr.used && dist(P.x, P.y, pr.x, pr.y) < pr.r + P.r) activateProp(pr);
  riftTick(dt);
  if (G.tiles) { worldTick(dt); if (padTick()) return; }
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
const SLOT_KEYS = [null, 'KeyQ', 'KeyE', 'KeyR', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];
function castSlot(i) { const id = P.slots[i]; if (id) castSkill(id); }

const mmc = document.getElementById('mm'), mmx = mmc.getContext('2d');
function drawTileMinimap() {
  const w = mmc.width, h = mmc.height, Z = 2, vw = w / Z, vh = h / Z, tx = P.x / TS, ty = P.y / TS;
  const x0 = clamp(Math.round(tx - vw / 2), 0, Math.max(0, G.TW - vw)), y0 = clamp(Math.round(ty - vh / 2), 0, Math.max(0, G.TH - vh));
  mmx.clearRect(0, 0, w, h); mmx.fillStyle = '#05050a'; mmx.fillRect(0, 0, w, h); mmx.imageSmoothingEnabled = false;
  mmx.drawImage(G.mini, x0, y0, Math.min(vw, G.TW), Math.min(vh, G.TH), 0, 0, Math.min(vw, G.TW) * Z, Math.min(vh, G.TH) * Z);
  const mx = x => (x / TS - x0) * Z, my = y => (y / TS - y0) * Z;
  for (const e of G.enemies) { if (e.dummy) continue; const X = mx(e.x), Y = my(e.y); if (X < 0 || Y < 0 || X > w || Y > h) continue; mmx.fillStyle = e.gob ? '#ffd34d' : e.boss ? '#ff40ff' : e.champ ? '#ffb030' : '#e04040'; const s = e.boss ? 6 : e.champ ? 4 : 2; mmx.fillRect(X - s / 2, Y - s / 2, s, s); }
  for (const pr of G.props) { mmx.fillStyle = pr.used ? '#555' : pr.k === 'chest' ? '#e08a40' : SHRINES[pr.type].col; mmx.fillRect(mx(pr.x) - 2, my(pr.y) - 2, 4, 4); }
  if (NET.on) for (const o of NET.others.values()) { mmx.fillStyle = '#6fd0ff'; mmx.fillRect(mx(o.x) - 2, my(o.y) - 2, 4, 4); }
  for (const pd of (G.pads || [])) { mmx.fillStyle = pd.col; mmx.beginPath(); mmx.arc(mx(pd.x), my(pd.y), 3.5, 0, TAU); mmx.fill(); }
  mmx.fillStyle = '#5aff8a'; mmx.fillRect(mx(P.x) - 2, my(P.y) - 2, 5, 5);
  mmx.strokeStyle = 'rgba(255,255,255,.25)'; mmx.strokeRect(.5, .5, w - 1, h - 1);
}
function drawMinimap() {
  if (G.tiles) { drawTileMinimap(); return; }
  const w = mmc.width, h = mmc.height, sx = w / G.w, sy = h / G.h;
  mmx.clearRect(0, 0, w, h); mmx.fillStyle = 'rgba(8,8,14,.8)'; mmx.fillRect(0, 0, w, h);
  mmx.fillStyle = 'rgba(255,255,255,.12)'; for (const o of G.obs) { mmx.beginPath(); mmx.arc(o.x * sx, o.y * sy, Math.max(1.5, o.r * sx), 0, TAU); mmx.fill(); }
  for (const e of G.enemies) { mmx.fillStyle = e.gob ? '#ffd34d' : e.boss ? '#ff40ff' : e.champ ? '#ffb030' : '#e04040'; const s = e.boss ? 5 : e.champ ? 3 : 2; mmx.fillRect(e.x * sx - s / 2, e.y * sy - s / 2, s, s); }
  for (const pr of G.props) { mmx.fillStyle = pr.used ? '#555' : pr.k === 'chest' ? '#e08a40' : SHRINES[pr.type].col; mmx.fillRect(pr.x * sx - 2, pr.y * sy - 2, 4, 4); }
  if (G.portal) { mmx.fillStyle = '#7ae6ff'; mmx.beginPath(); mmx.arc(G.portal.x * sx, G.portal.y * sy, 4, 0, TAU); mmx.fill(); }
  mmx.fillStyle = '#5aff8a'; mmx.fillRect(P.x * sx - 2, P.y * sy - 2, 4, 4);
  mmx.strokeStyle = 'rgba(255,255,255,.25)'; mmx.strokeRect(.5, .5, w - 1, h - 1);
}

/* ---------------- loop ---------------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (G && P) {
    if (mode === 'play' && (!panel || ((netSim() || NET.guest) && NET.others.size > 0))) { if (G.hitstop > 0) G.hitstop -= dt; else update(dt); }
    else if (mode === 'dead') { G.t += dt; for (let i = G.parts.length - 1; i >= 0; i--) { const p = G.parts[i]; p.life -= dt; if (p.life <= 0) G.parts.splice(i, 1); } }
    render(); updateHUD();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setInterval(() => { if (mode === 'play') saveGame(); }, 20000);
addEventListener('beforeunload', saveGame);
