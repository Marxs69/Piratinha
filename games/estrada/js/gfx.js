// Geometria: carrocerias, peças e auxiliares. Frente do carro = -z, direita = +x.
const T = THREE;
const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0], cl = (v, a, b) => Math.max(a, Math.min(b, v));
const MC = {}, mat = c => MC[c] || (MC[c] = voxMat(new T.MeshLambertMaterial({ color: c })));
const GLASS = new T.MeshPhongMaterial({ color: 0x1c2a38, shininess: 90, transparent: true, opacity: .55 });
const GHOST = new T.MeshBasicMaterial({ color: 0x40ff80, transparent: true, opacity: .28, depthWrite: false });
const CY = (a, b, h, s) => new T.CylinderGeometry(a, b, h, s || 14);
function box(w, h, l, c, x = 0, y = 0, z = 0, p) { const m = new T.Mesh(new T.BoxGeometry(w, h, l), c && c.isMaterial ? c : mat(c)); m.position.set(x, y, z); if (p) p.add(m); return m; }
// material próprio (para destacar peça mirada sem afetar outras)
function pm(c) { return voxMat(new T.MeshLambertMaterial({ color: c })); }

// Medidas derivadas de um modelo (cache)
function frame(m) {
  if (m._F) return m._F;
  const L = m.L, W = m.W, H = m.H, y0 = m.rh, yT = y0 + H, roofY = yT + m.ch, zc0 = m.co - m.cl / 2, zc1 = m.co + m.cl / 2;
  const hl = zc0 + L / 2, rl = L / 2 - zc1, fz = -L / 2 + hl / 2, rz = L / 2 - rl / 2;
  const tilt = { van: [.15, .05], truck: [.12, .05], wagon: [.85, .15], beetle: [1.1, 1.3], micro: [.5, .3], multi: [.75, .2], pickup: [.8, .15], box: [.75, .35], wedge: [1.5, 1.2], coupe: [1.2, 1.1], muscle: [1.1, 1.2] }[m.shape] || [.95, .75];
  const tf = Math.min(m.ch * tilt[0], m.cl * .38), tr = Math.min(m.ch * tilt[1], m.cl * .3);
  const dl = m.shape === 'micro' ? m.cl * .8 : m.shape === 'van' ? .9 : Math.min(m.cl * .6, 1.25);
  const seatZ = zc0 + cl(m.cl * .55, .45, 1.15), seatX = m.shape === 'micro' ? 0 : W * .23;
  const F = { m, L, W, H, y0, yT, roofY, zc0, zc1, hl, rl, fz, rz, tf, tr, dl, seatZ, seatX, bed: !!m.bed, rear: !!m.rear,
    engZ: m.rear ? rz : fz, bay: m.rear ? rl : hl, tankZ: m.rear ? fz : (m.bed ? zc1 + .45 : rz),
    eye: [-seatX, Math.min(y0 + 1.08, roofY - .1), seatZ + .08], eyeP: [seatX, Math.min(y0 + 1.08, roofY - .1), seatZ + .08] };
  return m._F = F;
}
const DEF_F = () => frame(MODELS.gol);

// Posição/rotação de montagem de um slot no carro (coordenadas do corpo)
function slotPose(F, slot, p) {
  const m = F.m;
  switch (slot) {
    case 'engine': return [0, F.y0 + .05, F.engZ, 0];
    case 'gearbox': return [F.W / 2 - .2, F.y0 + .05, F.engZ + (F.rear ? -1 : 1) * F.bay * .22, 0];
    case 'battery': return [-(F.W / 2 - .2), F.y0 + .05, F.engZ - (F.rear ? -1 : 1) * F.bay * .22, 0];
    case 'tank': return [0, F.y0 + .05, F.tankZ, 0];
    case 'hood': return [0, F.yT + .03, F.fz, 0];
    case 'trunk': return F.bed ? [0, F.y0 + F.H / 2 + .05, F.L / 2 + .02, 0] : [0, F.yT + .03, F.rz, 0];
    case 'doorL': return [-(F.W / 2 + .01), F.y0 + .06 + F.H * .45, F.zc0 + F.dl / 2, 0];
    case 'doorR': return [F.W / 2 + .01, F.y0 + .06 + F.H * .45, F.zc0 + F.dl / 2, Math.PI];
    case 'bumperF': return [0, F.y0 + .1, -F.L / 2 - .06, 0];
    case 'bumperR': return [0, F.y0 + .1, F.L / 2 + .06, Math.PI];
    case 'lightL': return [-(F.W / 2 - .27), F.y0 + F.H * .66, -F.L / 2 - .03, 0];
    case 'lightR': return [F.W / 2 - .27, F.y0 + F.H * .66, -F.L / 2 - .03, 0];
    case 'spoiler': return [0, F.yT + .03, F.L / 2 - Math.min(F.rl * .4, .35), 0];
    case 'exhaust': return [F.W * .28, F.y0 - .02, F.L / 2 - .25, 0];
    case 'seatD': return [-F.seatX, F.y0 + .08, F.seatZ, 0];
    case 'seatP': return [F.seatX, F.y0 + .08, F.seatZ, 0];
    case 'steer': return [-F.seatX, F.yT + .04, F.seatZ - .5, 0];
    case 'shifter': return [m.shape === 'micro' ? .2 : 0, F.y0 + .21, F.seatZ - .42, 0];
    case 'radiator': return [0, F.y0 + .16, F.engZ + (F.rear ? 1 : -1) * F.bay * .38, 0];
    case 'cpu': case 'ram1': case 'ram2': case 'gpu': { const o = { cpu: [0, .07, -.12], ram1: [.16, .07, .1], ram2: [.23, .07, .1], gpu: [-.15, .07, .14] }[slot]; return [o[0], F.y0 + .05 + o[1], F.engZ + o[2], 0]; }
  }
  // rodas
  const w = m.wh.find(w => w[0] === slot), r = p && p.spec ? p.spec.r : m.wheel.r, ww = p && p.spec ? p.spec.w : m.wheel.w;
  return [w[1] * (F.W / 2 - ww / 2 + .03), r, w[2] * F.L, 0];
}

function wheelMesh(sp, mt) {
  const g = new T.Group(), spin = new T.Group(); g.add(spin);
  const tm = mt('tire', 0x15161a), rm = mt('rim', sp.rim);
  const tire = new T.Mesh(CY(sp.r, sp.r, sp.w, 18), tm); tire.rotation.z = Math.PI / 2; spin.add(tire);
  const d = new T.Mesh(CY(sp.r * .62, sp.r * .62, sp.w + .02, 16), sp.spk ? mt('hub', 0x222428) : rm); d.rotation.z = Math.PI / 2; spin.add(d);
  for (let i = 0; i < sp.spk; i++) { const b = new T.Mesh(new T.BoxGeometry(sp.w + .04, sp.r * 1.18, .05), rm); b.rotation.x = i * Math.PI / sp.spk; spin.add(b); }
  if (sp.off) for (let i = 0; i < 10; i++) { const b = new T.Mesh(new T.BoxGeometry(sp.w + .02, .06, .08), tm); b.position.set(0, Math.cos(i * .628) * sp.r, Math.sin(i * .628) * sp.r); b.rotation.x = -i * .628; spin.add(b); }
  g.userData.spin = spin; return g;
}

// Constrói a malha de uma peça. F = medidas do carro onde vai (ou do carro de origem, no chão/na mão).
function buildPart(p, F, slot) {
  F = F || DEF_F();
  const g = new T.Group(), mats = [], s = p.spec || {}, col = p.color != null ? p.color : PRIMER;
  const mt = (k, c) => { const x = pm(c); mats.push(x); return x; };
  const B = (w, h, l, m, x, y, z, par) => { const o = new T.Mesh(new T.BoxGeometry(w, h, l), m); o.position.set(x || 0, y || 0, z || 0); (par || g).add(o); return o; };
  const wear = c => c;
  switch (p.kind) {
    case 'motor': {
      if (s.mobo) { // placa-mãe LGA1155
        B(.62, .04, .72, mt('pcb', 0x1f6b2e), 0, .02, 0); B(.14, .03, .14, mt('sk', 0xb8bcc2), 0, .055, -.12);
        B(.1, .08, .4, mt('io', 0x2a2a2a), -.26, .06, -.05); [.13, .2, .27].forEach(x => B(.02, .03, .42, mt('dm', 0x111111), x, .05, .1));
        for (let i = 0; i < 6; i++) { const c = new T.Mesh(CY(.018, .018, .05, 8), mt('cap', 0x2a4fb0)); c.position.set(-.05 + i * .045, .045, -.28); g.add(c); }
        B(.3, .02, .05, mt('pci', 0x111111), -.15, .045, .14); break;
      }
      const big = s.tq > 1000 ? 1.45 : s.tq < 20 ? .45 : 1, inl = s.inline || s.cyl <= 4, n = inl ? s.cyl : s.cyl / 2;
      const len = (n * .12 + .22) * big, wid = (inl ? .42 : .62) * big, hh = .3 * big, blk = mt('b', wear(0x5a5e63)), hd = mt('h', s.c);
      B(wid, hh, len, blk, 0, hh / 2, 0);
      if (inl) { B(wid * .62, .11 * big, len * .86, hd, 0, hh + .05 * big, 0); for (let i = 0; i < n; i++) B(.04, .06, .04, mt('pl', 0x111111), 0, hh + .13 * big, (i - (n - 1) / 2) * len * .8 / n); }
      else [-1, 1].forEach(sd => { const h = B(wid * .38, .12 * big, len * .86, hd, sd * wid * .28, hh + .04 * big, 0); h.rotation.z = -sd * .5; });
      if (s.air) { const f = new T.Mesh(CY(.17 * big, .17 * big, .12, 16), mt('f', 0x3a3d42)); f.rotation.x = Math.PI / 2; f.position.set(0, hh + .1, -len / 2 - .02); g.add(f); }
      if (s.turbo) for (let i = 0; i < s.turbo; i++) { const tb = new T.Mesh(CY(.09, .09, .16, 12), mt('t', 0xd8701a)); tb.rotation.z = Math.PI / 2; tb.position.set((i ? -1 : 1) * (wid / 2 + .08), hh * .6, len * .2); g.add(tb); }
      if (s.blower) { B(.32, .18, .3, mt('bl', 0xc8ccd2), 0, hh + .2, 0); B(.26, .12, .2, mt('sc', 0x222222), 0, hh + .36, 0); }
      break;
    }
    case 'cambio': {
      const n = GB[s.gb].r.length; B(.28, .24, .5, mt('c', wear(0x4a4e54)), 0, .12, 0);
      for (let i = 0; i < Math.min(n, 8); i++) B(.3, .03, .03, mt('r', 0x8a8f96), 0, .2, -.2 + i * .055); break;
    }
    case 'bateria': {
      if (s.psu) { B(.3, .16, .28, mt('p', 0x2b2d31), 0, .08, 0); const f = new T.Mesh(CY(.1, .1, .02, 14), mt('f', 0x111111)); f.position.set(0, .165, 0); g.add(f); B(.06, .04, .02, mt('w', 0xd8d8d8), .1, .1, .145); break; }
      B(.26, .2, .18, mt('b', 0x17181a), 0, .1, 0); B(.26, .04, .05, mt('l', s.cap > 80 ? 0xd4a72c : s.cap > 50 ? 0x2a6fd0 : 0x3aa860), 0, .17, 0);
      B(.04, .04, .04, mt('p', 0xd02020), .08, .22, -.05); B(.04, .04, .04, mt('n', 0x111111), -.08, .22, -.05); break;
    }
    case 'tanque': { const w = Math.min(.8, .3 + s.fl.cap / 200), l = Math.min(.9, .3 + s.fl.cap / 150); B(w, .22, l, mt('t', 0x50555a), 0, .11, 0); B(.08, .06, .08, mt('c', 0x111111), w / 2 - .08, .25, -l / 2 + .08); break; }
    case 'galao': { B(.34, .38, .17, mt('g', 0xc81e1e), 0, .19, 0); B(.2, .06, .05, mt('h', 0x8a1010), 0, .42, 0); B(.05, .1, .05, mt('b', 0x222222), .13, .42, 0); fluidBar(g, s.fl, .36, .18, .09); break; }
    case 'garrafa': { const b = new T.Mesh(CY(.05, .05, .26, 10), new T.MeshPhongMaterial({ color: s.fl.amt > .05 ? FLUIDS[s.fl.ft] || 0x88aacc : 0xcfe6f0, transparent: true, opacity: .7 })); b.position.y = .13; g.add(b);
      const c = new T.Mesh(CY(.025, .025, .04, 8), mt('c', 0x2a6fd0)); c.position.y = .28; g.add(c); break; }
    case 'lata': { B(.16, .26, .09, mt('l', 0xe8c020), 0, .13, 0); B(.04, .06, .04, mt('b', 0x222222), .05, .28, 0); B(.17, .08, .1, mt('e', 0x1a1a1a), 0, .14, 0); break; }
    case 'chave': { B(.04, .02, .32, mt('k', 0xb8bcc2), 0, .01, 0); const r = new T.Mesh(new T.TorusGeometry(.04, .015, 6, 12, 4.6), mt('k2', 0xb8bcc2)); r.rotation.x = Math.PI / 2; r.position.set(0, .01, -.18); g.add(r); B(.05, .025, .05, mt('k3', 0xb8bcc2), 0, .01, .18); break; }
    case 'radiador': { B(.62, .4, .07, mt('r', 0x5a5e63), 0, .2, 0); for (let i = 0; i < 6; i++) B(.6, .015, .075, mt('f', 0x8a8f96), 0, .04 + i * .065, 0); B(.05, .06, .05, mt('c', 0x111111), .24, .43, 0); fluidBar(g, s.fl, .66, .24, -.05); break; }
    case 'alavanca': { const st = new T.Mesh(CY(.012, .012, .26, 6), mt('a', 0x222222)); st.position.y = .13; g.add(st); const k = new T.Mesh(new T.SphereGeometry(.04, 10, 8), mt('k', s.c)); k.position.y = .27; g.add(k); B(.1, .03, .1, mt('b', 0x1a1a1a), 0, .015, 0); break; }
    case 'processador': { B(.12, .015, .12, mt('p', 0x2a7a3a), 0, .008, 0); B(.09, .02, .09, mt('h', 0xc8ccd2), 0, .025, 0); B(.11, .06, .11, mt('fan', 0x333333), 0, .065, 0); break; }
    case 'memoria': { B(.02, .1, .4, mt('m', 0x1f6b2e), 0, .05, 0); for (let i = 0; i < 4; i++) B(.03, .05, .06, mt('c', 0x111111), 0, .05, -.15 + i * .1); break; }
    case 'placavideo': { B(.32, .04, .17, mt('g', 0x2a2d31), 0, .02, 0); [-.08, .08].forEach(x => { const f = new T.Mesh(CY(.06, .06, .015, 12), mt('f', 0x111111)); f.position.set(x, .045, 0); g.add(f); }); B(.32, .01, .03, mt('d', 0xd4a72c), 0, .005, .1); break; }
    case 'roda': { const w = wheelMesh(s, mt); g.add(w); g.userData.spin = w.userData.spin; if (slot && slot.endsWith('L')) w.rotation.y = Math.PI; break; }
    case 'banco': {
      const c = mt('s', s.c); B(.48, .12, .5, c, 0, .12, 0); const bk = B(.48, .62, .1, c, 0, .48, .26); bk.rotation.x = .18;
      B(.28, .14, .08, c, 0, .86, .32);
      if (s.race) [-1, 1].forEach(sd => B(.06, .4, .4, mt('r', 0x111111), sd * .25, .35, .12));
      break;
    }
    case 'volante': {
      const spin = new T.Group(); g.add(spin); const c = mt('v', s.c);
      const tr = new T.Mesh(new T.TorusGeometry(s.race ? .15 : .18, .022, 6, 22), c); spin.add(tr);
      B(.07, .07, .05, mt('h', s.race ? 0xd4a72c : 0x2a2a2a), 0, 0, 0, spin); B(.3, .03, .02, c, 0, -.02, 0, spin); B(.03, .16, .02, c, 0, -.08, 0, spin);
      const col2 = new T.Mesh(CY(.03, .03, .35, 8), mt('k', 0x222222)); col2.rotation.x = Math.PI / 2; col2.position.z = -.18; g.add(col2);
      g.userData.spin = spin; g.rotation.x = -.42; break;
    }
    case 'capo': {
      const c = mt('c', wear(col)); B(F.W * .96, .05, F.hl * .97, c, 0, 0, 0);
      if (s.scoop) B(.42, .1, Math.min(.5, F.hl * .4), mt('s', 0x1a1a1a), 0, .07, -F.hl * .1);
      if (s.stripe) B(.4, .055, F.hl * .97, mt('w', 0xffffff), 0, .003, 0);
      break;
    }
    case 'portamalas': {
      const c = mt('c', wear(col));
      if (F.bed) { B(F.W * .94, F.H, .06, c, 0, 0, 0); B(F.W * .3, .05, .03, mt('m', 0x222222), 0, F.H * .3, .04); }
      else B(F.W * .96, .05, F.rl * .97, c, 0, 0, 0);
      break;
    }
    case 'porta': {
      const c = mt('c', wear(col)), ch = F.m.ch * (F.m.shape === 'van' ? .55 : .78);
      B(.06, F.H * .9, F.dl, c, 0, 0, 0); B(.03, ch, F.dl * .9, GLASS, 0, F.H * .45 + ch / 2, 0);
      B(.05, .04, F.dl, c, 0, F.H * .45 + ch, 0); B(.05, ch, .04, c, 0, F.H * .45 + ch / 2, F.dl / 2 - .02);
      B(.03, .04, .16, mt('h', 0x222222), -.04, F.H * .25, F.dl * .3);
      break;
    }
    case 'parachoque': {
      const c = mt('c', s.st === 'c' ? 0xd8dde2 : s.st === 'p' ? wear(col) : 0x1e1f22); B(F.W * 1.03, .2, .16, c, 0, 0, 0);
      if (s.st === 'c') B(F.W * .3, .1, .06, mt('pl', 0xf2f2f2), 0, .02, -.1);
      break;
    }
    case 'farol': {
      const lens = new T.MeshBasicMaterial({ color: 0xb8b8a8 }); g.userData.lens = lens; const hs = mt('h', s.st === 'round' ? 0xd8dde2 : 0x2a2a2a);
      if (s.st === 'round') { const r = new T.Mesh(CY(.12, .12, .07, 16), hs); r.rotation.x = Math.PI / 2; g.add(r); const l = new T.Mesh(CY(.1, .1, .08, 16), lens); l.rotation.x = Math.PI / 2; l.position.z = -.01; g.add(l); }
      else if (s.st === 'slim') { B(.4, .08, .07, hs, 0, 0, 0); B(.36, .05, .08, lens, 0, 0, -.01); }
      else if (s.st === 'pop') { B(.32, .1, .08, mt('p', col), 0, 0, 0); B(.28, .03, .09, lens, 0, -.03, -.01); }
      else { B(.36, .16, .07, hs, 0, 0, 0); B(.32, .12, .08, lens, 0, 0, -.01); }
      break;
    }
    case 'aerofolio': {
      const c = mt('c', s.st === 'wing' && p.model === 'loja' ? 0x1a1a1a : wear(col)), W = F.W;
      if (s.st === 'duck') { const d = B(W * .85, .06, .28, c, 0, .04, 0); d.rotation.x = -.25; }
      else { const hgt = s.st === 'big' ? .42 : s.st === 'loop' ? .3 : .3;[-1, 1].forEach(sd => B(.06, hgt, .16, c, sd * W * .32, hgt / 2, 0)); const w = B(W * (s.st === 'big' ? 1 : .92), .05, s.st === 'big' ? .45 : .36, c, 0, hgt, 0); w.rotation.x = -.12;
        if (s.st === 'big') [-1, 1].forEach(sd => B(.04, .2, .45, c, sd * W * .5, hgt + .05, 0)); }
      break;
    }
    case 'escape': {
      for (let i = 0; i < (s.tips || 1); i++) { const x = (i - ((s.tips || 1) - 1) / 2) * .14; const pp = new T.Mesh(CY(.045, .045, .7, 10), mt('p', 0x3a3a3a)); pp.rotation.x = Math.PI / 2; pp.position.set(x, 0, 0); g.add(pp);
        const tip = new T.Mesh(CY(.06, .06, .14, 12), mt('t', 0xd8dde2)); tip.rotation.x = Math.PI / 2; tip.position.set(x, 0, .38); g.add(tip); }
      break;
    }
  }
  voxify(g); g.userData.mats = mats; return g;
}

// Chassi (carroceria fixa + interior). Devolve {body, ctl, tail}
function buildChassis(car) {
  const m = MODELS[car.model], F = frame(m), body = new T.Group(), bm = mat(car.color), top = m.top ? mat(m.top) : bm, dark = mat(0x26292d), ctl = {};
  const W = F.W, H = F.H, y0 = F.y0, yT = F.yT, wt = .05;
  const B = (w, h, l, c, x, y, z) => box(w, h, l, c, x, y, z, body);
  // baias dianteira e traseira (banheira aberta, tampada pelo capô/porta-malas)
  const tub = (zc, len, open, wood) => {
    const wc = wood ? mat(0x8a5a2b) : bm, hh = wood ? H + .45 : H, yy = y0 + hh / 2;
    B(W, .06, len, dark, 0, y0 + .03, zc);
    [-1, 1].forEach(s => B(wt, hh, len, wc, s * (W / 2 - wt / 2), yy, zc));
    if (open !== 'front') B(W, hh, wt, wc, 0, yy, zc - len / 2 + wt / 2);
    if (open !== 'back') B(W, hh, wt, wc, 0, yy, zc + len / 2 - wt / 2);
  };
  if (F.hl > .05) tub(F.fz, F.hl, null);
  if (F.rl > .05) tub(F.rz, F.rl, F.bed ? 'back' : null, m.wood);
  // cabine
  B(W, .08, m.cl, dark, 0, y0 + .04, m.co);
  [-1, 1].forEach(s => B(.06, .18, m.cl, bm, s * (W / 2 - .03), y0 + .09, m.co));
  const rs0 = F.zc0 + F.dl, rsl = F.zc1 - rs0; // painel lateral atrás da porta
  if (rsl > .08) [-1, 1].forEach(s => { B(.06, H, rsl, bm, s * (W / 2 - .03), y0 + H / 2, rs0 + rsl / 2); const gl = m.ch - .06; if (rsl - F.tr > .1) { B(.03, gl * .8, rsl - F.tr * .8, GLASS, s * (W / 2 - .04), yT + gl * .42, rs0 + (rsl - F.tr * .8) / 2); } });
  // para-brisa, teto, vidro traseiro e colunas
  const ws = new T.Mesh(new T.BoxGeometry(W * .9, Math.hypot(m.ch, F.tf), .04), GLASS); ws.position.set(0, yT + m.ch / 2, F.zc0 + F.tf / 2); ws.rotation.x = Math.atan2(F.tf, m.ch); body.add(ws);
  const rg = new T.Mesh(new T.BoxGeometry(W * .9, Math.hypot(m.ch, F.tr), .04), GLASS); rg.position.set(0, yT + m.ch / 2, F.zc1 - F.tr / 2); rg.rotation.x = -Math.atan2(F.tr, m.ch); body.add(rg);
  const rlen = m.cl - F.tf - F.tr; B(W * .94, .07, Math.max(.2, rlen), top, 0, F.roofY, F.zc0 + F.tf + rlen / 2);
  [-1, 1].forEach(s => {
    const a = new T.Mesh(new T.BoxGeometry(.06, Math.hypot(m.ch, F.tf), .07), top); a.position.set(s * (W / 2 - .05), yT + m.ch / 2, F.zc0 + F.tf / 2); a.rotation.x = ws.rotation.x; body.add(a);
    const c = new T.Mesh(new T.BoxGeometry(.06, Math.hypot(m.ch, F.tr), .1), top); c.position.set(s * (W / 2 - .05), yT + m.ch / 2, F.zc1 - F.tr / 2); c.rotation.x = rg.rotation.x; body.add(c);
    B(.06, m.ch, .07, top, s * (W / 2 - .05), yT + m.ch / 2, rs0);
  });
  // painel, console, banco traseiro
  B(W * .92, .2, .34, mat(0x1d1f23), 0, yT - .06, F.zc0 + .2);
  const gauge = new T.Mesh(new T.PlaneGeometry(.32, .12), new T.MeshBasicMaterial({ color: 0x0a0f14 })); gauge.position.set(-F.seatX, yT + .045, F.zc0 + .37); gauge.rotation.x = -1.1; body.add(gauge);
  if (m.shape !== 'micro') B(.2, .14, .7, mat(0x1d1f23), 0, y0 + .14, F.seatZ - .3);
  if (F.zc1 - F.seatZ > 1.05 && m.shape !== 'truck') { B(W * .86, .14, .5, mat(0x34363b), 0, y0 + .2, F.seatZ + .9); B(W * .86, .55, .1, mat(0x34363b), 0, y0 + .5, F.seatZ + 1.15); }
  // controles internos (clicáveis pelo motorista)
  const cx = m.shape === 'micro' ? .2 : 0;
  ctl.hb = new T.Group(); ctl.hb.position.set(cx + .06, y0 + .22, F.seatZ - .05); body.add(ctl.hb);
  { const lv = box(.04, .04, .3, 0x333333, 0, .02, -.13, ctl.hb); box(.05, .05, .08, 0xb01818, 0, .02, -.27, ctl.hb); }
  ctl.key = box(.05, .05, .03, 0xd4a72c, -F.seatX + .2, yT - .1, F.zc0 + .38, body);
  ctl.lights = new T.Mesh(CY(.025, .025, .03, 10), mat(0x5a8ad0)); ctl.lights.rotation.x = Math.PI / 2; ctl.lights.position.set(-F.seatX - .26, yT, F.zc0 + .38); body.add(ctl.lights);
  for (const k in ctl) ctl[k].traverse(o => o.userData = { t: 'ctl', c: k, car: car.id });
  // lanternas
  const tail = new T.MeshBasicMaterial({ color: 0x801010 });
  [-1, 1].forEach(s => box(.3, .12, .04, tail, s * (W / 2 - .22), y0 + H * .72, F.L / 2 + (F.bed ? .02 : .01), body));
  // detalhes por forma
  if (m.shape === 'beetle' || m.shape === 'van' || m.shape === 'truck') m.wh.forEach(w => { const f = new T.Mesh(new T.CylinderGeometry(m.wheel.r + .1, m.wheel.r + .1, m.wheel.w + .14, 16, 1, false, 0, Math.PI), bm); f.rotation.z = Math.PI / 2; f.position.set(w[1] * (W / 2 - m.wheel.w / 2 + .03), m.wheel.r, w[2] * F.L); body.add(f); });
  if (m.shape === 'beetle') [-1, 1].forEach(s => B(.18, .05, F.L * .32, mat(0x222222), s * (W / 2 + .06), y0 + .05, 0));
  if (m.shape === 'truck') { B(W * .7, H * .7, .06, mat(0xd8dde2), 0, y0 + H * .55, -F.L / 2 - .01); }
  if (m.shape === 'multi') B(W * .92, .18, .4, bm, 0, yT + .09, F.zc0 + .2);
  if (m.shape === 'van') B(W * .5, .35, .02, top, 0, y0 + H * .6, -F.L / 2 - .01);
  if (m.rack) [-1, 1].forEach(s => B(.04, .05, rlen * .8, 0x888888, s * W * .36, F.roofY + .07, F.zc0 + F.tf + rlen / 2));
  if (m.key === 'vecao') { box(.02, .7, .02, 0x222222, -W * .3, F.roofY + .35, F.zc1 - F.tr - .1, body); const ball = new T.Mesh(new T.SphereGeometry(.05, 8, 6), mat(0x7cff5a)); ball.position.set(-W * .3, F.roofY + .72, F.zc1 - F.tr - .1); body.add(ball); }
  if (m.stripe) B(.4, .075, Math.max(.2, rlen), 0xffffff, 0, F.roofY + .003, F.zc0 + F.tf + rlen / 2);
  voxify(body); body.traverse(o => { if (!o.userData.t) o.userData = { t: 'car', car: car.id }; });
  return { body, ctl, tail };
}

// barrinha com o nível do líquido (vista na peça)
function fluidBar(g, fl, h, x, z) { if (!fl) return; const k = fl.cap ? fl.amt / fl.cap : 0; if (k <= 0) return; const b = new T.Mesh(new T.BoxGeometry(.012, h * k, .03), new T.MeshBasicMaterial({ color: FLUIDS[fl.ft] || 0x888888 })); b.position.set(x, h * k / 2 + .01, z); g.add(b); }
// Texto em placa (canvas)
const TXC = {};
function textTex(txt, bg, fg, w = 256, h = 64) {
  const k = txt + bg + fg + w + h; if (TXC[k]) return TXC[k];
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = 'bold ' + Math.floor(h * .55) + 'px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, h / 2 + 2);
  return TXC[k] = new T.CanvasTexture(c);
}
function label(txt, bg, fg, w, h, x, y, z, ry, par) { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: textTex(txt, bg, fg, 512, Math.round(512 * h / w)), side: T.FrontSide })); m.position.set(x, y, z); m.rotation.y = ry || 0; par.add(m); return m; }
