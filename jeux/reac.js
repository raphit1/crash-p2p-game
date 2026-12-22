'use strict';
/* =====================================================================
   REAC — réactions rapides pendant une partie (rire, choc, feu…).
   Client → « re-envoie » {roomCode, r, vers?}   Serveur → « re-recue » {de, cos, r, vers}
   Le serveur vérifie seulement que la réaction et la personne visée existent.
   ===================================================================== */
const REACTIONS = new Set(['rire', 'choc', 'feu', 'larmes', 'bravo', 'couronne', 'crane', 'coeur']);

module.exports = ctx => ({
    id: 'reac',
    socket(socket) {
        socket.on('re-envoie', x => {
            const { roomCode, r, vers } = x && typeof x === 'object' ? x : {};
            if (!REACTIONS.has(r)) return;
            const { room, player } = ctx.trouve(socket, typeof roomCode === 'string' ? roomCode : ''); if (!room || !player) return;
            const cible = typeof vers === 'string' ? room.players.find(p => p.name === vers && p !== player) : null;
            ctx.io.to(room.code).emit('re-recue', { de: player.name, cos: ctx.A.cosOf(player.account), r, vers: cible ? cible.name : null });
        });
    }
});
