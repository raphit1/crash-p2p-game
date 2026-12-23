'use strict';
/* ============================================================
   machine.js — client de la machine à sous « LA NUIT DU LOUP »
   Le serveur décide de TOUT (grille, roue, bonus, prix) ; ici on ne fait que raconter le résultat avec des animations et des sons (voir sons-slot.js).
   Images et particules : symboles.js (SlImg, NlFx). Habillage : css/machine.css (classes « nl- »).
   Lanternes → tours gratuits, scies → la roue, scie dorée → roue améliorée, maisons paille → bois → brique, jackpots.
   ============================================================ */
const SL_SYM = ['WO', 'VA', 'OW', 'CF', 'CD', 'A', 'K', 'Q', 'J', 'TE', 'NE', 'WD', 'HT', 'SW', 'GS'];
const SL_WD = 11, SL_HT = 12, SL_SW = 13, SL_GS = 14;
const SL_HNAME = ['', 'Les maisons de paille', 'Les maisons de bois', 'Les manoirs de brique'];
const SL_JPN = { mini: 'Mini', mini2: 'Mini ×2', minor: 'Minor', major: 'Major', grand: 'Grand', super: 'Super' };
const SL_MODE = { fs: ['Tours gratuits', 'Chaque lanterne pose une maison ou l’améliore', 'tours', 'HT'], bs: ['La Scie', 'Les scies traversent la grille et bâtissent sur leur passage', 'scie', 'SW'], mh: ['Mega Chapeau', 'Des chapeaux géants cachent des maisons de paille', 'chapeau', 'chapeau'], ms: ['Le Manoir', 'Des manoirs de brique dès le départ', 'manoir', 'maison-3'] };
const SL = { inited: false, busy: false, playing: false, got: false, turbo: false, skip: false, pending: 0, unit: 0, g: 0, active: false, cells: [], cols: [], rows: 3, run: 0, jp: { mini: 20, minor: 100, major: 1000, grand: 5000, super: 7500 }, buy: [null, { n: 'La Roue', price: 45 }, { n: 'Tours Gratuits', price: 32.5 }, { n: 'Roue améliorée', price: 266 }], hist: [], endData: null, wrot: 0, auto: 0, autoOn: false };
const slSleep = ms => new Promise(r => setTimeout(r, SL.skip ? 0 : SL.turbo ? ms * .4 : ms));
const slCalme = () => NlFx.calme();
const slCourt = n => { n = Math.round(n); return n >= 1e6 ? (n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + 'M' : n >= 1e4 ? (n / 1e3).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + 'k' : fmtN(n); };
const slJet = () => Kit.icone('jeton');
const slX = x => '×' + (+x).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const slToast = t => (typeof czToast === 'function' ? czToast : alert)(t);
function slMsg(html, c = '') { const m = $('slWin'); m.className = 'nl-msg ' + c; m.innerHTML = html; }
const slSym = i => SlImg.img(SL_SYM[i], 'nl-s k-' + SL_SYM[i]);
function slSetCell(i, sym) { const el = SL.cells[i]; el.dataset.s = sym; el.className = 'nl-c' + (sym === SL_WD ? ' wild' : sym === SL_HT ? ' lant' : sym === SL_SW ? ' sawc' : sym === SL_GS ? ' gsaw' : ''); el.innerHTML = slSym(sym); }
const slRand = () => { const r = Math.random(); return r < .06 ? SL_HT : r < .1 ? SL_SW : r < .115 ? SL_GS : Math.floor(Math.random() * 11); };
// la grille : 5 rouleaux ; SL.cells reste rangé rouleau par rouleau, de haut en bas (comme le serveur)
function slBuildGrid(rows) {
  SL.rows = rows; const g = $('slGrid'); g.style.setProperty('--rows', rows); g.classList.toggle('haut', rows === 6);
  g.innerHTML = Array.from({ length: 5 }, () => `<div class="nl-r"><div class="nl-p">${'<div class="nl-c"></div>'.repeat(rows)}</div></div>`).join('');
  SL.cells = [...g.querySelectorAll('.nl-c')]; SL.cols = [...g.children];
}
function slRandomGrid() { slBuildGrid(3); const l = [0, 5, 12, 2, 6, 1, 11, 13, 3, 7, 4, 0, 8, 2, 14]; SL.cells.forEach((_, i) => slSetCell(i, l[i])); }

/* ---------- La forêt : elle glisse un peu quand on bouge le doigt, la souris ou le téléphone ---------- */
const slForet = (() => {
  let x = 0, y = 0, cx = 0, cy = 0, va = false; const pose = () => { const b = $('slBox'); x += (cx - x) * .08; y += (cy - y) * .08; b.style.setProperty('--px', x.toFixed(3)); b.style.setProperty('--py', y.toFixed(3)); if (Math.abs(cx - x) + Math.abs(cy - y) > .004 && S.view === 'sl') requestAnimationFrame(pose); else va = false; };
  const vers = (a, b) => { if (slCalme() || S.view !== 'sl') return; cx = Math.max(-1, Math.min(1, a)); cy = Math.max(-1, Math.min(1, b)); if (!va) { va = true; requestAnimationFrame(pose); } };
  addEventListener('pointermove', e => vers(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1), { passive: true });
  addEventListener('deviceorientation', e => { if (e.gamma !== null) vers(e.gamma / 28, (e.beta - 45) / 30); }, { passive: true });
  return { vers };
})();

function slInit() {
  if (!SL.inited) {
    SL.inited = true; slRandomGrid(); NlFx.init($('slFx'));
    document.querySelectorAll('#sl-screen img[data-src]').forEach(i => { i.src = i.dataset.src; }); // images de l'écran : chargées seulement maintenant
    SlImg.base().then(() => setTimeout(SlImg.suite, 900)); slRegles(); slAutoLabel(); $('slTurbo').innerHTML = Kit.icone('eclair', 20) + '<small>Turbo</small>';
    quickBinder('slQuick', 'slBet', slJpPaint); $('slBet').addEventListener('input', slJpPaint);
    // affichage : le choix des tours auto se referme quand on touche ailleurs
    document.addEventListener('click', e => { const p = $('slAutoPanel'); if (p && !p.classList.contains('hidden') && !e.target.closest('#slAutoPanel,#slAutoBtn')) p.classList.add('hidden'); });
    $('slBox').addEventListener('click', e => { if (SL.playing && !e.target.closest('button')) SL.skip = true; }); // toucher la scène : passer l'animation
  }
  slJpPaint(); NlFx.taille(); socket.emit('sl-hash', { roomCode: S.code }); SLX.start();
}
function slLeave() { if (SL.playing) SL.skip = true; slAutoStop(); clearInterval(SL.cycle); SLX.stop(); SLX.heart(false); NlFx.vide(); }
function slJpPaint() {
  const u = parseInt($('slBet').value) || 0, J = SL.jp;
  $('slJp').innerHTML = [['super', 5], ['grand', 4], ['major', 3], ['minor', 2], ['mini', 1]].map(([k, c]) => `<div class="nl-jk k${c}" id="slJp_${k}">${SlImg.img('jp-' + k)}<span>${SL_JPN[k]}</span><b>${slCourt(J[k] * u)}</b></div>`).join('');
}
function slTurboToggle() { SL.turbo = !SL.turbo; const b = $('slTurbo'); b.classList.toggle('on', SL.turbo); b.setAttribute('aria-pressed', SL.turbo); b.title = 'Turbo : ' + (SL.turbo ? 'oui' : 'non'); }
function slSkip() { SL.skip = true; }
// pendant « Passer », les sons du bonus se taisent (sinon ils partiraient tous en même temps)
const slSon = new Proxy({}, { get: (_, k) => (...a) => { if (!SL.skip) SLX[k](...a); } });
/* ---------- Annonces en grandes lettres 3D ---------- */
async function slAnnonce({ t, alt = '', sous = '', im = '', rouge = false }, ms = 1500) {
  if (SL.skip) return; const a = $('slAnn'); if (t) await Promise.race([SlImg.charge('t-' + t), slSleep(700)]); if (SL.skip) return;
  a.innerHTML = `<div class="nl-annonce${rouge ? ' rouge' : ''}">${im ? SlImg.img(im, 'nl-ob') : ''}${t ? SlImg.img('t-' + t, 'nl-t3', alt) : `<strong>${alt}</strong>`}${sous ? `<small>${sous}</small>` : ''}</div>`; a.classList.add('on');
  await slSleep(ms); a.classList.remove('on'); await slSleep(230);
}
const slCompter = (el, a, ms) => new Promise(f => { if (SL.skip || document.hidden) { el.textContent = fmtN(a); return f(); } const t0 = performance.now(), d = SL.turbo ? ms * .5 : ms; let n = 0; const p = t => { const k = SL.skip ? 1 : Math.min(1, (t - t0) / d); el.textContent = fmtN(Math.round(a * (1 - Math.pow(1 - k, 3)))); if (n++ % 7 === 0) SLX.coin(n / 7); k < 1 ? requestAnimationFrame(p) : f(); }; requestAnimationFrame(p); });
// gros gains : 5× beau, 25× gros, 100× monstre
async function slPalier(x) {
  const k = x >= 100 ? 3 : x >= 25 ? 2 : x >= 5 ? 1 : 0; if (!k || SL.skip) return; const nom = ['', 'beau', 'gros', 'enorme'][k], a = $('slAnn'); await Promise.race([SlImg.charge('t-' + nom), slSleep(600)]); if (SL.skip) return;
  a.innerHTML = `<div class="nl-annonce gros${k > 2 ? ' rouge' : ''}">${SlImg.img('WO', 'nl-tete')}${SlImg.img('t-' + nom, 'nl-t3', ['', 'Beau gain', 'Gros gain', 'Gain monstre'][k])}<b id="slCpt">0</b><small>${slX(x)} la mise</small></div>`; a.classList.add('on');
  const o = NlFx.place($('slCab')); NlFx.pieces({ x: o.x, y: o.y + 30 }, 16 * k, 560 + k * 80); NlFx.braises(20 * k); if (k > 1) { SLX.howl(.8); slSecoue(6); }
  await slCompter($('slCpt'), Math.round(x * SL.unit), 700 + k * 600); await slSleep(700 + k * 300); a.classList.remove('on'); await slSleep(230);
}
const slSecoue = (n = 4) => { if (slCalme() || SL.skip) return; $('slCab').animate([{ transform: 'none' }, { transform: `translate(${n * .5}px,${n}px)` }, { transform: `translate(${-n * .6}px,${-n * .5}px)` }, { transform: `translate(${n * .3}px,${n * .2}px)` }, { transform: 'none' }], 260); };
function slUnlock() { SL.busy = false; SL.playing = false; $('slSpinBtn').disabled = false; $('slSkip').classList.add('hidden'); slStopSpinAnim(); }
const slLevel = m => m >= 100 ? 4 : m >= 25 ? 3 : m >= 5 ? 2 : 1;
function slRun(add) { SL.run += add; slMsg(`Total du tour <b>${fmtN(Math.round(SL.run * SL.unit))}</b>${slJet()}`, 'gain'); }

/* ---------- Lancer ---------- */
function slSpin(buy) {
  if (SL.busy) return; const amount = parseInt($('slBet').value) || 0;
  if (amount <= 0) return slToast('Entre une mise valide !');
  startAudio(); SLX.ready(); SLX.start(); SL.busy = true; SL.got = false; SL.skip = false; SL.unit = amount; SL.run = 0; SL.t0 = Date.now(); $('slSpinBtn').disabled = true;
  $('slGamble').classList.add('hidden'); SL.active = false; SL.pending = 0; SL.g = 0; clearInterval(SL.cycle);
  $('slHud').classList.add('hidden'); slMsg(buy ? 'Bonus acheté' : 'Les rouleaux tournent…');
  document.querySelectorAll('#slJp > div').forEach(x => x.classList.remove('on'));
  if (SL.rows !== 3) slRandomGrid();
  if (!buy) { SLX.spinStart(); slStartSpinAnim(); }
  slShowStage();
  socket.emit('sl-spin', { roomCode: S.code, amount, buy: buy || 0 });
  clearTimeout(SL.wd); SL.wd = setTimeout(() => { if (!SL.got) { slUnlock(); slMsg('Pas de réponse du serveur, réessaie.'); } }, 9000);
}
// affichage : si les rouleaux sont hors de l'écran (on a lancé depuis le bas de la page), on remonte la borne
function slShowStage() {
  const c = $('slCab').getBoundingClientRect(), vh = window.innerHeight || 800;
  if (c.top < 90 || c.top > vh * .5) $('slBox').scrollIntoView({ block: 'start', behavior: slCalme() ? 'auto' : 'smooth' });
}
/* ---------- Rouleaux : une vraie bande de symboles, floutée par la vitesse, qui défile derrière la vitre ---------- */
function slStartSpinAnim() {
  SL.cells.forEach(el => el.classList.remove('hit', 'glow', 'terne'));
  SL.cols.forEach((c, r) => {
    c.querySelectorAll('.nl-b').forEach(x => x.remove()); c.classList.remove('tendu'); c.classList.add('tourne'); const p = c.firstChild; p.getAnimations().forEach(a => a.cancel());
    if (slCalme()) { p.style.opacity = .12; return; }
    const b = document.createElement('div'); b.className = 'nl-b'; b.innerHTML = '<i></i>'; b.style.setProperty('--dec', r * 3 % 8); c.appendChild(b);
    const o = { duration: 330, delay: r * 42, fill: 'both' };
    p.animate([{ transform: 'none', easing: 'ease-out' }, { transform: 'translateY(-6%)', offset: .38, easing: 'cubic-bezier(.6,0,.9,.5)' }, { transform: 'translateY(100%)' }], o);
    b.animate([{ transform: 'translateY(-100%)', easing: 'ease-out' }, { transform: 'translateY(-106%)', offset: .38, easing: 'cubic-bezier(.6,0,.9,.5)' }, { transform: 'none' }], o);
    b._d = b.firstChild.animate([{ transform: 'translateY(-50%)' }, { transform: 'none' }], { duration: 430, iterations: Infinity });
  });
  clearInterval(SL.spinTimer); SL.spinTimer = setInterval(() => { if (!SL.skip) SLX.reelRoll(); }, 85);
}
// le rouleau r s'arrête : la bande file vers le bas, les vrais symboles arrivent, dépassent et reviennent
function slArrete(r) {
  const c = SL.cols[r], p = c.firstChild, b = c.querySelector('.nl-b'); c.classList.remove('tourne', 'tendu'); p.style.opacity = ''; p.getAnimations().forEach(a => a.cancel());
  if (!b) return; if (SL.skip || slCalme()) return b.remove();
  b.getAnimations().forEach(a => a.cancel()); b.animate([{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: 150, fill: 'forwards' }); setTimeout(() => b.remove(), 150);
  p.animate([{ transform: 'translateY(-100%)' }, { transform: 'translateY(6.5%)', offset: .42, easing: 'ease-in-out' }, { transform: 'translateY(-2.4%)', offset: .7, easing: 'ease-in-out' }, { transform: 'none' }], { duration: 400 });
}
function slStopSpinAnim() { clearInterval(SL.spinTimer); SL.spinTimer = null; SL.cols.forEach((c, r) => { if (c.classList.contains('tourne')) slArrete(r); }); }

/* ---------- Résultat ---------- */
socket.on('sl-result', d => { SL.got = true; clearTimeout(SL.wd); slPlay(d); });
socket.on('error-message', () => { if (SL.busy && !SL.got) { clearTimeout(SL.wd); slUnlock(); slMsg(''); slAutoStop(); } });
async function slPlay(d) {
  SL.playing = true; SL.res = d; SL.unit = d.unit; slJpPaint();
  $('slProof').textContent = 'Hash de ce tour (engagé avant de jouer) : ' + d.hash + ' — la graine sera révélée à la fin du tour.';
  $('slSkip').classList.remove('hidden');
  try {
    if (d.buy) slSon.bigBanner();
    else {
      await slStopReels(d); slHighlight(d);
      if (d.base > 0) { slRun(d.base); slSon.win(slLevel(d.base)); await slSleep(d.chain.length ? 1300 : 350); if (!d.chain.length) await slPalier(d.base); }
    }
    for (const seg of d.chain) {
      if (seg.t === 'wheel') { if (!d.buy) { slDeclenche([SL_SW, SL_GS], d.gold ? '255 200 90' : '190 210 255'); await slSleep(900); } await slWheel(seg, d.buy ? '' : d.gold ? 'Une scie dorée ouvre la roue améliorée' : `${d.saws} scies`); }
      else { if (!d.buy) { slDeclenche([SL_HT], '255 170 70'); await slSleep(900); } await slBonusGame(seg, d.buy ? '' : `${d.hats} lanternes`); }
    }
  } catch (e) { console.error(e); }
  slEndRound(d);
}
function slDeclenche(quoi, c) { slSon.bigBanner(); SL.cells.forEach(el => { const ok = quoi.includes(+el.dataset.s); el.classList.toggle('glow', ok); el.classList.toggle('terne', !ok); if (ok) { const o = NlFx.place(el); NlFx.lueur(o, o.w * 1.3, c, .8); NlFx.etincelles(o, 14, c, 240); } }); }
async function slStopReels(d) {
  const wait0 = Math.max(0, 640 - (Date.now() - SL.t0)); if (wait0 && !SL.skip) await new Promise(r => setTimeout(r, SL.turbo ? wait0 * .5 : wait0));
  let hats = 0, saws = 0;
  for (let r = 0; r < 5; r++) {
    // suspense : il en manque peu pour une fonction → les derniers rouleaux ralentissent
    const slow = r >= 3 && (hats >= 4 || saws >= 2) && !SL.skip;
    if (slow) { slSon.tension(); const c = SL.cols[r], b = c.querySelector('.nl-b'); c.classList.add('tendu'); if (b && b._d) b._d.playbackRate = .72; SL.cells.forEach((el, i) => { const g = d.grid[i]; if (Math.floor(i / 3) < r && (g === SL_HT || g === SL_SW || g === SL_GS)) el.classList.add('glow'); }); }
    if (r > 0) await slSleep(slow ? 1050 : 230);
    for (let k = 0; k < 3; k++) slSetCell(r * 3 + k, d.grid[r * 3 + k]);
    slArrete(r); slSon.reelStop(r);
    for (let k = 0; k < 3; k++) { const i = r * 3 + k, g = d.grid[i], el = SL.cells[i]; if (g !== SL_HT && g !== SL_SW && g !== SL_GS) continue; if (g === SL_HT) { hats++; slSon.hat(hats - 1); } else { saws++; g === SL_GS ? slSon.gold() : slSon.saw(); } if (!SL.skip) setTimeout(() => { el.classList.add('pose'); const o = NlFx.place(el), c = g === SL_SW ? '200 215 255' : '255 175 80'; NlFx.lueur(o, o.w * .9, c, .45, .6); NlFx.etincelles(o, g === SL_GS ? 26 : 9, c, 190); }, 190); }
  }
  slStopSpinAnim(); await slSleep(330);
}
// les gains : tous ensemble, puis un par un tant qu'on ne relance pas
function slHighlight(d) {
  clearInterval(SL.cycle); const dans = (w, i) => { const r = Math.floor(i / 3); return r < w.len && (d.grid[i] === w.s || d.grid[i] === SL_WD); };
  const voir = L => SL.cells.forEach((el, i) => { const ok = L.some(w => dans(w, i)); el.classList.toggle('hit', ok); el.classList.toggle('terne', L.length > 0 && !ok); el.classList.remove('glow', 'pose'); });
  voir(d.wins); if (d.wins.length) SL.cells.forEach((el, i) => { if (d.wins.some(w => dans(w, i))) { const o = NlFx.place(el); NlFx.etincelles(o, 6, '255 215 150', 150); } });
  if (d.hats >= 6) d.grid.forEach((g, i) => { if (g === SL_HT) SL.cells[i].classList.add('glow'); });
  if (d.saws >= 3) d.grid.forEach((g, i) => { if (g === SL_SW || g === SL_GS) SL.cells[i].classList.add('glow'); });
  if (d.wins.length > 1 && !d.chain.length && !slCalme()) { let k = -1; SL.cycle = setInterval(() => { if (SL.busy && !SL.playing || SL.rows !== 3 || S.view !== 'sl') return; k = (k + 1) % (d.wins.length + 1); voir(k === d.wins.length ? d.wins : [d.wins[k]]); }, 1500); }
}

/* ---------- La Roue (l'image et cette liste vont ensemble : même ordre, dans le sens des aiguilles) ---------- */
const SL_WH = {
  1: ['bs', 'mini', 'mh', 'fs', 'up', 'bs', 'minor', 'mh', 'fs', 'ms', 'mini', 'bs', 'mh', 'major', 'fs', 'up', 'minor', 'grand'],
  2: ['sbs', 'major', 'smh', 'sfs', 'sms', 'sbs', 'grand', 'smh', 'sfs', 'major', 'sms', 'sbs', 'smh', 'super', 'sfs', 'grand']
};
const slWheelName = c => ({ bs: 'La Scie', mh: 'Mega Chapeau', ms: 'Le Manoir', fs: 'Tours gratuits', up: 'Roue améliorée', sbs: 'Super Scie', smh: 'Super Mega Chapeau', sms: 'Super Manoir', sfs: 'Super tours gratuits' }[c] || 'Jackpot ' + SL_JPN[c]);
async function slSpinWheelTo(lv, code) {
  const W = SL_WH[lv], n = W.length, st = 360 / n, idxs = W.map((c, i) => c === code ? i : -1).filter(i => i >= 0), idx = idxs[Math.floor(Math.random() * idxs.length)];
  const off = (Math.random() - .5) * st * .7, center = (idx + .5) * st, el = $('swhSvg'), pt = $('swhPtr');
  const Z = Math.ceil((SL.wrot + 1800 + center + off) / 360) * 360 - center - off, dur = SL.skip ? .1 : SL.turbo ? 2.4 : 5.2;
  slSon.wheelStart();
  el.style.transition = `transform ${dur}s cubic-bezier(.08,.72,.1,1)`; el.style.transform = `rotate(${Z}deg)`; SL.wrot = Z;
  let last = -1; const t0 = performance.now();
  await new Promise(res => {
    let fini = false; const fin = () => { if (!fini) { fini = true; res(); } }; setTimeout(fin, dur * 1000 + 260);
    const tick = () => {
      if (fini) return; if (SL.skip && performance.now() - t0 > 150) { el.style.transition = 'none'; return fin(); } // « Passer » pendant que la roue tourne
      const m = getComputedStyle(el).transform; let ang = 0; if (m && m !== 'none') { const v = m.match(/matrix\(([^)]+)\)/); if (v) { const [a, b] = v[1].split(',').map(Number); ang = Math.atan2(b, a) * 180 / Math.PI; } }
      const i = Math.floor((((-ang) % 360) + 360) % 360 / st); if (last !== -1 && i !== last) { slSon.wheelTick(.9 + Math.min(.5, (performance.now() - t0) / (dur * 1000) * .5)); pt.animate([{ transform: 'rotate(-13deg)' }, { transform: 'none' }], 130); }
      last = i; if (performance.now() - t0 < dur * 1000 + 80) requestAnimationFrame(tick); else fin();
    }; tick();
  });
}
async function slWheel(seg, sous) {
  const box = $('slWheel'); let cur = seg;
  while (cur) {
    await Promise.race([Promise.all([SlImg.charge('roue-' + cur.lv), SlImg.charge(cur.lv === 2 ? 't-roue2' : 't-roue')]), slSleep(2500)]);
    box.classList.remove('hidden'); box.classList.toggle('lv2', cur.lv === 2); $('swhTitle').innerHTML = SlImg.img(cur.lv === 2 ? 't-roue2' : 't-roue', '', cur.lv === 2 ? 'Roue améliorée' : 'La Roue du Loup');
    $('swhRes').innerHTML = `<small>${sous || (cur.lv === 2 ? 'Super bonus, Grand et Super jackpot' : 'Un bonus ou un jackpot')}</small>`; sous = '';
    SL.wrot %= 360; $('swhWrap').innerHTML = `<img id="swhSvg" src="${SlImg.src('roue-' + cur.lv)}" alt="" draggable="false" style="transform:rotate(${SL.wrot}deg)">`;
    await slSleep(700); await slSpinWheelTo(cur.lv, cur.wedge);
    const nm = slWheelName(cur.wedge), jp = SL_JPN[cur.wedge] != null, o = NlFx.place($('swhPtr')); if (!SL.skip) { NlFx.lueur(o, 120, '255 200 120', .7); NlFx.etincelles(o, 34, '255 205 130', 330); }
    if (cur.wedge === 'up') { slSon.wheelLand('up'); $('swhRes').innerHTML = `<b>${nm}</b><small>Un deuxième tour, avec les Super bonus</small>`; await slSleep(1600); cur = cur.next; continue; }
    if (jp) {
      const coins = Math.round(cur.pay * SL.unit); $('swhRes').innerHTML = `<b class="jp">Jackpot ${SL_JPN[cur.wedge]}</b><small>${fmtN(coins)} ${slJet()} ${slX(cur.pay)}</small>`; await slSleep(700); box.classList.add('hidden');
      slRun(cur.pay); await slJackpot(cur.wedge, coins); break;
    }
    slSon.wheelLand(cur.wedge); $('swhRes').innerHTML = `<b>${nm}</b><small>${SL_MODE[cur.next.mode][1]}</small>`; await slSleep(1700);
    box.classList.add('hidden'); await slBonusGame(cur.next); break;
  }
  box.classList.add('hidden');
}
async function slJackpot(k, coins) {
  slSon.jackpot(k); const j = $('slJp_' + k); if (j) j.classList.add('on'); if (SL.skip) return; const n = { mini: 1, minor: 2, major: 3, grand: 4, super: 5 }[k], t = k === 'super' ? 'jsuper' : k, a = $('slAnn'); await Promise.race([SlImg.charge('t-' + t), slSleep(600)]);
  a.innerHTML = `<div class="nl-annonce gros${n > 4 ? ' rouge' : ''}">${SlImg.img('jp-' + k, 'nl-medaille')}${SlImg.img('t-' + t, 'nl-t3', 'Jackpot ' + SL_JPN[k])}<b id="slCpt">0</b></div>`; a.classList.add('on');
  const o = NlFx.place($('slCab')); NlFx.pieces({ x: o.x, y: o.y + 20 }, 16 + n * 14, 560 + n * 60); NlFx.lueur(o, 260, '255 200 110', 1.1); NlFx.braises(14 * n); slSecoue(3 + n);
  await slCompter($('slCpt'), coins, 700 + n * 260); await slSleep(600 + n * 260); a.classList.remove('on'); await slSleep(230);
}

/* ---------- Un jeu bonus ---------- */
const slPlace = c => { const a = SL.cells[c].getBoundingClientRect(), b = $('slGrid').getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height }; };
// une case du village : terrain vide ou maison (1 paille, 2 bois, 3 brique)
function slPaintCell(i, lv, pop) {
  const el = SL.cells[i]; el.className = 'nl-c lot' + (lv ? ' m' + lv : ''); el.innerHTML = lv ? SlImg.img('maison-' + lv, 'nl-m' + (pop && !SL.skip ? ' batit' : ''), ['', 'Maison de paille', 'Maison de bois', 'Manoir de brique'][lv]) : '';
  if (lv && pop && !SL.skip) setTimeout(() => { const o = NlFx.place(el); NlFx.poussiere({ x: o.x, y: o.y + o.h * .32, w: o.w, h: 8 }, 4, lv === 1 ? '190 155 100' : '150 135 118', o.w * .5); if (lv === 3) { NlFx.lueur(o, o.w * .8, '255 150 80', .5, .6); NlFx.etincelles(o, 10, '255 170 90', 170); } }, 170);
}
// les cases sans maison (et celles où tombe une lanterne) tournent encore, puis s'arrêtent rouleau par rouleau
async function slBonusRoll(lv, R, hatSet) {
  if (SL.skip) return;
  const ovs = []; SL.cells.forEach((el, c) => { if (lv[c] === 0 || hatSet.has(c)) { const o = document.createElement('div'); o.className = 'nl-roule'; o.style.setProperty('--dec', (c * 3) % 8); o.innerHTML = '<i></i>'; el.appendChild(o); if (!slCalme()) o.firstChild.animate([{ transform: 'translateY(-50%)' }, { transform: 'none' }], { duration: 620, iterations: Infinity }); ovs.push([c, o]); } });
  const tm = setInterval(() => { if (!SL.skip) slSon.reelRoll(); }, 80); await slSleep(170);
  for (let r = 0; r < 5; r++) {
    await slSleep(R === 6 ? 120 : 150);
    ovs.forEach(([c, o]) => { if (Math.floor(c / R) === r) { if (SL.skip) o.remove(); else { o.classList.add('fin'); setTimeout(() => o.remove(), 210); } } });
    slSon.reelStop(r);
  }
  clearInterval(tm); await slSleep(200); ovs.forEach(([, o]) => o.remove());
}
// les lames : un vrai objet par scie, posé sur sa case de départ, qui roule ensuite vers la droite
function slLames(cells) { $('slGrid').querySelectorAll('.nl-lame').forEach(x => x.remove()); return cells.map(c => { const p = slPlace(c), o = document.createElement('div'), t = Math.min(p.w, p.h) * 1.02; o.className = 'nl-lame'; o.innerHTML = `${SlImg.img('lame')}<i></i>`; o.style.cssText = `width:${t}px;height:${t}px;transform:translate(${p.x + (p.w - t) / 2}px,${p.y + (p.h - t) / 2}px)`; o._c = c; o._t = t; $('slGrid').appendChild(o); return o; }); }
async function slSawSweep(seg, lv) { // les scies tracent leur route, colonne par colonne, et posent les maisons AVANT les tours
  $('slHudMid').textContent = 'Les scies tracent leur route…'; const R = seg.R, L = slLames(seg.saws);
  for (let j = 0; j < seg.sweep.length; j++) {
    const st = seg.sweep[j]; if (!st.saws.length) continue; slSon.sawCut();
    L.forEach(o => { const r0 = Math.floor(o._c / R); if (r0 > j) return; const c = j * R + o._c % R, p = slPlace(c); o.style.transform = `translate(${p.x + (p.w - o._t) / 2}px,${p.y + (p.h - o._t) / 2}px)`; if (!SL.skip) for (let q = 0; q < 3; q++) setTimeout(() => { const z = NlFx.place(o); NlFx.etincelles({ x: z.x, y: z.y + z.h * .42 }, 7, '255 190 110', 260, 500); NlFx.poussiere({ x: z.x - z.w * .2, y: z.y + z.h * .35, w: 12, h: 4 }, 1, '196 160 112', z.w * .42, -70); }, q * 90); });
    await slSleep(270);
    st.ups.forEach(up => { lv[up.c] = up.to; slPaintCell(up.c, up.to, true); });
    if (st.ups.length) slSon.frameUp(Math.max(...st.ups.map(x => x.to)));
    await slSleep(st.ups.length ? 420 : 240);
  }
  L.forEach(o => { o.classList.add('part'); setTimeout(() => o.remove(), 420); }); $('slHudMid').textContent = 'Les maisons sont posées !'; await slSleep(650); L.forEach(o => o.remove());
}
// Mega Chapeau : le chapeau géant tombe, se soulève et découvre les maisons
async function slChapeaux(seg, lv) {
  $('slHudMid').textContent = 'Tour de départ'; const g = $('slGrid'), L = seg.mega.map(b => { const a = slPlace(b.cells[0]), z = slPlace(b.cells[b.cells.length - 1]), o = document.createElement('div'); o.className = 'nl-chap'; o.innerHTML = SlImg.img('chapeau', '', 'Chapeau géant'); o.style.cssText = `left:${a.x}px;top:${a.y}px;width:${z.x + z.w - a.x}px;height:${z.y + z.h - a.y}px`; return [o, b]; });
  for (const [o] of L) { g.appendChild(o); slSon.megaHat(); setTimeout(() => { if (SL.skip) return; const p = NlFx.place(o); NlFx.poussiere({ x: p.x, y: p.y + p.h * .3, w: p.w, h: 14 }, 14, '170 150 128', p.w * .5); slSecoue(9); }, 300); await slSleep(720); }
  await slSleep(500);
  for (const [o, b] of L) { o.classList.add('leve'); b.cells.forEach(c => { lv[c] = 1; slPaintCell(c, 1, true); }); slSon.frameUp(1); await slSleep(520); }
  L.forEach(([o]) => o.remove());
}
async function slBonusGame(seg, sous) {
  const u = SL.unit, R = seg.R, M = SL_MODE[seg.mode], name = (seg.sup ? 'Super ' : '') + M[0], lv = seg.init.slice(), box = $('slBox');
  clearInterval(SL.cycle); ['t-' + M[2], 'souffle', 'maison-1', 'maison-2', 'maison-3', 't-souffle'].forEach(SlImg.charge); if (!SL.skip) NlFx.braises(30);
  box.classList.add('bonus'); box.classList.toggle('super', seg.sup); // la lune grossit, la forêt s'assombrit
  if (seg.sup) { slSon.superUp(); await slAnnonce({ t: 'super', alt: 'Super', sous: 'La grille passe à 30 cases', rouge: true }, 1500); }
  slSon.bigBanner(); await slAnnonce({ t: M[2], alt: M[0], sous: sous ? `${sous} : ${M[1].charAt(0).toLowerCase() + M[1].slice(1)}` : M[1], im: M[3] }, 1900);
  slBuildGrid(R); SL.cells.forEach((_, i) => slPaintCell(i, 0)); NlFx.taille();
  $('slHud').classList.remove('hidden'); let won = 0; const setW = () => { $('slBonusWin').textContent = fmtN(Math.round(won * u)); }; setW(); $('slLeft').textContent = '6'; $('slHudMid').textContent = name; if (!SL.run) slMsg({ fs: 'Pose des maisons avant l’arrivée du loup', bs: 'Chaque scie bâtit sur sa ligne', mh: 'Un chapeau géant, des maisons dessous', ms: 'Des manoirs tout de suite, les plus gros prix' }[seg.mode]); SLX.heart(true);
  if (seg.mode === 'mh') await slChapeaux(seg, lv);
  else {
    lv.forEach((x, i) => { if (x) slPaintCell(i, x, true); }); if (seg.mode === 'fs') slSon.frameUp(1);
    if (seg.saws.length) { slLames(seg.saws); slSon.saw(); }
    await slSleep(900); if (seg.sweep && seg.sweep.length) await slSawSweep(seg, lv);
  }
  for (const sp of seg.spins) {
    $('slHudMid').textContent = 'Les lanternes arrivent…'; await slBonusRoll(lv, R, new Set(sp.hats.concat(sp.touch)));
    const gl = sp.golds || []; sp.hats.forEach((c, k) => { const or = gl.includes(c), dr = document.createElement('div'); dr.className = 'nl-tombe' + (or ? ' or' : ''); dr.innerHTML = SlImg.img(or ? 'HTor' : 'HT', '', or ? 'Lanterne dorée' : 'Lanterne'); SL.cells[c].appendChild(dr); if (k < 6) setTimeout(() => slSon.lanternDrop(), k * 90); if (!SL.skip) setTimeout(() => { if (!dr.isConnected) return; const o = NlFx.place(dr); NlFx.lueur(o, o.w * (or ? 1.4 : 1), or ? '255 205 90' : '255 160 70', .55); NlFx.etincelles(o, or ? 22 : 8, '255 180 90', or ? 260 : 170); }, 200); if (or) setTimeout(() => slSon.goldHat(), 250 + k * 60); });
    if (!sp.hats.length) $('slHudMid').textContent = 'Aucune lanterne…'; else $('slHudMid').textContent = sp.hats.length + ' lanterne' + (sp.hats.length > 1 ? 's' : '') + (gl.length ? ', dont ' + gl.length + ' dorée' + (gl.length > 1 ? 's' : '') : '');
    await slSleep(sp.hats.length ? 680 : 350);
    SL.cells.forEach(el => el.querySelectorAll('.nl-tombe').forEach(x => x.remove()));
    for (const up of sp.ups) {
      if (up.credit) { won += up.credit; setW(); slRun(up.credit); const p = document.createElement('div'); p.className = 'nl-prix'; p.innerHTML = `<b>+${slCourt(up.credit * u)}</b><small>complet</small>`; SL.cells[up.c].appendChild(p); slSon.prize(up.credit); setTimeout(() => p.remove(), 900); await slSleep(160); continue; }
      if (up.re != null) { SL.cells[up.re].classList.add('renvoi'); await slSleep(220); SL.cells[up.re].classList.remove('renvoi'); }
      lv[up.c] = up.to; slPaintCell(up.c, up.to, true); slSon.frameUp(up.to); if (sp.ups.length < 7) await slSleep(150);
    }
    $('slLeft').textContent = sp.left; if (sp.extra) { slSon.extra(); $('slHudMid').innerHTML = '<b>1 tour de plus</b>'; $('slLeft').animate([{ transform: 'scale(1.9)' }, { transform: 'none' }], 420); }
    await slSleep(sp.ups.length ? 450 : 200);
  }
  SLX.heart(false); const roues = await slSouffle(seg, setW, x => { won += x; });
  for (const h of roues) { await slAnnonce({ alt: 'Un manoir offre un tour de roue', im: 'roue-1' }, 1400); await slWheel(h.w, 'Offert par un manoir de brique'); setW(); box.classList.add('bonus'); }
  // total du bonus (les roues éventuelles sont déjà ajoutées à SL.run)
  $('slBonusWin').textContent = fmtN(Math.round(seg.total * u)); $('slHudMid').textContent = 'Bonus terminé'; slSon.win(slLevel(seg.total));
  if (seg.total >= 5) await slPalier(seg.total); else await slAnnonce({ alt: 'Total du bonus', sous: `<b>${fmtN(Math.round(seg.total * u))}</b> ${slJet()}` }, 1700);
  box.classList.remove('bonus', 'super'); $('slHud').classList.add('hidden'); slBuildGrid(3);
}
/* ---------- Le loup souffle : il sort de la brume, hurle, puis arrache les maisons une par une ---------- */
async function slSouffle(seg, setW, ajoute) {
  const u = SL.unit, L = $('slLoup'), roues = []; $('slHudMid').textContent = 'Quelque chose approche…'; slShowStage();
  if (!SL.skip) {
    await SlImg.charge('souffle'); L.classList.add('la'); await slSleep(700); L.classList.add('hurle'); slSon.howl(); await slAnnonce({ t: 'souffle', alt: 'Le loup souffle', sous: 'Chaque maison cache un prix' }, 1500);
    L.classList.remove('hurle'); L.classList.add('aspire'); await slSleep(420); L.classList.remove('aspire'); L.classList.add('souffle'); slSon.huff();
  }
  const gueule = () => { const a = NlFx.place(L); return { x: a.x + a.w * .30, y: a.y + a.h * .14 }; }, vent = ms => { if (!SL.skip) NlFx.vent(gueule(), NlFx.place($('slGrid')), SL.turbo ? ms * .5 : ms); };
  vent(1500); $('slGrid').classList.add('vent'); await slSleep(900); let dernier = 0;
  for (const h of seg.reveal) {
    if (h.lv !== dernier) { dernier = h.lv; $('slHudMid').textContent = SL_HNAME[h.lv]; slSon.collapse(1.2); L.classList.remove('souffle'); void L.offsetWidth; L.classList.add('souffle'); vent(1400); slSecoue(h.lv * 3); await slSleep(500); }
    const el = SL.cells[h.c], im = el.querySelector('.nl-m'); slSon.collapse(.5); vent(420);
    if (!SL.skip) { const o = NlFx.place(el); if (im) im.classList.add('secoue'); await slSleep(h.lv === 3 ? 380 : 170); NlFx.eclate(o, h.lv, h.lv === 3 ? 15 : h.lv === 2 ? 11 : 13); if (h.lv === 3) slSecoue(5); }
    if (im) { im.classList.remove('secoue'); im.classList.add('envole'); } el.classList.add('ruine');
    const p = document.createElement('div'), k = h.jp === 'mini2' ? 'mini' : h.jp; p.className = 'nl-prix' + (h.jp ? ' jp' : h.wheel ? ' ro' : h.mult >= 20 ? ' fort' : '');
    p.innerHTML = h.wheel ? `${SlImg.img('roue-1')}<small>Tour de roue</small>` : h.jp ? `${SlImg.img('jp-' + k)}<b>${slCourt(h.mult * u)}</b><small>${SL_JPN[h.jp]}</small>` : `<b>${slCourt(h.mult * u)}</b><small>${slX(h.mult)}</small>`;
    el.appendChild(p); if (!h.wheel) { ajoute(h.mult); setW(); slRun(h.mult); }
    if (h.jp) { if (k === 'mini') { slSon.jackpot(k); const j = $('slJp_' + k); if (j) j.classList.add('on'); if (!SL.skip) NlFx.pieces(NlFx.place(el), 18, 460); await slSleep(1300); } else await slJackpot(k, Math.round(h.mult * u)); }
    else if (h.wheel) { slSon.bigBanner(); if (!SL.skip) NlFx.lueur(NlFx.place(el), 110, '255 200 110', .7); await slSleep(700); roues.push(h); }
    else { slSon.prize(h.mult); if (h.mult >= 20 && !SL.skip) { const o = NlFx.place(el); NlFx.lueur(o, o.w * 1.3, '255 200 110', .7); NlFx.pieces(o, 10, 380); } await slSleep(h.lv === 3 ? 520 : h.lv === 2 ? 300 : 180); }
  }
  $('slGrid').classList.remove('vent'); await slSleep(700); L.className = 'nl-loup'; return roues;
}

/* ---------- Fin du tour, quitte ou double, encaissement ---------- */
function slEndRound(d) {
  SL.playing = false; $('slSkip').classList.add('hidden'); $('slWheel').classList.add('hidden'); $('slAnn').classList.remove('on'); $('slLoup').className = 'nl-loup'; $('slHud').classList.add('hidden'); $('slBox').classList.remove('bonus', 'super'); SLX.heart(false);
  if (SL.rows !== 3 || !SL.cells.length || d.chain.length || d.buy) slBuildGrid(3);
  if (d.grid) { d.grid.forEach((g, i) => slSetCell(i, g)); slHighlight(d); if (d.chain.length) SL.cells.forEach(el => el.classList.remove('terne')); } else if (d.buy) SL.cells.forEach((_, i) => slSetCell(i, slRand() % 11));
  SL.pending = d.payout; SL.active = d.payout > 0; SL.g = 0;
  if (d.payout > 0) {
    slMsg(`Gain <b>${fmtN(d.payout)}</b>${slJet()}<small>${slX(d.payout / d.cost)}</small>`, 'gain'); if (d.mult >= 3) SLX.win(slLevel(d.mult));
    slGambleShow();
  } else slMsg('Pas de gain cette fois', 'rien');
  SL.busy = false; $('slSpinBtn').disabled = false; slAutoNext();
  if (SL.endData) { const e = SL.endData; SL.endData = null; slEnd(e); }
}
function slGambleShow(keepCard) {
  const can = SL.pending > 0 && SL.g < 5;
  $('slGamble').classList.remove('hidden'); $('slGpend').innerHTML = fmtN(SL.pending) + slJet(); $('slGnext').innerHTML = can ? fmtN(SL.pending * 2) + slJet() : '—';
  $('slGladder').innerHTML = ['×2', '×4', '×8', '×16', '×32'].map((x, i) => `<i class="${i < SL.g ? 'fait' : i === SL.g && can ? 'ici' : ''}">${x}</i>`).join('');
  if (!keepCard) $('slGcard').innerHTML = Kit.carte3d(null, null, { dos: 'nuit', taille: 58 });
  document.querySelectorAll('#slGamble .nl-qd-c').forEach(b => { b.disabled = !can; });
  $('slGtake').disabled = !(SL.pending > 0); // « Encaisser » redevient cliquable après un double réussi
  $('slGnote').textContent = SL.g >= 5 ? 'Maximum atteint : encaisse ton gain !' : 'Devine la couleur de la carte pour doubler, jusqu’à ×32. Sinon, ton gain est encaissé tout seul au prochain tour.';
}
function slGamble(color) { if (!SL.active) return; document.querySelectorAll('#slGamble button').forEach(b => { b.disabled = true; }); $('slGcard').innerHTML = Kit.carte3d(null, null, { dos: 'nuit', taille: 58 }); SLX.gambleCard(); socket.emit('sl-gamble', { roomCode: S.code, color }); }
function slCollect() { if (!SL.active) return; document.querySelectorAll('#slGamble button').forEach(b => { b.disabled = true; }); socket.emit('sl-collect', { roomCode: S.code }); }
socket.on('sl-gamble-res', d => {
  const c = $('slGcard'); Kit.revele(c.firstElementChild, d.rank, [1, 2, 0, 3][d.suit]); // le serveur compte cœur, carreau, pique, trèfle ; le kit pique, cœur, carreau, trèfle
  if (d.ok) { SL.pending = d.pending; SL.g = d.g; setTimeout(() => { SLX.gambleWin(); slMsg(`Bien vu ! Gain en attente <b>${fmtN(d.pending)}</b>${slJet()}`, 'gain'); NlFx.etincelles(NlFx.place(c), 26, '255 210 130', 260); }, 260); setTimeout(() => { if (SL.active && !SL.busy) slGambleShow(true); }, 800); }
  else { SLX.gambleLose(); slMsg('Mauvaise couleur, le gain est perdu', 'rien'); }
});
function slEnd(d) {
  SL.active = false; setTimeout(() => { if (!SL.active) $('slGamble').classList.add('hidden'); }, d.how === 'lost' ? 1100 : 0);
  if (d.how === 'collect' && !SL.busy) { slMsg(`Encaissé <b>+${fmtN(d.win)}</b>${slJet()}`, 'gain'); SLX.coinRun(8, .06); }
  SL.hist.unshift({ ok: d.win > 0, txt: d.win > 0 ? '+' + fmtN(d.win) : '0' }); SL.hist.length = Math.min(SL.hist.length, 30);
  setH($('slHist'), SL.hist.map(h => `<div class="history-pill ${h.ok ? 'cr-win' : 'cr-lose'}">${h.txt}</div>`).join(''));
  const p = d.proof; $('slProof').textContent = `Graine révélée : ${p.seed} (SHA-256 = ${p.hash}) — chaque valeur du tour = HMAC-SHA256(graine, "slot:${p.n}:i") ÷ 2^52, i = 0, 1, 2… dans l’ordre du moteur. Prochain hash : ${d.nextHash}`;
}
socket.on('sl-end', d => { if (SL.playing || (SL.busy && d.how === 'lost')) SL.endData = d; else slEnd(d); }); // un tour perdu n'est noté qu'une fois les rouleaux arrêtés
socket.on('sl-hash', d => {
  if (d.buy) SL.buy = [null, ...d.buy]; if (d.jp) SL.jp = d.jp; slJpPaint();
  if (!SL.playing) $('slProof').textContent = 'Hash du prochain tour (graine engagée) : ' + d.hash;
  if (d.active && !SL.playing) { SL.active = true; SL.pending = d.pending; SL.unit = d.unit; SL.g = d.g; slMsg(`Gain en attente <b>${fmtN(d.pending)}</b>${slJet()}`, 'gain'); slGambleShow(); }
});

socket.on('game-session-ended', () => { if (SL.inited) slLeave(); }); // fin de partie en plein bonus : silence, place au podium

/* ---------- Tours automatiques (nombre choisi ou infini) ---------- */
function slAutoLabel() { const b = $('slAutoBtn'); b.classList.toggle('on', SL.autoOn); b.setAttribute('aria-pressed', SL.autoOn); b.title = SL.autoOn ? 'Arrêter les tours automatiques' : 'Tours automatiques'; b.innerHTML = SL.autoOn ? Kit.icone('stop', 20) + '<small>' + (SL.auto === Infinity ? 'Stop' : SL.auto) + '</small>' : Kit.icone('auto', 20) + '<small>Auto</small>'; }
function slAutoToggle() { if (SL.autoOn) return slAutoStop(); $('slAutoPanel').classList.toggle('hidden'); }
function slAutoStart(n) { $('slAutoPanel').classList.add('hidden'); SL.autoOn = true; SL.auto = n; slAutoLabel(); if (!SL.busy) slAutoNext(true); }
function slAutoStop() { SL.autoOn = false; SL.auto = 0; clearTimeout(SL.autoT); const b = $('slAutoBtn'); if (b) slAutoLabel(); }
function slAutoNext(now) {
  if (!SL.autoOn) return;
  clearTimeout(SL.autoT);
  SL.autoT = setTimeout(() => {
    if (!SL.autoOn || SL.busy) return;
    const amount = parseInt($('slBet').value) || 0;
    if (amount <= 0) return slAutoStop();
    if (S.balance + (SL.active ? SL.pending : 0) < amount) { slAutoStop(); slMsg('Auto arrêté : solde insuffisant', 'rien'); return; }
    if (SL.auto <= 0) return slAutoStop();
    if (SL.auto !== Infinity) SL.auto--;
    slAutoLabel(); if (SL.auto === 0 && SL.autoOn) SL.lastAuto = true;
    slSpin();
  }, now ? 50 : (SL.turbo ? 450 : 1100));
}
/* ---------- Règles (mêmes valeurs que PAY × PAY_SCALE dans slot.js) ---------- */
function slRegles() {
  const G = [[['WO'], .54, 2.025, 6.75], [['VA'], .405, 1.35, 4.5], [['OW'], .225, .81, 2.7], [['CF'], .135, .54, 1.8], [['CD'], .09, .36, 1.125], [['A', 'K', 'Q', 'J'], .072, .27, .9], [['TE', 'NE'], 0, .18, .675]], f = x => x ? slX(x) : '';
  $('slRules').innerHTML = `<p>3 symboles identiques ou plus, sur des rouleaux qui se suivent depuis la gauche : il y a 243 façons de gagner. La pleine lune remplace les symboles du tableau, sur les rouleaux 2, 3 et 4.</p>
    <table><thead><tr><th></th><th>3</th><th>4</th><th>5</th></tr></thead><tbody>${G.map(([k, a, b, c]) => `<tr><td>${k.map(x => SlImg.img(x, '', SlImg.nom(x))).join('')}</td><td>${f(a)}</td><td>${f(b)}</td><td>${f(c)}</td></tr>`).join('')}</tbody></table><p>Gain par façon, en multiple de la mise.</p>
    <h5>Les bonus</h5><ul>
    <li>${SlImg.img('HT')}<span><b>6 lanternes ou plus : les tours gratuits.</b> 6 tours. Chaque lanterne pose une maison ou l'améliore : paille, bois, puis brique. Une lanterne dorée améliore de deux niveaux. 3 lanternes dans un tour en offrent un de plus.</span></li>
    <li>${SlImg.img('SW')}<span><b>3 scies ou plus : la roue.</b> Elle donne La Scie, Mega Chapeau, Le Manoir, les tours gratuits, un jackpot ou la roue améliorée.</span></li>
    <li>${SlImg.img('GS')}<span><b>Une scie dorée parmi elles : la roue améliorée.</b> Super bonus sur 30 cases, Major, Grand ou Super jackpot.</span></li>
    <li>${SlImg.img('maison-3')}<span><b>À la fin, le loup souffle.</b> Chaque maison montre son prix : moins d'une mise pour la paille, jusqu'à ×3 pour le bois, jusqu'à ×94 pour la brique. Une maison de bois ou de brique peut cacher un jackpot, et la brique un tour de roue pendant les tours gratuits.</span></li></ul>
    <p>Jackpots : Mini ×20, Minor ×100, Major ×1 000, Grand ×5 000, Super ×7 500. Gain maximum : ×7 500. Retour au joueur : 99 %. Le quitte ou double est à une chance sur deux.</p>`;
}
/* ---------- Achat de bonus ---------- */
function slBuyOpen() {
  if (SL.busy) return; slAutoStop(); const u = parseInt($('slBet').value) || 0; if (u <= 0) return slToast('Entre une mise valide !');
  const desc = ['', 'Un tour de roue : un bonus ou un jackpot', '6 maisons de paille tout de suite, et 6 tours', 'Super bonus sur 30 cases, Grand ou Super jackpot'], ic = ['', 'roue-1', 'HT', 'roue-2'];
  $('slBuyModal').innerHTML = `<h4>Acheter un bonus</h4><p>Prix pour une mise de ${fmtN(u)}. Même rentabilité que le jeu normal : 99 %.</p>` +
    [1, 2, 3].map(k => { const B = SL.buy[k], cost = Math.round(B.price * u), ok = S.balance >= cost; return `<button type="button" class="nl-ach" ${ok ? '' : 'disabled'} onclick="slBuy(${k})">${SlImg.img(ic[k])}<span><b>${esc(B.n)}</b><small>${desc[k]}</small></span><span class="px">${slCourt(cost)}${slJet()}<small>${slX(B.price)}</small></span></button>`; }).join('') +
    '<button type="button" class="cz-btn cz-btn--ghost cz-btn--block" onclick="slBuyClose()">Fermer</button>';
  $('slBuyBack').classList.remove('hidden');
}
function slBuyClose() { $('slBuyBack').classList.add('hidden'); }
function slBuy(k) { slBuyClose(); slSpin(k); }
Object.assign(window, { slAutoToggle, slAutoStart, slInit, slLeave, slSpin, slSkip, slTurboToggle, slGamble, slCollect, slBuyOpen, slBuyClose, slBuy });
