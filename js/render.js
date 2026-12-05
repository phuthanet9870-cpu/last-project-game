'use strict';
/* ============================================================
   RIFTBOUND — pixel-art 2.5D renderer
   World is drawn to a low-res canvas (1 px = PS world px) and
   upscaled with nearest-neighbour. Text/HUD overlays are crisp.
   ============================================================ */
const OUTLINE_ = 0;
const lo = document.createElement('canvas'), lx = lo.getContext('2d');
const LABELS = [];
const hexA = (h, a) => { const p = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; };
const ell = (c, x, y, rx, ry) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); };

/* ---------------- background (art-pixel units) ---------------- */
function buildBg() {
  const u = PS, gw = Math.ceil(G.w / u), gh = Math.ceil(G.h / u);
  const cv = document.createElement('canvas'); cv.width = gw; cv.height = gh;
  const g = cv.getContext('2d'), z = G.zone, T = 16, WU = Math.round(WALL / u);
  for (let ty = 0; ty < Math.ceil(gh / T); ty++) for (let tx = 0; tx < Math.ceil(gw / T); tx++) {
    g.fillStyle = mixCol(z.bg, z.tile, ((tx + ty) & 1 ? .95 : .6) + rnd(-.12, .1));
    g.fillRect(tx * T, ty * T, T, T);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(tx * T, ty * T, T, 1); g.fillRect(tx * T, ty * T, 1, T);
    g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(tx * T + 1, ty * T + 1, T - 1, 1); g.fillRect(tx * T + 1, ty * T + 1, 1, T - 1);
  }
  for (let i = 0; i < gw * gh / 40; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.12)'; g.fillRect(rnd(0, gw) | 0, rnd(0, gh) | 0, 1, 1); }
  g.fillStyle = 'rgba(0,0,0,.28)';
  for (let i = 0; i < 70; i++) { let x = rnd(0, gw) | 0, y = rnd(0, gh) | 0; for (let k = 0; k < 9; k++) { g.fillRect(x, y, 1, 1); x += ri(-1, 1); y += ri(0, 1) * (Math.random() < .5 ? -1 : 1); } }
  g.globalAlpha = .07; g.fillStyle = z.acc;
  for (let i = 0; i < 20; i++) { g.beginPath(); g.arc(rnd(0, gw), rnd(0, gh), rnd(14, 50), 0, TAU); g.fill(); }
  g.globalAlpha = 1;
  for (let i = 0; i < gw * gh / 900; i++) {   // decor
    const x = rnd(WU + 4, gw - WU - 6) | 0, y = rnd(WU + 4, gh - WU - 6) | 0, t = Math.random();
    if (t < .3) { g.fillStyle = '#cfc9b4'; g.fillRect(x, y, 3, 1); g.fillRect(x + 1, y - 1, 1, 3); }
    else if (t < .6) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y + 1, 4, 1); g.fillStyle = mixCol(z.tile, '#aaaaaa', .35); g.fillRect(x, y, 3, 2); }
    else { g.fillStyle = z.acc; g.globalAlpha = .55; g.fillRect(x, y, 1, 2); g.fillRect(x + 2, y - 1, 1, 2); g.fillRect(x + 4, y, 1, 2); g.globalAlpha = 1; }
  }
  // ---- walls (2.5D: top wall shows its brick face, others show their top surface) ----
  const wallC = mixCol(z.tile, '#000000', .15), mortar = mixCol(z.bg, '#000000', .6);
  const brick = (x0, y0, w, h, face) => {
    g.fillStyle = mortar; g.fillRect(x0, y0, w, h);
    for (let ry = 0; ry < h; ry += 4) {
      const off = ((ry / 4) & 1) * 4;
      for (let bx = -off; bx < w; bx += 8) {
        const bx0 = Math.max(0, bx), bw = Math.min(w, bx + 7) - bx0; if (bw <= 0) continue;
        g.fillStyle = mixCol(wallC, face ? '#ffffff' : '#ffffff', (face ? .02 : .1) + rnd(-.04, .05));
        g.fillRect(x0 + bx0, y0 + ry, bw, Math.min(3, h - ry));
        g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x0 + bx0, y0 + ry, bw, 1);
      }
    }
  };
  brick(0, 0, gw, WU, true);                         // top wall face
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, WU - 2, gw, 2);
  brick(0, gh - WU, gw, WU, false);                  // bottom wall top-surface
  brick(0, WU, WU, gh - WU * 2, false); brick(gw - WU, WU, WU, gh - WU * 2, false);
  g.fillStyle = z.acc; g.globalAlpha = .45;          // rim light on wall tops
  g.fillRect(0, gh - WU, gw, 1); g.fillRect(WU - 1, WU, 1, gh - WU * 2); g.fillRect(gw - WU, WU, 1, gh - WU * 2); g.globalAlpha = 1;
  for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(0,0,0,${.42 - i * .07})`; g.fillRect(WU, WU + i, gw - WU * 2, 1); g.fillRect(WU + i, WU, 1, gh - WU * 2); g.fillRect(gw - WU - 1 - i, WU, 1, gh - WU * 2); g.fillRect(WU, gh - WU - 1 - i, gw - WU * 2, 1); }
  for (let x = 90; x < gw - 60; x += 130) {          // torches on the top wall
    const gr = g.createRadialGradient(x, WU + 6, 1, x, WU + 6, 38); gr.addColorStop(0, 'rgba(255,170,70,.28)'); gr.addColorStop(1, 'rgba(255,170,70,0)');
    g.fillStyle = gr; g.fillRect(x - 40, WU - 4, 80, 80);
    g.fillStyle = '#3a3040'; g.fillRect(x - 1, 8, 3, 6); g.fillRect(x - 3, 7, 7, 2);
    g.fillStyle = '#ff6a20'; g.fillRect(x - 2, 3, 5, 5); g.fillStyle = '#ffb040'; g.fillRect(x - 1, 2, 3, 5); g.fillStyle = '#fff2a0'; g.fillRect(x, 4, 1, 3);
  }
  const vg = g.createRadialGradient(gw / 2, gh / 2, Math.min(gw, gh) * .3, gw / 2, gh / 2, Math.max(gw, gh) * .72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = vg; g.fillRect(0, 0, gw, gh);
  G.bg = cv;
}

/* ---------------- weapons (pixel shapes, drawn in low-res) ---------------- */
function drawWeapon(c, cls, x, y, a) {
  c.save(); c.translate(x, y); c.rotate(a);
  const R_ = (col, px, py, w, h) => { c.fillStyle = col; c.fillRect(px, py, w, h); };
  switch (cls) {
    case 'warrior': R_('#6a4a2a', -8, -1.5, 10, 3); R_('#e8c64a', 2, -6, 4, 12); R_('#dfe6ee', 6, -2.5, 26, 5); R_('#ffffff', 6, -2.5, 26, 1.5); break;
    case 'paladin': R_('#8a6a3a', -4, -1.5, 26, 3); R_('#f0cc50', 20, -7, 11, 14); R_('#fff3b0', 20, -7, 11, 3); break;
    case 'assassin': R_('#2a2a30', -4, -1.5, 8, 3); R_('#cfeee8', 4, -1.5, 18, 3); R_('#ffffff', 4, -1.5, 18, 1); R_('#2a2a30', -4, 4, 6, 3); R_('#cfeee8', 2, 4, 12, 3); break;
    case 'ranger': c.strokeStyle = '#9a6a32'; c.lineWidth = 3.4; c.beginPath(); c.arc(4, 0, 17, -1.3, 1.3); c.stroke();
      c.strokeStyle = '#e8e8d8'; c.lineWidth = 1; c.beginPath(); c.moveTo(4 + 17 * Math.cos(-1.3), 17 * Math.sin(-1.3)); c.lineTo(4 + 17 * Math.cos(1.3), 17 * Math.sin(1.3)); c.stroke(); break;
    case 'mage': R_('#7a5a3a', -8, -1.5, 40, 3); R_('#6fb6ff', 31, -5, 10, 10); R_('#d8f0ff', 33, -3, 4, 4); break;
    case 'necro': R_('#3a2a34', -8, -1.5, 40, 3); R_('#e0dccb', 31, -6, 11, 11); R_('#3a2450', 33, -3, 3, 3); R_('#3a2450', 38, -3, 3, 3); break;
  }
  c.restore();
}

/* ---------------- entities ---------------- */
function drawEnemy(e) {
  const c = lx, {x, y, r} = e, acc = e.eacc || G.zone.acc;
  const key = e.boss ? e.bid : (e.spr || e.type), set = monsterSprite(key, acc);
  const sc = e.boss ? (SPR_SCALE[e.bid] || 1.3) : e.champ ? 1.25 : (SPR_SCALE[key] || 1);
  const fy = y + r * .75;
  c.fillStyle = 'rgba(0,0,0,.42)'; ell(c, x, fy, r * 1.05, r * .42); c.fill();
  if (e.champ) { c.strokeStyle = EAFFIX[e.aff[0]].c; c.lineWidth = 3; c.globalAlpha = .85; ell(c, x, fy, r + 8 + Math.sin(G.t * 5) * 2, (r + 8) * .42); c.stroke(); c.globalAlpha = 1; }
  const mv = Math.abs(e.x - (e._px || e.x)) + Math.abs(e.y - (e._py || e.y)) > .25; e._px = e.x; e._py = e.y;
  if (mv) e._mv = G.t + .12;
  const moving = (e._mv || 0) > G.t, ph = Math.floor(G.t * 8 + (e.pack || 0)) % 2;
  let yoff = 0; if (moving && set.fr.length === 1 && ph) yoff = -PS;
  if (e.boss) yoff = Math.round(Math.sin(G.t * 2.5) * 2) * PS * (e.bid === 'gorrak' ? 0 : 1);
  let tint = null, tA = .45;
  if (e.atk > 0 || e.fuse > 0) { tint = '#ff3020'; tA = .35 + .2 * Math.sin(G.t * 30); }
  else if (e.gob) { tint = '#ffd34d'; tA = .55; }
  else if (e.st.chill) tint = '#8fe0ff'; else if (e.st.poison) tint = '#8be04a'; else if (e.st.burn) tint = '#ff7a3d';
  let lunge = 0; if (e.atk > 0) lunge = Math.cos(e.face) * PS;
  const h = drawSpr(c, set, x + lunge, fy + yoff, {flip: Math.cos(e.face) < 0, flash: e.hitT > 0, tint, tintA: tA, alpha: e.alpha, sc, frame: moving ? ph : 0, glow: e.boss ? e.col : null});
  const top = fy + yoff - h;
  if (e.st.stun) { c.fillStyle = '#ffe14d'; for (let i = 0; i < 3; i++) { const a = G.t * 6 + i * 2.1; c.fillRect(Math.round((x + Math.cos(a) * 12) / PS) * PS, Math.round((top + 4 + Math.sin(a) * 4) / PS) * PS, PS, PS); } }
  if (e.mark) { c.strokeStyle = '#ff5a8a'; c.lineWidth = 3; ell(c, x, fy, r + 10, (r + 10) * .45); c.stroke(); c.fillStyle = '#ff5a8a'; c.fillRect(x - PS, top - 9, PS * 2, PS * 2); }
  { const pips = []; if (e.st.chill) pips.push('#8fe0ff'); if (e.st.burn) pips.push('#ff7a3d'); if (e.st.poison) pips.push('#8be04a'); if (e.st.bleed) pips.push('#ff3a5a'); if (e.st.vuln) pips.push('#c070ff');
    pips.forEach((col, i) => { const px = Math.round((x - pips.length * PS * 1.5 + i * PS * 3) / PS) * PS, py = Math.round((top - 17) / PS) * PS; c.fillStyle = '#0d0b12'; c.fillRect(px - 1, py - 1, PS * 2 + 2, PS * 2 + 2); c.fillStyle = col; c.fillRect(px, py, PS * 2, PS * 2); }); }
  if (!e.boss && (e.hp < e.max || e.champ)) {
    const w = Math.max(8, Math.round(r * 2.2 / PS)) * PS, bx = Math.round((x - w / 2) / PS) * PS, by = Math.round((top - 6) / PS) * PS;
    c.fillStyle = '#0d0b12'; c.fillRect(bx - PS, by - PS, w + PS * 2, PS * 3);
    c.fillStyle = '#4a1418'; c.fillRect(bx, by, w, PS);
    c.fillStyle = e.champ ? EAFFIX[e.aff[0]].c : '#e03a3a'; c.fillRect(bx, by, Math.round(w * Math.max(0, e.hp / e.max) / PS) * PS, PS);
    if (e.shield > 0) { c.fillStyle = '#b0b8ff'; c.fillRect(bx, by - PS, Math.round(w * Math.min(1, e.shield / e.max) / PS) * PS, PS); }
  }
  if (e.gob) { c.strokeStyle = '#ffd34d'; c.lineWidth = 3; c.globalAlpha = .8; ell(c, x, fy, r + 7 + Math.sin(G.t * 8) * 2, (r + 7) * .42); c.stroke(); c.globalAlpha = 1; LABELS.push({x, y: top - 14, t: '💰 Treasure Imp', col: '#ffd34d'}); }
  if (e.dummy) LABELS.push({x, y: top - 14, t: `🎯 หุ่นซ้อม · DPS ${fmt(G.dps || 0)}`, col: '#ffd34d'});
  if (e.champ) LABELS.push({x, y: top - 14, t: e.aff.map(a => EAFFIX[a].n).join(' ') + ' ' + e.name, col: EAFFIX[e.aff[0]].c});
}
function drawPlayer() {
  const c = lx, {x, y, r} = P, fy = y + r * .75, set = classSprite(P.cls);
  c.fillStyle = 'rgba(0,0,0,.45)'; ell(c, x, fy, r * 1.1, r * .45); c.fill();
  if (P.divine > 0) { c.strokeStyle = '#fff7c0'; c.lineWidth = 4; ell(c, x, fy, r + 14, (r + 14) * .45); c.stroke(); }
  if (P.shield > 0) { c.strokeStyle = '#e9e0f7'; c.lineWidth = 3; ell(c, x, fy, r + 9, (r + 9) * .45); c.stroke(); }
  for (const b of P.buffs) { c.strokeStyle = b.col || '#fff'; c.globalAlpha = .45; c.lineWidth = 2; ell(c, x, fy, r + 16 + Math.sin(G.t * 4) * 2, (r + 16) * .45); c.stroke(); c.globalAlpha = 1; }
  if (P.spin) { c.strokeStyle = P.spin.q.col || '#fff'; c.lineWidth = 5; c.globalAlpha = .85; const rad = P.spin.q.radius * areaMul(); for (let i = 0; i < 3; i++) { const a = P.spin.ang + i * TAU / 3; c.beginPath(); c.arc(x, y - 6, rad * .8, a, a + 1); c.stroke(); } c.globalAlpha = 1; }
  const moving = P.dash || Math.hypot(P.vx, P.vy) > 30, ph = Math.floor(G.t * 9) % 2, dir = Math.cos(P.face) >= 0 ? 1 : -1;
  const alpha = P.invT > 0 && !P.dash ? (Math.floor(G.t * 22) % 2 ? .45 : .85) : 1;
  const yoff = moving && ph ? -PS : 0;
  const wa = P.castT > 0 ? P.face : (dir > 0 ? -.9 : Math.PI + .9) + (P.cls === 'mage' || P.cls === 'necro' ? (dir > 0 ? -.5 : .5) : 0);
  const hx = x + dir * 11, hy = fy - 21 + yoff;
  const behind = Math.sin(P.face) < -.4 && P.castT > 0;
  if (behind) drawWeapon(c, P.cls, hx, hy, wa);
  const h = drawSpr(c, set, x, fy + yoff, {flash: P.hitT > 0, alpha, frame: moving ? ph : 0});
  if (!behind) drawWeapon(c, P.cls, hx, hy, wa);
  if (P.dash) { c.globalAlpha = .35; drawSpr(c, set, x - Math.cos(P.dash.a) * 22, fy - Math.sin(P.dash.a) * 22, {alpha: .3, tint: CLASSES[P.cls].col, tintA: .8}); c.globalAlpha = 1; }
}
/* outlined text is slow to rasterise every frame: draw each distinct string once to a small cached canvas */
const TXC = new Map();
function txSpr(t, font, fill, stroke, lw) {
  const k = font + '|' + fill + '|' + stroke + '|' + lw + '|' + t; let s = TXC.get(k); if (s) return s;
  if (TXC.size > 700) TXC.clear();
  const px = +(font.match(/(\d+(?:\.\d+)?)px/) || [0, 12])[1], m = document.createElement('canvas').getContext('2d'); m.font = font;
  const w = Math.ceil(m.measureText(t).width + lw * 2 + 6), h = Math.ceil(px * 1.6 + lw * 2 + 4), cv2 = document.createElement('canvas'); cv2.width = w; cv2.height = h;
  const g = cv2.getContext('2d'); g.font = font; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = stroke; g.fillStyle = fill;
  g.strokeText(t, w / 2, h * .72); g.fillText(t, w / 2, h * .72);
  return Object.assign(cv2, {ax: w / 2, ay: h * .72}), TXC.set(k, cv2), cv2;
}
function drawTx(c, t, x, y, font, fill, stroke, lw) { const s = txSpr(t, font, fill, stroke, lw); c.drawImage(s, Math.round(x - s.ax), Math.round(y - s.ay)); }
function drawMinion(m) {
  const c = lx, {x, y, r} = m, fy = y + r * .75, ec = ELEM[m.el] ? ELEM[m.el].c : '#b070ff';
  c.fillStyle = 'rgba(0,0,0,.4)'; ell(c, x, fy, r * 1.05, r * .42); c.fill();
  let h;
  if (m.type === 'totem') {
    const bx = Math.round((x - 9) / PS) * PS, by = Math.round((fy - 30) / PS) * PS;
    c.fillStyle = OUTLINE; c.fillRect(bx - PS, by - PS, PS * 8, PS * 12);
    c.fillStyle = '#6a6475'; c.fillRect(bx, by + PS * 4, PS * 6, PS * 6); c.fillStyle = '#8a849a'; c.fillRect(bx, by + PS * 4, PS * 6, PS * 2);
    c.fillStyle = ec; c.shadowColor = ec; c.shadowBlur = 5; c.fillRect(bx + PS, by, PS * 4, PS * 4); c.shadowBlur = 0;
    c.fillStyle = '#fff'; c.fillRect(bx + PS * 2, by + PS, PS, PS); h = 36;
  } else if (m.sk === 'r_hawk') {
    const fl = Math.floor(G.t * 9 + x) % 2, by = fy - 30 + Math.sin(G.t * 4 + x) * 3, hx = Math.round(x / PS) * PS, hy = Math.round(by / PS) * PS;
    c.globalAlpha = .4; c.fillStyle = '#ffe9a0'; ell(c, x, by, 26, 12); c.fill(); c.globalAlpha = 1;
    c.fillStyle = OUTLINE; c.fillRect(hx - PS * 7, hy - PS * 2 - (fl ? PS * 2 : 0), PS * 14, PS * 5 + (fl ? PS * 2 : 0)); c.fillRect(hx - PS * 2, hy - PS * 4, PS * 6, PS * 8);
    c.fillStyle = '#9a7a52'; c.fillRect(hx - PS * 6, hy - PS - (fl ? PS * 2 : 0), PS * 12, PS * 3); c.fillStyle = '#c8a878'; c.fillRect(hx - PS, hy - PS * 3, PS * 4, PS * 6);
    c.fillStyle = '#f2ead8'; c.fillRect(hx + PS, hy - PS * 3, PS * 2, PS * 2); c.fillStyle = '#e8b040'; c.fillRect(hx + PS * 3, hy - PS * 2, PS, PS); c.fillStyle = '#101018'; c.fillRect(hx + PS, hy - PS * 3, PS, PS);
    h = 46;
  } else if (m.sk === 'r_wolf') {
    const fl = Math.floor(G.t * 10 + x) % 2, face = m.face || 1, wx = Math.round(x / PS) * PS, wy = Math.round(fy / PS) * PS;
    c.save(); c.translate(wx, wy); c.scale(face, 1);
    c.fillStyle = OUTLINE; c.fillRect(-PS * 7, -PS * 8, PS * 13, PS * 7); c.fillRect(PS * 3, -PS * 10, PS * 6, PS * 7); c.fillRect(-PS * 9, -PS * 9, PS * 4, PS * 4); c.fillRect(-PS * 7, -PS * 2, PS * 13, PS * 5);
    c.fillStyle = '#8d939e'; c.fillRect(-PS * 6, -PS * 7, PS * 11, PS * 5); c.fillStyle = '#b8bec8'; c.fillRect(-PS * 6, -PS * 7, PS * 11, PS * 2); c.fillRect(PS * 4, -PS * 9, PS * 4, PS * 4);
    c.fillStyle = '#5a606a'; c.fillRect(-PS * 6, -PS * 3, PS * 2, PS * (fl ? 3 : 2)); c.fillRect(-PS, -PS * 3, PS * 2, PS * (fl ? 2 : 3)); c.fillRect(PS * 3, -PS * 3, PS * 2, PS * (fl ? 3 : 2));
    c.fillRect(-PS * 8, -PS * 8, PS * 3, PS * 2);
    c.fillStyle = '#ffd24a'; c.fillRect(PS * 6, -PS * 8, PS, PS); c.fillStyle = '#101018'; c.fillRect(PS * 8, -PS * 7, PS, PS);
    c.restore(); h = 34;
  } else if (m.sk === 'a_clones') {
    h = drawSpr(c, classSprite(m.cls || P.cls), x, fy, {frame: Math.floor(G.t * 8 + x) % 2, flip: (m.face || 1) < 0, alpha: .78, tint: '#2a1a4a', tintA: .65, glow: '#8a5aff'});
  } else {
    const key = m.gol ? 'golem' : m.type === 'hound' ? 'imp' : 'skel', set = monsterSprite(key, G.zone.acc), ph = Math.floor(G.t * 8 + x) % 2;
    h = drawSpr(c, set, x, fy, {frame: ph, sc: m.gol ? 1.3 : m.type === 'hound' ? 1.1 : m.type === 'mage' ? .95 : 1, tint: ec, tintA: m.type === 'skel' || m.gol ? .12 : .35});
    if (m.type === 'mage') { c.fillStyle = ec; c.fillRect(Math.round((x + 9) / PS) * PS, Math.round((fy - 24) / PS) * PS, PS * 2, PS * 2); }
  }
  const w = Math.max(8, Math.round(r * 2 / PS)) * PS, bx = Math.round((x - w / 2) / PS) * PS, by = Math.round((fy - h - 6) / PS) * PS;
  c.fillStyle = '#0d0b12'; c.fillRect(bx - PS, by - PS, w + PS * 2, PS * 3); c.fillStyle = '#a56bd9'; c.fillRect(bx, by, Math.round(w * Math.max(0, m.hp / m.max) / PS) * PS, PS);
}
function drawPillar(o) {
  const c = lx, z = G.zone, h = o.r * 1.35, rx = o.r, ry = o.r * .55, by = o.y + o.r * .45;
  c.fillStyle = 'rgba(0,0,0,.38)'; ell(c, o.x + o.r * .55, by + ry * .35, rx * 1.15, ry * 1.05); c.fill();
  const side = mixCol(z.tile, '#000000', .38), side2 = mixCol(z.tile, '#000000', .55), top = mixCol(z.tile, '#ffffff', .16);
  c.fillStyle = side; c.fillRect(o.x - rx, by - h, rx * 1.2, h); c.fillStyle = side2; c.fillRect(o.x - rx + rx * 1.2, by - h, rx * .8, h);
  c.fillStyle = side; ell(c, o.x - rx * .2, by, rx * .8, ry); c.fill(); c.fillStyle = side2; ell(c, o.x + rx * .3, by, rx * .7, ry); c.fill();
  c.fillStyle = side; c.fillRect(o.x - rx, by - h, rx * 2, h);
  c.fillStyle = side2; c.fillRect(o.x + rx * .35, by - h, rx * .65, h);
  c.fillStyle = 'rgba(0,0,0,.28)'; for (let k = 1; k < 4; k++) c.fillRect(o.x - rx, by - h + h * k / 4, rx * 2, PS);
  c.fillStyle = side; ell(c, o.x, by, rx, ry); c.fill();
  c.fillStyle = top; ell(c, o.x, by - h, rx, ry); c.fill();
  c.strokeStyle = z.acc; c.globalAlpha = .5; c.lineWidth = PS * .7; ell(c, o.x, by - h, rx, ry); c.stroke(); c.globalAlpha = 1;
}
function drawPad(p) {
  const c = lx, pulse = .5 + .5 * Math.sin(G.t * 3 + p.x), px = Math.round(p.x / PS) * PS, py = Math.round(p.y / PS) * PS, on = G.padIn === p;
  c.globalAlpha = .22 + .2 * pulse + (on ? .2 : 0); c.fillStyle = p.col; ell(c, p.x, p.y + 4, 40 + pulse * 5, 17); c.fill();
  c.globalAlpha = .9; c.strokeStyle = p.col; c.lineWidth = PS; ell(c, p.x, p.y + 4, 34, 14); c.stroke(); ell(c, p.x, p.y + 4, 22 + pulse * 3, 9); c.stroke(); c.globalAlpha = 1;
  c.fillStyle = '#1a1c24'; c.fillRect(px - PS * 3, py - PS * 3, PS * 6, PS * 4); c.fillStyle = p.col; c.fillRect(px - PS * 2, py - PS * 8 - Math.round(pulse * PS), PS * 4, PS * 5); c.fillStyle = '#fff'; c.fillRect(px - PS, py - PS * 8 - Math.round(pulse * PS), PS, PS * 2);
  const near = dist(p.x, p.y, P.x, P.y) < 330;
  if (near || G.hub) LABELS.push({x: p.x, y: p.y - 64, t: (p.icon ? p.icon + ' ' : '') + p.n, col: p.col});
}
function drawProp(p) {
  const c = lx, px = Math.round(p.x / PS) * PS, py = Math.round(p.y / PS) * PS, near = dist(p.x, p.y, P.x, P.y) < 260;
  c.fillStyle = 'rgba(0,0,0,.4)'; ell(c, p.x, p.y + 8, 22, 8); c.fill();
  if (p.k === 'shrine') {
    const S = SHRINES[p.type], col = p.used ? '#555a66' : S.col, pulse = p.used ? 0 : .5 + .5 * Math.sin(G.t * 3);
    if (!p.used) { c.globalAlpha = .25 + .2 * pulse; c.fillStyle = S.col; ell(c, p.x, p.y + 4, 30 + pulse * 6, 12); c.fill(); c.globalAlpha = 1; }
    c.fillStyle = '#2a2833'; c.fillRect(px - PS * 4, py - PS, PS * 8, PS * 3); c.fillStyle = '#3c3a48'; c.fillRect(px - PS * 3, py - PS * 8, PS * 6, PS * 8);
    c.fillStyle = '#4c4a5c'; c.fillRect(px - PS * 3, py - PS * 8, PS * 2, PS * 8);
    c.fillStyle = col; c.fillRect(px - PS * 2, py - PS * 6, PS * 4, PS * 2); c.fillRect(px - PS, py - PS * 12 - (p.used ? 0 : Math.round(pulse * PS)), PS * 2, PS * 3);
    if (!p.used) { c.fillStyle = '#fff'; c.fillRect(px - PS, py - PS * 12 - Math.round(pulse * PS), PS, PS); }
    if (near || !p.used) LABELS.push({x: p.x, y: p.y - 58, t: p.used ? S.n + ' (ใช้แล้ว)' : S.n, col: p.used ? '#778' : S.col});
  } else {
    const hot = !p.used;
    if (hot) { c.globalAlpha = .3 + .2 * Math.sin(G.t * 4); c.fillStyle = '#ff3a3a'; ell(c, p.x, p.y + 4, 30, 11); c.fill(); c.globalAlpha = 1; }
    c.fillStyle = '#4a2c14'; c.fillRect(px - PS * 4, py - PS * 5, PS * 8, PS * 6); c.fillStyle = '#6a4220'; c.fillRect(px - PS * 4, py - PS * 5, PS * 8, PS * 2);
    c.fillStyle = hot ? '#c03030' : '#222'; c.fillRect(px - PS, py - PS * 4, PS * 2, PS * 3); c.fillStyle = '#2a1a0c'; c.fillRect(px - PS * 4, py - PS * 3, PS * 8, PS);
    if (!hot) { c.fillStyle = '#0d0b12'; c.fillRect(px - PS * 3, py - PS * 6, PS * 6, PS); }
    if (near || hot) LABELS.push({x: p.x, y: p.y - 32, t: hot ? '📦 หีบสาป (ระวังซุ่มโจมตี)' : '📦 เปิดแล้ว', col: hot ? '#ff8a8a' : '#778'});
  }
}
function drawDrop(d) {
  const c = lx, b = Math.max(0, Math.sin(Math.min(d.t, 1) * Math.PI) * d.vz * (1 - Math.min(d.t, 1)) * .5);
  if (d.gold) { c.fillStyle = '#7a5a00'; c.fillRect(Math.round((d.x - 6) / PS) * PS, Math.round((d.y - 6 - b) / PS) * PS, PS * 3, PS * 3); c.fillStyle = '#ffd34d'; c.fillRect(Math.round((d.x - 3) / PS) * PS, Math.round((d.y - 6 - b) / PS) * PS, PS * 2, PS * 2); return; }
  if (d.globe) { c.fillStyle = '#7a1020'; ell(c, d.x, d.y - b - 4, 9, 9); c.fill(); c.fillStyle = '#ff3a50'; ell(c, d.x, d.y - b - 4, 6.5, 6.5); c.fill(); c.fillStyle = '#ffd0d6'; c.fillRect(d.x - 4, d.y - b - 8, PS, PS); return; }
  const it = d.item, col = itemCol(it), R_ = it.rar;
  c.globalAlpha = .4; c.fillStyle = col; ell(c, d.x, d.y + 3, 10 + R_ * 3, 4 + R_); c.fill(); c.globalAlpha = 1;
  if (R_ >= 1) {
    const w = [0, 6, 10, 16][R_], hg = [0, 80, 150, 230][R_], fl = .8 + .2 * Math.sin(G.t * 7 + d.x);
    const gr = c.createLinearGradient(0, d.y, 0, d.y - hg); gr.addColorStop(0, hexA(col, .75 * fl)); gr.addColorStop(1, hexA(col, 0));
    c.fillStyle = gr; c.fillRect(d.x - w / 2, d.y - hg, w, hg);
    const gr2 = c.createLinearGradient(0, d.y, 0, d.y - hg); gr2.addColorStop(0, 'rgba(255,255,255,.9)'); gr2.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr2; c.fillRect(d.x - w / 6, d.y - hg * .8, w / 3, hg * .8);
    if (R_ >= 2) for (let i = 0; i < 4 + R_; i++) { const t = ((G.t * .6 + i / (4 + R_)) % 1), px = d.x + Math.sin(i * 12.9 + d.x) * w, py = d.y - t * hg; c.fillStyle = hexA(col, 1 - t); c.fillRect(Math.round(px / PS) * PS, Math.round(py / PS) * PS, PS, PS); }
  }
  const bx = Math.round((d.x - 8) / PS) * PS, by = Math.round((d.y - 14 - b) / PS) * PS;
  c.fillStyle = '#0d0b12'; c.fillRect(bx - PS, by - PS, PS * 7, PS * 6);
  c.fillStyle = mixCol(col, '#000000', .45); c.fillRect(bx, by, PS * 5, PS * 4); c.fillStyle = col; c.fillRect(bx, by, PS * 5, PS * 2); c.fillStyle = '#ffffff'; c.fillRect(bx + PS, by, PS, PS);
  if (R_ >= 1) LABELS.push({x: d.x, y: d.y - 24 - b, t: it.name, col, rar: R_});
}

/* ---------------- main render ---------------- */
function render() {
  const c = ctx; c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  if (!G) return;
  const LW = Math.ceil(W / PS), LH = Math.ceil(H / PS);
  if (lo.width !== LW || lo.height !== LH) { lo.width = LW; lo.height = LH; }
  const sx = cam.shake ? rnd(-cam.shake, cam.shake) : 0, sy = cam.shake ? rnd(-cam.shake, cam.shake) : 0;
  const ox = Math.round((W / 2 - cam.x + sx) / PS) * PS, oy = Math.round((H / 2 - cam.y + sy) / PS) * PS;
  const g = lx; g.setTransform(1 / PS, 0, 0, 1 / PS, 0, 0); g.imageSmoothingEnabled = false; g.clearRect(0, 0, W + PS, H + PS);
  g.save(); g.translate(ox, oy);
  LABELS.length = 0;
  const vx0 = cam.x - W / 2 - 100, vx1 = cam.x + W / 2 + 100, vy0 = cam.y - H / 2 - 100, vy1 = cam.y + H / 2 + 140;
  if (G.tiles) drawChunks(g, vx0, vy0, vx1, vy1); else g.drawImage(G.bg, 0, 0, G.bg.width * PS, G.bg.height * PS);
  const vis = o => o.x > vx0 && o.x < vx1 && o.y > vy0 && o.y < vy1;
  g.fillStyle = 'rgba(0,0,0,.35)'; for (const k of G.corpses) if (vis(k)) { ell(g, k.x, k.y + 6, 9, 4); g.fill(); }
  if (G.portal) { const p = G.portal; g.save(); g.translate(p.x, p.y); for (let i = 0; i < 4; i++) { g.strokeStyle = `rgba(120,230,255,${.85 - i * .15})`; g.lineWidth = 5; g.beginPath(); g.ellipse(0, -20, 34 - i * 7 + Math.sin(G.t * 3 + i) * 2, 56 - i * 10, 0, 0, TAU); g.stroke(); } g.fillStyle = 'rgba(160,240,255,.3)'; g.beginPath(); g.ellipse(0, -20, 28, 48, 0, 0, TAU); g.fill(); g.restore(); }
  for (const z of G.zones) {
    const q = z.q, act = z.t >= q.delay, col = q.col || '#fff';
    g.globalAlpha = act ? .22 + Math.sin(G.t * 8) * .04 : .3; g.fillStyle = col; g.beginPath(); g.arc(z.x, z.y, z.r, 0, TAU); g.fill();
    g.globalAlpha = .85; g.strokeStyle = col; g.lineWidth = PS; g.setLineDash(act ? [] : [PS * 3, PS * 2]); g.beginPath(); g.arc(z.x, z.y, z.r, 0, TAU); g.stroke(); g.setLineDash([]);
    if (!act && q.meteor) { const k = z.t / q.delay; g.globalAlpha = 1; g.fillStyle = '#ffb040'; g.fillRect(z.x - (1 - k) * 160 - 18, z.y - (1 - k) * 600 - 18, 36, 36); g.fillStyle = '#ff5a20'; g.fillRect(z.x - (1 - k) * 160 - 12, z.y - (1 - k) * 600 - 12, 24, 24); }
    if (!act && q.beam) { g.globalAlpha = .55; g.fillStyle = '#fff'; g.fillRect(z.x - PS * 2, z.y - 700 * (1 - z.t / q.delay), PS * 4, 700); }
    g.globalAlpha = 1;
  }
  for (const t of G.tele) {
    const k = t.t / t.dur;
    if (t.k === 'c') { g.fillStyle = t.col; g.globalAlpha = .12 + .3 * k; g.beginPath(); g.arc(t.x, t.y, t.r * k, 0, TAU); g.fill(); g.globalAlpha = .8; g.strokeStyle = t.col; g.lineWidth = PS; g.beginPath(); g.arc(t.x, t.y, t.r, 0, TAU); g.stroke(); }
    else { g.save(); g.translate(t.x, t.y); g.rotate(t.a); g.globalAlpha = .15 + .35 * k; g.fillStyle = t.col; g.fillRect(0, -t.w / 2, t.len * Math.min(1, k * 3), t.w); g.globalAlpha = .75; g.strokeStyle = t.col; g.lineWidth = PS; g.strokeRect(0, -t.w / 2, t.len, t.w); g.restore(); }
    g.globalAlpha = 1;
  }
  if (G.pads) for (const pd of G.pads) if (vis(pd)) drawPad(pd);
  for (const pr of G.props) if (vis(pr)) drawProp(pr);
  for (const d of G.drops) if (vis(d)) drawDrop(d);
  // y-sorted entities incl. pillars
  const ents = [];
  for (const o of G.obs) if (vis(o)) ents.push({k: 'o', o, y: o.y + o.r * .45});
  for (const e of G.enemies) if (vis(e)) ents.push({k: 'e', o: e, y: e.y});
  for (const m of G.minions) ents.push({k: 'm', o: m, y: m.y});
  if (NET.on && NET.ws) for (const o of NET.others.values()) { if (Math.abs(o.tx - o.x) + Math.abs(o.ty - o.y) > 360) { o.x = o.tx; o.y = o.ty; } if (vis(o)) ents.push({k: 'x', o, y: o.y}); }
  ents.push({k: 'p', y: P.y});
  ents.sort((a, b) => a.y - b.y);
  for (const e of ents) { if (e.k === 'o') drawPillar(e.o); else if (e.k === 'e') drawEnemy(e.o); else if (e.k === 'm') drawMinion(e.o); else if (e.k === 'x') drawOther(e.o); else drawPlayer(); }
  for (const b of G.beams) {
    const on = b.t > b.warm; g.save(); g.translate(b.x, b.y - 10); g.rotate(b.a);
    if (!on) { g.globalAlpha = .3 + .3 * (b.t / b.warm); g.fillStyle = '#ff3060'; g.fillRect(0, -PS, b.len, PS * 2); }
    else { g.globalAlpha = .95; g.fillStyle = '#b070ff'; g.fillRect(0, -b.w / 2, b.len, b.w); g.fillStyle = '#e0b0ff'; g.fillRect(0, -b.w / 3, b.len, b.w * .66); g.fillStyle = '#fff'; g.fillRect(0, -b.w / 8, b.len, b.w / 4); }
    g.restore(); g.globalAlpha = 1;
  }
  for (const p of G.projs) {
    g.fillStyle = p.col;
    if (p.shape === 'spear') { g.save(); g.translate(p.x, p.y - 12); g.rotate(p.a); g.fillRect(-15, -PS, 30, PS * 2); g.fillStyle = '#fff'; g.fillRect(12, -PS * 2, PS * 3, PS * 4); g.restore(); }
    else if (p.shape === 'hammer') { g.save(); g.translate(p.x, p.y - 12); g.rotate(G.t * 14); g.fillRect(-12, -8, 24, 16); g.fillStyle = '#fff8'; g.fillRect(-12, -8, 24, 4); g.restore(); }
    else if (p.shape === 'orb') { g.globalAlpha = .55; g.beginPath(); g.arc(p.x, p.y - 12, p.r + Math.sin(G.t * 10) * 3, 0, TAU); g.fill(); g.globalAlpha = 1; g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y - 12, p.r * .5, 0, TAU); g.fill(); }
    else { const s = Math.max(PS * 2, p.r * 1.1); g.fillRect(Math.round((p.x - s / 2) / PS) * PS, Math.round((p.y - 12 - s / 2) / PS) * PS, s, s); g.fillStyle = '#fff'; g.fillRect(Math.round((p.x - PS / 2) / PS) * PS, Math.round((p.y - 12 - PS / 2) / PS) * PS, PS, PS); }
  }
  for (const p of G.eprojs) { const s = Math.max(PS * 2, p.r * 1.5); const px = Math.round((p.x - s / 2) / PS) * PS, py = Math.round((p.y - 10 - s / 2) / PS) * PS; g.fillStyle = p.col; g.fillRect(px, py, s, s); g.fillStyle = '#fff'; g.fillRect(px + PS, py + PS, Math.max(PS, s - PS * 2), Math.max(PS, s - PS * 2)); }
  for (const v of G.vfx) { g.save(); g.translate(0, 0); v.draw(g, v.t / v.dur); g.restore(); }
  for (const p of G.parts) {
    g.globalAlpha = Math.max(0, p.life / p.max); g.fillStyle = p.col;
    const s = Math.max(1, Math.round(p.size / PS)) * PS; g.fillRect(Math.round(p.x / PS) * PS, Math.round(p.y / PS) * PS, s, s);
  }
  g.globalAlpha = 1;
  g.restore();
  // ---- upscale (nearest) ----
  c.imageSmoothingEnabled = false; c.drawImage(lo, 0, 0, LW * PS, LH * PS);
  // ---- crisp overlays ----
  const FONT = "'Press Start 2P','Sarabun','Segoe UI',sans-serif";
  c.textAlign = 'center'; c.lineJoin = 'round';
  for (const l of LABELS) drawTx(c, l.t, l.x + ox, l.y + oy, `bold ${l.rar === 3 ? 13 : 11}px 'Segoe UI','Sarabun',sans-serif`, l.col, '#000', 3);
  for (const t of G.texts) {
    const life = t.t / .9, crit = t.size >= 20, pop = crit ? 1 + Math.max(0, .35 - t.t) * 3.2 : 1 + Math.max(0, .12 - t.t) * 2;
    const fs = Math.round(Math.max(7, (crit ? t.size * .95 : t.size * .62) * pop) / 2) * 2, num = /^[0-9.,kM!+\-%g]+$/.test(t.s) || /^\+?[0-9]/.test(t.s);
    const font = num ? `${fs}px ${FONT}` : `bold ${t.size}px 'Segoe UI','Sarabun',sans-serif`;
    c.globalAlpha = Math.min(1, (1 - life) * 2.4);
    if (crit) { c.save(); c.translate(t.x + ox, t.y + oy); c.rotate(Math.sin(t.t * 30) * .06 * (1 - life)); drawTx(c, t.s, 0, 0, font, t.col, '#7a1010', 6); c.globalAlpha *= .55; drawTx(c, t.s, 0, -2, font, '#fff6c0', 'rgba(0,0,0,0)', 1); c.restore(); }
    else drawTx(c, t.s, t.x + ox, t.y + oy, font, t.col, '#000', 4);
    c.globalAlpha = 1;
  }
  if (G.portal && mode === 'play') {
    const p = G.portal, sx2 = p.x - cam.x + W / 2, sy2 = p.y - cam.y + H / 2;
    if (sx2 < 0 || sx2 > W || sy2 < 0 || sy2 > H) {
      const a = Math.atan2(sy2 - H / 2, sx2 - W / 2), ex = clamp(W / 2 + Math.cos(a) * W, 40, W - 40), ey = clamp(H / 2 + Math.sin(a) * H, 40, H - 40);
      c.save(); c.translate(ex, ey); c.rotate(a); c.fillStyle = '#7ae6ff'; c.strokeStyle = '#000'; c.lineWidth = 3; c.beginPath(); c.moveTo(16, 0); c.lineTo(-10, -11); c.lineTo(-10, 11); c.closePath(); c.stroke(); c.fill(); c.restore();
    }
  }
  if (G.tiles) {   // cave darkness: light pooled around the player
    const sx3 = P.x - cam.x + W / 2 - sx, sy3 = P.y - cam.y + H / 2 - sy, R3 = Math.max(W, H) * (G.hub ? .95 : .72), k = G.hub ? .38 : .62;
    const gr = c.createRadialGradient(sx3, sy3, R3 * .28, sx3, sy3, R3); gr.addColorStop(0, 'rgba(4,3,10,0)'); gr.addColorStop(1, `rgba(4,3,10,${k})`); c.fillStyle = gr; c.fillRect(0, 0, W, H);
  }
  if (P.hp < P.maxHp * .3 || P.hitT > 0) { const gr = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .7); gr.addColorStop(0, 'rgba(180,0,0,0)'); gr.addColorStop(1, `rgba(180,0,0,${P.hitT > 0 ? .45 : .3 + Math.sin(G.t * 6) * .1})`); c.fillStyle = gr; c.fillRect(0, 0, W, H); }
  if (G.flash > 0) { c.fillStyle = `rgba(255,255,255,${G.flash})`; c.fillRect(0, 0, W, H); }
  if (G.fade > 0) { c.fillStyle = `rgba(0,0,0,${G.fade})`; c.fillRect(0, 0, W, H); }
  drawMinimap();
}

/* ---------------- pixel FX helpers (frames from sprites.js FX sheet) ---------------- */
const EL_FX = {phys: 'hit', fire: 'fire', cold: 'ice', lightning: 'lightning', poison: 'poison', holy: 'holy', shadow: 'shadow'};
function fxPlay(name, x, y, sc = 1, dur = .4, yoff = 0, rot = 0) {
  const fr = getFx()[name]; if (!fr) return;
  addVfx(dur, (c, k) => {
    const f = fr[Math.min(fr.length - 1, Math.floor(k * fr.length))], s = f.width * PS * sc;
    if (rot) { c.save(); c.translate(Math.round(x / PS) * PS, Math.round((y + yoff) / PS) * PS); c.rotate(rot); c.drawImage(f, -s / 2, -s / 2, s, s); c.restore(); }
    else c.drawImage(f, Math.round((x - s / 2) / PS) * PS, Math.round((y - s / 2 + yoff) / PS) * PS, s, s);
  });
}
