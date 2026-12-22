/* PHENIX-SONS.JS — sons du Supernova : cristal, braise et souffle d'étoile (échantillons de la banque « supernova », voir sons.js).
   La musique « cosmos » est lancée par sons.js quand l'écran s'ouvre. */
const PhSon = (() => {
  const G = [0, 2, 4, 7, 9], j = (n, o) => Sons.joue(n, o), deg = k => G[k % 5] + 12 * Math.floor(k / 5); // pentatonique majeure : tout sonne juste ensemble
  const suite = (notes, pas, v = .6, d0 = 0) => notes.forEach((demi, i) => j('orbe', { demi, v, delai: d0 + i * pas + .001, pan: (i % 3 - 1) * .3 }));
  const F = {
    lance: () => j('astre_lance'), arret: i => j('astre_arret', { pan: ((i || 0) - 2.5) * .18, vitesse: 1 - (i || 0) * .015 }),
    bonus: (k = 0) => { j('orbe', { demi: Math.min(24, deg(k)), v: .9 }); j('astre_arret', { v: .5 }); },
    oeuf: () => suite([0, 4, 7, 12, 16], .06, .5), tension: () => j('astre_suspense'),
    gain(l = 1) { const n = 3 + l * 2; if (l < 4) suite(Array.from({ length: n }, (_, i) => deg(i)), .075, .4 + l * .05); if (l === 2) j('accord_astral', { v: .7 }); if (l === 3) j('gain_gros', { variante: 0 }); if (l > 3) { j('gain_enorme'); j('pieces_pluie', { delai: 1.6, v: .5 }); } },
    fusion: () => j('fusion'), relance: k => { j('relance'); if (k === 1) for (let i = 0; i < 3; i++) j('astre_arret', { delai: .02 + i * .19, vitesse: .8 }); },
    trois: () => suite([0, 5, 9], .07, .5), vide: () => j('astre_arret', { v: .45, vitesse: .72 }), fissure: k => j('fissure', { vitesse: 1 + (k || 0) * .05, v: .8 + (k || 0) * .08 }), eclos: () => j('eclosion'),
    compte: i => j('orbe', { demi: Math.min(28, deg(i || 0)), v: .4 }), vortex: (d = 1.5) => j('vortex', d < 3 ? { debut: 3 - d } : { vitesse: 3 / d }), mult: () => j('braise'),
    jackpot(k = 0) { j(k > 1 ? 'gain_enorme' : 'gain_gros', { variante: 0 }); j('accord_astral', { v: .6 }); suite(Array.from({ length: 6 + k * 2 }, (_, i) => deg(i % 11)), .09, .35, k > 1 ? 1.6 : .5); if (k > 1) j('pieces_pluie', { delai: 1.6, v: .6 }); if (k > 2) j('applaudissements', { delai: 2.4, v: .5 }); },
    pile: () => suite([0, 4, 7, 12], .07, .6), rate: () => j('perte')
  };
  const api = { musique() { try { Snd.unlock(); Sons.charge('supernova'); } catch (e) {} }, silence() {} };
  Object.keys(F).forEach(k => { api[k] = (...a) => { try { F[k](...a); } catch (e) {} }; }); return api;
})();
