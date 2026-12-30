'use strict';
/* =====================================================================
   ENTRE-SOIR.JS — le moteur d'« Action ou vérité » (av) et de « Crash à gages » (cg). Cartes : entre-gages.js. Appelé par jeux/en.js.
   ---------------------------------------------------------------------
   Même psychologie que Le scénario : la température ne monte que si tout le monde suit, et personne n'apprend ce que l'autre n'a pas partagé.
     · une carte faite chauffe un peu, une carte passée refroidit
     · « Plus chaud » : secret, ne compte que si tout le monde a appuyé pendant le même tour · « Doucement » : secret, un seul suffit
     · petites questions entre les tours : les réponses identiques, ou qui se complètent, sont montrées à la fin (à deux seulement), les autres jamais
     · les pistes communes (mots, toucher, regards…) font sortir plus souvent les cartes qui vont dans ce sens
     · à plus de deux : on ne tombe sur quelqu'un pour une carte à deux que si chacun a coché l'autre
   Phases : profil → [ eclair · palier ] → av → carte …            → refaire → souvenir
            profil → [ eclair · palier ] → vol → choisis → carte … → refaire → souvenir
   ===================================================================== */
const G = require('./entre-gages');
const TOURS = { av: { 5: 10, 8: 16, 12: 24 }, cg: { 5: 5, 8: 8, 12: 12 } }, VITESSE = .125, DEPART = 3200, ZONES = [1.6, 3, 6];

module.exports = ({ alea, phase, nom, prof, ecrisPour, niveau, joueur, actifs, connu, retient, versSalon, carteJ }) => {
    const un = l => l[alea(l.length)], modes = m => m === 'av' || m === 'cg', duo = t => t.d.part.length === 2, melange = l => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = alea(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const cap = t => t.d.cap, niv = t => Math.max(0, Math.min(cap(t), Math.floor(t.d.ch))), pas = (t, G_) => Object.assign(t.d, { rep: new Map(), tour: t.d.tour + 1, chrono: null }, G_ || {});
    const va = (t, p, sec) => { t.manche = t.d.n; phase(t, p, sec || 0); };
    const total = t => (t.mode === 'av' ? Math.max(TOURS.av[t.tours], t.d.part.length * 2) : TOURS.cg[t.tours]);
    const gain = t => Math.max(.1, Math.min(.34, (t.d.cap + .98 - t.d.ch) / (.72 * Math.max(4, t.d.total - t.d.n))));
    const accord = (t, a, b) => duo(t) || cap(t) < 1 || !!((t.d.avec[a] || []).includes(b) && (t.d.avec[b] || []).includes(a)), voisins = (t, k) => t.d.part.filter(x => x !== k && accord(t, k, x));

    function lance(t) {
        const part = melange(actifs(t)); t.d = { part, rep: new Map(), cap: niveau(t), n: 0, tour: 0, avec: {}, pi: {}, file: [], faits: [], eclairs: [], plus: new Set(), doux: new Set(), passes: 0, ensemble: 0, depuisE: 0, depuisQ: 0, maxi: 0, suiteV: {}, perso: t.cartes, mot: '' };
        const d = t.d; d.ch = t.depart === 'direct' ? d.cap : Math.max(0, d.cap - 2) + .1; d.total = total(t); d.gain = gain(t); d.depart = d.ch; d.paliers = t.tours === 12 ? 2 : 1;
        if (part.length > 2 && d.cap > 0 || part.some(k => !(joueur(t, k).prof || {}).g)) return va(t, 'profil'); suivant(t);
    }
    const sujet = t => { const d = t.d; d.file = d.file.filter(k => d.part.includes(k)); if (!d.file.length) d.file = duo(t) ? (d.ordre = d.ordre || d.part.slice()).slice() : melange(d.part); return d.file.shift(); };

    /* ---------- entre deux tours ---------- */
    function suivant(t) {
        const d = t.d; if (d.part.length < 2) return versSalon(t, 'Il n\'y a plus assez de joueurs pour ce jeu.');
        if (duo(t) && d.cap < 4 && !d.refus && d.paliers && d.ch >= d.cap + .8 && d.dernierPlus && d.n < d.total) { pas(t); return va(t, 'palier'); }
        if (d.n && d.depuisQ >= 2 && d.n < d.total) { d.depuisQ = 0; d.q = carte(t, G.FLASH[niv(t)], x => x[0], x => x[3][0] + x[3][1]); pas(t); return va(t, 'eclair'); }
        if (d.n >= d.total) return bout(t);
        d.n++; d.depuisQ++; d.depuisE++; d.plus.clear(); d.doux.clear(); d.change = 0; d.x = null; d.vol = null;
        if (t.mode === 'cg') { pas(t, { c: null, sujet: null }); return decolle(t); }
        if (duo(t) && d.depuisE >= 5 && d.ch > d.depart) { d.depuisE = 0; return deux(t, d.part.slice()); }
        d.paire = null; pas(t, { c: null, sujet: sujet(t) }); va(t, 'av');
    }
    /* ---------- tirage : jamais vu si possible, et plutôt dans le sens de vos pistes ---------- */
    function carte(t, l, id, piste) {
        const d = t.d, frais = l.filter(x => !connu(t, 's' + id(x))), libre = frais.length ? frais : l.filter(x => !(d.sorties || []).includes(id(x))), L = libre.length ? libre : l;
        const poids = L.map(x => [...piste(x)].reduce((a, p) => a + Math.max(.25, 1 + (d.pi[p] || 0) * .45), 0) / piste(x).length), s = poids.reduce((a, b) => a + b, 0); let r = alea(1e6) / 1e6 * s, i = 0; while (i < L.length - 1 && (r -= poids[i]) > 0) i++;
        retient(t, 's' + id(L[i])); (d.sorties = d.sorties || []).push(id(L[i])); return L[i];
    }
    const hauteur = t => { const n = niv(t); return n && t.d.ch % 1 < .35 && alea(100) < 30 ? n - 1 : n; };
    const actions = t => (t.lieu === 'loin' ? G.LOIN : G.ACTIONS), vise = s => /\{x[:}]/.test(s), piste = (t, p, v) => { t.d.pi[p] = Math.max(-2, Math.min(6, (t.d.pi[p] || 0) + v)); };
    function tire(t, k, genre, n) { // genre : a action, v vérité
        const d = t.d, V = voisins(t, k), a_moi = d.perso.filter(c => c.g === genre && c.de !== k), reste = d.total - d.n + 1;
        if (a_moi.length && d.n > d.total * .3 && alea(100) < Math.min(90, 160 * d.perso.length / reste)) { const c = un(a_moi); d.perso.splice(d.perso.indexOf(c), 1); return { g: genre, s: c.t, p: 'j', perso: 1, brut: 1, x: null }; }
        let L = (genre === 'v' ? G.VERITES : actions(t))[n]; if (!V.length && (genre === 'a' || n > 1)) { while (n > 0 && !L.some(c => !vise(c[1]))) L = (genre === 'v' ? G.VERITES : actions(t))[--n]; const seul = L.filter(c => !vise(c[1])); if (seul.length) L = seul; }
        const c = carte(t, L, x => x[1], x => x[0]); return { g: genre, s: c[1], p: c[0], sec: c[2] || 0, n, x: vise(c[1]) ? un(V.length ? V : d.part.filter(x => x !== k)) : null };
    }
    function pose(t, c) { t.d.c = c; t.d.x = c.x; pas(t); va(t, 'carte'); }
    function deux(t, paire) { const c = carte(t, (t.lieu === 'loin' ? G.DEUX_LOIN : G.DEUX)[niv(t)], x => x[1], x => x[0]); t.d.paire = paire; t.d.sujet = null; pose(t, { g: 'e', s: c[1], p: c[0], sec: c[2] || 0, n: niv(t), x: null }); }

    /* ---------- la température : personne ne sait qui a appuyé ---------- */
    function note(t, fait) {
        const d = t.d, tous = d.part.length && d.part.every(k => d.plus.has(k)), frein = d.doux.size > 0, avant = niv(t); d.mot = '';
        if (d.c && fait) { d.faits.push(Object.assign({ k: d.sujet, paire: d.paire, tous }, d.c)); piste(t, d.c.p, 1); } else if (d.c) { d.passes++; piste(t, d.c.p, -1); }
        d.ch += d.gain * (frein ? -2 : (fait ? 1 : -.7) + (tous ? 1.6 : 0)); d.ch = Math.max(0, Math.min(d.cap + .98, d.ch)); d.maxi = Math.max(d.maxi, d.ch);
        if (tous && !frein) { d.ensemble++; d.mot = d.part.length === 2 ? 'Vous avez appuyé tous les deux. Ça chauffe.' : 'Vous avez tous appuyé. Ça chauffe.'; if (duo(t) && d.part.every(k => prof(t, k).g === 'f')) d.mot = d.mot.replace('tous', 'toutes'); } else if (niv(t) > avant) d.mot = 'Ça monte d\'un cran.'; else if (niv(t) < avant) d.mot = 'On redescend un peu.';
        d.dernierPlus = tous && !frein; suivant(t);
    }

    /* ---------- le vol : tout le monde dans le même avion, personne ne voit qui a sauté ---------- */
    const hautDe = ms => Math.exp(VITESSE * Math.max(0, ms) / 1000);
    function decolle(t) {
        const d = t.d; d.chute = Math.max(1.12, Math.min(18, 1.95 / Math.max(1e-6, alea(1e6) / 1e6) - .95)); d.t0 = Date.now() + DEPART; d.sauts = {}; const code = d.tour; va(t, 'vol');
        t.min = setTimeout(() => { if (t.d === d && t.phase === 'vol' && d.tour === code) atterrit(t); }, DEPART + Math.log(d.chute) / VITESSE * 1000 + 450); // 450 ms de grâce : un saut parti juste avant arrive juste après
    }
    function atterrit(t) {
        const d = t.d; clearTimeout(t.min); const S = d.part.map(k => ({ k, x: d.sauts[k] || 0 })), ok = S.filter(p => p.x).sort((a, b) => b.x - a.x), rate = S.filter(p => !p.x), L = niv(t);
        d.vol = { p: [...ok, ...rate], chute: d.chute }; const coller = ok.length > 1 && !rate.length && ok[0].x / ok[ok.length - 1].x < 1.045;
        if (!ok.length || coller) { d.vol.sort = coller ? 'ensemble' : 'chute'; if (coller) d.colles = (d.colles || 0) + 1; const a = un(d.part), v = voisins(t, a); if (v.length) return deux(t, duo(t) ? d.part.slice() : [a, un(v)]); d.gagne = un(d.part.filter(k => k !== a)); d.perd = a; } else { d.gagne = ok[0].k; d.perd = rate.length ? un(rate).k : ok[ok.length - 1].k; }
        const z = ZONES.filter(s => (ok[0] || { x: 1 }).x >= s).length; d.nivG = Math.max(0, Math.min(d.cap, L - 1 + Math.min(2, z))); d.paire = null; d.sujet = d.perd; d.main = [tire(t, d.perd, 'a', d.nivG)]; for (let i = 0; i < 6 && d.main.length < 3; i++) { const c = tire(t, d.perd, 'a', d.nivG); if (!d.main.some(x => x.s === c.s)) d.main.push(c); } pas(t); va(t, 'choisis');
    }

    /* ---------- la fin ---------- */
    function bout(t) { const d = t.d; d.sujet = d.x = d.c = d.paire = null; d.revoir = d.faits.filter(f => f.g !== 'v' && !f.perso).slice(-7); pas(t); if (duo(t) && d.revoir.length > 1) return va(t, 'refaire'); fini(t); }
    function fini(t) { const d = t.d; d.communs = duo(t) ? d.revoir.filter((f, i) => d.part.every(k => ((d.rep.get(k) || {}).l || []).includes(i))) : []; pas(t); va(t, 'souvenir'); }
    const TITRES = [[.76, 'Vous êtes {d:branchés|branchées} sur la même prise.', 'Presque à chaque fois, vous vouliez la même chose. Au même moment.'], [.58, 'Il y a quelque chose.', 'Vous ne dites pas toujours pareil, mais ça revient trop souvent pour être un hasard.'], [.4, 'Ça se cherche.', 'Quelques points communs, et beaucoup à découvrir. C\'est souvent là que ça devient intéressant.'], [-1, 'Deux mondes.', 'Peu de réponses en commun, et vous êtes quand même {d:restés|restées} jusqu\'au bout.']];

    /* ---------- suite, phase par phase ---------- */
    function suite(t, force) {
        const d = t.d, P = t.phase, r = k => d.rep.get(k) || {};
        if (P === 'profil') { d.part.forEach(k => { const o = d.rep.get(k); if (!o) return; const p = joueur(t, k); p.prof = Object.assign({ o: 'n' }, p.prof, { g: o.g }); d.avec[k] = o.avec; }); return suivant(t); }
        if (P === 'av') { if (force) return suivant(t); const k = d.sujet; let v = r(k).v; if (v === 'h') v = alea(2) ? 'a' : 'v'; d.suiteV[k] = v === 'v' ? (d.suiteV[k] || 0) + 1 : 0;
            const m = d.dernV; if (v === 'v' && m && m.k !== k && d.part.includes(m.k) && accord(t, k, m.k) && !m.c.perso && alea(100) < 45) { d.dernV = null; return pose(t, Object.assign({}, m.c, { miroir: m.k, x: vise(m.c.s) ? m.k : null })); }
            return pose(t, tire(t, k, v, hauteur(t))); }
        if (P === 'carte') { if (force) { d.c = null; return note(t, false); } const L = d.paire || [d.sujet], fait = L.every(k => r(k).v === 1); if (d.c.g === 'v') d.dernV = fait && !d.c.miroir ? { k: d.sujet, c: d.c } : null; return note(t, fait); }
        if (P === 'eclair') { const R = d.part.map(k => r(k)).filter(x => x.v != null), q = d.q; d.mot = '';
            if (duo(t)) { if (R.length === 2) { d.posees = (d.posees || 0) + 1; const pareil = R[0].v === R[1].v, complet = !pareil && q[4]; if (pareil || complet) { d.eclairs.push({ q: q[0], r: Object.fromEntries(d.part.map(k => [k, q[1 + r(k).v]])), complet: complet ? 1 : 0, n: niv(t) }); R.forEach(x => piste(t, q[3][x.v], pareil ? 1 : 1.5)); } } } else if (R.length > 1) { const a = R.filter(x => !x.v).length, n = R.length; if (a === n || !a) d.eclairs.push({ q: q[0], u: q[a ? 1 : 2], n: niv(t) }); d.mot = a === n || !a ? `${q[0]} Tout le monde a dit « ${q[a ? 1 : 2]} ».` : `${q[0]} ${a} pour « ${q[1]} », ${n - a} pour « ${q[2]} ».`; piste(t, q[3][a * 2 >= n ? 0 : 1], .8); }
            return suivant(t); }
        if (P === 'palier') { if (d.part.every(k => r(k).v === 1)) { d.cap++; t.voulu = d.cap; d.part.forEach(k => { const p = joueur(t, k); p.limite = Math.max(p.limite, d.cap); if (d.cap > 1) p.ok18 = true; }); d.ch = d.cap + .05; d.paliers--; d.gain = gain(t); d.mot = 'Vous avez dit oui {d:tous les deux|toutes les deux}.'; } else { d.refus = 1; d.mot = ''; } d.dernierPlus = false; return suivant(t); }
        if (P === 'vol') return atterrit(t);
        if (P === 'choisis') { const c = d.main[r(d.gagne).v] || d.main[0]; piste(t, c.p, .8); return pose(t, Object.assign({}, c, { choisi: d.gagne })); }
        if (P === 'refaire') return fini(t);
        if (P === 'souvenir') return versSalon(t);
    }
    const attendus = (t, ici) => { const d = t.d; if (['profil', 'eclair', 'palier', 'refaire'].includes(t.phase)) return d.part.length === 2 ? d.part : ici; if (t.phase === 'av') return ici.filter(k => k === d.sujet); if (t.phase === 'choisis') return ici.filter(k => k === d.gagne); if (t.phase === 'carte') return ici.filter(k => (d.paire ? d.paire.includes(k) : k === d.sujet)); return []; };
    /* ---------- gestes hors tour : rien n'en part vers les autres, sauf le chrono ---------- */
    function geste(t, k, o, envoie) {
        const d = t.d, P = t.phase; if (!d.part.includes(k)) return false;
        if (o.plus || o.doux) { if (!['av', 'carte', 'choisis'].includes(P)) return true; const [A, B] = o.plus ? [d.plus, d.doux] : [d.doux, d.plus]; if (!A.delete(k)) { A.add(k); B.delete(k); } envoie(t, k); return true; }
        if (o.saut) { if (P !== 'vol' || d.sauts[k]) return true; const ms = Date.now() - d.t0, x = Number(o.saut); if (ms < 0) return true; const m = Math.min(x > 1 ? x : 1, hautDe(ms)), v = Math.max(m, hautDe(ms - 700)); if (v >= d.chute) return true; d.sauts[k] = Math.max(1.01, Math.floor(v * 100) / 100); envoie(t, k); if (d.part.every(y => d.sauts[y])) atterrit(t); return true; }
        if (P === 'carte') { const moi = d.paire ? d.paire.includes(k) : k === d.sujet, n = d.c.n == null ? niv(t) : d.c.n;
            if (o.autre && moi && !d.change) { d.change = 1; piste(t, d.c.p, -.4); if (d.paire) { deux(t, d.paire); return true; } pose(t, tire(t, d.sujet, d.c.g, n)); return true; }
            if (o.refus && k === d.x) { piste(t, d.c.p, -.4); const c = tire(t, d.sujet, d.c.g, Math.max(0, n - (d.change > 1 ? 1 : 0))); d.change = Math.max(1, d.change + 1); pose(t, c); return true; } // la personne visée peut refuser, autant de fois qu'elle veut
            if (o.chrono && moi && d.c.sec && !d.chrono) { d.chrono = { fin: Date.now() + d.c.sec * 1000 + 600, sec: d.c.sec }; envoie(t); return true; } }
        return !!(o.autre || o.refus || o.chrono);
    }
    function lit(t, k, o) {
        const d = t.d, P = t.phase, i = Number(o.v);
        if (P === 'profil') return ['h', 'f', 'n'].includes(o.g) ? { g: o.g, avec: d.part.filter(x => x !== k && Array.isArray(o.avec) && o.avec.includes(nom(t, x))) } : null;
        if (P === 'av') return ['a', 'v', 'h'].includes(o.v) && !(o.v !== 'a' && (d.suiteV[k] || 0) >= 2) ? { v: o.v } : null;
        if (P === 'carte') return o.passe ? { passe: 1 } : i === 1 ? { v: 1 } : null;
        if (P === 'eclair') return o.passe ? { passe: 1 } : [0, 1].includes(i) && o.v != null ? { v: i } : null;
        if (P === 'palier') return !i ? { v: 0 } : d.cap + 1 > 1 && !joueur(t, k).ok18 && o.ok18 !== true ? null : { v: 1 };
        if (P === 'choisis') return d.main[i] && o.v != null ? { v: i } : null;
        if (P === 'refaire') return { l: d.revoir.map((_, j) => j).filter(j => Array.isArray(o.l) && o.l.includes(j)) };
        return null;
    }
    // un joueur est parti : le tour qui dépendait de lui tombe
    function parti(t, k) { const d = t.d; d.file = d.file.filter(x => x !== k); delete (d.sauts || {})[k]; if (['av', 'carte', 'choisis'].includes(t.phase) && [d.sujet, d.x, d.gagne, ...(d.paire || [])].includes(k)) { d.c = null; return suivant(t); } if (t.phase === 'vol' && d.part.every(y => d.sauts[y])) return atterrit(t); return false; }

    /* ---------- ce que chacun reçoit ---------- */
    const pluriel = (t, s, L) => s.replace(/\{d:([^|{}]*)\|([^|{}]*)\}/g, (_, m, f) => (L.length && L.every(k => prof(t, k).g === 'f') ? f : m));
    function ecris(t, c, k, sujetK, paire) { // la carte, écrite pour celui qui la fait
        if (c.brut) return c.s; const L = paire || [sujetK, c.x || t.d.part.find(x => x !== sujetK)], lui = paire ? (paire.includes(k) ? k : paire[0]) : sujetK; return ecrisPour(t, pluriel(t, c.s, L), lui, paire ? paire.find(x => x !== lui) : L[1]);
    }
    function vue(t, k) {
        const d = t.d, P = t.phase, moi = joueur(t, k), o = { tour: d.tour, chaud: +Math.min(5, d.ch).toFixed(3), niv: niv(t), i: d.n, total: d.total, deux: duo(t) ? 1 : 0, mot: pluriel(t, d.mot || '', d.part), plus: d.plus.has(k) ? 1 : 0, doux: d.doux.has(k) ? 1 : 0 };
        if (P === 'profil') { o.prof = moi.prof || null; o.avec = !duo(t) && d.cap > 0 ? d.part.filter(x => x !== k).map(x => carteJ(t, x)) : null; }
        if (P === 'av') { o.bloque = (d.suiteV[d.sujet] || 0) >= 2 ? 1 : 0; }
        if (P === 'eclair') { o.q = d.q[0]; o.c = [d.q[1], d.q[2]]; }
        if (P === 'palier') { o.vers = d.cap + 1; o.ok18 = !!moi.ok18; }
        if (P === 'vol') { const L = niv(t); o.depuis = Date.now() - d.t0; o.k = VITESSE; o.saute = d.sauts[k] || 0; o.zones = [0, 1, 2].map(i => Math.max(0, Math.min(d.cap, L - 1 + i))); o.seuils = [1, ZONES[0], ZONES[1]]; o.n = d.part.length; }
        if (['choisis', 'carte'].includes(P) && d.vol) o.vol = { sort: d.vol.sort || '', chute: +d.vol.chute.toFixed(2), p: d.vol.p.map(p => Object.assign(carteJ(t, p.k), { x: p.x })) };
        if (P === 'choisis') { o.gagne = nom(t, d.gagne); o.moiGagne = d.gagne === k ? 1 : 0; o.nivG = d.nivG; if (d.gagne === k) o.main = d.main.map(c => ({ t: ecris(t, c, d.perd, d.perd), sec: c.sec || 0, perso: c.perso || 0 })); }
        if (P === 'carte') { const c = d.c; Object.assign(o, { g: c.g, t: ecris(t, c, k, d.sujet, d.paire), sec: c.sec || 0, perso: c.perso || 0, x: c.x ? nom(t, c.x) : '', moiX: c.x === k ? 1 : 0, paire: d.paire ? d.paire.map(x => nom(t, x)) : null, moiPaire: d.paire && d.paire.includes(k) ? 1 : 0, change: d.change ? 1 : 0, miroir: c.miroir ? nom(t, c.miroir) : '', choisi: c.choisi ? nom(t, c.choisi) : '', nivC: c.n == null ? niv(t) : c.n }); if (d.chrono) o.chrono = { reste: Math.max(0, d.chrono.fin - Date.now()), sec: d.chrono.sec }; }
        const deuxieme = f => ({ t: ecris(t, f, k, f.k, f.paire), qui: f.paire ? '' : nom(t, f.k) });
        if (P === 'refaire') o.l = d.revoir.map(deuxieme);
        if (P === 'souvenir') { const pi = Object.entries(d.pi).sort((a, b) => b[1] - a[1])[0], taux = .5 * (d.posees ? d.eclairs.length / d.posees : 0) + .3 * d.faits.length / Math.max(1, d.faits.length + d.passes) + .2 * Math.min(1, d.ensemble / Math.max(1, d.n * .22)), T = TITRES.find(x => taux >= x[0]);
            Object.assign(o, { titre: duo(t) ? [T[1], T[2]].map(s => pluriel(t, s, d.part)) : ['Belle soirée.', 'Ce qui s\'est dit ici reste ici.'], maxi: +d.maxi.toFixed(2), piste: pi && pi[1] > 1 ? G.PISTES[pi[0]] : '', faits: d.faits.length, passes: d.passes, ensemble: d.ensemble, colles: d.colles || 0 });
            if (duo(t)) Object.assign(o, { eclairs: d.eclairs.slice().sort((a, b) => b.n - a.n).map(e => ({ q: e.q, moi: e.r[k], lui: e.r[d.part.find(x => x !== k)], complet: e.complet })), communs: d.communs.map(deuxieme), plusL: d.faits.filter(f => f.tous).slice(-6).map(deuxieme) }); }
        if (P === 'souvenir' && !duo(t)) o.eclairs = d.eclairs.filter(e => e.u).map(e => ({ q: e.q, moi: e.u }));
        return o;
    }
    return { modes, lance, suite, attendus, geste, lit, parti, vue };
};
