'use strict';
/* =====================================================================
   MINES.JS — Mines (#mn-screen) : 25 dalles de basalte gravées, posées dans un treillis de bronze
   Le serveur place les mines (graine HMAC, vérifiable) et ne les révèle qu'à la fin.
   Multiplicateur après k cases sûres = 0,985 / P(k sûres d'affilée) : même formule que server.js.
   Tout le plateau est dessiné dans un seul canvas à partir d'images rendues en 3D (img/mn/) :
     plateau (fosses vides), dalles (3 gravures × 13 images d'ouverture), fosses (4 gemmes, mine, cratère),
     lumiere (ce qu'une fosse ouverte éclaire autour d'elle), lueur (jour qui filtre sous une dalle fermée), boum, eclats.
   ===================================================================== */
const mnMult = (m, k) => { let x = .985; for (let i = 0; i < k; i++) x *= (25 - i) / (25 - m - i); return Math.round(x * 100) / 100; };
const mnFmt = x => '×' + (x >= 1000 ? Math.round(x).toLocaleString('fr-FR') : x.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

const MnScene = (() => {
  const V = (document.currentScript.src.split('?')[1] || '').replace(/^/, '?'), IMG = '/img/mn/', EL = 66 * Math.PI / 180, SY = Math.sin(EL), CZ = Math.cos(EL);
  const BORD = .18, LC = 5 + 2 * BORD, HC = 5 * SY + 2 * BORD + .06; // plateau en « cases » (1 case = 1 de large, SY de haut à l'écran)
  const IMAGES = 13, FW = 1.06, FH = 1.42, FB = .57; // image d'une dalle : largeur, hauteur, et place du centre de la case depuis le bas
  const TEINTES = [[.62, .34, 1], [.30, .66, 1], [.86, .96, 1], [.16, 1, .62]], CHAUD = [1, .62, .26], ROUGE = [1, .16, .05]; // améthyste, saphir, diamant, émeraude
  const NOMS = ['plateau', 'dalles', 'fosses', 'lumiere', 'lueur', 'boum', 'eclats'], R = {}, T = {};
  let promesse = null;
  const charge = () => promesse || (promesse = Promise.all(NOMS.map(n => new Promise((ok, ko) => { const i = new Image(); i.onload = () => { R[n] = i; ok(); }; i.onerror = ko; i.src = IMG + n + '.webp' + V; }))).then(() => {
    const teinte = (im, c) => { const k = document.createElement('canvas'); k.width = im.width; k.height = im.height; const g = k.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${c.map(v => Math.round(v * 255)).join(',')})`; g.fillRect(0, 0, k.width, k.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(im, 0, 0); return k; };
    T.gemmes = TEINTES.map(c => teinte(R.lumiere, c)); T.mine = teinte(R.lumiere, ROUGE); T.feu = teinte(R.lumiere, [1, .6, .25]); T.chaud = teinte(R.lueur, CHAUD); T.rouge = teinte(R.lueur, ROUGE); T.braise = teinte(R.eclats, [1, .45, .12]);
  }).catch(e => { promesse = null; throw e; }));
  const doux = k => k * k * (3 - 2 * k), sorti = k => 1 - Math.pow(1 - k, 3), al = (a, b) => a + Math.random() * (b - a);

  function monte(boite) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d', { alpha: true }); cv.className = 'mn-toile'; boite.prepend(cv); const cb = document.createElement('canvas'), gb = cb.getContext('2d'), DEB = 1.5; cb.className = 'mn-feu'; cb.style.display = 'none'; boite.append(cb); // le feu déborde du plateau : DEB cases de chaque côté
    let P = 0, W = 0, H = 0, vivant = false, raf = 0, avant = 0, boum = null, secousse = 0, joue = false, risque = 0, risqueVu = 0, foyer = 0, eclats = [], braises = [], appuyee = -1, pret = false;
    const C = Array.from({ length: 25 }, (_, i) => ({ i, x: i % 5, y: Math.floor(i / 5), v: (i * 7 + Math.floor(i / 5) * 2) % 3, o: 0, but: 0, dep: 0, t0: 0, dur: 1, quoi: null, gem: 0, lum: 0, lumBut: 0, terne: 0, ap: 0, saut: 0 }));
    const calme = () => Kit.calme(), cx = c => (BORD + c.x + .5) * P, cy = c => (BORD + .06 + (c.y + .5) * SY) * P;
    function mesure() { const w = boite.clientWidth; if (!w) return false; const d = Math.min(2, devicePixelRatio || 1); W = Math.round(w * d); H = Math.round(w * HC / LC * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } P = W / LC; const f = Math.min(1, 1.5 / d), k = 1 + 2 * DEB / LC, kh = 1 + 2 * DEB / HC; cb.width = Math.round(W * k * f); cb.height = Math.round(H * kh * f); cb.style.cssText += `;left:${-DEB / LC * 100}%;top:${-DEB / HC * 100}%;width:${k * 100}%;height:${kh * 100}%`; return true; }
    /* ----- dessin ----- */
    function fosse(c) { // l'intérieur de la case : une image par contenu
      const n = c.quoi === 'gemme' ? c.gem : c.quoi === 'mine' ? 4 : 5, s = R.fosses.width / 6, hs = R.fosses.height, e = .036; g.drawImage(R.fosses, (n + e) * s, e * s, s * (1 - 2 * e), hs - 2 * e * s, cx(c) - (.5 - e) * P, cy(c) - (.5 * SY - e) * P, (1 - 2 * e) * P, (SY - 2 * e) * P);
const noir = Math.max(Math.max(0, 1 - c.lum) * .8 * (1 - c.terne), c.terne * .56); if (noir > .01) { g.globalAlpha = Math.min(.9, noir); g.fillStyle = '#08070a'; g.fillRect(cx(c) - (.5 - e) * P, cy(c) - (.5 * SY - e) * P, (1 - 2 * e) * P, (SY - 2 * e) * P); g.globalAlpha = 1; }
    }
    function dalle(c) {
      const im = Math.min(IMAGES, Math.round(c.o * IMAGES)); if (im >= IMAGES) return; const s = R.dalles.width / IMAGES, h = R.dalles.height / 3, b = -c.ap * .035 * P + (c.saut ? Math.sin(c.saut * Math.PI) * .09 * P : 0);
      g.drawImage(R.dalles, im * s, c.v * h, s, h, cx(c) - FW / 2 * P, cy(c) - (FH - FB) * P - b, FW * P, FH * P);
      if (c.ap > .01) { g.globalAlpha = c.ap * .30; g.fillStyle = '#000'; g.fillRect(cx(c) - .45 * P, cy(c) - .43 * P, .9 * P, .84 * P); g.globalAlpha = 1; }
    }
    const tuile = (im, c, a, k = 3) => { if (a < .012) return; g.globalAlpha = Math.min(1, a); g.drawImage(im, cx(c) - k / 2 * P, cy(c) - k * SY / 2 * P, k * P, k * SY * P); };
    function peint(t) {
      if (!pret || !P) return; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
      if (secousse > .01) g.translate(Math.sin(t * .071) * secousse * P * .10, Math.cos(t * .093) * secousse * P * .085);
g.drawImage(R.plateau, 0, 0, W, H); const fermee = c => c.o < .04, ouvertes = C.filter(c => c.o > .1 && c.quoi && c.lum > .01), dehors = C.filter(c => !fermee(c));
      C.forEach(c => { if (fermee(c)) dalle(c); });
      // lumière : le jour qui filtre sous les dalles fermées, puis ce que chaque fosse ouverte jette sur ses voisines
      g.globalCompositeOperation = 'lighter'; const souffle = joue && !calme() ? .78 + .22 * Math.sin(t * (.0022 + risqueVu * .006)) : 1;
      C.forEach(c => { const f = 1 - Math.min(1, c.o * 3); if (foyer > .01 && f > 0) { const a = foyer * f * souffle; tuile(T.chaud, c, a * (1 - risqueVu) * .8, 1.4); tuile(T.rouge, c, a * risqueVu * .9, 1.4); } });
      ouvertes.forEach(c => { let v = 0; ouvertes.forEach(o => { if (o !== c && Math.abs(o.x - c.x) < 2.1 && Math.abs(o.y - c.y) < 2.1) v += o.lum; }); const gemme = c.quoi === 'gemme'; tuile(gemme ? T.gemmes[c.gem] : c.quoi === 'cratere' ? T.feu : T.mine, c, c.lum * (gemme ? .78 : c.quoi === 'cratere' ? .6 : .34) * (1 - c.terne) / (1 + v * .30)); });
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; dehors.forEach(c => { if (c.quoi) fosse(c); });
      // ombre portée des dalles qui se lèvent
      dehors.forEach(c => { const f = c.o * IMAGES; if (f > .8 && f < 11) { const h = Math.sin(Math.min(1, f / 7) * Math.PI / 2) * (f > 8 ? (11 - f) / 3 : 1), x = cx(c) + .28 * P * h, y = cy(c) - .42 * P, r = .85 * P, o = g.createRadialGradient(x, y, 0, x, y, r); o.addColorStop(0, `rgba(0,0,0,${.62 * h})`); o.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = o; g.fillRect(x - r, y - r, 2 * r, 2 * r); } });
      dehors.forEach(dalle);
      // la lanterne : chaude en haut, les coins tombent dans le noir ; elle monte quand la partie commence
      const la = g.createRadialGradient(W * .46, H * .20, 0, W * .5, H * .42, W * .82), n = .74 - foyer * .22; la.addColorStop(0, `rgba(6,5,9,${.30 * (1 - foyer)})`); la.addColorStop(.42, `rgba(6,5,9,${n * .36})`); la.addColorStop(1, `rgba(4,3,7,${n})`); g.fillStyle = la; g.fillRect(0, 0, W, H);
      if (boum) flammes(t); else if (cb.style.display !== 'none') cb.style.display = 'none';
    }
    /* ----- explosion : film de la simulation de fumée, éclats de pierre, étincelles, lueur ----- */
    function flammes(t) {
      const s = (t - boum.t0) / 1000, c = C[boum.i], x = cx(c), y = cy(c), g = gb, f = cb.width / (W + 2 * DEB * P); if (s < 0) return; cb.style.display = '';
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, cb.width, cb.height); g.setTransform(f, 0, 0, f, DEB * P * f, DEB * P * f);
      // l'éclair : il éclaire tout le plateau
      const ecl = Math.max(0, 1 - s / .46); if (ecl > 0) { const r = P * (2.4 + s * 9), a = g.createRadialGradient(x, y, 0, x, y, r); a.addColorStop(0, `rgba(255,232,186,${ecl})`); a.addColorStop(.28, `rgba(255,152,52,${ecl * .60})`); a.addColorStop(1, 'rgba(255,70,0,0)'); g.fillStyle = a; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
      eclats.forEach(e => { const k = e.s * P; g.globalAlpha = .55 * e.a / (1 + e.z * .8); g.fillStyle = '#000'; g.beginPath(); g.ellipse(x + (e.x + e.z * .3) * P, y - e.y * SY * P + k * .16, k * .46, k * .26, 0, 0, 7); g.fill(); });
      const pierre = vol => eclats.forEach(e => { if ((e.z > .25) !== vol) return; const k = e.s * P * (1 + e.z * .22), n = R.eclats.height; g.save(); g.translate(x + e.x * P, y - (e.y * SY + e.z * CZ) * P); g.rotate(e.r); g.globalAlpha = e.a; g.drawImage(R.eclats, e.n * n, 0, n, n, -k / 2, -k / 2, k, k); if (e.chaud > .02) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = e.a * e.chaud * .7; g.drawImage(T.braise, e.n * n, 0, n, n, -k / 2, -k / 2, k, k); } g.restore(); });
      pierre(false); const q = s * 26, n = R.boum.width / 7, a = Math.floor(q), h = q - a, r = 4.7 * P; // deux images fondues : 26 images par seconde suffisent
      [[a, 1], [a + 1, h]].forEach(([i, o]) => { if (i < 28) { g.globalAlpha = o; g.drawImage(R.boum, i % 7 * n, Math.floor(i / 7) * n, n, n, x - r / 2, y - r * .60, r, r); } });
      pierre(true); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      braises.forEach(b => { const px = x + b.x * P, py = y - (b.y * SY + b.z * CZ) * P, qx = x + (b.x - b.vx * .028) * P, qy = y - ((b.y - b.vy * .028) * SY + (b.z - b.vz * .028) * CZ) * P; g.globalAlpha = b.a; g.strokeStyle = b.a > .6 ? '#ffe9b8' : '#ff8a2c'; g.lineWidth = Math.max(1, .022 * P * b.a); g.beginPath(); g.moveTo(px, py); g.lineTo(qx, qy); g.stroke(); });
    }
    function eclate(i, t) {
      boum = { i, t0: t }; secousse = 1; eclats = []; braises = []; if (calme()) { secousse = 0; return; }
      for (let k = 0; k < 17; k++) { const a = al(0, 6.283), v = al(1.2, 4.6); eclats.push({ x: Math.cos(a) * .2, y: Math.sin(a) * .2, z: .1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: al(3.5, 8), r: al(0, 6), vr: al(-14, 14), s: al(.10, .34), n: k % 8, a: 1, chaud: al(.5, 1) }); }
      for (let k = 0; k < 46; k++) { const a = al(0, 6.283), v = al(1.5, 7.5); braises.push({ x: 0, y: 0, z: .1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: al(2, 9), a: 1, d: al(.8, 2.2) }); }
      C.forEach(c => { const d = Math.hypot(c.x - C[i].x, c.y - C[i].y); if (d && !c.o) { c.sautT = t + d * 45; } });
    }
    /* ----- temps ----- */
    function image(t) {
      raf = 0; if (!vivant) return; const dt = Math.min(.05, avant ? (t - avant) / 1000 : .016); avant = t; let vit = false;
      const vers = (a, b, v) => { const d = b - a; if (Math.abs(d) < .004) return b; vit = true; return a + d * (1 - Math.exp(-dt * v)); };
      C.forEach(c => {
        if (c.o !== c.but) { vit = true; if (t >= c.t0) { if (!c.parti) { c.parti = true; if (c.debut) { c.debut(); c.debut = null; } } const k = Math.min(1, (t - c.t0) / c.dur), e = c.but ? (k < .5 ? 1.9 * k * k + .05 * k : 1 - Math.pow(1 - k, 1.7) * 1.625) : doux(k); c.o = k >= 1 ? c.but : c.dep + (c.but - c.dep) * Math.max(0, Math.min(1, e)); if (k >= 1 && !c.but) c.quoi = null; } }
        c.lum = vers(c.lum, c.o > .25 ? c.lumBut : 0, 9); c.terne = vers(c.terne, c.terneBut || 0, 8); c.ap = vers(c.ap, appuyee === c.i && !c.o ? 1 : 0, 34);
        if (c.sautT) { const k = (t - c.sautT) / 260; vit = true; c.saut = k <= 0 ? 0 : k >= 1 ? (c.sautT = 0) : k; }
      });
      foyer = vers(foyer, joue ? 1 : 0, 5); risqueVu = vers(risqueVu, risque, 4); secousse = secousse > .01 ? secousse * Math.exp(-dt * 6.5) : 0; if (secousse) vit = true;
      if (boum) {
        const s = (t - boum.t0) / 1000; vit = true; const pas = (e, rebond) => { e.vz -= 17 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; if (e.z < 0) { e.z = 0; e.vz *= -rebond; e.vx *= .55; e.vy *= .55; if (e.vr) e.vr *= .4; } };
        eclats.forEach(e => { pas(e, .32); e.r += e.vr * dt; e.chaud *= Math.exp(-dt * 2.6); e.a = Math.max(0, Math.min(1, (2.6 - s) / .7)); }); braises.forEach(b => { pas(b, .45); b.a = Math.max(0, b.a - dt * b.d); }); braises = braises.filter(b => b.a > 0); if (s > 2.7) { boum = null; eclats = []; }
      }
      peint(t); if (vit || (joue && !calme() && !document.hidden)) suivant(vit); else avant = 0;
    }
    let veille = 0; const suivant = vit => { if (vit) raf = requestAnimationFrame(image); else { clearTimeout(veille); veille = setTimeout(() => { raf = raf || requestAnimationFrame(image); }, 40); } }; // au repos : 25 images par seconde
    const go = () => { clearTimeout(veille); if (!raf && vivant) raf = requestAnimationFrame(image); };
    new ResizeObserver(() => { if (vivant && mesure()) peint(performance.now()); }).observe(boite);
    return {
      ouvre() { vivant = true; mesure(); charge().then(() => { pret = true; boite.classList.add('pret'); if (vivant) { mesure(); go(); } }).catch(() => boite.classList.add('secours')); go(); },
      ferme() { cb.style.display = 'none'; vivant = false; cancelAnimationFrame(raf); clearTimeout(veille); raf = 0; avant = 0; boum = null; eclats = []; braises = []; secousse = 0; },
      /** soulève une dalle. o = { quoi: 'gemme'|'mine'|'cratere', delai, terne, vite, debut } */
      leve(i, o) { const c = C[i], t = performance.now(); c.quoi = o.quoi; c.gem = o.gem || 0; c.lumBut = o.terne ? .34 : 1; c.terneBut = o.terne ? 1 : 0; c.terne = c.terneBut; c.but = 1; c.dep = c.o; c.parti = false; c.debut = o.debut; c.t0 = t + (o.delai || 0); c.dur = calme() ? 1 : o.vite || 430; if (o.sec) { c.o = 1; c.lum = c.lumBut; } go(); },
      lumiere(i, l) { C[i].lumBut = l; go(); },
      ternit(i, v) { C[i].terneBut = v ? 1 : 0; C[i].lumBut = v ? .34 : 1; go(); },
      baisse(sec) { const t = performance.now(); let n = 0; C.forEach(c => { if (!c.o && !c.but) return; n++; c.but = 0; c.dep = c.o; c.parti = false; c.debut = null; c.t0 = t + (calme() || sec ? 0 : (c.x + c.y) * 26); c.dur = calme() || sec ? 1 : 300; c.lumBut = 0; c.terneBut = 0; }); go(); return n; },
      explose(i) { eclate(i, performance.now()); go(); }, appuie(i) { appuyee = i; go(); }, joue(v, r) { joue = v; risque = r || 0; go(); }, ouverte: i => C[i].but === 1, centre(i) { const r = cv.getBoundingClientRect(), k = r.width / W; return { x: r.left + cx(C[i]) * k, y: r.top + cy(C[i]) * k }; }, BORD, LC, HC, SY
    };
  }
  return { monte, charge, NOMS_GEMMES: ['une améthyste', 'un saphir', 'un diamant', 'une émeraude'] };
})();

/* ---------- Le jeu ---------- */
const MN = { mise: null, scene: null, gems: [], k: 0, mult: 1, ech: '', part: 0 };
function mnMinesVal() { return Math.max(1, Math.min(24, parseInt($('mnMines').value) || 1)); }
const mnGems = () => { MN.gems = Array.from({ length: 25 }, () => { const r = Math.random(); return r < .34 ? 0 : r < .60 ? 1 : r < .82 ? 2 : 3; }); };
function mnPaint() {
  if (!MN.scene) return; const st = S.mnState, active = !!(st && st.active), end = S.mnEnd, picks = active ? st.picks : end ? end.picks : [], k = picks.length, m = active || end ? (active ? st.mines : end.mines.length) : mnMinesVal(), reste = 25 - m - k, cur = k ? mnMult(m, k) : 1;
  // dalles : celles que le serveur dit ouvertes (utile après un rechargement de page)
  if (active) picks.forEach(i => { if (!MN.scene.ouverte(i)) MN.scene.leve(i, { quoi: 'gemme', gem: MN.gems[i], sec: true }); });
  MN.scene.joue(active, active && k + m < 25 ? Math.min(1, m / (25 - k) * 1.35) : 0);
  const el = $('mn-screen'); el.classList.toggle('en-partie', active); el.classList.toggle('perdu', !!(end && end.hit >= 0)); el.classList.toggle('gagne', !!(end && end.hit < 0));
  [...$('mnGrid').children].forEach((b, i) => { const o = picks.includes(i) || end; b.disabled = !active || picks.includes(i); b.setAttribute('aria-label', `Dalle ${i + 1}` + (picks.includes(i) ? ', gemme trouvée' : end ? end.mines.includes(i) ? ', mine' : ', gemme' : '')); b.classList.toggle('ouverte', !!o); });
  const mu = $('mnMult'), v = end && end.hit >= 0 ? 0 : active ? cur : end ? end.mult || cur : 1; if (v !== MN.mult) { if (active && v > MN.mult && !Kit.calme()) { mu.classList.remove('monte'); mu.offsetWidth; mu.classList.add('monte'); } MN.mult = v; mu.textContent = mnFmt(v); }
  // échelle : les gains des prochaines cases
  const n = 25 - m, a = Math.max(0, Math.min(k - 1, n - 5)), h = Array.from({ length: Math.min(5, n) }, (_, i) => { const q = a + i + 1; return `<i class="${q < k ? 'fait' : q === k ? 'ici' : q === k + 1 && (active || !end) ? 'suite' : ''}">${mnFmt(mnMult(m, q))}</i>`; }).join(''); setH($('mnEchelle'), h);
  const s = $('mnStatus'); if (active) s.innerHTML = k ? `<b>${fmtN(Math.floor(st.bet * cur))}</b> ${Kit.icone('jeton', 16)}<small>${reste ? `Risque de la suivante : ${Math.round(m / (25 - k) * 100)} %` : ''}</small>` : `Soulève une dalle<small>${m} mine${m > 1 ? 's' : ''} sous ${25} dalles</small>`;
  else if (!end) s.innerHTML = `${m} mine${m > 1 ? 's' : ''} cachée${m > 1 ? 's' : ''}<small>${25 - m} gemme${m < 24 ? 's' : ''} à trouver</small>`;
  show('mnStartBtn', !active); show('mnJeu', active); const c = $('mnCashBtn'); c.classList.toggle('attend', !k); c.disabled = !k; if (active) c.innerHTML = k ? `<span>Encaisser ${fmtN(Math.floor(st.bet * cur))} ${Kit.icone('jeton', 19)}</span><small>${mnFmt(cur)}${reste ? `, la suivante ${mnFmt(mnMult(m, k + 1))}` : ''}</small>` : '<span>Encaisser</span><small>Trouve d\'abord une gemme</small>';
  $('mnStartBtn').innerHTML = `<span>${end ? 'Rejouer' : 'Lancer la partie'}</span><small>${MN.mise.valeur() ? `${mnMinesVal()} mine${mnMinesVal() > 1 ? 's' : ''}, ${fmtN(MN.mise.valeur())} ${Kit.icone('jeton', 15)}` : 'Choisis ta mise'}</small>`;
  if (MN.fige !== active) { MN.fige = active; MN.mise.actif(!active); ['mnMines', 'mnMinus', 'mnPlus'].forEach(x => { $(x).disabled = active; }); }
  $('mnMineQuick').querySelectorAll('button').forEach(q => { q.classList.toggle('on', +q.dataset.m === (active ? m : mnMinesVal())); q.disabled = active; });
}
function mnInit() {
  if (!S.mnInited) {
    S.mnInited = true; mnGems(); MN.mise = Kit.mise($('mnMise'), { id: 'mnBetAmount', defaut: 50, onChange: () => mnPaint() }); MN.scene = MnScene.monte($('mnBoite'));
    $('mnMinus').innerHTML = Kit.icone('moins', 20); $('mnPlus').innerHTML = Kit.icone('plus', 20); $('mnHasard').innerHTML = Kit.icone('de', 26) + '<small>Hasard</small>';
    const gr = $('mnGrid'); gr.innerHTML = Array.from({ length: 25 }, (_, i) => `<button type="button" class="mn-c" data-i="${i}" data-son=""></button>`).join('');
    gr.addEventListener('click', e => { const b = e.target.closest('.mn-c'); if (b) mnPick(+b.dataset.i); });
    gr.addEventListener('pointerdown', e => { const b = e.target.closest('.mn-c'); if (b && !b.disabled && !S.mnWait) MN.scene.appuie(+b.dataset.i); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => gr.addEventListener(n, () => setTimeout(() => { if (!S.mnWait) MN.scene.appuie(-1); }, 60)));
    const setM = v => { if (S.mnState && S.mnState.active) return; $('mnMines').value = Math.max(1, Math.min(24, v)); if (S.mnEnd) mnFerme(); mnPaint(); };
    $('mnMineQuick').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !$('mnMines').disabled) setM(+b.dataset.m); });
    $('mnMinus').onclick = () => setM(mnMinesVal() - 1); $('mnPlus').onclick = () => setM(mnMinesVal() + 1); $('mnMines').addEventListener('change', () => setM(mnMinesVal())); $('mnMines').addEventListener('focus', e => e.target.select());
    $('mnHasard').onclick = () => { const st = S.mnState; if (!st || !st.active || S.mnWait) return; const l = Array.from({ length: 25 }, (_, i) => i).filter(i => !st.picks.includes(i)); mnPick(l[Math.floor(Math.random() * l.length)]); };
    Bus.sur('vue', v => { if (v !== 'mn') MN.scene.ferme(); });
  }
  MN.scene.ouvre(); if (S.mnEnd) mnMontre(true); mnPaint();
}
function mnFerme() { S.mnEnd = null; if (MN.scene.baisse()) Sons.joue('dalle', { v: .55, vitesse: .9 }); }
function mnStart() {
  const amount = MN.mise.valeur(); if (!amount) return czToast('Entre une mise valide.'); if (amount > S.balance) { Sons.joue('refus', { v: .6 }); return czToast('Pas assez de jetons.'); }
  if (S.mnWait) return; S.mnWait = true; Sons.joue('jeton_pose'); setTimeout(() => { if (S.mnWait) { S.mnWait = false; mnPaint(); } }, 2500);
  S.mnBet = amount; MN.part++; mnFerme(); mnGems(); $('mnProof').textContent = ''; socket.emit('mn-start', { roomCode: S.code, amount, mines: mnMinesVal() }); mnPaint();
}
function mnPick(i) {
  const st = S.mnState; if (!st || !st.active || S.mnWait || st.picks.includes(i)) return;
  S.mnWait = true; MN.scene.appuie(i); setTimeout(() => { if (S.mnWait) { S.mnWait = false; MN.scene.appuie(-1); mnPaint(); } }, 2500); socket.emit('mn-pick', { roomCode: S.code, idx: i });
}
const mnCash = () => { const st = S.mnState; if (!S.mnWait && st && st.active && st.picks.length) { S.mnWait = true; setTimeout(() => { S.mnWait = false; }, 2500); socket.emit('mn-cashout', { roomCode: S.code }); } };
// toute la grille se découvre, de proche en proche
function mnMontre(sec) {
  const e = S.mnEnd, o = e.hit >= 0 ? e.hit : e.picks[e.picks.length - 1] || 12, part = MN.part; let dernier = 0;
  for (let i = 0; i < 25; i++) {
    const mine = e.mines.includes(i), d = Math.hypot(i % 5 - o % 5, Math.floor(i / 5) - Math.floor(o / 5)), delai = sec || Kit.calme() ? 0 : (e.hit >= 0 ? 420 : 160) + d * 105; if (i === e.hit) { if (sec) MN.scene.leve(i, { quoi: 'cratere', sec: true }); continue; }
    if (MN.scene.ouverte(i)) continue; if (delai > dernier) dernier = delai; MN.scene.leve(i, { quoi: mine ? 'mine' : 'gemme', gem: MN.gems[i], terne: !mine, delai, vite: 340, sec, debut: sec || i % 3 ? null : () => { if (part === MN.part) Sons.joue('dalle', { v: .30, vitesse: al2(1, 1.25), pan: (i % 5 - 2) * .3 }); } });
  }
}
const al2 = (a, b) => a + Math.random() * (b - a);
socket.on('mn-started', d => {
  S.mnWait = false; S.mnEnd = null; S.mnState = { active: true, bet: S.mnBet, mines: mnMinesVal(), picks: [] };
  $('mnProof').innerHTML = `Empreinte SHA-256 de la graine, publiée avant la partie : <code>${esc(d.hash)}</code>`; mnPaint();
});
socket.on('mn-result', d => {
  S.mnWait = false; const st = S.mnState; if (!MN.scene) return; MN.scene.appuie(-1);
  if (d.seed) $('mnProof').innerHTML += `<br>Graine révélée : <code>${esc(d.seed)}</code><br>Les 25 cases sont mélangées (Fisher-Yates) avec HMAC-SHA256(graine, « mines:i ») : les ${d.mines.length} premières sont les mines.`;
  const pan = i => (i % 5 - 2) * .28, s = $('mnStatus');
  if (d.safe === false) {
    if (st) { st.active = false; st.picks = d.picks; } S.mnEnd = { mines: d.mines, picks: d.picks, hit: d.idx }; const part = MN.part;
    if (S.view === 'mn') {
      MN.scene.leve(d.idx, { quoi: 'cratere', vite: 90 }); MN.scene.explose(d.idx); MN.scene.joue(false); Sons.joue('explosion', { pan: pan(d.idx) }); if (navigator.vibrate) try { navigator.vibrate([90, 40, 60]); } catch (e) {}
      $('mnBoite').classList.remove('choc'); $('mnBoite').offsetWidth; $('mnBoite').classList.add('choc'); setTimeout(() => { if (part === MN.part && S.mnEnd) MN.scene.lumiere(d.idx, .35); }, 1500);
    }
    mnMontre(S.view !== 'mn'); s.innerHTML = `Une mine<small>${fmtN(st ? st.bet : S.mnBet || 0)} jetons perdus</small>`;
  } else if (d.cashout) {
    const g = d.winnings - (st ? st.bet : 0), der = d.picks[d.picks.length - 1]; if (st) { st.active = false; st.picks = d.picks; } S.mnEnd = { mines: d.mines, picks: d.picks, hit: -1, mult: d.multiplier };
    if (d.completed && der !== undefined && !MN.scene.ouverte(der)) { MN.scene.leve(der, { quoi: 'gemme', gem: MN.gems[der] }); Sons.joue('dalle', { v: .7 }); }
    mnMontre(S.view !== 'mn'); s.innerHTML = `<b>+${fmtN(g)}</b> ${Kit.icone('jeton', 17)}<small>${d.completed ? 'Toutes les gemmes trouvées' : 'Encaissé'}</small>`;
    if (S.view === 'mn') { const x = d.multiplier; Sons.joue(x < 3 ? 'gain_petit' : x < 10 ? 'gain_moyen' : x < 50 ? 'gain_gros' : 'gain_enorme'); if (g > 0) Kit.pieces($('mnMult'), null, Math.min(22, 6 + Math.round(x))); }
  } else {
    if (st && !st.picks.includes(d.idx)) st.picks.push(d.idx); const k = st ? st.picks.length : 1;
    MN.scene.leve(d.idx, { quoi: 'gemme', gem: MN.gems[d.idx] }); Sons.joue('dalle', { v: .75, pan: pan(d.idx) }); Sons.joue('gemme', { delai: .16, hauteur: Math.min(1, (k - 1) / 11), pan: pan(d.idx), v: .9 });
  }
  mnPaint();
});
