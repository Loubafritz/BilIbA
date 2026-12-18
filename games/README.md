# Ajouter un jeu à Biliba (jeux « plugins »)

Un jeu = **un dossier** `games/<id>/`. Le hub le trouve tout seul après la fusion
dans `main` : aucune modification de `index.html`, `hub/` ou `core/`, et pas
besoin de changer la version du hub. Depuis la v1, **tous** les jeux de Biliba sont
rangés ainsi (CS:Source, Roulé-Boulé, Turbo Tacot… sont dans `games/`). Deux personnes peuvent donc ajouter chacune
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
   - `order` (facultatif) : place dans le menu (CS 5, Roulé-Boulé 10… ; défaut 100).
   - `adminOnly: true` (facultatif) : jeu réservé aux administrateurs (ex. `fall-guys`).
   - `direct: true` (facultatif) : jeu autonome qui a son propre réseau ; le menu ouvre simplement sa page au lieu de le charger dans le salon (ex. `breachline`).
   - `spectate: false` (facultatif) : interdit le bouton « 👁️ Regarder » pour ce jeu (ex. `cs-source`).
     Par défaut, tout jeu multijoueur peut être regardé **sans rien coder** : le spectateur reçoit
     les états de l'hôte comme un client, avec `myCid` = le joueur regardé, et tout ce qu'il envoie
     est ignoré. `BILIBA.isSpectator()` permet de masquer des commandes à l'écran si besoin.
     Conseil : que l'hôte envoie l'état complet de la partie dans `sendState` (pas seulement ce qui
     change), pour qu'un spectateur qui arrive en cours de route voie tout de suite la partie.
   - `challenges` (facultatif) : défis du jour propres au jeu,
     `[{ "id": "5_etoiles", "title": "⭐ 5 étoiles", "desc": "…", "target": 5, "badge": "⭐ Étoilé" }]`
     (l'id devient `mon-jeu:5_etoiles` ; le jeu le fait avancer avec `BILIBA.challenge('5_etoiles', 1)`).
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
| `BILIBA.sendEvent(obj, { to: cid })` / `sendEventTo(cid, obj)` | Hôte → un seul joueur |
| `BILIBA.result(score, { label, higherIsBetter })` | Record affiché sur la carte du jeu, et envoyé au classement cloud (tableau `best`) |
| `BILIBA.submitRecord(tableau, valeur, { label, higherIsBetter })` | Record dans le classement cloud (`records/plugins/<id>/<tableau>`) |
| `BILIBA.worldRecords` / `on('records', fn)` | Records mondiaux connus (pour un fantôme, un « WR à battre ») |
| `BILIBA.challenge(id, n)` | Fait avancer un défi du jour (du hub, ex. `pc_serve`, ou du jeu) |
| `BILIBA.addProgress({ crown })` | Qualification (+ couronne) sur le compte, comme Roulé-Boulé |
| `BILIBA.storage.get/set/remove/getJSON/setJSON` | `localStorage` déjà préfixé par l'id du jeu |
| `BILIBA.loadData()` / `BILIBA.saveData(obj)` | (v1.7) Progression du jeu rangée **dans le profil du joueur** (compte connecté = cloud, sur tous ses appareils ; invité = cet appareil). `loadData()` renvoie une promesse `{ ok, data, at, cloud, profile }` (`ok:false` sur un ancien hub : garder alors une copie locale). 250 Ko max, `saveData(null)` efface |
| `BILIBA.account` | `{ name, isGuest, isAdmin, elo, rank, badge, skin }` (aussi dans `party.account`) |
| `BILIBA.setSkin(nom)` | Skin préféré du joueur, partagé entre les jeux |
| `BILIBA.toast(msg)` / `setSummary(texte)` | Message du hub / résumé affiché sous le jeu dans le menu |
| `BILIBA.onLeave(fn)` | Appelé juste avant la fermeture du jeu (sauvegarde, nettoyage) |
| `BILIBA.returnToHub()` | Retour au menu Biliba |

Principe conseillé : **l'hôte calcule la partie** (score, ennemis, chrono) et
envoie l'état ; chaque client bouge son personnage localement et envoie ses
entrées. Le modèle `games/_template/` montre exactement ça en ~100 lignes.

Quand l'hôte du salon lance le jeu depuis le menu, tous les joueurs du salon
l'ouvrent automatiquement.

## Sur le réseau

Tous les jeux partagent **un seul canal** du salon (`core/net.js`) : états et entrées
`{ _bg: <id>, d }`, événements `{ type: 'BG_EVENT', gid: <id>, ev }`, et le lancement
`HUB_LAUNCH 'plugin:<id>'`. Le SDK s'en occupe : ton jeu ne voit que `sendState`,
`sendInput`, `sendEvent`.

## Liste officielle et dépôt privé

Le hub trouve les jeux de deux façons : la liste `games/index.json` (jeux du site,
marche toujours, même si le dépôt GitHub est privé) et l'API GitHub (dossiers
présents sur `main`, quand le dépôt est public). Si le dépôt est privé, ajoute aussi
l'id de ton jeu dans `games/index.json`.

## Jeux historiques

Les jeux d'avant la v1 (`turbo-tacot`, `bouee-prout`, `roule-boule`, `guimauves`,
`panique-cuisine`, `kofi-rythmique`) gardent leur code d'origine : l'adaptateur
`games/_sdk/biliba-legacy.js` traduit leur ancien protocole vers le SDK.
**N'utilise pas cet adaptateur pour un nouveau jeu.** `cs-source` et `fall-guys`
ont chacun un petit pont (`cs-core-bridge.js`, `fg-bridge.js`).

