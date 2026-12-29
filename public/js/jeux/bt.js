'use strict';
/* =====================================================================
   JEUX/BT.JS — Blackjack entre amis (écran). Le serveur (jeux/bt.js) décide de tout et envoie « bt-etat » :
   un état complet + un « geste ». Ici on compare avec ce qui est déjà sur le tapis et on anime la différence.
   ===================================================================== */
(() => {
  const IMG = '/img/bt/', D2R = Math.PI / 180;
  const ellipse = (cx, cy, rx, ry, l) => l.map(a => [cx + rx * Math.sin(a * D2R), cy - ry * Math.cos(a * D2R)]);
  /* Mêmes nombres que studio/cartes/plans.py (btv, bth). main = place des cartes, pas = où va le total (en largeurs de carte). */
  const PLAN = {
    v: { cercles: ellipse(0, .92, 1.27, 2.07, [-84, -57.5, -29, 0, 29, 57.5, 84]), r: .165, mains: [[-.77, .90], [-.68, .20], [-.60, -.34], [0, -.60], [.60, -.34], [.68, .20], [.77, .90]],
      totaux: [[-1.02, .28], [1.0, .1], [0, -.84], [0, .96], [0, -.84], [-1.0, .1], [1.02, .28]], angles: [10, 8, 4, 0, -4, -8, -10], croupier: { x: 0, y: 1.44, taille: 1.16, pas: [.52, 0], serre: 4, total: [-1.42, 0] }, plaque: 40 },
    h: { cercles: ellipse(0, 1.10, 2.22, 2.38, [-80, -54, -27, 0, 27, 54, 80]), r: .185, mains: [[-1.50, .96], [-1.40, .22], [-.86, -.36], [0, -.62], [.86, -.36], [1.40, .22], [1.50, .96]],
      totaux: [[-1.02, .1], [1.02, .1], [-1.0, -.3], [0, .92], [1.0, -.3], [-1.02, .1], [1.02, .1]], angles: [12, 9, 5, 0, -5, -9, -12], croupier: { x: 0, y: 1.42, taille: 1.14, pas: [.52, 0], serre: 4, total: [-1.42, 0] }, plaque: 50 }
  };
  const NOM = { blackjack: 'Blackjack', win: 'Gagné', push: 'Égalité', lose: 'Perdu', bust: 'Sauté' }, GESTE = { tire: 'Tire', reste: 'Reste', double: 'Double', separe: 'Sépare' };
  let T = null, vu = null, el = null, mise = null, auto = false, derniere = {}, plaques = [], enFile = 0, ouvertFois = 0, tic = 0, envoye = 0, solde = 0;
  const q = s => el.querySelector(s), moiS = e => (e || vu).sieges.map((s, i) => [s, i]).filter(([s]) => s && s.nom === S.myName), z = (i, m = 0) => `s${i}.${m}`;
  const calcul = c => { let t = 0, a = 0; c.forEach(([r]) => { t += r === 0 ? 11 : Math.min(r + 1, 10); if (!r) a++; }); while (t > 21 && a) { t -= 10; a--; } return { total: t, souple: a > 0 && t < 21 }; };
  const texteTotal = x => x.souple ? `${x.total - 10} / ${x.total}` : String(x.total);

  /* ---------- places : dépendent du nombre de mains et des voisins ---------- */
  const nbMains = i => { const s = vu && vu.sieges[i]; return s ? Math.max(1, s.mains.length) : 1; };
  const large = i => { if (!vu) return 1; const v = [i - 1, i + 1].some(k => vu.sieges[k] && (vu.sieges[k].mains.length || vu.sieges[k].mise)); return v ? 1 : 1.3; }; // voisins absents : cartes plus grandes
  function zones(nom, vue) {
    const P = PLAN[vue]; if (nom === 'c') return P.croupier; const [i, m] = nom.slice(1).split('.').map(Number), n = nbMains(i), g = large(i), [x, y] = P.mains[i], c = P.cercles[i], k = (g - 1) * .30;
    const X = x + (x - c[0]) * k, Y = y + (y - c[1]) * k; if (n === 1) return { x: X, y: Y, angle: P.angles[i], taille: g, pas: [.34, .02], serre: 3, eventail: 2, total: g > 1 && (i === 1 || i === 5) ? [0, .9] : P.totaux[i] };
    const t = n > 2 ? .74 : .84, pasY = n > 2 ? .235 : .34; // mains séparées : l'une au-dessus de l'autre, la première en haut
    return { x: X, y: Y - .06 + (n - 1 - m) * pasY, angle: P.angles[i], taille: t, pas: [.36, 0], serre: 3, eventail: 1, niveau: 1 + m * 1.6, total: [(i === 3 || i < 3 ? 1 : -1) * 1.02, .12] };
  }
  function lieux(nom, vue) { const P = PLAN[vue], [i, m] = nom.slice(1).split('.').map(Number), n = nbMains(i), c = P.cercles[i], l = P.r * 1.5; return { x: c[0] + (n > 1 ? ((n - 1 - m) - (n - 1) / 2) * l * -1 : 0), y: c[1], rayon: P.r, depart: [c[0] * 1.12, c[1] - .55], cote: c[0] > .1 ? -1 : 1 }; }

  /* ---------- plaques des joueurs ---------- */
  function plaquesInit() {
    plaques = Array.from({ length: 7 }, (_, i) => { const e = document.createElement('button'); e.type = 'button'; e.className = 'bt-plaque'; e.dataset.i = i; e.dataset.son = ''; e.onclick = () => clicSiege(i); return e; }); poseplaques();
  }
  const poseplaques = () => plaques.forEach((e, i) => { const P = PLAN[T.vue], [x, y] = P.cercles[i], libre = !(vu && vu.sieges[i]); T.ancre(e, x, y, libre ? { dx: 0, dy: 0 } : { dx: 0, dy: P.plaque }); });
  function peintPlaques(e) {
    const a = moiS(e), peutPrendre = a.length < 2;
    plaques.forEach((b, i) => {
      const s = e.sieges[i], cl = ['bt-plaque']; let h = '', lib = '';
      if (!s) { cl.push('libre'); if (!peutPrendre) cl.push('cache'); h = Kit.icone('plus', 18); lib = a.length ? 'Prendre aussi ce siège' : 'S\'asseoir ici'; }
      else {
        const p = (Jeux.room() || { players: [] }).players.find(p => p.name === s.nom), mien = s.nom === S.myName, engagee = s.mise || s.mains.reduce((t, m) => t + m.mise, 0) + s.assurance; if (mien) cl.push('moi'); if (!s.la) cl.push('loin'); if (e.tour === i && !e.pause) cl.push('tour');
        const fin = e.phase === 'paiement' && s.net !== null, sous = fin ? (s.net > 0 ? `<i class="plus">+${fmtN(s.net)}</i>` : s.net < 0 ? `<i class="moins">−${fmtN(-s.net)}</i>` : '<i>Rendu</i>') : !s.la ? '<i>Absent</i>' : engagee ? `<i class="mise">${Kit.icone('jeton', 12)}${fmtN(engagee)}</i>` : e.phase === 'mises' ? `<i>${mien ? 'Ta mise ?' : 'Réfléchit'}</i>` : '<i>Observe</i>';
        h = `<span class="bt-av">${avHTML(s.nom, p && p.cos, 26)}</span><span class="bt-n"><b>${mien ? 'Toi' : esc(s.nom)}</b>${sous}</span>`; lib = mien ? 'Ton siège' : s.nom;
      }
      b.className = cl.join(' ') + ' tc-ancre'; b.setAttribute('aria-label', lib); if (b._h !== h) { b._h = h; b.innerHTML = h; }
    }); poseplaques();
  }
  function bulle(i, texte) { if (!texte) return; const [x, y] = PLAN[T.vue].cercles[i], b = document.createElement('span'); b.className = 'bt-bulle'; b.textContent = texte; T.ancre(b, x, y, { dy: -T.V.jeton * 60 - 16 }); setTimeout(() => T.detache(b), 1500); }
  function clicSiege(i) {
    if (!vu) return; const s = vu.sieges[i];
    if (!s) return Jeux.envoie('bt-siege', { siege: i, prendre: true });
    if (s.nom !== S.myName) return; if (vu.phase !== 'mises') return czToast('Tu pourras te lever à la fin de la manche.');
    if (!s.mise) return pose(i); Jeux.envoie('bt-miser', { siege: i, montant: 0 }); delete derniere[i];
  }
  const pose = i => { const v = mise.valeur(); if (!v) return czToast('Choisis d\'abord ta mise.'); derniere[i] = v; Jeux.envoie('bt-miser', { siege: i, montant: v }); };
  function miseTout() { const l = moiS().filter(([s]) => !s.mise); if (!l.length) return; if (mise.valeur() * l.length > S.balance) { if (mise.valeur() > S.balance) return czToast('Pas assez de jetons.'); return pose(l[0][1]); } l.forEach(([, i]) => pose(i)); }

  /* ---------- commandes au pouce ---------- */
  function phrase(e) {
    const a = moiS(e), moiTour = a.some(([, i]) => i === e.tour), s = e.sieges[e.tour];
    if (e.phase === 'mises') return e.total ? (a.some(([s]) => s.mise) ? 'Mise posée, la donne arrive' : 'La donne part bientôt, mise vite') : 'Les mises sont ouvertes';
    if (e.phase === 'donne') return 'Distribution'; if (e.phase === 'regard') return 'Le croupier regarde sa carte';
    if (e.phase === 'assurance') return a.some(([s]) => s.attend) ? 'Le croupier montre un As : assurance ?' : 'Assurance en cours'; if (e.phase === 'croupier') return 'Le croupier joue'; if (e.phase === 'paiement') return 'Paiement'; if (e.phase === 'finie') return 'Partie terminée';
    if (e.phase === 'joueurs' && moiTour && !e.pause) { const n = s.mains.length, m = s.mains[s.active], c = e.croupier.total; return `${n > 1 ? `Main ${s.active + 1} sur ${n} : tu as` : 'Tu as'} ${m ? texteTotal(m) : ''}, il montre ${c}`; }
    return s ? (moiTour ? 'C\'est noté' : `Au tour de ${esc(s.nom)}`) : 'Un instant';
  }
  function attente(e, a) { // pendant que les autres jouent : ce qui compte pour toi
    const m = a.flatMap(([s]) => s.mains); if (!m.length) return a.some(([s]) => s.mise) ? 'Mise posée' : 'Tu joues à la prochaine manche'; if (e.phase === 'paiement') return 'Prochaine manche dans un instant';
    return e.phase === 'donne' ? 'Bonne chance' : m.map(x => x.bj ? 'Blackjack' : x.total > 21 ? 'Sauté' : 'Tu as ' + texteTotal(x)).join(', ').replace(/, Tu as/g, ', ');
  }
  const bouton = (cl, act, ico, txt, touche, off, sous) => `<button type="button" class="tc-b ${cl}" data-act="${act}"${off ? ' disabled' : ''}>${ico ? Kit.icone(ico, 22) : ''}<span>${txt}${sous ? `<small>${sous}</small>` : ''}</span>${touche ? `<kbd>${touche}</kbd>` : ''}</button>`;
  function commandes(e) {
    const a = moiS(e), s = e.sieges[e.tour], aMoi = e.phase === 'joueurs' && !e.pause && s && s.nom === S.myName; let h = '', cl = '';
    if (aMoi) {
      const p = e.peut || {}, ok = S.balance >= p.cout; cl = 'quatre';
      h = bouton('clair', 'tirer', 'plus', 'Tirer', 'T') + bouton('grenat', 'rester', 'main-stop', 'Rester', 'R') + bouton('', 'doubler', 'deux', 'Doubler', 'D', !p.double || !ok) + bouton('', 'separer', 'partager-cartes', 'Séparer', 'S', !p.separe || !ok);
    } else if (e.phase === 'assurance' && a.some(([s]) => s.attend)) { const c = a.reduce((t, [s]) => t + (s.attend ? s.cout : 0), 0); cl = 'deux'; h = bouton('clair', 'assure', 'bouclier', 'S\'assurer', '', S.balance < c, `${fmtN(c)} jetons`) + bouton('', 'nonassure', '', 'Non merci'); }
    else if (!a.length) h = bouton('clair large', 'asseoir', 'inviter', e.sieges.some(s => !s) ? 'S\'asseoir à la table' : 'La table est complète', '', !e.sieges.some(s => !s));
    else if (e.phase === 'mises') { const reste = a.filter(([s]) => !s.mise), pose_ = a.reduce((t, [s]) => t + s.mise, 0); cl = 'mise'; h = bouton(auto ? 'on' : '', 'auto', 'auto', 'Auto', '', false) + (reste.length ? bouton('clair large', 'miser', '', `Miser <em>${fmtN(mise.valeur())}</em>${reste.length > 1 ? ' par siège' : ''}`, '↵') : bouton('large', 'reprendre', 'annuler', 'Reprendre ma mise', '', false, `${fmtN(pose_)} jetons`)); }
    else { cl = 'mise'; h = bouton(auto ? 'on' : '', 'auto', 'auto', 'Auto', '', false) + bouton('large attente', '', '', attente(e, a), '', true); }
    const c = q('.tc-cmd'); if (c._h !== h) { c._h = h; c.innerHTML = h; c.dataset.n = cl; } const t = q('.bt-phrase'); t.innerHTML = phrase(e); el.classList.toggle('a-moi', aMoi); el.classList.toggle('a-miser', e.phase === 'mises' && a.some(([s]) => !s.mise));
  }
  function agit(act) {
    if (!vu) return; const e = vu; if (act === 'miser') return miseTout(); if (act === 'asseoir') return Jeux.envoie('bt-siege', { siege: [3, 1, 5, 2, 4, 0, 6].find(i => !e.sieges[i]), prendre: true });
    if (act === 'reprendre') { auto = false; return moiS().forEach(([s, i]) => { if (s.mise) Jeux.envoie('bt-miser', { siege: i, montant: 0 }); }); }
    if (act === 'auto') { auto = !auto; czToast(auto ? 'Ta mise sera reposée à chaque manche.' : 'Mise automatique arrêtée.'); if (auto && e.phase === 'mises') miseTout(); return commandes(e); }
    if (act === 'assure' || act === 'nonassure') return Jeux.envoie('bt-assurance', { oui: act === 'assure' });
    if (envoye === e.d) return; envoye = e.d; q('.tc-cmd').querySelectorAll('button').forEach(b => { b.disabled = true; }); q('.tc-cmd')._h = ''; /* grisés à la main : la prochaine décision doit les redessiner, même identiques */ Jeux.envoie('bt-agir', { action: act, d: e.d }); setTimeout(() => { if (vu && vu.d === e.d) { envoye = 0; q('.tc-cmd')._h = ''; commandes(vu); } }, 1500); // refusé (solde) : on rend la main
  }

  /* ---------- le tapis suit l'état ---------- */
  const attenduCroupier = e => e.croupier.c.concat(e.croupier.cachee ? [null] : []);
  const carteDe = (zone, c) => c ? { zone, r: c[0], c: c[1] } : { zone };
  function totaux(e, seulement) {
    e.sieges.forEach((s, i) => { if (s) s.mains.forEach((m, k) => { if (!m.c.length || (seulement && !seulement(i))) return; const actif = e.phase === 'joueurs' && e.tour === i && s.active === k && !e.pause, et = m.issue ? (m.issue === 'push' ? 'egal' : m.issue === 'win' || m.issue === 'blackjack' ? 'gagne' : 'perd') : m.total > 21 ? 'perd' : m.bj ? 'fort' : actif ? 'actif' : ''; T.pastille(z(i, k), m.bj ? 'Blackjack' : m.total > 21 && s.nom === S.myName ? `Sauté ${m.total}` : texteTotal(m), et); }); });
  }
  const totalCroupier = c => { if (!c.length) return T.pastille('c', null); const x = calcul(c); T.pastille('c', c.length === 2 && x.total === 21 ? 'Blackjack' : texteTotal(x), x.total > 21 ? 'perd' : ''); };
  function poseTout(e) { // arrivée ou retour : tout de suite, sans animation
    T.vide(); e.sieges.forEach((s, i) => { if (!s) return; if (s.mise) T.fixeMise(z(i), s.mise); s.mains.forEach((m, k) => { T.fixe(z(i, k), m.c.map(c => ({ r: c[0], c: c[1] }))); T.fixeMise(z(i, k), m.mise); }); });
    T.fixe('c', attenduCroupier(e).map(c => c && { r: c[0], c: c[1] })); totaux(e); totalCroupier(e.croupier.c);
  }
  async function applique(e) {
    const avant = vu, g = e.geste || {}; vu = e; T.presse(enFile > 2 || document.hidden);
    if (!avant || avant.n > e.n) { poseTout(e); peintPlaques(e); equite(e); commandes(e); lumiere(e); return minuteur(e); }
    if (g.type === 'ramasse') { lumiere(e); minuteur(e); peintPlaques(e); equite(e); commandes(e); banniere(null); T.tas().forEach(n => T.fixeMise(n.replace(/\+$/, ''), 0)); await T.ramasse(); T.pastille('c', null); if (g.melange) { Sons.joue('melange', { v: .9 }); mot('Nouveau sabot mélangé'); } if (auto && e.phase === 'mises') setTimeout(remise, 500); }
    // mises
    if (e.phase === 'mises') { e.sieges.forEach((s, i) => { const v = s ? s.mise : 0, a = T.montant(z(i)); if (v === a) return; if (v > a) T.mise(z(i), v, { de: 'joueur' }); else if (!v) T.encaisse(z(i)); else T.fixeMise(z(i), v); }); peintPlaques(e); commandes(e); return minuteur(e); }
    if (g.type === 'donne') {
      peintPlaques(e); commandes(e); minuteur(e); equite(e); const l = [], dc = attenduCroupier(e); for (let k = 0; k < 2; k++) { e.sieges.forEach((s, i) => { if (s && s.mains[0]) l.push(Object.assign(carteDe(z(i), s.mains[0].c[k]), { quand: k ? () => totaux(e, j => j === i) : null })); }); l.push(Object.assign(carteDe('c', dc[k]), { quand: k ? null : () => totalCroupier(e.croupier.c) })); }
      e.sieges.forEach((s, i) => { if (s && s.mains[0] && T.montant(z(i)) !== s.mains[0].mise) T.fixeMise(z(i), s.mains[0].mise); }); await T.distribue(l, { pas: g.pas }); return;
    }
    if (GESTE[g.type] && e.sieges[g.siege] && e.sieges[g.siege].nom !== S.myName) bulle(g.siege, GESTE[g.type]);
    if (g.type === 'reste') Sons.joue('carte_pose', { v: .35 });
    if (g.type === 'separe') { const n = e.sieges[g.siege].mains.length; for (let k = n - 1; k > g.main + 1; k--) T.renomme(z(g.siege, k - 1), z(g.siege, k)); for (let k = 0; k < n; k++) T.pastille(z(g.siege, k), null); T.replace(); for (let k = 0; k < n; k++) if (k !== g.main && k !== g.main + 1) T.range(z(g.siege, k)); T.mise(z(g.siege, g.main + 1), e.sieges[g.siege].mains[g.main + 1].mise); await T.glisse(z(g.siege, g.main), 1, z(g.siege, g.main + 1)); }
    lumiere(e); peintPlaques(e); if (e.phase !== 'joueurs') { commandes(e); minuteur(e); } else if (e.pause) commandes(e);
    if (g.type === 'regarde') return T.regarde('c', 1);
    // jetons ajoutés (doubler) puis cartes nouvelles
    e.sieges.forEach((s, i) => { if (s) s.mains.forEach((m, k) => { if (T.montant(z(i, k)) < m.mise && e.phase !== 'paiement') T.mise(z(i, k), m.mise); }); });
    const neuves = []; e.sieges.forEach((s, i) => { if (s) s.mains.forEach((m, k) => { const n = T.cartes(z(i, k)).length; m.c.slice(n).forEach(c => neuves.push(Object.assign(carteDe(z(i, k), c), { travers: m.double && m.c.length === 3, quand: () => totaux(e, j => j === i) }))); }); });
    if (neuves.length) { if (e.phase === 'joueurs') minuteur(e); await T.distribue(neuves, { pas: 420, duree: 760 }); }
    if (g.type === 'croupier') {
      const c = e.croupier.c; if (T.cartes('c').length > 1) { await T.revele('c', 1, c[1][0], c[1][1]); } totalCroupier(c.slice(0, 2)); await TableCartes.attends(T.V && c.length > 2 ? 220 : 0);
      await T.distribue(c.slice(2).map((x, k) => Object.assign(carteDe('c', x), { quand: () => totalCroupier(c.slice(0, 3 + k)) })), { pas: 880, duree: 760 });
    }
    totaux(e); if (e.phase === 'joueurs') { commandes(e); minuteur(e); }
    if (g.type === 'paie') await paiement(e);
  }
  async function paiement(e) {
    const gagne = [], perd = []; e.sieges.forEach((s, i) => { if (s) s.mains.forEach((m, k) => { const n = z(i, k); if (m.issue === 'win' || m.issue === 'blackjack') gagne.push([n, m.gain - m.mise]); else if (m.issue === 'push') gagne.push([n, 0]); else if (m.issue) perd.push(n); }); });
    const moi = moiS(e).filter(([s]) => s.net !== null), net = moi.reduce((t, [s]) => t + s.net, 0), misee = moi.reduce((t, [s]) => t + s.mains.reduce((u, m) => u + m.mise, 0) + s.assurance, 0);
    if (moi.length) { banniere(net, misee, moi); if (net > 0) Sons.joue(net >= misee * 1.4 ? 'gain_moyen' : 'gain_petit', { delai: .1 }); else if (net < 0) Sons.joue('perte', { delai: .1, v: .8 }); }
    await Promise.all(perd.map(n => T.prend(n))); await Promise.all(gagne.map(([n, g]) => T.paie(n, g))); await TableCartes.attends(500); await Promise.all(gagne.map(([n]) => T.encaisse(n)));
    if (net > 0 && !Kit.calme()) { const p = plaques[moi[0][1]]; Kit.pieces(p, undefined, Math.min(14, 5 + Math.round(net / 50))); }
  }
  function banniere(net, misee, moi) {
    const b = q('.tc-resultat'); if (net === null || net === undefined) return b.classList.remove('on');
    const m = moi.flatMap(([s]) => s.mains), bj = m.some(x => x.issue === 'blackjack'), une = m.length === 1 ? NOM[m[0].issue] : net > 0 ? 'Gagné' : net < 0 ? 'Perdu' : 'Mise rendue';
    b.dataset.etat = net > 0 ? 'plus' : net < 0 ? 'moins' : 'nul'; b.innerHTML = `<small>${bj ? 'Blackjack' : une}</small><b>0</b>`; b.classList.add('on'); Kit.compte(b.lastChild, 0, net, net > 0 ? 800 : 300, { signe: true }); setTimeout(() => b.classList.remove('on'), 3100);
  }
  function mot(t) { const m = q('.bt-mot'); m.textContent = t; m.classList.add('on'); clearTimeout(mot.t); mot.t = setTimeout(() => m.classList.remove('on'), 2200); }
  const remise = () => { if (!auto || !vu || vu.phase !== 'mises') return; moiS().forEach(([s, i]) => { const v = derniere[i] || mise.valeur(); if (!s.mise && v <= S.balance) Jeux.envoie('bt-miser', { siege: i, montant: v }); }); };
  /* la suspension éclaire celui qui joue */
  function lumiere(e) {
    const l = q('.bt-lampe'), i = e.phase === 'joueurs' ? e.tour : -1, c = e.phase === 'croupier'; e.sieges.forEach((s, k) => T.halo(z(k), k === i && !e.pause)); l.classList.toggle('on', i >= 0 || c); if (i < 0 && !c) return;
    const P = PLAN[T.vue], p = c ? T.projette(0, 1.3) : T.projette((P.cercles[i][0] + P.mains[i][0]) / 2, (P.cercles[i][1] + P.mains[i][1]) / 2), k = T.el.querySelector('.tc-cam'); l.style.setProperty('--x', p.x + k.offsetLeft + 'px'); l.style.setProperty('--y', p.y + k.offsetTop + 'px'); const d = T.projette(0, 1.35); l.style.setProperty('--cx', d.x + k.offsetLeft + 'px'); l.style.setProperty('--cy', d.y + k.offsetTop + 'px');
  }
  function minuteur(e) {
    clearInterval(tic); const b = q('.bt-temps'), n = q('.bt-sec'), fin = performance.now() + e.reste; (e.sieges || []).forEach((s, i) => T.chrono(z(i), 0));
    if (!e.reste) { b.style.opacity = 0; n.textContent = ''; return; } if (e.phase === 'joueurs' && e.tour >= 0) T.chrono(z(e.tour), e.reste, e.total);
    b.style.opacity = 1; b.firstChild.getAnimations().forEach(a => a.cancel()); b.firstChild.animate([{ transform: `scaleX(${Math.min(1, e.reste / e.total)})` }, { transform: 'scaleX(0)' }], { duration: e.reste, fill: 'forwards' });
    const moiJoue = moiS(e).some(([s, i]) => i === e.tour || s.attend || (e.phase === 'mises' && !s.mise)); let d = -1; const f = () => { const s = Math.max(0, Math.ceil((fin - performance.now()) / 1000)); if (s === d) return; d = s; n.textContent = s ? s + ' s' : ''; if (moiJoue && s > 0 && s <= 5) Sons.joue('tic', { v: .5 }); if (!s) clearInterval(tic); }; f(); tic = setInterval(f, 200);
  }
  function equite(e) {
    q('.bt-histo').innerHTML = e.histo.length ? e.histo.map(h => `<span class="${h === 'saute' ? 'g' : h === 'BJ' ? 'p' : ''}">${h === 'saute' ? 'Sauté' : h === 'BJ' ? 'Blackjack' : h}</span>`).join('') : '<em>Aucune manche jouée pour le moment</em>';
    q('.bt-sabot').textContent = `Sabot n° ${e.sabot.n} : ${e.sabot.reste} cartes sur ${e.sabot.sur}`; q('.bt-hash').textContent = e.sabot.hash; q('.bt-vieux').innerHTML = e.vieux ? `<p>Sabot n° ${e.vieux.n}, terminé. Empreinte :</p><code>${e.vieux.hash}</code><p>Graine révélée :</p><code>${e.vieux.graine}</code>` : '';
  }
  function recois(e) { if (!T || S.view !== 'bt') return; enFile++; T.file(async () => { try { await applique(e); } finally { enFile--; } }); }
  function clavier(ev) {
    if (S.view !== 'bt' || ev.ctrlKey || ev.metaKey || ev.altKey || /INPUT|TEXTAREA|SELECT/.test((ev.target || {}).tagName || '')) return; const k = ev.key.toLowerCase(), act = { t: 'tirer', r: 'rester', d: 'doubler', s: 'separer', enter: 'miser' }[k]; if (!act || (k === 'enter' && (ev.target || {}).tagName === 'BUTTON')) return;
    const b = q(`.tc-cmd [data-act="${act}"]:not(:disabled)`); if (b) { ev.preventDefault(); b.click(); }
  }

  Jeux.monte('bt', {
    html: `
      <div class="cz-stage bt-scene"><div class="bt-table"></div><div class="bt-lampe" aria-hidden="true"></div><div class="bt-mot" role="status"></div><div class="tc-resultat" role="status"></div></div>
      <div class="cz-controls"><div class="cz-panel bt-mise"></div></div>
      <div class="cz-cta tc-barre"><div class="tc-info"><span class="bt-phrase" role="status">Installation de la table</span><span class="bt-sec"></span></div><div class="bt-temps"><i></i></div><div class="tc-rapide"></div><div class="tc-cmd"></div></div>
      <div class="cz-panel tc-carte"><h4>Dernières mains du croupier</h4><div class="bt-histo tc-histo"></div></div>
      <details class="tc-pli"><summary>${Kit.icone('regle', 20)}Règles du blackjack</summary><ul>
        <li><b>But :</b> s'approcher de 21 plus que le croupier, sans dépasser. Au-dessus de 21, c'est perdu tout de suite.</li>
        <li><b>Cartes :</b> Valet, Dame et Roi valent 10. L'As vaut 1 ou 11, au mieux pour toi : « 7 / 17 » veut dire les deux.</li>
        <li><b>Blackjack :</b> un As et une carte de 10 dès le départ, payé 3 pour 2.</li>
        <li><b>Croupier :</b> il tire jusqu'à 16 et reste dès 17.</li>
        <li><b>Doubler :</b> tu doubles la mise et tu reçois une seule carte.</li>
        <li><b>Séparer :</b> deux cartes de même valeur font deux mains, avec une mise chacune (quatre mains au plus). Un As séparé ne reçoit qu'une carte.</li>
        <li><b>Assurance :</b> si le croupier montre un As, la moitié de ta mise te protège, payée 2 pour 1 s'il a blackjack.</li>
        <li><b>Table :</b> sept sièges, 15 secondes par décision. Sans réponse, tu restes. Touche un siège libre pour jouer deux mains.</li></ul></details>
      <details class="tc-pli"><summary>${Kit.icone('bouclier', 20)}Tirage vérifiable</summary><div class="tc-preuve"><p class="bt-sabot"></p><p>L'ordre des 312 cartes est fixé avant la première donne. Voici son empreinte SHA-256 :</p><code class="bt-hash"></code><div class="bt-vieux"></div><p>Quand le sabot est terminé, sa graine est révélée : son SHA-256 doit redonner l'empreinte affichée avant.</p></div></details>
      <div class="rank-card card"><h4>Classement en direct <small class="rankMe"></small></h4><div class="rankList"></div></div>`,
    init(e) {
      el = e; const devant = (n, x, y, l) => [{ img: `${IMG}sabot-${n}.webp`, x, y, l }];
      T = TableCartes.cree(q('.bt-table'), { dos: 'bordeaux', jetons: n => { const s = vu && vu.sieges[+n.slice(1).split('.')[0]]; return s ? Skins.jetons(s.nom) : ''; }, montants: false, zones, mises: lieux, bascule: 1.05, vues: {
        v: { cadrageY: .46, ratio: 1.32, elevation: 62, focale: 60, cadre: 3.4, fond: IMG + 'table-v.webp', devant: devant('v', /*SV*/70.67, 0, 29.33/*SV*/), carte: .40, jeton: .25, sabot: [1.29, 2.22, 208], defausse: [-1.34, 2.10, -14], banque: [0, 2.35] },
        h: { ratio: .66, elevation: 55, focale: 60, cadre: 5.6, fond: IMG + 'table-h.webp', devant: devant('h', /*SH*/73.396, 0, 21.346/*SH*/), carte: .50, jeton: .29, sabot: [2.02, 2.07, 220], defausse: [-2.08, 1.92, -18], banque: [0, 2.05] } } });
      mise = Kit.mise(q('.bt-mise'), { id: 'btMise', defaut: 50, etiquette: 'Ta mise', onChange: () => { if (vu) { derniere = {}; commandes(vu); } } });
      TableCartes.rapide(q('.tc-rapide'), mise);
      plaquesInit(); q('.tc-cmd').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b && !b.disabled && b.dataset.act) agit(b.dataset.act); });
      let v = T.vue; new ResizeObserver(() => { if (T.vue !== v) v = T.vue; if (vu) { poseplaques(); lumiere(vu); } }).observe(q('.bt-table'));
      socket.on('bt-etat', recois); socket.on('connect', () => { if (S.view === 'bt') setTimeout(() => Jeux.envoie('bt-entrer'), 900); }); document.addEventListener('keydown', clavier);
      document.addEventListener('visibilitychange', () => { if (!document.hidden && S.view === 'bt' && vu) { vu = null; Jeux.envoie('bt-entrer'); } });
      q('.tc-cmd').innerHTML = '<button type="button" class="tc-b large attente" disabled><span>Un instant</span></button>';
    },
    ouvre() { vu = null; envoye = 0; T.mesure(); Jeux.envoie('bt-entrer'); },
    ferme() { clearInterval(tic); auto = false; Jeux.envoie('bt-sortir'); vu = null; T.vide(); banniere(null); },
    sync() { if (vu && S.balance !== solde) { solde = S.balance; if (!enFile) commandes(vu); } }
  });
})();
