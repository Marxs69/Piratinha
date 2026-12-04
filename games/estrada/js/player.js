// Jogador local (a pé / no carro), avatares, câmera e interações.
const me = { x: SPAWN.x, y: 0, z: SPAWN.z, vy: 0, yaw: Math.PI / 2, pitch: 0, car: null, seat: null, tp: false, ly: 0, lp: 0, moving: false };
const K = {}, MB = {};
let cam, ray = new T.Raycaster(), target = null, holdT = 0, holdKey = null, hiMesh = null, bestLap = null, lapT = null, lapCP = 0, distAcc = 0, myName = '', myColor = 0;

// ---------- avatares ----------
function buildAvatar(color, name) {
  const g = new T.Group(), sh = mat(color), sk = mat(0xe0b48a), pt = mat(0x2a3550);
  const L = [-1, 1].map(s => { const p = new T.Group(); p.position.set(s * .11, .85, 0); g.add(p); box(.16, .85, .18, pt, 0, -.42, 0, p); return p; });
  box(.42, .6, .24, sh, 0, 1.15, 0, g); const hd = box(.26, .28, .26, sk, 0, 1.62, 0, g); box(.27, .08, .27, mat(0x3a2a1a), 0, 1.75, 0, g);
  const A = [-1, 1].map(s => { const p = new T.Group(); p.position.set(s * .28, 1.42, 0); g.add(p); box(.12, .6, .14, sh, 0, -.28, 0, p); return p; });
  if (name) { const c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d'); x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, 0, 256, 48); x.fillStyle = '#fff'; x.font = 'bold 28px sans-serif'; x.textAlign = 'center'; x.fillText(name, 128, 34);
    const sp = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false })); sp.scale.set(1.2, .22, 1); sp.position.y = 2.1; g.add(sp); }
  g.userData = { L, A, hd, ph: 0 }; return g;
}
function animAvatar(av, moving, dt, seated) {
  const u = av.userData; u.ph += moving ? dt * 9 : 0; const s = moving ? Math.sin(u.ph) * .6 : 0;
  u.L[0].rotation.x = seated ? -1.4 : s; u.L[1].rotation.x = seated ? -1.4 : -s; u.A[0].rotation.x = seated ? -.9 : -s; u.A[1].rotation.x = seated ? -.9 : s;
}
function addPlayer(p) {
  const pl = { ...p, held: null, av: buildAvatar(p.color, p.id === ME ? null : p.name) }; PLAYERS.set(p.id, pl); S.add(pl.av);
  pl.av.position.set(p.x, p.y || 0, p.z); if (p.car) { const c = CARS.get(p.car); if (c) c[p.seat === 'D' ? 'driver' : 'pass'] = p.id; }
  return pl;
}
function removePlayer(id) { const p = PLAYERS.get(id); if (!p) return; S.remove(p.av); PLAYERS.delete(id); leaveSeats(id); }
// peça na mão
function holdMesh(p, pid) {
  const F = MODELS[p.model] ? frame(MODELS[p.model]) : DEF_F(), m = buildPart(p, F, null), g = new T.Group(); g.add(m);
  const bb = new T.Box3().setFromObject(m), sz = bb.getSize(new T.Vector3()), k = Math.min(1, .55 / Math.max(sz.x, sz.y, sz.z)), c = bb.getCenter(new T.Vector3());
  m.position.sub(c); g.scale.setScalar(pid === ME ? k : Math.min(1, k * 1.6)); g.userData.mats = m.userData.mats; p.mesh = g;
  if (pid === ME) { g.position.set(.32, -.3, -.7); cam.add(g); }
  else { const pl = PLAYERS.get(pid); if (pl) { g.position.set(0, 1.1, -.45); pl.av.add(g); } }
}

// ---------- assentos ----------
function onMySeat(carId, seat) {
  me.car = carId; me.seat = seat; me.ly = 0; me.lp = -.05;
  if (!carId) { const c = lastCar && CARS.get(lastCar); if (c) { const F = frame(MODELS[c.model]), lx = (seat === 'P' || lastSeat === 'P' ? 1 : -1) * (F.W / 2 + .7), lz = F.seatZ, cc = Math.cos(c.h), sn = Math.sin(c.h); me.x = c.x + lx * cc - lz * sn; me.z = c.z + lx * sn + lz * cc; me.yaw = c.h; } me.y = 0; }
  lastCar = carId || lastCar; lastSeat = seat || lastSeat; sfx('door', .5);
}
let lastCar = null, lastSeat = null;
function seatWorld(c, seat) { const F = frame(MODELS[c.model]), e = seat === 'P' ? F.eyeP : F.eye; c.vis.body.updateMatrixWorld(true); return c.vis.body.localToWorld(new T.Vector3(e[0], e[1], e[2])); }

// ---------- a pé ----------
function walk(dt) {
  const held = heldBy(ME), sp = (K.ShiftLeft || K.ShiftRight ? 6.8 : 3.9) * (held ? KIND_W[held.kind] || 1 : 1);
  const f = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0), r = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0), l = Math.hypot(f, r) || 1;
  const vx = (Math.sin(me.yaw) * f + Math.cos(me.yaw) * r) / l * sp, vz = (-Math.cos(me.yaw) * f + Math.sin(me.yaw) * r) / l * sp;
  me.x += vx * dt; me.z += vz * dt; me.moving = !!(f || r);
  if (K.Space && me.y <= 0) { me.vy = 4.6; K.Space = 0; } me.vy -= 13 * dt; me.y = Math.max(0, me.y + me.vy * dt); if (me.y === 0) me.vy = Math.max(0, me.vy);
  const R = .32;
  for (const c of COLS) { if (Math.abs(c.x - me.x) > c.hw + 1 || Math.abs(c.z - me.z) > c.hl + 1) continue; const px = cl(me.x, c.x - c.hw, c.x + c.hw), pz = cl(me.z, c.z - c.hl, c.z + c.hl), dx = me.x - px, dz = me.z - pz, d = Math.hypot(dx, dz); if (d < R && d > 1e-5) { me.x = px + dx / d * R; me.z = pz + dz / d * R; } }
  for (const c of CARS.values()) {
    const m = MODELS[c.model]; if (Math.abs(c.x - me.x) > m.L || Math.abs(c.z - me.z) > m.L) continue;
    if (me.y > m.rh + m.H + m.ch) continue;
    const dx = me.x - c.x, dz = me.z - c.z, rx = Math.cos(c.h), rz = Math.sin(c.h), fx = Math.sin(c.h), fz = -Math.cos(c.h);
    const lr = dx * rx + dz * rz, lf = dx * fx + dz * fz, hw = m.W / 2 + R, hl = m.L / 2 + R;
    if (Math.abs(lr) < hw && Math.abs(lf) < hl) { const ox = hw - Math.abs(lr), oz = hl - Math.abs(lf); if (ox < oz) { const s = Math.sign(lr) || 1; me.x += rx * ox * s; me.z += rz * ox * s; } else { const s = Math.sign(lf) || 1; me.x += fx * oz * s; me.z += fz * oz * s; } }
  }
  for (const o of TRAF) { // atropelamento: empurra para o lado
    const dx = me.x - o.x, dz = me.z - o.z, hw = o.hw + R, hl = o.hl + R;
    if (Math.abs(dx) < hw && Math.abs(dz) < hl) { const s = Math.sign(dx) || 1; me.x = o.x + s * hw; if (o.v > 4) { me.vy = 3.5; me.x += s * 1.5; shake = .8; sfx('crash', .6); } }
  }
  me.x = cl(me.x, -900, 900); me.z = cl(me.z, -900, 900);
}

// ---------- mira / interação ----------
const HOLD_T = { motor: 1.6, cambio: 1.2, roda: .9, tanque: .9, flip: 1.4 };
function nearList() {
  const L = [], held = heldBy(ME);
  for (const c of CARS.values()) if (c.vis && Math.abs(c.x - me.x) < 10 && Math.abs(c.z - me.z) < 10) L.push(c.vis.g);
  for (const p of PARTS.values()) if (p.at && p.at.g && p.mesh && Math.abs(p.at.g[0] - me.x) < 6 && Math.abs(p.at.g[2] - me.z) < 6) L.push(p.mesh);
  for (const o of INTER) { const w = o.getWorldPosition(new T.Vector3()); if (Math.abs(w.x - me.x) < 8 && Math.abs(w.z - me.z) < 8) L.push(o); }
  return L;
}
function findTarget() {
  ray.setFromCamera({ x: 0, y: 0 }, cam);
  if (me.car) {
    const c = CARS.get(me.car); if (!c || c.driver !== ME) return null; ray.far = 1.7;
    const objs = Object.values(c.vis.ctl); if (c.vis.slots.steer) objs.push(c.vis.slots.steer);
    const h = ray.intersectObjects(objs, true)[0]; if (!h) return null;
    return h.object.userData.t === 'ctl' ? { t: 'ctl', c: h.object.userData.c, car: c } : { t: 'ctl', c: 'horn', car: c };
  }
  ray.far = 3.2; const hits = ray.intersectObjects(nearList(), true);
  for (const h of hits) {
    const u = h.object.userData; if (!u || !u.t || u.t === 'ctl') continue;
    const held = heldBy(ME);
    if ((u.t === 'car' || u.t === 'slot') && held && held.kind !== 'galao') { const g = nearestSlot(CARS.get(u.car), held, h.point); if (g) return g; }
    if (u.t === 'car') { const c = CARS.get(u.car); return { t: 'car', car: c, pt: h.point }; }
    if (u.t === 'slot') { const c = CARS.get(u.car); return { t: 'slot', car: c, slot: u.slot, p: part(c, u.slot) }; }
    if (u.t === 'part') return { t: 'part', p: PARTS.get(u.id) };
    return { t: u.t };
  }
  return null;
}
// encaixe vazio compatível mais perto do ponto mirado
function nearestSlot(c, held, pt) {
  if (!c) return null; const m = MODELS[c.model], F = frame(m); let best = null, bd = 1.5;
  for (const s of modelSlots(m)) {
    if (SLOT[s] !== held.kind || c.slots[s]) continue; const ps = slotPose(F, s, held);
    const w = (WHEEL_SLOTS.includes(s) ? c.vis.g : c.vis.body).localToWorld(new T.Vector3(ps[0], ps[1] + .15, ps[2])), d = w.distanceTo(pt);
    if (d < bd) { bd = d; best = { t: 'ghost', car: c, slot: s }; }
  }
  return best;
}
// fantasmas verdes mostrando onde a peça da mão encaixa
let ghostKey = '';
function updGhosts() {
  const held = heldBy(ME), key = held && held.kind !== 'galao' && !me.car ? held.id : '';
  for (const c of CARS.values()) {
    if (!c.vis) continue; const near = key && Math.abs(c.x - me.x) < 9 && Math.abs(c.z - me.z) < 9;
    for (const s in c.vis.ghosts) { const g = c.vis.ghosts[s]; if (!near || g.userData.k !== key || c.slots[s]) { g.parent && g.parent.remove(g); delete c.vis.ghosts[s]; } }
    if (!near) continue; const m = MODELS[c.model];
    for (const s of modelSlots(m)) { if (SLOT[s] !== held.kind || c.slots[s] || c.vis.ghosts[s]) continue;
      const gm = buildPart(held, c.vis.F, s), ps = slotPose(c.vis.F, s, held); gm.traverse(o => { if (o.material) o.material = GHOST; o.userData = { t: 'ghostv' }; o.raycast = () => { }; });
      gm.position.set(ps[0], ps[1], ps[2]); gm.rotation.y += ps[3]; gm.userData.k = key; (WHEEL_SLOTS.includes(s) ? c.vis.g : c.vis.body).add(gm); c.vis.ghosts[s] = gm; }
  }
}
function highlight(mesh) {
  if (hiMesh === mesh) return; if (hiMesh && hiMesh.userData.mats) hiMesh.userData.mats.forEach(m => m.emissive && m.emissive.setHex(0));
  hiMesh = mesh; if (mesh && mesh.userData.mats) mesh.userData.mats.forEach(m => m.emissive && m.emissive.setHex(0x3a3a10));
}
// texto da ação e duração (0 = instantânea)
function describe(tg) {
  const held = heldBy(ME); if (!tg) return held ? [t('pDrop'), 0] : null;
  switch (tg.t) {
    case 'part': return held ? [t('pNeedHand'), -1] : [t('pPick', partName(tg.p, true)), 0];
    case 'slot': if (held && held.kind === 'galao') return [t('pPour'), 0]; return held ? [t('pNeedHand'), -1] : [t('pRemove', partName(tg.p, true)), HOLD_T[tg.p.kind] || .6];
    case 'ghost': return [t('pInstall', partName(held) + ' → ' + t('s_' + tg.slot)), HOLD_T[held.kind] || .6];
    case 'car': {
      if (tg.car.flip) return [t('pFlip'), HOLD_T.flip];
      if (held && held.kind === 'galao') return [t('pPour'), 0];
      if (!tg.car.driver) return [t('pEnter', MODELS[tg.car.model].n), 0];
      return tg.car.slots.seatP && !tg.car.pass ? [t('pEnterP'), 0] : [t('pSeatTaken'), -1];
    }
    case 'pump': return [held && held.kind === 'galao' ? t('pPumpCan', FUEL_PRICE) : t('pPump', FUEL_PRICE), 0];
    case 'shop': return [t('pShop'), 0];
    case 'bench': return held ? [t('pBench', repairCost(held)), 0] : null;
    case 'sell': return held ? [t('pSell', sellPrice(held)), 0] : null;
    case 'hotel': return [t('pHotel'), 0];
    case 'food': return [t('pFood'), 0];
    case 'ctl': return [t('ctl_' + (tg.c === 'horn' ? 'horn' : tg.c)), 0];
  }
  return null;
}
const repairCost = p => Math.round(partValue(p) * (100 - p.cond) / 100 * .45);
const sellPrice = p => Math.round(partValue(p) * (.2 + .8 * p.cond / 100) * .5 + (p.spec.fuel || 0) * FUEL_PRICE * .5);

function doInstant(tg) {
  const held = heldBy(ME);
  if (!tg) { if (held) dropHeld(); return; }
  switch (tg.t) {
    case 'part': if (!held) act({ type: 'pick', part: tg.p.id }); break;
    case 'slot': case 'car':
      if (held && held.kind === 'galao') { pour(held, tg.car); break; }
      if (tg.t === 'car' && !tg.car.flip) { if (held) { toast(t('pNeedHand')); break; }
        if (!tg.car.driver) { if (!tg.car.slots.seatD) { toast(t('noSeat')); break; } act({ type: 'enter', car: tg.car.id, seat: 'D' }); }
        else if (tg.car.slots.seatP && !tg.car.pass) act({ type: 'enter', car: tg.car.id, seat: 'P' }); }
      break;
    case 'pump': pump(held); break;
    case 'shop': openShop(); break;
    case 'bench': if (held) { const c = repairCost(held); if (c < 1) toast(t('fixed')); else if (money < c) toast(t('noMoney')); else { money -= c; act({ type: 'pset', part: held.id, cond: 100 }); toast(t('fixed')); sfx('ratchet', .8); } } break;
    case 'sell': if (held) { const v = sellPrice(held); money += v; act({ type: 'del', part: held.id }); toast(t('sold', v)); sfx('cash', .6); } break;
    case 'hotel': if (!IS_HOST) { toast(t('onlyHost')); break; } tod = .29; netBroadcast({ m: 'tod', tod }); saveGame(); fade(); toast(t('morning')); break;
    case 'food': if (money < 15) toast(t('noMoney')); else { money -= 15; toast(t('snack')); } break;
  }
}
function doHold(tg) {
  const held = heldBy(ME);
  if (tg.t === 'slot' && !held) act({ type: 'remove', car: tg.car.id, slot: tg.slot });
  else if (tg.t === 'ghost' && held) act({ type: 'install', part: held.id, car: tg.car.id, slot: tg.slot });
  else if (tg.t === 'car' && tg.car.flip) act({ type: 'flip', car: tg.car.id });
}
function dropHeld() { const h = heldBy(ME); if (!h) return; act({ type: 'drop', part: h.id, pos: [me.x + Math.sin(me.yaw) * 1.1, 0, me.z - Math.cos(me.yaw) * 1.1, me.yaw] }); }
function nearestCar(x, z, r) { let b = null, bd = r; for (const c of CARS.values()) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; b = c; } } return b; }
function pump(held) {
  if (held && held.kind === 'galao') { const l = Math.min(held.spec.cap - held.spec.fuel, money / FUEL_PRICE); if (l < .5) return toast(money < FUEL_PRICE ? t('noMoney') : t('full')); money -= l * FUEL_PRICE; act({ type: 'pset', part: held.id, fuel: held.spec.fuel + l }); return toast(t('fueled', l.toFixed(0), (l * FUEL_PRICE).toFixed(0))); }
  const c = nearestCar(me.x, me.z, 9), tk = c && part(c, 'tank'); if (!tk) return toast(t('noTank'));
  const l = Math.min(tk.spec.cap - tk.spec.fuel, money / FUEL_PRICE); if (l < .5) return toast(money < FUEL_PRICE ? t('noMoney') : t('full'));
  money -= l * FUEL_PRICE; act({ type: 'pset', part: tk.id, fuel: tk.spec.fuel + l }); toast(t('fueled', l.toFixed(0), (l * FUEL_PRICE).toFixed(0))); sfx('fuel', .5);
}
function pour(can, c) { const tk = part(c, 'tank'); if (!tk) return toast(t('noTank')); const l = Math.min(can.spec.fuel, tk.spec.cap - tk.spec.fuel); if (l < .1) return toast(can.spec.fuel < .1 ? t('noFuel') : t('full'));
  act({ type: 'pset', part: tk.id, fuel: tk.spec.fuel + l }); act({ type: 'pset', part: can.id, fuel: can.spec.fuel - l }); toast(t('fueled', l.toFixed(0), 0)); sfx('fuel', .5); }

// ---------- controles do carro ----------
function carCtl(c, what, alt) {
  if (!c || c.driver !== ME) return;
  const s = carStats(c);
  if (what === 'key') { if (c.eng) { c.eng = 0; sfx('click', .5); } else if (!cranking) { cranking = .9; sfx('crank', .6); } }
  else if (what === 'hb') { c.hb = c.hb ? 0 : 1; sfx('click', .5); }
  else if (what === 'lights') { c.lt = c.lt ? 0 : 1; sfx('click', .4); }
  else if (what === 'horn') { horn(); }
  else if (what === 'gear') {
    if (!s.gb) return toast(t('noGearbox')); const n = s.gb.r.length, vf = c.vf || 0; let g = c.gear + (alt ? -1 : 1);
    g = cl(g, s.gb.noR ? 0 : -1, n); if (g === -1 && vf > 2) { toast(t('grind')); sfx('grind', .6); return; } c.gear = g; sfx('click', .35);
  }
}
let cranking = 0, hornCD = 0;
function horn() { const c = me.car && CARS.get(me.car); if (!c || hornCD > 0 || !part(c, 'battery') || part(c, 'battery').spec.charge < 1) return; hornCD = .5; hornAt(c.id); if (NET.mode === 'client') netSend({ m: 'horn', id: c.id }); else netBroadcast({ m: 'horn', id: c.id }); }

function drive(dt) {
  const c = CARS.get(me.car); if (!c) return;
  if (cranking > 0) { cranking -= dt; const b = part(c, 'battery'); if (b) b.spec.charge = Math.max(0, b.spec.charge - 3 * dt);
    if (cranking <= 0) { cranking = 0; if (tryStart(c)) { c.eng = 1; if (!c.gear) { } toast(t('started')); sfx('start', .7); } } }
  const inp = { th: K.KeyW || K.ArrowUp ? 1 : 0, br: K.KeyS || K.ArrowDown ? 1 : 0, st: ((K.KeyD || K.ArrowRight) ? 1 : 0) - ((K.KeyA || K.ArrowLeft) ? 1 : 0) };
  // ré automática ao segurar S parado em ré? não: câmbio manual. Só freio.
  if (!part(c, 'steer') && inp.st && Math.random() < dt) toast(t('noWheel'));
  const x0 = c.x, z0 = c.z; stepCar(c, inp, dt); collideCar(c, dt);
  const d = Math.hypot(c.x - x0, c.z - z0); if (onRoad(c.x, c.z) && c.eng) { distAcc += d; if (distAcc > 10) { money += 1; distAcc -= 10; } }
  lapCheck(c);
}
function lapCheck(c) {
  const near = (p, r) => Math.hypot(c.x - p[0], c.z - p[1]) < r;
  if (near(TRACK.start, 9)) {
    if (lapT != null && lapCP >= 3) { const lt = (performance.now() - lapT) / 1000; let msg = t('lap', fmtT(lt));
      if (bestLap == null || lt < bestLap) { const rw = Math.round(cl(200 - lt, 40, 400)); if (bestLap != null) { money += rw; msg += ' · ' + t('newBest', rw); } bestLap = lt; }
      toast(msg); lapT = performance.now(); lapCP = 0; if (NET.mode !== 'solo') sayChat('🏁 ' + fmtT(lt)); }
    else if (lapT == null || lapCP === 0) { if (lapT == null) toast(t('lapStart')); lapT = performance.now(); lapCP = 0; }
  }
  if (lapT != null && lapCP < 3 && near(TRACK.cps[lapCP], 16)) lapCP++;
}
const fmtT = s => Math.floor(s / 60) + ':' + (s % 60).toFixed(2).padStart(5, '0');

// ---------- câmera ----------
function updCamera(dt) {
  shake *= Math.exp(-dt * 5); const sx = rnd(-1, 1) * shake * .05, sy = rnd(-1, 1) * shake * .05;
  if (me.car) {
    const c = CARS.get(me.car); if (!c) return;
    if (me.tp) { const yaw = c.h + me.ly, D = 4 + MODELS[c.model].L * .8, p = .25 + me.lp * -.6; cam.position.set(c.x - Math.sin(yaw) * D * Math.cos(p) + sx, 1.2 + D * Math.sin(p) + MODELS[c.model].H, c.z + Math.cos(yaw) * D * Math.cos(p)); cam.lookAt(c.x, 1.2, c.z); }
    else { const w = seatWorld(c, me.seat); cam.position.set(w.x + sx, w.y + sy, w.z); cam.rotation.set(me.lp + (c.vis.body.rotation.x || 0) * 0, -(c.h + me.ly), 0, 'YXZ'); }
    return;
  }
  const ey = me.y + 1.62;
  if (me.tp) { const D = 3.2; cam.position.set(me.x - Math.sin(me.yaw) * D * Math.cos(me.pitch), ey + .3 - Math.sin(me.pitch) * D, me.z + Math.cos(me.yaw) * D * Math.cos(me.pitch)); cam.rotation.set(me.pitch, -me.yaw, 0, 'YXZ'); }
  else { cam.position.set(me.x + sx, ey + sy, me.z); cam.rotation.set(me.pitch, -me.yaw, 0, 'YXZ'); }
}
// atualiza avatares (o meu só aparece em 3ª pessoa)
function updAvatars(dt) {
  for (const p of PLAYERS.values()) {
    const mine = p.id === ME;
    if (mine) { p.x = me.x; p.y = me.y; p.z = me.z; p.yaw = me.yaw; p.car = me.car; p.seat = me.seat; p.mv = me.moving; }
    else if (p.tx != null) { const k = Math.min(1, dt * 12); p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.z += (p.tz - p.z) * k; p.yaw += Math.atan2(Math.sin(p.tyaw - p.yaw), Math.cos(p.tyaw - p.yaw)) * k; }
    const c = p.car && CARS.get(p.car);
    if (c && c.vis) { const w = seatWorld(c, p.seat); p.av.position.set(w.x, w.y - 1.6, w.z); p.av.rotation.y = -c.h; animAvatar(p.av, 0, dt, 1); p.av.visible = !mine || me.tp; }
    else { p.av.position.set(p.x, p.y, p.z); p.av.rotation.y = -p.yaw; animAvatar(p.av, p.mv, dt, 0); p.av.visible = !mine || me.tp; }
  }
}
