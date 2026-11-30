# three.js (bundle réduit, hébergé dans le site)

- Version : **three 0.187.0** (licence MIT, voir `LICENSE`).
- Fichier servi : `three-0.187.0.min.js` (~534 Ko, ~136 Ko compressé gzip).
  Il ne contient que les classes listées dans `entry.js`.
- Importé uniquement via `js/three.js` ; chargé par `js/enhance3d.js` seulement
  si le navigateur a WebGL (sinon le site reste en HTML/CSS).
- Pas de CDN : version figée, aucun tiers, compatible avec la CSP
  `script-src 'self'` de `vercel.json`. Le nom de fichier porte la version,
  ce qui permet le cache long (`immutable`) déclaré dans `vercel.json`.

## Régénérer (ajout d'une classe three.js, ou nouvelle version)

1. Ajouter la classe dans `entry.js`.
2. Récupérer le paquet officiel dans un dossier temporaire (hors du projet) :
   `npm pack three@0.187.0` puis `tar -xzf three-0.187.0.tgz`.
3. Depuis la racine du projet, avec l'esbuild déjà installé par le Studio :

   ```
   ./studio/node_modules/.bin/esbuild vendor/three/entry.js --bundle --minify --format=esm --target=es2020 --legal-comments=eof --alias:three=<dossier temporaire>/package --outfile=vendor/three/three-0.187.0.min.js
   ```

4. Pour une nouvelle version : changer le nom du fichier de sortie (et le
   chemin dans `js/three.js`) pour que le cache des visiteurs soit renouvelé.
