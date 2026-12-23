'use strict';
/* =====================================================================
   DU-ARENE.JS — la scène 3D des duels (moteur : piece3d.js). Chargé par du.js.
   Une pierre volcanique, une feuille froissée, des ciseaux d'acier et la grande pièce, sur un sol noir
   d'où tout émerge comme d'une eau sombre. À gauche la lumière est ambre, à droite elle est bleue.
   DuArene.monte(canvas, { son(nom, opts), moment(nom) }) → { charge, mets(etat), go, stop, fige(t) }
     etat = { mode:'vitrine', jeu } ou { mode:'duel', jeu, phase, t0 (performance.now du début de phase), pret:[0|1,0|1], choix:[a,b], g, avant (dernière face), fini }
   Toute la mise en scène est une fonction du temps : deux téléphones voient exactement la même chose.
   Chaque collision est écrite pour « le premier objet à gauche » puis retournée si besoin.
   ===================================================================== */
const DuArene = (() => {
  const { place, tourne, suite } = Rendu3D, PI = Math.PI, ECH = .54, NU = 33, NV = 22, NF = NU * NV * 2, borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), doux = t => { t = borne(t); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k, sort = t => 1 - Math.pow(1 - borne(t), 3), entre = t => borne(t) ** 2.6;
  const T = { rev: 1.5, elan: 2.0, charge: 2.24, choc: 2.6 }; // secondes depuis le début de la révélation
  const AMBRE = [1, .52, .20], BLEU = [.30, .58, 1];
  const DECOR = {
    lampes: [[-68, 26, .34, 1.0, 1, .47, .17, 4.6], [68, 26, .34, 1.0, .26, .53, 1, 5.2], [-8, 66, .62, .34, 1, .96, .90, 1.75], [-142, 30, .32, .70, 1, .52, .22, 5.2], [142, 30, .32, .70, .30, .58, 1, 5.6], [10, 16, .40, .16, 1, .97, .93, .60]],
    haut: [.020, .021, .027], bas: [.004, .004, .005], expo: .96, cle: [-.12, -.30, .94], sol: 1, anneau: 2.15, poli: .26, attenue: .55,
    brume1: [-.36, .06, 3.6, 4.6], teinte1: [.062, .026, .010], brume2: [.36, .06, 3.6, 4.6], teinte2: [.010, .025, .058]
  };
  let donnees = null;
  const charge1 = () => donnees || (donnees = fetch('/img/du/objets.bin').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => { const n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = {}; for (const k in h) o[k] = Object.assign({ d: new (window[h[k].t + 'Array'])(b, 4 + n + h[k].o, h[k].n) }, h[k]); return o; }).catch(e => { donnees = null; throw e; }));
  const flot = (d, e) => { const f = new Float32Array(d.length), k = e / 32767; for (let i = 0; i < f.length; i++) f[i] = d[i] * k; return f; };

  /* ---------- Maillages ---------- */
  const octa = (u, v) => { const z = 1 - Math.abs(u) - Math.abs(v), t = Math.max(-z, 0), x = u + (u >= 0 ? -t : t), y = v + (v >= 0 ? -t : t), l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
  function boule(R, n, ray) { const p = new Float32Array(n * n * 3), no = new Float32Array(n * n * 3), ix = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = octa(i / (n - 1) * 2 - 1, j / (n - 1) * 2 - 1), k = j * n + i, r = ray(k); for (let a = 0; a < 3; a++) { p[k * 3 + a] = d[a] * r; no[k * 3 + a] = d[a]; } if (i < n - 1 && j < n - 1) ix.push(k, k + 1, k + n + 1, k, k + n + 1, k + n); } return R.maille({ p, n: no, i: new Uint16Array(ix) }); }
  function ciseau(R, o) { const n = o.cP.n / 3, N = new Float32Array(n * 3), u = new Float32Array(n * 4), P = flot(o.cP.d, o.cP.e); for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) N[i * 3 + a] = o.cN.d[i * 4 + a] / 127; const m = o.cA.d[i * 2 + 1]; u[i * 4 + 2] = o.cA.d[i * 2] / 255; u[i * 4 + 3] = m < 40 ? 0 : m < 120 ? .53 : 1; } return R.maille({ p: P, n: N, u, i: o.cI.d }); }
  // la feuille : deux moitiés de grille qui partagent (ou non) la ligne du milieu
  function papier(R, o) {
    const u = new Float32Array(NF * 4), ix = [], H = 2 * NV - 1, id = (h, i, j) => h * NU * NV + j * NU + i; for (let h = 0; h < 2; h++) for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const k = id(h, i, j); u[k * 4] = i / (NU - 1); u[k * 4 + 1] = (j + h * (NV - 1)) / (H - 1); u[k * 4 + 2] = 1; if (i < NU - 1 && j < NV - 1) ix.push(k, k + 1, k + NU + 1, k, k + NU + 1, k + NU); }
    const rep = flot(o.repos.d, o.repos.e), films = { drap: { d: flot(o.drap.d, o.drap.e), k: o.drap.k }, coupe: { d: flot(o.coupe.d, o.coupe.e), k: o.coupe.k } }, feuilles = [0, 1].map(() => ({ m: R.maille({ p: rep, u, i: new Uint16Array(ix) }, true), p: new Float32Array(NF * 3), n: new Float32Array(NF * 3), t: new Float32Array(NF * 3) }));
    const image = (f, s, x) => { const a = borne(s) * (f.k - 1), i = Math.min(f.k - 2, Math.floor(a)), w = a - i, A = i * NF * 3, B = A + NF * 3, Z = Math.max(0, i - 1) * NF * 3, C = Math.min(f.k - 1, i + 2) * NF * 3, w2 = w * w, w3 = w2 * w, d = f.d; for (let q = 0; q < NF * 3; q++) { const y1 = d[A + q], y2 = d[B + q], m1 = (y2 - d[Z + q]) * .5, m2 = (d[C + q] - y1) * .5; x[q] = (2 * w3 - 3 * w2 + 1) * y1 + (w3 - 2 * w2 + w) * m1 + (3 * w2 - 2 * w3) * y2 + (w3 - w2) * m2; } };
    function normales(f, coupe) { // coupe : 0 = d'un seul tenant … 1 = coupée sur toute la largeur
      const { p, n, t } = f; for (let h = 0; h < 2; h++) for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
        const k = id(h, i, j) * 3, a = id(h, Math.max(0, i - 1), j) * 3, b = id(h, Math.min(NU - 1, i + 1), j) * 3; let c = id(h, i, Math.max(0, j - 1)) * 3, d = id(h, i, Math.min(NV - 1, j + 1)) * 3; if (i / (NU - 1) >= coupe) { if (!h && j === NV - 1) d = id(1, i, 1) * 3; if (h && !j) c = id(0, i, NV - 2) * 3; }
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1, m = Math.hypot(ux, uy, uz) || 1; n[k] = x / l; n[k + 1] = y / l; n[k + 2] = z / l; t[k] = ux / m; t[k + 1] = uy / m; t[k + 2] = uz / m;
      }
      f.m.change({ p, n, t });
    }
    return { rep, films, feuilles, image, normales };
  }

  /* ---------- Outils de mise en scène ---------- */
  const mat = o => suite(place(o.p[0], o.p[1], o.p[2]), tourne(1, 0, 0, o.a[3] || 0), tourne(0, 0, 1, o.a[0]), tourne(0, 1, 0, o.a[1]), tourne(1, 0, 0, o.a[2]), place(0, 0, 0, o.e == null ? ECH : o.e));
  const melO = (a, b, k) => ({ p: a.p.map((x, i) => mix(x, b.p[i], k)), a: [0, 1, 2, 3].map(i => mix(a.a[i] || 0, b.a[i] || 0, k)), e: mix(a.e == null ? ECH : a.e, b.e == null ? ECH : b.e, k), o: mix(a.o || 0, b.o || 0, k) });
  const pt = (M, x, y, z) => [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]];
  const G = 7.5; function chute(z0, v, s, zf, reb = .32) { let z = z0, t = s; for (let n = 0; n < 4; n++) { const d = Math.sqrt(Math.max(0, v * v + 2 * G * (z - zf))), ti = (v + d) / G; if (t < ti) return { z: z + v * t - .5 * G * t * t, n, repos: 0 }; t -= ti; z = zf; v = d * reb; if (v < .25) break; } return { z: zf, n: 4, repos: t }; }
  const sol0 = (z0, v, zf) => (v + Math.sqrt(Math.max(0, v * v + 2 * G * (z0 - zf)))) / G; // instant du premier contact avec le sol
  const hasard = g => () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
  // gerbe : particules dont la trajectoire est connue d'avance
  function gerbe(g, n, o) { const r = hasard(g), l = []; for (let i = 0; i < n; i++) { const a = r() * 6.283, h = mix(o.h0 == null ? -.6 : o.h0, o.h1 == null ? 1 : o.h1, r()), c = Math.sqrt(1 - Math.min(1, h * h)), v = o.v * (.25 + .75 * r() * r()) * (1 + (r() < .1 ? .8 : 0)); l.push({ p: [(r() - .5) * o.t, (r() - .5) * o.t, (r() - .5) * o.t], v: [Math.cos(a) * c * v + (o.dx || 0) * v, Math.sin(a) * c * v * .7, h * v + (o.dz || 0)], r: o.r * (.4 + 1.2 * r()), vie: o.vie * (.45 + .8 * r()), c: o.c[Math.floor(r() * o.c.length)], q: r() }); } return Object.assign(l, { o }); }
  function jette(L, c, s, out, mir) { // s = temps écoulé ; ajoute les traits visibles
    const o = L.o; if (s <= 0) return; for (const g of L) { if (s > g.vie) continue; const P = q => { const e = (1 - Math.exp(-o.f * q)) / o.f; let z = c[2] + g.p[2] + g.v[2] * e - .5 * o.g * q * q; if (z < .01) z = .01 + Math.abs(z - .01) * .25; return [(c[0] + g.p[0] + g.v[0] * e) * mir, c[1] + g.p[1] + g.v[1] * e, z]; }; const a = P(Math.max(0, s - o.tr)), b = P(s), k = s / g.vie, l = o.sombre ? Math.sin(PI * Math.sqrt(k)) * o.al : (1 - k * k) * o.al; out.push([...a, ...b, g.r * (o.gonfle ? 1 + o.gonfle * k : 1 - .5 * k), g.c[0] * l, g.c[1] * l, g.c[2] * l, o.sombre ? l : 0]); }
  }
  const BRAISE = [[1, .82, .50], [1, .58, .22], [1, .93, .78]], FER = [[1, .90, .66], [1, .72, .34], [1, 1, .92]], POUS = [[.10, .088, .078], [.070, .064, .060], [.13, .115, .10]], FIBRE = [[.62, .58, .52], [.8, .77, .70]];
  const F = { eclat: gerbe(5, 90, { v: 3.4, t: .5, r: .013, vie: .75, f: 3.2, g: 1.5, tr: .035, al: 1.1, c: BRAISE }), etin: gerbe(9, 130, { v: 6.4, t: .06, r: .0125, vie: .85, f: 1.9, g: 6, tr: .030, al: 1.5, c: FER, h0: -.3 }), pous: gerbe(12, 34, { v: 1.7, t: .35, r: .16, vie: 1.5, f: 3.6, g: -.10, tr: .001, al: .20, c: POUS, sombre: 1, gonfle: 2.4, h0: -.15, h1: .5 }), sol: gerbe(15, 46, { v: 3.0, t: .3, r: .15, vie: 1.7, f: 3.4, g: -.12, tr: .001, al: .17, c: POUS, sombre: 1, gonfle: 2.6, h0: 0, h1: .22 }), gravier: gerbe(18, 60, { v: 3.6, t: .3, r: .014, vie: 1.1, f: 1.1, g: 7, tr: .012, al: 1, c: [[.16, .14, .125], [.10, .09, .085]], sombre: 1, h0: .1 }), fibre: gerbe(22, 46, { v: 1.5, t: .5, r: .0075, vie: 1.6, f: 2.4, g: .9, tr: .010, al: .9, c: FIBRE }) };

  function monte(cv, o = {}) {
    if (cv.dataset.perdue) cv = toileNeuve(cv); const R = Rendu3D.possible() ? Rendu3D.cree(cv, DECOR) : null; if (!R) return null;
    let m = null, pap = null, tx = null, on = false, raf = 0, der = 0, lent = 16, nb = 0, E = { mode: 'vitrine', jeu: 'pfc' }, tE = 0, choixVu = [0, 0], ondes = [], camA = null, passe = null, sombre = 0, pf = null, jeuVu = null, tJeu = 0, faceA = 0, lacA = 0;
    const charge = Promise.all([charge1(), R.image('/img/du/t-pierre.webp'), R.image('/img/du/t-feuille.webp'), Piece3D.textures(R)]).then(([d, a, b, c]) => { tx = [a, b, c]; m = { pierre: boule(R, d.pierre.g, k => d.pierre.d[k] / 65535 * d.pierre.e), orbe: boule(R, 40, () => 1), cis: ciseau(R, d), piece: Piece3D.maille(R) }; pap = papier(R, d); });

    /* ----- les objets ; mir = −1 : scène retournée ----- */
    const MIR = suite(new Float32Array([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])), mr = (M, mir) => mir < 0 ? suite(MIR, M) : M;
    const oPierre = (x, mir = 1, l = 0) => { const M = mr(mat(x), mir); return { l: [{ m: m.pierre, type: 1, tex: [tx[0]], M, lueur: l, lod: .4 }], s: { c: [M[12], M[13], M[14]], r: .95 * (x.e == null ? ECH : x.e) } }; };
    const RY = tourne(0, 1, 0, PI), oCis = (x, mir = 1) => { const B = suite(mat(x)), a = x.o == null ? .4 : x.o; const c = mr(B, mir); return { l: [suite(B, tourne(0, 0, 1, a / 2)), suite(B, tourne(0, 0, 1, -a / 2), RY)].map(M => ({ m: m.cis, type: 3, M: mr(M, mir) })), s: { c: [c[12], c[13], c[14]], r: .42, f: .7 } }; };
    const oOrbe = (x, y, z, e, dis) => ({ l: [{ m: m.orbe, type: 4, M: suite(place(x, y, z), tourne(0, 0, 1, x * 2), place(0, 0, 0, e)), lueur: dis || 0 }], s: { c: [x, y, z], r: e, f: 1 - (dis || 0) } });
    // feuille : i = 0 ou 1 (deux exemplaires au plus) ; film et avancement, ou au repos avec une légère ondulation
    function oFeuille(x, i, mir = 1, film = null, s = 0, dep = null, chute_ = 0) {
      const f = pap.feuilles[i], M = mat(Object.assign({ e: 1 }, x)); if (!passe || passe.sous === 0) {
        if (film) { pap.image(pap.films[film], s, f.p); if (dep) for (let k = 0; k < NF; k++) { const q = pt(dep.M, pap.rep[k * 3], pap.rep[k * 3 + 1], pap.rep[k * 3 + 2]); for (let a = 0; a < 3; a++) f.p[k * 3 + a] = mix(q[a] - x.p[a], f.p[k * 3 + a], dep.k); } if (chute_ > 0) for (let k = 0; k < NF; k++) { const bas = k >= NU * NV ? 0 : 1; f.p[k * 3 + 2] -= (1.2 + bas * .5) * chute_ + 1.6 * chute_ * chute_ * (.8 + .4 * bas); f.p[k * 3] += (bas ? -.25 : .35) * chute_; } }
        else for (let k = 0; k < NF; k++) { const a = pap.rep[k * 3], c = pap.rep[k * 3 + 2]; f.p[k * 3] = a; f.p[k * 3 + 1] = pap.rep[k * 3 + 1] + .030 * Math.sin(c * 3 + tE * 1.6 + i * 2) * (.4 + a * a) + .10 * a * a; f.p[k * 3 + 2] = c; }
        pap.normales(f, film === 'coupe' ? borne((s * .965 + .085 - .10) / .42) : 0);
      }
      const N = mr(M, mir); return { l: [{ m: f.m, type: 2, tex: [tx[1]], M: N }], s: { c: [N[12], N[13], N[14]], r: film === 'drap' ? .62 : .72, n: film ? null : [N[4], N[5], N[6]], f: .9 } };
    }
    /* ----- pose de repos de chaque objet, du côté c (−1 gauche, 1 droite) ----- */
    const base = (k, c, t, x = 1.0, z = 1.26) => { const f = .045 * Math.sin(t * 1.5 + c * 1.3 + k); return k === 0 ? { p: [c * x, 0, z + f], a: [t * .28 + c, .25, .3] } : k === 1 ? { p: [c * x, 0, z + f], a: [c * .40 + .07 * Math.sin(t * .8), .10 * c + .04 * Math.sin(t * 1.1), .06], e: 1 } : { p: [c * x, 0, z - .02 + f], a: [c * -.42 + .10 * Math.sin(t * .7), c * -.24, PI / 2], o: .46 + .06 * Math.sin(t * 1.9) }; };
    const objet = (k, x, i, mir) => k === 0 ? oPierre(x, mir) : k === 1 ? oFeuille(x, i, mir) : oCis(x, mir);

    /* ----- les collisions : premier objet à gauche ; s = temps ralenti depuis le choc, w = élan 0…1 ----- */
    const C = {
      // la pierre tombe sur les ciseaux, qui se brisent
      '0-2'(t, w, s, mir, out, fx) {
        const el = doux((fx.r - T.elan) / .24), p0 = melO(base(0, -1, t), { p: [-1.12, .1, 1.95], a: [t * .28 - 1.5, .5, .5] }, el), c0 = melO(base(2, 1, t), { p: [1.12, 0, 1.02], a: [.25, -1.05, PI / 2], o: .7 }, el), kp = { p: [-.20, -.06, 1.62], a: [t * .28 + .1, 1.0, .9] }, kc = { p: [.16, 0, 1.0], a: [.15, -1.30, PI / 2], o: .22 }, zp = chute(1.62, -2.4, s, .50, .16), ip = sol0(1.62, -2.4, .50);
        if (s <= 0) { out.push(oPierre(melO(p0, kp, w), mir), oCis(melO(c0, kc, w), mir)); return; }
        const av = Math.min(s, ip + .5); out.push(oPierre({ p: [-.20 + .16 * Math.min(1, s / .5), -.06, zp.z], a: [t * .02 + 1.0 + av * .5, 1.0 + av * .9, .9 + av * .6] }, mir));
        [[1, 1.25, .35, 1.5, 3.4], [-1, -.95, -.75, 1.0, -4.2]].forEach(([d, vx, vy, vz, w1], i) => { const z = chute(.98, vz, s, .045, .30), ti = sol0(.98, vz, .045), a = borne(s / ti), g = Math.min(s, ti + .22), M = suite(place(.16 + vx * g * (1 - .18 * g), vy * g, z.z), tourne(0, 0, 1, .3 + w1 * g * .55), tourne(1, 0, 0, mix(PI / 2, d > 0 ? 0 : PI * 2, doux(a))), tourne(0, 0, 1, 1.3 + d * .11), place(0, 0, 0, ECH), d > 0 ? place(0, 0, 0) : RY), N = mr(M, mir); out.push({ l: [{ m: m.cis, type: 3, M: N }], s: { c: [N[12], N[13], N[14]], r: .30, f: .6 } }); });
        jette(F.etin, [.1, -.1, 1.12], s, fx, mir); jette(F.gravier, [.0, -.1, 1.1], s, fx, mir); jette(F.sol, [-.1, -.1, .08], s - ip, fx, mir); jette(F.gravier, [-.1, -.1, .1], s - ip, fx, mir); fx.onde = s > ip ? s - ip : 0; fx.coup = s > ip ? Math.exp(-(s - ip) * 9) : Math.exp(-s * 12) * .6;
      },
      // les ciseaux fendent la feuille
      '2-1'(t, w, s, mir, out, fx) {
        const el = doux((fx.r - T.elan) / .24), c0 = melO(base(2, -1, t), { p: [-1.42, -.05, 1.24], a: [0, 1.5, PI / 2, .95], o: .95 }, el), f0 = melO(base(1, 1, t), { p: [.95, 0, 1.28], a: [.12, 0, 0], e: 1 }, el), X = .24;
        if (s <= 0) { out.push(oFeuille(melO(f0, { p: [X, 0, 1.28], a: [0, 0, 0], e: 1 }, w), 0, mir), oCis(melO(c0, { p: [X - 1.24, -.05, 1.27], a: [0, PI / 2, PI / 2, .95], o: .80 }, w), mir)); return; }
        const f = borne(s / .46), fin = Math.max(0, s - .46), lev = doux((fin - .30) / .60), snip = .16 + .52 * Math.abs(Math.cos(f * PI * 2.5)) * (1 - lev); out.push(oFeuille({ p: [X, 0, 1.28], a: [0, 0, 0] }, 0, mir, 'coupe', s / .965, null, Math.max(0, s - .80)));
        out.push(oCis(melO({ p: [X - 1.24 + 1.10 * f, -.05, 1.27], a: [0, PI / 2, PI / 2, .95], o: snip }, { p: [.02, -.55, 1.24], a: [-.20 + .12 * fin, .10, PI / 2, 0], o: .42 }, lev), mir)); jette(F.fibre, [X - .6 + 1.2 * f * .5, -.05, 1.27], s, fx, mir); jette(F.fibre, [X + .35, -.05, 1.27], s - .3, fx, mir); fx.onde = Math.max(0, s - 1.35); fx.coup = Math.exp(-s * 14) * .25;
      },
      // la feuille avale la pierre
      '0-1'(t, w, s, mir, out, fx) {
        const el = doux((fx.r - T.elan) / .24), p0 = melO(base(0, -1, t), { p: [-.92, 0, 1.24], a: [t * .28 * .5, .12, .15] }, el), f0 = melO(base(1, 1, t), { p: [1.18, -.55, 1.30], a: [.95, 0, 0], e: 1 }, el), centre = [0, 0, 1.24], k = w; 
        if (s <= 0) { out.push(oPierre(melO(p0, { p: centre, a: [0, 0, 0] }, k), mir)); out.push(oFeuille({ p: centre, a: [0, 0, 0] }, 0, mir, 'drap', 0, { M: mat(f0), k: Math.pow(k, .8) })); return; }
        const q = s / .53, tb = Math.max(0, s - .62), z = chute(1.24, 0, tb, .56, .20), r = Math.min(tb, .62), P = { p: [.05 * r, 0, z.z], a: [-.35 * r, .55 * r, .25 * r] }; out.push(oPierre(Object.assign({ e: ECH * mix(1, .86, doux(q)) }, P), mir), oFeuille(P, 0, mir, 'drap', q));
        jette(F.fibre, [0, -.3, 1.24], s, fx, mir); const ip = .62 + sol0(1.24, 0, .56); fx.onde = s > ip ? s - ip : 0; fx.coup = s > ip ? Math.exp(-(s - ip) * 10) * .5 : Math.exp(-s * 12) * .3;
      }
    };
    // même choix : ils se heurtent et reculent
    function nul(k, t, w, s, out, fx) {
      const el = doux((fx.r - T.elan) / .24), d = [.50, .10, .20][k], rec = s > 0 ? mix(d, 1.0, 1 - Math.exp(-s * 5.5) * Math.cos(s * 5)) : 0;
      [-1, 1].forEach((c, i) => {
        const b = base(k, c, t), av = melO(b, { p: [c * 1.32, 0, 1.30], a: k === 2 ? [c * -.15, c * -.75, PI / 2] : k === 1 ? [c * 1.15, 0, 0] : [b.a[0] + c * .5, .3, .4], e: k === 1 ? 1 : ECH, o: .75 }, el), K = { p: [c * d, k === 1 ? c * -.06 : 0, 1.28], a: k === 2 ? [c * -.1, c * -.95, PI / 2] : k === 1 ? [c * 1.25, c * -.12, 0] : [b.a[0] + c * 1.2, .5, .3], e: k === 1 ? 1 : ECH, o: .30 };
        if (s <= 0) return out.push(objet(k, melO(av, K, w), i, 1)); const z = melO(K, b, doux(s / 1.1)); z.p = [c * rec, z.p[1], z.p[2] + .10 * Math.sin(Math.min(1, s / .9) * PI)]; z.a = z.a.slice(); z.a[1] += c * -.9 * Math.exp(-s * 3.2) * Math.sin(s * 7) * (k === 1 ? .5 : 1); z.a[0] += k === 0 ? c * -2.2 * Math.exp(-s * 2.2) * (1 - Math.exp(-s * 6)) : 0; out.push(objet(k, z, i, 1));
      });
      if (k === 0) { jette(F.pous, [0, -.1, 1.28], s, fx, 1); jette(F.gravier, [0, -.1, 1.28], s, fx, 1); } else if (k === 2) jette(F.etin, [0, -.1, 1.5], s, fx, 1); else jette(F.fibre, [0, -.1, 1.28], s, fx, 1); fx.coup = Math.exp(-s * 11) * [.8, .15, .45][k];
    }
    // ralenti : le temps se dilate juste après le choc
    const ralenti = u => { if (u <= 0) return 0; const x = borne((u - .50) / .45), w = .45 * (x * x * x - x * x * x * x / 2); return .30 * u + .70 * (u <= .50 ? 0 : u < .95 ? w : .225 + (u - .95)); };

    /* ----- composition d'une image ----- */
    const sortDuSol = (k, r = .7) => mix(-r, 0, sort(k)); // décalage vertical d'un objet qui émerge (k 0…1)
    const rangee = (t, dep, l, pars, out) => [[0, -1.22, .15, 1.10], [2, 0, .55, 1.26], [1, 1.22, .15, 1.10]].forEach(([k, x, y, z], i) => { const e = sort((t - dep - i * .09) / .95), b = base(k, k === 2 ? .001 : Math.sign(x), t + i, 1, z); b.p[0] = x * l; b.p[1] = y; b.p[2] += sortDuSol(e, 2.1) - 2.3 * doux(pars); if (k === 2) b.a[0] += -.25; if (b.p[2] > -.9) out.push(objet(k, b, 0, 1)); });
    function compose(now) {
      const t = tE, out = [], fx = Object.assign([], { onde: 0, coup: 0 }), rap = cv.clientWidth / Math.max(1, cv.clientHeight); let cam, expo = 1, flou = 1, noirObj = null; const ph = (now - (E.t0 || 0)) / 1000, D = E.mode === 'duel';
      const champ = (l, d) => Math.max(18, 2 * Math.atan(l / d / Math.max(.35, rap)) * 180 / PI);
      if (E.jeu === 'pf') { // ---------- la pièce
        const lance = D && E.phase === 'revele', lib = !lance && !(D && (E.phase === 'fin' || E.manche > 1 && E.phase !== 'entree')); let M, z, haut = 0;
        const debout = q => suite(place(0, 0, 1.18 + .05 * Math.sin(q * 1.4)), tourne(0, 0, 1, q * .85), tourne(1, 0, 0, PI / 2 + .10 * Math.sin(q * .9)), tourne(0, 0, 1, Math.cos(q * .85) < 0 ? PI : 0)) /* vue par la tranche, on la redresse : les deux faces se lisent à l'endroit */;
        if (lance) {
          const cle = E.id + ':' + E.t0; if (!pf || pf.cle !== cle) { const f0 = E.avant == null ? 0 : E.avant; pf = Object.assign(Piece3D.trajet({ de: f0, vers: E.choix[0], tours: 12, haut: 2.15, phi: .20, lacet: .05, lacet0: pf ? .05 : 0, vol: 1.35 }), { cle, pose0: E.avant == null }); }
          const dep = pf.pose0 ? .62 : .30, q = ph - dep; if (q < 0 && pf.pose0) { const k = doux(ph / dep), y = t - ph; M = suite(place(0, 0, mix(1.18, Piece3D.EP / 2, k)), tourne(0, 0, 1, (y * .85 % (2 * PI)) * (1 - k)), tourne(1, 0, 0, (PI / 2) * (1 - k))); z = M[14]; haut = 1 - k; } else { const P = pf.pose(q); M = P.M; z = P.z; flou = P.v > 12 ? 6 : 1; cam = q < pf.vol ? doux(q / .45) : 1 - doux((q - pf.vol - .05) / .9); evt(q, 0, 'lancee', dep); evt(q, pf.vol, 'tombe', dep); if (q > pf.vol) fx.coup = Math.exp(-(q - pf.vol) * 14) * .45, fx.onde = (q - pf.vol) * .8; }
        } else if (lib) { M = debout(t); z = M[14]; haut = 1; } else { M = suite(place(0, 0, Piece3D.EP / 2), tourne(0, 0, 1, .05), E.avant ? tourne(1, 0, 0, PI) : Rendu3D.id()); z = Piece3D.EP / 2; }
        const poseM = lance && flou > 1 ? k => suite(pf.pose(ph - (pf.pose0 ? .62 : .30) + (k - .5) * .011).M) : () => M, entree = jeuVu === 'pf' ? sort((t - tJeu) / .9) : 1, dz = haut ? sortDuSol(entree, 2.2) : 0;
        const c = cam || 0, A = { oeil: [0, -3.7, 6.3], vise: [0, -.28, .1], l: 1.42 * Math.max(1, rap * 1.22) }, B = { oeil: [0, -7.0, 3.3], vise: [0, 0, 1.0], l: 1.75 }, H = { oeil: [0, -6.6, 1.9], vise: [0, 0, D ? 1.12 : mix(1.12, 1.36, borne(rap - .9))], l: D ? 1.62 : 1.9 }, mv = (a, b, k) => ({ oeil: a.oeil.map((x, i) => mix(x, b.oeil[i], k)), vise: a.vise.map((x, i) => mix(x, b.vise[i], k)), l: mix(a.l, b.l, k) }); let q = mv(mv(A, B, c), H, doux(haut)); q.vise[2] += c * (z - .1) * .30; cam = q;
        out.pose = k => { const X = poseM(k); return [{ m: m.piece, type: 0, tex: tx[2], M: dz ? suite(place(0, 0, dz), X) : X }]; }; out.push({ l: [], s: { c: [M[12], M[13], M[14] + dz], r: 1, n: [M[8], M[9], M[10]] } });
      } else if (!D) { // ---------- vitrine : les trois objets
        cam = { oeil: [0, -7.6, 2.05], vise: [0, 0, E.tuile ? 1.02 : mix(1.05, 1.42, borne(rap - .9))], l: E.tuile ? 1.98 : 2.12 }; rangee(t, tJeu, 1, 0, out);
      } else { // ---------- pierre, feuille, ciseaux
        cam = { oeil: [0, -7.4, 1.72], vise: [0, 0, mix(1.14, .90, borne((rap - .85) * 3))], l: 1.86 * Math.max(1, rap * .93) };
        if (E.phase === 'revele' && E.choix) {
          const [a, b] = E.choix, r = ph, batt = r < T.rev ? [0, .5, 1].reduce((s, q) => s + (r > q ? Math.sin(borne((r - q) / .42) * PI) : 0), 0) : 0, dis = borne((r - T.rev) / .42); [[0, 'rev'], [T.rev, 'revele']].forEach(([q, n]) => evt(r, q, n)); const s = ralenti(r - T.choc), w = entre((r - T.charge) / (T.choc - T.charge)); evt(r, T.choc, a === b ? 'nul' + a : (E.g === 0 ? a : b) === 0 ? 'casse' : (E.g === 0 ? a : b) === 1 ? 'enveloppe' : 'coupe');
          if (r >= T.rev) { if (a === b) { fx.r = r; nul(a, t, w, s, out, fx); } else { fx.r = r; const g = E.g === 0 ? a : b, p = g === 1 ? '0-1' : g === 0 ? '0-2' : '2-1', gauche = +p[0]; C[p](t, w, s, a === gauche ? 1 : -1, out, fx); } const gr = sort((r - T.rev + .05) / .35); if (gr < 1) out.forEach(q => q.l.forEach(x => { const c = q.s.c; x.M = suite(place(...c), place(0, 0, 0, .55 + .45 * gr), place(-c[0], -c[1], -c[2]), x.M); })); evt(r, T.choc + (E.g === 0 ? a : b) * 0 + .95, 'verdict'); }
          if (dis < 1) [-1, 1].forEach((c, i) => out.push(oOrbe(c, 0, 1.26 - .24 * batt + .02 * Math.sin(r * 40) * doux((r - 1) / .5), .64, dis ? dis : 0))); if (r > T.rev) [-1, 1].forEach(c => jette(F.eclat, [c, 0, 1.26], r - T.rev, fx, 1));
          const push = doux(r / 1.5) * (1 - doux((r - T.rev) / .5)), pr = doux((r - T.choc + .1) / .25) * (1 - doux((r - T.choc - 1.4) / .8)); cam.l -= .10 * push + .30 * pr; cam.vise[2] -= .05 * pr; expo = 1 + .9 * Math.exp(-Math.abs(r - T.rev - .06) * 13) - .28 * push; flou = r > T.charge && r < T.choc + .05 ? 4 : r > T.choc && r < T.choc + 1.2 ? 2 : 1;
          const fin = (E.duree || 5.2) - r; if (fin < .55) { const k = doux(fin / .5); out.forEach(q => { const d = (1 - k) * -1.7; q.l.forEach(x => { x.M = suite(place(0, 0, d), x.M); }); if (q.s) q.s.c = [q.s.c[0], q.s.c[1], q.s.c[2] + d]; }); }
        } else if (E.phase === 'choix') { const vus_ = [0, 1].filter(i => E.pret && E.pret[i]).map(i => choixVu[i]); rangee(t, (E.t0 || 0) / 1000 + .05, .92, vus_.length ? (now - Math.min(...vus_)) / 520 : 0, out); [-1, 1].forEach((c, i) => { if (E.pret && E.pret[i]) { const k = sort((now - choixVu[i]) / 700); out.push(oOrbe(c, 0, 1.26 + sortDuSol(k, 2.1) + .03 * Math.sin(t * 1.6 + c), .64, 0)); } }); }
        else if (E.phase === 'fin' && E.choix && E.g >= 0) { const k = E.choix[E.g], b = base(k, .001, t, 0, 1.24); b.p[0] = 0; b.p[2] += sortDuSol(sort(ph / .9), 2.1); if (k === 2) b.a[0] = -.3 + .2 * Math.sin(t * .5); out.push(objet(k, b, 0, 1)); cam.l = 1.55; }
        else if (E.phase === 'entree') { [-1, 1].forEach((c, i) => { const k = [0, 1, 2][Math.floor(borne(ph / 1.2, 0, .99) * 0)]; return k; }); }
      }
      const d = Math.hypot(cam.oeil[0] - cam.vise[0], cam.oeil[1] - cam.vise[1], cam.oeil[2] - cam.vise[2]), sw = Math.sin(t * .31) * .16, co = fx.coup || 0; cam = { oeil: [cam.oeil[0] + sw, cam.oeil[1], cam.oeil[2] + .05 * Math.sin(t * .23)], vise: [cam.vise[0] + co * .05 * Math.sin(now * .11), cam.vise[1], cam.vise[2] + co * .07 * Math.sin(now * .13)], champ: champ(cam.l, d), dy: o.dy || 0 };
      return { cam, t, out, fx, expo, flou, noirObj };
    }
    // moments (sons, textes) : déclenchés une fois quand le temps les franchit
    let vus = {}; function evt(t, q, nom, k = '') { if (t < q || t > q + .35) return; const cle = E.t0 + nom + k; if (vus[cle]) return; vus = Object.keys(vus).length > 60 ? {} : vus; vus[cle] = 1; if (o.moment) o.moment(nom, E); }

    function dessine(now) {
      tE = now / 1000; passe = { sous: 0 }; const x = compose(now), l = x.out.flatMap(q => q.l), fl = x.flou, bouge = E.mode === 'duel' && E.jeu === 'pfc' && fl > 1;
      const v = { cam: x.cam, t: x.t, expo: x.expo, ombres: x.out.filter(q => q.s && q.s.c[2] > 0).slice(0, 6).map(q => ({ c: q.s.c, r: q.s.r, n: q.s.n || null, f: q.s.f })), grains: x.fx, onde: x.fx.onde || 0 };
      if (x.out.pose) { v.pose = x.out.pose; v.flou = fl; } else if (bouge) { const pas = [l]; for (let i = 1; i < fl; i++) { passe.sous = i; const t0 = tE; pas.push(compose(now - i * 13 / fl).out.flatMap(q => q.l)); tE = t0; } v.pose = k => pas[Math.min(fl - 1, Math.floor(k * fl))]; v.flou = fl; } else v.objets = l;
      R.rend(v);
    }
    function boucle() {
      if (!on) return; raf = requestAnimationFrame(boucle); if (document.hidden || !m) return; const now = performance.now(), dt = now - der, vif = E.mode === 'duel' && E.phase === 'revele'; if (dt < (vif ? 9 : 30)) return; der = now;
      nb++; if (nb > 8 && dt < 400) { lent = lent * .92 + dt * .08; if (nb % 40 === 0 && lent > (vif ? 27 : 46) && R.finesse_ > .42) { R.finesse(R.finesse_ * .82); lent = vif ? 18 : 33; } } dessine(now);
    }
    return {
      R, charge, get pret() { return !!m && !R.perdu; },
      mets(e) { const n = performance.now(); if (e.mode === 'vitrine' && (E.mode !== 'vitrine' || E.jeu !== e.jeu) || e.mode === 'duel' && (E.mode !== 'duel')) { jeuVu = e.jeu; tJeu = n / 1000; pf = null; } if (e.pret) e.pret.forEach((p, i) => { if (p && !(E.pret && E.pret[i] && E.t0 === e.t0)) choixVu[i] = n; }); if (E.phase !== e.phase || E.t0 !== e.t0) { nb = 0; } E = e; },
      go() { if (on) return; on = true; der = performance.now(); raf = requestAnimationFrame(boucle); }, stop() { on = false; cancelAnimationFrame(raf); },
      fige(e, s) { on = false; const n = 5000; E = Object.assign({ mode: 'duel', jeu: 'pfc', phase: 'revele', t0: n - s * 1000 }, e); jeuVu = null; choixVu = [0, 0]; pf = null; dessine(n); }
    };
  }
  return { monte, T };
})();
