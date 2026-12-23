'use strict';
/* =====================================================================
   SONS.JS — tous les sons et musiques du casino (vrais échantillons, aucun « bip »)

   POUR JOUER UN SON
     Sons.joue('jeton_pose')                       une variante au hasard, jamais deux fois la même de suite
     Sons.joue('piece', { v: .6, vitesse: 1.1, pan: -.5, delai: .2 })
         v       volume (1 = normal)            vitesse  lecture plus rapide = plus aigu (1 = normal)
         pan     -1 gauche … 1 droite           delai    secondes avant de partir
         demi    décalage en demi-tons          hauteur  0 … 1 : note juste choisie dans une gamme (sons marqués ♪)
         variante  n° précis (0, 1, 2…)         debut    commence à cette seconde du son
       → renvoie { stop(fonduMs) } ou null. On peut l'appeler sans précaution : son inconnu, pas chargé ou onglet caché = silence.
     const b = Sons.boucle('moteur', { v: .5, vitesse: 1 });   b.vitesse(1.4); b.volume(.8); b.stop(400);
       → démarre tout seul dès que la banque est chargée. TOUJOURS appeler stop() dans ferme() du jeu.

   BANQUES : « commun » puis « fete » sont chargées au premier clic. Celle d'un jeu se charge toute seule quand son écran s'ouvre
     (data-monde = identifiant du jeu, voir JEUX plus bas). Sinon : Sons.charge('chevaux', 'podium') → Promise.
     Ajouter la banque d'un jeu à soi :
       Sons.banque('rd', ['roulette', 'poker'])                       ce jeu utilise ces banques
       Sons.banque('rd', { ding: [0.10, 0.45, 0.60, 0.40] }, '/sons/rd.mp3')   fichier à soi : [début, durée, début, durée…] une paire par variante

   AIDES TOUTES PRÊTES
     Sons.picot(h, { pan })      Plinko : note de picot, h = 0 (bas du plateau) … 1 (haut)
     Sons.moteur()               Crash : moteur d'avion → { mult(x), stop() } ; la vitesse suit le multiplicateur x
     Sons.sprint(45)             dernières secondes : battement de cœur + tension qui monte → { stop() }
     Sons.musique('duel')        impose une ambiance (salon · tension · cosmos · duel) ; null = celle de l'écran ouvert.
                                 En temps normal ne rien faire : la musique change toute seule, en fondu, avec l'écran.
     Boutons : tout <button> fait déjà « clic » si rien d'autre ne sonne. data-son="ouvre" pour un autre son, data-son="" pour aucun.
     Sons.journal                les 100 derniers sons joués (pour les tests)

   LISTE DES SONS (♪ = musical, ne change pas de hauteur au hasard · ∞ = boucle, à lancer avec Sons.boucle)
   DOC>
   [commun]
     jeton_pose (un jeton posé) · jetons_pile (petite pile posée) · jetons_ramasse (jetons ratissés, encaissés) · carte_glisse (carte distribuée, glissée) ·
     carte_pose (carte posée, tapis) · carte_retourne (carte retournée, claquement) · melange (paquet mélangé) · piece (pièce d'or) · clic (bouton, bois feutré) ·
     bascule (interrupteur, onglet) · ouvre♪ (panneau qui s'ouvre) · ferme♪ (panneau qui se ferme) · tic (minuterie, bois) · compte_rebours♪ (3, 2, 1) ·
     refus (action refusée, sourd) · notification♪ (deux notes douces) · message♪ (message reçu, bulle) · invitation♪ (ami qui invite) · whoosh_leger (passage d'air) ·
     whoosh_grave (grand mouvement grave) · gong_debut♪ (début de manche) · gain_petit♪ (gain, vibraphone) · gain_moyen♪ (joli gain, harpe) ·
     perte♪ (perdu, très discret)
   [fete]
     pieces_pluie (pluie de pièces) · gain_gros♪ (gros gain, orchestre) · gain_enorme♪ (montée orchestrale, sommet) · applaudissements♪ (salle qui applaudit) ·
     roulement_tambour (suspense, caisse claire)
   [roulette]
     bille_tourne∞ (bille, piste bois) · bille_rebond (bille contre losange) · bille_tombe (bille dans case) · roue_tic (séparateur, léger tic)
   [des]
     des_secoue (dés dans gobelet) · des_roule (dés sur feutre)
   [plinko]
     picot♪ (note de picot) · case_plinko♪ (bille dans case) · bille_lachee (bille lâchée)
   [mines]
     gemme♪ (gemme, cristal) · explosion (explosion sourde) · dalle (dalle soulevée)
   [crash]
     moteur∞ (avion à hélice) · decollage (moteur qui monte) · envol (avion qui file) · palier♪ (palier franchi)
   [piece]
     piece_lancee (pièce en l'air) · piece_tombe (pièce sur table)
   [glace]
     pas_glace (pas sur neige) · glace_craque (glace qui travaille) · glace_rompt (glace brisée, eau)
   [route]
     pas_route (pas sur bitume) · poule (petit gloussement) · voiture_passe (voiture qui passe) · choc (choc feutré)
   [gobelets]
     gobelet_glisse (gobelet, table bois) · gobelet_souleve (gobelet levé) · gobelet_pose (gobelet reposé) · bille_pose (bille, petit rebond)
   [arc]
     arc_tend (corde tendue, bois) · arc_tir (flèche lâchée) · fleche_impact (flèche dans cible) · fleche_rate (flèche dans terre)
   [chevaux]
     galop∞ (peloton au galop) · depart (portes et cloche) · foule∞ (foule des tribunes) · arrivee (foule qui explose) · hennissement (cheval qui hennit)
   [ticket]
     grattage∞ (papier gratté) · ticket_revele♪ (symbole découvert) · ticket_dechire (ticket détaché)
   [keno]
     boule_sort (boule qui sort) · boules_brassage∞ (boules brassées) · numero_touche♪ (bon numéro)
   [pfc]
     pfc_tension♪ (suspense, 3 temps) · pfc_revele♪ (révélation, impact doux)
   [poker]
     check (toc toc, table) · tapis (tapis, pile poussée) · coucher (cartes jetées)
   [podium]
     marche_podium♪ (une marche dévoilée) · fanfare♪ (fanfare élégante)
   [sprint]
     coeur∞♪ (battement de cœur) · sprint_tension∞♪ (cordes sous tension) · cloche_fin♪ (fin de session)
   [loup]
     nuit∞ (vent, sapins, grillons) · rouleau_lance (rouleaux de bois partent) · rouleau_arret (rouleau qui bloque) · rouleau_tic (cran de rouleau) ·
     loup_suspense♪ (cordes qui montent) · cloche_nuit♪ (cloche sombre) · loup_hurle♪ (hurlement lointain) · loup_souffle (le loup souffle) · hulotte♪ (chouette, nuit) ·
     cadre_paille (maison de paille) · cadre_bois (maison de bois) · cadre_brique (maison de brique) · effondrement (maison qui tombe) · scie (coup de scie) ·
     loup_accord♪ (accord mineur, timbales)
   [supernova]
     orbe♪ (cristal cosmique) · astre_lance (souffle de feu) · astre_arret (rouleau posé, braise) · fissure (roche qui craque) · eclosion♪ (éclat de lumière) ·
     fusion♪ (aspiration puis explosion) · vortex♪ (tourbillon qui monte) · relance (souffle bref) · braise (étincelle, tic) · accord_astral♪ (accord majeur, orchestre) ·
     astre_suspense♪ (pulsations graves)
   <DOC
   RÉGLAGES CONSEILLÉS
     roulette   const b = Sons.boucle('bille_tourne', { v: .7 }); puis b.vitesse(.55, 3000) pendant qu'elle ralentit ; bille_rebond ×2-4 ; b.stop(80) ; bille_tombe
     dés        des_secoue au départ, des_roule (≈ 1 s) à l'arrivée          pile ou face   piece_lancee (≈ 0,95 s) puis piece_tombe
     cartes     carte_glisse au départ, carte_pose à l'arrivée ; carte_retourne ; melange (≈ 1,1 à 1,6 s)
     chevaux    depart, boucles galop + foule (monter foule.volume vers l'arrivée), arrivee ; hennissement avant la course
     ticket     g = Sons.boucle('grattage', { v: 0 }) ; g.volume(vitesse du doigt 0…1, 40) ; ticket_revele à chaque symbole
     keno       boucle boules_brassage, boule_sort par numéro, numero_touche avec demi: 0, 2, 4, 7, 9, 12… à chaque bon numéro
     pierre-feuille-ciseaux   pfc_tension = trois coups à 0 s, 0,5 s et 1 s ; jouer pfc_revele à 1,5 s
     poker      check, tapis, coucher, jeton_pose (suivre), jetons_pile (relancer), jetons_ramasse (pot gagné)
     podium     marche_podium { variante: 0 } (3e), 1 (2e), 2 (1er) puis fanfare, applaudissements avec delai: 1.5
     fin        Sons.sprint(45) pendant les 45 dernières secondes, cloche_fin au gong, puis banque podium
     gains      gain_petit < ×3 · gain_moyen < ×10 · gain_gros < ×50 · gain_enorme au-delà (la musique baisse toute seule) ; perte : jamais plus fort que v: 1
   Les anciens noms (sound('bet'), sound('win')…) marchent toujours : table ANCIENS plus bas.
   Fabrication : studio hors ligne (48 kHz), crédits et licences dans /sons/CREDITS.txt.
   ===================================================================== */
const Sons = (() => {
  // écrit par l'atelier : banque → fichier et position de chaque variante [début, durée, début, durée…]
  const BANQUES = /*MANIFESTE>*/{
    "commun": {"f":"commun.mp3?v=4fca38","s":{"jeton_pose":[0.15,0.2531,0.4381,0.25346,0.72656,0.24329,1.00485,0.2801],"jetons_pile":[1.31996,0.53129,1.88625,0.50846,2.42971,0.476],"jetons_ramasse":[2.94071,0.79356,3.76927,0.86804],"carte_glisse":[4.67231,0.25619,4.9635,0.23704,5.23554,0.27313,5.54367,0.2471],"carte_pose":[5.82577,0.2561,6.11688,0.25958,6.41146,0.26244],"carte_retourne":[6.7089,0.36669,7.11058,0.31321,7.45879,0.22],"melange":[7.71379,1.06165,8.81044,1.59506],"piece":[10.4405,0.73592,11.21142,0.68385,11.93027,0.69971],"clic":[12.66498,0.09,12.78998,0.09,12.91498,0.09,13.03998,0.09],"bascule":[13.16498,0.18183,13.38181,0.20187],"ouvre":[13.61869,0.73915,14.39283,0.74344],"ferme":[15.17127,0.7246,15.93088,0.72252],"tic":[16.6884,0.26871,16.9921,0.26954],"compte_rebours":[17.29665,0.70373],"refus":[18.03537,0.20935,18.27973,0.20102],"notification":[18.51575,1.45,20.00075,1.45],"message":[21.48575,0.60333,22.12408,0.58662],"invitation":[22.74571,1.9],"whoosh_leger":[24.68071,0.47615,25.19185,0.29927,25.52613,0.27298],"whoosh_grave":[25.8341,1.10371,26.97281,1.41115],"gong_debut":[28.41896,2.0],"gain_petit":[30.45396,1.25,31.73896,1.25,33.02396,1.25],"gain_moyen":[34.30896,2.1,36.44396,2.1],"perte":[38.57896,1.05,39.66396,1.05,40.74896,1.05]},"l":["ouvre","ferme","notification","message","invitation","whoosh_leger","whoosh_grave","gong_debut","gain_petit","gain_moyen","perte"],"n":["ouvre","ferme","compte_rebours","notification","message","invitation","gong_debut","gain_petit","gain_moyen","perte"]},
    "fete": {"f":"fete.mp3?v=f4c5d1","s":{"pieces_pluie":[0.15,1.8279,2.0129,2.05685],"gain_gros":[4.10475,3.0,7.13975,3.0],"gain_enorme":[10.17475,4.99992],"applaudissements":[15.20967,3.8],"roulement_tambour":[19.04467,2.98704]},"l":["pieces_pluie","gain_gros","gain_enorme","applaudissements","roulement_tambour"],"n":["gain_gros","gain_enorme","applaudissements"]},
    "roulette": {"f":"roulette.mp3?v=0fb0a2","s":{"bille_tourne":[0.19,3.2],"bille_rebond":[3.465,0.31431,3.81431,0.33685,4.18617,0.3031,4.52427,0.37815],"bille_tombe":[4.93742,0.68977,5.66219,0.72698,6.42417,0.75733],"roue_tic":[7.2165,0.071,7.3225,0.0754,7.4329,0.07596]},"l":["bille_tourne","bille_rebond","bille_tombe"],"b":["bille_tourne"]},
    "des": {"f":"des.mp3?v=0d49a9","s":{"des_secoue":[0.15,0.98569,1.17069,1.18269],"des_roule":[2.38837,0.95998,3.38335,1.03708,4.45544,0.99123]}},
    "plinko": {"f":"plinko.mp3?v=949ee7","s":{"picot":[0.15,0.39058,0.57558,0.39644,1.00702,0.40119],"case_plinko":[1.44321,0.50813,1.98633,0.55144,2.57277,0.56785],"bille_lachee":[3.17563,0.31648,3.5271,0.32577]},"l":["case_plinko"],"n":["picot","case_plinko"]},
    "mines": {"f":"mines.mp3?v=78efab","s":{"gemme":[0.15,1.05,1.235,1.05,2.32,1.05],"explosion":[3.405,2.0,5.44,2.0],"dalle":[7.475,0.38875,7.89875,0.38267,8.31642,0.38862]},"l":["gemme","explosion","dalle"],"n":["gemme"]},
    "crash": {"f":"crash.mp3?v=3e8c17","s":{"moteur":[0.19,2.0],"decollage":[2.265,2.8],"envol":[5.1,2.9],"palier":[8.035,1.14998,9.21998,1.14998]},"l":["moteur","decollage","envol","palier"],"b":["moteur"],"n":["palier"]},
    "piece": {"f":"piece.mp3?v=c16dbe","s":{"piece_lancee":[0.15,0.96975,1.15475,0.97558],"piece_tombe":[2.16533,1.48427,3.6846,1.47033]},"l":["piece_lancee","piece_tombe"]},
    "glace": {"f":"glace.mp3?v=74e0e1","s":{"pas_glace":[0.15,0.5,0.685,0.5,1.22,0.5,1.755,0.5],"glace_craque":[2.29,0.95,3.275,0.95,4.26,0.95],"glace_rompt":[5.245,2.5]},"l":["pas_glace","glace_craque","glace_rompt"]},
    "route": {"f":"route.mp3?v=531493","s":{"pas_route":[0.15,0.3,0.485,0.3,0.82,0.3,1.155,0.3],"poule":[1.49,0.62827,2.15327,0.57219,2.76046,0.68175],"voiture_passe":[3.47721,1.14471,4.65692,0.9956,5.68752,1.29173],"choc":[7.01425,0.54233]},"l":["voiture_passe","choc"]},
    "gobelets": {"f":"gobelets.mp3?v=33005a","s":{"gobelet_glisse":[0.15,0.33829,0.52329,0.32073,0.87902,0.35913,1.27315,0.31238],"gobelet_souleve":[1.62052,0.48971,2.14523,0.50042],"gobelet_pose":[2.68065,0.3391,3.05475,0.33883],"bille_pose":[3.42858,0.57146,4.03504,0.57081]},"l":["gobelet_souleve","gobelet_pose","bille_pose"]},
    "arc": {"f":"arc.mp3?v=02c610","s":{"arc_tend":[0.15,0.69873,0.88373,0.69679],"arc_tir":[1.61552,0.65,2.30052,0.65],"fleche_impact":[2.98552,0.60517,3.62569,0.56279,4.22348,0.58242],"fleche_rate":[4.8409,0.6,5.4759,0.6]},"l":["arc_tir","fleche_impact","fleche_rate"]},
    "chevaux": {"f":"chevaux.mp3?v=28283a","s":{"galop":[0.19,3.6],"depart":[3.865,2.1],"foule":[6.04,3.6],"arrivee":[9.715,3.59708],"hennissement":[13.34708,1.8]},"l":["galop","depart","foule","arrivee","hennissement"],"b":["galop","foule"]},
    "ticket": {"f":"ticket.mp3?v=6e5954","s":{"grattage":[0.19,1.8],"ticket_revele":[2.065,0.74402,2.84402,0.75,3.62902,0.75],"ticket_dechire":[4.41402,0.6111]},"l":["ticket_revele"],"b":["grattage"],"n":["ticket_revele"]},
    "keno": {"f":"keno.mp3?v=eaa7d8","s":{"boule_sort":[0.15,0.51077,0.69577,0.53083,1.2616,0.49177,1.78838,0.47996],"boules_brassage":[2.34333,3.4],"numero_touche":[5.81833,0.85]},"l":["boule_sort","boules_brassage","numero_touche"],"b":["boules_brassage"],"n":["numero_touche"]},
    "pfc": {"f":"pfc.mp3?v=55871e","s":{"pfc_tension":[0.15,1.62],"pfc_revele":[1.805,1.3,3.14,1.3]},"l":["pfc_tension","pfc_revele"],"n":["pfc_tension","pfc_revele"]},
    "poker": {"f":"poker.mp3?v=1b8f75","s":{"check":[0.15,0.50167,0.68667,0.4905,1.21217,0.5175],"tapis":[1.76467,1.89946],"coucher":[3.69912,0.29944,4.03356,0.30031]},"l":["tapis"]},
    "podium": {"f":"podium.mp3?v=c28be6","s":{"marche_podium":[0.15,1.75,1.935,1.75,3.72,1.75],"fanfare":[5.505,5.0]},"l":["marche_podium","fanfare"],"n":["marche_podium","fanfare"]},
    "sprint": {"f":"sprint.mp3?v=e8867f","s":{"coeur":[0.19,1.9],"sprint_tension":[2.205,8.0],"cloche_fin":[10.28,2.8]},"l":["sprint_tension","cloche_fin"],"b":["coeur","sprint_tension"],"n":["coeur","sprint_tension","cloche_fin"]},
    "loup": {"f":"loup.mp3?v=7e8ab5","s":{"nuit":[0.19,5.4],"rouleau_lance":[5.665,0.8],"rouleau_arret":[6.5,0.42,6.955,0.42,7.41,0.42],"rouleau_tic":[7.865,0.07,7.97,0.07,8.075,0.07],"loup_suspense":[8.18,1.74906],"cloche_nuit":[9.96406,1.7],"loup_hurle":[11.69906,3.6],"loup_souffle":[15.33406,2.09867],"hulotte":[17.46773,1.7886],"cadre_paille":[19.29133,0.42],"cadre_bois":[19.74633,0.5,20.28133,0.5],"cadre_brique":[20.81633,0.75],"effondrement":[21.60133,1.9],"scie":[23.53633,0.65,24.22133,0.65],"loup_accord":[24.90633,2.2]},"l":["nuit","rouleau_lance","rouleau_arret","loup_suspense","cloche_nuit","loup_hurle","loup_souffle","hulotte","cadre_bois","cadre_brique","effondrement","scie","loup_accord"],"b":["nuit"],"n":["loup_suspense","cloche_nuit","loup_hurle","hulotte","loup_accord"]},
    "supernova": {"f":"supernova.mp3?v=0290ac","s":{"orbe":[0.15,1.5],"astre_lance":[1.685,0.8],"astre_arret":[2.52,0.32,2.875,0.32,3.23,0.32],"fissure":[3.585,0.45,4.07,0.45,4.555,0.45],"eclosion":[5.04,1.7],"fusion":[6.775,3.58096],"vortex":[10.39096,3.46],"relance":[13.88596,0.69283],"braise":[14.61379,0.12,14.76879,0.12,14.92379,0.12],"accord_astral":[15.07879,2.4],"astre_suspense":[17.51379,1.6]},"l":["orbe","astre_lance","astre_arret","fissure","eclosion","fusion","vortex","relance","accord_astral","astre_suspense"],"n":["orbe","eclosion","fusion","vortex","accord_astral","astre_suspense"]},
    "musique_cosmos": {"f":"musique_cosmos.mp3?v=b35462","s":{"musique_cosmos":[0.19,29.09092]},"l":["musique_cosmos"],"b":["musique_cosmos"],"n":["musique_cosmos"]},
    "musique_duel": {"f":"musique_duel.mp3?v=9bd6c6","s":{"musique_duel":[0.19,27.69231]},"l":["musique_duel"],"b":["musique_duel"],"n":["musique_duel"]},
    "musique_salon": {"f":"musique_salon.mp3?v=fd6c97","s":{"musique_salon":[0.19,34.28571]},"l":["musique_salon"],"b":["musique_salon"],"n":["musique_salon"]},
    "musique_tension": {"f":"musique_tension.mp3?v=106567","s":{"musique_tension":[0.19,30.0]},"l":["musique_tension"],"b":["musique_tension"],"n":["musique_tension"]}
  }/*<MANIFESTE*/;
  // banques et ambiance de chaque écran
  const JEUX = {
    crash: ['crash'], rd: ['roulette'], rl: ['roulette'], ch: ['chevaux'], pd: ['plinko'], pk: ['plinko'], po: ['poker'], du: ['pfc', 'piece'], ph: ['supernova'], sl: ['loup'],
    gr: ['ticket'], ke: ['keno'], mn: ['mines'], dc: ['des'], cf: ['piece'], ice: ['glace'], cr: ['route'], ar: ['arc'], jm: ['gobelets']
  };
  const AMBIANCE = { crash: 'tension', mn: 'tension', ice: 'tension', cr: 'tension', dc: 'tension', pk: 'tension', cf: 'tension', ar: 'tension', sl: 'cosmos', ph: 'cosmos', ke: 'cosmos', rd: 'duel', ch: 'duel', pd: 'duel', bt: 'duel', po: 'duel', du: 'duel' };
  const MARQUE = .05, VOIX = 28, PAR_SON = 6, BASE = (document.currentScript && document.currentScript.src || '/js/').replace(/js\/[^/]*$/, 'sons/');
  const GAMME = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // pentatonique majeure : tout sonne juste ensemble
  const FORTS = { gain_gros: 2.2, gain_enorme: 4.2, fanfare: 4.5, applaudissements: 2.6, jackpot: 4 };
  const sons = {}, lots = {}, dernier = {}, passe = {}, voix = [], journal = [];
  let pret = false, quand = 0;

  const ctx = () => Snd.ac(), vivant = () => { const c = ctx(); if (!c || document.hidden) return null; if (c.state === 'running') return c; c.resume(); return null; };
  const lisse = (p, v, ms = 80) => { const c = ctx(); if (c) p.setTargetAtTime(v, c.currentTime, Math.max(.005, ms / 3000)); };
  const plante = (id, d) => Object.keys(d.s).forEach(n => { sons[n] = { id, n, p: d.s[n], v: (d.v && d.v[n]) || 1, note: !!(d.n && d.n.includes(n)), boucle: !!(d.b && d.b.includes(n)), large: !!(d.l && d.l.includes(n)), buf: null }; });
  Object.keys(BANQUES).forEach(id => plante(id, BANQUES[id]));

  /* ----- chargement ----- */
  const url = f => /^(\/|https?:)/.test(f) ? f : BASE + f;
  function octets(id) { // télécharge le fichier (sans le décoder), après les images : sur un réseau lent, voir passe avant entendre
    const l = lots[id] = lots[id] || {};
    return l.oct = l.oct || fetch(url(BANQUES[id].f), { priority: 'low' }).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(() => { l.oct = null; return null; });
  }
  const decode = b => new Promise((ok, ko) => { const p = ctx().decodeAudioData(b, ok, ko); if (p && p.catch) p.catch(ko); });
  // les encodeurs ajoutent un petit silence au début : on retrouve la vraie position grâce au « top » placé à 50 ms
  function recale(buf) { const d = buf.getChannelData(0), n = Math.min(d.length, Math.floor(buf.sampleRate * .14)); let m = 0, k = 0; for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > m) { m = a; k = i; } } return m > .2 ? k / buf.sampleRate - MARQUE : 0; }
  function tranche(buf, t, l, large, boucle) {
    const sr = buf.sampleRate, i = Math.max(0, Math.round(t * sr)), n = Math.min(buf.length - i, Math.round(l * sr)), ch = large ? Math.min(2, buf.numberOfChannels) : 1, r = ctx().createBuffer(ch, Math.max(1, n), sr);
    for (let c = 0; c < ch; c++) {
      const s = buf.getChannelData(c), d = r.getChannelData(c); d.set(s.subarray(i, i + n));
      if (boucle) { const f = Math.min(n, Math.round(.012 * sr)); for (let k = 0; k < f; k++) { const w = k / f, x = s[i + n + k]; if (x !== undefined) d[k] = d[k] * w + x * (1 - w); } } // raccord inaudible : la suite naturelle de la fin rejoint le début
      else { const f = Math.min(n, 48); for (let k = 0; k < f; k++) d[k] *= k / f; }
    }
    return r;
  }
  function banqueCharge(id) {
    if (!BANQUES[id]) return Promise.resolve(false); const l = lots[id] = lots[id] || {}; if (l.pret) return Promise.resolve(true); if (l.pause > performance.now()) return Promise.resolve(false);
    return l.att = l.att || octets(id).then(async o => {
      l.oct = null; if (!o || !ctx()) throw 0; const b = await decode(o), dec = BANQUES[id].libre ? 0 : recale(b);
      for (const n in BANQUES[id].s) { const s = sons[n]; if (s.id !== id) continue; s.buf = []; for (let i = 0; i < s.p.length; i += 2) s.buf.push(tranche(b, s.p[i] + dec, s.p[i + 1], s.large, s.boucle)); }
      l.pret = true; l.att = null; range(id); return true;
    }).catch(() => { l.att = null; l.pause = performance.now() + 8000; return false; }); // fichier absent ou réseau coupé : silence, nouvel essai dans 8 s
  }
  // mémoire du téléphone : on ne garde que les banques communes et les cinq dernières ouvertes (les autres reviennent du cache du navigateur)
  const recentes = [];
  function range(id) {
    if (id === 'commun' || id === 'fete') return; const i = recentes.indexOf(id); if (i >= 0) recentes.splice(i, 1); recentes.push(id);
    while (recentes.length > 5) { const v = recentes.find(x => !(JEUX[ecran()] || []).includes(x)); if (!v) break; recentes.splice(recentes.indexOf(v), 1); lots[v].pret = false; Object.values(sons).forEach(s => { if (s.id === v) s.buf = null; }); }
  }
  const charge = (...ids) => Promise.all(ids.flat().flatMap(i => BANQUES[i] ? [i] : JEUX[i] || []).map(banqueCharge));

  /* ----- lecture ----- */
  function coupe(o, ms = 30) { const c = ctx(); if (!c || o.fini) return; o.fini = true; const t = c.currentTime; try { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, ms / 3000); o.src.stop(t + ms / 1000 + .05); } catch (e) {} }
  function branche(buf, s, o, bus) {
    const c = ctx(), src = c.createBufferSource(), g = c.createGain(); src.buffer = buf; src.connect(g); let fin = g;
    if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); fin = p; }
    fin.connect(bus); const x = { src, g, n: s.n, t: c.currentTime, fini: false };
    src.onended = () => { x.fini = true; const i = voix.indexOf(x); if (i >= 0) voix.splice(i, 1); try { fin.disconnect(); g.disconnect(); } catch (e) {} }; return x;
  }
  const allure = (s, o) => (o.vitesse || 1) * Math.pow(2, (o.demi || 0) / 12) * (o.hauteur != null ? Math.pow(2, GAMME[Math.round(Math.max(0, Math.min(1, o.hauteur)) * (GAMME.length - 1))] / 12) : 1);
  function joue(nom, o = {}) {
    quand = performance.now(); journal.push(nom); if (journal.length > 100) journal.shift();
    const s = sons[nom], c = vivant(); if (!s || !c) return null;
    if (!s.buf) { // pas encore là : on charge, et on joue quand même si ça arrive tout de suite
      const t0 = performance.now(); banqueCharge(s.id).then(ok => { if (ok && performance.now() - t0 < 260) lance(s, o); }); return null;
    }
    return lance(s, o);
  }
  function lance(s, o) {
    const c = vivant(); if (!c) return null; const t = c.currentTime, d = o.delai || 0;
    if (!d && passe[s.n] && t - passe[s.n] < .016) return null; if (!d) passe[s.n] = t; // même son au même instant : une seule fois
    const k = s.buf.length; let i = o.variante != null ? o.variante % k : Math.floor(Math.random() * k); if (o.variante == null && k > 1 && i === dernier[s.n]) i = (i + 1 + Math.floor(Math.random() * (k - 1))) % k; dernier[s.n] = i;
    const la = voix.filter(v => !v.fini), memes = la.filter(v => v.n === s.n); if (memes.length >= (d ? 20 : s.note ? 10 : PAR_SON)) coupe(memes[0], 90); if (la.length >= (d ? VOIX * 2 : VOIX)) coupe(la[0]); // trop de sons à la fois : le plus ancien s'efface
    const x = branche(s.buf[i], s, o, Snd.out()); x.g.gain.value = (o.v == null ? 1 : o.v) * s.v; x.src.playbackRate.value = allure(s, o) * (s.note ? 1 : .975 + Math.random() * .05); // l'objet réel ne sonne jamais deux fois pareil
    x.src.start(t + d, o.debut || 0); if (o.debut) { x.g.gain.setValueAtTime(0, t + d); x.g.gain.linearRampToValueAtTime((o.v == null ? 1 : o.v) * s.v, t + d + .04); } voix.push(x); if (FORTS[s.n] && (o.v == null || o.v > .4)) Snd.baisse(FORTS[s.n]);
    return { stop: ms => coupe(x, ms) };
  }
  function boucle(nom, o = {}) {
    const s = sons[nom], e = { v: o.v == null ? 1 : o.v, r: allure({}, o), mort: false, x: null };
    const va = () => {
      const c = ctx(); if (e.mort || !c || !s || !s.buf) return; const x = e.x = branche(s.buf[0], s, o, o.bus === 'musique' ? Snd.mus() : Snd.out()); x.src.loop = true; x.src.playbackRate.value = e.r;
      x.g.gain.value = 0; x.g.gain.setTargetAtTime(e.v * s.v, c.currentTime, (o.fondu == null ? 120 : o.fondu) / 3000); x.src.start(c.currentTime, Math.random() * s.buf[0].duration * (o.debut === 0 ? 0 : 1));
    };
    journal.push('∞' + nom); if (s) { if (s.buf) va(); else banqueCharge(s.id).then(ok => { if (ok) va(); }); }
    return {
      vitesse(r, ms) { e.r = r; if (e.x) lisse(e.x.src.playbackRate, r, ms); }, volume(v, ms) { e.v = v; if (e.x) lisse(e.x.g.gain, v * s.v, ms); },
      stop(ms = 250) { if (e.mort) return; e.mort = true; if (e.x) coupe(e.x, ms); }, get actif() { return !!e.x && !e.mort; }
    };
  }

  /* ----- musique : quatre ambiances en fondu enchaîné ----- */
  let voulue = null, imposee = null, jouee = null, permis = false; const garde = new Map();
  const ecran = () => document.documentElement.dataset.monde || 'salon', choix = () => imposee || AMBIANCE[ecran()] || 'salon';
  async function morceau(nom) { // décodé à la demande ; on ne garde en mémoire que les deux derniers
    if (garde.has(nom)) return garde.get(nom); const d = BANQUES['musique_' + nom]; if (!d) return null;
    const o = await octets('musique_' + nom); lots['musique_' + nom].oct = null; if (!o || !ctx()) return null; const b = await decode(o), p = d.s['musique_' + nom], r = tranche(b, p[0] + recale(b), p[1], true, true);
    garde.set(nom, r); for (const k of garde.keys()) { if (garde.size <= 2) break; if (k !== nom && (!jouee || k !== jouee.nom)) garde.delete(k); } return r;
  }
  function eteint(ms) { if (!jouee) return; const j = jouee; jouee = null; coupe(j.x, ms); }
  async function joueMusique() {
    const nom = permis ? choix() : null; if (nom === voulue) return; voulue = nom; if (!nom) return eteint(1200);
    if (jouee && jouee.nom === nom) return;
    if (!garde.has(nom)) { await Promise.all([new Promise(r => setTimeout(r, 1200)), pret ? charge(ecran()) : 0]); if (voulue !== nom) return; } // 0,4 Mo : d'abord les images et les bruitages du jeu ; rien si on ne fait que passer
    const b = await morceau(nom).catch(() => null); if (voulue !== nom) return; if (!b) { voulue = null; return; }
    eteint(2600); const c = ctx(), x = branche(b, { n: 'musique' }, {}, Snd.mus()); x.src.loop = true; x.g.gain.value = 0; x.g.gain.setTargetAtTime(1, c.currentTime + .05, .75); x.src.start(c.currentTime + .05); jouee = { nom, x };
  }

  /* ----- aides ----- */
  function moteur() { // moteur d'avion : régime et volume suivent le multiplicateur
    const b = boucle('moteur', { v: .0, vitesse: .82, debut: 0 }); b.volume(.5, 1400); b.vitesse(1, 1800);
    return { mult(x) { const k = Math.log2(Math.max(1, x)); b.vitesse(1 + Math.min(.95, k * .17), 260); b.volume(Math.min(.95, .5 + k * .07), 300); }, stop: ms => b.stop(ms == null ? 160 : ms) };
  }
  function sprint(duree = 45) { // la tension monte jusqu'à la dernière seconde
    const t0 = performance.now(), k = boucle('coeur', { v: .35, debut: 0 }), n = boucle('sprint_tension', { v: .0, debut: 0 }); let fin = false;
    const h = setInterval(() => { const u = Math.min(1, (performance.now() - t0) / 1000 / duree); k.volume(.35 + .6 * u, 900); k.vitesse(1 + .42 * u * u, 900); n.volume(.12 + .85 * Math.pow(u, 1.4), 900); if (u >= 1) stop(900); }, 500);
    function stop(ms = 500) { if (fin) return; fin = true; clearInterval(h); k.stop(ms); n.stop(ms); }
    return { stop };
  }
  const picot = (h, o = {}) => joue('picot', Object.assign({ v: .55, hauteur: h }, o));

  /* ----- anciens noms (sound('…')) : tout passe par les nouveaux échantillons ----- */
  let pilote = null;
  const vue = () => typeof S === 'undefined' ? '' : S.view, moteurAuto = () => {
    if (pilote) return; const m = moteur(); pilote = setInterval(() => { if (S.phase === 'playing' && S.view === 'crash') return m.mult(S.shown || 1); clearInterval(pilote); pilote = null; m.stop(220); }, 110);
  };
  const ANCIENS = {
    pkpeg: () => picot(typeof S !== 'undefined' && S.pkNote != null ? S.pkNote : Math.random(), { v: .4 }), pkland: () => joue('case_plinko', { demi: 7 * ((typeof S !== 'undefined' && S.pkNote) || 0) }), pkdrop: 'bille_lachee',
    mngem: () => vue() === 'hl' ? joue('gain_petit', { v: .5 }) : joue('gemme'), mnboom: () => joue(vue() === 'hl' ? 'perte' : 'explosion'), dice: 'des_roule', dclose: 'perte', coin: () => { joue('piece_lancee'); joue('piece_tombe', { delai: .92, v: .7 }); }, card: 'carte_retourne', cardDeal: 'carte_glisse', cardLand: 'carte_pose', cardFlip: 'carte_retourne',
    bet: 'jeton_pose', cancel: 'jetons_ramasse', tick: 'tic', start: 'gong_debut', takeoff: () => { joue('decollage'); moteurAuto(); }, flyoff: 'envol', milestone: 'palier', crash: 'choc',
    win: () => joue(typeof S !== 'undefined' && S.phase === 'ended' ? 'fanfare' : vue() === 'hub' ? 'gain_moyen' : 'gain_petit'), miss: () => { if (vue() === 'ar') joue('fleche_rate'); joue('perte', { delai: vue() === 'ar' ? .12 : 0 }); },
    iceJump: 'pas_glace', iceStep: 'glace_craque', iceLose: 'glace_rompt', slide: 'gobelet_glisse', lift: () => joue(vue() === 'ar' ? 'arc_tend' : 'gobelet_souleve'), twang: 'arc_tir',
    tap: () => joue(vue() === 'ar' ? 'fleche_impact' : 'gobelet_pose'), pop: () => joue(vue() === 'rl' ? 'bille_tombe' : vue() === 'jm' ? 'bille_pose' : 'jeton_pose'), rltick: 'roue_tic',
    cluck: 'poule', zoom: 'voiture_passe', hit: () => { joue('voiture_passe', { vitesse: 1.25, v: .7 }); joue('choc', { delai: .3 }); }
  };
  const ancien = n => { const a = ANCIENS[n]; return typeof a === 'function' ? a() : joue(a || n); };

  /* ----- vie de la page ----- */
  function selonEcran() { const e = ecran(); if (pret && JEUX[e]) charge(e); joueMusique(); }
  new MutationObserver(() => { imposee = null; selonEcran(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-monde'] });
  const geste = () => { const c = ctx(); if (!pret || !c || c.state !== 'running') Snd.unlock(); }; // premier geste, ou retour d'un appel sur iPhone
  ['pointerup', 'touchend', 'keydown', 'click'].forEach(e => document.addEventListener(e, geste, { capture: true, passive: true }));
  addEventListener('load', () => setTimeout(() => octets('commun'), 300)); // téléchargé d'avance : prêt dès le premier clic
  // tous les boutons répondent, sauf si leur action fait déjà un bruit
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button, [role="button"], [role="tab"], .cz-btn, [data-son]'); if (!b || b.disabled) return; const n = b.dataset.son === undefined ? 'clic' : b.dataset.son, t = quand;
    if (n) setTimeout(() => { if (quand === t) joue(n); }, 0);
  }, true);
  document.addEventListener('change', e => { if (e.target.type === 'checkbox' || e.target.type === 'radio') joue('bascule'); }, true);

  return {
    joue, boucle, charge, picot, moteur, sprint, ancien, journal,
    banque(id, def, f) { if (Array.isArray(def)) JEUX[id] = def; else { BANQUES[id] = { f: f || id + '.mp3', s: def, libre: true }; delete lots[id]; plante(id, BANQUES[id]); JEUX[id] = [...new Set([...(JEUX[id] || []), id])]; } return pret && ecran() === id ? charge(id) : Promise.resolve(true); },
    musique(a) { imposee = a || null; joueMusique(); }, ambiance: (id, a) => { AMBIANCE[id] = a; joueMusique(); },
    existe: n => !!sons[n], noms: () => Object.keys(sons), etat: () => ({ pret, voix: voix.filter(v => !v.fini).length, chargees: Object.keys(lots).filter(i => lots[i].pret), musique: jouee && jouee.nom, voulue, memoires: Object.values(sons).reduce((a, s) => a + (s.buf || []).reduce((x, b) => x + b.length * b.numberOfChannels * 4, 0), 0) + [...garde.values()].reduce((a, b) => a + b.length * b.numberOfChannels * 4, 0) }),
    _tampons: n => (n.startsWith('musique_') ? [garde.get(n.slice(8))] : sons[n] && sons[n].buf), // pour les tests
    _pret() { if (pret) return; pret = true; banqueCharge('commun').then(() => banqueCharge('fete')); selonEcran(); }, _musique(ok) { permis = ok; joueMusique(); }
  };
})();
