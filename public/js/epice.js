/* =====================================================================
   EPICE.JS — Mode Épicé 🔥
   - rien n'est visible sur l'accueil : on y entre par Profil > Paramètres > Espace privé
   - choix du niveau (1 à 5) et création de la room dans cet espace
   - ambiance rouge tant que la room est épicée
   - consentement de ceux qui rejoignent
   - à la fin de la session : la roue tourne, le perdant doit un défi au gagnant
   - « déjà fait ou pas possible » barre le défi et relance ; la mémoire est côté serveur (spicy-memoire.js)
   Les défis eux-mêmes sont dans spicy.js (à la racine du projet) : modifiables.
   ===================================================================== */
(() => {
  const LV = [null,
    { n: 'Tendre', e: '😘', d: 'Bisous, câlins, petits massages.' },
    { n: 'Taquin', e: '😏', d: 'Ça flirte : bisous dans le cou, sur les genoux, bisou sur les lèvres.' },
    { n: 'Coquin', e: '😈', d: 'Ça monte : galoches, vêtements en moins, premiers shots.' },
    { n: 'Brûlant', e: '🔥', d: 'Effeuillage, massages sensuels, fantasmes, jeux avec l\'alcool.' },
    { n: 'Hardcore', e: '🌋', d: 'Sans retenue. Réservé aux couples / très proches, tous d\'accord.' }];
  // deux teintes alternées par niveau, puis la couleur du texte
  const COLS = [['#f9c3ce', '#f09fb2', '#4a0519'], ['#df5876', '#bf3f60', '#fff'], ['#bd2750', '#8c1638', '#fff'], ['#c23a17', '#861a14', '#fff'], ['#8a0d22', '#36030f', '#ffe9dc']];
  let level = 1, duree = 10, curLv = 0, spinRaf = 0;

  // ---------- éléments (créés une fois) ----------
  const host = document.createElement('div');
  host.innerHTML = `
    <div class="sp-badge" id="spBadge"></div>
    <div class="sp-ov" id="spEspace"><div class="sp-box sp-espace">
      <button class="sp-retour" id="speRetour">Retour au casino</button>
      <h2>Mode Épicé</h2>
      <p>Une partie de casino classique, avec un enjeu en plus : à la fin, le perdant tourne la roue et doit un défi au gagnant.</p>
      <h3>Niveau</h3><div class="sp-seg" id="spSeg" role="group" aria-label="Niveau"></div><p class="sp-desc" id="spDesc"></p>
      <h3>Durée</h3><div class="sp-seg sp-duree" id="spDuree" role="group" aria-label="Durée de la partie"></div>
      <h3>Mise d'entrée</h3><label class="sp-mise"><input type="number" id="spMise" min="0.1" step="0.1" inputmode="decimal" aria-label="Mise d'entrée en euros"><i aria-hidden="true">€</i></label>
      <div class="sp-btns"><button class="hot" id="speCreer">Créer la partie</button></div>
      <h3>Rejoindre une partie</h3><div class="sp-rejoindre"><input type="text" id="spCode" placeholder="CODE" aria-label="Code de la partie" maxlength="10" autocapitalize="characters" autocomplete="off" spellcheck="false"><button id="speJoin">Rejoindre</button></div>
    </div></div>
    <div class="sp-ov" id="spConsent"><div class="sp-box">
      <h2 id="spcT">🔥 Mode Épicé</h2>
      <p id="spcP"></p>
      <div class="sp-btns"><button id="spcNo">Je quitte</button><button class="hot" id="spcYes">J'accepte (18+)</button></div>
    </div></div>
    <div class="sp-ov" id="spWheelOv"><div class="sp-box" id="spBox">
      <h2 id="spTitre"></h2>
      <div class="sp-who" id="spWho"></div>
      <div class="sp-wheelbox"><svg class="sp-wheel" id="spWheel" viewBox="-100 -100 200 200"></svg><svg class="sp-rim" id="spRim" viewBox="-100 -100 200 200"></svg><div class="sp-pointer" id="spFl"></div><div class="sp-hub" id="spHub"></div></div>
      <div class="sp-bas"><div class="sp-dare" id="spDare"></div>
      <div id="spBtns" style="display:none"></div></div>
    </div></div>
    <div class="sp-ov" id="spListe"><div class="sp-box sp-liste" id="spListeBox"></div></div>`;
  while (host.firstChild) document.body.appendChild(host.firstChild);
  const $e = id => document.getElementById(id);

  // ---------- Espace privé : ouvert depuis Profil > Paramètres ----------
  const espace = $e('spEspace'), DUREES = [1, 3, 5, 10, 15];
  const choix = (el, liste, actif, texte) => { el.innerHTML = liste.map(v => `<button type="button" data-v="${v}" class="${v === actif ? 'on' : ''}" aria-pressed="${v === actif}">${texte(v)}</button>`).join(''); };
  function dessine() {
    choix($e('spSeg'), [1, 2, 3, 4, 5], level, v => `${LV[v].e}<small>${LV[v].n}</small>`); $e('spDesc').textContent = LV[level].d;
    choix($e('spDuree'), DUREES, duree, v => `${v}<small>min</small>`); espace.dataset.lv = level;
  }
  window.espacePrive = () => { if (S.code) return; dessine(); $e('spMise').value = $('stakeInput').value || 10; espace.classList.add('on'); espace.scrollTop = 0; };
  const fermeEspace = () => espace.classList.remove('on');
  $e('spSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { level = +b.dataset.v; dessine(); } });
  $e('spDuree').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { duree = +b.dataset.v; dessine(); } });
  $e('speRetour').onclick = fermeEspace;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$e('spConsent').classList.contains('on')) fermeEspace(); });
  const miseOk = () => { setStake($e('spMise').value); return stakeValue(); }; // même contrôle de la mise que l'accueil
  $e('speCreer').onclick = () => {
    const stake = miseOk(); if (stake === null) return czToast(`Mise invalide : ${STAKE_RANGE}.`);
    Snd.unlock();
    consent(`Niveau ${level}, ${LV[level].n.toLowerCase()}`, `${LV[level].d}<br><br>${RULES}`, () => socket.emit('create-room', { duration: duree, stake, spicy: level }), null);
  };
  $e('speJoin').onclick = () => { if (miseOk() === null) return czToast(`Mise invalide : ${STAKE_RANGE}.`); $('roomCodeInput').value = $e('spCode').value; joinRoom(); };
  $e('spCode').addEventListener('keydown', e => { if (e.key === 'Enter') $e('speJoin').click(); });
  ['room-created', 'joined-success', 'resumed'].forEach(ev => socket.on(ev, fermeEspace));

  // ---------- ambiance rouge ----------
  function setSpicy(n) {
    n = n | 0; if (n === curLv) return; curLv = n;
    window.mondeEpice(n);
    const b = $e('spBadge'); if (b) b.textContent = n ? `🔥 Épicé ${n}, ${LV[n].n.toLowerCase()}` : '';
  }
  // on se branche sur sync() (appelée à chaque mise à jour de la room)
  if (typeof sync === 'function') { const old = sync; sync = function (room) { if (room) setSpicy(room.spicy); return old.apply(this, arguments); }; }

  // ---------- consentement (création + arrivée dans une room épicée) ----------
  function consent(title, text, yes, no) {
    $e('spcT').textContent = title; $e('spcP').innerHTML = text;
    $e('spConsent').classList.add('on');
    $e('spcYes').onclick = () => { $e('spConsent').classList.remove('on'); yes && yes(); };
    $e('spcNo').onclick = () => { $e('spConsent').classList.remove('on'); no && no(); };
  }
  const RULES = 'Réservé aux <b>adultes</b>, entre personnes <b>toutes d\'accord</b>. On peut <b>barrer</b> un défi à tout moment, sans se justifier : il ne retombera plus. On s\'arrête dès que quelqu\'un n\'est plus à l\'aise.';
  socket.on('joined-success', room => {
    if (!room || !room.spicy) return;
    consent(`Cette partie est Épicée`, `${LV[room.spicy].e} <b>${LV[room.spicy].n}</b><br>${LV[room.spicy].d}<br><br>À la fin, le perdant tire une roue et doit un défi au gagnant.<br><br>${RULES}`, null, () => leaveRoom());
  });

  // ---------- roue ----------
  const RAY = 86; let A = 45; // A = angle d'une case
  const pol = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; };
  const regle = document.createElement('canvas').getContext('2d');
  // coupe un texte en lignes qui tiennent dans la case (large au bord, étroite vers le centre) ; la plus grande taille qui passe gagne
  function lignes(texte) {
    const mots = texte.replace(/(\S{3,}-)(?=\S{5})/g, '$1 ').split(' '), large = y => 2 * Math.min(y * Math.tan(A / 2 * Math.PI / 180), Math.sqrt(Math.max(0, RAY * RAY - y * y))) - 5;
    for (let t = 10; t >= 4.5; t -= .4) {
      regle.font = `700 ${t * 10}px Inter, sans-serif`; const long = x => regle.measureText(x).width / 10;
      for (let haut = 77 - t * .4; haut > 66; haut -= 2) {
        const L = []; let y = haut, l = '', ok = true;
        for (const m of mots) { const e = l ? l + (l.endsWith('-') ? '' : ' ') + m : m; if (long(e) <= large(y - t * .4)) { l = e; continue; } if (!l) { ok = false; break; } L.push([l, y]); y -= t * 1.12; l = m; if (long(m) > large(y - t * .4)) { ok = false; break; } }
        if (ok && y > 29) { L.push([l, y]); return { t, L }; }
      }
    }
    return { t: 5, L: [[texte.slice(0, 20) + '…', 70]] };
  }
  // cases = [{ r: texte, c: couleur, x: couleur du texte }] ; ampoules autour, reflet de satin sur chaque case
  function drawWheel(cases) {
    A = 360 / cases.length;
    let h = '<defs><radialGradient id="spO" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="86"><stop offset=".2" stop-color="#fff" stop-opacity=".16"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></radialGradient></defs>';
    cases.forEach((s, i) => { const [x1, y1] = pol(RAY, i * A), [x2, y2] = pol(RAY, (i + 1) * A); h += `<path class="spc" data-i="${i}" d="M0 0L${x1.toFixed(2)} ${y1.toFixed(2)}A${RAY} ${RAY} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}Z" fill="${s.c}"/>`; });
    h += `<circle r="${RAY}" fill="url(#spO)" pointer-events="none"/>`;
    cases.forEach((s, i) => {
      const [x1, y1] = pol(RAY, i * A), { t, L } = lignes(s.r);
      h += `<path d="M0 0L${x1.toFixed(2)} ${y1.toFixed(2)}" stroke="#ffd9c8" stroke-width=".9"/><g class="spt" data-i="${i}" transform="rotate(${(i + .5) * A})" font-size="${t.toFixed(1)}" fill="${s.x}">${L.map(([l, y]) => `<text y="${(-y).toFixed(1)}" text-anchor="middle" dominant-baseline="central">${esc(l)}</text>`).join('')}</g>`;
    });
    $e('spWheel').innerHTML = h;
  }
  $e('spRim').innerHTML = '<defs><linearGradient id="spG" x2="1" y2="1"><stop stop-color="#ffe3d3"/><stop offset=".45" stop-color="#c47a68"/><stop offset=".6" stop-color="#ffd8c4"/><stop offset="1" stop-color="#8a3f3a"/></linearGradient></defs><circle r="92" fill="none" stroke="url(#spG)" stroke-width="13"/><circle r="85.6" fill="none" stroke="#3a0614" stroke-width="1.4"/>' +
    Array.from({ length: 24 }, (_, i) => { const [x, y] = pol(92, i * 15); return `<circle class="spb" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="2.3" style="animation-delay:${i % 2 ? -.45 : 0}s"/>`; }).join('');

  let last = null, partie = 0, passe = 0;
  const envoie = (ev, o) => socket.emit(ev, Object.assign({ roomCode: S.code }, o));
  const moi = n => String(n).toLowerCase() === String(S.myName || '').toLowerCase();
  function showDare(text, small) { const el = $e('spDare'); el.innerHTML = `<small>${small}</small><b>${esc(text)}</b>`; el.classList.remove('on', 'barre'); void el.offsetWidth; el.classList.add('on'); }
  // fait tourner jusqu'à la case gagnante ; un « tic » à chaque case qui passe sous la flèche, la flèche rebondit
  function tourner(cases, win, ms, vite, fini) {
    const n = ++partie, w = $e('spWheel'), fl = $e('spFl'), box = $e('spBox'); drawWheel(cases); w.style.transform = 'none'; box.classList.remove('gagne');
    const but = 360 * (ms > 4500 ? 7 : 5) + 360 - (win + .5) * A;
    const arrive = () => { w.style.transform = `rotate(${but}deg)`; w.querySelectorAll(`[data-i="${win}"]`).forEach(x => x.classList.add('ok')); box.classList.add('gagne'); fini(); };
    cancelAnimationFrame(spinRaf); if (vite) return arrive();
    const t0 = performance.now(); let av = 0, coup = 0;
    const pas = t => {
      if (n !== partie) return;
      const k = Math.min(1, (t - t0) / ms), ang = but * (1 - Math.pow(1 - k, 4)), c = Math.floor(ang / A);
      if (c !== av) { av = c; coup = 1; sound('tick'); }
      coup *= .86; w.style.transform = `rotate(${ang.toFixed(2)}deg)`; fl.style.transform = `translateX(-50%) rotate(${(-22 * coup).toFixed(1)}deg)`;
      if (k < 1) spinRaf = requestAnimationFrame(pas); else { fl.style.transform = 'translateX(-50%)'; arrive(); }
    };
    spinRaf = requestAnimationFrame(pas);
    setTimeout(() => { if (n === partie && !box.classList.contains('gagne')) { cancelAnimationFrame(spinRaf); arrive(); } }, ms + 600); // onglet en arrière-plan
  }
  // d.etape : 'roue' (nouveau tirage), 'vet' (seule la 2e roue repart), 'fini' (défi fait), 'vide' (tout est barré)
  function playWheel(d, replay) {
    last = d; const tk = ++passe, vaut = f => () => { if (tk === passe) f(); };
    $e('spWho').innerHTML = `<b>${nm(d.loser)}</b> doit un défi à <b>${nm(d.target)}</b>`;
    $e('spDare').classList.remove('on'); $e('spBtns').style.display = 'none';
    $e('spWheelOv').classList.add('on'); $e('spHub').textContent = LV[d.level].e;
    const vide = d.etape === 'vide'; $e('spBox').classList.toggle('vide', vide);
    if (vide) { partie++; $e('spTitre').textContent = 'Tout est barré'; showDare('Il ne reste plus aucun défi à ce niveau.', 'Remets-en depuis la liste pour relancer la roue'); return boutons(d); }
    $e('spTitre').textContent = `Niveau ${LV[d.level].n}`; const C = COLS[d.level - 1], cases = (l, f) => l.map((x, i) => ({ r: f(x), c: C[i % 2], x: C[2] }));
    const fin = vaut(() => { $e('spTitre').textContent = d.etape === 'fini' ? 'Défi relevé' : 'La roue a parlé'; showDare(`${d.loser} doit ${d.texte}`, `${LV[d.level].e} Niveau ${d.level}, ${LV[d.level].n.toLowerCase()}`); sound('win'); boutons(d); });
    const roueVet = vaut(() => tourner(cases(d.vet.segments, x => x.r), d.vet.win, 4200, replay, fin));
    if (d.etape === 'vet' && !replay) return roueVet();
    tourner(cases(d.segments, x => x.r), d.win, 5600, replay, vaut(() => {
      if (!d.vet) return fin();
      if (replay) return roueVet();
      showDare('Un vêtement en moins… lequel ?', 'Deuxième roue'); sound('milestone'); setTimeout(roueVet, 1500);
    }));
  }
  // seul le perdant répond ; les autres voient sa réponse en direct
  function boutons(d) {
    const el = $e('spBtns'), bt = (a, t, c) => `<button data-a="${a}" class="${c || ''}">${t}</button>`; let h = '';
    if (d.etape === 'fini') h = bt('fermer', 'Fermer', 'hot');
    else if (d.etape !== 'vide' && moi(d.loser)) h = d.vet ? bt('fait', 'C\'est fait', 'hot large') + bt('non', 'Vêtement déjà enlevé ou pas possible') + bt('autre', 'Changer de défi') : bt('fait', 'C\'est fait', 'hot large') + bt('non', 'Déjà fait ou pas possible', 'large');
    else if (d.etape !== 'vide') h = `<p class="sp-attend">C'est à ${nm(d.loser)} de répondre.</p>`;
    el.innerHTML = `<div class="sp-btns">${h}</div><div class="sp-liens"><button data-a="liste">Voir la liste</button>${d.etape === 'fini' ? '' : '<button data-a="fermer">Arrêter là</button>'}</div>`; el.style.display = 'block';
  }
  $e('spBtns').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || !last) return; const a = b.dataset.a;
    if (a === 'liste') return envoie('spicy-liste');
    if (a === 'fermer') { passe++; $e('spWheelOv').classList.remove('on'); return addRedo(); }
    $e('spBtns').querySelectorAll('.sp-btns button').forEach(x => { x.disabled = true; }); envoie('spicy-act', { act: a, n: last.n });
  });
  socket.on('error-message', () => $e('spBtns').querySelectorAll('button:disabled').forEach(x => { x.disabled = false; }));
  socket.on('spicy-maj', d => {
    const avant = last, ouvert = $e('spWheelOv').classList.contains('on'); last = d; addRedo(); if (!ouvert) return;
    if (d.etape === 'fini') return playWheel(d, true);
    if (avant && avant.etape === 'vide') { $e('spListe').classList.remove('on'); return playWheel(d, false); }
    // on barre le défi à l'écran, puis la roue repart
    const tk = ++passe; $e('spDare').classList.add('barre'); $e('spTitre').textContent = 'Barré, on relance'; $e('spBtns').style.display = 'none'; sound('tick');
    setTimeout(() => { if (tk === passe) playWheel(d, false); }, 1100);
  });

  // ---------- liste : ce qui est barré, ce qui a été fait ----------
  const jour = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  function liste(d) {
    $e('spListeBox').innerHTML = `<h2>${LV[d.level].e} ${LV[d.level].n}</h2><p>Un défi barré ne peut plus tomber. Touche un de <b>tes</b> défis pour le barrer ou le remettre.</p>` + d.fiches.map(f => {
      const m = moi(f.nom), puce = (x, v, t) => `<button class="sp-puce${x.b ? ' b' : ''}" ${m ? '' : 'disabled'} data-k="${esc(x.k)}" data-v="${v}" data-b="${x.b ? 0 : 1}" aria-pressed="${!!x.b}">${esc(t)}</button>`;
      return `<section><h3>${m ? 'Mes défis' : 'Défis de ' + nm(f.nom)}, pour ${nm(f.face)}</h3><div class="sp-puces">${f.defis.map(x => puce(x, '', x.t)).join('')}</div>` +
        (d.level > 2 && d.level < 5 ? `<h4>Vêtements (reviennent demain)</h4><div class="sp-puces">${f.vets.map(x => puce(x, 1, x.k)).join('')}</div>` : '') +
        (f.hist.length ? `<h4>Historique</h4><ul>${f.hist.map(h => `<li class="${h[3]}"><span>${jour(h[0])}</span><i>${h[3] === 'f' ? 'Fait' : 'Barré'}</i>${esc(h[2])}</li>`).join('')}</ul>` : '') + '</section>';
    }).join('') + '<div class="sp-btns"><button class="hot" data-ferme="1">Retour</button></div>';
  }
  socket.on('spicy-liste', d => { liste(d); $e('spListe').classList.add('on'); $e('spListe').scrollTop = 0; });
  socket.on('spicy-liste-maj', d => { if ($e('spListe').classList.contains('on')) liste(d); });
  $e('spListe').addEventListener('click', e => {
    if (e.target.closest('[data-ferme]')) return $e('spListe').classList.remove('on');
    const b = e.target.closest('.sp-puce'); if (b && !b.disabled) envoie('spicy-raye', { k: b.dataset.k, vet: !!b.dataset.v, b: b.dataset.b === '1' });
  });

  // bouton « revoir le défi » dans la fenêtre de fin de session
  function addRedo() {
    let b = $e('spEndBtn');
    if (!b) { const pot = $e('finalPot'); if (!pot) return; b = document.createElement('button'); b.id = 'spEndBtn'; b.className = 'sp-redo'; b.style.display = 'block'; b.textContent = 'Revoir le défi épicé'; pot.parentElement.appendChild(b); b.onclick = () => playWheel(last, true); }
  }

  socket.on('game-session-ended', d => {
    if (!d || !d.spicy) { return; }
    const key = 'spicyDone:' + S.code;
    let seen = false; try { seen = sessionStorage.getItem(key) === '1'; sessionStorage.setItem(key, '1'); } catch (e) {}
    last = d.spicy; addRedo();
    if (d.spicy.etape === 'fini') return;
    Promise.resolve(window.finPodium).then(podium => setTimeout(() => playWheel(last, seen), seen ? 300 : podium ? 700 : 1400)); // le podium d'abord (final.js), puis la roue
  });
})();
