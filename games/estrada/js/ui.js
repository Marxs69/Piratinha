// HUD, menus, loja, sala multijogador e chat.
const $ = id => document.getElementById(id);
let toastT;
let bigT = 0;
function bigMsg(s) { const e = $('big-msg'); if (!e) return toast(s); e.textContent = s; e.style.opacity = 1; clearTimeout(bigT); bigT = setTimeout(() => e.style.opacity = 0, 3500); }
function toast(s) { const e = $('toast'); e.textContent = s; e.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => e.style.opacity = 0, 2600); }
function flash() { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = .85; setTimeout(() => { f.style.transition = 'opacity .6s'; f.style.opacity = 0; }, 60); }
function fade() { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1; setTimeout(() => { f.style.transition = 'opacity 1.5s'; f.style.opacity = 0; }, 400); }
const money$ = v => t('money', Math.round(v).toLocaleString(LANG === 'pt' ? 'pt-BR' : 'en-US'));
const escapeH = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hexCol = c => '#' + ((c | 0) >>> 0 & 0xffffff).toString(16).padStart(6, '0');
const uiOpen = () => shopOpen || roomOpen || modalOpen || paintOpen || optOpen;

// ---------- chat ----------
const CHAT = [];
function lineEl(l) { const d = document.createElement('div'); if (l.sys) { d.className = 'sys'; d.textContent = l.x; } else { const b = document.createElement('b'); b.textContent = l.n + ': '; d.append(b, document.createTextNode(l.x)); } return d; }
function addChat(l) {
  CHAT.push(l); if (CHAT.length > 100) CHAT.shift();
  const d = lineEl(l); $('chatlog').appendChild(d); while ($('chatlog').children.length > 6) $('chatlog').firstChild.remove(); setTimeout(() => d.style.opacity = 0, 9000);
  if (roomOpen) drawRoom(); else NET.unread++;
}
function showChat(n, x) { addChat({ n, x }); }

// ---------- sala (estilo Chronicle) ----------
let roomOpen = false, modalOpen = false;
function updPlayerList() { if (roomOpen) drawRoom(); }
function roomBadge() { return NET.mode === 'solo' ? '' : '🌐 ' + NET.code.toUpperCase() + ' · ' + PLAYERS.size + '/' + NET_MAX + (NET.unread ? ' · 💬' + NET.unread : '') + '  [Tab]'; }
function toggleRoom(on) {
  if (NET.mode === 'solo') return; roomOpen = on == null ? !roomOpen : on; $('room').style.display = roomOpen ? 'flex' : 'none';
  if (roomOpen) { NET.unread = 0; drawRoom(); document.exitPointerLock && document.exitPointerLock(); setTimeout(() => $('roomin').focus(), 0); } else lockPointer();
}
function drawRoom() {
  $('roomtitle').textContent = '🌐 ' + t('roomLbl') + ' ' + NET.code.toUpperCase();
  const pl = $('roompl'); pl.innerHTML = '';
  for (const p of PLAYERS.values()) {
    const row = document.createElement('div'); row.className = 'prow'; const dot = document.createElement('span'); dot.style.color = hexCol(p.color); dot.textContent = '● ';
    const nm = document.createElement('span'); nm.textContent = p.name + (p.id === 'h' ? ' 👑' : '') + (p.id === ME ? ' (' + t('you') + ')' : ''); row.append(dot, nm);
    const peer = NET.mode === 'host' && p.id !== ME ? peerOf(p.id) : null;
    if (peer) { const b = document.createElement('button'); b.className = 'sm red'; b.textContent = t('kick'); b.onclick = () => { kick(peer); drawRoom(); }; row.append(b); }
    pl.append(row);
  }
  const log = $('roomlog'); log.innerHTML = ''; CHAT.forEach(l => log.append(lineEl(l))); log.scrollTop = log.scrollHeight;
}
function hostRoomModal() {
  modalOpen = true; showPause(false); $('rmodal').style.display = 'block';
  $('rcode').value = 'ESTRADA' + (Math.random() * 900 + 100 | 0); $('rmsg').textContent = '';
}
function closeModal() { modalOpen = false; $('rmodal').style.display = 'none'; }

// ---------- loja ----------
let shopOpen = false, shopDrop = null;
function openShop(filter, drop) {
  shopOpen = true; shopDrop = drop; document.exitPointerLock && document.exitPointerLock();
  const ok = s => filter === 'pc' ? s.cat === 'catPc' : filter === 'posto' ? s.cat === 'catOther' || (s.kind === 'bateria' && !s.spec.psu) : s.cat !== 'catPc';
  const cats = [...new Set(SHOP.filter(ok).map(s => s.cat))];
  $('shopbody').innerHTML = cats.map(c => '<div class="gt">' + t(c) + '</div><div class="gb">' + SHOP.map((s, i) => s.cat !== c || !ok(s) ? '' :
    '<button data-i="' + i + '"><span class="ic">' + (ICON[s.kind] || '') + '</span>' + escapeH(partName({ kind: s.kind, spec: s.spec, model: 'loja' })) + '<small>' + money$(s.price) + (s.spec.tq ? ' · ' + s.spec.tq + ' N·m' : s.spec.grip ? ' · grip ' + s.spec.grip : '') + '</small></button>').join('') + '</div>').join('');
  $('shopmoney').textContent = money$(money); $('shop').style.display = 'block';
}
function closeShop() { shopOpen = false; $('shop').style.display = 'none'; lockPointer(); }

// ---------- oficina: pintura e lataria ----------
let paintOpen = false, paintCar = null, paintCol = null;
const PAINT_PRICE = 200, fixPrice = c => Math.round((100 - (c.hp == null ? 100 : c.hp)) * 9);
function openPaint(c) {
  paintOpen = true; paintCar = c; paintCol = c.color; document.exitPointerLock && document.exitPointerLock();
  $('ptitle').textContent = MODELS[c.model].n;
  $('pswatch').innerHTML = CAR_COLORS.concat([0xff69b4, 0x00bcd4, 0x9acd32, 0xd4a72c, 0x5d4037, 0xffffff]).map(x => '<button data-c="' + x + '" style="background:' + hexCol(x) + '"></button>').join('');
  $('pcustom').value = hexCol(c.color); drawPaint(); $('paint').style.display = 'block';
}
function drawPaint() {
  const c = paintCar; [...$('pswatch').children].forEach(b => b.classList.toggle('on', +b.dataset.c === paintCol));
  $('pdo').textContent = t('paintDo', PAINT_PRICE); $('pfix').textContent = t('fixDo', fixPrice(c), Math.round(c.hp == null ? 100 : c.hp)); $('pfix').disabled = fixPrice(c) < 1;
  $('pmoney').textContent = money$(money);
}
function closePaint() { paintOpen = false; $('paint').style.display = 'none'; lockPointer(); }

// ---------- opções ----------
let optOpen = false;
function openOpts() { optOpen = true; showPause(false); $('opts').style.display = 'block'; drawOpts(); }
function closeOpts() { optOpen = false; $('opts').style.display = 'none'; saveOpts(); if (playing) lockPointer(); else $('menu').style.display = 'flex'; }
function drawOpts() {
  $('ovol').value = OPT.vol * 100; $('osens').value = OPT.sens * 100; $('ofov').value = OPT.fov; $('oview').value = OPT.view; $('oauto').checked = !!OPT.auto; $('oinv').checked = !!OPT.invY;
  $('ovolv').textContent = Math.round(OPT.vol * 100) + '%'; $('osensv').textContent = OPT.sens.toFixed(2); $('ofovv').textContent = OPT.fov + '°'; $('oviewv').textContent = t('view' + OPT.view);
}
function saveOpts() { localStorage.setItem('estrada.opts', JSON.stringify(OPT)); applyOpts(); }

// ---------- inventário ----------
function drawInv() {
  const pl = plOf(ME); if (!pl) return; const box = $('inv'); if (box.children.length !== INV_N) box.innerHTML = Array.from({ length: INV_N }, (_, i) => '<div class="slot"><b>' + (i + 1) + '</b><span class="ic"></span><small></small><i></i></div>').join('');
  for (let i = 0; i < INV_N; i++) {
    const el = box.children[i], p = pl.inv[i] && PARTS.get(pl.inv[i]), f = p && fluidOf(p);
    el.classList.toggle('on', i === me.sel && !pl.big); el.children[1].textContent = p ? ICON[p.kind] || '•' : ''; el.children[2].textContent = p ? partName(p).split(' · ')[0] : '';
    el.children[3].style.width = f ? f.amt / f.cap * 100 + '%' : p && p.kind === 'bateria' ? p.spec.charge / p.spec.cap * 100 + '%' : '0';
    el.children[3].style.background = f && f.ft ? hexCol(FLUIDS[f.ft]) : '#4ade80'; el.title = p ? partName(p, true) : '';
  }
  const b = pl.big && PARTS.get(pl.big); $('big').textContent = b ? '✋ ' + (ICON[b.kind] || '') + ' ' + partName(b, true) : '';
}

function initUI() {
  $('shopbody').onclick = e => { const b = e.target.closest('button'); if (!b) return; const s = SHOP[+b.dataset.i]; if (money < s.price) return toast(t('noMoney'));
    money -= s.price; const d = shopDrop || [me.x, me.z]; act({ type: 'spawn', kind: s.kind, spec: s.spec, model: 'loja', pos: [d[0] + rnd(-1, 1), 0, d[1] + rnd(-1.5, 1.5), rnd(0, 6)] });
    toast(t('bought', t(s.kind))); sfx('cash', .5); $('shopmoney').textContent = money$(money); };
  $('shopclose').onclick = closeShop;
  // oficina
  $('pswatch').onclick = e => { const b = e.target.closest('button'); if (!b) return; paintCol = +b.dataset.c; $('pcustom').value = hexCol(paintCol); drawPaint(); };
  $('pcustom').oninput = () => { paintCol = parseInt($('pcustom').value.slice(1), 16); drawPaint(); };
  $('pdo').onclick = () => { if (money < PAINT_PRICE) return toast(t('noMoney')); money -= PAINT_PRICE; act({ type: 'paint', car: paintCar.id, color: paintCol }); toast(t('painted')); sfx('fuel', .4); drawPaint(); };
  $('pfix').onclick = () => { const v = fixPrice(paintCar); if (money < v) return toast(t('noMoney')); money -= v; act({ type: 'fix', car: paintCar.id }); paintCar.hp = 100; toast(t('repaired')); sfx('ratchet', .6); drawPaint(); };
  $('pclose').onclick = closePaint;
  // opções
  $('ovol').oninput = () => { OPT.vol = $('ovol').value / 100; drawOpts(); applyOpts(); };
  $('osens').oninput = () => { OPT.sens = $('osens').value / 100; drawOpts(); };
  $('ofov').oninput = () => { OPT.fov = +$('ofov').value; drawOpts(); applyOpts(); };
  $('oview').oninput = () => { OPT.view = +$('oview').value; drawOpts(); };
  $('oauto').onchange = () => { OPT.auto = $('oauto').checked ? 1 : 0; };
  $('oinv').onchange = () => { OPT.invY = $('oinv').checked ? 1 : 0; };
  $('olang').onclick = () => { saveOpts(); setLang(LANG === 'pt' ? 'en' : 'pt'); if (!playing) location.reload(); else { document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t)); drawOpts(); } };
  $('oback').onclick = closeOpts; $('popts').onclick = openOpts; $('mopts').onclick = () => { $('menu').style.display = 'none'; openOpts(); };
  // sala
  $('roomin').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { sayChat($('roomin').value); $('roomin').value = ''; } else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); toggleRoom(false); } };
  $('roomclose').onclick = () => toggleRoom(false);
  $('ropen').onclick = async () => { const code = $('rcode').value.trim(); if (!code) return; $('rmsg').textContent = t('connecting');
    try { await openRoom(code); closeModal(); toast(t('roomOpened', NET.code.toUpperCase())); sysChat(t('roomOpened', NET.code.toUpperCase())); lockPointer(); }
    catch (e) { $('rmsg').textContent = t('connFail', e.message); } };
  $('rcancel').onclick = () => { closeModal(); lockPointer(); };
  // menu principal
  $('mname').value = localStorage.getItem('estrada.name') || ('Piloto' + (Math.random() * 900 + 100 | 0));
  $('mcont').style.display = localStorage.getItem('estrada.world') ? '' : 'none';
  $('mlang').onclick = () => { setLang(LANG === 'pt' ? 'en' : 'pt'); location.reload(); };
  const who = () => { myName = $('mname').value.trim().slice(0, 16) || 'Piloto'; localStorage.setItem('estrada.name', myName); myColor = +(localStorage.getItem('estrada.color') || (Math.random() * 0xffffff | 0)); localStorage.setItem('estrada.color', myColor); };
  $('mnew').onclick = () => { who(); money = 1500; startLocal(false); };
  $('mcont').onclick = () => { who(); startLocal(true); };
  $('mjoin').onclick = () => { who(); const code = $('mcode').value.trim(); if (!code) return; $('mstat').textContent = t('searching');
    try { const sv = JSON.parse(localStorage.getItem('estrada.me') || '{}'); money = sv.money != null ? sv.money : 1500; } catch (e) { }
    ME = 'tmp'; joinRoom(code, myName, myColor, err => { $('mstat').textContent = t('connFail', err); }); };
  // pausa
  $('presume').onclick = () => lockPointer();
  $('proom').onclick = () => {
    if (NET.mode === 'solo') hostRoomModal();
    else { const client = NET.mode === 'client'; netClose(); if (client) { reload(); return; } toast(t('roomClosed')); drawPause(); }
  };
  $('psave').onclick = () => { saveGame(); toast(t('saved')); };
  $('pquit').onclick = () => { if (IS_HOST) saveGame(); netClose(); reload(); };
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t));
  $('mname').placeholder = t('name'); $('mcode').placeholder = t('code'); $('roomin').placeholder = t('chatHint'); $('rcode').placeholder = t('code');
}
function showPause(on) { if (on) drawPause(); $('pause').style.display = on ? 'block' : 'none'; $('pside').style.display = on && NET.mode !== 'solo' ? 'block' : 'none'; }
// barra lateral do Esc: jogadores da sala, distância e teletransporte
function drawSide() {
  const L = $('psl'); L.innerHTML = '';
  for (const p of PLAYERS.values()) {
    const row = document.createElement('div'); row.className = 'prow'; const dot = document.createElement('span'); dot.style.color = hexCol(p.color); dot.textContent = '● ';
    const nm = document.createElement('span'); nm.textContent = p.name + (p.id === 'h' ? ' 👑' : ''); row.append(dot, nm);
    if (p.id === ME) { const y = document.createElement('small'); y.textContent = t('you'); y.style.color = 'var(--mu)'; row.append(y); }
    else { const [x, z] = plPos(p), d = document.createElement('small'); d.textContent = fmtDist(Math.hypot(x - me.x, z - me.z)); d.style.color = 'var(--mu)';
      const b = document.createElement('button'); b.className = 'sm'; b.textContent = t('tpGo'); b.onclick = () => tpTo(p.id); row.append(d, b); }
    L.append(row);
  }
}
function drawPause() { drawSide(); $('proom').textContent = NET.mode === 'solo' ? t('openRoom') : NET.mode === 'host' ? t('closeRoom') : t('leaveRoom'); $('psave').style.display = IS_HOST ? '' : 'none'; }
function lockPointer() { const c = document.querySelector('canvas'); if (c && c.requestPointerLock) try { c.requestPointerLock(); } catch (e) { } }

// ---------- HUD por quadro ----------
const bar = (id, k, col) => { const e = $(id); e.style.width = cl(k * 100, 0, 100) + '%'; if (col) e.style.background = col; };
function hudUpdate(dt, A) {
  $('money').textContent = money$(money) + '   ' + clock(); $('roomtag').textContent = roomBadge();
  const c = me.car && CARS.get(me.car);
  $('dash').style.display = c ? 'block' : 'none';
  if (c) {
    const s = carStats(c), vf = c.driver === ME ? (c.vf || 0) : Math.hypot(c.vx || 0, c.vz || 0), tk = s.tank, bt = s.bat, oil = s.eng && s.eng.spec.oil, w = s.rad && s.rad.spec.fl;
    $('dsp').textContent = Math.round(Math.abs(vf) * 3.6);
    $('dgear').textContent = (OPT.auto && c.gear > 0 ? 'A' : '') + (c.gear > 0 ? c.gear : c.gear < 0 ? t('gearR') : t('gearN'));
    bar('drpm', (c.rpm || 0) / s.rpmMax, (c.rpm || 0) > s.rpmMax * .92 ? '#f44' : '#ffb020');
    if (s.mobo) { bar('dfuel', bt ? bt.spec.charge / bt.spec.cap : 0, '#7cff5a'); } else bar('dfuel', tk ? tk.spec.fl.amt / tk.spec.fl.cap : 0, tk && tk.spec.fl.ft ? hexCol(FLUIDS[tk.spec.fl.ft]) : '#ffb020');
    bar('dbat', bt ? bt.spec.charge / bt.spec.cap : 0); bar('doil', oil ? oil.amt / oil.cap : s.mobo ? 1 : 0); bar('dwat', w ? w.amt / w.cap : 0);
    bar('dtemp', ((c.temp || 20) - 20) / 100, (c.temp || 20) > 105 ? '#f44' : '#5ab0ff'); bar('dhp', (c.hp == null ? 100 : c.hp) / 100, (c.hp || 0) < 35 ? '#f44' : '#9aa3b2');
    $('ihb').className = c.hb || c.hbOn ? 'on r' : ''; $('ilt').className = c.lt ? 'on b' : ''; $('ieng').className = c.eng ? 'on g' : ''; $('iturbo').className = c.boost ? 'on y' : s.turbo ? '' : 'off';
    $('dname').textContent = MODELS[c.model].n + (me.seat === 'P' ? ' · ' + t('passenger') : '');
  }
  const L = []; if (A.m1) L.push([(A.m1.hold ? '🖱️ ' + t('holdM1') : '🖱️ M1') + ' · ' + A.m1.txt, A.m1.bad]); if (A.f) L.push(['F · ' + A.f.txt, A.f.bad]); if (A.m2 && A.m2.txt && !me.car) L.push(['M2 · ' + A.m2.txt, 0]);
  if (LIDDRAG) L.length = 0;
  $('prompt').innerHTML = L.map(([x, b]) => '<div' + (b ? ' class="bad"' : '') + '>' + escapeH(x) + '</div>').join('');
  $('holdbar').style.display = HOLD ? 'block' : 'none'; if (HOLD) $('holdfill').style.width = cl((HOLD.prog || 0) * 100, 0, 100) + '%';
  $('lap').textContent = lapT != null && c ? '⏱ ' + fmtT((performance.now() - lapT) / 1000) + (bestLap ? '  ·  ' + t('best', fmtT(bestLap)) : '') : '';
  invT -= dt; if (invT <= 0) { invT = .5; drawInv(); }
}
let invT = 0;
function clock() { const h = (tod * 24 + 24) % 24; return String(h | 0).padStart(2, '0') + ':' + String((h % 1) * 60 | 0).padStart(2, '0'); }
