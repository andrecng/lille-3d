# Odyssée — une seule appli

- **L'appli** (Next.js) est à la racine : `app/`, `components/`, `lib/`, `data/`.
- **La ville 3D de Lille** est dans `monde/` (l'ancien dépôt lille-3d). Au build, elle est construite dans
  `public/monde/` et affichée dans l'accueil en iframe (`components/Lille3DWorld.tsx`, mode `?embed=1`).
- `npm run dev` construit la ville au premier lancement, puis démarre l'appli sur http://localhost:3000.
  Après une modification dans `monde/`, relancer `npm run build:monde`.
- Pour travailler sur la ville seule : `cd monde && npm run dev` (http://localhost:5173).
