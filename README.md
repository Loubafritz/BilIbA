# Biliba — Plateforme multi-jeux en ligne : CS:Source, Roulé-Boulé 3D, Turbo Tacot 3D, Bouée Prout 3D, Guimauves, Panique en Cuisine & Kofi Rythmique, multi P2P (`v1.8`)

> **Biliba v1** est la version réorganisée de Biliba (ancien dépôt `biliba`, jusqu'à `v28.19`) : un **cœur** commun (salon multi + comptes) et **tous les jeux** rangés dans `games/<id>/`, chacun chargé par le même système de jeux « plugins ».

- **Version actuelle** : `v1.8` (*Nouvelle adresse : loubafritz.github.io/biliba*).
- **Site** : `https://loubafritz.github.io/biliba/`
- **Dépôt GitHub** : `Loubafritz/biliba` (ancien nom `biliba-game` ; l'ancien site v28 est archivé sous `biliba-v28`)
- **Jeux** (tous dans `games/<id>/`, avec `game.json`, vignette `art.svg` et le SDK `games/_sdk/biliba-game.js`) :
  - **Counter-Strike: Source** (`games/cs-source/`) — FPS WebGL, 9 cartes, 8 modes, bots, Spectateur Pro, Forge 3D.
  - **Roulé-Boulé 3D** (`games/roule-boule/`) — course d'obstacles, 15 cartes, skin Kofi.
  - **Turbo Tacot 3D** (`games/turbo-tacot/`) — karts, 4 circuits, fantôme du record mondial.
  - **Bouée Prout 3D** (`games/bouee-prout/`) — descente de rapides en coop.
  - **Guimauves en bagarre** (`games/guimauves/`) — bagarre physique 3D.
  - **Panique en Cuisine** (`games/panique-cuisine/`) — cuisine en coop ou en Versus 2v2.
  - **Kofi Rythmique** (`games/kofi-rythmique/`) — jeu de rythme.
  - **Blastouf** (`games/blastouf/`) — FPS cartoon 3D jusqu'à 10 joueurs, premier jeu du menu.
  - (Fall Guys 3D et Breachline ont été retirés en v1.5.)

---

## 🧱 Architecture (v1)

```
index.html              structure du hub seulement (menu, salon, comptes, portail sécurisé)
core/version.js         version, identité du joueur (BILIBA_ME), site (BILIBA_SITE), BILIBA_UI
core/accounts.js        comptes, records, classement, défis du jour & badges (window.ACCOUNTS, window.CHALLENGES)
core/net.js             salon multijoueur P2P / relais cloud, indépendant de tout jeu (window.NET)
core/rejoin.js          retour automatique dans le salon après un rechargement
core/cloud-auth.js      connexion Firebase Authentication des comptes (jeton sur les écritures)
core/api.js             API unique window.BILIBA_CORE (alias de compatibilité : window.CS_BRIDGE) + démarrage du cœur
hub/hub-controller.js   le menu (grille, salon, compte, classement, admin, mises à jour)
hub/game-plugins.js     découverte et lancement des jeux games/<id>/, pont réseau jeu ↔ salon
hub/hub-extras.js       menu téléphone (onglets en bas), favoris, derniers jeux, amis
hub/hub-profiles.js     profils des joueurs (stats, dernière connexion), bouton « Regarder » (spectateur)
hub/admin-tools.js      outils admin : journal (window.BILIBA_LOG) et dépannage (salons / présences fantômes)
hub/style.css           styles du hub
games/index.json        liste officielle des jeux du site (marche aussi avec un dépôt privé)
games/_sdk/             biliba-game.js (SDK de tous les jeux) + biliba-legacy.js (adaptateur des jeux historiques)
games/_template/        modèle commenté pour créer un jeu
games/<id>/             un jeu = un dossier (game.json, index.html, art.svg, ses fichiers)
```

- **Un seul canal réseau** pour tous les jeux : états / entrées `{ _bg: <id>, d }`, événements `{ type: 'BG_EVENT', gid: <id>, ev }`, lancement `HUB_LAUNCH 'plugin:<id>'`. Le salon (`core/net.js`) ne connaît aucun jeu.
- **CS:Source** tourne dans son iframe comme les autres jeux ; `games/cs-source/cs-core-bridge.js` lui donne le salon et les comptes du hub (ses messages de jeu passent par le canal commun) et le cœur affiche son menu (salon, profil, classement) via `BILIBA_UI`.
- **Jeux historiques** (Turbo Tacot, Bouée Prout, Roulé-Boulé, Guimauves, Panique, Kofi) : leur code n'a pas été réécrit ; `games/_sdk/biliba-legacy.js` traduit leur ancien protocole `XX_…` vers le SDK. Mêmes clés `localStorage`, mêmes records cloud (`records/tt`, `records/bp`, `records/pc`), mêmes défis.
- **Aucun jeu à la racine** : tous les jeux sont dans `games/<id>/`. Chaque `games/<id>/index.html` s'ouvre aussi seul (mode SOLO).
- **Base Firebase partagée** avec l'ancien site : chaque salon public porte `site: 'biliba-game'` et chaque site n'affiche que les siens.

### SDK des jeux (`games/_sdk/biliba-game.js`) — résumé

| Appel | Rôle |
| --- | --- |
| `BILIBA.onParty(fn)`, `isHost()`, `isClient()`, `isSolo()` | Salon et rôle (`SOLO` / `HOST` / `CLIENT`) |
| `sendState` / `on('state')`, `sendInput` / `on('input')` | Hôte → clients, client → hôte |
| `sendEvent(ev, {to})`, `sendEventTo(cid, ev)`, `on('event')`, `on('peerLeft')` | Messages ponctuels |
| `result(score, opt)`, `submitRecord(tableau, valeur, opt)`, `submitRecord()` | Records (carte du jeu + classement cloud `records/plugins/<id>/`) |
| `worldRecords`, `on('records')` | Records mondiaux (fantômes / WR) |
| `challenge(id, n)`, `addProgress({crown})` | Défis du jour, couronnes / qualifications |
| `storage`, `account`, `setSkin()`, `toast()`, `setSummary()`, `onLeave()`, `returnToHub()` | Divers |

Détails : [`games/README.md`](games/README.md).

---

## ⚠️ Règles impératives pour la prochaine IA (Contrat de continuité)

> 🤝 **Plusieurs IA travaillent sur ce dépôt en parallèle.** Lis d'abord [`AGENTS.md`](AGENTS.md) (chargé automatiquement par Claude via `CLAUDE.md`) : toujours repartir de `main` à jour, jamais de réécriture complète d'un fichier depuis une vieille copie, et `node tools/biliba-check.js --base origin/main` doit être ✅ avant toute PR.
>
> 🎮 **Nouveau jeu ?** Crée simplement un dossier `games/<id>/` (voir [`games/README.md`](games/README.md)) : le hub le découvre tout seul, sans toucher à `index.html`, `hub/` ou `core/`, et sans changer la version.

1. **Version** : toute modification du cœur (`index.html`, `core/`, `hub/`, `games/cs-source/`) change la version avec `node tools/bump-version.js v1.X "Titre"` (met à jour `version.json`, `core/version.js`, `GAME_VERSION` de `games/cs-source/cs-engine.js`, `LOCAL_VER` du hub et les `?v=` d'`index.html`), puis complète le changelog ci-dessous.
2. **Changelog** : une entrée par version, **sans information privée** (mots de passe, règles internes d'administration, URL de base de données, pseudos réels).
3. **Aucun secret en clair** dans le dépôt ; garder intact le bloc chiffré `/*__HUB_LOCK_CFG_START__*/ … /*__HUB_LOCK_CFG_END__*/` et le portail sécurisé (`#hubDomainGate`, `#hubSecurityGate`, `window.HUB_LOCK`).
4. **Ne rien supprimer** (jeu, fichier, entrée de changelog) sans l'inscrire dans `tools/allowed-deletions.txt` et l'expliquer dans la PR. Les jeux et blocs protégés sont listés dans `tools/protected.json`.
5. **Architecture** : le salon (`core/net.js`) et les comptes (`core/accounts.js`) restent indépendants des jeux ; un jeu ne parle au cœur que par le SDK (ou, pour CS:Source, par `cs-core-bridge.js` et `window.BILIBA_CORE`). Pas de code propre à un jeu dans `hub/` ou `core/`.
6. **Parité Solo / Hôte / Client** sur tous les jeux : chaque jeu marche ouvert seul (SOLO), en hôte et en client ; l'hôte lance (`HUB_LAUNCH 'plugin:<id>'`), les clients suivent, `HUB_RETURN` ramène tout le monde au menu.
7. **Tester** avant de pousser : `node tools/biliba-check.js --base origin/main` (syntaxe, versions, jeux protégés, fichiers non supprimés…) et le banc de test `node tools/e2e/run.js all` (deux navigateurs, salon réel ; voir `tools/e2e/README.md`).
8. **Restructuration** (code déplacé d'un fichier à l'autre) : la déclarer dans `tools/restructure.json` (`allowShrink`, `movedMarkers`, `movedFiles`) et la vider une fois la PR fusionnée.

---

## 🛡️ Sécurité de la base (v1.3)

- Les comptes se connectent à **Firebase Authentication** (`core/cloud-auth.js`). La clé `PUBLIC_WEB_API_KEY` est la clé Web publique du projet : elle identifie le projet, elle n'est pas secrète, et `biliba-check` ne l'accepte que dans ce fichier.
- Les règles de la Realtime Database sont dans **`tools/firebase/database.rules.json`**. Pour les mettre en ligne : console Firebase → Realtime Database → onglet **Règles** → coller le fichier → **Publier**.
- La liste des admins pour la base est `arcade_hub_v26/admins/<uid>: true`. Le premier admin s'ajoute à la main dans la console (onglet Données) ; ensuite, promouvoir un joueur admin dans le Panel Admin l'ajoute automatiquement.
- À chaque modification des règles, les tester avec l'émulateur Firebase (`firebase emulators:start --only database`) avant de les publier.

## 🔐 Portail Sécurisé & Comptes Temps Réel (`#hubSecurityGate`, `#hubAcctModal`, `#hubBannedOverlay`)

- **Exécution En Ligne Uniquement (`#hubDomainGate`)** : Biliba fonctionne exclusivement sur `https://loubafritz.github.io`.
- **Chiffrement PBKDF2-HMAC-SHA256 (10 000 itérations)** : comparaison en temps constant (`ctEqual`), sel aléatoire 128 bits, **zéro mot de passe stocké en clair**.
- **Anti-Bruteforce & Mode Furtif** : avant déverrouillage, `<title>` affiche `Portail Sécurisé — Authentification` et `<body class="hub-locked">` masque intégralement le Hub et les jeux ; 5 tentatives erronées déclenchent un blocage progressif **30 s → 2 min → 5 min**.
- **Synchronisation Temps Réel (`EventSource` SSE + fallback polling)** : toute modification de statut (suspension, suppression, changement de rôle ou de politique d'accès) est appliquée **immédiatement** sur tous les clients connectés sans recharger la page, avec expulsion instantanée hors partie et affichage de l'écran dédié `#hubBannedOverlay`.

---

## 🕹️ Hub BilIbA Unifié (`#gameHub`), Comptes & Salon Multi P2P

- **Compte unifié dans BilIbA (`#hubAcctPill` & `#hubAcctModal`)** : Connexion / Création (Pseudo + Mot de passe sans email) / Profil unifié (ELO CS + Kills + K/D + 👑 Couronnes & 🏅 Qualifications Roulé-Boulé / Fall Guys + Records Turbo Tacot & Bouée Prout + Badges débloqués) / Export `.json` / Code `CSSP1` / Import / Auto-Export dossier (`PROFILE_AUTO_SYNC`).
- **Hub Plein Écran, Invitations 1-Clic & Défis/Badges (`#hubChallengesSection`, `#hubInviteToast`)** : interface plein écran sans marges latérales vides, bouton `📩 Inviter` sur chaque joueur en ligne avec toast temps réel (Rejoindre / Refuser), et 6 Défis du jour communs aux jeux qui débloquent des badges équipables visibles dans le profil, la liste en ligne et le Classement.
- **Salon Multi P2P partagé (`.hub-party-panel`)** : Créer un Salon (Public ou Code privé 4 chiffres), Rejoindre, Roster connecté avec badges de rang & ping, Chat du groupe, **alertes de départ/déconnexion temps réel (`LEAVE`, `PEER_LEFT`, `HOST_LEFT`, `beforeunload`, `#globalNetToast`)**. L'Hôte lance **Counter-Strike: Source**, **Roulé-Boulé 3D**, **Turbo Tacot 3D Online**, **Bouée Prout 3D Online** (ou l'ancien Fall Guys pour les Admins) et tous les potes suivent automatiquement (`HUB_LAUNCH` / `HUB_RETURN`) et jouent ensemble sans jamais perdre la room !

### Objets exposés sur `window` (v1)
- **`window.HUB_LOCK`** *(gelé)* : `isUnlocked()`, `lockNow()`, `openPwdModal()`, `onPolicyUpdated()`
- **`window.ACTIVE_GAME`** : `'hub'` ou `'plugin:<id>'` (ex. `'plugin:cs-source'`).
- **`window.ARCADE_HUB`** : `openHub(notifyParty)`, `leaveAllGames()`, `onHostLaunchedGame(ev)` (accepte aussi les anciens ids `cs`, `rouleboule`…), `onHostReturnedHub()`, `refreshAll()`, défis (`bumpChallenge`…).
- **`window.HUB_AP`** : menu (`launchGameById`, `registerGame`, `listGames`, `renderAll`…) ; cartes rangées par `"order"` (game.json).
- **`window.BILIBA_PLUGINS`** : jeux `games/<id>/` (`launch`, `leave`, `pushPartyState`, `pushRecords`…).
- **`window.BILIBA_CORE`** (alias **`window.CS_BRIDGE`**) : salon (`createPartyRoom`, `joinPartyRoom`, `getPartyState`, `broadcastGameState`, `sendGameInput`, `sendGameEvent`…), comptes (`login`, `register`, `getActiveAccount`, `getPlayerInfo`, `submitPluginRecord`, `bumpChallenge`…), `net`, `accounts`, `me`.
- **`window.NET`**, **`window.ACCOUNTS`**, **`window.CHALLENGES`**, **`window.BILIBA_UI`** : le cœur.

---

## 👑 Roulé-Boulé 3D Online — Nouveau Fall Guys Multi P2P (`games/roule-boule/`)

- **15 Cartes & 6 Modes** :
  - **Courses** : *La Course des Marteaux*, *Le Tapis Infernal*, *Les Îles Volantes*, *La Banquise*, *Les Ventilateurs*.
  - **Survie** : *La Marée Montante*, *Les Dalles Fondantes*, *La Toupie*, *Pluie de Boulets*, *La Patate Chaude*.
  - **Points & Équipes** : *La Zone Dorée*, *Chasse aux Étoiles*.
  - **Finales** : *Le Gland d'Or*, *Dernière Dalle*, *Toupie Folle*.
  - **Contre-la-montre (Solo)** : fantôme & records par course.
- **Physique, Garde-robe & Skin Kofi 3D** : saut avec coyote-time + jump-buffer, plongeon (`Maj`/`E`), agrippe (`F` / clic droit maintenu), rattrapage automatique aux rebords, émotes `1/2/3`, garde-robe (chapeaux + motifs + couleurs + **skin 🟢 Kofi 3D gratuit avec visage marron foncé, tenue verte, 13 locs 3D sculptées & sac à dos rouge**, accessible en 1 clic sur l'écran titre via `#rbKofiBtn` et dans la garde-robe + bot `Kofi`), 12 succès, musique & SFX WebAudio procéduraux, qualité auto-adaptative.
- **100 % Multi P2P Online (`RB_NET`) compatible avec le Salon BilIbA** :
  - **Physique Client-Autoritaire 60 FPS (Zéro Rollback)** : chaque Client simule sa boule localement à 60 FPS (pose envoyée à l'Hôte à 30 Hz via `_rb: 1`) ; l'Hôte arbitre les bots, dalles friables, boulets, étoiles, zone dorée, patate chaude, marée montante et qualifications (snapshots 25 Hz).
  - **Toggle `🤖 Bots IA ON/OFF`** directement sur le menu de l'Hôte (partie complète à 24 boules avec bots ou duel 100 % humains entre potes !).
  - **Pseudos 3D flottants lumineux** pour les amis en ligne (visibles jusqu'à 52 m, couronne `👑` pour Admins / Louis), synchronisation live de la garde-robe & du skin Kofi (`LOOK` / `SYNC_LOOK`), **pause locale Client indépendante (`#rbClientPause`)** qui ne fige jamais la partie, et remontée automatique des victoires/qualifications (`RB_PROGRESS`) vers le compte & Classement BilIbA !

---

## 🛟 Bouée Prout 3D Online — Parcours Coop Multi P2P (`games/bouee-prout/`)

- **Base originale 100 % préservée + Correctif des rochers bloquants (`v25.0`) + Zéro Lag & Fix Pause Client (`v25.1`–`v25.2`) + Comparaison WR Live (`v28.0`) + Skin Kofi 3D (`v28.3`)** :
  - Dans la section **Les Rochers**, `buildRocks(s)` conserve le slalom fun sur 9 rochers tout en garantissant mathématiquement un **couloir navigable `>= 8,3 m`** sur toute la rivière (vérifié par BFS 2D jusqu'à `7,70 m` de diamètre).
  - **Personnage 🟢 Kofi 3D (`KOFI_DEF`, `#bpKofiBtn`)** : tenue verte, visage marron foncé, 13 locs 3D sculptées et sac à dos rouge placé en haut du dos, activable en 1 clic sur le menu (sauvegardé via `boueeprout_skin`) en Solo/Local et **synchronisé en Multi P2P** entre Hôte et Clients (`SKIN` / `MENU_ROSTER`).
  - **Badge live de comparaison au Record du Hub (`#bpWrPill`)** : affiche le Record BilIbA en cours et ton écart Δ en direct, avec message dédié si tu le bats et progression du défi quotidien.
  - **Physique Client prédite 120 Hz (`BP_NET.stepClientPhysicsStep`)** : le Client simule localement la bouée + réconciliation élastique douce (`1 - Math.exp(-7.5 * dt)`) vers l'Hôte (entrées Client 40 Hz, snapshots Hôte 33 Hz) pour une fluidité identique à l'Hôte !
  - **Pause Client indépendante (`BP_NET.clientPaused`)** : `Échap` ou `P` ouvre/ferme proprement `#pause` côté Client sans jamais se faire écraser par les snapshots de l'Hôte.
- **100 % Compatible avec le Salon Multi P2P de BilIbA** :
  - **En Solo / Local** : 1 à 4 joueurs sur le même clavier ou manettes.
  - **En Coop Multi P2P (2–8 joueurs sur la même bouée !)** : 8 personnages colorés + **Kofi 3D**, touches propres (`ZQSD` / Flèches + `Espace` ou manette), Méga Prouts, pseudos 3D flottants (`#bpNameLayer`), bulles haricots, checkpoints et temps records synchronisés (`window.__BP_LS__`).

---

## 🏎️ Turbo Tacot 3D Online — Course de Karts Multi P2P (`games/turbo-tacot/`)

- **100 % Compatible avec la Room de BilIbA** :
  - **En Solo** : Course Simple, Grand Prix **4 circuits**, Contre-la-montre + Fantôme + Records.
  - **En Multi P2P (Hôte + Clients, 2 à 8 joueurs + bots IA ON/OFF)** :
    - Lobby synchronisé, choix Pilote/Kart libre avant départ (`TT_EVENT / PICK_LOADOUT`), Course Simple & Grand Prix Online (`racerKey` par joueur).
    - **Physique Locale Client-Autoritaire 120 Hz & Zéro Rollback (`_tt: 1`)** : chaque Client simule son propre kart localement dans Cannon-es à 120 Hz et envoie sa pose à l'Hôte à 30 Hz.
    - **Pseudos flottants 3D (`#ttNameLayer`)** + résultats finaux et Podium Grand Prix synchronisés.
- **4 Circuits 3D** (*Prairie Pépère*, *Dunes Dorées*, *Col Givré* et **❄️ Glace-Néon Nocturne** avec arches néon cyan/magenta & charge de drift glace accélérée), **Fantôme du Record du Hub (`#ttWrBadge`)** en course avec Δ temps réel, **6 Pilotes & 4 Karts**, `F9` Discret & retour Hub intégré.

---

## 🏛️ Fall Guys 3D XL (Ancien — Réservé Administrateurs) (`games/fall-guys/`)

- **Accès restreint aux Administrateurs** (`"adminOnly": true` dans `game.json`, vérifié au lancement par le hub et à l'ouverture du jeu).
- **13 Grandes Épreuves XL (+ Grand Show 5 Manches & Tournoi Équipes 2v2/3v3/4v4)** :
  - *Course Folle XL* (`250 m`), *Tourbillon Géant XL* (`245 m`), *Portes Folles XL* (`225 m`), *Pont de Verre / Tip Toe XL* (`145 m`), *Montée de Slime XL* (`215 m`), *Saut de la Mort XL* (`r = 16,5 m`, 3e poutre en Tryhard/Extrême), *Hex-A-Gone XL* (5 étages = **285 dalles**), *Montagne Couronne XL* (`210 m`), **⚽ Fall Ball** (Foot Géant 2v2+), **🦊 Chasse à la Queue**, **🎨 Guerre des Dalles**, **⭕ Hoop Daisy** (anneaux lumineux 2v2, +1 / Or +5) et **⚖️ See Saw XL** (7 bascules physiques inclinables).
- **Choix libre d'équipe entre amis en salon P2P**, **Podium 3D animé**, **🛍️ Boutique Couronnes**, **4 Difficultés**, **détection FPS auto 2 s**, **Physique Vrai Fall Guys (`v22.0`)**, **Moteur Ultra HD (`v20.0`)** & **Multi P2P 2–8 joueurs**.

---

## 🔫 Counter-Strike: Source — WebGL 3D Edition (`games/cs-source/`)

- **9 Maps ouvertes** (`de_dust2`, `de_mirage`, `de_inferno`, `de_aztec`, `fy_iceworld`, `aim_map`, `aim_botz`, `awp_lego_2`, `custom_forge`) + **8 Modes** (`5v5`, `2v2`, `1v1_inf`, `dm`, `gungame`, `zombie`, **`🌙 scoutz` Scoutzknivez** gravité lunaire, **`📦 prophunt` Cache-Cache** avec déguisement en objets 3D).
- **Rigging hiérarchique 3D des armes (`v27.5`)** : zéro dislocation en tir, rechargement, inspection, Karambit, Papillon et Dual Elites (1re & 3e personne).
- **Game Feel & MVP (`v28.0`)** : fumée de canon, douilles/impacts augmentés, détection **No-Scope (`⚡NS`)** & **Wallbang (`🧱WB`)**, raisons **MVP** enrichies (Clutch, Ninja Defuse, Headshots, ACE, Cache-Cache) et **détection Perf auto sur 2 s** (respecte les choix manuels).
- **Forge 3D (`#forgeOverlay`)** & **Spectateur Pro** (Free-Cam `Espace`, X-Ray WebGL `X`, Trajectoires grenades `G`).
- **Mécaniques CS** : Molotov (\$400) + extinction smoke (CS2), Ping 3D (`H`/Clic Milieu), Killcam `0.48×`, 8 Succès & StatTrak™ 3D, Menu d'achat (Clic G acheter, Clic D vendre, `Ctrl+Clic` drop pote), AWP scope, fumigènes opaques, Kofi, Couronne Louis, Visualiseur Fortnite, `F5` 3e personne, surbrillance ennemie rouge, bouclier `Ctrl+D`, Auto-Export profil.

---

## ⌨️ Contrôles globaux

| Contexte / Touche | Action |
| :--- | :--- |
| **Roulé-Boulé 3D Online** : `ZQSD`/`WASD` / `Espace` / `Maj` ou `E` / `F` ou Clic D maintenu / Glisser souris / `1 2 3` / `Tab` / `Échap` | Bouger / Sauter / Plonger / Agripper / Caméra / Émotes / Joueur suivant (spectateur) / Pause |
| **Bouée Prout 3D Online** : `ZQSD` ou Flèches / `Espace` ou `F` / `Retour arrière` / `Échap` ou `P` / `M` | Se placer autour de la bouée / Prouter (propulsion + Méga Prout coop) / Réapparaître / Pause / Son |
| **Turbo Tacot 3D Online** : `ZQSD` ou Flèches / `Espace` / `E` ou `Maj` / `C` / `R` / `P` ou `Échap` / `M` / `N` | Conduire / Déraper (Mini-Turbo) / Utiliser Objet (`S` = derrière) / Rétroviseur / Respawn piste / Pause / Son / Musique |
| **Fall Guys 3D XL (Ancien)** : `ZQSD` / `Espace` / `Shift` ou `Clic D` ou `Ctrl` / **Maintenir `E` ou `Clic G`** / `1 2 3` / `M` / `Échap` | Courir / Sauter (Jump Buffer) / Plonger (Jump-Dive + Glissade ventre) / Attraper (Hold-Grab + POP) & Rebord / Emotes / Musique / Pause |
| **Panique en Cuisine** : `ZQSD`/`WASD` ou Flèches / `Espace` / `E` ou `Ctrl` maintenu / `Maj` / `Échap` ou `P` / `M` | Bouger / Prendre, poser, dresser & servir / Couper sur la planche / Sprint / Pause / Son |
| **CS:Source** : `ZQSD` / `Ctrl` / `Espace` / `B` / `F` / `E` / `F1` / `F2` / `H` / `F5` / `²` | Déplacement / Accroupir (`Ctrl+D` bloqué) / Saut / Achat / Inspecter (ou changer d'objet en Cache-Cache) / Utiliser (ou verrouiller en Cache-Cache) / Autobuy / Rebuy / Ping 3D / 3e personne / Console |

---

## 🍡 Guimauves en bagarre (`games/guimauves/` + copie autonome `guimauves/index.html`)

- **Jeu de bagarre physique 3D en solo** (Three.js 0.149, chargé depuis jsDelivr) : des personnages mous se frappent, s'agrippent, se soulèvent et se jettent hors de l'arène. Le dernier debout gagne la manche, 3 manches pour la partie, coup de vent après 45 s.
- **Solo contre 3 IA**, pas de multijoueur local. 3 niveaux bien distincts : **Mollassons** (lents, hésitants, coups faibles, visent surtout les autres IA), **Costauds** (intermédiaire), **Teigneux** (difficile).
- **Skin Kofi** (par défaut) : tenue toute verte, sac à dos rouge, peau noire, locks noires. Skin Corail au choix.
- **5 arènes** : Le toit, Le chantier (poutres mobiles), Le ferry (tangue), La banquise (glace glissante), La fête foraine (grande roue dont on peut prendre les nacelles, tambours qui montent et descendent), plus le mode Tournante.
- **Ambiance** : musique procédurale (tempo qui accélère au coup de vent), micro-arrêt sur les gros coups, ralenti sur l'éjection finale, fil des éjections et K.-O., statistiques de fin de partie (manches, éjections, K.-O., coups), parties gagnées enregistrées par niveau, pause avec `Échap`.
- **Commandes** : `ZQSD`/`WASD` ou Flèches (bouger), `Espace` (sauter), `F` ou Clic G (coup, coup de pied sauté en l'air), `G` ou Clic D maintenu (agripper ; + `Espace` pour soulever, relâcher pour lancer), `E` (narguer), `M` (musique), `Échap` (pause). Manette et joystick tactile pris en charge.
- Fichier autonome : il ne modifie pas le Hub BilIbA (`index.html` racine) ni `version.json`. Accès direct : `https://loubafritz.github.io/biliba/games/guimauves/`.

---

## 🍳 Panique en Cuisine — Coop Multi P2P (`games/panique-cuisine/`)

- **Principe** : les commandes arrivent en haut à gauche ; on prend les ingrédients dans les caisses, on **coupe** (planche), on **fait cuire** (poêle, attention à ne pas cramer !), on **dresse** dans une assiette et on **sert** à la passe 🛎️ avant la fin de la jauge. Pourboire selon la rapidité, −8 par commande ratée, service de 3 minutes et **1 à 3 étoiles** par cuisine (objectifs ajustés au nombre de chefs).
- **4 cuisines** : *Le Bistrot Tranquille* (base), *Le Plateau Tournant* (îlot central en tapis roulant), *La Banquise Givrée* (sol glissant + trous d'eau), *Le Rafiot Tangueur* (bateau qui tangue et cuisine coupée en deux par une cloison).
- **7 recettes** : Salade Panique, Hot-Dog Chelou, Hot-Dog Jardinier, Burger Bancal, Steak-Frometon, Crêpe-Raclette, Crêpe Tomate-Fromage.
- **Commis IA (0 / 1 / 2)** qui prennent une commande, coupent, cuisent, dressent et servent tout seuls ; un joueur qui quitte la partie en ligne est remplacé par un commis.
- **Multi P2P 2–4 chefs** : l'Hôte simule la cuisine à 60 Hz et diffuse l'état ~16 fois/s ; chaque Client gère son propre déplacement localement (zéro latence ressentie) et envoie ses actions à l'Hôte. Pause locale en ligne, retour Hub synchronisé (`HUB_LAUNCH` / `HUB_RETURN`, jeu `paniquecuisine`).
- **Style Roulé-Boulé** : menus en cartes (police *Lilita One*), couleurs au choix, bouton **🟢 Jouer Kofi (Locs + Sac Rouge)**, livre de recettes, aide et réglages (musique, effets, tremblement). Sauvegarde locale `paniquecuisine_save` (étoiles, records, plats servis).
- **Tactile** : joystick + boutons *Prendre*, *Couper* et *Sprint*.

---

## 📜 Journal des versions (Changelog)

### v1.8 (19/12/2026)
- **Nouvelle adresse : loubafritz.github.io/biliba**
- Le dépôt `biliba-game` devient `biliba` : le site est maintenant sur `https://loubafritz.github.io/biliba/` (l'ancienne adresse `/biliba-game/` n'existe plus). L'ancien site v28 est archivé dans le dépôt `biliba-v28`.
- Liens mis à jour : version.json (`playUrl`, `downloadUrl`), bouton « version officielle », vérificateur de mise à jour, lien GitHub des releases, banc de test e2e.
- Inchangé : la base Firebase, les comptes, le stockage local (même domaine) et l'étiquette interne des salons (`site: 'biliba-game'`).
- Admin › Dépannage : « Analyser » / « Purger l'abandonné » (Invitations et réseau) n'échouent plus en « Failed to fetch » : les lectures/suppressions dans la base réessaient automatiquement en cas d'erreur réseau.
- **CS:Source retiré** : le jeu n'apparaît plus, et tout ce qui y est lié est masqué (ELO, rangs, onglet du classement, défis et badges CS, K/D du profil, points ELO dans le score global). Les fichiers et les données sont conservés : `window.BILIBA_CS_RETIRED = false` dans `core/version.js` le fait revenir.
- Restes de Fall Guys retirés : plus de défis « buts » / « cerceaux » ; les couronnes et qualifications s'appellent « Roulé-Boulé ».
- Admin › Comptes : bouton « 👤 Profil » (ouvre le profil du joueur) ; « 🔑 Accéder » permet de changer le nom affiché (le pseudo de connexion ne change pas), les couronnes/qualifications, les records de chaque jeu (modifier, supprimer, ajouter) et le nombre de parties par jeu.
- Profil : le meilleur temps Turbo Tacot s'affiche à nouveau dans les records.
- Vignettes animées pour Blastouf, Cachouf, Catastrouf, Tours de Bonbons, Kofi Aventure, Gang des Chaussettes et Îlouf ; Catastrouf v2 ; Kofi Aventure : « Retour Biliba » dans la pause ; Tours de Bonbons : plus de plein écran automatique.

### v1.7 (18/12/2026)
- **Sauvegarde de progression des jeux dans le profil**
- Nouveau SDK : BILIBA.loadData() / BILIBA.saveData(obj) rangent la progression d'un jeu dans le profil du joueur (cloud si compte connecté, sinon cet appareil).
- Le hub garde toujours une copie par compte sur l'appareil (`biliba_gsave_v1_<compte>_<jeu>`) et, si le compte est connecté au cloud, une copie dans la base (`biliba_saves_v1/<compte>/<jeu>`, hors de `arcade_hub_v26` pour ne pas alourdir la synchro des comptes). Au chargement, la copie la plus récente gagne.
- ⚠️ **Règles de la base à publier** (console Firebase) : nouveau nœud `biliba_saves_v1` dans `tools/firebase/database.rules.json` (lecture et écriture réservées au propriétaire du compte). Sans ces règles, la sauvegarde reste sur l'appareil.
- Premier jeu qui s'en sert : **Îlouf** (pêche et ferme en coop).

### v1.6 (18/12/2026)
- **Œil admin visible à côté de l'étoile**
- **🔧 Multijoueur réparé sur le site en ligne** : GitHub Pages passe le site dans Jekyll, qui **ignore les dossiers commençant par `_`**. `games/_sdk/biliba-game.js` répondait donc 404 en ligne : aucun jeu n'avait le SDK (pas de salon, pas de bouton « Retour Biliba », chaque joueur seul dans sa partie). Ajout d'un fichier vide `.nojekyll` à la racine (protégé dans `tools/protected.json`). En local et dans le banc de test, tout marchait, car Jekyll n'y passe pas.
- **Diagnostic des jeux** (`hub/game-plugins.js`) : au chargement d'un jeu, le hub vérifie que le SDK est là et que le jeu répond au salon. Sinon, il recharge le SDK dans le jeu et l'écrit dans Admin › Journal (avec les erreurs du jeu), avec un message à l'écran.
- **Blastouf v5** : se branche au salon même si le SDK arrive en retard.
- Correctif v1.5 : l'étoile des favoris réutilisait l'élément de l'œil 👁 (même classe `hx-star`), si bien que l'œil n'apparaissait jamais. Elle cherche maintenant `.hx-star:not(.hx-eye)`.

### v1.5 (18/12/2026)
- **Jeux masqués par les admins, Blastouf en ligne réparé**
- **🙈 Masquer un jeu** (admins) : un œil 👁 à côté de l'étoile des favoris, sur chaque carte. Un jeu masqué disparaît du menu (grille, favoris, récents) pour tout le monde sauf les admins, qui le voient avec l'étiquette « 🙈 MASQUÉ ». Rangé dans les réglages du site (`policy.hiddenGames`), synchronisé pour tous.
- **Arrivée en cours de jeu** : un joueur qui entre dans le salon pendant que l'hôte est déjà dans un jeu multijoueur y entre aussi (`HUB_LAUNCH` envoyé à son arrivée). Avant, il restait sur le menu et l'hôte lançait la partie sans lui.
- **SDK** : si le jeu n'a pas reçu l'état du salon, il le redemande (`BG_READY` répété jusqu'à 20 fois), pour qu'un jeu ne reste jamais en solo par erreur dans un salon.
- **Blastouf v4** : premier jeu du menu (`"order": 1`). Il se branche au salon avant de dessiner son menu, et des réglages enregistrés illisibles sont remis à zéro au lieu de bloquer le jeu.
- **Profils** : « vu il y a » tient aussi compte de la dernière sauvegarde du compte, et la dernière connexion est envoyée quand on quitte ou cache la page.
- **Comptes restés connectés d'avant la v1.3** : sans session sécurisée, la base refusait toutes leurs sauvegardes sans rien dire. Le hub leur demande maintenant leur mot de passe une fois, pseudo prérempli.
- **Retirés** : Fall Guys 3D (ancien, réservé admin) et Breachline (`games/fall-guys/`, `games/breachline/`, listés dans `tools/allowed-deletions.txt`). Le banc de test vérifie à la place le masquage d'un jeu.

### v1.4 (18/12/2026)
- **Profils des joueurs et mode spectateur**
- **👤 Profils des joueurs** (`hub/hub-profiles.js`, `window.BILIBA_PROFILES`) : clic sur un pseudo dans « Personnes connectées », « Amis » ou le classement, ou « 👤 Mon profil » dans le compte. Statut en ligne (jeu en cours, salon) ou dernière connexion, date d'inscription, rang, parties lancées et temps de jeu par jeu, jeu préféré, dernier jeu, records, couronnes, stats CS. Boutons Regarder, Rejoindre et Ami.
- **📈 Suivi automatique** : le hub compte les parties (`plays`) et le temps de jeu (`playMs`) de chaque jeu sur le compte, et note la dernière connexion (`lastSeenAt`, envoyée toutes les 4 minutes). Rien à ajouter dans les jeux.
- **👁️ Mode spectateur** (`core/net.js`, `core/api.js`) : « Regarder » entre dans le salon public d'un joueur sans prendre de place (6 spectateurs max en plus des 8 joueurs). Le jeu s'ouvre comme pour un client dont `myCid` est le joueur regardé : on voit sa caméra et son écran. Tout ce qu'envoie un spectateur est ignoré par l'hôte, et ses scores, records et défis ne comptent pas. En arrivant en cours de partie, il reçoit le jeu lancé et les derniers événements de la partie (carte, manche…). Les messages que l'hôte envoie au joueur regardé lui sont aussi transmis. Un bandeau « 👁️ Tu regardes … · Arrêter » reste affiché.
- **Pour les jeux** : ça marche tout seul pour tout jeu `games/<id>/` qui passe par le SDK, y compris les futurs. Le SDK ajoute `BILIBA.isSpectator()` et `party.spectator` (pour masquer des commandes tactiles par exemple). Un jeu qui ne peut pas être regardé met `"spectate": false` dans son `game.json` : c'est le cas de CS:Source, qui ferme son salon pendant un match.
- Présence : ajoute `rc` (place du joueur dans son salon public) et `spec` (il regarde une partie).

### v1.3 (18/12/2026)
- **Comptes sécurisés, menu téléphone, favoris et amis**
- **🔐 Comptes protégés par Firebase Authentication** (`core/cloud-auth.js`, `window.CLOUD_AUTH`) : chaque compte a un utilisateur Firebase (adresse fictive `pseudo@comptes.biliba`, aucun e-mail envoyé). Google vérifie le mot de passe, et toutes les écritures vers la base portent le jeton de connexion. Les anciens comptes sont reliés tout seuls à leur prochaine connexion (ancien mot de passe vérifié, puis utilisateur Firebase créé). Une fois relié, l'empreinte du mot de passe n'est plus stockée dans la base.
- **Synchronisation compte par compte** : au lieu de renvoyer toute la base, chaque joueur n'envoie que les changements de son propre compte ; les admins envoient en plus rôles, bannissements, suppressions, réglages du site et la liste `admins/`.
- **Règles de la base** dans `tools/firebase/database.rules.json` (voir « Sécurité de la base » plus haut) : un joueur ne peut modifier que son compte, sans pouvoir se mettre admin ni se débannir ; réglages, suppressions, journal admin et liste des admins réservés aux admins ; records réservés aux joueurs connectés ; salons, présence, invitations et réseau restent ouverts aux invités.
- **Réinitialisation du mot de passe par un admin** : le compte est délié et sera relié à un nouvel utilisateur Firebase avec le nouveau mot de passe à la prochaine connexion du joueur.
- **📱 Menu téléphone** (`hub/hub-extras.js`) : barre d'onglets en bas (Jeux · Salon · Classement · Compte), en-tête sur une ligne, salon et chat sur leur propre onglet, pastille du nombre de joueurs du salon.
- **⭐ Favoris et 🕘 derniers jeux joués** : étoile sur chaque carte et rangée en tête du menu (clic : sélectionner, double-clic : jouer). Rangés dans le compte, donc retrouvés sur tous les appareils.
- **👫 Amis** : ajout depuis « Personnes connectées » (➕) ou par pseudo, statut en ligne et jeu en cours, bouton « Rejoindre » quand l'ami est dans un salon **public** (la présence publie désormais le code des seuls salons publics).
- Outils : `tools/biliba-check.js` accepte la seule clé Web publique de Firebase dans `core/cloud-auth.js` ; le banc de test simule Firebase Authentication (aucun compte réel créé).

### v1.2 (18/12/2026)
- **Outils admin : journal et dépannage**
- **📜 Journal** (Panel Admin) : journal de l'onglet (erreurs JS, salon, jeux ouverts, compte, actions admin ; 300 lignes, filtrable, copiable) et journal cloud des actions des admins (`arcade_hub_v26/adminLog/` : rôle, bannissement, suppression, création de compte, réglages du site, nettoyages).
- **🧰 Dépannage** (Panel Admin) : état réseau de l'onglet et diagnostic copiable ; salons publics fantômes (hôte muet depuis 75 s) à supprimer un par un ou d'un coup ; présences « en ligne » fantômes ; invitations périmées et canaux de signalisation / relais cloud inactifs depuis 30 min ; recharger sans cache ; republier ou quitter son salon.
- Nouveau fichier `hub/admin-tools.js` (`window.BILIBA_LOG`), chargé avant le cœur pour capter les erreurs dès l'ouverture.
- **🔁 Retour automatique dans le salon** (`core/rejoin.js`, `window.BILIBA_REJOIN`) : après un rechargement de page (F5, téléphone qui coupe, appli en veille), l'onglet revient tout seul dans son salon pendant 3 min (hôte : même code, public ou privé ; client : il rejoint). Quand l'hôte recharge, ses clients reçoivent `HOST_LEFT { mayReturn }` et réessaient le même code pendant ~75 s. Quitter avec le bouton annule tout retour. `NET.hostCreateShortRoom(isPublic, forcedCode)`, `BILIBA_CORE.createPartyRoom(isPublic, code)`.

### v1.1 (18/12/2026)
- **Tous les jeux dans games/** : plus aucun dossier de jeu à la racine du dépôt.
- **Breachline** déplacé dans `games/breachline/`, avec son `game.json` et sa vignette. Il reste un jeu autonome (son propre réseau), ouvert comme une page grâce à la nouvelle option `"direct": true` du `game.json`.
- **Anciennes pages supprimées** : les redirections `turbo-tacot/`, `bouee-prout/`, `panique-cuisine/`, `kofi-rythmique/`, `guimauves/hub.html`, `roule-boule/hub.html` et les anciennes copies autonomes `guimauves/index.html` et `roule-boule/index.html` (les versions à jour sont `games/guimauves/` et `games/roule-boule/`, qui s'ouvrent aussi seules).

### v1.0 (18/12/2026)
- **Grande réorganisation : salon multi et comptes indépendants, tous les jeux dans games/** — première version du nouveau dépôt `biliba-game` (suite de Biliba `v28.19`, toutes ses fonctionnalités sont conservées).
- **Cœur indépendant** : le salon multijoueur (`core/net.js`) et les comptes / records / classement / défis (`core/accounts.js`) sont sortis du moteur de CS:Source ; une seule API `window.BILIBA_CORE` (`core/api.js`), avec `window.CS_BRIDGE` gardé comme alias.
- **Un seul canal réseau pour tous les jeux** : états `{_bg, d}`, événements `BG_EVENT`, lancement `HUB_LAUNCH 'plugin:<id>'` ; le salon ne contient plus de code propre à un jeu.
- **SDK des jeux étendu** : défis du jour (`BILIBA.challenge`), records synchronisés avec le classement cloud (`BILIBA.submitRecord`), records mondiaux pour les fantômes (`BILIBA.worldRecords`), stockage préfixé (`BILIBA.storage`), infos compte & skin (`BILIBA.account`), résumé sur la carte, `onLeave`.
- **Tous les jeux dans `games/<id>/`** : CS:Source, Roulé-Boulé, Turbo Tacot, Bouée Prout, Guimauves, Panique en Cuisine, Kofi Rythmique et l'ancien Fall Guys (toujours réservé aux administrateurs), chacun avec son `game.json` et sa vignette. Mêmes sauvegardes, mêmes records (`records/tt`, `bp`, `pc`), mêmes défis et badges.
- **`index.html` allégé** (≈ 1 940 → 620 lignes) : il ne contient plus que le hub ; les styles de CS:Source et de Fall Guys suivent leur jeu.
- **Anciennes adresses** des jeux redirigées vers `games/<id>/` ; copies autonomes de Guimauves et Roulé-Boulé conservées.
- **Liste officielle des jeux** `games/index.json` (le menu marche même si le dépôt est privé) ; **mises à jour** lues d'abord dans le `version.json` du site ; **salons publics** propres à ce site.
- **Banc de test automatique** (`tools/e2e/`) : deux navigateurs, salon réel, chaque jeu lancé en solo et en multi avec une vraie partie.

### v28.19 (18/12/2026)
- **Travail à plusieurs IA sans rien casser** :
  - **Jeux plugins `games/<id>/`** : un nouveau jeu = un dossier avec `game.json` + `index.html`. Le hub les découvre tout seul sur `main` (`hub/game-plugins.js`) : carte dans le menu, lancement Solo ou en Salon (les amis suivent l'Hôte), multi P2P / Relais Cloud via le SDK `games/_sdk/biliba-game.js`, record affiché sur la carte. Aucune modification de `index.html`, `hub/` ou `cs-source/` ni changement de version nécessaire. Modèle jouable : `games/_template/` (Attrape-Étoiles), guide : `games/README.md`, test local avec `?bgdev=<id>`.
  - **Garde-fou automatique `Biliba Guard`** (GitHub Actions + `tools/biliba-check.js`) : bloque une PR si la branche n'est pas à jour avec `main`, si un fichier ou un jeu existant disparaît, si un fichier du cœur rétrécit fortement (réécriture depuis une ancienne copie), si une entrée du changelog est perdue, si la version n'a pas été augmentée, si un script JS est cassé ou si un secret apparaît en clair. Les règles sont toujours lues depuis `main`.
  - **`tools/bump-version.js`** : change la version dans tous les fichiers en une commande.
  - **`AGENTS.md` / `CLAUDE.md` / `GEMINI.md` / `.cursorrules` / `.github/copilot-instructions.md`** : règles et mode d'emploi « créer un jeu » lus automatiquement par les IA (Claude, Codex, Gemini, Cursor, Copilot…) ; `CONTRIBUTING.md` et un modèle de PR avec la liste de vérifications.

### v28.18 (18/12/2026)
- **Panique en Cuisine XL** :
  - **Mode Campagne** : 8 cuisines débloquées par les étoiles, dont 4 nouvelles — *Camion à Frites* (coups de frein qui font glisser chefs et plats), *Cuisine Lunaire* (gravité réduite, glisse et lancers longs), *Resto Hanté* (comptoirs fantômes qui apparaissent et disparaissent), *Fête Foraine* (passerelles qui montent et descendent).
  - **🥊 Versus 2v2** : arène miroir, Rouges contre Bleus (commis compris), mêmes commandes, score par équipe.
  - **Gameplay** : lancer d'ingrédients (`R`), feu qui se propage depuis les plats cramés et extincteur, assiettes sales à laver à l'évier, combos quand les commandes sont servies dans l'ordre, nouvelles recettes (pâtes en casserole, soupe de tomates en marmite, pizza au four).
  - **Commis IA plus malins** : réutilisent les préparations posées, font la plonge, éteignent le feu, préparent à l'avance.
  - **Garde-robe** : 7 chapeaux et 6 tabliers achetés avec les pièces gagnées en jouant ; émotes `1/2/3` ; support **manette** (jeu et menus) ; animations plus fluides (objets qui sautillent, flammes, particules, projectiles).
  - Tout est synchronisé en **Multi P2P** (lancers, feu, évier, émotes, tenues, score Versus).
- **Hub** : record Panique en Cuisine dans la bande des records, onglet de classement dédié (records synchronisés), défis *Chef Panique*, *Toque d'Or* et *Cuistot Rival*, résumé des étoiles sur la carte du jeu.

### v28.17 (18/12/2026)
- **Correctif Salon en ligne — « Aucune réponse » / salon public invisible / invitation qui échoue** : la base Cloud ne parle que HTTP/1.1 et un navigateur n'ouvre que **6 connexions** vers elle, **partagées par tous les onglets**. Un ancien onglet BilIbA resté ouvert (surtout en salon ou en relais) pouvait les occuper toutes : le nouvel onglet ne publiait plus son salon et ne lisait plus les demandes de connexion.
- La signalisation (`sigSubscribe`) n'utilise plus de flux SSE permanent : requêtes courtes toutes les 600 ms.
- Un onglet en arrière-plan depuis 15 s libère sa connexion permanente à la base (synchro du compte) et la rouvre au retour.
- Détection des blocages : si la signalisation ne répond pas en 5–7 s, message clair « trop d'onglets BilIbA ouverts ». Avertissement si un autre onglet BilIbA est déjà dans un salon (`BroadcastChannel`).
- La création d'un salon n'attend plus indéfiniment le nettoyage de l'ancien canal.

### v28.16 (18/12/2026)
- **Correctif Salon en ligne — salons fantômes** : la liste des salons publics ne se fie plus à l'horloge de l'hôte. Chaque appareil note lui-même quand le battement de cœur d'un salon (republié toutes les 10 s) a changé : sans signe de vie depuis 75 s, le salon est masqué, et après 3 min il est retiré de la base pour tout le monde. Un salon qui ne répond pas quand on essaie de le rejoindre est aussi retiré immédiatement, avec un message clair.
- **Onglets restés ouverts sur une ancienne version** : le Hub revérifie les mises à jour toutes les 5 min et au retour sur l'onglet ; un onglet périmé arrête d'annoncer son salon public (personne d'à jour ne pouvait le rejoindre → « erreur de version »). Les salons d'une version plus ancienne ne sont plus affichés dans la liste.
- **Mise à jour en un clic** : un salon sur une version plus récente affiche le bouton **🚀 Mettre à jour**, qui recharge BilIbA dans la bonne version au lieu d'afficher une erreur.
- L'hôte republie son salon dès que son onglet revient au premier plan (les minuteurs sont ralentis en arrière-plan).

### v28.15 (18/12/2026)
- **🎶 Nouveau jeu : Kofi Rythmique (`kofi-rythmique/index.html`)** — jeu de rythme original : appuie sur les flèches en cadence pour faire danser Kofi (dessiné et animé en canvas : 4 pas de danse selon la piste, saut, accroupi, trébuchement sur un raté, vrille en Fièvre).
- **Musique 100 % procédurale (Web Audio, comme dans Roulé-Boulé)** : batterie, basse, nappes et mélodie synthétisées en direct à partir d'une graine ; 5 morceaux originaux + **Morceau Surprise 🎲** ; la partition est générée à partir de la mélodie réellement jouée (4 difficultés, notes longues, doubles en Difficile/Expert).
- **⚔️ Duel écran partagé** : deux Kofi face à face, Joueur 1 sur `Q S D F` (AZERTY) / `A S D F` (QWERTY), Joueur 2 sur les flèches ou `J K L M`, ou deux manettes ; barre VS et écran de victoire.
- **🌐 Multi P2P 2–8 joueurs via le Salon Biliba** (`KR_NET`, routage `_kr` / `KR_EVENT`, `window.KR_BRIDGE`) : l'Hôte lance le morceau pour tout le salon, chaque joueur est jugé localement, classement en direct + classement final partagé, mini-Kofi des amis sur scène.
- **Hub** : nouvelle carte animée « Kofi Rythmique » dans le menu Arcade Pop, libellés Salon public / Personnes connectées, `ARCADE_HUB.launchKofiRythmique()` et suivi `HUB_LAUNCH` / `HUB_RETURN`.

### v28.14 (18/12/2026)
- **Nouveau jeu : Panique en Cuisine (`panique-cuisine/index.html`)** : cuisine coopérative 3D dans 4 cuisines folles (dont tapis roulant, banquise et bateau qui tangue), 7 recettes, Commis IA, skin Kofi et menus au style Roulé-Boulé.
- **100 % compatible Salon Multi Biliba** : Solo ou Multi P2P 2–4 chefs (Hôte autoritaire + déplacement local côté Client), nouveau pont `window.PC_BRIDGE`, routage `NET` (`_pc`, `PC_EVENT`) et lancement de groupe `HUB_LAUNCH` (`paniquecuisine`).
- **Menu Arcade Pop** : nouvelle carte *Panique en Cuisine* avec vignette SVG animée (poêle qui saute, œuf qui se retourne, vapeur) et libellés dans les salons publics, les personnes connectées et les invitations.
- **Correctif** : lancer Roulé-Boulé ferme désormais proprement Guimauves s'il était ouvert.

### v28.13 (17/12/2026)
- **Lancement direct sans flash d'écran** : la fenêtre d'accès sécurisé ne s'affiche plus brièvement au chargement par défaut, ouvrant directement le menu Biliba.
- **Multijoueur cross-réseau fiable sur tous les jeux** : ajout de **Trickle ICE (`CAND`)**, horodatage serveur pour éliminer le décalage d'horloge en signalisation, pool ICE étendu (`iceCandidatePoolSize: 6` + STUN Google/Cloudflare) et **Relais Cloud HTTPS/443 automatique** si le P2P direct est bloqué par un pare-feu ou NAT strict.
- **État de connexion réel du salon** : affichage de `⏳ CONNEXION…` / `⏳ Connexion au salon #… en cours…` tant que le tunnel n'est pas relié, puis confirmation de connexion (ou badge `☁️ RELAIS CLIENT`).
- **Menu en ligne & comptes épurés** : bloc renommé **« Personnes connectées »**, visiteurs sans compte affichés en **« Invité »** (au lieu de « Vous ») et suppression complète des identifiants `#ID` (`#1`, `#2`, etc.) sur les comptes et l'interface d'administration.
- **Retrait de `F9`** : suppression complète de la touche `F9` et des boutons associés dans le Hub et les jeux.

- **`v28.12` (Panel Admin & tous les sous-menus au style Arcade Pop Clair & Sombre)** :
  - **Panel Admin (`#hubAdminModal`) 100 % Arcade Pop (Clair & Sombre)** : suppression de toutes les couleurs sombres codées en dur (en-tête, onglets, KPIs, filtres, lignes de comptes dynamiques, inspecteur, création manuelle, switches Paramètres et onglet Cloud) pour suivre exactement le thème Clair ou Sombre du menu, sans aucun lag.
  - **Tous les autres sous-menus harmonisés Arcade Pop** : fenêtre **Mot de passe Biliba (`#hubPwdModal`)**, **Bandeau de MÀJ (`#hubUpdateBanner`)**, **Barre Impersonate (`#hubImpersonateBar`)** et **Notification compte banni (`#hubBannedOverlay`, sans blur GPU)**.
- **`v28.11` (Modales Connexion/Compte/Admin sans lag + style Arcade Pop épuré)** :
  - **Suppression du lag sur le Panel Admin et le menu Connexion/Compte** : retrait complet de `backdrop-filter: blur(...)` plein écran sur `#hubAcctModal`, `#hubAdminModal` et `#hubPwdModal`, pause automatique des animations en arrière-plan quand une modale est ouverte et `contain: layout style`.
  - **Fenêtre « Se connecter » harmonisée Arcade Pop (Clair & Sombre)** : suppression de l'ancien CSS sombre qui écrasait les onglets, retrait du sous-titre technique (*Pseudo & mot de passe uniquement...*), de la liste *Comptes enregistrés* et de la section *Transférer son compte*.
  - **Fenêtre Compte connecté épurée** : suppression des statistiques (ELO, Kills, K/D, Couronnes) et des boutons d'export ; ne conserve que **Panel Admin** (si admin), **Déconnexion** et **Modifier le mot de passe du compte**.
- **`v28.10` (Contour unique propre sur la carte sélectionnée)** :
  - **Suppression du double contour** (`outline` + `outline-offset`) sur `.ap-g-card.selected` dans `hub/style.css` : la carte sélectionnée affiche désormais une seule bordure nette à la couleur du jeu.
- **`v28.9` (Animations au survol/clic, yeux Guimauves corrigés, contour couleur du jeu & grille épurée)** :
  - **Animations SVG au survol ou à la sélection uniquement** : les vignettes de la grille restent calmes au repos et s'animent dès le passage de la souris ou le clic sur un jeu (ainsi que dans la grande vignette du Spotlight).
  - **Yeux & sourire de Guimauves en bagarre corrigés** : suppression de `transform-box: fill-box` global sur `svg *` (qui décalait le corps tourné) et regroupement du corps + yeux + sourire dans le même groupe rotatif pour les deux guimauves.
  - **Contour de sélection assorti à la couleur du jeu (`--card-accent`)** : CS:Source en orange, Roulé-Boulé en bleu, Turbo Tacot en rouge, Bouée Prout en vert turquoise, Breachline en indigo, Guimauves en ambre et Fall Guys en violet.
  - **Grille & titre épurés** : suppression de la barre de catégories (`Tous` / `Multi P2P` / `FPS` / `Fun & Course`), des badges `P2P`/`DIRECT`, des pastilles `1–8`/`5v5`, et titre de la page simplifié en **`Biliba`**.
- **`v28.8` (Vignettes SVG vraiment animées en continu + anti-cache)** :
  - **Animations SVG continues et visibles immédiatement** sur les **7 vignettes de jeux** (grille + Spotlight), sans dépendre du survol ni être bloquées par le cache ou `prefers-reduced-motion` : double moteur **SMIL natif (`<animateTransform>` / `<animate>`) + CSS** (viseur CS rotatif + point pulsant, haricot Roulé-Boulé qui rebondit, kart Turbo Tacot qui fonce sur route défilante, bouée sur vagues en mouvement, bouclier Breachline flottant et guimauves qui sautillent avec éclair).
  - **Cache-busting (`?v=28.8`)** ajouté sur `hub/style.css`, `cs-source/cs-engine.js` et `hub/hub-controller.js` dans `index.html` pour garantir le chargement immédiat des nouvelles versions dans le navigateur.
- **`v28.7` (Vignettes SVG vivantes + Multi P2P dans Guimauves en bagarre)** :
  - **Vignettes SVG animées 100 % code** dans la carte Spotlight et au survol/sélection de chaque jeu : viseur CS qui tourne + point pulsant, haricot Roulé-Boulé qui rebondit, kart Turbo Tacot qui fonce avec traits de vitesse, bouée Bouée Prout qui tangue sur les vagues, bouclier Breachline pulsant et guimauves qui sautillent avec éclair.
  - **Multi P2P Online 2–4 joueurs dans Guimauves en bagarre (`guimauves/hub.html`, `#gmRoot`, `GM_NET` / `GM_BRIDGE`)** : connecté au Salon Biliba (`HUB_LAUNCH` / `HUB_RETURN`), physique autoritaire Hôte 30 Hz + interpolation fluide Client, pseudos 3D flottants, toggle `🤖 Bots IA ON/OFF` pour l'Hôte, choix de skin `Kofi` / `Corail` synchronisé et bouton `🕹️ Retour Biliba`. *(La copie solo autonome `guimauves/index.html` reste intacte.)*
- **`v28.6` (Menu Biliba épuré : moins de texte & barre du haut allégée)** :
  - **Titre corrigé en « Biliba »** sur le badge du menu et le titre de la page navigateur.
  - **Barre du haut simplifiée** : pilule compte réduite au pseudo + couronne/badge `ADMIN` uniquement (suppression de `#ID`, ELO, Kills et couronne en doublon), retrait de la case `Pseudo`, du bouton `MÀJ` (le bandeau reste automatique) et du bouton cadenas.
  - **Carte Spotlight & panneau Salon allégés** : suppression des tags de modes, de la ligne de stats encombrante, des sous-textes redondants et descriptions des jeux raccourcies à une seule phrase directe.
- **`v28.5` (Architecture Modulaire Jeux & Hub + Correctifs Contraste Clair & Sombre)** :
  - **Découpage modulaire complet hors de `index.html`** (**3,72 Mo → 124 Ko, -96,7 %**) : séparation propre en `hub/style.css`, `hub/hub-controller.js`, `cs-source/cs-engine.js`, `turbo-tacot/index.html`, `bouee-prout/index.html` et `roule-boule/hub.html` (tout en conservant `roule-boule/index.html`, `breachline/` et `guimauves/` intacts).
  - **Chargement à la demande (`fetch()` + cache mémoire)** pour Turbo Tacot 3D, Bouée Prout 3D et Roulé-Boulé 3D en préservant 100 % du Multi P2P, des ponts de stockage, des records Hub et des skins Kofi 3D.
  - **Correctifs de contraste Clair & Sombre** : priorité CSS corrigée (`:where(#gameHub)`) pour que tous les boutons actifs (`Jeux`, `Classement & Défis`, filtres, onglets Salon, switch Clair/Sombre) restent parfaitement lisibles dans les deux thèmes, et contraste corrigé sur la bannière « 🔒 Un compte est obligatoire » en thème Clair.
- **`v28.4` (Nouveau Menu Arcade Pop Clair & Sombre)** :
  - **Refonte complète du Hub BilIbA sur le design `menu-proto/` (« Arcade Pop »)** : thèmes **☀ Clair** et **☾ Sombre** persistants (`biliba_arcade_theme`), design Neo-Brutalist Arcade (Space Grotesk + Plus Jakarta Sans + JetBrains Mono, fond tramé, illustrations vectorielles SVG 100 % code, zéro image IA).
  - **Bento interactif à 2 vues (`Jeux` & `Classement & Défis`)** : carte Spotlight avec sélection de modes, stats live et bouton Salon rapide + grille 3×2 filtrable (`Tous`, `Multi P2P`, `FPS`, `Fun & Course`) + navigation clavier (`←` `→` `Entrée`, double-clic) réunissant **Roulé-Boulé 3D**, **CS:Source**, **Turbo Tacot 3D**, **Bouée Prout 3D**, **Breachline**, **Guimauves en bagarre** et **Fall Guys 3D (Ancien — Admin Only)**.
  - **100 % des fonctionnalités temps réel connectées** : Salon Express P2P (Public/Privé, chat, roster), Amis en ligne avec invitations 1-clic, Classement & Hall of Records, Défis & Badges, Comptes BilIbA Clair & Sombre, Panel Admin et vérificateur de MÀJ.
- **`v28.3` (Skin Kofi 3D dans Roulé-Boulé 3D & Bouée Prout 3D)** :
  - **Roulé-Boulé 3D Online (`#rbBundleData` & copie standalone `roule-boule/index.html`)** : intégration du **skin Kofi 3D gratuit** (visage marron foncé, tenue verte, 13 locs 3D sculptées & sac à dos rouge 3D) avec bouton d'accès rapide 1-clic sur l'écran titre (`#rbKofiBtn`), entrée gratuite dans la Garde-robe (`HATS.kofi`), bot `Kofi` en course et **synchronisation Multi P2P en direct (`LOOK` / `SYNC_LOOK`)**.
  - **Bouée Prout 3D Online (`#bpBundleData`)** : intégration du **personnage Kofi 3D (`KOFI_DEF`)** (tenue verte, visage marron foncé, 13 locs 3D & sac à dos rouge en haut du dos) avec bouton toggle 1-clic persistant (`#bpKofiBtn`, `boueeprout_skin`) en Solo/Local et **synchronisation Multi P2P Hôte/Clients (`SKIN` / `MENU_ROSTER`)** + badges verts dans le salon.
- **`v28.2` (Correctif Relais Salons Multi P2P Ultra-Fiable)** :
  - **Correction définitive de l'erreur « Impossible de joindre le relais »** : remplacement du relais tiers `ntfy.sh` (souvent limité ou bloqué par les pare-feux) par la signalisation temps réel BilIbA en **double canal (SSE instantané + polling de secours 750 ms dédupliqué)** avec nettoyage automatique (`sigClear`) à l'ouverture/fermeture des salons.
  - **Connexion P2P renforcée** : ajout de serveurs STUN supplémentaires (`stun2.l.google.com` & `stun.cloudflare.com`) et synchronisation en direct des messages d'état dans la barre Salon du Hub (`#hubPartyStatus`).
- **`v28.1` (Roulé-Boulé 3D Online Nouveau Fall Guys Multi P2P & Ancien Fall Guys Admin-Only)** :
  - **Nouveau Fall Guys 3D : Roulé-Boulé 3D Online (`#rbRoot`, `ROULE_BOULE`, `RB_NET`, `RB_BRIDGE`)** : intégration complète de `roule-boule` en sandbox isolée Base64 avec pont de stockage `window.__RB_LS__`, 15 cartes (Courses, Survie, Points, Équipes, Finales, Contre-la-montre), garde-robe, 12 succès et **mode Multi P2P Online 2–8 joueurs** compatible avec le Salon BilIbA (physique Client-Autoritaire 60 FPS sans rollback, toggle `🤖 Bots IA ON/OFF`, pseudos 3D flottants, pause Client indépendante, synchronisation victoires/qualifications vers le compte & Classement BilIbA).
  - **Ancien Fall Guys 3D réservé aux Administrateurs (`#hubCardFgLegacy`)** : l'ancien Fall Guys 3D Classic reste visible dans le menu BilIbA avec badge `👑 ADMIN ONLY`, verrouillé dans l'interface et bloqué en JS pour les comptes non-administrateurs.
  - **Liens officiels mis à jour** : passage intégral vers `https://loubafritz.github.io/biliba/` et `Loubafritz/biliba` + conservation 100 % des fonctionnalités `v28.0`.
- **`v28.0` (Hub Plein Écran, Invitations 1-Clic, Défis & Badges, Nouveaux Modes 4 Jeux & Perf Auto 2 s)** :
  - **Hub plein écran & Social** : suppression des marges vides latérales, panneaux CS:Source et Fall Guys élargis, **invitations d'amis en 1 clic (`📩 Inviter`)** avec toast temps réel (`#hubInviteToast`), et **Défis du jour + Badges déblocables** (`#hubChallengesSection`) partagés sur les 4 jeux et affichés dans le profil, la liste en ligne et le Classement.
  - **Counter-Strike: Source** : fumée de canon, limites douilles & impacts augmentées, détection **No-Scope (`⚡NS`)** & **Wallbang (`🧱WB`)**, raisons **MVP** enrichies (Clutch, Ninja Defuse, Headshots, ACE, Cache-Cache), et **2 nouveaux modes** (**🌙 Scoutzknivez** gravité lunaire & **📦 Cache-Cache / Prop Hunt**). *(Les maps ouvertes d'origine sont intégralement conservées.)*
  - **Fall Guys 3D XL** : **2 nouvelles épreuves** (**⭕ Hoop Daisy 2v2** & **⚖️ See Saw XL** — 13 maps au total), **choix libre d'équipe entre amis** en salon P2P (`TEAM_PREF` / `TEAM_ROSTER`), **Podium 3D animé** (Or / Argent / Bronze + Top 3 qui dansent sous les confettis) et **🛍️ Boutique Couronnes** (6 cosmétiques 3D rendus sur ton haricot).
  - **Turbo Tacot 3D & Bouée Prout 3D** : 4e circuit **❄️ Glace-Néon Nocturne** (arches néon cyan/magenta + drift glace) + **Fantôme du Record du Hub** et HUD Δ live (`#ttWrBadge`) sur Turbo Tacot ; **badge live de comparaison au Record du Hub (`#bpWrPill`)** sur Bouée Prout.
  - **Mode Lycée / Perf auto intelligent** : mesure des vrais FPS sur **2 secondes continues** en jeu dans CS:Source et Fall Guys (ne baisse d'un cran que si < 28 FPS constants et respecte toujours les réglages manuels).
- **`v27.5` (Correction Animations Armes CS:Source & Modes Équipes 2v2 Fall Guys)** :
  - **Counter-Strike: Source** : refonte du rigging hiérarchique 3D des armes (`mat4TRS`, 1re & 3e personne) — zéro dislocation en tir, rechargement, inspection, Karambit, Papillon et Dual Elites.
  - **Fall Guys 3D** : ajout de **3 modes en équipe 2v2/3v3/4v4** (*Fall Ball Foot Géant*, *Chasse à la Queue*, *Guerre des Dalles*) + Tournoi Équipes, sélection de format/camp (Auto / Bleu / Rose), ceintures & badges d'équipe et jeu entre amis sans bots.
- **`v27.4` (Joueurs En Ligne, Sécurité de Version & Collisions Boulets Fall Guys)** :
  - **Joueurs « En ligne maintenant » dans le menu de droite** (`#hubOnlineUsersList`, `ACCOUNTS.publishPresence`, `CS_BRIDGE.getOnlineUsers`, flux temps réel SSE) : affiche en direct toutes les personnes connectées sur BilIbA avec leur jeu en cours (`Hub`, `🔫 CS`, `👑 FG`, `🏎️ TT`, `🛟 BP`), badge admin/toi et alerte de version si différente.
  - **Blocage multi entre versions différentes** (`NET.showVersionMismatchError`, `VERSION_MISMATCH`) : impossible de rejoindre ou d'héberger un joueur sur une version différente (salons publics, code privé, signalisation WebRTC et DataChannel `HELLO`/`LOBBY_UPDATE`), avec message d'erreur explicite indiquant les deux versions et déclenchement automatique du vérificateur de MÀJ.
  - **Collisions physiques des boulets dans Fall Guys 3D** (*Montagne Couronne XL* & *Montée de Slime XL*) : simulation sous-steppée contre bumpers, pistons mobiles, piliers/bras de sweepers/hammers/fan4, trampolines, murs latéraux et collisions entre boulets + rotation visuelle réelle et anti-blocage.
- **`v27.3` (Classement & Records Temps Réel dans le Hub)** :
  - **Panneau `🏆 Classement & Records BilIbA` intégré directement dans le Hub** (`#hubLeaderboardPanel`, `ARCADE_HUB.refreshLeaderboardUI`) :
    - **Mur des 4 Records Absolus** (Top ELO CS:Source, Roi Fall Guys, Record Turbo Tacot, Record Bouée Prout) toujours visible en un coup d'œil.
    - **5 onglets de classement** : `🏆 Global` (score unifié sur les 4 jeux), `🔫 CS:Source` (ELO, Kills, K/D, Victoires, HS %), `👑 Fall Guys` (Couronnes & Qualifications), `🏎️ Turbo Tacot` (records des 3 circuits *Prairie Pépère*, *Dunes Dorées*, *Col Givré* + classement joueurs) et `🛟 Bouée Prout` (records Solo 1J / Duo 2J / Squad 3–8J + classement).
  - **Synchronisation automatique en temps réel** des nouveaux scores & chronos (CS, Fall Guys, Turbo Tacot, Bouée Prout) via flux temps réel sans recharger la page, avec exclusion automatique des comptes bannis.
- **`v27.2` (Salons Publics & Privés en Temps Réel, Sans Mot de Passe)** :
  - **Suppression totale des mots de passe de salon** : un simple code à 4 chiffres suffit pour les salons privés.
  - **Choix `🌐 Public` / `🔒 Privé`** à la création du salon + bascule instantanée Public ↔ Privé pour l'Hôte directement depuis le salon actif (`#hubToggleVisBtn`).
  - **Liste temps réel des salons publics ouverts** (`#hubPublicRoomsList`, synchronisée via flux SSE + heartbeat 10 s + suppression auto à la fermeture) avec affichage de l'hôte, du jeu en cours, du nombre de joueurs et bouton **Rejoindre en 1 clic**.
- **`v27.1` (Nouveau Menu d'Accueil BilIbA)** :
  - **Refonte visuelle du menu principal (`#gameHub`)** : barre supérieure compacte (pilule compte, pseudo, boutons icônes responsives), bannières d'état sur une seule ligne (`.hub-strip`), **grille 2×2** des 4 jeux avec couleurs d'accent dédiées et **barre latérale sticky « Salon entre potes »** dotée d'onglets *Créer / Rejoindre* + roster + chat intégrés.
  - Conservation 100 % intacte de toutes les fonctionnalités (Comptes unifiés temps réel, Salon Multi P2P 4 jeux, Portail Sécurisé, Vérificateur de MÀJ, Mode Discret `F9`).
- **`v27.0` (BilIbA + Synchronisation Temps Réel des Comptes & Modération)** :
  - **Renommage intégral en `BilIbA`** : toute l'interface, la documentation, le dépôt GitHub (`Loubafritz/BilIbA`) et le site officiel (`https://loubafritz.github.io/BilIbA/`) portent désormais le nom **BilIbA**.
  - **Application instantanée des bannissements & suppressions de compte** : écoute temps réel (`EventSource` SSE + fallback polling rapide) qui déconnecte immédiatement un compte banni ou supprimé, le sort de toute partie en cours et affiche aussitôt la fenêtre plein écran `#hubBannedOverlay` avec le motif exact — **sans avoir besoin de recharger la page**.
- **`v26.5` (Synchronisation Propre des Comptes)** :
  - Réinitialisation propre de la base de comptes en ligne et amélioration de la cohérence multi-appareils.
- **`v26.4` (Base de Comptes En Ligne)** :
  - Connexion à la base de données temps réel en ligne et synchronisation asynchrone fiable des connexions/inscriptions.
- **`v26.3` (Paramètres d'Accès & Politiques Hub)** :
  - Contrôles dynamiques d'accès au Hub, connexion obligatoire au compte et ouverture/fermeture des inscriptions.
- **`v26.2` (Correctif Chargement En Ligne)** :
  - Suppression d'une boucle microtask du watchdog DOM qui pouvait figer le chargement sur navigateur.
- **`v26.1` (Accès Exclusif En Ligne & Confidentialité)** :
  - Exécution exclusivement en ligne sur `https://loubafritz.github.io`, suppression des exports locaux `index.html` et nettoyage des notes publiques.
- **`v26.0` (Système de Comptes Unifié sans Email)** :
  - Nouveau système de comptes (Pseudo + Mot de passe uniquement, sans email, chiffré) avec profil unifié sur les 4 jeux, gestion avancée des rôles et modération.
- **`v25.2` (Bouée Prout 3D Ultra-Fluide 60–144 FPS + Système de MÀJ Auto)** :
  - Correction critique du lag sur Bouée Prout 3D Online (`BP_NET.init()` déplacé au boot) + optimisations GPU/CPU (ombres 1024, DPR ≤ 1.5, nameplates GPU `translate3d`).
  - Ajout du détecteur automatique de mises à jour (`window.HUB_UPDATER`, `version.json`).
- **`v25.1` (Bouée Prout 3D Zéro Lag 120 Hz + Fix Pause Client + Portail Sécurisé)** :
  - Prédiction physique locale 120 Hz + réconciliation douce + fix blocage menu Pause Client sur Bouée Prout 3D Online.
  - Mise en place du portail d'accès sécurisé au Hub.
- **`v25.0` (4e Jeu : Bouée Prout 3D Online Coop P2P + Correctif des Rochers)** :
  - Intégration de 🛟 Bouée Prout 3D Online (1–4 local ou 2–8 Coop P2P) + fix mathématique des rochers bloquants (`buildRocks`, couloir `>= 8,3 m`).
- **`v24.3`** : Correctif hotfix Turbo Tacot 3D Online Client (`q.sampleIndex` + fallback recherche globale + checkpoints locaux).
- **`v24.2`** : Zéro Rollback sur **Fall Guys 3D** & **Turbo Tacot 3D Online** (Client-Autoritaire 60/120 Hz) + Messages instantanés quand un joueur quitte/se déconnecte + Correctif complet de la Free-Cam Spectateur CS:Source.
- **`v24.1`** : Correctif Caméra Client Turbo Tacot Online + Toggle `🤖 Bots IA ON/OFF` dans Turbo Tacot 3D et Fall Guys 3D.
- **`v24.0`** : Intégration complète du Multi P2P Online dans **Turbo Tacot 3D** compatible avec le Salon du Hub.
- **`v23.0`** : Fall Guys 3D XL Edition (8 Grandes Maps jusqu'à 250 m, Difficulté `💀 Extrême`, 3e poutre Jump Showdown).
- **`v22.0`** : Refonte totale des mouvements & de la physique Fall Guys 3D.
- **`v21.0`** : Intégration de **🏎️ Turbo Tacot 3D** comme 3e jeu 3D complet.
- **`v20.0`** : Fall Guys 3D Ultra HD (Shadow Map 2048×2048, Ciel Volumétrique, ACES Filmic, MSAA/FXAA + Bloom).
- **`v19.0`** : Fall Guys 3D *Roi Absolu* (5 épreuves, 11 Skins 3D, Emotes, Stade TV 3D, Spectateur Amis).
- **`v18.0`** : Textures HD Fall Guys, Salon Multi P2P dans le Hub, Comptes unifiés dans le Hub.
- **`v17.0`** : Hub Multi-Jeux (`#gameHub`) + lancement Fall Guys 3D.
- **`v16.0`** : Éditeur de Map 3D Forge + Mode Spectateur Pro.
- **`v15.0`** : Molotov + extinction smoke, Ping 3D, `de_mirage` + `aim_botz`, Killcam, Achat+Drop, Succès & StatTrak™.
- **`v1.0` → `v14.1`** : Moteur CS:Source WebGL, WebRTC P2P, comptes/ELO, post-processing Ultra HD, AWP, smokes opaques, Kofi, Couronne Louis, Visualiseur Fortnite, `F5` TPS, clic droit vendre.
