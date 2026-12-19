/* =========================================================================
   BILIBA CORE — API UNIQUE (core/api.js)
   -------------------------------------------------------------------------
   window.BILIBA_CORE : la seule porte d'entrée du hub et des jeux vers le
   cœur (salon multi core/net.js + comptes core/accounts.js).
     - navigation, compte unifié, admin, export/import de profil ;
     - salon : getPartyState, createPartyRoom, joinPartyRoom, leaveParty…
     - transport : broadcastHubEvent, sendToHostEvent, sendToPeerEvent,
       broadcastPluginState, sendPluginInputToHost…
     - net / accounts / me : accès direct aux objets du cœur (même origine).
   window.CS_BRIDGE reste un ALIAS de compatibilité (même objet).
   ========================================================================= */
(() => {
'use strict';
const GAME_VERSION = window.BILIBA_VERSION;
const BILIBA_ME = window.BILIBA_ME;
// (v1.7) Sauvegardes de progression des jeux, rangées dans le profil du joueur.
//  - toujours une copie locale par compte : localStorage « biliba_gsave_v1_<compte>_<jeu> » ;
//  - compte connecté au cloud : copie dans la base, biliba_saves_v1/<compte>/<jeu> (lisible et modifiable
//    seulement par le propriétaire du compte, voir tools/firebase/database.rules.json) ;
//  - au chargement, la copie la plus récente gagne. Invité = sauvegarde locale « invite ».
const GAME_SAVES = {
  LS: 'biliba_gsave_v1_',
  MAX: 250000,
  pending: {},
  key(gid) {
    const act = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.getActive) ? ACCOUNTS.getActive() : null;
    return { acc: act && act.key ? String(act.key) : 'invite', gid: String(gid || '').replace(/[^a-z0-9-]/gi, '').slice(0, 32) };
  },
  lsKey(k) { return this.LS + k.acc + '_' + k.gid; },
  readLocal(k) { try { const r = JSON.parse(localStorage.getItem(this.lsKey(k)) || 'null'); return r && typeof r.d === 'string' ? r : null; } catch (_) { return null; } },
  writeLocal(k, rec) { try { if (rec) localStorage.setItem(this.lsKey(k), JSON.stringify(rec)); else localStorage.removeItem(this.lsKey(k)); } catch (_) {} },
  cloudUrl(k) {
    const base = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.getCloudUrl) ? ACCOUNTS.getCloudUrl() : '';
    const C = window.CLOUD_AUTH;
    if (!base || !k.gid || k.acc === 'invite' || !C || !C.isFor(k.acc)) return null;
    return base + '/biliba_saves_v1/' + encodeURIComponent(k.acc) + '/' + k.gid + '.json';
  },
  async load(gid) {
    const k = this.key(gid);
    let best = this.readLocal(k), cloud = false;
    const url = this.cloudUrl(k);
    if (url) {
      try {
        const t = await window.CLOUD_AUTH.token();
        const r = await fetch(url + (t ? '?auth=' + encodeURIComponent(t) : ''), { cache: 'no-store' });
        if (r.ok) {
          cloud = true;
          const rec = await r.json();
          if (rec && typeof rec.d === 'string' && (!best || (Number(rec.at) || 0) > (Number(best.at) || 0))) { best = rec; this.writeLocal(k, rec); }
          else if (best && (!rec || (Number(rec.at) || 0) < (Number(best.at) || 0))) this.push(k, best, 500);
        }
      } catch (_) {}
    }
    return { data: best ? best.d : null, at: best ? Number(best.at) || 0 : 0, cloud, profile: k.acc };
  },
  save(gid, json) {
    const k = this.key(gid);
    if (!k.gid || (json != null && (typeof json !== 'string' || json.length > this.MAX))) return false;
    const rec = json == null ? null : { at: Date.now(), d: json };
    this.writeLocal(k, rec);
    this.push(k, rec, 3000);
    return true;
  },
  // envoi au cloud groupé (une sauvegarde toutes les 3 s max par jeu)
  push(k, rec, delay) {
    const url = this.cloudUrl(k); if (!url) return;
    const id = k.acc + '/' + k.gid;
    if (this.pending[id]) clearTimeout(this.pending[id].t);
    const run = () => { delete this.pending[id]; const body = rec ? JSON.stringify(rec) : null; fetch(url, { method: rec ? 'PUT' : 'DELETE', headers: { 'Content-Type': 'application/json' }, body, keepalive: !body || body.length < 60000 }).catch(() => {}); };
    this.pending[id] = { t: setTimeout(run, delay), run };
  },
  flush() { for (const p of Object.values(this.pending)) { clearTimeout(p.t); try { p.run(); } catch (_) {} } }
};
const BILIBA_CORE = {
  version: GAME_VERSION,
  // --- Crochets du jeu CS:Source (enregistrés par le jeu via registerGameHooks('cs', …)) ---
  enter(nick) { const g = this._gameHooks.cs; if (g && g.enter) g.enter(nick); },
  leaveToHub(keepParty = true) { const g = this._gameHooks.cs; if (g && g.leaveToHub) g.leaveToHub(keepParty); else if (!keepParty) NET.reset(); else if (NET.role === 'HOST') NET.hostReopenSignaling(); },
  setNick(nick) {
    if (!nick) return;
    BILIBA_ME.name = nick;
    const g = this._gameHooks.cs;
    if (g && g.onNick) g.onNick(nick);
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.schedulePresence) ACCOUNTS.schedulePresence();
  },
  publishPresence(force = false) {
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.publishPresence) ACCOUNTS.publishPresence(force);
  },
  removePresence(keepalive = false) {
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.removePresence) ACCOUNTS.removePresence(keepalive);
  },
  getOnlineUsers() {
    const raw = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.onlineUsers && typeof ACCOUNTS.onlineUsers === 'object') ? ACCOUNTS.onlineUsers : {};
    const mySid = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS._presenceId) ? ACCOUNTS._presenceId : '';
    const actKey = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.db && ACCOUNTS.db.activeKey) ? ACCOUNTS.db.activeKey : null;
    const now = Date.now();
    const byKey = new Map();
    const guests = [];
    for (const [k, u] of Object.entries(raw)) {
      if (!u || typeof u !== 'object') continue;
      const upd = Number(u.updatedAt || 0);
      if (upd > 0 && (now - upd) > 35000) continue;
      const sid = String(u.sid || k);
      const isMe = (sid === mySid) || !!(actKey && u.key && u.key === actKey);
      const isGuest = !!u.isGuest || !u.key;
      const rawName = String(u.name || 'Invité').slice(0, 18);
      const entry = {
        sid,
        name: isGuest ? 'Invité' : rawName,
        key: u.key || null,
        isGuest,
        isAdmin: !!u.isAdmin,
        badge: CHALLENGES.visibleBadge(u.badge),
        isMe,
        elo: typeof u.elo === 'number' ? Math.round(u.elo) : null,
        rank: typeof u.elo === 'number' ? getRankInfo(u.elo) : null,
        game: String(u.game || 'hub'),
        ver: String(u.ver || ''),
        inRoom: !!u.inRoom,
        room: /^[0-9]{3,6}$/.test(String(u.room || '')) ? String(u.room) : '',
        rc: String(u.rc || '').slice(0, 24),
        spec: !!u.spec,
        updatedAt: upd
      };
      if (entry.key && !entry.isGuest) {
        const prev = byKey.get(entry.key);
        if (!prev || entry.isMe || (!prev.isMe && entry.updatedAt >= prev.updatedAt)) {
          byKey.set(entry.key, entry);
        }
      } else {
        guests.push(entry);
      }
    }
    const list = [...byKey.values(), ...guests];
    list.sort((a, b) => {
      if (a.isMe !== b.isMe) return a.isMe ? -1 : 1;
      if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
      return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
    });
    return list;
  },
  getNick() {
    const act = ACCOUNTS.getActive();
    return (act && act.name) || (BILIBA_ME.name && BILIBA_ME.name !== 'Vous' ? BILIBA_ME.name : 'Invité');
  },
  getSummary() { const g = this._gameHooks.cs; return (g && g.getSummary) ? g.getSummary() : ''; },
  toggleBoss(force) {
    const g = this._gameHooks.cs;
    if (g && g.toggleBoss) return g.toggleBoss(force);
    const ov = document.getElementById('bossOverlay');
    if (!ov) return;
    const next = (force !== undefined) ? !!force : !ov.classList.contains('open');
    ov.classList.toggle('open', next);
    document.title = next ? 'ENT Lycée — Fiche de révision Maths & NSI' : 'Biliba';
  },

  // --- UNIFIED CS:GO ACCOUNT SYSTEM API (Accessible directly from Hub!) ---
  getActiveAccount() {
    const act = ACCOUNTS.getActive();
    if (!act) return null;
    const rank = getRankInfo(act.elo || 920);
    return {
      id: act.id || 0,
      key: act.key, name: act.name,
      role: act.id === 1 ? 'admin' : (act.role || 'player'),
      isFounder: act.id === 1,
      isAdmin: ACCOUNTS.isAdmin(act),
      banned: !!act.banned,
      elo: Math.round(act.elo || 920), rank,
      stats: { ...(act.stats || {}) },
      fgCrowns: act.fgCrowns || 0,
      fgQuals: act.fgQuals || 0,
    };
  },
  listLocalAccounts() {
    ACCOUNTS.ensureSchema();
    return Object.values(ACCOUNTS.db.accounts || {})
      .sort((a, b) => (a.id || 999999) - (b.id || 999999))
      .map(a => ({
        id: a.id, key: a.key, name: a.name,
        role: a.id === 1 ? 'admin' : (a.role || 'player'),
        isFounder: a.id === 1,
        isAdmin: ACCOUNTS.isAdmin(a),
        banned: !!a.banned,
        elo: Math.round(a.elo || 920), rank: getRankInfo(a.elo || 920)
      }));
  },
  isSessionAdmin() { return ACCOUNTS.isSessionAdmin(); },
  isAdminName(name) { return ACCOUNTS.isAdminName(name); },
  getImpersonator() {
    const imp = ACCOUNTS.getImpersonator();
    return imp ? { id: imp.id, key: imp.key, name: imp.name } : null;
  },
  login(user, pwd) { return ACCOUNTS.login(user, pwd); },
  register(user, pwd, pwd2) { return ACCOUNTS.createAccount(user, pwd, pwd2); },
  logout() { ACCOUNTS.logout(); },
  changeOwnPassword(curr, nw) { return ACCOUNTS.changeOwnPassword(curr, nw); },
  adminListAccounts() { return ACCOUNTS.adminListAccounts(); },
  adminAccessAccount(key) { return ACCOUNTS.adminAccessAccount(key); },
  adminStopImpersonate() { return ACCOUNTS.adminStopImpersonate(); },
  adminSetRole(key, role) { return ACCOUNTS.adminSetRole(key, role); },
  adminSetBan(key, banned, reason) { return ACCOUNTS.adminSetBan(key, banned, reason); },
  adminDeleteAccount(key) { return ACCOUNTS.adminDeleteAccount(key); },
  adminUpdateAccount(key, patch) { return ACCOUNTS.adminUpdateAccount(key, patch); },
  exportFullDB() {
    const str = ACCOUNTS.exportFullDB();
    if (str) downloadTextFile('arcade_hub_accounts_db.json', str);
    return !!str;
  },
  importFullDB(raw) { return ACCOUNTS.importFullDB(raw); },
  getPolicy() { return ACCOUNTS.getPolicy(); },
  adminSetPolicy(patch) { return ACCOUNTS.adminSetPolicy(patch); },
  adminCreateAccount(name, pwd, role) { return ACCOUNTS.adminCreateAccount(name, pwd, role); },
  getCloudUrl() { return ACCOUNTS.getCloudUrl(); },
  setCloudUrl(url) { return ACCOUNTS.setCloudUrl(url); },
  syncCloud(pushAfter = true) { return ACCOUNTS.syncCloud(pushAfter); },
  exportJSON() {
    const str = ACCOUNTS.exportJSONString();
    const act = ACCOUNTS.getActive();
    if (str && act) downloadTextFile(`arcade_profile_${act.key}.json`, str);
    return !!str;
  },
  exportCode() { return ACCOUNTS.exportCodeString(); },
  importPayload(raw) { return ACCOUNTS.importPayload(raw); },
  linkAutoExport() { if (typeof PROFILE_AUTO_SYNC !== 'undefined') return PROFILE_AUTO_SYNC.linkFolder(); },
  unlinkAutoExport() { if (typeof PROFILE_AUTO_SYNC !== 'undefined') PROFILE_AUTO_SYNC.unlinkFolder(); },
  getAutoExportText() {
    const el = document.getElementById('profAutoStatus');
    return el ? el.textContent : '';
  },
  recordFgProgress(isCrown) { ACCOUNTS.addFgProgress(!!isCrown); },
  syncGameRecords(pushGlobal = true) {
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.syncLocalGameRecordsToAccount) {
      ACCOUNTS.syncLocalGameRecordsToAccount(pushGlobal);
    }
  },
  getLeaderboardData() {
    ACCOUNTS.ensureSchema();
    const activeKey = ACCOUNTS.db.activeKey || null;
    const all = Object.values(ACCOUNTS.db.accounts || {}).filter(a => a && !a.banned);
    const players = all.map(a => {
      const st = a.stats || {};
      const elo = Math.round(a.elo || 920);
      const rank = getRankInfo(elo);
      const kills = st.kills || 0;
      const deaths = st.deaths || 0;
      const wins = st.wins || 0;
      const hs = st.hs || 0;
      const fgCrowns = a.fgCrowns || 0;
      const fgQuals = a.fgQuals || 0;
      const ttRec = (a.ttRecords && typeof a.ttRecords === 'object') ? a.ttRecords : {};
      let ttBest = null, ttCount = 0;
      for (const [tid, rv] of Object.entries(ttRec)) {
        if (rv && typeof rv.time === 'number' && isFinite(rv.time) && rv.time > 1) {
          ttCount++;
          if (!ttBest || rv.time < ttBest.time) ttBest = { trackId: tid, time: rv.time, driver: rv.driver || '' };
        }
      }
      const bpBest = (a.bpBest && typeof a.bpBest.time === 'number' && isFinite(a.bpBest.time) && a.bpBest.time > 1)
        ? { time: a.bpBest.time, players: a.bpBest.players || 1 }
        : null;
      const pcRec = (a.pcRecords && typeof a.pcRecords === 'object') ? a.pcRecords : {};
      let pcStars = 0, pcTotal = 0, pcCount = 0;
      for (const rv of Object.values(pcRec)) {
        if (!rv || typeof rv.score !== 'number') continue;
        pcCount++; pcTotal += Math.max(0, rv.score); pcStars += Math.max(0, Math.min(3, rv.stars || 0));
      }
      // Unified BilIbA Score across all games
      const globalScore = Math.round(
        (window.BILIBA_CS_RETIRED ? 0 : elo + kills * 2 + wins * 15) + fgCrowns * 120 + fgQuals * 18 + ttCount * 75 + (bpBest ? 100 : 0) + pcStars * 25
      );
      return {
        id: a.id || 0,
        key: a.key,
        name: a.name,
        isAdmin: ACCOUNTS.isAdmin(a) || /louis/i.test(a.name),
        badge: CHALLENGES.visibleBadge(a.badge),
        isMe: a.key === activeKey,
        elo, rank, kills, deaths, wins, hs,
        kd: (kills / Math.max(1, deaths)).toFixed(2),
        fgCrowns, fgQuals, ttRec, ttBest, ttCount, bpBest, pcRec, pcStars, pcTotal, pcCount, globalScore
      };
    });

    // Build merged global records (combining Firebase /records + personal bests across all accounts)
    const gRec = (ACCOUNTS.globalRecords && typeof ACCOUNTS.globalRecords === 'object') ? ACCOUNTS.globalRecords : {};
    const ttGlobal = { ...((gRec.tt && typeof gRec.tt === 'object') ? gRec.tt : {}) };
    const bpGlobal = {
      best: (gRec.bp && gRec.bp.best && typeof gRec.bp.best.time === 'number') ? { ...gRec.bp.best } : null,
      byPlayers: { ...((gRec.bp && gRec.bp.byPlayers && typeof gRec.bp.byPlayers === 'object') ? gRec.bp.byPlayers : {}) }
    };
    for (const p of players) {
      for (const [tid, rv] of Object.entries(p.ttRec || {})) {
        if (!rv || typeof rv.time !== 'number' || !isFinite(rv.time) || rv.time <= 1) continue;
        if (!ttGlobal[tid] || typeof ttGlobal[tid].time !== 'number' || rv.time < ttGlobal[tid].time) {
          ttGlobal[tid] = { time: rv.time, holder: p.name, holderAdmin: p.isAdmin, driver: rv.driver || '' };
        }
      }
      if (p.bpBest && (!bpGlobal.best || p.bpBest.time < bpGlobal.best.time)) {
        bpGlobal.best = { time: p.bpBest.time, players: p.bpBest.players || 1, holder: p.name, holderAdmin: p.isAdmin };
      }
    }

    const pcGlobal = { ...((gRec.pc && typeof gRec.pc === 'object') ? gRec.pc : {}) };
    for (const p of players) {
      for (const [kid, rv] of Object.entries(p.pcRec || {})) {
        if (!rv || typeof rv.score !== 'number' || rv.score <= 0) continue;
        if (!pcGlobal[kid] || typeof pcGlobal[kid].score !== 'number' || rv.score > pcGlobal[kid].score) {
          pcGlobal[kid] = { score: rv.score, stars: rv.stars || 0, holder: p.name, holderAdmin: p.isAdmin };
        }
      }
    }

    return { players, records: { tt: ttGlobal, bp: bpGlobal, pc: pcGlobal } };
  },

  // --- UNIFIED HUB P2P PARTY ROOM & FALL GUYS MULTIPLAYER TRANSPORT ---
  getPartyState() {
    const myName = this.getNick();
    const myAcc = this.getActiveAccount();
    let players = [];
    if (NET.role === 'HOST') {
      players.push({
        cid: 'HOST', name: myName, isHost: true, connected: true, rttMs: 0,
        rank: myAcc ? myAcc.rank : null, elo: myAcc ? myAcc.elo : null
      });
      for (const p of NET.peers.values()) {
        if (!p.connected || p.spectator) continue;
        players.push({
          cid: p.cid, name: p.name || 'Joueur', isHost: false, connected: true, rttMs: p.rttMs || 2,
          rank: p.profile && p.profile.elo ? getRankInfo(p.profile.elo) : null,
          elo: p.profile ? p.profile.elo : null
        });
      }
    } else if (NET.role === 'CLIENT') {
      players = (NET.clientLobbyPlayers || []).map((pl, idx) => ({
        cid: pl.cid || (pl.isHost ? 'HOST' : `p_${idx}`), name: pl.name, isHost: !!pl.isHost, connected: true,
        rttMs: pl.isHost ? NET.rttMs : 0,
        rank: pl.elo ? getRankInfo(pl.elo) : null, elo: pl.elo || null
      }));
      if (players.length === 0 && NET.connected) {
        players.push({ cid: 'ME', name: myName, isHost: false, connected: true, rttMs: NET.rttMs, rank: myAcc ? myAcc.rank : null });
      }
    }
    return {
      role: NET.role,
      roomCode: NET.roomCode || '',
      isPublic: !!NET.isPublic,
      connected: NET.connected,
      transport: NET.transport || 'P2P',
      clientCid: NET.clientCid || '',
      maxPlayers: MAX_HUMAN_PLAYERS,
      players,
      // (v1.4) spectateurs : vus par l'hôte ; côté spectateur, le joueur regardé
      spectators: NET.role === 'HOST' ? [...NET.peers.values()].filter(p => p.connected && p.spectator).map(p => ({ cid: p.cid, name: p.name || 'Spectateur', watching: p.specCid || '' })) : [],
      spectating: NET.spectating ? Object.assign({}, NET.spectating) : null
    };
  },
  // (v1) Salon vu par un jeu : vrais identifiants (cid) des joueurs + infos du compte.
  getGamePartyPayload() {
    const p = this.getPartyState();
    const myNick = this.getNick();
    const fmt = (nm) => { const isAdm = this.isAdminName && this.isAdminName(nm); return (isAdm && !/louis|👑/i.test(nm)) ? ('👑 ' + nm) : nm; };
    const account = this.getPlayerInfo();
    if (!p || p.role === 'SOLO') return { role: 'SOLO', roomCode: '', myCid: 'HOST', myNick, account, players: [{ cid: 'HOST', name: myNick, isHost: true }] };
    const players = (p.players || []).map(pl => ({ cid: pl.cid || (pl.isHost ? 'HOST' : ''), name: fmt(pl.name || 'Joueur'), isHost: !!pl.isHost }));
    // (v1.4) Spectateur : le jeu s'affiche comme pour le joueur regardé (sa caméra, son écran),
    // et tout ce que le jeu envoie est ignoré. Rien à faire dans les jeux pour que ça marche.
    const spec = p.role === 'CLIENT' && NET.spectating;
    let myCid = p.role === 'HOST' ? 'HOST' : (p.clientCid || '');
    if (spec) {
      const want = NET.spectating.cid;
      const hit = players.find(pl => pl.cid === want) || players.find(pl => pl.name && NET.spectating.name && pl.name.replace(/^👑 /, '') === NET.spectating.name) || players.find(pl => pl.isHost) || players[0];
      myCid = hit ? hit.cid : 'HOST';
    }
    return Object.assign({
      role: p.role,
      roomCode: p.roomCode || '',
      myCid,
      myNick,
      account,
      players
    }, spec ? { spectator: true, watching: myCid } : {});
  },
  // (v1) Infos du joueur pour les jeux : pseudo, compte, rang, badge, skin préféré.
  getPlayerInfo() {
    const act = ACCOUNTS.getActive();
    let skin = 'kofi';
    try { skin = localStorage.getItem('biliba_skin_v1') || 'kofi'; } catch (_) {}
    if (!act) return { name: this.getNick(), isGuest: true, isAdmin: false, elo: null, rank: null, badge: (window.CHALLENGES && CHALLENGES.getActiveBadge()) || '', skin };
    const r = getRankInfo(act.elo || 920);
    return { name: act.name, key: act.key, isGuest: false, isAdmin: ACCOUNTS.isAdmin(act), elo: Math.round(act.elo || 920), rank: { tag: r.tag, name: r.name }, badge: String(act.badge || '').slice(0, 24), skin };
  },
  setPreferredSkin(skin) { try { localStorage.setItem('biliba_skin_v1', String(skin || '').slice(0, 24)); } catch (_) {} },
  // (v1) Défis, records & progression pour les jeux (SDK : BILIBA.challenge / submitRecord)
  bumpChallenge(id, n = 1) { return window.CHALLENGES ? window.CHALLENGES.bump(String(id), n) : null; },
  submitPluginRecord(gid, board, value, opts) { return ACCOUNTS.submitPluginRecord(gid, board, value, opts || {}); },
  // (v1.7) Progression d'un jeu dans le profil du joueur (SDK : BILIBA.loadData / BILIBA.saveData)
  loadGameSave(gid) { return GAME_SAVES.load(gid); },
  saveGameSave(gid, json) { return GAME_SAVES.save(gid, json); },
  addFgProgress(isCrown) { ACCOUNTS.addFgProgress(!!isCrown); },
  createPartyRoom(isPublic = true, code = '') {
    NET.roomPass = '';
    NET.hostCreateShortRoom(!!isPublic, code);
    return NET.roomCode;
  },
  setPartyPublic(isPublic) {
    NET.setRoomPublic(!!isPublic);
  },
  refreshPublicRoom() {
    if (NET.role === 'HOST' && NET.isPublic) NET.publishPublicRoom();
  },
  getPublicRooms() {
    const raw = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.publicRooms && typeof ACCOUNTS.publicRooms === 'object') ? ACCOUNTS.publicRooms : {};
    const now = Date.now();
    const list = [];
    // Péremption indépendante des horloges : on note QUAND (horloge locale) le battement de cœur
    // (updatedAt, republié toutes les 10 s par l'hôte) a changé. S'il ne bouge plus depuis 75 s,
    // le salon est mort (onglet fermé, crash, horloge décalée) ; après 3 min on le retire de la base.
    const myCode = (NET.role === 'HOST' && NET.roomCode) ? String(NET.roomCode) : '';
    for (const [k, r] of Object.entries(raw)) {
      if (!r || typeof r !== 'object') continue;
      const code = String(r.code || k).trim();
      if (!/^[0-9]{3,6}$/.test(code)) continue;
      if ((r.site || '') !== (window.BILIBA_SITE || '')) continue; // salon d'un autre site (ancien Biliba) : ni affiché, ni nettoyé
      const upd = Number(r.updatedAt || r.createdAt || 0);
      let sn = PUB_ROOM_SEEN[code];
      if (!sn || sn.upd !== upd) { sn = PUB_ROOM_SEEN[code] = { upd, at: now, pruned: false }; }
      const localAge = now - sn.at;
      const veryOld = upd > 0 && (now - upd) > 10 * 60 * 1000;
      if (code !== myCode && (localAge > 75000 || veryOld)) {
        if (!sn.pruned && (localAge > 180000 || veryOld)) { sn.pruned = true; NET.forgetPublicRoom(code); }
        continue;
      }
      // Salon d'une version plus ANCIENNE que la nôtre : onglet resté ouvert avant une mise à jour,
      // impossible à rejoindre → on ne l'affiche pas.
      if (r.ver && window.HUB_UPDATER && window.HUB_UPDATER.compareVersions && window.HUB_UPDATER.compareVersions(String(r.ver), GAME_VERSION) < 0) continue;
      list.push({
        code,
        hostName: String(r.hostName || 'Hôte').slice(0, 18),
        hostAdmin: !!r.hostAdmin,
        players: Math.max(1, Number(r.players) || 1),
        maxPlayers: Math.max(2, Number(r.maxPlayers) || MAX_HUMAN_PLAYERS),
        game: String(r.game || 'hub'),
        ver: String(r.ver || ''),
        updatedAt: upd
      });
    }
    list.sort((a, b) => b.updatedAt - a.updatedAt);
    return list;
  },
  showVersionMismatchError(otherVer, roleLabel) {
    NET.showVersionMismatchError(otherVer, roleLabel);
  },
  markOutdated(remoteVer) {
    NET.markOutdated(remoteVer);
  },
  joinPartyRoom(code) {
    NET.joinShortRoom(code, '');
  },
  // (v1.4) Regarder un joueur : on entre dans son salon public comme spectateur (ni place prise,
  // ni entrées envoyées), et on suit sa vue dans le jeu en cours.
  spectateRoom(code, targetCid, targetName) {
    if (window.BILIBA_REJOIN) window.BILIBA_REJOIN.forget();
    NET.joinShortRoom(String(code || ''), '', { cid: String(targetCid || 'HOST'), name: String(targetName || '') });
  },
  isSpectating() { return NET.role === 'CLIENT' && !!NET.spectating; },
  getSpectating() { return NET.spectating ? Object.assign({}, NET.spectating) : null; },
  leaveParty() {
    if (window.BILIBA_REJOIN) window.BILIBA_REJOIN.forget(); // départ voulu : pas de retour automatique
    NET.leaveGracefully();
    setTimeout(() => {
      NET.reset();
      setStatus('hostStatus', 'Salon fermé.');
      setStatus('joinStatus', 'Déconnecté du salon.');
    }, 55);
  },
  kickPeer(cid) {
    if (NET.role === 'HOST') NET.hostKickPeer(cid);
  },
  sendPartyChat(text) {
    if (NET.role !== 'SOLO') NET.sendLobbyChat(text);
  },
  broadcastHubEvent(ev) {
    if (ev && (ev.type === 'HUB_LAUNCH' || ev.type === 'HUB_RETURN')) NET._bgReplay = []; // nouvelle partie
    if (NET.role === 'HOST') NET.broadcastEvent(ev);
  },
  sendToHostEvent(ev) {
    if (NET.role === 'CLIENT') NET.sendEvent(ev);
  },
  sendToPeerEvent(cid, ev) {
    if (NET.role === 'HOST') NET.sendEventTo(cid, ev);
  },
  /* ---- (v1) UN SEUL CANAL RÉSEAU pour tous les jeux (celui des plugins) ----
     états / entrées : { _bg: <id du jeu>, d: <données> }
     événements      : { type: 'BG_EVENT', gid: <id du jeu>, ev: <données> }
     Les anciens noms (broadcastTtState, sendPcInputToHost…) restent en alias. */
  broadcastGameState(gid, d) { if (NET.role === 'HOST') NET.broadcastState({ _bg: String(gid), d }); },
  sendGameInput(gid, d) { if (NET.role === 'CLIENT' && !NET.spectating) NET.sendState({ _bg: String(gid), d }); },
  // opt : { to: cid } (hôte → un seul joueur) ou { exclude: cid } (hôte → tous sauf un)
  sendGameEvent(gid, ev, opt = {}) {
    const msg = { type: 'BG_EVENT', gid: String(gid), ev };
    if (NET.role === 'HOST') {
      if (opt && opt.to) {
        NET.sendEventTo(opt.to, msg);
        // (v1.4) le spectateur d'un joueur reçoit aussi ce que l'hôte envoie à ce joueur
        for (const p of NET.peers.values()) if (p.connected && p.spectator && p.specCid === String(opt.to)) NET.sendEventTo(p.cid, msg);
      } else { NET.broadcastEvent(msg, (opt && opt.exclude) || null); NET.recordReplay(msg); }
    }
    else if (NET.role === 'CLIENT' && !NET.spectating) NET.sendEvent(msg);
  },
  // Jeux plugins games/<id>/ (voir hub/game-plugins.js)
  broadcastPluginState(obj) {
    if (NET.role === 'HOST') NET.broadcastState(obj);
  },
  sendPluginInputToHost(obj) {
    if (NET.role === 'CLIENT') NET.sendState(obj);
  },
  getConnectedPeers() {
    if (NET.role !== 'HOST') return [];
    const out = [];
    for (const p of NET.peers.values()) {
      if (p.connected && !p.spectator) out.push({ cid: p.cid, name: p.name || 'Joueur' });
    }
    return out;
  },
  sendInvite(targetSid, roomCode, gameId) {
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.sendInviteToOnlineUser) {
      return ACCOUNTS.sendInviteToOnlineUser(targetSid, roomCode, gameId);
    }
    return Promise.resolve(false);
  },
  clearMyInvite() {
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.clearMyInvite) ACCOUNTS.clearMyInvite();
  },
  setAccountBadge(badge) {
    const act = ACCOUNTS.getActive();
    if (!act) return;
    act.badge = String(badge || '').slice(0, 24);
    act.updatedAt = Date.now();
    ACCOUNTS.saveDB(true);
    if (ACCOUNTS.getCloudUrl()) ACCOUNTS.syncCloud(true);
  },
  showToast(msg, kind = 'ok') {
    if (typeof NET !== 'undefined' && NET.showGlobalToast) NET.showGlobalToast(msg, kind);
  }
};

// Anciens noms de transport (avant v1), gardés en alias : ils passent par le canal générique.
const LEGACY_GID = { Fg: 'fall-guys', Tt: 'turbo-tacot', Bp: 'bouee-prout', Rb: 'roule-boule', Gm: 'guimauves', Pc: 'panique-cuisine', Kr: 'kofi-rythmique' };
for (const [k, gid] of Object.entries(LEGACY_GID)) {
  BILIBA_CORE['broadcast' + k + 'State'] = function (obj) { this.broadcastGameState(gid, obj); };
  BILIBA_CORE['send' + k + 'InputToHost'] = function (obj) { this.sendGameInput(gid, obj); };
}
BILIBA_CORE.LEGACY_GID = LEGACY_GID;

BILIBA_CORE._gameHooks = {};
BILIBA_CORE.registerGameHooks = function (gameId, hooks) { this._gameHooks[gameId] = hooks || {}; };
Object.defineProperty(BILIBA_CORE, 'net', { get: () => window.NET, enumerable: false });
Object.defineProperty(BILIBA_CORE, 'accounts', { get: () => window.ACCOUNTS, enumerable: false });
Object.defineProperty(BILIBA_CORE, 'me', { get: () => BILIBA_ME, enumerable: false });
window.BILIBA_CORE = BILIBA_CORE;
window.CS_BRIDGE = BILIBA_CORE; // alias de compatibilité (ancien nom)

/* ---------- Démarrage du cœur : comptes & sauvegarde auto (avant v1 : fait par CS:Source) ---------- */
try { ACCOUNTS.loadDB(); } catch (e) { console.error(e); }
try { if (typeof PROFILE_AUTO_SYNC !== 'undefined') PROFILE_AUTO_SYNC.init(); } catch (e) { console.error(e); }

/* ---------- Cycle de vie de la page (départ propre du salon, présence) ---------- */

window.addEventListener('beforeunload', () => {
  try { if (window.BILIBA_REJOIN) window.BILIBA_REJOIN.save(); } catch (_) {}
  try { NET.leaveGracefully(true); } catch (_) {}
  try { if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.removePresence) ACCOUNTS.removePresence(true); } catch (_) {}
});
window.addEventListener('pagehide', () => {
  try { GAME_SAVES.flush(); } catch (_) {}
  try { if (window.BILIBA_REJOIN) window.BILIBA_REJOIN.save(); } catch (_) {}
  try { NET.leaveGracefully(true); } catch (_) {}
  try { if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.removePresence) ACCOUNTS.removePresence(true); } catch (_) {}
});
let _hiddenStreamTimer = null;
document.addEventListener('visibilitychange', () => {
  // Onglet en arrière-plan depuis 15 s : il rend sa connexion permanente à la base (synchro compte),
  // pour laisser la place à l'onglet où l'on joue. Elle est rouverte dès qu'on revient sur l'onglet.
  if (typeof ACCOUNTS !== 'undefined') {
    if (document.hidden) {
      if (_hiddenStreamTimer) clearTimeout(_hiddenStreamTimer);
      _hiddenStreamTimer = setTimeout(() => { if (document.hidden && ACCOUNTS.stopCloudStream) ACCOUNTS.stopCloudStream(); }, 15000);
    } else {
      if (_hiddenStreamTimer) { clearTimeout(_hiddenStreamTimer); _hiddenStreamTimer = null; }
      if (ACCOUNTS.getCloudUrl && ACCOUNTS.getCloudUrl() && !ACCOUNTS._cloudES && ACCOUNTS.startCloudStream) { ACCOUNTS.startCloudStream(); if (ACCOUNTS.syncCloud) ACCOUNTS.syncCloud(false); }
    }
  }
  netTabsAnnounce();
  if (!document.hidden && typeof ACCOUNTS !== 'undefined' && ACCOUNTS.publishPresence) ACCOUNTS.publishPresence(false);
  // Onglet hôte revenu au premier plan : battement de cœur immédiat (minuteurs ralentis en arrière-plan).
  if (!document.hidden && NET.role === 'HOST' && NET.isPublic && NET.roomCode) { try { NET.publishPublicRoom(); } catch (_) {} }
});
})();
