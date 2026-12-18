# Instructions pour GitHub Copilot — Biliba

Ce dépôt est modifié par plusieurs IA en parallèle. Avant toute modification, lis et applique **AGENTS.md** (à la racine) : toujours repartir de `main` à jour, jamais de réécriture complète d'un fichier depuis une vieille copie, et `node tools/biliba-check.js --base origin/main` doit être ✅ avant une PR.

**Pour créer un nouveau jeu** : suis la section 2 de AGENTS.md et `games/README.md` — un jeu = un dossier `games/<id>/` (copie de `games/_template/`), sans toucher à `index.html`, `hub/` ou `cs-source/`.
