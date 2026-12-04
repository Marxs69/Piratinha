// Jogador local (a pé / no carro), avatares, câmera, inventário e interações.
const me = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, pitch: 0, car: null, seat: null, tp: false, ly: 0, lp: 0, moving: false, sel: 0, crouch: false, eh: 1.62 };
const K = {};
let cam, ray = new T.Raycaster(), target = null, hiMesh = null, bestLap = null, lapT = null, lapCP = 0, distAcc = 0, myName = '', myColor = 0;
let HOLD = null, LIDDRAG = null;

// ---------- avatares ----------
function buildAvatar(color, name) {
  const g = new T.Group(), sh = mat(color), sk = mat(0xe0b48a), pt = mat(0x2a3550);
  const L = [-1, 1].map(s => { const p = new T.Group(); p.position.set(s * .11, .85, 0); g.add(p); box(.16, .85, .18, pt, 0, -.42, 0, p); return p; });
  box(.42, .6, .24, sh, 0, 1.15, 0, g); const hd = box(.26, .28, .26, sk, 0, 1.62, 0, g); box(.27, .08, .27, mat(0x3a2a1a), 0, 1.75, 0, g);
  const A = [-1, 1].map(s => { const p = new T.Group(); p.position.set(s * .28, 1.42, 0); g.add(p); box(.12, .6, .14, sh, 0, -.28, 0, p); return p; });
  g.userData = { L, A, hd, ph: 0 }; return g;
}
// a frente do boneco é -z: pernas e braços giram para +x (para a frente) ao sentar
function animAvatar(av, moving, dt, seated, crouch) {
  const u = av.userData; u.ph += moving ? dt * (crouch ? 5 : 9) : 0; const s = moving ? Math.sin(u.ph) * (crouch ? .25 : .6) : 0;
  u.cr = (u.cr || 0) + ((crouch && !seated ? 1 : 0) - (u.cr || 0)) * Math.min(1, dt * 12); const k = u.cr;
  u.L[0].rotation.x = seated ? 1.45 : s + k * 1.25; u.L[1].rotation.x = seated ? 1.45 : -s + k * 1.25; u.A[0].rotation.x = seated ? .95 : -s + k * .5; u.A[1].rotation.x = seated ? .95 : s + k * .5;
  av.position.y -= k * .5;
}
function addPlayer(p) {
  const pl = { ...p, inv: Array(INV_N).fill(null), big: null, sel: p.sel || 0, av: buildAvatar(p.color) }; PLAYERS.set(p.id, pl); S.add(pl.av);
  if (p.id !== ME && p.id !== 'menu') makeTag(pl);
  pl.av.position.set(p.x, p.y || 0, p.z); if (p.car) { const c = CARS.get(p.car); if (c) c[p.seat === 'D' ? 'driver' : 'pass'] = p.id; }
  return pl;
}
function removePlayer(id) { const p = PLAYERS.get(id); if (!p) return; S.remove(p.av); dropTag(p); PLAYERS.delete(id); leaveSeats(id); }

// ---------- crachá dos outros jogadores: nome e distância; a 3 km ou mais sobe e ganha um laser para cima ----------
const TAG_NEAR = 1100;   // além disso o crachá e o laser são desenhados mais perto, na mesma direção e do mesmo tamanho na tela
function makeTag(pl) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 72; const tex = new T.CanvasTexture(c);
  const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, fog: false, sizeAttenuation: false, transparent: true })); sp.renderOrder = 10; sp.center.set(.5, 0);
  const beam = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: pl.color, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  beam.renderOrder = 9; beam.visible = false; S.add(sp, beam); pl.tag = { sp, beam, c, tex, txt: '' };
}
function dropTag(pl) { const g = pl.tag; if (!g) return; S.remove(g.sp, g.beam); g.tex.dispose(); g.sp.material.dispose(); g.beam.geometry.dispose(); g.beam.material.dispose(); pl.tag = null; }
const fmtDist = d => d < 1000 ? Math.round(d / (d < 100 ? 1 : 10)) * (d < 100 ? 1 : 10) + ' m' : (d / 1000).toFixed(1).replace('.', LANG === 'pt' ? ',' : '.') + ' km';
const TV = new T.Vector3();
function updTags() {
  const cp = cam.position;
  for (const p of PLAYERS.values()) {
    const g = p.tag; if (!g) continue; const a = p.av.position, d = Math.hypot(a.x - cp.x, a.z - cp.z);
    const txt = p.name + ' · ' + fmtDist(d);
    if (txt !== g.txt) { g.txt = txt; const x = g.c.getContext('2d'); x.clearRect(0, 0, 512, 72); x.font = 'bold 34px system-ui,sans-serif'; const w = Math.min(500, x.measureText(txt).width + 34);
      x.fillStyle = 'rgba(8,10,16,.62)'; x.beginPath(); x.roundRect ? x.roundRect(256 - w / 2, 8, w, 56, 14) : x.rect(256 - w / 2, 8, w, 56); x.fill();
      x.fillStyle = hexCol(p.color); x.fillRect(256 - w / 2 + 10, 28, 12, 16); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 256 + 8, 37); g.tex.needsUpdate = true; }
    const far = cl((d - 2600) / 400, 0, 1), up = 2.15 + far * Math.min(d * .04, 550), k = d > TAG_NEAR ? TAG_NEAR / d : 1;
    TV.set(a.x, a.y + up, a.z).sub(cp).multiplyScalar(k).add(cp); g.sp.position.copy(TV);
    const s = .095 + far * .02; g.sp.scale.set(s * 512 / 72 * .5, s * .5, 1);
    g.beam.visible = far > 0; if (far > 0) { const H = 600, w = Math.max(.8, d * .005); TV.set(a.x, H / 2, a.z).sub(cp).multiplyScalar(k).add(cp); g.beam.position.copy(TV); g.beam.scale.set(w * k, H * k, w * k); g.beam.material.opacity = .75 * far; }
  }
}

// ---------- teletransporte até outro jogador (barra lateral do Esc) ----------
let pendingTp = null;
function tpTo(pid) { if (pid === ME || !PLAYERS.has(pid)) return; if (me.car) { pendingTp = pid; exitCar(); } else doTp(pid); lockPointer(); }
function doTp(pid) {
  const p = PLAYERS.get(pid); if (!p) return; const c = p.car && CARS.get(p.car); let x, z, yaw;
  if (c) { const F = frame(MODELS[c.model]), lx = -(F.W / 2 + 1.2), lz = F.seatZ, cc = Math.cos(c.h), sn = Math.sin(c.h); x = c.x + lx * cc - lz * sn; z = c.z + lx * sn + lz * cc; yaw = c.h; }
  else { const [px, pz] = plPos(p), py = p.yaw || 0; x = px - Math.sin(py) * 1.6; z = pz + Math.cos(py) * 1.6; yaw = py; }
  me.x = cl(x, -MAP_HW, MAP_HW); me.z = z; me.y = 0; me.vy = 0; me.yaw = yaw; me.pitch = 0; fade(); toast(t('tpDone', p.name)); sfx('door', .3);
}
// item ativo na mão
function holdMesh(p, pid) {
  const F = MODELS[p.model] ? frame(MODELS[p.model]) : DEF_F(), m = buildPart(p, F, null), g = new T.Group(); g.add(m);
  const bb = new T.Box3().setFromObject(m), sz = bb.getSize(new T.Vector3()), k = Math.min(.7, .5 / Math.max(sz.x, sz.y, sz.z)), c = bb.getCenter(new T.Vector3());
  m.position.sub(c); g.scale.setScalar(pid === ME ? k : Math.min(1, k * 1.6)); g.userData.mats = m.userData.mats; p.mesh = g;
  if (pid === ME) { g.position.set(.32, -.3, -.7); cam.add(g); }
  else { const pl = PLAYERS.get(pid); if (pl) { g.position.set(0, 1.1, -.45); pl.av.add(g); } }
}
function selectSlot(i) { if (LIDDRAG) return; me.sel = i; const pl = plOf(ME); if (pl) { pl.sel = i; refreshHand(ME); } sfx('click', .2); }

// ---------- assentos ----------
function onMySeat(carId, seat) {
  me.crouch = false; me.car = carId; me.seat = seat; me.ly = 0; me.lp = -.05;
  if (!carId) { const c = lastCar && CARS.get(lastCar); if (c) { const F = frame(MODELS[c.model]), lx = (seat === 'P' || lastSeat === 'P' ? 1 : -1) * (F.W / 2 + .7), lz = F.seatZ, cc = Math.cos(c.h), sn = Math.sin(c.h); me.x = c.x + lx * cc - lz * sn; me.z = c.z + lx * sn + lz * cc; me.yaw = c.h; } me.y = 0; }
  lastCar = carId || lastCar; lastSeat = seat || lastSeat; sfx('door', .5);
}
let lastCar = null, lastSeat = null;
function seatWorld(c, seat) { const F = frame(MODELS[c.model]), e = seat === 'P' ? F.eyeP : F.eye; c.vis.body.updateMatrixWorld(true); return c.vis.body.localToWorld(new T.Vector3(e[0], e[1], e[2])); }

// ---------- a pé ----------
function walk(dt) {
  const held = heldBy(ME), sp = (me.crouch ? 1.8 : K.ShiftLeft || K.ShiftRight ? 9.5 : 3.9) * (held ? KIND_W[held.kind] || 1 : 1);
  const f = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0), r = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0), l = Math.hypot(f, r) || 1;
  const vx = (Math.sin(me.yaw) * f + Math.cos(me.yaw) * r) / l * sp, vz = (-Math.cos(me.yaw) * f + Math.sin(me.yaw) * r) / l * sp;
  me.x += vx * dt; me.z += vz * dt; me.moving = !!(f || r);
  if (K.Space && me.y <= 0 && !me.car) { if (me.crouch) me.crouch = false; else me.vy = 5.6; K.Space = 0; } me.vy -= 13 * dt; me.y = Math.max(0, me.y + me.vy * dt); if (me.y === 0) me.vy = Math.max(0, me.vy);
  const R = .32;
  for (const arr of colsNear(me.z)) for (const c of arr) { if (Math.abs(c.x - me.x) > c.hw + 1 || Math.abs(c.z - me.z) > c.hl + 1) continue; const px = cl(me.x, c.x - c.hw, c.x + c.hw), pz = cl(me.z, c.z - c.hl, c.z + c.hl), dx = me.x - px, dz = me.z - pz, d = Math.hypot(dx, dz); if (d < R && d > 1e-5) { me.x = px + dx / d * R; me.z = pz + dz / d * R; } }
  for (const c of CARS.values()) {
    const m = MODELS[c.model]; if (Math.abs(c.x - me.x) > m.L || Math.abs(c.z - me.z) > m.L) continue;
    if (me.y > m.rh + m.H + m.ch) continue;
    const dx = me.x - c.x, dz = me.z - c.z, rx = Math.cos(c.h), rz = Math.sin(c.h), fx = Math.sin(c.h), fz = -Math.cos(c.h);
    const lr = dx * rx + dz * rz, lf = dx * fx + dz * fz, hw = m.W / 2 + R, hl = m.L / 2 + R;
    if (Math.abs(lr) < hw && Math.abs(lf) < hl) { const ox = hw - Math.abs(lr), oz = hl - Math.abs(lf); if (ox < oz) { const s = Math.sign(lr) || 1; me.x += rx * ox * s; me.z += rz * ox * s; } else { const s = Math.sign(lf) || 1; me.x += fx * oz * s; me.z += fz * oz * s; } }
  }
  for (const o of TRAF) {
    const dx = me.x - o.x, dz = me.z - o.z, hw = o.hw + R, hl = o.hl + R;
    if (Math.abs(dx) < hw && Math.abs(dz) < hl) { const s = Math.sign(dx) || 1; me.x = o.x + s * hw; if (o.v > 4) { me.vy = 3.5; me.x += s * 1.5; shake = .8; sfx('crash', .6); } }
  }
}

// ---------- mira ----------
function nearList() {
  const L = [];
  for (const c of CARS.values()) if (c.vis && Math.abs(c.x - me.x) < 10 && Math.abs(c.z - me.z) < 10) L.push(c.vis.g);
  for (const p of PARTS.values()) if (p.at && p.at.g && p.mesh && Math.abs(p.at.g[0] - me.x) < 6 && Math.abs(p.at.g[2] - me.z) < 6) L.push(p.mesh);
  for (const o of interNear(me.z)) { const w = o.getWorldPosition(new T.Vector3()); if (Math.abs(w.x - me.x) < 8 && Math.abs(w.z - me.z) < 8) L.push(o); }
  return L;
}
const installable = p => p && !ITEMS[p.kind];
function findTarget() {
  ray.setFromCamera({ x: 0, y: 0 }, cam);
  if (me.car) {
    const c = CARS.get(me.car); if (!c || c.driver !== ME) return null; ray.far = 1.7;
    const objs = Object.values(c.vis.ctl); ['steer', 'shifter'].forEach(s => c.vis.slots[s] && objs.push(c.vis.slots[s]));
    const h = ray.intersectObjects(objs, true)[0]; if (!h) return null; const u = h.object.userData;
    return u.t === 'ctl' ? { t: 'ctl', c: u.c, car: c } : { t: 'ctl', c: u.slot === 'shifter' ? 'gear' : 'horn', car: c };
  }
  ray.far = 3.2; const hits = ray.intersectObjects(nearList(), true), held = heldBy(ME);
  for (const h of hits) {
    if (h.object.material === GLASS) continue;   // alcança o interior pela janela
    const u = h.object.userData; if (!u || !u.t || u.t === 'ctl' || u.t === 'ghostv') continue;
    if ((u.t === 'car' || u.t === 'slot') && installable(held)) { const g = nearestSlot(CARS.get(u.car), held, h.point); if (g) return g; }
    if (u.t === 'car') return { t: 'car', car: CARS.get(u.car), pt: h.point };
    if (u.t === 'slot') { const c = CARS.get(u.car); return { t: 'slot', car: c, slot: u.slot, p: part(c, u.slot) }; }
    if (u.t === 'part') return { t: 'part', p: PARTS.get(u.id) };
    return { t: u.t, u };
  }
  return null;
}
function nearestSlot(c, held, pt) {
  if (!c) return null; const m = MODELS[c.model], F = frame(m), open = bayOpen(c); let best = null, bd = 1.5;
  for (const s of modelSlots(m, c)) {
    if (SLOT[s] !== held.kind || c.slots[s] || (!open && BAY.includes(s))) continue; const ps = slotPose(F, s, held);
    const w = (WHEEL_SLOTS.includes(s) ? c.vis.g : c.vis.body).localToWorld(new T.Vector3(ps[0], ps[1] + .15, ps[2])), d = w.distanceTo(pt);
    if (d < bd) { bd = d; best = { t: 'ghost', car: c, slot: s }; }
  }
  return best;
}
// fantasmas verdes mostrando onde a peça ativa encaixa
function updGhosts() {
  const held = heldBy(ME), key = installable(held) && !me.car ? held.id : '';
  for (const c of CARS.values()) {
    if (!c.vis) continue; const near = key && Math.abs(c.x - me.x) < 9 && Math.abs(c.z - me.z) < 9, open = near && bayOpen(c);
    for (const s in c.vis.ghosts) { const g = c.vis.ghosts[s]; if (!near || g.userData.k !== key || c.slots[s] || (!open && BAY.includes(s))) { g.parent && g.parent.remove(g); delete c.vis.ghosts[s]; } }
    if (!near) continue; const m = MODELS[c.model];
    for (const s of modelSlots(m, c)) { if (SLOT[s] !== held.kind || c.slots[s] || c.vis.ghosts[s] || (!open && BAY.includes(s))) continue;
      const gm = buildPart(held, c.vis.F, s), ps = slotPose(c.vis.F, s, held); gm.traverse(o => { if (o.material) o.material = GHOST; o.userData = { t: 'ghostv' }; o.raycast = () => { }; });
      gm.position.set(ps[0], ps[1], ps[2]); gm.rotation.y += ps[3]; gm.userData.k = key; (WHEEL_SLOTS.includes(s) ? c.vis.g : c.vis.body).add(gm); c.vis.ghosts[s] = gm; }
  }
}
function highlight(mesh) {
  if (hiMesh === mesh) return; if (hiMesh && hiMesh.userData.mats) hiMesh.userData.mats.forEach(m => m.emissive && m.emissive.setHex(0));
  hiMesh = mesh; if (mesh && mesh.userData.mats) mesh.userData.mats.forEach(m => m.emissive && m.emissive.setHex(0x3a3a10));
}

// ---------- ações (M1 clicar/segurar, F interagir, M2 largar) ----------
const bad = txt => ({ txt, bad: 1 });
function enterAct(c) {
  const pl = plOf(ME); if (pl.big) return bad(t('handsFull'));
  if (!c.driver) return c.slots.seatD ? { txt: t('aEnter', MODELS[c.model].n), fn: () => act({ type: 'enter', car: c.id, seat: 'D' }) } : bad(t('noSeat'));
  return c.slots.seatP && !c.pass ? { txt: t('aEnterP'), fn: () => act({ type: 'enter', car: c.id, seat: 'P' }) } : bad(t('seatTaken'));
}
// transferência de líquido segurando o botão
function pourAct(from, to, txt) {
  return { txt, hold: (dt, H) => {
    const ff = fluidOf(from), tf = fluidOf(to); if (!ff || !tf) return false;
    if (ff.amt <= .01) { toast(t('empty')); return false; } if (tf.amt >= tf.cap - .01) { toast(t('full')); return false; }
    const rate = from.kind === 'lata' || to.kind === 'lata' || from.kind === 'motor' || to.kind === 'motor' ? 1 : 4;
    H.acc = (H.acc || 0) + rate * dt; H.prog = tf.amt / tf.cap;
    if (H.acc >= .25) { act({ type: 'xfer', from: from.id, to: to.id, amt: H.acc }); H.acc = 0; sfx('pour', .25); } return true; } };
}
function timedAct(txt, dur, fn) { return { txt, hold: (dt, H) => { H.prog = (H.prog || 0) + dt / dur; if (H.prog >= 1) { fn(); return false; } return true; } }; }
// enche a partir de bomba/torneira; cobra por litro
function fillAct(txt, to, ft, price) {
  return { txt, hold: (dt, H) => {
    const f = fluidOf(to); if (!f) return false; if (f.amt >= f.cap - .01) { toast(t('full')); return false; }
    if (price && money < price * .5) { toast(t('noMoney')); return false; }
    H.acc = (H.acc || 0) + 5 * dt; H.prog = f.amt / f.cap;
    if (H.acc >= .5) { const amt = Math.min(H.acc, f.cap - f.amt); money -= amt * price; act({ type: 'fill', part: to.id, ft, amt }); H.acc = 0; sfx('pour', .25); } return true; } };
}
function chargeAct(txt, b) {
  return { txt, hold: (dt, H) => {
    if (b.spec.charge >= b.spec.cap - .1) { toast(t('charged')); return false; } if (money < 1) { toast(t('noMoney')); return false; }
    H.acc = (H.acc || 0) + 6 * dt; H.prog = b.spec.charge / b.spec.cap;
    if (H.acc >= 1) { money -= H.acc * .5; act({ type: 'charge', part: b.id, amt: H.acc }); H.acc = 0; } return true; } };
}
function repairAct(c) {
  return { txt: t('aRepair', Math.round(c.hp == null ? 100 : c.hp)), hold: (dt, H) => {
    if ((c.hp == null ? 100 : c.hp) >= 100) { toast(t('repaired')); return false; }
    H.acc = (H.acc || 0) + 5 * dt; H.prog = (c.hp || 0) / 100;
    if (H.acc >= 1) { act({ type: 'repair', car: c.id, amt: H.acc }); H.acc = 0; sfx('ratchet', .3); } return true; } };
}
const nearestCar = (x, z, r) => { let b = null, bd = r; for (const c of CARS.values()) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; b = c; } } return b; };
function actionsFor(tg) {
  const a = heldBy(ME), pl = plOf(ME), A = {}, cont = a && CONTAINERS[a.kind];
  if (a) A.m2 = { txt: t('aDrop'), fn: dropHeld };
  if (!tg || !pl) return A;
  switch (tg.t) {
    case 'part': {
      const fp = fluidOf(tg.p);
      if (cont && fp && tg.p !== a) { A.m1 = pourAct(a, tg.p, t('aPour', partName(tg.p))); A.f = pourAct(tg.p, a, t('aCollect', partName(tg.p))); break; }
      A.m1 = slotFor(pl, tg.p, me.sel) == null ? bad(BIG[tg.p.kind] ? t('handsFull') : t('invFull')) : { txt: t('aPick', partName(tg.p, true)), fn: () => act({ type: 'pick', part: tg.p.id, i: me.sel }) };
      break;
    }
    case 'slot': {
      const c = tg.car, p = tg.p, fp = fluidOf(p); A.f = enterAct(c);
      if (!p) break;
      if (cont && fp) { A.m1 = pourAct(a, p, t('aPour', partName(p))); A.f = pourAct(p, a, t('aCollect', partName(p))); break; }
      if (a && a.kind === 'chave') { A.m1 = repairAct(c); break; }
      if ((tg.slot === 'seatD' && c.driver) || (tg.slot === 'seatP' && c.pass)) { A.m1 = bad(t('seatTaken')); break; }
      if (tg.slot === 'engine' && MOBO_SLOTS.some(s => c.slots[s])) { A.m1 = bad(t('moboFirst')); break; }
      if (slotFor(pl, p, me.sel) == null) { A.m1 = bad(BIG[p.kind] ? t('handsFull') : t('invFull')); break; }
      if (tg.slot === 'hood' || tg.slot === 'doorL' || tg.slot === 'doorR' || (tg.slot === 'trunk' && !frame(MODELS[c.model]).bed)) A.m1 = { txt: t('aLid', partName(p)), lid: 1 };
      else A.m1 = { txt: t('aRemove', partName(p, true)), fn: () => act({ type: 'remove', car: c.id, slot: tg.slot, i: me.sel }) };
      break;
    }
    case 'ghost': A.m1 = { txt: t('aInstall', partName(a) + ' → ' + t('s_' + tg.slot)), fn: () => act({ type: 'install', part: a.id, car: tg.car.id, slot: tg.slot }) }; A.f = enterAct(tg.car); break;
    case 'car': {
      const c = tg.car;
      if (c.flip) { A.m1 = timedAct(t('aFlip'), 1.4, () => act({ type: 'flip', car: c.id })); break; }
      if (a && a.kind === 'chave') A.m1 = (c.hp == null ? 100 : c.hp) < 100 ? repairAct(c) : bad(t('repaired'));
      else if (cont) {
        const f = a.spec.fl, tp = f.amt > .05 ? carFluidTarget(c, f.ft) : null;
        if (f.amt > .05) A.m1 = !tp ? bad(t(f.ft === 'oleo' ? 'noEngine' : f.ft === 'agua' ? 'noRadiator' : 'noTank')) : (f.ft === 'oleo' || f.ft === 'agua') && !bayOpen(c) ? bad(t('openHood')) : pourAct(a, tp, t('aPour', partName(tp)));
        const tk = part(c, 'tank'); if (tk) A.f = pourAct(tk, a, t('aSiphon'));
      }
      A.f = A.f || enterAct(c); break;
    }
    case 'pump': { const ft = tg.u.ft, pr = FLUID_PRICE[ft], c = nearestCar(me.x, me.z, 9), tk = c && part(c, 'tank');
      A.m1 = cont ? fillAct(t('aFillCan', t('f_' + ft), pr), a, ft, pr) : tk ? fillAct(t('aFillCar', t('f_' + ft), pr), tk, ft, pr) : bad(t('noCarNear')); break; }
    case 'tap': A.m1 = cont ? fillAct(t('aTap'), a, 'agua', 0) : bad(t('needCan')); break;
    case 'charger': { const b = a && a.kind === 'bateria' ? a : (() => { const c = nearestCar(me.x, me.z, 9); return c && part(c, 'battery'); })();
      A.m1 = b ? chargeAct(t('aCharge', partName(b)), b) : bad(t('noBatNear')); break; }
    case 'shop': A.m1 = A.f = { txt: t('aShop'), fn: () => openShop(tg.u.f, tg.u.d) }; break;
    case 'sell': if (a) A.f = { txt: t('aSell', sellPrice(a)), fn: () => { const v = sellPrice(a); money += v; act({ type: 'del', part: a.id }); toast(t('sold', v)); sfx('cash', .6); } }; else A.f = bad(t('sellHint')); break;
    case 'paint': A.m1 = A.f = { txt: t('aPaint'), fn: () => { const c = nearestCar(me.x, me.z, 14); c ? openPaint(c) : toast(t('noCarNear')); } }; break;
    case 'hotel': A.f = { txt: t('aHotel'), fn: () => { if (!IS_HOST) return toast(t('onlyHost')); tod = .29; netBroadcast({ m: 'tod', tod }); saveGame(); fade(); toast(t('morning')); } }; break;
    case 'pc': A.m1 = A.f = { txt: t('aPc', money$(CAR_PRICE)), fn: () => { if (money < CAR_PRICE) return toast(t('noMoney')); money -= CAR_PRICE; act({ type: 'buycar' }); toast(t('carBought')); sfx('cash', .6); } }; break;
    case 'food': A.f = { txt: t('aFood'), fn: () => { if (money < 15) return toast(t('noMoney')); money -= 15; toast(t('snack')); } }; break;
    case 'ctl': A.m1 = { txt: t('ctl_' + tg.c), fn: () => carCtl(tg.car, tg.c) }; if (tg.c === 'gear') A.m2 = { txt: '', fn: () => carCtl(tg.car, 'gear', true) }; break;
  }
  return A;
}
function dropHeld() { const h = heldBy(ME); if (!h) return; act({ type: 'drop', part: h.id, pos: [me.x + Math.sin(me.yaw) * 1.1, 0, me.z - Math.cos(me.yaw) * 1.1, me.yaw] }); }
// começa uma ação (botão 'm1' ou 'f'); as de segurar continuam no laço
function startAction(key) {
  const A = actionsFor(target)[key]; if (!A) return;
  if (A.bad) { toast(A.txt); return; }
  if (A.lid) { const c = target.car; LIDDRAG = { car: c, slot: target.slot, acc: 0, moved: false, a0: (c.lids && c.lids[target.slot]) || 0 }; return; }
  if (A.hold) { HOLD = { key, tg: target, A, prog: 0, acc: 0 }; return; }
  A.fn && A.fn();
}
function sameTarget(a, b) { return a && b && a.t === b.t && a.car === b.car && a.slot === b.slot && a.p === b.p && (a.u ? b.u && a.u.t === b.u.t : true); }
function holdStep(dt, down) {
  if (!HOLD) return; if (!down[HOLD.key] || !sameTarget(HOLD.tg, target)) { HOLD = null; return; }
  if (HOLD.A.hold(dt, HOLD) === false) HOLD = null;
}
function lidMove(dy) {
  const L = LIDDRAG; L.acc += dy; if (Math.abs(L.acc) > 10) L.moved = true;
  if (L.moved) { const c = L.car; c.lids = c.lids || {}; c.lids[L.slot] = cl(L.a0 + L.acc * .007, 0, 1.25); }
}
function lidEnd() {
  const L = LIDDRAG; LIDDRAG = null; if (!L) return;
  if (L.moved) { act({ type: 'lid', car: L.car.id, slot: L.slot, ang: L.car.lids[L.slot] }); sfx('door', .3); }
  else act({ type: 'remove', car: L.car.id, slot: L.slot, i: me.sel });
}

// ---------- controles do carro ----------
function carCtl(c, what, alt) {
  if (!c || c.driver !== ME) return;
  const s = carStats(c);
  if (what === 'key') { if (c.eng) { c.eng = 0; sfx('click', .5); } else if (!cranking) { cranking = .9; sfx('crank', .6); } }
  else if (what === 'hb') { c.hb = c.hb ? 0 : 1; sfx('click', .5); }
  else if (what === 'lights') { c.lt = ((c.lt || 0) + 1) % 3; sfx('click', .4); }
  else if (what === 'horn') horn();
  else if (what === 'gear') {
    if (!s.gb) return toast(t('noGearbox')); if (!s.shifter) return toast(t('noShifter'));
    const n = s.gb.r.length, vf = c.vf || 0; let g = c.gear + (alt ? -1 : 1);
    g = cl(g, s.gb.noR ? 0 : -1, n); if (g === -1 && vf > 2) { toast(t('grind')); sfx('grind', .6); return; } c.gear = g; sfx('click', .35);
  }
}
let cranking = 0, hornCD = 0;
function horn() { const c = me.car && CARS.get(me.car); if (!c || hornCD > 0 || !part(c, 'battery') || part(c, 'battery').spec.charge < 1) return; hornCD = .5; hornAt(c.id); if (NET.mode === 'client') netSend({ m: 'horn', id: c.id }); else netBroadcast({ m: 'horn', id: c.id }); }

function drive(dt) {
  const c = CARS.get(me.car); if (!c) return;
  if (cranking > 0) { cranking -= dt; const b = part(c, 'battery'); if (b) b.spec.charge = Math.max(0, b.spec.charge - 3 * dt);
    if (cranking <= 0) { cranking = 0; if (tryStart(c)) { c.eng = 1; toast(t('started')); sfx('start', .7); } } }
  const inp = { th: K.KeyW || K.ArrowUp ? 1 : 0, br: K.KeyS || K.ArrowDown ? 1 : 0, st: ((K.KeyD || K.ArrowRight) ? 1 : 0) - ((K.KeyA || K.ArrowLeft) ? 1 : 0), boost: K.ShiftLeft || K.ShiftRight, hb: 0 };
  if (!part(c, 'steer') && inp.st && Math.random() < dt) toast(t('noWheel'));
  const x0 = c.x, z0 = c.z; stepCar(c, inp, dt); collideCar(c, dt); hitAnimals(c);
  const d = Math.hypot(c.x - x0, c.z - z0); if (onRoad(c.x, c.z) && c.eng) { distAcc += d; if (distAcc > 25) { money += 1; distAcc -= 25; } }
  infractions(c, dt); lapCheck(c);
}
// radar (paga por velocidade acima de 80, uma vez por radar até se afastar), raspão no trânsito e contramão
const radarUsed = new Set(), nearCD = new Map(); let wrongAcc = 0, wrongMsgT = 0;
function infractions(c, dt) {
  const kmh = Math.abs(c.vf || 0) * 3.6, m = MODELS[c.model];
  for (const rd of radarsNear(c.z)) {
    const d = Math.abs(c.z - rd.z); if (d > 250) { radarUsed.delete(rd.id); continue; }
    if (d < 4 && Math.abs(c.x) < 10 && !radarUsed.has(rd.id) && kmh > 80 && radarOn(rd)) { radarUsed.add(rd.id); const pay = Math.round((kmh - 80) * 1.5 + 20); money += pay; flash(); toast(t('radar', kmh | 0, pay)); sfx('flash', .6); }
  }
  for (const [k, v] of nearCD) if (v < performance.now()) nearCD.delete(k);
  if (kmh > 80) for (const o of TRAF) {
    if (Math.abs(o.z - c.z) > o.hl + 1.5 || nearCD.has(o.i)) continue; const gap = Math.abs(o.x - c.x) - o.hw - m.W / 2;
    if (gap > .05 && gap < 1.2) { nearCD.set(o.i, performance.now() + 5000); money += 25; toast(t('nearMiss', 25)); sfx('cash', .3); }
  }
  const wrong = (c.vz < -8 && c.x < -.5 && c.x > -ROAD_HW) || (c.vz > 8 && c.x > .5 && c.x < ROAD_HW);
  wrongMsgT -= dt; if (wrong) { wrongAcc += Math.abs(c.vz) * dt; if (wrongAcc > 40) { wrongAcc -= 40; money += 4; if (wrongMsgT <= 0) { wrongMsgT = 8; toast(t('wrongWay')); } } }
}
function lapCheck(c) {
  const TR = chunkInfo(chunkOf(c.z)).track; if (!TR) return;
  const near = (p, r) => Math.hypot(c.x - p[0], c.z - p[1]) < r;
  if (near(TR.start, 9)) {
    if (lapT != null && lapCP >= 3) { const lt = (performance.now() - lapT) / 1000; let msg = t('lap', fmtT(lt));
      if (bestLap == null || lt < bestLap) { const rw = Math.round(cl(200 - lt, 40, 400)); if (bestLap != null) { money += rw; msg += ' · ' + t('newBest', rw); } bestLap = lt; }
      toast(msg); lapT = performance.now(); lapCP = 0; if (NET.mode !== 'solo') sayChat('🏁 ' + fmtT(lt)); }
    else if (lapT == null || lapCP === 0) { if (lapT == null) toast(t('lapStart')); lapT = performance.now(); lapCP = 0; }
  }
  if (lapT != null && lapCP < 3 && near(TR.cps[lapCP], 18)) lapCP++;
}
const fmtT = s => Math.floor(s / 60) + ':' + (s % 60).toFixed(2).padStart(5, '0');

// ---------- câmera ----------
function updCamera(dt) {
  const hm = heldBy(ME); if (hm && hm.mesh) hm.mesh.visible = !me.car && !me.tp;
  shake *= Math.exp(-dt * 5); const sx = rnd(-1, 1) * shake * .05, sy = rnd(-1, 1) * shake * .05;
  if (me.car) {
    const c = CARS.get(me.car); if (!c) return;
    if (me.tp) { const yaw = c.h + me.ly, D = 4 + MODELS[c.model].L * .8, p = .25 + me.lp * -.6; cam.position.set(c.x - Math.sin(yaw) * D * Math.cos(p) + sx, 1.2 + D * Math.sin(p) + MODELS[c.model].H, c.z + Math.cos(yaw) * D * Math.cos(p)); cam.lookAt(c.x, 1.2, c.z); }
    else { const w = seatWorld(c, me.seat); cam.position.set(w.x + sx, w.y + sy, w.z); cam.rotation.set(me.lp, -(c.h + me.ly), 0, 'YXZ'); }
    return;
  }
  me.eh += ((me.crouch ? 1.02 : 1.62) - me.eh) * Math.min(1, dt * 12); const ey = me.y + me.eh;
  if (me.tp) { const D = 3.2; cam.position.set(me.x - Math.sin(me.yaw) * D * Math.cos(me.pitch), ey + .3 - Math.sin(me.pitch) * D, me.z + Math.cos(me.yaw) * D * Math.cos(me.pitch)); cam.rotation.set(me.pitch, -me.yaw, 0, 'YXZ'); }
  else { cam.position.set(me.x + sx, ey + sy, me.z); cam.rotation.set(me.pitch, -me.yaw, 0, 'YXZ'); }
}
// avatares (o meu só aparece em 3ª pessoa)
function updAvatars(dt) {
  for (const p of PLAYERS.values()) {
    const mine = p.id === ME;
    if (mine) { p.x = me.x; p.y = me.y; p.z = me.z; p.yaw = me.yaw; p.car = me.car; p.seat = me.seat; p.mv = me.moving; p.cr = me.crouch; }
    else if (p.tx != null) { const k = Math.min(1, dt * 12); p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.z += (p.tz - p.z) * k; p.yaw += Math.atan2(Math.sin(p.tyaw - p.yaw), Math.cos(p.tyaw - p.yaw)) * k; }
    const c = p.car && CARS.get(p.car);
    if (c && c.vis) { const w = seatWorld(c, p.seat), bx = -Math.sin(c.h) * .12, bz = Math.cos(c.h) * .12; p.av.position.set(w.x + bx, w.y - 1.62, w.z + bz); p.av.rotation.set(0, -c.h, 0); animAvatar(p.av, 0, dt, 1); p.av.visible = !mine || me.tp; }
    else { p.av.position.set(p.x, p.y, p.z); p.av.rotation.set(0, -p.yaw, 0); animAvatar(p.av, p.mv, dt, 0, p.cr); p.av.visible = !mine || me.tp; }
  }
}
