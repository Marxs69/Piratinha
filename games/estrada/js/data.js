// Dados: carros (inspirados em carros reais, nomes de paródia), câmbios, encaixes, líquidos e loja.
// Peças não têm condição: o que muda é o que levam dentro (óleo, combustível, água, energia). Só a lataria do carro tem estado.
const SLOT = {
  engine: 'motor', gearbox: 'cambio', battery: 'bateria', tank: 'tanque', radiator: 'radiador',
  wFL: 'roda', wFR: 'roda', wRL: 'roda', wRR: 'roda', wF: 'roda', wR: 'roda',
  seatD: 'banco', seatP: 'banco', steer: 'volante', shifter: 'alavanca',
  hood: 'capo', trunk: 'portamalas', doorL: 'porta', doorR: 'porta',
  bumperF: 'parachoque', bumperR: 'parachoque', lightL: 'farol', lightR: 'farol',
  spoiler: 'aerofolio', exhaust: 'escape',
  cpu: 'processador', ram1: 'memoria', ram2: 'memoria', gpu: 'placavideo',   // só existem com motor placa-mãe
};
const WHEEL_SLOTS = ['wFL', 'wFR', 'wRL', 'wRR', 'wF', 'wR'], MOBO_SLOTS = ['cpu', 'ram1', 'ram2', 'gpu'];
const FRONT_WHEELS = { wFL: 1, wFR: 1, wF: 1 };
const KIND_W = { motor: .55, cambio: .8, radiador: .85, roda: .85, capo: .85, portamalas: .85, porta: .85, tanque: .85, banco: .9 };   // peso na mão (velocidade a pé)
// itens que não encaixam no carro
const ITEMS = { galao: 1, garrafa: 1, lata: 1, chave: 1 };
const CONTAINERS = { galao: 1, garrafa: 1, lata: 1 };
const FLUIDS = { gasolina: 0xe8c020, diesel: 0x9ab83a, agua: 0x3a8ad0, oleo: 0x6a4a18, mistura: 0x7a6a6a };
const FLUID_PRICE = { gasolina: 6, diesel: 5, agua: 0, oleo: 25 };
const ICON = { motor: '⚙️', cambio: '🔩', bateria: '🔋', tanque: '🛢️', radiador: '🧊', roda: '🛞', banco: '💺', volante: '🎡', alavanca: '🕹️', capo: '🚘', portamalas: '🚘', porta: '🚪', parachoque: '➖', farol: '💡', aerofolio: '🪽', escape: '💨', processador: '🧠', memoria: '💾', placavideo: '🎮', galao: '⛽', garrafa: '💧', lata: '🛢️', chave: '🔧' };

const GB = {
  g3: { n: '3 marchas', r: [3.5, 2.0, 1.2], f: 5.2, noR: 1 },
  g4: { n: '4 marchas', r: [3.78, 2.06, 1.32, .89], f: 4.12 },
  g5: { n: '5 marchas', r: [3.45, 1.94, 1.29, .97, .80], f: 4.0 },
  g6: { n: '6 marchas', r: [3.2, 2.1, 1.5, 1.15, .92, .75], f: 3.7 },
  g7: { n: '7 marchas DCT', r: [3.1, 2.2, 1.7, 1.35, 1.1, .92, .78], f: 3.4 },
  g8: { n: '8 marchas pesado', r: [9, 6.5, 4.6, 3.3, 2.4, 1.7, 1.25, 1], f: 4.5 },
};

// shape: forma da carroceria. rear: motor traseiro. bed: caçamba. wh: rodas [slot, lado, z em fração de L]
// eng: tq (N·m), rpm, cil, cor, cons (consumo), fuel (gasolina/diesel), turbo
const MODELS = {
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
  kaiju: { n: 'Kaiju GT-R34', cls: 'esportivo', shape: 'coupe', L: 4.6, W: 1.79, H: .56, cl: 1.95, ch: .5, co: .3, rh: .13, mass: 1540, cd: .33,
           eng: { n: 'RB 2.6 biturbo', tq: 420, rpm: 8000, cyl: 6, inline: 1, c: 0xd0d0d0, cons: .17, turbo: 2 }, gb: 'g6', wheel: { r: .33, w: .25, grip: 7.6, rim: 0x2f3236, spk: 6 },
           col: 0x2c5fb8, seat: 0x15161a, sw: 0x111111, bump: 'p', light: 'rect', bat: 70, tankL: 65, spoiler: 'wing' },
  supro: { n: 'Supro MK4', cls: 'esportivo', shape: 'coupe', L: 4.52, W: 1.81, H: .5, cl: 1.75, ch: .47, co: .4, rh: .12, mass: 1500, cd: .31,
           eng: { n: '2JZ 3.0 turbo', tq: 450, rpm: 7600, cyl: 6, inline: 1, c: 0xc89a2a, cons: .18, turbo: 1 }, gb: 'g6', wheel: { r: .33, w: .25, grip: 7.6, rim: 0xd8d8d8, spk: 5 },
           col: 0xe8771c, seat: 0x15161a, sw: 0x111111, bump: 'p', light: 'rect', bat: 70, tankL: 70, spoiler: 'loop' },
  mustango: { n: 'Mustango GT', cls: 'esportivo', shape: 'muscle', L: 4.8, W: 1.9, H: .62, cl: 1.8, ch: .47, co: .45, rh: .15, mass: 1700, cd: .38,
           eng: { n: 'V8 5.0', tq: 530, rpm: 7000, cyl: 8, c: 0x2a2a2a, cons: .22 }, gb: 'g6', wheel: { r: .35, w: .27, grip: 7.2, rim: 0x1a1a1a, spk: 5 },
           col: 0xf2c200, seat: 0x15161a, sw: 0x111111, bump: 'p', light: 'rect', bat: 75, tankL: 61, spoiler: 'duck', stripe: 1 },
  furacao: { n: 'Toro Furacão', cls: 'super', shape: 'wedge', rear: 1, L: 4.52, W: 1.95, H: .58, cl: 1.6, ch: .44, co: .08, rh: .1, mass: 1420, cd: .3,
           eng: { n: 'V10 5.2', tq: 600, rpm: 8500, cyl: 10, c: 0x7a2ad0, cons: .26 }, gb: 'g7', wheel: { r: .34, w: .3, grip: 9.2, rim: 0x111111, spk: 5 },
           col: 0x7fd320, seat: 0x101010, sw: 0x111111, bump: 'b', light: 'slim', bat: 80, tankL: 83, spoiler: 'duck' },
  cavallo: { n: 'Cavallo F4-0', cls: 'super', shape: 'wedge', rear: 1, L: 4.36, W: 1.97, H: .56, cl: 1.5, ch: .45, co: -.05, rh: .1, mass: 1250, cd: .34,
           eng: { n: 'V8 2.9 biturbo', tq: 580, rpm: 8000, cyl: 8, c: 0xc83030, cons: .25, turbo: 2 }, gb: 'g7', wheel: { r: .33, w: .3, grip: 9, rim: 0xc8c8c8, spk: 5 },
           col: 0xc8141a, seat: 0x8a1a1a, sw: 0x111111, bump: 'p', light: 'pop', bat: 70, tankL: 120, spoiler: 'big' },
  hylux: { n: 'Hylux SRV', cls: 'caminhonete', shape: 'pickup', bed: 1, L: 5.3, W: 1.85, H: .82, cl: 2.35, ch: .62, co: -.45, rh: .42, mass: 2000, cd: .45,
           eng: { n: '2.8 turbodiesel', tq: 420, rpm: 4200, cyl: 4, c: 0x404448, cons: .12, turbo: 1, fuel: 'diesel' }, gb: 'g6', wheel: { r: .4, w: .27, grip: 6.2, rim: 0xb8bcc2, spk: 6 },
           col: 0xc8c8c8, seat: 0x3a3d44, sw: 0x1d1d1f, bump: 'c', light: 'rect', bat: 90, tankL: 80 },
  escania: { n: 'Escânia 113 Jacaré', cls: 'caminhao', shape: 'truck', bed: 1, L: 7.6, W: 2.45, H: 1.0, cl: 2.0, ch: 1.05, co: -1.45, rh: .62, mass: 7000, cd: .7,
           eng: { n: 'DS11 diesel', tq: 1700, rpm: 2400, cyl: 6, inline: 1, c: 0xb02020, cons: .3, turbo: 1, fuel: 'diesel' }, gb: 'g8', wheel: { r: .52, w: .32, grip: 6.5, rim: 0xd02a2a, spk: 8 },
           col: 0xe0e0dc, seat: 0x5a3a28, sw: 0x111111, bump: 'c', light: 'round', bat: 150, tankL: 300, wood: 1 },
  kombo: { n: 'Kombo Clipper', cls: 'van', shape: 'van', rear: 1, L: 4.3, W: 1.75, H: .55, cl: 3.55, ch: 1.15, co: 0, rh: .26, mass: 1200, cd: .45,
           eng: { n: '1.6 a ar', tq: 108, rpm: 4600, cyl: 4, c: 0x9a9a9a, cons: .09, air: 1 }, gb: 'g4', wheel: { r: .33, w: .17, grip: 4.8, rim: 0xeaeaea, spk: 0 },
           col: 0x4fa3c7, top: 0xf2f0e6, seat: 0x8a6a4a, sw: 0x222222, bump: 'c', light: 'round', bat: 45, tankL: 45 },
  besouro: { n: 'Besouro 1300', cls: 'classico', shape: 'beetle', rear: 1, L: 4.05, W: 1.55, H: .5, cl: 1.9, ch: .62, co: .2, rh: .26, mass: 820, cd: .48,
           eng: { n: '1300 a ar', tq: 92, rpm: 4600, cyl: 4, c: 0x9a9a9a, cons: .075, air: 1 }, gb: 'g4', wheel: { r: .33, w: .15, grip: 4.6, rim: 0xeaeaea, spk: 0 },
           col: 0x2f7d6b, seat: 0x6b4a3a, sw: 0xe8e2cc, bump: 'c', light: 'round', bat: 40, tankL: 40 },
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
  // meme raro: Vectra 95 com motor que é uma placa-mãe LGA1155 e bateria que é uma fonte de PC
  vecao: { n: 'Vecão 1155', cls: 'meme', shape: 'sedan', L: 4.48, W: 1.7, H: .6, cl: 2.1, ch: .53, co: .3, rh: .18, mass: 1150, cd: .29,
           eng: { n: 'Placa-mãe LGA1155', mobo: 1, tq: 40, rpm: 9000, cyl: 0, c: 0x1f6b2e, cons: 0, fuel: 'energia' }, gb: 'g5', wheel: { r: .3, w: .2, grip: 6, rim: 0xc8c8c8, spk: 5 },
           col: 0x3c5a48, seat: 0x2a2c33, sw: 0x1d1d1f, bump: 'p', light: 'rect', bat: 90, psu: 1, tankL: 60, noSlots: ['tank', 'radiator'] },
};
for (const k in MODELS) { const m = MODELS[k]; m.key = k; if (!m.wh) m.wh = [['wFL', -1, -.32], ['wFR', 1, -.32], ['wRL', -1, .31], ['wRR', 1, .31]]; }
MODELS.escania.wh = [['wFL', -1, -.36], ['wFR', 1, -.36], ['wRL', -1, .26], ['wRR', 1, .26]];
const MODEL_KEYS = Object.keys(MODELS).filter(k => k !== 'vecao');
// encaixes do carro; os da placa-mãe só aparecem com motor placa-mãe instalado
function modelSlots(m, car) {
  const ws = m.wh.map(w => w[0]), mobo = car && car.slots.engine && PARTS.get(car.slots.engine) && PARTS.get(car.slots.engine).spec.mobo;
  return Object.keys(SLOT).filter(s => WHEEL_SLOTS.includes(s) ? ws.includes(s) : MOBO_SLOTS.includes(s) ? !!mobo : !(m.noSlots || []).includes(s));
}
const fl = (cap, amt, ft) => ({ cap, amt: Math.min(cap, Math.max(0, amt)), ft: amt > 0 ? ft : (ft || null) });
// especificação da peça original de um modelo para cada tipo
function originalSpec(m, kind) {
  switch (kind) {
    case 'motor': { const e = { ...m.eng, fuel: m.eng.fuel || 'gasolina' }; if (!e.mobo) e.oil = fl(m.cls === 'caminhao' ? 20 : 4, 3, 'oleo'); return e; }
    case 'cambio': return { gb: m.gb };
    case 'bateria': return m.psu ? { ...PC.psu[0], charge: PC.psu[0].cap * .8 } : { cap: m.bat, charge: m.bat * .8, psu: 0, n: null };
    case 'tanque': return { fl: fl(m.tankL, m.tankL * .3, m.eng.fuel === 'diesel' ? 'diesel' : 'gasolina') };
    case 'radiador': return { fl: fl(m.cls === 'caminhao' ? 18 : 6, 4, 'agua'), cooler: m.eng.mobo ? 1 : 0 };
    case 'roda': return { ...m.wheel };
    case 'banco': return { c: m.seat };
    case 'volante': return { c: m.sw };
    case 'alavanca': return { c: m.sw };
    case 'parachoque': return { st: m.bump };
    case 'farol': return { st: m.light };
    case 'aerofolio': return { st: m.spoiler || 'duck' };
    case 'escape': return { pow: m.cls === 'super' || m.cls === 'esportivo' ? .08 : 0, tips: m.cls === 'super' ? 2 : 1 };
    case 'capo': return { scoop: m.cls === 'esportivo' ? 1 : 0, stripe: m.stripe || 0 };
    case 'processador': return { ...PC.cpu[0] };
    case 'memoria': return { ...PC.ram[0] };
    case 'placavideo': return { ...PC.gpu[0] };
    default: return {};
  }
}

const PRIMER = 0x8d9196, CAR_PRICE = 500;
// peças do Vecão: p = potência que somam ao "motor" placa-mãe, w = watts que a fonte precisa dar
const PC = {
  cpu: [{ n: 'Core 2 Duo E8400', p: 60, w: 65, $: 400 }, { n: 'Core i7-2600K', p: 140, w: 95, $: 1500 }, { n: 'Ryzen 9 9950X3D', p: 260, w: 170, $: 5200 }, { n: 'Xeon NV2', p: 300, w: 350, $: 6500 }],
  ram: [{ n: 'DDR2 2GB', p: 30, w: 5, $: 150 }, { n: 'DDR4 8GB', p: 55, w: 5, $: 450 }, { n: 'DDR5 32GB', p: 90, w: 5, $: 1100 }],
  gpu: [{ n: 'GT 1030', p: 50, w: 30, $: 350 }, { n: 'RTX 2060', p: 160, w: 160, $: 2200 }, { n: 'RTX 5090', p: 380, w: 575, $: 9000 }],
  psu: [{ n: 'Fonte 350W', w: 350, cap: 90, psu: 1, $: 250 }, { n: 'Fonte 600W', w: 600, cap: 150, psu: 1, $: 700 }, { n: 'Fonte 1000W', w: 1000, cap: 250, psu: 1, $: 1600 }],
};
const pcSpec = o => { const { $, ...r } = o; return r; };
const SHOP = [
  { cat: 'catEngine', kind: 'motor', price: 1400, spec: { n: '1.0 8V', tq: 90, rpm: 6000, cyl: 3, c: 0x9a9a9a, cons: .065, fuel: 'gasolina', oil: { cap: 4, amt: 4, ft: 'oleo' } } },
  { cat: 'catEngine', kind: 'motor', price: 2900, spec: { n: '1.6 16V', tq: 155, rpm: 6500, cyl: 4, c: 0x2a6fd0, cons: .09, fuel: 'gasolina', oil: { cap: 4, amt: 4, ft: 'oleo' } } },
  { cat: 'catEngine', kind: 'motor', price: 6200, spec: { n: '2.0 Turbo', tq: 300, rpm: 7000, cyl: 4, c: 0xd02a2a, cons: .14, turbo: 1, fuel: 'gasolina', oil: { cap: 5, amt: 5, ft: 'oleo' } } },
  { cat: 'catEngine', kind: 'motor', price: 5200, spec: { n: '3.0 Diesel', tq: 480, rpm: 4400, cyl: 6, inline: 1, c: 0x3a3a3a, cons: .13, turbo: 1, fuel: 'diesel', oil: { cap: 7, amt: 7, ft: 'oleo' } } },
  { cat: 'catEngine', kind: 'motor', price: 14000, spec: { n: 'V8 Blower', tq: 650, rpm: 7200, cyl: 8, c: 0x1a1a1a, cons: .27, blower: 1, turbo: 1, fuel: 'gasolina', oil: { cap: 6, amt: 6, ft: 'oleo' } } },
  { cat: 'catEngine', kind: 'cambio', price: 900, spec: { gb: 'g5' } },
  { cat: 'catEngine', kind: 'cambio', price: 2600, spec: { gb: 'g6' } },
  { cat: 'catEngine', kind: 'radiador', price: 380, spec: { fl: { cap: 7, amt: 0, ft: null } } },
  { cat: 'catEngine', kind: 'escape', price: 480, spec: { pow: .08, tips: 2 } },
  { cat: 'catWheels', kind: 'roda', price: 220, spec: { r: .29, w: .18, grip: 5.4, rim: 0x9aa0a6, spk: 0 } },
  { cat: 'catWheels', kind: 'roda', price: 560, spec: { r: .32, w: .24, grip: 7.4, rim: 0xd4a72c, spk: 6 } },
  { cat: 'catWheels', kind: 'roda', price: 900, spec: { r: .33, w: .3, grip: 9.4, rim: 0x222222, spk: 10 } },
  { cat: 'catWheels', kind: 'roda', price: 700, spec: { r: .42, w: .3, grip: 6.4, rim: 0x2b2b2b, spk: 5, off: 1 } },
  { cat: 'catBody', kind: 'porta', price: 380, spec: {} },
  { cat: 'catBody', kind: 'capo', price: 330, spec: { scoop: 1 } },
  { cat: 'catBody', kind: 'portamalas', price: 280, spec: {} },
  { cat: 'catBody', kind: 'parachoque', price: 190, spec: { st: 'b' } },
  { cat: 'catBody', kind: 'farol', price: 120, spec: { st: 'rect' } },
  { cat: 'catBody', kind: 'aerofolio', price: 600, spec: { st: 'wing' } },
  { cat: 'catInt', kind: 'bateria', price: 300, spec: { cap: 60, charge: 60 } },
  { cat: 'catInt', kind: 'tanque', price: 340, spec: { fl: { cap: 55, amt: 0, ft: null } } },
  { cat: 'catInt', kind: 'banco', price: 180, spec: { c: 0x2a2c33 } },
  { cat: 'catInt', kind: 'banco', price: 480, spec: { c: 0xc81e1e, race: 1 } },
  { cat: 'catInt', kind: 'volante', price: 120, spec: { c: 0x1d1d1f } },
  { cat: 'catInt', kind: 'volante', price: 340, spec: { c: 0x2b6ad0, race: 1 } },
  { cat: 'catInt', kind: 'alavanca', price: 110, spec: { c: 0x1d1d1f } },
  { cat: 'catOther', kind: 'chave', price: 60, spec: {} },
  { cat: 'catOther', kind: 'galao', price: 50, spec: { fl: { cap: 20, amt: 0, ft: null } } },
  { cat: 'catOther', kind: 'lata', price: 110, spec: { fl: { cap: 4, amt: 4, ft: 'oleo' } } },
  { cat: 'catOther', kind: 'garrafa', price: 8, spec: { fl: { cap: 2, amt: 2, ft: 'agua' } } },
  ...PC.cpu.map(o => ({ cat: 'catPc', kind: 'processador', price: o.$, spec: pcSpec(o) })),
  ...PC.ram.map(o => ({ cat: 'catPc', kind: 'memoria', price: o.$, spec: pcSpec(o) })),
  ...PC.gpu.map(o => ({ cat: 'catPc', kind: 'placavideo', price: o.$, spec: pcSpec(o) })),
  ...PC.psu.map(o => ({ cat: 'catPc', kind: 'bateria', price: o.$, spec: { ...pcSpec(o), charge: o.cap } })),
  { cat: 'catPc', kind: 'motor', price: 6000, spec: { n: 'Placa-mãe LGA1155', mobo: 1, tq: 40, rpm: 9000, cyl: 0, c: 0x1f6b2e, cons: 0, fuel: 'energia' } },
];

// líquido de uma peça (null = não leva líquido)
function fluidOf(p) { if (!p || !p.spec) return null; if (p.spec.fl) return p.spec.fl; if (p.kind === 'motor' && p.spec.oil) return p.spec.oil; return null; }
function partValue(p) {
  const s = p.spec || {}; if (s.n) { const it = SHOP.find(x => x.kind === p.kind && x.spec.n === s.n); if (it) return it.price; }
  switch (p.kind) {
    case 'motor': return s.mobo ? 3000 : Math.round(s.tq * 18 + (s.turbo ? 900 : 0));
    case 'cambio': return { g3: 250, g4: 550, g5: 900, g6: 2200, g7: 4200, g8: 3500 }[s.gb] || 700;
    case 'roda': return Math.round(90 + s.grip * 60 + s.spk * 14);
    case 'bateria': return Math.round(s.cap * 4.5);
    case 'tanque': return Math.round(120 + s.fl.cap * 3);
    case 'radiador': return 280;
    case 'escape': return 180 + Math.round((s.pow || 0) * 4000);
    case 'aerofolio': return 450;
    case 'porta': case 'capo': case 'portamalas': return 300;
    case 'banco': return s.race ? 420 : 160;
    case 'volante': return s.race ? 280 : 100; case 'alavanca': return 90;
    case 'processador': return 900; case 'memoria': return 350; case 'placavideo': return 1400;
    case 'galao': return 40; case 'lata': return 30; case 'garrafa': return 3; case 'chave': return 45;
    default: return 140;
  }
}
const sellPrice = p => { const f = fluidOf(p); return Math.round(partValue(p) * .75 + (f && f.amt && FLUID_PRICE[f.ft] ? f.amt * FLUID_PRICE[f.ft] * .5 : 0)); };
