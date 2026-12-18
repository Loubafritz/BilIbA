# Règles pour les IA (et humains) qui travaillent sur Biliba

Plusieurs personnes font travailler leur IA sur ce dépôt **en même temps**.
Le danger n°1 : une IA qui part d'une **vieille copie** d'un fichier et la réécrit
par-dessus le travail des autres (jeux effacés, correctifs perdus).
Ces règles sont vérifiées automatiquement par la CI (`Biliba Guard`) : une PR qui
les enfreint ne peut pas être fusionnée.

## 1. Toujours partir de la dernière version de `main`

Avant de commencer **et** avant chaque push :

```bash
git fetch origin main
git merge origin/main
```

- En cas de conflit : **garde le travail des deux côtés**. Ne choisis jamais
  « ma version » en bloc sur `index.html`, `hub/`, `cs-source/` ou `README.md`.
- Ne colle jamais un fichier entier venant d'une conversation, d'un zip ou d'une
  ancienne branche : **relis le fichier actuel** et fais des modifications ciblées.
- Une branche = une PR courte. Fusionne vite, ne garde pas une branche des jours.

## 2. Créer un nouveau jeu = un nouveau dossier `games/<id>/` (sans toucher au cœur)

Le hub découvre **tout seul** les dossiers de `games/` présents sur `main`.
Il ne faut **PAS** modifier `index.html`, `hub/`, `cs-source/`, `version.json`
ni la version du hub. La PR ne doit toucher **que** `games/<id>/`.

### Étapes

1. `git fetch origin main && git merge origin/main`
2. `cp -r games/_template games/<id>` — id : minuscules, chiffres, tirets, 2–32 caractères,
   ne commence pas par `_`, et différent de `cs rb tt bp bl gm pc kr fg hub`.
3. Remplir `games/<id>/game.json` :
   ```json
   { "id": "<id>", "name": "Nom du jeu", "short": "Nom court", "genre": "Arcade",
     "desc": "Une phrase (160 car. max).", "emoji": "🚀", "players": "1–4",
     "multiplayer": true, "categories": ["p2p", "fun"], "accent": "#FF5A36",
     "accentSoft": "#FFE9DF", "version": "1", "entry": "index.html", "author": "Pseudo" }
   ```
   `"id"` doit être **exactement** le nom du dossier. `"art": "art.svg"` (facultatif) =
   vignette SVG 280×160 sans `<script>`. Augmenter `"version"` à chaque modification du jeu.
4. Écrire le jeu dans `games/<id>/index.html` (un seul fichier HTML autonome conseillé) :
   - inclure `<script src="../_sdk/biliba-game.js"></script>` ;
   - toutes les ressources restent **dans le dossier** (chemins relatifs, pas de `../` sauf le SDK) ;
   - clés `localStorage` préfixées par l'id du jeu ;
   - un bouton « Retour » qui appelle `BILIBA.returnToHub()`.
5. Multijoueur avec le SDK (l'**hôte** calcule la partie, les **clients** envoient leurs entrées) :
   ```js
   BILIBA.onParty(p => { /* p.role: 'SOLO'|'HOST'|'CLIENT', p.myCid, p.players[{cid,name,isHost}] */ });
   // HÔTE (~15 fois/s)          // CLIENT
   BILIBA.sendState(etat);       BILIBA.on('state', etat => { /* afficher */ });
   BILIBA.on('input', (cid, i) => { /* appliquer */ });   BILIBA.sendInput({ x, y });
   BILIBA.sendEvent({ ... }); BILIBA.on('event', (ev, cid) => {}); BILIBA.on('peerLeft', cid => {});
   BILIBA.result(score, { label: 'pts' });   // record affiché sur la carte du hub
   ```
   Le jeu doit aussi marcher en `SOLO` (ouvert seul ou sans salon).
6. Tester : ouvrir `games/<id>/index.html` directement (mode SOLO), puis le site avec
   `?bgdev=<id>` (la carte apparaît dans le menu, lançable en salon).
7. `node tools/biliba-check.js --base origin/main` → ✅, puis PR.

Exemple complet et commenté : `games/_template/index.html`. Guide détaillé : `games/README.md`.

## 3. Modifier le cœur (hub, salon, CS:Source, jeux historiques)

- Modifications **ciblées** uniquement (jamais de réécriture complète d'un gros fichier).
- Change la version avec l'outil (il met à jour tous les fichiers d'un coup) :
  `node tools/bump-version.js v28.XX "Titre"` puis complète l'entrée du changelog
  dans `README.md`.
- Ne supprime aucun jeu, aucun fichier, aucune entrée de changelog.
  Suppression voulue → l'ajouter dans `tools/allowed-deletions.txt` et l'expliquer.
- Nouveau jeu ajouté au cœur (déconseillé) → l'ajouter dans `tools/protected.json`.

## 4. Avant de pousser / d'ouvrir une PR

```bash
git fetch origin main && git merge origin/main
node tools/biliba-check.js --base origin/main
```

Le contrôle doit afficher ✅. Il vérifie : branche à jour, syntaxe JS de tous les
scripts, versions cohérentes, jeux et blocs protégés toujours présents, fichiers
non supprimés, fichiers cœur non « rétrécis », changelog intact, jeux plugins
valides, aucun secret en clair.

## 5. Sécurité

- **Ne JAMAIS écrire de mot de passe, clé ou secret en clair** dans le dépôt
  (`index.html`, `hub/`, `cs-source/`, `games/`, `version.json`, `README.md`, Releases).
- Garder intact le bloc chiffré `/*__HUB_LOCK_CFG_START__*/ … /*__HUB_LOCK_CFG_END__*/`.
- Pas d'information privée (pseudos réels, emails, URL internes) dans le changelog.

## 6. Le reste du contrat

Les règles détaillées du projet (parité Solo / Hôte / Client, architecture,
jeux à préserver) sont dans `README.md`, section « Contrat de continuité ».
