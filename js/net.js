'use strict';
/* ============================================================
   RIFTBOUND — online layer (only active when served by the Cloudflare Worker)
   - account login (name + password), character stored on the server
   - save requests are validated server-side (see server/src/validate.js)
   - map rooms: see other players, chat
   When /api/ping is not answered (file:// or a plain static host) the game stays fully offline.
   ============================================================ */
const NET = {sync: false, host: true, guest: false, rem: false, atk: null, fxq: [], dq: [], ds: [], sent: new Set(), need: false, fullT: 0, snapT: 0, on: false, tok: null, name: null, srvChar: null, ws: null, room: null, want: null, myId: null, others: new Map(), dirty: false, inflight: false, lastSave: 0, retry: 0, sendT: 0, lastSent: '', chatT: 0};
try { NET.tok = localStorage.getItem('rb_tok'); } catch (e) {}

async function api(path, body) {
  const r = await fetch('/api/' + path, {method: body ? 'POST' : 'GET', headers: Object.assign({'content-type': 'application/json'}, NET.tok ? {authorization: 'Bearer ' + NET.tok} : {}), body: body ? JSON.stringify(body) : undefined, keepalive: !!body});
  let j = null; try { j = await r.json(); } catch (e) {}
  return {status: r.status, j: j || {}};
}
async function netProbe() {
  if (location.protocol === 'file:') { NET.on = false; return; }
  try { const r = await fetch('/api/ping', {cache: 'no-store'}); const j = await r.json(); NET.on = !!(j && j.riftbound === 1); } catch (e) { NET.on = false; }
  if (NET.on && NET.tok) {
    const {status, j} = await api('me');
    if (status === 200 && j.ok) { NET.name = j.name; NET.srvChar = j.char; } else { NET.tok = null; try { localStorage.removeItem('rb_tok'); } catch (e) {} }
  }
  const cb = document.getElementById('chatBtn'); if (cb) cb.style.display = NET.on ? '' : 'none';
  renderTitle();
}

/* ---------- login ---------- */
async function netAuth(kind) {
  const name = $('lgName').value.trim(), pass = $('lgPass').value, msg = $('lgMsg'); msg.textContent = '…';
  try {
    const {status, j} = await api(kind, {name, pass});
    if (status !== 200 || !j.ok) { msg.textContent = j.error || ('เชื่อมต่อไม่สำเร็จ (' + status + ')'); return; }
    NET.tok = j.token; NET.name = j.name; NET.srvChar = j.char; try { localStorage.setItem('rb_tok', j.token); } catch (e) {}
    renderTitle();
  } catch (e) { msg.textContent = 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'; }
}
function netLogout() { NET.tok = null; NET.name = null; NET.srvChar = null; try { localStorage.removeItem('rb_tok'); } catch (e) {} netClose(); renderTitle(); }
async function netWipe() {
  if (!confirm('ลบตัวละครนี้ถาวรเพื่อเริ่มใหม่? (เลิกทำไม่ได้)')) return;
  const {status} = await api('wipe', {confirm: 'DELETE'}); if (status === 200) { NET.srvChar = null; renderTitle(); }
}

/* ---------- saving ---------- */
function netPayload() {
  const {cls, level, xp, pts, gold, skills, pass, slots, inv, eq, potions, kills, maxFloor, cp, presets, tor, torMax, lastMap, bossClaimed, riftBest, para, pxp, ppts, pstat} = P;
  return {cls, level, xp, pts, gold, skills, pass, slots, inv, eq, potions, kills, maxFloor, cp, presets, tor, torMax, lastMap: lastMap || 0, bossClaimed, riftBest, para, pxp, ppts, pstat};
}
let _saveTimer = 0;
function netQueueSave() { NET.dirty = true; netFlush(false); }
async function netFlush(force) {
  if (!NET.on || !NET.tok || !P || !NET.dirty || NET.inflight) return;
  const wait = NET.lastSave + 6000 - Date.now();
  if (!force && wait > 0) { if (!_saveTimer) _saveTimer = setTimeout(() => { _saveTimer = 0; netFlush(false); }, wait + 50); return; }
  NET.dirty = false; NET.inflight = true; NET.lastSave = Date.now();
  try {
    const {status, j} = await api('save', {char: netPayload()});
    if (status === 200 && j.ok) NET.srvChar = null;      // stored; refetched on next login
    else if (status === 200 && j.soft) NET.dirty = true;
    else if (status === 401) { toast('⚠ หมดเวลาการเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่', '#ff8a8a'); netLogout(); if (mode !== 'title') toTitle(); }
    else if (status === 422) {
      toast('⚠ เซิร์ฟเวอร์ปฏิเสธข้อมูลตัวละคร: ' + (j.error || ''), '#ff8a8a');
      if (j.char) { loadGame({P: JSON.parse(JSON.stringify(j.char)), settings: SETTINGS}); startHub(); toast('คืนค่าตัวละครจากเซิร์ฟเวอร์แล้ว', '#ffb060'); }
      else { NET.dirty = false; toTitle(); }
    } else NET.dirty = true;
  } catch (e) { NET.dirty = true; }
  NET.inflight = false;
}
addEventListener('beforeunload', () => { if (NET.on && NET.dirty) { NET.lastSave = 0; netFlush(true); } });

/* ---------- rooms ---------- */
function netRoleReset() { NET.sync = false; NET.host = true; NET.guest = false; NET.sent.clear(); NET.fxq.length = NET.dq.length = NET.ds.length = 0; if (G) G.guest = false; }
function netClose() { const w = NET.ws; NET.ws = null; NET.room = null; NET.want = null; NET.others.clear(); netRoleReset(); if (w) { try { w.close(); } catch (e) {} } }
function netJoin(room) {
  NET.want = room;
  if (!NET.on || !NET.tok || !room) { const w = NET.ws; NET.ws = null; NET.room = null; NET.others.clear(); netRoleReset(); if (w) try { w.close(); } catch (e) {} return; }
  if (room === NET.room && NET.ws && NET.ws.readyState <= 1) return;
  const old = NET.ws; NET.ws = null; if (old) try { old.close(); } catch (e) {}
  NET.others.clear(); netRoleReset(); NET.room = room; NET.retry = 0; netConnect(room);
}
async function netConnect(room) {
  if (NET.want !== room) return;
  if (NET.dirty) await netFlush(true);                 // the server needs a stored character before it lets us in
  for (let i = 0; NET.inflight && i < 60; i++) await new Promise(r => setTimeout(r, 100));     // ...and the save that is already on its way must have landed
  if (NET.want !== room) return;
  let ws; try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/ws?room=' + encodeURIComponent(room) + '&t=' + encodeURIComponent(NET.tok)); } catch (e) { return; }
  NET.ws = ws;
  ws.onmessage = ev => { if (NET.ws !== ws) return; let m; try { m = JSON.parse(ev.data); } catch (e) { return; } try { netMsg(m); } catch (e) { console.error('net', e); } };
  ws.onclose = ev => {
    if (NET.ws !== ws) return; NET.ws = null; NET.others.clear();
    if (NET.guest && G && G.tiles) { netWipeWorld(); G.hostPending = Date.now(); }    // lost the host's world: wait for the reconnect to decide who simulates
    NET.sync = false; NET.host = true; NET.guest = false; if (G) G.guest = false;
    if (ev.code === 4000) { toast('บัญชีนี้เข้าสู่ระบบจากที่อื่น', '#ff8a8a'); NET.want = null; return; }
    if (NET.want === room && NET.retry < 8) setTimeout(() => { if (NET.want === room && !NET.ws) netConnect(room); }, Math.min(10000, 1500 * ++NET.retry));
  };
  ws.onopen = () => { NET.retry = 0; NET.lastSent = ''; };
}
function netMsg(m) {
  if (m.t === 'hello') {
    NET.myId = m.i; NET.others.clear(); for (const p of m.players) netAdd(p);
    NET.sync = !!m.sim && !!G && !!G.tiles; NET.host = !!m.host; NET.guest = NET.sync && !NET.host; NET.sent.clear();
    if (NET.sync) { if (NET.host) { if (G.hostPending) hostSpawnWorld(); G.guest = false; } else netWipeWorld(); }
  }
  else if (m.t === 'host') { if (!NET.sync) return; NET.host = true; NET.guest = false; netRestore(m.snap); NET.need = true; toast('คุณเป็นผู้ควบคุมมอนสเตอร์ของแมพนี้', '#9fe'); }
  else if (m.t === 'unhost') { if (!NET.sync) return; NET.host = false; NET.guest = true; netWipeWorld(); }
  else if (m.t === 'need') NET.need = true;
  else if (m.t === 'ep') netApplyEp(m);
  else if (m.t === 'es') netApplyEs(m);
  else if (m.t === 'rm') { if (NET.guest && G) for (const id of m.i || []) { const e = G.emap.get(id); if (e) { e.dead = true; e.hp = 0; } } }
  else if (m.t === 'die') { if (NET.guest && G) { const e = G.emap.get(m.i); if (e) puppetDie(e); } }
  else if (m.t === 'fx') { if (NET.guest && G) for (const f of m.l || []) try { netApplyFx(f); } catch (e) {} }
  else if (m.t === 'hit') { if (G && P && mode === 'play') hurtPlayer(+m.d || 0, null); }
  else if (m.t === 'dq') { if (netSim()) netApplyDq(m); }
  else if (m.t === 'chest') { if (netSim() && Number.isFinite(m.x) && Number.isFinite(m.y) && m.x > 0 && m.y > 0 && m.x < G.w && m.y < G.h) ambush(m.x, m.y); }
  else if (m.t === 'join') netAdd(m);
  else if (m.t === 'leave') NET.others.delete(m.i);
  else if (m.t === 'p') { const o = NET.others.get(m.i); if (o) { const nw = performance.now(), g2 = (nw - (o.pt || 0)) / 1000; if (o.pt && g2 > .04 && g2 < .6) { o.vx = (m.x - o.tx) / g2; o.vy = (m.y - o.ty) / g2; const sp = Math.hypot(o.vx, o.vy); if (sp > 900) { o.vx *= 900 / sp; o.vy *= 900 / sp; } } else o.vx = o.vy = 0; o.pt = nw; o.tx = m.x; o.ty = m.y; o.f = m.f; o.a = m.a; o.dd = m.d; } }
  else if (m.t === 'k') { const o = NET.others.get(m.i); if (o) { o.kt = Date.now(); o.ka = m.a; try { netGhost(o, m); } catch (e) {} } }
  else if (m.t === 'c') { chatLine(m.n, m.m, m.i === NET.myId); const o = NET.others.get(m.i); if (o) { o.bub = m.m; o.bt = Date.now(); } }
}
function netAdd(p) { NET.others.set(p.i, {id: p.i, n: p.n, cls: p.c, l: p.l, x: p.x, y: p.y, tx: p.x, ty: p.y, f: 0, a: 0, kt: 0, bub: '', bt: 0}); }
setInterval(() => {
  if (!NET.ws || NET.ws.readyState !== 1 || !G || !P || (mode !== 'play' && mode !== 'dead')) return;
  const s = JSON.stringify({t: 'p', x: Math.round(P.x), y: Math.round(P.y), f: Math.round(P.face * 100) / 100, a: P.castT > 0 || P.dash ? 1 : 0, d: P.hp <= 0 ? 1 : 0}), now = Date.now();
  if (s !== NET.lastSent || now - NET.sendT > 1500) { NET.lastSent = s; NET.sendT = now; NET.ws.send(s); }
}, 150);
{ // let other players see when we cast (they replay a damage-free copy of the skill's visuals)
  const kmsg = (id, r) => { if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify({t: 'k', a: Math.round(aimA() * 100) / 100, s: id, r: r | 0, tx: Math.round(mouse.wx), ty: Math.round(mouse.wy)})); };
  const _cs = castSkill, _pb = playerBasic;
  castSkill = function (id) { const r = _cs.apply(this, arguments); if (r) kmsg(id, skillRank(id)); return r; };
  playerBasic = function () { const b = P.bcd; const r = _pb.apply(this, arguments); if (b <= 0 && P.bcd > 0) kmsg('~', 1); return r; };
}
/* a damage-free replay of another player's skill: rings, arcs, harmless projectiles, ghost minions */
function netGhost(o, m) {
  if (!G || !G.vfx || G.vfx.length > 80 || mode === 'dead') return;
  const id = String(m.s || ''), basic = id === '~', cc = basic ? CLASSES[o.cls] : null;
  const sk = basic ? (cc && cc.basic) : (Object.prototype.hasOwnProperty.call(SK, id) ? SK[id] : null);
  if (!sk) return;
  let q; try { q = sk.p(basic ? undefined : clamp(m.r | 0, 1, 15)); } catch (e) { return; }
  if (!q) return;
  const a = +m.a || 0, el = ELEM[q.el], col = q.col || (el ? el.c : '#fff'), X = () => o.tx, Y = () => o.ty;
  const tp = rng => { rng = rng || 300; let dx = (Number.isFinite(m.tx) ? m.tx : o.tx + Math.cos(a) * rng) - o.tx, dy = (Number.isFinite(m.ty) ? m.ty : o.ty + Math.sin(a) * rng) - o.ty; const d = Math.hypot(dx, dy) || 1, k = Math.min(1, rng / d); return {x: o.tx + dx * k, y: o.ty + dy * k}; };
  switch (sk.kind) {
    case 'arc': { const rg = q.range || 80; vfxArc(X(), Y(), a, rg, q.arc || 2, col, .16); fxPlay('slash', X() + Math.cos(a) * rg * .55, Y() + Math.sin(a) * rg * .55, Math.max(.9, rg / 62), .22, 0, a);
      for (let i = 1; i < Math.min(q.hits || 1, 4); i++) later(i * .11, () => { vfxArc(o.tx, o.ty, a, rg, q.arc || 2, col, .16); }); break; }
    case 'proj': {
      const n = Math.min(q.n || 1, 14), waves = Math.min(q.waves || 1, 4), full = q.spread >= TAU - .01;
      const g = Object.assign({}, q, {coef: 0, aoe: 0, pulse: null, split: 0, homing: 0, ret: 0, pierce: 0, crit: 0});
      const fire = w => { for (let i = 0; i < n; i++) { const ang = q.rand ? a + (Math.random() - .5) * q.spread : full ? a + TAU * i / n + (w ? TAU / n / 2 : 0) : a + (n > 1 ? (i / (n - 1) - .5) * q.spread : 0); spawnProj(o.tx + Math.cos(ang) * 18, o.ty + Math.sin(ang) * 18, ang, g, {ghost: true, pierce: 0}); } };
      fire(0); for (let w = 1; w < waves; w++) later(w * (q.wi || .25), () => fire(w)); break; }
    case 'nova': for (let w = 0; w < Math.min(q.waves || 1, 4); w++) later(w * .26, () => vfxRing(o.tx, o.ty, q.radius || 120, col, .45, 8)); break;
    case 'zone': {
      const t = q.at === 'self' ? {x: o.tx, y: o.ty} : tp(q.range), cnt = Math.min(q.count || 1, 6), rad = q.radius || 90;
      for (let i = 0; i < cnt; i++) later(i * (q.stag || .12) + (q.delay || 0), () => { const ox = cnt > 1 ? rnd(-(q.spread || 60), q.spread || 60) : 0, oy = cnt > 1 ? rnd(-(q.spread || 60), q.spread || 60) : 0; vfxRing(t.x + ox, t.y + oy, rad, col, .45, 6); burst(t.x + ox, t.y + oy, col, 8, 120, .5, 3); });
      if (q.dur && q.tick) for (let k = 1; k <= Math.min(8, Math.floor(q.dur / q.tick)); k++) later((q.delay || 0) + k * q.tick, () => vfxRing(t.x, t.y, rad, col, .3, 3));
      break; }
    case 'dash': burst(o.tx, o.ty, col, 10, 140, .4, 3); for (let k = 1; k < 5; k++) later(k * .04, () => burst(o.tx, o.ty, col, 5, 80, .3, 2.5)); break;
    case 'buff': vfxRing(X(), Y(), 60, q.col || '#fff', .5, 6); if (q.shield || q.inv) later(.1, () => vfxRing(o.tx, o.ty, 44, '#9fe', .5, 4)); break;
    case 'spin': { const nn = Math.min(10, Math.floor((q.dur || 1) / .2)); for (let k = 0; k < nn; k++) later(k * .2, () => vfxRing(o.tx, o.ty, (q.radius || 90), col, .25, 5)); break; }
    case 'blink': case 'step': burst(o.tx, o.ty, col, 14, 150, .4, 3); vfxRing(X(), Y(), q.radius || 90, col, .35, 5); later(.12, () => { burst(o.tx, o.ty, col, 14, 150, .4, 3); vfxRing(o.tx, o.ty, q.radius || 90, col, .3, 5); }); break;
    case 'chain': { const t = tp(300); vfxBolt(X(), Y(), t.x, t.y, col); break; }
    case 'strikes': case 'mark': { const t = tp(q.range || 300); vfxRing(t.x, t.y, q.radius || 60, col, .5, 5); break; }
    case 'summon': {
      const cap = Math.min(q.cap || q.n || 1, 6), mine = G.minions.filter(mm => mm.ghost === o.id && mm.type === q.type);
      const T = {skel: 11, golem: 24, mage: 10, hound: 9, totem: 12}[q.type] || 10;
      for (let i = 0; i < Math.min(q.n || 1, 4); i++) {
        if (mine.length + i >= cap) { const old = G.minions.find(mm => mm.ghost === o.id && mm.type === q.type); if (old) G.minions.splice(G.minions.indexOf(old), 1); }
        const ang = rnd(0, TAU), tt = q.type === 'totem' ? tp(260) : {x: o.tx + Math.cos(ang) * 40, y: o.ty + Math.sin(ang) * 40};
        G.minions.push({type: q.type, x: tt.x, y: tt.y, r: T, hp: 1, max: 1, coef: 0, life: Math.min(q.dur || 10, 30), acd: 0, spd: q.type === 'hound' ? 300 : q.type === 'golem' ? 150 : 190, atk: 0, gol: q.type === 'golem', el: q.el || 'shadow', sk: sk.id, ghost: o.id, cls: o.cls, wx: rnd(-80, 80), wy: rnd(-80, 80)});
        burst(tt.x, tt.y, '#c58bff', 8, 100, .5, 3);
      }
      break; }
  }
}

/* ---------- chat ---------- */
function chatLine(n, m, me) {
  const log = $('chatLog'); if (!log) return;
  const d = document.createElement('div'); d.className = 'cl' + (me ? ' me' : ''); const b = document.createElement('b'); b.textContent = n + ': '; d.appendChild(b); d.appendChild(document.createTextNode(m));
  log.appendChild(d); while (log.children.length > 9) log.removeChild(log.firstChild);
  setTimeout(() => d.classList.add('old'), 14000);
}
function netChatOpen() {
  if (!NET.on || !NET.ws) { toast('แชทใช้ได้เมื่อออนไลน์ในบังเกอร์หรือแมพ', '#aaa'); return; }
  for (const k in keys) keys[k] = false; mouse.l = mouse.r = false;
  const i = $('chatIn'); i.style.display = 'block'; i.value = ''; i.focus();
}
function netChatClose() { const i = $('chatIn'); i.style.display = 'none'; i.blur(); }
document.addEventListener('keydown', e => {
  if (!e.target || e.target.id !== 'chatIn') return;
  e.stopPropagation();
  if (e.key === 'Enter') { const t = e.target.value.trim(); if (t && NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify({t: 'c', m: t})); netChatClose(); e.preventDefault(); }
  else if (e.key === 'Escape') netChatClose();
}, true);

/* ---------- drawing other players (called from render.js) ---------- */
function drawOther(o) {
  const c = lx, ex = Math.min(.25, (performance.now() - (o.pt || 0)) / 1000), gx = o.tx + (o.vx || 0) * ex, gy = o.ty + (o.vy || 0) * ex; o.x += (gx - o.x) * .3; o.y += (gy - o.y) * .3;
  const {x, y} = o, r = 13, fy = y + r * .75, set = classSprite(o.cls), moving = Math.hypot(o.tx - o.x, o.ty - o.y) > 4, ph = Math.floor(G.t * 9) % 2, dir = Math.cos(o.f) >= 0 ? 1 : -1;
  c.fillStyle = 'rgba(0,0,0,.45)'; ell(c, x, fy, r * 1.1, r * .45); c.fill();
  c.strokeStyle = '#6fd0ff'; c.globalAlpha = .55; c.lineWidth = 3; ell(c, x, fy, r + 7, (r + 7) * .45); c.stroke(); c.globalAlpha = 1;
  const yoff = moving && ph ? -PS : 0, wa = o.a ? o.f : (dir > 0 ? -.9 : Math.PI + .9);
  drawSpr(c, set, x, fy + yoff, {frame: moving ? ph : 0});
  drawWeapon(c, o.cls, x + dir * 11, fy - 21 + yoff, wa);
  const age = Date.now() - o.kt; if (age < 280) { c.strokeStyle = CLASSES[o.cls] ? CLASSES[o.cls].col : '#fff'; c.globalAlpha = 1 - age / 280; c.lineWidth = 4; ell(c, x, fy, r + 10 + age / 8, (r + 10 + age / 8) * .45); c.stroke(); c.globalAlpha = 1; }
  LABELS.push({x, y: y - 44, t: `Lv.${o.l} ${o.n}`, col: '#9fe'});
  if (o.bub && Date.now() - o.bt < 6000) LABELS.push({x, y: y - 62, t: o.bub, col: '#ffffff'});
}

/* ============================================================
   Shared world: one client (the "host", chosen by the server) simulates the monsters with the normal game AI;
   everybody else mirrors them ("puppets"), reports their hits to the host, and gets their own loot.
   ============================================================ */
const netSim = () => NET.sync && NET.host;                        // I simulate the monsters
const netMulti = () => (NET.sync && NET.others.size > 0);
/* ---- targets: every player the host's monsters can attack ---- */
function refreshT() {
  const a = [];
  if (P.hp > 0 || !NET.sync) a.push(P);
  if (netSim()) for (const o of NET.others.values()) { if (o.dd) continue; const t = o.po || (o.po = {r: 13, remote: o.id}); t.x = o.tx; t.y = o.ty; t.remote = o.id; a.push(t); }
  if (!a.length) a.push(P);
  G.tg = a;
}
function allT() { return G.tg || [P]; }
function nearT(x, y) { const a = G.tg || [P]; let b = a[0], bd = Infinity; for (const t of a) { const d = (t.x - x) * (t.x - x) + (t.y - y) * (t.y - y); if (d < bd) { bd = d; b = t; } } return b; }
function nearD(x, y) { const t = nearT(x, y); return Math.hypot(t.x - x, t.y - y); }
function nearBox(e, bx, by) { for (const t of (G.tg || [P])) if (Math.abs(e.x - t.x) < bx && Math.abs(e.y - t.y) < by) return true; return false; }
function netRemotes() { return netSim() ? (G.tg || []).filter(t => t.remote) : []; }
function netSend(o) { const w = NET.ws; if (w && w.readyState === 1) w.send(JSON.stringify(o)); }

/* ---- host -> everyone ---- */
function netFx(k, o) { if (netSim()) { o.k = k; o.n = performance.now(); NET.fxq.push(o); if (NET.fxq.length > 400) NET.fxq.shift(); } }
function netHit(t, dmg, src) { if (netSim() && t.remote) netSend({t: 'hit', to: t.remote, d: Math.round(dmg * 10) / 10, n: src && src.name || ''}); }
function netDie(e) { NET.sent.delete(e.id); netSend({t: 'die', i: e.id, x: Math.round(e.x), y: Math.round(e.y)}); }
const ST_BITS = [['stun', 2], ['chill', 4], ['burn', 8], ['poison', 16], ['bleed', 32], ['vuln', 64], ['blind', 128]];
function entDyn(e) {
  let f = (e.atk > 0 || e.fuse > 0 ? 1 : 0) | (e.sleep ? 256 : 0) | (e.boss ? 1024 : 0);
  for (const [k, b] of ST_BITS) if (e.st[k]) f |= b;
  return [e.id, Math.round(e.x), Math.round(e.y), Math.max(1, Math.ceil(e.hp)), Math.round(e.shield || 0), Math.round(e.face * 100) / 100, f];
}
function entFull(e) {
  const f = {i: e.id, ty: e.type, x: Math.round(e.x), y: Math.round(e.y), hp: Math.max(1, Math.ceil(e.hp)), mx: Math.round(e.max), r: +e.r.toFixed(1), dm: +e.dmg.toFixed(2), sp: Math.round(e.spd), ai: e.ai, c: e.col,
    ch: e.champ ? 1 : 0, af: e.aff, ad: e.add ? 1 : 0, xp: e.xp, nm: e.name, sr: e.spr, ea: e.eacc || 0, pk: e.pack, sh: Math.round(e.shield || 0), g: e.gob ? 1 : 0, ag: e.aggro ? 1 : 0, gt: e.gt || 0};
  if (e.boss) { f.b = {bid: e.bid, ph: e.ph, hm: e.home ? [Math.round(e.home.x), Math.round(e.home.y)] : null}; f.sl = e.sleep ? 1 : 0; }
  return f;
}
function netTick() {
  if (!G || !P) return;
  if (G.hostPending && Date.now() - G.hostPending > 5000) hostSpawnWorld();      // server never answered: play this map alone
  if (!NET.sync || !NET.ws || NET.ws.readyState !== 1) return;
  if (NET.guest) { for (let i = G.enemies.length - 1; i >= 0; i--) { const e = G.enemies[i]; if (e.puppet && G.t - e.seen > 4) { e.dead = true; e.hp = 0; } } return; }
  if (!NET.others.size) { NET.fxq.length = 0; NET.sent.clear(); NET.need = true; NET.fullT = 0; NET.snapT = 0; return; }   // alone in the room: nobody to tell (saves server messages)
  const now = Date.now(), list = [], full = [], cur = new Set(), every = NET.need || now - NET.fullT > 5000;
  for (const e of G.enemies) {
    if (e.dummy || e.dead || e.puppet) continue;
    cur.add(e.id); list.push(entDyn(e));
    if (every || !NET.sent.has(e.id)) { full.push(entFull(e)); NET.sent.add(e.id); }
  }
  const gone = []; for (const id of NET.sent) if (!cur.has(id)) { gone.push(id); NET.sent.delete(id); }
  if (every) { NET.need = false; NET.fullT = now; }
  if (full.length) netSend({t: 'es', e: full});
  if (gone.length) netSend({t: 'rm', i: gone});
  netSend({t: 'ep', e: list, tor: G.tor || 0});
  if (NET.fxq.length) { const t = performance.now(); netSend({t: 'fx', l: NET.fxq.map(f => { const o = Object.assign({}, f, {lg: Math.min(.6, (t - f.n) / 1000)}); delete o.n; return o; })}); NET.fxq.length = 0; }
  if (every || now - NET.snapT > 4000) { NET.snapT = now; netSend({t: 'snap', e: G.enemies.filter(e => !e.dummy && !e.dead && !e.puppet).map(entFull), tor: G.tor || 0, mb: G.mapBoss ? Math.round(G.mapBoss.t) : 0}); }
}
setInterval(netTick, 140);
/* ---- guest -> host ---- */
function netDamage(e, d, crit, el, o) { if (NET.guest) NET.dq.push([e.id, Math.round(d * 10) / 10, crit ? 1 : 0, el, o && o.kb || 1]); }
function netStatus(e, k, a, d) { if (NET.guest) NET.ds.push([e.id, k, a, Math.round(d)]); }
function netChest(x, y) { netSend({t: 'chest', x: Math.round(x), y: Math.round(y)}); }
setInterval(() => { if (NET.guest && (NET.dq.length || NET.ds.length)) netSend({t: 'dq', l: NET.dq.splice(0, 120), s: NET.ds.splice(0, 80)}); if (NET.dq.length > 3000) NET.dq.length = 3000; }, 50);
function netYield() { if (netSim() && NET.others.size) netSend({t: 'yield'}); }
document.addEventListener('visibilitychange', () => { if (document.hidden) netYield(); });
/* ---- host applies guests' hits ---- */
const ST_OK = ['burn', 'poison', 'bleed', 'stun', 'chill', 'vuln', 'blind'];
function netApplyDq(m) {
  NET.rem = true; NET.atk = {x: +m.px || 0, y: +m.py || 0};
  try {
    for (const a of (Array.isArray(m.l) ? m.l : [])) {
      if (!Array.isArray(a)) continue; const e = G.emap.get(a[0]), d = +a[1];
      if (!e || e.dead || e.puppet || !(d > 0) || !isFinite(d) || d > 1e12) continue;
      hurtEnemy(e, d, !!a[2], ELEM[a[3]] ? a[3] : 'phys', {kb: Math.min(3, +a[4] || 1)});
    }
    for (const a of (Array.isArray(m.s) ? m.s : [])) {
      if (!Array.isArray(a) || !Array.isArray(a[2]) || !ST_OK.includes(a[1])) continue; const e = G.emap.get(a[0]);
      if (!e || e.dead || e.puppet) continue; applyStatus(e, a[1], a[2].map(Number), +a[3] || 0);
    }
  } finally { NET.rem = false; NET.atk = null; }
}
/* ---- guest mirrors the host's world ---- */
function entToEnemy(f, puppet) {
  const e = {id: f.i, type: f.ty, x: f.x, y: f.y, r: f.r, hp: f.hp, max: f.mx, dmg: f.dm, spd: f.sp, ai: f.ai, col: f.c, st: {}, atk: 0, acd: rnd(0, 1.2), pack: f.pk, aggro: !!f.ag, aggroR: 560, hitT: 0,
    champ: !!f.ch, aff: f.af || [], add: !!f.ad, face: 0, xp: f.xp, shield: f.sh || 0, name: f.nm, dotAcc: 0, dotT: .5, spr: f.sr, eacc: f.ea || null};
  if (f.g) { e.gob = true; e.gt = f.gt || 0; e.gs = 1; }
  if (f.b) {
    Object.assign(e, {boss: true, bid: f.b.bid, ph: f.b.ph || 1, home: f.b.hm ? {x: f.b.hm[0], y: f.b.hm[1]} : {x: f.x, y: f.y}, cdA: 2.5, busy: 0, alpha: 1, aggroR: 99999, sleep: !!f.sl, dash: null});
    const bd = BOSSES.find(b => b.id === f.b.bid); if (bd) G.bossDef = bd;
  }
  if (puppet) { e.puppet = true; e.tx = f.x; e.ty = f.y; e.seen = G.t; }
  return e;
}
function netApplyEs(m) {
  if (!NET.guest || !G || !G.emap) return;
  for (const f of m.e || []) {
    let e = G.emap.get(f.i);
    if (e && !e.dead) { e.tx = f.x; e.ty = f.y; e.hp = f.hp; e.max = f.mx; e.shield = f.sh || 0; e.seen = G.t; continue; }
    if (e && e.dead) continue;
    e = entToEnemy(f, true); G.enemies.push(e); G.emap.set(e.id, e);
  }
}
function netApplyEp(m) {
  if (!NET.guest || !G || !G.emap) return;
  for (const a of m.e || []) {
    const e = G.emap.get(a[0]); if (!e || e.dead || !e.puppet) continue;
    const fl = a[6], gap = G.t - (e.seen || 0); if (gap > .04 && gap < .6 && e.seen) { e.vx = (a[1] - e.tx) / gap; e.vy = (a[2] - e.ty) / gap; const sp = Math.hypot(e.vx, e.vy); if (sp > 700) { e.vx *= 700 / sp; e.vy *= 700 / sp; } } else if (gap >= .6) e.vx = e.vy = 0; e.ex = 0; e.tx = a[1]; e.ty = a[2]; e.hp = a[3]; e.shield = a[4]; e.face = a[5]; e.atk = fl & 1 ? .3 : 0; e.seen = G.t;
    const st = {}; for (const [k, b] of ST_BITS) if (fl & b) st[k] = k === 'vuln' ? {t: 1, m: 1.25} : {t: 1, dps: 0, n: 1}; e.st = st;
    if (e.boss) { e.sleep = !!(fl & 256); if (!e.sleep) G.bossE = e; else if (G.bossE === e) G.bossE = null; }
  }
  if (m.tor != null) G.tor = Math.min(m.tor | 0, P.torMax || 0);
}
function puppetTick(e, dt) {
  // dead-reckon along the last observed velocity (for up to .3 s) so motion stays smooth between updates
  let ax = e.tx, ay = e.ty; if (e.vx || e.vy) { e.ex = Math.min(.3, (e.ex || 0) + dt); ax += e.vx * e.ex; ay += e.vy * e.ex; }
  const k = Math.min(1, dt * 12); e.x += (ax - e.x) * k; e.y += (ay - e.y) * k;
  e.hitT = Math.max(0, e.hitT - dt);
}
function netApplyFx(f) {
  const lg = f.lg || 0, nop = () => {};
  if (f.k === 'bl') { vfxRing(f.x, f.y, f.r, f.col || '#ff6040', .35, 6); sfx('boom'); if (dist(f.x, f.y, P.x, P.y) < 500) shake(3); }
  else if (f.k === 'tc') G.tele.push({k: 'c', x: f.x, y: f.y, r: f.r, t: lg, dur: f.dur, fn: nop, col: f.col || '#ff3030'});
  else if (f.k === 'tl') G.tele.push({k: 'l', x: f.x, y: f.y, a: f.a, len: f.len, w: f.w, t: lg, dur: f.dur, fn: nop, col: '#ff3030'});
  else if (f.k === 'es') { const vx = Math.cos(f.a) * f.spd, vy = Math.sin(f.a) * f.spd; if (G.eprojs.length < 400) G.eprojs.push({x: f.x + vx * lg, y: f.y + vy * lg, vx, vy, r: f.r, dmg: 0, life: f.life - lg, col: f.col, spd: f.spd, hom: f.hom || 0, vis: true}); }
  else if (f.k === 'bm') { const src = G.emap.get(f.src); if (src) G.beams.push({x: f.x, y: f.y, a: f.a + f.om * Math.max(0, lg - f.warm), w: f.w, len: f.len, t: lg, warm: f.warm, dur: f.dur, om: f.om, dmg: 0, tk: 0, src, ghost: true}); }
  else if (f.k === 'ban') { banner(f.a, f.b, true); sfx('boss'); shake(8); }
  else if (f.k === 'wave') { if (dist(f.x, f.y, P.x, P.y) < 1500) chestLoot({x: f.x, y: f.y}); }
}
function netWipeWorld() {       // become a guest: drop the locally simulated world, the host's one arrives next
  if (!G || !G.tiles) return;
  G.enemies = G.enemies.filter(e => e.dummy); G.emap = new Map(); G.eid = 0; G.hostPending = 0; G.guest = true; G.bossE = null; G.mapBoss = null;
  if (G.groups) for (const g of G.groups) g.mem = [];
  G.eprojs.length = 0; G.tele.length = 0; G.beams.length = 0; G.minions.length = G.minions.length;
}
function netRestore(snapStr) {  // I just became the host: continue the world from the server's last snapshot
  if (!G || !G.tiles) return;
  let sn = null; try { sn = snapStr && JSON.parse(snapStr); } catch (e) {}
  G.guest = false; G.hostPending = 0; G.enemies = G.enemies.filter(e => e.dummy); G.emap = new Map(); G.bossE = null; G.mapBoss = null; NET.sent.clear();
  G.eprojs.length = 0; G.tele.length = 0; G.beams.length = 0;
  if (G.groups) for (const g of G.groups) g.mem = [];
  if (!sn || !Array.isArray(sn.e)) { hostSpawnWorld(); return; }
  let mx = 0;
  for (const f of sn.e) {
    const e = entToEnemy(f, false); mx = Math.max(mx, e.id); G.enemies.push(e); G.emap.set(e.id, e);
    if (!e.boss && e.pack && G.groups) { const g = G.groups.find(g => g.pid === e.pack); if (g) { e.grp = g; g.mem.push(e); } }
    if (e.boss) G.mapBoss = {e, t: 0};
  }
  G.eid = mx + 1000;
  if (G.groups) for (const g of G.groups) if (!g.mem.length) g.t = rnd(5, 20);
  if (!G.mapBoss && G.map && G.map.boss) { G.bossDef = BOSSES.find(b => b.id === (G.map.boss === 'hollow2' ? 'hollow' : G.map.boss)); G.mapBoss = {e: null, t: sn.mb || 5}; }
  G.tor = sn.tor != null ? sn.tor : G.tor;
}
