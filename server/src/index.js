import {DurableObject} from 'cloudflare:workers';
import L from './limits.js';
import {validateChar, baseChar} from './validate.js';
import ASSETS from './assets.js';

const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function serveAsset(p) {
  const f = ASSETS[p === '/' ? '/index.html' : p]; if (!f) return new Response('not found', {status: 404});
  return new Response(b64(f.d), {headers: {'content-type': f.t, 'cache-control': 'no-cache'}});
}

const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
const json = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store'}});
const NAME_RE = /^[A-Za-z0-9_฀-๿]{3,16}$/;

async function pbkdf2(pass, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000}, k, 256));
}
function same(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
async function makeToken(env, name) { const exp = Date.now() + 7 * 864e5, body = btoa(unescape(encodeURIComponent(name))) + '.' + exp; return body + '.' + await hmac(env.SESSION_SECRET, body); }
async function readToken(env, tok) {
  if (!tok || !env.SESSION_SECRET) return null; const p = String(tok).split('.'); if (p.length !== 3) return null;
  if (!same(await hmac(env.SESSION_SECRET, p[0] + '.' + p[1]), p[2]) || +p[1] < Date.now()) return null;
  try { return decodeURIComponent(escape(atob(p[0]))); } catch (e) { return null; }
}

/* ---------------- one Durable Object per account ---------------- */
export class Account extends DurableObject {
  async register(name, pass) {
    if (await this.ctx.storage.get('acc')) return {error: 'ชื่อนี้ถูกใช้แล้ว'};
    const salt = crypto.getRandomValues(new Uint8Array(16));
    await this.ctx.storage.put('acc', {name, salt: hex(salt), hash: await pbkdf2(pass, salt), created: Date.now(), fails: 0, lock: 0, char: null, ts: 0});
    return {ok: true};
  }
  async login(pass) {
    const a = await this.ctx.storage.get('acc'); if (!a) return {error: 'ชื่อหรือรหัสผ่านไม่ถูกต้อง'};
    if (a.lock > Date.now()) return {error: 'ลองผิดหลายครั้ง กรุณารอสักครู่'};
    const ok = same(await pbkdf2(pass, unhex(a.salt)), a.hash);
    if (!ok) { a.fails = (a.fails || 0) + 1; if (a.fails >= 5) { a.lock = Date.now() + 60000; a.fails = 0; } await this.ctx.storage.put('acc', a); return {error: 'ชื่อหรือรหัสผ่านไม่ถูกต้อง'}; }
    if (a.fails) { a.fails = 0; await this.ctx.storage.put('acc', a); }
    return {ok: true, name: a.name};
  }
  async profile() { const a = await this.ctx.storage.get('acc'); return a ? {name: a.name, char: a.char} : null; }
  async save(inp) {
    const a = await this.ctx.storage.get('acc'); if (!a) return {error: 'no account'};
    if (a.ts && Date.now() - a.ts < 1500) return {error: 'ถี่เกินไป', soft: true};
    const r = validateChar(inp, a.char, Date.now(), a.ts);
    if (!r.ok) return {error: r.error, char: a.char};
    a.char = r.char; a.ts = Date.now(); await this.ctx.storage.put('acc', a);
    return {ok: true};
  }
  async wipe() { const a = await this.ctx.storage.get('acc'); if (a) { a.char = null; a.ts = 0; await this.ctx.storage.put('acc', a); } return {ok: true}; }
}

/* ---------------- one Durable Object per map room (WebSocket hibernation) ----------------
   Map rooms are shared worlds: one connected client is the "host" and simulates the monsters (the existing game AI);
   the server picks / migrates the host, relays damage reports to it, filters its snapshots per player (interest management),
   and keeps the last full snapshot so a new host can continue the world. */
const SYNC_R = 1900;                                   // monsters farther than this from a player are not sent to them
const near = (m, x, y) => Math.abs(x - m.x) < SYNC_R && Math.abs(y - m.y) < SYNC_R;
export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.snap = null; this.hostSeen = Date.now(); this.full = new Map(); this.known = new Map(); }
  socks(except) { return this.ctx.getWebSockets().filter(w => w !== except); }
  hostWs() { for (const w of this.ctx.getWebSockets()) { const m = w.deserializeAttachment(); if (m && m.host) return w; } return null; }
  setHost(ws, meta) {
    const old = this.hostWs();
    if (old && old !== ws) { const om = old.deserializeAttachment(); if (om) { om.host = false; old.serializeAttachment(om); this.known.delete(om.id); } try { old.send(JSON.stringify({t: 'unhost'})); } catch (e) {} }
    const m = meta || ws.deserializeAttachment(); m.host = true; ws.serializeAttachment(m); this.hostSeen = Date.now();    // meta: the caller's own copy, so a later serializeAttachment(me) cannot undo this
    try { ws.send(JSON.stringify({t: 'host', snap: this.snap})); } catch (e) {}
  }
  nextHost(except) {            // the longest-connected remaining player takes over
    let best = null, bt = Infinity;
    for (const w of this.socks(except)) { const m = w.deserializeAttachment(); if (m && m.t0 + (m.dead ? 1e13 : 0) < bt) { bt = m.t0 + (m.dead ? 1e13 : 0); best = w; } }   // living players first
    return best;
  }
  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', {status: 426});
    const u = new URL(req.url), room = u.searchParams.get('room') || 'hub';
    if (this.ctx.getWebSockets().length >= 60) return new Response('room full', {status: 503});
    const name = req.headers.get('x-name'), cls = req.headers.get('x-cls'), level = +req.headers.get('x-level') || 1;
    for (const w of this.ctx.getWebSockets()) { const m = w.deserializeAttachment(); if (m && m.name === name) { try { w.close(4000, 'logged in elsewhere'); } catch (e) {} } }
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    const dim = L.DIMS[room] || [100, 100], id = Math.random().toString(36).slice(2, 8);
    const others0 = this.ctx.getWebSockets().filter(w => { try { return w.deserializeAttachment() && true; } catch (e) { return false; } });
    const sim = room[0] === 'm', hasHost = !!this.hostWs();
    if (!others0.length) this.snap = null;
    const meta = {id, name, cls, level, x: dim[0] * 18, y: dim[1] * 18, t: Date.now(), t0: Date.now(), chat: 0, room, host: sim && !hasHost, dq: 0, dqT: 0, dead: 0};
    this.ctx.acceptWebSocket(server); server.serializeAttachment(meta);
    if (meta.host) this.hostSeen = Date.now();
    const others = this.ctx.getWebSockets().filter(w => w !== server).map(w => w.deserializeAttachment()).filter(Boolean).map(m => ({i: m.id, n: m.name, c: m.cls, l: m.level, x: m.x, y: m.y}));
    server.send(JSON.stringify({t: 'hello', i: id, players: others, host: meta.host, sim}));
    this.bcast(server, {t: 'join', i: id, n: name, c: cls, l: level, x: meta.x, y: meta.y});
    const hw = this.hostWs(); if (sim && hw && hw !== server) { try { hw.send(JSON.stringify({t: 'need'})); } catch (e) {} }
    return new Response(null, {status: 101, webSocket: client});
  }
  bcast(except, o) { const s = JSON.stringify(o); for (const w of this.ctx.getWebSockets()) if (w !== except) { try { w.send(s); } catch (e) {} } }
  webSocketMessage(ws, data) {
    if (typeof data !== 'string') return;
    const me = ws.deserializeAttachment(); if (!me) return;
    if (data.length > (me.host ? 900000 : 20000)) return;
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    const now = Date.now(), sim = me.room[0] === 'm';
    if (me.host) this.hostSeen = now;
    else if (sim && !me.dead && m.t === 'p' && !m.d && now - this.hostSeen > 6000 && this.hostWs()) this.setHost(ws, me);     // host went silent (tab in background / frozen): take over
    if (m.t === 'p') {
      if (![m.x, m.y, m.f].every(Number.isFinite)) return;
      const dim = L.DIMS[me.room] || [100, 100], dt = Math.max(.03, Math.min(1, (now - me.t) / 1000)), maxd = 900 * dt + 160;
      let x = Math.max(0, Math.min(dim[0] * 36, m.x)), y = Math.max(0, Math.min(dim[1] * 36, m.y)), d = Math.hypot(x - me.x, y - me.y);
      if (d > maxd) { x = me.x + (x - me.x) * maxd / d; y = me.y + (y - me.y) * maxd / d; ws.send(JSON.stringify({t: 'fix', x, y})); }   // impossible speed: show others the clamped spot
      const wasDead = me.dead; me.x = x; me.y = y; me.t = now; me.dead = m.d ? 1 : 0; ws.serializeAttachment(me);
      if (me.host && me.dead && !wasDead) { const n = this.nextHost(ws); const nm = n && n.deserializeAttachment(); if (nm && !nm.dead) this.setHost(n); }      // a dead host cannot run the world
      this.bcast(ws, {t: 'p', i: me.id, x: Math.round(x), y: Math.round(y), f: Math.round(m.f * 100) / 100, a: m.a ? 1 : 0, d: me.dead});
    } else if (m.t === 'c') {
      if (now - me.chat < 900) return; me.chat = now; ws.serializeAttachment(me);
      const msg = String(m.m || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 100); if (!msg) return;
      const o = {t: 'c', i: me.id, n: me.name, m: msg}; this.bcast(null, o);
    } else if (m.t === 'k') {
      if (now - (me.k || 0) < 60) return; me.k = now; ws.serializeAttachment(me);
      const nn = v => Number.isFinite(+v) ? Math.max(-1e5, Math.min(1e5, Math.round(+v))) : undefined;
      this.bcast(ws, {t: 'k', i: me.id, a: Math.round((+m.a || 0) * 100) / 100, s: String(m.s || '').slice(0, 24), r: Math.max(0, Math.min(20, +m.r | 0)), tx: nn(m.tx), ty: nn(m.ty)});
    } else if (!sim) return;
    /* ---- shared-world messages (map rooms only) ---- */
    else if (m.t === 'dq' || m.t === 'chest') {            // guest -> host: damage reports / chest requests
      if (me.host) return;
      if (now - me.dqT > 1000) { me.dqT = now; me.dq = 0; } if (++me.dq > 30) return; ws.serializeAttachment(me);
      const hw = this.hostWs(); if (!hw) return;
      const o = {t: m.t, f: me.id, px: Math.round(me.x), py: Math.round(me.y)};
      if (m.t === 'dq') { o.l = Array.isArray(m.l) ? m.l.slice(0, 300) : []; o.s = Array.isArray(m.s) ? m.s.slice(0, 200) : []; } else { if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) return; o.x = m.x; o.y = m.y; }
      try { hw.send(JSON.stringify(o)); } catch (e) {}
    } else if (!me.host) return;
    else if (m.t === 'ep' || m.t === 'es') {                // host snapshot: per-player interest filtering
      if (!Array.isArray(m.e)) return;
      if (m.t === 'es') for (const f of m.e) if (f && f.i != null) this.full.set(f.i, f);
      for (const w of this.socks(ws)) {
        const r = w.deserializeAttachment(); if (!r) continue;
        let kn = this.known.get(r.id); if (!kn) this.known.set(r.id, kn = new Set());
        try {
          if (m.t === 'es') {
            const e = m.e.filter(f => f.b || near(r, f.x, f.y)); for (const f of e) kn.add(f.i);
            if (e.length) w.send(JSON.stringify({t: 'es', e}));
          } else {
            const e = m.e.filter(a => (a[6] & 1024) || near(r, a[1], a[2])), fresh = [], seen = new Set();
            for (const a of e) {                              // monster just came into range: send its full description first
              seen.add(a[0]);
              if (!kn.has(a[0])) { const f = this.full.get(a[0]); if (f) { fresh.push(Object.assign({}, f, {x: a[1], y: a[2], hp: a[3], sh: a[4]})); kn.add(a[0]); } }
            }
            for (const id of kn) if (!seen.has(id)) kn.delete(id);
            if (fresh.length) w.send(JSON.stringify({t: 'es', e: fresh}));
            w.send(JSON.stringify({t: 'ep', e, tor: m.tor}));
          }
        } catch (x) { console.log('relay error', String(x && x.stack || x)); }
      }
    } else if (m.t === 'snap') { if (Array.isArray(m.e)) { this.snap = data; this.full = new Map(m.e.filter(f => f && f.i != null).map(f => [f.i, f])); } }
    else if (m.t === 'die' || m.t === 'fx' || m.t === 'rm') { if (m.t === 'die') this.full.delete(m.i); else if (m.t === 'rm' && Array.isArray(m.i)) for (const i of m.i) this.full.delete(i); this.bcast(ws, m); }
    else if (m.t === 'hit') {
      if (!Number.isFinite(m.d) || m.d < 0) return;
      for (const w of this.socks(ws)) { const r = w.deserializeAttachment(); if (r && r.id === m.to) { try { w.send(JSON.stringify({t: 'hit', d: m.d, n: String(m.n || '').slice(0, 30)})); } catch (e) {} break; } }
    } else if (m.t === 'yield') { const n = this.nextHost(ws); if (n) this.setHost(n); }
  }
  webSocketClose(ws) {
    const me = ws.deserializeAttachment();
    if (me) {
      this.bcast(ws, {t: 'leave', i: me.id}); this.known.delete(me.id);
      if (me.host) { const n = this.nextHost(ws); if (n) this.setHost(n); }
    }
    try { ws.close(); } catch (e) {}
  }
  webSocketError(ws) { this.webSocketClose(ws); }
}

/* ---------------- HTTP entry ---------------- */
async function body(req) { try { const t = await req.text(); if (t.length > 120000) return null; return JSON.parse(t); } catch (e) { return null; } }
const acct = (env, name) => env.ACCOUNT.get(env.ACCOUNT.idFromName(name.toLowerCase()));
async function auth(req, env, url, b) {
  const h = req.headers.get('authorization'), tok = h && h.startsWith('Bearer ') ? h.slice(7) : (b && b.token) || url.searchParams.get('t');
  return readToken(env, tok);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (!p.startsWith('/api/')) return serveAsset(p);
    if (p === '/api/ping') return json({ok: true, riftbound: 1, secret: !!env.SESSION_SECRET});
    if (!env.SESSION_SECRET) return json({error: 'server not configured (SESSION_SECRET)'}, 500);
    if (p === '/api/ws') {
      const name = await auth(req, env, url, null); if (!name) return new Response('unauthorized', {status: 401});
      const prof = await acct(env, name).profile(); if (!prof || !prof.char) return new Response('no character', {status: 409});
      const room = url.searchParams.get('room') || 'hub'; if (!L.DIMS[room]) return new Response('bad room', {status: 400});
      const r = new Request(req.url + '', req); r.headers.set('x-name', prof.name); r.headers.set('x-cls', prof.char.cls); r.headers.set('x-level', String(prof.char.level));
      return env.ROOM.get(env.ROOM.idFromName(room)).fetch(r);
    }
    if (req.method !== 'POST' && req.method !== 'GET') return json({error: 'method'}, 405);
    const b = req.method === 'POST' ? await body(req) : null;
    if (p === '/api/register' || p === '/api/login') {
      if (!b || typeof b.name !== 'string' || typeof b.pass !== 'string') return json({error: 'ข้อมูลไม่ถูกต้อง'}, 400);
      if (!NAME_RE.test(b.name)) return json({error: 'ชื่อต้องยาว 3–16 ตัว ใช้ A-Z 0-9 _ หรือภาษาไทย'}, 400);
      if (b.pass.length < 6 || b.pass.length > 64) return json({error: 'รหัสผ่านต้องยาว 6–64 ตัว'}, 400);
      const a = acct(env, b.name), r = p === '/api/register' ? await a.register(b.name, b.pass) : await a.login(b.pass);
      if (r.error) return json(r, p === '/api/register' ? 409 : 401);
      const prof = await a.profile();
      return json({ok: true, name: prof.name, token: await makeToken(env, prof.name), char: prof.char});
    }
    const name = await auth(req, env, url, b); if (!name) return json({error: 'unauthorized'}, 401);
    if (p === '/api/me') { const prof = await acct(env, name).profile(); return prof ? json({ok: true, name: prof.name, char: prof.char}) : json({error: 'unauthorized'}, 401); }
    if (p === '/api/save') {
      if (!b || !b.char) return json({error: 'bad'}, 400);
      const r = await acct(env, name).save(b.char); return json(r, r.ok || r.soft ? 200 : 422);
    }
    if (p === '/api/wipe') { if (!b || b.confirm !== 'DELETE') return json({error: 'bad'}, 400); return json(await acct(env, name).wipe()); }
    return json({error: 'not found'}, 404);
  },
};
