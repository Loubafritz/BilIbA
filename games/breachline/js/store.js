// Profile, settings, inventory persistence
(function (BL) {
  'use strict';
  const KEY = 'breachline.profile.v1';
  const SKEY = 'breachline.settings.v1';

  const DEFAULT_SETTINGS = {
    sens: 1.6, zoomSens: 1.0, fov: 74, invertY: false,
    volume: 0.7, sfx: 1.0,
    quality: 'high', shadows: true, showFps: true,
    blockShortcuts: true, keyboardLock: true, rawFullscreen: false,
    viewmodelFov: 68, viewmodelX: 1, bob: true, hand: 'right',
    xhair: { style: 'classic', size: 5, gap: 2, thick: 2, color: '#4dff7a', alpha: 1, dot: false, outline: true, dynamic: true, tstyle: false },
    keys: {
      fwd: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', crouch: 'ControlLeft', walk: 'ShiftLeft',
      reload: 'KeyR', use: 'KeyE', buy: 'KeyB', scores: 'Tab', inspect: 'KeyF', drop: 'KeyG',
      slot1: 'Digit1', slot2: 'Digit2', slot3: 'Digit3', slot4: 'Digit4', slot5: 'Digit5', lastWeapon: 'KeyQ'
    },
    name: ''
  };

  function blankStats() {
    return {
      kills: 0, deaths: 0, assists: 0, hsKills: 0, shots: 0, hits: 0, damage: 0,
      matches: 0, wins: 0, losses: 0, draws: 0, rounds: 0, roundsWon: 0, mvps: 0,
      aces: 0, clutches: 0, plants: 0, defuses: 0, knifeKills: 0, noscopes: 0,
      aimBest: 0, maxedMoney: 0, playTime: 0
    };
  }

  function defaultProfile() {
    return {
      id: 'p' + Math.random().toString(36).slice(2, 10),
      name: 'Player' + Math.floor(Math.random() * 9000 + 1000),
      created: Date.now(),
      xp: 0, level: 1, credits: 600,
      rating: { comp: 1000, wingman: 1000, duel: 1000 },
      ratingMatches: { comp: 0, wingman: 0, duel: 0 },
      stats: blankStats(),
      perMode: {},
      weaponKills: {},
      achievements: {},
      history: [],
      inventory: [
        'vex18:sandstorm-mesh', 'p9:graphite', 'knife-combat:vanilla', 'glove-sport:field-issue'
      ],
      equipped: { knife: 'knife-combat:vanilla', glove: 'glove-sport:field-issue' }, // weaponId -> skinId
      cases: 1
    };
  }

  function load(k, def) {
    try {
      const raw = localStorage.getItem(k);
      if (!raw) return def();
      const v = JSON.parse(raw);
      return v;
    } catch (e) { return def(); }
  }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }

  function merge(def, v) {
    if (!v || typeof v !== 'object') return def;
    const out = Array.isArray(def) ? v : Object.assign({}, def);
    if (Array.isArray(def)) return Array.isArray(v) ? v : def;
    for (const k of Object.keys(v)) {
      if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k])) out[k] = merge(def[k], v[k]);
      else out[k] = v[k];
    }
    return out;
  }

  BL.profile = merge(defaultProfile(), load(KEY, defaultProfile));
  BL.profile.stats = merge(blankStats(), BL.profile.stats);
  BL.settings = merge(DEFAULT_SETTINGS, load(SKEY, () => DEFAULT_SETTINGS));
  BL.DEFAULT_SETTINGS = DEFAULT_SETTINGS;

  BL.saveProfile = () => save(KEY, BL.profile);
  BL.saveSettings = () => save(SKEY, BL.settings);
  BL.resetSettings = () => { BL.settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS)); BL.saveSettings(); };
  BL.resetProfile = () => { BL.profile = defaultProfile(); BL.saveProfile(); };

  BL.equippedSkin = function (itemId) {
    const id = BL.profile.equipped[itemId];
    return id ? BL.SKINS[id] : null;
  };

  // XP / level
  BL.addXP = function (n) {
    const p = BL.profile;
    p.xp += Math.round(n);
    let need = 1000 + (p.level - 1) * 250;
    const levelsUp = [];
    while (p.xp >= need) { p.xp -= need; p.level++; levelsUp.push(p.level); p.cases++; need = 1000 + (p.level - 1) * 250; }
    return levelsUp;
  };
  BL.xpNeeded = () => 1000 + (BL.profile.level - 1) * 250;

  BL.checkAchievements = function () {
    const unlocked = [];
    for (const a of BL.ACHIEVEMENTS) {
      if (!BL.profile.achievements[a.id] && a.test(BL.profile.stats, BL.profile)) {
        BL.profile.achievements[a.id] = Date.now();
        unlocked.push(a);
      }
    }
    if (unlocked.length) BL.saveProfile();
    return unlocked;
  };

  // Case opening: weighted rarity roll
  BL.rollCase = function (caseId) {
    const weights = caseId === 'night'
      ? [0, 0, 55, 25, 12, 6, 2]
      : [0, 40, 32, 16, 7, 3.5, 1.5];
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total, rar = 0;
    for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) { rar = i; break; } }
    const pool = Object.values(BL.SKINS).filter(s => s.rarity === rar && (rar === 6 || s.item !== 'knife'));
    const p2 = pool.length ? pool : Object.values(BL.SKINS).filter(s => s.rarity <= 2);
    return p2[Math.floor(Math.random() * p2.length)];
  };
})(window.BL);
