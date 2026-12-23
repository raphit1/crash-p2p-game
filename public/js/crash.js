'use strict';
/* =====================================================================
   CRASH.JS — l'écran du Crash : mises, multiplicateur, vol, joueurs, preuve d'équité
   Le serveur décide de tout (manche, multiplicateur, gains) ; ici on n'envoie que des intentions et on met en scène.
   Le ciel et l'avion sont peints par crash-ciel.js (WebGL 2, chargé à la première ouverture). Mode léger ou téléphone
   sans WebGL 2 : quatre photos du ciel en fondu et l'avion en image, même déroulé.
   Crash.skin(id)            change d'avion (liste : skins-crash.js) ; sinon S.skins.avion, sinon le jet
   Crash.vitrine(canvas, id) montre un avion qui tourne (boutique) → Promise { avion(id), stop() } ou null
   ===================================================================== */
const Crash = (() => {
  const ecran = $('game-screen'), scene = $('stage'), chiffre = $('multiplierBox'), etat = $('gameStatusText'), gainVu = $('liveCashoutPreview'), couche = $('ckSauts'), axe = $('ckAxe'), jauge = $('ckJauge'), nuit = $('ckNuit');
  const fr = (v, n = 2) => v.toFixed(n).replace('.', ','), fois = v => '×' + fr(v), nf = v => Math.round(v).toLocaleString('fr-FR'), jeton = () => Kit.icone('jeton'), borne = (v, a, b) => v < a ? a : v > b ? b : v, lisse = (a, b, x) => { x = borne((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const leger = () => document.documentElement.classList.contains('leger'), calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reduit = () => calme() || document.documentElement.classList.contains('rm');

  /* ================= 1. Mises ================= */
  const mises = []; let choisi = 0;
  function panneaux() {
    $('betPanels').innerHTML = `<div class="cz-seg ck-onglets" role="tablist">${[0, 1].map(i => `<button type="button" role="tab" data-onglet="${i}" class="${i ? '' : 'on'}" aria-selected="${!i}">Mise ${i + 1}<i id="ckPt${i}"></i></button>`).join('')}</div>`
      + [0, 1].map(i => `<div class="ck-mise${i ? ' cache' : ''}" id="ckMise${i}" role="tabpanel"><div id="ckMontant${i}"></div><div class="ck-auto">
        <label class="ck-champ" for="auto${i}"><small>Encaissement auto</small><span>×<input type="text" inputmode="decimal" id="auto${i}" placeholder="manuel" autocomplete="off" aria-label="Encaisser tout seul à ce multiplicateur"></span></label>
        <label class="ck-relance"><span>Relance auto<small>à chaque vol</small></span><input type="checkbox" id="ab${i}"></label></div></div>`).join('');
    [0, 1].forEach(i => { mises[i] = Kit.mise($('ckMontant' + i), { id: 'amt' + i, defaut: i ? 100 : 50, etiquette: 'Montant', onChange: () => renderButtons() }); });
    $('ckCta').innerHTML = [0, 1].map(i => `<button type="button" class="act cz-btn cz-btn--xl" id="act${i}"><small></small><b></b></button>`).join('');
    $('betPanels').addEventListener('click', e => { const b = e.target.closest('[data-onglet]'); if (b) onglet(+b.dataset.onglet); });
    $('ckCta').addEventListener('click', e => { const b = e.target.closest('.act'); if (b) { const i = +b.id.slice(3); onglet(i); act(i); } });
    [0, 1].forEach(i => { const a = $('auto' + i); a.addEventListener('change', () => { const v = cote(i); a.value = v ? fr(v, v % 1 ? 2 : 0) : ''; }); a.addEventListener('focus', () => a.select()); a.addEventListener('keydown', e => { if (e.key === 'Enter') a.blur(); }); });
  }
  const cote = i => { const v = parseFloat(String($('auto' + i).value).replace(',', '.')); return v >= 1.01 ? Math.round(v * 100) / 100 : 0; };
  function onglet(i) { if (i === choisi) return; choisi = i; [0, 1].forEach(k => { $('ckMise' + k).classList.toggle('cache', k !== i); const b = $('betPanels').querySelector(`[data-onglet="${k}"]`); b.classList.toggle('on', k === i); b.setAttribute('aria-selected', k === i); }); }
  function agit(i) { // le bouton fait ce qu'il annonce : parier, annuler ou encaisser
    const s = S.slots[i] || {}, ph = S.phase;
    if (ph === 'ended' || ph === 'waiting') return;
    if (ph === 'playing' && s.bet > 0 && !s.cashed) return socket.emit('cash-out', { roomCode: S.code, slot: i });
    if (ph === 'betting' ? s.bet > 0 : s.next > 0) { if (ph === 'crashed' && !(s.next > 0)) return; Sons.joue('jetons_ramasse', { v: .6 }); return socket.emit('cancel-next-bet', { roomCode: S.code, slot: i }); }
    const amount = mises[i].valeur(); if (!amount) return czToast('Entre un montant valide.');
    if (amount > S.balance) return czToast('Tu n\'as pas assez de jetons.');
    Sons.joue(amount >= 500 ? 'jetons_pile' : 'jeton_pose');
    socket.emit('place-bet', { roomCode: S.code, slot: i, amount, autoCashOut: cote(i) || '' });
  }
  function relance() { [0, 1].forEach(i => { const a = mises[i].valeur(), s = S.slots[i] || {}; if ($('ab' + i).checked && !(s.bet > 0) && a > 0 && S.balance >= a) agit(i); }); }
  const ecris = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };
  function boutons() {
    if (!mises[1]) return;
    [0, 1].forEach(i => {
      const s = S.slots[i] || {}, b = $('act' + i), ph = S.phase, m = nf(mises[i].valeur()); let haut = `Mise ${i + 1}`, bas = '', look = 'gold', dis = false;
      if (ph === 'betting') { if (s.bet > 0) { haut = 'Annuler'; bas = `Misé ${nf(s.bet)} ${jeton()}`; look = 'set'; } else bas = `Parier ${m} ${jeton()}`; }
      else if (ph === 'playing' && s.bet > 0 && !s.cashed) { haut = 'Encaisser'; bas = `<span id="ckLive${i}">${nf(Math.floor(s.bet * S.shown))}</span> ${jeton()}`; look = 'green'; }
      else if (ph === 'playing' || ph === 'crashed') { if (s.next > 0) { haut = 'Annuler'; bas = `Prêt : ${nf(s.next)} ${jeton()}`; look = 'set'; } else { haut = 'Prochain vol'; bas = `Parier ${m} ${jeton()}`; look = 'next'; } }
      else { haut = `Mise ${i + 1}`; bas = 'En attente'; look = 'wait'; dis = true; }
      if (look !== b._look) { b._look = look; b.className = 'act cz-btn cz-btn--xl ja-' + look + (look === 'green' ? ' btn-cashout cz-btn--green' : look === 'gold' ? ' cz-btn--gold' : ''); } b.disabled = dis;
      ecris(b.children[0], haut); if (look === 'green' && b._mise === s.bet + ':' + i && $('ckLive' + i)) return; b._mise = look === 'green' ? s.bet + ':' + i : ''; ecris(b.children[1], bas); if (look === 'green') b.children[1]._h = '';
      const pt = $('ckPt' + i); pt.className = look === 'green' ? 'vol' : look === 'set' ? 'pose' : '';
    });
  }

  /* ================= 2. Joueurs, historique, équité ================= */
  // manche en cours : mises perdues, multiplicateur et jetons encaissés de chacun
  const pertes = new Map(), cotes = new Map(), recus = new Map(); let visages = {}, derniers = '';
  function joueurs(room, moi) {
    visages = {}; const L = room.players.map(p => { visages[p.name] = p.cos; const sl = p.slots, vol = sl.reduce((a, x) => a + (x.bet > 0 && !x.cashed ? x.bet : 0), 0), pris = recus.get(p.name) || sl.reduce((a, x) => a + (x.cashed ? x.win + x.bet : 0), 0), prets = sl.reduce((a, x) => a + x.next, 0), n = sl.filter(x => x.bet > 0 || x.cashed).length; return { p, vol, pris, prets, n, enc: sl.some(x => x.cashed), auto: sl.filter(x => x.bet > 0 && !x.cashed && x.auto > 0).map(x => x.auto) }; });
    const ordre = q => q.vol > 0 ? 0 : q.enc ? 1 : pertes.has(q.p.name) ? 2 : q.prets > 0 ? 3 : 4; L.sort((a, b) => ordre(a) - ordre(b) || b.vol - a.vol || b.pris - a.pris);
    const h = L.map(q => { const { p } = q, perdu = pertes.get(p.name), m = cotes.get(p.name); let et = '', cl = '';
      if (q.vol > 0) { cl = 'vol'; et = `<b>${nf(q.vol)} ${jeton()}</b><small>${S.phase === 'betting' ? 'Prêt au départ' : 'En vol'}${q.auto.length ? `, auto ${fois(Math.min(...q.auto))}` : ''}</small>`; if (q.enc) et = `<b class="p">+${nf(q.pris)} ${jeton()}</b><small>encore ${nf(q.vol)} en vol</small>`; }
      else if (q.enc) { cl = 'pris'; et = `<b class="p">+${nf(q.pris)} ${jeton()}</b><small>${m ? `Sauté à ${fois(m)}` : 'Encaissé'}</small>`; }
      else if (perdu) { cl = 'rate'; et = `<b class="m">−${nf(perdu)} ${jeton()}</b><small>Resté à bord</small>`; }
      else if (q.prets > 0) et = `<b>${nf(q.prets)} ${jeton()}</b><small>Prochain vol</small>`; else et = '<small>Regarde le vol</small>';
      return `<li class="${cl}${p.name === S.myName ? ' moi' : ''}${p.connected === false ? ' absent' : ''}">${avHTML(p.name, p.cos, 34)}<span>${nm(p.name)}</span><img class="ck-avion" src="${(SKINS_CRASH.find(a => a.id === Skins.de(p, 'avion')) || SKINS_CRASH[0]).image}" alt="" loading="lazy" draggable="false"><div>${et}</div></li>`; }).join('');
    ecris($('gamePlayersList'), h); const nb = L.filter(q => q.vol > 0 || q.enc).length, tot = L.reduce((a, q) => a + q.vol, 0); ecris($('ckABord'), nb ? `${nb} à bord${tot ? `, ${nf(tot)} ${jeton()} en vol` : ''}` : 'Personne à bord');
    if (moi) { const s = moi.stats, g = s.totalProfit; ecris($('myStatsBadge'), `<span>${s.gamesPlayed} partie${s.gamesPlayed > 1 ? 's' : ''}</span><span>${s.wins} gagnée${s.wins > 1 ? 's' : ''}</span><span class="${g >= 0 ? 'p' : 'm'}">${g > 0 ? '+' : ''}${nf(g)} ${jeton()}</span>`); }
  }
  const palier = m => m < 2 ? 0 : m < 5 ? 1 : m < 10 ? 2 : m < 50 ? 3 : 4;
  function pastille(item) {
    const d = document.createElement('button'); d.type = 'button'; d.className = 'history-pill ck-p' + palier(item.multiplier); d.textContent = fois(item.multiplier); d.setAttribute('aria-label', `Vol terminé à ${fois(item.multiplier)}, voir la preuve`);
    d.onclick = () => {
      const pr = `<b>Vol terminé à ${fois(item.multiplier)}</b><span>Empreinte publiée avant le décollage :<code>${esc(item.hash)}</code></span><span>Graine révélée après le vol :<code>${esc(item.secret)}</code></span><em>L'empreinte est le SHA-256 de la graine : le résultat était donc fixé avant les mises. Le multiplicateur se calcule avec HMAC-SHA256(graine, "crash").</em>`, box = $('hmProof');
      if (box && !$('historyModal').classList.contains('hidden')) { box.innerHTML = pr; box.classList.remove('hidden'); box.scrollIntoView({ block: 'nearest' }); } else xpToast(pr + '<em>Touche pour fermer.</em>', 'sh-tap sh-proof', 12000);
    };
    return d;
  }
  function historique(list) {
    S.history = list; const cle = list.length ? list[0].hash + list.length : ''; if (cle === derniers) return; const neuf = derniers !== ''; derniers = cle;
    const bar = $('historyBar'); bar.textContent = ''; list.slice(0, 12).forEach((x, i) => { const p = pastille(x); if (!i && neuf) p.classList.add('neuve'); bar.appendChild(p); });
    const d = list[0]; ecris($('ckPreuve'), d ? `<p>Dernier vol, terminé à <b>${fois(d.multiplier)}</b></p><p>Son empreinte<code>${esc(d.hash)}</code></p><p>Sa graine, révélée après coup<code>${esc(d.secret)}</code></p>` : '');
  }
  function fenetre() { const g = $('fullHistoryGrid'); g.textContent = ''; $('hmProof').classList.add('hidden'); if (!S.history.length) g.innerHTML = '<p>Aucun vol pour l\'instant.</p>'; S.history.forEach(x => g.appendChild(pastille(x))); show('historyModal'); }

  /* ================= 3. Chiffre géant ================= */
  let cases = [], texte = '', niveau = -1;
  function affiche(t, mode) { // une case par caractère : le chiffre ne tremble pas quand il défile
    if (t !== texte) { texte = t; while (cases.length < t.length) { const i = document.createElement('i'); cases.push(i); chiffre.insertBefore(i, chiffre.lastChild); } cases.forEach((c, k) => { const v = t[k] || ''; if (c.textContent !== v) c.textContent = v; const cl = v === ',' ? 'v' : v ? '' : 'n'; if (c.className !== cl) c.className = cl; }); }
    if (mode !== undefined && mode !== niveau) { const monte = mode > niveau && niveau >= 0 && mode > 0 && mode < 5; niveau = mode; scene.dataset.niveau = mode; if (monte && !reduit()) chiffre.animate([{ transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 620, easing: 'cubic-bezier(.2,1.6,.4,1)' }); }
  }
  chiffre.innerHTML = '<b>×</b>';

  /* ================= 4. Mise en scène du vol ================= */
  let W = 366, H = 380, peintre = null, attente = null, tourne = false, raf = 0, avant = 0, saute = false, visible = true;
  const V = { t: 0, camX: 900, vit: 0, gaz: .12, ang: 0, roulis: 0, lacet: -22, vue: .10, sombre: 0, fuite: null, entree: 1, helice: 0, p: 0, secousse: 0, compte: 0, compteA: 0, x: 0, y: 0, L: 200, qx: 0, qy: 0 };
  const PTS = new Float32Array(2 * 60), TEINTE = [[1, .78, .50], [1, .74, .38], [1, .66, .26], [1, .52, .22], [.62, .80, 1]];
  // la courbe va du coin bas gauche à la queue de l'avion ; q = part du trajet (0 départ, 1 maintenant)
  const C = { xa: 0, ya: 0, xe: 0, ye: 0, k: .01, dx: 0, dy: 0 };
  function pt(q) { const f = C.k < .02 ? q : (Math.exp(C.k * q) - 1) / (Math.exp(C.k) - 1), u = q > .72 ? (q - .72) / .28 : 0, r = u * u * (1 - u) * .9; return [C.xa + (C.xe - C.xa) * q + C.dx * r, C.ya + (C.ye - C.ya) * f + C.dy * r]; }
  const cy = v => { const m = Math.max(1.0001, S.shown); return pt(borne(Math.log(v) / Math.log(m), 0, 1)); };
  function placeSol() { const h = CielCrashDonnees.hor; return (1 - (h - 3 / 52 * 1.25)) * H; } // ligne de contact des roues, à 52 m de la caméra
  const CielCrashDonnees = { hor: .285 };
  function pas(dt, now) { // avance l'état du vol (positions en px de la scène)
    const ph = S.phase, vole = ph === 'playing', m = S.shown, L = V.L = Math.min(W * .55, H * .64), gaz0 = V.gaz; V.t += dt;
    const p = vole || ph === 'crashed' ? E_etape(m) : 0; V.p = V.fuite || vole ? p : V.p < .02 ? 0 : V.p; const alt = E_alt(V.p), u = lisse(0, .9, Math.log(Math.max(1, m)) / .28); // 0 au sol → 1 en croisière (vers ×1,3)
    const sol = placeSol(), hs = peintre && peintre.hauteurSol ? peintre.hauteurSol() : -.175, y0 = sol + hs * L / 2, yv = H * (W > H * 1.25 ? .54 : .585), xr = W * .52, xv = W * (W > H * 1.25 ? .60 : .615), leve = lisse(.012, .30, Math.log(Math.max(1, m)));
    const angV = vole || V.fuite ? 3 + 17 * lisse(.02, .22, Math.log(m)) - 5 * lisse(2.5, 4.5, Math.log(m)) : 0, rouV = vole ? leve * 17 + Math.sin(V.t * .55) * 5 * u : 0, lacV = -22 - 5 * u + Math.sin(V.t * .37) * 3 * u, f = 1 - Math.exp(-dt * 3.2);
    if (!V.fuite) { V.ang += (angV - V.ang) * f; V.roulis += (rouV - V.roulis) * f * .8; V.lacet += (lacV - V.lacet) * f; }
    const but = V.fuite ? 1.35 : vole ? .62 + .10 * Math.min(1, Math.log(m) / 3) : V.compteA && now > V.compteA - 1100 ? .75 : .13; V.gaz += (but - V.gaz) * (1 - Math.exp(-dt * (V.fuite ? 9 : 2.2)));
    const vb = vole ? 40 + 170 * u + 900 * lisse(.55, 1, V.p) : V.fuite ? 420 : 0; V.vit += (vb - V.vit) * (1 - Math.exp(-dt * (vole ? 1.6 : 2.6))); V.camX += V.vit * dt * (1 + (alt > 9000 ? alt / 26000 : 0)); V.helice += dt * (8 + V.gaz * 60);
    let e = 1; if (!vole && !V.fuite && V.entree < 1) { V.entree = Math.min(1, V.entree + dt / 1.5); e = 1 - Math.pow(1 - V.entree, 3); }
    const res = reduit() ? 0 : 1, fr_ = res * (vole ? (1 - u) * .9 + .25 + .9 * densite(alt) : V.gaz > .3 ? (V.gaz - .3) * 1.4 : 0) + V.secousse * 7 * res; V.secousse *= Math.exp(-dt * 4.5); V.sx = (Math.sin(V.t * 71) + Math.sin(V.t * 47.3 + 1)) * .5 * fr_; V.sy = (Math.sin(V.t * 63 + 2) + Math.sin(V.t * 39.7)) * .5 * fr_;
    V.x = xr + (xv - xr) * leve - (1 - e) * W * .95; V.y = y0 + (yv - y0) * leve + (vole ? Math.sin(V.t * .9) * 4 * u : 0); V.alpha = 1; let taille = L;
    if (V.fuite) { // l'avion met les gaz et file dans la profondeur
      const F = V.fuite, k = borne((now - F.t0) / 1500, 0, 1), a = k * k * (1.6 - .6 * k); V.x = F.x + W * .62 * a + Math.sin(k * 3.1) * W * .02; V.y = F.y - H * .50 * a - H * .05 * Math.sin(k * 3.14); taille = F.L * (1 - .90 * Math.pow(k, .8)) * (1 + .10 * Math.sin(Math.min(1, k * 4) * 3.14)); V.ang = F.ang + 12 * a; V.lacet = F.lacet + 62 * a; V.roulis = F.roulis - 34 * Math.sin(Math.min(1, k * 1.2) * 1.57); V.alpha = 1 - lisse(.80, 1, k); if (k >= 1) V.parti = true;
      V.sombre = res ? lisse(0, .7, (now - F.t0) / 1000) : .6 * lisse(0, .7, (now - F.t0) / 1000);
    } else V.sombre += (0 - V.sombre) * (1 - Math.exp(-dt * 3));
    V.taille = taille; const an = V.ang * Math.PI / 180, qx = V.x - Math.cos(an) * taille * .40 * Math.cos((V.lacet + 27) * Math.PI / 180), qy = V.y + Math.sin(an) * taille * .40 - taille * .010;
    if (vole || (V.fuite && !C.fige)) { C.xa = -W * .06; C.ya = H * .955; C.xe = qx; C.ye = qy; C.k = borne(Math.log(Math.max(1, m)), .02, 1.15); C.dx = -Math.cos(an) * L * .10; C.dy = Math.sin(an) * L * .12; if (V.fuite) C.fige = true; } else if (!V.fuite) C.fige = false;
    V.trait = vole ? lisse(.015, .10, Math.log(m)) : V.fuite ? 1 - lisse(.5, 1.6, (now - V.fuite.t0) / 1000) : 0; return alt;
  }
  const densite = a => a < 3 ? 0 : Math.exp(-Math.pow((Math.log(a) - Math.log(2050)) / .27, 2));
  let E_etape = m => { const l = Math.log(Math.max(1, m)); return borne(l / Math.log(100), 0, 1) ** .62; }, E_alt = p => Math.exp(1.1 + p * 11.8); // valeurs de secours tant que crash-ciel.js n'est pas chargé

  function image(now) {
    raf = 0; if (!tourne) return; raf = requestAnimationFrame(image); if (document.hidden) { avant = now; return; }
    const L = leger(); if (now - avant < (L ? 30 : 9)) return; /* 9 : un écran à 120 Hz n'est peint qu'une fois sur deux, sinon la carte graphique travaille le double pour rien */ const brut = now - avant, dt = borne(brut / 1000, 0, .05); avant = now;
    if (S.phase === 'playing') { // entre deux messages du serveur on prolonge la même courbe : le mouvement reste continu
      S.shown = Math.max(S.shown, Math.min(S.target * Math.exp(.07 * (now - S.t0) / 1000), S.target * 1.03)); affiche(fr(Math.floor(S.shown * 100) / 100), palier(S.shown));
      for (const m of [2, 5, 10, 25, 50, 100]) if (lastShown < m && S.shown >= m) { Sons.joue('palier', { v: .8, demi: m > 9 ? 3 : 0 }); if (m >= 10) V.secousse = .35; } lastShown = S.shown;
      S.slots.forEach((s, i) => { if (s.bet > 0 && !s.cashed) { const e = $('ckLive' + i), v = nf(Math.floor(s.bet * S.shown)); if (e && e.textContent !== v) e.textContent = v; } });
    } else if (S.phase === 'betting') { S.shown = S.target = 1; if (V.compteA) { const r = (V.compteA - now) / 1000; affiche(String(Math.max(1, Math.ceil(r)))); jauge.style.transform = `scaleX(${borne(r / V.compte, 0, 1).toFixed(4)})`; } }
    const alt = pas(dt, now), dens = S.phase === 'playing' || V.fuite ? densite(alt) : 0, vol = S.phase === 'playing' || !!V.fuite; repere(now, alt); parachutes(dt); musique(alt, dens);
    let c = null; if (V.trait > .01) { for (let i = 0; i < 60; i++) { const q = pt(i / 59); PTS[i * 2] = q[0]; PTS[i * 2 + 1] = q[1]; } c = { pts: PTS, n: 60, a: V.trait, c: Skins.traine() || TEINTE[palier(S.shown)] }; }
    const e = { t: V.t, dt, p: V.p, alt, camX: V.camX, vit: V.vit, dens, sombre: V.sombre, secX: V.sx, secY: V.sy * .5, fige: false, sol: true, courbe: c, onde: null,
      avion: { x: V.x + V.sx * .6, y: V.y + V.sy * .6, taille: V.taille, ang: V.ang, lacet: V.lacet, roulis: V.roulis, vue: V.vue, gaz: V.gaz, train: vol ? 1 - lisse(1.05, 1.16, S.shown) : 1, alpha: V.alpha, helice: V.helice } };
    if (V.fuite && !reduit()) { const k = Math.max(0, (now - V.fuite.t0) / 1100); if (k < 1) e.onde = { x: V.fuite.qx, y: V.fuite.qy, r: H * (.03 + 1.25 * (1 - Math.pow(1 - k, 2.2))), f: Math.pow(1 - k, 1.5) }; }
    if (V.parti) e.avion.alpha = 0;
    if (peintre) { if (peintre.perdu) { peintre = null; ouvreCiel(); return; } if (!visible) return; saute = Q.alterne && !saute; e.fige = saute; if (!peintre.fixe) mesure(brut); peintre.rends(e); }
  }
  /* Fluidité d'abord : si les images tardent, on baisse la finesse du ciel (l'avion et les chiffres restent nets), puis la netteté de
     l'ensemble, puis on ne repeint le ciel qu'une image sur deux. Si baisser ne change rien et qu'on est calé sur 30 i/s (téléphone
     bridé par l'économie d'énergie), on remet la belle image. */
  const Q = { somme: 0, nb: 0, avant: 0, vain: 0, chauffe: 0, fini: false, alterne: false };
  function mesure(ms) {
    if (ms > 1500 || navigator.webdriver) return; if (Q.chauffe < 8) { Q.chauffe++; return; } // les premières images préparent encore la carte graphique
    Q.somme += ms; if (++Q.nb < 40 && Q.somme < 1300) return; const m = Q.somme / Q.nb, f = peintre.finesse(); Q.somme = Q.nb = 0; if (Q.fini || m < 19.5) { Q.avant = 0; return; }
    if (Q.avant && m > Q.avant * .93 && ++Q.vain > 1) { Q.fini = true; if (m < 36) { Q.alterne = false; peintre.nettete(2); peintre.finesse(1.1); } return; }
    Q.avant = m; if (f > .47) peintre.finesse(Math.max(.46, f * (m > 45 ? .4 : m > 29 ? .62 : .8))); else if (peintre.nettete() > 1.3) peintre.nettete(1.25); else Q.alterne = m > 30;
  }
  // repères ×1,5 ×2 ×3… à droite : ils descendent quand l'avion monte
  const REP = [1.5, 2, 3, 5, 10, 20, 50, 100, 200, 500, 1000]; axe.innerHTML = '<span></span>'.repeat(4); const reps = [...axe.children].map(el => ({ el, v: 0 })); let nRep = 0;
  function repere(now) {
    const m = S.shown, vol = S.phase === 'playing' && m > 1.25; axe.style.opacity = vol ? 1 : 0; if (!vol) return; if (++nRep % 2) return;
    const L = REP.filter(v => v <= m).slice(-4); reps.forEach((r, i) => { const v = L[i] || 0; if (v !== r.v) { r.v = v; r.el.textContent = v ? '×' + String(v).replace('.', ',') : ''; } if (!v) { r.el.style.opacity = 0; return; } const y = cy(v)[1], h = V.y + V.L * .30; r.el.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`; r.el.style.opacity = (lisse(h - 8, h + 26, y) * lisse(H * .99, H * .90, y)).toFixed(2); });
  }
  /* ----- parachutes : un joueur encaisse, il saute ----- */
  const sauts = [];
  function saute_(d) {
    const moi = d.socketId === socket.id, el = document.createElement('div'); el.className = 'ck-saut' + (moi ? ' moi' : ''); el.innerHTML = `<img src="/img/crash/parachute.webp" alt="" draggable="false"><div>${avHTML(d.playerName, visages[d.playerName], moi ? 34 : 28)}</div><b>+${nf(d.winnings)}</b>`;
    if (sauts.length > 7) { const v = sauts.shift(); v.el.remove(); } couche.appendChild(el); sauts.push({ el, v: Math.min(S.shown, d.multiplier), t: 0, moi, dec: (sauts.length % 3 - 1) * 14, ph: Math.random() * 6 });
  }
  function parachutes(dt) {
    for (let i = sauts.length - 1; i >= 0; i--) { const s = sauts[i]; s.t += dt; const D = s.moi ? 5 : 4; if (s.t > D || (S.phase === 'betting' && s.t > .6)) { s.el.remove(); sauts.splice(i, 1); continue; }
      const q = S.phase === 'playing' ? cy(s.v) : (s.q || cy(s.v)); s.q = q; const o = 1 - Math.pow(1 - Math.min(1, s.t / .7), 3), x = q[0] + s.dec - 8 * o, y = Math.min(q[1] + 10 + s.t * 15, H - 30), ec = Math.min(1, s.t / .45), sc = ec < 1 ? 1 + Math.sin(ec * 3.14) * .16 - (1 - ec) * (1 - ec) * .8 : 1; s.el.style.transform = `translate3d(${borne(x, 34, W - 40).toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${(Math.sin(s.t * 2.1 + s.ph) * 7 * (reduit() ? 0 : 1)).toFixed(1)}deg) scale(${sc.toFixed(3)})`; s.el.style.opacity = (Math.min(1, s.t * 6) * (1 - lisse(D - .8, D, s.t)) * (1 - lisse(H - 62, H - 34, y))).toFixed(2); }
  }

  /* ================= 5. Sons ================= */
  Sons.banque('crash_jet', { reacteur: [0.28, 4], vent: [4.94, 5], poussee: [10.34, 4.45], depart: [14.9, 4.75], toile: [19.76, 1.9, 21.77, 1.9] }, '/sons/crash-jet.mp3'); Sons.banque('crash', ['crash', 'crash_jet']);
  let boucles = null; const gazDe = () => SKINS_CRASH.find(s => s.id === avion()).gaz;
  function musique(alt, dens) {
    if (S.phase === 'ended') return tais();
    if (!boucles) { const h = gazDe().helice; boucles = { m: Sons.boucle(h ? 'moteur' : 'reacteur', { v: 0 }), v: Sons.boucle('vent', { v: 0 }), t: 0, h }; } if (V.t - boucles.t < .11 && V.t > boucles.t) return; boucles.t = V.t;
    const vole = S.phase === 'playing', k = Math.log2(Math.max(1, S.shown)), son = gazDe().son, espace = lisse(40000, 200000, alt); // plus on monte, plus l'air est rare : le grondement s'éloigne
    const vm = V.parti ? 0 : V.fuite ? .30 : vole ? (.36 + Math.min(.26, k * .045)) * (1 - .45 * espace) : .05 + V.gaz * .22; boucles.m.volume(vm * (boucles.h ? .8 : 1), 260); boucles.m.vitesse(son * (vole ? .92 + Math.min(.75, k * .115) : .52 + V.gaz * .45), 300);
    boucles.v.volume(vole ? (.05 + .30 * lisse(300, 9000, alt) + .25 * dens) * (1 - .85 * espace) : V.fuite ? .10 : 0, 500); boucles.v.vitesse(.9 + .3 * lisse(300, 20000, alt), 500);
  }
  function tais() { if (boucles) { boucles.m.stop(300); boucles.v.stop(300); boucles = null; } }

  /* ================= 6. Le peintre : WebGL, ou photos en mode léger ================= */
  let choixAvion = null; const avion = () => { const v = choixAvion || (S.skins && S.skins.avion) || 'jet'; return SKINS_CRASH.some(s => s.id === v) ? v : 'jet'; };
  const FIX = $('ckFixe'); FIX.innerHTML = [0, 1, 2, 3].map(i => `<i data-ciel="${i}"></i>`).join('') + '<svg aria-hidden="true"><path/><path/></svg><img alt="" draggable="false">';
  const fixe = (() => { // mode léger : fondus entre quatre photos, avion en image
    const ciels = [...FIX.querySelectorAll('i')], tr = [...FIX.querySelectorAll('path')], im = FIX.querySelector('img'), SEUIL = [0, .42, .70, .90]; let id = '';
    return { fixe: true, taille() {}, finesse: () => 1, detruit() {}, avion(i) { id = i; im.src = SKINS_CRASH.find(s => s.id === i).image; }, hauteurSol: () => -.17, id: () => id,
      photos() { ciels.forEach((c, i) => { if (!c.style.backgroundImage) c.style.backgroundImage = `url(/img/crash/ciel-${i}.webp)`; }); },
      rends(e) { ciels.forEach((c, i) => { const a = i ? lisse(SEUIL[i] - .10, SEUIL[i] + .06, e.p) : 1; const v = a.toFixed(2); if (c._o !== v) { c._o = v; c.style.opacity = v; } }); const a = e.avion; im.style.width = (a.taille * 1.21).toFixed(1) + 'px'; im.style.transform = `translate3d(${a.x.toFixed(1)}px,${a.y.toFixed(1)}px,0) translate(-50%,-50%) rotate(${(-a.ang + 4).toFixed(2)}deg)`; im.style.opacity = a.alpha.toFixed(2);
        if (e.courbe) { let d = ''; for (let i = 0; i < 60; i += 3) d += (i ? 'L' : 'M') + PTS[i * 2].toFixed(1) + ' ' + PTS[i * 2 + 1].toFixed(1); d += `L${PTS[118].toFixed(1)} ${PTS[119].toFixed(1)}`; tr.forEach(p => p.setAttribute('d', d)); } FIX.children[4].style.opacity = e.courbe ? e.courbe.a.toFixed(2) : 0; } };
  })();
  const script = src => new Promise((ok, ko) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => ko(new Error(src)); document.head.appendChild(e); });
  let moteurP = null; const V_ = (document.currentScript.src.split('?')[1] || ''); const moteur = () => moteurP || (moteurP = (typeof CielCrash === 'undefined' ? script('/js/crash-ciel.js?' + V_) : Promise.resolve()).then(() => { E_etape = CielCrash.etape; E_alt = CielCrash.altitude; }).catch(e => { moteurP = null; throw e; }));
  let refus = 0, toile = null;
  function ouvreCiel() { // montre tout de suite l'image fixe, puis le ciel vivant dès qu'il est prêt
    if (attente) return; const posePhotos = () => { peintre = fixe; fixe.avion(avion()); FIX.classList.add('on'); };
    if (leger() || refus > 1) { fixe.photos(); posePhotos(); moteur().catch(() => {}); if (toile) { toile.remove(); toile = null; } return; }
    if (!peintre) { posePhotos(); const c = FIX.firstChild; if (!c.style.backgroundImage) c.style.backgroundImage = 'url(/img/crash/ciel-0.webp)'; }
    attente = moteur().then(async () => { const cv = document.createElement('canvas'); cv.id = 'ckCiel'; cv.setAttribute('aria-hidden', 'true'); const p = await CielCrash.cree(cv, { avion: avion() }); if (!p) { refus = 9; throw new Error('WebGL 2 absent'); } if (leger()) { p.detruit(); return; }
      if (toile) toile.remove(); toile = cv; scene.insertBefore(cv, FIX.nextSibling); peintre = p; taille(); Object.assign(Q, { somme: 0, nb: 0, avant: 0, vain: 0, chauffe: 0, fini: false, alterne: false }); requestAnimationFrame(() => requestAnimationFrame(() => { cv.classList.add('on'); setTimeout(() => { if (peintre === p) FIX.classList.remove('on'); }, 500); })); })
      .catch(e => { console.warn('Crash : ciel simplifié.', e.message); refus++; fixe.photos(); posePhotos(); }).finally(() => { attente = null; });
  }
  function taille() { const r = scene.getBoundingClientRect(); if (r.width < 10) return; W = scene.clientWidth; H = scene.clientHeight; if (peintre) peintre.taille(W, H); }
  new ResizeObserver(taille).observe(scene); new IntersectionObserver(l => { visible = l[l.length - 1].isIntersecting; }).observe(scene); // scène hors de l'écran : on ne peint plus
  if (typeof Bus !== 'undefined') Bus.sur('leger', () => { if (!tourne) { if (peintre && !peintre.fixe) { peintre.detruit(); peintre = null; } return; } if (peintre && !peintre.fixe) peintre.detruit(); peintre = null; ouvreCiel(); });

  /* ================= 7. Déroulé de la manche ================= */
  function sol(neuf) { // retour sur la piste, l'avion roule jusqu'au point de départ
    V.fuite = null; V.parti = false; V.sombre = 0; V.p = 0; V.gaz = .13; V.vit = 0; V.ang = 0; V.roulis = 0; V.lacet = -22; V.trait = 0; C.fige = false; V.entree = neuf && !reduit() ? 0 : 1; V.camX = 900 + Math.random() * 40000; if (peintre && avion() !== peintre.id()) { peintre.avion(avion()); tais(); }
  }
  function compteA(s) { V.compte = V.compte || s; V.compteA = performance.now() + s * 1000; }
  let gain = ''; const dit = (t, cl) => { ecris(etat, t); etat.className = 'ck-etat ' + (cl || ''); };
  function phase() { scene.dataset.phase = S.phase; }
  socket.on('crash-state', d => {
    S.phase = d.status === 'choosing_game' ? 'waiting' : d.status; S.target = S.shown = d.multiplier || 1; S.t0 = performance.now(); lastShown = S.shown; if (d.hash) $('currentHashDisplay').textContent = d.hash; phase(); V.compteA = 0;
    if (S.phase === 'playing') { dit('En vol'); sol(false); V.p = E_etape(S.shown); V.ang = 15; V.roulis = 12; V.vit = 210; } else if (S.phase === 'crashed') { V.fuite = { t0: -9e4, x: 0, y: 0, L: 1, ang: 0, lacet: 0, roulis: 0, qx: 0, qy: 0 }; V.parti = true; dit('L\'avion s\'est envolé'); affiche(fr(S.shown), 5); } else { sol(false); affiche(fr(1), 0); dit('Le prochain vol se prépare'); }
    sync(d.room);
  });
  socket.on('betting-phase', d => {
    if (S.phase === 'ended') return; const vide = !V.fuite; S.phase = 'betting'; pertes.clear(); cotes.clear(); recus.clear(); phase(); $('currentHashDisplay').textContent = d.hash; gain = ''; ecris(gainVu, ''); dit('Décollage dans'); affiche(String(d.countdown), 0); V.compte = d.countdown; compteA(d.countdown);
    if (vide || reduit() || !tourne) sol(!vide); else { nuit.classList.add('on'); setTimeout(() => { sol(true); requestAnimationFrame(() => nuit.classList.remove('on')); }, 260); } // fondu au noir entre l'espace et la piste
    Sons.joue('gong_debut', { v: .45 }); sync(d.room); relance();
  });
  socket.on('betting-countdown', d => { if (S.phase !== 'betting') return; compteA(d.countdown); if (d.countdown <= 3) Sons.joue('tic', { v: .55 }); });
  socket.on('playing-phase-started', room => {
    if (S.phase === 'ended') return; nuit.classList.remove('on'); if (V.fuite) sol(false); S.phase = 'playing'; S.shown = S.target = 1; S.t0 = performance.now(); lastShown = 1; V.compteA = 0; V.entree = 1; phase(); dit('En vol'); affiche(fr(1), 0); Sons.joue(gazDe().helice ? 'decollage' : 'poussee', { v: .8 }); sync(room);
  });
  socket.on('multiplier-update', d => { if (S.phase === 'ended') return; S.target = d.multiplier; S.t0 = performance.now(); });
  socket.on('game-crashed', d => {
    if (S.phase === 'ended') return; const moi = S.slots.some(s => s.bet > 0 && !s.cashed); (S.salle || []).forEach(p => { const v = p.slots.reduce((a, x) => a + (x.bet > 0 && !x.cashed ? x.bet : 0), 0); if (v) pertes.set(p.name, v); });
    S.phase = 'crashed'; S.shown = d.multiplier; phase(); affiche(fr(d.multiplier), 5); dit('L\'avion s\'est envolé'); ecris(gainVu, gain);
    if (tourne) { pas(.001, performance.now()); const an = V.ang * Math.PI / 180; V.fuite = { t0: performance.now(), x: V.x, y: V.y, L: V.taille, ang: V.ang, lacet: V.lacet, roulis: V.roulis, qx: V.x - Math.cos(an) * V.taille * .4, qy: V.y + Math.sin(an) * V.taille * .4 }; V.parti = false; V.secousse = 1; }
    Sons.joue(gazDe().helice ? 'envol' : 'depart', { v: .85 }); if (moi) Sons.joue('perte', { delai: .7, v: .7 }); sync(d.room);
  });
  socket.on('player-cashed-out', d => {
    cotes.set(d.playerName, d.multiplier); recus.set(d.playerName, (recus.get(d.playerName) || 0) + d.winnings); if (tourne) saute_(d); if (d.socketId !== socket.id) return Sons.joue('toile', { v: .28, pan: .3 });
    Sons.joue('toile', { v: .7 }); Sons.joue(d.multiplier >= 10 ? 'gain_gros' : d.multiplier >= 3 ? 'gain_moyen' : 'gain_petit', { delai: .1 }); if (typeof Kit !== 'undefined' && !leger() && d.multiplier >= 2) Kit.pieces(scene, null, Math.min(18, 6 + Math.round(d.multiplier)));
    const g = `Encaissé à ${fois(Number(d.multiplier))} <b>+${nf(d.winnings)} ${jeton()}</b>`; gain = gain ? `${gain}<br>${g}` : g; if (S.phase === 'playing') dit(g, 'ok');
  });
  socket.on('disconnect', () => dit('Connexion perdue, on se reconnecte…'));

  panneaux(); phase();
  return {
    boutons, relance, act: agit, joueurs(room, moi) { S.salle = room.players; joueurs(room, moi); }, historique, fenetre, pastille,
    demarre() { if (tourne) return; tourne = true; avant = performance.now(); sauts.splice(0).forEach(s => s.el.remove()); taille(); ouvreCiel(); if (!raf) raf = requestAnimationFrame(image); },
    get qualite() { return peintre && !peintre.fixe ? { ciel: peintre.finesse(), ecran: peintre.nettete(), alterne: Q.alterne, fini: Q.fini } : 'photos'; },
    arrete() { tourne = false; if (raf) cancelAnimationFrame(raf); raf = 0; tais(); },
    skin(id) { if (id) { choixAvion = id; S.skins = Object.assign({}, S.skins, { avion: id }); if (peintre) { peintre.avion(avion()); tais(); } } return avion(); }, liste: SKINS_CRASH,
    moteur, async vitrine(cv, id) { // boutique : l'avion tourne doucement sous la lumière du couchant (fond transparent)
      await moteur(); const p = await CielCrash.cree(cv, { avion: id, vitrine: true }); if (!p) return null; let on = true, t0 = performance.now(), der = t0; const f = t => { if (!on) return; requestAnimationFrame(f); const w = cv.clientWidth, h = cv.clientHeight; if (!w || document.hidden) return; p.taille(w, h); const s = (t - t0) / 1000; p.rends({ t: s, dt: (t - der) / 1000, p: .56, alt: 6000, camX: 0, avion: { x: w / 2, y: h / 2, taille: Math.min(w * .86, h * 1.5), ang: 4, lacet: s * 24 - 30, roulis: 0, vue: .30, gaz: .10, train: 0, alpha: 1, helice: s * 6 } }); der = t; }; requestAnimationFrame(f);
      return { avion: i => p.avion(i), stop() { on = false; p.detruit(); } };
    },
    _etat: () => ({ V, C, peintre, sauts }) // pour les tests
  };
})();
/* noms utilisés ailleurs (app.js, index.html) */
const act = i => Crash.act(i), renderButtons = () => Crash.boutons(), renderHistory = l => Crash.historique(l), openHistoryModal = () => Crash.fenetre(), closeHistoryModal = () => show('historyModal', false), startCrashUI = () => Crash.demarre(), stopCrashUI = () => Crash.arrete();
