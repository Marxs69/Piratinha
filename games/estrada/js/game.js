// Estado do mundo e ações. Toda mudança passa por act(): no host/solo aplica e repassa; no cliente pede ao host.
const PARTS = new Map(), CARS = new Map(), PLAYERS = new Map();
let NID = 1, ME = 'h', IS_HOST = true, money = 3000, tod = .33, shake = 0;
const CAR_COLORS = [0xc0392b, 0x2980b9, 0xecf0f1, 0x2c3e50, 0x27ae60, 0xf1c40f, 0x7f8c8d, 0x111111, 0xe67e22, 0x8e44ad, 0x6b4a2a, 0x16a085];

function newPart(kind, model, color, spec, cond) { const p = { id: 'p' + (NID++), kind, model, color, spec: JSON.parse(JSON.stringify(spec || {})), cond: cond == null ? 100 : cond, at: null }; PARTS.set(p.id, p); return p; }
function partName(p, full) {
  const s = p.spec; let n = t(p.kind);
  if (p.kind === 'motor') n += ' ' + s.n; else if (p.kind === 'cambio') n += ' ' + GB[s.gb].r.length + 'M'; else if (p.kind === 'roda') n += ' R' + Math.round(s.r * 48);
  else if (p.kind === 'bateria') n += ' ' + s.cap + 'Ah'; else if (p.kind === 'tanque' || p.kind === 'galao') n += ' ' + s.fuel.toFixed(0) + '/' + s.cap + 'L';
  if (full) n += ' · ' + (p.model === 'loja' ? t('shopNew') : t('from', MODELS[p.model].n)) + ' · ' + t('cond', Math.round(p.cond));
  return n;
}
function heldBy(pid) { const pl = PLAYERS.get(pid); return pl && pl.held ? PARTS.get(pl.held) : null; }

// ---------- posição/visual das peças ----------
function detachVis(p) {
  if (p.mesh) { p.mesh.parent && p.mesh.parent.remove(p.mesh); p.mesh = null; }
  if (!p.at) return;
  if (p.at.car) { const c = CARS.get(p.at.car); if (c) { if (c.slots[p.at.slot] === p.id) c.slots[p.at.slot] = null; if (c.vis) delete c.vis.slots[p.at.slot]; } }
  if (p.at.held) { const pl = PLAYERS.get(p.at.held); if (pl && pl.held === p.id) pl.held = null; }
}
function placePart(p, at) {
  detachVis(p); p.at = at;
  if (at.car) { const c = CARS.get(at.car); c.slots[at.slot] = p.id; mountPart(c, at.slot); }
  else if (at.g) groundMesh(p);
  else if (at.held) { const pl = PLAYERS.get(at.held); if (pl) pl.held = p.id; holdMesh(p, at.held); }
}
function groundMesh(p) {
  const F = MODELS[p.model] ? frame(MODELS[p.model]) : DEF_F(), inner = buildPart(p, F, null), piv = new T.Group(); piv.add(inner);
  if (p.kind === 'porta') inner.rotation.z = Math.PI / 2; if (p.kind === 'portamalas' && F.bed) inner.rotation.x = Math.PI / 2; if (p.kind === 'volante') inner.rotation.x = -Math.PI / 2;
  if (p.kind === 'roda') inner.rotation.z = Math.PI / 2;
  const g = p.at.g; piv.rotation.y = g[3] || 0; piv.position.set(g[0], 0, g[2]); S.add(piv); piv.updateMatrixWorld(true);
  const bb = new T.Box3().setFromObject(piv); piv.position.y = -bb.min.y + .01;
  piv.userData.mats = inner.userData.mats; piv.traverse(o => { o.userData.t = 'part'; o.userData.id = p.id; }); p.mesh = piv;
}

// ---------- ações ----------
function act(a) { a.pid = a.pid || ME; if (NET.mode === 'client') { netSend({ m: 'a', a }); return; } hostAct(a); }
function hostAct(a) { for (const x of resolveAct(a)) if (applyAct(x)) netBroadcast({ m: 'a', a: x }); }
// o host decide o que é aleatório (dano), e só depois todos aplicam igual
function resolveAct(a) {
  if (a.type === 'spawn') { a.id = 'p' + (NID++); return [a]; }
  if (a.type !== 'dmg') return [a];
  const C = CARS.get(a.car); if (!C) return [];
  const out = [], list = [];
  for (const s of a.slots) {
    const p = part(C, s); if (!p) continue; const k = s === 'engine' ? .3 : s === 'steer' ? .15 : 1;
    const nc = Math.max(0, Math.round(p.cond - a.d * k * (.6 + Math.random() * .8))); list.push([s, nc]);
    if (nc <= 0 && ['parachoque', 'farol', 'porta', 'capo', 'portamalas', 'aerofolio', 'escape'].includes(p.kind)) {
      const ps = slotPose(frame(MODELS[C.model]), s, p), c = Math.cos(C.h), sn = Math.sin(C.h), side = ps[0] + Math.sign(ps[0] || 1) * 1.2;
      out.push({ type: 'detach', car: C.id, slot: s, pos: [C.x + side * c - ps[2] * sn, 0, C.z + side * sn + ps[2] * c, Math.random() * 6] });
    }
  }
  return [{ type: 'conds', car: C.id, list }, ...out];
}
function applyAct(a) {
  const P = a.part ? PARTS.get(a.part) : null, C = a.car ? CARS.get(a.car) : null;
  switch (a.type) {
    case 'pick': if (!P || !P.at || !P.at.g || heldBy(a.pid)) return false; placePart(P, { held: a.pid }); sfxAt('clank', P); break;
    case 'drop': if (!P || !P.at || P.at.held !== a.pid) return false; placePart(P, { g: a.pos }); break;
    case 'install': if (!P || !P.at || P.at.held !== a.pid || !C || C.slots[a.slot] || SLOT[a.slot] !== P.kind || !modelSlots(MODELS[C.model]).includes(a.slot)) return false;
      placePart(P, { car: C.id, slot: a.slot }); sfx('ratchet', .6); break;
    case 'remove': { if (!C || !C.slots[a.slot] || heldBy(a.pid)) return false; const R = PARTS.get(C.slots[a.slot]); placePart(R, { held: a.pid }); sfx('ratchet', .6); afterRemove(C, a.slot); break; }
    case 'enter': { if (!C) return false; const k = a.seat === 'D' ? 'driver' : 'pass'; if (C[k] && C[k] !== a.pid) return false; if (!C.slots[a.seat === 'D' ? 'seatD' : 'seatP']) return false;
      leaveSeats(a.pid); C[k] = a.pid; setSeat(a.pid, C.id, a.seat); break; }
    case 'exit': if (!C) return false; if (C.driver === a.pid) { C.driver = null; C.vx = C.vz = 0; C.vf = 0; C.br = 0; if (a.st) for (const k of ['x', 'z', 'h', 'eng', 'gear', 'hb', 'lt']) { const v = a.st[k]; if (Number.isFinite(v) && Math.abs(v) < 1000) C[k] = v; } } if (C.pass === a.pid) C.pass = null; setSeat(a.pid, null); break;
    case 'spawn': { const np = { id: a.id, kind: a.kind, model: a.model || 'loja', color: a.color == null ? PRIMER : a.color, spec: JSON.parse(JSON.stringify(a.spec)), cond: a.cond == null ? 100 : a.cond, at: null };
      PARTS.set(np.id, np); NID = Math.max(NID, +a.id.slice(1) + 1); placePart(np, { g: a.pos }); break; }
    case 'del': if (!P || !P.at || P.at.held !== a.pid) return false; detachVis(P); PARTS.delete(P.id); break;
    case 'pset': if (!P) return false; if (a.cond != null) P.cond = a.cond; if (a.fuel != null) P.spec.fuel = a.fuel; if (a.charge != null) P.spec.charge = a.charge;
      if (a.cond != null && P.at) placePart(P, P.at); break;
    case 'conds': if (!C) return false; for (const [s, c] of a.list) { const p = part(C, s); if (p) { p.cond = c; mountPart(C, s); } } break;
    case 'detach': { if (!C || !C.slots[a.slot]) return false; const R = PARTS.get(C.slots[a.slot]); placePart(R, { g: a.pos }); if (C.driver === ME) toast(t('fell', t(R.kind))); afterRemove(C, a.slot); break; }
    case 'flip': if (!C) return false; C.flip = 0; C.flipDir = 0; break;
    case 'carset': if (!C) return false; for (const k of ['eng', 'lt', 'hb', 'gear']) if (a[k] != null) C[k] = a[k]; break;
    default: return false;
  }
  return true;
}
function afterRemove(C, slot) {
  if (slot === 'seatD' && C.driver) { const d = C.driver; C.driver = null; setSeat(d, null); }
  if (slot === 'seatP' && C.pass) { const d = C.pass; C.pass = null; setSeat(d, null); }
}
function leaveSeats(pid) { for (const c of CARS.values()) { if (c.driver === pid) c.driver = null; if (c.pass === pid) c.pass = null; } }
function setSeat(pid, carId, seat) { const pl = PLAYERS.get(pid); if (!pl) return; pl.car = carId; pl.seat = seat || null; if (pid === ME) onMySeat(carId, seat); }

// ---------- geração ----------
function spawnCar(model, x, z, h, color, broken) {
  const m = MODELS[model], c = { id: 'c' + (NID++), model, color, x, z, h, vx: 0, vz: 0, steer: 0, rpm: 0, gear: 0, hb: 1, lt: 0, eng: 0, flip: 0, driver: null, pass: null, slots: {} };
  CARS.set(c.id, c); const F = frame(m);
  for (const s of modelSlots(m)) {
    const kind = SLOT[s]; if (kind === 'aerofolio' && !m.spoiler) continue;
    const p = newPart(kind, model, color, originalSpec(m, kind), broken ? Math.round(rnd(25, 100)) : Math.round(rnd(72, 95)));
    if (kind === 'tanque') p.spec.fuel = broken ? (Math.random() < .4 ? 0 : rnd(2, p.spec.cap * .3)) : p.spec.cap * .6;
    if (kind === 'bateria' && broken && Math.random() < .25) p.spec.charge = 1;
    if (broken && Math.random() < (s === 'engine' ? .3 : s === 'seatD' ? .15 : .26)) {
      if (Math.random() < .55) { const side = Math.random() < .5 ? -1 : 1, lx = side * (m.W / 2 + rnd(1, 2.4)), lz = rnd(-m.L / 2, m.L / 2), cc = Math.cos(h), sn = Math.sin(h);
        p.at = { g: [x + lx * cc - lz * sn, 0, z + lx * sn + lz * cc, rnd(0, 6)] }; }
      else PARTS.delete(p.id);
      continue;
    }
    p.at = { car: c.id, slot: s }; c.slots[s] = p.id;
  }
  return c;
}
function genWorld() {
  for (const L of LOTS) {
    L.spots.forEach((sp, i) => { const mk = L.models[i]; spawnCar(mk, sp[0], sp[1], sp[2], Math.random() < .6 ? MODELS[mk].col : pick(CAR_COLORS), true); });
    for (let i = 0; i < 5; i++) { // peças soltas de outros carros
      const mk = pick(MODEL_KEYS), m = MODELS[mk], kinds = [...new Set(modelSlots(m).map(s => SLOT[s]))].filter(k => k !== 'aerofolio' || m.spoiler), k = pick(kinds), a = L.area;
      const p = newPart(k, mk, Math.random() < .5 ? m.col : pick(CAR_COLORS), originalSpec(m, k), Math.round(rnd(20, 90)));
      let x, z, ok = false; for (let n = 0; n < 20 && !ok; n++) { x = rnd(a[0], a[2]); z = rnd(Math.min(a[1], a[3]), Math.max(a[1], a[3])); ok = ![...CARS.values()].some(c => Math.hypot(c.x - x, c.z - z) < MODELS[c.model].L / 2 + 1); }
      p.at = { g: [x, 0, z, rnd(0, 6)] };
    }
  }
  const st = spawnCar('besouro', 14, 223, 0, MODELS.besouro.col, false); part(st, 'tank').spec.fuel = 25; part(st, 'battery').spec.charge = 35;
  [[20, 248], [-28, -228], [478, -125]].forEach(([x, z]) => { const p = newPart('galao', 'loja', null, { cap: 20, fuel: 0 }, 100); p.at = { g: [x, 0, z, 0] }; });
}
function buildAllVis() {
  for (const c of CARS.values()) buildCarVis(c);
  for (const p of PARTS.values()) { if (p.at && p.at.g) groundMesh(p); else if (p.at && p.at.held) placePart(p, p.at); }
}
function clearWorld() {
  for (const p of PARTS.values()) if (p.mesh && p.mesh.parent) p.mesh.parent.remove(p.mesh);
  for (const c of CARS.values()) if (c.vis) S.remove(c.vis.g);
  PARTS.clear(); CARS.clear();
}

// ---------- salvar / carregar ----------
function snapshot(forSave) {
  return {
    nid: NID, tod,
    parts: [...PARTS.values()].map(p => ({ id: p.id, kind: p.kind, model: p.model, color: p.color, spec: p.spec, cond: p.cond, at: forSave && p.at && p.at.held ? { g: dropPos(p.at.held) } : p.at })),
    cars: [...CARS.values()].map(c => ({ id: c.id, model: c.model, color: c.color, x: c.x, z: c.z, h: c.h, slots: c.slots, eng: forSave ? 0 : c.eng, gear: c.gear, hb: c.hb, lt: c.lt, flip: c.flip, driver: forSave ? null : c.driver, pass: forSave ? null : c.pass })),
  };
}
function dropPos(pid) { const pl = PLAYERS.get(pid) || me; return [pl.x + rnd(-.5, .5), 0, pl.z + rnd(-.5, .5), 0]; }
function loadSnapshot(sn) {
  clearWorld(); NID = sn.nid; tod = sn.tod;
  for (const q of sn.parts) PARTS.set(q.id, { ...q, spec: { ...q.spec }, at: q.at, mesh: null });
  for (const q of sn.cars) CARS.set(q.id, { vx: 0, vz: 0, steer: 0, rpm: 0, ...q, slots: { ...q.slots } });
  buildAllVis();
}
function saveGame() {
  if (!IS_HOST) { localStorage.setItem('estrada.me', JSON.stringify({ money })); return; }
  try { localStorage.setItem('estrada.world', JSON.stringify(snapshot(true))); localStorage.setItem('estrada.me', JSON.stringify({ money, x: me.x, z: me.z, best: bestLap })); } catch (e) { console.warn(e); }
}
