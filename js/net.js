'use strict';
/* ============================================================
   RIFTBOUND — online layer (only active when served by the Cloudflare Worker)
   - account login (name + password), character stored on the server
   - save requests are validated server-side (see server/src/validate.js)
   - map rooms: see other players, chat
   When /api/ping is not answered (file:// or a plain static host) the game stays fully offline.
   ============================================================ */
const NET = {on: false, tok: null, name: null, srvChar: null, ws: null, room: null, want: null, myId: null, others: new Map(), dirty: false, inflight: false, lastSave: 0, retry: 0, sendT: 0, lastSent: '', chatT: 0};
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
function netClose() { const w = NET.ws; NET.ws = null; NET.room = null; NET.want = null; NET.others.clear(); if (w) { try { w.close(); } catch (e) {} } }
function netJoin(room) {
  NET.want = room;
  if (!NET.on || !NET.tok || !room) { const w = NET.ws; NET.ws = null; NET.room = null; NET.others.clear(); if (w) try { w.close(); } catch (e) {} return; }
  if (room === NET.room && NET.ws && NET.ws.readyState <= 1) return;
  const old = NET.ws; NET.ws = null; if (old) try { old.close(); } catch (e) {}
  NET.others.clear(); NET.room = room; NET.retry = 0; netConnect(room);
}
async function netConnect(room) {
  if (NET.want !== room) return;
  if (NET.dirty) await netFlush(true);                 // the server needs a stored character before it lets us in
  if (NET.want !== room) return;
  let ws; try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/ws?room=' + encodeURIComponent(room) + '&t=' + encodeURIComponent(NET.tok)); } catch (e) { return; }
  NET.ws = ws;
  ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } netMsg(m); };
  ws.onclose = ev => {
    if (NET.ws !== ws) return; NET.ws = null; NET.others.clear();
    if (ev.code === 4000) { toast('บัญชีนี้เข้าสู่ระบบจากที่อื่น', '#ff8a8a'); NET.want = null; return; }
    if (NET.want === room && NET.retry < 8) setTimeout(() => { if (NET.want === room && !NET.ws) netConnect(room); }, Math.min(10000, 1500 * ++NET.retry));
  };
  ws.onopen = () => { NET.retry = 0; NET.lastSent = ''; };
}
function netMsg(m) {
  if (m.t === 'hello') { NET.myId = m.i; NET.others.clear(); for (const p of m.players) netAdd(p); }
  else if (m.t === 'join') netAdd(m);
  else if (m.t === 'leave') NET.others.delete(m.i);
  else if (m.t === 'p') { const o = NET.others.get(m.i); if (o) { o.tx = m.x; o.ty = m.y; o.f = m.f; o.a = m.a; } }
  else if (m.t === 'k') { const o = NET.others.get(m.i); if (o) { o.kt = Date.now(); o.ka = m.a; } }
  else if (m.t === 'c') { chatLine(m.n, m.m, m.i === NET.myId); const o = NET.others.get(m.i); if (o) { o.bub = m.m; o.bt = Date.now(); } }
}
function netAdd(p) { NET.others.set(p.i, {id: p.i, n: p.n, cls: p.c, l: p.l, x: p.x, y: p.y, tx: p.x, ty: p.y, f: 0, a: 0, kt: 0, bub: '', bt: 0}); }
setInterval(() => {
  if (!NET.ws || NET.ws.readyState !== 1 || !G || !P || mode !== 'play') return;
  const s = JSON.stringify({t: 'p', x: Math.round(P.x), y: Math.round(P.y), f: Math.round(P.face * 100) / 100, a: P.castT > 0 || P.dash ? 1 : 0}), now = Date.now();
  if (s !== NET.lastSent || now - NET.sendT > 1500) { NET.lastSent = s; NET.sendT = now; NET.ws.send(s); }
}, 100);
{ // let other players see when we cast
  const _cs = castSkill;
  castSkill = function (id) { const r = _cs.apply(this, arguments); if (NET.ws && NET.ws.readyState === 1 && P.castT > 0) NET.ws.send(JSON.stringify({t: 'k', a: Math.round(P.face * 100) / 100, s: id})); return r; };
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
  const c = lx; o.x += (o.tx - o.x) * .3; o.y += (o.ty - o.y) * .3;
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
