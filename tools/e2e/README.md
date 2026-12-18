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
