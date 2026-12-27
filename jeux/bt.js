'use strict';
/* =====================================================================================
   JEUX/BT.JS — Blackjack entre amis : sept sièges, un croupier, un seul sabot, une manche après l'autre.
   Les règles viennent de blackjack.js (assurance, doubler, séparer, 3 pour 2, croupier reste sur 17).
   -------------------------------------------------------------------------------------
   Déroulé : mises (12 s dès la première mise) → donne → assurance (si As) → chacun son tour (15 s) → croupier → paiement → mises…
   Équité  : l'ordre des 312 cartes vient d'une graine secrète. Son empreinte SHA-256 est publiée avant la première carte,
             la graine est révélée quand on change de sabot. La carte cachée n'est jamais envoyée avant d'être retournée.
   Événements reçus : bt-entrer · bt-sortir · bt-siege {siege, prendre} · bt-miser {siege, montant} (0 = reprendre) ·
                      bt-assurance {oui} · bt-agir {action, d}        envoyé : bt-etat (état complet + « geste » à animer)
   ===================================================================================== */
const BJ = require('../blackjack');
const SIEGES = 7, PAQUETS = 6, COUPE = 78, PROPOSES = [3, 1, 5, 2, 4, 0, 6]; // sièges proposés : le centre d'abord, puis en laissant de la place entre les joueurs
const RYTHME = Number(process.env.BT_RYTHME) || 1; // tests seulement : 0.02 = cinquante fois plus vite
const T = { mises: 12000, tousPrets: 1600, seul: 350, assurance: 8000, decision: 15000, absent: 900, coupe: 4000, regarde: 1250, pose: 950, paie: 4300 };
const LEURRE = [{ r: 9, s: 0 }, { r: 9, s: 0 }]; // faux croupier à 20 : la main d'un joueur se termine sans que le vrai croupier ne joue
const total = c => BJ.score(c).total;

module.exports = ctx => {
    const { io, alea } = ctx, tables = new Map(), chez = new WeakMap(); // chez : joueur → sa table

    /* ---------- sabot ---------- */
    function sabotNeuf(t) {
        const graine = alea.graine(), c = [];
        for (let p = 0; p < PAQUETS; p++) for (let s = 0; s < 4; s++) for (let r = 0; r < 13; r++) c.push({ r, s });
        for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(alea.u(graine, 'melange:' + i) * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
        return { n: ++t.numero, graine, hash: alea.hash(graine), cartes: c }; // on tire par la fin
    }
    const range = (t, s) => { t.sabot = { n: s.n, graine: s.graine, hash: s.hash }; };
    // changement normal, entre deux manches : tout l'ancien sabot est rangé, sa graine devient publique
    function change(t) { if (t.sabot) t.finis.push(t.sabot); const s = sabotNeuf(t); t.pioche.length = 0; t.pioche.push(...s.cartes); range(t, s); t.melange = true; publie(t); }
    const publie = t => { if (t.finis.length) { const v = t.finis.pop(); t.finis.length = 0; t.vieux = { n: v.n, graine: v.graine, hash: v.hash }; } };
    // secours (sept joueurs qui séparent tout) : un sabot neuf est glissé dessous ; l'ancienne graine attend la fin de la manche
    function assure(t, n) { if (t.pioche.length >= n) return; const s = sabotNeuf(t); t.pioche.unshift(...s.cartes); t.finis.push(t.sabot); range(t, s); }
    const tire = t => { assure(t, 1); return t.pioche.pop(); };

    /* ---------- table ---------- */
    function table(room) {
        let t = tables.get(room.code); if (t) return t;
        t = { room, n: 0, d: 0, numero: 0, phase: 'attente', sieges: Array(SIEGES).fill(null), presents: new Set(), pioche: [], finis: [], sabot: null, vieux: null, croupier: [], cachee: true, tour: -1, fin: 0, total: 0, geste: null, histo: [], minuterie: null };
        tables.set(room.code, t); change(t); t.melange = false; return t;
    }
    const occupes = t => t.sieges.map((s, i) => [s, i]).filter(x => x[0]), places = (t, p) => occupes(t).filter(([s]) => s.p === p), jeu = t => occupes(t).filter(([s]) => s.r);
    const la = (t, p) => p.connected !== false && t.presents.has(p);
    function dans(t, ms, f) { clearTimeout(t.minuterie); t.minuterie = setTimeout(() => { t.minuterie = null; if (tables.get(t.room.code) === t) garde(t, () => f(t)); }, Math.max(0, ms * RYTHME)); }
    // une erreur ne doit jamais bloquer la table ni faire tomber le serveur : on rend les mises et on rouvre
    function garde(t, f) { try { f(); } catch (e) { console.error('bt', e); jeu(t).forEach(([s]) => { if (!s.res) ctx.rembourse(t.room, s.p, s.ligne, s.r.bet); s.r = null; }); ouvre(t); } }
    const echeance = (t, ms) => { t.total = ms; t.fin = ms ? Date.now() + ms * RYTHME : 0; };

    function vueMain(h, issue) { const s = BJ.score(h.cards); return { c: h.cards.map(x => [x.r, x.s]), mise: h.bet, double: h.doubled, fini: h.done, total: s.total, souple: s.soft && s.total < 21, bj: BJ.isBlackjack(h.cards, h.split), issue: issue ? issue.outcome : null, gain: issue ? issue.gain : 0 }; }
    function etat(t) {
        const visible = t.cachee ? t.croupier.slice(0, 1) : t.croupier, sc = visible.length ? BJ.score(visible) : { total: 0 };
        const s = t.tour >= 0 ? t.sieges[t.tour] : null, r = s && s.r && s.r.phase === 'player' ? s.r : null;
        return {
            n: t.n, d: t.d, phase: t.phase, reste: t.fin ? Math.max(0, t.fin - Date.now()) : 0, total: t.total, geste: t.geste, tour: t.tour, pause: !!t.pause,
            peut: r && !t.pause ? { double: BJ.canDouble(r), separe: BJ.canSplit(r), cout: r.hands[r.active].bet } : null,
            sabot: { n: t.sabot.n, hash: t.sabot.hash, reste: t.pioche.length, sur: PAQUETS * 52 }, vieux: t.vieux, histo: t.histo,
            croupier: { c: visible.map(x => [x.r, x.s]), cachee: t.cachee && t.croupier.length > 1, total: sc.total, souple: !!sc.soft && sc.total < 21, bj: !t.cachee && BJ.isBlackjack(t.croupier) },
            sieges: t.sieges.map(s => s && { nom: s.p.name, la: la(t, s.p), mise: s.r ? 0 : s.mise, active: s.r && s.r.phase === 'player' ? s.r.active : -1, attend: !!(s.r && s.r.phase === 'insurance' && t.phase === 'assurance' && !s.repondu),
                assurance: s.r ? s.r.insurance : 0, cout: s.r && t.phase === 'assurance' ? BJ.insuranceCost(s.r) : 0, gainAssurance: s.res ? s.res.insuranceWin : 0, net: s.res ? s.net : null, rendu: s.res ? s.gain : 0,
                mains: s.r ? s.r.hands.map((h, i) => vueMain(h, s.res && Object.assign({}, s.res.hands[i], { gain: Math.floor(s.res.hands[i].winnings) }))) : [] })
        };
    }
    function envoie(t, geste = null) { t.geste = geste; t.n++; io.to(ctx.salle(t.room, 'bt')).emit('bt-etat', etat(t)); }

    /* ---------- une manche ---------- */
    function ouvre(t) {
        clearTimeout(t.minuterie); t.minuterie = null; t.croupier = []; t.cachee = true; t.tour = -1; t.pause = false; echeance(t, 0);
        t.sieges.forEach((s, i) => { if (!s) return; if (!t.presents.size) rend(s); s.r = s.res = null; s.ligne = null; s.repondu = false; s.absent = la(t, s.p) ? 0 : (s.absent || 0) + 1; if (s.parti || s.absent > 1) { rend(s); t.sieges[i] = null; } });
        publie(t);
        // quelqu'un attend debout et tout est pris : les deuxièmes sièges sont rendus
        const debout = [...t.presents].filter(p => p.connected !== false && !places(t, p).length);
        for (const p of debout) { if (!t.sieges.some(s => !s)) { const d = occupes(t).find(([s, i]) => places(t, s.p).length > 1 && places(t, s.p)[0][1] !== i); if (!d) break; t.sieges[d[1]] = null; } assied(t, p); }
        if (!t.presents.size || !ctx.jouable(t.room)) { t.phase = 'attente'; return envoie(t, { type: 'ramasse' }); }
        t.phase = 'mises'; if (t.pioche.length <= COUPE) change(t);
        const m = t.melange; t.melange = false; envoie(t, { type: 'ramasse', melange: m });
    }
    // après chaque mise : départ tout de suite si tout le monde a misé, sinon dans 12 s au plus
    function compte(t) {
        if (t.phase !== 'mises') return; const o = occupes(t), misent = o.filter(([s]) => s.mise > 0);
        if (!misent.length) { clearTimeout(t.minuterie); t.minuterie = null; echeance(t, 0); return; }
        const tous = o.every(([s]) => s.mise > 0 || !la(t, s.p) || s.passe > 1) /* celui qui regarde sans miser ne retarde personne */, joueurs = new Set(misent.map(([s]) => s.p)).size, ms = tous ? (joueurs > 1 ? T.tousPrets : T.seul) : T.mises, reste = t.fin ? t.fin - Date.now() : Infinity;
        if (!t.fin || (tous && reste > ms * RYTHME)) { echeance(t, ms); dans(t, ms, donne); }
        else if (!tous && t.total < T.mises) { echeance(t, T.mises); dans(t, T.mises, donne); } // quelqu'un a repris sa mise ou vient de s'asseoir
    }
    function donne(t) {
        const { room } = t; if (!ctx.jouable(room)) return;
        const liste = occupes(t).filter(([s]) => s.mise > 0 && room.players.includes(s.p)); if (!liste.length) { t.phase = 'mises'; echeance(t, 0); return envoie(t); }
        assure(t, liste.length * 2 + 2); occupes(t).forEach(([s]) => { s.passe = s.mise > 0 ? 0 : (s.passe || 0) + 1; });
        for (const [s] of liste) { s.p.balance += s.mise; s.ligne = ctx.engage(room, s.p, 'bt', s.mise); s.r = { deck: t.pioche, bet: s.mise, hands: [{ cards: [], bet: s.mise, doubled: false, done: false, split: false }], active: 0, dealer: LEURRE.slice(), insurance: 0, holeRevealed: false, phase: 'insurance', result: null }; s.res = null; s.repondu = false; s.mise = 0; }
        t.croupier = []; t.cachee = true;
        for (let tour = 0; tour < 2; tour++) { for (const [s] of liste) s.r.hands[0].cards.push(tire(t)); t.croupier.push(tire(t)); }
        const pas = liste.length > 3 ? 230 : 310; t.phase = 'donne'; t.tour = -1; echeance(t, 0); envoie(t, { type: 'donne', pas }); ctx.diffuse(room);
        dans(t, (liste.length * 2 + 2) * pas + 1150, apresDonne);
    }
    function apresDonne(t) {
        if (t.croupier[0].r !== 0) { jeu(t).forEach(([s]) => BJ.insure(s.r, false)); return regarde(t); }
        jeu(t).forEach(([s]) => { if (BJ.insuranceCost(s.r) < 1 || s.p.balance < BJ.insuranceCost(s.r) || !la(t, s.p)) s.repondu = true; });
        if (jeu(t).every(([s]) => s.repondu)) return finAssurance(t);
        t.phase = 'assurance'; echeance(t, T.assurance); envoie(t); dans(t, T.assurance, finAssurance);
    }
    function finAssurance(t) { jeu(t).forEach(([s]) => { if (s.r.phase === 'insurance') BJ.insure(s.r, !!s.assure); s.repondu = true; s.assure = false; }); regarde(t); }
    // le croupier regarde sa carte cachée s'il montre un As ou une carte de 10
    function regarde(t) {
        t.phase = 'regard'; echeance(t, 0); const v = BJ.val(t.croupier[0].r); if (v < 10) return suivant(t);
        envoie(t, { type: 'regarde' }); const bj = BJ.isBlackjack(t.croupier); dans(t, T.regarde, () => bj ? croupier(t) : suivant(t));
    }
    function suivant(t) {
        t.pause = false; const x = jeu(t).find(([s]) => s.r.phase === 'player'); if (!x) return croupier(t);
        t.phase = 'joueurs'; t.tour = x[1]; decision(t);
    }
    // avant : temps laissé à l'animation avant que le chrono ne parte. Coupure ou page rechargée : quelques secondes pour revenir
    function decision(t, geste = null, avant = 0) {
        const s = t.sieges[t.tour], ms = avant + (la(t, s.p) ? T.decision : s.parti ? T.absent : T.coupe); t.d++; t.pause = false; echeance(t, ms); envoie(t, geste);
        dans(t, ms, () => { BJ.stand(s.r); suite(t, { type: 'reste', siege: t.tour, auto: true }, 250); });
    }
    function suite(t, geste, ms) { // après une action : même joueur, ou petite pause puis joueur suivant
        const s = t.sieges[t.tour]; if (s && s.r && s.r.phase === 'player') return decision(t, geste, ms);
        t.d++; t.pause = true; echeance(t, 0); envoie(t, geste); dans(t, ms, suivant);
    }
    function croupier(t) {
        const joue = !BJ.isBlackjack(t.croupier) && jeu(t).some(([s]) => s.r.hands.some(h => total(h.cards) <= 21 && !BJ.isBlackjack(h.cards, h.split)));
        t.phase = 'croupier'; t.tour = -1; t.pause = false; t.cachee = false; echeance(t, 0); if (joue) while (total(t.croupier) < 17) t.croupier.push(tire(t));
        envoie(t, { type: 'croupier' }); dans(t, 1250 + (t.croupier.length - 2) * 900, paie);
    }
    function regleSiege(t, s, cartes) { // règle un siège contre une main de croupier donnée
        const r = s.r; r.dealer = cartes; r.phase = 'done'; const res = BJ.settle(r), brut = res.winnings, gain = Math.floor(brut) + (brut % 1 ? alea.entier(2) : 0); // demi-jeton : tiré au sort, espérance exacte
        s.res = res; s.gain = gain; s.net = ctx.regle(t.room, s.p, s.ligne, { mise: r.bet, gain }); s.ligne = null;
    }
    function paie(t) {
        jeu(t).forEach(([s]) => regleSiege(t, s, t.croupier)); const bj = BJ.isBlackjack(t.croupier), d = total(t.croupier);
        t.histo.unshift(bj ? 'BJ' : d > 21 ? 'saute' : String(d)); t.histo.length = Math.min(t.histo.length, 14);
        t.phase = 'paiement'; echeance(t, 0); envoie(t, { type: 'paie' }); ctx.diffuse(t.room); dans(t, T.paie, ouvre);
    }

    /* ---------- s'asseoir, partir ---------- */
    function assied(t, p, i) { if (i === undefined) i = PROPOSES.find(k => !t.sieges[k]); if (i === undefined || t.sieges[i]) return false; t.sieges[i] = { p, mise: 0, r: null, res: null, ligne: null, absent: 0 }; chez.set(p, t); return true; }
    const rend = s => { if (s.mise > 0 && !s.r) { s.p.balance += s.mise; s.mise = 0; } };
    function sort(t, p) { // il ferme l'écran : sans main en cours il rend ses sièges, sinon ses mains restent toutes seules
        t.presents.delete(p); places(t, p).forEach(([s, i]) => { if (s.r) s.parti = true; else { rend(s); t.sieges[i] = null; } });
        if (t.phase === 'mises') { compte(t); envoie(t); if (!t.presents.size) ouvre(t); } else hate(t, p); ctx.diffuse(t.room);
    }
    function hate(t, p) { const s = t.sieges[t.tour]; if (t.phase === 'joueurs' && !t.pause && s && s.p === p) decision(t); else if (t.phase === 'assurance') { places(t, p).forEach(([x]) => { x.repondu = true; }); if (jeu(t).every(([x]) => x.repondu)) dans(t, 200, finAssurance); } }

    return {
        id: 'bt',
        voir(room) {
            const t = tables.get(room.code); if (!t || !t.croupier.length || t.phase === 'paiement') return null;
            const c = x => ctx.carte(x), l = [`Croupier : ${t.croupier.map(c).join(' ')} (${total(t.croupier)})`]; if (t.cachee && t.pioche.length) l.push('Prochaine carte : ' + c(t.pioche[t.pioche.length - 1])); return l;
        },
        socket(socket) {
            const ici = d => { const { room, player } = ctx.trouve(socket, d && d.roomCode); return room && player ? { room, p: player, t: tables.get(room.code) } : {}; };
            const refus = m => { socket.emit('error-message', m); };
            const sur = (ev, f) => socket.on(ev, d => { const x = ici(d); if (x.p && (x.t || ev === 'bt-entrer')) try { f(x, d || {}); } catch (e) { console.error(ev, e); } });
            sur('bt-entrer', ({ room, p }) => {
                if (!ctx.jouable(room)) return; const t = table(room); socket.join(ctx.salle(room, 'bt')); t.presents.add(p); chez.set(p, t); places(t, p).forEach(([s]) => { s.parti = false; s.absent = 0; });
                const neuf = !places(t, p).length && assied(t, p); if (t.phase === 'attente') return ouvre(t); if (neuf) { compte(t); envoie(t); } else { socket.emit('bt-etat', etat(t)); hate(t, p); }
            });
            sur('bt-sortir', ({ room, p, t }) => { socket.leave(ctx.salle(room, 'bt')); sort(t, p); });
            sur('bt-siege', ({ p, t }, { siege, prendre }) => {
                siege = Number(siege); if (!Number.isInteger(siege) || siege < 0 || siege >= SIEGES || !t.presents.has(p)) return; const s = t.sieges[siege];
                if (prendre) {
                    if (s) return refus('Ce siège est pris.'); const n = places(t, p).length; if (n >= 2) return refus('Deux sièges maximum.');
                    if (n && [...t.presents].some(q => q.connected !== false && !places(t, q).length)) return refus('Un ami attend une place.'); assied(t, p, siege);
                } else { if (!s || s.p !== p) return; if (s.r && t.phase !== 'paiement') return refus('Finis d\'abord ta main.'); if (s.r) s.parti = true; else { rend(s); t.sieges[siege] = null; } ctx.diffuse(t.room); }
                compte(t); envoie(t);
            });
            sur('bt-miser', ({ room, p, t }, { siege, montant }) => {
                const s = t.sieges[Number(siege)]; if (!s || s.p !== p || !t.presents.has(p)) return; if (t.phase !== 'mises' || !ctx.jouable(room)) return refus('Les mises sont fermées : attends la prochaine manche.');
                const avant = s.mise; p.balance += avant; s.mise = 0;
                if (Number(montant) !== 0) { const n = ctx.mise(socket, p, montant); if (n === null) { p.balance -= avant; s.mise = avant; return; } p.balance -= n; s.mise = n; }
                compte(t); envoie(t, { type: 'mise', siege: Number(siege) }); ctx.diffuse(room);
            });
            sur('bt-assurance', ({ room, p, t }, { oui, siege }) => {
                if (t.phase !== 'assurance') return;
                places(t, p).forEach(([s, i]) => {
                    if (!s.r || s.repondu || s.r.phase !== 'insurance' || (siege !== undefined && Number(siege) !== i)) return; const cout = BJ.insuranceCost(s.r);
                    if (oui && p.balance < cout) return refus('Solde insuffisant pour l\'assurance !'); if (oui) p.balance -= cout; s.repondu = true; BJ.insure(s.r, !!oui);
                });
                if (jeu(t).every(([s]) => s.repondu)) { clearTimeout(t.minuterie); dans(t, 350, finAssurance); } envoie(t, { type: 'assurance' }); ctx.diffuse(room);
            });
            sur('bt-agir', ({ room, p, t }, { action, d }) => {
                const s = t.sieges[t.tour]; if (t.phase !== 'joueurs' || t.pause || !s || s.p !== p || Number(d) !== t.d) return; // d : numéro de la décision (un double appui ne tire pas deux cartes)
                const r = s.r, siege = t.tour, main = r.active, paye = quoi => { const c = r.hands[main].bet; if (p.balance < c) { refus('Solde insuffisant pour ' + quoi + ' !'); return false; } p.balance -= c; return true; };
                assure(t, 2);
                if (action === 'tirer') { BJ.hit(r); suite(t, { type: 'tire', siege, main }, T.pose); }
                else if (action === 'rester') { BJ.stand(r); suite(t, { type: 'reste', siege, main }, 250); }
                else if (action === 'doubler') { if (!BJ.canDouble(r) || !paye('doubler')) return; BJ.doubleDown(r); suite(t, { type: 'double', siege, main }, T.pose + 250); ctx.diffuse(room); }
                else if (action === 'separer') { if (!BJ.canSplit(r) || !paye('séparer')) return; BJ.split(r); suite(t, { type: 'separe', siege, main }, T.pose + 700); ctx.diffuse(room); }
            });
            socket.on('disconnect', () => { tables.forEach(t => t.presents.forEach(p => { if (p.id === socket.id || p.connected === false) { t.presents.delete(p); hate(t, p); if (t.phase === 'mises') { compte(t); envoie(t); if (!t.presents.size && !occupes(t).some(([s]) => s.mise > 0)) { clearTimeout(t.minuterie); t.phase = 'attente'; } } } })); });
        },
        joueur(p) { const t = chez.get(p); if (!t || tables.get(t.room.code) !== t) return null; const l = places(t, p); return l.length ? { s: l.map(x => x[1]), j: l.some(([s]) => s.r && !s.res) } : null; },
        enJeu(p) { const t = chez.get(p); if (!t || tables.get(t.room.code) !== t) return 0; return places(t, p).reduce((a, [s]) => a + (s.r ? (s.res ? 0 : s.r.bet) : s.mise), 0); },
        regler(room, p) {
            const t = tables.get(room.code); if (!t) return; t.presents.delete(p); const l = places(t, p); if (!l.length) return; const sien = l.some(([, i]) => i === t.tour) && t.phase === 'joueurs';
            for (const [s, i] of l) {
                if (s.r && !s.res) { // sa main reste telle quelle ; le croupier est simulé avec les cartes suivantes du sabot
                    if (s.r.phase === 'insurance') BJ.insure(s.r, false); const c = t.croupier.slice(), k = t.pioche.length;
                    if (!BJ.isBlackjack(c) && s.r.hands.some(h => total(h.cards) <= 21 && !BJ.isBlackjack(h.cards, h.split))) for (let j = k - 1; total(c) < 17 && j >= 0; j--) c.push(t.pioche[j]);
                    regleSiege(t, s, c);
                } else rend(s);
                t.sieges[i] = null;
            }
            chez.delete(p); if (!jeu(t).length && !['mises', 'attente'].includes(t.phase)) return ouvre(t);
            if (t.phase === 'mises') compte(t); envoie(t); if (sien) { t.pause = true; dans(t, 300, suivant); } else if (t.phase === 'assurance' && jeu(t).every(([s]) => s.repondu)) dans(t, 200, finAssurance);
        },
        fin(room) {
            const t = tables.get(room.code); if (!t) return; clearTimeout(t.minuterie);
            occupes(t).forEach(([s]) => { if (s.r && !s.res) ctx.rembourse(room, s.p, s.ligne, s.r.bet); else rend(s); s.r = null; s.res = null; s.mise = 0; });
            if (t.sabot) t.finis = [t.sabot]; publie(t); t.phase = 'finie'; t.croupier = []; t.tour = -1; echeance(t, 0); envoie(t, { type: 'ramasse' }); tables.delete(room.code);
        },
        detruire(room) { const t = tables.get(room.code); if (t) clearTimeout(t.minuterie); tables.delete(room.code); },
        _tables: tables // pour les tests
    };
};
