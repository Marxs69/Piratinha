/* Mundo: rodovia reta e infinita ao longo de z (a frente da viagem é -z), gerada em trechos de CH metros a partir de uma semente.
   Cada trecho tem um tipo (garagem, posto, mecânica, restaurante, hotel, autódromo ou nada), talvez um radar e talvez uma
   região de animais. O visual de cada trecho é montado/desmontado perto da câmera; carros e peças ficam em game.js. */
const CH = 300, ROAD_HW = 7;
const CHUNKS = new Map(), INFO = new Map();
let S, sun, hemi, WSEED = 1, ground, STARS, UFO = null, ufoT = 30;
const LAMP_N = 6, lampPool = [], FELLED = new Set();
const BULB = new T.MeshBasicMaterial({ color: 0x777766 });
function srand(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const chunkOf = z => Math.floor(z / CH);
const LOT_MODELS = {
  posto: ['escania', 'hylux', 'uno', 'gol', 'paliu', 'celta'],
  mec: ['uno', 'gol', 'celta', 'kombo', 'robin', 'multiplo', 'besouro', 'sivik', 'paliu'],
  rest: ['sivik', 'paliu', 'multiplo', 'pilula', 'hylux', 'besouro', 'gol'],
  hotel: ['mustango', 'kaiju', 'hylux', 'escania', 'sivik', 'besouro', 'supro'],
  pista: ['kaiju', 'supro', 'furacao', 'cavallo', 'mustango'],
  vazio: ['uno', 'gol', 'celta', 'paliu', 'kombo', 'besouro', 'hylux', 'robin'],
  piscina: ['sivik', 'mustango', 'paliu', 'multiplo', 'gol'],
  lixao: ['uno', 'gol', 'celta', 'kombo', 'besouro', 'robin', 'pilula', 'escania', 'hylux', 'paliu'],
  pcshop: ['celta', 'sivik', 'uno'],
  fazenda: ['hylux', 'escania', 'kombo', 'besouro'],
};
const TYPE_W = [['vazio', 34], ['posto', 13], ['mec', 9], ['rest', 9], ['hotel', 7], ['pista', 5], ['piscina', 7], ['lixao', 7], ['pcshop', 5], ['fazenda', 6]];
// layout de cada tipo em coordenadas locais: u = distância do eixo da estrada (para o lado s), v = ao longo de z a partir do centro do trecho
// spots: [u, v, direção] ('in' = de frente para a estrada, 'fwd' = sentido -z)
const LAYOUT = {
  garagem: { lot: [9, 48, -26, 26], spots: [], loose: [28, 45, 3, 10, 0], sign: 'spot_garagem' },
  posto: { lot: [9, 62, -36, 36], spots: [[52, 19, 'in'], [52, 25, 'in'], [52, 31, 'in']], loose: [40, 60, -34, -16, 3], sign: 'spot_posto' },
  mec: { lot: [9, 72, -42, 42], spots: [[30, -36, 'in'], [30, -30, 'in'], [30, -24, 'in'], [30, 24, 'in'], [30, 30, 'in'], [30, 36, 'in']], loose: [45, 60, -12, 12, 12], sign: 'spot_mec' },
  rest: { lot: [9, 56, -30, 30], spots: [[24, -24, 'in'], [24, -18, 'in'], [24, 18, 'in'], [24, 24, 'in']], loose: [12, 33, -9, 9, 5], sign: 'spot_rest' },
  hotel: { lot: [9, 64, -36, 36], spots: [[26, -30, 'in'], [26, -24, 'in'], [26, -18, 'in'], [26, 18, 'in'], [26, 24, 'in']], loose: [12, 38, -10, 10, 5], sign: 'spot_hotel' },
  pista: { lot: [9, 56, 12, 42], spots: [[18, 28, 'fwd'], [25, 28, 'fwd'], [32, 28, 'fwd'], [39, 28, 'fwd'], [46, 28, 'fwd']], loose: [12, 54, 34, 41, 5], sign: 'spot_pista' },
  vazio: { lot: null, spots: [], loose: [10, 16, -100, 100, 0] },
  piscina: { lot: [9, 62, -34, 34], spots: [[17, -27, 'in'], [17, -21, 'in'], [17, 21, 'in'], [17, 27, 'in']], loose: [44, 60, 16, 32, 4], sign: 'spot_piscina' },
  lixao: { lot: [9, 82, -62, 62], col: 0x6b5a45, spots: [[24, -46, 'in'], [26, -30, 'fwd'], [42, -52, 'back'], [56, -36, 'in'], [30, 30, 'fwd'], [48, 22, 'in'], [64, 42, 'back'], [72, -8, 'in']], loose: [14, 80, -60, 60, 16], sign: 'spot_lixao', junk: 1 },
  pcshop: { lot: [9, 50, -24, 24], spots: [[20, -18, 'in'], [20, 18, 'in']], loose: [12, 30, -8, 8, 3], sign: 'spot_pc', pc: 1 },
  fazenda: { lot: [9, 40, -18, 18], col: 0x7a6a4a, spots: [[20, -10, 'in'], [20, 10, 'in']], loose: [26, 38, -14, 14, 3], sign: 'spot_fazenda' },
};
function chunkInfo(k) {
  if (INFO.has(k)) return INFO.get(k);
  const r = srand(WSEED * 7919 + k * 104729 + 13), zc = (k + .5) * CH;
  const fixed = { 0: 'garagem', '-1': 'posto', '-2': 'mec', 1: 'rest', '-4': 'pista', '-6': 'hotel', '-3': 'vazio', '-5': 'vazio' }[k];
  let type = fixed; if (!type) { let x = r() * 90; for (const [n, w] of TYPE_W) { x -= w; if (x <= 0) { type = n; break; } } type = type || 'vazio'; }
  const s = k === 0 ? 1 : r() < .5 ? -1 : 1, L = LAYOUT[type];
  const I = { k, zc, type, s, L, spots: [], radars: [], anim: false, loose: L.loose };
  const toW = (u, v) => [s * u, zc + v];
  const hd = d => d === 'in' ? -s * Math.PI / 2 : d === 'fwd' ? 0 : Math.PI;
  for (const [u, v, d] of L.spots) { const [x, z] = toW(u, v); I.spots.push([x, z, hd(d), LOT_MODELS[type][r() * LOT_MODELS[type].length | 0]]); }
  if (type === 'vazio' && r() < .45) { const v = (r() - .5) * 200, d = r() < .5 ? 'fwd' : 'back'; const [x, z] = toW(11.5, v); I.spots.push([x, z, hd(d), LOT_MODELS.vazio[r() * 8 | 0]]); I.loose = [9.5, 16, v - 8, v + 8, 2]; }
  if (r() < .5 && type !== 'garagem') { const rs = -s, v = (r() - .5) * 220; I.radars.push({ id: 'r' + k, x: rs * 9, z: zc + v, s: rs }); }
  I.anim = type === 'fazenda' || (!['garagem', 'pista'].includes(type) && k < -2 && r() < .38);
  if (type === 'pista') { const P = (u, v) => toW(u, v); I.track = { start: P(60, 0), cps: [P(110, -130), P(160, 0), P(110, 130)] }; }
  INFO.set(k, I); return I;
}
const urect = (I, u0, u1, v0, v1) => I.s > 0 ? [u0, I.zc + v0, u1, I.zc + v1] : [-u1, I.zc + v0, -u0, I.zc + v1];

// ---------- texturas ----------
function roadTex(kind) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = kind === 'track' ? '#2c2e31' : '#36393d'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#eee'; g.fillRect(6, 0, 5, 256); g.fillRect(245, 0, 5, 256);
  if (kind === 'track') { for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#dd2222' : '#ffffff'; g.fillRect(0, i * 64, 6, 64); g.fillRect(250, i * 64, 6, 64); } }
  else if (kind === 'hw') { g.fillStyle = '#e8c020'; g.fillRect(122, 0, 4, 256); g.fillRect(130, 0, 4, 256); g.fillStyle = '#ddd';[66, 190].forEach(x => g.fillRect(x - 2, 0, 4, 110)); }
  else { g.fillStyle = '#e8c020'; g.fillRect(126, 0, 4, 140); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
}
let TEX = null;
function roadStrip(pts, w, tex, y, par, closed, roads) {
  const pos = [], uv = [], idx = []; let d = 0; const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const nx = -tz, nz = tx;
    if (i > 0) d += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    pos.push(p[0] + nx * w / 2, y, p[1] + nz * w / 2, p[0] - nx * w / 2, y, p[1] - nz * w / 2); uv.push(0, d / w, 1, d / w);
    if (i > 0) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    if (i > 0 || closed) { const q = closed && i === 0 ? pts[n - 1] : pts[i - 1]; roads.push({ ax: q[0], az: q[1], bx: p[0], bz: p[1], w }); }
  }
  if (closed) { const k = (n - 1) * 2; pos.push(pos[0], pos[1], pos[2], pos[3], pos[4], pos[5]); d += Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]); uv.push(0, d / w, 1, d / w); idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new T.Mesh(g, voxMat(new T.MeshLambertMaterial({ map: tex, side: T.DoubleSide }), true)); par.add(m); return m;
}

// ---------- consultas ----------
function onRoad(x, z) {
  if (Math.abs(x) < ROAD_HW + .5) return true;
  const C = CHUNKS.get(chunkOf(z)); if (!C) return false;
  for (const p of C.paved) if (x > p[0] && x < p[2] && z > p[1] && z < p[3]) return true;
  for (const r of C.roads) { const dx = r.bx - r.ax, dz = r.bz - r.az, l2 = dx * dx + dz * dz; let u = l2 ? ((x - r.ax) * dx + (z - r.az) * dz) / l2 : 0; u = cl(u, 0, 1); if (Math.hypot(x - r.ax - dx * u, z - r.az - dz * u) < r.w / 2 + .5) return true; }
  return false;
}
// listas de colisão/interação dos trechos em volta de z
function colsNear(z) { const k = chunkOf(z), out = []; for (let i = k - 1; i <= k + 1; i++) { const C = CHUNKS.get(i); if (C) out.push(C.cols); } return out; }
function interNear(z) { const k = chunkOf(z), out = []; for (let i = k - 1; i <= k + 1; i++) { const C = CHUNKS.get(i); if (C) out.push(...C.inter); } return out; }
function radarsNear(z) { const k = chunkOf(z), out = []; for (let i = k - 1; i <= k + 1; i++) out.push(...chunkInfo(i).radars); return out; }

// ---------- montagem de um trecho ----------
function sign3(txt, bg, fg, x, y, z, ry, w, par, back) {
  w = w || 4; box(.15, y, .15, 0x777777, x, y / 2, z, par);
  label(txt, bg, fg, w, w / 3.2, x, y + w / 6.4, z + .02, ry, par); label(back || txt, bg, fg, w, w / 3.2, x, y + w / 6.4, z - .02, (ry || 0) + Math.PI, par);
}
function buildChunk(k) {
  const I = chunkInfo(k), G = new T.Group(), C = { k, g: G, cols: [], paved: [], roads: [], inter: [], lamps: [] }, s = I.s, zc = I.zc;
  const r = srand(WSEED * 31 + k * 977 + 3), X = u => s * u, Z = v => zc + v;
  const solid = (x, z, hw, hl) => C.cols.push({ x, z, hw, hl });
  const inter = (mesh, t, extra) => { mesh.traverse(o => o.userData = { t, ...(extra || {}) }); C.inter.push(mesh); return mesh; };
  const pavedU = (u0, u1, v0, v1, col) => { const R = urect(I, u0, u1, v0, v1); C.paved.push(R); const p = new T.Mesh(new T.PlaneGeometry(R[2] - R[0], R[3] - R[1]), mat(col || 0x55585c)); p.rotation.x = -Math.PI / 2; p.position.set((R[0] + R[2]) / 2, .03, (R[1] + R[3]) / 2); G.add(p); };
  const bldU = (u0, u1, v0, v1, h, col) => { const x = X((u0 + u1) / 2), z = Z((v0 + v1) / 2), w = u1 - u0, l = v1 - v0; box(w, h, l, col, x, h / 2, z, G); solid(x, z, w / 2, l / 2); };
  // galpão aberto para a estrada (frente em u0)
  const shedU = (u0, u1, v0, v1, h, col) => {
    const xm = X((u0 + u1) / 2), w = u1 - u0, l = v1 - v0; box(w, .3, l, col, xm, h, Z((v0 + v1) / 2), G);
    box(.3, h, l, col, X(u1), h / 2, Z((v0 + v1) / 2), G); solid(X(u1), Z((v0 + v1) / 2), .3, l / 2);
    [v0, v1].forEach(v => { box(w, h, .3, col, xm, h / 2, Z(v), G); solid(xm, Z(v), w / 2, .3); });
    box(.3, 1.2, l, 0xffb020, X(u0), h - .6, Z((v0 + v1) / 2), G);
  };
  const faceRoad = -s * Math.PI / 2;   // rotação y de algo virado para a estrada
  const lbl = (txt, bg, fg, w, h, u, y, v) => label(txt, bg, fg, w, h, X(u) - s * .17, y, Z(v), faceRoad, G);
  const lamp = (u, v) => { C.lamps.push([X(u), Z(v)]); box(.15, 6, .15, 0x666666, X(u), 3, Z(v), G); box(.6, .15, .3, 0xfff2c0, X(u), 6, Z(v), G); };
  // estrada e acostamento
  { const sh = new T.Mesh(new T.PlaneGeometry(22, CH), mat(0x6e6a60)); sh.rotation.x = -Math.PI / 2; sh.position.set(0, .01, zc); G.add(sh);
    const t = TEX.hw.clone(); t.needsUpdate = true; t.repeat.set(1, CH / 14); const rd = new T.Mesh(new T.PlaneGeometry(14, CH), voxMat(new T.MeshLambertMaterial({ map: t }), true)); rd.rotation.x = -Math.PI / 2; rd.position.set(0, .02, zc); G.add(rd);
    for (let v = -CH / 2; v < CH / 2; v += 50) [-1, 1].forEach(sd => box(.12, .8, .12, 0xeeeeee, sd * 10.5, .4, zc + v, G));
    for (let v = -CH / 2 + 15, i = 0; v < CH / 2; v += 60, i++) { const sd = i % 2 ? 1 : -1, x = sd * 10.2, z = zc + v;
      box(.22, 8, .22, 0x6a6e74, x, 4, z, G); box(2.6, .14, .14, 0x6a6e74, x - sd * 1.3, 8, z, G); box(.7, .12, .35, 0x3a3d42, x - sd * 2.5, 7.9, z, G); box(.6, .05, .28, BULB, x - sd * 2.5, 7.82, z, G);
      solid(x, z, .15, .15); C.lamps.push([x - sd * 2.5, z]); } }
  const L = I.L;
  if (L.lot) pavedU(L.lot[0], L.lot[1], L.lot[2], L.lot[3], L.col);
  if (L.sign) sign3(t(L.sign), '#1b5fb8', '#ffd000', X(10.8), 6, Z(L.lot[2] - 3), 0, 4.5, G);
  switch (I.type) {
    case 'garagem': {
      shedU(26, 46, -11, 11, 5, 0xb8a890); lbl(t('spot_garagem'), '#333', '#ffb020', 8, 1, 26, 4.4, 0);
      inter(box(.8, 1.2, .6, 0x2e6fd0, X(44.5), .6, Z(9), G), 'charger'); solid(X(44.5), Z(9), .4, .3);
      inter(box(.5, 1, .5, 0x9aa3b2, X(44.5), .5, Z(-9), G), 'tap'); solid(X(44.5), Z(-9), .25, .25);
      box(1, 1, 3, 0x6b4a2a, X(45), .5, Z(4), G); solid(X(45), Z(4), .5, 1.5); lamp(20, 0);
      const pc = new T.Group(); pc.position.set(X(44.6), 0, Z(-4)); G.add(pc); box(.8, .75, 1.6, 0x5a3a28, 0, .375, 0, pc); box(.08, .45, .7, 0x111111, 0, 1.05, 0, pc); box(.04, .38, .62, 0x2a6fd0, -s * .05, 1.05, 0, pc); box(.3, .45, .2, 0x2a2c33, 0, .97, .55, pc);
      label('PC', '#111', '#4ade80', .5, .2, X(44.1), 1.45, Z(-4), faceRoad, G); inter(pc, 'pc'); solid(X(44.6), Z(-4), .4, .8); break;
    }
    case 'posto': {
      [[18, -12], [36, -12], [18, 12], [36, 12]].forEach(([u, v]) => { box(.5, 5.4, .5, 0xdddddd, X(u), 2.7, Z(v), G); solid(X(u), Z(v), .3, .3); });
      box(19, .5, 25, 0xdd2222, X(27), 5.6, Z(0), G); box(19.2, .12, 25.2, 0xffffff, X(27), 5.3, Z(0), G);
      [[22, -5, 'gasolina'], [22, 5, 'gasolina'], [31, -5, 'diesel'], [31, 5, 'charger']].forEach(([u, v, ft]) => {
        const p = new T.Group(); p.position.set(X(u), 0, Z(v)); p.rotation.y = faceRoad; G.add(p);
        const c = ft === 'charger' ? 0x2e6fd0 : ft === 'diesel' ? 0x3a8a3a : 0xdd2222;
        box(.8, 1.6, .6, 0xe8e8e8, 0, .8, 0, p); box(.82, .3, .62, c, 0, 1.45, 0, p); box(.5, .3, .05, 0x0a2030, 0, 1.15, -.31, p);
        label(ft === 'charger' ? '⚡' : ft === 'diesel' ? 'DIESEL' : 'GASOLINA', '#111', '#fff', .7, .18, 0, 1.75, -.32, Math.PI, p);
        if (ft === 'charger') inter(p, 'charger'); else inter(p, 'pump', { ft }); solid(X(u), Z(v), .45, .45); });
      bldU(46, 60, -12, 12, 4, 0xece4d4); lbl(t('store'), '#1b5fb8', '#fff', 6, 1, 46, 3.4, 0);
      const w = box(.4, 1.1, 3, 0x8a5a2b, X(45.6), .55, Z(0), G); inter(w, 'shop', { f: 'posto', d: [X(43.5), Z(3)] });
      inter(box(.5, 1, .5, 0x9aa3b2, X(45.6), .5, Z(-8), G), 'tap'); lamp(27, -16); lamp(27, 16); break;
    }
    case 'mec': {
      shedU(42, 68, -16, 16, 6.5, 0x8892a0); lbl(t('spot_mec'), '#1b5fb8', '#ffd000', 10, 1.3, 42, 5.8, 0);
      const ct = box(1.2, 1.1, 4, 0x6b4a2a, X(64), .55, Z(-10), G); inter(ct, 'shop', { f: 'all', d: [X(61), Z(-10)] }); solid(X(64), Z(-10), .6, 2); label(t('parts'), '#222', '#ffb020', 2.4, .6, X(64) - s * .62, 1.5, Z(-10), faceRoad, G);
      const sb = box(1.2, 1.1, 3, 0x2e8b57, X(64), .55, Z(10), G); inter(sb, 'sell'); solid(X(64), Z(10), .6, 1.5); label(t('sellLbl'), '#2e8b57', '#fff', 2, .5, X(64) - s * .62, 1.5, Z(10), faceRoad, G);
      const pm = new T.Group(); pm.position.set(X(50), 0, Z(-14.6)); G.add(pm); box(2.4, 2, .8, 0xc83030, 0, 1, 0, pm); box(1.6, .5, .05, 0x0a2030, 0, 1.5, .42, pm); label(t('paintLbl'), '#c83030', '#fff', 2, .4, 0, 2.2, .42, 0, pm); inter(pm, 'paint'); solid(X(50), Z(-14.6), 1.2, .4);
      inter(box(.8, 1.2, .6, 0x2e6fd0, X(50), .6, Z(15), G), 'charger'); solid(X(50), Z(15), .4, .3);
      inter(box(.5, 1, .5, 0x9aa3b2, X(67), .5, Z(0), G), 'tap');
      for (let i = 0; i < 4; i++) { const tr = new T.Mesh(new T.TorusGeometry(.35, .15, 8, 14), mat(0x111111)); tr.rotation.x = Math.PI / 2; tr.position.set(X(66.5), .2 + i * .3, Z(13)); G.add(tr); }
      lamp(30, 0); lamp(55, 0); break;
    }
    case 'rest': {
      bldU(36, 54, -11, 11, 4.5, 0xf3e3c3); box(18.4, .8, 22.4, 0xc0392b, X(45), 4.6, Z(0), G); lbl(t('spot_rest'), '#c0392b', '#fff', 10, 1.4, 36, 3.6, 0);
      inter(box(.3, 1.1, 3, 0x8a5a2b, X(35.7), .55, Z(0), G), 'food'); lamp(24, 0); break;
    }
    case 'hotel': {
      bldU(42, 62, -22, 22, 12, 0xd8cbb0); box(20.6, .6, 44.6, 0x7a5030, X(52), 12.2, Z(0), G);
      const wc = document.createElement('canvas'); wc.width = 512; wc.height = 128; const g = wc.getContext('2d'); g.fillStyle = '#d8cbb0'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#5a7aa0'; for (let i = 0; i < 14; i++) for (let j = 0; j < 3; j++) g.fillRect(8 + i * 36, 10 + j * 40, 18, 24);
      const fm = new T.Mesh(new T.PlaneGeometry(44, 11), new T.MeshLambertMaterial({ map: new T.CanvasTexture(wc) })); fm.position.set(X(41.95), 6.6, Z(0)); fm.rotation.y = faceRoad; G.add(fm);
      lbl(t('spot_hotel') + ' ESTRADA', '#1a1a3a', '#ffd34d', 14, 2, 41.8, 13.6, 0);
      inter(box(.8, 1.1, 3, 0x7a5030, X(41.4), .55, Z(0), G), 'hotel'); lamp(26, 0); break;
    }
    case 'piscina': {
      bldU(44, 60, -14, 14, 4, 0xe8f0f4); lbl(t('spot_piscina'), '#1aa0d8', '#fff', 8, 1.1, 44, 3.4, 0);
      box(20, .3, 22, 0xd8d0c0, X(32), .15, Z(0), G); const w = new T.Mesh(new T.PlaneGeometry(16, 18), new T.MeshPhongMaterial({ color: 0x2aa8e0, shininess: 120, transparent: true, opacity: .85 })); w.rotation.x = -Math.PI / 2; w.position.set(X(32), .32, Z(0)); G.add(w);
      solid(X(32), Z(0), 10, 11); box(.6, .5, 3, 0xffffff, X(24), .55, Z(-7), G);
      for (let i = 0; i < 4; i++) { box(.7, .3, 1.9, 0xf2f2f2, X(46 + i * 0), .3, Z(-26 + i * 3.2), G); box(.7, .5, .3, 0xf2f2f2, X(46), .5, Z(-26.8 + i * 3.2), G); }
      [[48, 20], [56, 20]].forEach(([u, v]) => { box(.12, 2.4, .12, 0xdddddd, X(u), 1.2, Z(v), G); const um = new T.Mesh(new T.ConeGeometry(1.6, .6, 8), mat(0xe8c020)); um.position.set(X(u), 2.6, Z(v)); G.add(um); });
      lamp(28, -16); lamp(28, 16); break;
    }
    case 'lixao': {
      for (let i = 0; i < 14; i++) { const u = 14 + r() * 66, v = (r() - .5) * 120; if (Math.abs(v) < 6) continue; const h = .8 + r() * 2.5, c = [0x4a4a42, 0x5a4a3a, 0x3a4a3a, 0x6a5a4a][r() * 4 | 0], b = box(2 + r() * 4, h, 2 + r() * 4, c, X(u), h / 2, Z(v), G); b.rotation.y = r() * 3; }
      for (let v = -62; v <= 62; v += 4) { box(.1, 2, .1, 0x777777, X(82), 1, Z(v), G); } box(.04, 1.6, 124, 0x8a8f96, X(82), 1.1, Z(0), G); solid(X(82), Z(0), .2, 62);
      const crane = new T.Group(); crane.position.set(X(70), 0, Z(-50)); G.add(crane); box(1.2, 9, 1.2, 0xe8c020, 0, 4.5, 0, crane); const arm = box(12, .6, .6, 0xe8c020, -s * 5, 9, 0, crane); solid(X(70), Z(-50), .6, .6);
      lamp(40, 0); break;
    }
    case 'pcshop': {
      bldU(32, 48, -10, 10, 5, 0x2a2d31); box(16.4, .6, 20.4, 0x4ade80, X(40), 5, Z(0), G); lbl(t('spot_pc'), '#111', '#4ade80', 9, 1.2, 32, 4.2, 0);
      const ct = box(.6, 1.1, 4, 0x3a3d44, X(31.4), .55, Z(0), G); inter(ct, 'shop', { f: 'pc', d: [X(29), Z(3)] }); box(.05, 1.2, 3, GLASS, X(31.8), 2.2, Z(0), G); lamp(20, 0); break;
    }
    case 'fazenda': {
      bldU(50, 70, -12, 12, 7, 0xa02a20); const roof = box(21, .5, 25, 0x5a2a20, X(60), 7.6, Z(0), G); box(.2, 4, 6, 0xf2f2f2, X(49.9), 2, Z(0), G);
      for (let v = -120; v <= 120; v += 6) [44, 130].forEach(u => box(.15, 1.2, .15, 0x8a5a2b, X(u), .6, Z(v), G));
      [44, 130].forEach(u => [.5, 1].forEach(y => box(.06, .1, 240, 0x8a5a2b, X(u), y, Z(0), G)));
      for (let i = 0; i < 6; i++) { const hb = new T.Mesh(CY(.7, .7, 1.2, 12), mat(0xd8b44a)); hb.rotation.z = Math.PI / 2; hb.position.set(X(36 + (i % 3) * 1.5), .7, Z(-14 + (i / 3 | 0) * 1.6)); G.add(hb); }
      lamp(30, 0); break;
    }
    case 'pista': {
      pavedU(9, 60, -6, 6);
      const ov = [], P = (u, v) => [X(u), Z(v)];
      for (let i = 0; i <= 16; i++) ov.push(P(60, 80 - i * 10));
      for (let i = 1; i < 20; i++) { const a = Math.PI - i / 20 * Math.PI; ov.push(P(110 + Math.cos(a) * 50, -80 - Math.sin(a) * 50)); }
      for (let i = 0; i <= 16; i++) ov.push(P(160, -80 + i * 10));
      for (let i = 1; i < 20; i++) { const a = -i / 20 * Math.PI; ov.push(P(110 + Math.cos(a) * 50, 80 - Math.sin(a) * 50)); }
      roadStrip(ov, 14, TEX.track, .035, G, true, C.roads);
      { const c = document.createElement('canvas'); c.width = 64; c.height = 16; const g = c.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i * 4, j * 4, 4, 4); }
        const m = new T.Mesh(new T.PlaneGeometry(14, 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c) })); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI / 2; m.position.set(X(60), .05, Z(0)); G.add(m); }
      for (let i = 0; i < 5; i++) box(2.2, 1 + i * .9, 90, 0x9aa3b2, X(172 + i * 2.2), (1 + i * .9) / 2, Z(0), G); solid(X(176), Z(0), 6, 45);
      [-1, 1].forEach(sd => { box(1, 7, 1, 0xdddddd, X(60), 3.5, Z(sd * 7.5), G); solid(X(60), Z(sd * 7.5), .5, .5); });
      const gt = box(1, 1.6, 15, 0x111111, X(60), 7.3, Z(0), G); label(t('spot_pista'), '#111', '#ffd34d', 12, 1.4, X(60) - s * .55, 7.3, Z(0), faceRoad, G);
      lamp(30, 26); lamp(110, 0); break;
    }
  }
  // radar
  for (const rd of I.radars) {
    const g = new T.Group(); g.position.set(rd.x, 0, rd.z); G.add(g); box(.18, 4.2, .18, 0x777777, 0, 2.1, 0, g); box(.5, .5, .7, 0xd8d8d8, -rd.s * .2, 4.2, 0, g);
    box(.12, .12, .06, 0x111111, -rd.s * .2, 4.2, -.38, g); box(.12, .12, .06, 0x111111, -rd.s * .2, 4.2, .38, g);
    box(.7, 1.4, .5, 0x3a4a5a, 0, .7, 0, g); solid(rd.x, rd.z, .4, .3);
    label('📸 80', '#fff', '#c00', .9, .5, rd.x, 3.3, rd.z + .1, 0, G); label('📸 80', '#fff', '#c00', .9, .5, rd.x, 3.3, rd.z - .1, Math.PI, G);
  }
  // região de animais: placas nas pontas (frente para quem entra, verso para quem sai)
  if (I.anim) {
    const nIn = t('animIn'), nOut = t('animOut');
    if (!chunkInfo(k + 1).anim) [-1, 1].forEach(sd => sign3(nIn, '#ffd000', '#111', sd * 11, 2.6, (k + 1) * CH - 2, 0, 3.6, G, nOut));
    if (!chunkInfo(k - 1).anim) [-1, 1].forEach(sd => sign3(nOut, '#ffd000', '#111', sd * 11, 2.6, k * CH + 2, 0, 3.6, G, nIn));
  }
  // árvores (fora da estrada, dos pátios e da pista)
  const avoid = []; if (L.lot) avoid.push(urect(I, L.lot[0] - 4, L.lot[1] + 4, L.lot[2] - 4, L.lot[3] + 4));
  if (I.type === 'pista') avoid.push(urect(I, 5, 185, -140, 140));
  for (const sp of I.spots) avoid.push([sp[0] - 6, sp[1] - 6, sp[0] + 6, sp[1] + 6]);
  { const N = 170, tr = new T.InstancedMesh(CY(.18, .25, 2.4, 6), mat(0x6b4a2a), N), cr = new T.InstancedMesh(new T.IcosahedronGeometry(1.6, 0), mat(0x3d7a35), N), d = new T.Object3D(); let n = 0;
    C.trees = []; C.tr = tr; C.cr = cr;
    for (let q = 0; q < 600 && n < N; q++) { const x = (r() - .5) * 520, z = k * CH + r() * CH; if (Math.abs(x) < 14 || avoid.some(a => x > a[0] && x < a[2] && z > a[1] && z < a[3])) continue; const sc = .8 + r() * .8;
      C.trees.push([x, z, sc]); treeMatrix(C, n, FELLED.has(k + ':' + n)); if (!FELLED.has(k + ':' + n)) C.cols.push({ x, z, hw: .3, hl: .3, tree: n, k }); n++; }
    tr.count = cr.count = n; G.add(tr, cr); }
  voxify(G); S.add(G); CHUNKS.set(k, C); return C;
}
// árvore em pé ou caída (deitada na direção da estrada)
const TD = new T.Object3D();
function treeMatrix(C, i, down) {
  const [x, z, sc] = C.trees[i], fx = x > 0 ? -1 : 1;
  if (!down) { TD.rotation.set(0, 0, 0); TD.scale.set(sc, sc, sc); TD.position.set(x, 1.2 * sc, z); TD.updateMatrix(); C.tr.setMatrixAt(i, TD.matrix); TD.position.y = 3.2 * sc; TD.updateMatrix(); C.cr.setMatrixAt(i, TD.matrix); }
  else { TD.rotation.set(0, 0, -fx * Math.PI / 2); TD.scale.set(sc, sc, sc); TD.position.set(x + fx * 1.2 * sc, .25 * sc, z); TD.updateMatrix(); C.tr.setMatrixAt(i, TD.matrix); TD.position.x = x + fx * 3.2 * sc; TD.position.y = 1.1 * sc; TD.updateMatrix(); C.cr.setMatrixAt(i, TD.matrix); }
  C.tr.instanceMatrix.needsUpdate = C.cr.instanceMatrix.needsUpdate = true;
}
function fellTree(k, i) {
  const key = k + ':' + i; if (FELLED.has(key)) return false; FELLED.add(key);
  const C = CHUNKS.get(k); if (C && C.trees[i]) { treeMatrix(C, i, true); C.cols = C.cols.filter(c => !(c.tree === i)); } return true;
}
function dropChunk(k) {
  const C = CHUNKS.get(k); if (!C) return; S.remove(C.g);
  C.g.traverse(o => { if (o.geometry) vgDispose(o.geometry); if (o.material && o.material.map && !Object.values(TXC).includes(o.material.map) && o.material.map !== TEX.track) o.material.map.dispose(); });
  CHUNKS.delete(k);
}
// mantém montados os trechos perto da câmera
function updChunks(z, rad) {
  const kc = chunkOf(z);
  for (let k = kc - rad; k <= kc + rad; k++) if (!CHUNKS.has(k)) buildChunk(k);
  for (const k of [...CHUNKS.keys()]) if (Math.abs(k - kc) > rad + 1) dropChunk(k);
  ground.position.set(cam.position.x, -.06, cam.position.z);
  // postes acesos: os mais perto da câmera
  const L = []; for (const C of CHUNKS.values()) L.push(...C.lamps);
  L.sort((a, b) => Math.hypot(a[0] - cam.position.x, a[1] - cam.position.z) - Math.hypot(b[0] - cam.position.x, b[1] - cam.position.z));
  lampPool.forEach((l, i) => { const p = L[i]; if (p) l.position.set(p[0], 5.6, p[1]); else l.position.set(0, -50, 0); });
}
function resetWorld(seed) { for (const k of [...CHUNKS.keys()]) dropChunk(k); INFO.clear(); FELLED.clear(); WSEED = seed; }

function buildWorld(scene) {
  S = scene; TEX = { hw: roadTex('hw'), track: roadTex('track') };
  hemi = new T.HemisphereLight(0xffffff, 0x667755, 1.0); S.add(hemi); sun = new T.DirectionalLight(0xffffff, .75); sun.position.set(80, 150, 60); S.add(sun);
  ground = new T.Mesh(new T.PlaneGeometry(4000, 4000), voxMat(new T.MeshLambertMaterial({ color: 0x5f9c4b, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 }), true, 1)); ground.rotation.x = -Math.PI / 2; S.add(ground);
  for (let i = 0; i < LAMP_N; i++) { const l = new T.PointLight(0xffe2b0, 0, 46); S.add(l); lampPool.push(l); }
  // estrelas
  const N = 3500, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rr = srand(99);
  for (let i = 0; i < N; i++) { const u = rr() * 2 - 1, a = rr() * Math.PI * 2, y = Math.abs(u) * .97 + .03, rad = Math.sqrt(1 - y * y), R = 1200;
    pos.set([Math.cos(a) * rad * R, y * R, Math.sin(a) * rad * R], i * 3); const b = .5 + rr() * .5, tint = rr(); col.set([b * (tint < .15 ? .8 : 1), b * (tint < .15 ? .85 : 1), b * (tint > .9 ? .75 : 1)], i * 3); }
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(pos, 3)); sg.setAttribute('color', new T.BufferAttribute(col, 3));
  STARS = new T.Points(sg, new T.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, fog: false, depthWrite: false })); STARS.renderOrder = -1; S.add(STARS);
}

// ---------- OVNI (só visual, cada um vê o seu) ----------
function makeUfo() {
  const g = new T.Group(), body = new T.Mesh(new T.CylinderGeometry(3, 7, 1.6, 24), new T.MeshPhongMaterial({ color: 0x9aa3b2, shininess: 80 })); g.add(body);
  const dome = new T.Mesh(new T.SphereGeometry(2.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshPhongMaterial({ color: 0x7cff5a, transparent: true, opacity: .55, emissive: 0x1a5a10 })); dome.position.y = .8; g.add(dome);
  const lights = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, l = new T.Mesh(new T.SphereGeometry(.35, 6, 4), new T.MeshBasicMaterial({ color: 0xffffff })); l.position.set(Math.cos(a) * 6.4, -.3, Math.sin(a) * 6.4); g.add(l); lights.push(l); }
  const beam = new T.Mesh(new T.CylinderGeometry(1.5, 14, 1, 20, 1, true), new T.MeshBasicMaterial({ color: 0xb0ffb0, transparent: true, opacity: .16, side: T.DoubleSide, depthWrite: false, fog: false })); beam.visible = false; g.add(beam);
  g.traverse(o => { if (o.material) o.material.fog = false; });
  voxify(g); g.userData = { lights, beam }; return g;
}
function skyUpdate(dt, day) {
  STARS.position.copy(cam.position); STARS.material.opacity = cl(1 - day * 1.6, 0, 1) * .95; STARS.rotation.y += dt * .002;
  ufoT -= dt;
  if (!UFO && ufoT <= 0) {
    ufoT = (day < .3 ? rnd(35, 80) : rnd(150, 300)); const a = rnd(0, Math.PI * 2), D = 900, h = rnd(140, 260), g = makeUfo();
    const p0 = new T.Vector3(cam.position.x + Math.cos(a) * D, h, cam.position.z + Math.sin(a) * D), p1 = new T.Vector3(cam.position.x - Math.cos(a + rnd(-.6, .6)) * D, h + rnd(-60, 60), cam.position.z - Math.sin(a + rnd(-.6, .6)) * D);
    g.position.copy(p0); S.add(g); UFO = { g, p0, p1, t: 0, dur: rnd(14, 26), hover: Math.random() < .5 ? rnd(.35, .6) : -1, ht: 0 };
  }
  if (UFO) {
    const u = UFO, d = u.g.userData; let k = u.t / u.dur;
    if (u.hover > 0 && k >= u.hover && u.ht < 4) { u.ht += dt; d.beam.visible = true; d.beam.scale.y = u.g.position.y; d.beam.position.y = -u.g.position.y / 2; } else { u.t += dt; d.beam.visible = false; }
    k = u.t / u.dur; u.g.position.lerpVectors(u.p0, u.p1, k); u.g.position.y += Math.sin(u.t * 2) * 2; u.g.rotation.y += dt * 1.5;
    d.lights.forEach((l, i) => l.material.color.setHSL(((u.t * .6 + i / 10) % 1), 1, .6));
    if (k >= 1) { S.remove(u.g); u.g.traverse(o => o.geometry && vgDispose(o.geometry)); UFO = null; }
  }
}

// Hora do dia 0..1 (0.5 = meio-dia)
function setDayTime(tod) {
  const s = Math.sin((tod - .25) * Math.PI * 2), day = cl(s * 1.6 + .35, 0, 1);
  const sky = new T.Color(0x05081a).lerp(new T.Color(0x9ccfff), day); if (s < .2 && s > -.25) sky.lerp(new T.Color(0xff9a5a), .35 * (1 - Math.abs(s - 0) / .25) * (day > .05 ? 1 : 0));
  const far = [500, 800, 1100][OPT.view] || 800;
  S.background = sky; S.fog = S.fog || new T.Fog(0, 200, 900); S.fog.color.copy(sky); S.fog.near = far * .2 + day * far * .2; S.fog.far = far * .55 + day * far * .5;
  hemi.intensity = .16 + day * .87; sun.intensity = day * .75; sun.position.set(cam.position.x + Math.cos(tod * Math.PI * 2) * 150, 40 + Math.max(0, s) * 150, cam.position.z + 60);
  lampPool.forEach(l => l.intensity = day < .4 ? 2.2 : 0); BULB.color.setHex(day < .4 ? 0xfff2c0 : 0x777766);
  return day;
}
