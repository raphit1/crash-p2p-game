'use strict';
/* =====================================================================================
   MODE ÉPICÉ 🔥 — défis de fin de partie
   -------------------------------------------------------------------------------------
   Quand une room est créée en « Mode Épicé » (niveau 1 à 5), à la fin de la session le
   PERDANT (plus mauvais résultat) tire une roue qui dit ce qu'il doit faire au GAGNANT.

   ✏️  TU PEUX TOUT MODIFIER ICI : ajoute, retire ou réécris les défis de chaque niveau.
       Un défi = ['texte court écrit sur la roue', 'phrase complète'].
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
    ['Baisemain', 'faire un baisemain à {cible}'],
    ['Se tenir la main', 'tenir la main de {cible} jusqu\'à la prochaine partie'],
    ['Meilleur souvenir', 'raconter à {cible} son meilleur souvenir en commun'],
    ['Bisou sur le front', 'faire un bisou sur le front de {cible}'],
    ['Se blottir', 'se blottir contre {cible} un moment']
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
    ['Du poignet jusqu\'au cou', 'embrasser le poignet, puis le cou de {cible}'],
    ['Enlever son pull', 'enlever son pull ou sa veste'],
    ['Trois bisous au choix', 'laisser {cible} choisir où poser trois bisous (sur le visage ou les mains)']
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
    ['Mordiller l\'oreille', 'mordiller doucement l\'oreille de {cible}']
  ],
  /* ---- Niveau 4 · Brûlant ---- */
  [
    ['Galoche sans fin', 'faire une galoche passionnée à {cible}, sans s\'arrêter avant que {cible} le décide'],
    ['Vêtement, sans se quitter des yeux', 'enlever {vetement}, tout en gardant les yeux dans ceux de {cible}'],
    ['Un shot, puis des baisers', 'boire un shot, puis embrasser {cible} partout où {cible} le demande (hors zones intimes)'],
    ['Massage torse nu', 'masser {cible} torse nu / dos nu, de façon bien sensuelle'],
    ['Fantasme en détail', 'raconter son fantasme préféré à {cible}, avec les détails'],
    ['Body shot', 'faire un body shot sur {cible} (shot pris sur le ventre ou le cou)'],
    ['Peau contre peau', 'rester torse nu contre {cible}, peau contre peau, un moment'],
    ['3 baisers yeux fermés', 'laisser {cible} choisir où poser 3 baisers sur soi, yeux fermés'],
    ['Déshabillé avec les dents', 'se laisser enlever {vetement} par {cible}, avec les dents si possible'],
    ['Dire ses envies de ce soir', 'dire à {cible} ce qu\'on aimerait lui faire ce soir']
  ],
  /* ---- Niveau 5 · Hardcore (réservé aux adultes consentants — modifie à ta guise) ---- */
  [
    ['En sous-vêtements', 'se mettre en sous-vêtements devant {cible}, et y rester jusqu\'à la fin de la soirée'],
    ['Massage sans vêtements', 'faire un massage sensuel à {cible}, sans vêtements'],
    ['Baisers partout où il faut', 'couvrir {cible} de baisers dans toutes les zones que {cible} indique'],
    ['Avec la bouche', 'faire plaisir à {cible} avec la bouche, comme {cible} le souhaite'],
    ['Carte blanche 30 minutes', 'donner carte blanche à {cible} pour la prochaine demi-heure, dans le respect de vos limites'],
    ['Ce qu\'on n\'ose pas demander', 'faire à {cible} la chose qu\'on n\'ose pas demander d\'habitude'],
    ['Direction la chambre', 'suivre {cible} dans la chambre pour finir la soirée à deux'],
    ['Shot sur son corps', 'boire un shot sur le corps de {cible}, puis le terminer en l\'embrassant'],
    ['Tenue imposée', 'laisser {cible} choisir une tenue (ou son absence) pour le reste de la soirée'],
    ['Jeu de rôle', 'jouer le jeu de rôle choisi par {cible}']
  ]
];

/* Deuxième roue : quel vêtement ? (premier texte = écrit sur la roue, second = suite de la phrase « enlever … ») */
const VETEMENTS = [
  ['T-shirt', 'son t-shirt'], ['Pull ou veste', 'son pull ou sa veste'], ['Pantalon ou jupe', 'son pantalon ou sa jupe'],
  ['Haut', 'son haut'], ['{cible} choisit', 'ce que {cible} choisit'], ['Deux d\'un coup', 'deux vêtements, choisis par {cible}']
];

const SEGMENTS = 8; // nombre de cases sur la roue

const crypto = require('crypto');
const pick = arr => arr[crypto.randomInt(arr.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Construit la roue d'un niveau et tire le gagnant au hasard. Tous les défis viennent de CE niveau, jamais d'un autre. */
function wheel(level, target) {
  level = Math.max(1, Math.min(5, parseInt(level) || 1));
  const fill = t => t.replace(/\{cible\}/g, target);
  // un défi = ['texte court pour la roue', 'phrase complète'] ; une phrase seule marche aussi
  const defis = DARES[level].map(d => Array.isArray(d) ? d : [d.replace(/\{cible\}/g, '').replace('{vetement}', 'un vêtement').trim(), d]);
  const ring = shuffle(defis).slice(0, SEGMENTS).map(([r, t]) => ({ lv: level, r: fill(r), text: fill(t) }));
  const win = crypto.randomInt(ring.length), avecRoue = ring[win].text.includes('{vetement}');
  const vet = avecRoue ? { segments: VETEMENTS.map(([r, t]) => ({ r: fill(r), t: fill(t) })), win: crypto.randomInt(VETEMENTS.length) } : null;
  // le texte final ; tant que la 2e roue n'a pas tourné, l'écran affiche « ce que dira la roue »
  if (vet) vet.text = ring[win].text.replace('{vetement}', vet.segments[vet.win].t);
  ring.forEach(x => { x.text = x.text.replace('{vetement}', 'un vêtement'); });
  return { level, segments: ring, win, vet, fallback: fill([].concat(pick(DARES[1])).pop()) };
}

module.exports = { LEVELS, DARES, VETEMENTS, SEGMENTS, wheel };
