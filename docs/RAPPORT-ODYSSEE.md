# Rapport Odyssée — état, décisions et suite (6 déc. 2026, nuit)

Écrit par Claude pour l'équipe et pour toute IA qui reprend le travail (Gemini, etc.).
**Règle pour qui reprend : ne change pas les décisions de ce document. Exécute la partie opérationnelle, coche, et note ce qui a coincé en bas.**

## 0. REPRISE PAR UN AUTRE AGENT — lire d'abord (mis à jour 6 déc., 1 h 20)

**État exact :**
- Produit : branche `odyssee` de `andrecng/lille-3d`, déployée en prévisualisation Vercel (protégée) : https://lille-3d-git-odyssee-andre-s-projects-d9b343a8.vercel.app . Boucle complète testée. Ville hors ligne faite au build (72 zones).
- **Aucun serveur UpCloud n'a été créé.** Tentative de 10 serveurs 64 cœurs refusée : **quota du compte = 32 cœurs au total**, dont ~8 déjà pris par 3 serveurs existants d'André (ne pas y toucher). Les GPU UpCloud sont verrouillés (compte d'essai). Colab : Chrome n'a pas accès au GPU T4 → rendu logiciel trop lent (~2 min/image).
- **Les 6 plans 4K sont rendus** (6 déc., 2 h) sur le Mac d'André, dans le navigateur de l'app Claude (GPU, WebCodecs) : `~/Downloads/odyssee-film/odyssee-0X-…-3840x2160.mp4`. Méthode à réutiliser pour refaire un plan : ouvrir `<url>/?render=1&film=1&hud=0&quality=high&stream=3&w=3840&h=2160&fps=30&mbps=80&only=<id du plan>` (un plan par chargement : Chrome bloque les téléchargements multiples), garder la fenêtre au premier plan. ~1-3 min par plan.

**Prochaine action recommandée (la plus rapide) : rendre les plans sur le Mac d'André (vrai GPU).**
```bash
git clone --branch odyssee https://github.com/andrecng/lille-3d && cd lille-3d && npm ci
npm run build && (npx vite preview --port 4173 &) && sleep 3
node tools/render-film.mjs http://localhost:4173 --fps=30        # 4K par défaut, ~30-60 min ; résultats dans captures/film/*.mp4
# un seul plan : --only=04-deule-agents   ·  test rapide : --w=1280 --h=720 --fps=10
```
Si Chrome n'utilise pas le GPU (vérifier la ligne `[WebGPU]` dans le journal), ajouter `HEADFUL=1` devant la commande.

**Autres options, dans l'ordre :**
1. Demander au support UpCloud (chat dans le hub) de relever le quota de cœurs (ex. 320) et/ou d'ouvrir les GPU avec les crédits → puis créer jusqu'à 10 serveurs 64 cœurs nommés `odyssee-rendu-01` … `-10`, Ubuntu 24.04, clé SSH `rerun-epopee-prototype`, script d'initialisation :
   ```
   #!/bin/bash
   export SPLITS=2,1,2,2,1,2
   curl -fsSL https://raw.githubusercontent.com/andrecng/lille-3d/odyssee/ops/upcloud/render-cpu.sh | bash
   ```
   Chaque serveur prend son morceau grâce au numéro de son nom. Vidéos sur `http://IP:8090/film/`. Prix vu : 1,857 €/h par serveur 64 cœurs. **Montrer le prix à André et attendre son accord avant Deploy ; supprimer les serveurs après.**
2. Avec GPU débloqué : `ops/upcloud/setup.sh` (RTX Pro 6000, 1,65 €/h) — appli en streaming + rendus.
3. Montage du film : section 4 (découpage, textes, direction artistique). Plans au niveau de la rue = les plus « 3D » : garder courts, grain + flou de profondeur + étalonnage chaud.

**Règles :** ne jamais saisir de mot de passe ni payer à la place d'André ; ne pas toucher aux serveurs existants ; ne pas modifier `main` sans vérifier avec la discussion « rendu 3D » (fichiers `facade.js`, `roofs.js`, éclairage).

---

## 1. Où on en est

- **Le produit vit dans ce dépôt (`lille-3d`, branche `odyssee`).** L'ancienne appli Next.js (`odyssee-ecole-des-quetes`) ne sert plus pour la démo.
- **Prévisualisation en ligne** (protégée par la connexion Vercel) : https://lille-3d-git-odyssee-andre-s-projects-d9b343a8.vercel.app
- **Testé de bout en bout dans Chrome** (`npm run test:flow`) : monde → vol → fiche → agents → Conseil + vote téléphone → conséquence → profil. Aucune erreur JS.
- **Interface = provisoire.** Les maquettes GPT arrivent ; elles remplaceront `src/odyssee/hud.js` + `odyssee.css` sans toucher à la logique.

| Fichier | Rôle |
| --- | --- |
| `src/odyssee/quests.json` | 13 quêtes, 5 types (Enquêter, Construire, Arbitrer, Rassembler, Transmettre), agents, rôles. Seule la Deûle est jouable. |
| `src/odyssee/index.js` | La boucle (état, enchaînement des phases). |
| `src/odyssee/hud.js`, `odyssee.css` | Tout l'affichage. |
| `src/odyssee/beacons.js` | Balises lumineuses, entrée en zone, recalage de la Deûle sur la berge. |
| `src/odyssee/world.js` | Agents sur le chantier, conséquence construite dans la ville. |
| `src/odyssee/flight.js` | Vol cinématique (touche `P`). |
| `api/agents.js`, `api/votes.js` | Fonctions serveur (Vercel ; servies aussi par `vite dev` et `vite preview`). |
| `vote.html`, `src/vote.js` | Page téléphone du Conseil. |
| `tools/` | `bake-osm` (ville hors ligne), `flow-test`, `bench`, `render-video` (vol), `render-film` + `film-shots.json` (plans du film). |
| `ops/upcloud/setup.sh` | Installation complète de la machine GPU (appli + navigateur distant + rendus). |

## 2. Décisions prises (ne pas rouvrir)

1. **Une seule boucle pour toutes les quêtes** : Comprendre → Décider → Construire → Conséquence. Un écran = une question.
2. **L'IA fait le travail, ne décide jamais** : le plan s'arrête sur `decision_required`, le Conseil tranche.
3. **Mode Odyssée par défaut** : voiture, trafic, heure et aide clavier cachés (`?libre=1` pour les retrouver). Le jury doit voir une école, pas un jeu de conduite.
4. **Scénario écrit par défaut, IA en direct en option** (`ODYSSEE_LIVE_AI=true` + `ANTHROPIC_API_KEY`) : la démo ne peut pas planter sur scène.
5. **Ville pré-téléchargée** : la démo ne dépend ni d'OpenStreetMap ni du wifi.
6. **Équité** : un écran par équipe suffit, on n'évalue jamais la quantité produite par l'IA. Argument à garder dans le pitch.
7. **« Bring your own agent »** : vision (slide), pas dans le MVP de cette nuit.

## 3. Opérations à faire (dans l'ordre)

### 3.1 Machine GPU UpCloud — appli fluide + rendus 4K

**Pourquoi** : le serveur calcule la 3D sur un GPU pro, l'ordinateur de démo ne reçoit qu'un flux vidéo (navigateur distant **neko**, WebRTC). Même machine pour rendre les plans 4K du film.

**Quelle machine** : **NVIDIA RTX Pro 6000** (le « top » pour ce besoin). Ne PAS prendre H100/B200/B300 : ce sont des GPU de calcul IA, sans encodeur vidéo matériel ni pipeline graphique adaptés au rendu et au streaming. 1 seul GPU suffit (un navigateur n'en utilise qu'un) ; prendre plus n'accélère pas.

Étapes (console UpCloud, https://hub.upcloud.com) :
1. André se connecte lui-même (mot de passe jamais saisi par une IA).
2. Créer un serveur : *Cloud Servers → Deploy* → zone la plus proche de Lille (Francfort `de-fra1` ou Amsterdam `nl-ams1`, sinon celle qui a des RTX Pro 6000) → plan **GPU RTX Pro 6000** → modèle **GPU Ubuntu** → clé SSH d'André. **Montrer le prix horaire à André et attendre son « oui » avant de cliquer Deploy.**
3. Pare-feu : ouvrir TCP 8080, TCP 8090, UDP 52000-52100.
4. **Le plus simple** : dans le champ *Initialization script* de la page de création, coller seulement cette URL (UpCloud télécharge et exécute le script au premier démarrage) :
   `https://raw.githubusercontent.com/andrecng/lille-3d/odyssee/ops/upcloud/setup.sh`
   Suivi : `ssh root@IP tail -f /var/log/odyssee-setup.log` (15-25 min). Mot de passe neko : `ssh root@IP cat /root/neko-password.txt`.
   Sinon, à la main dans la console web du serveur (ou SSH), en root :
   ```bash
   curl -fsSL https://raw.githubusercontent.com/andrecng/lille-3d/odyssee/ops/upcloud/setup.sh | NEKO_PASSWORD='choisir-un-mot-de-passe' bash
   ```
5. Vérifier : `http://IP:8080` → connexion neko → dans le Chrome distant ouvrir `http://127.0.0.1:4173/?quality=high&perf=1`. Objectif : 60 FPS, p95 < 20 ms.
6. Rendus du film : commande affichée à la fin du script (`render-film`). Fichiers sur `http://IP:8090/film/`.
7. **Éteindre le serveur après les rendus** (facturé à l'heure) et le rallumer dimanche matin pour la démo.

**Plan B obligatoire** : si le flux saccade sur le wifi du lieu, on joue l'appli en local sur le PC de démo (elle tourne aussi sans serveur). Toujours avoir l'URL Vercel publique + la vidéo de secours sur clé USB.

**Si neko coince** : la doc est https://neko.m1k1o.net (images `nvidia-*`). Vérifier `docker logs neko`, l'IP publique (`NEKO_WEBRTC_NAT1TO1`) et les ports UDP.

### 3.1 bis Alternative retenue cette nuit : Google Colab (sans UpCloud)
Ouvrir https://colab.research.google.com/github/andrecng/lille-3d/blob/odyssee/ops/colab/odyssee-rendus.ipynb → type d'exécution GPU (A100/L4) → Tout exécuter. Résultats dans Drive `Odyssee-rendus/` : `osm.zip` (à dézipper dans `public/` puis commit) et les 6 plans `.mp4`. Colab ne sert pas pour la démo en direct (pas fait pour héberger un flux) : la démo se joue sur le PC.

### 3.2 Publier
- `npm run bake` (sur une machine avec internet, ou le serveur UpCloud) → commit `public/osm/`.
- Fusionner `odyssee` dans `main` **après** avoir vérifié avec la discussion qui travaille sur le rendu (`facade.js`, `roofs.js`, éclairage). Conflits possibles seulement dans `src/main.js` et `src/osm.js` (quelques lignes).
- L'URL de production `lille-3d.vercel.app` est publique : c'est celle-là pour les téléphones du jury.
- Votes : stockés en mémoire du serveur (suffisant pour une démo). Plus solide : un projet Supabase dédié (demander à André, peut être payant).

### 3.3 Mesurer
`npm run bench` sur le PC de démo, en 1920×1080 : noter FPS et à-coups par qualité dans la section 6.

---

## 4. Le film (2 minutes, sans son, pour le pitch)

### Direction artistique
- **Ton** : documentaire lumineux, pas de science-fiction. Lille réelle à l'heure dorée, briques, ardoises, la Deûle.
- **Règle d'or** : on ne doit jamais sentir « le jeu vidéo ». Donc : plans larges et lents, focales longues (fov 40-50), aucune interface de jeu, aucun personnage 3D en gros plan, grain fin + léger flou de profondeur au montage, étalonnage chaud.
- **Mélange** : plaques 3D 4K (rendues par `render-film`) + motion design typographique par-dessus (titres serif, texte blanc cassé, accents or `#e8c478`, fondus lents) + séquences d'interface recréées proprement (Conseil, votes, constellation).
- **Rythme** : un message par plan, 3 à 4 s de lecture par phrase. Gros texte lisible au vidéoprojecteur.
- **Référence fournie par André** : https://claude.ai/artifact/BkA6dzdGMx796WymCFpRyZ (à regarder pour le rythme et la typographie).

### Plans 3D (déjà définis dans `tools/film-shots.json`)
| Plan | Durée | Contenu |
| --- | --- | --- |
| 01-aube-grandplace | 8 s | Descente aérienne lente sur la Grand'Place, heure dorée |
| 02-rue-vieille-bourse | 6 s | Travelling au niveau de la rue vers la Vieille Bourse |
| 03-balises-crepuscule | 8 s | Vue haute, les balises de quêtes s'allument sur la ville |
| 04-deule-agents | 8 s | Orbite sur la Deûle, les agents lumineux au travail |
| 05-deule-consequence | 8 s | Même lieu, pontons construits (option A) |
| 06-depart-lille | 10 s | Grand recul jusqu'à voir toute la ville (fin) |

### Découpage (texte à l'écran = pitch amélioré)
| Temps | Image | Texte |
| --- | --- | --- |
| 0:00-0:10 | Noir, grain d'archive, usine (motion) | « 1913. » → « On invente l'école de demain. » → « Pour remplir les usines. » |
| 0:10-0:22 | Salle de classe en traits, rangs alignés | « Retenir. Calculer. Rendre la bonne réponse. » → « Un siècle plus tard, rien n'a changé. » |
| 0:22-0:34 | Curseur qui écrit seul, texte qui se génère | « Aujourd'hui, l'IA rédige, calcule, code, conçoit. » → « Souvent mieux que nous. » |
| 0:34-0:42 | Noir, une seule ligne | « Alors, à quoi sert l'école ? » |
| 0:42-0:52 | **Plan 01** | Titre **ODYSSÉE** → « L'école des quêtes » |
| 0:52-1:02 | **Plan 03** | « Plus de cours. De vraies quêtes. » + 3 noms qui apparaissent : Rendre la Deûle baignable · Une cour d'école oasis · La première serre sur Mars |
| 1:02-1:14 | **Plan 04** | « Chaque équipe a ses agents IA. » → « Ils font tout le travail. » → « Sauf décider. » |
| 1:14-1:28 | Interface Conseil recréée + téléphones qui votent | « Le choix revient aux élèves. Ensemble. » |
| 1:28-1:40 | **Plan 05** | « Leur décision change la ville. » → « La promo suivante en hérite. » |
| 1:40-1:50 | Constellation des compétences | « Pas de note. Questionner. Décider. Coopérer. Persévérer. » |
| 1:50-2:00 | **Plan 06** | « It's the quest, not the result. » → « Et vous, quelle quête choisiriez-vous ? » + logo |

### Montage
- Outil au choix de l'équipe (CapCut, Premiere, After Effects) ou composition HTML/Remotion par une IA avec le skill vidéo.
- Higgsfield : le connecteur branché ici est en **lecture seule** ; pour générer les séquences d'archive (usine 1913, classe), il faut le connecteur complet : https://higgsfield.ai/mcp?tab=claude (abonnement à voir par André). Sinon : illustrations au trait animées en motion design, ça marche aussi.
- Export : 3840×2160, 60 i/s (ou 30), H.264 haute qualité + une version 1080p légère pour la présentation.

## 5. Le pitch (version améliorée)

**Battle (1 min problème + solution, puis 2 min démo)**
> « En 1913, on a inventé l'école de demain pour remplir les usines. Aujourd'hui, l'IA rédige, calcule et code mieux que nous. Alors à quoi sert l'école ?
> Notre réponse : Odyssée, l'école des quêtes. Les élèves mènent de vraies quêtes dans leur ville. Des agents IA font tout le travail, et s'arrêtent net à chaque vrai choix : c'est aux élèves de décider, ensemble. Pas de note : un profil de leur façon de penser. On vous montre. »

Démo (2 min, sans son) : Grand'Place → `P` vol vers la Deûle → Lancer → les agents s'arrêtent → **le jury vote avec son téléphone** (QR) → la Deûle change → profil.

**Finale (5 min)** : film (2 min) → démo en direct avec vote du jury (2 min) → modèle et suite (1 min) :
- **Qui paie** : licence par établissement payée par les collectivités (départements pour les collèges, régions pour les lycées) + quêtes sponsorisées (mairies, agences de l'eau, labos, entreprises).
- **Équité** : un écran par équipe, aucun abonnement par élève, on n'évalue jamais ce que produit l'IA.
- **Ouvert** : chaque élève, prof ou partenaire peut brancher son propre agent ; Odyssée fournit les quêtes, les décisions et la trace.
- **Phrase de fin** : « L'école de 1913 préparait à l'usine. Odyssée prépare à une vie faite de quêtes. Et vous, quelle quête choisiriez-vous ? »

Questions probables du jury et réponses courtes : *« Les élèves apprennent-ils encore les bases ? »* → les quêtes les mobilisent (mesurer, calculer un budget, argumenter) ; *« Et si l'IA se trompe ? »* → le rôle du Sceptique et le Conseil existent pour ça ; *« Les profs ? »* → ils deviennent maîtres de quête : ils choisissent les quêtes et animent le Conseil.

## 6. Journal (à compléter par qui reprend)

- **Quota (6 déc., 1 h 20)** : 32 cœurs max sur le compte → impossible de lancer les 10 serveurs 64 cœurs. Rien n'a été créé ni facturé.
- **Bloqué (6 déc., 0 h 35)** : le compte UpCloud est en essai. Les GPU sont verrouillés tant que le compte n'est pas passé en compte complet avec un paiement d'au moins 50 % du montant demandé par UpCloud. Seul André peut faire ce paiement. Prix vus : RTX Pro 6000 à 1,65 €/h (1 GPU, 16 cœurs, 80 Go). Zone proposée par défaut : FI-HEL2 (Helsinki).
- [ ] Machine UpCloud créée (type, zone, prix/h) :
- [ ] `setup.sh` passé sans erreur :
- [ ] Démo via neko : FPS / p95 / ressenti :
- [ ] Plans du film rendus (liens) :
- [x] Ville hors ligne : faite automatiquement à chaque build Vercel (`prebuild`), 72 zones vérifiées en ligne (`/osm/index.json`). Plus besoin de commit `public/osm/`.
- Colab (6 déc., 1 h) : bake OK. Mais Chrome n'accède pas au GPU T4 de Colab (pas de pilote graphique dans le conteneur) → rendu logiciel, ~2 min pour la 1re image : trop lent pour 6 plans. **À faire : rendre les plans sur le Mac d'André (vrai GPU)** : `npm run build && npx vite preview --port 4173 &` puis `node tools/render-film.mjs http://localhost:4173 --fps=30` (compter ~30-60 min).
- [ ] `odyssee` fusionné dans `main` :
- [ ] `npm run bench` sur le PC de démo :
- Problèmes rencontrés :

## 7. Séquences générées avec Higgsfield (budget 20 €)

Rôle : couvrir ce que la 3D ne sait pas faire (l'archive, les élèves, la vraie baignade), pour que le film ne paraisse jamais « jeu vidéo ».
Règles : 16:9, 5 s par plan, modèle `auto`, générer en 1080p puis `upscale_video` en 4K. Pas de personnes réelles ni de marques. Élèves vus de dos ou visages flous. **Toujours `estimate_video_cost` et montrer le prix à André avant de générer.** Ordre de priorité si le budget manque : H1, H4, H5, H6, H2, H3.

| Plan | Place dans le film | Prompt (anglais, meilleur rendu) |
| --- | --- | --- |
| H1 | 0:00-0:05 « 1913. » | Black and white archival film footage from 1913, wide shot inside a textile mill in northern France, long rows of looms, workers seen as silhouettes, dust floating in light beams from tall factory windows, heavy film grain, gate weave and flicker, very slow push-in, no text |
| H2 | 0:05-0:12 « Pour remplir les usines » | Sepia archival film, 1910s schoolroom, rows of identical wooden desks, children seen from behind writing in unison, arithmetic on a chalkboard, strict symmetry, film grain, static camera, no text |
| H3 | 0:12-0:22 « Un siècle plus tard, rien n'a changé » | Present-day classroom with the same rigid rows of desks, students seen from behind facing a whiteboard, cold fluorescent light, muted colours, slow lateral dolly, documentary realism, no text, no logos |
| H4 | 0:22-0:34 « L'IA rédige, calcule, code » | Macro shot of a dark screen where lines of text and code write themselves rapidly, warm golden glow, shallow depth of field, reflections, cinematic, no readable words, no logos |
| H5 | 1:14-1:28 « Le choix revient aux élèves » | Group of teenagers around a wooden table in a bright modern room, debating with energy, one raises a hand, others hold phones to vote, golden hour light through windows, handheld documentary style, faces softly out of focus, no logos |
| H6 | 1:28-1:40 « Leur décision change la ville » | People swimming and sitting on a wooden pontoon in a calm urban canal of a northern French brick city on a summer evening, warm golden light, children laughing, documentary realism, slow drone descent, no text |

Montage : H1-H4 puis plan 3D 01 (titre ODYSSÉE) ; H5 entre l'interface du Conseil et le plan 3D 05 ; H6 juste après le plan 3D 05 (la 3D montre le projet, H6 montre la vie qu'il crée).
