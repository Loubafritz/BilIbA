# Ajouter un jeu à Biliba (jeux « plugins »)

Un jeu = **un dossier** `games/<id>/`. Le hub le trouve tout seul après la fusion
dans `main` : aucune modification de `index.html`, `hub/` ou `cs-source/`, et pas
besoin de changer la version du hub. Deux personnes peuvent donc ajouter chacune
leur jeu en même temps sans jamais se marcher dessus.

## En 4 étapes

1. Copier le modèle : `cp -r games/_template games/mon-jeu`
   (id : minuscules, chiffres et tirets, 2 à 32 caractères ; ne commence pas par `_`).
2. Remplir `games/mon-jeu/game.json` :

   ```json
   {
     "id": "mon-jeu",
     "name": "Mon Super Jeu",
     "short": "Super Jeu",
     "genre": "Arcade",
     "desc": "Une phrase qui donne envie (160 caractères max).",
     "emoji": "🚀",
     "players": "1–4",
     "multiplayer": true,
     "categories": ["p2p", "fun"],
     "accent": "#FF5A36",
     "accentSoft": "#FFE9DF",
     "version": "1",
     "entry": "index.html",
     "art": "art.svg",
     "author": "Pseudo"
   }
   ```

   - `art` (facultatif) : vignette SVG 280×160 dans le dossier (sans `<script>`).
     Sans `art`, le hub dessine une vignette avec `emoji` et `accent`.
   - `version` : à augmenter quand tu modifies le jeu (évite le cache du navigateur).
   - `multiplayer: false` → le jeu se lance en solo même quand on est en salon.
3. Écrire le jeu dans `games/mon-jeu/index.html` en incluant le SDK :
   `<script src="../_sdk/biliba-game.js"></script>`.
   Tout ce dont le jeu a besoin (images, sons, scripts) reste **dans son dossier**
   (chemins relatifs). Les sauvegardes `localStorage` doivent avoir un préfixe
   propre au jeu (ex. `monjeu_save`).
4. Vérifier puis ouvrir une PR qui ne touche **que** `games/mon-jeu/` :

   ```bash
   git fetch origin main && git merge origin/main
   node tools/biliba-check.js --base origin/main
   ```

## Tester avant la fusion

- Ouvrir directement `games/mon-jeu/index.html` : le jeu tourne en mode SOLO.
- Dans le hub : ajouter `?bgdev=mon-jeu` à l'adresse du site (ex. avec un serveur
  local `npx serve .` → `http://localhost:3000/?bgdev=mon-jeu`). La carte du jeu
  apparaît dans le menu et peut être lancée en salon multi.

## Le SDK `BILIBA` (multijoueur via le Salon Biliba)

| Appel | Rôle |
| --- | --- |
| `BILIBA.onParty(fn)` | `fn(party)` à chaque changement du salon. `party = { role: 'SOLO'｜'HOST'｜'CLIENT', myCid, myNick, players: [{ cid, name, isHost }] }` |
| `BILIBA.isHost()` / `isClient()` / `isSolo()` | Rôle actuel |
| `BILIBA.sendState(obj)` | **Hôte** → tous les clients (10–20 fois/s max, objets petits) |
| `BILIBA.on('state', fn)` | **Client** : `fn(state)` reçu de l'hôte |
| `BILIBA.sendInput(obj)` | **Client** → hôte (ses touches / sa position) |
| `BILIBA.on('input', fn)` | **Hôte** : `fn(cid, input)` |
| `BILIBA.sendEvent(obj)` / `on('event', fn)` | Messages ponctuels (hôte → tous, client → hôte) |
| `BILIBA.on('peerLeft', fn)` | Un joueur a quitté le salon |
| `BILIBA.result(score, { label, higherIsBetter })` | Enregistre un record affiché sur la carte du jeu |
| `BILIBA.returnToHub()` | Retour au menu Biliba |

Principe conseillé : **l'hôte calcule la partie** (score, ennemis, chrono) et
envoie l'état ; chaque client bouge son personnage localement et envoie ses
entrées. Le modèle `games/_template/` montre exactement ça en ~100 lignes.

Quand l'hôte du salon lance le jeu depuis le menu, tous les joueurs du salon
l'ouvrent automatiquement.
