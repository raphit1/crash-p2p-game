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

/* ---------- Pile ou Face ---------- */
function cfPaint() { const a = parseInt($('cfBet').value) || 0; $('cfGain').textContent = Math.floor(a * 1.97).toLocaleString('fr-FR') + ' 🪙'; $('cfPile').classList.toggle('on', S.cfSide === 0); $('cfFace').classList.toggle('on', S.cfSide === 1); }
function cfInit() {
  if (!S.cfInited) {
    S.cfInited = true; S.cfSide = 0; S.cfAngle = 0; S.cfStreak = 0;
    $('cfPile').onclick = () => { S.cfSide = 0; cfPaint(); }; $('cfFace').onclick = () => { S.cfSide = 1; cfPaint(); };
    $('cfBet').addEventListener('input', cfPaint); quickBinder('cfQuick', 'cfBet', cfPaint);
  }
  cfPaint(); socket.emit('pf-hash', { roomCode: S.code });
}
function cfFlip() {
  const a = parseInt($('cfBet').value); if (!a || a <= 0) return (typeof czToast === 'function' ? czToast : alert)('Entre une mise valide !');
  sound('coin'); socket.emit('cf-flip', { roomCode: S.code, amount: a, side: S.cfSide });
}
socket.on('cf-result', d => {
  const cur = ((S.cfAngle % 360) + 360) % 360, target = d.coin === 1 ? 180 : 0;
  S.cfAngle += 360 * 4 + ((target - cur) + 360) % 360; // tours supplémentaires, toujours dans le même sens
  $('cfCoin').style.transform = `rotateY(${S.cfAngle}deg)`;
  setTimeout(() => {
    sound(d.win ? 'win' : 'dclose');
    S.cfStreak = d.win ? S.cfStreak + 1 : 0; $('cfStreak').textContent = S.cfStreak;
    $('cfStatus').textContent = d.win ? `🎉 ${d.coin === 1 ? 'Face' : 'Pile'} ! +${d.net.toLocaleString('fr-FR')} 🪙` : `${d.coin === 1 ? 'Face' : 'Pile'} : perdu.`;
    S.cfHist = S.cfHist || []; S.cfHist.unshift({ cls: d.win ? 'cr-win' : 'cr-lose', txt: d.coin === 1 ? '👑' : '€' }); S.cfHist.length = Math.min(S.cfHist.length, 30);
    setH($('cfHist'), S.cfHist.map(h => `<div class="history-pill ${h.cls}">${h.txt}</div>`).join(''));
    $('cfProof').textContent = pfProofTxt('coin', d.proof) + ' Prochain hash : ' + d.nextHash;
  }, 1000);
});

/* ---------- Hi-Lo : la salle des miroirs ----------
   Chaque carte flotte à la hauteur de sa valeur (As en bas, Roi en haut) au-dessus d'un sol d'obsidienne qui la reflète.
   La carte cachée attend à droite : on la lance vers le haut ou vers le bas (boutons, flèches du clavier, ou en la glissant au doigt).
   Le serveur (hl-start, hl-guess, hl-skip, hl-cashout) décide de tout ; ici on ne fait que montrer. */
const HiLo = (() => {
  const HL_V = ['As', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Valet', 'Dame', 'Roi'], SOL = .80; // SOL : ligne du sol dans l'image (hall.py)
  const fx = v => '×' + Number(v).toLocaleString('fr-FR', v >= 1000 ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let el, scene, mise, L = [], cache = null, st = null, attend = false, W = 0, H = 0, C = 100, finT = 0, tire = null, sens = 0, solde = 0, preuve = '';
  const q = s => el.querySelector(s), calme = () => Kit.calme(), son = (n, o) => Sons.joue(n, o), plus = (f, ms) => setTimeout(() => { if (S.view === 'hl') f(); }, calme() ? Math.min(ms, 60) : ms);
  const gain = () => Math.floor(st.bet * st.mult), actif = () => !!(st && st.active);

  /* ----- géométrie ----- */
  function mesure() { W = scene.clientWidth; H = scene.clientHeight; if (!W) return; C = Math.max(88, Math.min(W * .262, H * .215, 146)); scene.style.setProperty('--c', C + 'px'); echelle(); L.forEach(pose); if (cache) pose(cache); }
  const haut = r => { const bas = H * SOL - C * .70 - 12, h = 62 + C * .74; return bas - (bas - h) * r / 12; };
  const ou = i => i > 0 ? { x: W * .565 + C * 1.13 * i, s: .92 } : i === 0 ? { x: W * .565, s: 1 } : (() => { let x = W * .565, s = 1; for (let k = 0; k > i; k--) { const a = Math.max(.46, s * .82); x -= C * (s + a) * .53; s = a; } return { x, s }; })();
  function pose(k) {
    const n = k === cache ? 1 : L.indexOf(k) - L.length + 1, p = ou(n), y = k.y !== undefined ? k.y : haut(k.r), t = k.t || 0, op = n < -7 ? 0 : 1; k.el.style.transform = `translate3d(${(p.x - C / 2).toFixed(1)}px,${(y - C * .7).toFixed(1)}px,0) scale(${p.s}) rotate(${t}deg)`; k.el.style.zIndex = 20 + n; k.el.style.opacity = op;
    const sol = H * SOL, h = sol - y - C * .7 * p.s; k.ref.style.transform = `translate3d(${(p.x - C / 2).toFixed(1)}px,${(2 * sol - y - C * .7).toFixed(1)}px,0) scale(${p.s},${-p.s}) rotate(${t}deg)`; k.ref.style.opacity = op * Math.max(0, .52 - Math.max(0, h) / (H * .42)); k.ref.style.zIndex = 20 + n;
  }
  function echelle() { const r = actif() && L.length ? L[L.length - 1].r : -1; q('.hl-echelle').innerHTML = HL_V.map((n, i) => `<i class="${i === r ? 'ici' : r >= 0 ? (i > r ? 'sur' : 'sous') : ''}" style="top:${haut(i).toFixed(1)}px">${i === 0 || i === 12 || i === r ? `<span>${n}</span>` : ''}</i>`).join(''); }

  /* ----- cartes ----- */
  function carte(c, ouverte) { const e = document.createElement('div'), r = document.createElement('div'); e.className = 'hl-c'; r.className = 'hl-c'; e.innerHTML = Kit.carte3d(c ? c.r : null, c ? c.s : null, { dos: 'nuit', ouverte }); r.innerHTML = c && ouverte ? Kit.carte(c.r, c.s) : Kit.dos('nuit'); q('.hl-rangee').append(e); q('.hl-reflets').append(r); return { el: e, ref: r, r: c ? c.r : null, c: c ? c.s : null }; }
  function tourne(k, c) { k.r = c.r; k.c = c.s; Kit.revele(k.el.firstChild, c.r, c.s); setTimeout(() => { k.ref.innerHTML = Kit.carte(c.r, c.s); }, 260); }
  function ote(k, ms = 500) { if (!k) return; k.el.classList.add('part'); k.ref.classList.add('part'); setTimeout(() => { k.el.remove(); k.ref.remove(); }, ms); }
  function range() { while (L.length > 9) ote(L.shift(), 0); L.forEach(pose); }
  function nouvelle() { // la carte cachée arrive à droite, à la hauteur de la carte actuelle
    ote(cache, 0); if (!actif()) { cache = null; return; } const r = L[L.length - 1].r; cache = carte(null, false); cache.y = haut(r); cache.el.classList.add('attend', 'nait'); cache.ref.classList.add('nait'); pose(cache); const c = cache; cache.el.offsetWidth; requestAnimationFrame(() => { c.el.classList.remove('nait'); c.ref.classList.remove('nait'); });
  }
  function vide() { L.forEach(k => ote(k)); L = []; ote(cache); cache = null; }
  // la carte lancée file du bon côté, se retourne et se pose à la hauteur de sa valeur ; puis toute la rangée glisse
  function arrive(c, suite) {
    const k = cache; cache = null; if (!k) { L.push(carte(c, true)); range(); return suite && suite(); }
    k.el.classList.remove('attend', 'tenue'); k.t = 0; tourne(k, c); son('carte_retourne', { v: .8 }); delete k.y; const n = 1; k.el.style.transitionDuration = k.ref.style.transitionDuration = ''; L.push(k); // position provisoire : à droite, à sa hauteur
    const p = ou(n), y = haut(c.r); k.el.style.transform = `translate3d(${p.x - C / 2}px,${y - C * .7}px,0) scale(1.04)`; const sol = H * SOL; k.ref.style.transform = `translate3d(${p.x - C / 2}px,${2 * sol - y - C * .7}px,0) scale(1.04,-1.04)`;
    plus(() => { son('carte_pose', { v: .5 }); if (suite) suite(k); }, 460); plus(range, 640);
  }

  /* ----- commandes ----- */
  function peint() {
    const a = actif(), c = $('hlCmd'); el.classList.toggle('a-miser', !a); scene.classList.toggle('joue', a); mise.actif(!a);
    $('hlMult').textContent = fx(st ? st.mult && st.steps ? st.mult : 1 : 1); $('hlGain').textContent = a ? st.steps ? `${fmtN(gain())} si tu encaisses` : `Mise ${fmtN(st.bet)}` : 'Prêt à distribuer'; scene.querySelector('.hl-tete').classList.toggle('on', a);
    const b = (dir, t, i, m, p) => `<button type="button" class="hl-b ${dir}" data-dir="${dir}" data-son=""${m && !attend ? '' : ' disabled'}>${Kit.icone(i, 24)}<span>${t}<small>${m ? `${fx(m)} · ${Math.round(p * 100)} %` : 'Impossible'}</small></span></button>`;
    const h = a ? `<div class="hl-deux">${b('hi', 'Plus haut', 'haut', st.nextHi, st.pHi)}${b('lo', 'Plus bas', 'bas', st.nextLo, st.pLo)}</div><button type="button" class="tc-b large ${st.steps ? 'clair' : 'attente'}" data-act="encaisse" data-son=""${st.steps && !attend ? '' : ' disabled'}><span>${st.steps ? `Encaisser ${fmtN(gain())}` : 'Devine une fois pour pouvoir encaisser'}</span></button>`
      : `<button type="button" class="tc-b large clair" data-act="joue" data-son=""${attend ? ' disabled' : ''}><span>Distribuer<small>Mise ${fmtN(mise.valeur())}</small></span></button>`;
    if (c._h !== h) { c._h = h; c.innerHTML = h; } $('hlSkip').classList.toggle('on', a);
  }
  const dit = t => { const m = $('hlStatus'); if (m.textContent !== t) { m.textContent = t; m.classList.remove('neuf'); m.offsetWidth; m.classList.add('neuf'); } };
  function fin(etat, titre, montant) { const f = q('.hl-fin'); if (!etat) return f.classList.remove('on'); f.dataset.etat = etat; f.innerHTML = `<small>${titre}</small>${montant ? `<b>${montant}</b>` : ''}`; f.classList.add('on'); clearTimeout(finT); finT = setTimeout(() => f.classList.remove('on'), 2600); }
  function joue() { const a = mise.valeur(); if (!a) return czToast('Entre une mise valide.'); if (a > S.balance) { son('refus', { v: .6 }); return czToast('Pas assez de jetons.'); } if (attend || actif()) return; bloque(); son('jeton_pose', { v: .8 }); fin(); scene.classList.remove('noir'); S.hlBet = a; socket.emit('hl-start', { roomCode: S.code, amount: a }); }
  let garde = 0; function bloque() { attend = true; clearTimeout(garde); garde = setTimeout(() => { if (!attend) return; attend = false; if (cache) { delete cache.t; cache.y = haut(L[L.length - 1].r); pose(cache); } peint(); }, 4000); peint(); } const libre = () => { attend = false; clearTimeout(garde); };
  function lance(dir) {
    if (!actif() || attend || !(dir === 'hi' ? st.nextHi : st.nextLo)) return; bloque(); sens = dir === 'hi' ? -1 : 1; son('whoosh_leger', { v: .55, vitesse: dir === 'hi' ? 1.12 : .9 });
    if (cache) { cache.el.classList.remove('attend', 'tenue'); cache.y = Math.max(C * .6, Math.min(H * SOL - C * .6, haut(L[L.length - 1].r) + sens * H * .16)); cache.t = sens * -5; pose(cache); } socket.emit('hl-guess', { roomCode: S.code, dir });
  }
  function encaisse() { if (!actif() || !st.steps || attend) return; bloque(); socket.emit('hl-cashout', { roomCode: S.code }); }
  function passe() { if (!actif() || attend) return; bloque(); son('carte_glisse', { v: .7 }); socket.emit('hl-skip', { roomCode: S.code }); }
  // glisser la carte cachée au doigt
  function doigt(e) {
    const c = e.target.closest('.hl-c.attend'); if (!c || attend || !cache) return; e.preventDefault(); const y0 = e.clientY, base = haut(L[L.length - 1].r); tire = 0; c.classList.add('tenue'); try { c.setPointerCapture(e.pointerId); } catch (x) {}
    const va = m => { tire = m.clientY - y0; if (cache) { cache.y = base + tire; cache.t = tire * -.03; pose(cache); } }, fin_ = () => { c.removeEventListener('pointermove', va); c.removeEventListener('pointerup', fin_); c.removeEventListener('pointercancel', fin_); c.classList.remove('tenue'); if (!cache) return; const d = tire < 0 ? 'hi' : 'lo'; if (Math.abs(tire) > 34 && (d === 'hi' ? st.nextHi : st.nextLo)) lance(d); else { cache.y = base; cache.t = 0; pose(cache); } };
    c.addEventListener('pointermove', va); c.addEventListener('pointerup', fin_); c.addEventListener('pointercancel', fin_);
  }
  const maj = d => Object.assign(st, { nextHi: d.nextHi, nextLo: d.nextLo, pHi: d.pHi, pLo: d.pLo, card: d.card });
  const question = () => { const c = L[L.length - 1]; dit(c.r === 12 ? 'Un Roi : rien n\'est plus haut' : c.r === 0 ? 'Un As : rien n\'est plus bas' : 'Plus haute ou plus basse ?'); };
  function graine(s) { if (s) $('hlProof').innerHTML = `<p>Graine révélée :</p><code>${esc(s)}</code><p>Son empreinte, affichée avant la partie :</p><code>${esc(preuve)}</code><p>Carte n° n : valeur ⌊HMAC-SHA256(graine, « hilo:n ») × 13⌋, de 0 (As) à 12 (Roi).</p>`; }

  socket.on('hl-started', d => {
    libre(); if (!el) return; vide(); fin(); scene.classList.remove('noir'); st = { active: true, bet: d.bet || S.hlBet, steps: d.steps, mult: d.mult }; maj(d); preuve = d.hash; $('hlProof').innerHTML = `<p>Le tirage est déjà fixé. Voici l'empreinte SHA-256 de sa graine, qui sera révélée à la fin :</p><code>${esc(d.hash)}</code>`;
    const k = carte(d.card, false); k.y = -C; k.el.classList.add('nait'); L = [k]; pose(k); k.el.offsetWidth; requestAnimationFrame(() => { k.el.classList.remove('nait'); delete k.y; pose(k); son('carte_glisse', { v: .7 }); plus(() => { tourne(k, d.card); son('carte_retourne', { v: .7 }); }, 180); plus(() => { nouvelle(); echelle(); question(); }, 520); }); peint();
  });
  socket.on('hl-result', d => {
    if (!st || !el) return; graine(d.seed);
    if (d.cashout) { libre(); st.active = false; ote(cache); cache = null; peint(); echelle(); son(d.multiplier >= 10 ? 'gain_gros' : d.multiplier >= 3 ? 'gain_moyen' : 'gain_petit', { v: .9 }); fin('plus', `Encaissé, ${d.steps} bonne${d.steps > 1 ? 's' : ''} réponse${d.steps > 1 ? 's' : ''}`, '+' + fmtN(d.winnings - st.bet)); dit(`${fmtN(d.winnings)} jetons récupérés`); if (d.winnings > st.bet) Kit.pieces(q('.hl-fin'), null, Math.min(20, 6 + d.steps * 2)); return; }
    if (d.skip) { maj(d); ote(L.pop(), 420); const c = cache; if (c) c.t = 0; arrive(d.card, () => { libre(); peint(); }); plus(() => { nouvelle(); echelle(); question(); }, 760); return; }
    if (d.win) { Object.assign(st, { steps: d.steps, mult: d.mult }); maj(d); arrive(d.card, k => { son('gain_petit', { v: .55, demi: Math.min(12, d.steps - 1) }); k.el.classList.add('bon'); eclaire(); peint(); dit(d.steps > 1 ? `${d.steps} de suite` : 'Bien vu'); }); plus(() => { libre(); nouvelle(); echelle(); peint(); }, 760); plus(question, 1700); return; }
    st.active = false; const egal = d.prev && d.card.r === d.prev.r; // perdu : la salle s'éteint
    arrive(d.card, k => { son('perte', { v: .9 }); k.el.classList.add('mauvais'); scene.classList.add('noir'); fin('moins', 'Perdu', egal ? 'Même valeur' : `C'était plus ${d.card.r > d.prev.r ? 'haut' : 'bas'}`); dit(`${HL_V[d.card.r]} après ${HL_V[d.prev.r]}`); libre(); echelle(); peint(); });
  });
  function eclaire() { const l = q('.hl-lueur'); if (calme()) return; l.getAnimations().forEach(a => a.cancel()); l.animate([{ opacity: .15 }, { opacity: 1, offset: .22 }, { opacity: .15 }], { duration: 1100, easing: 'ease-out' }); }

  function init() {
    if (!el) {
      el = $('hl-screen'); scene = $('hlScene'); el.querySelectorAll('.tc-pli > summary').forEach((s, i) => s.insertAdjacentHTML('afterbegin', Kit.icone(i ? 'bouclier' : 'regle', 20)));
      mise = Kit.mise($('hlMise'), { id: 'hlBet', defaut: 50, etiquette: 'Ta mise', onChange: () => { if (!actif()) peint(); } }); TableCartes.rapide($('hlRapide'), mise); $('hlSkip').innerHTML = `${Kit.icone('relancer', 18)}<span>Changer de carte</span>`; $('hlSkip').onclick = passe;
      $('hlRapide').addEventListener('click', () => peint());
      $('hlCmd').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.dir) lance(b.dataset.dir); else if (b.dataset.act === 'joue') joue(); else encaisse(); });
      scene.addEventListener('pointerdown', doigt); new ResizeObserver(mesure).observe(scene);
      document.addEventListener('keydown', e => { if (S.view !== 'hl' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.repeat) return; if (e.key === 'ArrowUp' && actif()) { e.preventDefault(); lance('hi'); } else if (e.key === 'ArrowDown' && actif()) { e.preventDefault(); lance('lo'); } });
      dit('Devine si la prochaine carte est plus haute ou plus basse');
    }
    Kit.precharge('cartes'); mesure(); peint(); const me = S.me; if (me && me.hl && me.hl.active && !actif()) socket.emit('hl-state', { roomCode: S.code });
  }
  return { init, etat: () => st, lance, encaisse, joue };
})();
const hlInit = () => HiLo.init();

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
   PLINKO 🔴 — 8 à 16 rangées, 4 risques (Faible / Moyen / Élevé / ULTRA), jusqu'à 20 billes par lancer.
   Le serveur tire le chemin de chaque bille (graine HMAC, vérifiable) et l'envoie ; ici on ne fait que l'animer.
   Tables de multiplicateurs : /plinko-tables.js (partagé avec le serveur, RTP exact 98,5 %).
   ============================================================ */
const PKT = window.PlinkoTables;
const PK_NAMES = { low: 'Faible', medium: 'Moyen', high: 'Élevé', ultra: 'ULTRA' };
const pkLabel = m => m >= 10000 ? Math.round(m / 1000) + 'k' : m >= 1000 ? (m / 1000).toFixed(1).replace('.0', '') + 'k' : m >= 100 ? String(Math.round(m)) : m >= 10 ? m.toFixed(1).replace('.0', '') : m.toFixed(2).replace(/\.?0+$/, '');
const pkColor = m => { const t = Math.max(0, Math.min(1, (Math.log10(Math.max(m, .1)) + 1) / 4.2)); return `hsl(${Math.round(58 - 58 * t)} 92% ${Math.round(54 - 8 * t)}%)`; };
const pkGeo = n => { const W = 680, dx = Math.min(44, (W - 24) / (n + 2)), dy = Math.min(32, 470 / n), top = 26, slotH = 30, slotY = top + (n - 1) * dy + 36;
  return { W, H: Math.round(slotY + slotH + 14), dx, dy, top, n, cx: W / 2, slotY, slotH, pr: Math.max(2.6, dx * .085), br: Math.max(4.4, dx * .16) }; };
const pkX = (g, r, k) => g.cx + (k - r / 2) * g.dx; // x du piton frappé à la rangée r par une bille qui a fait k "droite"
let pkLastSnd = 0;
const pkSnd = (name, note) => { const t = performance.now(); if (t - pkLastSnd < 16 && name === 'pkpeg') return; pkLastSnd = t; S.pkNote = note == null ? Math.random() : note; sound(name); };

function pkDrawStatic() {
  const n = S.pkRows, g = S.pkGeo = pkGeo(n), mults = PKT.multipliers(n, S.pkRisk), cv = $('pkCanvas'), dpr = Leger.actif() ? 1 : Math.min(2, window.devicePixelRatio || 1);
  cv.width = g.W * dpr; cv.height = g.H * dpr; cv.style.aspectRatio = g.W + ' / ' + g.H;
  const off = S.pkStatic = document.createElement('canvas'); off.width = cv.width; off.height = cv.height;
  const c = off.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (let r = 0; r < n; r++) for (let j = 0; j < r + 3; j++) {
    const x = g.cx + (j - (r + 2) / 2) * g.dx, y = g.top + r * g.dy;
    c.beginPath(); c.arc(x, y, g.pr, 0, 7); c.fillStyle = '#ffffff'; c.shadowColor = 'rgba(255,122,208,.95)'; c.shadowBlur = 9; c.fill();
  }
  c.shadowBlur = 0;
  const sw = g.dx - 3;
  mults.forEach((m, k) => {
    const x = g.cx + (k - n / 2) * g.dx - sw / 2, y = g.slotY;
    c.fillStyle = pkColor(m); c.beginPath(); c.roundRect(x, y, sw, g.slotH, 6); c.fill();
    c.fillStyle = 'rgba(0,0,0,.78)'; c.font = `800 ${Math.max(9, Math.min(15, sw * .38))}px system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(pkLabel(m), x + sw / 2, y + g.slotH / 2 + 1);
  });
  S.pkMults = mults; S.pkPegHit = {}; S.pkFlash = {};
  pkPaintFrame(performance.now());
}
function pkPaintFrame(now) {
  const cv = $('pkCanvas'), g = S.pkGeo; if (!cv || !g || !S.pkStatic) return;
  const c = cv.getContext('2d'), dpr = cv.width / g.W; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, g.W, g.H); c.drawImage(S.pkStatic, 0, 0, g.W, g.H);
  for (const key in S.pkPegHit) { // éclat des pitons touchés
    const age = now - S.pkPegHit[key]; if (age > 350) { delete S.pkPegHit[key]; continue; }
    const [r, j] = key.split(',').map(Number), x = g.cx + (j - (r + 2) / 2) * g.dx, y = g.top + r * g.dy, a = 1 - age / 350;
    c.beginPath(); c.arc(x, y, g.pr + 3 + 5 * (1 - a), 0, 7); c.fillStyle = `rgba(255,255,255,${(.45 * a).toFixed(2)})`; c.fill();
  }
  for (const k in S.pkFlash) { // case qui s'illumine quand une bille y tombe
    const age = now - S.pkFlash[k], a = 1 - age / 520; if (a <= 0) { delete S.pkFlash[k]; continue; }
    const sw = g.dx - 3, x = g.cx + (k - g.n / 2) * g.dx - sw / 2;
    c.fillStyle = `rgba(255,255,255,${(.55 * a).toFixed(2)})`; c.beginPath(); c.roundRect(x, g.slotY + 3 * a, sw, g.slotH, 6); c.fill();
  }
  const pops = S.pkPops || [];
  for (let i = pops.length - 1; i >= 0; i--) { // multiplicateur qui s'envole au-dessus de la case
    const p = pops[i], age = now - p.t; if (age > 800) { pops.splice(i, 1); continue; }
    c.globalAlpha = 1 - age / 800; c.fillStyle = p.col; c.font = '800 15px system-ui,sans-serif'; c.textAlign = 'center'; c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 3;
    c.strokeText(p.txt, p.x, p.y - age * .05); c.fillText(p.txt, p.x, p.y - age * .05); c.globalAlpha = 1;
  }
  for (const b of S.pkBalls || []) { // billes
    if (b.pos && b.vis) { const gr = c.createRadialGradient(b.pos.x - g.br * .35, b.pos.y - g.br * .35, 1, b.pos.x, b.pos.y, g.br);
      gr.addColorStop(0, '#fff'); gr.addColorStop(.35, b.col); gr.addColorStop(1, '#7a0f2a'); c.beginPath(); c.arc(b.pos.x, b.pos.y, g.br, 0, 7); c.fillStyle = gr; if (!Leger.actif()) { c.shadowColor = b.col; c.shadowBlur = 8; } c.fill(); c.shadowBlur = 0; }
  }
}
function pkBallPos(b, now) { // position de la bille (ou null) + événements (touche un piton / tombe dans une case)
  const el = now - b.t0; if (el < 0) return null;
  const g = b.g, n = g.n, st = b.step, seg = Math.floor(el / st), u = (el - seg * st) / st;
  b.vis = b.n === S.pkRows && b.risk === S.pkRisk; // si tu changes de plateau, les billes déjà lâchées continuent "hors écran" (historique compris)
  const kBefore = i => { let k = 0; for (let q = 0; q < i; q++) k += +b.bits[q]; return k; };
  const C = i => ({ x: pkX(g, i, kBefore(i)), y: g.top + i * g.dy - g.pr - g.br + 1 });
  while (b.ev < Math.min(seg, n + 1)) { // seg = nombre de contacts déjà faits
    const i = b.ev; // contact n°i : piton de la rangée i (i < n) ou case d'arrivée (i == n)
    if (i < n) { if (b.vis) { const k = kBefore(i); S.pkPegHit[i + ',' + (k + 1)] = now; pkSnd('pkpeg'); } }
    else { b.done = true; pkLanded(b, now); }
    b.ev++;
  }
  if (seg > n) return null; // arrivée : la bille disparaît dans la case
  let a, z, hop = 0;
  if (seg === 0) { a = { x: g.cx, y: g.top - g.dy * 1.4 }; z = C(0); }
  else if (seg < n) { a = C(seg - 1); z = C(seg); hop = g.dy * .42; }
  else { a = C(n - 1); z = { x: g.cx + (b.slot - n / 2) * g.dx, y: g.slotY + g.slotH * .45 }; }
  const e = seg === 0 || seg === n ? u * u : u; // 1re chute et plongeon final : accélèrent ; entre les pitons : rebond
  const xe = seg > 0 && seg < n ? (1 - Math.cos(Math.PI * u)) / 2 : u;
  return { x: a.x + (z.x - a.x) * xe, y: a.y + (z.y - a.y) * e - hop * 4 * u * (1 - u) * (seg > 0 && seg < n ? 1 : 0) };
}
function pkLanded(b, now) { // UNE bille est arrivée : case qui s'allume, multiplicateur, ligne d'historique rien que pour elle
  const g = b.g, net = b.win - b.unit;
  if (b.vis) {
    S.pkFlash[b.slot] = now; (S.pkPops = S.pkPops || []).push({ x: g.cx + (b.slot - g.n / 2) * g.dx, y: g.slotY - 4, t: now, txt: '×' + pkLabel(b.mult), col: pkColor(b.mult) });
  }
  pkSnd('pkland', Math.min(1, Math.max(0, (Math.log10(Math.max(b.mult, .1)) + 1) / 4.2))); if (b.mult >= 10) sound('win');
  S.pkHist = S.pkHist || []; S.pkHist.unshift({ cls: b.win >= b.unit ? 'cr-win' : 'cr-lose', txt: '×' + pkLabel(b.mult) }); S.pkHist.length = Math.min(S.pkHist.length, 40);
  setH($('pkHist'), S.pkHist.map(h => `<div class="history-pill ${h.cls}">${h.txt}</div>`).join(''));
  $('pkStatus').textContent = `Bille : ×${pkLabel(b.mult)} → ${net > 0 ? '+' : ''}${net} 🪙`;
}
function pkLoop(now) {
  if (S.view !== 'pk') { S.pkBalls.filter(b => !b.done).forEach(b => { b.done = true; b.vis = false; pkLanded(b, now); }); S.pkBalls = []; S.pkRun = false; return; } // tu quittes l'écran : les billes en vol sont comptées d'un coup
  for (const b of S.pkBalls) b.pos = pkBallPos(b, now);
  pkPaintFrame(now);
  S.pkBalls = S.pkBalls.filter(b => !b.done);
  if (S.pkBalls.length || Object.keys(S.pkFlash).length || (S.pkPops || []).length || Object.keys(S.pkPegHit).length) requestAnimationFrame(pkLoop); else S.pkRun = false;
}
function pkLaunch(d) {
  const now = performance.now(), g = pkGeo(d.rows); S.pkBalls = S.pkBalls || [];
  d.paths.forEach((bits, j) => S.pkBalls.push({ bits, slot: d.slots[j], mult: d.mults[j], win: d.wins[j], unit: d.unit, n: d.rows, risk: d.risk, g, t0: now + 60 + j * d.stagger, step: d.step, ev: 0, done: false, vis: true, col: ['#ff4d6d', '#ffb703', '#4cc9f0', '#80ed99', '#c77dff'][j % 5], pos: null }));
  if (!S.pkRun) { S.pkRun = true; requestAnimationFrame(pkLoop); }
}
const pkBallsVal = () => Math.max(1, Math.min(20, parseInt($('pkBalls').value) || 1));
function pkTotal() {
  const amt = parseInt($('pkBetAmount').value) || 0, n = pkBallsVal();
  document.querySelectorAll('#pkBallQuick button').forEach(b => b.classList.toggle('on', +b.dataset.n === n));
  $('pkTotal').textContent = amt > 0 ? `Mise totale : ${(amt * n).toLocaleString('fr-FR')} 🪙 (${n} bille${n > 1 ? 's' : ''} × ${amt.toLocaleString('fr-FR')})` : 'Mise totale : —';
}
function pkPaint() { // jamais de bouton bloqué : on peut relancer des billes à tout moment
  document.querySelectorAll('#pkRisks .cr-mode').forEach(b => { b.classList.toggle('on', b.dataset.r === S.pkRisk); b.querySelector('small').textContent = 'max ×' + pkLabel(PKT.multipliers(S.pkRows, b.dataset.r)[0]); });
  document.querySelectorAll('#pkRowQuick button').forEach(b => b.classList.toggle('on', +b.dataset.n === S.pkRows)); // affichage : valeur choisie surlignée
  pkTotal();
}
function pkSetRows(v, force) {
  v = Math.max(PKT.MIN_ROWS, Math.min(PKT.MAX_ROWS, v | 0)); if (v === S.pkRows && !force) return;
  S.pkRows = v; $('pkRows').value = v; pkDrawStatic(); pkPaint();
}
function pkInit() {
  if (!S.pkInited) {
    S.pkInited = true; S.pkRows = 12; S.pkRisk = 'medium'; S.pkBalls = [];
    $('pkRisks').innerHTML = PKT.RISKS.map(r => `<button class="cr-mode${r === 'ultra' ? ' pk-ultra' : ''}" data-r="${r}">${PK_NAMES[r]}<small></small></button>`).join('');
    $('pkRisks').addEventListener('click', e => { const b = e.target.closest('.cr-mode'); if (!b) return; S.pkRisk = b.dataset.r; pkDrawStatic(); pkPaint(); });
    $('pkRowsMinus').onclick = () => pkSetRows(S.pkRows - 1); $('pkRowsPlus').onclick = () => pkSetRows(S.pkRows + 1);
    $('pkRows').addEventListener('change', () => pkSetRows(parseInt($('pkRows').value) || 12, true));
    $('pkRowQuick').addEventListener('click', e => { const b = e.target.closest('button'); if (b) pkSetRows(+b.dataset.n); });
    $('pkBallQuick').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { $('pkBalls').value = b.dataset.n; pkTotal(); } });
    $('pkBalls').addEventListener('input', pkTotal); $('pkBetAmount').addEventListener('input', pkTotal);
    $('pkQuick').addEventListener('click', e => {
      const b = e.target.closest('button'), amt = $('pkBetAmount'); if (!b) return;
      if (b.dataset.a) amt.value = b.dataset.a;
      else if (b.dataset.f === 'max') amt.value = Math.max(1, Math.floor(S.balance / pkBallsVal()));
      else amt.value = Math.max(1, Math.floor((parseFloat(amt.value) || 0) * b.dataset.f));
      pkTotal();
    });
  }
  pkSetRows(S.pkRows, true); pkPaint();
}
function pkStart() { // aucun cooldown : tu peux spammer, même avec 20 billes déjà en l'air
  const amount = parseInt($('pkBetAmount').value), balls = pkBallsVal();
  if (!amount || amount <= 0) return (typeof czToast === 'function' ? czToast : alert)('Entre une mise valide !');
  sound('bet'); $('pkBalls').value = balls;
  socket.emit('pk-start', { roomCode: S.code, amount, rows: S.pkRows, risk: S.pkRisk, balls });
}
socket.on('pk-started', d => {
  $('pkProof').textContent = 'Hash SHA-256 de la graine : ' + d.hash;
  pkLaunch(d); sound('pkdrop');
});
socket.on('pk-result', d => { // dernière bille d'un lancer arrivée : la graine est révélée
  $('pkProof').textContent = `Graine révélée : ${d.seed} — SHA-256(graine) = hash du lancer ; bille j, rangée i : bit = 1er chiffre hexa de HMAC-SHA256(graine, "plinko:j:i") modulo 2 (1 = droite). Cases : ${d.slots.join(', ')}.`;
});

