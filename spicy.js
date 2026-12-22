'use strict';
/* =====================================================================================
   MODE ÉPICÉ 🔥 — défis de fin de partie
   -------------------------------------------------------------------------------------
   Quand une room est créée en « Mode Épicé » (niveau 1 à 5), à la fin de la session le
   PERDANT (plus mauvais résultat) tire une roue qui dit ce qu'il doit faire au GAGNANT.

   ✏️  TU PEUX TOUT MODIFIER ICI : ajoute, retire ou réécris les défis de chaque niveau.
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
    'faire un bisou sur la joue de {cible}',
    'faire un gros câlin à {cible}',
    'dire trois choses qu\'on adore chez {cible}',
    'masser les épaules de {cible}',
    'faire un compliment sincère à {cible}, les yeux dans les yeux',
    'faire un baisemain à {cible}, comme un gentleman',
    'tenir la main de {cible} jusqu\'à la prochaine partie',
    'raconter à {cible} son meilleur souvenir en commun',
    'faire un bisou sur le front de {cible}',
    'se blottir contre {cible} un moment'
  ],
  /* ---- Niveau 2 · Taquin ---- */
  [
    'faire un bisou dans le cou de {cible}',
    'faire un bisou sur les lèvres de {cible}',
    's\'asseoir sur les genoux de {cible} un bon moment',
    'masser la nuque et le dos de {cible}',
    'faire un câlin bien collé à {cible}, sans parler',
    'regarder {cible} dans les yeux sans rire',
    'dire ce qu\'on trouve le plus attirant chez {cible}',
    'embrasser le poignet, puis le cou de {cible}',
    'enlever ses chaussettes ou ses chaussures',
    'laisser {cible} choisir où poser trois bisous (sur le visage ou les mains)'
  ],
  /* ---- Niveau 3 · Coquin ---- */
  [
    'embrasser {cible} avec la langue : une vraie galoche',
    'enlever {vetement}',
    'laisser {cible} lui enlever {vetement}',
    'enlever {vetement}, puis embrasser {cible}',
    'boire un shot (ou une gorgée) puis embrasser {cible}',
    'masser le dos de {cible} à même la peau',
    'raconter à {cible} son fantasme le plus soft',
    'faire 3 bisous dans le cou de {cible}, de plus en plus appuyés',
    'répondre sans mentir à 3 questions coquines posées par {cible}',
    'mordiller doucement l\'oreille de {cible}'
  ],
  /* ---- Niveau 4 · Brûlant ---- */
  [
    'faire une galoche passionnée à {cible}, sans s\'arrêter avant que {cible} le décide',
    'enlever {vetement}, tout en gardant les yeux dans ceux de {cible}',
    'boire un shot, puis embrasser {cible} partout où {cible} le demande (hors zones intimes)',
    'masser {cible} torse nu / dos nu, de façon bien sensuelle',
    'raconter son fantasme préféré à {cible}, avec les détails',
    'faire un body shot sur {cible} (shot pris sur le ventre ou le cou)',
    'rester torse nu contre {cible}, peau contre peau, un moment',
    'laisser {cible} choisir où poser 3 baisers sur soi, yeux fermés',
    'se laisser enlever {vetement} par {cible}, avec les dents si possible',
    'dire à {cible} ce qu\'on aimerait lui faire ce soir'
  ],
  /* ---- Niveau 5 · Hardcore (réservé aux adultes consentants — modifie à ta guise) ---- */
  [
    'se mettre en sous-vêtements devant {cible}, et y rester jusqu\'à la fin de la soirée',
    'faire un massage sensuel à {cible}, sans vêtements',
    'couvrir {cible} de baisers dans toutes les zones que {cible} indique',
    'faire plaisir à {cible} avec la bouche, comme {cible} le souhaite',
    'donner carte blanche à {cible} pour la prochaine demi-heure, dans le respect de vos limites',
    'faire à {cible} la chose qu\'on n\'ose pas demander d\'habitude',
    'suivre {cible} dans la chambre pour finir la soirée à deux',
    'boire un shot sur le corps de {cible}, puis le terminer en l\'embrassant',
    'laisser {cible} choisir une tenue (ou son absence) pour le reste de la soirée',
    'jouer le jeu de rôle choisi par {cible}'
  ]
];

/* Deuxième roue : quel vêtement ? (e = image, t = suite de la phrase « enlever … ») */
const VETEMENTS = [
  { e: '👕', t: 'son t-shirt' }, { e: '🧥', t: 'son pull ou sa veste' }, { e: '👖', t: 'son pantalon ou sa jupe' }, { e: '🧦', t: 'ses chaussettes' },
  { e: '👟', t: 'ses chaussures' }, { e: '⌚', t: 'un accessoire' }, { e: '🎁', t: 'ce que {cible} choisit' }, { e: '👕', t: 'son haut' }
];

/* Part de chaque niveau de défi sur la roue, selon le niveau choisi pour la room.
   Plus le niveau est haut, plus les défis intenses sont nombreux sur la roue. */
const MIX = [
  null,
  [1],
  [.6, .4],
  [.25, .4, .35],
  [.15, .25, .3, .3],
  [.08, .14, .2, .26, .32]
];
const SEGMENTS = 8;

const crypto = require('crypto');
const pick = arr => arr[crypto.randomInt(arr.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// nombre de cases de la roue par niveau (méthode du plus fort reste) : somme = SEGMENTS, au moins une case pour chaque niveau possible
function counts(level) {
  const mix = MIX[level], raw = mix.map(m => m * SEGMENTS), c = raw.map(Math.floor);
  let left = SEGMENTS - c.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { c[i]++; left--; } });
  return c;
}

/** Construit une roue (8 défis) pour un niveau de room, tire le gagnant au hasard. */
function wheel(level, target) {
  level = Math.max(1, Math.min(5, parseInt(level) || 1));
  const fill = t => t.replace(/\{cible\}/g, target);
  const segs = [];
  counts(level).forEach((n, i) => shuffle(DARES[i + 1]).slice(0, n).forEach(t => segs.push({ lv: i + 1, text: fill(t) })));
  const ring = shuffle(segs);
  const win = crypto.randomInt(ring.length), avecRoue = ring[win].text.includes('{vetement}');
  const vet = avecRoue ? { segments: VETEMENTS.map(v => ({ e: v.e, t: fill(v.t) })), win: crypto.randomInt(VETEMENTS.length) } : null;
  // le texte final ; tant que la 2e roue n'a pas tourné, l'écran affiche « ce que dira la roue »
  if (vet) vet.text = ring[win].text.replace('{vetement}', vet.segments[vet.win].t);
  ring.forEach(x => { x.text = x.text.replace('{vetement}', 'un vêtement'); });
  return { level, segments: ring, win, vet, fallback: fill(pick(DARES[1])) };
}

module.exports = { LEVELS, DARES, VETEMENTS, MIX, SEGMENTS, wheel, counts };
