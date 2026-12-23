'use strict';
/* =====================================================================
   KIT.JS — la boîte à outils graphique commune à tous les jeux
   Chargé juste après core.js. Tout est dans l'objet global `Kit`. Classes CSS : préfixe « k- » (css/kit.css).
   Les fonctions qui renvoient du HTML renvoient une CHAÎNE (à mettre dans un gabarit `…${Kit.icone('cle')}…`).

   ICÔNES   Kit.icone(nom, taille?)          → <svg> au trait, prend la couleur du texte ; taille en px (sinon 1.25em)
            Kit.icones                       → tableau de tous les noms
            Noms : retour fermer musique muet son minuterie horloge jeton graphique chat monde volume profil stop cle trophee cadenas
              annuler effacer relancer reglages plus moins haut bas gauche droite eclair auto info regle couronne cadeau boutique ami amis
              inviter lien qr copier partager oeil oeil-barre envoyer cartes de roulette bombe cheval ticket grille pierre feuille ciseaux
              robot feu etoile coche croix alerte telecharger plein-ecran main main-stop deux partager-cartes pile face
              pique coeur carreau trefle lecture pause sortie cloche recherche palette bouclier cible crayon podium lune avion poker gratter medaille bille
              gemme photo calendrier gain etincelles machine drapeau onde explosion avance infini baisse
            Kit.icone('jeton') est la monnaie du jeu (remplace l'ancien emoji) : dorée, pleine, et photo réelle dès 28 px.
            Kit.montant(1250)                → « 1 250 » suivi du jeton, insécable
            Dans du texte simple (textContent), tu peux aussi laisser le caractère 🪙 : la police « KitIcones » (css/kit.css) l'affiche avec
            notre jeton, et environ 80 autres émojis (⏳ 🎵 🔒 🏆 ✅…) avec nos icônes. Un nouveau jeu utilise quand même Kit.icone().
   JETONS   Kit.jeton(valeur, taille?, opts) → photo de jeton avec le montant net par-dessus. valeur libre : 75 prend la couleur du 50, 2400 affiche « 2,4k ».
                                               opts = { texte:'5 €', classe:'' }
            Kit.pile(montant, taille?, max?) → petite pile de jetons (vue du dessus) qui représente le montant, le total écrit sur celui du haut
            La série (matière) suit le skin équipé : variable CSS --sj, voir skins.js
            Images : /img/kit/jeton-<v>.webp (dessus, sans chiffre), pile-<v>.webp (pile 3/4 avec ombre), tranche-<v>.webp ; v = 1 5 10 25 50 100 500 1000 5000
   CARTES   rang : 0 = As, 1..8 = 2..9, 9 = 10, 10 = Valet (J), 11 = Dame (Q), 12 = Roi (K)     couleur : 0 pique, 1 cœur, 2 carreau, 3 trèfle
            Kit.carte(rang, couleur, {taille, classe})   taille = largeur en px (sinon variable CSS --k-t, 72px par défaut ; hauteur = largeur × 1,4)
            Kit.dos(style?, {taille, classe, de})        style : 'bordeaux' (défaut) 'nuit' 'ebene' ; remplacé par le dos équipé (de = nom du joueur, sinon moi ; voir skins.js)
            Kit.carte3d(rang|null, couleur|null, {dos, taille, ouverte, classe})   carte recto + dos qui se retourne en 3D ; null = carte cachée (le client ne la connaît pas)
            Kit.revele(el, rang, couleur)    pose la face et retourne une carte3d ;  Kit.cache(el)  la remet face cachée
            Kit.nomCarte(rang, couleur)      « Dame de cœur »
            Kit.precharge('cartes','pieces') à appeler dans ouvre() d'un jeu de cartes : tout est prêt avant la première donne
   MISE     const m = Kit.mise(el, { id, defaut:50, etiquette:'Ta mise', valeurs:[10,50,100,500], min:1, max, onChange(v){} })
            construit le contrôle complet dans el (champ, ÷2, ×2, Max, 4 jetons). Lit le solde dans S.balance.
            m.valeur() → entier (0 si vide) ; m.fixe(v) ; m.actif(false) pour verrouiller pendant une partie ; m.champ = l'<input> ; m.el
   EFFETS   Kit.pieces(depuis, vers, n=12)   vol de vraies pièces d'un élément (ou {x,y}) vers un autre ; Promise résolue à l'arrivée ; vers omis = le solde visible
            Kit.compte(el, de, vers, ms=700, {signe:false, suffixe:''}) → chiffres qui défilent (format français) ; relancer sur le même el remplace l'ancien
            Kit.calme()                      → true si le joueur veut peu d'animations (réglage du téléphone ou mode léger)
   OBJETS   Kit.image(nom, taille?, alt?)    → <img> : sabot coupe-or coupe-argent coupe-bronze couronne de donneur cadeau pieces piece-pile piece-face jeton-128
            Feuilles de sprites : /img/kit/piece-tourne.webp (16 cases de 96 px, 8 par ligne, axe vertical) ;
            /img/kit/piece-lancer.webp (24 cases de 200 px, 8 par ligne : pile = case 0, face = case 12, la pièce bascule en avant)
   MATIÈRES (CSS) .k-feutre .k-velours .k-bois .k-cuir .k-laiton .k-marbre .k-papier, .k-cadre-bois (bord de table en bois + filet de laiton)
            Teinte : --f1 / --f2 du monde pour feutre et velours, --ac pour les filets. Voir l'en-tête de css/kit.css.
   ===================================================================== */
const Kit = (() => {
  const IMG = '/img/kit/';
  /* ---------- Icônes : grille 24, trait 1.75, bouts ronds. '*' = forme légèrement remplie, '.' = pleine, '<' = SVG brut ---------- */
  const rond = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  const boite = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
  const PION = '*' + rond(9.5, 7.4, 3.7), CORPS = '*M2.8 20.2c.5-3.7 3.2-5.9 6.7-5.9s6.2 2.2 6.7 5.9z', HP = '*M3.8 9.4h3.5L12 5.4v13.2l-4.7-4H3.8z';
  const I = {
    retour: ['M15 5l-7 7 7 7'], fermer: ['M6.5 6.5l11 11M17.5 6.5l-11 11'], croix: ['M6 6l12 12M18 6L6 18'], coche: ['M4.8 12.8l4.7 4.7L19.2 7.3'],
    musique: ['*' + rond(6.4, 17.6, 2.7), '*' + rond(16.5, 15.6, 2.7), 'M9.1 17.6V6.4l10.1-2.1v11.3M9.1 10l10.1-2.1'],
    muet: [HP, 'M15.8 9.6l5 5M20.8 9.6l-5 5'], son: [HP, 'M15.4 9.3a4 4 0 0 1 0 5.4M18 6.7a7.6 7.6 0 0 1 0 10.6'], volume: [HP, 'M15.4 9.3a4 4 0 0 1 0 5.4M18 6.7a7.6 7.6 0 0 1 0 10.6'],
    minuterie: ['*' + rond(12, 13.6, 7.3), 'M12 13.6V9.7M9.6 2.9h4.8M12 2.9v3.3M18.3 6.7l1.2 1.2'], horloge: ['*' + rond(12, 12, 8.7), 'M12 6.9v5.4l3.4 2'],
    graphique: ['M3.8 4v14.3a1.7 1.7 0 0 0 1.7 1.7h14.7', 'M7.6 15.2l3.6-4.7 3.1 2.6 5.4-6.6', 'M15.9 6.3l3.9.1-.2 3.9'],
    chat: ['*M5.6 4.2h12.8A2.6 2.6 0 0 1 21 6.8v7.4a2.6 2.6 0 0 1-2.6 2.6H12l-4.7 3.7v-3.7H5.6A2.6 2.6 0 0 1 3 14.2V6.8a2.6 2.6 0 0 1 2.6-2.6z', 'M7.9 9h8.2M7.9 12.4h5'],
    monde: ['*' + rond(12, 12, 8.8), 'M3.2 12h17.6', 'M12 3.2c2.6 2.5 3.9 5.5 3.9 8.8s-1.3 6.3-3.9 8.8c-2.6-2.5-3.9-5.5-3.9-8.8S9.4 5.700 12 3.200z'],
    profil: ['*' + rond(12, 7.700, 4), '*M4.300 20.400c.6-3.900 3.700-6.100 7.700-6.100s7.100 2.200 7.700 6.100z'], ami: [PION, CORPS, '.M18.700 12.700c-1.600-1-3-2.200-3-3.700 0-1 .7-1.700 1.600-1.700.6 0 1.100.3 1.400.9.3-.6.800-.9 1.400-.9.9 0 1.600.7 1.600 1.700 0 1.500-1.400 2.700-3 3.700z'],
    amis: [PION, CORPS, 'M15.300 3.900a3.700 3.700 0 0 1 0 7M18.200 14.700c1.700.9 2.800 2.900 3.100 5.500'], inviter: [PION, CORPS, 'M18.700 7.300v6.200M15.600 10.400h6.200'],
    stop: ['*' + boite(5.500, 5.500, 13, 13, 2.400)], lecture: ['*M8 5.300v13.400a.8.8 0 0 0 1.200.7l10.500-6.700a.8.8 0 0 0 0-1.400L9.200 4.600a.8.8 0 0 0-1.200.7z'], pause: ['*' + boite(6, 5, 4, 14, 1.300), '*' + boite(14, 5, 4, 14, 1.300)],
    cle: ['*' + rond(7.800, 15.700, 4.300), 'M10.900 12.600L19.800 3.700M16.300 7.200l2.900 2.900M13.400 10.100l2 2'],
    trophee: ['*M7.300 3.800h9.400v6.300a4.700 4.700 0 0 1-9.400 0z', 'M7.300 5.500H4c0 3.500 1.300 5.300 3.700 5.700M16.700 5.500H20c0 3.500-1.300 5.300-3.700 5.700M12 14.800v2.700M8 20.500h8M9.500 20.500c0-1.900.9-3 2.500-3s2.500 1.100 2.500 3'],
    medaille: ['M8.300 3.500l3 6M15.700 3.500l-3 6', '*' + rond(12, 14.800, 5.700), 'M12 11.900l.9 1.900 2.100.3-1.500 1.400.4 2.100-1.900-1-1.900 1 .4-2.100L9 14.100l2.100-.3z'],
    cadenas: ['*' + boite(4.800, 10.400, 14.400, 10.200, 2), 'M8 10.400V7.700a4 4 0 0 1 8 0v2.700M12 14.400v2.200'],
    annuler: ['M8.600 4.800L4.300 9l4.300 4.200', 'M4.500 9h9.300a5.300 5.300 0 0 1 0 10.600H8.200'],
    effacer: ['M4.300 6.500h15.400M9.300 6.500V4.700a1.200 1.200 0 0 1 1.200-1.200h3a1.200 1.200 0 0 1 1.200 1.200v1.800', '*M6.200 6.500l.9 12.200a1.900 1.900 0 0 0 1.900 1.800h6a1.900 1.900 0 0 0 1.900-1.800l.9-12.200z', 'M10.200 10.500v6M13.800 10.500v6'],
    relancer: ['M19.700 12a7.700 7.700 0 1 1-2.400-5.600', 'M19.900 3.300v4.300h-4.300'], reglages: ['M3.800 7.500h8.500M17.600 7.500h2.600M3.800 16.500h2.600M11.700 16.500h8.500', '*' + rond(14.900, 7.500, 2.700), '*' + rond(9.100, 16.500, 2.700)],
    plus: ['M12 5v14M5 12h14'], moins: ['M5 12h14'], haut: ['M5.500 15.200L12 8.700l6.500 6.500'], bas: ['M5.500 8.800l6.500 6.500 6.500-6.500'], gauche: ['M15.200 5.500L8.700 12l6.500 6.500'], droite: ['M8.800 5.500l6.500 6.500-6.500 6.500'],
    eclair: ['*M13.400 2.800L5 13.500h5.700l-1.100 7.700L18.200 10.500h-5.900z'], auto: ['M4 12a8 8 0 0 1 13.700-5.600M20 12a8 8 0 0 1-13.700 5.600', 'M18.200 3.100v3.700h-3.700M5.800 20.900v-3.700h3.700', '.M10.300 9.200v5.600l4.700-2.800z'],
    info: ['*' + rond(12, 12, 8.800), 'M12 11.200v5', '.' + rond(12, 7.900, 1.150)], alerte: ['*M10.500 4.300a1.700 1.700 0 0 1 3 0l7.300 12.900a1.700 1.700 0 0 1-1.500 2.500H4.700a1.700 1.700 0 0 1-1.500-2.500z', 'M12 9.300v4.300', '.' + rond(12, 16.500, 1.100)],
    regle: ['*M5 5.300A2.300 2.300 0 0 1 7.300 3H19v14.300H7.300A2.300 2.300 0 0 0 5 19.600z', 'M5 19.300c0 1 .9 1.700 2.300 1.700H19v-3.700M9 7.300h6M9 10.900h4'],
    couronne: ['*M4.100 17.300L2.900 7.600l5.200 3.900L12 4.700l3.900 6.800 5.200-3.900-1.200 9.700z', 'M4.600 20.500h14.800'],
    cadeau: ['*' + boite(4.500, 11.400, 15, 9.200, 1.700), '*' + boite(3.300, 7.700, 17.400, 3.700, .9), 'M12 7.700v12.900', 'M12 7.500C9.800 7.500 7 7 7 5 7 2.500 11 2.700 12 7.500c1-4.800 5-5 5-2.500 0 2-2.800 2.500-5 2.500z'],
    boutique: ['M4.600 10.700v8a1.800 1.800 0 0 0 1.800 1.800h11.200a1.800 1.800 0 0 0 1.800-1.800v-8', '*M4.900 3.500h14.200l2 4.600a3 3 0 0 1-6 .2 3.100 3.100 0 0 1-6.200 0 3 3 0 0 1-6-.2z', 'M9.500 20.500v-4.600a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v4.600'],
    lien: ['M10.100 13.900a4.200 4.200 0 0 0 5.900 0l3.300-3.300a4.200 4.200 0 0 0-5.900-5.900l-1.200 1.200', 'M13.900 10.100a4.200 4.200 0 0 0-5.900 0l-3.300 3.300a4.200 4.200 0 0 0 5.900 5.900l1.200-1.200'],
    qr: ['*' + boite(3.700, 3.700, 6.600, 6.600, 1.300), '*' + boite(13.700, 3.700, 6.600, 6.600, 1.300), '*' + boite(3.700, 13.700, 6.600, 6.600, 1.300), 'M13.900 13.900h2.400v2.400M20.200 13.900v2.500M13.900 20.200v-.6M17 20.200h3.200v-1.300'],
    copier: ['*' + boite(8.200, 8.200, 12, 12, 2.200), 'M15.800 5.300a2 2 0 0 0-2-1.800H5.700a2.200 2.200 0 0 0-2.200 2.200v8.100a2 2 0 0 0 1.800 2'],
    partager: ['M12 15V3.600M7.700 7.700L12 3.400l4.300 4.300', 'M5 12.600v5.800a2.100 2.100 0 0 0 2.100 2.100h9.800a2.100 2.100 0 0 0 2.100-2.100v-5.800'], telecharger: ['M12 3.500v11.600M7.700 11l4.300 4.300 4.300-4.300', 'M5 15.500v2.900a2.100 2.100 0 0 0 2.100 2.100h9.800a2.100 2.100 0 0 0 2.100-2.100v-2.900'],
    oeil: ['*M2.400 12S5.900 5.400 12 5.400 21.600 12 21.600 12 18.100 18.600 12 18.600 2.400 12 2.400 12z', rond(12, 12, 2.900)], 'oeil-barre': ['M9.300 5.800a9 9 0 0 1 2.700-.4c6.100 0 9.600 6.600 9.600 6.600a16 16 0 0 1-2.500 3.300M6.200 7.500A15.800 15.800 0 0 0 2.400 12s3.500 6.600 9.600 6.600a9.200 9.200 0 0 0 4.200-1M4 4l16 16', 'M10 10.100a2.900 2.900 0 0 0 4 4'],
    envoyer: ['*M20.900 3.100L3 10.500l7.100 3.400 3.400 7.100z', 'M20.900 3.100L10.100 13.900'], sortie: ['M13.500 4H6.700a1.900 1.900 0 0 0-1.900 1.900v12.200A1.900 1.900 0 0 0 6.700 20h6.800', 'M10 12h10M16.200 8.200L20 12l-3.800 3.800'],
    cartes: ['<rect x="4.200" y="5.800" width="9.600" height="13.600" rx="1.700" transform="rotate(-9 9 12.600)" class="k-f"/>', '<path d="M12.300 4.300l5.900 1a1.700 1.700 0 0 1 1.400 2l-1.900 10.500a1.700 1.700 0 0 1-1.500 1.400"/>', '.M8.900 9.500c.6 1.200 1.400 2.200 2.400 3.100-1 .9-1.800 1.900-2.400 3.100-.6-1.200-1.400-2.200-2.400-3.100 1-.9 1.800-1.900 2.400-3.100z'],
    de: ['*' + boite(4, 4, 16, 16, 3.600), '.' + rond(8.600, 8.600, 1.350), '.' + rond(15.400, 8.600, 1.350), '.' + rond(12, 12, 1.350), '.' + rond(8.600, 15.400, 1.350), '.' + rond(15.400, 15.400, 1.350)],
    roulette: ['*' + rond(12, 12, 8.900), rond(12, 12, 3.100), 'M12 3.100v5.800M12 15.100v5.800M3.100 12h5.800M15.100 12h5.800M5.700 5.700l4.100 4.100M14.200 14.200l4.100 4.100', '.' + rond(17, 7, 1.350)],
    bombe: ['*' + rond(10.300, 14, 6.900), 'M15.200 9.100l2-2c1-1 .6-2.700 2-3.400M6.900 13.500a3.600 3.600 0 0 1 2.900-3M20.900 6.500l-.9-.4M17.600 3.200l.3-.9M21.300 3.300l.7-.6'],
    cheval: ['*M6.700 20.500c-.1-4.300 3-5.400 3.500-8.300-1.500 1.200-3 2.200-4.600 1.700-1.500-.5-2-2.100-1.200-3.300L7.900 6.300 8 3l3.100 2.100c5.200.3 8.100 4.200 8.100 9.500v5.900z', 'M14 7.800c1.700 1.200 2.500 3.200 2.500 5.700', '.' + rond(9.700, 8.700, .95)],
    ticket: ['*M5 5.400h14a1.600 1.600 0 0 1 1.600 1.600v2.600a2.500 2.500 0 0 0 0 4.800V17a1.600 1.600 0 0 1-1.600 1.600H5A1.600 1.600 0 0 1 3.400 17v-2.600a2.500 2.500 0 0 0 0-4.800V7A1.600 1.600 0 0 1 5 5.400z', 'M14.400 8.400v1.300M14.400 11.400v1.300M14.400 14.400v1.300'],
    gratter: ['*M5 5.400h14a1.600 1.600 0 0 1 1.600 1.600v10a1.600 1.600 0 0 1-1.600 1.600H5A1.600 1.600 0 0 1 3.400 17V7A1.600 1.600 0 0 1 5 5.400z', 'M6.800 14.800l4.700-6M9.700 15.300l5.300-6.800M13.700 15.200l3.500-4.500'],
    grille: ['*' + boite(4, 4, 6.700, 6.700, 1.500), '*' + boite(13.300, 4, 6.700, 6.700, 1.500), '*' + boite(4, 13.300, 6.700, 6.700, 1.500), '*' + boite(13.300, 13.300, 6.700, 6.700, 1.500)],
    pierre: ['*M7.500 5.300l6.200-1.500 5.200 4.400 1.700 6.300-4.300 5-8.300.7-4.700-5.500 1-6z', 'M7.500 5.300l2.900 4.900-7 4.500M10.400 10.200l6.500.8 3.700 3.500M16.900 11l2-2.800M10.400 10.200L8.100 20.100'],
    feuille: ['*M6.600 3.500h7.600l4.400 4.400v10.800a1.800 1.800 0 0 1-1.800 1.800H6.600a1.800 1.800 0 0 1-1.800-1.800V5.300a1.800 1.800 0 0 1 1.800-1.800z', 'M14 3.700v4.400h4.400M8.500 12.200h6.600M8.500 15.700h4.300'],
    ciseaux: ['*' + rond(6.600, 17.400, 2.900), '*' + rond(17.400, 17.400, 2.900), 'M8.200 15L17.300 3.500M15.800 15L6.700 3.500'],
    robot: ['*' + boite(4.700, 8.300, 14.600, 11.400, 2.600), 'M12 8.300V5.200M2.400 12.400v3.200M21.600 12.400v3.200M9.600 16.300h4.800', '.' + rond(12, 4.200, 1.300), '.' + rond(9.100, 12.500, 1.250), '.' + rond(14.900, 12.500, 1.250)],
    feu: ['*M12 21.200c-4 0-6.800-2.700-6.800-6.400 0-4.200 3.800-5.600 4.200-11.800 3.500 1.300 5.100 4.200 4.900 7 .9-.4 1.500-1.200 1.700-2.200 1.800 1.900 2.800 4.200 2.800 7 0 3.700-2.800 6.400-6.800 6.400z', 'M12 21.200c-1.800 0-3-1.200-3-3 0-1.900 1.700-2.700 2.700-4.700 2 1.300 3.300 2.800 3.300 4.700 0 1.800-1.200 3-3 3z'],
    etoile: ['*M12 3.100l2.700 5.700 6.200.8-4.500 4.300 1.100 6.200-5.500-3-5.500 3 1.100-6.200-4.500-4.300 6.200-.8z'], cloche: ['*M6.300 10.200a5.700 5.700 0 0 1 11.400 0c0 5 1.900 6.200 1.900 6.200H4.400s1.900-1.200 1.900-6.200z', 'M10 19.600a2.300 2.300 0 0 0 4 0'],
    'plein-ecran': ['M4 9V5.500A1.500 1.500 0 0 1 5.500 4H9M15 4h3.500A1.500 1.500 0 0 1 20 5.500V9M20 15v3.500a1.500 1.500 0 0 1-1.500 1.500H15M9 20H5.500A1.500 1.500 0 0 1 4 18.500V15'],
    main: ['*M9 12.600V4.900a1.600 1.600 0 0 1 3.200 0v5.300l4.900 1.100a2.500 2.500 0 0 1 1.900 2.800l-.6 3.500a3.500 3.500 0 0 1-3.400 2.900h-3.200a4.200 4.200 0 0 1-3.400-1.700l-3.500-4.700a1.600 1.600 0 0 1 2.400-2.200z', 'M5.800 5.600a5 5 0 0 1 1.400-2.800M15.400 5.600A5 5 0 0 0 14 2.800'],
    'main-stop': ['*M7.300 12.700V6.400a1.450 1.450 0 0 1 2.900 0V4.600a1.450 1.450 0 0 1 2.900 0v1.100a1.450 1.450 0 0 1 2.900 0v2.600a1.450 1.450 0 0 1 2.900 0V15c0 3.700-2.400 6-5.900 6-2.900 0-4.400-1.200-5.700-3.500l-2.700-4.700a1.450 1.450 0 0 1 2.400-1.600z', 'M10.200 6.400v5M13.100 5.700v5.500M16 8.300v3.200'],
    deux: ['M3.600 9.700l6 6M9.600 9.700l-6 6', 'M13.300 9a3.500 3.500 0 1 1 6.500 1.900c-1 1.800-4.300 3.700-6.600 6.500h7.400'],
    'partager-cartes': ['<rect x="3.300" y="6.200" width="7" height="10.600" rx="1.500" transform="rotate(-10 6.800 11.500)" class="k-f"/>', '<rect x="13.700" y="6.200" width="7" height="10.600" rx="1.500" transform="rotate(10 17.200 11.500)" class="k-f"/>', 'M10 20.800H4.800M6.500 19l-1.800 1.800 1.800 1.800M14 20.800h5.200M17.500 19l1.800 1.800-1.800 1.800'],
    pile: ['*' + rond(12, 12, 8.900), 'M9.700 9.300l2.700-1.900v9.200M9.700 16.600h5.300'], face: ['*' + rond(12, 12, 8.900), 'M14.900 18.400c0-1.400.2-2.200.9-3.100 1-1.300 1.300-2.600.9-4.200-.6-2.400-2.500-3.700-4.700-3.700-2.700 0-4.400 1.700-4.400 4.100L6.500 13.700l1.300.5v1.300c0 .9.5 1.300 1.400 1.300h1.200v1.700M9.900 11.400h.1'],
    pique: ['.M12 2.800c1.900 3.900 8.600 7 8.600 12a4.300 4.300 0 0 1-4.400 4.400c-1.400 0-2.500-.6-3.200-1.600.2 1.700.9 2.900 2.300 3.600H8.700c1.400-.7 2.100-1.900 2.300-3.600-.7 1-1.800 1.600-3.200 1.600a4.300 4.300 0 0 1-4.400-4.400c0-5 6.700-8.100 8.600-12z'], coeur: ['.M12 21C9.700 17.100 2.900 13.500 2.900 8.100A4.700 4.700 0 0 1 7.700 3.300c2 0 3.600 1.100 4.300 3 .7-1.900 2.300-3 4.300-3a4.700 4.700 0 0 1 4.800 4.800c0 5.400-6.800 9-9.100 12.900z'],
    carreau: ['.M12 2.500c2.100 3.800 4.600 6.900 7.500 9.500-2.900 2.600-5.400 5.700-7.500 9.500-2.100-3.800-4.600-6.900-7.500-9.500 2.900-2.600 5.400-5.700 7.500-9.500z'], trefle: ['.M12 2.800a4.300 4.300 0 0 1 3.200 7.200 4.300 4.300 0 1 1-2.600 6.900c.2 2.100.9 3.400 2.500 4.300H8.900c1.600-.9 2.300-2.200 2.500-4.300A4.300 4.300 0 1 1 8.800 10 4.300 4.300 0 0 1 12 2.800z'],
    recherche: ['*' + rond(10.700, 10.700, 6.500), 'M15.500 15.500l4.900 4.900'], crayon: ['*M4.200 19.800l.9-4.100L16 4.800a1.900 1.900 0 0 1 2.700 0l.5.5a1.900 1.900 0 0 1 0 2.700L8.300 18.900z', 'M14 6.800l3.200 3.200'],
    palette: ['*M12 3.200c-5 0-8.900 3.700-8.900 8.500S7 20.800 11.300 20.800c1.400 0 2-1 1.600-2.200-.5-1.500.4-2.700 1.900-2.700h2.100c2.300 0 4-1.700 4-4.200 0-4.900-3.900-8.500-8.900-8.500z', '.' + rond(7.700, 11.500, 1.200), '.' + rond(10.700, 7.700, 1.200), '.' + rond(15.300, 8.300, 1.200)],
    bouclier: ['*M12 3.100l7.200 2.600v5.500c0 4.600-3 8-7.200 9.700-4.200-1.700-7.200-5.100-7.200-9.700V5.700z', 'M8.900 11.900l2.200 2.200 4-4.200'], cible: ['*' + rond(12, 12, 8.800), rond(12, 12, 4.800), '.' + rond(12, 12, 1.400)],
    podium: ['*' + boite(9, 7.800, 6, 12.400, .8), 'M9 12.300H4.300a.8.8 0 0 0-.8.8v7.100H9M15 14.500h4.700a.8.8 0 0 1 .8.8v4.900H15', '.' + rond(12, 4.300, 1.500)], lune: ['*M20 14.300A8.400 8.400 0 0 1 9.700 4a8.400 8.400 0 1 0 10.300 10.300z'],
    avion: ['*M20.700 3.300c-1-1-2.700-.7-3.800.4l-3.200 3.200-8.500-2.400-1.600 1.600 7 3.900-3 3-2.700-.4-1.300 1.300 3.300 2 2 3.300 1.300-1.300-.4-2.700 3-3 3.900 7 1.600-1.600-2.400-8.500 3.200-3.200c1.100-1.100 1.400-2.800.4-3.800z'],
    gemme: ['*M7 4h10l4.300 5.500L12 20.600 2.700 9.500z', 'M2.900 9.500h18.200M7 4l2 5.500L12 20.400l3-10.900L17 4M9 9.500L12 4l3 5.500'], photo: ['*M4.900 7h2.800l1.500-2.500h5.600L16.300 7h2.800A1.900 1.900 0 0 1 21 8.900v8.700a1.900 1.900 0 0 1-1.900 1.900H4.900A1.900 1.900 0 0 1 3 17.600V8.900A1.900 1.900 0 0 1 4.900 7z', rond(12, 13, 3.500)],
    calendrier: ['*' + boite(3.800, 5.200, 16.400, 15, 2.200), 'M3.800 10h16.400M8.200 3.300v3.700M15.800 3.300v3.700', '.' + rond(8.500, 14, 1.100), '.' + rond(12, 14, 1.100), '.' + rond(15.500, 14, 1.100)],
    gain: ['*M4 7.200a5.500 2.500 0 0 1 11 0v9.600a5.500 2.500 0 0 1-11 0z', 'M4 7.200a5.500 2.500 0 0 0 11 0M4 12a5.500 2.500 0 0 0 11 0M15 11.300c3 0 5.500 1.100 5.500 2.500v3c0 1.400-2.500 2.500-5.500 2.500M20.500 13.800c0 1.400-2.500 2.500-5.500 2.500'],
    etincelles: ['*M10 4.200c.9 4.200 2.500 5.900 6.700 6.800-4.200.9-5.800 2.500-6.700 6.700-.9-4.200-2.500-5.800-6.700-6.700C7.500 10.100 9.100 8.400 10 4.200z', 'M18.300 3.200v4M16.300 5.200h4M18.300 16.700v4M16.300 18.700h4'],
    machine: ['*' + boite(3, 5, 14.800, 14.600, 2.300), 'M7.900 8.800v6.600M12.900 8.800v6.600M3 8.800h14.800M3 15.400h14.800M17.800 13.300h1.300a1.600 1.600 0 0 0 1.600-1.600V7.900', '.' + rond(20.700, 6, 1.600)],
    drapeau: ['M5 21V3.500', '*M5 4.300c2.300-1.200 4.600-1.200 7 0s4.700 1.200 7 0v9.200c-2.300 1.200-4.600 1.200-7 0s-4.700-1.200-7 0z'], onde: ['.' + rond(12, 12, 1.600), 'M8.500 15.500a5 5 0 0 1 0-7M15.500 8.500a5 5 0 0 1 0 7M5.700 18.300a8.900 8.900 0 0 1 0-12.600M18.300 5.700a8.900 8.900 0 0 1 0 12.600'],
    explosion: ['*M12 2.700l2 5 4.600-2.800-1.200 5.200 4.300 1.900-4.300 1.900 1.200 5.200-4.600-2.800-2 5-2-5-4.600 2.800 1.200-5.200L2.300 12l4.300-1.900-1.200-5.200L10 7.700z'], avance: ['*M4 6.300v11.400a.7.7 0 0 0 1.100.6L12 13.200V17.700a.7.7 0 0 0 1.100.6l6.300-5.700a.8.8 0 0 0 0-1.200l-6.300-5.700a.7.7 0 0 0-1.100.6v4.500L5.100 5.700a.7.7 0 0 0-1.100.6z'],
    infini: ['M12 12c-1.900-2.600-3.500-3.900-5.400-3.900a3.900 3.900 0 0 0 0 7.800c1.900 0 3.500-1.300 5.400-3.900zM12 12c1.900 2.600 3.500 3.900 5.400 3.900a3.900 3.900 0 0 0 0-7.800c-1.900 0-3.500 1.300-5.400 3.900z'], baisse: ['M3.800 4v14.300a1.700 1.700 0 0 0 1.700 1.700h14.700', 'M7.600 7l3.600 4.700 3.100-2.600 5.400 6.600', 'M19.800 12l-.1 3.900-3.900-.2'],
    poker: ['*' + rond(12, 12, 8.900), rond(12, 12, 5.100), 'M12 3.100v3.800M12 17.100v3.800M3.100 12h3.800M17.100 12h3.800', '.M12 9.100c.7 1.200 1.500 2.100 2.500 2.900-1 .8-1.800 1.700-2.500 2.900-.7-1.200-1.500-2.100-2.500-2.900 1-.8 1.800-1.700 2.500-2.900z'],
    bille: ['*' + rond(12, 12, 8.600), 'M7.100 11.500a5 5 0 0 1 4-4.400']
  };
  // Monnaie du jeu : jeton d'or, aplats superposés (aucun dégradé à identifiant : reste visible même quand la 1re copie est cachée)
  const JETON = '<g stroke="none"><circle cx="12" cy="12" r="10.6" fill="#7d4c0d"/><circle cx="12" cy="11.500" r="10.300" fill="#d2922c"/><path d="M12 1.200a10.300 10.300 0 0 1 10.200 8.900A10.600 10.600 0 0 0 1.800 10.100 10.300 10.300 0 0 1 12 1.200z" fill="#ffe7a6"/>'
    + '<circle cx="12" cy="11.500" r="8.800" fill="#eab347"/><circle cx="12" cy="11.500" r="7.200" fill="#a96c18"/><circle cx="12" cy="11.900" r="6.900" fill="#f0bf57"/><path d="M12 6.300c1.300 2.200 2.900 4 4.800 5.500-1.900 1.500-3.500 3.300-4.800 5.500-1.300-2.200-2.900-4-4.800-5.500 1.900-1.500 3.500-3.300 4.800-5.500z" fill="#8a5410"/><path d="M12 7.900c1 1.500 2.200 2.800 3.500 3.900H8.500C9.800 10.700 11 9.400 12 7.900z" fill="#fff0c4"/></g>';
  const trait = p => p[0] === '<' ? p : p[0] === '*' ? `<path class="k-f" d="${p.slice(1)}"/>` : p[0] === '.' ? `<path class="k-p" d="${p.slice(1)}"/>` : `<path d="${p}"/>`;
  function icone(nom, taille) {
    const t = taille ? ` style="width:${taille}px;height:${taille}px"` : '';
    if (nom === 'jeton' && taille >= 28) return `<img class="k-i k-i-jeton" src="${IMG}jeton-128.webp" alt=""${t}>`;
    const corps = nom === 'jeton' ? JETON : (I[nom] || I.info).map(trait).join('');
    return `<svg class="k-i k-i-${nom}" viewBox="0 0 24 24"${t} aria-hidden="true" focusable="false">${corps}</svg>`;
  }

  /* ---------- Jetons ---------- */
  const VAL = [1, 5, 10, 25, 50, 100, 500, 1000, 5000];
  const nf = v => Number(v).toLocaleString('fr-FR');
  const court = v => v >= 1e6 ? (v / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + 'M' : v >= 1000 ? (v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: v >= 1e4 ? 0 : 1 }) + 'k' : String(v);
  const coupure = v => { let r = 1; for (const x of VAL) if (v >= x) r = x; return r; };
  const texteTaille = s => s.length <= 2 ? '' : s.length === 3 ? ' k-j3' : ' k-j4';
  function jeton(valeur, taille, o = {}) {
    const t = o.texte !== undefined ? String(o.texte) : court(valeur);
    return `<span class="k-jeton k-v${texteTaille(t)} ${o.classe || ''}" style="--v:${VAL.indexOf(coupure(valeur))}${taille ? `;--k-t:${taille}px` : ''}"><b>${t}</b></span>`;
  }
  function pile(montant, taille, max = 5) {
    const l = []; let r = Math.max(1, Math.floor(montant));
    for (const v of [...VAL].reverse()) while (r >= v && l.length < max) { l.push(v); r -= v; }
    l.reverse(); // les petits en bas serait instable à lire : on garde la plus forte valeur au-dessus
    return `<span class="k-pile" style="--n:${l.length}${taille ? `;--k-t:${taille}px` : ''}">${l.map((v, i) => jeton(v, 0, { texte: i === l.length - 1 ? court(montant) : '', classe: 'k-e' }).replace('style="', `style="--i:${i};`)).join('')}</span>`;
  }
  const montant = v => `<span class="k-montant">${nf(v)}${icone('jeton')}</span>`;

  /* ---------- Cartes ---------- */
  const RG = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], CL = ['♠', '♥', '♦', '♣'];
  const NR = ['As', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Valet', 'Dame', 'Roi'], NC = ['pique', 'cœur', 'carreau', 'trèfle'];
  const nomCarte = (r, c) => `${NR[r]} de ${NC[c]}`;
  let cartesP = null, cartesDe = null, feuilleC = null;
  // Les 52 faces vectorielles arrivent en un seul fichier ; chacune devient un fond CSS (.k-c<couleur>-<rang>), net à toutes les tailles.
  function chargeCartes() {
    const jeu = typeof Skins !== 'undefined' && Skins ? Skins.mien('faces') : 'classique', DOS_ = jeu === 'classique' ? null : `/img/skins/faces/${jeu}`; if (cartesP && cartesDe === jeu) return cartesP; cartesDe = jeu; // jeu de cartes de la boutique
    return cartesP = fetch(DOS_ ? DOS_ + '.json' : `${IMG}cartes.json`).then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => {
      let css = '';
      for (const k in d) { const u = URL.createObjectURL(new Blob([d[k]], { type: 'image/svg+xml' })), [c, r] = k.split('-'); css += `.k-c${k}{background-image:url(${u})${r > 9 && jeu !== 'grand' ? `,url(${DOS_ ? DOS_ + '-' : IMG + 'figure-'}${c}-${r}.webp)` : ''}}`; }
      if (cartesDe !== jeu) return; const st = document.createElement('style'), H = document.documentElement; st.textContent = css; document.head.append(st); if (feuilleC) feuilleC.remove(); feuilleC = st; H.dataset.faces = jeu; H.classList.add('k-cartes');
    }).catch(() => { cartesP = null; });
  }
  if (typeof Bus !== 'undefined') Bus.sur('skins', () => { if (cartesP) chargeCartes(); }); else addEventListener('DOMContentLoaded', () => Bus.sur('skins', () => { if (cartesP) chargeCartes(); }));
  const tcarte = o => o && o.taille ? ` style="--k-t:${o.taille}px"` : '';
  const face = (r, c) => `k-c${c}-${r}${c === 1 || c === 2 ? ' k-rouge' : ''}`;
  function carte(r, c, o = {}) { chargeCartes(); return `<div class="k-carte ${face(r, c)} ${o.classe || ''}"${tcarte(o)} data-ix="${RG[r]}${CL[c]}" role="img" aria-label="${nomCarte(r, c)}"></div>`; }
  const dos = (style, o = {}) => `<div class="k-carte k-dos k-dos-${typeof Skins === 'undefined' ? style || 'bordeaux' : Skins.dos(style, o.de)} ${o.classe || ''}"${tcarte(o)} role="img" aria-label="Carte face cachée"></div>`;
  function carte3d(r, c, o = {}) {
    chargeCartes(); const su = r !== null && r !== undefined;
    return `<div class="k-carte3d ${su && o.ouverte !== false ? 'k-ouverte' : ''} ${o.classe || ''}"${tcarte(o)}><div class="k-c3-i">${su ? carte(r, c) : '<div class="k-carte k-vierge"></div>'}${dos(o.dos, { de: o.de })}</div></div>`;
  }
  function revele(el, r, c) { const f = el.querySelector('.k-carte:not(.k-dos)'); f.className = 'k-carte ' + face(r, c); f.dataset.ix = RG[r] + CL[c]; f.setAttribute('aria-label', nomCarte(r, c)); el.offsetWidth; el.classList.add('k-ouverte'); }
  const cache = el => el.classList.remove('k-ouverte');

  /* ---------- Contrôle de mise ---------- */
  function mise(el, o = {}) {
    const id = o.id || 'kMise' + Math.random().toString(36).slice(2, 7), vals = o.valeurs || [10, 50, 100, 500], min = o.min || 1;
    el.classList.add('k-mise');
    el.innerHTML = `<div class="k-mise-l"><label class="k-mise-c" for="${id}"><small>${o.etiquette || 'Ta mise'}</small><span><input type="number" id="${id}" inputmode="numeric" min="${min}" step="1" autocomplete="off">${icone('jeton')}</span></label>
      <button type="button" class="k-mb" data-f=".5" aria-label="Diviser la mise par deux">÷2</button><button type="button" class="k-mb" data-f="2" aria-label="Doubler la mise">×2</button><button type="button" class="k-mb" data-f="max" aria-label="Miser tout le solde">Max</button></div>
      <div class="k-mise-j">${vals.map(v => `<button type="button" class="k-mj" data-v="${v}" aria-label="Miser ${v}">${jeton(v)}</button>`).join('')}</div>`;
    const ch = el.querySelector('input'), solde = () => typeof S !== 'undefined' ? Math.floor(S.balance) || 0 : 1e9;
    const valeur = () => Math.max(0, Math.floor(Number(ch.value)) || 0);
    const borne = v => { v = Math.max(min, Math.floor(v) || 0); return o.max ? Math.min(o.max, v) : v; };
    const marque = () => { const v = valeur(); el.querySelectorAll('.k-mj').forEach(b => b.classList.toggle('on', +b.dataset.v === v)); ch.classList.toggle('k-trop', v > solde()); };
    const fixe = (v, muet) => { ch.value = borne(v); marque(); if (!muet && o.onChange) o.onChange(valeur()); };
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.v) fixe(+b.dataset.v); else if (b.dataset.f === 'max') fixe(solde()); else fixe(b.dataset.f === '2' ? Math.min(valeur() * 2, Math.max(solde(), valeur())) : valeur() / 2);
    });
    ch.addEventListener('input', () => { marque(); if (o.onChange) o.onChange(valeur()); });
    ch.addEventListener('focus', () => ch.select()); ch.addEventListener('blur', () => { if (ch.value !== '') fixe(valeur(), true); }); ch.addEventListener('keydown', e => { if (e.key === 'Enter') ch.blur(); });
    fixe(o.defaut || 50, true);
    return { el, champ: ch, valeur, fixe, actif(on) { el.classList.toggle('k-fige', !on); el.querySelectorAll('button,input').forEach(x => { x.disabled = !on; }); } };
  }

  /* ---------- Effets ---------- */
  const calme = () => document.documentElement.classList.contains('leger') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let planche = null;
  const chargePieces = () => planche || (planche = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { planche = null; ok(null); }; i.src = IMG + 'piece-tourne.webp'; }));
  const centre = x => { if (x && x.getBoundingClientRect) { const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; } return x || { x: innerWidth / 2, y: innerHeight / 2 }; };
  const soldeVisible = () => [...document.querySelectorAll('.playerBalance')].find(e => e.offsetParent) || null;
  let cv = null, vols = [], boucle = 0;
  function dessine(t) {
    const g = cv.getContext('2d'), d = cv.k; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
    vols = vols.filter(p => {
      const k = (t - p.t0) / p.dur; if (k < 0) return true; if (k >= 1) { p.fin(); return false; }
      const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, u = 1 - e, x = u * u * p.a.x + 2 * u * e * p.c.x + e * e * p.b.x, y = u * u * p.a.y + 2 * u * e * p.c.y + e * e * p.b.y;
      const s = p.s * (.55 + .75 * Math.sin(Math.PI * Math.min(1, k * 1.05)) * .6 + .25 * (1 - k)), n = Math.floor(p.r + k * p.tours * 16) & 15;
      g.globalAlpha = Math.min(1, k * 8, (1 - k) * 9); g.save(); g.translate(x, y); g.rotate(p.i); g.drawImage(p.im, n % 8 * 96, (n >> 3) * 96, 96, 96, -s / 2, -s / 2, s, s); g.restore();
      return true;
    });
    g.globalAlpha = 1;
    if (vols.length) boucle = requestAnimationFrame(dessine); else { boucle = 0; cv.remove(); cv = null; }
  }
  async function pieces(depuis, vers, n = 12) {
    vers = vers || soldeVisible(); const cible = vers && vers.classList ? vers : null;
    const bat = () => { if (cible) { cible.classList.remove('k-bat'); cible.offsetWidth; cible.classList.add('k-bat'); } };
    if (calme()) return bat();
    const ef = typeof Skins !== 'undefined' && Skins ? Skins.mien('effet') : 'pieces'; if (ef !== 'pieces') return Skins.effets().then(E => E.joue(ef, depuis, .7 + n / 24)).then(bat, bat); // effet de gain de la boutique
    const im = await chargePieces(); if (!im) return bat();
    const A = centre(depuis), B = centre(vers || { x: innerWidth - 60, y: 40 }); n = Math.min(26, Math.max(1, n | 0));
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'k-vol'; cv.k = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * cv.k; cv.height = innerHeight * cv.k; document.body.append(cv); }
    return new Promise(ok => {
      let reste = n; const t = performance.now(), dist = Math.hypot(B.x - A.x, B.y - A.y);
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * 6.283, ec = 30 + Math.random() * 90;
        vols.push({ im, a: { x: A.x + Math.cos(ang) * 14, y: A.y + Math.sin(ang) * 14 }, b: B, c: { x: A.x + Math.cos(ang) * ec * 1.6 + (B.x - A.x) * .18, y: Math.min(A.y, A.y + Math.sin(ang) * ec) - 60 - Math.random() * 90 },
          s: 26 + Math.random() * 14, r: Math.random() * 16, tours: 1.4 + Math.random() * 1.6, i: (Math.random() - .5) * 1.2, t0: t + i * 34, dur: 620 + dist * .45 + Math.random() * 160, fin() { if (reste % 3 === 0) bat(); if (!--reste) { bat(); ok(); } } });
      }
      if (!boucle) boucle = requestAnimationFrame(dessine);
    });
  }
  const comptes = new WeakMap();
  function compte(el, de, vers, ms = 700, o = {}) {
    const jeton = {}; comptes.set(el, jeton); const ec = v => { el.textContent = (o.signe && v > 0 ? '+' : '') + nf(Math.round(v)) + (o.suffixe || ''); };
    if (calme() || de === vers) return ec(vers);
    const t0 = performance.now(); (function pas(t) {
      if (comptes.get(el) !== jeton || !el.isConnected) return;
      const k = Math.min(1, Math.max(0, (t - t0) / ms)); ec(de + (vers - de) * (1 - Math.pow(1 - k, 4))); if (k < 1) requestAnimationFrame(pas);
    })(t0);
  }
  const image = (nom, taille, alt = '') => `<img class="k-img" src="${IMG}${nom}.webp" alt="${alt}"${taille ? ` style="width:${taille}px"` : ''} loading="lazy" draggable="false">`;
  const precharge = (...q) => Promise.all((q.length ? q : ['cartes', 'pieces']).map(x => x === 'pieces' ? chargePieces() : chargeCartes().then(() => { if (cartesDe !== 'grand') for (let c = 0; c < 4; c++) for (let r = 10; r < 13; r++) new Image().src = cartesDe === 'classique' ? `${IMG}figure-${c}-${r}.webp` : `/img/skins/faces/${cartesDe}-${c}-${r}.webp`; new Image().src = IMG + 'dos-bordeaux.svg'; })));

  return { icone, icones: ['jeton', ...Object.keys(I)], montant, jeton, pile, carte, dos, carte3d, revele, cache, nomCarte, mise, pieces, compte, calme, image, precharge };
})();
