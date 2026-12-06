# Architecture

## Vue d'ensemble

```
Navigateur ──► frontend (Next.js, :3000) ──HTTP/JSON──► backend (Laravel, :8000/api/v1) ──► PostgreSQL + PostGIS (local, :5432)
```

- Le **backend** porte toute la logique métier et constitue la source de vérité des données géographiques administrées.
- Le **frontend** gère l'expérience cartographique : affichage, navigation, sélection et rendu 2D/3D. Il ne duplique aucune règle métier.
- L'API est versionnée (`/api/v1`). Le CORS n'autorise que l'origine définie par `FRONTEND_URL`.

## Frontend — `frontend/src`

| Dossier | Responsabilité |
|---|---|
| `app/` | Pages et configuration Next.js (App Router) |
| `components/layout/` | Structure de l'application : `AppShell`, `Sidebar`, `Header`, panneaux |
| `components/map/` | Moteur cartographique et contrôles : `MapViewport`, `MapToolbar`, `LayerControl` |
| `components/geography/` | Régions, districts, quartiers, sélection et état des données |
| `components/dashboard/` | Vue d'ensemble et, plus tard, statistiques |
| `components/ui/` | Composants réutilisables sans logique métier |
| `hooks/` | Logique React réutilisable (`useAsync`, `useBackendStatus`, `useDatasetAvailability`) |
| `services/` | Accès aux données : API Laravel, fichiers GeoJSON |
| `config/` | Configuration de l'application, des jeux de données, des couches et de la navigation |
| `types/` | Interfaces TypeScript |
| `lib/` | Utilitaires (`cn`, `fetchJson`) |
| `public/geojson/` | Fichiers géographiques statiques (source transitoire) |

**Principes**
- La carte reste montée en permanence dans `AppShell`. Les sections (Accueil, Régions, Couches, etc.) sont des panneaux, pas des routes, ce qui évite toute réinitialisation de MapLibre lors de la navigation.

### Carte (MapLibre GL JS)

```
MapProvider (contexte : instance de carte et état de chargement)
├── MapViewport ── MapView        crée la carte une fois, la détruit au démontage (client uniquement)
│               └─ MapStatusOverlay  chargement / erreur avec « Réessayer » / tuiles manquantes
├── MapToolbar, MapStatusBar      zoom, nord, Djibouti-ville, vue d'ensemble, coordonnées
└── Header → ViewModeToggle       bascule 2D / 2.5D
```

- **Cycle de vie** : `MapView` est chargé via `next/dynamic` avec `ssr: false` (MapLibre a besoin de WebGL et de `window`). La carte est créée dans un `useEffect` sans dépendance changeante, donc jamais recréée par un changement d'état React. Un `ResizeObserver` ajuste le canvas quand les panneaux s'ouvrent ou se ferment.
- **Accès à la carte** : les composants lisent l'instance via `useMap()`. Les actions passent par `useMapNavigation()`, et la caméra (zoom, cap, inclinaison) est suivie par `useMapCamera()`, limité à une mise à jour par image.
- **Style déclaratif (phase 3)** : le style MapLibre complet est une fonction pure des réglages d'affichage (`MapDisplaySettings` : fond de carte, relief, exagération, bâtiments 3D) :
  ```
  useMapStyle ─► composeMapStyle(styleVectoriel, réglages)
                   ├─ lib/map/basemapLayers.ts   standard / satellite / hybride
                   ├─ lib/map/terrainLayers.ts   DEM, ombrage, terrain, ciel
                   └─ lib/map/buildingLayers.ts  emprises + extrusions (hauteurs OSM uniquement)
  MapView ─► map.setStyle(style, { diff: true })   seules les différences sont appliquées
  ```
  Le style vectoriel OpenFreeMap n'est téléchargé qu'une fois (`services/vectorStyleService.ts`). Les fournisseurs sont déclarés dans `config/mapSources.ts`, et leurs licences dans [sources-cartographiques.md](sources-cartographiques.md).
- **Couches administratives PostGIS (phase 4)** : `lib/map/geographyLayers.ts` ajoute une source GeoJSON par niveau (`/api/v1/{regions|districts|neighborhoods}/geojson?v={version}`), avec remplissage, contour et surlignage de la sélection. La version change après chaque création, modification, suppression ou import, et MapLibre recharge alors les données. Ces couches restent sous les étiquettes et survivent aux changements de fond de carte.
- **Satellite et hybride** : l'imagerie est toujours la couche du bas. Le mode satellite y superpose les étiquettes OpenStreetMap (lieux, quartiers, rues, points d'intérêt) ; le mode hybride ajoute les routes, les frontières et les pistes. Les étiquettes passent en texte clair avec un halo sombre pour rester lisibles sur l'image.
- **Géographie dans l'interface** : `GeographyProvider` (sélection, détails de l'entité sélectionnée, version des données, filtres, formulaire ouvert) ; `GeographyMapBridge` (clic sur un polygone : le niveau le plus précis l'emporte ; cadrage automatique) ; `GeographyExplorer` (liste, filtre, création, modification, import) ; `SelectionPanel` (fiche détaillée) ; `GeographySearch` (recherche dans l'en-tête).
- **Vue partageable** : la position de la caméra est conservée dans l'URL (`#map=zoom/lat/lng/cap/inclinaison`).
- **Configuration** : `config/map.ts` (vue initiale sur Djibouti-ville, emprise du pays, limites de zoom et d'inclinaison, exagération du relief, réglages par défaut).
- **Worker** : MapLibre 6 charge son worker depuis `public/vendor/` (`setWorkerUrl`), copié depuis `node_modules` avant `dev` et `build`.
- Chaque appel asynchrone est annulable (`AbortController`) et expose trois états : `loading`, `success` et `error`.

## Backend — `backend/app/Modules`

Chaque module regroupe `Models/`, `Services/`, `Http/Controllers/`, `Http/Requests/`, `Http/Resources/` et `Routes/api.php`. Les fichiers `Routes/api.php` des modules sont chargés automatiquement sous le préfixe `/api/v1` (voir `routes/api.php`).

| Module | Périmètre |
|---|---|
| `Geography` | Socle commun : niveaux (`GeoLevel`), statuts (`DataStatus`), modèle abstrait `AdministrativeArea`, validation PostGIS des géométries, service CRUD générique, export GeoJSON, recherche, couverture, import GeoJSON (API et `php artisan geography:import`) |
| `Regions` | CRUD des régions |
| `Districts` | CRUD des districts (rattachés à une région) |
| `Neighborhoods` | CRUD des quartiers (rattachés à un district) |
| `UrbanInfrastructure` | Équipements publics : CRUD, filtres (catégorie, texte, zone administrative, emprise), GeoJSON, couverture, import OpenStreetMap (`php artisan infrastructure:import-osm`) |
| `GeographicData` | Données géographiques complémentaires (à venir) |
| `MapLayers` | Couches cartographiques, activation, styles |
| `UrbanInfrastructure` | Routes, bâtiments, équipements publics |
| `Users` | Authentification (Sanctum), utilisateurs, rôles et permissions |
| `Administration` | Gestion et validation des données géographiques |

Les éléments transverses restent dans les dossiers standards de Laravel, par exemple `App\Services\SystemStatusService` et `App\Http\Controllers\Api\V1\StatusController`.

**Types spatiaux** : `geometry` (SRID 4326) pour les limites administratives et les calculs topologiques ; `geography` lorsque des distances ou des surfaces réelles en mètres sont nécessaires.

**Tests** : la suite PHPUnit tourne sur une base PostGIS dédiée, `djibouti_map_test` (voir `phpunit.xml`), et n'écrit jamais dans la base de développement. Les fixtures géométriques sont des carrés synthétiques (`tests/Concerns/GeometryFixtures.php`), jamais des limites réelles.

### API géographique (`/api/v1`)

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/regions`, `/districts`, `/neighborhoods` | Liste (filtres `q`, `data_status`, `region_id` / `district_id`) |
| POST | idem | Création (201) |
| GET | `/{niveau}/{id}` | Détail : géométrie GeoJSON, superficie (km²), emprise, parent, nombre d'enfants |
| PUT/PATCH | `/{niveau}/{id}` | Modification (`geometry` absente = inchangée, `null` = supprimée) |
| DELETE | `/{niveau}/{id}` | Suppression (204), ou **409** si des enfants y sont rattachés |
| GET | `/{niveau}/geojson` | FeatureCollection (`application/geo+json`) des entités ayant une géométrie |
| GET | `/geography/search?q=` | Recherche par nom ou code sur les trois niveaux |
| GET | `/geography/summary` | Couverture : total, entités avec géométrie, répartition par statut |
| GET | `/facilities` | Équipements paginés (`q`, `category[]`, `data_status`, `region_id` / `district_id` / `neighborhood_id`, `bbox=ouest,sud,est,nord`, `per_page` ≤ 500) |
| POST, PATCH, DELETE | `/facilities`, `/facilities/{id}` | CRUD (position : `longitude` / `latitude` en WGS 84, dans l'emprise de Djibouti) |
| GET | `/facilities/{id}` | Détail, avec les zones administratives qui le contiennent (calculées par PostGIS) |
| GET | `/facilities/geojson`, `/facilities/summary` | Points GeoJSON (filtre `category[]`) ; compteurs par catégorie et par statut |

Les écritures sont limitées à 30 par minute et par IP, les imports à 5 par minute, et l'ensemble de l'API à 300 requêtes par minute.

**Accès (phase 6)** : toutes les routes `GET` ci-dessus sont publiques. `POST`, `PUT/PATCH`, `DELETE` et l'import exigent une session (401 sinon) et la permission `manage-geography` (403 sinon) ; une donnée officielle, ou le statut « officielle », exige en plus `certify-data` (administrateur). Voir [securite.md](securite.md).

### Authentification et administration (`/api/v1`)

| Méthode | Route | Accès | Rôle |
|---|---|---|---|
| GET | `/sanctum/csrf-cookie` (hors `/api/v1`) | Public | Dépose le cookie `XSRF-TOKEN` |
| GET | `/auth/user` | Public | Utilisateur connecté et ses permissions, ou `null` |
| POST | `/auth/register`, `/auth/login` | Public, limité | Inscription (rôle Lecteur) ; connexion |
| POST | `/auth/logout` | Connecté | Déconnexion |
| PUT | `/profile`, `/profile/password` | Connecté | Nom et e-mail ; mot de passe (ferme les autres sessions) |
| GET, PATCH | `/admin/users`, `/admin/users/{id}` | Administrateur | Liste ; rôle et activation |
| GET | `/admin/audit-logs` | Administrateur | Journal (filtres `action`, `subject_type`, `subject_id`, `user_id`, `from`, `to`) |
| POST | `/geography/{niveau}/import` | Import GeoJSON (multipart : `file`, `source`, propriétés de nom, code et code parent) |

## Données géographiques

### Schéma PostGIS

`regions`, `districts` (`region_id`) et `neighborhoods` (`district_id`) partagent les colonnes `name`, `code` (unique), `description`, `geometry`, `data_status`, `source` et les horodatages.

- `geometry` : `geometry(MultiPolygon, 4326)`, **facultative**. Une entité sans limites est enregistrée et affichée « Données géographiques manquantes ». Les Polygon reçus sont convertis en MultiPolygon (`ST_Multi`).
- **Index spatial GIST** sur chaque géométrie.
- **Contraintes en base** : `ST_IsValid(geometry)`, SRID 4326 (imposé par le type de colonne), `data_status` dans la liste autorisée, clés étrangères `ON DELETE RESTRICT`.

### Équipements publics (`facilities`)

- `location` : `geometry(Point, 4326)`, obligatoire, avec un **index GIST**. Contraintes en base : catégorie et statut autorisés, point valide.
- **Le rattachement administratif n'est pas stocké** : il est calculé à la lecture avec `ST_Covers`. Un équipement suit donc automatiquement les limites dès qu'elles sont importées ou corrigées, sans clé étrangère qui deviendrait obsolète.
- `external_ref` (par exemple `osm:node/123`) rend les imports idempotents. `metadata` (JSON) conserve des informations de la source : gestionnaire, téléphone, horaires…
- `name` peut être vide : de nombreux équipements n'ont pas de nom dans OpenStreetMap, et l'application affiche alors « Sans nom dans la source » plutôt que d'en inventer un.
- **Import OSM** : correspondance explicite entre étiquettes OSM et catégories (`OsmTagMapper`) ; ce qui n'est pas reconnu est ignoré, jamais deviné. Les entités hors de Djibouti sont écartées. Seules les entités encore au statut « importée » sont mises à jour. La source et la date sont enregistrées, et l'attribution « © OpenStreetMap contributors » s'affiche sur la carte.

### Statuts des données

| Statut | Signification |
|---|---|
| `official` | Validée par rapport à une source officielle : **la source est obligatoire** |
| `imported` | Chargée depuis un fichier GeoJSON, pas encore validée |
| `pending` | Saisie ou modifiée manuellement, en attente de validation (statut par défaut) |

Un import **ne remplace jamais** une donnée `official`.

### Validation des géométries (avant enregistrement)

1. Objet GeoJSON de type `Polygon` ou `MultiPolygon` ;
2. Système de coordonnées WGS 84 (un `crs` différent est refusé) ;
3. Topologie valide selon PostGIS (`ST_IsValid`, raison renvoyée à l'utilisateur) ;
4. Géométrie non vide et située dans une **enveloppe large autour de Djibouti**. Il s'agit d'un contrôle de cohérence, pas d'une frontière : il détecte les coordonnées inversées ou exprimées dans un autre système.

### Règles

1. Aucune frontière n'est générée, approximée ou dessinée à la main : les géométries proviennent uniquement de fichiers GeoJSON de sources vérifiées.
2. Aucune donnée n'est pré-remplie : la base démarre vide.
3. L'import est **tout-ou-rien** : si une seule entité est invalide, rien n'est écrit, et les erreurs sont listées entité par entité.
4. Une suppression qui casserait la hiérarchie est refusée, par l'API (409) et par la base (RESTRICT).

## Infrastructure

En développement, le projet utilise le PostgreSQL installé localement (port 5432), avec l'extension PostGIS.

`infrastructure/docker/docker-compose.yml` reste disponible comme alternative et sert de base pour le déploiement : il démarre l'image `postgis/postgis:17-3.5` sur le port 5433, avec un volume persistant `postgis-data` et un healthcheck. Les images Docker du frontend et du backend seront ajoutées lors de la phase de déploiement.
