'use strict';
/* =====================================================================
   JEUX.JS — charge et fait vivre les jeux du dossier public/js/jeux/
   Un jeu n'est téléchargé qu'à sa première ouverture (JS + CSS), puis reste en mémoire.
   Chaque fichier de jeu appelle :
     Jeux.monte('rd', { html, init(el), ouvre(el), ferme(el), sync(moi, room, el) })
   Le reste du site peut écouter :
     Bus.sur('room', room => …)   à chaque mise à jour de la room
     Bus.sur('vue', id => …)      à chaque changement d'écran ('hub' ou l'identifiant du jeu)
   ===================================================================== */
const Bus = (() => {
  const L = {};
  return {
    sur(ev, f) { (L[ev] = L[ev] || []).push(f); return () => { L[ev] = L[ev].filter(g => g !== f); }; },
    dit(ev, ...a) { (L[ev] || []).forEach(f => { try { f(...a); } catch (e) { console.error('Bus', ev, e); } }); }
  };
})();
const Jeux = (() => {
  const V = (document.currentScript.src.split('?')[1] || '').replace(/^/, '?'), defs = {}, charge = {}, prets = {};
  let ouvert = null, room = null, demande = 0;
  // moteurs communs à plusieurs jeux, trop lourds pour l'accueil : téléchargés en arrière-plan juste après, ou tout de suite si on ouvre un jeu qui en a besoin
  const CARTES = ['table-cartes'], ROUE = ['roulette-roue', 'roulette-tapis'], BILLES = ['plinko-moteur'], PIECE = ['piece3d'];
  const MOTEURS = { bj: CARTES, hl: CARTES, bt: CARTES, ba: CARTES, pk: BILLES, pd: BILLES, cf: PIECE, du: PIECE, rl: ROUE, rd: ROUE, sl: ['sons-slot', 'symboles', 'machine'], ph: ['phenix-soleil', 'phenix-astres', 'phenix-sons', 'phenix'], boutique: [...CARTES, ...BILLES, ...PIECE, ...ROUE] };
  const la = {}, enRoute = {};
  const parNom = nom => CATALOGUE.find(j => j.nom === nom), parId = id => CATALOGUE.find(j => j.id === id), module_ = nom => { const j = parNom(nom); return j && !j.ecran ? j : null; };
  const ajoute = (balise, attr) => new Promise((ok, ko) => { const e = Object.assign(document.createElement(balise), attr); e.onload = ok; e.onerror = () => ko(new Error('Chargement impossible : ' + (attr.src || attr.href))); document.head.appendChild(e); });
  const moteur = f => enRoute[f] || (enRoute[f] = ajoute('script', { src: `/js/${f}.js${V}`, async: false }).then(() => { la[f] = true; }, e => { delete enRoute[f]; throw e; })); // async: false = exécutés dans l'ordre demandé
  const moteurs = id => Promise.all((MOTEURS[id] || []).map(moteur));
  function squelette(j) {
    const el = document.createElement('div'); el.id = j.id + '-screen'; el.className = 'hidden cz-game jx-game'; el.dataset.jeu = j.id;
    el.innerHTML = `<div class="cz-topbar"><button class="cz-btn cz-btn--ghost cz-btn--icon cz-back" onclick="returnToHub()" aria-label="Retour aux jeux">‹</button><span class="cz-tb-timer">⏳ <span class="sessionTimerDisplay">${(document.querySelector('.sessionTimerDisplay') || {}).textContent || '--:--'}</span></span><span class="cz-tb-bal"><span class="playerBalance">${(document.querySelector('.playerBalance') || {}).textContent || S.balance}</span> 🪙</span><button class="musicBtn cz-btn cz-btn--ghost cz-btn--icon" onclick="toggleMusic()" aria-label="Musique">🎵</button></div><div class="jx-attente" role="status">Installation de la table…</div>`;
    document.querySelector('#game-hub').after(el); return el;
  }
  // télécharge le jeu, crée son écran, le prépare (une seule fois)
  function prepare(j) {
    if (charge[j.id]) return charge[j.id];
    const el = document.getElementById(j.id + '-screen') || squelette(j);
    return charge[j.id] = Promise.all([moteurs(j.id), ajoute('link', { rel: 'stylesheet', href: `/css/jeux/${j.id}.css${V}` }), ajoute('script', { src: `/js/jeux/${j.id}.js${V}` })]).then(() => {
      const d = defs[j.id]; if (!d) throw new Error('Jeu ' + j.id + ' : Jeux.monte() n\'a pas été appelé');
      el.querySelector('.jx-attente').remove(); el.insertAdjacentHTML('beforeend', d.html || '');
      if (window.moColonnes) moColonnes(el); if (window.moSegs) moSegs(el);
      if (d.init) d.init(el); prets[j.id] = el; if (room) renderRank(room); return el; // le classement vient d'être créé : on le remplit sans attendre la prochaine mise à jour
    }).catch(e => { console.error(e); delete charge[j.id]; el.remove(); throw e; });
  }
  const moi = () => room && room.players.find(p => p.id === socket.id);
  return {
    parNom, parId, module: module_, moteurs,
    /** tout ce que ce jeu utilise est-il déjà là ? (nom = champ « nom » du catalogue) */
    pret: nom => !(MOTEURS[(parNom(nom) || {}).id] || []).some(f => !la[f]),
    /** en arrière-plan, un fichier après l'autre : les moteurs, puis les images du menu (celles de l'accueil sont déjà là) */
    async avance() {
      const pause = () => new Promise(r => (window.requestIdleCallback || setTimeout)(r, window.requestIdleCallback ? { timeout: 1500 } : 200));
      for (const f of [...new Set(Object.values(MOTEURS).flat())]) { await moteur(f).catch(() => {}); await pause(); }
      if ((navigator.connection || {}).saveData) return; const t = (window.IMAGES_JEUX || { tuile: [] }).tuile.map(d => `/img/${d}/tuile.webp`);
      for (const src of ['/img/salon/table.webp', ...t]) { while (S.view !== 'hub') await new Promise(r => setTimeout(r, 1500)); await new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.fetchPriority = 'low'; i.src = src; }); await pause(); }
    },
    monte(id, def) { defs[id] = def; },
    envoie: (ev, o) => socket.emit(ev, Object.assign({ roomCode: S.code }, o)),
    /** true si « nom » est un module : l'écran s'ouvre (dès qu'il est chargé) */
    ouvre(nom) {
      const j = module_(nom); if (!j) return false;
      S.view = j.id; const n = ++demande, el = document.getElementById(j.id + '-screen') || squelette(j); el.classList.remove('hidden');
      prepare(j).then(e => { if (n !== demande || S.view !== j.id) return; ouvert = j.id; if (defs[j.id].ouvre) defs[j.id].ouvre(e); if (defs[j.id].sync && moi()) defs[j.id].sync(moi(), room, e); })
        .catch(() => { if (S.view === j.id) { returnToHub(); czToast('Ce jeu n\'a pas pu se charger. Réessaie.'); } });
      return true;
    },
    ferme() {
      demande++; document.querySelectorAll('.jx-game').forEach(e => e.classList.add('hidden'));
      if (ouvert) { const id = ouvert; ouvert = null; try { if (defs[id].ferme) defs[id].ferme(prets[id]); } catch (e) { console.error(e); } }
    },
    sync(r) { room = r; r.players.forEach(p => { p.x = p.x || {}; }); if (ouvert && defs[ouvert].sync && moi()) try { defs[ouvert].sync(moi(), r, prets[ouvert]); } catch (e) { console.error(e); } Bus.dit('room', r); },
    room: () => room, moi
  };
})();
// images d'un écran écrit dans index.html : « data-src » n'est chargé qu'à la première ouverture
Bus.sur('vue', id => document.querySelectorAll(`#${id}-screen img[data-src]`).forEach(i => { i.src = i.dataset.src; i.removeAttribute('data-src'); }));
addEventListener('load', () => setTimeout(Jeux.avance, 1200));
