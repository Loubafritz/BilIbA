/* =========================================================================
   BILIBA CORE — SALON MULTI (core/net.js)
   -------------------------------------------------------------------------
   Salon multijoueur commun à TOUS les jeux du site (déplacé tel quel depuis
   cs-source/cs-engine.js en v29) :
     - P2P WebRTC direct (code court 4 chiffres, salon public ou privé) ;
     - signalisation & Relais Cloud Firebase (arcade_hub_v26/sig/ et relay/)
       quand le P2P direct est bloqué par le réseau ;
     - salons publics (arcade_hub_v26/publicRooms/), invitations, chat,
       ping, départs/expulsions, contrôle de version.
   Le salon ne connaît AUCUN jeu : ce qui est propre à un jeu passe par
   NET.hooks (onHostState, onHostEvent, onClientEvent, onClientState,
   lobbyState, renderLobby, onPeerHello, onPeerRemoved, onSystemMessage,
   setBadge, onStatus). CS:Source y branche son moteur de match.
   Exporté : window.NET (interne), window.BILIBA_CORE.net (API publique).
   ========================================================================= */
(() => {
'use strict';
const GAME_VERSION = window.BILIBA_VERSION;
const BILIBA_ME = window.BILIBA_ME;
const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
// Badge réseau du jeu en cours (CS:Source l'affiche en haut de l'écran) ; factice sinon.
const _dummyBadge = { style: {}, textContent: '' };
const netBadgeEl = () => (NET.hooks.badgeEl && NET.hooks.badgeEl()) || document.getElementById('netBadge') || _dummyBadge;
// Rafraîchit l'affichage du salon du jeu en cours (salon CS:Source) ; le hub se rafraîchit via ARCADE_HUB.
function renderHostLobby() { if (NET.hooks.renderLobby) { try { NET.hooks.renderLobby(); } catch (e) { console.error(e); } } }
/* ============================================================================
   16A. MULTIPLAYER DIRECT P2P WEBRTC ENGINE (4-Digit Short Code + Up to 5 Players)
============================================================================ */
const MAX_HUMAN_PLAYERS = 8;
const SIGNAL_BASE = 'https://ntfy.sh';
const PUB_ROOM_SEEN = {};

/* ---- v28.17 : coordination entre onglets & détection des connexions bloquées ----
   La base n'accepte que HTTP/1.1 : un navigateur n'ouvre que 6 connexions vers elle, partagées par
   tous les onglets. Plusieurs onglets BilIbA ouverts (surtout un ancien resté en salon) peuvent tout
   bloquer : salon invisible, « aucune réponse »… On prévient clairement le joueur. */
const NET_TAB_ID = 't' + Math.random().toString(36).slice(2, 9);
const NET_TABS = {};
let _netTabsBC = null;
try { if (typeof BroadcastChannel !== 'undefined') _netTabsBC = new BroadcastChannel('biliba_net_tabs_v1'); } catch (_) { _netTabsBC = null; }
function netTabsAnnounce() {
  if (!_netTabsBC) return;
  try { _netTabsBC.postMessage({ id: NET_TAB_ID, role: (typeof NET !== 'undefined' ? NET.role : 'SOLO'), code: (typeof NET !== 'undefined' ? NET.roomCode : ''), at: Date.now() }); } catch (_) {}
}
if (_netTabsBC) {
  _netTabsBC.onmessage = (e) => {
    const d = e && e.data; if (!d || !d.id || d.id === NET_TAB_ID) return;
    if (d.bye) { delete NET_TABS[d.id]; return; }
    const isNew = !NET_TABS[d.id];
    NET_TABS[d.id] = { role: d.role || 'SOLO', code: d.code || '', seen: Date.now() };
    if (isNew) netTabsAnnounce();
  };
  setInterval(netTabsAnnounce, 3000);
  setTimeout(netTabsAnnounce, 200);
  window.addEventListener('pagehide', () => { try { _netTabsBC.postMessage({ id: NET_TAB_ID, bye: 1 }); } catch (_) {} });
}
function netOtherTabs() {
  const now = Date.now(), out = [];
  for (const [id, t] of Object.entries(NET_TABS)) { if (now - t.seen < 9000) out.push(t); else delete NET_TABS[id]; }
  return out;
}
function netWarnOtherTabs() {
  const others = netOtherTabs();
  const inRoom = others.filter(t => t.role && t.role !== 'SOLO');
  if (inRoom.length) {
    showGlobalNetToast(`⚠️ Un autre onglet BilIbA est déjà dans un salon${inRoom[0].code ? ' (#' + inRoom[0].code + ')' : ''}. Ferme-le, sinon la connexion risque de bloquer.`, 'err');
  } else if (others.length >= 2) {
    showGlobalNetToast(`⚠️ ${others.length + 1} onglets BilIbA sont ouverts : ferme ceux en trop pour que le salon fonctionne bien.`, 'warn');
  }
}
let _netStallShownAt = 0;
function netStallWarn() {
  const now = Date.now();
  if (now - _netStallShownAt < 15000) return;
  _netStallShownAt = now;
  const txt = '⚠️ Connexion bloquée : trop d\'onglets BilIbA ouverts (le navigateur limite les connexions). Ferme TOUS les autres onglets BilIbA, même anciens, puis réessaie.';
  showGlobalNetToast(txt, 'err');
  const hs = document.getElementById('hubPartyStatus');
  if (hs) { hs.textContent = txt; hs.className = 'hub-status-msg err'; }
}

async function encodeSDP(desc) {
  const json = JSON.stringify({ t: desc.type, s: desc.sdp });
  const bytes = new TextEncoder().encode(json);
  try {
    if (typeof CompressionStream !== 'undefined') {
      const cs = new CompressionStream('deflate-raw');
      const w = cs.writable.getWriter();
      w.write(bytes); w.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      const u8 = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
      return 'CS2Z:' + btoa(bin);
    }
  } catch (_) {}
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return 'CS2R:' + btoa(bin);
}

async function decodeSDP(str) {
  const clean = (str || '').trim().replace(/\s+/g, '');
  if (!clean.startsWith('CS2Z:') && !clean.startsWith('CS2R:')) {
    throw new Error('Code invalide (doit commencer par CS2Z: ou CS2R:)');
  }
  const isZip = clean.startsWith('CS2Z:');
  const bin = atob(clean.slice(5));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  let text;
  if (isZip) {
    const ds = new DecompressionStream('deflate-raw');
    const w = ds.writable.getWriter();
    w.write(u8); w.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    text = new TextDecoder().decode(buf);
  } else {
    text = new TextDecoder().decode(u8);
  }
  const obj = JSON.parse(text);
  return { type: obj.t, sdp: obj.s };
}

function waitIceGather(pc, timeoutMs = 900) {
  return new Promise(resolve => {
    if (!pc || pc.iceGatheringState === 'complete') { resolve(); return; }
    let done = false;
    let timer = null;
    const onState = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    const onCand = (e) => {
      if (!e.candidate) finish();
    };
    const finish = () => {
      if (done) return;
      done = true;
      if (timer) { clearTimeout(timer); timer = null; }
      try { pc.removeEventListener('icegatheringstatechange', onState); } catch (_) {}
      try { pc.removeEventListener('icecandidate', onCand); } catch (_) {}
      resolve();
    };
    timer = setTimeout(finish, timeoutMs);
    pc.addEventListener('icegatheringstatechange', onState);
    pc.addEventListener('icecandidate', onCand);
  });
}

function getSignalCloudUrl(topic) {
  const base = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.getCloudUrl) ? ACCOUNTS.getCloudUrl() : '';
  if (!base || !topic) return '';
  return base + '/arcade_hub_v26/sig/' + encodeURIComponent(String(topic)) + '.json';
}

function sigClear(topic) {
  const url = getSignalCloudUrl(topic);
  if (!url) return Promise.resolve();
  try { return fetch(url, { method: 'DELETE', keepalive: true }).catch(() => {}); } catch (_) { return Promise.resolve(); }
}

async function sigPost(topic, obj) {
  const cloudUrl = getSignalCloudUrl(topic);
  if (cloudUrl) {
    const body = JSON.stringify({ _t: { '.sv': 'timestamp' }, p: obj });
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(cloudUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body
        });
        if (res.ok) return;
        lastErr = new Error('Relais BilIbA indisponible (' + res.status + ')');
      } catch (err) {
        lastErr = err;
      }
      if (attempt === 0) await new Promise(r => setTimeout(r, 250));
    }
    throw lastErr || new Error('Relais BilIbA indisponible');
  }
  const res = await fetch(`${SIGNAL_BASE}/${topic}`, {
    method: 'POST',
    body: JSON.stringify(obj)
  });
  if (!res.ok) throw new Error('Relais de signalisation indisponible (' + res.status + ')');
}

function sigSubscribe(topic, onMsg, onOpen, onErr) {
  const cloudUrl = getSignalCloudUrl(topic);
  if (cloudUrl) {
    let closed = false;
    let opened = false;
    let sseAlive = false;
    let failCount = 0;
    let pollBusy = false;
    const seen = new Set();
    let es = null;

    const markOpen = () => {
      if (!opened && !closed) {
        opened = true;
        if (onOpen) { try { onOpen(); } catch (_) {} }
      }
    };

    const deliverEntry = (key, val) => {
      if (closed || !key || seen.has(key) || !val || typeof val !== 'object' || !val.p) return;
      seen.add(key);
      try { onMsg(val.p); } catch (_) {}
    };

    const deliverMap = (obj) => {
      if (!obj || typeof obj !== 'object') return;
      const entries = Object.entries(obj).sort((a, b) => ((a[1] && a[1]._t) || 0) - ((b[1] && b[1]._t) || 0));
      for (const [k, v] of entries) deliverEntry(k, v);
    };

    // v28.17 : plus de flux SSE permanent pour la signalisation. La base Firebase ne parle que
    // HTTP/1.1 et le navigateur limite à 6 connexions par serveur, TOUS ONGLETS CONFONDUS : chaque
    // flux permanent en moins laisse de la place aux autres onglets / au relais. Des requêtes courtes
    // toutes les 600 ms suffisent largement pour l'échange JOIN / OFFER / ANSWER.
    const stallTimer = setTimeout(() => { if (!opened && !closed) netStallWarn(); }, 7000);
    // Channel 2: Lightweight polling backup (700 ms) — guarantees delivery even if firewall kills SSE
    const pollOnce = async () => {
      if (closed || pollBusy) return;
      pollBusy = true;
      try {
        const res = await fetch(cloudUrl + '?t=' + Date.now(), { cache: 'no-store' });
        if (res.ok) {
          failCount = 0;
          markOpen();
          const data = await res.json();
          if (data && typeof data === 'object') deliverMap(data);
        } else {
          failCount++;
          if (failCount >= 6 && !sseAlive && onErr) onErr();
        }
      } catch (_) {
        failCount++;
        if (failCount >= 6 && !sseAlive && onErr) onErr();
      } finally {
        pollBusy = false;
      }
    };
    pollOnce();
    const pollTimer = setInterval(pollOnce, 600);

    return {
      close() {
        closed = true;
        clearInterval(pollTimer);
        clearTimeout(stallTimer);
        if (es) { try { es.close(); } catch (_) {} es = null; }
      }
    };
  }

  // Fallback if no cloud URL is configured
  const es = new EventSource(`${SIGNAL_BASE}/${topic}/sse`);
  es.addEventListener('open', () => { if (onOpen) onOpen(); });
  es.onmessage = (e) => {
    try {
      const env = JSON.parse(e.data);
      if (env.event !== 'message' || !env.message) return;
      const payload = JSON.parse(env.message);
      onMsg(payload);
    } catch (_) {}
  };
  es.onerror = () => { if (onErr) onErr(); };
  return es;
}

/* --- FIREBASE CLOUD RELAY TRANSPORT (HTTPS/443 FALLBACK WHEN DIRECT WEBRTC IS BLOCKED) --- */
function getRelayCloudBase(code) {
  const base = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.getCloudUrl) ? ACCOUNTS.getCloudUrl() : '';
  if (!base || !code) return '';
  return base + '/arcade_hub_v26/relay/' + encodeURIComponent(String(code));
}

function makeRelayEventSender(url) {
  let closed = false;
  let queue = [];
  let sending = false;
  const flush = async () => {
    if (closed || sending || queue.length === 0) return;
    sending = true;
    try {
      while (!closed && queue.length > 0) {
        const batch = queue.splice(0, 12);
        const body = JSON.stringify({ _t: { '.sv': 'timestamp' }, b: batch });
        try {
          await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            keepalive: body.length < 60000,
            body
          });
        } catch (_) {}
      }
    } finally {
      sending = false;
      if (!closed && queue.length > 0) flush();
    }
  };
  return {
    get readyState() { return closed ? 'closed' : 'open'; },
    send(raw) {
      if (closed || raw == null) return;
      queue.push(String(raw));
      if (queue.length > 120) queue.splice(0, queue.length - 120);
      flush();
    },
    close() { closed = true; queue.length = 0; }
  };
}

function makeRelayStateSender(url, minIntervalMs = 65) {
  let closed = false;
  let busy = false;
  let pending = null;
  let lastSentAt = 0;
  let seq = 0;
  let timer = null;
  const pump = async () => {
    if (closed || busy || pending == null) return;
    const wait = minIntervalMs - (Date.now() - lastSentAt);
    if (wait > 0) {
      if (!timer) timer = setTimeout(() => { timer = null; pump(); }, wait);
      return;
    }
    busy = true;
    const raw = pending;
    pending = null;
    lastSentAt = Date.now();
    seq++;
    try {
      await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ s: seq, d: raw })
      });
    } catch (_) {}
    busy = false;
    if (!closed && pending != null) pump();
  };
  return {
    get readyState() { return closed ? 'closed' : 'open'; },
    send(raw) {
      if (closed || raw == null) return;
      pending = String(raw);
      pump();
    },
    close() {
      closed = true;
      pending = null;
      if (timer) { clearTimeout(timer); timer = null; }
    }
  };
}

function relaySubscribeEvents(url, onRaw) {
  let closed = false;
  let sseAlive = false;
  let pollBusy = false;
  const seen = new Set();
  let es = null;

  const deliverEntry = (key, val) => {
    if (closed || !key || seen.has(key) || !val || typeof val !== 'object') return;
    seen.add(key);
    if (seen.size > 400) {
      const it = seen.values();
      for (let i = 0; i < 150; i++) { const n = it.next(); if (n.done) break; seen.delete(n.value); }
    }
    if (Array.isArray(val.b)) {
      for (const item of val.b) { try { onRaw(item); } catch (_) {} }
    } else if (typeof val.d === 'string') {
      try { onRaw(val.d); } catch (_) {}
    }
  };
  const deliverMap = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    const entries = Object.entries(obj).sort((a, b) => ((a[1] && a[1]._t) || 0) - ((b[1] && b[1]._t) || 0));
    for (const [k, v] of entries) deliverEntry(k, v);
  };

  if (typeof EventSource !== 'undefined') {
    try {
      es = new EventSource(url);
      es.onopen = () => { sseAlive = true; };
      es.addEventListener('put', (e) => {
        if (closed) return;
        sseAlive = true;
        try {
          const d = JSON.parse(e.data);
          if (!d || d.data == null) return;
          if (d.path === '/') deliverMap(d.data);
          else if (typeof d.path === 'string' && d.path.startsWith('/')) {
            const k = d.path.slice(1).split('/')[0];
            deliverEntry(k, d.data);
          }
        } catch (_) {}
      });
      es.addEventListener('patch', (e) => {
        if (closed) return;
        sseAlive = true;
        try {
          const d = JSON.parse(e.data);
          if (d && d.path === '/' && d.data) deliverMap(d.data);
        } catch (_) {}
      });
      es.onerror = () => { sseAlive = false; };
    } catch (_) { es = null; }
  }

  const pollOnce = async () => {
    if (closed || pollBusy || sseAlive) return;
    pollBusy = true;
    try {
      const res = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === 'object') deliverMap(data);
      }
    } catch (_) {}
    finally { pollBusy = false; }
  };
  const pollTimer = setInterval(pollOnce, 600);

  return {
    close() {
      closed = true;
      clearInterval(pollTimer);
      if (es) { try { es.close(); } catch (_) {} es = null; }
    }
  };
}

function relaySubscribeState(url, onRaw) {
  let closed = false;
  let sseAlive = false;
  let pollBusy = false;
  let lastSeq = -1;
  let es = null;

  const deliverVal = (val) => {
    if (closed || !val || typeof val !== 'object' || typeof val.d !== 'string') return;
    const s = Number(val.s || 0);
    if (s <= lastSeq) return;
    lastSeq = s;
    try { onRaw(val.d); } catch (_) {}
  };

  if (typeof EventSource !== 'undefined') {
    try {
      es = new EventSource(url);
      es.onopen = () => { sseAlive = true; };
      es.addEventListener('put', (e) => {
        if (closed) return;
        sseAlive = true;
        try {
          const d = JSON.parse(e.data);
          if (d && (d.path === '/' || d.path === '') && d.data) deliverVal(d.data);
        } catch (_) {}
      });
      es.addEventListener('patch', (e) => {
        if (closed) return;
        sseAlive = true;
        try {
          const d = JSON.parse(e.data);
          if (d && d.data) deliverVal(d.data);
        } catch (_) {}
      });
      es.onerror = () => { sseAlive = false; };
    } catch (_) { es = null; }
  }

  const pollOnce = async () => {
    if (closed || pollBusy || sseAlive) return;
    pollBusy = true;
    try {
      const res = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data) deliverVal(data);
      }
    } catch (_) {}
    finally { pollBusy = false; }
  };
  const pollTimer = setInterval(pollOnce, 250);

  return {
    close() {
      closed = true;
      clearInterval(pollTimer);
      if (es) { try { es.close(); } catch (_) {} es = null; }
    }
  };
}

let _globalNetToastTimer = null;
function showGlobalNetToast(text, kind = 'warn') {
  const el = document.getElementById('globalNetToast');
  if (!el) return;
  el.textContent = text;
  el.className = kind === 'err' ? 'err show' : (kind === 'ok' ? 'ok show' : 'show');
  if (_globalNetToastTimer) clearTimeout(_globalNetToastTimer);
  _globalNetToastTimer = setTimeout(() => { el.classList.remove('show'); }, 4500);
}
window.showGlobalNetToast = showGlobalNetToast;

const NET = {
  hooks: {},
  stats: { stateIn: 0, stateOut: 0, eventIn: 0, eventOut: 0 },
  // (v29) utilisé par les comptes & CS_BRIDGE.showToast : n'existait pas, les toasts ne s'affichaient pas.
  showGlobalToast(msg, kind = 'warn') { showGlobalNetToast(msg, kind); },
  role: 'SOLO', // 'SOLO' | 'HOST' | 'CLIENT'
  transport: 'P2P', // 'P2P' | 'RELAY'
  roomCode: '',
  roomName: 'Salon BilIbA CS:S',
  roomPass: '',
  isPublic: true,
  _pubHeartbeat: null,
  _publishedCode: '',
  clientReady: false,
  roomES: null,
  _hostRelayEventsES: null,
  _hostRelayStateES: null,
  _hostRelayStateSender: null,
  _keepaliveTimer: null,
  peers: new Map(), // Host: cid -> { cid, name, teamPref, assignedTeam, playerId, pc, dcState, dcEvents, connected, transport, pendingCands, remoteDescSet, lastSeenAt, leftNotified, rttMs }
  offlinePeerCid: null,
  // Client side:
  clientCid: '',
  pc: null,
  dcState: null,
  dcEvents: null,
  pendingCands: [],
  remoteDescSet: false,
  _relayFallbackTimer: null,
  _relaySafetyTimer: null,
  _relayTriggered: false,
  _clientRelayEventsES: null,
  _clientRelayStateES: null,
  lastHostSeenAt: 0,
  connected: false,
  _hostLeftNotified: false,
  rttMs: 2,
  snapAcc: 0,
  pingAcc: 0,
  clientLobbyPlayers: [],

  notifyLeaveEverywhere(name, reason = 'left') {
    const cleanName = String(name || 'Un joueur').slice(0, 20);
    const isHostLeft = (reason === 'host_left');
    const msg = isHostLeft
      ? `⚠️ L'Hôte (${cleanName}) a quitté / fermé le salon !`
      : (reason === 'kicked'
        ? `👢 ${cleanName} a été expulsé du salon.`
        : `🚪 ${cleanName} a quitté la partie !`);
    showGlobalNetToast(msg, isHostLeft ? 'err' : 'warn');
    try { appendLobbyChat('Système', msg); } catch (_) {}
    const hs = document.getElementById('hubPartyStatus');
    if (hs) { hs.textContent = msg; hs.className = isHostLeft ? 'hub-status-msg err' : 'hub-status-msg'; }
    if (NET.hooks.onSystemMessage) NET.hooks.onSystemMessage(msg, null);
    if (window.FG_BRIDGE && window.FG_BRIDGE.onPeerLeft) {
      window.FG_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.TT_BRIDGE && window.TT_BRIDGE.onPeerLeft) {
      window.TT_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.BP_BRIDGE && window.BP_BRIDGE.onPeerLeft) {
      window.BP_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.RB_BRIDGE && window.RB_BRIDGE.onPeerLeft) {
      window.RB_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.GM_BRIDGE && window.GM_BRIDGE.onPeerLeft) {
      window.GM_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.PC_BRIDGE && window.PC_BRIDGE.onPeerLeft) {
      window.PC_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.KR_BRIDGE && window.KR_BRIDGE.onPeerLeft) {
      window.KR_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.onPeerLeft(null, cleanName, reason, msg);
  },

  forgetPublicRoom(code) {
    const c = String(code || '');
    if (!c) return;
    const ep = this.getPublicRoomEndpoint(c);
    if (ep) { try { fetch(ep, { method: 'DELETE' }).catch(() => {}); } catch (_) {} }
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.publicRooms && ACCOUNTS.publicRooms[c]) delete ACCOUNTS.publicRooms[c];
    if (window.ARCADE_HUB && window.ARCADE_HUB.refreshPublicRoomsUI) window.ARCADE_HUB.refreshPublicRoomsUI();
  },

  markOutdated(remoteVer) {
    if (this._outdated) return;
    this._outdated = String(remoteVer || 'nouvelle version');
    if (this.role === 'HOST' && this._publishedCode) this.unpublishPublicRoom(this._publishedCode, false);
  },

  getPublicRoomEndpoint(code) {
    const base = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.getCloudUrl) ? ACCOUNTS.getCloudUrl() : '';
    if (!base || !code) return '';
    return base + '/arcade_hub_v26/publicRooms/' + encodeURIComponent(String(code)) + '.json';
  },

  publishPublicRoom() {
    if (this.role !== 'HOST' || !this.isPublic || !this.roomCode) return;
    // Onglet resté ouvert sur une ancienne version : personne d'à jour ne peut le rejoindre,
    // on arrête donc d'afficher ce salon dans la liste publique.
    if (this._outdated) { if (this._publishedCode) this.unpublishPublicRoom(this._publishedCode, false); return; }
    const ep = this.getPublicRoomEndpoint(this.roomCode);
    if (!ep) return;
    const acc = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.getActive) ? ACCOUNTS.getActive() : null;
    const hostName = ((acc && acc.name) || BILIBA_ME.name || 'Hôte').trim().slice(0, 18);
    const isAdmin = !!(acc && (acc.id === 1 || acc.role === 'admin'));
    const now = Date.now();
    const payload = {
      code: this.roomCode,
      hostName,
      hostAdmin: isAdmin || /louis/i.test(hostName),
      players: this.getHumanCount(),
      maxPlayers: MAX_HUMAN_PLAYERS,
      game: window.ACTIVE_GAME || 'hub',
      ver: GAME_VERSION,
      createdAt: this._pubCreatedAt || now,
      updatedAt: now
    };
    this._pubCreatedAt = payload.createdAt;
    this._publishedCode = this.roomCode;
    fetch(ep, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).catch(() => {});
  },

  unpublishPublicRoom(codeOverride = '', keepalive = false) {
    if (this._pubHeartbeat) { clearInterval(this._pubHeartbeat); this._pubHeartbeat = null; }
    const code = codeOverride || this._publishedCode || (this.role === 'HOST' ? this.roomCode : '');
    this._publishedCode = '';
    this._pubCreatedAt = 0;
    if (!code) return;
    const ep = this.getPublicRoomEndpoint(code);
    if (!ep) return;
    try {
      fetch(ep, { method: 'DELETE', keepalive: !!keepalive }).catch(() => {});
    } catch (_) {}
  },

  setRoomPublic(pub) {
    const next = !!pub;
    this.isPublic = next;
    if (this.role === 'HOST' && this.roomCode) {
      if (next) {
        this.publishPublicRoom();
        if (!this._pubHeartbeat) {
          this._pubHeartbeat = setInterval(() => {
            if (this.role === 'HOST' && this.isPublic && this.roomCode) this.publishPublicRoom();
          }, 10000);
        }
      } else {
        this.unpublishPublicRoom(this.roomCode, false);
      }
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
    }
  },

  leaveGracefully() {
    const myName = (BILIBA_ME.name || 'Joueur').slice(0, 16);
    if (this.role === 'CLIENT' && this.connected) {
      this._hostLeftNotified = true;
      this.sendEvent({ type: 'LEAVE', name: myName });
    } else if (this.role === 'HOST') {
      this.unpublishPublicRoom(this.roomCode, true);
      if (this.peers.size > 0) this.broadcastEvent({ type: 'HOST_LEFT', name: myName });
    }
  },

  showVersionMismatchError(otherVer, roleLabel = "l'hôte du salon") {
    const other = otherVer ? String(otherVer) : 'une ancienne version';
    const msg = `❌ Version incompatible ! Impossible de jouer ensemble : tu es en ${GAME_VERSION} et ${roleLabel} est en ${other}. Mets BilIbA à jour (recharge la page) pour avoir la même version.`;
    setStatus('joinStatus', msg, 'err');
    const hs = document.getElementById('hubPartyStatus');
    if (hs) { hs.textContent = msg; hs.className = 'hub-status-msg err'; }
    showGlobalNetToast(msg, 'err');
    if (window.HUB_UPDATER && window.HUB_UPDATER.check) window.HUB_UPDATER.check(false);
  },

  _ensureKeepalive() {
    if (this._keepaliveTimer) return;
    this._keepaliveTimer = setInterval(() => {
      if (this.role === 'HOST') {
        const now = Date.now();
        const nowT = performance.now();
        for (const peer of [...this.peers.values()]) {
          if (!peer.connected) continue;
          if (peer.transport === 'RELAY' && (now - (peer.lastSeenAt || now)) > 20000) {
            this.handlePeerDisconnected(peer, 'left');
            continue;
          }
          this.sendEventTo(peer.cid, { type: 'PING', t: nowT, rtt: peer.rttMs });
        }
      } else if (this.role === 'CLIENT' && this.connected && this.transport === 'RELAY') {
        if ((Date.now() - (this.lastHostSeenAt || Date.now())) > 22000 && !this._hostLeftNotified) {
          this.handleHostDisconnected();
        }
      }
    }, 3000);
  },

  _ensureHostRelay() {
    const base = getRelayCloudBase(this.roomCode);
    if (!base) return false;
    if (!this._hostRelayStateSender) {
      this._hostRelayStateSender = makeRelayStateSender(base + '/st_h.json', 65);
    }
    if (!this._hostRelayEventsES) {
      const url = base + '/c2h.json';
      let closed = false;
      let sseAlive = false;
      let pollBusy = false;
      const seen = new Set();
      let es = null;

      const deliverPeerMsg = (cid, msgKey, val) => {
        if (closed || !cid || !msgKey || !val || typeof val !== 'object') return;
        const sk = cid + ':' + msgKey;
        if (seen.has(sk)) return;
        seen.add(sk);
        if (seen.size > 600) {
          const it = seen.values();
          for (let i = 0; i < 200; i++) { const n = it.next(); if (n.done) break; seen.delete(n.value); }
        }
        const peer = this.peers.get(cid);
        if (!peer) return;
        peer.lastSeenAt = Date.now();
        if (Array.isArray(val.b)) {
          for (const item of val.b) { try { this.onHostEventMsg(peer, item); } catch (_) {} }
        } else if (typeof val.d === 'string') {
          try { this.onHostEventMsg(peer, val.d); } catch (_) {}
        }
      };
      const deliverPeerMap = (cid, obj) => {
        if (!obj || typeof obj !== 'object') return;
        const entries = Object.entries(obj).sort((a, b) => ((a[1] && a[1]._t) || 0) - ((b[1] && b[1]._t) || 0));
        for (const [k, v] of entries) deliverPeerMsg(cid, k, v);
      };
      const deliverRootMap = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        for (const [cid, msgs] of Object.entries(obj)) deliverPeerMap(cid, msgs);
      };

      if (typeof EventSource !== 'undefined') {
        try {
          es = new EventSource(url);
          es.onopen = () => { sseAlive = true; };
          es.addEventListener('put', (e) => {
            if (closed) return;
            sseAlive = true;
            try {
              const d = JSON.parse(e.data);
              if (!d || d.data == null) return;
              if (d.path === '/' || d.path === '') deliverRootMap(d.data);
              else if (typeof d.path === 'string' && d.path.startsWith('/')) {
                const parts = d.path.split('/').filter(Boolean);
                if (parts.length === 1) deliverPeerMap(parts[0], d.data);
                else if (parts.length >= 2) deliverPeerMsg(parts[0], parts[1], d.data);
              }
            } catch (_) {}
          });
          es.addEventListener('patch', (e) => {
            if (closed) return;
            sseAlive = true;
            try {
              const d = JSON.parse(e.data);
              if (d && d.path === '/' && d.data) deliverRootMap(d.data);
              else if (d && typeof d.path === 'string' && d.path.startsWith('/')) {
                const parts = d.path.split('/').filter(Boolean);
                if (parts.length === 1) deliverPeerMap(parts[0], d.data);
              }
            } catch (_) {}
          });
          es.onerror = () => { sseAlive = false; };
        } catch (_) { es = null; }
      }

      const pollOnce = async () => {
        if (closed || pollBusy || sseAlive) return;
        pollBusy = true;
        try {
          const res = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
          if (res.ok) {
            const data = await res.json();
            if (data && typeof data === 'object') deliverRootMap(data);
          }
        } catch (_) {}
        finally { pollBusy = false; }
      };
      const pollTimer = setInterval(pollOnce, 600);
      this._hostRelayEventsES = {
        close() {
          closed = true;
          clearInterval(pollTimer);
          if (es) { try { es.close(); } catch (_) {} es = null; }
        }
      };
    }

    if (!this._hostRelayStateES) {
      const url = base + '/st_c.json';
      let closed = false;
      let sseAlive = false;
      let pollBusy = false;
      let es = null;

      const deliverPeerState = (cid, val) => {
        if (closed || !cid || !val || typeof val !== 'object' || typeof val.d !== 'string') return;
        const peer = this.peers.get(cid);
        if (!peer) return;
        const s = Number(val.s || 0);
        if (s <= (peer._lastRelaySeq || 0)) return;
        peer._lastRelaySeq = s;
        peer.lastSeenAt = Date.now();
        try { this.onHostStateMsg(peer, val.d); } catch (_) {}
      };
      const deliverRootStates = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        for (const [cid, val] of Object.entries(obj)) deliverPeerState(cid, val);
      };

      if (typeof EventSource !== 'undefined') {
        try {
          es = new EventSource(url);
          es.onopen = () => { sseAlive = true; };
          es.addEventListener('put', (e) => {
            if (closed) return;
            sseAlive = true;
            try {
              const d = JSON.parse(e.data);
              if (!d || d.data == null) return;
              if (d.path === '/' || d.path === '') deliverRootStates(d.data);
              else if (typeof d.path === 'string' && d.path.startsWith('/')) {
                const cid = d.path.slice(1).split('/')[0];
                if (cid) deliverPeerState(cid, d.data);
              }
            } catch (_) {}
          });
          es.addEventListener('patch', (e) => {
            if (closed) return;
            sseAlive = true;
            try {
              const d = JSON.parse(e.data);
              if (d && d.data && typeof d.data === 'object') deliverRootStates(d.data);
            } catch (_) {}
          });
          es.onerror = () => { sseAlive = false; };
        } catch (_) { es = null; }
      }

      const pollOnce = async () => {
        if (closed || pollBusy || sseAlive) return;
        pollBusy = true;
        try {
          const res = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
          if (res.ok) {
            const data = await res.json();
            if (data && typeof data === 'object') deliverRootStates(data);
          }
        } catch (_) {}
        finally { pollBusy = false; }
      };
      const pollTimer = setInterval(pollOnce, 250);
      this._hostRelayStateES = {
        close() {
          closed = true;
          clearInterval(pollTimer);
          if (es) { try { es.close(); } catch (_) {} es = null; }
        }
      };
    }
    return true;
  },

  reset() {
    this.unpublishPublicRoom('', false);
    if (this._relayFallbackTimer) { clearTimeout(this._relayFallbackTimer); this._relayFallbackTimer = null; }
    if (this._relaySafetyTimer) { clearTimeout(this._relaySafetyTimer); this._relaySafetyTimer = null; }
    if (this._keepaliveTimer) { clearInterval(this._keepaliveTimer); this._keepaliveTimer = null; }
    this._relayTriggered = false;
    if (this.roomCode) {
      if (this.role === 'HOST') {
        sigClear(`cs2d2_rm_${this.roomCode}`);
        const rb = getRelayCloudBase(this.roomCode);
        if (rb) { try { fetch(rb + '.json', { method: 'DELETE', keepalive: true }).catch(() => {}); } catch (_) {} }
      } else if (this.role === 'CLIENT' && this.clientCid) {
        sigClear(`cs2d2_rm_${this.roomCode}_${this.clientCid}`);
        const rb = getRelayCloudBase(this.roomCode);
        if (rb) {
          ['c2h', 'h2c', 'st_c'].forEach(ch => {
            try { fetch(`${rb}/${ch}/${encodeURIComponent(this.clientCid)}.json`, { method: 'DELETE', keepalive: true }).catch(() => {}); } catch (_) {}
          });
        }
      }
    }
    if (this.roomES) { try { this.roomES.close(); } catch (_) {} this.roomES = null; }
    if (this._hostRelayEventsES) { try { this._hostRelayEventsES.close(); } catch (_) {} this._hostRelayEventsES = null; }
    if (this._hostRelayStateES) { try { this._hostRelayStateES.close(); } catch (_) {} this._hostRelayStateES = null; }
    if (this._hostRelayStateSender) { try { this._hostRelayStateSender.close(); } catch (_) {} this._hostRelayStateSender = null; }
    if (this._clientRelayEventsES) { try { this._clientRelayEventsES.close(); } catch (_) {} this._clientRelayEventsES = null; }
    if (this._clientRelayStateES) { try { this._clientRelayStateES.close(); } catch (_) {} this._clientRelayStateES = null; }

    for (const peer of this.peers.values()) {
      peer.leftNotified = true;
      try { if (peer.pc) { peer.pc.onconnectionstatechange = null; peer.pc.oniceconnectionstatechange = null; } } catch (_) {}
      try { if (peer.dcEvents) { peer.dcEvents.onopen = null; peer.dcEvents.onclose = null; peer.dcEvents.close(); } } catch (_) {}
      try { if (peer.dcState) { peer.dcState.onclose = null; peer.dcState.close(); } } catch (_) {}
      try { if (peer.pc) peer.pc.close(); } catch (_) {}
    }
    this.peers.clear();
    this.offlinePeerCid = null;
    try { if (this.pc) { this.pc.onconnectionstatechange = null; this.pc.oniceconnectionstatechange = null; this.pc.ondatachannel = null; } } catch (_) {}
    try { if (this.dcEvents) { this.dcEvents.onopen = null; this.dcEvents.onclose = null; this.dcEvents.close(); } } catch (_) {}
    try { if (this.dcState) { this.dcState.onclose = null; this.dcState.close(); } } catch (_) {}
    try { if (this.pc) this.pc.close(); } catch (_) {}
    this.pc = null; this.dcState = null; this.dcEvents = null;
    this.pendingCands = [];
    this.remoteDescSet = false;
    this.connected = false;
    this._hostLeftNotified = false;
    this.roomCode = '';
    this.role = 'SOLO';
    this.transport = 'P2P';
    this.clientLobbyPlayers = [];
    netBadgeEl().style.display = 'none';
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
  },

  makePC(withStun = true) {
    const cfg = withStun
      ? {
          iceCandidatePoolSize: 6,
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun2.l.google.com:19302' },
            { urls: 'stun:stun3.l.google.com:19302' },
            { urls: 'stun:stun4.l.google.com:19302' },
            { urls: 'stun:stun.cloudflare.com:3478' }
          ]
        }
      : { iceServers: [] };
    return new RTCPeerConnection(cfg);
  },

  getHumanCount() {
    let n = 1;
    for (const p of this.peers.values()) if (p.connected) n++;
    return n;
  },

  sendEvent(obj) {
    this.stats['eventOut']++;
    // Client -> Host
    if (!this.dcEvents || this.dcEvents.readyState !== 'open') return;
    try { this.dcEvents.send(JSON.stringify(obj)); } catch (_) {}
  },

  sendEventTo(cid, obj) {
    this.stats['eventOut']++;
    const peer = this.peers.get(cid);
    if (!peer || !peer.dcEvents || peer.dcEvents.readyState !== 'open') return;
    try { peer.dcEvents.send(JSON.stringify(obj)); } catch (_) {}
  },

  sendToPeerEvent(cid, obj) {
    return this.sendEventTo(cid, obj);
  },

  broadcastEvent(obj, excludeCid = null) {
    this.stats['eventOut']++;
    const raw = JSON.stringify(obj);
    for (const peer of this.peers.values()) {
      if (peer.cid === excludeCid) continue;
      if (peer.dcEvents && peer.dcEvents.readyState === 'open') {
        try { peer.dcEvents.send(raw); } catch (_) {}
      }
    }
  },

  sendState(obj) {
    this.stats['stateOut']++;
    if (!this.dcState || this.dcState.readyState !== 'open') return;
    try { this.dcState.send(JSON.stringify(obj)); } catch (_) {}
  },

  broadcastState(obj, excludeCid = null) {
    this.stats['stateOut']++;
    const raw = JSON.stringify(obj);
    let hasRelay = false;
    for (const peer of this.peers.values()) {
      if (peer.cid === excludeCid) continue;
      if (peer.transport === 'RELAY') {
        if (peer.connected) hasRelay = true;
        continue;
      }
      if (peer.dcState && peer.dcState.readyState === 'open') {
        try { peer.dcState.send(raw); } catch (_) {}
      }
    }
    if (hasRelay && this._hostRelayStateSender) {
      this._hostRelayStateSender.send(raw);
    }
  },

  // --- HOST: 4-DIGIT SHORT ROOM CODE (PUBLIC OR PRIVATE, NO PASSWORD) ---
  hostCreateShortRoom(isPublic = true) {
    this.reset();
    this.role = 'HOST';
    this.transport = 'P2P';
    this.roomPass = '';
    this.isPublic = !!isPublic;
    const code = String(randInt(1000, 9999));
    this.roomCode = code;
    const topic = `cs2d2_rm_${code}`;
    document.getElementById('hostRoomCode').textContent = code;
    document.getElementById('hostCopyCodeBtn').disabled = false;
    document.getElementById('hostLaunchBtn').disabled = false;
    setStatus('hostStatus', `Connexion au salon #${code}...`);
    renderHostLobby();
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();

    const rb = getRelayCloudBase(code);
    const clearRelayP = rb ? fetch(rb + '.json', { method: 'DELETE', keepalive: true }).catch(() => {}) : Promise.resolve();

    netWarnOtherTabs();
    let clearDone = false;
    const clearTimeoutP = new Promise(res => setTimeout(() => { if (!clearDone) netStallWarn(); res(); }, 5000));
    Promise.race([Promise.all([sigClear(topic), clearRelayP]).then(() => { clearDone = true; }), clearTimeoutP]).finally(() => {
      if (this.role !== 'HOST' || this.roomCode !== code) return;
      if (this.roomES) return;
      this.roomES = sigSubscribe(
        topic,
        (msg) => this.onHostSignal(msg),
        () => {
          if (this.isPublic) {
            this.publishPublicRoom();
            if (!this._pubHeartbeat) {
              this._pubHeartbeat = setInterval(() => {
                if (this.role === 'HOST' && this.isPublic && this.roomCode) this.publishPublicRoom();
              }, 10000);
            }
          }
          const visTxt = this.isPublic ? ' 🌐 Public (visible dans le menu)' : ' 🔒 Privé (code requis)';
          setStatus('hostStatus', `Salon #${code}${visTxt} ouvert ! Jusqu'à ${MAX_HUMAN_PLAYERS} joueurs.`, 'ok');
          const hs = document.getElementById('hubPartyStatus');
          if (hs) {
            hs.textContent = this.isPublic
              ? `🌐 Salon public #${code} ouvert ! Tout le monde peut le rejoindre depuis le menu.`
              : `🔒 Salon privé #${code} ouvert ! Partage ce code à 4 chiffres à tes potes.`;
            hs.className = 'hub-status-msg ok';
          }
        },
        () => {
          const errTxt = `Relais Internet lent ou bloqué — utilisez le mode hors-ligne ci-dessous si vous êtes sans Internet.`;
          setStatus('hostStatus', errTxt, 'err');
          const hs = document.getElementById('hubPartyStatus');
          if (hs) { hs.textContent = errTxt; hs.className = 'hub-status-msg err'; }
        }
      );
    });
  },

  async onHostSignal(msg) {
    if (!msg || !msg.type) return;
    if (msg.type === 'JOIN' && msg.cid) {
      const clientVer = String(msg.ver || '').trim();
      if (!clientVer || clientVer !== GAME_VERSION) {
        const cLabel = clientVer || 'ancienne version';
        sigPost(`cs2d2_rm_${this.roomCode}_${msg.cid}`, {
          type: 'VERSION_MISMATCH',
          hostVer: GAME_VERSION,
          clientVer: cLabel
        }).catch(() => {});
        const pName = (msg.name || 'Un joueur').slice(0, 16);
        const warnMsg = `⚠️ ${pName} bloqué : version différente (${cLabel} ≠ ${GAME_VERSION}).`;
        showGlobalNetToast(warnMsg, 'err');
        const hs = document.getElementById('hubPartyStatus');
        if (hs) { hs.textContent = warnMsg; hs.className = 'hub-status-msg err'; }
        return;
      }
      if (this.getHumanCount() >= MAX_HUMAN_PLAYERS) {
        sigPost(`cs2d2_rm_${this.roomCode}_${msg.cid}`, { type: 'FULL' }).catch(() => {});
        return;
      }
      if (this.peers.has(msg.cid)) return;
      const peer = this.createHostPeer(msg.cid, (msg.name || 'Joueur').slice(0, 16), msg.team || 'AUTO', true);
      try {
        const offer = await peer.pc.createOffer();
        await peer.pc.setLocalDescription(offer);
        await waitIceGather(peer.pc, 900);
        const sdpCode = await encodeSDP(peer.pc.localDescription);
        await sigPost(`cs2d2_rm_${this.roomCode}_${msg.cid}`, { type: 'OFFER', sdp: sdpCode, ver: GAME_VERSION });
      } catch (err) {
        this.peers.delete(msg.cid);
      }
    } else if (msg.type === 'ANSWER' && msg.cid && msg.sdp) {
      const peer = this.peers.get(msg.cid);
      if (!peer || !peer.pc || peer.transport === 'RELAY') return;
      try {
        const ans = await decodeSDP(msg.sdp);
        await peer.pc.setRemoteDescription(ans);
        peer.remoteDescSet = true;
        if (Array.isArray(peer.pendingCands) && peer.pendingCands.length) {
          const list = peer.pendingCands.splice(0);
          for (const c of list) {
            try { await peer.pc.addIceCandidate(new RTCIceCandidate(c)); } catch (_) {}
          }
        }
      } catch (_) {}
    } else if (msg.type === 'CAND' && msg.cid && msg.c) {
      const peer = this.peers.get(msg.cid);
      if (!peer || !peer.pc || peer.transport === 'RELAY') return;
      if (peer.remoteDescSet) {
        try { await peer.pc.addIceCandidate(new RTCIceCandidate(msg.c)); } catch (_) {}
      } else {
        if (!peer.pendingCands) peer.pendingCands = [];
        peer.pendingCands.push(msg.c);
      }
    } else if (msg.type === 'RELAY_REQ' && msg.cid) {
      const clientVer = String(msg.ver || '').trim();
      if (!clientVer || clientVer !== GAME_VERSION) {
        sigPost(`cs2d2_rm_${this.roomCode}_${msg.cid}`, {
          type: 'VERSION_MISMATCH',
          hostVer: GAME_VERSION,
          clientVer: clientVer || 'ancienne version'
        }).catch(() => {});
        return;
      }
      let peer = this.peers.get(msg.cid);
      if (!peer && this.getHumanCount() >= MAX_HUMAN_PLAYERS) {
        sigPost(`cs2d2_rm_${this.roomCode}_${msg.cid}`, { type: 'FULL' }).catch(() => {});
        return;
      }
      const rb = getRelayCloudBase(this.roomCode);
      if (!rb) return;
      if (!peer) {
        peer = {
          cid: msg.cid,
          name: (msg.name || 'Joueur').slice(0, 16),
          teamPref: msg.team || 'AUTO',
          assignedTeam: 'CT',
          playerId: null,
          ready: false,
          pc: null,
          dcState: null,
          dcEvents: null,
          connected: false,
          leftNotified: false,
          rttMs: 45,
          pendingCands: [],
          remoteDescSet: false,
          transport: 'RELAY',
          lastSeenAt: Date.now(),
          _lastRelaySeq: 0
        };
        this.peers.set(msg.cid, peer);
      } else {
        if (msg.name) peer.name = String(msg.name).slice(0, 16);
        if (msg.team) peer.teamPref = msg.team;
        try { if (peer.pc) { peer.pc.onconnectionstatechange = null; peer.pc.oniceconnectionstatechange = null; } } catch (_) {}
        try { if (peer.dcEvents) { peer.dcEvents.onopen = null; peer.dcEvents.onclose = null; peer.dcEvents.close(); } } catch (_) {}
        try { if (peer.dcState) { peer.dcState.onclose = null; peer.dcState.close(); } } catch (_) {}
        try { if (peer.pc) peer.pc.close(); } catch (_) {}
        peer.pc = null; peer.dcState = null; peer.dcEvents = null;
      }
      const wasConnected = !!peer.connected;
      peer.transport = 'RELAY';
      peer.dcEvents = makeRelayEventSender(rb + '/h2c/' + encodeURIComponent(msg.cid) + '.json');
      peer.connected = true;
      peer.leftNotified = false;
      peer.lastSeenAt = Date.now();
      peer._lastRelaySeq = 0;
      this._ensureHostRelay();
      this._ensureKeepalive();
      this.connected = true;
      netBadgeEl().style.display = 'block';
      netBadgeEl().style.color = '#8ff0a4';
      this.updateHostNetBadge();
      renderHostLobby();
      this.broadcastLobbyState();
      if (!wasConnected) {
        setStatus('hostStatus', `${peer.name} a rejoint le salon via Relais Cloud (${this.getHumanCount()}/${MAX_HUMAN_PLAYERS}) ! Cliquez sur « Lancer le Match » quand tout le monde est prêt.`, 'ok');
        showGlobalNetToast(`☁️ ${peer.name} a rejoint le salon (Relais Cloud) !`, 'ok');
      }
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
      sigPost(`cs2d2_rm_${this.roomCode}_${msg.cid}`, { type: 'RELAY_OK', cid: msg.cid, ver: GAME_VERSION }).catch(() => {});
    }
  },

  hostReopenSignaling() {
    if (this.role !== 'HOST' || !this.roomCode || this.roomES) return;
    const topic = `cs2d2_rm_${this.roomCode}`;
    this.roomES = sigSubscribe(
      topic,
      (msg) => this.onHostSignal(msg),
      () => {
        const visTxt = this.isPublic ? ' 🌐 Public' : ' 🔒 Privé';
        setStatus('hostStatus', `Retour au salon #${this.roomCode}${visTxt} — tous tes potes sont toujours connectés !`, 'ok');
      },
      () => {}
    );
  },

  handlePeerDisconnected(peer, reason = 'left') {
    if (!peer || peer.leftNotified) return;
    peer.leftNotified = true;
    const wasConnected = !!peer.connected;
    peer.connected = false;
    const pName = (peer.name || 'Joueur').slice(0, 16);
    const cid = peer.cid;
    if (this.hooks.onPeerRemoved) this.hooks.onPeerRemoved(peer);
    this.peers.delete(cid);
    try { if (peer.pc) { peer.pc.onconnectionstatechange = null; peer.pc.oniceconnectionstatechange = null; } } catch (_) {}
    try { if (peer.dcEvents) { peer.dcEvents.onopen = null; peer.dcEvents.onclose = null; peer.dcEvents.close(); } } catch (_) {}
    try { if (peer.dcState) { peer.dcState.onclose = null; peer.dcState.close(); } } catch (_) {}
    try { if (peer.pc) peer.pc.close(); } catch (_) {}

    if (wasConnected) {
      const msg = reason === 'kicked' ? `👢 ${pName} a été expulsé du salon.` : `🚪 ${pName} a quitté la partie !`;
      this.broadcastEvent({ type: 'PEER_LEFT', cid, name: pName, reason });
      if (window.FG_BRIDGE && window.FG_BRIDGE.onPeerLeft) window.FG_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.TT_BRIDGE && window.TT_BRIDGE.onPeerLeft) window.TT_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.BP_BRIDGE && window.BP_BRIDGE.onPeerLeft) window.BP_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.RB_BRIDGE && window.RB_BRIDGE.onPeerLeft) window.RB_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.GM_BRIDGE && window.GM_BRIDGE.onPeerLeft) window.GM_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.PC_BRIDGE && window.PC_BRIDGE.onPeerLeft) window.PC_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.KR_BRIDGE && window.KR_BRIDGE.onPeerLeft) window.KR_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.onPeerLeft(cid, pName, reason, msg);
      showGlobalNetToast(msg, 'warn');
      try { appendLobbyChat('Système', msg); } catch (_) {}
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = msg; hs.className = 'hub-status-msg'; }
      setStatus('hostStatus', msg);
      if (this.hooks.onSystemMessage) this.hooks.onSystemMessage(msg, peer);
    }
    renderHostLobby();
    this.broadcastLobbyState();
    this.updateHostNetBadge();
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
  },

  hostKickPeer(cid) {
    const peer = this.peers.get(cid);
    if (!peer) return;
    this.sendEventTo(cid, { type: 'KICKED' });
    setTimeout(() => this.handlePeerDisconnected(peer, 'kicked'), 120);
  },

  sendLobbyChat(text) {
    const clean = (text || '').trim().slice(0, 90);
    if (!clean) return;
    const sender = (BILIBA_ME.name || 'Joueur').slice(0, 16);
    appendLobbyChat(sender, clean);
    if (this.role === 'HOST') {
      this.broadcastEvent({ type: 'LOBBY_CHAT', sender, text: clean });
    } else if (this.role === 'CLIENT') {
      this.sendEvent({ type: 'LOBBY_CHAT', sender, text: clean });
    }
  },

  createHostPeer(cid, name, teamPref, withStun) {
    const pc = this.makePC(withStun);
    const dcState = pc.createDataChannel('cs_state', { ordered: false, maxRetransmits: 0 });
    const dcEvents = pc.createDataChannel('cs_events', { ordered: true });
    const peer = {
      cid, name, teamPref, assignedTeam: 'CT', playerId: null, ready: false,
      pc, dcState, dcEvents, connected: false, leftNotified: false, rttMs: 2,
      transport: 'P2P', pendingCands: [], remoteDescSet: false, lastSeenAt: Date.now()
    };
    this.peers.set(cid, peer);

    pc.addEventListener('icecandidate', (e) => {
      if (e.candidate && this.role === 'HOST' && this.roomCode && peer.transport === 'P2P' && !peer.connected) {
        sigPost(`cs2d2_rm_${this.roomCode}_${cid}`, { type: 'CAND', c: e.candidate.toJSON() }).catch(() => {});
      }
    });

    dcState.onmessage = (m) => this.onHostStateMsg(peer, m.data);
    dcEvents.onmessage = (m) => this.onHostEventMsg(peer, m.data);
    dcEvents.onopen = () => {
      if (peer.transport === 'RELAY') return;
      peer.connected = true;
      peer.lastSeenAt = Date.now();
      this.connected = true;
      this._ensureKeepalive();
      netBadgeEl().style.display = 'block';
      netBadgeEl().style.color = '#8ff0a4';
      this.updateHostNetBadge();
      renderHostLobby();
      this.broadcastLobbyState();
      setStatus('hostStatus', `${peer.name} a rejoint le salon (${this.getHumanCount()}/${MAX_HUMAN_PLAYERS}) ! Cliquez sur « Lancer le Match » quand tout le monde est prêt.`, 'ok');
      showGlobalNetToast(`✅ ${peer.name} a rejoint le salon !`, 'ok');
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
    };
    dcEvents.onclose = () => {
      if (peer.connected && peer.transport === 'P2P') this.handlePeerDisconnected(peer, 'left');
    };
    pc.onconnectionstatechange = () => {
      if (peer.connected && peer.transport === 'P2P' && (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed')) {
        this.handlePeerDisconnected(peer, 'left');
      }
    };
    return peer;
  },

  updateHostNetBadge() {
    const cnt = this.getHumanCount();
    let maxRtt = 1;
    let anyRelay = false;
    for (const p of this.peers.values()) {
      if (p.connected) {
        if (p.rttMs > maxRtt) maxRtt = p.rttMs;
        if (p.transport === 'RELAY') anyRelay = true;
      }
    }
    netBadgeEl().textContent = `${anyRelay ? '☁️ ' : ''}P2P HÔTE (${cnt}/${MAX_HUMAN_PLAYERS}) • ${maxRtt} ms`;
  },

  broadcastLobbyState() {
    if (this.role !== 'HOST') return;
    // Le jeu en cours (CS:Source) peut ajouter ses réglages (carte, mode…) et ses équipes.
    const extra = (this.hooks.lobbyState && this.hooks.lobbyState()) || {};
    this.broadcastEvent(Object.assign({
      type: 'LOBBY_UPDATE',
      ver: GAME_VERSION,
      roomName: this.roomName || 'Salon BilIbA CS:S',
      locked: !this.isPublic,
      isPublic: !!this.isPublic
    }, extra.fields || {}, { players: extra.players || this.defaultLobbyPlayers() }));
    if (this.isPublic) this.publishPublicRoom();
  },

  defaultLobbyPlayers() {
    const acc = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.getActive) ? ACCOUNTS.getActive() : null;
    const out = [{ cid: 'HOST', name: (BILIBA_ME.name || 'Hôte').slice(0, 16), team: 'CT', isHost: true, elo: acc ? acc.elo : null, ready: true }];
    for (const p of this.peers.values()) {
      if (!p.connected) continue;
      out.push({ cid: p.cid, name: p.name || 'Joueur', team: p.teamPref || 'AUTO', isHost: false, elo: (p.profile && p.profile.elo) || null, ready: !!p.ready });
    }
    return out;
  },

  syncMyProfile() {
    if (typeof ACCOUNTS === 'undefined') return;
    const myPub = ACCOUNTS.getPublicProfile();
    if (this.role === 'CLIENT') {
      this.sendEvent({ type: 'PROFILE_SYNC', profile: myPub });
    } else if (this.role === 'HOST') {
      if (myPub && !myPub.isGuest) this.broadcastEvent({ type: 'PROFILE_SYNC', profile: myPub });
      for (const peer of this.peers.values()) {
        if (peer.connected && peer.profile && !peer.profile.isGuest) {
          this.broadcastEvent({ type: 'PROFILE_SYNC', profile: peer.profile }, peer.cid);
        }
      }
    }
  },

  // --- HOST: OFFLINE MANUAL FALLBACK (2 players, 0 internet) ---
  async hostCreateOfflineOffer() {
    this.reset();
    this.role = 'HOST';
    const cid = 'offline_p2';
    this.offlinePeerCid = cid;
    const peer = this.createHostPeer(cid, 'Pote', 'AUTO', false);
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    await waitIceGather(peer.pc, 2000);
    return encodeSDP(peer.pc.localDescription);
  },

  async hostAcceptOfflineAnswer(code) {
    const peer = this.peers.get(this.offlinePeerCid);
    if (!peer) throw new Error('Générez d\'abord l\'offre hors-ligne.');
    const ans = await decodeSDP(code);
    await peer.pc.setRemoteDescription(ans);
  },

  _onClientConnected(isRelay = false) {
    if (this._relayFallbackTimer) { clearTimeout(this._relayFallbackTimer); this._relayFallbackTimer = null; }
    if (this._relaySafetyTimer) { clearTimeout(this._relaySafetyTimer); this._relaySafetyTimer = null; }
    this.connected = true;
    this.transport = isRelay ? 'RELAY' : 'P2P';
    this._hostLeftNotified = false;
    this.lastHostSeenAt = Date.now();
    if (this.roomCode && this.clientCid) sigClear(`cs2d2_rm_${this.roomCode}_${this.clientCid}`);
    if (this.roomES) { try { this.roomES.close(); } catch (_) {} this.roomES = null; }
    netBadgeEl().style.display = 'block';
    netBadgeEl().style.color = '#8ff0a4';
    netBadgeEl().textContent = isRelay ? '☁️ RELAIS CLIENT • Connecté' : 'P2P CLIENT • Connecté';
    setStatus('joinStatus', `Connecté au salon${isRelay ? ' (Relais Cloud)' : ''} ! En attente que l'hôte lance le match...`, 'ok');
    const hs = document.getElementById('hubPartyStatus');
    if (hs) {
      hs.textContent = `✅ Connecté au salon #${this.roomCode}${isRelay ? ' (Relais Cloud)' : ''} !`;
      hs.className = 'hub-status-msg ok';
    }
    this._ensureKeepalive();
    this.sendEvent({ type: 'HELLO', ver: GAME_VERSION, name: BILIBA_ME.name || 'Invité', team: BILIBA_ME.teamPref || 'AUTO', profile: ACCOUNTS.getPublicProfile() });
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
  },

  triggerRelayFallback() {
    if (this._relayTriggered || this.connected || this.role !== 'CLIENT' || !this.roomCode) return;
    this._relayTriggered = true;
    if (this._relayFallbackTimer) { clearTimeout(this._relayFallbackTimer); this._relayFallbackTimer = null; }
    try {
      if (this.dcEvents) { this.dcEvents.onopen = null; this.dcEvents.onclose = null; this.dcEvents.close(); }
    } catch (_) {}
    try { if (this.dcState) { this.dcState.onclose = null; this.dcState.close(); } } catch (_) {}
    try {
      if (this.pc) {
        this.pc.ondatachannel = null;
        this.pc.onconnectionstatechange = null;
        this.pc.oniceconnectionstatechange = null;
        this.pc.close();
      }
    } catch (_) {}
    this.pc = null; this.dcState = null; this.dcEvents = null;

    const code = this.roomCode;
    const rb = getRelayCloudBase(code);
    if (!rb) {
      const errTxt = `Connexion directe impossible entre vos deux réseaux (aucun Relais Cloud configuré).`;
      this.reset();
      setStatus('joinStatus', errTxt, 'err');
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = errTxt; hs.className = 'hub-status-msg err'; }
      return;
    }

    const msgTxt = `☁️ P2P direct bloqué par le réseau — passage en Relais Cloud…`;
    setStatus('joinStatus', msgTxt);
    const hs = document.getElementById('hubPartyStatus');
    if (hs) { hs.textContent = msgTxt; hs.className = 'hub-status-msg'; }

    const hostTopic = `cs2d2_rm_${code}`;
    sigPost(hostTopic, {
      type: 'RELAY_REQ',
      cid: this.clientCid,
      name: (BILIBA_ME.name || 'Invité').slice(0, 16),
      team: BILIBA_ME.teamPref || 'AUTO',
      ver: GAME_VERSION
    }).catch(() => {});

    this._relaySafetyTimer = setTimeout(() => {
      if (!this.connected && this.role === 'CLIENT') {
        const failMsg = `❌ Impossible de se connecter au salon #${code} (vérifie le code et réessaie).`;
        this.reset();
        setStatus('joinStatus', failMsg, 'err');
        const hs2 = document.getElementById('hubPartyStatus');
        if (hs2) { hs2.textContent = failMsg; hs2.className = 'hub-status-msg err'; }
      }
    }, 7000);
  },

  // --- CLIENT: JOIN BY 4-DIGIT SHORT CODE (+ OPTIONAL PRIVATE PASSWORD) ---
  joinShortRoom(rawCode, rawPass = '') {
    const code = (rawCode || '').trim().replace(/[^0-9A-Za-z]/g, '');
    if (code.length < 3) {
      setStatus('joinStatus', 'Entrez un code de salle valide (4 chiffres).', 'err');
      return;
    }
    this.reset();
    this.role = 'CLIENT';
    this.transport = 'P2P';
    this.roomCode = code;
    this.clientReady = false;
    this.clientCid = 'c' + Math.random().toString(36).slice(2, 8);
    const hostTopic = `cs2d2_rm_${code}`;
    const myTopic = `${hostTopic}_${this.clientCid}`;
    const setJoinMsg = (txt, kind = '') => {
      setStatus('joinStatus', txt, kind);
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = txt; hs.className = kind ? ('hub-status-msg ' + kind) : 'hub-status-msg'; }
    };
    setJoinMsg(`Recherche du salon #${code}...`);
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
    netWarnOtherTabs();

    let answered = false;
    const timeout = setTimeout(() => {
      if (!this.connected && !answered && this.role === 'CLIENT') {
        this.reset();
        const wasListed = typeof ACCOUNTS !== 'undefined' && ACCOUNTS.publicRooms && ACCOUNTS.publicRooms[code];
        if (wasListed) {
          // Salon public fantôme : l'hôte ne répond plus → on le retire de la liste pour tout le monde.
          this.forgetPublicRoom(code);
          setJoinMsg(`Le salon #${code} ne répond plus (l'hôte est parti) : il a été retiré de la liste. Crée ton propre salon !`, 'err');
        } else {
          setJoinMsg(`Aucune réponse du salon #${code}. Vérifiez le code ou que votre ami a bien ouvert le salon.`, 'err');
        }
      }
    }, 10000);

    sigClear(myTopic).catch(() => {}).finally(() => {
      if (this.role !== 'CLIENT' || this.roomCode !== code) return;
      this.roomES = sigSubscribe(
        myTopic,
        async (msg) => {
          if (msg.type === 'WRONG_PASS') {
            clearTimeout(timeout);
            this.reset();
            setJoinMsg('🔒 Mot de passe incorrect pour ce salon privé !', 'err');
            return;
          }
          if (msg.type === 'VERSION_MISMATCH') {
            clearTimeout(timeout);
            this.reset();
            this.showVersionMismatchError(msg.hostVer, "l'hôte du salon");
            return;
          }
          if (msg.type === 'FULL') {
            clearTimeout(timeout);
            this.reset();
            setJoinMsg(`Le salon est plein (${MAX_HUMAN_PLAYERS}/${MAX_HUMAN_PLAYERS} joueurs max) !`, 'err');
            return;
          }
          if (msg.type === 'OFFER' && msg.sdp && !answered && !this._relayTriggered) {
            const hostVer = String(msg.ver || '').trim();
            if (!hostVer || hostVer !== GAME_VERSION) {
              answered = true;
              clearTimeout(timeout);
              this.reset();
              this.showVersionMismatchError(hostVer || 'une ancienne version', "l'hôte du salon");
              return;
            }
            answered = true;
            clearTimeout(timeout);
            setJoinMsg(`Salon #${code} trouvé ! Établissement de la connexion...`);
            this._relayFallbackTimer = setTimeout(() => this.triggerRelayFallback(), 5000);
            try {
              const ansCode = await this.clientSetupFromOffer(msg.sdp, true, hostTopic);
              await sigPost(hostTopic, { type: 'ANSWER', cid: this.clientCid, sdp: ansCode });
            } catch (err) {
              this.triggerRelayFallback();
            }
          } else if (msg.type === 'CAND' && msg.c && !this._relayTriggered) {
            if (this.pc && this.remoteDescSet) {
              try { await this.pc.addIceCandidate(new RTCIceCandidate(msg.c)); } catch (_) {}
            } else {
              this.pendingCands.push(msg.c);
            }
          } else if (msg.type === 'RELAY_OK' && !this.connected) {
            clearTimeout(timeout);
            const rb = getRelayCloudBase(code);
            if (!rb) return;
            const eCid = encodeURIComponent(this.clientCid);
            this.dcEvents = makeRelayEventSender(`${rb}/c2h/${eCid}.json`);
            this.dcState = makeRelayStateSender(`${rb}/st_c/${eCid}.json`, 65);
            this._clientRelayEventsES = relaySubscribeEvents(`${rb}/h2c/${eCid}.json`, (raw) => {
              this.lastHostSeenAt = Date.now();
              this.onClientEventMsg(raw);
            });
            this._clientRelayStateES = relaySubscribeState(`${rb}/st_h.json`, (raw) => {
              this.lastHostSeenAt = Date.now();
              this.onClientStateMsg(raw);
            });
            this._onClientConnected(true);
          }
        },
        () => {
          // Subscription open -> send JOIN request (+ version check) to host!
          sigPost(hostTopic, {
            type: 'JOIN',
            cid: this.clientCid,
            name: (BILIBA_ME.name || 'Invité').slice(0, 16),
            team: BILIBA_ME.teamPref || 'AUTO',
            pass: (rawPass || '').trim(),
            ver: GAME_VERSION
          }).catch(() => {
            clearTimeout(timeout);
            this.reset();
            setJoinMsg('Impossible de joindre le relais BilIbA (vérifiez votre connexion Internet).', 'err');
          });
        },
        () => {
          if (!this.connected) {
            setJoinMsg('Connexion au relais BilIbA interrompue — vérifiez votre connexion Internet.', 'err');
          }
        }
      );
    });
  },

  async clientSetupFromOffer(code, withStun, hostTopic = '') {
    this.remoteDescSet = false;
    this.pc = this.makePC(withStun);
    if (hostTopic) {
      this.pc.addEventListener('icecandidate', (e) => {
        if (e.candidate && this.role === 'CLIENT' && this.transport === 'P2P' && !this.connected && !this._relayTriggered) {
          sigPost(hostTopic, { type: 'CAND', cid: this.clientCid, c: e.candidate.toJSON() }).catch(() => {});
        }
      });
    }
    this.pc.ondatachannel = (ev) => {
      const ch = ev.channel;
      if (ch.label === 'cs_state') {
        this.dcState = ch;
        ch.onmessage = (m) => this.onClientStateMsg(m.data);
      } else if (ch.label === 'cs_events') {
        this.dcEvents = ch;
        ch.onopen = () => {
          if (this._relayTriggered || this.transport === 'RELAY') return;
          this._onClientConnected(false);
        };
        ch.onclose = () => {
          if (this.connected && this.transport === 'P2P' && !this._hostLeftNotified) this.handleHostDisconnected();
        };
        ch.onmessage = (m) => this.onClientEventMsg(m.data);
      }
    };
    this.pc.oniceconnectionstatechange = () => {
      if (!this.pc || this.transport === 'RELAY') return;
      if (this.pc.iceConnectionState === 'failed' && !this.connected && !this._relayTriggered && this.role === 'CLIENT') {
        this.triggerRelayFallback();
      }
    };
    this.pc.onconnectionstatechange = () => {
      if (!this.pc || this.transport === 'RELAY') return;
      const st = this.pc.connectionState;
      if (st === 'failed' && !this.connected && !this._relayTriggered && this.role === 'CLIENT') {
        this.triggerRelayFallback();
      } else if (this.connected && (st === 'disconnected' || st === 'failed' || st === 'closed')) {
        if (!this._hostLeftNotified) this.handleHostDisconnected();
      }
    };
    const offer = await decodeSDP(code);
    await this.pc.setRemoteDescription(offer);
    this.remoteDescSet = true;
    if (this.pendingCands.length) {
      const list = this.pendingCands.splice(0);
      for (const c of list) {
        try { await this.pc.addIceCandidate(new RTCIceCandidate(c)); } catch (_) {}
      }
    }
    const ans = await this.pc.createAnswer();
    await this.pc.setLocalDescription(ans);
    await waitIceGather(this.pc, withStun ? 900 : 2000);
    return encodeSDP(this.pc.localDescription);
  },

  handleHostDisconnected(hostName = '') {
    if (this._hostLeftNotified) return;
    this._hostLeftNotified = true;
    const hObj = (this.clientLobbyPlayers || []).find(p => p.isHost);
    const hName = hostName || (hObj && hObj.name) || 'Hôte';
    this.notifyLeaveEverywhere(hName, 'host_left');
    netBadgeEl().textContent = 'P2P DÉCONNECTÉ';
    netBadgeEl().style.color = '#ff8080';
    this.reset();
    setStatus('joinStatus', `L'hôte (${hName}) a fermé le salon ou perdu la connexion.`, 'err');
    const jlw = document.getElementById('joinLobbyWrap');
    if (jlw) jlw.style.display = 'none';
  },

  // --- HOST MESSAGE HANDLERS ---
  onHostStateMsg(peer, raw) {
    this.stats['stateIn']++;
    let d; try { d = JSON.parse(raw); } catch (_) { return; }
    if (d && d._fg) {
      if (window.FG_BRIDGE && window.FG_BRIDGE.onHostInput) window.FG_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._tt) {
      if (window.TT_BRIDGE && window.TT_BRIDGE.onHostInput) window.TT_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._bp) {
      if (window.BP_BRIDGE && window.BP_BRIDGE.onHostInput) window.BP_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._rb) {
      if (window.RB_BRIDGE && window.RB_BRIDGE.onHostInput) window.RB_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._gm) {
      if (window.GM_BRIDGE && window.GM_BRIDGE.onHostInput) window.GM_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._pc) {
      if (window.PC_BRIDGE && window.PC_BRIDGE.onHostInput) window.PC_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._kr) {
      if (window.KR_BRIDGE && window.KR_BRIDGE.onHostInput) window.KR_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._bg) { // jeux plugins games/<id>/
      if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.onHostInput(peer.cid, d);
      return;
    }
    // Le reste appartient au jeu en cours (CS:Source) : crochet.
    if (this.hooks.onHostState) this.hooks.onHostState(peer, d);
  },

  onHostEventMsg(peer, raw) {
    this.stats['eventIn']++;
    let ev; try { ev = JSON.parse(raw); } catch (_) { return; }
    if (ev.type === 'LEAVE') {
      if (ev.name) peer.name = String(ev.name).slice(0, 16);
      this.handlePeerDisconnected(peer, 'left');
      return;
    }
    if (ev.type === 'FG_EVENT') {
      if (window.FG_BRIDGE && window.FG_BRIDGE.onHostEvent) window.FG_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'TT_EVENT') {
      if (window.TT_BRIDGE && window.TT_BRIDGE.onHostEvent) window.TT_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'BP_EVENT') {
      if (window.BP_BRIDGE && window.BP_BRIDGE.onHostEvent) window.BP_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'RB_EVENT') {
      if (window.RB_BRIDGE && window.RB_BRIDGE.onHostEvent) window.RB_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'GM_EVENT') {
      if (window.GM_BRIDGE && window.GM_BRIDGE.onHostEvent) window.GM_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'PC_EVENT') {
      if (window.PC_BRIDGE && window.PC_BRIDGE.onHostEvent) window.PC_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'KR_EVENT') {
      if (window.KR_BRIDGE && window.KR_BRIDGE.onHostEvent) window.KR_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'BG_EVENT') {
      if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'HELLO') {
      const clientVer = String(ev.ver || '').trim();
      if (!clientVer || clientVer !== GAME_VERSION) {
        const cLabel = clientVer || 'ancienne version';
        const pName = (ev.name || 'Un joueur').slice(0, 16);
        this.sendToPeerEvent(peer.cid, { type: 'VERSION_MISMATCH', hostVer: GAME_VERSION, clientVer: cLabel });
        const warnMsg = `⚠️ ${pName} bloqué : version différente (${cLabel} ≠ ${GAME_VERSION}).`;
        showGlobalNetToast(warnMsg, 'err');
        const hs = document.getElementById('hubPartyStatus');
        if (hs) { hs.textContent = warnMsg; hs.className = 'hub-status-msg err'; }
        peer.leftNotified = true;
        peer.connected = false;
        setTimeout(() => {
          try { if (peer.dcEvents) peer.dcEvents.close(); } catch (_) {}
          try { if (peer.dcState) peer.dcState.close(); } catch (_) {}
          try { if (peer.pc) peer.pc.close(); } catch (_) {}
          this.peers.delete(peer.cid);
          renderHostLobby();
          this.updateHostNetBadge();
          if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
        }, 150);
        return;
      }
      peer.name = (ev.name || 'Joueur').slice(0, 16);
      peer.teamPref = ev.team || 'AUTO';
      if (ev.profile) {
        peer.profile = ev.profile;
        ACCOUNTS.upsertLeaderboard(ev.profile, 'P2P');
        const banInfo = ACCOUNTS.upsertRemoteAccount(ev.profile, peer.cid);
        if (banInfo && banInfo.banned) {
          this.sendToPeerEvent(peer.cid, { type: 'ADMIN_ACTION', action: 'BAN', targetKey: ev.profile.key, reason: banInfo.banReason || 'Compte banni', by: banInfo.bannedBy || 'Admin', fromRole: 'admin', fromId: 1 });
          setTimeout(() => { try { peer.dc && peer.dc.close(); peer.pc && peer.pc.close(); } catch (_) {} }, 250);
          return;
        }
      }
      renderHostLobby();
      this.broadcastLobbyState();
      this.syncMyProfile();
      if (ACCOUNTS.isSessionAdmin()) {
        this.sendToPeerEvent(peer.cid, { type: 'ADMIN_ACTION', action: 'POLICY_SYNC', policy: ACCOUNTS.getPolicy(), fromRole: 'admin', fromId: 1 });
      }
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
      // If match already started, hot-restart round or auto-start if offline 2P
      if (this.hooks.onPeerHello) this.hooks.onPeerHello(peer);
      return;
    }
    if (ev.type === 'PROFILE_SYNC' && ev.profile) {
      peer.profile = ev.profile;
      ACCOUNTS.upsertLeaderboard(ev.profile, 'P2P');
      const banInfo = ACCOUNTS.upsertRemoteAccount(ev.profile, peer.cid);
      if (banInfo && banInfo.banned) {
        this.sendToPeerEvent(peer.cid, { type: 'ADMIN_ACTION', action: 'BAN', targetKey: ev.profile.key, reason: banInfo.banReason || 'Compte banni', by: banInfo.bannedBy || 'Admin', fromRole: 'admin', fromId: 1 });
        setTimeout(() => { try { peer.dc && peer.dc.close(); peer.pc && peer.pc.close(); } catch (_) {} }, 250);
        return;
      }
      this.broadcastEvent({ type: 'PROFILE_SYNC', profile: ev.profile }, peer.cid);
      renderHostLobby();
      this.broadcastLobbyState();
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
      return;
    }
    if (ev.type === 'ADMIN_ACTION') {
      const senderIsAdmin = !!(peer.profile && (peer.profile.id === 1 || peer.profile.role === 'admin'));
      if (senderIsAdmin) {
        ACCOUNTS.applyRemoteAdminAction(ev, true);
        this.broadcastEvent(ev, peer.cid);
      }
      return;
    }
    if (ev.type === 'READY') {
      peer.ready = !!ev.ready;
      renderHostLobby();
      this.broadcastLobbyState();
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
      return;
    }
    if (ev.type === 'SET_TEAM' && (ev.team === 'CT' || ev.team === 'T' || ev.team === 'AUTO')) {
      peer.teamPref = ev.team;
      renderHostLobby();
      this.broadcastLobbyState();
      return;
    }
    if (ev.type === 'LOBBY_CHAT' && ev.text) {
      const txt = String(ev.text).slice(0, 90);
      appendLobbyChat(peer.name, txt);
      this.broadcastEvent({ type: 'LOBBY_CHAT', sender: peer.name, text: txt }, peer.cid);
      return;
    }
    if (ev.type === 'PONG') {
      peer.rttMs = Math.max(1, Math.round(performance.now() - ev.t));
      if (this.hooks.onPeerPing) this.hooks.onPeerPing(peer);
      this.updateHostNetBadge();
      if (window.ARCADE_HUB && window.ACTIVE_GAME === 'hub') window.ARCADE_HUB.refreshPartyUI();
      return;
    }
    // Le reste appartient au jeu en cours (CS:Source) : crochet.
    if (this.hooks.onHostEvent) this.hooks.onHostEvent(peer, ev);
  },

  // --- CLIENT MESSAGE HANDLERS ---
  onClientEventMsg(raw) {
    this.stats['eventIn']++;
    let ev; try { ev = JSON.parse(raw); } catch (_) { return; }
    if (ev.type === 'PEER_LEFT') {
      this.notifyLeaveEverywhere(ev.name || 'Joueur', ev.reason || 'left');
      return;
    }
    if (ev.type === 'HOST_LEFT') {
      this.handleHostDisconnected(ev.name || '');
      return;
    }
    if (ev.type === 'HUB_LAUNCH') {
      if (window.ARCADE_HUB && window.ARCADE_HUB.onHostLaunchedGame) window.ARCADE_HUB.onHostLaunchedGame(ev);
      return;
    }
    if (ev.type === 'HUB_RETURN') {
      if (window.ARCADE_HUB && window.ARCADE_HUB.onHostReturnedHub) window.ARCADE_HUB.onHostReturnedHub();
      return;
    }
    if (ev.type === 'FG_EVENT') {
      if (window.FG_BRIDGE && window.FG_BRIDGE.onClientEvent) window.FG_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'TT_EVENT') {
      if (window.TT_BRIDGE && window.TT_BRIDGE.onClientEvent) window.TT_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'BP_EVENT') {
      if (window.BP_BRIDGE && window.BP_BRIDGE.onClientEvent) window.BP_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'RB_EVENT') {
      if (window.RB_BRIDGE && window.RB_BRIDGE.onClientEvent) window.RB_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'GM_EVENT') {
      if (window.GM_BRIDGE && window.GM_BRIDGE.onClientEvent) window.GM_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'PC_EVENT') {
      if (window.PC_BRIDGE && window.PC_BRIDGE.onClientEvent) window.PC_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'KR_EVENT') {
      if (window.KR_BRIDGE && window.KR_BRIDGE.onClientEvent) window.KR_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'BG_EVENT') {
      if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.onClientEvent(ev);
      return;
    }
    if (ev.type === 'PING') {
      this.lastHostSeenAt = Date.now();
      this.sendEvent({ type: 'PONG', t: ev.t });
      if (ev.rtt) {
        this.rttMs = ev.rtt;
        netBadgeEl().textContent = `${this.transport === 'RELAY' ? '☁️ RELAIS CLIENT' : 'P2P CLIENT'} • ${ev.rtt} ms`;
      }
      return;
    }
    if (ev.type === 'VERSION_MISMATCH') {
      this._hostLeftNotified = true;
      this.reset();
      const jlw = document.getElementById('joinLobbyWrap');
      if (jlw) jlw.style.display = 'none';
      if (window.ARCADE_HUB && window.ACTIVE_GAME !== 'hub') window.ARCADE_HUB.openHub(false);
      this.showVersionMismatchError(ev.hostVer, "l'hôte du salon");
      return;
    }
    if (ev.type === 'KICKED') {
      this._hostLeftNotified = true;
      showGlobalNetToast('👢 Vous avez été expulsé du salon par l\'hôte.', 'err');
      this.reset();
      const jlw0 = document.getElementById('joinLobbyWrap'); if (jlw0) jlw0.style.display = 'none';
      setStatus('joinStatus', 'Vous avez été expulsé du salon par l\'hôte.', 'err');
      if (window.ARCADE_HUB && window.ACTIVE_GAME !== 'hub') window.ARCADE_HUB.openHub(false);
      return;
    }
    if (ev.type === 'LOBBY_CHAT' && ev.text) {
      appendLobbyChat(ev.sender || 'Joueur', ev.text);
      return;
    }
    if (ev.type === 'LOBBY_UPDATE') {
      const hostVer = String(ev.ver || '').trim();
      if (!hostVer || hostVer !== GAME_VERSION) {
        this._hostLeftNotified = true;
        this.reset();
        const jlw = document.getElementById('joinLobbyWrap');
        if (jlw) jlw.style.display = 'none';
        this.showVersionMismatchError(hostVer || 'une ancienne version', "l'hôte du salon");
        return;
      }
      this.clientLobbyPlayers = Array.isArray(ev.players) ? ev.players : [];
      if (this.hooks.onClientEvent) this.hooks.onClientEvent(ev); // CS:Source : affichage de son salon
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
      return;
    }
    if (ev.type === 'PROFILE_SYNC' && ev.profile) {
      ACCOUNTS.upsertLeaderboard(ev.profile, 'P2P');
      ACCOUNTS.upsertRemoteAccount(ev.profile, ev.profile.key);
      return;
    }
    if (ev.type === 'ADMIN_ACTION') {
      ACCOUNTS.applyRemoteAdminAction(ev, false);
      return;
    }
    // Le reste appartient au jeu en cours (CS:Source) : crochet.
    if (this.hooks.onClientEvent) this.hooks.onClientEvent(ev);
  },

  onClientStateMsg(raw) {
    this.stats['stateIn']++;
    let s; try { s = JSON.parse(raw); } catch (_) { return; }
    if (s && s._fg) {
      if (window.FG_BRIDGE && window.FG_BRIDGE.onClientState) window.FG_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._tt) {
      if (window.TT_BRIDGE && window.TT_BRIDGE.onClientState) window.TT_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._bp) {
      if (window.BP_BRIDGE && window.BP_BRIDGE.onClientState) window.BP_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._rb) {
      if (window.RB_BRIDGE && window.RB_BRIDGE.onClientState) window.RB_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._gm) {
      if (window.GM_BRIDGE && window.GM_BRIDGE.onClientState) window.GM_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._pc) {
      if (window.PC_BRIDGE && window.PC_BRIDGE.onClientState) window.PC_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._kr) {
      if (window.KR_BRIDGE && window.KR_BRIDGE.onClientState) window.KR_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._bg) {
      if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.onClientState(s);
      return;
    }
    if (this.hooks.onClientState) this.hooks.onClientState(s);
  },
};

function setStatus(id, text, cls = '') {
  const el = document.getElementById(id);
  if (el) {
    el.textContent = text;
    el.className = 'p2p-status' + (cls ? ' ' + cls : '');
  }
  if (id === 'hostStatus' || id === 'joinStatus') {
    const hs = document.getElementById('hubPartyStatus');
    if (hs) {
      hs.textContent = text;
      hs.className = 'hub-status-msg' + (cls ? ' ' + cls : '');
    }
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
  }
}
function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
async function copyText(str, statusId) {
  try {
    await navigator.clipboard.writeText(str);
    setStatus(statusId, 'Code copié dans le presse-papiers !', 'ok');
  } catch (_) {
    setStatus(statusId, 'Sélectionnez le code et faites Ctrl+C.', '');
  }
}

function appendLobbyChat(sender, text) {
  ['hostLobbyChatLog', 'joinLobbyChatLog', 'hubPartyChatLog'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const row = document.createElement('div');
    row.style.cssText = 'font-size:11.5px;color:#e4e0d0;padding:1px 0;';
    row.innerHTML = `<strong style="color:#e8c252;">${sender} :</strong> ${text.replace(/</g, '&lt;')}`;
    el.appendChild(row);
    while (el.children.length > 24) el.firstChild.remove();
    el.scrollTop = el.scrollHeight;
  });
}

/* ---------- Crochets (jeu en cours) & compteurs de diagnostic ---------- */
NET.setHooks = function (h) { this.hooks = h || {}; };

window.NET = NET;
window.MAX_HUMAN_PLAYERS = MAX_HUMAN_PLAYERS;
window.PUB_ROOM_SEEN = PUB_ROOM_SEEN;
window.netTabsAnnounce = netTabsAnnounce;
window.setStatus = setStatus;
window.appendLobbyChat = appendLobbyChat;
window.copyText = copyText;
window.downloadTextFile = downloadTextFile;
})();
