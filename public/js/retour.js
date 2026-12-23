'use strict';
/* =====================================================================
   RETOUR.JS — le bouton « retour » du téléphone ou du navigateur
   Sans lui, un appui sur retour en plein jeu quittait le site. Maintenant il ferme ce qui est ouvert
   par-dessus (tuto, boutique, profil, panneau…), sinon il ramène du jeu au menu.
   Principe : une seule étape de plus dans l'historique du navigateur, posée quand il y a quelque chose à fermer.
   ===================================================================== */
(() => {
  const q = s => document.querySelector(s), vu = id => { const e = $(id); return !!e && !e.classList.contains('hidden'); };
  const echap = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const clic = s => () => { const b = q(s); if (b) b.click(); };
  // du plus haut au plus bas : [est-ce ouvert ?, comment le fermer]
  const COUCHES = [
    [() => q('.tu:not(.part)'), () => Tuto.ferme()],
    [() => q('.am-grand'), clic('.am-grand')],
    [() => q('.am-voile.on:not(.am-pan)'), clic('.am-voile.on:not(.am-pan) [data-f=non]')],
    [() => document.body.classList.contains('bq-ouverte'), clic('#boutique [data-a=ferme]')],
    [() => q('.fin.bi:not(.part)'), echap],
    [() => vu('historyModal'), () => closeHistoryModal()],
    [() => vu('phFond'), () => phAchatFermer()],
    [() => vu('slBuyBack'), () => slBuyClose()],
    [() => q('.am-pan.on'), clic('.am-pan [data-a=ferme]')],
    [() => meOpen, () => closeMe()],
    [() => chOpen, () => sideToggle(sideTab)],
    [() => innerWidth <= 700 && vu('feedPanel') && !$('feedPanel').classList.contains('collapsed'), () => toggleFeed()],
    [() => q('#rePan.on'), () => Reactions.ferme()],
    [() => q('#acFeuille.on') && innerWidth < 1000, clic('.ac-fermer')],
    [() => S.view !== 'hub' && S.phase !== 'ended', () => returnToHub()]
  ];
  const dessus = () => COUCHES.find(c => { try { return c[0](); } catch (e) { return false; } });
  const enPartie = () => !!S.code && S.phase !== 'ended';
  let pose = false, prevenu = 0;
  const arme = () => { if (pose || (!dessus() && !(enPartie() && Date.now() - prevenu > 4000))) return; pose = true; history.pushState({ garde: 1 }, ''); };
  // posée juste après un geste du joueur : les navigateurs ignorent les étapes ajoutées sans geste
  const bientot = () => [40, 350, 1200].forEach(t => setTimeout(arme, t)); // plusieurs essais : un panneau peut mettre un instant à s'ouvrir
  ['click', 'keyup'].forEach(ev => document.addEventListener(ev, bientot, true));
  Bus.sur('vue', bientot);
  addEventListener('popstate', () => {
    pose = false; const c = dessus();
    if (c) { try { c[1](); } catch (e) { console.error(e); } setTimeout(arme, 500); }
    else if (enPartie()) { prevenu = Date.now(); czToast('Appuie encore une fois sur retour pour quitter la partie.', 'info', 3500); }
  });
  if (history.state && history.state.garde) pose = true; // page actualisée : l'étape est toujours là
})();
