# Concours « Ma ville, mon patrimoine » — plan technique

> Statut : **validé le 06/12/2026** avec les propositions par défaut de la section 8. Lot 0 réalisé le 06/12/2026. Lots 1, 2 et 3 écrits le 06/12/2026, tests et migrations de la base réelle à passer.
> Échéance : 50ᵉ anniversaire de l'Indépendance, **27 juin 2027**.

## 0. Décisions déjà prises (06/12/2026)

| Sujet | Décision |
|---|---|
| Intégration | **Module de Djibouti Map** (même dépôt, même backend Laravel, même base PostGIS, même frontend Next.js), avec un espace dédié `/patrimoine` qui a sa propre charte |
| Connexion des participants | Numéro de téléphone + code SMS, sans mot de passe |
| Connexion du personnel | E-mail + mot de passe, comme aujourd'hui (modérateur, jury, cartographe, pilote, référent, administrateur) |
| Fournisseur SMS | **Choisi plus tard.** En attendant, un pilote « simulation » **affiche le code en haut de l'écran** à la place d'un vrai SMS |
| Démarche | Ce plan est validé avant tout développement |

## 1. Ce qu'on réutilise de Djibouti Map

| Besoin du concours | Brique existante |
|---|---|
| 6 villes | Les **6 régions** déjà en base (Djibouti, Ali Sabieh, Arta, Dikhil, Obock, Tadjourah) |
| Communes | Les **communes** (`districts`) : Ras-Dika, Boulaos et Balbala sont déjà saisies pour Djibouti-ville |
| Sessions, CSRF, limitation de débit | Sanctum en mode SPA, `lib/http.ts`, limiteurs de débit dans `AppServiceProvider` |
| Rôles et permissions | `UserRole`, `Permission` et `Gate` (à étendre) |
| Journal d'audit | `AuditLogger` et la table `audit_logs` en ajout seul (nouvelles actions) |
| Comptes du personnel | Création par l'administrateur (`POST /admin/users`) avec mot de passe à changer à la première connexion |
| Dessin des secteurs | `MapDrawingTool` (terra-draw), déjà utilisé pour les limites et les rues |
| Carte | `MapProvider`, `MapView`, styles et imagerie Esri ou Sentinel-2 |
| Photo et hors ligne | `compressPhoto()`, la file IndexedDB et le service worker de `/terrain`, l'identifiant `client_uuid` (envoi idempotent) |
| Validation spatiale | PostGIS : `ST_DWithin`, `ST_Covers`, `ST_Intersects`, index GIST |
| Établissements scolaires | Les équipements OSM de catégorie « éducation », pour pré-remplir la liste (rattachement facultatif) |

## 2. Rôles et permissions

**Fusion du 06/12/2026** : les rôles en double ont été supprimés et les nouveaux noms conservés. `manager` (gestionnaire géographique) devient `cartographer`, avec les mêmes droits géographiques plus les secteurs du concours. `viewer` (lecteur, sans permission) devient `pilot`. `agent` reste inchangé. Il y a 8 rôles au total. Le rôle `admin` est aussi l'administrateur du concours.

| Rôle | Connexion | Permissions (nouvelles) |
|---|---|---|
| `participant` | SMS | `contest-participate` |
| `referent` | e-mail | `contest-refer` (limité à **son** établissement, via `users.school_id`) |
| `moderator` | e-mail | `contest-moderate` |
| `juror` | e-mail | `contest-judge` |
| `cartographer` | e-mail | `contest-map`, plus la gestion des données géographiques et la validation des adresses (ex-`manager`) |
| `pilot` | e-mail | `contest-monitor` (lecture seule ; ex-`viewer`, rôle par défaut) |
| `admin` | e-mail | toutes, **sauf `contest-judge`** : seuls les jurés notent |

Conséquence : `UserRole::Admin` ne renverra plus `Permission::cases()` mais toutes les permissions sauf `ContestJudge`. Un test le verrouillera.

## 3. Modèle de données

Tables préfixées `contest_`. Géométries en SRID 4326. Les distances sont calculées en `geography`, donc en mètres.

### Comptes (modification de l'existant)
- `users` : ajout de `phone` (unique, nullable, format E.164 `+25377XXXXXX`) et de `school_id` (référent). `email` et `password` deviennent **nullables**, car un participant n'en a pas. `auditLabel()` utilise le téléphone si l'e-mail est absent. La connexion par mot de passe reste impossible pour un compte sans mot de passe.
- `contest_otp_challenges` : `phone`, `purpose` (`login` | `guardian_consent`), `code_hash`, `attempts`, `expires_at` (5 min), `consumed_at`. Le code n'est **jamais** stocké en clair.

### Participants et équipes
- `contest_participants` (1–1 avec `users`) : prénom, nom, date de naissance, `region_id` (ville), `school_id` (nullable), `pseudonym` (`P-XXXXXX`, unique, stable), `rules_version` et `rules_accepted_at` (règlement et cession de droits), `guardian_phone`, `guardian_consent_status` (`not_required` | `pending` | `approved`), `guardian_consent_method` (`sms` | `referent` | `admin`), `guardian_consent_by` et `guardian_consent_at`.
- `contest_teams` : `name`, `invite_code` (unique, 6 à 8 caractères sans ambiguïté), `school_id` (nullable), `created_by`, `dissolved_at`.
- `contest_team_members` : `team_id`, `participant_id` (**unique** : une seule équipe à la fois), `joined_at`.
- `contest_reservations` : `sector_id`, `team_id` **ou** `participant_id` (un seul des deux, imposé par une contrainte `CHECK`), `places` (voir la question Q1).

### Territoire
- `contest_cities` : `region_id` (unique), `display_name` (« Djibouti-ville » pour la région « Djibouti »), `registration_open`.
- `contest_schools` : `name`, `region_id`, `district_id` (nullable), `facility_id` (nullable, lien vers l'équipement OSM), `location` (Point, nullable).
- `contest_sectors` : `code` (unique, ex. `DJI-BLS-09`), `name`, `region_id`, `district_id`, `capacity`, `status` (`draft` | `pending_commune` | `published`), `current_version_id`.
- `contest_sector_versions` : `sector_id`, `version`, `geometry` (Polygon, `ST_IsValid`, GIST), `created_by` et `created_at`. Chaque tracé enregistré crée une ligne, et les photos pointent vers la version en vigueur au moment de la prise de vue.
- `contest_excluded_zones` : `name`, `reason` (aéroport, port, militaire…), `geometry` (MultiPolygon, GIST), `region_id` (nullable).

> Les secteurs et les zones exclues sont des **zones de travail du concours** dessinées par les cartographes. Ce ne sont pas des limites administratives. La règle « aucune frontière inventée » de Djibouti Map ne s'y applique pas, et ces zones ne sont jamais présentées comme des limites officielles.

### Photos
- `contest_submissions` (la « fiche », conservée lors d'une correction) : `client_uuid` (unique), `participant_id`, `team_id` (équipe **au moment de l'envoi**, figée), `sector_id`, `category`, `title`, `local_name`, `local_language` (`so` | `aa` | `ar` | `fr`), `story` (≥ 30 caractères), `people_declaration`, `status`, `current_revision`, `withdrawn_reason`, `withdrawn_at` et `withdrawn_by`.
- `contest_submission_revisions` (une par prise de vue) : `submission_id`, `revision`, `photo_path` (disque privé, nom = UUID), `photo_sha256`, `location` (Point, GIST), `accuracy_m`, `captured_at`, `received_at`, `sector_version_id`, `distance_to_sector_m`, `in_excluded_zone`.
- `contest_moderation_decisions` : `submission_id`, `revision`, `moderator_id`, `decision` (`validated` | `correction_requested` | `rejected`), `reason_code`, `message`. Contrainte **unique (`submission_id`, `revision`)** : une décision est définitive pour cet envoi, et une seconde décision concurrente reçoit une erreur 409.
- `contest_scores` : `submission_id`, `juror_id`, `photo_quality`, `heritage_interest`, `story_quality` (0–10, `CHECK`), `total` (colonne générée), unique (`submission_id`, `juror_id`).
- `contest_settings` (clé → valeur) : `gps_tolerance_m` = 30, `max_photos_per_participant` = 10, `judging_open` = false, `rules_version`.

### Statuts d'une photo

| Statut (API) | Libellé participant | Origine |
|---|---|---|
| — (client uniquement) | En attente de réseau | Gardée chiffrée sur le téléphone |
| `refused` | Refusée | Contrôle automatique du serveur à la réception : hors secteur, zone exclue, plafond atteint ou secteur non réservé |
| `submitted` | En modération | Envoi ou renvoi après correction |
| `validated` | Validée | Modérateur |
| `correction_requested` | À corriger (motif et message) | Modérateur |
| `rejected` | Rejetée (motif) | Modérateur |
| `withdrawn` | Retirée du concours (motif) | Administrateur ; il peut la remettre en compétition (retour à `validated`) |

## 4. Fonctionnement détaillé

### 4.1 Connexion SMS et simulation
- `POST /api/v1/contest/auth/otp` `{phone}` : génère un code à 6 chiffres et l'envoie par l'interface `SmsSender`. La réponse est identique, que le numéro soit connu ou non.
- `POST /api/v1/contest/auth/verify` `{phone, code}` : ouvre la session Sanctum (même cookie que le personnel). Si le numéro est nouveau, un compte `participant` est créé et l'interface envoie vers l'inscription.
- Pilotes `SmsSender` : `simulated` (par défaut en développement), `log`, puis le vrai fournisseur (Djibouti Telecom ou un fournisseur international) **sans changer le reste du code**.
- **Mode simulation** : la réponse contient `simulated_sms: {to, code}`. Le frontend affiche alors un **bandeau en haut de l'écran** : « Simulation : SMS envoyé au +253 77 •• •• 12 — code 482913 ». Le même bandeau sert au code envoyé au parent d'un mineur.
- **Garde-fou** : l'application **refuse de démarrer** avec `CONTEST_SMS_DRIVER=simulated` si `APP_ENV=production`, et un test le vérifie. Sans ce verrou, n'importe qui pourrait se connecter avec n'importe quel numéro.
- Limites, car chaque SMS sera payant : 3 codes par 10 minutes et par numéro, 10 par heure et par IP, 5 essais par code. Codes hachés, valables 5 minutes, à usage unique.

### 4.2 Inscription et mineurs
- Formulaire : prénom, nom, date de naissance, ville (uniquement les villes **ouvertes**), établissement (facultatif, uniquement ceux de la ville), acceptation du règlement et de la cession de droits (version enregistrée).
- Mineur (moins de 18 ans à la date d'inscription, seuil à confirmer en Q13) : téléphone du parent obligatoire et différent du sien. Un code SMS est envoyé au parent et le jeune le saisit. Sinon, le **référent de son établissement** ou l'administrateur valide manuellement, ce qui est journalisé.
- Tant que l'autorisation n'est pas accordée, la réservation de secteur est refusée par l'API (pas seulement masquée).

### 4.3 Équipes et réservation
- Créer une équipe génère un code d'invitation, avec un rattachement facultatif à l'établissement du créateur. Rejoindre une équipe se fait avec ce code. On peut aussi participer seul.
- La réservation se fait sur une carte des secteurs **publiés** de sa ville, avec le nombre de places restantes. Elle se fait dans une transaction avec verrou (`SELECT … FOR UPDATE` sur le secteur) pour ne jamais dépasser la capacité, même en cas de clics simultanés.
- Les membres d'une équipe prennent le secteur de l'équipe.

### 4.4 Prise de photo (page `/patrimoine/capture`, utilisable hors ligne)
1. **Position** : suivi du GPS pendant 15 s au plus, et conservation de la meilleure mesure. Le contrôle se fait sur le téléphone avec le tracé du secteur et les zones exclues, mis en cache : il faut être dans le secteur à la tolérance près (30 m par défaut) et hors des zones exclues.
2. **Photo** : caméra intégrée par `getUserMedia` (viseur dans la page, aucun accès à la galerie). Image compressée sur le téléphone (1600 px, JPEG) ; la recompression par canvas **supprime les métadonnées EXIF**.
3. **Récit** : catégorie, titre, nom local et sa langue, récit d'au moins 30 caractères, déclaration sur les personnes reconnaissables.
- **Hors ligne** : l'envoi est chiffré (AES-GCM, WebCrypto, clé non exportable conservée dans IndexedDB), puis envoyé automatiquement au retour du réseau (événement `online`, nouvel essai à l'ouverture). L'identifiant `client_uuid` évite les doublons si un envoi est répété.
- **Le serveur refait tous les contrôles** (`ST_DWithin` en mètres, zones exclues, plafond, réservation). Ce qui échoue passe en « Refusée », avec la raison.
- **Correction** : depuis « Mes envois », le participant reprend la photo, ce qui crée une nouvelle révision. La fiche est conservée et peut être retouchée.

> Limites à connaître : dans un navigateur web, on ne peut pas garantir à 100 % l'absence de fausse position GPS ou de photo d'écran. La modération (motif « photo non originale ») et les contrôles calculés couvrent ce risque. Le chiffrement local protège contre une lecture simple des fichiers, pas contre un téléphone compromis.

### 4.5 Modération
- File filtrable par statut et par secteur, traitée une photo à la fois.
- Une API Resource dédiée envoie **seulement** le pseudonyme `P-XXXXXX` et l'indication « mineur » : jamais le nom, le téléphone ni l'équipe. Des tests vérifient que ces champs n'apparaissent nulle part dans la réponse.
- Contrôles calculés par PostGIS :
  - distance au secteur ;
  - précision GPS, jugée bonne en dessous de 25 m ;
  - doublon possible : une autre photo à moins de 30 m et à moins de 15 minutes d'écart.
- Décisions : Valider, Demander une correction (motif obligatoire parmi une liste, message facultatif) ou Rejeter (motif obligatoire). Chaque décision est définitive et journalisée.

### 4.6 Jury
- Carte et liste des photos `validated` non retirées, **sans aucune information sur l'auteur**, pas même le pseudonyme.
- 3 notes de 0 à 10, total sur 30. Un juré peut modifier sa note tant que `judging_open` est vrai. Il voit seulement ses propres notes.
- Suivi de la progression (photos notées sur le total) et filtres « à noter » et « notées ».

### 4.7 Classement
- Note d'une photo = moyenne des totaux des jurés qui l'ont notée.
- Groupe = une équipe (selon l'équipe enregistrée sur chaque photo) ou un participant seul.
- Note d'un groupe = sa meilleure photo, départagée par la deuxième meilleure. Une égalité parfaite donne un rang partagé (1, 1, 3).
- Seules comptent les photos `validated` non retirées.
- Le calcul est fait par une seule classe de service, couverte par des tests unitaires sur les égalités.
- Écran administrateur : podium, export CSV, avancement de chaque juré, clôture et réouverture de la notation, retrait et remise en compétition.

### 4.8 Pilote, référent, administrateur
- **Pilote** : tableau de bord en lecture seule. Il montre :
  - le nombre d'inscrits ;
  - les autorisations parentales en attente ;
  - les équipes ;
  - les places réservées sur les places offertes ;
  - les secteurs publiés et les secteurs couverts par au moins une photo validée ;
  - les photos par statut.
  
  Il donne aussi les inscriptions par ville, la participation par établissement et les réservations par secteur.
- **Référent** : participants et équipes de **son** établissement uniquement, avec leur secteur. Le filtre est imposé côté API. Il valide les autorisations parentales.
- **Administrateur** :
  - photothèque complète (filtres, grille ou liste, export CSV) ;
  - utilisateurs (y compris les participants), validation des autorisations parentales, désactivation et suppression ;
  - équipes (retirer un membre, dissoudre une équipe) ;
  - référentiel : villes ouvertes ou fermées, communes, établissements ;
  - paramètres ;
  - journal d'audit.
- Les exports CSV sont générés en flux (`StreamedResponse`), sans nouvelle dépendance.

## 5. Organisation du code

**Backend** (`backend/app/Modules/`), selon le découpage existant :

| Module | Contenu |
|---|---|
| `ContestCore` | Paramètres, interface SMS et ses pilotes, connexion OTP, participants, autorisations parentales, villes, établissements, équipes |
| `ContestTerritory` | Secteurs, versions, zones exclues, chevauchements, réservations |
| `ContestSubmissions` | Réception des photos, contrôles spatiaux, révisions, modération, photothèque |
| `ContestJudging` | Notes, progression des jurés, classement, exports |

Toutes les routes sont sous `/api/v1/contest/...`. Toute écriture est faite dans une transaction, avec son entrée au journal.

**Frontend** (`frontend/src/app/patrimoine/`), avec sa propre mise en page et sa propre charte :

| Route | Public |
|---|---|
| `/patrimoine` | Accueil du concours, règlement, villes ouvertes |
| `/patrimoine/connexion`, `/patrimoine/inscription` | Participant (bandeau du code simulé) |
| `/patrimoine/espace` | Participant : équipe, carte de réservation, mes envois |
| `/patrimoine/capture` | Participant : prise de photo en 3 étapes, utilisable hors ligne (service worker) |
| `/patrimoine/gestion/...` | Personnel. Menu selon le rôle : modération, jury, secteurs, tableau de bord, établissement, classement, photothèque, utilisateurs, équipes, référentiel, paramètres, journal |

Le personnel se connecte avec la page `/login` existante.

## 6. Lots de livraison

Chaque lot est livré avec ses tests Feature (matrice des 7 rôles × routes), Pint, le lint et `tsc`. Il est montré avant de passer au suivant.

| Lot | Contenu | Rôles servis |
|---|---|---|
| **0. Fondations** | Rôles et permissions, `users.phone` et e-mail nullable, `contest_settings`, interface SMS avec simulation et bandeau, garde-fou de production, mise en page `/patrimoine` | — |
| **1. Territoire** | Villes (ouverture), communes, établissements (import CSV et OSM), secteurs (dessin, versions, cycle de vie, suppression si vide), zones exclues, alertes de chevauchement | Cartographe, Admin |
| **2. Inscription** | Connexion OTP, inscription, mineurs (SMS au parent, validation par le référent ou l'admin), équipes, réservation sur carte, écrans du référent | Participant, Référent |
| **3. Photos** | Page de capture (GPS 15 s, caméra, récit), file chiffrée hors ligne, synchronisation, contrôles serveur, « Mes envois », correction, plafond | Participant |
| **4. Modération** | File, contrôles calculés, décisions, anonymat | Modérateur |
| **5. Jury** | Carte et liste, notation, progression, ouverture et clôture | Jury |
| **6. Classement et administration** | Classement, podium, CSV, retrait et remise en compétition, photothèque, utilisateurs, équipes, paramètres, journal | Admin |
| **7. Pilotage** | Tableau de bord et statistiques | Pilote |
| **8. Mise en service** | Vrai fournisseur SMS, test de charge, revue de sécurité, accessibilité, sauvegardes, stockage des photos, déploiement HTTPS | — |

Ordre conseillé : 0 → 1 → 2 → 3 → 4, qui forment le parcours minimal pour ouvrir les inscriptions et la collecte, puis 5 → 6 → 7 avant la période de notation, et 8 en continu.

**Ordre de grandeur du stockage** : 5 000 participants × 10 photos × environ 500 Ko ≈ 25 Go, sans compter les révisions. Il faut prévoir le disque (ou un stockage objet) dès le lot 3.

## 7. Impacts sur l'existant
- `users.email` et `users.password` deviennent nullables : il faut revoir les écrans d'administration des comptes, `UserResource`, `auditLabel()` et les tests d'authentification existants.
- `UserRole::Admin` perd `contest-judge`.
- Nouvelles migrations sur la base réelle : `migrate --pretend`, sauvegarde `pg_dump` et votre accord, comme pour la phase 6.
- Mise à jour de `.claude/CLAUDE.md` et de la documentation une fois le plan validé.

## 8. Questions ouvertes (à trancher avant ou pendant les lots concernés)

| # | Question | Proposition par défaut | Lot |
|---|---|---|---|
| Q1 | Une « place » de secteur, est-ce **une personne** ou **un groupe** (équipe ou participant seul) ? | Un groupe occupe une place | 2 |
| Q2 | Peut-on changer ou annuler sa réservation ? | Oui, tant qu'aucune photo n'a été envoyée | 2 |
| Q3 | Nombre maximal de membres par équipe ? Peut-on rejoindre une équipe après avoir réservé seul ? | 5 membres ; en rejoignant, on perd sa réservation individuelle | 2 |
| Q4 | Si un membre quitte l'équipe ou en est retiré, que deviennent ses photos ? | Elles restent comptées pour l'équipe dans laquelle elles ont été envoyées | 2 |
| Q5 | Quels statuts comptent dans le plafond de 10 photos ? | Tous sauf « Refusée » (contrôle automatique) | 3 |
| Q6 | Correction pour un motif portant sur le texte (« récit trop court ») : faut-il reprendre la photo ? | Non : correction du texte seul ; nouvelle prise de vue seulement pour un motif portant sur la photo | 3 |
| Q7 | Liste des catégories ? | Monuments, lieux de vie, savoir-faire, fêtes, mémoire orale, noms de lieux | 3 |
| Q8 | Libellés exacts de la déclaration sur les personnes reconnaissables ? | « Aucune personne reconnaissable » / « Les personnes reconnaissables ont donné leur accord » | 3 |
| Q9 | Classement unique national, ou par ville, catégorie, établissement ? | National, avec filtre par ville | 6 |
| Q10 | Une photo notée par un seul juré compte-t-elle comme une photo notée par tous ? | La clôture de la notation est bloquée tant qu'une photo validée a moins de N notes (N réglable) | 5–6 |
| Q11 | Notes entières, ou demi-points ? | Entières | 5 |
| Q12 | Les photos validées sont-elles visibles du **public**, et avec le nom de l'auteur ? Quand ? | Galerie publique après la proclamation, prénom et ville seulement | 6 |
| Q13 | Âge de la majorité retenu et âge minimal pour participer ? | 18 ans ; pas de minimum | 2 |
| Q14 | Communes des villes autres que Djibouti-ville : utiliser les districts de 2020 en base, ou une liste fournie par les organisateurs ? | Liste fournie par les organisateurs | 1 |
| Q15 | Source de la liste des établissements scolaires (liste du MENFOP ?) | Import CSV fourni par le MENFOP, complété par OSM | 1 |
| Q16 | Calendrier : ouverture des inscriptions, période de prise de vue, notation, proclamation | — | tous |
| Q17 | Langues de l'interface : français seul, ou aussi arabe, somali, afar ? | Français pour le lancement, textes externalisés pour traduire ensuite | 0 |
| Q18 | Textes du règlement et de la cession de droits, logos (MENFOP, Jeunesse, 50 ans) et autorisation de les utiliser | Fournis par les organisateurs | 0 |
| Q19 | Durée de conservation des données personnelles (mineurs, téléphones) après le concours | À fixer avec les organisateurs, en tenant compte du cadre légal djiboutien | 8 |
| Q20 | Le pilote voit-il tout le pays ou une seule ville ? | Tout le pays | 7 |
