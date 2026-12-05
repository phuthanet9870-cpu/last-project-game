'use strict';
/* ============================================================
   RIFTBOUND — farming maps (tile caves, 25 maps + bunker hub)
   - seeded generators (cave / rooms / maze / rivers / islands / arena)
   - chunked pixel renderer (only visible chunks are drawn and cached)
   - BFS flow field so monsters path around walls
   ============================================================ */
const TS = 36, CS = 14, TU = TS / PS;          // tile px, chunk size in tiles, tile size in art px (12)
const T_FLOOR = 0, T_WALL = 1, T_LIQ = 2, T_BRIDGE = 3, T_CRATE = 4, T_PILLAR = 5, T_PLATE = 6;
const SOLID_T = [0, 1, 1, 0, 1, 1, 0], SHOT_T = [0, 1, 0, 0, 1, 1, 0];   // blocks walking / blocks projectiles

function mkRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash2(x, y, s) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s | 0, 2147483647)) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }

/* ---------- regions ---------- */
const REGIONS = {
  ashen: {n: 'Ashen Crypts',      th: 'สุสานถ้ำเถ้าถ่าน',  col: '#8f84b0', floor: ['#262431', '#2e2b3a'], wall: '#12101a', face: '#403c52', rim: '#6a6484', liq: ['#16222e', '#20344a', '#3a5a78'], shore: '#0c1018', acc: '#8f84b0', bg: '#16151c', tile: '#22202b'},
  ember: {n: 'Ember Depths',      th: 'ถ้ำลาวาเพลิง',      col: '#ff7a3d', floor: ['#2e1b19', '#3b221d'], wall: '#150a0a', face: '#563026', rim: '#8a4a34', liq: ['#c02a08', '#ff6a1a', '#ffc040'], shore: '#240806', acc: '#ff7a3d', bg: '#211110', tile: '#34191a'},
  frost: {n: 'Frozen Hollows',    th: 'ถ้ำน้ำแข็งคริสตัล', col: '#6fd0ff', floor: ['#1d2b3a', '#25384c'], wall: '#0a121c', face: '#37526c', rim: '#8ab8d8', liq: ['#0e2a44', '#1a4a72', '#4aa0d0'], shore: '#08121e', acc: '#6fd0ff', bg: '#0f1923', tile: '#182a3b'},
  spore: {n: 'Sporewood Grottos', th: 'ถ้ำเห็ดพิษ',        col: '#8be04a', floor: ['#1a2b1f', '#223729'], wall: '#08130c', face: '#2e4a36', rim: '#5a8a52', liq: ['#1c3a14', '#3a6a1c', '#7ab030'], shore: '#0a1608', acc: '#8be04a', bg: '#111b13', tile: '#1a2c1e'},
  bunker: {n: 'Bunker',          th: 'บังเกอร์ศูนย์รวม',   col: '#9fb4d0', floor: ['#262b34', '#2c323d'], wall: '#0e1016', face: '#454e5e', rim: '#7a8aa0', liq: ['#111', '#222', '#333'], shore: '#080a10', acc: '#9fb4d0', bg: '#14171d', tile: '#262b34'},
};
const REGION_ORDER = ['ashen', 'ember', 'frost', 'spore'];

/* extra monsters: same sprites as the base six but re-tinted + re-tuned, so every region feels different */
(function () {
  const E = (b, o) => Object.assign({}, ET[b], {minF: 1}, o);
  Object.assign(ET, {
    ghoul:       E('husk',   {n: 'Ghoul',          hp: 1.15, spd: 66, spr: 'husk',   acc: '#7aa88c', tn: .55, col: '#7a9a88'}),
    bone_archer: E('archer', {n: 'Bone Archer',    hp: .75,  spr: 'archer', acc: '#e0d8c0', tn: .6,  col: '#d8d0b8'}),
    crypt_brute: E('brute',  {n: 'Crypt Brute',    hp: 3.6,  spr: 'brute',  acc: '#9a8cc8', tn: .5,  col: '#8f84b0'}),
    wraith:      E('hexer',  {n: 'Wraith',         spd: 78, hp: .8, spr: 'hexer', acc: '#7a8ac0', tn: .6, col: '#7a8ac0'}),
    cinder_husk: E('husk',   {n: 'Cinder Husk',    hp: 1.2,  spr: 'husk',   acc: '#ff6a30', tn: .55, col: '#ff6a30'}),
    lava_imp:    E('imp',    {n: 'Lava Imp',       spd: 134, spr: 'imp',    acc: '#ff8a30', tn: .5,  col: '#ff7a3d'}),
    magma_brute: E('brute',  {n: 'Magma Brute',    hp: 3.8,  dmg: 2.1, spr: 'brute', acc: '#ff7a30', tn: .55, col: '#ff8a40'}),
    fire_hexer:  E('hexer',  {n: 'Flame Hexer',    spr: 'hexer',  acc: '#ff6a2a', tn: .6,  col: '#ff6a2a'}),
    ember_bloat: E('bloat',  {n: 'Ember Bloat',    spr: 'bloat',  acc: '#ffa030', tn: .55, col: '#ffb040'}),
    frost_husk:  E('husk',   {n: 'Frost Husk',     hp: 1.2,  spr: 'husk',   acc: '#8fe0ff', tn: .55, col: '#8fe0ff'}),
    ice_imp:     E('imp',    {n: 'Ice Imp',        spr: 'imp',    acc: '#bfeaff', tn: .6,  col: '#bfeaff'}),
    frost_archer:E('archer', {n: 'Frost Archer',   spr: 'archer', acc: '#6fd0ff', tn: .55, col: '#6fd0ff'}),
    glacier_brute:E('brute', {n: 'Glacier Brute',  hp: 4,    spr: 'brute',  acc: '#a0d8ff', tn: .55, col: '#a0d8ff'}),
    frost_hexer: E('hexer',  {n: 'Frost Hexer',    spr: 'hexer',  acc: '#7ad8ff', tn: .6,  col: '#7ad8ff'}),
    spore_husk:  E('husk',   {n: 'Spore Husk',     hp: 1.2,  spr: 'husk',   acc: '#8be04a', tn: .55, col: '#8be04a'}),
    sporeling:   E('imp',    {n: 'Sporeling',      spr: 'imp',    acc: '#c8e04a', tn: .55, col: '#c8e04a'}),
    shroom_bloat:E('bloat',  {n: 'Shroom Bloat',   spr: 'bloat',  acc: '#7ad04a', tn: .5,  col: '#8be04a'}),
    rot_archer:  E('archer', {n: 'Rot Archer',     spr: 'archer', acc: '#a0c060', tn: .55, col: '#a0c060'}),
    bog_brute:   E('brute',  {n: 'Bog Brute',      hp: 4,    spr: 'brute',  acc: '#7a9a40', tn: .55, col: '#6a8a40'}),
    toxic_hexer: E('hexer',  {n: 'Toxic Hexer',    spr: 'hexer',  acc: '#70c040', tn: .6,  col: '#70c040'}),
  });
})();

/* ---------- map table ---------- */
// [id, name, th, region, generator, W, H, seed, level(f), mobs, opts, spawn density (tiles per group), boss]
const MAP_ROWS = [
  [1,  'Crypt Gate',            'ประตูสุสาน',            'ashen', 'cave',    150, 112, 1101,  1, ['husk', 'ghoul', 'imp'],                         {fill: .47},                      170],
  [2,  'Bone Hollow',           'โพรงกระดูก',            'ashen', 'rooms',   150, 112, 1202,  3, ['ghoul', 'bone_archer', 'husk'],                 {rooms: 26},                      150],
  [3,  'Forgotten Catacombs',   'สุสานใต้ดินที่ถูกลืม',  'ashen', 'maze',    140, 105, 1303,  5, ['ghoul', 'crypt_brute', 'imp'],                  {},                               120],
  [4,  'Gravewater Tunnels',    'อุโมงค์น้ำสุสาน',       'ashen', 'rivers',  170, 124, 1404,  7, ['bone_archer', 'ghoul', 'wraith'],               {liq: 1, rivers: 2},              170],
  [5,  'Skull Warrens',         'รังกะโหลก',             'ashen', 'cave',    180, 130, 1505,  9, ['crypt_brute', 'ghoul', 'wraith', 'imp'],        {fill: .5, iter: 5},              160],
  [6,  'Ossuary Halls',         'โถงกระดูก',             'ashen', 'rooms',   170, 126, 1606, 11, ['wraith', 'bone_archer', 'crypt_brute'],         {rooms: 32, pillars: 1},          140],
  [7,  'Gorrak’s Throne',       'บัลลังก์กอร์ราก',       'ashen', 'arena',   140, 110, 1707, 13, ['crypt_brute', 'ghoul', 'bone_archer'],          {},                               230, 'gorrak'],
  [8,  'Cinder Passage',        'ทางเดินเถ้าไฟ',         'ember', 'cave',    160, 120, 1808, 15, ['cinder_husk', 'lava_imp', 'fire_hexer'],        {fill: .46},                      160],
  [9,  'Magma Veins',           'เส้นเลือดลาวา',         'ember', 'rivers',  180, 130, 1909, 17, ['lava_imp', 'cinder_husk', 'magma_brute'],       {liq: 1, rivers: 3},              170],
  [10, 'Ashfall Warren',        'รังเถ้าถ่าน',           'ember', 'maze',    150, 112, 2010, 19, ['cinder_husk', 'ember_bloat', 'fire_hexer'],     {},                               120],
  [11, 'Obsidian Halls',        'โถงออบซิเดียน',         'ember', 'rooms',   170, 126, 2111, 21, ['magma_brute', 'fire_hexer', 'lava_imp'],        {rooms: 30, pillars: 1},          140],
  [12, 'Lava Lake Isles',       'เกาะทะเลสาบลาวา',       'ember', 'islands', 190, 140, 2212, 23, ['lava_imp', 'ember_bloat', 'magma_brute'],       {isl: 10},                        180],
  [13, 'Ember Queen’s Court',   'ลานราชินีเพลิง',        'ember', 'arena',   140, 110, 2313, 25, ['magma_brute', 'fire_hexer', 'lava_imp'],        {},                               230, 'vessa'],
  [14, 'Rime Tunnels',          'อุโมงค์น้ำค้างแข็ง',    'frost', 'cave',    170, 126, 2414, 27, ['frost_husk', 'ice_imp', 'frost_archer'],        {fill: .45},                      170],
  [15, 'Frozen Lakes',          'ทะเลสาบน้ำแข็ง',        'frost', 'islands', 200, 148, 2515, 29, ['ice_imp', 'frost_archer', 'glacier_brute'],     {isl: 11},                        190],
  [16, 'Crystal Maze',          'เขาวงกตคริสตัล',        'frost', 'maze',    160, 120, 2616, 31, ['frost_husk', 'frost_hexer', 'ice_imp'],         {},                               120],
  [17, 'Glacier Halls',         'โถงธารน้ำแข็ง',         'frost', 'rooms',   180, 134, 2717, 33, ['glacier_brute', 'frost_hexer', 'frost_archer'], {rooms: 34, pillars: 1},          150],
  [18, 'Whiteout Chasm',        'หุบเหวพายุหิมะ',        'frost', 'rivers',  190, 140, 2818, 35, ['frost_husk', 'glacier_brute', 'frost_hexer'],   {liq: 1, rivers: 3},              170],
  [19, 'Frozen Throne',         'บัลลังก์น้ำแข็ง',       'frost', 'arena',   140, 110, 2919, 37, ['glacier_brute', 'frost_hexer', 'frost_archer'], {},                               230, 'hollow'],
  [20, 'Mycelium Caves',        'ถ้ำเส้นใยเห็ด',         'spore', 'cave',    180, 132, 3020, 39, ['spore_husk', 'sporeling', 'rot_archer'],        {fill: .47},                      170],
  [21, 'Bogwater Grotto',       'ถ้ำหนองน้ำ',            'spore', 'islands', 200, 150, 3121, 41, ['sporeling', 'shroom_bloat', 'toxic_hexer'],     {isl: 12},                        190],
  [22, 'Spore Labyrinth',       'เขาวงกตสปอร์',          'spore', 'maze',    170, 126, 3222, 43, ['spore_husk', 'shroom_bloat', 'bog_brute'],      {},                               120],
  [23, 'Rotroot Warren',        'รังรากเน่า',            'spore', 'rooms',   190, 140, 3323, 45, ['bog_brute', 'toxic_hexer', 'rot_archer'],       {rooms: 36, pillars: 1},          150],
  [24, 'Fungal Rivers',         'แม่น้ำเห็ดพิษ',         'spore', 'rivers',  200, 150, 3424, 47, ['spore_husk', 'toxic_hexer', 'bog_brute'],       {liq: 1, rivers: 3},              170],
  [25, 'The Hollow Heart',      'หัวใจแห่งความกลวง',     'spore', 'arena',   150, 120, 3525, 50, ['bog_brute', 'toxic_hexer', 'sporeling'],        {},                               230, 'hollow2'],
];
const MAPS = MAP_ROWS.map(r => ({id: r[0], n: r[1], th: r[2], region: r[3], gen: r[4], W: r[5], H: r[6], seed: r[7], f: r[8], mobs: r[9], o: r[10], dens: r[11], boss: r[12] || null}));
const mapLv = m => clamp(Math.round(m.f), 1, 50);

/* ---------- grid helpers ---------- */
const walkT = t => t === T_FLOOR || t === T_BRIDGE || t === T_PLATE;
function carveRect(t, W, H, x0, y0, w, h, v = 0) { for (let y = Math.max(2, y0); y < Math.min(H - 2, y0 + h); y++) for (let x = Math.max(2, x0); x < Math.min(W - 2, x0 + w); x++) t[y * W + x] = v; }
function carveDisc(t, W, H, cx, cy, r, v = 0, only = null) {
  for (let y = Math.max(2, Math.floor(cy - r)); y <= Math.min(H - 3, Math.ceil(cy + r)); y++) for (let x = Math.max(2, Math.floor(cx - r)); x <= Math.min(W - 3, Math.ceil(cx + r)); x++)
    if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r && (!only || only.includes(t[y * W + x]))) t[y * W + x] = v;
}
function carveLine(t, W, H, x0, y0, x1, y1, wid, v = 0, only = null) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) carveDisc(t, W, H, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, wid / 2, v, only);
}
function carveL(t, W, H, x0, y0, x1, y1, wid, rng) {
  if (rng() < .5) { carveLine(t, W, H, x0, y0, x1, y0, wid); carveLine(t, W, H, x1, y0, x1, y1, wid); }
  else { carveLine(t, W, H, x0, y0, x0, y1, wid); carveLine(t, W, H, x0, y1, x1, y1, wid); }
}
function clearAt(t, W, H, x, y, r) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H || t[yy * W + xx] !== T_FLOOR) return false; } return true; }
function bfsDist(t, W, H, sx, sy) {
  const d = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H); let h = 0, e = 0;
  d[sy * W + sx] = 0; q[e++] = sy * W + sx;
  while (h < e) {
    const c = q[h++], x = c % W, y = (c / W) | 0, nd = d[c] + 1;
    if (x > 0 && d[c - 1] < 0 && walkT(t[c - 1])) { d[c - 1] = nd; q[e++] = c - 1; }
    if (x < W - 1 && d[c + 1] < 0 && walkT(t[c + 1])) { d[c + 1] = nd; q[e++] = c + 1; }
    if (y > 0 && d[c - W] < 0 && walkT(t[c - W])) { d[c - W] = nd; q[e++] = c - W; }
    if (y < H - 1 && d[c + W] < 0 && walkT(t[c + W])) { d[c + W] = nd; q[e++] = c + W; }
  }
  return d;
}

/* ---------- generators ---------- */
function caCave(W, H, rng, fill, iter) {
  let t = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) t[y * W + x] = (x < 3 || y < 3 || x >= W - 3 || y >= H - 3 || rng() < fill) ? 1 : 0;
  for (let k = 0; k < iter; k++) {
    const n2 = new Uint8Array(W * H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      let c = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) c += t[(y + j) * W + x + i] === 1 ? 1 : 0;
      n2[y * W + x] = c >= 5 ? 1 : 0;
    }
    for (let x = 0; x < W; x++) { n2[x] = 1; n2[(H - 1) * W + x] = 1; } for (let y = 0; y < H; y++) { n2[y * W] = 1; n2[y * W + W - 1] = 1; }
    t = n2;
  }
  return t;
}
function joinRegions(t, W, H, rng) {      // keep the biggest cave, tunnel other big pockets into it, fill the rest
  const lab = new Int32Array(W * H).fill(-1), comps = [];
  for (let s = 0; s < W * H; s++) {
    if (t[s] !== 0 || lab[s] >= 0) continue;
    const id = comps.length, cells = [s]; lab[s] = id;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i], x = c % W, y = (c / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const n = yy * W + xx; if (t[n] === 0 && lab[n] < 0) { lab[n] = id; cells.push(n); } }
    }
    comps.push(cells);
  }
  if (!comps.length) return;
  let main = 0; comps.forEach((c, i) => { if (c.length > comps[main].length) main = i; });
  for (let i = 0; i < comps.length; i++) {
    if (i === main) continue;
    if (comps[i].length < 70) { for (const c of comps[i]) t[c] = 1; continue; }
    const a = comps[i][(rng() * comps[i].length) | 0];
    let best = comps[main][0], bd = 1e9;
    for (let k = 0; k < 60; k++) { const b = comps[main][(rng() * comps[main].length) | 0], d = Math.hypot((a % W) - (b % W), ((a / W) | 0) - ((b / W) | 0)); if (d < bd) { bd = d; best = b; } }
    carveL(t, W, H, a % W, (a / W) | 0, best % W, (best / W) | 0, 3, rng);
  }
}
function genCave(W, H, rng, o) { const t = caCave(W, H, rng, o.fill || .46, o.iter || 4); joinRegions(t, W, H, rng); return t; }

function genRooms(W, H, rng, o) {
  const t = new Uint8Array(W * H).fill(1), rooms = [], want = o.rooms || 28;
  for (let a = 0; a < 900 && rooms.length < want; a++) {
    const w = 9 + ((rng() * 14) | 0), h = 8 + ((rng() * 9) | 0), x = 5 + ((rng() * (W - w - 10)) | 0), y = 5 + ((rng() * (H - h - 10)) | 0);
    if (rooms.some(r => x < r.x + r.w + 4 && x + w + 4 > r.x && y < r.y + r.h + 4 && y + h + 4 > r.y)) continue;
    rooms.push({x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1)}); carveRect(t, W, H, x, y, w, h);
  }
  const done = [rooms[0]], rest = rooms.slice(1);
  while (rest.length) {   // join each room to the nearest already-joined one
    let bi = 0, bj = 0, bd = 1e9;
    rest.forEach((r, i) => done.forEach((d, j) => { const dd = Math.hypot(r.cx - d.cx, r.cy - d.cy); if (dd < bd) { bd = dd; bi = i; bj = j; } }));
    carveL(t, W, H, rest[bi].cx, rest[bi].cy, done[bj].cx, done[bj].cy, 3, rng); done.push(rest.splice(bi, 1)[0]);
  }
  for (let k = 0; k < rooms.length * .35; k++) { const a = rooms[(rng() * rooms.length) | 0], b = rooms[(rng() * rooms.length) | 0]; carveL(t, W, H, a.cx, a.cy, b.cx, b.cy, 3, rng); }
  if (o.pillars) for (const r of rooms) if (r.w > 12 && r.h > 10) for (let y = r.y + 3; y < r.y + r.h - 3; y += 4) for (let x = r.x + 3; x < r.x + r.w - 3; x += 5) carveRect(t, W, H, x, y, 2, 2, 1);
  return t;
}

function genMaze(W, H, rng) {
  const P = 5, cw = ((W - 6) / P) | 0, ch = ((H - 6) / P) | 0, t = new Uint8Array(W * H).fill(1);
  const ox = (W - cw * P) >> 1, oy = (H - ch * P) >> 1, seen = new Uint8Array(cw * ch);
  const cell = (cx, cy) => carveRect(t, W, H, ox + cx * P, oy + cy * P, 3, 3);
  const link = (ax, ay, bx, by) => carveRect(t, W, H, ox + Math.min(ax, bx) * P, oy + Math.min(ay, by) * P, (Math.abs(ax - bx) ? P + 3 : 3), (Math.abs(ay - by) ? P + 3 : 3));
  const st = [[(rng() * cw) | 0, (rng() * ch) | 0]]; seen[st[0][1] * cw + st[0][0]] = 1; cell(st[0][0], st[0][1]);
  while (st.length) {
    const [x, y] = st[st.length - 1], nb = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < cw && ny < ch && !seen[ny * cw + nx]) nb.push([nx, ny]); }
    if (!nb.length) { st.pop(); continue; }
    const [nx, ny] = nb[(rng() * nb.length) | 0]; seen[ny * cw + nx] = 1; cell(nx, ny); link(x, y, nx, ny); st.push([nx, ny]);
  }
  for (let i = 0; i < cw * ch * .12; i++) { const x = (rng() * (cw - 1)) | 0, y = (rng() * (ch - 1)) | 0; if (rng() < .5) link(x, y, x + 1, y); else link(x, y, x, y + 1); }
  for (let i = 0; i < cw * ch * .06; i++) { const x = 1 + ((rng() * (cw - 3)) | 0), y = 1 + ((rng() * (ch - 3)) | 0); carveRect(t, W, H, ox + x * P, oy + y * P, 3 + P, 3 + P); }   // dens
  return t;
}

function riverPath(W, H, rng, k, n) {
  const pts = [], vert = rng() < .5, ph = rng() * 6, amp = 8 + rng() * 10, base = (k + 1) / (n + 1);
  const L = vert ? H : W, M = vert ? W : H;
  for (let i = 3; i < L - 3; i += 2) { const m = M * base + Math.sin(i / 17 + ph) * amp + Math.sin(i / 7 + ph * 2) * 3; pts.push(vert ? [m, i] : [i, m]); }
  return pts;
}
function genRivers(W, H, rng, o) {
  const t = caCave(W, H, rng, .42, 4); joinRegions(t, W, H, rng);
  const n = o.rivers || 2, paths = [];
  for (let k = 0; k < n; k++) {
    const p = riverPath(W, H, rng, k, n), wd = 3 + ((rng() * 2) | 0); paths.push([p, wd]);
    for (const [x, y] of p) carveDisc(t, W, H, x, y, wd, T_LIQ);
  }
  for (const [p, wd] of paths) {          // three bridges per river
    for (let b = 0; b < 3; b++) {
      const i = Math.floor(p.length * (.16 + b * .3 + rng() * .1)), [x, y] = p[i], [x2, y2] = p[Math.min(p.length - 1, i + 2)];
      const ang = Math.atan2(y2 - y, x2 - x) + Math.PI / 2, nx = Math.cos(ang), ny = Math.sin(ang), L = wd + 7;
      for (let s = -L; s <= L; s += .5) {
        const bx = Math.round(x + nx * s), by = Math.round(y + ny * s);
        for (let w = -1; w <= 1; w++) { const xx = Math.round(bx - ny * w), yy = Math.round(by + nx * w); if (xx < 3 || yy < 3 || xx >= W - 3 || yy >= H - 3) continue; const c = yy * W + xx; t[c] = t[c] === T_LIQ ? T_BRIDGE : (Math.abs(s) > wd + 1 ? T_FLOOR : t[c]); }
      }
    }
  }
  return t;
}
function genIslands(W, H, rng, o) {
  const t = new Uint8Array(W * H).fill(T_LIQ);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < 3 || y < 3 || x >= W - 3 || y >= H - 3) t[y * W + x] = 1;
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) { const d = Math.min(x - 3, y - 3, W - 4 - x, H - 4 - y); if (d < 7 + Math.sin(x / 5) * 2 + Math.cos(y / 6) * 2) t[y * W + x] = 0; }   // shore
  const isl = [];
  for (let a = 0; a < 400 && isl.length < (o.isl || 10); a++) {
    const r = 9 + rng() * 11, x = 18 + rng() * (W - 36), y = 18 + rng() * (H - 36);
    if (isl.some(q => Math.hypot(q.x - x, q.y - y) < q.r + r + 8)) continue;
    isl.push({x, y, r});
    for (let j = -r - 3; j <= r + 3; j++) for (let i = -r - 3; i <= r + 3; i++) {
      const d = Math.hypot(i, j), ang = Math.atan2(j, i), rr = r * (.82 + .22 * Math.sin(ang * 3 + x) + .12 * Math.sin(ang * 5 + y));
      if (d < rr) { const xx = Math.round(x + i), yy = Math.round(y + j); if (xx > 3 && yy > 3 && xx < W - 4 && yy < H - 4) t[yy * W + xx] = 0; }
    }
    if (r > 12) for (let k = 0; k < 3; k++) carveDisc(t, W, H, x + rng() * r - r / 2, y + rng() * r - r / 2, 1.6, 1);   // rock cover
  }
  const nodes = isl.concat([{x: 12, y: H / 2, r: 4}, {x: W - 13, y: H / 2, r: 4}]), con = [nodes[0]], rest = nodes.slice(1);
  while (rest.length) {
    let bi = 0, bj = 0, bd = 1e9;
    rest.forEach((r, i) => con.forEach((d, j) => { const dd = Math.hypot(r.x - d.x, r.y - d.y); if (dd < bd) { bd = dd; bi = i; bj = j; } }));
    carveLine(t, W, H, rest[bi].x, rest[bi].y, con[bj].x, con[bj].y, 3, T_BRIDGE, [T_LIQ]); con.push(rest.splice(bi, 1)[0]);
  }
  for (let k = 0; k < isl.length * .5; k++) { const a = nodes[(rng() * nodes.length) | 0], b = nodes[(rng() * nodes.length) | 0]; carveLine(t, W, H, a.x, a.y, b.x, b.y, 3, T_BRIDGE, [T_LIQ]); }
  return t;
}
function genArena(W, H, rng, o, info) {
  const t = new Uint8Array(W * H).fill(1), cx = W >> 1, cy = H >> 1, R = 25;
  carveDisc(t, W, H, cx, cy, R, 0);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2; carveDisc(t, W, H, cx + Math.cos(a) * 15, cy + Math.sin(a) * 15, 1.8, 1); }
  const ch = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU + rng() * .2, d = 44 + rng() * 6, x = cx + Math.cos(a) * d * (W / H > 1.3 ? 1.25 : 1), y = cy + Math.sin(a) * d;
    const px = clamp(Math.round(x), 14, W - 15), py = clamp(Math.round(y), 14, H - 15); ch.push({x: px, y: py});
    carveDisc(t, W, H, px, py, 9 + rng() * 3, 0); carveLine(t, W, H, cx, cy, px, py, 5, 0);
    for (let k = 0; k < 3; k++) carveDisc(t, W, H, px + rng() * 8 - 4, py + rng() * 8 - 4, 1.3, 1);
  }
  info.chambers = ch; info.center = {x: cx, y: cy};
  return t;
}

/* ---------- build a whole map ---------- */
function finalizeMap(t, W, H, rng, min) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) t[y * W + x] = 1;
  let st = null, bs = 1e9;
  for (let y = 6; y < H - 6; y += 1) for (let x = 6; x < W - 6; x += 1) {
    if (t[y * W + x] !== 0 || !clearAt(t, W, H, x, y, 2)) continue;
    const sc = x + (H - y) * .35 + rng() * 6; if (sc < bs) { bs = sc; st = {x, y}; }
  }
  if (!st) return null;
  const d = bfsDist(t, W, H, st.x, st.y);
  let fl = 0;
  for (let i = 0; i < W * H; i++) { if (walkT(t[i]) && d[i] < 0) t[i] = (t[i] === T_BRIDGE) ? T_LIQ : 1; else if (d[i] >= 0 && t[i] === 0) fl++; }
  if (fl < min) return null;
  let en = st, bd = -1;
  for (let y = 6; y < H - 6; y++) for (let x = 6; x < W - 6; x++) { const dd = d[y * W + x]; if (dd > bd && t[y * W + x] === 0 && clearAt(t, W, H, x, y, 2)) { bd = dd; en = {x, y}; } }
  return {t, W, H, start: st, end: en, dist: d, floors: fl};
}
function buildMapData(def) {
  for (let a = 0; a < 8; a++) {
    const rng = mkRng(def.seed + a * 7919), info = {};
    const t = def.gen === 'cave' ? genCave(def.W, def.H, rng, def.o) : def.gen === 'rooms' ? genRooms(def.W, def.H, rng, def.o) : def.gen === 'maze' ? genMaze(def.W, def.H, rng)
      : def.gen === 'rivers' ? genRivers(def.W, def.H, rng, def.o) : def.gen === 'islands' ? genIslands(def.W, def.H, rng, def.o) : genArena(def.W, def.H, rng, def.o, info);
    const res = finalizeMap(t, def.W, def.H, rng, def.W * def.H * .1);
    if (res) { Object.assign(res, info); res.rng = mkRng(def.seed * 31 + 5); return res; }
  }
  const rng = mkRng(def.seed), res = finalizeMap(genCave(def.W, def.H, rng, {fill: .4, iter: 4}), def.W, def.H, rng, 100); res.rng = mkRng(7); return res;
}

/* spawn groups, portal / shrine / chest points */
function planSpawns(M, def) {
  const {t, W, H, dist: d, rng} = M, cands = [];
  for (let y = 4; y < H - 4; y++) for (let x = 4; x < W - 4; x++) if (t[y * W + x] === 0 && d[y * W + x] >= 22 && clearAt(t, W, H, x, y, 1)) cands.push(y * W + x);
  for (let i = cands.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0, tmp = cands[i]; cands[i] = cands[j]; cands[j] = tmp; }
  const target = Math.round(M.floors / def.dens * 1.5), cell = new Set(), groups = [], sp = 9;
  for (const c of cands) {
    const x = c % W, y = (c / W) | 0, k = ((x / sp) | 0) + ',' + ((y / sp) | 0);
    if (cell.has(k)) continue; cell.add(k); groups.push({tx: x, ty: y});
    if (groups.length >= target) break;
  }
  const pts = [];
  for (let i = 0; i < 40 && pts.length < 12; i++) { const c = cands[(rng() * cands.length) | 0]; if (c == null) break; const x = c % W, y = (c / W) | 0; if (d[c] > 30 && pts.every(p => Math.hypot(p.tx - x, p.ty - y) > 25)) pts.push({tx: x, ty: y}); }
  return {groups, pts};
}

/* ---------- the bunker hub (hand-placed) ---------- */
function buildHub() {
  const W = 52, H = 38, t = new Uint8Array(W * H).fill(1);
  carveRect(t, W, H, 4, 5, 44, 28, T_PLATE);
  carveRect(t, W, H, 20, 3, 12, 3, T_PLATE);                 // gate alcove at the top
  for (const [x, y] of [[10, 9], [10, 28], [41, 9], [41, 28], [18, 14], [33, 14], [18, 24], [33, 24]]) carveRect(t, W, H, x, y, 2, 2, T_PILLAR);
  for (const [x, y, w, h] of [[5, 6, 3, 2], [44, 6, 3, 2], [5, 30, 3, 2], [44, 30, 3, 2], [23, 30, 6, 1], [6, 18, 1, 3], [45, 18, 1, 3]]) carveRect(t, W, H, x, y, w, h, T_CRATE);
  const pads = [
    {k: 'warp',  tx: 26, ty: 8,  n: 'ประตูมิติ — เลือกแมพฟาร์ม', icon: '🌀', col: '#7ae6ff'},
    {k: 'heal',  tx: 11, ty: 17, n: 'ผู้รักษา — ฟื้น HP/มานา/ยา', icon: '💚', col: '#5aff8a'},
    {k: 'smith', tx: 41, ty: 17, n: 'ช่างตีเหล็ก — กระเป๋า/รีโรล', icon: '⚒️', col: '#ffb060'},
    {k: 'skill', tx: 11, ty: 24, n: 'ครูฝึก — สกิล/พาสซีฟ', icon: '📖', col: '#c58bff'},
    {k: 'rift',  tx: 41, ty: 24, n: 'ศูนย์ท้าทาย — Rift / Torment', icon: '🔥', col: '#ff7a3d'},
    {k: 'descent', tx: 26, ty: 28, n: 'ดันเจียนวนลง (ชั้นไม่รู้จบ + บอส)', icon: '⬇️', col: '#ffe14d'},
  ];
  return {t, W, H, start: {x: 26, y: 19}, dummy: {x: 26, y: 15}, pads};
}

/* ============================================================
   Chunked tile renderer
   ============================================================ */
const CHUNKS = new Map();
function tileAt(tx, ty) { return (tx < 0 || ty < 0 || tx >= G.TW || ty >= G.TH) ? T_WALL : G.tiles[ty * G.TW + tx]; }
const solidTile = (tx, ty) => SOLID_T[tileAt(tx, ty)] === 1;
function solidAtXY(x, y) { return SOLID_T[tileAt(Math.floor(x / TS), Math.floor(y / TS))] === 1; }
function shotBlockedXY(x, y) { return SHOT_T[tileAt(Math.floor(x / TS), Math.floor(y / TS))] === 1; }

function chunkCanvas(cx, cy) {
  const key = G.mapKey + ':' + cx + ',' + cy;
  let c = CHUNKS.get(key);
  if (c) { CHUNKS.delete(key); CHUNKS.set(key, c); return c; }
  c = buildChunk(cx, cy); CHUNKS.set(key, c);
  if (CHUNKS.size > 90) CHUNKS.delete(CHUNKS.keys().next().value);
  return c;
}
function shade(col, a) { return mixCol(col, a >= 0 ? '#ffffff' : '#000000', Math.abs(a)); }
function buildChunk(cx, cy) {
  const S = CS * TU, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), R = G.pal, seed = G.mapSeed, reg = G.regionId;
  for (let j = 0; j < CS; j++) for (let i = 0; i < CS; i++) {
    const tx = cx * CS + i, ty = cy * CS + j, t = tileAt(tx, ty), px = i * TU, py = j * TU, h = hash2(tx, ty, seed), h2 = hash2(ty, tx, seed + 9);
    if (tx >= G.TW || ty >= G.TH) { g.fillStyle = '#000'; g.fillRect(px, py, TU, TU); continue; }
    const n = (dx, dy) => tileAt(tx + dx, ty + dy);
    if (t === T_WALL || t === T_CRATE || t === T_PILLAR) {
      const south = SOLID_T[n(0, 1)] === 0, north = SOLID_T[n(0, -1)] === 0;
      if (south && t === T_WALL) {          // front face (brick)
        g.fillStyle = R.face; g.fillRect(px, py, TU, TU);
        g.fillStyle = shade(R.face, -.22); for (const by of [3, 7, 11]) g.fillRect(px, py + by, TU, 1);
        g.fillStyle = shade(R.face, -.3); for (let r = 0; r < 4; r++) g.fillRect(px + ((r & 1) ? 3 : 7) + ((h * 3 | 0) & 1), py + r * 4, 1, 3);
        g.fillStyle = shade(R.face, .12); g.fillRect(px, py, TU, 1);
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(px, py + TU - 2, TU, 2);
        for (let k = 0; k < 3; k++) { g.fillStyle = h2 > .5 ? shade(R.face, .1) : shade(R.face, -.15); g.fillRect(px + ((h * 97 + k * 5) % 11 | 0), py + ((h2 * 89 + k * 3) % 10 | 0), 1, 1); }
        if (h < .05) {                       // wall torch
          g.fillStyle = 'rgba(255,170,60,.16)'; g.fillRect(px - 3, py - 2, TU + 6, TU + 4); g.fillStyle = 'rgba(255,170,60,.18)'; g.fillRect(px + 1, py + 1, TU - 2, TU - 2);
          g.fillStyle = '#3a2410'; g.fillRect(px + 5, py + 5, 2, 5); g.fillStyle = '#ffcf5a'; g.fillRect(px + 5, py + 2, 2, 3); g.fillStyle = '#ff7a30'; g.fillRect(px + 5, py + 3, 2, 2); g.fillStyle = '#fff3b0'; g.fillRect(px + 5, py + 2, 1, 1);
        } else if (h > .94 && reg === 'frost') { g.fillStyle = '#bfeaff'; g.fillRect(px + 4, py + 6, 1, 4); g.fillRect(px + 7, py + 7, 1, 3); }
        else if (h > .94 && reg === 'spore') { g.fillStyle = '#4a7a40'; g.fillRect(px + 2, py + 2, 1, 6); g.fillRect(px + 8, py + 3, 1, 5); }
      } else {                               // wall top / pillar top
        g.fillStyle = R.wall; g.fillRect(px, py, TU, TU);
        for (let k = 0; k < 6; k++) { g.fillStyle = shade(R.wall, (hash2(tx * 7 + k, ty, seed) - .4) * .16); g.fillRect(px + ((hash2(tx, ty * 5 + k, seed) * 12) | 0), py + ((hash2(tx + k, ty + k, seed) * 12) | 0), 2, 1); }
        if (north) { g.fillStyle = R.rim; g.fillRect(px, py, TU, 1); g.fillStyle = shade(R.rim, -.4); g.fillRect(px, py + 1, TU, 1); }
        if (SOLID_T[n(-1, 0)] === 0) { g.fillStyle = shade(R.rim, -.45); g.fillRect(px, py, 1, TU); }
        if (SOLID_T[n(1, 0)] === 0) { g.fillStyle = shade(R.rim, -.45); g.fillRect(px + TU - 1, py, 1, TU); }
      }
      if (t === T_CRATE) {
        g.fillStyle = '#2a2018'; g.fillRect(px, py, TU, TU); g.fillStyle = '#6a4a2a'; g.fillRect(px + 1, py + 1, TU - 2, TU - 2); g.fillStyle = '#8a6438'; g.fillRect(px + 1, py + 1, TU - 2, 2);
        g.fillStyle = '#3a2814'; g.fillRect(px + 1, py + 5, TU - 2, 1); g.fillRect(px + 5, py + 1, 1, TU - 2); g.fillStyle = '#c0a060'; g.fillRect(px + 5, py + 5, 2, 2);
      } else if (t === T_PILLAR) {
        g.fillStyle = '#1a1c24'; g.fillRect(px, py, TU, TU); g.fillStyle = '#4a5260'; g.fillRect(px + 1, py + 1, TU - 2, TU - 2); g.fillStyle = '#6a7484'; g.fillRect(px + 1, py + 1, 3, TU - 2);
        g.fillStyle = '#2a2e38'; g.fillRect(px + TU - 3, py + 1, 2, TU - 2); g.fillStyle = '#ffcf5a'; g.fillRect(px + 4, py + 2, 4, 2); g.fillStyle = '#ff7a30'; g.fillRect(px + 5, py + 3, 2, 2);
      }
      continue;
    }
    if (t === T_LIQ) {
      const L = R.liq, lava = reg === 'ember' || G.liqKind === 'lava', bog = reg === 'spore' || G.liqKind === 'bog';
      g.fillStyle = L[0]; g.fillRect(px, py, TU, TU);
      for (let k = 0; k < 9; k++) { const q = hash2(tx * 11 + k, ty * 13 - k, seed); g.fillStyle = q < .5 ? L[1] : (q < .85 ? L[0] : L[2]); const w = lava ? 3 : 2; g.fillRect(px + ((hash2(k, tx, ty + seed) * 12) | 0), py + ((hash2(ty, k, tx + seed) * 12) | 0), w, lava ? 2 : 1); }
      if (lava) { g.fillStyle = L[2]; g.fillRect(px + ((h * 10) | 0), py + ((h2 * 10) | 0), 2, 2); }
      else { g.fillStyle = bog ? 'rgba(140,200,60,.35)' : 'rgba(180,230,255,.3)'; g.fillRect(px + ((h * 8) | 0), py + ((h2 * 10) | 0), 3, 1); }
      if (SOLID_T[n(0, -1)] === 0 && n(0, -1) !== T_LIQ) { g.fillStyle = R.shore; g.fillRect(px, py, TU, 3); g.fillStyle = shade(R.shore, .15); g.fillRect(px, py + 3, TU, 1); }
      if (n(-1, 0) !== T_LIQ && n(-1, 0) !== T_WALL) { g.fillStyle = R.shore; g.fillRect(px, py, 2, TU); }
      if (n(1, 0) !== T_LIQ && n(1, 0) !== T_WALL) { g.fillStyle = R.shore; g.fillRect(px + TU - 2, py, 2, TU); }
      if (lava) { g.fillStyle = 'rgba(255,120,30,.10)'; g.fillRect(px - 2, py - 2, TU + 4, TU + 4); }
      continue;
    }
    // ---- walkable ground ----
    if (t === T_PLATE) {
      g.fillStyle = (h > .5) ? R.floor[0] : R.floor[1]; g.fillRect(px, py, TU, TU);
      g.fillStyle = shade(R.floor[0], .1); g.fillRect(px, py, TU, 1); g.fillRect(px, py, 1, TU); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(px, py + TU - 1, TU, 1); g.fillRect(px + TU - 1, py, 1, TU);
      g.fillStyle = shade(R.floor[1], .2); g.fillRect(px + 2, py + 2, 1, 1); g.fillRect(px + TU - 3, py + 2, 1, 1); g.fillRect(px + 2, py + TU - 3, 1, 1); g.fillRect(px + TU - 3, py + TU - 3, 1, 1);
      if (((tx + ty) & 3) === 0) { g.fillStyle = 'rgba(255,200,80,.06)'; g.fillRect(px + 1, py + 1, TU - 2, TU - 2); }
      continue;
    }
    if (t === T_BRIDGE) {
      g.fillStyle = '#5a3e22'; g.fillRect(px, py, TU, TU);
      const vert = n(0, -1) === T_LIQ || n(0, 1) === T_LIQ ? false : true;
      for (let k = 0; k < 4; k++) { g.fillStyle = k & 1 ? '#7a5632' : '#6a4a28'; if (vert) g.fillRect(px, py + k * 3, TU, 2); else g.fillRect(px + k * 3, py, 2, TU); }
      g.fillStyle = '#2a1a0c'; if (vert) { if (n(0, -1) === T_LIQ) g.fillRect(px, py, TU, 2); if (n(0, 1) === T_LIQ) g.fillRect(px, py + TU - 2, TU, 2); }
      if (n(-1, 0) === T_LIQ) g.fillRect(px, py, 2, TU); if (n(1, 0) === T_LIQ) g.fillRect(px + TU - 2, py, 2, TU);
      continue;
    }
    g.fillStyle = h > .5 ? R.floor[0] : R.floor[1]; g.fillRect(px, py, TU, TU);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(px, py + TU - 1, TU, 1); g.fillRect(px + TU - 1, py, 1, TU);
    g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(px, py, TU, 1); g.fillRect(px, py, 1, TU);
    for (let k = 0; k < 5; k++) { g.fillStyle = hash2(tx * 3 + k, ty, seed + 3) > .5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.16)'; g.fillRect(px + ((hash2(tx, ty + k, seed) * 12) | 0), py + ((hash2(ty, tx + k, seed) * 12) | 0), 1, 1); }
    if (SOLID_T[n(0, -1)] === 1 && n(0, -1) !== T_LIQ) { g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(px, py, TU, 3); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(px, py + 3, TU, 2); }       // shadow under the wall face
    if (SOLID_T[n(-1, 0)] === 1) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(px, py, 2, TU); }
    if (SOLID_T[n(1, 0)] === 1) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(px + TU - 2, py, 2, TU); }
    // region decoration
    const d = hash2(tx, ty, seed + 77);
    if (reg === 'ashen') {
      if (d < .03) { g.fillStyle = '#d8d0b8'; g.fillRect(px + 2, py + 6, 5, 1); g.fillRect(px + 4, py + 4, 1, 5); g.fillStyle = '#9a927e'; g.fillRect(px + 3, py + 7, 2, 1); }
      else if (d < .045) { g.fillStyle = '#d8d0b8'; g.fillRect(px + 3, py + 4, 4, 4); g.fillStyle = '#16151c'; g.fillRect(px + 4, py + 5, 1, 1); g.fillRect(px + 6, py + 5, 1, 1); g.fillRect(px + 4, py + 7, 3, 1); }
      else if (d < .06) { g.fillStyle = '#3a3846'; g.fillRect(px + 2, py + 5, 4, 3); g.fillStyle = '#4a485a'; g.fillRect(px + 2, py + 5, 4, 1); }
      else if (d < .068) { g.fillStyle = 'rgba(255,220,120,.18)'; g.fillRect(px + 1, py + 2, 8, 8); g.fillStyle = '#e8e0c0'; g.fillRect(px + 4, py + 6, 2, 3); g.fillStyle = '#ffcf5a'; g.fillRect(px + 4, py + 4, 2, 2); }
    } else if (reg === 'ember') {
      if (d < .05) { g.fillStyle = '#ff6a1a'; g.fillRect(px + 3, py + 6, 4, 1); g.fillRect(px + 6, py + 7, 1, 3); g.fillStyle = 'rgba(255,120,30,.18)'; g.fillRect(px + 1, py + 4, 9, 7); }
      else if (d < .075) { g.fillStyle = '#ffb040'; g.fillRect(px + ((h * 9) | 0), py + ((h2 * 9) | 0), 1, 1); }
      else if (d < .1) { g.fillStyle = '#0e0606'; g.fillRect(px + 3, py + 4, 4, 5); g.fillStyle = '#2a1212'; g.fillRect(px + 3, py + 4, 2, 2); }
    } else if (reg === 'frost') {
      if (d < .035) { g.fillStyle = 'rgba(160,230,255,.22)'; g.fillRect(px + 1, py + 3, 10, 7); g.fillStyle = '#bfeaff'; g.fillRect(px + 5, py + 2, 2, 7); g.fillRect(px + 3, py + 5, 2, 4); g.fillRect(px + 7, py + 5, 2, 4); g.fillStyle = '#fff'; g.fillRect(px + 5, py + 2, 1, 3); }
      else if (d < .1) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(px + ((h * 8) | 0), py + ((h2 * 8) | 0), 3, 1); }
    } else if (reg === 'spore') {
      if (d < .045) { const cap = h > .5 ? '#3fe0a0' : '#ff9a4a'; g.fillStyle = 'rgba(100,255,160,.14)'; g.fillRect(px + 1, py + 2, 10, 9); g.fillStyle = '#d8d0b0'; g.fillRect(px + 5, py + 6, 2, 4); g.fillStyle = cap; g.fillRect(px + 3, py + 3, 6, 3); g.fillStyle = shade(cap, .35); g.fillRect(px + 4, py + 3, 2, 1); }
      else if (d < .1) { g.fillStyle = '#2f5a30'; g.fillRect(px + ((h * 8) | 0), py + ((h2 * 8) | 0), 3, 2); }
    }
  }
  return cv;
}
function drawChunks(g, vx0, vy0, vx1, vy1) {
  const cw = CS * TS, c0 = Math.max(0, Math.floor(vx0 / cw)), c1 = Math.min(Math.floor((G.w - 1) / cw), Math.floor(vx1 / cw));
  const r0 = Math.max(0, Math.floor(vy0 / cw)), r1 = Math.min(Math.floor((G.h - 1) / cw), Math.floor(vy1 / cw));
  for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) g.drawImage(chunkCanvas(cx, cy), cx * cw, cy * cw, cw, cw);
}
// 1px-per-tile image used by the minimap and the full-map panel
function buildTileMini() {
  const cv = document.createElement('canvas'); cv.width = G.TW; cv.height = G.TH; const g = cv.getContext('2d'), R = G.pal, im = g.createImageData(G.TW, G.TH);
  const hx = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const cols = {0: hx(shade(R.floor[1], .25)), 1: hx(shade(R.wall, .02)), 2: hx(R.liq[1]), 3: hx('#8a6438'), 4: hx('#6a4a2a'), 5: hx('#4a5260'), 6: hx(shade(R.floor[1], .3))};
  for (let i = 0; i < G.TW * G.TH; i++) { const c = cols[G.tiles[i]] || cols[0]; im.data[i * 4] = c[0]; im.data[i * 4 + 1] = c[1]; im.data[i * 4 + 2] = c[2]; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return cv;
}

/* ============================================================
   Collision + path finding on the tile grid
   ============================================================ */
function resolveTiles(o, r) {
  if (solidAtXY(o.x, o.y)) {       // stuck inside a wall: snap to the nearest open tile
    const tx = Math.floor(o.x / TS), ty = Math.floor(o.y / TS);
    for (let k = 1; k <= 4; k++) { let ok = false; for (let j = -k; j <= k && !ok; j++) for (let i = -k; i <= k; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== k) continue; if (!solidTile(tx + i, ty + j) && tileAt(tx + i, ty + j) !== T_LIQ) { o.x = (tx + i) * TS + TS / 2; o.y = (ty + j) * TS + TS / 2; ok = true; break; } } if (ok) break; }
  }
  for (let pass = 0; pass < 2; pass++) {
    const x0 = Math.floor((o.x - r) / TS), x1 = Math.floor((o.x + r) / TS), y0 = Math.floor((o.y - r) / TS), y1 = Math.floor((o.y + r) / TS);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (!solidTile(tx, ty)) continue;
      const cx = clamp(o.x, tx * TS, tx * TS + TS), cy = clamp(o.y, ty * TS, ty * TS + TS), dx = o.x - cx, dy = o.y - cy, d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      if (d2 > .0001) { const d = Math.sqrt(d2), k = (r - d) / d; o.x += dx * k; o.y += dy * k; }
      else { o.y -= r; }
    }
  }
}
function losClear(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.hypot(dx, dy) / 14);
  for (let i = 1; i < n; i++) if (solidAtXY(x0 + dx * i / n, y0 + dy * i / n)) return false;
  return true;
}
function updateFlow() {
  const tx = clamp(Math.floor(P.x / TS), 0, G.TW - 1), ty = clamp(Math.floor(P.y / TS), 0, G.TH - 1);
  if (G.flowT === tx + ty * G.TW) return; G.flowT = tx + ty * G.TW;
  const W = G.TW, H = G.TH, id = ++G.flowId, q = G.flowQ, st = G.flowStamp, d = G.flowDist; let h = 0, e = 0;
  st[G.flowT] = id; d[G.flowT] = 0; q[e++] = G.flowT;
  while (h < e) {
    const c = q[h++], x = c % W, y = (c / W) | 0, nd = d[c] + 1; if (nd > 46) continue;
    if (x > 0 && st[c - 1] !== id && walkT(G.tiles[c - 1])) { st[c - 1] = id; d[c - 1] = nd; q[e++] = c - 1; }
    if (x < W - 1 && st[c + 1] !== id && walkT(G.tiles[c + 1])) { st[c + 1] = id; d[c + 1] = nd; q[e++] = c + 1; }
    if (y > 0 && st[c - W] !== id && walkT(G.tiles[c - W])) { st[c - W] = id; d[c - W] = nd; q[e++] = c - W; }
    if (y < H - 1 && st[c + W] !== id && walkT(G.tiles[c + W])) { st[c + W] = id; d[c + W] = nd; q[e++] = c + W; }
  }
}
function flowAt(x, y) { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); if (tx < 0 || ty < 0 || tx >= G.TW || ty >= G.TH) return -1; const c = ty * G.TW + tx; return G.flowStamp[c] === G.flowId ? G.flowDist[c] : -1; }
function flowNext(e) {
  const tx = Math.floor(e.x / TS), ty = Math.floor(e.y / TS), W = G.TW; let cur = flowAt(e.x, e.y); if (cur <= 0) return null;
  let bx = -1, by = -1, bd = cur;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue; const nx = tx + dx, ny = ty + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= G.TH) continue;
    const c = ny * W + nx; if (G.flowStamp[c] !== G.flowId || !walkT(G.tiles[c])) continue;
    if (dx && dy && (!walkT(G.tiles[ty * W + nx]) || !walkT(G.tiles[ny * W + tx]))) continue;     // no corner cutting
    const v = G.flowDist[c] + (dx && dy ? .4 : 0); if (v < bd) { bd = v; bx = nx; by = ny; }
  }
  return bx < 0 ? null : {x: bx * TS + TS / 2, y: by * TS + TS / 2};
}
