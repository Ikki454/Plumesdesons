# three.js (bundle réduit, hébergé dans le site)

- Version : **three 0.187.0** (licence MIT, voir `LICENSE`).
- Fichier servi : `three-0.187.0-2.min.js` (~544 Ko, ~133 Ko compressé gzip).
  Il ne contient que les classes listées dans `entry.js`. Le suffixe `-2` est
  le numéro de révision du bundle (classes ajoutées) : voir plus bas.
- Importé uniquement via `js/three.js` ; chargé par `js/enhance3d.js` seulement
  si le navigateur a WebGL (sinon le site reste en HTML/CSS).
- Pas de CDN : version figée, aucun tiers, compatible avec la CSP
  `script-src 'self'` de `vercel.json`. Le nom de fichier porte la version,
  ce qui permet le cache long (`immutable`) déclaré dans `vercel.json`.

## Régénérer (ajout d'une classe three.js, ou nouvelle version)

1. Ajouter la classe dans `entry.js`.
2. Récupérer le paquet officiel dans un dossier temporaire (hors du projet) :
   `npm pack three@0.187.0` puis `tar -xzf three-0.187.0.tgz`.
3. Depuis la racine du projet, avec le rolldown déjà installé par le Studio
   (configuration : `rolldown.config.mjs`, non déployé) :

   ```
   THREE_PKG=<dossier temporaire>/package ./studio/node_modules/.bin/rolldown -c vendor/three/rolldown.config.mjs
   ```

4. **Changer le nom du fichier de sortie** à chaque régénération (révision
   `-3`, `-4`… ou nouvelle version), dans `rolldown.config.mjs` et dans
   `js/three.js`, puis supprimer l'ancien fichier. Sinon les visiteurs gardent
   l'ancien bundle en cache pendant un an.
