'use strict';
/* =====================================================================================
   MODE ÉPICÉ 🔥 — défis de fin de partie
   -------------------------------------------------------------------------------------
   Quand une room est créée en « Mode Épicé » (niveau 1 à 5), à la fin de la session le
   PERDANT (plus mauvais résultat) tire une roue qui dit ce qu'il doit faire au GAGNANT.

   ✏️  TU PEUX TOUT MODIFIER ICI : ajoute, retire ou réécris les défis de chaque niveau.
       Un défi = ['texte court écrit sur la roue', 'phrase complète'].
       Ajoute 'unique' en 3e position si, une fois fait, il ne doit plus retomber de la soirée (les vêtements le font déjà tout seuls).
       La roue d'un niveau ne contient QUE les défis de ce niveau (8 cases tirées au hasard dans sa liste).
       {vetement} fait tourner une DEUXIÈME roue qui choisit le vêtement (liste VETEMENTS).
       {cible} sera remplacé par le pseudo du gagnant. Garde les phrases à l'infinitif
       (« faire … », « masser … ») : à l'écran on lit « Bob doit : <défi> ».
   ===================================================================================== */

const LEVELS = [
  null,
  { n: 'Tendre',   e: '😘', d: 'Bisous, câlins, petits massages. Pour se mettre à l\'aise.' },
  { n: 'Taquin',   e: '😏', d: 'Ça flirte : bisous dans le cou, sur les genoux, un premier bisou sur les lèvres.' },
  { n: 'Coquin',   e: '😈', d: 'Ça monte : galoches, vêtements en moins, premiers shots.' },
  { n: 'Brûlant',  e: '🔥', d: 'Effeuillage, massages sensuels, fantasmes, jeux avec l\'alcool.' },
  { n: 'Hardcore', e: '🌋', d: 'Sans retenue : réservé aux couples et aux très proches, tous d\'accord.' }
];

/* Pour l'alcool : « boire un shot » peut toujours être remplacé par une gorgée d'eau ou de jus. */
const DARES = [
  null,
  /* ---- Niveau 1 · Tendre ---- */
  [
    ['Bisou sur la joue', 'faire un bisou sur la joue de {cible}'],
    ['Gros câlin', 'faire un gros câlin à {cible}'],
    ['Trois choses qu\'on adore', 'dire trois choses qu\'on adore chez {cible}'],
    ['Masser les épaules', 'masser les épaules de {cible}'],
    ['Compliment les yeux dans les yeux', 'faire un compliment sincère à {cible}, les yeux dans les yeux'],
    ['Se tenir la main', 'tenir la main de {cible} jusqu\'à la prochaine partie'],
    ['Bisou sur le front', 'faire un bisou sur le front de {cible}'],
    ['Se blottir', 'se blottir contre {cible} un moment'],
    ['Massage des cheveux', 'masser les cheveux de {cible}']
  ],
  /* ---- Niveau 2 · Taquin ---- */
  [
    ['Bisou dans le cou', 'faire un bisou dans le cou de {cible}'],
    ['Bisou sur les lèvres', 'faire un bisou sur les lèvres de {cible}'],
    ['Assis sur ses genoux', 's\'asseoir sur les genoux de {cible} un bon moment'],
    ['Masser nuque et dos', 'masser la nuque et le dos de {cible}'],
    ['Câlin bien collé', 'faire un câlin bien collé à {cible}, sans parler'],
    ['Les yeux dans les yeux', 'regarder {cible} dans les yeux sans rire'],
    ['Dire ce qui attire le plus', 'dire ce qu\'on trouve le plus attirant chez {cible}'],
    ['Embrasser son cou', 'embrasser le cou de {cible}'],
    ['Trois bisous au choix', 'laisser {cible} choisir où poser trois bisous'],
    ['Où poser ses mains', 'laisser {cible} choisir où poser ses mains'],
    ['Massage des cheveux', 'faire un massage des cheveux à {cible}']
  ],
  /* ---- Niveau 3 · Coquin ---- */
  [
    ['Vraie galoche', 'embrasser {cible} avec la langue : une vraie galoche'],
    ['Enlever un vêtement', 'enlever {vetement}'],
    ['Se laisser déshabiller', 'laisser {cible} lui enlever {vetement}'],
    ['Un vêtement, puis un baiser', 'enlever {vetement}, puis embrasser {cible}'],
    ['Un shot, puis un baiser', 'boire un shot (ou une gorgée) puis embrasser {cible}'],
    ['Massage à même la peau', 'masser le dos de {cible} à même la peau'],
    ['Fantasme soft', 'raconter à {cible} son fantasme le plus soft'],
    ['3 bisous dans le cou', 'faire 3 bisous dans le cou de {cible}, de plus en plus appuyés'],
    ['3 questions coquines', 'répondre sans mentir à 3 questions coquines posées par {cible}'],
    ['Massage à travers les vêtements', 'masser le torse ou le bas de {cible} à travers les vêtements']
  ],
  /* ---- Niveau 4 · Brûlant ---- */
  [
    ['Galoche sans fin', 'faire une galoche passionnée à {cible}, sans s\'arrêter avant que {cible} le décide'],
    ['Vêtement, sans se quitter des yeux', 'enlever {vetement}, tout en gardant les yeux dans ceux de {cible}'],
    ['Un shot, puis des baisers', 'boire un shot, puis embrasser {cible} partout où {cible} le demande (hors zones intimes)'],
    ['Massage torse nu', 'masser {cible} torse nu / dos nu, de façon bien sensuelle'],
    ['Fantasme en détail', 'raconter son fantasme préféré à {cible}, avec les détails'],
    ['Peau contre peau', 'rester torse nu contre {cible}, peau contre peau, un moment'],
    ['3 baisers yeux fermés', 'laisser {cible} choisir où poser 3 baisers sur soi, yeux fermés'],
    ['Déshabillé', 'se laisser enlever {vetement} par {cible}'],
    ['Dire ses envies de ce soir', 'dire à {cible} ce qu\'on aimerait lui faire ce soir'],
    ['Masser son torse', 'masser le torse de {cible}']
  ],
  /* ---- Niveau 5 · Hardcore (réservé aux adultes consentants — modifie à ta guise) ---- */
  [
    ['En sous-vêtements', 'se mettre en sous-vêtements devant {cible}, et y rester jusqu\'à la fin de la soirée', 'unique'],
    ['Massage sans vêtements', 'faire un massage sensuel à {cible}, sans vêtements'],
    ['Baisers partout où il faut', 'couvrir {cible} de baisers dans toutes les zones que {cible} indique'],
    ['Avec la bouche', 'faire plaisir à {cible} avec la bouche, comme {cible} le souhaite'],
    ['Direction la chambre', 'suivre {cible} dans la chambre pour finir la soirée à deux'],
    ['Tenue imposée', 'laisser {cible} choisir une tenue (ou son absence) pour le reste de la soirée', 'unique'],
    ['Jeu de rôle', 'jouer le jeu de rôle choisi par {cible}'],
    ['Avec les mains', 'faire plaisir à {cible} avec ses mains, comme {cible} le souhaite']
  ]
];

/* Deuxième roue : quel vêtement ? (texte sur la roue, suite de la phrase « enlever … », nombre de vêtements qu'il doit rester pour que la case existe) */
const VETEMENTS = [
  ['T-shirt', 'son t-shirt'], ['Pull ou veste', 'son pull ou sa veste'], ['Pantalon ou jupe', 'son pantalon ou sa jupe'],
  ['Haut', 'son haut'], ['{cible} choisit', 'ce que {cible} choisit', 1], ['Deux d\'un coup', 'deux vêtements, choisis par {cible}', 2]
];

const SEGMENTS = 8; // nombre de cases sur la roue

const crypto = require('crypto');
const pick = arr => arr[crypto.randomInt(arr.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const fill = (t, target) => t.replace(/\{cible\}/g, target);
const norme = d => (Array.isArray(d) ? d : [d.replace(/\{cible\}/g, '').replace('{vetement}', 'un vêtement').trim(), d]);
const defisDe = level => DARES[level].map(norme);
// une roue garde au moins 4 cases : s'il reste peu de choix, ils sont répétés
const cases = l => { let r = l; while (r.length < 4) r = r.concat(l); return r; };
const vetsRestants = sans => { const n = VETEMENTS.filter(v => !v[2] && !sans.has(v[0])).length; return VETEMENTS.filter(v => !sans.has(v[0]) && n >= (v[2] || 1)); };

/** Roue des vêtements, sans ceux déjà enlevés. null s'il n'en reste plus. */
function roueVet(target, sansVets = new Set()) {
  const l = vetsRestants(sansVets); if (!l.length) return null;
  const c = cases(l), win = crypto.randomInt(c.length);
  return { segments: c.map(([r, t]) => ({ r: fill(r, target), t: fill(t, target) })), win, cle: c[win][0], joker: !!c[win][2] };
}
/** Roue d'un niveau : tous les défis viennent de CE niveau, sans ceux qui sont barrés. null si tout est barré. */
function wheel(level, target, sans = { defis: new Set(), vets: new Set() }) {
  level = Math.max(1, Math.min(5, parseInt(level) || 1));
  const nu = !vetsRestants(sans.vets).length;
  const l = defisDe(level).filter(([r, t]) => !sans.defis.has(r) && !(nu && t.includes('{vetement}'))); if (!l.length) return null;
  const ring = cases(shuffle(l).slice(0, SEGMENTS)), win = crypto.randomInt(ring.length), [cle, phrase, sorte] = ring[win];
  return {
    level, win, cle, unique: sorte === 'unique', phrase: fill(phrase, target), // phrase garde {vetement} : la 2e roue le remplace
    segments: ring.map(([r, t]) => ({ lv: level, r: fill(r, target), text: fill(t, target).replace('{vetement}', 'un vêtement') })),
    vet: phrase.includes('{vetement}') ? roueVet(target, sans.vets) : null
  };
}

module.exports = { LEVELS, DARES, VETEMENTS, SEGMENTS, wheel, roueVet, defisDe, fill };
