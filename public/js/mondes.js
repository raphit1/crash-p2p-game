/* =====================================================================
   MONDES.JS — l'habillage vivant du jeu (aucune règle de jeu ici)
   1. décor de chaque univers (matière + lumière, en CSS) + particules (poussières, neige, braises…)
   2. passage d'un écran à l'autre : la vignette du jeu devient la scène
   3. pastille qui glisse dans les sélecteurs, solde qui défile, +/- gains
   4. ordinateur : scène à gauche, réglages à droite
   ===================================================================== */
(() => {
  const root = document.documentElement, calme = matchMedia('(prefers-reduced-motion: reduce)');
  const MONDE = { hub: 'salon', crash: 'crash', ice: 'ice', jm: 'jm', cr: 'cr', ar: 'ar', rl: 'rl', bj: 'bj', mn: 'mn', pk: 'pk', dc: 'dc', hl: 'hl', cf: 'cf', sl: 'sl', ph: 'ph' };

  // ---------- 1. DÉCORS ----------
  // Le fond de chaque univers est une matière éclairée (velours sous une lampe), écrite en CSS : #ciel dans mondes.css, teintée par
  // --m1 / --m2 / --ac. Un jeu qui veut le sien écrit simplement html[data-monde="xx"] #ciel { background: … } dans son propre CSS.
  // Connexion, accueil, salon d'attente et menu : la photo du salon (public/img/salon/), avec la lampe qui respire.
  const ciel = document.createElement('div'); ciel.id = 'ciel'; ciel.setAttribute('aria-hidden', 'true');
  ciel.innerHTML = '<div class="ci-photo"><picture><source media="(min-width: 1000px), (orientation: landscape) and (min-width: 700px)" srcset="/img/salon/salon-h.webp"><img src="/img/salon/salon-v.webp" alt=""></picture><i class="ci-lampe"></i></div><canvas></canvas><i class="ci-ombre"></i>';
  document.body.prepend(ciel);
  const cv = ciel.querySelector('canvas'), cx = cv.getContext('2d');

  // particules : peu nombreuses, dessinées à 30 images/s, arrêtées quand l'onglet est caché
  const PART = {
    salon: { n: 16, c: '#ffe3a6', vy: -.12, r: [.8, 2], a: .5 }, crash: { n: 8, c: '#ffe6c8', vy: -.08, vx: -.4, r: [.6, 1.4], a: .35 },
    ice: { n: 26, c: '#e6f4ff', vy: .5, vx: .2, r: [.6, 1.7], a: .55 }, jm: { n: 16, c: '#ffd98a', vy: -.15, r: [1, 2], a: .5 },
    cr: { n: 8, c: '#ffd9ac', vy: -.10, vx: .1, r: [.6, 1.4], a: .35 }, ar: { n: 26, c: '#eaff9c', vy: -.12, r: [1.2, 2.4], a: .9, luit: 1 },
    rl: { n: 12, c: '#f2d48a', vy: -.1, r: [.8, 1.8], a: .5 }, bj: { n: 12, c: '#dfe9ff', vy: -.1, r: [.8, 1.8], a: .5 },
    mn: { n: 20, c: '#ffc489', vy: -.1, r: [1, 2.2], a: .8, luit: 1 }, pk: { n: 18, c: '#ffa0e0', vy: -.35, r: [1, 2], a: .8 },
    dc: { n: 14, c: '#ffdfae', vy: -.2, r: [1, 2], a: .5 }, hl: { n: 14, c: '#d5deff', vy: -.12, r: [1, 2], a: .5 },
    cf: { n: 24, c: '#ffdf8a', vy: .35, r: [1, 2.4], a: .8, luit: 1 }, sl: { n: 20, c: '#ffe0a0', vy: -.15, vx: .2, r: [1, 2], a: .7, luit: 1 },
    ph: { n: 30, c: '#ffb45a', vy: -.4, vx: .15, r: [.8, 2.4], a: .9, luit: 1 },
    epice: { n: 24, c: '#ffb27a', vy: -.55, r: [1, 2.6], a: .9, luit: 1 }
  };
  let pts = [], P = PART.salon, W = 0, H = 0, dernier = 0;
  const R = Math.random, neuf = (partout) => ({ x: R() * W, y: partout ? R() * H : P.vy < 0 ? H + 6 : -6, r: P.r[0] + R() * (P.r[1] - P.r[0]), k: .5 + R(), f: R() * 7 });
  const taille = () => { W = innerWidth; H = innerHeight; cv.width = W; cv.height = H; };
  const semer = () => { pts = Array.from({ length: Math.round(P.n * (W < 700 ? .6 : 1)) }, () => neuf(true)); };
  function image(t) {
    if (Leger.actif()) { tourne = false; return; } // mode léger : décor fixe, plus aucune boucle
    requestAnimationFrame(image);
    if (t - dernier < 32 || document.hidden || calme.matches) return;
    dernier = t; cx.clearRect(0, 0, W, H); cx.fillStyle = P.c;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]; p.y += P.vy * p.k * 2; p.x += ((P.vx || 0) * p.k + Math.sin(t / 1400 + p.f) * .3) * 2;
      if (p.y < -8 || p.y > H + 8 || p.x < -8 || p.x > W + 8) pts[i] = neuf(false);
      cx.globalAlpha = P.a * (P.luit ? .35 + .65 * Math.abs(Math.sin(t / 900 + p.f)) : .7);
      cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 6.2832); cx.fill();
    }
  }
  addEventListener('resize', () => { taille(); semer(); });
  let tourne = false; const lance = () => { if (!tourne && !Leger.actif()) { tourne = true; requestAnimationFrame(image); } };
  taille(); lance(); Bus.sur('leger', lance);

  let pose = '';
  function decor() {
    const lv = +root.dataset.chaud || 0, m = root.dataset.monde || 'salon', cle = lv ? 'epice' + lv : m;
    if (cle === pose) return; pose = cle;
    P = PART[lv ? 'epice' : m] || PART.salon; semer();
    const th = document.querySelector('meta[name="theme-color"]'); if (th) requestAnimationFrame(() => { th.content = getComputedStyle(root).backgroundColor; });
  }
  function monde() { root.dataset.monde = MONDE[S.view] || (Jeux.parId(S.view) ? S.view : 'salon'); root.classList.toggle('en-jeu', S.view !== 'hub'); decor(); }
  window.mondeEpice = n => { const f = () => { if (n) root.dataset.chaud = n; else delete root.dataset.chaud; root.classList.toggle('spicy', n > 0); decor(); }; passer(f); };

  // ---------- 2. PASSAGES ----------
  const vt = typeof document.startViewTransition === 'function';
  root.classList.toggle('vt', vt);
  let enCours = null;
  function passer(change, avant, apres) {
    if (!vt || calme.matches || document.hidden || Leger.actif()) return change();
    if (enCours) enCours.skipTransition();
    if (avant) avant.style.viewTransitionName = 'jeu';
    let cible = null;
    const t = enCours = document.startViewTransition(() => {
      if (avant) avant.style.viewTransitionName = '';
      change();
      cible = apres && apres(); if (cible) cible.style.viewTransitionName = 'jeu';
    });
    t.ready.catch(() => {}); // passage interrompu par un autre : normal
    t.finished.catch(() => {}).then(() => { if (cible) cible.style.viewTransitionName = ''; if (enCours === t) enCours = null; });
  }
  const tuile = nom => typeof Hub !== 'undefined' ? Hub.tuile(nom) : document.querySelector(`.app-tile[data-nom="${CSS.escape(nom)}"]`);
  const scene = () => document.querySelector('.cz-game:not(.hidden) .cz-stage');
  let dernierJeu = null;
  const versJeu = switchGame, versHub = returnToHub;
  switchGame = function (nom) {
    startAudio(); // tout de suite, dans le clic : sinon le navigateur bloque le son
    if (!Jeux.pret(nom)) { // réseau très lent : le moteur de ce jeu n'est pas encore arrivé
      const m = setTimeout(() => czToast('Installation de la table…', 'ok', 2500), 300);
      return Jeux.moteurs(Jeux.parNom(nom).id).then(() => { clearTimeout(m); if (S.view === 'hub') switchGame(nom); }, () => { clearTimeout(m); czToast('Ce jeu n\'a pas pu se charger. Réessaie.'); });
    }
    dernierJeu = nom; const t = tuile(nom), ic = t && t.offsetParent ? t.querySelector('.app-icon') : null;
    passer(() => { versJeu(nom); monde(); scrollTo(0, 0); }, ic, scene);
  };
  returnToHub = function () {
    passer(() => { versHub(); monde(); scrollTo(0, 0); }, scene(), () => { const t = tuile(dernierJeu); return t && t.querySelector('.app-icon'); });
  };

  // ---------- 3. DÉTAILS VIVANTS ----------
  // pastille des sélecteurs
  window.moSegs = racine => racine.querySelectorAll('.cz-seg').forEach(seg => {
    const placer = () => { const on = seg.querySelector(':scope > .on, :scope > [aria-pressed="true"]'); if (!on || !on.offsetWidth) return;
      const st = seg.style; st.setProperty('--gx', on.offsetLeft + 'px'); st.setProperty('--gy', on.offsetTop + 'px'); st.setProperty('--gw', on.offsetWidth + 'px'); st.setProperty('--gh', on.offsetHeight + 'px');
      if (!seg.classList.contains('pret')) requestAnimationFrame(() => requestAnimationFrame(() => seg.classList.add('pret'))); };
    seg.classList.add('glisse'); placer();
    new MutationObserver(placer).observe(seg, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'class'] });
    new ResizeObserver(placer).observe(seg);
  });
  moSegs(document);
  // solde : les chiffres défilent, et le gain s'affiche à côté
  let vu = null, but = null, anim = 0;
  const ecrire = v => { const t = Math.abs(v) >= 10000 ? v.toLocaleString('fr-FR') : v; document.querySelectorAll('.playerBalance').forEach(e => { e.textContent = t; }); }; // 1 250 000 se lit, 1250000 non
  window.soldeVers = v => {
    if (v === but) return; const de = vu === null ? v : vu, d = v - (but === null ? v : but); but = v;
    cancelAnimationFrame(anim);
    if (de === v || document.hidden || calme.matches || Leger.actif()) { vu = v; return ecrire(v); }
    const pill = document.querySelector('.cz-game:not(.hidden) .cz-tb-bal');
    if (pill && d) { const s = document.createElement('span'); s.className = 'mo-delta ' + (d > 0 ? 'plus' : 'moins'); s.textContent = (d > 0 ? '+' : '−') + Math.abs(Math.round(d * 100) / 100).toLocaleString('fr-FR'); pill.querySelectorAll('.mo-delta').forEach(x => x.remove()); pill.appendChild(s); s.onanimationend = () => s.remove();
      if (d > 0) { pill.classList.remove('saute'); void pill.offsetWidth; pill.classList.add('saute'); } }
    const t0 = performance.now(), ent = Number.isInteger(v), pas = t => { const k = Math.min(1, (t - t0) / 420), e = 1 - Math.pow(1 - k, 3); vu = k === 1 ? v : ent ? Math.round(de + (v - de) * e) : Math.round((de + (v - de) * e) * 100) / 100; ecrire(vu); if (k < 1) anim = requestAnimationFrame(pas); };
    anim = requestAnimationFrame(pas);
  };
  // panneau latéral sur téléphone : on le tire vers le bas pour le fermer
  const pan = $('chartPanel'); let y0 = null, dy = 0;
  pan.addEventListener('touchstart', e => { const r = pan.getBoundingClientRect(); y0 = innerWidth <= 700 && e.touches[0].clientY - r.top < 64 && !e.target.closest('button') ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  pan.addEventListener('touchmove', e => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); pan.classList.add('tire'); pan.style.transform = `translateY(${dy}px)`; }, { passive: true });
  const lacher = () => { if (y0 === null) return; y0 = null; pan.classList.remove('tire'); pan.style.transform = ''; if (dy > 110) document.querySelector('.ch-x').click(); };
  pan.addEventListener('touchend', lacher); pan.addEventListener('touchcancel', lacher);

  // ---------- 4. ORDINATEUR : deux colonnes ----------
  window.moColonnes = jeu => {
    const debut = jeu.querySelector(':scope > .cz-controls, :scope > #betPanels'); if (!debut) return;
    const enfants = [...jeu.children].filter(e => !e.classList.contains('cz-topbar')), i = enfants.indexOf(debut);
    const g = document.createElement('div'), d = document.createElement('div'); g.className = 'mo-scene'; d.className = 'mo-cote';
    g.append(...enfants.slice(0, i)); d.append(...enfants.slice(i)); jeu.append(g, d); // sur téléphone ces deux boîtes sont « transparentes » (display: contents)
  };
  document.querySelectorAll('.cz-game').forEach(moColonnes);
  monde();
})();
