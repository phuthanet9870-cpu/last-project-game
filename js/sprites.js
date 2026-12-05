'use strict';
/* ============================================================
   Procedural pixel-art sprites (defined as left-half ASCII, mirrored)
   1 sprite pixel = 1 low-res pixel = PS world pixels
   ============================================================ */
const PS = 3;        // pixel size (world px per art pixel)
const WALL = 51;     // arena wall thickness (world px) = 17 art px
const OUTLINE = '#0d0b12';

function mkFrame(half, pal) {
  const rows = half.map(r => r + r.split('').reverse().join(''));
  const w = rows[0].length, h = rows.length, cw = w + 2, ch = h + 2;
  const g = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? '.' : (rows[y][x] || '.');
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const c = cv.getContext('2d');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = g(x, y); if (k === '.') continue;
    let col = pal[k] || '#ff00ff';
    if (k !== 'e') {
      if (g(x, y - 1) === '.') col = mixCol(col, '#ffffff', .2);
      else if (g(x, y + 1) === '.') col = mixCol(col, '#000000', .28);
      else if (g(x - 1, y) === '.' && x < w / 2) col = mixCol(col, '#ffffff', .08);
      else if (g(x + 1, y) === '.' && x >= w / 2) col = mixCol(col, '#000000', .14);
    }
    c.fillStyle = col; c.fillRect(x + 1, y + 1, 1, 1);
  }
  c.fillStyle = OUTLINE;
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
    if (g(x, y) !== '.') continue;
    if (g(x - 1, y) !== '.' || g(x + 1, y) !== '.' || g(x, y - 1) !== '.' || g(x, y + 1) !== '.') c.fillRect(x + 1, y + 1, 1, 1);
  }
  const fl = document.createElement('canvas'); fl.width = cw; fl.height = ch;
  const f = fl.getContext('2d'); f.drawImage(cv, 0, 0); f.globalCompositeOperation = 'source-in'; f.fillStyle = '#fff'; f.fillRect(0, 0, cw, ch);
  return {c: cv, flash: fl, w: cw, h: ch, tints: {}};
}
function tintOf(fr, col) {
  if (fr.tints[col]) return fr.tints[col];
  const t = document.createElement('canvas'); t.width = fr.w; t.height = fr.h;
  const x = t.getContext('2d'); x.drawImage(fr.c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, fr.w, fr.h);
  return fr.tints[col] = t;
}

/* ---- humanoid template (12x16, 2 walk frames) ---- */
const HEADS = {
  helm: ['....hh', '...hhh', '...hhh', '...ses', '....ss'],
  hood: ['....hh', '...hhh', '..hhhh', '..hhes', '...hss'],
  bare: ['...hhh', '..hhhh', '..hsss', '...ses', '....ss'],
};
const BODY = ['....bb', '..bbbb', '.sbbaa', '.sbbbb', '..bbbb', '..bbaa', '...bbb', '...ll.', '...ll.', '..lll.', '..fff.'];
const LEGS_B = ['..ll..', '..ll..', '..fff.'];
function humanoid(head, walk) {
  const body = BODY.slice(); if (walk) body.splice(body.length - 3, 3, ...LEGS_B);
  return HEADS[head].concat(body);
}
const SPEC = {
  imp: [['h....', 'hh.rr', '.hrrr', '..rer', '..rrr', '.wrrr', 'w.rrr', '...rr', '...r.', '...rr']],
  brute: [['......hh', '....hhhh', '....hsss', '....sess', '....ssss', '..bbbbbb', '.sbbbbbb', 'sssbbaaa', 'sssbbbbb', '.sbbbbbb', '..bbbaaa', '..bbbbbb', '....bbbb', '....lll.', '....lll.', '...ffff.']],
  bloat: [['....gg', '..gggg', '.ggggg', '.geggg', 'gggggg', 'ggwggg', 'gggggg', 'ggggmm', '.ggggg', '..gggg', '....gg']],
  gorrak: [['.......c..c.', '.......ccccc', '......hhhhhh', '.....hhhhhhh', '.....hhooohh', '.....hhooohh', '.....hhhhhho', '......hhhhhh', '.......ththt', '..hhh.hhhhhh', '.hhhh.hrhrhr', '.hh...hhhhhh', '.hh...hrhrhr', '.hh....hhhhh', '.hhh....hhhh', '..hh.....aaa', '.........aaa', '.......hhh..', '.......hhh..', '......hhhh..', '......ffff..']],
  vessa: [['..f...y', '.ff.fyy', '.fffyyy', '.ffssss', '.fsesss', '..ffsss', '..aaaaa', '.dddddd', 'sdddddd', '.ddaaaa', '..ddddd', '.dddddd', '.dddddd', 'ddffddd', 'ffyffyf', '.f.y.f.']],
  hollow: [['c..c..c.', 'cccccccc', '..vvvvvv', '.vvvvvvv', '.vvvevvv', '.vvvvvvv', '..vvvvvv', '.vvppvvv', 'vvvvppvv', 'vvvvvvvv', 'vvkvvkvv', 'vvvvvvvv', '.vvvvvvv', '.vvvvvvv', '..vvvvvv', '..vv.vvv', '.vv..vvv']],
};
const CPAL = {
  warrior:  {h:'#a9b2c4', s:'#e8b890', e:'#101018', b:'#8d97ad', a:'#c0392b', l:'#5a4636', f:'#2a2220', head:'helm'},
  ranger:   {h:'#2f7a43', s:'#e8b890', e:'#101018', b:'#468f55', a:'#9a6a32', l:'#6a5238', f:'#3a2c20', head:'hood'},
  mage:     {h:'#2b55b0', s:'#e8b890', e:'#101018', b:'#3f78e0', a:'#ffe14d', l:'#3f78e0', f:'#1a1e40', head:'hood'},
  necro:    {h:'#3a2450', s:'#d8d0e0', e:'#c58bff', b:'#5f3f86', a:'#c58bff', l:'#3a2450', f:'#1a1020', head:'hood'},
  paladin:  {h:'#f0cc50', s:'#e8b890', e:'#101018', b:'#ece7d8', a:'#f0cc50', l:'#8a7a50', f:'#5a4a30', head:'helm'},
  assassin: {h:'#1f4a46', s:'#e8b890', e:'#2ec4a6', b:'#2f6b64', a:'#2ec4a6', l:'#1f3330', f:'#101818', head:'hood'},
};
const EPAL = {
  husk:   {head:'bare', h:'#4a4a3a', s:'#8a9a78', e:'#ffec6a', b:'#6a5a48', a:'#4a3a2a', l:'#4f5a44', f:'#2a2a22'},
  archer: {head:'hood', h:'#6a4a30', s:'#c8a078', e:'#101018', b:'#8a6a48', a:'#4a3420', l:'#4a3a2a', f:'#2a2018'},
  hexer:  {head:'hood', h:'#4a3a80', s:'#c8b0e0', e:'#ffe14d', b:'#6a5aa0', a:'#ffd24a', l:'#6a5aa0', f:'#3a2a60'},
  imp:    {h:'#2a1010', r:'#d04a4a', e:'#ffe14d', w:'#7a2a2a'},
  brute:  {h:'#4a3a34', s:'#9a8272', e:'#ff5030', b:'#6a5a52', a:'#3a2a24', l:'#5a4a42', f:'#2a2220'},
  bloat:  {g:'#b8c04a', e:'#2a3000', w:'#8a9a2a', m:'#3a4a10'},
  gorrak: {h:'#e5dcc0', o:'#1a1410', c:'#e8c040', t:'#b8b098', r:'#6a6450', a:'#a02020', f:'#6a6450'},
  vessa:  {f:'#ff7a3d', y:'#ffd24a', s:'#f4c9a0', e:'#ffffff', d:'#8a1c10', a:'#ffb040'},
  hollow: {v:'#2a1840', p:'#b070ff', c:'#e0b0ff', e:'#ffffff', k:'#120a1c'},
  skel:   {head:'bare', h:'#e0dccb', s:'#e0dccb', e:'#b070ff', b:'#cfc9b4', a:'#8a8470', l:'#cfc9b4', f:'#8a8470'},
  golem:  {h:'#6a6475', s:'#8a849a', e:'#c58bff', b:'#7a7488', a:'#4a4458', l:'#6a6475', f:'#3a3448'},
};
const SPR_CACHE = {};
function tintPal(p, acc, t) { const o = {}; for (const k in p) o[k] = (k === 'head' || k === 'e' || p[k][0] !== '#') ? p[k] : mixCol(p[k], acc, t); return o; }
function buildSet(frames, pal) { const fr = frames.map(f => mkFrame(f, pal)); return {fr, w: fr[0].w, h: fr[0].h}; }
function classSprite(cls) {
  const id = 'c_' + cls; if (SPR_CACHE[id]) return SPR_CACHE[id];
  const p = CPAL[cls]; return SPR_CACHE[id] = buildSet([humanoid(p.head, false), humanoid(p.head, true)], p);
}
function monsterSprite(type, acc) {
  const id = type + '|' + acc; if (SPR_CACHE[id]) return SPR_CACHE[id];
  let p = EPAL[type]; if (!['gorrak', 'vessa', 'hollow', 'skel', 'golem'].includes(type)) p = tintPal(p, acc, .22);
  let frames;
  if (p.head) frames = [humanoid(p.head, false), humanoid(p.head, true)];
  else frames = SPEC[type] ? SPEC[type] : [SPEC.brute[0]];
  if (type === 'golem') frames = SPEC.brute;
  return SPR_CACHE[id] = buildSet(frames, p);
}
const SPR_SCALE = {gorrak: 1.35, vessa: 1.55, hollow: 1.4, brute: 1, golem: 1.3};

/* draw sprite with feet at (x, fy). opts: flip, flash, tint, alpha, sc, frame */
function drawSpr(c, set, x, fy, o = {}) {
  const fr = set.fr[(o.frame || 0) % set.fr.length], sc = o.sc || 1;
  const w = fr.w * PS * sc, h = fr.h * PS * sc;
  const px = Math.round(x / PS) * PS, py = Math.round(fy / PS) * PS;
  if (!o.flip && o.alpha == null && !o.glow) {            // fast path: no state save/restore (hot loop)
    c.drawImage(o.flash ? fr.flash : fr.c, px - w / 2, py - h, w, h);
    if (o.tint) { const ga = c.globalAlpha; c.globalAlpha = ga * (o.tintA || .45); c.drawImage(tintOf(fr, o.tint), px - w / 2, py - h, w, h); c.globalAlpha = ga; }
    return h;
  }
  c.save(); c.translate(px, py);
  if (o.flip) c.scale(-1, 1);
  if (o.alpha != null) c.globalAlpha = o.alpha;
  const img = o.flash ? fr.flash : fr.c;
  if (o.glow) { c.shadowColor = o.glow; c.shadowBlur = 7; }
  c.drawImage(img, -w / 2, -h, w, h);
  c.shadowBlur = 0;
  if (o.tint) { c.globalAlpha = (o.alpha != null ? o.alpha : 1) * (o.tintA || .45); c.drawImage(tintOf(fr, o.tint), -w / 2, -h, w, h); }
  c.restore();
  return h;
}

/* ============================================================
   Pixel FX sheet — 9 effects x 6 frames, 32x32 art px each
   ============================================================ */
const FX_N = 6, FX_S = 32;
function lcg(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
const FXDEF = {
  hit(c, k, i, R) {
    const cx = 16, cy = 16, cols = ['#ffffff', '#fff2a0', '#ffc040', '#ff8a30', '#a04020', '#402010'];
    for (let j = 0; j < 8; j++) {
      const a = j * TAU / 8 + (j % 2 ? .2 : 0), l0 = 2 + k * 6, l1 = 4 + k * 10 - (j % 2 ? 2 : 0);
      for (let d = l0; d < l1; d++) { c.fillStyle = cols[Math.min(5, i + (d > l1 - 2 ? 1 : 0))]; c.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d), 1, 1); }
    }
    if (i < 3) { c.fillStyle = '#fff'; const s = 4 - i; c.fillRect(cx - s, cy - 1, s * 2, 2); c.fillRect(cx - 1, cy - s, 2, s * 2); }
  },
  slash(c, k, i, R) {
    const cols = ['#ffffff', '#d8f6ff', '#9fe4ff', '#5ab0e0', '#3070a0', '#203050'];
    const sweep = Math.min(1, k * 1.8), a0 = -2.2;
    for (let t = 0; t <= 1; t += .02) {
      if (t > sweep) break; const a = a0 + t * 3.0, thick = (1 - Math.abs(t - .5) * 1.6) * (5 - k * 3);
      for (let r = 11; r < 11 + thick; r++) if (!(i > 3 && R() < .5)) { c.fillStyle = cols[Math.min(5, i)]; c.fillRect(Math.round(16 + Math.cos(a) * r), Math.round(18 + Math.sin(a) * r), 1, 1); }
    }
  },
  fire(c, k, i, R) {
    const rad = i < 4 ? 3 + i * 3.2 : 12 - (i - 4) * 2;
    for (let y = 0; y < FX_S; y++) for (let x = 0; x < FX_S; x++) {
      const d = Math.hypot(x - 16, y - 16 - (i > 3 ? -(i - 3) * 2 : 0)) + R() * 2.2 - 1;
      if (d > rad) continue; const t = d / rad;
      c.fillStyle = i > 3 && R() < .35 ? '#2a1a14' : t < .35 ? '#fff2a0' : t < .62 ? '#ffb030' : t < .85 ? '#ff6a20' : '#a02010'; c.fillRect(x, y, 1, 1);
    }
  },
  ice(c, k, i, R) {
    for (let j = 0; j < 7; j++) {
      const a = j * TAU / 7 + .3, len = (2 + Math.min(1, k * 1.6) * 11) * (j % 2 ? .75 : 1);
      for (let d = 1; d < len; d++) { if (i > 3 && R() < .45) continue; const x = Math.round(16 + Math.cos(a) * d), y = Math.round(16 + Math.sin(a) * d); c.fillStyle = d > len - 3 ? '#ffffff' : '#9fe4ff'; c.fillRect(x, y, 1, 1); if (d < len * .6) { c.fillStyle = '#4aa0d8'; c.fillRect(x + 1, y, 1, 1); } }
    }
    if (i < 3) { c.fillStyle = '#e8fbff'; c.fillRect(14, 14, 4, 4); }
  },
  lightning(c, k, i, R) {
    for (let j = 0; j < 3; j++) {
      let x = 16, y = 16; const a = (j * TAU / 3) + R() * .8 + 1;
      for (let d = 0; d < 10; d++) { x += Math.cos(a) * 1.1 + (R() - .5) * 2.2; y += Math.sin(a) * 1.1 + (R() - .5) * 2.2; if (i > 4 && R() < .5) continue; c.fillStyle = '#fff2a0'; c.fillRect(Math.round(x), Math.round(y), 1, 1); c.fillStyle = '#ffffff'; if (d % 2) c.fillRect(Math.round(x), Math.round(y), 1, 1); c.fillStyle = 'rgba(255,230,80,.6)'; c.fillRect(Math.round(x) + 1, Math.round(y), 1, 1); }
    }
    if (i < 4) { c.fillStyle = '#ffffff'; c.fillRect(15, 15, 2, 2); }
  },
  heal(c, k, i, R) {
    for (let j = 0; j < 4; j++) {
      const x = 7 + j * 6 + (j % 2) * 2, y = 26 - k * 16 - j * 3 + ((j * 7) % 5); if (y < 2) continue;
      c.fillStyle = i > 3 ? '#5aa070' : '#7aff9a'; c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3);
      c.fillStyle = '#ffffff'; c.fillRect(x, y, 1, 1);
    }
  },
  holy(c, k, i, R) {
    const r = 3 + k * 11; c.fillStyle = i > 4 ? '#8a7a40' : '#ffe9a0';
    for (let a = 0; a < TAU; a += .09) c.fillRect(Math.round(16 + Math.cos(a) * r), Math.round(16 + Math.sin(a) * r), 1, 1);
    const l = 3 + (1 - Math.abs(k - .4)) * 10; c.fillStyle = '#ffffff';
    c.fillRect(16 - l, 16, l * 2, 1); c.fillRect(16, 16 - l, 1, l * 2); if (i < 3) { c.fillRect(14, 14, 4, 4); }
  },
  poison(c, k, i, R) {
    for (let j = 0; j < 6; j++) {
      const x = 6 + j * 4 + ((j * 5) % 3), y = 26 - k * 14 - (j % 3) * 4, rad = 1 + (j % 3); if (y < 3) continue;
      c.fillStyle = '#8be04a'; for (let a = 0; a < TAU; a += .8) c.fillRect(Math.round(x + Math.cos(a) * rad), Math.round(y + Math.sin(a) * rad), 1, 1);
      c.fillStyle = '#d8ffb0'; c.fillRect(Math.round(x - rad / 2), Math.round(y - rad / 2), 1, 1);
    }
  },
  shadow(c, k, i, R) {
    for (let t = 0; t < 40; t++) {
      const a = t * .5 + k * 5, r = t * .33 * (1 - k * .25); if (i > 4 && R() < .5) continue;
      c.fillStyle = t % 3 ? '#b070ff' : '#4a2a80'; c.fillRect(Math.round(16 + Math.cos(a) * r), Math.round(16 + Math.sin(a) * r), 1 + (t < 12 ? 1 : 0), 1 + (t < 12 ? 1 : 0));
    }
    if (i < 3) { c.fillStyle = '#e0b0ff'; c.fillRect(14, 14, 4, 4); }
  },
};
let _fx = null;
function getFx() {
  if (_fx) return _fx; _fx = {};
  let seed = 7;
  for (const name in FXDEF) {
    _fx[name] = [];
    for (let i = 0; i < FX_N; i++) {
      const cv = document.createElement('canvas'); cv.width = cv.height = FX_S;
      FXDEF[name](cv.getContext('2d'), i / (FX_N - 1), i, lcg(seed++ * 977));
      _fx[name].push(cv);
    }
  }
  return _fx;
}
/* sprite sheets (also exported as PNG into /assets) */
function buildEffectsSheet() {
  const fx = getFx(), names = Object.keys(fx);
  const cv = document.createElement('canvas'); cv.width = FX_N * FX_S; cv.height = names.length * FX_S;
  const c = cv.getContext('2d'), atlas = {frame: [FX_S, FX_S], frames: FX_N, rows: {}};
  names.forEach((n, r) => { atlas.rows[n] = r; fx[n].forEach((f, i) => c.drawImage(f, i * FX_S, r * FX_S)); });
  return {canvas: cv, atlas};
}
function buildCharacterSheet() {
  const items = [];
  for (const k of Object.keys(CPAL)) items.push({id: 'class_' + k, set: classSprite(k)});
  for (const k of ['husk', 'archer', 'hexer', 'imp', 'brute', 'bloat', 'skel', 'golem', 'gorrak', 'vessa', 'hollow']) items.push({id: k, set: monsterSprite(k, '#8f84b0')});
  const cell = 40, cols = 8; // each entry uses up to 2 frames side by side -> 2 cells wide? keep 1 cell per frame
  const frames = []; items.forEach(it => it.set.fr.forEach((f, i) => frames.push({id: it.id + (it.set.fr.length > 1 ? '_' + (i ? 'walk' : 'idle') : ''), f})));
  const rows = Math.ceil(frames.length / cols), big = ['gorrak', 'vessa', 'hollow'];
  const cv = document.createElement('canvas'); cv.width = cols * cell; cv.height = rows * cell;
  const c = cv.getContext('2d'), atlas = {cell, frames: {}};
  frames.forEach((fr, n) => {
    const x = (n % cols) * cell, y = Math.floor(n / cols) * cell;
    const w = Math.min(cell, fr.f.w), h = Math.min(cell, fr.f.h);
    const ok = fr.f.w <= cell && fr.f.h <= cell;
    c.drawImage(fr.f.c, x + (cell - fr.f.w) / 2 | 0, y + (cell - fr.f.h) | 0);
    atlas.frames[fr.id] = {x, y, w: cell, h: cell, sprite: [fr.f.w, fr.f.h], oversize: !ok};
  });
  return {canvas: cv, atlas};
}
