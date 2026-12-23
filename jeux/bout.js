'use strict';
/* =====================================================================================
   JEUX/BOUT.JS — la boutique (service, pas un jeu) : acheter et porter des objets avec des gemmes
   Règles et gains : boutique-regles.js. Liste des objets : public/js/skins.js.
   Événements (chacun répond par son accusé de réception) :
     bout-get → bout-etat { g gemmes, p possédés, e équipés, niv, bad badges, tout }
     bout-acheter { id } → { ok, etat } ou { error }      bout-equiper { id } → idem
   Diffusé à la room : room.players[i].x.bout = { dos:'kyoto', … } (rien si le joueur n'a rien changé).
   ===================================================================================== */
const B = require('../boutique-regles');

module.exports = ({ A, rooms, diffuse, sauve }) => {
    const cle = socket => (socket.data.user ? A.key(socket.data.user) : null), fiche = socket => { const k = cle(socket); return k ? A.userRec(k) : null; };
    const montre = k => Object.values(rooms).forEach(r => { if (r.status !== 'ended' && r.players.some(p => p.account === k)) diffuse(r); });
    // une action : vérifie, applique, enregistre une fois, répond
    const action = (socket, faire) => (o, rep) => {
        const dit = typeof rep === 'function' ? rep : r => { if (r.error) socket.emit('error-message', r.error); }, u = fiche(socket);
        if (!u) return dit({ error: 'Connecte-toi d\'abord.' });
        const r = faire(u, o && o.id); if (r.error) return dit(r);
        sauve(); const etat = B.vue(u); dit({ ok: true, etat }); socket.emit('bout-etat', etat); montre(cle(socket));
    };
    return {
        id: 'bout',
        joueur: player => B.portes(A.userRec(player.account)),
        socket(socket) {
            socket.on('bout-get', () => { const u = fiche(socket); if (!u) return; const neuf = !u.bo; socket.emit('bout-etat', B.vue(u)); if (neuf) A.saveSoon(); });
            socket.on('bout-acheter', action(socket, B.achete));
            socket.on('bout-equiper', action(socket, B.equipe));
        }
    };
};
