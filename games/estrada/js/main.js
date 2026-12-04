// Inicialização, laço principal, entrada e som.
const R = new T.WebGLRenderer({ antialias: true }); R.setPixelRatio(Math.min(devicePixelRatio, 2)); document.body.prepend(R.domElement);
const scene = new T.Scene(); cam = new T.PerspectiveCamera(72, 1, .05, 1500); scene.add(cam);
addEventListener('resize', rs); function rs() { R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } rs();
buildWorld(scene); setDayTime(tod);
let playing = false, headL = null;

function startLocal(cont) {
  menuStop();
  IS_HOST = true; ME = 'h'; PLAYERS.clear(); wildClear();
  addPlayer({ id: ME, name: myName, color: myColor, x: 0, y: 0, z: 0, yaw: 0 });
  let ok = false;
  if (cont) { try { loadSnapshot(JSON.parse(localStorage.getItem('estrada.world'))); const sv = JSON.parse(localStorage.getItem('estrada.me') || '{}'); money = sv.money != null ? sv.money : 1500;
    if (sv.x != null) { me.x = sv.x; me.z = sv.z; me.yaw = sv.yaw || 0; } bestLap = sv.best || null; me.sel = sv.sel || 0; plOf(ME).sel = me.sel; ok = true; } catch (e) { console.warn(e); } }
  if (!ok) newWorld();
  trafficInit(); startPlaying();
}
// mundo novo: semente nova, começa na garagem (trecho 0) com o Unno e uma chave de boca
function newWorld() {
  clearWorld(); resetWorld(Math.random() * 1e9 | 0); NID = 1; tod = .33;
  hostAct({ type: 'gen', k: 0 });
  me.x = 30; me.z = CH / 2 + 1; me.yaw = Math.PI / 2; me.sel = 0;
  hostAct({ type: 'spawn', kind: 'chave', spec: {}, model: 'loja', held: ME, pos: [me.x, 0, me.z, 0] });
}
function startPlaying() {
  if (!PLAYERS.has(ME)) addPlayer({ id: ME, name: myName, color: myColor, x: me.x, y: 0, z: me.z, yaw: me.yaw });
  const mine = PLAYERS.get(ME); mine.name = myName; mine.x = me.x; mine.z = me.z;
  $('menu').style.display = 'none'; $('hud').style.display = 'block'; playing = true; lockPointer(); applyOpts();
  headL = new T.SpotLight(0xfff4d0, 0, 60, .5, .5, 1.2); scene.add(headL, headL.target);
  setInterval(() => { if (IS_HOST && NET.mode !== 'client') saveGame(); else localStorage.setItem('estrada.me', JSON.stringify({ money })); }, 60000);
  refreshHand(ME); toast(t('help1'));
}
function applyOpts() { cam.fov = OPT.fov; cam.updateProjectionMatrix(); if (MG) MG.gain.value = OPT.vol; }
function exitCar() { const c = CARS.get(me.car); if (!c) return; const drv = c.driver === ME, st = drv ? { x: c.x, z: c.z, h: c.h, eng: c.eng, gear: c.gear, hb: 1, lt: c.lt, temp: c.temp } : null; if (drv) c.hb = 1; act({ type: 'exit', car: me.car, st }); }

// ---------- entrada ----------
const typing = () => document.activeElement && (document.activeElement.tagName === 'INPUT');
const MB = {};
addEventListener('keydown', e => {
  if (e.code === 'Escape') { if (shopOpen) closeShop(); else if (paintOpen) closePaint(); else if (optOpen) closeOpts(); }
  if (!playing || typing()) return; if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return; K[e.code] = 1; aud();
  const c = me.car && CARS.get(me.car), drv = c && c.driver === ME;
  if (/^Digit[1-7]$/.test(e.code)) { selectSlot(+e.code.slice(5) - 1); return; }
  switch (e.code) {
    case 'KeyF': if (me.car) exitCar(); else if (document.pointerLockElement === R.domElement) startAction('f'); break;
    case 'KeyT': if (drv) carCtl(c, 'key'); break;
    case 'KeyE': if (drv) carCtl(c, 'gear', false); break;
    case 'KeyQ': if (drv) carCtl(c, 'gear', true); break;
    case 'KeyL': if (drv) carCtl(c, 'lights'); break;
    case 'Space': if (drv) carCtl(c, 'hb'); break;
    case 'KeyH': if (drv) horn(); break;
    case 'KeyV': me.tp = !me.tp; break;
    case 'ControlLeft': case 'ControlRight': if (!me.car) me.crouch = !me.crouch; break;
    case 'Tab': case 'Enter': toggleRoom(true); break;
  }
});
addEventListener('keyup', e => { K[e.code] = 0; });
// Ctrl+W (agachar andando) fecharia a aba: pede confirmação antes de sair no meio do jogo
addEventListener('beforeunload', e => { if (playing && !leaving) { e.preventDefault(); e.returnValue = ''; } });
let leaving = false; const reload = () => { leaving = true; location.reload(); };
addEventListener('blur', () => { for (const k in K) K[k] = 0; MB.m1 = 0; HOLD = null; if (LIDDRAG) lidEnd(); });
addEventListener('mousemove', e => {
  if (!playing || document.pointerLockElement !== R.domElement) return;
  if (LIDDRAG) { lidMove(-e.movementY); return; }
  const k = .0022 * OPT.sens, dy = e.movementY * (OPT.invY ? -1 : 1);
  if (me.car) { me.ly = cl(me.ly + e.movementX * k, -2.4, 2.4); me.lp = cl(me.lp - dy * k, -1.1, .8); }
  else { me.yaw += e.movementX * k; me.pitch = cl(me.pitch - dy * k, -1.45, 1.45); }
});
R.domElement.addEventListener('mousedown', e => {
  aud(); if (!playing) return;
  if (document.pointerLockElement !== R.domElement) { if (!uiOpen()) lockPointer(); return; }
  if (e.button === 0) { MB.m1 = 1; if (me.car) { const A = target && actionsFor(target).m1; A && A.fn && A.fn(); } else startAction('m1'); }
  else if (e.button === 2) { const A = actionsFor(target).m2; if (me.car) { if (target && target.c === 'gear' && A) A.fn(); } else if (A) A.fn(); }
});
addEventListener('mouseup', e => { if (e.button === 0) { MB.m1 = 0; if (LIDDRAG) lidEnd(); } });
addEventListener('wheel', e => { if (!playing || me.car || document.pointerLockElement !== R.domElement) return; selectSlot((me.sel + (e.deltaY > 0 ? 1 : -1) + INV_N) % INV_N); });
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => { const locked = document.pointerLockElement === R.domElement; if (!locked && LIDDRAG) lidEnd(); showPause(playing && !locked && !uiOpen()); $('cross').style.display = locked ? 'block' : 'none'; });

// ---------- som (sintetizado) ----------
let AC, eo, eo2, eg, ef, noiseBuf, MG;
function aud() {
  if (AC) return; try {
    AC = new AudioContext(); MG = AC.createGain(); MG.gain.value = OPT.vol; MG.connect(AC.destination); eo = AC.createOscillator(); eo2 = AC.createOscillator(); eg = AC.createGain(); ef = AC.createBiquadFilter();
    eo.type = 'sawtooth'; eo2.type = 'square'; ef.type = 'lowpass'; ef.frequency.value = 900; eg.gain.value = 0; eo.connect(ef); eo2.connect(ef); ef.connect(eg); eg.connect(MG); eo.start(); eo2.start();
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { AC = null; }
}
function noise(dur, f, q, vol, when = 0) { const s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const t0 = AC.currentTime + when; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur); s.connect(b); b.connect(g); g.connect(MG); s.start(t0); s.stop(t0 + dur + .05); }
function tone(f, dur, vol, type = 'square', when = 0, f2) { const o = AC.createOscillator(), g = AC.createGain(), t0 = AC.currentTime + when; o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur); o.connect(g); g.connect(MG); o.start(t0); o.stop(t0 + dur + .05); }
function sfx(n, v = .5) {
  if (!AC) return;
  switch (n) {
    case 'clank': noise(.15, 1800, 3, v * .5); break;
    case 'ratchet': for (let i = 0; i < 5; i++) noise(.04, 3000, 8, v * .4, i * .07); break;
    case 'door': noise(.25, 160, 1, v * .8); break;
    case 'click': noise(.03, 2500, 5, v * .4); break;
    case 'crank': for (let i = 0; i < 7; i++) noise(.1, 120, 2, v * .7, i * .13); break;
    case 'start': tone(50, .5, v * .15, 'sawtooth', 0, 110); break;
    case 'crash': noise(.5, 500, .7, v * 1.2); noise(.3, 2500, 2, v * .5); break;
    case 'cash': tone(880, .12, v * .2); tone(1320, .2, v * .2, 'square', .1); break;
    case 'fuel': noise(.8, 900, .8, v * .3); break;
    case 'grind': noise(.5, 2200, 4, v * .6); break;
    case 'pour': noise(.25, 700, .8, v * .5); break;
    case 'flash': tone(1900, .08, v * .25, 'square'); noise(.15, 4000, 2, v * .4, .05); break;
    case 'thud': noise(.4, 110, .8, v * 1.2); break;
  }
}
function sfxAt(n, p) { sfx(n, .35); }
function hornAt(id) { const c = CARS.get(id); if (!AC || !c) return; const d = Math.hypot(c.x - cam.position.x, c.z - cam.position.z); if (d > 120) return; const v = .18 * (1 - d / 120); tone(415, .45, v); tone(523, .45, v * .8); }
function engineSound(dt) {
  if (!AC) return; const c = me.car && CARS.get(me.car), e = c && part(c, 'engine');
  if (!c || !c.eng || !e) { eg.gain.value += (0 - eg.gain.value) * Math.min(1, dt * 8); return; }
  const f = e.spec.mobo ? 60 + (c.rpm || 800) / 25 : Math.max(18, (c.rpm || 800) / 60 * e.spec.cyl / 2), th = c.driver === ME && (K.KeyW || K.ArrowUp) ? 1 : 0, ex = part(c, 'exhaust');
  eo.frequency.value = f; eo2.frequency.value = f / 2; ef.frequency.value = 400 + th * 900 + (ex ? 0 : 900);
  eg.gain.value += ((.045 + th * .035) * (ex ? 1 : 1.5) * (me.tp ? .8 : 1) - eg.gain.value) * Math.min(1, dt * 8);
}

// ---------- laço ----------
initUI(); menuStart();
let last = performance.now(), genT = 0;
(function loop(now) {
  requestAnimationFrame(loop); const dt = cl((now - last) / 1000, 0, .05); last = now;
  if (playing) {
    if (IS_HOST) tod = (tod + dt / 960) % 1; // dia de 16 min
    const day = setDayTime(tod);
    genT -= dt; if (genT <= 0) { genT = .5; ensureGen(); cullParts(); }
    hornCD -= dt;
    if (me.car) { const c = CARS.get(me.car); if (!c) me.car = null; else if (c.driver === ME) drive(dt); }
    else if (!uiOpen()) walk(dt);
    smoothRemoteCars(dt); trafficStep(dt); trafficTick(dt); trafficVisual(dt); wildStep(dt); wildTick(dt); wildVisual(dt);
    for (const c of CARS.values()) updateCarVis(c, dt);
    if (pendingTp && !me.car) { doTp(pendingTp); pendingTp = null; }
    updAvatars(dt); updSparks(dt); updCamera(dt); updTags();
    updChunks(cam.position.z, [2, 3, 4][OPT.view] || 3); skyUpdate(dt, day);
    target = document.pointerLockElement === R.domElement && !LIDDRAG ? findTarget() : LIDDRAG ? target : null;
    updGhosts();
    highlight(target ? (target.t === 'part' ? target.p.mesh : target.t === 'slot' ? target.car.vis.slots[target.slot] : null) : null);
    const A = actionsFor(target);
    holdStep(dt, { m1: MB.m1, f: K.KeyF });
    // farol do meu carro à noite
    const c = me.car && CARS.get(me.car), nl = c ? ['lightL', 'lightR'].filter(s => c.slots[s]).length : 0, b = c && part(c, 'battery');
    if (c && c.lt && nl && b && b.spec.charge > 1) { headL.intensity = ((1 - day) * 2.6 * nl / 2 + .3) * (c.lt > 1 ? 2.2 : 1); headL.distance = c.lt > 1 ? 140 : 75; headL.angle = c.lt > 1 ? .42 : .55; const fx = Math.sin(c.h), fz = -Math.cos(c.h); headL.position.set(c.x + fx * MODELS[c.model].L / 2, 1, c.z + fz * MODELS[c.model].L / 2); headL.target.position.set(c.x + fx * 25, 0, c.z + fz * 25); }
    else headL.intensity = 0;
    engineSound(dt); netTick(dt); hudUpdate(dt, A);
  } else if (MENU) menuFrame(dt);
  R.render(scene, cam);
})(last);
