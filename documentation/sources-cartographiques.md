# Sources cartographiques

Inventaire des fournisseurs de données externes utilisés par la carte, avec leur licence et leur couverture de Djibouti. Vérifications effectuées le 1er décembre 2026.

| Usage | Fournisseur | Licence / conditions | Couverture de Djibouti |
|---|---|---|---|
| Fond standard, routes, noms, bâtiments | [OpenFreeMap](https://openfreemap.org) (style *Liberty*, schéma OpenMapTiles) | Données © OpenStreetMap (ODbL). Service gratuit, sans clé | Complète. Mise à jour régulière à partir d'OSM |
| Imagerie satellite haute résolution (par défaut si une clé est configurée) | Esri World Imagery via ArcGIS Location Platform (`ibasemaps-api.arcgis.com`) | **Clé d'API obligatoire** (`NEXT_PUBLIC_ARCGIS_API_KEY`). Mention obligatoire : « Powered by Esri \| Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community ». Voir les quotas ci-dessous | **0,31 à 0,5 m** sur tout le territoire, prises de vue Vantor du 20/05/2022 (Tadjourah) au 29/09/2024 (lac Assal) ; Djibouti-ville : 05/02/2024. Publiée jusqu'au zoom 17, 18 ou 19 selon les zones (voir le tableau). La date de prise de vue est affichée sur la carte |
| Imagerie satellite libre (repli) | [Sentinel-2 cloudless 2016](https://s2maps.eu), EOX IT Services | **CC BY 4.0** : usage libre, y compris commercial, avec attribution. Les millésimes 2018 et suivants sont en CC BY-NC-SA, non retenus | Complète, **résolution 10 m** : nette jusqu'au zoom 13, floue à l'échelle des rues |
| Relief (DEM) | [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Mapzen / Tilezen Joerd), encodage Terrarium | Données ouvertes, attribution requise. Pour Djibouti : SRTM et GMTED2010 (USGS), ETOPO1 (NOAA) | Complète, **~30 m** (SRTM). Source limitée au zoom 13, au-delà duquel il n'y a pas de détail réel supplémentaire |

Toutes les attributions sont affichées automatiquement par la carte (bouton ⓘ en bas à droite).

## Limites administratives importées (02/12/2026)

Aucune limite officielle n'étant publiée en données ouvertes, les limites suivantes ont été importées au statut **« importée »** (jamais « officielle ») et restent à remplacer par les limites officielles dès qu'elles sont disponibles (ministère de l'Intérieur, communes, INSTAD).

| Niveau | Source | Licence | Remarques |
|---|---|---|---|
| 6 régions | [Natural Earth](https://www.naturalearthdata.com) via [geoBoundaries](https://www.geoboundaries.org) (gbOpen DJI ADM1, année 2021) | Domaine public | Contours approximatifs (échelle 1:10 000 000, 18 à 76 sommets) |
| 11 districts | FEWS NET / OCHA FISS via geoBoundaries (gbOpen DJI ADM2, année 2020) | CC BY 3.0 IGO (attribution obligatoire) | Antérieurs au découpage régional actuel : chaque district est marqué « à vérifier » dans sa description |

- Rattachement d'un district à sa région : la région qui contient la plus grande part de sa surface, sauf le district « Djibouti », rattaché par son nom à la région Djibouti (décision du 02/12/2026 ; son contour de 2020 est à 65 % dans la région Arta).
- La région Arta n'a aucun district dans la source de 2020.
- Les noms sont repris tels quels de la source ; les orthographes douteuses sont signalées dans la description (« YobokiI » → Yoboki, « Dilkhil » → Dikhil, « Ali Sabeh » → Ali Sabieh).
- Fichiers sources (SHA-256) : ADM1 `b25768ba…01cb93`, ADM2 `d49edfdf…c97ac`.
- Le jeu « COD-AB » de l'OCHA sur HDX n'a pas été retenu : il est dérivé de GADM, dont la licence interdit l'usage commercial et la redistribution.
- Quartiers : aucune source ouverte ; ils seront saisis à partir de la liste fournie par l'administrateur, sans limite inventée.

## Modes Satellite et Hybride

L'imagerie est toujours la couche la plus basse. Les informations géographiques proviennent des données OpenStreetMap réelles (OpenFreeMap) et sont superposées :

| Mode | Contenu |
|---|---|
| Satellite | Imagerie, plus les noms : villes et quartiers, rues, points d'intérêt, plans d'eau, aéroports |
| Hybride | Imagerie, routes (y compris tunnels, ponts, voies ferrées), frontières, pistes, et tous les noms et panneaux routiers |

Dans les deux modes, les étiquettes s'affichent en texte clair avec un halo sombre, car le style vectoriel est conçu pour un fond clair. Les limites administratives gérées dans PostGIS s'affichent dans tous les modes.

## Esri World Imagery : qualité, quotas et sécurité

**Qualité mesurée sur Djibouti.** Ces informations proviennent des métadonnées publiques du service World_Imagery, consultées le 01/12/2026 sans télécharger de tuiles :

| Lieu | Résolution | Prise de vue | Capteur |
|---|---|---|---|
| Djibouti-ville, Balbala | 0,46 m | 05/02/2024 | GeoEye-1 |
| Arta | 0,31 m | 26/09/2023 | WorldView-3 |
| Tadjourah | 0,46 m | 20/05/2022 | GeoEye-1 |
| Obock | 0,31 m | 13/08/2023 | WorldView-3 |
| Ali Sabieh | 0,50 m | 24/06/2023 | WorldView-2 |
| Dikhil | 0,31 m | 09/10/2023 | WorldView-3 |
| Lac Assal | 0,34 m | 29/09/2024 | Legion-02 |

Ces images sont publiées jusqu'au **zoom 19** : couche « World Imagery » aux zooms 12 à 17, « High Resolution 60cm » au zoom 18, « High Resolution 30cm » au zoom 19. La source est donc déclarée jusqu'au zoom 19 dans `config/mapSources.ts`. Une limite plus basse obligerait MapLibre à agrandir des tuiles moins détaillées, ce qui rend l'image floue (erreur corrigée le 01/12/2026 : la limite était d'abord fixée au zoom 17).
Certaines zones s'arrêtent plus tôt : Tadjourah au zoom 17, Ali Sabieh et Dikhil au zoom 18. Au-delà, Esri ne publie pas d'image plus détaillée.

**Date de prise de vue affichée sur la carte.** En mode Satellite ou Hybride avec Esri, un cartouche en haut à gauche indique l'image visible **au centre de la carte** :
- la **date de prise de vue** (champ `SRC_DATE`), le fournisseur, le capteur et la résolution ;
- séparément, la **version Esri qui l'a publiée** (`ReleaseName`, par exemple « Maps 2024.R05 »). Ce n'est pas une date de prise de vue : à Tadjourah, l'image du 20/05/2022 est publiée dans « Raster Basemaps 2025.R08 » ;
- sous le zoom 12, la mosaïque TerraColor (15 m) n'a pas de date publiée : le cartouche l'indique, aucune date n'est inventée ;
- si le service de métadonnées ne répond pas : « Date de prise de vue indisponible ».

Fonctionnement :
- Les métadonnées viennent du service public `services.arcgisonline.com/.../World_Imagery/MapServer/identify` (couches 0 à 3, sans clé, CORS autorisé ; surchargeable par `NEXT_PUBLIC_ESRI_IMAGERY_METADATA_URL`). `ibasemaps-api` ne les expose pas (HTTP 404).
- La clé ArcGIS n'est jamais envoyée à ce service.
- Correspondance vérifiée le 01/12/2026 : les tuiles d'`ibasemaps-api` sont identiques octet pour octet à celles du service public (27 tuiles sur 27, zooms 10 à 19, cinq sites).
- MapLibre affiche des tuiles 256 px au zoom `round(zoom + 1)` : c'est ce niveau qui sert à choisir l'image décrite.
- Une requête par lieu (arrondi à ~110 m), mise en cache, lancée 400 ms après l'arrêt de la carte.

**Historique (Esri Wayback, 110 versions analysées de 2019 à 2026)** : l'image de Djibouti-ville a été remplacée environ une fois par an (prises de vue du 02/04/2017, 14/02/2018, 21/04/2019, 01/03/2020, 22/10/2020, 21/01/2022, 07/05/2022, puis 05/02/2024). Elle n'a plus changé depuis la version du 09/05/2024.

**Quotas et coûts** ([tarifs ArcGIS Location Platform](https://location.arcgis.com/pricing/)) :
- Les requêtes vers `ibasemaps-api.arcgis.com` sont comptées comme « Basemap tiles » : **2 millions gratuites par mois**, puis 0,15 $ les 1 000 tuiles, uniquement si la facturation à l'usage est activée.
- Un compte gratuit a la **facturation à l'usage désactivée** : au-delà du quota, le service est **coupé jusqu'au mois suivant, pas facturé**. Une facturation n'est possible qu'après l'ajout volontaire d'un moyen de paiement.
- Esri ne propose aucun plafond de dépenses : surveiller la page *Usage* du tableau de bord.
- Ordre de grandeur : un écran de bureau charge environ 20 à 35 tuiles par vue, soit plusieurs dizaines de milliers de vues par mois dans le quota gratuit.

**Sécurité de la clé** :
- La clé est envoyée avec chaque requête de tuile : elle est publique par nature. Il n'existe pas de solution « secrète » côté navigateur, et faire passer les tuiles par un serveur intermédiaire relèverait de la redistribution.
- Dans le tableau de bord ArcGIS : limiter la clé au **seul privilège Basemaps**, définir les **référents autorisés** (`http://localhost:3000`, puis le domaine de production) et une **date d'expiration**.
- La clé se place dans `frontend/.env.local`, ignoré par Git. Elle ne doit jamais apparaître dans `.env.example` ni dans un commit.
- Constat du 01/12/2026 : le service renvoie actuellement des tuiles même avec un jeton invalide, alors que sans jeton il répond « Token Required ». Ce comportement ne vaut pas autorisation, les conditions d'Esri exigent une clé valide. Pour vérifier que la vraie clé est prise en compte, consulter le **compteur d'utilisation** du tableau de bord.

**Retour à Sentinel-2** : le menu « Style de carte » permet de basculer entre Esri et Sentinel-2 à tout moment. `NEXT_PUBLIC_SATELLITE_PROVIDER=sentinel2` fait de Sentinel-2 la source par défaut. Sans clé, Sentinel-2 est utilisé automatiquement.

## Bâtiments 3D : couverture réelle

Les hauteurs proviennent des attributs OpenStreetMap `height` et `building:levels`, convertis par OpenMapTiles :
`render_height = ceil(COALESCE(height, levels × 3.66, 5))`. La valeur **5 m est un défaut** appliqué lorsqu'aucune hauteur n'est connue.

Pour ne jamais inventer de hauteur, l'application :
- **extrude** (en orange) uniquement les bâtiments dont la hauteur est renseignée (`render_height ≠ 5`) ;
- affiche tous les autres en **emprise au sol**, avec une couleur distincte expliquée par la légende du menu « Style de carte ».

Conséquence : un bâtiment réellement étiqueté à 5 m dans OSM est aussi affiché à plat. Ce choix est volontaire, car il ne surestime jamais l'information.

Mesures effectuées sur Djibouti-ville (emprise 43.08–43.20 E, 11.52–11.62 N) :

| Mesure | Résultat |
|---|---|
| Bâtiments dans OpenStreetMap (Overpass) | 123 118 |
| …dont avec `height` ou `building:levels` | **23** |
| Polygones de bâtiments dans les tuiles OpenFreeMap (zoom 14) | 137 725 |
| …dont avec une hauteur renseignée | **38 (0,03 %)** |

Les bâtiments 3D sont donc fidèles mais très rares. Pour enrichir la 3D, il faudra des données de hauteur vérifiées : relevés, données cadastrales ou contributions OSM. Elles pourront être intégrées via PostGIS (phase 4 et suivantes).
