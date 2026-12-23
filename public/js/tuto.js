'use strict';
/* =====================================================================
   TUTO.JS — « première fois » : 3 petites étapes la toute première fois qu'un COMPTE ouvre un jeu
   - mémoire côté serveur (jeux/tuto.js) : vu une fois = plus jamais, sur aucun appareil
   - le bouton « ? » de la barre du haut permet de le revoir
   - ajouter / corriger un jeu : une ligne dans TUTOS (3 étapes : [scène, titre, phrase])
   Les scènes sont de petites animations faites avec le kit (jetons, cartes) et la vignette du jeu.
   Les multiplicateurs d'Icefield et de Chicken Road suivent la même formule que shared-constants.js (0,985 ÷ chances cumulées).
   ===================================================================== */
const Tuto = (() => {
  const kit = () => typeof Kit !== 'undefined' ? Kit : null, fr = (n, d = 2) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }), x = (n, d = 2) => '×' + fr(n, d);
  const jeton = (v, t = 52) => kit() ? Kit.jeton(v, t) : `<b class="tu-jet" style="width:${t}px;height:${t}px">${v}</b>`;
  const carte = (r, c, t = 74) => kit() ? Kit.carte(r, c, { taille: t }) : `<b class="tu-carte" style="width:${t}px">${['A', 2, 3, 4, 5, 6, 7, 8, 9, 10, 'V', 'D', 'R'][r]}</b>`;
  const doigt = '<i class="tu-doigt"></i>';
  const joueur = (nom, note) => `<span class="tu-j">${typeof avHTML === 'function' ? avHTML(nom, nom === S.myName && Jeux.moi() ? Jeux.moi().cos : null, 54) : ''}<small>${note}</small></span>`;
  /* ---------- scènes ---------- */
  const Sc = {
    tuile: id => `<div class="tu-tuile">${Fin.vignette(id)}</div>`,
    // un chiffre qui monte, puis un appui sur « Encaisser »
    monte: (fin, bouton = 'Encaisser') => `<div class="tu-monte" data-fin="${fin}"><b>×1,00</b><span class="tu-bt">${bouton}${doigt}</span></div>`,
    jetons: (l, i, bouton) => `<div class="tu-jetons">${l.map((v, k) => `<span class="${k === i ? 'la' : ''}">${jeton(v)}${k === i ? doigt : ''}</span>`).join('')}</div>${bouton ? `<span class="tu-bt seul">${bouton}</span>` : ''}`,
    cartes: (l, note = '') => `<div class="tu-cartes n${l.length}">${l.map(([r, c], i) => `<span style="--i:${i}">${carte(r, c, l.length > 4 ? 54 : 74)}</span>`).join('')}</div>${note ? `<em class="tu-note">${note}</em>` : ''}`,
    deux: (a, b, na, nb) => `<div class="tu-deux"><div><div class="tu-cartes n${a.length}">${a.map(([r, c], i) => `<span style="--i:${i}">${carte(r, c, 58)}</span>`).join('')}</div><em class="tu-note">${na}</em></div><div><div class="tu-cartes n${b.length}">${b.map(([r, c], i) => `<span style="--i:${i + a.length}">${carte(r, c, 58)}</span>`).join('')}</div><em class="tu-note">${nb}</em></div></div>`,
    gains: l => `<div class="tu-gains">${l.map(([n, v], i) => `<div style="--i:${i}"><span>${n}</span><b>${v}</b></div>`).join('')}</div>`,
    choix: (l, i) => `<div class="tu-choix">${l.map((t, k) => `<span class="${k === i ? 'la' : ''}">${t}${k === i ? doigt : ''}</span>`).join('')}</div>`,
    grille: (n, bons, mauvais = []) => `<div class="tu-grille" style="--n:${n}">${Array.from({ length: n * (n > 6 ? 4 : n) }, (_, i) => { const k = bons.indexOf(i), m = mauvais.indexOf(i); return `<i class="${k >= 0 ? 'bon' : m >= 0 ? 'mal' : ''}" style="--i:${k >= 0 ? k : bons.length + 1}"></i>`; }).join('')}</div>`,
    numeros: (l, i) => `<div class="tu-num">${l.map((n, k) => `<span class="${i.includes(k) ? 'la' : ''}" style="--i:${i.indexOf(k)}">${n}</span>`).join('')}</div>`,
    chemin: l => `<div class="tu-chemin">${l.map((m, i) => `<span style="--i:${i}">${m}</span>`).join('')}</div>`,
    // Mines : 12 dalles avec les vraies images ; bons = cases ouvertes sur une gemme, mine = case de la mine
    dalles: (bons, mine) => `<div class="tu-dalles">${Array.from({ length: 12 }, (_, i) => { const k = bons.indexOf(i), m = i === mine; return `<i class="${k >= 0 || m ? 'la' : ''}" style="--i:${m ? bons.length : k};--v:${(i * 7 + (i >> 2)) % 3};--q:${m ? 4 : k >= 0 ? k % 4 : 0}"></i>`; }).join('')}</div>`,
    regle: (pc, note) => `<div class="dc-regle" style="--p:${pc};--b:${pc}"><span class="dc-verre"><i class="dc-zone"></i></span><i class="dc-laiton"></i><i class="dc-curseur"></i></div><em class="tu-note">${note}</em>`,
    joueurs: l => `<div class="tu-joueurs">${l.map(([n, t]) => joueur(n, t)).join('')}</div>`
  };
  const moi = () => S.myName || 'Toi';
  /* ---------- contenu : [scène, titre, phrase] ---------- */
  const TUTOS = {
    crash: () => [[Sc.jetons([10, 50, 100], 1, 'Parier'), 'Mise avant le départ', 'Choisis un montant et touche Parier. Tu peux poser deux mises par manche.'], [Sc.monte(3.4, 'En vol'), 'Le chiffre monte', 'Tant que l\'avion vole, ta mise est multipliée par ce chiffre.'], [Sc.monte(2.4), 'Encaisse à temps', 'Touche Encaisser avant qu\'il s\'envole. Trop tard, la mise est perdue.']],
    rd: () => [[Sc.tuile('rd'), 'Une seule bille pour tous', 'Toute la table joue sur la même roue. Tu as 18 secondes pour poser tes jetons.'], [Sc.gains([['Rouge, noir, pair, impair', '×2'], ['Douzaine ou colonne', '×3'], ['Un numéro tout seul', '×36']]), 'Plus c\'est précis, plus ça paie', 'Touche une case du tapis pour miser dessus. Tu peux en couvrir plusieurs.'], [Sc.joueurs([[moi(), 'Prêt'], ['Léo', 'Prêt'], ['Zoé', 'Prêt']]), 'Tout le monde est prêt ?', 'Alors la bille part tout de suite, sans attendre la fin du compte à rebours.']],
    ch: () => [[Sc.tuile('ch'), 'Choisis ton cheval', 'La même course pour toute la table. Touche une cote pour parier avant le départ.'], [Sc.gains([['Gagnant', 'il finit 1er'], ['Placé', '1er ou 2e'], ['Couplé', 'tes 2 chevaux devant']]), 'Trois façons de parier', 'La cote est le chiffre qui multiplie ta mise. Plus elle est grosse, plus c\'est rare.'], [Sc.joueurs([[moi(), '1er'], ['Léo', '2e'], ['Zoé', '3e']]), 'La course part toute seule', 'Pendant la course, touche l\'écran pour encourager ton cheval. C\'est pour l\'ambiance : ça ne change pas le résultat.']],
    pd: () => [[Sc.tuile('pd'), 'Le même plateau pour tous', 'Les billes de toute la table tombent ensemble. Chacun a sa couleur.'], [Sc.jetons([10, 50, 100], 0, 'Lâcher'), 'Mise et lâche', 'La mise compte pour chaque bille que tu lâches.'], [Sc.gains([['Cases du milieu', 'petits gains'], ['Cases des bords', 'gros gains']]), 'Vise les bords', 'Ils paient le plus, mais les billes y arrivent rarement.']],
    bt: () => [[Sc.joueurs([[moi(), 'Toi'], ['Léo', 'Ami'], ['Zoé', 'Amie']]), 'Tous face au croupier', 'Assieds-toi et mise. Chacun joue contre le croupier, pas contre ses amis.'], [Sc.cartes([[12, 0], [8, 1]], '10 + 9 = 19'), 'Approche 21', 'Les figures valent 10, l\'as 1 ou 11. Au-dessus de 21, c\'est perdu.'], [Sc.choix(['Tirer', 'Rester'], 1), 'Chacun son tour', 'Tire une carte ou reste. Le croupier joue en dernier.']],
    po: () => [[Sc.cartes([[0, 1], [12, 1]], 'Rien que pour toi'), 'Deux cartes cachées', 'Tu es le seul à les voir. En t\'asseyant, tu poses une partie de tes jetons sur la table.'], [Sc.cartes([[9, 1], [11, 1], [10, 1], [4, 3], [1, 2]], 'Pour tout le monde'), 'Cinq cartes communes', 'La meilleure main de cinq cartes, avec les tiennes et celles du milieu, gagne le pot.'], [Sc.choix(['Se coucher', 'Suivre', 'Relancer'], 2), 'À toi de parler', 'Couche-toi, suis ou relance. Si tous les autres se couchent, le pot est à toi.']],
    du: () => [[Sc.joueurs([[moi(), 'Toi'], ['Léo', 'Ton adversaire']]), 'Un contre un', 'Propose un duel et attends qu\'un ami le prenne, ou joue contre le robot.'], [Sc.choix(['Pierre', 'Feuille', 'Ciseaux'], 0), 'Choisis en secret', 'La pierre casse les ciseaux, les ciseaux coupent la feuille, la feuille couvre la pierre.'], [Sc.jetons([50, 50], 0), 'Même mise pour les deux', 'Le gagnant prend tout.']],
    bj: () => [[Sc.cartes([[12, 0], [7, 2]], '10 + 8 = 18'), 'Approche 21', 'Les figures valent 10, l\'as 1 ou 11. Au-dessus de 21, c\'est perdu.'], [Sc.choix(['Tirer', 'Rester'], 0), 'Tire ou reste', 'Le croupier tire jusqu\'à 16 et reste à partir de 17. Le plus proche de 21 gagne.'], [Sc.cartes([[0, 0], [10, 1]], 'Blackjack'), 'As et 10 d\'entrée', 'C\'est un blackjack, payé 3 pour 2. En cas d\'égalité, ta mise est rendue.']],
    rl: () => [[Sc.jetons([10, 25, 50], 1), 'Pose tes jetons', 'Touche une case du tapis pour miser dessus. Tu peux en couvrir plusieurs.'], [Sc.gains([['Rouge, noir, pair, impair', '×2'], ['Douzaine ou colonne', '×3'], ['Un numéro tout seul', '×36']]), 'Plus c\'est précis, plus ça paie', 'Le zéro est vert : il fait perdre rouge, noir, pair et impair.'], [Sc.choix(['Annuler', 'Tourner'], 1), 'Lance la bille', 'Quand tu veux : cette roue n\'est qu\'à toi.']],
    ba: () => [[Sc.choix(['Joueur', 'Égalité', 'Banque'], 0), 'Choisis un camp', 'Mise sur la main qui finira le plus près de 9 : le joueur ou la banque.'], [Sc.deux([[6, 1], [7, 0]], [[12, 2], [5, 3]], '7 + 8 = 15, donc 5', '0 + 6 = 6'), 'On compte jusqu\'à 9', 'Les 10 et les figures valent 0, l\'as 1. On garde seulement le dernier chiffre.'], [Sc.tuile('ba'), 'Soulève tes cartes', 'Tire le coin avec ton doigt pour les découvrir. Tu n\'as rien à décider : la partie se joue toute seule.']],
    hl: () => [[Sc.cartes([[6, 1]], 'Plus haute ou plus basse ?'), 'Devine la suivante', 'La prochaine carte sera plus haute ou plus basse ? Si elle est égale, c\'est perdu.'], [Sc.cartes([[6, 1], [9, 0], [2, 2]], 'Trois de suite'), 'Enchaîne', 'Chaque bonne réponse fait monter le multiplicateur. Une carte t\'embête ? Change-la, c\'est gratuit.'], [Sc.monte(4.2), 'Encaisse quand tu veux', 'À la première erreur, la mise est perdue.']],
    ph: () => [[Sc.tuile('ph'), '10 pareils, et c\'est gagné', 'N\'importe où dans la grille. L\'éclipse remplace tous les symboles.'], [Sc.grille(4, [1, 3, 4, 9, 10, 14]), '6 bonus : la Fusion', 'Ils restent en place et tu as 3 relances. Chaque nouveau bonus remet le compteur à 3.'], [Sc.gains([['Vortex', 'jusqu\'à ×75'], ['Mini, Minor, Major', '×25, ×100, ×500'], ['Grille pleine', '×5 000']]), 'Vortex et jackpots', 'Le vortex ramasse tous les soleils et les multiplie.']],
    sl: () => { const im = (l, c = '') => `<div class="nl-tu ${c}">${l.map((n, i) => `<img src="/img/sl/${n}.webp" alt="" style="--i:${i}">`).join('')}</div>`; return [[im(['WO', 'WD', 'WO']), '3 pareils depuis la gauche', 'Il y a 243 façons de gagner. La pleine lune remplace les autres symboles.'], [im(['HT', 'maison-1', 'maison-2', 'maison-3'], 'suite'), '6 lanternes : les tours gratuits', 'Chaque lanterne bâtit une maison ou l\'améliore : paille, bois, brique. À la fin, le loup souffle et chaque maison donne son prix.'], [im(['roue-1'], 'roue'), '3 scies : la roue', 'Elle donne un bonus ou un jackpot, jusqu\'à ×7 500. Une scie dorée ouvre la roue améliorée.']]; },
    gr: () => [[Sc.tuile('gr'), 'Choisis ton ticket', 'Chaque ticket a son prix et ses gains.'], [Sc.grille(3, [0, 4, 8]), 'Gratte avec le doigt', 'Frotte la surface pour découvrir ce qui se cache dessous.'], [Sc.choix(['Tout gratter'], 0), 'Pressé ?', 'Tu peux aussi tout découvrir d\'un coup. Le gain est versé tout de suite.']],
    ke: () => [[Sc.numeros([3, 8, 12, 17, 21, 24, 30, 33, 38, 40], [1, 4, 7]), 'Choisis tes numéros', 'De 1 à 10 numéros, sur une grille de 40.'], [Sc.tuile('ke'), 'Regarde le tirage', 'Dix boules sortent une par une.'], [Sc.gains([['Quelques bons numéros', 'petit gain'], ['Presque tous', 'gros gain'], ['Tous', 'le maximum']]), 'Plus tu en as, plus ça paie', 'Le tableau des gains change avec le nombre de numéros choisis.']],
    mn: () => [[Sc.dalles([], -1), 'Choisis le nombre de mines', 'De 1 à 24, cachées sous 25 dalles. Plus il y en a, plus chaque dalle rapporte.'], [Sc.dalles([5, 2, 8], -1), 'Soulève les dalles', 'Sous une bonne dalle, une gemme : le multiplicateur monte.'], [Sc.dalles([5, 2], 10), 'Encaisse à temps', 'Arrête-toi quand tu veux. Une mine, et la mise est perdue.']],
    pk: () => [[Sc.jetons([10, 50, 100], 0, 'Lâcher les billes'), 'Lâche tes billes', 'La mise compte pour chaque bille.'], [Sc.tuile('pk'), 'Elle rebondit', 'À chaque picot, une chance sur deux d\'aller à gauche ou à droite.'], [Sc.gains([['Cases du milieu', 'petits gains'], ['Cases des bords', 'gros gains']]), 'Les bords paient le plus', 'Avec un risque élevé et beaucoup de rangées, l\'écart devient énorme.']],
    dc: () => [[Sc.regle(25, '25 % de chances : ×3,94'), 'Règle ta chance', 'Glisse le curseur de la règle. Plus la zone éclairée est petite, plus le gain est gros.'], [Sc.tuile('dc'), 'Lance les quatre dés', 'Les deux grands donnent l\'entier, les deux petits les centièmes : un nombre entre 0 et 99,99.'], [Sc.choix(['Moins de 49,50', 'Plus de 50,49'], 0), 'Choisis ton côté', 'Si le nombre tombe du bon côté, tu touches exactement le gain affiché.']],
    cf: () => [[Sc.choix(['Pile', 'Face'], 0), 'Pile ou face ?', 'Une chance sur deux.'], [Sc.tuile('cf'), 'Lance la pièce', 'Si elle tombe de ton côté, tu touches ×1,97.'], [Sc.jetons([50, 100], 1), 'Rejoue tout de suite', 'La série compte tes victoires d\'affilée : combien en feras-tu ?']],
    ice: () => { const m = [1, 2, 4, 8].map(k => x(.985 / Math.pow(2 / 3, k))); return [[Sc.tuile('ice'), 'Traverse le lac gelé', 'Huit rangées jusqu\'à l\'autre rive. À chaque rangée, touche une dalle : une seule va céder.'], [Sc.choix(['2 dalles', '3 dalles', '6 dalles'], 1), 'Règle le risque', 'De 2 à 10 dalles par rangée. Moins il y en a, plus ça rapporte.'], [Sc.chemin(m), 'Encaisse quand tu veux', 'Avec 3 dalles, voilà les gains aux rangées 1, 2, 4 et 8. Si la glace cède, tu perds ta mise.']]; },
    cr: () => { const f = k => x(Math.floor(.985 / Math.pow(.88, k) * 100) / 100); return [[Sc.tuile('cr'), 'Avance voie par voie', `Chaque voie franchie fait monter le gain : ${f(1)}, ${f(2)}, ${f(3)} en facile.`], [Sc.gains([['Facile', '12 % de risque'], ['Moyen', '20 % de risque'], ['Difficile', '33 % de risque']]), 'Choisis la difficulté', 'C\'est le risque à chaque voie. Plus il est grand, plus ça rapporte.'], [Sc.chemin([1, 3, 6, 10].map(f)), 'Encaisse avant la voiture', 'En facile, voilà les gains après 1, 3, 6 et 10 voies. Si une voiture te fauche, tu perds ta mise.']]; },
    ar: () => [[Sc.gains([['Facile, à 6 mètres', 'jusqu\'à ×20'], ['Moyen, à 10 mètres', 'jusqu\'à ×100'], ['Difficile, à 15 mètres', 'jusqu\'à ×500']]), 'Choisis ta distance', 'Plus la cible est loin, plus tu la rates, mais plus le centre paie.'], [Sc.tuile('ar'), 'Le centre paie le plus', 'L\'or, puis le rouge, le bleu et l\'ivoire. Le cuir du bord rend moins que la mise. À côté, c\'est perdu.'], [Sc.choix(['1', '3', '5', '10', '20'], 2), 'Tire en rafale', 'Jusqu\'à 20 flèches d\'affilée. La mise compte pour chacune.']],
    jm: () => [[Sc.tuile('jm'), 'Deux perles, trois gobelets', 'Le projecteur s\'éteint et les perles se cachent. Dans le noir, personne ne peut les suivre.'], [Sc.choix(['Gauche', 'Milieu', 'Droite'], 1), 'Touche un gobelet', 'Deux sur trois sont gagnants. C\'est le hasard qui décide au moment où tu touches, pas le mélange.'], [Sc.gains([['Une perle dessous', x(1.478, 3)], ['Gobelet vide', 'perdu']]), 'Deux chances sur trois', 'À chaque partie, quel que soit le gobelet choisi.']]
  };

  /* ---------- mémoire du compte ---------- */
  let vus = null, attente = [];
  socket.on('auth-ok', () => socket.emit('tuto-get'));
  socket.on('tuto-etat', d => { const l = d && Array.isArray(d.vus) ? d.vus : []; vus = new Set([...(vus || []), ...l]); attente.forEach(f => f()); attente = []; });
  const etat = () => vus ? Promise.resolve() : new Promise(r => attente.push(r));
  const marque = id => { if (vus) vus.add(id); socket.emit('tuto-vu', { jeu: id }); };

  /* ---------- la feuille ---------- */
  let el = null, boucles = [];
  function animer(sc) { // chiffres qui montent : seule animation qui a besoin de JS
    boucles.forEach(clearInterval); boucles = []; const m = sc && sc.querySelector('.tu-monte'); if (!m) return; const b = m.firstChild, fin = +m.dataset.fin, t0 = performance.now();
    const f = () => { const t = ((performance.now() - t0) / 1000) % 4.2, k = Math.min(1, t / 2.6); b.textContent = x(Math.exp(Math.log(fin) * k)); m.classList.toggle('pris', t > 2.7); }; if (Fin.calme()) { b.textContent = x(fin); return; } boucles.push(setInterval(f, 50));
  }
  function ouvre(id) {
    if (el || !TUTOS[id]) return; const j = CATALOGUE.find(c => c.id === id), E = TUTOS[id](); marque(id); let ici = 0;
    el = document.createElement('div'); el.className = 'tu'; el.innerHTML = `<div class="tu-feuille" role="dialog" aria-modal="true" aria-label="Comment jouer : ${esc(j.titre)}"><div class="tu-tete"><h3>${esc(j.titre)}</h3><button type="button" class="tu-passer" data-a="non">Passer</button></div>
      <div class="tu-piste">${E.map(([s, t, p], i) => `<section data-i="${i}"><div class="tu-sc">${s.includes('tu-tuile') ? '' : `<div class="tu-fond" aria-hidden="true">${Fin.vignette(id)}</div>`}${s}</div><h4>${t}</h4><p>${p}</p></section>`).join('')}</div>
      <div class="tu-bas"><div class="tu-points">${E.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div><button type="button" class="cz-btn cz-btn--gold cz-btn--xl cz-btn--block" data-a="suite">Suivant</button></div></div>`;
    document.body.appendChild(el); const e = el, piste = e.querySelector('.tu-piste'), P = [...piste.children], pts = [...e.querySelectorAll('.tu-points i')], bt = e.querySelector('[data-a=suite]');
    const voir = i => { ici = i; P.forEach((p, k) => p.classList.toggle('vu', k === i)); pts.forEach((p, k) => p.classList.toggle('on', k === i)); bt.textContent = i === P.length - 1 ? 'J\'ai compris' : 'Suivant'; animer(P[i]); };
    let fige = 0; piste.addEventListener('scroll', () => { const i = Math.round(piste.scrollLeft / piste.clientWidth); if (i !== ici && performance.now() > fige) voir(i); }, { passive: true });
    const va = i => { fige = performance.now() + 500; voir(i); piste.scrollTo({ left: i * piste.clientWidth, behavior: Fin.calme() ? 'auto' : 'smooth' }); };
    const ferme = () => { if (el !== e) return; el = null; boucles.forEach(clearInterval); boucles = []; removeEventListener('keydown', clavier); e.classList.add('part'); setTimeout(() => e.remove(), 380); };
    const clavier = k => { if (k.key === 'Escape') ferme(); else if (k.key === 'ArrowRight' || k.key === 'Enter') { k.preventDefault(); ici < P.length - 1 ? va(ici + 1) : ferme(); } else if (k.key === 'ArrowLeft' && ici) va(ici - 1); }; addEventListener('keydown', clavier);
    e.addEventListener('click', v => { if (v.target === e || v.target.closest('[data-a=non]')) return ferme(); if (v.target.closest('[data-a=suite]')) ici < P.length - 1 ? va(ici + 1) : ferme(); });
    // on tire la feuille vers le bas pour la fermer
    const f = e.firstChild; let y0 = null, dy = 0; f.addEventListener('touchstart', t => { y0 = t.touches[0].clientY - f.getBoundingClientRect().top < 60 ? t.touches[0].clientY : null; dy = 0; }, { passive: true }); f.addEventListener('touchmove', t => { if (y0 === null) return; dy = Math.max(0, t.touches[0].clientY - y0); f.style.transition = 'none'; f.style.transform = `translateY(${dy}px)`; }, { passive: true }); f.addEventListener('touchend', () => { if (y0 === null) return; f.style.transition = f.style.transform = ''; if (dy > 90) ferme(); y0 = null; });
    fermer = ferme; requestAnimationFrame(() => requestAnimationFrame(() => { e.classList.add('on'); voir(0); })); if (typeof Sons !== 'undefined') Sons.joue('ouvre', { v: .5 });
  }
  let fermer = () => {};
  /* ---------- quand l'ouvrir ---------- */
  function bouton() { // « ? » dans la barre du haut de chaque jeu
    document.querySelectorAll('.cz-game > .cz-topbar').forEach(b => { if (b.querySelector('.tu-aide')) return; const a = document.createElement('button'); a.type = 'button'; a.className = 'cz-btn cz-btn--ghost cz-btn--icon tu-aide'; a.setAttribute('aria-label', 'Comment jouer'); a.textContent = '?'; a.onclick = () => ouvre(S.view === 'hub' ? 'crash' : S.view); const m = b.querySelector('.musicBtn'); m ? m.before(a) : b.append(a); });
  }
  bouton();
  Bus.sur('vue', id => {
    fermer(); if (id === 'hub') return; bouton();
    etat().then(() => { if (vus.has(id)) return; setTimeout(() => { if (S.view === id && S.phase !== 'ended' && !vus.has(id) && !Fin.Sprint.actif()) ouvre(id); }, 750); });
  });
  socket.on('game-session-ended', () => fermer());
  return { ouvre, jeux: Object.keys(TUTOS), ferme: () => fermer(), get vus() { return vus && [...vus]; } };
})();
