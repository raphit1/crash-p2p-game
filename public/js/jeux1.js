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
