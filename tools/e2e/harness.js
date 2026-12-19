/* Biliba — banc de test Playwright (outil de dev, pas chargé par le site).
   - sert le dépôt local à l'adresse officielle https://loubafritz.github.io/<repo>/ ;
   - simule l'API GitHub (liste des dossiers games/) avec le disque local ;
   - base Firebase réelle, mais SEULES les écritures sous arcade_hub_v26/sig/ et
     arcade_hub_v26/relay/ partent vraiment ; toutes les autres écritures (comptes,
     présence, salons publics, records, invitations) sont simulées en mémoire ;
   - les CDN de Three.js sont servis depuis node_modules local s'ils sont fournis. */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.md': 'text/plain' };
const FB = 'https://biliba-default-rtdb.europe-west1.firebasedatabase.app';

function startFakeStore() {
  return { writes: [], publicRooms: {}, realWrites: [], saves: {} };
}

async function setupContext(ctx, opt) {
  const root = opt.root, repo = opt.repo || 'biliba-game';
  const store = opt.store;
  const base = `https://loubafritz.github.io/${repo}/`;
  await ctx.route(`https://loubafritz.github.io/${repo}/**`, async route => {
    const u = new URL(route.request().url());
    let rel = decodeURIComponent(u.pathname.slice(repo.length + 2));
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const fp = path.join(root, rel);
    if (!fp.startsWith(root) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) return route.fulfill({ status: 301, headers: { location: route.request().url().split('?')[0] + '/' } });
      return route.fulfill({ status: 404, body: 'not found' });
    }
    return route.fulfill({ status: 200, headers: { 'content-type': MIME[path.extname(fp)] || 'application/octet-stream', 'cache-control': 'no-store' }, body: fs.readFileSync(fp) });
  });
  await ctx.route('https://api.github.com/**', async route => {
    const u = new URL(route.request().url());
    if (/\/contents\/games$/.test(u.pathname)) {
      const dir = path.join(root, 'games');
      const list = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => ({ name: d.name, type: 'dir' }));
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(list) });
    }
    if (/version\.json|releases/.test(u.pathname)) return route.fulfill({ status: 404, body: '{}' });
    return route.fulfill({ status: 404, body: '{}' });
  });
  await ctx.route('https://raw.githubusercontent.com/**', route => {
    const fp = path.join(root, 'version.json');
    return route.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(fp) });
  });
  // Firebase Authentication simulée (aucun compte réel créé) : signUp / signInWithPassword / update / jeton.
  if (!store.authUsers) store.authUsers = {};
  await ctx.route(/https:\/\/(identitytoolkit|securetoken)\.googleapis\.com\/.*/, async route => {
    const req = route.request(); const url = req.url();
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (_) {}
    const ok = j => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(j) });
    const ko = m => route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: { code: 400, message: m } }) });
    const tok = u => ({ localId: u.uid, email: u.email, idToken: 'fake-id-' + u.uid, refreshToken: 'fake-rt-' + u.uid, expiresIn: '3600' });
    if (/securetoken/.test(url)) { const uid = String(req.postData() || '').split('fake-rt-')[1] || 'x'; return ok({ id_token: 'fake-id-' + uid, refresh_token: 'fake-rt-' + uid, user_id: uid, expires_in: '3600' }); }
    if (/accounts:signUp/.test(url)) { if (store.authUsers[body.email]) return ko('EMAIL_EXISTS'); const u = store.authUsers[body.email] = { uid: 'u' + Math.random().toString(36).slice(2, 12), email: body.email, pwd: body.password }; return ok(tok(u)); }
    if (/accounts:signInWithPassword/.test(url)) { const u = store.authUsers[body.email]; if (!u || u.pwd !== body.password) return ko('INVALID_LOGIN_CREDENTIALS'); return ok(tok(u)); }
    if (/accounts:update/.test(url)) { const u = Object.values(store.authUsers).find(x => 'fake-id-' + x.uid === body.idToken); if (!u) return ko('INVALID_ID_TOKEN'); if (body.password) u.pwd = body.password; return ok(tok(u)); }
    return ko('UNSUPPORTED');
  });
  const vendor = opt.vendor || '/tmp/tools/vendor';
  await ctx.route(/https:\/\/(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net)\/.*three.*\.js/, route => {
    const url = route.request().url();
    const v = /r128|0\.128/.test(url) ? 'three-0.128.0' : 'three-0.149.0';
    const fp = path.join(vendor, v, 'package/build/three.min.js');
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(fp) });
  });
  await ctx.route(FB + '/**', async route => {
    const req = route.request();
    const u = new URL(req.url());
    const m = req.method();
    const p = u.pathname;
    const real = /^\/arcade_hub_v26\/(sig|relay)\//.test(p);
    if (m === 'GET') {
      if (/^\/arcade_hub_v26\/publicRooms(\.json|\/)/.test(p)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(store.publicRooms) });
      // (v1.7) sauvegardes de jeux : simulées en mémoire (jamais lues ni écrites dans la vraie base)
      if (/^\/biliba_saves_v1\//.test(p)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(store.saves[p] === undefined ? null : store.saves[p]) });
      return route.continue();
    }
    if (/^\/biliba_saves_v1\//.test(p)) { if (m === 'DELETE') delete store.saves[p]; else { try { store.saves[p] = JSON.parse(req.postData() || 'null'); } catch (_) {} } }
    if (real) { store.realWrites.push(m + ' ' + p); return route.continue(); }
    store.writes.push(m + ' ' + p);
    const pr = /^\/arcade_hub_v26\/publicRooms\/([^/]+)\.json$/.exec(p);
    if (pr) {
      if (m === 'DELETE') delete store.publicRooms[pr[1]];
      else { try { store.publicRooms[pr[1]] = JSON.parse(req.postData() || 'null'); } catch (_) {} }
    }
    const body = m === 'POST' ? JSON.stringify({ name: '-fake' + Date.now() }) : (req.postData() || 'null');
    return route.fulfill({ status: 200, contentType: 'application/json', body });
  });
  return base;
}

async function launch() {
  return chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
}

const IGNORE = [/fonts\.(googleapis|gstatic)/, /favicon/, /ERR_INTERNET_DISCONNECTED/, /net::ERR_FAILED.*(fonts|api\.github)/, /GPU stall due to ReadPixels/, /WebGL: INVALID_OPERATION/, /AudioContext was not allowed/, /Automatic fallback to software WebGL/, /404 \(Not Found\)/];
function watch(page, label) {
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') { const t = msg.text(); if (!IGNORE.some(r => r.test(t))) errors.push(`[${label}] console: ${t}`); } });
  page.on('pageerror', err => errors.push(`[${label}] pageerror: ${err.message}`));
  return errors;
}

module.exports = { launch, setupContext, startFakeStore, watch, FB };
