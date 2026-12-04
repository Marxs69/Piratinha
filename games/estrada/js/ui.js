// HUD, menus, loja, sala multijogador e chat.
const $ = id => document.getElementById(id);
let toastT;
function toast(s) { const e = $('toast'); e.textContent = s; e.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => e.style.opacity = 0, 2600); }
function fade() { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1; setTimeout(() => { f.style.transition = 'opacity 1.5s'; f.style.opacity = 0; }, 400); }
const money$ = v => t('money', Math.round(v).toLocaleString(LANG === 'pt' ? 'pt-BR' : 'en-US'));
const escapeH = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hexCol = c => '#' + ((c | 0) >>> 0 & 0xffffff).toString(16).padStart(6, '0');
const uiOpen = () => shopOpen || roomOpen || modalOpen;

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
  modalOpen = true; $('pause').style.display = 'none'; $('rmodal').style.display = 'block';
  $('rcode').value = 'ESTRADA' + (Math.random() * 900 + 100 | 0); $('rmsg').textContent = '';
}
function closeModal() { modalOpen = false; $('rmodal').style.display = 'none'; }

// ---------- loja ----------
let shopOpen = false;
function openShop() {
  shopOpen = true; document.exitPointerLock && document.exitPointerLock();
  const cats = [...new Set(SHOP.map(s => s.cat))];
  $('shopbody').innerHTML = cats.map(c => '<div class="gt">' + t(c) + '</div><div class="gb">' + SHOP.map((s, i) => s.cat !== c ? '' :
    '<button data-i="' + i + '">' + escapeH(partName({ kind: s.kind, spec: { ...s.spec, fuel: s.spec.fuel || 0 }, model: 'loja', cond: 100 })) + '<small>' + money$(s.price) + (s.spec.tq ? ' · ' + s.spec.tq + ' N·m' : s.spec.grip ? ' · grip ' + s.spec.grip : '') + '</small></button>').join('') + '</div>').join('');
  $('shopmoney').textContent = money$(money); $('shop').style.display = 'block';
}
function closeShop() { shopOpen = false; $('shop').style.display = 'none'; lockPointer(); }

function initUI() {
  $('shopbody').onclick = e => { const b = e.target.closest('button'); if (!b) return; const s = SHOP[+b.dataset.i]; if (money < s.price) return toast(t('noMoney'));
    money -= s.price; act({ type: 'spawn', kind: s.kind, spec: s.spec, model: 'loja', color: PRIMER, cond: 100, pos: [SHOP_DROP.x + rnd(-.8, .4), 0, SHOP_DROP.z + rnd(-1.6, 1.6), rnd(0, 6)] });
    toast(t('bought', t(s.kind))); sfx('cash', .5); $('shopmoney').textContent = money$(money); };
  $('shopclose').onclick = closeShop;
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
  $('mnew').onclick = () => { who(); money = 3000; startLocal(false); };
  $('mcont').onclick = () => { who(); startLocal(true); };
  $('mjoin').onclick = () => { who(); const code = $('mcode').value.trim(); if (!code) return; $('mstat').textContent = t('searching');
    try { const sv = JSON.parse(localStorage.getItem('estrada.me') || '{}'); money = sv.money != null ? sv.money : 3000; } catch (e) { }
    ME = 'tmp'; joinRoom(code, myName, myColor, err => { $('mstat').textContent = t('connFail', err); }); };
  // pausa
  $('presume').onclick = () => lockPointer();
  $('proom').onclick = () => {
    if (NET.mode === 'solo') hostRoomModal();
    else { const client = NET.mode === 'client'; netClose(); if (client) { location.reload(); return; } toast(t('roomClosed')); drawPause(); }
  };
  $('psave').onclick = () => { saveGame(); toast(t('saved')); };
  $('pquit').onclick = () => { if (IS_HOST) saveGame(); netClose(); location.reload(); };
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t));
  $('mname').placeholder = t('name'); $('mcode').placeholder = t('code'); $('roomin').placeholder = t('chatHint'); $('rcode').placeholder = t('code');
}
function drawPause() { $('proom').textContent = NET.mode === 'solo' ? t('openRoom') : NET.mode === 'host' ? t('closeRoom') : t('leaveRoom'); $('psave').style.display = IS_HOST ? '' : 'none'; }
function lockPointer() { const c = document.querySelector('canvas'); if (c && c.requestPointerLock) try { c.requestPointerLock(); } catch (e) { } }

// ---------- HUD por quadro ----------
function hudUpdate(dt, desc) {
  $('money').textContent = money$(money) + '   ' + clock(); $('roomtag').textContent = roomBadge();
  const c = me.car && CARS.get(me.car);
  $('dash').style.display = c ? 'block' : 'none';
  if (c) {
    const s = carStats(c), vf = c.driver === ME ? (c.vf || 0) : Math.hypot(c.vx || 0, c.vz || 0), tk = s.tank, bt = s.bat;
    $('dsp').textContent = Math.round(Math.abs(vf) * 3.6);
    $('dgear').textContent = c.gear > 0 ? c.gear : c.gear < 0 ? t('gearR') : t('gearN');
    $('drpm').style.width = cl((c.rpm || 0) / s.rpmMax * 100, 0, 100) + '%'; $('drpm').style.background = (c.rpm || 0) > s.rpmMax * .92 ? '#f44' : '#ffb020';
    $('dfuel').style.width = (tk ? tk.spec.fuel / tk.spec.cap * 100 : 0) + '%'; $('dbat').style.width = (bt ? bt.spec.charge / bt.spec.cap * 100 : 0) + '%';
    $('ihb').className = c.hb ? 'on r' : ''; $('ilt').className = c.lt ? 'on b' : ''; $('ieng').className = c.eng ? 'on g' : '';
    $('dname').textContent = MODELS[c.model].n + (me.seat === 'P' ? ' · ' + t('passenger') : '');
  }
  const held = heldBy(ME); $('held').textContent = held ? '✋ ' + partName(held, true) : '';
  $('prompt').textContent = desc ? desc[0] : ''; $('prompt').style.color = desc && desc[1] < 0 ? '#f99' : '';
  $('holdbar').style.display = holdT > 0 ? 'block' : 'none';
  $('lap').textContent = lapT != null && c ? '⏱ ' + fmtT((performance.now() - lapT) / 1000) + (bestLap ? '  ·  ' + t('best', fmtT(bestLap)) : '') : '';
}
function clock() { const h = (tod * 24 + 24) % 24; return String(h | 0).padStart(2, '0') + ':' + String((h % 1) * 60 | 0).padStart(2, '0'); }
