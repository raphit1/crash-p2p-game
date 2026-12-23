'use strict';
/* =====================================================================
   SKINS-CRASH.JS — les avions du Crash
   Le jeu lit S.skins.avion (identifiant) ; sans choix : « jet ».
   image  : photo détourée (transparente, 1000 px)     modele : maillage 3D fin (boutique)     vol : le même en quatre fois moins de triangles, pour le vol
   gaz    : allure des réacteurs (l = longueur de la flamme, c = couleurs, son = hauteur du moteur)
   Changer d'avion en direct : Crash.skin('cuivre')    Le montrer dans une vitrine : Crash.vitrine(canvas, 'cuivre') → { stop() }
   ===================================================================== */
const SKINS_CRASH = [
  { id: 'jet', nom: 'Nocturne', phrase: 'Jet privé, laque noire et filets d\'or', image: '/img/crash/avions/jet.webp', modele: '/img/crash/avions/jet.bin', vol: '/img/crash/avions/jet-vol.bin', gaz: { l: .34, r: .046, c: [1, .52, .20], c2: [.45, .62, 1], son: 1 } },
  { id: 'cuivre', nom: 'Comète 1936', phrase: 'Avion de course en cuivre poli à la main', image: '/img/crash/avions/cuivre.webp', modele: '/img/crash/avions/cuivre.bin', vol: '/img/crash/avions/cuivre-vol.bin', gaz: { l: .16, r: .016, c: [1, .45, .16], c2: [.5, .55, 1], son: .8, helice: true } },
  { id: 'furtif', nom: 'Spectre', phrase: 'Chasseur furtif, invisible aux radars', image: '/img/crash/avions/furtif.webp', modele: '/img/crash/avions/furtif.bin', gaz: { l: .55, r: .042, c: [1, .44, .16], c2: [.55, .50, 1], son: 1.12 } },
  { id: 'navette', nom: 'Odyssée', phrase: 'Navette spatiale, céramique et tuyères de cuivre', image: '/img/crash/avions/navette.webp', modele: '/img/crash/avions/navette.bin', vol: '/img/crash/avions/navette-vol.bin', gaz: { l: .72, r: .060, c: [1, .70, .38], c2: [.62, .76, 1], son: .9 } }
];
if (typeof module !== 'undefined') module.exports = SKINS_CRASH; // lu aussi par le serveur (boutique)
