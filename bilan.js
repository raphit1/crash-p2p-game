'use strict';
/* =====================================================================================
   BILAN.JS — les chiffres du « récap de la soirée »
   Chaque tour réglé passe par note() (appelé une seule fois par tour depuis server.js) :
   on garde de tout petits compteurs par joueur, puis resume() les met en forme à la fin.
   ===================================================================================== */
const petit = r => r && { jeu: r.jeu, mise: r.mise, gain: r.gain, net: r.net, mult: r.mult, t: r.t };
// un tour réglé : it = ligne du flux des paris (game, bet, win, net, mult, status)
function note(player, it, depart) {
    const b = player.bilan = player.bilan || { n: 0, mise: 0, jeux: {}, gain: null, perte: null, mult: null, risque: null };
    const mise = Math.max(0, Math.round(it.bet || 0)), net = Math.round(it.net != null ? it.net : (it.win || 0) - mise); if (!mise) return;
    const h = player.eqHist, avant = Math.max(mise, h && h.length ? h[h.length - 1][1] : player.initialBalance || mise); // fortune juste avant le résultat (la courbe est relevée après chaque action)
    const r = { jeu: it.game, mise, gain: Math.round(it.win || 0), net, mult: it.mult > 0 ? it.mult : 0, t: Math.max(0, Math.round((Date.now() - (depart || Date.now())) / 1000)) };
    b.n++; b.mise += mise; const j = b.jeux[it.game] = b.jeux[it.game] || { n: 0, mise: 0, net: 0 }; j.n++; j.mise += mise; j.net += net;
    if (net > 0 && (!b.gain || net > b.gain.net)) b.gain = r;
    if (net < 0 && (!b.perte || net < b.perte.net)) b.perte = r;
    if (net > 0 && r.mult > 1 && (!b.mult || r.mult > b.mult.mult)) b.mult = r;
    const part = Math.min(1, mise / avant); if (!b.risque || part > b.risque.part || (part === b.risque.part && mise > b.risque.mise)) b.risque = Object.assign({ part }, r);
}
// plus belle remontée : le plus grand écart entre un creux et un sommet atteint APRÈS lui
function remontee(pts, initial) {
    let creux = Infinity, tc = 0, best = null;
    for (const [t, e] of pts || []) { if (e < creux) { creux = e; tc = t; } else if (e > creux && (!best || e - creux > best.a - best.de)) best = { de: creux, a: e, t0: tc, t1: t }; }
    return best && best.de < initial * .8 && best.a - best.de > initial * .1 ? Object.assign({ part: (best.a - best.de) / initial }, best) : null; // il faut être vraiment descendu pour remonter
}
// résumé envoyé aux clients avec les résultats de fin de session
function resume(room) {
    return {
        duree: room.startedAt ? Math.round((room.endedAt - room.startedAt) / 1000) : 0, debut: room.startedAt || null,
        joueurs: room.players.map(p => {
            const b = p.bilan || { n: 0, mise: 0, jeux: {} };
            return { nom: p.name, n: b.n, mise: b.mise, jeux: Object.entries(b.jeux).map(([id, j]) => Object.assign({ id }, j)).sort((x, y) => y.n - x.n || y.mise - x.mise),
                gain: petit(b.gain), perte: petit(b.perte), mult: petit(b.mult), risque: b.risque ? Object.assign({ part: b.risque.part }, petit(b.risque)) : null, remontee: remontee(p.eqHist, p.initialBalance) };
        })
    };
}
module.exports = { note, remontee, resume };
