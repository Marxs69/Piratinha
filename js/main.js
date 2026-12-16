/* Inicialização */

function boot() { applyPrefs(); initWall(); badge.textContent = trashed.size || ''; layoutAll(); tick(); if (typeof localStart === 'function') localStart(); }
// cópia local (este PC, rede de casa ou file://): extras opcionais em ./local/, fora do Git; o site publicado nem procura
if (location.protocol === 'file:' || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname)) {
  const s = document.createElement('script'); s.src = './local/local.js';
  s.onload = () => Promise.resolve(window.localReady).catch(e => console.warn('local/: extras não carregaram', e)).then(boot);
  s.onerror = () => { console.info('local/local.js não encontrado: sem extras locais'); boot(); }; document.body.append(s);
} else boot();
