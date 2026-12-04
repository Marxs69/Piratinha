// Carros: estatísticas a partir das peças, física de quem dirige e visual de todos.
const part = (car, s) => car.slots[s] ? PARTS.get(car.slots[s]) : null;

function carStats(car) {
  const m = MODELS[car.model], eng = part(car, 'engine'), gbp = part(car, 'gearbox'), ex = part(car, 'exhaust'), sp = part(car, 'spoiler');
  const ws = m.wh.map(w => ({ slot: w[0], x: w[1], z: w[2], p: part(car, w[0]) })), have = ws.filter(w => w.p);
  const grip = have.length ? have.reduce((a, w) => a + w.p.spec.grip * (.6 + .4 * w.p.cond / 100), 0) / have.length : 1;
  const rearW = have.filter(w => !FRONT_WHEELS[w.slot]), src = rearW.length ? rearW : have;
  const wr = src.length ? src.reduce((a, w) => a + w.p.spec.r, 0) / src.length : m.wheel.r;
  let mass = m.mass; if (eng) mass += (eng.spec.tq - m.eng.tq) * .25;
  return {
    m, eng, gb: gbp ? GB[gbp.spec.gb] : null, tank: part(car, 'tank'), bat: part(car, 'battery'),
    tq: eng ? eng.spec.tq * (.35 + .65 * eng.cond / 100) * (1 + (ex ? ex.spec.pow * ex.cond / 100 : -.04)) : 0, rpmMax: eng ? eng.spec.rpm : 6000,
    cons: eng ? eng.spec.cons : 0, grip, wr, missing: ws.length - have.length, missF: ws.filter(w => FRONT_WHEELS[w.slot] && !w.p).length, ws,
    steer: !!part(car, 'steer'), mass: Math.max(60, mass), drag: .6 * m.cd * m.W * (m.H + m.ch) * (sp ? 1.05 : 1), down: sp ? .002 : 0, wb: m.L * .62,
  };
}
const tqCurve = r => r <= 0 ? .5 : .55 + .45 * Math.sin(Math.PI * cl(r, 0, 1));

// Tenta dar a partida (true = ligou). Mostra motivo se não.
function tryStart(car) {
  const s = carStats(car);
  if (!s.eng) return toast(t('noEngine')), false;
  if (s.eng.cond <= 0) return toast(t('engineDead')), false;
  if (!s.bat) return toast(t('noBattery')), false;
  if (s.bat.spec.charge < 3) return toast(t('batDead')), false;
  if (!s.tank) return toast(t('noTank')), false;
  if (s.tank.spec.fuel <= 0) return toast(t('noFuel')), false;
  return true;
}

// Física do carro dirigido localmente. inp: {th, br, st}
function stepCar(car, inp, dt) {
  const s = carStats(car), m = s.m, idle = Math.min(900, s.rpmMax * .2);
  const fx = Math.sin(car.h), fz = -Math.cos(car.h), rx = Math.cos(car.h), rz = Math.sin(car.h);
  let vf = car.vx * fx + car.vz * fz, vl = car.vx * rx + car.vz * rz;
  if (car.flip) { car.eng = 0; vf *= Math.exp(-4 * dt); vl *= Math.exp(-4 * dt); car.vx = fx * vf + rx * vl; car.vz = fz * vf + rz * vl; car.x += car.vx * dt; car.z += car.vz * dt; car.rpm = 0; return; }
  if (car.eng && (!s.eng || !s.tank || s.tank.spec.fuel <= 0 || s.eng.cond <= 0)) { car.eng = 0; toast(t(!s.eng ? 'noEngine' : !s.tank ? 'noTank' : s.eng.cond <= 0 ? 'engineDead' : 'noFuel')); }
  const th = car.eng ? inp.th : 0;
  let ratio = 0; const g = s.gb ? car.gear : 0;
  if (s.gb && g > 0 && g <= s.gb.r.length) ratio = s.gb.r[g - 1] * s.gb.f; else if (s.gb && g === -1 && !s.gb.noR) ratio = -3.4 * s.gb.f;
  const wheelRpm = vf / (2 * Math.PI * s.wr) * 60; let rpm, force = 0;
  if (!car.eng) rpm = 0;
  else if (!ratio) rpm = car.rpm + ((idle + th * (s.rpmMax - idle)) - car.rpm) * Math.min(1, dt * 6);
  else { rpm = Math.abs(wheelRpm * ratio); if (rpm < idle + th * 1500) rpm = Math.max(rpm, idle + th * Math.min(2200, s.rpmMax * .4)); }
  if (car.eng) {
    rpm = Math.min(rpm, s.rpmMax * 1.02);
    if (ratio) {
      const lim = rpm >= s.rpmMax ? 0 : 1;
      force = s.tq * tqCurve(rpm / s.rpmMax) * th * lim * ratio / s.wr * .85;
      if (th < .1 && Math.abs(vf) > 1) force -= Math.sign(vf) * s.tq * .15 * Math.abs(ratio) / s.wr * (rpm / s.rpmMax);
    }
  }
  let a = force / s.mass;
  // perdas: arrasto, rolamento, fora da estrada, rodas faltando
  const sp = Math.abs(vf), off = !onRoad(car.x, car.z);
  a -= (s.drag * vf * sp) / s.mass + Math.sign(vf) * Math.min(sp * 8, (.15 + (off ? .9 : 0) + s.missing * 2.6));
  vf += a * dt;
  if (inp.br) { const d = 9 * Math.min(1.2, s.grip / 6) * (s.missing ? .6 : 1) * dt; vf = Math.abs(vf) < d ? 0 : vf - Math.sign(vf) * d; }
  if (car.hb) { const d = 7 * dt; vf = Math.abs(vf) < d ? 0 : vf - Math.sign(vf) * d; }
  // aderência lateral
  const gl = (car.hb ? s.grip * .22 : s.grip) * (off ? .7 : 1) * (1 + s.down * sp * sp * .05);
  vl *= Math.exp(-gl * dt);
  // direção
  const maxS = .55 / (1 + sp * .055), tgt = s.steer ? inp.st * maxS : 0;
  car.steer += (tgt - car.steer) * Math.min(1, dt * 7);
  const frontK = s.missF ? .35 : 1, yaw = vf * Math.tan(car.steer) / s.wb * frontK * (car.hb ? 1.4 : 1);
  car.h += yaw * dt;
  if (m.tip && Math.abs(vf * yaw) > m.tip && sp > 6) { car.flip = 1; car.eng = 0; toast(t('flipped')); }
  const nfx = Math.sin(car.h), nfz = -Math.cos(car.h), nrx = Math.cos(car.h), nrz = Math.sin(car.h);
  car.vx = nfx * vf + nrx * vl; car.vz = nfz * vf + nrz * vl; car.x += car.vx * dt; car.z += car.vz * dt;
  car.rpm = rpm; car.br = inp.br; car.vf = vf;
  // combustível e bateria
  if (car.eng && s.tank) { s.tank.spec.fuel = Math.max(0, s.tank.spec.fuel - s.cons * (.15 + .85 * th) * (.3 + .7 * rpm / s.rpmMax) * dt); }
  if (s.bat) s.bat.spec.charge = cl(s.bat.spec.charge + (car.eng ? .4 : car.lt ? -.06 : 0) * dt, 0, s.bat.spec.cap);
  if (s.missing && sp > 2 && Math.random() < dt * 20) sparks(car);
}

// Colisões do carro dirigido: prédios/árvores (AABB) e outros carros (círculos)
let dmgCD = 0;
function collideCar(car, dt) {
  const m = MODELS[car.model], F = frame(m), fx = Math.sin(car.h), fz = -Math.cos(car.h), r = m.W / 2 * .95, hl = Math.max(0, m.L / 2 - r);
  dmgCD -= dt;
  for (let i = 0; i < 3; i++) {
    const d = (i - 1) * hl, cx = car.x + fx * d, cz = car.z + fz * d;
    for (const c of COLS) {
      if (Math.abs(c.x - cx) > c.hw + r + 1 || Math.abs(c.z - cz) > c.hl + r + 1) continue;
      const px = cl(cx, c.x - c.hw, c.x + c.hw), pz = cl(cz, c.z - c.hl, c.z + c.hl); let dx = cx - px, dz = cz - pz, dd = Math.hypot(dx, dz);
      if (dd >= r) continue; if (dd < 1e-4) { dx = cx - c.x; dz = cz - c.z; dd = Math.hypot(dx, dz) || 1; }
      hit(car, i, dx / dd, dz / dd, r - dd, 0, 0, 1);
    }
    for (const o of CARS.values()) {
      if (o === car || Math.abs(o.x - car.x) > 12 || Math.abs(o.z - car.z) > 12) continue;
      const om = MODELS[o.model], or = om.W / 2 * .95, ohl = Math.max(0, om.L / 2 - or), ofx = Math.sin(o.h), ofz = -Math.cos(o.h);
      for (let j = 0; j < 3; j++) {
        const ox = o.x + ofx * (j - 1) * ohl, oz = o.z + ofz * (j - 1) * ohl; let dx = cx - ox, dz = cz - oz; const dd = Math.hypot(dx, dz) || 1;
        if (dd < r + or) hit(car, i, dx / dd, dz / dd, r + or - dd, o.vx || 0, o.vz || 0, Math.min(2, om.mass / m.mass));
      }
    }
    for (const o of TRAF) { // trânsito: alinhado ao eixo z
      if (Math.abs(o.x - car.x) > 10 || Math.abs(o.z - car.z) > 14) continue;
      const om = MODELS[o.model], or = o.hw * .95, ohl = Math.max(0, o.hl - or);
      for (let j = 0; j < 3; j++) { const oz = o.z + (j - 1) * ohl, dx = cx - o.x, dz = cz - oz, dd = Math.hypot(dx, dz) || 1;
        if (dd < r + or) hit(car, i, dx / dd, dz / dd, r + or - dd, 0, o.dir * o.v, Math.min(2, om.mass / m.mass)); }
    }
  }
}
function hit(car, i, nx, nz, pen, ovx, ovz, k) {
  car.x += nx * pen; car.z += nz * pen;
  const vn = (car.vx - ovx) * nx + (car.vz - ovz) * nz; if (vn >= 0) return;
  car.vx -= 1.35 * vn * nx; car.vz -= 1.35 * vn * nz;
  const imp = -vn; if (imp > 4 && dmgCD <= 0) {
    dmgCD = .35; shake = Math.min(.7, shake + imp / 25);
    const lr = nx * Math.cos(car.h) + nz * Math.sin(car.h); // normal no eixo lateral
    let sl = i === 0 ? ['bumperF', 'lightL', 'lightR', 'hood', 'engine', 'steer'] : i === 2 ? ['bumperR', 'trunk', 'exhaust', 'spoiler'] : [lr > 0 ? 'doorL' : 'doorR'];
    if (i === 1 && Math.abs(lr) < .5) sl = ['bumperF', 'hood'];
    act({ type: 'dmg', car: car.id, slots: sl, d: Math.min(90, (imp - 4) * (imp - 4) * .9 * k) });
    sfx('crash', Math.min(1, imp / 20));
  }
}

// ---------- visual ----------
function buildCarVis(car) {
  if (car.vis) S.remove(car.vis.g);
  const g = new T.Group(), ch = buildChassis(car); g.add(ch.body);
  car.vis = { g, body: ch.body, ctl: ch.ctl, tail: ch.tail, slots: {}, ghosts: {}, F: frame(MODELS[car.model]) };
  S.add(g); for (const s in car.slots) mountPart(car, s); updateCarVis(car, 0);
}
function mountPart(car, slot) {
  const v = car.vis; if (!v) return; if (v.slots[slot]) { v.slots[slot].parent && v.slots[slot].parent.remove(v.slots[slot]); delete v.slots[slot]; }
  const pid = car.slots[slot]; if (!pid) return; const p = PARTS.get(pid); if (!p) return;
  const mesh = buildPart(p, v.F, slot), ps = slotPose(v.F, slot, p); mesh.position.set(ps[0], ps[1], ps[2]); mesh.rotation.y += ps[3];
  if (slot.startsWith('light')) mesh.userData.isLight = 1;
  mesh.traverse(o => { if (!o.userData.t) o.userData.t = 'slot'; o.userData.car = car.id; o.userData.slot = slot; });
  mesh.userData.mats = mesh.userData.mats || []; (WHEEL_SLOTS.includes(slot) ? v.g : v.body).add(mesh); v.slots[slot] = mesh; p.mesh = mesh;
}
function updateCarVis(car, dt) {
  const v = car.vis; if (!v) return; const m = MODELS[car.model], F = v.F;
  v.g.position.set(car.x, 0, car.z); v.g.rotation.set(0, -car.h, 0);
  v.g.visible = Math.abs(car.x - cam.position.x) < 380 && Math.abs(car.z - cam.position.z) < 380; if (!v.g.visible) return;
  // altura de cada roda (falta = carro arriado naquele canto)
  let hF = 0, nF = 0, hR = 0, nR = 0, hL = 0, nL = 0, hRt = 0, nRt = 0, sum = 0;
  m.wh.forEach(([s, x, z]) => { const p = part(car, s), h = p ? p.spec.r - m.wheel.r : -m.wheel.r * .8 - m.rh * .5; sum += h;
    if (z < 0) { hF += h; nF++; } else { hR += h; nR++; } if (x < 0) { hL += h; nL++; } else if (x > 0) { hRt += h; nRt++; } });
  const lift = sum / m.wh.length, pitch = Math.atan2(hF / Math.max(1, nF) - hR / Math.max(1, nR), m.L * .64), roll = nL && nRt ? Math.atan2(hRt / nRt - hL / nL, m.W) : 0;
  const tgtRoll = car.flip ? Math.PI / 2 * (car.flipDir || 1) : 0; car.vroll = (car.vroll || 0) + (tgtRoll - (car.vroll || 0)) * Math.min(1, dt * 5);
  v.body.position.y = lift + (car.flip ? m.W * .45 * Math.sin(Math.abs(car.vroll)) : 0); v.body.rotation.set(pitch, 0, roll + car.vroll);
  const vf = car.vf != null ? car.vf : (car.vx || 0) * Math.sin(car.h) - (car.vz || 0) * Math.cos(car.h);
  for (const s of WHEEL_SLOTS) { const w = v.slots[s]; if (!w) continue; w.visible = !car.flip; w.userData.spin && (w.userData.spin.rotation.x -= (s.endsWith('L') ? -1 : 1) * vf * dt / (part(car, s).spec.r)); if (FRONT_WHEELS[s]) w.rotation.y = -car.steer; }
  const sw = v.slots.steer; if (sw && sw.userData.spin) sw.userData.spin.rotation.z = car.steer * 4;
  v.ctl.gear.rotation.x = car.gear > 0 ? (car.gear % 2 ? -.35 : .35) : car.gear < 0 ? .45 : 0; v.ctl.gear.rotation.z = car.gear > 0 ? (Math.ceil(car.gear / 2) - 2) * .2 : car.gear < 0 ? .3 : 0;
  v.ctl.hb.rotation.x = car.hb ? .5 : 0; v.ctl.key.rotation.z = car.eng ? 1.2 : 0;
  v.tail.color.setHex(car.br || car.hb ? 0xff2020 : car.lt ? 0xa01818 : 0x701010);
  const bat = part(car, 'battery'), on = car.lt && bat && bat.spec.charge > 1;
  ['lightL', 'lightR'].forEach(s => { const l = v.slots[s]; if (l && l.userData.lens) l.userData.lens.color.setHex(on ? 0xfffbe0 : 0xb8b8a8); });
}
// faíscas quando arrasta sem roda
const SPK = [];
function sparks(car) {
  const m = new T.Mesh(new T.BoxGeometry(.05, .05, .05), new T.MeshBasicMaterial({ color: 0xffc040 }));
  m.position.set(car.x + rnd(-1, 1), .1, car.z + rnd(-1, 1)); S.add(m); SPK.push({ m, vy: rnd(1, 3), vx: rnd(-2, 2), vz: rnd(-2, 2), t: .4 });
}
function updSparks(dt) { for (let i = SPK.length - 1; i >= 0; i--) { const s = SPK[i]; s.t -= dt; s.vy -= 9 * dt; s.m.position.x += s.vx * dt; s.m.position.y = Math.max(0, s.m.position.y + s.vy * dt); s.m.position.z += s.vz * dt; if (s.t <= 0) { S.remove(s.m); SPK.splice(i, 1); } } }
