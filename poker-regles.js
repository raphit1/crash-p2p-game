/* =====================================================================
   POKER-REGLES.JS — Texas Hold'em no-limit, fonctions pures (aucune minuterie, aucun réseau)
   ---------------------------------------------------------------------
   Une carte = un entier 0..51 : rang = c >> 2 (0 = 2 … 12 = as), couleur = c & 3 (0 ♠ · 1 ♥ · 2 ♦ · 3 ♣).
     evalue(cartes)      force de la meilleure main de 5 cartes parmi 5 à 7 (entier, plus grand = meilleur)
     nom(force)          « Full aux dames par les rois »
     cinq(cartes)        les 5 cartes qui font la main
     melange(graine)     paquet mélangé, vérifiable · preuve(graine, paquet) : empreintes carte par carte
     nouvelleMain(...)   le déroulé d'une main : options(), joue(), rue suivante, partage()
     equites(...)        chances de gagner quand les cartes sont sur table
     decide(vue, profil) le choix d'un robot (il ne voit que ce qu'un joueur verrait à sa place)
   ===================================================================== */
'use strict';
const crypto = require('crypto');

/* ---------- 1. Évaluateur ---------- */
const HAUTE = 0, PAIRE = 1, DEUX = 2, BRELAN = 3, SUITE = 4, COULEUR = 5, FULL = 6, CARRE = 7, QUINTE = 8;
const NB = new Uint8Array(8192), SUITES = new Uint8Array(8192), TOP5 = new Int32Array(8192);
for (let m = 1; m < 8192; m++) {
    let n = 0, t = 0;
    for (let r = 12; r >= 0; r--) if (m >> r & 1) { if (n < 5) t |= r << (16 - 4 * n); n++; }
    NB[m] = n; TOP5[m] = t;
    for (let h = 12; h >= 4; h--) if ((m >> (h - 4) & 31) === 31) { SUITES[m] = h; break; }
    if (!SUITES[m] && (m & 0x100f) === 0x100f) SUITES[m] = 3; // as, 2, 3, 4, 5 : le 5 est la plus haute
}
const haut = m => 31 - Math.clz32(m);
// a, b, c, d : un masque de 13 bits par couleur
function force(a, b, c, d) {
    const tous = a | b | c | d;
    const f = NB[a] > 4 ? a : NB[b] > 4 ? b : NB[c] > 4 ? c : NB[d] > 4 ? d : 0;
    if (f && SUITES[f]) return QUINTE << 20 | SUITES[f] << 16;
    const ab = a & b, cd = c & d, quatre = ab & cd;
    if (quatre) { const q = haut(quatre); return CARRE << 20 | q << 16 | haut(tous & ~(1 << q)) << 12; }
    const paires = ab | cd | ((a | b) & (c | d)), trois = (ab & (c | d)) | (cd & (a | b));
    if (trois) { const t = haut(trois), p = paires & ~(1 << t); if (p) return FULL << 20 | t << 16 | haut(p) << 12; }
    if (f) return COULEUR << 20 | TOP5[f];
    if (SUITES[tous]) return SUITE << 20 | SUITES[tous] << 16;
    if (trois) { const t = haut(trois); return BRELAN << 20 | t << 16 | (TOP5[tous & ~(1 << t)] >> 12) << 8; }
    if (paires) {
        const p = haut(paires), q = paires & ~(1 << p);
        if (q) { const s = haut(q); return DEUX << 20 | p << 16 | s << 12 | haut(tous & ~(1 << p | 1 << s)) << 8; }
        return PAIRE << 20 | p << 16 | (TOP5[tous & ~(1 << p)] >> 8) << 4;
    }
    return TOP5[tous];
}
const M = new Int32Array(4);
function evalue(cartes) {
    M[0] = M[1] = M[2] = M[3] = 0;
    for (let i = 0; i < cartes.length; i++) M[cartes[i] & 3] |= 1 << (cartes[i] >> 2);
    return force(M[0], M[1], M[2], M[3]);
}

/* ---------- 2. Écrire une main en français ---------- */
const RANGS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'valet', 'dame', 'roi', 'as'];
const pluriel = r => (r < 9 || r === 12 ? RANGS[r] : RANGS[r] + 's');
const de = r => (r === 12 ? 'd\'as' : 'de ' + pluriel(r));
const au = r => (r === 12 ? 'à l\'as' : r === 10 ? 'à la dame' : 'au ' + RANGS[r]);
function nom(f) {
    const c = f >> 20, a = f >> 16 & 15, b = f >> 12 & 15;
    switch (c) {
        case QUINTE: return a === 12 ? 'Quinte flush royale' : 'Quinte flush ' + au(a);
        case CARRE: return 'Carré ' + de(a);
        case FULL: return `Full aux ${pluriel(a)} par les ${pluriel(b)}`;
        case COULEUR: return 'Couleur ' + au(a);
        case SUITE: return 'Suite ' + au(a);
        case BRELAN: return 'Brelan ' + de(a);
        case DEUX: return `Deux paires, ${pluriel(a)} et ${pluriel(b)}`;
        case PAIRE: return 'Paire ' + de(a);
        default: return 'Hauteur ' + RANGS[a];
    }
}
// avant le flop : « Paire de dames », « As et roi, même couleur »
function nomDepart([x, y]) {
    const a = Math.max(x >> 2, y >> 2), b = Math.min(x >> 2, y >> 2);
    if (a === b) return 'Paire ' + de(a);
    const t = RANGS[a] + ' et ' + RANGS[b]; return t[0].toUpperCase() + t.slice(1) + ((x & 3) === (y & 3) ? ', même couleur' : '');
}
// les 5 cartes de la meilleure main (pour les mettre en valeur à l'écran)
function cinq(cartes) {
    if (cartes.length <= 5) return cartes.slice();
    const but = evalue(cartes), n = cartes.length;
    for (let i = 0; i < n; i++) {
        if (n === 6) { const s = cartes.filter((_, k) => k !== i); if (evalue(s) === but) return s; continue; }
        for (let j = i + 1; j < n; j++) { const s = cartes.filter((_, k) => k !== i && k !== j); if (evalue(s) === but) return s; }
    }
    return cartes.slice(0, 5);
}

/* ---------- 3. Mélange vérifiable ---------- */
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const hmac = (g, t) => crypto.createHmac('sha256', g).update(t).digest('hex');
const u = (g, t) => parseInt(hmac(g, t).slice(0, 13), 16) / 4503599627370496;
// Fisher-Yates : chaque échange est tiré par HMAC-SHA256(graine, « carte:i »)
function melange(graine) {
    const p = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = Math.floor(u(graine, 'carte:' + i) * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
    return p;
}
/* Preuve carte par carte : avant la main on publie UNE empreinte qui fixe les 52 cartes ; après la main on ouvre seulement
   les cartes déjà vues. On vérifie tout sans jamais montrer les cartes que quelqu'un a jetées sans les montrer.
   feuille i = SHA-256(« i:carte:sel ») · sel = HMAC(graine, « sel:i ») · empreinte = SHA-256(toutes les feuilles bout à bout) */
function preuve(graine, paquet) {
    const sels = paquet.map((_, i) => hmac(graine, 'sel:' + i).slice(0, 32)), feuilles = paquet.map((c, i) => sha(i + ':' + c + ':' + sels[i]));
    return { sels, feuilles, empreinte: sha(feuilles.join('')) };
}

/* ---------- 4. Une main ----------
   joueurs : [{ s (siège), tapis }] dans l'ordre de parole après le flop ; le DERNIER de la liste a le bouton.
   À deux, le bouton est la petite blind : il parle en premier avant le flop, en dernier ensuite. */
function nouvelleMain({ joueurs, pb, gb, paquet }) {
    const n = joueurs.length, h = {
        j: joueurs.map(x => ({ s: x.s, tapis: x.tapis, mise: 0, total: 0, couche: false, aJoue: false, cartes: null, der: null })),
        pb, gb, paquet, table: [], rue: 0, haut: gb, pas: gb, tour: -1, agresseur: -1, finie: false, rendu: null
    };
    for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) (h.j[i].cartes = h.j[i].cartes || []).push(paquet[k * n + i]);
    h.iPb = n === 2 ? 1 : 0; h.iGb = n === 2 ? 0 : 1;
    verse(h.j[h.iPb], pb); verse(h.j[h.iGb], gb);
    h.tour = cherche(h, n === 2 ? 1 : 2 % n);
    if (h.tour < 0) finDeRue(h);
    return h;
}
const verse = (p, m) => { m = Math.min(m, p.tapis); p.tapis -= m; p.mise += m; p.total += m; return m; };
const vivants = h => h.j.filter(p => !p.couche);
const decideurs = h => h.j.filter(p => !p.couche && p.tapis > 0); // ceux qui peuvent encore choisir
// ce qu'il faut atteindre pour rester dans le coup (seul face à des tapis : inutile de dépasser le plus gros)
function plafond(h, p) {
    const autres = h.j.filter(q => q !== p && !q.couche);
    return autres.every(q => q.tapis === 0) ? Math.min(h.haut, Math.max(0, ...autres.map(q => q.mise))) : h.haut;
}
const doitJouer = (h, p) => !p.couche && p.tapis > 0 && (p.mise < plafond(h, p) || (!p.aJoue && decideurs(h).length > 1));
function cherche(h, depuis) {
    if (vivants(h).length < 2) return -1;
    for (let k = 0; k < h.j.length; k++) { const i = (depuis + k) % h.j.length; if (doitJouer(h, h.j[i])) return i; }
    return -1;
}
/** ce que le joueur i a le droit de faire maintenant ; null si ce n'est pas à lui */
function options(h, i = h.tour) {
    const p = h.j[i]; if (!p || h.finie || i !== h.tour) return null;
    const but = plafond(h, p), suivre = Math.min(p.tapis, Math.max(0, but - p.mise)), max = p.mise + p.tapis;
    // une relance « à tapis » trop petite ne rouvre pas les enchères : qui a déjà parlé ne peut alors que suivre ou se coucher
    const face = h.j.some((q, k) => k !== i && !q.couche && q.tapis > 0);
    const rouvert = !p.aJoue || h.haut - p.mise >= h.pas, peut = rouvert && face && max > h.haut;
    return { check: but <= p.mise, suivre, relance: peut, min: peut ? Math.min(max, h.haut + h.pas) : 0, max: peut ? max : 0, ouvre: h.haut === 0 };
}
/** a : 'couche' | 'check' | 'suit' | 'relance' (total = mise totale visée sur cette rue). Renvoie l'action jouée, ou null si elle est interdite. */
function joue(h, a, total) {
    const i = h.tour, p = h.j[i], o = options(h); if (!o) return null;
    let r;
    if (a === 'couche') { p.couche = true; r = { a, montant: 0 }; }
    else if (a === 'check') { if (!o.check) return null; r = { a, montant: 0 }; }
    else if (a === 'suit') { if (o.check || !o.suivre) return null; r = { a, montant: verse(p, o.suivre) }; }
    else if (a === 'relance') {
        total = Math.floor(Number(total)); if (!o.relance || !Number.isFinite(total) || total < o.min || total > o.max) return null;
        const ouvre = h.haut === 0, m = verse(p, total - p.mise);
        if (total - h.haut >= h.pas) h.pas = total - h.haut;
        h.haut = total; h.agresseur = i; r = { a: ouvre ? 'mise' : 'relance', montant: m };
    } else return null;
    p.aJoue = true; r.i = i; r.s = p.s; r.total = p.mise; r.tapis = p.tapis === 0 && !p.couche; p.der = r.a;
    if (h.rue === 0 && (r.a === 'relance')) h.relances = (h.relances || 0) + 1;
    h.tour = cherche(h, i + 1);
    if (h.tour < 0) finDeRue(h);
    return r;
}
// fin d'un tour d'enchères : on rend ce que personne n'a suivi, les mises vont au pot
function finDeRue(h) {
    h.tour = -1;
    const t = h.j.map(p => p.total).sort((a, b) => b - a), p = h.j.find(q => q.total === t[0]);
    h.rendu = null;
    if (t[0] > t[1] && !p.couche) { const e = t[0] - t[1]; p.total -= e; p.mise -= e; p.tapis += e; h.rendu = { s: p.s, montant: e }; }
    h.j.forEach(q => { q.mise = 0; q.aJoue = false; });
    h.haut = 0; h.pas = h.gb;
    if (vivants(h).length < 2) h.finie = true;
    else if (h.rue === 3) h.finie = true;
    else h.attendRue = true;
}
/** le joueur i s'en va : il se couche tout de suite, même hors de son tour (un joueur à tapis, lui, reste dans le coup). true si c'est fait. */
function abandonne(h, i) {
    const p = h.j[i]; if (h.finie || p.couche || p.tapis === 0) return false;
    p.couche = true; p.der = 'couche';
    if (vivants(h).length < 2) { if (h.attendRue) { h.attendRue = false; h.finie = true; } else finDeRue(h); }
    else if (h.tour >= 0 && !doitJouer(h, h.j[h.tour])) { h.tour = cherche(h, h.tour); if (h.tour < 0) finDeRue(h); }
    return true;
}
/** plus personne ne peut miser : les cartes sont retournées et le tableau se termine tout seul */
const aTapis = h => !h.finie && vivants(h).length > 1 && decideurs(h).length < 2;
/** pose le flop, la turn ou la river ; renvoie les cartes posées */
function rueSuivante(h) {
    if (!h.attendRue) return null;
    h.attendRue = false; h.rue++; h.rendu = null; h.agresseur = -1;
    const k = h.j.length * 2 + h.table.length, c = h.paquet.slice(k, k + (h.rue === 1 ? 3 : 1));
    h.table.push(...c);
    h.tour = aTapis(h) ? -1 : cherche(h, 0);
    if (h.tour < 0) { if (h.rue === 3) h.finie = true; else h.attendRue = true; }
    return c;
}
/** pots (principal puis annexes) : [{ montant, ayants: [indices] }] */
function pots(h, avecMises = true) {
    const mis = p => p.total - (avecMises ? 0 : p.mise), V = vivants(h), niveaux = [...new Set(V.map(mis))].filter(x => x > 0).sort((a, b) => a - b), out = [];
    let bas = 0;
    niveaux.forEach((niv, k) => {
        const fin = k === niveaux.length - 1 ? Infinity : niv; // le dernier pot ramasse tout ce qui reste
        const m = h.j.reduce((a, p) => a + Math.max(0, Math.min(mis(p), fin) - bas), 0);
        const ayants = h.j.map((p, i) => i).filter(i => !h.j[i].couche && mis(h.j[i]) >= niv);
        out.push({ montant: m, ayants }); bas = niv;
    });
    if (!out.length) { const m = h.j.reduce((a, p) => a + mis(p), 0); if (m) out.push({ montant: m, ayants: h.j.map((p, i) => i).filter(i => !h.j[i].couche) }); }
    return out;
}
/** partage final : gains par joueur, jetons impairs au premier gagnant à gauche du bouton */
function partage(h) {
    const V = vivants(h), abattage = V.length > 1;
    const forces = h.j.map(p => (p.couche || !abattage ? -1 : evalue(p.cartes.concat(h.table)))), gains = h.j.map(() => 0);
    const P = pots(h).map(pot => {
        let g = pot.ayants;
        if (abattage) { const best = Math.max(...pot.ayants.map(i => forces[i])); g = pot.ayants.filter(i => forces[i] === best); }
        const part = Math.floor(pot.montant / g.length); let reste = pot.montant - part * g.length;
        const parts = g.map(i => { const m = part + (reste > 0 ? 1 : 0); if (reste > 0) reste--; gains[i] += m; return m; });
        return { montant: pot.montant, gagnants: g, parts };
    });
    return { abattage, forces, gains, pots: P };
}
/** ordre d'abattage : le dernier à avoir relancé montre en premier, sinon le premier à gauche du bouton */
function ordreAbattage(h) {
    const n = h.j.length, d = h.agresseur >= 0 && !h.j[h.agresseur].couche ? h.agresseur : 0;
    return Array.from({ length: n }, (_, k) => (d + k) % n).filter(i => !h.j[i].couche);
}

/* ---------- 5. Chances de gagner, cartes sur table ---------- */
/** mains : [[c, c], …] · renvoie [{ g: part de victoires, n: part d'égalités }] (exact dès le flop, échantillon avant) */
function equites(mains, table, morts = [], tirages = 6000, rnd = Math.random) {
    const n = mains.length, vu = new Set([].concat(...mains, table, morts)), reste = [];
    for (let c = 0; c < 52; c++) if (!vu.has(c)) reste.push(c);
    const K = mains.map(m => { const a = [0, 0, 0, 0]; m.concat(table).forEach(c => { a[c & 3] |= 1 << (c >> 2); }); return a; });
    const g = new Float64Array(n), e = new Float64Array(n), f = new Int32Array(n), B = [0, 0, 0, 0], manque = 5 - table.length; let total = 0;
    const compte = () => {
        let best = -1, nb = 0;
        for (let i = 0; i < n; i++) { const k = K[i], v = f[i] = force(k[0] | B[0], k[1] | B[1], k[2] | B[2], k[3] | B[3]); if (v > best) { best = v; nb = 1; } else if (v === best) nb++; }
        for (let i = 0; i < n; i++) if (f[i] === best) { if (nb === 1) g[i]++; else e[i]++; }
        total++;
    };
    const L = reste.length, met = c => { B[c & 3] ^= 1 << (c >> 2); };
    if (manque === 0) compte();
    else if (manque === 1) for (let i = 0; i < L; i++) { met(reste[i]); compte(); met(reste[i]); }
    else if (manque === 2) for (let i = 0; i < L; i++) { met(reste[i]); for (let j = i + 1; j < L; j++) { met(reste[j]); compte(); met(reste[j]); } met(reste[i]); }
    else for (let t = 0; t < tirages; t++) {
        for (let k = 0; k < manque; k++) { const j = k + Math.floor(rnd() * (L - k)), x = reste[k]; reste[k] = reste[j]; reste[j] = x; met(reste[k]); }
        compte(); for (let k = 0; k < manque; k++) met(reste[k]);
    }
    return mains.map((_, i) => ({ g: g[i] / total, n: e[i] / total }));
}

/* ---------- 6. Robots ---------- */
// force d'une main de départ, de 0 (la pire) à 1 (as-as) : classement des 1326 mains par la formule de Chen
const DEPART = (() => {
    const pts = (a, b, s) => {
        const v = r => (r === 12 ? 10 : r === 11 ? 8 : r === 10 ? 7 : r === 9 ? 6 : (r + 2) / 2);
        if (a === b) return Math.max(5, v(a) * 2) + a * .01;
        const e = a - b - 1; let p = v(a) + (s ? 2 : 0) - [0, 1, 2, 4][Math.min(e, 3)] - (e > 3 ? 1 : 0);
        if (e < 2 && a < 10) p++; return p + a * .01 + b * .004;
    };
    const L = []; for (let x = 0; x < 52; x++) for (let y = 0; y < x; y++) { const a = Math.max(x >> 2, y >> 2), b = Math.min(x >> 2, y >> 2); L.push([x * 52 + y, pts(a, b, (x & 3) === (y & 3))]); }
    L.sort((p, q) => p[1] - q[1]); const T = new Float32Array(52 * 52);
    L.forEach(([k], i) => { const f = i / (L.length - 1), x = Math.floor(k / 52), y = k % 52; T[k] = f; T[y * 52 + x] = f; });
    return T;
})();
const forceDepart = ([a, b]) => DEPART[a * 52 + b];

/* Trois caractères. ouvre : part des mains jouées · relance : envie de relancer · bluff : envie de mentir ·
   mefie : prudence face aux mises · taille : mise habituelle (× le pot) */
const PROFILS = {
    serre: { nom: 'Serré', ouvre: .20, relance: .62, bluff: .05, mefie: 1.15, taille: [.45, .7] },
    equilibre: { nom: 'Équilibré', ouvre: .29, relance: .68, bluff: .11, mefie: 1, taille: [.5, .8] },
    agressif: { nom: 'Agressif', ouvre: .42, relance: .84, bluff: .2, mefie: .84, taille: [.6, 1.1] }
};
/** équité estimée contre « adv » mains tirées au hasard, plus fortes si les adversaires ont montré de la force (gammes : une entrée { g, t } par adversaire) */
function equiteSimulee(cartes, table, gammes, tirages, rnd) {
    const vu = new Uint8Array(52), M0 = [0, 0, 0, 0]; let gagne = 0;
    cartes.concat(table).forEach(c => { vu[c] = 1; }); table.forEach(c => { M0[c & 3] |= 1 << (c >> 2); });
    const pris = [], tire = () => { let c; do c = Math.floor(rnd() * 52); while (vu[c]); vu[c] = 1; pris.push(c); return c; };
    const libere = n => { while (pris.length > n) vu[pris.pop()] = 0; };
    const F = (m, x, y) => { const k = [m[0], m[1], m[2], m[3]]; k[x & 3] |= 1 << (x >> 2); k[y & 3] |= 1 << (y >> 2); return force(k[0], k[1], k[2], k[3]); };
    const cat0 = force(M0[0], M0[1], M0[2], M0[3]) >> 20;
    for (let t = 0; t < tirages; t++) {
        const adv = [];
        for (const { g, t: touche } of gammes) { // g : part des mains gardées avant le flop · t : à quel point ses mises disent « j'ai quelque chose »
            let x, y, essais = 0; const n = pris.length, exige = touche > 0 && rnd() < touche;
            do { libere(n); x = tire(); y = tire(); } while (++essais < 12 && (DEPART[x * 52 + y] < 1 - g || (exige && F(M0, x, y) >> 20 <= cat0)));
            adv.push([x, y]);
        }
        const m = M0.slice(); for (let k = table.length; k < 5; k++) { const c = tire(); m[c & 3] |= 1 << (c >> 2); }
        const moi = F(m, cartes[0], cartes[1]); let nb = 1, perdu = false;
        for (const [x, y] of adv) { const v = F(m, x, y); if (v > moi) { perdu = true; break; } if (v === moi) nb++; }
        if (!perdu) gagne += 1 / nb; libere(0);
    }
    return gagne / tirages;
}
/** vue : ce qu'un joueur honnête voit depuis son siège ; o = options() ; renvoie { a, total } */
function decide(vue, profil, rnd = Math.random, tirages = 140) {
    const { cartes, table, o, pot, gb, mise, tapis, adv, position, relances, gammes, mesRelances } = vue, P = PROFILS[profil] || PROFILS.equilibre;
    const arrondi = x => { const p = gb >= 10 ? gb / 2 : 1; return Math.round(x / p) * p; };
    const vers = t => { t = Math.max(o.min, Math.min(o.max, Math.floor(arrondi(t)))); return t >= o.max * .8 ? { a: 'relance', total: o.max } : { a: 'relance', total: t }; };
    const passe = o.check ? { a: 'check' } : { a: 'couche' }, suit = o.check ? { a: 'check' } : { a: 'suit' };
    const effectif = (mise + tapis) / gb;
    if (table.length === 0) {
        // avant le flop : une gamme qui s'élargit près du bouton, à peu de joueurs et quand c'est presque gratuit
        const f = forceDepart(cartes), peu = [0, 0, 2.3, 1.75, 1.45, 1.2, 1.05, 1, .95][Math.min(8, adv.total)] || 1;
        const gamme = Math.min(.92, P.ouvre * peu * (.75 + .6 * position));
        const cote = o.suivre / (pot + o.suivre || 1);
        if (effectif <= 12 && o.relance && relances <= 1 && f > 1 - gamme * .8) return { a: 'relance', total: o.max }; // petit tapis : tout ou rien
        if (relances === 0) {
            if (f > 1 - gamme) return o.relance && rnd() < P.relance ? vers(gb * (2.2 + rnd() * .9 + adv.suiveurs)) : suit;
            if (o.check) return suit;
            if (o.relance && position > .6 && rnd() < P.bluff) return vers(gb * 2.5);
            return cote < .28 && f > 1 - gamme * 1.8 && rnd() < .7 ? suit : passe;
        }
        const serre = gamme * [0, .62, .26, .13][Math.min(3, relances)] / P.mefie, cher = o.suivre / (tapis || 1);
        if (o.relance && f > 1 - serre * .34) return vers(Math.max(o.min, (mise + o.suivre) * (2.3 + rnd() * .7)));
        if (o.relance && relances === 1 && f > .55 && rnd() < P.bluff * .4) return vers((mise + o.suivre) * 2.6);
        if (f > 1 - serre * (cher > .3 ? .55 : 1.15) || (cote < .2 && f > .45)) return suit;
        return passe;
    }
    // après le flop : équité simulée contre des gammes crédibles, comparée à la cote du pot
    const eq = equiteSimulee(cartes, table, gammes, tirages, rnd), cote = o.suivre / (pot + o.suivre || 1), n = gammes.length;
    const fort = .5 + .5 / (n + 1), t = P.taille[0] + rnd() * (P.taille[1] - P.taille[0]), base = o.suivre + mise;
    if (o.check) {
        const valeur = n === 1 ? .56 : Math.min(.7, 1.45 / (n + 1));
        if (o.relance && eq > valeur && rnd() < P.relance + .1) return vers(mise + pot * t * (eq > .85 && rnd() < .3 ? 1.35 : 1));
        const tirage = eq > .3 && eq < valeur && table.length < 5;
        if (o.relance && rnd() < P.bluff * (tirage ? 2.2 : n === 1 ? 1.4 : .5) * (position > .5 ? 1.25 : .8)) return vers(mise + pot * t);
        return suit;
    }
    const marge = .035 * P.mefie * (1 + table.length / 5) + (o.suivre > pot ? .05 * P.mefie : 0);
    if (o.relance && eq > Math.min(.88, fort + .06 * P.mefie) && rnd() < P.relance) return vers(base + (pot + o.suivre) * t);
    if (o.relance && mesRelances < 2 && table.length < 5 && eq > .28 && rnd() < P.bluff * .45) return vers(base + (pot + o.suivre) * t);
    if (eq > cote + marge) return suit;
    if (table.length < 5 && eq > cote - .04 && o.suivre < tapis * .15) return suit; // petit prix pour voir la suite
    return passe;
}

module.exports = { evalue, force, nom, nomDepart, cinq, melange, preuve, sha, nouvelleMain, options, joue, abandonne, rueSuivante, pots, partage, ordreAbattage, aTapis, vivants, equites, forceDepart, equiteSimulee, decide, PROFILS, RANGS,
    CAT: { HAUTE, PAIRE, DEUX, BRELAN, SUITE, COULEUR, FULL, CARRE, QUINTE } };
