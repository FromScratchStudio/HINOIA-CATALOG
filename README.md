# HINOIA — Catalogue

Site statique (HTML/CSS/JS, **sans dépendance ni étape de build**) qui publie les projets turbomédia créés avec
**TurboMédia Studio** : une page d'accueil en grille de couvertures, et une page par projet qui embarque le lecteur.

```
npm start            # http://localhost:4173  (PORT=8080 npm start pour changer de port)
npm test             # tests (node --test)
```

> En développement, le site se lit en HTTP (`npm start`, ou n'importe quel hébergement statique) : un navigateur refuse
> de lire les fichiers JSON et les modules d'une page ouverte en `file://`.

## Version statique (sans serveur)

```
npm run pack                    # prépare dist/   (-- --out <dossier> pour un autre emplacement)
```

`dist/` est un site autonome qui s'ouvre par **double-clic sur `index.html`** (ou se dépose sur un hébergement).
C'est aussi un espace de travail durable : `npm run pack` rafraîchit le site (pages, css, lecteur) mais **n'écrase jamais**
`catalogue.json` ni `projects/`.

```
dist/
  catalogue.json          ← à éditer (titre, logo, liste des projets) ; catalogue.js est généré
  projects/
    mon-projet/           ← l'export de TurboMedia Studio, tel quel
      sequence.json       ← sequence.js généré à côté
      assets/…
```

Ajouter un projet : copier le dossier d'export dans `dist/projects/<id>/`, l'ajouter à `catalogue.json`
(`{ "id": "<id>", "title": "…", "path": "projects/<id>/sequence.json", "cover": "…" }`), puis `npm run pack`.
Illimité : chaque projet vit dans son sous-dossier et seul le projet ouvert est chargé.

**Pourquoi des fichiers `.js` ?** En `file://` un navigateur refuse de lire un `.json` mais accepte une balise `<script>`.
Chaque JSON a donc un jumeau du même nom en `.js`, de la forme :

```js
window.__HINOIA_DATA__ = { …le contenu du .json… };
```

Le site lit le `.json` en HTTP et le `.js` en `file://`. `pack` ne régénère un jumeau que s'il manque ou s'il est plus ancien
que son JSON ; un `sequence.js` produit directement par l'export du studio (même format) est donc accepté tel quel.
Les vidéos et sons lus en `file://` dépendent du navigateur ; en cas de doute, un hébergement reste le plus sûr.

## Ajouter un projet

1. Dans le studio : **Exporter** → le dossier `export/` du projet (il contient `sequence.json` et `assets/`).
2. Publier dans le catalogue :

```
npm run add -- <dossier-export> --id mon-projet --title "Mon projet" --subtitle "Bande dessinée" --year 2026 \
               --description "Quelques lignes." --tags "BD, Science-fiction"
```

Le script copie le projet dans `projects/<id>/`, puis ajoute (ou met à jour) son entrée dans `catalogue.json`.
Seul le dossier d'export est requis ; tout le reste est facultatif. **Republier** le même `--id` remplace les fichiers
du projet (aucun asset orphelin) et **conserve** ce que vous avez saisi dans le catalogue (titre, sous-titre, description…).
Seule la couverture choisie dans le studio suit le projet. `--cover <chemin>` impose une couverture ; sans couverture,
la première image du projet est utilisée, sinon un fond aux couleurs HINOIA.

`--update-player` remplace `vendor/turbomedia-player.js` par le lecteur de l'export (à faire quand le studio évolue : un
projet exporté avec un lecteur récent peut utiliser des fonctions que l'ancien ne connaît pas).

## `catalogue.json`

```json
{
  "title": "HINOIA",
  "tagline": "Récits turbomédia du studio.",
  "projects": [
    {
      "id": "mon-projet",
      "title": "Mon projet",
      "subtitle": "Bande dessinée",
      "year": "2026",
      "description": "Quelques lignes affichées sous le titre.",
      "tags": ["BD", "Science-fiction"],
      "cover": "projects/mon-projet/assets/couverture.jpg",
      "path": "projects/mon-projet/sequence.json",
      "player": { "mode": "step", "loop": false }
    }
  ]
}
```

| Champ | |
|---|---|
| `id`, `title`, `path` | **Requis.** `id` : lettres minuscules, chiffres, tirets (adresse `project.html?id=…`). Une entrée incomplète est ignorée (avertissement en console), sans casser le site. |
| `cover` | Image de la grille (chemin relatif au catalogue, ou URL). |
| `subtitle`, `year`, `description`, `tags` | Affichés sur la carte et la page du projet. |
| `player` | Réglages du lecteur pour ce projet : `mode` (`step` pas à pas · `continuous`), `loop`, `controls`, `startOverlay`, `keyboard`, `clickToAdvance`, `preload`, `splashMinMs`, `deformBackend`. |

L'ordre de la liste est celui de la grille. Pour retirer un projet : supprimer son entrée et son dossier `projects/<id>/`.
Les chemins sont relatifs à `catalogue.json` ; les ressources d'un projet peuvent aussi être des URL absolues.

## Nom et logo

En tête de `catalogue.json` :

```json
{ "title": "Mon studio", "logo": "assets/mon-logo.svg", "logoFollowsTheme": false }
```

- `title` : nom du catalogue (titre de page, onglet, pied de page).
- `logo` : image (PNG/SVG, chemin relatif au catalogue ou URL) — en-tête, favicon, vignettes sans couverture.
- `logoFollowsTheme` (défaut `true`) : `true` inverse le logo en thème sombre (prévu pour un logo noir sur fond transparent) ;
  `false` le garde tel quel dans les deux thèmes (logo en couleurs, ou déjà adapté).

## Page projet

`project.html?id=<id>` monte le lecteur turbomédia (`vendor/turbomedia-player.js`) sur le `sequence.json` du projet, avec
les réglages `player` du catalogue. Elle liste les séquences (clic = lecture de cette séquence ; la liste suit le lecteur) ;
`&seq=2` ouvre directement la 2ᵉ séquence. Les projets voisins sont proposés en bas de page.

## Thème

Sombre par défaut, clair au choix (bouton en haut à droite, mémorisé sous la clé `hinoia-theme`, la même que le site HINOIA).
Le lecteur suit le thème du site.

## Structure

```
index.html · project.html     pages
catalogue.json           liste des projets
css/site.css                  identité (jetons du site HINOIA)
js/                           render.js (pur, testé) · load.js · brand.js · home.js · project.js · theme.js
vendor/turbomedia-player.js   lecteur turbomédia (partagé par tous les projets)
projects/<id>/                sequence.json + assets/ de chaque projet
scripts/                      serve.mjs · add-project.mjs · pack.mjs
```
