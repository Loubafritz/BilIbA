/* Usage : node tools/e2e/run.js [solo|multi|all] [--games=id1,id2] [--repo=biliba-game]
   Voir harness.js. Sort en code 1 si une vérification échoue. */
'use strict';
const path = require('path');
const H = require('./harness');
const args = process.argv.slice(2);
const mode = args.find(a => !a.startsWith('--')) || 'all';
const opt = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => { const [k, v] = a.slice(2).split('='); return [k, v === undefined ? true : v]; }));
const ROOT = path.resolve(__dirname, '../..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const ok = (name, pass, info = '') => { results.push({ name, pass, info }); console.log(`${pass ? '✅' : '❌'} ${name}${info ? ' — ' + info : ''}`); };

async function openHub(browser, store, label) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const base = await H.setupContext(ctx, { root: ROOT, repo: opt.repo || 'biliba-game', store });
  const page = await ctx.newPage();
  const errors = H.watch(page, label);
  await page.goto(base + (opt.nodev ? '' : '?bgdev=_template'), { waitUntil: 'load' });
  await page.waitForFunction(() => window.ARCADE_HUB && window.HUB_AP && (window.BILIBA_CORE || window.CS_BRIDGE), null, { timeout: 30000 });
  await sleep(2500);
  // La politique en ligne peut exiger un compte : on crée un compte de test LOCAL
  // (l'écriture vers la base est simulée par le banc de test, rien n'est publié).
  const nick = 'e2e' + label.replace(/[^a-z]/gi, '').slice(0, 6) + Math.floor(Math.random() * 1e5);
  const reg = await page.evaluate(n => { const B = window.BILIBA_CORE || window.CS_BRIDGE; const r = B.register(n, 'TestE2e!' + n, 'TestE2e!' + n); return JSON.stringify(r || null); }, nick);
  await sleep(800);
  const logged = await page.evaluate(() => !!(window.BILIBA_CORE || window.CS_BRIDGE).getActiveAccount());
  if (!logged) console.log('⚠️ compte de test non créé : ' + reg);
  return { ctx, page, errors, nick };
}

const gameList = async page => opt.games ? String(opt.games).split(',') : page.evaluate(() => (window.HUB_AP.listGames ? window.HUB_AP.listGames() : []).filter(g => !g.isDirect && !g.adminOnly).map(g => g.id));
const activeGame = page => page.evaluate(() => window.ACTIVE_GAME);

async function launch(page, id) {
  await page.evaluate(id => window.HUB_AP.launchGameById(id), id);
}
async function backToHub(page) {
  await page.evaluate(() => window.ARCADE_HUB.openHub(true));
  await sleep(800);
  return activeGame(page);
}

async function soloTests(browser) {
  const store = H.startFakeStore();
  const { ctx, page, errors } = await openHub(browser, store, 'solo');
  ok('Hub ouvert sans erreur console', errors.length === 0, errors.slice(0, 5).join(' | '));
  // Compte : déconnexion / reconnexion, vue Classement & Défis
  {
    const before = errors.length;
    const r = await page.evaluate(async (nick) => {
      const B = window.BILIBA_CORE || window.CS_BRIDGE;
      const pw = 'TestE2e!' + nick;
      B.logout(); await new Promise(r => setTimeout(r, 400));
      const out1 = !B.getActiveAccount();
      B.login(nick, pw); await new Promise(r => setTimeout(r, 400));
      const acc = B.getActiveAccount();
      window.HUB_AP.setView('ranks'); await new Promise(r => setTimeout(r, 600));
      const lb = B.getLeaderboardData();
      const rankTxt = (document.getElementById('hubViewRanks') || {}).innerText || '';
      window.HUB_AP.setView('games');
      return { out1, logged: !!acc && acc.name === nick, players: lb.players.length, hasRecords: !!lb.records, rankTxt: rankTxt.length };
    }, (await page.evaluate(() => ((window.BILIBA_CORE || window.CS_BRIDGE).getActiveAccount() || {}).name)));
    ok('Compte : déconnexion, reconnexion et classement', r.out1 && r.logged && r.players >= 1 && r.hasRecords && r.rankTxt > 50 && errors.length === before, JSON.stringify(r));
  }
  const ids = await gameList(page);
  ok('Jeux trouvés dans le menu', ids.length > 0, ids.join(', '));
  for (const id of ids) {
    const before = errors.length;
    await launch(page, id);
    await sleep(+(opt.wait || 7000));
    const ag = await activeGame(page);
    const vis = await page.evaluate(() => {
      const fr = document.querySelector('#bgPluginRoot iframe');
      if (fr) { const r = document.getElementById('bgPluginRoot'); return r.style.display !== 'none' && !!(fr.contentWindow && fr.contentWindow.document && fr.contentWindow.document.body && fr.contentWindow.document.body.children.length); }
      const open = [...document.querySelectorAll('#ttRoot,#bpRoot,#rbRoot,#gmRoot,#pcRoot,#krRoot,#fgRoot')].some(e => e.classList.contains('open'));
      return open || !!document.querySelector('#startModal.open, #hud.active');
    });
    let extra = '';
    if (SOLO_DRIVERS[id]) { try { extra = await SOLO_DRIVERS[id](page); } catch (e) { extra = 'pilote: ' + e.message; } }
    const back = await backToHub(page);
    const errs = errors.slice(before);
    ok(`Solo ${id} : se lance et revient au hub`, ag && ag !== 'hub' && vis && back === 'hub' && !/ÉCHEC|pilote:/.test(extra) && errs.length === 0, `ACTIVE_GAME=${ag}, visible=${vis}${extra ? ', ' + extra : ''}, retour=${back}${errs.length ? ', erreurs: ' + errs.slice(0, 3).join(' | ') : ''}`);
  }
  // Jeu réservé admin (Fall Guys) : refusé à un joueur, ouvert à un admin (rôle donné LOCALEMENT au compte de test)
  if (!opt.games) {
    const before = errors.length;
    await launch(page, 'plugin:fall-guys'); await sleep(4000);
    const denied = (await activeGame(page)) === 'hub';
    await page.evaluate(() => { const A = window.ACCOUNTS; A.getActive().role = 'admin'; });
    await launch(page, 'plugin:fall-guys'); await sleep(7000);
    const ag = await activeGame(page);
    const open = ag === 'plugin:fall-guys' && await frameOf(page).evaluate(() => !!document.querySelector('#fgRoot.open'));
    const back = await backToHub(page);
    await page.evaluate(() => { const A = window.ACCOUNTS; A.getActive().role = 'player'; });
    ok('Fall Guys : refusé sans être admin, ouvert pour un admin, retour au hub', denied && open && back === 'hub' && errors.length === before, `refusé=${denied}, ouvert(admin)=${open}, retour=${back}${errors.length > before ? ', erreurs: ' + errors.slice(before, before + 3).join(' | ') : ''}`);
  }
  // Breachline (jeu « direct » de games/breachline/) : sa carte est dans le menu et ouvre sa page (ancien id 'bl' compris)
  if (!opt.games) {
    const card = await page.evaluate(() => window.HUB_AP.listGames().find(g => g.id === 'plugin:breachline') || null);
    await launch(page, 'bl');
    await page.waitForURL(/games\/breachline\/index\.html/, { timeout: 15000 }).catch(() => {});
    await sleep(1500);
    const url = page.url(), title = await page.title().catch(() => '');
    ok('Breachline : carte dans le menu, ouvre games/breachline/', !!(card && card.isDirect) && /games\/breachline\/index\.html/.test(url) && title === 'Breachline', `carte=${!!card}, direct=${card && card.isDirect}, url=${url}, titre=${title}`);
  }
  ok('Aucune écriture réelle hors sig/ et relay/', store.realWrites.every(w => /\/(sig|relay)\//.test(w)), '');
  await ctx.close();
}

// Pilotes : lancent une vraie partie côté hôte pour que les états de jeu circulent.
const frameOf = (page) => { const f = page.frames().find(fr => fr !== page.mainFrame() && /games\/|about:srcdoc/.test(fr.url())); return f || page.mainFrame(); };
const SOLO_DRIVERS = {
  'plugin:cs-source': async (page) => {
    const f = frameOf(page);
    await f.evaluate(() => document.getElementById('qpDust5v5').click());
    await sleep(6000);
    const r = await f.evaluate(() => ({ hud: document.getElementById('hudLayer').classList.contains('active'), round: (document.getElementById('roundTimer') || document.body).innerText.slice(0, 20) }));
    return r.hud ? 'match solo 5v5 lancé' : 'ÉCHEC match solo';
  }
};
// Clique le bouton « jouer » de l'hôte dans le jeu (iframe games/<id>/) ; le client suit tout seul.
const clickIn = (sel) => async (A) => {
  const f = frameOf(A.page);
  const ok = await f.evaluate(s => { const b = document.querySelector(s); if (!b) return false; b.click(); return true; }, sel);
  if (!ok) throw new Error('bouton ' + sel + ' introuvable');
};
// Plusieurs écrans de menu : clique, dans l'ordre, le premier bouton VISIBLE de chaque étape.
const clickSteps = (...steps) => async (A) => {
  for (let sel of steps) {
    const optional = sel.startsWith('?'); if (optional) sel = sel.slice(1);   // « ? » = étape facultative (ex. tutoriel)
    const f = frameOf(A.page);
    const ok = await f.evaluate(s => { const b = [...document.querySelectorAll(s)].find(e => e.offsetParent !== null && !e.disabled); if (!b) return false; b.click(); return true; }, sel);
    if (!ok && optional) continue;
    if (!ok) {
      const vis = await f.evaluate(() => [...document.querySelectorAll('button,[data-action]')].filter(e => e.offsetParent !== null).map(e => (e.id ? '#' + e.id : '') + (e.dataset.action ? '[' + e.dataset.action + ']' : '') + ':' + e.textContent.trim().slice(0, 18)).slice(0, 25).join(' | '));
      throw new Error('bouton ' + sel + ' introuvable ; visibles : ' + vis);
    }
    await sleep(1500);
  }
};
SOLO_DRIVERS['plugin:fall-guys'] = async (page) => {
  const adm = await page.evaluate(() => (window.BILIBA_CORE || window.CS_BRIDGE).isSessionAdmin());
  const open = await frameOf(page).evaluate(() => !!document.querySelector('#fgRoot.open'));
  return adm ? (open ? 'admin : menu Fall Guys ouvert' : 'ÉCHEC menu Fall Guys') : (open ? 'ÉCHEC : ouvert sans être admin' : 'non-admin : accès refusé');
};
const DRIVERS = {
  'plugin:cs-source': clickSteps('#hostLaunchBtn'),
  'plugin:roule-boule': clickSteps('?#tok', '#play', '?#tok', '#go'),
  'plugin:turbo-tacot': clickSteps('[data-action="play"]', '[data-action="next"]', '[data-action="next"]', '[data-action="next"]', '[data-action="next"]'),
  'plugin:bouee-prout': clickIn('#bGo'),
  'plugin:guimauves': clickIn('#go'),
  'plugin:panique-cuisine': clickSteps('#play', '.mapb[data-k="0"]'),
  'plugin:kofi-rythmique': clickIn('#goBtn'),
  'plugin:fall-guys': clickSteps('#fgStartBtn')
};

// Vérifications propres à un jeu, après le pilote
const VERIFY = {
  'plugin:cs-source': async (A, B) => {
    const hud = async P => frameOf(P.page).evaluate(() => document.getElementById('hudLayer').classList.contains('active'));
    const [a, b] = [await hud(A), await hud(B)];
    return (a && b) ? 'match CS lancé chez les deux' : `ÉCHEC match CS (hôte ${a}, client ${b})`;
  }
};

async function waitFor(page, fn, arg, ms = 30000) {
  try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 250 }); return true; } catch (_) { return false; }
}

async function multiTests(browser) {
  const store = H.startFakeStore();
  const A = await openHub(browser, store, 'hôte');
  const B = await openHub(browser, store, 'client');
  const api = 'window.BILIBA_CORE || window.CS_BRIDGE';
  // Salon privé + connexion par code
  const code = await A.page.evaluate(`(${api}).createPartyRoom(false)`);
  ok('Salon privé créé', /^[0-9]{3,6}$/.test(String(code)), 'code ' + code);
  await sleep(1500);
  await B.page.evaluate(c => (window.BILIBA_CORE || window.CS_BRIDGE).joinPartyRoom(c), code);
  const joined = await waitFor(B.page, () => { const p = (window.BILIBA_CORE || window.CS_BRIDGE).getPartyState(); return p.role === 'CLIENT' && p.connected && p.players.length >= 2; }, null, 45000);
  const hostSees = await waitFor(A.page, () => (window.BILIBA_CORE || window.CS_BRIDGE).getPartyState().players.length >= 2, null, 15000);
  const tr = await B.page.evaluate(() => (window.BILIBA_CORE || window.CS_BRIDGE).getPartyState().transport);
  ok('Connexion par code (client connecté, hôte le voit)', joined && hostSees, 'transport ' + tr);
  // Salon public visible dans la liste
  await A.page.evaluate(() => (window.BILIBA_CORE || window.CS_BRIDGE).setPartyPublic(true));
  await sleep(1500);
  const pubCode = Object.keys(store.publicRooms)[0];
  // la liste publique arrive normalement par le flux de la base : on injecte l'entrée simulée
  await B.page.evaluate(rooms => { const A = window.ACCOUNTS || (window.BILIBA_CORE && window.BILIBA_CORE.accounts); A.publicRooms = JSON.parse(JSON.stringify(rooms)); if (window.ARCADE_HUB.refreshPublicRoomsUI) window.ARCADE_HUB.refreshPublicRoomsUI(); }, store.publicRooms);
  const listed = await B.page.evaluate(c => (window.BILIBA_CORE || window.CS_BRIDGE).getPublicRooms().some(r => r.code === String(c)), code);
  const inUi = await B.page.evaluate(c => document.body.innerText.includes(String(c)), code);
  ok('Salon public publié et visible dans la liste', pubCode === String(code) && listed && inUi, `publié=${pubCode}, liste=${listed}, affiché=${inUi}`);

  const ids = opt.games ? String(opt.games).split(',') : (await A.page.evaluate(() => (window.HUB_AP.listGames ? window.HUB_AP.listGames() : []).filter(g => g.isP2P && !g.isDirect && !g.adminOnly).map(g => g.id)));
  if (!opt.games) ids.push('plugin:fall-guys');
  for (const id of ids) {
    // Fall Guys (réservé admin) : rôle admin donné LOCALEMENT aux deux comptes de test, le temps du test
    const adminTest = id === 'plugin:fall-guys';
    if (adminTest) for (const X of [A, B]) await X.page.evaluate(() => { window.ACCOUNTS.getActive().role = 'admin'; });
    const sA0 = await A.page.evaluate(() => Object.assign({}, (window.NET && window.NET.stats) || {}));
    const sB0 = await B.page.evaluate(() => Object.assign({}, (window.NET && window.NET.stats) || {}));
    const eA = A.errors.length, eB = B.errors.length;
    await launch(A.page, id);
    const follows = await waitFor(B.page, id => window.ACTIVE_GAME && window.ACTIVE_GAME !== 'hub', id, 20000);
    await sleep(+(opt.wait || 9000));
    if (DRIVERS[id]) { try { await DRIVERS[id](A, B); } catch (e) { console.log('   (pilote ' + id + ' : ' + e.message + ')'); } await sleep(6000); }
    let verify = '';
    if (VERIFY[id]) { try { verify = await VERIFY[id](A, B); } catch (e) { verify = 'ÉCHEC vérif : ' + e.message; } }
    const agA = await activeGame(A.page), agB = await activeGame(B.page);
    const sA = await A.page.evaluate(() => Object.assign({}, (window.NET && window.NET.stats) || {}));
    const sB = await B.page.evaluate(() => Object.assign({}, (window.NET && window.NET.stats) || {}));
    const d = (s, s0, k) => (s[k] || 0) - (s0[k] || 0);
    const h2c = d(sB, sB0, 'stateIn') + d(sB, sB0, 'eventIn');
    const c2h = d(sA, sA0, 'stateIn') + d(sA, sA0, 'eventIn');
    const errs = A.errors.slice(eA).concat(B.errors.slice(eB));
    // avec un pilote (vraie partie lancée), on exige des ÉTATS de jeu dans les deux sens
    const statesOk = !DRIVERS[id] || (d(sB, sB0, 'stateIn') > 0 && d(sA, sA0, 'stateIn') > 0);
    ok(`Multi ${id} : l'hôte lance, le client suit, les données circulent`, follows && agA === agB && agA !== 'hub' && h2c > 0 && c2h > 0 && statesOk && !/ÉCHEC/.test(verify) && errs.length === 0,
      `${verify ? verify + ', ' : ''}hôte=${agA}, client=${agB}, hôte→client ${d(sB, sB0, 'stateIn')} états/${d(sB, sB0, 'eventIn')} évts, client→hôte ${d(sA, sA0, 'stateIn')} états/${d(sA, sA0, 'eventIn')} évts${errs.length ? ', erreurs: ' + errs.slice(0, 3).join(' | ') : ''}`);
    await A.page.evaluate(() => window.ARCADE_HUB.openHub(true));
    const backB = await waitFor(B.page, () => window.ACTIVE_GAME === 'hub', null, 15000);
    // le jeu fermé a tout rendu au cœur (crochets du salon, DOM inscrit)
    const clean = await B.page.evaluate(() => ({ hooks: Object.keys((window.NET && window.NET.hooks) || {}).length, docs: window.BILIBA_UI ? window.BILIBA_UI.docs.length : 1 }));
    if (adminTest) for (const X of [A, B]) await X.page.evaluate(() => { window.ACCOUNTS.getActive().role = 'player'; });
    ok(`Multi ${id} : retour au hub synchronisé`, backB && clean.hooks === 0 && clean.docs === 1, `crochets restants=${clean.hooks}, documents=${clean.docs}`);
    await sleep(1000);
  }
  ok('Aucune écriture réelle hors sig/ et relay/', store.realWrites.every(w => /\/(sig|relay)\//.test(w)), `${store.realWrites.length} écritures sig/relay, ${store.writes.length} simulées`);
  await B.page.evaluate(() => (window.BILIBA_CORE || window.CS_BRIDGE).leaveParty());
  await A.page.evaluate(() => (window.BILIBA_CORE || window.CS_BRIDGE).leaveParty());
  await sleep(1500);
  await A.ctx.close(); await B.ctx.close();
}

(async () => {
  const browser = await H.launch();
  try {
    if (mode === 'solo' || mode === 'all') await soloTests(browser);
    if (mode === 'multi' || mode === 'all') await multiTests(browser);
  } finally { await browser.close(); }
  const bad = results.filter(r => !r.pass);
  console.log(`\n${results.length - bad.length}/${results.length} vérifications OK`);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
