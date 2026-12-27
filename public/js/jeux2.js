'use strict';
/* ============================================================
   HI-LO · PILE OU FACE (résultats calculés par le serveur, équitables prouvables)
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
socket.on('pf-hash', d => { S.pfHash = d.hash; if (S.dcInited && $('dcProof') && !$('dcProof').textContent) $('dcProof').textContent = 'Empreinte de la prochaine graine : ' + d.hash; if (S.cfInited && !$('cfProof').textContent) pfShow('cfProof', d.hash); });

/* ---------- Pile ou Face : la pièce et sa physique sont dans piece3d.js ---------- */
const CF = { mise: null, piece: null, vol: false, solde: null, res: null, t: 0 };
function cfPaint() { const a = CF.mise ? CF.mise.valeur() : 0; $('cfGain').textContent = Math.floor(a * 1.97).toLocaleString('fr-FR'); [['cfPile', 0], ['cfFace', 1]].forEach(([i, c]) => $(i).setAttribute('aria-pressed', S.cfSide === c)); }
function cfInit() {
  if (!S.cfInited) {
    S.cfInited = true; S.cfSide = 0; S.cfStreak = 0; CF.mise = Kit.mise($('cfMise'), { id: 'cfBet', defaut: 50, onChange: cfPaint });
    [['cfPile', 0], ['cfFace', 1]].forEach(([i, c]) => { $(i).onclick = () => { if (CF.vol) return; S.cfSide = c; cfPaint(); }; });
    const suite = window.soldeVers; if (suite) window.soldeVers = v => { if (CF.vol) CF.solde = v; else suite(v); }; // le solde ne bouge à l'écran qu'une fois la pièce retombée
    Bus.sur('leger', () => { if (S.view === 'cf') cfInit(); }); Bus.sur('toile-perdue', () => { if (S.view === 'cf' && !CF.vol) cfInit(); });
    Bus.sur('vue', v => { if (v === 'cf') return; if (CF.piece) CF.piece.stop(); clearTimeout(CF.t); cfAtterrit(true); });
  }
  cfPaint(); socket.emit('pf-hash', { roomCode: S.code });
  const leger = document.documentElement.classList.contains('leger'); if (CF.piece && (leger || CF.piece.R.perdu)) { CF.piece.stop(); if (CF.piece.R.perdu) CF.piece = null; }
  if (leger) return $('cfScene').classList.remove('vif');
  if (!CF.piece) { CF.piece = Piece3D.monte($('cfCanvas'), { pret: () => $('cfScene').classList.add('vif'), impact: cfAtterrit }); if (CF.piece) CF.piece.charge.catch(() => { CF.piece = null; }); }
  if (CF.piece) CF.piece.go(); $('cfScene').classList.toggle('vif', !!(CF.piece && CF.piece.pret));
}
function cfFlip() {
  if (CF.vol) return; const a = CF.mise.valeur(); if (!a) return czToast('Entre une mise valide.'); if (a > S.balance) return czToast('Pas assez de jetons.');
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
// « Voir tout » : petite pastille avec le résultat à venir du jeu ouvert. Le serveur ne répond qu'à l'admin.
let voirOn = false; try { voirOn = localStorage.getItem('admVoir') === '1'; } catch (e) {}
let voirM = null, voirVue = '';
const voirCache = () => { voirM = null; voirPeint(); const p = $('voirPuce'); if (p) p.style.display = 'none'; };
// repères à l'écran : vert = gagnant, rouge = piégé. Refait souvent, car les jeux redessinent leurs boutons
function voirPeint() {
  const m = S.view === voirVue && voirM || {}, oui = new Set(), non = new Set(), qa = (s, l) => document.querySelectorAll(s).forEach(e => l.add(e));
  window.voirDalles = S.view === 'ice' && m.traps || null;
  switch (m && S.view) {
    case 'ice': if (m.traps && S.iceCol < m.traps.length) qa(`#glDalles [data-i="${m.traps[S.iceCol]}"]`, non); break;
    case 'mn': (m.mines || []).forEach(i => qa(`#mnGrid [data-i="${i}"]`, non)); break;
    case 'jm': if (m.vide !== undefined && S.jmPhase === 'pick') qa(`#jmChoix button:nth-child(${S.jmAt.indexOf(m.vide) + 1})`, non); break;
    case 'rl': case 'rd': if (m.num !== undefined) qa(`#${S.view}-screen .rt-case[data-k="straight"][data-s="${m.num}"]`, oui); break;
    case 'ke': (m.nums || []).forEach(n => qa(`.ke-plateau [data-n="${n}"]`, oui)); break;
    case 'ch': (m.arr || []).forEach((c, i) => qa(`.ch-cote[data-c="${c}"]${i ? '[data-t="p"]' : ''}`, oui)); break;
    case 'hl': if (m.dir) { qa(`#hl-screen .hl-b[data-dir="${m.dir}"]`, oui); qa(`#hl-screen .hl-b[data-dir="${m.dir === 'hi' ? 'lo' : 'hi'}"]`, non); } else if (m.dir === '') qa('#hl-screen .hl-b', non); break;
    case 'cf': if (m.cote !== undefined) qa(m.cote ? '#cfFace' : '#cfPile', oui); break;
    case 'du': if (m.c !== undefined) qa(`.du-main [data-c="${m.c}"]`, oui); break;
    case 'ba': (m.zones || []).forEach(z => qa('.ba-zone.' + z, oui)); break;
    case 'bj': if (m.acte) qa(`#bj-screen .tc-cmd [data-act="${m.acte}"]`, oui); break;
    case 'cr': if (m.stop !== undefined) { qa('#crGoBtn', m.stop ? non : oui); if (m.stop) qa('#crCashBtn', oui); } break;
    case 'gr': (m.bons || []).forEach(t => document.querySelectorAll(`.gr-carte img[src*="carte-${t}."]`).forEach(i => oui.add(i.parentElement))); break;
  }
  document.querySelectorAll('.voir-oui').forEach(e => { if (!oui.has(e)) e.classList.remove('voir-oui'); }); document.querySelectorAll('.voir-non').forEach(e => { if (!non.has(e)) e.classList.remove('voir-non'); });
  oui.forEach(e => e.classList.add('voir-oui')); non.forEach(e => e.classList.add('voir-non'));
  const r = $('dcRegle'); if (r) { let t = r.querySelector('.voir-trait'); if (S.view === 'dc' && m.de !== undefined) { if (!t) { t = document.createElement('i'); t.className = 'voir-trait'; r.appendChild(t); } t.style.setProperty('--v', m.de); } else if (t) t.remove(); }
}
setInterval(() => { if (voirOn && voirM) voirPeint(); }, 150);
function voirDemande() {
  if (!voirOn || !S.isAdmin || !S.code || !S.view || S.view === 'hub' || S.phase === 'ended' || document.hidden) return voirCache();
  const o = S.view === 'pk' && pkCmd ? { rangs: pkCmd.v.rangs, risque: pkCmd.v.risque, billes: pkCmd.v.billes } : S.view === 'ph' ? { vol: PH.vol, mise: parseInt($('phBet').value) || 0 } : {};
  socket.emit('admin-voir', { roomCode: S.code, vue: S.view, o });
}
setInterval(voirDemande, 600);
document.addEventListener('change', e => { if (e.target.id !== 'admVoir') return; voirOn = e.target.checked; try { localStorage.setItem('admVoir', voirOn ? '1' : '0'); } catch (x) {} voirDemande(); });
socket.on('admin-voir', d => {
  if (!voirOn || d.vue !== S.view || !d.l.length) return voirCache();
  voirM = d.m; voirVue = d.vue; voirPeint();
  let p = $('voirPuce'); if (!p) { p = document.createElement('div'); p.id = 'voirPuce'; p.innerHTML = Kit.icone('oeil', 18) + '<div></div>'; document.body.appendChild(p); p.addEventListener('click', () => p.classList.toggle('plie')); }
  const h = d.l.map(esc).join('<br>'); if (p._h !== h) { p._h = h; p.lastElementChild.innerHTML = h; } p.style.display = 'flex';
});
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
  if (!body.querySelector('#admHead')) body.innerHTML = '<div id="admHead" style="margin-bottom:6px;color:#a78bfa;font-size:13px">🎭 % du bénéfice touché à chaque victoire (100 = normal, sans limite). Tape un nombre puis OK ou Entrée. Ligne « jetons » : ajoute des jetons en silence (négatif = retire).</div><label class="adm-voir"><input type="checkbox" id="admVoir"><span><b>Voir tout</b><small>Affiche le résultat à venir dans les jeux. Toi seul le vois.</small></span></label><div id="admAll"></div><div id="admRows"></div>';
  $('admVoir').checked = voirOn;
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
  const l = { id: ++pkId, t0: Date.now() + 30, pas: d.pas, duree: d.duree, cases: d.slots, mults: d.mults, gains: d.wins, mise: d.unit, c: 8, s: Skins.mien('bille'), moi: true, rangs: d.rows, risque: d.risk }; if (pkP) pkP.lache(l);
});
socket.on('pk-result', d => { // dernière bille d'un lancer arrivée : la graine est révélée
  $('pkProof').innerHTML = `Graine de ton dernier lancer : <code>${esc(d.seed)}</code><br>Son empreinte SHA-256 est celle qui était affichée avant le lancer. Bille j, rangée i : on prend le chiffre hexa n° i de HMAC-SHA256(graine, « plinko:j ») ; impair = droite, pair = gauche. Case = nombre de « droite ». Cases : ${d.slots.join(', ')}.`;
});

