'use strict';
/* =====================================================================
   REACTIONS.JS — réactions rapides pendant une partie
   Huit objets rendus en 3D (public/img/reac/), animés en CSS (amis.css, partie .re-).
   1. les objets          2. ce qu'on reçoit : ça monte à l'écran avec l'avatar de l'auteur
   3. le choix            4. petite bannière quand quelqu'un gagne très gros ou perd tout
   Serveur : jeux/reac.js. Aucune limite pour le joueur ; seul l'affichage passe par une file.
   ===================================================================== */
const Reactions = (() => {
  /* ---------- 1. les objets ---------- */
  const LISTE = [['rire', 'Rire'], ['bravo', 'Applaudir'], ['feu', 'Feu'], ['couronne', 'Couronne'], ['choc', 'Choc'], ['coeur', 'Cœur'], ['larmes', 'Larmes'], ['crane', 'Crâne']];
  const V = '?' + (document.currentScript.src.split('?')[1] || ''), src = n => `/img/reac/${n}.webp${V}`;
  const img = (n, c = '') => `<img src="${src(n)}" class="${c}" alt="" draggable="false">`, eclat = n => `<i class="eclat" style="--im:url(${src(n)})"></i>`;
  const DESSIN = {
    rire: () => img('rire'),
    choc: () => '<i class="onde"></i>' + img('choc'),
    feu: () => `<i class="flamme" style="background-image:url(${src('feu')})"></i>` + img('vasque', 'vasque'),
    larmes: () => img('larmes', 'm') + img('goutte', 'g g1') + img('goutte', 'g g2'),
    bravo: () => img('bravo-g', 'g') + img('bravo-d', 'd'),
    couronne: () => img('couronne') + eclat('couronne'),
    coeur: () => img('coeur') + eclat('coeur'),
    crane: () => img('crane-b', 'b') + img('crane-h', 'h')
  };
  const objet = r => `<span class="re-o re-${r}">${DESSIN[r]()}</span>`;
  const IMAGES = ['rire', 'choc', 'feu', 'vasque', 'larmes', 'goutte', 'bravo-g', 'bravo-d', 'couronne', 'coeur', 'crane-b', 'crane-h'];
  let pret = false; const precharge = () => { if (pret) return; pret = true; IMAGES.forEach(n => { new Image().src = src(n); }); };
  const calme = () => document.documentElement.matches('.leger, .rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const E = (id, html) => { const e = document.createElement('div'); e.id = id; e.innerHTML = html || ''; document.body.appendChild(e); return e; };

  /* ---------- 2. réception ---------- */
  // sons d'objets, discrets ; jamais deux en même temps
  const SONS = { rire: ['message'], bravo: ['applaudissements', { v: .4 }, 1100], feu: ['whoosh_leger', { vitesse: .7 }], couronne: ['gain_petit', { v: .6 }], choc: ['whoosh_grave', { v: .6, vitesse: 1.3 }], coeur: ['notification', { v: .6 }], larmes: ['perte', { v: .7 }], crane: ['jeton_pose', { vitesse: .8 }] };
  let dernierSon = 0;
  function son(r) {
    if (performance.now() - dernierSon < 450 || typeof Sons === 'undefined') return; dernierSon = performance.now(); const [n, o, coupe] = SONS[r];
    const v = Sons.joue(n, o || {}); if (coupe && v && v.stop) setTimeout(() => v.stop(500), coupe);
    if (r === 'crane') [.12, .24, .36].forEach(d => Sons.joue('jeton_pose', { v: .7, vitesse: .8, delai: d }));
  }
  const ciel = E('reCiel'), file = [], aMoi = []; let encours = 0, moiVu = false, minuterie = 0, voie = 0;
  ciel.setAttribute('aria-hidden', 'true');
  // une réaction qui m'est adressée passe devant tout le monde ; s'il y en a trop, les plus anciennes sautent et l'écran reste fluide
  socket.on('re-recue', d => { if (!DESSIN[d.r]) return; precharge(); const q = d.vers && d.vers === S.myName ? aMoi : file; q.push(d); if (q.length > (q === file ? 24 : 6)) q.shift(); suivante(); });
  function suivante() {
    if (minuterie) return;
    if (document.hidden) { file.length = aMoi.length = 0; return; }
    const d = aMoi.length && !moiVu ? aMoi.shift() : encours < (calme() ? 3 : 7) ? file.shift() : null; if (!d) return;
    montre(d); minuterie = setTimeout(() => { minuterie = 0; suivante(); }, 170);
  }
  function montre(d) {
    const pourMoi = d.vers && d.vers === S.myName, e = document.createElement('div'), VOIES = [74, 58, 82, 66, 50, 78, 62];
    e.className = 're-vol' + (pourMoi ? ' moi' : ''); e.style.setProperty('--x', VOIES[voie++ % VOIES.length] + '%');
    e.innerHTML = `<div class="re-balance">${objet(d.r)}</div><span class="re-nom">${avHTML(d.de, d.cos, 24)}<b>${esc(d.de === S.myName ? 'Toi' : d.de)}</b>${d.vers ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 7l5 5-5 5"/></svg><b>${esc(pourMoi ? 'toi' : d.vers)}</b>` : ''}</span>`;
    if (pourMoi) moiVu = true; else encours++; ciel.appendChild(e); son(d.r);
    setTimeout(() => { e.remove(); if (pourMoi) moiVu = false; else encours--; suivante(); }, pourMoi ? 3000 : 2900);
  }

  /* ---------- 3. le choix : languette au bord de l'écran, ou appui sur un nom du classement ---------- */
  const envoie = (r, vers) => { socket.emit('re-envoie', { roomCode: S.code, r, vers: vers || null }); };
  const btn = document.createElement('button'); btn.id = 'reBtn'; btn.className = 'hidden'; btn.type = 'button'; btn.dataset.son = ''; btn.setAttribute('aria-label', 'Envoyer une réaction');
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M8.2 13.8c.8 1.6 2.1 2.4 3.8 2.4s3-.8 3.8-2.4M9.2 9.5v.01M14.8 9.5v.01"/></svg>'; document.body.appendChild(btn);
  const pan = E('rePan'); pan.setAttribute('role', 'dialog'); pan.setAttribute('aria-label', 'Réactions');
  let ouvert = false, cible = null, seul = false, dodo = 0, y = 44;
  try { y = Math.min(80, Math.max(16, +localStorage.getItem('reY') || 44)); } catch (e) { /* navigation privée */ }
  const place = () => document.documentElement.style.setProperty('--re-y', y + 'vh'); place();
  const autres = () => (Jeux.room() ? Jeux.room().players.filter(p => p.name !== S.myName) : []);
  function dessine() {
    const L = autres(); if (cible && !L.some(p => p.name === cible)) cible = null;
    pan.innerHTML = `<p>${cible ? `Réagir à <b>${esc(cible)}</b>` : 'Réagir'}</p>${!seul && L.length > 1 ? `<div class="re-qui"><button data-v="" class="${cible ? '' : 'on'}">Tout le monde</button>${L.map(p => `<button data-v="${esc(p.name)}" class="${cible === p.name ? 'on' : ''}">${avHTML(p.name, p.cos, 24)}${esc(p.name)}</button>`).join('')}</div>` : ''}
      <div class="re-grille">${LISTE.map(([r, n]) => `<button class="re-c" data-r="${r}" data-son="" aria-label="${n}">${objet(r)}</button>`).join('')}</div>`;
  }
  function ouvre(vers) { precharge(); cible = vers || null; seul = !!vers; dessine(); ouvert = true; pan.classList.add('on'); veille(); }
  function ferme() { ouvert = false; clearTimeout(dodo); pan.classList.remove('on'); }
  const veille = (t = 15000) => { clearTimeout(dodo); dodo = setTimeout(ferme, t); };
  pan.addEventListener('click', e => {
    const q = e.target.closest('[data-v]'), c = e.target.closest('[data-r]');
    if (q) { cible = q.dataset.v || null; const g = pan.querySelector('.re-qui').scrollLeft; dessine(); pan.querySelector('.re-qui').scrollLeft = g; return veille(); }
    if (!c) return; envoie(c.dataset.r, cible); c.classList.remove('part'); void c.offsetWidth; c.classList.add('part'); veille(seul ? 420 : 4000);
  });
  document.addEventListener('pointerdown', e => { if (ouvert && !pan.contains(e.target) && !btn.contains(e.target)) ferme(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ouvert) ferme(); });
  // la languette se déplace de haut en bas avec le doigt si elle gêne
  let prise = null;
  btn.addEventListener('pointerdown', e => { prise = { y: e.clientY, d: y, bouge: false }; btn.setPointerCapture(e.pointerId); });
  btn.addEventListener('pointermove', e => { if (!prise) return; const d = e.clientY - prise.y; if (Math.abs(d) > 8) prise.bouge = true; if (prise.bouge) { y = Math.min(80, Math.max(16, prise.d + d / innerHeight * 100)); place(); } });
  btn.addEventListener('pointerup', () => { if (prise && prise.bouge) { btn._t = performance.now(); try { localStorage.setItem('reY', y.toFixed(1)); } catch (e) { /* navigation privée */ } } prise = null; });
  btn.addEventListener('click', () => { if (performance.now() - (btn._t || -999) < 350) return; if (ouvert) ferme(); else ouvre(); });
  // appui sur un joueur dans n'importe quel classement en direct : data-n s'il existe, sinon on reconnaît le pseudo affiché
  const mot = document.createElement('i'), texte = n => { mot.innerHTML = nm(n); return mot.textContent.trim(); };
  document.addEventListener('click', e => {
    const l = e.target.closest && e.target.closest('.rankList .rank-row, .rankList [data-n]'); if (!l || btn.classList.contains('hidden')) return;
    const vu = [...l.querySelectorAll('*')].map(x => x.textContent.trim()), p = autres().find(q => l.dataset.n ? q.name === l.dataset.n : vu.some(t => t === texte(q.name) || t.replace(/\s*\p{Extended_Pictographic}$/u, '') === texte(q.name)));
    if (p) ouvre(p.name);
  });

  /* ---------- 4. bannière : très gros gain ou tout perdu chez un autre joueur ---------- */
  const ban = E('reBan'); let vus = null, banT = 0, fortunes = {}, codeVu = null;
  function banniere(p, titre, detail, choix) {
    precharge(); ban.dataset.n = p.name; ban.innerHTML = `${avHTML(p.name, p.cos, 38)}<div><b>${esc(titre)}</b><small>${esc(detail)}</small></div>${choix.map(r => `<button class="re-c" data-r="${r}" data-son="" aria-label="${LISTE.find(x => x[0] === r)[1]}">${objet(r)}</button>`).join('')}`;
    ban.classList.add('on'); clearTimeout(banT); banT = setTimeout(cache, 7000);
  }
  const cache = () => { clearTimeout(banT); ban.classList.remove('on'); };
  ban.addEventListener('click', e => { const c = e.target.closest('[data-r]'); if (!c) return cache(); envoie(c.dataset.r, ban.dataset.n); c.classList.add('part'); clearTimeout(banT); banT = setTimeout(cache, 450); });
  const tours = m => '×' + (m >= 100 ? Math.round(m) : Math.round(m * 10) / 10).toLocaleString('fr-FR');
  socket.on('bet-feed', rows => {
    if (!Array.isArray(rows)) return; const finis = rows.filter(r => r.status === 'won'), room = Jeux.room();
    if (!vus) { vus = new Set(finis.map(r => r.id)); return; } // en arrivant, on ne ressort pas les vieux gains
    for (const r of finis) {
      if (vus.has(r.id)) continue; vus.add(r.id); if (r.name === S.myName || !room) continue;
      const p = room.players.find(q => q.name === r.name), d = p && (p.initialBalance || 1000);
      if (p && (r.net >= d || (r.mult >= 20 && r.net >= d * .15))) setTimeout(() => { if (S.phase !== 'ended') banniere(p, `${p.name} gagne ${fmtN(r.net)} jetons`, `${tours(r.mult || 1)} à ${(Jeux.parId(r.game) || {}).titre || 'ce jeu'}`, ['bravo', 'couronne', 'choc']); }, 900);
    }
    if (vus.size > 400) vus = new Set(rows.map(r => r.id));
  });
  Bus.sur('room', room => {
    const joue = !!S.code && room.status !== 'waiting' && room.status !== 'ended' && S.phase !== 'ended';
    btn.classList.toggle('hidden', !(joue && room.players.length > 1)); if (!joue) { ferme(); cache(); }
    if (codeVu !== S.code) { codeVu = S.code; fortunes = {}; vus = room.status === 'waiting' ? new Set() : null; }
    room.players.forEach(p => {
      const f = p.balance + (p.enJeu || 0), avant = fortunes[p.name]; fortunes[p.name] = f;
      if (joue && avant > 0 && f <= 0 && p.name !== S.myName) setTimeout(() => { if (S.phase !== 'ended' && fortunes[p.name] <= 0) banniere(p, `${p.name} a tout perdu`, 'Plus un seul jeton', ['larmes', 'coeur', 'crane']); }, 900);
    });
  });
  socket.on('game-session-ended', () => { btn.classList.add('hidden'); ferme(); cache(); file.length = aMoi.length = 0; });
  return { LISTE, objet, ouvre, ferme, envoie };
})();
