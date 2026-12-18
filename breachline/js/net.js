// Networking: lobbies + realtime relay over pluggable transports
//  - 'local'  : BroadcastChannel (other tabs/windows of the same browser, great for testing)
//  - 'hub'    : window.parent.postMessage bridge — your hub relays messages between players
//  - 'ws'     : WebSocket relay (server/server.js) when the page is self-hosted: ?ws=wss://host:port
(function (BL) {
  'use strict';

  function code() {
    const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = ''; for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  }

  class LocalTransport {
    constructor() { this.name = 'local'; this.ok = typeof BroadcastChannel !== 'undefined'; this.bc = null; this.onmessage = null; }
    open(room) {
      this.close();
      if (!this.ok) return;
      this.bc = new BroadcastChannel('breachline:' + room);
      this.bc.onmessage = e => this.onmessage && this.onmessage(e.data);
    }
    send(msg) { if (this.bc) this.bc.postMessage(msg); }
    close() { if (this.bc) { this.bc.close(); this.bc = null; } }
  }

  // Hub bridge protocol (window.parent):
  //  child -> hub : { source:'breachline', type:'join'|'leave'|'send'|'invite'|'ready', room, data }
  //  hub -> child : { source:'breachline-hub', type:'message', data }  (relay of other players' 'send')
  //                 { source:'breachline-hub', type:'join-room', room } (hub asks game to join a lobby code)
  //                 { source:'breachline-hub', type:'profile', name }   (hub sets the player name)
  class HubTransport {
    constructor() {
      this.name = 'hub'; this.onmessage = null; this.room = null;
      this.ok = window.parent && window.parent !== window;
      window.addEventListener('message', e => {
        const m = e.data;
        if (!m || m.source !== 'breachline-hub') return;
        if (m.type === 'message' && this.onmessage) this.onmessage(m.data);
        else if (m.type === 'join-room' && BL.net.onHubJoin) BL.net.onHubJoin(m.room);
        else if (m.type === 'profile' && m.name) { BL.profile.name = String(m.name).slice(0, 20); BL.saveProfile(); BL.ui && BL.ui.refresh && BL.ui.refresh(); }
      });
    }
    post(type, data) { try { window.parent.postMessage({ source: 'breachline', type, room: this.room, data }, '*'); } catch (e) { /* no parent */ } }
    open(room) { this.room = room; this.post('join', { id: BL.profile.id, name: BL.profile.name }); }
    send(msg) { this.post('send', msg); }
    close() { if (this.room) this.post('leave', {}); this.room = null; }
  }

  class WSTransport {
    constructor(url) { this.name = 'ws'; this.url = url; this.ws = null; this.onmessage = null; this.queue = []; this.ok = !!url; }
    open(room) {
      this.close();
      try {
        this.ws = new WebSocket(this.url);
        this.ws.onopen = () => { this.ws.send(JSON.stringify({ type: 'join', room })); this.queue.forEach(m => this.ws.send(m)); this.queue = []; };
        this.ws.onmessage = e => { try { const m = JSON.parse(e.data); if (this.onmessage) this.onmessage(m); } catch (err) { /* bad frame */ } };
        this.ws.onclose = () => { if (BL.net.onDisconnect) BL.net.onDisconnect(); };
      } catch (e) { this.ws = null; }
    }
    send(msg) {
      const s = JSON.stringify(msg);
      if (this.ws && this.ws.readyState === 1) this.ws.send(s); else this.queue.push(s);
    }
    close() { if (this.ws) { try { this.ws.close(); } catch (e) { /* closed */ } this.ws = null; } }
  }

  const params = new URLSearchParams(location.search);
  const net = {
    transports: {
      local: new LocalTransport(),
      hub: new HubTransport(),
      ws: new WSTransport(params.get('ws'))
    },
    t: null, room: null, isHost: false, lobby: null, handlers: {}, peers: {},
    onHubJoin: null, onDisconnect: null,

    preferred() {
      if (this.transports.ws.ok) return 'ws';
      if (this.transports.hub.ok && params.get('hub') !== '0') return 'hub';
      return 'local';
    },

    on(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
    off(type) { delete this.handlers[type]; },
    emit(type, data, from) { (this.handlers[type] || []).forEach(fn => fn(data, from)); },

    connect(room, transportName) {
      this.leave();
      this.t = this.transports[transportName || this.preferred()];
      this.room = room;
      this.t.onmessage = m => {
        if (!m || m.room !== this.room || m.from === BL.profile.id) return;
        if (m.to && m.to !== BL.profile.id) return;
        this.peers[m.from] = Date.now();
        this.emit(m.type, m.data, m.from);
      };
      this.t.open(room);
    },
    send(type, data, to) {
      if (!this.t) return;
      this.t.send({ room: this.room, from: BL.profile.id, to, type, data });
    },
    leave() {
      if (this.t) { this.send('leave', {}); this.t.close(); }
      this.t = null; this.room = null; this.isHost = false; this.lobby = null; this.peers = {};
    },
    active() { return !!this.t; },

    // ------------------------------------------------------------- lobby
    me() { return { id: BL.profile.id, name: BL.profile.name, level: BL.profile.level, rating: BL.profile.rating, ready: false, team: 'T' }; },

    createLobby(opts) {
      const c = code();
      this.connect(c, opts && opts.transport);
      this.isHost = true;
      this.lobby = {
        code: c, host: BL.profile.id, members: [Object.assign(this.me(), { team: 'CT', ready: true })],
        settings: Object.assign({ mode: 'comp', map: 'sandfort', bots: true, botLevel: 2, fillBots: true, infiniteMoney: false, friendlyFire: false }, opts && opts.settings)
      };
      this.bindLobby();
      if (this.t.name === 'hub') this.transports.hub.post('invite', { code: c });
      return this.lobby;
    },

    joinLobby(c, transport) {
      c = String(c || '').trim().toUpperCase();
      if (!c) return;
      this.connect(c, transport);
      this.isHost = false;
      this.lobby = { code: c, host: null, members: [], settings: {} , pending: true };
      this.bindLobby();
      this.send('hello', this.me());
      // retry hello a few times (host might be busy)
      let tries = 0;
      const iv = setInterval(() => {
        if (!this.lobby || !this.lobby.pending || tries++ > 8) { clearInterval(iv); if (this.lobby && this.lobby.pending) this.emit('lobby-timeout'); return; }
        this.send('hello', this.me());
      }, 900);
    },

    bindLobby() {
      ['hello', 'lobby', 'leave', 'ready', 'start', 'chat', 'kick', 'team'].forEach(t => this.off('_' + t));
      this.handlers.hello = [(d, from) => {
        if (!this.isHost || !this.lobby) return;
        if (!this.lobby.members.find(m => m.id === from)) {
          const t = this.lobby.members.filter(m => m.team === 'T').length;
          const ct = this.lobby.members.filter(m => m.team === 'CT').length;
          this.lobby.members.push(Object.assign({}, d, { id: from, team: t <= ct ? 'T' : 'CT', ready: false }));
        }
        this.broadcastLobby();
      }];
      this.handlers.lobby = [(d) => {
        if (this.isHost) return;
        this.lobby = d; this.lobby.pending = false;
        if (!d.members.find(m => m.id === BL.profile.id)) { this.emit('kicked'); this.leave(); return; }
        this.emit('lobby-update', d);
      }];
      this.handlers.leave = [(d, from) => {
        if (!this.lobby) return;
        if (from === this.lobby.host && !this.isHost) { this.emit('host-left'); this.leave(); return; }
        if (this.isHost) { this.lobby.members = this.lobby.members.filter(m => m.id !== from); this.broadcastLobby(); }
        this.emit('peer-left', from);
      }];
      this.handlers.ready = [(d, from) => {
        if (!this.isHost) return;
        const m = this.lobby.members.find(x => x.id === from); if (m) m.ready = !!d.ready;
        this.broadcastLobby();
      }];
      this.handlers.team = [(d, from) => {
        if (!this.isHost) return;
        const m = this.lobby.members.find(x => x.id === from); if (m && (d.team === 'T' || d.team === 'CT')) m.team = d.team;
        this.broadcastLobby();
      }];
      this.handlers.chat = [(d, from) => this.emit('lobby-chat', { from, name: d.name, text: String(d.text).slice(0, 140) })];
      this.handlers.start = [(d) => { if (!this.isHost) this.emit('match-start', d); }];
    },

    broadcastLobby() {
      if (!this.isHost) return;
      this.send('lobby', this.lobby);
      this.emit('lobby-update', this.lobby);
    },
    setReady(r) {
      if (this.isHost) return;
      this.send('ready', { ready: r });
    },
    setTeam(team, id) {
      if (this.isHost) {
        const m = this.lobby.members.find(x => x.id === (id || BL.profile.id)); if (m) m.team = team;
        this.broadcastLobby();
      } else this.send('team', { team });
    },
    kick(id) {
      if (!this.isHost) return;
      this.lobby.members = this.lobby.members.filter(m => m.id !== id);
      this.broadcastLobby();
    },
    chat(text) {
      this.send('chat', { name: BL.profile.name, text });
      this.emit('lobby-chat', { from: BL.profile.id, name: BL.profile.name, text });
    },
    startMatch(cfg) {
      if (!this.isHost) return;
      this.send('start', cfg);
    }
  };

  // Public API for an embedding hub (same-origin or via postMessage)
  window.BreachlineAPI = {
    joinLobby: c => BL.ui && BL.ui.joinLobby(c),
    createLobby: s => BL.ui && BL.ui.createLobby(s),
    setName: n => { BL.profile.name = String(n).slice(0, 20); BL.saveProfile(); BL.ui && BL.ui.refresh(); },
    getProfile: () => JSON.parse(JSON.stringify(BL.profile)),
    getLobby: () => net.lobby ? JSON.parse(JSON.stringify(net.lobby)) : null
  };

  BL.net = net;
})(window.BL);
