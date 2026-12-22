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
  const COLS = ['#ff8da1', '#ff5470', '#e8203f', '#c4122f', '#8c0c29'];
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
    <div class="sp-ov" id="spWheelOv"><div class="sp-box">
      <h2>🔥 Verdict épicé 🔥</h2>
      <div class="sp-who" id="spWho"></div>
      <div class="sp-wheelbox"><div class="sp-pointer"></div><svg class="sp-wheel" id="spWheel" viewBox="-100 -100 200 200"></svg><div class="sp-hub">🔥</div></div>
      <div class="sp-dare" id="spDare"></div>
      <div class="sp-btns" id="spBtns" style="display:none"><button id="spPass">🙅 Je passe</button><button class="hot" id="spDone">✅ Fait !</button></div>
      <button class="sp-redo" id="spRedo">🎡 Revoir le défi</button>
    </div></div>`;
  while (host.firstChild) document.body.appendChild(host.firstChild);
  const $e = id => document.getElementById(id);

  // ---------- sélecteur de niveau (lobby) ----------
  const seg = $e('spSeg');
  if (seg) {
    seg.innerHTML = ['Off', 1, 2, 3, 4, 5].map((v, i) => `<button type="button" data-v="${i}" class="${i === 0 ? 'on' : ''}">${i === 0 ? '🚫' : LV[i].e}<small>${i === 0 ? 'Normal' : i}</small></button>`).join('');
    seg.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      level = +b.dataset.v; $e('spicyLevel').value = level;
      [...seg.children].forEach(x => x.classList.toggle('on', x === b));
      $e('spDesc').textContent = level ? `Niveau ${level} · ${LV[level].n} — ${LV[level].d}` : '';
    });
  }
  window.spicyLevel = () => level;

  // ---------- ambiance rouge ----------
  function setSpicy(n) {
    n = n | 0; if (n === curLv) return; curLv = n;
    document.documentElement.classList.toggle('spicy', n > 0);
    const b = $e('spBadge'); if (b) b.textContent = n ? `🔥 ÉPICÉ · niveau ${n} ${LV[n].n}` : '';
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
    consent(`🔥 Mode Épicé · niveau ${level}`, `${LV[level].e} <b>${LV[level].n}</b> — ${LV[level].d}<br><br>À la fin, le perdant tire une roue et doit un défi au gagnant.<br><br>${RULES}`, () => go(level), null);
  };
  socket.on('joined-success', room => {
    if (!room || !room.spicy) return;
    consent(`🔥 Cette room est Épicée (niveau ${room.spicy})`, `${LV[room.spicy].e} <b>${LV[room.spicy].n}</b> — ${LV[room.spicy].d}<br><br>À la fin, le perdant tire une roue et doit un défi au gagnant.<br><br>${RULES}`, null, () => leaveRoom());
  });

  // ---------- roue ----------
  const SEGN = 8, A = 360 / SEGN;
  const pol = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; };
  function drawWheel(segs) {
    let h = '<circle r="99" fill="#2a050c" stroke="#ffe7a8" stroke-width="2"/>';
    segs.forEach((s, i) => {
      const [x1, y1] = pol(96, i * A), [x2, y2] = pol(96, (i + 1) * A), [tx, ty] = pol(66, (i + .5) * A);
      h += `<path d="M0 0 L${x1.toFixed(2)} ${y1.toFixed(2)} A96 96 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${COLS[s.lv - 1]}" stroke="#ffe7a8" stroke-width=".8"/>` +
           `<text x="${tx.toFixed(2)}" y="${ty.toFixed(2)}" font-size="17" text-anchor="middle" dominant-baseline="central" transform="rotate(${((i + .5) * A).toFixed(1)} ${tx.toFixed(2)} ${ty.toFixed(2)})">${LV[s.lv].e}</text>`;
    });
    $e('spWheel').innerHTML = h;
  }
  const angleOf = el => { const m = getComputedStyle(el).transform; if (!m || m === 'none') return 0; const [a, b] = m.match(/matrix\(([^)]+)\)/)[1].split(',').map(Number); return (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; };

  let last = null;
  function showDare(d, text, small) {
    const el = $e('spDare'); el.innerHTML = `<small>${small}</small><b>${esc(text)}</b>`; el.classList.add('on');
  }
  function playWheel(d, replay) {
    last = d;
    const w = $e('spWheel'); drawWheel(d.segments);
    $e('spWho').innerHTML = `<b>${nm(d.loser)}</b> a perdu… et doit un défi à <b>${nm(d.target)}</b> !`;
    $e('spDare').classList.remove('on'); $e('spBtns').style.display = 'none'; $e('spRedo').style.display = 'none';
    $e('spWheelOv').classList.add('on');
    const finish = () => {
      const s = d.segments[d.win];
      showDare(d, `${d.loser} doit ${s.text}`, `${LV[s.lv].e} Niveau ${s.lv} · ${LV[s.lv].n}`);
      sound('win'); $e('spBtns').style.display = 'flex';
    };
    w.style.transition = 'none'; w.style.transform = 'rotate(0deg)'; void w.offsetWidth;
    if (replay) { w.style.transform = `rotate(${360 - (d.win + .5) * A}deg)`; return finish(); }
    const final = 360 * 6 + (360 - (d.win + .5) * A), ms = 6200;
    w.style.transition = `transform ${ms}ms cubic-bezier(.12,.62,.08,1)`; w.style.transform = `rotate(${final}deg)`;
    // tic à chaque case qui passe sous la flèche
    let prev = -1; cancelAnimationFrame(spinRaf);
    const t0 = performance.now();
    const loop = () => {
      const idx = Math.floor(((360 - angleOf(w)) % 360) / A);
      if (prev !== -1 && idx !== prev) sound('tick');
      prev = idx;
      if (performance.now() - t0 < ms + 100) spinRaf = requestAnimationFrame(loop);
    };
    sound('cardFlip'); loop();
    setTimeout(finish, ms + 150);
  }
  $e('spDone').onclick = () => { $e('spWheelOv').classList.remove('on'); $e('spRedo').style.display = 'none'; addRedo(); };
  $e('spPass').onclick = () => { if (!last) return; showDare(last, `${last.loser} passe… gage de repli : ${last.fallback.replace(/^./, c => c)}`, '🙅 Défi passé · gage tendre'); $e('spPass').disabled = true; };
  $e('spRedo').onclick = () => { $e('spPass').disabled = false; playWheel(last, true); };

  // bouton « revoir le défi » dans la fenêtre de fin de session
  function addRedo() {
    let b = $e('spEndBtn');
    if (!b) { const pot = $e('finalPot'); if (!pot) return; b = document.createElement('button'); b.id = 'spEndBtn'; b.className = 'sp-redo'; b.style.display = 'block'; b.textContent = '🔥 Revoir le verdict épicé'; pot.parentElement.appendChild(b); b.onclick = () => { $e('spPass').disabled = false; playWheel(last, true); }; }
  }

  socket.on('game-session-ended', d => {
    if (!d || !d.spicy) { return; }
    const key = 'spicyDone:' + S.code;
    let seen = false; try { seen = sessionStorage.getItem(key) === '1'; sessionStorage.setItem(key, '1'); } catch (e) {}
    last = d.spicy; addRedo();
    setTimeout(() => playWheel(d.spicy, seen), seen ? 300 : 1400);
  });
})();
