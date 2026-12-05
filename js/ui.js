'use strict';
/* ============================================================
   RIFTBOUND — UI (HUD, panels, title)
   ============================================================ */
const $ = id => document.getElementById(id);
const KEYLBL = ['RMB', 'Q', 'E', 'R', '1', '2', '3', '4', '5', '6'];
let selSlot = null;

/* ---------- toast / banner ---------- */
function toast(msg, col) {
  const box = $('toasts'); const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; if (col) d.style.color = col;
  box.appendChild(d); while (box.children.length > 5) box.removeChild(box.firstChild);
  setTimeout(() => d.remove(), 3200);
}
function banner(t, sub, boss) {
  const b = $('banner'); b.querySelector('h1').textContent = t; b.querySelector('p').textContent = sub || '';
  b.className = ''; void b.offsetWidth; b.className = 'show' + (boss ? ' boss' : '');
}

/* ---------- HUD ---------- */
let slotKey = '';
function buildSkillbar() {
  const c = CLASSES[P.cls];
  const defs = [{k:'LMB', icon:c.basic.icon, basic:true, id:'basic'}];
  for (let i = 0; i < 10; i++) defs.push({k:KEYLBL[i], id:P.slots[i], slot:i});
  defs.push({k:'SPC', icon:'💨', id:'dash', basic:true});
  defs.push({k:'F', icon:'🧪', id:'potion', basic:true});
  $('skillbar').innerHTML = defs.map((d, i) => {
    const sk = d.id && SK[d.id];
    return `<div class="slot ${d.basic ? 'basic' : ''} ${!d.basic && !sk ? 'empty' : ''}" id="sl${i}">${sk ? sk.icon : (d.icon || '＋')}<span class="key">${d.k}</span><div class="cdo"></div><div class="cdt"></div>${d.id === 'potion' ? '<span class="cnt"></span>' : ''}</div>`;
  }).join('');
  slotKey = P.slots.join(',') + P.cls;
}
let hudT = 0;
function updateHUD() {
  if (!P) return;
  if (slotKey !== P.slots.join(',') + P.cls) buildSkillbar();
  $('hpFill').style.height = Math.max(0, P.hp / P.maxHp * 100) + '%'; $('hpTxt').textContent = Math.ceil(P.hp) + '/' + P.maxHp;
  $('mpFill').style.height = P.mana / P.maxMana * 100 + '%'; $('mpTxt').textContent = Math.floor(P.mana) + '/' + P.maxMana;
  const need = xpNeed(P.level), maxed = P.level >= MAX_LVL;
  $('xpFill').style.width = (maxed ? (P.pxp || 0) / paraNeed() * 100 : P.xp / need * 100) + '%';
  $('xpTxt').textContent = maxed ? `Paragon ${P.para || 0} · ${fmt(P.pxp || 0)}/${fmt(paraNeed())}` : `เลเวล ${P.level} · ${fmt(P.xp)}/${fmt(need)}`;
  $('goldTxt').textContent = '🪙 ' + fmt(P.gold);
  $('ptsDot').style.display = P.pts > 0 || P.ppts > 0 ? 'inline-block' : 'none';
  // slots
  const set = (i, cd, max, noMana, cnt) => {
    const el = $('sl' + i); if (!el) return;
    const o = el.querySelector('.cdo'), t = el.querySelector('.cdt');
    o.style.height = cd > 0 && max ? Math.min(100, cd / max * 100) + '%' : '0';
    t.textContent = cd > 0 ? (cd >= 1 ? Math.ceil(cd) : cd.toFixed(1)) : '';
    el.classList.toggle('nomana', !!noMana);
    if (cnt != null) el.querySelector('.cnt').textContent = cnt;
  };
  set(0, P.bcd, CLASSES[P.cls].basic.cd / (1 + P.s.aspd / 100));
  for (let i = 0; i < 10; i++) { const id = P.slots[i]; if (id) set(i + 1, P.cd[id] || 0, P.cdMax[id], P.mana < SK[id].mana); else set(i + 1, 0, 0); }
  set(11, P.dashCd, P.cdMax.dash || 2.6);
  set(12, P.pcd, 5, false, P.potions);
  // floor info
  if (G) {
    if (G.tiles) {
      $('floorName').textContent = G.hub ? '🛡 บังเกอร์ศูนย์รวม' : `${G.map.id}. ${G.map.th} · Lv.${G.floor}` + (G.tor ? ` · 🔥T${G.tor}` : '');
      $('progBar').style.width = '0%';
      const onl = NET.on && NET.ws && NET.ws.readyState === 1 ? ` · 👥 ${NET.others.size + 1} คนในแมพ` : '';
      $('objective').textContent = onl + ' ' + (G.hub ? 'พื้นที่ปลอดภัย — เหยียบแท่นเพื่อใช้งาน · หุ่นซ้อมวัด DPS' : `${REGIONS[G.map.region].th} · ฆ่าแล้ว ${G.killed} · มอนสเตอร์เกิดใหม่ · N = แผนที่`);
      const b = G.bossE; $('bossBar').style.display = b && !b.dead ? 'block' : 'none';
      if (b && !b.dead) { $('bossName').textContent = `${b.name}  ·  ขั้น ${b.ph}`; $('bossFill').style.width = Math.max(0, b.hp / b.max * 100) + '%'; }
      if ((hudT -= 1) <= 0) { hudT = 6; $('buffs').innerHTML = P.buffs.map(b => `<div class="buff" style="border-color:${b.col || '#888'};color:${b.col || '#fff'}">${b.n} ${Math.ceil(b.t)}s</div>`).join('') + (P.shield > 0 ? `<div class="buff" style="border-color:#e9e0f7">🛡 ${fmt(P.shield)}</div>` : ''); }
    } else {
    $('floorName').textContent = (G.rift ? `🌀 Rift ${G.rift.lvl}` : `ชั้น ${G.floor}`) + ` · ${G.zone.th}` + (G.tor ? ` · 🔥T${G.tor}` : '');
    const prog = G.boss ? (G.bossDone ? 1 : 0) : G.total ? G.killed / G.total : 0;
    $('progBar').style.width = Math.min(100, prog * (G.boss ? 100 : 100 / .7)) + '%';
    if (G.rift) {
      const R_ = G.rift, tm = Math.max(0, R_.t), mm = Math.floor(tm / 60), ss = String(Math.floor(tm % 60)).padStart(2, '0');
      const alive = G.enemies.filter(e => e.hp > 0).length;
      $('progBar').style.width = Math.min(100, R_.stage === 'clear' ? (1 - alive / Math.max(1, G.total)) * 100 : R_.stage === 'boss' ? 100 : 100) + '%';
      $('objective').textContent = R_.stage === 'clear' ? `${R_.muts.map(m => MUTS[m].icon).join('')} ⏱ ${mm}:${ss} · กำจัดศัตรูทั้งหมด (เหลือ ${alive})` : R_.stage === 'boss' ? `${R_.muts.map(m => MUTS[m].icon).join('')} ⏱ ${mm}:${ss} · ล่าผู้พิทักษ์ Rift!` : '🌀 สำเร็จ! เข้าประตูเพื่อออกจาก Rift';
    } else
    $('objective').textContent = G.boss ? (G.bossDone ? 'เข้าประตูมิติเพื่อไปต่อ' : 'สังหารบอส!') : (G.portalOpen ? '🌀 ประตูมิติเปิดแล้ว — กำจัดต่อเพื่อฟาร์ม หรือเข้าประตู' : `กำจัดศัตรู ${G.killed}/${G.total} (ต้อง 70%)`);
    const b = G.bossE;
    $('bossBar').style.display = b && !b.dead && mode !== 'title' ? 'block' : 'none';
    if (b && !b.dead) { $('bossName').textContent = `${b.name}  ·  ขั้น ${b.ph}`; $('bossFill').style.width = Math.max(0, b.hp / b.max * 100) + '%'; }
    if ((hudT -= 1) <= 0) { hudT = 6;
      $('buffs').innerHTML = P.buffs.map(b => `<div class="buff" style="border-color:${b.col || '#888'};color:${b.col || '#fff'}">${b.n} ${Math.ceil(b.t)}s</div>`).join('') + (P.shield > 0 ? `<div class="buff" style="border-color:#e9e0f7">🛡 ${fmt(P.shield)}</div>` : '');
    }
    }
  }
}

/* ---------- panels ---------- */
let SEL = null, rrNote = '', confirmSal = null;
function openPanel(name) { panel = name; mouse.l = mouse.r = false; $('panel').classList.remove('hidden'); renderPanel(); }
function closePanel() { if (!panel) return; panel = null; $('panel').classList.add('hidden'); hideTip(); SEL = null; saveGame(); }
function togglePanel(n) { if (panel === n) closePanel(); else if (!panel || true) openPanel(n); }
function refreshPanel() { if (panel === 'inv' || panel === 'skills') renderPanel(); }
function renderPanel() {
  hideTip();
  if (panel === 'inv') renderInv(); else if (panel === 'skills') renderSkills(); else if (panel === 'pause') renderPause(); else if (panel === 'warp') renderWarp(); else if (panel === 'map') renderMapPanel();
}
function head(t) { return `<div class="ptitle"><h2>${t}</h2><button class="x" onclick="closePanel()">✕ ปิด</button></div>`; }

/* ----- tooltips ----- */
function baseLine(it) {
  if (it.slot === 'weapon') return `ดาเมจอาวุธ <b>${Math.round(it.base * .85)}–${Math.round(it.base * 1.15)}</b>`;
  if (it.slot === 'ring' || it.slot === 'amulet') return '';
  return `เกราะ <b>${Math.round(it.base)}</b>`;
}
function setTip(it) {
  const S = SETS[it.set], n = (P.setCount && P.setCount[it.set]) || 0;
  const pcs = Object.entries(S.pieces).map(([sl, nm]) => { const on = SLOTS.some(x => P.eq[x] && P.eq[x].set === it.set && P.eq[x].slot === sl); return `<span style="color:${on ? SET_COL : '#667'}">${on ? '◆' : '◇'} ${nm}</span>`; }).join('<br>');
  const bon = [2, 3, 4].map(k => `<div style="color:${n >= k ? SET_COL : '#667'}">(${k}) ${S.bonus[k].t}</div>`).join('');
  return `<div class="setb"><div style="color:${SET_COL};font-weight:700">${S.n} (${n}/4)</div><div style="font-size:11px;margin:3px 0">${pcs}</div><div style="font-size:11px">${bon}</div></div>`;
}
function itemTip(it, rerollable) {
  const col = itemCol(it);
  const aff = it.aff.map((a, i) => `<div class="aff"><span>${affixText(a.k, a.v)}</span>${rerollable ? `<button class="rr" onclick="event.stopPropagation();doReroll(${i})">↻ ${fmt(rerollCost(it))}g</button>` : ''}</div>`).join('');
  return `<div class="itip"><div class="nm" style="color:${col}">${it.name}</div><div class="sub">${it.set ? 'เซ็ต' : RAR_N[it.rar]} · ${SLOT_N[it.slot]} · ilvl ${it.ilvl}${it.lock ? ' · 🔒' : ''}</div><div class="base">${baseLine(it)}</div>${aff}${it.leg ? `<div class="legt">★ ${LEG[it.leg].d}</div>` : ''}${it.set ? setTip(it) : ''}</div>`;
}
function showTip(html, x, y) {
  const t = $('tip'); t.innerHTML = html; t.classList.remove('hidden');
  const r = t.getBoundingClientRect();
  t.style.left = Math.min(innerWidth - r.width - 8, Math.max(8, x + 14)) + 'px';
  t.style.top = Math.min(innerHeight - r.height - 8, Math.max(8, y + 10)) + 'px';
}
function hideTip() { $('tip').classList.add('hidden'); }
function hoverItem(ev, it, isEq) {
  let html = itemTip(it, false);
  if (!isEq) {
    const cur = P.eq[eqSlotFor(it)];
    if (cur) html = `<div class="tipwrap"><div>${html}</div><div><div class="lbl">สวมอยู่</div>${itemTip(cur, false)}</div></div>`;
  }
  showTip(html, ev.clientX, ev.clientY);
}
function findItem(id) { return P.inv.find(i => i.id === id) || SLOTS.map(s => P.eq[s]).find(i => i && i.id === id); }
function hv(id, ev) { const it = findItem(id); if (it) hoverItem(ev, it, SLOTS.some(s => P.eq[s] && P.eq[s].id === id)); }

/* ----- inventory ----- */
function cellHTML(it, extra) {
  if (!it) return `<div class="cell empty ${extra.cls || ''}">${extra.lbl || ''}</div>`;
  const col = itemCol(it);
  return `<div class="cell ${SEL === it.id ? 'sel' : ''}" style="border-color:${col};${it.rar >= 2 ? 'box-shadow:0 0 8px ' + col + '66 inset' : ''}" onmousemove="hv('${it.id}',event)" onmouseleave="hideTip()" onclick="selItem('${it.id}')" ondblclick="equipItem('${it.id}')" oncontextmenu="event.preventDefault();quick('${it.id}')">${it.icon}<span class="il">${it.ilvl}</span>${it.lock ? '<span class="lk">🔒</span>' : ''}</div>`;
}
function statSummary() {
  const s = P.s, ar = clamp(s.armor / (s.armor + 60 + 22 * (G ? G.floor : 1)), 0, .85);
  const row = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
  const dmg = s.wdmg * (1 + s.dmgPct / 100);
  let h = row('เลเวล', `${P.level} (${CLASSES[P.cls].n})`) + row('HP', P.maxHp) + row('มานา', P.maxMana) +
    row('ดาเมจพื้นฐาน', fmt(dmg)) + row('ดาเมจ%', '+' + Math.round(s.dmgPct) + '%') + row('Crit', Math.round(s.crit) + '% / +' + Math.round(s.critDmg) + '%') +
    row('ความเร็วโจมตี', '+' + Math.round(s.aspd) + '%') + row('ลดคูลดาวน์', Math.round(s.cdr) + '%') + row('เกราะ', `${Math.round(s.armor)} (${Math.round(ar * 100)}%)`) +
    row('ลดดาเมจ', Math.round(s.dr) + '%') + row('ความเร็วเดิน', Math.round(s.speed)) + row('พื้นที่สกิล', '+' + Math.round(s.area) + '%') +
    row('ดูดเลือด', s.ls.toFixed(1) + '%') + row('MF / ทอง', `${Math.round(s.mf)}% / ${Math.round(s.gf)}%`) + row('+ระดับสกิลทั้งหมด', s.allSkills);
  for (const e in s.elem) if (s.elem[e]) h += row(ELEM[e].n, '+' + Math.round(s.elem[e]) + '%');
  return h;
}
function renderInv() {
  const eq = SLOTS.map(sl => cellHTML(P.eq[sl], {lbl: SLOT_N[sl]})).join('');
  const grid = []; for (let i = 0; i < 48; i++) grid.push(cellHTML(P.inv[i], {lbl: ''}));
  const it = SEL && findItem(SEL);
  const isEq = it && SLOTS.some(s => P.eq[s] && P.eq[s].id === it.id);
  let detail = '<div style="color:#778">คลิกไอเทมเพื่อดูรายละเอียด<br>ดับเบิลคลิก = สวมใส่<br>คลิกขวา = ขาย/ถอด<br><br>🔒 ล็อกกันขายพลาด<br>↻ รีโรลออฟฟิกซ์ด้วยทอง (เพื่อจัดบิลด์)</div>';
  if (it) {
    const sellable = !it.lock && !isEq;
    detail = itemTip(it, true) + `<div class="btns">
      <button class="btn" onclick="equipItem('${it.id}')">${isEq ? '⬇ ถอด' : '⚔ สวมใส่'}</button>
      <button class="btn" onclick="lockItem('${it.id}')">${it.lock ? '🔓 ปลดล็อก' : '🔒 ล็อก'}</button>
      <button class="btn red" ${sellable ? '' : 'disabled'} onclick="salvage('${it.id}')">${confirmSal === it.id ? '⚠ ยืนยันขาย' : '💰 ขาย'} ${fmt(itemValue(it))}g</button></div>
      <div style="font-size:11px;color:#ffd34d;margin-top:6px">${rrNote}</div>`;
  }
  const normals = P.inv.filter(i => i.rar <= 1 && !i.lock).length;
  $('panelBody').innerHTML = head('🎒 กระเป๋า & อุปกรณ์') + `<div class="invwrap">
    <div class="eqcol"><div class="eqgrid">${eq}</div><div class="stats">${statSummary()}</div></div>
    <div><div class="invgrid">${grid.join('')}</div>
      <div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span style="color:#ffd34d">🪙 ${fmt(P.gold)}</span><span style="color:#889">${P.inv.length}/48</span>
      <button class="btn" onclick="salvageAll(1)" ${normals ? '' : 'disabled'}>ขายของธรรมดา+เวทมนตร์ทั้งหมด (${normals})</button>
      <button class="btn ${SETTINGS.autoSalvage ? 'on' : ''}" onclick="SETTINGS.autoSalvage=!SETTINGS.autoSalvage;renderPanel()">ขายของธรรมดาอัตโนมัติ: ${SETTINGS.autoSalvage ? 'เปิด' : 'ปิด'}</button></div></div>
    <div class="detail">${detail}</div></div>`;
}
function selItem(id) { SEL = SEL === id ? null : id; confirmSal = null; rrNote = ''; renderInv(); }
function equipItem(id) {
  const inv = P.inv.findIndex(i => i.id === id);
  if (inv >= 0) {
    const it = P.inv[inv], sl = eqSlotFor(it), cur = P.eq[sl];
    P.inv.splice(inv, 1); P.eq[sl] = it; if (cur) P.inv.push(cur);
    sfx('pick');
  } else {
    const sl = SLOTS.find(s => P.eq[s] && P.eq[s].id === id);
    if (sl) { if (P.inv.length >= 48) { toast('กระเป๋าเต็ม', '#f77'); return; } P.inv.push(P.eq[sl]); delete P.eq[sl]; }
  }
  const hpr = P.hp / P.maxHp; recalc(); P.hp = Math.max(1, Math.min(P.maxHp, P.maxHp * hpr)); rrNote = ''; renderInv();
}
function quick(id) { const it = findItem(id); if (!it) return; if (SLOTS.some(s => P.eq[s] && P.eq[s].id === id)) equipItem(id); else if (it.rar <= 1 && !it.lock) salvage(id); else { SEL = id; renderInv(); } }
function lockItem(id) { const it = findItem(id); if (it) { it.lock = !it.lock; renderInv(); } }
function salvage(id) {
  const i = P.inv.findIndex(x => x.id === id); if (i < 0) return; const it = P.inv[i]; if (it.lock) return;
  if (it.rar >= 2 && confirmSal !== id) { confirmSal = id; renderInv(); return; }
  P.gold += itemValue(it); P.inv.splice(i, 1); SEL = null; confirmSal = null; sfx('gold'); renderInv();
}
function salvageAll(maxR) {
  let g = 0; P.inv = P.inv.filter(i => { if (i.rar <= maxR && !i.lock) { g += itemValue(i); return false; } return true; });
  P.gold += g; toast(`ขายได้ ${fmt(g)} ทอง`, '#ffd34d'); sfx('gold'); SEL = null; renderInv();
}
function doReroll(idx) {
  const it = SEL && findItem(SEL); if (!it) return;
  const cost = rerollCost(it);
  if (P.gold < cost) { rrNote = 'ทองไม่พอ'; renderInv(); return; }
  P.gold -= cost; rerollAffix(it, idx); recalc(); rrNote = 'รีโรลแล้ว! (ราคาเพิ่มขึ้นทุกครั้ง)'; sfx('pick'); renderInv();
}

/* ----- skills ----- */
function skillInfo(sk, r) {
  const q = sk.p(r), parts = [];
  parts.push(`CD ${sk.cd}s · มานา ${sk.mana}`);
  const co = q.coef || (q.pulse && q.pulse.coef) || q.aoeCoef || 0;
  if (co) parts.push(`ดาเมจ ${Math.round(co * 100)}% ของอาวุธ`);
  if (q.n > 1) parts.push(`×${q.n} ลูก`);
  if (q.dur && sk.kind !== 'zone') parts.push(`${(+q.dur).toFixed(1)}s`);
  if (q.jumps) parts.push(`กระโดด ${q.jumps} ครั้ง`);
  if (q.hits > 1) parts.push(`ฟัน ${q.hits} ครั้ง`);
  if (q.count) parts.push(`${q.count} จุด`);
  if (q.waves) parts.push(`${q.waves} ระลอก`);
  if (q.homing) parts.push('ตามเป้า');
  if (q.ret) parts.push('บูมเมอแรง');
  if (q.split) parts.push(`แตก ${q.split} เศษ`);
  if (q.pull) parts.push('ดึงศัตรู');
  if (q.type) parts.push({skel:'โครงกระดูก',golem:'โกเลม',mage:'จอมเวท',hound:'หมา/ร่างเงา',totem:'ทูเร็ต/โทเท็ม'}[q.type] + (q.n > 1 ? ' ×' + q.n : ''));
  if (q.radius) parts.push(`รัศมี ${q.radius}`);
  if (q.mods) parts.push(Object.entries(q.mods).map(([k, v]) => `${k}${v > 0 ? '+' : ''}${v}`).join(' '));
  return parts.join(' · ');
}
function modTag(id) { const l = (MODS_BY[id] || []).find(k => P.s.leg[k]); return l ? `<span class="modtag" title="${LEG[l].d}">★ ปรับแต่งโดยไอเทม</span>` : ''; }
function paragonHTML() {
  if (P.level < MAX_LVL && !P.para) return `<div class="title2" style="margin-top:12px">🌟 Paragon</div><div style="font-size:11.5px;color:#889">ปลดล็อกเมื่อถึงเลเวล ${MAX_LVL} — เลเวลต่อเนื่องไม่มีเพดาน ได้ 1 แต้มต่อ Paragon ใช้เพิ่มสเตตัสถาวร</div>`;
  const rows = PSTATS.map(st => { const v = (P.pstat || {})[st.id] || 0, full = st.cap && v >= st.cap;
    return `<div class="pgrow"><span>${st.icon} ${st.n} <b>${v}${st.cap ? '/' + st.cap : ''}</b><i>${st.per}</i></span><button class="btn mini gold" ${P.ppts > 0 && !full ? '' : 'disabled'} onclick="spendPara('${st.id}')">+1</button></div>`; }).join('');
  return `<div class="title2" style="margin-top:12px">🌟 Paragon ${P.para || 0} · แต้มเหลือ ${P.ppts || 0}</div>${rows}<div style="margin-top:6px"><button class="btn mini red" onclick="resetPara()">↺ รีเซ็ตแต้ม Paragon (ฟรี)</button></div>`;
}
function spendPara(id) { const st = PSTATS.find(x => x.id === id); if (P.ppts <= 0 || !st) return; P.pstat = P.pstat || {}; if (st.cap && (P.pstat[id] || 0) >= st.cap) return; P.pstat[id] = (P.pstat[id] || 0) + 1; P.ppts--; recalc(); sfx('pick'); renderSkills(); }
function resetPara() { let t = 0; for (const k in (P.pstat || {})) t += P.pstat[k]; P.ppts += t; P.pstat = {}; recalc(); renderSkills(); }
function renderSkills() {
  const c = CLASSES[P.cls];
  const bar = KEYLBL.map((k, i) => { const sk = P.slots[i] && SK[P.slots[i]];
    return `<div class="hb ${selSlot === i ? 'sel' : ''}" onclick="pickSlot(${i})" title="${sk ? sk.n : 'ช่องว่าง'}">${sk ? sk.icon : ''}<span>${k}</span></div>`; }).join('');
  const skCards = c.skills.map(sk => {
    const r = P.skills[sk.id] || 0, locked = P.level < sk.lvl;
    const pips = [0, 1, 2, 3, 4].map(i => `<span class="pip ${i < r ? 'on' : ''}"></span>`).join('');
    const eff = r + P.s.allSkills, at = P.slots.indexOf(sk.id);
    const act = r ? `<button class="btn mini" onclick="assignSkill('${sk.id}')">${at >= 0 ? 'ย้ายไปช่อง' : 'ใส่ช่อง'} ${selSlot != null ? KEYLBL[selSlot] : '(ว่าง)'}</button>${at >= 0 ? `<button class="btn mini red" onclick="unslot(${at})">ถอด [${KEYLBL[at]}]</button>` : ''}` : '';
    return `<div class="skcard ${locked ? 'locked' : ''}"><div class="ic">${sk.icon}</div><div style="flex:1">
      <div class="nm">${sk.n}<span class="pips">${pips}</span>${P.s.allSkills && r ? `<span style="color:#7ae6ff;font-size:11px"> +${P.s.allSkills}</span>` : ''} <span style="color:#778;font-size:11px;font-weight:400">${locked ? '🔒 เลเวล ' + sk.lvl : ''}</span>${at >= 0 ? `<span class="slotTag">${KEYLBL[at]}</span>` : ''}${modTag(sk.id)}</div>
      <div class="ds">${sk.d}</div><div class="nfo">${r ? 'ปัจจุบัน: ' + skillInfo(sk, eff) : 'ยังไม่ได้เรียน'}</div>${r && r < 5 ? `<div class="nfo" style="color:#7a9a7a">ถัดไป: ${skillInfo(sk, eff + 1)}</div>` : ''}
      <div class="acts"><button class="btn mini gold" ${!locked && r < 5 && P.pts > 0 ? '' : 'disabled'} onclick="spendPt('${sk.id}',false)">+ ${r ? 'อัพ' : 'เรียน'}</button>${act}</div></div></div>`;
  }).join('');
  const passCards = passivesFor(P.cls).map(p => {
    const r = P.pass[p.id] || 0;
    const pips = [0, 1, 2, 3, 4].map(i => `<span class="pip ${i < r ? 'on' : ''}"></span>`).join('');
    return `<div class="skcard"><div class="ic">${p.icon}</div><div style="flex:1"><div class="nm">${p.n}<span class="pips">${pips}</span></div><div class="ds">${p.d}</div>
      <div class="acts"><button class="btn mini gold" ${r < 5 && P.pts > 0 ? '' : 'disabled'} onclick="spendPt('${p.id}',true)">+ อัพ</button></div></div></div>`;
  }).join('');
  const cost = 50 * P.level, learned = Object.keys(P.skills).length;
  $('panelBody').innerHTML = head(`📖 สกิล & พาสซีฟ — ${c.icon} ${c.n}`) + `<div class="pts">แต้มคงเหลือ: ${P.pts} <span style="color:#889;font-size:12px;font-weight:400">(1 แต้ม/เลเวลจนถึง Lv.20 แล้ว 2 แต้ม/เลเวล · +1 แต้มเมื่อพิชิตบอสแต่ละตัวครั้งแรก · สกิลสูงสุด 5 แต้ม · เรียนแล้ว ${learned}/${c.skills.length})</span></div>
    <div class="title2" style="margin-top:8px">Hotbar 10 ช่อง — คลิกช่องเพื่อเลือก แล้วกด "ใส่ช่อง" ที่สกิล (ช่อง: เมาส์ขวา, Q, E, R, 1–6)</div>
    <div class="hbrow">${bar}</div>
    <div class="presets"><span>บิลด์ที่บันทึก (กด <kbd>7</kbd> <kbd>8</kbd> <kbd>9</kbd> สลับระหว่างเล่น):</span>${[0, 1, 2].map(i => { const pr = P.presets[i]; const ic = pr ? pr.slots.filter(Boolean).slice(0, 5).map(id => SK[id] ? SK[id].icon : '').join('') : '— ว่าง —';
      return `<div class="prs"><b>${i + 1}</b><i>${ic}</i><button class="btn mini" onclick="savePreset(${i});renderSkills()">💾 บันทึก</button><button class="btn mini" ${pr ? '' : 'disabled'} onclick="loadPreset(${i})">โหลด</button></div>`; }).join('')}</div>
    <div class="skwrap"><div class="skcol" style="min-width:560px"><div class="title2">สกิลแอคทีฟ (${c.skills.length})</div><div class="skgrid">${skCards}</div></div>
    <div class="skcol" style="max-width:400px;min-width:300px"><div class="title2">พาสซีฟ</div>${passCards}
    ${paragonHTML()}
    <div class="title2" style="margin-top:12px">⚗ ปฏิกิริยาธาตุ (Synergy)</div>
    <div class="rxlist">${Object.values(REACTIONS).map(r => `<div><b style="color:${r.col}">${r.n}</b> — ${r.d}</div>`).join('')}</div>
    <div style="margin-top:12px"><button class="btn red" onclick="respec()" ${P.gold >= cost ? '' : 'disabled'}>↺ รีเซ็ตแต้มทั้งหมด (${fmt(cost)} ทอง)</button></div></div></div>`;
}
function pickSlot(i) { selSlot = selSlot === i ? null : i; renderSkills(); }
function unslot(i) { P.slots[i] = null; renderSkills(); }
function assignSkill(id) {
  let i = selSlot; if (i == null) i = P.slots.indexOf(null);
  if (i < 0) { toast('Hotbar เต็ม — เลือกช่องที่จะแทนที่ก่อน', '#ffb060'); return; }
  const cur = P.slots.indexOf(id); if (cur >= 0) P.slots[cur] = null;
  P.slots[i] = id; selSlot = null; renderSkills();
}
function spendPt(id, passive) {
  if (P.pts <= 0) return;
  const tbl = passive ? P.pass : P.skills;
  if ((tbl[id] || 0) >= 5) return;
  if (!passive && P.level < SK[id].lvl) return;
  tbl[id] = (tbl[id] || 0) + 1; P.pts--;
  if (!passive && tbl[id] === 1 && !P.slots.includes(id)) { const i = P.slots.indexOf(null); if (i >= 0) P.slots[i] = id; }
  recalc(); sfx('pick'); renderSkills();
}
function respec() {
  const cost = 50 * P.level; if (P.gold < cost) return;
  P.gold -= cost; let total = 0;
  for (const k in P.skills) total += P.skills[k]; for (const k in P.pass) total += P.pass[k];
  P.pts += total; P.skills = {}; P.pass = {}; P.slots = Array(10).fill(null); recalc();
  toast('รีเซ็ตแต้มแล้ว จัดบิลด์ใหม่ได้เลย', '#9fe'); renderSkills();
}

/* ----- pause ----- */
function renderPause() {
  const cps = []; for (let f = 1; f <= P.maxFloor; f += 5) cps.push(f);
  $('panelBody').innerHTML = head('⚙ เมนู') + `<div class="pauselist">
    <button class="btn" onclick="closePanel()">▶ เล่นต่อ</button>
    <div class="cpgrid"><button class="btn gold" onclick="startHub()">🛡 กลับบังเกอร์</button><button class="btn gold" onclick="openPanel('warp')">🌀 วาร์ปไปแมพฟาร์ม (V)</button>${G && G.tiles && !G.hub ? `<button class="btn" onclick="openPanel('map')">🗺 แผนที่ (N)</button>` : ''}</div>
    <div><div class="title2">เดินทางไปชั้น (เช็คพอยต์ที่เคยถึง) — ฟาร์มชั้นที่เหมาะกับบิลด์</div><div class="cpgrid">${cps.map(f => `<button class="btn mini ${G && 1 + 5 * Math.floor((G.floor - 1) / 5) === f ? 'on' : ''}" onclick="travelTo(${f})">ชั้น ${f}${f % 5 === 1 && f > 1 ? '' : ''}</button>`).join('')}</div>
    <div style="font-size:11px;color:#778;margin-top:4px">บอสอยู่ที่ชั้น 5, 10, 15, 20… (ทุก 5 ชั้น) · ถึงชั้นสูงสุดแล้ว: ${P.maxFloor}</div></div>
    <div><div class="title2">🔥 ระดับความยาก Torment — ศัตรูแข็งขึ้น แต่ XP ทอง และของดรอปดีขึ้น (มีผลทันที เริ่มชั้นนี้ใหม่)</div>
      <div class="cpgrid">${Array.from({length: (P.torMax || 0) + 1}, (_, t) => `<button class="btn mini ${(P.tor || 0) === t ? 'on' : ''}" onclick="setTor(${t})">${t ? 'T' + t : 'ปกติ'}</button>`).join('')}</div>
      <div style="font-size:11px;color:#778;margin-top:4px">ปลดล็อกขั้นถัดไปโดยพิชิตบอสตั้งแต่ชั้น 10 ขึ้นไปในความยากสูงสุดที่ปลดแล้ว (ตอนนี้ปลดถึง T${P.torMax || 0}/10) · ดาเมจศัตรู ×${Math.pow(1.2, P.tor || 0).toFixed(1)} · HP ×${Math.pow(1.35, P.tor || 0).toFixed(1)} · ของดรอป +${2 * (P.tor || 0)} ilvl</div></div>
    <div><div class="title2">🌀 Rift — ด่านจับเวลา 4 นาที ศัตรูหนาแน่น + บอสผู้พิทักษ์ ได้ของระดับตำนาน 2 ชิ้น (ความยากอิงชั้นสูงสุด ${P.maxFloor})</div>
      <div class="cpgrid">${Array.from({length: Math.min(12, (P.riftBest || 0) + 1)}, (_, i) => `<button class="btn mini" title="${riftMuts(i + 1).map(m => MUTS[m].n + ': ' + MUTS[m].d).join('\n')}" onclick="startRift(${i + 1})" ${P.maxFloor < 5 ? 'disabled' : ''}>Rift ${i + 1} ${riftMuts(i + 1).map(m => MUTS[m].icon).join('')}</button>`).join('')}</div>
      ${P.maxFloor < 5 ? '<div style="font-size:11px;color:#a77">ต้องถึงชั้น 5 ก่อน</div>' : `<div style="font-size:11px;color:#778;margin-top:4px">Rift สูงสุดที่ผ่านแล้ว: ${P.riftBest || 0} · ตัวปรับของวันนี้เหมือนกันทุกคน เปลี่ยนทุกวัน (UTC) · ตัวปรับยิ่งเยอะ ของยิ่งดี</div>`}
      <div style="font-size:11px;color:#99a;margin-top:3px">${Object.values(MUTS).map(m => m.icon + ' ' + m.n + ' — ' + m.d).join(' &nbsp;|&nbsp; ')}</div></div>
    <button class="btn ${SETTINGS.sound ? 'on' : ''}" onclick="SETTINGS.sound=!SETTINGS.sound;renderPause()">เสียงเอฟเฟกต์: ${SETTINGS.sound ? 'เปิด' : 'ปิด'}</button>
    <button class="btn ${SETTINGS.music ? 'on' : ''}" onclick="toggleMusic();renderPause()">ดนตรี: ${SETTINGS.music ? 'เปิด' : 'ปิด'}</button>
    <button class="btn ${TOUCH.on ? 'on' : ''}" onclick="SETTINGS.touch=!TOUCH.on;detectTouch();renderPause()">โหมดสัมผัส (มือถือ): ${TOUCH.on ? 'เปิด' : 'ปิด'}</button>
    <button class="btn ${SETTINGS.autoSalvage ? 'on' : ''}" onclick="SETTINGS.autoSalvage=!SETTINGS.autoSalvage;renderPause()">ขายของธรรมดาอัตโนมัติ: ${SETTINGS.autoSalvage ? 'เปิด' : 'ปิด'}</button>
    <button class="btn" onclick="saveGame();toast('บันทึกแล้ว','#9f9');closePanel()">💾 บันทึก</button>
    <button class="btn red" onclick="toTitle()">🚪 บันทึกและกลับหน้าหลัก</button></div>`;
}

/* ---------- warp + world map ---------- */
function renderWarp() {
  const cur = G && G.map ? G.map.id : 0;
  const col = r => `<div class="wcol" style="--c:${REGIONS[r].col}"><h3>${REGIONS[r].th}<small>${REGIONS[r].n}</small></h3>${MAPS.filter(m => m.region === r).map(m => {
    const lv = mapLv(m), hard = lv > P.level + 6, easy = lv < P.level - 14;
    return `<div class="wcard ${cur === m.id ? 'here' : ''} ${hard ? 'hard' : ''} ${easy ? 'easy' : ''}" onclick="startMap(${m.id})"><div class="wh"><b>${m.id}. ${m.th}</b><span>Lv.${lv}</span></div><div class="wn">${m.n} · ${m.W}×${m.H}</div><div class="wm">${m.mobs.map(x => ET[x].n).join(' · ')}${m.boss ? ' <i>👑 บอส</i>' : ''}</div></div>`;
  }).join('')}</div>`;
  $('panelBody').innerHTML = head('🌀 ประตูมิติ — เลือกแมพฟาร์ม (เดินทางฟรี)') + `<div style="margin:6px 0 10px"><button class="btn gold" onclick="startHub()">🛡 บังเกอร์ศูนย์รวม (ปลอดภัย)</button> <span style="font-size:12px;color:#99a">มอนสเตอร์เกิดใหม่เรื่อยๆ · ยิ่งเลเวลแมพสูง ยิ่งได้ XP/ไอเทมดี · 🟥 = อันตรายเกินเลเวลคุณ</span></div><div class="wgrid">${REGION_ORDER.map(col).join('')}</div>`;
}
function renderMapPanel() {
  if (!G || !G.tiles) { closePanel(); return; }
  const nm = G.hub ? 'บังเกอร์' : `${G.map.id}. ${G.map.th} (${G.map.n})`;
  $('panelBody').innerHTML = head('🗺 แผนที่ — ' + nm) + `<canvas id="bigmap" style="width:100%;max-height:70vh;image-rendering:pixelated;background:#000;border:1px solid #444"></canvas><div style="font-size:12px;color:#99a;margin-top:6px">🟩 คุณ · 🟥 มอนสเตอร์ · 🟨 ช่องว่าง/อีเวนต์ · 🔵 แท่นวาร์ป/ประตู · 👑 บอส</div>`;
  const cv = $('bigmap'), Z = Math.max(2, Math.min(6, Math.floor(1100 / G.TW)));
  cv.width = G.TW * Z; cv.height = G.TH * Z; const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(G.mini, 0, 0, cv.width, cv.height);
  const px = v => v / TS * Z;
  for (const e of G.enemies) { if (e.dummy) continue; x.fillStyle = e.gob ? '#ffd34d' : e.boss ? '#ff40ff' : e.champ ? '#ffb030' : '#e04040'; const s = e.boss ? 9 : e.champ ? 4 : 2; x.fillRect(px(e.x) - s / 2, px(e.y) - s / 2, s, s); }
  for (const pr of G.props) { x.fillStyle = pr.used ? '#555' : pr.k === 'chest' ? '#e08a40' : SHRINES[pr.type].col; x.fillRect(px(pr.x) - 3, px(pr.y) - 3, 6, 6); }
  for (const pd of (G.pads || [])) { x.fillStyle = pd.col; x.beginPath(); x.arc(px(pd.x), px(pd.y), 5, 0, TAU); x.fill(); x.strokeStyle = '#000'; x.stroke(); }
  x.fillStyle = '#5aff8a'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.arc(px(P.x), px(P.y), 6, 0, TAU); x.fill(); x.stroke();
}

/* ---------- death / title ---------- */
function setTor(t) { P.tor = t; closePanel(); goWhere(whereNow()); }
function showDeath() { if (G.tiles) { $('deadTxt').textContent = `${G.hub ? 'บังเกอร์' : G.map.th} — คุณจะถูกส่งกลับบังเกอร์ (ไอเทมและเลเวลยังอยู่)`; $('dead').classList.remove('hidden'); return; } $('deadTxt').textContent = `ชั้น ${G.floor} · ${G.zone.th} — คุณจะเริ่มใหม่ที่ชั้น ${1 + 5 * Math.floor((G.floor - 1) / 5)} (ไอเทมและเลเวลยังอยู่)`; $('dead').classList.remove('hidden'); }
function hideDeath() { $('dead').classList.add('hidden'); }
function toTitle() { saveGame(); if (NET.on) { NET.lastSave = 0; netFlush(true); netClose(); } closePanel(); mode = 'title'; G = null; $('title').classList.remove('hidden'); $('hud').style.display = 'none'; renderTitle(); }
function startPlaying() {
  $('title').classList.add('hidden'); $('hud').style.display = ''; mode = 'play'; slotKey = '';
  startHub();
  toast('คลิกซ้ายโจมตี · กด T เพื่อเรียนสกิลเมื่อได้แต้ม · F ดื่มยา', '#cde');
}
function renderTitle() {
  if (NET.on) { renderTitleOnline(); return; }
  const sv = loadSave();
  $('contBox').innerHTML = sv ? `<button class="btn big" style="background:#2a4a2a;border-color:#6a6" onclick="continueGame()">▶ เล่นต่อ — ${CLASSES[sv.P.cls].icon} ${CLASSES[sv.P.cls].n} Lv.${sv.P.level} (ชั้นสูงสุด ${sv.P.maxFloor})</button>` : '';
  $('classes').innerHTML = Object.entries(CLASSES).map(([id, c]) => `<div class="ccard" style="--c:${c.col}" onclick="pickClass('${id}')"><div class="ci">${c.icon}</div><h3>${c.n}</h3><div class="th">${c.th}</div><div class="st">${c.style}</div><p>${c.desc}</p><div class="sk">สกิล ${c.skills.length}: ${c.skills.slice(0, 12).map(s => s.icon).join(' ')} …</div></div>`).join('');
}
let pendingClass = null;
function pickClass(id) {
  if (!NET.on && loadSave() && pendingClass !== id) { pendingClass = id; toast('⚠ มีเซฟเก่าอยู่ — คลิกคลาสอีกครั้งเพื่อเริ่มใหม่ (เซฟเก่าจะถูกทับ)', '#ffb060'); return; }
  pendingClass = null; newPlayer(id); startPlaying();
}
function continueGame() {
  if (NET.on) { if (!NET.srvChar) return; let st = {}; try { st = JSON.parse(localStorage.getItem(SAVE_KEY + '_set') || '{}'); } catch (e) {} loadGame({P: JSON.parse(JSON.stringify(NET.srvChar)), settings: st}); startPlaying(); return; }
  const sv = loadSave(); if (!sv) return; loadGame(sv); startPlaying();
}
function renderTitleOnline() {
  const cards = Object.entries(CLASSES).map(([id, c]) => `<div class="ccard" style="--c:${c.col}" onclick="pickClass('${id}')"><div class="ci">${c.icon}</div><h3>${c.n}</h3><div class="th">${c.th}</div><div class="st">${c.style}</div><p>${c.desc}</p><div class="sk">สกิล ${c.skills.length}: ${c.skills.slice(0, 12).map(s => s.icon).join(' ')} …</div></div>`).join('');
  if (!NET.tok) {
    $('contBox').innerHTML = `<div class="login"><h3>🌐 เข้าสู่ระบบออนไลน์</h3><input id="lgName" placeholder="ชื่อผู้ใช้ (3–16 ตัว)" maxlength="16" autocomplete="username"><input id="lgPass" type="password" placeholder="รหัสผ่าน (อย่างน้อย 6 ตัว)" maxlength="64" autocomplete="current-password" onkeydown="if(event.key==='Enter')netAuth('login')"><div><button class="btn big" style="background:#2a4a2a;border-color:#6a6" onclick="netAuth('login')">เข้าสู่ระบบ</button> <button class="btn" onclick="netAuth('register')">สมัครใหม่</button></div><div id="lgMsg" class="lgmsg"></div></div>`;
    $('classes').innerHTML = ''; document.querySelector('#title .hint').textContent = 'ตัวละครและไอเทมถูกเก็บบนเซิร์ฟเวอร์ผูกกับบัญชีของคุณ'; return;
  }
  const c = NET.srvChar;
  $('contBox').innerHTML = `<div class="login"><div>👤 <b>${NET.name}</b> <button class="btn mini" onclick="netLogout()">ออกจากระบบ</button></div>` + (c ? `<button class="btn big" style="background:#2a4a2a;border-color:#6a6" onclick="continueGame()">▶ เล่นต่อ — ${CLASSES[c.cls].icon} ${CLASSES[c.cls].n} Lv.${c.level} (ชั้นสูงสุด ${c.maxFloor})</button> <button class="btn mini red" onclick="netWipe()">ลบตัวละครเพื่อเริ่มใหม่</button>` : '') + `</div>`;
  document.querySelector('#title .hint').textContent = c ? 'บัญชีนี้มีตัวละครแล้ว (1 บัญชี = 1 ตัวละคร)' : 'เลือกคลาสเพื่อสร้างตัวละครของบัญชีนี้';
  $('classes').innerHTML = c ? '' : cards;
}

/* boot */
$('hud').style.display = 'none';
renderTitle();
