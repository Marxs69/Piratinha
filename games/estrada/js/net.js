/* Estrada Livre — multijogador, no mesmo esquema do Grand Chronicle.
   Anfitrião autoritativo: quem abre a sala decide peças, carros e trânsito; cada um simula o próprio corpo e o carro que dirige.
   Transportes, todos com a mesma cara { selfId, send(msg, alvo?), onMsg, onJoin, onLeave, leave }:
   - p2p: WebRTC via Trystero (lib/trystero.js, MIT), que usa relays Nostr públicos só para os navegadores se acharem;
   - bc:  BroadcastChannel, para testar com duas abas do mesmo navegador (código de sala começando com "local").
   Protocolo (campo m): join {name, color, proto} → welcome {pid, snap, players, spawn} (gzip) ou deny {why};
   a (ação) · p (jogador) · c (carro dirigido) · tr (trânsito) · tod · pj/pl (entrou/saiu) · chat · horn · ping · kick. */
'use strict';
const NET_APP = 'piratinha-estrada-1', NET_PROTO = 2, NET_MAX = 8, NET_DEAD_MS = 20000;
const NET = { mode: 'solo', t: null, code: '', peers: new Map(), hostId: null, nextPid: 1, hostSeen: 0, retry: null, hb: null, bg: null, unread: 0 };

function bcTransport(code) {
  const ch = new BroadcastChannel('estrada-' + code), me = Math.random().toString(36).slice(2, 10), peers = new Set();
  const t = { selfId: me, onMsg: null, onJoin: null, onLeave: null };
  const post = (k, data, to) => ch.postMessage({ k, from: me, to: to || null, data });
  ch.onmessage = e => {
    const m = e.data; if (m.from === me || (m.to && m.to !== me)) return;
    if (m.k === 'hi' || m.k === 'hey') { if (!peers.has(m.from)) { peers.add(m.from); t.onJoin && t.onJoin(m.from); } if (m.k === 'hi') post('hey', null, m.from); }
    else if (m.k === 'bye') { if (peers.delete(m.from)) t.onLeave && t.onLeave(m.from); }
    else if (m.k === 'm') t.onMsg && t.onMsg(m.data, m.from);
  };
  t.send = (data, to) => post('m', data, to);
  t.leave = () => { post('bye'); ch.close(); };
  addEventListener('pagehide', () => post('bye'));
  setTimeout(() => post('hi'), 0);
  return Promise.resolve(t);
}
async function p2pTransport(code) {
  const { joinRoom } = await import('./lib/trystero.js');
  const room = joinRoom({ appId: NET_APP, identity: 'none' }, 'sala-' + code), act = room.makeAction('m');
  await room.ready;
  const self = await room.getSelf();
  const t = { selfId: self.peerId, onMsg: null, onJoin: null, onLeave: null };
  act.onMessage((data, meta) => t.onMsg && t.onMsg(data, meta.peerId));
  room.onPeerJoin(c => t.onJoin && t.onJoin(c.peerId));
  room.onPeerLeave(c => t.onLeave && t.onLeave(c.peerId));
  t.send = (data, to) => act.send(data, to ? { target: to } : undefined).catch(e => console.warn('Estrada: envio falhou', e));
  t.leave = () => room.leave();
  return t;
}
const roomKey = code => String(code || '').trim().toLowerCase();
const openTransport = code => roomKey(code).startsWith('local') ? bcTransport(roomKey(code)) : p2pTransport(roomKey(code));
// relógio num Worker: aba escondida quase para os timers; o anfitrião precisa seguir mandando o trânsito e o ping
function workerClock(hz, fn) {
  let w = null, id = null, alive = false, stopped = false;
  const fallback = () => { if (id || stopped) return; if (w) w.terminate(); w = null; id = setInterval(fn, 1000 / hz); };
  try { w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), ' + (1000 / hz) + ');'], { type: 'text/javascript' })));
    w.onmessage = () => { alive = true; fn(); }; w.onerror = fallback; setTimeout(() => { if (!alive) fallback(); }, 600); } catch (e) { fallback(); }
  return () => { stopped = true; if (w) w.terminate(); if (id) clearInterval(id); };
}
// gzip quando existe CompressionStream; senão texto puro
async function netPack(obj) {
  const s = JSON.stringify(obj); if (typeof CompressionStream === 'undefined') return s;
  return new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
const NET_MAX_BYTES = 8e6;   // limite do texto descomprimido (evita bomba de gzip)
async function netUnpack(d) {
  if (typeof d === 'string') { if (d.length > NET_MAX_BYTES) throw new Error('grande demais'); return JSON.parse(d); }
  const rd = new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > NET_MAX_BYTES) { rd.cancel(); throw new Error('grande demais'); } parts.push(value); }
  return JSON.parse(await new Blob(parts).text());
}
// o que um cliente pode pedir; o resto (dano resolvido, peça caindo, etc.) só o anfitrião gera
const CLIENT_ACTS = new Set(['pick', 'drop', 'install', 'remove', 'enter', 'exit', 'spawn', 'del', 'xfer', 'fill', 'charge', 'dmg', 'flip', 'lid', 'paint', 'fix', 'repair', 'kill', 'tree', 'push', 'buycar']);
const amtOk = (v, max) => finite(v) && v >= 0 && v <= max;
const finite = v => Number.isFinite(v) && Math.abs(v) < 1e5, idOk = v => typeof v === 'string' && v.length < 16;
function validAct(a, pid) {
  if (!a || typeof a !== 'object' || !CLIENT_ACTS.has(a.type)) return false;
  if (a.part != null && !idOk(a.part)) return false; if (a.car != null && !idOk(a.car)) return false;
  if (a.slot != null && !Object.prototype.hasOwnProperty.call(SLOT, a.slot)) return false;
  if (a.pos != null && !(Array.isArray(a.pos) && a.pos.length === 4 && a.pos.every(finite))) return false;
  switch (a.type) {
    case 'dmg': return Array.isArray(a.slots) && a.slots.length <= 8 && a.slots.every(s => Object.prototype.hasOwnProperty.call(SLOT, s)) && finite(a.d) && a.d >= 0 && a.d <= 100 && CARS.get(a.car) && CARS.get(a.car).driver === pid;
    case 'xfer': return idOk(a.from) && idOk(a.to) && amtOk(a.amt, 20);
    case 'fill': return ['gasolina', 'diesel', 'agua'].includes(a.ft) && amtOk(a.amt, 20);
    case 'charge': return amtOk(a.amt, 50);
    case 'repair': return amtOk(a.amt, 10);
    case 'lid': return LIDS.includes(a.slot) && amtOk(a.ang, 1.3);
    case 'tree': return Number.isInteger(a.k) && Number.isInteger(a.i) && a.i >= 0 && a.i < 400;
    case 'push': return Number.isInteger(a.i) && a.i >= 0 && a.i < 64 && [a.vx, a.vz, a.yv].every(v => finite(v) && Math.abs(v) < 60);
    case 'buycar': a.pid = pid; return true;
    case 'paint': return Number.isInteger(a.color) && a.color >= 0 && a.color <= 0xffffff;
    case 'kill': return idOk(a.id);
    case 'pick': case 'remove': return a.i == null || (Number.isInteger(a.i) && a.i >= 0 && a.i < INV_N);
    case 'spawn': { const it = SHOP.find(s => s.kind === a.kind && JSON.stringify(s.spec) === JSON.stringify(a.spec)); if (!it || !a.pos) return false; a.model = 'loja'; a.color = PRIMER; delete a.held; return true; }
    case 'enter': return a.seat === 'D' || a.seat === 'P';
  }
  return true;
}
const isPacked = d => d instanceof Uint8Array || d instanceof ArrayBuffer || typeof d === 'string';

function netSend(d) { if (NET.mode === 'client' && NET.t && NET.hostId) NET.t.send(d, NET.hostId); }
function netBroadcast(d, except) { if (NET.mode !== 'host' || !NET.t) return; if (except == null) NET.t.send(d); else for (const [peer, p] of NET.peers) if (p.pid !== except) NET.t.send(d, peer); }
function plInfo(p) { return { id: p.id, name: p.name, color: p.color, x: p.x, y: p.y || 0, z: p.z, yaw: p.yaw || 0, car: p.car || null, seat: p.seat || null, sel: p.sel || 0 }; }
function peerOf(pid) { for (const [peer, p] of NET.peers) if (p.pid === pid) return peer; return null; }

/* ---------- anfitrião ---------- */
async function openRoom(code) {
  if (NET.mode !== 'solo') return NET.code;
  code = roomKey(code); const t = await openTransport(code); NET.t = t; NET.mode = 'host'; NET.code = code;
  t.onJoin = () => { }; t.onLeave = peer => dropPeer(peer, 'left'); t.onMsg = (m, from) => hostMsg(m, from);
  startBeat(); if (NET.bg) NET.bg(); NET.bg = workerClock(10, bgPump);
  return code;
}
// com a aba escondida o requestAnimationFrame para: o anfitrião continua o trânsito e o envio por aqui
function bgPump() { if (!document.hidden || NET.mode !== 'host') return; ensureGen(); trafficStep(.1); trafficTick(.1, true); wildStep(.1); wildTick(.1, true); netBroadcast({ m: 'tod', tod }); }
function dropPeer(peer, why) {
  const p = NET.peers.get(peer); if (!p) return; NET.peers.delete(peer);
  const pl = PLAYERS.get(p.pid);
  if (pl) for (const id of [pl.big, ...pl.inv]) if (id) hostAct({ type: 'drop', pid: p.pid, part: id, pos: [pl.x + rnd(-.6, .6), 0, pl.z + rnd(-.6, .6), 0] });
  if (pl && pl.car) hostAct({ type: 'exit', pid: p.pid, car: pl.car });
  removePlayer(p.pid); netBroadcast({ m: 'pl', id: p.pid }); sysChat(t(why, p.name)); updPlayerList();
}
function kick(peer) { if (NET.mode !== 'host') return; NET.t.send({ m: 'kick' }, peer); dropPeer(peer, 'kicked'); }
function spawnNearHost() {
  if (me.car) { const c = CARS.get(me.car), F = frame(MODELS[c.model]), lx = -(F.W / 2 + 1.6), lz = F.seatZ + 1.2, cc = Math.cos(c.h), sn = Math.sin(c.h); return { x: c.x + lx * cc - lz * sn, z: c.z + lx * sn + lz * cc }; }
  return { x: me.x + Math.cos(me.yaw) * 1.6, z: me.z + Math.sin(me.yaw) * 1.6 };
}
function hostMsg(m, from) {
  if (!m || !m.m) return; const p = NET.peers.get(from);
  if (m.m === 'join') {
    if (p) { sendWelcome(from, p.pid); return; }                     // pedido repetido: manda o mundo de novo
    if (m.proto !== NET_PROTO) { NET.t.send({ m: 'deny', why: t('denyVer') }, from); return; }
    if (NET.peers.size + 1 >= NET_MAX) { NET.t.send({ m: 'deny', why: t('denyFull', NET_MAX) }, from); return; }
    const pid = 'u' + (NET.nextPid++), sp = spawnNearHost(), name = String(m.name || 'Piloto').slice(0, 16);
    NET.peers.set(from, { pid, name, seen: Date.now() });
    const pl = addPlayer({ id: pid, name, color: m.color | 0, x: sp.x, y: 0, z: sp.z, yaw: me.yaw });
    netBroadcast({ m: 'pj', p: plInfo(pl) }, pid); hostAct({ type: 'spawn', kind: 'chave', spec: {}, model: 'loja', held: pid, pos: [sp.x, 0, sp.z, 0] }); sendWelcome(from, pid); sysChat(t('joined', name)); updPlayerList(); return;
  }
  if (!p) return; p.seen = Date.now(); const pid = p.pid;
  switch (m.m) {
    case 'ping': return;
    case 'a': if (validAct(m.a, pid)) { m.a.pid = pid; hostAct(m.a); } break;
    case 'p': m.pid = pid; applyP(m); netBroadcast(m, pid); break;
    case 'c': { const c = CARS.get(m.id); if (c && c.driver === pid) { applyC(m); netBroadcast(m, pid); } break; }
    case 'chat': { const line = { n: p.name, x: String(m.x || '').slice(0, 140) }; addChat(line); netBroadcast({ m: 'chat', line }); break; }
    case 'horn': netBroadcast(m, pid); hornAt(m.id); break;
  }
}
function sendWelcome(peer, pid) {
  const pl = PLAYERS.get(pid);
  netPack({ m: 'welcome', pid, snap: snapshot(false), players: [...PLAYERS.values()].map(plInfo), spawn: { x: pl.x, z: pl.z }, yaw: me.yaw, tod, traf: trafficSnap(), an: { d: [...ANIM.values()].map(a => [a.id, a.k === 'vaca' ? 1 : 0, Math.round(a.x * 10), Math.round(a.z * 10), Math.round(a.h * 100), a.st, 0]) } })
    .then(d => NET.t && NET.t.send(d, peer));
}

/* ---------- cliente ---------- */
async function joinRoom(code, name, color, onFail) {
  code = roomKey(code); let t;
  try { t = await openTransport(code); } catch (e) { onFail(e.message); return; }
  NET.t = t; NET.mode = 'client'; NET.code = code; NET.hostId = null;
  const asked = new Set();
  t.onJoin = peer => { if (NET.hostId == null) { asked.add(peer); t.send({ m: 'join', name, color, proto: NET_PROTO }, peer); } };
  // reenvia até ter resposta: a conexão pode abrir antes destes avisos e mensagens se perdem
  clearInterval(NET.retry); NET.retry = setInterval(() => { if (NET.t !== t) return clearInterval(NET.retry); if (playing) return clearInterval(NET.retry); t.send({ m: 'join', name, color, proto: NET_PROTO }); }, 1500);
  t.onLeave = peer => { if (peer === NET.hostId) roomClosed('hostLeft'); };
  t.onMsg = async (raw, from) => {
    if (NET.hostId ? from !== NET.hostId : !asked.has(from) && !roomKey(code).startsWith('local')) return;
    let m; try { m = isPacked(raw) ? await netUnpack(raw instanceof ArrayBuffer ? new Uint8Array(raw) : raw) : raw; } catch (e) { return; }
    if (!m || !m.m || NET.t !== t) return;
    if (m.m === 'deny') { onFail(m.why); netClose(); return; }
    if (m.m === 'welcome') { if (playing) return; NET.hostId = from; NET.hostSeen = Date.now(); startBeat(); onWelcome(m); return; }
    if (from !== NET.hostId) return; NET.hostSeen = Date.now();
    switch (m.m) {
      case 'ping': break;
      case 'a': applyAct(m.a); break;
      case 'p': applyP(m); break;
      case 'c': applyC(m); break;
      case 'tr': trafficRecv(m); break;
      case 'an': wildRecv(m); break;
      case 'pj': if (!PLAYERS.has(m.p.id)) addPlayer(m.p); sysChat(t('joined', m.p.name)); updPlayerList(); break;
      case 'pl': { const p = PLAYERS.get(m.id); removePlayer(m.id); if (p) sysChat(t('left', p.name)); updPlayerList(); break; }
      case 'tod': tod = m.tod; break;
      case 'chat': addChat(m.line); break;
      case 'horn': hornAt(m.id); break;
      case 'kick': roomClosed('kickedMe'); break;
    }
  };
}
function onWelcome(w) {
  menuStop();
  IS_HOST = false; ME = w.pid; PLAYERS.clear();
  for (const p of w.players) addPlayer(p);
  loadSnapshot(w.snap); trafficRecv(w.traf, true); wildRecv(w.an); tod = w.tod;
  me.x = w.spawn.x; me.z = w.spawn.z; me.yaw = w.yaw || 0; startPlaying(); updPlayerList();
}
// sinal de vida a cada 2 s: quem some por 20 s sai da sala
function startBeat() { if (NET.hb) NET.hb(); NET.hb = workerClock(.5, beat); }
function beat() {
  if (!NET.t) return; const now = Date.now();
  if (NET.mode === 'host') { if (NET.peers.size) NET.t.send({ m: 'ping' }); for (const [id, p] of [...NET.peers]) if (now - p.seen > NET_DEAD_MS) dropPeer(id, 'lost'); }
  else if (NET.mode === 'client' && NET.hostId) { NET.t.send({ m: 'ping' }, NET.hostId); if (now - NET.hostSeen > NET_DEAD_MS) roomClosed('noHost'); }
}
function roomClosed(why) { netClose(); toast(t(why)); setTimeout(reload, 2500); }
function netClose() {
  clearInterval(NET.retry); if (NET.hb) NET.hb(); if (NET.bg) NET.bg(); NET.hb = NET.bg = null;
  if (NET.t) NET.t.leave(); NET.t = null; NET.mode = 'solo'; NET.peers.clear(); NET.hostId = null; updPlayerList();
}
function sayChat(x) { x = String(x || '').trim().slice(0, 140); if (!x) return; if (NET.mode === 'host') { const line = { n: myName, x }; addChat(line); netBroadcast({ m: 'chat', line }); } else netSend({ m: 'chat', x }); }
function sysChat(x) { const line = { sys: 1, x }; addChat(line); if (NET.mode === 'host') netBroadcast({ m: 'chat', line }); }

/* ---------- estado periódico ---------- */
function applyP(d) { const p = PLAYERS.get(d.pid); if (!p || d.pid === ME) return; p.tx = d.x; p.ty = d.y; p.tz = d.z; p.tyaw = d.yaw; p.mv = d.mv; p.cr = !!d.cr; const sel = d.sel | 0; if (sel >= 0 && sel < INV_N && sel !== p.sel) { p.sel = sel; refreshHand(p.id); } }
function applyC(d) {
  const c = CARS.get(d.id); if (!c || c.driver === ME) return;
  c.tx = d.x; c.tz = d.z; c.th = d.h; c.vx = d.vx; c.vz = d.vz; c.steer = d.st; c.gear = d.g; c.eng = d.e; c.lt = d.l; c.hb = d.hb; c.hbOn = d.hbo; c.br = d.br; c.rpm = d.r; c.flip = d.fl; c.flipDir = d.fd; c.boost = d.bo; c.temp = d.tp;
  if (c.tx0 == null) { c.x = d.x; c.z = d.z; c.h = d.h; } c.tx0 = 1;
  const tk = part(c, 'tank'), bt = part(c, 'battery'); if (tk && finite(d.f)) tk.spec.fl.amt = cl(d.f, 0, tk.spec.fl.cap); if (bt && finite(d.b)) bt.spec.charge = cl(d.b, 0, bt.spec.cap);
}
let netT = 0;
function netTick(dt) {
  if (NET.mode === 'solo' || !playing) return; netT += dt; if (netT < .066) return; netT = 0;
  const pmsg = { m: 'p', pid: ME, x: me.x, y: me.y, z: me.z, yaw: me.yaw, mv: me.moving ? 1 : 0, sel: me.sel, cr: me.crouch ? 1 : 0 };
  if (NET.mode === 'client') netSend(pmsg); else netBroadcast(pmsg);
  const c = me.car && CARS.get(me.car);
  if (c && c.driver === ME) {
    const tk = part(c, 'tank'), bt = part(c, 'battery');
    const cm = { m: 'c', id: c.id, x: +c.x.toFixed(3), z: +c.z.toFixed(3), h: +c.h.toFixed(4), vx: c.vx, vz: c.vz, st: c.steer, g: c.gear, e: c.eng, l: c.lt, hb: c.hb, hbo: c.hbOn, br: c.br, r: c.rpm | 0, fl: c.flip, fd: c.flipDir, bo: c.boost, tp: Math.round(c.temp || 20), f: tk ? tk.spec.fl.amt : null, b: bt ? bt.spec.charge : null };
    if (NET.mode === 'client') netSend(cm); else netBroadcast(cm);
  }
}
function smoothRemoteCars(dt) {
  for (const c of CARS.values()) {
    if (!c.driver || c.driver === ME || c.tx == null) continue;
    c.tx += (c.vx || 0) * dt; c.tz += (c.vz || 0) * dt; const k = Math.min(1, dt * 10);
    c.x += (c.tx - c.x) * k; c.z += (c.tz - c.z) * k; c.h += Math.atan2(Math.sin(c.th - c.h), Math.cos(c.th - c.h)) * k;
  }
}
