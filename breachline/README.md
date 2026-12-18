# Breachline

Jeu de tir tactique en équipe pour navigateur, original (nom, cartes, armes, skins et interface propres), construit avec Three.js. Aucune étape de build : ce sont des fichiers statiques.

## Contenu

- **Modes** : Compétitif 5v5 (premier à 13), Casual 5v5, Wingman 2v2 (premier à 9), Duel 1v1, Deathmatch, Entraînement de visée (cible 60 s + bots passifs).
- **Cartes** : Sandfort, Harbor, Foundry (5v5) · Courtyard, Canal (2v2) · The Pit, Aim: Crossfire (1v1/aim) · Training Range.
- **Règles de round** : phase d'achat, économie (bonus de défaite progressif, récompenses par arme), charge à planter/désamorcer (kit), mi-temps avec changement de côté, MVP.
- **Combat** : 13 armes + couteau + 3 grenades (frag, flash, fumigène), recul déterministe, imprécision en mouvement/saut, dégâts par zone (tête/torse/ventre/jambes), armure et casque, poignardage dans le dos.
- **Animations** : sortie d'arme, rechargement (chargeur qui sort), inspection (F), recul, balancement, coups de couteau, lancer de grenade, personnages qui marchent, s'accroupissent et tombent.
- **Cosmétiques** : skins d'armes, 6 couteaux (Karambit, Butterfly, Bayonet, Bowie, Tanto, Combat), 4 types de gants, ouverture de caisses, aperçu 3D.
- **Bots** : 4 niveaux, achats, rotations, plantage/désamorçage, désactivables.
- **Profil** : rang par mode (Compétitif, Wingman, Duel), niveau/XP, stats (kills, K/D, HS %, précision, victoires…), 16 succès, historique.
- **Réglages** : sensibilité, FOV, éditeur de viseur (code partageable), touches, qualité, volume, **blocage des raccourcis navigateur** (Ctrl+D, Ctrl+S, Ctrl+F, Ctrl+R… sont bloqués en jeu ; en plein écran, Chrome/Edge permettent aussi de capturer Ctrl+W/Ctrl+T grâce au Keyboard Lock).

## Lancer en local

```bash
cd server
npm install
node server.js
```

Puis ouvrir `http://localhost:8080/?ws=ws://localhost:8080`. Sans `?ws=`, le jeu fonctionne quand même : solo contre les bots, et salons entre onglets du même navigateur.

Sur un serveur public, place-le derrière HTTPS et utilise `?ws=wss://ton-domaine`.

## Multijoueur : trois transports

| Transport | Quand | Comment |
|---|---|---|
| `ws` | page servie avec `?ws=wss://…` | relais `server/server.js` (salons par code) |
| `hub` | jeu chargé dans une iframe de ton hub | ton hub relaie les messages (voir ci-dessous) |
| `local` | par défaut | BroadcastChannel, entre onglets du même navigateur (pratique pour tester) |

L'hôte du salon fait tourner les bots et l'arbitrage des rounds ; chaque joueur simule son propre personnage et envoie son état 20 fois par seconde.

## Intégration dans ton hub

### Option A : iframe + postMessage (ton hub fait le relais)

```html
<iframe id="bl" src="https://ton-domaine/breachline/index.html" allow="fullscreen; keyboard-map" allowfullscreen></iframe>
```

Messages **du jeu vers le hub** (`event.data.source === 'breachline'`) :

| `type` | `data` | Rôle |
|---|---|---|
| `ready` | `{ id, name }` | le jeu est chargé |
| `join` | `{ id, name }` | le joueur ouvre le salon `room` |
| `invite` | `{ code }` | un salon vient d'être créé : affiche le code / envoie des invitations |
| `send` | message de jeu | à relayer **à tous les autres membres** du même `room` |
| `leave` | `{}` | le joueur quitte le salon |

Messages **du hub vers le jeu** (`source: 'breachline-hub'`) :

```js
// relayer un message reçu d'un autre joueur du salon
frame.contentWindow.postMessage({ source: 'breachline-hub', type: 'message', data: msg }, '*');
// faire rejoindre un salon (ex. clic sur une invitation)
frame.contentWindow.postMessage({ source: 'breachline-hub', type: 'join-room', room: 'ABC123' }, '*');
// imposer le pseudo du compte hub
frame.contentWindow.postMessage({ source: 'breachline-hub', type: 'profile', name: 'Pseudo' }, '*');
```

Relais minimal côté hub (avec ton propre socket) :

```js
window.addEventListener('message', e => {
  const m = e.data;
  if (!m || m.source !== 'breachline') return;
  if (m.type === 'join') hubSocket.emit('bl-join', m.room);
  if (m.type === 'send') hubSocket.emit('bl-send', m.room, m.data);
  if (m.type === 'invite') showInvite(m.data.code);
});
hubSocket.on('bl-msg', data => frame.contentWindow.postMessage({ source: 'breachline-hub', type: 'message', data }, '*'));
```

### Option B : le relais fourni

Héberge `server/` et charge l'iframe avec `?ws=wss://ton-domaine`. Le hub n'a alors qu'à partager les codes de salon (ou les liens `…/index.html#join-CODE`).

### API JavaScript (même origine)

```js
frame.contentWindow.BreachlineAPI.createLobby({ mode: 'wingman', map: 'courtyard' });
frame.contentWindow.BreachlineAPI.joinLobby('ABC123');
frame.contentWindow.BreachlineAPI.setName('Pseudo');
frame.contentWindow.BreachlineAPI.getProfile(); // rangs, stats, succès
```

## Commandes

ZQSD se déplacer (touches physiques : sur un clavier QWERTY ce sont WASD) · Espace sauter · Ctrl accroupi · Maj marcher (silencieux) · Clic gauche tirer · Clic droit lunette / coup lourd au couteau · R recharger · F inspecter · E utiliser / planter / désamorcer / ramasser · G jeter l'arme · B achats · Tab scores · 1–5 armes · Q dernière arme · Molette changer d'arme · Échap pause.

Les touches suivent leur position physique, donc ZQSD fonctionne directement en AZERTY ; tout se change dans Réglages → Contrôles.

## Limites connues

- La progression (profil, inventaire, rang) est sauvegardée dans le navigateur (localStorage). Pour un rang partagé entre joueurs, il faut le stocker côté hub (via `getProfile()`).
- Le réseau fait confiance aux clients (chaque joueur annonce ses touches) : très bien entre amis, pas adapté à du matchmaking public anti-triche.
- Avec le transport `local`, l'onglet de l'hôte doit rester visible (les navigateurs mettent en pause les onglets cachés).
