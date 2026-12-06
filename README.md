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

Les limites administratives s'importent depuis un fichier GeoJSON vérifié (FeatureCollection en WGS 84) :

```bash
php artisan geography:import region chemin/regions.geojson --source="Organisme, jeu de données, date" \
  --name-property=name --code-property=code
php artisan geography:import district chemin/districts.geojson --source="…" --parent-code-property=region_code
```

L'import est tout-ou-rien, applique le statut « importée » et ne remplace jamais une donnée officielle. Il est aussi disponible depuis l'interface (bouton « Importer »).

Les équipements publics (écoles, santé, administrations, sécurité, culte, transport, eau et énergie, sport et culture) s'importent depuis OpenStreetMap :

```bash
php artisan infrastructure:import-osm --dry-run   # simulation : rapport par catégorie, aucune écriture
php artisan infrastructure:import-osm             # import (statut « importée », licence ODbL)
```

L'import est idempotent (correspondance par identifiant OSM) et ne remplace jamais une donnée officielle ni une saisie manuelle. Sous Windows, PHP doit disposer d'un bundle de certificats racine pour les appels HTTPS : renseigner `curl.cainfo` et `openssl.cafile` dans `php.ini`, avec par exemple le fichier `cacert.pem` publié par curl.se.

Pour vérifier l'installation, appeler `GET http://localhost:8000/api/v1/status`. La réponse indique l'état de l'API, de la base de données et de PostGIS.

### 3. Frontend (Next.js)

```bash
cd frontend
pnpm install
cp .env.example .env.local  # NEXT_PUBLIC_API_URL, NEXT_PUBLIC_MAP_STYLE_URL
pnpm dev                    # http://localhost:3000
```

Le fond de carte par défaut est [OpenFreeMap](https://openfreemap.org) (style *Liberty*, données © OpenStreetMap), sans clé d'API. Il est configurable via `NEXT_PUBLIC_MAP_STYLE_URL`. L'imagerie satellite utilise Esri World Imagery (0,3–0,5 m sur Djibouti) si `NEXT_PUBLIC_ARCGIS_API_KEY` est renseignée dans `frontend/.env.local` (compte gratuit ArcGIS Location Platform : 2 millions de tuiles par mois, sans facturation tant qu'aucun moyen de paiement n'est ajouté). Sinon, elle utilise Sentinel-2 cloudless (EOX, CC BY 4.0, 10 m). Les deux sources restent sélectionnables dans le menu « Style de carte ». Le détail des sources et de leur couverture est dans [documentation/sources-cartographiques.md](documentation/sources-cartographiques.md). Les scripts `dev` et `build` copient automatiquement le worker de MapLibre dans `public/vendor/` (voir `frontend/scripts/copy-maplibre-worker.mjs`).

## Sécurité des données

- **Tests isolés** : PHPUnit utilise exclusivement `djibouti_map_test`. Un garde-fou (`tests/TestCase.php`) arrête la suite avant toute écriture si la base courante ne se termine pas par `_test`, par exemple si la configuration est mise en cache. En cas de doute, lancer `php artisan config:clear`.
- **Commandes destructrices** : `migrate:fresh`, `migrate:refresh`, `migrate:reset`, `migrate:rollback` et `db:wipe` sont **refusées** sur toute base qui ne se termine pas par `_test` ou `_e2e`. Pour les autoriser ponctuellement et volontairement : `DB_ALLOW_DESTRUCTIVE_COMMANDS=true`.
- **Limitation de débit** de l'API, par adresse IP : 300 requêtes par minute, 30 écritures par minute, 5 imports par minute ; connexion et inscription : 10 par minute et par IP, 5 par minute et par adresse e-mail.
- **Authentification et rôles** (phase 6) : la consultation reste publique ; toute écriture exige un compte autorisé, vérifié par l'API. Détails dans [documentation/securite.md](documentation/securite.md).
- **Production** : `APP_DEBUG=false`, HTTPS avec `SESSION_SECURE_COOKIE=true`, et un utilisateur PostgreSQL dédié plutôt que `postgres`.

### Comptes et rôles

| Rôle | Droits |
|---|---|
| Lecteur (inscription publique) | Consultation |
| Gestionnaire géographique | Créer, modifier, importer et supprimer les régions, districts, quartiers et équipements, sauf les données **officielles** |
| Administrateur | Tout, plus : statut « officielle », gestion des utilisateurs, journal d'activité |

Premier administrateur (le mot de passe est saisi de façon masquée, jamais dans la ligne de commande) :

```bash
cd backend
php artisan migrate                                   # crée les colonnes de rôle et le journal d'activité
php artisan users:create-admin vous@exemple.dj --name="Votre nom"
```

La commande peut aussi promouvoir un compte déjà inscrit depuis l'application (confirmation demandée). Sous Windows, la lancer dans un vrai terminal : la saisie masquée lit la console.

## Tests et qualité

| Application | Commande |
|---|---|
| Backend | `php artisan test` (base PostGIS dédiée `djibouti_map_test`, à créer avec l'extension `postgis`) · `vendor/bin/pint` |
| Frontend | `pnpm lint` · `npx tsc --noEmit` · `pnpm build` |

## Données géographiques

**Aucune frontière ni donnée urbaine n'est inventée.** Seules des données géographiques vérifiées sont intégrées. Lorsqu'un jeu de données est absent, vide ou invalide, l'interface l'affiche explicitement comme « Données manquantes ». Voir [documentation/architecture.md](documentation/architecture.md#données-géographiques).

## Feuille de route

1. ✅ Architecture et interface principale
2. ✅ Cartographie 2D : MapLibre, fond de carte, navigation, vue inclinée 2.5D
3. ✅ Cartographie 3D : styles standard / satellite / hybride, relief, bâtiments 3D, transition 2D ⇄ 3D
4. ✅ Géographie administrative : CRUD des régions, districts et quartiers (PostGIS), import GeoJSON, recherche, affichage et sélection sur la carte. La base démarre vide : aucune limite n'est inventée.
5. ✅ Infrastructures urbaines : équipements publics (PostGIS, CRUD, import OpenStreetMap, carte, filtres par catégorie, recherche). Routes et bâtiments restent fournis par le fond OpenStreetMap.
6. 🚧 Sécurité et administration : authentification Sanctum (cookie de session), inscription, profil, rôles et permissions, protection des routes API et de l'interface, journal d'activité. Implémenté et testé en environnement isolé ; migrations à appliquer sur la base réelle après validation.
7. Finalisation : optimisation, sécurité, tests, déploiement
