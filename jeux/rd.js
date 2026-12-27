'use strict';
/* =====================================================================
   ROULETTE EN DIRECT — une seule roue et une seule bille pour toute la room
   Boucle : mises (18 s) → lancer (8,6 s) → résultat (5,4 s) → mises…
   - ne tourne que s'il y a quelqu'un à la table (ou des mises à régler) ;
   - tout est horodaté par le serveur : un joueur qui arrive en cours de route voit la même scène que les autres ;
   - équité : l'empreinte de la graine est publiée AVANT l'ouverture des mises, la graine après le tirage.
   ===================================================================== */
const D = { mises: 18000, lancer: 8600, resultat: 5400, mini: 2200 }; // mini : durée minimale des mises quand tout le monde est prêt
const HIST = 60, PLACES = 160; // tirages gardés en mémoire ; emplacements différents par joueur et par tour

module.exports = ctx => {
  const { G, io } = ctx, T = new Map(); // code de la room → table

  const salle = t => ctx.salle(t.room, 'rd');
  const dire = (t, ev, o) => io.to(salle(t)).emit(ev, Object.assign({ t: Date.now() }, o));
  const total = f => f.mises.reduce((a, b) => a + b.m, 0);
  const engage = t => { t.n++; t.graine = ctx.alea.graine(); t.hash = ctx.alea.hash(t.graine); }; // on s'engage sur le prochain tirage

  function table(room) {
    let t = T.get(room.code);
    if (!t) { t = { room, phase: 'repos', debut: 0, fin: 0, n: 0, la: new Map(), j: new Map(), hist: [], avant: { num: 0, v: 0, t: Date.now() - 60000 }, lance: null, der: null, minuterie: null, envoi: null }; T.set(room.code, t); }
    return t;
  }
  function fiche(t, p) { // la fiche d'un joueur à cette table (mises, couleur, « prêt », relance automatique)
    let f = t.j.get(p.account);
    if (!f) { const prises = new Set([...t.j.values()].map(x => x.c)); let c = 0; while (prises.has(c)) c++; f = { p, c, mises: [], pile: [], ligne: null, pret: false, auto: false, der: null, gain: null }; t.j.set(p.account, f); }
    f.p = p; return f;
  }
  const vueJoueur = (t, cle, f) => ({ nom: f.p.name, c: f.c, la: t.la.has(cle) ? 1 : 0, pret: f.pret ? 1 : 0, auto: f.auto ? 1 : 0, total: total(f), mises: f.mises.map(b => [b.k, b.s, b.m]), der: f.der ? f.der.reduce((a, b) => a + b.m, 0) : 0 });
  const joueurs = t => [...t.j].filter(([cle, f]) => t.la.has(cle) || f.mises.length).map(([cle, f]) => vueJoueur(t, cle, f));
  function tapis(t) { if (!t.envoi) t.envoi = setTimeout(() => { t.envoi = null; dire(t, 'rd-tapis', { n: t.n, joueurs: joueurs(t) }); }, 40); } // regroupé : au plus 25 envois par seconde
  const etat = t => ({ t: Date.now(), phase: t.phase, n: t.n, fin: t.fin, debut: t.debut, hash: t.hash, avant: t.avant, lance: t.lance, hist: t.hist.slice(0, HIST), joueurs: joueurs(t), der: t.der });

  function minuteur(t, ms, f) { clearTimeout(t.minuterie); t.minuterie = setTimeout(() => { t.minuterie = null; try { f(); } catch (e) { console.error('jeux/rd :', e); } }, ms); }
  function repos(t) { clearTimeout(t.minuterie); t.minuterie = null; t.phase = 'repos'; t.lance = null; }

  /* ---------- Les trois temps d'une manche ---------- */
  function ouvre(t) {
    if (!ctx.jouable(t.room) || !t.la.size) return repos(t);
    engage(t); t.phase = 'mises'; t.debut = Date.now(); t.fin = t.debut + D.mises; t.lance = null;
    for (const [cle, f] of t.j) {
      f.mises = []; f.pile = []; f.ligne = null; f.pret = false;
      if (!t.la.has(cle)) { f.auto = false; if (!f.der) t.j.delete(cle); }
    }
    dire(t, 'rd-ouvre', { n: t.n, fin: t.fin, debut: t.debut, hash: t.hash, avant: t.avant });
    for (const [cle, f] of t.j) if (f.auto && t.la.has(cle)) { if (rejoue(t, f)) f.pret = true; else { f.auto = false; io.to(f.p.id).emit('rd-info', { msg: 'Pas assez de jetons : la relance automatique est arrêtée.' }); } }
    tapis(t); ctx.diffuse(t.room);
    minuteur(t, D.mises, () => ferme(t)); siPrets(t);
  }
  function siPrets(t) { // tout le monde est prêt : on n'attend pas la fin du compte à rebours
    if (t.phase !== 'mises' || !t.la.size) return;
    if (![...t.la.keys()].every(cle => { const f = t.j.get(cle); return f && f.pret; })) return;
    const fin = Math.max(Date.now() + 350, t.debut + D.mini); if (fin >= t.fin) return;
    t.fin = fin; dire(t, 'rd-presse', { fin }); minuteur(t, fin - Date.now(), () => ferme(t));
  }
  function ferme(t) { // « Rien ne va plus » : le numéro sort de la graine engagée avant l'ouverture
    if (!ctx.jouable(t.room)) return repos(t);
    if (!t.la.size && ![...t.j.values()].some(f => f.mises.length)) return repos(t);
    const num = Math.floor(ctx.alea.u(t.graine, 'roulette:' + t.n) * 37), maintenant = Date.now();
    t.phase = 'lancer'; t.debut = maintenant; t.fin = maintenant + D.lancer; t.lance = { num, v: ctx.alea.entier(1e6), t0: maintenant };
    for (const f of t.j.values()) if (f.mises.length) { const m = total(f); f.p.balance += m; f.ligne = ctx.engage(t.room, f.p, 'rd', m); } // la mise était déjà débitée jeton par jeton : on ouvre juste sa ligne dans les paris en direct
    dire(t, 'rd-lance', { n: t.n, fin: t.fin, lance: t.lance, joueurs: joueurs(t) }); ctx.diffuse(t.room);
    minuteur(t, D.lancer, () => resultat(t));
  }
  const gainDe = (f, num) => f.mises.reduce((a, b) => a + (G.rlWin(b.k, num, b.s) ? b.m * G.RL_BETS[b.k] : 0), 0);
  function solde(t, f, num) { // règle les mises d'un joueur sur le numéro tiré
    const mise = total(f), gain = gainDe(f, num); if (!mise) return null;
    ctx.regle(t.room, f.p, f.ligne, { mise, gain }); f.der = f.mises.map(b => ({ k: b.k, s: b.s, m: b.m })); f.mises = []; f.pile = []; f.ligne = null; f.pret = false;
    return { nom: f.p.name, c: f.c, mise, gain };
  }
  function resultat(t) {
    const { num } = t.lance; t.phase = 'resultat'; t.debut = Date.now(); t.fin = t.debut + D.resultat;
    const gains = []; for (const f of t.j.values()) { const g = solde(t, f, num); if (g) gains.push(g); }
    gains.sort((a, b) => (b.gain - b.mise) - (a.gain - a.mise));
    t.avant = { num, v: t.lance.v, t: t.lance.t0 }; t.hist.unshift(num); if (t.hist.length > HIST) t.hist.length = HIST;
    t.der = { n: t.n, num, gains, graine: t.graine, hash: t.hash };
    dire(t, 'rd-resultat', Object.assign({ fin: t.fin, avant: t.avant, joueurs: joueurs(t) }, t.der)); ctx.diffuse(t.room);
    minuteur(t, D.resultat, () => ouvre(t));
  }

  /* ---------- Poser et reprendre des jetons ---------- */
  function pose(t, f, k, s, m) { // m a déjà été vérifié ; débit immédiat
    f.p.balance -= m; f.pile.push([k, s, m]); if (f.pile.length > 400) f.pile.shift();
    const b = f.mises.find(x => x.k === k && x.s === s); if (b) b.m += m; else f.mises.push({ k, s, m });
  }
  function vide(f) { f.p.balance += total(f); f.mises = []; f.pile = []; }
  function rejoue(t, f) { const m = f.der ? f.der.reduce((a, b) => a + b.m, 0) : 0; if (!m || m > f.p.balance) return false; f.der.forEach(b => pose(t, f, b.k, b.s, b.m)); return true; }

  function quitte(t, cle) {
    if (!t.la.delete(cle)) return;
    const f = t.j.get(cle); if (f) { f.auto = false; f.pret = false; }
    if (t.phase === 'mises') { if (!t.la.size && ![...t.j.values()].some(x => x.mises.length)) repos(t); else siPrets(t); } // une mise posée reste sur le tapis, la manche va à son terme
    tapis(t); ctx.diffuse(t.room);
  }

  return {
    id: 'rd',
    voir(room) { const t = T.get(room.code); if (!t || t.phase === 'repos') return null; const n = t.phase === 'mises' ? Math.floor(ctx.alea.u(t.graine, 'roulette:' + t.n) * 37) : t.lance.num; return Object.assign([`Numéro : ${n} ${{ green: 'vert', red: 'rouge', black: 'noir' }[G.rlColor(n)]}`], { m: { num: n } }); },
    socket(socket) {
      // exécute f(table, fiche, player) si le joueur est bien assis à la table
      const agit = (ev, f, enMises = true) => socket.on(ev, (o = {}) => {
        if (!o || typeof o !== 'object') return;
        const { room, player } = ctx.trouve(socket, o.roomCode); if (!room || !player) return;
        const t = T.get(room.code); if (!t || !t.la.has(player.account)) return;
        if (enMises && (t.phase !== 'mises' || !ctx.jouable(room))) return socket.emit('rd-info', { msg: 'Rien ne va plus : attends la prochaine manche.', refus: 1 });
        const fi = fiche(t, player); if (f(t, fi, player, o) === false) return socket.emit('rd-tapis', { n: t.n, joueurs: joueurs(t) }); // refusé : on renvoie le vrai tapis (le joueur avait déjà affiché son jeton)
        tapis(t); ctx.diffuse(room);
      });
      socket.on('rd-heure', (_, rep) => { if (typeof rep === 'function') rep(Date.now()); }); // pour caler l'horloge du joueur sur celle du serveur
      socket.on('rd-entre', ({ roomCode } = {}) => {
        const { room, player } = ctx.trouve(socket, roomCode); if (!room || !player || room.status === 'ended') return;
        const t = table(room); socket.join(salle(t)); socket.data.rd = room.code; t.la.set(player.account, socket.id); fiche(t, player);
        if (t.phase === 'repos' && ctx.jouable(room)) ouvre(t); else tapis(t);
        socket.emit('rd-etat', etat(t)); ctx.diffuse(room);
      });
      const sort = () => {
        const t = T.get(socket.data.rd); if (!t) return; socket.leave(salle(t)); socket.data.rd = null;
        for (const [cle, id] of t.la) if (id === socket.id) quitte(t, cle);
      };
      socket.on('rd-sort', sort); socket.on('disconnect', sort);

      agit('rd-mise', (t, f, player, { k, s, m }) => {
        if (typeof k !== 'string') return false;
        const place = G.rlPlace(k, s); if (place === null) return false;
        if (f.mises.length >= PLACES && !f.mises.some(b => b.k === k && b.s === place)) return false;
        const n = ctx.mise(socket, player, m); if (n === null) { socket.emit('rd-info', { refus: 1 }); return false; }
        pose(t, f, k, place, n); f.pret = false;
      });
      agit('rd-annule', (t, f) => {
        const d = f.pile.pop(); if (!d) return false;
        const b = f.mises.find(x => x.k === d[0] && x.s === d[1]); if (!b) return false;
        const m = Math.min(b.m, d[2]); b.m -= m; f.p.balance += m; if (b.m <= 0) f.mises.splice(f.mises.indexOf(b), 1); f.pret = false;
      });
      agit('rd-efface', (t, f) => { if (!f.mises.length) return false; vide(f); f.pret = false; });
      agit('rd-rejoue', (t, f) => { if (!f.der) return false; if (!rejoue(t, f)) { socket.emit('error-message', 'Solde insuffisant !'); return false; } f.pret = false; });
      agit('rd-double', (t, f) => {
        const m = total(f); if (!m) return false; if (m > f.p.balance) { socket.emit('error-message', 'Solde insuffisant !'); return false; }
        f.mises.map(b => [b.k, b.s, b.m]).forEach(b => pose(t, f, ...b)); f.pret = false;
      });
      agit('rd-pret', (t, f, player, { on }) => { f.pret = !!on; siPrets(t); });
      agit('rd-auto', (t, f, player, { on }) => { f.auto = !!on; }, false);
    },
    joueur(player) { for (const t of T.values()) { const f = t.j.get(player.account); if (f && f.p === player && (t.la.has(player.account) || f.mises.length)) return { la: t.la.has(player.account) ? 1 : 0, t: total(f) }; } return null; },
    enJeu(player) { for (const t of T.values()) { const f = t.j.get(player.account); if (f && f.p === player) return total(f); } return 0; },
    regler(room, player) { // départ pour de bon : la mise est rendue si la bille n'est pas lancée, sinon elle est réglée sur le numéro déjà tiré
      const t = T.get(room.code), f = t && t.j.get(player.account); if (!f) return;
      if (f.mises.length) { if (t.phase === 'lancer' && t.lance) solde(t, f, t.lance.num); else vide(f); }
      quitte(t, player.account); t.j.delete(player.account); tapis(t);
    },
    fin(room) { // fin de session : toutes les mises non réglées sont rendues
      const t = T.get(room.code); if (!t) return;
      for (const f of t.j.values()) if (f.mises.length) { const m = total(f); if (f.ligne) ctx.rembourse(room, f.p, f.ligne, m); else f.p.balance += m; f.mises = []; f.pile = []; f.ligne = null; }
      dire(t, 'rd-ferme', {}); this.detruire(room);
    },
    detruire(room) { const t = T.get(room.code); if (!t) return; clearTimeout(t.minuterie); clearTimeout(t.envoi); T.delete(room.code); }
  };
};
