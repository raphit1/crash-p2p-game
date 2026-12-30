'use strict';
/* =====================================================================
   SCENARIO-MOTEUR.JS — le déroulé du « Scénario » (Entre nous, à deux). Aucune donnée réseau ici : jeux/en.js s'en charge.
   Deux notes cachées, jamais envoyées aux joueurs :
     · la connexion (d.th) : le même choix vaut 3 points pour son thème, deux choix du même thème 1 point. Elle choisit les questions suivantes et la fin.
     · la chaleur (d.chaleur, 0 à 100) : elle monte si les deux prennent des choix chauds, MÊME DIFFÉRENTS ; elle baisse un peu si un seul suit, plus si personne ne suit.
   On part toujours d'Amical, on va au moins jusqu'à Piquant. Épicé se propose sauf si vous n'avez rien en commun : c'est là qu'on tâtonne.
   Hot et Ultra hot ne se proposent que si la chaleur suit. Chaque porte demande deux « On entre ».
   ===================================================================== */
const { SCENES, ACTES, FINS } = require('./entre-scenario');
const PAR = Object.fromEntries(SCENES.map(s => [s.id, s])), P = (...n) => n.map(x => (typeof x === 'number' ? 'P' + x : x));
// pour chaque longueur, acte par acte : les scènes de l'histoire, puis le nombre de questions glissées entre elles
const PLANS = [
  [[P(1, 3, 6, 8), 2], [P(11, 12, 15, 16), 2], [P(18, 19, 'S1'), 3], [P('S3', 'S5', 'S7'), 3], [P('S8', 'S9', 'S12'), 3], [P(25, 28), 0]],
  [[P(1, 2, 3, 5, 6, 8), 3], [P(9, 10, 11, 12, 13, 15, 16), 3], [P(18, 19, 20, 'S1', 'S2'), 4], [P('S3', 'S4', 'S5', 'S7'), 4], [P('S8', 'S9', 'S10', 'S12'), 4], [P(25, 27, 28), 0]],
  [[P(1, 2, 3, 4, 5, 6, 7, 8), 4], [P(9, 10, 11, 12, 13, 14, 15, 16, 17), 4], [P(18, 19, 20, 21, 'S1', 'S2'), 6], [P('S3', 'S4', 'S5', 'S6', 'S7'), 6], [P('S8', 'S9', 'S10', 'S11', 'S12'), 6], [P(24, 25, 26, 27, 28), 0]]
];
const LETTRE = ['A', 'Q', 'E', 'H', 'U'], CHAUD = [1, 1, 2, 2, 2], DEPART = 30, SEUIL = 46, FROID = 24;
const somme = s => s.ch.split('').reduce((a, x) => a + +x, 0), ch = (s, i) => +s.ch[i];

module.exports = hasard => { // hasard(n) : un entier de 0 à n - 1
  const melange = l => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = hasard(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function file(d) { // l'histoire garde son ordre, les questions se répartissent entre les scènes
    const [h, n] = PLANS[d.long][d.acte], q = Array(h.length).fill(0); for (let i = 0; i < n; i++) q[Math.floor((i + .5) * h.length / n) % h.length]++;
    return h.flatMap((id, i) => (i === h.length - 1 && d.acte < 5 ? [...Array(q[i]).fill('?'), id] : [id, ...Array(q[i]).fill('?')]));
  }
  const cree = (part, long, genres) => { const d = { part, long, genres, acte: 0, chaleur: DEPART, th: { h: 0, c: 0, a: 0, t: 0, d: 0 }, pas: [], pris: new Set(), pont: '', depuisPont: 9, sens: hasard(2), refus: 0, tente: 0, plus: 0 }; d.file = file(d); d.total = d.file.length; return d; };

  function question(d, deja) {
    const n = d.acte, max = Math.max(1, ...Object.values(d.th)), neuf = l => { const x = l.filter(s => !deja(s.id)); return x.length ? x : l; };
    if (d.pont) { const l = neuf(SCENES.filter(s => s.entre && !d.pris.has(s.id) && (!s.adulte || n > 1) && s.entre.includes(d.pont[0]) && s.entre.includes(d.pont[1]))); d.pont = ''; if (l.length) { d.depuisPont = 0; return l[hasard(l.length)]; } }
    let l = SCENES.filter(s => s.id[0] === LETTRE[n] && !d.pris.has(s.id)); if (!l.length) return null; l = neuf(l);
    if (d.plus > 0) { d.plus--; l = l.slice().sort((a, b) => somme(b) - somme(a)).slice(0, 5); return l[hasard(l.length)]; } // on tâte le terrain : les plus chaudes du niveau
    const ou = 1 - d.file.length / d.total, rang = l.slice().sort((a, b) => somme(a) - somme(b)); // de plus en plus chaud au fil de l'acte, et plutôt les thèmes où ils se rejoignent
    return rang.map((s, i) => [s, -Math.abs(i / rang.length - ou) * 1.6 + s.th.split('').reduce((a, x) => a + d.th[x] / max, 0) / 4 + hasard(100) / 140]).sort((a, b) => b[1] - a[1])[0][0];
  }
  // la scène suivante, ou null si l'acte est fini
  function avance(d, deja) {
    if (d.acte > 1 && d.acte < 5 && d.chaleur < FROID && d.pas.filter(p => p.acte === d.acte).length >= 4) return null; // on tâtonne sur au moins quatre choix, puis si ça ne suit plus on n'insiste pas
    if (!d.file.length) return null; const x = d.file.shift(), s = x === '?' ? question(d, deja) : PAR[x]; if (!s) return avance(d, deja);
    d.pris.add(s.id); d.depuisPont++; const [a, b] = d.part; let base = a;
    if (s.q2) { const f = s.pour && d.part.filter(k => d.genres[k] === s.pour); if (f && f.length === 1) base = f[0]; else { d.sens = 1 - d.sens; base = d.sens ? a : b; } } // chacun la voit de son côté
    const p = { s, base, r: {}, acte: d.acte }; d.pas.push(p); return p;
  }
  function note(d, p) { // p.r[k] = 0 à 3, ou null si on passe
    const [x, y] = d.part.map(k => p.r[k]), n = Math.min(d.acte, 4), s = p.s, hx = x == null ? 0 : ch(s, x), hy = y == null ? 0 : ch(s, y), seuil = CHAUD[n], c = (hx >= seuil) + (hy >= seuil);
    p.pareil = x != null && x === y; const proches = !p.pareil && x != null && y != null && s.th[x] === s.th[y];
    if (p.pareil) d.th[s.th[x]] += 3; else if (proches) d.th[s.th[x]] += 1; else if (x != null && y != null && d.acte < 5 && d.depuisPont > 3 && !s.entre) d.pont = s.th[x] + s.th[y];
    if (d.acte < 5 && somme(s) > 1) { let v = c === 2 ? (n < 3 ? 8 : 2) + (hx > seuil && hy > seuil ? 4 + (n > 2 ? 3 : 0) : 0) : c === 1 ? -4 : -8; if (x == null || y == null) v -= 3; if (d.acte === 0) v = Math.max(0, v); d.chaleur = Math.max(0, Math.min(100, d.chaleur + v)); }
  }
  const acte = (d, n) => { d.acte = n; d.file = file(d); d.total = d.file.length; d.refus = d.tente = d.plus = 0; d.pont = ''; d.depuisPont = 9; return 'acte'; };
  const encore = d => { d.plus = 3; d.file = ['?', '?', '?']; d.total = 3; return 'scene'; };
  // fin d'acte : 'acte' (on change d'acte), 'porte' (on demande), 'scene' (trois de plus) ou 'final'
  function apres(d) {
    if (d.acte === 5) return 'final'; if (d.acte === 0) return acte(d, 1); if (d.acte === 4) return acte(d, 5);
    if (d.chaleur >= SEUIL || d.acte === 1 && !d.refus && d.pas.filter(p => p.pareil).length >= 2) return 'porte'; // Épicé se propose dès qu'il y a un peu de commun ; plus haut, il faut que la chaleur suive
    if (!d.tente && d.chaleur >= FROID && !d.refus) { d.tente = 1; return encore(d); } return acte(d, 5);
  }
  function porte(d, v) { // v = [2 on entre, 1 pas tout de suite, 0 on reste]
    if (v.every(x => x === 2)) { d.chaleur = Math.max(48, Math.min(56, d.chaleur)); return acte(d, d.acte + 1); }
    if (v.includes(0) || d.refus) return acte(d, 5); d.refus = 1; return encore(d);
  }
  function fin(d) {
    const pareils = d.pas.filter(p => p.pareil), t = Object.entries(d.th).sort((a, b) => b[1] - a[1])[0][0];
    /* choix différents révélés à la fin :
       · Ultra hot : tout, sauf si l'un des deux a dit non (chaleur 0) ou passé · Hot : si les deux choix sont chauds · Piquant et Épicé : chauds tous les deux et au même niveau, à un cran près
       La porte de Hot et celle d'Ultra hot l'annoncent avant : il a fallu deux « On entre ». Quand un seul dit non, rien n'apparaît, même pas la question. */
    const chauds = d.pas.filter(p => { if (p.pareil || p.s.id[0] === 'A') return false; const [x, y] = d.part.map(k => p.r[k]); if (x == null || y == null) return false; if (p.acte === 4) return ch(p.s, x) > 0 && ch(p.s, y) > 0; if (p.acte === 3) return ch(p.s, x) >= 2 && ch(p.s, y) >= 2; return ch(p.s, x) >= 2 && ch(p.s, y) >= 2 && Math.abs(ch(p.s, x) - ch(p.s, y)) <= 1; });
    return { pareils, chauds, fin: FINS[pareils.length >= Math.max(3, d.pas.length * .15) ? t : 0], th: Object.assign({}, d.th), haut: d.haut || 0 };
  }
  return { cree, avance, note, apres, porte, fin, ACTES, chaudDe: p => p.pareil && ch(p.s, p.r[Object.keys(p.r)[0]]) >= 2 };
};
