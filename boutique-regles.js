'use strict';
/* =====================================================================================
   BOUTIQUE-REGLES.JS — gemmes et objets : ce qu'un compte gagne, possède et porte
   Aucune notion d'argent : les gemmes ne viennent que du jeu. Tout est calculé ici, côté serveur.
   -------------------------------------------------------------------------------------
   Dans la fiche du compte, une seule petite clé :
     u.bo = { g: gemmes, p: 'kyoto sellier' (possédés, séparés par des espaces), e: { dos:'kyoto' } (équipés),
              v: niveau déjà récompensé, b: nombre de badges déjà récompensés }
   Aucune fonction n'enregistre : c'est l'appelant qui sauve, une seule fois.
   ===================================================================================== */
const { SKINS, SKIN_CATS, SKIN_SERIES } = require('./public/js/skins.js');
const XP = require('./xp');

const PAR_ID = Object.create(null); SKINS.forEach(s => { PAR_ID[s.id] = s; });
const DEPART = Object.create(null); SKIN_CATS.forEach(c => { DEPART[c[0]] = c[3]; });
const OWNER = (process.env.ADMIN_USER || '').trim().toLowerCase();
const proprio = u => !!OWNER && !!u && String(u.name).toLowerCase() === OWNER;

const GAINS = {
    bienvenue: 100,                                              // cadeau à l'ouverture du compte
    session: 15, positif: 10, premier: 15,                       // fin de partie
    badge: 25, niveau: 15, dizaine: 50,                          // badge débloqué, niveau gagné, et un bonus tous les 10 niveaux
    quete: { flash: 2, hour: 5, star: 30, day: 12, week: 40 }, serie: { flash: 4, hour: 12, day: 40, week: 120 }, jour: [10, 15, 20, 25, 30, 40, 80], // cadeau du jour, sept paliers puis on recommence             // quêtes à durée limitée
    permanente: xp => Math.max(3, Math.min(100, Math.round(xp / 20)))
};
const pourNiveaux = (de, a) => { let t = 0; for (let n = de + 1; n <= a; n++) t += GAINS.niveau + (n % 10 ? 0 : GAINS.dizaine); return t; };
const niveau = u => XP.levelInfo(u.xp).level, badges = u => (u.prof && u.prof.bd) || [];

// ouvre la bourse d'un compte ; un ancien compte reçoit d'un coup ce que ses niveaux, ses badges et ses parties valaient
function bourse(u) {
    if (u.bo) return u.bo;
    const n = niveau(u), b = badges(u).length, parties = Math.min(60, (u.prof && u.prof.n) || 0);
    return u.bo = { g: GAINS.bienvenue + pourNiveaux(1, Math.min(n, 100)) + b * GAINS.badge + parties * 8, p: '', e: {}, v: n, b };
}
// niveaux et badges gagnés depuis la dernière fois
function rattrape(u) {
    const neuf = !u.bo, b = bourse(u), n = niveau(u), k = badges(u).length; if (neuf) return 0;
    let t = 0; if (n > b.v) t += pourNiveaux(b.v, Math.min(n, b.v + 100)); if (k > b.b) t += (k - b.b) * GAINS.badge;
    b.v = n; b.b = k; b.g += t; return t;
}
const solde = u => bourse(u).g;
function session(u, { pct, champ }) { const b = bourse(u), t = GAINS.session + (pct > 0 ? GAINS.positif : 0) + (champ ? GAINS.premier : 0); b.g += t; return t + rattrape(u); }
function quete(u, id, xp) { const b = bourse(u), t = id.startsWith('L:') ? GAINS.permanente(xp) : id.startsWith('B:') ? GAINS.serie[id.slice(2)] || 0 : GAINS.quete[id.split('#')[0]] || 0; b.g += t; return t + rattrape(u); }

const liste = b => (b && typeof b.p === 'string' && b.p ? b.p.split(' ') : []);
const gratuit = s => !s.p && !s.niv && !s.bad && !s.ser;

/* ---------- ce qui change avec le calendrier (heure de Paris) : trois objets soldés chaque jour, deux objets limités tous les deux jours ---------- */
const JOUR = 86400000, LIMITES = SKINS.filter(s => s.lim), SOLDABLES = SKINS.filter(s => s.p >= 150 && !s.lim), REMISE = .7, PAR_PASSAGE = 2, DUREE_LIM = 2;
function jourDe(t = Date.now()) { const [a, m, j] = new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }).split('-').map(Number); return Date.UTC(a, m - 1, j) / JOUR; }
function resteJour(t = Date.now()) { const [h, m, s] = new Date(t).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour12: false }).split(':').map(Number); return JOUR - ((h % 24) * 3600 + m * 60 + s) * 1000; }
const hasard = g => () => { g = g + 0x6D2B79F5 | 0; let t = Math.imul(g ^ g >>> 15, 1 | g); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const melange = (l, g) => { const r = hasard(g), a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
let etalM = null;
function etal(j = jourDe()) { // la même pour tout le monde
    if (etalM && etalM.j === j) return etalM;
    const promo = [], pris = new Set(); for (const s of melange(SOLDABLES, j * 7919)) { if (pris.has(s.c)) continue; promo.push(s.id); pris.add(s.c); if (promo.length === 3) break; } // trois rayons différents
    const tour = Math.floor(j / DUREE_LIM), n = Math.ceil(LIMITES.length / PAR_PASSAGE), cy = Math.floor(tour / n), ordre = melange(LIMITES, cy * 104729 + 5), k = tour % n;
    return etalM = { j, promo, lim: ordre.slice(k * PAR_PASSAGE, (k + 1) * PAR_PASSAGE).map(s => s.id), finLim: DUREE_LIM - 1 - j % DUREE_LIM };
}
const enVente = s => !s.lim || etal().lim.includes(s.id), prix = s => (etal().promo.includes(s.id) ? Math.round(s.p * REMISE / 5) * 5 : s.p);
const serieDe = id => SKIN_SERIES.find(x => x.id === id);
function possede(u, id) { const s = PAR_ID[id]; return !!s && (gratuit(s) || proprio(u) || liste(u.bo).includes(id)); }
// ce qui manque pour l'avoir : null = rien
function manque(u, s) {
    if (s.bad && !badges(u).includes(s.bad)) return 'badge';
    if (s.niv && niveau(u) < s.niv) return 'niveau';
    if (s.ser && !serieDe(s.ser).l.every(i => possede(u, i))) return 'serie';
    if (!enVente(s)) return 'absent';
    return solde(u) < prix(s) ? 'gemmes' : null;
}
function achete(u, id) {
    const s = typeof id === 'string' && PAR_ID[id]; if (!s) return { error: 'Cet objet n\'existe pas.' };
    if (possede(u, id)) return { error: 'Tu l\'as déjà.' };
    rattrape(u); const m = manque(u, s);
    if (m === 'badge') return { error: 'Il te manque le badge demandé.' };
    if (m === 'niveau') return { error: `Il faut être niveau ${s.niv}.` };
    if (m === 'serie') return { error: 'Termine d\'abord la série.' };
    if (m === 'absent') return { error: 'Cet objet limité n\'est pas en boutique aujourd\'hui.' };
    if (m) return { error: `Il te manque ${prix(s) - solde(u)} gemmes.` };
    const b = u.bo; b.g -= prix(s); b.p = liste(b).concat(id).join(' '); return { ok: true };
}
function equipe(u, id) {
    const s = typeof id === 'string' && PAR_ID[id]; if (!s) return { error: 'Cet objet n\'existe pas.' };
    if (!possede(u, id)) return { error: 'Débloque-le d\'abord.' };
    const e = bourse(u).e; if (id === DEPART[s.c]) delete e[s.c]; else e[s.c] = id; return { ok: true };
}
// offrir : on paie, l'ami reçoit (il le découvre à sa prochaine visite, ou tout de suite)
function offre(u, ami, id) {
    const s = typeof id === 'string' && PAR_ID[id]; if (!s || !s.p) return { error: 'Cet objet ne s\'offre pas.' };
    if (gratuit(s) || liste(bourse(ami).p ? ami.bo : null).includes(id) || proprio(ami)) return { error: `${ami.name} l'a déjà.` };
    if (!proprio(u)) { rattrape(u); if (!enVente(s)) return { error: 'Cet objet limité n\'est pas en boutique aujourd\'hui.' }; if (solde(u) < prix(s)) return { error: `Il te manque ${prix(s) - solde(u)} gemmes.` }; u.bo.g -= prix(s); }
    const b = ami.bo; b.p = liste(b).concat(id).join(' '); b.c = (b.c || []).concat([[id, u.name]]).slice(-10); return { ok: true };
}
function vu(u) { const b = bourse(u); delete b.c; return { ok: true }; }
// cadeau du jour : un par jour, sept paliers ; un jour manqué ne fait rien perdre
function cadeau(u) { const b = bourse(u), j = jourDe(); if (b.j === j) return { error: 'Reviens demain.' }; const g = GAINS.jour[(b.s || 0) % 7]; b.j = j; b.s = ((b.s || 0) + 1) % 7; b.g += g; return { ok: true, gain: g }; }
// ce que les autres voient : seulement ce qui change de la valeur de départ (null = rien) ; un objet retiré du catalogue est ignoré
function portes(u) {
    if (!u || !u.bo || !u.bo.e) return null; const o = {}; let n = 0;
    for (const c in u.bo.e) { const s = PAR_ID[u.bo.e[c]]; if (s && s.c === c && c in DEPART && possede(u, s.id)) { o[c] = s.id; n++; } }
    return n ? o : null;
}
function vue(u) {
    rattrape(u); const pr = proprio(u), E = etal(), b = bourse(u), fin = resteJour();
    return { g: solde(u), tout: pr, p: pr ? SKINS.map(s => s.id) : SKINS.filter(s => gratuit(s) || liste(u.bo).includes(s.id)).map(s => s.id), e: portes(u) || {}, niv: niveau(u), bad: badges(u),
        v: { promo: E.promo.map(i => [i, prix(PAR_ID[i])]), lim: E.lim, fin, finLim: fin + E.finLim * JOUR, jour: b.j === E.j ? 0 : 1, pal: (b.s || 0) % 7 }, c: b.c };
}
module.exports = { GAINS, bourse, rattrape, solde, session, quete, possede, manque, achete, equipe, portes, vue, offre, vu, cadeau, etal, prix, jourDe, proprio, PAR_ID, DEPART };
