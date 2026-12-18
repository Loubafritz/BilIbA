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
                 BG_EVENT{ev}, BG_RESULT{score, label?, higherIsBetter?}
     hub → jeu : BG_PARTY_STATE{party}, BG_HOST_INPUT{cid,input},
                 BG_HOST_EVENT{cid,ev}, BG_CLIENT_STATE{state},
                 BG_CLIENT_EVENT{ev}, BG_PEER_LEFT{cid,name,reason,msg}
   Réseau (Salon Biliba) : état/entrée emballés {_bg:id, d:...},
   événements {type:'BG_EVENT', gid:id, ev:...}.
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
  let active = null;     // { id, frame, root }
  let enterSeq = 0;

  const repoInfo = () => {
    const m = /^([a-z0-9-]+)\.github\.io$/i.exec(location.hostname);
    const seg = location.pathname.split('/').filter(Boolean)[0];
    if (m && seg) return { owner: m[1], repo: seg };
    return { owner: 'Loubafritz', repo: 'biliba' };
  };
  const readJSON = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? def : v; } catch (_) { return def; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const party = () => (window.CS_BRIDGE && window.CS_BRIDGE.getPartyState) ? window.CS_BRIDGE.getPartyState() : null;
  const toast = (m, k) => { if (window.CS_BRIDGE && window.CS_BRIDGE.showToast) window.CS_BRIDGE.showToast(m, k || 'ok'); };

  /* ---------- Découverte ---------- */
  async function listIds() {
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
    for (const id of all) {
      const dev = devIds.includes(id);
      const m = await loadManifest(id, dev);
      if (!m) continue;
      const entry = {
        id: 'plugin:' + id, plugin: id,
        short: String(m.short || m.name).slice(0, 28), name: String(m.name).slice(0, 48),
        genre: String(m.genre || 'Jeu').slice(0, 24), desc: String(m.desc || '').slice(0, 160),
        categories: Array.isArray(m.categories) ? m.categories.filter(c => ['p2p', 'fun', 'fps'].includes(c)) : ['fun'],
        players: String(m.players || '1').slice(0, 12), accent: hex(m.accent, '#5B6CE2'), accentSoft: hex(m.accentSoft, '#EEF0FF'),
        launchUrl: '', isDirect: false, isP2P: !!m.multiplayer, adminOnly: false,
        artSvg: await artFor(m)
      };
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
    active = null;
    const root = document.getElementById('bgPluginRoot');
    if (root) { root.innerHTML = ''; root.style.display = 'none'; }
  }

  async function enter(id) {
    const seq = ++enterSeq;
    const m = manifests.get(id) || await loadManifest(id, true);
    if (seq !== enterSeq) return;
    const root = ensureRoot();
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
    iframe.onload = () => { try { iframe.contentWindow.focus(); } catch (_) {} pushPartyState(); };
    root.innerHTML = '';
    root.appendChild(iframe);
    root.style.display = 'block';
    active = { id, frame: iframe, root };
  }

  function launch(id, fromHostSignal) {
    const AH = window.ARCADE_HUB;
    if (!AH) return;
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (AH.ensureAccountAllowed && !AH.ensureAccountAllowed()) return;
    const p = party();
    if (!fromHostSignal && p && p.role === 'CLIENT') {
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = "⏳ Seul l'Hôte du salon peut choisir le jeu !"; hs.className = 'hub-status-msg err'; }
      return;
    }
    const m = manifests.get(id);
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
  function partyPayload() {
    if (typeof TURBO_TACOT !== 'undefined' && TURBO_TACOT.buildPartyPayload) return TURBO_TACOT.buildPartyPayload();
    const p = party() || { role: 'SOLO', players: [] };
    return { role: p.role || 'SOLO', players: p.players || [] };
  }
  function pushPartyState() { if (active) post({ type: 'BG_PARTY_STATE', party: partyPayload(), gameId: active.id }); }
  const mine = gid => active && gid === active.id;

  window.addEventListener('message', e => {
    const d = e && e.data;
    if (!active || !active.frame || e.source !== active.frame.contentWindow) return;
    if (!d || typeof d !== 'object' || typeof d.type !== 'string' || !d.type.startsWith('BG_')) return;
    const id = active.id, B = window.CS_BRIDGE;
    if (d.type === 'BG_READY') pushPartyState();
    else if (d.type === 'BG_RETURN_HUB') { if (window.ARCADE_HUB) window.ARCADE_HUB.openHub(true); }
    else if (d.type === 'BG_STATE' && d.state != null && B && B.broadcastPluginState) B.broadcastPluginState({ _bg: id, d: d.state });
    else if (d.type === 'BG_INPUT' && d.input != null && B && B.sendPluginInputToHost) B.sendPluginInputToHost({ _bg: id, d: d.input });
    else if (d.type === 'BG_EVENT' && d.ev != null && B) {
      const p = party();
      if (p && p.role === 'HOST') B.broadcastHubEvent({ type: 'BG_EVENT', gid: id, ev: d.ev });
      else if (p && p.role === 'CLIENT') B.sendToHostEvent({ type: 'BG_EVENT', gid: id, ev: d.ev });
    } else if (d.type === 'BG_RESULT' && typeof d.score === 'number' && isFinite(d.score)) {
      const all = readJSON(STATS_KEY, {});
      const s = all[id] || { plays: 0, best: null };
      const hi = d.higherIsBetter !== false;
      s.plays++;
      if (s.best == null || (hi ? d.score > s.best : d.score < s.best)) { s.best = d.score; s.label = String(d.label || '').slice(0, 40); }
      all[id] = s; writeJSON(STATS_KEY, all);
    }
  });

  window.BILIBA_PLUGINS = {
    has: gid => typeof gid === 'string' && gid.startsWith('plugin:') && manifests.has(gid.slice(7)),
    launch: (gid, fromHost) => launch(String(gid).replace(/^plugin:/, ''), !!fromHost),
    leave,
    isActive: () => !!active,
    pushPartyState,
    getSummary(gid) {
      const s = readJSON(STATS_KEY, {})[String(gid).replace(/^plugin:/, '')];
      if (!s || s.best == null) return '';
      return '🏆 Record : ' + Number(s.best).toLocaleString('fr-FR') + (s.label ? ' ' + s.label : '') + ' • ' + s.plays + ' partie' + (s.plays > 1 ? 's' : '');
    },
    onHostInput(cid, w) { if (w && mine(w._bg)) post({ type: 'BG_HOST_INPUT', cid, input: w.d }); },
    onHostEvent(cid, ev) { if (ev && mine(ev.gid)) post({ type: 'BG_HOST_EVENT', cid, ev: ev.ev }); },
    onClientState(w) { if (w && mine(w._bg)) post({ type: 'BG_CLIENT_STATE', state: w.d }); },
    onClientEvent(ev) { if (ev && mine(ev.gid)) post({ type: 'BG_CLIENT_EVENT', ev: ev.ev }); },
    onPeerLeft(cid, name, reason, msg) { post({ type: 'BG_PEER_LEFT', cid, name, reason, msg }); },
    discover,
    _manifests: manifests
  };

  discover();
})();
