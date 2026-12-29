'use strict';
/* =====================================================================
   EFFETS-GAIN.JS — ce qui se passe à l'écran quand on gagne (skins « effet »)
   Chargé seulement si le joueur porte autre chose que la « Pluie d'or » (kit.js), ou dans la boutique.
     Effets.joue('petales', depuis, force)       depuis = élément ou { x, y } ; force 1 … 2 (petit … gros gain) ; Promise à la fin du plus fort
     Effets.joue(id, { x, y }, 1, { canvas })     dessine dans un canvas à soi (vitrine)
   Photos : /img/skins/effets.webp (8 pétales, 8 éclats, 4 plumes, cases de 128 px). Lueurs dessinées ici.
   ===================================================================== */
const Effets = (() => {
  const R = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2, borne = (x, a, b) => Math.min(b, Math.max(a, x)), sort = k => 1 - Math.pow(1 - k, 3);
  let atlasP = null; const atlas = () => atlasP || (atlasP = new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { atlasP = null; ko(new Error('effets')); }; i.src = '/img/skins/effets.webp'; }));
  const toile = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
  // lueurs : un halo doux et une étoile à quatre branches, par couleur
  const lueurs = {}, lueur = c => lueurs[c] || (lueurs[c] = toile(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, `rgb(255 255 255 / 1)`); g.addColorStop(.16, `rgb(${c} / .95)`); g.addColorStop(.45, `rgb(${c} / .28)`); g.addColorStop(1, `rgb(${c} / 0)`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }));
  const croix = {}, eclat = c => croix[c] || (croix[c] = toile(96, 96, x => { x.globalCompositeOperation = 'lighter'; for (const [l, h] of [[48, 1.6], [1.6, 48]]) { x.save(); x.translate(48, 48); x.scale(l, h); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgb(${c} / 1)`); g.addColorStop(1, `rgb(${c} / 0)`); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); } x.drawImage(lueur(c), 30, 30, 36, 36); }));
  const FEU = ['255 214 130', '255 150 52', '255 92 22', '214 48 14'];

  // chaque effet fabrique ses grains ; un grain : { t0, vie, pas(g, dt, k), dessine(x, g, k) }
  const photo = (im, col, lig) => (x, g, s) => x.drawImage(im, col * 128, lig * 128, 128, 128, -s / 2, -s / 2, s, s);
  const vole = (g, dt, frein, grav) => { const f = Math.exp(-frein * dt); g.vx *= f; g.vy = g.vy * f + grav * dt; g.x += g.vx * dt; g.y += g.vy * dt; };
  const FABRIQUE = {
    braises(o, n) {
      const L = [{ t0: 0, vie: .7, dessine(x, g, k) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = (1 - k) * .8; const s = o.u * (1.2 + 3.4 * sort(k)); x.drawImage(lueur('255 120 36'), o.x - s / 2, o.y - s / 2, s, s); } }];
      for (let i = 0; i < 70 * n; i++) { const a = R(0, TAU), v = R(.4, 3.6) * o.u, c = FEU[Math.random() * 4 | 0]; L.push({ t0: R(0, .16), vie: R(.9, 2.6), x: o.x + Math.cos(a) * 8, y: o.y + Math.sin(a) * 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8 - o.u * .8, s: R(.05, .19) * o.u, ph: R(0, 9), c,
        pas(g, dt, t) { vole(g, dt, 2.6, -o.u * .95); g.x += Math.sin(t * 3.1 + g.ph) * o.u * .28 * dt; g.y += Math.cos(t * 2.3 + g.ph * 2) * o.u * .12 * dt; },
        dessine(x, g, k, t) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = Math.pow(1 - k, .8) * (.72 + .28 * Math.sin(t * 17 + g.ph)); const s = g.s * (1 - .45 * k), l = Math.hypot(g.vx, g.vy) / o.u * .10; x.translate(g.x, g.y); x.rotate(Math.atan2(g.vy, g.vx)); x.scale(1 + l, 1); x.drawImage(lueur(g.c), -s, -s, 2 * s, 2 * s); } }); }
      return L;
    },
    petales: (o, n, im) => Array.from({ length: Math.round(24 * n) }, (_, i) => { const a = -Math.PI / 2 + R(-1.25, 1.25), v = R(2.2, 5.4) * o.u; return { t0: R(0, .22), vie: R(2.3, 3.7), x: o.x + R(-14, 14), y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: R(.42, .82) * o.u, r: R(0, TAU), w: R(-1.6, 1.6), ph: R(0, 9), f: photo(im, i % 8, 0),
      pas(g, dt, t) { vole(g, dt, 2.7, o.u * 1.7); g.x += Math.sin(t * 2.2 + g.ph) * o.u * .75 * dt; g.r += (g.w + Math.sin(t * 2.2 + g.ph) * 1.3) * dt; },
      dessine(x, g, k, t) { x.globalAlpha = Math.min(1, k * 9, (1 - k) * 4); x.translate(g.x, g.y); x.rotate(g.r); x.scale(1, .35 + .65 * Math.abs(Math.cos(t * 1.7 + g.ph))); g.f(x, g, g.s); } }; }),
    plumes: (o, n, im) => Array.from({ length: Math.round(13 * n) }, (_, i) => { const a = -Math.PI / 2 + R(-1.35, 1.35), v = R(2.2, 5.) * o.u; return { t0: R(0, .20), vie: R(2.8, 4.2), x: o.x + R(-14, 14), y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: R(1.05, 1.75) * o.u, r: R(-1, 1), ph: R(0, 9), am: R(.5, .95), f: photo(im, i % 4, 2),
      pas(g, dt, t) { vole(g, dt, 2.5, o.u * .95); const b = Math.sin(t * 1.9 + g.ph); g.x += b * o.u * .95 * dt; g.y += Math.abs(b) * o.u * .30 * dt; g.r += ((b * g.am + 1.5708 * (g.ph > 4.5 ? 1 : -1) * .85) - g.r) * Math.min(1, dt * 3.2); },
      dessine(x, g, k) { x.globalAlpha = Math.min(1, k * 10, (1 - k) * 4.5); x.translate(g.x, g.y); x.rotate(g.r); g.f(x, g, g.s); } }; }),
    cristal(o, n, im) { // l'explosion se fige presque, puis tout retombe
      const L = [{ t0: 0, vie: .55, dessine(x, g, k) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1 - k; const s = o.u * (2 + 5 * sort(k)); x.drawImage(eclat('200 228 255'), o.x - s / 2, o.y - s / 2, s, s); } }], tps = t => t < .16 ? t : t < 1.05 ? .16 + (t - .16) * .16 : .30 + (t - 1.05) * 1.5; // temps ralenti
      for (let i = 0; i < 30 * n; i++) { const a = R(0, TAU), v = R(2, 11.5) * o.u, s = R(.26, .80) * o.u, w = R(-9, 9), r = R(0, TAU), f = photo(im, i % 8, 1), ph = R(0, 9); L.push({ t0: 0, vie: R(1.9, 2.5), dessine(x, g, k, t) { const q = tps(t), X = o.x + Math.cos(a) * v * q * (1 - q * .16), Y = o.y + Math.sin(a) * v * q * (1 - q * .16) + o.u * 5.5 * q * q; x.globalAlpha = Math.min(1, t * 20, (1 - k) * 4); x.translate(X, Y); x.rotate(r + w * q); f(x, g, s); const e = Math.pow(Math.max(0, Math.sin(t * 2.6 + ph)), 14); if (e > .05) { x.globalCompositeOperation = 'lighter'; x.globalAlpha *= e; x.drawImage(eclat('225 238 255'), -s * .8, -s * .8, s * 1.6, s * 1.6); } } }); }
      return L;
    },
    etoiles(o, n) { // une galaxie s'ouvre à plat, tourne et se disperse
      const L = [{ t0: 0, vie: 2.9, dessine(x, g, k) { x.globalCompositeOperation = 'lighter'; const a = Math.min(1, k * 7) * Math.pow(1 - k, 1.4); x.translate(o.x, o.y); x.scale(1, .46); for (const [c, s, q] of [['120 92 255', 8.2, .34], ['255 150 220', 5.0, .36], ['255 226 190', 2.6, .95]]) { x.globalAlpha = a * q; const l = o.u * s * (.45 + .55 * sort(Math.min(1, k * 2.4))); x.drawImage(lueur(c), -l / 2, -l / 2, l, l); } } }], T = ['255 255 255', '190 208 255', '255 214 170', '206 170 255'];
      for (let i = 0; i < 210 * n; i++) { const q = Math.pow(Math.random(), .62), bras = i % 2 * Math.PI, d = (.22 + 4.3 * q) * o.u, a0 = bras + q * 5.4 + R(-1, 1) * (.20 + .30 * q), s = R(.05, .20) * o.u * (Math.random() < .06 ? 2.3 : 1), c = T[Math.random() * 4 | 0], ph = R(0, 9), h = R(-.13, .13) * o.u; L.push({ t0: R(0, .10) + q * .16, vie: R(2., 2.9), dessine(x, g, k, t) { const e = sort(Math.min(1, t * 1.5)), r = d * e * (1 + .5 * k * k), a = a0 + 2.6 * t / (.7 + q * 1.5), X = o.x + Math.cos(a) * r, Y = o.y + Math.sin(a) * r * .46 + h; x.globalCompositeOperation = 'lighter'; x.globalAlpha = Math.min(1, t * 6) * Math.pow(1 - k, 1.1) * (.62 + .38 * Math.sin(t * 9 + ph)); x.drawImage(s > .22 * o.u ? eclat(c) : lueur(c), X - s, Y - s, 2 * s, 2 * s); } }); }
      return L;
    }
  };
  // ailes de papillon : dessinées une fois, puis repliées par la largeur
  const ailes = c => croix['a' + c] || (croix['a' + c] = toile(64, 96, x => { const g = x.createRadialGradient(4, 50, 2, 10, 48, 60); g.addColorStop(0, `rgb(${c} / 1)`); g.addColorStop(.62, `rgb(${c} / .85)`); g.addColorStop(.8, 'rgb(10 14 34 / .95)'); g.addColorStop(1, 'rgb(6 8 20 / 1)'); x.fillStyle = g; x.beginPath(); x.moveTo(1, 46); x.bezierCurveTo(8, 22, 40, -4, 63, 5); x.bezierCurveTo(60, 22, 56, 40, 40, 47); x.bezierCurveTo(26, 52, 10, 50, 1, 48); x.bezierCurveTo(14, 50, 34, 52, 37, 62); x.bezierCurveTo(38, 74, 28, 90, 20, 88); x.bezierCurveTo(12, 84, 5, 66, 1, 50); x.fill(); x.strokeStyle = 'rgb(6 8 20 / .55)'; x.lineWidth = 1.2; for (const [a, b] of [[58, 8], [54, 26], [42, 42], [32, 64], [20, 84]]) { x.beginPath(); x.moveTo(2, 48); x.lineTo(a, b); x.stroke(); } x.fillStyle = 'rgb(255 255 255 / .85)'; for (const [a, b, r] of [[58, 10, 1.7], [56, 18, 1.4], [53, 27, 1.2], [33, 74, 1.2], [27, 83, 1.1]]) { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); } }));
  const bouffee = toile(160, 160, x => { const tache = (a, d, r, c) => { const px = 80 + d * Math.cos(a), py = 80 + d * Math.sin(a), g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgb(${c})`); g.addColorStop(1, `rgb(${c.split('/')[0]}/ 0)`); x.fillStyle = g; x.fillRect(0, 0, 160, 160); }; // volutes : des taches claires et sombres le long de spirales, puis des trous
    for (let i = 0; i < 90; i++) { const q = Math.random(), a = q * 5 + (i % 3) * 2.1 + R(-.3, .3), d = 8 + 52 * q; tache(a, d, R(6, 17), ['196 160 255 / .30', '120 74 220 / .34', '58 26 120 / .42', '232 214 255 / .20'][i % 4]); } x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 26; i++) tache(R(0, TAU), R(10, 66), R(5, 15), '0 0 0 / .55'); });
  const zigzag = (x0, y0, x1, y1, am) => { let P = [[x0, y0], [x1, y1]]; for (let k = 0; k < 6; k++) { const Q = []; for (let i = 0; i < P.length - 1; i++) { const [a, b] = P[i], [c, d] = P[i + 1], l = Math.hypot(c - a, d - b) * am; Q.push([a, b], [(a + c) / 2 + R(-l, l), (b + d) / 2 + R(-l, l) * .4]); } Q.push(P[P.length - 1]); P = Q; } return P; };
  const trait = (x, P) => { x.beginPath(); P.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
  Object.assign(FABRIQUE, {
    confettis: (o, n) => Array.from({ length: Math.round(95 * n) }, () => { const a = -Math.PI / 2 + R(-1.1, 1.1), v = R(5, 15) * o.u, c = ['255 206 104', '255 206 104', '214 146 40', '28 24 26', '245 236 220'][Math.random() * 5 | 0], l = R(.10, .22) * o.u, h = l * R(.45, .9); return { t0: R(0, .08), vie: R(1.9, 3.1), x: o.x + R(-10, 10), y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: R(0, TAU), w: R(-3, 3), ph: R(0, 9), f: R(6, 13),
      pas(g, dt, t) { vole(g, dt, 3.1, o.u * 5.2); g.x += Math.sin(t * 3 + g.ph) * o.u * .5 * dt; g.r += g.w * dt; }, dessine(x, g, k, t) { const q = Math.cos(t * g.f + g.ph); x.globalAlpha = Math.min(1, (1 - k) * 5); x.translate(g.x, g.y); x.rotate(g.r); x.scale(1, Math.max(.08, Math.abs(q))); x.fillStyle = `rgb(${c})`; x.fillRect(-l / 2, -h / 2, l, h); const e = Math.pow(Math.max(0, q), 12); if (e > .1) { x.globalAlpha *= e * .8; x.fillStyle = '#fff'; x.fillRect(-l / 2, -h / 2, l, h); } } }; }),
    papillons: (o, n) => Array.from({ length: Math.round(17 * n) }, () => { const a = -Math.PI / 2 + R(-1.2, 1.2), v = R(1.6, 4.4) * o.u, im = ailes(['70 150 255', '96 196 255', '150 120 255'][Math.random() * 3 | 0]), s = R(.34, .74) * o.u; return { t0: R(0, .35), vie: R(2.4, 3.8), x: o.x + R(-12, 12), y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 0, ph: R(0, 9), f: R(13, 20),
      pas(g, dt, t) { vole(g, dt, .9, -o.u * .5); g.x += Math.sin(t * 3.2 + g.ph) * o.u * 1.1 * dt; g.y += Math.cos(t * 4.6 + g.ph) * o.u * .8 * dt; g.r = Math.atan2(g.vx + Math.sin(t * 3.2 + g.ph) * o.u, -g.vy) * .6; }, dessine(x, g, k, t) { const b = .22 + .78 * Math.abs(Math.sin(t * g.f + g.ph)); x.globalAlpha = Math.min(1, k * 10, (1 - k) * 4); x.translate(g.x, g.y); x.rotate(g.r); for (const c of [1, -1]) { x.save(); x.scale(c * b, 1); x.drawImage(im, 0, -s * .5, s * .66, s); x.restore(); } x.fillStyle = '#0a0c18'; x.fillRect(-s * .025, -s * .16, s * .05, s * .34); } }; }),
    encre: (o, n) => Array.from({ length: Math.round(38 * n) }, () => { const a = R(0, TAU), v = R(.5, 4.2) * o.u, s = R(1.6, 3.8) * o.u, w = R(-1.1, 1.1); return { t0: R(0, .25), vie: R(1.7, 3.0), x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .7 - o.u * .4, r: R(0, TAU), pas(g, dt, t) { vole(g, dt, 2.2, -o.u * .55); g.r += w * dt; }, dessine(x, g, k) { x.globalAlpha = Math.min(1, k * 7) * Math.pow(1 - k, 1.3); x.translate(g.x, g.y); x.rotate(g.r); const q = s * (.4 + 1.1 * sort(k)); x.drawImage(bouffee, -q / 2, -q / 2, q, q); } }; }),
    tonnerre(o, n) { // trois éclairs tombent, puis la charge court autour du point d'impact
      const L = []; for (let i = 0; i < 3; i++) { const t0 = [0, .17, .46][i], hx = o.x + R(-3.4, 3.4) * o.u, B = Array.from({ length: 3 }, () => zigzag(hx, -20, o.x, o.y, .13)), br = Array.from({ length: 5 }, () => { const p = B[0][R(10, 50) | 0]; return zigzag(p[0], p[1], p[0] + R(-2, 2) * o.u, p[1] + R(.6, 2.2) * o.u, .16); });
        L.push({ t0, vie: .34, dessine(x, g, k, t) { const f = Math.pow(1 - k, .7) * (Math.sin(t * 90) > -.4 ? 1 : .35); x.globalCompositeOperation = 'lighter'; x.lineJoin = 'round'; const P = B[Math.min(2, k * 3 | 0)]; for (const [e, c] of [[o.u * .34, '96 110 255 / .16'], [o.u * .14, '140 150 255 / .45'], [o.u * .045, '255 255 255 / 1']]) { x.globalAlpha = f; x.lineWidth = e; x.strokeStyle = `rgb(${c})`; trait(x, P); x.lineWidth = e * .45; br.forEach(b => trait(x, b)); } x.globalAlpha = f * .9; const s = o.u * (4 + 4 * k); x.drawImage(lueur('130 140 255'), o.x - s / 2, o.y - s / 2, s, s); } }); }
      for (let i = 0; i < 46 * n; i++) { const a = R(0, TAU), v = R(2, 10) * o.u, s = R(.05, .15) * o.u; L.push({ t0: R(0, .5), vie: R(.5, 1.3), x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, pas(g, dt) { vole(g, dt, 3.2, o.u * 5); }, dessine(x, g, k) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1 - k; x.drawImage(lueur('170 180 255'), g.x - s, g.y - s, 2 * s, 2 * s); } }); }
      return L;
    },
    artifice(o, n) { // des fusées, puis des bouquets qui retombent
      const L = [], T = ['255 196 92', '255 96 110', '120 190 255', '190 130 255', '130 255 200']; for (let b = 0; b < Math.round(4 * n); b++) { const X = o.x + R(-3.6, 3.6) * o.u * (b ? 1 : .2), Y = o.y + R(-3, .2) * o.u, t0 = b * .3, c = T[(b + (Math.random() * 5 | 0)) % 5], c2 = b % 2 ? '255 236 200' : c;
        L.push({ t0, vie: .34, dessine(x, g, k) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = .9; const y = Y + (1 - sort(k)) * o.u * 5, s = o.u * .5; x.drawImage(lueur('255 214 150'), X - s * .2, y - s / 2, s * .4, s * 2.6); } }, { t0: t0 + .33, vie: .5, dessine(x, g, k) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = Math.pow(1 - k, 2); const s = o.u * (3 + 4 * k); x.drawImage(lueur(c), X - s / 2, Y - s / 2, s, s); } });
        const N = 62; for (let i = 0; i < N; i++) { const a = R(0, TAU), z = Math.sqrt(1 - Math.pow(R(-1, 1), 2)), v = 7.2 * o.u * z * R(.86, 1.06), s = R(.06, .12) * o.u; L.push({ t0: t0 + .33, vie: R(1.1, 1.75), x: X, y: Y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ph: R(0, 9), pas(g, dt) { vole(g, dt, 2.7, o.u * 1.9); }, dessine(x, g, k, t) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = Math.pow(1 - k, .7) * (k > .55 ? .4 + .6 * Math.abs(Math.sin(t * 22 + g.ph)) : 1); const l = 1 + Math.hypot(g.vx, g.vy) / o.u * .55; x.translate(g.x, g.y); x.rotate(Math.atan2(g.vy, g.vx)); x.scale(l, 1); x.drawImage(lueur(k > .5 ? c2 : c), -s, -s, 2 * s, 2 * s); } }); } }
      return L;
    },
    lasers(o, n) { const T = ['255 47 159', '22 220 255', '164 91 255'], L = []; for (let i = 0; i < Math.round(6 * n); i++) { const c = T[i % 3], im = (r, e, x) => { x.lineWidth = e; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); }; L.push({ t0: i * .13, vie: 1.0, dessine(x, g, k) { x.globalCompositeOperation = 'lighter'; x.translate(o.x, o.y); const r = o.u * (.3 + 5.2 * sort(k)), f = Math.pow(1 - k, 1.2); for (const [e, a] of [[.42, .14], [.18, .4], [.05, 1]]) { x.globalAlpha = f * a; x.strokeStyle = e < .1 ? '#fff' : `rgb(${c})`; im(r, e * o.u, x); } } }); }
      for (let i = 0; i < 40 * n; i++) { const a = R(0, TAU), v = R(4, 13) * o.u, c = T[i % 3], s = R(.05, .11) * o.u; L.push({ t0: R(0, .5), vie: R(.6, 1.2), x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, pas(g, dt) { vole(g, dt, 1.6, 0); }, dessine(x, g, k) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1 - k; x.translate(g.x, g.y); x.rotate(Math.atan2(g.vy, g.vx)); x.scale(4, 1); x.drawImage(lueur(c), -s, -s, 2 * s, 2 * s); } }); }
      return L; }
  });
  const SON = { confettis: ['whoosh_leger', { vitesse: 1.2, v: .6 }], papillons: ['whoosh_leger', { vitesse: 1.3, v: .4 }], encre: ['whoosh_grave', { vitesse: .8, v: .5 }], tonnerre: ['whoosh_grave', { vitesse: .7, v: .9 }], artifice: ['whoosh_leger', { vitesse: .9, v: .7 }], lasers: ['whoosh_leger', { vitesse: 1.5, v: .6 }], braises: ['whoosh_leger', { vitesse: .7, v: .8 }], petales: ['whoosh_leger', { vitesse: 1.15, v: .55 }], plumes: ['whoosh_leger', { vitesse: .85, v: .6 }], cristal: ['whoosh_grave', { vitesse: 1.25, v: .55 }], etoiles: ['whoosh_grave', { vitesse: .9, v: .5 }] };

  const scenes = new Map(); // canvas → { grains, raf }
  function scene(cv) {
    let s = scenes.get(cv); if (s) return s; s = { L: [], raf: 0, der: 0, cv, plein: !cv }; scenes.set(cv, s);
    if (s.plein) { s.toile = document.createElement('canvas'); s.toile.className = 'k-vol'; document.body.append(s.toile); } else s.toile = cv;
    const mesure = () => { const w = s.plein ? innerWidth : cv.clientWidth, h = s.plein ? innerHeight : cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (s.w !== w || s.h !== h) { s.w = w; s.h = h; s.d = d; s.toile.width = w * d; s.toile.height = h * d; } };
    s.va = () => { if (!s.raf) { s.der = performance.now(); s.raf = requestAnimationFrame(tour); } }; mesure();
    function tour(t) {
      mesure(); const dt = Math.min(.04, (t - s.der) / 1000); s.der = t; const x = s.toile.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, s.toile.width, s.toile.height);
      s.L = s.L.filter(g => { const a = (t - g.ne) / 1000 - g.t0; if (a < 0) return true; const k = a / g.vie; if (k >= 1) return false; if (g.pas) g.pas(g, dt, a); x.setTransform(s.d, 0, 0, s.d, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; g.dessine(x, g, k, a); return true; });
      if (s.L.length && s.toile.isConnected) s.raf = requestAnimationFrame(tour); else { s.raf = 0; s.L = []; if (s.plein) { s.toile.remove(); } scenes.delete(cv); }
    }
    return s;
  }
  async function joue(id, depuis, force = 1, opt = {}) {
    const f = FABRIQUE[id]; if (!f) return; const im = !['petales', 'plumes', 'cristal'].includes(id) ? null : await atlas(); const s = scene(opt.canvas || null); let p = depuis;
    if (!p || p.getBoundingClientRect) { const r = p && p.getBoundingClientRect(); p = r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: s.w / 2, y: s.h * .42 }; }
    if (s.plein) p = { x: borne(p.x, 40, s.w - 40), y: borne(p.y, 80, s.h * .72) };
    const o = { x: p.x, y: p.y, u: opt.unite || borne(Math.min(s.w, s.h) * .115, 38, 72) }, ne = performance.now(); f(o, borne(force, .5, 2), im).forEach(g => { g.ne = ne; s.L.push(g); }); if (s.L.length > 900) s.L.splice(0, s.L.length - 900);
    if (opt.son !== false && typeof Sons !== 'undefined' && SON[id]) Sons.joue(...SON[id]); s.va(); return new Promise(ok => setTimeout(ok, 700));
  }
  return { joue, atlas, ids: Object.keys(FABRIQUE) };
})();
