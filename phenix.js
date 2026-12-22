/* ============================================================
   phenix.js — moteur de la machine à sous « SUPERNOVA » (serveur uniquement)
   Mécanique du genre « 4×4, paie partout + jackpot à retenir » : table des gains, seuils, ordre des révélations
   et prix d'achat alignés sur la référence du genre ; univers, dessins et plusieurs fonctions propres à ce jeu.

     • Grille 4×4. 10 symboles identiques ou plus, n'importe où = gain. L'ÉCLIPSE (joker) remplace tout sauf les bonus.
     • Symboles bonus : SOLEIL (1× à 15× la mise) · GÉANTE ROUGE (mystère) · SUPERNOVA BLEUE (mystère jackpot).
         – Les deux mystères restent COLLÉS d'un tour à l'autre (même mise, même intensité) jusqu'au prochain bonus : on peut en accumuler.
         – 4 ou 5 bonus en même temps : les soleils restent collés un tour de plus.
         – 6 bonus ou plus : LA FUSION.
     • LA FUSION : tous les bonus restent, 3 relances ; chaque nouveau bonus remet le compteur à 3.
         – Peuvent aussi tomber : MINI 25×, MINOR 100×, MAJOR 500×.
         – ONDE DE CHOC (plus du jeu) : à court de relances, 3 relances de plus peuvent arriver, une fois par bonus.
         – 16 cases pleines : GRAND 5000× EN PLUS de tout le reste.
         – Relances finies, les mystères s'ouvrent un par un :
             géante rouge → soleil, jackpot ou VORTEX ; supernova bleue → jackpot ou VORTEX.
           Un VORTEX ramasse la valeur de tous les soleils (pas celle des jackpots ni des autres vortex) et la multiplie par 1 à 75.
     • 3 intensités : même rentabilité, gains plus réguliers ou plus gros.
     • Bonus achetés : plus le prix monte, plus les soleils et les multiplicateurs sont gros (exposant TILT).
     • Gain maximum d'un tour : 10 000× la mise.
   Tout est en MULTIPLES de la mise. Le hasard vient de rng() → [0,1) (graine HMAC vérifiable, voir server.js).
   ============================================================ */
'use strict';
const N = 16, WILD = 8, CASH = 9, EGG = 10, COSMO = 11, JACK = 12, PHENIX = 13;
const JP = [25, 100, 500], GRAND = 5000, MAX = 10000;
// gains pour 10, 11, 12, 13, 14, 15, 16 symboles
const PAY = [
    [2, 4, 8, 15, 30, 100, 200],        // planète aux anneaux
    [1.5, 3, 6, 10, 20, 50, 100],       // monde de lave
    [1, 2, 4, 8, 15, 25, 50],           // planète océan
    [.8, 1.5, 3, 5, 10, 15, 40],        // rubis
    [.6, 1.2, 2, 3, 5, 10, 30],         // topaze
    [.5, 1, 1.5, 2, 4, 8, 20],          // émeraude
    [.4, .8, 1, 1.5, 3, 6, 15],         // saphir
    [.4, .6, .8, 1, 2, 4, 10]           // améthyste
];
const W_SYM = [5, 7, 10, 13, 15, 16, 17, 17];              // fréquence des 8 symboles payants
const CASH_V = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15];
const MULT_V = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 75]; // multiplicateurs du vortex

/* Une intensité = un jeu de réglages. hot : chance qu'une « vague » d'un même symbole traverse la grille,
   q : force de la vague. land : chance qu'une case vide reçoive un bonus à chaque relance. */
const VOL = [null,
    { n: 'Calme',    hot: .36, q: [.42, .80], cash: .0482, egg: .00085, cosmo: .00016, wild: .035, land: .040, wC: [34, 28, 17, 9, 5, 3, 1.6, 1, .7, .5, .2, .1],  wM: [30, 24, 16, 10, 7, 5, 3, 2, 1.2, .8, .5, .25, .15, .08, .04, .02], t: [.925, .040, .006, .025, .0036, .0004], jp: [.84, .15, .01], ph: .15, phC: .55, jr: .10, souffle: .20 },
    { n: 'Vive',     hot: .28, q: [.42, .82], cash: .0409, egg: .00070, cosmo: .00012, wild: .035, land: .044, wC: [28, 24, 17, 11, 7, 5, 3, 2, 1.4, 1, .4, .2],     wM: [24, 20, 15, 11, 8, 6, 4.5, 3.4, 2.4, 1.6, 1, .6, .4, .22, .12, .06], t: [.918, .042, .009, .025, .0053, .0007], jp: [.80, .185, .015], ph: .16, phC: .60, jr: .12, souffle: .22 },
    { n: 'Brûlante', hot: .23, q: [.42, .83], cash: .0360, egg: .00052, cosmo: .00009, wild: .035, land: .047, wC: [22, 20, 17, 13, 9, 7, 4, 3, 2, 1.6, .9, .5],    wM: [18, 16, 13, 11, 9, 7.5, 6, 5, 3.8, 2.6, 1.8, 1.2, .8, .5, .3, .16], t: [.910, .045, .012, .025, .0068, .0012], jp: [.76, .21, .03], ph: .17, phC: .65, jr: .14, souffle: .24 }
];
const BUY = [null,
    { n: 'Étincelle',     d: '6 soleils',                                         cash: 6, egg: 0, cosmo: 0 },
    { n: 'Géante',        d: '6 soleils, 1 géante rouge',                         cash: 6, egg: 1, cosmo: 0 },
    { n: 'Double géante', d: '6 soleils, 2 géantes rouges',                       cash: 6, egg: 2, cosmo: 0 },
    { n: 'Supernova',     d: '6 soleils, 1 géante rouge, 2 supernovas bleues',    cash: 6, egg: 1, cosmo: 2 },
    { n: 'Big Bang',      d: '6 soleils, 3 supernovas bleues',                    cash: 6, egg: 0, cosmo: 3 }
];
// prix d'achat (× la mise), les mêmes pour les trois intensités ; TILT est calculé par simulation pour que chaque achat rende autant que le jeu normal
const PRIX = [0, 80, 150, 300, 600, 1200], PRICE = [null, PRIX, PRIX, PRIX];
const TILT = [null, [0, 2.479, 1.993, 2.221, 1.705, 2.258], [0, 1.563, 1.316, 1.609, 1.104, 1.66], [0, .746, .717, 1.058, .588, 1.125]];
const VB = {}; // réglages d'un achat : poids × valeur^TILT
const volAchat = (vol, buy) => { const k = vol + ':' + buy + ':' + TILT[vol][buy]; if (VB[k]) return VB[k]; const V = VOL[vol], e = TILT[vol][buy]; return (VB[k] = Object.assign({}, V, { wC: V.wC.map((w, i) => w * Math.pow(CASH_V[i], e)), wM: V.wM.map((w, i) => w * Math.pow(MULT_V[i], e * .8)) })); };

const draw = (rng, w) => { let t = 0; for (let i = 0; i < w.length; i++) t += w[i]; let r = rng() * t; for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; } return w.length - 1; };
const cashV = (rng, V) => CASH_V[draw(rng, V.wC)];
const round2 = x => Math.round(x * 100) / 100;

/* Un nouveau bonus pendant la Fusion : t = [braise, œuf, œuf cosmique, mini, minor, major] */
function newBonus(rng, V) {
    const k = draw(rng, V.t);
    return k === 0 ? { t: CASH, v: cashV(rng, V) } : k === 1 ? { t: EGG } : k === 2 ? { t: COSMO } : { t: JACK, v: k - 3 };
}

/* LA FUSION — start : { case: {t, v} }. Renvoie toutes les étapes pour que l'écran les rejoue. */
function renaissance(rng, V, start) {
    const cells = Array(N).fill(null); for (const c of start) cells[c.i] = { t: c.t, v: c.v };
    let left = 3, souffle = false, full = cells.every(Boolean); const steps = [];
    while (left > 0 && !full) {
        left--; const add = [];
        for (let i = 0; i < N; i++) if (!cells[i] && rng() < V.land) { cells[i] = newBonus(rng, V); add.push({ i, t: cells[i].t, v: cells[i].v }); }
        if (add.length) left = 3;
        full = cells.every(Boolean);
        const st = { add, left };
        if (left === 0 && !full && !souffle) { souffle = true; if (rng() < V.souffle) { left = 3; st.souffle = 1; st.left = 3; } }
        steps.push(st);
    }
    // révélations : d'abord les mystères qui donnent un soleil ou un jackpot, puis les vortex (qui profitent donc de tous les soleils)
    const hatch = [], birds = [];
    for (let i = 0; i < N; i++) {
        const c = cells[i]; if (!c) continue;
        if (c.t === EGG) { if (rng() < V.ph) birds.push(i); else if (rng() < V.jr) { const v = draw(rng, V.jp); cells[i] = { t: JACK, v }; hatch.push({ i, t: JACK, v }); } else { const v = cashV(rng, V); cells[i] = { t: CASH, v }; hatch.push({ i, t: CASH, v }); } }
        else if (c.t === COSMO) { if (rng() < V.phC) birds.push(i); else { const v = draw(rng, V.jp); cells[i] = { t: JACK, v }; hatch.push({ i, t: JACK, v }); } }
    }
    let cash = 0, jack = 0; for (const c of cells) if (c) { if (c.t === CASH) cash += c.v; else if (c.t === JACK) jack += JP[c.v]; }
    let bird = 0; const collect = birds.map(i => { const m = MULT_V[draw(rng, V.wM)], w = cash * m; bird += w; return { i, m, w }; });
    return { start, steps, hatch, collect, cash, jack, bird, grand: full, total: cash + jack + bird + (full ? GRAND : 0) };
}

/* Un tour. keep = { eggs: [{i, t}], hold: [{i, v}] } : ce qui est resté collé du tour précédent. */
function spin(rng, { vol = 2, keep = null, buy = 0 } = {}) {
    const V = buy ? volAchat(vol, buy) : VOL[vol];
    if (buy) {
        const B = BUY[buy], free = Array.from({ length: N }, (_, i) => i), start = [];
        const put = (n, f) => { while (n--) start.push(Object.assign({ i: free.splice(Math.floor(rng() * free.length), 1)[0] }, f())); };
        put(B.cash, () => ({ t: CASH, v: cashV(rng, V) })); put(B.egg, () => ({ t: EGG })); put(B.cosmo, () => ({ t: COSMO }));
        const bonus = renaissance(rng, V, start);
        return { grid: null, wins: [], base: 0, bonus, total: Math.min(MAX, bonus.total), keep }; // les œufs déjà collés ne sont pas touchés
    }
    const grid = Array(N).fill(-1), val = Array(N).fill(0), eggs = (keep && keep.eggs) || [], hold = (keep && keep.hold) || [];
    for (const e of eggs) grid[e.i] = e.t;
    for (const h of hold) { grid[h.i] = CASH; val[h.i] = h.v; }
    const hot = rng() < V.hot, dom = hot ? draw(rng, W_SYM) : -1, q = hot ? V.q[0] + rng() * (V.q[1] - V.q[0]) : 0;
    for (let i = 0; i < N; i++) {
        if (grid[i] !== -1) continue;
        let r = rng();
        if ((r -= V.cash) < 0) { grid[i] = CASH; val[i] = cashV(rng, V); }
        else if ((r -= V.egg) < 0) grid[i] = EGG;
        else if ((r -= V.cosmo) < 0) grid[i] = COSMO;
        else if ((r -= V.wild) < 0) grid[i] = WILD;
        else grid[i] = hot && rng() < q ? dom : draw(rng, W_SYM);
    }
    const cnt = Array(14).fill(0); for (const g of grid) cnt[g]++;
    const wins = []; let base = 0;
    if (cnt[WILD] >= 10) { const p = PAY[0][cnt[WILD] - 10]; wins.push({ s: WILD, n: cnt[WILD], p }); base += p; }
    else for (let s = 0; s < 8; s++) { const n = cnt[s] + cnt[WILD]; if (cnt[s] && n >= 10) { const p = PAY[s][n - 10]; wins.push({ s, n, p }); base += p; } }
    const nb = cnt[CASH] + cnt[EGG] + cnt[COSMO], cell = i => ({ i, t: grid[i], v: grid[i] === CASH ? val[i] : undefined });
    let bonus = null, next;
    if (nb >= 6) {
        const start = []; for (let i = 0; i < N; i++) if (grid[i] >= CASH) start.push(cell(i));
        bonus = renaissance(rng, V, start); next = { eggs: [], hold: [] };
    } else {
        next = { eggs: [], hold: [] };
        for (let i = 0; i < N; i++) if (grid[i] === EGG || grid[i] === COSMO) next.eggs.push({ i, t: grid[i] });
        if (nb >= 4 && !hold.length) for (let i = 0; i < N; i++) if (grid[i] === CASH) next.hold.push({ i, v: val[i] });
    }
    return { grid, val, wins, base: round2(base), bonus, total: round2(Math.min(MAX, base + (bonus ? bonus.total : 0))), keep: next };
}

module.exports = { TILT, spin, renaissance, PAY, JP, GRAND, MAX, VOL, BUY, PRICE, N, WILD, CASH, EGG, COSMO, JACK, PHENIX, CASH_V, MULT_V };
