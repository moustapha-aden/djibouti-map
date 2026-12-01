# Djibouti Map

Plateforme cartographique interactive du territoire de Djibouti, avec une attention particulière portée à Djibouti-ville et à ses quartiers.

Le dépôt est un **monorepo** qui contient deux applications indépendantes :

| Dossier | Rôle | Stack |
|---|---|---|
| [`frontend/`](frontend/) | Interface cartographique | Next.js 16 (App Router), React 19, TypeScript strict, Tailwind CSS 4, MapLibre GL JS (phase 2) |
| [`backend/`](backend/) | API REST et données géographiques | Laravel 13, PHP 8.3, PostgreSQL 17 + PostGIS 3.5, Sanctum |
| [`infrastructure/docker/`](infrastructure/docker/) | Services locaux | Docker Compose (PostGIS) |
| [`documentation/`](documentation/) | Architecture et décisions | — |

## Prérequis

- PHP ≥ 8.3 avec l'extension `pdo_pgsql`, et Composer
- Node.js ≥ 20 et pnpm
- PostgreSQL installé localement **avec l'extension PostGIS**

## Démarrage local

### 1. Base de données PostgreSQL + PostGIS (locale)

1. Installer PostGIS pour ta version de PostgreSQL. Sous Windows : lancer *Application Stack Builder* (installé avec PostgreSQL), choisir le serveur, puis *Spatial Extensions → PostGIS*.
2. Créer la base : `CREATE DATABASE djibouti_map;`
3. Renseigner `DB_*` dans `backend/.env` (hôte `127.0.0.1`, port `5432`).

La migration `enable_postgis_extension` active ensuite PostGIS dans la base.

> **Option Docker** : `docker compose -f infrastructure/docker/docker-compose.yml up -d` démarre une base PostGIS prête à l'emploi sur le port **5433**. Il faut alors mettre `DB_PORT=5433` dans `backend/.env`.

### 2. Backend (Laravel)

```bash
cd backend
composer install
cp .env.example .env        # renseigner DB_PASSWORD
php artisan key:generate
php artisan migrate         # active aussi l'extension PostGIS
php artisan serve           # http://localhost:8000
```

Pour vérifier l'installation, appeler `GET http://localhost:8000/api/v1/status`. La réponse indique l'état de l'API, de la base de données et de PostGIS.

### 3. Frontend (Next.js)

```bash
cd frontend
pnpm install
cp .env.example .env.local  # NEXT_PUBLIC_API_URL, NEXT_PUBLIC_MAP_STYLE_URL
pnpm dev                    # http://localhost:3000
```

Le fond de carte par défaut est [OpenFreeMap](https://openfreemap.org) (style *Liberty*, données © OpenStreetMap), sans clé d'API. Il est configurable via `NEXT_PUBLIC_MAP_STYLE_URL`. L'imagerie satellite utilise Sentinel-2 cloudless (EOX, CC BY 4.0, 10 m), ou Esri World Imagery en haute résolution si `NEXT_PUBLIC_ARCGIS_API_KEY` est renseignée. Le détail des sources et de leur couverture est dans [documentation/sources-cartographiques.md](documentation/sources-cartographiques.md). Les scripts `dev` et `build` copient automatiquement le worker de MapLibre dans `public/vendor/` (voir `frontend/scripts/copy-maplibre-worker.mjs`).

## Tests et qualité

| Application | Commande |
|---|---|
| Backend | `php artisan test` · `vendor/bin/pint` |
| Frontend | `pnpm lint` · `npx tsc --noEmit` · `pnpm build` |

## Données géographiques

**Aucune frontière ni donnée urbaine n'est inventée.** Seules des données géographiques vérifiées sont intégrées. Lorsqu'un jeu de données est absent, vide ou invalide, l'interface l'affiche explicitement comme « Données manquantes ». Voir [documentation/architecture.md](documentation/architecture.md#données-géographiques).

## Feuille de route

1. ✅ Architecture et interface principale
2. ✅ Cartographie 2D : MapLibre, fond de carte, navigation, vue inclinée 2.5D
3. ✅ Cartographie 3D : styles standard / satellite / hybride, relief, bâtiments 3D, transition 2D ⇄ 3D
4. Géographie de Djibouti : régions, districts, quartiers (données vérifiées)
5. Infrastructures urbaines : routes, bâtiments, équipements
6. Administration : utilisateurs, données, couches
7. Finalisation : optimisation, sécurité, tests, déploiement
