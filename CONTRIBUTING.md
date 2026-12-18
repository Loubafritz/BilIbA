# Contribuer à Biliba

Plusieurs personnes (et leurs IA) travaillent sur Biliba en même temps.
**Toutes les règles sont dans [`AGENTS.md`](AGENTS.md).** En résumé :

## 🎮 Créer un nouveau jeu

1. `git fetch origin main && git merge origin/main`
2. `cp -r games/_template games/mon-jeu`
3. Remplir `games/mon-jeu/game.json` et écrire le jeu dans `games/mon-jeu/index.html`
   (avec `<script src="../_sdk/biliba-game.js"></script>`).
4. Tester avec `?bgdev=mon-jeu` sur le site.
5. `node tools/biliba-check.js --base origin/main` → ✅
6. PR qui ne touche **que** `games/mon-jeu/`.

Le hub ajoute le jeu au menu tout seul après la fusion. Guide complet et SDK
multijoueur : [`games/README.md`](games/README.md).

## 🛠️ Modifier le hub ou un jeu existant

- Toujours partir de `main` à jour, modifications ciblées (jamais de fichier réécrit en entier).
- `node tools/bump-version.js v28.XX "Titre"` puis compléter le changelog du `README.md`.
- `node tools/biliba-check.js --base origin/main` → ✅ avant la PR.

La CI **Biliba Guard** vérifie tout ça automatiquement sur chaque PR.
