'use strict';
/* =====================================================================
   HUB.JS — le menu des jeux (#menuJeux), construit à partir de CATALOGUE
   1. l'affiche en vedette (défile au doigt, avance toute seule)
   2. favoris et joués récemment     3. un rayon par famille
   4. qui joue à quoi en ce moment (room.players[i].x.hub.v, service jeux/hub.js)
   Images : public/img/<id>/tuile.webp (640×640), et public/img/<id>/banniere.webp si elle existe.
   La liste des images présentes est donnée par le serveur (window.IMAGES_JEUX) : aucune image manquante n'est demandée.
   ===================================================================== */
const Hub = (() => {
  const box = $('menuJeux'), J = window.IMAGES_JEUX || { tuile: [], banniere: [] };
  const DOSSIER = { ph: 'phenix' }, img = (id, q) => `/img/${DOSSIER[id] || id}/${q}.webp`, a = (id, q) => J[q].includes(DOSSIER[id] || id);
  const prets = CATALOGUE.filter(j => j.pret), jeu = id => prets.find(j => j.id === id);
  const RAYONS = [['direct', 'En direct', 'Toute la table joue la même manche'], ['table', 'Tables', ''], ['machine', 'Machines à sous', ''], ['eclair', 'Parties rapides', '']];
  let E = { f: [], r: [] }, room = null, touche = null;

  /* ---------- images : photo, sinon ancienne icône ---------- */
  const photo = (j, vite) => `<img src="${img(j.id, 'tuile')}" alt="" ${vite ? '' : 'loading="lazy"'} decoding="async" draggable="false">`;
  const visuel = (j, large, vite) => a(j.id, 'tuile') ? (large && a(j.id, 'banniere') ? `<picture><source media="(min-width: 1000px)" srcset="${img(j.id, 'banniere')}">${photo(j, vite)}</picture>` : photo(j, vite)) : ((window.VIGNETTES || {})[j.id] || '').replace('<svg ', '<svg preserveAspectRatio="xMidYMid slice" ') || '<i class="mj-vide"></i>';
  const etoile = j => `<button type="button" class="mj-fav${E.f.includes(j.id) ? ' on' : ''}" data-fav="${j.id}" aria-pressed="${E.f.includes(j.id)}" aria-label="${E.f.includes(j.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'} : ${esc(j.titre)}">${Kit.icone('etoile')}</button>`;
  const tuile = (j, forme, phrase) => `<div class="app-tile mj-t ${forme}" data-nom="${esc(j.nom)}" data-id="${j.id}" role="button" tabindex="0" aria-label="${esc(j.titre)}. ${esc(j.phrase)}"><div class="app-icon">${visuel(j)}</div><span class="mj-txt"><b class="app-name">${esc(j.titre)}</b>${phrase ? `<small>${esc(j.phrase)}</small>` : ''}</span><span class="mj-qui" data-qui="${j.id}"></span>${etoile(j)}</div>`;

  /* ---------- l'affiche ---------- */
  // cinq jeux : une manche commune, une machine, une table… l'ordre change à chaque visite
  const vedettes = (() => {
    const g = Math.floor(Math.random() * 97), pris = [], prend = f => { const l = prets.filter(j => j.famille === f && a(j.id, 'tuile') && !pris.includes(j)); if (l.length) pris.push(l[(g + pris.length * 3) % l.length]); };
    ['direct', 'machine', 'table', 'direct', 'eclair', 'table', 'machine'].forEach(prend); return pris.slice(0, 5);
  })();
  const affiche = () => vedettes.length ? `<section class="mj-affiche" aria-label="À la une"><div class="mj-rail" tabindex="-1">${vedettes.map((j, i) => `<div class="app-tile mj-une" data-nom="${esc(j.nom)}" data-id="${j.id}" role="button" tabindex="0" aria-label="Jouer à ${esc(j.titre)}"><div class="app-icon">${visuel(j, true, !i)}</div><div class="mj-une-t"><h2>${esc(j.titre)}</h2><p>${esc(j.phrase)}</p><div class="mj-une-b"><span class="mj-jouer">Jouer</span><span class="mj-qui" data-qui="${j.id}"></span></div></div></div>`).join('')}</div><div class="mj-points" role="group" aria-label="Changer d'affiche">${vedettes.map((j, i) => `<button type="button" data-i="${i}" aria-label="${esc(j.titre)}"><i></i></button>`).join('')}</div></section>` : '';
  let pos = 0, minut = 0, repos = 0;
  const rail = () => box.querySelector('.mj-rail'), ouvert = () => S.view === 'hub' && !$('game-hub').classList.contains('hidden') && !document.hidden;
  function marque(i) { pos = i; box.querySelectorAll('.mj-points button').forEach((b, k) => { b.classList.toggle('on', k === i); b.classList.toggle('vu', k < i); }); box.querySelectorAll('.mj-une').forEach((t, k) => t.classList.toggle('la', k === i)); }
  function vers(i, doux = true) { const r = rail(); if (!r) return; i = (i + vedettes.length) % vedettes.length; r.scrollTo({ left: i * r.clientWidth, behavior: doux && !Kit.calme() ? 'smooth' : 'instant' }); marque(i); }
  function rythme() { clearInterval(minut); if (vedettes.length < 2) return; minut = setInterval(() => { if (ouvert() && Date.now() - repos > 6500) vers(pos + 1); }, 7000); }

  /* ---------- rayons ---------- */
  const rang = (titre, l, forme, cle, note = '', phrase) => l.length ? `<section class="mj-rayon r-${cle}"><header><h3>${titre}</h3>${note ? `<p>${note}</p>` : ''}</header><div class="mj-liste">${l.map(j => tuile(j, forme, phrase)).join('')}</div></section>` : '';
  const perso = () => { const f = E.f.map(jeu).filter(Boolean), r = E.r.map(jeu).filter(j => j && !E.f.includes(j.id)); return rang('Tes favoris', f, 'petite', 'fav') + rang('Joués récemment', r, 'petite', 'rec'); };
  function dessine() {
    box.innerHTML = affiche() + `<div class="mj-perso">${perso()}</div>` + RAYONS.map(([f, t, n]) => rang(t, prets.filter(j => j.famille === f), { direct: 'large', table: 'haute', machine: 'large', eclair: 'carre' }[f], f, n, f === 'direct' || f === 'machine')).join('');
    const r = rail();
    if (r) { r.addEventListener('scroll', () => { const i = Math.round(r.scrollLeft / Math.max(1, r.clientWidth)); if (i !== pos) marque(i); }, { passive: true }); ['pointerdown', 'touchstart', 'wheel'].forEach(v => r.addEventListener(v, () => { repos = Date.now(); }, { passive: true })); }
    marque(0); rythme(); presences();
  }
  function majPerso() { const p = box.querySelector('.mj-perso'); if (p) setH(p, perso()); box.querySelectorAll('.mj-fav').forEach(b => { const on = E.f.includes(b.dataset.fav); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); presences(); }

  /* ---------- qui joue ici ---------- */
  function presences() {
    const ou = {}; if (room) room.players.forEach(p => { const v = p.x && p.x.hub && p.x.hub.v; if (v && p.id !== socket.id) (ou[v] = ou[v] || []).push(p); });
    box.querySelectorAll('[data-qui]').forEach(e => { const l = ou[e.dataset.qui] || []; setH(e, l.length ? `<span class="mj-tas">${l.slice(0, 3).map(p => avHTML(p.name, p.cos, 24)).join('')}</span><span>${l.length === 1 ? esc(l[0].name) : l.length + ' joueurs'}</span>` : ''); });
  }

  /* ---------- appuis ---------- */
  const lance = t => { touche = t; switchGame(t.dataset.nom); };
  box.addEventListener('click', e => {
    const f = e.target.closest('.mj-fav');
    if (f) { const oui = !E.f.includes(f.dataset.fav); E.f = E.f.filter(x => x !== f.dataset.fav); if (oui) E.f.unshift(f.dataset.fav); f.classList.add('bat'); setTimeout(() => f.classList.remove('bat'), 500); majPerso(); return socket.emit('hub-fav', { jeu: f.dataset.fav, oui }); }
    const p = e.target.closest('.mj-points button'); if (p) { repos = Date.now(); return vers(+p.dataset.i); }
    const t = e.target.closest('.app-tile'); if (t) lance(t);
  });
  box.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('app-tile')) { e.preventDefault(); lance(e.target); } });

  socket.on('hub-etat', d => { E = { f: d.f || [], r: d.r || [] }; if (S.view === 'hub') majPerso(); else enAttente = true; });
  let enAttente = false;
  socket.on('auth-ok', () => socket.emit('hub-get'));
  const annonce = () => { if (S.code) Jeux.envoie('hub-vue', { vue: S.view }); };
  Bus.sur('vue', id => { annonce(); if (id === 'hub' && enAttente) { enAttente = false; setTimeout(majPerso, 700); } }); // après le passage animé : la tuile de départ ne doit pas bouger sous l'image
  socket.on('resumed', () => setTimeout(annonce, 300));
  Bus.sur('room', r => { room = r; if (S.view === 'hub') presences(); });

  // des jeux sans photo ? on va chercher les anciennes icônes, puis on dessine
  if (prets.some(j => !a(j.id, 'tuile'))) { const s = document.createElement('script'); s.src = '/js/vignettes.js'; s.onload = s.onerror = dessine; document.head.append(s); } else dessine();
  return {
    /** la tuile à animer pour ce jeu : celle qu'on vient de toucher, sinon la première visible */
    tuile(nom) { if (touche && touche.isConnected && touche.dataset.nom === nom) return touche; const l = [...box.querySelectorAll(`.app-tile[data-nom="${CSS.escape(nom)}"]`)]; return l.find(t => { const r = t.getBoundingClientRect(); return r.width && r.left >= 0 && r.right <= innerWidth + 4; }) || l[0] || null; },
    dessine, nom: id => (Jeux.parId(id) || {}).titre
  };
})();
