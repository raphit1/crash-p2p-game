'use strict';
/* =====================================================================
   JOUEUR.JS — ce que les autres voient de toi
   1. la carte de joueur (on touche une photo n'importe où)     2. l'entrée en table     3. offrir, recevoir un cadeau
   banniereDe(cos) → style CSS de la bannière portée (profil, carte, arrivée)
   ===================================================================== */
function banniereDe(cos) { const b = cos && cos.bn; return b && b !== 'b-nuit' && /^b-[a-z]+$/.test(b) ? `--ban:url(/img/skins/bannieres/${b}.webp)` : ''; }
const Joueur = (() => {
  const boite = (cl, h) => { const e = document.createElement('div'); e.className = cl; e.innerHTML = h; return e; }, son = (n, o) => Sons.joue(n, o), ic = (n, t = 20) => Kit.icone(n, t);
  const demande = (ev, o) => new Promise(ok => { let f = 0; const fin = r => { if (!f) { f = 1; ok(r); } }; socket.emit(ev, o, fin); setTimeout(() => fin(undefined), 6000); });

  /* ---------- 1. la carte ---------- */
  const fond = boite('jo-fond', '<div class="jo-carte" role="dialog" aria-modal="true" aria-label="Carte de joueur" tabindex="-1"></div>'), carte = fond.firstChild; document.body.append(fond); let qui = null, D = null;
  const image = id => `/img/skins/${id.startsWith('b-') ? 'bannieres' : 'apercus'}/${id}.webp`;
  function peint() {
    const d = D, c = d.cos, T = TIERS[Math.max(0, Math.min(TIERS.length - 1, c.ti | 0))], moi = d.n === S.myName, tuile = (v, t) => `<div><b>${v}</b><small>${t}</small></div>`;
    const portes = Object.values(d.e).map(i => Skins.PAR_ID[i]).filter(s => s && !['cadre', 'ban', 'entree'].includes(s.c)).slice(0, 5);
    carte.innerHTML = `<div class="jo-haut jo-ban" style="${banniereDe(c)}"><button type="button" class="jo-x" data-a="ferme" aria-label="Fermer">${ic('fermer', 20)}</button><div class="jo-av">${avHTML(d.n, c, 104)}</div></div>
      <div class="jo-bas"><h3>${nm(d.n)}</h3><p class="jo-ti" style="--fc:${T.c}">${esc(T.t)}</p><p class="jo-niv">Niveau ${c.lv}</p>
      <div class="jo-st">${tuile(fmtN(d.parties), d.parties > 1 ? 'parties' : 'partie')}${tuile(fmtN(d.un), d.un > 1 ? 'victoires' : 'victoire')}${tuile(d.bm ? '×' + (d.bm >= 100 ? fmtN(Math.round(d.bm)) : (+d.bm).toLocaleString('fr-FR', { maximumFractionDigits: 1 })) : '0', 'plus gros gain')}</div>
      ${d.bad.length ? `<div class="jo-bad">${d.bad.map(b => `<span title="${esc(b.d)}">${glyphe(b.e, 18)}${esc(b.n)}</span>`).join('')}</div>` : ''}
      ${portes.length ? `<div class="jo-ob">${portes.map(s => `<figure data-r="${s.r}"><img src="${image(s.id)}" alt="" loading="lazy"><figcaption>${esc(s.n)}</figcaption></figure>`).join('')}</div>` : ''}
      <div class="jo-act">${moi ? `<button type="button" class="cz-btn cz-btn--gold" data-a="moi">Changer mon style</button>` : `${d.ami ? `<button type="button" class="cz-btn cz-btn--gold" data-a="offre">${ic('cadeau', 19)}Offrir un objet</button>` : `<button type="button" class="cz-btn cz-btn--gold" data-a="ami">Ajouter en ami</button>`}`}<button type="button" class="cz-btn cz-btn--ghost" data-a="stats">Toutes ses stats</button></div></div>`;
    if (moi) carte.querySelector('[data-a=stats]').textContent = 'Toutes mes stats';
  }
  async function ouvre(n) { if (!n || qui === n) return; qui = n; const d = await demande('carte-get', { n }); if (qui !== n) return; if (!d) { qui = null; return; } D = d; peint(); fond.classList.add('on'); son('ouvre', { v: .5 }); carte.focus({ preventScroll: true }); }
  function ferme() { if (!qui) return; qui = null; fond.classList.remove('on'); son('ferme', { v: .4 }); }
  fond.addEventListener('click', e => {
    if (e.target === fond) return ferme(); const b = e.target.closest('[data-a]'); if (!b) return; const n = D.n, a = b.dataset.a;
    if (a === 'ferme') ferme(); else if (a === 'moi') { ferme(); ouvreBoutique('ban'); } else if (a === 'offre') { ferme(); offrir.pour = n; ouvreBoutique('jour'); czToast(`Choisis un objet, puis « Offrir à ${n} ».`); }
    else if (a === 'ami') { b.disabled = true; demande('am-demande', { nom: n }).then(r => { b.textContent = r && r.err ? r.err : 'Demande envoyée'; }); }
    else if (a === 'stats') { ferme(); if (n === S.myName) return openMe(); if (!chOpen || sideTab !== 'gen') sideToggle('gen'); genView = n; genProf = null; genOpen(); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && qui) { e.stopPropagation(); ferme(); } }, true);
  // toucher une photo ouvre la carte, sauf là où la photo sert déjà à autre chose
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('.av[data-j]'); if (!a || !S.myName || a.closest('.jo-fond, #boutique, #meScreen, .po, .ac-moi, #meBtn, .cz-topbar, .pb-t, .am-carte, .am-rang, .am-porte, .re-qui, .ck-saut, .rt, .bq-it, button')) return; e.stopPropagation(); e.preventDefault(); ouvre(a.dataset.j); }, true);

  /* ---------- 2. l'entrée en table : un bandeau en haut, jamais par-dessus le jeu ---------- */
  const ENTREES = { simple: null, 'en-or': ['confettis', '255 200 100', 'applaudissements'], 'en-roses': ['petales', '255 90 120'], 'en-fumee': ['encre', '170 130 255'], 'en-neon': ['lasers', '255 60 170'], 'en-feu': ['braises', '255 120 40'], 'en-foudre': ['tonnerre', '130 145 255'], 'en-givre': ['cristal', '150 215 255'] };
  let file = [], joue = false;
  function monte(hote, n, cos, e) { const x = ENTREES[e], b = boite(`jo-ent jo-ban${x ? ' ' + e : ''}`, `<div class="jo-ent-l"></div>${avHTML(n, cos, 62)}<div><b>${esc(n)}</b><small>entre à la table</small></div>`); b.style.cssText = banniereDe(cos) + `;--l:${x ? x[1] : '255 214 150'}`; hote.append(b); b.offsetWidth; b.classList.add('on'); return b; }
  async function suivant() {
    if (joue || !file.length) return; joue = true; const d = file.shift(), x = ENTREES[d.e], b = monte(document.body, d.n, d.cos, d.e); son(x && x[2] || 'notification', { v: x ? .5 : .35 });
    if (x && !Kit.calme()) Skins.effets().then(E => E.joue(x[0], b.querySelector('.av'), .8)).catch(() => {});
    await new Promise(r => setTimeout(r, x ? 3000 : 1900)); b.classList.remove('on'); setTimeout(() => b.remove(), 500); joue = false; suivant();
  }
  socket.on('entree', d => { if (!d || d.n === S.myName) return; if (file.length < 4) file.push(d); suivant(); });

  /* ---------- 3. offrir et recevoir ---------- */
  let vus = 0;
  function recoit(L) { // L = [[id, de]]
    if (!L || !L.length || document.querySelector('.jo-cad') || S.phase === 'running' && S.code) return; const [id, de] = L[L.length - 1], s = Skins.PAR_ID[id]; if (!s) return;
    const e = boite('jo-cad', `<div data-r="${s.r}"><i>${ic('cadeau', 34)}</i><small>${esc(de)} t'offre</small><h3>${esc(s.n)}</h3>${L.length > 1 ? `<p>et ${L.length - 1} autre${L.length > 2 ? 's' : ''} objet${L.length > 2 ? 's' : ''}</p>` : ''}<button type="button" class="cz-btn cz-btn--gold cz-btn--block" data-a="oui">Ouvrir</button><button type="button" class="cz-btn cz-btn--ghost cz-btn--block">Plus tard</button></div>`); document.body.append(e); son('notification');
    e.addEventListener('click', v => { const b = v.target.closest('button'); if (!b) return; e.remove(); if (!b.dataset.a) { vus = Date.now(); return; } socket.emit('bout-vu'); ouvreBoutique(s.c, s.id).then(() => Boutique.cadeau(s)); });
  }
  Bus.sur('bout', d => { if (d.c && Date.now() - vus > 6e5) setTimeout(() => recoit(d.c), 700); });
  async function offrir(id) { // choisir un ami, puis confirmer
    const s = Skins.PAR_ID[id], L = await new Promise(ok => { const f = d => { socket.off('am-etat', f); ok((d && d.amis) || []); }; socket.on('am-etat', f); socket.emit('am-get'); setTimeout(() => f(null), 4000); }); if (!L.length) return czToast('Ajoute d\'abord un ami pour lui offrir un objet.');
    const e = boite('jo-cad jo-choix', `<div><h3>Offrir « ${esc(s.n)} »</h3><p>${(Skins.etat || {}).tout ? 'À qui ?' : `${Skins.prix(s)} gemmes, à qui ?`}</p><ul>${L.map(a => `<li><button type="button" data-n="${esc(a.n)}">${avHTML('', Object.assign({}, a.cos, { av: 0 }), 44)}<b>${esc(a.n)}</b></button></li>`).join('')}</ul><button type="button" class="cz-btn cz-btn--ghost cz-btn--block">Annuler</button></div>`); e.querySelectorAll('[data-n]').forEach((b, i) => { b.querySelector('.av').outerHTML = avHTML(L[i].n, L[i].cos, 44).replace(/ data-j="[^"]*"/, ''); }); document.body.append(e);
    if (offrir.pour) { const b = [...e.querySelectorAll('[data-n]')].find(x => x.dataset.n === offrir.pour); if (b) b.parentElement.parentElement.prepend(b.parentElement); }
    e.addEventListener('click', async v => { const b = v.target.closest('button'); if (!b) return; if (!b.dataset.n) return e.remove(); if (!b.classList.contains('sur')) { e.querySelectorAll('.sur').forEach(x => { x.classList.remove('sur'); x.querySelector('em').remove(); }); b.classList.add('sur'); b.insertAdjacentHTML('beforeend', '<em>Toucher pour offrir</em>'); return; } e.remove(); offrir.pour = null; const r = await demande('bout-offrir', { id, a: b.dataset.n }); if (!r || r.error) { son('refus', { v: .5 }); return czToast(r ? r.error : 'Pas de réponse du serveur, réessaie.'); } son('gain_moyen', { v: .6 }); czToast(`${s.n} est offert à ${b.dataset.n}.`); });
  }
  return { ouvre, ferme, monte, ENTREES, offrir, image };
})();

/* ---------- « Entre nous » : la porte, le lien /?soiree=CODE et les invitations. L'écran (js/entre.js) n'est chargé qu'à l'ouverture. ---------- */
(() => {
  const V = ((document.currentScript || {}).src || '').split('?')[1] || '', v = f => f + (V ? '?' + V : ''); let p = null;
  window.ouvreEntre = code => { if (!S.myName) return czToast('Connecte-toi d\'abord !'); Snd.unlock(); if (!p) p = Promise.all([new Promise((ok, ko) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = v('/css/entre.css'); l.onload = ok; l.onerror = ko; document.head.append(l); }), ...['/js/decors.js', '/js/film-sons.js', '/js/film-cine.js', '/js/entre-soir.js', '/js/entre.js'].map(f => new Promise((ok, ko) => { const s = document.createElement('script'); s.async = false; s.src = v(f); s.onload = ok; s.onerror = ko; document.head.append(s); }))]).catch(e => { p = null; throw e; }); return p.then(() => Entre.ouvre(code)).catch(e => { console.error(e); czToast('Les jeux de soirée n\'ont pas pu s\'ouvrir. Réessaie.'); }); };
  const garde = { met: c => { try { c ? sessionStorage.setItem('soiree', c) : sessionStorage.removeItem('soiree'); } catch (e) { mem = c; } }, lit: () => { try { return sessionStorage.getItem('soiree'); } catch (e) { return mem; } } }; let mem = null;
  const u = new URLSearchParams(location.search), c = (u.get('soiree') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); if (u.has('soiree')) { garde.met(c); u.delete('soiree'); const r = u.toString(); history.replaceState(null, '', location.pathname + (r ? '?' + r : '') + location.hash); }
  socket.on('auth-ok', () => setTimeout(() => { const x = garde.lit(); if (x && S.myName) { garde.met(null); ouvreEntre(x); } }, 300));
  socket.on('en-invitation', d => {
    if (!d || document.querySelector('.jo-cad')) return; const e = document.createElement('div'); e.className = 'jo-cad'; e.innerHTML = `<div>${avHTML(d.n, d.cos, 72).replace(/ data-j="[^"]*"/, '')}<small>${esc(d.n)} t'invite</small><h3>Entre nous</h3><p>Une soirée jeux. Tu choisiras ta limite avant de commencer.</p><button type="button" class="cz-btn cz-btn--gold cz-btn--block" data-a="oui">Rejoindre</button><button type="button" class="cz-btn cz-btn--ghost cz-btn--block">Plus tard</button></div>`; document.body.append(e); Sons.joue('notification');
    e.addEventListener('click', x => { const b = x.target.closest('button'); if (!b) return; e.remove(); if (b.dataset.a) ouvreEntre(d.code); });
  });
})();
