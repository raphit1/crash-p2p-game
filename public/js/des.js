'use strict';
/* =====================================================================
   DES.JS — les Dés (#dc-screen) : quatre dés à dix faces en résine rubis sur une piste de feutre et de cuir
   Le serveur tire le nombre (0,00 à 99,99). Les deux grands dés montrent l'entier, les deux petits les centièmes.
   Tout est en images déjà rendues (img/dc/repos.webp : 10 chiffres × 4 places), dessinées sur un simple canvas 2D.
   Ne pas remettre de lancer de rayons en direct ici : l'ancienne version bloquait la carte graphique de certains PC.
   ===================================================================== */
const Des3D = (() => {
  const IMG = '/img/dc/', V = (document.currentScript.src.split('?')[1] || '').replace(/^/, '?'), IW = 1080, IH = 864, C = 250;
  const CASES = [[50, 345], [307, 345], [570, 355], [775, 355]]; // coin haut gauche de chaque dé dans l'image de la piste
  const FORME = [[[.5, 0], [.97, .3], [.97, .44], [.52, .94], [.45, .94], [.01, .44], [.02, .3]], [[.5, .01], [.95, .33], [.95, .45], [.52, .94], [.45, .94], [.02, .47], [.03, .35]], [[.5, .06], [.87, .36], [.87, .48], [.52, .84], [.47, .84], [.13, .48], [.13, .38]], [[.5, .06], [.87, .36], [.87, .48], [.52, .84], [.47, .84], [.13, .48], [.13, .38]]]; // contour du dé dans sa case
  const charge = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src + V; });

  /** Monte la scène dans une boîte. o.arrive(chiffres) à la fin d'un jet, o.roule() au départ. */
  function monte(boite, o = {}) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.className = 'dc-toile'; boite.prepend(cv);
    let piste = null, repos = null, vivant = false, vue = null, W = 0, H = 0, raf = 0, cible = [4, 7, 3, 2], jeu = null, eclat = 0, eclatVers = 0;
    function mesure() { // la piste couvre la boîte, la rangée de dés reste aux deux tiers de la hauteur
      const r = boite.getBoundingClientRect(); if (!r.width) return false; W = r.width; H = r.height; const e = Math.max(W / IW, H / IH), w = W / (IW * e), h = H / (IH * e), yDes = (CASES[1][1] + C / 2) / IH;
      vue = { x: (1 - w) / 2, y: Math.max(0, Math.min(1 - h, yDes - h * Math.max(.47, Math.min(.60, .47 + (H / W - .58) * .6)))), w, h };
      const k = Math.min(2, devicePixelRatio || 1), a = Math.round(W * k), b = Math.round(H * k); if (cv.width !== a || cv.height !== b) { cv.width = a; cv.height = b; } return true;
    }
    function trace(t) {
      if (!piste || !repos || (!vue && !mesure())) return; const e = cv.width / (vue.w * IW), c = C * e; g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high';
      g.drawImage(piste, vue.x * IW, vue.y * IH, vue.w * IW, vue.h * IH, 0, 0, cv.width, cv.height);
      CASES.forEach(([X, Y], i) => {
        const x = (X - vue.x * IW) * e, y = (Y - vue.y * IH) * e; let k = 1, ch = cible[i];
        if (jeu) { if (jeu.prend) k = 0; else { k = Math.min(1, Math.max(0, (t - jeu.t0) / jeu.d[i])); if (k < .86) ch = (cible[i] + 1 + Math.floor((t - jeu.t0) / 55) * 3) % 10; } }
        if (jeu && jeu.prend) { const q = Math.min(1, (t - jeu.t0) / 170); if (q >= 1) return; k = 1 - q; }
        if (k >= 1) return void g.drawImage(repos, ch * C, i * C, C, C, x, y, c, c);
        const r = Math.pow(1 - k, 2), saut = Math.abs(Math.sin(k * 8)) * r * c * .7, cx = x + c / 2 + r * c * (1.3 - i * .7), cy = y + c * .45 + r * c * 3.2, ech = 1 + saut / c * .25;
        g.save(); g.globalAlpha = .4; g.fillStyle = '#000'; g.beginPath(); g.ellipse(cx, cy + c * .3, c * .36, c * .13, 0, 0, 7); g.fill(); g.restore();
        g.save(); g.translate(cx, cy - saut); g.rotate((i % 2 ? -1 : 1) * r * 7); g.scale(ech, ech); g.beginPath(); FORME[i].forEach(([u, v], n) => g[n ? 'lineTo' : 'moveTo']((u - .5) * c, (v - .45) * c)); g.closePath(); g.clip(); g.drawImage(repos, ch * C, i * C, C, C, -c / 2, -c * .45, c, c); g.restore();
      });
      if (eclat > .01) { const y = (CASES[1][1] + C / 2 - vue.y * IH) * e, l = g.createRadialGradient(cv.width / 2, y, 0, cv.width / 2, y, cv.width * .5); l.addColorStop(0, `rgba(255,190,90,${.26 * eclat})`); l.addColorStop(1, 'rgba(255,190,90,0)'); g.globalCompositeOperation = 'lighter'; g.fillStyle = l; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = 'source-over'; }
    }
    function image(t) {
      raf = 0; if (!vivant) return; let bouge = false; if (jeu && !jeu.t0) jeu.t0 = t;
      if (jeu) { bouge = true; if (jeu.prend) { if (jeu.suite && t - jeu.t0 >= 170) { const c = jeu.suite; demarre(c, t); } } else if (t - jeu.t0 >= jeu.d[3]) { const c = jeu.c; jeu = null; if (o.arrive) o.arrive(c); } }
      if (Math.abs(eclat - eclatVers) > .01) { eclat += (eclatVers - eclat) * .14; bouge = true; } else eclat = eclatVers;
      trace(t); if ((bouge && !(jeu && jeu.prend && !jeu.suite && t - jeu.t0 > 200)) || jeu && !jeu.prend) go(); // en attente du serveur : rien ne tourne pour rien
    }
    const go = () => { if (!raf && vivant) raf = requestAnimationFrame(image); };
    function demarre(c, t) { cible = c; jeu = { c, t0: t || 0, d: [560, 680, 790, 900] }; eclat = 0; if (o.roule) o.roule(); go(); }
    const api = {
      pret: null,
      ouvre() { vivant = true; mesure(); jeu = null; eclat = eclatVers = 0; trace(0); },
      ferme() { vivant = false; cancelAnimationFrame(raf); raf = 0; jeu = null; },
      /** le joueur ramasse les dés (en attendant la réponse du serveur) */
      prend() { eclatVers = 0; if (!vivant || Kit.calme()) return; jeu = { prend: true, t0: 0 }; go(); },
      /** le résultat est connu : [dizaines, unités, dixièmes, centièmes] */
      lance(c) {
        if (!vivant || Kit.calme()) { cible = c; jeu = null; if (vivant) trace(0); setTimeout(() => { if (o.arrive) o.arrive(c); }, 120); return; }
        if (jeu && jeu.prend) { jeu.suite = c; go(); } else demarre(c);
      },
      /** repose tout de suite les dés sur un nombre */
      pose(c) { cible = c; jeu = null; if (vivant) trace(0); },
      eclaire(v) { eclatVers = v; if (vivant) { if (Kit.calme()) { eclat = v; trace(0); } else go(); } }, enJeu: () => !!jeu, bascule() { if (vivant) trace(0); }, cv
    };
    new ResizeObserver(() => { if (vivant && mesure() && !jeu) trace(0); }).observe(boite);
    api.pret = Promise.all([charge(IMG + 'piste.webp'), charge(IMG + 'repos.webp')]).then(([p, r]) => { piste = p; repos = r; if (vivant) { mesure(); trace(0); } boite.classList.add('pret'); });
    return api;
  }
  return { monte };
})();

/* ---------- Le jeu : réglage de la chance, lancer, résultat ---------- */
const DC = { mise: null, scene: null, chance: 49.5, vol: false, res: null, solde: null, t: 0, hist: [] };
const dcFr = (v, d = 2) => Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const dcX = v => '×' + (v >= 1000 ? Math.round(v).toLocaleString('fr-FR') : dcFr(v));
const dcEtat = () => { const chance = Math.round(Math.max(.01, Math.min(98, DC.chance)) * 100) / 100, over = !!S.dcOver, mult = Math.round(.985 / chance * 100 * 10000) / 10000; return { chance, over, mult, amount: DC.mise ? DC.mise.valeur() : 0, seuil: over ? (9999 - Math.round(chance * 100)) / 100 : chance }; }; // mêmes formules que le serveur
function dcPaint(sauf) {
  const e = dcEtat(), pos = e.over ? 100 - e.chance : e.chance, r = $('dcRegle').style, gain = Math.floor(e.amount * e.mult);
  r.setProperty('--p', pos); r.setProperty('--a', e.over ? pos : 0); r.setProperty('--b', e.over ? 100 : pos);
  [['dcUnder', false], ['dcOver', true]].forEach(([i, o]) => { $(i).classList.toggle('on', e.over === o); $(i).setAttribute('aria-pressed', e.over === o); });
  $('dcUnder').querySelector('b').textContent = dcFr(e.chance); $('dcOver').querySelector('b').textContent = dcFr((9999 - Math.round(e.chance * 100)) / 100);
  const s = $('dcSlider'); if (sauf !== s) s.value = pos; s.setAttribute('aria-valuetext', `${dcFr(e.chance)} % de chances`);
  if (sauf !== $('dcChance')) $('dcChance').value = e.chance; $('dcMult').textContent = dcX(e.mult);
  setH($('dcRollBtn'), `<span>Lancer les dés</span><small>${e.amount ? `${fmtN(e.amount)} pour toucher ${fmtN(gain)}` : 'Choisis ta mise'} ${Kit.icone('jeton', 15)}</small>`);
  if (!DC.vol && !$('dcStatus').dataset.r) $('dcStatus').innerHTML = `<span>${e.over ? 'Gagné au-dessus de' : 'Gagné en dessous de'} <b>${dcFr(e.seuil)}</b></span>`;
}
function dcInit() {
  if (!S.dcInited) {
    S.dcInited = true; S.dcOver = false; DC.mise = Kit.mise($('dcMise'), { id: 'dcBet', defaut: 50, onChange: () => dcPaint() });
    const cote = o => { if (S.dcOver === o) return; S.dcOver = o; dcOublie(); dcPaint(); }; $('dcUnder').onclick = () => cote(false); $('dcOver').onclick = () => cote(true);
    const s = $('dcSlider'), c = $('dcChance'); let cran = 0;
    s.addEventListener('input', () => { const v = Math.max(S.dcOver ? 2 : 1, Math.min(S.dcOver ? 99 : 98, +s.value)); if (v !== +s.value) s.value = v; DC.chance = S.dcOver ? 100 - v : v; dcOublie(); dcPaint(s); const n = Math.round(+s.value / 2); if (n !== cran) { cran = n; Sons.joue('tic', { v: .22, vitesse: 1.5 }); } });
    ['pointerdown', 'pointerup', 'pointercancel', 'blur'].forEach(ev => s.addEventListener(ev, () => $('dcRegle').classList.toggle('tenu', ev === 'pointerdown')));
    c.addEventListener('input', () => { const v = parseFloat(c.value.replace(',', '.')); if (v > 0) { DC.chance = v; dcOublie(); dcPaint(c); } }); c.addEventListener('blur', () => dcPaint()); c.addEventListener('focus', () => c.select()); c.addEventListener('keydown', e => { if (e.key === 'Enter') c.blur(); });
    const suite = window.soldeVers; if (suite) window.soldeVers = v => { if (DC.vol && S.view === 'dc') DC.solde = v; else suite(v); }; // le solde ne bouge à l'écran qu'une fois les dés arrêtés
    Bus.sur('vue', v => { if (v === 'dc') return; dcFini(true); if (DC.scene) DC.scene.ferme(); }); Bus.sur('leger', () => { if (S.view === 'dc' && DC.scene) DC.scene.bascule(); });
    DC.scene = Des3D.monte($('dcScene'), { arrive: () => dcFini(), roule: () => { Sons.joue('des_roule', { delai: .06 }); } });
  }
  dcPaint(); DC.scene.ouvre(); socket.emit('pf-hash', { roomCode: S.code });
}
const dcOublie = () => { const s = $('dcStatus'); if (s.dataset.r) { delete s.dataset.r; s.className = 'dc-dit'; $('dcRegle').classList.remove('vu'); DC.scene.eclaire(0); } }; // on change un réglage : le dernier résultat s'efface
function dcRoll() {
  const e = dcEtat(); if (!e.amount) return czToast('Entre une mise valide.'); if (e.amount > S.balance) { Sons.joue('refus', { v: .6 }); return czToast('Pas assez de jetons.'); }
  if (DC.vol) { if (!DC.res) return; dcFini(); } // les dés roulent encore : on montre le résultat et on relance
  dcOublie(); DC.vol = true; DC.res = null; DC.solde = null; $('dcStatus').innerHTML = ''; $('dcScene').classList.add('roule'); Sons.joue('des_secoue', { v: .55, vitesse: 1.25 }); DC.scene.prend();
  socket.emit('dc-roll', { roomCode: S.code, amount: e.amount, chance: e.chance, over: e.over }); clearTimeout(DC.t); DC.t = setTimeout(() => { if (DC.vol && !DC.res) dcFini(true); }, 6000); // coupure réseau : on ne reste jamais bloqué
}
socket.on('error-message', () => { if (DC.vol && !DC.res) dcFini(true); });
socket.on('dc-result', d => {
  $('dcProof').innerHTML = `Graine révélée : <code>${esc(d.proof.seed)}</code><br>Son empreinte SHA-256, publiée avant le lancer : <code>${esc(d.proof.hash)}</code><br>Résultat = HMAC-SHA256(graine, « dice:${d.proof.n} ») ÷ 2^52.<br>Prochaine empreinte : <code>${esc(d.nextHash)}</code>`;
  const n = Math.round(d.roll * 100), c = [1000, 100, 10, 1].map(p => Math.floor(n / p) % 10); if (S.view !== 'dc' || !DC.vol) { DC.res = d; DC.vol = true; if (DC.scene) DC.scene.pose(c); return dcFini(true); }
  DC.res = d; DC.chiffres = c; DC.scene.lance(c); setTimeout(() => { if (DC.res === d) dcFini(); }, 3200); // onglet au ralenti : le résultat arrive quand même
});
// les dés sont arrêtés
function dcFini(muet) {
  if (!DC.vol) return; const d = DC.res; DC.vol = false; DC.res = null; clearTimeout(DC.t); $('dcScene').classList.remove('roule');
  if (DC.solde !== null) { const v = DC.solde; DC.solde = null; if (window.soldeVers) soldeVers(v); }
  if (!d) { DC.scene.pose(DC.chiffres || [4, 7, 3, 2]); return dcPaint(); }
  DC.hist.unshift({ g: d.win, n: d.roll }); DC.hist.length = Math.min(DC.hist.length, 24); setH($('dcHist'), DC.hist.map((h, i) => `<i class="${h.g ? 'oui' : 'non'}${i ? '' : ' neuf'}" title="${h.g ? 'Gagné' : 'Perdu'}">${dcFr(h.n)}</i>`).join(''));
  const s = $('dcStatus'), r = $('dcRegle'); s.dataset.r = 1; s.className = 'dc-dit vu ' + (d.win ? 'oui' : 'non'); s.innerHTML = `<strong>${dcFr(d.roll)}</strong><span>${d.win ? `<b>+${fmtN(d.net)}</b> ${Kit.icone('jeton', 17)}` : `Il fallait ${d.over ? 'plus' : 'moins'} de ${dcFr(d.target)}`}</span>`;
  r.style.setProperty('--r', d.roll); r.classList.remove('vu', 'oui', 'non'); r.offsetWidth; r.classList.add('vu', d.win ? 'oui' : 'non'); DC.scene.eclaire(d.win ? 1 : 0);
  if (muet === true) return; if (!d.win) return Sons.joue('perte', { v: .8 });
  Sons.joue(d.mult < 3 ? 'gain_petit' : d.mult < 10 ? 'gain_moyen' : d.mult < 50 ? 'gain_gros' : 'gain_enorme'); if (d.mult >= 1.5) Kit.pieces(s, null, Math.min(22, 5 + Math.round(d.mult)));
}
