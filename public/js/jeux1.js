'use strict';
/* Icefield : voir glace.js · Chicken Road : voir poulet.js */
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- Just mixed : 3 gobelets, 2 billes ---------- */
const NS = 'http://www.w3.org/2000/svg', JM_X = [150, 300, 450], JM_Y = 232;
const tween = (ms, fn) => new Promise(res => { const t0 = performance.now(); (function f(now) { const k = Math.min(1, (now - t0) / ms); fn(k); k < 1 ? requestAnimationFrame(f) : res(); })(t0); });
const say = t => { $('jmStatus').textContent = t; };
const inner = id => S.jmCups[id].querySelector('.cup-in');
const setCup = (id, x, y, s = 1) => S.jmCups[id].setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})`);
const ball = i => $('jmB' + i);

function buildJm() {
  $('jmBalls').innerHTML = [0, 1, 2].map(i => `<circle id="jmB${i}" cx="${JM_X[i]}" cy="${JM_Y - 12}" r="13" fill="url(#jmBall)" opacity="0"/>`).join('');
  $('jmCups').innerHTML = [0, 1, 2].map(i => `<g class="cup" id="jmC${i}"><ellipse cx="0" cy="4" rx="42" ry="9" fill="rgba(0,0,0,.38)"/><g class="cup-in">
    <path d="M-37 0L-28 -88Q0 -98 28 -88L37 0Z" fill="url(#jmCup)"/><ellipse cx="0" cy="-90" rx="28" ry="7" fill="#fb7185"/>
    <path d="M-37 0Q0 9 37 0L36 -11Q0 -2 -36 -11Z" fill="url(#jmRim)"/><path d="M-20 -14L-14 -82" stroke="rgba(255,255,255,.45)" stroke-width="6" stroke-linecap="round"/></g></g>`).join('');
  S.jmCups = [0, 1, 2].map(i => $('jmC' + i)); S.jmAt = [0, 1, 2];
  S.jmCups.forEach((g, i) => { setCup(i, JM_X[i], JM_Y); g.onclick = () => jmPick(i); });
}

async function jmSwap(i, j, ms) { // deux gobelets échangent leur place en passant l'un devant l'autre
  const A = S.jmAt[i], B = S.jmAt[j], arc = 26 + Math.abs(i - j) * 12;
  S.jmCups[A].parentNode.appendChild(S.jmCups[A]); sound('slide');
  await tween(ms, k => {
    const e = k * k * (3 - 2 * k), s = Math.sin(Math.PI * e);
    setCup(A, JM_X[i] + (JM_X[j] - JM_X[i]) * e, JM_Y - arc * s, 1 + .1 * s);
    setCup(B, JM_X[j] + (JM_X[i] - JM_X[j]) * e, JM_Y + arc * .45 * s, 1 - .07 * s);
  });
  S.jmAt[i] = B; S.jmAt[j] = A;
}

async function jmRound() {
  S.jmPhase = 'anim'; $('jmSvg').classList.remove('pick'); show('jmStartBtn', false);
  buildJm(); say('Les billes se glissent sous les gobelets...');
  const e0 = Math.floor(Math.random() * 3);
  [0, 1, 2].forEach(i => inner(i).classList.add('lift')); sound('lift'); await wait(650);
  for (const i of [0, 1, 2].filter(x => x !== e0)) {            // 2 billes tombent, 1 emplacement reste vide
    ball(i).setAttribute('opacity', 1); sound('pop');
    await tween(420, k => ball(i).setAttribute('cy', JM_Y - 12 - 150 * (1 - (k < .7 ? (k / .7) ** 2 : 1 - .16 * Math.sin((k - .7) / .3 * Math.PI)))));
    await wait(120);
  }
  await wait(350); [0, 1, 2].forEach(i => inner(i).classList.remove('lift')); sound('tap'); await wait(650);
  [0, 1, 2].forEach(i => ball(i).setAttribute('opacity', 0));
  say('Ça mélange...');
  const n = 14;
  for (let s = 0; s < n; s++) {                                   // le mélange accélère
    const i = Math.floor(Math.random() * 3), j = (i + 1 + Math.floor(Math.random() * 2)) % 3;
    await jmSwap(i, j, 380 - 190 * s / (n - 1));
  }
  say('Choisis un gobelet !'); S.jmPhase = 'pick'; $('jmSvg').classList.add('pick');
}

function jmPick(id) {
  if (S.jmPhase !== 'pick') return;
  S.jmPhase = 'wait'; S.jmPick = id; $('jmSvg').classList.remove('pick');
  socket.emit('jm-pick', { roomCode: S.code, cup: S.jmAt.indexOf(id) });
  setTimeout(() => { if (S.jmPhase === 'wait') { S.jmPhase = 'idle'; show('jmStartBtn'); } }, 5000);
}

function confetti() {
  for (let i = 0; i < 24; i++) {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', 300 + (Math.random() - .5) * 80); c.setAttribute('cy', 140); c.setAttribute('r', 2 + Math.random() * 3);
    c.setAttribute('fill', ['#ffd45c', '#ff4d5e', '#5cc8ff', '#4ade80'][i % 4]); $('jmFx').appendChild(c);
    c.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${(Math.random() - .5) * 440}px,${-70 + Math.random() * 220}px)`, opacity: 0 }],
              { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => c.remove();
  }
}

socket.on('jm-started', jmRound);
socket.on('jm-result', async d => {
  if (S.jmPhase !== 'wait') return;
  S.jmPhase = 'reveal';
  [0, 1, 2].forEach(i => { if (i !== d.empty) ball(i).setAttribute('opacity', 1); });
  inner(S.jmPick).classList.add('lift'); sound('lift'); await wait(800);
  [0, 1, 2].filter(c => c !== S.jmPick).forEach(c => inner(c).classList.add('lift'));
  const t = $('jmToast'); t.textContent = d.message; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2400);
  if (d.win) { sound('win'); confetti(); } else sound('miss');
  say(d.win ? 'Bien joué ! Rejoue pour enchaîner.' : 'Dommage... retente ta chance !');
  await wait(1200); S.jmPhase = 'idle'; show('jmStartBtn');
});
function startJm() {
  if (S.jmPhase !== 'idle') return;
  const amount = parseInt($('jmBetAmount').value);
  if (!amount || amount <= 0) return (typeof czToast === 'function' ? czToast : alert)('Entre une mise valide !');
  sound('bet'); S.jmPhase = 'starting'; socket.emit('jm-start', { roomCode: S.code, amount });
}

/* ============================================================
   MINES 💣 — grille 5×5, 1 à 24 mines. Le serveur place les mines (graine HMAC, vérifiable) et ne les révèle qu'à la fin.
   Multiplicateur après k cases sûres = 0,985 / P(k sûres d'affilée) — même formule que server.js.
   ============================================================ */
const mnMult = (m, k) => { let x = .985; for (let i = 0; i < k; i++) x *= (25 - i) / (25 - m - i); return Math.round(x * 100) / 100; };
const mnFmt = x => 'x' + (x >= 1000 ? Math.round(x).toLocaleString('fr-FR') : x.toFixed(2));
function mnMinesVal() { return Math.max(1, Math.min(24, parseInt($('mnMines').value) || 1)); }
function mnPaint() {
  if (!$('mnGrid').children.length) return;
  const st = S.mnState, active = !!(st && st.active), end = S.mnEnd;
  const picks = new Set(active ? st.picks : end ? end.picks : (st ? st.picks : []));
  const mines = !active && end ? end.mines : [];
  [...$('mnGrid').children].forEach((c, i) => {
    const isMine = mines.includes(i), hit = end && end.hit === i;
    c.className = 'mn-cell' + (picks.has(i) ? ' safe' : '') + (isMine ? ' mine' : '') + (hit ? ' hit' : '') + (active && !picks.has(i) ? (S.mnWait ? ' wait' : ' live') : '');
    c.textContent = picks.has(i) ? '💎' : hit ? '💥' : isMine ? '💣' : '';
  });
  const m = active ? st.mines : (st && !active && st.mines ? st.mines : mnMinesVal()), k = picks.size;
  const cur = active || (end && end.hit < 0) ? (k ? mnMult(m, k) : 1) : (k && !end ? mnMult(m, k) : 1);
  const left = 25 - m - k;
  $('mnMult').textContent = mnFmt(active && k ? mnMult(m, k) : 1);
  $('mnGain').textContent = active && k ? Math.floor(st.bet * mnMult(m, k)) + ' 🪙' : '0 🪙';
  $('mnNext').textContent = active && left > 0 ? mnFmt(mnMult(m, k + 1)) : '—';
  show('mnStartBtn', !active); show('mnCashBtn', active && k > 0);
  $('mnMines').disabled = $('mnBetAmount').disabled = $('mnMinus').disabled = $('mnPlus').disabled = active;
  $('mnMineQuick').querySelectorAll('button').forEach(q => { q.classList.toggle('on', +q.dataset.m === m); q.disabled = active; }); // raccourci actif en surbrillance (affichage)
  if (active && k > 0) $('mnCashBtn').textContent = 'ENCAISSER ' + Math.floor(st.bet * mnMult(m, k)) + ' 🪙 (' + mnFmt(mnMult(m, k)) + ')';
}
function mnInit() {
  if (!S.mnInited) {
    S.mnInited = true;
    $('mnGrid').innerHTML = Array.from({ length: 25 }, (_, i) => `<button class="mn-cell" data-i="${i}"></button>`).join('');
    $('mnGrid').addEventListener('click', e => { const b = e.target.closest('.mn-cell'); if (b) mnPick(+b.dataset.i); });
    $('mnQuick').addEventListener('click', e => {
      const b = e.target.closest('button'), amt = $('mnBetAmount'); if (!b || amt.disabled) return;
      if (b.dataset.a) amt.value = b.dataset.a;
      else if (b.dataset.f === 'max') amt.value = S.balance;
      else amt.value = Math.max(1, Math.floor((parseFloat(amt.value) || 0) * b.dataset.f));
    });
    const setM = v => { $('mnMines').value = Math.max(1, Math.min(24, v)); mnPaint(); };
    $('mnMineQuick').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !$('mnMines').disabled) setM(+b.dataset.m); });
    $('mnMinus').onclick = () => setM(mnMinesVal() - 1); $('mnPlus').onclick = () => setM(mnMinesVal() + 1);
    $('mnMines').addEventListener('change', () => setM(mnMinesVal()));
  }
  mnPaint();
}
function mnStart() {
  const amount = parseInt($('mnBetAmount').value);
  if (!amount || amount <= 0) return (typeof czToast === 'function' ? czToast : alert)('Entre une mise valide !');
  if (S.mnWait) return; S.mnWait = true; sound('bet');
  setTimeout(() => { S.mnWait = false; mnPaint(); }, 2500);
  S.mnBet = amount; S.mnEnd = null; $('mnProof').textContent = '';
  socket.emit('mn-start', { roomCode: S.code, amount, mines: mnMinesVal() });
}
function mnPick(i) {
  const st = S.mnState; if (!st || !st.active || S.mnWait || st.picks.includes(i)) return;
  S.mnWait = true; mnPaint(); setTimeout(() => { if (S.mnWait) { S.mnWait = false; mnPaint(); } }, 2500);
  socket.emit('mn-pick', { roomCode: S.code, idx: i });
}
const mnCash = () => { const st = S.mnState; if (!S.mnWait && st && st.active && st.picks.length) { S.mnWait = true; socket.emit('mn-cashout', { roomCode: S.code }); } };
socket.on('mn-started', d => {
  S.mnWait = false; S.mnEnd = null;
  S.mnState = { active: true, bet: S.mnBet, mines: mnMinesVal(), picks: [] };
  $('mnProof').textContent = 'Hash SHA-256 de la graine : ' + d.hash;
  $('mnStatus').textContent = 'Dévoile une case sûre… ou encaisse dès que tu veux !'; mnPaint();
});
socket.on('mn-result', d => {
  S.mnWait = false; const st = S.mnState;
  if (d.seed) $('mnProof').textContent = `Graine révélée : ${d.seed} — SHA-256(graine) = hash ci-dessus ; mélange de Fisher-Yates avec HMAC-SHA256(graine, "mines:i"), les ${d.mines.length} premières cases du mélange sont les mines.`;
  if (d.safe === false) {
    if (st) { st.active = false; st.picks = d.picks; } S.mnEnd = { mines: d.mines, picks: d.picks, hit: d.idx };
    sound('mnboom'); $('mnStatus').textContent = d.message;
    $('mnGrid').classList.remove('shake'); void $('mnGrid').offsetWidth; $('mnGrid').classList.add('shake');
  } else if (d.cashout) {
    if (st) { st.active = false; st.picks = d.picks; } S.mnEnd = { mines: d.mines, picks: d.picks, hit: -1 };
    sound('win'); $('mnStatus').textContent = d.message;
  } else {
    if (st && !st.picks.includes(d.idx)) st.picks.push(d.idx);
    sound('mngem'); $('mnStatus').textContent = `💎 Sûr ! ${mnFmt(d.multiplier)} — continue ou encaisse.`;
  }
  mnPaint();
});


