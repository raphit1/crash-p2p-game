'use strict';
/* =====================================================================
   POULET.JS — Chicken Road (affichage seulement : le serveur tire les voies mortelles et paie)
   Une autoroute la nuit sous la pluie, vue de dessus, un peu inclinée. Tout est peint dans #rtToile à partir d'images rendues en 3D
   (public/img/cr/) : chaussée, coq, voitures, plaques, barrières. Les phares éclairent vraiment la route : leurs lumières sont peintes
   sur une petite toile à part, multipliées par la carte des flaques (mouille.webp) puis ajoutées à l'image.
   Voie k (1..N) ; 0 = trottoir de départ, N+1 = le nid. Les voies avancent vers la droite, les voitures montent ou descendent.
   Fonctions appelées ailleurs : crInit(), crSync(), crStop() (app.js) ; crStart(), crGo(), crCash() (boutons).
   ===================================================================== */
const CR_MODES = { easy: { name: 'Facile', steps: 24, p: .12 }, medium: { name: 'Moyen', steps: 22, p: .20 }, hard: { name: 'Difficile', steps: 20, p: .33 } };
const crMult = (mode, k) => Math.floor(.985 / Math.pow(1 - CR_MODES[mode].p, k) * 100) / 100; // même formule que le serveur
const Route = (() => {
  const IMG = '/img/cr/', $id = id => document.getElementById(id), borne = (v, a, b) => v < a ? a : v > b ? b : v, hasard = (a, b) => a + Math.random() * (b - a), doux = k => k * k * (3 - 2 * k), dors = ms => new Promise(r => setTimeout(r, ms));
  const fr = (n, d) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }), x_ = m => '×' + (m >= 100 ? fr(m, 0) : m >= 10 ? fr(m, 1) : fr(m, 2)), ent = n => Math.floor(n).toLocaleString('fr-FR');
  const rm = matchMedia('(prefers-reduced-motion: reduce)'), calme = () => Leger.actif() || rm.matches, son = (n, o) => { if (typeof Sons !== 'undefined') try { return Sons.joue(n, o); } catch (e) {} };
  /*ATLAS*/const ATLAS = {fourgonA:{x:0,y:0,w:164,h:309,px:0.5,py:0.7111,m:2.331},fourgonB:{x:166,y:0,w:163,h:265,px:0.5031,py:0.6632,m:2.316},suvA:{x:331,y:0,w:160,h:227,px:0.5,py:0.6753,m:2.274},berlineA:{x:493,y:0,w:152,h:225,px:0.5,py:0.6458,m:2.16},coupeA:{x:647,y:0,w:156,h:219,px:0.5,py:0.6361,m:2.217},suvB:{x:0,y:311,w:160,h:215,px:0.5,py:0.6618,m:2.274},berlineB:{x:162,y:311,w:152,h:207,px:0.5,py:0.6295,m:2.16},coupeB:{x:316,y:311,w:156,h:205,px:0.5,py:0.6258,m:2.217},nid:{x:474,y:311,w:247,h:169,px:0.5061,py:0.5763,m:3.063},plaque:{x:723,y:311,w:190,h:117,px:0.5,py:0.5214,m:2.148},plaque1:{x:0,y:528,w:190,h:117,px:0.5,py:0.5214,m:2.148},barriere:{x:192,y:528,w:184,h:112,px:0.5,py:0.8132,m:2.32},plume1:{x:378,y:528,w:88,h:22,px:0.5,py:0.5455,m:0.917},plume0:{x:468,y:528,w:88,h:20,px:0.5,py:0.55,m:0.917},plume2:{x:558,y:528,w:88,h:20,px:0.5,py:0.5,m:0.917}};/*FIN*/
  const COQ = { cols: 5, l: 260, h: 260, px: .5406, py: .846, cadre: 2.7 }, MPV = 2.89, TROT = 4.36; // mètres par voie, largeur du trottoir
  const im = {}; let charge = null; const image = (cle, f) => new Promise(ok => { const i = new Image(); i.onload = () => { im[cle] = i; ok(); }; i.onerror = () => ok(); i.src = IMG + f; });
  const precharge = () => charge || (charge = Promise.all([image('coq', 'coq.webp'), image('objets', 'objets.webp'), image('route', 'chaussee.webp'), image('mouille', 'mouille.webp'), image('trottoir', 'trottoir.webp')]));

  let cv, cx, W = 0, H = 0, R = 1, V = 104, M = 36, raf = 0, t0 = 0, T = 0, visible = true, N = 24, mode = 'easy', ouvert = false, lum, lx, prochaine = 0;
  const coq = { x: 0, img: 10, voile: 1, saut: 0 }, cam = { x: 0, but: null, secousse: 0 }; let voitures = [], plumes = [], brume = [], pluie = [], ronds = [], voies = [], eclair = null;
  const bord = () => TROT * M, xVoie = k => k <= 0 ? bord() - 1.35 * M : k > N ? bord() + N * V + 1.75 * M : bord() + (k - .5) * V, monde = () => bord() * 2 + N * V, yP = () => H * .615, sens = k => ((k - 1) >> 1) % 2 ? -1 : 1; // 1 = vient vers nous
  const MODELES = ['berline', 'suv', 'coupe', 'fourgon'], LONG = { berline: 4.55, suv: 4.5, coupe: 4.45, fourgon: 5.2 };

  function mesure() {
    const s = $id('crStage'); if (!s) return; const b = s.getBoundingClientRect(); if (!b.width) return; const r = Math.min(window.devicePixelRatio || 1, 2); if (Math.abs(b.width - W) < .5 && Math.abs(b.height - H) < .5 && r === R) return;
    const avant = coq.x && V ? (coq.x - bord()) / V : null; W = b.width; H = b.height; R = r; cv.width = Math.round(W * R); cv.height = Math.round(H * R); V = Math.max(W < 700 ? 104 : 124, H * .2215); M = V / MPV; lum = lum || document.createElement('canvas'); lum.width = Math.ceil(W / 2); lum.height = Math.ceil(H / 2); lx = lum.getContext('2d');
    pluie = Array.from({ length: Math.round(borne(W * .24, 80, 190)) }, () => goutte(true)); ronds = Array.from({ length: Math.round(borne(W * .10, 34, 84)) }, () => rond(true)); if (avant !== null) { coq.x = bord() + avant * V; cam.x = vise(); }
  }
  const goutte = p => { const d = Math.random(); return { x: Math.random() * (W + 60) - 20, y: p ? Math.random() * H : -40, d, v: 620 + d * 560, l: 13 + d * 24 }; }, rond = p => ({ x: Math.random() * W + cam.x, y: Math.random() * H, t: T - (p ? Math.random() : 0), r: 2.4 + Math.random() * 4.6 });
  const vise = () => borne((cam.but === null ? coq.x : cam.but) - W * (W < 700 ? .34 : .30), 0, Math.max(0, monde() - W));
  function construis(m) { mode = m; N = CR_MODES[m].steps; voies = Array.from({ length: N + 2 }, () => ({ e: '', t: 0, b: 0 })); voitures = []; }

  /* ---------- lumières préparées une fois ---------- */
  let L = null; function lumieres() {
    if (L) return L; const toile = (l, h, f) => { const c = document.createElement('canvas'); c.width = l; c.height = h; f(c.getContext('2d'), l, h); return c; };
    const halo = (c, x, y, rx, ry, coul, a) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${coul},${a})`); g.addColorStop(.35, `rgba(${coul},${a * .42})`); g.addColorStop(1, `rgba(${coul},0)`); c.save(); c.translate(x, y); c.scale(rx, ry); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); };
    L = { // faisceau : deux nappes blanches devant la voiture ; reflet : traînée verticale sous chaque feu, comme sur une route trempée
      faisceau: toile(128, 256, (c, l, h) => { c.globalCompositeOperation = 'lighter'; halo(c, l * .36, h * .30, l * .34, h * .34, '255,232,196', .75); halo(c, l * .64, h * .30, l * .34, h * .34, '255,232,196', .75); halo(c, l * .5, h * .46, l * .5, h * .54, '255,222,176', .42); }),
      blanc: toile(32, 256, (c, l, h) => { c.globalCompositeOperation = 'lighter'; halo(c, l / 2, h * .16, l * .5, h * .16, '255,246,228', 1); halo(c, l / 2, h * .36, l * .40, h * .62, '255,232,200', .80); }),
      rouge: toile(32, 256, (c, l, h) => { c.globalCompositeOperation = 'lighter'; halo(c, l / 2, h * .14, l * .5, h * .14, '255,70,40', 1); halo(c, l / 2, h * .34, l * .42, h * .60, '255,26,14', .85); }),
      brume: toile(64, 64, (c, l, h) => halo(c, l / 2, h / 2, l / 2, h / 2, '196,206,224', .5)), flash: toile(256, 256, (c, l, h) => halo(c, l / 2, h / 2, l / 2, h / 2, '255,246,226', 1)), ambre: toile(128, 128, (c, l, h) => halo(c, l / 2, h / 2, l / 2, h / 2, '255,158,54', .9))
    }; return L;
  }

  /* ---------- circulation ---------- */
  function ajoute(k, o = {}) { const s = o.s || sens(k), m = o.m || MODELES[Math.random() * 3.35 | 0], h = LONG[m] * M * .80; const v = Object.assign({ k, s, m, y: s > 0 ? -h : H + h, v: hasard(1.5, 2.3) * H * .42, h, t: T, frein: 0, br: 0 }, o); voitures.push(v); return v; }
  const barriereY = (k) => yP() + (sens(k) > 0 ? -.98 : 1.16) * V * .66;
  function trafic(dt) {
    const step = S.crStep, act = !!(S.crState && S.crState.active);
    if (!calme() && !document.hidden && T > prochaine) {
      prochaine = T + hasard(.22, .62); const a = Math.max(1, Math.floor((cam.x - bord()) / V)), b = Math.min(N, Math.ceil((cam.x + W - bord()) / V) + 1), c = [];
      for (let k = a; k <= b; k++) { if (k === step + 1 || (k === step && !act) || (S.crDead && k === step + 1)) continue; const f = voies[k].e === 'barriere', n = voitures.filter(v => v.k === k); if (n.length >= (f ? 1 : 2) || n.some(v => v.s > 0 ? v.y < v.h * 1.3 : v.y > H - v.h * 1.3)) continue; if (f && Math.random() < .72) continue; c.push(k); }
      if (c.length && voitures.length < (W < 700 ? 8 : 13)) ajoute(c[Math.random() * c.length | 0]);
    }
    for (const v of voitures) {
      let cible = v.v; const ba = voies[v.k] && voies[v.k].e === 'barriere' && !v.folle;
      if (ba) { const stop = barriereY(v.k) - v.s * (v.h * .5 + 8), reste = (stop - v.y) * v.s; if (reste > -v.h * .35) { cible = Math.max(0, Math.min(v.v, reste * 3.2)); if (reste < 1.5) cible = 0; } }
      const d = voitures.find(q => q !== v && q.k === v.k && (q.y - v.y) * v.s > 0 && (q.y - v.y) * v.s < v.h * 1.25 && !v.folle); if (d) cible = Math.min(cible, Math.max(0, d.vv || 0));
      const av = v.vv === undefined ? v.v : v.vv; v.vv = av + (cible - av) * Math.min(1, dt * (cible < av ? 9 : 2.4)); v.br += ((cible < av - 20 || v.vv < 8 ? 1 : 0) - v.br) * Math.min(1, dt * 10); v.y += v.vv * v.s * dt;
      if (!calme() && v.vv > 90) { v.g = (v.g || 0) + dt * v.vv / 26; while (v.g > 1) { v.g--; brume.push({ x: xVoie(v.k) + (Math.random() < .5 ? -1 : 1) * M * hasard(.45, .95), y: v.y - v.s * v.h * .42, vx: hasard(-14, 14), vy: -v.s * hasard(6, 30) + v.vv * v.s * .10, t: T, d: hasard(.35, .8), r: hasard(7, 17) }); } }
    }
    voitures = voitures.filter(v => v.s > 0 ? v.y < H + v.h * 1.2 : v.y > -v.h * 1.2); if (brume.length > 190) brume.splice(0, brume.length - 190);
  }

  /* ---------- dessin ---------- */
  const objet = (c, n, x, y, e, al = 1, comp) => { const a = ATLAS[n]; if (!a || !im.objets) return; const l = a.m * M * e, h = l * a.h / a.w; c.globalAlpha = al; if (comp) c.globalCompositeOperation = comp; c.drawImage(im.objets, a.x, a.y, a.w, a.h, x - l * a.px, y - h * a.py, l, h); c.globalAlpha = 1; if (comp) c.globalCompositeOperation = 'source-over'; };
  function fond() {
    const c = cx, x0 = bord() - cam.x, lt = V * 4; c.fillStyle = '#07080b'; c.fillRect(0, 0, W, H); const I = im.route; if (!I) return; const ht = lt * I.height / I.width, y0 = (H - ht) / 2;
    for (let i = Math.max(0, Math.floor(-x0 / lt)); i * 4 < N && x0 + i * lt < W; i++) { const nv = Math.min(4, N - i * 4); c.drawImage(I, 0, 0, I.width * nv / 4, I.height, x0 + i * lt, y0, lt * nv / 4 + .6, ht); }
    const t = im.trottoir; if (t) { const l = TROT * M, k = l / t.width, h = t.height * k; if (x0 > 0) c.drawImage(t, x0 - l, (H - h) / 2, l + .5, h); const x1 = x0 + N * V; if (x1 < W) { c.save(); c.translate(x1 + l, 0); c.scale(-1, 1); c.drawImage(t, 0, (H - h) / 2, l + .5, h); c.restore(); } }
  }
  function lueurs() { // lumières des phares sur la route mouillée
    if (!lx) return; const c = lx, q = lumieres(), e = .5; c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = '#000'; c.fillRect(0, 0, lum.width, lum.height); c.globalCompositeOperation = 'lighter';
    for (const v of voitures) {
      const x = (xVoie(v.k) - cam.x) * e, m = M * e; if (x < -V || x > lum.width + V) continue; const y = v.y * e, h = v.h * e; if (v.s > 0) { c.globalAlpha = .95; c.drawImage(q.faisceau, x - m * 1.35, y + h * .30, m * 2.7, m * 5.0); for (const d of [-1, 1]) { c.globalAlpha = .95; c.drawImage(q.blanc, x + d * m * .66 - m * .26, y + h * .30, m * .52, m * 5.4); } }
      else { c.globalAlpha = .42; c.save(); c.translate(x, y - h * .42); c.scale(1, -1); c.drawImage(q.faisceau, -m * 1.35, 0, m * 2.7, m * 4.4); c.restore(); const f = .62 + .5 * v.br; for (const d of [-1, 1]) { c.globalAlpha = Math.min(1, f); c.drawImage(q.rouge, x + d * m * .62 - m * .30, y + h * .34, m * .60, m * (3.2 + 1.4 * v.br)); } }
    }
    const s = S.crStep + 1, x = (xVoie(s) - cam.x) * e; if (S.crState && S.crState.active && s <= N) { c.globalAlpha = .50 + .14 * Math.sin(T * 3.4); c.drawImage(q.ambre, x - V * .62 * e, yP() * e - V * .30 * e, V * 1.24 * e, V * .95 * e); }
    for (const [k, b] of voies.entries()) if (b.e === 'barriere' && b.b > .9) { const bx = (xVoie(k) - cam.x) * e, by = barriereY(k) * e; if (bx < -V || bx > lum.width + V) continue; for (const d of [-1, 1]) { const f = .5 + .5 * Math.sin(T * 5.5 + d * 1.57 + k); c.globalAlpha = .75 * f * f; c.drawImage(q.ambre, bx + d * M * .45 - M * .55, by - M * .1, M * 1.1, M * 2.4); } }
    if (eclair) { c.globalAlpha = eclair.a; c.drawImage(q.flash, (eclair.x - cam.x - V * 1.8) * e, (yP() - V * 1.1) * e, V * 3.6 * e, V * 2.9 * e); }
    c.globalAlpha = 1; const I = im.mouille; if (I && !Leger.actif()) { c.globalCompositeOperation = 'multiply'; const x0 = (bord() - cam.x) * e, lt = V * 4 * e, ht = lt * I.height / I.width; for (let i = Math.floor(-x0 / lt); x0 + i * lt < lum.width; i++) c.drawImage(I, x0 + i * lt, (lum.height - ht) / 2, lt + .6, ht); }
    cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = 1; cx.drawImage(lum, 0, 0, W, H); cx.globalCompositeOperation = 'source-over';
  }
  function plaque(k) {
    const b = voies[k], x = xVoie(k) - cam.x, y = yP(), act = !!(S.crState && S.crState.active), suite = act && k === S.crStep + 1; if (x < -V || x > W + V) return; const c = cx; objet(c, suite ? 'plaque1' : 'plaque', x, y, 1, 1); { const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(4,5,8,.78)'); g.addColorStop(.82, 'rgba(4,5,8,.66)'); g.addColorStop(1, 'rgba(4,5,8,0)'); c.save(); c.translate(x, y - M * .05); c.scale(M * .76, M * .45); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); }
    if (b.e === 'mort') { c.globalCompositeOperation = 'lighter'; c.globalAlpha = .55; const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(255,40,24,.85)'); g.addColorStop(1, 'rgba(255,20,10,0)'); c.save(); c.translate(x, y); c.scale(V * .52, V * .31); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    if (Math.abs(coq.x - xVoie(k)) < V * .3 && coq.voile > .5) return; const t = x_(crMult(mode, k)); c.font = `400 ${Math.round(V * (t.length > 5 ? .150 : .168))}px Anton, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(x, y + 1); c.scale(1, .86); c.fillStyle = suite ? '#fff3dc' : k <= S.crStep && !S.crDead ? 'rgba(255,214,160,.62)' : 'rgba(226,232,244,.70)'; if (suite) { c.shadowColor = 'rgba(255,150,40,.9)'; c.shadowBlur = 9 * R; } c.fillText(t, 0, 0); c.restore();
  }
  function barriere(k) { const b = voies[k]; if (b.e !== 'barriere') return; const x = xVoie(k) - cam.x; if (x < -V || x > W + V) return; const y = barriereY(k), u = 1 - b.b, dz = u * V * 1.9; cx.globalAlpha = .5 * b.b; cx.fillStyle = '#000'; cx.beginPath(); cx.ellipse(x, y + 2, V * .44, V * .07, 0, 0, 7); cx.fill(); objet(cx, 'barriere', x, y - dz, .92, Math.min(1, b.b * 3)); const c = cx; if (b.b > .9) { c.globalCompositeOperation = 'lighter'; for (const d of [-1, 1]) { const f = .5 + .5 * Math.sin(T * 5.5 + d * 1.57 + k); c.globalAlpha = f * f * .9; c.drawImage(lumieres().ambre, x + d * V * .295 - V * .16, y - V * .37 - V * .16, V * .32, V * .32); } c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; } }
  function voiture(v) {
    const c = cx, x = xVoie(v.k) - cam.x; if (x < -V * 1.2 || x > W + V * 1.2) return; const n = v.m + (v.s > 0 ? 'A' : 'B'), a = ATLAS[n]; if (!a) return; const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(.7, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.translate(x, v.y + M * .28); c.scale(M * 1.12, v.h * .54); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
    if (!calme() && v.vv > 160) for (let i = 3; i >= 1; i--) objet(c, n, x, v.y - v.s * i * v.vv * .0085, 1, .13); objet(c, n, x, v.y, 1);
    c.globalCompositeOperation = 'lighter'; const q = lumieres(), h = v.h; if (v.s > 0) for (const d of [-1, 1]) { c.globalAlpha = .55; c.drawImage(q.flash, x + d * M * .64 - M * .62, v.y + h * .30 - M * .62, M * 1.24, M * 1.24); } else if (v.br > .05) for (const d of [-1, 1]) { c.globalAlpha = v.br * .75; c.drawImage(q.rouge, x + d * M * .62 - M * .5, v.y + h * .26 - M * .2, M, M * 1.5); } c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  }
  function dessineCoq() {
    if (coq.voile <= 0 || !im.coq) return; const c = cx, e = V * 1.30, x = coq.x - cam.x, y = yP() + V * .05, n = coq.img, sx = n % COQ.cols * COQ.l, sy = (n / COQ.cols | 0) * COQ.h, pose = (al, s) => { c.save(); c.globalAlpha = al * coq.voile; c.translate(x, y - (s > 0 ? coq.saut : -coq.saut * .4)); c.scale(1, s); c.drawImage(im.coq, sx, sy, COQ.l, COQ.h, -e * COQ.px, -e * COQ.py, e, e); c.restore(); };
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(0,0,0,.72)'); g.addColorStop(.5, 'rgba(0,0,0,.38)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.globalAlpha = coq.voile * (1 - coq.saut / V); c.translate(x - e * .03, y); c.scale(e * .33, e * .11); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); if (!calme()) pose(.12, -.5); pose(1, 1);
    let p = 0; for (const v of voitures) if (v.s > 0 && Math.abs(xVoie(v.k) - coq.x) < V * 1.4) { const d = yP() - v.y; if (d > 0 && d < H * .5) p = Math.max(p, (1 - d / (H * .5)) * (1 - Math.abs(xVoie(v.k) - coq.x) / (V * 1.4))); } if (p > .03) { c.globalCompositeOperation = 'lighter'; pose(p * .55, 1); c.globalCompositeOperation = 'source-over'; } // éclairé par les phares qui passent
    c.globalAlpha = 1;
  }
  function temps_(dt) {
    const c = cx, q = lumieres(); for (const b of brume) { b.x += b.vx * dt; b.y += b.vy * dt; } brume = brume.filter(b => T - b.t < b.d); c.globalCompositeOperation = 'lighter'; for (const b of brume) { const k = (T - b.t) / b.d, r = b.r * (1 + 1.9 * k); c.globalAlpha = (1 - k) * .26; c.drawImage(q.brume, b.x - cam.x - r, b.y - r * .8, r * 2, r * 1.6); } c.globalCompositeOperation = 'source-over';
    for (const p of plumes) { const f = Math.exp(-dt * 2.3); p.vx = p.vx * f + Math.sin(T * 3 + p.ph) * 26 * dt; p.vz = p.vz * f - 120 * dt * (p.z > 0 ? 1 : 0); p.x += p.vx * dt; p.y += p.vy * dt; p.vy *= f; p.z += Math.max(p.vz, -34) * dt; if (p.z <= 0) { p.z = 0; p.vx *= .8; p.vy *= .8; } else p.a += p.w * dt * (1 + Math.sin(T * 4 + p.ph)); const k = (T - p.t) / p.d; if (k < 1) { const a = ATLAS['plume' + p.n]; if (a) { const l = p.l, h = l * a.h / a.w; c.save(); c.globalAlpha = Math.min(1, (1 - k) * 2.5); c.translate(p.x - cam.x, p.y - p.z); c.rotate(p.a); c.scale(1, .55 + .45 * Math.abs(Math.cos(T * 2.2 + p.ph))); c.drawImage(im.objets, a.x, a.y, a.w, a.h, -l / 2, -h / 2, l, h); c.restore(); } } } plumes = plumes.filter(p => T - p.t < p.d); c.globalAlpha = 1;
    if (calme()) return; c.strokeStyle = 'rgba(206,218,240,1)'; c.lineWidth = .8; for (const r of ronds) { const k = (T - r.t) / .55; if (k > 1) { Object.assign(r, rond(false)); continue; } c.globalAlpha = (1 - k) * .30; c.beginPath(); c.ellipse(r.x - cam.x, r.y, r.r * (.3 + k), r.r * (.3 + k) * .58, 0, 0, 7); c.stroke(); }
    c.lineCap = 'round'; for (const g of pluie) { g.y += g.v * dt; g.x -= g.v * .085 * dt; if (g.y > H + 30) Object.assign(g, goutte(false)); c.globalAlpha = .10 + .17 * g.d; c.lineWidth = .6 + g.d * .8; c.beginPath(); c.moveTo(g.x, g.y); c.lineTo(g.x + g.l * .085, g.y - g.l); c.stroke(); } c.globalAlpha = 1;
  }
  function image_(dt) {
    const c = cx; c.setTransform(R, 0, 0, R, 0, 0); if (cam.secousse > 0) c.translate(hasard(-6, 6) * cam.secousse, hasard(-5, 5) * cam.secousse); c.imageSmoothingEnabled = true; fond(); if (!im.objets) return; lueurs();
    for (let k = 1; k <= N; k++) plaque(k); if (xVoie(N + 1) - cam.x < W + 200) { objet(c, 'nid', xVoie(N + 1) + M * .45 - cam.x, yP() - V * .02, 1.05); c.globalCompositeOperation = 'lighter'; c.globalAlpha = .34 + .08 * Math.sin(T * 2); c.drawImage(lumieres().ambre, xVoie(N + 1) + M * .45 - cam.x - V, yP() - V * 1.25, V * 2, V * 2); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
    const y = yP(), Q = []; for (const v of voitures) Q.push([v.y + v.h * .42, () => voiture(v)]); for (let k = 1; k <= N; k++) if (voies[k].e === 'barriere') Q.push([barriereY(k) + 2, () => barriere(k)]); Q.push([y + 6, dessineCoq]); Q.sort((a, b) => a[0] - b[0]).forEach(q => q[1]());
    temps_(dt); if (eclair) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, eclair.a); const r = V * 1.7; c.drawImage(lumieres().flash, eclair.x - cam.x - r, yP() - V * .4 - r, r * 2, r * 2); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(5,6,10,.80)'); g.addColorStop(.24, 'rgba(5,6,10,.12)'); g.addColorStop(.8, 'rgba(5,6,10,0)'); g.addColorStop(1, 'rgba(5,6,10,.42)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  }

  /* ---------- boucle ---------- */
  const anims = new Set(), anime = (ms, f) => new Promise(ok => { anims.add({ d: T, ms: ms / 1000, f, ok, g: S.crGen }); relance(); }), vivant = () => anims.size || plumes.length || voitures.length || eclair || cam.secousse > 0 || Math.abs(cam.x - vise()) > .5 || voies.some(v => v.e === 'barriere' && v.b < 1);
  function tour(ts) {
    raf = 0; if (S.view !== 'cr') { ouvert = false; return; } if (ts - t0 < 9) return relance(); const dt = Math.min(.05, (ts - t0) / 1000 || .016); t0 = ts; T += dt;
    if (!document.hidden && (visible || anims.size)) {
      for (const a of [...anims]) { if (a.g !== S.crGen) { anims.delete(a); a.ok(false); continue; } const k = Math.min(1, (T - a.d) / a.ms); a.f(k); if (k >= 1) { anims.delete(a); a.ok(true); } }
      trafic(dt); cam.x += (vise() - cam.x) * (1 - Math.exp(-dt * 6.5)); cam.secousse = Math.max(0, cam.secousse - dt * 1.9); for (const v of voies) if (v.e === 'barriere' && v.b < 1) { const k = Math.min(1, (T - v.t) / .42); v.b = k < .62 ? Math.pow(k / .62, 2) : 1 - .09 * Math.sin((k - .62) / .38 * 3.14); if (k >= 1) v.b = 1; }
      if (coq.voile && !anims.size && !calme()) coq.img = (T % 7.3) > 6.4 ? 11 : 10; image_(dt);
    }
    if (!calme() || vivant()) relance();
  }
  const relance = () => { if (!raf && S.view === 'cr') raf = requestAnimationFrame(tour); };

  /* ---------- gestes ---------- */
  async function court(k, d = 330) {
    const a = coq.x, b = xVoie(k), n = Math.max(1, Math.round(Math.abs(b - a) / V)); if (S.crPending > 1) d = Math.max(190, d / (1 + .35 * (S.crPending - 1))); let pas = 0; coq.voile = 1;
    const ok = await anime(d * Math.min(n, 2), u => { const e = u < .5 ? 2 * u * u * .9 + u * .1 : 1 - Math.pow(2 - 2 * u, 2) / 2 * .9 - (1 - u) * .1; coq.x = a + (b - a) * e; coq.img = u >= 1 ? 10 : Math.floor(u * 10 * n) % 10; coq.saut = Math.abs(Math.sin(u * n * 6.28)) * V * .035; const q = Math.floor(u * 2 * n); if (q > pas || u === 0) { pas = q; son('pas_route', { v: .55, vitesse: 1.1 }); } });
    coq.saut = 0; if (ok) { coq.x = b; coq.img = 10; } return ok;
  }
  const envole = (x, n, f = 1) => { if (calme()) n = n / 3 | 0; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = hasard(30, 260) * f; plumes.push({ x: x + hasard(-14, 14), y: yP() + hasard(-4, 8), z: hasard(14, 46), vx: Math.cos(a) * v, vy: Math.sin(a) * v * .45, vz: hasard(40, 250) * f, a: hasard(0, 6), w: hasard(-3, 3), ph: hasard(0, 6), t: T, d: hasard(1.7, 3.4), l: V * hasard(.26, .46), n: Math.random() * 3 | 0 }); } };
  async function percute(k, g) { // la voiture surgit pleins phares, un éclair, des plumes : rien d'autre
    const s = sens(k), v = ajoute(k, { folle: true, s, m: MODELES[(k * 7) % 4] }); voitures = voitures.filter(q => q === v || q.k !== k); v.y = s > 0 ? yP() - H * .95 : yP() + H * .80; v.v = v.vv = H * 2.7; son('voiture_passe', { v: 1, vitesse: 1.15 }); if (!eclair) eclair = { x: xVoie(k), a: 0 };
    const D = Math.abs(yP() - v.y) - v.h * .42, d = D / v.v * 1000; const ok = await anime(d, u => { if (eclair) eclair.a = Math.pow(u, 3) * .95; }); if (!ok || g !== S.crGen) { eclair = null; return; }
    son('choc', { v: 1 }); coq.voile = 0; cam.secousse = 1; envole(xVoie(k), 34); voies[k].e = 'mort'; v.v = H * 1.5; await anime(460, u => { if (eclair) eclair.a = (1 - u) * (1 - u); }); eclair = null;
  }
  async function chante() { for (const [i, d] of [[12, 90], [13, 90], [14, 640], [13, 90], [12, 90]]) { const ok = await anime(d, () => { coq.img = i; }); if (!ok) return; if (i === 14) continue; if (i === 13) son('poule', { v: .9, vitesse: .82 }); } coq.img = 10; }
  async function montre(k, g) { // après l'encaissement : la caméra va voir la voie qui aurait été mortelle
    if (!k || !voies[k]) return; cam.but = xVoie(k); relance(); const loin = Math.abs(xVoie(k) - coq.x) > W * .5; await dors(loin ? 620 : 300); if (g !== S.crGen) return; const v = ajoute(k, { folle: true }); voitures = voitures.filter(q => q === v || q.k !== k); v.v = v.vv = H * 2.1; son('voiture_passe', { v: .9 }); await dors(Math.abs(yP() - v.y) / v.v * 1000); if (g !== S.crGen) return; voies[k].e = 'mort'; cam.secousse = .22; await dors(1150); if (g !== S.crGen) return; cam.but = null; }
  return { coq, cam, x_, ent, dors, court, percute, chante, montre, envole, relance, mesure, precharge, construis, son, mise: null, voies: () => voies, mode: () => mode, temps: () => T, xVoie,
    pose(k) { coq.x = xVoie(k); coq.voile = 1; coq.img = 10; coq.saut = 0; },
    barre(k, vite) { const v = voies[k]; if (v && v.e !== 'barriere') { v.e = 'barriere'; v.t = T; v.b = vite ? 1 : 0; if (!vite) son('pas_route', { v: .8, vitesse: .6, delai: .22 }); } },
    vide() { anims.forEach(a => a.ok(false)); anims.clear(); eclair = null; cam.but = null; plumes = []; voies.forEach(v => { v.e = ''; v.b = 0; }); voitures = voitures.filter(v => !v.folle); },
    resultat(html, cls, ms = 3400) { const t = $id('crToast'); t.innerHTML = html; t.className = 'rt-resultat la ' + cls; clearTimeout(Route._t); Route._t = setTimeout(() => t.classList.remove('la'), ms); },
    prepare() { if (cv) return; cv = $id('rtToile'); cx = cv.getContext('2d', { alpha: false }); new ResizeObserver(() => { mesure(); relance(); }).observe($id('crStage')); if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[e.length - 1].isIntersecting; }).observe($id('crStage')); precharge().then(relance); if (document.fonts) document.fonts.load('400 16px Anton').then(relance).catch(() => {}); Bus.sur('leger', relance); document.addEventListener('visibilitychange', () => { if (!document.hidden) relance(); }); },
    ouvre() { if (!ouvert) { ouvert = true; t0 = performance.now(); mesure(); cam.x = vise(); } relance(); }, ferme() { voitures = []; brume = []; plumes = []; } };
})();

/* ---------- Le jeu : clics, réponses du serveur, file d'animations (on peut enchaîner « Avancer » sans attendre) ---------- */
const crN = () => CR_MODES[S.crBuilt || 'easy'].steps;
function crBuild(m) { S.crBuilt = m; Route.construis(m); Route.pose(0); }
function crInfo() { const m = CR_MODES[S.crMode]; $('crInfo').textContent = `${m.steps} voies, jusqu'à ${Route.x_(crMult(S.crMode, m.steps))}`; document.querySelectorAll('#crModes button').forEach(b => { const la = b.dataset.m === S.crMode; b.classList.toggle('on', la); b.setAttribute('aria-pressed', la); }); }
const crLibelle = () => setH($('crStartBtn'), `<span>Lancer la traversée</span><small>${Route.mise ? 'mise ' + Route.ent(Route.mise.valeur()) + ', ' : ''}première voie à ${Route.x_(crMult(S.crMode, 1))}</small>`);
function crControls() {
  const st = S.crState, act = !!(st && st.active), mode = act ? st.mode : S.crMode, N = CR_MODES[mode].steps, k = S.crStep, m = act && k > 0 ? crMult(mode, k) : 0, suite = act && k < N ? crMult(mode, k + 1) : 0;
  show('crStartBtn', !act); show('crGoBtn', act); show('crCashBtn', act); $('crCashBtn').disabled = !(act && k > 0);
  crLibelle(); setH($('crCashBtn'), m ? `<span>${Route.ent(st.bet * m)} ${Kit.icone('jeton')}</span><small>Encaisser</small>` : '<span>Encaisser</span><small>dès la 1re voie</small>'); setH($('crGoBtn'), `<span>Avancer</span><small>${suite ? 'vers ' + Route.x_(suite) : 'le nid'}</small>`);
  setH($('rtGain'), m ? `<b>${Route.x_(m)}</b><span>${Route.ent(st.bet * m)} ${Kit.icone('jeton')}</span>` : ''); $('rtGain').classList.toggle('la', !!m); $('rtFil').style.transform = `scaleX(${act ? k / N : 0})`;
  if (Route.mise) Route.mise.actif(!act); document.querySelectorAll('#crModes button').forEach(b => { b.disabled = act; }); $('crStatus').textContent = act ? (k ? `Voie ${k} sur ${N}` : 'Prêt à traverser') : `${Math.round(CR_MODES[S.crMode].p * 100)} % de risque à chaque voie`; Route.relance();
}
function crSync() {
  if (S.view !== 'cr' || S.crPending > 0 || S.crWait) return; const st = S.crState, act = !!(st && st.active);
  if (act && st.mode !== S.crBuilt) { S.crMode = st.mode; crBuild(st.mode); crInfo(); }
  if (act) { S.crStep = st.step; Route.pose(st.step); for (let k = 1; k <= st.step; k++) Route.barre(k, true); } crControls();
}
const crChain = fn => { const g = S.crGen; S.crPending++; S.crP = S.crP.then(() => g === S.crGen ? fn(g) : null).catch(() => {}).then(() => { if (g === S.crGen && --S.crPending === 0) crSync(); }); };
function crReset() { S.crGen++; S.crPending = 0; S.crP = Promise.resolve(); S.crWait = false; S.crPick = 0; S.crDead = false; S.crStep = 0; Route.vide(); if (S.crBuilt !== S.crMode) crBuild(S.crMode); else Route.pose(0); $('crToast').classList.remove('la'); $('crHash').textContent = 'En attente'; $('crProof').textContent = ''; }
function crHistPush(win, t) { S.crHist.unshift({ win, t }); S.crHist.length = Math.min(S.crHist.length, 12); setH($('crHist'), S.crHist.map(h => `<span class="rt-p ${h.win ? 'bon' : ''}">${h.t}</span>`).join('')); }
function crInit() {
  if (!Route.mise) { Route.mise = Kit.mise($('rtMise'), { id: 'crBetAmount', defaut: 50, etiquette: 'Ta mise', onChange: () => crLibelle() }); $('crModes').innerHTML = Object.entries(CR_MODES).map(([id, m]) => `<button type="button" data-m="${id}"><b>${m.name}</b><small>${Math.round(m.p * 100)} % par voie</small></button>`).join(''); $('crModes').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || (S.crState && S.crState.active)) return; crReset(); S.crMode = b.dataset.m; crBuild(S.crMode); crInfo(); crControls(); }); }
  Route.prepare(); Route.mesure(); if (S.crBuilt !== S.crMode) crBuild(S.crMode); Route.ouvre(); if (!(S.crState && S.crState.active)) { S.crStep = 0; S.crDead = false; Route.pose(0); } crInfo(); crSync(); crControls();
}
const crStop = () => { S.crGen++; S.crPending = 0; S.crP = Promise.resolve(); Route.vide(); Route.ferme(); }; // la file est vidée : au retour, l'état du serveur fait foi
function crStart() {
  const amount = parseInt($('crBetAmount').value); if (!amount || amount <= 0) return czToast('Entre une mise valide !'); if (S.crState && S.crState.active) return; if (S.crStarting && Date.now() - S.crStarting < 3000) return; // départ déjà demandé
  S.crStarting = Date.now(); crReset(); S.crBet = amount; sound('bet'); socket.emit('cr-start', { roomCode: S.code, amount, mode: S.crMode }); if (innerWidth < 1000) { const t = $('crStage').getBoundingClientRect(); if (t.top < 60 || t.bottom > innerHeight) window.scrollTo({ top: 0, behavior: 'smooth' }); }
}
function crGo() { // l'appui part tout de suite au serveur et le coq court déjà
  const st = S.crState; if (S.crWait || !st || !st.active || S.crStep >= CR_MODES[st.mode].steps) return; const pick = S.crPick = S.crStep + 1; S.crWait = true; socket.emit('cr-step', { roomCode: S.code }); crChain(() => Route.court(pick)); setTimeout(() => { if (S.crWait && S.crPick === pick) { S.crWait = false; crSync(); } }, 2500);
}
const crCash = () => { if (!S.crWait && S.crState && S.crState.active && S.crStep > 0) socket.emit('cr-cashout', { roomCode: S.code }); };
socket.on('error-message', () => { S.crStarting = 0; });
socket.on('cr-started', d => { S.crStarting = 0; S.crState = { active: true, bet: S.crBet, mode: S.crMode, step: 0 }; S.crStep = 0; $('crHash').textContent = d.hash; crControls(); });
socket.on('cr-result', d => {
  S.crWait = false; const st = S.crState, mode = st ? st.mode : S.crMode, mise = st ? st.bet : 0, N = CR_MODES[mode].steps, fin = () => { if (S.crState) S.crState.active = false; crControls(); }; // le bouton « Lancer » revient tout de suite
  if (d.seed) $('crProof').textContent = `Graine révélée : ${d.seed}. Son SHA-256 redonne l'empreinte ci-dessus. La voie k est mortelle si HMAC-SHA256(graine, « step:k ») est sous ${String(CR_MODES[mode].p).replace('.', ',')}.`;
  const gain = (t, suite = '') => Route.resultat(`<small>${t}</small><b>+${Route.ent(d.winnings)} ${Kit.icone('jeton')}</b><small>${suite || Route.x_(d.multiplier)}</small>`, 'bon', 4200);
  if (d.cashout) {
    fin(); crHistPush(true, Route.x_(d.multiplier)); if (S.view !== 'cr') return; const loin = d.deadlyAt ? d.deadlyAt - d.step : 0;
    return crChain(async g => { sound('win'); gain('Encaissé', d.deadlyAt == null ? 'Tu pouvais aller jusqu\'au nid' : loin === 1 ? 'La voie suivante était mortelle' : `La voie ${d.deadlyAt} était mortelle`); Route.chante(); await Route.dors(560); if (g === S.crGen) await Route.montre(d.deadlyAt, g); });
  }
  if (d.success) {
    S.crStep = d.step; if (d.completed) { fin(); crHistPush(true, Route.x_(d.multiplier)); } else crControls(); if (S.view !== 'cr') return;
    crChain(async g => { Route.barre(d.step); if (d.completed) { await Route.court(N + 1, 420); if (g === S.crGen) { sound('win'); gain('Au nid ! Œuf d\'or'); await Route.chante(); } } });
  } else {
    S.crDead = true; S.crStep = d.step - 1; fin(); crHistPush(false, 'Perdu'); if (S.view !== 'cr') return;
    crChain(async g => { await Route.percute(d.step, g); if (g === S.crGen) { Route.resultat(`<b>Fauché en voie ${d.step}</b><small>${Route.ent(mise)} ${Kit.icone('jeton')} perdus</small>`, 'mal'); await Route.dors(500); } });
  }
});
