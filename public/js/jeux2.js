'use strict';
/* ============================================================
   DÉS · HI-LO · PILE OU FACE (résultats calculés par le serveur, équitables prouvables)
   ============================================================ */
const xf = v => 'x' + (v >= 1000 ? Math.round(v).toLocaleString('fr-FR') : (+v).toFixed(2));
function quickBinder(boxId, inputId, after) {
  $(boxId).addEventListener('click', e => {
    const b = e.target.closest('button'), amt = $(inputId); if (!b || amt.disabled) return;
    if (b.dataset.a) amt.value = b.dataset.a;
    else if (b.dataset.f === 'max') amt.value = Math.max(1, Math.floor(S.balance));
    else amt.value = Math.max(1, Math.floor((parseFloat(amt.value) || 0) * b.dataset.f));
    if (after) after();
  });
}
const pfShow = (id, hash) => { $(id).textContent = 'Prochain hash (graine engagée) : ' + hash; };
const pfProofTxt = (g, pr) => `Graine révélée : ${pr.seed} (SHA-256 = ${pr.hash}) — résultat = HMAC-SHA256(graine, "${g}:${pr.n}") ÷ 2^52.`;
socket.on('pf-hash', d => { S.pfHash = d.hash; if (S.dcInited && $('dcProof') && !$('dcProof').textContent) pfShow('dcProof', d.hash); if (S.cfInited && !$('cfProof').textContent) pfShow('cfProof', d.hash); });

/* ---------- Dés ---------- */
function dcState() { const c = Math.max(0.01, Math.min(98, parseFloat($('dcChance').value) || 49.5)); return { chance: Math.round(c * 100) / 100, over: S.dcOver, amount: parseInt($('dcBet').value) || 0 }; }
function dcPaint() {
  const { chance, over, amount } = dcState(), mult = Math.round(0.985 / chance * 100 * 10000) / 10000;
  $('dcUnder').classList.toggle('on', !over); $('dcOver').classList.toggle('on', over);
  const z = $('dcZone'); z.style.left = over ? (100 - chance) + '%' : '0'; z.style.width = chance + '%';
  $('dcMult').textContent = xf(mult); $('dcGain').textContent = Math.floor(amount * mult).toLocaleString('fr-FR') + ' 🪙';
  $('dcCond').textContent = over ? '> ' + ((9999 - Math.round(chance * 100)) / 100).toFixed(2) : '< ' + chance.toFixed(2);
}
function dcInit() {
  if (!S.dcInited) {
    S.dcInited = true; S.dcOver = false;
    $('dcUnder').onclick = () => { S.dcOver = false; dcPaint(); }; $('dcOver').onclick = () => { S.dcOver = true; dcPaint(); };
    $('dcChance').addEventListener('input', () => { $('dcSlider').value = $('dcChance').value; dcPaint(); });
    $('dcSlider').addEventListener('input', () => { $('dcChance').value = $('dcSlider').value; dcPaint(); });
    $('dcBet').addEventListener('input', dcPaint); quickBinder('dcQuick', 'dcBet', dcPaint);
  }
  dcPaint(); socket.emit('pf-hash', { roomCode: S.code });
}
function dcRoll() {
  const st = dcState(); if (!st.amount || st.amount <= 0) return (typeof czToast === 'function' ? czToast : alert)('Entre une mise valide !');
  sound('dice'); socket.emit('dc-roll', { roomCode: S.code, amount: st.amount, chance: st.chance, over: st.over });
}
socket.on('dc-result', d => {
  $('dcMark').style.left = d.roll + '%';
  const n = $('dcNum'); n.textContent = d.roll.toFixed(2); n.className = 'dc-num ' + (d.win ? 'win' : 'lose');
  sound(d.win ? 'win' : 'dclose');
  $('dcStatus').textContent = d.win ? `🎉 Gagné ! +${d.net.toLocaleString('fr-FR')} 🪙 (${xf(d.mult)})` : `Perdu : ${d.roll.toFixed(2)} ${d.over ? 'n’est pas > ' : 'n’est pas < '}${d.target.toFixed(2)}`;
  S.dcHist = S.dcHist || []; S.dcHist.unshift({ cls: d.win ? 'cr-win' : 'cr-lose', txt: d.roll.toFixed(2) }); S.dcHist.length = Math.min(S.dcHist.length, 30);
  setH($('dcHist'), S.dcHist.map(h => `<div class="history-pill ${h.cls}">${h.txt}</div>`).join(''));
  $('dcProof').textContent = pfProofTxt('dice', d.proof) + ' Prochain hash : ' + d.nextHash;
});

/* ---------- Pile ou Face : la pièce et sa physique sont dans piece3d.js ---------- */
const CF = { mise: null, piece: null, vol: false, solde: null, res: null, t: 0 };
function cfPaint() { const a = CF.mise ? CF.mise.valeur() : 0; $('cfGain').textContent = Math.floor(a * 1.97).toLocaleString('fr-FR'); [['cfPile', 0], ['cfFace', 1]].forEach(([i, c]) => $(i).setAttribute('aria-pressed', S.cfSide === c)); }
function cfInit() {
  if (!S.cfInited) {
    S.cfInited = true; S.cfSide = 0; S.cfStreak = 0; CF.mise = Kit.mise($('cfMise'), { id: 'cfBet', defaut: 50, onChange: cfPaint });
    [['cfPile', 0], ['cfFace', 1]].forEach(([i, c]) => { $(i).onclick = () => { if (CF.vol) return; S.cfSide = c; cfPaint(); }; });
    const suite = window.soldeVers; if (suite) window.soldeVers = v => { if (CF.vol) CF.solde = v; else suite(v); }; // le solde ne bouge à l'écran qu'une fois la pièce retombée
    Bus.sur('leger', () => { if (S.view === 'cf') cfInit(); });
    Bus.sur('vue', v => { if (v === 'cf') return; if (CF.piece) CF.piece.stop(); clearTimeout(CF.t); cfAtterrit(true); });
  }
  cfPaint(); socket.emit('pf-hash', { roomCode: S.code });
  const leger = document.documentElement.classList.contains('leger'); if (CF.piece && (leger || CF.piece.R.perdu)) { CF.piece.stop(); if (CF.piece.R.perdu) CF.piece = null; }
  if (leger) return $('cfScene').classList.remove('vif');
  if (!CF.piece) { CF.piece = Piece3D.monte($('cfCanvas'), { pret: () => $('cfScene').classList.add('vif'), impact: cfAtterrit }); if (CF.piece) CF.piece.charge.catch(() => { CF.piece = null; }); }
  if (CF.piece) CF.piece.go(); $('cfScene').classList.toggle('vif', !!(CF.piece && CF.piece.pret));
}
function cfFlip() {
  if (CF.vol) return; const a = CF.mise.valeur(); if (!a) return czToast('Entre une mise valide.'); if (a > S.balance) return czToast('Solde insuffisant.');
  CF.vol = true; CF.res = null; CF.solde = null; $('cfFlipBtn').disabled = true; $('cfStatus').className = 'cf-dit'; $('cfStatus').textContent = ''; Sons.joue('piece_lancee', { vitesse: .92 });
  if (CF.piece && CF.piece.pret && !document.documentElement.classList.contains('leger')) CF.piece.lance(); else { CF.plat = true; $('cfScene').classList.remove('vif'); }
  socket.emit('cf-flip', { roomCode: S.code, amount: a, side: S.cfSide }); clearTimeout(CF.t); CF.t = setTimeout(() => { if (!CF.res) { if (CF.piece) CF.piece.resultat(0); cfAtterrit(true); } }, 6000); // coupure réseau : on ne reste jamais bloqué
}
socket.on('error-message', () => { if (CF.vol && !CF.res && S.view === 'cf') { if (CF.piece) CF.piece.pose(0); cfAtterrit(true); } });
socket.on('cf-result', d => {
  CF.res = d; if (CF.plat) { const p = $('cfPlat').firstElementChild, de = CF.tour || 0, x = (CF.tour = de + 4 + ((de + 4) % 2 === d.coin ? 0 : 1)); p.style.transform = `rotateX(${x * 180}deg)`; setTimeout(cfAtterrit, Kit.calme() ? 60 : 1050); } else if (CF.piece) CF.piece.resultat(d.coin);
});
function cfAtterrit(muet) { // la pièce touche le marbre
  if (!CF.vol) return; const d = CF.res; CF.vol = CF.plat = false; clearTimeout(CF.t); $('cfFlipBtn').disabled = false; if (CF.solde !== null) { const v = CF.solde; CF.solde = null; if (window.soldeVers) soldeVers(v); }
  if (!d) return; const n = d.coin === 1 ? 'Face' : 'Pile', st = $('cfStatus');
  S.cfStreak = d.win ? S.cfStreak + 1 : 0; $('cfStreak').textContent = S.cfStreak; S.cfHist = S.cfHist || []; S.cfHist.unshift({ c: d.coin, g: d.win }); S.cfHist.length = Math.min(S.cfHist.length, 30);
  setH($('cfHist'), S.cfHist.map(h => `<i class="${h.g ? 'oui' : 'non'}" title="${h.c ? 'Face' : 'Pile'}, ${h.g ? 'gagné' : 'perdu'}">${h.c ? 'F' : 'P'}</i>`).join('')); $('cfProof').textContent = pfProofTxt('coin', d.proof) + ' Prochaine empreinte : ' + d.nextHash;
  st.className = 'cf-dit vu ' + (d.win ? 'oui' : 'non'); st.innerHTML = `<strong>${n}</strong><span>${d.win ? '+' + d.net.toLocaleString('fr-FR') + Kit.icone('jeton') : 'Perdu ' + Math.abs(d.net).toLocaleString('fr-FR')}</span>`;
  if (muet === true) return; Sons.joue('piece_tombe'); if (d.win) { Sons.joue('gain_petit', { delai: .22 }); if (d.net >= 100 || S.cfStreak >= 3) Kit.pieces($('cfScene'), null, Math.min(18, 5 + S.cfStreak * 2)); } else Sons.joue('perte', { delai: .25, v: .8 });
}

/* ---------- Hi-Lo ---------- */
const HL_R = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], HL_S = ['♠', '♥', '♦', '♣'];
const hlRed = c => c.s === 1 || c.s === 2;
const hlCardHtml = c => `<div class="pcard${hlRed(c) ? ' red' : ''}"><div class="c1">${HL_R[c.r]}<i>${HL_S[c.s]}</i></div><div class="big">${HL_S[c.s]}</div><div class="c2">${HL_R[c.r]}<i>${HL_S[c.s]}</i></div></div>`;
function hlPaint() {
  const st = S.hlState, active = !!(st && st.active);
  $('hlBet').disabled = active; $('hlStartBtn').classList.toggle('hidden', active);
  $('hlBtns').style.display = active ? 'grid' : 'none'; $('hlSkip').style.display = active ? 'block' : 'none';
  $('hlCashBtn').classList.toggle('hidden', !(active && st.steps > 0));
  if (active) {
    $('hlMult').textContent = st.steps ? xf(st.mult) : '—'; $('hlSteps').textContent = st.steps;
    $('hlGain').textContent = st.steps ? Math.floor(st.bet * st.mult).toLocaleString('fr-FR') + ' 🪙' : '0 🪙';
    $('hlHi').disabled = !(st.nextHi); $('hlLo').disabled = !(st.nextLo);
    $('hlHiS').textContent = st.nextHi ? `${xf(st.nextHi)} · ${Math.round(st.pHi * 100)} %` : 'impossible';
    $('hlLoS').textContent = st.nextLo ? `${xf(st.nextLo)} · ${Math.round(st.pLo * 100)} %` : 'impossible';
    if (st.steps) $('hlCashBtn').textContent = 'ENCAISSER ' + Math.floor(st.bet * st.mult).toLocaleString('fr-FR') + ' 🪙 (' + xf(st.mult) + ')';
  }
}
function hlInit() {
  if (!S.hlInited) {
    S.hlInited = true; S.hlTrail = [];
    quickBinder('hlQuick', 'hlBet');
    $('hlHi').onclick = () => hlGuess('hi'); $('hlLo').onclick = () => hlGuess('lo');
    $('hlSkip').onclick = () => { if (S.hlState && S.hlState.active && !S.hlWait) { sound('card'); socket.emit('hl-skip', { roomCode: S.code }); } };
  }
  hlPaint();
  const me = S.me; if (me && me.hl && me.hl.active && !(S.hlState && S.hlState.active)) socket.emit('hl-state', { roomCode: S.code });
}
function hlStart() {
  const a = parseInt($('hlBet').value); if (!a || a <= 0) return (typeof czToast === 'function' ? czToast : alert)('Entre une mise valide !');
  if (S.hlWait) return; S.hlWait = true; setTimeout(() => { S.hlWait = false; }, 1500); sound('bet'); S.hlBet = a; $('hlProof').textContent = '';
  socket.emit('hl-start', { roomCode: S.code, amount: a });
}
function hlGuess(dir) { const st = S.hlState; if (!st || !st.active || S.hlWait) return; S.hlWait = true; setTimeout(() => { S.hlWait = false; }, 1500); socket.emit('hl-guess', { roomCode: S.code, dir }); }
const hlCash = () => { const st = S.hlState; if (st && st.active && st.steps && !S.hlWait) { S.hlWait = true; socket.emit('hl-cashout', { roomCode: S.code }); } };
function hlShowCard(c) { $('hlTable').innerHTML = hlCardHtml(c); }
function hlTrailAdd(c) { S.hlTrail.push(c); if (S.hlTrail.length > 10) S.hlTrail.shift(); setH($('hlTrail'), S.hlTrail.map(x => `<span class="hl-mini${hlRed(x) ? ' red' : ''}">${HL_R[x.r]}${HL_S[x.s]}</span>`).join('')); }
socket.on('hl-started', d => {
  S.hlWait = false; if (!d.resume) S.hlTrail = [];
  S.hlState = { active: true, bet: d.bet || S.hlBet, steps: d.steps, mult: d.mult, nextHi: d.nextHi, nextLo: d.nextLo, pHi: d.pHi, pLo: d.pLo, card: d.card };
  $('hlProof').textContent = 'Hash SHA-256 de la graine : ' + d.hash; hlShowCard(d.card); hlTrailAdd(d.card);
  $('hlStatus').textContent = 'Plus haut ou plus bas ? Tu peux aussi passer la carte gratuitement.'; hlPaint();
});
socket.on('hl-result', d => {
  S.hlWait = false; const st = S.hlState; if (!st) return;
  if (d.seed) $('hlProof').textContent = `Graine révélée : ${d.seed} — carte n = rang ⌊HMAC-SHA256(graine, "hilo:n") × 13⌋ (0 = As … 12 = Roi).`;
  if (d.skip) { sound('card'); Object.assign(st, { card: d.card, nextHi: d.nextHi, nextLo: d.nextLo, pHi: d.pHi, pLo: d.pLo }); hlShowCard(d.card); hlTrailAdd(d.card); hlPaint(); return; }
  if (d.cashout) { st.active = false; sound('win'); hlShowCard(d.card); $('hlStatus').textContent = d.message; hlPaint(); return; }
  if (!d.win) { st.active = false; sound('mnboom'); hlShowCard(d.card); hlTrailAdd(d.card); $('hlStatus').textContent = d.message; hlPaint(); return; }
  sound('mngem'); Object.assign(st, { steps: d.steps, mult: d.mult, nextHi: d.nextHi, nextLo: d.nextLo, pHi: d.pHi, pLo: d.pLo, card: d.card });
  hlShowCard(d.card); hlTrailAdd(d.card); $('hlStatus').textContent = `✅ Bien vu ! ${xf(d.mult)} — continue ou encaisse.`; hlPaint();
});

/* ============================================================
   PANNEAU ADMIN SECRET — tout est vérifié côté serveur ; sans le bon code, ce panneau ne reçoit jamais aucune donnée.
   ============================================================ */
function admToggle() { const p = $('admPanel'); const open = p.style.display !== 'block'; p.style.display = open ? 'block' : 'none'; if (open) { if (S.isAdmin) admRefresh(); else $('admCode').focus(); } }
function admUnlock() { socket.emit('admin-unlock', { code: $('admCode').value }); $('admCode').value = ''; }
function admRefresh() { if (S.isAdmin && $('admPanel').style.display === 'block') socket.emit('admin-list', { roomCode: S.code }); }
function admGive(name, amount) { amount = Math.round(Number(amount)); if (!Number.isFinite(amount) || !amount) return; socket.emit('admin-give', { roomCode: S.code, name, amount }); const i = document.querySelector(`#admPanel input[data-give="${CSS.escape(name)}"]`); if (i) { i.value = ''; i.placeholder = (amount > 0 ? '+' : '') + amount + ' ✓'; setTimeout(() => { i.placeholder = 'jetons 🪙'; }, 1500); } }
function admSet(name, pct) { socket.emit('admin-set', { roomCode: S.code, name, pct }); }
socket.on('admin-state', d => {
  S.isAdmin = !!d.ok; if (d.ok) { $('whoami').innerHTML = nm(S.myName || ''); $('admGear').classList.add('adm-on'); if (S.code) $('admGear').style.display = 'block'; }
  $('admLock').style.display = d.ok ? 'none' : 'block'; $('admBody').style.display = d.ok ? 'block' : 'none';
  $('admErr').textContent = d.ok ? '' : d.locked ? 'Trop d\'essais, attends 1 min.' : 'Code incorrect.';
  if (d.ok) admRefresh();
});
// Rendu "clé par joueur" : on ne reconstruit jamais une ligne qu'on est en train d'éditer (c'était le bug qui effaçait ce que tu tapais)
socket.on('admin-players', list => {
  const body = $('admBody');
  if (!body.querySelector('#admHead')) body.innerHTML = '<div id="admHead" style="margin-bottom:6px;color:#a78bfa;font-size:13px">🎭 % du bénéfice touché à chaque victoire (100 = normal, sans limite). Tape un nombre puis OK ou Entrée. Ligne « jetons » : ajoute des jetons en silence (négatif = retire).</div><div id="admAll"></div><div id="admRows"></div>';
  const btns = n => `<button class="adm-q" data-act="set" data-n="${esc(n)}" data-v="0">0</button><button class="adm-q" data-act="set" data-n="${esc(n)}" data-v="100">100</button><button class="adm-q" data-act="div" data-n="${esc(n)}">÷2</button><button class="adm-q dbl" data-act="mul" data-n="${esc(n)}">×2</button>`;
  const card = (n, label) => `<div class="adm-card" data-card="${esc(n)}"><div class="adm-head"><b>${label}</b><small class="adm-info"></small></div><div class="adm-ctl"><input type="number" min="0" step="any" inputmode="decimal" data-name="${esc(n)}" placeholder="%"><button class="adm-q ok" data-act="ok" data-n="${esc(n)}">OK</button>${btns(n)}</div><div class="adm-ctl" style="margin-top:8px"><input type="number" step="1" inputmode="numeric" data-give="${esc(n)}" placeholder="jetons 🪙"><button class="adm-q ok" data-act="give" data-n="${esc(n)}">OK</button>${[100, 500, 1000, 5000, 10000].map(v => `<button class="adm-q" data-act="fill" data-n="${esc(n)}" data-v="${v}">${v >= 1000 ? v / 1000 + 'k' : v}</button>`).join('')}</div></div>`;
  if (!$('admAll').firstChild) $('admAll').innerHTML = card('*', 'Tout le monde');
  const rows = $('admRows'), seen = new Set();
  list.forEach(p => {
    seen.add(p.name);
    let c = [...rows.children].find(x => x.dataset.card === p.name);
    if (!c) { rows.insertAdjacentHTML('beforeend', card(p.name, esc(p.name))); c = rows.lastElementChild; }
    c.dataset.pct = p.pct;
    c.querySelector('.adm-info').textContent = `${p.balance} 🪙 · ${p.profit >= 0 ? '+' : ''}${p.profit} · ${p.games} parties · actuel ${p.pct}%`;
    const inp = c.querySelector('input');
    if (document.activeElement !== inp && !inp.dataset.dirty) inp.value = p.pct; // jamais écrasé pendant que tu tapes
  });
  [...rows.children].forEach(c => { if (!seen.has(c.dataset.card)) c.remove(); });
});
const admApply = (n, v) => { v = Number(v); if (!Number.isFinite(v) || v < 0) return; admSet(n, v); const i = document.querySelector(`#admPanel input[data-name="${CSS.escape(n)}"]`); if (i) { i.dataset.dirty = ''; if (n !== '*') i.value = v; } };
$('admPanel').addEventListener('input', e => { const i = e.target.closest('input[data-name]'); if (i) i.dataset.dirty = '1'; });
$('admPanel').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const i = e.target.closest('input[data-name]'), g = e.target.closest('input[data-give]'); if (i) admApply(i.dataset.name, i.value); else if (g) admGive(g.dataset.give, g.value); });
$('admPanel').addEventListener('click', e => {
  const b = e.target.closest('.adm-q'); if (!b) return;
  const n = b.dataset.n, card = b.closest('.adm-card'), inp = card.querySelector('input[data-name]'), gv = card.querySelector('input[data-give]');
  if (b.dataset.act === 'give') return admGive(n, gv.value);
  if (b.dataset.act === 'fill') { gv.value = (parseFloat(gv.value) || 0) + +b.dataset.v; return gv.focus(); }
  const cur = n === '*' ? (parseFloat(inp.value) || 100) : (parseFloat(inp.value) || +card.dataset.pct || 0);
  if (b.dataset.act === 'ok') admApply(n, inp.value);
  else if (b.dataset.act === 'set') { inp.value = b.dataset.v; admApply(n, b.dataset.v); }
  else if (b.dataset.act === 'mul') { const v = Math.round((cur === 0 ? 100 : cur) * 2 * 100) / 100; inp.value = v; admApply(n, v); }
  else if (b.dataset.act === 'div') { const v = Math.round(cur / 2 * 100) / 100; inp.value = v; admApply(n, v); }
});
setInterval(admRefresh, 2500);

/* ============================================================
   PLINKO (solo) — 8 à 16 rangées, 4 risques, 1 à 100 billes par lancer.
   Le serveur tire la case de chaque bille (graine engagée d'avance, vérifiable) ; le plateau, la chute et les commandes
   viennent de plinko-moteur.js (partagé avec Plinko en direct). Tables : /plinko-tables.js, RTP exact 98,5 %.
   ============================================================ */
let pkP = null, pkCmd = null, pkSuite = null; const pkHist = [], pkVol = new Map(); let pkId = 0;
function pkInit() {
  if (!pkCmd) {
    pkCmd = Plinko.commandes($('pkCmd'), { id: 'pk', rangs: true, change: v => { if (pkP) pkP.regle({ rangs: v.rangs, risque: v.risque }); }, lance: v => { socket.emit('pk-start', { roomCode: S.code, amount: v.mise, rows: v.rangs, risk: v.risque, balls: v.billes }); if (pkP) pkP.lueur(); } });
    const fermer = () => { if (!pkP) return; pkP.solde(); pkP.detruit(); pkP = null; pkCmd.ferme(); }; // on quitte l'écran : les billes en l'air sont comptées d'un coup
    Bus.sur('vue', id => { if (id !== 'pk') fermer(); }); Bus.sur('room', () => { if (S.view === 'pk') pkCmd.actualise(); else fermer(); });
    socket.on('connect', () => setTimeout(() => { if (S.view === 'pk') socket.emit('pk-ouvre', { roomCode: S.code }); }, 700));
  }
  if (!pkP) { pkP = Plinko.cree($('pkBoite'), { theme: 'pk', rangs: pkCmd.v.rangs, risque: pkCmd.v.risque, halo: false, arrive: pkArrive }); pkP.marche(true); }
  pkCmd.actualise(); pkEntete(); socket.emit('pk-ouvre', { roomCode: S.code });
}
function pkArrive(b) { // une bille est dans sa case
  const l = b.lot; if (!pkSuite || pkSuite.id !== l.id) pkSuite = { id: l.id, g: 0, n: 0, m: 0 }; pkSuite.g += l.gains[b.i]; pkSuite.n++; pkSuite.m = l.mise * pkSuite.n; pkSuite.tot = l.cases.length;
  pkHist.unshift(b.m); if (pkHist.length > 40) pkHist.length = 40; pkEntete(true);
}
function pkEntete(neuf) {
  const rgb = m => Plinko.teinte(Math.max(.12, Plinko.chaleur(m))).map(v => Math.round(v * 255)).join(' ');
  $('pkHist').innerHTML = pkHist.length ? pkHist.slice(0, 18).map((m, i) => `<span class="pl-pastille${neuf && !i ? ' neuf' : ''}" style="--t:${rgb(m)}">×${Plinko.texte(m)}</span>`).join('') : '<span class="pk-vide">Plus la case est proche du bord, plus elle rapporte.</span>';
  const s = pkSuite, d = $('pkStatus'); d.classList.toggle('la', !!s); if (s) { const n = s.g - s.m; d.innerHTML = `<small>${s.tot > 1 ? `${s.n} sur ${s.tot}` : 'Ta bille'}</small><b class="${n > 0 ? 'plus' : n < 0 ? 'moins' : ''}">${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('fr-FR')}</b>`; }
}
socket.on('pk-hash', d => { $('pkEmpreinte').textContent = d.hash; });
socket.on('pk-started', d => {
  $('pkEmpreinte').textContent = d.suivant;
  const l = { id: ++pkId, t0: Date.now() + 30, pas: d.pas, duree: d.duree, cases: d.slots, mults: d.mults, gains: d.wins, mise: d.unit, c: 8, moi: true, rangs: d.rows, risque: d.risk }; if (pkP) pkP.lache(l);
});
socket.on('pk-result', d => { // dernière bille d'un lancer arrivée : la graine est révélée
  $('pkProof').innerHTML = `Graine de ton dernier lancer : <code>${esc(d.seed)}</code><br>Son empreinte SHA-256 est celle qui était affichée avant le lancer. Bille j, rangée i : on prend le chiffre hexa n° i de HMAC-SHA256(graine, « plinko:j ») ; impair = droite, pair = gauche. Case = nombre de « droite ». Cases : ${d.slots.join(', ')}.`;
});

