'use strict';
/* =====================================================================
   TICKETS À GRATTER — cinq tickets, cinq façons de gagner
   -------------------------------------------------------------------
   • À l'achat, le serveur tire le LOT de chaque ticket (un nombre de 0 à 999 999 lu dans la table du ticket),
     puis fabrique une grille qui raconte exactement ce lot. Rien ne se décide pendant le grattage.
   • Le gain est versé quand le ticket est gratté. S'il reste des tickets non grattés quand le joueur part
     ou quand la session se termine, ils sont encaissés tout seuls : un gain n'est jamais perdu.
   • Les tables sont en millionièmes : la somme (lot × poids) / 1 000 000 EST le retour au joueur, sans arrondi
     (tous les lots sont des multiples entiers du prix).
   • Équité : l'empreinte de la graine est montrée avant l'achat ; la graine est révélée quand tout le lot de tickets est gratté.
     Ticket n° i du lot : nombre = partie entière de u(graine, "ticket:i") × 1 000 000.
   ===================================================================== */
const MILLION = 1000000, MAX_LOT = 10;

/* [multiplicateur, nombre de tickets gagnants par million] */
const TICKETS = {
  ec: { nom: 'Éclipse', lots: [[1, 170000], [2, 90000], [3, 45000], [5, 30000], [10, 12000], [25, 3600], [100, 700], [500, 130]] },
  fl: { nom: 'Les Flacons', lots: [[1, 150000], [2, 80000], [4, 40000], [8, 17000], [20, 6000], [50, 1800], [200, 425], [1000, 79]] },
  ho: { nom: 'L\'Horloger', lots: [[1, 120000], [2, 75000], [3, 40000], [5, 25000], [10, 13000], [20, 5000], [50, 1900], [200, 400], [2000, 30]] },
  co: { nom: 'La Chambre forte', lots: [[1, 110000], [2, 60000], [5, 30000], [10, 15000], [25, 5000], [50, 2200], [100, 800], [250, 280], [500, 70], [2500, 12]] },
  ex: { nom: 'L\'Expédition', lots: [[1, 150000], [5, 60000], [25, 10000], [250, 600], [5000, 26]] }
};

/* ---------- Fabrication des grilles : r = tirage déterministe [0,1), le même pour la même graine ---------- */
const pioche = (r, n) => Math.floor(r() * n);
function melange(r, t) { t = t.slice(); for (let i = t.length - 1; i > 0; i--) { const j = pioche(r, i + 1); [t[i], t[j]] = [t[j], t[i]]; } return t; }
function selon(r, poids) { let x = r() * poids.reduce((a, p) => a + p[1], 0); for (const p of poids) if ((x -= p[1]) < 0) return p[0]; return poids[0][0]; }

// Éclipse : neuf cases, soleil (1) ou lune (0). Trois soleils alignés = le lot écrit au bout de la ligne.
const LIGNES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]], LOT_LIGNE = [1, 3, 5, 2, 10, 25, 500, 100];
function grilleEc(r, m) {
  const but = m ? LOT_LIGNE.indexOf(m) : -1;
  for (;;) {
    const c = Array.from({ length: 9 }, () => (r() < .5 ? 1 : 0)); if (but >= 0) LIGNES[but].forEach(i => { c[i] = 1; });
    if (LIGNES.every((l, k) => (k === but) === l.every(i => c[i]))) return { c };
  }
}
// Les Flacons : neuf flacons, huit sortes. Trois identiques = le lot de ce flacon. Les autres sont là deux fois au plus.
const LOT_FLACON = [1, 2, 4, 8, 20, 50, 200, 1000];
function grilleFl(r, m) {
  const s = m ? LOT_FLACON.indexOf(m) : -1, sac = []; for (let k = 0; k < 8; k++) if (k !== s) sac.push(k, k);
  return { c: melange(r, melange(r, sac).slice(0, s < 0 ? 9 : 6).concat(s < 0 ? [] : [s, s, s])) };
}
// L'Horloger : deux numéros gagnants, dix numéros avec chacun son lot. Un numéro retrouvé = son lot ; les lots s'additionnent.
const BASE_HO = [1, 2, 3, 5, 10, 20, 50, 200, 2000], VOISINS_HO = [[1, 20], [2, 18], [3, 16], [5, 14], [10, 12], [20, 9], [50, 6], [200, 3], [2000, 2]];
function grilleHo(r, m) {
  let parts = []; if (m) { const o = [[m]]; BASE_HO.forEach((a, i) => BASE_HO.slice(i).forEach(b => { if (a + b === m) o.push([a, b]); })); parts = o[pioche(r, o.length)]; }
  const nums = melange(r, Array.from({ length: 60 }, (_, i) => i + 1)), g = nums.slice(0, 2), autres = nums.slice(2, 12 - parts.length);
  const L = melange(r, parts.map((p, i) => [g[i], p]).concat(autres.map(n => [n, selon(r, VOISINS_HO)])));
  return { g: melange(r, g), n: L.map(x => x[0]), l: L.map(x => x[1]) };
}
// La Chambre forte : six montants, trois identiques = ce montant, multiplié par le cadran du coffre.
const BASE_CO = [1, 2, 5, 10, 25, 50, 250], CADRAN = [[1, 50], [2, 25], [5, 15], [10, 10]];
function grilleCo(r, m) {
  let b = 0, k = selon(r, CADRAN); if (m) { k = selon(r, CADRAN.filter(c => BASE_CO.includes(m / c[0]))); b = m / k; }
  const sac = []; BASE_CO.forEach(v => { if (v !== b) sac.push(v, v); });
  return { c: melange(r, melange(r, sac).slice(0, b ? 3 : 6).concat(b ? [b, b, b] : [])), k };
}
// L'Expédition : douze lettres, six mots. Le lot dépend du nombre de mots entièrement retrouvés.
const MOTS = { 4: ['CALE', 'VENT', 'PORT', 'NORD', 'QUAI', 'PONT', 'HUNE', 'RADE', 'BAIE', 'DUNE', 'ANSE', 'PALE', 'MATS', 'CAPS', 'JADE', 'FLOT'],
  5: ['ANCRE', 'VOILE', 'PHARE', 'CARTE', 'CORDE', 'OUEST', 'ATOLL', 'MARIN', 'LAGON', 'SABLE', 'VAGUE', 'BRUME', 'PISTE', 'PROUE', 'ESCALE', 'RADEAU'].filter(m => m.length === 5),
  6: ['CORAIL', 'PIRATE', 'NAVIRE', 'COFFRE', 'PERLES', 'JONQUE', 'BALISE', 'GALION', 'VOYAGE', 'ESCALE', 'GROTTE', 'CRIQUE', 'ROCHER', 'RADEAU', 'SILLON'],
  7: ['HORIZON', 'SEXTANT', 'PALMIER', 'FALAISE', 'MISTRAL', 'EMBRUNS', 'BOUTRES', 'TORTUES', 'MOUSSON', 'SIRENES', 'CORSAIRE'].filter(m => m.length === 7) };
const ALPHABET = [...new Set(Object.values(MOTS).flat().join(''))].sort(), LOT_MOTS = { 2: 1, 3: 5, 4: 25, 5: 250, 6: 5000 };
function grilleEx(r, m) {
  const but = m ? +Object.keys(LOT_MOTS).find(k => LOT_MOTS[k] === m) : -1, tire = (l, n) => melange(r, MOTS[l]).slice(0, n);
  for (;;) {
    const mots = [...tire(4, 2), ...tire(5, 2), ...tire(6, 1), ...tire(7, 1)], ok = L => mots.filter(w => [...w].every(c => L.has(c))).length;
    if (but < 0) { const L = new Set(melange(r, ALPHABET).slice(0, 12)); if (ok(L) < 2) return { mots, lettres: melange(r, [...L]) }; continue; }
    const L = new Set(melange(r, mots).slice(0, but).join('')); if (L.size > 12 || ok(L) !== but) continue;
    for (const c of melange(r, ALPHABET)) { if (L.size >= 12) break; if (!L.has(c)) { L.add(c); if (ok(L) !== but) L.delete(c); } } // complète à douze sans finir un mot de plus
    if (L.size === 12) return { mots, lettres: melange(r, [...L]) };
  }
}
const GRILLES = { ec: grilleEc, fl: grilleFl, ho: grilleHo, co: grilleCo, ex: grilleEx };

// ce que la grille vaut vraiment, relu comme le ferait le joueur (sert aux tests : la grille ne ment jamais)
function lit(t, g) {
  const trois = c => { const n = {}; c.forEach(x => { n[x] = (n[x] || 0) + 1; }); const k = Object.keys(n).find(x => n[x] >= 3); return k === undefined ? null : +k; };
  if (t === 'ec') return LIGNES.reduce((a, l, k) => a + (l.every(i => g.c[i]) ? LOT_LIGNE[k] : 0), 0);
  if (t === 'fl') { const s = trois(g.c); return s === null ? 0 : LOT_FLACON[s]; }
  if (t === 'ho') return g.n.reduce((a, n, i) => a + (g.g.includes(n) ? g.l[i] : 0), 0);
  if (t === 'co') { const b = trois(g.c); return b === null ? 0 : b * g.k; }
  return LOT_MOTS[g.mots.filter(w => [...w].every(c => g.lettres.includes(c))).length] || 0;
}
function lotDe(t, u) { let n = Math.floor(u * MILLION); for (const [m, p] of TICKETS[t].lots) if ((n -= p) < 0) return m; return 0; }
const rtp = t => TICKETS[t].lots.reduce((a, [m, p]) => a + m * p, 0) / MILLION;

module.exports = ctx => {
  const E = new WeakMap(); // joueur → { graine, hash, lot, hist }
  const fiche = p => { let f = E.get(p); if (!f) { f = { lot: null, hist: [], preuve: null, serie: ctx.alea.entier(900000) + 100000 }; engage(f); E.set(p, f); } return f; };
  const engage = f => { f.graine = ctx.alea.graine(); f.hash = ctx.alea.hash(f.graine); };
  const reste = f => (f.lot ? f.lot.tickets.filter(t => !t.fait) : []);
  const vue = t => ({ id: t.id, i: t.i, t: t.t, mise: t.mise, mult: t.mult, gain: t.gain, serie: t.serie, g: t.g });

  function fabrique(f, t, mise, nb) {
    const lot = { graine: f.graine, hash: f.hash, t, mise, nb, serie: ++f.serie, tickets: [] };
    for (let i = 0; i < nb; i++) {
      const mult = lotDe(t, ctx.alea.u(lot.graine, 'ticket:' + i)); let k = 0;
      const g = GRILLES[t](() => ctx.alea.u(lot.graine, `ticket:${i}:${k++}`), mult);
      lot.tickets.push({ id: `${lot.serie}-${i + 1}`, i, t, mise, mult, gain: mult * mise, serie: lot.serie, g, fait: false });
    }
    f.lot = lot; engage(f);
  }
  // verse les tickets donnés (une seule ligne dans les paris en direct), révèle la graine quand le lot est fini
  function encaisse(room, player, f, L, auto) {
    if (!L.length) return;
    const mise = L.reduce((a, t) => a + t.mise, 0), gain = L.reduce((a, t) => a + t.gain, 0); L.forEach(t => { t.fait = true; });
    player.balance += mise; const ligne = ctx.engage(room, player, 'gr', mise); // le prix a déjà été débité à l'achat : on ouvre juste la ligne
    ctx.regle(room, player, ligne, { mise, gain });
    L.forEach(t => f.hist.unshift({ t: t.t, mise: t.mise, mult: t.mult })); f.hist.length = Math.min(f.hist.length, 30);
    const lot = f.lot, fini = !reste(f).length; if (fini) { f.preuve = { t: lot.t, nb: lot.nb, graine: lot.graine, hash: lot.hash, tirages: lot.tickets.map(t => Math.floor(ctx.alea.u(lot.graine, 'ticket:' + t.i) * MILLION)) }; f.lot = null; }
    ctx.io.to(player.id).emit('gr-regle', { ids: L.map(t => t.id), mise, gain, auto: auto ? 1 : 0, preuve: fini ? f.preuve : null });
  }

  return {
    id: 'gr',
    voir(room, player) {
      const f = fiche(player), g = m => (m ? '×' + m : 'perdu'), r = reste(f);
      return r.length ? ['Tickets à gratter : ' + r.map(t => g(t.mult)).join(', ')] : Object.assign(['Prochain ticket : ' + Object.keys(TICKETS).map(t => `${TICKETS[t].nom} ${g(lotDe(t, ctx.alea.u(f.graine, 'ticket:0')))}`).join(' · ')], { m: { bons: Object.keys(TICKETS).filter(t => lotDe(t, ctx.alea.u(f.graine, 'ticket:0')) > 1) } });
    },
    _test: { TICKETS, GRILLES, lit, lotDe, rtp },
    socket(socket) {
      const agit = (ev, fn) => socket.on(ev, (o = {}) => {
        if (!o || typeof o !== 'object') return;
        const { room, player } = ctx.trouve(socket, o.roomCode); if (room && player) fn(room, player, fiche(player), o);
      });
      agit('gr-etat', (room, player, f) => {
        const tables = {}; for (const t in TICKETS) tables[t] = { lots: TICKETS[t].lots, rtp: rtp(t) };
        socket.emit('gr-etat', { tables, hash: f.hash, enCours: f.lot ? { nb: f.lot.nb, hash: f.lot.hash } : null, tickets: reste(f).map(vue), hist: f.hist, preuve: f.preuve });
      });
      agit('gr-achete', (room, player, f, { t, mise, nb }) => {
        const refus = msg => { if (msg) socket.emit('error-message', msg); socket.emit('gr-refus', {}); };
        if (!ctx.jouable(room)) return refus('La partie n\'est pas en cours.');
        if (typeof t !== 'string' || !Object.prototype.hasOwnProperty.call(TICKETS, t) || !Number.isInteger(nb) || nb < 1 || nb > MAX_LOT) return refus('Ticket inconnu.');
        if (reste(f).length) return refus('Gratte d\'abord les tickets que tu as en main.');
        const prix = ctx.mise(socket, player, mise); if (prix === null) return refus();
        if (prix * nb > player.balance) return refus(`Il te faut ${(prix * nb).toLocaleString('fr-FR')} jetons pour ${nb} tickets.`);
        player.balance -= prix * nb; fabrique(f, t, prix, nb);
        socket.emit('gr-tickets', { tickets: f.lot.tickets.map(vue), nb, enCours: { nb, hash: f.lot.hash }, hash: f.hash });
        ctx.diffuse(room);
      });
      agit('gr-gratte', (room, player, f, { ids }) => {
        if (!Array.isArray(ids) || room.status === 'ended') return;
        const L = reste(f).filter(t => ids.includes(t.id)); if (!L.length) return;
        encaisse(room, player, f, L); ctx.diffuse(room);
      });
    },
    joueur(player) { const f = E.get(player), n = f ? reste(f).length : 0; return n ? { n, t: f.lot.t } : null; },
    enJeu(player) { const f = E.get(player); return f ? reste(f).reduce((a, t) => a + t.mise, 0) : 0; },
    regler(room, player) { const f = E.get(player); if (f) encaisse(room, player, f, reste(f), true); },
    fin(room) { for (const p of room.players) this.regler(room, p); }
  };
};
