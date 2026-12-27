'use strict';
/* =====================================================================
   GLACE.JS — Icefield, « La traversée » (affichage seulement : le serveur tire les pièges et paie)
   Un lac gelé la nuit : 8 rangées de dalles à franchir vers l'autre rive. Tout est peint dans un seul canevas (#glToile) à partir
   d'images rendues en 3D (public/img/ice/) : dalles, yéti vu de dos, montagnes, rives. L'aurore, l'eau et la neige sont calculées.
   Repère : X = droite, r = rangée (0 = rive de départ, 1..8 = dalles, 9 = rive d'arrivée). Une caméra simple projette tout (fonction P).
   Fonctions appelées ailleurs : updateIce() (app.js, à chaque mise à jour), startIcefieldGame(), cashoutIcefield(), iceColsStep().
   ===================================================================== */
const Glace = (() => {
  const PAS = 8, IMG = '/img/ice/', $id = id => document.getElementById(id);
  const mult = (c, k) => parseFloat((.985 / Math.pow((c - 1) / c, k)).toFixed(2)); // même formule que le serveur
  const fr = (n, d = 2) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }), x_ = m => '×' + (m >= 1000 ? fr(m, 0) : m >= 100 ? fr(m, 0) : m >= 10 ? fr(m, 1) : fr(m));
  const ent = n => Math.floor(n).toLocaleString('fr-FR'), borne = (v, a, b) => v < a ? a : v > b ? b : v, doux = k => k * k * (3 - 2 * k), dors = ms => new Promise(r => setTimeout(r, ms)), hasard = (a, b) => a + Math.random() * (b - a);
  const rm = matchMedia('(prefers-reduced-motion: reduce)'), calme = () => Leger.actif() || rm.matches;
  const son = (n, o) => { if (typeof Sons !== 'undefined') try { Sons.joue(n, o); } catch (e) {} };

  /* ---------- Images ---------- */
  /*ATLAS*/const ATLAS = {L1:{x:0,y:0,w:293,h:116,uw:0.357,uh:0.1413,yh:0.3955},L1f:{x:295,y:0,w:293,h:116,uw:0.357,uh:0.1413,yh:0.3955},S1:{x:590,y:0,w:121,h:116,uw:0.1474,uh:0.1413,yh:0.3967},S1f:{x:713,y:0,w:121,h:116,uw:0.1474,uh:0.1413,yh:0.3967},L0:{x:836,y:0,w:293,h:114,uw:0.357,uh:0.1389,yh:0.3967},L0f:{x:0,y:118,w:293,h:114,uw:0.357,uh:0.1389,yh:0.3967},S0:{x:295,y:118,w:121,h:114,uw:0.1474,uh:0.1389,yh:0.3967},S0f:{x:418,y:118,w:121,h:114,uw:0.1474,uh:0.1389,yh:0.3967},M0:{x:541,y:118,w:188,h:112,uw:0.229,uh:0.1365,yh:0.3979},M0f:{x:731,y:118,w:188,h:112,uw:0.229,uh:0.1365,yh:0.3979},M1:{x:921,y:118,w:188,h:112,uw:0.229,uh:0.1365,yh:0.3967},M1f:{x:0,y:234,w:188,h:112,uw:0.229,uh:0.1365,yh:0.3967},S0t:{x:190,y:234,w:121,h:108,uw:0.1474,uh:0.1316,yh:0.4077},M0t:{x:313,y:234,w:188,h:107,uw:0.229,uh:0.1304,yh:0.4065},L0t:{x:503,y:234,w:293,h:101,uw:0.357,uh:0.1231,yh:0.4138},rive:{f:460.0,hz:75.44},depart:{f:368.0,hz:122.67}};/*FIN*/
  const REF = { H: 2.3, Z: 4.9, D: .61 }, YETI = { cols: 6, l: 300, h: 375, px: .5, py: .836, unites: 3 };
  const im = {}; let charge = null;
  const image = (cle, f) => new Promise(ok => { const i = new Image(); i.onload = () => { im[cle] = i; ok(); }; i.onerror = () => ok(); i.src = IMG + f; });
  const precharge = () => charge || (charge = Promise.all([image('dalles', 'dalles.webp'), image('yeti', 'yeti.webp'), image('monts', 'montagnes.webp'), image('rive', 'rive.webp'), image('depart', 'depart.webp')]).then(() => { sale = true; }));

  /* ---------- État de la scène ---------- */
  let cv, cx, W = 0, H = 0, R = 1, sale = true, raf = 0, t0 = 0, T = 0, visible = true, N = 0, ouvert = false;
  const G = { f: 400, yh: 130, TW: 5 }, HC = 2.55, Z0 = 3.2, DZ = 1.5;         // projection : hauteur de caméra, distance du yéti, écart entre deux rangées
  const cam = { r: 0, but: 0, x: 0, s: 0, sBut: 0, secousse: 0 };       // s = survol (0 = derrière le yéti, 1 = vue d'ensemble)
  const yeti = { r: 0, x: 0, z: 0, img: 0, voile: 1, eau: null, souffle: 0 };
  let rangs = [], glacons = [], eclats = [], gouttes = [], ondes = [], neige = [], etoiles = [], choix = -1;
  const zDe = r => { const a = Z0 + (r - cam.r) * DZ, b = 6.4 + (r - .8) * DZ; return a + (b - a) * cam.s; };
  const hCam = () => HC + 3.65 * cam.s, yHor = () => G.yh - H * .115 * cam.s;
  const P = (X, r, z = 0) => { const d = Math.max(.35, zDe(r)), k = G.f / d; return { x: W / 2 + (X - cam.x * (1 - cam.s)) * k, y: yHor() + (hCam() - z) * k, k, d }; };

  function geometrie() {
    G.yh = Math.round(H * (H < 380 ? .33 : .315)); const z1 = Z0 + DZ; G.f = Math.min(W * .95 * z1 / 3.9, (H * .925 - G.yh) * Z0 / HC); G.TW = Math.min(5.2, W * .95 * z1 / G.f);
  }
  const largeurDalle = () => N === 2 ? (G.TW - .4) / 2 * .92 : (G.TW - jeuEntre() * (N - 1)) / N, jeuEntre = () => N === 2 ? .4 : N <= 4 ? .12 : N <= 6 ? .07 : .045;
  const xDalle = i => (i - (N - 1) / 2) * (largeurDalle() + jeuEntre());
  const echYeti = () => .425 * (N <= 4 ? 1 : N <= 6 ? .88 : N <= 8 ? .74 : .66);
  const typeDalle = () => { const w = largeurDalle(); return w > 1.08 ? 'L' : w > .57 ? 'M' : 'S'; };
  const BASE = { L: 1.30, M: .76, S: .42 };

  function plateau(n) {
    N = n; geometrie(); let g = 7 + n * 13; const al = () => (g = (g * 16807) % 2147483647) / 2147483647;
    rangs = Array.from({ length: PAS }, () => Array.from({ length: n }, () => ({ v: al() * 2 | 0, vt: 0, mir: al() < .5, ph: al() * 6.3, e: 'dalle', t: 0, b: 0, vb: 0 })));
    glacons = Array.from({ length: 34 }, () => { const s = al() < .5 ? -1 : 1, r = al() * 10.4 - .3; return { x: s * (G.TW / 2 + .5 + Math.pow(al(), 1.4) * 6.5), r, e: .35 + al() * .75, t: 'LMS'[al() * 3 | 0], v: al() * 2 | 0, ph: al() * 6.3 }; }).sort((a, b) => b.r - a.r);
    boutons();
  }

  /* ---------- Toile ---------- */
  function mesure() {
    const s = $id('glScene'); if (!s) return; const b = s.getBoundingClientRect(); if (!b.width) return; const r = Math.min(window.devicePixelRatio || 1, 2);
    if (Math.abs(b.width - W) < .5 && Math.abs(b.height - H) < .5 && r === R) return;
    W = b.width; H = b.height; R = r; cv.width = Math.round(W * R); cv.height = Math.round(H * R); geometrie(); ciel.width = 0; fond.eau = false; sale = true;
    const g = () => Math.random(); etoiles = Array.from({ length: Math.round(W * .22) }, () => [g() * W, g(), .35 + g() * .9, g() * 6.3]); neige = Array.from({ length: Math.round(borne(W * .16, 46, 120)) }, () => flocon(true));
    place();
  }
  const flocon = p => { const d = Math.pow(Math.random(), 1.7); return { x: Math.random() * (W + 80) - 40, y: p ? Math.random() * H : -10, d, l: .5 + d * 1.9, v: 16 + d * 74, ph: Math.random() * 6.3 }; };

  /* ---------- Ciel : aurore en rideaux, colonne par colonne, sur une petite toile qu'on agrandit (douce et légère) ---------- */
  const CL = 240, CH = 120, ciel = document.createElement('canvas'), eau = document.createElement('canvas'), eau2 = document.createElement('canvas'); eau.width = eau2.width = CL; eau.height = eau2.height = CH; let cc = null, bandes = null;
  // couleurs d'un rideau, de haut en bas (déjà multipliées par leur transparence), et couleurs du ciel nu
  const degrade = (n, L) => { const d = new Float32Array(n * 3); for (let y = 0; y < n; y++) { const u = (y + .5) / n; let k = 0; while (k < L.length - 2 && u > L[k + 1][0]) k++; const [p, ...a] = L[k], [q, ...b_] = L[k + 1], f = borne((u - p) / (q - p), 0, 1), m = a.map((v, i) => v + (b_[i] - v) * f); for (let i = 0; i < 3; i++) d[y * 3 + i] = m[i] * (m[3] == null ? 1 : m[3]); } return d; };
  const rubans = () => [[[120, 255, 246, 0], [96, 238, 236, .95], [44, 170, 214, .55], [96, 74, 214, .30], [120, 50, 190, 0]], [[110, 226, 255, 0], [74, 196, 244, .85], [66, 110, 232, .5], [140, 64, 214, .30], [170, 50, 190, 0]], [[190, 150, 255, 0], [140, 110, 250, .7], [150, 70, 226, .42], [190, 60, 190, .2], [190, 60, 170, 0]]].map(c => degrade(96, c.map((q, i) => [1 - [0, .10, .36, .68, 1][i], ...q]).reverse()));
  const RID = [[.42, .13, 2.3, .11, .74, 1.15, 0], [.62, .12, 1.6, -.075, .66, .95, 1], [.80, .10, 3.1, .055, .50, .62, 2]]; // [hauteur, ampleur, fréquence, vitesse, taille, force, couleur]
  let nu = null, somme = null, pixels = null;
  function peintCiel() { // calculé point par point (28 800 points) : dix fois moins cher que 720 petites images superposées
    if (!ciel.width) { ciel.width = CL; ciel.height = CH; cc = ciel.getContext('2d', { willReadFrequently: true }); pixels = cc.createImageData(CL, CH); pixels.data.fill(255); somme = new Float32Array(CL * CH * 3); nu = degrade(CH, [[0, 4, 6, 15], [.55, 8, 19, 39], [1, 16, 48, 74]]); bandes = rubans(); }
    const t = T, n = CL, S_ = somme; for (let y = 0, k = 0; y < CH; y++) { const r = nu[y * 3], v = nu[y * 3 + 1], b = nu[y * 3 + 2]; for (let x = 0; x < CL; x++) { S_[k++] = r; S_[k++] = v; S_[k++] = b; } }
    for (const [b, am, fq, vi, ta, fo, co] of RID) { const B = bandes[co]; for (let i = 0; i < n; i++) {
      const u = i / n, a = u * 6.28 * fq * .5 + t * vi * 2 + co * 2.1, y = b + am * Math.sin(a) + am * .45 * Math.sin(a * 2.3 + t * vi * 3.1 + co);
      const ray = .5 + .30 * Math.sin(u * 27 + 5 * Math.sin(u * 7 + t * .22 + co) + t * .5) + .20 * Math.sin(u * 74 + 9 * Math.sin(u * 11 - t * .17 + co * 2) - t * .4), env = Math.pow(Math.max(0, Math.sin(u * 3.0 + .15 + .5 * Math.sin(t * .05 + co * 2))), .7) * (.62 + .38 * Math.sin(u * 5.3 + t * .16 + co * 4)), I = fo * env * (.42 + .58 * ray);
      if (!(I >= .02)) continue; const h = CH * ta * (.62 + .5 * ray), haut = CH * (1 - b * .62) - (y - b) * CH * .8 - h + 20, al = Math.min(1, I * .66) * .92, y1 = Math.min(CH, Math.ceil(haut + h)), pas = 96 / h; // chaque rideau déborde un peu sur ses voisins (2,6 points de large)
      for (let q = Math.max(0, Math.floor(haut)); q < y1; q++) { let e = (q + .5 - haut) * pas | 0; if (e < 0 || e > 95) continue; e *= 3; const r = B[e] * al, v = B[e + 1] * al, bl = B[e + 2] * al; let k = (q * CL + i - 1) * 3; if (i > 0) { S_[k] += r; S_[k + 1] += v; S_[k + 2] += bl; } k += 3; S_[k] += r; S_[k + 1] += v; S_[k + 2] += bl; if (i < CL - 1) { k += 3; S_[k] += r; S_[k + 1] += v; S_[k + 2] += bl; } }
    } }
    const D = pixels.data; for (let k = 0, j = 0; k < S_.length; k += 3, j += 4) { D[j] = S_[k]; D[j + 1] = S_[k + 1]; D[j + 2] = S_[k + 2]; } cc.putImageData(pixels, 0, 0);
  }

  /* ---------- Dessin ---------- */
  const PAR = () => cam.x * 7;
  function fond() {
    const c = cx, y0 = yHor(), hc = H * .47; if (ciel.width === 0 || !calme() && (T * 16 | 0) !== fond.n) { fond.n = T * 16 | 0; peintCiel(); }
    c.fillStyle = '#04060f'; c.fillRect(0, 0, W, H); c.imageSmoothingEnabled = true; c.drawImage(ciel, 0, y0 - hc, W, hc);
    c.fillStyle = '#e8f4ff'; for (const [x, y, r, p] of etoiles) { c.globalAlpha = (.25 + .45 * Math.abs(Math.sin(T * .6 + p))) * (1 - y) * .9; c.fillRect(x, y0 - hc + y * hc * .8, r, r); } c.globalAlpha = 1;
    // l'eau : le ciel et les montagnes à l'envers, ligne par ligne sur une petite toile, avec une ondulation
    const M = im.monts, ml = Math.max(W * 1.14, 470), mh = M ? Math.min(ml * M.height / M.width, H * .275) : 0, mx = (W - ml) / 2 - PAR(), he = H - y0, br = !calme(), q = eau.getContext('2d', { alpha: false, willReadFrequently: true });
    if (!fond.eau || br && (T * 20 | 0) !== fond.e) { fond.eau = !!M; fond.e = T * 20 | 0; const s = eau2.getContext('2d', { alpha: false, willReadFrequently: true }), kx = CL / W, ky = CH / hc; s.drawImage(ciel, 0, 0); if (M) s.drawImage(M, mx * kx, CH - mh * .965 * ky, ml * kx, mh * ky);
      for (let j = 0; j < CH; j++) { const a = j / CH, on = Math.sin(T * 1.3 + j * .62) * (.5 + a * 3.4) + Math.sin(T * .7 + j * .21) * a * 3, sy = CH - 1 - Math.min(CH - 1, a * CH * 1.06 + (br ? Math.sin(T * 1.7 + j * .9) * a * 2.4 : 0)); q.drawImage(eau2, 0, Math.max(0, sy), CL, 1, on - 5, j, CL + 10, 1); } }
    c.globalAlpha = .78; c.drawImage(eau, 0, y0, W, he); c.globalAlpha = 1; let g = c.createLinearGradient(0, y0, 0, H); g.addColorStop(0, 'rgba(6,16,30,.12)'); g.addColorStop(.35, 'rgba(3,9,18,.46)'); g.addColorStop(1, 'rgba(1,4,9,.84)'); c.fillStyle = g; c.fillRect(0, y0, W, he);
    if (M) c.drawImage(M, mx, y0 - mh * .965, ml, mh);
    g = c.createLinearGradient(0, y0 - H * .08, 0, y0 + H * .10); g.addColorStop(0, 'rgba(120,190,220,0)'); g.addColorStop(.5, 'rgba(120,196,224,.17)'); g.addColorStop(1, 'rgba(120,190,220,0)'); c.fillStyle = g; c.fillRect(0, y0 - H * .08, W, H * .18); // brume
  }
  /* une image de dalle (rendue à la profondeur 4.9, hauteur 2.3) posée exactement dans la perspective du moment */
  function poseDalle(a, X, r, ex, dy, mir, prof = REF.D) {
    const d = zDe(r); if (d - prof < .5) return null; const h = hCam(), v1 = REF.H / (REF.Z - REF.D), v2 = REF.H / (REF.Z + REF.D), y1 = G.f * h / (d - prof), y2 = G.f * h / (d + prof), B = (y1 - y2) / (v1 - v2), kx = G.f * REF.Z / d * ex, xr = X - cam.x * (1 - cam.s), px = W / 2 + xr * G.f / d, yc = yHor() + G.f * h / d, top = yHor() + y1 - B * v1 + B * a.yh + dy;
    return { px, yc, top, l: a.uw * kx, h: a.uh * B, s: xr / h, mir, a };
  }
  const trace = (q, al = 1, im_ = im.dalles) => { const c = cx, a = q.a; c.globalAlpha = al; c.save(); c.transform(1, 0, q.s, 1, q.px - q.s * q.yc, 0); if (q.mir) c.scale(-1, 1); c.drawImage(im_, a.x, a.y, a.w, a.h, -q.l / 2, q.top, q.l, q.h); c.restore(); c.globalAlpha = 1; };
  const jouable = () => !!(S.iceState && S.iceState.active) && !S.iceWait;
  function rangee(r) {
    const L = rangs[r - 1], ty = typeDalle(), ex = largeurDalle() / BASE[ty], p = P(0, r), act = jouable() && r === S.iceCol + 1, loin = borne(1.12 - (p.d - Z0) * .035, .45, 1); if (p.d < 1.5) return;
    const alR = borne((p.d - 1.7) / 1.1, 0, 1);
    for (let k = 0; k < N; k++) { // du bord vers le milieu, pour que les flancs se recouvrent bien
      const i = k % 2 ? N - 1 - (k >> 1) : k >> 1, c = L[i]; const flot = calme() ? 0 : Math.sin(T * 1.05 + c.ph) * 1.1 * p.k / 100, dy = flot + c.b * p.k, X = xDalle(i), nom = ty + c.v;
      if (c.e === 'trou') { const q = poseDalle(ATLAS[ty + c.vt + 't'], X, r, ex, flot * .4, c.mir); if (q) trace(q, Math.min(1, (T - c.t) * 4) * alR); continue; }
      if (c.e === 'casse') { brise(c, X, r, ex, ty); continue; }
      const q = poseDalle(ATLAS[nom], X, r, ex, dy, c.mir); if (!q) continue;
      trace(q, (c.e === 'usee' ? .50 : act || c.e === 'fissure' ? 1 : .90) * loin * alR);
      if (c.e === 'fissure') { const f = poseDalle(ATLAS[nom + 'f'], X, r, ex, dy, c.mir), k2 = borne((T - c.t) / .32, 0, 1); if (k2 < 1) { cx.save(); cx.beginPath(); cx.ellipse(q.px, q.yc + dy, q.l * .75 * k2, q.l * .55 * k2, 0, 0, 7); cx.clip(); trace(f); cx.restore(); } else trace(f, alR); }
      if (act) { cx.globalCompositeOperation = 'lighter'; trace(q, i === choix ? .75 : .20 + (calme() ? .06 : .10 * Math.sin(T * 2.6 - i * .5))); cx.globalCompositeOperation = 'source-over'; }
    }
  }
  function brise(c, X, r, ex, ty) { // la dalle se rompt en quartiers qui basculent et coulent
    const k = (T - c.t) / .95, q = poseDalle(ATLAS[ty + c.v + 'f'], X, r, ex, 0, c.mir), tr = poseDalle(ATLAS[ty + c.vt + 't'], X, r, ex, 0, c.mir); if (k >= 1) { c.e = 'trou'; c.t = T - 1; } if (!q) return; trace(tr, borne(k * 3, 0, 1)); if (k >= 1) return;
    const C = cx, x0 = q.px, y0 = q.top + q.h * .45; c.m = c.m || Array.from({ length: 7 }, (_, i) => ({ a: i / 7 * 6.283 + hasard(-.25, .25), v: hasard(.5, 1.1), w: hasard(-.5, .5) }));
    c.m.forEach((m, i) => { const n = c.m[(i + 1) % 7], a1 = m.a, a2 = n.a + (i === 6 ? 6.283 : 0), am = (a1 + a2) / 2, e = k * k, ox = Math.cos(am) * q.l * .10 * k, oy = Math.sin(am) * q.h * .10 * k + q.h * .42 * e * m.v; C.save(); C.translate(x0 + ox, y0 + oy); C.rotate(m.w * k * .5); C.scale(1 - .2 * e, 1 - .55 * e); C.beginPath(); C.moveTo(0, 0); for (let j = 0; j <= 5; j++) { const a = a1 + (a2 - a1) * j / 5; C.lineTo(Math.cos(a) * q.l, Math.sin(a) * q.h * 1.3); } C.closePath(); C.clip(); C.translate(-x0, -y0); trace(q, borne(1.5 - k * 1.7, 0, 1)); C.restore(); });
  }
  function rive(cle, r, ech) { // rives de neige : images rendues avec la même caméra. a.f = focale de l'image, a.hz = ligne d'horizon
    const I = im[cle], a = ATLAS[cle]; if (!I || !a) return; const d = zDe(r); if (d < 1.2 && cle !== 'depart') return; const dd = Math.max(d, .9), k = G.f / a.f * REF.Z / dd * ech, h = hCam(), l = I.width * k, sy = h / REF.H, hh = I.height * k * (cle === 'depart' ? sy : 1), yS = yHor() + G.f * h / dd, yA = a.f * REF.H / REF.Z; // point (0,0,0) de l'image → yS
    const oy = cle === 'depart' ? yS - (yA - a.hz) * k * sy : yS - (yA + a.hz) * k; cx.globalAlpha = cle === 'depart' ? borne((dd - 1.3) / .8, 0, 1) : borne(1.25 - (dd - 5) * .022, .6, 1); cx.drawImage(I, W / 2 - l / 2 - cam.x * (1 - cam.s) * G.f / dd, oy, l, hh); cx.globalAlpha = 1;
  }
  function dessineYeti() {
    const I = im.yeti; if (!I || yeti.voile <= 0) return; const p = P(yeti.x, yeti.r), e = echYeti() * YETI.unites * p.k, l = e, h = e * YETI.h / YETI.l, n = yeti.img, sx = n % YETI.cols * YETI.l, sy = (n / YETI.cols | 0) * YETI.h, c = cx;
    const res = yeti.r > .5 && yeti.r < 8.6 && yeti.eau === null, zz = yeti.z * p.k, inc = yeti.r > 8.5 || yeti.r < .5 ? .10 * p.k : 0, py = p.y - inc;
    if (yeti.eau === null) { const s = 1 - borne(yeti.z / 1.1, 0, .75), g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(0,6,14,.78)'); g.addColorStop(.55, 'rgba(0,6,14,.42)'); g.addColorStop(1, 'rgba(0,6,14,0)'); c.save(); c.translate(p.x, py + 1); c.scale(l * .34 * (.7 + .3 * s), l * .085 * (.7 + .3 * s)); c.globalAlpha = s; c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); }
    if (res && !calme()) { c.save(); c.globalAlpha = .13 * yeti.voile; c.translate(p.x, py + zz * .5); c.scale(1, -.42); c.drawImage(I, sx, sy, YETI.l, YETI.h, -l * YETI.px, -h * YETI.py, l, h * YETI.py + 2); c.restore(); } // reflet dans la glace
    c.save(); c.globalAlpha = yeti.voile; let dy = 0; if (yeti.eau !== null) { dy = yeti.eau * h; c.beginPath(); c.rect(p.x - l, 0, l * 2, p.y + l * .04); c.clip(); }
    const re = n === 0 && !calme() ? 1 + .009 * Math.sin(T * 1.9) : 1; c.translate(p.x, py - zz + dy); if (yeti.eau !== null) c.rotate(yeti.eau * .10); c.scale(1, re); c.drawImage(I, sx, sy, YETI.l, YETI.h, -l * YETI.px, -h * YETI.py, l, h); c.restore();
    if (n === 0 && !calme() && yeti.eau === null) for (let k = 0; k < 2; k++) { const u = ((T * .42 + k * .5) % 1), a = Math.sin(u * 3.14) * .13; c.globalAlpha = a; const rr = l * (.035 + .09 * u); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(214,240,255,1)'); g.addColorStop(1, 'rgba(214,240,255,0)'); c.save(); c.translate(p.x + l * (.03 + .10 * u), py - h * (.62 + .05 * u)); c.scale(rr, rr * .7); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); } // buée
    c.globalAlpha = 1;
  }
  function effets(dt) {
    const c = cx;
    ondes = ondes.filter(o => T - o.t < 1.7); for (const o of ondes) { const k = (T - o.t) / 1.7; if (k < 0) continue; const p = P(o.x, o.r), l = (o.l + 1.5 * o.f * k) * p.k; c.globalAlpha = (1 - k) * (1 - k) * .55 * o.f; c.strokeStyle = '#bdeeff'; c.lineWidth = 1 + 2 * (1 - k); c.beginPath(); c.ellipse(p.x, p.y, l, l * .30, 0, 0, 7); c.stroke(); }
    eclats = eclats.filter(e => T - e.t < e.d); for (const e of eclats) { const k = (T - e.t) / e.d; e.vz -= 5.2 * dt; e.z += e.vz * dt; e.x += e.vx * dt; e.r += e.vr * dt; if (e.z < 0) { e.z = 0; e.vz = 0; e.vx *= .9; e.vr = 0; } const p = P(e.x, e.r, e.z), a = ATLAS['S' + e.v], l = e.l * p.k; c.save(); c.globalAlpha = Math.min(1, (1 - k) * 2.4); c.translate(p.x, p.y); c.rotate(e.a + e.w * k); c.scale(1, .55 + .45 * Math.cos(e.a * 3 + k * e.w * 2)); c.drawImage(im.dalles, a.x + a.w * .1, a.y + a.h * .05, a.w * .8, a.h * .6, -l / 2, -l * .35, l, l * .7); c.restore(); }
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    gouttes = gouttes.filter(e => T - e.t < e.d && e.z >= 0); for (const e of gouttes) { const k = (T - e.t) / e.d; if (k < 0) continue; e.vz -= 7.4 * dt; e.z += e.vz * dt; e.x += e.vx * dt; e.r += e.vr * dt; const p = P(e.x, e.r, e.z), q = P(e.x - e.vx * .028, e.r - e.vr * .028, e.z - e.vz * .028); c.globalAlpha = (1 - k) * e.a; c.strokeStyle = e.c; c.lineWidth = e.l * p.k; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(p.x, p.y); c.stroke(); }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    if (!calme()) { c.fillStyle = '#eef8ff'; const raf_ = 26 + 22 * Math.sin(T * .37) + 10 * Math.sin(T * 1.3); for (const f of neige) { f.y += f.v * dt; f.x += (raf_ * (.35 + f.d) + Math.sin(T * 1.4 + f.ph) * 9) * dt; if (f.y > H + 8 || f.x > W + 46) { Object.assign(f, flocon(false)); if (Math.random() < .3) { f.x = -30; f.y = Math.random() * H; } } c.globalAlpha = .22 + .62 * f.d; c.beginPath(); c.arc(f.x, f.y, f.l * .72, 0, 6.3); c.fill(); } c.globalAlpha = 1; }
  }
  function pieges() { // « Voir tout » (admin) : dalles piégées en rouge
    const t = window.voirDalles; if (!t || !jouable()) return; cx.save(); cx.fillStyle = 'rgba(255,40,50,.42)'; cx.strokeStyle = '#ff4a55'; cx.lineWidth = 2.5;
    for (let r = PAS; r > S.iceCol; r--) { const x = xDalle(t[r - 1]), l = largeurDalle() / 2 * .92, q = [P(x - l, r - .4), P(x + l, r - .4), P(x + l, r + .4), P(x - l, r + .4)]; cx.beginPath(); q.forEach((p, i) => cx[i ? 'lineTo' : 'moveTo'](p.x, p.y)); cx.closePath(); cx.fill(); cx.stroke(); }
    cx.restore();
  }
  function image_(dt) {
    const c = cx; c.setTransform(R, 0, 0, R, 0, 0); if (cam.secousse > 0) { c.translate(hasard(-1, 1) * cam.secousse * 5, hasard(-1, 1) * cam.secousse * 4); }
    fond(); if (!im.dalles || !N) return;
    rive('rive', 9.15, 1); let k = 0; const g = glacons; const floes = r => { while (k < g.length && g[k].r >= r) { const o = g[k++], a = ATLAS[o.t + o.v]; const q = poseDalle(a, o.x, o.r, o.e, calme() ? 0 : Math.sin(T * .8 + o.ph) * 1.4, false, REF.D * o.e); if (q && zDe(o.r) > 1.9) trace(q, borne(1.05 - (zDe(o.r) - Z0) * .04, .30, .9) * borne((zDe(o.r) - 1.9), 0, 1)); } };
    const ry = Math.round(yeti.r + .12);
    if (yeti.r > 8.55) dessineYeti();
    for (let r = PAS; r >= 1; r--) { floes(r + .5); rangee(r); if (ry === r && yeti.r <= 8.55 && yeti.eau === null) dessineYeti(); if (yeti.eau !== null && Math.round(yeti.r) === r) dessineYeti(); }
    floes(-9); if (cam.s < .98 || true) rive('depart', 0, 1); if (yeti.r < .88) dessineYeti();
    effets(dt);
    const v = c.createLinearGradient(0, 0, 0, H * .3); v.addColorStop(0, 'rgba(2,6,14,.44)'); v.addColorStop(1, 'rgba(2,6,14,0)'); c.fillStyle = v; c.fillRect(0, 0, W, H * .3);
  }

  /* ---------- Boucle ---------- */
  const anims = new Set();
  const anime = (ms, f) => new Promise(ok => { const a = { d: T, ms: ms / 1000, f, ok, g: S.iceGen }; anims.add(a); relance(); });
  const vivant = () => anims.size || eclats.length || gouttes.length || ondes.length || Math.abs(cam.r - cam.but) > .002 || Math.abs(cam.s - cam.sBut) > .002 || cam.secousse > 0 || rangs.some(l => l.some(c => c.e === 'casse' || Math.abs(c.vb) + Math.abs(c.b) > .0008 || T - c.t < .5));
  function tour(ts) {
    raf = 0; if (S.view !== 'ice') { ouvert = false; return; } if (ts - t0 < 9) return relance(); const dt = Math.min(.05, (ts - t0) / 1000 || .016); t0 = ts; T += dt;
    if (!document.hidden && (visible || anims.size)) {
      for (const a of [...anims]) { if (a.g !== S.iceGen) { anims.delete(a); a.ok(false); continue; } const k = Math.min(1, (T - a.d) / a.ms); a.f(k); if (k >= 1) { anims.delete(a); a.ok(true); } }
      const e = 1 - Math.exp(-dt * 7.5); cam.r += (cam.but - cam.r) * e; cam.s += (cam.sBut - cam.s) * (1 - Math.exp(-dt * 3.6)); cam.x += (yeti.x * .16 - cam.x) * (1 - Math.exp(-dt * 4)); cam.secousse = Math.max(0, cam.secousse - dt * 1.7);
      for (const l of rangs) for (const c of l) if (c.b || c.vb) { c.vb += (-c.b * 210 - c.vb * 11) * dt; c.b += c.vb * dt; if (Math.abs(c.b) + Math.abs(c.vb) < .0008) c.b = c.vb = 0; }
      image_(dt); pieges(); place();
    }
    if (!calme() || vivant()) relance(); else sale = false;
  }
  const relance = () => { if (!raf && S.view === 'ice') { raf = requestAnimationFrame(tour); } };

  /* ---------- Boutons posés sur la prochaine rangée (doigt, souris, clavier, lecteur d'écran) ---------- */
  function boutons() { const z = $id('glDalles'); z.innerHTML = Array.from({ length: N }, (_, i) => `<button type="button" class="gl-dalle" data-i="${i}" data-son="" aria-label="Dalle ${i + 1} sur ${N}"></button>`).join(''); place.v = ''; }
  function place() {
    const z = $id('glDalles'); if (!z || !N) return; const on = jouable() && S.iceCol < PAS, r = S.iceCol + 1; if (z.classList.contains('la') !== on) { z.classList.toggle('la', on); z.toggleAttribute('inert', !on); } if (!on) return;
    const w = largeurDalle(), h = P(0, r + .42).y - 14, b = Math.max(P(0, r - .46).y + 6, h + 74), k = [r, W, Math.round(h), Math.round(b), Math.round(cam.x * 50)].join(); if (k === place.v) return; place.v = k;
    [...z.children].forEach((e, i) => { const p = P(xDalle(i), r), l = (w + jeuEntre()) * p.k; e.style.cssText = `left:${(p.x - l / 2).toFixed(1)}px;width:${l.toFixed(1)}px;top:${h.toFixed(1)}px;height:${(b - h).toFixed(1)}px`; });
  }

  /* ---------- Gestes ---------- */
  const poudre = (X, r, n, f = 1) => { if (calme()) n = n / 4 | 0; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = hasard(.3, 1.5) * f; gouttes.push({ x: X, r, z: .02, vx: Math.cos(a) * v, vr: Math.sin(a) * v * .5, vz: hasard(.4, 2) * f, t: T, d: hasard(.4, .9), l: hasard(.012, .03), a: .75, c: '#d9f3ff' }); } };
  const morceaux = (X, r, n) => { for (let i = 0; i < (calme() ? 4 : n); i++) { const a = Math.random() * 6.28, v = hasard(.4, 1.5); eclats.push({ x: X + Math.cos(a) * .2, r: r + Math.sin(a) * .12, z: .04, vx: Math.cos(a) * v, vr: Math.sin(a) * v * .4, vz: hasard(1.0, 3.0), t: T, d: hasard(.9, 1.6), l: hasard(.07, .24), a: hasard(0, 6), w: hasard(-7, 7), v: Math.random() * 2 | 0 }); } };
  async function saute(X, r, d = 560) {
    const x0 = yeti.x, r0 = yeti.r; if (S.icePending > 1) d = Math.max(250, d / (1 + .5 * (S.icePending - 1))); let pousse = false;
    const ok = await anime(d, k => { yeti.img = k >= 1 ? 0 : 1 + Math.min(11, k * 12 | 0); const u = doux(borne((k - .24) / .50, 0, 1)); yeti.x = x0 + (X - x0) * u; yeti.r = r0 + (r - r0) * u; cam.but = yeti.r; const v = borne((k - .24) / .50, 0, 1); yeti.z = 4 * v * (1 - v) * .62; if (v > 0 && !pousse) { pousse = true; son('pas_glace', { v: .8 }); if (r0 > 0) poudre(x0, r0, 8, .7); } if (k > .74 && !saute.p) { saute.p = true; atterrit(X, r); } });
    saute.p = false; if (ok) { yeti.img = 0; yeti.z = 0; yeti.x = X; yeti.r = r; } return ok;
  }
  function atterrit(X, r) { const l = rangs[r - 1], i = l ? l.findIndex((_, j) => Math.abs(xDalle(j) - X) < .01) : -1; son('pas_glace', { v: 1, vitesse: .82 }); poudre(X, r, 16); cam.secousse = Math.max(cam.secousse, .16); if (i >= 0) { l[i].vb = 1.05; ondes.push({ x: X, r, l: largeurDalle() * .55, f: .6, t: T }); } }
  async function chute(c, X, r) {
    c.e = 'fissure'; c.t = T; son('glace_craque', { v: 1 }); cam.secousse = .22; poudre(X, r, 10, .8); await dors(330); return c;
  }
  async function plonge(c, X, r, g) {
    son('glace_rompt', { v: 1 }); c.e = 'casse'; c.t = T; c.m = null; cam.secousse = .75; morceaux(X, r, 20); poudre(X, r, 26, 1.4); let gerbe = false; yeti.eau = 0;
    await anime(820, k => { yeti.img = 13 + Math.min(3, k * 9 | 0); yeti.eau = Math.pow(k, 1.7) * .92; if (k > .30 && !gerbe) { gerbe = true; for (let i = 0; i < (calme() ? 14 : 84); i++) { const a = Math.random() * 6.28, v = hasard(.15, 1.15); gouttes.push({ x: X + Math.cos(a) * .22, r: r + Math.sin(a) * .10, z: .01, vx: Math.cos(a) * v, vr: Math.sin(a) * v * .35, vz: hasard(1.6, 4.9), t: T + Math.random() * .16, d: hasard(.7, 1.4), l: hasard(.010, .034), a: hasard(.35, .9), c: Math.random() < .5 ? '#bfefff' : '#e9f9ff' }); } [0, .16, .36].forEach((q, i) => ondes.push({ x: X, r, l: .22, f: 1.2 - i * .25, t: T + q })); } });
    if (g === S.iceGen) yeti.voile = 0;
  }
  const leve = async g => { await anime(420, k => { yeti.img = 13 + Math.min(4, k * 5 | 0); }); if (g !== S.iceGen) return; yeti.img = 17; await dors(620); if (g !== S.iceGen) return; await anime(360, k => { yeti.img = k >= 1 ? 0 : 17 - Math.min(4, k * 5 | 0); }); };
  async function devoile(g, depuis) { // vue d'ensemble : les dalles piégées cèdent l'une après l'autre
    cam.sBut = 1; const st = S.iceState; if (!st) return; await dors(520);
    for (let r = depuis; r < PAS; r++) { if (g !== S.iceGen) return; const t = st.revealedTraps[r]; if (t === undefined || !rangs[r]) continue; const c = rangs[r][t]; if (c.e === 'trou' || c.e === 'casse') continue; c.e = 'casse'; c.t = T; c.m = null; son('glace_craque', { v: .32, vitesse: 1.1 + r * .03 }); relance(); await dors(95); }
  }

  /* ---------- Affichage autour ---------- */
  function resultat(html, cls) { const t = $id('iceToast'); t.innerHTML = html; t.className = 'gl-resultat la ' + cls; clearTimeout(resultat.t); resultat.t = setTimeout(() => t.classList.remove('la'), 3600); }
  function echelle(col, fini) { const z = $id('glPas'); if (z._n !== N) { z._n = N; z.innerHTML = Array.from({ length: PAS }, (_, i) => `<li>${x_(mult(N, i + 1)).replace('×', '<i>×</i>')}</li>`).join(''); } [...z.children].forEach((e, i) => { e.className = i < col ? 'fait' : i === col && !fini ? 'suite' : ''; }); }
  function commandes() {
    const st = S.iceState, act = !!(st && st.active), k = S.iceCol, m = act && k > 0 ? st.multipliers[k - 1] : 0; show('iceStartBtn', !act); show('iceCashoutBtn', act); const e = $id('iceCashoutBtn'); e.disabled = !(act && k > 0);
    setH(e, m ? `<span>Encaisser ${ent(st.bet * m)} ${Kit.icone('jeton')}</span><small>${x_(m)} · ou choisis la dalle suivante</small>` : '<span>Choisis une dalle</span><small>devant le yéti</small>');
    $id('iceColsInput').disabled = act; document.querySelectorAll('.gl-blocs button').forEach(b => { b.disabled = act; }); if (Glace.mise) Glace.mise.actif(!act);
    $id('iceStatusText').textContent = act ? (k ? `Rangée ${k} sur ${PAS}` : `Une dalle sur ${N} va céder à chaque rangée`) : 'Rejoins l\'autre rive sans couler';
    const g = $id('glGain'); setH(g, m ? `<b>${x_(m)}</b><span>${ent(st.bet * m)} ${Kit.icone('jeton')}</span>` : ''); g.classList.toggle('la', !!m); libelle(); echelle(act ? k : (st && !st.lost && st.cols === N && !st.active ? st.currentStep : 0), !act); place();
  }
  function libelle() { const b = $id('iceStartBtn'); setH(b, `<span>Lancer la traversée</span><small>${Glace.mise ? 'mise ' + ent(Glace.mise.valeur()) + ', ' : ''}jusqu'à ${x_(mult(N || 3, PAS))}</small>`); $id('glRisque').textContent = `${Math.round(100 / (N || 3))} % de risque par rangée`; }
  return { PAS, mult, x_, yeti, cam, anime, dors, saute, chute, plonge, leve, devoile, resultat, commandes, libelle, plateau, precharge, mesure, relance, xDalle, morceaux, son, ent, place, geometrie, mise: null,
    rangs: () => rangs, n: () => N, choix: i => { choix = i; relance(); }, temps: () => T,
    vide() { eclats = []; gouttes = []; ondes = []; anims.forEach(a => a.ok(false)); anims.clear(); saute.p = false; },
    prepare() { // une seule fois, à la première ouverture
      if (cv) return; cv = $id('glToile'); cx = cv.getContext('2d', { alpha: false }); new ResizeObserver(() => { mesure(); relance(); }).observe($id('glScene')); if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[e.length - 1].isIntersecting; }).observe($id('glScene'));
      const z = $id('glDalles'); z.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) iceClick(S.iceCol, +b.dataset.i); }); z.addEventListener('pointerover', e => { const b = e.target.closest('[data-i]'); if (b && e.pointerType === 'mouse') { choix = +b.dataset.i; relance(); } }); z.addEventListener('pointerdown', e => { const b = e.target.closest('[data-i]'); if (b) { choix = +b.dataset.i; relance(); } }); ['pointerleave', 'pointerup', 'pointercancel'].forEach(n => z.addEventListener(n, () => { choix = -1; }));
      precharge().then(relance); Bus.sur('leger', () => { ciel.width = 0; relance(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) relance(); });
    },
    ouvre() { if (ouvert) return; ouvert = true; t0 = performance.now(); mesure(); relance(); } };
})();

/* ---------- Le jeu : clics, réponses du serveur, file d'animations (rien ne bloque les clics) ---------- */
function updateIce() {
  if (document.getElementById('icefield-screen').classList.contains('hidden')) return;
  Glace.prepare(); Glace.mesure(); Glace.ouvre(); if (S.icePending > 0 || S.iceWait) return;
  const inp = Math.min(10, Math.max(2, parseInt($('iceColsInput').value) || 3)); let st = S.iceState; if (st && !st.active && st.cols !== inp) st = null; // plateau neuf si on change le nombre de dalles
  const n = st ? st.cols : inp; if (Glace.n() !== n) Glace.plateau(n); if (st && st.active && inp !== n) $('iceColsInput').value = n;
  const k = st ? st.currentStep : 0, act = !!(st && st.active), ch = st ? st.path : [], pi = st ? st.revealedTraps : [], perdu = !!(st && st.lost), fini = !!st && !act, y = Glace.yeti, c = Glace.cam;
  Glace.rangs().forEach((l, r) => l.forEach((d, i) => { // l'état du serveur fait foi : utile après une actualisation de la page
    let e = 'dalle'; if (pi[r] === i && (r < k || (perdu && r === k) || fini)) e = 'trou'; else if (r < k) e = ch[r] === i ? 'fissure' : 'usee'; else if (perdu && r === k) e = 'usee';
    if (d.e !== e && d.e !== 'casse') { d.e = e; d.t = Glace.temps() - (e === 'trou' ? 0 : 1); }
  }));
  const r = perdu ? Math.min(k + 1, 8) : fini && k >= 8 ? 9 : k; y.r = r; y.x = r === 0 || r === 9 ? 0 : Glace.xDalle(ch[r - 1] === undefined ? 0 : ch[r - 1]); y.voile = perdu ? 0 : 1; if (!perdu) y.eau = null; y.z = 0; y.img = 0; c.but = r; if (!act && !fini) c.sBut = 0;
  S.iceCol = act ? k : 0; Glace.commandes(); Glace.relance();
}
const iceChaine = fn => { const g = S.iceGen; S.icePending++; S.yetiP = S.yetiP.then(() => g === S.iceGen ? fn(g) : null).catch(() => {}).then(() => { if (g === S.iceGen && --S.icePending === 0) updateIce(); }); };
function iceReset() {
  S.iceGen++; S.icePending = 0; S.yetiP = Promise.resolve(); S.iceWait = false; S.icePick = null; Glace.vide();
  Object.assign(Glace.yeti, { r: 0, x: 0, z: 0, img: 0, voile: 1, eau: null }); Object.assign(Glace.cam, { but: 0, sBut: 0 }); if (Glace.cam.r > 3) Glace.cam.r = 3; Glace.rangs().forEach(l => l.forEach(c => { c.e = 'dalle'; c.t = 0; })); $('iceToast').classList.remove('la');
}
function iceClick(c, i) {
  const st = S.iceState; if (S.iceWait || !st || !st.active || c !== S.iceCol || c >= Glace.PAS) return;
  const pick = S.icePick = { c, r: i }; S.iceWait = true; Glace.place(); socket.emit('icefield-step', { roomCode: S.code, tileIndex: i }); iceChaine(() => Glace.saute(Glace.xDalle(i), c + 1));
  setTimeout(() => { if (S.iceWait && S.icePick === pick) { S.iceWait = false; S.icePick = null; updateIce(); } }, 2500);
}
function startIcefieldGame() {
  const amount = parseInt($('iceBetAmount').value), cols = parseInt($('iceColsInput').value); if (!amount || amount <= 0) return czToast('Entre une mise valide !'); if (!(cols >= 2 && cols <= 10)) return czToast('Entre 2 et 10 dalles par rangée !');
  iceReset(); S.iceState = null; if (Glace.n() !== cols) Glace.plateau(cols); S.iceMise = amount; sound('bet'); socket.emit('icefield-start-game', { roomCode: S.code, amount, cols }); if (typeof czcReveal === 'function' && innerWidth < 1000) { const t = $('glScene').getBoundingClientRect(); if (t.top < 60 || t.bottom > innerHeight) window.scrollTo({ top: 0, behavior: 'smooth' }); }
}
const cashoutIcefield = () => { if (!S.iceWait && S.iceState && S.iceState.active && S.iceCol > 0) socket.emit('icefield-cashout', { roomCode: S.code }); };
const onColsChange = () => { if (!S.iceState || !S.iceState.active) { if (S.icePending) iceReset(); Glace.cam.sBut = 0; updateIce(); } };
function iceColsStep(d) { const i = $('iceColsInput'); if (i.disabled) return; i.value = Math.min(10, Math.max(2, (parseInt(i.value) || 3) + d)); onColsChange(); }
socket.on('icefield-result', d => {
  S.iceWait = false; const mise = S.iceState ? S.iceState.bet : 0, fin = () => { if (S.iceState) S.iceState.active = false; Glace.commandes(); }; // le bouton « Lancer » revient tout de suite
  const gain = t => Glace.resultat(`<small>${t}</small><b>+${Glace.ent(d.winnings)} ${Kit.icone('jeton')}</b><small>${Glace.x_(d.multiplier)}</small>`, 'bon');
  if (S.view !== 'ice') { S.icePick = null; return; }
  if (d.cashout) { fin(); return iceChaine(async g => { sound('win'); gain('Encaissé'); const k = S.iceState ? S.iceState.currentStep : 0; await Glace.leve(g); if (g === S.iceGen) await Glace.devoile(g, k); }); }
  const p = S.icePick; S.icePick = null; if (!p) return; const c = Glace.rangs()[p.c][p.r], X = Glace.xDalle(p.r);
  if (d.success) {
    S.iceCol = p.c + 1; if (d.completed) fin(); else Glace.commandes();
    iceChaine(async g => { c.e = 'fissure'; c.t = Glace.temps(); Glace.son('glace_craque', { v: .62 }); Glace.rangs()[p.c].forEach(q => { if (q !== c && q.e === 'dalle') q.e = 'usee'; }); const pi = S.iceState && S.iceState.revealedTraps[p.c]; if (pi !== undefined && pi !== p.r && Glace.rangs()[p.c][pi]) { const q = Glace.rangs()[p.c][pi]; q.e = 'casse'; q.t = Glace.temps(); q.m = null; }
      if (d.completed) { await Glace.dors(160); await Glace.saute(0, 9, 700); if (g === S.iceGen) { sound('win'); gain('Traversée réussie'); await Glace.leve(g); } } });
  } else {
    fin(); iceChaine(async g => { await Glace.chute(c, X, p.c + 1); if (g !== S.iceGen) return; await Glace.plonge(c, X, p.c + 1, g); if (g !== S.iceGen) return; Glace.resultat(`<b>La glace a cédé</b><small>${Glace.ent(mise)} ${Kit.icone('jeton')} perdus</small>`, 'mal'); await Glace.dors(260); if (g === S.iceGen) await Glace.devoile(g, p.c + 1); });
  }
});
Bus.sur('vue', v => { // on quitte l'écran en pleine animation : la file est vidée, l'état du serveur fera foi au retour
  if (v !== 'ice') { if (S.icePending) { S.iceGen++; S.icePending = 0; S.yetiP = Promise.resolve(); Glace.vide(); } return; }
  if (!Glace.mise) { Glace.mise = Kit.mise($('glMise'), { id: 'iceBetAmount', defaut: 50, etiquette: 'Ta mise', onChange: Glace.libelle }); Glace.prepare(); } Glace.commandes(); });
