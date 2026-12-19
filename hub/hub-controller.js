(() => {
'use strict';

window.ACTIVE_GAME = 'hub';

/* -------------------- HARDENED HUB PASSWORD GATE (v27.4 — PBKDF2-HMAC-SHA256) -------------------- */
const HUB_LOCK = (() => {
  const BOOT_SNAPSHOT_HTML = '';
  const LOCK_TITLE = 'Portail Sécurisé — Authentification';
  const UNLOCKED_TITLE = 'Biliba';
  const LS_CFG_KEY  = 'arcade_hub_lock_v1';
  const LS_SESS_KEY = 'arcade_hub_sess_v1';
  const LS_BF_KEY   = 'arcade_hub_bf_v1';
  const MAX_FAILS   = 5;
  const LOCK_DURATIONS_SEC = [30, 120, 300];

  /*__HUB_LOCK_CFG_START__*/const HUB_LOCK_DEFAULT = { v: 1, iter: 10000, salt: "219e1df84d63a6e61566100a5cb70297", hash: "d8b9a3952c92e0ff72cea17d56c7f19fcb3c08ddf94b3b4cafb7d9abc026f760" };/*__HUB_LOCK_CFG_END__*/

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(String(str));
    const s = unescape(encodeURIComponent(String(str)));
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  const SHA256_K = new Uint32Array([
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ]);
  const _W = new Uint32Array(64);
  function sha256Bytes(msg) {
    const len = msg.length;
    const bitLenHi = Math.floor((len * 8) / 0x100000000);
    const bitLenLo = (len * 8) >>> 0;
    const padLen = ((len + 9 + 63) & ~63);
    const buf = new Uint8Array(padLen);
    buf.set(msg, 0);
    buf[len] = 0x80;
    buf[padLen - 8] = (bitLenHi >>> 24) & 0xff;
    buf[padLen - 7] = (bitLenHi >>> 16) & 0xff;
    buf[padLen - 6] = (bitLenHi >>> 8) & 0xff;
    buf[padLen - 5] = bitLenHi & 0xff;
    buf[padLen - 4] = (bitLenLo >>> 24) & 0xff;
    buf[padLen - 3] = (bitLenLo >>> 16) & 0xff;
    buf[padLen - 2] = (bitLenLo >>> 8) & 0xff;
    buf[padLen - 1] = bitLenLo & 0xff;

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

    for (let off = 0; off < padLen; off += 64) {
      for (let i = 0; i < 16; i++) {
        const j = off + (i << 2);
        _W[i] = ((buf[j] << 24) | (buf[j + 1] << 16) | (buf[j + 2] << 8) | buf[j + 3]) >>> 0;
      }
      for (let i = 16; i < 64; i++) {
        const w15 = _W[i - 15], w2 = _W[i - 2];
        const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
        const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
        _W[i] = (_W[i - 16] + s0 + _W[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + SHA256_K[i] + _W[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    const out = new Uint8Array(32);
    const hs = [h0, h1, h2, h3, h4, h5, h6, h7];
    for (let i = 0; i < 8; i++) {
      out[i * 4]     = (hs[i] >>> 24) & 0xff;
      out[i * 4 + 1] = (hs[i] >>> 16) & 0xff;
      out[i * 4 + 2] = (hs[i] >>> 8) & 0xff;
      out[i * 4 + 3] = hs[i] & 0xff;
    }
    return out;
  }
  function hmacSha256(keyBytes, msgBytes) {
    const k = keyBytes.length > 64 ? sha256Bytes(keyBytes) : keyBytes;
    const ipad = new Uint8Array(64 + msgBytes.length);
    const opad = new Uint8Array(64 + 32);
    for (let i = 0; i < 64; i++) {
      const kb = i < k.length ? k[i] : 0;
      ipad[i] = kb ^ 0x36;
      opad[i] = kb ^ 0x5c;
    }
    ipad.set(msgBytes, 64);
    const inner = sha256Bytes(ipad);
    opad.set(inner, 64);
    return sha256Bytes(opad);
  }
  function bytesToHex(b) {
    let s = '';
    for (let i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }
  function pbkdf2Sha256Hex(passwordStr, saltStr, iterations) {
    const pwd = utf8Bytes(passwordStr);
    const salt = utf8Bytes(saltStr);
    const sb = new Uint8Array(salt.length + 4);
    sb.set(salt, 0);
    sb[salt.length] = 0; sb[salt.length + 1] = 0; sb[salt.length + 2] = 0; sb[salt.length + 3] = 1;
    let u = hmacSha256(pwd, sb);
    const t = new Uint8Array(u);
    for (let i = 1; i < iterations; i++) {
      u = hmacSha256(pwd, u);
      for (let j = 0; j < 32; j++) t[j] ^= u[j];
    }
    return bytesToHex(t);
  }
  function ctEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= (a.charCodeAt(i) ^ b.charCodeAt(i));
    return diff === 0;
  }

  function randomHex(byteLen) {
    const arr = new Uint8Array(byteLen);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < byteLen; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return bytesToHex(arr);
  }
  function getActiveCfg() {
    try {
      const raw = localStorage.getItem(LS_CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string' && parsed.hash.length === 64 && parsed.iter >= 1000) {
          return { v: 1, iter: parsed.iter, salt: parsed.salt, hash: parsed.hash, isCustomLocal: true };
        }
      }
    } catch (_) {}
    return { v: 1, iter: HUB_LOCK_DEFAULT.iter, salt: HUB_LOCK_DEFAULT.salt, hash: HUB_LOCK_DEFAULT.hash, isCustomLocal: false };
  }
  function readBf() {
    try {
      const d = JSON.parse(localStorage.getItem(LS_BF_KEY) || '{}');
      return { fails: d.fails || 0, lockCount: d.lockCount || 0, lockUntil: d.lockUntil || 0 };
    } catch (_) { return { fails: 0, lockCount: 0, lockUntil: 0 }; }
  }
  function writeBf(bf) {
    try { localStorage.setItem(LS_BF_KEY, JSON.stringify(bf)); } catch (_) {}
  }
  function makeSessionSig(cfg, exp) {
    return bytesToHex(hmacSha256(utf8Bytes(cfg.hash), utf8Bytes('HUB_SESS_V1:' + cfg.salt + ':' + exp)));
  }
  function checkRememberedSession() {
    try {
      const raw = localStorage.getItem(LS_SESS_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (!d || typeof d.exp !== 'number' || typeof d.sig !== 'string') return false;
      if (Date.now() > d.exp) { localStorage.removeItem(LS_SESS_KEY); return false; }
      const cfg = getActiveCfg();
      const expected = makeSessionSig(cfg, d.exp);
      return ctEqual(d.sig, expected);
    } catch (_) { return false; }
  }
  function saveRememberedSession(cfg) {
    try {
      const exp = Date.now() + 24 * 60 * 60 * 1000;
      const sig = makeSessionSig(cfg, exp);
      localStorage.setItem(LS_SESS_KEY, JSON.stringify({ exp, sig }));
    } catch (_) {}
  }
  function clearRememberedSession() {
    try { localStorage.removeItem(LS_SESS_KEY); } catch (_) {}
  }

  const ALLOWED_ORIGIN_HOST = 'loubafritz.github.io';
  function isAllowedOrigin() {
    try {
      return window.location.protocol === 'https:' && String(window.location.hostname || '').toLowerCase() === ALLOWED_ORIGIN_HOST;
    } catch (_) {
      return false;
    }
  }
  const _originOk = isAllowedOrigin();

  let _unlocked = false;
  let _busy = false;
  let _lockTimer = null;
  let _restoring = false;
  let observer = null;

  const gateElInit = document.getElementById('hubSecurityGate');
  const GATE_OUTER_HTML = gateElInit ? gateElInit.outerHTML : '';
  const domainElInit = document.getElementById('hubDomainGate');
  const DOMAIN_OUTER_HTML = domainElInit ? domainElInit.outerHTML : '';

  function showGateMsg(text, kind) {
    const el = document.getElementById('hubGateMsg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'hub-gate-msg' + (kind ? (' ' + kind) : '');
  }
  function updateLockoutUI() {
    const bf = readBf();
    const remMs = bf.lockUntil - Date.now();
    const inp = document.getElementById('hubGateInput');
    const btn = document.getElementById('hubGateSubmit');
    if (remMs > 0) {
      const secs = Math.ceil(remMs / 1000);
      showGateMsg('⏳ Trop de tentatives — accès temporairement bloqué (' + secs + ' s)', 'err');
      if (inp) inp.disabled = true;
      if (btn) btn.disabled = true;
      if (!_lockTimer) {
        _lockTimer = setInterval(() => {
          const cur = readBf();
          const left = cur.lockUntil - Date.now();
          if (left <= 0) {
            clearInterval(_lockTimer); _lockTimer = null;
            if (inp) { inp.disabled = false; inp.focus(); }
            if (btn) btn.disabled = false;
            showGateMsg('', '');
          } else {
            showGateMsg('⏳ Trop de tentatives — accès temporairement bloqué (' + Math.ceil(left / 1000) + ' s)', 'err');
          }
        }, 500);
      }
      return true;
    }
    if (inp) inp.disabled = false;
    if (btn) btn.disabled = false;
    return false;
  }

  function applyUnlockedUI() {
    if (!_originOk) { enforceLockedState(); return; }
    _unlocked = true;
    document.body.classList.remove('hub-locked');
    const g = document.getElementById('hubSecurityGate');
    if (g) g.classList.add('gate-hidden');
    const bossOpen = document.getElementById('bossOverlay') && document.getElementById('bossOverlay').classList.contains('open');
    if (!bossOpen) document.title = UNLOCKED_TITLE;
    if (window.HUB_UPDATER && window.HUB_UPDATER.onHubUnlocked) window.HUB_UPDATER.onHubUnlocked();
    if (window.HUB_LOCK && window.HUB_LOCK.isUnlocked() && window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
  }

  function enforceLockedState() {
    if ((_unlocked && _originOk) || _restoring) return;
    _restoring = true;
    try {
      if (!_originOk) {
        _unlocked = false;
        if (!document.body.classList.contains('hub-domain-blocked')) document.body.classList.add('hub-domain-blocked');
        if (!document.body.classList.contains('hub-locked')) document.body.classList.add('hub-locked');
        let dg = document.getElementById('hubDomainGate');
        if (!dg && DOMAIN_OUTER_HTML) {
          const tmp = document.createElement('div');
          tmp.innerHTML = DOMAIN_OUTER_HTML;
          const fresh = tmp.firstElementChild;
          if (fresh) { document.body.insertBefore(fresh, document.body.firstChild); dg = fresh; }
        }
        if (dg) {
          if (dg.classList.contains('gate-hidden')) dg.classList.remove('gate-hidden');
          if (dg.style.display !== 'flex') dg.style.display = 'flex';
          if (dg.style.visibility !== 'visible') dg.style.visibility = 'visible';
          if (dg.style.opacity !== '1') dg.style.opacity = '1';
          if (dg.style.pointerEvents !== 'auto') dg.style.pointerEvents = 'auto';
        }
        const g = document.getElementById('hubSecurityGate');
        if (g && !g.classList.contains('gate-hidden')) g.classList.add('gate-hidden');
        const bossOpen = document.getElementById('bossOverlay') && document.getElementById('bossOverlay').classList.contains('open');
        if (!bossOpen && document.title !== LOCK_TITLE) document.title = LOCK_TITLE;
        return;
      }
      const dg = document.getElementById('hubDomainGate');
      if (dg && !dg.classList.contains('gate-hidden')) dg.classList.add('gate-hidden');
      if (document.body.classList.contains('hub-domain-blocked')) document.body.classList.remove('hub-domain-blocked');
      if (!document.body.classList.contains('hub-locked')) {
        document.body.classList.add('hub-locked');
      }
      let g = document.getElementById('hubSecurityGate');
      if (!g && GATE_OUTER_HTML) {
        const tmp = document.createElement('div');
        tmp.innerHTML = GATE_OUTER_HTML;
        const fresh = tmp.firstElementChild;
        if (fresh) {
          document.body.insertBefore(fresh, document.body.firstChild);
          bindGateEvents();
          g = fresh;
        }
      }
      if (g) {
        if (g.classList.contains('gate-hidden')) g.classList.remove('gate-hidden');
        if (g.style.display !== 'flex') g.style.display = 'flex';
        if (g.style.visibility !== 'visible') g.style.visibility = 'visible';
        if (g.style.opacity !== '1') g.style.opacity = '1';
        if (g.style.pointerEvents !== 'auto') g.style.pointerEvents = 'auto';
      }
      const bossOpen = document.getElementById('bossOverlay') && document.getElementById('bossOverlay').classList.contains('open');
      if (!bossOpen && document.title !== LOCK_TITLE) document.title = LOCK_TITLE;
    } finally {
      if (observer) { try { observer.takeRecords(); } catch (_) {} }
      _restoring = false;
    }
  }

  function verifyPassword(pwd) {
    const cfg = getActiveCfg();
    const derived = pbkdf2Sha256Hex(String(pwd || ''), cfg.salt, cfg.iter);
    return { ok: ctEqual(derived, cfg.hash), cfg };
  }

  function attemptUnlock(pwd, remember) {
    if (!_originOk) { enforceLockedState(); return false; }
    if (_busy || _unlocked) return false;
    if (updateLockoutUI()) return false;
    if (!pwd) {
      showGateMsg('Veuillez saisir le mot de passe.', 'err');
      return false;
    }
    _busy = true;
    const btn = document.getElementById('hubGateSubmit');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Vérification PBKDF2…'; }
    setTimeout(() => {
      try {
        const res = verifyPassword(pwd);
        if (res.ok) {
          writeBf({ fails: 0, lockCount: 0, lockUntil: 0 });
          if (remember) saveRememberedSession(res.cfg);
          else clearRememberedSession();
          const inp = document.getElementById('hubGateInput');
          if (inp) inp.value = '';
          showGateMsg('', '');
          applyUnlockedUI();
          if (typeof ARCADE_HUB !== 'undefined' && ARCADE_HUB.refreshAll) ARCADE_HUB.refreshAll();
        } else {
          const bf = readBf();
          bf.fails = (bf.fails || 0) + 1;
          const card = document.getElementById('hubGateForm');
          if (card) { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
          const inp = document.getElementById('hubGateInput');
          if (inp) { inp.value = ''; inp.focus(); }
          if (bf.fails >= MAX_FAILS) {
            const dur = LOCK_DURATIONS_SEC[Math.min(bf.lockCount, LOCK_DURATIONS_SEC.length - 1)];
            bf.lockCount = (bf.lockCount || 0) + 1;
            bf.fails = 0;
            bf.lockUntil = Date.now() + dur * 1000;
            writeBf(bf);
            updateLockoutUI();
          } else {
            writeBf(bf);
            const left = MAX_FAILS - bf.fails;
            showGateMsg('❌ Mot de passe incorrect (' + left + ' essai' + (left > 1 ? 's' : '') + ' restant' + (left > 1 ? 's' : '') + ')', 'err');
          }
        }
      } finally {
        _busy = false;
        if (btn) {
          btn.textContent = '🔓 Déverrouiller';
          const bfNow = readBf();
          if (bfNow.lockUntil <= Date.now()) btn.disabled = false;
        }
      }
    }, 30);
    return true;
  }

  function bindGateEvents() {
    const form = document.getElementById('hubGateForm');
    const inp  = document.getElementById('hubGateInput');
    const eye  = document.getElementById('hubGateEye');
    const rem  = document.getElementById('hubGateRemember');
    if (form && !form._hubBound) {
      form._hubBound = true;
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        attemptUnlock(inp ? inp.value : '', !!(rem && rem.checked));
      });
    }
    if (eye && inp && !eye._hubBound) {
      eye._hubBound = true;
      eye.addEventListener('click', () => {
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        eye.textContent = show ? '🙈' : '👁️';
        inp.focus();
      });
    }
    updateLockoutUI();
  }

  function lockNow() {
    clearRememberedSession();
    _unlocked = false;
    if (window.CS_BRIDGE && window.CS_BRIDGE.removePresence) window.CS_BRIDGE.removePresence(false);
    try {
      if (typeof ARCADE_HUB !== 'undefined' && ARCADE_HUB.openHub) ARCADE_HUB.openHub(false);
    } catch (_) {}
    const pm = document.getElementById('hubPwdModal');
    if (pm) pm.classList.remove('open');
    const am = document.getElementById('hubAcctModal');
    if (am) am.classList.remove('open');
    const adm = document.getElementById('hubAdminModal');
    if (adm) adm.classList.remove('open');
    enforceLockedState();
    const inp = document.getElementById('hubGateInput');
    if (inp) { inp.value = ''; setTimeout(() => { try { inp.focus(); } catch (_) {} }, 30); }
    showGateMsg('🔒 BilIbA verrouillé.', 'ok');
  }

  // --- Admin Password Modal Logic ---
  function setPwdStatus(text, kind) {
    const st = document.getElementById('hubPwdStatus');
    if (!st) return;
    if (!text) { st.style.display = 'none'; st.textContent = ''; return; }
    st.style.display = 'block';
    st.textContent = text;
    st.className = 'hub-status-msg ' + (kind || 'ok');
  }
  function refreshPwdModalUI() {
    const cfg = getActiveCfg();
    const badge = document.getElementById('hubPwdModeBadge');
    if (badge) {
      badge.textContent = cfg.isCustomLocal
        ? '🛡️ Mode actif : Mot de passe personnalisé sur ce PC (PBKDF2-SHA256, 10 000 tours)'
        : '🛡️ Mode actif : Mot de passe du site en ligne (loubafritz.github.io)';
    }
  }
  function updateStrengthMeter(val) {
    const bar = document.getElementById('hubPwdMeterBar');
    const txt = document.getElementById('hubPwdMeterTxt');
    if (!bar || !txt) return;
    if (!val) { bar.style.width = '0%'; txt.textContent = 'Force : —'; return; }
    let score = 0;
    if (val.length >= 6) score++;
    if (val.length >= 10) score++;
    if (/[a-z]/.test(val) && /[A-Z]/.test(val)) score++;
    if (/\d/.test(val)) score++;
    if (/[^a-zA-Z0-9]/.test(val)) score++;
    const pct = Math.min(100, score * 20);
    const colors = ['#ff5566', '#ff8c42', '#ffd147', '#6be388', '#38e8b0'];
    const labels = ['Faible', 'Passable', 'Correct', 'Fort', 'Très fort 🔒'];
    const idx = Math.max(0, Math.min(4, score - 1));
    bar.style.width = pct + '%';
    bar.style.background = colors[idx];
    txt.textContent = 'Force : ' + labels[idx];
  }
  function validateChangeInputs() {
    const curr = (document.getElementById('hubPwdCurr') || {}).value || '';
    const nw   = (document.getElementById('hubPwdNew') || {}).value || '';
    const cf   = (document.getElementById('hubPwdConfirm') || {}).value || '';
    if (!curr) { setPwdStatus('❌ Saisis d\'abord le mot de passe actuel.', 'err'); return null; }
    if (!verifyPassword(curr).ok) { setPwdStatus('❌ Mot de passe actuel incorrect.', 'err'); return null; }
    if (nw.length < 6) { setPwdStatus('❌ Le nouveau mot de passe doit faire au moins 6 caractères.', 'err'); return null; }
    if (nw !== cf) { setPwdStatus('❌ Les deux nouveaux mots de passe ne correspondent pas.', 'err'); return null; }
    return { newPwd: nw };
  }
  function exportLockedHtmlWithHash(salt, hash, iter) {
    const S = '/' + '*__HUB_LOCK_CFG_START__*' + '/';
    const E = '/' + '*__HUB_LOCK_CFG_END__*' + '/';
    const i0 = BOOT_SNAPSHOT_HTML.indexOf(S);
    const i1 = i0 === -1 ? -1 : BOOT_SNAPSHOT_HTML.indexOf(E, i0 + S.length);
    if (i0 === -1 || i1 === -1) {
      setPwdStatus('❌ Impossible de localiser le bloc cryptographique pour l\'export.', 'err');
      return false;
    }
    const replacement = S + 'const HUB_LOCK_DEFAULT = { v: 1, iter: ' + iter + ', salt: "' + salt + '", hash: "' + hash + '" };' + E;
    const patched = BOOT_SNAPSHOT_HTML.slice(0, i0) + replacement + BOOT_SNAPSHOT_HTML.slice(i1 + E.length);
    const blob = new Blob([patched], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'index.html';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
    return true;
  }
  function isHubAdmin() {
    return !!(window.CS_BRIDGE && window.CS_BRIDGE.isSessionAdmin && window.CS_BRIDGE.isSessionAdmin());
  }
  function exportHtmlWithCloudUrl(cloudUrl) {
    if (!_unlocked || !isHubAdmin()) return false;
    const S = '/' + '*__HUB_CLOUD_CFG_START__*' + '/';
    const E = '/' + '*__HUB_CLOUD_CFG_END__*' + '/';
    const i0 = BOOT_SNAPSHOT_HTML.indexOf(S);
    const i1 = i0 === -1 ? -1 : BOOT_SNAPSHOT_HTML.indexOf(E, i0 + S.length);
    if (i0 === -1 || i1 === -1) return false;
    const safeUrl = String(cloudUrl || '').replace(/["\\\r\n]/g, '');
    const replacement = S + 'const HUB_CLOUD_DEFAULT_URL = "' + safeUrl + '";' + E;
    const patched = BOOT_SNAPSHOT_HTML.slice(0, i0) + replacement + BOOT_SNAPSHOT_HTML.slice(i1 + E.length);
    const blob = new Blob([patched], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'index.html';
    document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
    return true;
  }
  function openPwdModal() {
    if (!_unlocked) return;
    if (!isHubAdmin()) {
      alert('⛔ Accès refusé : réservé aux administrateurs.');
      return;
    }
    setPwdStatus('', '');
    ['hubPwdCurr', 'hubPwdNew', 'hubPwdConfirm'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    updateStrengthMeter('');
    refreshPwdModalUI();
    const pm = document.getElementById('hubPwdModal');
    if (pm) pm.classList.add('open');
  }
  function bindPwdModalEvents() {
    const closeBtn = document.getElementById('hubPwdCloseBtn');
    const newInp   = document.getElementById('hubPwdNew');
    const saveBtn  = document.getElementById('hubPwdSaveLocalBtn');
    const expBtn   = document.getElementById('hubPwdExportBtn');
    const rstBtn   = document.getElementById('hubPwdResetBtn');
    const lockBtn  = document.getElementById('hubPwdLockNowBtn');
    const topPwd   = document.getElementById('hubChangePwdBtn');
    const topLock  = document.getElementById('hubLockNowBtn');

    if (topPwd) topPwd.onclick = () => openPwdModal();
    if (topLock) topLock.onclick = () => lockNow();
    if (closeBtn) closeBtn.onclick = () => { const pm = document.getElementById('hubPwdModal'); if (pm) pm.classList.remove('open'); };
    if (lockBtn) lockBtn.onclick = () => lockNow();
    if (newInp) newInp.addEventListener('input', () => updateStrengthMeter(newInp.value));

    if (saveBtn) saveBtn.onclick = () => {
      if (!isHubAdmin()) { setPwdStatus('⛔ Réservé aux Administrateurs.', 'err'); return; }
      const v = validateChangeInputs();
      if (!v) return;
      const newSalt = randomHex(16);
      const newHash = pbkdf2Sha256Hex(v.newPwd, newSalt, BAKED_ITER_LOCAL);
      try {
        localStorage.setItem(LS_CFG_KEY, JSON.stringify({ v: 1, iter: BAKED_ITER_LOCAL, salt: newSalt, hash: newHash }));
      } catch (_) {}
      clearRememberedSession();
      refreshPwdModalUI();
      ['hubPwdCurr', 'hubPwdNew', 'hubPwdConfirm'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
      updateStrengthMeter('');
      setPwdStatus('✅ Nouveau mot de passe enregistré sur ce PC (haché PBKDF2-SHA256) !', 'ok');
    };

    if (expBtn) expBtn.onclick = () => {
      if (!isHubAdmin()) { setPwdStatus('⛔ Réservé aux Administrateurs.', 'err'); return; }
      const v = validateChangeInputs();
      if (!v) return;
      const newSalt = randomHex(16);
      const newHash = pbkdf2Sha256Hex(v.newPwd, newSalt, BAKED_ITER_LOCAL);
      const cfgSnippet = 'const HUB_LOCK_DEFAULT = { v: 1, iter: ' + BAKED_ITER_LOCAL + ', salt: "' + newSalt + '", hash: "' + newHash + '" };';
      try {
        localStorage.setItem(LS_CFG_KEY, JSON.stringify({ v: 1, iter: BAKED_ITER_LOCAL, salt: newSalt, hash: newHash }));
      } catch (_) {}
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(cfgSnippet).catch(() => {});
      }
      clearRememberedSession();
      refreshPwdModalUI();
      ['hubPwdCurr', 'hubPwdNew', 'hubPwdConfirm'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
      updateStrengthMeter('');
      setPwdStatus('📋 Hash chiffré copié dans le presse-papiers et appliqué sur ce navigateur !', 'ok');
    };

    if (rstBtn) rstBtn.onclick = () => {
      if (!isHubAdmin()) { setPwdStatus('⛔ Réservé aux Administrateurs.', 'err'); return; }
      const curr = (document.getElementById('hubPwdCurr') || {}).value || '';
      if (!curr || !verifyPassword(curr).ok) {
        setPwdStatus('❌ Saisis le mot de passe actuel pour réinitialiser.', 'err');
        return;
      }
      try { localStorage.removeItem(LS_CFG_KEY); } catch (_) {}
      clearRememberedSession();
      refreshPwdModalUI();
      setPwdStatus('♻️ Réinitialisé au mot de passe du site en ligne.', 'ok');
    };
  }
  const BAKED_ITER_LOCAL = HUB_LOCK_DEFAULT.iter || 10000;

  // Anti-F12 / Anti-DOM-Tamper Watchdog
  observer = new MutationObserver(() => {
    if (!_unlocked || !_originOk) enforceLockedState();
  });
  observer.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'], childList: true });
  setInterval(() => { if (!_unlocked) enforceLockedState(); }, 250);

  bindGateEvents();
  bindPwdModalEvents();

  const _hubPwdReq = !(window.CS_BRIDGE && window.CS_BRIDGE.getPolicy && window.CS_BRIDGE.getPolicy().hubPasswordEnabled === false);
  if (_originOk && (!_hubPwdReq || checkRememberedSession())) {
    applyUnlockedUI();
  } else {
    enforceLockedState();
    setTimeout(() => {
      const inp = document.getElementById('hubGateInput');
      if (inp && !_unlocked && !inp.disabled) { try { inp.focus(); } catch (_) {} }
    }, 60);
  }

  function onPolicyUpdated(pol) {
    if (!_originOk || !pol) return;
    if (pol.hubPasswordEnabled === false && !_unlocked) {
      applyUnlockedUI();
      if (typeof ARCADE_HUB !== 'undefined' && ARCADE_HUB.refreshAll) ARCADE_HUB.refreshAll();
    } else if (pol.hubPasswordEnabled === true && _unlocked && !checkRememberedSession()) {
      _unlocked = false;
      enforceLockedState();
    }
  }
  const api = Object.freeze({
    isUnlocked: () => (_originOk && _unlocked),
    isAllowedOrigin: () => _originOk,
    onPolicyUpdated,
    lockNow,
    openPwdModal,
    exportHtmlWithCloudUrl,
    _pbkdf2Hex: pbkdf2Sha256Hex,
    _randomHex: randomHex,
    _ctEqual: ctEqual
  });
  Object.defineProperty(window, 'HUB_LOCK', { value: api, writable: false, configurable: false });
  if (_originOk && _unlocked && window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
  return api;
})();


/* -------------------- FALL GUYS (v1) : jeu plugin games/fall-guys/ (réservé admin) -------------------- */
// Le hub ne lit plus que ses statistiques (couronnes / qualifications) pour l'affichage.
const FG_STATS_KEY = 'fg_v17_stats';
const fgStatsHub = () => { try { return Object.assign({ crowns: 0, quals: 0 }, JSON.parse(localStorage.getItem(FG_STATS_KEY) || '{}')); } catch (_) { return { crowns: 0, quals: 0 }; } };

/* -------------------- JEUX HISTORIQUES → games/<id>/ (v1) --------------------
   Turbo Tacot, Bouée Prout, Roulé-Boulé, Guimauves, Panique en Cuisine et Kofi Rythmique
   sont des jeux plugins (games/<id>/, SDK + games/_sdk/biliba-legacy.js) : plus de code dédié ici.
   Records (records/tt, bp, pc), défis (tt_rec, bp_fin, pc_*, fg_crown) et clés localStorage inchangés. */
const PC_KITCHENS = { bistrot: 'Bistrot Tranquille', tournant: 'Plateau Tournant', banquise: 'Banquise Givrée', rafiot: 'Rafiot Tangueur', camion: 'Camion à Frites', lune: 'Cuisine Lunaire', hante: 'Resto Hanté', foraine: 'Fête Foraine' };

/* -------------------- MULTI-GAME ARCADE HUB CONTROLLER (v21.0) -------------------- */
const ARCADE_HUB = {
  openHub(notifyParty = true) {
    const party = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    if (notifyParty && party && party.role === 'HOST' && window.ACTIVE_GAME !== 'hub') {
      window.CS_BRIDGE.broadcastHubEvent({ type: 'HUB_RETURN' });
    }
    if (window.CS_BRIDGE) window.CS_BRIDGE.leaveToHub(true);
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.leave();
    window.ACTIVE_GAME = 'hub';
    document.getElementById('gameHub').classList.add('open');
    if (window.CS_BRIDGE && window.CS_BRIDGE.refreshPublicRoom) window.CS_BRIDGE.refreshPublicRoom();
    if (window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
    this.refreshAll();
  },
  /* Ferme tous les jeux (historiques + plugins games/) avant d'en lancer un autre */
  leaveAllGames(exceptCs = false) {
    if (window.CS_BRIDGE && !exceptCs) window.CS_BRIDGE.leaveToHub(true);
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.leave();
  },
  ensureAccountAllowed() {
    const pol = (window.CS_BRIDGE && window.CS_BRIDGE.getPolicy) ? window.CS_BRIDGE.getPolicy() : null;
    const acc = (window.CS_BRIDGE && window.CS_BRIDGE.getActiveAccount) ? window.CS_BRIDGE.getActiveAccount() : null;
    if (pol && pol.requireAccountToPlay && !acc) {
      const m = document.getElementById('hubAcctModal');
      if (m) m.classList.add('open');
      if (typeof switchHubAuthTab === 'function') switchHubAuthTab('login');
      const st = document.getElementById('hubAcctStatus');
      if (st) {
        st.style.display = 'block';
        st.textContent = '🔒 Connexion obligatoire : connecte-toi à un compte pour jouer !';
        st.className = 'hub-status-msg err';
      }
      return false;
    }
    return true;
  },
  // (v1) CS:Source est le jeu plugin games/cs-source/ : même lancement que les autres jeux.
  launchCS(fromHostSignal = false) {
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.launch('plugin:cs-source', fromHostSignal);
  },
  // (v1) Fall Guys (ancien) est le jeu plugin games/fall-guys/, réservé aux administrateurs ("adminOnly" dans game.json).
  launchFallGuys(fromHostSignal = false) {
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.launch('plugin:fall-guys', fromHostSignal);
  },
  onHostLaunchedGame(ev) {
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (!this.ensureAccountAllowed()) return;
    // anciens identifiants (avant v1) → jeux plugins games/<id>/
    const OLD = { fallguys: 'fall-guys', cs: 'cs-source', rouleboule: 'roule-boule', turbotacot: 'turbo-tacot', boueeprout: 'bouee-prout', guimauves: 'guimauves', paniquecuisine: 'panique-cuisine', kofirythmique: 'kofi-rythmique' };
    if (typeof ev.game === 'string' && OLD[ev.game]) ev = Object.assign({}, ev, { game: 'plugin:' + OLD[ev.game] });
    if (typeof ev.game === 'string' && ev.game.startsWith('plugin:') && window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.launch(ev.game, true);
  },
  onHostReturnedHub() {
    this.openHub(false);
    const hs = document.getElementById('hubPartyStatus');
    if (hs) { hs.textContent = '👑 L\'Hôte est revenu sur BilIbA — prêt à choisir le prochain jeu !'; hs.className = 'hub-status-msg ok'; }
  },
  refreshStats() {
    const csEl = document.getElementById('hubCsStats');
    if (csEl && window.CS_BRIDGE) csEl.textContent = window.CS_BRIDGE.getSummary();
    const acc = window.CS_BRIDGE ? window.CS_BRIDGE.getActiveAccount() : null;
    const fgStats = fgStatsHub();
    const totCrowns = Math.max(fgStats.crowns, acc ? (acc.fgCrowns || 0) : 0);
    const totQuals = Math.max(fgStats.quals, acc ? (acc.fgQuals || 0) : 0);
    const fgEl = document.getElementById('hubFgStats');
    if (fgEl) fgEl.textContent = `👑 ${totCrowns} Couronne${totCrowns > 1 ? 's' : ''} • 🏅 ${totQuals} Qualifications • 13 Épreuves XL`;
    if (window.HUB_AP && window.HUB_AP.renderSpotlight) window.HUB_AP.renderSpotlight();
    const nickInp = document.getElementById('hubNickInput');
    if (nickInp && window.CS_BRIDGE && document.activeElement !== nickInp) {
      const n = window.CS_BRIDGE.getNick();
      if (n) nickInp.value = n;
    }
  },
  refreshAccountUI() {
    if (!window.CS_BRIDGE) return;
    const acc = window.CS_BRIDGE.getActiveAccount();
    const isAdminSess = !!(window.CS_BRIDGE.isSessionAdmin && window.CS_BRIDGE.isSessionAdmin());
    const imp = window.CS_BRIDGE.getImpersonator ? window.CS_BRIDGE.getImpersonator() : null;

    // Admin-Only Top Bar Buttons (ONLY Admins can open Admin Panel or change Hub password!)
    const pol = window.CS_BRIDGE.getPolicy ? window.CS_BRIDGE.getPolicy() : { hubPasswordEnabled: true, requireAccountToPlay: false, allowRegistration: true };
    const adminBtn = document.getElementById('hubAdminBtn');
    const pwdBtn   = document.getElementById('hubChangePwdBtn');
    const lockBtn  = document.getElementById('hubLockNowBtn');
    if (adminBtn) adminBtn.style.display = isAdminSess ? '' : 'none';
    if (pwdBtn)   pwdBtn.style.display   = isAdminSess ? '' : 'none';
    if (lockBtn)  lockBtn.style.display  = pol.hubPasswordEnabled ? '' : 'none';
    const fgCardLeg = document.getElementById('hubCardFgLegacy');
    if (fgCardLeg) fgCardLeg.classList.toggle('legacy-locked', !isAdminSess);
    if (this.refreshPartyUI) this.refreshPartyUI();

    // Mandatory account banner
    const reqBan = document.getElementById('hubRequireAcctBanner');
    if (reqBan) reqBan.classList.toggle('open', !!(pol.requireAccountToPlay && !acc));

    // Registration open/closed UI in Hub Auth Modal & CS Auth Tab
    const tabReg = document.getElementById('hubAuthTabReg');
    const regClosed = document.getElementById('hubRegClosedNotice');
    const csRegBtn = document.getElementById('authRegBtn');
    if (tabReg) tabReg.style.display = pol.allowRegistration ? '' : 'none';
    if (regClosed) regClosed.style.display = pol.allowRegistration ? 'none' : 'block';
    if (csRegBtn) csRegBtn.style.display = pol.allowRegistration ? '' : 'none';
    if (!pol.allowRegistration && typeof switchHubAuthTab === 'function') {
      const pR = document.getElementById('hubAuthRegPane');
      if (pR && pR.style.display !== 'none') switchHubAuthTab('login');
    }

    // Impersonation Banner
    const impBar = document.getElementById('hubImpersonateBar');
    const impTxt = document.getElementById('hubImpersonateText');
    if (impBar) {
      if (imp && acc) {
        impBar.classList.add('open');
        if (impTxt) impTxt.textContent = `🕵️ Accès Admin (${imp.name}) connecté sur le compte "${acc.name}"`;
      } else {
        impBar.classList.remove('open');
      }
    }

    const acctPill = document.getElementById('hubAcctPill');
    const pillRank = document.getElementById('hubAcctRank');
    const pillName = document.getElementById('hubAcctName');
    const authBox  = document.getElementById('hubAcctAuthBox');
    const logBox   = document.getElementById('hubAcctLoggedBox');
    if (acctPill) acctPill.classList.toggle('logged', !!acc);
    if (acc) {
      if (pillName) pillName.textContent = (acc.isAdmin ? '👑 ' : '') + acc.name;
      if (pillRank) {
        if (acc.isAdmin) {
          pillRank.style.display = 'inline-flex';
          pillRank.textContent = 'ADMIN';
          pillRank.style.background = 'linear-gradient(135deg,#ffd54a,#ff9800)';
          pillRank.style.color = '#2b1600';
        } else {
          pillRank.style.display = 'none';
        }
      }
      if (authBox) authBox.style.display = 'none';
      if (logBox) logBox.style.display = 'flex';

      const pr = document.getElementById('hubProfRank');
      if (pr) { pr.textContent = acc.rank.tag; pr.style.background = acc.rank.bg; pr.style.color = acc.rank.fg; pr.style.display = window.BILIBA_CS_RETIRED ? 'none' : ''; }
      const pid = document.getElementById('hubProfId'); if (pid) pid.textContent = '';
      const pn = document.getElementById('hubProfName'); if (pn) pn.textContent = (acc.isAdmin ? '👑 ' : '') + acc.name;
      const prb = document.getElementById('hubProfRoleBadge');
      if (prb) {
        if (acc.isFounder) { prb.textContent = '👑 FONDATEUR'; prb.className = 'hub-role-badge founder'; }
        else if (acc.isAdmin) { prb.textContent = '👑 ADMIN'; prb.className = 'hub-role-badge admin'; }
        else { prb.textContent = '👤 JOUEUR'; prb.className = 'hub-role-badge player'; }
      }
      const pt = document.getElementById('hubProfRankTitle'); if (pt) pt.textContent = window.BILIBA_CS_RETIRED ? (acc.isAdmin ? 'Admin' : 'Joueur') : acc.rank.name;
      const ps = document.getElementById('hubProfSub');
      if (ps) ps.textContent = window.BILIBA_CS_RETIRED ? `👑 ${Math.max(fgStatsHub().crowns, acc.fgCrowns || 0)} Couronne(s) Roulé-Boulé` : `${acc.elo} ELO • ${acc.stats.wins || 0} Victoires CS • 👑 ${Math.max(fgStatsHub().crowns, acc.fgCrowns || 0)} Couronne(s) Roulé-Boulé`;
      const paBtn = document.getElementById('hubProfAdminOpenBtn');
      if (paBtn) paBtn.style.display = isAdminSess ? '' : 'none';
      const sr = document.getElementById('hubProfStatsRow');
      if (sr) {
        const kd = ((acc.stats.kills || 0) / Math.max(1, acc.stats.deaths || 0)).toFixed(2);
        sr.innerHTML = (window.BILIBA_CS_RETIRED ? [
          [Math.max(fgStatsHub().crowns, acc.fgCrowns || 0), '👑 Couronnes'],
        ] : [
          [acc.elo, 'ELO CS:GO'],
          [acc.stats.kills || 0, 'Kills CS'],
          [kd, 'Ratio K/D'],
          [Math.max(fgStatsHub().crowns, acc.fgCrowns || 0), '👑 Couronnes RB'],
        ]).map(([v, l]) => `<div style="background:rgba(255,255,255,0.06);border-radius:9px;padding:7px 9px;text-align:center;"><div style="font-size:15px;font-weight:900;color:#ffe47a;">${v}</div><div style="font-size:10.5px;color:#9eb2d4;">${l}</div></div>`).join('');
      }
    } else {
      if (pillName) pillName.textContent = 'Connexion';
      if (pillRank) pillRank.style.display = 'none';
      if (authBox) authBox.style.display = 'flex';
      if (logBox) logBox.style.display = 'none';
      const locals = window.CS_BRIDGE.listLocalAccounts();
      const qw = document.getElementById('hubQuickAccountsWrap');
      const ql = document.getElementById('hubQuickAccountsList');
      if (qw && ql) {
        qw.style.display = locals.length ? 'flex' : 'none';
        ql.innerHTML = locals.map(a => {
          const safe = String(a.name).replace(/</g, '&lt;');
          const tag = a.isAdmin ? '👑 ' : '';
          const banTxt = a.banned ? ' 🚫' : '';
          return `<button class="hub-btn-ghost" data-hqa="${safe}" style="padding:4px 9px;font-size:11.5px;${a.banned ? 'opacity:0.55;border-color:#ff6b7c;' : ''}">${tag}${safe}${banTxt}</button>`;
        }).join('');
        ql.querySelectorAll('[data-hqa]').forEach(btn => {
          btn.onclick = () => {
            const ui = document.getElementById('hubAuthUser');
            if (ui) ui.value = btn.dataset.hqa;
            const pi = document.getElementById('hubAuthPin');
            if (pi) pi.focus();
          };
        });
      }
    }
    const ai = document.getElementById('hubAutoExportInfo');
    if (ai) {
      const txt = window.CS_BRIDGE.getAutoExportText();
      if (txt) ai.textContent = txt;
    }
    this.refreshAdminUI();
  },
  _adminFilter: 'all',
  _adminInspectKey: null,
  setAdminStatus(msg, kind = 'ok') {
    const el = document.getElementById('hubAdminStatus');
    if (!el) return;
    if (!msg) { el.style.display = 'none'; el.textContent = ''; return; }
    el.style.display = 'block';
    el.textContent = msg;
    el.className = 'hub-status-msg ' + kind;
  },
  refreshAdminUI() {
    const modal = document.getElementById('hubAdminModal');
    if (!modal || !modal.classList.contains('open')) return;
    if (!window.CS_BRIDGE || !window.CS_BRIDGE.isSessionAdmin()) {
      modal.classList.remove('open');
      return;
    }
    const all = window.CS_BRIDGE.adminListAccounts() || [];
    const adminsCount = all.filter(a => a.isAdmin).length;
    const onlineCount = all.filter(a => a.isOnline).length;
    const bannedCount = all.filter(a => a.banned).length;
    const cloudUrl = window.CS_BRIDGE.getCloudUrl ? window.CS_BRIDGE.getCloudUrl() : '';

    const kpiEl = document.getElementById('hubAdminKpis');
    if (kpiEl) {
      kpiEl.innerHTML = [
        [all.length, '👥 Comptes totaux'],
        [adminsCount, '👑 Administrateurs'],
        [onlineCount, '🟢 En ligne'],
        [bannedCount, '🚫 Bannis'],
        [cloudUrl ? '☁️ Cloud' : '🌐 Local+P2P', 'Synchro']
      ].map(([v, l]) => `<div class="hub-admin-kpi"><b>${v}</b><span>${l}</span></div>`).join('');
    }

    const q = ((document.getElementById('hubAdminSearch') || {}).value || '').trim().toLowerCase();
    const f = this._adminFilter || 'all';
    const filtered = all.filter(a => {
      if (f === 'admin' && !a.isAdmin) return false;
      if (f === 'player' && a.isAdmin) return false;
      if (f === 'online' && !a.isOnline) return false;
      if (f === 'banned' && !a.banned) return false;
      if (q && !a.name.toLowerCase().includes(q)) return false;
      return true;
    });

    const listEl = document.getElementById('hubAdminList');
    if (!listEl) return;
    if (!filtered.length) {
      listEl.innerHTML = '<div style="text-align:center;padding:24px;color:var(--ap-muted);font-size:13px;font-weight:600;">Aucun compte ne correspond à ce filtre.</div>';
      return;
    }
    listEl.innerHTML = filtered.map(a => {
      const safeName = String(a.name).replace(/</g, '&lt;');
      const safeReason = String(a.banReason || '').replace(/</g, '&lt;');
      const rowCls = 'hub-admin-row' + (a.isFounder ? ' is-founder' : '') + (a.banned ? ' is-banned' : '');
      const roleBadge = a.isFounder
        ? '<span class="hub-role-badge founder">👑 FONDATEUR</span>'
        : (a.isAdmin ? '<span class="hub-role-badge admin">👑 ADMIN</span>' : '<span class="hub-role-badge player">👤 JOUEUR</span>');
      const banBadge = a.banned ? `<span class="hub-role-badge banned">🚫 BANNI</span>` : '';
      const onBadge = a.isOnline ? '<span class="hub-role-badge online">🟢 EN LIGNE</span>' : '';
      const actTag = a.isActive ? '<span style="font-size:11px;color:var(--ap-accent);font-weight:800;">(Actif)</span>' : '';
      const created = a.createdAt ? new Date(a.createdAt).toLocaleDateString('fr-FR') : '—';
      return `<div class="${rowCls}" data-ak="${a.key}">
        <div style="display:flex;flex-direction:column;gap:4px;min-width:220px;flex:1;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong style="font-size:15px;color:var(--ap-ink);">${a.isAdmin ? '👑 ' : ''}${safeName}</strong>
            ${roleBadge}${banBadge}${onBadge}${actTag}
          </div>
          <div style="font-size:11.5px;color:var(--ap-muted);font-weight:600;">
            ${window.BILIBA_CS_RETIRED ? `👑 ${a.fgCrowns || 0} couronne(s)` : `[${a.rank.tag}] ${a.elo} ELO • ${a.stats.kills || 0} Kills • 👑 ${a.fgCrowns || 0} RB`} • Créé le ${created} • Source: ${a.source}
            ${a.banned && safeReason ? ` • <span style="color:#DC2626;font-weight:700;">Motif : ${safeReason}</span>` : ''}
          </div>
        </div>
        <div class="hub-admin-acts">
          <button class="hub-mini-act" data-act="profile" data-k="${a.key}">👤 Profil</button>
          <button class="hub-mini-act cyan" data-act="inspect" data-k="${a.key}">🔑 Accéder</button>
          <button class="hub-mini-act gold" data-act="role" data-k="${a.key}" ${a.isFounder ? 'disabled title="Le Fondateur reste toujours Admin"' : ''}>${a.isAdmin ? '⬇️ Retirer Admin' : '👑 +Admin'}</button>
          <button class="hub-mini-act ${a.banned ? 'ok' : 'warn'}" data-act="ban" data-k="${a.key}" ${a.isFounder ? 'disabled title="Impossible de bannir le Fondateur"' : ''}>${a.banned ? '✅ Débannir' : '🚫 Bannir'}</button>
          <button class="hub-mini-act red" data-act="del" data-k="${a.key}" ${a.isFounder ? 'disabled title="Impossible de supprimer le Fondateur"' : ''}>🗑️ Supprimer</button>
        </div>
      </div>`;
    }).join('');

    listEl.querySelectorAll('[data-act]').forEach(btn => {
      btn.onclick = () => {
        const act = btn.dataset.act, k = btn.dataset.k;
        const target = all.find(x => x.key === k);
        if (!target) return;
        if (act === 'profile') {
          // (v1.8) profil complet du joueur (dernière connexion, stats, parties) — hub/hub-profiles.js
          if (window.BILIBA_PROFILES && window.BILIBA_PROFILES.open) window.BILIBA_PROFILES.open({ key: target.key, name: target.name });
        } else if (act === 'inspect') {
          this.openAdminInspect(target);
        } else if (act === 'role') {
          const next = target.isAdmin ? 'player' : 'admin';
          const res = window.CS_BRIDGE.adminSetRole(k, next);
          this.setAdminStatus(res.msg, res.ok ? 'ok' : 'err');
          this.refreshAll();
        } else if (act === 'ban') {
          if (target.banned) {
            const res = window.CS_BRIDGE.adminSetBan(k, false, '');
            this.setAdminStatus(res.msg, res.ok ? 'ok' : 'err');
          } else {
            const reason = prompt(`Motif du bannissement pour "${target.name}" :`, 'Non-respect des règles');
            if (reason === null) return;
            const res = window.CS_BRIDGE.adminSetBan(k, true, reason);
            this.setAdminStatus(res.msg, res.ok ? 'ok' : 'err');
          }
          this.refreshAll();
        } else if (act === 'del') {
          if (!confirm(`Supprimer définitivement le compte "${target.name}" ?`)) return;
          const res = window.CS_BRIDGE.adminDeleteAccount(k);
          if (this._adminInspectKey === k) {
            this._adminInspectKey = null;
            const box = document.getElementById('hubAdminInspectBox');
            if (box) box.classList.remove('open');
          }
          this.setAdminStatus(res.msg, res.ok ? 'ok' : 'err');
          this.refreshAll();
        }
      };
    });

    const cloudInp = document.getElementById('hubCloudUrlInput');
    if (cloudInp && document.activeElement !== cloudInp) cloudInp.value = cloudUrl;
    const pol = window.CS_BRIDGE.getPolicy ? window.CS_BRIDGE.getPolicy() : { hubPasswordEnabled: false, requireAccountToPlay: false, allowRegistration: true };
    const tPwd = document.getElementById('hubPolHubPwdToggle'), lPwd = document.getElementById('hubPolHubPwdLbl');
    const tReq = document.getElementById('hubPolReqAcctToggle'), lReq = document.getElementById('hubPolReqAcctLbl');
    const tReg = document.getElementById('hubPolAllowRegToggle'), lReg = document.getElementById('hubPolAllowRegLbl');
    if (tPwd) tPwd.checked = !!pol.hubPasswordEnabled;
    if (lPwd) { lPwd.textContent = pol.hubPasswordEnabled ? 'ON' : 'OFF'; lPwd.style.color = pol.hubPasswordEnabled ? '#8effc4' : '#ff9ba8'; }
    if (tReq) tReq.checked = !!pol.requireAccountToPlay;
    if (lReq) { lReq.textContent = pol.requireAccountToPlay ? 'ON' : 'OFF'; lReq.style.color = pol.requireAccountToPlay ? '#8effc4' : '#cbd8ee'; }
    if (tReg) tReg.checked = !!pol.allowRegistration;
    if (lReg) { lReg.textContent = pol.allowRegistration ? 'ON' : 'OFF'; lReg.style.color = pol.allowRegistration ? '#8effc4' : '#ff9ba8'; }
  },
  openAdminInspect(target) {
    this._adminInspectKey = target.key;
    const box = document.getElementById('hubAdminInspectBox');
    if (!box) return;
    document.getElementById('hubAdminInspectTitle').textContent = `🔑 Accès & Contrôle du compte — ${target.name}`;
    document.getElementById('hubAdminInspectMeta').innerHTML =
      `Rôle : <strong>${target.isFounder ? '👑 Administrateur Fondateur' : (target.isAdmin ? '👑 Administrateur' : '👤 Joueur')}</strong> • Statut : <strong>${target.banned ? '🚫 Banni (' + (target.banReason || '—').replace(/</g, '&lt;') + ')' : (target.isOnline ? '🟢 En ligne' : '⚪ Hors ligne')}</strong><br/>` +
      (window.BILIBA_CS_RETIRED ? '' : `Stats CS : ${target.stats.kills || 0} Kills / ${target.stats.deaths || 0} Morts / ${target.stats.wins || 0} Victoires • `) + `Roulé-Boulé : 👑 ${target.fgCrowns || 0} Couronnes / 🏅 ${target.fgQuals || 0} Qualifs`;
    document.getElementById('hubAdminEditElo').value = target.elo;
    { const lbl = document.getElementById('hubAdminEditElo').closest('label'); if (lbl) lbl.style.display = window.BILIBA_CS_RETIRED ? 'none' : ''; } // (v1.8) CS:Source retiré
    document.getElementById('hubAdminEditCrowns').value = target.fgCrowns || 0;
    document.getElementById('hubAdminEditPwd').value = '';
    this.renderAdminEditMore(target);
    box.classList.add('open');
  },
  // (v1.8) Admin : nom affiché + qualifs + records et parties de tous les jeux (modifiables / supprimables)
  renderAdminEditMore(target) {
    const raw = (window.ACCOUNTS && ACCOUNTS.db && ACCOUNTS.db.accounts && ACCOUNTS.db.accounts[target.key]) || {};
    const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const nameEl = document.getElementById('hubAdminEditName');
    if (nameEl) { nameEl.value = raw.name || target.name || ''; nameEl.dataset.orig = nameEl.value; nameEl.title = 'Le pseudo de connexion reste « ' + (target.key || '') + ' »'; }
    const qEl = document.getElementById('hubAdminEditQuals');
    if (qEl) qEl.value = raw.fgQuals || target.fgQuals || 0;
    const more = document.getElementById('hubAdminEditMore');
    if (!more) return;
    const mans = (window.BILIBA_PLUGINS && BILIBA_PLUGINS._manifests) ? BILIBA_PLUGINS._manifests : new Map();
    const gameName = id => {
      const g = String(id || '').replace(/^plugin:/, '');
      const m = mans.get ? mans.get(g) : null;
      if (m) return (m.emoji ? m.emoji + ' ' : '') + (m.short || m.name || g);
      return ({ rb: '🎳 Roulé-Boulé', 'roule-boule': '🎳 Roulé-Boulé', tt: '🏎️ Turbo Tacot', 'turbo-tacot': '🏎️ Turbo Tacot', bp: '💨 Bouée Prout', 'bouee-prout': '💨 Bouée Prout', pc: '🍳 Panique en Cuisine', 'panique-cuisine': '🍳 Panique en Cuisine', gm: '🍡 Guimauves', guimauves: '🍡 Guimauves', kr: '🥁 Kofi Rythmique', 'kofi-rythmique': '🥁 Kofi Rythmique' })[g] || g;
    };
    const TRACKS = { prairie: '🌿 Prairie Pépère', dunes: '🏜️ Dunes Dorées', col: '❄️ Col Givré', neonice: '❄️ Glace-Néon Nocturne' };
    const inp = (attrs, val, w) => `<input class="hub-input" type="number" step="any" ${attrs} value="${esc(val)}" data-orig="${esc(val)}" style="width:${w || 90}px;padding:4px 6px;font-size:12px;" />`;
    const row = (label, inputs) => `<div class="hub-adm-rec" style="display:flex;align-items:center;gap:6px;justify-content:space-between;padding:4px 0;border-bottom:1px dashed rgba(127,127,127,.18);font-size:12px;"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${label}</span>${inputs}</div>`;
    const recRows = [];
    for (const [tid, r] of Object.entries(raw.ttRecords || {})) if (r && typeof r.time === 'number') recRows.push(row(esc(gameName('turbo-tacot') + ' · ' + (TRACKS[tid] || tid)) + ' <span style="opacity:.6">(s)</span>', inp(`data-rk="tt" data-id="${esc(tid)}"`, r.time)));
    if (raw.bpBest && typeof raw.bpBest.time === 'number') recRows.push(row(esc(gameName('bouee-prout')) + ' <span style="opacity:.6">(s)</span>', inp('data-rk="bp" data-id="bp"', raw.bpBest.time)));
    for (const [kid, r] of Object.entries(raw.pcRecords || {})) if (r && typeof r === 'object') recRows.push(row(esc(gameName('panique-cuisine') + ' · ' + ((typeof PC_KITCHENS !== 'undefined' && PC_KITCHENS[kid]) || kid)),
      inp(`data-rk="pc" data-id="${esc(kid)}" data-f="score" title="Score"`, r.score || 0, 80) + inp(`data-rk="pc" data-id="${esc(kid)}" data-f="stars" min="0" max="3" title="Étoiles (0-3)"`, r.stars || 0, 48)));
    for (const [gid, boards] of Object.entries(raw.pluginRecords || {})) {
      if (!boards || typeof boards !== 'object' || gid.startsWith('_') || (gid === 'cs-source' && window.BILIBA_CS_RETIRED)) continue;
      for (const [bd, e] of Object.entries(boards)) if (e && typeof e.value === 'number')
        recRows.push(row(esc(gameName(gid) + (bd !== 'best' ? ' · ' + bd : '')) + (e.label ? ' <span style="opacity:.6">(' + esc(e.label) + ')</span>' : ''), inp(`data-rk="plugin" data-id="${esc(gid)}" data-bd="${esc(bd)}"`, e.value)));
    }
    const playRows = Object.entries(raw.plays || {}).filter(([g]) => !(window.BILIBA_CS_RETIRED && /cs-source|^cs$/.test(g)))
      .map(([g, n]) => row(esc(gameName(g)), inp(`data-pk="${esc(g)}" min="0"`, Number(n) || 0, 70)));
    const opts = [...(mans.keys ? mans.keys() : [])].filter(g => !(g === 'cs-source' && window.BILIBA_CS_RETIRED))
      .map(g => `<option value="${esc(g)}">${esc(gameName(g))}</option>`).join('');
    const sec = t => `<div style="font-size:11.5px;font-weight:800;color:var(--ap-muted);margin:10px 0 2px;">${t}</div>`;
    more.innerHTML =
      sec('🏆 Records <span style="font-weight:600;opacity:.75">— vide = supprimer</span>') +
      (recRows.join('') || '<div style="font-size:12px;opacity:.6;padding:4px 0;">Aucun record.</div>') +
      `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px;font-size:12px;">➕ <select id="hubAdmAddRecGame" class="hub-input" style="padding:4px 6px;font-size:12px;max-width:170px;"><option value="">Ajouter un record…</option>${opts}</select>${inp('id="hubAdmAddRecVal" placeholder="valeur"', '', 90)}</div>` +
      sec('🎮 Parties jouées <span style="font-weight:600;opacity:.75">— 0 = supprimer</span>') +
      (playRows.join('') || '<div style="font-size:12px;opacity:.6;padding:4px 0;">Aucune partie comptée.</div>') +
      `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px;font-size:12px;">➕ <select id="hubAdmAddPlayGame" class="hub-input" style="padding:4px 6px;font-size:12px;max-width:170px;"><option value="">Ajouter des parties…</option>${opts}</select>${inp('id="hubAdmAddPlayVal" placeholder="nombre" min="0"', '', 70)}</div>`;
  },
  collectAdminEditPatch() {
    const patch = {};
    const nameEl = document.getElementById('hubAdminEditName');
    if (nameEl && nameEl.value.trim() && nameEl.value.trim() !== (nameEl.dataset.orig || '')) patch.name = nameEl.value.trim();
    const q = Number((document.getElementById('hubAdminEditQuals') || {}).value);
    if (isFinite(q)) patch.fgQuals = q;
    const more = document.getElementById('hubAdminEditMore');
    if (!more) return patch;
    const val = el => (el.value.trim() === '' ? null : Number(el.value));
    const changed = el => el.value.trim() !== (el.dataset.orig || '');
    const rec = {};
    const pcSeen = {};
    more.querySelectorAll('[data-rk]').forEach(el => {
      const k = el.dataset.rk, id = el.dataset.id;
      if (k === 'pc') {
        if (pcSeen[id]) return; pcSeen[id] = 1;
        const sc = more.querySelector(`[data-rk="pc"][data-id="${CSS.escape(id)}"][data-f="score"]`);
        const st = more.querySelector(`[data-rk="pc"][data-id="${CSS.escape(id)}"][data-f="stars"]`);
        if (!changed(sc) && !changed(st)) return;
        rec.pc = rec.pc || {};
        rec.pc[id] = (sc.value.trim() === '' && st.value.trim() === '') ? null : { score: Number(sc.value) || 0, stars: Number(st.value) || 0 };
        return;
      }
      if (!changed(el)) return;
      const v = val(el);
      if (v !== null && !isFinite(v)) return;
      if (k === 'tt') { rec.tt = rec.tt || {}; rec.tt[id] = v; }
      else if (k === 'bp') rec.bp = v;
      else if (k === 'plugin') { rec.plugin = rec.plugin || {}; (rec.plugin[id] = rec.plugin[id] || {})[el.dataset.bd] = v; }
    });
    const ag = (document.getElementById('hubAdmAddRecGame') || {}).value, av = (document.getElementById('hubAdmAddRecVal') || {}).value;
    if (ag && av !== '' && isFinite(Number(av))) { rec.plugin = rec.plugin || {}; (rec.plugin[ag] = rec.plugin[ag] || {}).best = Number(av); }
    if (Object.keys(rec).length) patch.records = rec;
    const plays = {};
    more.querySelectorAll('[data-pk]').forEach(el => { if (changed(el)) plays[el.dataset.pk] = val(el) === null ? null : Number(el.value); });
    const pg = (document.getElementById('hubAdmAddPlayGame') || {}).value, pv = (document.getElementById('hubAdmAddPlayVal') || {}).value;
    if (pg && pv !== '' && isFinite(Number(pv))) plays[pg] = Number(pv);
    if (Object.keys(plays).length) patch.plays = plays;
    return patch;
  },
  refreshPartyUI() {
    if (!window.CS_BRIDGE) return;
    const p = window.CS_BRIDGE.getPartyState();
    const badge = document.getElementById('hubPartyBadge');
    const idleBox = document.getElementById('hubPartyIdleControls');
    const actBox  = document.getElementById('hubPartyActiveControls');
    const codeEl  = document.getElementById('hubRoomCodeDisplay');
    const hintEl  = document.getElementById('hubPartyRoleHint');
    const cntEl   = document.getElementById('hubPartyCount');
    const rosEl   = document.getElementById('hubPartyRoster');
    const csBtn   = document.getElementById('hubPlayCsBtn');
    const rbBtn   = document.getElementById('hubPlayRbBtn');
    const fgBtn   = document.getElementById('hubPlayFgBtn');
    const ttBtn   = document.getElementById('hubPlayTtBtn');
    const bpBtn   = document.getElementById('hubPlayBpBtn');
    const isAdminSess = !!(window.CS_BRIDGE.isSessionAdmin && window.CS_BRIDGE.isSessionAdmin());

    const visPill = document.getElementById('hubToggleVisBtn');
    const pubWrap = document.getElementById('hubPublicRoomsWrap');
    if (p.role === 'SOLO') {
      if (badge) { badge.textContent = 'SOLO'; badge.style.background = 'rgba(255,255,255,0.12)'; }
      if (idleBox) idleBox.style.display = 'flex';
      if (actBox) actBox.style.display = 'none';
      if (pubWrap) pubWrap.style.display = 'flex';
      if (cntEl) cntEl.textContent = `1 / ${p.maxPlayers}`;
      if (rosEl) rosEl.innerHTML = `<div class="hub-roster-row"><span>👤 ${window.CS_BRIDGE.getNick().replace(/</g, '&lt;')} (Solo)</span><span style="color:#8ea6ce;font-size:11px;">Prêt</span></div>`;
      if (csBtn) { csBtn.disabled = false; csBtn.textContent = '▶ Jouer'; }
      if (rbBtn) { rbBtn.disabled = false; rbBtn.textContent = '▶ Jouer'; }
      if (fgBtn) {
        fgBtn.disabled = !isAdminSess;
        fgBtn.textContent = isAdminSess ? '▶ Jouer' : '🔒 Admin';
        fgBtn.title = isAdminSess ? 'Fall Guys 3D (Ancien — Accès Admin)' : 'Réservé aux Administrateurs — joue à Roulé-Boulé !';
      }
      if (ttBtn) { ttBtn.disabled = false; ttBtn.textContent = '▶ Jouer'; }
      if (bpBtn) { bpBtn.disabled = false; bpBtn.textContent = '▶ Jouer'; }
    } else {
      const isHost = (p.role === 'HOST');
      const isConnectingClient = (!isHost && !p.connected);
      const count = Math.max(1, p.players.length);
      if (badge) {
        badge.textContent = isHost
          ? `👑 HÔTE #${p.roomCode}`
          : (isConnectingClient ? '⏳ CONNEXION…' : (p.transport === 'RELAY' ? `☁️ CLIENT #${p.roomCode}` : `🔗 CLIENT #${p.roomCode}`));
        badge.style.background = isHost
          ? 'rgba(255,198,64,0.28)'
          : (isConnectingClient ? 'rgba(245,158,11,0.22)' : 'rgba(54,202,255,0.28)');
      }
      if (idleBox) idleBox.style.display = 'none';
      if (actBox) actBox.style.display = 'flex';
      if (pubWrap) pubWrap.style.display = 'none';
      if (codeEl) codeEl.textContent = p.roomCode || '----';
      if (visPill) {
        visPill.style.display = isHost ? 'inline-flex' : 'none';
        visPill.textContent = p.isPublic ? '🌐 Public' : '🔒 Privé';
        visPill.classList.toggle('is-private', !p.isPublic);
        visPill.title = p.isPublic ? 'Salon public (visible dans le menu) — cliquer pour passer en privé' : 'Salon privé (code à 4 chiffres requis) — cliquer pour rendre public';
      }
      if (hintEl) hintEl.textContent = isHost
        ? `👑 Tu es l'Hôte (${count} joueur${count > 1 ? 's' : ''}) — lance CS:Source, Roulé-Boulé 3D, Turbo Tacot 3D ou Bouée Prout 3D ci-dessous !`
        : (isConnectingClient
          ? `⏳ Connexion au salon #${p.roomCode} en cours…`
          : `✅ Connecté au salon #${p.roomCode}${p.transport === 'RELAY' ? ' (Relais Cloud)' : ''} — en attente que l'Hôte lance un jeu...`);
      if (cntEl) cntEl.textContent = isConnectingClient ? `… / ${p.maxPlayers}` : `${count} / ${p.maxPlayers}`;
      if (rosEl) {
        if (isConnectingClient) {
          rosEl.innerHTML = '<div class="hub-roster-row"><span>⏳ Connexion au salon en cours…</span><span style="color:var(--ap-muted);font-size:11px;">Patientez</span></div>';
        } else {
          rosEl.innerHTML = p.players.map(pl => {
            const rTag = (pl.rank && !window.BILIBA_CS_RETIRED) ? `<span class="hub-acct-rank" style="background:${pl.rank.bg};color:${pl.rank.fg};margin-right:6px;">${pl.rank.tag}</span>` : '';
            const crown = (/louis/i.test(pl.name) || (window.CS_BRIDGE && window.CS_BRIDGE.isAdminName && window.CS_BRIDGE.isAdminName(pl.name))) ? '👑 ' : '';
            const kick = (isHost && !pl.isHost) ? `<button class="hub-btn-danger" data-hkick="${pl.cid}" style="padding:1px 7px;font-size:10.5px;margin-left:6px;">✕</button>` : '';
            const rtt = pl.isHost ? 'Hôte' : `${pl.rttMs || 2} ms`;
            return `<div class="hub-roster-row"><span>${rTag}${crown}${pl.name.replace(/</g, '&lt;')}</span><span><span style="color:#96e6b3;font-size:11px;">${rtt}</span>${kick}</span></div>`;
          }).join('');
          rosEl.querySelectorAll('[data-hkick]').forEach(btn => {
            btn.onclick = () => window.CS_BRIDGE.kickPeer(btn.dataset.hkick);
          });
        }
      }
      if (csBtn) {
        csBtn.disabled = !isHost;
        csBtn.textContent = isHost ? `▶ Lancer (${count})` : (isConnectingClient ? '⏳ Connexion…' : '⏳ Hôte');
      }
      if (rbBtn) {
        rbBtn.disabled = !isHost;
        rbBtn.textContent = isHost ? `▶ Lancer (${count})` : (isConnectingClient ? '⏳ Connexion…' : '⏳ Hôte');
      }
      if (fgBtn) {
        if (!isAdminSess) {
          fgBtn.disabled = true;
          fgBtn.textContent = '🔒 Admin';
          fgBtn.title = 'Réservé aux Administrateurs — joue à Roulé-Boulé !';
        } else {
          fgBtn.disabled = !isHost;
          fgBtn.textContent = isHost ? `▶ Lancer (${count})` : (isConnectingClient ? '⏳ Connexion…' : '⏳ Hôte');
          fgBtn.title = 'Fall Guys 3D (Ancien — Accès Admin)';
        }
      }
      if (ttBtn) {
        ttBtn.disabled = !isHost;
        ttBtn.textContent = isHost ? `▶ Lancer (${count})` : (isConnectingClient ? '⏳ Connexion…' : '⏳ Hôte');
      }
      if (bpBtn) {
        bpBtn.disabled = !isHost;
        bpBtn.textContent = isHost ? `▶ Lancer (${count})` : (isConnectingClient ? '⏳ Connexion…' : '⏳ Hôte');
      }
    }
    const fgCardLeg2 = document.getElementById('hubCardFgLegacy');
    if (fgCardLeg2) fgCardLeg2.classList.toggle('legacy-locked', !isAdminSess);
    if (window.HUB_AP && window.HUB_AP.renderAll) window.HUB_AP.renderAll();
    if (String(window.ACTIVE_GAME).startsWith('plugin:') && window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.pushPartyState();
  },
  _createIsPublic: true,
  refreshPublicRoomsUI() {
    const listEl = document.getElementById('hubPublicRoomsList');
    const cntEl = document.getElementById('hubPubCount');
    if (!listEl || !window.CS_BRIDGE || !window.CS_BRIDGE.getPublicRooms) return;
    const rooms = window.CS_BRIDGE.getPublicRooms();
    const p = window.CS_BRIDGE.getPartyState ? window.CS_BRIDGE.getPartyState() : { role: 'SOLO', roomCode: '' };
    if (cntEl) cntEl.textContent = String(rooms.length);
    if (!rooms.length) {
      listEl.innerHTML = '<div class="hub-pub-empty">Aucun salon public ouvert pour l\'instant.</div>';
      return;
    }
    const gameLabels = {
      hub: '🟢 Au Hub',
      cs: '🔫 CS:Source',
      rouleboule: '👑 Roulé-Boulé',
      guimauves: '🥊 Guimauves',
      paniquecuisine: '🍳 Panique en Cuisine',
      kofirythmique: '🎶 Kofi Rythmique',
      fallguys: '🏛️ Fall Guys (Ancien)',
      turbotacot: '🏎️ Turbo Tacot',
      boueeprout: '🛟 Bouée Prout'
    };
    const myVer = window.CS_BRIDGE.version || '';
    const esc = (s) => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    listEl.innerHTML = rooms.map(r => {
      const safeHost = esc(r.hostName);
      const crown = r.hostAdmin ? '👑 ' : '';
      const gLbl = gameLabels[r.game] || '🟢 Au Hub';
      const isFull = r.players >= r.maxPlayers;
      const isMine = (p.role !== 'SOLO' && p.roomCode === r.code);
      const verMismatch = (r.ver !== myVer);
      const verTag = verMismatch ? `<span>•</span><span style="color:#ff9ba8;font-weight:800;">⚠️ ${esc(r.ver || 'ancienne v.')}</span>` : '';
      const roomNewer = verMismatch && r.ver && myVer && window.HUB_UPDATER && window.HUB_UPDATER.compareVersions(r.ver, myVer) > 0;
      const btnTxt = isMine ? 'Actif' : (isFull ? 'Plein' : (roomNewer ? '🚀 Mettre à jour' : (verMismatch ? '⚠️ Version' : 'Rejoindre')));
      const btnStyle = (verMismatch && !isFull && !isMine) ? ' style="background:linear-gradient(135deg,#ff7387,#ff9a3d);"' : '';
      return `<div class="hub-pub-row">
        <div class="hub-pub-info">
          <div class="hub-pub-host">${crown}Salon de ${safeHost}</div>
          <div class="hub-pub-meta"><span>${gLbl}</span><span>•</span><span>👥 ${r.players}/${r.maxPlayers}</span>${verTag}</div>
        </div>
        <button type="button" class="hub-pub-join" data-pubcode="${r.code}" data-pubver="${esc(r.ver)}" ${(isFull || isMine) ? 'disabled' : ''}${btnStyle}>${btnTxt}</button>
      </div>`;
    }).join('');
    listEl.querySelectorAll('[data-pubcode]').forEach(btn => {
      btn.onclick = () => {
        if (!window.CS_BRIDGE || !ARCADE_HUB.ensureAccountAllowed()) return;
        const code = btn.dataset.pubcode;
        if (!code) return;
        const roomVer = btn.dataset.pubver || '';
        const myV = window.CS_BRIDGE.version || '';
        if (roomVer && myV && window.HUB_UPDATER && window.HUB_UPDATER.compareVersions(roomVer, myV) > 0) {
          // Le salon est sur une version plus récente : on recharge BilIbA pour se mettre à jour.
          btn.disabled = true; btn.textContent = '⏳ MÀJ…';
          window.location.href = window.location.pathname + '?v=' + encodeURIComponent(roomVer) + '&t=' + Date.now();
          return;
        }
        if (roomVer !== myV) {
          if (window.CS_BRIDGE.showVersionMismatchError) {
            window.CS_BRIDGE.showVersionMismatchError(roomVer || 'une ancienne version', 'ce salon');
          }
          return;
        }
        const hs = document.getElementById('hubPartyStatus');
        if (hs) { hs.textContent = `🔗 Connexion au salon public #${code}...`; hs.className = 'hub-status-msg'; }
        window.CS_BRIDGE.joinPartyRoom(code);
        ARCADE_HUB.refreshPartyUI();
      };
    });
  },
  _lbTab: 'global',
  _fmtSec(sec) {
    if (typeof sec !== 'number' || !isFinite(sec) || sec <= 0) return '—';
    const mm = Math.floor(sec / 60);
    const ss = (sec % 60).toFixed(2).padStart(5, '0');
    return mm + ':' + ss;
  },
  refreshLeaderboardUI() {
    const listEl = document.getElementById('hubLbList');
    const subEl = document.getElementById('hubLbSubcards');
    if (!listEl || !window.CS_BRIDGE || !window.CS_BRIDGE.getLeaderboardData) return;
    const { players, records } = window.CS_BRIDGE.getLeaderboardData();
    const esc = (s) => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const trackNames = { prairie: '🌿 Prairie Pépère', dunes: '🏜️ Dunes Dorées', col: '❄️ Col Givré', neonice: '❄️ Glace-Néon Nocturne' };

    // (v1.8) CS:Source retiré : ni carte « Top ELO », ni onglet CS:Source
    if (window.BILIBA_CS_RETIRED) {
      const csCard = document.querySelector('#hubRecordsStrip .hub-rec-card.cs'); if (csCard) csCard.style.display = 'none';
      const csTab = document.querySelector('[data-lbtab="cs"]'); if (csTab) csTab.style.display = 'none';
      if (this._lbTab === 'cs') this._lbTab = 'global';
    }
    // 1. Update 4-Card All-Time Hall of Records strip
    const byCs = [...players].sort((a, b) => (b.elo - a.elo) || (b.kills - a.kills));
    const topCs = byCs[0];
    const rCsV = document.getElementById('hubRecCsVal'), rCsW = document.getElementById('hubRecCsWho');
    if (rCsV && rCsW) {
      if (topCs) {
        rCsV.textContent = topCs.elo + ' ELO';
        rCsW.textContent = (topCs.isAdmin ? '👑 ' : '') + topCs.name + ' • ' + topCs.kills + ' kills';
      } else {
        rCsV.textContent = '—'; rCsW.textContent = 'Aucun joueur';
      }
    }

    const byFg = [...players].sort((a, b) => (b.fgCrowns - a.fgCrowns) || (b.fgQuals - a.fgQuals));
    const topFg = byFg.find(p => p.fgCrowns > 0 || p.fgQuals > 0);
    const rFgV = document.getElementById('hubRecFgVal'), rFgW = document.getElementById('hubRecFgWho');
    if (rFgV && rFgW) {
      if (topFg) {
        rFgV.textContent = topFg.fgCrowns + ' 👑';
        rFgW.textContent = (topFg.isAdmin ? '👑 ' : '') + topFg.name + ' • ' + topFg.fgQuals + ' qualif.';
      } else {
        rFgV.textContent = '0 👑'; rFgW.textContent = 'À décrocher !';
      }
    }

    let bestTt = null;
    for (const [tid, rv] of Object.entries((records && records.tt) || {})) {
      if (rv && typeof rv.time === 'number' && isFinite(rv.time) && rv.time > 1) {
        if (!bestTt || rv.time < bestTt.time) bestTt = { ...rv, trackId: tid };
      }
    }
    const rTtV = document.getElementById('hubRecTtVal'), rTtW = document.getElementById('hubRecTtWho');
    if (rTtV && rTtW) {
      if (bestTt) {
        rTtV.textContent = this._fmtSec(bestTt.time);
        rTtW.textContent = (bestTt.holderAdmin ? '👑 ' : '') + (bestTt.holder || 'Pilote') + ' • ' + (trackNames[bestTt.trackId] || bestTt.trackId);
      } else {
        rTtV.textContent = '—'; rTtW.textContent = 'Aucun chrono';
      }
    }

    const bestBp = records && records.bp && records.bp.best && typeof records.bp.best.time === 'number' ? records.bp.best : null;
    const rBpV = document.getElementById('hubRecBpVal'), rBpW = document.getElementById('hubRecBpWho');
    if (rBpV && rBpW) {
      if (bestBp) {
        rBpV.textContent = this._fmtSec(bestBp.time);
        rBpW.textContent = (bestBp.holderAdmin ? '👑 ' : '') + (bestBp.holder || 'Joueur') + ' • ' + (bestBp.players || 1) + 'J';
      } else {
        rBpV.textContent = '—'; rBpW.textContent = 'Aucun chrono';
      }
    }

    let bestPc = null;
    for (const [kid, rv] of Object.entries((records && records.pc) || {})) {
      if (rv && typeof rv.score === 'number' && rv.score > 0 && (!bestPc || rv.score > bestPc.score)) bestPc = { ...rv, kid };
    }
    const rPcV = document.getElementById('hubRecPcVal'), rPcW = document.getElementById('hubRecPcWho');
    if (rPcV && rPcW) {
      if (bestPc) {
        rPcV.textContent = bestPc.score + ' pts';
        rPcW.textContent = (bestPc.holderAdmin ? '👑 ' : '') + (bestPc.holder || 'Chef') + ' • ' + (PC_KITCHENS[bestPc.kid] || bestPc.kid);
      } else {
        rPcV.textContent = '—'; rPcW.textContent = 'Aucun service';
      }
    }

    // 2. Render category subcards & ranked rows
    const tab = this._lbTab || 'global';
    const medals = ['🥇', '🥈', '🥉'];
    if (subEl) {
      if (tab === 'tt') {
        subEl.style.display = 'grid';
        const ttMap = (records && records.tt) || {};
        subEl.innerHTML = ['prairie', 'dunes', 'col', 'neonice'].map(tid => {
          const rv = ttMap[tid];
          const has = rv && typeof rv.time === 'number' && isFinite(rv.time);
          return `<div class="hub-lb-subcard">
            <b>${trackNames[tid] || tid}</b>
            <div class="tm">${has ? this._fmtSec(rv.time) : '—'}</div>
            <div class="who">${has ? ((rv.holderAdmin ? '👑 ' : '') + esc(rv.holder || 'Pilote') + (rv.driver ? ' (' + esc(rv.driver) + ')' : '')) : 'Record à battre !'}</div>
          </div>`;
        }).join('');
      } else if (tab === 'bp') {
        subEl.style.display = 'grid';
        const byP = (records && records.bp && records.bp.byPlayers) || {};
        const soloRec = byP['1'] || null;
        const duoRec = byP['2'] || null;
        let coopBest = null;
        for (let n = 3; n <= 8; n++) {
          const r = byP[String(n)];
          if (r && typeof r.time === 'number' && (!coopBest || r.time < coopBest.time)) coopBest = r;
        }
        const cards = [
          ['🛟 Solo (1J)', soloRec],
          ['🛟 Duo (2J)', duoRec],
          ['🛟 Squad (3–8J)', coopBest]
        ];
        subEl.innerHTML = cards.map(([lbl, rv]) => {
          const has = rv && typeof rv.time === 'number' && isFinite(rv.time);
          return `<div class="hub-lb-subcard">
            <b>${lbl}</b>
            <div class="tm">${has ? this._fmtSec(rv.time) : '—'}</div>
            <div class="who">${has ? ((rv.holderAdmin ? '👑 ' : '') + esc(rv.holder || 'Équipe') + (rv.players ? ' • ' + rv.players + 'J' : '')) : 'Record à battre !'}</div>
          </div>`;
        }).join('');
      } else if (tab === 'pc') {
        subEl.style.display = 'grid';
        const pcMap = (records && records.pc) || {};
        subEl.innerHTML = Object.entries(PC_KITCHENS).map(([kid, kn]) => {
          const rv = pcMap[kid];
          const has = rv && typeof rv.score === 'number' && rv.score > 0;
          return `<div class="hub-lb-subcard">
            <b>🍳 ${esc(kn)}</b>
            <div class="tm">${has ? rv.score + ' pts ' + '⭐'.repeat(Math.max(0, Math.min(3, rv.stars || 0))) : '—'}</div>
            <div class="who">${has ? ((rv.holderAdmin ? '👑 ' : '') + esc(rv.holder || 'Chef')) : 'Record à battre !'}</div>
          </div>`;
        }).join('');
      } else {
        subEl.style.display = 'none';
        subEl.innerHTML = '';
      }
    }

    let sorted = [];
    if (tab === 'global') {
      sorted = [...players].sort((a, b) => (b.globalScore - a.globalScore) || (b.elo - a.elo));
    } else if (tab === 'cs') {
      sorted = [...players].sort((a, b) => (b.elo - a.elo) || (b.kills - a.kills) || (b.wins - a.wins));
    } else if (tab === 'fg') {
      sorted = [...players].sort((a, b) => (b.fgCrowns - a.fgCrowns) || (b.fgQuals - a.fgQuals) || (b.elo - a.elo));
    } else if (tab === 'tt') {
      sorted = [...players].filter(p => p.ttBest).sort((a, b) => a.ttBest.time - b.ttBest.time);
    } else if (tab === 'bp') {
      sorted = [...players].filter(p => p.bpBest).sort((a, b) => a.bpBest.time - b.bpBest.time);
    } else if (tab === 'pc') {
      sorted = [...players].filter(p => p.pcCount).sort((a, b) => (b.pcStars - a.pcStars) || (b.pcTotal - a.pcTotal));
    }

    if (!sorted.length) {
      const emptyMsg = (tab === 'pc') ? 'Aucun service enregistré sur un compte pour le moment — lance Panique en Cuisine !' : (tab === 'tt' || tab === 'bp')
        ? 'Aucun chrono enregistré sur un compte pour le moment — lance une partie pour inscrire ton record !'
        : 'Aucun joueur classé pour le moment — crée un compte et joue pour apparaître ici !';
      listEl.innerHTML = `<div class="hub-lb-empty">${emptyMsg}</div>`;
      return;
    }

    const myLocalBadge = this.getActiveBadge();
    listEl.innerHTML = sorted.slice(0, 15).map((p, idx) => {
      const posTxt = idx < 3 ? medals[idx] : ('#' + (idx + 1));
      const rowCls = 'hub-lb-row' + (idx < 3 ? (' top' + (idx + 1)) : '') + (p.isMe ? ' is-me' : '');
      const rankBadge = window.BILIBA_CS_RETIRED ? '' : `<span class="hub-acct-rank" style="background:${p.rank.bg};color:${p.rank.fg};padding:2px 5px;font-size:9.5px;">${p.rank.tag}</span>`;
      const meTag = p.isMe ? '<span class="hub-lb-me-tag">TOI</span>' : '';
      const uBadge = p.badge || (p.isMe ? myLocalBadge : '');
      const badgeTag = uBadge ? `<span class="hub-user-badge">${esc(uBadge)}</span>` : '';
      let details = '', score = '';
      if (tab === 'global') {
        details = (window.BILIBA_CS_RETIRED ? '' : `<span class="hub-lb-chip">🔫 ${p.elo} ELO</span>`) + `<span class="hub-lb-chip">👑 ${p.fgCrowns}</span>`
          + (p.ttBest ? `<span class="hub-lb-chip">🏎️ ${this._fmtSec(p.ttBest.time)}</span>` : '')
          + (p.bpBest ? `<span class="hub-lb-chip">🛟 ${this._fmtSec(p.bpBest.time)}</span>` : '')
          + (p.pcStars ? `<span class="hub-lb-chip">🍳 ${p.pcStars}⭐</span>` : '');
        score = p.globalScore + ' pts';
      } else if (tab === 'cs') {
        const hsPct = p.kills > 0 ? Math.round((p.hs / p.kills) * 100) : 0;
        details = `<span class="hub-lb-chip">${p.kills} Kills</span><span class="hub-lb-chip">K/D ${p.kd}</span><span class="hub-lb-chip">${p.wins}W</span><span class="hub-lb-chip">🎯 ${hsPct}%</span>`;
        score = p.elo + ' ELO';
      } else if (tab === 'fg') {
        details = `<span class="hub-lb-chip">🏅 ${p.fgQuals} qualif.</span>`;
        score = p.fgCrowns + ' 👑';
      } else if (tab === 'tt') {
        const tn = trackNames[p.ttBest.trackId] || p.ttBest.trackId;
        details = `<span class="hub-lb-chip">${tn}</span><span class="hub-lb-chip">${p.ttCount}/4 circuits</span>`;
        score = this._fmtSec(p.ttBest.time);
      } else if (tab === 'bp') {
        details = `<span class="hub-lb-chip">👥 ${p.bpBest.players}J</span>`;
        score = this._fmtSec(p.bpBest.time);
      } else if (tab === 'pc') {
        details = `<span class="hub-lb-chip">🍳 ${p.pcCount} cuisine${p.pcCount > 1 ? 's' : ''}</span><span class="hub-lb-chip">${p.pcTotal} pts cumulés</span>`;
        score = p.pcStars + ' ⭐';
      }
      return `<div class="${rowCls}">
        <div class="hub-lb-pos">${posTxt}</div>
        <div class="hub-lb-player">${rankBadge}<span class="nm">${p.isAdmin ? '👑 ' : ''}${esc(p.name)}</span>${badgeTag}${meTag}</div>
        <div class="hub-lb-details">${details}</div>
        <div class="hub-lb-score">${score}</div>
      </div>`;
    }).join('');
  },
  refreshOnlineUsersUI() {
    const listEl = document.getElementById('hubOnlineUsersList');
    const cntEl = document.getElementById('hubOnlineCount');
    if (!listEl || !window.CS_BRIDGE || !window.CS_BRIDGE.getOnlineUsers) return;
    const users = window.CS_BRIDGE.getOnlineUsers();
    const myVer = window.CS_BRIDGE.version || '';
    const esc = (s) => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const gameLabels = {
      hub: 'Hub',
      cs: '🔫 CS',
      rouleboule: '👑 RB',
      guimauves: '🥊 GM',
      paniquecuisine: '🍳 PC',
      kofirythmique: '🎶 KR',
      fallguys: '🏛️ FG',
      turbotacot: '🏎️ TT',
      boueeprout: '🛟 BP'
    };
    if (cntEl) cntEl.textContent = String(users.length);
    if (!users.length) {
      listEl.innerHTML = '<div class="hub-pub-empty">Aucune autre personne connectée.</div>';
      return;
    }
    const myLocalBadge = this.getActiveBadge();
    listEl.innerHTML = users.map(u => {
      const crown = u.isAdmin ? '👑 ' : '';
      const meTag = u.isMe ? '<span class="hub-lb-me-tag">TOI</span>' : '';
      const uBadge = u.badge || (u.isMe ? myLocalBadge : '');
      const badgeTag = uBadge ? `<span class="hub-user-badge">${esc(uBadge)}</span>` : '';
      const gLbl = gameLabels[u.game] || 'Hub';
      const verWarn = (u.ver && myVer && u.ver !== myVer)
        ? `<span class="hub-online-ver-warn" title="Version différente (${esc(u.ver)} ≠ ${esc(myVer)})">⚠️ ${esc(u.ver)}</span>`
        : '';
      const invBtn = !u.isMe
        ? `<button type="button" class="hub-invite-btn" data-inv-sid="${esc(u.sid)}" data-inv-name="${esc(u.name)}" title="Inviter ${esc(u.name)} dans ton salon en 1 clic">📩 Inviter</button>`
        : '';
      return `<div class="hub-online-row${u.isMe ? ' is-me' : ''}">
        <div class="hub-online-who">
          <span class="hub-online-dot"></span>
          <span class="nm">${crown}${esc(u.name)}</span>
          ${badgeTag}${meTag}
        </div>
        <div class="hub-online-meta">
          ${verWarn}
          ${invBtn}
          <span class="hub-online-game">${gLbl}</span>
        </div>
      </div>`;
    }).join('');
    listEl.querySelectorAll('.hub-invite-btn').forEach(btn => {
      btn.onclick = () => this.inviteFriend(btn.dataset.invSid, btn.dataset.invName, btn);
    });
  },
  async inviteFriend(targetSid, targetName, btnEl) {
    if (!window.CS_BRIDGE || !this.ensureAccountAllowed()) return;
    let p = window.CS_BRIDGE.getPartyState();
    if (!p || p.role === 'SOLO' || !p.roomCode) {
      window.CS_BRIDGE.createPartyRoom(this._createIsPublic);
      this.refreshPartyUI();
      await new Promise(r => setTimeout(r, 250));
      p = window.CS_BRIDGE.getPartyState();
    }
    if (!p || !p.roomCode) return;
    const ok = window.CS_BRIDGE.sendInvite
      ? await window.CS_BRIDGE.sendInvite(targetSid, p.roomCode, window.ACTIVE_GAME || 'hub')
      : false;
    if (btnEl) {
      btnEl.classList.add('sent');
      btnEl.textContent = ok ? '✅ Envoyé !' : '❌ Hors ligne';
      setTimeout(() => { btnEl.classList.remove('sent'); btnEl.textContent = '📩 Inviter'; }, 2400);
    }
    const hs = document.getElementById('hubPartyStatus');
    if (hs) {
      hs.textContent = ok
        ? `📩 Invitation envoyée à ${targetName} pour le salon #${p.roomCode} !`
        : `⚠️ Impossible d'envoyer l'invitation à ${targetName} (Cloud hors ligne).`;
      hs.className = 'hub-status-msg ' + (ok ? 'ok' : 'err');
    }
  },
  onIncomingInvite(inv) {
    if (!inv || !inv.roomCode) return;
    const toast = document.getElementById('hubInviteToast');
    const titleEl = document.getElementById('hubInvTitle');
    const subEl = document.getElementById('hubInvSub');
    const accBtn = document.getElementById('hubInvAcceptBtn');
    const disBtn = document.getElementById('hubInvDismissBtn');
    if (!toast) return;
    const gNames = { hub: 'le Hub BilIbA', cs: 'Counter-Strike: Source', rouleboule: 'Roulé-Boulé 3D', fallguys: 'Fall Guys 3D (Ancien)', turbotacot: 'Turbo Tacot 3D', boueeprout: 'Bouée Prout 3D', guimauves: 'Guimauves en bagarre', paniquecuisine: 'Panique en Cuisine', kofirythmique: 'Kofi Rythmique' };
    if (titleEl) titleEl.textContent = `${inv.from || 'Un pote'} t'invite !`;
    if (subEl) subEl.textContent = `Salon #${inv.roomCode} • ${gNames[inv.game] || 'BilIbA'}`;
    toast.classList.add('open');
    clearTimeout(this._invToastTimer);
    this._invToastTimer = setTimeout(() => toast.classList.remove('open'), 18000);
    if (accBtn) accBtn.onclick = () => {
      toast.classList.remove('open');
      if (window.CS_BRIDGE && window.CS_BRIDGE.clearMyInvite) window.CS_BRIDGE.clearMyInvite();
      if (!this.ensureAccountAllowed()) return;
      this.openHub(false);
      if (window.CS_BRIDGE) window.CS_BRIDGE.joinPartyRoom(inv.roomCode);
      this.refreshPartyUI();
    };
    if (disBtn) disBtn.onclick = () => {
      toast.classList.remove('open');
      if (window.CS_BRIDGE && window.CS_BRIDGE.clearMyInvite) window.CS_BRIDGE.clearMyInvite();
    };
  },
  // (v1) Défis & badges : logique dans le cœur (core/accounts.js → window.CHALLENGES), affichage ici.
  getChallengeDefs() { return window.CHALLENGES.getDefs(); },
  getChallengeState() { return window.CHALLENGES.getState(); },
  bumpChallenge(id, delta = 1) { return window.CHALLENGES.bump(id, delta); },
  getActiveBadge() { return window.CHALLENGES.getActiveBadge(); },
  setActiveBadge(badge) { window.CHALLENGES.setActiveBadge(badge); },
  refreshChallengesUI() {
    const listEl = document.getElementById('hubChallengesList');
    const pickerEl = document.getElementById('hubBadgePicker');
    const sumEl = document.getElementById('hubChSummary');
    const actLbl = document.getElementById('hubActiveBadgeLabel');
    if (!listEl) return;
    const defs = this.getChallengeDefs();
    const st = this.getChallengeState();
    const equipped = this.getActiveBadge();
    let unlockedCount = 0;
    const esc = (s) => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    listEl.innerHTML = defs.map(d => {
      const val = Math.min(d.target, Math.max(0, st[d.id] || 0));
      const done = val >= d.target;
      if (done) unlockedCount++;
      const pct = Math.round((val / d.target) * 100);
      return `<div class="hub-ch-row${done ? ' done' : ''}">
        <div class="hub-ch-top"><span>${esc(d.title)}</span><span class="hub-ch-rew">${done ? '✅ Débloqué' : esc(d.badge)}</span></div>
        <div class="hub-ch-prog-bar"><div class="hub-ch-prog-fill" style="width:${pct}%"></div></div>
        <div class="hub-ch-meta"><span>${esc(d.desc)}</span><span>${val} / ${d.target}</span></div>
      </div>`;
    }).join('');
    if (sumEl) sumEl.textContent = `${unlockedCount} / ${defs.length} débloqués`;
    if (actLbl) actLbl.textContent = equipped || 'Aucun';
    if (pickerEl) {
      const starter = [{ badge: '🧪 Testeur Lab', unlocked: true }];
      const allBadges = [
        ...starter,
        ...defs.map(d => ({ badge: d.badge, unlocked: (st[d.id] || 0) >= d.target }))
      ];
      pickerEl.innerHTML = `<button type="button" class="hub-badge-pill unlocked${!equipped ? ' equipped' : ''}" data-bdg="">Aucun</button>` +
        allBadges.map(b => {
          const cls = 'hub-badge-pill ' + (b.unlocked ? ('unlocked' + (equipped === b.badge ? ' equipped' : '')) : 'locked');
          return `<button type="button" class="${cls}" data-bdg="${esc(b.badge)}" ${b.unlocked ? '' : 'disabled title="Termine le défi pour débloquer"'}>${esc(b.badge)}</button>`;
        }).join('');
      pickerEl.querySelectorAll('button:not(:disabled)').forEach(btn => {
        btn.onclick = () => this.setActiveBadge(btn.dataset.bdg || '');
      });
    }
  },
  refreshAll() {
    this.refreshStats();
    this.refreshAccountUI();
    this.refreshPartyUI();
    this.refreshPublicRoomsUI();
    this.refreshOnlineUsersUI();
    this.refreshLeaderboardUI();
    this.refreshChallengesUI();
  }
};
window.ARCADE_HUB = ARCADE_HUB;

// (v1) Les jeux historiques reçoivent leurs messages par le canal générique : voir LEGACY dans hub/game-plugins.js.

// Hub Game & Utility Buttons (guarded for Arcade Pop dynamic menu)
const _bindClick = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };

/* -------------------- ARCADE POP MENU CONTROLLER (CLAIR & SOMBRE) (v28.4) -------------------- */
const HUB_AP = (() => {
  const THEME_KEY = 'biliba_arcade_theme';
  const SEL_KEY = 'biliba_arcade_selected_v1';
  // Tous les jeux (Breachline compris) viennent de games/<id>/game.json, ajoutés par hub/game-plugins.js.
  const GAMES = [];
  // (v1) Anciens identifiants de cartes → jeux plugins games/<id>/ (sélection mémorisée, anciens liens)
  const OLD_IDS = { bl: 'plugin:breachline', breachline: 'plugin:breachline', fg: 'plugin:fall-guys', fallguys: 'plugin:fall-guys', cs: 'plugin:cs-source', rb: 'plugin:roule-boule', tt: 'plugin:turbo-tacot', bp: 'plugin:bouee-prout', gm: 'plugin:guimauves', pc: 'plugin:panique-cuisine', kr: 'plugin:kofi-rythmique', rouleboule: 'plugin:roule-boule', turbotacot: 'plugin:turbo-tacot', boueeprout: 'plugin:bouee-prout', paniquecuisine: 'plugin:panique-cuisine', kofirythmique: 'plugin:kofi-rythmique' };

  let curView = 'games';
  let curFilter = 'all';
  let selectedId = 'plugin:roule-boule';
  try {
    const saved = localStorage.getItem(SEL_KEY);
    if (saved) selectedId = OLD_IDS[saved] || saved;
  } catch (_) {}

  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const getGame = id => GAMES.find(g => g.id === id) || GAMES.find(g => g.id === 'plugin:roule-boule') || GAMES[0];
  const isAdmin = () => !!(window.CS_BRIDGE && window.CS_BRIDGE.isSessionAdmin && window.CS_BRIDGE.isSessionAdmin());
  const getParty = () => (window.CS_BRIDGE && window.CS_BRIDGE.getPartyState) ? window.CS_BRIDGE.getPartyState() : { role: 'SOLO', players: [] };

  function setTheme(t, silent = false) {
    const mode = (t === 'dark') ? 'dark' : 'light';
    document.documentElement.dataset.theme = mode;
    try { localStorage.setItem(THEME_KEY, mode); } catch (_) {}
    document.querySelectorAll('#gameHub [data-theme-set]').forEach(btn => {
      const on = btn.dataset.themeSet === mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (!silent && window.CS_BRIDGE && window.CS_BRIDGE.showToast) {
      window.CS_BRIDGE.showToast(mode === 'dark' ? '☾ Thème Sombre activé' : '☀ Thème Clair activé', 'ok');
    }
  }

  function setView(v) {
    curView = (v === 'ranks') ? 'ranks' : 'games';
    const vg = document.getElementById('hubViewGames');
    const vr = document.getElementById('hubViewRanks');
    if (vg) vg.classList.toggle('active', curView === 'games');
    if (vr) vr.classList.toggle('active', curView === 'ranks');
    document.querySelectorAll('#gameHub [data-apview]').forEach(btn => {
      const on = btn.dataset.apview === curView;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (curView === 'ranks' && window.ARCADE_HUB) {
      ARCADE_HUB.refreshLeaderboardUI();
      ARCADE_HUB.refreshChallengesUI();
    }
  }

  // (v1.5) jeux masqués par un admin : invisibles pour tous, sauf pour les admins (marqués « MASQUÉ »)
  function hiddenGames() {
    try { const p = window.CS_BRIDGE && window.CS_BRIDGE.getPolicy ? window.CS_BRIDGE.getPolicy() : null; return (p && Array.isArray(p.hiddenGames)) ? p.hiddenGames : []; } catch (_) { return []; }
  }
  function filteredGames() {
    const hid = isAdmin() ? [] : hiddenGames();
    const vis = hid.length ? GAMES.filter(g => !hid.includes(g.id)) : GAMES;
    if (curFilter === 'all') return vis;
    return vis.filter(g => g.categories.includes(curFilter));
  }

  function launchGameById(id) {
    id = OLD_IDS[id] || id;
    if (String(id).startsWith('plugin:')) return window.BILIBA_PLUGINS && window.BILIBA_PLUGINS.launch(id, false);
    const g = getGame(id);
    if (g && g.launchUrl) {
      if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
      if (!ARCADE_HUB.ensureAccountAllowed()) return;
      if (window.CS_BRIDGE && window.CS_BRIDGE.showToast) {
        window.CS_BRIDGE.showToast('🚀 Lancement de ' + g.short + '…', 'ok');
      }
      setTimeout(() => { window.location.href = g.launchUrl; }, 160);
    }
  }

  function renderSpotlight() {
    const g = getGame(selectedId);
    if (!g) return; // menu encore vide : les jeux de games/ arrivent dans un instant
    const p = getParty();
    const adm = isAdmin();
    const isClient = p.role === 'CLIENT';
    const isHost = p.role === 'HOST';
    const cnt = Math.max(1, (p.players && p.players.length) || 1);

    const title = document.getElementById('hubSpotTitle');
    const desc = document.getElementById('hubSpotDesc');
    const playBtn = document.getElementById('hubSpotPlayBtn');
    const playTxt = document.getElementById('hubSpotPlayText');
    const hostBtn = document.getElementById('hubSpotQuickHostBtn');
    const artEl = document.getElementById('hubSpotArt');
    if (!title || !playBtn) return;

    title.textContent = g.name;
    const plSum = (g.plugin && window.BILIBA_PLUGINS) ? window.BILIBA_PLUGINS.getSummary(g.id) : '';
    if (desc) desc.textContent = plSum ? g.desc + ' ' + plSum : g.desc;

    const isClientConnecting = isClient && !p.connected;
    playBtn.style.background = g.accent;
    if (g.adminOnly && !adm) {
      playBtn.disabled = true;
      if (playTxt) playTxt.textContent = '🔒 Réservé Admin';
      playBtn.title = "Réservé aux Administrateurs";
    } else if (g.isP2P && isClientConnecting) {
      playBtn.disabled = true;
      if (playTxt) playTxt.textContent = "⏳ Connexion…";
      playBtn.title = "Connexion au salon en cours…";
    } else if (g.isP2P && isClient) {
      playBtn.disabled = true;
      if (playTxt) playTxt.textContent = "⏳ Attente Hôte";
      playBtn.title = "Seul l'Hôte du salon peut lancer un jeu";
    } else if (g.isP2P && isHost) {
      playBtn.disabled = false;
      if (playTxt) playTxt.textContent = 'Lancer (' + cnt + 'J)';
      playBtn.title = 'Lancer pour tout le salon';
    } else {
      playBtn.disabled = false;
      if (playTxt) playTxt.textContent = 'Jouer';
      playBtn.title = '';
    }

    if (hostBtn) {
      hostBtn.style.display = (g.isP2P && !(g.adminOnly && !adm)) ? 'inline-flex' : 'none';
      if (p.role === 'SOLO') {
        hostBtn.textContent = '+ Salon';
      } else if (isHost) {
        hostBtn.textContent = 'Salon #' + p.roomCode + ' (' + cnt + 'J)';
      } else if (!p.connected) {
        hostBtn.textContent = '⏳ Connexion…';
      } else {
        hostBtn.textContent = 'Salon #' + p.roomCode;
      }
    }

    if (artEl) {
      artEl.innerHTML = g.artSvg;
    }
  }

  function renderGrid() {
    const grid = document.getElementById('hubGamesGrid');
    if (!grid) return;
    const adm = isAdmin();
    const list = filteredGames();
    if (!list.some(g => g.id === selectedId) && list.length) {
      selectedId = list[0].id;
    }

    grid.innerHTML = list.map(g => {
      const on = g.id === selectedId;
      const locked = g.adminOnly && !adm;
      const adminTag = (g.adminOnly ? ('<span class="ap-g-tag admin">' + (adm ? '👑 ADMIN' : '🔒 ADMIN') + '</span>') : '')
        + ((adm && hiddenGames().includes(g.id)) ? '<span class="ap-g-tag admin hx-hidden-tag">🙈 MASQUÉ</span>' : '');
      return '<button type="button" class="ap-g-card' + (on ? ' selected' : '') + (locked ? ' locked-admin' : '') + '" data-gid="' + g.id + '" style="--card-accent:' + g.accent + ';" aria-pressed="' + on + '">'
        + '<div class="ap-g-thumb">' + g.artSvg + adminTag + '</div>'
        + '<div class="ap-g-meta">'
        + '<div><div class="ap-g-name">' + esc(g.short) + '</div><div class="ap-g-sub">' + esc(g.genre) + '</div></div>'
        + '</div></button>';
    }).join('');

    grid.querySelectorAll('.ap-g-card').forEach(card => {
      card.onclick = () => {
        selectedId = card.dataset.gid;
          try { localStorage.setItem(SEL_KEY, selectedId); } catch (_) {}
        renderGrid();
        renderSpotlight();
      };
      card.ondblclick = () => launchGameById(card.dataset.gid);
    });
  }

  function renderAll() {
    renderGrid();
    renderSpotlight();
  }

  // Bind Topbar, Theme Switch, Filters, Spotlight CTA & Keyboard Navigation
  const curTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  setTheme(curTheme, true);

  document.querySelectorAll('#gameHub [data-theme-set]').forEach(btn => {
    btn.onclick = () => setTheme(btn.dataset.themeSet, false);
  });
  document.querySelectorAll('#gameHub [data-apview]').forEach(btn => {
    btn.onclick = () => setView(btn.dataset.apview);
  });
  _bindClick('apBrandHome', (e) => { e.preventDefault(); setView('games'); });

  const fRow = document.getElementById('hubFilterRow');
  if (fRow) {
    fRow.querySelectorAll('.ap-filter-chip').forEach(btn => {
      btn.onclick = () => {
        fRow.querySelectorAll('.ap-filter-chip').forEach(x => x.classList.remove('active'));
        btn.classList.add('active');
        curFilter = btn.dataset.apfilter || 'all';
        renderAll();
      };
    });
  }

  _bindClick('hubSpotPlayBtn', () => launchGameById(selectedId));
  _bindClick('hubSpotQuickHostBtn', () => {
    const p = getParty();
    if (p.role === 'SOLO') {
      if (!ARCADE_HUB.ensureAccountAllowed()) return;
      if (window.CS_BRIDGE) window.CS_BRIDGE.createPartyRoom(ARCADE_HUB._createIsPublic);
      ARCADE_HUB.refreshPartyUI();
      if (window.CS_BRIDGE && window.CS_BRIDGE.showToast) window.CS_BRIDGE.showToast('👑 Salon créé ! Partage le code ou attends tes potes.', 'ok');
    } else if (p.role === 'HOST') {
      launchGameById(selectedId);
    }
  });

  document.addEventListener('keydown', (e) => {
    const hub = document.getElementById('gameHub');
    if (!hub || !hub.classList.contains('open') || curView !== 'games') return;
    if (document.body.classList.contains('hub-locked')) return;
    const acctM = document.getElementById('hubAcctModal');
    const admM = document.getElementById('hubAdminModal');
    if ((acctM && acctM.classList.contains('open')) || (admM && admM.classList.contains('open'))) return;
    if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    const list = filteredGames();
    if (!list.length) return;
    const idx = list.findIndex(g => g.id === selectedId);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectedId = list[(idx + 1) % list.length].id;
      renderAll();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectedId = list[(idx - 1 + list.length) % list.length].id;
      renderAll();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      launchGameById(selectedId);
    }
  });

  /* Jeux plugins (games/<id>/) : ajoutés à la grille sans toucher à GAMES */
  function registerGame(entry) {
    if (!entry || !entry.id || GAMES.some(g => g.id === entry.id)) return;
    // rangé selon "order" (game.json) : CS 5, Roulé-Boulé 10, … nouveaux jeux 100, Fall Guys 900
    const ord = isFinite(+entry.order) ? +entry.order : 100;
    const idx = GAMES.findIndex(g => (isFinite(+g.order) ? +g.order : 100) > ord);
    if (idx >= 0) GAMES.splice(idx, 0, entry); else GAMES.push(entry);
    renderAll();
  }

  renderAll();
  const listGames = () => GAMES.map(g => ({ id: g.id, short: g.short, isP2P: g.isP2P, isDirect: g.isDirect, adminOnly: g.adminOnly, order: g.order }));
  // (v1.3) Pour hub/hub-extras.js (favoris, récents) : infos d'affichage d'un jeu et sélection.
  const gameInfo = id => { const g = GAMES.find(x => x.id === (OLD_IDS[id] || id)); return g ? { id: g.id, short: g.short, genre: g.genre, accent: g.accent, artSvg: g.artSvg, adminOnly: g.adminOnly } : null; };
  const selectGame = id => { const g = GAMES.find(x => x.id === (OLD_IDS[id] || id)); if (!g) return; selectedId = g.id; try { localStorage.setItem(SEL_KEY, selectedId); } catch (_) {} renderGrid(); renderSpotlight(); };
  const getView = () => curView;
  return { setTheme, setView, getView, renderGrid, renderSpotlight, renderAll, launchGameById, registerGame, listGames, gameInfo, selectGame };
})();
window.HUB_AP = HUB_AP;
document.getElementById('hubFsBtn').onclick = () => {
  try {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  } catch (_) {}
};
document.getElementById('hubNickInput').oninput = (e) => {
  if (window.CS_BRIDGE) window.CS_BRIDGE.setNick(e.target.value);
};

// Hub P2P Party Tabs (Créer / Rejoindre)
document.querySelectorAll('#gameHub .hub-tab').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('#gameHub .hub-tab').forEach(x => x.classList.toggle('active', x === b));
    document.querySelectorAll('#gameHub [data-pane]').forEach(p => {
      p.style.display = (p.dataset.pane === b.dataset.tab) ? 'flex' : 'none';
    });
  };
});

// Hub P2P Party Room Bindings (Public / Privé, sans mot de passe)
function setCreateRoomVis(isPub) {
  ARCADE_HUB._createIsPublic = !!isPub;
  const bPub = document.getElementById('hubVisPublicBtn');
  const bPrv = document.getElementById('hubVisPrivateBtn');
  const note = document.getElementById('hubVisNote');
  const cBtn = document.getElementById('hubCreateRoomBtn');
  if (bPub) bPub.classList.toggle('active', !!isPub);
  if (bPrv) bPrv.classList.toggle('active', !isPub);
  if (note) note.textContent = isPub
    ? 'Visible par tous dans le menu (1 clic pour rejoindre).'
    : 'Caché du menu : seuls tes potes avec le code à 4 chiffres peuvent entrer.';
  if (cBtn) cBtn.textContent = isPub ? '👑 Créer un salon public' : '🔒 Créer un salon privé';
}
const visPubBtn = document.getElementById('hubVisPublicBtn');
const visPrvBtn = document.getElementById('hubVisPrivateBtn');
if (visPubBtn) visPubBtn.onclick = () => setCreateRoomVis(true);
if (visPrvBtn) visPrvBtn.onclick = () => setCreateRoomVis(false);
const toggleVisBtn = document.getElementById('hubToggleVisBtn');
if (toggleVisBtn) toggleVisBtn.onclick = () => {
  if (!window.CS_BRIDGE) return;
  const p = window.CS_BRIDGE.getPartyState();
  if (p.role !== 'HOST') return;
  const next = !p.isPublic;
  window.CS_BRIDGE.setPartyPublic(next);
  const hs = document.getElementById('hubPartyStatus');
  if (hs) {
    hs.textContent = next
      ? `🌐 Salon #${p.roomCode} passé en PUBLIC (visible dans le menu par tout le monde).`
      : `🔒 Salon #${p.roomCode} passé en PRIVÉ (code à 4 chiffres requis).`;
    hs.className = 'hub-status-msg ok';
  }
};
document.getElementById('hubCreateRoomBtn').onclick = () => {
  if (!window.CS_BRIDGE || !ARCADE_HUB.ensureAccountAllowed()) return;
  window.CS_BRIDGE.createPartyRoom(ARCADE_HUB._createIsPublic);
  ARCADE_HUB.refreshPartyUI();
};
document.getElementById('hubJoinRoomBtn').onclick = () => {
  if (!window.CS_BRIDGE || !ARCADE_HUB.ensureAccountAllowed()) return;
  const code = document.getElementById('hubJoinCodeInput').value.trim();
  window.CS_BRIDGE.joinPartyRoom(code);
  ARCADE_HUB.refreshPartyUI();
};
document.getElementById('hubJoinCodeInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('hubJoinRoomBtn').click();
});
document.getElementById('hubCopyCodeBtn').onclick = () => {
  const code = document.getElementById('hubRoomCodeDisplay').textContent;
  if (code && code !== '----' && navigator.clipboard) {
    navigator.clipboard.writeText(code).catch(() => {});
    const hs = document.getElementById('hubPartyStatus');
    if (hs) { hs.textContent = `📋 Code #${code} copié ! Envoie-le à tes potes !`; hs.className = 'hub-status-msg ok'; }
  }
};
document.getElementById('hubLeaveRoomBtn').onclick = () => {
  if (window.CS_BRIDGE) window.CS_BRIDGE.leaveParty();
  ARCADE_HUB.refreshPartyUI();
};
const sendHubChat = () => {
  const inp = document.getElementById('hubPartyChatInput');
  if (!inp || !inp.value.trim()) return;
  if (window.CS_BRIDGE) window.CS_BRIDGE.sendPartyChat(inp.value.trim());
  inp.value = '';
};
document.getElementById('hubPartyChatSendBtn').onclick = sendHubChat;
document.getElementById('hubPartyChatInput').onkeydown = (e) => { if (e.key === 'Enter') sendHubChat(); };

// Hub Unified Account Modal & Full Admin Panel Bindings (v27.4)
const hubAcctModal = document.getElementById('hubAcctModal');
const hubAdminModal = document.getElementById('hubAdminModal');

function switchHubAuthTab(mode) {
  const isReg = (mode === 'reg');
  const tL = document.getElementById('hubAuthTabLogin');
  const tR = document.getElementById('hubAuthTabReg');
  const pL = document.getElementById('hubAuthLoginPane');
  const pR = document.getElementById('hubAuthRegPane');
  if (tL) tL.classList.toggle('active', !isReg);
  if (tR) tR.classList.toggle('active', isReg);
  if (pL) pL.style.display = isReg ? 'none' : 'flex';
  if (pR) pR.style.display = isReg ? 'flex' : 'none';
}
document.getElementById('hubAuthTabLogin').onclick = () => switchHubAuthTab('login');
document.getElementById('hubAuthTabReg').onclick   = () => switchHubAuthTab('reg');

function bindEyeToggle(eyeId, inpId) {
  const eye = document.getElementById(eyeId), inp = document.getElementById(inpId);
  if (eye && inp) eye.onclick = () => {
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    eye.textContent = show ? '🙈' : '👁️';
    inp.focus();
  };
}
bindEyeToggle('hubAuthPinEye', 'hubAuthPin');
bindEyeToggle('hubRegPassEye', 'hubRegPass');

const regPassInp = document.getElementById('hubRegPass');
if (regPassInp) regPassInp.oninput = () => {
  const bar = document.getElementById('hubRegMeterBar');
  if (!bar) return;
  const v = regPassInp.value;
  let sc = 0;
  if (v.length >= 4) sc++;
  if (v.length >= 8) sc++;
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) sc++;
  if (/\d/.test(v)) sc++;
  if (/[^a-zA-Z0-9]/.test(v)) sc++;
  const cols = ['#ff5566', '#ff8c42', '#ffd147', '#6be388', '#38e8b0'];
  bar.style.width = v ? Math.min(100, sc * 20) + '%' : '0%';
  bar.style.background = cols[Math.max(0, Math.min(4, sc - 1))];
};

document.getElementById('hubAcctPill').onclick = () => {
  ARCADE_HUB.refreshAccountUI();
  hubAcctModal.classList.add('open');
};
document.getElementById('hubAcctCloseBtn').onclick = () => hubAcctModal.classList.remove('open');

async function doHubLogin() {
  if (!window.CS_BRIDGE) return;
  const btn = document.getElementById('hubAuthLoginBtn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Connexion…'; }
  try {
    if (window.CS_BRIDGE.getCloudUrl && window.CS_BRIDGE.getCloudUrl()) {
      await window.CS_BRIDGE.syncCloud(false);
    }
    const ok = await window.CS_BRIDGE.login(document.getElementById('hubAuthUser').value, document.getElementById('hubAuthPin').value);
    if (ok) { document.getElementById('hubAuthPin').value = ''; }
    ARCADE_HUB.refreshAll();
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🔓 Se connecter'; }
  }
}
async function doHubRegister() {
  if (!window.CS_BRIDGE) return;
  const btn = document.getElementById('hubAuthRegBtn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Création…'; }
  try {
    if (window.CS_BRIDGE.getCloudUrl && window.CS_BRIDGE.getCloudUrl()) {
      await window.CS_BRIDGE.syncCloud(false);
    }
    const ok = await window.CS_BRIDGE.register(
      document.getElementById('hubRegUser').value,
      document.getElementById('hubRegPass').value,
      document.getElementById('hubRegPass2').value
    );
    if (ok) {
      document.getElementById('hubRegPass').value = '';
      document.getElementById('hubRegPass2').value = '';
    }
    ARCADE_HUB.refreshAll();
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '✨ Créer mon compte'; }
  }
}
document.getElementById('hubAuthLoginBtn').onclick = doHubLogin;
document.getElementById('hubAuthPin').onkeydown = (e) => { if (e.key === 'Enter') doHubLogin(); };
document.getElementById('hubAuthRegBtn').onclick = doHubRegister;
document.getElementById('hubRegPass2').onkeydown = (e) => { if (e.key === 'Enter') doHubRegister(); };

document.getElementById('hubProfLogoutBtn').onclick = () => {
  if (window.CS_BRIDGE) window.CS_BRIDGE.logout();
  ARCADE_HUB.refreshAll();
};
document.getElementById('hubOwnPwdSaveBtn').onclick = async () => {
  if (!window.CS_BRIDGE) return;
  const res = await window.CS_BRIDGE.changeOwnPassword(
    document.getElementById('hubOwnPwdCurr').value,
    document.getElementById('hubOwnPwdNew').value
  );
  const st = document.getElementById('hubAcctStatus');
  if (st) { st.style.display = 'block'; st.textContent = res.msg; st.className = 'hub-status-msg ' + (res.ok ? 'ok' : 'err'); }
  if (res.ok) {
    document.getElementById('hubOwnPwdCurr').value = '';
    document.getElementById('hubOwnPwdNew').value = '';
  }
};
const _profExpBtn = document.getElementById('hubProfExportBtn');
if (_profExpBtn) _profExpBtn.onclick = () => { if (window.CS_BRIDGE) window.CS_BRIDGE.exportJSON(); };
const _profCopyBtn = document.getElementById('hubProfCopyBtn');
if (_profCopyBtn) _profCopyBtn.onclick = () => {
  if (!window.CS_BRIDGE) return;
  const code = window.CS_BRIDGE.exportCode();
  if (code && navigator.clipboard) {
    navigator.clipboard.writeText(code).catch(() => {});
    const st = document.getElementById('hubAcctStatus');
    if (st) { st.style.display = 'block'; st.textContent = '📋 Code compte copié dans le presse-papiers !'; st.className = 'hub-status-msg ok'; }
  }
};
const _impFileBtn = document.getElementById('hubImportFileBtn');
const _impFileIn = document.getElementById('hubImportFileInput');
if (_impFileBtn && _impFileIn) {
  _impFileBtn.onclick = () => _impFileIn.click();
  _impFileIn.onchange = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => { if (window.CS_BRIDGE) window.CS_BRIDGE.importPayload(String(r.result || '')); ARCADE_HUB.refreshAll(); };
    r.readAsText(f);
  };
}
const _impCodeBtn = document.getElementById('hubImportCodeBtn');
if (_impCodeBtn) _impCodeBtn.onclick = () => {
  const raw = prompt('Colle ici ton code compte (CSSP1:...) :');
  if (raw && window.CS_BRIDGE) { window.CS_BRIDGE.importPayload(raw); ARCADE_HUB.refreshAll(); }
};
const _autoLinkBtn = document.getElementById('hubAutoLinkBtn');
if (_autoLinkBtn) _autoLinkBtn.onclick = () => {
  if (window.CS_BRIDGE) window.CS_BRIDGE.linkAutoExport();
  setTimeout(() => ARCADE_HUB.refreshAccountUI(), 400);
};

// Admin Panel Bindings
function openHubAdminPanel() {
  if (!window.CS_BRIDGE || !window.CS_BRIDGE.isSessionAdmin()) {
    alert('⛔ Accès refusé : réservé aux administrateurs.');
    return;
  }
  hubAcctModal.classList.remove('open');
  ARCADE_HUB.setAdminStatus('', 'ok');
  hubAdminModal.classList.add('open');
  ARCADE_HUB.refreshAdminUI();
}
document.getElementById('hubAdminBtn').onclick = openHubAdminPanel;
document.getElementById('hubProfAdminOpenBtn').onclick = openHubAdminPanel;
document.getElementById('hubAdminCloseBtn').onclick = () => hubAdminModal.classList.remove('open');
const banCloseBtn = document.getElementById('hubBanCloseBtn');
if (banCloseBtn) banCloseBtn.onclick = () => { const ov = document.getElementById('hubBannedOverlay'); if (ov) ov.classList.remove('open'); };
document.getElementById('hubAdminOpenHubPwdBtn').onclick = () => {
  hubAdminModal.classList.remove('open');
  if (window.HUB_LOCK) window.HUB_LOCK.openPwdModal();
};
document.getElementById('hubStopImpersonateBtn').onclick = () => {
  if (window.CS_BRIDGE) window.CS_BRIDGE.adminStopImpersonate();
  ARCADE_HUB.refreshAll();
};
function switchHubAdminTab(tab) {
  const tabs = [['Users', 'hubAdminTabUsers', 'hubAdminUsersPane'], ['Settings', 'hubAdminTabSettings', 'hubAdminSettingsPane'], ['Cloud', 'hubAdminTabCloud', 'hubAdminCloudPane']];
  tabs.forEach(([k, tid, pid]) => {
    const t = document.getElementById(tid), p = document.getElementById(pid);
    if (t) t.classList.toggle('active', k === tab);
    if (p) p.style.display = (k === tab) ? 'flex' : 'none';
  });
}
document.getElementById('hubAdminTabUsers').onclick    = () => switchHubAdminTab('Users');
document.getElementById('hubAdminTabSettings').onclick = () => { switchHubAdminTab('Settings'); ARCADE_HUB.refreshAdminUI(); };
document.getElementById('hubAdminTabCloud').onclick    = () => switchHubAdminTab('Cloud');

document.getElementById('hubReqAcctLoginBtn').onclick = () => {
  switchHubAuthTab('login');
  ARCADE_HUB.refreshAccountUI();
  hubAcctModal.classList.add('open');
};

document.getElementById('hubAdminCreateAccBtn').onclick = () => {
  if (!window.CS_BRIDGE) return;
  const u = document.getElementById('hubAdminNewUser').value;
  const p = document.getElementById('hubAdminNewPwd').value;
  const r = document.getElementById('hubAdminNewRole').value;
  const res = window.CS_BRIDGE.adminCreateAccount(u, p, r);
  ARCADE_HUB.setAdminStatus(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) {
    document.getElementById('hubAdminNewUser').value = '';
    document.getElementById('hubAdminNewPwd').value = '';
  }
  ARCADE_HUB.refreshAll();
};

function bindPolicyToggle(id, field) {
  const el = document.getElementById(id);
  if (!el) return;
  el.onchange = () => {
    if (!window.CS_BRIDGE) return;
    const res = window.CS_BRIDGE.adminSetPolicy({ [field]: !!el.checked });
    ARCADE_HUB.setAdminStatus(res.msg, res.ok ? 'ok' : 'err');
    ARCADE_HUB.refreshAll();
  };
}
bindPolicyToggle('hubPolHubPwdToggle', 'hubPasswordEnabled');
bindPolicyToggle('hubPolReqAcctToggle', 'requireAccountToPlay');
bindPolicyToggle('hubPolAllowRegToggle', 'allowRegistration');

document.getElementById('hubPolCopyCfgBtn').onclick = () => {
  if (!window.CS_BRIDGE) return;
  const p = window.CS_BRIDGE.getPolicy();
  const snippet = 'const HUB_POLICY_DEFAULT = { hubPasswordEnabled: ' + (!!p.hubPasswordEnabled) + ', requireAccountToPlay: ' + (!!p.requireAccountToPlay) + ', allowRegistration: ' + (!!p.allowRegistration) + ' };';
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(snippet).catch(() => {});
  ARCADE_HUB.setAdminStatus('📋 Configuration des paramètres copiée dans le presse-papiers !', 'ok');
};
document.getElementById('hubAdminSearch').oninput = () => ARCADE_HUB.refreshAdminUI();
document.getElementById('hubAdminRefreshBtn').onclick = async () => {
  if (window.CS_BRIDGE && window.CS_BRIDGE.getCloudUrl && window.CS_BRIDGE.getCloudUrl()) {
    await window.CS_BRIDGE.syncCloud(true);
  }
  ARCADE_HUB.refreshAdminUI();
};
document.querySelectorAll('#hubAdminModal .hub-admin-fbtn').forEach(b => {
  b.onclick = () => {
    ARCADE_HUB._adminFilter = b.dataset.af || 'all';
    document.querySelectorAll('#hubAdminModal .hub-admin-fbtn').forEach(x => x.classList.toggle('active', x === b));
    ARCADE_HUB.refreshAdminUI();
  };
});
document.getElementById('hubAdminInspectClose').onclick = () => {
  ARCADE_HUB._adminInspectKey = null;
  document.getElementById('hubAdminInspectBox').classList.remove('open');
};
document.getElementById('hubAdminSaveEditBtn').onclick = () => {
  if (!window.CS_BRIDGE || !ARCADE_HUB._adminInspectKey) return;
  const elo = Number(document.getElementById('hubAdminEditElo').value);
  const fgCrowns = Number(document.getElementById('hubAdminEditCrowns').value);
  const newPwd = document.getElementById('hubAdminEditPwd').value;
  const patch = Object.assign({ fgCrowns, newPwd }, ARCADE_HUB.collectAdminEditPatch());
  if (!window.BILIBA_CS_RETIRED) patch.elo = elo;
  const res = window.CS_BRIDGE.adminUpdateAccount(ARCADE_HUB._adminInspectKey, patch);
  document.getElementById('hubAdminEditPwd').value = '';
  ARCADE_HUB.setAdminStatus(res.msg, res.ok ? 'ok' : 'err');
  ARCADE_HUB.refreshAll();
  if (res.ok) {
    const t = (window.CS_BRIDGE.adminListAccounts() || []).find(x => x.key === ARCADE_HUB._adminInspectKey);
    if (t) ARCADE_HUB.openAdminInspect(t);
  }
};
document.getElementById('hubAdminImpersonateBtn').onclick = () => {
  if (!window.CS_BRIDGE || !ARCADE_HUB._adminInspectKey) return;
  const res = window.CS_BRIDGE.adminAccessAccount(ARCADE_HUB._adminInspectKey);
  ARCADE_HUB.setAdminStatus(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) hubAdminModal.classList.remove('open');
  ARCADE_HUB.refreshAll();
};
document.getElementById('hubAdminExportDbBtn').onclick = () => {
  if (window.CS_BRIDGE && window.CS_BRIDGE.exportFullDB()) {
    ARCADE_HUB.setAdminStatus('💾 Base complète des comptes téléchargée (.json) !', 'ok');
  }
};
document.getElementById('hubAdminImportDbBtn').onclick = () => document.getElementById('hubAdminImportDbFile').click();
document.getElementById('hubAdminImportDbFile').onchange = (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    if (!window.CS_BRIDGE) return;
    const res = window.CS_BRIDGE.importFullDB(String(r.result || ''));
    ARCADE_HUB.setAdminStatus(res.msg, res.ok ? 'ok' : 'err');
    ARCADE_HUB.refreshAll();
  };
  r.readAsText(f);
};
document.getElementById('hubCloudSaveSyncBtn').onclick = async () => {
  if (!window.CS_BRIDGE) return;
  const url = document.getElementById('hubCloudUrlInput').value;
  const s = window.CS_BRIDGE.setCloudUrl(url);
  if (!s.ok) { ARCADE_HUB.setAdminStatus(s.msg, 'err'); return; }
  if (!s.url) { ARCADE_HUB.setAdminStatus('🔌 URL Cloud effacée.', 'ok'); return; }
  ARCADE_HUB.setAdminStatus('⏳ Connexion et synchronisation Cloud en cours…', 'ok');
  const res = await window.CS_BRIDGE.syncCloud(true);
  ARCADE_HUB.setAdminStatus(res.ok ? `☁️ Base Cloud connectée et synchronisée (${res.count} comptes) !` : res.msg, res.ok ? 'ok' : 'err');
  ARCADE_HUB.refreshAdminUI();
};
document.getElementById('hubCloudExportHtmlBtn').onclick = () => {
  const url = (document.getElementById('hubCloudUrlInput').value || '').trim();
  if (!/^https:\/\//i.test(url)) {
    ARCADE_HUB.setAdminStatus('❌ Saisis d\'abord une URL Firebase https:// valide.', 'err');
    return;
  }
  const safeUrl = url.replace(/["\\\r\n]/g, '');
  const snippet = 'const HUB_CLOUD_DEFAULT_URL = "' + safeUrl + '";';
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(snippet).catch(() => {});
  ARCADE_HUB.setAdminStatus('📋 Configuration Cloud copiée dans le presse-papiers !', 'ok');
};
document.getElementById('hubCloudClearBtn').onclick = () => {
  if (!window.CS_BRIDGE) return;
  window.CS_BRIDGE.setCloudUrl('');
  document.getElementById('hubCloudUrlInput').value = '';
  ARCADE_HUB.setAdminStatus('🔌 Base Cloud déconnectée (retour en mode Local + P2P).', 'ok');
  ARCADE_HUB.refreshAdminUI();
};

/* -------------------- GITHUB AUTO-UPDATE CHECKER (v1.8) -------------------- */
const HUB_UPDATER = (() => {
  const REPO = 'Loubafritz/biliba';
  // (v1) version.json du site lui-même : marche aussi quand le dépôt GitHub est privé.
  const SITE_MANIFEST_URL = 'version.json';
  const SITE_PLAY_URL = 'https://loubafritz.github.io/biliba/';
  const LOCAL_VER = (window.CS_BRIDGE && window.CS_BRIDGE.version) ? window.CS_BRIDGE.version : 'v1.8';
  const RAW_MANIFEST_URL = 'https://raw.githubusercontent.com/' + REPO + '/main/version.json';
  const RELEASES_API_URL = 'https://api.github.com/repos/' + REPO + '/releases/latest';
  const RELEASES_WEB_URL = 'https://github.com/' + REPO + '/releases';

  let latestInfo = null;
  let checking = false;
  let autoChecked = false;
  let dismissed = false;

  function parseVer(v) {
    const m = String(v || '').trim().replace(/^v/i, '').split('.');
    return [parseInt(m[0], 10) || 0, parseInt(m[1], 10) || 0, parseInt(m[2], 10) || 0];
  }
  function compareVersions(a, b) {
    const pa = parseVer(a), pb = parseVer(b);
    for (let i = 0; i < 3; i++) {
      if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
    }
    return 0;
  }
  function setBtnLabel(txt, hasUpd = false) {
    const btn = document.getElementById('hubCheckUpdBtn');
    if (!btn) return;
    if (txt === '🔄 MÀJ') {
      btn.innerHTML = '🔄<span class="lbl">MÀJ</span>';
    } else {
      btn.textContent = txt;
    }
    btn.classList.toggle('has-update', !!hasUpd);
  }
  function renderBanner(info) {
    const ban = document.getElementById('hubUpdateBanner');
    if (!ban || !info) return;
    const titleEl = document.getElementById('hubUpdTitle');
    const pillEl  = document.getElementById('hubUpdVerPill');
    const subEl   = document.getElementById('hubUpdSub');
    const notesEl = document.getElementById('hubUpdNotes');
    const ghLink  = document.getElementById('hubUpdGithubLink');
    const dlBtn   = document.getElementById('hubUpdDownloadBtn');

    if (titleEl) titleEl.textContent = '🚀 Mise à jour disponible : ' + (info.title || info.version);
    if (pillEl)  pillEl.textContent  = LOCAL_VER + ' → ' + info.version;
    if (subEl)   subEl.textContent   = 'Dépôt GitHub : ' + REPO + (info.date ? (' • Publiée le ' + info.date) : '');
    if (notesEl) {
      notesEl.innerHTML = '';
      const list = Array.isArray(info.notes) ? info.notes : (info.notes ? [String(info.notes)] : []);
      list.slice(0, 5).forEach(line => {
        const li = document.createElement('li');
        li.textContent = String(line);
        notesEl.appendChild(li);
      });
    }
    if (ghLink) ghLink.href = info.downloadUrl || RELEASES_WEB_URL;
    if (dlBtn) {
      dlBtn.textContent = '🔄 Mettre à jour (' + info.version + ')';
      dlBtn.onclick = () => downloadUpdate(info);
    }
    if (!dismissed) ban.classList.add('open');
  }

  async function downloadUpdate(info) {
    const dlBtn = document.getElementById('hubUpdDownloadBtn');
    if (dlBtn) { dlBtn.disabled = true; dlBtn.textContent = '⏳ Chargement…'; }
    const playUrl = (info && info.playUrl) || SITE_PLAY_URL;
    const sep = playUrl.includes('?') ? '&' : '?';
    window.location.href = playUrl + sep + 'v=' + encodeURIComponent((info && info.version) || 'latest') + '&t=' + Date.now();
  }

  async function fetchRemoteInfo() {
    // 0. version.json publiée avec le site (même adresse, toujours accessible)
    try {
      const r = await fetch(SITE_MANIFEST_URL + '?t=' + Date.now(), { cache: 'no-store' });
      if (r.ok) {
        const j = await r.json();
        if (j && j.version) return j;
      }
    } catch (_) {}
    // 1. Primary: raw version.json (no GitHub API rate limit, CORS enabled on file://)
    try {
      const r = await fetch(RAW_MANIFEST_URL + '?t=' + Date.now(), { cache: 'no-store' });
      if (r.ok) {
        const j = await r.json();
        if (j && j.version) return j;
      }
    } catch (_) {}
    // 2. Fallback: GitHub Releases latest API
    try {
      const r = await fetch(RELEASES_API_URL, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
      if (r.ok) {
        const rel = await r.json();
        if (rel && rel.tag_name) {
          const lines = String(rel.body || '').split(/\r?\n/).map(s => s.replace(/^[-*•]\s*/, '').trim()).filter(Boolean).slice(0, 4);
          return {
            version: rel.tag_name,
            date: rel.published_at ? rel.published_at.slice(0, 10) : '',
            title: rel.name || ('Version ' + rel.tag_name),
            notes: lines,
            downloadUrl: rel.html_url || RELEASES_WEB_URL,
            playUrl: SITE_PLAY_URL
          };
        }
      }
    } catch (_) {}
    return null;
  }

  async function check(manual = false) {
    if (checking) return null;
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return null;
    checking = true;
    if (manual) { dismissed = false; setBtnLabel('⏳ Vérif…', false); }
    try {
      const remote = await fetchRemoteInfo();
      if (!remote) {
        if (manual) {
          setBtnLabel('📡 Hors ligne', false);
          setTimeout(() => setBtnLabel('🔄 MÀJ', false), 3500);
        }
        return null;
      }
      latestInfo = remote;
      const cmp = compareVersions(remote.version, LOCAL_VER);
      if (cmp > 0) {
        // Cet onglet est périmé : on arrête d'annoncer son salon public (personne d'à jour ne pourrait le rejoindre).
        if (window.CS_BRIDGE && window.CS_BRIDGE.markOutdated) window.CS_BRIDGE.markOutdated(remote.version);
        setBtnLabel('🚀 MÀJ ' + remote.version, true);
        renderBanner(remote);
      } else {
        const ban = document.getElementById('hubUpdateBanner');
        if (ban) ban.classList.remove('open');
        if (manual) {
          setBtnLabel('✅ À jour (' + LOCAL_VER + ')', false);
          setTimeout(() => setBtnLabel('🔄 MÀJ', false), 3500);
        } else {
          setBtnLabel('🔄 MÀJ', false);
        }
      }
      return remote;
    } finally {
      checking = false;
    }
  }

  function onHubUnlocked() {
    if (autoChecked) return;
    autoChecked = true;
    setTimeout(() => check(false), 600);
    // Les onglets laissés ouverts longtemps revérifient régulièrement (toutes les 5 min + au retour sur l'onglet).
    setInterval(() => { if (!document.hidden) check(false); }, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(false); });
  }

  const checkBtn = document.getElementById('hubCheckUpdBtn');
  if (checkBtn) checkBtn.onclick = () => check(true);
  const dismissBtn = document.getElementById('hubUpdDismissBtn');
  if (dismissBtn) dismissBtn.onclick = () => {
    dismissed = true;
    const ban = document.getElementById('hubUpdateBanner');
    if (ban) ban.classList.remove('open');
  };

  const api = Object.freeze({ REPO, LOCAL_VER, compareVersions, check, onHubUnlocked, getLatest: () => latestInfo });
  window.HUB_UPDATER = api;
  if (window.HUB_LOCK && window.HUB_LOCK.isUnlocked()) onHubUnlocked();
  return api;
})();

// Leaderboard Category Tabs & Sync Button (v27.4)
document.querySelectorAll('#hubLeaderboardPanel .hub-lb-tab').forEach(btn => {
  btn.onclick = () => {
    ARCADE_HUB._lbTab = btn.dataset.lbtab || 'global';
    document.querySelectorAll('#hubLeaderboardPanel .hub-lb-tab').forEach(x => x.classList.toggle('active', x === btn));
    ARCADE_HUB.refreshLeaderboardUI();
  };
});
const lbRefBtn = document.getElementById('hubLbRefreshBtn');
if (lbRefBtn) lbRefBtn.onclick = async () => {
  lbRefBtn.disabled = true;
  lbRefBtn.textContent = '⏳';
  try {
    if (window.CS_BRIDGE && window.CS_BRIDGE.syncGameRecords) window.CS_BRIDGE.syncGameRecords(true);
    if (window.CS_BRIDGE && window.CS_BRIDGE.syncCloud) await window.CS_BRIDGE.syncCloud(false);
    ARCADE_HUB.refreshLeaderboardUI();
  } finally {
    lbRefBtn.disabled = false;
    lbRefBtn.textContent = '🔄';
  }
};

// Bootstrap Hub & Fall Guys loop
if (window.CS_BRIDGE && window.CS_BRIDGE.syncGameRecords) window.CS_BRIDGE.syncGameRecords(true);
ARCADE_HUB.refreshAll();
})();
