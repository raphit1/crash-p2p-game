# Le film du scénario (3D)

`public/js/film3d.js` est fabriqué à partir de ce dossier : ne pas le modifier à la main.

    cd film-src && npm install && npm run build

- `index.js` : le réalisateur (plans, lumière des visages, « dans la tête », effets)
- `lieux.js`, `exterieur.js` : les décors · `outils.js` : textures peintes en code et petits meubles
- `acteurs.js` : les personnages (gestes, regard, mains, visage)
- L'histoire est ailleurs, côté serveur : `film-donnees.js` (chapitres et plans), `film-questions.js` (questions et pistes), `scenario-moteur.js` (l'ordre).
- Les sons : `public/js/film-sons.js`. Le montage dans la page : `public/js/film-cine.js`.

Personnages, gestes et voiture (`public/3d/`) : faits avec ara3d (code MIT ; modèles MakeHuman CC0 ; gestes de la CMU Graphics Lab Motion Capture Database). Moteur 3D : three.js (MIT).

## Appareils modestes

Trois niveaux d'images (`niveau` dans `index.js`) : 3 ordinateur, 2 téléphone correct, 1 appareil modeste (matières simples, une ombre au plus, textures de moitié, personnages `-b.glb`). Niveau 0 : les images dessinées de `public/js/decors.js`.
`film-cine.js` choisit le niveau (`Leger.puissance()`), le vérifie en mesurant quelques images pendant le chargement, et descend d'un cran si ça rame ou si la carte graphique lâche. Un plantage pendant le film fait commencer un cran plus bas la fois suivante.
