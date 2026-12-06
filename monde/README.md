# Odyssée — l'école des quêtes, sur Lille 3D

> Branche `odyssee` : Odyssée construite par-dessus la ville. Les quêtes, les agents, le Conseil et les conséquences vivent dans Lille 3D. `?libre=1` remet le monde ouvert d'origine (voiture, trafic, heure).

## Odyssée en bref

- **Les quêtes** : `src/odyssee/quests.json` (une quête = un objet ; 5 types : Enquêter, Construire, Arbitrer, Rassembler, Transmettre). Seule la Deûle est jouable de bout en bout, les autres ont leur fiche.
- **La boucle** : on marche vers une balise lumineuse → fiche de quête → les agents (Nora, Soren, Mila, Thémis) déroulent le plan et s'arrêtent sur la décision → Conseil avec vote par téléphone (`/vote.html`, QR code à l'écran) → la conséquence se construit dans la ville → profil sans note.
- **Code** : la logique est dans `src/odyssee/index.js`, tout l'affichage dans `src/odyssee/hud.js` + `odyssee.css` (à refaire d'après les maquettes sans toucher à la logique). Fonctions serveur dans `api/` (Vercel en prod, servies par Vite en dev).
- **Raccourcis démo** : `P` vol jusqu'à la Deûle · `Entrée` lance la quête · `1` `2` `3` choisit l'option au Conseil · `Échap` ferme.
- **IA en direct** (optionnel) : variables Vercel `ODYSSEE_LIVE_AI=true` et `ANTHROPIC_API_KEY`. Sinon, scénario écrit (instantané, ne plante jamais sur scène).

## Outils

| Commande | Rôle |
| --- | --- |
| `npm run bake` | Pré-télécharge la ville autour de chaque quête dans `public/osm/` (à lancer une fois sur une machine avec internet, puis commit). La démo ne dépend plus d'OpenStreetMap ni du wifi. |
| `npm run test:flow` | Test de bout en bout dans Chrome, captures dans `captures/flow/` (serveur de dev lancé). |
| `npm run bench` | Mesure FPS / à-coups / draw calls par niveau de qualité sur le vrai PC de démo. `?perf=1` affiche les mêmes chiffres à l'écran. |
| `npm run video` | Rend le vol de démo image par image en 4K 60 i/s parfaitement fluide (idéal sur une machine GPU UpCloud), puis encode avec ffmpeg. |

---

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

## Branche `realisme-grandplace` (essai de réalisme)

- **Rendu** : three.js r187 `WebGPURenderer` (repli WebGL2 automatique). Ciel, brume atmosphérique, lumière et ombres en cascade viennent du kit *world-taste* de fjord-flight (`src/lib/`, licence MIT).
- **Heure unique** : `src/look.js` définit une piste jour → après-midi → heure dorée → coucher → nuit qui pilote ciel, brume, soleil, exposition et fenêtres allumées. Touche `T` pour changer, ou `?time=0..1`.
- **Image** : occlusion ambiante GTAO, bloom sur les vraies sources de lumière, ACES, étalonnage léger.
- **Toits** : `src/roofs.js` génère des toits à croupes sur n'importe quelle emprise OSM (squelette droit), coupés à plat sur les grands bâtiments, en ardoise ou en tuiles flamandes. Tags `roof:*`, `building:part`, `min_height` respectés.
- **Façades** : `src/facade.js`, un matériau procédural par bâtiment (enduit crème, rose, ocre, pierre, brique flamande), travées et étages réguliers, encadrements, vitrines, salissures.
- **OSM** : multipolygones (Vieille Bourse, CCI, Opéra), cours intérieures, places pavées, plus de bâtiments en double entre zones.
- **Plans fixes** pour comparer aux photos : `?shot=grandplace|bourse|rue|drone&hud=0`.

## Jouer et tester

- En ligne : https://lille-3d.vercel.app (mis à jour à chaque push sur `main`)
- Mobile : paysage + ⛶, pouce gauche pour marcher, pouce droit pour regarder, 🚗 voiture, ⚡ sprint, ⤒ saut / frein
- Qualité : automatique (`low` sur téléphone), ou `?quality=low|medium|high`
- Plans fixes : `?shot=grandplace|bourse|rue|drone&hud=0&time=0..1`
- `npm run capture` : captures des plans fixes dans `captures/` (dev server lancé, Chrome installé)
- `npm run test:mobile` : partie simulée sur téléphone (joystick, regard, voiture)
