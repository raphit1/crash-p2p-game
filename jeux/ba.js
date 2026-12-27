'use strict';
/* =====================================================================
   BA.JS — baccara (punto banco), un sabot de 8 jeux par joueur, à son rythme
   -------------------------------------------------------------------------------------
   ba-entre  → ba-etat     le sabot, l'historique, et la donne en cours s'il y en a une
   ba-joue   → ba-donne    les mises sont débitées, quatre cartes face cachée (ou toute la donne si « vite »)
   ba-voir   → ba-cartes   le joueur découvre UNE carte (j0 b0 j1 b1 j2 b2) ; « tout » : toutes. Une carte non demandée n'est jamais envoyée.
   ba-fin    → ba-fin      toutes les cartes sont retournées à l'écran : les mises sont réglées (seulement maintenant, sinon le solde vendrait la mèche)
   ba-sabot  → ba-etat     nouveau sabot : la graine de l'ancien est révélée
   Équité : l'ordre des 416 cartes est fixé par une graine dont l'empreinte est affichée dès l'ouverture du sabot.
   Retour mesuré (tests) : Joueur 98,76 % · Banque 98,94 % · Égalité (9 pour 1) 95,2 % · Paires (12 pour 1) 97,1 %
   ===================================================================== */
const JEUX = 8, TOTAL = JEUX * 52, COUPE = 16; // carte de coupe : on change de sabot quand il reste moins de 16 cartes
const PAIE = { j: 2, b: 1.95, e: 10, pj: 13, pb: 13 }; // rendu pour 1 jeton misé, mise comprise (Banque : 5 % de commission sur le gain)
const CLES = Object.keys(PAIE), ORDRE = ['j0', 'b0', 'j1', 'b1', 'j2', 'b2'];

/* ---------- Règles pures (aussi utilisées par les tests) ---------- */
const rang = c => c % 13, points = c => { const r = rang(c); return r >= 9 ? 0 : r + 1; }; // 0 = As … 12 = Roi ; 10 et figures valent 0
const total = L => L.reduce((a, c) => a + points(c), 0) % 10;
const joueurTire = (j, b) => j < 8 && b < 8 && j <= 5;
// 3e carte de la Banque : v = valeur de la 3e carte du Joueur (null s'il est resté)
function banqueTire(j, b, v) {
  if (j >= 8 || b >= 8) return false; if (v === null) return b <= 5;
  return b <= 2 || (b === 3 && v !== 8) || (b === 4 && v >= 2 && v <= 7) || (b === 5 && v >= 4 && v <= 7) || (b === 6 && v >= 6 && v <= 7);
}
function distribue(tire) { // l'ordre réel : Joueur, Banque, Joueur, Banque, puis les 3es cartes
  const j = [tire()], b = [tire()]; j.push(tire()); b.push(tire());
  const tj = total(j), tb = total(b); let v = null;
  if (joueurTire(tj, tb)) { j.push(tire()); v = points(j[2]); }
  if (banqueTire(tj, tb, v)) b.push(tire());
  const fj = total(j), fb = total(b);
  return { j, b, fj, fb, g: fj > fb ? 'j' : fb > fj ? 'b' : 'e', pj: rang(j[0]) === rang(j[1]), pb: rang(b[0]) === rang(b[1]) };
}
function rendu(mises, d) { // jetons rendus (non arrondis)
  let t = 0; const m = k => mises[k] || 0;
  if (d.g === 'e') t += m('e') * PAIE.e + m('j') + m('b'); else t += m(d.g) * PAIE[d.g]; // égalité : Joueur et Banque récupèrent leur mise
  return t + (d.pj ? m('pj') * PAIE.pj : 0) + (d.pb ? m('pb') * PAIE.pb : 0);
}
function melange(u) { const p = Array.from({ length: TOTAL }, (_, i) => i % 52); for (let k = TOTAL - 1; k > 0; k--) { const i = Math.floor(u('baccara:' + k) * (k + 1)); [p[k], p[i]] = [p[i], p[k]]; } return p; }

module.exports = ctx => {
  const F = new WeakMap(); // joueur → sa table

  function ouvreSabot(f) {
    const vieux = f.graine ? { graine: f.graine, hash: f.hash, no: f.no, mains: f.mains } : null;
    f.graine = ctx.alea.graine(); f.hash = ctx.alea.hash(f.graine); f.cartes = melange(e => ctx.alea.u(f.graine, e));
    f.i = 0; f.no++; f.mains = 0; f.hist = []; f.preuve = vieux; f.d = null;
  }
  function table(player) { let f = F.get(player); if (!f) { F.set(player, f = { no: 0 }); ouvreSabot(f); } return f; }

  /* ---------- Ce que le joueur a le droit de voir ---------- */
  const presentes = d => ORDRE.filter(k => d[k[0]][+k[1]] !== undefined);
  // la 3e carte n'est annoncée qu'une fois les précédentes découvertes
  const quatre = d => ['j0', 'j1', 'b0', 'b1'].every(k => d.vu.has(k));
  const annonce = (d, k) => k[1] < 2 || (quatre(d) && (k === 'j2' || d.j[2] === undefined || d.vu.has('j2')));
  function vue(d) {
    const main = c => { const l = []; for (let i = 0; i < 3; i++) { const k = c + i; if (d[c][i] === undefined || !annonce(d, k)) break; l.push(d.vu.has(k) ? { r: rang(d[c][i]), c: Math.floor(d[c][i] / 13) } : null); } return l; };
    return { num: d.num, mises: d.mises, j: main('j'), b: main('b'), complet: presentes(d).every(k => annonce(d, k)) };
  }
  const reste = f => TOTAL - f.i;
  const etat = f => ({ no: f.no, hash: f.hash, reste: reste(f), total: TOTAL, mains: f.mains, hist: f.hist, preuve: f.preuve, der: f.der || null, donne: f.d ? vue(f.d) : null, paie: PAIE });

  function regle(room, player, f) { // paie la donne en cours
    const d = f.d, mise = d.mise, brut = rendu(d.mises, d), bas = Math.floor(brut + 1e-9);
    const gain = bas + (ctx.alea.u(f.graine, 'arrondi:' + d.num) < brut - bas ? 1 : 0); // la commission fait des demi-jetons : arrondi tiré au sort, juste en moyenne
    ctx.regle(room, player, d.ligne, { mise, gain });
    f.d = null; f.hist.push([d.g, d.fj, d.fb, d.pj ? 1 : 0, d.pb ? 1 : 0]);
    return { num: d.num, reste: reste(f), g: d.g, tj: d.fj, tb: d.fb, pj: d.pj, pb: d.pb, mise, gain, naturel: d.j.length + d.b.length === 4 && Math.max(d.fj, d.fb) >= 8 };
  }
  const toutVoir = f => { ORDRE.forEach(k => f.d.vu.add(k)); return vue(f.d); };

  return {
    id: 'ba',
    voir(room, player) {
      const f = table(player); let i = f.i; if (!f.d && reste(f) < COUPE) return ['Nouveau sabot à la prochaine donne'];
      const d = f.d || distribue(() => f.cartes[i++]);
      return Object.assign([`Gagnant : ${{ j: 'Joueur', b: 'Banque', e: 'Égalité' }[d.g]} (${d.fj} à ${d.fb})`].concat(d.pj ? ['Paire Joueur'] : [], d.pb ? ['Paire Banque'] : []), { m: { zones: [d.g].concat(d.pj ? ['pj'] : [], d.pb ? ['pb'] : []) } });
    },
    enJeu(player) { const f = F.get(player); return f && f.d ? f.d.mise : 0; },
    regler(room, player) { const f = F.get(player); if (f && f.d) regle(room, player, f); }, // la donne est déjà tirée : on la règle
    fin(room) { for (const p of room.players) { const f = F.get(p); if (f && f.d) { ctx.io.to(p.id).emit('ba-cartes', toutVoir(f)); ctx.io.to(p.id).emit('ba-fin', regle(room, p, f)); } } },
    socket(socket) {
      socket.on('ba-entre', ({ roomCode } = {}) => { const { room, player } = ctx.trouve(socket, roomCode); if (room && player) socket.emit('ba-etat', etat(table(player))); });
      socket.on('ba-joue', ({ roomCode, mises, vite } = {}) => {
        const { room, player } = ctx.trouve(socket, roomCode); if (!room || !player) return;
        if (!ctx.jouable(room)) return socket.emit('ba-refus');
        const m = {}; let somme = 0;
        for (const k of CLES) { const v = mises && mises[k]; if (v === undefined || v === 0) continue; if (!Number.isSafeInteger(v) || v < 0) return socket.emit('ba-refus'); m[k] = v; somme += v; }
        if (!somme || ctx.mise(socket, player, somme) === null) return socket.emit('ba-refus');
        const f = table(player); if (f.d) regle(room, player, f); // une donne abandonnée est réglée avant d'en ouvrir une autre
        let neuf = false; if (reste(f) < COUPE) { ouvreSabot(f); neuf = true; }
        const d = f.d = distribue(() => f.cartes[f.i++]); d.vu = new Set(); d.mises = m; d.mise = somme; d.num = ++f.mains; f.der = m;
        d.ligne = ctx.engage(room, player, 'ba', somme);
        const rep = neuf ? { sabot: etat(f) } : {};
        socket.emit('ba-donne', Object.assign(rep, vite === true ? toutVoir(f) : vue(d), { reste: reste(f) })); ctx.diffuse(room);
      });
      socket.on('ba-voir', ({ roomCode, k, num } = {}) => {
        const { room, player } = ctx.trouve(socket, roomCode), f = player && F.get(player); if (!room || !f || !f.d || f.d.num !== num) return;
        const d = f.d; if (k === 'tout') return socket.emit('ba-cartes', toutVoir(f));
        if (!ORDRE.includes(k) || d[k[0]][+k[1]] === undefined || !annonce(d, k)) return;
        d.vu.add(k); socket.emit('ba-cartes', vue(d));
      });
      socket.on('ba-fin', ({ roomCode, num } = {}) => { // « num » absent : le joueur quitte l'écran, on règle la donne en cours
        const { room, player } = ctx.trouve(socket, roomCode), f = player && F.get(player); if (!room || !f || !f.d || (num !== undefined && (f.d.num !== num || !presentes(f.d).every(k => f.d.vu.has(k))))) return;
        socket.emit('ba-fin', regle(room, player, f)); ctx.diffuse(room);
      });
      socket.on('ba-sabot', ({ roomCode } = {}) => {
        const { room, player } = ctx.trouve(socket, roomCode); if (!room || !player) return; const f = table(player);
        if (f.d) return socket.emit('error-message', 'Termine d\'abord la donne en cours.'); if (f.mains) ouvreSabot(f); socket.emit('ba-etat', Object.assign(etat(f), { neuf: true }));
      });
    }
  };
};
module.exports.regles = { distribue, rendu, total, points, melange, banqueTire, joueurTire, PAIE, TOTAL };
