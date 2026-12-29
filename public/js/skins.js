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
     Skins.tapis('/img/bj/table-v.webp')  → Promise : la même table avec mon tapis
     Skins.photo('pile'|'face')     → image de ma pièce
     Skins.jetons(joueur)           → attribut style « --sj:url(…) » : tous les jetons à l'intérieur prennent sa série
     Bus.sur('skins', f)            prévient quand mes choix changent
   ===================================================================== */
const SKIN_CATS = [ // c, titre, singulier, objet de départ, phrase
  ['dos', 'Dos de cartes', 'Dos', 'bordeaux', 'Le verso de tes cartes, chez toi et chez les autres au poker'],
  ['faces', 'Jeux de cartes', 'Cartes', 'classique', 'Le recto, celui que tu lis'],
  ['jetons', 'Séries de jetons', 'Jetons', 'maison', 'La couleur dit toujours la valeur, la matière dit qui joue'],
  ['avion', 'Avions du Crash', 'Avion', 'jet', 'Celui que tu pilotes ; il s\'affiche aussi à côté de ton nom'],
  ['piece', 'Pièces', 'Pièce', 'or', 'Pour Pile ou face et les duels'],
  ['feutre', 'Tapis de table', 'Tapis', 'salon', 'Posé sur tes tables de blackjack, de poker et de roulette'],
  ['bille', 'Billes de Plinko', 'Billes', 'resine', 'Ta couleur et ton motif restent les mêmes'],
  ['roulette', 'Roulettes', 'Roulette', 'acajou', 'Le cylindre, la cuve et la bille'],
  ['effet', 'Effets de gain', 'Effet', 'pieces', 'Quand tu gagnes, et derrière ton avion'],
  ['cadre', 'Cadres', 'Cadre', 'rang', 'Autour de ta photo, partout où les autres te voient'],
  ['ban', 'Bannières', 'Bannière', 'b-nuit', 'Le fond de ta carte de joueur, celle qui s\'ouvre quand on touche ta photo'],
  ['entree', 'Entrées en table', 'Entrée', 'simple', 'Ce que toute la table voit quand tu arrives']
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
  { id: 'nocturne', c: 'faces', n: 'Nocturne', d: 'Cartes noires, enseignes d\'or et de rubis', r: 'epique', p: 480 },
  // ================= arrivage de janvier ================= lim: 1 = objet limité (il passe en boutique par roulement) ; ser = donné quand la série est complète
  { id: 'carbone', c: 'dos', n: 'Carbone', d: 'Fibre tressée, bande de course rouge', r: 'rare', p: 200 },
  { id: 'aurore', c: 'dos', n: 'Aurore', d: 'Une nuit polaire au-dessus des crêtes', r: 'epique', p: 400 },
  { id: 'lave', c: 'dos', n: 'Coulée', d: 'Basalte fendu, la lave dessous', r: 'epique', p: 420 },
  { id: 'jade', c: 'dos', n: 'Jade impérial', d: 'Une dentelle taillée dans la pierre', r: 'legendaire', p: 850, lim: 1 },
  { id: 'tigre', c: 'dos', n: 'Tigre d\'or', d: 'Rayures de velours sur feuille d\'or', r: 'legendaire', p: 900, lim: 1 },
  { id: 'emeraude', c: 'piece', n: 'Émeraude', d: 'Pierre verte, reliefs coulés en or', r: 'legendaire', p: 850, lim: 1 },
  { id: 'orrosep', c: 'piece', n: 'Or rose', d: 'Un or tiré vers le cuivre', r: 'rare', p: 180 },
  { id: 'rubis', c: 'piece', n: 'Sang-de-pigeon', d: 'Un rubis entier, frappé d\'or', r: 'secret', p: 0, ser: 'salon' },
  { id: 'fibre', c: 'feutre', n: 'Paddock', d: 'Carbone tressé, mat', r: 'rare', p: 190 },
  { id: 'brocart', c: 'feutre', n: 'Années folles', d: 'Éventails d\'or sur soie noire', r: 'epique', p: 420 },
  { id: 'leopard', c: 'feutre', n: 'Léopard', d: 'Aucune retenue', r: 'epique', p: 450, lim: 1 },
  { id: 'marbre', c: 'bille', n: 'Marbre', d: 'Blanc de Carrare, veines d\'or', r: 'rare', p: 180 },
  { id: 'opale', c: 'bille', n: 'Opale', d: 'Elle change de feu en tournant', r: 'epique', p: 400 },
  { id: 'galaxie', c: 'bille', n: 'Galaxie', d: 'Un ciel entier dans du verre', r: 'legendaire', p: 850 },
  { id: 'nuitneon', c: 'roulette', n: 'Minuit vingt', d: 'Laque noire, métal violet, bille allumée', r: 'epique', p: 450 },
  { id: 'ivoire', c: 'roulette', n: 'Ivoire', d: 'Bois blanchi, or jaune, bille d\'onyx', r: 'legendaire', p: 950, lim: 1 },
  { id: 'laque', c: 'roulette', n: 'Pavillon rouge', d: 'Laque vermillon et feuille d\'or', r: 'secret', p: 0, ser: 'orient' },
  { id: 'confettis', c: 'effet', n: 'Confettis d\'or', d: 'Du papier métal, noir et or', r: 'classique', p: 100 },
  { id: 'papillons', c: 'effet', n: 'Papillons', d: 'Une nuée d\'ailes bleues qui se lève', r: 'rare', p: 200 },
  { id: 'encre', c: 'effet', n: 'Encre', d: 'Une fumée violette qui se déploie', r: 'epique', p: 380 },
  { id: 'tonnerre', c: 'effet', n: 'Tonnerre', d: 'La foudre tombe sur ton gain', r: 'legendaire', p: 900 },
  { id: 'artifice', c: 'effet', n: 'Feu d\'artifice', d: 'Un bouquet final rien que pour toi', r: 'legendaire', p: 850, lim: 1 },
  { id: 'lasers', c: 'effet', n: 'Néons', d: 'Des anneaux de lumière qui claquent', r: 'secret', p: 0, ser: 'neon' },
  // ---- cadres
  { id: 'rang', c: 'cadre', n: 'Cadre de rang', d: 'Celui que tu gagnes avec tes niveaux', r: 'classique', p: 0 },
  { id: 'rivets', c: 'cadre', n: 'Hublot', d: 'Cuivre brossé, douze rivets', r: 'classique', p: 90 },
  { id: 'jeton', c: 'cadre', n: 'Jeton', d: 'La tranche d\'un jeton de la maison', r: 'classique', p: 100 },
  { id: 'engrenage', c: 'cadre', n: 'Engrenage', d: 'Acier usiné, il tourne', r: 'rare', p: 180 },
  { id: 'lauriers', c: 'cadre', n: 'Lauriers', d: 'Feuilles d\'or posées une à une', r: 'rare', p: 200 },
  { id: 'neon', c: 'cadre', n: 'Enseigne', d: 'Deux tubes de néon qui grésillent', r: 'rare', p: 240 },
  { id: 'ronces', c: 'cadre', n: 'Ronces', d: 'Des épines, et cinq roses rouges', r: 'epique', p: 380 },
  { id: 'fumee', c: 'cadre', n: 'Fumée', d: 'Elle s\'enroule et ne retombe jamais', r: 'epique', p: 380 },
  { id: 'givre', c: 'cadre', n: 'Givre', d: 'Des cristaux qui accrochent la lumière', r: 'epique', p: 420 },
  { id: 'roulette-c', c: 'cadre', n: 'Cylindre', d: 'Les 37 cases tournent autour de toi', r: 'epique', p: 450 },
  { id: 'kintsugi-c', c: 'cadre', n: 'Porcelaine', d: 'Brisée, recollée à l\'or', r: 'epique', p: 450 },
  { id: 'braises-c', c: 'cadre', n: 'Fournaise', d: 'Roche en fusion et flammes vives', r: 'legendaire', p: 850 },
  { id: 'galaxie-c', c: 'cadre', n: 'Spirale', d: 'Deux bras d\'étoiles qui tournent', r: 'legendaire', p: 900 },
  { id: 'foudre', c: 'cadre', n: 'Foudre', d: 'Des arcs électriques qui courent', r: 'legendaire', p: 950 },
  { id: 'eclipse-c', c: 'cadre', n: 'Couronne solaire', d: 'La lumière passe derrière toi', r: 'legendaire', p: 950 },
  { id: 'diamants', c: 'cadre', n: 'Rivière de diamants', d: 'Soixante-quatorze pierres serties', r: 'legendaire', p: 1200, niv: 15 },
  { id: 'orliquide', c: 'cadre', n: 'Or liquide', d: 'Il coule encore', r: 'legendaire', p: 950, lim: 1 },
  { id: 'serpent', c: 'cadre', n: 'Ouroboros', d: 'Le serpent d\'or aux yeux de rubis', r: 'legendaire', p: 950, lim: 1 },
  { id: 'phenix', c: 'cadre', n: 'Phénix', d: 'Des ailes rouge et or', r: 'secret', p: 0, ser: 'brasier' },
  // ---- bannières
  { id: 'b-nuit', c: 'ban', n: 'Velours', d: 'Le fond de la maison', r: 'classique', p: 0 },
  { id: 'b-marbre', c: 'ban', n: 'Marbre noir', d: 'Des veines d\'or dans la pierre', r: 'classique', p: 100 },
  { id: 'b-soie', c: 'ban', n: 'Soie', d: 'Un drapé rouge profond', r: 'classique', p: 100 },
  { id: 'b-paillettes', c: 'ban', n: 'Champagne', d: 'Une nuit qui pétille', r: 'rare', p: 180 },
  { id: 'b-abysse', c: 'ban', n: 'Grand bleu', d: 'La lumière descend sur un banc de poissons', r: 'rare', p: 200 },
  { id: 'b-saphir', c: 'ban', n: 'Saphir', d: 'Taillé à grandes facettes', r: 'rare', p: 220 },
  { id: 'b-eventail', c: 'ban', n: 'Art déco', d: 'Des éventails d\'or à l\'infini', r: 'epique', p: 380 },
  { id: 'b-neon', c: 'ban', n: 'Ville de nuit', d: 'Des enseignes dans l\'eau du port', r: 'epique', p: 400 },
  { id: 'b-boreale', c: 'ban', n: 'Boréale', d: 'Le ciel danse au-dessus des montagnes', r: 'epique', p: 420 },
  { id: 'b-magma', c: 'ban', n: 'Magma', d: 'La terre s\'ouvre', r: 'epique', p: 420 },
  { id: 'b-vagues', c: 'ban', n: 'Seigaiha', d: 'Vagues d\'or sur laque rouge', r: 'epique', p: 420 },
  { id: 'b-nebuleuse', c: 'ban', n: 'Nébuleuse', d: 'Là où naissent les étoiles', r: 'legendaire', p: 850 },
  { id: 'b-orage', c: 'ban', n: 'Orage', d: 'Juste avant la pluie', r: 'legendaire', p: 850, lim: 1 },
  { id: 'b-encre', c: 'ban', n: 'Encre et or', d: 'Une goutte qui se déploie', r: 'legendaire', p: 850, lim: 1 },
  { id: 'b-couronne', c: 'ban', n: 'Éclipse totale', d: 'Sept minutes de nuit', r: 'secret', p: 0, ser: 'cosmos' },
  { id: 'b-tigre', c: 'ban', n: 'Fauve', d: 'L\'or et le velours', r: 'secret', p: 0, ser: 'fauve' },
  // ---- entrées en table
  { id: 'simple', c: 'entree', n: 'Discrète', d: 'Juste ton nom', r: 'classique', p: 0 },
  { id: 'en-or', c: 'entree', n: 'Pluie de confettis', d: 'Tu arrives, la salle applaudit', r: 'rare', p: 220 },
  { id: 'en-roses', c: 'entree', n: 'Pluie de roses', d: 'Des pétales jusque sur la table', r: 'rare', p: 240 },
  { id: 'en-fumee', c: 'entree', n: 'Rideau de fumée', d: 'On devine une silhouette', r: 'epique', p: 400 },
  { id: 'en-neon', c: 'entree', n: 'Tête d\'affiche', d: 'Ton nom s\'allume en néon', r: 'epique', p: 450 },
  { id: 'en-feu', c: 'entree', n: 'Entrée de feu', d: 'Un souffle chaud, et te voilà', r: 'legendaire', p: 850 },
  { id: 'en-foudre', c: 'entree', n: 'Coup de tonnerre', d: 'Tout le monde a sursauté', r: 'legendaire', p: 950 },
  { id: 'en-givre', c: 'entree', n: 'Vent du nord', d: 'La table se couvre de glace', r: 'secret', p: 0, ser: 'polaire' }
];
// les séries : tout avoir donne un objet qui ne s'achète pas
const SKIN_SERIES = [
  { id: 'brasier', n: 'Brasier', l: ['lave', 'braises-c', 'b-magma', 'braises'], don: 'phenix' },
  { id: 'polaire', n: 'Nuit polaire', l: ['aurore', 'b-boreale', 'givre', 'opale'], don: 'en-givre' },
  { id: 'cosmos', n: 'Cosmos', l: ['eclipse', 'galaxie', 'galaxie-c', 'etoiles', 'b-nebuleuse'], don: 'b-couronne' },
  { id: 'orient', n: 'Soleil levant', l: ['kyoto', 'kimono', 'kintsugi-c', 'b-vagues'], don: 'laque' },
  { id: 'salon', n: 'Grand salon', l: ['jeton', 'roulette-c', 'brocart', 'b-eventail'], don: 'rubis' },
  { id: 'neon', n: 'Minuit vingt', l: ['neon', 'b-neon', 'nuitneon', 'en-neon'], don: 'lasers' },
  { id: 'fauve', n: 'Fauve', l: ['tigre', 'leopard', 'serpent'], don: 'b-tigre' }
];
if (typeof module !== 'undefined') module.exports = { SKINS, SKIN_CATS, SKIN_RARETES, SKIN_SERIES };

/* ---------- Dans le navigateur ---------- */
const Skins = typeof document === 'undefined' ? null : (() => {
  const IMG = '/img/skins/', DEPART = {}, PAR_ID = {}; SKIN_CATS.forEach(c => { DEPART[c[0]] = c[3]; }); SKINS.forEach(s => { PAR_ID[s.id] = s; });
  const st = document.createElement('style'); st.textContent = SKINS.filter(s => s.c === 'dos' && !['bordeaux', 'nuit', 'ebene'].includes(s.id)).map(s => `.k-dos-${s.id}{background-image:url(${IMG}dos/${s.id}.webp)}`).join('')
    + 'html[data-feutre] .k-feutre{background:radial-gradient(95% 80% at 50% 32%,rgb(255 255 255/.12),transparent 62%),radial-gradient(120% 105% at 50% 40%,transparent 40%,rgb(0 0 0/.55) 108%),var(--tissu);background-size:auto,auto,320px}'
    + 'html[data-feutre] .rt{background:linear-gradient(rgb(0 0 0/.34) 0 0),var(--tissu) 0 0/300px;background-blend-mode:normal}'; document.head.append(st);
  let etat = null; S.skins = Object.assign({}, DEPART);
  const bon = (c, id) => PAR_ID[id] && PAR_ID[id].c === c;
  let essai = null; const mien = c => (essai && essai[c]) || S.skins[c]; // essai = objet porté le temps d'une mini-scène de la boutique, chez soi seulement
  // ce que porte quelqu'un : rien = moi, un nom, ou un joueur de la room
  function de(j, c) {
    if (j === undefined || j === null) return mien(c);
    const nom = typeof j === 'string' ? j : j.name; if (nom === S.myName) return mien(c);
    const p = typeof j === 'string' ? ((typeof Jeux !== 'undefined' && Jeux.room() ? Jeux.room().players : []).find(x => x.name === nom)) : j, v = p && p.x && p.x.bout && p.x.bout[c];
    return bon(c, v) ? v : DEPART[c];
  }
  const dos = (style, j) => { const d = de(j, 'dos'); return d === DEPART.dos ? style || 'bordeaux' : d; };
  const dosImage = style => { const d = dos(style); return ['bordeaux', 'nuit', 'ebene'].includes(d) ? `/img/kit/dos-${d}.svg` : `${IMG}dos/${d}.webp`; }; // la photo du dos, pour les jeux qui la dessinent eux-mêmes
  // --sj : feuille de jetons vus de dessus et posés sur la table ; --sjp : vus de la table de poker. « initial » = série de la maison
  const jetons = j => { const v = de(j, 'jetons'); return v === DEPART.jetons ? '--sj:initial;--sjp:initial;' : `--sj:url(${IMG}jetons/${v}.webp);--sjp:url(${IMG}jetons/${v}-po.webp);`; };
  function applique() {
    const r = document.documentElement, v = mien('jetons'); for (const [k, s] of [['--sj', ''], ['--sjp', '-po']]) v === DEPART.jetons ? r.style.removeProperty(k) : r.style.setProperty(k, `url(${IMG}jetons/${v}${s}.webp)`);
    const f = mien('feutre'); if (f === DEPART.feutre) { delete r.dataset.feutre; r.style.removeProperty('--tissu'); } else { r.dataset.feutre = f; r.style.setProperty('--tissu', `url(${IMG}tapis/${f}.webp)`); }
    ['pile', 'face'].forEach((q, i) => document.querySelectorAll(`#cfPlat img:nth-child(${i + 1}), #cf${q[0].toUpperCase() + q.slice(1)} img`).forEach(e => { if (e.getAttribute('src') !== photo(q)) e.src = photo(q); }));
    if (typeof Bus !== 'undefined') Bus.dit('skins', S.skins);
  }
  const photo = q => mien('piece') === DEPART.piece ? `/img/cf/${q}.webp` : `${IMG}pieces/${mien('piece')}-${q}.webp`; // ma pièce, côté pile ou côté face
  /* tapis : la photo de la table est repeinte avec le tissu choisi, là où le masque dit « feutre » ; les dorures et le bois ne bougent pas.
     masque = /img/skins/tapis/<jeu>-<v|h>.webp (gris = lumière reçue, transparence = feutre). Résultat gardé en mémoire.
     Le baccara garde son tapis : ses cases de couleur disent où miser. */
  const peints = new Map(), charge = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  function tapis(src, id = mien('feutre')) {
    const m = /^\/img\/(bj|bt|po)\/table-([vh])\.webp$/.exec(src || ''); if (!m || id === DEPART.feutre || !PAR_ID[id]) return Promise.resolve(src);
    const cle = id + src; if (peints.has(cle)) return peints.get(cle); if (peints.size > 5) peints.delete(peints.keys().next().value);
    const p = Promise.all([charge(src), charge(`${IMG}tapis/${m[1]}-${m[2]}.webp`), charge(`${IMG}tapis/${id}.webp`)]).then(([t, q, f]) => {
      const L = t.naturalWidth, H = t.naturalHeight, toile = () => Object.assign(document.createElement('canvas'), { width: L, height: H }), a = toile(), x = a.getContext('2d'), k = L / 1500 * (m[2] === 'v' ? 1.35 : .9);
      const pa = x.createPattern(f, 'repeat'); pa.setTransform(new DOMMatrix([k, 0, 0, k * .86, 0, 0])); x.drawImage(q, 0, 0, L, H); x.globalCompositeOperation = 'source-in'; x.fillStyle = pa; x.fillRect(0, 0, L, H); x.globalCompositeOperation = 'multiply'; x.drawImage(q, 0, 0, L, H); // tissu × lumière
      x.globalCompositeOperation = 'destination-in'; x.drawImage(q, 0, 0, L, H); const b = toile(), y = b.getContext('2d'); y.drawImage(t, 0, 0); y.drawImage(a, 0, 0); return new Promise(ok => b.toBlob(z => ok(z ? URL.createObjectURL(z) : src), 'image/webp', .9));
    }).catch(() => { peints.delete(cle); return src; });
    peints.set(cle, p); return p;
  }
  // scripts chargés à la demande
  const V = ((document.currentScript || {}).src || '').split('?')[1] || '', scripts = {}, script = f => scripts[f] || (scripts[f] = new Promise((ok, ko) => { const e = document.createElement('script'); e.src = f + (V ? '?' + V : ''); e.onload = ok; e.onerror = () => { delete scripts[f]; e.remove(); ko(new Error(f)); }; document.head.append(e); }));
  const effets = () => script('/js/effets-gain.js').then(() => Effets);
  const TRAINES = { braises: [1, .34, .08], petales: [1, .16, .30], plumes: [.42, .40, 1], cristal: [.62, .88, 1], etoiles: [.72, .46, 1], confettis: [1, .76, .36], papillons: [.34, .66, 1], encre: [.52, .30, .92], tonnerre: [.52, .58, 1], artifice: [1, .50, .46], lasers: [1, .20, .66] }, traine = () => TRAINES[mien('effet')] || null; // couleur de la traînée au Crash
  function porte(e) { const n = Object.assign({}, DEPART); for (const c in e) if (bon(c, e[c])) n[c] = e[c]; if (Object.keys(n).every(c => n[c] === S.skins[c])) return; S.skins = n; applique(); }
  let boutP = null;
  window.ouvreBoutique = (cat, id) => { const css = '/css/boutique.css'; if (!boutP) boutP = Promise.all([new Promise((ok, ko) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = css + (V ? '?' + V : ''); l.onload = ok; l.onerror = ko; document.head.append(l); }), Jeux.moteurs('boutique'), script('/js/boutique.js')]).catch(e => { boutP = null; throw e; }); return boutP.then(() => Boutique.ouvre(cat, id)).catch(e => { console.error(e); czToast('La boutique n\'a pas pu s\'ouvrir. Réessaie.'); }); };
  socket.on('auth-ok', () => socket.emit('bout-get'));
  socket.on('bout-etat', d => { etat = d; porte(d.e); entree(); if (typeof Bus !== 'undefined') Bus.dit('bout', d); });
  // entrées de la boutique : accueil et profil
  const gemmes = () => etat ? (etat.tout ? 'Tout est à toi' : `${etat.g.toLocaleString('fr-FR')} gemme${etat.g > 1 ? 's' : ''}`) : '', vues = n => ['dos', 'jetons', 'avion', 'piece', 'bille', 'feutre', 'roulette', 'effet'].slice(0, n).map(c => `<img src="${IMG}apercus/${mien(c)}.webp" alt="" loading="lazy">`).join('');
  const entree = () => { const e = document.getElementById('boutAccueil'); if (e && etat) e.innerHTML = `<img class="bt-gem" src="${IMG}gemme.webp" alt=""><span class="am-txt"><strong>Boutique</strong><small>${etat.v && etat.v.jour ? 'Un cadeau t\'attend' : gemmes()}</small></span><span class="bt-tas">${vues(3)}</span>`; };
  const carteProfil = () => etat ? `<button type="button" class="bt-profil" data-a="boutique"><span class="bt-tas">${vues(5)}</span><span class="am-txt"><strong>Boutique et collection</strong><small>${etat.p.length} objets sur ${SKINS.length}, ${gemmes().toLowerCase()}</small></span>${Kit.icone('droite', 20)}</button>` : '';
  // prix du moment (promo du jour), objet limité en vente ou non
  const promo = id => { const x = etat && etat.v && etat.v.promo.find(p => p[0] === id); return x ? x[1] : null; }, prix = s => promo(s.id) || s.p, enVente = s => !s.lim || !!(etat && etat.v && etat.v.lim.includes(s.id));
  return { prix, promo, enVente, entree, carteProfil, essaie(o) { essai = o; applique(); }, mien, de, dos, dosImage, jetons, tapis, photo, effets, traine, script, porte, applique, IMG, DEPART, PAR_ID, get etat() { return etat; } };
})();
