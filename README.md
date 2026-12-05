# Lille 3D — Open World OSM (Three.js)

Prototype open-world 3D de **Lille** en streaming temps réel depuis OpenStreetMap (`api.openstreetmap.org/api/0.6/map.json`), construit avec **Vite** et **Three.js**.

## Lancer en local

```bash
npm install
npm run dev
```

Ouvrir `http://localhost:5173/`.

## Contrôles

- `Z/W` `Q/A` `S` `D` ou Flèches : Déplacer le personnage / conduire
- `Shift` : Sprint · `Espace` : Saut / Frein à main
- `F` ou `E` : Monter / descendre de la voiture
- `R` : Rappeler la voiture devant soi
- `V` : Changer de caméra (3e personne / Épaule GTA / 1re personne / Drone)
- `T` : Changer l'heure (Coucher de soleil / Jour / Nuit)
- `M` (ou clic sur la mini-map) : Grande carte interactive avec noms de rues et téléportation au clic
- Clic + glisser (ou double-clic pour pointer lock) : Tourner la caméra · Molette : Zoom

## Architecture

- `src/coords.js` : Projection locale en mètres centrée sur la Grand'Place de Lille (`50.6369, 3.0635`) + points de téléportation
- `src/osm.js` : Streaming de chunks `320m × 320m` via `api.openstreetmap.org/api/0.6/map.json` (+ fallback Overpass + seed local `public/seed_0_0.json` pour démarrage instantané)
- `src/chunkBuilder.js` : Construction fusionnée des bâtiments (vitrines RDC + étages + parapets), routes, parcs, eau, arbres & lampadaires en `InstancedMesh`
- `src/textures.js` : Textures PBR procédurales (diffuse, bump, roughnessMap, emissive nuit) + sky dome atmosphérique avec nuages cumulus
- `src/post.js` : Post-processing (`EffectComposer`, `UnrealBloomPass` HDR sélectif, ACES Filmic + Color Grading) + baking `PMREM` depuis le ciel
- `src/entities.js` : Personnage animé + voiture sportive
- `src/traffic.js` : Trafic IA suivant les vraies routes OSM
- `src/collision.js` : Collisions 2D glissantes contre les bâtiments + anti-collision caméra
- `src/minimap.js` : Mini-map + grande carte avec noms de rues OSM et détection de la rue courante
