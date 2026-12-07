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
8 rôles. Le 06/12/2026, `manager` et `viewer` ont été **supprimés** : ils sont fusionnés dans `cartographer` et `pilot`, et les comptes ont été convertis par migration. Ne pas les recréer.

| Rôle | Permissions |
|---|---|
| `admin` (Administrateur) | toutes sauf `contest-judge` et `contest-participate` |
| `cartographer` (Cartographe, ex-gestionnaire géographique) | `manage-geography`, `collect-addresses`, `validate-addresses`, `contest-map` |
| `agent` (Agent de terrain) | `collect-addresses` |
| `pilot` (Pilote, ex-lecteur, rôle par défaut) | `contest-monitor` (lecture seule) |
| `participant` (concours, connexion SMS, sans e-mail ni mot de passe) | `contest-participate` |
| `referent` / `moderator` / `juror` (concours, e-mail) | `contest-refer` / `contest-moderate` / `contest-judge` |

L'administrateur a toutes les permissions **sauf `contest-judge`** (seuls les jurés notent) **et `contest-participate`** (seuls les comptes participants, connectés par SMS, concourent ; corrigé le 07/12/2026).

Autres permissions : `certify-data` (statut « officielle » des zones, « validée » des rues, modifier une donnée officielle), `manage-users`, `view-audit-logs`.
- Gate spéciale `modify-record` ; règles des données officielles dans `Users/Support/DataAccess.php`, des adresses/rues dans `Addressing/Support/AddressingAccess.php`.
- **Pas d'inscription publique** : les comptes sont créés par un admin (`POST /admin/users`) avec un mot de passe à changer à la première connexion (`must_change_password`). Pas de bouton de connexion sur la carte publique : le personnel se connecte via `/login`.
- `users.email` et `users.password` sont nullables (participants) ; `users.phone` est en E.164 (`+25377123456`) ; contrainte : e-mail ou téléphone obligatoire. Un administrateur ne peut ni créer un participant ni changer le rôle d'un participant (`UserRole::staffRoles()`).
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

## 7. Concours « Ma ville, mon patrimoine »

Plan validé le 06/12/2026, avec les propositions par défaut des questions Q1 à Q20 : [documentation/concours-patrimoine-plan.md](../documentation/concours-patrimoine-plan.md). Livraison par lots, de 0 à 8. Échéance : 27 juin 2027.
- Backend : modules `ContestCore` (paramètres, SMS, puis participants et équipes), `ContestTerritory`, `ContestSubmissions`, `ContestJudging`. Routes `/api/v1/contest/...`. Tables préfixées `contest_`.
- Frontend : espace public `/concours` (`app/concours/`, `components/contest/`, `config/contest.ts`). Les écrans cartographiques du personnel sont des **panneaux de la carte principale** (`components/contest/staff/`) : « Concours : communes et zones » (`contest-territory`, `contest_map`) et « Concours : villes et écoles » (`contest_administer`). Les couches communes/zones sont ajoutées avec le préfixe `dm-contest` (`hooks/useContestTerritoryLayers.ts`) et récupérées avec le cookie de session, car les communes fermées et les zones exclues sont réservées au personnel. Charte propre (tokens `heritage-*` dans `globals.css`, fond clair quel que soit le thème). Visuels dans `public/img/`.
- **SMS** : interface `SmsSender`, pilote choisi par `CONTEST_SMS_DRIVER` (`simulated` | `log` | `disabled`, le vrai fournisseur est à venir). En `simulated`, l'API renvoie `simulated_sms {to, code}` et `SimulatedSmsBanner` affiche le code en haut de l'écran. `SmsDriver::fromConfig()` **refuse le démarrage** avec `simulated`/`log` en production : ne jamais affaiblir ce garde-fou.
- Participants (lot 2) : connexion par code SMS (`/contest/auth/otp` puis `/auth/verify`, codes hachés HMAC, 5 min, 5 essais), inscription (`/contest/registration`, villes ouvertes seulement), autorisation parentale des mineurs (code SMS au parent, ou validation par le référent de l'établissement `users.school_id` / l'admin), équipes (code d'invitation, une seule équipe), réservation (`PUT /contest/reservation`, verrou `FOR UPDATE`, un groupe = une place). Pages : `/concours/login`, `/concours/inscription`, `/concours/participant` (+ `/commune`, `/photo`, `/envois`). Groupes de routes : `(site)` avec l'en-tête, `(forms)` sur la photo plein écran.
- Photos (lot 3, module `ContestSubmissions`) : `POST /contest/submissions` (multipart, `client_uuid` idempotent : renvoi = 200), `GET /contest/submissions`, `POST …/{id}/correction` (seulement si `correction_requested`, nouvelle photo = nouvelle révision), `GET …/{id}/photo[?size=thumb]` (disque privé `local`, auteur seulement), `GET /contest/me/territory`. Le serveur recalcule tout (distance PostGIS en mètres aux limites de la commune, zones exclues, tolérance GPS, plafond) : un échec est enregistré « Refusée » avec sa raison, **sans conserver la photo**. Q2 : après une photo comptée, le groupe ne peut plus changer ni annuler sa réservation, ni créer/rejoindre une équipe. Frontend : `/concours/participant/photo` (caméra dans la page, pas de galerie, GPS 15 s, contrôle local `lib/contest/geo.ts`, JPEG 1600 px sans EXIF) et `/participant/envois` ; file d'attente hors ligne chiffrée AES-GCM (`lib/offline/contestQueue.ts`, clé non extractable), synchro `lib/contest/submissionSync.ts` ; `sw.js` enregistré aussi sur la portée `/concours/participant`.
- Modération (lot 4, `ContestSubmissions`) : `GET /contest/moderation/submissions` (file, statut/ville/commune, plus anciennes d'abord, `meta.counts`), `GET …/{id}` (contrôles PostGIS : distance, précision < 25 m, zone exclue, doublons < 30 m et 15 min ; géométries pour la carte ; historique), `POST …/{id}/decision` (`revision` regardée obligatoire : 409 si corrigée entre-temps ou déjà décidée ; unique `(submission_id, revision)` dans `contest_moderation_decisions`), `GET …/{id}/photo`, `GET /contest/moderation/reasons`. Motifs dans `ModerationReason` (correction ou rejet, `needsNewPhoto` pour Q6, « Autre » exige un message). Anonymat : `ModerationSubmissionResource` (pseudonyme + mineur seulement), test dédié. Le participant voit motif et message (`SubmissionResource.moderation`). Frontend : panneau « Concours : modération » (`contest-moderation`, colonne large `SectionAside wide`), couche carte `dm-contest-moderation` (commune + point).
- Jury (lot 5, module `ContestJudging`) : `GET /contest/judging/photos` (`filter=all|to_score|scored`, `city_id`, `meta` = avancement du juré), `GET …/{id}`, `GET …/{id}/photo`, `PUT …/{id}/score` (3 notes entières 0–10 : `photo_quality`, `heritage_interest`, `story_quality` ; `total` colonne générée ; 409 si `judging_open` est faux ; journal `scored`/`score_changed` avec le total seul). Photos validées seulement, `JuryPhotoResource` **sans rien sur l'auteur** (ni pseudonyme). Un juré ne voit que ses notes. Administrateur : `GET /contest/judging/progress`, `PUT /contest/judging/state {open}` ; Q10 : la clôture est refusée (422 sur `judging_open`, aussi via `PATCH /contest/settings`) tant qu'une photo validée a moins de `min_scores_per_photo` notes. Frontend : panneaux « Concours : jury » (`contest-jury`, large, couche `dm-contest-jury`) et « Concours : notation et classement » (`contest-judging`, onglets Notation / Classement).
- Classement et administration (lot 6) : `GET /contest/judging/ranking[/export]` (`RankingCalculator` pur : note d'une photo = moyenne des totaux des jurés, groupe = meilleure photo puis deuxième, ex aequo 1, 1, 3, groupes sans note en dernier sans rang). Photothèque `GET /contest/admin/submissions[/export]` (`AdminSubmissionResource` **avec l'auteur**, réservée à `contest-administer`, `meta.counts`), `POST …/{id}/withdraw {reason}` (depuis à modérer / à corriger / validée) et `…/reinstate` (revient au statut de la dernière décision si elle porte sur la révision courante, sinon « à modérer »). Participants et équipes : `GET /contest/admin/participants|teams`, `PATCH /admin/participants/{id} {is_active}` (suspension = sessions fermées), `DELETE /admin/participants/{id}` (409 s'il a envoyé des photos), `DELETE /admin/teams/{team}/members/{participant}`, `POST /admin/teams/{team}/dissolve` (photos gardées, Q4). Exports CSV : `ContestCore/Support/CsvExport` (BOM, `;`, garde contre l'injection de formules), limiteurs `contest-admin` 60/min et `contest-exports` 10/min ; frontend `downloadFile()` de `lib/http.ts`. Panneaux « Concours : photothèque » (`contest-library`, large), « participants et équipes » (`contest-participants`), « paramètres » (`contest-settings`).
- Pilotage (lot 7) : `GET /contest/dashboard[?city_id=]` (`contest-monitor` : pilote et administrateur ; Q20 = tout le pays, filtre par ville). `ContestDashboardService` ne renvoie que des agrégats, **jamais de nom** (test dédié) : inscrits, mineurs, autorisations en attente, équipes, places réservées/offertes, communes ouvertes et couvertes (≥ 1 photo validée), photos par statut, avancement de la notation, inscriptions sur 30 jours, tableaux par ville, commune et établissement. Panneau « Concours : tableau de bord » (`contest-dashboard`, large).
- Les noms de routes portent le préfixe `api.v1.` (`routeIs('api.v1.contest…')`, `route('api.v1.contest…')`).
- **Images du concours** : toutes déclarées dans `frontend/src/config/contestPhotos.ts` (HERO_SLIDES, LOGIN_BG, CITY_PHOTOS, GALLERY, FLAG, `cityBanner()`), jamais de chemin en dur dans un écran (seule exception : le bandeau final dans `globals.css`). Toujours un dégradé sombre sous un texte posé sur une photo ; photos décoratives `alt=""` + `aria-hidden`, informatives avec un alt descriptif ; WebP pour les grands fonds ; `loading="lazy"` sous la ligne de flottaison ; respecter `prefers-reduced-motion` ; pas de flou derrière les formulaires ni d'animation sur la photo de connexion (choix de l'équipe) ; auteur et licence de toute photo externe dans `credit` (affichés dans « Crédits photos »).
- Paramètres réglables : `ContestSettingKey` (valeurs par défaut dans le code, valeurs modifiées dans `contest_settings`), `GET /contest/config` (public), `GET|PATCH /contest/settings` (administrateur, journalisé).
- Anonymat : le modérateur voit seulement le pseudonyme et l'indication « mineur », le juré ne voit rien sur l'auteur. Cet anonymat est imposé par des API Resources dédiées et vérifié par des tests.
- **Territoire = communes + quartiers de la carte** (06/12/2026, à la demande de l'utilisateur : les secteurs dessinés et leur historique ont été supprimés). `contest_communes` (module `ContestTerritory`) = un district d'une ville du concours + `capacity` et `is_open` ; le contour est la géométrie du district, jamais copiée. `GET /contest/communes[/geojson]` (ouvertes pour le public, toutes pour le personnel), `PATCH /contest/communes/{district}` (`contest-map`, crée la ligne au premier changement ; refuse l'ouverture d'un district sans limites et une capacité inférieure aux réservations). Réservation par commune (`commune_id`, `GET /contest/reservation/communes`). Chaque photo porte `commune_id` et `neighborhood_id` (quartier choisi dans la liste de la commune, obligatoire s'il y en a, non contrôlé par GPS car 1 seul quartier sur 61 a des limites). Les zones exclues restent dessinées à la main (zones de travail, pas des limites : la règle n°1 ne s'y applique pas).

## 8. Vérifications avant de rendre une tâche

- PHP modifié → `vendor/bin/pint --dirty --format agent` + tests ciblés `php artisan test --compact --filter=…`. Nouvelle fonctionnalité → test Feature (fixtures géométriques synthétiques de `tests/Concerns/GeometryFixtures.php`, jamais de vraies limites ; `ActsAsAdministrator` pour l'auth).
- TS/TSX modifié → `pnpm lint` et `npx tsc --noEmit` (et `pnpm build` si config/route touchée).
- Nouvelle route d'écriture → vérifier 401 sans session, 403 sans permission, journalisation.
- Arrêter tout serveur lancé pour le test.

## 9. Écarts connus entre la doc et le code (au 2026-12-06)

- `README.md` et `documentation/securite.md` parlent d'une **inscription publique** (`/auth/register`) : elle a été **supprimée**, les comptes sont créés par l'admin.
- Le rôle `agent` et le module `Addressing` (rues, adresses, `/terrain`) ne sont pas décrits dans la documentation.
- `documentation/architecture.md` liste `UrbanInfrastructure` deux fois et mentionne `useDatasetAvailability`/`public/geojson/` qui n'existent plus.
- Ne mettre à jour la documentation que si l'utilisateur le demande.

## 10. Données réelles déjà en base

- 6 régions (Natural Earth via geoBoundaries) et 11 districts (FEWS NET/OCHA via geoBoundaries, à vérifier), au statut « importée ».
- Communes Ras-Dika, Boulaos, Balbala (Décret n°2025-036/PR/MVUH) et quartiers de Djibouti-ville (noms seuls, sans limites, statut « en attente »).
- Équipements publics importés depuis OSM (ODbL).
- Concours (06/12/2026, `ContestReferenceSeeder` depuis `seed/` à la racine, dossier aujourd'hui absent : reference.json, zones.geojson) : 6 villes ouvertes, 8 établissements de Djibouti-ville et 4 zones exclues. Communes du concours créées par la migration `replace_contest_sectors_with_communes` à partir des anciens secteurs (places = somme des secteurs publiés). Arta n'a aucun district sur la carte : pas de commune pour elle.
- Imagerie Esri sur Djibouti-ville : prise de vue du 05/02/2024 (Vantor, 0,46 m).
