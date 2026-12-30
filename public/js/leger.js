'use strict';
/* =====================================================================
   LEGER.JS — qualité graphique : Automatique · Complet · Léger (chargé en tout premier)
   Léger = classe « leger » sur <html> : plus de WebGL, de particules, de flou ni d'animations de fond ;
   les jeux gardent leurs images. Le reste du code demande : Leger.actif()
   Automatique : on compte les vraies images par seconde pendant 3 s (dans le menu, puis dans les premiers
   jeux ouverts) ; deux mesures de suite sous 40 i/s et on passe en Léger, avec un petit message. Un téléphone bridé à 30 i/s bien
   réguliers (économie d'énergie de l'iPhone) n'est pas un téléphone lent. Le verdict est oublié au bout de deux semaines.
   Réglage gardé sur l'appareil. Changement en direct annoncé par Bus.dit('leger', vrai/faux).
   ===================================================================== */
const Leger = (() => {
  const H = document.documentElement, CLE = 'graphismes', SEUIL = 40, OUBLI = 14 * 864e5; let e = { choix: 'auto', lent: false }, enCours = false, mesures = 0; const vus = new Set();
  try { const v = JSON.parse(localStorage.getItem(CLE)); if (v) e = Object.assign(e, v); else if (JSON.parse(localStorage.getItem('cfgV1') || '{}').rm) e.choix = 'leger'; } catch (x) {} // « animations réduites » (ancien réglage) devient Léger
  /* ----- l'appareil (le film du scénario s'en sert pour choisir ses images) ----- */
  let carte = null; function gpu() { // nom de la carte graphique, demandé une seule fois puis gardé
    if (carte != null) return carte; try { carte = localStorage.getItem('gpu'); } catch (x) {} if (carte != null) return carte; carte = ''; try { const c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'); if (!g) carte = 'aucune'; else { const x = g.getExtension('WEBGL_debug_renderer_info'); carte = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ''); if (!g.texStorage2D) carte = 'aucune'; const p = g.getExtension('WEBGL_lose_context'); if (p) p.loseContext(); } } catch (x) { carte = 'aucune'; } try { localStorage.setItem('gpu', carte); } catch (x) {} return carte;
  }
  function puissance() { // 0 : pas de vraie carte graphique · 1 : modeste · 2 : téléphone correct · 3 : ordinateur
    if (navigator.webdriver && window.__puissance == null) return 3; if (window.__puissance != null) return window.__puissance; const g = gpu(), mobile = matchMedia('(pointer: coarse)').matches, mem = navigator.deviceMemory || 8, coeurs = navigator.hardwareConcurrency || 8;
    if (/aucune|swiftshader|llvmpipe|basic render|softpipe/i.test(g)) return 0; if (mem <= 2 || coeurs <= 2) return 1;
    if (/Mali-(4\d\d|T\d|G31|G51|G52|G57)|Adreno \(TM\) ([345]\d\d|60\d|61\d)|PowerVR|Vivante|VideoCore|Tegra|Xclipse 5\d0/i.test(g) || mobile && mem <= 3) return 1;
    if (mobile || mem <= 4 || coeurs <= 4 || /Intel.*(HD|UHD) Graphics|Intel\(R\) (HD|UHD)|GeForce (8|9|[2-7])\d\dM?\b|Radeon (HD|R[2-5])\b/i.test(g)) return 2; return 3;
  }
  if (e.lent && !(Date.now() - (e.quand || 0) < OUBLI)) e.lent = false;
  const actif = () => e.choix === 'leger' || (e.choix === 'auto' && e.lent);
  function applique() {
    const a = actif(), avant = H.classList.contains('leger'); H.classList.toggle('leger', a);
    if (a !== avant && document.body) { document.querySelectorAll('.av svg').forEach(s => { if (s.pauseAnimations) a ? s.pauseAnimations() : s.unpauseAnimations(); }); if (typeof Bus !== 'undefined') Bus.dit('leger', a); }
    peindre();
  }
  function garde() { try { localStorage.setItem(CLE, JSON.stringify(e)); } catch (x) {} }
  function regle(choix) { if (!['auto', 'complet', 'leger'].includes(choix)) return; e = { choix, lent: false }; mesures = 0; vus.clear(); garde(); applique(); if (choix === 'auto') setTimeout(controle, 800); }
  /* ----- mesure ----- */
  const mesurer = (ms = 3000) => new Promise(ok => { // images par seconde réelles ; null si l'onglet a été caché
    let n = 0, t0 = 0, der = 0, pile = 0; const f = t => {
      if (document.hidden) return ok(null); if (!t0) t0 = t; else { n++; if (Math.abs(t - der - 33.3) < 4) pile++; } der = t;
      if (t - t0 >= ms) { const i = n * 1000 / (t - t0); return ok(i > 28 && pile > n * .9 ? 60 : i); } requestAnimationFrame(f); // presque toutes les images à 33 ms pile : c'est un bridage, pas une peine
    }; requestAnimationFrame(f);
  });
  async function controle() {
    if (enCours || e.choix !== 'auto' || e.lent || navigator.webdriver) return; enCours = true;
    let i = await mesurer(); if (i !== null && i < SEUIL) i = await mesurer(); enCours = false; if (i === null || i >= SEUIL || e.choix !== 'auto') return; // une seule mesure basse peut venir d'un chargement
    e.lent = true; e.quand = Date.now(); garde(); applique(); if (typeof czToast === 'function') czToast('Mode léger activé : ton appareil avait du mal à suivre. Tu peux changer ça dans les réglages, « Qualité graphique ».', 'ok', 7000);
  }
  addEventListener('load', () => {
    setTimeout(controle, 3500); if (typeof Bus !== 'undefined') Bus.sur('vue', id => { if (id === 'hub' || vus.has(id) || mesures >= 4) return; vus.add(id); mesures++; setTimeout(() => { if (typeof S !== 'undefined' && S.view === id) controle(); }, 2600); });
    applique();
  });
  /* ----- réglage (panneau des réglages et Mon profil) ----- */
  const NOMS = { auto: 'Automatique', complet: 'Complet', leger: 'Léger' };
  const aide = () => e.choix === 'auto' ? `S'adapte à ton appareil. En ce moment : ${e.lent ? 'léger' : 'complet'}.` : e.choix === 'leger' ? 'Sans effets lourds : plus fluide, et la batterie dure plus longtemps.' : 'Tous les effets, toutes les lumières.';
  const reglage = () => `<div class="lg-choix" role="radiogroup" aria-label="Qualité graphique">${Object.keys(NOMS).map(k => `<button type="button" role="radio" aria-checked="${e.choix === k}" class="${e.choix === k ? 'on' : ''}" data-qualite="${k}">${NOMS[k]}</button>`).join('')}</div><small class="lg-aide">${aide()}</small>`;
  function peindre() { document.querySelectorAll('.lg-reglage').forEach(x => { x.innerHTML = reglage(); }); }
  document.addEventListener('click', v => { const b = v.target.closest && v.target.closest('[data-qualite]'); if (b) regle(b.dataset.qualite); });
  applique();
  return { actif, regle, puissance, mesurer, controle, reglage, get etat() { return Object.assign({}, e); } };
})();
