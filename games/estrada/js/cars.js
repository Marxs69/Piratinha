// Carros: estatísticas a partir das peças, física de quem dirige e visual de todos.
const part = (car, s) => car.slots[s] ? PARTS.get(car.slots[s]) : null;
const BAY = ['engine', 'gearbox', 'battery', 'radiator', 'cpu', 'ram1', 'ram2', 'gpu'];
const lidOf = m => m.rear && !m.bed ? 'trunk' : 'hood';
const LIDS = ['hood', 'trunk', 'doorL', 'doorR'], MAP_HW = 1500;
let edgeT = 0; function edgeMsg() { if (performance.now() > edgeT) { edgeT = performance.now() + 4000; toast(t('mapEdge')); } }
// o compartimento do motor está acessível? (sem tampa ou tampa aberta)
const bayOpen = c => { const l = lidOf(MODELS[c.model]); return !c.slots[l] || ((c.lids && c.lids[l]) || 0) > .5; };

function carStats(car) {
  const m = MODELS[car.model], eng = part(car, 'engine'), gbp = part(car, 'gearbox'), ex = part(car, 'exhaust'), sp = part(car, 'spoiler');
  const ws = m.wh.map(w => ({ slot: w[0], x: w[1], z: w[2], p: part(car, w[0]) })), have = ws.filter(w => w.p);
  const grip = have.length ? have.reduce((a, w) => a + w.p.spec.grip, 0) / have.length : 1;
  const rearW = have.filter(w => !FRONT_WHEELS[w.slot]), src = rearW.length ? rearW : have;
  const wr = src.length ? src.reduce((a, w) => a + w.p.spec.r, 0) / src.length : m.wheel.r;
  const mobo = eng && eng.spec.mobo;
  let tq = eng ? eng.spec.tq : 0;
  let watts = 0;
  if (mobo) { const cpu = part(car, 'cpu'), gpu = part(car, 'gpu'), rams = ['ram1', 'ram2'].map(s => part(car, s)).filter(Boolean);
    tq = cpu && rams.length ? 40 + cpu.spec.p * .9 + rams.reduce((a, r) => a + (r.spec.p || 45), 0) + (gpu ? gpu.spec.p * 1.1 : 0) : 0;
    watts = 50 + (cpu ? cpu.spec.w || 95 : 0) + (gpu ? gpu.spec.w || 150 : 0) + rams.length * 5; }
  let mass = m.mass; if (eng && !mobo) mass += (eng.spec.tq - m.eng.tq) * .25;
  return {
    m, eng, mobo, watts, gb: gbp ? GB[gbp.spec.gb] : null, tank: part(car, 'tank'), bat: part(car, 'battery'), rad: part(car, 'radiator'),
    tq: tq * (1 + (ex ? ex.spec.pow : -.04)) * (.75 + .25 * (car.hp == null ? 100 : car.hp) / 100), rpmMax: eng ? eng.spec.rpm : 6000,
    cons: eng ? eng.spec.cons : 0, turbo: eng && (eng.spec.turbo || eng.spec.blower || (mobo && part(car, 'gpu'))), grip, wr, missing: ws.length - have.length,
    missF: ws.filter(w => FRONT_WHEELS[w.slot] && !w.p).length, ws, steer: !!part(car, 'steer'), shifter: !!part(car, 'shifter'),
    mass: Math.max(60, mass), drag: .6 * m.cd * m.W * (m.H + m.ch) * (sp ? 1.05 : 1), down: sp ? .002 : 0, wb: m.L * .62,
  };
}
const tqCurve = r => r <= 0 ? .5 : .55 + .45 * Math.sin(Math.PI * cl(r, 0, 1));
// por que o motor não funciona (null = funciona)
function engineFault(car, s) {
  if (!s.eng) return 'noEngine';
  if ((car.hp == null ? 100 : car.hp) <= 0) return 'wrecked';
  if (!s.bat) return 'noBattery';
  if (s.mobo) { if (!s.bat.spec.psu) return 'needPsu'; if (!part(car, 'cpu')) return 'noCpu'; if (!part(car, 'ram1') && !part(car, 'ram2')) return 'noRam'; if (s.watts > (s.bat.spec.w || 0)) return 'weakPsu'; if (s.bat.spec.charge < 1) return 'seco'; return null; }
  if (!s.tank) return 'noTank';
  const f = s.tank.spec.fl; if (f.amt <= .05) return 'noFuel';
  if (f.ft !== s.eng.spec.fuel) return 'wrongFuel';
  const o = s.eng.spec.oil; if (!o || o.amt < .3) return 'noOil'; if (o.ft !== 'oleo') return 'badOil';
  if ((car.temp || 0) > 118) return 'overheat';
  return null;
}
function tryStart(car) {
  const s = carStats(car); if (s.bat && s.bat.spec.charge < 3 && !s.mobo) return toast(t('batDead')), false;
  const f = engineFault(car, s); if (f) return toast(t(f)), false; return true;
}

// Física do carro dirigido localmente. inp: {th, br, st, boost, hb}
function stepCar(car, inp, dt) {
  const s = carStats(car), m = s.m, idle = Math.min(900, s.rpmMax * .2);
  const fx = Math.sin(car.h), fz = -Math.cos(car.h), rx = Math.cos(car.h), rz = Math.sin(car.h);
  let vf = car.vx * fx + car.vz * fz, vl = car.vx * rx + car.vz * rz;
  if (car.flip) { car.eng = 0; vf *= Math.exp(-4 * dt); vl *= Math.exp(-4 * dt); car.vx = fx * vf + rx * vl; car.vz = fz * vf + rz * vl; car.x += car.vx * dt; car.z += car.vz * dt; car.rpm = 0; return; }
  if (car.eng) { const f = engineFault(car, s); if (f) { car.eng = 0; if (f === 'seco') bigMsg(t('seco')); else toast(t(f)); sfx('click', .4); } }
  // câmbio automático (opção)
  if (OPT.auto && s.gb && car.eng) {
    const n = s.gb.r.length, vfa = car.vf || 0;
    if (inp.br && vfa < .5 && car.gear >= 0 && !s.gb.noR && Math.abs(vfa) < .5) car.gear = -1;
    else if (inp.th && car.gear <= 0 && vfa > -.5) car.gear = 1;
    else if (car.gear > 0) { if (car.rpm > s.rpmMax * .9 && car.gear < n) car.gear++; else if (car.rpm < s.rpmMax * .38 && car.gear > 1) car.gear--; }
    if (car.gear === -1) { const t0 = inp.th; inp.th = inp.br; inp.br = t0; }
  }
  const boost = inp.boost && s.turbo && car.eng ? 1.35 : 1; car.boost = boost > 1 ? 1 : 0;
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
      force = s.tq * boost * tqCurve(rpm / s.rpmMax) * th * lim * ratio / s.wr * .85;
      if (th < .1 && Math.abs(vf) > 1) force -= Math.sign(vf) * s.tq * .15 * Math.abs(ratio) / s.wr * (rpm / s.rpmMax);
    }
  }
  let a = force / s.mass;
  const sp = Math.abs(vf), off = !onRoad(car.x, car.z);
  a -= (s.drag * vf * sp) / s.mass + Math.sign(vf) * Math.min(sp * 8, (.15 + (off ? .9 : 0) + s.missing * 2.6));
  vf += a * dt;
  const hb = car.hb || inp.hb;
  if (inp.br) { const d = 9 * Math.min(1.2, s.grip / 6) * (s.missing ? .6 : 1) * dt; vf = Math.abs(vf) < d ? 0 : vf - Math.sign(vf) * d; }
  if (hb) { const d = 7 * dt; vf = Math.abs(vf) < d ? 0 : vf - Math.sign(vf) * d; }
  const gl = (hb ? s.grip * .22 : s.grip) * (off ? .7 : 1) * (1 + s.down * sp * sp * .05);
  vl *= Math.exp(-gl * dt);
  const maxS = .55 / (1 + sp * .055), tgt = s.steer ? inp.st * maxS : 0;
  car.steer += (tgt - car.steer) * Math.min(1, dt * 7);
  const frontK = s.missF ? .35 : 1, yaw = vf * Math.tan(car.steer) / s.wb * frontK * (hb ? 1.4 : 1);
  car.h += yaw * dt;
  if (m.tip && Math.abs(vf * yaw) > m.tip && sp > 6) { car.flip = 1; car.flipDir = Math.sign(yaw) || 1; car.eng = 0; toast(t('flipped')); }
  const nfx = Math.sin(car.h), nfz = -Math.cos(car.h), nrx = Math.cos(car.h), nrz = Math.sin(car.h);
  car.vx = nfx * vf + nrx * vl; car.vz = nfz * vf + nrz * vl; car.x += car.vx * dt; car.z += car.vz * dt;
  car.rpm = rpm; car.br = inp.br; car.vf = vf; car.hbOn = hb ? 1 : 0;
  // consumo: combustível, óleo, água, temperatura e bateria
  const load = (.15 + .85 * th) * (.3 + .7 * rpm / s.rpmMax) * boost;
  if (car.eng && !s.mobo && s.tank) { const f = s.tank.spec.fl; f.amt = Math.max(0, f.amt - s.cons * load * (boost > 1 ? 1.4 : 1) * dt); }
  if (car.eng && !s.mobo) { const o = s.eng.spec.oil; if (o) o.amt = Math.max(0, o.amt - .0007 * load * dt); }
  const w = s.rad && s.rad.spec.fl, cool = s.mobo ? 2.4 : w && w.amt > .8 && w.ft === 'agua' ? 2.4 : .15;
  car.temp = cl((car.temp == null ? 20 : car.temp) + ((car.eng ? .5 + 1.6 * load : 0) - (car.temp > 20 ? cool * (car.temp > 90 || !car.eng ? 1 : .2) : 0)) * dt, 20, 130);
  if (car.eng && w && w.amt > 0) w.amt = Math.max(0, w.amt - .0015 * load * dt);
  if (s.bat) s.bat.spec.charge = cl(s.bat.spec.charge + (s.mobo ? (car.eng ? -(.04 + .3 * th * boost) * s.watts / 300 : 0) : car.eng ? .4 : 0) * dt - (car.lt ? .05 * car.lt * dt : 0), 0, s.bat.spec.cap);
  if (Math.abs(car.x) > MAP_HW) { car.x = Math.sign(car.x) * MAP_HW; car.vx = 0; edgeMsg(); }
  if (s.missing && sp > 2 && Math.random() < dt * 20) sparks(car);
}

// Colisões do carro dirigido: prédios/árvores (AABB), outros carros e trânsito (círculos)
let dmgCD = 0;
function collideCar(car, dt) {
  const m = MODELS[car.model], fx = Math.sin(car.h), fz = -Math.cos(car.h), r = m.W / 2 * .95, hl = Math.max(0, m.L / 2 - r);
  dmgCD -= dt; const CL = colsNear(car.z);
  for (let i = 0; i < 3; i++) {
    const d = (i - 1) * hl, cx = car.x + fx * d, cz = car.z + fz * d;
    for (const arr of CL) for (const c of arr) {
      if (Math.abs(c.x - cx) > c.hw + r + 1 || Math.abs(c.z - cz) > c.hl + r + 1) continue;
      const px = cl(cx, c.x - c.hw, c.x + c.hw), pz = cl(cz, c.z - c.hl, c.z + c.hl); let dx = cx - px, dz = cz - pz, dd = Math.hypot(dx, dz);
      if (dd >= r) continue; if (dd < 1e-4) { dx = cx - c.x; dz = cz - c.z; dd = Math.hypot(dx, dz) || 1; }
      if (c.tree != null) { const vn = -(car.vx * dx + car.vz * dz) / dd; if (vn > 4) { act({ type: 'tree', k: c.k, i: c.tree }); c.down = 1; crashDmg(car, i, dx / dd, dz / dd, vn * vn * .5); sfx('crash', .7); shake = Math.min(.8, shake + .4); car.vx *= .55; car.vz *= .55; continue; } }
      if (c.down) continue;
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
    for (const o of TRAF) {
      if (Math.abs(o.x - car.x) > 10 || Math.abs(o.z - car.z) > 14) continue;
      const om = MODELS[o.model], or = o.hw * .95, ohl = Math.max(0, o.hl - or);
      for (let j = 0; j < 3; j++) { const oz = o.z + (j - 1) * ohl, dx = cx - o.x, dz = cz - oz, dd = Math.hypot(dx, dz) || 1;
        if (dd >= r + or) continue; const nx = dx / dd, nz = dz / dd, vn = car.vx * nx + (car.vz - o.dir * o.v) * nz;
        if (vn < -.4 && (o.pushT || 0) < performance.now()) { o.pushT = performance.now() + 250; const k = 1.7 * m.mass / (m.mass + om.mass), imp = -vn * k;
          act({ type: 'push', i: o.i, vx: -nx * imp, vz: -nz * imp, yv: (Math.random() - .5) * imp * .4 }); }
        hit(car, i, nx, nz, r + or - dd, 0, o.dir * o.v, Math.min(1, om.mass / m.mass) * .6); }
    }
  }
}
function hit(car, i, nx, nz, pen, ovx, ovz, k) {
  car.x += nx * pen; car.z += nz * pen;
  const vn = (car.vx - ovx) * nx + (car.vz - ovz) * nz; if (vn >= 0) return;
  car.vx -= 1.35 * vn * nx; car.vz -= 1.35 * vn * nz;
  const imp = -vn; if (imp > 4 && dmgCD <= 0) { dmgCD = .35; crashDmg(car, i, nx, nz, (imp - 4) * (imp - 4) * .9 * k); sfx('crash', Math.min(1, imp / 20)); shake = Math.min(.7, shake + imp / 25); }
}
// i: 0 frente, 1 meio, 2 traseira
function crashDmg(car, i, nx, nz, d) {
  const lr = nx * Math.cos(car.h) + nz * Math.sin(car.h);
  let sl = i === 0 ? ['bumperF', 'lightL', 'lightR', 'hood'] : i === 2 ? ['bumperR', 'trunk', 'exhaust', 'spoiler'] : [lr > 0 ? 'doorL' : 'doorR'];
  if (i === 1 && Math.abs(lr) < .5) sl = ['bumperF', 'hood'];
  act({ type: 'dmg', car: car.id, slots: sl, d: Math.min(90, d) });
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
  let mesh = buildPart(p, v.F, slot); const ps = slotPose(v.F, slot, p); mesh.position.set(ps[0], ps[1], ps[2]); mesh.rotation.y += ps[3];
  // capô e tampa traseira abrem numa dobradiça
  if (slot === 'hood' || (slot === 'trunk' && !v.F.bed)) {
    const len = slot === 'hood' ? v.F.hl : v.F.rl, hz = ps[2] + (slot === 'hood' ? len / 2 : -len / 2), piv = new T.Group();
    piv.position.set(0, ps[1], hz); mesh.position.set(0, 0, ps[2] - hz); piv.add(mesh); piv.userData.mats = mesh.userData.mats; piv.userData.lid = slot === 'hood' ? 1 : -1; mesh = piv;
  } else if (slot === 'doorL' || slot === 'doorR') { // porta: dobradiça na frente, abre para fora
    const hz = ps[2] - v.F.dl / 2, piv = new T.Group(); piv.position.set(ps[0], ps[1], hz); mesh.position.set(0, 0, ps[2] - hz); piv.add(mesh);
    piv.userData.mats = mesh.userData.mats; piv.userData.lid = slot === 'doorL' ? -1 : 1; piv.userData.axis = 'y'; mesh = piv;
  }
  if (slot.startsWith('light')) mesh.userData.isLight = 1;
  mesh.traverse(o => { if (!o.userData.t) o.userData.t = 'slot'; o.userData.car = car.id; o.userData.slot = slot; });
  mesh.userData.mats = mesh.userData.mats || []; (WHEEL_SLOTS.includes(slot) ? v.g : v.body).add(mesh); v.slots[slot] = mesh; p.mesh = mesh;
}
function updateCarVis(car, dt) {
  const v = car.vis; if (!v) return; const m = MODELS[car.model];
  v.g.position.set(car.x, 0, car.z); v.g.rotation.set(0, -car.h, 0);
  const far = [200, 330, 460][OPT.view] || 330;
  v.g.visible = Math.abs(car.x - cam.position.x) < far && Math.abs(car.z - cam.position.z) < far; if (!v.g.visible) return;
  let hF = 0, nF = 0, hR = 0, nR = 0, hL = 0, nL = 0, hRt = 0, nRt = 0, sum = 0;
  m.wh.forEach(([s, x, z]) => { const p = part(car, s), h = p ? p.spec.r - m.wheel.r : -m.wheel.r * .8 - m.rh * .5; sum += h;
    if (z < 0) { hF += h; nF++; } else { hR += h; nR++; } if (x < 0) { hL += h; nL++; } else if (x > 0) { hRt += h; nRt++; } });
  const lift = sum / m.wh.length, pitch = Math.atan2(hF / Math.max(1, nF) - hR / Math.max(1, nR), m.L * .64), roll = nL && nRt ? Math.atan2(hRt / nRt - hL / nL, m.W) : 0;
  const tgtRoll = car.flip ? Math.PI / 2 * (car.flipDir || 1) : 0; car.vroll = (car.vroll || 0) + (tgtRoll - (car.vroll || 0)) * Math.min(1, dt * 5);
  v.body.position.y = lift + (car.flip ? m.W * .45 * Math.sin(Math.abs(car.vroll)) : 0); v.body.rotation.set(pitch, 0, roll + car.vroll);
  const vf = car.vf != null ? car.vf : (car.vx || 0) * Math.sin(car.h) - (car.vz || 0) * Math.cos(car.h);
  for (const s of WHEEL_SLOTS) { const w = v.slots[s]; if (!w) continue; w.visible = !car.flip; const p = part(car, s); w.userData.spin && p && (w.userData.spin.rotation.x -= (s.endsWith('L') ? -1 : 1) * vf * dt / p.spec.r); if (FRONT_WHEELS[s]) w.rotation.y = -car.steer; }
  const sw = v.slots.steer; if (sw && sw.userData.spin) sw.userData.spin.rotation.z = -car.steer * 4;
  const sh = v.slots.shifter; if (sh) { sh.rotation.x = car.gear > 0 ? (car.gear % 2 ? -.35 : .35) : car.gear < 0 ? .45 : 0; sh.rotation.z = car.gear > 0 ? (Math.ceil(car.gear / 2) - 2) * .2 : car.gear < 0 ? .3 : 0; }
  for (const s of LIDS) { const l = v.slots[s]; if (l && l.userData.lid) l.rotation[l.userData.axis || 'x'] = l.userData.lid * ((car.lids && car.lids[s]) || 0); }
  v.ctl.hb.rotation.x = car.hb || car.hbOn ? .5 : 0; v.ctl.key.rotation.z = car.eng ? 1.2 : 0;
  v.tail.color.setHex(car.br || car.hb || car.hbOn ? 0xff2020 : car.lt ? 0xa01818 : 0x701010);
  const bat = part(car, 'battery'), on = car.lt && bat && bat.spec.charge > 1;
  ['lightL', 'lightR'].forEach(s => { const l = v.slots[s]; if (l && l.userData.lens) l.userData.lens.color.setHex(on ? (car.lt > 1 ? 0xffffff : 0xfff2c0) : 0xb8b8a8); });
  if (car.eng && (car.hp || 100) < 35 && Math.random() < dt * 8) puff(car);
}
// faíscas (sem roda) e fumaça (lataria acabada)
const SPK = [];
function sparks(car) {
  const m = new T.Mesh(new T.BoxGeometry(.05, .05, .05), new T.MeshBasicMaterial({ color: 0xffc040 }));
  m.position.set(car.x + rnd(-1, 1), .1, car.z + rnd(-1, 1)); S.add(m); SPK.push({ m, vy: rnd(1, 3), vx: rnd(-2, 2), vz: rnd(-2, 2), t: .4, g: 9 });
}
const SMOKE = new T.MeshBasicMaterial({ color: 0x555555, transparent: true, opacity: .45, depthWrite: false });
function puff(car) {
  const F = car.vis.F, ez = F.engZ, m = new T.Mesh(new T.BoxGeometry(.35, .35, .35), SMOKE);
  m.position.set(car.x - Math.sin(car.h) * ez, F.yT + .2, car.z + Math.cos(car.h) * ez); S.add(m); SPK.push({ m, vy: 1.2, vx: rnd(-.3, .3), vz: rnd(-.3, .3), t: 1.6, g: -.5, grow: 1 });
}
function updSparks(dt) { for (let i = SPK.length - 1; i >= 0; i--) { const s = SPK[i]; s.t -= dt; s.vy -= s.g * dt; s.m.position.x += s.vx * dt; s.m.position.y = Math.max(0, s.m.position.y + s.vy * dt); s.m.position.z += s.vz * dt; if (s.grow) s.m.scale.multiplyScalar(1 + dt); if (s.t <= 0) { S.remove(s.m); s.m.geometry.dispose(); SPK.splice(i, 1); } } }
