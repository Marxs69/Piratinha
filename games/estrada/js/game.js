// Estado do mundo e ações. Toda mudança passa por act(): no host/solo aplica e repassa; no cliente pede ao host.
const PARTS = new Map(), CARS = new Map(), PLAYERS = new Map(), GEN = new Set(), RADARS = new Map();
let NID = 1, ME = 'h', IS_HOST = true, money = 1500, tod = .33, shake = 0;
const CAR_COLORS = [0xc0392b, 0x2980b9, 0xecf0f1, 0x2c3e50, 0x27ae60, 0xf1c40f, 0x7f8c8d, 0x111111, 0xe67e22, 0x8e44ad, 0x6b4a2a, 0x16a085];
const INV_N = 7;
// peças grandes vão nas mãos (uma por vez); as pequenas cabem no inventário
const BIG = { motor: 1, cambio: 1, roda: 1, banco: 1, capo: 1, portamalas: 1, porta: 1, parachoque: 1, aerofolio: 1, escape: 1, tanque: 1, radiador: 1 };
const BODY_KINDS = { porta: 1, capo: 1, portamalas: 1, parachoque: 1, aerofolio: 1 };

function newPart(kind, model, color, spec) { const p = { id: 'p' + (NID++), kind, model, color, spec: JSON.parse(JSON.stringify(spec || {})), at: null }; PARTS.set(p.id, p); return p; }
const fmtL = v => (v < 10 ? v.toFixed(1) : v.toFixed(0)).replace('.0', '');
function partName(p, full) {
  const s = p.spec; let n = t(p.kind);
  if (p.kind === 'motor') n += ' ' + s.n; else if (p.kind === 'cambio') n += ' ' + GB[s.gb].r.length + 'M'; else if (p.kind === 'roda') n += ' R' + Math.round(s.r * 48);
  else if (p.kind === 'bateria') n = (s.psu ? s.n : n + ' ' + s.cap + 'Ah') + ' ' + Math.round(s.charge / s.cap * 100) + '%';
  else if (s.n && ['processador', 'memoria', 'placavideo'].includes(p.kind)) n += ' ' + s.n;
  const f = fluidOf(p); if (f) n += ' · ' + fmtL(f.amt) + '/' + f.cap + ' L' + (f.amt > .05 && f.ft ? ' ' + t('f_' + f.ft) : '');
  if (full && p.model !== 'loja' && MODELS[p.model]) n += ' · ' + t('from', MODELS[p.model].n);
  return n;
}
// ---------- mãos e inventário ----------
function plOf(pid) { return PLAYERS.get(pid); }
function heldBy(pid) { const pl = plOf(pid); if (!pl) return null; const id = pl.big || pl.inv[pl.sel || 0]; return id ? PARTS.get(id) || null : null; }
function slotFor(pl, P, pref) {
  if (BIG[P.kind]) return pl.big ? null : -1;
  if (pref != null && pref >= 0 && pref < INV_N && !pl.inv[pref]) return pref;
  if (!pl.inv[pl.sel || 0]) return pl.sel || 0;
  const i = pl.inv.indexOf(null); return i < 0 ? null : i;
}
function refreshHand(pid) {
  const pl = plOf(pid); if (!pl) return;
  for (const id of [pl.big, ...pl.inv]) { const q = id && PARTS.get(id); if (q && q.mesh) { q.mesh.parent && q.mesh.parent.remove(q.mesh); q.mesh = null; } }
  const a = heldBy(pid); if (a) holdMesh(a, pid);
  if (pid === ME && typeof drawInv === 'function') drawInv();
}

// ---------- posição/visual das peças ----------
function detachVis(p) {
  if (p.mesh) { p.mesh.parent && p.mesh.parent.remove(p.mesh); p.mesh = null; }
  if (!p.at) return;
  if (p.at.car) { const c = CARS.get(p.at.car); if (c) { if (c.slots[p.at.slot] === p.id) c.slots[p.at.slot] = null; if (c.vis) delete c.vis.slots[p.at.slot]; } }
  if (p.at.held) { const pl = plOf(p.at.held); if (pl) { if (pl.big === p.id) pl.big = null; const i = pl.inv.indexOf(p.id); if (i >= 0) pl.inv[i] = null; } }
}
function placePart(p, at) {
  const prev = p.at && p.at.held; detachVis(p); p.at = at;
  if (at.car) { const c = CARS.get(at.car); c.slots[at.slot] = p.id; mountPart(c, at.slot); }
  else if (at.g) groundMesh(p);
  else if (at.held) { const pl = plOf(at.held); if (pl) { if (at.i === -1) pl.big = p.id; else pl.inv[at.i] = p.id; } }
  if (prev) refreshHand(prev); if (at.held && at.held !== prev) refreshHand(at.held);
}
// peça mudou (líquido, carga): refaz o visual onde estiver
function revis(p) { if (!p.at) return; if (p.at.car) mountPart(CARS.get(p.at.car), p.at.slot); else if (p.at.g) { if (p.mesh) p.mesh.parent && p.mesh.parent.remove(p.mesh); groundMesh(p); } else if (p.at.held) refreshHand(p.at.held); }
function groundMesh(p) {
  const F = MODELS[p.model] ? frame(MODELS[p.model]) : DEF_F(), inner = buildPart(p, F, null), piv = new T.Group(); piv.add(inner);
  if (p.kind === 'porta') inner.rotation.z = Math.PI / 2; if (p.kind === 'portamalas' && F.bed) inner.rotation.x = Math.PI / 2; if (p.kind === 'volante') inner.rotation.x = -Math.PI / 2;
  if (p.kind === 'roda') inner.rotation.z = Math.PI / 2; if (p.kind === 'memoria') inner.rotation.z = Math.PI / 2;
  const g = p.at.g; piv.rotation.y = g[3] || 0; piv.position.set(g[0], 0, g[2]); S.add(piv); piv.updateMatrixWorld(true);
  const bb = new T.Box3().setFromObject(piv); piv.position.y = (g[1] || 0) - bb.min.y + .01;
  piv.userData.mats = inner.userData.mats; piv.traverse(o => { o.userData.t = 'part'; o.userData.id = p.id; }); p.mesh = piv;
}

// ---------- líquidos ----------
// para onde vai um líquido despejado num carro
function carFluidTarget(c, ft) {
  if (ft === 'oleo') { const e = part(c, 'engine'); return e && e.spec.oil ? e : null; }
  if (ft === 'agua') return part(c, 'radiator');
  return part(c, 'tank');
}
function mixInto(f, ft, amt) { if (f.amt < .05) f.ft = ft; else if (f.ft !== ft) f.ft = 'mistura'; f.amt = Math.min(f.cap, f.amt + amt); }

// ---------- ações ----------
function act(a) { a.pid = a.pid || ME; if (NET.mode === 'client') { netSend({ m: 'a', a }); return; } hostAct(a); }
function hostAct(a) { for (const x of resolveAct(a)) if (applyAct(x)) netBroadcast({ m: 'a', a: x }); }
// o host decide o que é aleatório (dano, peças que caem) e os ids novos; só depois todos aplicam igual
function resolveAct(a) {
  if (a.type === 'spawn') { a.id = 'p' + (NID++); return [a]; }
  if (a.type === 'gen') { if (GEN.has(a.k)) return []; a.nid = NID; return [a]; }
  if (a.type === 'buycar') { a.nid = NID; return [a]; }
  if (a.type !== 'dmg') return [a];
  const C = CARS.get(a.car); if (!C) return [];
  const out = [{ type: 'hp', car: C.id, hp: Math.max(0, Math.round((C.hp == null ? 100 : C.hp) - a.d * .3)) }];
  for (const s of a.slots) {
    const p = part(C, s); if (!p || !['parachoque', 'farol', 'porta', 'capo', 'portamalas', 'aerofolio', 'escape'].includes(p.kind)) continue;
    if (Math.random() > a.d / 140) continue;
    const ps = slotPose(frame(MODELS[C.model]), s, p), c = Math.cos(C.h), sn = Math.sin(C.h), side = ps[0] + Math.sign(ps[0] || 1) * 1.2;
    out.push({ type: 'detach', car: C.id, slot: s, pos: [C.x + side * c - ps[2] * sn, 0, C.z + side * sn + ps[2] * c, Math.random() * 6] });
  }
  return out;
}
function applyAct(a) {
  const P = a.part ? PARTS.get(a.part) : null, C = a.car ? CARS.get(a.car) : null, pl = plOf(a.pid);
  switch (a.type) {
    case 'pick': { if (!P || !P.at || !P.at.g || !pl) return false; const i = slotFor(pl, P, a.i); if (i == null) return false; a.i = i; placePart(P, { held: a.pid, i }); sfx('clank', .3); break; }
    case 'drop': if (!P || !P.at || P.at.held !== a.pid) return false; placePart(P, { g: a.pos }); break;
    case 'install': if (!P || !P.at || P.at.held !== a.pid || !C || C.slots[a.slot] || SLOT[a.slot] !== P.kind || !modelSlots(MODELS[C.model], C).includes(a.slot)) return false;
      placePart(P, { car: C.id, slot: a.slot }); sfx('ratchet', .5); break;
    case 'remove': { if (!C || !C.slots[a.slot] || !pl) return false; if ((a.slot === 'seatD' && C.driver) || (a.slot === 'seatP' && C.pass)) return false;
      const R = PARTS.get(C.slots[a.slot]); const i = slotFor(pl, R, a.i); if (i == null) return false; a.i = i;
      if (a.slot === 'engine' && MOBO_SLOTS.some(s => C.slots[s])) return false;
      placePart(R, { held: a.pid, i }); sfx('ratchet', .5); afterRemove(C, a.slot); break; }
    case 'enter': { if (!C) return false; const k = a.seat === 'D' ? 'driver' : 'pass'; if (C[k] && C[k] !== a.pid) return false; if (!C.slots[a.seat === 'D' ? 'seatD' : 'seatP']) return false;
      leaveSeats(a.pid); C[k] = a.pid; setSeat(a.pid, C.id, a.seat); break; }
    case 'exit': if (!C) return false; if (C.driver === a.pid) { C.driver = null; C.vx = C.vz = 0; C.vf = 0; C.br = 0; C.hbOn = 0;
        if (a.st) for (const k of ['x', 'z', 'h', 'eng', 'gear', 'hb', 'lt', 'temp']) { const v = a.st[k]; if (Number.isFinite(v) && Math.abs(v) < 1e7) C[k] = v; } }
      if (C.pass === a.pid) C.pass = null; setSeat(a.pid, null); break;
    case 'spawn': { const np = { id: a.id, kind: a.kind, model: a.model || 'loja', color: a.color == null ? PRIMER : a.color, spec: JSON.parse(JSON.stringify(a.spec)), at: null };
      PARTS.set(np.id, np); NID = Math.max(NID, +a.id.slice(1) + 1);
      if (a.held && plOf(a.held)) { const i = slotFor(plOf(a.held), np, 0); placePart(np, i == null ? { g: [plOf(a.held).x, 0, plOf(a.held).z, 0] } : { held: a.held, i }); } else placePart(np, { g: a.pos }); break; }
    case 'del': if (!P || !P.at || P.at.held !== a.pid) return false; detachVis(P); PARTS.delete(P.id); refreshHand(a.pid); break;
    case 'xfer': { // líquido de uma peça para outra
      const F = a.from ? PARTS.get(a.from) : null, Tt = a.to ? PARTS.get(a.to) : null, ff = fluidOf(F), tf = fluidOf(Tt); if (!ff || !tf || F === Tt) return false;
      const amt = Math.min(a.amt, ff.amt, tf.cap - tf.amt); if (amt <= 0) return false; const ft = ff.ft; ff.amt -= amt; if (ff.amt < .01) ff.amt = 0; mixInto(tf, ft, amt); revis(F); revis(Tt); break; }
    case 'fill': { const f = fluidOf(P); if (!f) return false; const amt = Math.min(a.amt, f.cap - f.amt); if (amt <= 0) return false; mixInto(f, a.ft, amt); revis(P); break; }
    case 'charge': if (!P || P.kind !== 'bateria') return false; P.spec.charge = Math.min(P.spec.cap, P.spec.charge + a.amt); revis(P); break;
    case 'hp': if (!C) return false; C.hp = cl(a.hp, 0, 100); break;
    case 'repair': if (!C) return false; C.hp = Math.min(100, (C.hp == null ? 100 : C.hp) + a.amt); break;
    case 'fix': if (!C) return false; C.hp = 100; break;
    case 'paint': if (!C) return false; C.color = a.color; for (const s in C.slots) { const q = part(C, s); if (q && (BODY_KINDS[q.kind] || (q.kind === 'farol' && q.spec.st === 'pop'))) q.color = a.color; } buildCarVis(C); break;
    case 'lid': if (!C) return false; C.lids = C.lids || {}; C.lids[a.slot] = a.ang; break;
    case 'detach': { if (!C || !C.slots[a.slot]) return false; const R = PARTS.get(C.slots[a.slot]); placePart(R, { g: a.pos }); if (C.driver === ME) toast(t('fell', t(R.kind))); afterRemove(C, a.slot); break; }
    case 'flip': if (!C) return false; C.flip = 0; C.flipDir = 0; break;
    case 'gen': if (GEN.has(a.k) || !Number.isInteger(a.nid)) return false; NID = a.nid; genChunk(a.k); break;
    case 'kill': return killAnimal(a.id, a.pid);
    case 'tree': if (!fellTree(a.k, a.i)) return false; sfx('crash', .3); break;
    case 'push': { const o = TRAF[a.i]; if (!o || !IS_HOST) return true; o.pvx = (o.pvx || 0) + a.vx; o.v = Math.max(0, o.v + a.vz * o.dir); o.spin = (o.spin || 0) + a.yv; break; }
    case 'buycar': { if (!Number.isInteger(a.nid)) return false; NID = a.nid; const I = chunkInfo(0), n = [...CARS.values()].filter(c => c.bought).length, r = srand(a.nid * 7 + 1);
      const x = I.s * (20 + (n % 2) * 5), z = I.zc - 12 + (n / 2 | 0) % 4 * 7, o = spawnCar('uno', x, z, -I.s * Math.PI / 2, 0xd8d8d8, r, true); o.car.bought = 1;
      o.loose.forEach((p, i) => { p.at = { g: [x + I.s * 3, 0, z + i * 1.2, 0] }; revis(p); }); buildCarVis(o.car); break; }
    default: return false;
  }
  return true;
}
function afterRemove(C, slot) {
  if (slot === 'seatD' && C.driver) { const d = C.driver; C.driver = null; setSeat(d, null); }
  if (slot === 'seatP' && C.pass) { const d = C.pass; C.pass = null; setSeat(d, null); }
}
function leaveSeats(pid) { for (const c of CARS.values()) { if (c.driver === pid) c.driver = null; if (c.pass === pid) c.pass = null; } }
function setSeat(pid, carId, seat) { const pl = plOf(pid); if (!pl) return; pl.car = carId; pl.seat = seat || null; if (pid === ME) onMySeat(carId, seat); }

// ---------- geração (determinística: todos geram igual a partir da semente e do NID) ----------
const START_MISSING = ['seatP', 'doorR', 'bumperF', 'lightR', 'exhaust', 'hood'];
function spawnCar(model, x, z, h, color, r, start) {
  const rr = (a, b) => a + r() * (b - a), m = MODELS[model];
  const c = { id: 'c' + (NID++), model, color, x, z, h, vx: 0, vz: 0, steer: 0, rpm: 0, gear: 0, hb: 1, lt: 0, eng: 0, flip: 0, hp: start ? 92 : Math.round(rr(30, 100)), temp: 20, lids: {}, driver: null, pass: null, slots: {} };
  CARS.set(c.id, c); const out = { car: c, loose: [] };
  const slots = modelSlots(m, null).concat(m.eng.mobo ? MOBO_SLOTS : []);
  for (const s of slots) {
    const kind = SLOT[s]; if (kind === 'aerofolio' && !m.spoiler) continue;
    if (MOBO_SLOTS.includes(s) && !c.slots.engine) continue;
    const p = newPart(kind, model, color, originalSpec(m, kind)), f = fluidOf(p);
    if (kind === 'tanque') { f.amt = start ? 14 : r() < .35 ? 0 : rr(1, f.cap * .35); if (r() < .05) f.ft = 'mistura'; }
    if (kind === 'motor' && f) f.amt = start ? 3.2 : r() < .25 ? 0 : rr(.4, f.cap);
    if (kind === 'radiador') f.amt = start ? 4.5 : r() < .3 ? 0 : rr(1, f.cap);
    if (kind === 'bateria') p.spec.charge = start ? p.spec.cap * .8 : r() < .25 ? rr(0, 2) : rr(p.spec.cap * .2, p.spec.cap);
    const miss = start ? START_MISSING.includes(s) : r() < (s === 'engine' ? .25 : s === 'seatD' ? .15 : s === 'ram1' || s === 'ram2' ? .8 : MOBO_SLOTS.includes(s) ? .4 : .24);
    if (miss) {
      if (!start && r() < .5) { const side = r() < .5 ? -1 : 1, lx = side * (m.W / 2 + rr(1, 2.4)), lz = rr(-m.L / 2, m.L / 2), cc = Math.cos(h), sn = Math.sin(h);
        p.at = { g: [x + lx * cc - lz * sn, 0, z + lx * sn + lz * cc, rr(0, 6)] }; out.loose.push(p); }
      else if (start && (s === 'lightR' || s === 'bumperF')) { out.loose.push(p); p.at = null; }
      else PARTS.delete(p.id);
      continue;
    }
    p.at = { car: c.id, slot: s }; c.slots[s] = p.id;
  }
  return out;
}
// peça solta aleatória (de um carro qualquer, recipiente, chave ou rara)
function loosePart(r, x, z, rich) {
  const rr = (a, b) => a + r() * (b - a), q = r();
  if (q < .16) { const k = r() < .5 ? 'galao' : r() < .5 ? 'garrafa' : 'lata', sp = SHOP.find(s => s.kind === k).spec, p = newPart(k, 'loja', null, sp), f = p.spec.fl;
    f.ft = k === 'lata' ? 'oleo' : k === 'garrafa' ? 'agua' : ['gasolina', 'gasolina', 'diesel', 'agua'][r() * 4 | 0]; f.amt = r() < .3 ? 0 : rr(.2, f.cap); if (!f.amt) f.ft = null; p.at = { g: [x, 0, z, rr(0, 6)] }; return p; }
  if (q < .2) { const p = newPart('chave', 'loja', null, {}); p.at = { g: [x, 0, z, rr(0, 6)] }; return p; }
  if (q < (rich ? .24 : .215)) { const p = newPart('motor', 'vecao', MODELS.vecao.col, originalSpec(MODELS.vecao, 'motor')); p.at = { g: [x, 0, z, rr(0, 6)] }; return p; }
  if (q < (rich ? .3 : .24)) { const k = ['processador', 'placavideo', 'memoria'][r() * 3 | 0], p = newPart(k, 'vecao', 0, originalSpec(MODELS.vecao, k)); p.at = { g: [x, 0, z, rr(0, 6)] }; return p; }
  const mk = MODEL_KEYS[r() * MODEL_KEYS.length | 0], m = MODELS[mk], kinds = [...new Set(modelSlots(m, null).map(s => SLOT[s]))].filter(k => k !== 'aerofolio' || m.spoiler), k = kinds[r() * kinds.length | 0];
  const p = newPart(k, mk, r() < .5 ? m.col : CAR_COLORS[r() * CAR_COLORS.length | 0], originalSpec(m, k)), f = fluidOf(p);
  if (f) { f.amt = r() < .4 ? 0 : rr(0, f.cap * .6); } if (k === 'bateria') p.spec.charge = rr(0, p.spec.cap);
  p.at = { g: [x, 0, z, rr(0, 6)] }; return p;
}
function genChunk(k) {
  const I = chunkInfo(k), r = srand(WSEED * 31337 + k * 7777 + 5), rr = (a, b) => a + r() * (b - a), made = [], parts = [];
  const col = mk => r() < .6 ? MODELS[mk].col : CAR_COLORS[r() * CAR_COLORS.length | 0];
  if (I.type === 'garagem') {
    const x = I.s * 36, z = I.zc - 4.5, o = spawnCar('uno', x, z, -I.s * Math.PI / 2, MODELS.uno.col, r, true); made.push(o.car);
    o.loose.forEach((p, i) => { p.at = { g: [I.s * (30 + i * 3), 0, I.zc + 7, rr(0, 6)] }; parts.push(p); });
    const gal = newPart('galao', 'loja', null, { fl: { cap: 20, amt: 10, ft: 'gasolina' } }); gal.at = { g: [I.s * 43, 0, I.zc + 2, 0] }; parts.push(gal);
    const lt = newPart('lata', 'loja', null, { fl: { cap: 4, amt: 2, ft: 'oleo' } }); lt.at = { g: [I.s * 43, 0, I.zc + 3.2, 0] }; parts.push(lt);
  }
  for (const [x, z, h, m0] of I.spots) { let mk = m0; if (I.type !== 'pista' && r() < .06) mk = 'vecao'; const o = spawnCar(mk, x, z, h, mk === 'vecao' ? MODELS.vecao.col : col(mk), r, false); made.push(o.car); parts.push(...o.loose); }
  const Ls = I.loose; if (Ls) for (let i = 0; i < Ls[4]; i++) {
    let x, z, ok = false; for (let n = 0; n < 20 && !ok; n++) { x = I.s * rr(Ls[0], Ls[1]); z = I.zc + rr(Ls[2], Ls[3]); ok = !made.some(c => Math.hypot(c.x - x, c.z - z) < MODELS[c.model].L / 2 + 1); }
    parts.push(loosePart(r, x, z, I.type === 'mec'));
  }
  for (const rd of I.radars) { const p = newPart('memoria', 'loja', 0, { n: 'DDR3 4GB', p: 45 }); p.at = { g: [rd.x, 1.42, rd.z, 0] }; RADARS.set(rd.id, p.id); parts.push(p); }
  GEN.add(k);
  if (S) { made.forEach(buildCarVis); parts.forEach(p => { if (p.at && p.at.g) groundMesh(p); }); }
}
// radar só funciona com a memória no lugar
function radarOn(rd) { const p = PARTS.get(RADARS.get(rd.id)); return !!(p && p.at && p.at.g && Math.abs(p.at.g[0] - rd.x) < .6 && Math.abs(p.at.g[2] - rd.z) < .6); }
function buildAllVis() {
  for (const c of CARS.values()) buildCarVis(c);
  for (const p of PARTS.values()) { if (p.at && p.at.g) groundMesh(p); }
  for (const pl of PLAYERS.values()) refreshHand(pl.id);
}
function clearWorld() {
  for (const p of PARTS.values()) if (p.mesh && p.mesh.parent) p.mesh.parent.remove(p.mesh);
  for (const c of CARS.values()) if (c.vis) S.remove(c.vis.g);
  PARTS.clear(); CARS.clear(); GEN.clear(); RADARS.clear();
}
// peças no chão longe da câmera somem (desempenho)
function cullParts() { const far = [150, 230, 320][OPT.view] || 230; for (const p of PARTS.values()) if (p.mesh && p.at && p.at.g) p.mesh.visible = Math.abs(p.at.g[0] - cam.position.x) < far && Math.abs(p.at.g[2] - cam.position.z) < far; }
// o anfitrião gera os trechos perto de qualquer jogador
function ensureGen() {
  if (!IS_HOST) return;
  for (const [, z] of playerSpots()) { const kc = chunkOf(z); for (let k = kc - 1; k <= kc + 1; k++) if (!GEN.has(k)) hostAct({ type: 'gen', k }); }
}

// ---------- salvar / carregar ----------
function snapshot(forSave) {
  return {
    seed: WSEED, nid: NID, tod, gen: [...GEN], radars: [...RADARS],
    parts: [...PARTS.values()].map(p => ({ id: p.id, kind: p.kind, model: p.model, color: p.color, spec: p.spec, at: forSave && p.at && p.at.held && p.at.held !== ME ? { g: dropPos(p.at.held) } : p.at })),
    cars: [...CARS.values()].map(c => ({ id: c.id, model: c.model, color: c.color, x: c.x, z: c.z, h: c.h, slots: c.slots, hp: c.hp, temp: c.temp, lids: c.lids, eng: forSave ? 0 : c.eng, gear: c.gear, hb: c.hb, lt: c.lt, flip: c.flip, driver: forSave ? null : c.driver, pass: forSave ? null : c.pass })),
  };
}
function dropPos(pid) { const pl = plOf(pid) || me; return [pl.x + rnd(-.5, .5), 0, pl.z + rnd(-.5, .5), 0]; }
function loadSnapshot(sn) {
  clearWorld(); resetWorld(sn.seed || 1); NID = sn.nid; tod = sn.tod;
  (sn.gen || []).forEach(k => GEN.add(k)); (sn.radars || []).forEach(([k, v]) => RADARS.set(k, v));
  for (const pl of PLAYERS.values()) { pl.inv = Array(INV_N).fill(null); pl.big = null; }
  for (const q of sn.parts) { PARTS.set(q.id, { ...q, spec: JSON.parse(JSON.stringify(q.spec)), at: q.at, mesh: null }); const pl = q.at && q.at.held && plOf(q.at.held); if (pl) { if (q.at.i === -1) pl.big = q.id; else pl.inv[q.at.i] = q.id; } }
  for (const q of sn.cars) CARS.set(q.id, { vx: 0, vz: 0, steer: 0, rpm: 0, hp: 100, temp: 20, lids: {}, ...q, slots: { ...q.slots }, lids: { ...(q.lids || {}) } });
  buildAllVis();
}
function saveGame() {
  if (!IS_HOST) { localStorage.setItem('estrada.me', JSON.stringify({ money })); return; }
  try { localStorage.setItem('estrada.world', JSON.stringify(snapshot(true))); localStorage.setItem('estrada.me', JSON.stringify({ money, x: me.x, z: me.z, yaw: me.yaw, best: bestLap, sel: me.sel })); } catch (e) { console.warn(e); }
}
