# Le film du scénario (3D)

`public/js/film3d.js` est fabriqué à partir de ce dossier : ne pas le modifier à la main.

    cd film-src && npm install && npm run build

- `index.js` : le réalisateur (plans, lumière des visages, « dans la tête », effets)
- `lieux.js`, `exterieur.js` : les décors · `outils.js` : textures peintes en code et petits meubles
- `acteurs.js` : les personnages (gestes, regard, mains, visage)
- L'histoire est ailleurs, côté serveur : `film-donnees.js` (chapitres et plans), `film-questions.js` (questions et pistes), `scenario-moteur.js` (l'ordre).
- Les sons : `public/js/film-sons.js`. Le montage dans la page : `public/js/film-cine.js`.

Personnages, gestes et voiture (`public/3d/`) : faits avec ara3d (code MIT ; modèles MakeHuman CC0 ; gestes de la CMU Graphics Lab Motion Capture Database). Moteur 3D : three.js (MIT).
