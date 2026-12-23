'use strict';
/* =====================================================================
   JEUX/PO.JS — la table de poker (écran)
   Le serveur envoie « po-ev » : { t: ce qui vient de se passer, …, e: l'état complet vu par MOI }.
   On joue les événements un par un (file), chacun avec son animation, puis on se cale sur l'état.
   Si on prend du retard (onglet caché…), on saute les animations et on affiche directement le dernier état.
   Toutes les tailles sont en « unités de table » : calc(N * var(--k)), --k = 1 px pour une table de 390 px de large.
   ===================================================================== */
(() => {
  const P = { e: null, file: [], occupe: false, n: 0, sid: null, pre: null, preMax: 0, rel: null, conf: 0, cave: null, gb: 0, robots: 3, style: 'melange', recave: 0, emp: {}, graines: null, hist: [], dim: null, coeur: null, attente: false, mode: 'v', vivant: false, tours: 0, session: 0 };
  let el, boite, scene;
  const q = s => el.querySelector(s), id = i => document.getElementById(i);
  const son = (n, o) => { try { return Sons.joue(n, o); } catch (e) { return null; } };
  const calme = () => Kit.calme(), dors = ms => new Promise(r => setTimeout(r, ms));
  const ck = c => [((c >> 2) + 1) % 13, c & 3];
  const court = n => { n = Math.round(n || 0); const f = (v, u) => (Math.floor(v * 10) / 10).toLocaleString('fr-FR') + ' ' + u; return n < 1e5 ? n.toLocaleString('fr-FR') : n < 1e6 ? f(n / 1e3, 'k') : n < 1e9 ? f(n / 1e6, 'M') : f(n / 1e9, 'Md'); };
  const jetons = n => `${court(n)} jeton${n > 1 ? 's' : ''}`;
  const PROFIL = { serre: 'Serré', equilibre: 'Équilibré', agressif: 'Agressif' }, STYLES = { melange: 'Mélange', serre: 'Serrés', equilibre: 'Équilibrés', agressif: 'Agressifs' };
  const env = (ev, o) => Jeux.envoie('po-' + ev, o || {});

  /* ---------- 1. Géométrie : la même caméra que le rendu 3D ---------- */
  const CAM = { v: { a: 1.10, b: 1.70, el: 66, r: 1.44, c: 3.16, vy: -.14, rail: .225, bois: .10 }, h: { a: 1.80, b: 1.04, el: 57, r: .70, c: 4.70, vy: 0, rail: .25, bois: .12 } };
  Object.values(CAM).forEach(m => {
    const e = m.el * Math.PI / 180; m.d = m.c * 60 / 36; m.ce = Math.cos(e); m.se = Math.sin(e); m.milieu = m.bois + .012 + m.rail / 2;
    // contour de la table, parcouru dans le sens des aiguilles d'une montre depuis le bas (moi)
    const L = [], n = 2.45; let s = 0, px, py;
    for (let i = 0; i <= 720; i++) { const t = -Math.PI / 2 - i / 720 * 2 * Math.PI, c = Math.cos(t), z = Math.sin(t), x = m.a * Math.sign(c) * Math.abs(c) ** (2 / n), y = m.b * Math.sign(z) * Math.abs(z) ** (2 / n);
      let nx = Math.sign(x) * Math.abs(x / m.a) ** (n - 1) / m.a, ny = Math.sign(y) * Math.abs(y / m.b) ** (n - 1) / m.b; const h = Math.hypot(nx, ny) || 1; if (i) s += Math.hypot(x - px, y - py); px = x; py = y; L.push([s, x, y, nx / h, ny / h]); }
    m.L = L; m.tour = s;
  });
  function proj(m, x, y, z = 0) { const rx = x, ry = y - m.vy + m.ce * m.d, rz = z - m.se * m.d, prof = ry * m.ce - rz * m.se, haut = ry * m.se + rz * m.ce, f = 60 / 36 / prof; return [.5 + rx * f, .5 - haut * f / m.r, m.d / prof]; }
  // point du bord : f = fraction du tour depuis le bas, dec = décalage vers l'extérieur, le = glissement le long du bord
  function bord(m, f, dec, z, le = 0) { const s = (((f + le / m.tour) % 1) + 1) % 1 * m.tour; let i = m.L.findIndex(p => p[0] >= s); if (i < 0) i = m.L.length - 1; const p = m.L[i]; return proj(m, p[1] + p[3] * dec, p[2] + p[4] * dec, z); }

  function mesure() {
    const W = scene.clientWidth, H = scene.clientHeight; if (!W || !H) return false;
    const mode = W / H > 1.02 ? 'h' : 'v', m = CAM[mode];
    // l'ovale peut être un peu tassé ou étiré pour remplir l'écran, sans que ça se voie
    let w = Math.min(W, H / m.r * (mode === 'v' ? 1.2 : 1.1)), h = Math.min(H, w * m.r * 1.1); w = Math.round(w); h = Math.round(h);
    if (P.dim && P.dim.w === w && P.dim.h === h && P.mode === mode) return true;
    P.mode = mode; P.dim = { w, h, m }; boite.style.width = w + 'px'; boite.style.height = h + 'px';
    const k = mode === 'v' ? Math.min(w / 390, h / 540) : Math.min(w / 750, h / 525); boite.style.setProperty('--k', k.toFixed(4) + 'px'); boite.style.setProperty('--ke', k.toFixed(4)); boite.dataset.mode = el.dataset.mode = mode;
    const im = q('.po-img'), src = `/img/po/table-${mode}.webp`; if (im._f !== src) { im._f = src; im.src = src; } tapis();
    return true;
  }
  const tapis = () => { const im = el && q('.po-img'), f = im && im._f; if (f) Skins.tapis(f).then(u => { if (im._f === f && im.getAttribute('src') !== u) im.src = u; }); }; Bus.sur('skins', tapis);
  const kpx = () => parseFloat(boite.style.getPropertyValue('--k')) || 1;
  // place de chaque joueur à l'écran : moi toujours en bas, les autres dans le sens des aiguilles d'une montre
  function places(e) {
    const { w, h, m } = P.dim, O = {}, S = e.sieges.filter(Boolean).map(s => s.i), me = e.moi, autres = [];
    for (let k = 0; k < 8; k++) { const i = ((me >= 0 ? me : 0) + k) % 8; if (S.includes(i) && i !== me) autres.push(i); }
    const n = autres.length, K = kpx(), px = p => ({ x: p[0] * w, y: p[1] * h, s: p[2] });
    const mets = (i, f, moi) => {
      const o = O[i] = px(bord(m, f, m.milieu, .1)), v = P.mode === 'v';
      o.moi = moi; o.jet = px(bord(m, f, moi ? (v ? -.86 : -.62) : v ? -.42 : -.46, 0)); o.bou = px(bord(m, f, v ? -.20 : -.17, .01, (moi ? (v ? -.80 : -.66) : v ? .40 : .42)));
      if (v) { // téléphone : le tableau occupe toute la largeur du feutre, les mises des joueurs de côté se posent au-dessus ou en dessous
        const c = proj(m, 0, .12)[1] * h, marge = 62 * K; if (!moi && Math.abs(o.jet.y - c) < marge && Math.abs(o.jet.x - w / 2) > 50 * K) o.jet.y = c + (o.y <= c + 6 * K ? -marge : marge);
        if (moi) { o.y = h - 27 * K; o.x = w / 2; }
      } else if (moi) { o.y = h - 34 * K; o.x = w / 2; }
      o.y = Math.max((v ? 56 : 62) * K, o.y); if (!moi) o.x = Math.max(45 * K, Math.min(w - 45 * K, o.x)); return o;
    };
    if (me >= 0) mets(me, 0, true);
    autres.forEach((i, k) => mets(i, me >= 0 ? .5 + ((k + 1) / (n + 1) - .5) * (P.mode === 'v' ? .93 : .9) : (k + .5) / n, false));
    return O;
  }

  /* ---------- 2. Jetons ---------- */
  const VAL = [5000, 1000, 500, 100, 50, 25, 10, 5, 1], FAM = { 1: 1, 5: 5, 10: 10, 25: 25, 50: 50, 100: 100, 500: 500, 1000: 1000, 5000: 5000 };
  // le montant en vrais jetons ; au-delà de 50 000, on change d'échelle pour garder des piles lisibles
  function decompose(n) { let ech = 1; while (n / ech > 40000) ech *= 10; let r = Math.max(1, Math.round(n / ech)); const L = []; for (const v of VAL) { let k = Math.floor(r / v); r -= k * v; if (k) L.push([v, k]); } return L; }
  function pileHTML(n, maxCol = 3, maxH = 9) {
    if (!(n > 0)) return '';
    const cols = []; for (const [v, k] of decompose(n)) { let r = k; while (r > 0) { const d = cols[cols.length - 1]; if (d && d.length < maxH && (r < 3 || d.length < 4)) { d.push(v); r--; } else cols.push([v]), r--; } }
    const C = cols.slice(0, maxCol).reverse();
    return `<span class="po-pile" style="--c:${C.length}">${C.map((c, i) => `<span class="po-col" style="--i:${i}">${c.map((v, j) => `<i style="--j:${j};--r:${(j * 47 + i * 23) % 3}" class="po-jt" data-v="${FAM[v]}"></i>`).join('')}</span>`).join('')}</span>`;
  }

  /* ---------- 3. Petites pièces de l'écran ---------- */
  const carteH = (c, o = {}) => c == null ? Kit.carte3d(null, null, Object.assign({ dos: 'ebene' }, o)) : Kit.carte3d(...ck(c), Object.assign({ dos: 'ebene' }, o));
  const mini = c => `<i class="po-mini${(c & 3) === 1 || (c & 3) === 2 ? ' r' : ''}">${['2', '3', '4', '5', '6', '7', '8', '9', '10', 'V', 'D', 'R', 'A'][c >> 2]}<u>${'♠♥♦♣'[c & 3]}\uFE0E</u></i>`;
  const jeuDe = nom => { const p = (Jeux.room() ? Jeux.room().players : []).find(x => x.name === nom); return p ? p.cos : null; };
  const avatar = s => s.robot ? `<span class="po-med"><b>${esc(s.nom[0])}</b></span>` : avHTML(s.nom, jeuDe(s.nom), 46);
  const dit = s => ({ couche: 'Couché', check: 'Checke', suit: 'Suit ' + court(s.derM), mise: 'Mise ' + court(s.derM), relance: 'Relance à ' + court(s.derM) }[s.der] || '');
  const bref = n => (/^(Deux paires|Full|Suite|Couleur|Quinte flush royale|Quinte flush|Carré|Brelan)/.exec(n) || [n])[0]; // sous un joueur : juste la famille
  const ring = '<svg class="po-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><circle class="t" cx="50" cy="50" r="46" pathLength="100"/></svg>';

  function siege(s) { return id('poS' + s); }
  function peintSieges(e, o = {}) {
    const box = id('poSieges'), O = P.pos = places(e), num = e.num;
    for (let i = 0; i < 8; i++) {
      const s = e.sieges[i]; let d = siege(i);
      if (!s) { if (d) { d.remove(); const c = id('poC' + i); if (c) c.remove(); } continue; }
      if (d && d._nom !== s.nom) { d.remove(); d = null; const c = id('poC' + i); if (c) c.remove(); }
      if (!d) {
        d = document.createElement('div'); d.id = 'poS' + i; d.className = 'po-siege'; d._nom = s.nom;
        d.innerHTML = `<div class="po-av">${ring}<span class="po-avi">${avatar(s)}</span><em class="po-eq"></em></div><div class="po-plaque"><span class="po-nom">${s.robot ? esc(s.nom) : nm(s.nom)}</span><b class="po-tap"></b></div><span class="po-der"></span>`;
        box.append(d); if (o.anime && !calme()) d.animate([{ opacity: 0, scale: .7 }, { opacity: 1, scale: 1 }], { duration: 420, easing: 'cubic-bezier(.32,.72,0,1)' });
      }
      const p = O[i]; d.style.setProperty('--x', p.x.toFixed(1) + 'px'); d.style.setProperty('--y', p.y.toFixed(1) + 'px');
      const tour = e.tour && e.tour.s === i, gagne = e.fin && e.fin.gains[i];
      d.className = 'po-siege' + (p.moi ? ' moi' : '') + (s.couche ? ' couche' : '') + (tour ? ' tour' : '') + (gagne ? ' gagne' : '') + (e.phase === 'fin' && e.fin && !gagne ? ' perd' : '') + (s.absent || s.pause || s.leve ? ' absent' : '') + (e.spectacle && Array.isArray(s.cartes) ? ' ouvert' : '') + (s.attend && !s.absent && !s.pause ? ' attend' : '') + (s.atapis ? ' atapis' : '') + (p.y < P.dim.h * .3 ? ' haut' : '') + (p.x < P.dim.w * .5 - 4 ? ' g' : p.x > P.dim.w * .5 + 4 ? ' d' : '');
      const t = d.querySelector('.po-tap'), txt = s.ruine ? 'À sec' : court(s.tapis); if (t.textContent !== txt) t.textContent = txt;
      const der = s.leve ? 'Parti' : s.absent ? 'Absent' : s.pause ? 'En pause' : s.atapis ? (e.spectacle && i !== e.moi ? '' : 'Tapis') : e.phase === 'fin' && e.fin && e.fin.noms[i] ? bref(e.fin.noms[i]) : s.attend ? 'Prochaine main' : dit(s);
      const D = d.querySelector('.po-der'); if (D.textContent !== der) { D.textContent = der; D.classList.toggle('on', !!der); } D.classList.toggle('main', !!(e.phase === 'fin' && e.fin && e.fin.noms[i])); D.classList.toggle('fort', s.atapis === 1 || s.der === 'relance');
      const E = d.querySelector('.po-eq'), eq = s.eq != null && !s.couche ? s.eq : null;
      E.classList.toggle('on', eq != null && e.phase === 'jeu'); if (eq != null && E._v !== eq) { compte(E, E._v || 0, eq); E._v = eq; } if (eq == null) E._v = null;
      peintCartes(e, s, p, num, o);
    }
    [...box.querySelectorAll('.po-cartes')].forEach(c => { if (!e.sieges[+c.dataset.s]) c.remove(); });
    minuterie(e);
  }
  function compte(E, a, b) { const t0 = performance.now(), d = calme() ? 1 : 600, pas = t => { const k = Math.min(1, (t - t0) / d), v = a + (b - a) * (1 - (1 - k) ** 3); E.textContent = (v >= 99.95 ? 100 : v < 10 && v > 0 && k === 1 ? v.toFixed(1).replace('.', ',').replace(',0', '') : Math.round(v)) + ' %'; if (k < 1 && E._v === b) requestAnimationFrame(pas); }; E._v = b; requestAnimationFrame(pas); }
  // les deux cartes d'un joueur : cachées, montrées, ou jetées
  function peintCartes(e, s, p, num, o) {
    let c = id('poC' + s.i); const vis = Array.isArray(s.cartes), cle = s.cartes ? num + '' : '';
    if (!s.cartes) { if (c && !c._jete) { c._jete = true; jette(c); } return; }
    if (!c || c._cle !== cle) {
      if (c) c.remove(); c = document.createElement('div'); c.id = 'poC' + s.i; c.dataset.s = s.i; c._cle = cle;
      const dq = { de: s.nom }; c.innerHTML = [0, 1].map(k => vis && !(p.moi && o.distribue) ? carteH(s.cartes[k], dq) : carteH(null, dq)).join(''); c._vis = vis && !(p.moi && o.distribue); id('poSieges').append(c);
    }
    c.style.setProperty('--x', p.x.toFixed(1) + 'px'); c.style.setProperty('--y', p.y.toFixed(1) + 'px');
    if (vis && !c._vis && !(p.moi && o.distribue)) { c._vis = true; [...c.children].forEach((x, k) => setTimeout(() => { Kit.revele(x, ...ck(s.cartes[k])); if (!k) son('carte_retourne', { v: .7, pan: pan(p.x) }); }, k * 90)); }
    const f = e.phase === 'fin' && e.fin, best = f && f.gains[s.i] && f.abattage ? new Set(f.cinq) : null;
    c.className = 'po-cartes' + (p.moi ? ' moi' : '') + (vis && !p.moi && c._vis ? ' montre' : '') + (s.couche ? ' couche' : '') + (f && f.gains[s.i] ? ' gagne' : f && vis ? ' perd' : '');
    if (vis) [...c.children].forEach((x, k) => x.classList.toggle('belle', !!(best && best.has(s.cartes[k]))));
  }
  const pan = x => P.dim ? Math.max(-.8, Math.min(.8, (x / P.dim.w - .5) * 1.5)) : 0;
  function jette(c) { // les cartes glissent vers la défausse
    if (calme() || !P.dim) return c.remove();
    const r = c.getBoundingClientRect(), b = boite.getBoundingClientRect(), dx = b.left + b.width * .5 - r.left - r.width / 2, dy = b.top + b.height * .30 - r.top - r.height / 2;
    [...c.children].forEach((x, k) => Kit.cache(x)); c.style.zIndex = 1;
    c.animate([{ translate: '0 0', opacity: 1 }, { translate: `${dx * .8}px ${dy * .8}px`, rotate: '70deg', scale: .7, opacity: 0 }], { duration: 480, easing: 'cubic-bezier(.4,0,.5,1)', fill: 'forwards' }).finished.then(() => c.remove(), () => c.remove());
  }
  function minuterie(e) {
    for (let i = 0; i < 8; i++) {
      const d = siege(i); if (!d) continue; const t = d.querySelector('.po-ring .t');
      if (!e.tour || e.tour.s !== i || !e.sieges[i]) { if (d._an) { d._an.cancel(); d._an = null; } d._t = null; d.classList.remove('presse'); continue; }
      const cle = e.num + ':' + e.tour.s + ':' + e.haut + ':' + e.sieges[i].total + ':' + e.table.length; if (d._t === cle && d._an) continue;
      if (d._an) d._an.cancel(); d._t = cle; const reste = Math.max(0, e.tour.reste - (performance.now() - P.recu)), res = e.tour.reserve, tot = e.tour.sur;
      d._an = t.animate([{ strokeDashoffset: 100 - Math.min(1, reste / tot) * 100 }, { strokeDashoffset: 100 }], { duration: Math.max(1, reste), fill: 'forwards' });
      clearTimeout(P.tPresse); P.tPresse = setTimeout(() => { if (d._t === cle) d.classList.add('presse'); if (res > 0 && d._t === cle) { d._an = t.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: 100 }], { duration: res, fill: 'forwards' }); } }, reste);
      if (i === e.moi) { clearTimeout(P.tTic); const n = P.vivant; P.tTic = setTimeout(function f() { if (P.vivant !== n || d._t !== cle) return; son('tic', { v: .6 }); P.tTic = setTimeout(f, 1000); }, Math.max(0, reste - 6000)); }
    }
  }

  /* ---------- 4. Tableau, mises, pot ---------- */
  function peintMises(e) {
    const box = id('poMises');
    for (let i = 0; i < 8; i++) {
      const s = e.sieges[i], n = s && e.phase === 'jeu' ? s.mise || 0 : 0; let d = id('poM' + i);
      if (!n) { if (d) d.remove(); continue; }
      if (!d) { d = document.createElement('div'); d.id = 'poM' + i; d.className = 'po-mise'; box.append(d); } if (d._nom !== s.nom) { d._nom = s.nom; d.style.cssText += ';' + Skins.jetons(s.nom); } // ses jetons, sa matière
      const p = P.pos[i]; if (!p) continue; d.style.setProperty('--x', p.jet.x.toFixed(1) + 'px'); d.style.setProperty('--y', p.jet.y.toFixed(1) + 'px');
      if (d._n !== n) { d._n = n; d.innerHTML = pileHTML(n, 2, 7) + `<b>${court(n)}</b>`; }
    }
  }
  function peintPot(e) {
    const box = id('poPot'), pots = e.phase === 'fin' ? [] : e.pots, tot = pots.reduce((a, b) => a + b, 0); box.classList.toggle('on', tot > 0);
    const cle = pots.join('|'); if (box._c === cle) return; box._c = cle;
    box.innerHTML = pots.map((v, i) => `<div class="po-un">${pileHTML(v, 3, 9)}<b>${pots.length > 1 ? `<small>${i ? 'Pot annexe' + (pots.length > 2 ? ' ' + i : '') : 'Pot principal'}</small>` : '<small>Pot</small>'}${court(v)}</b></div>`).join('');
  }
  const placeTableau = () => { const { h, m } = P.dim; boite.style.setProperty('--yt', (proj(m, 0, P.mode === 'v' ? .12 : .06)[1] * h).toFixed(1) + 'px'); boite.style.setProperty('--yp', (proj(m, 0, P.mode === 'v' ? .66 : .56)[1] * h).toFixed(1) + 'px'); };
  function peintTableau(e) {
    const box = id('poTableau'); if (e.table.length < box.children.length || box._num !== e.num) { box.innerHTML = ''; box._num = e.num; }
    for (let k = box.children.length; k < e.table.length; k++) box.insertAdjacentHTML('beforeend', carteH(e.table[k]));
    const f = e.phase === 'fin' && e.fin && e.fin.abattage ? new Set(e.fin.cinq) : null; [...box.children].forEach((x, k) => { x.classList.toggle('belle', !!(f && f.has(e.table[k]))); x.classList.toggle('terne', !!(f && !f.has(e.table[k]))); });
  }
  function peintBouton(e) {
    const b = id('poBouton'), p = P.pos[e.bouton]; b.classList.toggle('on', !!(p && e.num && (e.phase !== 'attente' || e.sieges.filter(Boolean).length > 1))); if (!p) return;
    b.style.setProperty('--x', p.bou.x.toFixed(1) + 'px'); b.style.setProperty('--y', p.bou.y.toFixed(1) + 'px');
  }
  function peint(e, o = {}) {
    if (!mesure()) return; placeTableau(); peintSieges(e, o); peintMises(e); peintPot(e); if (!o.sansTableau) peintTableau(e); peintBouton(e);
    scene.classList.toggle('tension', !!e.spectacle && e.phase === 'jeu'); scene.classList.toggle('vide', !e.sieges.some(Boolean)); scene.classList.toggle('fini', e.phase === 'fin');
    if (e.phase !== 'fin') annonce('');
    maMain(e); battement(!!e.spectacle && e.phase === 'jeu'); carton(e); cta(e); cote(e);
  }
  function maMain(e) { const b = id('poForce'), s = e.moi >= 0 ? e.sieges[e.moi] : null, t = s && e.maMain && !s.couche && e.phase === 'jeu' ? e.maMain : ''; if (b.textContent !== t && t) b.textContent = t; b.classList.toggle('on', !!t); if (e.moi >= 0 && P.pos[e.moi]) b.style.setProperty('--y', P.pos[e.moi].y.toFixed(1) + 'px'); }
  function annonce(t, s = '') { const a = id('poAnnonce'); if (!t) return a.classList.remove('on'); a.innerHTML = `<b>${t}</b>${s ? `<span>${s}</span>` : ''}`; a.classList.remove('on'); void a.offsetWidth; a.classList.add('on'); }
  function battement(on) { if (on === !!P.coeur) return; if (on) { try { P.coeur = Sons.boucle('coeur', { v: .5 }) || { stop() {} }; } catch (e) { P.coeur = { stop() {} }; } } else { P.coeur.stop(500); P.coeur = null; } }

  /* ---------- 5. Les événements, un par un ---------- */
  const glisse = 'cubic-bezier(.22,.8,.24,1)';
  // un élément s'envole d'un point à un autre de la table (coordonnées en px de la boîte)
  function vole(html, a, b, ms = 420, delai = 0, cls = '') {
    if (calme()) return Promise.resolve(); const d = document.createElement('div'); d.className = 'po-vol ' + cls; d.innerHTML = html; id('poVols').append(d);
    const haut = Math.min(46, Math.hypot(b.x - a.x, b.y - a.y) * .12) * kpx();
    return d.animate([{ transform: `translate(${a.x}px,${a.y}px) translate(-50%,-50%) scale(.92)` }, { transform: `translate(${(a.x + b.x) / 2}px,${(a.y + b.y) / 2 - haut}px) translate(-50%,-50%) scale(1.06)`, offset: .5 }, { transform: `translate(${b.x}px,${b.y}px) translate(-50%,-50%) scale(1)` }], { duration: ms, delay: delai, easing: glisse, fill: 'both' }).finished.then(() => d.remove(), () => d.remove());
  }
  const pointPot = () => ({ x: P.dim.w / 2, y: parseFloat(boite.style.getPropertyValue('--yp')) });
  // toutes les mises posées devant les joueurs glissent vers le pot
  async function ramasse(avant) {
    const M = [...id('poMises').children]; if (!M.length || !P.dim) return; son('jetons_ramasse', { v: .55 });
    if (calme()) return M.forEach(m => m.remove()); const c = pointPot();
    await Promise.all(M.map((m, k) => { const x = parseFloat(m.style.getPropertyValue('--x')), y = parseFloat(m.style.getPropertyValue('--y')); m.querySelector('b').style.opacity = 0; return m.animate([{ translate: '0 0' }, { translate: `${c.x - x}px ${c.y - y}px`, scale: .9 }], { duration: 380, delay: k * 35, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' }).finished.catch(() => {}); }));
    M.forEach(m => m.remove());
  }
  async function distribue(e, ordre) {
    const c = pointPot(), n = ordre.length; son('melange', { v: .5 }); await dors(260);
    ordre.forEach((i, r) => { const b = id('poC' + i); if (!b) return; const p = P.pos[i];
      [...b.children].forEach((x, k) => { const t = (k * n + r) * 85; x.animate([{ translate: `${c.x - p.x}px ${c.y - p.y}px`, rotate: '-140deg', opacity: 0 }, { opacity: 1, offset: .15 }, { translate: '0 0', rotate: '0deg', opacity: 1 }], { duration: 380, delay: t, easing: glisse, fill: 'backwards' }); setTimeout(() => P.vivant && son('carte_glisse', { v: .45, pan: pan(p.x) }), t + 40); }); });
    await dors(n * 2 * 85 + 260);
    const m = e.moi >= 0 && id('poC' + e.moi); if (m && Array.isArray(e.sieges[e.moi].cartes) && !m._vis) { m._vis = true; e.sieges[e.moi].cartes.forEach((x, k) => { if (m.children[k]) setTimeout(() => Kit.revele(m.children[k], ...ck(x)), k * 110); }); son('carte_retourne', { v: .8 }); }
  }
  async function pose(e, tension) { // flop, turn, river
    const box = id('poTableau'), deja = box.children.length, neuves = e.table.slice(deja); if (box._num !== e.num) { box.innerHTML = ''; box._num = e.num; }
    box.insertAdjacentHTML('beforeend', neuves.map(() => carteH(null)).join('')); const N = [...box.children].slice(-neuves.length); if (!N.length) return;
    const lent = tension && !calme();
    if (!calme()) N.forEach((x, k) => x.animate([{ translate: `0 ${-90 * kpx()}px`, rotate: '-24deg', opacity: 0 }, { translate: '0 0', rotate: '0deg', opacity: 1 }], { duration: 340, delay: k * 70, easing: glisse, fill: 'backwards' }));
    son('carte_glisse', { v: .6 }); await dors(calme() ? 30 : 260 + N.length * 50);
    if (lent) { if (e.table.length === 5) { son('roulement_tambour', { v: .28 }); } N.forEach(x => x.classList.add('lente')); await dors(e.table.length === 5 ? 650 : 250); }
    N.forEach((x, k) => setTimeout(() => { if (x.isConnected) { Kit.revele(x, ...ck(neuves[k])); son('carte_retourne', { v: .8, vitesse: 1 + k * .04 }); } }, k * (lent ? 260 : 120)));
    await dors((lent ? 420 : 160) + N.length * (lent ? 200 : 60));
  }
  function proclame(e, k = 0) { // « Tu gagnes 240 · Full aux dames par les rois »
    const f = e.fin, p = f && f.pots[k]; if (!p) return;
    const noms = i => { const s = e.sieges[i]; return i === e.moi ? 'Toi' : s ? esc(s.nom) : ''; }, n = f.pots.length;
    annonce(p.s.length > 1 ? `Partage : ${p.s.map(noms).join(' et ')}` : p.s.includes(e.moi) ? `Tu gagnes ${court(p.montant)}` : `${noms(p.s[0])} gagne ${court(p.montant)}`,
      [n > 1 ? (k ? 'Pot annexe' : 'Pot principal') : '', p.nom || (n > 1 ? '' : 'Tout le monde s\'est couché')].filter(Boolean).join(' · '));
  }
  async function victoire(e) { // les pots partent vers les gagnants, un par un
    const f = e.fin, c = pointPot();
    if (f.abattage) await dors(e.spectacle ? 350 : 750);
    peintTableau(e); peintSieges(e);
    for (let k = 0; k < f.pots.length; k++) {
      const p = f.pots[k], moi = p.s.includes(e.moi); proclame(e, k);
      if (moi) son(p.montant >= 40 * e.gb ? 'gain_moyen' : 'gain_petit', { v: .8 }); else if (k === 0) son('jetons_pile', { v: .5 });
      const un = id('poPot').children[0]; if (un) un.classList.add('parti');
      p.s.forEach((s, j) => { const d = P.pos[s]; if (d) vole(pileHTML(p.parts[j], 3, 9), c, d, 620, 120 + j * 90).then(() => { const t = document.createElement('span'); t.className = 'po-plus on'; t.textContent = '+' + court(p.parts[j]); t.style.left = d.x + 'px'; t.style.top = d.y - 34 * kpx() + 'px'; t.onanimationend = () => t.remove(); id('poVols').append(t); if (P.vivant) son('jetons_pile', { v: .6, pan: pan(d.x) }); }); });
      await dors(k < f.pots.length - 1 ? 1250 : 500); if (un) un.remove();
    }
  }
  async function traite(v) {
    const e = v.e, av = P.e, vite = P.file.length > 2 || document.hidden || !av || P.saute; P.e = e; P.recu = v._t; if (e.empreinte) P.emp[e.num] = e.empreinte;
    if (!mesure()) return;
    if (av && av.num !== e.num) { P.pre = null; id('poPot').innerHTML = ''; id('poPot')._c = null; }
    if (vite || calme() && v.t !== 'fin') { id('poVols').innerHTML = ''; sons(v, e); peint(e); if (e.phase === 'fin' && v.t !== 'montre') proclame(e); return; }
    const s = v.s != null ? e.sieges[v.s] : null, p = v.s != null && P.pos ? P.pos[v.s] : null;
    switch (v.t) {
      case 'main': peint(e, { distribue: true }); son('jeton_pose', { v: .5 }); await distribue(e, v.ordre); break;
      case 'action': {
        if (v.montant > 0 && p) { vole(`<span style="${s ? Skins.jetons(s.nom) : ''}">${pileHTML(v.montant, 2, 6)}</span>`, p, p.jet, 300).then(() => {}); setTimeout(() => sons(v, e), 200); await dors(230); } else sons(v, e);
        peint(e, { sansTableau: true }); if (v.tapis) secousse(); if (v.s === e.moi && !v.parti) vibre(12); break; }
      case 'rue': {
        // les nouvelles chances ne s'affichent qu'une fois la carte retournée : pas de suspense gâché
        peintSieges(Object.assign({}, e, { sieges: e.sieges.map((x, i) => x && Object.assign({}, x, { eq: (av.sieges[i] || {}).eq })) })); await ramasse(av); peintMises(e); peintPot(e); await pose(e, e.spectacle); peint(e); break; }
      case 'cartes': await ramasse(av); peint(e); await dors(500); break;
      case 'fin': await ramasse(av); { const cp = Object.assign({}, e, { fin: null }); peintSieges(cp); peintMises(e); const pot = id('poPot'); if (av && !pot.children.length) peintPot(Object.assign({}, av, { pots: e.fin.pots.map(x => x.montant) })); else if (av) { pot._c = null; peintPot(Object.assign({}, av, { phase: 'jeu', pots: e.fin.pots.map(x => x.montant) })); pot.classList.add('on'); } } cta(e); maMain(e); battement(false); scene.classList.remove('tension'); await victoire(e); peint(e); break;
      default: sons(v, e); peint(e, { anime: v.arrive != null });
    }
    if (v.t === 'tour' && e.o && !P.saute) monTour(e);
  }
  function sons(v, e) {
    const o = { pan: v.s != null && P.pos && P.pos[v.s] ? pan(P.pos[v.s].x) : 0 };
    if (v.t === 'action') { if (v.tapis) { son('tapis', Object.assign({ v: .9 }, o)); } else if (v.a === 'check') son('check', Object.assign({ v: .8 }, o)); else if (v.a === 'couche') son('coucher', Object.assign({ v: .7 }, o)); else son(v.montant > 6 * e.gb ? 'jetons_pile' : 'jeton_pose', Object.assign({ v: .8 }, o)); }
    else if (v.t === 'rue') son('carte_retourne', { v: .6 }); else if (v.arrive != null) son('jetons_pile', { v: .5 });
  }
  const vibre = n => { try { if (navigator.vibrate && !calme()) navigator.vibrate(n); } catch (e) {} };
  const secousse = () => { if (!calme()) boite.animate([{ translate: '0 0' }, { translate: '0 2px' }, { translate: '0 -1px' }, { translate: '0 0' }], { duration: 220 }); };
  async function vide() { if (P.occupe) return; P.occupe = true; const n = P.vivant; while (P.file.length && P.vivant === n) { const v = P.file.shift(); try { await traite(v); } catch (e) { console.error('poker', e); try { peint(P.e); } catch (x) {} } } if (P.vivant === n) P.occupe = false; }
  function monTour(e) {
    P.rel = null; P.conf = 0;
    if (P.pre) { const pre = P.pre; P.pre = null; const o = e.o; if (pre === 'passe') { setTimeout(() => agis(o.check ? 'check' : 'couche'), 260); return cta(e); } if (pre === 'suit' && !o.check && o.suivre <= P.preMax) { setTimeout(() => agis('suit'), 260); return cta(e); } if (pre === 'suit' && o.check) { setTimeout(() => agis('check'), 260); return cta(e); } }
    son('notification', { v: .45 }); vibre(25); cta(e);
  }

  /* ---------- 6. Mes commandes ---------- */
  function agis(a, total) { const e = P.e; if (!e || !e.o) return; env('agir', { a, total, num: e.num }); P.rel = null; P.conf = 0; const o = e.o; e.o = null; if (e.tour) e.tour = null; cta(e); setTimeout(() => { if (P.e === e && !e.o) { e.o = o; cta(e); } }, 2500); }
  const cran = v => { const e = P.e, o = e.o, p = Math.max(1, e.pb); v = v >= o.max ? o.max : Math.round(v / p) * p; return Math.max(o.min, Math.min(o.max, v)); };
  function raccourcis(e) { const o = e.o, moi = e.sieges[e.moi], base = e.pot + o.suivre, L = [[o.max === o.min ? null : 'Min', o.min], ['½ pot', cran(e.haut + base * .5)], ['Pot', cran(e.haut + base)], ['Tapis', o.max]]; return L.filter(x => x[0]); }
  function cta(e) {
    const b = id('poBtns'), r = id('poRelance'), moi = e.moi >= 0 ? e.sieges[e.moi] : null, o = e.o; let h = '', rel = '';
    const bt = (a, t, c = '', x = '') => `<button type="button" class="cz-btn ${c}" data-a="${a}"${x}>${t}</button>`;
    if (!moi && !e.attente && !e.sieges.some(s => !s)) h = '<p class="po-note">Les huit places sont prises. Tu peux regarder la partie en attendant.</p>';
    else if (!moi) h = e.attente ? '<p class="po-note">Ta main précédente se termine, tu pourras te rasseoir juste après.</p>' : bt('assis', `S'asseoir avec ${jetons(P.cave || 0)}`, 'cz-btn--gold cz-btn--xl cz-btn--block', e.cave && e.cave.max > 0 ? '' : ' disabled');
    else if (o) {
      const large = matchMedia('(min-width:1000px)').matches; if (!P.rel) P.rel = { ouvert: large, total: o.relance ? o.min : 0 };
      P.rel.total = o.relance ? Math.max(o.min, Math.min(o.max, P.rel.total)) : 0; const T = P.rel.total, tapis = T === o.max;
      h = bt('couche', 'Se coucher', 'cz-btn--ghost') + (o.check ? bt('check', 'Checker', 'po-oui') : bt('suit', o.suivre === moi.tapis ? (P.conf === 1 ? 'Confirmer' : 'Tapis') + `<small>${court(o.suivre)}</small>` : `Suivre<small>${court(o.suivre)}</small>`, 'po-oui'));
      if (o.relance) h += bt('relance', !P.rel.ouvert ? (o.min === o.max ? `Tapis<small>${court(o.max)}</small>` : o.ouvre ? 'Miser' : 'Relancer') : P.conf === 2 ? `Confirmer<small>tapis ${court(T)}</small>` : tapis ? `Tapis<small>${court(T)}</small>` : `${o.ouvre ? 'Miser' : 'Relancer à'}<small>${court(T)}</small>`, 'cz-btn--gold');
      if (o.relance && P.rel.ouvert && o.min < o.max) rel = `<div class="po-racc">${raccourcis(e).map(([t, v]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div><div class="po-curs"><button type="button" class="po-pm" data-d="-1" aria-label="Moins">${Kit.icone('moins')}</button><input type="range" id="poCurs" min="0" max="1000" step="1" aria-label="Montant de la relance"><button type="button" class="po-pm" data-d="1" aria-label="Plus">${Kit.icone('plus')}</button></div>`;
    } else if (moi.ruine) h = e.recaver.max > 0 ? bt('recave', `Recaver ${jetons(P.recave || e.recaver.defaut)}`, 'cz-btn--gold cz-btn--xl') + bt('leve', 'Quitter', 'cz-btn--ghost') : '<p class="po-note">Tu n\'as plus de jetons à poser sur cette table.</p>' + bt('leve', 'Quitter', 'cz-btn--ghost');
    else if (moi.pause) h = bt('reprendre', 'Reprendre la partie', 'cz-btn--gold cz-btn--xl cz-btn--block');
    else if (e.phase === 'fin' && e.peutMontrer) h = '<p class="po-note">Prochaine main dans un instant</p>' + bt('montre', 'Montrer mes cartes', 'cz-btn--ghost');
    else if (e.phase === 'jeu' && moi.cartes && !moi.couche && !moi.atapis && !e.spectacle) {
      const du = Math.max(0, Math.min(moi.tapis, e.haut - (moi.mise || 0))); if (P.pre === 'suit' && du > P.preMax) P.pre = null;
      h = `<button type="button" class="po-pre" data-pre="passe" aria-pressed="${P.pre === 'passe'}"><i></i>Checker ou se coucher</button><button type="button" class="po-pre" data-pre="suit" aria-pressed="${P.pre === 'suit'}"><i></i>${du ? 'Suivre ' + court(du) : 'Checker'}</button>`;
    } else {
      const seuls = e.sieges.filter(s => s && !s.leve && !s.absent && !s.pause && !s.ruine).length < 2;
      h = `<p class="po-note">${seuls ? (e.hote ? 'Invite un ami, ou ajoute un robot pour commencer.' : 'En attente d\'un autre joueur.') : moi.couche ? 'Tu t\'es couché. Prochaine main dans un instant.' : e.spectacle && e.phase === 'jeu' ? 'Plus personne ne peut miser : place aux cartes.' : moi.atapis ? 'Tu es à tapis.' : moi.attend ? 'Tu entres à la prochaine main.' : e.phase === 'fin' ? 'Prochaine main dans un instant' : 'Les cartes arrivent.'}</p>` + (seuls && e.hote ? bt('robot', 'Ajouter un robot', 'cz-btn--gold') : '');
    }
    if (b._h !== h) { b._h = h; b.innerHTML = h; } b.dataset.n = b.children.length;
    const cle = rel ? `${e.num}:${e.haut}:${o.min}:${o.max}` : ''; if (r._c !== cle) { r._c = cle; r.innerHTML = rel; r.classList.toggle('on', !!rel); el.classList.toggle('po-ouvert', !!rel); } if (rel) r.querySelectorAll('.po-racc button').forEach(x => x.classList.toggle('on', x === [...r.querySelectorAll('.po-racc button')].find(y => +y.dataset.v === P.rel.total)));
    if (rel) { const c = id('poCurs'); if (document.activeElement !== c || !P.glisse) { c.value = Math.round(1000 * Math.pow((P.rel.total - o.min) / Math.max(1, o.max - o.min), 1 / 2.2)); } c.style.setProperty('--v', c.value / 10 + '%'); }
    el.classList.toggle('po-montour', !!o);
  }
  function clicCta(x) {
    const e = P.e, a = x.dataset.a, o = e.o;
    if (x.dataset.pre) { const du = Math.max(0, e.haut - (e.sieges[e.moi].mise || 0)); P.pre = P.pre === x.dataset.pre ? null : x.dataset.pre; P.preMax = Math.min(du, e.sieges[e.moi].tapis); return cta(e); }
    if (x.dataset.v) { P.rel.total = cran(+x.dataset.v); P.conf = 0; return cta(e); }
    if (x.dataset.d) { P.rel.total = cran(P.rel.total + x.dataset.d * e.gb); P.conf = 0; return cta(e); }
    if (a === 'couche' || a === 'check') return agis(a);
    if (a === 'suit') { if (o.suivre === e.sieges[e.moi].tapis && P.conf !== 1) return confirme(1); return agis('suit'); }
    if (a === 'relance') { if (!P.rel.ouvert && o.min < o.max) { P.rel.ouvert = true; return cta(e); } if (P.rel.total === o.max && P.conf !== 2) { P.rel.ouvert = true; return confirme(2); } return agis('relance', P.rel.total); }
    if (a === 'assis') { env('assis', { cave: P.cave, gb: P.gb, robots: premier(e) ? Array.from({ length: P.robots }, (_, i) => P.style === 'melange' ? ['equilibre', 'serre', 'agressif'][i % 3] : P.style) : undefined }); return; }
    if (a === 'recave') return env('recave', { montant: P.recave || e.recaver.defaut });
    if (a === 'leve') return env('leve'); if (a === 'montre') return env('montre'); if (a === 'reprendre') return env('pause', { on: false });
    if (a === 'robot') return env('robot', { profil: P.style === 'melange' ? ['serre', 'equilibre', 'agressif'][Math.floor(Math.random() * 3)] : P.style });
  }
  function confirme(n) { P.conf = n; cta(P.e); clearTimeout(P.tConf); P.tConf = setTimeout(() => { if (P.conf === n) { P.conf = 0; if (P.e.o) cta(P.e); } }, 3500); }

  /* ---------- 7. Prendre place ---------- */
  const premier = e => !e.sieges.some(Boolean);
  function bornes(gb) { const s = S.balance, max = Math.min(s, 200 * gb), min = Math.min(20 * gb, max), v = Math.min(100 * gb, Math.max(s / 2, 20 * gb)); return { min, max, defaut: Math.min(max, Math.max(min, Math.round(v / gb) * gb)) }; }
  function carton(e) {
    const c = id('poCarton'), voir = e.moi < 0 && !e.attente && e.sieges.some(s => !s); c.classList.toggle('on', voir); if (!voir) { c._c = null; P.touche = false; return; }
    const un = premier(e); c.classList.toggle('bas', !un); if (!un) P.gb = e.gb; else if (!P.gb || !P.touche) P.gb = e.gb; const b = bornes(P.gb); if (P.cave == null || !P.touche || P.cave < b.min || P.cave > b.max) P.cave = b.defaut;
    const n = e.sieges.filter(Boolean).length, cle = [un, P.gb, b.min, b.max, n, e.choix.join()].join(':');
    if (c._c !== cle) {
      c._c = cle; const ouverts = e.choix.filter(g => g <= Math.max(2, S.balance / 10));
      c.innerHTML = `<h3>${un ? 'La table est libre' : n > 1 ? n + ' joueurs à table' : '1 joueur à table'}</h3><p class="po-sous">Texas Hold'em, sans limite de mise${un ? '' : ` · blinds ${court(e.pb)} / ${court(e.gb)}`}</p>
        <label class="po-ligne"><span>Ta cave</span><b id="poCaveV"></b><input type="range" id="poCaveR" min="${b.min}" max="${b.max}" step="1" ${b.max <= b.min ? 'disabled' : ''}></label>
        ${un ? `<div class="po-ligne"><span>Blinds</span><div class="po-pas"><button type="button" data-gb="-1" aria-label="Blinds plus basses">${Kit.icone('moins')}</button><b>${court(P.gb / 2)} / ${court(P.gb)}</b><button type="button" data-gb="1" aria-label="Blinds plus hautes">${Kit.icone('plus')}</button></div></div>
        <div class="po-ligne"><span>Robots</span><div class="po-seg" id="poNbR">${[0, 1, 2, 3, 4, 5].map(k => `<button type="button" data-r="${k}">${k}</button>`).join('')}</div></div>
        <div class="po-ligne po-l2" id="poStyR"><span>Leur jeu</span><div class="po-seg">${Object.entries(STYLES).map(([k, t]) => `<button type="button" data-st="${k}">${t}</button>`).join('')}</div></div>` : ''}`;
      void ouverts;
    }
    const r = id('poCaveR'); if (document.activeElement !== r) r.value = P.cave; r.style.setProperty('--v', (b.max > b.min ? (P.cave - b.min) / (b.max - b.min) * 100 : 100) + '%');
    id('poCaveV').innerHTML = `${court(P.cave)}<small>${Math.round(P.cave / P.gb)} blinds</small>`;
    c.querySelectorAll('[data-r]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.r === P.robots)); c.querySelectorAll('[data-st]').forEach(x => x.setAttribute('aria-pressed', x.dataset.st === P.style)); if (id('poStyR')) id('poStyR').classList.toggle('off', !P.robots);
  }

  /* ---------- 8. Colonne de réglages, historique, équité, aide ---------- */
  function cote(e) {
    const moi = e.moi >= 0 ? e.sieges[e.moi] : null, R = e.sieges.filter(s => s && s.robot && !s.leve), h = e.hote;
    const t = `<div class="po-tete"><h4>La table</h4><small>${e.hoteNom ? 'Hôte : ' + (h ? 'toi' : esc(e.hoteNom)) : 'Personne n\'est assis'}</small></div>
      <div class="po-ligne"><span>Blinds</span>${h ? `<div class="po-pas"><button type="button" data-bl="-1" aria-label="Blinds plus basses">${Kit.icone('moins')}</button><b>${court((e.gbSuiv || e.gb) / 2)} / ${court(e.gbSuiv || e.gb)}</b><button type="button" data-bl="1" aria-label="Blinds plus hautes">${Kit.icone('plus')}</button></div>` : `<b>${court(e.pb)} / ${court(e.gb)}</b>`}</div>${e.gbSuiv ? `<p class="po-petit">Nouvelles blinds à la prochaine main.</p>` : ''}
      ${R.map(s => `<div class="po-ligne po-bot"><span class="po-med"><b>${esc(s.nom[0])}</b></span><span>${esc(s.nom)}<small>Robot ${PROFIL[s.robot].toLowerCase()} · ${court(s.tapis)}</small></span>${h ? `<button type="button" class="po-x" data-renvoie="${s.i}" aria-label="Retirer ${esc(s.nom)}">${Kit.icone('fermer')}</button>` : ''}</div>`).join('')}
      ${h && R.length < 5 && e.sieges.some(s => !s) ? `<div class="po-ajout"><span>Ajouter un robot</span><div>${Object.entries(PROFIL).map(([k, n]) => `<button type="button" class="cz-btn cz-btn--ghost" data-robot="${k}">${n}</button>`).join('')}</div></div>` : ''}`;
    const A = id('poTableP'); if (A._h !== t) { A._h = t; A.innerHTML = t; }
    const B = id('poMoiP'); B.hidden = !moi; if (moi) {
      const r = e.recaver, cle = [r.min, r.max, e.recave, moi.pause, e.reglage.montre, moi.leve].join(':'); if (!P.recave || P.recave > r.max) P.recave = r.defaut;
      if (B._c !== cle) { B._c = cle; B.innerHTML = `<div class="po-tete"><h4>Mon tapis</h4><small>${e.recave ? `+${court(e.recave)} à la prochaine main` : ''}</small></div>
        ${r.max > 0 ? `<label class="po-ligne"><span>Ajouter</span><b id="poRecV"></b><input type="range" id="poRecR" min="1" max="${r.max}" step="1"></label><button type="button" class="cz-btn cz-btn--ghost cz-btn--block" data-m="recave">Recaver</button>` : '<p class="po-petit">Ton tapis est au maximum de la table (200 blinds).</p>'}
        <button type="button" class="po-inter" data-m="montre" aria-pressed="${e.reglage.montre}"><span>Toujours montrer mes cartes à l'abattage</span><i></i></button>
        <button type="button" class="po-inter" data-m="pause" aria-pressed="${!!moi.pause}"><span>Faire une pause (je ne suis plus servi)</span><i></i></button>
        <button type="button" class="cz-btn cz-btn--ghost cz-btn--block" data-m="leve">Quitter la table et reprendre mes jetons</button>`; }
      const x = id('poRecR'); if (x) { if (document.activeElement !== x) x.value = P.recave; x.style.setProperty('--v', P.recave / r.max * 100 + '%'); id('poRecV').textContent = court(P.recave); }
    }
    const E = id('poEmp'); if (E.textContent !== (e.empreinte || '')) E.textContent = e.empreinte || '';
  }
  function peintHist() {
    id('poHist').innerHTML = P.hist.length ? P.hist.map(x => { const m = x.moi; return `<div class="po-h"><div class="po-h1"><small>Main ${x.num}</small>${m ? `<b class="${m.net > 0 ? 'plus' : m.net < 0 ? 'moins' : ''}">${m.net > 0 ? '+' : m.net < 0 ? '−' : ''}${court(Math.abs(m.net))}</b>` : ''}</div><p>${x.gagnants.map(g => `${g.noms.map(esc).join(' et ')} ${g.noms.length > 1 ? 'se partagent' : 'gagne'} ${court(g.montant)}${g.main ? ', ' + g.main.charAt(0).toLowerCase() + g.main.slice(1) : ''}`).join('<br>')}</p><div class="po-h2">${m ? `<span>${m.cartes.map(mini).join('')}</span>` : ''}${x.table.length ? `<span>${x.table.map(mini).join('')}</span>` : ''}</div>${x.montre.filter(z => z.nom !== S.myName).map(z => `<div class="po-h3"><small>${esc(z.nom)}</small>${z.cartes.map(mini).join('')}</div>`).join('')}</div>`; }).join('') : '<p class="po-petit">Aucune main jouée pour l\'instant.</p>';
    id('poPreuves').innerHTML = P.hist.slice(0, 8).map(x => `<button type="button" class="cz-btn cz-btn--ghost" data-preuve="${x.num}">Main ${x.num}</button>`).join('');
  }
  const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
  async function verifie(d) {
    const z = id('poVerdict'); if (d.rien) { z.textContent = 'Cette main n\'est plus en mémoire.'; return; }
    let ok = !P.emp[d.num] || P.emp[d.num] === d.empreinte; ok = ok && await sha(d.feuilles.join('')) === d.empreinte; for (const o of d.ouvertes) ok = ok && await sha(o.i + ':' + o.c + ':' + o.sel) === d.feuilles[o.i];
    z.innerHTML = `<b class="${ok ? 'plus' : 'moins'}">${Kit.icone(ok ? 'coche' : 'alerte')} ${ok ? `Main ${d.num} vérifiée` : `Main ${d.num} : l'empreinte ne correspond pas`}</b><span>${d.ouvertes.map(o => mini(o.c)).join('')}</span><small>${ok ? 'Ces cartes étaient fixées avant la distribution : elles correspondent à l\'empreinte publiée au début de la main.' : ''}</small><code>${d.empreinte}</code>`;
  }
  const c = t => { const R = '23456789TJQKA'; return t.split(' ').map(x => R.indexOf(x[0]) * 4 + 'shdc'.indexOf(x[1])); };
  const MAINS = [['Quinte flush royale', 'As, roi, dame, valet, 10 de la même couleur', 'As Ks Qs Js Ts', 5], ['Quinte flush', 'Cinq cartes qui se suivent, même couleur', '9h 8h 7h 6h 5h', 5], ['Carré', 'Quatre cartes identiques', 'Qs Qh Qd Qc 4s', 4], ['Full', 'Un brelan et une paire', 'Ks Kh Kd 7c 7s', 5], ['Couleur', 'Cinq cartes de la même couleur', 'Ad Jd 8d 5d 3d', 5], ['Suite', 'Cinq cartes qui se suivent', 'Tc 9h 8s 7d 6c', 5], ['Brelan', 'Trois cartes identiques', '8s 8h 8c Kd 2s', 3], ['Deux paires', 'Deux fois deux cartes identiques', 'Jh Jc 4d 4s As', 4], ['Paire', 'Deux cartes identiques', 'As Ad 9c 6h 3s', 2], ['Hauteur', 'Rien de tout ça : la plus haute carte compte', 'Kc Td 7s 4h 2d', 1]];
  function aide(on) { const a = id('poAide'); if (on && !a._f) { a._f = 1; a.querySelector('.po-liste').innerHTML = MAINS.map(([n, d, k, u], i) => `<li><em>${i + 1}</em><div><b>${n}</b><small>${d}</small></div><span>${c(k).map((x, j) => `<i class="${j < u ? '' : 'off'}">${Kit.carte(...ck(x))}</i>`).join('')}</span></li>`).join(''); } a.classList.toggle('on', on); if (on) son('ouvre', { v: .5 }); }

  /* ---------- 9. Branchements ---------- */
  const recoit = v => { if (!P.vivant) return; v._t = performance.now(); P.file.push(v); if (v.t === 'fin') setTimeout(() => P.vivant && env('hist'), 1500); vide(); };
  socket.on('po-ev', recoit);
  socket.on('po-hist', h => { P.hist = h; if (P.vivant) peintHist(); });
  socket.on('po-preuve', d => { if (P.vivant) verifie(d).catch(() => { id('poVerdict').textContent = 'Vérification impossible sur cet appareil.'; }); });
  socket.on('po-graines', g => { P.graines = g; if (el) { const z = id('poGraines'); z.hidden = !g.length; z.innerHTML = `<b>La table est fermée : graines des ${g.length} dernières mains</b>` + g.slice(-12).reverse().map(x => `<div><small>Main ${x.num}</small><code>${x.graine}</code></div>`).join('') + '<small>Chaque carte vient de HMAC-SHA256(graine, « carte:i ») : le paquet entier peut être recalculé.</small>'; } });

  Jeux.monte('po', {
    html: `<div class="cz-stage po-scene" id="poScene">
      <div class="po-boite" id="poBoite"><img class="po-img" alt="" draggable="false"><div class="po-lampe"></div><div class="po-noir"></div>
        <div class="po-pot" id="poPot"></div><div class="po-tableau" id="poTableau"></div><div id="poMises"></div><img class="po-bouton" id="poBouton" src="/img/po/donneur.webp" alt="Donneur" draggable="false"><div id="poSieges"></div><div id="poVols"></div><div class="po-force" id="poForce" role="status"></div><div class="po-annonce" id="poAnnonce" role="status"></div></div>
      <div class="po-carton" id="poCarton"></div>
      <button type="button" class="po-aidebt" id="poAideB">${Kit.icone('cartes')}<span>Les mains</span></button>
    </div>
    <div class="cz-cta po-cta" id="poCta"><div class="po-relance" id="poRelance"></div><div class="po-btns" id="poBtns"></div></div>
    <div class="cz-controls po-cote">
      <section class="cz-panel" id="poMoiP" hidden></section>
      <section class="cz-panel" id="poTableP"></section>
      <details class="cz-panel po-det"><summary>Dernières mains</summary><div id="poHist"></div></details>
      <details class="cz-panel po-det"><summary>Tirage vérifiable</summary><p class="po-petit">Avant chaque main, le paquet est mélangé puis scellé : son empreinte est publiée avant la première carte. Après la main, vérifie que les cartes vues étaient bien celles du paquet scellé. Les cartes jetées sans être montrées restent secrètes jusqu'à la fermeture de la table : les graines de mélange sont alors révélées.</p><small class="po-petit">Empreinte de la main</small><code id="poEmp"></code><div class="po-preuves" id="poPreuves"></div><div id="poVerdict" class="po-verdict"></div><div id="poGraines" class="po-graines" hidden></div></details>
      <div class="rank-card card"><h4>Classement en direct <small class="rankMe"></small></h4><div class="rankList"></div></div>
    </div>`,
    init(e) {
      document.body.insertAdjacentHTML('beforeend', `<div class="po-aide" id="poAide" role="dialog" aria-label="Classement des mains"><div class="po-aide-t"><h3>De la plus forte à la plus faible</h3><button type="button" class="cz-btn cz-btn--ghost cz-btn--icon" id="poAideX" aria-label="Fermer">${Kit.icone('fermer')}</button></div><ol class="po-liste"></ol></div>`);
      el = e; scene = id('poScene'); boite = id('poBoite'); peintHist();
      id('poCta').addEventListener('click', ev => { const x = ev.target.closest('button'); if (x && !x.disabled && P.e) clicCta(x); });
      id('poCta').addEventListener('input', ev => { if (ev.target.id !== 'poCurs' || !P.e.o) return; const o = P.e.o, v = ev.target.value / 1000; P.rel.total = v >= .999 ? o.max : cran(o.min + (o.max - o.min) * Math.pow(v, 2.2)); P.conf = 0; P.glisse = true; cta(P.e); P.glisse = false; });
      const cartonAct = ev => { const x = ev.target.closest('button'); if (!x) return; P.touche = true; if (x.dataset.gb) { const L = P.e.choix, i = Math.max(0, Math.min(L.length - 1, L.indexOf(P.gb) + +x.dataset.gb)); if (L[i] !== P.gb) { P.gb = L[i]; P.cave = bornes(P.gb).defaut; } } if (x.dataset.r) P.robots = +x.dataset.r; if (x.dataset.st) P.style = x.dataset.st; carton(P.e); cta(P.e); };
      id('poCarton').addEventListener('click', cartonAct);
      id('poCarton').addEventListener('input', ev => { if (ev.target.id !== 'poCaveR') return; P.touche = true; const b = bornes(P.gb), v = +ev.target.value; P.cave = v >= b.max ? b.max : v <= b.min ? b.min : Math.max(b.min, Math.round(v / P.gb) * P.gb); carton(P.e); cta(P.e); });
      q('.po-cote').addEventListener('click', ev => {
        const x = ev.target.closest('button'); if (!x || !P.e) return; const e = P.e, d = x.dataset;
        if (d.bl) { const L = e.choix, g = e.gbSuiv || e.gb, i = Math.max(0, Math.min(L.length - 1, L.indexOf(g) + +d.bl)); if (L[i] !== g) env('blindes', { gb: L[i] }); }
        else if (d.robot) env('robot', { profil: d.robot }); else if (d.renvoie) env('renvoie', { s: +d.renvoie });
        else if (d.m === 'recave') env('recave', { montant: P.recave }); else if (d.m === 'montre') env('reglage', { montre: !e.reglage.montre }); else if (d.m === 'pause') env('pause', { on: !e.sieges[e.moi].pause });
        else if (d.m === 'leve') { if (x._ok || e.phase !== 'jeu' || !e.sieges[e.moi].cartes || e.sieges[e.moi].couche) env('leve'); else { x._ok = 1; x.textContent = 'Main en cours : tu te couches. Confirmer ?'; setTimeout(() => { x._ok = 0; x.textContent = 'Quitter la table et reprendre mes jetons'; }, 3500); } }
        else if (d.preuve) { id('poVerdict').textContent = 'Vérification…'; env('preuve', { num: +d.preuve }); }
      });
      q('.po-cote').addEventListener('input', ev => { if (ev.target.id === 'poRecR') { const m = P.e.recaver.max, v = +ev.target.value; P.recave = v >= m ? m : Math.max(1, Math.round(v / P.e.gb) * P.e.gb || v); ev.target.style.setProperty('--v', P.recave / m * 100 + '%'); id('poRecV').textContent = court(P.recave); } });
      id('poAideB').onclick = () => aide(true); id('poAideX').onclick = () => aide(false); id('poAide').addEventListener('click', ev => { if (ev.target.id === 'poAide') aide(false); });
      new ResizeObserver(() => { if (P.vivant && P.e) { const d = P.dim; if (mesure() && P.dim !== d) peint(P.e); } }).observe(scene);
      document.addEventListener('visibilitychange', () => { if (!document.hidden && P.vivant && P.e) env('ouvre'); });
    },
    ouvre() { P.vivant = ++P.session; P.file = []; P.occupe = false; P.sid = socket.id; P.touche = false; P.cave = null; P.robots = ((Jeux.room() || {}).players || []).filter(p => p.connected).length > 1 ? 0 : 3; Kit.precharge('cartes'); try { Sons.charge('sprint'); } catch (x) {} env('ouvre'); env('hist'); },
    ferme() { const m = P.e && P.e.moi >= 0 && P.e.sieges[P.e.moi]; if (m && m.tapis > 0 && S.phase !== 'ended') czToast(`Poker : tes ${jetons(m.tapis)} restent sur la table 1 min 30. Ensuite ils reviennent dans ton solde.`, 'info', 5000); P.vivant = false; P.file = []; env('ferme'); battement(false); clearTimeout(P.tTic); clearTimeout(P.tPresse); aide(false); id('poVols').innerHTML = ''; P.e = null; P.pos = null; id('poSieges').innerHTML = id('poMises').innerHTML = id('poTableau').innerHTML = ''; id('poPot')._c = null; },
    sync() { if (P.sid !== socket.id) { P.sid = socket.id; env('ouvre'); } if (P.e && P.e.moi < 0 && P.pos) { carton(P.e); cta(P.e); } }
  });
})();
