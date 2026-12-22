'use strict';
/* =====================================================================================
   MODE ÉPICÉ 🔥 — défis de fin de partie
   -------------------------------------------------------------------------------------
   Quand une room est créée en « Mode Épicé » (niveau 1 à 5), à la fin de la session le
   PERDANT (plus mauvais résultat) tire une roue qui dit ce qu'il doit faire au GAGNANT.

   ✏️  TU PEUX TOUT MODIFIER ICI : ajoute, retire ou réécris les défis de chaque niveau.
       {cible} sera remplacé par le pseudo du gagnant. Garde les phrases à l'infinitif
       (« faire … », « masser … ») : à l'écran on lit « Bob doit : <défi> ».
   ===================================================================================== */

const LEVELS = [
  null,
  { n: 'Tendre',   e: '😘', d: 'Bisous, câlins, mots doux. Pour se mettre à l\'aise.' },
  { n: 'Taquin',   e: '😏', d: 'Ça flirte : bisous dans le cou, murmures, regards appuyés.' },
  { n: 'Coquin',   e: '😈', d: 'Ça monte : vrais baisers, massages, premiers vêtements en moins.' },
  { n: 'Brûlant',  e: '🔥', d: 'Effeuillage, massages à l\'huile, fantasmes à voix basse.' },
  { n: 'Hardcore', e: '🌋', d: 'Sans retenue : réservé aux couples et aux très proches, tous d\'accord.' }
];

const DARES = [
  null,
  /* ---- Niveau 1 · Tendre ---- */
  [
    'faire un bisou sur la joue de {cible}',
    'faire un câlin de 20 secondes à {cible}',
    'dire trois choses qu\'on adore chez {cible}',
    'masser les épaules de {cible} pendant 1 minute',
    'faire un compliment sincère à {cible}, les yeux dans les yeux',
    'chuchoter un secret à l\'oreille de {cible}',
    'faire un baisemain à {cible}, comme un gentleman',
    'danser un slow avec {cible} pendant 30 secondes',
    'tenir la main de {cible} pendant les 5 prochaines minutes',
    'raconter à {cible} son meilleur souvenir en commun'
  ],
  /* ---- Niveau 2 · Taquin ---- */
  [
    'faire un bisou dans le cou de {cible}',
    'faire un bisou sur le front, le nez puis la joue de {cible}',
    'chuchoter quelque chose de coquin à l\'oreille de {cible}',
    'masser la nuque de {cible} pendant 2 minutes',
    'rester assis sur les genoux de {cible} pendant 3 minutes',
    'regarder {cible} dans les yeux pendant 30 secondes sans rire',
    'faire un petit bisou sur les lèvres de {cible}',
    'dire ce qu\'on trouve le plus attirant chez {cible}',
    'embrasser le poignet puis le creux du cou de {cible}',
    'faire un câlin collé-serré de 1 minute à {cible}, sans parler'
  ],
  /* ---- Niveau 3 · Coquin ---- */
  [
    'embrasser {cible} langoureusement pendant 20 secondes',
    'enlever un vêtement choisi par {cible}',
    'masser le dos de {cible} pendant 3 minutes',
    'murmurer à {cible} son fantasme le plus soft',
    'faire un lap dance de 30 secondes à {cible} (habillé)',
    'mordiller doucement l\'oreille de {cible}',
    'faire 3 bisous dans le cou de {cible}, de plus en plus lents',
    'répondre sans mentir à 3 questions coquines posées par {cible}',
    'se faire guider par {cible} yeux bandés pendant 2 minutes',
    'passer un glaçon sur le cou de {cible}'
  ],
  /* ---- Niveau 4 · Brûlant ---- */
  [
    'faire un strip-tease de 1 minute pour {cible}',
    'embrasser {cible} aux endroits désignés par {cible} pendant 1 minute (hors zones intimes)',
    'masser {cible} à l\'huile, dos nu, pendant 5 minutes',
    'enlever deux vêtements au choix de {cible}',
    'raconter à voix basse son fantasme préféré à {cible}, avec les détails',
    'faire un « body shot » sans alcool (chocolat, glace…) sur le ventre de {cible}',
    'rester torse nu contre {cible}, peau contre peau, pendant 2 minutes',
    'laisser {cible} choisir où poser 3 baisers sur soi, yeux fermés',
    'faire une danse très lente et très rapprochée avec {cible}',
    'dire à {cible} tout ce qu\'on aimerait lui faire ce soir'
  ],
  /* ---- Niveau 5 · Hardcore (réservé aux adultes consentants — modifie à ta guise) ---- */
  [
    'se déshabiller entièrement devant {cible}, lentement, au rythme de la musique',
    'faire un massage sensuel à {cible}, sans vêtements, pendant 10 minutes',
    'couvrir {cible} de baisers pendant 3 minutes, dans les zones qu\'indique {cible}',
    'donner 30 minutes de carte blanche à {cible}, dans le respect de vos limites',
    'faire à {cible} la chose qu\'on n\'ose pas demander d\'habitude',
    'suivre {cible} dans la chambre pour 20 minutes à deux, sans interruption',
    'laisser {cible} choisir une tenue (ou son absence) pour le reste de la soirée',
    'jouer 10 minutes au jeu de rôle choisi par {cible}',
    'faire jouer la glace et la bougie (sans brûler !) sur le corps de {cible}',
    'finir la soirée comme {cible} en a envie, sans retenue'
  ]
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
  return { level, segments: ring, win: crypto.randomInt(ring.length), fallback: fill(pick(DARES[1])) };
}

module.exports = { LEVELS, DARES, MIX, SEGMENTS, wheel, counts };
