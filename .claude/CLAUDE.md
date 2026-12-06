# Djibouti Map — instructions pour Claude

Plateforme cartographique du territoire de Djibouti (accent sur Djibouti-ville), développée par Hypercube.
Monorepo : `frontend/` (Next.js) + `backend/` (Laravel API) + PostgreSQL/PostGIS local.

> Lire ce fichier avant toute tâche. En cas de conflit entre la documentation (`README.md`,
> `documentation/*.md`) et le code, **le code fait foi** : la doc a du retard (voir « Écarts connus »).
> Des règles complémentaires existent dans `backend/CLAUDE.md` (Laravel Boost) et `frontend/AGENTS.md` (Next.js).

---

## 1. Règles absolues

1. **Ne jamais inventer de donnée géographique.** Aucune frontière, géométrie, hauteur de bâtiment, nom ou date n'est généré, approximé ou dessiné. Donnée absente → l'interface affiche « Données manquantes » / « Sans nom dans la source ». Seules des sources vérifiées (GeoJSON, OSM) sont importées.
2. **Pas de données fictives dans la base réelle `djibouti_map`.** Les seeders ne créent que l'admin et des noms vérifiés (`DjiboutiVilleSeeder`). Les tests et e2e utilisent `djibouti_map_test`. Après un test e2e, vérifier les comptages de la base réelle.
3. **Pas de commit ni de push sans accord explicite** de l'utilisateur. Messages de commit au format `feat: …` / `fix: …` (FR ou EN, comme l'historique).
4. **Base de dev = PostgreSQL local Windows** (PG 18, `127.0.0.1:5432`, base `djibouti_map`, PostGIS 3.7). Le Docker PostGIS (port 5433) n'est qu'une alternative. D'autres projets partagent ce serveur PG : ne jamais toucher aux binaires PG.
5. **Commandes destructrices interdites** sur une base qui ne finit pas par `_test`/`_e2e` (`migrate:fresh|refresh|reset|rollback`, `db:wipe`) : garde-fou `App\Support\DatabaseSafety`. Ne pas le contourner. Avant une migration sur la base réelle : `php artisan migrate --pretend`, accord de l'utilisateur, sauvegarde `pg_dump` dans `C:\Users\Moustapha\Documents\djibouti-map-backups\`.
6. **Serveurs de dev** : ne lancer `pnpm dev` (3000) / `php artisan serve` (8000) que pendant un test, puis les arrêter **par port** (`Get-NetTCPConnection -LocalPort 3000,8000 -State Listen` + `Stop-Process`, et tuer les parents `php.exe`/`node.exe` d'`artisan serve`/`next`). Vérifier que les ports sont libres **avant** un test. Ne jamais supposer qu'un serveur existant a été lancé par l'utilisateur.
7. **Esri / ArcGIS : offre gratuite uniquement.** La clé est dans `frontend/.env.local` (`NEXT_PUBLIC_ARCGIS_API_KEY`, expire le 2027-03-01). Ne jamais l'afficher, la committer, ni proposer d'activer la facturation. Ne jamais lire ni afficher les secrets de `backend/.env`.
8. **Aucune nouvelle dépendance** (composer, pnpm) et aucun nouveau dossier racine sans accord.
9. **La sécurité se fait côté API.** Masquer un bouton dans le frontend n'est qu'un confort : toute écriture doit être protégée par `auth:sanctum` + `can:<permission>` (+ throttle) côté Laravel.

## 2. Stack et versions

| Partie | Stack |
|---|---|
| Frontend | Next.js **16.4** (App Router, `cacheComponents`, Turbopack), React **19.3**, TypeScript strict, Tailwind CSS **4** (tokens `@theme` dans `globals.css`), MapLibre GL **6**, terra-draw, lucide-react, pnpm 10 |
| Backend | Laravel **13**, PHP 8.3, Sanctum 4 (SPA par cookie de session), PHPUnit 12, Pint, Laravel Boost |
| Base | PostgreSQL + PostGIS, SRID 4326 partout |

Next.js 16 diffère de ce que tu connais : consulter `frontend/node_modules/next/dist/docs/` avant d'utiliser une API Next.

## 3. Commandes

```bash
# Backend (depuis backend/)
php artisan test --compact [--filter=…|chemin]   # base djibouti_map_test uniquement
vendor/bin/pint --dirty --format agent           # obligatoire après modif PHP
php artisan route:list --path=api
php artisan config:clear                         # si les tests refusent la base

# Imports (données réelles, statut « importée »)
php artisan geography:import {region|district|neighborhood} fichier.geojson --source="…"
php artisan infrastructure:import-osm [--dry-run]
php artisan geography:import-osm-places [--dry-run]
php artisan addressing:import-osm-streets [--dry-run]
php artisan users:create-admin email --name="…"   # saisie masquée : vrai terminal
php artisan users:reset-password email           # nouveau mot de passe affiché une fois
# Les imports OSM acceptent --input=fichier pour rejouer un instantané Overpass enregistré
php artisan db:seed --class=DjiboutiVilleSeeder

# Frontend (depuis frontend/)
pnpm lint
npx tsc --noEmit
pnpm build          # copie aussi le worker MapLibre dans public/vendor/
```

Vérification rapide de l'API : `GET http://localhost:8000/api/v1/status` (API, base, PostGIS).

## 4. Architecture backend (`backend/app/Modules/*`)

Architecture modulaire. Chaque module : `Models/`, `Services/`, `Http/{Controllers,Requests,Resources}/`, `Routes/api.php`, éventuellement `Enums/`, `Console/`, `Support/`.
Les `Routes/api.php` des modules sont chargés automatiquement sous `/api/v1` (`routes/api.php`, glob). Les commandes console sont enregistrées dans `bootstrap/app.php` (`withCommands`).

| Module | Rôle |
|---|---|
| `Geography` | Socle : `GeoLevel` (region → district → neighborhood), `DataStatus`, modèle abstrait `AdministrativeArea`, validation géométrique (`GeometryValidator`, `ValidGeometry`), `GeometryWriter`, export/import GeoJSON, recherche, résumé, `OverpassClient` |
| `Regions`, `Districts`, `Neighborhoods` | CRUD par niveau (`District` est affiché « Commune » dans l'UI). `Neighborhoods` contient l'import OSM des lieux |
| `UrbanInfrastructure` | Équipements publics (`facilities`, Point) : CRUD, filtres, GeoJSON, import OSM (`OsmTagMapper`, `OsmDuplicateDetector`) |
| `Addressing` | Rues (`streets`, LineString, statut proposed/validated) et adresses (`addresses`, Point, photo, `client_uuid` pour la synchro hors ligne, statut proposed/validated/rejected) ; import OSM des rues |
| `Users` | Auth Sanctum, `UserRole`, `Permission`, `DataAccess`, middleware `EnsurePasswordChanged`, commandes admin |
| `Administration` | Gestion des comptes (`/admin/users`), journal d'activité (`AuditLogger`, `RecordJournal`) |
| `GeographicData`, `MapLayers` | Vides (`.gitkeep`), réservés |

Transverse : `App\Services\SystemStatusService`, `App\Http\Controllers\Api\V1\StatusController`, `App\Support\DatabaseSafety`, `AppServiceProvider` (rate limiters, Gates, journalisation des commandes d'import).

### Conventions backend
- Contrôleur fin → Service → Modèle. Validation dans des FormRequest, sortie par API Resources.
- **Toute écriture se fait dans `DB::transaction()` avec son entrée de journal** (`RecordJournal::created/updated/deleted`). Le journal `audit_logs` est en ajout seul (trigger PG) ; jamais de mot de passe ni de géométrie copiée (seulement « ajoutée/modifiée/supprimée »).
- Routes : lecture `GET` publique ; écritures avec `->middlewareFor([...], ['auth:sanctum', 'can:…', 'throttle:…'])`.
- Rate limiters : `api` 300/min, `geography-writes` 30/min, `geography-imports` 5/min, `address-sync` 120/min/utilisateur, `auth` 10/min/IP + 5/min/compte.
- Commandes console : attributs PHP `#[Signature('…')]` / `#[Description('…')]` (style Laravel 13), descriptions en français.
- Nouvelle commande d'import qui écrit → l'ajouter à `JOURNALED_COMMANDS` dans `AppServiceProvider` et prévoir `--dry-run`.
- Messages d'erreur destinés à l'utilisateur **en français** ; code, noms et PHPDoc **en anglais**.
- Style PHP (Boost) : accolades toujours, promotion de propriétés au constructeur, types de retour explicites, PHPDoc avec array shapes, clés d'enum en TitleCase.
- Créer les fichiers avec `php artisan make:… --no-interaction`, puis les déplacer dans le module.

### Spatial
- `geometry(MultiPolygon, 4326)` facultative pour les zones (Polygon converti via `ST_Multi`), `geometry(Point, 4326)` pour équipements/adresses, LineString pour les rues. Index GIST, contraintes `ST_IsValid`.
- Zones : colonne `label_point` (point d'étiquette).
- Le rattachement administratif d'un équipement **n'est pas stocké** : calculé à la lecture par `ST_Covers`.
- Validation : Polygon/MultiPolygon, WGS 84 uniquement, `ST_IsValid`, non vide, dans une enveloppe large autour de Djibouti (contrôle de cohérence, pas une frontière).
- Imports : tout-ou-rien, idempotents (`code` ou `external_ref` du type `osm:node/123`), ne remplacent **jamais** une donnée `official` ni une saisie manuelle ; seules les entités encore `imported` sont mises à jour.
- Suppression d'un parent ayant des enfants → 409 (et `ON DELETE RESTRICT` en base).

## 5. Rôles et permissions (source : `app/Modules/Users/Enums/UserRole.php`)

| Rôle | Permissions |
|---|---|
| `admin` (Administrateur) | toutes |
| `manager` (Gestionnaire géographique) | `manage-geography`, `collect-addresses`, `validate-addresses` |
| `agent` (Agent de terrain) | `collect-addresses` |
| `viewer` (Lecteur) | aucune |

Autres permissions : `certify-data` (statut « officielle » des zones, « validée » des rues, modifier une donnée officielle), `manage-users`, `view-audit-logs`.
- Gate spéciale `modify-record` ; règles des données officielles dans `Users/Support/DataAccess.php`, des adresses/rues dans `Addressing/Support/AddressingAccess.php`.
- **Pas d'inscription publique** : les comptes sont créés par un admin (`POST /admin/users`) avec un mot de passe à changer à la première connexion (`must_change_password`). Pas de bouton de connexion sur la carte publique : le personnel se connecte via `/login`.
- `UserResource` expose `permissions` en **snake_case** (`manage_geography`, `collect_addresses`…) : c'est ce que lit le frontend.
- Compte désactivé = aucune permission. Un admin ne peut ni se rétrograder ni se désactiver.

## 6. Architecture frontend (`frontend/src`)

- **Une seule page carte** (`app/page.tsx` → `AppShell`). Les sections (navigation latérale) sont des **panneaux, pas des routes**, pour ne jamais recréer la carte MapLibre. Autres routes : `/login`, `/terrain` (saisie terrain mobile, hors ligne, service worker `public/sw.js`, brouillons IndexedDB dans `lib/offline/surveyStore.ts`).
- Visiteur non connecté : pas de navigation, seulement `PublicFilterPanel`. Sections du personnel filtrées par permission (`config/navigation.ts`, `RequirePermission`).
- Dossiers : `components/<domaine>/` (map, geography, infrastructure, addressing, admin, auth, layout, dashboard, public, terrain, ui), `hooks/`, `services/` (un fichier par domaine API), `config/`, `types/`, `lib/` (dont `lib/map/*Layers.ts`).
- **HTTP** : toujours passer par `lib/http.ts` (`fetchJson`, `sendJson`) : il gère le cookie de session, le jeton CSRF (`X-XSRF-TOKEN`, nouvel essai sur 419), l'événement de session perdue sur 401 et les erreurs Laravel (`HttpError.fieldErrors`). Cookies et CSRF ne partent **qu'à l'API**, jamais aux tiers.
- URL de l'API : `API_BASE_URL` (`config/app.ts`) ; services en `${API_BASE_URL}/v1/...`, réponses `{ data: … }`.
- Chargements asynchrones : `useAsync(loader, refreshKey)` avec `AbortSignal`, états `loading | success | error` (`types/async.ts`).
- **Carte** : `MapProvider` → `MapViewport` → `MapView` (chargé via `next/dynamic`, `ssr: false`, créé une seule fois). Accès par `useMap()`, `useMapNavigation()`, `useMapCamera()`. Le style est une fonction pure : `useMapStyle` → `composeMapStyle(vectorStyle, settings)` → `map.setStyle(style, { diff: true })`. Les couches métier (`geographyLayers`, `infrastructureLayers`, `addressingLayers`…) utilisent des sources GeoJSON `…/geojson?v={version}` : incrémenter la version après chaque écriture pour recharger.
- Fournisseurs et licences : `config/mapSources.ts`, `config/basemaps.ts` + `documentation/sources-cartographiques.md`. Toujours afficher les attributions. Bâtiments 3D : extruder seulement si une hauteur OSM réelle existe (`render_height ≠ 5`).
- Vue partageable : `#map=zoom/lat/lng/cap/inclinaison` (`lib/map/viewHash.ts`).
- UI : composants de `components/ui/` (Button, IconButton, FormField, Switch, PanelHeader, StatusBadge…), `cn()` de `lib/cn.ts`, couleurs via les tokens Tailwind (`bg-surface`, `text-muted`, `border-border`, `bg-accent`, `text-danger`…), thème sombre par défaut et thème clair via `data-theme`. Icônes lucide-react. Alias `@/*` → `src/*`.
- Textes d'interface **en français** ; identifiants et commentaires en anglais.
- `frontend/AGENTS.md` est régénéré par `next dev` : ne pas le supprimer.

## 7. Vérifications avant de rendre une tâche

- PHP modifié → `vendor/bin/pint --dirty --format agent` + tests ciblés `php artisan test --compact --filter=…`. Nouvelle fonctionnalité → test Feature (fixtures géométriques synthétiques de `tests/Concerns/GeometryFixtures.php`, jamais de vraies limites ; `ActsAsAdministrator` pour l'auth).
- TS/TSX modifié → `pnpm lint` et `npx tsc --noEmit` (et `pnpm build` si config/route touchée).
- Nouvelle route d'écriture → vérifier 401 sans session, 403 sans permission, journalisation.
- Arrêter tout serveur lancé pour le test.

## 8. Écarts connus entre la doc et le code (au 2026-12-06)

- `README.md` et `documentation/securite.md` parlent d'une **inscription publique** (`/auth/register`) : elle a été **supprimée**, les comptes sont créés par l'admin.
- Le rôle `agent` et le module `Addressing` (rues, adresses, `/terrain`) ne sont pas décrits dans la documentation.
- `documentation/architecture.md` liste `UrbanInfrastructure` deux fois et mentionne `useDatasetAvailability`/`public/geojson/` qui n'existent plus.
- Ne mettre à jour la documentation que si l'utilisateur le demande.

## 9. Données réelles déjà en base

- 6 régions (Natural Earth via geoBoundaries) et 11 districts (FEWS NET/OCHA via geoBoundaries, à vérifier), au statut « importée ».
- Communes Ras-Dika, Boulaos, Balbala (Décret n°2025-036/PR/MVUH) et quartiers de Djibouti-ville (noms seuls, sans limites, statut « en attente »).
- Équipements publics importés depuis OSM (ODbL).
- Imagerie Esri sur Djibouti-ville : prise de vue du 05/02/2024 (Vantor, 0,46 m).
