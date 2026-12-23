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
const { SKINS, SKIN_CATS } = require('./public/js/skins.js');
const XP = require('./xp');

const PAR_ID = Object.create(null); SKINS.forEach(s => { PAR_ID[s.id] = s; });
const DEPART = Object.create(null); SKIN_CATS.forEach(c => { DEPART[c[0]] = c[3]; });
const OWNER = (process.env.ADMIN_USER || '').trim().toLowerCase();
const proprio = u => !!OWNER && !!u && String(u.name).toLowerCase() === OWNER;

const GAINS = {
    bienvenue: 100,                                              // cadeau à l'ouverture du compte
    session: 15, positif: 10, premier: 15,                       // fin de partie
    badge: 25, niveau: 15, dizaine: 50,                          // badge débloqué, niveau gagné, et un bonus tous les 10 niveaux
    quete: { flash: 2, hour: 5, day: 12, week: 40 },             // quêtes à durée limitée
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
function quete(u, id, xp) { const b = bourse(u), t = id.startsWith('L:') ? GAINS.permanente(xp) : GAINS.quete[id.split('#')[0]] || 0; b.g += t; return t + rattrape(u); }

const liste = b => (b && typeof b.p === 'string' && b.p ? b.p.split(' ') : []);
const gratuit = s => !s.p && !s.niv && !s.bad;
function possede(u, id) { const s = PAR_ID[id]; return !!s && (gratuit(s) || proprio(u) || liste(u.bo).includes(id)); }
// ce qui manque pour l'avoir : null = rien
function manque(u, s) {
    if (s.bad && !badges(u).includes(s.bad)) return 'badge';
    if (s.niv && niveau(u) < s.niv) return 'niveau';
    return solde(u) < s.p ? 'gemmes' : null;
}
function achete(u, id) {
    const s = typeof id === 'string' && PAR_ID[id]; if (!s) return { error: 'Cet objet n\'existe pas.' };
    if (possede(u, id)) return { error: 'Tu l\'as déjà.' };
    rattrape(u); const m = manque(u, s);
    if (m === 'badge') return { error: 'Il te manque le badge demandé.' };
    if (m === 'niveau') return { error: `Il faut être niveau ${s.niv}.` };
    if (m) return { error: `Il te manque ${s.p - solde(u)} gemmes.` };
    const b = u.bo; b.g -= s.p; b.p = liste(b).concat(id).join(' '); return { ok: true };
}
function equipe(u, id) {
    const s = typeof id === 'string' && PAR_ID[id]; if (!s) return { error: 'Cet objet n\'existe pas.' };
    if (!possede(u, id)) return { error: 'Débloque-le d\'abord.' };
    const e = bourse(u).e; if (id === DEPART[s.c]) delete e[s.c]; else e[s.c] = id; return { ok: true };
}
// ce que les autres voient : seulement ce qui change de la valeur de départ (null = rien) ; un objet retiré du catalogue est ignoré
function portes(u) {
    if (!u || !u.bo || !u.bo.e) return null; const o = {}; let n = 0;
    for (const c in u.bo.e) { const s = PAR_ID[u.bo.e[c]]; if (s && s.c === c && c in DEPART && possede(u, s.id)) { o[c] = s.id; n++; } }
    return n ? o : null;
}
function vue(u) {
    rattrape(u); const pr = proprio(u);
    return { g: solde(u), tout: pr, p: pr ? SKINS.map(s => s.id) : SKINS.filter(s => gratuit(s) || liste(u.bo).includes(s.id)).map(s => s.id), e: portes(u) || {}, niv: niveau(u), bad: badges(u) };
}
module.exports = { GAINS, bourse, rattrape, solde, session, quete, possede, manque, achete, equipe, portes, vue, proprio, PAR_ID, DEPART };
