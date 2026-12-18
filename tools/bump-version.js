#!/usr/bin/env node
/* =========================================================================
   BILIBA — CHANGER LA VERSION PARTOUT EN UNE COMMANDE
     node tools/bump-version.js v28.19 "Titre court de la mise à jour" ["note 1" "note 2" …]
   Met à jour : cs-engine GAME_VERSION (games/cs-source/), hub-controller LOCAL_VER (+ commentaire),
   index.html (toutes les mentions vX.Y et ?v=X.Y), version.json,
   README (titre, « Version actuelle », « Dernière mise à jour ») et ajoute
   une entrée de changelog à compléter.
   Ensuite : complète le changelog du README puis lance node tools/biliba-check.js
   ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const [, , NEW, TITLE, ...NOTES] = process.argv;
if (!/^v\d+(\.\d+)+$/.test(NEW || '') || !TITLE) {
  console.log('Usage : node tools/bump-version.js v28.19 "Titre de la mise à jour" ["note 1" …]');
  process.exit(1);
}
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const wr = (f, s) => fs.writeFileSync(path.join(ROOT, f), s);
const vj = JSON.parse(rd('version.json'));
const OLD = vj.version;
if (OLD === NEW) { console.log(`Déjà en ${NEW}.`); process.exit(0); }
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const oldN = OLD.slice(1), newN = NEW.slice(1);
const today = new Date();
const iso = today.toISOString().slice(0, 10);
const fr = iso.split('-').reverse().join('/');

// cœur : core/version.js
if (fs.existsSync(path.join(ROOT, 'core/version.js'))) {
  let cv = rd('core/version.js');
  cv = cv.replace(/BILIBA_VERSION = '[^']*';/, `BILIBA_VERSION = '${NEW}';`);
  wr('core/version.js', cv);
}
// cs-engine
const CE = fs.existsSync(path.join(ROOT, 'games/cs-source/cs-engine.js')) ? 'games/cs-source/cs-engine.js' : 'cs-source/cs-engine.js';
let ce = rd(CE);
ce = ce.replace(/const GAME_VERSION = '[^']*';/, `const GAME_VERSION = '${NEW}';`);
wr(CE, ce);
// hub-controller
let hc = rd('hub/hub-controller.js');
hc = hc.replace(/(LOCAL_VER = [^;]*')v[\d.]+(')/, `$1${NEW}$2`).replace(/(AUTO-UPDATE CHECKER \()v[\d.]+(\))/, `$1${NEW}$2`);
wr('hub/hub-controller.js', hc);
// index.html : toutes les mentions de la version courante
// (v1) + pages des jeux du cœur (CS:Source, Fall Guys) qui affichent la version et chargent leurs scripts avec ?v=
for (const f of ['index.html', 'games/cs-source/index.html', 'games/fall-guys/index.html']) {
  if (!fs.existsSync(path.join(ROOT, f))) continue;
  let ix = rd(f);
  ix = ix.replace(new RegExp(esc(OLD) + '(?![\\d])', 'g'), NEW).replace(new RegExp('\\?v=' + esc(oldN) + '(?![\\d])', 'g'), '?v=' + newN);
  wr(f, ix);
}
// version.json
vj.version = NEW; vj.date = iso; vj.title = TITLE; vj.notes = NOTES.length ? NOTES : [TITLE];
wr('version.json', JSON.stringify(vj, null, 2) + '\n');
// README
let rm = rd('README.md');
rm = rm.replace(/(^# .*\(`)v[\d.]+(`\))/m, `$1${NEW}$2`)
  .replace(/(\*\*Version actuelle\*\* : `)v[\d.]+(`) \([^\n]*\)\./, `$1${NEW}$2 (*${TITLE}*).`)
  .replace(/(\*\*Dernière mise à jour\*\* : `)v[\d.]+(`) \([^\n]*\)\./, `$1${NEW}$2 (**${TITLE}**).`);
if (!rm.includes(`### ${NEW} `)) {
  const entry = `### ${NEW} (${fr})\n- **${TITLE}**${NOTES.map(n => '\n- ' + n).join('')}\n\n`;
  rm = rm.replace(/^### v[\d.]+ /m, m => entry + m);
}
wr('README.md', rm);
console.log(`✅ ${OLD} → ${NEW}. Complète l'entrée « ### ${NEW} » du changelog dans README.md, puis lance : node tools/biliba-check.js --base origin/main`);
