// Mapa: estradas, pontos (posto, mecânica, restaurante, hotel, autódromo), colisões e ciclo dia/noite.
const COLS = [], ROADS = [], PAVED = [], INTER = [], LOTS = [];
let S, sun, hemi, nightLights = [];
function srand(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const SPAWN = { x: 13, z: 205 };
const SHOP_DROP = { x: 47.5, z: 166 };
const TRACK = { start: [370, -380], cps: [[450, -170], [530, -380], [450, -590]] };

function solid(x, z, hw, hl) { COLS.push({ x, z, hw, hl }); }
function paved(x0, z0, x1, z1, c, par) { PAVED.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); const p = new T.Mesh(new T.PlaneGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0)), mat(c || 0x55585c)); p.rotation.x = -Math.PI / 2; p.position.set((x0 + x1) / 2, .035, (z0 + z1) / 2); par.add(p); }
function inter(mesh, t, extra) { mesh.traverse(o => o.userData = { t, ...(extra || {}) }); INTER.push(mesh); return mesh; }
function bld(x, z, w, h, l, c, par) { const b = box(w, h, l, c, x, h / 2, z, par); solid(x, z, w / 2, l / 2); return b; }

function roadTex(kind) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = kind === 'track' ? '#2c2e31' : '#36393d'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#eee'; g.fillRect(6, 0, 5, 256); g.fillRect(245, 0, 5, 256);
  if (kind === 'track') { for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#d22' : '#fff'; g.fillRect(0, i * 64, 6, 64); g.fillRect(250, i * 64, 6, 64); } }
  else if (kind === 'hw') { g.fillStyle = '#e8c020'; g.fillRect(122, 0, 4, 256); g.fillRect(130, 0, 4, 256); g.fillStyle = '#ddd';[66, 190].forEach(x => g.fillRect(x - 2, 0, 4, 110)); }
  else { g.fillStyle = '#e8c020'; g.fillRect(126, 0, 4, 140); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
}
// faixa de estrada ao longo de uma polilinha
function roadStrip(pts, w, tex, y, par, closed) {
  const pos = [], uv = [], idx = []; let d = 0; const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const nx = -tz, nz = tx;
    if (i > 0) d += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    pos.push(p[0] + nx * w / 2, y, p[1] + nz * w / 2, p[0] - nx * w / 2, y, p[1] - nz * w / 2); uv.push(0, d / w, 1, d / w);
    if (i > 0) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    if (i > 0 || closed) { const q = closed && i === 0 ? pts[n - 1] : pts[i - 1]; ROADS.push({ ax: q[0], az: q[1], bx: p[0], bz: p[1], w }); }
  }
  if (closed) { const k = (n - 1) * 2; pos.push(pos[0], pos[1], pos[2], pos[3], pos[4], pos[5]); d += Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]); uv.push(0, d / w, 1, d / w); idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new T.Mesh(g, new T.MeshLambertMaterial({ map: tex, side: T.DoubleSide })); par.add(m); return m;
}
function onRoad(x, z) {
  for (const p of PAVED) if (x > p[0] && x < p[2] && z > p[1] && z < p[3]) return true;
  for (const r of ROADS) { const dx = r.bx - r.ax, dz = r.bz - r.az, l2 = dx * dx + dz * dz; let u = l2 ? ((x - r.ax) * dx + (z - r.az) * dz) / l2 : 0; u = cl(u, 0, 1); if (Math.hypot(x - r.ax - dx * u, z - r.az - dz * u) < r.w / 2 + .5) return true; }
  return false;
}
function sign3(txt, bg, fg, x, y, z, ry, w, par) { w = w || 4; box(.15, y, .15, 0x777777, x, y / 2, z, par); label(txt, bg, fg, w, w / 3.2, x, y + w / 6.4, z + .02, ry, par); label(txt, bg, fg, w, w / 3.2, x, y + w / 6.4, z - .02, (ry || 0) + Math.PI, par); }

function buildWorld(scene) {
  S = scene; const R = new T.Group(); S.add(R); const rr = srand(1234);
  hemi = new T.HemisphereLight(0xffffff, 0x667755, 1.0); S.add(hemi); sun = new T.DirectionalLight(0xffffff, .75); sun.position.set(80, 150, 60); S.add(sun);
  const gr = new T.Mesh(new T.PlaneGeometry(2000, 2000), mat(0x5f9c4b)); gr.rotation.x = -Math.PI / 2; R.add(gr);
  // estradas
  const hw = roadTex('hw'), rd = roadTex('rd'), tk = roadTex('track');
  roadStrip([[0, 760], [0, -760]], 14, hw, .02, R);
  roadStrip([[-760, 0], [760, 0]], 11, rd, .025, R);
  roadStrip([[450, -5], [450, -172]], 10, rd, .028, R);
  const ov = []; for (let i = 0; i <= 20; i++) ov.push([370, -250 - i * 13]);
  for (let i = 1; i < 24; i++) { const a = Math.PI + i / 24 * Math.PI; ov.push([450 + Math.cos(a) * 80, -510 - Math.sin(a) * 80 * -1]); }
  for (let i = 0; i <= 20; i++) ov.push([530, -510 + i * 13]);
  for (let i = 1; i < 24; i++) { const a = i / 24 * Math.PI; ov.push([450 + Math.cos(a) * 80, -250 + Math.sin(a) * 80]); }
  roadStrip(ov, 14, tk, .03, R, true);
  // linha de largada
  { const c = document.createElement('canvas'); c.width = 64; c.height = 16; const g = c.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i * 4, j * 4, 4, 4); }
    const m = new T.Mesh(new T.PlaneGeometry(14, 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c) })); m.rotation.x = -Math.PI / 2; m.position.set(370, .05, -380); R.add(m); }

  // ---- POSTO (gasolina)
  paved(7, 236, 52, 285, 0x5a5d61, R);
  [[16, 252], [28, 252], [16, 268], [28, 268]].forEach(([x, z]) => { box(.5, 5.4, .5, 0xdddddd, x, 2.7, z, R); solid(x, z, .3, .3); });
  box(16, .5, 20, 0xdd2222, 22, 5.6, 260, R); box(16.2, .12, 20.2, 0xffffff, 22, 5.3, 260, R);
  label(t('spot_posto'), '#d22', '#fff', 7, 1.1, 22, 5.6, 270.15, 0, R);
  [[19, 256], [19, 264], [25, 256], [25, 264]].forEach(([x, z]) => { const p = new T.Group(); p.position.set(x, 0, z); R.add(p); box(.8, 1.6, .6, 0xe8e8e8, 0, .8, 0, p); box(.82, .3, .62, 0xdd2222, 0, 1.45, 0, p); box(.5, .3, .05, 0x0a2030, 0, 1.15, -.31, p); inter(p, 'pump'); solid(x, z, .45, .35); });
  bld(43, 260, 10, 4, 16, 0xece4d4, R); label('LOJA 24h', '#1b5fb8', '#fff', 6, 1, 37.9, 3.4, 260, -Math.PI / 2, R);
  sign3(t('spot_posto'), '#d22', '#fff', 9.5, 6, 290, 0, 4, R);
  // ---- MECÂNICA
  paved(7, 150, 60, 236, 0x55585c, R);
  { const x0 = 40, x1 = 58, z0 = 158, z1 = 186, h = 6; box(x1 - x0, .3, z1 - z0, 0x8892a0, (x0 + x1) / 2, h, (z0 + z1) / 2, R);
    box(.3, h, z1 - z0, 0x8892a0, x1, h / 2, (z0 + z1) / 2, R); solid(x1, (z0 + z1) / 2, .3, (z1 - z0) / 2);
    [z0, z1].forEach(z => { box(x1 - x0, h, .3, 0x8892a0, (x0 + x1) / 2, h / 2, z, R); solid((x0 + x1) / 2, z, (x1 - x0) / 2, .3); });
    box(.3, 1.4, z1 - z0, 0xffb020, x0, h - .7, (z0 + z1) / 2, R);
    label(t('spot_mec'), '#1b5fb8', '#ffd000', 10, 1.3, x0 - .17, h - .7, (z0 + z1) / 2, -Math.PI / 2, R);
    const ct = box(1.2, 1.1, 4, 0x6b4a2a, 52, .55, 166, R); inter(ct, 'shop'); solid(52, 166, .6, 2); label('PEÇAS', '#222', '#ffb020', 2.4, .6, 51.35, 1.5, 166, -Math.PI / 2, R);
    const bc = box(1.2, 1, 3, 0x3a4a5a, 52, .5, 178, R); box(1, .1, 2.6, 0x999999, 52, 1.05, 178, R); inter(bc, 'bench'); solid(52, 178, .6, 1.5); label('BANCADA', '#222', '#9fd', 2.4, .6, 51.35, 1.6, 178, -Math.PI / 2, R);
    const sb = new T.Group(); sb.position.set(44, 0, 192); R.add(sb); box(2.4, 1.2, 1.6, 0x2e8b57, 0, .6, 0, sb); label('VENDA', '#2e8b57', '#fff', 2, .5, 0, 1.5, -.82, Math.PI, sb); inter(sb, 'sell'); solid(44, 192, 1.2, .8);
    for (let i = 0; i < 4; i++) { const tr = new T.Mesh(new T.TorusGeometry(.35, .15, 8, 14), mat(0x111111)); tr.rotation.x = Math.PI / 2; tr.position.set(56, .2 + i * .3, 182); R.add(tr); }
    sign3(t('spot_mec'), '#1b5fb8', '#ffd000', 9.5, 6, 232, 0, 4, R); }
  // ---- RESTAURANTE
  paved(-7, -235, -50, -165, 0x55585c, R);
  { bld(-43, -200, 14, 4.5, 24, 0xf3e3c3, R); box(14.4, .8, 24.4, 0xc0392b, -43, 4.6, -200, R);
    label(t('spot_rest'), '#c0392b', '#fff', 10, 1.4, -35.7, 3.6, -200, Math.PI / 2, R);
    const w = box(.3, 1.1, 3, 0x8a5a2b, -35.7, .55, -200, R); inter(w, 'food'); box(.05, 1.4, 4, GLASS, -35.8, 2.2, -200, R);
    [-206, -194].forEach(z => { box(1.2, .75, 1.2, 0xeeeeee, -33, .75, z, R); solid(-33, z, .6, .6); });
    sign3(t('spot_rest'), '#c0392b', '#fff', -9.5, 6, -160, 0, 4.5, R); }
  // ---- HOTEL
  paved(-345, 6, -250, 46, 0x55585c, R);
  { const H = bld(-300, 58, 52, 12, 16, 0xd8cbb0, R); box(53, .6, 17, 0x7a5030, -300, 12.2, 58, R);
    const wc = document.createElement('canvas'); wc.width = 512; wc.height = 128; const g = wc.getContext('2d'); g.fillStyle = '#d8cbb0'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#5a7aa0'; for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) g.fillRect(8 + i * 32, 10 + j * 40, 18, 24);
    const fm = new T.Mesh(new T.PlaneGeometry(52, 11), new T.MeshLambertMaterial({ map: new T.CanvasTexture(wc) })); fm.position.set(-300, 6.6, 49.95); fm.rotation.y = Math.PI; R.add(fm);
    label(t('spot_hotel') + ' ESTRADA', '#1a1a3a', '#ffd34d', 14, 2, -300, 13.6, 49.7, Math.PI, R);
    box(8, .3, 4, 0x7a5030, -300, 3.5, 47.5, R); [-303.8, -296.2].forEach(x => box(.3, 3.5, .3, 0xcccccc, x, 1.75, 45.7, R));
    const d = box(3, 1.1, .8, 0x7a5030, -300, .55, 48.6, R); inter(d, 'hotel'); solid(-300, 48.6, 1.5, .4);
    sign3(t('spot_hotel'), '#1a1a3a', '#ffd34d', -255, 6, 8, 0, 4, R); }
  // ---- AUTÓDROMO
  paved(458, -30, 540, -140, 0x55585c, R);
  { [-1, 1].forEach(s => { box(1, 7, 1, 0xdddddd, 450 + s * 6.5, 3.5, -150, R); solid(450 + s * 6.5, -150, .5, .5); });
    box(14, 1.6, 1, 0x111111, 450, 7.3, -150, R); label(t('spot_pista'), '#111', '#ffd34d', 12, 1.4, 450, 7.3, -149.4, 0, R); label(t('spot_pista'), '#111', '#ffd34d', 12, 1.4, 450, 7.3, -150.6, Math.PI, R);
    for (let i = 0; i < 5; i++) { box(4 + i * 0, 1 + i * .9, 90, 0x9aa3b2, 346 - i * 2.2, (1 + i * .9) / 2, -380, R); } solid(342, -380, 6, 45);
    box(4, 8, 30, 0xe8e8e8, 540, 4, -380, R); label('BOX', '#d22', '#fff', 6, 1.5, 537.9, 6, -380, -Math.PI / 2, R); solid(540, -380, 2, 15);
    sign3(t('spot_pista') + ' →', '#111', '#ffd34d', 456, 6, 12, 0, 4.5, R); }
  // árvores
  { const N = 900, tr = new T.InstancedMesh(CY(.18, .25, 2.4, 6), mat(0x6b4a2a), N), cr = new T.InstancedMesh(new T.IcosahedronGeometry(1.6, 0), mat(0x3d7a35), N), d = new T.Object3D(); let n = 0;
    for (let k = 0; k < 6000 && n < N; k++) { const x = rr() * 1700 - 850, z = rr() * 1700 - 850; if (onRoad(x, z) || nearRoad(x, z, 9) || COLS.some(c => Math.abs(c.x - x) < c.hw + 4 && Math.abs(c.z - z) < c.hl + 4)) continue;
      if (x > 330 && x < 560 && z > -612 && z < -148) continue; const s = .8 + rr() * .8;
      d.position.set(x, 1.2 * s, z); d.scale.set(s, s, s); d.updateMatrix(); tr.setMatrixAt(n, d.matrix); d.position.y = 3.2 * s; d.updateMatrix(); cr.setMatrixAt(n, d.matrix); solid(x, z, .3, .3); n++; }
    tr.count = cr.count = n; R.add(tr, cr); }
  // postes de luz (noite) no posto e mecânica
  [[22, 260], [30, 200], [-28, -200], [-300, 30], [490, -85]].forEach(([x, z]) => { const l = new T.PointLight(0xffe2b0, 0, 40); l.position.set(x, 5, z); S.add(l); nightLights.push(l); });

  // estacionamentos: [x, z, h]
  LOTS.push({ k: 'mec', spots: [[24, 196, -Math.PI / 2], [24, 200.5, -Math.PI / 2], [24, 205, -Math.PI / 2], [24, 209.5, -Math.PI / 2], [24, 214, -Math.PI / 2]], models: ['uno', 'gol', 'celta', 'kombo', 'robin'], area: [9, 190, 36, 228] });
  LOTS.push({ k: 'rest', spots: [[-20, -222, Math.PI / 2], [-20, -217, Math.PI / 2], [-20, -212, Math.PI / 2], [-20, -207, Math.PI / 2]], models: ['sivik', 'paliu', 'multiplo', 'pilula'], area: [-34, -232, -9, -168] });
  LOTS.push({ k: 'hotel', spots: [[-325, 28, 0], [-318, 28, 0], [-311, 28, 0], [-275, 30, Math.PI / 2]], models: ['hylux', 'mustango', 'besouro', 'escania'], area: [-343, 10, -252, 44] });
  LOTS.push({ k: 'pista', spots: [[470, -60, Math.PI], [476, -60, Math.PI], [482, -60, Math.PI], [488, -60, Math.PI], [494, -60, Math.PI]], models: ['kaiju', 'supro', 'furacao', 'cavallo', 'gol'], area: [460, -40, 538, -136] });
  // vagas pintadas
  LOTS.forEach(L => L.spots.forEach(([x, z, h]) => { const m = MODELS[L.models[L.spots.findIndex(s => s[0] === x && s[1] === z)]]; const len = (m ? m.L : 5) + .6, wd = (m ? m.W : 2) + .8;
    const lg = new T.Group(); lg.position.set(x, .045, z); lg.rotation.y = -h; R.add(lg);[-1, 1].forEach(s => { const ln = new T.Mesh(new T.PlaneGeometry(.12, len), mat(0xeeeeee)); ln.rotation.x = -Math.PI / 2; ln.position.x = s * wd / 2; lg.add(ln); }); }));
}
function nearRoad(x, z, m) { for (const r of ROADS) { const dx = r.bx - r.ax, dz = r.bz - r.az, l2 = dx * dx + dz * dz; let u = l2 ? ((x - r.ax) * dx + (z - r.az) * dz) / l2 : 0; u = cl(u, 0, 1); if (Math.hypot(x - r.ax - dx * u, z - r.az - dz * u) < r.w / 2 + m) return true; } return false; }

// Hora do dia 0..1 (0.5 = meio-dia)
function setDayTime(tod) {
  const s = Math.sin((tod - .25) * Math.PI * 2), day = cl(s * 1.6 + .35, 0, 1);
  const sky = new T.Color(0x0b1020).lerp(new T.Color(0x9ccfff), day); if (s < .2 && s > -.25) sky.lerp(new T.Color(0xff9a5a), .35 * (1 - Math.abs(s - 0) / .25) * (day > .05 ? 1 : 0));
  S.background = sky; S.fog = S.fog || new T.Fog(0, 200, 900); S.fog.color.copy(sky); S.fog.near = 120 + day * 150; S.fog.far = 420 + day * 600;
  hemi.intensity = .18 + day * .85; sun.intensity = day * .75; sun.position.set(Math.cos(tod * Math.PI * 2) * 150, 40 + Math.max(0, s) * 150, 60);
  nightLights.forEach(l => l.intensity = day < .4 ? 1.4 : 0);
  return day;
}
