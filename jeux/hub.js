'use strict';
/* =====================================================================================
   JEUX/HUB.JS — le menu des jeux : qui joue à quoi, jeux favoris, joués récemment
   Service (pas un jeu) : aucun jeton ne passe ici.
   Gardé dans la fiche du compte : u.hub = { f: ['rl', …] favoris, r: ['bj', …] récents }, donc commun à tous ses appareils.
   Événements :  hub-get → hub-etat { f, r }   ·   hub-fav { jeu, oui }   ·   hub-vue { roomCode, vue }
   Diffusé à la room : room.players[i].x.hub = { v: 'bj' } quand le joueur a un jeu ouvert (rien quand il est au menu).
   ===================================================================================== */
const CONNUS = new Set(require('../public/js/catalogue.js').map(j => j.id));
const RECENTS = 8;

module.exports = ({ A, sauve, trouve, diffuse }) => {
    const vues = new WeakMap(); // joueur → jeu ouvert (en mémoire seulement)
    const fiche = socket => socket.data.user ? A.userRec(A.key(socket.data.user)) : null;
    const propre = l => (Array.isArray(l) ? l.filter((id, i) => CONNUS.has(id) && l.indexOf(id) === i) : []);
    const etat = u => ({ f: propre(u.hub && u.hub.f), r: propre(u.hub && u.hub.r) });
    return {
        id: 'hub',
        joueur(player) { const v = vues.get(player); return v && player.connected !== false ? { v } : null; },
        socket(socket) {
            socket.on('hub-get', () => { const u = fiche(socket); if (u) socket.emit('hub-etat', etat(u)); });
            socket.on('hub-fav', o => {
                const u = fiche(socket), jeu = o && o.jeu; if (!u || typeof jeu !== 'string' || !CONNUS.has(jeu)) return;
                const e = etat(u); e.f = e.f.filter(id => id !== jeu); if (o.oui) e.f.unshift(jeu);
                u.hub = e; sauve(); socket.emit('hub-etat', e);
            });
            socket.on('hub-vue', o => {
                const { room, player } = trouve(socket, o && o.roomCode) || {}; if (!room || !player) return;
                const v = o && typeof o.vue === 'string' && CONNUS.has(o.vue) ? o.vue : null;
                if (v !== (vues.get(player) || null)) { v ? vues.set(player, v) : vues.delete(player); diffuse(room); }
                const u = v && fiche(socket); if (!u) return;
                const e = etat(u); if (e.r[0] === v) return;
                e.r = [v, ...e.r.filter(id => id !== v)].slice(0, RECENTS); u.hub = e; sauve(); socket.emit('hub-etat', e);
            });
        }
    };
};
