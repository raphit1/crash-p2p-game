'use strict';
/* =====================================================================================
   JEUX/EN.JS — « Entre nous », les jeux de soirée (à part du casino : ni jetons, ni mise, ni chrono de partie)
   Questions et gages : entre-questions.js. Écran : public/js/entre.js.
   -------------------------------------------------------------------------------------
   Une table vit seulement en mémoire. RIEN de ce qui s'y écrit n'est enregistré : ni réponses, ni envies, ni limites.
   Règles de discrétion, tenues ici et pas dans l'écran :
     · la limite de chacun n'est jamais envoyée aux autres ; seule la plus basse compte
     · Le scénario : à la fin, seulement les choix identiques, ceux qui penchent pareil, et les choix chauds au même niveau (annoncé avant de jouer)
     · Désirs croisés : l'autre ne reçoit que les envies communes, jamais un « pas pour moi »
     · l'admin (ADMIN_USER) peut allumer un panneau qui montre les réponses de SA table privée (annoncé dans public/conditions.html).
       Jamais dans les jeux à deux (Désirs croisés, Le scénario), ni dans Action ou vérité et Crash à gages (entre-soir.js) : ils promettent que personne ne voit rien.
   Action ou vérité et Crash à gages : règles dans entre-soir.js, cartes dans entre-gages.js, écran dans public/js/entre-soir.js.
   Événements : en-creer { pub } · en-entrer { code } · en-get · en-part · en-regle { niv, trash, mode, tours } · en-limite { l, ok18 } · en-adm
     en-lance · en-rep { … } · en-suite · en-perso { t } · en-publiques · en-inviter { n } · en-reac { i }
     reçus : en-etat (vue personnelle) · en-dehors · en-publiques · en-invitation · en-reac
   ===================================================================================== */
const Q = require('../entre-questions'), B = require('../boutique-regles');
const MODES = { qui: { min: 2, pub: 1 }, juge: { min: 3 }, chute: { min: 3 }, roue: { min: 2 }, intrus: { min: 3 }, connais: { min: 2, pub: 1 }, dossier: { min: 2 }, coeur: { min: 2 }, desirs: { min: 2, max: 2 }, scenario: { min: 2, max: 2 }, av: { min: 2 }, cg: { min: 2 } };
const PERSO = ['qui', 'juge', 'chute', 'roue', 'coeur'], MAX = 10, TOURS = [5, 8, 12], ULTRA = ['desirs', 'scenario', 'av', 'cg', 'roue'], DUO = ['desirs', 'scenario']; // en Ultra hot, seulement ces jeux
const ADMIN = (process.env.ADMIN_USER || '').trim().toLowerCase();

module.exports = ({ io, A, crypto, sauve }) => {
    const tables = {}, ou = new Map(), vus = new Map(); // tables par code · compte → code · questions déjà vues par compte (mémoire vive)
    const hasard = l => l[crypto.randomInt(l.length)], melange = l => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const texte = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
    const cle = s => (s.data.user ? A.key(s.data.user) : null), tableDe = k => tables[ou.get(k)] || null, joueur = (t, k) => t.j.find(p => p.k === k), la = t => t.j.filter(p => p.s.size);
    const admin = t => (!t.pub && ADMIN ? t.j.find(p => p.k === ADMIN) : null) || null;
    const pret = (t, p) => p.limite != null;
    // le niveau joué : le curseur de la table, jamais au-dessus de la limite de quelqu'un ; Ultra hot à deux seulement
    const niveau = t => (t.pub ? 0 : Math.min(t.voulu, t.j.length > 2 ? 3 : 4, ...t.j.filter(p => p.limite != null).map(p => p.limite)));
    const permis = (t, m) => MODES[m] && (!t.pub || MODES[m].pub) && (niveau(t) < 4 || ULTRA.includes(m)); // Ultra hot : seulement la roue et Désirs croisés
    const accorde = t => { if (!permis(t, t.mode)) t.mode = niveau(t) === 4 ? 'desirs' : 'qui'; };
    const pseudo = (s, n) => String(s).replace(/\b(d|qu)e \{x\}/gi, (_, a) => (/^[aeiouyhàâéèêëîïôûù]/i.test(n) ? a + '\'' : a + 'e ') + n).replace(/\{x\}/g, n);
    const mot = (s, l, g) => s.replace(new RegExp(`\\{${l}:([^|{}]*(?:\\{x\\}[^|{}]*)?)\\|([^|{}]*(?:\\{x\\}[^|{}]*)?)\\|([^|{}]*(?:\\{x\\}[^|{}]*)?)\\}`, 'g'), (_, h, f, n) => (g === 'h' ? h : g === 'f' ? f : n)); // {x:homme|femme|autre}
    // profil donné avant la partie : g = h, f ou n · o = hetero, bi, homo ou n. Gardé en mémoire le temps de la table, jamais envoyé à l'autre
    const prof = (t, k) => (joueur(t, k) || {}).prof || { g: 'n', o: 'n' }, tiers = p => { const v = p.g === 'n' || p.o === 'n' || p.o === 'bi' ? 0 : (p.o === 'hetero') === (p.g === 'h') ? 'f' : 'h'; return v === 'f' ? 'une autre fille' : v === 'h' ? 'un autre mec' : 'quelqu\'un d\'autre'; };
    const ecrisPour = (t, s, lit, autre) => pseudo(mot(mot(s, 'x', prof(t, autre).g), 'm', prof(t, lit).g).replace(/\{tiers\}/g, tiers(prof(t, lit))), nom(t, autre));
    const nom = (t, k) => (joueur(t, k) || {}).n || 'Quelqu\'un';

    /* ---------- tirage ---------- */
    function tire(t, listes, extra) { // surtout au niveau choisi, un peu en dessous ; jamais une question déjà vue si on peut
        const n = niveau(t), connu = x => t.j.some(p => (vus.get(p.k) || new Set()).has(cleDe(x))), cleDe = x => (Array.isArray(x) ? x.join('|') : x);
        const plein = i => listes[i] && listes[i].length, choix = []; for (let i = n; i >= Math.max(0, n > 2 ? n - 1 : 0); i--) if (plein(i)) choix.push(i); if (!choix.length) for (let i = n; i >= 0; i--) if (plein(i)) { choix.push(i); break; }
        let L = null; if (extra && t.trash && crypto.randomInt(100) < 45) L = extra; else { let i = 0; while (i < choix.length - 1 && crypto.randomInt(100) >= 62) i++; L = listes[choix[i]]; }
        let l = L.filter(x => !connu(x)); if (!l.length) l = choix.flatMap(i => listes[i]).filter(x => !connu(x)); if (!l.length) { L.forEach(x => t.j.forEach(p => (vus.get(p.k) || new Set()).delete(cleDe(x)))); l = L; }
        const x = hasard(l); t.j.forEach(p => { let s = vus.get(p.k); if (!s) vus.set(p.k, s = new Set()); s.add(cleDe(x)); if (s.size > 900) s.delete(s.values().next().value); }); return x;
    }
    const pose = (t, listes, extra) => (PERSO.includes(t.mode) && t.perso.length && (crypto.randomInt(2) || t.perso.length > t.tours - t.manche) ? { q: t.perso.splice(crypto.randomInt(t.perso.length), 1)[0], perso: 1 } : { q: tire(t, listes, extra) });

    /* ---------- déroulé ---------- */
    function phase(t, nomPhase, sec) { clearTimeout(t.min); t.phase = nomPhase; t.fin = sec ? Date.now() + sec * 1000 : 0; t.duree = sec || 0; if (sec) t.min = setTimeout(() => sur(t, () => suite(t)), sec * 1000 + 400); envoie(t); }
    const sur = (t, f) => { try { if (tables[t.code] === t) f(); } catch (e) { console.error('jeux/en :', e); versSalon(t); } };
    function versSalon(t, mot) { clearTimeout(t.min); t.d = null; t.mot = mot || ''; phase(t, 'salon'); }
    const actifs = t => la(t).filter(p => pret(t, p)).map(p => p.k);
    const attendus = t => { const d = t.d, ici = d.part.filter(k => { const p = joueur(t, k); return p && p.s.size; });
        if (S.modes(t.mode)) return S.attendus(t, ici); if (t.phase === 'ecrit') return ici.filter(k => t.mode === 'juge' ? k !== d.sujet : t.mode === 'dossier' ? k === d.sujet : true);
        if (t.phase === 'choix') return ici.filter(k => t.mode === 'juge' ? k === d.sujet : t.mode === 'dossier' ? k !== d.sujet : true);
        if (t.phase === 'roue') return ici.filter(k => k === d.sujet);
        if (['profil', 'desir', 'secret', 'secrets', 'loin', 'soir', 'cran', 'charge', 'film', 'scene', 'retour', 'porte'].includes(t.phase)) return d.part; return []; };
    function lance(t, monte) {
        t.manche = 0; t.tourne = melange(actifs(t)); t.mot = ''; t.j.forEach(p => { p.pts = 0; p.st = {}; }); t.stats = {};
        if (t.mode === 'desirs') { t.d = { part: melange(actifs(t)), cartes: [], croise: new Set(), i: 0, r: {}, rep: new Map(), chaud: 0, secrets: [], garde: {}, total: cartesDe(t), sauf: new Set() }; t.d.sauf = new Set(melange([...Array(t.d.total / 3).keys()]).slice(0, Math.round(t.d.total / 5))); t.d.part.forEach(k => { t.d.r[k] = []; }); if (monte) t.d.chaud = t.d.base = [0, 0, 0, 1, 3][niveau(t)]; // Ultra hot reprend là où Hot s'arrête
            if (monte) { lot(t); return phase(t, 'desir'); } return phase(t, 'profil'); } // un cran de plus : on garde les profils et on saute la mise en confiance
        if (S.modes(t.mode)) return S.lance(t); if (t.mode === 'scenario') { t.d = { part: melange(actifs(t)), rep: new Map() }; return phase(t, 'profil'); }
        manche(t);
    }
    /* Désirs croisés : des lots de 3 cartes, un secret entre deux lots. On part de la mise en confiance (palier 0) et on monte d'un cran à la fois, seulement si vous avez des envies
       communes, et jamais plus vite que la longueur choisie : Hot s'arrête au palier 3, Ultra hot va jusqu'au 5. Si rien ne s'accorde, on reste où l'on est. */
    const cartesDe = t => Math.min({ 5: 15, 8: 24, 12: 36 }[t.tours], [15, 24, 36, 36, 36][niveau(t)]), palier = t => Math.min(t.d.chaud, niveau(t) === 3 ? 3 : 5);
    const echelle = (t, haut, bas) => { const n = niveau(t); return n > 2 ? [...bas, ...haut.slice(0, palier(t) + 1)] : bas.slice(0, n + 1); }; // du plus doux au plus chaud permis maintenant
    const neuf = (t, l, cl) => { const vu = new Set(t.j.flatMap(p => [...(vus.get(p.k) || [])])), x = melange(l); return [...x.filter(c => !vu.has(cl(c))), ...x.filter(c => vu.has(cl(c)))]; }, retient = (t, c) => t.j.forEach(p => { let s = vus.get(p.k); if (!s) vus.set(p.k, s = new Set()); s.add(c); });
    const reglage = c => (typeof c[c.length - 1] === 'object' ? c[c.length - 1] : {}), textes = c => c.filter(x => typeof x === 'string'), fin = c => textes(c).pop();
    function lot(t) {
        const d = t.d, n = niveau(t), b = d.cartes.length / 3, deja = new Set(d.cartes.map(c => c.cle)), L = echelle(t, Q.PALIERS, Q.DOUX), [x, y] = d.part; if (n > 0 && n < 3 && b < 2) L.pop(); let l = [];
        const va = (c, f, r) => { const o = reglage(c); return (!o.fait || o.fait === prof(t, f).g) && (!o.recoit || o.recoit === prof(t, r).g); }; // { fait, recoit } : la carte ne sort que dans le bon sens
        while (L.length && l.length < 3) l = l.concat(neuf(t, L.pop().filter(c => !deja.has(fin(c)) && (va(c, x, y) || va(c, y, x))), fin)); // jamais au-dessus du palier
        l.slice(0, 3).forEach((c, k) => { const i = d.cartes.length, T = textes(c); retient(t, fin(c)); let s = !d.sens; if (!(s ? va(c, x, y) : va(c, y, x))) s = !s; d.sens = s; const A_ = s ? x : y, B_ = s ? y : x; // A_ fait, B_ reçoit : chacun son tour, sauf si la carte impose un sens
            const q = T.length === 4 ? { [B_]: ecrisPour(t, T[1], B_, A_), [A_]: ecrisPour(t, T[2], A_, B_) } : { [x]: ecrisPour(t, T[1], x, y), [y]: ecrisPour(t, T[1], y, x) };
            const titre = mot(mot(fin(c), 'a', prof(t, A_).g), 'b', prof(t, B_).g).replace(/\b(d|qu)e \{(a|b)\}/g, (_, m, z) => pseudo(m + 'e {x}', nom(t, z === 'a' ? A_ : B_))).replace(/\{a\}/g, nom(t, A_)).replace(/\{b\}/g, nom(t, B_));
            d.cartes.push({ i, cle: fin(c), d: T[0], q, c: titre, suite: hasard(Q.SUITES) }); if (!(d.sauf.has(b) && k === (d.troue || 0))) d.croise.add(i); });
        d.troue = crypto.randomInt(3); // la carte qui ne sera pas croisée dans le lot suivant
    }
    function secret(t) { const d = t.d, L = echelle(t, Q.SECRETS, Q.SECRETS_DOUX); let l = []; while (L.length && !l.length) l = neuf(t, L.pop().filter(s => !d.secrets.includes(s)), s => s); retient(t, l[0]); d.secrets.push(l[0]); d.rep = new Map(); phase(t, 'secret'); }
    function manche(t) {
        const part = actifs(t); if (part.length < MODES[t.mode].min) return versSalon(t, 'Il n\'y a plus assez de joueurs pour ce jeu.');
        if (++t.manche > t.tours) return bilan(t);
        t.tourne = t.tourne.filter(k => part.includes(k)); part.forEach(k => { if (!t.tourne.includes(k)) t.tourne.push(k); }); const sujet = t.tourne.shift(); t.tourne.push(sujet);
        const d = t.d = { part, sujet, rep: new Map(), t0: Date.now(), n: niveau(t), autre: hasard(part.filter(k => k !== sujet)) }, met = o => { d.q = String(o.q).replace(/\{x\}/g, nom(t, d.autreQ || sujet)); d.perso = o.perso; };
        if (t.mode === 'qui') { const o = pose(t, Q.QUI, Q.TRASH.qui); met(o); if (!o.perso) d.q = (part.length === 2 ? 'Qui de nous deux ' : 'Qui de nous ') + d.q; return phase(t, 'choix', 40); }
        if (t.mode === 'juge') { met(pose(t, Q.JUGE, Q.TRASH.juge)); return phase(t, 'ecrit', 75); }
        if (t.mode === 'chute') { met(pose(t, Q.CHUTE, Q.TRASH.chute)); return phase(t, 'ecrit', 75); }
        if (t.mode === 'roue') { if (part.length === 2) return roue(t, sujet); d.autreQ = hasard(part); met(pose(t, Q.JUGE, Q.TRASH.juge)); return phase(t, 'ecrit', 75); }
        if (t.mode === 'intrus') { const x = tire(t, Q.INTRUS), [a, b] = crypto.randomInt(2) ? x : [x[1], x[0]]; d.q = a; d.q2 = b; d.intrus = hasard(part); return phase(t, 'ecrit', 60); }
        if (t.mode === 'connais') { const x = tire(t, Q.CONNAIS); d.q = x[0]; d.opts = x[1]; return phase(t, 'choix', 45); }
        if (t.mode === 'dossier') { d.q = tire(t, Q.DOSSIER); return phase(t, 'ecrit', 150); }
        if (t.mode === 'coeur') { met(pose(t, Q.COEUR)); return phase(t, 'ecrit'); }
    }
    function roue(t, k) { const d = t.d, n = niveau(t), l = [...Q.GAGES[n], ...(n ? melange(Q.GAGES[n - 1]).slice(0, n === 4 ? 0 : 2) : [])]; d.sujet = k; const x = hasard(d.part.filter(y => y !== k)); d.cases = melange(l).slice(0, 8); d.win = crypto.randomInt(d.cases.length); d.gage = d.cases[d.win][1].replace(/\{x\}/g, nom(t, x)); d.tour = (d.tour || 0) + 1; d.rep = new Map(); phase(t, 'roue'); }
    const plus = (t, k, n, s, v = 1) => { const p = joueur(t, k); if (!p) return; p.pts += n; if (s) p.st[s] = (p.st[s] || 0) + v; };
    const compte = L => { const c = {}; L.forEach(x => { c[x] = (c[x] || 0) + 1; }); return c; };
    const reponses = t => [...t.d.rep].filter(([, r]) => r && !r.passe);
    function suite(t) {
        const d = t.d; if (!d) return; if (t.mode === 'scenario') return scSuite(t); if (S.modes(t.mode)) return S.suite(t); const m = t.mode, R = reponses(t);
        if (t.phase === 'ecrit') {
            R.forEach(([k, r]) => plus(t, k, 0, 'temps', r.ms));
            if (m === 'coeur') { d.vues = R.map(([k, r]) => ({ k, t: r.t })); return phase(t, 'revele'); }
            if (m === 'dossier') { if (!R.length) return manche(t); d.histoire = R[0][1]; d.rep = new Map(); return phase(t, 'choix', 45); }
            if (!R.length) return manche(t);
            d.cartes = melange(R.map(([k, r]) => ({ k, t: r.t }))).map((c, i) => Object.assign(c, { i, v: 0 })); d.rep = new Map();
            if (m === 'intrus' && !d.cartes.some(c => c.k === d.intrus)) { d.res = 'L\'intrus n\'a rien écrit, la manche est annulée.'; return phase(t, 'revele', 12); }
            if (d.cartes.length === 1 && m !== 'intrus') { d.gagne = [d.cartes[0].i]; plus(t, d.cartes[0].k, 100, 'choisi'); return m === 'roue' ? phase(t, 'revele', 10) : phase(t, 'revele', 15); }
            return phase(t, 'choix', m === 'juge' ? 60 : 45);
        }
        if (t.phase === 'choix') {
            if (m === 'qui') { const c = compte(R.map(([, r]) => r.v)), max = Math.max(0, ...Object.values(c)); d.votes = d.part.map(k => ({ k, v: c[k] || 0 })).sort((a, b) => b.v - a.v); d.gagne = d.votes.filter(x => max && x.v === max).map(x => x.k); d.gagne.forEach(k => plus(t, k, 0, 'vise')); R.forEach(([k, r]) => { if (max > 1 && d.gagne.includes(r.v)) plus(t, k, 100, 'lu'); }); return phase(t, 'revele', 14); }
            if (m === 'juge') { const r = R.find(([k]) => k === d.sujet), c = r ? d.cartes[r[1].v] : null; d.gagne = c ? [c.i] : []; if (c) plus(t, c.k, 300, 'choisi'); d.res = c ? '' : 'Pas de verdict cette fois.'; return phase(t, 'revele', 16); }
            if (m === 'chute' || m === 'roue') { R.forEach(([, r]) => { const c = d.cartes[r.v]; if (c) { c.v++; plus(t, c.k, 100, 'choisi'); } }); const max = Math.max(...d.cartes.map(c => c.v)); d.gagne = max ? d.cartes.filter(c => c.v === max).map(c => c.i) : []; if (m === 'roue') { const min = Math.min(...d.cartes.map(c => c.v)); d.perd = hasard(d.cartes.filter(c => c.v === min)).k; } return phase(t, 'revele', m === 'roue' ? 10 : 16); }
            if (m === 'intrus') { const c = compte(R.map(([, r]) => r.v)), max = Math.max(0, ...Object.values(c)), pris = max > 0 && c[d.intrus] === max && Object.values(c).filter(v => v === max).length === 1; d.votes = d.part.map(k => ({ k, v: c[k] || 0 })).sort((a, b) => b.v - a.v); d.pris = pris; R.forEach(([k, r]) => { if (k !== d.intrus && r.v === d.intrus) plus(t, k, 150, 'lu'); }); if (!pris) plus(t, d.intrus, 300, 'trompe'); return phase(t, 'revele', 18); }
            if (m === 'connais') { const r = R.find(([k]) => k === d.sujet); d.bonne = r ? r[1].v : null; d.justes = []; if (d.bonne != null) R.forEach(([k, x]) => { if (k !== d.sujet && x.v === d.bonne) { d.justes.push(k); plus(t, k, 100, 'lu'); } }); if (d.bonne != null && !d.justes.length) plus(t, d.sujet, 0, 'mystere'); else if (d.justes.length) plus(t, d.sujet, 50); return phase(t, 'revele', 14); }
            if (m === 'dossier') { d.justes = []; let faux = 0; R.forEach(([k, x]) => { if (!!x.v === !!d.histoire.vrai) { d.justes.push(k); plus(t, k, 100, 'lu'); } else faux++; }); if (faux) plus(t, d.sujet, 100 * faux, 'trompe', faux); return phase(t, 'revele', 18); }
        }
        if (t.phase === 'revele') return m === 'roue' && d.perd && d.part.includes(d.perd) ? roue(t, d.perd) : manche(t);
        if (t.phase === 'roue') return manche(t);
        if (t.phase === 'profil') { d.part.forEach(k => { joueur(t, k).prof = d.rep.get(k); }); d.rep = new Map(); lot(t); return phase(t, 'desir'); }
        if (t.phase === 'cran') { if (!d.part.every(k => d.rep.get(k).v)) return phase(t, 'fin'); t.voulu = niveau(t) + 1; d.part.forEach(k => { const p = joueur(t, k); p.limite = Math.max(p.limite, t.voulu); if (t.voulu > 1) p.ok18 = true; }); return lance(t, true); } // deux oui, ou on en reste là
        if (t.phase === 'desir') { d.part.forEach(k => { d.r[k][d.i] = d.rep.get(k) || 0; }); d.rep = new Map(); d.i++;
            if (d.i % 3) return phase(t, 'desir'); if (d.cartes.slice(-3).some(x => d.croise.has(x.i) && commun(d)(x))) d.chaud = Math.max(d.chaud, Math.min(d.chaud + 1, [1, 2, 3, 4, 5][niveau(t)], Math.floor((d.base || 0) + d.i * (5 - (d.base || 0)) / (d.total - 3)))); // la température ne bouge que toutes les trois cartes, et d'un cran : on ne peut pas deviner laquelle
            if (d.i < d.total) return secret(t); d.communes = d.cartes.filter(x => d.croise.has(x.i) && commun(d)(x)).map(x => x.i); return phase(t, 'communes'); }
        if (t.phase === 'secret') { const l = d.part.map(k => d.rep.get(k)); d.ouvert = l.every(r => r && r.t) ? d.part.map(k => ({ k, t: d.rep.get(k).t })) : []; d.rep = new Map(); return phase(t, 'secrets'); } // si l'un des deux passe, l'autre secret reste fermé aussi
        if (t.phase === 'secrets') { d.ouvert = []; d.rep = new Map(); lot(t); return phase(t, 'desir'); }
        if (t.phase === 'communes') { d.rep = new Map(); return phase(t, 'loin'); }
        if (t.phase === 'loin') { const v = Math.min(...d.part.map(k => (d.rep.get(k) || {}).v || 0)); d.montre = {}; if (v) d.part.forEach(k => { const g = new Set((d.rep.get(k) || {}).garde || []); let l = miennes(d, k).filter(i => !g.has(i)); if (v === 1) l = l.length ? [hasard(l)] : []; d.montre[k] = l; }); d.vu = v; return v ? phase(t, 'montre') : soir(t); }
        if (t.phase === 'montre') return soir(t);
        if (t.phase === 'soir') { const oui = d.part.every(k => (d.rep.get(k) || {}).v === 1); return bout(t, oui ? 'nuit' : 'fin'); }
    }
    const commun = d => x => d.part.every(k => d.r[k][x.i] > 0), miennes = (d, k) => d.cartes.filter(x => d.r[k][x.i] > 0 && !d.communes.includes(x.i)).map(x => x.i);
    function bout(t, p) { const d = t.d; d.r = null; d.ouvert = []; d.garde = {}; d.montre = {}; d.communes = []; d.rep = new Map(); phase(t, p === 'fin' ? suivante(t) : p); }
    const suivante = t => (t.d.part.length === 2 && niveau(t) < 4 ? 'cran' : 'fin'); // à la fin, on propose un cran de plus // la partie est finie : les réponses sont vraiment effacées
    function soir(t) { const d = t.d; d.rep = new Map(); if (!d.communes.length) return bout(t, 'fin'); d.soir = hasard(d.communes); phase(t, 'soir'); }
    // le portrait : chacun reçoit un rôle tiré de ce qui s'est vraiment passé
    const ROLES = [['trompe', 'Le bluff', n => `${n} fois, personne n'a rien vu venir`], ['choisi', 'La plume', n => `${n} vote${n > 1 ? 's' : ''} pour ses réponses`], ['lu', 'Le regard', n => `${n} fois juste sur les autres`], ['vise', 'La cible', n => `${n} fois au centre des votes`], ['mystere', 'Le mystère', n => `${n} fois, personne n'a deviné`], ['gage', 'Le courage', n => `${n} gage${n > 1 ? 's' : ''} relevé${n > 1 ? 's' : ''}`], ['passe', 'Le jardin secret', n => `${n} question${n > 1 ? 's' : ''} gardée${n > 1 ? 's' : ''} pour soi`]];
    function bilan(t) {
        const J = la(t).slice().sort((a, b) => b.pts - a.pts), pris = new Set(), donne = {}; ROLES.forEach(([s, r, f]) => { const p = J.filter(x => !pris.has(x.k) && x.st[s] > 0).sort((a, b) => b.st[s] - a.st[s])[0]; if (p) { pris.add(p.k); donne[p.k] = { r, d: f(p.st[s]) }; } });
        const reste = J.filter(p => !pris.has(p.k)); reste.forEach((p, i) => { donne[p.k] = [{ r: 'L\'âme du groupe', d: 'Sans qui la soirée serait plus calme' }, { r: 'La force tranquille', d: 'Peu de bruit, beaucoup de présence' }, { r: 'Le joker', d: 'Capable de tout à la prochaine partie' }][i % 3]; });
        t.d = { part: J.map(p => p.k), rep: new Map(), portrait: J.map(p => Object.assign({ k: p.k, pts: p.pts }, donne[p.k])) };
        J.forEach(p => { const u = A.userRec(p.k); if (u) B.bourse(u).g += 10; }); sauve(); phase(t, 'bilan');
    }

    /* ---------- ce que chacun reçoit ---------- */
    const carteJ = (t, k) => ({ n: nom(t, k), cos: A.cosOf(k) });
    function vue(t, k) {
        const moi = joueur(t, k), d = t.d, ad = admin(t), P = t.phase, vrai = niveau(t), dit = x => nom(t, x);
        const v = { code: t.code, hote: t.hote === k, hoteN: dit(t.hote), pub: !!t.pub, voulu: t.voulu, niv: vrai, trash: !!t.trash, mode: t.mode, tours: t.tours, phase: P, manche: t.manche, mot: t.mot || '', perso: t.perso.length, cartes: t.cartes.length, lieu: t.lieu, depart: t.depart, reste: t.fin ? Math.max(0, t.fin - Date.now()) : 0, duree: t.duree,
            adm: !!ad && !!t.adm, jeSuisAdm: !!ad && ad.k === k, moi: { limite: moi.limite, ok18: !!moi.ok18, pret: pret(t, moi) }, peut: Object.keys(MODES).filter(m => permis(t, m) && t.j.length >= MODES[m].min && t.j.length <= (MODES[m].max || MAX)),
            j: t.j.map(p => ({ n: p.n, cos: A.cosOf(p.k), on: p.s.size > 0, pret: pret(t, p), pts: p.pts || 0, fait: !!d && attendus(t).includes(p.k) ? (d.rep.has(p.k) ? 2 : 1) : 0 })) };
        if (!d || P === 'salon') return v;
        const jeu = v.d = { part: d.part.includes(k), rep: d.rep.has(k) ? d.rep.get(k) : null, attend: attendus(t).includes(k) };
        if (d.sujet) { jeu.sujet = dit(d.sujet); jeu.moiSujet = d.sujet === k; }
        if (S.modes(t.mode)) { Object.assign(jeu, S.vue(t, k)); return v; }
        if (d.q) jeu.q = t.mode === 'intrus' && P === 'ecrit' && k === d.intrus ? d.q2 : d.q;
        if (d.perso) jeu.perso = 1; if (d.opts) jeu.opts = d.opts;
        if (P === 'choix') { if (d.cartes) jeu.cartes = d.cartes.map(c => t.mode === 'intrus' ? { n: dit(c.k), cos: A.cosOf(c.k), t: c.t } : { i: c.i, t: c.t, m: c.k === k ? 1 : 0 }); if (t.mode === 'qui') jeu.qui = d.part.map(x => carteJ(t, x)); if (d.histoire) jeu.histoire = d.histoire.t; }
        if (P === 'revele') { jeu.res = d.res || ''; if (d.cartes) jeu.cartes = d.cartes.map(c => Object.assign(carteJ(t, c.k), { i: c.i, t: c.t, v: c.v, g: (d.gagne || []).includes(c.i) ? 1 : 0 })); if (d.votes) jeu.votes = d.votes.map(x => Object.assign(carteJ(t, x.k), { v: x.v })); if (t.mode === 'qui') jeu.gagne = d.gagne.map(dit);
            if (t.mode === 'intrus') Object.assign(jeu, { intrus: carteJ(t, d.intrus), pris: !!d.pris, q2: d.q2 }); if (t.mode === 'connais') Object.assign(jeu, { bonne: d.bonne, justes: d.justes.map(dit) }); if (d.histoire) Object.assign(jeu, { histoire: d.histoire.t, vrai: !!d.histoire.vrai, justes: (d.justes || []).map(dit) }); if (d.vues) jeu.vues = d.vues.map(x => Object.assign(carteJ(t, x.k), { t: x.t })); if (d.perd) jeu.perd = dit(d.perd); if (d.sujet) jeu.sujetCos = A.cosOf(d.sujet); }
        if (P === 'roue') Object.assign(jeu, { cases: d.cases.map(c => c[0]), win: d.win, gage: d.gage, tour: d.tour });
        if (P === 'bilan') jeu.portrait = d.portrait.map(x => Object.assign(carteJ(t, x.k), { r: x.r, d: x.d, pts: x.pts }));
        if (d.cartes && t.mode === 'desirs') { // seulement mes réponses et ce qui est commun
            const c = i => ({ i, c: d.cartes[i].c }), r = i => ((d.r || {})[k] || [])[i]; jeu.total = d.total; jeu.chaud = d.chaud; delete jeu.cartes;
            if (P === 'desir') Object.assign(jeu, { i: d.i, debut: d.cartes[d.i].d, q: d.cartes[d.i].q[k] }); if (P === 'secret') jeu.q = ecrisPour(t, d.secrets[d.secrets.length - 1], k, d.part.find(x => x !== k)); if (P === 'profil') jeu.prof = moi.prof || null; if (P === 'cran') jeu.cran = vrai + 1; if (P === 'secrets') jeu.ouvert = d.ouvert.map(x => Object.assign(carteJ(t, x.k), { t: x.t, q: ecrisPour(t, d.secrets[d.secrets.length - 1], x.k, d.part.find(y => y !== x.k)) })); if (P === 'communes') jeu.communes = d.communes.map(i => Object.assign(c(i), { s: d.cartes[i].suite, f: d.part.reduce((a, x) => a + (d.r[x][i] === 2 ? 1 : 0), 0) }));
            if (P === 'loin') jeu.miennes = miennes(d, k).map(i => Object.assign(c(i), { r: r(i) })); if (P === 'montre') jeu.montre = d.part.map(x => Object.assign(carteJ(t, x), { l: d.montre[x].map(c) })); if (P === 'soir') jeu.soir = d.cartes[d.soir].c; }
        if (t.mode === 'scenario') Object.assign(jeu, scVue(t, k, moi)); if (v.jeSuisAdm && t.adm && !DUO.includes(t.mode)) v.triche = triche(t); return v; // jeux à deux : ni envies ni secrets ne sortent d'ici, pas même pour l'admin
    }
    // panneau de l'admin, éteint par défaut
    function triche(t) {
        const d = t.d; return t.j.filter(p => p.k !== ADMIN && d.part.includes(p.k)).map(p => { const L = [], r = d.rep.get(p.k);
            if (r) L.push(['Sa réponse', r.passe ? 'Passe' : r.t ? r.t + (t.mode === 'dossier' ? (r.vrai ? ' (vrai)' : ' (inventé)') : '') : t.mode === 'qui' || t.mode === 'intrus' ? nom(t, r.v) : t.mode === 'connais' ? d.opts[r.v] : t.mode === 'dossier' ? (r.v ? 'Vrai' : 'Inventé') : d.cartes && d.cartes[r.v] ? d.cartes[r.v].t : 'C\'est fait', 3]);
            if (t.mode === 'intrus' && t.phase !== 'revele') L.push(['Rôle', d.intrus === p.k ? 'C\'est l\'intrus' : 'Vraie question', 3]); if (d.cartes && t.phase === 'choix' && ['juge', 'chute', 'roue'].includes(t.mode)) { const c = d.cartes.find(x => x.k === p.k); if (c) L.push(['Sa carte', c.t, 3]); } return { n: p.n, l: L }; });
    }
    function envoie(t, seul) { t.j.forEach(p => { if (p.s.size && (!seul || p.k === seul)) { const v = vue(t, p.k); p.s.forEach(id => io.to(id).emit('en-etat', v)); } }); }

    /* ---------- entrer, sortir ---------- */
    function assieds(t, socket) { const k = cle(socket); let p = joueur(t, k); if (!p) { p = { k, n: socket.data.user, s: new Set(), limite: t.pub ? 0 : null, pts: 0, st: {} }; t.j.push(p); if (t.tourne) t.tourne.push(k); } p.s.add(socket.id); ou.set(k, t.code); clearTimeout(t.vide); envoie(t); }
    function enleve(t, k) {
        const p = joueur(t, k); if (!p) return; p.s.forEach(id => io.to(id).emit('en-dehors')); t.j = t.j.filter(x => x !== p); if (ou.get(k) === t.code) ou.delete(k); if (!t.j.length) return detruit(t); if (t.hote === k) t.hote = (la(t)[0] || t.j[0]).k;
        if (t.d && t.phase !== 'bilan') { t.d.part = t.d.part.filter(x => x !== k); t.d.rep.delete(k); if (DUO.includes(t.mode) || t.d.part.length < MODES[t.mode].min || t.d.intrus === k) { if (DUO.includes(t.mode) || t.d.part.length < MODES[t.mode].min) return versSalon(t, `${p.n} est parti, la partie s'arrête là.`); return manche(t); } if (S.modes(t.mode)) { S.parti(t, k); if (tables[t.code] === t) { avance(t); envoie(t); guette(t); } return; } if (t.d.sujet === k && t.phase !== 'revele') return manche(t); avance(t); }
        envoie(t); guette(t);
    }
    function detruit(t) { clearTimeout(t.min); clearTimeout(t.vide); t.j.forEach(p => ou.get(p.k) === t.code && ou.delete(p.k)); delete tables[t.code]; }
    const guette = t => { clearTimeout(t.vide); if (!la(t).length) t.vide = setTimeout(() => detruit(t), t.pub ? 15000 : 180000); }; // personne : la table disparaît
    function avance(t) { const a = attendus(t); if (a.length && a.every(k => t.d.rep.has(k))) suite(t); else if (!a.length && ['ecrit', 'choix', 'roue'].includes(t.phase)) suite(t); }
    const publiques = () => Object.values(tables).filter(t => t.pub && la(t).length && t.j.length < MAX).sort((a, b) => la(b).length - la(a).length).slice(0, 12).map(t => ({ code: t.code, n: la(t).length, max: MAX, mode: t.mode, joue: t.phase !== 'salon', j: la(t).slice(0, 3).map(p => carteJ(t, p.k)) }));

    /* ---------- réponses acceptées, phase par phase ---------- */
    function lit(t, k, o) {
        const d = t.d, m = t.mode, P = t.phase, i = Number(o.v), ms = Date.now() - d.t0; if (S.modes(m)) return S.lit(t, k, o);
        if (P === 'desir') return Number(o.i) === d.i && [0, 1, 2].includes(i) ? i : null;
        if (P === 'profil') return ['h', 'f', 'n'].includes(o.g) && ['hetero', 'bi', 'homo', 'n'].includes(o.o) ? { g: o.g, o: o.o } : null;
        if (m === 'scenario') { if (P === 'scene') return Number(o.n) !== d.sc.pas.length ? null : o.passe ? { passe: 1 } : [0, 1, 2, 3].includes(i) && o.v != null ? { v: i } : null; if (['charge', 'film', 'retour'].includes(P)) return { v: 1 };
            if (P === 'porte') return ![0, 1, 2].includes(i) || o.v == null || i === 2 && d.sc.acte + 1 > 1 && !joueur(t, k).ok18 && o.ok18 !== true ? null : { v: i }; return null; }
        if (P === 'cran') return !i ? { v: 0 } : niveau(t) + 1 > 1 && o.ok18 !== true ? null : { v: 1 };
        if (P === 'secret') { const x = texte(o.t, 220); return o.passe ? { passe: 1 } : x ? { t: x } : null; }
        if (P === 'secrets') return { v: 1 }; // on continue quand les deux ont lu
        if (P === 'loin') return [0, 1, 2].includes(i) ? { v: i, garde: miennes(d, k).filter(x => Array.isArray(o.garde) && o.garde.includes(x)) } : null;
        if (P === 'soir') return { v: i ? 1 : 0 };
        if (P === 'roue') { if (o.passe) return { passe: 1 }; plus(t, k, 100, 'gage'); return { v: 1 }; }
        if (o.passe) { plus(t, k, 0, 'passe'); return { passe: 1 }; }
        if (P === 'ecrit') { const x = texte(o.t, m === 'dossier' ? 400 : m === 'coeur' ? 300 : 120); return x ? { t: x, ms, vrai: !!o.vrai } : null; }
        if (m === 'qui') { const c = A.key(String(o.v || '')); return d.part.includes(c) ? { v: c } : null; }
        if (m === 'intrus') { const c = A.key(String(o.v || '')); return d.part.includes(c) && c !== k ? { v: c } : null; }
        if (m === 'connais') return d.opts[i] ? { v: i } : null; if (m === 'dossier') return { v: i ? 1 : 0 };
        return d.cartes[i] && (d.cartes[i].k !== k) ? { v: i } : null;
    }
    /* ---------- le scénario (scenario-moteur.js) : ici, seulement les phases et ce que chacun a le droit de lire ----------
       profil → charge (la 3D se prépare) → film → scene, scene… → retour → film… → porte → … → final. Ni la note de connexion ni la chaleur ne partent vers l'écran.
       Un film dure le temps de ses lignes (film-donnees.js), le même pour les deux ; il s'arrête plus tôt si les deux passent. */
    const FD = require('../film-donnees'), M = require('../scenario-moteur')(n => crypto.randomInt(n)), LONGS = { 5: 0, 8: 1, 12: 2 };
    const txt = (t, p, k, quoi, i) => { const s = p.s, inv = s.q2 && p.base !== k, a = quoi === 'q' ? (inv ? s.q2 : s.q) : (inv ? s.c2 : s.c)[i]; return ecrisPour(t, a, k, t.d.part.find(x => x !== k)); };
    const lu = (t, l, k) => { const [a, b] = t.d.part, q = l[0]; return !q ? '' : q === 'a' ? ecrisPour(t, l[1], a, b) : q === 'b' ? ecrisPour(t, l[1], b, a) : ecrisPour(t, q === 'pp' && k === b ? l[5] : l[1], k, k === a ? b : a); }; // une ligne, accordée pour celui qui la lit
    function projette(t, nomPhase, lignes) { const d = t.d; d.film = lignes.map(l => ({ l, s: Math.max(...d.part.map(k => FD.duree([l[0], l[0] ? lu(t, l, k) : l[1]]))) })); d.rep = new Map(); phase(t, nomPhase, d.film.reduce((a, x) => a + x.s, 0) + .8); }
    function scSuite(t) {
        const d = t.d, sc = d.sc, C = sc && M.CHAPITRES[sc.chap];
        const film = () => projette(t, 'film', M.CHAPITRES[sc.chap].film.filter(l => !l[4] || sc.haut >= l[4][0] && sc.haut <= l[4][1]));
        const va = () => { const p = M.avance(sc, id => d.part.some(k => (vus.get(k) || new Set()).has('sc' + id))); if (p) { retient(t, 'sc' + p.s.id); return phase(t, 'scene'); } return retour(); };
        const retour = () => { // l'histoire montre ce que vos choix ont donné, puis elle avance
            const P = FD.PLANS_RETOUR[C.lieu] || FD.PLANS_RETOUR.defaut, l = M.recent(sc), n = l.filter(p => p.pareil || p.proche).length, [pi, pv] = M.meneuse(sc), L = l.filter(p => p.s.sinon).map(p => ['r', p.pareil ? p.s.si[p.r[d.part[0]]] : p.s.sinon]);
            d.dites = d.dites || new Set(); const dit = pi + (sc.acte > 2 ? 1 : 0); if (sc.acte > 0 && sc.acte < 5 && pv >= 3 && n && !d.dites.has(dit)) { d.dites.add(dit); L.push(['p', FD.PENSEES[pi === 'l' ? 'g' : pi][sc.acte > 2 ? 1 : 0]]); } else if (l.length > 1 && sc.acte < 5) L.push(['p', n > 1 ? hasard(FD.CROISES) : n ? '' : hasard(FD.LOIN)]); const lignes = L.filter(x => x[1]).map((x, i) => [...x, P[i % P.length]]); if (d.fini !== sc.chap && !M.froid(sc)) lignes.push(...C.fin); d.fini = sc.chap;
            return lignes.length ? projette(t, 'retour', lignes) : bouge(M.apres(sc)); };
        const bouge = x => { d.rep = new Map(); d.avant = null; if (x === 'film') return film(); if (x === 'porte') return phase(t, 'porte'); if (x === 'final') { d.bilan = M.fin(sc); return phase(t, 'final'); } return va(); };
        if (t.phase === 'profil') { d.part.forEach(k => { joueur(t, k).prof = d.rep.get(k); }); d.sc = M.cree(d.part, LONGS[t.tours], Object.fromEntries(d.part.map(k => [k, prof(t, k).g]))); d.rep = new Map(); return phase(t, 'charge', 75); }
        if (t.phase === 'charge') return film();
        if (t.phase === 'film') { d.rep = new Map(); return va(); } if (t.phase === 'retour') return bouge(M.apres(sc));
        if (t.phase === 'scene') { const p = sc.pas[sc.pas.length - 1]; d.part.forEach(k => { const x = d.rep.get(k); p.r[k] = !x || x.passe ? null : x.v; }); M.note(sc, p); d.rep = new Map(); d.avant = p.pareil || p.proche ? { p, chaud: M.chaudDe(p) ? 1 : 0 } : null; return va(); }
        if (t.phase === 'porte') { const v = d.part.map(k => d.rep.get(k).v); if (v.every(x => x === 2)) d.part.forEach(k => { const p = joueur(t, k); p.limite = Math.max(p.limite, sc.acte + 1); if (sc.acte + 1 > 1) p.ok18 = true; }); return bouge(M.porte(sc, v)); }
    }
    function scVue(t, k, moi) {
        const d = t.d, sc = d.sc, P = t.phase; if (P === 'profil') return { prof: moi.prof || null }; if (!sc) return {}; const C = M.CHAPITRES[sc.chap], p = sc.pas[sc.pas.length - 1], autre = d.part.find(x => x !== k);
        const o = { acte: sc.acte, chap: sc.chap, titre: C.n, lieu: C.lieu, nuit: C.nuit || 0, nb: sc.pas.length, i: `${sc.chap}.${sc.pas.length}`, role: d.part[0] === k ? 'a' : 'b', gens: d.part.map(x => prof(t, x).g), noms: d.part.map(x => nom(t, x)) };
        if (P === 'retour' && d.avant) o.avant = { c: d.avant.p.pareil ? txt(t, d.avant.p, k, 'c', d.avant.p.r[k]) : '', chaud: d.avant.chaud }; if (P === 'film' || P === 'retour') o.film = d.film.map(({ l, s }) => [l[0] === 'pp' ? 'p' : l[0], lu(t, l, k), +s.toFixed(2), l[2] || '', l[3] || 0]);
        if (P === 'scene') { Object.assign(o, { q: txt(t, p, k, 'q'), c: [0, 1, 2, 3].map(i => txt(t, p, k, 'c', i)), rang: sc.pas.filter(x => x.chap === sc.chap).length }); if (d.avant) o.avant = { c: d.avant.p.pareil ? txt(t, d.avant.p, k, 'c', d.avant.p.r[k]) : '', chaud: d.avant.chaud }; }
        if (P === 'porte') { const n = sc.acte + 1; Object.assign(o, { texte: M.ACTES[n].porte, vers: n, haut: moi.limite < n ? 1 : 0, ok18: !!moi.ok18, encore: sc.refus ? 1 : 0 }); }
        if (P === 'final') { const b = d.bilan, dit = (x, qui) => (x.s.q2 ? txt(t, x, k, 'c', x.r[qui]) : txt(t, x, qui, 'c', x.r[qui])); const deux = x => ({ n: x.acte, q: txt(t, x, k, 'q'), moi: dit(x, k), lui: dit(x, autre) }); Object.assign(o, { fin: b.fin, th: b.th, piste: b.piste, proches: b.proches.map(deux), pareils: b.pareils.map(x => ({ q: txt(t, x, k, 'q'), c: txt(t, x, k, 'c', x.r[k]), th: x.s.th[x.r[k]], chaud: M.chaudDe(x) ? 1 : 0 })), chauds: b.chauds.map(deux) }); }
        return o;
    }
    /* ---------- Action ou vérité, Crash à gages : tout est dans entre-soir.js ---------- */
    const S = require('../entre-soir')({ alea: n => crypto.randomInt(n), phase, nom, prof, ecrisPour, niveau, joueur, actifs, connu: (t, c) => t.j.some(p => (vus.get(p.k) || new Set()).has(c)), retient, versSalon, carteJ });
    const code4 = () => { const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c; do c = 'E' + Array.from({ length: 4 }, () => L[crypto.randomInt(L.length)]).join(''); while (tables[c]); return c; };

    return {
        id: 'en',
        socket(socket) {
            const err = m => socket.emit('error-message', m), avec = f => o => { const k = cle(socket), t = k && tableDe(k), p = t && joueur(t, k); if (t && p) sur(t, () => f(t, k, p, o && typeof o === 'object' ? o : {})); };
            socket.on('en-creer', o => { const k = cle(socket); if (!k) return err('Connecte-toi d\'abord !'); const a = tableDe(k); if (a) enleve(a, k); const t = { code: code4(), pub: !!(o && o.pub), hote: k, j: [], voulu: 0, trash: false, mode: 'qui', tours: 8, phase: 'salon', manche: 0, perso: [], cartes: [], lieu: 'ici', depart: 'doux', d: null }; tables[t.code] = t; assieds(t, socket); });
            socket.on('en-entrer', o => {
                const k = cle(socket); if (!k) return err('Connecte-toi d\'abord !'); const t = tables[String((o && o.code) || '').trim().toUpperCase()]; if (!t) { socket.emit('en-dehors'); return err('Cette table n\'existe pas ou plus.'); }
                if (!joueur(t, k)) { if (t.j.length >= MAX) return err('Cette table est complète.'); if (t.phase !== 'salon' && (DUO.includes(t.mode) || S.modes(t.mode) && t.d && t.d.part.length === 2)) return err('Cette table joue à deux en ce moment.'); const a = tableDe(k); if (a) enleve(a, k); }
                assieds(t, socket);
            });
            socket.on('en-get', () => { const k = cle(socket), t = k && tableDe(k); if (t && joueur(t, k)) assieds(t, socket); else socket.emit('en-dehors'); });
            socket.on('en-part', avec((t, k) => enleve(t, k)));
            socket.on('en-regle', avec((t, k, p, o) => { if (t.hote !== k || !['salon', 'bilan', 'fin', 'nuit', 'final', 'souvenir'].includes(t.phase)) return; if (t.phase !== 'salon') versSalon(t); if (['ici', 'loin'].includes(o.lieu)) t.lieu = o.lieu; if (['doux', 'direct'].includes(o.depart)) t.depart = o.depart; if ([0, 1, 2, 3, 4].includes(o.niv)) t.voulu = t.pub ? 0 : o.niv; if ('trash' in o) t.trash = !t.pub && !!o.trash; accorde(t); if (permis(t, o.mode)) t.mode = o.mode; if (TOURS.includes(o.tours)) t.tours = o.tours; t.mot = ''; envoie(t); }));
            socket.on('en-adm', avec((t, k) => { if (k !== ADMIN || !ADMIN || t.pub) return; t.adm = !t.adm; envoie(t); }));
            socket.on('en-limite', avec((t, k, p, o) => { const l = Number(o.l); if (![0, 1, 2, 3, 4].includes(l)) return; if (l > 1 && o.ok18 !== true) return err('À partir d\'Épicé, il faut confirmer que tu as 18 ans ou plus.'); p.limite = t.pub ? 0 : l; p.ok18 = o.ok18 === true; if (t.phase === 'salon') accorde(t); envoie(t); }));
            socket.on('en-lance', avec((t, k) => {
                if (t.hote !== k || !['salon', 'bilan'].includes(t.phase)) return; const m = MODES[t.mode], n = la(t).length; t.j.filter(p => !p.s.size).map(p => p.k).forEach(x => enleve(t, x));
                if (!t.j.every(p => pret(t, p))) return err('Attends que tout le monde ait réglé sa limite.'); if (!permis(t, t.mode)) return err('Ce jeu ne se joue pas à ce niveau.'); if (n < m.min) return err(m.min === 3 ? 'Il faut être au moins trois pour ce jeu.' : 'Il faut être au moins deux.'); if (m.max && n > m.max) return err('Ce jeu se joue à deux, et seulement à deux.'); lance(t);
            }));
            socket.on('en-rep', avec((t, k, p, o) => { const d = t.d; if (d && S.modes(t.mode) && S.geste(t, k, o, envoie)) return; if (!d || !attendus(t).includes(k) || d.rep.has(k)) return; if (t.phase === 'roue' && o.autre) return roue(t, k); const r = lit(t, k, o); if (r == null) return; d.rep.set(k, r); envoie(t); avance(t); }));
            socket.on('en-suite', avec((t, k) => { // « suite » : l'hôte, ou n'importe qui à deux
                if (t.hote !== k && !(t.d && t.d.part.length === 2 && t.d.part.includes(k))) return; if (S.modes(t.mode) && t.phase === 'souvenir') return versSalon(t); if (S.modes(t.mode) && ['av', 'carte', 'choisis'].includes(t.phase)) { const a = attendus(t); return !a.length || t.hote === k && !a.includes(k) && t.d.part.length > 2 ? S.suite(t, true) : 0; } if (t.phase === 'revele' || t.phase === 'communes' || t.phase === 'montre') suite(t); else if (t.phase === 'roue' || t.phase === 'ecrit' && t.mode === 'coeur') { if (t.hote === k) suite(t); } else if (t.phase === 'nuit' && suivante(t) === 'cran') phase(t, 'cran'); else if (['bilan', 'fin', 'nuit', 'final'].includes(t.phase)) versSalon(t); }));
            socket.on('en-arrete', avec((t, k) => { const duo = DUO.includes(t.mode) || S.modes(t.mode) && t.d && t.d.part.length === 2 && t.d.part.includes(k); if (t.hote === k || duo) versSalon(t, duo && t.d ? 'La partie est arrêtée, tout est effacé.' : ''); }));
            socket.on('en-perso', avec((t, k, p, o) => { const x = texte(o.t, 140); if (!t.pub && ['a', 'v'].includes(o.g)) { if (x.length < 6) return err('Ta carte est trop courte.'); if (t.cartes.length >= 60) return err('Le paquet est plein.'); t.cartes.push({ g: o.g, t: x[0].toUpperCase() + x.slice(1), de: k }); return envoie(t); } if (t.pub) return err('Pas de questions personnelles en public.'); if (x.length < 6) return err('Ta question est trop courte.'); if (t.perso.length >= 40) return err('Le paquet est plein.'); t.perso.push(x); envoie(t); }));
            socket.on('en-reac', avec((t, k, p, o) => { const i = Number(o.i); if (i >= 0 && i < 5 && Date.now() - (p.reac || 0) > 400) { p.reac = Date.now(); t.j.forEach(x => x.s.forEach(id => io.to(id).emit('en-reac', { n: p.n, i }))); } }));
            socket.on('en-publiques', () => { if (cle(socket)) socket.emit('en-publiques', publiques()); });
            socket.on('en-inviter', (o, rep) => { const k = cle(socket), t = k && tableDe(k), a = A.key(String((o && o.n) || '')), u = k && A.userRec(k); if (typeof rep !== 'function' || !t) return; if (!u || !((u.am || {}).a || []).includes(a)) return rep({ err: 'Ce joueur n\'est pas dans tes amis.' }); let n = 0; for (const s of io.sockets.sockets.values()) if (s.data.user && A.key(s.data.user) === a) { s.emit('en-invitation', { n: socket.data.user, cos: A.cosOf(k), code: t.code }); n++; } rep(n ? { ok: 1 } : { err: 'Pas connecté : envoie-lui le lien.' }); });
            socket.on('disconnect', () => { for (const t of Object.values(tables)) for (const p of t.j) if (p.s.delete(socket.id) && !p.s.size) sur(t, () => { if (t.hote === p.k && la(t).length) t.hote = la(t)[0].k; if (t.pub && t.phase === 'salon') return enleve(t, p.k); envoie(t); guette(t); if (t.d && !DUO.includes(t.mode)) avance(t); }); });
        }
    };
};
