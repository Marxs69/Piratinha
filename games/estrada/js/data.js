// Dados: carros (inspirados em carros reais, nomes de paródia), câmbios, slots e loja.
const SLOT = {
  engine: 'motor', gearbox: 'cambio', battery: 'bateria', tank: 'tanque',
  wFL: 'roda', wFR: 'roda', wRL: 'roda', wRR: 'roda', wF: 'roda', wR: 'roda',
  seatD: 'banco', seatP: 'banco', steer: 'volante',
  hood: 'capo', trunk: 'portamalas', doorL: 'porta', doorR: 'porta',
  bumperF: 'parachoque', bumperR: 'parachoque', lightL: 'farol', lightR: 'farol',
  spoiler: 'aerofolio', exhaust: 'escape',
};
const WHEEL_SLOTS = ['wFL', 'wFR', 'wRL', 'wRR', 'wF', 'wR'];
const FRONT_WHEELS = { wFL: 1, wFR: 1, wF: 1 };
const KIND_W = { motor: .55, cambio: .8, bateria: .9, tanque: .85, roda: .85, banco: .9, volante: 1, capo: .85, portamalas: .85, porta: .85, parachoque: .9, farol: 1, aerofolio: .9, escape: .95, galao: .95 };

// Câmbios: relações + diferencial (sem ré = noR)
const GB = {
  g3: { n: '3 marchas', r: [3.5, 2.0, 1.2], f: 5.2, noR: 1 },
  g4: { n: '4 marchas', r: [3.78, 2.06, 1.32, .89], f: 4.12 },
  g5: { n: '5 marchas', r: [3.45, 1.94, 1.29, .97, .80], f: 4.0 },
  g6: { n: '6 marchas', r: [3.2, 2.1, 1.5, 1.15, .92, .75], f: 3.7 },
  g7: { n: '7 marchas DCT', r: [3.1, 2.2, 1.7, 1.35, 1.1, .92, .78], f: 3.4 },
  g8: { n: '8 marchas pesado', r: [9, 6.5, 4.6, 3.3, 2.4, 1.7, 1.25, 1], f: 4.5 },
};

// shape: tipo de carroceria (detalhes visuais). rear: motor traseiro. bed: caçamba. wh: rodas [slot, lado(-1..1), z em fração de L]
// eng: tq (N·m), rpm máx, cil, cor, cons (consumo), turbo. Todas as peças originais saem com cor/estilo do modelo.
const MODELS = {
  // --- comuns (5)
  uno:   { n: 'Unno Mille', cls: 'comum', shape: 'box', L: 3.69, W: 1.56, H: .62, cl: 1.95, ch: .6, co: .28, rh: .2, mass: 830, cd: .36,
           eng: { n: '1.0 Fire', tq: 85, rpm: 6000, cyl: 4, c: 0x8a8f96, cons: .07 }, gb: 'g5', wheel: { r: .28, w: .17, grip: 5.2, rim: 0x9aa0a6, spk: 0 },
           col: 0xd63a2f, seat: 0x3a3d44, sw: 0x1d1d1f, bump: 'b', light: 'rect', bat: 45, tankL: 48 },
  gol:   { n: 'Golfo Bola G3', cls: 'comum', shape: 'hatch', L: 3.92, W: 1.65, H: .6, cl: 1.95, ch: .55, co: .22, rh: .2, mass: 950, cd: .34,
           eng: { n: '1.6 AP', tq: 140, rpm: 6200, cyl: 4, c: 0x3a6fc9, cons: .09 }, gb: 'g5', wheel: { r: .29, w: .19, grip: 5.6, rim: 0xb8bcc2, spk: 4 },
           col: 0x2b5fb0, seat: 0x2a2c33, sw: 0x1d1d1f, bump: 'p', light: 'rect', bat: 50, tankL: 51 },
  celta: { n: 'Celtinho Life', cls: 'comum', shape: 'hatch', L: 3.79, W: 1.62, H: .6, cl: 1.9, ch: .57, co: .2, rh: .2, mass: 880, cd: .35,
           eng: { n: '1.0 VHC', tq: 88, rpm: 6000, cyl: 4, c: 0x6d7378, cons: .07 }, gb: 'g5', wheel: { r: .28, w: .17, grip: 5.2, rim: 0x6d7378, spk: 0 },
           col: 0xe8e8e4, seat: 0x4a4d55, sw: 0x1d1d1f, bump: 'p', light: 'rect', bat: 45, tankL: 54 },
  sivik: { n: 'Sivik Sedã', cls: 'comum', shape: 'sedan', L: 4.5, W: 1.75, H: .6, cl: 2.1, ch: .52, co: .32, rh: .18, mass: 1250, cd: .3,
           eng: { n: '2.0 i-VTEK', tq: 190, rpm: 6800, cyl: 4, c: 0xc83030, cons: .1 }, gb: 'g6', wheel: { r: .31, w: .21, grip: 6.2, rim: 0x2b2e33, spk: 5 },
           col: 0x23272e, seat: 0x1b1c20, sw: 0x111111, bump: 'p', light: 'rect', bat: 60, tankL: 56 },
  paliu: { n: 'Paliu Weekend', cls: 'comum', shape: 'wagon', L: 4.24, W: 1.65, H: .62, cl: 2.55, ch: .58, co: .52, rh: .24, mass: 1050, cd: .36,
           eng: { n: '1.4 Fire', tq: 120, rpm: 6000, cyl: 4, c: 0x77808a, cons: .085 }, gb: 'g5', wheel: { r: .3, w: .18, grip: 5.4, rim: 0x9aa0a6, spk: 0 },
           col: 0x5b8a3c, seat: 0x3d3a36, sw: 0x1d1d1f, bump: 'b', light: 'rect', bat: 50, tankL: 48, rack: 1 },
  // --- esportivos (3)
  kaiju: { n: 'Kaiju GT-R34', cls: 'esportivo', shape: 'coupe', L: 4.6, W: 1.79, H: .56, cl: 1.95, ch: .5, co: .3, rh: .13, mass: 1540, cd: .33,
           eng: { n: 'RB 2.6 biturbo', tq: 420, rpm: 8000, cyl: 6, inline: 1, c: 0xd0d0d0, cons: .17, turbo: 2 }, gb: 'g6', wheel: { r: .33, w: .25, grip: 7.6, rim: 0x2f3236, spk: 6 },
           col: 0x2c5fb8, seat: 0x15161a, sw: 0x111111, bump: 'p', light: 'rect', bat: 70, tankL: 65, spoiler: 'wing' },
  supro: { n: 'Supro MK4', cls: 'esportivo', shape: 'coupe', L: 4.52, W: 1.81, H: .5, cl: 1.75, ch: .47, co: .4, rh: .12, mass: 1500, cd: .31,
           eng: { n: '2JZ 3.0 turbo', tq: 450, rpm: 7600, cyl: 6, inline: 1, c: 0xc89a2a, cons: .18, turbo: 1 }, gb: 'g6', wheel: { r: .33, w: .25, grip: 7.6, rim: 0xd8d8d8, spk: 5 },
           col: 0xe8771c, seat: 0x15161a, sw: 0x111111, bump: 'p', light: 'rect', bat: 70, tankL: 70, spoiler: 'loop' },
  mustango: { n: 'Mustango GT', cls: 'esportivo', shape: 'muscle', L: 4.8, W: 1.9, H: .62, cl: 1.8, ch: .47, co: .45, rh: .15, mass: 1700, cd: .38,
           eng: { n: 'V8 5.0', tq: 530, rpm: 7000, cyl: 8, c: 0x2a2a2a, cons: .22 }, gb: 'g6', wheel: { r: .35, w: .27, grip: 7.2, rim: 0x1a1a1a, spk: 5 },
           col: 0xf2c200, seat: 0x15161a, sw: 0x111111, bump: 'p', light: 'rect', bat: 75, tankL: 61, spoiler: 'duck', stripe: 1 },
  // --- super-esportivos (2)
  furacao: { n: 'Toro Furacão', cls: 'super', shape: 'wedge', rear: 1, L: 4.52, W: 1.95, H: .58, cl: 1.6, ch: .44, co: .08, rh: .1, mass: 1420, cd: .3,
           eng: { n: 'V10 5.2', tq: 600, rpm: 8500, cyl: 10, c: 0x7a2ad0, cons: .26 }, gb: 'g7', wheel: { r: .34, w: .3, grip: 9.2, rim: 0x111111, spk: 5 },
           col: 0x7fd320, seat: 0x101010, sw: 0x111111, bump: 'b', light: 'slim', bat: 80, tankL: 83, spoiler: 'duck' },
  cavallo: { n: 'Cavallo F4-0', cls: 'super', shape: 'wedge', rear: 1, L: 4.36, W: 1.97, H: .56, cl: 1.5, ch: .45, co: -.05, rh: .1, mass: 1250, cd: .34,
           eng: { n: 'V8 2.9 biturbo', tq: 580, rpm: 8000, cyl: 8, c: 0xc83030, cons: .25, turbo: 2 }, gb: 'g7', wheel: { r: .33, w: .3, grip: 9, rim: 0xc8c8c8, spk: 5 },
           col: 0xc8141a, seat: 0x8a1a1a, sw: 0x111111, bump: 'p', light: 'pop', bat: 70, tankL: 120, spoiler: 'big' },
  // --- caminhonete + caminhão
  hylux: { n: 'Hylux SRV', cls: 'caminhonete', shape: 'pickup', bed: 1, L: 5.3, W: 1.85, H: .82, cl: 2.35, ch: .62, co: -.45, rh: .42, mass: 2000, cd: .45,
           eng: { n: '2.8 turbodiesel', tq: 420, rpm: 4200, cyl: 4, c: 0x404448, cons: .12, turbo: 1 }, gb: 'g6', wheel: { r: .4, w: .27, grip: 6.2, rim: 0xb8bcc2, spk: 6 },
           col: 0xc8c8c8, seat: 0x3a3d44, sw: 0x1d1d1f, bump: 'c', light: 'rect', bat: 90, tankL: 80 },
  escania: { n: 'Escânia 113 Jacaré', cls: 'caminhao', shape: 'truck', bed: 1, L: 7.6, W: 2.45, H: 1.0, cl: 2.0, ch: 1.05, co: -1.45, rh: .62, mass: 7000, cd: .7,
           eng: { n: 'DS11 diesel', tq: 1700, rpm: 2400, cyl: 6, inline: 1, c: 0xb02020, cons: .3, turbo: 1 }, gb: 'g8', wheel: { r: .52, w: .32, grip: 6.5, rim: 0xd02a2a, spk: 8 },
           col: 0xe0e0dc, seat: 0x5a3a28, sw: 0x111111, bump: 'c', light: 'round', bat: 150, tankL: 300, wood: 1 },
  // --- kombi e fusca
  kombo: { n: 'Kombo Clipper', cls: 'van', shape: 'van', rear: 1, L: 4.3, W: 1.75, H: .55, cl: 3.55, ch: 1.15, co: 0, rh: .26, mass: 1200, cd: .45,
           eng: { n: '1.6 a ar', tq: 108, rpm: 4600, cyl: 4, c: 0x9a9a9a, cons: .09, air: 1 }, gb: 'g4', wheel: { r: .33, w: .17, grip: 4.8, rim: 0xeaeaea, spk: 0 },
           col: 0x4fa3c7, top: 0xf2f0e6, seat: 0x8a6a4a, sw: 0x222222, bump: 'c', light: 'round', bat: 45, tankL: 45 },
  besouro: { n: 'Besouro 1300', cls: 'classico', shape: 'beetle', rear: 1, L: 4.05, W: 1.55, H: .5, cl: 1.9, ch: .62, co: .2, rh: .26, mass: 820, cd: .48,
           eng: { n: '1300 a ar', tq: 92, rpm: 4600, cyl: 4, c: 0x9a9a9a, cons: .075, air: 1 }, gb: 'g4', wheel: { r: .33, w: .15, grip: 4.6, rim: 0xeaeaea, spk: 0 },
           col: 0x2f7d6b, seat: 0x6b4a3a, sw: 0xe8e2cc, bump: 'c', light: 'round', bat: 40, tankL: 40 },
  // --- memes (3)
  robin: { n: 'Robin Tri-Reliante', cls: 'meme', shape: 'trike', L: 3.35, W: 1.42, H: .6, cl: 1.6, ch: .62, co: .25, rh: .2, mass: 450, cd: .42, tip: 5.5,
           eng: { n: '850 alumínio', tq: 62, rpm: 5500, cyl: 4, c: 0xb8b8b8, cons: .05 }, gb: 'g4', wheel: { r: .27, w: .15, grip: 4.6, rim: 0x9aa0a6, spk: 0 },
           col: 0x2f6fd6, seat: 0x3a3d44, sw: 0x111111, bump: 'b', light: 'rect', bat: 35, tankL: 30,
           wh: [['wF', 0, -.33], ['wRL', -1, .3], ['wRR', 1, .3]] },
  pilula: { n: 'Pílula P50', cls: 'meme', shape: 'micro', rear: 1, L: 1.37, W: 1.0, H: .45, cl: .85, ch: .62, co: .1, rh: .12, mass: 90, cd: .5, tip: 4.5,
           eng: { n: '49cc', tq: 9, rpm: 6500, cyl: 1, c: 0xd8d8d8, cons: .015 }, gb: 'g3', wheel: { r: .17, w: .08, grip: 4.2, rim: 0xffffff, spk: 0 },
           col: 0xe02a2a, seat: 0x222222, sw: 0x111111, bump: 'b', light: 'round', bat: 15, tankL: 5, noSlots: ['seatP', 'doorR'],
           wh: [['wFL', -1, -.3], ['wFR', 1, -.3], ['wR', 0, .32]] },
  multiplo: { n: 'Multiplo 6', cls: 'meme', shape: 'multi', L: 4.0, W: 1.87, H: .66, cl: 2.6, ch: .72, co: .38, rh: .24, mass: 1300, cd: .38,
           eng: { n: '1.6 16V', tq: 145, rpm: 6000, cyl: 4, c: 0x3a6fc9, cons: .095 }, gb: 'g5', wheel: { r: .3, w: .19, grip: 5.4, rim: 0x6d7378, spk: 0 },
           col: 0x87c540, seat: 0xc8b46a, sw: 0x222222, bump: 'p', light: 'rect', bat: 55, tankL: 63 },
};
for (const k in MODELS) { const m = MODELS[k]; m.key = k; if (!m.wh) m.wh = [['wFL', -1, m.axF || -.32], ['wFR', 1, m.axF || -.32], ['wRL', -1, m.axR || .31], ['wRR', 1, m.axR || .31]]; }
if (MODELS.escania) MODELS.escania.wh = [['wFL', -1, -.36], ['wFR', 1, -.36], ['wRL', -1, .26], ['wRR', 1, .26]];
const MODEL_KEYS = Object.keys(MODELS);
function modelSlots(m) {
  const ws = m.wh.map(w => w[0]);
  return Object.keys(SLOT).filter(s => (WHEEL_SLOTS.includes(s) ? ws.includes(s) : !(m.noSlots || []).includes(s)));
}

// Especificação da peça original de um modelo para cada tipo
function originalSpec(m, kind) {
  switch (kind) {
    case 'motor': return { ...m.eng };
    case 'cambio': return { gb: m.gb };
    case 'bateria': return { cap: m.bat, charge: m.bat };
    case 'tanque': return { cap: m.tankL, fuel: m.tankL * .3 };
    case 'roda': return { ...m.wheel };
    case 'banco': return { c: m.seat };
    case 'volante': return { c: m.sw };
    case 'parachoque': return { st: m.bump };
    case 'farol': return { st: m.light };
    case 'aerofolio': return { st: m.spoiler || 'duck' };
    case 'escape': return { pow: m.cls === 'super' || m.cls === 'esportivo' ? .08 : 0, tips: m.cls === 'super' ? 2 : 1 };
    case 'capo': return { scoop: m.cls === 'esportivo' ? 1 : 0, stripe: m.stripe || 0 };
    default: return {};
  }
}

// Loja da mecânica: peças novas (cor de primer)
const PRIMER = 0x8d9196;
const SHOP = [
  { cat: 'catEngine', kind: 'motor', price: 900, spec: { n: '1.0 8V', tq: 90, rpm: 6000, cyl: 3, c: 0x9a9a9a, cons: .065 } },
  { cat: 'catEngine', kind: 'motor', price: 1800, spec: { n: '1.6 16V', tq: 155, rpm: 6500, cyl: 4, c: 0x2a6fd0, cons: .09 } },
  { cat: 'catEngine', kind: 'motor', price: 4200, spec: { n: '2.0 Turbo', tq: 300, rpm: 7000, cyl: 4, c: 0xd02a2a, cons: .14, turbo: 1 } },
  { cat: 'catEngine', kind: 'motor', price: 9500, spec: { n: 'V8 Blower', tq: 650, rpm: 7200, cyl: 8, c: 0x1a1a1a, cons: .27, blower: 1 } },
  { cat: 'catEngine', kind: 'cambio', price: 700, spec: { gb: 'g5' } },
  { cat: 'catEngine', kind: 'cambio', price: 2200, spec: { gb: 'g6' } },
  { cat: 'catEngine', kind: 'escape', price: 380, spec: { pow: .08, tips: 2 } },
  { cat: 'catWheels', kind: 'roda', price: 160, spec: { r: .29, w: .18, grip: 5.4, rim: 0x9aa0a6, spk: 0 } },
  { cat: 'catWheels', kind: 'roda', price: 420, spec: { r: .32, w: .24, grip: 7.4, rim: 0xd4a72c, spk: 6 } },
  { cat: 'catWheels', kind: 'roda', price: 700, spec: { r: .33, w: .3, grip: 9.4, rim: 0x222222, spk: 10 } },
  { cat: 'catWheels', kind: 'roda', price: 520, spec: { r: .42, w: .3, grip: 6.4, rim: 0x2b2b2b, spk: 5, off: 1 } },
  { cat: 'catBody', kind: 'porta', price: 300, spec: {} },
  { cat: 'catBody', kind: 'capo', price: 260, spec: { scoop: 1 } },
  { cat: 'catBody', kind: 'portamalas', price: 220, spec: {} },
  { cat: 'catBody', kind: 'parachoque', price: 150, spec: { st: 'b' } },
  { cat: 'catBody', kind: 'farol', price: 90, spec: { st: 'rect' } },
  { cat: 'catBody', kind: 'aerofolio', price: 480, spec: { st: 'wing' } },
  { cat: 'catInt', kind: 'bateria', price: 220, spec: { cap: 60, charge: 60 } },
  { cat: 'catInt', kind: 'tanque', price: 260, spec: { cap: 55, fuel: 0 } },
  { cat: 'catInt', kind: 'banco', price: 140, spec: { c: 0x2a2c33 } },
  { cat: 'catInt', kind: 'banco', price: 380, spec: { c: 0xc81e1e, race: 1 } },
  { cat: 'catInt', kind: 'volante', price: 90, spec: { c: 0x1d1d1f } },
  { cat: 'catInt', kind: 'volante', price: 260, spec: { c: 0x2b6ad0, race: 1 } },
  { cat: 'catOther', kind: 'galao', price: 45, spec: { cap: 20, fuel: 0 } },
];

// Valor base de uma peça (venda e conserto)
function partValue(p) {
  const s = p.spec || {};
  switch (p.kind) {
    case 'motor': return Math.round(s.tq * 13 + (s.turbo ? 600 : 0));
    case 'cambio': return { g3: 150, g4: 350, g5: 600, g6: 1600, g7: 3000, g8: 2500 }[s.gb] || 500;
    case 'roda': return Math.round(60 + s.grip * 45 + s.spk * 10);
    case 'bateria': return Math.round(s.cap * 3);
    case 'tanque': return Math.round(80 + s.cap * 2);
    case 'escape': return 120 + Math.round((s.pow || 0) * 3000);
    case 'aerofolio': return 300;
    case 'porta': case 'capo': case 'portamalas': return 200;
    case 'banco': return s.race ? 300 : 110;
    case 'volante': return s.race ? 200 : 70;
    case 'galao': return 30;
    default: return 100;
  }
}
const FUEL_PRICE = 6; // por litro
