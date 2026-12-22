'use strict';
/* =====================================================================================
   PO.JS — la table de poker de la room (Texas Hold'em no-limit, serveur)
   Les règles pures sont dans ../poker-regles.js ; ici : les sièges, les jetons, le temps, les robots, ce que chacun a le droit de voir.
   -------------------------------------------------------------------------------------
   • S'asseoir débite le solde (la « cave ») ; se lever rend le tapis. Entre les deux, tout est compté dans enJeu().
   • Les robots jouent avec des jetons prêtés par la banque (T.banque : ce qu'elle a donné, repris quand ils partent).
   • Personne ne reçoit jamais les cartes cachées des autres : vue(T, joueur) fabrique un état différent pour chacun.
   • Équité : empreinte du paquet entier publiée avant la main, cartes vues vérifiables juste après, graines complètes quand la table ferme
     (les révéler plus tôt montrerait les cartes jetées sans être montrées).
   ===================================================================================== */
const R = require('../poker-regles');

const SIEGES = 8, PLACES = [0, 4, 2, 6, 1, 5, 3, 7];           // ordre d'installation : bien répartis autour de la table
const TEMPS = 20000, RESERVE = 15000, GRACE = 8000, ABSENT = 90000, RUINE = 60000;
const NOMS = ['Anselme', 'Blanche', 'Cyprien', 'Garance', 'Faustin', 'Isaure', 'Lazare', 'Ondine', 'Hippolyte', 'Suzon', 'Raoul', 'Apolline'];

module.exports = ctx => {
    const H = ctx.horloge || { apres: (ms, f) => setTimeout(f, ms), annule: t => clearTimeout(t), la: () => Date.now(), rnd: Math.random };
    const rnd = H.rnd || Math.random, tirages = ctx.tirages || 140;

    /* ---------- blinds et caves ---------- */
    // 2, 4, 10, 20, 40, 100, 200, 400, 1000… : la petite blind est toujours un entier
    const cran = k => (k <= 0 ? 2 : k === 1 ? 4 : [10, 20, 40][(k - 2) % 3] * Math.pow(10, Math.floor((k - 2) / 3)));
    const cranSous = x => { let k = 0; while (cran(k + 1) <= x) k++; return k; };
    const estCran = g => Number.isInteger(g) && g >= 2 && g <= 1e11 && cran(cranSous(g)) === g;
    // une centaine de grosses blinds pour le plus petit solde de la room
    function suggere(room) { const s = room.players.filter(p => p.connected && p.balance > 0).map(p => p.balance); return cranSous((s.length ? Math.min(...s) : 1000) / 100); }
    function bornes(T, player, deja = 0) {
        const max = Math.min(player.balance, 200 * T.gb - deja), min = Math.min(Math.max(1, 20 * T.gb - deja), max);
        const vise = Math.min(100 * T.gb - deja, Math.max(player.balance / 2, 20 * T.gb - deja)), pas = Math.max(1, T.gb);
        return { min: Math.max(0, min), max: Math.max(0, max), defaut: Math.max(0, Math.min(max, Math.max(min, Math.round(vise / pas) * pas))) };
    }

    /* ---------- table ---------- */
    const OU = new WeakMap(); // joueur → table où il s'est assis
    const tableDe = room => room._po || (room._po = { room, sieges: Array(SIEGES).fill(null), bouton: -1, bbPrec: -1, gb: 0, pb: 0, gbSuiv: 0, hote: null, phase: 'attente', main: null, fin: null, num: 0, t: {}, tour: null, vus: new Map(), hist: [], preuves: new Map(), banque: 0, n: 0 });
    const occupes = T => T.sieges.filter(Boolean), humains = T => occupes(T).filter(s => s.joueur && !s.leve);
    const siegeDe = (T, player) => T.sieges.find(s => s && s.joueur === player && !s.leve) || null;
    const ancien = (T, player) => T.sieges.find(s => s && s.joueur === player) || null; // y compris « levé, main pas finie »
    const nomDe = s => (s.joueur ? s.joueur.name : s.robot.nom);
    const minuterie = (T, k, ms, f) => { H.annule(T.t[k]); T.t[k] = H.apres(ms, () => { T.t[k] = null; f(); }); };
    const arrete = T => { Object.keys(T.t).forEach(k => { H.annule(T.t[k]); T.t[k] = null; }); occupes(T).forEach(s => { H.annule(s.tAbs); s.tAbs = null; }); };
    const rangMain = (T, s) => (T.main ? T.main.S.indexOf(s) : -1);
    const rends = (T, s, m) => { if (s.joueur) s.joueur.balance += m; else T.banque += m; };

    /* ---------- ce que chacun voit ---------- */
    function vue(T, player) {
        const m = T.main, h = m && m.h, moi = player ? siegeDe(T, player) : null, im = moi ? rangMain(T, moi) : -1, enMain = !!h;
        if (!T.gb || (!humains(T).length && !enMain)) { T.gb = cran(suggere(T.room)); T.pb = T.gb / 2; }
        const e = {
            n: T.n, num: T.num, phase: T.phase, gb: T.gb, pb: T.pb, gbSuiv: T.gbSuiv || 0, moi: moi ? moi.i : -1, hote: !!(moi && T.hote === moi.cle), hoteNom: (humains(T).find(s => s.cle === T.hote) || {}).joueur ? humains(T).find(s => s.cle === T.hote).joueur.name : null,
            bouton: enMain ? m.S[m.S.length - 1].i : T.bouton, regardent: [...T.vus.keys()].filter(p => !siegeDe(T, p)).length,
            sieges: T.sieges.map(s => {
                if (!s) return null;
                const i = rangMain(T, s), p = i >= 0 ? h.j[i] : null;
                const o = { i: s.i, nom: nomDe(s), tapis: p && T.phase === 'jeu' ? p.tapis : s.tapis };
                if (s.robot) o.robot = s.robot.profil;
                if (s.leve) o.leve = 1; if (s.absent) o.absent = 1; if (s.pause) o.pause = 1; if (s.tapis === 0 && !p) o.ruine = 1;
                if (p) {
                    o.mise = p.mise; o.total = p.total; if (p.couche) o.couche = 1; else if (p.tapis === 0 && T.phase === 'jeu') o.atapis = 1;
                    if (p.der && T.phase === 'jeu') { o.der = p.der; if (p.derM) o.derM = p.derM; }
                    o.cartes = m.montre.has(i) || s === moi ? p.cartes : p.couche ? 0 : 2;
                    if (m.montre.has(i)) o.montre = 1;
                    if (m.eq && m.eq[i] != null) o.eq = m.eq[i];
                } else if (enMain) o.attend = 1;
                return o;
            }),
            table: h ? h.table : [], pots: h ? R.pots(h, false).map(x => x.montant).filter(x => x > 0) : [], pot: h ? h.j.reduce((a, p) => a + p.total, 0) : 0,
            haut: h ? h.haut : 0, empreinte: m ? m.pr.empreinte : null, spectacle: !!(m && m.surTable)
        };
        if (T.tour && h && h.tour >= 0) { const la = H.la(); e.tour = { s: T.tour.s, reste: Math.max(0, T.tour.fin - la), sur: T.tour.sur, reserve: Math.max(0, T.tour.fond - Math.max(la, T.tour.fin)) }; }
        if (T.fin) e.fin = T.fin;
        if (im >= 0) {
            const p = h.j[im];
            e.maMain = h.table.length ? R.nom(R.evalue(p.cartes.concat(h.table))) : R.nomDepart(p.cartes);
            if (h.tour === im && T.phase === 'jeu' && T.tour) e.o = R.options(h);
            if (T.phase === 'fin' && !m.montre.has(im)) e.peutMontrer = 1;
        }
        if (moi) { e.reglage = { montre: !!moi.montrePerd }; e.recave = moi.recave || 0; e.recaver = bornes(T, player, (im >= 0 && T.phase === 'jeu' ? h.j[im].tapis + h.j[im].total : moi.tapis)); }
        else if (player) { e.cave = bornes(T, player); e.attente = !!ancien(T, player); }
        const c = Math.max(0, cranSous(T.gb) - 2); e.choix = [0, 1, 2, 3, 4, 5].map(k => cran(c + k));
        return e;
    }
    // un événement (t) + l'état complet vu par chacun : le téléphone anime l'événement puis se cale sur l'état
    function dis(T, t, o) { T.n++; for (const [p, sid] of T.vus) ctx.io.to(sid).emit('po-ev', Object.assign({ t }, o, { e: vue(T, p) })); }
    const erreur = (socket, m) => { socket.emit('error-message', m); return null; };

    /* ---------- lancer une main ---------- */
    const pret = s => s && s.tapis > 0 && !s.leve && !s.absent && !s.pause;
    function essaie(T, ms = 1300) {
        if (T.phase !== 'attente' || T.t.debut) return;
        if (occupes(T).filter(pret).length < 2 || !humains(T).some(pret)) return;
        minuterie(T, 'debut', ms, () => debut(T));
    }
    function entreMains(T) {
        T.phase = 'attente'; T.main = null; T.fin = null; T.tour = null;
        if (T.gbSuiv) { T.gb = T.gbSuiv; T.pb = T.gb / 2; T.gbSuiv = 0; }
        T.sieges.forEach((s, i) => {
            if (!s) return;
            if (s.leve) { T.sieges[i] = null; H.annule(s.tAbs); return; }
            if (s.robot && s.tapis < 20 * T.gb) { const c = s.cave = Math.max(s.cave, 50 * T.gb), d = c - s.tapis; T.banque -= d; s.tapis = c; }
            if (s.robot && s.tapis > 400 * T.gb) { T.banque += s.tapis - 100 * T.gb; s.tapis = 100 * T.gb; } // un robot trop riche rend le surplus à la banque
            if (s.joueur && s.recave) { const m = Math.min(s.recave, s.joueur.balance, Math.max(0, 200 * T.gb - s.tapis)); s.recave = 0; if (m > 0) { s.joueur.balance -= m; s.tapis += m; ctx.diffuse(T.room); } }
            if (s.joueur && s.tapis === 0 && !s.tAbs) s.tAbs = H.apres(RUINE, () => { s.tAbs = null; if (s.tapis === 0) quitte(T, s); });
        });
        if (!humains(T).length) return ferme(T);
        dis(T, 'etat'); essaie(T, 500);
    }
    // plus aucun joueur assis : les robots rendent leurs jetons et les graines des mains jouées sont révélées
    function ferme(T) {
        arrete(T);
        occupes(T).forEach(s => rends(T, s, s.tapis)); T.sieges.fill(null);
        const g = [...T.preuves.values()].map(m => ({ num: m.num, graine: m.graine, empreinte: m.pr.empreinte }));
        T.phase = 'attente'; T.main = T.fin = T.tour = null; T.hote = null; T.bouton = T.bbPrec = -1; T.gb = T.gbSuiv = 0; T.preuves.clear();
        if (g.length) for (const sid of T.vus.values()) ctx.io.to(sid).emit('po-graines', g);
        dis(T, 'etat');
    }
    function debut(T) {
        const L = occupes(T).filter(pret); if (T.phase !== 'attente' || L.length < 2 || !humains(T).some(pret) || !ctx.jouable(T.room)) return;
        // bouton : le siège suivant ; à deux, celui qui vient d'être grosse blind (personne ne la paie deux fois de suite)
        const apres = b => { for (let k = 1; k <= SIEGES; k++) { const s = T.sieges[(b + k + SIEGES) % SIEGES]; if (L.includes(s)) return s; } };
        const prec = L.find(s => s.i === T.bbPrec), bout = L.length === 2 && prec ? prec : apres(T.bouton);
        const S = []; for (let k = 1; k <= SIEGES; k++) { const s = T.sieges[(bout.i + k) % SIEGES]; if (L.includes(s)) S.push(s); } // le bouton est le dernier
        T.num++; T.bouton = bout.i;
        const graine = ctx.alea.graine(), paquet = R.melange(graine), h = R.nouvelleMain({ joueurs: S.map(s => ({ s: s.i, tapis: s.tapis })), pb: T.pb, gb: T.gb, paquet });
        T.main = { num: T.num, graine, pr: R.preuve(graine, paquet), h, S, montre: new Set(), eq: null, surTable: false, lu: S.map(() => ({ g: 1, t: 0, rel: 0 })), suiveurs: 0 };
        T.bbPrec = S[h.iGb].i; T.phase = 'jeu'; T.fin = null; T.tour = null;
        S.forEach(s => { s.reserve = Math.min(RESERVE, (s.reserve || 0) + 3000); });
        dis(T, 'main', { ordre: S.map(s => s.i), pbS: S[h.iPb].i, gbS: S[h.iGb].i });
        ctx.diffuse(T.room);
        minuterie(T, 'jeu', 700 + S.length * 2 * 85, () => suite(T));
    }

    /* ---------- le déroulé ---------- */
    function suite(T, delai = 0) {
        const m = T.main, h = m.h; T.tour = null;
        if (h.finie) return minuterie(T, 'jeu', R.vivants(h).length > 1 ? 1000 : 700, () => finMain(T));
        if (h.attendRue) {
            if (R.aTapis(h) && !m.surTable) return minuterie(T, 'jeu', 800, () => surTable(T));
            return minuterie(T, 'jeu', m.surTable ? (h.rue === 2 ? 2300 : 1800) : 800, () => {
                R.rueSuivante(h); if (m.surTable) calcEquites(T);
                h.j.forEach(p => { p.der = null; }); m.lu.forEach(l => { l.rel = 0; });
                dis(T, 'rue', { rue: h.rue }); suite(T, 700);
            });
        }
        tourDe(T, delai);
    }
    function calcEquites(T) {
        const m = T.main, h = m.h, V = h.j.map((p, i) => i).filter(i => !h.j[i].couche), q = R.equites(V.map(i => h.j[i].cartes), h.table, [], 6000, rnd);
        m.eq = {}; V.forEach((i, k) => { m.eq[i] = Math.round((q[k].g + q[k].n / V.length) * 1000) / 10; });
    }
    function surTable(T) { // tapis : plus personne ne peut miser, les mains sont retournées
        const m = T.main; m.surTable = true; m.h.j.forEach((p, i) => { if (!p.couche) m.montre.add(i); }); calcEquites(T);
        dis(T, 'cartes'); suite(T);
    }
    function tourDe(T, delai = 0) {
        const m = T.main, h = m.h, i = h.tour, s = m.S[i], la = H.la(), auto = s.pause;
        const nouveau = !T.tour || T.tour.s !== s.i || T.tour.n !== m.num + ':' + h.rue + ':' + h.j[i].total + ':' + h.haut;
        if (nouveau) T.tour = { s: s.i, n: m.num + ':' + h.rue + ':' + h.j[i].total + ':' + h.haut, debut: la + delai, sur: TEMPS, fin: la + delai + TEMPS, fond: la + delai + TEMPS + (s.reserve || 0) };
        if (s.robot && !auto) {
            const d = choixRobot(T, i), gros = d.a === 'relance' || h.haut > 8 * h.gb ? 700 : 0;
            minuterie(T, 'jeu', delai + 650 + rnd() * (900 + gros) + gros * .5, () => agir(T, i, d.a, d.total));
        } else if (auto) minuterie(T, 'jeu', delai + 600, () => parDefaut(T, i));
        else {
            if (s.absent) T.tour.fond = Math.min(T.tour.fond, Math.max(la + 600, s.absDepuis + GRACE)), T.tour.fin = Math.min(T.tour.fin, T.tour.fond);
            minuterie(T, 'jeu', Math.max(50, T.tour.fond - la), () => { if (!s.absent) { s.rates = (s.rates || 0) + 1; if (s.rates >= 2) s.pause = true; } s.reserve = 0; parDefaut(T, i); });
        }
        dis(T, 'tour');
    }
    const parDefaut = (T, i) => agir(T, i, R.options(T.main.h, i).check ? 'check' : 'couche');
    function agir(T, i, a, total) {
        const m = T.main, h = m.h; if (T.phase !== 'jeu' || h.tour !== i || !T.tour) return false;
        const s = m.S[i], preflop = h.rue === 0, r = R.joue(h, a, total); if (!r) return false;
        if (s.joueur) { const depasse = H.la() - T.tour.fin; if (depasse > 0) s.reserve = Math.max(0, (s.reserve || 0) - depasse); }
        h.j[i].derM = r.a === 'suit' || r.a === 'mise' ? r.montant : r.a === 'relance' ? r.total : 0;
        // ce que tout le monde peut en déduire (sert aux robots, comme à n'importe quel joueur attentif)
        const l = m.lu[i];
        if (preflop) { if (r.a === 'relance' || r.a === 'mise') { l.g = Math.min(l.g, h.relances > 1 ? .1 : .24); l.rel++; } else if (r.a === 'suit') { l.g = Math.min(l.g, h.relances ? .3 : .5); if (!h.relances) m.suiveurs++; } }
        else if (r.a === 'relance' || r.a === 'mise') { l.rel++; l.t = Math.min(.95, Math.max(l.t, r.a === 'relance' ? .8 : .55) + .1); } else if (r.a === 'suit') l.t = Math.min(.9, Math.max(l.t, .5) + .05);
        T.tour = null; H.annule(T.t.jeu); T.t.jeu = null;
        dis(T, 'action', { s: s.i, a: r.a, montant: r.montant, total: r.total, tapis: r.tapis ? 1 : 0, rendu: h.rendu });
        ctx.diffuse(T.room);
        suite(T); return true;
    }
    function choixRobot(T, i) {
        const m = T.main, h = m.h, p = h.j[i], n = h.j.length, o = R.options(h, i), V = h.j.map((q, k) => k).filter(k => k !== i && !h.j[k].couche);
        const position = n === 2 ? (i === 1 ? .9 : .5) : i === 0 && h.rue === 0 ? .3 : i === 1 && h.rue === 0 ? .5 : i / (n - 1);
        const d = R.decide({ cartes: p.cartes, table: h.table, o, pot: h.j.reduce((a, q) => a + q.total, 0), gb: h.gb, mise: p.mise, tapis: p.tapis, position, relances: h.relances || 0, mesRelances: m.lu[i].rel,
            adv: { total: n, suiveurs: h.relances ? 0 : m.suiveurs }, gammes: V.map(k => ({ g: m.lu[k].g, t: h.rue ? m.lu[k].t : 0 })) }, m.S[i].robot.profil, rnd, tirages);
        return d.a === 'relance' && !(o.relance && d.total >= o.min && d.total <= o.max) ? { a: o.check ? 'check' : 'suit' } : d;
    }

    /* ---------- fin de la main ---------- */
    function finMain(T) {
        const m = T.main, h = m.h, P = R.partage(h), room = T.room;
        if (P.abattage) {
            const tous = m.surTable || h.j.some(p => !p.couche && p.tapis === 0); let best = -1;
            for (const i of R.ordreAbattage(h)) { // chacun montre s'il bat ce qui est déjà montré ; sinon il jette ses cartes sans les montrer (sauf s'il préfère les montrer)
                if (tous || P.forces[i] >= best || m.S[i].montrePerd) m.montre.add(i);
                best = Math.max(best, m.montre.has(i) ? P.forces[i] : -1);
            }
            P.pots.forEach(x => x.gagnants.forEach(i => m.montre.add(i)));
        }
        const parPot = P.pots.map(x => ({ montant: x.montant, s: x.gagnants.map(i => m.S[i].i), parts: x.parts, nom: P.abattage ? R.nom(P.forces[x.gagnants[0]]) : null }));
        const g0 = P.pots.length ? P.pots[0].gagnants[0] : 0;
        T.fin = { abattage: P.abattage, pots: parPot, gains: {}, noms: {}, cinq: P.abattage ? R.cinq(h.j[g0].cartes.concat(h.table)) : [] };
        m.montre.forEach(i => { if (P.abattage) T.fin.noms[m.S[i].i] = R.nom(P.forces[i]); });
        const detail = parPot.length && parPot[0].nom ? parPot[0].nom : 'Tout le monde s\'est couché', lignes = [];
        h.j.forEach((p, i) => {
            const s = m.S[i], gain = P.gains[i], mise = p.total;
            if (gain) T.fin.gains[s.i] = gain;
            s.net = gain - mise;
            if (s.joueur) {
                if (mise > 0) { // une ligne par main dans les paris en direct ; les jetons viennent du tapis, le solde ne bouge donc pas
                    s.joueur.balance += mise; const l = ctx.engage(room, s.joueur, 'po', mise, { detail }); ctx.regle(room, s.joueur, l, { mise, gain }); s.joueur.balance -= gain;
                }
                lignes.push({ cle: s.cle, cartes: p.cartes, net: s.net });
            }
            s.tapis = p.tapis + gain;
            if (s.leve) { rends(T, s, s.tapis); s.tapis = 0; }
        });
        T.phase = 'fin'; T.tour = null;
        T.preuves.set(m.num, m); if (T.preuves.size > 40) T.preuves.delete(T.preuves.keys().next().value);
        T.hist.unshift({ num: m.num, table: h.table.slice(), pot: h.j.reduce((a, p) => a + p.total, 0), gagnants: parPot.map(x => ({ noms: x.s.map(i => nomDe(m.S.find(s => s.i === i))), montant: x.montant, main: x.nom })), m, lignes }); if (T.hist.length > 15) T.hist.pop();
        dis(T, 'fin'); ctx.diffuse(room);
        minuterie(T, 'jeu', (P.abattage ? 4000 : 2200) + (parPot.length - 1) * 1300, () => entreMains(T));
    }

    /* ---------- s'asseoir, se lever ---------- */
    function assieds(T, o) {
        const i = PLACES.find(k => !T.sieges[k]); if (i === undefined) return null;
        const s = T.sieges[i] = Object.assign({ i, joueur: null, robot: null, cle: null, tapis: 0, absent: false, pause: false, leve: false, reserve: RESERVE, recave: 0, montrePerd: false, rates: 0, tAbs: null }, o); s.cave = s.tapis; return s;
    }
    /** quitte la table tout de suite : le tapis est rendu, les jetons déjà misés restent dans le pot */
    function quitte(T, s) {
        if (s.leve) return;
        H.annule(s.tAbs); s.tAbs = null; const i = rangMain(T, s), p = i >= 0 ? T.main.h.j[i] : null;
        s.leve = true;
        if (T.hote === s.cle) { const a = humains(T)[0]; T.hote = a ? a.cle : null; }
        if (p && T.phase === 'jeu') { // en pleine main : il se couche ; déjà à tapis, il reste dans le coup et son gain éventuel ira à son solde
            const h = T.main.h, avant = h.tour, couche = R.abandonne(h, i);
            s.tapis = 0; rends(T, s, p.tapis); p.tapis = 0;
            if (couche) dis(T, 'action', { s: s.i, a: 'couche', montant: 0, total: p.mise, tapis: 0, rendu: h.rendu, parti: 1 }); else dis(T, 'etat');
            if (h.finie || h.tour !== avant) { H.annule(T.t.jeu); T.t.jeu = null; suite(T, 500); }
        } else {
            rends(T, s, s.tapis); s.tapis = 0;
            if (!p) T.sieges[s.i] = null;
            if (!p && !humains(T).length && T.phase === 'attente') ferme(T); else dis(T, 'etat');
        }
        ctx.diffuse(T.room);
    }
    function absent(T, s) {
        if (s.absent) return; s.absent = true; s.absDepuis = H.la();
        H.annule(s.tAbs); s.tAbs = H.apres(ABSENT, () => { s.tAbs = null; quitte(T, s); });
        dis(T, 'etat'); if (T.phase === 'jeu' && T.tour && T.tour.s === s.i) tourDe(T);
    }
    function present(T, s) {
        if (s.absent) { s.absent = false; H.annule(s.tAbs); s.tAbs = null; if (s.tapis === 0 && rangMain(T, s) < 0) s.tAbs = H.apres(RUINE, () => { s.tAbs = null; if (s.tapis === 0) quitte(T, s); }); }
        if (T.phase === 'jeu' && T.tour && T.tour.s === s.i) { T.tour = null; tourDe(T); } // il revient pendant son tour : son temps repart
        essaie(T);
    }
    function part(room, player, sid) { // il quitte l'écran du poker, ou sa connexion est coupée
        const T = room._po; if (!T || (sid && T.vus.get(player) !== sid)) return;
        T.vus.delete(player); const s = siegeDe(T, player); if (s) absent(T, s);
    }
    function robot(T, profil) {
        const pris = new Set(T.room.players.map(p => p.name.toLowerCase()).concat(occupes(T).filter(s => s.robot).map(s => s.robot.nom.toLowerCase()))), libres = NOMS.filter(n => !pris.has(n.toLowerCase()));
        const h = humains(T).find(s => s.cle === T.hote), cave = Math.max(40 * T.gb, Math.min(200 * T.gb, h ? Math.max(h.cave, h.tapis) : 100 * T.gb));
        const s = assieds(T, { robot: { nom: libres[Math.floor(rnd() * libres.length)], profil }, tapis: cave }); if (s) T.banque -= cave; return s;
    }

    /* ---------- événements ---------- */
    const API = {
        ouvre(T, player, d, socket) { T.vus.set(player, socket.id); socket.data.po = { room: T.room, player }; const s = siegeDe(T, player); if (s) present(T, s); dis(T, 'etat'); },
        ferme(T, player, d, socket) { part(T.room, player, socket.id); },
        assis(T, player, d, socket) {
            if (siegeDe(T, player)) return; if (ancien(T, player)) return erreur(socket, 'Attends la fin de la main en cours.');
            const seul = !humains(T).length && !T.main, gb = Math.floor(Number(d.gb));
            if (seul) { T.gb = estCran(gb) ? gb : T.gb || cran(suggere(T.room)); T.pb = T.gb / 2; }
            const b = bornes(T, player), cave = Math.floor(Number(d.cave));
            if (!(b.max > 0)) return erreur(socket, 'Il te faut des jetons pour t\'asseoir.');
            if (!Number.isFinite(cave) || cave < b.min || cave > b.max) return erreur(socket, `Cave entre ${b.min} et ${b.max} jetons.`);
            const s = assieds(T, { joueur: player, cle: player.account || player.name, tapis: cave }); if (!s) return erreur(socket, 'La table est complète.');
            OU.set(player, T); player.balance -= cave; if (!T.hote) T.hote = s.cle;
            T.vus.set(player, socket.id); socket.data.po = { room: T.room, player };
            // premier assis, seul : il peut demander des robots en même temps
            if (seul && Array.isArray(d.robots)) d.robots.slice(0, 5).forEach(p => { if (R.PROFILS[p]) robot(T, p); });
            dis(T, 'etat', { arrive: s.i }); ctx.diffuse(T.room); essaie(T);
        },
        leve(T, player) { const s = siegeDe(T, player); if (s) quitte(T, s); },
        recave(T, player, d, socket) {
            const s = siegeDe(T, player); if (!s) return; const enMain = rangMain(T, s) >= 0 && T.phase === 'jeu', p = enMain ? T.main.h.j[rangMain(T, s)] : null;
            const b = bornes(T, player, p ? p.tapis + p.total : s.tapis), m = Math.floor(Number(d.montant));
            if (m === 0) { s.recave = 0; return dis(T, 'etat'); }
            if (!Number.isFinite(m) || m < 1 || m > b.max) return erreur(socket, b.max > 0 ? `Tu peux ajouter jusqu'à ${b.max} jetons.` : 'Ton tapis est déjà au maximum.');
            if (T.phase !== 'attente' && rangMain(T, s) >= 0) s.recave = m; // main en cours : servi dès qu'elle est finie
            else { player.balance -= m; s.tapis += m; s.recave = 0; if (!s.absent) { H.annule(s.tAbs); s.tAbs = null; } ctx.diffuse(T.room); }
            s.pause = false; dis(T, 'etat'); essaie(T);
        },
        agir(T, player, d) { const s = siegeDe(T, player), i = s ? rangMain(T, s) : -1; if (i < 0 || (d.num != null && d.num !== T.num)) return; s.rates = 0; if (!agir(T, i, String(d.a), d.total)) dis(T, 'etat'); },
        pause(T, player, d) { const s = siegeDe(T, player); if (!s) return; s.pause = !!d.on; s.rates = 0; dis(T, 'etat'); if (s.pause && T.phase === 'jeu' && T.tour && T.tour.s === s.i) tourDe(T); essaie(T); },
        reglage(T, player, d) { const s = siegeDe(T, player); if (s) { s.montrePerd = !!d.montre; dis(T, 'etat'); } },
        montre(T, player) { const s = siegeDe(T, player), i = s ? rangMain(T, s) : -1; if (i < 0 || T.phase !== 'fin' || T.main.montre.has(i)) return; T.main.montre.add(i); const c = T.main.h.j[i].cartes, t = T.main.h.table; T.fin.noms[s.i] = t.length >= 3 ? R.nom(R.evalue(c.concat(t))) : R.nomDepart(c); dis(T, 'montre', { s: s.i }); },
        robot(T, player, d, socket) {
            const s = siegeDe(T, player); if (!s || T.hote !== s.cle) return erreur(socket, 'Seul l\'hôte de la table peut ajouter des robots.');
            if (occupes(T).filter(x => x.robot).length >= 5) return erreur(socket, 'Cinq robots au maximum.');
            const r = robot(T, R.PROFILS[d.profil] ? d.profil : 'equilibre'); if (!r) return erreur(socket, 'La table est complète.');
            dis(T, 'etat', { arrive: r.i }); essaie(T);
        },
        renvoie(T, player, d, socket) { const s = siegeDe(T, player), r = T.sieges[d.s | 0]; if (!s || T.hote !== s.cle) return erreur(socket, 'Seul l\'hôte de la table peut retirer un robot.'); if (r && r.robot) quitte(T, r); },
        blindes(T, player, d, socket) {
            const s = siegeDe(T, player), gb = Math.floor(Number(d.gb)); if (!s || T.hote !== s.cle) return erreur(socket, 'Seul l\'hôte de la table choisit les blinds.');
            if (!estCran(gb)) return erreur(socket, 'Blinds invalides.');
            if (T.phase === 'attente') { T.gb = gb; T.pb = gb / 2; T.gbSuiv = 0; } else T.gbSuiv = gb === T.gb ? 0 : gb; // main en cours : à la prochaine
            dis(T, 'etat');
        },
        // les dernières mains, avec mes cartes à moi seulement
        hist(T, player, d, socket) {
            const cle = player.account || player.name;
            socket.emit('po-hist', T.hist.map(x => { const l = x.lignes.find(y => y.cle === cle); return { num: x.num, table: x.table, pot: x.pot, gagnants: x.gagnants, montre: [...x.m.montre].map(i => ({ nom: nomDe(x.m.S[i]), cartes: x.m.h.j[i].cartes })), moi: l ? { cartes: l.cartes, net: l.net } : null }; }));
        },
        // preuve d'une main finie : toutes les empreintes, et l'ouverture des seules cartes que ce joueur a vues
        preuve(T, player, d, socket) {
            const m = T.preuves.get(d.num | 0); if (!m) return socket.emit('po-preuve', { num: d.num | 0, rien: true });
            const n = m.h.j.length, vues = new Set(m.h.table.map((_, k) => 2 * n + k));
            m.S.forEach((s, i) => { if (m.montre.has(i) || s.joueur === player) { vues.add(i); vues.add(n + i); } });
            socket.emit('po-preuve', { num: m.num, empreinte: m.pr.empreinte, feuilles: m.pr.feuilles, ouvertes: [...vues].sort((a, b) => a - b).map(i => ({ i, c: m.h.paquet[i], sel: m.pr.sels[i] })) });
        }
    };

    return {
        id: 'po',
        socket(socket) {
            Object.keys(API).forEach(k => socket.on('po-' + k, d => {
                try {
                    d = d && typeof d === 'object' ? d : {}; const { room, player } = ctx.trouve(socket, d.roomCode); if (!room || !player) return;
                    if (k === 'ferme' && !room._po) return;
                    if (!ctx.jouable(room)) { if (k === 'ouvre' || k === 'assis') erreur(socket, 'La partie n\'est pas en cours.'); return; }
                    API[k](tableDe(room), player, d, socket);
                } catch (e) { console.error('po-' + k, e); }
            }));
            socket.on('disconnect', () => { const q = socket.data.po; if (q) part(q.room, q.player, socket.id); });
        },
        joueur(player) { const T = OU.get(player), s = T && siegeDe(T, player); return s ? { reprise: true } : null; }, // assis : après un rechargement de page, on revient à la table
        enJeu(player) {
            let t = 0; const T = OU.get(player); if (!T) return 0;
            for (const s of T.sieges) if (s && s.joueur === player) { const i = rangMain(T, s), p = i >= 0 && T.phase === 'jeu' ? T.main.h.j[i] : null; t += p ? p.tapis + p.total : s.tapis; }
            return t;
        },
        regler(room, player) { const T = room._po; if (!T) return; const s = siegeDe(T, player); if (s) quitte(T, s); T.vus.delete(player); },
        fin(room) { // fin de session : les mises de la main en cours sont remboursées, les tapis rendus
            const T = room._po; if (!T) return; arrete(T);
            if (T.main && T.phase === 'jeu') T.main.h.j.forEach((p, i) => { T.main.S[i].tapis = p.tapis + p.total; });
            const S = new Set(occupes(T).concat(T.main && T.phase === 'jeu' ? T.main.S : [])); S.forEach(s => { rends(T, s, s.tapis); s.tapis = 0; }); T.sieges.fill(null);
            const g = [...T.preuves.values()].map(m => ({ num: m.num, graine: m.graine, empreinte: m.pr.empreinte }));
            for (const sid of T.vus.values()) ctx.io.to(sid).emit('po-graines', g);
            T.main = null; T.phase = 'attente'; room._po = null;
        },
        detruire(room) { const T = room._po; if (T) { arrete(T); T.sieges.fill(null); T.vus.clear(); } room._po = null; },
        _table: tableDe, _vue: vue // pour les tests
    };
};
