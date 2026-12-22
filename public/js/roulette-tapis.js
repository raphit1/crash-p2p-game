'use strict';
/* =====================================================================
   ROULETTE-TAPIS.JS — le tapis brodé commun aux deux roulettes
   -------------------------------------------------------------------
     const tapis = RlTapis.cree(boite, { mise(k, s) {}, ouvert: () => true, dit(txt) {} });
     tapis.jetons([{ id, nom, c, moi, mises: [[k, s, montant]…] }])   affiche les jetons (les nouveaux tombent sur le tapis)
     tapis.gagnant(num | null)                pose ou retire le marqueur de verre
     tapis.regle(num)                         ratisse les jetons perdants, pousse les gagnants vers le joueur
     tapis.ferme(bool)                        « rien ne va plus »
   Un pari = { k: type, s: numéro ou groupe } avec les mêmes codes que le serveur (GAMES.RL_BETS / rlNums).
   Au doigt : toucher une case = plein ; toucher ENTRE deux cases = cheval, carré, transversale, sixain.
   Garder le doigt appuyé fait apparaître une loupe ; on glisse jusqu'au bon endroit puis on lâche.
   ===================================================================== */
const RlTapis = (() => {
  const G = GAMES, IMG = '/img/rl/', V = (document.currentScript.src.split('?')[1] || '').replace(/^/, '?');
  // plans (en pixels du dessin brodé) : v = debout (téléphone), h = couché (ordinateur)
  const PLAN = {
    v: { W: 366, H: 628, gx: 96, gy: 50, cw: 88, ch: 44, bx: 14, by: 9 }, // bx, by : largeur sensible de part et d'autre d'une ligne
    h: { W: 726, H: 286, gx: 56, gy: 8, cw: 50, ch: 58, bx: 9, by: 10 }
  };
  const SIMPLES = ['low', 'even', 'red', 'black', 'odd', 'high'];
  for (const s of ['v', 'h']) { // les 49 cases imprimées
    const p = PLAN[s], v = s === 'v', L = p.cases = []; L.push({ k: 'straight', s: 0, r: v ? [96, 6, 264, 44] : [8, 8, 48, 174] });
    for (let n = 1; n <= 36; n++) { const c = (n - 1) % 3, r = Math.floor((n - 1) / 3); L.push({ k: 'straight', s: n, r: v ? [96 + c * 88, 50 + r * 44, 88, 44] : [56 + r * 50, 8 + (2 - c) * 58, 50, 58] }); }
    for (let k = 1; k <= 3; k++) { L.push({ k: 'dozen', s: k, r: v ? [56, 50 + (k - 1) * 176, 40, 176] : [56 + (k - 1) * 200, 182, 200, 48] }, { k: 'column', s: k, r: v ? [96 + (k - 1) * 88, 578, 88, 44] : [656, 8 + (3 - k) * 58, 62, 58] }); }
    SIMPLES.forEach((k, i) => L.push({ k, s: 0, r: v ? [6, 50 + i * 88, 50, 88] : [56 + i * 100, 230, 100, 48] }));
  }
  const couvre = (k, s) => { if (k === 'straight') return [s]; const l = G.rlNums(k, s); if (l) return l; const o = []; for (let n = 0; n <= 36; n++) if (G.rlWin(k, n, s)) o.push(n); return o; };
  const ord = n => n === 1 ? '1re' : n + 'e';
  function nomPari(k, s) {
    const l = () => couvre(k, s).join('-');
    return { straight: () => 'Plein ' + s, split: () => 'Cheval ' + l(), street: () => 'Transversale ' + l(), corner: () => (s === 0 ? 'Les quatre premiers' : 'Carré ' + l()), six: () => `Sixain ${s} à ${s + 5}`, dozen: () => ord(s) + ' douzaine', column: () => ord(s) + ' colonne', red: () => 'Rouge', black: () => 'Noir', even: () => 'Pair', odd: () => 'Impair', low: () => '1 à 18', high: () => '19 à 36' }[k]();
  }
  const court = n => n < 1000 ? String(n) : n < 1e4 ? (Math.floor(n / 100) / 10).toString().replace('.', ',') + 'k' : n < 1e6 ? Math.floor(n / 1000) + 'k' : n < 1e9 ? (Math.floor(n / 1e5) / 10).toString().replace('.', ',') + 'M' : (Math.floor(n / 1e8) / 10).toString().replace('.', ',') + 'Md';

  // où est le doigt ? → le pari visé (ou null)
  function vise(p, sens, x, y) {
    const v = sens === 'v', gw = v ? 3 * p.cw : 12 * p.cw, gh = v ? 12 * p.ch : 3 * p.ch, zx = v ? 0 : p.bx, zy = v ? p.by : 0;
    if (x >= p.gx - zx && x <= p.gx + gw && y >= p.gy - zy && y <= p.gy + gh) {
      const u = (x - p.gx) / p.cw, w = (y - p.gy) / p.ch, i = Math.max(0, Math.min((v ? 3 : 12) - 1, Math.floor(u))), j = Math.max(0, Math.min((v ? 12 : 3) - 1, Math.floor(w)));
      const du = (u - i) * p.cw, dw = (w - j) * p.ch, a = du < p.bx ? -1 : du > p.cw - p.bx ? 1 : 0, b = dw < p.by ? -1 : dw > p.ch - p.by ? 1 : 0;
      const c = v ? i : 2 - j, r = v ? j : i, dc = v ? a : -b, dr = v ? b : a, n = r * 3 + c + 1; // c : colonne 0-2, r : rangée 0-11, dc / dr : bord touché
      const bord = (c === 0 && dc < 0) || (c === 2 && dc > 0), haut = r === 0 && dr < 0, bas = r === 11 && dr > 0;
      if (haut) return bord ? ['corner', 0] : dc ? ['street', Math.min(c, c + dc) === 0 ? 12 : 23] : ['split', n];
      const R = dr && !bas ? Math.min(r, r + dr) : r;
      if (dr && !bas) { if (bord) return ['six', R * 3 + 1]; if (dc) return ['corner', R * 3 + 1 + Math.min(c, c + dc)]; const m = R * 3 + c + 1; return ['split', m * 100 + m + 3]; }
      if (bord) return ['street', r * 3 + 1]; if (dc) { const m = r * 3 + 1 + Math.min(c, c + dc); return ['split', m * 100 + m + 1]; }
      return ['straight', n];
    }
    const q = p.cases.find(({ r }) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]); return q ? [q.k, q.s] : null;
  }
  // centre d'un pari sur le tapis
  function centre(p, sens, k, s) {
    const v = sens === 'v', cel = n => { const c = (n - 1) % 3, r = Math.floor((n - 1) / 3); return v ? [p.gx + (c + .5) * p.cw, p.gy + (r + .5) * p.ch] : [p.gx + (r + .5) * p.cw, p.gy + (2.5 - c) * p.ch]; };
    const l = G.rlNums(k, s); if (!l) { const q = p.cases.find(o => o.k === k && o.s === s); return q ? [q.r[0] + q.r[2] / 2, q.r[1] + q.r[3] / 2] : [0, 0]; }
    const pts = l.filter(n => n > 0).map(cel), mx = pts.reduce((a, q) => a + q[0], 0) / pts.length, my = pts.reduce((a, q) => a + q[1], 0) / pts.length;
    if (l[0] === 0) { if (k === 'corner') return v ? [p.gx, p.gy] : [p.gx, p.gy + 3 * p.ch]; return v ? [mx, p.gy] : [p.gx, my]; } // à cheval sur le zéro
    if (k === 'street' || k === 'six') return v ? [p.gx, my] : [mx, p.gy + 3 * p.ch]; // sur la ligne extérieure
    return [mx, my];
  }

  function cree(boite, o = {}) {
    let sens = null, p = null, plan = null, couche = null, lueurs = null, dolly = null, bulle = null, loupe = null, liste = [], montre = new Map(), num = null, sens0 = null, bulleT = 0;
    const el = document.createElement('div'); el.className = 'rt'; boite.append(el);
    const calme = () => Kit.calme(), pct = (x, t) => (x / t * 100).toFixed(3) + '%';

    function batir(s) {
      sens = s; p = PLAN[s]; montre = new Map();
      el.dataset.sens = s;
      el.innerHTML = `<div class="rt-plan" style="aspect-ratio:${p.W}/${p.H}"><div class="rt-brod" style="background-image:url(${IMG}brod-${s}.webp${V})"></div><div class="rt-lueurs"></div>${p.cases.map(c => `<button type="button" class="rt-case" data-son="" data-k="${c.k}" data-s="${c.s}" aria-label="${nomPari(c.k, c.s)}, paie ${G.RL_BETS[c.k]} fois la mise" style="left:${pct(c.r[0], p.W)};top:${pct(c.r[1], p.H)};width:${pct(c.r[2], p.W)};height:${pct(c.r[3], p.H)}"></button>`).join('')}<div class="rt-jetons"></div><img class="rt-dolly" src="${IMG}dolly.webp${V}" alt=""><div class="rt-bulle" role="status"></div></div><div class="rt-loupe" aria-hidden="true"><div class="rt-loupe-in"><div class="rt-loupe-plan"><div class="rt-brod" style="background-image:url(${IMG}brod-${s}.webp${V})"></div><div class="rt-lueurs"></div></div></div><b></b></div>`;
      plan = el.querySelector('.rt-plan'); lueurs = plan.querySelector('.rt-lueurs'); couche = plan.querySelector('.rt-jetons'); dolly = plan.querySelector('.rt-dolly'); bulle = plan.querySelector('.rt-bulle'); loupe = el.querySelector('.rt-loupe');
      plan.addEventListener('pointerdown', bas); plan.addEventListener('pointermove', bouge); plan.addEventListener('pointerup', haut); plan.addEventListener('pointercancel', annule); plan.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !doigt) eclaire(null); });
      plan.addEventListener('touchmove', e => { if (doigt && doigt.loupe) e.preventDefault(); }, { passive: false }); plan.addEventListener('contextmenu', e => e.preventDefault());
      plan.addEventListener('click', e => { const c = e.target.closest('.rt-case'); if (c && e.detail === 0) pose([c.dataset.k, +c.dataset.s]); }); // clavier (Entrée / Espace)
      jetons(liste, true); if (num !== null) gagnant(num, true);
    }
    const place = () => { const s = boite.clientWidth >= 560 ? 'h' : 'v'; if (boite.clientWidth && s !== sens) batir(s); };

    /* ---------- toucher ---------- */
    let doigt = null;
    const lieu = e => { const r = plan.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * p.W, (e.clientY - r.top) / r.height * p.H]; };
    function eclaire(q, dans = lueurs) { // allume les numéros couverts par le pari visé
      if (!q) { dans.innerHTML = ''; return; }
      const nums = new Set(couvre(q[0], q[1])), case_ = c => `<i style="left:${pct(c.r[0], p.W)};top:${pct(c.r[1], p.H)};width:${pct(c.r[2], p.W)};height:${pct(c.r[3], p.H)}"></i>`;
      const html = p.cases.filter(c => (c.k === 'straight' && nums.has(c.s)) || (c.k === q[0] && c.s === q[1])).map(case_).join(''); if (dans.dataset.c !== q.join()) { dans.innerHTML = html; dans.dataset.c = q.join(); } else if (!dans.innerHTML) dans.innerHTML = html;
    }
    const ouvert = () => !o.ouvert || o.ouvert();
    function bas(e) {
      if (e.button || (doigt && doigt.id !== e.pointerId)) return; if (!ouvert()) { if (o.refus) o.refus(); return; }
      const [x, y] = lieu(e), q = vise(p, sens, x, y); if (!q) return;
      doigt = { id: e.pointerId, x: e.clientX, y: e.clientY, q, loupe: false, t: 0 }; eclaire(q);
      if (e.pointerType !== 'mouse') doigt.t = setTimeout(() => { if (!doigt) return; doigt.loupe = true; try { plan.setPointerCapture(doigt.id); } catch (x) {} montreLoupe(x, y, doigt.q); if (navigator.vibrate) navigator.vibrate(8); }, 190);
    }
    function bouge(e) {
      const [x, y] = lieu(e), q = vise(p, sens, x, y);
      if (!doigt) { if (e.pointerType === 'mouse') eclaire(ouvert() ? q : null); return; } if (doigt.id !== e.pointerId) return;
      if (!doigt.loupe && e.pointerType !== 'mouse' && Math.hypot(e.clientX - doigt.x, e.clientY - doigt.y) > 9) return annule(); // le doigt fait défiler la page
      if (doigt.loupe || e.pointerType === 'mouse') { doigt.q = q; eclaire(q); if (doigt.loupe) montreLoupe(x, y, q); }
    }
    function montreLoupe(x, y, q) {
      const r = plan.getBoundingClientRect(), k = r.width / p.W, Z = 1.75, D = 132, px = x * k, py = y * k; loupe.classList.add('vu');
      loupe.style.transform = `translate(${Math.max(4, Math.min(r.width - D - 4, px - D / 2))}px,${py - D - 44 < -90 ? py + 34 : py - D - 44}px)`;
      const pl = loupe.querySelector('.rt-loupe-plan'); pl.style.width = r.width + 'px'; pl.style.height = r.height + 'px'; pl.style.transform = `translate(${D / 2 - px * Z}px,${D / 2 - py * Z}px) scale(${Z})`; eclaire(q, pl.querySelector('.rt-lueurs'));
      loupe.querySelector('b').textContent = q ? `${nomPari(...q)} · ×${G.RL_BETS[q[0]]}` : 'Hors du tapis';
    }
    function fini() { if (doigt) clearTimeout(doigt.t); doigt = null; if (loupe) loupe.classList.remove('vu'); }
    function annule() { fini(); eclaire(null); }
    function haut(e) { if (!doigt || doigt.id !== e.pointerId) return; const q = doigt.q; fini(); if (e.pointerType !== 'mouse') setTimeout(() => { if (!doigt) eclaire(null); }, 260); if (q) pose(q); }
    function pose(q) { if (!ouvert()) return o.refus && o.refus(); if (q[0] !== 'straight') dit(`${nomPari(...q)} · ×${G.RL_BETS[q[0]]}`, q); if (o.mise) o.mise(q[0], q[1]); }
    function dit(txt, q) { const [x, y] = centre(p, sens, q[0], q[1]); bulle.textContent = txt; bulle.style.left = pct(Math.max(p.W * .2, Math.min(p.W * .8, x)), p.W); bulle.style.top = pct(y, p.H); bulle.classList.toggle('bas', y < 60); bulle.classList.remove('vu'); void bulle.offsetWidth; bulle.classList.add('vu'); clearTimeout(bulleT); bulleT = setTimeout(() => bulle.classList.remove('vu'), 1300); }

    /* ---------- jetons ---------- */
    const visage = (j, m) => j.moi ? (j.valeur ? Kit.jeton(m, null) : `<b>${court(m)}</b>`) : `<b>${esc((j.nom || '?').trim().charAt(0).toUpperCase())}</b>`;
    function jetons(l, sec) {
      liste = l; if (!plan) return; const vus = new Set(), parLieu = {};
      l.forEach(j => j.mises.forEach(([k, s]) => { const c = k + ':' + s; (parLieu[c] = parLieu[c] || []).push(j); }));
      l.forEach(j => j.mises.forEach(([k, s, m]) => {
        const lieuC = k + ':' + s, cle = j.id + '|' + lieuC, tas = parLieu[lieuC], autres = tas.filter(x => !x.moi), i = autres.indexOf(j); vus.add(cle);
        const [x, y] = centre(p, sens, k, s), avecMoi = tas.length > autres.length, n = autres.length, a = -Math.PI / 2 + (n > 1 || avecMoi ? (i - (n - 1) / 2) * .95 : 0), d = j.moi ? 0 : avecMoi ? 17 : n > 1 ? 11 : 0; // les jetons des autres s'écartent en éventail
        let e = montre.get(cle); const neuf = !e;
        if (neuf) { e = document.createElement('div'); e.className = `rt-j c${j.c % 8}${j.moi ? ' moi' : ''}`; e.innerHTML = '<span></span>'; couche.append(e); montre.set(cle, e); e.dataset.k = k; e.dataset.s = s; e.dataset.id = j.id; }
        e.style.left = pct(x, p.W); e.style.top = pct(y, p.H); e.style.setProperty('--dx', (Math.cos(a) * d).toFixed(1) + 'px'); e.style.setProperty('--dy', (Math.sin(a) * d).toFixed(1) + 'px'); e.title = `${j.nom} : ${m}`;
        const h = m >= 5 * (j.base || 50) ? 3 : m >= 2 * (j.base || 50) ? 2 : 1; e.dataset.h = h;
        if (e.dataset.m !== String(m)) { const plus = !neuf && m > +e.dataset.m; e.dataset.m = m; e.firstChild.innerHTML = visage(j, m); if (!sec && !calme()) e.firstChild.animate(neuf || plus ? [{ transform: 'translateY(-46px) scale(1.5) rotate(-24deg)', opacity: neuf ? 0 : 1 }, { transform: 'translateY(0) scale(.94)', opacity: 1, offset: .62 }, { transform: 'translateY(-3px) scale(1.02)', offset: .8 }, { transform: 'none' }] : [{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.3,.7,.3,1)' }); }
      }));
      montre.forEach((e, cle) => { if (vus.has(cle)) return; montre.delete(cle); if (sec || calme()) return e.remove(); e.animate([{ opacity: 1 }, { opacity: 0, transform: 'translate(calc(-50% + var(--dx)),calc(-50% + var(--dy) + 40px)) scale(.8)' }], { duration: 240, easing: 'ease-in' }).onfinish = () => e.remove(); });
    }
    function gagnant(n, sec) { // marqueur de verre posé sur le numéro
      num = n; if (!plan) return; plan.classList.toggle('rt-fini', n !== null); if (n === null) { dolly.classList.remove('vu'); eclaire(null); return; }
      const [x, y] = centre(p, sens, 'straight', n); dolly.style.left = pct(x, p.W); dolly.style.top = pct(y, p.H); dolly.classList.add('vu'); eclaire(['straight', n]);
      if (!sec && !calme()) dolly.animate([{ transform: 'translate(-50%,-190%) scale(1.25)', opacity: 0 }, { transform: 'translate(-50%,-84%) scale(1)', opacity: 1, offset: .6 }, { transform: 'translate(-50%,-90%)', offset: .78 }, { transform: 'translate(-50%,-84%)' }], { duration: 560, easing: 'cubic-bezier(.4,.1,.3,1)' });
    }
    /** ratisse les perdants vers le croupier, puis pousse les gagnants (avec leur gain) vers le joueur */
    function regle(n) {
      if (!plan) return; const tout = [...montre.values()]; montre = new Map(); liste = []; const v = sens === 'v', rapide = calme();
      tout.forEach(e => {
        const k = e.dataset.k, gagne = G.rlWin(k, n, +e.dataset.s), y = parseFloat(e.style.top), x = parseFloat(e.style.left); if (rapide) { setTimeout(() => e.remove(), gagne ? 1800 : 500); return; }
        if (!gagne) { const t = v ? (100 - y) * 3.2 : (100 - x) * 3; e.animate([{ opacity: 1 }, { opacity: 1, offset: .75 }, { opacity: 0, transform: `translate(calc(-50% + ${v ? (50 - x) * .7 : -(x + 10) * 1.2}px),${v ? -(y * 2.4 + 60) : -50 - y}px) rotate(-60deg) scale(.86)` }], { duration: 620, delay: 380 + t, easing: 'cubic-bezier(.5,0,.75,.4)', fill: 'both' }).onfinish = () => e.remove(); return; }
        e.classList.add('gagne'); const mult = G.RL_BETS[k], m = +e.dataset.m * mult, moi = e.classList.contains('moi');
        setTimeout(() => { if (!e.isConnected) return; if (moi) e.firstChild.innerHTML = visage(Object.assign({}, { moi: 1, valeur: o.valeur }), m); e.dataset.h = 3; e.firstChild.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28) translateY(-6px)', offset: .4 }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,.7,.3,1)' }); if (o.paie) o.paie(moi); }, 1050);
        e.animate([{ transform: 'translate(calc(-50% + var(--dx)),calc(-50% + var(--dy)))', opacity: 1 }, { opacity: 1, offset: .7 }, { transform: `translate(calc(-50% + ${(50 - x) * 1.2}px),${moi ? 260 : 120}px) scale(${moi ? 1.15 : .8})`, opacity: 0 }], { duration: 760, delay: 1900, easing: 'cubic-bezier(.55,0,.6,1)', fill: 'forwards' }).onfinish = () => e.remove();
      });
      return tout.length;
    }
    const ro = new ResizeObserver(place); ro.observe(boite); place();
    return { el, jetons, gagnant, regle, ferme(b) { el.classList.toggle('rt-ferme', !!b); if (b) annule(); }, sens: () => sens, detruit() { ro.disconnect(); el.remove(); } };
  }
  return { cree, couvre, nomPari, court, vise, centre, PLAN };
})();

/* =====================================================================
   RLOUTILS — petits morceaux d'interface et sons communs aux deux roulettes
   ===================================================================== */
const RlOutils = (() => {
  const G = GAMES, coul = n => ({ green: 'vert', red: 'rouge', black: 'noir' })[G.rlColor(n)], pastille = (n, plus = '') => `<i class="rr-n ${coul(n)}" style="font-style:normal">${n}${plus}</i>`;
  const dire = n => n === 0 ? 'Zéro' : `${coul(n) === 'rouge' ? 'Rouge' : 'Noir'}, ${n % 2 ? 'impair' : 'pair'}, ${n < 19 ? '1 à 18' : '19 à 36'}`;
  const nf = n => Number(n).toLocaleString('fr-FR');
  const chrono = () => '<div class="rr-chrono fini" role="timer"><svg viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="25" pathLength="100"/><circle cx="27" cy="27" r="25" pathLength="100"/></svg><span></span></div>';
  function majChrono(el, reste, total) { // reste et total en ms ; renvoie la seconde affichée quand elle change
    const s = Math.max(0, Math.ceil(reste / 1000)), tx = el.lastElementChild; el.classList.toggle('fini', reste <= 0); el.querySelectorAll('circle')[1].style.strokeDashoffset = (100 - Math.max(0, Math.min(1, reste / total)) * 100).toFixed(1);
    if (tx.textContent === String(s)) return null; tx.textContent = s; const vite = s <= 5 && s > 0; el.classList.toggle('vite', vite); if (vite) { el.classList.remove('bat'); void el.offsetWidth; el.classList.add('bat'); } return s;
  }
  function annonce(el, titre, sous) { el.innerHTML = `<b>${titre}</b><span>${sous || ''}</span>`; el.classList.remove('vu'); void el.offsetWidth; el.classList.add('vu'); }
  function numero(el, n, texte, classe) { el.innerHTML = `<i class="rr-email ${coul(n)}">${n}</i><div><b>${dire(n)}</b>${texte ? `<span class="${classe || ''}">${texte}</span>` : ''}</div>`; void el.offsetWidth; el.classList.add('vu'); }
  function historique(el, hist, neuf) { el.innerHTML = hist.slice(0, 20).map(n => pastille(n)).join(''); if (neuf && el.firstChild) el.firstChild.classList.add('neuf'); }
  // derniers tirages, numéros qui sortent le plus et le moins, répartition des couleurs
  function stats(hist) {
    if (!hist.length) return '<p style="margin:0;font-size:13.5px;opacity:.75">Les numéros s\'afficheront ici après le premier tirage.</p>';
    const f = Array(37).fill(0), vu = Array(37).fill(Infinity); hist.forEach((n, i) => { f[n]++; vu[n] = Math.min(vu[n], i); });
    const tri = f.map((q, n) => [n, q]), chauds = tri.filter(x => x[1]).sort((a, b) => b[1] - a[1] || vu[a[0]] - vu[b[0]]).slice(0, 4), froids = tri.slice().sort((a, b) => a[1] - b[1] || vu[b[0]] - vu[a[0]] || a[0] - b[0]).slice(0, 4), c = { rouge: 0, noir: 0, vert: 0 }; hist.forEach(n => c[coul(n)]++);
    return `<div class="rr-grille">${hist.slice(0, 20).map(n => pastille(n)).join('')}</div><div class="rr-chauds"><div><span>Sortent souvent</span><p>${chauds.map(([n, q]) => pastille(n, `<small>${q}</small>`)).join('')}</p></div><div><span>Se font attendre</span><p>${froids.map(([n]) => pastille(n)).join('')}</p></div></div><div class="rr-part" aria-label="Répartition des couleurs">${['rouge', 'vert', 'noir'].filter(k => c[k]).map(k => `<i class="${k}" style="flex-grow:${c[k]}">${Math.round(c[k] / hist.length * 100)} %</i>`).join('')}</div>`;
  }
  /* ---------- Sons de la bille : le roulement ralentit avec elle, chaque choc de la simulation s'entend ---------- */
  function sons(roue) {
    let b = null, iv = 0; const arrete = ms => { clearInterval(iv); iv = 0; if (b) { b.stop(ms || 120); b = null; } };
    return {
      arrete,
      evt(type, o = {}) {
        const f = o.force || .5, pan = o.pan || 0, J = (n, p) => Sons.joue(n, Object.assign({ pan }, p));
        if (type === 'roule') { arrete(60); b = Sons.boucle('bille_tourne', { v: .5, vitesse: 1.2 }); iv = setInterval(() => { const r = roue(), e = r && r.etat(); if (!e || !b) return; if (e.vb <= 0) return arrete(260); b.vitesse(.62 + Math.min(1, e.vb / 13) * .75); b.volume(.16 + Math.min(1, e.vb / 11) * .5); }, 80); }
        else if (type === 'losange') J('bille_rebond', { v: .45 + .6 * f }); else if (type === 'cloison') { J('roue_tic', { v: .5 + .6 * f }); J('bille_rebond', { v: .3 * f, vitesse: 1.15 }); }
        else if (type === 'case') J('bille_tombe', { v: .25 + .5 * f }); else if (type === 'choc') J('bille_rebond', { v: .35 * f, vitesse: .85 }); else if (type === 'posee') J('bille_tombe', { v: .85 });
      },
      gain(mise, gain) { if (!mise) return; const m = gain / mise; if (gain > mise) Sons.joue(m >= 10 ? 'gain_gros' : m >= 3 ? 'gain_moyen' : 'gain_petit', { v: .8 }); else if (gain <= 0) Sons.joue('perte', { v: .5 }); }
    };
  }
  return { coul, pastille, dire, nf, chrono, majChrono, annonce, numero, historique, stats, sons };
})();
