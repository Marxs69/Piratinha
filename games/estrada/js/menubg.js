/* Fundo do menu principal: a câmera passeia pela garagem inicial (personagem esperando ao lado do Unno), sai para a rodovia
   com trânsito e às vezes aparece um OVNI ou um cervo/vaca atravessando. Mundo de mentira, com semente fixa; é desmontado
   antes de começar ou entrar num jogo. */
let MENU = null;
function menuStart() {
  clearWorld(); resetWorld(424242); NID = 1; IS_HOST = true; ME = 'h'; tod = .66;
  me.x = 30; me.z = CH / 2 + 1; hostAct({ type: 'gen', k: 0 });
  const col = +(localStorage.getItem('estrada.color') || 0x2a6fd0), pl = addPlayer({ id: 'menu', name: '', color: col, x: 29.5, y: 0, z: 151.5, yaw: -Math.PI / 2 });
  trafficInit(); for (const c of TRAF) c.z = 150 + rnd(-500, 500);
  const V = (x, y, z) => new T.Vector3(x, y, z);
  // caminho da câmera (posição e ponto olhado), fechado
  const P = [V(41, 2.4, 158), V(34, 1.7, 156), V(23, 2.6, 151), V(13, 3.6, 136), V(-4, 5, 120), V(-12, 7, 165), V(4, 5.5, 182), V(30, 4, 170)];
  const L = [V(30, 1.2, 151), V(35, .8, 145), V(36, 1.2, 147), V(0, 1, 70), V(0, 1, 260), V(0, 1.5, 40), V(30, 1.5, 150), V(30, 1.3, 151)];
  MENU = { t: 0, pl, pos: new T.CatmullRomCurve3(P, true, 'centripetal'), look: new T.CatmullRomCurve3(L, true, 'centripetal'), animT: rnd(6, 14), lt: new T.Vector3() };
  ufoT = rnd(4, 10);
}
function menuStop() {
  if (!MENU) return; MENU = null;
  removePlayer('menu'); trafficClear(); wildClear(); clearWorld();
  if (UFO) { S.remove(UFO.g); UFO = null; } ufoT = 30;
}
function menuFrame(dt) {
  const M = MENU; M.t += dt; tod = (tod + dt / 300) % 1;
  const day = setDayTime(tod);
  trafficStep(dt); trafficVisual(dt); wildStep(dt); wildVisual(dt);
  for (const c of CARS.values()) updateCarVis(c, dt);
  // personagem esperando: olha em volta de vez em quando
  const av = M.pl.av, look = Math.sin(M.t * .35) * .6 + Math.sin(M.t * 1.3) * .08;
  av.position.set(29.5, 0, 151.5); av.rotation.set(0, Math.PI / 2 - look, 0); animAvatar(av, 0, dt, 0, 0);
  av.userData.A[0].rotation.x = Math.sin(M.t * .8) * .05; av.userData.hd.rotation.y = Math.sin(M.t * .5 + 1) * .4;
  // câmera: uma volta a cada 80 s
  const u = ((M.t + .05) / 80) % 1; cam.position.copy(M.pos.getPointAt(u)); M.look.getPointAt(u, M.lt); cam.lookAt(M.lt);
  // cervo ou vaca atravessando a rodovia de vez em quando
  M.animT -= dt;
  if (M.animT <= 0) { M.animT = rnd(14, 28);
    if (ANIM.size < 2) { const cow = Math.random() < .4, z = cam.position.z + rnd(-60, 60), sd = Math.random() < .5 ? -1 : 1, a = addAnimal('a' + (AID++), cow ? 'vaca' : 'cervo', sd * rnd(18, 28), z, 0);
      a.home = chunkOf(z); a.tx = -sd * rnd(18, 30); a.tz = z + rnd(-10, 10); a.st = 0; a.t = 60; a.age = 0; } }
  // depois de atravessar segue para longe da estrada e some quando a câmera não vê
  for (const a of [...ANIM.values()]) { a.age = (a.age || 0) + dt; if (a.st === 1) { a.tx = a.x + Math.sign(a.x || 1) * 60; a.tz = a.z; a.st = 0; a.t = 60; }
    if (a.age > 20 && Math.hypot(a.x - cam.position.x, a.z - cam.position.z) > 140) removeAnimal(a.id); }
  updChunks(cam.position.z, 2); skyUpdate(dt, day); if (!UFO && ufoT > 30) ufoT = rnd(8, 22);
}
