'use strict';
/* =====================================================================
   COURSE DE CHEVAUX — une seule course pour toute la room
   Boucle : paris (20 s, moins si tout le monde est prêt) → course (~21 s) → résultat (7 s) → paris…
   - 6 partants tirés d'une écurie de 24 ; chances différentes à chaque course, cotes calculées sur les chances exactes ;
   - l'arrivée sort de la graine engagée AVANT l'ouverture des paris (empreinte publiée), la graine est révélée après ;
   - la course montrée (« chorégraphie ») est fabriquée ici à partir de la même graine : tout le monde voit la même, et elle finit toujours dans l'ordre tiré ;
   - la boucle ne tourne que s'il y a quelqu'un au bord de la piste (ou des paris à régler).
   ===================================================================== */
const RTP = 0.98;                       // part des mises rendue aux joueurs (cotes arrondies au centième : de 97,6 à 98,4 % selon le pari)
const N = 6, P_MIN = .04, P_MAX = .40;  // partants, chance minimale et maximale de gagner
const D = { paris: 20000, resultat: 7000, mini: 2500 };
// temps de la course, en secondes « de course » ; la même table est envoyée au client
const C = { boites: 1.7, duree: 15.5, vitesse: 17, elan: 2.4, ralenti: .36, avant: .85, apres: .30, fin: 2.6 };
const REPERES = [0, .10, .24, .40, .56, .70, .82, .91, 1]; // moments (part de la course) où l'écart de chaque cheval est fixé
const LONGUEUR = 2.4;                   // une longueur de cheval, en mètres
const HIST = 12, MAX_PARIS = 40;

/* ---------- L'écurie : nom, robe, balzanes (arrière, avant, liste), casaque [corps, motif, manches, toque], motif, valeur, manière de courir ---------- */
// manière : 0 = part en tête · 1 = régulier · 2 = finit fort
const ECURIE = [
  ['Vent de Minuit', 'noir', [0, 0, 1], ['#17306b', '#e9c14a', '#17306b', '#e9c14a'], 1, .30, 2],
  ['Brume d\'Opale', 'gris', [0, 0, 0], ['#e9e4da', '#8b1230', '#8b1230', '#8b1230'], 0, .05, 1],
  ['Tonnerre de Velours', 'bai_brun', [0, 0, 1], ['#5a1f7a', '#f0e9dc', '#f0e9dc', '#5a1f7a'], 0, .25, 0],
  ['Dame Sauvage', 'alezan', [1, 0, 1], ['#0f6a45', '#f3efe4', '#0f6a45', '#f3efe4'], 2, .10, 2],
  ['Prince des Ajoncs', 'bai', [0, 0, 0], ['#e0b321', '#1c1c20', '#1c1c20', '#e0b321'], 1, -.05, 1],
  ['Étincelle Rousse', 'alezan', [1, 1, 1], ['#a4142c', '#f2ece0', '#f2ece0', '#a4142c'], 0, .15, 0],
  ['Grand Large', 'bai', [1, 0, 0], ['#1d5fa8', '#f2ece0', '#1d5fa8', '#d8242f'], 1, .00, 1],
  ['Café Noisette', 'bai_brun', [0, 0, 0], ['#6b3b1c', '#efc98a', '#efc98a', '#6b3b1c'], 2, -.20, 2],
  ['Fil d\'Argent', 'gris', [0, 0, 0], ['#17306b', '#f2ece0', '#f2ece0', '#17306b'], 0, .22, 0],
  ['Marquis d\'Encre', 'noir', [1, 0, 0], ['#e9e4da', '#1c1c20', '#1c1c20', '#cf2b1f'], 0, .18, 1],
  ['Soleil de Février', 'alezan', [0, 0, 1], ['#f0a01c', '#f3efe4', '#f0a01c', '#f3efe4'], 2, -.10, 2],
  ['Petit Vacarme', 'bai', [1, 1, 1], ['#cf2b1f', '#e9c14a', '#cf2b1f', '#e9c14a'], 1, -.15, 0],
  ['Belle Revanche', 'alezan_brule', [0, 0, 1], ['#d86a9a', '#2a1230', '#2a1230', '#d86a9a'], 0, .12, 2],
  ['Faucon de Suie', 'gris_fonce', [0, 0, 0], ['#1c1c20', '#e07a18', '#e07a18', '#1c1c20'], 0, .08, 1],
  ['Poivre et Sel', 'gris', [0, 0, 0], ['#0f6a45', '#e9c14a', '#e9c14a', '#0f6a45'], 0, -.12, 1],
  ['Cap Canicule', 'alezan', [1, 0, 0], ['#13807c', '#f3efe4', '#f3efe4', '#e07a18'], 0, -.02, 0],
  ['Dernier Mot', 'bai_brun', [1, 0, 1], ['#8b1230', '#9fc4e6', '#9fc4e6', '#8b1230'], 0, .20, 2],
  ['Reine Mistral', 'bai', [0, 0, 1], ['#9fc4e6', '#17306b', '#9fc4e6', '#17306b'], 2, .28, 1],
  ['Braise d\'Automne', 'alezan_brule', [0, 0, 0], ['#e07a18', '#1b2a57', '#1b2a57', '#e07a18'], 0, .02, 0],
  ['Coup de Théâtre', 'noir', [0, 0, 1], ['#a4142c', '#1c1c20', '#a4142c', '#1c1c20'], 1, -.25, 2],
  ['Jolie Fugue', 'bai', [0, 0, 0], ['#efe9f5', '#5a1f7a', '#efe9f5', '#5a1f7a'], 2, .06, 0],
  ['Sans Escale', 'bai_brun', [1, 1, 0], ['#e9c14a', '#a4142c', '#a4142c', '#e9c14a'], 0, .16, 1],
  ['Ombre Folle', 'gris_fonce', [0, 0, 1], ['#3c8f3a', '#1c1c20', '#3c8f3a', '#f2ece0'], 1, -.08, 2],
  ['Galet Blanc', 'gris_clair', [0, 0, 0], ['#1c1c20', '#f2ece0', '#1c1c20', '#d8242f'], 2, -.18, 1]
];

/* ---------- Chances et cotes (modèle de Plackett-Luce : chaque place est tirée parmi les restants, en proportion des chances) ---------- */
function chances(forces) { // forces → chances de gagner, bornées puis ramenées à un total de 1
  const e = forces.map(Math.exp), s = e.reduce((a, b) => a + b, 0); let p = e.map(x => x / s);
  for (let k = 0; k < 40; k++) { p = p.map(x => Math.min(P_MAX, Math.max(P_MIN, x))); const t = p.reduce((a, b) => a + b, 0); if (Math.abs(t - 1) < 1e-9) break; p = p.map(x => x / t); }
  const t = p.reduce((a, b) => a + b, 0); return p.map(x => x / t);
}
const ordreExact = (p, i, j) => p[i] * p[j] / (1 - p[i]);                       // i premier et j deuxième
const place = (p, i) => p.reduce((a, _, j) => a + (j === i ? 0 : ordreExact(p, j, i)), p[i]); // i dans les deux premiers
const cote = q => Math.max(101, Math.round(RTP / q * 100));                // en centièmes : 245 = ×2,45
function cotes(p) {
  const g = p.map(cote), pl = p.map((_, i) => cote(place(p, i))), c = {}, o = {};
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (i !== j) { o[i + '-' + j] = cote(ordreExact(p, i, j)); if (i < j) c[i + '-' + j] = cote(ordreExact(p, i, j) + ordreExact(p, j, i)); }
  return { g, p: pl, c, o };
}
function arrivee(p, u) { // u(k) → nombre [0,1) ; renvoie les 6 chevaux du premier au dernier
  const reste = p.map((x, i) => [i, x]), out = [];
  for (let k = 0; k < N; k++) {
    const s = reste.reduce((a, r) => a + r[1], 0); let v = u(k) * s, j = 0; while (j < reste.length - 1 && v >= reste[j][1]) v -= reste[j++][1];
    out.push(reste[j][0]); reste.splice(j, 1);
  }
  return out;
}
/* un pari : { t: 'g' gagnant · 'p' placé · 'c' couplé (désordre) · 'o' couplé dans l'ordre, a, b, m } */
const coteDe = (co, b) => b.t === 'g' ? co.g[b.a] : b.t === 'p' ? co.p[b.a] : b.t === 'c' ? co.c[Math.min(b.a, b.b) + '-' + Math.max(b.a, b.b)] : co.o[b.a + '-' + b.b];
function gagne(b, arr) {
  const [x, y] = arr;
  return b.t === 'g' ? b.a === x : b.t === 'p' ? b.a === x || b.a === y : b.t === 'c' ? (b.a === x && b.b === y) || (b.a === y && b.b === x) : b.a === x && b.b === y;
}
const gainPari = (b, co, arr) => gagne(b, arr) ? Math.floor(b.m * coteDe(co, b) / 100) : 0;

/* ---------- Chorégraphie : pour chaque cheval, son avance ou son retard (en centimètres) sur l'allure du peloton à chaque repère ----------
   Au dernier repère les écarts suivent l'ordre d'arrivée et ne bougent plus : la course ne peut pas contredire le résultat. */
function choregraphie(arr, manieres, r) { // r() → nombre [0,1) déterministe
  const e = Array.from({ length: N }, () => []), fin = []; let cumul = 0;
  const serre = r() < .38; // arrivée très disputée : photo-finish
  arr.forEach((c, k) => {
    if (k) cumul += LONGUEUR * (k === 1 ? (serre ? .04 + .14 * r() : .25 + 1.15 * r() * r() + .1) : k === 2 && serre && r() < .5 ? .10 + .3 * r() : .25 + 1.0 * r());
    fin[c] = -cumul;
  });
  const rival = arr[1 + Math.floor(r() * 2.4)];                 // celui qui mène à l'entrée de la ligne droite
  for (let c = 0; c < N; c++) {
    const m = manieres[c], b = 1.6 * (r() - .5);
    // part de la course →      0   .10            .24            .40            .56
    const a = m === 0 ? [0, 1.6, 3.6, 4.4, 3.8] : m === 1 ? [0, .3, .4, .2, .3] : [0, -1.2, -3.2, -4.4, -4.0];
    for (let k = 0; k < 5; k++) e[c][k] = k ? a[k] + b * Math.min(1, k / 2) + 1.7 * (r() - .5) * Math.min(1, k / 2) : 0;
    const f = fin[c], w = e[c][4];
    e[c][5] = w * .72 + f * .28 + 2.0 * (r() - .5); e[c][6] = w * .34 + f * .66 + 1.6 * (r() - .5); e[c][7] = w * .08 + f * .92 + .5 * (r() - .5); e[c][8] = f;
  }
  const g = arr[0], tete = k => Math.max(...e.filter((_, c) => c !== g).map(x => x[k]));
  if (r() < .3) { // course menée de bout en bout : le gagnant est devant, les autres reviennent sur lui
    e[g][4] = Math.max(e[g][4], tete(4) - .5); e[g][5] = tete(5) + .6 + 1.4 * r(); e[g][6] = tete(6) + .5 + 1.2 * r(); e[g][7] = tete(7) + .2 + .5 * r();
  } else { // remontée : le rival mène jusqu'aux derniers mètres, le gagnant vient de derrière
    e[rival][5] = tete(5) + .3 + r(); e[rival][6] = tete(6) + .2 + .5 * r();
    e[g][5] = Math.min(e[g][5], tete(5) - 1.2 - 2.6 * r()); e[g][6] = Math.min(e[g][6], tete(6) - .7 - 1.4 * r()); e[g][7] = tete(7) - (.12 + .45 * r());
  }
  // un cheval ne « téléporte » pas : l'écart regagné entre deux repères est limité (on part de l'arrivée, qui est imposée)
  for (let c = 0; c < N; c++) for (let k = REPERES.length - 2; k > 0; k--) { const v = 2.3 * (REPERES[k + 1] - REPERES[k]) * C.duree; e[c][k] = Math.min(e[c][k + 1] + v, Math.max(e[c][k + 1] - v, e[c][k])); }
  return e.map(l => l.map(x => Math.round(x * 100)));
}
const reelDe = () => { // durée réelle de la course en secondes (ralenti à l'arrivée compris)
  const lent = C.avant + C.apres; return C.boites + (C.duree - C.avant) + lent / C.ralenti + C.fin;
};
const COURSE = Math.round(reelDe() * 1000);

module.exports = ctx => {
  const { io } = ctx, T = new Map(); // code de la room → champ de courses
  const salle = t => ctx.salle(t.room, 'ch'), dire = (t, ev, o) => io.to(salle(t)).emit(ev, Object.assign({ t: Date.now() }, o));
  const total = f => f.mises.reduce((a, b) => a + b.m, 0);
  const melange = (l, u) => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(u(i) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const gauss = (a, b) => Math.sqrt(-2 * Math.log(1 - a)) * Math.cos(2 * Math.PI * b);

  function programme(t, graine, n) { // partants, chances, cotes et arrivée, entièrement déduits de la graine
    const u = l => ctx.alea.u(graine, `ch:${n}:${l}`), libres = ECURIE.map((_, i) => i).filter(i => !t.reposent.has(i)), ids = melange(libres, k => u('partant' + k)).slice(0, N);
    const forces = ids.map((id, k) => ECURIE[id][5] * 1.5 + .62 * gauss(u('jour' + k), u('jourb' + k))), p = chances(forces), arr = arrivee(p, k => u('arrivee' + k));
    let q = 0; const traj = choregraphie(arr, ids.map(i => ECURIE[i][6]), () => u('allure' + q++));
    return { n, ids, p, cotes: cotes(p), arr, traj };
  }
  const note = (t, ids, arr) => arr.forEach((c, k) => { const f = t.forme[ids[c]]; f.unshift(k + 1); if (f.length > 5) f.pop(); });
  function table(room) {
    let t = T.get(room.code);
    if (!t) {
      t = { room, phase: 'repos', debut: 0, fin: 0, n: 0, la: new Map(), j: new Map(), hist: [], forme: ECURIE.map(() => []), reposent: new Set(), prog: null, der: null, cris: {}, minuterie: null, envoi: null, criT: null };
      for (let k = 0; k < 22; k++) { const g = programme(t, ctx.alea.graine(), 'a' + k); note(t, g.ids, g.arr); t.reposent = new Set(g.ids); } // les courses d'avant : elles donnent la forme récente
      T.set(room.code, t);
    }
    return t;
  }
  function fiche(t, p) {
    let f = t.j.get(p.account); if (!f) { f = { p, mises: [], pile: [], ligne: null, pret: false }; t.j.set(p.account, f); }
    f.p = p; return f;
  }
  // ce que tout le monde a le droit de voir : jamais l'arrivée ni la chorégraphie avant le départ
  const partants = t => t.prog.ids.map((id, k) => { const h = ECURIE[id]; return { id, nom: h[0], robe: h[1], blancs: h[2], casaque: h[3], motif: h[4], maniere: h[6], forme: t.forme[id].slice(0, 5), chance: Math.round(t.prog.p[k] * 1000) / 10 }; });
  const vue = (t, cle, f) => ({ nom: f.p.name, la: t.la.has(cle) ? 1 : 0, pret: f.pret ? 1 : 0, total: total(f), mises: f.mises.map(b => [b.t, b.a, b.b == null ? -1 : b.b, b.m]) });
  const joueurs = t => [...t.j].filter(([cle, f]) => t.la.has(cle) || f.mises.length).map(([cle, f]) => vue(t, cle, f));
  function tapis(t) { if (!t.envoi) t.envoi = setTimeout(() => { t.envoi = null; dire(t, 'ch-tapis', { n: t.n, joueurs: joueurs(t) }); }, 40); }
  const etat = t => ({ t: Date.now(), phase: t.phase, n: t.n, debut: t.debut, fin: t.fin, hash: t.hash, partants: t.prog ? partants(t) : [], cotes: t.prog ? t.prog.cotes : null, course: t.phase === 'course' || t.phase === 'resultat' ? { t0: t.t0, traj: t.prog.traj } : null, reglage: Object.assign({ reperes: REPERES }, C), joueurs: joueurs(t), hist: t.hist, der: t.der });

  function minuteur(t, ms, f) { clearTimeout(t.minuterie); t.minuterie = setTimeout(() => { t.minuterie = null; try { f(); } catch (e) { console.error('jeux/ch :', e); } }, ms); }
  function repos(t) { clearTimeout(t.minuterie); t.minuterie = null; t.phase = 'repos'; }

  /* ---------- Les trois temps ---------- */
  function ouvre(t) {
    if (!ctx.jouable(t.room) || !t.la.size) return repos(t);
    t.n++; t.graine = ctx.alea.graine(); t.hash = ctx.alea.hash(t.graine); t.prog = programme(t, t.graine, t.n); // tout est décidé ici, avant le premier pari
    t.phase = 'paris'; t.debut = Date.now(); t.fin = t.debut + D.paris; t.cris = {};
    for (const [cle, f] of t.j) { f.mises = []; f.pile = []; f.ligne = null; f.pret = false; if (!t.la.has(cle)) t.j.delete(cle); }
    dire(t, 'ch-ouvre', etat(t)); ctx.diffuse(t.room); minuteur(t, D.paris, () => depart(t));
  }
  function siPrets(t) {
    if (t.phase !== 'paris' || !t.la.size || ![...t.la.keys()].every(cle => { const f = t.j.get(cle); return f && f.pret; })) return;
    const fin = Math.max(Date.now() + 500, t.debut + D.mini); if (fin >= t.fin) return;
    t.fin = fin; dire(t, 'ch-presse', { fin }); minuteur(t, fin - Date.now(), () => depart(t));
  }
  function depart(t) {
    if (!ctx.jouable(t.room)) return repos(t);
    if (!t.la.size && ![...t.j.values()].some(f => f.mises.length)) return repos(t);
    t.phase = 'course'; t.debut = t.t0 = Date.now(); t.fin = t.debut + COURSE;
    for (const f of t.j.values()) if (f.mises.length) { const m = total(f); f.p.balance += m; f.ligne = ctx.engage(t.room, f.p, 'ch', m); } // déjà débité pari par pari : on ouvre juste la ligne des paris en direct
    dire(t, 'ch-depart', { n: t.n, t0: t.t0, fin: t.fin, traj: t.prog.traj, joueurs: joueurs(t) }); ctx.diffuse(t.room);
    minuteur(t, COURSE, () => resultat(t));
  }
  function solde(t, f) { // règle les paris d'un joueur sur l'arrivée
    const mise = total(f); if (!mise) return null;
    const det = f.mises.map(b => [b.t, b.a, b.b == null ? -1 : b.b, b.m, gainPari(b, t.prog.cotes, t.prog.arr)]), gain = det.reduce((a, d) => a + d[4], 0);
    ctx.regle(t.room, f.p, f.ligne, { mise, gain }); f.mises = []; f.pile = []; f.ligne = null; f.pret = false;
    return { nom: f.p.name, mise, gain, det };
  }
  function resultat(t) {
    const { arr, ids, cotes: co } = t.prog; t.phase = 'resultat'; t.debut = Date.now(); t.fin = t.debut + D.resultat;
    const gains = (t.partis || []).concat([...t.j.values()].map(f => solde(t, f)).filter(Boolean)).sort((a, b) => (b.gain - b.mise) - (a.gain - a.mise)); t.partis = [];
    note(t, ids, arr); t.reposent = new Set(ids);
    t.hist.unshift({ n: t.n, id: ids[arr[0]], nom: ECURIE[ids[arr[0]]][0], casaque: ECURIE[ids[arr[0]]][3], motif: ECURIE[ids[arr[0]]][4], cote: co.g[arr[0]] }); if (t.hist.length > HIST) t.hist.length = HIST;
    t.der = { n: t.n, arr, gains, graine: t.graine, hash: t.hash, rapports: { g: co.g[arr[0]], p: [co.p[arr[0]], co.p[arr[1]]], c: co.c[Math.min(arr[0], arr[1]) + '-' + Math.max(arr[0], arr[1])], o: co.o[arr[0] + '-' + arr[1]] } };
    dire(t, 'ch-resultat', Object.assign({ fin: t.fin, joueurs: joueurs(t), hist: t.hist }, t.der)); ctx.diffuse(t.room);
    minuteur(t, D.resultat, () => ouvre(t));
  }
  function vide(f) { f.p.balance += total(f); f.mises = []; f.pile = []; }
  function quitte(t, cle) {
    if (!t.la.delete(cle)) return; const f = t.j.get(cle); if (f) f.pret = false;
    if (t.phase === 'paris') { if (!t.la.size && ![...t.j.values()].some(x => x.mises.length)) repos(t); else siPrets(t); } // un pari posé reste valable : la course ira à son terme
    tapis(t); ctx.diffuse(t.room);
  }
  const entier = (x, max) => Number.isInteger(x) && x >= 0 && x < max;

  return {
    id: 'ch',
    voir(room) { const t = T.get(room.code); return t && t.prog && t.phase !== 'repos' ? Object.assign(['Arrivée : ' + t.prog.arr.slice(0, 3).map((c, k) => `${k + 1}. ${ECURIE[t.prog.ids[c]][0]} (n° ${c + 1})`).join(' · ')], { m: { arr: t.prog.arr.slice(0, 2) } }) : null; },
    socket(socket) {
      const agit = (ev, f) => socket.on(ev, (o = {}) => { // f(table, fiche, player, message) si le joueur est au bord de la piste et que les paris sont ouverts
        if (!o || typeof o !== 'object') return; const { room, player } = ctx.trouve(socket, o.roomCode); if (!room || !player) return;
        const t = T.get(room.code); if (!t || !t.la.has(player.account)) return;
        if (t.phase !== 'paris' || !ctx.jouable(room)) return socket.emit('ch-info', { msg: 'Les paris sont fermés pour cette course.', refus: 1 });
        if (f(t, fiche(t, player), player, o) === false) return; tapis(t); ctx.diffuse(room);
      });
      socket.on('ch-heure', (_, rep) => { if (typeof rep === 'function') rep(Date.now()); });
      socket.on('ch-entre', o => {
        const { room, player } = ctx.trouve(socket, o && o.roomCode); if (!room || !player || room.status === 'ended') return;
        const t = table(room); socket.join(salle(t)); socket.data.ch = room.code; t.la.set(player.account, socket.id); fiche(t, player);
        if (t.phase === 'repos' && ctx.jouable(room)) ouvre(t); else tapis(t);
        socket.emit('ch-etat', etat(t)); ctx.diffuse(room);
      });
      const sort = () => { const t = T.get(socket.data.ch); if (!t) return; socket.leave(salle(t)); socket.data.ch = null; for (const [cle, id] of t.la) if (id === socket.id) quitte(t, cle); };
      socket.on('ch-sort', sort); socket.on('disconnect', sort);

      agit('ch-miser', (t, f, player, { type, a, b, m }) => {
        const duo = type === 'c' || type === 'o'; if (!['g', 'p', 'c', 'o'].includes(type) || !entier(a, N) || (duo && (!entier(b, N) || a === b))) return false;
        const pari = { t: type, a, b: duo ? b : null }; if (type === 'c' && a > b) { pari.a = b; pari.b = a; }
        const deja = f.mises.find(x => x.t === pari.t && x.a === pari.a && x.b === pari.b); if (!deja && f.mises.length >= MAX_PARIS) return false;
        const n = ctx.mise(socket, player, m); if (n === null) { socket.emit('ch-info', { refus: 1 }); return false; }
        player.balance -= n; const x = deja || Object.assign(pari, { m: 0 }); x.m += n; if (!deja) f.mises.push(x); f.pile.push([x, n]); f.pret = false;
      });
      agit('ch-annuler', (t, f) => { const d = f.pile.pop(); if (!d) return false; d[0].m -= d[1]; f.p.balance += d[1]; if (d[0].m <= 0) f.mises.splice(f.mises.indexOf(d[0]), 1); f.pret = false; });
      agit('ch-effacer', (t, f) => { if (!f.mises.length) return false; vide(f); f.pret = false; });
      agit('ch-pret', (t, f, player, { on }) => { f.pret = !!on; siPrets(t); });
      // encouragements : regroupés, aucun effet sur la course
      socket.on('ch-encourager', (o = {}) => {
        const t = T.get(socket.data.ch); if (!t || t.phase !== 'course' || !o || !entier(o.c, N)) return; const { player } = ctx.trouve(socket, t.room.code); if (!player) return;
        const x = t.cris[player.name] = t.cris[player.name] || { n: 0, c: o.c }; x.c = o.c; x.n = Math.min(6, x.n + 1);
        if (!t.criT) t.criT = setTimeout(() => { t.criT = null; const l = Object.entries(t.cris).filter(([, v]) => v.n).map(([nom, v]) => [nom, v.c, v.n]); t.cris = {}; if (l.length) dire(t, 'ch-cris', { l }); }, 220);
      });
    },
    joueur(player) { for (const t of T.values()) { const f = t.j.get(player.account); if (f && f.p === player && (t.la.has(player.account) || f.mises.length)) return { la: t.la.has(player.account) ? 1 : 0, t: total(f) }; } return null; },
    enJeu(player) { for (const t of T.values()) { const f = t.j.get(player.account); if (f && f.p === player) return total(f); } return 0; },
    regler(room, player) { // départ pour de bon : pari rendu avant le départ, réglé sur l'arrivée déjà tirée pendant la course
      const t = T.get(room.code), f = t && t.j.get(player.account); if (!f) return;
      if (f.mises.length) { if (t.phase === 'course') (t.partis = t.partis || []).push(solde(t, f)); else vide(f); }
      quitte(t, player.account); t.j.delete(player.account); tapis(t);
    },
    fin(room) { // fin de session : les paris non réglés sont rendus
      const t = T.get(room.code); if (!t) return;
      for (const f of t.j.values()) if (f.mises.length) { const m = total(f); if (f.ligne) ctx.rembourse(room, f.p, f.ligne, m); else f.p.balance += m; f.mises = []; f.pile = []; f.ligne = null; }
      dire(t, 'ch-ferme', {}); this.detruire(room);
    },
    detruire(room) { const t = T.get(room.code); if (!t) return; clearTimeout(t.minuterie); clearTimeout(t.envoi); clearTimeout(t.criT); T.delete(room.code); }
  };
};
module.exports.essais = { chances, cotes, arrivee, gainPari, choregraphie, cote, C, REPERES, COURSE, ECURIE, N }; // pour les tests
