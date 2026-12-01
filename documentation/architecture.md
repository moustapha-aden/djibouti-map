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
- **Futures couches PostGIS (phase 4)** : elles s'ajouteront comme un module supplémentaire dans `composeMapStyle` (source GeoJSON ou tuiles vectorielles servies par Laravel). Elles survivront ainsi automatiquement aux changements de fond de carte.
- **Vue partageable** : la position de la caméra est conservée dans l'URL (`#map=zoom/lat/lng/cap/inclinaison`).
- **Configuration** : `config/map.ts` (vue initiale sur Djibouti-ville, emprise du pays, limites de zoom et d'inclinaison, exagération du relief, réglages par défaut).
- **Worker** : MapLibre 6 charge son worker depuis `public/vendor/` (`setWorkerUrl`), copié depuis `node_modules` avant `dev` et `build`.
- Chaque appel asynchrone est annulable (`AbortController`) et expose trois états : `loading`, `success` et `error`.

## Backend — `backend/app/Modules`

Chaque module regroupe `Models/`, `Services/`, `Http/Controllers/`, `Http/Requests/`, `Http/Resources/` et `Routes/api.php`. Les fichiers `Routes/api.php` des modules sont chargés automatiquement sous le préfixe `/api/v1` (voir `routes/api.php`).

| Module | Périmètre |
|---|---|
| `Geography` | Régions, districts, quartiers, frontières |
| `GeographicData` | Géométries, coordonnées, import/export GeoJSON, requêtes spatiales PostGIS |
| `MapLayers` | Couches cartographiques, activation, styles |
| `UrbanInfrastructure` | Routes, bâtiments, équipements publics |
| `Users` | Authentification (Sanctum), utilisateurs, rôles et permissions |
| `Administration` | Gestion et validation des données géographiques |

Les éléments transverses restent dans les dossiers standards de Laravel, par exemple `App\Services\SystemStatusService` et `App\Http\Controllers\Api\V1\StatusController`.

**Types spatiaux** : `geometry` (SRID 4326) pour les limites administratives et les calculs topologiques ; `geography` lorsque des distances ou des surfaces réelles en mètres sont nécessaires.

**Tests** : la suite utilise SQLite en mémoire tant qu'il n'existe pas de table spatiale, et la migration PostGIS est ignorée hors PostgreSQL. Dès l'apparition des premières colonnes spatiales (phase 4), une base de test PostGIS dédiée sera nécessaire.

## Données géographiques

Fichiers attendus dans `frontend/public/geojson/` (sources transitoires, en attendant que l'API serve les géométries administrées) :

| Fichier | Contenu |
|---|---|
| `country.geojson` | Frontières nationales |
| `regions.geojson` | Régions |
| `districts.geojson` | Districts |
| `neighborhoods.geojson` | Quartiers de Djibouti-ville |

Règles :
1. Chaque fichier doit être une `FeatureCollection` issue d'une source vérifiée, documentée et dont la licence est compatible avec le projet.
2. Aucune frontière n'est générée, approximée ou dessinée à la main.
3. Un fichier absent ou vide est affiché comme **« Données manquantes »**. Un fichier mal formé est affiché comme **« Fichier invalide »**.

## Infrastructure

En développement, le projet utilise le PostgreSQL installé localement (port 5432), avec l'extension PostGIS.

`infrastructure/docker/docker-compose.yml` reste disponible comme alternative et sert de base pour le déploiement : il démarre l'image `postgis/postgis:17-3.5` sur le port 5433, avec un volume persistant `postgis-data` et un healthcheck. Les images Docker du frontend et du backend seront ajoutées lors de la phase de déploiement.
