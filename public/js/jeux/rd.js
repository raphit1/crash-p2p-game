'use strict';
/* =====================================================================
   ROULETTE EN DIRECT — une roue pour toute la room (règles et tirages : jeux/rd.js côté serveur)
   Le serveur annonce les trois temps (mises, lancer, résultat) avec leur heure exacte ; l'écran se cale sur
   son horloge, donc tout le monde voit la même bille au même endroit, même en arrivant en retard.
   ===================================================================== */
(() => {
  const D = 8000, O = RlOutils, nf = O.nf;
  let el, scene, roue = null, tapis, mise, bruit, E = null, decal = 0, iv = 0, ouvert = false, attente = [], visages = {}, dernierEntre = 0, derPhase = '', gains = null, solde0 = 0;
  const q = s => el.querySelector(s), heure = () => Date.now() + decal, moiNom = () => S.myName, moi = () => E && E.joueurs.find(j => j.nom === moiNom());
  const plus = (f, ms) => { const t = setTimeout(() => { attente = attente.filter(x => x !== t); if (ouvert) f(); }, ms); attente.push(t); }, rienNeSuit = () => { attente.forEach(clearTimeout); attente = []; };
  const plan = (p, grand) => { scene.dataset.plan = p; scene.classList.toggle('grand', !!grand); if (roue) roue.cadre(p === 'mises' ? 'bande' : 'plein'); };

  /* ---------- Horloge du serveur : on garde la mesure la plus rapide ---------- */
  function cale() { let best = 1e9; for (let i = 0; i < 4; i++) setTimeout(() => { const a = Date.now(); socket.emit('rd-heure', 0, t => { const b = Date.now(), l = b - a; if (l < best) { best = l; decal = Math.round(t - (a + b) / 2); } }); }, i * 220); }
  const vers = d => { if (d && d.t && !decal) decal = d.t - Date.now(); };

  /* ---------- Affichage ---------- */
  function jetons(sec) { const m = moiNom(); tapis.jetons(E.joueurs.map(j => ({ id: j.nom, nom: j.nom, c: j.c, moi: j.nom === m, mises: j.mises, base: 100 })), sec); }
  const av = (nom, t) => avHTML(nom, visages[String(nom).toLowerCase()] || null, t);
  function table() {
    const m = moiNom(), fin = E.phase === 'resultat' && gains, L = E.joueurs.slice().sort((a, b) => (b.nom === m) - (a.nom === m) || b.total - a.total);
    const net = nom => { const g = fin && gains.find(x => x.nom === nom); return g ? g.gain - g.mise : null; };
    q('.rd-presents').innerHTML = L.slice(0, 6).map(j => { const n = net(j.nom); return `<span class="c${j.c % 8}${j.pret ? ' pret' : ''}">${av(j.nom, 24)}${n !== null ? `<b class="${n >= 0 ? 'plus' : 'moins'}">${n >= 0 ? '+' : '−'}${RlTapis.court(Math.abs(n))}</b>` : j.total ? `<b>${RlTapis.court(j.total)}</b>` : ''}</span>`; }).join('');
    q('.rd-liste').innerHTML = L.map(j => { const n = net(j.nom), etat = n !== null ? '' : E.phase === 'mises' ? (j.pret ? `<em class="ok">${Kit.icone('coche', 15)} Prêt</em>` : `<em>${j.total ? 'Mise en cours' : 'Regarde'}</em>`) : j.total ? '<em>Mise jouée</em>' : '<em>Regarde</em>';
      return `<li class="c${j.c % 8}"><i class="rd-coul"></i>${av(j.nom, 34)}<div><b>${nm(j.nom)}</b>${etat || `<em>${n > 0 ? 'Gagne' : n === 0 ? 'Récupère sa mise' : 'Perd'}</em>`}</div><strong class="${n === null ? '' : n >= 0 ? 'plus' : 'moins'}">${n === null ? (j.total ? Kit.montant(j.total) : '') : (n >= 0 ? '+' : '−') + nf(Math.abs(n))}</strong></li>`; }).join('') || '<li class="vide">La table est à toi.</li>';
    const pr = E.joueurs.filter(j => j.la); q('.rd-nb').textContent = pr.length > 1 ? pr.length + ' joueurs' : 'Tu es seul pour l\'instant';
  }
  function boutons() {
    scene.classList.toggle('su', E.hist.length > 2 || !!(moi() && moi().total)); // habitué : on enlève le mode d'emploi pour laisser voir la roue
    const j = moi(), mises = E.phase === 'mises', t = j ? j.total : 0, seul = E.joueurs.filter(x => x.la).length < 2, go = q('.rr-go'), pr = E.joueurs.filter(x => x.la && x.pret).length, nb = E.joueurs.filter(x => x.la).length;
    q('[data-a="annule"]').disabled = q('[data-a="efface"]').disabled = q('[data-a="double"]').disabled = !mises || !t; q('[data-a="rejoue"]').disabled = !mises || !j || !j.der;
    go.disabled = !mises; go.setAttribute('aria-pressed', String(!!(mises && j && j.pret && !seul)));
    const tx = E.phase === 'lancer' ? ['La bille tourne', t ? nf(t) + ' en jeu' : ''] : E.phase === 'resultat' ? ['Résultat', ''] : seul ? ['Lancer la bille', t ? nf(t) + ' misés' : 'ou attends la fin'] : j && j.pret ? ['Prêt', pr + ' sur ' + nb] : ['Je suis prêt', t ? nf(t) + ' misés' : pr + ' sur ' + nb];
    go.innerHTML = `<span>${tx[0]}</span>${tx[1] ? `<small>${tx[1]}</small>` : ''}`; q('.rr-cta').classList.toggle('repli', !mises);
    const c = q('.rd-auto'); if (j && document.activeElement !== c) c.checked = !!j.auto;
  }
  function dit(a, b) { q('.rr-dit b').textContent = a; q('.rr-dit span').textContent = b || ''; }
  function equite() {
    q('.rd-hash').textContent = E.hash || '…';
    q('.rd-preuve').innerHTML = E.der ? `Tirage n° ${E.der.n} : le <b>${E.der.num}</b>.<br>Graine révélée : <code>${esc(E.der.graine)}</code><br>Son empreinte annoncée avant les mises : <code>${esc(E.der.hash)}</code><br>Le numéro vient de HMAC-SHA256(graine, « roulette:${E.der.n} ») : chacun peut refaire le calcul.` : 'La graine du premier tirage sera révélée après son résultat.';
  }
  function tout(sec) { jetons(sec); table(); boutons(); equite(); O.historique(q('.rr-hist'), E.hist); q('.rd-stats').innerHTML = O.stats(E.hist); }

  /* ---------- Les trois temps ---------- */
  function enMises(neuf) { plan('mises', false); tapis.ferme(false); tapis.gagnant(null); q('.rr-gagne').classList.remove('vu'); gains = null; dit('Faites vos jeux', 'Touche le tapis pour poser tes jetons'); if (neuf) Sons.joue('gong_debut', { v: .28 }); }
  function enLancer(neuf) {
    plan('lance', true); tapis.ferme(true); tapis.gagnant(null); dit('La bille est lancée', 'Rien ne va plus'); roue.lance({ num: E.lance.num, v: E.lance.v, t0: E.lance.t0, D, avant: avantDe(E.avant) });
    if (neuf) { O.annonce(q('.rr-annonce'), 'Rien ne va plus', 'Les jeux sont faits'); Sons.joue('whoosh_leger', { v: .5 }); }
  }
  const avantDe = a => ({ num: a.num, v: a.v, t0: a.t, D });
  function enResultat(neuf) {
    const d = E.der, g = d.gains.find(x => x.nom === moiNom()), net = g ? g.gain - g.mise : 0; gains = d.gains; tapis.ferme(true); if (!neuf) roue.repos(avantDe(E.avant));
    plan('gagne', neuf); O.numero(q('.rr-gagne'), d.num, g ? (net > 0 ? '+' + nf(net) + Kit.icone('jeton') : net === 0 ? 'Mise récupérée' : 'Perdu ' + nf(-net)) : d.gains.some(x => x.gain > x.mise) ? 'Gagnant : ' + esc(d.gains.find(x => x.gain > x.mise).nom) : '', g ? (net > 0 ? 'plus' : net < 0 ? 'moins' : '') : '');
    dit('', ''); tapis.gagnant(d.num, !neuf); if (!neuf) { tapis.jetons([], true); return; }
    if (g) bruit.gain(g.mise, g.gain);
    plus(() => { scene.classList.remove('grand'); if (d.gains.length) { tapis.regle(d.num); Sons.joue('jetons_ramasse', { v: .55, delai: .5 }); } }, 2000);
    plus(() => montreCase(d.num), 2300);
  }
  // téléphone : si le numéro gagnant est caché, on fait doucement remonter la page (sauf si le joueur est en train de la bouger)
  let touche = 0; addEventListener('scroll', () => { touche = performance.now(); }, { passive: true });
  function montreCase(n) { if (innerWidth >= 1000 || performance.now() - touche < 900) return; const c = el.querySelector(`.rt-case[data-k="straight"][data-s="${n}"]`); if (!c) return; const r = c.getBoundingClientRect(), haut = scene.getBoundingClientRect().bottom + 30, bas = innerHeight - 150; const dy = r.top < haut ? r.top - haut : r.bottom > bas ? r.bottom - bas : 0; if (Math.abs(dy) > 4) scrollBy({ top: dy, behavior: Kit.calme() ? 'auto' : 'smooth' }); }

  function applique(neuf) { const p = E.phase; if (p === 'lancer' && E.lance) enLancer(neuf); else if (p === 'resultat' && E.der) enResultat(neuf); else { roue.repos(avantDe(E.avant)); enMises(neuf); } }
  function tic() {
    if (!E || !ouvert) return; const c = q('.rr-chrono'); if (E.phase !== 'mises') { if (!c.classList.contains('fini')) c.classList.add('fini'); return; }
    const s = O.majChrono(c, E.fin - heure(), 18000); if (s !== null && s <= 5 && s > 0) Sons.joue('tic', { v: .3 + (5 - s) * .08 });
  }

  const recoit = {
    'rd-etat': d => { decal = decal || d.t - Date.now(); E = d; rienNeSuit(); applique(false); tout(true); tic(); },
    'rd-ouvre': d => { vers(d); if (!E) return; rienNeSuit(); Object.assign(E, { phase: 'mises', n: d.n, fin: d.fin, debut: d.debut, hash: d.hash, avant: d.avant, lance: null }); E.joueurs.forEach(j => { j.mises = []; j.total = 0; j.pret = 0; }); enMises(true); jetons(); table(); boutons(); equite(); tic(); },
    'rd-presse': d => { if (E) { E.fin = d.fin; tic(); } },
    'rd-tapis': d => { if (!E) return; const avant = {}; E.joueurs.forEach(j => { avant[j.nom] = j.total; }); E.joueurs = d.joueurs; if (E.phase !== 'resultat') jetons(); table(); boutons(); if (E.phase === 'mises' && d.joueurs.some(j => j.nom !== moiNom() && j.total > (avant[j.nom] || 0))) Sons.joue('jeton_pose', { v: .28, pan: .4 }); },
    'rd-lance': d => { vers(d); if (!E) return; rienNeSuit(); Object.assign(E, { phase: 'lancer', n: d.n, fin: d.fin, lance: d.lance, joueurs: d.joueurs }); jetons(); enLancer(true); table(); boutons(); },
    'rd-resultat': d => { if (!E) return; Object.assign(E, { phase: 'resultat', fin: d.fin, avant: d.avant, der: { n: d.n, num: d.num, gains: d.gains, graine: d.graine, hash: d.hash }, joueurs: d.joueurs, lance: null }); E.hist.unshift(d.num); E.hist.length = Math.min(E.hist.length, 60); enResultat(true); O.historique(q('.rr-hist'), E.hist, true); q('.rd-stats').innerHTML = O.stats(E.hist); table(); boutons(); equite(); },
    'rd-info': d => { if (d.refus) { Sons.joue('refus', { v: .6 }); if (E) jetons(true); } if (d.msg) czToast(d.msg); },
    'rd-ferme': () => { if (!E) return; E.phase = 'repos'; rienNeSuit(); bruit.arrete(300); if (roue) roue.marche(false); tapis.ferme(true); dit('La partie est terminée', 'Les mises en cours sont rendues'); } // fin de session
  };
  function poser(k, s) {
    const v = mise.valeur(); if (!v) return czToast('Choisis la valeur de ton jeton.'); if (v > S.balance) { Sons.joue('refus', { v: .6 }); return czToast('Pas assez de jetons.'); }
    Sons.joue('jeton_pose', { v: .8 }); Jeux.envoie('rd-mise', { k, s, m: v });
    const j = moi(); if (j) { const b = j.mises.find(x => x[0] === k && x[1] === s); if (b) b[2] += v; else j.mises.push([k, s, v]); j.total += v; jetons(); boutons(); } // réponse immédiate ; le serveur confirme juste après
  }
  function entre() { dernierEntre = performance.now(); Jeux.envoie('rd-entre'); }

  Jeux.monte('rd', {
    html: `
      <div class="cz-stage rr-scene" data-plan="mises">
        <div class="rr-sur">
          <div class="rr-ligne"><div><div class="rr-dit" aria-live="polite"><b>Installation…</b><span></span></div><div class="rd-presents"></div></div>${O.chrono()}</div>
          <div class="rr-ligne"><div class="rr-hist" aria-label="Derniers numéros"></div><div class="rr-gagne" aria-live="assertive"></div></div>
        </div>
        <div class="rr-annonce"></div>
      </div>
      <div class="rr-tapis"></div>
      <div class="cz-controls">
        <div class="cz-panel rr-panneau"><h4>À la table <small class="rd-nb"></small></h4><ul class="rd-liste"></ul>
          <label class="rd-auto-l"><span>Rejouer mes mises à chaque tour</span><input type="checkbox" class="rd-auto"></label></div>
        <div class="cz-panel rr-panneau"><h4>Derniers numéros</h4><div class="rd-stats"></div></div>
        <details class="rr-equite"><summary>${Kit.icone('cadenas', 20)} Tirage vérifiable</summary><div>Empreinte du tirage en cours, publiée avant les mises : <code class="rd-hash"></code><p class="rd-preuve"></p></div></details>
        <div class="rank-card card"><h4>Classement en direct <small class="rankMe"></small></h4><div class="rankList"></div></div>
      </div>
      <div class="cz-cta rr-cta">
        <div class="rr-rail"></div>
        <div class="rr-actions"><button type="button" class="rr-act" data-a="annule" data-son="">${Kit.icone('annuler')}Annuler</button><button type="button" class="rr-act" data-a="efface" data-son="">${Kit.icone('effacer')}Effacer</button><button type="button" class="rr-act" data-a="rejoue" data-son="">${Kit.icone('relancer')}Rejouer</button><button type="button" class="rr-act" data-a="double" data-son="">${Kit.icone('deux')}Doubler</button><button type="button" class="cz-btn cz-btn--gold cz-btn--xl rr-go">Prêt</button></div>
      </div>`,
    init(e) {
      el = e; scene = q('.rr-scene');
      tapis = RlTapis.cree(q('.rr-tapis'), { mise: poser, ouvert: () => ouvert && E && E.phase === 'mises' && heure() < E.fin, refus: () => { if (E && E.phase !== 'mises') { Sons.joue('refus', { v: .4 }); czToast('Rien ne va plus : attends la prochaine manche.', 'info', 1800); } }, paie: m => { if (m) { Sons.joue('jetons_pile', { v: .8 }); Kit.pieces(q('.rt-dolly'), null, 9); } } });
      mise = Kit.mise(q('.rr-rail'), { id: 'rdMise', defaut: 10, etiquette: 'Valeur du jeton' });
      bruit = O.sons(() => roue);
      q('.rr-actions').addEventListener('click', ev => {
        const b = ev.target.closest('button'); if (!b || b.disabled || !E) return; const a = b.dataset.a;
        if (a) { Sons.joue(a === 'annule' || a === 'efface' ? 'jetons_ramasse' : 'jetons_pile', { v: .5, vitesse: a === 'annule' ? 1.25 : 1 }); return Jeux.envoie('rd-' + a); }
        const j = moi(); Jeux.envoie('rd-pret', { on: !(j && j.pret) });
      });
      q('.rd-auto').addEventListener('change', ev => Jeux.envoie('rd-auto', { on: ev.target.checked }));
      Object.keys(recoit).forEach(ev => socket.on(ev, d => { if (ouvert) recoit[ev](d || {}); }));
      socket.on('connect', () => { if (ouvert) { cale(); setTimeout(entre, 700); } });
    },
    ouvre() { ouvert = true; E = null; roue = RlRoue.cree(scene, { horloge: heure, son: (t, o) => bruit.evt(t, o), gros: 3.4 }); roue.marche(true); cale(); entre(); iv = setInterval(tic, 100); },
    ferme() { ouvert = false; Jeux.envoie('rd-sort'); clearInterval(iv); rienNeSuit(); bruit.arrete(200); if (roue) roue.detruit(); roue = null; scene.classList.remove('rr-pret'); E = null; },
    sync(m, room) { visages = {}; room.players.forEach(p => { visages[String(p.name).toLowerCase()] = p.cos; }); if (E) table(); if ((!m.x.rd || !m.x.rd.la || (E && E.phase === 'repos')) && S.phase !== 'ended' && performance.now() - dernierEntre > 2500 && socket.connected) entre(); } // reconnexion : on se rassoit tout seul
  });
})();
