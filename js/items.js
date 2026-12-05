'use strict';
/* ============ items ============ */
const RAR = ['normal', 'magic', 'rare', 'legendary'];
const RAR_N = ['ธรรมดา', 'เวทมนตร์', 'หายาก', 'ตำนาน'];
const RCOL = {normal:'#c8c8c8', magic:'#6fa8ff', rare:'#ffe14d', legendary:'#ff8a2a'};
const itemCol = it => it.set ? SET_COL : RCOL[RAR[it.rar]];
const PRE = ['Sturdy','Keen','Savage','Swift','Mystic','Gilded','Runed','Ancient','Fierce','Hallowed'];
const RN1 = ['Grim','Vile','Doom','Soul','Blood','Storm','Night','Ash','Rift','Iron','Wrath','Dread'];
const RN2 = {weapon:['Edge','Fang','Reaper','Song','Bane'], helm:['Visage','Crown','Brow'], chest:['Shell','Ward','Bulwark','Husk'],
  gloves:['Grasp','Fist','Touch'], boots:['Stride','Tread','Step'], ring:['Coil','Loop','Eye'], amulet:['Heart','Charm','Locket']};
let _uid = 1;
const uid = () => (Date.now().toString(36) + (_uid++).toString(36));

function rollRarity(mf = 0, boost = 1, min = 0) {
  const f = 1 + mf / 100;
  const w = [58, 31 * f, 9 * f * boost, .5 * f * boost];
  let t = w.reduce((a, b) => a + b, 0) * Math.random(), r = 0;
  for (; r < 3; r++) { if ((t -= w[r]) < 0) break; }
  return Math.max(r, min);
}
function pickWeighted(arr, wf) {
  let t = arr.reduce((a, x) => a + wf(x), 0) * Math.random();
  for (const x of arr) { if ((t -= wf(x)) < 0) return x; }
  return arr[arr.length - 1];
}
function rollAffixValue(k, ilvl, rar) {
  const a = AFFIX[k];
  if (k === 'allSkills') return 1;
  const t = Math.min(1, ilvl / 40), m = rar === 3 ? 1.2 : 1;
  let v;
  if (a.flat) v = rnd(a.lo, a.hi) * (1 + ilvl * (k === 'armor' ? .12 : k === 'life' ? .28 : .15)) * m;
  else v = (a.lo + (a.hi - a.lo) * (.25 + .75 * t) * rnd(.55, 1)) * m;
  v = Math.max(a.lo, v);
  return a.dec ? Math.round(v * 10) / 10 : Math.round(v);
}
function affixPool(slot, exclude) {
  return Object.values(AFFIX).filter(a => a.slots.includes(slot) && !exclude.includes(a.id));
}
function genItem(ilvl, o = {}) {
  ilvl = Math.max(1, Math.round(ilvl));
  const cls = CLASSES[P.cls];
  const rar = o.rarity != null ? o.rarity : rollRarity(o.mf != null ? o.mf : (P.s ? P.s.mf : 0), o.boost || 1, o.min || 0);
  let slot = o.slot || pickWeighted(['weapon','helm','chest','gloves','boots','ring','amulet'], s => s === 'weapon' ? 1.6 : 1);
  let leg = null, setId = null;
  if (rar === 3) {
    const sets = Object.keys(SETS).filter(k => !o.slot || SETS[k].pieces[o.slot]);
    if (!o.leg && !o.noSet && sets.length && Math.random() < .4) {
      setId = pick(sets); slot = o.slot || pick(Object.keys(SETS[setId].pieces));
    } else {
      const keys = Object.keys(LEG).filter(k => !LEG[k].skill || (SK[LEG[k].skill] && SK[LEG[k].skill].cls === P.cls));
      const cand = keys.filter(k => LEG[k].slots.includes(slot));
      leg = o.leg || pick(cand.concat(cand.filter(k => LEG[k].skill)));   // skill-defining items are twice as likely
      if (!leg) { leg = pick(keys); slot = pick(LEG[leg].slots); }
      if (!LEG[leg].slots.includes(slot)) slot = pick(LEG[leg].slots);
    }
  }
  const rm = [1, 1.08, 1.2, 1.4][rar];
  let base = 0;
  if (slot === 'weapon') base = (5 + ilvl * 3.4) * rm * rnd(.92, 1.08);
  else if (slot === 'helm') base = (4 + ilvl * 2.2) * rm;
  else if (slot === 'chest') base = (7 + ilvl * 3.4) * rm;
  else if (slot === 'gloves' || slot === 'boots') base = (3 + ilvl * 1.6) * rm;
  base = Math.round(base * 10) / 10;
  const n = [0, ri(1, 2), ri(3, 4), 4][rar];
  const aff = [];
  const used = [];
  for (let i = 0; i < n; i++) {
    const a = pickWeighted(affixPool(slot, used), x => x.w);
    used.push(a.id);
    aff.push({k: a.id, v: rollAffixValue(a.id, ilvl, rar)});
  }
  let name, bname = slot === 'weapon' ? pick(cls.weapons) : pick(BASES[slot]);
  if (rar === 0) name = bname;
  else if (rar === 1) name = pick(PRE) + ' ' + bname;
  else if (rar === 2) name = pick(RN1) + ' ' + pick(RN2[slot]);
  else name = setId ? SETS[setId].pieces[slot] : pick(LEG[leg].names);
  return {id: uid(), slot, rar, ilvl, name, bname, base, aff, leg, set: setId, rr: 0, lock: false,
    icon: slot === 'weapon' ? cls.wicon : SLOT_ICON[slot]};
}
function itemValue(it) { return Math.round(it.ilvl * [2, 6, 18, 70][it.rar]); }
function rerollCost(it) { return Math.round(30 * it.ilvl * [1, 1.5, 3, 6][it.rar] * (1 + it.rr * .4)); }
function rerollAffix(it, idx) {
  const used = it.aff.map(a => a.k);
  const cur = it.aff[idx].k;
  const pool = affixPool(it.slot, used.filter(k => k !== cur)).filter(a => a.id !== cur);
  if (!pool.length) return;
  const a = pickWeighted(pool, x => x.w);
  it.aff[idx] = {k: a.id, v: rollAffixValue(a.id, it.ilvl, it.rar)};
  it.rr++;
}
function eqSlotFor(it) {
  if (it.slot !== 'ring') return it.slot;
  if (!P.eq.ring1) return 'ring1';
  if (!P.eq.ring2) return 'ring2';
  return 'ring1';
}

/* ============ stats ============ */
function newStats() {
  return {dmgPct:0, crit:5, critDmg:50, aspd:0, cdr:0, life:0, lifePct:0, mana:0, manaPct:0, manaRegen:0, armor:0, dr:0,
    move:0, ls:0, loh:0, area:0, mf:0, gf:0, regen:0, allSkills:0, elem:{}, leg:{}, minDmg:0, minHp:0, minCap:0,
    pierce:0, vsDot:0, wdmg:0};
}
function applyAff(s, k, v) {
  if (k.startsWith('e_')) { const e = k.slice(2); s.elem[e] = (s.elem[e] || 0) + v; }
  else s[k] += v;
}
function recalc() {
  const c = CLASSES[P.cls], s = newStats();
  let wbase = 0;
  for (const sl of SLOTS) {
    const it = P.eq[sl];
    if (!it) continue;
    if (it.slot === 'weapon') wbase = it.base; else s.armor += it.base;
    for (const a of it.aff) applyAff(s, a.k, a.v);
    if (it.leg) s.leg[it.leg] = true;
  }
  // set bonuses
  const sc = {};
  for (const sl of SLOTS) { const it = P.eq[sl]; if (it && it.set) sc[it.set] = (sc[it.set] || 0) + 1; }
  P.setCount = sc;
  for (const sid in sc) for (const n of [2, 3, 4]) if (sc[sid] >= n) {
    const b = SETS[sid].bonus[n];
    for (const k in (b.s || {})) applyAff(s, k, b.s[k]);
    for (const l of (b.leg || [])) s.leg[l] = true;
  }
  for (const p of passivesFor(P.cls)) { const r = P.pass[p.id] || 0; if (r) p.f(s, r); }
  const ps = P.pstat || {};
  s.dmgPct += ps.dmg || 0; s.lifePct += 1.5 * (ps.life || 0); s.critDmg += 2 * (ps.crit || 0); s.armor += 8 * (ps.armor || 0);
  s.mf += 2 * (ps.mf || 0); s.area += .5 * Math.min(30, ps.area || 0); s.cdr += .25 * Math.min(20, ps.cdr || 0); s.move += .5 * Math.min(20, ps.move || 0);
  if (s.leg.bigArea) s.area += 35;
  if (s.leg.extraProj) s.xproj = 1; else s.xproj = 0;
  if (s.leg.pierce) s.pierce += 2;
  let buffDmgTaken = 0;
  for (const b of P.buffs) for (const k in b.mods) {
    if (k === 'dr') s.dr += b.mods[k]; else if (k in s && typeof s[k] === 'number') s[k] += b.mods[k];
  }
  s.wdmg = (wbase || 3) + P.level * 1.8;
  s.maxHp = Math.round((c.life + P.level * c.lifeLv + s.life) * (1 + s.lifePct / 100) * (s.leg.glass ? .7 : 1));
  s.maxMana = Math.round((c.mana + P.level * c.manaLv + s.mana) * (1 + s.manaPct / 100));
  s.manaRegenT = 4 + s.manaRegen + P.level * .15;
  if (typeof G !== 'undefined' && G && G.rift && G.rift.muts.includes('drought')) s.manaRegenT *= .2;
  s.crit = Math.min(s.crit, 75);
  s.cdr = Math.min(s.cdr, 50);
  s.dr = clamp(s.dr, -50, 75);
  s.aspd = Math.min(s.aspd, 250);
  s.move = Math.min(s.move, 80);
  s.speed = c.speed * (1 + s.move / 100);
  P.s = s;
  P.maxHp = s.maxHp; P.maxMana = s.maxMana;
  P.hp = Math.min(P.hp, P.maxHp);
  P.mana = Math.min(P.mana, P.maxMana);
}
function skillRank(id) { const r = P.skills[id] || 0; return r ? r + P.s.allSkills : 0; }
// skill points: 1/level up to 20, 2/level from 21 (+1 per first boss kill, tracked in P.bossClaimed)
function ptsForLevel(l) { return Math.max(0, Math.min(l, 20) - 1) + 2 * Math.max(0, l - 20); }
function xpNeed(l) { return Math.round(40 * Math.pow(l, 1.6)); }
const MAX_LVL = 50;
