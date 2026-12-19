/* =========================================================================
   BILIBA CORE — COMPTES (core/accounts.js)
   -------------------------------------------------------------------------
   Comptes joueurs sans email (mot de passe PBKDF2), rôles & modération,
   synchro cloud temps réel (Firebase arcade_hub_v26/), présence en ligne,
   invitations, records des jeux (records/tt, records/bp, records/pc…),
   classement, rangs ELO, export/import de profil (déplacé tel quel depuis
   cs-source/cs-engine.js en v1).
   Ce qui est propre à un jeu passe par ACCOUNTS.hooks :
     collectSettings() / applySettings(s) / saveSettings() / syncSettingsUI()
     onNameChanged(name), recordMatch(won, scoreLabel), onAchievementUnlock(id)
   Exporté : window.ACCOUNTS (interne), window.BILIBA_CORE.accounts (API).
   ========================================================================= */
(() => {
'use strict';
const GAME_VERSION = window.BILIBA_VERSION;
const BILIBA_ME = window.BILIBA_ME;
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
// Réglages du jeu en cours (CS:Source) rangés dans le profil : crochets, sinon on garde ceux du compte.
function collectCurrentSettings() {
  const h = ACCOUNTS.hooks.collectSettings;
  if (h) { try { const s = h(); if (s) return s; } catch (e) { console.error(e); } }
  const act = ACCOUNTS.getActive ? ACCOUNTS.getActive() : null;
  return Object.assign({}, (act && act.settings) || {}, { name: BILIBA_ME.name });
}
function applySettingsObj(s, loadMapToo = false) {
  if (s && typeof s.name === 'string' && s.name) BILIBA_ME.name = s.name;
  if (ACCOUNTS.hooks.applySettings) { try { ACCOUNTS.hooks.applySettings(s, loadMapToo); } catch (e) { console.error(e); } }
}
function syncSettingsUI() { if (ACCOUNTS.hooks.syncSettingsUI) { try { ACCOUNTS.hooks.syncSettingsUI(); } catch (e) { console.error(e); } } }
function saveSettings() { if (ACCOUNTS.hooks.saveSettings) { try { ACCOUNTS.hooks.saveSettings(); } catch (e) { console.error(e); } } }
const ACCOUNTS_DB_KEY = 'css_v9_accounts_db';

const CS_RANKS = [
  { min: 0,    tag: 'S1',   name: 'Silver I',           bg: '#4b5563', fg: '#e5e7eb' },
  { min: 820,  tag: 'SE',   name: 'Silver Elite',       bg: '#64748b', fg: '#f8fafc' },
  { min: 980,  tag: 'GN1',  name: 'Gold Nova I',        bg: '#a16207', fg: '#fef08a' },
  { min: 1120, tag: 'GNM',  name: 'Gold Nova Master',   bg: '#ca8a04', fg: '#fffbeb' },
  { min: 1260, tag: 'MG1',  name: 'Master Guardian I',  bg: '#1d4ed8', fg: '#dbeafe' },
  { min: 1420, tag: 'MGE',  name: 'Master Guardian E.', bg: '#0369a1', fg: '#e0f2fe' },
  { min: 1580, tag: 'DMG',  name: 'Distinguished MG',   bg: '#0f766e', fg: '#ccfbf1' },
  { min: 1750, tag: 'LE',   name: 'Legendary Eagle',    bg: '#6d28d9', fg: '#ede9fe' },
  { min: 1920, tag: 'LEM',  name: 'Legendary Eagle M.', bg: '#7e22ce', fg: '#f3e8ff' },
  { min: 2100, tag: 'SMFC', name: 'Supreme Master',     bg: '#b91c1c', fg: '#fee2e2' },
  { min: 2300, tag: 'GE',   name: 'Global Elite',       bg: '#b45309', fg: '#fde047' },
  { min: 2600, tag: 'CSS★', name: 'Légende CS:Source',  bg: '#854d0e', fg: '#fef08a' },
];

function getRankInfo(elo = 920) {
  let idx = 0;
  for (let i = 0; i < CS_RANKS.length; i++) {
    if (elo >= CS_RANKS[i].min) idx = i;
  }
  const cur = CS_RANKS[idx];
  const nxt = CS_RANKS[idx + 1] || null;
  const pct = nxt ? clamp((elo - cur.min) / (nxt.min - cur.min) * 100, 0, 100) : 100;
  return { ...cur, idx, nextMin: nxt ? nxt.min : null, nextName: nxt ? nxt.name : 'Rang Max', pct };
}

function hashAccountSecret(userKey, secret) {
  // Deterministic salted 64-bit FNV-1a multi-pass hash (100% file:// & offline safe!)
  const str = `css_v9::${userKey}::${secret}::salt42`;
  let h1 = 0x811c9dc5 >>> 0, h2 = 0x01000193 >>> 0;
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i) ^ (pass * 31);
      h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    }
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}


const PROFILE_AUTO_SYNC = {
  handle: null,
  fileName: '',
  fallbackAutoDl: false,
  timer: null,
  lastSavedAt: null,
  IDB_NAME: 'css_profile_autosync_v1',
  IDB_STORE: 'handles',
  IDB_KEY: 'profile_file',

  hasFSA() {
    return typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function';
  },

  openIDB() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('No IDB'));
      const req = indexedDB.open(this.IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(this.IDB_STORE)) {
          req.result.createObjectStore(this.IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async saveHandleToIDB(handle) {
    try {
      const db = await this.openIDB();
      const tx = db.transaction(this.IDB_STORE, 'readwrite');
      tx.objectStore(this.IDB_STORE).put(handle, this.IDB_KEY);
    } catch (_) {}
  },

  async loadHandleFromIDB() {
    try {
      const db = await this.openIDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(this.IDB_STORE, 'readonly');
        const req = tx.objectStore(this.IDB_STORE).get(this.IDB_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (_) { return null; }
  },

  async clearHandleIDB() {
    try {
      const db = await this.openIDB();
      const tx = db.transaction(this.IDB_STORE, 'readwrite');
      tx.objectStore(this.IDB_STORE).delete(this.IDB_KEY);
    } catch (_) {}
  },

  buildPayload() {
    const act = (typeof ACCOUNTS !== 'undefined') ? ACCOUNTS.getActive() : null;
    if (act) act.settings = collectCurrentSettings();
    return JSON.stringify({
      v: 14,
      gameVersion: GAME_VERSION,
      exportedAt: new Date().toISOString(),
      account: act || null,
      settings: collectCurrentSettings(),
    }, null, 2);
  },

  updateUI(extraMsg = '') {
    const stEl = BILIBA_UI.byId('profAutoStatus');
    const linkBtn = BILIBA_UI.byId('profAutoLinkBtn');
    const unlinkBtn = BILIBA_UI.byId('profAutoUnlinkBtn');
    if (!stEl || !linkBtn) return;
    if (this.handle) {
      const tStr = this.lastSavedAt ? ` (sauvé à ${this.lastSavedAt})` : '';
      stEl.textContent = extraMsg || `✅ Auto-export actif → ${this.fileName || 'cs_profil_auto.json'}${tStr}`;
      stEl.style.color = '#84e67e';
      linkBtn.textContent = '🔄 Changer fichier';
      if (unlinkBtn) unlinkBtn.style.display = 'inline-block';
    } else if (this.fallbackAutoDl) {
      stEl.textContent = extraMsg || '✅ Auto-téléchargement actif à chaque fin de match';
      stEl.style.color = '#84e67e';
      linkBtn.textContent = '💾 Auto-Export (Fin Match)';
      if (unlinkBtn) unlinkBtn.style.display = 'inline-block';
    } else {
      stEl.textContent = extraMsg || (this.hasFSA()
        ? 'Choisis 1 fois un dossier local pour sauvegarder automatiquement ton profil (.json).'
        : 'Navigateur sans écriture directe : clique pour activer l\'auto-téléchargement en fin de match.');
      stEl.style.color = '#a8b29a';
      linkBtn.textContent = this.hasFSA() ? '📁 Lier dossier (Auto-Export)' : '💾 Activer Auto-Téléchargement';
      if (unlinkBtn) unlinkBtn.style.display = 'none';
    }
  },

  async init() {
    try {
      this.fallbackAutoDl = localStorage.getItem('css_auto_dl_fallback') === '1';
    } catch (_) {}
    if (this.hasFSA()) {
      const h = await this.loadHandleFromIDB();
      if (h) {
        this.handle = h;
        this.fileName = h.name || 'cs_profil_auto.json';
        try {
          const perm = await h.queryPermission({ mode: 'readwrite' });
          if (perm === 'granted') {
            this.updateUI(`✅ Auto-export prêt → ${this.fileName}`);
          } else {
            this.updateUI(`🔒 Fichier mémorisé (${this.fileName}) — clique « Changer/Réactiver » pour réautoriser`);
          }
        } catch (_) {
          this.updateUI();
        }
        return;
      }
    }
    this.updateUI();
  },

  async linkFile() {
    if (!this.hasFSA()) {
      this.fallbackAutoDl = !this.fallbackAutoDl;
      try { localStorage.setItem('css_auto_dl_fallback', this.fallbackAutoDl ? '1' : '0'); } catch (_) {}
      this.updateUI();
      if (this.fallbackAutoDl) this.triggerFallbackDownload();
      return;
    }
    try {
      // If we already have a stored handle needing permission re-grant, try requesting it first!
      if (this.handle) {
        try {
          const cur = await this.handle.queryPermission({ mode: 'readwrite' });
          if (cur !== 'granted') {
            const req = await this.handle.requestPermission({ mode: 'readwrite' });
            if (req === 'granted') {
              await this.writeNow();
              return;
            }
          }
        } catch (_) {}
      }
      const act = ACCOUNTS.getActive();
      const suggested = act ? `profil_css_${act.key}.json` : 'cs_profil_auto.json';
      const handle = await window.showSaveFilePicker({
        suggestedName: suggested,
        types: [{ description: 'Profil Counter-Strike: Source (.json)', accept: { 'application/json': ['.json'] } }]
      });
      this.handle = handle;
      this.fileName = handle.name || suggested;
      await this.saveHandleToIDB(handle);
      await this.writeNow();
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      // If blocked (e.g. file:// policy on some browsers), gracefully fall back to auto-download
      this.fallbackAutoDl = true;
      try { localStorage.setItem('css_auto_dl_fallback', '1'); } catch (_) {}
      this.updateUI('ℹ️ Écriture directe bloquée par le navigateur : mode auto-téléchargement activé !');
      this.triggerFallbackDownload();
    }
  },

  async unlink() {
    this.handle = null;
    this.fileName = '';
    this.fallbackAutoDl = false;
    try { localStorage.removeItem('css_auto_dl_fallback'); } catch (_) {}
    await this.clearHandleIDB();
    this.updateUI();
  },

  triggerFallbackDownload() {
    const act = ACCOUNTS.getActive();
    const fname = act ? `profil_css_${act.key}.json` : 'cs_profil_auto.json';
    downloadTextFile(fname, this.buildPayload());
    const now = new Date();
    this.lastSavedAt = now.toTimeString().slice(0, 8);
    this.updateUI();
  },

  async writeNow() {
    if (!this.handle) return false;
    try {
      const perm = await this.handle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') return false;
      const writable = await this.handle.createWritable();
      await writable.write(this.buildPayload());
      await writable.close();
      const now = new Date();
      this.lastSavedAt = now.toTimeString().slice(0, 8);
      this.updateUI();
      return true;
    } catch (_) {
      return false;
    }
  },

  scheduleWrite(isMatchEnd = false) {
    if (this.handle) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => { this.writeNow(); }, 450);
    } else if (isMatchEnd && this.fallbackAutoDl) {
      this.triggerFallbackDownload();
    }
  }
};

/*__HUB_CLOUD_CFG_START__*/const HUB_CLOUD_DEFAULT_URL = "https://biliba-default-rtdb.europe-west1.firebasedatabase.app";/*__HUB_CLOUD_CFG_END__*/
/*__HUB_POLICY_CFG_START__*/const HUB_POLICY_DEFAULT = { hubPasswordEnabled: false, requireAccountToPlay: false, allowRegistration: true };/*__HUB_POLICY_CFG_END__*/
const ACCOUNTS_CLOUD_LS_KEY = 'arcade_hub_cloud_url_v26';
// (v1.3) JSON à clés triées : compare un compte local à sa copie dans la base (envoi des seuls changements).
const stableJSON = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.keys(x).sort().reduce((o, kk) => { o[kk] = x[kk]; return o; }, {}) : x);
const ACCOUNTS_POLICY_LS_KEY = 'arcade_hub_policy_v26';

const ACCOUNTS = {
  hooks: {},
  _renderHooks: [],
  onRender(fn) { if (typeof fn === 'function' && !this._renderHooks.includes(fn)) this._renderHooks.push(fn); return () => { this._renderHooks = this._renderHooks.filter(f => f !== fn); }; },
  db: { nextId: 1, resetEpoch: 0, activeKey: null, accounts: {}, leaderboard: {}, deletedKeys: {}, cloudUrl: '' },
  lbSort: 'elo',
  impersonatorKey: null,
  onlinePeers: new Map(),
  onlineUsers: {},
  _presenceId: 'p_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36),
  _presenceTimer: null,
  _presenceDebounce: null,
  _cloudSyncing: false,
  _cloudLastAt: 0,

  _randHex(bytes = 16) {
    if (window.HUB_LOCK && window.HUB_LOCK._randomHex) return window.HUB_LOCK._randomHex(bytes);
    const arr = new Uint8Array(bytes);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(arr);
    else for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
    return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
  },
  _hashPwd(pwd, salt) {
    if (window.HUB_LOCK && window.HUB_LOCK._pbkdf2Hex) return window.HUB_LOCK._pbkdf2Hex(String(pwd || ''), String(salt || ''), 10000);
    return hashAccountSecret(salt, pwd);
  },
  _ctEq(a, b) {
    if (window.HUB_LOCK && window.HUB_LOCK._ctEqual) return window.HUB_LOCK._ctEqual(a, b);
    return typeof a === 'string' && a === b;
  },
  verifyAccPwd(acc, rawPwd) {
    if (!acc) return false;
    const p = String(rawPwd || '');
    if (acc.pwdHash && acc.pwdSalt) {
      return this._ctEq(this._hashPwd(p, acc.pwdSalt), acc.pwdHash);
    }
    if (acc.pinHash) {
      const ok = hashAccountSecret(acc.key, p.trim()) === acc.pinHash;
      if (ok && window.HUB_LOCK && window.HUB_LOCK._pbkdf2Hex) {
        acc.pwdSalt = this._randHex(16);
        acc.pwdHash = this._hashPwd(p, acc.pwdSalt);
        delete acc.pinHash;
      }
      return ok;
    }
    return false;
  },

  ensureSchema() {
    if (!this.db || typeof this.db !== 'object') this.db = { nextId: 1, activeKey: null, accounts: {}, leaderboard: {}, cloudUrl: '' };
    if (!this.db.accounts || typeof this.db.accounts !== 'object') this.db.accounts = {};
    if (!this.db.leaderboard || typeof this.db.leaderboard !== 'object') this.db.leaderboard = {};
    if (!this.db.deletedKeys || typeof this.db.deletedKeys !== 'object') this.db.deletedKeys = {};
    const list = Object.values(this.db.accounts);
    // Assign deterministic numeric IDs (1, 2, 3...) to any legacy accounts missing an ID
    let maxId = 0;
    for (const a of list) {
      if (typeof a.id === 'number' && Number.isInteger(a.id) && a.id >= 1) {
        if (a.id > maxId) maxId = a.id;
      }
    }
    const needId = list.filter(a => !(typeof a.id === 'number' && Number.isInteger(a.id) && a.id >= 1))
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    for (const a of needId) {
      maxId++;
      a.id = maxId;
    }
    this.db.nextId = Math.max(Number(this.db.nextId) || 1, maxId + 1);

    // Normalize fields & ALWAYS enforce ID #1 = Founder Admin (cannot be banned or demoted!)
    for (const a of list) {
      if (!a.stats) a.stats = { kills: 0, deaths: 0, hs: 0, wb: 0, mvps: 0, wins: 0, matches: 0, plants: 0, defuses: 0 };
      if (!Array.isArray(a.history)) a.history = [];
      if (typeof a.elo !== 'number') a.elo = 920;
      if (typeof a.fgCrowns !== 'number') a.fgCrowns = 0;
      if (typeof a.fgQuals !== 'number') a.fgQuals = 0;
      if (!a.ttRecords || typeof a.ttRecords !== 'object') a.ttRecords = {};
      if (!a.bpBest || typeof a.bpBest !== 'object') a.bpBest = null;
      if (!a.pcRecords || typeof a.pcRecords !== 'object') a.pcRecords = {};
      if (!a.createdAt) a.createdAt = Date.now();
      if (!a.source) a.source = 'LOCAL';
      if (a.id === 1) {
        a.role = 'admin';
        a.banned = false;
        a.banReason = '';
      } else {
        a.role = (a.role === 'admin') ? 'admin' : 'player';
        a.banned = !!a.banned;
        a.banReason = a.banReason || '';
      }
    }
    if (this.db.activeKey) {
      const act = this.db.accounts[this.db.activeKey];
      if (!act || (act.banned && !this.impersonatorKey)) this.db.activeKey = null;
    }
  },

  isFounder(acc) { return !!(acc && acc.id === 1); },
  isAdmin(acc) { return !!(acc && !acc.banned && (acc.id === 1 || acc.role === 'admin')); },
  isSessionAdmin() {
    if (this.impersonatorKey) {
      const imp = this.db.accounts[this.impersonatorKey];
      if (this.isAdmin(imp)) return true;
    }
    return this.isAdmin(this.getActive());
  },
  isAdminName(name) {
    const k = this.normKey(name);
    if (!k) return false;
    const acc = this.db.accounts[k];
    if (acc && !acc.banned && (acc.id === 1 || acc.role === 'admin')) return true;
    const lb = this.db.leaderboard[k];
    if (lb && !lb.banned && (lb.id === 1 || lb.role === 'admin')) return true;
    return false;
  },
  getImpersonator() {
    if (!this.impersonatorKey) return null;
    return this.db.accounts[this.impersonatorKey] || null;
  },


  getPolicy() {
    const base = {
      hubPasswordEnabled: HUB_POLICY_DEFAULT.hubPasswordEnabled !== false,
      requireAccountToPlay: !!HUB_POLICY_DEFAULT.requireAccountToPlay,
      allowRegistration: HUB_POLICY_DEFAULT.allowRegistration !== false,
      hiddenGames: [], // (v1.5) jeux masqués à tous sauf aux admins
      updatedAt: 0
    };
    try {
      const raw = localStorage.getItem(ACCOUNTS_POLICY_LS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          if (typeof p.hubPasswordEnabled === 'boolean') base.hubPasswordEnabled = p.hubPasswordEnabled;
          if (typeof p.requireAccountToPlay === 'boolean') base.requireAccountToPlay = p.requireAccountToPlay;
          if (typeof p.allowRegistration === 'boolean') base.allowRegistration = p.allowRegistration;
          base.hiddenGames = this._cleanHidden(p.hiddenGames);
          if (typeof p.updatedAt === 'number') base.updatedAt = p.updatedAt;
        }
      }
    } catch (_) {}
    return base;
  },
  _cleanHidden(v) {
    return Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && /^plugin:[a-z0-9][a-z0-9_-]{0,40}$/.test(x)))].slice(0, 60) : [];
  },
  _savePolicy(pol) {
    try { localStorage.setItem(ACCOUNTS_POLICY_LS_KEY, JSON.stringify(pol)); } catch (_) {}
  },
  adminSetPolicy(patch = {}) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const cur = this.getPolicy();
    const next = {
      hubPasswordEnabled: typeof patch.hubPasswordEnabled === 'boolean' ? patch.hubPasswordEnabled : cur.hubPasswordEnabled,
      requireAccountToPlay: typeof patch.requireAccountToPlay === 'boolean' ? patch.requireAccountToPlay : cur.requireAccountToPlay,
      allowRegistration: typeof patch.allowRegistration === 'boolean' ? patch.allowRegistration : cur.allowRegistration,
      hiddenGames: Array.isArray(patch.hiddenGames) ? this._cleanHidden(patch.hiddenGames) : cur.hiddenGames,
      updatedAt: Date.now()
    };
    this._savePolicy(next);
    this._broadcastAdminAction({ action: 'POLICY_SYNC', policy: next });
    if (this.getCloudUrl()) this.syncCloud(true);
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshAll();
    return { ok: true, policy: next, msg: '✅ Paramètres BilIbA mis à jour !' };
  },
  applyRemotePolicy(pol) {
    if (!pol || typeof pol !== 'object') return;
    const cur = this.getPolicy();
    if ((pol.updatedAt || 0) < (cur.updatedAt || 0)) return;
    const next = {
      hubPasswordEnabled: typeof pol.hubPasswordEnabled === 'boolean' ? pol.hubPasswordEnabled : cur.hubPasswordEnabled,
      requireAccountToPlay: typeof pol.requireAccountToPlay === 'boolean' ? pol.requireAccountToPlay : cur.requireAccountToPlay,
      allowRegistration: typeof pol.allowRegistration === 'boolean' ? pol.allowRegistration : cur.allowRegistration,
      hiddenGames: 'hiddenGames' in pol ? this._cleanHidden(pol.hiddenGames) : cur.hiddenGames,
      updatedAt: pol.updatedAt || Date.now()
    };
    this._savePolicy(next);
    if (window.HUB_LOCK && window.HUB_LOCK.onPolicyUpdated) window.HUB_LOCK.onPolicyUpdated(next);
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshAll();
  },
  adminCreateAccount(rawName, rawPwd, role = 'player') {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    this.ensureSchema();
    const name = (rawName || '').trim().slice(0, 16);
    const key = this.normKey(name);
    const pwd = String(rawPwd || '');
    if (key.length < 2) return { ok: false, msg: '❌ Pseudo invalide (min. 2 caractères).' };
    if (pwd.length < 4) return { ok: false, msg: '❌ Mot de passe trop court (min. 4 caractères).' };
    if (this.db.accounts[key]) return { ok: false, msg: `❌ Le compte "${name}" existe déjà.` };
    const assignedId = this.db.nextId++;
    const salt = this._randHex(16);
    const pwdHash = this._hashPwd(pwd, salt);
    const acc = {
      id: assignedId, key, name,
      role: (assignedId === 1 || role === 'admin') ? 'admin' : 'player',
      pwdSalt: salt, pwdHash,
      banned: false, banReason: '', bannedAt: 0, bannedBy: '',
      elo: 920, fgCrowns: 0, fgQuals: 0,
      createdAt: Date.now(), lastLoginAt: 0, updatedAt: Date.now(),
      source: 'LOCAL',
      stats: { kills: 0, deaths: 0, hs: 0, wb: 0, mvps: 0, wins: 0, matches: 0, plants: 0, defuses: 0 },
      history: [],
      settings: { name }
    };
    this.db.accounts[key] = acc;
    this.upsertLeaderboard(this.makePublicCard(acc), 'LOCAL');
    this.saveDB();
    if (this.getCloudUrl()) this.syncCloud(true);
    this.renderAll();
    return { ok: true, msg: `✅ Compte "${name}" créé (${acc.role === 'admin' ? 'Admin 👑' : 'Joueur'}) !` };
  },

  getCloudUrl() {
    let saved = '';
    try { saved = localStorage.getItem(ACCOUNTS_CLOUD_LS_KEY) || ''; } catch (_) {}
    const raw = (saved || this.db.cloudUrl || HUB_CLOUD_DEFAULT_URL || '').trim();
    return raw.replace(/\/+$/, '');
  },
  setCloudUrl(rawUrl) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (clean && !/^https:\/\//i.test(clean)) return { ok: false, msg: '❌ L\'URL Cloud doit commencer par https://' };
    this.db.cloudUrl = clean;
    try {
      if (clean) localStorage.setItem(ACCOUNTS_CLOUD_LS_KEY, clean);
      else localStorage.removeItem(ACCOUNTS_CLOUD_LS_KEY);
    } catch (_) {}
    this.saveDB();
    if (clean) this.startCloudStream(); else this.stopCloudStream();
    return { ok: true, url: clean };
  },
  async syncCloud(pushAfter = true) {
    const base = this.getCloudUrl();
    if (!base) return { ok: false, reason: 'no_cloud' };
    if (this._cloudSyncPromise) {
      try { await this._cloudSyncPromise; } catch (_) {}
    }
    const run = (async () => {
      const endpoint = base + '/arcade_hub_v26.json';
      try {
        const r = await fetch(endpoint, { cache: 'no-store' });
        if (r.status === 401 || r.status === 403) {
          return { ok: false, status: r.status, msg: '❌ Accès refusé par Firebase (HTTP ' + r.status + ') : active les règles .read/.write sur arcade_hub_v26 dans Firebase Console.' };
        }
        if (r.ok) {
          const remote = await r.json();
          if (remote && typeof remote === 'object') {
            this.mergeCloudPayload(remote);
          }
        }
        if (pushAfter) {
          const pr = await this._cloudPush(endpoint);
          if (pr && !pr.ok) return pr;
        }
        this._cloudLastAt = Date.now();
        this.saveDB();
        this.renderAll();
        if (window.ARCADE_HUB) window.ARCADE_HUB.refreshAll();
        return { ok: true, count: Object.keys(this.db.accounts).length };
      } catch (err) {
        return { ok: false, msg: 'Erreur Cloud : ' + (err && err.message ? err.message : 'Hors ligne') };
      }
    })();
    this._cloudSyncPromise = run;
    try { return await run; } finally { if (this._cloudSyncPromise === run) this._cloudSyncPromise = null; }
  },
  // (v1.3) Copie d'un compte telle qu'elle est rangée dans la base : sans champs propres à l'appareil,
  // et sans empreinte de mot de passe une fois le compte relié à Firebase Authentication (uid).
  _cloudAcc(acc) {
    const o = { ...acc };
    delete o.source;
    if (o.uid) { delete o.pwdHash; delete o.pwdSalt; delete o.pinHash; }
    return JSON.parse(JSON.stringify(o));
  },
  _snapFromRemote(remote) {
    if (!this._cloudSnap) this._cloudSnap = { accounts: {}, admins: {}, deletedKeys: '{}', policy: '', nextId: 0, resetEpoch: 0 };
    const S = this._cloudSnap;
    if ('accounts' in remote) {
      S.accounts = {};
      const ra = (remote.accounts && typeof remote.accounts === 'object') ? remote.accounts : {};
      for (const [k, a] of Object.entries(ra)) if (a && typeof a === 'object') S.accounts[k] = stableJSON(this._cloudAcc(a));
    }
    if ('admins' in remote) S.admins = (remote.admins && typeof remote.admins === 'object') ? { ...remote.admins } : {};
    if ('deletedKeys' in remote) S.deletedKeys = stableJSON(remote.deletedKeys || {});
    if ('policy' in remote) S.policy = stableJSON(remote.policy || {});
    if ('nextId' in remote) S.nextId = Number(remote.nextId) || 0;
    if ('resetEpoch' in remote) S.resetEpoch = Number(remote.resetEpoch) || 0;
  },
  // (v1.3) Envoi des changements, chemin par chemin (règles de la base : chacun n'écrit que son compte,
  // les admins écrivent le reste). Sans session Firebase, rien n'est envoyé.
  async _cloudPush(endpoint) {
    const C = window.CLOUD_AUTH;
    if (!C || !C.session) return { ok: true, skipped: true };
    this.ensureSchema();
    const S = this._cloudSnap || { accounts: {}, admins: {}, deletedKeys: '{}', policy: '', nextId: 0, resetEpoch: 0 };
    const myKey = C.key();
    const admin = this.isSessionAdmin();
    const mine = {}, adm = {};
    for (const [k, acc] of Object.entries(this.db.accounts)) {
      if (!acc || !acc.key) continue;
      if (k !== myKey && !admin) continue;
      const js = stableJSON(this._cloudAcc(acc));
      if (S.accounts[k] !== js) (k === myKey ? mine : adm)['accounts/' + k] = JSON.parse(js);
    }
    if ((Number(this.db.nextId) || 0) > (S.nextId || 0)) mine.nextId = Number(this.db.nextId);
    if (admin) {
      for (const k of Object.keys(S.accounts)) if (!this.db.accounts[k] && this.db.deletedKeys[k]) adm['accounts/' + k] = null;
      const dk = this.db.deletedKeys || {};
      if (stableJSON(dk) !== S.deletedKeys) { let rem = {}; try { rem = JSON.parse(S.deletedKeys || '{}') || {}; } catch (_) {} for (const [k, t] of Object.entries(dk)) if (rem[k] !== t) adm['deletedKeys/' + k] = t; }
      const pol = this.getPolicy();
      if (stableJSON(pol) !== S.policy) adm.policy = pol;
      if ((Number(this.db.resetEpoch) || 0) !== (S.resetEpoch || 0)) adm.resetEpoch = Number(this.db.resetEpoch) || 0;
      for (const acc of Object.values(this.db.accounts)) {
        if (!acc || !acc.uid) continue;
        const want = this.isAdmin(acc), have = S.admins[acc.uid] === true;
        if (want !== have) adm['admins/' + acc.uid] = want ? true : null;
      }
    }
    const send = async (upd) => {
      if (!Object.keys(upd).length) return { ok: true };
      const body = Object.assign({}, upd, { updatedAt: Date.now(), v: 26 });
      const r = await fetch(endpoint, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (r.ok) {
        for (const [p, v] of Object.entries(upd)) {
          if (p.startsWith('accounts/')) { const k = p.slice(9); if (v === null) delete S.accounts[k]; else S.accounts[k] = stableJSON(v); }
          else if (p.startsWith('admins/')) { const u = p.slice(7); if (v === null) delete S.admins[u]; else S.admins[u] = v; }
          else if (p === 'nextId') S.nextId = v;
          else if (p === 'policy') S.policy = stableJSON(v);
          else if (p === 'resetEpoch') S.resetEpoch = v;
        }
        if (Object.keys(upd).some(p => p.startsWith('deletedKeys/'))) S.deletedKeys = stableJSON(this.db.deletedKeys || {});
        this._cloudSnap = S;
        return { ok: true };
      }
      return { ok: false, status: r.status, msg: (r.status === 401 || r.status === 403) ? '❌ Écriture refusée par la base (droits insuffisants).' : 'Erreur écriture Cloud (HTTP ' + r.status + ')' };
    };
    // Mon compte d'abord, puis les changements d'admin à part : un refus côté admin ne bloque pas mon profil.
    const r1 = await send(mine);
    const r2 = await send(adm);
    if (!r2.ok && window.BILIBA_LOG) window.BILIBA_LOG.add('alerte', 'Changements admin refusés par la base : ' + r2.msg);
    return r1.ok ? { ok: true } : r1;
  },
  // (v1.3) Connexion Firebase du compte : vérifie le mot de passe chez Google, ou relie à la première
  // connexion un ancien compte (vérifié avec son empreinte locale) à un utilisateur Firebase.
  async _cloudSignIn(acc, pwd) {
    const C = window.CLOUD_AUTH;
    if (!C || !this.getCloudUrl()) return this.verifyAccPwd(acc, pwd) ? { ok: true, local: true } : { ok: false, msg: 'Mot de passe incorrect !' };
    if (acc.uid) {
      const r = await C.signIn(acc.key, acc.authGen || '', pwd);
      if (r.ok) return { ok: true };
      if (r.error === 'NETWORK' && this.verifyAccPwd(acc, pwd)) return { ok: true, offline: true };
      return { ok: false, msg: r.msg || 'Mot de passe incorrect !' };
    }
    if (!this.verifyAccPwd(acc, pwd)) return { ok: false, msg: 'Mot de passe incorrect !' };
    let r = await C.signUp(acc.key, acc.authGen || '', pwd);
    if (!r.ok && r.error === 'EMAIL_EXISTS') r = await C.signIn(acc.key, acc.authGen || '', pwd);
    if (!r.ok && r.error === 'NETWORK') return { ok: true, offline: true };
    if (!r.ok && /EMAIL_EXISTS|INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD/.test(r.error || '')) {
      const gen = Date.now().toString(36);
      r = await C.signUp(acc.key, gen, pwd);
      if (r.ok) acc.authGen = gen;
    }
    if (!r.ok) return { ok: false, msg: r.msg || 'Connexion en ligne impossible.' };
    acc.uid = r.session.uid;
    acc.updatedAt = Date.now();
    return { ok: true, migrated: true };
  },
  showBanAlert(kind, title, desc, reasonText = '') {
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (_) {}
    const ov = BILIBA_UI.byId('hubBannedOverlay');
    if (ov) {
      const ico = BILIBA_UI.byId('hubBanIco');
      const ttl = BILIBA_UI.byId('hubBanTitle');
      const dsc = BILIBA_UI.byId('hubBanDesc');
      const rsn = BILIBA_UI.byId('hubBanReasonBox');
      if (ico) ico.textContent = kind === 'delete' ? '🗑️' : '🚫';
      if (ttl) ttl.textContent = title || 'Compte banni';
      if (dsc) dsc.textContent = desc || '';
      if (rsn) {
        rsn.style.display = reasonText ? 'block' : 'none';
        rsn.textContent = reasonText;
      }
      ov.classList.add('open');
    }
    this.setAuthMsg(title + (reasonText ? (' — ' + reasonText) : ''), 'err');
    if (typeof NET !== 'undefined' && NET.showGlobalToast) {
      NET.showGlobalToast((kind === 'delete' ? '🗑️ ' : '🚫 ') + title + (reasonText ? (' : ' + reasonText) : ''), 'err');
    }
  },
  getPresenceEndpoint(sid = this._presenceId) {
    const base = this.getCloudUrl();
    if (!base || !sid) return '';
    return base + '/arcade_hub_v26/onlineUsers/' + encodeURIComponent(String(sid)) + '.json';
  },
  publishPresence(force = false) {
    if (!window.HUB_LOCK || !window.HUB_LOCK.isUnlocked()) return;
    if (!this.onlineUsers || typeof this.onlineUsers !== 'object') this.onlineUsers = {};
    const act = this.getActive();
    const name = (act && act.name) ? String(act.name).trim().slice(0, 18) : 'Invité';
    const isAdmin = !!(act && this.isAdmin(act)) || /louis/i.test(name);
    let badge = '';
    try { badge = String(localStorage.getItem('biliba_active_badge_v28') || '').slice(0, 24); } catch (_) {}
    const now = Date.now();
    const payload = {
      sid: this._presenceId,
      name,
      key: act ? act.key : null,
      isGuest: !act,
      isAdmin,
      badge,
      elo: act ? Math.round(act.elo || 920) : null,
      game: window.ACTIVE_GAME || 'hub',
      ver: GAME_VERSION,
      inRoom: (typeof NET !== 'undefined' && NET.role !== 'SOLO'),
      // (v1.3) code du salon s'il est PUBLIC (bouton « Rejoindre » de la liste d'amis) ; jamais un salon privé.
      room: (typeof NET !== 'undefined' && NET.role !== 'SOLO' && NET.isPublic && NET.roomCode) ? String(NET.roomCode) : '',
      // (v1.4) ma place dans ce salon (pour « 👁️ Regarder »), et si je suis moi-même spectateur
      rc: (typeof NET !== 'undefined' && NET.isPublic && NET.role === 'HOST') ? 'HOST' : ((typeof NET !== 'undefined' && NET.isPublic && NET.role === 'CLIENT') ? String(NET.clientCid || '') : ''),
      spec: !!(typeof NET !== 'undefined' && NET.role === 'CLIENT' && NET.spectating),
      updatedAt: now
    };
    this.onlineUsers[this._presenceId] = payload;
    if (window.ARCADE_HUB && window.ARCADE_HUB.refreshOnlineUsersUI) window.ARCADE_HUB.refreshOnlineUsersUI();
    const ep = this.getPresenceEndpoint();
    if (ep && (force || !document.hidden)) {
      fetch(ep, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(() => {});
    }
    if (!this._presenceTimer) {
      this._presenceTimer = setInterval(() => {
        if (!document.hidden && window.HUB_LOCK && window.HUB_LOCK.isUnlocked()) this.publishPresence(false);
      }, 12000);
    }
  },
  getInviteEndpoint(targetSid) {
    const base = this.getCloudUrl();
    if (!base || !targetSid) return '';
    return base + '/arcade_hub_v26/invites/' + encodeURIComponent(String(targetSid)) + '.json';
  },
  async sendInviteToOnlineUser(targetSid, roomCode, gameId = 'hub') {
    const ep = this.getInviteEndpoint(targetSid);
    if (!ep || !roomCode) return false;
    const act = this.getActive();
    const from = ((act && act.name) || BILIBA_ME.name || 'Un ami').trim().slice(0, 18) || 'Un ami';
    const payload = {
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      from,
      fromSid: this._presenceId || '',
      roomCode: String(roomCode).trim(),
      game: String(gameId || window.ACTIVE_GAME || 'hub'),
      ts: Date.now()
    };
    try {
      const r = await fetch(ep, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return !!r.ok;
    } catch (_) { return false; }
  },
  clearMyInvite() {
    const ep = this.getInviteEndpoint(this._presenceId);
    if (!ep) return;
    try { fetch(ep, { method: 'DELETE' }).catch(() => {}); } catch (_) {}
  },
  handleIncomingInvite(inv) {
    if (!inv || typeof inv !== 'object' || !inv.roomCode) return;
    if (inv.fromSid && inv.fromSid === this._presenceId) return;
    const age = Date.now() - Number(inv.ts || 0);
    if (age > 65000 || age < -10000) return;
    const iid = String(inv.id || (inv.roomCode + '_' + inv.ts));
    if (this._lastInviteId === iid) return;
    this._lastInviteId = iid;
    if (window.ARCADE_HUB && window.ARCADE_HUB.onIncomingInvite) {
      window.ARCADE_HUB.onIncomingInvite(inv);
    }
  },
  schedulePresence() {
    clearTimeout(this._presenceDebounce);
    this._presenceDebounce = setTimeout(() => this.publishPresence(true), 800);
  },
  removePresence(keepalive = false) {
    if (this._presenceTimer) { clearInterval(this._presenceTimer); this._presenceTimer = null; }
    clearTimeout(this._presenceDebounce);
    if (this.onlineUsers && this._presenceId) delete this.onlineUsers[this._presenceId];
    if (window.ARCADE_HUB && window.ARCADE_HUB.refreshOnlineUsersUI) window.ARCADE_HUB.refreshOnlineUsersUI();
    const ep = this.getPresenceEndpoint();
    if (!ep) return;
    try {
      fetch(ep, { method: 'DELETE', keepalive: !!keepalive }).catch(() => {});
    } catch (_) {}
  },
  _enforceLiveActiveKick(kind, accOrName, reason = '', by = 'un administrateur') {
    this.db.activeKey = null;
    this.impersonatorKey = null;
    this.publishPresence(true);
    this.saveDB();
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (_) {}
    try { if (typeof NET !== 'undefined' && NET.connected) NET.reset(); } catch (_) {}
    try { if (window.ARCADE_HUB && window.ARCADE_HUB.openHub) window.ARCADE_HUB.openHub(false); } catch (_) {}
    const nm = (accOrName && accOrName.name) ? accOrName.name : String(accOrName || 'Ton compte');
    if (kind === 'ban') {
      this.showBanAlert(
        'ban',
        'Compte banni',
        `Le compte "${nm}" a été banni en temps réel par ${by || 'un administrateur'}.`,
        reason ? ('Motif : ' + reason) : 'Accès suspendu.'
      );
    } else {
      this.showBanAlert(
        'delete',
        'Compte supprimé',
        `Le compte "${nm}" a été supprimé par ${by || 'un administrateur'}.`,
        ''
      );
    }
    this.renderAll();
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshAll();
  },
  startCloudStream() {
    const base = this.getCloudUrl();
    if (!base || typeof EventSource === 'undefined') return;
    if (this._cloudES && this._cloudESUrl === base) return;
    this.stopCloudStream();
    try {
      const es = new EventSource(base + '/arcade_hub_v26.json');
      this._cloudES = es;
      this._cloudESUrl = base;
      this._sseConnected = false;
      const handleEvent = (e) => {
        this._sseConnected = true;
        try {
          const msg = JSON.parse(e.data);
          if (!msg || typeof msg !== 'object') return;
          if (msg.path === '/' && msg.data && typeof msg.data === 'object') {
            this.mergeCloudPayload(msg.data);
            if (msg.data.invites && this._presenceId && msg.data.invites[this._presenceId]) {
              this.handleIncomingInvite(msg.data.invites[this._presenceId]);
            }
            this.saveDB();
            this.renderAll();
            if (window.ARCADE_HUB) window.ARCADE_HUB.refreshAll();
          } else if (msg.path === '/invites') {
            if (msg.data && typeof msg.data === 'object' && this._presenceId && msg.data[this._presenceId]) {
              this.handleIncomingInvite(msg.data[this._presenceId]);
            }
          } else if (msg.path && msg.path.startsWith('/invites/')) {
            const parts = msg.path.split('/').filter(Boolean);
            const targetSid = parts[1];
            if (targetSid && targetSid === this._presenceId && msg.data && typeof msg.data === 'object') {
              this.handleIncomingInvite(msg.data);
            }
          } else if (msg.path === '/publicRooms') {
            this.publicRooms = (msg.data && typeof msg.data === 'object') ? msg.data : {};
            if (window.ARCADE_HUB && window.ARCADE_HUB.refreshPublicRoomsUI) window.ARCADE_HUB.refreshPublicRoomsUI();
          } else if (msg.path && msg.path.startsWith('/publicRooms/')) {
            const parts = msg.path.split('/').filter(Boolean);
            const rCode = parts[1];
            if (rCode) {
              if (!this.publicRooms || typeof this.publicRooms !== 'object') this.publicRooms = {};
              if (parts.length === 2) {
                if (msg.data && typeof msg.data === 'object') this.publicRooms[rCode] = msg.data;
                else delete this.publicRooms[rCode];
              } else if (parts.length === 3 && this.publicRooms[rCode]) {
                this.publicRooms[rCode][parts[2]] = msg.data;
              }
              if (window.ARCADE_HUB && window.ARCADE_HUB.refreshPublicRoomsUI) window.ARCADE_HUB.refreshPublicRoomsUI();
            }
          } else if (msg.path === '/records') {
            this.globalRecords = (msg.data && typeof msg.data === 'object') ? msg.data : { tt: {}, bp: {} };
            if (window.ARCADE_HUB && window.ARCADE_HUB.refreshLeaderboardUI) window.ARCADE_HUB.refreshLeaderboardUI();
          } else if (msg.path && msg.path.startsWith('/records/')) {
            const parts = msg.path.split('/').filter(Boolean); // ['records', game, ...sub]
            if (!this.globalRecords || typeof this.globalRecords !== 'object') this.globalRecords = { tt: {}, bp: {} };
            if (parts.length === 2) {
              this.globalRecords[parts[1]] = (msg.data && typeof msg.data === 'object') ? msg.data : {};
            } else if (parts.length === 3) {
              if (!this.globalRecords[parts[1]] || typeof this.globalRecords[parts[1]] !== 'object') this.globalRecords[parts[1]] = {};
              if (msg.data === null) delete this.globalRecords[parts[1]][parts[2]];
              else this.globalRecords[parts[1]][parts[2]] = msg.data;
            } else if (parts.length === 4) {
              if (!this.globalRecords[parts[1]] || typeof this.globalRecords[parts[1]] !== 'object') this.globalRecords[parts[1]] = {};
              if (!this.globalRecords[parts[1]][parts[2]] || typeof this.globalRecords[parts[1]][parts[2]] !== 'object') this.globalRecords[parts[1]][parts[2]] = {};
              if (msg.data === null) delete this.globalRecords[parts[1]][parts[2]][parts[3]];
              else this.globalRecords[parts[1]][parts[2]][parts[3]] = msg.data;
            }
            if (window.ARCADE_HUB && window.ARCADE_HUB.refreshLeaderboardUI) window.ARCADE_HUB.refreshLeaderboardUI();
            if (window.BILIBA_PLUGINS && window.BILIBA_PLUGINS.pushRecords) window.BILIBA_PLUGINS.pushRecords();
          } else if (msg.path === '/onlineUsers') {
            this.onlineUsers = (msg.data && typeof msg.data === 'object') ? msg.data : {};
            if (window.HUB_LOCK && window.HUB_LOCK.isUnlocked() && this._presenceId && !this.onlineUsers[this._presenceId]) {
              this.publishPresence(false);
            }
            if (window.ARCADE_HUB) {
              if (window.ARCADE_HUB.refreshOnlineUsersUI) window.ARCADE_HUB.refreshOnlineUsersUI();
              if (window.ARCADE_HUB.refreshAdminUI) window.ARCADE_HUB.refreshAdminUI();
            }
          } else if (msg.path && msg.path.startsWith('/onlineUsers/')) {
            const parts = msg.path.split('/').filter(Boolean);
            const sid = parts[1];
            if (sid) {
              if (!this.onlineUsers || typeof this.onlineUsers !== 'object') this.onlineUsers = {};
              if (parts.length === 2) {
                if (msg.data && typeof msg.data === 'object') {
                  this.onlineUsers[sid] = (e.type === 'patch' && this.onlineUsers[sid])
                    ? { ...this.onlineUsers[sid], ...msg.data }
                    : msg.data;
                } else {
                  delete this.onlineUsers[sid];
                }
              } else if (parts.length === 3 && this.onlineUsers[sid]) {
                this.onlineUsers[sid][parts[2]] = msg.data;
              }
              if (window.ARCADE_HUB) {
                if (window.ARCADE_HUB.refreshOnlineUsersUI) window.ARCADE_HUB.refreshOnlineUsersUI();
                if (window.ARCADE_HUB.refreshAdminUI) window.ARCADE_HUB.refreshAdminUI();
              }
            }
          } else {
            // Sub-path update (e.g. /accounts/xxx/banned or /policy) -> fetch fresh snapshot immediately!
            this.syncCloud(false);
          }
        } catch (_) {}
      };
      es.addEventListener('put', handleEvent);
      es.addEventListener('patch', handleEvent);
      es.addEventListener('open', () => { this._sseConnected = true; });
      es.onerror = () => { this._sseConnected = false; };
    } catch (_) {
      this._sseConnected = false;
    }
  },
  stopCloudStream() {
    if (this._cloudES) {
      try { this._cloudES.close(); } catch (_) {}
      this._cloudES = null;
      this._cloudESUrl = '';
      this._sseConnected = false;
    }
  },
  mergeCloudPayload(remote) {
    if (!remote || typeof remote !== 'object') return;
    this.ensureSchema();
    this._snapFromRemote(remote);
    const prevActiveKey = this.db.activeKey;
    const prevAcc = prevActiveKey ? this.db.accounts[prevActiveKey] : null;
    const prevName = prevAcc ? prevAcc.name : prevActiveKey;
    const prevRole = prevAcc ? prevAcc.role : null;
    const wasImpersonating = !!this.impersonatorKey;

    const remEpoch = Number(remote.resetEpoch) || 0;
    if (remEpoch > (Number(this.db.resetEpoch) || 0)) {
      this.db.resetEpoch = remEpoch;
      this.db.activeKey = null;
      this.impersonatorKey = null;
      this.db.accounts = {};
      this.db.leaderboard = {};
      this.db.deletedKeys = {};
      this.db.nextId = 1;
    }
    // 1. Merge deletion tombstones first so deleted accounts never resurrect!
    const remDel = (remote.deletedKeys && typeof remote.deletedKeys === 'object') ? remote.deletedKeys : {};
    for (const [dk, dAt] of Object.entries(remDel)) {
      const ts = Number(dAt) || 0;
      if (!this.db.deletedKeys[dk] || ts > this.db.deletedKeys[dk]) {
        this.db.deletedKeys[dk] = ts;
      }
    }
    let activeWasDeleted = false;
    for (const [dk, dAt] of Object.entries(this.db.deletedKeys)) {
      const la = this.db.accounts[dk];
      if (la && la.id !== 1 && (la.createdAt || 0) <= dAt) {
        if (prevActiveKey === dk && !wasImpersonating) activeWasDeleted = true;
        if (this.db.activeKey === dk) this.db.activeKey = null;
        delete this.db.accounts[dk];
        delete this.db.leaderboard[dk];
      }
    }
    // 2. Merge remote accounts
    const remAccs = (remote.accounts && typeof remote.accounts === 'object') ? remote.accounts : {};
    for (const [k, ra] of Object.entries(remAccs)) {
      if (!ra || !ra.key || !ra.name) continue;
      const delAt = this.db.deletedKeys[k] || 0;
      if (ra.id !== 1 && delAt > (ra.createdAt || 0)) continue;
      const la = this.db.accounts[k];
      if (!la) {
        this.db.accounts[k] = { ...ra, source: 'CLOUD' };
      } else {
        const rUpd = ra.updatedAt || ra.lastLoginAt || ra.createdAt || 0;
        const lUpd = la.updatedAt || la.lastLoginAt || la.createdAt || 0;
        if (rUpd >= lUpd) {
          this.db.accounts[k] = { ...la, ...ra, settings: la.settings || ra.settings };
        }
      }
    }
    if (typeof remote.nextId === 'number' && remote.nextId > this.db.nextId) {
      this.db.nextId = remote.nextId;
    }
    if (remote.policy && typeof remote.policy === 'object') {
      this.applyRemotePolicy(remote.policy);
    }
    if ('publicRooms' in remote) {
      this.publicRooms = (remote.publicRooms && typeof remote.publicRooms === 'object') ? remote.publicRooms : {};
    }
    if ('onlineUsers' in remote) {
      const prevMine = (this.onlineUsers && this._presenceId && this.onlineUsers[this._presenceId]) ? this.onlineUsers[this._presenceId] : null;
      this.onlineUsers = (remote.onlineUsers && typeof remote.onlineUsers === 'object') ? { ...remote.onlineUsers } : {};
      if (prevMine && !this.onlineUsers[this._presenceId] && window.HUB_LOCK && window.HUB_LOCK.isUnlocked()) {
        this.onlineUsers[this._presenceId] = prevMine;
      }
    }
    if ('records' in remote && remote.records && typeof remote.records === 'object') {
      this.globalRecords = remote.records;
      if (window.BILIBA_PLUGINS && window.BILIBA_PLUGINS.pushRecords) window.BILIBA_PLUGINS.pushRecords();
    }
    this.ensureSchema();

    // 3. INSTANT LIVE ENFORCEMENT on currently logged-in user (ZERO reload needed!)
    if (prevActiveKey && !wasImpersonating) {
      const nowAcc = this.db.accounts[prevActiveKey];
      if (nowAcc && nowAcc.banned) {
        this._enforceLiveActiveKick('ban', nowAcc, nowAcc.banReason || '', nowAcc.bannedBy || 'un administrateur');
      } else if (activeWasDeleted || (!nowAcc && this.db.deletedKeys[prevActiveKey])) {
        this._enforceLiveActiveKick('delete', prevName, '', 'un administrateur');
      } else if (nowAcc && prevRole && nowAcc.role !== prevRole) {
        if (typeof NET !== 'undefined' && NET.showGlobalToast) {
          NET.showGlobalToast(nowAcc.role === 'admin' ? '👑 Vous avez reçu le rôle Administrateur !' : '👤 Votre rôle a été mis à jour.', 'ok');
        }
      }
    } else if (!this.db.activeKey && this.getPolicy().requireAccountToPlay && window.ACTIVE_GAME && window.ACTIVE_GAME !== 'hub') {
      if (window.ARCADE_HUB && window.ARCADE_HUB.openHub) window.ARCADE_HUB.openHub(false);
    }
  },

  loadDB() {
    // Le cœur charge la base au démarrage (core/api.js). Un jeu qui la redemande
    // (CS:Source à son ouverture) ne fait que réappliquer ses réglages et réafficher.
    if (this._dbLoaded) {
      const a = this.getActive();
      if (a) applySettingsObj(a.settings, false);
      this.renderAll();
      return;
    }
    this._dbLoaded = true;
    try {
      const raw = localStorage.getItem(ACCOUNTS_DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.db = {
          nextId: parsed.nextId || 1,
          resetEpoch: Number(parsed.resetEpoch) || 0,
          activeKey: parsed.activeKey || null,
          accounts: parsed.accounts || {},
          leaderboard: parsed.leaderboard || {},
          deletedKeys: parsed.deletedKeys || {},
          cloudUrl: parsed.cloudUrl || ''
        };
      }
    } catch (_) {}
    this.ensureSchema();
    const act = this.getActive();
    if (act) {
      applySettingsObj(act.settings, false);
      BILIBA_ME.name = act.name;
      const ni = BILIBA_UI.byId('nickInput');
      if (ni) ni.value = act.name;
    }
    this.renderAll();
    if (this.getCloudUrl()) {
      this.syncCloud(false);
      this.startCloudStream();
      if (!this._cloudPollTimer) {
        this._cloudPollTimer = setInterval(() => {
          if (this.getCloudUrl() && !document.hidden && !this._sseConnected) this.syncCloud(false);
        }, 3000);
      }
      if (!this._pubPruneTimer) {
        this._pubPruneTimer = setInterval(() => {
          if (window.ARCADE_HUB && window.ARCADE_HUB.refreshPublicRoomsUI) window.ARCADE_HUB.refreshPublicRoomsUI();
          if (window.ARCADE_HUB && window.ARCADE_HUB.refreshOnlineUsersUI) window.ARCADE_HUB.refreshOnlineUsersUI();
        }, 10000);
      }
    }
  },

  saveDB(isMatchEnd = false) {
    try { localStorage.setItem(ACCOUNTS_DB_KEY, JSON.stringify(this.db)); } catch (_) {}
    if (typeof PROFILE_AUTO_SYNC !== 'undefined') PROFILE_AUTO_SYNC.scheduleWrite(isMatchEnd);
  },

  getActive() {
    return (this.db.activeKey && this.db.accounts[this.db.activeKey]) || null;
  },

  normKey(name) {
    return (name || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  },

  makePublicCard(acc) {
    if (!acc) return null;
    const st = acc.stats || {};
    return {
      id: acc.id || 0,
      key: acc.key, name: acc.name,
      role: acc.id === 1 ? 'admin' : (acc.role || 'player'),
      banned: !!acc.banned,
      banReason: acc.banReason || '',
      elo: Math.round(acc.elo || 920),
      fgCrowns: acc.fgCrowns || 0,
      fgQuals: acc.fgQuals || 0,
      createdAt: acc.createdAt || Date.now(),
      kills: st.kills || 0, deaths: st.deaths || 0, hs: st.hs || 0, wb: st.wb || 0,
      mvps: st.mvps || 0, wins: st.wins || 0, matches: st.matches || 0,
      plants: st.plants || 0, defuses: st.defuses || 0, updatedAt: Date.now()
    };
  },

  getPublicProfile() {
    const act = this.getActive();
    if (act) return this.makePublicCard(act);
    const nm = (BILIBA_ME.name || 'Vous').trim() || 'Vous';
    return { id: 0, key: 'guest_' + this.normKey(nm), name: nm, role: 'player', banned: false, elo: 920, kills: 0, deaths: 0, hs: 0, wb: 0, mvps: 0, wins: 0, matches: 0, isGuest: true };
  },

  upsertLeaderboard(pub, source = 'LOCAL') {
    if (!pub || !pub.key || pub.isGuest) return;
    const existing = this.db.leaderboard[pub.key];
    if (existing && existing.source === 'LOCAL' && source === 'P2P') return;
    this.db.leaderboard[pub.key] = { ...pub, source };
    this.saveDB();
    this.renderLeaderboard();
  },

  upsertRemoteAccount(pub, peerCid = null) {
    if (!pub || !pub.key || pub.isGuest) return null;
    if (peerCid) this.onlinePeers.set(pub.key, peerCid);
    const ex = this.db.accounts[pub.key];
    if (ex) {
      // Preserve local admin-controlled ban/role/id while updating live stats
      ex.name = pub.name || ex.name;
      ex.elo = typeof pub.elo === 'number' ? pub.elo : ex.elo;
      ex.fgCrowns = Math.max(ex.fgCrowns || 0, pub.fgCrowns || 0);
      ex.fgQuals = Math.max(ex.fgQuals || 0, pub.fgQuals || 0);
      ex.lastLoginAt = Date.now();
      if (pub.role === 'admin' && ex.source === 'P2P') ex.role = 'admin';
      if (ex.stats) {
        ex.stats.kills = Math.max(ex.stats.kills || 0, pub.kills || 0);
        ex.stats.deaths = Math.max(ex.stats.deaths || 0, pub.deaths || 0);
        ex.stats.wins = Math.max(ex.stats.wins || 0, pub.wins || 0);
        ex.stats.matches = Math.max(ex.stats.matches || 0, pub.matches || 0);
      }
      this.saveDB();
      if (window.ARCADE_HUB && window.ARCADE_HUB.refreshAdminUI) window.ARCADE_HUB.refreshAdminUI();
      return ex;
    }
    // New remote player discovered in the P2P room -> register in Admin's account list!
    const newId = this.db.nextId++;
    const rec = {
      id: newId,
      key: pub.key,
      name: pub.name || pub.key,
      role: newId === 1 ? 'admin' : (pub.role === 'admin' ? 'admin' : 'player'),
      pwdSalt: '',
      pwdHash: '',
      banned: false,
      banReason: '',
      bannedAt: 0,
      bannedBy: '',
      elo: Math.round(pub.elo || 920),
      fgCrowns: pub.fgCrowns || 0,
      fgQuals: pub.fgQuals || 0,
      createdAt: pub.createdAt || Date.now(),
      lastLoginAt: Date.now(),
      updatedAt: Date.now(),
      source: 'P2P',
      stats: {
        kills: pub.kills || 0, deaths: pub.deaths || 0, hs: pub.hs || 0, wb: pub.wb || 0,
        mvps: pub.mvps || 0, wins: pub.wins || 0, matches: pub.matches || 0,
        plants: pub.plants || 0, defuses: pub.defuses || 0
      },
      history: [],
      settings: { name: pub.name || pub.key }
    };
    this.db.accounts[pub.key] = rec;
    this.ensureSchema();
    this.saveDB();
    if (window.ARCADE_HUB && window.ARCADE_HUB.refreshAdminUI) window.ARCADE_HUB.refreshAdminUI();
    return rec;
  },

  setAuthMsg(text, cls = '') {
    const el = BILIBA_UI.byId('authStatus');
    if (el) {
      el.style.display = text ? 'block' : 'none';
      el.textContent = text;
      el.className = 'p2p-status' + (cls ? ' ' + cls : '');
    }
    const hel = BILIBA_UI.byId('hubAcctStatus');
    if (hel) {
      hel.style.display = text ? 'block' : 'none';
      hel.textContent = text;
      hel.className = 'hub-status-msg' + (cls ? ' ' + cls : '');
    }
  },

  async createAccount(rawName, rawPwd, rawPwdConfirm) {
    this.ensureSchema();
    const pol = this.getPolicy();
    if (!pol.allowRegistration && !this.isSessionAdmin()) {
      this.setAuthMsg('🚫 Les inscriptions sont actuellement désactivées par un administrateur.', 'err');
      return false;
    }
    const name = (rawName || '').trim().slice(0, 16);
    const key = this.normKey(name);
    const pwd = String(rawPwd || '');
    if (key.length < 2) { this.setAuthMsg('❌ Pseudo invalide (min. 2 lettres ou chiffres, sans email).', 'err'); return false; }
    if (pwd.length < 4) { this.setAuthMsg('❌ Choisis un mot de passe d\'au moins 4 caractères.', 'err'); return false; }
    if (rawPwdConfirm !== undefined && pwd !== String(rawPwdConfirm)) {
      this.setAuthMsg('❌ Les deux mots de passe ne correspondent pas.', 'err');
      return false;
    }
    if (this.db.accounts[key]) {
      this.setAuthMsg(`❌ Le pseudo "${name}" est déjà pris ! Utilise l'onglet Connexion.`, 'err');
      return false;
    }
    // (v1.3) Utilisateur Firebase Authentication du compte (mot de passe vérifié par Google).
    let cloudUid = null, authGen = '';
    const C = window.CLOUD_AUTH;
    if (C && this.getCloudUrl()) {
      let r = await C.signUp(key, '', pwd);
      if (!r.ok && r.error === 'EMAIL_EXISTS') { authGen = Date.now().toString(36); r = await C.signUp(key, authGen, pwd); }
      if (!r.ok && r.error !== 'NETWORK') { this.setAuthMsg('❌ ' + (r.msg || 'Création du compte en ligne impossible.'), 'err'); return false; }
      if (r.ok) cloudUid = r.session.uid; else authGen = '';
      if (this.db.accounts[key]) { this.setAuthMsg(`❌ Le pseudo "${name}" est déjà pris ! Utilise l'onglet Connexion.`, 'err'); return false; }
    }

    const assignedId = this.db.nextId++;
    const isFirst = (assignedId === 1);
    const salt = this._randHex(16);
    const pwdHash = this._hashPwd(pwd, salt);

    BILIBA_ME.name = name;
    const ni = BILIBA_UI.byId('nickInput'); if (ni) ni.value = name;
    const acc = {
      id: assignedId,
      key,
      name,
      role: isFirst ? 'admin' : 'player',
      pwdSalt: salt,
      pwdHash,
      banned: false,
      banReason: '',
      bannedAt: 0,
      bannedBy: '',
      elo: 920,
      fgCrowns: 0,
      fgQuals: 0,
      createdAt: Date.now(),
      lastLoginAt: Date.now(),
      updatedAt: Date.now(),
      source: 'LOCAL',
      stats: { kills: 0, deaths: 0, hs: 0, wb: 0, mvps: 0, wins: 0, matches: 0, plants: 0, defuses: 0 },
      history: [],
      settings: collectCurrentSettings(),
    };
    if (cloudUid) acc.uid = cloudUid;
    if (authGen) acc.authGen = authGen;
    this.impersonatorKey = null;
    this.db.accounts[key] = acc;
    this.db.activeKey = key;
    this.upsertLeaderboard(this.makePublicCard(acc), 'LOCAL');
    this.saveDB();
    const pi = BILIBA_UI.byId('authPinInput'); if (pi) pi.value = '';
    this.setAuthMsg(
      isFirst
        ? `👑 Compte Fondateur "${name}" créé ! Tu es Administrateur avec la Couronne.`
        : `✅ Compte "${name}" créé et connecté !`,
      'ok'
    );
    this.renderAll();
    this.publishPresence(true);
    if (typeof NET !== 'undefined' && NET.connected) NET.syncMyProfile();
    if (this.getCloudUrl()) this.syncCloud(true);
    return true;
  },

  async login(rawName, rawPwd) {
    this.ensureSchema();
    const name = (rawName || '').trim().slice(0, 16);
    const key = this.normKey(name);
    const acc = this.db.accounts[key];
    if (!acc) { this.setAuthMsg(`❌ Compte "${name}" introuvable. Crée-le dans l'onglet « Créer un compte » !`, 'err'); return false; }
    if (acc.banned) {
      this.setAuthMsg(`🚫 Compte banni par ${acc.bannedBy || 'un Administrateur'}${acc.banReason ? ' : ' + acc.banReason : ''}.`, 'err');
      return false;
    }
    const auth = await this._cloudSignIn(acc, rawPwd);
    if (!auth.ok) {
      this.setAuthMsg('❌ ' + (auth.msg || 'Mot de passe incorrect !'), 'err');
      return false;
    }

    this.impersonatorKey = null;
    this.db.activeKey = key;
    acc.lastLoginAt = Date.now();
    applySettingsObj(acc.settings, true);
    BILIBA_ME.name = acc.name;
    const ni = BILIBA_UI.byId('nickInput'); if (ni) ni.value = acc.name;
    syncSettingsUI();
    this.upsertLeaderboard(this.makePublicCard(acc), 'LOCAL');
    this.saveDB();
    const pi = BILIBA_UI.byId('authPinInput'); if (pi) pi.value = '';
    this.setAuthMsg(this.isAdmin(acc) ? `👑 Connecté en tant qu'Administrateur (${acc.name}) !` : `✅ Connecté : ${acc.name}`, 'ok');
    this.renderAll();
    this.publishPresence(true);
    if (typeof NET !== 'undefined' && NET.connected) NET.syncMyProfile();
    if (this.getCloudUrl()) this.syncCloud(true);
    return true;
  },

  logout() {
    this.impersonatorKey = null;
    this.db.activeKey = null;
    if (window.CLOUD_AUTH) window.CLOUD_AUTH.signOut();
    BILIBA_ME.name = 'Invité';
    const ni = BILIBA_UI.byId('nickInput'); if (ni) ni.value = 'Invité';
    const hni = BILIBA_UI.byId('hubNickInput'); if (hni) hni.value = 'Invité';
    this.saveDB();
    this.setAuthMsg('Déconnecté. Vous jouez en mode Invité.', '');
    this.renderAll();
    this.publishPresence(true);
  },

  async changeOwnPassword(currPwd, newPwd) {
    const act = this.getActive();
    if (!act) return { ok: false, msg: '❌ Aucun compte connecté.' };
    if (String(newPwd || '').length < 4) {
      return { ok: false, msg: '❌ Le nouveau mot de passe doit faire au moins 4 caractères.' };
    }
    const C = window.CLOUD_AUTH;
    if (act.uid && C && this.getCloudUrl()) {
      if (this.impersonatorKey) {
        // Un admin ne peut pas changer le mot de passe Google d'un autre : le compte sera relié à nouveau
        // (avec ce mot de passe) à la prochaine connexion du joueur.
        delete act.uid; act.authGen = Date.now().toString(36);
      } else {
        const r = await C.signIn(act.key, act.authGen || '', currPwd);
        if (!r.ok) return { ok: false, msg: '❌ ' + (r.error === 'INVALID_LOGIN_CREDENTIALS' ? 'Mot de passe actuel incorrect.' : r.msg) };
        const u = await C.setPassword(newPwd);
        if (!u.ok) return { ok: false, msg: '❌ ' + u.msg };
      }
    } else if (!this.impersonatorKey && !this.verifyAccPwd(act, currPwd)) {
      return { ok: false, msg: '❌ Mot de passe actuel incorrect.' };
    }
    act.pwdSalt = this._randHex(16);
    act.pwdHash = this._hashPwd(newPwd, act.pwdSalt);
    delete act.pinHash;
    act.updatedAt = Date.now();
    this.saveDB();
    if (this.getCloudUrl()) this.syncCloud(true);
    return { ok: true, msg: '✅ Mot de passe de ton compte mis à jour !' };
  },

  // --- ADMIN CONTROLS (ID #1 Founder & Promoted Admins ONLY) ---
  _broadcastAdminAction(ev) {
    if (typeof NET === 'undefined' || !NET.connected) return;
    const actor = this.getImpersonator() || this.getActive();
    const payload = {
      type: 'ADMIN_ACTION',
      ...ev,
      by: actor ? actor.name : 'Admin',
      fromId: actor ? actor.id : 1,
      fromRole: 'admin'
    };
    if (NET.role === 'HOST') NET.broadcastEvent(payload);
    else if (NET.role === 'CLIENT') NET.sendEvent(payload);
  },

  adminListAccounts() {
    if (!this.isSessionAdmin()) return [];
    this.ensureSchema();
    const onlineKeys = new Set();
    if (this.onlineUsers && typeof this.onlineUsers === 'object') {
      const now = Date.now();
      for (const u of Object.values(this.onlineUsers)) {
        if (u && u.key && (now - (Number(u.updatedAt) || 0)) <= 35000) onlineKeys.add(u.key);
      }
    }
    if (typeof NET !== 'undefined' && NET.connected) {
      const act = this.getActive();
      if (act) onlineKeys.add(act.key);
      if (NET.role === 'HOST' && NET.peers) {
        for (const p of NET.peers.values()) {
          if (p.profile && p.profile.key) onlineKeys.add(p.profile.key);
        }
      } else if (NET.role === 'CLIENT' && Array.isArray(NET.clientLobbyPlayers)) {
        for (const lp of NET.clientLobbyPlayers) {
          const k = this.normKey(lp.name);
          if (k) onlineKeys.add(k);
        }
      }
    }
    return Object.values(this.db.accounts)
      .sort((a, b) => (a.id || 999999) - (b.id || 999999))
      .map(a => ({
        id: a.id,
        key: a.key,
        name: a.name,
        role: a.id === 1 ? 'admin' : (a.role || 'player'),
        isFounder: a.id === 1,
        isAdmin: this.isAdmin(a),
        banned: !!a.banned,
        banReason: a.banReason || '',
        bannedBy: a.bannedBy || '',
        elo: Math.round(a.elo || 920),
        rank: getRankInfo(a.elo || 920),
        stats: { ...(a.stats || {}) },
        fgCrowns: a.fgCrowns || 0,
        fgQuals: a.fgQuals || 0,
        createdAt: a.createdAt || 0,
        lastLoginAt: a.lastLoginAt || 0,
        source: a.source || 'LOCAL',
        isOnline: onlineKeys.has(a.key),
        isActive: this.db.activeKey === a.key
      }));
  },

  adminAccessAccount(targetKey) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const target = this.db.accounts[targetKey];
    if (!target) return { ok: false, msg: '❌ Compte introuvable.' };
    if (!this.impersonatorKey) {
      const cur = this.getActive();
      if (cur && cur.key !== targetKey) this.impersonatorKey = cur.key;
    } else if (this.impersonatorKey === targetKey) {
      this.impersonatorKey = null;
    }
    this.db.activeKey = target.key;
    applySettingsObj(target.settings, true);
    BILIBA_ME.name = target.name;
    const ni = BILIBA_UI.byId('nickInput'); if (ni) ni.value = target.name;
    syncSettingsUI();
    this.saveDB();
    this.renderAll();
    this.publishPresence(true);
    if (typeof NET !== 'undefined' && NET.connected) NET.syncMyProfile();
    return { ok: true, msg: `🕵️ Accès Admin ouvert sur le compte "${target.name}".` };
  },

  adminStopImpersonate() {
    if (!this.impersonatorKey) return false;
    const orig = this.db.accounts[this.impersonatorKey];
    this.impersonatorKey = null;
    if (orig) {
      this.db.activeKey = orig.key;
      applySettingsObj(orig.settings, true);
      BILIBA_ME.name = orig.name;
      const ni = BILIBA_UI.byId('nickInput'); if (ni) ni.value = orig.name;
      syncSettingsUI();
    }
    this.saveDB();
    this.renderAll();
    this.publishPresence(true);
    if (typeof NET !== 'undefined' && NET.connected) NET.syncMyProfile();
    return true;
  },

  adminSetRole(targetKey, newRole) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const target = this.db.accounts[targetKey];
    if (!target) return { ok: false, msg: '❌ Compte introuvable.' };
    if (target.id === 1 && newRole !== 'admin') {
      return { ok: false, msg: '👑 Impossible de retirer le rôle Admin au Fondateur !' };
    }
    target.role = (newRole === 'admin') ? 'admin' : 'player';
    target.updatedAt = Date.now();
    this.upsertLeaderboard(this.makePublicCard(target), target.source || 'LOCAL');
    this.saveDB();
    this._broadcastAdminAction({ action: 'SET_ROLE', targetKey: target.key, role: target.role });
    if (this.getCloudUrl()) this.syncCloud(true);
    this.renderAll();
    return { ok: true, msg: target.role === 'admin' ? `👑 ${target.name} est maintenant Administrateur !` : `👤 ${target.name} est repassé Joueur.` };
  },

  adminSetBan(targetKey, banned, reason = '') {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const target = this.db.accounts[targetKey];
    if (!target) return { ok: false, msg: '❌ Compte introuvable.' };
    if (target.id === 1) {
      return { ok: false, msg: '👑 Impossible de bannir le Fondateur !' };
    }
    const actor = this.getImpersonator() || this.getActive();
    target.banned = !!banned;
    target.banReason = banned ? String(reason || 'Décision Administrateur').slice(0, 120) : '';
    target.bannedAt = banned ? Date.now() : 0;
    target.bannedBy = banned ? (actor ? actor.name : 'Admin') : '';
    target.updatedAt = Date.now();
    if (banned && this.db.activeKey === target.key && !this.impersonatorKey) {
      this.db.activeKey = null;
    }
    this.saveDB();
    this._broadcastAdminAction({ action: banned ? 'BAN' : 'UNBAN', targetKey: target.key, reason: target.banReason });
    if (banned && typeof NET !== 'undefined' && NET.role === 'HOST' && NET.peers) {
      for (const [cid, p] of NET.peers.entries()) {
        if (p.profile && p.profile.key === target.key) {
          setTimeout(() => { try { p.dc && p.dc.close(); p.pc && p.pc.close(); } catch (_) {} }, 250);
        }
      }
    }
    if (this.getCloudUrl()) this.syncCloud(true);
    this.renderAll();
    return { ok: true, msg: banned ? `🚫 Compte "${target.name}" banni.` : `✅ Compte "${target.name}" débanni.` };
  },

  adminDeleteAccount(targetKey) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const target = this.db.accounts[targetKey];
    if (!target) return { ok: false, msg: '❌ Compte introuvable.' };
    if (target.id === 1) {
      return { ok: false, msg: '👑 Impossible de supprimer le Fondateur !' };
    }
    const nm = target.name;
    if (this.db.activeKey === targetKey) {
      if (this.impersonatorKey) this.adminStopImpersonate();
      else this.db.activeKey = null;
    }
    delete this.db.accounts[targetKey];
    delete this.db.leaderboard[targetKey];
    if (!this.db.deletedKeys) this.db.deletedKeys = {};
    this.db.deletedKeys[targetKey] = Date.now();
    this.saveDB();
    this._broadcastAdminAction({ action: 'DELETE', targetKey });
    if (typeof NET !== 'undefined' && NET.role === 'HOST' && NET.peers) {
      for (const [cid, p] of NET.peers.entries()) {
        if (p.profile && p.profile.key === targetKey) {
          setTimeout(() => { try { p.dc && p.dc.close(); p.pc && p.pc.close(); } catch (_) {} }, 250);
        }
      }
    }
    if (this.getCloudUrl()) this.syncCloud(true);
    this.renderAll();
    return { ok: true, msg: `🗑️ Compte "${nm}" supprimé définitivement.` };
  },

  adminUpdateAccount(targetKey, patch = {}) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const target = this.db.accounts[targetKey];
    if (!target) return { ok: false, msg: '❌ Compte introuvable.' };
    // (v1.8) Nom affiché, qualifications, records et parties par jeu (le pseudo de CONNEXION ne change pas : c'est la clé du compte)
    if (typeof patch.name === 'string') {
      const nm = patch.name.trim().replace(/[<>]/g, '').slice(0, 16);
      if (nm.length < 2) return { ok: false, msg: '❌ Nom trop court (2 caractères minimum).' };
      const nk = this.normKey(nm);
      const clash = Object.values(this.db.accounts).find(a => a && a.key !== target.key && (a.key === nk || this.normKey(a.name) === nk));
      if (clash) return { ok: false, msg: `❌ Le nom « ${nm} » est déjà pris par un autre compte.` };
      target.name = nm;
    }
    if (typeof patch.elo === 'number' && isFinite(patch.elo)) {
      target.elo = Math.max(500, Math.min(5000, Math.round(patch.elo)));
    }
    if (typeof patch.fgCrowns === 'number' && isFinite(patch.fgCrowns)) {
      target.fgCrowns = Math.max(0, Math.round(patch.fgCrowns));
    }
    // (v1.8) qualifications, records et parties par jeu (voir plus bas le nom affiché)
    const num = (v, lo, hi) => (typeof v === 'number' && isFinite(v)) ? Math.max(lo, Math.min(hi, v)) : null;
    if (num(patch.fgQuals, 0, 1e6) !== null) target.fgQuals = Math.round(patch.fgQuals);
    const R = patch.records;
    if (R && typeof R === 'object') {
      if (R.tt && typeof R.tt === 'object') {
        if (!target.ttRecords || typeof target.ttRecords !== 'object') target.ttRecords = {};
        for (const [tid, v] of Object.entries(R.tt)) {
          if (!/^[a-z0-9_-]{1,24}$/i.test(tid)) continue;
          if (v === null) delete target.ttRecords[tid];
          else if (num(v, 1, 36000) !== null) target.ttRecords[tid] = { ...(target.ttRecords[tid] || {}), time: v, at: Date.now() };
        }
      }
      if ('bp' in R) {
        if (R.bp === null) target.bpBest = null;
        else if (num(R.bp, 1, 36000) !== null) target.bpBest = { ...(target.bpBest || { players: 1 }), time: R.bp, at: Date.now() };
      }
      if (R.pc && typeof R.pc === 'object') {
        if (!target.pcRecords || typeof target.pcRecords !== 'object') target.pcRecords = {};
        for (const [kid, v] of Object.entries(R.pc)) {
          if (!/^[a-z0-9_-]{1,24}$/i.test(kid)) continue;
          if (v === null) { delete target.pcRecords[kid]; continue; }
          if (!v || typeof v !== 'object') continue;
          const sc = num(v.score, 0, 1e7), st = num(v.stars, 0, 3);
          target.pcRecords[kid] = { ...(target.pcRecords[kid] || {}), score: sc !== null ? Math.round(sc) : ((target.pcRecords[kid] || {}).score || 0), stars: st !== null ? Math.round(st) : ((target.pcRecords[kid] || {}).stars || 0), at: Date.now() };
        }
      }
      if (R.plugin && typeof R.plugin === 'object') {
        if (!target.pluginRecords || typeof target.pluginRecords !== 'object') target.pluginRecords = {};
        for (const [gid, boards] of Object.entries(R.plugin)) {
          if (!/^[a-z0-9_-]{1,40}$/i.test(gid) || !boards || typeof boards !== 'object') continue;
          if (!target.pluginRecords[gid] || typeof target.pluginRecords[gid] !== 'object') target.pluginRecords[gid] = {};
          for (const [bd, v] of Object.entries(boards)) {
            if (!/^[a-z0-9_-]{1,40}$/i.test(bd)) continue;
            if (v === null) delete target.pluginRecords[gid][bd];
            else if (num(v, -1e9, 1e9) !== null) target.pluginRecords[gid][bd] = { ...(target.pluginRecords[gid][bd] || {}), value: v, at: Date.now() };
          }
          if (!Object.keys(target.pluginRecords[gid]).length) delete target.pluginRecords[gid];
        }
      }
    }
    if (patch.plays && typeof patch.plays === 'object') {
      if (!target.plays || typeof target.plays !== 'object') target.plays = {};
      for (const [gid, v] of Object.entries(patch.plays)) {
        if (!/^[a-z0-9_:-]{1,48}$/i.test(gid)) continue;
        if (v === null || v === 0) delete target.plays[gid];
        else if (num(v, 0, 1e7) !== null) target.plays[gid] = Math.round(v);
      }
    }
    if (patch.newPwd && String(patch.newPwd).length >= 4) {
      // (v1.3) Le joueur sera relié à un nouvel utilisateur Firebase avec ce mot de passe à sa prochaine connexion.
      if (target.uid) { delete target.uid; target.authGen = Date.now().toString(36); }
      target.pwdSalt = this._randHex(16);
      target.pwdHash = this._hashPwd(String(patch.newPwd), target.pwdSalt);
      delete target.pinHash;
      this._broadcastAdminAction({ action: 'RESET_PWD', targetKey: target.key, pwdSalt: target.pwdSalt, pwdHash: target.pwdHash });
    }
    target.updatedAt = Date.now();
    this.upsertLeaderboard(this.makePublicCard(target), target.source || 'LOCAL');
    this.saveDB();
    this._broadcastAdminAction({ action: 'EDIT_STATS', targetKey: target.key, elo: target.elo, fgCrowns: target.fgCrowns, fgQuals: target.fgQuals, name: target.name,
      ttRecords: target.ttRecords || {}, bpBest: target.bpBest || null, pcRecords: target.pcRecords || {}, pluginRecords: target.pluginRecords || {}, plays: target.plays || {} });
    if (this.getCloudUrl()) this.syncCloud(true);
    this.renderAll();
    return { ok: true, msg: `✅ Modifications enregistrées sur "${target.name}".` };
  },

  applyRemoteAdminAction(ev, isHostRelaying = false) {
    if (!ev || !ev.action) return;
    if (ev.fromRole !== 'admin' && ev.fromId !== 1) return;
    if (ev.action === 'POLICY_SYNC' && ev.policy) {
      this.applyRemotePolicy(ev.policy);
      return;
    }
    if (!ev.targetKey) return;
    const acc = this.db.accounts[ev.targetKey];
    if (acc && acc.id === 1 && (ev.action === 'BAN' || ev.action === 'DELETE' || (ev.action === 'SET_ROLE' && ev.role !== 'admin'))) {
      return; // Founder ID #1 is always immune
    }
    const isMyActive = (this.db.activeKey === ev.targetKey);
    if (ev.action === 'BAN') {
      if (acc) {
        acc.banned = true;
        acc.banReason = ev.reason || 'Banni par un Administrateur';
        acc.bannedBy = ev.by || 'Admin';
        acc.bannedAt = Date.now();
      }
      if (isMyActive) {
        this._enforceLiveActiveKick('ban', acc || ev.targetKey, ev.reason || '', ev.by || 'un administrateur');
      } else {
        this.saveDB();
      }
    } else if (ev.action === 'UNBAN') {
      if (acc) { acc.banned = false; acc.banReason = ''; this.saveDB(); }
    } else if (ev.action === 'DELETE') {
      if (acc) delete this.db.accounts[ev.targetKey];
      delete this.db.leaderboard[ev.targetKey];
      if (isMyActive) {
        this._enforceLiveActiveKick('delete', acc || ev.targetKey, '', ev.by || 'un administrateur');
      }
      this.saveDB();
    } else if (ev.action === 'SET_ROLE') {
      if (acc) {
        acc.role = (ev.role === 'admin') ? 'admin' : 'player';
        this.saveDB();
        if (isMyActive && typeof NET !== 'undefined' && NET.showGlobalToast) {
          NET.showGlobalToast(acc.role === 'admin' ? `👑 ${ev.by || 'Admin'} t'a promu Administrateur !` : `👤 Rôle mis à jour : Joueur`, 'ok');
        }
      }
    } else if (ev.action === 'RESET_PWD') {
      if (acc && ev.pwdSalt && ev.pwdHash) {
        acc.pwdSalt = ev.pwdSalt;
        acc.pwdHash = ev.pwdHash;
        delete acc.pinHash;
        this.saveDB();
      }
    } else if (ev.action === 'EDIT_STATS') {
      if (acc) {
        if (typeof ev.elo === 'number') acc.elo = ev.elo;
        if (typeof ev.fgCrowns === 'number') acc.fgCrowns = ev.fgCrowns;
        // (v1.8) nom affiché, qualifications, records et parties modifiés par un admin
        if (typeof ev.fgQuals === 'number') acc.fgQuals = ev.fgQuals;
        if (typeof ev.name === 'string' && ev.name.trim().length >= 2) acc.name = ev.name.trim().replace(/[<>]/g, '').slice(0, 16);
        for (const f of ['ttRecords', 'pcRecords', 'pluginRecords', 'plays']) if (ev[f] && typeof ev[f] === 'object') acc[f] = JSON.parse(JSON.stringify(ev[f]));
        if ('bpBest' in ev) acc.bpBest = ev.bpBest && typeof ev.bpBest === 'object' ? { ...ev.bpBest } : null;
        acc.updatedAt = Date.now();
        this.saveDB();
      }
    }
    this.renderAll();
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshAll();
  },

  exportFullDB() {
    if (!this.isSessionAdmin()) return null;
    this.ensureSchema();
    return JSON.stringify({ v: 26, type: 'ARCADE_FULL_DB', exportedAt: Date.now(), nextId: this.db.nextId, accounts: this.db.accounts }, null, 2);
  },
  importFullDB(raw) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    try {
      const parsed = JSON.parse(String(raw || ''));
      if (!parsed || !parsed.accounts || typeof parsed.accounts !== 'object') throw new Error('JSON invalide');
      this.mergeCloudPayload(parsed);
      this.saveDB();
      this.renderAll();
      return { ok: true, msg: `✅ Base importée (${Object.keys(this.db.accounts).length} comptes).`, count: Object.keys(this.db.accounts).length };
    } catch (e) {
      return { ok: false, msg: '❌ Erreur import base : ' + e.message };
    }
  },

  syncSettingsToActive() {
    const act = this.getActive();
    if (!act) return;
    act.settings = collectCurrentSettings();
    act.settings.name = act.name;
    this.saveDB();
  },

  syncLocalGameRecordsToAccount(pushGlobal = true) {
    const act = this.getActive();
    const holderName = (act && act.name) || BILIBA_ME.name || 'Joueur';
    const holderAdmin = !!(act && this.isAdmin(act)) || /louis/i.test(holderName);
    const holderKey = act ? act.key : null;
    let accountDirty = false;
    const base = this.getCloudUrl();
    if (!this.globalRecords || typeof this.globalRecords !== 'object') this.globalRecords = { tt: {}, bp: {} };
    if (!this.globalRecords.tt || typeof this.globalRecords.tt !== 'object') this.globalRecords.tt = {};
    if (!this.globalRecords.bp || typeof this.globalRecords.bp !== 'object') this.globalRecords.bp = {};
    if (!this.globalRecords.pc || typeof this.globalRecords.pc !== 'object') this.globalRecords.pc = {};

    // 0. Panique en Cuisine : meilleur score + étoiles par cuisine
    try {
      const pcs = JSON.parse(localStorage.getItem('paniquecuisine_save') || '{}');
      const best = (pcs && pcs.best && typeof pcs.best === 'object') ? pcs.best : {};
      const stars = (pcs && pcs.stars && typeof pcs.stars === 'object') ? pcs.stars : {};
      for (const kid of Object.keys(best)) {
        if (!/^[a-z0-9_-]{2,24}$/.test(kid)) continue;
        const sc = Math.max(0, Math.min(99999, Math.round(+best[kid] || 0)));
        const st = Math.max(0, Math.min(3, Math.round(+stars[kid] || 0)));
        if (sc <= 0) continue;
        if (act) {
          if (!act.pcRecords || typeof act.pcRecords !== 'object') act.pcRecords = {};
          const cur = act.pcRecords[kid];
          if (!cur || typeof cur.score !== 'number' || sc > cur.score || st > (cur.stars || 0)) {
            act.pcRecords[kid] = { score: Math.max(sc, cur && cur.score || 0), stars: Math.max(st, cur && cur.stars || 0), at: Date.now() };
            accountDirty = true;
          }
        }
        if (pushGlobal && base) {
          const curG = this.globalRecords.pc[kid];
          if (!curG || typeof curG.score !== 'number' || sc > curG.score) {
            const entry = { score: sc, stars: st, holder: holderName, holderKey, holderAdmin, at: Date.now() };
            this.globalRecords.pc[kid] = entry;
            fetch(base + '/arcade_hub_v26/records/pc/' + encodeURIComponent(kid) + '.json', {
              method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry)
            }).catch(() => {});
          }
        }
      }
    } catch (_) {}

    // 1. Turbo Tacot 3D per-circuit records
    try {
      const rec = JSON.parse(localStorage.getItem('turbo-tacot-records') || '{}');
      if (rec && typeof rec === 'object') {
        for (const [trackId, v] of Object.entries(rec)) {
          if (!v || typeof v.time !== 'number' || !isFinite(v.time) || v.time <= 1) continue;
          const t = Math.round(v.time * 1000) / 1000;
          const driver = String(v.driver || '').slice(0, 20);
          if (act) {
            if (!act.ttRecords || typeof act.ttRecords !== 'object') act.ttRecords = {};
            const curP = act.ttRecords[trackId];
            if (!curP || typeof curP.time !== 'number' || t < curP.time) {
              act.ttRecords[trackId] = { time: t, driver, at: Date.now() };
              accountDirty = true;
            }
          }
          if (pushGlobal && base) {
            const curG = this.globalRecords.tt[trackId];
            if (!curG || typeof curG.time !== 'number' || t < curG.time) {
              const entry = { time: t, holder: holderName, holderKey, holderAdmin, driver, at: Date.now() };
              this.globalRecords.tt[trackId] = entry;
              fetch(base + '/arcade_hub_v26/records/tt/' + encodeURIComponent(trackId) + '.json', {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry)
              }).catch(() => {});
            }
          }
        }
      }
    } catch (_) {}

    // 2. Bouée Prout 3D best times (1..8 players)
    try {
      let bestTime = Infinity, bestN = 0;
      for (let n = 1; n <= 8; n++) {
        const v = parseFloat(localStorage.getItem('boueeprout_best_' + n));
        if (v > 1 && isFinite(v)) {
          const t = Math.round(v * 1000) / 1000;
          if (t < bestTime) { bestTime = t; bestN = n; }
          if (pushGlobal && base) {
            if (!this.globalRecords.bp.byPlayers || typeof this.globalRecords.bp.byPlayers !== 'object') this.globalRecords.bp.byPlayers = {};
            const curBy = this.globalRecords.bp.byPlayers[String(n)];
            if (!curBy || typeof curBy.time !== 'number' || t < curBy.time) {
              const eBy = { time: t, players: n, holder: holderName, holderKey, holderAdmin, at: Date.now() };
              this.globalRecords.bp.byPlayers[String(n)] = eBy;
              fetch(base + '/arcade_hub_v26/records/bp/byPlayers/' + n + '.json', {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(eBy)
              }).catch(() => {});
            }
          }
        }
      }
      if (isFinite(bestTime)) {
        if (act) {
          if (!act.bpBest || typeof act.bpBest.time !== 'number' || bestTime < act.bpBest.time) {
            act.bpBest = { time: bestTime, players: bestN, at: Date.now() };
            accountDirty = true;
          }
        }
        if (pushGlobal && base) {
          const curBest = this.globalRecords.bp.best;
          if (!curBest || typeof curBest.time !== 'number' || bestTime < curBest.time) {
            const eBest = { time: bestTime, players: bestN, holder: holderName, holderKey, holderAdmin, at: Date.now() };
            this.globalRecords.bp.best = eBest;
            fetch(base + '/arcade_hub_v26/records/bp/best.json', {
              method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(eBest)
            }).catch(() => {});
          }
        }
      }
    } catch (_) {}

    if (accountDirty && act) {
      act.updatedAt = Date.now();
      this.saveDB(true);
      if (base) this.syncCloud(true);
    }
    if (window.ARCADE_HUB && window.ARCADE_HUB.refreshLeaderboardUI) window.ARCADE_HUB.refreshLeaderboardUI();
    if (window.BILIBA_PLUGINS && window.BILIBA_PLUGINS.pushRecords) window.BILIBA_PLUGINS.pushRecords();
  },

  /* (v1) Records des jeux plugins (games/<id>/) : BILIBA.submitRecord(board, valeur, options).
     Compte : act.pluginRecords[id][board] ; base : arcade_hub_v26/records/plugins/<id>/<board>.
     Les records historiques (records/tt, records/bp, records/pc) gardent leurs chemins :
     ils sont relus depuis les sauvegardes locales par syncLocalGameRecordsToAccount(). */
  submitPluginRecord(gameId, board, value, opts = {}) {
    const gid = String(gameId || ''), bd = String(board || 'best');
    if (!/^_?[a-z0-9][a-z0-9-]{1,31}$/.test(gid) || !/^[A-Za-z0-9_-]{1,32}$/.test(bd)) return { ok: false, msg: 'identifiant invalide' };
    const v = Number(value);
    if (!isFinite(v)) return { ok: false, msg: 'valeur invalide' };
    const hi = opts.higherIsBetter !== false;
    const better = (cur) => !cur || typeof cur.value !== 'number' || (hi ? v > cur.value : v < cur.value);
    const act = this.getActive();
    const holderName = (act && act.name) || BILIBA_ME.name || 'Joueur';
    const label = String(opts.label || '').slice(0, 24);
    const entry = { value: v, label, hi, holder: holderName, holderKey: act ? act.key : null, holderAdmin: !!(act && this.isAdmin(act)), at: Date.now() };
    let personal = false, world = false;
    if (act) {
      if (!act.pluginRecords || typeof act.pluginRecords !== 'object') act.pluginRecords = {};
      if (!act.pluginRecords[gid] || typeof act.pluginRecords[gid] !== 'object') act.pluginRecords[gid] = {};
      if (better(act.pluginRecords[gid][bd])) {
        act.pluginRecords[gid][bd] = { value: v, label, hi, at: entry.at };
        act.updatedAt = Date.now();
        this.saveDB(true);
        personal = true;
      }
    }
    if (!this.globalRecords || typeof this.globalRecords !== 'object') this.globalRecords = {};
    if (!this.globalRecords.plugins || typeof this.globalRecords.plugins !== 'object') this.globalRecords.plugins = {};
    if (!this.globalRecords.plugins[gid] || typeof this.globalRecords.plugins[gid] !== 'object') this.globalRecords.plugins[gid] = {};
    if (better(this.globalRecords.plugins[gid][bd]) && !gid.startsWith('_')) {
      this.globalRecords.plugins[gid][bd] = entry;
      world = true;
      const base = this.getCloudUrl();
      if (base) {
        fetch(base + '/arcade_hub_v26/records/plugins/' + encodeURIComponent(gid) + '/' + encodeURIComponent(bd) + '.json', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry)
        }).catch(() => {});
      }
    }
    if (personal && this.getCloudUrl()) this.syncCloud(true);
    if (window.ARCADE_HUB && window.ARCADE_HUB.refreshLeaderboardUI) window.ARCADE_HUB.refreshLeaderboardUI();
    if (window.BILIBA_PLUGINS && window.BILIBA_PLUGINS.pushRecords) window.BILIBA_PLUGINS.pushRecords();
    return { ok: true, personal, world };
  },

  /* (v1) Progression Roulé-Boulé / Fall Guys : qualifications et couronnes du compte. */
  addFgProgress(isCrown) {
    const act = this.getActive();
    if (!act) return;
    act.fgQuals = (act.fgQuals || 0) + 1;
    if (isCrown) act.fgCrowns = (act.fgCrowns || 0) + 1;
    act.updatedAt = Date.now();
    this.saveDB(true);
    this.renderAll();
    if (this.getCloudUrl()) this.syncCloud(true);
  },

  exportJSONString() {
    const act = this.getActive();
    if (!act) return null;
    act.settings = collectCurrentSettings();
    return JSON.stringify({ v: 14, gameVersion: GAME_VERSION, account: act, settings: act.settings });
  },

  exportCodeString() {
    const j = this.exportJSONString();
    if (!j) return null;
    const bytes = new TextEncoder().encode(j);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'CSSP1:' + btoa(bin);
  },

  importPayload(raw) {
    try {
      const txt = (raw || '').trim();
      let jsonStr = txt;
      if (txt.startsWith('CSSP1:')) {
        const bin = atob(txt.slice(6).replace(/\s+/g, ''));
        const u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        jsonStr = new TextDecoder().decode(u8);
      }
      const parsed = JSON.parse(jsonStr);
      const acc = parsed.account || (parsed.key && parsed.stats ? parsed : null);
      if (!acc) {
        if (parsed && parsed.settings && typeof parsed.settings === 'object') {
          applySettingsObj(parsed.settings, true);
          syncSettingsUI();
          saveSettings();
          this.setAuthMsg('Réglages invité importés avec succès !', 'ok');
          return true;
        }
        throw new Error('Format de profil invalide');
      }
      if (!acc.key || !acc.name || !acc.stats) throw new Error('Format de profil invalide');
      this.db.accounts[acc.key] = acc;
      this.db.activeKey = acc.key;
      applySettingsObj(acc.settings || parsed.settings, true);
      BILIBA_ME.name = acc.name;
      const ni = BILIBA_UI.byId('nickInput'); if (ni) ni.value = acc.name;
      syncSettingsUI();
      this.upsertLeaderboard(this.makePublicCard(acc), 'LOCAL');
      this.saveDB();
      this.renderAll();
      this.setAuthMsg(`Compte "${acc.name}" (${acc.elo} ELO) importé avec tous ses réglages !`, 'ok');
      if (typeof NET !== 'undefined' && NET.connected) NET.syncMyProfile();
      return true;
    } catch (err) {
      this.setAuthMsg('Erreur import compte : ' + err.message, 'err');
      return false;
    }
  },

  renderSidebar() {
    const act = this.getActive();
    const nm = BILIBA_UI.byId('sideAcctName');
    const sb = BILIBA_UI.byId('sideAcctSub');
    const rk = BILIBA_UI.byId('sideAcctRank');
    if (!nm || !sb || !rk) return;
    if (act) {
      const r = getRankInfo(act.elo);
      nm.textContent = act.name;
      sb.textContent = `${r.name} • ${act.elo} ELO • ${act.stats.wins}V`;
      rk.textContent = r.tag;
      rk.style.background = r.bg; rk.style.color = r.fg;
    } else {
      nm.textContent = 'Invité (Non connecté)';
      sb.textContent = 'Cliquez pour créer / connecter un compte';
      rk.textContent = 'INVITÉ';
      rk.style.background = '#3a4248'; rk.style.color = '#d6dce2';
    }
  },

  renderProfile() {
    const act = this.getActive();
    const authBox = BILIBA_UI.byId('authBox');
    const logBox  = BILIBA_UI.byId('loggedProfileBox');
    if (!authBox || !logBox) return;

    // Quick-fill buttons for existing local accounts on this PC
    const localList = Object.values(this.db.accounts);
    const qw = BILIBA_UI.byId('quickAccountsWrap');
    const ql = BILIBA_UI.byId('quickAccountsList');
    if (qw && ql) {
      qw.style.display = (!act && localList.length > 0) ? 'flex' : 'none';
      ql.innerHTML = localList.map(a => {
        const r = getRankInfo(a.elo);
        return `<button class="seg-btn" data-user="${a.name}">${a.name} <span style="color:${r.fg};font-family:monospace;">[${r.tag}]</span></button>`;
      }).join('');
      ql.querySelectorAll('button').forEach(b => {
        b.onclick = () => {
          BILIBA_UI.byId('authUserInput').value = b.dataset.user;
          BILIBA_UI.byId('authPinInput').focus();
        };
      });
    }

    authBox.style.display = act ? 'none' : 'flex';
    logBox.style.display  = act ? 'flex' : 'none';
    if (!act) return;

    const r = getRankInfo(act.elo);
    const st = act.stats;
    const kd = (st.kills / Math.max(1, st.deaths)).toFixed(2);
    const hsPct = st.kills > 0 ? Math.round((st.hs / st.kills) * 100) : 0;
    const wrPct = st.matches > 0 ? Math.round((st.wins / st.matches) * 100) : 0;

    const rb = BILIBA_UI.byId('profRankBadge');
    rb.textContent = r.tag; rb.style.background = r.bg; rb.style.color = r.fg;
    BILIBA_UI.byId('profName').textContent = act.name;
    BILIBA_UI.byId('profRankTitle').textContent = r.name;
    BILIBA_UI.byId('profEloSub').textContent = r.nextMin
      ? `${act.elo} ELO • Prochain rang : ${r.nextName} (${r.nextMin} ELO)`
      : `${act.elo} ELO • Rang Maximum Atteint !`;
    BILIBA_UI.byId('profEloFill').style.width = `${r.pct.toFixed(1)}%`;

    BILIBA_UI.byId('profStatsGrid').innerHTML = [
      [st.kills, 'Kills'],
      [kd, 'Ratio K/D'],
      [`${hsPct}%`, 'Headshots'],
      [`${st.wins} / ${st.matches}`, `Victoires (${wrPct}%)`],
      [st.mvps, '★ MVPs'],
      [st.wb, '🧱 Wallbangs'],
      [st.plants, '💣 C4 Posées'],
      [st.defuses, '✂ C4 Désam.'],
    ].map(([v, l]) => `<div class="stat-tile"><div class="stat-tile-val">${v}</div><div class="stat-tile-lbl">${l}</div></div>`).join('');

    const hl = BILIBA_UI.byId('profHistoryList');
    if (!act.history || act.history.length === 0) {
      hl.innerHTML = `<div style="font-size:11.5px;color:#8c9684;padding:4px;">Aucun match classé joué pour l'instant — lancez une partie pour gagner de l'ELO !</div>`;
    } else {
      hl.innerHTML = act.history.slice(0, 5).map(h => {
        const sign = h.delta >= 0 ? `+${h.delta}` : `${h.delta}`;
        return `<div class="hist-row ${h.won ? 'win' : 'loss'}">
          <span><strong>${h.won ? 'VICTOIRE' : 'DÉFAITE'}</strong> • ${h.map} <small style="color:#9ea894;">(${h.mode})</small></span>
          <span>${h.score} • ${h.k}/${h.d} • <strong style="color:${h.delta >= 0 ? '#84e67e' : '#ff7a7a'};">${sign} ELO</strong></span>
        </div>`;
      }).join('');
    }
  },

  renderLeaderboard() {
    const tbody = BILIBA_UI.byId('lbTableBody');
    if (!tbody) return;
    const rows = Object.values(this.db.leaderboard);
    const s = this.lbSort;
    rows.sort((a, b) => {
      if (s === 'kills') return (b.kills || 0) - (a.kills || 0);
      if (s === 'wins')  return (b.wins || 0) - (a.wins || 0);
      if (s === 'kd')    return ((b.kills || 0) / Math.max(1, b.deaths || 0)) - ((a.kills || 0) / Math.max(1, a.deaths || 0));
      return (b.elo || 0) - (a.elo || 0);
    });
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#9ea894;padding:12px;">Créez votre compte ci-dessus pour apparaître dans le classement !</td></tr>`;
      return;
    }
    tbody.innerHTML = rows.map((p, i) => {
      const r = getRankInfo(p.elo);
      const kd = ((p.kills || 0) / Math.max(1, p.deaths || 0)).toFixed(2);
      const hsPct = (p.kills || 0) > 0 ? Math.round(((p.hs || 0) / p.kills) * 100) : 0;
      const isMe = (this.db.activeKey === p.key);
      const medal = i === 0 ? '🥇' : (i === 1 ? '🥈' : (i === 2 ? '🥉' : `${i + 1}`));
      return `<tr class="${isMe ? 'lb-me' : ''}">
        <td>${medal}</td>
        <td>${p.name}<span class="lb-src">${p.source === 'P2P' ? 'POTE' : 'PC'}</span></td>
        <td><span class="rank-badge" style="background:${r.bg};color:${r.fg};">${r.tag}</span></td>
        <td style="color:#ffe58a;font-weight:800;">${p.elo}</td>
        <td>${p.wins || 0} / ${p.matches || 0}</td>
        <td>${p.kills || 0}/${p.deaths || 0} (${kd})</td>
        <td>${hsPct}%</td>
        <td style="color:#ffd95a;">★${p.mvps || 0}</td>
      </tr>`;
    }).join('');
  },

  renderAll() {
    this.renderSidebar();
    this.renderProfile();
    this.renderLeaderboard();
    for (const fn of this._renderHooks) { try { fn(); } catch (e) { console.error(e); } }
    if (window.ARCADE_HUB) {
      if (window.ARCADE_HUB.refreshAccountUI) window.ARCADE_HUB.refreshAccountUI();
      if (window.ARCADE_HUB.refreshStats) window.ARCADE_HUB.refreshStats();
    }
  }
};

/* --- 🏆 Succès / Défis & Compteur StatTrak™ Gravé sur l'Arme --- */

/* =========================================================================
   DÉFIS & BADGES (v1 : déplacés du hub vers le cœur)
   Mêmes identifiants et même sauvegarde qu'avant (biliba_challenges_v28,
   biliba_active_badge_v28) : la progression des joueurs est conservée.
   Un jeu plugin peut ajouter ses défis dans game.json ("challenges") ;
   leurs identifiants sont alors préfixés par l'id du jeu (« mon-jeu:5_etoiles »).
   ========================================================================= */
const CHALLENGE_KEY = 'biliba_challenges_v28';
const BADGE_KEY = 'biliba_active_badge_v28';
const BASE_CHALLENGES = [
  { id: 'cs_hs', title: '🎯 Sniper d\'Élite', desc: 'Réussir 5 Headshots sur CS:Source', target: 5, badge: '🎯 Sniper' },
  { id: 'fg_goals', title: '⚽ Buteur Fall Ball', desc: 'Marquer 2 buts en Fall Ball 2v2 / 3v3', target: 2, badge: '⚽ Buteur' },
  { id: 'fg_hoops', title: '⭕ As des Anneaux', desc: 'Marquer 5 pts dans Hoop Daisy', target: 5, badge: '⭕ Voltigeur' },
  { id: 'fg_crown', title: '👑 Roi Haricot', desc: 'Gagner 1 couronne dans Roulé-Boulé', target: 1, badge: '👑 Roi Haricot' },
  { id: 'tt_rec', title: '🏎️ Pilote Néon', desc: 'Signer 1 chrono sur Turbo Tacot 3D', target: 1, badge: '🏎️ Pilote Néon' },
  { id: 'bp_fin', title: '🛟 Prout Suprême', desc: 'Terminer 1 parcours Bouée Prout 3D', target: 1, badge: '🛟 Prout Pro' },
  { id: 'pc_serve', title: '👨‍🍳 Coup de Feu', desc: 'Servir 25 plats dans Panique en Cuisine', target: 25, badge: '👨‍🍳 Chef Panique' },
  { id: 'pc_star3', title: '⭐ Toque d\'Or', desc: 'Obtenir 3 étoiles sur une cuisine', target: 1, badge: '⭐ Toque d\'Or' },
  { id: 'pc_vs', title: '🥊 Duel aux Fourneaux', desc: 'Gagner 1 Versus 2v2 en cuisine', target: 1, badge: '🥊 Cuistot Rival' }
];
const readJSONLS = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return (v && typeof v === 'object') ? v : def; } catch (_) { return def; } };
const CHALLENGES = {
  _extra: [],
  register(defs, gameId) {
    if (!Array.isArray(defs)) return;
    for (const d of defs.slice(0, 6)) {
      if (!d || typeof d !== 'object' || !/^[a-z0-9_-]{1,24}$/i.test(String(d.id || ''))) continue;
      const id = gameId ? gameId + ':' + d.id : String(d.id);
      if (BASE_CHALLENGES.some(c => c.id === id) || this._extra.some(c => c.id === id)) continue;
      this._extra.push({ id, title: String(d.title || id).slice(0, 40), desc: String(d.desc || '').slice(0, 80), target: Math.max(1, Math.min(9999, Math.round(+d.target || 1))), badge: String(d.badge || d.title || id).slice(0, 24), gameId: gameId || null });
    }
  },
  // (v1.8) CS:Source retiré : ses défis ne sont plus proposés (progression gardée dans le compte)
  _gone(d) { return d.id === 'fg_goals' || d.id === 'fg_hoops' || (window.BILIBA_CS_RETIRED && /^cs_|^cs-source:/.test(d.id)); }, // (v1.8) Fall Guys supprimé
  getDefs() { return BASE_CHALLENGES.concat(this._extra).filter(d => !this._gone(d)); },
  // (v1.8) Un badge d'un défi retiré (CS:Source, Fall Guys) n'est plus affiché
  visibleBadge(b) { b = String(b || '').slice(0, 24); if (!b) return ''; return BASE_CHALLENGES.concat(this._extra).some(d => this._gone(d) && d.badge === b) ? '' : b; },
  getState() {
    const st = { cs_hs: 0, fg_goals: 0, fg_hoops: 0, fg_crown: 0, tt_rec: 0, bp_fin: 0, pc_serve: 0, pc_star3: 0, pc_vs: 0, ...readJSONLS(CHALLENGE_KEY, {}) };
    // Progression déduite du compte et des sauvegardes locales (mêmes règles qu'avant)
    const acc = ACCOUNTS.getActive();
    if (acc && acc.stats && typeof acc.stats.hs === 'number') st.cs_hs = Math.max(st.cs_hs, acc.stats.hs);
    const fgs = readJSONLS('fg_v17_stats', {});
    st.fg_crown = Math.max(st.fg_crown, +fgs.crowns || 0, acc ? (acc.fgCrowns || 0) : 0);
    const ttRecs = (acc && acc.ttRecords) ? Object.keys(acc.ttRecords).length : 0;
    if (ttRecs > 0) st.tt_rec = Math.max(st.tt_rec, ttRecs);
    if (acc && acc.bpBest && acc.bpBest.time) st.bp_fin = Math.max(st.bp_fin, 1);
    const pcs = readJSONLS('paniquecuisine_save', {});
    st.pc_serve = Math.max(st.pc_serve, +pcs.served || 0);
    if (Object.values(pcs.stars || {}).some(v => +v >= 3)) st.pc_star3 = Math.max(st.pc_star3, 1);
    st.pc_vs = Math.max(st.pc_vs, +pcs.vsWins || 0);
    return st;
  },
  bump(id, delta = 1) {
    const def = this.getDefs().find(d => d.id === id);
    if (!def) return null;
    const st = this.getState();
    const prev = st[id] || 0;
    st[id] = prev + Math.max(0, Math.min(1000, +delta || 0));
    try { localStorage.setItem(CHALLENGE_KEY, JSON.stringify(st)); } catch (_) {}
    let unlocked = null;
    if (prev < def.target && st[id] >= def.target) {
      unlocked = def;
      if (!this.getActiveBadge()) this.setActiveBadge(def.badge, true);
      if (typeof NET !== 'undefined' && NET.showGlobalToast) NET.showGlobalToast(`🏅 Défi réussi : ${def.title} ! Badge "${def.badge}" débloqué !`, 'ok');
    }
    if (window.ARCADE_HUB && window.ARCADE_HUB.refreshChallengesUI) window.ARCADE_HUB.refreshChallengesUI();
    return { value: st[id], target: def.target, unlocked: !!unlocked };
  },
  getActiveBadge() {
    try { return this.visibleBadge(localStorage.getItem(BADGE_KEY) || ''); } catch (_) { return ''; }
  },
  setActiveBadge(badge, silent = false) {
    const val = String(badge || '').slice(0, 24);
    try { localStorage.setItem(BADGE_KEY, val); } catch (_) {}
    const act = ACCOUNTS.getActive();
    if (act) {
      act.badge = val;
      act.updatedAt = Date.now();
      ACCOUNTS.saveDB(true);
      if (ACCOUNTS.getCloudUrl()) ACCOUNTS.syncCloud(true);
    }
    ACCOUNTS.publishPresence(true);
    if (!silent && window.ARCADE_HUB && window.ARCADE_HUB.refreshAll) window.ARCADE_HUB.refreshAll();
  }
};

window.ACCOUNTS = ACCOUNTS;
window.CHALLENGES = CHALLENGES;
window.PROFILE_AUTO_SYNC = PROFILE_AUTO_SYNC;
window.getRankInfo = getRankInfo;
window.CS_RANKS = CS_RANKS;
window.hashAccountSecret = hashAccountSecret;
})();
