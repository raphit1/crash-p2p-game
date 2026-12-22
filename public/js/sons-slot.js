'use strict';
/* ============================================================
   sons-slot.js — ambiance sonore de la machine « LA NUIT DU LOUP » (échantillons de la banque « loup », voir sons.js)
   Ambiance : vent dans les sapins, grillons, hulotte et hurlements lointains, sous la musique « cosmos ».
   Effets : rouleaux de bois, lanternes, scies, roue, cadres (paille / bois / brique), hurlement, effondrement, cloches sombres…
   ============================================================ */
const SLX = (() => {
  const R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], j = (n, o) => Sons.joue(n, o);
  let on = false, nuit = null, coeur = null, minuteries = [];
  // une cloche de la banque, montée ou descendue de quelques demi-tons (gammes mineures : toujours sombre)
  const cloche = (demi, delai = 0, v = .7) => j('cloche_nuit', { demi, delai: delai + .001, v, pan: R(-.3, .3) }), suite = (l, pas, v) => l.forEach((m, i) => cloche(m, i * pas, v));
  const ready = () => { try { Snd.unlock(); Sons.charge('loup'); return !!Snd.ac(); } catch (e) { return false; } };
  const plusTard = (f, a, b) => minuteries.push(setTimeout(() => { if (!on) return; f(); plusTard(f, a, b); }, R(a, b)));
  function start() {
    if (on || !ready()) return; on = true; nuit = Sons.boucle('nuit', { v: .9, bus: 'musique', fondu: 1800 });
    plusTard(() => j('hulotte', { v: R(.3, .5), pan: R(-.8, .8) }), 14000, 32000); plusTard(() => j('loup_hurle', { v: .22, vitesse: R(.92, 1.02), pan: R(-.8, .8) }), 40000, 80000);
  }
  function stop() { if (!on) return; on = false; minuteries.forEach(clearTimeout); minuteries = []; if (nuit) nuit.stop(900); nuit = null; heart(false); }
  function heart(oui) { if (oui && !coeur && on) coeur = Sons.boucle('coeur', { v: .5, vitesse: .86, debut: 0 }); else if (!oui && coeur) { coeur.stop(500); coeur = null; } } // tension pendant les bonus

  const FX = {
    click: () => j('clic'), spinStart: () => j('rouleau_lance'), reelRoll: () => j('rouleau_tic'), reelStop: (i = 0) => j('rouleau_arret', { vitesse: 1 - i * .02, pan: (i - 2) * .2 }),
    tension: () => j('loup_suspense'), hat: (k = 0) => cloche([0, 3, 7, 10, 12, 15][Math.min(5, k)], 0, .9), saw: () => j('scie'), gold: () => { suite([3, 7, 10, 15, 19], .07, .5); j('loup_accord', { v: .5 }); },
    // 1 petit · 2 moyen · 3 gros · 4 énorme (arpèges tirés au hasard : jamais deux fois le même d'affilée)
    win(niveau = 1) { if (niveau < 3) { const s = pick([[0, 3, 7, 12], [0, 5, 7, 10], [0, 3, 5, 7], [0, 7, 10, 12]]), b = pick([-3, 0, 2]); suite((niveau > 1 ? [...s, s[1] + 12, s[2] + 12] : s).map(x => x + b), .09, .6); if (niveau > 1) { j('gain_moyen', { v: .7, delai: .1 }); j('jetons_ramasse', { v: .4, delai: .3 }); } } else { j(niveau > 3 ? 'gain_enorme' : 'gain_gros'); j('pieces_pluie', { delai: niveau > 3 ? 1.5 : .5, v: niveau > 3 ? .7 : .45 }); } },
    coin: (i = 0) => j('piece', { v: .5, vitesse: 1 + Math.min(i, 14) * .018 }), coinRun(n = 10, pas = .05) { for (let i = 0; i < n; i++) j('piece', { v: .4, vitesse: 1 + i * .018, delai: i * pas + .001 }); },
    lanternDrop: () => { j('whoosh_leger', { v: .6 }); cloche(10, .26, .6); }, extra: () => suite([0, 3, 7, 12, 15], .06, .6), frameUp: n => j(n <= 1 ? 'cadre_paille' : n === 2 ? 'cadre_bois' : 'cadre_brique'),
    sawCut: () => j('scie', { vitesse: 1.08 }), goldHat: () => suite([7, 10, 15, 19], .06, .55), sawWhir: () => j('scie', { vitesse: .92, v: .8 }), megaHat: () => { j('loup_accord', { demi: -2 }); j('cadre_brique'); },
    superUp: () => { j('loup_suspense'); j('whoosh_grave', { delai: .35 }); j('effondrement', { delai: 1.25 }); j('loup_accord', { delai: 1.25 }); },
    wheelStart: () => j('whoosh_grave'), wheelTick: (p = 1) => j('tic', { v: .8, vitesse: p }), wheelLand: k => { j('loup_accord', { demi: k === 'up' ? 3 : 0 }); suite(k === 'up' ? [0, 3, 7, 12, 15] : [0, 4, 7], .07, .6); },
    howl: (big = 1) => j('loup_hurle', { v: .9 * Math.min(1.2, big) }), huff: () => j('loup_souffle'), collapse: (big = 1) => j('effondrement', { v: big < 1 ? .6 : 1, vitesse: big < 1 ? 1.2 : 1 }),
    prize: (m = 1) => { cloche(Math.min(14, Math.floor(Math.log2(Math.max(1, m)) * 2.2)), 0, .8); if (m >= 20) FX.win(2); },
    // mini · minor · major · grand · super : de plus en plus grandiose
    jackpot(k) { const n = { mini: 1, minor: 2, major: 3, grand: 4, super: 5 }[k] || 1; j(n > 2 ? 'gain_enorme' : 'gain_gros'); j('loup_accord', { v: .6 }); j('pieces_pluie', { delai: n > 2 ? 1.5 : .5, v: .4 + n * .08 }); if (n > 3) { j('loup_hurle', { delai: .4, v: .7 }); j('applaudissements', { delai: 2.6, v: .5 }); } },
    gambleCard: () => j('carte_retourne'), gambleWin: () => suite([0, 4, 7, 12], .07, .8), gambleLose: () => j('perte'), bigBanner: () => j('loup_accord')
  };
  const api = { start, stop, heart, ready, isOn: () => on };
  Object.keys(FX).forEach(k => { api[k] = (...a) => { try { FX[k](...a); } catch (e) {} }; });
  return api;
})();
