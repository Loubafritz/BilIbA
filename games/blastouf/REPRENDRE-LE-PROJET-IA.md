# Blastouf — instructions pour l'IA qui reprend le projet

Ce fichier est fait pour une IA (ou un développeur) qui continue Blastouf. Lis-le en entier avant de toucher au code.

## 1. Ce qu'est le jeu

Blastouf est un **FPS web original en 3D cartoon** (blasters à mousse, tomates, bombes à eau). Il tient dans **un seul fichier `index.html`** qui utilise **Three.js r128** (chargé depuis cdnjs, avec un repli sur `three.min.js` à côté du fichier si on est hors ligne). Il n'y a ni serveur ni bundler, et aucune autre dépendance.

Règles fixées par le propriétaire (Mattheo) :
- Le jeu doit rester **original** : aucun nom, personnage, carte ou visuel copié d'un jeu existant. On peut s'inspirer des mécaniques (par exemple celles de CS), mais pas copier.
- Le style du menu reprend celui de Roulé-Boulé (https://loubafritz.github.io/biliba/roule-boule/) : cartes blanches arrondies, gros contour `#2b1d4f`, ombre dure, polices Lilita One et Nunito, jaune `#ffd23f` et rose `#ff5fa2`.
- Le **skin Kofi** est le skin par défaut et doit rester : peau noire, locks noires, habillé tout en vert, sac à dos rouge.
- Le jeu doit rester **intégrable dans le Hub BilIbA** (https://github.com/Loubafritz/biliba) pour le jeu en ligne. Voir `INTEGRATION-BILIBA.md`.
- Tous les textes sont **en français**.
- Mattheo t'autorise à ajouter tes propres idées sans demander. Une fois fini, il veut le zip sur Gofile.

## 2. Les sources

`index.html` est **généré** : on concatène les fichiers du dossier `src/`, dans cet ordre (voir `src/build.sh`) :

| Fichier | Contenu |
|---|---|
| `head.html` | `<head>`, tout le CSS (menu, HUD, boutique…) et le HTML du HUD et des contrôles tactiles |
| `a_data.js` | Données : armes (`WEAP`), recul (`RECOIL`), boutique (`SHOP`), skins (`SKINS`), cartes (`MAPS`), modes (`MODES`), formats, modificateurs, sauvegarde (`sel`, `STATS`) |
| `b_world.js` | Monde : grille de la carte, boîtes solides, collisions (`groundAt`, `pushOut`), rayons (`rayWorld`, `rayPlayer`), pathfinding des bots (`pathTo`) |
| `c_render.js` | Rendu : scène, matériaux toon, contours (coque inversée), construction de la carte, personnages (`buildChar`, `dressSkin`, `animChar`), modèles d'armes, arme en vue subjective (`VM`), effets |
| `d_game.js` | Partie : joueurs, déplacement, tir, recul, projectiles, dégâts (`hurt`, `kill`), modes et manches, bots (`botThink`, `botGoal`), bonus, fumigènes et flashs, mode Bombe, économie et boutique, repérage radar, marquage, bruits de pas |
| `e_ui.js` | Interface : menu à onglets, aperçu 3D du skin, HUD (`ui.hud`), radar, tableau des scores, résultats, pause, boutique |
| `f_main.js` | Sons et musique en WebAudio (tout est synthétisé), commandes clavier/souris/tactile, blocage de Ctrl+D, plein écran, réseau BilIbA (`NET`), boucle principale (`step`), caméra |

**Pour reconstruire :** depuis le dossier qui contient `src/`, lance `bash src/build.sh`. Le script attend le chemin `/home/user/bf` : adapte-le, ou fais simplement `cat src/head.html src/a_data.js src/b_world.js src/c_render.js src/d_game.js src/e_ui.js src/f_main.js > index.html`. Ensuite, vérifie la syntaxe en extrayant le gros bloc `<script>` et en lançant `node --check` dessus.

Si tu n'as que `index.html`, tu peux aussi le modifier directement. Les sections portent des titres en commentaire (`// ===== … =====`).

## 3. Comment marche le jeu (l'essentiel)

- **Carte** : une grille ASCII dont 1 case fait 2 m. On écrit seulement la moitié haute, et la moitié basse est créée par symétrie centrale, ce qui rend les cartes équitables. Légende dans `a_data.js` : `#` mur haut, `w` muret, `b` caisse, `1` à `5` plateformes de hauteur 0,8 m × n (on monte les marches de 0,8 m), `J` tremplin, `A`/`B` apparitions, `F`/`G` drapeaux, `K` centre de la colline, `H` soin, `W` arme, `P` décor.
- **Joueurs** : `G.players`. Les positions sont `x, y, z`, et `yaw = 0` regarde vers −z. `G.me` est le joueur local.
- **Autorité** : `G.auth` vaut vrai en solo et chez l'hôte. Seul l'hôte applique les dégâts, les scores, les bots, les projectiles, la bombe et l'argent. Un client simule seulement son propre déplacement et ses tirs, puis envoie des événements (`hit`, `proj`, `plant`, `defuse`, `buy`, `ping`) que l'hôte vérifie.
- **Modes** : `tdm`, `ffa`, `ctf`, `koth`, `elim`, `bomb`, `gun`, `train`. `isRounds(mode)` vaut vrai pour `elim` et `bomb` (une vie par manche, `roundOver` puis `newRound`). L'économie (`G.eco`) est active dans ces deux modes si l'option est cochée.
- **Mode Bombe** : les camps alternent à chaque manche (`G.att`). Les sites A et B sont calculés automatiquement dans la moitié des défenseurs (`computeSites`). On pose en 3 s et on désamorce en 5 s (2,5 s avec la pince), en maintenant E. La bombe explose au bout de 40 s.
- **Recul** : `p.punchP` et `p.punchY` s'accumulent à chaque tir selon `RECOIL[arme]`, puis reviennent à zéro. Les balles partent vers la visée plus le recul, et la caméra montre la moitié du recul.
- **Sons** : `sfx(nom, source)` gère l'atténuation selon la distance et la stéréo gauche/droite. Il n'y a aucun fichier audio.

## 4. Tester

Paramètres d'URL :
- `?test` expose `window.__T` (avec `sel`, `NET` et le getter `G`). `__auto()` fait jouer le joueur local comme un bot.
- `?norender` simule 12 pas par image sans rendu : on peut jouer une partie de 5 minutes en quelques secondes.
- `?fast` multiplie la vitesse par 3, avec rendu.

Méthode utilisée jusqu'ici : `puppeteer-core` avec Chrome headless (`--use-angle=swiftshader`). On intercepte la requête cdnjs pour servir `three.min.js` (version 0.128.0 sur npm) localement. Un script lance chaque mode avec `__auto()` et vérifie que la partie arrive à `G.state === 'end'` et que `window.__ERR` reste vide.

**En ligne** : une page `hub.html` avec deux iframes (hôte et client) et un faux Hub qui relaie les messages `BF_…` (voir `INTEGRATION-BILIBA.md`, section 3).

## 5. Pièges connus

- `addM(parent, geo, couleur, position, rotation, échelle, options)` : la **rotation passe avant l'échelle**. Les inverser a déjà donné une main géante en vue subjective.
- Dans les chaînes de remplacement en Python, attention aux sauts de ligne dans les chaînes simples.
- Le rendu WebGL logiciel des tests est lent : en mode rendu, le temps de jeu avance plus lentement que le temps réel. Attends un état (`G.state === 'play'`) plutôt qu'un nombre de secondes.
- En ligne, un client ne connaît que ce qui passe dans l'instantané : pense à y ajouter tout nouvel état partagé (fonction `NET.tick`, côté hôte, et `applySnap`, côté client).
- Ctrl+D et les raccourcis de jeu sont bloqués dans un écouteur `keydown` en phase de capture (`BLOCK_CTRL`). Garde-le.

## 6. Idées pas encore faites (proposées à Mattheo)

- Super-pouvoir propre à chaque skin, chargé par les K.O.
- Sauts contre les murs, esquive, glissade plus nerveuse
- Échelles, passerelles et tyroliennes sur les cartes
- Modes Zombies-mousse (vagues) et Ballon-prisonnier
- Défis quotidiens et cosmétiques à débloquer
- Bots qui se couvrent et contournent

## 7. Livraison

1. Reconstruire `index.html` et le tester.
2. Zipper `index.html`, `three.min.js`, `INTEGRATION-BILIBA.md`, ce fichier et le dossier `src/`.
3. Envoyer le zip sur Gofile : `curl -F file=@Blastouf.zip https://upload.gofile.io/uploadfile`. Le lien est dans `data.downloadPage`.

## 8. Intégration dans Biliba (dépôt `biliba-game`)

Le jeu vit maintenant dans `games/blastouf/` du dépôt `Loubafritz/biliba-game` (Biliba v1). Ce qui a changé par rapport à la version autonome :

- **Sources renommées** : les morceaux de `src/` portent l'extension `.part` (`a_data.part`, `b_world.part`…), car ils ne sont pas du JavaScript valide tout seuls et le contrôle `biliba-check` vérifie la syntaxe de tous les `.js`. Pour reconstruire : `bash games/blastouf/src/build.sh` (le script trouve son dossier tout seul).
- **Three.js** : chargé depuis `three.min.js` du dossier (r128 officiel, identique au paquet npm `three@0.128.0`), plus depuis cdnjs.
- **Réseau** : le jeu inclut `../_sdk/biliba-game.js`. Le code réseau garde ses messages internes `BF_…` : `NET.toParent` les traduit en `BILIBA.sendState / sendInput / sendEvent / sendEventTo`, et `bfBridge()` (dans `f_main.part`) convertit `BILIBA.onParty`, `on('state')`, `on('input')`, `on('event')`, `on('peerLeft')` vers `NET.onMsg`. Aucun changement n'est nécessaire dans le hub (`index.html`, `hub/`, `core/`) : **ne pas suivre la section 5 de `INTEGRATION-BILIBA.md`**, elle décrit l'ancien hub.
- **Fin de partie** : `BILIBA.result(K.O.)` (record « K.O. » sur la carte du jeu) et, en cas de victoire, le défi du jour `blastouf:victoire` déclaré dans `game.json`.
- **Bouton Retour** : `BILIBA.returnToHub()`.
- À chaque modification du jeu : augmenter `"version"` dans `game.json`, reconstruire `index.html`, puis `node tools/biliba-check.js --base origin/main`.
