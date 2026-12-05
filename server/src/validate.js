// Sanity validation of character saves. The game simulation still runs in the browser, so this is NOT full anti-cheat:
// it stops the obvious edits (impossible levels / gold / items / skills, or growth faster than playing allows).
import L from './limits.js';

const xpNeed = l => Math.round(40 * Math.pow(l, 1.6));
const ptsForLevel = l => Math.max(0, Math.min(l, 20) - 1) + 2 * Math.max(0, l - 20);
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isNum = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const str = (v, n) => typeof v === 'string' && v.length <= n;
const SLOTS_ITEM = ['weapon', 'helm', 'chest', 'gloves', 'boots', 'ring', 'amulet'];

export function baseChar(cls) {
  return {cls, level: 1, xp: 0, pts: 0, gold: 0, skills: {}, pass: {}, slots: Array(10).fill(null), inv: [], eq: {}, potions: 3, kills: 0, maxFloor: 1, cp: 1,
    presets: [null, null, null], tor: 0, torMax: 0, lastMap: 0, bossClaimed: {}, riftBest: 0, para: 0, pxp: 0, ppts: 0, pstat: {}};
}

function checkItem(it, ctx) {
  if (!it || typeof it !== 'object') return 'item';
  if (!str(it.id, 32) || !str(it.name, 60) || !str(it.bname, 60) || !str(it.icon, 12)) return 'item text';
  if (!SLOTS_ITEM.includes(it.slot)) return 'item slot';
  if (!isInt(it.rar, 0, 3)) return 'item rarity';
  if (!isInt(it.ilvl, 1, ctx.ilvlCap)) return 'item level ' + it.ilvl + '>' + ctx.ilvlCap;
  if (!isNum(it.base, 0, (9 + it.ilvl * 3.6) * 1.65)) return 'item base';
  if (!Array.isArray(it.aff) || it.aff.length > 4) return 'item affixes';
  const seen = new Set();
  for (const a of it.aff) {
    const d = a && L.AFFIX[a.k]; if (!d || seen.has(a.k)) return 'affix ' + (a && a.k); seen.add(a.k);
    if (!d.slots.includes(it.slot)) return 'affix slot';
    const mx = a.k === 'allSkills' ? 1 : d.flat ? d.hi * (1 + it.ilvl * .3) * 1.3 : d.hi * 1.3;
    if (!isNum(a.v, 0, mx + 1)) return 'affix value ' + a.k + '=' + a.v;
  }
  if (it.leg != null && !L.LEG.includes(it.leg)) return 'legendary';
  if (it.set != null && !L.SETS.includes(it.set)) return 'set';
  if ((it.leg || it.set) && it.rar !== 3) return 'legendary rarity';
  if (!isInt(it.rr, 0, 60) || typeof it.lock !== 'boolean') return 'item flags';
  const n = {id: it.id, slot: it.slot, rar: it.rar, ilvl: it.ilvl, name: it.name, bname: it.bname, base: it.base, aff: it.aff.map(a => ({k: a.k, v: a.v})), leg: it.leg || null, set: it.set || null, rr: it.rr, lock: it.lock, icon: it.icon};
  return n;
}

// returns {ok:true, char} or {ok:false, error}
export function validateChar(inp, prevIn, nowMs, prevTs) {
  if (!inp || typeof inp !== 'object') return {ok: false, error: 'bad payload'};
  const prev = prevIn || baseChar(inp.cls), first = !prevIn;
  const el = first ? 3600 : Math.max(1, Math.min(3600 * 24, (nowMs - prevTs) / 1000));      // seconds since the last accepted save
  const bad = m => ({ok: false, error: m});
  if (!L.CLASSES[inp.cls]) return bad('class');
  if (inp.cls !== prev.cls) return bad('class change');
  const c = baseChar(inp.cls);
  // --- progression ---
  if (!isInt(inp.level, 1, L.MAX_LVL)) return bad('level');
  if (inp.level > prev.level + 2 + Math.floor(el / 15)) return bad(`level jump ${prev.level}->${inp.level} in ${Math.round(el)}s`);
  if (!isNum(inp.xp, 0, xpNeed(inp.level) * 1.01)) return bad('xp');
  if (inp.level < prev.level) return bad('level down');
  if (!isInt(inp.maxFloor, 1, 500) || inp.maxFloor > prev.maxFloor + 1 + Math.floor(el / 12) || inp.maxFloor < prev.maxFloor) return bad('floor');
  if (!isInt(inp.cp, 1, inp.maxFloor)) return bad('checkpoint');
  if (!isInt(inp.lastMap, 0, 25)) return bad('map');
  if (!isInt(inp.tor, 0, 10) || !isInt(inp.torMax, 0, 10) || inp.tor > inp.torMax || inp.torMax > prev.torMax + 1) return bad('torment');
  if (!isInt(inp.riftBest, 0, 200) || inp.riftBest > prev.riftBest + 1 + Math.floor(el / 60)) return bad('rift');
  if (!isInt(inp.para, 0, 5000) || inp.para > prev.para + 1 + Math.floor(el / 20) || (inp.para > 0 && inp.level < L.MAX_LVL)) return bad('paragon');
  if (!isNum(inp.pxp, 0, 1e9) || !isInt(inp.ppts, 0, 5000)) return bad('paragon pts');
  if (!isInt(inp.kills, 0, 1e9) || inp.kills > prev.kills + Math.floor(el * 25) + 50) return bad('kills');
  if (!isInt(inp.potions, 0, 3)) return bad('potions');
  const fcap = Math.max(inp.maxFloor + 25, 52);
  if (!isNum(inp.gold, 0, 1e12) || inp.gold > prev.gold + (el + 10) * 150 * Math.pow(1.13, Math.min(fcap, 60))) return bad('gold');
  c.cls = inp.cls; c.level = inp.level; c.xp = inp.xp; c.maxFloor = inp.maxFloor; c.cp = inp.cp; c.lastMap = inp.lastMap; c.tor = inp.tor; c.torMax = inp.torMax;
  c.riftBest = inp.riftBest; c.para = inp.para; c.pxp = inp.pxp; c.ppts = inp.ppts; c.kills = inp.kills; c.potions = inp.potions; c.gold = Math.round(inp.gold);
  // --- boss claims ---
  const bc = inp.bossClaimed; if (!bc || typeof bc !== 'object') return bad('claims');
  const bk = Object.keys(bc); if (bk.length > 60) return bad('claims');
  for (const k of bk) { if (!/^(m\d{1,2}|\d{1,3})$/.test(k) || bc[k] !== 1) return bad('claim key'); c.bossClaimed[k] = 1; }
  if (bk.length > Object.keys(prev.bossClaimed).length + 4 + Math.floor(el / 20)) return bad('claims fast');
  // --- skills ---
  let spent = 0; const ids = L.CLASSES[inp.cls], pids = L.PASS[inp.cls];
  for (const k in (inp.skills || {})) { const r = inp.skills[k]; if (!ids.includes(k) || !isInt(r, 1, 5) || L.SKILL_LVL[k] > inp.level) return bad('skill ' + k); c.skills[k] = r; spent += r; }
  for (const k in (inp.pass || {})) { const r = inp.pass[k]; if (!pids.includes(k) || !isInt(r, 1, 5)) return bad('passive ' + k); c.pass[k] = r; spent += r; }
  if (!isInt(inp.pts, 0, 400)) return bad('points');
  if (spent + inp.pts > ptsForLevel(inp.level) + bk.length + 1)   // +1: the free starting skill
    return bad('too many skill points');
  c.pts = inp.pts;
  if (!Array.isArray(inp.slots) || inp.slots.length !== 10) return bad('slots');
  c.slots = inp.slots.map(s => (s == null ? null : (c.skills[s] ? s : null)));
  let ps = 0; const pst = inp.pstat || {};
  for (const k in pst) { const d = L.PSTATS.find(p => p.id === k); if (!d || !isInt(pst[k], 1, 5000) || (d.cap && pst[k] > d.cap)) return bad('paragon stat'); c.pstat[k] = pst[k]; ps += pst[k]; }
  if (ps + c.ppts > c.para) return bad('paragon points');
  if (!Array.isArray(inp.presets) || inp.presets.length !== 3) return bad('presets');
  c.presets = inp.presets.map(p => (p && Array.isArray(p.slots) && p.slots.length === 10 ? {slots: p.slots.map(s => (c.skills[s] ? s : null))} : null));
  // --- items ---
  const ctx = {ilvlCap: Math.max(inp.maxFloor + 2 * inp.torMax + 26, 54 + 2 * inp.torMax)};
  if (!Array.isArray(inp.inv) || inp.inv.length > 48) return bad('inventory');
  const ids_ = new Set();
  for (const it of inp.inv) { const r = checkItem(it, ctx); if (typeof r === 'string') return bad(r); if (ids_.has(r.id)) return bad('dup item'); ids_.add(r.id); c.inv.push(r); }
  if (!inp.eq || typeof inp.eq !== 'object') return bad('equipment');
  for (const sl in inp.eq) {
    if (!L.SLOTS.includes(sl)) return bad('eq slot'); const it = inp.eq[sl]; if (!it) continue;
    const r = checkItem(it, ctx); if (typeof r === 'string') return bad(r);
    if (sl === 'ring1' || sl === 'ring2' ? r.slot !== 'ring' : r.slot !== sl) return bad('eq mismatch');
    if (ids_.has(r.id)) return bad('dup item'); ids_.add(r.id); c.eq[sl] = r;
  }
  return {ok: true, char: c};
}
