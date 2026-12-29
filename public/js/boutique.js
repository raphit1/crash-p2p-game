'use strict';
/* =====================================================================
   BOUTIQUE.JS — la vitrine du joaillier (chargée à la première ouverture : ouvreBoutique() dans skins.js)
   1. les formes   2. la vitrine 3D (marbre noir, objet qui tourne au doigt, coffret qui s'ouvre)
   3. les essais (mini-scènes avec les vrais moteurs des jeux)   4. l'écran
   Rien n'est décidé ici : le serveur (jeux/bout.js) vérifie prix, niveau et possession.
   ===================================================================== */
const Boutique = (() => {
  const { place, tourne, suite } = Rendu3D, PI = Math.PI, TAU = 2 * PI, IMG = Skins.IMG, borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), doux = t => { t = borne(t); return t * t * (3 - 2 * t); }, sort = t => 1 - Math.pow(1 - borne(t), 3), mix = (a, b, k) => a + (b - a) * k;
  const leger = () => document.documentElement.classList.contains('leger'), son = (n, o) => Sons.joue(n, o), attends = ms => new Promise(ok => setTimeout(ok, ms));

  /* =====================================================================
     1. LES FORMES — debout, face tournée vers nous (x droite, y fond, z haut)
     ===================================================================== */
  const cahier = () => { const o = { p: [], n: [], t: [], u: [], i: [], s(P, N, T, u, v, ao = 1, m = 0) { o.p.push(...P); o.n.push(...N); o.t.push(...T); o.u.push(u, v, ao, m); return o.p.length / 3 - 1; }, quad(a, b, c, d) { o.i.push(a, b, c, a, c, d); }, fait: R => R.maille({ p: new Float32Array(o.p), n: new Float32Array(o.n), t: new Float32Array(o.t), u: new Float32Array(o.u), i: new Uint16Array(o.i) }) }; return o; };
  const contour = (w, h, r, n = 7) => { const L = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, PI / 2], [-1, -1, PI], [1, -1, 1.5 * PI]]) for (let i = 0; i <= n; i++) { const a = a0 + i / n * PI / 2; L.push([sx * (w / 2 - r) + r * Math.cos(a), sy * (h / 2 - r) + r * Math.sin(a), Math.cos(a), Math.sin(a)]); } return L; };
  // une face plate (devant s = −1, derrière s = 1) à partir d'un contour ; uv(x, z) déjà orienté
  function face(R, L, y, s, uv) { const o = cahier(), T = [-s, 0, 0], c = o.s([0, y, 0], [0, s, 0], T, ...uv(0, 0)); const q = L.map(([x, z]) => o.s([x, y, z], [0, s, 0], T, ...uv(-s * x, z))); q.forEach((a, i) => o.i.push(c, a, q[(i + 1) % q.length])); return o.fait(R); }
  function tranche(R, L, ep) { const o = cahier(); let av = null, pr = null; L.concat([L[0]]).forEach(([x, z, nx, nz], i) => { const a = o.s([x, -ep / 2, z], [nx, 0, nz], [0, 1, 0], i * .13, 0), b = o.s([x, ep / 2, z], [nx, 0, nz], [0, 1, 0], i * .13, .2); if (av !== null) o.quad(av, a, b, pr); av = a; pr = b; }); return o.fait(R); }
  const CARTE = { w: 1.30, h: 1.82 };
  function carte(R) { const { w, h } = CARTE, L = contour(w, h, w * .062), uv = (x, z) => [x / w + .5, .5 - z / h]; return { recto: face(R, L, -.007, -1, uv), verso: face(R, L, .007, 1, uv), bord: tranche(R, L, .014) }; }
  function disque(R, r, ep, ech, bis = .03) { // jeton, échantillon de tissu : même dessin des deux côtés, la tranche reprend la couleur du bord
    const o = cahier(), N = 96, uv = (x, z) => [x / ech + .5, .5 - z / ech];
    for (const s of [-1, 1]) { const c = o.s([0, s * ep / 2, 0], [0, s, 0], [-s, 0, 0], ...uv(0, 0)), A = [], B = []; for (let i = 0; i < N; i++) { const a = i / N * TAU, x = Math.cos(a), z = Math.sin(a); A.push(o.s([x * (r - bis), s * ep / 2, z * (r - bis)], [0, s, 0], [-s, 0, 0], ...uv(-s * x * (r - bis), z * (r - bis)))); B.push(o.s([x * r, s * (ep / 2 - bis * .7), z * r], [x * .75, s * .66, z * .75], [-s, 0, 0], ...uv(-s * x * r * .985, z * r * .985))); } for (let i = 0; i < N; i++) { const j = (i + 1) % N; o.i.push(c, A[i], A[j]); o.quad(A[i], B[i], B[j], A[j]); } }
    let av = null, pr = null; for (let i = 0; i <= N; i++) { const a = i / N * TAU, x = Math.cos(a), z = Math.sin(a), y = ep / 2 - bis * .7, q = uv(x * r * .955, z * r * .955), b = o.s([x * r, -y, z * r], [x, 0, z], [0, 1, 0], ...q), c = o.s([x * r, y, z * r], [x, 0, z], [0, 1, 0], ...q); if (av !== null) o.quad(av, b, c, pr); av = b; pr = c; } return o.fait(R);
  }
  function anneau(R, r, e) { const o = cahier(), N = 96, M = 14; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const a = i / N * TAU, b = j / M * TAU, x = Math.cos(a), z = Math.sin(a), k = Math.cos(b); o.s([x * (r + e * k), e * 1.25 * Math.sin(b), z * (r + e * k)], [x * k, Math.sin(b), z * k], [-z, 0, x], i / 4, j / M); } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j; o.quad(a, a + 1, a + M + 2, a + M + 1); } return o.fait(R); }
  const azimut = ([x, y, z]) => { let t = Math.acos(borne(-y, -1, 1)) / (PI / 2); if (t > 1) t = 2 - t; const h = Math.hypot(x, z) || 1e-6; return [x / h * t * .496 + .5, .5 - z / h * t * .496]; };
  function boule(R, r) { const o = cahier(), A = 72, B = 48; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const t = j / B * PI, a = i / A * TAU, d = [Math.sin(t) * Math.cos(a), -Math.cos(t), Math.sin(t) * Math.sin(a)], l = Math.hypot(d[1], d[0]) || 1; o.s(d.map(v => v * r), d, [-d[1] / l, d[0] / l, 0], ...azimut(d)); } for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; o.quad(a, a + 1, a + A + 2, a + A + 1); } return o.fait(R); }
  function taillee(R, r) { // bille à facettes : sphère de triangles plats, une couleur par facette
    const f = (1 + Math.sqrt(5)) / 2, un = v => { const l = Math.hypot(...v); return v.map(x => x / l); }; let S = [[-1, f, 0], [1, f, 0], [-1, -f, 0], [1, -f, 0], [0, -1, f], [0, 1, f], [0, -1, -f], [0, 1, -f], [f, 0, -1], [f, 0, 1], [-f, 0, -1], [-f, 0, 1]].map(un), T = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map(t => t.map(i => S[i]));
    for (let k = 0; k < 2; k++) T = T.flatMap(([a, b, c]) => { const m = (p, q) => un(p.map((x, i) => x + q[i])), d = m(a, b), e = m(b, c), g = m(c, a); return [[a, d, g], [d, b, e], [g, e, c], [d, e, g]]; }); const o = cahier();
    T.forEach(t => { const n = un([0, 1, 2].map(i => t[0][i] + t[1][i] + t[2][i])), q = azimut(n), l = Math.hypot(n[1], n[0]) || 1; o.i.push(...t.map(p => o.s(p.map(x => x * r), n, [-n[1] / l, n[0] / l, 0], ...q))); }); return o.fait(R);
  }
  // un bac aux coins ronds : dehors, bord, dedans (le coffret et son couvercle)
  function bac(R, w, d, h, ep) {
    const E = contour(w, d, .17, 8), I = contour(w - 2 * ep, d - 2 * ep, .10, 8), fait = f => { const o = cahier(); f(o); return o.fait(R); }, mur = (o, L, z0, z1, s, k) => { let a0 = null, b0 = null, l = 0; L.concat([L[0]]).forEach(([x, y, nx, ny], i) => { if (i) { const [px, py] = L[i - 1]; l += Math.hypot(x - px, y - py); } const a = o.s([x, y, z0], [nx * s, ny * s, 0], [-ny * s, nx * s, 0], l * k, -z0 * k, s < 0 ? .55 : .9), b = o.s([x, y, z1], [nx * s, ny * s, 0], [-ny * s, nx * s, 0], l * k, -z1 * k, 1); if (a0 !== null) o.quad(a0, a, b, b0); a0 = a; b0 = b; }); };
    const plaque = (o, L, z, s, k, ao) => { const c = o.s([0, 0, z], [0, 0, s], [1, 0, 0], .5, .5, ao), q = L.map(([x, y]) => o.s([x, y, z], [0, 0, s], [1, 0, 0], x * k + .5, y * k + .5, ao)); q.forEach((a, i) => o.i.push(c, a, q[(i + 1) % q.length])); };
    return { dehors: fait(o => { mur(o, E, 0, h - .012, 1, .55); plaque(o, E, 0, -1, .55, 1); }), bord: fait(o => { const q = E.map((e, i) => [o.s([e[0], e[1], h - .012], [e[2] * .7, e[3] * .7, .7], [1, 0, 0], 0, 0), o.s([mix(e[0], I[i][0], .2), mix(e[1], I[i][1], .2), h], [0, 0, 1], [1, 0, 0], 0, 0), o.s([I[i][0], I[i][1], h], [0, 0, 1], [1, 0, 0], 0, 0), o.s([I[i][0], I[i][1], h - .05], [-e[2], -e[3], .2], [1, 0, 0], 0, 0)]); q.forEach((a, i) => { const b = q[(i + 1) % q.length]; for (let k = 0; k < 3; k++) o.quad(a[k], b[k], b[k + 1], a[k + 1]); }); }), dedans: fait(o => { mur(o, I, .06, h - .04, -1, .6); plaque(o, I, .06, 1, .6, .62); }) };
  }

  /* =====================================================================
     2. LA VITRINE
     ===================================================================== */
  const LAMPES = b => [[-32 + b, 48, .50, .40, 1, .93, .84, 2.9], [58, 24, .16, .80, 1, .84, .66, 2.2], [-82, 20, .15, .85, .84, .92, 1, 2.1], [172, 43, .95, .15, 1, .95, .88, 3.6], [152 + b, 58, .28, .20, 1, .96, .88, 1.6], [8 - b, 16, .60, .42, 1, .91, .80, .66]];
  const DECOR = { lampes: LAMPES(0), haut: [.030, .027, .030], bas: [.008, .007, .008], expo: 1.08, cle: [-.42, -.46, .78], sol: 0, poli: .26, attenue: .42, brume1: [-.12, .16, 2.0, 2.9], teinte1: [.044, .026, .013], brume2: [.55, .10, 1.8, 3.0], teinte2: [.014, .011, .018] };
  const VERNIS = { bordeaux: .35, nuit: .35, ebene: .35, sellier: .10, marquet: .8, kyoto: .95, rosace: .8, damas: .1, rouages: 0, eclipse: .35, kintsugi: 1, oeil: .4 };
  const JETON = { maison: [.25, 0, 3, 0], comptoir: [.45, 0, 3, 0], riviera: [.8, 0, 3, 0], arsenal: [.3, 0, 3, 0], lagon: [.9, 0, 3, 0, .10], ambre: [1, .14, 3, 0], joyau: [.7, .32, 3, 0], obsid: [1, 1.5, 4, 0] };
  const BILLE = { resine: [.9, .06, 0, 0], anodise: [.1, 0, 2.5, 0], perle: [.8, 0, 0, 0, .45], agate: [1, 0, 0, 0], murano: [1, .07, 0, .15], cloison: [.75, 0, 3, 0], facette: [.5, .10, 0, 0, .35], braise: [0, .75, 3, 0] };
  const TISSU = { salon: [0, 0, 0, .5], bourgogne: [0, 0, 0, 1.5], minuit: [0, 0, 0, .5], flanelle: [0, 0, 0, .3], cognac: [.18, 0, 0, 0], prune: [.05, 0, 0, .9], smoking: [.10, 0, 0, .4], kimono: [.06, 0, 0, .7] };
  // la face d'une carte (dessin vectoriel + portrait) en image, dans le jeu de cartes demandé
  const enImage = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; }), jeux = {};
  async function recto(jeu, r, c) {
    const f = jeu === 'classique' ? '/img/kit/cartes.json' : `${IMG}faces/${jeu}.json`, D = await (jeux[f] || (jeux[f] = fetch(f).then(q => q.json()))), cv = document.createElement('canvas'); cv.width = 500; cv.height = 700; const x = cv.getContext('2d'); x.fillStyle = { nocturne: '#121016', atelier: '#f3e6c8' }[jeu] || '#fbf8f0'; x.fillRect(0, 0, 500, 700);
    if (r > 9 && jeu !== 'grand') { const im = await enImage(jeu === 'classique' ? `/img/kit/figure-${c}-${r}.webp` : `${IMG}faces/${jeu}-${c}-${r}.webp`), h = 284 * im.naturalHeight / im.naturalWidth; x.drawImage(im, 108, (700 - h) / 2, 284, h); }
    const u = URL.createObjectURL(new Blob([D[`${c}-${r}`].replace('<svg ', '<svg width="500" height="700" ')], { type: 'image/svg+xml' })); x.drawImage(await enImage(u), 0, 0, 500, 700); URL.revokeObjectURL(u); return cv;
  }

  function vitrine(cv) {
    const R = Rendu3D.possible() ? Rendu3D.cree(cv, DECOR) : null; if (!R) return null;
    let on = false, raf = 0, der = 0, t = 0, objet = null, demande = 0, ang = -.5, vit = 0, pen = 0, doigt = null, box = null, lent = 16, nb = 0, naissance = 0, libre = 0, mort = false; const F = {}, TX = new Map();
    const forme = (n, f) => F[n] || (F[n] = f(R)), tex = (k, f) => { // les 26 dernières textures seulement : le téléphone n'a pas la mémoire de tout le catalogue
      const v = TX.get(k) || f().catch(e => { TX.delete(k); throw e; }); TX.delete(k); TX.set(k, v); if (TX.size > 26) { const [a, b] = TX.entries().next().value; TX.delete(a); b.then(t => (Array.isArray(t) ? t : [t]).forEach(x => R.gl.deleteTexture(x)), () => {}); } return v; },
     dessin = (j, r, c) => tex(`d${j},${r},${c}`, () => recto(j, r, c).then(x => R.texture(x))), uni = (r, v, b) => tex(`u${r},${v},${b}`, () => R.texture([r, v, b])), photo = u => tex(u, () => R.texture(u)), paire = id => Promise.all([photo(`${IMG}vitrine/${id}-c.webp`), photo(`${IMG}vitrine/${id}-m.webp`)]);
    const pret = R.image('/img/kit/marbre.webp', true).then(d => { R.dalle = d; });
    // fabrique la liste des objets à dessiner : f(M de base) → objets ; rayon et hauteur pour l'ombre
    const FAB = {
      async dos(id) { const [v, papier, mat, re] = await Promise.all([paire(id), uni(.86, .83, .75), uni(.5, .55, 0), dessin(Skins.mien('faces'), 0, 0)]), c = forme('carte', carte), m = [VERNIS[id] || 0, 0, 3.2, 0], i = id === 'oeil' ? [.85, 1, 0, 0] : [0, 1, 0, 0]; return { r: .74, plat: true, face: PI, f: M => [{ m: c.verso, type: 5, tex: v, mat: m, mat2: i, M }, { m: c.recto, type: 5, tex: [re, mat], mat: [.22, 0, 0, 0], M }, { m: c.bord, type: 5, tex: [papier, mat], M }] }; },
      async faces(id) { const main = [[0, 0], [12, 1], [11, 2], [9, 3], [6, 1]], [papier, mat, d, ...L] = await Promise.all([id === 'nocturne' ? uni(.10, .09, .12) : uni(.86, .83, .75), uni(.5, .5, 0), paire('bordeaux'), ...main.map(([r, c]) => dessin(id, r, c))]), c = forme('carte', carte); return { r: 1.25, plat: true, balance: .42, f: M => L.flatMap((x, i) => { const k = i - 2, Q = suite(M, place(k * .40, (i - 2) * -.045, -.10 - .055 * k * k), tourne(0, 1, 0, k * .20), place(0, 0, .06, .80)); return [{ m: c.recto, type: 5, tex: [x, mat], mat: [.25, 0, 0, 0], M: Q }, { m: c.verso, type: 5, tex: d, mat: [.3, 0, 3, 0], M: Q }, { m: c.bord, type: 5, tex: [papier, mat], M: Q }]; }) }; },
      async jetons(id) { const x = await paire(id), m = forme('jeton', R => disque(R, 1, .17, 2.2)), k = JETON[id] || [.3, 0, 3, 0]; return { r: .98, plat: true, f: M => [{ m, type: 5, tex: x, mat: k, mat2: [k[4] || 0, 1, 0, 0], M: suite(M, place(0, 0, 0, .98)) }] }; },
      async piece(id) { const x = await tex('pc' + (Piece3D.metal(id).g || 0), () => Piece3D.textures(R, id)), m = forme('piece', Piece3D.maille), k = Piece3D.metal(id); return { r: .98, plat: true, f: M => [{ m, type: 0, tex: x, metal: k, mat: [0, .62, 0, 0], M: suite(M, tourne(1, 0, 0, PI / 2), place(0, 0, 0, .98)) }] }; },
      async bille(id) { const x = await paire(id), m = id === 'facette' ? forme('taillee', R => taillee(R, .92)) : forme('boule', R => boule(R, .92)), k = BILLE[id] || [.8, 0, 0, 0]; return { r: .92, f: M => [{ m, type: 5, tex: x, mat: k, mat2: [k[4] || 0, 1, 0, 0], M }] }; },
      async feutre(id) { const [c, m, la, lm] = await Promise.all([photo(`${IMG}tapis/${id}.webp`), id === 'cognac' ? uni(.5, .42, 0) : uni(.5, id === 'smoking' || id === 'kimono' ? .55 : .86, 0), uni(.90, .68, .34), uni(.5, .22, 1)]), d = forme('tissu', R => disque(R, 1.04, .10, 1.62, .02)), a = forme('cercle', R => anneau(R, 1.07, .055)); return { r: 1.08, plat: true, balance: .55, pente: .34, f: M => [{ m: d, type: 5, tex: [c, m], mat: TISSU[id] || [0, 0, 0, .4], M }, { m: a, type: 5, tex: [la, lm], M }] }; }
    };
    let catVue = ''; async function montre(cat, id, neuf = true) { const n = ++demande; if (cat !== catVue) objet = null; catVue = cat; if (!FAB[cat]) return; const [o] = await Promise.all([FAB[cat](id), pret]); if (n !== demande || mort) return; objet = o; if (neuf) { naissance = t; ang = o.balance ? 0 : (o.face || 0) - .55; vit = 0; pen = 0; } }
    async function chargeCoffret() { const [cu, ve, vm, la, lm] = await Promise.all([Promise.all([photo(IMG + 'coffret-c.webp'), photo(IMG + 'coffret-m.webp')]), uni(.42, .05, .12), uni(.5, .9, 0), uni(.93, .70, .36), uni(.5, .2, 1), pret]), B = forme('bac', R => bac(R, 2.5, 1.9, .62, .07)), C = forme('couvercle', R => bac(R, 2.5, 1.9, .30, .07)), f = forme('fermoir', R => boule(R, .085)); return { B, C, f, cu, ve: [ve, vm], la: [la, lm] }; }
    /** le coffret sort du marbre, s'ouvre, l'objet s'élève. Promise au moment où l'objet est dehors */
    let grains = [];
    async function coffret(rar) { const m = await chargeCoffret(); box = { m, t0: t, rar, ok: null }; return new Promise(ok => { box.ok = ok; }); }
    function coffreObjets(L) { // position et ouverture à l'instant présent ; renvoie l'échelle et la hauteur de l'objet
      const s = t - box.t0, m = box.m, monte = sort(s / .85), part = doux((s - 3.0) / .8), z = mix(-1.25, .0, monte) - 1.35 * part, tr = s > .95 && s < 1.35 ? Math.sin(s * 62) * .012 * Math.sin((s - .95) / .4 * PI) : 0, o = 1.95 * (1 - Math.pow(1 - borne((s - 1.35) / .85), 3)) , y0 = .25, M = suite(place(tr, y0, z), tourne(0, 0, 1, .16 + tr), place(0, 0, 0, .80)), H = suite(M, place(0, .95, .62), tourne(1, 0, 0, -o), place(0, -.95, .30), tourne(1, 0, 0, PI)), gl = Math.max(0, Math.sin(borne((s - 1.45) / 2.) * PI));
      const leve = (Q, b, i) => L.push({ m: b.dehors, type: 5, tex: m.cu, mat: [.22, 0, 2.6, 0], M: Q }, { m: b.bord, type: 5, tex: m.la, M: Q }, { m: b.dedans, type: 5, tex: m.ve, mat: [0, gl * .9, 0, 1.6], M: Q }); leve(M, m.B); leve(H, m.C); L.push({ m: m.f, type: 5, tex: m.la, M: suite(M, place(0, -.965, .60)) });
      if (s > 1.4 && s < 3.1) for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, q = Math.random(); grains.push({ x: Math.cos(a) * q, y: y0 + Math.sin(a) * q * .7, z: .4, vx: Math.cos(a) * .25, vy: 0, vz: .9 + Math.random() * 1.7, t0: t, v: .9 + Math.random() * .9, r: .008 + Math.random() * .017 }); }
      if (box.ok && s > 2.55) { box.ok(); box.ok = null; } if (s > 3.9) box = null; const k = sort((s - 1.75) / 1.15); return { e: mix(.30, 1, k), z: mix(.35, 1.10, k), a: (1 - k) * 7, cache: s < 1.45, gl, y: .16 * (1 - k) };
    }
    const TEINTE = { classique: [1, .82, .52], rare: [.55, .75, 1], epique: [.78, .55, 1], legendaire: [1, .70, .28], secret: [1, .36, .42] };
    function image(ms) {
      if (!on) return; raf = requestAnimationFrame(image); if (document.hidden) { der = ms; return; } const dt = Math.min(.05, (ms - der) / 1000); if (ms - der < 15) return; der = ms; t += dt; nb++; lent = lent * .92 + dt * 80; if (nb % 40 === 0 && lent > 30 && R.finesse_ > .5) { R.finesse(R.finesse_ * .8); lent = 18; }
      dessine(dt);
    }
    function dessine(dt) {
      if (objet) { if (doigt) { /* le doigt commande */ } else if (Math.abs(vit) > .02) { vit *= Math.exp(-dt * 1.6); ang += vit * dt; } if (!doigt && t - libre > 1.2) { if (objet.balance) { const but = Math.sin((t - naissance) * .62) * objet.balance; ang += (but - ang) * Math.min(1, dt * 2.2); } else ang += dt * .55 * (objet.plat ? 1 - .72 * Math.cos(ang - (objet.face || 0)) : 1); pen *= Math.exp(-dt * 1.5); } }
      const L = []; let q = { e: 1, z: 1.10, a: 0, cache: false, gl: 0 }; if (box) q = coffreObjets(L); const ne = box ? 1 : sort((t - naissance) / .7), z = q.z + Math.sin(t * 1.1) * .018, b = Math.sin(t * .45) * 13;
      const ombres = []; if (objet && !q.cache) { const e = q.e * mix(.86, 1, ne), a = ang + q.a + (1 - ne) * .8, M = suite(place(0, q.y || 0, z), tourne(1, 0, 0, -(objet.pente || 0) - pen), tourne(0, 0, 1, a), place(0, 0, 0, e)); L.push(...objet.f(M)); ombres.push({ c: [0, 0, z], r: objet.r * e, n: objet.plat ? [M[4], M[5], M[6]] : [0, 0, 1], f: .9 * ne }); }
      if (box) { const s = t - box.t0, zz = mix(-1.25, 0, sort(s / .85)) - 1.35 * doux((s - 3) / .8); ombres.push({ c: [0, .25, zz + .28], r: 1.06, n: [0, 0, 1], f: borne(1 + zz * 1.4) }); }
      grains = grains.filter(g => t - g.t0 < g.v); const co = TEINTE[box ? box.rar : 'classique'], G = grains.map(g => { const k = (t - g.t0) / g.v; g.vz *= 1 - dt * .7; g.x += (g.vx + Math.sin(t * 3 + g.r * 900) * .12) * dt; g.z += g.vz * dt; const a = Math.pow(1 - k, .8) * Math.min(1, k * 8) * 2.2; return [g.x, g.y, g.z, g.x, g.y, g.z + g.vz * .018, g.r, co[0] * a, co[1] * a, co[2] * a, 0]; });
      if (q.gl > 0) G.push([0, .25, .6, 0, .25, .85, 1.4, co[0] * q.gl * .55, co[1] * q.gl * .55, co[2] * q.gl * .55, 0]);
      const rap = cv.clientWidth / Math.max(1, cv.clientHeight), rec = Math.max(1, 1.02 / rap); R.lampes(LAMPES(b)); R.rend({ cam: { oeil: [0, -6.1 * rec, 1.62 * rec + .1], vise: [0, 0, 1.02], champ: etat.champ, dy: etat.dy }, t, objets: L, ombres, grains: G, expo: 1 });
    }
    // au doigt : on fait tourner l'objet, il garde son élan
    cv.addEventListener('pointerdown', e => { if (!objet || box) return; doigt = { x: e.clientX, y: e.clientY, t: performance.now() }; vit = 0; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
    cv.addEventListener('pointermove', e => { if (!doigt) return; const dx = e.clientX - doigt.x, dy = e.clientY - doigt.y, n = performance.now(), dt = Math.max(8, n - doigt.t) / 1000; ang += dx * .011; pen = borne(pen + dy * .004, -.5, .5); vit = mix(vit, dx * .011 / dt, .4); doigt = { x: e.clientX, y: e.clientY, t: n }; });
    const lache = () => { if (doigt) { doigt = null; libre = t; } }; ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(e => cv.addEventListener(e, lache));
    const etat = { dy: 0, champ: 27 };
    // une photo fixe (atelier : vignettes du catalogue)
    async function cliche(cat, id, a = 0, p = 0) { await montre(cat, id, false); await pret; ang = a; pen = p; naissance = t - 9; libre = t + 99; dessine(0); return cv.toDataURL('image/png'); }
    return { montre, cliche, coffret, R, etat, get perdu() { return R.perdu; }, marche(v) { cv.classList.toggle('dort', !v); if (v === on) return; on = v; if (v) { der = performance.now(); raf = requestAnimationFrame(image); } else cancelAnimationFrame(raf); }, fige(a, s = 3) { ang = a; naissance = t - 9; libre = t; }, get enCoffret() { return !!box; }, ferme() { mort = true; on = false; cancelAnimationFrame(raf); R.ferme(); } };
  }

  /* =====================================================================
     3. LES ESSAIS — l'objet dans son jeu, avec le vrai moteur du jeu. Chacun rend { stop() }
     ===================================================================== */
  const bloc = (hote, cl, balise = 'div') => { const e = document.createElement(balise); e.className = cl; hote.append(e); return e; };
  function essaiTable(hote, cat) { // dos, faces, jetons, tapis : une main de blackjack distribuée en boucle
    const el = bloc(hote, 'bq-plein bq-table'), T = TableCartes.cree(el, { dos: 'bordeaux', montants: false, zones: n => n === 'c' ? { x: 0, y: 1.02, taille: 1.0, pas: [.54, 0] } : { x: 0, y: -.30, taille: 1.12, pas: [.38, .02], eventail: 2.4 }, mises: () => ({ x: 0, y: -1.06, rayon: .25, depart: [0, -2.1] }), vues: {
      v: { cadrageY: .62, ratio: 1.25, elevation: 62, focale: 60, cadre: 3, fond: '/img/bj/table-v.webp', devant: [{ img: '/img/bj/sabot-v.webp', x: 70.628, y: 0, l: 29.372 }], carte: .56, jeton: .34, sabot: [1.22, 2.04, 208], defausse: [-1.24, 1.86, -14], banque: [0, 2.08] },
      h: { cadrageY: .6, ratio: .70, elevation: 55, focale: 60, cadre: 4.6, fond: '/img/bj/table-h.webp', devant: [{ img: '/img/bj/sabot-h.webp', x: 71.839, y: 0, l: 25.69 }], carte: .62, jeton: .36, sabot: [1.71, 1.85, 220], defausse: [-1.70, 1.68, -18], banque: [0, 1.75] } } });
    let vif = true; const va = f => vif ? f() : Promise.resolve(); (async () => {
      const mises = cat === 'jetons' ? [6660, 1665, 588, 5000 + 1000 + 500 + 100 + 50 + 25 + 10 + 5] : [150, 660, 75]; let n = 0; await attends(350);
      while (vif) {
        const c = () => Math.random() * 4 | 0, m = [[0, 12], [9, 10], [12, 11], [8, 1]][n % 4]; await va(() => T.mise('j', mises[n % mises.length])); await va(() => T.distribue([{ zone: 'j', r: m[0], c: c() }, { zone: 'c', r: [10, 5, 9][n % 3], c: c() }, { zone: 'j', r: m[1], c: c() }, { zone: 'c' }], { pas: 330 })); await attends(900);
        if (cat === 'dos') await va(() => T.regarde('c', 1)); await va(() => T.revele('c', 1, [6, 8, 12][n % 3], c())); await attends(1500); if (cat === 'jetons') { await va(() => T.paie('j', mises[n % mises.length])); await attends(900); } await va(() => T.encaisse('j')); await va(() => T.ramasse()); await attends(400); n++;
      }
    })().catch(() => {}); return { stop() { vif = false; T.detruit(); el.remove(); } };
  }
  const ESSAI = {
    dos: h => essaiTable(h, 'dos'), faces: h => essaiTable(h, 'faces'), jetons: h => essaiTable(h, 'jetons'), feutre: h => essaiTable(h, 'feutre'),
    piece(h, id) {
      const cv = bloc(h, 'bq-plein', 'canvas'); let vif = true, P = null, c = 0; const tour = async () => { while (vif) { await attends(1500); if (!vif) return; P.lance(); son('piece_lancee', { vitesse: .92, v: .7 }); await attends(260); c = Math.random() < .5 ? 0 : 1; if (vif) P.resultat(c); await attends(2700); } };
      P = Piece3D.monte(cv, { pret: () => { P.go(); tour(); }, impact: () => son('piece_tombe', { v: .7 }) }); if (!P) { const i = bloc(h, 'bq-photo', 'img'); i.src = Skins.photo('face'); return { stop() { i.remove(); cv.remove(); } }; } return { stop() { vif = false; P.stop(); P.R.ferme(); cv.remove(); } };
    },
    bille(h, id) {
      const el = bloc(h, 'bq-plein bq-plinko'), P = Plinko.cree(el, { theme: 'pd', rangs: 8, risque: 'medium', halo: false }), m = PlinkoTables.multipliers(8, 'medium'); P.marche(true); let vif = true, n = 0;
      const lache = () => { if (!vif) return; const c = n % 3 ? [0, 3, 7, 1, 5, 6, 2][n % 7] : 8, L = Array.from({ length: 2 }, () => { let k = 0; for (let i = 0; i < 8; i++) k += Math.random() < .5 ? 1 : 0; return k; }); P.lache({ t0: Date.now() + 40, pas: 240, duree: 2075, cases: L, mults: L.map(k => m[k]), c, s: id, moi: false, rangs: 8, risque: 'medium' }); n++; };
      const i = setInterval(lache, 900); setTimeout(lache, 500); return { stop() { vif = false; clearInterval(i); P.detruit(); el.remove(); } };
    },
    roulette(h, id) {
      const el = bloc(h, 'bq-plein bq-roue'), W = RlRoue.cree(el, { habit: id, gros: 1.6, teinte: [.16, .13, .15], expo: 1.12, son: () => {} }); let vif = true; W.marche(true); W.repos({ num: 0, v: 7, t0: Date.now() - 9e3, D: 4000, libre: true });
      const tour = () => { if (!vif) return; W.cadre('large'); W.lance({ num: Math.random() * 37 | 0, v: Math.random() * 1e6 | 0, t0: Date.now(), D: 5200, libre: true }); son('bille_tombe', { v: .4, delai: 5 }); minut = setTimeout(tour, 9500); }; let minut = setTimeout(tour, 900); return { stop() { vif = false; clearTimeout(minut); W.detruit(); el.remove(); } };
    },
    avion(h, id) { // vol d'essai : de la piste aux étoiles en une quinzaine de secondes
      const cv = bloc(h, 'bq-plein', 'canvas'); let on = true, p = null; Crash.moteur().then(() => CielCrash.cree(cv, { avion: id })).then(q => { if (!on || !q) { if (q) q.detruit(); return; } p = q; const t0 = performance.now(); let der = t0; const PT = new Float32Array(120), TR = Skins.traine() || [1, .66, .30];
        const f = ms => { if (!on) return; requestAnimationFrame(f); const w = cv.clientWidth, H = cv.clientHeight; if (!w || document.hidden) return; p.taille(w, H); const s = ((ms - t0) / 1000) % 19, k = doux((s - 1) / 16), m = Math.pow(1.24, Math.max(0, s - 1)), e = borne(s / 1.2) * borne((19 - s) / .6), x = w * mix(.30, .60, doux(s / 7)) + Math.sin(s * .7) * w * .02, y = H * mix(.74, .40, doux((s - .8) / 5)) + Math.sin(s * 1.1) * H * .012, L = Math.min(w * .62, H * .9);
          for (let i = 0; i < 60; i++) { const u = i / 59; PT[i * 2] = mix(-w * .08, x - L * .40, u); PT[i * 2 + 1] = mix(H * .98, y + L * .05, Math.pow(u, 1.9)); }
          p.rends({ t: s + 5, dt: (ms - der) / 1000, p: CielCrash.etape(m), alt: CielCrash.altitude(m), camX: s * 230, vit: borne(s / 3) * 240, dens: .3 * (1 - k), sombre: 1 - e, secX: 0, secY: 0, avion: { x, y, taille: L, ang: 14 * borne((s - .8) / 2), lacet: -14 + Math.sin(s * .5) * 12, roulis: 10 + Math.sin(s * .8) * 10, gaz: .75, train: 1 - borne((s - 1.5) / 1.2), alpha: 1, helice: s * 22, plein: 1 }, courbe: { pts: PT, n: 60, a: borne((s - 1.4) / 1.5) * e, c: TR } }); der = ms; }; requestAnimationFrame(f); }).catch(() => {});
      return { stop() { on = false; if (p) p.detruit(); cv.remove(); } };
    },
    effet(h, id) { // un gain toutes les trois secondes
      const el = bloc(h, 'bq-plein bq-gain'), cv = bloc(el, 'bq-plein', 'canvas'); el.insertAdjacentHTML('beforeend', '<div><small>Gagné</small><b>+500</b></div>'); let vif = true; const d = el.lastElementChild; const tour = async () => { while (vif) { Kit.compte(d.lastChild, 0, 500, 700, { signe: true }); d.classList.remove('bat'); d.offsetWidth; d.classList.add('bat'); son('gain_moyen', { v: .5 }); const r = cv.getBoundingClientRect(); if (id === 'pieces') Kit.pieces(d, $('bqSolde'), 14); else (await Skins.effets()).joue(id, { x: r.width / 2, y: r.height * .52 }, 1.15, { canvas: cv, unite: Math.min(r.width, r.height) * .15 }); await attends(3300); } }; setTimeout(() => tour().catch(() => {}), 300); return { stop() { vif = false; el.remove(); } };
    }
  };

  /* =====================================================================
     4. L'ÉCRAN
     ===================================================================== */
  const RAR = SKIN_RARETES, ORDRE = Object.keys(RAR), nomCat = {}; SKIN_CATS.forEach(c => { nomCat[c[0]] = c; });
  const CATS = ['jour', 'cadre', 'ban', 'entree', ...SKIN_CATS.map(c => c[0]).filter(c => !['cadre', 'ban', 'entree'].includes(c))], parCat = c => SKINS.filter(s => s.c === c), gem = (t = 18) => `<img class="bq-gem" src="${IMG}gemme.webp" alt="" style="width:${t}px;height:${t}px">`;
  let el = null, V = null, scene = null, essai = null, cat = 'jour', sel = null, occupe = false, ouvert = false, cadreSel = -1, compteur = null, recu = 0;
  const catVue = () => { const s = Skins.PAR_ID[sel]; return cat === 'jour' && s ? s.c : cat; }, serieDe = id => SKIN_SERIES.find(x => x.id === id), moiCos = o => Object.assign({ lv: 1, fr: 0, ti: 0, av: 0 }, typeof meD !== 'undefined' && meD ? meD.cos : {}, o), monNom = () => S.myName || '?';
  const temps = ms => { const m = Math.max(0, Math.ceil(ms / 60000)), h = Math.floor(m / 60), j = Math.floor(h / 24); return j ? `${j} j ${h % 24} h` : h ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
  const E = () => Skins.etat || { g: 0, p: [], e: {}, niv: 1, bad: [] }, q = s => el.querySelector(s), aMoi = id => E().p.includes(id), porteOn = id => Skins.PAR_ID[id] && (S.skins[Skins.PAR_ID[id].c] === id);
  const NOMB = { m100: 'un gain à ×100 ou plus', addict: '500 parties jouées', king: 'finir premier de 5 parties' };
  // ce qui bloque : { t: texte court, long } ou null
  const verrou = s => { const e = E(); if (s.bad && !e.bad.includes(s.bad)) return { t: 'Badge', long: `À débloquer : ${NOMB[s.bad] || 'badge spécial'}` }; if (s.niv && e.niv < s.niv) return { t: `Niveau ${s.niv}`, long: `Il faut être niveau ${s.niv}. Tu es niveau ${e.niv}.` }; if (s.ser) { const x = serieDe(s.ser), n = x.l.filter(aMoi).length; if (n < x.l.length) return { t: `Série ${n}/${x.l.length}`, long: `Termine la série « ${x.n} » pour le recevoir.` }; } if (!Skins.enVente(s)) return { t: 'Limité', long: 'Objet limité : il reviendra bientôt en vitrine.' }; return null; };
  const joli = n => n[0] + n.slice(1).toLowerCase(); // « SECRET » → « Secret »
  const cache = s => s.r === 'secret' && !s.ser && !aMoi(s.id) && !!verrou(s); // un secret ne montre que son ombre

  function batit() {
    el = document.createElement('div'); el.id = 'boutique'; el.className = 'hidden'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Boutique');
    el.innerHTML = `<div class="bq">
      <header class="bq-haut"><button type="button" class="bq-rond" data-a="ferme" aria-label="Fermer la boutique">${Kit.icone('retour', 22)}</button><h2>Boutique</h2><span class="bq-solde" id="bqSolde" role="status">${gem(22)}<b>0</b></span></header>
      <section class="bq-scene"><div class="bq-hote"></div><div class="bq-nuit" aria-hidden="true"></div>
        <div class="bq-titre" aria-live="polite"><span class="bq-rar"></span><h3></h3><p></p></div></section>
      <div class="bq-act"><button type="button" class="cz-btn cz-btn--ghost bq-essayer" data-a="essaie"></button><button type="button" class="cz-btn cz-btn--ghost bq-offrir" data-a="offrir" aria-label="Offrir à un ami">${Kit.icone('cadeau', 21)}</button><button type="button" class="cz-btn cz-btn--gold bq-ok" data-a="ok"></button></div>
      <div class="bq-choix"><nav class="bq-cats" role="tablist" aria-label="Catégories">${CATS.map(c => `<button type="button" role="tab" data-c="${c}">${c === 'jour' ? 'Vitrine du jour' : nomCat[c][1]}</button>`).join('')}</nav>
        <div class="bq-liste"><p class="bq-mot"></p><div class="bq-grille"></div><section class="bq-coll"></section></div></div></div>`;
    document.body.append(el); scene = q('.bq-hote');
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const a = b.dataset; if (a.c) choisitCat(a.c); else if (a.id) choisit(a.id, true); else if (a.k !== undefined) { cadreSel = +a.k; choisitCadre(); } else if (a.a === 'ferme') essai ? finEssai() : ferme(); else if (a.a === 'essaie') essai ? finEssai() : lanceEssai(); else if (a.a === 'ok') agit(); else if (a.a === 'offrir') Joueur.offrir(sel); else if (a.a === 'jour') cadeauJour(b); else if (a.serie) { const x = serieDe(a.serie); choisit(x.l.find(i => !aMoi(i)) || x.don, true); } });
    document.addEventListener('keydown', e => { if (!ouvert) return; if (e.key === 'Escape') { e.stopPropagation(); essai ? finEssai() : ferme(); } });
    Bus.sur('bout', () => { recu = Date.now(); if (ouvert) { const vide = cat === 'jour' && !sel; peint(); if (vide) choisitCat('jour'); } }); Bus.sur('leger', () => { if (ouvert) { quitteScene(); montreScene(); } }); socket.on('me-data', () => { if (ouvert && cat === 'cadre') { grille(); boutons(); if (!sel || sel === 'rang') montreScene(); } });
  }

  /* ---------- la scène : vitrine 3D, moteur du jeu, ou photo ---------- */
  let vivant = null; // ce qui occupe la scène en dehors de la vitrine 3D
  const PLEIN = ['avion', 'roulette', 'effet', 'cadre', 'ban', 'entree'];
  function quitteScene() { if (vivant) { try { vivant.stop(); } catch (e) { console.error(e); } vivant = null; } }
  const oteVitrine = () => { if (V) { V.v.ferme(); V.cv.remove(); V = null; } };
  function vitrine3D() { if (V && !V.v.perdu) return V.v; oteVitrine(); if (leger()) return null; const cv = bloc(scene, 'bq-plein bq-3d', 'canvas'), v = vitrine(cv); if (!v) { cv.remove(); return null; } V = { cv, v }; return v; }
  function photo(id) { const i = bloc(scene, 'bq-photo', 'img'); i.alt = ''; i.src = `${IMG}apercus/${id}.webp`; return { stop: () => i.remove() }; }
  function montreScene(neuf = true) {
    quitteScene(); const s = Skins.PAR_ID[sel], cat = s ? s.c : "cadre"; el.dataset.scene = cat; const dy = matchMedia('(min-width: 1000px)').matches ? .02 : .07;
    if (!s || s.id === 'rang') { if (V) V.v.marche(false); const d = bloc(scene, 'bq-cadre'), k = cadreSel < 0 ? moiCos().fr : cadreSel; d.innerHTML = avHTML(monNom(), moiCos({ fr: k, ti: k, cb: null }), k > 8 ? 140 : 180); vivant = { stop: () => d.remove() }; return; }
    { if (cat === 'cadre') { if (V) V.v.marche(false); const d = bloc(scene, 'bq-cadre'); d.innerHTML = avHTML(monNom(), moiCos({ cb: s.id }), Math.min(200, scene.clientHeight * .40 | 0)); vivant = { stop: () => d.remove() }; return; }
    if (cat === 'ban') { if (V) V.v.marche(false); const d = bloc(scene, 'bq-ban jo-ban'); d.style.cssText = banniereDe({ bn: s.id }); d.innerHTML = avHTML(monNom(), moiCos(), 96); vivant = { stop: () => d.remove() }; return; }
    if (cat === 'entree') { if (V) V.v.marche(false); const d = bloc(scene, 'bq-plein bq-entree'), cv = bloc(d, 'bq-plein', 'canvas'); let vif = true, m = 0; const tour = () => { if (!vif) return; const b = Joueur.monte(d, monNom(), moiCos(), s.id), x = Joueur.ENTREES[s.id]; if (x && !leger()) Skins.effets().then(E => { if (!vif) return; const r = b.querySelector('.av').getBoundingClientRect(), z = cv.getBoundingClientRect(); E.joue(x[0], { x: r.left + r.width / 2 - z.left, y: z.height * .42 }, .9, { canvas: cv, son: false }); }); m = setTimeout(() => { b.classList.remove('on'); setTimeout(() => b.remove(), 500); m = setTimeout(tour, 900); }, 3200); }; tour(); vivant = { stop() { vif = false; clearTimeout(m); d.remove(); } }; return; }
    } if (cache(s)) { if (V) V.v.marche(false); const d = bloc(scene, 'bq-secret'); d.innerHTML = `<img src="${IMG}apercus/${s.id}.webp" alt=""><i>${Kit.icone('cadenas', 30)}</i>`; vivant = { stop: () => d.remove() }; return; }
    if (cat === 'avion' && !leger()) { if (V) V.v.marche(false); const cv = bloc(scene, 'bq-plein bq-avion', 'canvas'); let st = null, fini = false; Crash.vitrine(cv, s.id).then(v => { if (fini) { if (v) v.stop(); } else if (v) st = v; else { cv.remove(); vivant = photo(s.id); } }).catch(() => { cv.remove(); if (!fini) vivant = photo(s.id); }); vivant = { stop() { fini = true; if (st) st.stop(); cv.remove(); } }; return; }
    if (cat === 'roulette' && !leger()) { if (V) V.v.marche(false); const d = bloc(scene, 'bq-plein bq-roue'), W = RlRoue.cree(d, { habit: s.id, teinte: [.16, .13, .15], expo: 1.18 }); W.marche(true); W.repos({ num: [17, 0, 32, 26][parCat('roulette').indexOf(s)] || 5, v: 5, t0: Date.now() - 9e3, D: 4000, libre: true }); vivant = { stop() { W.detruit(); d.remove(); } }; return; }
    if (cat === 'effet') { if (V) V.v.marche(false); vivant = leger() ? photo(s.id) : ESSAI.effet(scene, s.id); return; }
    const v = vitrine3D(); if (!v) { vivant = photo(s.id); return; } v.etat.dy = scene.clientHeight < 340 ? .03 : dy; v.etat.champ = scene.clientHeight < 340 ? 32 : 27; v.marche(true); v.montre(cat, s.id, neuf).catch(e => { console.warn('vitrine', e); if (!vivant) vivant = photo(s.id); });
  }

  /* ---------- choix ---------- */
  function choisitCat(c, id) { if (occupe) return; finEssai(true); cat = c; el.querySelectorAll('.bq-cats button').forEach(b => { const on = b.dataset.c === c; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); if (on) b.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); }); q('.bq-liste').scrollTop = 0; cadreSel = -1; sel = null; if (c === 'cadre') socket.emit('me-get'); grille(); const v = E().v; choisit(id || (c === 'jour' ? (v && (v.lim[0] || v.promo[0][0])) || 'neon' : S.skins[c])); }
  function choisit(id, doigt) { if (occupe || !Skins.PAR_ID[id]) return; if (id === sel && !essai && cadreSel < 0) return; cadreSel = -1; const enEssai = !!essai && doigt; if (essai) finEssai(true); sel = id; const s = Skins.PAR_ID[id]; titre(cache(s) ? 'Objet secret' : s.n, cache(s) ? verrou(s).long : !aMoi(id) && s.ser && verrou(s) ? verrou(s).long : s.d, s.r, s.lim); marque(); boutons(); if (doigt) son(s.c === 'jetons' ? 'jeton_pose' : 'bascule', { v: .5 }); if (enEssai && !cache(s)) lanceEssai(); else montreScene(); }
  function choisitCadre() { finEssai(true); sel = null; const T = TIERS[cadreSel], d = meD, lock = d && cadreSel > d.top; titre(lock && cadreSel >= 9 ? 'Cadre secret' : 'Cadre ' + joli(T.n), lock ? (cadreSel >= 9 ? 'Personne ne sait comment l\'obtenir.' : `Se débloque au niveau ${d.tiers[cadreSel].lv}`) : T.t, cadreSel < 3 ? 'classique' : cadreSel < 5 ? 'rare' : cadreSel < 7 ? 'epique' : cadreSel < 9 ? 'legendaire' : 'secret'); marque(); boutons(); montreScene(); }
  function titre(n, d, r, lim) { const t = q('.bq-titre'); el.dataset.r = r; t.classList.remove('vu'); t.children[0].textContent = RAR[r] + (lim ? ', édition limitée' : ''); t.children[1].textContent = n; t.children[2].textContent = d; t.offsetWidth; t.classList.add('vu'); }
  const marque = () => el.querySelectorAll('.bq-it').forEach(b => { const on = b.dataset.k !== undefined ? +b.dataset.k === cadreSel : cadreSel < 0 && b.dataset.id === sel; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });

  /* ---------- dessin de la liste, des boutons, de la collection ---------- */
  const APERCU = s => s.c === 'cadre' ? (s.id === 'rang' ? avHTML(monNom(), moiCos({ cb: null }), 62) : avHTML(monNom(), moiCos({ cb: s.id }), 58)) : s.c === 'ban' && s.id === 'b-nuit' ? '<span class="bq-nu jo-ban"></span>' : s.id === 'simple' ? avHTML(monNom(), moiCos(), 58) : `<img src="${s.c === 'ban' ? Joueur.image(s.id) : `${IMG}apercus/${s.id}.webp`}" alt="" loading="lazy" decoding="async">`;
  function carteObjet(s) {
    const m = aMoi(s.id), c = cache(s), v = m ? null : verrou(s), p = Skins.promo(s.id), px = Skins.prix(s), st = porteOn(s.id) ? '<small class="porte">Équipé</small>' : m ? '<small>À toi</small>' : v ? `<small>${v.t === 'Limité' ? '' : Kit.icone('cadenas', 12)} ${v.t}</small>` : !s.p ? '<small class="offert">À récupérer</small>' : `<small class="prix${E().g >= px ? ' peut' : ''}">${gem(14)}${p ? `<s>${s.p}</s>` : ''}${px}</small>`;
    return `<button type="button" class="bq-it${m ? '' : ' ferme'}${c ? ' secret' : ''}${s.c === 'ban' ? ' large' : ''}" data-id="${s.id}" data-r="${s.r}" aria-label="${c ? 'Objet secret' : esc(s.n)}, ${RAR[s.r]}"><span class="bq-vue">${APERCU(s)}${!m && p ? '<i class="bq-et">−30 %</i>' : s.lim ? '<i class="bq-et lim">Limité</i>' : ''}</span><b>${c ? 'Secret' : esc(s.n)}</b>${st}</button>`;
  }
  const O = id => Skins.PAR_ID[id];
  function grilleJour() {
    const v = E().v; if (!v) return ''; const g = [10, 15, 20, 25, 30, 40, 80], fait = !v.jour, k = fait ? (v.pal + 6) % 7 : v.pal, d = Date.now() - recu;
    return `<div class="bq-jour"><div><b>${fait ? 'Cadeau récupéré' : 'Ton cadeau du jour'}</b><small>${fait ? `Le prochain dans ${temps(v.fin - d)}` : 'Un par jour, tu ne perds rien si tu en rates un'}</small></div><div class="bq-pal">${g.map((n, i) => `<span class="${i < k || fait && i === k ? 'pris' : i === k ? 'la' : ''}">${gem(i === 6 ? 24 : 17)}<b>${n}</b></span>`).join('')}</div>${fait ? '' : `<button type="button" class="cz-btn cz-btn--gold cz-btn--block" data-a="jour">Récupérer ${g[k]} ${gem(18)}</button>`}</div>
      <div class="bq-ray"><h4>Édition limitée <small>encore ${temps(v.finLim - d)}</small></h4><div class="bq-grille deux">${v.lim.map(i => carteObjet(O(i))).join('')}</div></div>
      <div class="bq-ray"><h4>Moins 30 % aujourd'hui <small>encore ${temps(v.fin - d)}</small></h4><div class="bq-grille">${v.promo.map(p => carteObjet(O(p[0]))).join('')}</div></div>
      <div class="bq-ray"><h4>Séries <small>complète-les pour un objet unique</small></h4><div class="bq-series">${SKIN_SERIES.map(x => { const n = x.l.filter(aMoi).length, fini = aMoi(x.don); return `<button type="button" class="bq-serie${fini ? ' finie' : ''}" data-serie="${x.id}" data-r="${O(x.don).r}"><span class="bq-se-t"><b>${esc(x.n)}</b><small>${fini ? 'Complète' : n === x.l.length ? 'Récompense à récupérer' : `${n} sur ${x.l.length}`}</small></span><span class="bq-se-l">${x.l.map(i => `<span class="${aMoi(i) ? 'a' : ''}">${APERCU(O(i))}</span>`).join('')}<i>${Kit.icone('droite', 15)}</i><span class="don${fini ? ' a' : ''}">${APERCU(O(x.don))}</span></span></button>`; }).join('')}</div></div>`;
  }
  function grille() {
    const gr = q('.bq-grille'); q('.bq-mot').textContent = cat === 'jour' ? '' : nomCat[cat][4] + '.'; gr.className = `bq-grille${cat === 'jour' ? ' bq-colonne' : cat === 'ban' ? ' deux' : ''}`;
    if (cat === 'jour') gr.innerHTML = grilleJour();
    else { let h = parCat(cat).filter(s => s.id !== 'rang').map(carteObjet).join('');
      if (cat === 'cadre') { const d = typeof meD !== 'undefined' && meD; if (d) h += '<h4 class="bq-inter">Cadres de rang <small>ils se gagnent avec les niveaux</small></h4>' + TIERS.map((T, k) => { const lock = k > d.top, sec = lock && k >= 9; return `<button type="button" class="bq-it bq-itc${lock ? ' ferme' : ''}" data-k="${k}"><span class="bq-vue">${sec ? Kit.icone('cadenas', 26) : avHTML(d.name, { lv: lock ? d.tiers[k].lv : d.cos.lv, fr: k, ti: k, av: d.cos.av }, 62)}</span><b>${sec ? 'Secret' : esc(joli(T.n))}</b><small>${lock ? (sec ? '???' : `${Kit.icone('cadenas', 12)} Niveau ${d.tiers[k].lv}`) : d.cos.fr === k && !d.cos.cb ? 'Porté' : 'À toi'}</small></button>`; }).join(''); }
      gr.innerHTML = h; }
    marque();
  }
  async function cadeauJour(b) { b.disabled = true; const r = await dem('bout-jour'); if (r.error) return czToast(r.error); son('gain_moyen', { v: .7 }); if (!Kit.calme()) Kit.pieces(q('.bq-jour'), q('.bq-solde'), 12); }
  function boutons() {
    const ok = q('.bq-ok'), es = q('.bq-essayer'), s = Skins.PAR_ID[sel]; es.innerHTML = essai ? 'Revenir à la vitrine' : `${Kit.icone('lecture', 18)}Essayer`; es.classList.toggle('hidden', !s || ['cadre', 'ban', 'entree', 'effet'].includes(s.c) || leger() && !['dos', 'jetons', 'faces', 'feutre'].includes(s.c)); q('.bq-offrir').classList.toggle('hidden', !s || !s.p || !!essai || !Skins.enVente(s)); es.disabled = !!s && cache(s); let h = '', d = false, cl = 'gold';
    if (cadreSel >= 0) { const m = typeof meD !== 'undefined' && meD, lock = m && cadreSel > m.top, on = m && m.cos.fr === cadreSel && !m.cos.cb; h = lock ? 'Pas encore débloqué' : on ? `${Kit.icone('coche', 18)}Porté` : 'Porter ce cadre'; d = !m || lock || on; }
    else if (s) { const v = verrou(s); if (aMoi(s.id)) { if (porteOn(s.id)) { h = `${Kit.icone('coche', 18)}Équipé`; d = true; } else h = 'Équiper'; } else if (v) { h = `${Kit.icone('cadenas', 17)}${v.t === 'Badge' ? 'Badge requis' : v.t === 'Limité' ? 'Pas en vente aujourd\'hui' : v.t.startsWith('Série') ? v.t : v.t + ' requis'}`; d = true; } else if (!s.p) h = 'Récupérer'; else if (E().g < Skins.prix(s)) { h = `Il manque ${Skins.prix(s) - E().g} ${gem(18)}`; d = true; } else h = `Débloquer ${Skins.prix(s)} ${gem(18)}`; }
    if (deb) { h = deb === 2 ? `${Kit.icone('coche', 18)}Équipé` : 'Équiper'; d = deb === 2; }
    ok.innerHTML = h; ok.disabled = d || (occupe && !deb); ok.classList.toggle('fait', d && /coche/.test(h));
  }
  function collection() { // progression par rareté
    const L = SKINS.filter(s => !(s.p === 0 && !s.niv && !s.bad && !s.ser)), n = L.filter(s => aMoi(s.id)).length; q('.bq-coll').innerHTML = `<h4>Ta collection <small>${n} sur ${L.length}</small></h4>${ORDRE.map(r => { const l = L.filter(s => s.r === r), m = l.filter(s => aMoi(s.id)).length; return `<div class="bq-pr" data-r="${r}"><span>${RAR[r]}</span><i><em style="transform:scaleX(${l.length ? m / l.length : 0})"></em></i><b>${m}/${l.length}</b></div>`; }).join('')}
      <p class="bq-aide">Les gemmes se gagnent en jouant : 15 par partie finie, 10 de plus si tu finis en positif, 15 si tu finis premier, 25 par badge, 15 par niveau, avec chaque quête et avec le cadeau du jour.</p>`;
  }
  function peint() { const b = q('.bq-solde b'), g = E().g; if (E().tout) b.textContent = 'Tout est à toi'; else if (compteur === null || !ouvert) b.textContent = fmtN(g); else if (compteur !== g) Kit.compte(b, compteur, g, 900); compteur = g; grille(); boutons(); collection(); }

  /* ---------- essai ---------- */
  function lanceEssai() { const s = Skins.PAR_ID[sel]; if (!s || occupe || cache(s)) return; quitteScene(); if (V) V.v.marche(false); oteVitrine(); Skins.essaie({ [s.c]: s.id }); el.classList.add('essaie'); son('ouvre', { v: .6 }); essai = true; boutons(); requestAnimationFrame(() => { if (essai !== true) return; try { essai = ESSAI[s.c](scene, s.id); } catch (e) { console.error(e); finEssai(); } }); }
  function finEssai(muet) { if (!essai) return; const x = essai; essai = null; if (x !== true) try { x.stop(); } catch (e) { console.error(e); } Skins.essaie(null); el.classList.remove('essaie'); if (!muet) { son('ferme', { v: .5 }); boutons(); montreScene(); } }

  /* ---------- débloquer, équiper ---------- */
  const dem = (ev, id) => new Promise(ok => { let f = false; const fin = r => { if (!f) { f = true; ok(r || { error: 'Pas de réponse du serveur, réessaie.' }); } }; socket.emit(ev, { id }, fin); setTimeout(fin, 6000); });
  let deb = 0; // coffret en train de s'ouvrir : 1 ; 2 = « Équiper » déjà touché, on équipe dès que l'objet est sorti (l'appui n'est plus perdu)
  async function agit() {
    if (deb === 1) { deb = 2; son('jeton_pose', { v: .8 }); return boutons(); }
    if (occupe) return; if (cadreSel >= 0) { if (S.skins.cadre !== 'rang') await dem('bout-equiper', 'rang'); socket.emit('me-cos', { fr: cadreSel, ti: meD.cos.ti }); return son('bascule', { v: .7 }); }
    const s = Skins.PAR_ID[sel]; if (!s) return;
    if (aMoi(s.id)) { occupe = true; boutons(); const r = await dem('bout-equiper', s.id); occupe = false; if (r.error) czToast(r.error); else son('jeton_pose', { v: .8 }); return peint(); }
    occupe = true; boutons(); const r = await dem('bout-acheter', s.id); if (r.error) { occupe = false; son('refus', { v: .5 }); czToast(r.error); return peint(); }
    finEssai(true); deb = 1; boutons(); try { await deballe(s); } catch (e) { console.error(e); el.classList.remove('deballe', 'eclair'); montreScene(); } const veut = deb === 2; deb = 0; if (veut) { const e = await dem('bout-equiper', s.id); if (e.error) czToast(e.error); } occupe = false; peint(); if (!porteOn(s.id)) q('.bq-ok').classList.add('appel'); setTimeout(() => q('.bq-ok').classList.remove('appel'), 2600);
  }
  async function deballe(s) { // le coffret
    const fort = { classique: 'gain_petit', rare: 'gain_moyen', epique: 'gain_moyen', legendaire: 'gain_gros', secret: 'gain_gros' }[s.r]; el.classList.add('deballe'); el.dataset.r = s.r; titre(s.n, s.d, s.r); q('.bq-titre').classList.remove('vu');
    const v = Kit.calme() ? null : vitrine3D(); if (!v) { son(fort, { v: .7 }); montreScene(); q('.bq-titre').classList.add('vu'); el.classList.remove('deballe'); return; }
    quitteScene(); v.marche(true); const dansVitrine = !PLEIN.includes(s.c); await v.montre(dansVitrine ? s.c : '', s.id).catch(() => {}); son('whoosh_grave', { v: .6 }); son('gobelet_pose', { v: .5, delai: .75 }); son('bascule', { v: .7, delai: 1.3 }); son('whoosh_leger', { v: .5, delai: 1.4, vitesse: .7 }); son(fort, { v: .85, delai: 1.75 });
    await v.coffret(s.r); q('.bq-titre').classList.add('vu'); if (dansVitrine) { await attends(1500); el.classList.remove('deballe'); return; }
    el.classList.add('eclair'); await attends(420); montreScene(); el.classList.remove('eclair', 'deballe'); await attends(700);
  }

  /* ---------- ouverture ---------- */
  function ouvre(c, id) { if (!el) batit(); if (ouvert) return choisitCat(c || cat, id); ouvert = true; compteur = null; el.classList.remove('hidden'); document.body.classList.add('bq-ouverte'); requestAnimationFrame(() => el.classList.add('la')); son('ouvre', { v: .7 }); socket.emit('bout-get'); peint(); choisitCat(c || 'jour', id); }
  function ferme() { if (occupe) return; ouvert = false; finEssai(true); quitteScene(); oteVitrine(); el.classList.remove('la'); document.body.classList.remove('bq-ouverte'); son('ferme', { v: .6 }); setTimeout(() => { if (!ouvert) el.classList.add('hidden'); }, 320); }
  Bus.sur('vue', () => { if (ouvert) ferme(); });
  setInterval(() => { if (ouvert && cat === 'jour' && !occupe && !document.hidden) { const v = E().v; if (v && Date.now() - recu > v.fin) socket.emit('bout-get'); else grille(); } }, 30000);
  // un cadeau d'ami : le coffret s'ouvre sur l'objet
  async function cadeau(s) { if (!ouvert || occupe) return; occupe = true; boutons(); finEssai(true); try { await deballe(s); } catch (e) { console.error(e); el.classList.remove('deballe', 'eclair'); montreScene(); } occupe = false; peint(); }
  return { ouvre, ferme, choisit, choisitCat, cadeau, get ouvert() { return ouvert; }, _: { get V() { return V && V.v; }, vitrine, deballe, lanceEssai, finEssai, get el() { return el; } } };
})();
