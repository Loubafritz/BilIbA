# Banc de test Playwright (outil de développement)

```bash
node tools/e2e/run.js solo     # hub, compte, chaque jeu en solo puis retour au hub
node tools/e2e/run.js multi    # 2 navigateurs : salon privé/public, chaque jeu multi, états dans les 2 sens
node tools/e2e/run.js all --games=plugin:kofi-rythmique,plugin:cs-source
```

- Le dépôt local est servi à l'adresse officielle `https://loubafritz.github.io/biliba-game/`
  (le verrou de domaine du site reste actif).
- Base Firebase **réelle**, mais seules les écritures sous `arcade_hub_v26/sig/` et
  `arcade_hub_v26/relay/` partent vraiment. Comptes, présence, salons publics, records et
  invitations sont simulés en mémoire (rien n'est publié).
- Three.js (CDN) est servi depuis une copie locale si le CDN est inaccessible
  (`/tmp/tools/vendor`, voir `harness.js`).
- Le site n'en dépend pas : ce dossier n'est jamais chargé par le hub.
- Le test crée un compte de test **local** (la politique du site peut exiger un compte pour jouer).
- Chaque jeu multi a un « pilote » (`DRIVERS` dans `run.js`) qui lance une vraie partie côté hôte :
  le test exige alors des **états de jeu dans les deux sens**, puis vérifie qu'en revenant au
  menu le jeu a tout rendu au cœur (crochets du salon, DOM inscrit).
- Fall Guys (réservé admin) : refus pour un joueur normal, puis ouverture avec le rôle admin
  donné **localement** au compte de test le temps du test.
- Prérequis : Playwright (`require('playwright')`) et, sans accès aux CDN, les paquets `three`
  r128 / 0.149 dans `/tmp/tools/vendor` (voir `harness.js`).
