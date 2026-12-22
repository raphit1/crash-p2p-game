'use strict';
/* =====================================================================
   LEGER.JS — qualité graphique : Automatique · Complet · Léger (chargé en tout premier)
   Léger = classe « leger » sur <html> : plus de WebGL, de particules, de flou ni d'animations de fond ;
   les jeux gardent leurs images. Le reste du code demande : Leger.actif()
   Automatique : on compte les vraies images par seconde pendant 3 s (dans le menu, puis dans les premiers
   jeux ouverts) ; deux mesures de suite sous 40 i/s et on passe en Léger, avec un petit message.
   Réglage gardé sur l'appareil. Changement en direct annoncé par Bus.dit('leger', vrai/faux).
   ===================================================================== */
const Leger = (() => {
  const H = document.documentElement, CLE = 'graphismes', SEUIL = 40; let e = { choix: 'auto', lent: false }, enCours = false, mesures = 0; const vus = new Set();
  try { const v = JSON.parse(localStorage.getItem(CLE)); if (v) e = Object.assign(e, v); else if (JSON.parse(localStorage.getItem('cfgV1') || '{}').rm) e.choix = 'leger'; } catch (x) {} // « animations réduites » (ancien réglage) devient Léger
  const actif = () => e.choix === 'leger' || (e.choix === 'auto' && e.lent);
  function applique() {
    const a = actif(), avant = H.classList.contains('leger'); H.classList.toggle('leger', a); H.classList.toggle('rm', a);
    if (a !== avant && document.body) { document.querySelectorAll('.av svg').forEach(s => { if (s.pauseAnimations) a ? s.pauseAnimations() : s.unpauseAnimations(); }); if (typeof Bus !== 'undefined') Bus.dit('leger', a); }
    peindre();
  }
  function garde() { try { localStorage.setItem(CLE, JSON.stringify(e)); } catch (x) {} }
  function regle(choix) { if (!['auto', 'complet', 'leger'].includes(choix)) return; e = { choix, lent: false }; mesures = 0; vus.clear(); garde(); applique(); if (choix === 'auto') setTimeout(controle, 800); }
  /* ----- mesure ----- */
  const mesurer = (ms = 3000) => new Promise(ok => { // images par seconde réelles ; null si l'onglet a été caché
    let n = 0, t0 = 0; const f = t => { if (document.hidden) return ok(null); if (!t0) t0 = t; else n++; if (t - t0 >= ms) return ok(n * 1000 / (t - t0)); requestAnimationFrame(f); }; requestAnimationFrame(f);
  });
  async function controle() {
    if (enCours || e.choix !== 'auto' || e.lent || navigator.webdriver) return; enCours = true;
    let i = await mesurer(); if (i !== null && i < SEUIL) i = await mesurer(); enCours = false; if (i === null || i >= SEUIL || e.choix !== 'auto') return; // une seule mesure basse peut venir d'un chargement
    e.lent = true; garde(); applique(); if (typeof czToast === 'function') czToast('Mode léger activé : ton appareil avait du mal à suivre. Tu peux changer ça dans les réglages, « Qualité graphique ».', 'ok', 7000);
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
  return { actif, regle, mesurer, controle, reglage, get etat() { return Object.assign({}, e); } };
})();
