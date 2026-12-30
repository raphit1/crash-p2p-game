'use strict';
/* =====================================================================
   FILM-DONNEES.JS — « Le scénario » : les douze chapitres, plan par plan. Lu par scenario-moteur.js (l'ordre) et jeux/en.js (les textes).
   Un chapitre = un film (sous-titres seulement) → on entre dans la tête → des questions → on revient à l'histoire (« retour »).
   Une ligne : [qui, texte ou secondes, plan, jeu, h]
     qui  : 'p' ma pensée · 'pp' une pensée pour a, une autre pour b (en dernier) · 'a' / 'b' ce que dit l'un ou l'autre · 'v' la voix de l'hôtel · 'r' récit · '' rien à lire, on regarde (le texte est une durée)
     plan : ce que voit la caméra (public/js/film3d.js) ; « moi » et « lui » changent selon le joueur ; > avance, < recule, ~ dérive. Vide = on garde le plan.
     jeu  : { a, b, ab } gestes et places · e : sons et effets au début de la ligne
     h    : [min, max] niveau le plus haut atteint pour garder la ligne (dernier chapitre)
   Accords : {x} l'autre, {x:h|f|n}, {m:h|f|n} comme dans entre-scenario.js. Pour 'a' et 'b', « moi » est celui qui parle.
   fixe : les scènes de l'histoire, dans l'ordre · pool : les questions qui vont avec ce moment, rangées par le moteur de la plus douce à la plus chaude.
   ===================================================================== */
const CHAPITRES = [
  { id: 'panne', n: 'La panne', acte: 0, lieu: 'route', fixe: ['P1', 'P4', 'P2'], pool: ['A5', 'A9', 'A4', 'A21', 'A31', 'A13', 'A15', 'A1', 'A27', 'A3', 'A10', 'A17', 'A25', 'A26', 'A8'], film: [
    ['', 5, 'large 1 >', { a: { g: 'conduit' }, b: { g: 'passager' }, e: ['roule'] }],
    ['p', 'Trois heures du mat. La soirée était nulle. Enfin, pas la fin.', 'gros moi ~'],
    ['a', 'T\'es {x:sûr|sûre|sûr} que c\'est par là ?', 'deux ~', { a: { r: 'b' } }],
    ['b', 'Le GPS dit oui. Moi, je dis rien.', 'gros b', { b: { r: 'a', v: 'sourire' }, a: { r: 0 } }],
    ['', 3, 'large 2 ~'],
    ['p', 'On parle plus. C\'est pas gênant. C\'est presque pire.', 'gros lui >'],
    ['', 3.4, 'large 3 <', { e: ['tousse'] }],
    ['a', 'Non. Non, non, non.', 'gros a', { a: { v: 'inquiet' }, e: ['arret'] }],
    ['b', 'Dis-moi que t\'as mis de l\'essence.', 'deux ~', { ab: { r: 'autre' } }],
    ['a', 'J\'ai mis de l\'essence.', 'gros a', { a: { v: 'neutre' } }],
    ['b', 'Et t\'as du réseau ?', 'gros b', { e: ['tonnerre_loin'] }],
    ['p', 'Plus une lumière. Plus une barre. Juste {x} et moi.', 'large 1 <'],
    ['p', 'Bon. Et là, je fais quoi ?', 'gros moi >', { ab: { v: 'neutre' } }]],
    fin: [['p', 'Attends. Là-bas, entre les arbres. Une fenêtre allumée.', 'large 2 ~', { ab: { r: 0 } }]] },

  { id: 'hotel', n: 'Le Septième', acte: 0, lieu: 'hotel', fixe: ['P3', 'P5'], pool: ['A6', 'A14', 'A19', 'A22', 'A20', 'A2', 'A7', 'A29', 'A32', 'A11', 'A12', 'A16', 'A18', 'A23', 'A24', 'A28', 'A30'], film: [
    ['', 5.5, 'large 1 >', { a: { m: 'loin a' }, b: { m: 'loin b' }, e: ['tonnerre'] }],
    ['p', 'Un hôtel. Ici. Au milieu de rien.', 'large 2 ~', { ab: { va: 'chemin', r: 'porte' }, e: ['pas'] }],
    ['a', 'Tu l\'avais vu sur la carte, toi ?', 'devant ~'],
    ['b', 'Y a rien sur la carte.', 'gros b', { b: { r: 'a' } }],
    ['', 3, 'large 3 >', { e: ['eclair'] }],
    ['p', '{x} est {x:trempé|trempée|trempé}. Moi aussi. J\'évite de trop regarder.', 'gros lui ~', { ab: { g: 'debout', r: 'porte' } }],
    ['b', 'Y a quelqu\'un, tu crois ?', 'deux ~', { b: { r: 'a' }, a: { r: 'b' } }],
    ['a', 'Une seule fenêtre allumée. Donc oui.', 'epaule b', { a: { g: 'montre', r: 'porte' } }],
    ['p', 'On dirait que la maison nous attendait.', 'large 1 >', { a: { g: 'debout' } }]],
    fin: [['', 2.6, 'large 3 >', { ab: { r: 'porte' }, e: ['porte_grince'] }], ['p', 'La porte s\'ouvre. Personne derrière.', 'gros moi']] },

  { id: 'cle', n: 'Une seule clé', acte: 1, lieu: 'hall', fixe: ['P6', 'P7', 'P8'], pool: ['Q3', 'Q4', 'Q9', 'Q5', 'Q23', 'Q29', 'Q18', 'Q22', 'Q21', 'Q11', 'Q28'], film: [
    ['', 5, 'large 1 >', { a: { m: 'entree a' }, b: { m: 'entree b' }, ab: { va: 'centre' }, e: ['porte_grince', 'pas_bois'] }],
    ['p', 'Ça sent la cire. Les bougies sont allumées. Par qui ?', 'gros moi ~', { ab: { g: 'regarde' } }],
    ['a', 'Y a quelqu\'un ?', 'deux ~', { a: { g: 'debout', r: 'comptoir' }, b: { r: 'a' } }],
    ['v', '… quelqu\'un ?', 'large 2 <', { e: ['echo'] }],
    ['b', 'Ok. Ça, c\'est non.', 'gros b', { b: { v: 'inquiet', r: 'a' }, a: { r: 'b' } }],
    ['', 2.6, 'detail comptoir ~', { ab: { va: 'comptoir', r: 'cles' }, e: ['pas_bois'] }],
    ['p', 'Un registre. Une sonnette. Un tableau de clés, vide.', 'detail cles ~'],
    ['p', 'Non. Pas vide.', 'detail cles >', { e: ['cle_brille'] }],
    ['b', 'Chambre 7.', 'gros b', { b: { v: 'neutre' } }],
    ['a', 'Y en a qu\'une.', 'gros a', { a: { r: 'b' } }],
    ['b', 'Une clé, ou un lit ?', 'epaule a', { b: { r: 'a', v: 'sourire' } }],
    ['', 2.4, 'deux >', { ab: { r: 'autre' } }],
    ['p', 'On se regarde. Une seconde de trop.', 'gros lui >']],
    fin: [['', 2.4, 'detail cles >', { e: ['cle_prise'] }], ['p', 'L\'escalier grince. Au premier, une porte, et un 7 en cuivre.', 'large 3 >', { ab: { va: 'escalier', r: 0 }, e: ['pas_bois'] }]] },

  { id: 'chambre', n: 'Un seul lit', acte: 1, lieu: 'chambre', fixe: ['P10', 'P13', 'P11'], pool: ['Q8', 'Q14', 'Q7', 'Q26', 'Q2', 'Q10', 'Q17', 'Q25', 'P14', 'Q6', 'Q27', 'Q13', 'Q19'], film: [
    ['', 4.5, 'large 1 >', { a: { m: 'porte a' }, b: { m: 'porte b' }, ab: { va: 'milieu' }, e: ['serrure', 'porte_grince'] }],
    ['p', 'Un seul lit. Évidemment.', 'detail lit >'],
    ['a', 'Je prends le fauteuil.', 'gros a', { a: { r: 'b' }, b: { r: 'a' } }],
    ['b', 'Y a pas de fauteuil.', 'epaule a', { b: { v: 'sourire' } }],
    ['p', 'Mes fringues collent. Les siennes aussi. J\'aurais préféré ne pas le remarquer.', 'gros lui ~', { ab: { r: 0 } }],
    ['a', 'T\'as froid ?', 'deux ~', { a: { r: 'b' } }],
    ['b', 'Non.', 'gros b', { b: { r: 'a' } }],
    ['pp', '{x} ment super mal.', '', { a: { v: 'sourire' } }, null, 'Si. Je gèle. Mais je vais pas le dire.'],
    ['', 3.4, 'detail feu >', { ab: { r: 'feu' }, e: ['feu'] }],
    ['b', 'C\'est toi qui as fait ça ?', 'epaule b', { ab: { r: 'autre', v: 'surpris' } }],
    ['a', 'Je suis à trois mètres de la cheminée.', 'gros a'],
    ['p', 'Dans le coin, une malle. Le genre qu\'on n\'ouvre pas. Donc on va l\'ouvrir.', 'detail malle >', { ab: { v: 'neutre', r: 'malle' } }]],
    fin: [['p', 'Il fait meilleur. On s\'est mis plus près du feu. Oui, voilà, du feu.', 'deux >', { ab: { m: 'feu', g: 'assis', r: 'feu' } }]] },

  { id: 'appel', n: 'L\'appel', acte: 1, lieu: 'chambre', nuit: 1, fixe: ['P15', 'P17', 'P16'], pool: ['Q1', 'Q12', 'Q20', 'Q31', 'Q32', 'Q24', 'Q16', 'Q15', 'P12', 'Q30'], film: [
    ['', 4.6, 'large 2 >', { ab: { m: 'feu', g: 'assis', r: 'feu' }, e: ['horloge'] }],
    ['p', 'Minuit. Nos genoux se touchent presque. Personne ne bouge le sien.', 'deux ~'],
    ['a', 'C\'est qui, Camille et Sacha ?', 'gros a', { a: { r: 'b' } }],
    ['b', 'Deux personnes qui ont dormi ici. Enfin. Dormi.', 'gros b', { b: { r: 'a', v: 'sourire' }, a: { v: 'sourire' } }],
    ['', 3, 'deux >', { e: ['telephone'] }],
    ['a', 'Dis-moi que c\'est ton portable.', 'gros a', { ab: { v: 'surpris', r: 'telephone' } }],
    ['b', 'J\'ai plus de batterie depuis deux heures.', 'epaule a'],
    ['p', 'Un vieux téléphone. Le fil pend dans le vide.', 'detail telephone >', { e: ['telephone'] }],
    ['v', 'Bonsoir, vous deux.', 'detail telephone ~', { e: ['decroche'] }],
    ['p', 'J\'ai plus du tout envie de rigoler. Ou beaucoup trop.', 'gros moi >', { ab: { v: 'inquiet' } }],
    ['v', 'Ici, une seule règle. Ne vous mentez pas.', 'large 2 <'],
    ['p', 'Mentir sur quoi ?', 'gros moi', { ab: { v: 'neutre', r: 0 } }],
    ['p', 'Ah. D\'accord. Sur ça.', 'gros lui >', { ab: { r: 'autre' } }]],
    fin: [['', 3, 'detail armoire >', { ab: { r: 'armoire' }, e: ['armoire'] }], ['p', 'L\'armoire vient de bouger toute seule. Derrière, y a de l\'air. Et de la musique.', 'deux ~', { e: ['musique_loin'] }]] },

  { id: 'bal', n: 'Le bal', acte: 2, lieu: 'bal', fixe: ['P19', 'P20', 'S1'], pool: ['E9', 'E3', 'E13', 'E10', 'E21', 'E7', 'E29', 'E6', 'E19', 'E33', 'E5', 'E31', 'E12', 'E28'], film: [
    ['', 5, 'large 1 >', { a: { m: 'entree a' }, b: { m: 'entree b' }, ab: { va: 'milieu' }, e: ['valse'] }],
    ['p', 'Une salle de bal. Sous un hôtel. À quatre heures du matin.', 'large 2 ~', { ab: { g: 'regarde' } }],
    ['b', 'Y a de la musique.', 'gros b', { b: { r: 'disque' } }],
    ['a', 'Et personne pour la mettre.', 'detail disque >', { a: { r: 'disque' } }],
    ['p', 'La poussière, les miroirs, l\'orage dans les vitres. C\'est ridicule. C\'est beau.', 'large 3 ~', { e: ['eclair'] }],
    ['p', '{x} se retourne. Je faisais semblant de regarder le plafond.', 'gros lui >', { ab: { r: 'autre', g: 'debout' } }],
    ['a', 'Tu danses ?', 'epaule b', { a: { v: 'sourire' } }],
    ['b', 'Non.', 'gros b'],
    ['', 2.4, 'deux >'],
    ['b', 'Une. Pas plus.', 'gros b', { b: { v: 'sourire' } }]],
    fin: [['', 5, 'large 2 ~', { ab: { g: 'danse' } }], ['p', 'Sa main est dans mon dos. Je sais exactement où. Au centimètre près.', 'epaule moi ~'], ['p', 'Je pourrais reculer. Je recule pas.', 'profil >']] },

  { id: 'noir', n: 'Coupure', acte: 2, lieu: 'couloir', fixe: ['P21', 'P22', 'S2'], pool: ['E14', 'E1', 'E23', 'E15', 'E22', 'E32', 'E25', 'E18', 'E11', 'E27', 'E26', 'E2', 'E16', 'E17', 'E24', 'E4', 'E20', 'E30', 'E8', 'E34'], film: [
    ['', 3.4, 'large 1 >', { a: { m: 'fond a' }, b: { m: 'fond b' }, ab: { va: 'milieu' }, e: ['pas_bois'] }],
    ['', 2.4, 'large 1', { e: ['foudre', 'noir'] }],
    ['a', 'T\'es où ?', 'gros a', { ab: { g: 'debout', r: 0, m: 'mur' } }],
    ['b', 'Là.', ''],
    ['a', 'Là, où ?', ''],
    ['b', 'Juste là.', 'gros b', { ab: { r: 'autre' } }],
    ['p', 'Sa voix est beaucoup plus près que je croyais.', 'profil >'],
    ['', 3, 'deux ~', { e: ['lumiere'] }],
    ['p', 'La lumière revient. On devrait s\'écarter. Personne ne s\'écarte.', 'profil ~'],
    ['p', 'Je regarde sa bouche. {x} vient de le voir.', 'gros lui >'],
    ['b', 'Quoi ?', 'gros b', { b: { v: 'sourire' } }],
    ['a', 'Rien.', 'gros a', { a: { r: 0 } }],
    ['v', 'On avait dit : pas de mensonge.', 'detail telephone >', { a: { r: 'b' }, e: ['telephone_court'] }]],
    fin: [['', 2.6, 'large 2 >', { ab: { r: 'porte7' }, e: ['verrou'] }], ['p', 'Au bout du couloir, un autre 7. Je sais pas ce qu\'il y a derrière. Si. Je sais.', 'gros moi >']] },

  { id: 'vraie', n: 'La vraie chambre 7', acte: 3, lieu: 'chambre7', fixe: ['S3', 'S4', 'S5'], pool: ['H1', 'H2', 'H3', 'H5', 'H7', 'H8', 'H22', 'H14', 'H28', 'H32', 'H4', 'H15', 'H12', 'H21', 'H33'], film: [
    ['', 5, 'large 1 >', { a: { m: 'porte a' }, b: { m: 'porte b' }, ab: { va: 'milieu' }, e: ['serrure', 'porte_grince'] }],
    ['p', 'La même chambre. Sauf qu\'ici, quelqu\'un s\'est arrêté au milieu.', 'large 2 ~', { ab: { g: 'regarde' } }],
    ['b', 'Deux verres. Un lit défait. Ils allaient le faire.', 'detail verres >', { b: { r: 'lit' } }],
    ['a', 'Et ils l\'ont pas fait.', 'gros a', { a: { r: 'lit', g: 'debout' }, b: { g: 'debout' } }],
    ['p', 'Pas question de finir comme eux.', 'gros moi >', { ab: { r: 'autre' } }],
    ['', 2.4, 'detail porte >', { e: ['porte_claque'] }],
    ['a', 'C\'était fermé à clé ?', 'epaule b', { ab: { v: 'surpris' } }],
    ['b', 'Ça l\'est, maintenant.', 'gros b', { ab: { v: 'neutre' } }],
    ['p', 'Mon cœur tape. Je me demande si ça s\'entend.', 'gros moi >', { ab: { m: 'pres' }, e: ['coeur'] }],
    ['b', 'Tu trembles.', 'profil ~', { b: { main: 'joue' } }],
    ['a', 'C\'est pas le froid.', 'profil >']],
    fin: [['', 3, 'profil >', { ab: { g: 'front' }, e: ['coeur'] }], ['p', 'Sa bouche. Enfin.', 'ombres >', { ab: { g: 'baiser' } }]] },

  { id: 'mains', n: 'Avec les mains', acte: 3, lieu: 'chambre7', nuit: 1, fixe: ['S6', 'S7'], pool: ['H6', 'H9', 'H11', 'H13', 'H20', 'H24', 'H26', 'H34', 'H31', 'H19', 'H29', 'H36', 'H10', 'H16', 'H18', 'H25', 'H30', 'H17', 'H27', 'H23', 'H35'], film: [
    ['', 4, 'detail miroir >', { ab: { m: 'pres', g: 'front' }, e: ['souffle'] }],
    ['p', 'Il fait chaud. On a arrêté de faire semblant d\'avoir froid.', 'profil ~'],
    ['a', 'Dis-moi d\'arrêter.', 'epaule b ~'],
    ['b', 'Non.', 'gros b >'],
    ['p', 'Son souffle dans mon cou. J\'ai oublié ma phrase.', 'epaule moi >', { ab: { g: 'etreinte' } }],
    ['', 2.6, 'ombres ~', { e: ['foudre', 'noir'] }],
    ['p', 'Dans le noir, y a plus que les mains.', 'ombres >', { e: ['souffle'] }],
    ['b', 'Encore.', ''],
    ['p', 'Je savais pas qu\'un seul mot pouvait faire ça.', 'gros moi >', { e: ['coeur'] }]],
    fin: [['', 3, 'ombres ~', { e: ['tissu'] }], ['p', 'On n\'a plus grand-chose sur le dos. Et plus du tout envie de parler.', 'detail vetements ~']] },

  { id: 'panneau', n: 'Ne pas déranger', acte: 4, lieu: 'velours', fixe: ['S8', 'S9'], pool: ['U2', 'U4', 'U7', 'U3', 'U18', 'U20', 'U13', 'U35', 'U36', 'U1', 'U28', 'U19', 'U38', 'U5', 'U14', 'U26', 'U37', 'U15', 'U24', 'U31'], film: [
    ['', 4, 'detail panneau >', { ab: { g: 'ombre' }, e: ['panneau', 'souffle'] }],
    ['p', 'Le panneau est sur la porte. Le reste est par terre.', 'detail vetements ~'],
    ['a', 'Doucement.', 'ombres ~'],
    ['b', 'T\'as dit ça y a dix minutes.', ''],
    ['a', 'J\'ai changé d\'avis depuis.', 'ombres >', { e: ['lit', 'souffle'] }],
    ['p', 'Je connais pas encore tout par cœur. J\'ai jusqu\'au matin.', 'large 2 ~', { e: ['coeur'] }],
    ['p', 'Sous l\'oreiller, un papier plié. Leur liste. Tout ce qu\'ils voulaient se faire, noir sur blanc. Et c\'est pas timide.', 'detail liste >', { e: ['papier'] }],
    ['b', 'Lis.', 'ombres ~'],
    ['a', 'À voix haute ?', ''],
    ['b', 'Surtout à voix haute.', 'ombres >'],
    ['p', 'J\'en veux au moins trois.', 'large 2 >']],
    fin: [['', 3.4, 'ombres >', { e: ['lit', 'souffle'] }], ['p', 'J\'ai dit des trucs que j\'avais jamais dits. {x} m\'a demandé de répéter.', 'large 3 ~']] },

  { id: 'bain', n: 'Le silence', acte: 4, lieu: 'bain', fixe: ['S10', 'S11', 'S12'], pool: ['U29', 'U10', 'U11', 'U21', 'U6', 'U8', 'U9', 'U16', 'U12', 'U27', 'U40', 'U42', 'U30', 'U34', 'U17', 'U22', 'U23', 'U25', 'U32', 'U33', 'U39', 'U41'], film: [
    ['', 4.4, 'large 1 >', { ab: { g: 'ombre' }, e: ['eau'] }],
    ['p', 'On a mis de l\'eau partout. On s\'en fout.', 'detail eau ~'],
    ['b', 'T\'entends ?', 'ombres ~', { e: ['silence'] }],
    ['a', 'Quoi ?', ''],
    ['b', 'Rien. Justement. L\'orage s\'est arrêté.', 'large 2 >'],
    ['p', 'Plus de pluie pour couvrir le bruit. Tant pis pour l\'hôtel.', 'ombres >', { e: ['souffle'] }],
    ['a', 'On devrait dormir.', 'large 1 ~'],
    ['b', 'Tu veux dormir ?', ''],
    ['', 1.8, 'ombres >'],
    ['a', 'Non.', ''],
    ['p', 'Je suis {m:crevé|crevée|crevé}, j\'ai les jambes en coton, et j\'en veux encore.', 'detail bougies >', { e: ['coeur'] }]],
    fin: [['b', 'Bonne nuit.', 'ombres ~'], ['a', 'Arrête. Il fait jour.', 'large 2 >', { e: ['oiseaux'] }]] },

  { id: 'aube', n: 'L\'aube', acte: 5, lieu: 'aube', fixe: ['P25', 'P27', 'P28'], pool: [], film: [
    ['', 5.5, 'large 1 >', { a: { m: 'devant a' }, b: { m: 'devant b' }, e: ['oiseaux'] }],
    ['p', 'L\'orage est passé. On dirait qu\'il n\'a jamais plu.', 'gros moi ~', { ab: { g: 'debout' } }],
    ['p', 'Il s\'est rien passé. Enfin, si. Mais ça, c\'est à nous.', 'gros lui ~', null, [0, 1]],
    ['p', 'On s\'est pas tout dit. Mais presque.', 'gros lui ~', null, [2, 2]],
    ['p', 'J\'ai son odeur partout. Je vais pas me laver tout de suite.', 'gros lui ~', null, [3, 4]],
    ['a', 'La voiture va jamais redémarrer.', 'deux ~', { a: { r: 'voiture' } }],
    ['', 2.6, 'large 2 ~', { ab: { r: 'voiture' }, e: ['demarre'] }],
    ['b', 'T\'as touché à rien ?', 'gros b', { b: { r: 'a', v: 'surpris' } }],
    ['a', 'J\'ai touché à rien.', 'gros a', { a: { r: 'b' } }],
    ['b', 'On en parle à qui ?', 'epaule a', { b: { v: 'sourire' } }],
    ['a', 'À personne.', 'gros a', { a: { v: 'sourire' } }],
    ['p', 'Encore une ou deux questions. Après, on rentre.', 'large 3 ~', { ab: { r: 'porte' } }]],
    fin: [['', 4, 'large 2 <', { e: ['roule_loin'] }], ['p', 'Dans le rétro, l\'hôtel. Puis des arbres. Puis plus rien.', 'large 1 <']] }
];
// au retour : une pensée selon que vous vous êtes croisés ou non dans ce chapitre
const CROISES = ['On a pensé pareil. Encore.', 'Je sais pas ce qui se passe, mais on est sur la même longueur.', '{x} a répondu comme moi. J\'ai fait genre de rien.', 'Deux fois le même choix. À ce stade, c\'est plus du hasard.', 'Je commence à croire que {x} lit dans ma tête.', 'On finit les phrases l\'un de l\'autre. Et on n\'a même pas parlé.'];
// quand une piste ressort chez vous deux : une pensée au retour, douce avant Hot, plus crue après (film-questions.js pour les lettres)
const PENSEES = {
  m: ['C\'est ce qu\'on se dit qui me fait le plus d\'effet. Et ce qu\'on se dit pas.', 'Trois mots à l\'oreille, et je réponds plus de rien.'],
  t: ['Je pense à ses mains. Beaucoup trop, pour des mains.', 'Je veux ses mains sur moi. Et qu\'elles demandent pas leur chemin.'],
  r: ['On se regarde de plus en plus longtemps. Personne n\'en parle.', 'J\'aime qu\'on me regarde comme ça. J\'ai envie d\'en montrer plus.'],
  b: ['J\'arrête pas de regarder sa bouche.', 'Sa bouche, je la veux partout. Pas dans cet ordre-là, d\'ailleurs.'],
  a: ['On prend notre temps. C\'est agréable. C\'est insupportable.', 'Encore un peu. Pas tout de suite. C\'est là que c\'est le meilleur.'],
  j: ['On rigole. Mais on rigole de plus en plus près.', 'On joue encore. Sauf que maintenant, on a tous les deux envie de perdre.'],
  g: ['Y en a un de nous deux qui va finir par décider.', 'Je crois qu\'on sait très bien qui mène. Et ça nous va.'],
  c: ['Je me sens bien. C\'est peut-être ça, le plus dangereux.', 'C\'est cru, et c\'est tendre. Je savais pas que c\'était possible en même temps.'],
  i: ['On devrait pas. C\'est sûrement pour ça qu\'on y pense.', 'Tout ce qu\'on n\'a pas le droit de faire, j\'ai envie de le faire ici.'],
  p: ['J\'ai plus envie d\'attendre. Je sais même plus ce qu\'on attend.', 'J\'ai envie de {x}. Maintenant. Le reste, on verra.']
};
const LOIN = ['J\'aurais juré que {x} allait répondre comme moi.', 'Je pensais bien connaître {x}. Faut croire que non.', '{x} me surprend. J\'aime bien.', 'On n\'est d\'accord sur rien. Ça m\'empêche pas de regarder.'];
// plans de secours pour les phrases du retour
const PLANS_RETOUR = { route: ['deux ~', 'large 2 ~', 'gros lui ~'], hotel: ['devant ~', 'gros lui ~', 'large 2 ~'], velours: ['ombres ~', 'large 2 ~', 'detail bougies ~'], bain: ['ombres ~', 'large 2 ~', 'detail eau ~'], defaut: ['deux ~', 'gros lui ~', 'large 2 ~', 'gros moi ~'] };
const duree = ([q, t]) => (q ? Math.min(7.4, Math.max(2.2, 1.35 + t.length * .056)) : t);
module.exports = { CHAPITRES, CROISES, PENSEES, LOIN, PLANS_RETOUR, duree };
