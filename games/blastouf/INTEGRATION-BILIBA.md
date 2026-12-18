# Blastouf dans BilIbA

> **Biliba v1 :** cette page décrit l'ancien hub. Dans `biliba-game`, le jeu est dans `games/blastouf/` et passe par le SDK : rien à modifier dans le hub (voir la section 8 de `REPRENDRE-LE-PROJET-IA.md`).

Blastouf suit le même format que Kartouche, Turbo Tacot et Roulé-Boulé. Tous ses messages utilisent le préfixe `BF_`.

## 1. Fichiers

Copie `index.html` dans `blastouf/index.html` à la racine du dépôt, à côté de `kartouche/`. Le fichier `three.min.js` du zip ne sert que hors ligne (le jeu charge Three.js r128 depuis cdnjs et se rabat sur ce fichier s'il n'a pas Internet).

Le jeu fonctionne aussi seul, hors du Hub. Dans ce cas il démarre en Solo et le bouton « 🕹️ Retour BilIbA » reste caché.

## 2. Ce que le jeu attend du Hub

Le Hub charge la page dans une iframe `srcdoc`, comme pour Kartouche. Avant le chargement, il injecte `window.__BF_LS__` avec `getItem`, `setItem` et `removeItem`. Chaque écriture renvoie au parent `BF_STORAGE_SET {key,value}`, chaque suppression `BF_STORAGE_REMOVE {key}`.

Clés de stockage : `blastouf-sel` (mode, carte, skin, arme, options, réglages) et `blastouf-stats` (parties, victoires, K.O., XP).

## 3. Messages

### Du jeu vers le Hub (`window.parent.postMessage`)

| Message | Quand |
|---|---|
| `BF_NET_READY` | Au chargement. Le Hub répond avec `BF_PARTY_STATE`. |
| `BF_RETURN_HUB` | Clic sur « Retour BilIbA ». |
| `BF_MATCH_FINISHED {mode,game,map,won,kills,deaths,skin}` | À la fin d'une partie. |
| `BF_SEND_STATE {state}` | Hôte seulement, environ 20 fois par seconde. `state._bf = 1`. |
| `BF_SEND_INPUT {input}` | Client seulement, environ 20 fois par seconde. `input._bf = 1`. |
| `BF_BROADCAST_EVENT {ev}` | Hôte vers tous. `ev.type = 'BF_EVENT'`. |
| `BF_SEND_PEER_EVENT {cid,ev}` | Hôte vers un client. `ev.type = 'BF_EVENT'`. |
| `BF_SEND_HOST_EVENT {ev}` | Client vers hôte. `ev.type = 'BF_EVENT'`. |

### Du Hub vers le jeu (`iframe.contentWindow.postMessage`)

`BF_PARTY_STATE {party}`, `BF_HOST_INPUT {cid,input}`, `BF_HOST_EVENT {cid,ev}`, `BF_CLIENT_STATE {state}`, `BF_CLIENT_EVENT {ev}`, `BF_PEER_LEFT {cid,name,reason,msg}`.

`party` a le même format que pour Kartouche et Turbo Tacot (`role`, `roomCode`, `myCid`, `myNick`, `players`).

## 4. Fonctionnement en ligne

- **Hôte.** Il choisit le mode, le format (1v1 à 5v5), la carte et les options de partie, puis lance pour tout le salon (10 joueurs maximum). Les équipes sont faites en alternant les joueurs. Si les bots sont activés, ils complètent les places vides ; sinon on joue seulement entre humains. L'hôte simule les bots, les dégâts, les projectiles (tomates, bombes à eau), les drapeaux, la colline, les bonus et les scores.
- **Client.** Il choisit son skin et son arme principale, puis attend l'hôte. Il simule son propre déplacement et ses tirs (aucune latence à la visée) : il envoie sa position, et prévient l'hôte de chaque touche (`hit`) ou projectile (`proj`). L'hôte vérifie la distance et plafonne les dégâts.
- **Instantané.** Joueurs, projectiles, drapeaux, colline, bonus, chrono, scores et traînées de tirs, environ 20 fois par seconde.
- **Départ d'un joueur.** Si un joueur quitte la partie, son personnage devient un bot chez l'hôte.
- **Pause.** En ligne, la pause affiche seulement le menu : la partie continue.
- **Stand de tir.** Réservé au solo.
- **Mode Bombe et économie.** L'hôte gère la bombe, l'argent et les achats. Le client envoie `plant`, `defuse` (quand il a fini de maintenir E) et `buy {it}` ; l'hôte vérifie et répond `bought {it,m}`. L'instantané contient la bombe (`bm`), le camp attaquant (`at`), le temps de manche (`rt`) et, pour chaque joueur, argent, gilet et pince. Les marquages passent par `ping`.
- **Grenades.** Bombe à eau, fumigène et flash passent par le même message `proj` ; l'hôte les simule et envoie `boom {w,o,x,y,z}` à tous. Chaque client calcule lui-même son nuage de fumée et s'il est aveuglé par un flash.
- **Raccourcis.** Le jeu bloque déjà Ctrl/Cmd + D (et les autres touches de jeu) en phase de capture, comme le CS de BilIbA, et passe en plein écran avec `navigator.keyboard.lock` au lancement d'une partie (option dans Réglages). Dans le Hub, l'iframe doit avoir `allow="fullscreen; keyboard-map"` pour que le plein écran marche.

J'ai testé ce fonctionnement avec deux iframes reliées par un faux Hub (hôte et client) en Match à mort, Capture du drapeau, Élimination et Escalade d'armes : la partie va jusqu'au bout chez les deux, les K.O. du client comptent, les skins, les ramassages d'armes et la fin de partie passent d'un jeu à l'autre.

## 5. À ajouter dans le Hub (le jour de l'intégration)

Recopier le bloc Kartouche en changeant `KT`/`kartouche` en `BF`/`blastouf` :

1. **`index.html`** : un bloc `<div id="bfRoot"><div id="bfTopBar">…</div><div id="bfMount"></div></div>` et une carte de jeu dans le Hub.
2. **`hub/style.css`** : reprendre les règles `#ktRoot`, `#ktMount` et `#ktTopBar` en version `bf`.
3. **`hub/hub-controller.js`** :
   - `const BF_STORAGE_KEYS = ['blastouf-sel','blastouf-stats'];`
   - un objet `BLASTOUF` copié de `KARTOUCHE`, avec `fetch('blastouf/index.html')`, `window.__BF_LS__` et des messages `BF_…`. Le jeu a déjà son bouton Retour (`#hubb`).
   - dans le grand `addEventListener('message')`, les branches `BF_STORAGE_SET` et `BF_STORAGE_REMOVE` (clés qui commencent par `blastouf-`), ainsi que `BF_MATCH_FINISHED`, `BF_RETURN_HUB`, `BF_NET_READY`, `BF_SEND_STATE`, `BF_SEND_INPUT`, `BF_BROADCAST_EVENT`, `BF_SEND_PEER_EVENT` et `BF_SEND_HOST_EVENT`, avec `broadcastBfState` et `sendBfInputToHost`.
   - `launchBlastouf()`, `BLASTOUF.leave()` dans `openHub` et les autres `launch…`, le cas `ev.game === 'blastouf'` dans `onHostLaunchedGame`, et `pushPartyState()` quand le salon change.
   - `window.BF_BRIDGE = { BLASTOUF, onHostInput, onHostEvent, onClientEvent, onClientState, onPeerLeft }`.
4. **`cs-source/cs-engine.js`**, partout où `_kt` ou `KT_EVENT` est aiguillé vers `KT_BRIDGE` : la même chose avec `_bf`, `BF_EVENT` et `BF_BRIDGE`.
5. Respecter les règles du README de BilIbA : augmenter `GAME_VERSION`, mettre à jour `version.json` et le README, et lancer `node --check` sur les fichiers JS modifiés.
