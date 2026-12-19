/* =========================================================================
   BILIBA — JEUX PLUGINS (games/<id>/)
   -------------------------------------------------------------------------
   Un nouveau jeu = un nouveau dossier games/<id>/ contenant :
     - game.json   : la fiche du jeu (nom, couleurs, joueurs, vignette…)
     - index.html  : le jeu lui-même (chargé dans une iframe)
   Le hub découvre tout seul les dossiers publiés sur la branche main :
   AUCUNE modification de index.html, hub-controller.js ou cs-engine.js
   n'est nécessaire pour ajouter un jeu. Voir games/README.md.

   Découverte :
     1. API GitHub (contenu du dossier games/ sur main), mise en cache 10 min ;
     2. sinon, la dernière liste connue (localStorage) ;
     3. en test local : ?bgdev=<id>[,<id2>] force le chargement d'un dossier.
   Les dossiers commençant par "_" (ex. games/_template) sont ignorés.

   Protocole iframe (le SDK games/_sdk/biliba-game.js l'emballe) :
     jeu → hub : BG_READY, BG_RETURN_HUB, BG_STATE{state}, BG_INPUT{input},
                 BG_EVENT{ev, to?}, BG_RESULT{score, label?, higherIsBetter?},
                 BG_CHALLENGE{id, n}, BG_RECORD{board, value, label?, higherIsBetter?},
                 BG_SYNC_RECORDS, BG_PROGRESS{crown}, BG_TOAST{msg, kind},
                 BG_SET_SKIN{skin}, BG_REFRESH,
                 BG_SAVE_GET{id}, BG_SAVE_SET{data} (v1.7 : progression du jeu rangée dans le profil)
     hub → jeu : BG_PARTY_STATE{party}, BG_HOST_INPUT{cid,input},
                 BG_HOST_EVENT{cid,ev}, BG_CLIENT_STATE{state},
                 BG_CLIENT_EVENT{ev}, BG_PEER_LEFT{cid,name,reason,msg},
                 BG_RECORDS{records}, BG_SAVE_DATA{id, ok, data, at, cloud, profile}
   Réseau (Salon Biliba) — LE canal unique de tous les jeux (v1) :
   état/entrée emballés {_bg:id, d:...}, événements {type:'BG_EVENT', gid:id, ev:...},
   lancement synchronisé HUB_LAUNCH {game:'plugin:<id>'}.
   game.json peut aussi déclarer "challenges" (défis du jeu) et "adminOnly".
   ========================================================================= */
(() => {
  'use strict';
  const CACHE_KEY = 'biliba_plugins_cache_v1';
  const STATS_KEY = 'biliba_plugins_stats_v1';
  const CACHE_TTL = 10 * 60 * 1000;
  const ID_RE = /^[a-z0-9][a-z0-9-]{1,31}$/;
  // Identifiants déjà pris par les jeux historiques du hub
  const RESERVED = ['cs', 'rb', 'tt', 'bp', 'bl', 'gm', 'pc', 'kr', 'fg', 'hub'];

  const manifests = new Map();
  let active = null;     // { id, frame, root, ready, queue }
  let enterSeq = 0;

  const repoInfo = () => {
    const m = /^([a-z0-9-]+)\.github\.io$/i.exec(location.hostname);
    const seg = location.pathname.split('/').filter(Boolean)[0];
    if (m && seg) return { owner: m[1], repo: seg };
    return { owner: 'Loubafritz', repo: 'biliba' };
  };
  const readJSON = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? def : v; } catch (_) { return def; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const CORE = () => window.BILIBA_CORE || window.CS_BRIDGE;
  const party = () => (CORE() && CORE().getPartyState) ? CORE().getPartyState() : null;
  const toast = (m, k) => { if (window.CS_BRIDGE && window.CS_BRIDGE.showToast) window.CS_BRIDGE.showToast(m, k || 'ok'); };

  /* ---------- Découverte ---------- */
  // games/index.json : liste officielle des jeux du site (marche aussi si le dépôt est privé
  // ou si l'API GitHub est indisponible). Les dossiers en plus sur main sont trouvés via l'API.
  async function officialIds() {
    try {
      const r = await fetch('games/index.json', { cache: 'no-cache' });
      if (!r.ok) return [];
      const j = await r.json();
      return (Array.isArray(j.games) ? j.games : []).filter(id => typeof id === 'string' && ID_RE.test(id));
    } catch (_) { return []; }
  }
  async function listIds() {
    const r = await apiIds();
    const off = await officialIds();
    return { ids: [...new Set([...off, ...r.ids])], devIds: r.devIds };
  }
  async function apiIds() {
    const dev = new URLSearchParams(location.search).get('bgdev');
    const devIds = dev ? dev.split(',').map(s => s.trim()).filter(Boolean) : [];
    const cache = readJSON(CACHE_KEY, null);
    if (cache && Array.isArray(cache.ids) && Date.now() - cache.t < CACHE_TTL) return { ids: cache.ids, devIds };
    if (location.protocol === 'file:') return { ids: cache ? cache.ids : [], devIds };
    try {
      const { owner, repo } = repoInfo();
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 6000);
      const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/games?ref=main`, { signal: ctl.signal, headers: { Accept: 'application/vnd.github+json' } });
      clearTimeout(to);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const ids = (await res.json()).filter(e => e && e.type === 'dir' && !e.name.startsWith('_') && !e.name.startsWith('.')).map(e => e.name);
      writeJSON(CACHE_KEY, { t: Date.now(), ids });
      return { ids, devIds };
    } catch (_) {
      return { ids: cache ? cache.ids : [], devIds };
    }
  }

  function validManifest(id, m, dev) {
    if (!m || typeof m !== 'object') return 'game.json illisible';
    if (m.id !== id) return `"id" doit valoir "${id}" (nom du dossier)`;
    if (!dev && (!ID_RE.test(id) || RESERVED.includes(id))) return 'identifiant invalide ou réservé';
    if (!m.name || typeof m.name !== 'string') return '"name" manquant';
    return null;
  }

  async function loadManifest(id, dev) {
    if (manifests.has(id)) return manifests.get(id);
    try {
      const res = await fetch(`games/${encodeURIComponent(id)}/game.json`, { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const m = await res.json();
      const err = validManifest(id, m, dev);
      if (err) { console.warn('[Biliba plugins] ' + id + ' ignoré : ' + err); return null; }
      m.entry = (typeof m.entry === 'string' && !/^[a-z]+:|^\/|\.\./i.test(m.entry)) ? m.entry : 'index.html';
      manifests.set(id, m);
      return m;
    } catch (e) {
      console.warn('[Biliba plugins] game.json introuvable pour ' + id, e);
      return null;
    }
  }

  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function defaultArt(m) {
    const bg = hex(m.accentSoft, '#EEF0FF'), ac = hex(m.accent, '#5B6CE2');
    return `<svg viewBox="0 0 280 160" preserveAspectRatio="xMidYMid slice" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="280" height="160" fill="${esc(bg)}"/>
      <circle cx="140" cy="80" r="46" fill="${esc(ac)}" stroke="#181A1F" stroke-width="2.5"/>
      <text x="140" y="96" font-size="44" text-anchor="middle">${esc(m.emoji || '🎮')}</text></svg>`;
  }
  async function artFor(m) {
    if (m.art && /\.svg$/i.test(m.art) && !/^[a-z]+:|^\/|\.\./i.test(m.art)) {
      try {
        const r = await fetch(`games/${m.id}/${m.art}`, { cache: 'no-cache' });
        if (r.ok) { const t = await r.text(); if (/^\s*<svg[\s>]/i.test(t) && !/<script|<foreignObject|javascript:|\son\w+\s*=/i.test(t)) return t; }
      } catch (_) {}
    }
    return defaultArt(m);
  }

  const hex = (c, def) => (typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c)) ? c : def;
  async function discover() {
    const { ids, devIds } = await listIds();
    const all = [...new Set([...ids, ...devIds])];
    // chargement en parallèle (game.json + vignette), puis ajout au menu dans l'ordre
    const loaded = await Promise.all(all.map(async id => {
      const m = await loadManifest(id, devIds.includes(id));
      return m ? { id, m, art: await artFor(m) } : null;
    }));
    for (const it of loaded) {
      if (!it) continue;
      const { id, m } = it;
      if (id === 'cs-source' && window.BILIBA_CS_RETIRED) continue; // (v1.8) jeu retiré (voir core/version.js)
      const entry = {
        id: 'plugin:' + id, plugin: id,
        short: String(m.short || m.name).slice(0, 28), name: String(m.name).slice(0, 48),
        genre: String(m.genre || 'Jeu').slice(0, 24), desc: String(m.desc || '').slice(0, 160),
        categories: Array.isArray(m.categories) ? m.categories.filter(c => ['p2p', 'fun', 'fps'].includes(c)) : ['fun'],
        players: String(m.players || '1').slice(0, 12), accent: hex(m.accent, '#5B6CE2'), accentSoft: hex(m.accentSoft, '#EEF0FF'),
        // "direct": true = jeu autonome ouvert dans la page (sans salon Biliba), ex. Breachline
        launchUrl: m.direct === true ? `games/${id}/${m.entry}` : '', isDirect: m.direct === true, isP2P: m.direct !== true && !!m.multiplayer, adminOnly: m.adminOnly === true,
        order: isFinite(+m.order) ? +m.order : 100,
        artSvg: it.art
      };
      if (Array.isArray(m.challenges) && window.CHALLENGES) window.CHALLENGES.register(m.challenges, id);
      if (entry.isP2P && !entry.categories.includes('p2p')) entry.categories.push('p2p');
      if (window.HUB_AP && window.HUB_AP.registerGame) window.HUB_AP.registerGame(entry);
    }
  }

  /* ---------- Lancement / sortie ---------- */
  function ensureRoot() {
    let root = document.getElementById('bgPluginRoot');
    if (!root) {
      root = document.createElement('div');
      root.id = 'bgPluginRoot';
      root.style.cssText = 'position:fixed;inset:0;z-index:7500;display:none;background:#111;overflow:hidden;';
      document.body.appendChild(root);
    }
    return root;
  }

  function leave() {
    enterSeq++;
    if (!active) return;
    try { const w = active.frame && active.frame.contentWindow; if (w && w.__bilibaLeave) w.__bilibaLeave(); } catch (_) {}
    active = null;
    const root = document.getElementById('bgPluginRoot');
    if (root) { root.innerHTML = ''; root.style.display = 'none'; }
  }

  async function enter(id) {
    const seq = ++enterSeq;
    const m = manifests.get(id) || await loadManifest(id, true);
    if (seq !== enterSeq) return;
    const root = ensureRoot();
    if (m && m.adminOnly === true && !(CORE() && CORE().isSessionAdmin && CORE().isSessionAdmin())) {
      // lancé par l'hôte avant que le menu ait lu game.json : la règle admin s'applique quand même
      toast('🔒 ' + m.name + ' est réservé aux administrateurs.', 'err');
      if (window.ARCADE_HUB) window.ARCADE_HUB.openHub(false);
      return;
    }
    if (!m) {
      root.style.display = 'flex';
      root.innerHTML = '<div style="margin:auto;color:#fff;font:700 15px system-ui,sans-serif;text-align:center">Jeu introuvable (' + esc(id) + ').<br><button id="bgBack" style="margin-top:12px;padding:8px 16px;border-radius:10px;border:0;background:#FFD166;font-weight:800;cursor:pointer">Retour Biliba</button></div>';
      document.getElementById('bgBack').onclick = () => window.ARCADE_HUB && window.ARCADE_HUB.openHub(true);
      active = { id, frame: null, root };
      return;
    }
    const iframe = document.createElement('iframe');
    iframe.setAttribute('allow', 'autoplay; fullscreen; gamepad');
    iframe.setAttribute('allowfullscreen', '');
    iframe.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;display:block;';
    iframe.src = `games/${encodeURIComponent(id)}/${m.entry}?v=${encodeURIComponent(m.version || '1')}`;
    iframe.onload = () => {
      try { iframe.contentWindow.focus(); } catch (_) {} pushPartyState();
      checkSdk(iframe, id, seq);
    };
    root.innerHTML = '';
    root.appendChild(iframe);
    root.style.display = 'block';
    active = { id, frame: iframe, root, ready: false, queue: [] };
  }

  // (v1.6) Diagnostic : le jeu chargé doit avoir le SDK (window.BILIBA) et répondre BG_READY.
  // Sinon on l'écrit dans le journal admin et on recharge le SDK dans le jeu (même origine).
  const LOG = (k, m) => { try { if (window.BILIBA_LOG) window.BILIBA_LOG.add(k, m); } catch (_) {} };
  function checkSdk(iframe, id, seq) {
    let cw = null; try { cw = iframe.contentWindow; } catch (_) {}
    if (!cw) return;
    try { cw.addEventListener('error', e => LOG('erreur', '[' + id + '] ' + (e.message || 'erreur') + (e.filename ? ' (' + String(e.filename).split('/').pop() + ':' + e.lineno + ')' : ''))); } catch (_) {}
    let info = '';
    try {
      const doc = cw.document;
      const tag = doc.querySelector('script[src*="_sdk/biliba-game.js"]');
      info = `SDK ${cw.BILIBA ? 'chargé' : 'ABSENT'} · balise ${tag ? 'présente' : 'absente'} · dans le hub ${cw.parent !== cw ? 'oui' : 'non'} · ${String(cw.location.pathname).split('/').slice(-2).join('/')}`;
      if (!cw.BILIBA && doc.body) {
        LOG('alerte', '[' + id + '] SDK absent dans le jeu, rechargement : ' + info);
        const sc = doc.createElement('script'); sc.src = '../_sdk/biliba-game.js?retry=' + Date.now();
        sc.onerror = () => LOG('erreur', '[' + id + '] SDK impossible à charger (' + sc.src + ')');
        doc.body.appendChild(sc);
      }
    } catch (e) { info = 'inaccessible : ' + e.message; }
    setTimeout(() => {
      if (seq !== enterSeq || !active || active.frame !== iframe) return;
      if (!active.ready) { LOG('alerte', '[' + id + '] le jeu ne répond pas au salon (pas de BG_READY) · ' + info); toast('⚠️ ' + id + ' ne répond pas au salon : détails dans Admin › Journal.', 'err'); }
      else LOG('jeu', '[' + id + '] branché au salon (' + (partyPayload().role || 'SOLO') + ') · ' + info);
    }, 4000);
  }

  function launch(id, fromHostSignal) {
    const AH = window.ARCADE_HUB;
    if (!AH) return;
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (AH.ensureAccountAllowed && !AH.ensureAccountAllowed()) return;
    const m0 = manifests.get(id);
    if (m0 && m0.direct === true) {
      // Jeu autonome (son propre réseau) : on ouvre simplement sa page, comme un lien.
      if (fromHostSignal) return;
      if (m0.adminOnly === true && !(CORE() && CORE().isSessionAdmin && CORE().isSessionAdmin())) { toast('🔒 ' + m0.name + ' est réservé aux administrateurs.', 'err'); return; }
      toast('🚀 Lancement de ' + m0.name + '…', 'ok');
      setTimeout(() => { window.location.href = `games/${encodeURIComponent(id)}/${m0.entry}`; }, 160);
      return;
    }
    const p = party();
    if (!fromHostSignal && p && p.role === 'CLIENT') {
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = "⏳ Seul l'Hôte du salon peut choisir le jeu !"; hs.className = 'hub-status-msg err'; }
      return;
    }
    const m = manifests.get(id);
    if (m && m.adminOnly === true && !(CORE() && CORE().isSessionAdmin && CORE().isSessionAdmin())) {
      toast('🔒 ' + m.name + ' est réservé aux administrateurs.', 'err');
      return;
    }
    if (!fromHostSignal && p && p.role === 'HOST') {
      if (m && !m.multiplayer) { toast('🎮 ' + m.name + ' se joue en solo : tes amis restent dans le salon.', 'ok'); }
      else window.CS_BRIDGE.broadcastHubEvent({ type: 'HUB_LAUNCH', game: 'plugin:' + id });
    }
    // Ferme le hub et les autres jeux via le chemin commun d'ARCADE_HUB
    AH.leaveAllGames();
    document.getElementById('gameHub').classList.remove('open');
    const am = document.getElementById('hubAcctModal'); if (am) am.classList.remove('open');
    window.ACTIVE_GAME = 'plugin:' + id;
    if (window.CS_BRIDGE && window.CS_BRIDGE.refreshPublicRoom) window.CS_BRIDGE.refreshPublicRoom();
    if (window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
    enter(id);
  }

  /* ---------- Pont réseau ---------- */
  const post = msg => { if (active && active.frame && active.frame.contentWindow) { try { active.frame.contentWindow.postMessage(msg, '*'); } catch (_) {} } };
  // Événements reçus pendant le chargement du jeu : gardés puis livrés dès BG_READY (rien n'est perdu).
  const postEv = msg => { if (!active) return; if (active.ready) post(msg); else if (active.queue.length < 200) active.queue.push(msg); };
  function partyPayload() {
    const C = CORE();
    if (C && C.getGamePartyPayload) return C.getGamePartyPayload();
    const p = party() || { role: 'SOLO', players: [] };
    return { role: p.role || 'SOLO', players: p.players || [] };
  }
  function pushPartyState() { if (active) post({ type: 'BG_PARTY_STATE', party: partyPayload(), gameId: active.id }); }
  function pushRecords() {
    if (!active || !active.frame) return;
    const C = CORE();
    const lb = (C && C.getLeaderboardData) ? C.getLeaderboardData() : null;
    const rec = (lb && lb.records) || {};
    const acc = window.ACCOUNTS && window.ACCOUNTS.globalRecords;
    const plug = (acc && acc.plugins && acc.plugins[active.id]) || {};
    post({ type: 'BG_RECORDS', records: rec, plugin: plug, gameId: active.id });
  }
  const mine = gid => active && gid === active.id;

  window.addEventListener('message', e => {
    const d = e && e.data;
    if (!active || !active.frame || e.source !== active.frame.contentWindow) return;
    if (!d || typeof d !== 'object' || typeof d.type !== 'string' || !d.type.startsWith('BG_')) return;
    const id = active.id;
    const C = CORE();
    if (d.type === 'BG_READY') {
      active.ready = true;
      pushPartyState(); pushRecords();
      const q = active.queue.splice(0); for (const m of q) post(m);
    }
    else if (d.type === 'BG_RETURN_HUB') { if (window.ARCADE_HUB) window.ARCADE_HUB.openHub(true); }
    // (v1.4) Spectateur : il regarde la partie d'un autre, rien ne compte pour lui (scores, records, défis).
    else if (C && C.isSpectating && C.isSpectating() && /^BG_(RESULT|RECORD|CHALLENGE|PROGRESS|SYNC_RECORDS|SUMMARY|SAVE_SET)$/.test(d.type)) { /* ignoré */ }
    // (v1.7) Sauvegarde de progression du jeu dans le profil du joueur (core/api.js : loadGameSave / saveGameSave)
    else if (d.type === 'BG_SAVE_GET') {
      const reply = r => { if (active && active.id === id) post({ type: 'BG_SAVE_DATA', id: d.id, ok: !!r, data: r ? r.data : null, at: r ? r.at : 0, cloud: !!(r && r.cloud), profile: r ? r.profile : '' }); };
      if (C && C.loadGameSave) C.loadGameSave(id).then(reply, () => reply(null)); else reply(null);
    }
    else if (d.type === 'BG_SAVE_SET' && C && C.saveGameSave) C.saveGameSave(id, typeof d.data === 'string' ? d.data : null);
    else if (d.type === 'BG_STATE' && d.state != null && C && C.broadcastGameState) C.broadcastGameState(id, d.state);
    else if (d.type === 'BG_INPUT' && d.input != null && C && C.sendGameInput) C.sendGameInput(id, d.input);
    else if (d.type === 'BG_EVENT' && d.ev != null && C && C.sendGameEvent) C.sendGameEvent(id, d.ev, d.to ? { to: String(d.to) } : (d.exclude ? { exclude: String(d.exclude) } : {}));
    else if (d.type === 'BG_RESULT' && typeof d.score === 'number' && isFinite(d.score)) {
      const all = readJSON(STATS_KEY, {});
      const s = all[id] || { plays: 0, best: null };
      const hi = d.higherIsBetter !== false;
      s.plays++;
      if (s.best == null || (hi ? d.score > s.best : d.score < s.best)) { s.best = d.score; s.label = String(d.label || '').slice(0, 40); }
      all[id] = s; writeJSON(STATS_KEY, all);
      if (C && C.submitPluginRecord && d.cloud !== false) C.submitPluginRecord(id, 'best', d.score, { higherIsBetter: hi, label: d.label });
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshStats();
    }
    else if (d.type === 'BG_CHALLENGE' && typeof d.id === 'string' && C && C.bumpChallenge) {
      const defs = window.CHALLENGES ? window.CHALLENGES.getDefs() : [];
      const cid = defs.some(x => x.id === d.id) ? d.id : (id + ':' + d.id);
      C.bumpChallenge(cid, Math.max(0, Math.min(1000, Math.round(+d.n || 1))));
    }
    else if (d.type === 'BG_RECORD' && C && C.submitPluginRecord) C.submitPluginRecord(id, String(d.board || 'best'), +d.value, { higherIsBetter: d.higherIsBetter !== false, label: d.label });
    else if (d.type === 'BG_SYNC_RECORDS' && C && C.syncGameRecords) { C.syncGameRecords(true); if (window.ARCADE_HUB) { window.ARCADE_HUB.refreshStats(); window.ARCADE_HUB.refreshLeaderboardUI(); } pushRecords(); }
    else if (d.type === 'BG_PROGRESS' && C && C.addFgProgress) { C.addFgProgress(!!d.crown); if (d.crown && C.bumpChallenge) C.bumpChallenge('fg_crown', 1); if (window.ARCADE_HUB) { window.ARCADE_HUB.refreshStats(); window.ARCADE_HUB.refreshLeaderboardUI(); } }
    else if (d.type === 'BG_TOAST' && d.msg) toast(String(d.msg).slice(0, 160), d.kind === 'err' ? 'err' : 'ok');
    else if (d.type === 'BG_SET_SKIN' && C && C.setPreferredSkin) C.setPreferredSkin(d.skin);
    else if (d.type === 'BG_SUMMARY' && typeof d.text === 'string') {
      const all = readJSON(STATS_KEY, {}); const s = all[id] || { plays: 0, best: null };
      s.summary = d.text.slice(0, 160); all[id] = s; writeJSON(STATS_KEY, all);
      if (window.HUB_AP && window.HUB_AP.renderSpotlight) window.HUB_AP.renderSpotlight();
    }
    else if (d.type === 'BG_REFRESH') { if (window.ARCADE_HUB) window.ARCADE_HUB.refreshStats(); if (window.HUB_AP && window.HUB_AP.renderAll) window.HUB_AP.renderAll(); }
  });

  window.BILIBA_PLUGINS = {
    has: gid => typeof gid === 'string' && gid.startsWith('plugin:') && manifests.has(gid.slice(7)),
    launch: (gid, fromHost) => launch(String(gid).replace(/^plugin:/, ''), !!fromHost),
    leave,
    isActive: () => !!active,
    // (v1.5) jeu qui se joue à plusieurs dans le salon (pas solo, pas « direct »)
    isMultiplayer(gid) { const m = manifests.get(String(gid).replace(/^plugin:/, '')); return !!(m && m.multiplayer !== false && m.direct !== true); },
    pushPartyState,
    getSummary(gid) {
      const s = readJSON(STATS_KEY, {})[String(gid).replace(/^plugin:/, '')];
      if (s && s.summary) return s.summary;
      if (!s || s.best == null) return '';
      return '🏆 Record : ' + Number(s.best).toLocaleString('fr-FR') + (s.label ? ' ' + s.label : '') + ' • ' + s.plays + ' partie' + (s.plays > 1 ? 's' : '');
    },
    // Canal réseau commun (core/net.js) → jeu ouvert
    onHostInput(cid, w) { if (w && mine(w._bg) && active.ready) post({ type: 'BG_HOST_INPUT', cid, input: w.d }); },
    onHostEvent(cid, ev) { if (ev && mine(ev.gid)) postEv({ type: 'BG_HOST_EVENT', cid, ev: ev.ev }); },
    onClientState(w) { if (w && mine(w._bg) && active.ready) post({ type: 'BG_CLIENT_STATE', state: w.d }); },
    onClientEvent(ev) { if (ev && mine(ev.gid)) postEv({ type: 'BG_CLIENT_EVENT', ev: ev.ev }); },
    onPeerLeft(cid, name, reason, msg) { postEv({ type: 'BG_PEER_LEFT', cid, name, reason, msg }); },
    pushRecords,
    activeId: () => active ? active.id : null,
    discover,
    _manifests: manifests
  };

  discover();
})();
