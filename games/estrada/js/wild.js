/* Vida selvagem: cervos e vacas nas regiões de animais. Só o anfitrião simula; os outros recebem posições (msg 'an').
   Atropelar dá dinheiro a quem dirigia e amassa o carro. */
const ANIM = new Map();
let AID = 1, anSendT = 0;
const ANIM_K = { cervo: { r: .55, len: 1.5, walk: 1.6, run: 10, pay: 120, dmg: 14, mass: 90 }, vaca: { r: .8, len: 2.2, walk: .9, run: 2.5, pay: 200, dmg: 32, mass: 600 } };

function animalMesh(k) {
  const g = new T.Group(), cow = k === 'vaca', c = cow ? 0xf2f0ea : 0x8a5a32, L = [];
  const W = cow ? .75 : .45, H = cow ? .8 : .55, len = cow ? 1.9 : 1.25, legH = cow ? .75 : .85;
  box(W, H, len, c, 0, legH + H / 2, 0, g);
  if (cow) { [[.2, .2, -.3], [-.25, .1, .35], [.3, -.1, .5]].forEach(([x, y, z]) => box(W * .52, H * .5, .4, 0x1a1a1a, x * W, legH + H / 2 + y, z, g)); box(.3, .2, .3, 0xf0b0b0, 0, legH - .05, .45, g); }
  const nk = box(W * .45, cow ? .4 : .55, .3, c, 0, legH + H + (cow ? 0 : .15), -len / 2 - .05, g); nk.rotation.x = cow ? 0 : -.4;
  box(W * .55, cow ? .4 : .28, cow ? .5 : .42, cow ? 0xf2f0ea : 0x7a4a28, 0, legH + H + (cow ? .05 : .4), -len / 2 - (cow ? .35 : .3), g);
  box(W * .4, .15, .12, cow ? 0xe0a0a0 : 0x222222, 0, legH + H + (cow ? -.05 : .35), -len / 2 - (cow ? .62 : .52), g);
  if (cow) [-1, 1].forEach(s => box(.06, .14, .06, 0xe8e0c8, s * .2, legH + H + .32, -len / 2 - .3, g));
  else [-1, 1].forEach(s => { const a = box(.04, .4, .04, 0x5a3a20, s * .12, legH + H + .75, -len / 2 - .25, g); a.rotation.z = s * .4; box(.25, .04, .04, 0x5a3a20, s * .22, legH + H + .9, -len / 2 - .25, g); });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new T.Group(); p.position.set(x * W * .35, legH, z * len * .38); g.add(p); box(cow ? .16 : .09, legH, cow ? .16 : .09, cow ? 0xf2f0ea : 0x7a4a28, 0, -legH / 2, 0, p); L.push(p); }
  g.userData.L = L; g.traverse(o => { if (o.isMesh) o.userData = { t: 'animal' }; }); return g;
}
function addAnimal(id, k, x, z, h) { const a = { id, k, x, z, h, v: 0, st: 0, tx: x, tz: z, t: rnd(1, 5), home: chunkOf(z), ph: rnd(0, 6), g: animalMesh(k), dt: 0 }; a.g.position.set(x, 0, z); S.add(a.g); ANIM.set(id, a); return a; }
function removeAnimal(id) { const a = ANIM.get(id); if (!a) return; S.remove(a.g); a.g.traverse(o => o.geometry && o.geometry.dispose()); ANIM.delete(id); }
function wildClear() { for (const id of [...ANIM.keys()]) removeAnimal(id); }

// posições de todos os jogadores (pé ou carro)
// posição mais recente de um jogador (a recebida pela rede vale mesmo com a aba do anfitrião escondida)
function plPos(p) { const c = p.car && CARS.get(p.car); if (c) return [c.tx != null && c.driver !== ME ? c.tx : c.x, c.tz != null && c.driver !== ME ? c.tz : c.z, Math.hypot(c.vx || 0, c.vz || 0)]; return p.id === ME ? [me.x, me.z, 0] : [p.tx != null ? p.tx : p.x, p.tz != null ? p.tz : p.z, 0]; }
function playerSpots() { return [...PLAYERS.values()].map(plPos); }
let wildSpawnT = 0;
function wildStep(dt) {
  if (!IS_HOST) return; const P = playerSpots();
  wildSpawnT -= dt;
  if (wildSpawnT <= 0) { wildSpawnT = 2;
    const want = new Set(); P.forEach(([, z]) => { const kc = chunkOf(z); for (let k = kc - 1; k <= kc + 1; k++) if (chunkInfo(k).anim) want.add(k); });
    for (const k of want) { let n = 0; for (const a of ANIM.values()) if (a.home === k && a.st !== 3) n++;
      for (let q = 0; q < 4 && n < 7; q++) { const cow = Math.random() < .45, x = (Math.random() < .5 ? -1 : 1) * rnd(18, 70), z = k * CH + rnd(10, CH - 10);
        if (!P.some(([px, pz]) => Math.hypot(px - x, pz - z) < 45)) { addAnimal('a' + (AID++), cow ? 'vaca' : 'cervo', x, z, rnd(0, 6)); n++; } } }
    for (const a of [...ANIM.values()]) if (!P.some(([, z]) => Math.abs(chunkOf(z) - a.home) <= 2)) removeAnimal(a.id);
  }
  for (const a of ANIM.values()) {
    if (a.st === 3) { a.dt += dt; if (a.dt > 40) removeAnimal(a.id); continue; }
    const K = ANIM_K[a.k];
    // cervo foge de carro rápido perto
    let flee = null; if (a.k === 'cervo') for (const [px, pz, v] of P) if (v > 6 && Math.hypot(px - a.x, pz - a.z) < 28) flee = [px, pz];
    if (flee) { const dx = a.x - flee[0], dz = a.z - flee[1], d = Math.hypot(dx, dz) || 1; a.tx = a.x + dx / d * 20; a.tz = a.z + dz / d * 20; a.st = 2; a.t = 2; }
    a.t -= dt;
    if (a.t <= 0) { if (a.st === 1 || Math.random() < .4) { a.st = 0; const cross = Math.random() < .3; a.tx = cross ? -Math.sign(a.x) * rnd(15, 60) : a.x + rnd(-20, 20); a.tz = cl(a.z + rnd(-25, 25), a.home * CH + 5, (a.home + 1) * CH - 5); a.t = rnd(8, 20); } else { a.st = 1; a.t = rnd(3, 9); } }
    if (a.st !== 1) { const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz), sp = a.st === 2 ? K.run : K.walk;
      if (d < .5) { a.st = 1; a.t = rnd(2, 6); a.v = 0; }
      else { const th = Math.atan2(dx, -dz); a.h += Math.atan2(Math.sin(th - a.h), Math.cos(th - a.h)) * Math.min(1, dt * 3); a.v = sp; a.x += Math.sin(a.h) * sp * dt; a.z -= Math.cos(a.h) * sp * dt; }
    } else a.v = 0;
  }
}
// anfitrião manda as posições ~4×/s
function wildTick(dt, force) {
  if (NET.mode !== 'host') return; anSendT += dt; if (anSendT < .25 && !force) return; anSendT = 0;
  const d = []; for (const a of ANIM.values()) d.push([a.id, a.k === 'vaca' ? 1 : 0, Math.round(a.x * 10), Math.round(a.z * 10), Math.round(a.h * 100), a.st, Math.round(a.v * 10)]);
  netBroadcast({ m: 'an', d });
}
function wildRecv(m) {
  if (!m || !Array.isArray(m.d)) return; const seen = new Set();
  for (const [id, k, x, z, h, st, v] of m.d) { if (typeof id !== 'string') continue; seen.add(id); let a = ANIM.get(id); if (!a) a = addAnimal(id, k ? 'vaca' : 'cervo', x / 10, z / 10, h / 100);
    a.nx = x / 10; a.nz = z / 10; a.nh = h / 100; if (a.st !== 3 && st === 3) a.fall = 0; a.st = st; a.v = v / 10; }
  for (const id of [...ANIM.keys()]) if (!seen.has(id)) removeAnimal(id);
}
function killAnimal(id, pid) { const a = ANIM.get(id); if (!a || a.st === 3) return false; a.st = 3; a.dt = 0; a.fall = 0; a.v = 0; sfx('thud', .8); return true; }
// visual: anda, cai de lado quando morre
function wildVisual(dt) {
  for (const a of ANIM.values()) {
    if (!IS_HOST && a.nx != null && a.st !== 3) { const k = Math.min(1, dt * 6); a.nx += Math.sin(a.nh) * a.v * dt; a.nz -= Math.cos(a.nh) * a.v * dt; a.x += (a.nx - a.x) * k; a.z += (a.nz - a.z) * k; a.h += Math.atan2(Math.sin(a.nh - a.h), Math.cos(a.nh - a.h)) * k; }
    a.g.position.set(a.x, 0, a.z); a.g.rotation.y = -a.h;
    if (a.st === 3) { a.fall = Math.min(1, (a.fall || 0) + dt * 3); a.g.rotation.z = a.fall * Math.PI / 2; a.g.position.y = a.fall * ANIM_K[a.k].r * .6; }
    a.ph += dt * a.v * 3; const sw = a.v > 0 && a.st !== 3 ? Math.sin(a.ph) * .5 : 0; a.g.userData.L.forEach((l, i) => l.rotation.x = (i % 3 === 0 ? sw : -sw));
    a.g.visible = Math.abs(a.z - cam.position.z) < 300;
  }
}
// o motorista local confere atropelamentos
function hitAnimals(car) {
  const m = MODELS[car.model], fx = Math.sin(car.h), fz = -Math.cos(car.h), sp = Math.abs(car.vf || 0);
  for (const a of ANIM.values()) {
    if (a.st === 3 || Math.abs(a.x - car.x) > 8 || Math.abs(a.z - car.z) > 8) continue;
    const K = ANIM_K[a.k], dx = a.x - car.x, dz = a.z - car.z, lf = dx * fx + dz * fz, lr = dx * Math.cos(car.h) + dz * Math.sin(car.h);
    if (Math.abs(lf) > m.L / 2 + K.r || Math.abs(lr) > m.W / 2 + K.r) continue;
    if (sp > 3) {
      act({ type: 'kill', id: a.id }); a.st = 3; a.fall = 0;
      const pay = Math.round(K.pay * Math.min(1.6, sp / 15)); money += pay; toast(t('roadkill', t(a.k), pay)); sfx('cash', .5);
      const k = Math.min(1, K.mass / (MODELS[car.model].mass + K.mass)) * (a.k === 'vaca' ? 1.2 : .5); car.vx *= 1 - k * .6; car.vz *= 1 - k * .6;
      crashDmg(car, lf > 0 ? 0 : 2, -dx, -dz, K.dmg * sp / 10); shake = Math.min(.8, shake + .4);
    } else { const d = Math.hypot(dx, dz) || 1; car.x -= dx / d * .05; car.z -= dz / d * .05; car.vx *= .8; car.vz *= .8; }
  }
}
