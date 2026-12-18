#!/usr/bin/env node
/* =========================================================================
   BILIBA — CONTRÔLE AVANT PUSH / PR      node tools/biliba-check.js [--base origin/main]
   -------------------------------------------------------------------------
   Sans option : vérifie l'état du dossier (syntaxe JS, versions cohérentes,
   jeux présents, jeux plugins valides, aucun secret en clair).
   Avec --base <ref> (utilisé par la CI sur chaque PR) : compare en plus
   avec main pour bloquer les « réécritures depuis une vieille copie » :
     - branche pas à jour avec main          → ERREUR
     - fichier existant sur main supprimé    → ERREUR (sauf tools/allowed-deletions.txt)
     - fichier cœur qui rétrécit fortement   → ERREUR
     - entrée du changelog README disparue   → ERREUR
     - jeu / marqueur protégé disparu        → ERREUR
     - cœur modifié sans hausse de version   → ERREUR
   Aucune dépendance : Node 18+ et git suffisent.
   ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = process.env.BILIBA_ROOT ? path.resolve(process.env.BILIBA_ROOT) : path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const baseIdx = args.indexOf('--base');
const BASE = baseIdx >= 0 ? args[baseIdx + 1] : null;
const errors = [], warns = [];
const err = m => errors.push(m), warn = m => warns.push(m);
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const exists = f => fs.existsSync(path.join(ROOT, f));
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const gitShow = (ref, f) => { try { return git('show', `${ref}:${f}`); } catch (_) { return null; } };
// Règles : union de celles du dossier ET de celles de main (une vieille branche ne peut pas les alléger)
const PROTECTED = { coreFiles: [], requiredFiles: [], requiredMarkers: {} };
function addRules(txt) {
  if (!txt) return; let r; try { r = JSON.parse(txt); } catch (_) { return; }
  for (const k of ['coreFiles', 'requiredFiles']) for (const f of r[k] || []) if (!PROTECTED[k].includes(f)) PROTECTED[k].push(f);
  for (const [f, ms] of Object.entries(r.requiredMarkers || {})) { const l = PROTECTED.requiredMarkers[f] = PROTECTED.requiredMarkers[f] || []; for (const m of ms) if (!l.includes(m)) l.push(m); }
}
addRules(exists('tools/protected.json') ? rd('tools/protected.json') : null);
if (BASE) addRules(gitShow(BASE, 'tools/protected.json'));
const CORE = PROTECTED.coreFiles;
// Restructuration déclarée (tools/restructure.json, à vider après la fusion) :
//  - allowShrink : fichiers du cœur qui ont le droit de rétrécir (code DÉPLACÉ, pas effacé) ;
//  - movedMarkers : { "ancien/fichier": { "marqueur": "nouveau/fichier" } } — le marqueur
//    reste vérifié, mais dans son nouveau fichier ;
//  - versionReset : nouvelle numérotation acceptée même si elle est « plus petite » que main.
const RESTRUCT = (() => { try { return exists('tools/restructure.json') ? JSON.parse(rd('tools/restructure.json')) : {}; } catch (_) { return {}; } })();
const movedTo = (f, mk) => (RESTRUCT.movedMarkers && RESTRUCT.movedMarkers[f] && RESTRUCT.movedMarkers[f][mk]) || null;
const allowShrink = Array.isArray(RESTRUCT.allowShrink) ? RESTRUCT.allowShrink : [];
// movedFiles : { "ancien/chemin": "nouveau/chemin" } — fichier DÉPLACÉ (pas effacé) : le nouveau doit exister,
// ses marqueurs protégés sont vérifiés dans le nouveau fichier.
const movedFiles = (RESTRUCT.movedFiles && typeof RESTRUCT.movedFiles === 'object') ? RESTRUCT.movedFiles : {};

/* ---------- 1. Syntaxe JavaScript ---------- */
function checkSyntax(label, code) {
  try { new vm.Script(code, { filename: label }); }
  catch (e) { err(`Syntaxe JS invalide dans ${label} : ${e.message}`); }
}
function inlineScripts(html) {
  const out = [], re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi; let m;
  while ((m = re.exec(html))) {
    const attrs = m[1];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const t = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs);
    if (t && !/^(text|application)\/javascript$/i.test(t[1])) continue; // module, json, importmap…
    out.push(m[2]);
  }
  return out;
}
const listFiles = () => git('ls-files', '-co', '--exclude-standard').split('\n').filter(Boolean).filter(f => exists(f));
const FILES = listFiles();
for (const f of FILES) {
  if (f.startsWith('breachline/') || f.startsWith('menu-proto/') || f.includes('node_modules/')) continue;
  if (f.endsWith('.js')) {
    const code = rd(f);
    if (/^\s*(import|export)\s/m.test(code)) continue; // modules ES : non vérifiés ici
    checkSyntax(f, code.replace(/^#!.*\n/, '\n'));
  } else if (f.endsWith('.html')) {
    inlineScripts(rd(f)).forEach((c, i) => checkSyntax(`${f} <script #${i + 1}>`, c));
  } else if (f.endsWith('.json')) {
    try { JSON.parse(rd(f)); } catch (e) { err(`JSON invalide : ${f} (${e.message})`); }
  }
}

/* ---------- 2. Versions cohérentes ---------- */
function readVersions(get) {
  const v = {};
  const vj = get('version.json'); if (vj) { try { v['version.json'] = JSON.parse(vj).version; } catch (_) {} }
  const cv = get('core/version.js'); if (cv) { const m = /BILIBA_VERSION = '(v[\d.]+)'/.exec(cv); if (m) v['core/version.js BILIBA_VERSION'] = m[1]; }
  const ce = get('games/cs-source/cs-engine.js') || get('cs-source/cs-engine.js'); if (ce) { const m = /const GAME_VERSION = '(v[\d.]+)'/.exec(ce); if (m) v['cs-engine GAME_VERSION'] = m[1]; }
  const hc = get('hub/hub-controller.js'); if (hc) { const m = /LOCAL_VER = [^;]*'(v[\d.]+)'/.exec(hc); if (m) v['hub-controller LOCAL_VER'] = m[1]; }
  const ix = get('index.html');
  if (ix) {
    const m = /class="ap-ver-tag">(v[\d.]+)</.exec(ix); if (m) v['index.html .ap-ver-tag'] = m[1];
    const q = /hub-controller\.js\?v=([\d.]+)/.exec(ix); if (q) v['index.html ?v='] = 'v' + q[1];
  }
  const rm = get('README.md'); if (rm) { const m = /\*\*Version actuelle\*\* : `(v[\d.]+)`/.exec(rm); if (m) v['README Version actuelle'] = m[1]; }
  return v;
}
const cmpVer = (a, b) => {
  const pa = String(a).replace(/^v/, '').split('.').map(Number), pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
};
const cur = readVersions(f => exists(f) ? rd(f) : null);
const curV = cur['version.json'];
for (const [k, v] of Object.entries(cur)) if (v !== curV) err(`Version incohérente : ${k} = ${v} mais version.json = ${curV}. Utilise : node tools/bump-version.js <version> "<titre>"`);
const ix = rd('index.html');
const staleQ = [...ix.matchAll(/\?v=([\d.]+)/g)].map(m => 'v' + m[1]).filter(v => v !== curV);
if (staleQ.length) err(`index.html contient des ?v= périmés (${[...new Set(staleQ)].join(', ')}) au lieu de ${curV}`);

/* ---------- 3. Jeux et marqueurs protégés ---------- */
function checkProtected(get, label) {
  for (const f of PROTECTED.requiredFiles) if (get(f) == null && !(movedFiles[f] && get(movedFiles[f]) != null)) err(`${label}Fichier protégé manquant : ${f}${movedFiles[f] ? ' (ni à son nouvel emplacement ' + movedFiles[f] + ')' : ''}`);
  for (const [f, marks] of Object.entries(PROTECTED.requiredMarkers)) {
    const c = get(f) != null ? get(f) : (movedFiles[f] ? get(movedFiles[f]) : null);
    for (const mk of marks) {
      const to = movedTo(f, mk);
      if (to && to.endsWith('/')) { if (get(to + 'game.json') == null) err(`${label}« ${mk} » : le jeu devait devenir le plugin ${to}, mais ${to}game.json manque`); continue; }
      if (to) { const c2 = get(to); if (c2 == null || !c2.includes(mk)) err(`${label}« ${mk} » devait être déplacé de ${f} vers ${to}, mais ${to} ne le contient pas`); continue; }
      if (c != null && !c.includes(mk)) err(`${label}${f} ne contient plus « ${mk} » (un jeu ou un bloc a été effacé ?)`);
    }
  }
}
checkProtected(f => exists(f) ? rd(f) : null, '');

/* ---------- 4. Jeux plugins games/<id>/ ---------- */
const RESERVED = ['cs', 'rb', 'tt', 'bp', 'bl', 'gm', 'pc', 'kr', 'fg', 'hub'];
if (exists('games')) {
  for (const id of fs.readdirSync(path.join(ROOT, 'games'))) {
    const dir = `games/${id}`;
    if (!fs.statSync(path.join(ROOT, dir)).isDirectory() || id.startsWith('.')) continue;
    if (id === '_sdk') continue;
    if (!id.startsWith('_') && (!/^[a-z0-9][a-z0-9-]{1,31}$/.test(id) || RESERVED.includes(id))) { err(`${dir} : nom de dossier invalide (minuscules, chiffres, tirets ; 2–32 car. ; pas ${RESERVED.join('/')})`); continue; }
    if (!exists(`${dir}/game.json`)) { err(`${dir} : game.json manquant`); continue; }
    let m; try { m = JSON.parse(rd(`${dir}/game.json`)); } catch (e) { err(`${dir}/game.json invalide : ${e.message}`); continue; }
    if (m.id !== id) err(`${dir}/game.json : "id" doit valoir "${id}"`);
    if (!m.name) err(`${dir}/game.json : "name" manquant`);
    const entry = m.entry || 'index.html';
    if (/^[a-z]+:|^\/|\.\./i.test(entry)) err(`${dir}/game.json : "entry" doit rester dans le dossier`);
    else if (!exists(`${dir}/${entry}`)) err(`${dir} : fichier d'entrée ${entry} introuvable`);
    if (m.accent && !/^#[0-9a-f]{3,8}$/i.test(m.accent)) err(`${dir}/game.json : "accent" doit être une couleur #hex`);
    if (exists(`${dir}/${entry}`) && !/_sdk\/biliba-game\.js/.test(rd(`${dir}/${entry}`))) warn(`${dir}/${entry} n'inclut pas ../_sdk/biliba-game.js (retour au hub / multi indisponibles)`);
  }
}

/* ---------- 5. Secrets en clair ---------- */
const SECRET_RE = /ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{35}|sk-[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY|xox[baprs]-[A-Za-z0-9-]{10,}/;
// Exception unique : la clé Web PUBLIQUE de Firebase (identifiant du projet, faite pour être dans le site),
// seulement dans core/cloud-auth.js, sur la ligne « const PUBLIC_WEB_API_KEY = '…' ».
const PUBLIC_KEY_RE = /^const PUBLIC_WEB_API_KEY = 'AIza[0-9A-Za-z_-]{35}';$/m;
for (const f of FILES) {
  if (!/\.(js|html|json|md|css|txt)$/.test(f)) continue;
  let txt = rd(f);
  if (f === 'core/cloud-auth.js') txt = txt.replace(PUBLIC_KEY_RE, '');
  const m = SECRET_RE.exec(txt);
  if (m) err(`Secret probable en clair dans ${f} (« ${m[0].slice(0, 8)}… ») — ne jamais publier de clé/mot de passe`);
}

/* ---------- 6. Comparaison avec main (CI / avant PR) ---------- */
if (BASE) {
  try { git('rev-parse', '--verify', BASE); } catch (_) { err(`Référence ${BASE} introuvable : fais d'abord « git fetch origin main »`); }
  if (!errors.some(e => e.includes('introuvable'))) {
    try { git('merge-base', '--is-ancestor', BASE, 'HEAD'); }
    catch (_) { err(`La branche n'est PAS à jour avec ${BASE}. Fais « git fetch origin main && git merge origin/main », règle les conflits en GARDANT le travail des deux côtés, puis relance ce contrôle.`); }

    const allowDel = exists('tools/allowed-deletions.txt') ? rd('tools/allowed-deletions.txt').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#')) : [];
    let mb = BASE; try { mb = git('merge-base', BASE, 'HEAD').trim(); } catch (_) {}
    // compare l'ancêtre commun au DOSSIER DE TRAVAIL (inclut les modifs non commitées)
    const diff = git('diff', '--name-status', '--no-renames', mb).split('\n').filter(Boolean).map(l => l.split('\t'));
    const changed = diff.map(d => d[1]);
    for (const [st, f] of diff) if (st === 'D' && !allowDel.includes(f) && !(movedFiles[f] && exists(movedFiles[f]))) err(`Fichier de main supprimé : ${f}. Si c'est voulu, ajoute-le dans tools/allowed-deletions.txt (et explique pourquoi dans la PR).`);

    for (const f of CORE) {
      const nf = exists(f) ? f : (movedFiles[f] && exists(movedFiles[f]) ? movedFiles[f] : null);
      const a = gitShow(BASE, f); if (a == null || !nf) continue;
      const la = a.split('\n').length, lb = rd(nf).split('\n').length;
      if (lb < la * 0.9 && la - lb > 40 && allowShrink.includes(f)) warn(`${f} passe de ${la} à ${lb} lignes (−${la - lb}) : rétrécissement déclaré dans tools/restructure.json (code déplacé).`);
      else if (lb < la * 0.9 && la - lb > 40) err(`${f} passe de ${la} à ${lb} lignes (−${la - lb}). Ça ressemble à une réécriture depuis une ancienne copie : repars de la version de main et fais des modifications ciblées.`);
    }
    const oldReadme = gitShow(BASE, 'README.md');
    if (oldReadme) {
      const now = rd('README.md');
      for (const h of oldReadme.match(/^### v[\d.]+.*$/gm) || []) if (!now.includes(h.trim())) err(`README : l'entrée de changelog « ${h.trim()} » de main a disparu (fichier écrasé par une ancienne version ?)`);
    }
    // tout ce qui était protégé ET présent sur main doit l'être encore
    for (const f of PROTECTED.requiredFiles) if (gitShow(BASE, f) != null && !exists(f) && !(movedFiles[f] && exists(movedFiles[f]))) err(`Fichier protégé présent sur main mais supprimé ici : ${f}`);
    for (const [f, marks] of Object.entries(PROTECTED.requiredMarkers)) {
      const nf = exists(f) ? f : (movedFiles[f] && exists(movedFiles[f]) ? movedFiles[f] : null);
      const old = gitShow(BASE, f); if (old == null || !nf) continue;
      const now = rd(nf);
      for (const mk of marks) if (old.includes(mk) && !now.includes(mk) && !movedTo(f, mk)) err(`${f} : « ${mk} » existait sur main et a disparu`);
    }

    const coreTouched = changed.filter(f => !f.startsWith('games/') && !f.startsWith('.github/') && !f.startsWith('tools/') && !['CLAUDE.md', 'AGENTS.md', 'GEMINI.md', 'CONTRIBUTING.md', '.cursorrules'].includes(f));
    const baseV = readVersions(f => gitShow(BASE, f))['version.json'];
    const reset = RESTRUCT.versionReset && curV === RESTRUCT.versionReset && baseV !== curV;
    if (reset) warn(`Nouvelle numérotation déclarée dans tools/restructure.json : ${baseV} → ${curV}.`);
    if (coreTouched.length && baseV && curV && cmpVer(curV, baseV) <= 0 && !reset) err(`Des fichiers du cœur ont changé (${coreTouched.slice(0, 4).join(', ')}${coreTouched.length > 4 ? '…' : ''}) mais la version reste ${curV} (main : ${baseV}). Lance : node tools/bump-version.js <version suivante> "<titre>"`);
    if (!coreTouched.length && changed.some(f => f.startsWith('games/'))) console.log('ℹ️  PR « jeu plugin » uniquement : pas besoin de changer la version du hub.');
  }
}

/* ---------- Bilan ---------- */
for (const w of warns) console.log('⚠️  ' + w);
for (const e of errors) console.log('❌ ' + e);
if (errors.length) { console.log(`\n${errors.length} erreur(s) : corrige avant de pousser / fusionner.`); process.exit(1); }
console.log(`✅ Contrôle Biliba OK (version ${curV}${BASE ? ', comparé à ' + BASE : ''}).`);
