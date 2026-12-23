/* =====================================================================
   PHENIX.JS — machine à sous « SUPERNOVA » (écran du joueur)
   Le serveur décide de tout (voir phenix.js à la racine) et envoie le tour
   complet ; ici on ne fait que le rejouer : 16 rouleaux, mystères collés,
   Fusion, révélations, vortex, jackpots.
   ===================================================================== */
const PH = { pret: false, occupe: false, turbo: false, saute: false, vol: 2, keep: null, cel: [], jp: [25, 100, 500], grand: 5000, pay: [], buy: [], hist: [], auto: 0, autoOn: false, unit: 50, actif: false, enAttente: 0, g: 0 };
(() => {
  const N = 16, WILD = 8, CASH = 9, EGG = 10, COSMO = 11, JACK = 12, BIRD = 13;
  const NOM = ['Géante gazeuse', 'Monde de lave', 'Planète océan', 'Rubis', 'Topaze', 'Émeraude', 'Saphir', 'Améthyste', 'Éclipse'], JN = ['MINI', 'MINOR', 'MAJOR'];
  const LUM = ['#ffd9a0', '#ff6a20', '#5ab4ff', '#ff3a4a', '#ffb020', '#40ff90', '#5a90ff', '#e060ff', '#fff0d0'];
  const src = (t, v) => `/img/phenix/${t === JACK ? 'j' + v : 's' + t}.webp`;
  const dors = ms => new Promise(r => setTimeout(r, PH.saute ? 0 : PH.turbo ? ms * .45 : ms));
  const court = n => { n = Math.round(n); return n >= 1e6 ? (n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + 'M' : n >= 1e4 ? (n / 1e3).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + 'k' : n.toLocaleString('fr-FR'); };
  const mise = () => Math.max(0, parseInt($('phBet').value) || 0), jet = x => Math.round(x * PH.unit);
  const msg = (h, c = '') => { const m = $('phMsg'); m.className = 'ph-msg ' + c; m.innerHTML = h; };
  const doux = matchMedia('(prefers-reduced-motion: reduce)');
  Bus.sur('leger', () => { if (PH.pret && S.view === 'ph') { PhSoleil.stop(); PhAstres.stop(); PhSoleil.go(); PhAstres.go(); } });
  const hasard = () => { const r = Math.random(); return r < .05 ? CASH : r < .06 ? EGG : r < .1 ? WILD : Math.floor(Math.random() * 8); };
  const symb = (t, v) => t === JACK ? `<div class="phs jk"><img src="${src(t, v)}" alt="" draggable="false"><b class="jn">${JN[v]}</b></div>`
    : t === CASH ? `<div class="phs br"><img src="${src(t)}" alt="" draggable="false"><b class="${court(jet(v)).length > 4 ? 'xs' : court(jet(v)).length > 3 ? 'sm' : ''}">${court(jet(v))}</b></div>`
    : `<div class="phs t${t}"><img src="${src(t)}" alt="" draggable="false"></div>`;
  const astre = (t, v) => t === CASH ? 0 : t === EGG ? 1 : t === COSMO ? 2 : t === BIRD ? 3 : t === JACK ? 4 + v : -1;
  function poser(i, t, v, dans = 0) { const c = PH.cel[i]; c.dataset.t = t; c.className = 'phc'; c.innerHTML = t < 0 ? '' : symb(t, v); const k = astre(t, v); if (k < 0) PhAstres.ote(i); else PhAstres.met(i, k, dans); if (t === EGG || t === COSMO) c.classList.add('colle', t === COSMO ? 'cosmo' : 'feu'); return c; }
  const ici = i => PhFx.place(PH.cel[i]);

  // ---------- mise en place ----------
  function construire() {
    PH.pret = true; $('phGrid').innerHTML = Array.from({ length: N }, () => '<div class="phc"></div>').join(''); PH.cel = [...$('phGrid').children]; PhAstres.init($('phGrid'));
    [0, 3, 5, 6, 4, 8, 1, 7, 2, 5, 0, 4, 7, 3, 6, 1].forEach((t, i) => poser(i, t));
    [...Array(12).keys()].map(k => src(k)).concat([src(BIRD), src(JACK, 0), src(JACK, 1), src(JACK, 2)]).forEach(u => { const im = new Image(); im.src = u; }); // préchargées : aucun trou pendant le premier tour
    PhSoleil.init($('phSoleil')); PhFx.init($('phFx'));
    quickBinder('phQuick', 'phBet', misePlus); $('phBet').addEventListener('input', misePlus);
    $('phVol').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || PH.occupe) return; PH.vol = +b.dataset.v; [...$('phVol').children].forEach(x => x.classList.toggle('on', x === b)); misePlus(); });
    document.addEventListener('click', e => { if (!e.target.closest('#phAutos,#phAutoBtn')) $('phAutos').classList.add('hidden'); });
    $('phBox').addEventListener('click', () => { if (PH.joue) PH.saute = true; }); // toucher la scène : passer l'animation
  }
  let attente = 0;
  function misePlus() { jackpots(); clearTimeout(attente); attente = setTimeout(demander, 180); }
  function demander() { if (!PH.occupe && S.code) socket.emit('ph-state', { roomCode: S.code, amount: mise(), vol: PH.vol }); }
  function jackpots() { const u = mise(); $('phJps').innerHTML = [['GRAND', PH.grand, 'g'], ['MAJOR', PH.jp[2], 'a'], ['MINOR', PH.jp[1], 'o'], ['MINI', PH.jp[0], 'i']].map(([n, x, c]) => `<div class="ph-jp ${c}"><small>${n}</small><b>${court(x * u)}</b></div>`).join(''); }
  window.phInit = () => { if (!PH.pret) construire(); jackpots(); demander(); PhFx.taille(); PhSoleil.go(); PhAstres.go(); PhSon.musique(); };
  window.phLeave = () => { autoStop(); PhSoleil.stop(); PhAstres.stop(); PhSon.silence(); };
  socket.on('ph-state', d => {
    PH.pay = d.pay; PH.jp = d.jp; PH.grand = d.grand; PH.buy = d.buy; jackpots(); regles();
    if (!$('phProof').textContent) $('phProof').textContent = 'Empreinte du prochain tour, publiée avant : ' + d.hash;
    if (PH.occupe || d.amount !== mise() || d.vol !== PH.vol) return;
    PH.unit = d.amount || PH.unit; PH.keep = d.keep; // les mystères collés de CETTE mise réapparaissent
    PH.cel.forEach((c, i) => { const t = +c.dataset.t, k = d.keep && (d.keep.eggs.find(e => e.i === i) || d.keep.hold.find(h => h.i === i)); if (k) poser(i, k.t || CASH, k.v).classList.add('colle'); else if (t >= CASH) poser(i, i % 8); });
    if (d.active && !PH.actif) { PH.actif = true; PH.enAttente = d.pending; PH.g = d.g; doubleVoir(); }
  });

  // ---------- rouleaux : chaque case est un rouleau indépendant ----------
  function rouler(i, fantome) {
    const c = PH.cel[i]; if (c._a) c._a.cancel(); PhAstres.ote(i);
    const n = 5, L = Array.from({ length: n }, () => fantome ? (Math.random() < .45 ? symb([CASH, EGG, COSMO][Math.random() * 3 | 0], 1).replace(/<b.*?<\/b>/, '') : '<div class="phs"></div>') : symb(hasard(), 1).replace(/<b.*?<\/b>/, ''));
    c.className = 'phc tourne' + (fantome ? ' vide' : ''); c.innerHTML = `<div class="bande">${L.join('')}${L[0]}</div>`;
    c._a = c.firstChild.animate([{ transform: `translateY(${-100 * n / (n + 1)}%)` }, { transform: 'translateY(0)' }], { duration: fantome ? 430 : 360, iterations: Infinity });
  }
  function arreter(i, t, v, fantome) {
    const c = PH.cel[i]; if (c._a) { c._a.cancel(); c._a = null; }
    if (PH.saute || doux.matches) return poser(i, t, v);
    const el = poser(i, t, v, fantome ? 400 : 310); if (t < 0) return el;
    el.firstChild.animate([{ transform: 'translateY(-105%)' }, { transform: 'translateY(9%)', offset: .62 }, { transform: 'translateY(-3%)', offset: .82 }, { transform: 'none' }], { duration: fantome ? 420 : 330, easing: 'cubic-bezier(.2,.7,.3,1)' });
    return el;
  }

  // ---------- lancer ----------
  window.phLancer = (buy = 0) => {
    if (PH.joue) { PH.saute = true; return; } // pendant un tour, le bouton sert à passer
    if (PH.occupe) return; const a = mise(); if (a <= 0) return czToast('Entre une mise valide !');
    startAudio(); PhSon.musique(); PH.occupe = true; PH.saute = false; PH.recu = false; PH.unit = a; PH.t0 = performance.now(); $('phDouble').classList.add('hidden'); PH.actif = false; $('phBox').classList.remove('annonce');
    montrer(); PH.cel.forEach((c, i) => { if (c.classList.contains('gagne') && +c.dataset.t < CASH) PhAstres.ote(i); c.classList.remove('gagne', 'terne'); });
    const colles = new Set(PH.keep ? [...PH.keep.eggs, ...PH.keep.hold].map(x => x.i) : []);
    if (!buy) { PhSon.lance(); PhSoleil.etat.chaleur = .25; for (let i = 0; i < N; i++) if (!colles.has(i)) rouler(i); msg(colles.size ? `${colles.size} bonus déjà en place…` : 'Les rouleaux tournent…'); }
    socket.emit('ph-spin', { roomCode: S.code, amount: a, vol: PH.vol, buy });
    bouton(); clearTimeout(PH.garde); PH.garde = setTimeout(() => { if (!PH.recu) { libre(); msg('Pas de réponse du serveur, réessaie.'); } }, 9000);
  };
  const montrer = () => { const r = $('phCadre').getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight + 40) $('phBox').scrollIntoView({ block: 'start', behavior: doux.matches ? 'auto' : 'smooth' }); };
  const bouton = () => { const b = $('phGo'); b.textContent = PH.joue ? 'Passer' : 'Lancer'; b.disabled = PH.occupe && !PH.joue; b.classList.toggle('passe', !!PH.joue); document.querySelectorAll('#phQuick input,#phQuick button,#phVol button').forEach(x => { x.disabled = PH.occupe; }); };
  function libre() { PH.occupe = PH.joue = false; PH.cel.forEach((c, i) => { if (c._a) arreter(i, i % 8); }); PhSoleil.etat.chaleur = 0; bouton(); }
  socket.on('error-message', () => { if (PH.occupe && !PH.recu) { clearTimeout(PH.garde); libre(); autoStop(); msg(''); } });
  socket.on('ph-result', async d => {
    PH.recu = true; clearTimeout(PH.garde); PH.joue = true; bouton(); let total = 0;
    try {
      if (d.grid) {
        await pose(d);
        if (d.wins.length) { await gains(d); total = d.base; }
        if (d.bonus) await fusion(d, total);
      } else await fusion(d, 0);
    } catch (e) { console.error(e); }
    finir(d);
  });

  // les 16 rouleaux s'arrêtent colonne par colonne ; plus il y a de bonus, plus l'attente monte
  async function pose(d) {
    const reste = 520 - (performance.now() - PH.t0); if (reste > 0) await dors(reste);
    const avant = new Set(PH.keep ? [...PH.keep.eggs, ...PH.keep.hold].map(x => x.i) : []); let nb = avant.size, tendu = false;
    for (let col = 0; col < 4; col++) {
      if (nb >= 4 && nb < 6 && !tendu && col > 0) { tendu = true; PhSoleil.etat.chaleur = .8; PhSon.tension(); $('phCadre').classList.add('tendu'); msg('Encore un peu…'); await dors(900); }
      for (let l = 0; l < 4; l++) {
        const i = l * 4 + col; if (avant.has(i)) continue; const t = d.grid[i]; arreter(i, t, d.val[i]);
        if (t >= CASH) { nb++; setTimeout(() => { if (PH.saute) return; if (t === CASH) PhSon.bonus(nb); else PhSon.oeuf(); PhFx.onde(ici(i), 70, t === COSMO ? '#80a0ff' : '#ffb050'); PhFx.gerbe(ici(i), 12, t === COSMO ? '#7a90ff' : '#ff9a30', 190); }, 190); PH.cel[i].classList.add('brille'); }
        await dors(38);
      }
      PhSon.arret(col); await dors(tendu ? 420 : 85);
    }
    $('phCadre').classList.remove('tendu'); PhSoleil.etat.chaleur = 0; await dors(330);
  }
  async function gains(d) {
    let s = 0;
    for (const w of d.wins) {
      s += w.p; PH.cel.forEach((c, i) => { const g = d.grid[i] === w.s || d.grid[i] === WILD; c.classList.toggle('gagne', g); c.classList.toggle('terne', !g); if (g) { PhAstres.met(i, 7); PhAstres.eclat(i, .5); } else if (+c.dataset.t < CASH) PhAstres.ote(i); if (g) PhFx.gerbe(ici(i), w.n > 12 ? 14 : 7, LUM[w.s], 170); });
      PhSon.gain(w.p >= 15 ? 3 : w.p >= 4 ? 2 : 1); msg(`${w.n} × ${NOM[w.s]} <b>+${court(jet(w.p))}</b>`, 'gain'); await dors(d.wins.length > 1 ? 1000 : 800);
    }
    if (!d.bonus) await palier(s);
  }
  // annonces des gros gains, avec compteur qui grimpe
  async function palier(x) {
    const k = x >= 200 ? 3 : x >= 60 ? 2 : x >= 15 ? 1 : 0; if (!k || PH.saute) return;
    const a = $('phAnn'), o = { x: $('phFx').clientWidth / 2, y: $('phFx').clientHeight * .46 };
    a.innerHTML = `<div class="gros g${k}"><img class="t3d" src="/img/phenix/t-${['', 'beau', 'gain', 'eruption'][k]}.webp" alt="${['', 'Beau gain', 'Gros gain', 'Éruption'][k]}"><b id="phCpt">0</b></div>`; a.classList.add('on'); PhSoleil.etat.chaleur = 1; PhSon.gain(k + 1); PhFx.rayons(o, 460, 'rgba(255,190,90,.5)', 2.2 + k * .5); PhFx.pieces({ x: o.x, y: o.y + 60 }, 18 * k, 560 + k * 60);
    await compter($('phCpt'), 0, jet(x), 900 + k * 500); await dors(900 + k * 250); a.classList.remove('on'); PhSoleil.etat.chaleur = 0; await dors(220);
  }
  const compter = (el, de, a, ms) => new Promise(f => { if (PH.saute || document.hidden) { el.textContent = court(a); return f(); } const t0 = performance.now(), d = PH.turbo ? ms * .5 : ms; let n = 0; const p = t => { const k = PH.saute ? 1 : Math.min(1, (t - t0) / d); el.textContent = Math.round(de + (a - de) * (1 - Math.pow(1 - k, 3))).toLocaleString('fr-FR'); if (n++ % 6 === 0) PhSon.mult(); k < 1 ? requestAnimationFrame(p) : f(); }; requestAnimationFrame(p); });

  // ---------- LA FUSION ----------
  const flammes = n => [...$('phFlammes').children].forEach((x, i) => x.classList.toggle('on', i < n));
  async function annonce(t3d, t, sous, ms) {
    if (PH.saute) return; const a = $('phAnn'); a.innerHTML = `<div class="titre">${t3d ? `<img class="t3d" src="/img/phenix/t-${t3d}.webp" alt="${t}">` : `<strong>${t}</strong>`}${sous ? `<small>${sous}</small>` : ''}</div>`; a.classList.add('on');
    await dors(ms); a.classList.remove('on'); await dors(240);
  }
  async function fusion(d, deja) {
    const B = d.bonus, etat = Array(N).fill(null), box = $('phBox'); B.start.forEach(c => { etat[c.i] = { t: c.t, v: c.v }; });
    if (d.grid) { let k = 0; for (const c of B.start) { const el = PH.cel[c.i]; el.classList.add('gagne'); PhSon.bonus(k++); PhFx.gerbe(ici(c.i), 14, '#ffb040', 210); await dors(110); } }
    PhSoleil.etat.eclipse = 1; PhSoleil.etat.chaleur = 1; PhSon.fusion(); PhFx.pluie(46); PhFx.rayons({ x: box.clientWidth / 2, y: box.clientHeight * .5 }, 520, 'rgba(255,170,80,.5)', 3); PhFx.onde({ x: box.clientWidth / 2, y: box.clientHeight * .5 }, 380, '#ffe0a0', 1.1);
    await annonce('fusion', 'Fusion', d.buy ? esc(PH.buy[d.buy - 1].n) : `${B.start.length} bonus en place`, 2300);
    box.classList.add('bonus'); PhSoleil.etat.chaleur = .35;
    for (let i = 0; i < N; i++) { const c = etat[i]; if (c) { poser(i, c.t, c.v).classList.add('fixe'); if (!d.grid) { arreter(i, c.t, c.v, true).classList.add('fixe'); PhSon.bonus(i % 8); await dors(70); } } else poser(i, -1); }
    flammes(3); let left = 3; msg('3 relances. Chaque bonus remet le compteur à 3.'); await dors(700);
    for (const st of B.steps) {
      left--; flammes(left); const vides = []; for (let i = 0; i < N; i++) if (!etat[i]) vides.push(i);
      vides.forEach(i => rouler(i, true)); PhSon.relance(left === 0 ? 1 : left); PhSoleil.etat.chaleur = left === 0 ? .7 : .35;
      msg(left === 0 ? 'Dernière relance…' : vides.length <= 3 ? `Plus que ${vides.length} case${vides.length > 1 ? 's' : ''} pour le GRAND !` : `Relance : il en restera ${left}`); await dors(left === 0 ? 950 : 680);
      for (const i of vides) {
        const a = st.add.find(x => x.i === i);
        if (!a) { arreter(i, -1); continue; }
        etat[i] = { t: a.t, v: a.v }; arreter(i, a.t, a.v, true).classList.add('fixe', 'brille'); const n = etat.filter(Boolean).length;
        if (!PH.saute) { setTimeout(() => { if (a.t === JACK) PhSon.jackpot(0); else if (a.t === CASH) PhSon.bonus(n - 5); else PhSon.oeuf(); const o = ici(i), c = a.t === COSMO ? '#80a0ff' : a.t === JACK ? '#fff0a0' : '#ffa040'; PhFx.onde(o, 95, c); PhFx.gerbe(o, a.t === CASH ? 20 : 36, c, 260); $('phCadre').animate([{ transform: 'translate(0,0)' }, { transform: 'translate(2px,4px)' }, { transform: 'translate(-2px,-2px)' }, { transform: 'none' }], 190); }, 210); }
        await dors(a.t === JACK ? 760 : 330);
      }
      if (st.add.length) { left = 3; flammes(3); PhSon.trois(); await dors(260); }
      else if (st.souffle) { PhSon.vide(); await dors(420); PhSoleil.etat.chaleur = 1; PhSon.vortex(1.1); PhFx.pluie(30); PhFx.onde({ x: box.clientWidth / 2, y: box.clientHeight * .5 }, 420, '#9ad0ff', 1.2); await annonce('choc', 'Onde de choc', '3 relances de plus', 1600); left = 3; flammes(3); }
      else { PhSon.vide(); await dors(200); }
    }
    await dors(400);
    if (B.grand) { PhSon.jackpot(4); PhSoleil.etat.eclipse = 0; PhSoleil.etat.chaleur = 1; const o = { x: box.clientWidth / 2, y: box.clientHeight * .5 }; PhFx.rayons(o, 620, 'rgba(255,220,130,.7)', 5); PhFx.pieces(o, 110, 760); await annonce('grand', 'Grand', `16 cases pleines : ${jet(PH.grand).toLocaleString('fr-FR')} jetons`, 4200); }
    // relances finies : les mystères s'ouvrent un par un (d'abord ceux qui donnent un soleil ou un jackpot)
    if (B.hatch.length || B.collect.length) { msg('Les mystères se révèlent…'); await dors(500); }
    for (const h of B.hatch) { await reveler(h.i, etat[h.i].t, h.t, h.v); etat[h.i] = { t: h.t, v: h.v }; if (h.t === JACK) { PhSon.jackpot(h.v); PhFx.pieces(ici(h.i), 16 + h.v * 14, 460); await dors(900); } else await dors(350); }
    // addition de la table
    let tot = deja + (B.grand ? PH.grand : 0); const aff = () => msg(`Total <b>${jet(tot).toLocaleString('fr-FR')}</b>`, 'gain'); aff(); let k = 0;
    for (let i = 0; i < N; i++) { const c = etat[i]; if (!c || (c.t !== CASH && c.t !== JACK)) continue; const w = c.t === CASH ? c.v : PH.jp[c.v]; PH.cel[i].classList.add('compte'); PhAstres.eclat(i, .9); tot += w; if (!PH.saute) { PhSon.compte(k++); PhFx.gerbe(ici(i), 8, '#ffd070', 130); } aff(); await dors(c.t === JACK ? 420 : 150); }
    // VORTEX : les valeurs de tous les soleils tombent dans le trou noir une par une, puis le multiplicateur s'arrête
    for (const p of B.collect) {
      await reveler(p.i, etat[p.i].t, BIRD); etat[p.i] = { t: BIRD }; const el = PH.cel[p.i]; PhSoleil.etat.chaleur = 1; msg('Le vortex aspire tous les soleils !');
      const cpt = document.createElement('b'); cpt.className = 'cpt'; el.appendChild(cpt); const br = etat.map((c, i) => c && c.t === CASH ? i : -1).filter(i => i >= 0); let somme = 0;
      const ecrit = x => { const q = court(jet(x)); cpt.textContent = q; cpt.classList.toggle('sm', q.length > 4); cpt.classList.toggle('xs', q.length > 5); };
      if (!PH.saute) {
        const O = ici(p.i), boite = $('phBox'), dur = PH.turbo ? .55 : 1.05, pas = PH.turbo ? 70 : Math.max(90, Math.min(210, 1900 / br.length)); PhAstres.taille(p.i, 2.7); if (!PhAstres.vif()) PhFx.vortex(O, 190, dur + br.length * pas / 1000 + .6); PhSon.vortex(dur + br.length * pas / 1000); await dors(480);
        await Promise.all(br.map((i, n) => new Promise(f => {
          const q = ici(i), W = PH.cel[i].offsetWidth, o = document.createElement('div'); o.className = 'aspire'; o.innerHTML = symb(CASH, etat[i].v); o.style.cssText = `width:${W}px;height:${W}px;left:${O.x - W / 2}px;top:${O.y - W / 2}px;visibility:hidden`; boite.appendChild(o);
          const dx = q.x - O.x, dy = q.y - O.y, r = Math.hypot(dx, dy), an = Math.atan2(dy, dx), K = Array.from({ length: 27 }, (_, k) => { const u = k / 26, rr = r * (1 - Math.pow(u, 1.6)), t = an - u * u * 6.6; return { transform: `translate(${(Math.cos(t) * rr).toFixed(1)}px,${(Math.sin(t) * rr * (1 - .2 * u)).toFixed(1)}px) rotate(${(-u * u * 420).toFixed(0)}deg) scale(${(1 - .9 * Math.pow(u, 1.9)).toFixed(3)})`, opacity: u > .93 ? 0 : 1 }; });
          const A = o.animate(K, { duration: dur * 1000, delay: n * pas, fill: 'both' }); let ok = false;
          setTimeout(() => { if (ok) return; o.style.visibility = ''; PH.cel[i].classList.add('aspiree'); PhAstres.voile(i, .28); }, n * pas);
          const fin = () => { if (ok) return; ok = true; o.remove(); somme += etat[i].v; ecrit(somme); if (!PH.saute) { PhSon.compte(n); PhAstres.eclat(p.i, .8); cpt.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], 160); } f(); };
          A.finished.catch(() => {}).then(fin); const z = () => { if (ok) return; if (PH.saute) { A.cancel(); fin(); } else setTimeout(z, 60); }; z(); setTimeout(fin, dur * 1000 + n * pas + 900);
        })));
      }
      ecrit(B.cash); PH.cel.forEach((c, i) => { if (c.classList.contains('aspiree')) { c.classList.remove('aspiree'); PhAstres.voile(i, 1); } }); await dors(250);
      const b = document.createElement('b'); b.className = 'fois'; el.appendChild(b); const suite = [1, 2, 3, 5, 8, 10, 15, 20, 25, 30, 40, 50, 75]; for (let q = 0; q < 18 && !PH.saute; q++) { b.textContent = '×' + suite[Math.random() * suite.length | 0]; PhSon.mult(); await dors(45 + q * q * .9); }
      b.textContent = '×' + p.m; b.classList.add('fixe'); PhAstres.eclat(p.i, 2.4); PhSon.gain(p.m >= 10 ? 4 : p.m >= 4 ? 3 : 2); PhFx.onde(ici(p.i), 210, '#ffd890', .9); PhFx.gerbe(ici(p.i), 60, '#ffb040', 360); if (p.m >= 20 && !PH.saute) { PhSon.jackpot(2); PhFx.pieces(ici(p.i), 40, 640); PhFx.rayons(ici(p.i), 420, 'rgba(255,210,120,.6)', 2.6); }
      await dors(700); { const t0 = performance.now(); while (!PH.saute && performance.now() - t0 < 700) { const u = Math.min(1, (performance.now() - t0) / 650); ecrit(p.w * u + B.cash * (1 - u)); PhSon.mult(); await dors(45); } } ecrit(p.w); PhAstres.taille(p.i, 1.12); tot += p.w; aff(); await dors(900);
    }
    PhSoleil.etat.chaleur = .2; await dors(500); await palier(tot); if (tot < 15 && !PH.saute) await annonce('', 'Fusion terminée', `${jet(tot).toLocaleString('fr-FR')} jetons`, 1400);
    box.classList.remove('bonus'); PhSoleil.etat.eclipse = 0; PhSoleil.etat.chaleur = 0; flammes(0); $('phAnn').classList.remove('on');
  }
  // un mystère enfle, fait défiler ce qu'il peut cacher de plus en plus lentement, puis s'arrête sur son vrai contenu
  async function reveler(i, avant, t, v) {
    if (!PH.saute) {
      const opt = [[JACK, 0], [BIRD], [JACK, 1], [JACK, 2]]; if (avant === EGG) opt.push([CASH, 5]); PhAstres.taille(i, 1.35); PhSon.tension(); await dors(480); PhAstres.eclat(i, 2.2); let x = Math.random() * opt.length | 0;
      for (let q = 0; q < 9 && !PH.saute; q++) { const [a, b] = opt[x++ % opt.length]; poser(i, a, b).classList.add('fixe'); PhAstres.taille(i, 1.2); PhAstres.eclat(i, .7); PhSon.mult(); await dors(75 + q * q * 5.5); }
    }
    const el = poser(i, t, v); el.classList.add('fixe', 'eclos'); PhAstres.eclat(i, 3); if (!PH.saute) { PhSon.eclos(); PhFx.onde(ici(i), 130, '#fff0c0'); PhFx.gerbe(ici(i), 40, avant === COSMO ? '#90a8ff' : '#ff7a50', 320); } await dors(350); return el;
  }

  // ---------- fin de tour ----------
  function finir(d) {
    PH.joue = false; PH.keep = d.keep; const m = d.payout / d.cost;
    if (d.bonus || d.buy) { const g = d.grid || Array.from({ length: N }, (_, i) => (i * 5 + 3) % 8); g.forEach((t, i) => poser(i, t >= CASH ? (i * 3) % 8 : t)); if (d.buy && d.keep) { d.keep.eggs.forEach(e => poser(e.i, e.t)); d.keep.hold.forEach(h => poser(h.i, CASH, h.v).classList.add('colle')); } }
    else { d.grid.forEach((t, i) => { if (+PH.cel[i].dataset.t !== t || PH.cel[i]._a) arreter(i, t, d.val[i]); }); d.keep.hold.forEach(h => PH.cel[h.i].classList.add('colle')); }
    PH.cel.forEach(c => c.classList.remove('terne', 'brille'));
    if (d.payout > 0) { PH.actif = true; PH.enAttente = d.payout; PH.g = 0; msg(`Gain <b>${d.payout.toLocaleString('fr-FR')}</b> <small>×${m.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}</small>`, 'gain'); }
    else msg(d.keep && d.keep.hold.length ? 'Les soleils restent en place pour le prochain tour !' : d.keep && d.keep.eggs.length ? `${d.keep.eggs.length} mystère${d.keep.eggs.length > 1 ? 's' : ''} en place. 6 bonus lancent la Fusion.` : 'Rien cette fois.');
    PH.occupe = false; bouton(); if (PH.finServeur) { const e = PH.finServeur; PH.finServeur = null; clore(e); } else if (d.payout > 0) doubleVoir();
    PH.dernierBonus = !!d.bonus; suivant();
  }
  function doubleVoir() { const b = $('phDouble'); b.classList.remove('hidden'); $('phDpend').textContent = PH.enAttente.toLocaleString('fr-FR'); b.querySelectorAll('button').forEach(x => { x.disabled = false; }); const max = PH.g >= 5; b.querySelectorAll('button:not(.ph-d-ok)').forEach(x => { x.disabled = max; }); }
  window.phDoubler = s => { if (!PH.actif || PH.occupe) return; autoStop(); $('phDouble').querySelectorAll('button').forEach(x => { x.disabled = true; }); socket.emit('ph-gamble', { roomCode: S.code, side: s }); };
  window.phEncaisser = () => { if (PH.actif && !PH.occupe) { $('phDouble').querySelectorAll('button').forEach(x => { x.disabled = true; }); socket.emit('ph-collect', { roomCode: S.code }); } };
  socket.on('ph-gamble-res', d => {
    const o = { x: $('phFx').clientWidth / 2, y: $('phFx').clientHeight * .5 }, a = $('phAnn'); PhSoleil.etat.eclipse = d.drawn === 'lune' ? 1 : 0; PhSoleil.etat.chaleur = 1;
    a.innerHTML = `<div class="titre"><img class="piece" src="${src(d.drawn === 'lune' ? WILD : CASH)}" alt=""><img class="t3d" src="/img/phenix/t-${d.drawn}.webp" alt="${d.drawn}"><small>${d.ok ? 'Gain doublé' : 'Perdu'}</small></div>`; a.classList.add('on');
    if (d.ok) { PhSon.pile(); PhFx.pieces(o, 24, 520); PH.enAttente = d.pending; PH.g = d.g; msg(`Gain <b>${d.pending.toLocaleString('fr-FR')}</b>`, 'gain'); } else { PhSon.rate(); msg('Mauvais côté, le gain est perdu.'); }
    setTimeout(() => { a.classList.remove('on'); PhSoleil.etat.eclipse = PhSoleil.etat.chaleur = 0; if (d.ok && PH.actif) doubleVoir(); }, 1300);
  });
  function clore(d) {
    PH.actif = false; $('phDouble').classList.add('hidden'); if (d.how === 'collect' && !PH.occupe) msg(`Encaissé <b>+${d.win.toLocaleString('fr-FR')}</b>`, 'gain');
    PH.hist.unshift(d.win); PH.hist.length = Math.min(PH.hist.length, 24); setH($('phHist'), PH.hist.map(w => `<div class="history-pill ${w ? 'cr-win' : 'cr-lose'}">${w ? '+' + court(w) : '0'}</div>`).join(''));
    $('phProof').textContent = `Graine révélée : ${d.proof.seed} (SHA-256 = ${d.proof.hash}). Chaque valeur du tour = HMAC-SHA256(graine, "phenix:${d.proof.n}:i") ÷ 2^52, i = 0, 1, 2… Prochaine empreinte : ${d.nextHash}`;
  }
  socket.on('ph-end', d => { if (PH.joue) PH.finServeur = d; else clore(d); });

  // ---------- turbo, tours automatiques, achat, règles ----------
  window.phTurbo = () => { PH.turbo = !PH.turbo; $('phTurbo').classList.toggle('on', PH.turbo); $('phTurbo').setAttribute('aria-pressed', PH.turbo); };
  const autoBtn = () => { const b = $('phAutoBtn'); b.classList.toggle('on', PH.autoOn); b.setAttribute('aria-pressed', PH.autoOn); b.innerHTML = PH.autoOn ? `⏹<small>${PH.auto === Infinity ? '∞' : PH.auto}</small>` : '🔁<small>Auto</small>'; };
  function autoStop() { PH.autoOn = false; clearTimeout(PH.autoT); if (PH.pret) autoBtn(); }
  window.phAutoMenu = () => { if (PH.autoOn) return autoStop(); $('phAutos').classList.toggle('hidden'); };
  window.phAuto = n => { $('phAutos').classList.add('hidden'); PH.auto = n; PH.autoOn = true; autoBtn(); if (!PH.occupe) suivant(true); };
  function suivant(vite) {
    if (!PH.autoOn) return; clearTimeout(PH.autoT); if (PH.auto <= 0) return autoStop();
    PH.autoT = setTimeout(() => { if (!PH.autoOn || PH.occupe) return; if (S.balance + (PH.actif ? PH.enAttente : 0) < mise()) { autoStop(); return msg('Auto arrêté : solde insuffisant.'); } PH.auto--; autoBtn(); phLancer(); }, vite ? 50 : PH.dernierBonus ? 2200 : PH.actif ? (PH.turbo ? 500 : 1100) : PH.turbo ? 260 : 600);
  }
  window.phAchat = () => {
    if (PH.occupe || !PH.buy.length) return; autoStop(); const u = mise(); if (u <= 0) return czToast('Entre une mise valide !');
    $('phAchatBox').innerHTML = `<h4>Acheter la Fusion</h4><p>Mise ${u.toLocaleString('fr-FR')}, intensité ${['', 'calme', 'vive', 'brûlante'][PH.vol]}. Plus l'achat est cher, plus les soleils et les multiplicateurs sont gros. Même rentabilité que le jeu normal.</p>` + PH.buy.map((b, k) => { const c = Math.round(b.price[PH.vol] * u), ok = S.balance + (PH.actif ? PH.enAttente : 0) >= c; const ic = [[9, 1], [10, b.egg], [11, b.cosmo]].flatMap(([t, n]) => Array(n).fill(t)).slice(0, 4).map(t => `<img src="${src(t)}" alt="">`).join(''); return `<button type="button" ${ok ? '' : 'disabled'} onclick="phAchatOk(${k + 1})"><span class="ic">${ic}</span><span class="tx"><b>${esc(b.n)}</b><small>${esc(b.d)}</small></span><span class="px">${court(c)}<small>×${b.price[PH.vol].toLocaleString('fr-FR')}</small></span></button>`; }).join('') + '<button type="button" class="ph-non" onclick="phAchatFermer()">Fermer</button>';
    $('phFond').classList.remove('hidden');
  };
  window.phAchatFermer = () => $('phFond').classList.add('hidden');
  window.phAchatOk = k => { phAchatFermer(); phLancer(k); };
  function regles() {
    const f = x => '×' + x.toLocaleString('fr-FR'); if (PH.reglesOk || !PH.pay.length) return; PH.reglesOk = true;
    $('phRegles').innerHTML = `<p>10 symboles identiques ou plus, n'importe où sur la grille, font un gain. L'éclipse remplace tous les symboles, sauf les bonus.</p>
      <div class="ph-table"><table><thead><tr><th></th>${[10, 11, 12, 13, 14, 15, 16].map(n => `<th>${n}</th>`).join('')}</tr></thead><tbody>${PH.pay.map((p, s) => `<tr><th><img src="${src(s)}" alt="${NOM[s]}"></th>${p.map(x => `<td>${f(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <ul class="ph-bon"><li><img src="${src(CASH)}" alt=""><span><b>Soleil</b> Vaut 1 à 15 fois la mise pendant la Fusion. Avec 4 ou 5 bonus en même temps, les soleils restent un tour de plus.</span></li>
      <li><img src="${src(EGG)}" alt=""><span><b>Géante rouge</b> Reste collée jusqu'à la prochaine Fusion, et tu peux en accumuler. Elle cache un soleil, un jackpot ou un vortex.</span></li>
      <li><img src="${src(COSMO)}" alt=""><span><b>Supernova bleue</b> Reste collée aussi. Elle cache toujours un jackpot (Mini, Minor, Major) ou un vortex.</span></li>
      <li><img src="${src(BIRD)}" alt=""><span><b>Vortex</b> Aspire la valeur de tous les soleils et multiplie la somme par 1 à 75. Chaque vortex refait la somme complète.</span></li></ul>
      <p><b>La Fusion</b> démarre avec 6 bonus. Tu as 3 relances, et chaque nouveau bonus remet le compteur à 3. Une onde de choc peut en rendre 3 de plus, une fois. Quand les relances sont finies, les mystères s'ouvrent un par un. Si les 16 cases sont pleines, tu gagnes le Grand (${f(PH.grand)}) en plus de tout le reste.</p>
      <p>Mini ${f(PH.jp[0])}, Minor ${f(PH.jp[1])}, Major ${f(PH.jp[2])}. Gain maximum d'un tour : ×10 000. Les mystères collés sont gardés pour chaque mise et chaque intensité. Retour au joueur mesuré sur des millions de tours : environ 98 %, quelle que soit l'intensité.</p>`;
  }
})();
