'use strict';
/* =====================================================================
   SCENARIO-MOTEUR.JS — le déroulé du « Scénario » (Entre nous, à deux). Aucune donnée réseau ici : jeux/en.js s'en charge.
   Douze chapitres (film-donnees.js). Chacun : un film → des questions dans la tête → le retour à l'histoire → parfois une porte.
   Deux notes cachées, jamais envoyées aux joueurs :
     · la connexion (d.th) : le même choix vaut 3 points pour son thème, deux choix du même thème 1 point. Elle choisit les questions suivantes et la fin.
     · la chaleur (d.chaleur, 0 à 100) : elle monte si les deux prennent des choix chauds, MÊME DIFFÉRENTS ; elle baisse un peu si un seul suit, plus si personne ne suit.
   Et des pistes (d.pi), une fiche par joueur : vers quoi penchent ses réponses (les mots, les mains, faire durer, mener…).
     · deux réponses différentes mais qui penchent pareil, ou presque (les mains et la bouche, mener et se laisser faire : VOISINES), sont « proches » : ça compte, et ça se verra à la fin ;
     · on creuse la piste que vous avez en commun, un cran plus loin à chaque fois, et on en change dès que l'un des deux n'accroche pas.
   Ça avance ou ça s'arrête, ça ne tourne pas en rond :
     · dans un chapitre, les questions vont de la plus douce à la plus chaude ; à partir d'Épicé, si vous êtes clairement d'accord, on n'insiste pas, l'histoire reprend ;
     · si ça hésite en fin d'acte, trois questions de plus, une seule fois ; si ça ne suit plus après quatre choix, on part vers l'aube.
   On va au moins jusqu'à Piquant. Épicé se propose sauf si vous n'avez rien en commun. Hot et Ultra hot ne se proposent que si la chaleur suit. Chaque porte demande deux « On entre ».
   ===================================================================== */
const { SCENES, ACTES, FINS } = require('./entre-scenario'), { CHAPITRES } = require('./film-donnees'), { QUESTIONS, PISTES } = require('./film-questions');
const PAR = Object.fromEntries(SCENES.map(s => [s.id, s]));
const VERS = { h: 'j', c: 'm', a: 'i', t: 'c', d: 'p' }, L = Object.keys(PISTES), VOISINES = new Set('pb pi pt tb ar at ca cm ji jm gl gp la lc rm rt br lt gm'.split(' ').flatMap(x => [x, x[1] + x[0]])); // les anciennes questions n'ont qu'un thème : on en déduit la piste
const NB = [3, 5, 7], CHAUD = [1, 1, 2, 2, 2], DEPART = 30, SEUIL = 46, FROID = 24; // NB : questions par chapitre, selon la longueur choisie
const somme = s => s.ch.split('').reduce((a, x) => a + +x, 0), ch = (s, i) => +s.ch[i];

module.exports = hasard => { // hasard(n) : un entier de 0 à n - 1
  function ouvre(d, i) { // un chapitre : la première scène de l'histoire ouvre, la dernière ferme, les questions sont entre les deux
    const C = CHAPITRES[i], F = C.fixe, f = d.long === 2 || F.length < 3 && d.long ? F.slice() : !d.long && i && C.acte < 5 ? [F[F.length - 1]] : [F[0], F[F.length - 1]], n = Math.max(0, NB[d.long] - f.length); d.chap = i; if (C.acte !== d.acte) { d.acte = C.acte; d.refus = d.tente = 0; } if (d.acte < 5) d.haut = Math.max(d.haut, d.acte);
    const q = d.acte === 5 ? [] : Array(n).fill('?'); d.file = f.length > 2 ? [f[0], ...q.slice(0, 2), f[1], ...q.slice(2), f[2]] : f.length > 1 ? [f[0], ...q, f[1]] : [...q, f[0]]; d.total = d.file.length; d.plus = 0; d.pont = ''; d.pontFait = 0; d.debut = d.pas.length; return 'film';
  }
  const cree = (part, long, genres) => { const d = { part, long, genres, acte: 0, haut: 0, chaleur: DEPART, th: { h: 0, c: 0, a: 0, t: 0, d: 0 }, pas: [], pris: new Set(), sens: hasard(2), refus: 0, tente: 0, pi: Object.fromEntries(part.map(k => [k, Object.fromEntries(L.map(x => [x, 0]))])), mort: {}, axes: [] }; ouvre(d, 0); return d; };
  const chaudDe = p => p.pareil && ch(p.s, p.r[Object.keys(p.r)[0]]) >= 2, faits = d => d.pas.length - d.debut;
  const froid = d => d.acte > 1 && d.acte < 5 && d.chaleur < FROID && d.pas.filter(p => p.acte === d.acte).length >= 4; // on tâtonne sur au moins quatre choix, puis si ça ne suit plus on n'insiste pas

  function question(d, deja) {
    const n = d.acte, max = Math.max(1, ...Object.values(d.th)), neuf = l => { const x = l.filter(s => !deja(s.id)); return x.length ? x : l; };
    if (d.pont && !d.pontFait) { const l = neuf(SCENES.filter(s => s.entre && !d.pris.has(s.id) && (!s.adulte || n > 1) && s.entre.includes(d.pont[0]) && s.entre.includes(d.pont[1]))); d.pont = ''; if (l.length) { d.pontFait = 1; return l[hasard(l.length)]; } } // un pont entre deux envies différentes, une fois par chapitre
    if (n < 5 && (n || hasard(2)) && !(d.vieille === d.chap ? 0 : d.long && faits(d) > 2 && hasard(3) === 0)) { const q = pense(d, neuf); if (q) return q; } d.vieille = d.chap; // une question d'ambiance au plus par chapitre, le reste se passe dans la tête
    let l = CHAPITRES[d.chap].pool.map(i => PAR[i]).filter(s => !d.pris.has(s.id)); if (!l.length) return pense(d, neuf); l = neuf(l);
    if (d.plus > 0) return l.slice().sort((a, b) => somme(b) - somme(a)).slice(0, 5)[hasard(Math.min(5, l.length))]; // on tâte le terrain : les plus chaudes du chapitre
    const ou = 1 - d.file.length / d.total, rang = l.slice().sort((a, b) => somme(a) - somme(b)); // de plus en plus chaud au fil du chapitre, et plutôt les thèmes où ils se rejoignent
    return rang.map((s, i) => [s, -Math.abs(i / rang.length - ou) * 1.6 + s.th.split('').reduce((a, x) => a + d.th[x] / max, 0) / 4 + hasard(100) / 140]).sort((a, b) => b[1] - a[1])[0][0];
  }
  // ce que les deux ont en commun sur une piste ; mener et se laisser faire se répondent
  function commun(d, x) { const [a, b] = d.part.map(k => d.pi[k]); if (x === 'g' || x === 'l') return Math.max(Math.min(a.g, b.l), Math.min(a.l, b.g), Math.min(a.g + a.l, b.g + b.l) * .5); return Math.min(a[x], b[x]) + .3 * L.reduce((s, y) => s + (VOISINES.has(x + y) ? Math.min(a[x], b[y]) + Math.min(a[y], b[x]) : 0), 0) / 3; }
  const meneuse = d => L.map(x => [x, commun(d, x)]).sort((a, b) => b[1] - a[1])[0];
  // une question dans la tête : d'abord « est-ce que l'autre m'attire ? », puis on creuse la piste commune, sinon on en cherche une
  function pense(d, neuf) {
    const n = Math.min(d.acte, 4), l = QUESTIONS.filter(q => q.niv === n && !d.pris.has(q.id)); if (!l.length) return null; const vues = neuf(l), libre = vues.length ? vues : l, tire = a => a[hasard(a.length)];
    if (d.sonde !== d.chap || d.plus === 3) { const x = libre.filter(q => q.axe === 'x'); if (x.length) { d.sonde = d.chap; return tire(x); } }
    const der = d.axes.slice(-2), autres = libre.filter(q => q.axe !== 'x' && !(der.length === 2 && der.every(a => a === q.axe))), l2 = autres.length ? autres : libre, fait = x => d.axes.filter(a => a === x).length;
    return l2.map(q => [q, commun(d, q.axe) * .55 - (d.mort[q.axe] || 0) * 2.2 - fait(q.axe) * .35 + hasard(100) / 70]).sort((a, b) => b[1] - a[1])[0][0];
  }
  // la question suivante, ou null si le chapitre est fini
  function avance(d, deja) {
    if (froid(d)) return null; const der = d.pas.slice(-2);
    if (d.acte > 1 && !d.plus && faits(d) >= 2 && der.every(p => p.acte === d.acte && chaudDe(p))) d.file = d.file.filter(x => x !== '?'); // d'accord deux fois de suite, et chaud : l'histoire reprend
    if (!d.file.length) return null; const x = d.file.shift(), s = x === '?' ? question(d, deja) : PAR[x]; if (!s) return avance(d, deja);
    d.pris.add(s.id); const [a, b] = d.part; let base = a;
    if (s.q2) { const f = s.pour && d.part.filter(k => d.genres[k] === s.pour); if (f && f.length === 1) base = f[0]; else { d.sens = 1 - d.sens; base = d.sens ? a : b; } } // chacun la voit de son côté
    if (d.plus > 0 && x === '?') d.plus--; if (s.axe && s.axe !== 'x') d.axes.push(s.axe); const p = { s, base, r: {}, acte: d.acte, chap: d.chap }; d.pas.push(p); return p;
  }
  function note(d, p) { // p.r[k] = 0 à 3, ou null si on passe
    const [x, y] = d.part.map(k => p.r[k]), n = Math.min(d.acte, 4), s = p.s, hx = x == null ? 0 : ch(s, x), hy = y == null ? 0 : ch(s, y), seuil = CHAUD[n], c = (hx >= seuil) + (hy >= seuil);
    const [u, v_] = d.part.map(k => { const i = p.r[k]; return i == null ? 'n' : s.pi ? (s.pi2 && p.base !== k ? s.pi2 : s.pi)[i] : VERS[s.th[i]]; }), poids = s.axe === 'x' ? 1.5 : 1;
    [[d.part[0], u, hx], [d.part[1], v_, hy]].forEach(([k, w, h]) => { if (w !== 'n' && h) d.pi[k][w] += h * poids; });
    p.pareil = x != null && x === y; const memeSens = u !== 'n' && u === v_ || VOISINES.has(u + v_), proches = !p.pareil && x != null && y != null && (memeSens || s.th[x] === s.th[y] && !s.pi);
    p.proche = !p.pareil && x != null && y != null && memeSens && hx > 0 && hy > 0 && Math.abs(hx - hy) < 2; // pas la même réponse, mais la même envie
    if (s.axe) { if (hx && hy) d.mort[s.axe] = 0; else if (n) d.mort[s.axe] = (d.mort[s.axe] || 0) + 1; }
    if (p.pareil) d.th[s.th[x]] += 3; else if (proches) d.th[s.th[x]] += 1; else if (x != null && y != null && d.acte < 5 && !s.entre) d.pont = s.th[x] + s.th[y];
    if (d.acte < 5 && somme(s) > 1) { let v = c === 2 ? (n < 3 ? 8 : 2) + (hx > seuil && hy > seuil ? 4 + (n > 2 ? 3 : 0) : 0) : c === 1 ? -4 : -8; if (p.proche) v += 3; if (x == null || y == null) v -= 3; v = Math.round(v * poids); if (d.acte === 0) v = Math.max(0, v); d.chaleur = Math.max(0, Math.min(100, d.chaleur + v)); }
  }
  // ce qui s'est joué depuis le dernier retour
  function recent(d) { const l = d.pas.slice(d.debut); d.debut = d.pas.length; return l; }
  const encore = d => { d.plus = 3; d.file = ['?', '?', '?']; d.total = 3; d.pontFait = 1; return 'scene'; }, aube = d => ouvre(d, CHAPITRES.length - 1), suivant = d => ouvre(d, d.chap + 1);
  // fin de chapitre : 'film' (chapitre suivant), 'porte' (on demande), 'scene' (trois questions de plus) ou 'final'
  function apres(d) {
    if (d.chap === CHAPITRES.length - 1) return 'final'; if (froid(d)) return aube(d);
    if (CHAPITRES[d.chap + 1].acte === d.acte || d.acte === 0 || d.acte === 4) return suivant(d);
    if (d.chaleur >= [0, SEUIL, 50, 55][d.acte] || d.acte === 1 && !d.refus && d.pas.filter(p => p.pareil || p.proche).length >= 2) return 'porte'; // Épicé se propose dès qu'il y a un peu de commun ; plus haut, il faut que la chaleur suive
    if (!d.tente && !d.refus && (d.chaleur >= FROID)) { d.tente = 1; return encore(d); } return aube(d);
  }
  function porte(d, v) { // v = [2 on entre, 1 pas tout de suite, 0 on reste]
    if (v.every(x => x === 2)) { d.chaleur = Math.max(48, Math.min(56, d.chaleur)); return suivant(d); }
    if (v.includes(0) || d.refus) return aube(d); d.refus = 1; return encore(d);
  }
  function fin(d) {
    const pareils = d.pas.filter(p => p.pareil), t = Object.entries(d.th).sort((a, b) => b[1] - a[1])[0][0];
    /* choix différents révélés à la fin :
       · Ultra hot : tout, sauf si l'un des deux a dit non (chaleur 0) ou passé · Hot : si les deux choix sont chauds · Piquant et Épicé : chauds tous les deux et au même niveau, à un cran près
       La porte de Hot et celle d'Ultra hot l'annoncent avant : il a fallu deux « On entre ». Quand un seul dit non, rien n'apparaît, même pas la question. */
    const chauds = d.pas.filter(p => { if (p.pareil || p.s.id[0] === 'A') return false; const [x, y] = d.part.map(k => p.r[k]); if (x == null || y == null) return false; if (p.acte === 4) return ch(p.s, x) > 0 && ch(p.s, y) > 0; if (p.acte === 3) return ch(p.s, x) >= 2 && ch(p.s, y) >= 2; return ch(p.s, x) >= 2 && ch(p.s, y) >= 2 && Math.abs(ch(p.s, x) - ch(p.s, y)) <= 1; });
    const proches = d.pas.filter(p => p.proche && !chauds.includes(p)), [pi, pv] = meneuse(d);
    return { pareils, chauds, proches, piste: pv >= 2 ? { n: PISTES[pi === 'l' ? 'g' : pi], cle: pi === 'l' ? 'g' : pi } : null, fin: FINS[pareils.length >= Math.max(3, d.pas.length * .15) ? t : 0], th: Object.assign({}, d.th), haut: d.haut || 0 };
  }
  return { cree, avance, note, recent, froid, meneuse, apres, porte, fin, ACTES, CHAPITRES, chaudDe };
};
