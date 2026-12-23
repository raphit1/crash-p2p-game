'use strict';
/* =====================================================================
   SYMBOLES.JS — images et effets de la machine « La Nuit du Loup » (chargé avant machine.js)
   1. SlImg : les images rendues en 3D (public/img/sl), chargées seulement à l'ouverture du jeu
   2. NlFx  : la toile des particules (vent, planches, briques, paille, étincelles, fumée, pièces)
   ===================================================================== */
const SlImg = (() => {
  const D = '/img/sl/', src = n => D + n + '.webp';
  const NOM = { WO: 'Loup', VA: 'Vampire', OW: 'Hibou', CF: 'Cercueil', CD: 'Chandelier', A: 'As', K: 'Roi', Q: 'Dame', J: 'Valet', TE: 'Dix', NE: 'Neuf', WD: 'Pleine lune', HT: 'Lanterne', SW: 'Scie', GS: 'Scie dorée' };
  const img = (n, cl = '', alt = '') => `<img class="${cl}" src="${src(n)}" alt="${alt}" draggable="false">`;
  const garde = {}, charge = n => garde[n] || (garde[n] = new Promise(f => { const i = new Image(); i.onload = i.onerror = () => f(i); i.src = src(n); }));
  // d'abord ce qui se voit tout de suite, puis le reste quand le téléphone est tranquille
  const base = () => Promise.all([...Object.keys(NOM), 'flou'].map(charge));
  const suite = () => ['debris', 'maison-1', 'maison-2', 'maison-3', 'HTor', 'lame', 'souffle', 'chapeau', 'roue-1', 'pointeur', 't-tours', 't-roue', 't-scie', 't-chapeau', 't-manoir', 't-souffle', 't-beau', 't-gros'].forEach(charge);
  return { src, img, charge, base, suite, nom: k => NOM[k] || k };
})();

const NlFx = (() => {
  let cv = null, cx = null, W = 0, H = 0, D = 1, P = [], va = false, t0 = 0, ventFin = 0, ventDe = null, ventVers = null, ventReste = 0;
  const R = (a, b) => a + Math.random() * (b - a), calme = () => (typeof Leger !== 'undefined' && Leger.actif()) || matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* ----- petites images fabriquées une seule fois ----- */
  const cache = {};
  function tache(c) { // lueur ronde
    if (cache[c]) return cache[c]; const s = document.createElement('canvas'); s.width = s.height = 64; const x = s.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgb(${c} / 1)`); g.addColorStop(.35, `rgb(${c} / .45)`); g.addColorStop(1, `rgb(${c} / 0)`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return cache[c] = s;
  }
  function fumee(c) { // volute irrégulière
    const k = 'f' + c; if (cache[k]) return cache[k]; const s = document.createElement('canvas'); s.width = s.height = 128; const x = s.getContext('2d');
    for (let i = 0; i < 26; i++) { const a = R(0, 6.28), d = R(0, 34), r = R(12, 30), g = x.createRadialGradient(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 0, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r); g.addColorStop(0, `rgb(${c} / .13)`); g.addColorStop(1, `rgb(${c} / 0)`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
    return cache[k] = s;
  }
  let debris = null, piece = null;
  /* ----- moteur ----- */
  function taille() { if (!cv) return; const w = cv.clientWidth, h = cv.clientHeight; if (!w) return; D = Math.min(2, devicePixelRatio || 1); W = w; H = h; if (cv.width !== Math.round(w * D) || cv.height !== Math.round(h * D)) { cv.width = Math.round(w * D); cv.height = Math.round(h * D); } }
  function init(c) { if (cv) return; cv = c; cx = c.getContext('2d'); new ResizeObserver(taille).observe(c); taille(); SlImg.charge('debris').then(i => { if (i.naturalWidth) debris = i; }); piece = new Image(); piece.src = '/img/kit/piece-tourne.webp'; }
  const part = o => { if (P.length > 420) P.shift(); P.push(Object.assign({ vx: 0, vy: 0, g: 0, f: 1, ro: 0, dr: 0, s: 10, s1: null, a: 1, age: 0, vie: 1 }, o)); lance(); };
  function lance() { if (va || !cv) return; va = true; t0 = performance.now(); requestAnimationFrame(image); }
  function image(t) {
    const d = Math.min(.05, (t - t0) / 1000); t0 = t; cx.setTransform(D, 0, 0, D, 0, 0); cx.clearRect(0, 0, W, H);
    if (ventFin > t && ventDe) { ventReste += d * 62; while (ventReste > 1) { ventReste--; rafale(); } }
    P = P.filter(p => (p.age += d) < p.vie);
    for (const p of P) {
      if (p.age < 0) continue; const k = p.age / p.vie, fr = Math.pow(p.f, d * 60); p.vx *= fr; p.vy = p.vy * fr + p.g * d; if (p.onde) { p.vx += Math.sin(p.age * 5 + p.onde) * 60 * d; } p.x += p.vx * d; p.y += p.vy * d; p.ro += p.dr * d;
      const s = p.s1 === null ? p.s : p.s + (p.s1 - p.s) * (1 - Math.pow(1 - k, 2)); cx.globalAlpha = Math.max(0, p.a * (p.entre && k < p.entre ? k / p.entre : 1) * (k > .55 ? 1 - (k - .55) / .45 : 1)); cx.globalCompositeOperation = p.mode || 'source-over';
      if (p.trait) { cx.strokeStyle = p.trait; cx.lineWidth = p.s; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x - p.vx * .035, p.y - p.vy * .035); cx.stroke(); continue; }
      cx.save(); cx.translate(p.x, p.y);
      if (p.long) { cx.rotate(Math.atan2(p.vy, p.vx)); cx.drawImage(p.im, -s * p.long / 2, -s / 2, s * p.long, s); }
      else if (p.cel !== undefined) { cx.rotate(p.ro); cx.drawImage(p.im, p.cel % 5 * 128, (p.cel / 5 | 0) * 128, 128, 128, -s / 2, -s / 2, s, s); }
      else if (p.piece) { const c = Math.floor(p.age * p.piece + p.ro) & 15; cx.drawImage(p.im, c % 8 * 96, (c >> 3) * 96, 96, 96, -s / 2, -s / 2, s, s); }
      else { cx.rotate(p.ro); cx.drawImage(p.im, -s / 2, -s / 2, s, s); }
      cx.restore();
    }
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    if (P.length || ventFin > t) requestAnimationFrame(image); else { va = false; cx.clearRect(0, 0, W, H); }
  }
  /* ----- effets ----- */
  const place = el => { const a = el.getBoundingClientRect(), b = cv.getBoundingClientRect(); return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2, w: a.width, h: a.height }; };
  function etincelles(o, n = 12, c = '255 190 100', v = 220, g = 420) { if (calme()) return; for (let i = 0; i < n; i++) { const a = R(0, 6.28), k = v * R(.35, 1); part({ x: o.x, y: o.y, vx: Math.cos(a) * k, vy: Math.sin(a) * k - v * .35, g, f: .985, s: R(.8, 2), trait: `rgb(${c})`, mode: 'lighter', vie: R(.35, .85) }); } }
  function lueur(o, r = 120, c = '255 180 90', vie = .5, a = .8) { if (calme()) return; part({ x: o.x, y: o.y, im: tache(c), s: r * .5, s1: r * 2, a, mode: 'lighter', vie }); }
  function poussiere(o, n = 6, c = '150 135 118', r = 50, vx = 0) { if (calme()) return; for (let i = 0; i < n; i++) part({ x: o.x + R(-.3, .3) * o.w || o.x, y: o.y + R(-.1, .35) * (o.h || 0), vx: R(-40, 40) + vx, vy: R(-38, -6), f: .97, ro: R(0, 6), dr: R(-1, 1), im: fumee(c), s: r * R(.5, .9), s1: r * R(1.4, 2.3), a: R(.35, .75), vie: R(.6, 1.3) }); }
  // une maison éclate : paille, planches ou briques emportées par le vent
  function eclate(o, lv, n, dx = 220, dy = 60) {
    if (calme() || !debris) return; const cels = [[], [7, 8, 9, 8], [0, 1, 2, 3, 3], [4, 5, 6, 6]][lv];
    for (let i = 0; i < n; i++) { const a = R(0, 6.28), v = R(60, 260); part({ x: o.x + R(-.28, .28) * o.w, y: o.y + R(-.2, .3) * o.h, vx: Math.cos(a) * v + dx * R(.5, 1.3), vy: Math.sin(a) * v * .8 - R(60, 190) + dy, g: lv === 1 ? 210 : 760, f: lv === 1 ? .97 : .992, ro: R(0, 6), dr: R(-9, 9), im: debris, cel: cels[Math.random() * cels.length | 0], s: o.w * R(.18, lv === 3 ? .34 : .46), vie: R(.8, 1.7) }); }
    poussiere(o, lv === 3 ? 7 : 4, lv === 3 ? '168 118 100' : lv === 2 ? '140 122 104' : '196 160 100', o.w * .8, dx * .25);
  }
  // le souffle du loup : filets d'air glacé et volutes, de la gueule vers la grille
  function rafale() {
    const e = R(-.34, .34), dx = ventVers.x - ventDe.x, dy = ventVers.y - ventDe.y, a = Math.atan2(dy, dx) + e, v = R(520, 980), c = Math.random() < .5 ? '190 215 255' : '225 235 255';
    part({ x: ventDe.x + R(-6, 6), y: ventDe.y + R(-6, 6), vx: Math.cos(a) * v, vy: Math.sin(a) * v, f: .992, im: tache(c), long: R(16, 34), s: R(2.5, 7), s1: R(6, 16), a: R(.10, .34), mode: 'lighter', vie: R(.5, .95), entre: .12 });
    if (Math.random() < .42) part({ x: ventDe.x, y: ventDe.y, vx: Math.cos(a) * v * .55, vy: Math.sin(a) * v * .55, f: .985, ro: R(0, 6), dr: R(-2, 2), im: fumee('190 208 236'), s: 26, s1: R(130, 230), a: R(.25, .5), vie: R(.7, 1.3) });
    if (debris && Math.random() < .10) part({ x: ventDe.x, y: ventDe.y, vx: Math.cos(a) * v * .8, vy: Math.sin(a) * v * .8, f: .99, ro: R(0, 6), dr: R(-12, 12), im: debris, cel: 7 + (Math.random() * 2 | 0), s: R(12, 22), vie: 1 });
  }
  function vent(de, vers, ms) { if (calme()) return; ventDe = de; ventVers = vers; ventFin = performance.now() + ms; lance(); }
  function pieces(o, n = 24, v = 620) { if (calme() || !piece || !piece.naturalWidth) return; for (let i = 0; i < n; i++) { const a = R(-2.45, -.7); part({ x: o.x + R(-20, 20), y: o.y, vx: Math.cos(a) * v * R(.3, .85), vy: Math.sin(a) * v * R(.55, 1.05), g: 980, im: piece, piece: R(14, 30), ro: R(0, 16), s: R(16, 34), vie: R(1.2, 2.1), age: -i * .014 }); } }
  function braises(n = 26) { if (calme()) return; for (let i = 0; i < n; i++) part({ x: R(0, W), y: H * R(.55, 1.02), vx: R(-20, 30), vy: R(-130, -40), onde: R(0, 6), im: tache(Math.random() < .6 ? '255 150 60' : '255 205 130'), s: R(3, 8), a: R(.5, 1), mode: 'lighter', vie: R(1.4, 3.2), entre: .15, age: -R(0, .8) }); }
  const vide = () => { P = []; ventFin = 0; };
  return { init, taille, place, etincelles, lueur, poussiere, eclate, vent, pieces, braises, vide, calme };
})();
window.SlImg = SlImg; window.NlFx = NlFx;
