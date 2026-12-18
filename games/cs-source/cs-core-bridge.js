/* =========================================================================
   CS:SOURCE — PONT VERS LE CŒUR BILIBA (v1)
   CS:Source tourne dans son iframe games/cs-source/ comme tous les jeux, mais il
   utilise le salon (core/net.js) et les comptes (core/accounts.js) du hub :
     - window.NET      = le salon du hub, dont les messages de JEU passent par le
                         canal commun {_bg:'cs-source',d} / BG_EVENT (comme tout jeu) ;
     - window.ACCOUNTS = les comptes du hub (même base, mêmes records) ;
     - le menu de CS (salon, profil, classement) est affiché par le cœur grâce à
       BILIBA_UI (le document de l'iframe y est inscrit le temps de la partie).
   Ouvert seul (sans hub), le cœur est chargé dans la page : CS reste jouable en solo.
   ========================================================================= */
(function () {
  'use strict';
  const GID = 'cs-source';
  const P = (() => { try { return (window.parent !== window && window.parent.BILIBA_CORE && window.parent.NET) ? window.parent : null; } catch (_) { return null; } })();
  window.BILIBA_CS_EMBEDDED = !!P;

  if (!P) {
    // Mode autonome : le cœur est chargé ici (seul jeu autorisé à lire ../../core/, c'est le jeu historique du cœur).
    for (const n of ['version', 'accounts', 'net', 'api']) document.write('<script src="../../core/' + n + '.js"><\/script>');
    window.CS_CORE_BRIDGE = { embedded: false, ready() {
      try { window.BILIBA_CORE.enter(window.BILIBA_ME.name); } catch (e) { console.error(e); }
      const sm = document.getElementById('startModal'); if (sm) sm.classList.add('open');
    } };
    return;
  }

  const B = window.BILIBA;
  const PNET = P.NET, PACC = P.ACCOUNTS, CORE = P.BILIBA_CORE;

  /* ---------- 1. Les globales du cœur, lues dans le hub ---------- */
  const SHARED = ['BILIBA_VERSION', 'BILIBA_ME', 'BILIBA_UI', 'ACCOUNTS', 'PROFILE_AUTO_SYNC', 'getRankInfo', 'CS_RANKS', 'hashAccountSecret',
    'CHALLENGES', 'MAX_HUMAN_PLAYERS', 'PUB_ROOM_SEEN', 'netTabsAnnounce', 'setStatus', 'appendLobbyChat', 'copyText', 'downloadTextFile',
    'BILIBA_CORE', 'CS_BRIDGE', 'ARCADE_HUB', 'HUB_LOCK', 'HUB_AP', 'BILIBA_PLUGINS'];
  for (const k of SHARED) Object.defineProperty(window, k, { get: () => P[k], configurable: true });
  // Pour CS, « le jeu actif » s'appelle toujours 'cs'.
  Object.defineProperty(window, 'ACTIVE_GAME', {
    get: () => (P.ACTIVE_GAME === 'plugin:' + GID ? 'cs' : P.ACTIVE_GAME),
    set: (v) => { if (v !== 'cs') P.ACTIVE_GAME = v; },
    configurable: true
  });

  /* ---------- 2. Le salon : NET du hub, messages de jeu sur le canal commun ---------- */
  // Types gérés par le salon lui-même (core/net.js) : ils voyagent tels quels.
  const NET_TYPES = new Set(['ADMIN_ACTION', 'BG_EVENT', 'HELLO', 'HOST_LEFT', 'HUB_LAUNCH', 'HUB_RETURN', 'KICKED', 'LEAVE', 'LOBBY_CHAT',
    'LOBBY_UPDATE', 'PEER_LEFT', 'PING', 'PONG', 'PROFILE_SYNC', 'READY', 'SET_TEAM', 'VERSION_MISMATCH']);
  const wrap = ev => (ev && NET_TYPES.has(ev.type)) ? ev : { type: 'BG_EVENT', gid: GID, ev };
  let hooks = {};
  const prevHooks = PNET.hooks || {};
  const addedKeys = new Set();
  const OVERRIDES = {
    broadcastState: (s) => PNET.broadcastState({ _bg: GID, d: s }),
    sendState: (s) => PNET.sendState({ _bg: GID, d: s }),
    broadcastEvent: (ev, exclude) => PNET.broadcastEvent(wrap(ev), exclude),
    sendEvent: (ev) => PNET.sendEvent(wrap(ev)),
    sendEventTo: (cid, ev) => PNET.sendEventTo(cid, wrap(ev)),
    setHooks: (h) => { hooks = h || {}; PNET.setHooks(hooks); }
  };
  window.NET = new Proxy(PNET, {
    get(t, k) {
      if (Object.prototype.hasOwnProperty.call(OVERRIDES, k)) return OVERRIDES[k];
      const v = t[k];
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set(t, k, v) { if (!(k in t)) addedKeys.add(k); t[k] = v; return true; }
  });

  // Messages de jeu reçus par le SDK → mêmes crochets qu'avant (csOnHostState…).
  // Ils attendent que cs-engine.js soit prêt (ready()).
  let isReady = false;
  const waiting = [];
  const run = fn => { if (isReady) { try { fn(); } catch (e) { console.error(e); } } else if (waiting.length < 500) waiting.push(fn); };
  const peerOf = cid => (PNET.peers && PNET.peers.get(cid)) || { cid, name: 'Joueur' };
  B.on('input', (cid, d) => run(() => { const p = PNET.peers && PNET.peers.get(cid); if (p && hooks.onHostState) hooks.onHostState(p, d); }));
  B.on('state', s => run(() => { if (hooks.onClientState) hooks.onClientState(s); }));
  B.on('event', (ev, cid) => run(() => {
    if (cid != null) { if (hooks.onHostEvent) hooks.onHostEvent(peerOf(cid), ev); }
    else if (hooks.onClientEvent) hooks.onClientEvent(ev);
  }));

  /* ---------- 3. Menu de CS affiché par le cœur ---------- */
  P.BILIBA_UI.add(document);
  const prevRender = (PACC._renderHooks || []).slice();

  /* ---------- 4. Départ : on rend tout au hub ---------- */
  let cleaned = false;
  function cleanup() {
    if (cleaned) return; cleaned = true;
    try { B.setSummary(CORE.getSummary()); } catch (_) {}
    try { PNET.setHooks(prevHooks); } catch (_) {}
    try { for (const k of addedKeys) delete PNET[k]; } catch (_) {}
    try { PACC.hooks = {}; PACC._renderHooks = prevRender; } catch (_) {}
    try { if (CORE._gameHooks) delete CORE._gameHooks.cs; } catch (_) {}
    try { P.BILIBA_UI.remove(document); } catch (_) {}
  }
  B.onLeave(cleanup);

  window.CS_CORE_BRIDGE = {
    embedded: true,
    ready() {
      isReady = true;
      // Client arrivé après la dernière mise à jour du salon : on la rejoue pour le menu de CS.
      if (PNET.role === 'CLIENT' && PNET.lastLobbyUpdate && hooks.onClientEvent) { try { hooks.onClientEvent(PNET.lastLobbyUpdate); } catch (e) { console.error(e); } }
      const q = waiting.splice(0); for (const fn of q) { try { fn(); } catch (e) { console.error(e); } }
      try { CORE.enter(P.BILIBA_ME.name); } catch (e) { console.error(e); }
      try { B.setSummary(CORE.getSummary()); } catch (_) {}
    }
  };
})();
