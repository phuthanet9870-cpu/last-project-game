'use strict';
/* ============================================================
   RIFTBOUND — world layer: bunker hub + 25 farming maps
   (enter / leave maps, spawn groups with respawn, field bosses,
    pads & portals, map events). Loaded after game.js.
   ============================================================ */
const MAPCACHE = {};
let HUBDATA = null;
const tc = t => t * TS + TS / 2;

function getMapData(id) {
  if (!MAPCACHE[id]) {
    const def = MAPS[id - 1], M = buildMapData(def);
    M.plan = planSpawns(M, def); MAPCACHE[id] = M;
  }
  return MAPCACHE[id];
}
function baseG(o) {
  return Object.assign({enemies: [], projs: [], eprojs: [], zones: [], tele: [], beams: [], vfx: [], parts: [], texts: [], drops: [], minions: [], obs: [], timers: [], corpses: [],
    t: 0, eid: 0, emap: new Map(), killed: 0, total: 0, portal: null, bossE: null, bg: null, portalOpen: false, fade: 1, nextPack: 1, bossDone: false, hitstop: 0, flash: 0, tor: P.tor || 0, rift: null, props: [], boss: false,
    groups: null, pads: null, padIn: null, mapBoss: null, dmgLog: [], dps: 0, tick: 0, impT: 90}, o);
}
function setTiles(g, t, W, H, reg, seed, key) {
  g.tiles = t; g.TW = W; g.TH = H; g.w = W * TS; g.h = H * TS; g.regionId = reg; g.pal = REGIONS[reg]; g.mapSeed = seed; g.mapKey = key;
  g.flowStamp = new Int32Array(W * H); g.flowDist = new Int16Array(W * H); g.flowQ = new Int32Array(W * H); g.flowId = 0; g.flowT = -1;
}
function enterCommon() {
  P.buffs = []; recalc(); P.hp = Math.max(P.hp, P.maxHp * .6); P.mana = P.maxMana; P.cd = {}; P.vx = P.vy = 0; P.dash = null; P.spin = null; P.invT = 1.5; mode = 'play'; closePanel(); hideDeath();
}
function placePlayer(tx, ty) { P.x = tc(tx); P.y = tc(ty); cam.x = P.x; cam.y = P.y; }

/* ---------- where am I / where to go ---------- */
function whereNow() { if (G.rift) return G.rift.ret; if (G.hub) return 'hub'; if (G.map) return 'm' + G.map.id; return G.floor; }
function goWhere(r) { if (r === 'hub') startHub(); else if (typeof r === 'string' && r[0] === 'm') startMap(+r.slice(1)); else startFloor(r); }

/* ---------- bunker hub ---------- */
function startHub() {
  const H_ = HUBDATA || (HUBDATA = buildHub());
  enterCommon(); P.hp = P.maxHp;
  G = baseG({floor: 1, hub: true, map: null, zone: {n: 'Bunker', th: 'บังเกอร์ศูนย์รวม', acc: '#9fb4d0', bg: '#14171d', tile: '#262b34', mob: ['husk'], mi: 0}});
  setTiles(G, H_.t, H_.W, H_.H, 'bunker', 77, 'hub');
  G.mini = buildTileMini();
  G.pads = H_.pads.map(p => Object.assign({}, p, {x: tc(p.tx), y: tc(p.ty), r: 46}));
  placePlayer(H_.start.x, H_.start.y);
  const d = mkEnemy('husk', tc(H_.dummy.x), tc(H_.dummy.y), {});
  Object.assign(d, {dummy: true, ai: 'none', name: 'หุ่นซ้อม', max: 1e12, hp: 1e12, r: 20, dmg: 0, xp: 0, col: '#c0a060'});
  G.enemies.push(d);
  saveGame(); netJoin('hub');
  banner('🛡 บังเกอร์', 'พื้นที่ปลอดภัย · เหยียบแท่นเพื่อใช้งาน', false);
  sfx('portal');
}

/* ---------- farming maps ---------- */
function mapPads(M, def) {
  const {t, W, H, dist: d, start, end} = M, cand = [];
  for (let y = start.y - 15; y <= start.y + 15; y++) for (let x = start.x - 15; x <= start.x + 15; x++) {
    if (x < 4 || y < 4 || x >= W - 4 || y >= H - 4) continue;
    const dd = d[y * W + x]; if (dd >= 5 && dd <= 15 && t[y * W + x] === 0 && clearAt(t, W, H, x, y, 1)) cand.push({x, y, dd});
  }
  const pk = (want, not) => { let b = null, bs = 1e9; for (const c of cand) { if (not && Math.hypot(c.x - not.x, c.y - not.y) < 5) continue; const s = Math.abs(c.dd - want); if (s < bs) { bs = s; b = c; } } return b || {x: start.x + 3, y: start.y}; };
  const hp = pk(6), pp = pk(11, hp), id = def.id, out = [];
  out.push({k: 'hub', tx: hp.x, ty: hp.y, n: '🛡 กลับบังเกอร์', col: '#7ae6ff'});
  out.push({k: 'prev', tx: pp.x, ty: pp.y, n: id > 1 ? '◀ ' + MAPS[id - 2].th : '◀ บังเกอร์', col: '#ffb060'});
  out.push(id < 25 ? {k: 'next', tx: end.x, ty: end.y, n: MAPS[id].th + ' ▶', col: '#7aff9a'} : {k: 'hub', tx: end.x, ty: end.y, n: '🛡 กลับบังเกอร์', col: '#7ae6ff'});
  return out;
}
function startMap(id) {
  id = clamp(id | 0, 1, 25);
  const def = MAPS[id - 1], M = getMapData(id), R = REGIONS[def.region], f = mapLv(def);
  enterCommon();
  G = baseG({floor: f, hub: false, map: def, mapData: M, zone: {n: def.n, th: def.th, acc: R.acc, bg: R.bg, tile: R.tile, mob: def.mobs, mi: REGION_ORDER.indexOf(def.region)}});
  setTiles(G, M.t, M.W, M.H, def.region, def.seed, 'm' + id);
  M.mini = M.mini || buildTileMini(); G.mini = M.mini;
  G.pads = mapPads(M, def).map(p => Object.assign({}, p, {x: tc(p.tx), y: tc(p.ty), r: 44}));
  placePlayer(M.start.x, M.start.y);
  P.lastMap = id;
  // monster groups
  G.groups = M.plan.groups.map((g, i) => ({x: tc(g.tx), y: tc(g.ty), pid: i + 1, mem: [], t: 0}));
  // events (shrines / chests respawn, imps appear now and then)
  const kinds = Object.keys(SHRINES);
  M.plan.pts.forEach((p, i) => {
    if (i % 3 === 2) G.props.push({k: 'chest', x: tc(p.tx), y: tc(p.ty), r: 26, used: false});
    else G.props.push({k: 'shrine', type: kinds[(i + id) % kinds.length], x: tc(p.tx), y: tc(p.ty), r: 30, used: false});
  });
  if (NET.on && NET.tok) G.hostPending = Date.now(); else hostSpawnWorld();     // online: wait for the server to say who simulates the world
  recalc(); saveGame(); netJoin('m' + id);
  const tt = G.tor ? ` · Torment ${G.tor}` : '';
  banner(`${def.id}. ${def.n}`, `${R.th} · แนะนำ Lv.${f}${def.boss ? ' · มีบอสประจำแมพ' : ''}${tt}`, !!def.boss);
  sfx('portal');
}
function hostSpawnWorld() {
  G.hostPending = 0; G.guest = false;
  for (const g of G.groups) spawnGroup(g);
  if (G.map.boss) spawnMapBoss();
}
function spawnGroup(g) {
  const pool = G.map.mobs, main = pick(pool), sp = ET[main].spr || main;
  const size = sp === 'imp' ? ri(2, 4) : sp === 'brute' ? 1 : ri(1, 3);
  g.mem = [];
  for (let k = 0; k < size; k++) {
    const type = Math.random() < .25 ? pick(pool) : main;
    let x = g.x, y = g.y;
    for (let t = 0; t < 8; t++) { const xx = g.x + rnd(-150, 150), yy = g.y + rnd(-150, 150); if (!solidAtXY(xx, yy)) { x = xx; y = yy; break; } }
    const e = mkEnemy(type, x, y, {pack: g.pid}); e.grp = g; pushOut(e); G.enemies.push(e); g.mem.push(e);
  }
  if (Math.random() < Math.min(.6, .14 + .03 * (G.tor || 0))) {
    const nAff = (G.floor < 8 && (G.tor || 0) < 5) ? 1 : 2, aff = [];
    while (aff.length < nAff) { const a = pick(Object.keys(EAFFIX)); if (!aff.includes(a)) aff.push(a); }
    const type = pick(pool.filter(m => (ET[m].spr || m) !== 'imp'));
    const e = mkEnemy(type, g.x, g.y, {pack: g.pid, champ: true, aff}); e.grp = g; pushOut(e); G.enemies.push(e); g.mem.push(e);
  }
}
function spawnMapBoss() {
  const def = G.map, M = G.mapData, two = def.boss === 'hollow2', bd = BOSSES.find(b => b.id === (two ? 'hollow' : def.boss));
  G.bossDef = bd;
  const e = mkEnemy('husk', tc(M.center.x), tc(M.center.y), {aggro: true});
  Object.assign(e, {boss: true, bid: bd.id, name: two ? 'The Hollow King — True Form' : bd.n, r: bd.r, col: bd.col, ai: 'boss', cdA: 2.5, busy: 0, ph: 1, alpha: 1, aggroR: 99999, xp: 60, sleep: true, home: {x: e.x, y: e.y}});
  e.max = e.hp = hpBase(G.floor) * bd.hpm * (two ? 1.5 : 1); e.dmg = dmgBase(G.floor) * bd.dmg * (two ? 1.15 : 1); e.spd = bd.spd * (two ? 1.1 : 1);
  G.enemies.push(e); G.mapBoss = {e, t: 0};
}
function spawnMapImp() {
  const gs = G.groups.filter(g => nearD(g.x, g.y) > 700); if (!gs.length) return;
  const g = pick(gs), e = mkEnemy('imp', g.x, g.y, {aggro: true, add: true});
  Object.assign(e, {gob: true, ai: 'goblin', name: 'Treasure Imp', dmg: 0, spd: 150, r: 11, gt: 0, gs: 1, col: '#ffd34d', spr: 'imp', eacc: null});
  e.max = e.hp = hpBase(G.floor) * 3.2; G.enemies.push(e);
  toast('💰 Treasure Imp ปรากฏในแมพ! จับให้ได้ก่อนมันหนี', '#ffd34d');
}

/* ---------- pads / portals ---------- */
function usePad(p) {
  switch (p.k) {
    case 'warp': openPanel('warp'); return false;
    case 'heal': P.hp = P.maxHp; P.mana = P.maxMana; P.potions = 3; P.buffs = []; recalc(); toast('💚 ฟื้นฟู HP / มานา / ยา เต็มแล้ว', '#5aff8a'); vfxRing(p.x, p.y, 110, '#5aff8a', .6, 6); healFx(P.x, P.y); healFx(p.x, p.y); burst(p.x, p.y, '#5aff8a', 20, 160, .7, 3); sfx('level'); return false;
    case 'smith': openPanel('inv'); return false;
    case 'skill': openPanel('skills'); return false;
    case 'rift': openPanel('pause'); return false;
    case 'descent': closePanel(); startFloor(P.cp || 1); return true;
    case 'hub': startHub(); return true;
    case 'prev': if (G.map.id > 1) startMap(G.map.id - 1); else startHub(); return true;
    case 'next': startMap(G.map.id + 1); return true;
  }
  return false;
}
function padTick() {
  if (!G.pads) return false;
  let hit = null; for (const p of G.pads) if (dist(P.x, P.y, p.x, p.y) < p.r) hit = p;
  if (hit && hit !== G.padIn) { G.padIn = hit; return usePad(hit); }
  if (!hit) G.padIn = null;
  return false;
}

/* ---------- per-frame world logic (cheap) ---------- */
function worldTick(dt) {
  if (G.hub) {
    P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .25 * dt); P.mana = Math.min(P.maxMana, P.mana + P.maxMana * .3 * dt);
    const log = G.dmgLog, lim = G.t - 5; while (log.length && log[0][0] < lim) log.shift();
    let s = 0; for (const x of log) s += x[1]; G.dps = s / 5;
    return;
  }
  for (const pr of G.props) if (pr.used && pr.rt && G.t >= pr.rt) { pr.used = false; pr.rt = 0; }
  if (G.guest || G.hostPending) return;               // monsters are simulated by the host
  G.tick -= dt; if (G.tick > 0) return; G.tick = 1;
  for (const g of G.groups) {
    if (g.mem.length) { if (g.mem.every(e => e.dead || e.hp <= 0)) { g.mem = []; g.t = rnd(35, 60); } }
    else { g.t -= 1; if (g.t <= 0 && nearD(g.x, g.y) > 850) spawnGroup(g); }
  }
  const mb = G.mapBoss;
  if (mb) {
    if (mb.e && !mb.e.dead) G.bossE = mb.e.sleep ? null : mb.e;
    else { G.bossE = null; mb.e = null; mb.t -= 1; if (mb.t <= 0 && nearD(tc(G.mapData.center.x), tc(G.mapData.center.y)) > 1100) spawnMapBoss(); }
  }
  G.impT -= 1;
  if (G.impT <= 0) { G.impT = rnd(150, 260); if (!G.enemies.some(e => e.gob && !e.dead)) spawnMapImp(); }
}
