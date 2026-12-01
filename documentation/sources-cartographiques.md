# Sources cartographiques

Inventaire des fournisseurs de données externes utilisés par la carte, avec leur licence et leur couverture de Djibouti. Vérifications effectuées le 1er décembre 2026.

| Usage | Fournisseur | Licence / conditions | Couverture de Djibouti |
|---|---|---|---|
| Fond standard, routes, noms, bâtiments | [OpenFreeMap](https://openfreemap.org) (style *Liberty*, schéma OpenMapTiles) | Données © OpenStreetMap (ODbL). Service gratuit, sans clé | Complète. Mise à jour régulière à partir d'OSM |
| Imagerie satellite (par défaut) | [Sentinel-2 cloudless 2016](https://s2maps.eu), EOX IT Services | **CC BY 4.0** : usage libre, y compris commercial, avec attribution. Les millésimes 2018 et suivants sont en CC BY-NC-SA, non retenus | Complète, **résolution 10 m** : nette jusqu'au zoom 13, floue à l'échelle des rues |
| Imagerie satellite (option) | Esri World Imagery via ArcGIS Location Platform | Nécessite une **clé d'API** (`NEXT_PUBLIC_ARCGIS_API_KEY`) et la mention « Powered by Esri ». Sans clé, l'accès direct aux tuiles n'est pas couvert par les conditions d'Esri, il n'est donc pas utilisé | Haute résolution (submétrique) sur Djibouti-ville |
| Relief (DEM) | [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Mapzen / Tilezen Joerd), encodage Terrarium | Données ouvertes, attribution requise. Pour Djibouti : SRTM et GMTED2010 (USGS), ETOPO1 (NOAA) | Complète, **~30 m** (SRTM). Source limitée au zoom 13, au-delà duquel il n'y a pas de détail réel supplémentaire |

Toutes les attributions sont affichées automatiquement par la carte (bouton ⓘ en bas à droite).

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
