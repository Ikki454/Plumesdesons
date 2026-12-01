# Plumes de Sons — site web

Site vitrine statique pour **Les Plumes de Sons**, duo (Nathalie Chameau & Nathalie
Chaplin) qui crée des spectacles musicaux et sensoriels pour le très jeune public
(0-3 ans). Ce fichier oriente toute session Claude qui travaille dans ce dossier.

## Stack technique

- HTML / CSS / JS **vanilla**, aucun framework, aucun build step, aucune dépendance
  npm côté site. Ne pas introduire de framework, bundler ou build tool sans
  demande explicite.
- Seule exception : **three.js 0.187.0**, hébergé dans le site sous forme d'un
  bundle réduit déjà construit (`vendor/three/`, voir son `README.md`). Il est
  importé uniquement via `js/three.js` et chargé par `js/enhance3d.js` seulement
  si le navigateur a WebGL. Pas de CDN.
- **WordPress a été envisagé puis écarté** (novembre 2026) : on garde Sanity.
- Polices chargées via Google Fonts (`<link>` dans le `<head>` de chaque page).
- Le contenu (créations, événements) vit dans **Sanity** (voir la section dédiée
  plus bas) ; `data.json` reste comme filet de secours et n'a plus de rôle
  d'authentification. `script.js` génère dynamiquement la grille "Nos créations"
  et la liste "Représentations à venir" au chargement de `index.html`.

## Carte du dossier

| Fichier | Rôle |
|---|---|
| `index.html` / `index.css` | Page d'accueil (héros, « Nous découvrir », créations, actualité, événements). Contient une copie statique des créations (pour les robots) que `script.js` remplace. |
| `styles.css` | Styles partagés par toutes les pages : header, footer, typographie de base, boutons, `.img`, variables de marque (`:root`) |
| `spectacle.css` | Design « Scène » commun aux pages de spectacle : héros photo plein écran sous voile encre (`.show_hero`), histoire à côté d'une photo en arche (`.show_story`), teaser en bandeau sombre (`.show_teaser`, avec le bouton « Voir plus de vidéos » vers la chaîne YouTube), invitation « Programmer un spectacle » (`.show_cta`). Chargé entre `styles.css` et la feuille du spectacle |
| `nrl.html` / `nrl.css` | Page du spectacle "Noël au rythme des lutins". `nrl.css` ne contient que le propre du spectacle : couleur d'accent (`--accent*`, rose) et cadrages |
| `oemm.html` / `oemm.css` | Page du spectacle "Où est ma main" (accent ocre, teaser et affiche côte à côte) |
| `programmer.html` / `programmer.css` | Page « Programmer un spectacle » pour les RPE, structures petite enfance, écoles. Texte à compléter avec Nathalie & Nathalie (durée, jauge, technique, zone, tarifs : voir le commentaire en tête de `<main>`). |
| `js/enhance3d.js` | Chargeur de la 3D : teste WebGL, puis importe `hero-scene.js` (sauf mouvement réduit) et `carousel3d.js` |
| `js/hero-scene.js` | Fond animé three.js de l'accueil, **fixé à la fenêtre derrière toute la page** (canvas `.hero_canvas` en tête de `<body>`, `z-index: -1`) : plumes 3D, notes et clefs de sol qui flottent et rebondissent sur les bords de la fenêtre (sous l'en-tête), anneaux sonores, duvet ; le pointeur les pousse partout, le clic seulement sur le fond nu (pas sur un texte, une image, une carte, un lien, un bouton ni la scène d'un carrousel ; une bande voilée compte comme fond). Prêt : classe `fond-3d` sur `<html>`, qui efface l'image du héros et voile la bande « Actualité ». Sans le fichier des modèles : plumes dessinées de `feather.js`, sans notes |
| `js/models.js` | Lecteur minimal du GLB des modèles (sans GLTFLoader), matcap tiré des jetons, couleurs du vexille |
| `models/duvet-sonore-v1.glb` | Modèles 3D (~125 Ko) : `plume_rachis`, `plume_vexille`, `croche`, `croches_liees`, `clef_sol`. Forme seule, coordonnées compressées (KHR_mesh_quantization), cache long : changer le numéro de version à chaque export |
| `tools/blender/modeles-duvet-sonore.py` | Script Blender (5.2) qui génère ces modèles par code et écrit le GLB ; commande en tête du fichier |
| `js/carousel3d.js` | Carrousels 3D des sections « Nous découvrir », « Nos représentations musicales » et « Représentations à venir » |
| `js/feather.js` | Plume procédurale, couleurs de marque lues dans `:root`, aléa reproductible |
| `js/three.js` | Seul point d'import de three.js (`vendor/three/three-0.187.0-2.min.js`, reconstruit avec le rolldown du Studio) |
| `vercel.json` | En-têtes de sécurité (CSP stricte, nosniff, etc.), redirection `/index.html` → `/`, cache long de `vendor/` et `models/` |
| `.vercelignore` | Fichiers du dépôt non servis par le site (docs, `studio/`, `tools/`…) |
| `robots.txt` / `sitemap.xml` | SEO : ajouter toute nouvelle page publique au sitemap |
| `tools/serve.py` | Serveur local avec les en-têtes de `vercel.json` (CSP) et sans cache : `python tools/serve.py` |
| `script.js` | Charge le contenu depuis **Sanity** (voir plus bas) et génère `.grid_container` (créations) et `.future_events_list` dans `.future_events_container` (événements). Retombe sur `data.json` si Sanity est injoignable. Filtre les liens du CMS (`safeHref`), masque les représentations passées (champ `date`), ajoute les données structurées `Event` (représentations publiques datées), puis prévient les carrousels (`c3d:update`). |
| `data.json` | Contenu d'origine (créations, événements) — sert de filet de secours à `script.js`, plus la source de vérité une fois Sanity branché. Ne contient plus d'identifiants. |
| `studio/` | Sanity Studio (schémas `creation` et `event`) — l'espace d'édition du contenu, déployé sur `plumesdesons.sanity.studio` |
| `PROPOSITION-STOCKAGE-DONNEES.md` | Comparatif des options de stockage envisagées et pourquoi Sanity a été choisi |
| `images/curseurs/` | Curseur du site, toutes pages (`--cursor` / `--cursor-link` dans `:root` de `styles.css`) : `anneau.svg` (choisi), `anneau-lien.svg` (liens, boutons, cartes), `plume.svg` (plume d'écriture, **gardée en réserve**, non utilisée, point actif 3 3). Couleurs recopiées des jetons (un SVG de curseur ne lit pas le CSS) |
| `images/`, `video/` | Médias du site (compressés en novembre 2026 ; `og-*.jpg` = images de partage 1200×630, `video/*-poster.jpg` = aperçus des teasers) |

`login.html`, `login.js` et `migrate-to-sanity.mjs` ont été supprimés du
projet (prototype d'admin non fonctionnel et script de migration à usage
unique, tous deux remplacés par le Sanity Studio ci-dessus).

`styles.css` est chargé sur **toutes** les pages avant la feuille de style
spécifique à la page — les variables et règles de base doivent donc y rester
génériques et sans dépendance à une page en particulier.

## Identité visuelle — "Duvet Sonore"

L'identité du site s'appuie sur la philosophie de design **Duvet Sonore** (voir
`affiche-duvet-sonore/duvet-sonore-design-philosophy.md` et l'affiche associée
dans le même dossier) : le son perçu comme quelque chose d'aussi doux et délicat
qu'une plume. Pour le web, cette philosophie est traduite en une palette chaude
et feutrée plutôt que la palette froide/violette d'origine, tout en gardant la
chaleur et la vivacité nécessaires à un site pour jeune public.

Jetons de marque définis dans `:root` (`styles.css`), à réutiliser partout au
lieu de couleurs codées en dur :

```css
--bone / --bone-deep / --cream-card / --header-bg   /* fonds chauds, neutres */
--ink / --ink-soft                                   /* texte */
--rose / --rose-deep / --rose-tint                    /* accent principal */
--moss / --moss-deep / --moss-tint                    /* accent secondaire */
--ochre / --ochre-deep / --ochre-tint                 /* accent tertiaire */
--shadow / --shadow-strong                             /* ombres chaudes (jamais noir pur) */
```

Typographie :
- Titres (`h1`, `h2`, `h3`) : **Instrument Serif** (élégant, chaleureux, littéraire —
  cohérent avec la planche "Duvet Sonore"). Cette police n'existe qu'en graisse
  400 : ne pas lui appliquer de `font-weight` fort (pas de faux gras).
  Le lien Google Fonts est déjà présent dans le `<head>` de chaque page publique.
- Texte courant : **Nunito** (déjà en place, chaleureuse et très lisible pour
  un site destiné aux familles — conservée telle quelle).

Trois couleurs d'accent (rose / ochre / moss) sont utilisées en rotation pour
distinguer visuellement les cartes (événements, statistiques, étiquettes) tout
en restant dans la même famille chromatique — éviter d'introduire une nouvelle
couleur hors de cette palette sans raison de marque.

## 3D (three.js) — règles

- Amélioration progressive : tout le contenu reste en HTML. Sans WebGL, en
  mode économie de données ou si un module échoue, la page reste la version
  HTML/CSS (image de fond du héros, listes de cartes).
- Carrousels : une section devient carrousel avec `class="c3d" data-c3d
  data-c3d-label="…"`, un `<div class="c3d_mount" hidden>` (où la scène est
  insérée) et des éléments `[data-c3d-slide]` dans un conteneur `.c3d_slides`.
  Les cartes 3D lisent `data-c3d-image`, `-title`, `-kicker`, `-meta`, `-big`,
  `-emblem` (`voice` / `strings`), `-accent` (`rose` / `ochre` / `moss`),
  `-href`. Si `script.js` remplace des diapositives, il envoie `c3d:update`.
- `prefers-reduced-motion` : pas de fond animé, carrousels sans animation
  continue. Les scènes se mettent en pause hors écran et onglet masqué.
- Fond fixe de l'accueil : `<main>` est transparent (le crème est sur
  `<body>`). Une section à fond plein masque l'animation : préférer un
  fond voilé sous `.fond-3d` (voir `.section_actualite` dans `index.css`).
- Couleurs : toujours lues dans les jetons `:root` (jamais codées en dur).
  Les modèles 3D n'ont pas de couleur : le site les teinte (matcap +
  jetons). Pour modifier une forme : éditer le script Blender, réexporter
  sous un nouveau nom (`-v2`…), changer le chemin dans `js/models.js`.

## Sécurité et en-têtes

- CSP stricte dans `vercel.json` : `script-src 'self'`, pas de script inline
  exécutable (le JSON-LD `application/ld+json` est autorisé car non exécuté),
  pas de CDN de scripts. Toute nouvelle ressource externe (police, image,
  API) doit être ajoutée à la directive correspondante, puis vérifiée avec
  `python tools/serve.py`.
- Liens venant de Sanity : toujours passer par `safeHref()` (script.js) ;
  le Studio applique la même règle (`studio/schemaTypes/validLink.js`).
- Sanity doit autoriser l'origine du site dans sanity.io/manage → API → CORS
  origins (`https://plumesdesons.vercel.app`, sans « credentials »), sinon le
  site retombe sur `data.json`.

## Contenu — Sanity CMS

Le contenu (créations, événements) est géré depuis un **Sanity Studio**
(dossier `studio/`), plutôt qu'en éditant `data.json` à la main. C'est ce qui
remplace l'ancien système `login.html`/`login.js` (prototype non fonctionnel,
identifiants en clair — supprimés de `data.json`, fichiers retirés du projet).

- Schémas : `studio/schemaTypes/creation.js` et `event.js`. Studio en
  **Sanity v6** (React 19, Node 22.12 ou plus). `event` a deux champs
  facultatifs : `date` (date réelle, pour masquer les dates passées et le
  JSON-LD) et `ouvertAuPublic`.
- Le site (`script.js`) lit le contenu public via l'API CDN de Sanity
  (`https://<projectId>.apicdn.sanity.io/...`), sans authentification requise
  côté site (dataset public en lecture).
- **État actuel : migration effectuée et Studio déployé.** Projet Sanity
  `0udv7977` (dataset `production`), `SANITY_PROJECT_ID` dans `script.js` et
  `studio/sanity.config.js` déjà renseigné, les 3 créations et 3 événements de
  `data.json` sont importés dans Sanity avec leurs images. Le site public lit
  désormais Sanity en premier et ne retombe sur `data.json` qu'en cas
  d'indisponibilité de Sanity.
- Studio déployé sur **https://plumesdesons.sanity.studio**.
- Édition du contenu au quotidien : Nathalie & Nathalie se connectent au
  Studio (https://plumesdesons.sanity.studio) avec un compte Sanity (à inviter
  depuis sanity.io/manage → Plumedesons → Members) — plus besoin du login
  maison. Pour republier le Studio après un changement de schéma :
  `cd studio && npm run deploy`.

## Règles pour les prochaines sessions

- **Ne jamais réécrire, raccourcir ou inventer le contenu visible** (textes,
  descriptions de spectacles, dates, lieux, coordonnées, `data.json`) sauf
  demande explicite de l'utilisateur. Les modifications par défaut portent sur
  la présentation (CSS), la structure technique ou le comportement — jamais sur
  le fond, sauf instruction claire.
- Garder les noms de classes/ids existants intacts : `script.js` s'appuie sur
  `.grid_container`, `.future_events_container`, `.future_events_list`,
  `.event` + index, etc. ; `js/carousel3d.js` sur `[data-c3d]`, `.c3d_mount`,
  `[data-c3d-slide]`, `.c3d_slides`.
- Un seul `<h1>` par page ; chaque page publique a title, description,
  canonical (adresse `https://plumesdesons.vercel.app/...`) et Open Graph.
- Images : compresser avant ajout (côté max ~1600 px), `alt` descriptif,
  `width`/`height` au bon ratio.
- Respecter les deux points de rupture responsive déjà en place : `1400px` et
  `768px`.
- `login.html`/`login.js` ont été retirés du projet (voir section Sanity CMS
  ci-dessus) — ne pas les recréer sans demande explicite.
