'use strict';
/* =====================================================================
   SKINS.JS — la liste de tous les objets de la boutique (lue aussi par le serveur)
   et leur application dans les jeux (navigateur).

   UN OBJET   { id, c: catégorie, n: nom, d: phrase, r: rareté, p: prix en gemmes, niv?: niveau requis, bad?: badge requis }
              p: 0 sans condition = donné à tout le monde. bad ou niv avec p: 0 = récompense à venir chercher.
   ÉQUIPÉ     S.skins = { dos:'kyoto', jetons:'riviera', avion:'cuivre' … } : les choix du joueur, valeur de départ comprise
              room.players[i].x.bout = { dos:'kyoto' … } : ceux des autres (seulement ce qui change de la valeur de départ)

   DANS UN JEU (un seul point d'accroche par objet)
     Skins.de(joueur, 'dos')        ce que porte un joueur de la room (objet ou nom), ou la valeur de départ
     Skins.mien('bille')            ce que je porte
     Kit.dos(style, { de: joueur }) dos de carte de ce joueur (sans « de » : le mien) ; 'maison' ou rien d'équipé = le style du jeu
     Skins.jetons(joueur)           → attribut style « --sj:url(…) » : tous les jetons à l'intérieur prennent sa série
     Bus.sur('skins', f)            prévient quand mes choix changent
   ===================================================================== */
const SKIN_CATS = [ // c, titre, singulier, objet de départ, phrase
  ['dos', 'Dos de cartes', 'Dos', 'bordeaux', 'Le verso de tes cartes, chez toi et chez les autres au poker'],
  ['jetons', 'Séries de jetons', 'Jetons', 'maison', 'La couleur dit toujours la valeur, la matière dit qui joue'],
  ['avion', 'Avions du Crash', 'Avion', 'jet', 'Celui que tu pilotes ; il s\'affiche aussi à côté de ton nom'],
  ['piece', 'Pièces', 'Pièce', 'or', 'Pour Pile ou face et les duels'],
  ['feutre', 'Tapis de table', 'Tapis', 'salon', 'Posé sur tes tables de blackjack, de poker et de roulette'],
  ['bille', 'Billes de Plinko', 'Billes', 'resine', 'Ta couleur et ton motif restent les mêmes'],
  ['roulette', 'Roulettes', 'Roulette', 'acajou', 'Le cylindre, la cuve et la bille'],
  ['effet', 'Effets de gain', 'Effet', 'pieces', 'Quand tu gagnes, et derrière ton avion'],
  ['faces', 'Jeux de cartes', 'Cartes', 'classique', 'Le recto, celui que tu lis']
];
const SKIN_RARETES = { classique: 'Classique', rare: 'Rare', epique: 'Épique', legendaire: 'Légendaire', secret: 'Secret' };
const SKINS = [
  // ---- dos de cartes
  { id: 'bordeaux', c: 'dos', n: 'Bordeaux', d: 'Le dos de la maison, guilloché or et grenat', r: 'classique', p: 0 },
  { id: 'nuit', c: 'dos', n: 'Bleu nuit', d: 'Le même guilloché, à l\'encre bleue', r: 'classique', p: 80 },
  { id: 'ebene', c: 'dos', n: 'Ébène', d: 'Noir profond, filets de cuivre', r: 'classique', p: 80 },
  { id: 'sellier', c: 'dos', n: 'Sellier', d: 'Cuir cognac piqué au fil écru', r: 'rare', p: 160 },
  { id: 'marquet', c: 'dos', n: 'Marqueterie', d: 'Noyer, érable et ébène en trompe-l\'œil', r: 'rare', p: 180 },
  { id: 'kyoto', c: 'dos', n: 'Laque de Kyoto', d: 'Vagues à la feuille d\'or sur laque vermillon', r: 'rare', p: 200 },
  { id: 'rosace', c: 'dos', n: 'Rosace', d: 'Vitrail serti de plomb', r: 'epique', p: 380 },
  { id: 'damas', c: 'dos', n: 'Damas', d: 'Acier plié mille fois, incrusté d\'or', r: 'epique', p: 400 },
  { id: 'rouages', c: 'dos', n: 'Grande complication', d: 'Rouages de laiton et ponts d\'acier bleui', r: 'epique', p: 420 },
  { id: 'eclipse', c: 'dos', n: 'Éclipse', d: 'La couronne du soleil gravée dans le noir', r: 'legendaire', p: 900 },
  { id: 'kintsugi', c: 'dos', n: 'Kintsugi', d: 'Porcelaine noire recollée à l\'or', r: 'legendaire', p: 950, niv: 15 },
  { id: 'oeil', c: 'dos', n: 'L\'Œil', d: 'Il t\'a vu gagner cent fois ta mise', r: 'secret', p: 0, bad: 'm100' },
  // ---- jetons
  { id: 'maison', c: 'jetons', n: 'Maison', d: 'Argile et laiton, la série du casino', r: 'classique', p: 0 },
  { id: 'comptoir', c: 'jetons', n: 'Comptoir', d: 'Noyer tourné, couronne de laiton', r: 'classique', p: 90 },
  { id: 'riviera', c: 'jetons', n: 'Riviera', d: 'Céramique blanche, soleil art déco', r: 'rare', p: 180 },
  { id: 'arsenal', c: 'jetons', n: 'Arsenal', d: 'Acier usiné, molette et émail', r: 'rare', p: 200 },
  { id: 'lagon', c: 'jetons', n: 'Lagon', d: 'Cœur de nacre cerclé d\'argent', r: 'epique', p: 400 },
  { id: 'ambre', c: 'jetons', n: 'Paillettes', d: 'Résine claire et feuilles d\'or prises dedans', r: 'epique', p: 420 },
  { id: 'joyau', c: 'jetons', n: 'Joaillier', d: 'Une pierre taillée, sertie dans l\'or', r: 'legendaire', p: 950, niv: 20 },
  { id: 'obsid', c: 'jetons', n: 'Obsidienne', d: 'Verre de volcan, un anneau de lumière', r: 'secret', p: 0, niv: 40 },
  // ---- avions du Crash (ids de skins-crash.js)
  { id: 'jet', c: 'avion', n: 'Nocturne', d: 'Jet privé, laque noire et filets d\'or', r: 'classique', p: 0 },
  { id: 'cuivre', c: 'avion', n: 'Comète 1936', d: 'Avion de course en cuivre poli à la main', r: 'rare', p: 200 },
  { id: 'furtif', c: 'avion', n: 'Spectre', d: 'Chasseur furtif, invisible aux radars', r: 'epique', p: 450 },
  { id: 'navette', c: 'avion', n: 'Odyssée', d: 'Navette spatiale, céramique et tuyères de cuivre', r: 'legendaire', p: 1000, niv: 10 },
  // ---- pièces
  { id: 'or', c: 'piece', n: 'Or', d: 'La pièce de la maison', r: 'classique', p: 0 },
  { id: 'argent', c: 'piece', n: 'Écu', d: 'Argent massif, profil de la reine', r: 'classique', p: 100 },
  { id: 'bronze', c: 'piece', n: 'Sesterce', d: 'Bronze patiné, sorti de terre', r: 'rare', p: 160 },
  { id: 'bleui', c: 'piece', n: 'Acier bleui', d: 'Passé à la flamme jusqu\'au bleu', r: 'rare', p: 200 },
  { id: 'onyx', c: 'piece', n: 'Onyx', d: 'Pierre noire, reliefs coulés en or', r: 'epique', p: 420 },
  { id: 'meteore', c: 'piece', n: 'Météorite', d: 'Taillée dans du fer tombé du ciel', r: 'legendaire', p: 900 },
  // ---- tapis de table
  { id: 'salon', c: 'feutre', n: 'Salon', d: 'Chaque table garde son tapis d\'origine', r: 'classique', p: 0 },
  { id: 'bourgogne', c: 'feutre', n: 'Bourgogne', d: 'Velours lie-de-vin', r: 'classique', p: 90 },
  { id: 'minuit', c: 'feutre', n: 'Minuit', d: 'Laine bleu nuit, tissée serré', r: 'classique', p: 90 },
  { id: 'flanelle', c: 'feutre', n: 'Flanelle', d: 'Chevrons gris de tailleur', r: 'rare', p: 170 },
  { id: 'cognac', c: 'feutre', n: 'Cognac', d: 'Cuir pleine fleur, lustré', r: 'rare', p: 200 },
  { id: 'prune', c: 'feutre', n: 'Damas prune', d: 'Soie façonnée, ramages ton sur ton', r: 'epique', p: 380 },
  { id: 'smoking', c: 'feutre', n: 'Smoking', d: 'Satin noir, fines rayures tennis', r: 'epique', p: 400 },
  { id: 'kimono', c: 'feutre', n: 'Kimono', d: 'Soie vermillon brochée de vagues d\'or', r: 'legendaire', p: 900 },
  // ---- billes de Plinko
  { id: 'resine', c: 'bille', n: 'Résine polie', d: 'La bille de la maison', r: 'classique', p: 0 },
  { id: 'anodise', c: 'bille', n: 'Anodisée', d: 'Aluminium teinté dans la masse', r: 'classique', p: 90 },
  { id: 'perle', c: 'bille', n: 'Perle', d: 'Lustre d\'huître, couleur profonde', r: 'rare', p: 160 },
  { id: 'agate', c: 'bille', n: 'Agate', d: 'Pierre rubanée, polie au drap', r: 'rare', p: 180 },
  { id: 'murano', c: 'bille', n: 'Murano', d: 'Verre soufflé, motif noyé dedans', r: 'epique', p: 380 },
  { id: 'cloison', c: 'bille', n: 'Cloisonnée', d: 'Émail entre des fils d\'or', r: 'epique', p: 400 },
  { id: 'facette', c: 'bille', n: 'Facettes', d: 'Taillée comme un diamant', r: 'legendaire', p: 900 },
  { id: 'braise', c: 'bille', n: 'Braise', d: 'Roche fendue, le feu à l\'intérieur', r: 'secret', p: 0, bad: 'addict' },
  // ---- roulettes
  { id: 'acajou', c: 'roulette', n: 'Acajou', d: 'Bois rouge, laiton et bille d\'ivoire', r: 'classique', p: 0 },
  { id: 'argentee', c: 'roulette', n: 'Ébène et argent', d: 'Bois noir, métal froid, bille d\'acier', r: 'rare', p: 220 },
  { id: 'orrose', c: 'roulette', n: 'Or rose', d: 'Palissandre, or rose et bille de nacre', r: 'epique', p: 450 },
  { id: 'cadran', c: 'roulette', n: 'Cadran de nuit', d: 'Émail bleu, platine, bille d\'opale', r: 'legendaire', p: 1000, niv: 12 },
  // ---- effets de gain
  { id: 'pieces', c: 'effet', n: 'Pluie d\'or', d: 'Les pièces filent vers ton solde', r: 'classique', p: 0 },
  { id: 'braises', c: 'effet', n: 'Braises', d: 'Un souffle de feu, des cendres qui montent', r: 'classique', p: 100 },
  { id: 'petales', c: 'effet', n: 'Pétales', d: 'Une rose qui s\'effeuille', r: 'rare', p: 180 },
  { id: 'plumes', c: 'effet', n: 'Plumes noires', d: 'Un corbeau vient de passer', r: 'rare', p: 200 },
  { id: 'cristal', c: 'effet', n: 'Éclats', d: 'Du cristal qui vole au ralenti', r: 'epique', p: 400 },
  { id: 'etoiles', c: 'effet', n: 'Voie lactée', d: 'Un nuage d\'étoiles s\'ouvre au-dessus du jeu', r: 'legendaire', p: 900 },
  // ---- faces des cartes
  { id: 'classique', c: 'faces', n: 'Classique', d: 'Le jeu de la maison', r: 'classique', p: 0 },
  { id: 'grand', c: 'faces', n: 'Grand index', d: 'Des chiffres géants, lisibles de loin', r: 'classique', p: 100 },
  { id: 'atelier', c: 'faces', n: 'Atelier 1890', d: 'Papier ivoire, une encre par enseigne', r: 'rare', p: 220 },
  { id: 'nocturne', c: 'faces', n: 'Nocturne', d: 'Cartes noires, enseignes d\'or et de rubis', r: 'epique', p: 480 }
];
if (typeof module !== 'undefined') module.exports = { SKINS, SKIN_CATS, SKIN_RARETES };
