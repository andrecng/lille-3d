# ODYSSÉE — L'école des quêtes

> *« It's the quest, not the result. »*

Projet de l'arène **Education of Tomorrow** de la **Vibe Coding Arena II** (EuraTechnologies, Lille, 5-6 décembre 2026).

**En une phrase :** Odyssée est une école où l'IA fait le travail, et où les élèves apprennent ce qu'elle ne fera jamais à leur place : se poser les bonnes questions, décider ensemble et aller au bout d'une quête réelle.

---

## Sommaire

1. [La thèse](#1-la-thèse)
2. [Le problème](#2-le-problème)
3. [La solution](#3-la-solution)
4. [Avancement du projet](#4-avancement-du-projet)
5. [Le parcours de démo](#5-le-parcours-de-démo)
6. [Organisation de l'équipe](#6-organisation-de-léquipe)
7. [Démarrage technique](#7-démarrage-technique)
8. [Sécurité et Ship Clean](#8-sécurité-et-ship-clean)

---

## 1. La thèse

En 1913, le General Education Board, financé par Rockefeller, publie *The Country School of To-morrow* : « l'école de demain ». L'école de masse sert alors à former des travailleurs pour l'économie industrielle.

Plus d'un siècle plus tard, l'école n'a presque pas changé. Or l'IA rédige, calcule, code et conçoit. Si elle exécute l'essentiel du travail, **à quoi sert l'école ?**

Notre réponse, en partant des fonctions de l'école :

| Fonction de l'école | Avec une IA qui exécute |
| --- | --- |
| Qualifier pour un métier | S'effondre : l'IA produit |
| Transmettre le savoir | Devient gratuit : l'IA sait et explique |
| Sélectionner par le diplôme | Perd son sens |
| Socialiser, vivre ensemble | Devient centrale : décider ensemble de ce que font les machines |
| Faire grandir, devenir soi | Devient la mission principale |

Le mot « école » vient du grec *scholè* : le temps libre. Libérée de la production, l'école peut revenir à son sens premier.

Et le changement dépasse l'école : la chaîne école → emploi → entreprise se transforme. Odyssée prépare à **une société des quêtes**, où chacun contribue en menant des quêtes plutôt qu'en occupant un poste.

## 2. Le problème

> **L'école apprend encore aux élèves à exécuter. Or l'IA exécute déjà. Personne ne leur apprend à décider.**

- L'école évalue ce que l'IA fait le mieux : retenir, calculer, rendre la bonne réponse.
- Elle n'évalue pas ce qui va compter : poser les bonnes questions, juger, arbitrer à plusieurs, assumer un choix.

## 3. La solution

Odyssée est une **application web** : un **jumeau numérique de la ville réelle** dans lequel des équipes d'élèves mènent de vraies quêtes.

1. **Choisir une quête réelle**, à l'échelle qui appelle l'élève : son quartier (rendre la Deûle baignable), son pays, la planète. L'espace est la dernière frontière, débloquée plus tard.
2. **Questionner** des personnages IA (riverain, biologiste, élu) avant de proposer quoi que ce soit.
3. **Explorer avec ses sens** : terrain, photos, dessins, maquettes. Un dessin papier devient un objet 3D dans le monde.
4. **L'IA exécute** : 4 agents (Ingénieure, Chercheur, Designer, Juriste) produisent le plan, puis **s'arrêtent net** à chaque choix clé.
5. **Décider ensemble au Conseil** : chaque élève vote depuis son téléphone (QR code), avec un rôle (Capitaine, Sceptique, Voix des habitants, Gardien du futur) et un argument.
6. **Voir les conséquences** : une simulation à 10 ans s'affiche sur la carte.
7. **Hériter** : chaque décision reste dans le monde, et la promotion suivante en hérite.
8. **Pas de note** : un profil de jugement (Questionner, Décider, Argumenter, Coopérer, Persévérer).

**Principe d'équité :** un seul écran par équipe suffit, sans abonnement par enfant. L'IA ne doit pas creuser l'écart entre les familles.

**Modèle économique :** licence par établissement payée par les collectivités (départements pour les collèges, régions pour les lycées), quêtes sponsorisées par des entreprises, fondations ou laboratoires, puis une version adulte pour la reconversion.

## 4. Avancement du projet

*Dernière mise à jour : samedi 5 décembre, 18 h.*

| Statut | Élément |
| --- | --- |
| ✅ Fait | MVP v1 : globe 3D, espace de quête, agents IA, Conseil avec vote QR, simulation 10 ans, « Ajouter avec mes mains », profil, mode démo sans clé API |
| 🔄 En cours | Refonte « la Terre d'abord » : vraie carte de Lille aux niveaux Quartier et Pays, espace en niveau bonus |
| 🔄 En cours | Quête principale de la démo : passer de la serre sur Mars à la Deûle baignable |
| 🔄 En cours | Maquettes UI haute qualité (génération d'images), puis intégration dans le front |
| ⏳ À faire | Contenu complet de la quête Deûle : 5 étapes, question du Conseil, cartes de décision et conséquences |
| ⏳ À faire | Option « waouh » : Lille en 3D photoréaliste (CesiumJS) |
| ✅ Fait | Pitch vivant en ASCII sur l'URL publique : `/pitch` (← → ou Espace pour naviguer, F plein écran, D ouvre la démo, QR code final) |
| ⏳ À faire | Vidéo de secours sous-titrée |
| ⏳ À faire | Déploiement Vercel et test sur vidéoprojecteur |

### Échéances

| Quand | Quoi |
| --- | --- |
| Dimanche 10 h - 12 h | Inscription aux battles par le capitaine, sur le site VCA |
| Dimanche vers 11 h | Gel du code, enregistrement de la vidéo de secours |
| Dimanche 13 h - 15 h | Battles : 1 min problème et solution, 2 min de démo |
| Dimanche 15 h | Clôture des développements, lien déposé sur la page d'équipe |
| Dimanche 15 h 30 | Finale : 5 min de pitch, 5 min de questions |

Rappel : pas de son pendant la démo, et un lien qui ne marche pas au moment de passer élimine l'équipe.

## 5. Le parcours de démo

Parcours cible (2 minutes, sans son) :

1. Vue 3D de Lille : les quêtes locales s'allument.
2. Clic sur « Rendre la Deûle baignable » : les agents IA déroulent le plan, puis s'arrêtent sur une décision.
3. Le Conseil : les jurés votent par QR code, avec une carte de rôle en main.
4. La conséquence s'affiche sur la carte de Lille, avec la mention « héritée par la promo 2027 ».
5. Dézoom final jusqu'à la Terre, puis aperçu de Mars : la dernière frontière.

## 6. Organisation de l'équipe

| Membre | Responsabilité |
| --- | --- |
| Membre 1 | Front, carte et 3D, intégration des maquettes |
| Membre 2 | Contenu des quêtes, agents IA, prompts |
| Membre 3 | Pitch, slides, vidéo de secours |

Outils : Claude Code, Gemini / Antigravity, ChatGPT.

**Avant de pousser du code : `git pull` d'abord**, pour ne pas écraser le travail des autres.

## 7. Démarrage technique

**Stack :** Next.js, TypeScript, Tailwind, react-three-fiber, framer-motion, Supabase Realtime (optionnel), API Claude côté serveur, Zod.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Ouvrez [http://localhost:3000](http://localhost:3000). Par défaut, `NEXT_PUBLIC_DEMO_MODE=true` active les scénarios pré-écrits et les objets 3D de démonstration, sans aucune clé API.

### Activer l'IA réelle (Claude côté serveur)

Dans `.env.local` (ou dans les variables d'environnement Vercel) :

```env
NEXT_PUBLIC_DEMO_MODE=false
ANTHROPIC_API_KEY=sk-ant-...
```

### Activer Supabase Realtime (optionnel)

Si `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` sont définis, les votes du Conseil passent par Supabase Realtime Broadcast. Sinon, l'application bascule sur `BroadcastChannel` et l'endpoint `/api/votes`, pour que les téléphones puissent voter immédiatement.

### Structure

| Dossier | Contenu |
| --- | --- |
| `app/` | Pages : pitch (`/pitch`), monde (`/`), quête (`/quete/[id]`), vote mobile (`/vote/[questId]`), profil (`/profil/[eleve]`), routes API |
| `components/` | Globe 3D, overlay du Conseil, objets faits main, radar, barre du haut |
| `data/quests.ts` | Quêtes, agents IA, rôles humains, scénarios de démo |
| `lib/` | Types, adaptateur IA, état global, temps réel |
| `public/textures/` | Textures Terre, Lune et Mars (NASA, libres de droits) |

## 8. Sécurité et Ship Clean

- Aucune clé API dans le code ni côté client : les appels IA passent par `/api/agents` et `/api/sketch`, côté serveur, via un adaptateur (`lib/ai-provider.ts`).
- Validation stricte des entrées et des sorties IA avec Zod.
- Uploads d'images limités à 4 Mo, avec filtrage MIME strict.
- Réponses IA mises en cache pour la démo, afin d'économiser les tokens.
- Toutes les quêtes et tous les porteurs affichés sont fictifs, et indiqués comme tels.
