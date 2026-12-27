'use strict';
/* =====================================================================
   PLINKO EN DIRECT — un seul plateau pour toute la room, chacun lâche ses billes quand il veut
   - manches de course de 60 s (qui gagne le plus de jetons), puis 9 s de podium ; on peut jouer tout le temps,
     seules les billes ARRIVÉES pendant la course comptent. Honneur seulement : aucune prime.
   - chaque lancer (1 à 100 billes) utilise une graine engagée d'avance : son empreinte est chez le joueur AVANT
     qu'il lance, la graine est révélée quand sa dernière bille est arrivée.
   - bille j : u = HMAC(graine, « bille:j ») ; ses 12 premiers bits disent gauche (0) ou droite (1) ; case = nombre de 1.
   - chaque bille est payée au moment où elle touche sa case. La minuterie ne tourne que s'il y a des billes en l'air.
   ===================================================================== */
const PK = require('../public/plinko-tables.js');
const RANGS = 12, PAR_LANCER = 100, EN_AIR = 600, CHUTE = 2900, COURSE = 60000, PAUSE = 9000, TIC = 90;
const ecart = n => n <= 1 ? 0 : Math.round(Math.min(190, 6500 / n)); // délai entre deux billes d'un même lancer (ms)

module.exports = ctx => {
  const { io } = ctx, T = new Map(); // code de la room → table
  const salle = t => ctx.salle(t.room, 'pd'), dire = (t, ev, o) => io.to(salle(t)).emit(ev, Object.assign({ t: Date.now() }, o));

  function table(room) {
    let t = T.get(room.code);
    if (!t) { t = { room, la: new Map(), j: new Map(), lots: [], phase: 'repos', n: 0, debut: 0, fin: 0, podium: null, lancer: 0, minuterie: null, tic: null, tScore: 0, tDiffuse: 0 }; T.set(room.code, t); }
    return t;
  }
  const engage = f => { f.graine = ctx.alea.graine(); f.hash = ctx.alea.hash(f.graine); };
  function fiche(t, p) {
    let f = t.j.get(p.account);
    if (!f) { const prises = new Set([...t.j.values()].map(x => x.c)); let c = 0; while (prises.has(c)) c++; f = { p, c, air: 0, mise: 0, g: 0, b: 0, n: 0, v: 0 }; engage(f); t.j.set(p.account, f); }
    f.p = p; return f;
  }
  const joueurs = t => [...t.j].filter(([cle, f]) => t.la.has(cle) || f.n || f.air).map(([cle, f]) => ({ nom: f.p.name, c: f.c, la: t.la.has(cle) ? 1 : 0, g: f.g, b: f.b, n: f.n, v: f.v }));
  const vueLot = l => ({ id: l.id, nom: l.f.p.name, c: l.f.c, t0: l.t0, pas: l.pas, duree: CHUTE, risque: l.risque, mise: l.mise, cases: l.cases, gains: l.gains });
  const etat = (t, f) => ({ t: Date.now(), rangs: RANGS, phase: t.phase, n: t.n, debut: t.debut, fin: t.fin, joueurs: joueurs(t), lots: t.lots.map(vueLot), podium: t.phase === 'pause' ? t.podium : null, hash: f.hash });

  /* ---------- La course ---------- */
  function minuteur(t, ms, f) { clearTimeout(t.minuterie); t.minuterie = setTimeout(() => { t.minuterie = null; try { f(); } catch (e) { console.error('jeux/pd :', e); } }, ms); }
  function repos(t) { clearTimeout(t.minuterie); t.minuterie = null; t.phase = 'repos'; for (const [cle, f] of t.j) if (!t.la.has(cle) && !f.air) t.j.delete(cle); }
  function course(t) {
    if (!ctx.jouable(t.room) || !t.la.size) return repos(t);
    t.n++; t.phase = 'course'; t.debut = Date.now(); t.fin = t.debut + COURSE;
    for (const [cle, f] of t.j) { f.g = f.b = f.n = 0; if (!t.la.has(cle) && !f.air) t.j.delete(cle); }
    dire(t, 'pd-course', { n: t.n, debut: t.debut, fin: t.fin, joueurs: joueurs(t) }); minuteur(t, COURSE, () => arrivee(t));
  }
  function arrivee(t) {
    regle(t, t.fin); const l = [...t.j.values()].filter(f => f.n).sort((a, b) => b.g - a.g || b.b - a.b || a.n - b.n);
    if (!l.length) return course(t); // personne n'a joué : on repart tout de suite
    if (l.length > 1) l[0].v++; const beau = l.reduce((a, f) => f.b > a.b ? f : a);
    t.podium = { n: t.n, l: l.map(f => ({ nom: f.p.name, c: f.c, g: f.g, b: f.b, n: f.n })), gagnant: l.length > 1 ? l[0].p.name : null, beau: { nom: beau.p.name, c: beau.c, b: beau.b } };
    t.phase = 'pause'; t.debut = Date.now(); t.fin = t.debut + PAUSE;
    dire(t, 'pd-podium', { fin: t.fin, podium: t.podium, joueurs: joueurs(t) }); minuteur(t, PAUSE, () => course(t));
  }

  /* ---------- Les billes ---------- */
  function lance(t, f, mise, n, risque) { // tout est vérifié et le total est disponible
    const graine = f.graine, hash = f.hash, mult = PK.multipliers(RANGS, risque), cases = [], gains = []; engage(f);
    for (let j = 0; j < n; j++) {
      let u = ctx.alea.u(graine, 'bille:' + j), k = 0; for (let i = 0; i < RANGS; i++) { u *= 2; if (u >= 1) { k++; u -= 1; } }
      const brut = mise * mult[k], ent = Math.floor(brut); cases.push(k); gains.push(ent + (ctx.alea.u(graine, 'arrondi:' + j) < brut - ent ? 1 : 0));
    }
    const lot = { id: ++t.lancer, f, graine, hash, mise, risque, mult, n, t0: Date.now() + 60, pas: ecart(n), cases, gains, i: 0, reste: mise * n, verse: 0, ligne: ctx.engage(t.room, f.p, 'pd', mise * n, { billes: n }) };
    f.air += n; f.mise += mise * n; t.lots.push(lot); dire(t, 'pd-lache', vueLot(lot));
    if (!t.tic) t.tic = setInterval(() => { try { regle(t, Date.now()); } catch (e) { console.error('jeux/pd :', e); } }, TIC);
  }
  function pose(t, l, quand) { // une bille touche sa case : payée tout de suite
    const { f, mise } = l, k = l.cases[l.i], gain = l.gains[l.i], m = l.mult[k], p = f.p; l.i++; f.air--; f.mise -= mise;
    if (t.phase === 'course' && quand >= t.debut && quand <= t.fin) { f.g += gain - mise; f.n++; if (m > f.b) f.b = m; }
    if (l.n > 1 && m >= 10) { // belle bille au milieu d'une pluie : sa propre ligne dans les paris en direct (compte aussi pour les quêtes)
      p.balance += mise; const li = ctx.engage(t.room, p, 'pd', mise); ctx.regle(t.room, p, li, { mise, gain, mult: Math.round(m * 100) / 100 }); l.reste -= mise;
    } else { p.balance += gain; l.verse += gain; }
    if (l.i < l.n) return;
    if (l.reste > 0) { p.balance -= l.verse; ctx.regle(t.room, p, l.ligne, { mise: l.reste, gain: l.verse, mult: l.n === 1 ? Math.round(m * 100) / 100 : undefined }); } else ctx.rembourse(t.room, p, l.ligne, 0); // le gain était déjà versé bille par bille : regle() ne fait que l'écrire
    t.lots.splice(t.lots.indexOf(l), 1); io.to(p.id).emit('pd-graine', { id: l.id, graine: l.graine, hash: l.hash, cases: l.cases });
  }
  function regle(t, jusqua, tout) {
    let n = 0; for (const l of t.lots.slice()) while (l.i < l.n) { const q = l.t0 + l.i * l.pas + CHUTE; if (!tout && q > jusqua) break; pose(t, l, q); n++; }
    if (!t.lots.length && t.tic) { clearInterval(t.tic); t.tic = null; }
    const h = Date.now(); if (!n && !t.sale) return; t.sale = true;
    if (h - t.tScore > 380 || !t.lots.length) { t.tScore = h; t.sale = false; dire(t, 'pd-score', { s: [...t.j.values()].filter(f => f.n).map(f => [f.p.name, f.g, f.b, f.n]) }); }
    if (h - t.tDiffuse > 300 || !t.lots.length) { t.tDiffuse = h; ctx.diffuse(t.room); }
  }
  const vide = (t, f) => { for (const l of t.lots.slice()) if (l.f === f) while (l.i < l.n) pose(t, l, Date.now()); };

  function quitte(t, cle) { if (!t.la.delete(cle)) return; if (!t.la.size) repos(t); else dire(t, 'pd-joueurs', { joueurs: joueurs(t) }); ctx.diffuse(t.room); } // ses billes en l'air finissent leur chute

  return {
    id: 'pd',
    voir(room, player) {
      const t = T.get(room.code), f = t && t.j.get(player.account); if (!f || !f.graine) return null;
      const l = []; for (let j = 0; j < 10; j++) { let u = ctx.alea.u(f.graine, 'bille:' + j), k = 0; for (let i = 0; i < RANGS; i++) { u *= 2; if (u >= 1) { k++; u -= 1; } } l.push(k + 1); }
      return [`Prochaines billes, case (1 à ${RANGS + 1} depuis la gauche) : ${l.join(', ')}`];
    },
    socket(socket) {
      socket.on('pd-heure', (_, rep) => { if (typeof rep === 'function') rep(Date.now()); });
      socket.on('pd-entre', ({ roomCode } = {}) => {
        const { room, player } = ctx.trouve(socket, roomCode); if (!room || !player || room.status === 'ended') return;
        const t = table(room); socket.join(salle(t)); socket.data.pd = room.code; const neuf = !t.la.has(player.account); t.la.set(player.account, socket.id); const f = fiche(t, player);
        if (t.phase === 'repos' && ctx.jouable(room)) course(t); else if (neuf) dire(t, 'pd-joueurs', { joueurs: joueurs(t) });
        socket.emit('pd-etat', etat(t, f)); ctx.diffuse(room);
      });
      const sort = () => { const t = T.get(socket.data.pd); if (!t) return; socket.leave(salle(t)); socket.data.pd = null; for (const [cle, id] of t.la) if (id === socket.id) quitte(t, cle); };
      socket.on('pd-sort', sort); socket.on('disconnect', sort);
      socket.on('pd-lacher', (o = {}) => {
        if (!o || typeof o !== 'object') return;
        const { room, player } = ctx.trouve(socket, o.roomCode); if (!room || !player || !ctx.jouable(room)) return;
        const t = T.get(room.code); if (!t || !t.la.has(player.account)) return;
        const n = Math.floor(Number(o.billes)), mise = Math.floor(Number(o.mise)); if (!(n >= 1 && n <= PAR_LANCER) || !PK.RISKS.includes(o.risque)) return;
        if (!(mise >= 1)) return socket.emit('error-message', 'Montant invalide !');
        const f = fiche(t, player), total = [...t.j.values()].reduce((a, x) => a + x.air, 0), part = Math.max(PAR_LANCER, Math.floor(EN_AIR / Math.max(1, t.la.size)));
        if (total + n > EN_AIR || f.air + n > part) return socket.emit('error-message', 'Trop de billes en l\'air, laisse-en retomber quelques-unes !');
        if (ctx.mise(socket, player, mise * n) === null) return;
        lance(t, f, mise, n, o.risque); if (t.phase === 'repos') course(t); socket.emit('pd-hash', { hash: f.hash }); ctx.diffuse(room);
      });
    },
    joueur(player) { for (const t of T.values()) { const f = t.j.get(player.account); if (f && f.p === player && (f.air || t.la.has(player.account))) return { la: t.la.has(player.account) ? 1 : 0, air: f.air }; } return null; },
    enJeu(player) { let m = 0; for (const t of T.values()) { const f = t.j.get(player.account); if (f && f.p === player) m += f.mise; } return m; },
    regler(room, player) { const t = T.get(room.code), f = t && t.j.get(player.account); if (!f) return; vide(t, f); quitte(t, player.account); t.j.delete(player.account); },
    fin(room) { const t = T.get(room.code); if (!t) return; regle(t, 0, true); dire(t, 'pd-ferme', {}); this.detruire(room); }, // le résultat de chaque bille est connu dès le lancer : tout est payé
    detruire(room) { const t = T.get(room.code); if (!t) return; clearTimeout(t.minuterie); clearInterval(t.tic); T.delete(room.code); }
  };
};
