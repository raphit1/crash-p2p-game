'use strict';
/* =====================================================================================
   JEUX/BOUT.JS — la boutique (service, pas un jeu) : acheter et porter des objets avec des gemmes
   Règles et gains : boutique-regles.js. Liste des objets : public/js/skins.js.
   Événements (chacun répond par son accusé de réception) :
     bout-get → bout-etat { g gemmes, p possédés, e équipés, niv, bad badges, tout }
     bout-acheter { id } → { ok, etat } ou { error }      bout-equiper { id } → idem
     bout-jour → cadeau du jour      bout-offrir { id, a: pseudo } → offrir à un ami      bout-vu → j'ai vu mes cadeaux
     carte-get { n } → la carte d'un joueur
   Diffusé à la room : room.players[i].x.bout = { dos:'kyoto', … } (rien si le joueur n'a rien changé).
   ===================================================================================== */
const B = require('../boutique-regles');

module.exports = ({ io, A, rooms, diffuse, sauve }) => {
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
            socket.on('bout-jour', action(socket, u => B.cadeau(u)));
            socket.on('bout-vu', () => { const u = fiche(socket); if (u && u.bo && u.bo.c) { B.vu(u); sauve(); } });
            socket.on('bout-offrir', (o, rep) => {
                if (typeof rep !== 'function') return; const u = fiche(socket), k = A.key(String((o && o.a) || '')), ami = u && A.userRec(k); if (!u) return rep({ error: 'Connecte-toi d\'abord.' });
                if (!ami || !((u.am || {}).a || []).includes(k)) return rep({ error: 'Tu peux offrir un objet à tes amis seulement.' });
                const r = B.offre(u, ami, o.id); if (r.error) return rep(r);
                sauve(); const etat = B.vue(u); rep({ ok: true, etat }); socket.emit('bout-etat', etat); for (const s of io.sockets.sockets.values()) if (s.data.user && A.key(s.data.user) === k) s.emit('bout-etat', B.vue(ami));
            });
            socket.on('carte-get', (o, rep) => {
                if (typeof rep !== 'function' || !socket.data.user) return; const n = String((o && o.n) || ''), p = A.profileOf(n), u = p && A.userRec(A.key(n)); if (!p) return rep(null); const moi = fiche(socket), k = A.key(n);
                rep({ n: p.name, cos: p.cos, since: p.since, parties: p.n, manches: p.g, un: p.c1, best: p.best, bm: p.bm, bad: p.badges.filter(b => b.got).slice(-4), nb: p.badges.filter(b => b.got).length, e: B.portes(u) || {}, ami: ((moi && moi.am || {}).a || []).includes(k), objets: B.vue(u).p.length });
            });
        }
    };
};
