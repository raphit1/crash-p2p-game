/* =====================================================================
   EPICE.JS — Mode Épicé 🔥
   - choix du niveau (0 = normal, 1 à 5) à la création de la room
   - ambiance rouge tant que la room est épicée
   - consentement de ceux qui rejoignent
   - à la fin de la session : la roue tourne, le perdant doit un défi au gagnant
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
  let level = 0, curLv = 0, consentFor = null, spinRaf = 0;

  // ---------- éléments (créés une fois) ----------
  const host = document.createElement('div');
  host.innerHTML = `
    <div class="sp-badge" id="spBadge"></div>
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
      <div class="sp-btns" id="spBtns" style="display:none"><button id="spPass">Je passe</button><button class="hot" id="spDone">C'est fait</button></div></div>
    </div></div>`;
  while (host.firstChild) document.body.appendChild(host.firstChild);
  const $e = id => document.getElementById(id);

  // ---------- sélecteur de niveau (lobby) ----------
  const seg = $e('spSeg');
  if (seg) {
    seg.innerHTML = ['Off', 1, 2, 3, 4, 5].map((v, i) => `<button type="button" data-v="${i}" class="${i === 0 ? 'on' : ''}">${i === 0 ? 'Sans' : LV[i].e}<small>${i === 0 ? '' : LV[i].n}</small></button>`).join('');
    seg.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      level = +b.dataset.v; $e('spicyLevel').value = level;
      [...seg.children].forEach(x => x.classList.toggle('on', x === b));
      setSpicy(level); $e('spDesc').textContent = level ? `Niveau ${level}. ${LV[level].d}` : 'Choisis un niveau : à la fin, le perdant tourne la roue et doit un défi au gagnant.';
    });
  }
  window.spicyLevel = () => level;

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
  const RULES = 'Réservé aux <b>adultes</b>, entre personnes <b>toutes d\'accord</b>. On peut <b>passer</b> un défi à tout moment, sans se justifier. On s\'arrête dès que quelqu\'un n\'est plus à l\'aise.';
  // création : createRoom() (app.js) appelle spicyCreate() si un niveau est choisi
  window.spicyCreate = function (go) {
    if (!level) return go(0);
    consent(`Mode Épicé, niveau ${level}`, `${LV[level].e} <b>${LV[level].n}</b><br>${LV[level].d}<br><br>À la fin, le perdant tire une roue et doit un défi au gagnant.<br><br>${RULES}`, () => go(level), null);
  };
  socket.on('joined-success', room => {
    if (!room || !room.spicy) return;
    consent(`Cette room est Épicée`, `${LV[room.spicy].e} <b>${LV[room.spicy].n}</b><br>${LV[room.spicy].d}<br><br>À la fin, le perdant tire une roue et doit un défi au gagnant.<br><br>${RULES}`, null, () => leaveRoom());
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

  let last = null, partie = 0;
  function showDare(text, small) { const el = $e('spDare'); el.innerHTML = `<small>${small}</small><b>${esc(text)}</b>`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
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
  function playWheel(d, replay) {
    last = d; const s = d.segments[d.win];
    $e('spWho').innerHTML = `<b>${nm(d.loser)}</b> doit un défi à <b>${nm(d.target)}</b>`;
    $e('spDare').classList.remove('on'); $e('spBtns').style.display = 'none'; $e('spPass').disabled = false;
    $e('spWheelOv').classList.add('on');
    $e('spTitre').textContent = `Niveau ${LV[d.level].n}`; $e('spHub').textContent = LV[d.level].e; const C = COLS[d.level - 1], cases = (l, f) => l.map((x, i) => ({ r: f(x), c: C[i % 2], x: C[2] }));
    const fin = texte => { $e('spTitre').textContent = 'La roue a parlé';  showDare(`${d.loser} doit ${texte}`, `${LV[s.lv].e} Niveau ${s.lv}, ${LV[s.lv].n.toLowerCase()}`); sound('win'); $e('spBtns').style.display = 'flex'; };
    tourner(cases(d.segments, x => x.r || x.text), d.win, 5600, replay, () => {
      if (!d.vet) return fin(s.text);
      const suite = () => tourner(cases(d.vet.segments, x => x.r || x.t), d.vet.win, 4200, replay, () => fin(d.vet.text));
      if (replay) return suite();
      showDare('Un vêtement en moins… lequel ?', 'Deuxième roue'); sound('milestone'); setTimeout(suite, 1500);
    });
  }
  $e('spDone').onclick = () => { $e('spWheelOv').classList.remove('on'); addRedo(); };
  $e('spPass').onclick = () => { if (!last) return; showDare(`${last.loser} doit ${last.fallback}`, 'Défi passé, voici un gage tendre'); $e('spPass').disabled = true; };

  // bouton « revoir le défi » dans la fenêtre de fin de session
  function addRedo() {
    let b = $e('spEndBtn');
    if (!b) { const pot = $e('finalPot'); if (!pot) return; b = document.createElement('button'); b.id = 'spEndBtn'; b.className = 'sp-redo'; b.style.display = 'block'; b.textContent = 'Revoir le défi épicé'; pot.parentElement.appendChild(b); b.onclick = () => { $e('spPass').disabled = false; playWheel(last, true); }; }
  }

  socket.on('game-session-ended', d => {
    if (!d || !d.spicy) { return; }
    const key = 'spicyDone:' + S.code;
    let seen = false; try { seen = sessionStorage.getItem(key) === '1'; sessionStorage.setItem(key, '1'); } catch (e) {}
    last = d.spicy; addRedo();
    setTimeout(() => playWheel(d.spicy, seen), seen ? 300 : 1400);
  });
})();
