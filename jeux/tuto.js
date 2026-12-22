'use strict';
/* =====================================================================================
   JEUX/TUTO.JS — « première fois » : quels tutoriels ce COMPTE a-t-il déjà vus ?
   Service (pas un jeu) : la liste est gardée dans la fiche du compte (u.tu = ['bj','rl',…]),
   donc un tutoriel vu sur le téléphone ne revient pas sur l'ordinateur.
   Événements :  tuto-get → tuto-etat { vus }   ·   tuto-vu { jeu }
   ===================================================================================== */
const CATALOGUE = require('../public/js/catalogue.js');
const CONNUS = new Set(CATALOGUE.map(j => j.id));

module.exports = ({ A, sauve }) => {
    const fiche = socket => socket.data.user ? A.userRec(A.key(socket.data.user)) : null;
    const vus = u => (Array.isArray(u.tu) ? u.tu.filter(id => CONNUS.has(id)) : []);
    return {
        id: 'tuto',
        socket(socket) {
            socket.on('tuto-get', () => { const u = fiche(socket); if (u) socket.emit('tuto-etat', { vus: vus(u) }); });
            socket.on('tuto-vu', o => {
                const jeu = o && o.jeu, u = fiche(socket); if (!u || typeof jeu !== 'string' || !CONNUS.has(jeu)) return;
                const l = vus(u); if (!l.includes(jeu)) { l.push(jeu); u.tu = l; sauve(); }
                socket.emit('tuto-etat', { vus: l });
            });
        }
    };
};
