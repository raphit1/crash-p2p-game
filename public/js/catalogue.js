'use strict';
/* =====================================================================
   CATALOGUE.JS — la liste de tous les jeux
   id      : identifiant court (aussi l'univers de couleurs data-monde et l'écran #<id>-screen)
   nom     : nom interne utilisé par switchGame()
   titre   : nom affiché au joueur
   phrase  : une ligne qui dit ce qu'on y fait
   famille : direct (tout le monde joue la même manche) · table · eclair (partie rapide) · machine
   ecran   : écran déjà écrit dans index.html (anciens jeux) ; sinon le jeu est un module public/js/jeux/<id>.js
   pret    : false = pas encore affiché dans le menu
   ===================================================================== */
const CATALOGUE = [
  { id: 'crash', nom: 'Crash Out', titre: 'Crash', phrase: 'Encaisse avant que l\'avion s\'envole', famille: 'direct', ecran: 'game-screen', pret: true },
  { id: 'rd', nom: 'Roulette en direct', titre: 'Roulette en direct', phrase: 'Une seule bille pour toute la table', famille: 'direct', pret: false },
  { id: 'ch', nom: 'Course de chevaux', titre: 'Course de chevaux', phrase: 'Choisis ton cheval, la course part toute seule', famille: 'direct', pret: false },
  { id: 'pd', nom: 'Plinko en direct', titre: 'Plinko en direct', phrase: 'Les billes de tout le monde sur le même plateau', famille: 'direct', pret: false },
  { id: 'bt', nom: 'Blackjack entre amis', titre: 'Blackjack entre amis', phrase: 'Tous assis face au même croupier', famille: 'table', pret: false },
  { id: 'po', nom: 'Poker', titre: 'Poker', phrase: 'Texas Hold\'em entre joueurs de la room', famille: 'table', pret: false },
  { id: 'du', nom: 'Duels', titre: 'Duels', phrase: 'Pierre-feuille-ciseaux ou pile ou face, à deux', famille: 'table', pret: false },
  { id: 'bj', nom: 'Blackjack', titre: 'Blackjack', phrase: 'Seul face au croupier', famille: 'table', ecran: 'bj-screen', pret: true },
  { id: 'rl', nom: 'Roulette', titre: 'Roulette', phrase: 'Tu lances la bille quand tu veux', famille: 'table', ecran: 'rl-screen', pret: true },
  { id: 'ba', nom: 'Baccara', titre: 'Baccara', phrase: 'Joueur, banque ou égalité', famille: 'table', pret: false },
  { id: 'hl', nom: 'Hi-Lo', titre: 'Hi-Lo', phrase: 'Plus haute ou plus basse ?', famille: 'table', ecran: 'hl-screen', pret: true },
  { id: 'ph', nom: 'Supernova', titre: 'Supernova', phrase: 'Vortex, fusion et jackpots', famille: 'machine', ecran: 'ph-screen', pret: true },
  { id: 'sl', nom: 'Machine à sous', titre: 'La Nuit du Loup', phrase: '243 façons de gagner', famille: 'machine', ecran: 'sl-screen', pret: true },
  { id: 'gr', nom: 'Tickets à gratter', titre: 'Tickets à gratter', phrase: 'Gratte avec le doigt', famille: 'eclair', pret: false },
  { id: 'ke', nom: 'Keno', titre: 'Keno', phrase: 'Choisis tes numéros, regarde le tirage', famille: 'eclair', pret: false },
  { id: 'mn', nom: 'Mines', titre: 'Mines', phrase: 'Évite les mines, encaisse à temps', famille: 'eclair', ecran: 'mn-screen', pret: true },
  { id: 'pk', nom: 'Plinko', titre: 'Plinko', phrase: 'Lâche les billes', famille: 'eclair', ecran: 'pk-screen', pret: true },
  { id: 'dc', nom: 'Dés', titre: 'Dés', phrase: 'Règle ta chance et lance', famille: 'eclair', ecran: 'dc-screen', pret: true },
  { id: 'cf', nom: 'Pile ou Face', titre: 'Pile ou face', phrase: 'Une chance sur deux', famille: 'eclair', ecran: 'cf-screen', pret: true },
  { id: 'ice', nom: 'Icefield', titre: 'Icefield', phrase: 'Traverse la glace sans tomber', famille: 'eclair', ecran: 'icefield-screen', pret: true },
  { id: 'cr', nom: 'Chicken Road', titre: 'Chicken Road', phrase: 'Traverse la route', famille: 'eclair', ecran: 'cr-screen', pret: true },
  { id: 'ar', nom: 'Arrows X', titre: 'Arrows X', phrase: 'Vise le centre de la cible', famille: 'eclair', ecran: 'ar-screen', pret: true },
  { id: 'jm', nom: 'Just mixed', titre: 'Just Mixed', phrase: 'Suis la balle sous les gobelets', famille: 'eclair', ecran: 'jm-screen', pret: true }
];
if (typeof module !== 'undefined') module.exports = CATALOGUE; // lu aussi par le serveur (quêtes)
