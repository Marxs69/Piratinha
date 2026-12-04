// Inicialização, laço principal, entrada e som.
const R = new T.WebGLRenderer({ antialias: true }); R.setPixelRatio(Math.min(devicePixelRatio, 2)); document.body.prepend(R.domElement);
const scene = new T.Scene(); cam = new T.PerspectiveCamera(72, 1, .05, 1500); scene.add(cam);
addEventListener('resize', rs); function rs() { R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } rs();
buildWorld(scene); setDayTime(tod);
let playing = false, headL = null;

function startLocal(cont) {
  IS_HOST = true; ME = 'h'; PLAYERS.clear();
  if (cont) { try { loadSnapshot(JSON.parse(localStorage.getItem('estrada.world'))); const sv = JSON.parse(localStorage.getItem('estrada.me') || '{}'); money = sv.money != null ? sv.money : 3000; if (sv.x != null) { me.x = sv.x; me.z = sv.z; } bestLap = sv.best || null; } catch (e) { console.warn(e); clearWorld(); genWorld(); buildAllVis(); } }
  else { clearWorld(); genWorld(); buildAllVis(); me.x = SPAWN.x; me.z = SPAWN.z; me.yaw = Math.PI; }
  trafficInit(); startPlaying();
}
function startPlaying() {
  if (!PLAYERS.has(ME)) addPlayer({ id: ME, name: myName, color: myColor, x: me.x, y: 0, z: me.z, yaw: me.yaw });
  const mine = PLAYERS.get(ME); mine.name = myName;
  $('menu').style.display = 'none'; $('hud').style.display = 'block'; playing = true; lockPointer();
  headL = new T.SpotLight(0xfff4d0, 0, 60, .5, .5, 1.2); scene.add(headL, headL.target);
  setInterval(() => { if (IS_HOST && NET.mode !== 'client') saveGame(); else localStorage.setItem('estrada.me', JSON.stringify({ money })); }, 60000);
  toast(t('help1'));
}

// ---------- entrada ----------
const typing = () => document.activeElement && (document.activeElement.tagName === 'INPUT');
addEventListener('keydown', e => {
  if (!playing || typing()) return; if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return; K[e.code] = 1; aud();
  const c = me.car && CARS.get(me.car), drv = c && c.driver === ME;
  switch (e.code) {
    case 'KeyE':
      if (me.car) { const st = drv ? { x: c.x, z: c.z, h: c.h, eng: c.eng, gear: c.gear, hb: 1, lt: c.lt } : null; if (drv) c.hb = 1; act({ type: 'exit', car: me.car, st }); }
      else { const d = describe(target); if (d && d[1] > 0) { holdT = .001; holdKey = target; } else if (d && d[1] === 0) doInstant(target); }
      break;
    case 'KeyG': if (!me.car) dropHeld(); break;
    case 'KeyV': me.tp = !me.tp; break;
    case 'KeyI': if (drv) carCtl(c, 'key'); break;
    case 'KeyR': if (drv) carCtl(c, 'gear', false); break;
    case 'KeyF': if (drv) carCtl(c, 'gear', true); break;
    case 'Space': if (drv) { carCtl(c, 'hb'); K.Space = 0; } break;
    case 'KeyL': if (drv) carCtl(c, 'lights'); break;
    case 'KeyH': if (drv) horn(); break;
    case 'Tab': case 'KeyT': case 'Enter': toggleRoom(true); break;
  }
});
addEventListener('keyup', e => { K[e.code] = 0; if (e.code === 'KeyE') holdT = 0; });
addEventListener('blur', () => { for (const k in K) K[k] = 0; holdT = 0; });
addEventListener('mousemove', e => {
  if (!playing || document.pointerLockElement !== R.domElement) return;
  if (me.car) { me.ly = cl(me.ly - e.movementX * .0022, -2.4, 2.4); me.lp = cl(me.lp - e.movementY * .0022, -1.1, .8); }
  else { me.yaw += e.movementX * .0022; me.pitch = cl(me.pitch - e.movementY * .0022, -1.45, 1.45); }
});
R.domElement.addEventListener('mousedown', e => {
  aud(); if (!playing) return;
  if (document.pointerLockElement !== R.domElement) { if (!uiOpen()) lockPointer(); return; }
  if (me.car && target && target.t === 'ctl') carCtl(target.car, target.c, e.button === 2);
});
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => { const locked = document.pointerLockElement === R.domElement; if (playing && !locked && !uiOpen()) drawPause(); $('pause').style.display = playing && !locked && !uiOpen() ? 'block' : 'none'; $('cross').style.display = locked ? 'block' : 'none'; });

// ---------- som (sintetizado) ----------
let AC, eo, eo2, eg, ef, noiseBuf;
function aud() {
  if (AC) return; try {
    AC = new AudioContext(); eo = AC.createOscillator(); eo2 = AC.createOscillator(); eg = AC.createGain(); ef = AC.createBiquadFilter();
    eo.type = 'sawtooth'; eo2.type = 'square'; ef.type = 'lowpass'; ef.frequency.value = 900; eg.gain.value = 0; eo.connect(ef); eo2.connect(ef); ef.connect(eg); eg.connect(AC.destination); eo.start(); eo2.start();
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { AC = null; }
}
function noise(dur, f, q, vol, when = 0) { const s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const t0 = AC.currentTime + when; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur); s.connect(b); b.connect(g); g.connect(AC.destination); s.start(t0); s.stop(t0 + dur + .05); }
function tone(f, dur, vol, type = 'square', when = 0, f2) { const o = AC.createOscillator(), g = AC.createGain(), t0 = AC.currentTime + when; o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur); o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + dur + .05); }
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
  }
}
function sfxAt(n, p) { sfx(n, .35); }
function hornAt(id) { const c = CARS.get(id); if (!AC || !c) return; const d = Math.hypot(c.x - cam.position.x, c.z - cam.position.z); if (d > 120) return; const v = .18 * (1 - d / 120); tone(415, .45, v); tone(523, .45, v * .8); }
function engineSound(dt) {
  if (!AC) return; const c = me.car && CARS.get(me.car), e = c && part(c, 'engine');
  if (!c || !c.eng || !e) { eg.gain.value += (0 - eg.gain.value) * Math.min(1, dt * 8); return; }
  const f = Math.max(18, (c.rpm || 800) / 60 * e.spec.cyl / 2), th = c.driver === ME && (K.KeyW || K.ArrowUp) ? 1 : 0, ex = part(c, 'exhaust');
  eo.frequency.value = f; eo2.frequency.value = f / 2; ef.frequency.value = 400 + th * 900 + (ex ? 0 : 900);
  eg.gain.value += ((.045 + th * .035) * (ex ? 1 : 1.5) * (me.tp ? .8 : 1) - eg.gain.value) * Math.min(1, dt * 8);
}

// ---------- laço ----------
initUI();
let last = performance.now(), todSend = 0;
(function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (playing) {
    if (IS_HOST) tod = (tod + dt / 960) % 1; // dia de 16 min
    const day = setDayTime(tod);
    hornCD -= dt;
    if (me.car) { const c = CARS.get(me.car); if (!c) me.car = null; else if (c.driver === ME) drive(dt); }
    else if (!uiOpen()) walk(dt);
    smoothRemoteCars(dt); trafficStep(dt); trafficTick(dt); trafficVisual(dt);
    for (const c of CARS.values()) updateCarVis(c, dt);
    updAvatars(dt); updSparks(dt);
    updCamera(dt);
    target = document.pointerLockElement === R.domElement ? findTarget() : null;
    updGhosts();
    highlight(target ? (target.t === 'part' ? target.p.mesh : target.t === 'slot' ? target.car.vis.slots[target.slot] : null) : null);
    const desc = describe(target);
    // segurar E
    if (holdT > 0) {
      const same = target && holdKey && target.t === holdKey.t && target.car === holdKey.car && target.slot === holdKey.slot;
      if (!K.KeyE || !same || !desc || desc[1] <= 0) holdT = 0;
      else { holdT += dt; $('holdfill').style.width = Math.min(100, holdT / desc[1] * 100) + '%'; if (holdT >= desc[1]) { doHold(target); holdT = 0; K.KeyE = 0; } }
    }
    // farol do meu carro à noite
    const c = me.car && CARS.get(me.car), nl = c ? ['lightL', 'lightR'].filter(s => c.slots[s]).length : 0, b = c && part(c, 'battery');
    if (c && c.lt && nl && b && b.spec.charge > 1) { headL.intensity = (1 - day) * 1.3 * nl / 2 + .2; const fx = Math.sin(c.h), fz = -Math.cos(c.h); headL.position.set(c.x + fx * MODELS[c.model].L / 2, 1, c.z + fz * MODELS[c.model].L / 2); headL.target.position.set(c.x + fx * 25, 0, c.z + fz * 25); }
    else headL.intensity = 0;
    engineSound(dt); netTick(dt); hudUpdate(dt, desc);
  }
  R.render(scene, cam);
})(last);
