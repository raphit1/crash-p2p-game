'use strict';
/* ============================================================
   ROULETTE (solo) — tu lances la bille quand tu veux.
   La roue et le tapis sont communs avec la roulette en direct : js/roulette-roue.js et js/roulette-tapis.js.
   Le serveur tire le numéro (rl-spin), l'annonce avec la durée du lancer, puis règle les mises une seconde après la chute.
   ============================================================ */
const Rl = { roue: null, tapis: null, mise: null, bruit: null, avant: { num: 0, v: 7, t0: Date.now() - 60000, D: 6000 }, minuteries: [] };
const rlPlus = (f, ms) => Rl.minuteries.push(setTimeout(f, ms));
const rlDit = (a, b) => { $('rlStatus').innerHTML = `<b>${a}</b><span>${b || ''}</span>`; };
const rlPlan = (p, grand) => { $('rlScene').dataset.plan = p; $('rlScene').classList.toggle('grand', !!grand); if (Rl.roue) Rl.roue.cadre(p === 'mises' ? 'bande' : 'plein'); };
function rlBuildTable() { // une seule fois : le tapis, la mise et les boutons
  Rl.tapis = RlTapis.cree($('rlTable'), {
    valeur: true, mise: rlPose, ouvert: () => !S.rlSpinning, refus: () => Sons.joue('refus', { v: .4 }),
    paie: () => { Sons.joue('jetons_pile', { v: .8 }); Kit.pieces($('rlTable').querySelector('.rt-dolly'), null, 9); }
  });
  Rl.mise = Kit.mise($('rlQuick'), { id: 'rlBetAmount', defaut: 10, etiquette: 'Valeur du jeton' }); Rl.bruit = RlOutils.sons(() => Rl.roue);
  const act = (id, ic, t, f) => `<button type="button" class="rr-act" id="${id}" data-son="" onclick="${f}()">${Kit.icone(ic)}${t}</button>`;
  $('rlActions').innerHTML = act('rlUndoBtn', 'annuler', 'Annuler', 'rlUndo') + act('rlClearBtn', 'effacer', 'Effacer', 'rlClear') + act('rlRepeatBtn', 'relancer', 'Rejouer', 'rlRepeat') + act('rlDoubleBtn', 'deux', 'Doubler', 'rlDouble') + '<button type="button" id="rlSpinBtn" class="cz-btn cz-btn--gold cz-btn--xl rr-go" onclick="rlSpin()"></button>';
  $('rlEquite').insertAdjacentHTML('afterbegin', Kit.icone('cadenas', 20));
  $('rlPaie').innerHTML = [['Plein', 36], ['Cheval', 18], ['Transversale', 12], ['Carré', 9], ['Sixain', 6], ['Douzaine, colonne', 3], ['Chance simple', 2]].map(([n, x]) => `<span>${n}</span><b>×${x}</b>`).join('') + '<p>Pose un jeton entre deux cases pour jouer un cheval ou un carré. Garde le doigt appuyé pour voir la loupe.</p>';
}
function rlPose(kind, sel) {
  if (S.rlSpinning) return; const amount = Rl.mise.valeur();
  if (!amount) return czToast('Choisis la valeur de ton jeton.'); if (amount > S.balance) { Sons.joue('refus', { v: .6 }); return czToast('Pas assez de jetons.'); }
  Sons.joue('jeton_pose', { v: .8 }); socket.emit('rl-bet', { roomCode: S.code, kind, sel, amount });
  S.rlBets = S.rlBets.concat({ kind, sel, amount }); rlRenderChips(true); // réponse immédiate, confirmée par le serveur
}
function rlRenderChips(local) { // jetons du tapis + boutons, d'après les mises connues du serveur
  if (!Rl.tapis) return; if (local === 'refus') { const m = Jeux.moi(); S.rlBets = m && m.rl ? m.rl.bets : []; } // mise refusée : on revient aux jetons connus du serveur
  const agg = new Map(); S.rlBets.forEach(b => { const k = b.kind + ':' + b.sel; agg.set(k, [b.kind, b.sel, (agg.has(k) ? agg.get(k)[2] : 0) + b.amount]); });
  if (!S.rlRegle) Rl.tapis.jetons([{ id: 'moi', nom: S.myName || 'Toi', c: 0, moi: true, valeur: true, base: 100, mises: [...agg.values()] }]);
  const total = S.rlBets.reduce((a, b) => a + b.amount, 0), t = !!S.rlSpinning, go = $('rlSpinBtn');
  $('rlUndoBtn').disabled = $('rlClearBtn').disabled = $('rlDoubleBtn').disabled = t || !total; $('rlRepeatBtn').disabled = t || !S.rlLast; go.disabled = t || !total;
  go.innerHTML = `<span>${t ? 'La bille tourne' : 'Lancer la bille'}</span><small>${total ? RlOutils.nf(total) + (t ? ' en jeu' : ' misés') : 'Pose un jeton'}</small>`;
  document.querySelector('#rl-screen .rr-cta').classList.toggle('repli', t); $('rlScene').classList.toggle('su', S.rlHist.length > 2 || total > 0); if (!local) S.rlBusy = false;
}
function rlHistPush(num) {
  S.rlHist.unshift(num); S.rlHist.length = Math.min(S.rlHist.length, 60); if (!Rl.tapis) return;
  RlOutils.historique($('rlHist'), S.rlHist, true); $('rlStats').innerHTML = RlOutils.stats(S.rlHist);
}
function rlInit() { // à chaque ouverture de l'écran
  if (!Rl.tapis) rlBuildTable();
  if (!Rl.roue) { Rl.roue = RlRoue.cree($('rlScene'), { son: (t, o) => Rl.bruit.evt(t, o), gros: 1.5, teinte: [.31, 1.05, 1.46], expo: .96 }); Rl.roue.marche(true); if (S.rlSpinning && Rl.tour) Rl.roue.lance(Rl.tour); else Rl.roue.repos(Rl.avant); }
  RlOutils.historique($('rlHist'), S.rlHist); $('rlStats').innerHTML = RlOutils.stats(S.rlHist); rlRenderChips(); if (!S.rlSpinning) socket.emit('rl-ouvre', { roomCode: S.code });
}
socket.on('rl-hash', d => { if (!S.rlSpinning) $('rlHash').textContent = d.hash; }); // empreinte du prochain tirage, affichée avant de miser
Bus.sur('vue', id => { if (id === 'rl' || !Rl.roue) return; Rl.bruit.arrete(200); Rl.roue.detruit(); Rl.roue = null; $('rlScene').classList.remove('rr-pret'); }); // on libère la carte graphique en sortant
socket.on('error-message', () => { if (S.view === 'rl') rlRenderChips('refus'); });
socket.on('game-session-ended', () => { Rl.minuteries.forEach(clearTimeout); Rl.minuteries = []; if (Rl.bruit) Rl.bruit.arrete(300); if (Rl.roue) Rl.roue.marche(false); });
function rlSpin() {
  if (S.rlSpinning) return; if (!S.rlBets.length) return czToast('Pose d\'abord un jeton sur le tapis.');
  $('rlSpinBtn').disabled = true; socket.emit('rl-spin', { roomCode: S.code });
}
const rlRien = () => S.rlSpinning || !S.rlBets.length;
const rlClear = () => { if (rlRien()) return; Sons.joue('jetons_ramasse', { v: .5 }); socket.emit('rl-clear', { roomCode: S.code }); };
const rlUndo = () => { if (rlRien()) return; Sons.joue('jetons_ramasse', { v: .45, vitesse: 1.25 }); socket.emit('rl-undo', { roomCode: S.code }); };
function rlEnvoie(l) { // pose toute une combinaison (nouvelle mise débitée par le serveur)
  if (l.reduce((a, b) => a + b.amount, 0) > S.balance) { Sons.joue('refus', { v: .6 }); return czToast('Pas assez de jetons.'); }
  Sons.joue('jetons_pile', { v: .6 }); l.forEach(b => socket.emit('rl-bet', { roomCode: S.code, kind: b.kind, sel: b.sel, amount: b.amount }));
}
const rlRepeat = () => { if (!S.rlSpinning && S.rlLast) rlEnvoie(S.rlLast); };
const rlDouble = () => { if (!rlRien()) rlEnvoie(S.rlBets.slice()); };
// 1) le serveur lance le tour : numéro (la bille ne le montre qu'à la fin), durée 3-6 s, empreinte publique
socket.on('rl-spin-start', d => {
  Rl.minuteries.forEach(clearTimeout); Rl.minuteries = []; S.rlSpinning = true; S.rlRegle = false; if (!Rl.tapis) return;
  Rl.tour = { num: d.number, v: Math.floor(Math.random() * 1e6), t0: Date.now(), D: d.duration, libre: true };
  if (Rl.roue) Rl.roue.lance(Rl.tour); rlPlan('lance', true); Rl.tapis.ferme(true); Rl.tapis.gagnant(null); $('rlRes').classList.remove('vu'); rlDit('La bille est lancée', 'Rien ne va plus'); rlRenderChips();
  RlOutils.annonce($('rlAnnonce'), 'Rien ne va plus', ''); Sons.joue('whoosh_leger', { v: .45 });
  $('rlHash').textContent = d.publicHash; $('rlProof').textContent = 'Le numéro est déjà fixé. La graine sera révélée après le tirage.';
  rlPlus(() => { Rl.avant = Rl.tour; rlPlan('gagne', true); RlOutils.numero($('rlRes'), d.number, ''); rlDit('', ''); Rl.tapis.gagnant(d.number); }, d.duration + 120);
  rlPlus(() => rlFin(), d.duration + 6000); // filet de sécurité si la réponse du serveur n'arrive pas
});
function rlFin() { S.rlSpinning = false; S.rlRegle = false; if (!Rl.tapis) return; Rl.tapis.ferme(false); rlRenderChips(); }
// 2) le serveur règle le tour une seconde après : jetons ratissés, gains poussés vers toi
socket.on('rl-result', d => {
  Rl.minuteries.forEach(clearTimeout); Rl.minuteries = []; S.rlLast = (d.betsSnapshot || []).map(b => ({ kind: b.kind, sel: b.sel, amount: b.amount })); if (!S.rlLast.length) S.rlLast = null;
  S.rlBets = []; const net = d.winnings - d.stake; if (!Rl.tapis) { S.rlHist.unshift(d.number); S.rlSpinning = false; return; }
  rlHistPush(d.number); rlPlan('gagne', true); RlOutils.numero($('rlRes'), d.number, net > 0 ? '+' + RlOutils.nf(net) + Kit.icone('jeton') : net === 0 ? 'Mise récupérée' : 'Perdu ' + RlOutils.nf(-net), net > 0 ? 'plus' : net < 0 ? 'moins' : '');
  $('rlProof').innerHTML = `Le <b>${d.number}</b> vient de HMAC-SHA256(graine, « roulette »).<br>Graine révélée : <code>${esc(d.seed)}</code>${d.nextHash ? `<br>Son empreinte était : <code>${esc(d.publicHash)}</code>` : ''}`; if (d.nextHash) $('rlHash').textContent = d.nextHash;
  if (S.view === 'rl') { Rl.bruit.gain(d.stake, d.winnings); Sons.joue('jetons_ramasse', { v: .5, delai: .45 }); }
  Rl.tapis.regle(d.number); rlFin();
  rlPlus(() => $('rlScene').classList.remove('grand'), 700);
  rlPlus(() => { rlPlan('mises', false); $('rlRes').classList.remove('vu'); rlDit('À toi de jouer', 'Pose tes jetons ou rejoue les mêmes'); Rl.tapis.gagnant(null); }, 3300);
});

/* ============================================================
   BLACKJACK — seul face au croupier. Les règles vivent côté serveur (blackjack.js) ; ici on compare l'état reçu
   avec ce qui est déjà sur le tapis (js/table-cartes.js) et on anime la différence : cartes, jetons, totaux, boutons.
   ============================================================ */
let bjT = null, bjM = null, bjVu = null, bjAttente = 0, bjMisee = 0, bjDit = '', bjDonne = false; // table, contrôle de mise, dernier état affiché, états en file, mise posée sur le tapis, message de résultat, donne demandée et pas encore montrée
// Le serveur règle un blackjack servi dès la donne : le solde attend que les cartes soient retournées, sinon il annonce le résultat avant elles.
let bjTient = false;
const bjLache = () => { if (!bjTient) return; bjTient = false; if (window.soldeVers) soldeVers(S.balance); };
Bus.sur('vue', v => { if (v !== 'bj') bjLache(); });
const bjQ = s => $('bj-screen').querySelector(s), bjJ = i => 'j' + i;
const bjTexte = h => h.bj ? 'Blackjack' : h.soft && h.total < 21 ? `${h.total - 10} / ${h.total}` : String(h.total);
const bjCarte = (zone, c) => c ? { zone, r: c.r, c: c.s } : { zone };
const bjScore = c => { let t = 0, a = 0; c.forEach(x => { t += x.r === 0 ? 11 : Math.min(x.r + 1, 10); if (!x.r) a++; }); while (t > 21 && a) { t -= 10; a--; } return { total: t, soft: a > 0, bj: c.length === 2 && t === 21 }; };
const bjNb = () => bjVu ? Math.max(1, bjVu.hands.length) : 1;
// place des mains : une seule au centre, ou jusqu'à quatre côte à côte après séparation
function bjZone(nom, vue) {
  const h = vue === 'h'; if (nom === 'c') return { x: 0, y: h ? 1.355 : 1.35, taille: h ? .86 : .98, pas: [.54, 0], serre: 4, total: [-1.5, 0] };
  const i = +nom.slice(1), n = bjNb(), k = Math.min(bjT ? bjT.cartes(nom).length : 2, 5); if (n === 1) return { x: 0, y: h ? -.36 : -.34, taille: 1.08, pas: [.36, .02], eventail: 2.2, serre: 5, total: [-(1.02 + .36 * (Math.max(2, k) - 1) / 2), 0] };
  const e = [0, 0, h ? 1.15 : 1.12, h ? 1.02 : .84, h ? .94 : .62][n]; return { x: (i - (n - 1) / 2) * e, y: h ? -.36 : -.34, taille: [0, 0, h ? 1 : .86, h ? .9 : .66, h ? .8 : .54][n], pas: [.34, .02], eventail: 1.5, serre: 3, niveau: i, total: [0, n > 2 && !h ? 1.02 : .96] };
}
function bjLieu(nom, vue) { const i = +nom.slice(1), n = bjNb(), e = [0, 0, .72, .58, .5][n]; return { x: n > 1 ? (i - (n - 1) / 2) * e : 0, y: -1.06, rayon: .25, depart: [0, -2.1], cote: n > 2 ? .9 : 1 }; }
function bjInit() {
  if (!S.bjInited) {
    S.bjInited = true;
    const suite = window.soldeVers; if (suite) window.soldeVers = v => { if (!bjTient || S.view !== 'bj') suite(v); };
    bjT = TableCartes.cree(bjQ('.bj-table'), { dos: 'bordeaux', zones: bjZone, mises: bjLieu, vues: {
      v: { cadrageY: .5, ratio: 1.25, elevation: 62, focale: 60, cadre: 3, fond: '/img/bj/table-v.webp', devant: [{ img: '/img/bj/sabot-v.webp', x: /*SV*/70.628, y: 0, l: 29.372/*SV*/ }], carte: .56, jeton: .29, sabot: [1.22, 2.04, 208], defausse: [-1.24, 1.86, -14], banque: [0, 2.08] },
      h: { ratio: .70, elevation: 55, focale: 60, cadre: 4.6, fond: '/img/bj/table-h.webp', devant: [{ img: '/img/bj/sabot-h.webp', x: /*SH*/71.839, y: 0, l: 25.69/*SH*/ }], carte: .62, jeton: .31, sabot: [1.71, 1.85, 220], defausse: [-1.70, 1.68, -18], banque: [0, 1.75] } } });
    bjM = Kit.mise(bjQ('.bj-mise'), { id: 'bjBetAmount', defaut: 50, etiquette: 'Ta mise', onChange: () => bjCommandes(bjVu) });
    TableCartes.rapide(bjQ('.tc-rapide'), bjM);
    bjQ('.tc-cmd').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) ({ donne: bjDeal, tirer: bjHit, rester: bjStand, doubler: bjDouble, separer: bjSplit, assure: () => bjInsurance(true), non: () => bjInsurance(false) })[b.dataset.act](); });
    document.addEventListener('keydown', e => {
      if (S.view !== 'bj' || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT|BUTTON/.test((e.target || {}).tagName || '')) return;
      const b = bjQ(`.tc-cmd [data-act="${{ t: 'tirer', r: 'rester', d: 'doubler', s: 'separer', enter: 'donne' }[e.key.toLowerCase()]}"]:not(:disabled)`); if (b) { e.preventDefault(); b.click(); }
    });
  }
  bjT.mesure(); bjVu = null; bjT.vide(); bjPose(S.meBj && S.meBj.phase !== 'idle' ? S.meBj : null);
  socket.emit('bj-ouvre', { roomCode: S.code });
}
function bjPose(st) { // arrivée ou page rechargée en pleine main : tout est posé d'un coup
  bjVu = st; bjT.vide(); if (st) { st.hands.forEach((h, i) => { bjT.fixe(bjJ(i), h.cards.map(c => ({ r: c.r, c: c.s }))); bjT.fixeMise(bjJ(i), h.bet); }); bjT.fixe('c', st.dealer.cards.map(c => ({ r: c.r, c: c.s })).concat(st.dealer.hidden ? [null] : [])); bjTotaux(st); bjCroupier(st.dealer.cards); } bjCommandes(st);
}
function bjSync(state) { if (S.view !== 'bj' || !bjT) return; if (!bjVu && !bjAttente && !S.bjBusy && state && state.phase !== 'idle') bjPose(state); else if (!bjAttente && !S.bjBusy) bjCommandes(bjVu); }
function bjBusyOn() { S.bjBusy = true; bjCommandes(bjVu); clearTimeout(S.bjBusyT); S.bjBusyT = setTimeout(() => { S.bjBusy = bjDonne = false; if (!bjAttente) bjLache(); bjCommandes(bjVu); }, 6000); }
function bjPaint() { if (!bjT) return; S.bjBusy = bjDonne = false; bjLache(); if (!bjVu && bjMisee) { bjT.fixeMise(bjJ(0), 0); bjMisee = 0; } bjCommandes(bjVu); } // appelé quand le serveur a refusé une action
function bjTotaux(st, seul) {
  st.hands.forEach((h, i) => { if (seul !== undefined && seul !== i) return; const o = h.outcome, act = st.phase === 'player' && st.active === i; bjT.pastille(bjJ(i), h.total > 21 ? `Sauté, ${h.total}` : bjTexte(h), o ? (o === 'push' ? 'egal' : o === 'win' || o === 'blackjack' ? 'gagne' : 'perd') : h.total > 21 ? 'perd' : h.bj ? 'fort' : act ? 'actif' : ''); if (st.hands.length > 1) bjT.halo(bjJ(i), act); });
}
const bjCroupier = c => { if (!c.length) return bjT.pastille('c', null); const x = bjScore(c); bjT.pastille('c', x.total > 21 ? `Sauté, ${x.total}` : bjTexte(x), x.total > 21 ? 'perd' : ''); };
function bjCommandes(st) {
  if (!bjM) return; const ph = st ? st.phase : 'idle', occ = S.bjBusy || bjDonne || (bjAttente > 0 && ph !== 'idle'), b = (cl, act, ico, txt, k, off, sous) => `<button type="button" class="tc-b ${cl}" data-act="${act}"${off ? ' disabled' : ''}>${ico ? Kit.icone(ico, 22) : ''}<span>${txt}${sous ? `<small>${sous}</small>` : ''}</span>${k ? `<kbd>${k}</kbd>` : ''}</button>`;
  let h, n = '', t; const m = st && st.hands[st.active];
  if (ph === 'player' && m) { n = 'quatre'; h = b('clair', 'tirer', 'plus', 'Tirer', 'T', occ) + b('grenat', 'rester', 'main-stop', 'Rester', 'R', occ) + b('', 'doubler', 'deux', 'Doubler', 'D', occ || !st.can.double) + b('', 'separer', 'partager-cartes', 'Séparer', 'S', occ || !st.can.split); t = `${st.hands.length > 1 ? `Main ${st.active + 1} sur ${st.hands.length} : tu as` : 'Tu as'} ${bjTexte(m)}, il montre ${st.dealer.total}`; }
  else if (ph === 'insurance') { n = 'deux'; h = b('clair', 'assure', 'bouclier', 'S\'assurer', '', occ || S.balance < st.insuranceOffer, `${fmtN(st.insuranceOffer)} jetons`) + b('', 'non', '', 'Non merci', '', occ); t = 'Le croupier montre un As : assurance ?'; }
  else { h = b('clair large', 'donne', 'cartes', `Distribuer <em>${fmtN(bjM.valeur())}</em>`, '↵', occ); t = occ ? 'Distribution' : bjDit || 'Choisis ta mise et lance la donne'; }
  const c = bjQ('.tc-cmd'); if (c._h !== h) { c._h = h; c.innerHTML = h; c.dataset.n = n; } if (!(occ && ph !== 'idle')) bjQ('.bj-phrase').textContent = t; bjM.actif(ph === 'idle'); $('bj-screen').classList.toggle('a-miser', ph === 'idle' && !occ);
}
// met les états du serveur à la suite : chaque animation se termine avant la suivante
function bjFile(st, res) { bjAttente++; bjT.presse(document.hidden || S.view !== 'bj'); bjT.file(async () => { try { bjDonne = false; await bjJoue(st, res); } finally { bjAttente--; if (!bjAttente) bjLache(); bjCommandes(bjVu); } }); }
async function bjJoue(st, res) {
  const T = bjT, avant = bjVu, neuf = !T.cartes('c').length, d = st.dealer; bjVu = st;
  if (neuf) { // la donne : toi, le croupier, toi, le croupier (cachée)
    const p = st.hands[0].cards; if (T.montant(bjJ(0)) !== st.hands[0].bet) T.fixeMise(bjJ(0), st.hands[0].bet); bjMisee = 0;
    const j = { cards: p.slice(0, 2), outcome: null }, s = bjScore(j.cards); await T.distribue([bjCarte(bjJ(0), p[0]), Object.assign(bjCarte('c', d.cards[0]), { quand: () => bjCroupier(d.cards.slice(0, 1)) }), Object.assign(bjCarte(bjJ(0), p[1]), { quand: () => T.pastille(bjJ(0), bjTexte(s), s.bj ? 'fort' : 'actif') }), bjCarte('c')], { pas: 330 });
    if (st.phase === 'player' && bjScore([d.cards[0]]).total >= 10) T.regarde('c', 1); // il vérifie qu'il n'a pas blackjack
  } else if (avant && st.hands.length > avant.hands.length) { // séparation : la 2e carte glisse vers une nouvelle main
    const a = avant.active; for (let k = st.hands.length - 1; k > a + 1; k--) T.renomme(bjJ(k - 1), bjJ(k)); st.hands.forEach((h, k) => T.pastille(bjJ(k), null)); T.replace(); st.hands.forEach((h, k) => { if (k !== a && k !== a + 1) T.range(bjJ(k)); }); T.mise(bjJ(a + 1), st.hands[a + 1].bet); await T.glisse(bjJ(a), 1, bjJ(a + 1));
  }
  st.hands.forEach((h, i) => { if (T.montant(bjJ(i)) < h.bet) T.mise(bjJ(i), h.bet); });
  const l = []; st.hands.forEach((h, i) => h.cards.slice(T.cartes(bjJ(i)).length).forEach(c => l.push(Object.assign(bjCarte(bjJ(i), c), { travers: h.doubled && h.cards.length === 3, quand: () => { T.replace(); bjTotaux(res ? Object.assign({}, st, { hands: st.hands.map(x => Object.assign({}, x, { outcome: null })) }) : st, i); } }))));
  if (l.length) await T.distribue(l, { pas: 400, duree: 740 });
  if (!d.hidden && T.cartes('c')[1] === null) { // il retourne sa carte puis tire
    await T.revele('c', 1, d.cards[1].r, d.cards[1].s); bjCroupier(d.cards.slice(0, 2));
    if (d.cards.length > 2) { await TableCartes.attends(200); await T.distribue(d.cards.slice(2).map((c, k) => Object.assign(bjCarte('c', c), { quand: () => bjCroupier(d.cards.slice(0, 3 + k)) })), { pas: 760, duree: 740 }); }
  }
  bjTotaux(st); if (res) await bjFin(st, res);
}
async function bjFin(st, res) {
  bjLache();
  const T = bjT, b = bjQ('.tc-resultat'), net = res.net, o = res.outcomes; st.hands.forEach((h, i) => T.halo(bjJ(i), false));
  b.dataset.etat = net > 0 ? 'plus' : net < 0 ? 'moins' : 'nul'; b.innerHTML = `<small>${o.includes('blackjack') ? 'Blackjack' : net > 0 ? 'Gagné' : net === 0 ? 'Mise rendue' : o.every(x => x === 'bust') ? 'Sauté' : 'Perdu'}</small><b>0</b>`; b.classList.add('on'); Kit.compte(b.lastChild, 0, net, net > 0 ? 800 : 300, { signe: true }); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('on'), 2300);
  if (net > 0) Sons.joue(net >= res.committed * 1.4 ? 'gain_moyen' : 'gain_petit'); else if (net < 0) Sons.joue('perte', { v: .8 });
  bjDit = String(res.message || '').replace(/[^\p{L}\p{N}\p{P}\p{Z}+−-]/gu, '').replace(/^[^—]*— /, '').replace(/^./, c => c.toUpperCase()); bjHistPush(net, o); bjCommandes(st);
  const g = st.hands.map((h, i) => [bjJ(i), h]), gagne = g.filter(([, h]) => h.outcome === 'win' || h.outcome === 'blackjack' || h.outcome === 'push');
  await Promise.all(g.filter(x => !gagne.includes(x)).map(([n]) => T.prend(n))); await Promise.all(gagne.map(([n, h]) => T.paie(n, h.outcome === 'push' ? 0 : g.length === 1 ? Math.round(res.winnings - h.bet - (res.insurance.win || 0)) : Math.floor(h.bet * (h.outcome === 'blackjack' ? 1.5 : 1)))));
  if (gagne.length) { await TableCartes.attends(420); await Promise.all(gagne.map(([n]) => T.encaisse(n))); if (net > 0) Kit.pieces(bjQ('.tc-resultat'), undefined, Math.min(14, 5 + Math.round(net / 50))); }
}
function bjHistPush(net, o) {
  S.bjHist.unshift([net > 0 ? 'g' : net < 0 ? '' : 'n', o.includes('blackjack') ? 'Blackjack' : net > 0 ? '+' + fmtN(net) : net === 0 ? 'Égalité' : '−' + fmtN(-net)]); S.bjHist.length = Math.min(S.bjHist.length, 10);
  $('bjHist').innerHTML = S.bjHist.map(([c, t]) => `<span class="${c}">${t}</span>`).join('');
}
function bjDeal() {
  const m = bjM.valeur(); if (S.bjBusy || bjDonne) return; if (!m) return czToast('Choisis d\'abord ta mise.'); if (m > S.balance) return czToast('Pas assez de jetons.');
  if (window.soldeVers) soldeVers(S.balance - m); bjTient = true; // la mise part tout de suite, le reste attendra les cartes
  bjDonne = true; bjBusyOn(); bjQ('.tc-resultat').classList.remove('on'); $('bjSeed').textContent = 'révélée à la fin de la main'; bjDit = ''; const plein = bjT.cartes('c').length; bjMisee = m;
  bjT.file(async () => { bjVu = null; if (plein) { bjT.tas().forEach(n => bjT.fixeMise(n.replace('+', ''), 0)); bjT.ramasse(); await TableCartes.attends(Kit.calme() ? 0 : 330); } if (bjMisee) await bjT.mise(bjJ(0), m); });
  socket.emit('bj-deal', { roomCode: S.code, amount: m });
}
const bjAct = ev => () => { if (!S.bjBusy && !bjAttente) { bjTient = true; bjBusyOn(); if (ev === 'bj-stand') Sons.joue('carte_pose', { v: .4 }); socket.emit(ev, { roomCode: S.code }); } };
const bjHit = bjAct('bj-hit'), bjStand = bjAct('bj-stand'), bjDouble = bjAct('bj-double'), bjSplit = bjAct('bj-split');
const bjInsurance = take => { if (!S.bjBusy && !bjAttente) { bjTient = true; bjBusyOn(); socket.emit('bj-insurance', { roomCode: S.code, take }); } };
socket.on('bj-hash', d => { $('bjSuite').textContent = d.hash; }); // empreinte de la prochaine main, affichée avant de miser
const bjPreuve = d => { if (d.nextHash) $('bjSuite').textContent = d.nextHash; if (d.hash) { $('bjHash').textContent = d.hash; $('bjSeed').textContent = 'révélée à la fin de la main'; } if (d.seed) $('bjSeed').textContent = d.seed; };
socket.on('bj-state', d => { S.bjBusy = false; bjPreuve(d); if (bjT && S.view === 'bj' && d.state) bjFile(d.state); });
socket.on('bj-result', d => { S.bjBusy = false; bjPreuve(d); if (bjT && S.view === 'bj' && d.state) bjFile(d.state, d); });

// Affichage seulement : ramène la scène du jeu à l'écran (utile sur téléphone quand on était descendu sur la mise ou le tapis).
function czcReveal(sel) {
  const el = document.querySelector(sel); if (!el) return;
  el.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
