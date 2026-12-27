'use strict';
/* =====================================================================================
   JEUX/ — un fichier = un jeu (ou un service). Tout fichier de ce dossier est chargé tout seul.
   -------------------------------------------------------------------------------------
   module.exports = ctx => ({
     id: 'rd',                       // identifiant court, le même que dans public/js/catalogue.js
     socket(socket) {},              // branche ses événements (préfixe « rd- »)
     joueur(player) { return null }, // petit état public du joueur → room.players[i].x.rd côté client
     enJeu(player) { return 0 },     // jetons misés et pas encore réglés
     regler(room, player) {},        // le joueur part pour de bon
     fin(room) {},                   // fin de session : tout régler ou rembourser
     detruire(room) {}               // room supprimée : arrêter les minuteries
   })
   ===================================================================================== */
const fs = require('fs');
const path = require('path');

module.exports = ctx => {
    const mods = fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && f !== 'index.js').sort().map(f => {
        const m = require(path.join(__dirname, f))(ctx);
        if (!m || !m.id) throw new Error('jeux/' + f + ' : il manque « id »');
        return m;
    });
    // une erreur dans un module ne doit jamais faire tomber les autres jeux ni la room
    const chacun = (nom, ...args) => mods.forEach(m => { if (m[nom]) try { m[nom](...args); } catch (e) { console.error(`jeux/${m.id}.${nom} :`, e); } });
    return {
        liste: mods.map(m => m.id),
        socket: socket => chacun('socket', socket),
        joueur(player) {
            const x = {}; let n = 0;
            for (const m of mods) if (m.joueur) { let v = null; try { v = m.joueur(player); } catch (e) { console.error(`jeux/${m.id}.joueur :`, e); } if (v != null) { x[m.id] = v; n++; } }
            return n ? x : undefined;
        },
        enJeu(player) { let t = 0; for (const m of mods) if (m.enJeu) try { t += m.enJeu(player) || 0; } catch (e) { console.error(`jeux/${m.id}.enJeu :`, e); } return t; },
        voir(id, room, player, o) { const m = mods.find(x => x.id === id); return m && m.voir ? m.voir(room, player, o) : null; }, // « Voir tout » du panneau admin : lignes de texte
        regler: (room, player) => chacun('regler', room, player),
        fin: room => chacun('fin', room),
        detruire: room => chacun('detruire', room)
    };
};
