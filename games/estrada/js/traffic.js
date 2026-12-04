/* Trânsito da rodovia (lógica da Estrada Livre original), pouco e só perto dos jogadores: quem fica longe reaparece adiante. Só o anfitrião simula; os outros recebem posições (msg 'tr') e
   extrapolam. Os carros do trânsito não são desmontáveis: cada um vira poucas malhas (geometria juntada) para pesar pouco. */
const LX = [-5.25, -1.75, 1.75, 5.25], TR_N = 9, TR_FAR = 650;
const TR_MODELS = ['uno', 'uno', 'gol', 'gol', 'celta', 'celta', 'sivik', 'sivik', 'paliu', 'besouro', 'kombo', 'hylux', 'hylux', 'escania', 'escania', 'multiplo', 'mustango', 'kaiju'];
const TR_SPEED = { escania: .68, kombo: .8, besouro: .85, hylux: .92, robin: .8, pilula: .5 };
const TRAF = [];
let trSendT = 0;

// junta as malhas de um grupo (parado na origem) em uma por material
function mergeGroup(root, keep) {
  root.updateMatrixWorld(true); const by = new Map();
  root.traverse(o => {
    if (!o.isMesh) return; const m = o.material, k = m === keep ? 'keep' : m.type + ':' + m.color.getHexString() + ':' + m.opacity;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); g.applyMatrix4(o.matrixWorld);
    if (!by.has(k)) by.set(k, { m, gs: [] }); by.get(k).gs.push(g);
  });
  const out = new T.Group();
  for (const { m, gs } of by.values()) {
    let n = 0; gs.forEach(g => n += g.attributes.position.count);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), vc = new Float32Array(n); let o = 0;
    gs.forEach(g => { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.attributes.vstep) vc.set(g.attributes.vstep.array, o); o += g.attributes.position.count; g.dispose(); });
    const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.BufferAttribute(pos, 3)); bg.setAttribute('normal', new T.BufferAttribute(nor, 3)); bg.setAttribute('vstep', new T.BufferAttribute(vc, 1));
    out.add(new T.Mesh(bg, m));
  }
  return out;
}
function trafficMesh(model, color) {
  const m = MODELS[model], F = frame(m), ch = buildChassis({ id: 'traf', model, color, slots: {} }), root = new T.Group(); root.add(ch.body);
  for (const s of modelSlots(m)) {
    const k = SLOT[s]; if (['motor', 'cambio', 'bateria', 'tanque', 'escape', 'radiador', 'alavanca'].includes(k) || (k === 'aerofolio' && !m.spoiler)) continue;
    const p = { kind: k, model, color, spec: originalSpec(m, k), cond: 100 }, mesh = buildPart(p, F, s), ps = slotPose(F, s, p);
    mesh.position.set(ps[0], ps[1], ps[2]); mesh.rotation.y += ps[3]; root.add(mesh);
  }
  const g = mergeGroup(root, ch.tail); g.traverse(o => o.userData = { t: 'traffic' }); return { g, tail: ch.tail };
}
function addTraffic(i, model, color, home) {
  const m = MODELS[model], dir = LX[home] < 0 ? 1 : -1, v = trafficMesh(model, color);
  const c = { i, model, color, home, dir, x: LX[home], tx: LX[home], z: 0, v: 0, v0: (Math.abs(LX[home]) < 3 ? rnd(22, 28) : rnd(15, 21)) * (TR_SPEED[model] || 1), hl: m.L / 2, hw: m.W / 2, g: v.g, tail: v.tail, nx: null, nz: null };
  v.g.rotation.y = dir > 0 ? Math.PI : 0; S.add(v.g); TRAF.push(c); return c;
}
function trafficClear() { for (const c of TRAF) S.remove(c.g); TRAF.length = 0; }
function trafficInit() {
  trafficClear();
  for (let i = 0; i < TR_N; i++) { const home = i % 4, mk = pick(TR_MODELS), c = addTraffic(i, mk, Math.random() < .5 ? MODELS[mk].col : pick(CAR_COLORS), home);
    c.z = me.z + rnd(-TR_FAR, TR_FAR) * .8; if (Math.abs(c.z - me.z) < 60) c.z += 120 * Math.sign(c.z - me.z || 1); c.v = c.v0; }
}
// carro longe de todo mundo reaparece numa ponta, vindo na direção de algum jogador
function trafficRecycle(c, P) {
  let to = null;
  if (P.some(([, z]) => Math.abs(z - c.z) < TR_FAR)) {
    // jogadores separados: divide o trânsito, mandando para quem está sem nenhum carro por perto
    if (P.length < 2 || P.some(([, z]) => Math.abs(z - c.z) < 250) || Math.random() > .02) return;
    to = P.find(([, z]) => !TRAF.some(o => Math.abs(o.z - z) < TR_FAR * .8)); if (!to) return;
  }
  const [, pz] = to || pick(P), z = pz - c.dir * rnd(380, TR_FAR - 20);
  if (TRAF.some(o => o !== c && o.dir === c.dir && Math.abs(o.z - z) < 25)) return;
  c.z = z; c.x = c.tx = LX[c.home]; c.v = c.v0;
}
// obstáculos na pista: carros dos jogadores (parados ou não) e gente a pé
function trafficObstacles() {
  const ob = [];
  for (const c of CARS.values()) if (Math.abs(c.x) < 9) { const m = MODELS[c.model], hx = Math.abs(Math.sin(c.h)) * m.L / 2 + Math.abs(Math.cos(c.h)) * m.W / 2, hz = Math.abs(Math.cos(c.h)) * m.L / 2 + Math.abs(Math.sin(c.h)) * m.W / 2; ob.push({ x: c.x, z: c.z, hw: hx, hl: hz, vz: c.driver ? c.vz || 0 : 0 }); }
  for (const p of PLAYERS.values()) if (!p.car && Math.abs(p.x) < 8) ob.push({ x: p.x, z: p.z, hw: .4, hl: .4, vz: 0 });
  for (const a of ANIM.values()) if (Math.abs(a.x) < 9) ob.push({ x: a.x, z: a.z, hw: ANIM_K[a.k].r, hl: ANIM_K[a.k].len / 2, vz: 0 });
  return ob;
}
function trafficStep(dt) {
  if (!IS_HOST || !TRAF.length) return; const ob = trafficObstacles(), P = playerSpots();
  const ahead = (c, x, rg) => { for (const o of ob) { if (Math.abs(o.x - x) > o.hw + c.hw + .3) continue; const g = (o.z - c.z) * c.dir - o.hl - c.hl; if (g > -2 && g < rg) return true; } return false; };
  const free = (c, x) => { for (const o of TRAF) if (o !== c && o.dir === c.dir && Math.abs(o.x - x) < 2.4 && Math.abs(o.z - c.z) < c.hl + o.hl + 12) return false; return !ahead(c, x, 10); };
  for (const c of TRAF) {
    const lx = LX[c.home];
    if (c.pvx) { c.x = cl(c.x + c.pvx * dt, -10, 10); c.pvx *= Math.exp(-2.5 * dt); if (Math.abs(c.pvx) < .3) { c.pvx = 0; const ls = [1.75, 5.25].map(v => v * Math.sign(lx)); c.tx = ls.reduce((a, v) => Math.abs(v - c.x) < Math.abs(a - c.x) ? v : a); } }
    else if (Math.abs(c.x - c.tx) < .05) { c.x = c.tx;
      if (ahead(c, c.tx, 60)) { const a = Math.sign(c.tx) * (Math.abs(c.tx) > 3.5 ? 1.75 : 5.25); if (free(c, a)) c.tx = a; }
      else if (c.tx !== lx && !ahead(c, lx, 75) && free(c, lx)) c.tx = lx; }
    else c.x += Math.sign(c.tx - c.x) * Math.min(Math.abs(c.tx - c.x), 2.6 * dt);
    let tv = c.v0;
    for (const o of TRAF) { if (o === c || o.dir !== c.dir || Math.abs(o.x - c.x) > 2.3) continue; const g = (o.z - c.z) * c.dir - o.hl - c.hl; if (g > 0 && g < 40) tv = Math.min(tv, Math.max(0, o.v + (g - 12) * .5)); }
    for (const o of ob) { if (Math.abs(o.x - c.x) > o.hw + c.hw + .4) continue; const g = (o.z - c.z) * c.dir - o.hl - c.hl; if (g > -1 && g < 45) tv = Math.min(tv, Math.max(0, o.vz * c.dir + (g - 7) * .7)); }
    c.br = tv < c.v - .5; c.v += cl(tv - c.v, -10 * dt, 3 * dt); c.z += c.dir * c.v * dt;
    trafficRecycle(c, P);
  }
}
// anfitrião manda as posições ~4×/s
function trafficTick(dt, force) {
  if (NET.mode !== 'host' || !TRAF.length) return; trSendT += dt; if (trSendT < .25 && !force) return; trSendT = 0;
  const d = []; for (const c of TRAF) d.push(Math.round(c.x * 10), Math.round(c.z * 10), Math.round(c.v * 10), c.br ? 1 : 0);
  netBroadcast({ m: 'tr', d });
}
function trafficSnap() { const s = { m: 'tr', models: TRAF.map(c => [c.model, c.color, c.home]), d: [] }; for (const c of TRAF) s.d.push(Math.round(c.x * 10), Math.round(c.z * 10), Math.round(c.v * 10), 0); return s; }
function trafficRecv(m, full) {
  if (!m) return;
  if (m.models && (full || TRAF.length !== m.models.length)) { trafficClear(); m.models.forEach(([mk, col, home], i) => addTraffic(i, mk, col, home)); }
  for (let i = 0; i < TRAF.length && i * 4 < m.d.length; i++) { const c = TRAF[i]; c.nx = m.d[i * 4] / 10; c.nz = m.d[i * 4 + 1] / 10; c.v = m.d[i * 4 + 2] / 10; c.br = !!m.d[i * 4 + 3]; if (c.nzSet == null || full) { c.x = c.nx; c.z = c.nz; } c.nzSet = 1; }
}
// visual (todos) e extrapolação (clientes)
function trafficVisual(dt) {
  for (const c of TRAF) {
    if (!IS_HOST && c.nz != null) { c.nz += c.dir * c.v * dt; if (Math.abs(c.nz - c.z) > 60) c.z = c.nz; const k = Math.min(1, dt * 6); c.z += (c.nz - c.z) * k; c.x += (c.nx - c.x) * k; }
    c.g.position.set(c.x, 0, c.z); c.g.visible = Math.abs(c.z - cam.position.z) < ([260, 420, 560][OPT.view] || 420) && Math.abs(c.x - cam.position.x) < 420;
    c.tail.color.setHex(c.br ? 0xff2020 : 0x701010);
  }
}
