'use strict';
/* =====================================================================
   AMIS — liste d'amis, présence en direct, invitations dans une room.
   Ce n'est pas un jeu : aucun jeton ne passe ici.
   Rangé dans la fiche du compte (u.am), donc gardé après un redémarrage :
     a  = amis (clés de compte)          q = demandes reçues [clé, date]
     o  = demandes envoyées (clés)       r = joueurs récents (clés)
     vu = dernière fois en ligne
   Événements du client (préfixe « am- »), presque tous avec réponse directe :
     am-get · am-vue {vue} · am-demande {nom} · am-repond {nom, oui} · am-retire {nom}
     am-invite {nom | tous} · am-tard {id} · am-salon {code | nom | id}
   Événements du serveur : am-etat (toute la vue du joueur), am-invitation, am-note.
   Règle d'or : une partie privée (room.spicy > 0) n'est jamais nommée ni signalée.
   On dit seulement « en partie », sans jeu, sans durée, sans bouton.
   ===================================================================== */
const JEUX_CONNUS = new Set(require('../public/js/catalogue.js').map(j => j.id));
const RECENTS = 12;              // joueurs récents gardés par compte
const DELAI_DEPART = 5000;       // un simple rafraîchissement de page ne fait pas « clignoter » la présence

module.exports = ctx => {
    const { io, A, rooms, crypto } = ctx;
    const presents = new Map();  // compte connecté → { sockets, vue, minuterie, vu (dernier envoi) }
    const invits = new Map();    // compte invité → [{ id, de, code, t, tard }]

    /* ---------- fiches ---------- */
    const compte = k => { const u = A.userRec(k); return u && typeof u === 'object' && u.pass ? u : null; };
    const VIDE = { a: [], q: [], o: [], r: [] };
    const lire = k => Object.assign({}, VIDE, (compte(k) || {}).am);
    const fiche = k => { const u = compte(k); return u && (u.am = Object.assign({ a: [], q: [], o: [], r: [] }, u.am)); };
    const carte = k => { const u = compte(k); return u && { n: u.name, cos: A.cosOf(k) }; };
    const sans = (liste, k) => liste.filter(x => (Array.isArray(x) ? x[0] : x) !== k);
    const amis = (a, b) => lire(a).a.includes(b);

    /* ---------- où est ce joueur ? ---------- */
    const joueurDe = (room, k) => room.players.find(p => p.account === k);
    const salleDe = k => Object.values(rooms).find(r => r.status !== 'ended' && joueurDe(r, k)) || null;
    const ouverte = room => !!room && room.status !== 'ended';
    const hote = room => room.players.find(p => p.isAdmin) || room.players[0];

    // place chaque compte dans sa room une seule fois, puis construit la vue de tout le monde
    function plan() { const m = new Map(); for (const r of Object.values(rooms)) if (r.status !== 'ended') for (const p of r.players) m.set(p.account, r); return m; }
    function vue(k, ou) {
        const f = lire(k), ici = ou.get(k) || null, L = invitsDe(k);
        const liste = f.a.map(a => {
            const c = carte(a); if (!c) return null;
            const p = presents.get(a), r = ou.get(a);
            if (!p) return Object.assign(c, { e: 'hors', vu: lire(a).vu || null });
            if (!r) return Object.assign(c, { e: 'ligne' });
            if (r === ici) return Object.assign(c, { e: 'avec' });
            if (r.spicy > 0) return Object.assign(c, { e: 'jeu' });
            const attente = r.status === 'waiting';
            return Object.assign(c, { e: attente ? 'salon' : 'jeu', j: attente ? null : p.vue, r: !ici }, invitation(a, k, ici));
        }).filter(Boolean);
        if (ici) liste.forEach((c, i) => { if (c.e === 'ligne' || c.e === 'jeu' || c.e === 'salon') Object.assign(c, invitation(A.key(c.n), k, ici)); });
        const connus = new Set([k, ...f.a, ...f.o, ...f.q.map(x => x[0])]);
        const voisins = ici ? ici.players.map(p => p.account).filter(a => !connus.has(a)) : [];
        const recents = f.r.filter(a => !connus.has(a) && !voisins.includes(a));
        return {
            amis: liste,
            recues: f.q.map(([a, t]) => { const c = carte(a); return c && Object.assign(c, { t }); }).filter(Boolean),
            envoyees: f.o.map(carte).filter(Boolean),
            idees: [...voisins.map(a => Object.assign(carte(a) || {}, { ici: true })), ...recents.map(carte)].filter(c => c && c.n),
            invits: L.map(i => publie(i))
        };
    }

    /* ---------- envoi : une seule vue par joueur, seulement si elle a changé ---------- */
    let attente = null;
    function bouge(delai = 120) { if (!attente) attente = setTimeout(() => { attente = null; envoie(); }, delai); }
    function envoie() {
        const ou = plan();
        for (const [k, p] of presents) {
            if (!compte(k)) continue;
            const v = vue(k, ou), s = JSON.stringify(v);
            if (s !== p.dernier) { p.dernier = s; dit(k, 'am-etat', v); }
        }
    }
    const dit = (k, ev, x) => { const p = presents.get(k); if (p) for (const id of p.sockets) io.to(id).emit(ev, x); };

    /* ---------- invitations (en mémoire : elles vivent avec la room) ---------- */
    function invitsDe(k) {
        const L = (invits.get(k) || []).filter(i => { const r = rooms[i.code]; return ouverte(r) && joueurDe(r, i.de) && !joueurDe(r, k); });
        if (L.length) invits.set(k, L); else invits.delete(k);
        return L;
    }
    // état de l'invitation envoyée par « de » à « vers » pour la room où « de » se trouve
    function invitation(vers, de, room) { const i = room && (invits.get(vers) || []).find(x => x.de === de && x.code === room.code); return i ? { i: i.tard ? 'tard' : 'envoyee' } : null; }
    function publie(i) {
        const r = rooms[i.code], p = joueurDe(r, i.de), x = Object.assign({ id: i.id, t: i.t, mise: p.stake }, carte(i.de));
        if (!(r.spicy > 0)) { x.duree = r.duration; x.lance = r.status !== 'waiting'; }
        return x;
    }
    function invite(de, vers) {
        const r = salleDe(de); if (!r) return 'Crée d\'abord une partie pour inviter quelqu\'un.';
        const nom = (carte(vers) || {}).n;
        if (!nom || !amis(de, vers)) return 'Ce joueur n\'est pas dans tes amis.';
        if (joueurDe(r, vers)) return nom + ' est déjà avec toi.';
        if (!presents.has(vers)) return nom + ' est hors ligne : envoie-lui le lien.';
        const L = sans2(invits.get(vers) || [], de), i = { id: crypto.randomBytes(6).toString('hex'), de, code: r.code, t: Date.now(), tard: false };
        invits.set(vers, [i, ...L]);
        const la = salleDe(vers);
        dit(vers, 'am-invitation', Object.assign(publie(i), { occupe: !!la, attente: !!la && la.status === 'waiting' })); // occupe : on prévient, on ne sort personne de sa partie
        return null;
    }
    const sans2 = (L, de) => L.filter(i => i.de !== de);

    /* ---------- aperçu avant de rejoindre (lien, ami ou invitation) ---------- */
    function apercu(k, { code, nom, id }) {
        let r = null;
        if (id) { const i = invitsDe(k).find(x => x.id === id); r = i && rooms[i.code]; if (!r) return { err: 'Cette invitation n\'est plus valable : la partie est terminée.' }; }
        else if (nom) {
            const a = A.key(nom); r = amis(k, a) ? salleDe(a) : null;
            if (r && r.spicy > 0 && !invitsDe(k).some(i => i.de === a)) r = null;
            if (!r) return { err: 'Tu ne peux pas rejoindre ce joueur pour le moment.' };
        } else {
            r = rooms[String(code || '').trim().toUpperCase().slice(0, 12)];
            if (!r) return { err: 'Cette partie n\'existe pas ou plus. Demande un nouveau lien à ton ami.' };
            if (r.status === 'ended') return { err: 'Cette partie est terminée. Demande un nouveau lien à ton ami.' };
        }
        const h = hote(r), de = id ? joueurDe(r, invitsDe(k).find(x => x.id === id).de) : nom ? joueurDe(r, A.key(nom)) : h;
        const x = Object.assign({}, carte(de.account));
        if (!k) return { nom: x.n };                       // pas encore connecté : juste qui invite
        if (joueurDe(r, k)) return { dedans: true };
        const autre = salleDe(k);
        Object.assign(x, { code: r.code, mise: de.stake });
        if (autre) { x.occupe = true; x.attente = autre.status === 'waiting'; }
        if (!(r.spicy > 0)) Object.assign(x, { duree: r.duration, reste: r.status === 'waiting' ? null : Math.max(0, r.timeRemaining), joueurs: r.players.slice(0, 8).map(p => ({ n: p.name, cos: A.cosOf(p.account) })), nb: r.players.length });
        return x;
    }

    /* ---------- présence ---------- */
    function arrive(k, socket) {
        let p = presents.get(k);
        if (!p) presents.set(k, p = { sockets: new Set(), vue: null, minuterie: null, dernier: '' });
        clearTimeout(p.minuterie); p.minuterie = null; p.sockets.add(socket.id); p.dernier = '';
        socket.data.am = k;
    }
    function part(socket, vite) {
        const k = socket.data.am, p = k && presents.get(k); socket.data.am = null; if (!p) return;
        p.sockets.delete(socket.id); if (p.sockets.size) return;
        const quand = Date.now(), fini = () => {
            if (p.sockets.size) return;
            presents.delete(k); const f = fiche(k); if (f) { f.vu = quand; A.saveSoon(); } bouge();
        };
        clearTimeout(p.minuterie); if (vite) fini(); else p.minuterie = setTimeout(fini, DELAI_DEPART);
    }
    // les joueurs d'une partie terminée se retrouvent dans leurs « joueurs récents » (jamais pour une partie privée)
    function retient(room) {
        if (room.spicy > 0 || room.players.length < 2) return;
        const ks = room.players.map(p => p.account).filter(compte);
        ks.forEach(k => { const f = fiche(k); f.r = [...ks.filter(x => x !== k), ...f.r.filter(x => !ks.includes(x))].slice(0, RECENTS); });
        A.saveSoon();
    }

    return {
        id: 'amis',
        socket(socket) {
            const moi = () => (socket.data.user ? A.key(socket.data.user) : null);
            // branche un événement : corps toujours objet, réponse directe facultative, compte vérifié
            const sur = (ev, f) => socket.on(ev, (x, rep) => {
                if (typeof x === 'function') { rep = x; x = {}; }
                const k = moi(), dire = typeof rep === 'function' ? rep : () => {};
                if (!k || !compte(k)) return dire({ err: 'Connecte-toi d\'abord.' });
                try { dire(f(k, x && typeof x === 'object' ? x : {}) || { ok: true }); } catch (e) { console.error(ev, e); dire({ err: 'Erreur serveur.' }); }
            });
            const cle = nom => A.key(typeof nom === 'string' ? nom.slice(0, 40) : '');

            sur('am-get', k => { arrive(k, socket); bouge(20); });
            sur('am-vue', (k, { vue }) => { const p = presents.get(k); if (p) { p.vue = JEUX_CONNUS.has(vue) ? vue : null; bouge(); } });

            sur('am-demande', (k, { nom }) => {
                const a = cle(nom), u = compte(a);
                if (!a) return { err: 'Écris le pseudo de ton ami.' };
                if (!u) return { err: `Aucun joueur ne s'appelle « ${String(nom).trim().slice(0, 20)} ». Vérifie le pseudo.` };
                if (a === k) return { err: 'C\'est ton propre pseudo.' };
                const f = fiche(k), g = fiche(a);
                if (f.a.includes(a)) return { err: `${u.name} est déjà dans tes amis.` };
                if (f.q.some(x => x[0] === a)) return accepte(k, a);              // il m'avait déjà demandé : on est amis tout de suite
                if (f.o.includes(a)) return { ok: true, msg: `Demande déjà envoyée à ${u.name}.` };
                f.o.push(a); g.q = [[k, Date.now()], ...sans(g.q, k)].slice(0, 50); ctx.sauve();
                dit(a, 'am-note', Object.assign({ type: 'demande' }, carte(k))); bouge();
                return { ok: true, msg: `Demande envoyée à ${u.name}.` };
            });
            function accepte(k, a) {
                const f = fiche(k), g = fiche(a); if (!g) return { err: 'Ce compte n\'existe plus.' };
                for (const [x, y] of [[f, a], [g, k]]) { x.q = sans(x.q, y); x.o = sans(x.o, y); x.r = sans(x.r, y); if (!x.a.includes(y)) x.a.push(y); }
                ctx.sauve(); dit(a, 'am-note', Object.assign({ type: 'accepte' }, carte(k))); bouge();
                return { ok: true, msg: `${carte(a).n} est maintenant ton ami.` };
            }
            sur('am-repond', (k, { nom, oui }) => {
                const a = cle(nom), f = fiche(k); if (!f.q.some(x => x[0] === a)) return { err: 'Cette demande n\'existe plus.' };
                if (oui) return accepte(k, a);
                f.q = sans(f.q, a); const g = fiche(a); if (g) g.o = sans(g.o, k); ctx.sauve(); bouge();
            });
            // retire un ami, ou annule une demande envoyée
            sur('am-retire', (k, { nom }) => {
                const a = cle(nom), f = fiche(k), g = fiche(a);
                for (const [x, y] of [[f, a], [g, k]]) if (x) { x.a = sans(x.a, y); x.o = sans(x.o, y); x.q = sans(x.q, y); }
                if (invits.has(k)) invits.set(k, sans2(invits.get(k), a)); if (invits.has(a)) invits.set(a, sans2(invits.get(a), k));
                ctx.sauve(); bouge();
            });

            sur('am-invite', (k, { nom, tous }) => {
                if (!tous) { const err = invite(k, cle(nom)); bouge(); return err ? { err } : { ok: true, n: 1 }; }
                const r = salleDe(k); if (!r) return { err: 'Crée d\'abord une partie pour inviter tes amis.' };
                const qui = lire(k).a.filter(a => presents.has(a) && !joueurDe(r, a)); let n = 0;
                qui.forEach(a => { if (!invite(k, a)) n++; }); bouge();
                return n ? { ok: true, n } : { err: 'Aucun ami en ligne à inviter pour le moment.' };
            });
            sur('am-tard', (k, { id }) => {
                const i = invitsDe(k).find(x => x.id === id); if (!i || i.tard) return;
                i.tard = true; dit(i.de, 'am-note', Object.assign({ type: 'tard' }, carte(k))); bouge();
            });
            sur('am-oublie', (k, { id }) => { invits.set(k, invitsDe(k).filter(x => x.id !== id)); bouge(); });

            // l'aperçu marche aussi avant la connexion (lien d'invitation) : seul le nom de l'hôte est donné
            socket.on('am-salon', (x, rep) => { if (typeof rep !== 'function') return; try { rep(apercu(moi(), x && typeof x === 'object' ? (moi() ? x : { code: x.code }) : {})); } catch (e) { console.error('am-salon', e); rep({ err: 'Erreur serveur.' }); } });

            // tout ce qui change la place d'un joueur : on recalcule juste après
            for (const ev of ['create-room', 'join-room', 'jouer-public', 'leave-room', 'rematch', 'launch-game-lobby', 'join-game-table', 'me-cos', 'me-avatar', 'me-avatar-del']) socket.on(ev, () => bouge(250));
            socket.on('me-delete', () => [600, 2500, 6000].forEach(t => setTimeout(() => bouge(10), t)));
            socket.on('auth-logout', () => part(socket, true));
            socket.on('disconnect', () => part(socket, false));
        },
        regler() { bouge(300); },
        fin(room) { retient(room); bouge(300); },
        detruire() { bouge(50); }
    };
};
