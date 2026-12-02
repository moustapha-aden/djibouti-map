# Sécurité, comptes et journal d'activité (phase 6)

## Principe

- **Consultation publique** : la carte, les régions, districts, quartiers et équipements se consultent sans compte.
- **Écriture protégée par l'API** : chaque création, modification, suppression ou import est vérifié par Laravel (session + rôle). Masquer un bouton dans l'interface n'est qu'un confort : une requête envoyée directement à l'API est refusée de la même façon.

## Rôles et permissions

| Permission (backend) | Lecteur | Gestionnaire géographique | Administrateur |
|---|---|---|---|
| `manage-geography` : créer, modifier, importer, supprimer | – | ✅ (sauf données officielles) | ✅ |
| `certify-data` : statut « officielle », modifier ou supprimer une donnée officielle | – | – | ✅ |
| `manage-users` : rôles et activation des comptes | – | – | ✅ |
| `view-audit-logs` : journal d'activité | – | – | ✅ |

- Source unique : `app/Modules/Users/Enums/UserRole.php` (rôles → permissions), `Gate` dans `AppServiceProvider`, règle des données officielles dans `app/Modules/Users/Support/DataAccess.php`.
- Un compte **désactivé** perd toutes ses permissions et ne peut plus se connecter.
- L'inscription publique crée toujours un **Lecteur** : le rôle n'est jamais lu dans la requête (`role` et `is_active` ne sont pas assignables en masse).
- Un administrateur ne peut ni retirer son propre rôle ni désactiver son propre compte : il reste toujours au moins l'administrateur qui agit.

| Situation | Réponse de l'API |
|---|---|
| Écriture sans session | **401** « Connectez-vous pour effectuer cette action. » |
| Rôle insuffisant | **403** « Votre compte ne permet pas cette action. » / « Votre rôle ne permet pas de modifier les données géographiques. » |
| Gestionnaire sur une donnée officielle | **403** « Seul un administrateur peut modifier ou supprimer une donnée officielle. » |
| Gestionnaire demandant le statut officiel | **403** « Seul un administrateur peut attribuer le statut « officielle ». » |
| Jeton CSRF absent ou expiré | **419** (le frontend renouvelle le jeton et réessaie une fois) |

## Sessions et cookies (Laravel Sanctum, mode SPA)

- Le frontend appelle `GET /sanctum/csrf-cookie`, puis envoie l'en-tête `X-XSRF-TOKEN` avec chaque écriture.
- La session est un cookie **HttpOnly** (illisible par JavaScript), `SameSite=Lax`, stocké en base (`sessions`). **Aucun jeton n'est conservé dans le navigateur** (ni `localStorage`, ni mémoire).
- Les cookies et le jeton CSRF ne sont envoyés **qu'à l'API** (`frontend/src/lib/http.ts`), jamais aux services tiers (OpenFreeMap, Esri…).
- La connexion n'est acceptée que depuis les domaines du frontend (`SANCTUM_STATEFUL_DOMAINS`) : un client extérieur reçoit **400**.
- CORS : origine limitée à `FRONTEND_URL`, `supports_credentials: true`.
- Le frontend et l'API doivent utiliser le **même nom d'hôte** (`localhost` et `localhost`, pas `localhost` et `127.0.0.1`).
- Changement de mot de passe : les autres sessions du compte sont fermées. Changement de rôle ou désactivation par un administrateur : toutes les sessions du compte sont fermées.
- Limitation : connexion, inscription et changement de mot de passe, 10 par minute et par IP, 5 par minute et par compte.
- Mots de passe : 10 caractères minimum, lettres et chiffres, hachés par Laravel (bcrypt).
- Messages de connexion identiques pour un e-mail inconnu et un mauvais mot de passe.

**Production** : HTTPS obligatoire, `SESSION_SECURE_COOKIE=true`, `APP_DEBUG=false`, `SANCTUM_STATEFUL_DOMAINS` et `FRONTEND_URL` réglés sur le domaine réel, et frontend et API sous le même domaine parent.

## Journal d'activité (`audit_logs`)

| Action | Déclencheur |
|---|---|
| `created`, `updated`, `deleted` | Régions, districts, quartiers, équipements (via l'API) |
| `imported` | Import GeoJSON par l'API ; commandes `geography:import` et `infrastructure:import-osm` (acteur « console », hors `--dry-run`) |
| `registered`, `login`, `login_failed`, `login_refused`, `logout` | Authentification |
| `profile_updated`, `password_changed` | Profil |
| `role_changed`, `user_activated`, `user_deactivated`, `user_created` | Administration des comptes |

- Les modifications sont enregistrées **champ par champ** (`{champ: {old, new}}`). Les géométries ne sont pas copiées : seule la mention « ajoutée / modifiée / supprimée » est conservée. **Aucun mot de passe** n'est journalisé.
- Chaque entrée est écrite **dans la même transaction** que la modification : une modification refusée ou annulée ne laisse pas d'entrée, une modification enregistrée en a toujours une.
- Le journal est en **ajout seul** : un déclencheur PostgreSQL refuse toute modification ou suppression. Seule exception : `user_id` passe à `NULL` si un compte est supprimé ; le nom et l'e-mail restent dans `actor_label`.
- Consultation : administrateurs uniquement (section « Journal d'activité »).

## Mise en service sur la base réelle (à faire après validation)

```bash
cd backend
php artisan migrate --pretend   # affiche le SQL sans l'exécuter
php artisan migrate             # ajoute role / is_active / last_login_at à users, crée audit_logs
php artisan users:create-admin vous@exemple.dj --name="Votre nom"
```

Les deux migrations n'ajoutent que des colonnes avec valeur par défaut et une nouvelle table : aucune donnée existante n'est modifiée ou supprimée. Tant qu'elles ne sont pas appliquées, toute écriture et toute connexion échouent sur la base réelle (colonne `role` absente) ; la consultation publique continue de fonctionner.
