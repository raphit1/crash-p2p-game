'use strict';
/* =====================================================================
   DUELS — pierre-feuille-ciseaux ou pile ou face, à deux (ou contre le robot)
   Défi (60 s, mise bloquée) → entrée en scène → manches → fin → revanche en un appui
   - entre joueurs : chacun mise la même somme, le gagnant prend tout (0 % de commission) ;
   - contre le robot : chaque manche décidée est à 1 chance sur 2 (les égalités sont rejouées), donc le duel entier aussi :
     gain ×1,97 → 98,5 % rendus, au jeton près en moyenne (arrondi au hasard proportionnel) ;
   - secret : le choix d'un joueur n'est envoyé à personne tant que l'autre n'a pas choisi ; seule son empreinte l'est ;
   - pile ou face et choix du robot : graine tirée et empreinte publiée AVANT le duel, graine révélée à la fin.
   Un joueur a au plus un défi ouvert et un duel en cours.
   ===================================================================== */
const D = { invit: 60000, entree: 3600, entreeRobot: 2000, entreeRevanche: 1900, choix: 8000, retour: 5000, pfc: 5200, pfcEgal: 4300, piece: 5000, absent: 10000, pause: 260, garde: 120000 };
const FORMATS = [1, 3, 5], ROBOT = 1.97, GARDES = 8;
const bat = (a, b) => (a - b + 3) % 3 === 1; // 0 pierre, 1 feuille, 2 ciseaux : chacun bat le précédent

module.exports = ctx => {
  const { io } = ctx, T = new Map(); let suite = 0; // code de la room → salle des duels
  const salle = (room, d) => ctx.salle(room, 'du') + (d ? ':' + d : '');
  const table = room => { let t = T.get(room.code); if (!t) { t = { room, defis: new Map(), duels: new Map() }; T.set(room.code, t); } return t; };
  const id = () => (++suite).toString(36) + ctx.crypto.randomBytes(3).toString('hex');
  const plus = (o, ms, f) => { clearTimeout(o.mn); o.mn = setTimeout(() => { o.mn = null; try { f(); } catch (e) { console.error('jeux/du :', e); } }, ms); };
  const joueurDe = (t, cle) => t.room.players.find(p => p.account === cle);
  const defiDe = (t, p) => [...t.defis.values()].find(d => d.p === p), duelDe = (t, p) => [...t.duels.values()].find(d => d.phase !== 'fin' && d.j.some(x => x.p === p));
  const dit = (p, ev, o) => { if (p && p.connected !== false) io.to(p.id).emit(ev, o); };

  /* ---------- Ce que tout le monde peut voir ---------- */
  const vueDefi = d => ({ id: d.id, de: d.p.name, vers: d.vers ? d.vers.name : null, jeu: d.jeu, mise: d.mise, format: d.format, cote: d.cote, hash: d.hash, reste: Math.max(0, d.fin - Date.now()), revanche: d.revanche || 0 });
  const vueCourte = d => ({ id: d.id, jeu: d.jeu, mise: d.mise, format: d.format, noms: d.j.map(x => x.nom), score: d.score, fini: d.phase === 'fin' ? 1 : 0 });
  function vue(d) {
    const ouvert = d.phase === 'revele' || d.phase === 'fin';
    return {
      id: d.id, jeu: d.jeu, mise: d.mise, format: d.format, but: (d.format + 1) / 2, robot: d.robot ? 1 : 0, gain: d.robot ? Math.floor(d.mise * ROBOT) : d.mise * 2, mult: d.robot ? ROBOT : 2,
      j: d.j.map(x => ({ nom: x.nom, robot: x.p ? 0 : 1, cos: x.p ? ctx.A.cosOf(x.p.account) : null, absent: x.absent ? Math.max(0, x.absent - Date.now()) : 0, pret: x.choix != null ? 1 : 0, sceau: x.sceau, cote: x.cote })),
      score: d.score, manche: d.manche, essai: d.essai, phase: d.phase, depuis: Date.now() - d.debut, reste: Math.max(0, d.fin - Date.now()),
      choix: ouvert && d.der ? d.der.c : null, gagnant: ouvert && d.der ? d.der.g : null, hist: d.hist, hash: d.hash, graine: d.phase === 'fin' ? d.graine : null, preuves: d.phase === 'fin' ? d.preuves : null,
      resultat: d.resultat
    };
  }
  const montre = d => io.to(salle(d.t.room, d.id)).emit('du-duel', vue(d));
  const listes = t => ({ defis: [...t.defis.values()].map(vueDefi), duels: [...t.duels.values()].filter(d => d.phase !== 'fin').map(vueCourte) });
  function annonce(t) { if (!t.an) t.an = setTimeout(() => { t.an = null; io.to(salle(t.room)).emit('du-liste', listes(t)); }, 40); ctx.diffuse(t.room); }

  /* ---------- Défis ---------- */
  function retire(t, d, pourquoi) { // la mise est rendue, la ligne du flux s'efface
    if (!t.defis.delete(d.id)) return; clearTimeout(d.mn); ctx.rembourse(t.room, d.p, d.ligne, d.mise);
    if (pourquoi) dit(d.p, 'du-info', { msg: pourquoi }); annonce(t);
  }
  function defie(t, p, o, mise) {
    const graine = ctx.alea.graine(), d = { id: id(), p, vers: o.vers, jeu: o.jeu, mise, format: o.format, cote: o.cote, graine, hash: ctx.alea.hash(graine), fin: Date.now() + D.invit, revanche: o.revanche, ligne: ctx.engage(t.room, p, 'du', mise) };
    t.defis.set(d.id, d); plus(d, D.invit, () => retire(t, d, d.vers ? `${d.vers.name} n'a pas répondu : ta mise est rendue.` : 'Personne n\'a relevé ton défi : ta mise est rendue.')); annonce(t); return d;
  }

  /* ---------- Duel ---------- */
  function commence(t, o, a, b) { // a et b : { p, ligne } ; b.p = null → le robot
    const d = { id: id(), t, jeu: o.jeu, mise: o.mise, format: o.format, robot: !b.p, graine: o.graine, hash: o.hash, score: [0, 0], manche: 1, essai: 0, tirage: 0, hist: [], preuves: [], der: null, resultat: null, regle: false, revanche: null };
    d.j = [a, b].map((x, i) => ({ p: x.p, nom: x.p ? x.p.name : 'Robot', ligne: x.ligne, choix: null, sel: null, sceau: null, absent: 0, cote: i ? 1 - o.cote : o.cote, cle: x.p ? x.p.account : null }));
    t.duels.set(d.id, d); phase(d, 'entree', o.vite ? D.entreeRevanche : d.robot ? D.entreeRobot : D.entree, () => manche(d)); d.j.forEach(x => dit(x.p, 'du-commence', { id: d.id, contre: d.j.find(y => y !== x).nom, jeu: d.jeu, mise: d.mise, reste: d.fin - Date.now() }));
    d.j.forEach(x => { if (x.p && x.p.connected === false) absente(d, x); }); annonce(t); return d;
  }
  function phase(d, nom, ms, f) { d.phase = nom; d.debut = Date.now(); d.fin = d.debut + ms; plus(d, ms, f); montre(d); }
  const scelle = (x, c) => { x.choix = c; x.sel = ctx.crypto.randomBytes(12).toString('hex'); x.sceau = ctx.alea.hash(c + ':' + x.sel); };
  function manche(d) {
    if (!ctx.jouable(d.t.room)) return; d.der = null;
    if (d.jeu === 'pf') { // la pièce part toute seule
      const c = ctx.alea.u(d.graine, 'piece:' + d.tirage++) < .5 ? 0 : 1; d.der = { c: [c, c], g: d.j[0].cote === c ? 0 : 1 }; return phase(d, 'revele', D.piece, () => suiteManche(d));
    }
    d.j.forEach(x => { x.choix = null; x.sel = null; x.sceau = null; }); if (d.robot) scelle(d.j[1], Math.floor(ctx.alea.u(d.graine, 'robot:' + d.tirage++) * 3));
    phase(d, 'choix', D.choix, () => finChoix(d));
  }
  function finChoix(d) { // temps écoulé : le hasard choisit ; si un adversaire a perdu la connexion, on l'attend (au plus 10 s)
    if (d.phase !== 'choix') return; if (!d.robot && d.j.some(x => x.absent && x.choix == null)) { d.fin = Date.now(); d.attente = true; return montre(d); }
    d.j.forEach(x => { if (x.choix == null) { scelle(x, ctx.alea.entier(3)); x.hasard = true; dit(x.p, 'du-hasard', { c: x.choix }); } }); revele(d);
  }
  function revele(d) {
    d.attente = false; const c = d.j.map(x => x.choix), g = c[0] === c[1] ? -1 : bat(c[0], c[1]) ? 0 : 1; d.der = { c, g }; d.preuves.push(d.j.map(x => ({ c: x.choix, sel: x.sel, sceau: x.sceau }))); if (d.preuves.length > 40) d.preuves.shift();
    phase(d, 'revele', g < 0 ? D.pfcEgal : D.pfc, () => suiteManche(d));
  }
  function suiteManche(d) {
    const { c, g } = d.der; d.hist.push({ c, g }); if (d.hist.length > 40) d.hist.shift();
    if (g < 0) { d.essai++; return manche(d); } // égalité : on rejoue la manche
    d.score[g]++; d.essai = 0; if (d.score[g] >= (d.format + 1) / 2) return fini(d, g); d.manche++; manche(d);
  }
  function fini(d, g, forfait) { // g = place du gagnant ; règle les mises une seule fois
    if (d.regle) return; d.regle = true; const { room } = d.t, m = d.mise; let gain = 2 * m;
    if (d.robot) { const x = m * ROBOT, e = Math.floor(x + 1e-9); gain = e + (ctx.alea.entier(1e6) < Math.round((x - e) * 1e6) ? 1 : 0); ctx.regle(room, d.j[0].p, d.j[0].ligne, { mise: m, gain: g ? 0 : gain, mult: ROBOT }); }
    else { ctx.regle(room, d.j[1 - g].p, d.j[1 - g].ligne, { mise: m, gain: 0 }); ctx.regle(room, d.j[g].p, d.j[g].ligne, { mise: m, gain, mult: 2 }); }
    d.resultat = { g, gain, forfait: forfait ? 1 : 0 }; clot(d);
  }
  function annule(d, msg) { if (d.regle) return; d.regle = true; d.j.forEach(x => { if (x.p) { ctx.rembourse(d.t.room, x.p, x.ligne, d.mise); if (msg) dit(x.p, 'du-info', { msg }); } }); d.resultat = { g: -1, gain: 0, forfait: 0 }; clot(d); }
  function clot(d) {
    d.j.forEach(x => { clearTimeout(x.mn); x.mn = null; x.absent = 0; }); phase(d, 'fin', D.garde, () => { d.t.duels.delete(d.id); annonce(d.t); });
    const vieux = [...d.t.duels.values()].filter(x => x.phase === 'fin'); while (vieux.length > GARDES) { const v = vieux.shift(); clearTimeout(v.mn); d.t.duels.delete(v.id); } annonce(d.t);
  }

  /* ---------- Déconnexion et départ ---------- */
  function absente(d, x) {
    if (d.phase === 'fin' || x.absent) return; if (d.robot) return; // contre le robot, le hasard choisit à la place : même chance, rien à perdre
    x.absent = Date.now() + D.absent; x.mn = setTimeout(() => { x.mn = null; if (!x.p || d.regle || x.p.connected !== false && !x.parti) { x.absent = 0; return; } const y = d.j.find(q => q !== x); if (y.absent) annule(d, 'Les deux joueurs ont perdu la connexion : mises rendues.'); else fini(d, d.j.indexOf(y), true); }, D.absent); montre(d);
  }
  function revenu(d, x) {
    if (!x.absent) return; clearTimeout(x.mn); x.mn = null; x.absent = 0;
    if (d.phase === 'choix' && (d.attente || d.fin - Date.now() < D.retour)) { d.attente = false; phase(d, 'choix', D.retour, () => finChoix(d)); } else montre(d);
  }

  return {
    id: 'du', D,
    voir(room, p) { // contre le robot seulement : le choix d'un ami n'est jamais montré
      const t = T.get(room.code), d = t && duelDe(t, p); if (!d) return null;
      if (d.jeu === 'pf') return ['Pièce : ' + ((d.phase === 'revele' && d.der ? d.der.c[0] : ctx.alea.u(d.graine, 'piece:' + d.tirage) < .5 ? 0 : 1) ? 'face' : 'pile')];
      return d.robot && d.phase === 'choix' && d.j[1].choix != null ? Object.assign(['Le robot joue : ' + ['pierre', 'feuille', 'ciseaux'][d.j[1].choix]], { m: { c: (d.j[1].choix + 1) % 3 } }) : null; // feuille bat pierre, ciseaux battent feuille, pierre bat ciseaux
    },
    socket(socket) {
      const sur = (ev, f) => socket.on(ev, (o = {}) => { if (!o || typeof o !== 'object') return; const { room, player } = ctx.trouve(socket, o.roomCode); if (room && player && room.status !== 'ended') f(room, player, o); });
      const refuse = m => { socket.emit('du-info', { msg: m, refus: 1 }); };
      const occupe = (t, p) => duelDe(t, p) ? (refuse('Finis d\'abord ton duel en cours.'), true) : false;
      const options = (room, p, o) => { // tout est vérifié ici ; null = refusé
        const jeu = o.jeu === 'pf' ? 'pf' : 'pfc', format = FORMATS.includes(o.format) ? o.format : null; if (!format) return null;
        let vers = null; if (o.vers != null) { vers = room.players.find(x => x.name === o.vers && x !== p); if (!vers) { refuse('Ce joueur n\'est plus dans la partie.'); return null; } }
        return { jeu, format, cote: o.cote === 1 ? 1 : 0, vers };
      };
      const regarde = (t, d) => { for (const s of socket.rooms) if (s.startsWith(salle(t.room) + ':') && s !== salle(t.room, d && d.id)) socket.leave(s); if (d) { socket.join(salle(t.room, d.id)); socket.emit('du-duel', vue(d)); } };

      sur('du-entre', (room, p) => {
        const t = table(room); socket.join(salle(room)); socket.emit('du-liste', listes(t)); const d = duelDe(t, p); if (d) { const x = d.j.find(q => q.p === p); revenu(d, x); regarde(t, d); if (x.choix != null && d.phase === 'choix') socket.emit('du-moi', { id: d.id, c: x.choix }); }
      });
      sur('du-sort', room => { const t = T.get(room.code); if (!t) return; for (const s of [...socket.rooms]) if (s.startsWith(salle(room))) socket.leave(s); });
      sur('du-regarde', (room, p, { id: q }) => { const t = table(room); regarde(t, typeof q === 'string' ? t.duels.get(q) : null); });

      sur('du-defier', (room, p, o) => {
        if (!ctx.jouable(room)) return refuse('La partie n\'a pas encore commencé.'); const t = table(room); if (occupe(t, p)) return; const x = options(room, p, o); if (!x) return;
        const deja = defiDe(t, p); if (deja) retire(t, deja); const m = ctx.mise(socket, p, o.mise); if (m === null) return;
        const inv = x.vers && defiDe(t, x.vers); // l'autre vient de lancer exactement le même défi : le duel part tout de suite
        if (inv && (!inv.vers || inv.vers === p) && inv.mise === m && inv.jeu === x.jeu && inv.format === x.format && (x.jeu === 'pfc' || inv.cote !== x.cote)) return accepte(room, t, p, inv);
        const d = defie(t, p, x, m); socket.emit('du-propose', { id: d.id }); if (d.vers) dit(d.vers, 'du-vise', vueDefi(d));
      });
      sur('du-robot', (room, p, o) => {
        if (!ctx.jouable(room)) return refuse('La partie n\'a pas encore commencé.'); const t = table(room); if (occupe(t, p)) return; const x = options(room, p, Object.assign({}, o, { vers: null })); if (!x) return;
        const deja = defiDe(t, p); if (deja) retire(t, deja); const m = ctx.mise(socket, p, o.mise); if (m === null) return; const graine = ctx.alea.graine();
        const d = commence(t, Object.assign(x, { mise: m, graine, hash: ctx.alea.hash(graine), vite: !!o.vite }), { p, ligne: ctx.engage(room, p, 'du', m) }, { p: null }); regarde(t, d);
      });
      function accepte(room, t, p, d) {
        if (occupe(t, p)) return; if (d.p === p) return; if (d.vers && d.vers !== p) return refuse('Ce défi est réservé à un autre joueur.'); if (duelDe(t, d.p)) return refuse('Ce joueur est déjà en duel.');
        const moi = defiDe(t, p); if (moi) retire(t, moi); const m = ctx.mise(socket, p, d.mise); if (m === null) return;
        t.defis.delete(d.id); clearTimeout(d.mn); const n = commence(t, { jeu: d.jeu, mise: d.mise, format: d.format, cote: d.cote, graine: d.graine, hash: d.hash, vite: !!d.revanche }, { p: d.p, ligne: d.ligne }, { p, ligne: ctx.engage(room, p, 'du', m) }); regarde(t, n);
        const s = io.sockets.sockets.get(d.p.id); if (s && s.rooms.has(salle(room))) { s.join(salle(room, n.id)); s.emit('du-duel', vue(n)); }
      }
      sur('du-accepter', (room, p, { id: q }) => { if (!ctx.jouable(room)) return; const t = table(room), d = typeof q === 'string' && t.defis.get(q); if (!d) return refuse('Trop tard : ce défi n\'est plus disponible.'); accepte(room, t, p, d); });
      sur('du-refuser', (room, p, { id: q }) => { const t = T.get(room.code), d = t && typeof q === 'string' && t.defis.get(q); if (d && d.vers === p) retire(t, d, `${p.name} a refusé ton défi : ta mise est rendue.`); });
      sur('du-annuler', (room, p) => { const t = T.get(room.code), d = t && defiDe(t, p); if (d) retire(t, d); });

      sur('du-choisir', (room, p, { id: q, c }) => {
        const t = T.get(room.code), d = t && typeof q === 'string' && t.duels.get(q); if (!d || d.phase !== 'choix' || d.jeu !== 'pfc' || ![0, 1, 2].includes(c)) return;
        const x = d.j.find(y => y.p === p); if (!x || x.choix != null) return; scelle(x, c); x.hasard = false; socket.emit('du-moi', { id: d.id, c });
        if (d.j.every(y => y.choix != null)) { plus(d, D.pause, () => revele(d)); d.fin = Math.min(d.fin, Date.now() + D.pause); } montre(d);
      });
      sur('du-revanche', (room, p, { id: q }) => { // le premier qui appuie propose, le second accepte
        if (!ctx.jouable(room)) return; const t = T.get(room.code), d = t && typeof q === 'string' && t.duels.get(q); if (!d || d.phase !== 'fin') return refuse('Cette revanche n\'est plus disponible.'); const i = d.j.findIndex(x => x.p === p); if (i < 0) return; if (occupe(t, p)) return; const autre = d.j[1 - i].p;
        if (d.robot) { const m = ctx.mise(socket, p, d.mise); if (m === null) return; const graine = ctx.alea.graine(), n = commence(t, { jeu: d.jeu, mise: m, format: d.format, cote: d.j[0].cote, graine, hash: ctx.alea.hash(graine), vite: true }, { p, ligne: ctx.engage(room, p, 'du', m) }, { p: null }); return regarde(t, n); }
        if (!autre || !room.players.includes(autre)) return refuse('Ton adversaire a quitté la partie.'); if (duelDe(t, autre)) return refuse('Ton adversaire a commencé un autre duel.');
        const inv = d.revanche && t.defis.get(d.revanche); if (inv && inv.p === autre) return accepte(room, t, p, inv); if (inv && inv.p === p) return;
        const deja = defiDe(t, p); if (deja) retire(t, deja); const m = ctx.mise(socket, p, d.mise); if (m === null) return; const n = defie(t, p, { jeu: d.jeu, format: d.format, cote: d.j[i].cote, vers: autre, revanche: d.id }, m); d.revanche = n.id;
        io.to(salle(room, d.id)).emit('du-revanche', { id: d.id, de: p.name, defi: n.id }); dit(autre, 'du-vise', vueDefi(n));
      });
      socket.on('disconnect', () => { for (const t of T.values()) { const d = [...t.duels.values()].find(q => q.phase !== 'fin' && q.j.some(x => x.p && x.p.id === socket.id)); if (d) { const x = d.j.find(q => q.p && q.p.id === socket.id); setTimeout(() => { if (x.p && x.p.connected === false) absente(d, x); }, 30); } } });
    },
    joueur(p) { for (const t of T.values()) { if (!t.room.players.includes(p)) continue; const d = defiDe(t, p), q = duelDe(t, p); if (q) { const x = q.j.find(y => y.p === p); if (x.absent && p.connected !== false) setImmediate(() => revenu(q, x)); } return d || q ? { d: d ? vueDefi(d) : null, q: q ? vueCourte(q) : null } : null; } return null; },
    enJeu(p) { for (const t of T.values()) { const d = defiDe(t, p), q = duelDe(t, p); if (d || q) return (d ? d.mise : 0) + (q ? q.mise : 0); } return 0; },
    regler(room, p) { // départ pour de bon
      const t = T.get(room.code); if (!t) return; const d = defiDe(t, p); if (d) retire(t, d); [...t.defis.values()].filter(x => x.vers === p).forEach(x => retire(t, x, `${p.name} a quitté la partie : ta mise est rendue.`));
      const q = duelDe(t, p); if (!q) return; const i = q.j.findIndex(x => x.p === p);
      if (q.robot) { // la fin du duel est jouée d'un coup, au hasard : même chance que s'il était resté
        if (q.phase === 'revele' && q.der && q.der.g >= 0) q.score[q.der.g]++; const but = (q.format + 1) / 2; while (Math.max(...q.score) < but) q.score[ctx.alea.entier(2)]++; return fini(q, q.score[0] >= but ? 0 : 1);
      }
      if (q.j[1 - i].absent && q.j[1 - i].p.connected === false && q.j[i].absent) return annule(q); fini(q, 1 - i, true);
    },
    fin(room) { const t = T.get(room.code); if (!t) return; for (const d of [...t.defis.values()]) { clearTimeout(d.mn); t.defis.delete(d.id); ctx.rembourse(room, d.p, d.ligne, d.mise); } for (const q of [...t.duels.values()]) if (q.phase !== 'fin') { annule(q); } io.to(salle(room)).emit('du-ferme'); this.detruire(room); },
    detruire(room) { const t = T.get(room.code); if (!t) return; clearTimeout(t.an); t.defis.forEach(d => clearTimeout(d.mn)); t.duels.forEach(d => { clearTimeout(d.mn); d.j.forEach(x => clearTimeout(x.mn)); }); T.delete(room.code); }
  };
};
module.exports.bat = bat; module.exports.ROBOT = ROBOT;
