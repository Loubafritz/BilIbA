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


/* -------------------- FALL GUYS PERSISTENT STATS -------------------- */
const FG_STATS_KEY = 'fg_v17_stats';
const fgStats = { crowns: 0, quals: 0, plays: 0, skin: 'random', acc: 'halo', diff: 'normal', gfx: 'ultra', music: true, bots: true, teamSize: '2v2', teamPick: 'auto' };
const FG_CROWN_SHOP = [
  { id: 'none',   name: '❌ Aucun',        cost: 0 },
  { id: 'halo',   name: '😇 Auréole',      cost: 0 },
  { id: 'wings',  name: '🪽 Ailes d\'Ange', cost: 1 },
  { id: 'aura',   name: '✨ Aura Néon',    cost: 2 },
  { id: 'viking', name: '🪖 Casque Viking', cost: 3 },
  { id: 'tophat', name: '🎩 Haut-de-Forme', cost: 4 },
  { id: 'cape',   name: '🔥 Cape de Feu',  cost: 5 },
];
try {
  const saved = JSON.parse(localStorage.getItem(FG_STATS_KEY) || '{}');
  if (saved && typeof saved === 'object') Object.assign(fgStats, saved);
} catch (_) {}
function saveFgStats() {
  try { localStorage.setItem(FG_STATS_KEY, JSON.stringify(fgStats)); } catch (_) {}
}

/* -------------------- PROCEDURAL FALL GUYS AUDIO (v19.0 REMASTERED) -------------------- */
const FGSFX = {
  ctx: null, muted: false, musicTimer: null, beatStep: 0,
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (_) {} }
  },
  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  },
  playJump() { this.tone(310, 0.14, 'triangle', 0.18, 690); },
  playLand() { this.tone(175, 0.07, 'sine', 0.10, 88); },
  playDive() { this.tone(540, 0.18, 'sawtooth', 0.11, 210); this.tone(360, 0.14, 'triangle', 0.10, 140, 0.03); },
  playGrab() { this.tone(420, 0.08, 'square', 0.09, 600); },
  playBonk() { this.tone(185, 0.16, 'triangle', 0.24, 68); this.tone(510, 0.08, 'sine', 0.12, 180); },
  playBoing() { this.tone(220, 0.24, 'sine', 0.22, 860); this.tone(440, 0.22, 'triangle', 0.14, 1180, 0.04); },
  playBoost() { this.tone(420, 0.22, 'sawtooth', 0.10, 1240); this.tone(640, 0.20, 'triangle', 0.12, 1520, 0.04); },
  playDoorSmash() {
    this.tone(190, 0.18, 'sawtooth', 0.22, 55);
    this.tone(620, 0.12, 'square', 0.12, 180, 0.02);
    this.tone(880, 0.14, 'triangle', 0.14, 1220, 0.05);
  },
  playDoorBonk() { this.tone(130, 0.18, 'square', 0.20, 58); this.tone(240, 0.09, 'triangle', 0.12, 95); },
  playEmoteWoo(kind = 1) {
    if (kind === 1) { this.tone(520, 0.14, 'sine', 0.18, 760); this.tone(760, 0.18, 'triangle', 0.14, 620, 0.12); }
    else if (kind === 2) { [523, 659, 784, 659].forEach((f, i) => this.tone(f, 0.09, 'triangle', 0.14, null, i * 0.07)); }
    else { this.tone(480, 0.12, 'sawtooth', 0.13, 660); this.tone(660, 0.22, 'sawtooth', 0.15, 880, 0.13); }
  },
  playSplash() { this.tone(240, 0.28, 'sawtooth', 0.15, 70); this.tone(140, 0.30, 'sine', 0.18, 45, 0.06); },
  playCheckpoint() { this.tone(523, 0.10, 'triangle', 0.15); this.tone(659, 0.14, 'triangle', 0.16, null, 0.08); this.tone(784, 0.14, 'sine', 0.12, null, 0.15); },
  playTileCrack() { this.tone(760, 0.06, 'sine', 0.06, 480); },
  playCountdown(go = false) { this.tone(go ? 880 : 440, go ? 0.34 : 0.16, 'triangle', 0.22, go ? 1140 : null); },
  playQualified() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.18, null, i * 0.08)); },
  playEliminated() { [392, 349, 311, 261].forEach((f, i) => this.tone(f, 0.22, 'sawtooth', 0.12, null, i * 0.11)); },
  playCrownWin() { [523, 659, 784, 1046, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.20, null, i * 0.09)); },
  startMusic() {
    this.stopMusic();
    if (!fgStats.music || this.muted) return;
    const bass = [130.8, 130.8, 164.8, 196.0, 146.8, 146.8, 196.0, 174.6];
    const lead = [523.2, 659.2, 784.0, 659.2, 587.3, 0, 784.0, 880.0, 784.0, 659.2, 698.5, 659.2, 587.3, 523.2, 587.3, 0];
    const arp  = [261.6, 329.6, 392.0, 329.6, 293.7, 349.2, 440.0, 392.0];
    this.musicTimer = setInterval(() => {
      if (window.ACTIVE_GAME !== 'fallguys' || !fgStats.music || this.muted || FG.paused || !FG.running) return;
      const b = bass[this.beatStep % bass.length];
      const l = lead[this.beatStep % lead.length];
      const a = arp[this.beatStep % arp.length];
      this.tone(b, 0.14, 'triangle', 0.058);
      if (this.beatStep % 2 === 0) this.tone(a, 0.10, 'sine', 0.026);
      if (l > 0) this.tone(l, 0.12, 'triangle', 0.040);
      this.beatStep++;
    }, 182);
  },
  stopMusic() {
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
  },
};

/* -------------------- 3D MATH & WEBGL TOY STADIUM RENDERER (v19.0) -------------------- */
const FG_DEG = Math.PI / 180;
const fgClamp = (v, lo, hi) => v < lo ? lo : (v > hi ? hi : v);
const fgLerp = (a, b, t) => a + (b - a) * t;
const fgAngleDiff = (from, to) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
const fgLerpAngle = (from, to, t) => from + fgAngleDiff(from, to) * fgClamp(t, 0, 1);

function fgMat4Persp(out, fov, asp, near, far) {
  const f = 1 / Math.tan(fov * 0.5), nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / asp; out[5] = f; out[10] = (far + near) * nf; out[11] = -1; out[14] = 2 * far * near * nf;
}
function fgMat4LookAt(out, ex, ey, ez, tx, ty, tz) {
  let zx = ex - tx, zy = ey - ty, zz = ez - tz;
  let zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
  let xx = zz, xy = 0, xz = -zx;
  let xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez);
  out[13] = -(yx * ex + yy * ey + yz * ez);
  out[14] = -(zx * ex + zy * ey + zz * ez);
  out[15] = 1;
}
function fgMat4Mul(out, a, b) {
  for (let i = 0; i < 4; i++) {
    const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
    out[i * 4]     = a[0]*b0 + a[4]*b1 + a[8]*b2  + a[12]*b3;
    out[i * 4 + 1] = a[1]*b0 + a[5]*b1 + a[9]*b2  + a[13]*b3;
    out[i * 4 + 2] = a[2]*b0 + a[6]*b1 + a[10]*b2 + a[14]*b3;
    out[i * 4 + 3] = a[3]*b0 + a[7]*b1 + a[11]*b2 + a[15]*b3;
  }
}
function fgMat4Ortho(out, l, r, b, t, n, f) {
  out.fill(0);
  const rl = 1 / (r - l), tb = 1 / (t - b), fn = 1 / (f - n);
  out[0] = 2 * rl; out[5] = 2 * tb; out[10] = -2 * fn;
  out[12] = -(r + l) * rl; out[13] = -(t + b) * tb; out[14] = -(f + n) * fn; out[15] = 1;
}
function fgMat4Model(out, x, y, z, rx, ry, rz, sx, sy, sz) {
  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);
  const m00 = cy*cz + syr*sxr*szr, m01 = -cy*szr + syr*sxr*cz, m02 = syr*cx;
  const m10 = cx*szr,              m11 = cx*cz,                m12 = -sxr;
  const m20 = -syr*cz + cy*sxr*szr,m21 = syr*szr + cy*sxr*cz,  m22 = cy*cx;
  out[0] = m00*sx; out[1] = m10*sx; out[2] = m20*sx; out[3] = 0;
  out[4] = m01*sy; out[5] = m11*sy; out[6] = m21*sy; out[7] = 0;
  out[8] = m02*sz; out[9] = m12*sz; out[10] = m22*sz; out[11] = 0;
  out[12] = x;     out[13] = y;     out[14] = z;     out[15] = 1;
}

class FGWebGL {
  constructor(canvas) {
    this.canvas = canvas;
    let gl = null;
    try { gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (_) {}
    this.isWebGL2 = !!(gl && typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext);
    if (!gl) {
      try { gl = canvas.getContext('webgl', { antialias: true, alpha: false }); } catch (_) {}
      this.isWebGL2 = false;
    }
    this.gl = gl;
    this.proj = new Float32Array(16);
    this.view = new Float32Array(16);
    this.vp = new Float32Array(16);
    this.model = new Float32Array(16);
    this.lightProj = new Float32Array(16);
    this.lightView = new Float32Array(16);
    this.lightVP = new Float32Array(16);
    this.lightMVP = new Float32Array(16);
    this.sunDir = [0.42, 0.85, 0.32];
    const sl = Math.hypot(...this.sunDir);
    this.sunDir = this.sunDir.map(v => v / sl);
    this.tex = {};
    this.shadowPass = false;
    this.shadowReady = false;
    this.shadowSize = 2048;
    this.post = null;
    this.postEnabled = true;
    this.curW = 1280;
    this.curH = 720;
    if (!gl) return;

    this.anisoExt = gl.getExtension('EXT_texture_filter_anisotropic')
      || gl.getExtension('MOZ_EXT_texture_filter_anisotropic')
      || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    this.maxAniso = this.anisoExt ? Math.min(gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4, 16) : 0;

    this._initShaders();
    this._initShadowMap();
    this._initPostFX();

    // High-resolution smooth 3D meshes (zero faceted polygons!)
    this.cubeBuf = this._makeCube();
    this.sphBuf  = this._makeSphere(24, 16);
    this.cylBuf  = this._makeCyl(24);
    this.hexBuf  = this._makeCyl(6);
    this.quadBuf = this._makeQuad();
    this._buildTextures();

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  _compile(type, src) {
    const gl = this.gl;
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  }
  _link(vs, fs) {
    const gl = this.gl;
    const p = gl.createProgram();
    gl.attachShader(p, this._compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, this._compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    return p;
  }

  _initShaders() {
    const gl = this.gl;
    const prec = 'precision highp float;\n';

    // 1. Real-Time Depth Shadow Map Shader (16-bit RG depth packing -> 100% WebGL1/2 compatible!)
    this.shadowProg = this._link(
      `attribute vec3 aPos;
       uniform mat4 uLightMVP;
       void main() { gl_Position = uLightMVP * vec4(aPos, 1.0); }`,
      prec + `void main() {
        float d = clamp(gl_FragCoord.z, 0.0, 0.99998);
        float hi = floor(d * 255.0) / 255.0;
        float lo = fract(d * 255.0);
        gl_FragColor = vec4(hi, lo, 0.0, 1.0);
      }`
    );
    this.shadowLoc = {
      aPos: gl.getAttribLocation(this.shadowProg, 'aPos'),
      uLightMVP: gl.getUniformLocation(this.shadowProg, 'uLightMVP'),
    };

    // 2. Volumetric Fall Guys Stadium Sky Dome Shader (Mie Sun + Animated FBM Clouds + Horizon Rings)
    this.skyProg = this._link(
      `attribute vec2 aPos;
       varying vec2 vNDC;
       void main() { vNDC = aPos; gl_Position = vec4(aPos, 0.999, 1.0); }`,
      prec + `
       varying vec2 vNDC;
       uniform vec3 uFwd;
       uniform vec3 uRight;
       uniform vec3 uUp;
       uniform float uAspect;
       uniform float uTanHalfFov;
       uniform float uTime;
       uniform vec3 uSunDir;

       float hash21(vec2 p) {
         p = fract(p * vec2(123.34, 456.21));
         p += dot(p, p + 45.32);
         return fract(p.x * p.y);
       }
       float vnoise(vec2 p) {
         vec2 i = floor(p), f = fract(p);
         f = f * f * (3.0 - 2.0 * f);
         return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
                    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
       }
       float fbm(vec2 p) {
         float v = 0.0, a = 0.52;
         for (int i = 0; i < 4; i++) {
           v += a * vnoise(p);
           p = p * 2.06 + vec2(11.3, 6.7);
           a *= 0.48;
         }
         return v;
       }
       void main() {
         vec3 dir = normalize(uFwd + uRight * (vNDC.x * uAspect * uTanHalfFov) + uUp * (vNDC.y * uTanHalfFov));
         float h = clamp(dir.y, -0.35, 1.0);
         // Lush Fall Guys stadium sky: peach-pink horizon -> turquoise mid -> deep vivid sky zenith
         vec3 horizon = vec3(1.00, 0.78, 0.88);
         vec3 midSky  = vec3(0.32, 0.78, 0.99);
         vec3 zenith  = vec3(0.14, 0.42, 0.92);
         vec3 col = mix(horizon, midSky, smoothstep(-0.04, 0.28, h));
         col = mix(col, zenith, smoothstep(0.22, 0.85, h));

         // Golden Mie-scattered sun glow & radiant solar disc
         float sunDot = max(dot(dir, uSunDir), 0.0);
         col += vec3(1.0, 0.86, 0.64) * pow(sunDot, 6.0) * 0.34;
         col += vec3(1.0, 0.94, 0.76) * pow(sunDot, 48.0) * 0.85;
         col += vec3(1.0, 0.99, 0.92) * smoothstep(0.9968, 0.9992, sunDot) * 1.45;

         // Volumetric sunlit fluffy clouds projected onto sky dome
         if (dir.y > 0.01) {
           vec2 cuv = dir.xz / (dir.y + 0.22) * 1.05 + vec2(uTime * 0.014, uTime * 0.007);
           float cl = fbm(cuv);
           float clMask = smoothstep(0.46, 0.76, cl) * smoothstep(0.01, 0.20, dir.y) * smoothstep(0.92, 0.32, dir.y);
           float clLit = smoothstep(0.44, 0.74, fbm(cuv + uSunDir.xz * 0.14));
           vec3 clShadow = vec3(0.84, 0.76, 0.94);
           vec3 clBright = mix(vec3(1.0, 0.96, 0.99), vec3(1.0, 0.98, 0.90), pow(sunDot, 2.5));
           col = mix(col, mix(clShadow, clBright, 0.35 + 0.65 * clLit), clMask * 0.78);
         }

         // Distant pastel carnival clouds & horizon stadium silhouettes
         float az = atan(dir.z, dir.x);
         float ridge = 0.025 + 0.024 * sin(az * 4.0 + 0.8) + 0.014 * cos(az * 9.0 - 1.0);
         float rMask = smoothstep(ridge + 0.012, ridge - 0.006, dir.y);
         col = mix(col, vec3(0.86, 0.64, 0.92), rMask * 0.42);
         gl_FragColor = vec4(col, 1.0);
       }`
    );
    this.skyLoc = {
      aPos: gl.getAttribLocation(this.skyProg, 'aPos'),
      uFwd: gl.getUniformLocation(this.skyProg, 'uFwd'),
      uRight: gl.getUniformLocation(this.skyProg, 'uRight'),
      uUp: gl.getUniformLocation(this.skyProg, 'uUp'),
      uAspect: gl.getUniformLocation(this.skyProg, 'uAspect'),
      uTanHalfFov: gl.getUniformLocation(this.skyProg, 'uTanHalfFov'),
      uTime: gl.getUniformLocation(this.skyProg, 'uTime'),
      uSunDir: gl.getUniformLocation(this.skyProg, 'uSunDir'),
    };

    // 3. Main PBR-Inspired World Shader (3x3 PCF Soft Shadows + Triplanar HD Tex + Micro-Relief + ACES Filmic + Sun-Scattered Fog)
    this.prog = this._link(
      `attribute vec3 aPos;
       attribute vec3 aNorm;
       attribute vec2 aUV;
       uniform mat4 uVP;
       uniform mat4 uModel;
       uniform mat4 uLightVP;
       varying vec3 vNorm;
       varying vec3 vWorld;
       varying vec2 vUV;
       varying vec4 vLightPos;
       void main() {
         vec4 wp = uModel * vec4(aPos, 1.0);
         vWorld = wp.xyz;
         vNorm = normalize(mat3(uModel) * aNorm);
         vUV = aUV;
         vLightPos = uLightVP * wp;
         gl_Position = uVP * wp;
       }`,
      prec + `
       varying vec3 vNorm;
       varying vec3 vWorld;
       varying vec2 vUV;
       varying vec4 vLightPos;
       uniform vec4 uColor;
       uniform vec3 uCamPos;
       uniform vec3 uSunDir;
       uniform float uGloss;
       uniform sampler2D uTex;
       uniform sampler2D uShadowMap;
       uniform float uTexMix;
       uniform vec2 uTexScale;
       uniform vec2 uUvScroll;
       uniform float uTriplanar;
       uniform float uShadowMode;
       uniform float uTexelSize;
       uniform float uEmissive;

       float unpackDepth(vec4 c) { return c.r + c.g / 255.0; }

       float sampleShadow(vec4 lp, float ndl) {
         if (uShadowMode < 0.5) return 1.0;
         vec3 sc = lp.xyz / lp.w;
         sc = sc * 0.5 + 0.5;
         if (sc.x < 0.004 || sc.x > 0.996 || sc.y < 0.004 || sc.y > 0.996 || sc.z > 0.999) return 1.0;
         float bias = max(0.0020 * (1.0 - ndl), 0.00065);
         float cur = sc.z - bias;
         if (uShadowMode < 1.5) {
           return cur <= unpackDepth(texture2D(uShadowMap, sc.xy)) ? 1.0 : 0.0;
         }
         // Smooth 3x3 PCF soft shadow filtering (same Ultra HD quality as CS:Source!)
         float lit = 0.0;
         float ts = uTexelSize * 1.35;
         for (int ox = -1; ox <= 1; ox++) {
           for (int oy = -1; oy <= 1; oy++) {
             float d = unpackDepth(texture2D(uShadowMap, sc.xy + vec2(float(ox), float(oy)) * ts));
             lit += (cur <= d) ? 1.0 : 0.0;
           }
         }
         return lit / 9.0;
       }

       vec3 acesFilm(vec3 x) {
         return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
       }

       void main() {
         vec3 N = normalize(vNorm);
         vec3 V = normalize(uCamPos - vWorld);
         vec2 uv = vUV * uTexScale + uUvScroll;
         if (uTriplanar > 0.5) {
           vec3 an = abs(N);
           if (an.y >= an.x && an.y >= an.z) uv = vWorld.xz * uTexScale + uUvScroll;
           else if (an.x >= an.z) uv = vWorld.zy * uTexScale + uUvScroll;
           else uv = vWorld.xy * uTexScale + uUvScroll;
         }

         vec3 baseCol = uColor.rgb;
         if (uTexMix > 0.01) {
           vec3 tx = texture2D(uTex, uv).rgb;
           baseCol = mix(baseCol, baseCol * tx * 1.15 + tx * 0.12, uTexMix);
         }

         // Subtle world-space micro-relief detail (matches CS:Source surface richness)
         float micro = sin(vWorld.x * 11.0 + vWorld.z * 9.0) * sin(vWorld.y * 13.0 - vWorld.x * 6.0);
         baseCol *= (1.0 + micro * 0.018);

         float ndl = max(dot(N, uSunDir), 0.0);
         float sh = (ndl > 0.01) ? sampleShadow(vLightPos, ndl) : 0.0;

         // Crisp sunlit stadium lighting + colorful bounce shadows (never muddy!)
         vec3 sunLit = vec3(1.06, 0.99, 0.90) * (ndl * 0.96 * (0.28 + 0.72 * sh));
         vec3 skyAmb = mix(vec3(0.42, 0.34, 0.62), vec3(0.62, 0.78, 0.98), N.y * 0.5 + 0.5) * 0.56;
         float backFill = max(dot(N, normalize(vec3(-uSunDir.x, 0.42, -uSunDir.z))), 0.0) * 0.22;
         vec3 fillLit = vec3(0.95, 0.64, 0.92) * backFill;

         // Glossy vinyl-toy PBR specular + Fresnel rim sheen
         vec3 H = normalize(uSunDir + V);
         float shininess = mix(24.0, 64.0, clamp(uGloss, 0.0, 1.0));
         float spec = pow(max(dot(N, H), 0.0), shininess) * uGloss * (0.30 + 0.70 * sh) * (0.35 + 0.65 * ndl);
         float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * (0.12 + uGloss * 0.18);

         vec3 col = baseCol * (sunLit + skyAmb + fillLit)
                  + vec3(1.0, 0.96, 0.88) * spec
                  + vec3(1.0, 0.86, 0.98) * rim
                  + baseCol * uEmissive;

         // ACES Filmic Tone Mapping + vibrant arcade punch
         col = acesFilm(col * 1.06);

         // Sun-scattered atmospheric aerial perspective fog (same technique as CS:Source)
         vec3 camToFrag = vWorld - uCamPos;
         float dist = length(camToFrag);
         float sunScatter = pow(max(dot(camToFrag / max(dist, 0.001), uSunDir), 0.0), 5.0);
         vec3 fogCol = mix(vec3(0.68, 0.86, 0.99), vec3(1.0, 0.88, 0.80), sunScatter * 0.52);
         float fogF = clamp(1.0 - exp(-dist * dist * 0.000022), 0.0, 0.56);
         col = mix(col, fogCol, fogF);
         gl_FragColor = vec4(col, uColor.a);
       }`
    );
    this.loc = {
      aPos: gl.getAttribLocation(this.prog, 'aPos'),
      aNorm: gl.getAttribLocation(this.prog, 'aNorm'),
      aUV: gl.getAttribLocation(this.prog, 'aUV'),
      uVP: gl.getUniformLocation(this.prog, 'uVP'),
      uModel: gl.getUniformLocation(this.prog, 'uModel'),
      uLightVP: gl.getUniformLocation(this.prog, 'uLightVP'),
      uColor: gl.getUniformLocation(this.prog, 'uColor'),
      uCamPos: gl.getUniformLocation(this.prog, 'uCamPos'),
      uSunDir: gl.getUniformLocation(this.prog, 'uSunDir'),
      uGloss: gl.getUniformLocation(this.prog, 'uGloss'),
      uTex: gl.getUniformLocation(this.prog, 'uTex'),
      uShadowMap: gl.getUniformLocation(this.prog, 'uShadowMap'),
      uTexMix: gl.getUniformLocation(this.prog, 'uTexMix'),
      uTexScale: gl.getUniformLocation(this.prog, 'uTexScale'),
      uUvScroll: gl.getUniformLocation(this.prog, 'uUvScroll'),
      uTriplanar: gl.getUniformLocation(this.prog, 'uTriplanar'),
      uShadowMode: gl.getUniformLocation(this.prog, 'uShadowMode'),
      uTexelSize: gl.getUniformLocation(this.prog, 'uTexelSize'),
      uEmissive: gl.getUniformLocation(this.prog, 'uEmissive'),
    };

    // 4. Post-Processing Shaders (Bloom Bright-Extract + Separable Gaussian Blur + Final FXAA/Bloom Composite)
    const vsPP = `attribute vec2 aPos; varying vec2 vUV; void main() { vUV = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
    this.ppBright = this._link(vsPP, prec + `
      varying vec2 vUV; uniform sampler2D uTex; uniform float uThresh;
      void main() {
        vec3 c = texture2D(uTex, vUV).rgb;
        float lum = dot(c, vec3(0.299, 0.587, 0.114));
        float w = smoothstep(uThresh, uThresh + 0.28, lum);
        gl_FragColor = vec4(c * w, 1.0);
      }`);
    this.ppBlur = this._link(vsPP, prec + `
      varying vec2 vUV; uniform sampler2D uTex; uniform vec2 uDir;
      void main() {
        vec3 s = texture2D(uTex, vUV).rgb * 0.227027;
        s += (texture2D(uTex, vUV + uDir * 1.3846).rgb + texture2D(uTex, vUV - uDir * 1.3846).rgb) * 0.316216;
        s += (texture2D(uTex, vUV + uDir * 3.2308).rgb + texture2D(uTex, vUV - uDir * 3.2308).rgb) * 0.070270;
        gl_FragColor = vec4(s, 1.0);
      }`);
    this.ppFinal = this._link(vsPP, prec + `
      varying vec2 vUV; uniform sampler2D uScene; uniform sampler2D uBloom;
      uniform vec2 uTexel; uniform float uBloomStr; uniform float uFxaa;
      void main() {
        vec3 col = texture2D(uScene, vUV).rgb;
        if (uFxaa > 0.5) {
          vec3 luma = vec3(0.299, 0.587, 0.114);
          float lM = dot(col, luma);
          float lNW = dot(texture2D(uScene, vUV + vec2(-1.0, -1.0) * uTexel).rgb, luma);
          float lNE = dot(texture2D(uScene, vUV + vec2( 1.0, -1.0) * uTexel).rgb, luma);
          float lSW = dot(texture2D(uScene, vUV + vec2(-1.0,  1.0) * uTexel).rgb, luma);
          float lSE = dot(texture2D(uScene, vUV + vec2( 1.0,  1.0) * uTexel).rgb, luma);
          float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
          float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
          if (lMax - lMin > 0.06) {
            vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
            float dirR = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
            dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + dirR), vec2(-6.0), vec2(6.0)) * uTexel;
            vec3 a = 0.5 * (texture2D(uScene, vUV + dir * -0.1667).rgb + texture2D(uScene, vUV + dir * 0.1667).rgb);
            vec3 b = a * 0.5 + 0.25 * (texture2D(uScene, vUV + dir * -0.5).rgb + texture2D(uScene, vUV + dir * 0.5).rgb);
            float lb = dot(b, luma);
            col = (lb < lMin || lb > lMax) ? a : b;
          }
        }
        vec3 bl = texture2D(uBloom, vUV).rgb * uBloomStr;
        col = 1.0 - (1.0 - col) * (1.0 - clamp(bl, 0.0, 0.85));
        // Subtle vibrant contrast & gentle stadium vignette
        vec2 dv = vUV - 0.5;
        col *= (1.0 - dot(dv, dv) * 0.14);
        gl_FragColor = vec4(col, 1.0);
      }`);
  }

  _initShadowMap() {
    const gl = this.gl;
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 1024;
    this.shadowSize = Math.min(2048, maxTex);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.shadowSize, this.shadowSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shadowTex = tex;
    const rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.shadowSize, this.shadowSize);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    this.shadowReady = (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.shadowFBO = fbo;
  }

  _makeFBO(w, h, withDepth = false) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let rb = null;
    if (withDepth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    const ok = (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, rb, w, h, ok };
  }

  _initPostFX() {
    this.post = { ready: false, w: 0, h: 0, scene: null, bloomA: null, bloomB: null, msFBO: null, msCol: null, msDep: null, msaa: false };
  }

  _resizePost(w, h) {
    const gl = this.gl, P = this.post;
    if (!P || (P.w === w && P.h === h && P.ready)) return;
    for (const k of ['scene', 'bloomA', 'bloomB']) {
      if (P[k]) { gl.deleteFramebuffer(P[k].fbo); gl.deleteTexture(P[k].tex); if (P[k].rb) gl.deleteRenderbuffer(P[k].rb); P[k] = null; }
    }
    if (P.msFBO) { gl.deleteFramebuffer(P.msFBO); gl.deleteRenderbuffer(P.msCol); gl.deleteRenderbuffer(P.msDep); P.msFBO = null; P.msaa = false; }
    P.w = w; P.h = h;
    const qw = Math.max(4, w >> 2), qh = Math.max(4, h >> 2);
    P.scene  = this._makeFBO(w, h, true);
    P.bloomA = this._makeFBO(qw, qh, false);
    P.bloomB = this._makeFBO(qw, qh, false);
    if (this.isWebGL2 && P.scene.ok && fgStats.gfx === 'ultra') {
      try {
        const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);
        if (samples >= 2) {
          P.msFBO = gl.createFramebuffer();
          P.msCol = gl.createRenderbuffer();
          P.msDep = gl.createRenderbuffer();
          gl.bindFramebuffer(gl.FRAMEBUFFER, P.msFBO);
          gl.bindRenderbuffer(gl.RENDERBUFFER, P.msCol);
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, P.msCol);
          gl.bindRenderbuffer(gl.RENDERBUFFER, P.msDep);
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT16, w, h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, P.msDep);
          if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) P.msaa = true;
          else { gl.deleteFramebuffer(P.msFBO); P.msFBO = null; }
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
      } catch (_) { P.msaa = false; }
    }
    P.ready = !!(P.scene.ok && P.bloomA.ok && P.bloomB.ok);
  }

  _upload(verts) {
    const gl = this.gl;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    return { buf, count: verts.length / 8 };
  }
  _makeQuad() {
    const gl = this.gl, buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    return buf;
  }

  _makeTex(drawFn) {
    const gl = this.gl;
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    if (ctx) drawFn(ctx, 512);
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (gl.generateMipmap) gl.generateMipmap(gl.TEXTURE_2D);
    if (this.anisoExt && this.maxAniso > 0) {
      gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, this.maxAniso);
    }
    return t;
  }

  // STUDIO-GRADE 512x512 PROCEDURAL TEXTURES (Micro-grain, Bevel AO, Stitching, Rivets, Metallic Sheen!)
  _buildTextures() {
    const addGrain = (ctx, S, amt = 10) => {
      for (let i = 0; i < 680; i++) {
        const x = (i * 197) % S, y = (i * 313) % S, w = 2 + (i % 5);
        ctx.fillStyle = (i % 2 === 0) ? `rgba(255,255,255,${amt / 255})` : `rgba(18,22,42,${amt / 255})`;
        ctx.fillRect(x, y, w, w);
      }
    };

    // 1. Cushioned Modular Stadium Foam/Plastic Tiles
    this.tex.track = this._makeTex((ctx, S) => {
      ctx.fillStyle = '#c8d6ea'; ctx.fillRect(0, 0, S, S);
      const n = 4, st = S / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const alt = (x + y) % 2 === 0;
        const px = x * st, py = y * st;
        const g = ctx.createLinearGradient(px, py, px + st, py + st);
        g.addColorStop(0, alt ? '#ffffff' : '#edf4ff');
        g.addColorStop(0.5, alt ? '#ebf2fc' : '#d8e5f7');
        g.addColorStop(1, alt ? '#ccd9ee' : '#b8cae4');
        ctx.fillStyle = g;
        ctx.fillRect(px + 5, py + 5, st - 10, st - 10);
        // Glossy top-left bevel & dark bottom-right AO seam
        ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(px + 7, py + st - 7); ctx.lineTo(px + 7, py + 7); ctx.lineTo(px + st - 7, py + 7); ctx.stroke();
        ctx.strokeStyle = 'rgba(24,38,76,0.30)'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(px + st - 6, py + 6); ctx.lineTo(px + st - 6, py + st - 6); ctx.lineTo(px + 6, py + st - 6); ctx.stroke();
        // Corner recessed bolts & soft center cushion highlight
        for (const [bx, by] of [[18,18],[st-18,18],[18,st-18],[st-18,st-18]]) {
          ctx.fillStyle = 'rgba(30,45,80,0.22)'; ctx.beginPath(); ctx.arc(px + bx, py + by, 4.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(px + bx - 1, py + by - 1, 2.2, 0, Math.PI * 2); ctx.fill();
        }
        const rg = ctx.createRadialGradient(px + st*0.45, py + st*0.42, 4, px + st*0.5, py + st*0.5, st*0.36);
        rg.addColorStop(0, 'rgba(255,255,255,0.45)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = rg; ctx.fillRect(px + 8, py + 8, st - 16, st - 16);
      }
      addGrain(ctx, S, 8);
    });

    // 2. Heavy Rubber Conveyor Belt with Glowing Neon Chevrons & Metallic Side Rollers
    this.tex.conveyor = this._makeTex((ctx, S) => {
      ctx.fillStyle = '#1e2030'; ctx.fillRect(0, 0, S, S);
      for (let y = 0; y < S; y += 24) {
        const g = ctx.createLinearGradient(0, y, 0, y + 24);
        g.addColorStop(0, '#343852'); g.addColorStop(0.5, '#25283d'); g.addColorStop(1, '#171928');
        ctx.fillStyle = g; ctx.fillRect(0, y, S, 22);
      }
      // Glowing outer chevron aura
      ctx.strokeStyle = 'rgba(255, 232, 60, 0.35)'; ctx.lineWidth = 48; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let cy = 64; cy < S + 128; cy += 128) {
        ctx.beginPath(); ctx.moveTo(62, cy + 42); ctx.lineTo(S / 2, cy - 36); ctx.lineTo(S - 62, cy + 42); ctx.stroke();
      }
      ctx.strokeStyle = '#ffef4a'; ctx.lineWidth = 26;
      for (let cy = 64; cy < S + 128; cy += 128) {
        ctx.beginPath(); ctx.moveTo(62, cy + 42); ctx.lineTo(S / 2, cy - 36); ctx.lineTo(S - 62, cy + 42); ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 9;
      for (let cy = 64; cy < S + 128; cy += 128) {
        ctx.beginPath(); ctx.moveTo(62, cy + 42); ctx.lineTo(S / 2, cy - 36); ctx.lineTo(S - 62, cy + 42); ctx.stroke();
      }
      addGrain(ctx, S, 10);
    });

    // 3. Painted Foam/Metal Hazard Stripes with Bevel Trim & Rivets
    this.tex.hazard = this._makeTex((ctx, S) => {
      ctx.fillStyle = '#f8faff'; ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = '#201836';
      for (let i = -S; i < S * 2; i += 96) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 48, 0); ctx.lineTo(i + 48 + S, S); ctx.lineTo(i + S, S); ctx.closePath(); ctx.fill();
      }
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, 'rgba(255,255,255,0.34)'); g.addColorStop(0.45, 'rgba(255,255,255,0.04)'); g.addColorStop(1, 'rgba(0,0,0,0.26)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(0, 0, S, 12);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, S - 12, S, 12);
      addGrain(ctx, S, 11);
    });

    // 4. Stadium Racing Finish Checkerboard with Gold Trim
    this.tex.checker = this._makeTex((ctx, S) => {
      const n = 8, st = S / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const w = (x + y) % 2 === 0;
        ctx.fillStyle = w ? '#fbfcff' : '#181924';
        ctx.fillRect(x * st, y * st, st, st);
        ctx.strokeStyle = w ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.10)';
        ctx.lineWidth = 2; ctx.strokeRect(x * st + 1, y * st + 1, st - 2, st - 2);
      }
      ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, S - 10, S - 10);
      addGrain(ctx, S, 8);
    });

    // 5. Sci-Fi Translucent Honeycomb Hex Tile
    this.tex.hex = this._makeTex((ctx, S) => {
      const g = ctx.createRadialGradient(S/2, S/2, 16, S/2, S/2, S*0.54);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#dce8ff'); g.addColorStop(0.88, '#8fa6da'); g.addColorStop(1, '#586ca8');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 20;
      ctx.beginPath(); ctx.arc(S/2, S/2, S * 0.38, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(S/2, S/2, S * 0.25, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(20,28,70,0.22)'; ctx.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(S/2 + Math.cos(a)*64, S/2 + Math.sin(a)*64);
        ctx.lineTo(S/2 + Math.cos(a)*195, S/2 + Math.sin(a)*195); ctx.stroke();
      }
      addGrain(ctx, S, 7);
    });

    // 6. Cracked Warning Magma-Glow Hex Tile
    this.tex.hexCrack = this._makeTex((ctx, S) => {
      const g = ctx.createRadialGradient(S/2, S/2, 10, S/2, S/2, S*0.52);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#ffdde6'); g.addColorStop(1, '#ff7a9c');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = '#ff1c4c'; ctx.lineWidth = 16; ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(S/2, S/2);
        ctx.lineTo(S/2 + Math.cos(a + 0.18) * 105, S/2 + Math.sin(a + 0.18) * 105);
        ctx.lineTo(S/2 + Math.cos(a - 0.12) * 238, S/2 + Math.sin(a - 0.12) * 238);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 22; ctx.strokeRect(11, 11, S - 22, S - 22);
    });

    // 7. Glossy Multi-Layered Neon Pink Slime
    this.tex.slime = this._makeTex((ctx, S) => {
      const bg = ctx.createLinearGradient(0, 0, S, S);
      bg.addColorStop(0, '#ff4ea8'); bg.addColorStop(0.5, '#e2358c'); bg.addColorStop(1, '#ff5cb2');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
      for (let y = 24; y < S; y += 52) {
        ctx.strokeStyle = 'rgba(255,215,242,0.34)'; ctx.lineWidth = 10;
        ctx.beginPath();
        for (let x = 0; x <= S; x += 24) ctx.lineTo(x, y + Math.sin((x / S) * Math.PI * 4 + y) * 14);
        ctx.stroke();
      }
      for (let i = 0; i < 54; i++) {
        const bx = ((i * 137) % S), by = ((i * 223) % S), r = 14 + (i % 6) * 9;
        const g = ctx.createRadialGradient(bx - r * 0.32, by - r * 0.32, 2, bx, by, r);
        g.addColorStop(0, 'rgba(255,248,255,0.92)'); g.addColorStop(0.45, 'rgba(255,140,210,0.58)'); g.addColorStop(1, 'rgba(180,20,105,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
      }
    });

    // 8. Glossy Stitched Carnival Bumper Vinyl
    this.tex.bumper = this._makeTex((ctx, S) => {
      ctx.fillStyle = '#fff5dc'; ctx.fillRect(0, 0, S, S);
      for (let y = 42; y < S; y += 84) for (let x = 42; x < S; x += 84) {
        const pink = ((x + y) % 168 === 84);
        ctx.fillStyle = 'rgba(20,14,42,0.18)'; ctx.beginPath(); ctx.arc(x + 3, y + 4, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = pink ? '#ff3f9c' : '#26c6ff'; ctx.beginPath(); ctx.arc(x, y, 23, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x - 7, y - 7, 7, 0, Math.PI * 2); ctx.fill();
      }
      addGrain(ctx, S, 7);
    });

    // 9. Sculpted Royal Castle Stone Pavers + Golden Filigree
    this.tex.mountain = this._makeTex((ctx, S) => {
      ctx.fillStyle = '#aea2cf'; ctx.fillRect(0, 0, S, S);
      const rows = 8, rh = S / rows;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * 64;
        for (let c = -1; c < 5; c++) {
          const px = c * 128 + off, py = r * rh;
          const g = ctx.createLinearGradient(px, py, px, py + rh);
          g.addColorStop(0, (c + r) % 2 === 0 ? '#f6f1ff' : '#e2d9f8');
          g.addColorStop(1, (c + r) % 2 === 0 ? '#d8ccf2' : '#c4b6e4');
          ctx.fillStyle = g; ctx.fillRect(px + 4, py + 4, 120, rh - 8);
          ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3;
          ctx.strokeRect(px + 6, py + 6, 116, rh - 12);
          ctx.strokeStyle = 'rgba(42,28,82,0.22)'; ctx.lineWidth = 2;
          ctx.strokeRect(px + 3, py + 3, 122, rh - 6);
        }
      }
      ctx.fillStyle = 'rgba(255, 212, 74, 0.55)'; ctx.fillRect(0, 0, 16, S); ctx.fillRect(S - 16, 0, 16, S);
      addGrain(ctx, S, 10);
    });

    // 10. Detailed Painted Wood Carnival Door (Door Dash)
    this.tex.door = this._makeTex((ctx, S) => {
      const g = ctx.createLinearGradient(0, 0, S, S);
      g.addColorStop(0, '#fff2fa'); g.addColorStop(1, '#f4c8e4');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      // Subtle vertical painted wood planks
      ctx.strokeStyle = 'rgba(130,50,96,0.16)'; ctx.lineWidth = 4;
      for (let x = 64; x < S; x += 64) { ctx.beginPath(); ctx.moveTo(x, 36); ctx.lineTo(x, S - 36); ctx.stroke(); }
      ctx.strokeStyle = '#ff3f9e'; ctx.lineWidth = 36; ctx.strokeRect(18, 18, S - 36, S - 36);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; ctx.strokeRect(42, 42, S - 84, S - 84);
      // Shield + 3D shaded star emblem
      ctx.fillStyle = 'rgba(24,14,48,0.22)'; ctx.beginPath(); ctx.arc(S/2 + 6, S/2 + 8, 124, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd838';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 === 0 ? 122 : 55;
        if (i === 0) ctx.moveTo(S/2 + Math.cos(a)*rr, S/2 + Math.sin(a)*rr);
        else ctx.lineTo(S/2 + Math.cos(a)*rr, S/2 + Math.sin(a)*rr);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ff6a22'; ctx.lineWidth = 10; ctx.stroke();
      addGrain(ctx, S, 9);
    });

    // 11. Spring-Coil Neon Trampoline Bounce Pad
    this.tex.bounce = this._makeTex((ctx, S) => {
      const g = ctx.createRadialGradient(S/2, S/2, 10, S/2, S/2, S*0.5);
      g.addColorStop(0, '#ffff82'); g.addColorStop(0.45, '#3ef7a8'); g.addColorStop(0.85, '#10a67c'); g.addColorStop(1, '#085c48');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      for (const rad of [60, 124, 188, 232]) {
        ctx.strokeStyle = rad === 232 ? '#ffe44a' : '#ffffff'; ctx.lineWidth = rad === 232 ? 18 : 12;
        ctx.beginPath(); ctx.arc(S/2, S/2, rad, 0, Math.PI * 2); ctx.stroke();
      }
    });

    // 12. Carbon Plasma Turbo Boost Strip
    this.tex.boost = this._makeTex((ctx, S) => {
      ctx.fillStyle = '#0c2244'; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(46, 242, 255, 0.35)'; ctx.lineWidth = 54; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let cy = 70; cy < S + 140; cy += 130) {
        ctx.beginPath(); ctx.moveTo(74, cy + 48); ctx.lineTo(S / 2, cy - 42); ctx.lineTo(S - 74, cy + 48); ctx.stroke();
      }
      ctx.strokeStyle = '#38f4ff'; ctx.lineWidth = 28;
      for (let cy = 70; cy < S + 140; cy += 130) {
        ctx.beginPath(); ctx.moveTo(74, cy + 48); ctx.lineTo(S / 2, cy - 42); ctx.lineTo(S - 74, cy + 48); ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 10;
      for (let cy = 70; cy < S + 140; cy += 130) {
        ctx.beginPath(); ctx.moveTo(74, cy + 48); ctx.lineTo(S / 2, cy - 42); ctx.lineTo(S - 74, cy + 48); ctx.stroke();
      }
    });
  }

  _makeCube() {
    const v = [];
    const q = (a,b,c,d,nx,ny,nz) => {
      const u = [[0,0],[1,0],[1,1],[0,1]];
      const pts = [[a,u[0]],[b,u[1]],[c,u[2]],[a,u[0]],[c,u[2]],[d,u[3]]];
      for (const [p, uv] of pts) v.push(p[0],p[1],p[2],nx,ny,nz,uv[0],uv[1]);
    };
    const s = 0.5;
    q([-s,-s,s],[s,-s,s],[s,s,s],[-s,s,s], 0,0,1);
    q([s,-s,-s],[-s,-s,-s],[-s,s,-s],[s,s,-s], 0,0,-1);
    q([-s,s,s],[s,s,s],[s,s,-s],[-s,s,-s], 0,1,0);
    q([-s,-s,-s],[s,-s,-s],[s,-s,s],[-s,-s,s], 0,-1,0);
    q([s,-s,s],[s,-s,-s],[s,s,-s],[s,s,s], 1,0,0);
    q([-s,-s,-s],[-s,-s,s],[-s,s,s],[-s,s,-s], -1,0,0);
    return this._upload(v);
  }
  _makeSphere(segU, segV) {
    const v = [];
    const pt = (u, w) => {
      const th = u * Math.PI * 2, ph = w * Math.PI;
      const x = Math.sin(ph) * Math.cos(th), y = Math.cos(ph), z = Math.sin(ph) * Math.sin(th);
      return [x * 0.5, y * 0.5, z * 0.5, x, y, z, u, w];
    };
    for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
      const a = pt(i/segU, j/segV), b = pt((i+1)/segU, j/segV);
      const c = pt((i+1)/segU, (j+1)/segV), d = pt(i/segU, (j+1)/segV);
      for (const p of [a,b,c,a,c,d]) v.push(...p);
    }
    return this._upload(v);
  }
  _makeCyl(seg) {
    const v = [];
    for (let i = 0; i < seg; i++) {
      const u0 = i / seg, u1 = (i + 1) / seg;
      const a0 = u0 * Math.PI * 2, a1 = u1 * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const r = 0.5;
      v.push(c0*r,-0.5,s0*r,c0,0,s0,u0,0, c1*r,-0.5,s1*r,c1,0,s1,u1,0, c1*r,0.5,s1*r,c1,0,s1,u1,1);
      v.push(c0*r,-0.5,s0*r,c0,0,s0,u0,0, c1*r,0.5,s1*r,c1,0,s1,u1,1, c0*r,0.5,s0*r,c0,0,s0,u0,1);
      v.push(0,0.5,0,0,1,0,0.5,0.5, c1*r,0.5,s1*r,0,1,0,0.5+c1*0.5,0.5+s1*0.5, c0*r,0.5,s0*r,0,1,0,0.5+c0*0.5,0.5+s0*0.5);
      v.push(0,-0.5,0,0,-1,0,0.5,0.5, c0*r,-0.5,s0*r,0,-1,0,0.5+c0*0.5,0.5+s0*0.5, c1*r,-0.5,s1*r,0,-1,0,0.5+c1*0.5,0.5+s1*0.5);
    }
    return this._upload(v);
  }

  _disableAttribs() {
    const gl = this.gl;
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
  }

  // --- SHADOW PASS (Real-Time 2048x2048 Directional Sun Shadow Map following the player!) ---
  beginShadow(cx, cy, cz) {
    const gl = this.gl;
    if (!gl || !this.shadowReady || fgStats.gfx === 'perf') return false;
    this.shadowPass = true;
    // Unbind shadowTex from TEXTURE1 before attaching/rendering into shadowFBO (prevents GPU feedback loop)
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this._disableAttribs();
    const rad = 44;
    fgMat4Ortho(this.lightProj, -rad, rad, -rad, rad, 2, 160);
    fgMat4LookAt(
      this.lightView,
      cx + this.sunDir[0] * 72, cy + this.sunDir[1] * 72, cz + this.sunDir[2] * 72,
      cx, cy, cz
    );
    fgMat4Mul(this.lightVP, this.lightProj, this.lightView);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.shadowProg);
    return true;
  }
  endShadow() {
    const gl = this.gl;
    if (!gl) return;
    this.shadowPass = false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.BLEND);
  }

  // --- MAIN COLOR PASS (Volumetric Sky Dome + Real-Time Shadowed PBR Scene -> Offscreen HDR/MSAA FBO) ---
  begin(camX, camY, camZ, lookX, lookY, lookZ, fovDeg = 60, simTime = 0) {
    const gl = this.gl;
    if (!gl) return;
    const dprCap = fgStats.gfx === 'perf' ? 1.0 : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const w = Math.max(1, Math.floor((this.canvas.clientWidth || window.innerWidth || 1280) * dpr));
    const h = Math.max(1, Math.floor((this.canvas.clientHeight || window.innerHeight || 720) * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.curW = w; this.curH = h;

    // Ensure no PostFX render target remains bound on TEXTURE0/1 before binding scene FBO
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
    this._disableAttribs();

    const usePost = (fgStats.gfx !== 'perf' && this.postEnabled);
    if (usePost) this._resizePost(w, h);
    const P = this.post;
    this._usingPost = !!(usePost && P && P.ready);
    if (this._usingPost) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, P.msaa ? P.msFBO : P.scene.fbo);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    gl.viewport(0, 0, w, h);
    gl.depthMask(true);
    gl.clearColor(0.40, 0.78, 0.99, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Draw Volumetric Fall Guys Stadium Sky Dome!
    let fx = lookX - camX, fy = lookY - camY, fz = lookZ - camZ;
    const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    let rx = -fz, ry = 0, rz = fx;
    const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; rz /= rl;
    const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.skyProg);
    gl.uniform3f(this.skyLoc.uFwd, fx, fy, fz);
    gl.uniform3f(this.skyLoc.uRight, rx, ry, rz);
    gl.uniform3f(this.skyLoc.uUp, ux, uy, uz);
    gl.uniform1f(this.skyLoc.uAspect, w / Math.max(1, h));
    gl.uniform1f(this.skyLoc.uTanHalfFov, Math.tan(fovDeg * FG_DEG * 0.5));
    gl.uniform1f(this.skyLoc.uTime, simTime);
    gl.uniform3f(this.skyLoc.uSunDir, this.sunDir[0], this.sunDir[1], this.sunDir[2]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    if (this.skyLoc.aPos >= 0) {
      gl.enableVertexAttribArray(this.skyLoc.aPos);
      gl.vertexAttribPointer(this.skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);

    // 2. Setup Main PBR + 3x3 PCF Soft Shadows Shader
    this._disableAttribs();
    gl.useProgram(this.prog);
    fgMat4Persp(this.proj, fovDeg * FG_DEG, w / Math.max(1, h), 0.2, 560);
    fgMat4LookAt(this.view, camX, camY, camZ, lookX, lookY, lookZ);
    fgMat4Mul(this.vp, this.proj, this.view);
    gl.uniformMatrix4fv(this.loc.uVP, false, this.vp);
    gl.uniformMatrix4fv(this.loc.uLightVP, false, this.lightVP);
    gl.uniform3f(this.loc.uCamPos, camX, camY, camZ);
    gl.uniform3f(this.loc.uSunDir, this.sunDir[0], this.sunDir[1], this.sunDir[2]);
    gl.uniform1i(this.loc.uTex, 0);
    gl.uniform1i(this.loc.uShadowMap, 1);
    const shMode = (!this.shadowReady || fgStats.gfx === 'perf') ? 0 : (fgStats.gfx === 'high' ? 1 : 2);
    gl.uniform1f(this.loc.uShadowMode, shMode);
    gl.uniform1f(this.loc.uTexelSize, 1.0 / this.shadowSize);
    gl.activeTexture(gl.TEXTURE0);
    if (this.tex.track) gl.bindTexture(gl.TEXTURE_2D, this.tex.track);
    if (this.shadowReady) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    }
    gl.activeTexture(gl.TEXTURE0);
  }

  // --- POST-PROCESSING PASS (MSAA Resolve + Bloom Glow + FXAA Composite!) ---
  end() {
    const gl = this.gl, P = this.post;
    if (!gl || !this._usingPost || !P || !P.ready) return;
    if (P.msaa && this.isWebGL2) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, P.msFBO);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.scene.fbo);
      gl.blitFramebuffer(0, 0, P.w, P.h, 0, 0, P.w, P.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    this._disableAttribs();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);

    const drawQuad = (prog, target) => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
      gl.viewport(0, 0, target ? target.w : this.curW, target ? target.h : this.curH);
      gl.useProgram(prog);
      const aPos = gl.getAttribLocation(prog, 'aPos');
      if (aPos >= 0) {
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      }
    };

    // 1. Bright extract for Bloom
    drawQuad(this.ppBright, P.bloomA);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, P.scene.tex);
    gl.uniform1i(gl.getUniformLocation(this.ppBright, 'uTex'), 0);
    gl.uniform1f(gl.getUniformLocation(this.ppBright, 'uThresh'), 0.74);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2. Separable Gaussian Blur (Horizontal + Vertical)
    drawQuad(this.ppBlur, P.bloomB);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, P.bloomA.tex);
    gl.uniform1i(gl.getUniformLocation(this.ppBlur, 'uTex'), 0);
    gl.uniform2f(gl.getUniformLocation(this.ppBlur, 'uDir'), 1.35 / P.bloomA.w, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    drawQuad(this.ppBlur, P.bloomA);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, P.bloomB.tex);
    gl.uniform1i(gl.getUniformLocation(this.ppBlur, 'uTex'), 0);
    gl.uniform2f(gl.getUniformLocation(this.ppBlur, 'uDir'), 0, 1.35 / P.bloomA.h);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 3. Final FXAA + Bloom Composite to Canvas!
    drawQuad(this.ppFinal, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, P.scene.tex);
    gl.uniform1i(gl.getUniformLocation(this.ppFinal, 'uScene'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, P.bloomA.tex);
    gl.uniform1i(gl.getUniformLocation(this.ppFinal, 'uBloom'), 1);
    gl.uniform2f(gl.getUniformLocation(this.ppFinal, 'uTexel'), 1.0 / P.w, 1.0 / P.h);
    gl.uniform1f(gl.getUniformLocation(this.ppFinal, 'uBloomStr'), fgStats.gfx === 'ultra' ? 0.34 : 0.22);
    gl.uniform1f(gl.getUniformLocation(this.ppFinal, 'uFxaa'), P.msaa ? 0.0 : 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Cleanly unbind render-target textures so next frame never hits feedback loops
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
  }

  project3D(wx, wy, wz) {
    const m = this.vp;
    const cx = m[0]*wx + m[4]*wy + m[8]*wz + m[12];
    const cy = m[1]*wx + m[5]*wy + m[9]*wz + m[13];
    const cw = m[3]*wx + m[7]*wy + m[11]*wz + m[15];
    if (cw <= 0.2) return null;
    const ndcX = cx / cw, ndcY = cy / cw;
    if (Math.abs(ndcX) > 1.15 || Math.abs(ndcY) > 1.15) return null;
    const w = this.canvas.clientWidth || window.innerWidth || 1280;
    const h = this.canvas.clientHeight || window.innerHeight || 720;
    return { x: (ndcX * 0.5 + 0.5) * w, y: (0.5 - ndcY * 0.5) * h, depth: cw };
  }

  _draw(mesh, x, y, z, rx, ry, rz, sx, sy, sz, col, a = 1, gloss = 0.42, texKey = null, texMix = 0, scaleX = 1, scaleY = 1, scrollX = 0, scrollY = 0, triplanar = 0, emissive = 0) {
    const gl = this.gl;
    if (!gl) return;
    fgMat4Model(this.model, x, y, z, rx, ry, rz, sx, sy, sz);
    if (this.shadowPass) {
      if (a < 0.95) return;
      fgMat4Mul(this.lightMVP, this.lightVP, this.model);
      gl.uniformMatrix4fv(this.shadowLoc.uLightMVP, false, this.lightMVP);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
      if (this.shadowLoc.aPos >= 0) {
        gl.enableVertexAttribArray(this.shadowLoc.aPos);
        gl.vertexAttribPointer(this.shadowLoc.aPos, 3, gl.FLOAT, false, 32, 0);
      }
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      return;
    }
    gl.uniformMatrix4fv(this.loc.uModel, false, this.model);
    gl.uniform4f(this.loc.uColor, col[0], col[1], col[2], a);
    gl.uniform1f(this.loc.uGloss, gloss);
    gl.uniform1f(this.loc.uEmissive, emissive);
    if (texKey && this.tex[texKey]) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[texKey]);
      gl.uniform1f(this.loc.uTexMix, texMix);
    } else {
      gl.uniform1f(this.loc.uTexMix, 0);
    }
    gl.uniform2f(this.loc.uTexScale, scaleX, scaleY);
    gl.uniform2f(this.loc.uUvScroll, scrollX, scrollY);
    gl.uniform1f(this.loc.uTriplanar, triplanar);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
    if (this.loc.aPos >= 0) {
      gl.enableVertexAttribArray(this.loc.aPos);
      gl.vertexAttribPointer(this.loc.aPos, 3, gl.FLOAT, false, 32, 0);
    }
    if (this.loc.aNorm >= 0) {
      gl.enableVertexAttribArray(this.loc.aNorm);
      gl.vertexAttribPointer(this.loc.aNorm, 3, gl.FLOAT, false, 32, 12);
    }
    if (this.loc.aUV >= 0) {
      gl.enableVertexAttribArray(this.loc.aUV);
      gl.vertexAttribPointer(this.loc.aUV, 2, gl.FLOAT, false, 32, 24);
    }
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }
  cube(x,y,z, rx,ry,rz, sx,sy,sz, col, a=1, gloss=0.35, texKey=null, texMix=0.85, scX=0.16, scY=0.16, scrX=0, scrY=0, tri=1, em=0) {
    this._draw(this.cubeBuf, x,y,z, rx,ry,rz, sx,sy,sz, col, a, gloss, texKey, texKey ? texMix : 0, scX, scY, scrX, scrY, tri, em);
  }
  sph(x,y,z, rx,ry,rz, sx,sy,sz, col, a=1, gloss=0.55, texKey=null, texMix=0.75, scX=1, scY=1, em=0) {
    this._draw(this.sphBuf, x,y,z, rx,ry,rz, sx,sy,sz, col, a, gloss, texKey, texKey ? texMix : 0, scX, scY, 0, 0, 0, em);
  }
  cyl(x,y,z, rx,ry,rz, sx,sy,sz, col, a=1, gloss=0.45, texKey=null, texMix=0.8, scX=1, scY=1, em=0) {
    this._draw(this.cylBuf, x,y,z, rx,ry,rz, sx,sy,sz, col, a, gloss, texKey, texKey ? texMix : 0, scX, scY, 0, 0, 0, em);
  }
  hex(x,y,z, rx,ry,rz, sx,sy,sz, col, a=1, gloss=0.65, texKey='hex', texMix=0.9, em=0) {
    this._draw(this.hexBuf, x,y,z, rx,ry,rz, sx,sy,sz, col, a, gloss, texKey, texKey ? texMix : 0, 1, 1, 0, 0, 0, em);
  }
}

/* -------------------- 11 DETAILED 3D BEAN SKINS -------------------- */
const FG_SKINS = {
  pink:      { body:[1.00, 0.30, 0.64], belly:[1.00, 0.72, 0.86], face:[1.00, 0.96, 0.94] },
  kofi:      { body:[0.16, 0.68, 0.28], belly:[0.12, 0.52, 0.22], face:[0.28, 0.17, 0.10], locs:true, bag:[0.90, 0.14, 0.16] },
  cyan:      { body:[0.14, 0.82, 0.98], belly:[0.72, 0.96, 1.00], face:[0.98, 0.98, 1.00] },
  gold:      { body:[0.98, 0.78, 0.16], belly:[1.00, 0.93, 0.56], face:[0.14, 0.14, 0.18] },
  banana:    { body:[1.00, 0.88, 0.16], belly:[1.00, 0.96, 0.62], face:[0.98, 0.94, 0.88] },
  panda:     { body:[0.95, 0.96, 0.98], belly:[0.14, 0.15, 0.18], face:[0.98, 0.98, 0.98], pandaEars:true },
  lava:      { body:[0.98, 0.26, 0.12], belly:[1.00, 0.64, 0.14], face:[0.16, 0.12, 0.12] },
  astronaut: { body:[0.95, 0.97, 1.00], belly:[0.82, 0.86, 0.94], face:[1.00, 0.76, 0.16], jetpack:true },
  ninja:     { body:[0.14, 0.15, 0.24], belly:[0.22, 0.24, 0.36], face:[0.96, 0.84, 0.74], ninja:true },
  knight:    { body:[0.74, 0.79, 0.88], belly:[0.56, 0.62, 0.74], face:[0.12, 0.14, 0.20], knight:true },
  rainbow:   { body:[1.00, 0.35, 0.70], belly:[1.00, 0.96, 0.85], face:[1.00, 0.98, 0.96], rainbow:true },
};
const FG_SKIN_KEYS = Object.keys(FG_SKINS);
const FG_BOT_NAMES = [
  'HaricotPro','JellyKing','FallMaster','Louis_Bean','Patate3D','SuperBean','TurboSlime',
  'BonkBoy','MiniCouronne','ZigZag99','PoulpeRose','HexRunner','YeetusMax','BouncyBob',
  'KofiBean','SauteMouton','GummyBear','PixelJump','SlimeKing','ChocoBean','Tornado77',
  'DiscoBean','NoobMaster','RoyalJelly'
];

/* -------------------- FALL GUYS 3D ROI ABSOLU ENGINE (v19.0) -------------------- */
const FG = {
  gl: null,
  running: false,
  paused: false,
  showMode: 'show',
  roundSeq: ['course', 'doordash', 'jumpclub', 'mountain'],
  roundIdx: 0,
  roundType: 'course',
  phase: 'MENU', // MENU | COUNTDOWN | PLAY | RESULT
  phaseT: 0,
  timer: 90,
  simTime: 0,
  lastNow: 0,
  qualTarget: 12,
  qualCount: 0,
  elimCount: 0,
  camYaw: 0,
  camPitch: 0.34,
  camFov: 59,
  camShake: 0,
  camLookX: 0,
  camLookY: 2,
  camLookZ: 0,
  camInit: false,
  camMouseCd: 0,
  rmbDrag: false,
  lmbGrab: false,
  spaceDown: false,
  keys: {},
  beans: [],
  me: null,
  specIdx: -1,
  platforms: [],
  obstacles: [],
  doors: [],
  pads: [],
  hexTiles: [],
  tipTiles: [],
  boulders: [],
  balls: [],
  paintTiles: [],
  teamScores: { blue: 0, pink: 0 },
  teamScoreRaw: { blue: 0, pink: 0 },
  overtime: false,
  goalResetT: 0,
  goldBallSpawned: false,
  jumpClub: null,
  particles: [],
  confetti: [],
  clouds: [],
  blimps: [],
  decorArches: [],
  crown: null,
  finishZ: -250,
  startZ: 2,
  slimeY: -7.5,
  slimeRise: 0,
  _curDt: 0.016,
  checkpoints: [],
  netRole: 'SOLO',
  peerInputs: new Map(),
  peerTeams: new Map(),
  peerAccs: new Map(),
  peerRoster: [],
  hoops: [],
  seesaws: [],
  podiumActive: false,
  podiumBeans: [],
  netAcc: 0,
  pendingDive: false,
  pendingGrab: false,
  pendingEmote: 0,
  jumpBuf: 0,
  diveBuf: 0,

  getDiffCfg() {
    const d = fgStats.diff || 'normal';
    if (d === 'chill')   return { bot: 0.80, obs: 0.85, slime: 0.36, extraBeam: false, hexCrack: 0.56 };
    if (d === 'pro')     return { bot: 1.12, obs: 1.28, slime: 0.58, extraBeam: true,  hexCrack: 0.44 };
    if (d === 'extreme') return { bot: 1.24, obs: 1.48, slime: 0.72, extraBeam: true,  hexCrack: 0.38 };
    return                      { bot: 0.98, obs: 1.08, slime: 0.48, extraBeam: false, hexCrack: 0.48 };
  },

  isRaceRound(type) {
    return type === 'course' || type === 'whirligig' || type === 'doordash' || type === 'tiptoe' || type === 'slimeclimb' || type === 'seesaw';
  },

  isTeamRound(type) {
    return type === 'fallball' || type === 'tailtag' || type === 'powerpaint' || type === 'hoopdaisy';
  },

  init() {
    if (!this.gl) {
      const c = document.getElementById('fgCanvas');
      this.gl = new FGWebGL(c);
      for (let i = 0; i < 28; i++) {
        this.clouds.push({
          x: (Math.random() - 0.5) * 260, y: 30 + Math.random() * 28, z: 24 - Math.random() * 290,
          s: 4.5 + Math.random() * 6.5, sp: 0.55 + Math.random() * 1.1
        });
      }
      this.blimps = [
        { ang: 0.0, r: 66, y: 38, zc: -95, sp: 0.14, col: [1.0, 0.30, 0.68] },
        { ang: 3.1, r: 72, y: 44, zc: -135, sp: -0.11, col: [0.20, 0.84, 1.0] },
      ];
    }
  },

  getPartyRole() {
    const p = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    return (p && p.role) ? p.role : 'SOLO';
  },

  addFeed(text, cls = '') {
    const box = document.getElementById('fgLiveFeed');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'fg-feed-item' + (cls ? ' ' + cls : '');
    el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { if (el.parentNode) el.remove(); }, 3400);
  },

  spawnParticles(x, y, z, col, count = 10, spd = 7, size = 0.22, life = 0.65) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = (0.35 + Math.random() * 0.75) * spd;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.5, y: y + Math.random() * 0.5, z: z + (Math.random() - 0.5) * 0.5,
        vx: Math.cos(a) * r, vy: (0.4 + Math.random() * 0.9) * spd, vz: Math.sin(a) * r,
        col, s: size * (0.7 + Math.random() * 0.7), rot: Math.random() * 6, life: life * (0.7 + Math.random() * 0.5), maxLife: life
      });
    }
    if (this.particles.length > 220) this.particles.splice(0, this.particles.length - 220);
  },

  enter() {
    this.init();
    this.netRole = this.getPartyRole();
    this.paused = false;
    this.running = false;
    this.phase = 'MENU';
    this.specIdx = -1;
    this.peerInputs.clear();
    document.getElementById('fgRoot').classList.add('open');
    document.getElementById('fgHud').classList.remove('active');
    document.getElementById('fgPauseModal').classList.remove('open');
    document.getElementById('fgResultModal').classList.remove('open');
    document.getElementById('fgMenuModal').classList.add('open');
    const nl = document.getElementById('fgNameLayer'); if (nl) nl.innerHTML = '';
    const lf = document.getElementById('fgLiveFeed'); if (lf) lf.innerHTML = '';
    const sb = document.getElementById('fgSpecBar'); if (sb) sb.classList.remove('open');
    this.buildRound('course', true);
    this.syncMenuUI();
  },

  leave() {
    this.running = false;
    this.paused = false;
    this.keys = {};
    this.peerInputs.clear();
    FGSFX.stopMusic();
    if (document.pointerLockElement === document.getElementById('fgCanvas')) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    const nl = document.getElementById('fgNameLayer'); if (nl) nl.innerHTML = '';
    document.getElementById('fgRoot').classList.remove('open');
  },

  getNick() {
    const inp = document.getElementById('hubNickInput');
    return (inp && inp.value.trim()) || (window.CS_BRIDGE ? window.CS_BRIDGE.getNick() : 'Invité');
  },

  getMySkinKey() {
    if (fgStats.skin === 'random') {
      if (!this._randSkin) this._randSkin = FG_SKIN_KEYS[Math.floor(Math.random() * FG_SKIN_KEYS.length)];
      return this._randSkin;
    }
    return fgStats.skin;
  },

  syncMenuUI() {
    this.netRole = this.getPartyRole();
    const nick = this.getNick();
    const acc = window.CS_BRIDGE ? window.CS_BRIDGE.getActiveAccount() : null;
    const totCrowns = Math.max(fgStats.crowns, acc ? (acc.fgCrowns || 0) : 0);
    const totQuals = Math.max(fgStats.quals, acc ? (acc.fgQuals || 0) : 0);
    const st = document.getElementById('fgMenuStats');
    if (st) st.textContent = `👑 ${totCrowns} Couronne${totCrowns > 1 ? 's' : ''} • 🏅 ${totQuals} Qualifications • Pseudo : ${nick}`;
    document.querySelectorAll('#fgModeGrid .fg-choice-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === this.showMode));
    document.querySelectorAll('#fgSkinRow .fg-skin-pill').forEach(b => b.classList.toggle('active', b.dataset.skin === fgStats.skin));
    document.querySelectorAll('#fgTeamSizeRow .fg-skin-pill').forEach(b => b.classList.toggle('active', b.dataset.tsize === (fgStats.teamSize || '2v2')));
    document.querySelectorAll('#fgTeamPickRow .fg-skin-pill').forEach(b => b.classList.toggle('active', b.dataset.tpick === (fgStats.teamPick || 'auto')));
    document.querySelectorAll('#fgDiffRow .fg-skin-pill').forEach(b => b.classList.toggle('active', b.dataset.diff === fgStats.diff));
    document.querySelectorAll('#fgGfxRow .fg-skin-pill').forEach(b => b.classList.toggle('active', b.dataset.gfx === (fgStats.gfx || 'ultra')));
    document.querySelectorAll('#fgBotsRow .fg-skin-pill').forEach(b => b.classList.toggle('active', (b.dataset.bots === '1') === (fgStats.bots !== false)));
    const mb1 = document.getElementById('fgMenuMusicBtn');
    const mb2 = document.getElementById('fgMusicHudBtn');
    if (mb1) mb1.textContent = fgStats.music ? '🎵 Musique : ON' : '🔇 Musique : OFF';
    if (mb2) mb2.textContent = fgStats.music ? '🎵 ON' : '🔇 OFF';

    const pInfo = document.getElementById('fgMenuPartyInfo');
    const startBtn = document.getElementById('fgStartBtn');
    const party = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    const isTeamSel = (this.showMode === 'teamshow' || this.isTeamRound(this.showMode));
    if (party && party.role === 'HOST') {
      const botLbl = fgStats.bots !== false ? (isTeamSel ? `format ${fgStats.teamSize || '2v2'} + bots` : '+ bots') : '🚫 sans bots — humains uniquement';
      if (pInfo) { pInfo.style.display = 'block'; pInfo.textContent = `🌐 SALON HÔTE #${party.roomCode} • ${party.players.length} humain${party.players.length > 1 ? 's' : ''} prêts (${botLbl}) !`; }
      if (startBtn) { startBtn.disabled = false; startBtn.textContent = `🚀 LANCER AVEC LE GROUPE (${party.players.length} humain${party.players.length > 1 ? 's' : ''}) !`; }
    } else if (party && party.role === 'CLIENT') {
      if (pInfo) { pInfo.style.display = 'block'; pInfo.textContent = `🔗 CONNECTÉ AU SALON #${party.roomCode} — Choisis ton skin, accessoire & équipe, l'Hôte va lancer !`; }
      if (startBtn) { startBtn.disabled = true; startBtn.textContent = `⏳ En attente que l'Hôte lance...`; }
    } else {
      if (pInfo) pInfo.style.display = 'none';
      if (startBtn) { startBtn.disabled = false; startBtn.textContent = isTeamSel ? `⚽ LANCER LE MODE ÉQUIPE (${fgStats.teamSize || '2v2'}) !` : `🚀 C'EST PARTI ! (LANCER LE SHOW)`; }
    }

    // 🛍️ Render Crown Cosmetics Shop (auto-unlocks with earned Crowns!)
    const shopRow = document.getElementById('fgCrownShopRow');
    const shopCrownsLbl = document.getElementById('fgShopCrownsLbl');
    if (shopCrownsLbl) shopCrownsLbl.textContent = `${totCrowns} 👑`;
    if (shopRow) {
      const equippedAcc = fgStats.acc || 'none';
      shopRow.innerHTML = FG_CROWN_SHOP.map(item => {
        const unlocked = totCrowns >= item.cost;
        const active = unlocked && equippedAcc === item.id;
        const costTag = item.cost === 0 ? 'Gratuit' : (unlocked ? '✅' : `🔒 ${item.cost}👑`);
        return `<button type="button" class="fg-shop-pill${active ? ' active' : ''}${unlocked ? '' : ' locked'}" data-acc="${item.id}" ${unlocked ? '' : `title="Débloqué à ${item.cost} Couronne(s) Fall Guys"`}>${item.name} <span style="opacity:.78;font-size:10.5px;">${costTag}</span></button>`;
      }).join('');
      shopRow.querySelectorAll('button').forEach(btn => {
        btn.onclick = () => {
          const item = FG_CROWN_SHOP.find(x => x.id === btn.dataset.acc);
          if (!item) return;
          if (totCrowns < item.cost) {
            if (window.CS_BRIDGE && window.CS_BRIDGE.showToast) window.CS_BRIDGE.showToast(`👑 Gagne ${item.cost} Couronne(s) sur Fall Guys pour débloquer ${item.name} !`, 'err');
            return;
          }
          fgStats.acc = item.id;
          saveFgStats();
          this.sendLobbyTeamPref();
          this.syncMenuUI();
        };
      });
    }

    // 👥 Render Live P2P Free Team Selection Roster Chips
    const rosterEl = document.getElementById('fgTeamRosterLive');
    if (rosterEl) {
      if (party && party.role !== 'SOLO' && party.players && party.players.length > 1) {
        let rows = [];
        if (party.role === 'HOST') {
          rows = party.players.map(pl => ({
            name: pl.name,
            team: pl.isHost ? (fgStats.teamPick || 'auto') : (this.peerTeams.get(pl.cid) || 'auto')
          }));
        } else {
          rows = this.peerRoster.length ? this.peerRoster : party.players.map(pl => ({ name: pl.name, team: 'auto' }));
        }
        const esc = (s) => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        rosterEl.style.display = 'flex';
        rosterEl.innerHTML = rows.map(r => {
          const ico = r.team === 'blue' ? '🔵' : (r.team === 'pink' ? '🩷' : '🎲');
          const cls = r.team === 'blue' ? ' blue' : (r.team === 'pink' ? ' pink' : '');
          return `<span class="fg-team-chip${cls}">${ico} ${esc(r.name)}</span>`;
        }).join('');
      } else {
        rosterEl.style.display = 'none';
      }
    }
  },
  sendLobbyTeamPref() {
    if (!window.CS_BRIDGE) return;
    const role = this.getPartyRole();
    if (role === 'CLIENT') {
      window.CS_BRIDGE.sendToHostEvent({ type: 'FG_EVENT', sub: 'TEAM_PREF', team: fgStats.teamPick || 'auto', acc: fgStats.acc || 'none' });
    } else if (role === 'HOST') {
      this.broadcastTeamRoster();
    }
  },
  broadcastTeamRoster() {
    if (!window.CS_BRIDGE || this.getPartyRole() !== 'HOST') return;
    const party = window.CS_BRIDGE.getPartyState();
    const roster = (party && party.players ? party.players : []).map(pl => ({
      name: pl.name,
      team: pl.isHost ? (fgStats.teamPick || 'auto') : (this.peerTeams.get(pl.cid) || 'auto')
    }));
    this.peerRoster = roster;
    window.CS_BRIDGE.broadcastHubEvent({ type: 'FG_EVENT', sub: 'TEAM_ROSTER', roster });
  },

  showBanner(main, sub = '', dur = 1.6) {
    const b = document.getElementById('fgBanner');
    document.getElementById('fgBannerMain').textContent = main;
    document.getElementById('fgBannerSub').textContent = sub;
    b.classList.add('show');
    clearTimeout(this._bannerTO);
    if (dur > 0) this._bannerTO = setTimeout(() => b.classList.remove('show'), dur * 1000);
  },

  startShow() {
    this.netRole = this.getPartyRole();
    if (this.netRole === 'CLIENT') return;
    FGSFX.init();
    if (this.showMode === 'teamshow') {
      this.roundSeq = ['fallball', 'hoopdaisy', 'tailtag', 'powerpaint'];
    } else if (this.showMode === 'show') {
      const r1List = ['course', 'whirligig', 'seesaw'];
      const r1 = r1List[Math.floor(Math.random() * r1List.length)];
      const r2 = Math.random() < 0.5 ? 'doordash' : 'tiptoe';
      const r4 = Math.random() < 0.5 ? 'jumpclub' : 'hexagone';
      this.roundSeq = [r1, r2, 'slimeclimb', r4, 'mountain'];
    } else {
      this.roundSeq = [this.showMode];
    }
    this.roundIdx = 0;
    fgStats.plays++;
    saveFgStats();
    this.launchRound(this.roundSeq[0]);
  },

  launchRound(type, remoteMeta = null) {
    this.netRole = this.getPartyRole();
    if (remoteMeta && remoteMeta.diff) fgStats.diff = remoteMeta.diff;
    this.roundType = type;
    this.paused = false;
    this.running = true;
    this.podiumActive = false;
    this.podiumBeans = [];
    this.phase = 'COUNTDOWN';
    this.phaseT = 3.2;
    this._lastCd = 4;
    this.confetti = [];
    this.particles = [];
    this.keys = {};
    this.peerInputs.clear();
    this.pendingDive = false;
    this.pendingGrab = false;
    this.pendingEmote = 0;
    this.jumpBuf = 0;
    this.diveBuf = 0;
    this.lmbGrab = false;
    this.spaceDown = false;
    this.specIdx = -1;
    this.camShake = 0;
    this.camFov = 59;
    this.camInit = false;
    this.camMouseCd = 0;
    document.getElementById('fgMenuModal').classList.remove('open');
    document.getElementById('fgPauseModal').classList.remove('open');
    const rm = document.getElementById('fgResultModal');
    if (rm) { rm.classList.remove('open'); rm.classList.remove('podium-mode'); }
    document.getElementById('fgHud').classList.add('active');
    const lf = document.getElementById('fgLiveFeed'); if (lf) lf.innerHTML = '';
    const sb = document.getElementById('fgSpecBar'); if (sb) sb.classList.remove('open');
    this.buildRound(type, false, remoteMeta);
    this.camYaw = (this.me && this.me.team === 'pink' && this.isTeamRound(type)) ? Math.PI : 0;
    this.camPitch = this.isTeamRound(type) ? 0.38 : 0.34;
    FGSFX.startMusic();
    const titles = {
      course:     '🏁 COURSE FOLLE XL (250m)',
      whirligig:  '🌀 TOURBILLON GÉANT XL (245m)',
      seesaw:     '⚖️ SEE SAW XL (BALANÇOIRES)',
      doordash:   '🚪 PORTES FOLLES XL (9 RANGÉES)',
      tiptoe:     '🧠 PONT DE VERRE • TIP TOE XL',
      slimeclimb: '🌊 MONTÉE DE SLIME XL (4 ÉTAGES)',
      jumpclub:   '⚡ SAUT DE LA MORT XL',
      hexagone:   '🔷 HEX-A-GONE XL (5 ÉTAGES)',
      mountain:   '👑 FINALE • MONTAGNE COURONNE XL',
      fallball:   '⚽ FALL BALL — FOOT ÉQUIPES',
      hoopdaisy:  '⭕ HOOP DAISY — ANNEAUX ÉQUIPES',
      tailtag:    '🦊 CHASSE À LA QUEUE — ÉQUIPES',
      powerpaint: '🎨 GUERRE DES DALLES — ÉQUIPES'
    };
    const diffBadge = fgStats.diff === 'extreme' ? ' • 💀 EXTRÊME' : (fgStats.diff === 'pro' ? ' • 🔥 TRYHARD' : '');
    const teamTag = (this.isTeamRound(type) && this.me && this.me.team) ? (this.me.team === 'blue' ? ' • 🔵 BLEU' : ' • 🩷 ROSE') : '';
    document.getElementById('fgRoundTag').textContent = (titles[type] || type) + teamTag + diffBadge;
    const progW = document.getElementById('fgProgWrap');
    if (progW) progW.style.display = (this.isRaceRound(type) || type === 'mountain') ? 'block' : 'none';
    const netPill = document.getElementById('fgNetPill');
    if (netPill) {
      if (this.netRole === 'HOST' || this.netRole === 'CLIENT') {
        const humans = this.beans.filter(b => b.isHuman).length;
        netPill.style.display = 'block';
        netPill.textContent = this.netRole === 'HOST' ? `🌐 HÔTE P2P • ${humans} humain${humans > 1 ? 's' : ''}` : `🌐 MULTI P2P • ${humans} humain${humans > 1 ? 's' : ''}`;
      } else {
        netPill.style.display = 'none';
      }
    }
    if (this.netRole === 'HOST' && window.CS_BRIDGE) {
      const peerBeans = {};
      const beansMeta = this.beans.map(b => {
        if (b.peerCid && b.peerCid !== 'HOST') peerBeans[b.peerCid] = b.id;
        return {
          id: b.id, name: b.name, skin: b.skin, isHuman: b.isHuman, hasCrown: b.hasCrown,
          peerCid: b.peerCid || null, x: b.x, y: b.y, z: b.z, team: b.team || null, hasTail: !!b.hasTail
        };
      });
      const doorReals = this.doors.map(d => d.isReal ? 1 : 0);
      const ttReals = this.tipTiles.map(t => t.isReal ? 1 : 0);
      window.CS_BRIDGE.broadcastHubEvent({
        type: 'FG_EVENT', sub: 'LAUNCH_ROUND',
        roundType: type, roundIdx: this.roundIdx, roundSeq: this.roundSeq,
        diff: fgStats.diff, teamSize: fgStats.teamSize || '2v2',
        peerBeans, beansMeta, doorReals, ttReals
      });
    }
  },

  buildRound(type, isPreview = false, remoteMeta = null) {
    this.platforms = [];
    this.obstacles = [];
    this.doors = [];
    this.pads = [];
    this.hexTiles = [];
    this.tipTiles = [];
    this.boulders = [];
    this.balls = [];
    this.paintTiles = [];
    this.hoops = [];
    this.seesaws = [];
    this.teamScores = { blue: 0, pink: 0 };
    this.teamScoreRaw = { blue: 0, pink: 0 };
    this.overtime = false;
    this.goalResetT = 0;
    this.goldBallSpawned = false;
    this.jumpClub = null;
    this.checkpoints = [];
    this.decorArches = [];
    this.crown = null;
    this.qualCount = 0;
    this.elimCount = 0;
    this.slimeY = -7.5;
    this.slimeRise = 0;
    this.startZ = 2;

    const cfg = this.getDiffCfg();
    const addPlat = (x, y, z, sx, sy, sz, col, extra = {}) => {
      const p = { x, y, z, sx, sy, sz, col, tex: 'track', ...extra };
      if (p.moveAmp) {
        p.baseX = x;
        p.x = x + Math.sin(this.simTime * p.moveSpd * cfg.obs + (p.movePhase || 0)) * p.moveAmp;
        p.dx = 0;
      }
      this.platforms.push(p);
      return p;
    };
    const addFinishArch = (z, y = 0, w = 24) => {
      const hw = w * 0.5 - 1.2;
      addPlat(0, y + 0.04, z, w - 2, 0.10, 3.2, [1.0, 1.0, 1.0], { tex: 'checker', decorOnly: true });
      addPlat(-hw, y + 5.0, z, 2.2, 10.0, 2.2, [1.0, 0.32, 0.64], { tex: 'hazard', isWall: true });
      addPlat( hw, y + 5.0, z, 2.2, 10.0, 2.2, [1.0, 0.32, 0.64], { tex: 'hazard', isWall: true });
      addPlat(0, y + 9.6, z, w + 0.2, 2.0, 2.4, [1.0, 0.88, 0.20], { tex: 'checker', decorOnly: true });
    };

    let count = 24;
    if (type === 'course') {
      // 🏁 COURSE FOLLE XL — 250m, 5 zones, 5 checkpoints, bumpers, tapis inversés, 5 pistons, plateformes mobiles, 3 ponts & 4 Big Yeetus!
      count = 24; this.qualTarget = 12; this.timer = 145; this.finishZ = -250;
      this.checkpoints = [
        { x: 0, y: 1.5, z: 0 },
        { x: 0, y: 1.5, z: -50 },
        { x: 0, y: 1.5, z: -103 },
        { x: 0, y: 1.5, z: -158 },
        { x: 0, y: 1.5, z: -200 }
      ];
      this.decorArches = [-26, -78, -132, -182, -230];
      // Zone 1: Start Deck + Boost + 9 Bumpers + Trampoline gap
      addPlat(0, -1.3, -19, 24, 2.6, 48, [0.34, 0.84, 1.00], { tex: 'track' });
      addPlat(-12.4, 0.6, -19, 0.9, 1.8, 48, [1.0, 0.36, 0.68], { tex: 'hazard', isWall: true });
      addPlat( 12.4, 0.6, -19, 0.9, 1.8, 48, [1.0, 0.36, 0.68], { tex: 'hazard', isWall: true });
      this.pads.push({ kind: 'boost', x: 0, y: 0.06, z: -6, sx: 7.5, sz: 7.5, dirZ: -1 });
      for (const [bx, bz] of [[-6,-14],[0,-14],[6,-14],[-4.5,-22],[4.5,-22],[-7,-30],[0,-30],[7,-30],[0,-35]]) {
        this.obstacles.push({ kind: 'bumper', x: bx, y: 1.25, z: bz, r: 1.45, col: [1.0, 0.88, 0.24] });
      }
      this.pads.push({ kind: 'bounce', x: 0, y: 0.14, z: -39.5, r: 2.3, boostY: 16.5, boostZ: -13.5 });

      // Zone 2: CP1 + Forward Conveyor + Reverse Conveyor + 4 Sweepers
      addPlat(0, -1.3, -50, 20, 2.6, 8, [0.32, 0.94, 0.62], { tex: 'track' });
      addPlat(0, -1.3, -64, 18, 2.6, 20, [0.98, 0.56, 0.82], { convZ: -7.5, tex: 'conveyor' });
      this.obstacles.push({ kind: 'sweeper', x: -4.5, y: 0.78, z: -59, len: 8.2, speed: 2.3, phase: 0, col: [1.0, 0.90, 0.24] });
      this.obstacles.push({ kind: 'sweeper', x:  4.5, y: 0.78, z: -69, len: 8.2, speed: -2.5, phase: 1.5, col: [0.22, 0.95, 0.84] });
      addPlat(0, -1.3, -86, 18, 2.6, 24, [1.00, 0.42, 0.58], { convZ: 5.2, tex: 'conveyor' });
      this.obstacles.push({ kind: 'sweeper', x: -4.5, y: 0.78, z: -81, len: 8.2, speed: -2.4, phase: 0.8, col: [1.0, 0.82, 0.20] });
      this.obstacles.push({ kind: 'sweeper', x:  4.5, y: 0.78, z: -91, len: 8.2, speed: 2.6, phase: 2.2, col: [0.32, 0.94, 1.0] });
      this.pads.push({ kind: 'boost', x: -6.8, y: 0.06, z: -85, sx: 3.2, sz: 7.5, dirZ: -1 });
      this.pads.push({ kind: 'boost', x:  6.8, y: 0.06, z: -85, sx: 3.2, sz: 7.5, dirZ: -1 });

      // Zone 3: CP2 + 5 Fast Pistons Corridor
      addPlat(0, -1.3, -103, 20, 2.6, 8, [0.32, 0.94, 0.62], { tex: 'track' });
      addPlat(0, -1.3, -130, 17, 2.6, 46, [0.58, 0.50, 1.00], { tex: 'track' });
      const pCols = [[1.0, 0.50, 0.20], [1.0, 0.30, 0.60], [1.0, 0.82, 0.20], [0.26, 0.90, 1.0], [1.0, 0.36, 0.72]];
      for (let pi = 0; pi < 5; pi++) {
        this.obstacles.push({
          kind: 'piston', x: 0, y: 1.15, z: -112 - pi * 9,
          sx: 8.0, sy: 2.3, sz: 2.4, amp: 5.4, speed: 2.4 + pi * 0.22, phase: pi * 1.4, col: pCols[pi]
        });
      }

      // Zone 4: CP3 + 3 Horizontal Moving Platforms over the Slime Void!
      addPlat(0, -1.3, -158, 20, 2.6, 8, [0.32, 0.94, 0.62], { tex: 'track' });
      addPlat(0, -1.3, -168, 7.6, 2.6, 7.2, [1.0, 0.80, 0.24], { tex: 'track', moveAmp: 5.5, moveSpd: 1.55, movePhase: 0.0 });
      addPlat(0, -1.3, -179, 7.6, 2.6, 7.2, [0.28, 0.92, 1.0], { tex: 'track', moveAmp: 5.5, moveSpd: 1.75, movePhase: 2.1 });
      addPlat(0, -1.3, -190, 7.6, 2.6, 7.2, [1.0, 0.44, 0.78], { tex: 'track', moveAmp: 5.5, moveSpd: 1.95, movePhase: 4.2 });

      // Zone 5: CP4 + 3 Narrow Bridges + 4 Big Yeetus Hammers + Final Trampolines -> Finish Arena
      addPlat(0, -1.3, -200, 22, 2.6, 10, [0.32, 0.94, 0.62], { tex: 'track' });
      addPlat(-7.4, -1.3, -222, 4.0, 2.6, 34, [1.0, 0.80, 0.24], { tex: 'track' });
      addPlat( 0.0, -1.3, -222, 3.6, 2.6, 34, [0.36, 0.94, 0.98], { tex: 'track' });
      addPlat( 7.4, -1.3, -222, 4.0, 2.6, 34, [1.0, 0.80, 0.24], { tex: 'track' });
      this.pads.push({ kind: 'boost', x: 0, y: 0.06, z: -210, sx: 2.8, sz: 7.0, dirZ: -1 });
      this.obstacles.push({ kind: 'hammer', x: -7.4, y: 1.0, z: -214, len: 4.8, speed: 3.3, phase: 0, col: [1.0, 0.30, 0.64] });
      this.obstacles.push({ kind: 'hammer', x:  7.4, y: 1.0, z: -218, len: 4.8, speed: -3.4, phase: 1.6, col: [0.24, 0.86, 1.0] });
      this.obstacles.push({ kind: 'hammer', x:  0.0, y: 1.0, z: -224, len: 4.6, speed: 3.7, phase: 2.8, col: [1.0, 0.86, 0.20] });
      this.obstacles.push({ kind: 'hammer', x: -7.4, y: 1.0, z: -230, len: 4.8, speed: -3.5, phase: 0.9, col: [1.0, 0.44, 0.20] });
      this.pads.push({ kind: 'bounce', x: -7.4, y: 0.14, z: -237.5, r: 2.0, boostY: 16.5, boostZ: -14.0 });
      this.pads.push({ kind: 'bounce', x:  0.0, y: 0.14, z: -237.5, r: 1.9, boostY: 16.5, boostZ: -14.0 });
      this.pads.push({ kind: 'bounce', x:  7.4, y: 0.14, z: -237.5, r: 2.0, boostY: 16.5, boostZ: -14.0 });

      addPlat(0, -1.3, -252, 26, 2.6, 22, [0.32, 0.86, 1.00], { tex: 'track' });
      addFinishArch(this.finishZ, 0, 24);

    } else if (type === 'whirligig') {
      // 🌀 TOURBILLON GÉANT XL (THE WHIRLIGIG) — 245m, 4-blade giant fans, moving platforms, 3-lane Fast Fan Wall & elevated bridge!
      count = 24; this.qualTarget = 12; this.timer = 145; this.finishZ = -245;
      this.checkpoints = [
        { x: 0, y: 1.5, z: 0 },
        { x: 0, y: 1.5, z: -60 },
        { x: 0, y: 1.5, z: -122 },
        { x: 0, y: 1.5, z: -180 }
      ];
      this.decorArches = [-28, -88, -148, -210];
      // Zone 1: Giant 4-Blade Fan Deck
      addPlat(0, -1.3, -24, 26, 2.6, 58, [0.36, 0.84, 1.00], { tex: 'track' });
      addPlat(-13.4, 0.6, -24, 0.9, 1.8, 58, [1.0, 0.36, 0.68], { tex: 'hazard', isWall: true });
      addPlat( 13.4, 0.6, -24, 0.9, 1.8, 58, [1.0, 0.36, 0.68], { tex: 'hazard', isWall: true });
      this.pads.push({ kind: 'boost', x: 0, y: 0.06, z: -6, sx: 8, sz: 7, dirZ: -1 });
      this.obstacles.push({ kind: 'fan4', x: -5.5, y: 0.78, z: -18, len: 10.6, speed: 1.85, phase: 0, col: [1.0, 0.88, 0.22] });
      this.obstacles.push({ kind: 'fan4', x:  5.5, y: 0.78, z: -32, len: 10.6, speed: -2.05, phase: 0.7, col: [0.24, 0.95, 0.84] });
      this.obstacles.push({ kind: 'fan4', x:  0.0, y: 0.78, z: -45, len: 13.0, speed: 2.15, phase: 1.4, col: [1.0, 0.36, 0.72] });

      // Zone 2: CP1 + Moving Platforms + Reverse Conveyor with 2 Fans
      addPlat(0, -1.3, -60, 22, 2.6, 10, [0.32, 0.94, 0.62], { tex: 'track' });
      addPlat(-2, -1.3, -72, 8.6, 2.6, 8.0, [1.0, 0.78, 0.24], { tex: 'track', moveAmp: 5.2, moveSpd: 1.65, movePhase: 0.0 });
      addPlat( 2, -1.3, -84, 8.6, 2.6, 8.0, [0.34, 0.90, 1.0], { tex: 'track', moveAmp: 5.2, moveSpd: 1.85, movePhase: 3.1 });
      addPlat(0, -1.3, -102, 20, 2.6, 24, [0.98, 0.48, 0.76], { convZ: 4.6, tex: 'conveyor' });
      this.obstacles.push({ kind: 'fan4', x: -4.8, y: 0.78, z: -97, len: 9.0, speed: 2.25, phase: 0.3, col: [1.0, 0.86, 0.22] });
      this.obstacles.push({ kind: 'fan4', x:  4.8, y: 0.78, z: -107, len: 9.0, speed: -2.35, phase: 1.9, col: [0.32, 0.94, 1.0] });

      // Zone 3: CP2 + Iconic 3-Lane Fast Fan Wall (6 Fans!)
      addPlat(0, -1.3, -122, 24, 2.6, 10, [0.32, 0.94, 0.62], { tex: 'track' });
      addPlat(0, -1.3, -148, 26, 2.6, 44, [0.56, 0.48, 1.00], { tex: 'track' });
      addPlat(-4.2, 0.8, -148, 0.8, 2.0, 38, [1.0, 0.84, 0.22], { tex: 'hazard', isWall: true });
      addPlat( 4.2, 0.8, -148, 0.8, 2.0, 38, [1.0, 0.84, 0.22], { tex: 'hazard', isWall: true });
      this.pads.push({ kind: 'boost', x: 0, y: 0.06, z: -147, sx: 4.5, sz: 7.5, dirZ: -1 });
      for (const [fx, fz, sp, col] of [
        [-8.6, -136,  2.4, [1.0, 0.38, 0.72]], [ 0.0, -136,  3.1, [1.0, 0.88, 0.22]], [ 8.6, -136, -2.4, [0.24, 0.95, 0.84]],
        [-8.6, -158, -2.6, [0.24, 0.95, 0.84]], [ 0.0, -158, -3.3, [1.0, 0.30, 0.56]], [ 8.6, -158,  2.6, [1.0, 0.88, 0.22]]
      ]) {
        this.obstacles.push({ kind: 'fan4', x: fx, y: 0.78, z: fz, len: 7.2, speed: sp, phase: Math.abs(fx + fz) * 0.1, col });
      }

      // Zone 4: CP3 + Ramp Up + Elevated Narrow Bridge + Big Yeetus + Giant Finale Fan + Trampoline -> Finish
      addPlat(0, -1.3, -180, 22, 2.6, 10, [0.32, 0.94, 0.62], { tex: 'track' });
      addPlat(0, 0.3, -191.5, 14, 2.6, 13.4, [0.40, 0.86, 1.00], { tex: 'track', isRamp: true, zFront: -185, zBack: -198, yFront: 0, yBack: 3.2 });
      addPlat(0, 1.9, -214, 14, 2.6, 32, [1.0, 0.78, 0.24], { tex: 'track' });
      this.obstacles.push({ kind: 'hammer', x: -4.2, y: 4.1, z: -204, len: 5.2, speed: 3.2, phase: 0, col: [1.0, 0.30, 0.64] });
      this.obstacles.push({ kind: 'fan4',   x:  0.0, y: 4.0, z: -214, len: 12.2, speed: 2.6, phase: 1.1, col: [0.24, 0.92, 1.0] });
      this.obstacles.push({ kind: 'hammer', x:  4.2, y: 4.1, z: -223, len: 5.2, speed: -3.4, phase: 2.0, col: [1.0, 0.84, 0.20] });
      this.pads.push({ kind: 'bounce', x: 0, y: 3.34, z: -228.5, r: 2.4, boostY: 14.5, boostZ: -15.5 });

      addPlat(0, 0.3, -246, 26, 2.6, 22, [0.34, 0.94, 0.66], { tex: 'track' });
      addFinishArch(this.finishZ, 1.6, 24);

    } else if (type === 'doordash') {
      // 🚪 PORTES FOLLES XL (DOOR DASH) — 225m, 9 rows (45 doors!) narrowing to 1 single real door + bumpers + double trampoline launch!
      count = 24; this.qualTarget = 12; this.timer = 130; this.finishZ = -225;
      this.checkpoints = [{ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: -78 }, { x: 0, y: 1.5, z: -150 }];
      this.decorArches = [-30, -90, -150, -205];
      addPlat(0, -1.3, -96, 26, 2.6, 204, [0.40, 0.84, 1.00], { tex: 'track' });
      addPlat(-13.4, 1.2, -96, 1.2, 4.0, 204, [1.0, 0.38, 0.70], { tex: 'hazard', isWall: true });
      addPlat( 13.4, 1.2, -96, 1.2, 4.0, 204, [1.0, 0.38, 0.70], { tex: 'hazard', isWall: true });
      this.pads.push({ kind: 'boost', x: 0, y: 0.06, z: -6, sx: 10, sz: 6, dirZ: -1 });
      this.pads.push({ kind: 'boost', x: 0, y: 0.06, z: -108, sx: 9, sz: 6, dirZ: -1 });

      const rowZs = [-18, -38, -58, -78, -98, -118, -138, -158, -178];
      const doorW = 4.2, doorGap = 0.75;
      let dIdx = 0;
      for (let ri = 0; ri < rowZs.length; ri++) {
        const rz = rowZs[ri];
        const realCount = ri < 3 ? 3 : (ri < 7 ? 2 : 1);
        const pick = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, realCount);
        for (let di = 0; di < 5; di++) {
          const dx = (di - 2) * (doorW + doorGap);
          const isReal = (remoteMeta && Array.isArray(remoteMeta.doorReals))
            ? !!remoteMeta.doorReals[dIdx]
            : pick.includes(di);
          this.doors.push({
            id: dIdx++, x: dx, y: 2.0, z: rz, sx: doorW, sy: 4.0, sz: 0.8,
            isReal, broken: false,
            col: ri >= 7 ? [1.0, 0.82, 0.22] : (ri % 2 === 0 ? [1.0, 0.50, 0.82] : [0.42, 0.90, 1.0])
          });
          if (di < 4) addPlat(dx + (doorW + doorGap) * 0.5, 2.1, rz, 0.78, 4.4, 1.3, [1.0, 0.86, 0.22], { tex: 'hazard', isWall: true });
        }
      }
      // Chaos bumpers between door walls
      for (const [bx, bz] of [[-5,-48],[5,-48],[0,-88],[-6,-128],[6,-128],[0,-168]]) {
        this.obstacles.push({ kind: 'bumper', x: bx, y: 1.25, z: bz, r: 1.4, col: [1.0, 0.88, 0.24] });
      }
      // Double Trampoline Launch Finale!
      for (const bx of [-6.5, 0, 6.5]) this.pads.push({ kind: 'bounce', x: bx, y: 0.14, z: -194, r: 2.4, boostY: 16.5, boostZ: -14.5 });
      addPlat(0, -1.3, -209, 18, 2.6, 10, [1.0, 0.82, 0.24], { tex: 'track' });
      this.pads.push({ kind: 'bounce', x: -4.2, y: 0.14, z: -212, r: 2.2, boostY: 15.5, boostZ: -13.8 });
      this.pads.push({ kind: 'bounce', x:  4.2, y: 0.14, z: -212, r: 2.2, boostY: 15.5, boostZ: -13.8 });

      addPlat(0, -1.3, -228, 24, 2.6, 20, [0.36, 0.94, 0.64], { tex: 'track' });
      addFinishArch(this.finishZ, 0, 24);

    } else if (type === 'tiptoe') {
      // 🧠 PONT DE VERRE / TIP TOE XL — 12 rows × 5 glass tiles (60 tiles!), guaranteed winding hidden path + final Jump-Dive gap!
      count = 20; this.qualTarget = 10; this.timer = 120; this.finishZ = -145;
      this.checkpoints = [{ x: 0, y: 1.5, z: 0 }];
      this.decorArches = [-30, -70, -110, -142];
      addPlat(0, -1.3, -4, 24, 2.6, 16, [0.36, 0.84, 1.00], { tex: 'track' });
      addPlat(-12.4, 0.6, -4, 0.9, 1.8, 16, [1.0, 0.36, 0.68], { tex: 'hazard', isWall: true });
      addPlat( 12.4, 0.6, -4, 0.9, 1.8, 16, [1.0, 0.36, 0.68], { tex: 'hazard', isWall: true });

      const rows = 12, cols = 5;
      const realGrid = Array.from({ length: rows }, () => Array(cols).fill(false));
      if (remoteMeta && Array.isArray(remoteMeta.ttReals) && remoteMeta.ttReals.length === rows * cols) {
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) realGrid[r][c] = !!remoteMeta.ttReals[r * cols + c];
      } else {
        let curC = Math.floor(Math.random() * cols);
        realGrid[0][curC] = true;
        for (let r = 0; r < rows - 1; r++) {
          if (Math.random() < 0.72) {
            const steps = Math.random() < 0.45 ? 2 : 1;
            const dir = curC === 0 ? 1 : (curC === cols - 1 ? -1 : (Math.random() < 0.5 ? -1 : 1));
            for (let s = 0; s < steps; s++) {
              const nc = fgClamp(curC + dir, 0, cols - 1);
              curC = nc;
              realGrid[r][curC] = true;
            }
          }
          realGrid[r + 1][curC] = true;
        }
      }
      const tileW = 4.1, tileGapX = 0.4, rowStep = 9.4;
      let tIdx = 0;
      for (let r = 0; r < rows; r++) {
        const tz = -17.0 - r * rowStep;
        for (let c = 0; c < cols; c++) {
          const tx = (c - 2) * (tileW + tileGapX);
          this.tipTiles.push({
            id: tIdx++, row: r, col: c,
            x: tx, y: -0.28, z: tz, sx: tileW, sy: 0.56, sz: 8.8,
            isReal: realGrid[r][c], state: 'HIDDEN',
            wobblePhase: Math.random() * 6.28,
            colBase: (r + c) % 2 === 0 ? [0.46, 0.86, 1.00] : [1.00, 0.56, 0.84]
          });
        }
      }
      // Final Jump-Dive gap (~6.2m from row 11 back edge -124.8 to finish front edge -131.0!)
      addPlat(0, -1.3, -144, 24, 2.6, 26, [0.34, 0.94, 0.66], { tex: 'track' });
      addFinishArch(this.finishZ, 0, 24);

    } else if (type === 'slimeclimb') {
      // 🌊 MONTÉE DE SLIME XL (SLIME CLIMB) — 215m, 4 ascending tiers (y=0->22.4m), CONTINUOUSLY RISING SLIME, 0 RESPAWN!
      count = 18; this.qualTarget = 8; this.timer = 150; this.finishZ = -215;
      this.slimeY = -5.5;
      this.slimeRise = cfg.slime;
      this.decorArches = [-40, -98, -155, -208];

      // Floor 1 (y = 0 -> 5.5m): Start + Bumpers + Ramp 1 + Sweepers
      addPlat(0, -1.3, -10, 22, 2.6, 28, [0.34, 0.84, 1.00], { tex: 'track' });
      this.pads.push({ kind: 'boost', x: 0, y: 0.06, z: -6, sx: 6.5, sz: 6.5, dirZ: -1 });
      for (const [bx, bz] of [[-5,-14],[5,-14],[-3,-20],[3,-20]]) {
        this.obstacles.push({ kind: 'bumper', x: bx, y: 1.25, z: bz, r: 1.35, col: [1.0, 0.88, 0.24] });
      }
      addPlat(0, 1.45, -35, 16, 2.6, 22.8, [1.00, 0.54, 0.82], { tex: 'mountain', isRamp: true, zFront: -24, zBack: -46, yFront: 0, yBack: 5.5 });
      this.obstacles.push({ kind: 'sweeper', x: -3.6, y: 2.3, z: -31, len: 7.4, speed: 2.2, phase: 0, col: [1.0, 0.90, 0.22] });
      this.obstacles.push({ kind: 'sweeper', x:  3.6, y: 4.5, z: -40, len: 7.4, speed: -2.4, phase: 1.5, col: [0.24, 0.95, 0.84] });
      addPlat(0, 4.2, -52, 18, 2.6, 12, [0.32, 0.94, 0.62], { tex: 'track' });

      // Floor 2 (y = 5.5 -> 11.2m): Narrow Open Piston Ledge + Ramp 2 + Bumpers
      addPlat(0, 4.2, -76, 11.5, 2.6, 36, [0.58, 0.50, 1.00], { tex: 'track' });
      this.obstacles.push({ kind: 'piston', x: 0, y: 6.65, z: -65, sx: 6.4, sy: 2.3, sz: 2.4, amp: 4.1, speed: 2.5, phase: 0.0, col: [1.0, 0.48, 0.20] });
      this.obstacles.push({ kind: 'piston', x: 0, y: 6.65, z: -76, sx: 6.4, sy: 2.3, sz: 2.4, amp: 4.1, speed: 2.8, phase: 2.2, col: [1.0, 0.30, 0.62] });
      this.obstacles.push({ kind: 'piston', x: 0, y: 6.65, z: -87, sx: 6.4, sy: 2.3, sz: 2.4, amp: 4.1, speed: 3.1, phase: 4.1, col: [1.0, 0.84, 0.20] });
      addPlat(0, 7.05, -103, 14, 2.6, 18.8, [0.42, 0.86, 1.00], { tex: 'mountain', isRamp: true, zFront: -94, zBack: -112, yFront: 5.5, yBack: 11.2 });
      this.obstacles.push({ kind: 'bumper', x: -3.2, y: 8.6, z: -100, r: 1.35, col: [1.0, 0.88, 0.22] });
      this.obstacles.push({ kind: 'bumper', x:  3.2, y: 10.4, z: -106, r: 1.35, col: [1.0, 0.36, 0.72] });
      addPlat(0, 9.9, -117, 18, 2.6, 10, [0.32, 0.94, 0.62], { tex: 'track' });

      // Floor 3 (y = 11.2 -> 16.8m): Reverse Conveyor + Twin 2.8m Balance Beams + Big Yeetus + Ramp 3 + Fan4
      addPlat(0, 9.9, -128, 14, 2.6, 12, [1.0, 0.44, 0.60], { convZ: 5.2, tex: 'conveyor' });
      addPlat(-4.4, 9.9, -145, 2.8, 2.6, 24, [1.0, 0.82, 0.24], { tex: 'track' });
      addPlat( 4.4, 9.9, -145, 2.8, 2.6, 24, [1.0, 0.82, 0.24], { tex: 'track' });
      this.obstacles.push({ kind: 'hammer', x: -4.4, y: 12.2, z: -141, len: 4.2, speed: 3.2, phase: 0, col: [1.0, 0.30, 0.64] });
      this.obstacles.push({ kind: 'hammer', x:  4.4, y: 12.2, z: -149, len: 4.2, speed: -3.3, phase: 1.8, col: [0.24, 0.88, 1.0] });
      addPlat(0, 12.7, -165, 13, 2.6, 16.8, [0.98, 0.56, 0.82], { tex: 'mountain', isRamp: true, zFront: -157, zBack: -173, yFront: 11.2, yBack: 16.8 });
      this.obstacles.push({ kind: 'fan4', x: 0, y: 14.8, z: -165, len: 8.6, speed: 2.3, phase: 0.5, col: [1.0, 0.88, 0.22] });

      // Floor 4 (y = 16.8 -> 22.4m): Rolling Boulders Gauntlet + Summit Finish!
      addPlat(0, 18.3, -190, 16, 2.6, 34.8, [0.46, 0.86, 1.00], { tex: 'mountain', isRamp: true, zFront: -173, zBack: -207, yFront: 16.8, yBack: 22.4 });
      addPlat(-8.6, 21.0, -190, 1.2, 4.4, 34.8, [1.0, 0.84, 0.22], { tex: 'hazard', isWall: true });
      addPlat( 8.6, 21.0, -190, 1.2, 4.4, 34.8, [1.0, 0.84, 0.22], { tex: 'hazard', isWall: true });
      this.obstacles.push({ kind: 'sweeper', x: 0, y: 20.4, z: -190, len: 8.2, speed: 2.6, phase: 0.7, col: [1.0, 0.34, 0.68] });
      for (let k = 0; k < 4; k++) {
        this.boulders.push({
          x: (Math.random() - 0.5) * 11, y: 24.0, z: -204 + k * 8.5,
          vx: (Math.random() - 0.5) * 2.4, vy: 0, vz: 13.5 + Math.random() * 3.5, r: 1.4,
          rotX: Math.random() * 6.28, rotZ: 0, stuckT: 0,
          spawnY: 24.4, spawnZ: -205, despawnZ: -171, minX: -6.5, maxX: 6.5
        });
      }
      addPlat(0, 21.1, -216, 22, 2.6, 18, [0.34, 0.94, 0.66], { tex: 'track' });
      addFinishArch(this.finishZ, 22.4, 22);

    } else if (type === 'jumpclub') {
      // ⚡ SAUT DE LA MORT XL (JUMP SHOWDOWN) — Large r=16.5m arena, faster beams, 3rd beam in Tryhard/Extreme!
      count = 16; this.qualTarget = 6; this.timer = 95; this.slimeY = -6.5;
      addPlat(0, -1.4, 0, 33, 2.8, 33, [0.46, 0.88, 1.00], { tex: 'track', isCircle: true, radius: 16.5 });
      this.jumpClub = {
        angLow: 2.2, spdLow: 1.75 * cfg.obs,
        angHigh: 4.5, spdHigh: -1.15 * cfg.obs,
        hasMid: !!cfg.extraBeam,
        angMid: 0.7, spdMid: -1.65 * cfg.obs,
        r: 16.5
      };

    } else if (type === 'hexagone') {
      // 🔷 HEX-A-GONE XL — 5 massive layers (~285 hex tiles), faster crack, 16 -> 6!
      count = 16; this.qualTarget = 6; this.timer = 120; this.slimeY = -6.5;
      const layerCols = [[0.24, 0.90, 1.00], [1.00, 0.36, 0.72], [1.00, 0.86, 0.22], [0.66, 0.42, 1.00], [0.30, 0.95, 0.56]];
      const layerY = [24, 18, 12, 6, 0];
      const step = 3.12;
      for (let ly = 0; ly < 5; ly++) {
        for (let gx = -4; gx <= 4; gx++) {
          for (let gz = -4; gz <= 4; gz++) {
            if (Math.abs(gx) + Math.abs(gz) > 5) continue;
            this.hexTiles.push({
              x: gx * step + (gz % 2 ? step * 0.22 : 0), y: layerY[ly], z: gz * step,
              r: 1.54, col: layerCols[ly], state: 'SOLID', t: 0
            });
          }
        }
      }

    } else if (type === 'mountain') {
      // 👑 MONTAGNE DE LA COURONNE XL — 210m climb (y=0->30m), 10 rolling boulders, 4 sweepers, 2 pistons, 8 bumpers, 3 trampolines & bobbing crown!
      count = 8; this.qualTarget = 1; this.timer = 130; this.finishZ = -210;
      this.checkpoints = [{ x: 0, y: 1.5, z: 2 }];
      this.decorArches = [-32, -80, -130, -180];
      addPlat(0, -1.5, 4, 20, 3.0, 10, [0.34, 0.82, 1.00], { tex: 'mountain' });
      const segs = 20, totalLen = 200, segLen = totalLen / segs;
      for (let i = 0; i < segs; i++) {
        const zFront = 0 - i * segLen, zBack = zFront - segLen;
        const yFront = (i / segs) * 30.0, yBack = ((i + 1) / segs) * 30.0;
        const yMid = (yFront + yBack) * 0.5, zMid = (zFront + zBack) * 0.5;
        const col = i % 2 === 0 ? [1.00, 0.56, 0.82] : [0.46, 0.86, 1.00];
        addPlat(0, yMid - 2.0, zMid, 20, 4.0, segLen + 0.4, col, { tex: 'mountain', isRamp: true, zFront, zBack, yFront, yBack });
        addPlat(-10.6, yMid + 1.4, zMid, 1.4, 5.2, segLen + 0.6, [1.0, 0.84, 0.22], { tex: 'hazard', isWall: true });
        addPlat( 10.6, yMid + 1.4, zMid, 1.4, 5.2, segLen + 0.6, [1.0, 0.84, 0.22], { tex: 'hazard', isWall: true });
      }
      addPlat(0, 28.0, -210, 20, 4.0, 22, [0.64, 0.44, 1.00], { tex: 'mountain' });
      addPlat(0, 30.06, -210, 9.5, 0.12, 9.5, [1.0, 0.88, 0.26], { tex: 'checker', decorOnly: true });
      const rampYAt = (z) => fgClamp((-z) / 200, 0, 1) * 30.0;
      this.pads.push({ kind: 'boost', x: 0, y: rampYAt(-16) + 0.10, z: -16, sx: 6.0, sz: 7.5, dirZ: -1 });
      this.pads.push({ kind: 'boost', x: 0, y: rampYAt(-110) + 0.10, z: -110, sx: 5.5, sz: 7.5, dirZ: -1 });
      this.pads.push({ kind: 'bounce', x: -7.2, y: rampYAt(-52) + 0.18, z: -52, r: 2.1, boostY: 15.0, boostZ: -12.5 });
      this.pads.push({ kind: 'bounce', x:  7.2, y: rampYAt(-102) + 0.18, z: -102, r: 2.1, boostY: 15.0, boostZ: -12.5 });
      this.pads.push({ kind: 'bounce', x: -7.2, y: rampYAt(-156) + 0.18, z: -156, r: 2.1, boostY: 15.0, boostZ: -12.5 });

      this.obstacles.push({ kind: 'sweeper', x: -4.8, y: rampYAt(-30) + 0.85, z: -30, len: 6.6, speed: 2.3, phase: 0, col: [1.0, 0.88, 0.20] });
      this.obstacles.push({ kind: 'sweeper', x:  4.8, y: rampYAt(-74) + 0.85, z: -74, len: 6.6, speed: -2.5, phase: 1.5, col: [0.22, 0.95, 0.84] });
      this.obstacles.push({ kind: 'sweeper', x: -4.8, y: rampYAt(-126) + 0.85, z: -126, len: 6.6, speed: 2.7, phase: 2.4, col: [1.0, 0.36, 0.72] });
      this.obstacles.push({ kind: 'sweeper', x:  4.8, y: rampYAt(-172) + 0.85, z: -172, len: 6.6, speed: -2.9, phase: 0.9, col: [1.0, 0.88, 0.20] });

      this.obstacles.push({ kind: 'piston', x: 0, y: rampYAt(-90) + 1.25, z: -90, sx: 7.2, sy: 2.4, sz: 2.4, amp: 5.0, speed: 2.5, phase: 0.4, col: [1.0, 0.48, 0.20] });
      this.obstacles.push({ kind: 'piston', x: 0, y: rampYAt(-148) + 1.25, z: -148, sx: 7.2, sy: 2.4, sz: 2.4, amp: 5.0, speed: 2.8, phase: 2.6, col: [1.0, 0.30, 0.62] });

      for (const [bx, bz] of [[0,-42],[-5,-62],[5,-62],[0,-116],[-5.5,-138],[5.5,-138],[0,-162],[0,-184]]) {
        this.obstacles.push({ kind: 'bumper', x: bx, y: rampYAt(bz) + 1.25, z: bz, r: 1.5, col: [1.0, 0.84, 0.18] });
      }
      this.crown = { x: 0, baseY: 32.8, y: 32.8, z: -210, bobAmp: 1.5, bobSpd: 2.4, taken: false };
      for (let k = 0; k < 10; k++) {
        this.boulders.push({
          x: (Math.random() - 0.5) * 14, y: 32.5, z: -194 + k * 19,
          vx: (Math.random() - 0.5) * 3.0, vy: 0, vz: 15.5 + Math.random() * 4.5, r: 1.58,
          rotX: Math.random() * 6.28, rotZ: 0, stuckT: 0,
          spawnY: 33.2, spawnZ: -196, despawnZ: 10, minX: -8.25, maxX: 8.25
        });
      }
    } else if (type === 'fallball') {
      // ⚽ FALL BALL — Foot Géant 2v2 / 3v3 / 4v4 ! Bleu (+Z) attaque vers Rose (-Z)
      const ts = (remoteMeta && remoteMeta.teamSize) || fgStats.teamSize || '2v2';
      count = ts === '4v4' ? 8 : (ts === '3v3' ? 6 : 4);
      this.qualTarget = count / 2;
      this.timer = 90;
      this.finishZ = -28;
      // Terrain vert gazon + ligne médiane + surfaces de but
      addPlat(0, -1.3, 0, 38, 2.6, 58, [0.22, 0.78, 0.42], { tex: 'track' });
      addPlat(0, 0.03, 0, 36, 0.06, 0.55, [1.0, 1.0, 1.0], { decorOnly: true });
      addPlat(0, 0.03, 0, 10, 0.05, 10, [0.92, 0.98, 0.94], { isCircle: true, radius: 5.2, decorOnly: true });
      // Zones colorées devant chaque cage
      addPlat(0, 0.03,  21.5, 18, 0.06, 12, [0.22, 0.68, 1.00], { decorOnly: true });
      addPlat(0, 0.03, -21.5, 18, 0.06, 12, [1.00, 0.34, 0.68], { decorOnly: true });
      // Murs latéraux
      addPlat(-19.2, 2.0, 0, 1.4, 5.2, 58, [0.95, 0.86, 0.24], { tex: 'hazard', isWall: true });
      addPlat( 19.2, 2.0, 0, 1.4, 5.2, 58, [0.95, 0.86, 0.24], { tex: 'hazard', isWall: true });
      // Murs de fond ouverts au centre (cages de 11m de large : |x| < 5.5)
      addPlat(-12.25, 2.0, -28.6, 13.5, 5.2, 1.4, [1.00, 0.32, 0.64], { tex: 'hazard', isWall: true });
      addPlat( 12.25, 2.0, -28.6, 13.5, 5.2, 1.4, [1.00, 0.32, 0.64], { tex: 'hazard', isWall: true });
      addPlat(-12.25, 2.0,  28.6, 13.5, 5.2, 1.4, [0.22, 0.72, 1.00], { tex: 'hazard', isWall: true });
      addPlat( 12.25, 2.0,  28.6, 13.5, 5.2, 1.4, [0.22, 0.72, 1.00], { tex: 'hazard', isWall: true });
      // Cage Rose (-Z — défendue par les Roses, les Bleus marquent ici !)
      addPlat(0, -1.3, -31.2, 12.4, 2.6, 6.2, [1.00, 0.28, 0.60], { tex: 'checker' });
      addPlat(-5.9, 3.1, -28.6, 0.9, 6.2, 1.1, [1.0, 0.88, 0.24], { isWall: true });
      addPlat( 5.9, 3.1, -28.6, 0.9, 6.2, 1.1, [1.0, 0.88, 0.24], { isWall: true });
      addPlat(0, 6.1, -28.6, 12.8, 0.9, 1.2, [1.0, 0.88, 0.24], { decorOnly: true });
      addPlat(0, 2.6, -34.0, 12.6, 6.2, 1.0, [1.00, 0.30, 0.62], { tex: 'hazard', isWall: true });
      addPlat(-6.1, 2.6, -31.2, 0.9, 6.2, 6.0, [1.00, 0.30, 0.62], { isWall: true });
      addPlat( 6.1, 2.6, -31.2, 0.9, 6.2, 6.0, [1.00, 0.30, 0.62], { isWall: true });
      // Cage Bleue (+Z — défendue par les Bleus, les Roses marquent ici !)
      addPlat(0, -1.3,  31.2, 12.4, 2.6, 6.2, [0.18, 0.66, 1.00], { tex: 'checker' });
      addPlat(-5.9, 3.1,  28.6, 0.9, 6.2, 1.1, [1.0, 0.88, 0.24], { isWall: true });
      addPlat( 5.9, 3.1,  28.6, 0.9, 6.2, 1.1, [1.0, 0.88, 0.24], { isWall: true });
      addPlat(0, 6.1,  28.6, 12.8, 0.9, 1.2, [1.0, 0.88, 0.24], { decorOnly: true });
      addPlat(0, 2.6,  34.0, 12.6, 6.2, 1.0, [0.20, 0.70, 1.00], { tex: 'hazard', isWall: true });
      addPlat(-6.1, 2.6,  31.2, 0.9, 6.2, 6.0, [0.20, 0.70, 1.00], { isWall: true });
      addPlat( 6.1, 2.6,  31.2, 0.9, 6.2, 6.0, [0.20, 0.70, 1.00], { isWall: true });
      // 2 Boost pads sur les ailes pour des contre-attaques explosives !
      this.pads.push({ kind: 'boost', x: -13.5, y: 0.06, z:  0, sx: 3.4, sz: 6.5, dirZ: -1 });
      this.pads.push({ kind: 'boost', x:  13.5, y: 0.06, z:  0, sx: 3.4, sz: 6.5, dirZ:  1 });
      // Ballon(s) géant(s)
      const ballCount = (count >= 8) ? 2 : 1;
      for (let bi = 0; bi < ballCount; bi++) {
        this.balls.push({
          x: ballCount === 2 ? (bi === 0 ? -5.0 : 5.0) : 0,
          y: 9.5, z: 0, vx: 0, vy: 0, vz: 0, r: 2.05,
          rotX: 0, rotZ: 0, gold: false, scored: false
        });
      }

    } else if (type === 'tailtag') {
      // 🦊 CHASSE À LA QUEUE — Arène Parkour 2 Étages en Équipe !
      const ts = (remoteMeta && remoteMeta.teamSize) || fgStats.teamSize || '2v2';
      count = ts === '4v4' ? 8 : (ts === '3v3' ? 6 : 4);
      this.qualTarget = count / 2;
      this.timer = 75;
      this.finishZ = 0;
      addPlat(0, -1.3, 0, 38, 2.6, 38, [0.36, 0.80, 1.00], { tex: 'track' });
      addPlat(-19.4, 2.0, 0, 1.2, 5.2, 38.8, [1.0, 0.36, 0.68], { tex: 'hazard', isWall: true });
      addPlat( 19.4, 2.0, 0, 1.2, 5.2, 38.8, [1.0, 0.36, 0.68], { tex: 'hazard', isWall: true });
      addPlat(0, 2.0, -19.4, 38.8, 5.2, 1.2, [0.22, 0.72, 1.00], { tex: 'hazard', isWall: true });
      addPlat(0, 2.0,  19.4, 38.8, 5.2, 1.2, [0.22, 0.72, 1.00], { tex: 'hazard', isWall: true });
      // Plateforme centrale surélevée + 2 rampes d'accès (Nord/Sud) + tourniquet central
      addPlat(0, 1.3, 0, 11.5, 2.6, 11.5, [1.0, 0.80, 0.24], { tex: 'track' });
      addPlat(0, 0.0,  9.5, 5.6, 2.6, 7.8, [0.36, 0.94, 0.66], { tex: 'track', isRamp: true, zFront: 13.4, zBack: 5.6, yFront: 0, yBack: 2.6 });
      addPlat(0, 0.0, -9.5, 5.6, 2.6, 7.8, [0.36, 0.94, 0.66], { tex: 'track', isRamp: true, zFront: -5.6, zBack: -13.4, yFront: 2.6, yBack: 0 });
      this.obstacles.push({ kind: 'sweeper', x: 0, y: 3.35, z: 0, len: 9.8, speed: 2.0, phase: 0, col: [1.0, 0.34, 0.68] });
      // 4 plateformes de coin + 4 trampolines pour feinter les poursuivants !
      for (const [cx, cz, col] of [[-12.5,-12.5,[1.0,0.46,0.78]],[12.5,-12.5,[0.44,0.88,1.0]],[-12.5,12.5,[0.44,0.88,1.0]],[12.5,12.5,[1.0,0.46,0.78]]]) {
        addPlat(cx, 1.6, cz, 7.8, 3.2, 7.8, col, { tex: 'track' });
        this.pads.push({ kind: 'bounce', x: cx * 0.68, y: 0.14, z: cz * 0.68, r: 1.9, boostY: 14.5, boostZ: 0 });
      }
      // 4 bumpers au milieu des côtés
      for (const [bx, bz] of [[-11.5, 0], [11.5, 0], [0, -15.2], [0, 15.2]]) {
        this.obstacles.push({ kind: 'bumper', x: bx, y: 1.25, z: bz, r: 1.45, col: [1.0, 0.88, 0.24] });
      }

    } else if (type === 'powerpaint') {
      // 🎨 GUERRE DES DALLES (Power Trip) — 81 dalles lumineuses 9×9 à capturer !
      const ts = (remoteMeta && remoteMeta.teamSize) || fgStats.teamSize || '2v2';
      count = ts === '4v4' ? 8 : (ts === '3v3' ? 6 : 4);
      this.qualTarget = count / 2;
      this.timer = 60;
      this.finishZ = 0;
      addPlat(0, -1.3, 0, 36, 2.6, 36, [0.16, 0.14, 0.28], { tex: 'track' });
      addPlat(-18.4, 1.8, 0, 1.2, 4.6, 36.8, [0.22, 0.72, 1.00], { tex: 'hazard', isWall: true });
      addPlat( 18.4, 1.8, 0, 1.2, 4.6, 36.8, [1.00, 0.34, 0.68], { tex: 'hazard', isWall: true });
      addPlat(0, 1.8, -18.4, 36.8, 4.6, 1.2, [1.00, 0.34, 0.68], { tex: 'hazard', isWall: true });
      addPlat(0, 1.8,  18.4, 36.8, 4.6, 1.2, [0.22, 0.72, 1.00], { tex: 'hazard', isWall: true });
      // Grille 9×9 = 81 dalles interactives
      const N = 9, sp = 3.35, half = (N - 1) * 0.5;
      let pid = 0;
      for (let gx = 0; gx < N; gx++) {
        for (let gz = 0; gz < N; gz++) {
          this.paintTiles.push({
            id: pid++, x: (gx - half) * sp, y: 0.08, z: (gz - half) * sp,
            sx: 3.08, sy: 0.16, sz: 3.08, owner: 0, popT: 0
          });
        }
      }
      // Tourniquet central + 4 bumpers dans les coins pour le chaos !
      this.obstacles.push({ kind: 'sweeper', x: 0, y: 0.85, z: 0, len: 12.0, speed: 1.9, phase: 0, col: [1.0, 0.88, 0.22] });
      for (const [bx, bz] of [[-10.5, -10.5], [10.5, -10.5], [-10.5, 10.5], [10.5, 10.5]]) {
        this.obstacles.push({ kind: 'bumper', x: bx, y: 1.25, z: bz, r: 1.35, col: [1.0, 0.88, 0.24] });
      }
    } else if (type === 'hoopdaisy') {
      // ⭕ HOOP DAISY (Anneaux 2v2 / 3v3 / 4v4 — +1 pt Anneau normal, +5 pts Anneau d'Or !)
      this.timer = 75;
      this.finishZ = -100;
      this.slimeY = -12;
      addPlat(0, -1, 0, 38, 2, 38, [0.95, 0.96, 1.0], { tex: 'checker' });
      // Perimeter stadium walls
      addPlat(0, 1.6, -19.6, 40.4, 3.6, 1.2, [1.0, 0.28, 0.66], { isWall: true, tex: 'hazard' });
      addPlat(0, 1.6,  19.6, 40.4, 3.6, 1.2, [0.16, 0.72, 1.0], { isWall: true, tex: 'hazard' });
      addPlat(-19.6, 1.6, 0, 1.2, 3.6, 38.4, [0.64, 0.42, 1.0], { isWall: true, tex: 'hazard' });
      addPlat( 19.6, 1.6, 0, 1.2, 3.6, 38.4, [0.64, 0.42, 1.0], { isWall: true, tex: 'hazard' });
      // 4 raised corner jump decks + central ramp platform + 4 bounce pads for flying dives!
      addPlat(0, 1.1, 0, 9.5, 2.2, 9.5, [1.0, 0.84, 0.26], { tex: 'hex' });
      addRamp(0, 4.8, 9.2, 5.0, 2.2, 0.0, [0.35, 0.88, 1.0]);
      addRamp(0, -9.2, -4.8, 5.0, 0.0, 2.2, [1.0, 0.44, 0.76]);
      for (const [px, pz] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
        addPlat(px, 1.35, pz, 7.2, 2.7, 7.2, [0.40, 0.86, 0.98], { tex: 'track' });
      }
      for (const [bx, bz] of [[-7.2, 0], [7.2, 0], [0, -12.5], [0, 12.5]]) {
        this.pads.push({ kind: 'bounce', x: bx, y: 0.16, z: bz, r: 2.15 });
      }
      // Spawn 8 glowing 3D hoops (index 0 is a +5 pts Golden Hoop!)
      const hoopSpots = [
        [0, 4.4, 0], [-12, 4.6, -12], [12, 4.6, 12], [-12, 4.6, 12],
        [12, 4.6, -12], [-7.2, 4.5, 0], [7.2, 4.5, 0], [0, 2.4, -12.5]
      ];
      for (let hi = 0; hi < hoopSpots.length; hi++) {
        const sp = hoopSpots[hi];
        this.hoops.push({
          id: hi, x: sp[0], y: sp[1], z: sp[2],
          gold: hi === 0, rot: hi * 0.7, r: 2.05, cd: 0
        });
      }
    } else if (type === 'seesaw') {
      // ⚖️ SEE SAW XL (7 Balançoires Physiques Géantes à Réaction de Poids !)
      this.timer = 95;
      this.finishZ = -172;
      this.slimeY = -9.5;
      addPlat(0, -1, 0, 20, 2, 16, [0.36, 0.86, 1.0]);
      addArch(0, 1, -6, 20, [1.0, 0.86, 0.2]);
      const ssZ = [-18, -36, -54, -80, -100, -122, -146];
      const ssX = [0, -3.5, 3.5, 0, -4.0, 4.0, 0];
      for (let si = 0; si < ssZ.length; si++) {
        this.seesaws.push({
          id: si, x: ssX[si], y: 0.0, z: ssZ[si],
          sx: 15.5, sy: 0.9, sz: 10.5,
          tilt: (si % 2 === 0 ? 0.08 : -0.08),
          angVel: 0,
          col: si % 2 === 0 ? [1.0, 0.42, 0.74] : [0.24, 0.84, 1.0]
        });
        if (si === 2) {
          addPlat(0, -1, -67, 20, 2, 10, [1.0, 0.88, 0.28], { tex: 'checker' });
          addCheckpoint(-67, 0, 20);
        }
        if (si === 5) {
          addPlat(0, -1, -134, 20, 2, 10, [0.55, 0.94, 0.56], { tex: 'checker' });
          addCheckpoint(-134, 0, 20);
        }
      }
      addPlat(0, -1, -168, 22, 2, 18, [0.98, 0.98, 1.0], { tex: 'checker' });
      addArch(0, 1, -172, 22, [1.0, 0.84, 0.16]);
    }

    // Spawn Beans
    this.beans = [];
    this.me = null;
    const mkBean = (base) => Object.assign({
      vx: 0, vy: 0, vz: 0, yaw: 0, tyaw: 0, onGround: false, coyote: 0,
      squash: 1.0, emote: 0, emoteT: 0, dustCd: 0,
      diveState: 0, diveT: 0, diveCd: 0, canDive: true, divePitch: 0,
      leanFwd: 0, leanSide: 0, stepPhase: 0, airTime: 0,
      grabT: 0, grabCd: 0, grabHold: false, grabbedId: -1, grabHoldT: 0, grabBreakCd: 0,
      tumbleT: 0, tumbleRot: 0, tumbleDirX: 0, tumbleDirZ: 1,
      climbT: 0, climbDur: 0.25, climbSX: 0, climbSY: 0, climbSZ: 0, climbEX: 0, climbEY: 0, climbEZ: 0,
      wantMoveX: 0, wantMoveZ: 0,
      stunT: 0, boostT: 0,
      team: null, hasTail: false, tailCd: 0, _divePainted: false, acc: 'none',
      qualified: false, eliminated: false, cpIdx: 0, aiSeed: 0, aiLane: 0
    }, base);

    if (remoteMeta && Array.isArray(remoteMeta.beansMeta)) {
      const myCid = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState().clientCid : '';
      const myBeanId = (remoteMeta.peerBeans && myCid in remoteMeta.peerBeans) ? remoteMeta.peerBeans[myCid] : -1;
      for (const m of remoteMeta.beansMeta) {
        const isMe = (m.id === myBeanId);
        const bean = mkBean({
          id: m.id, isMe, isHuman: !!m.isHuman, peerCid: m.peerCid || null,
          name: m.name, skin: isMe ? this.getMySkinKey() : m.skin, hasCrown: !!m.hasCrown,
          acc: isMe ? (fgStats.acc || 'none') : (m.acc || 'none'),
          team: m.team || null, hasTail: !!m.hasTail,
          yaw: (m.team === 'pink' && this.isTeamRound(type)) ? Math.PI : 0,
          x: m.x, y: m.y, z: m.z, tx: m.x, ty: m.y, tz: m.z,
        });
        this.beans.push(bean);
        if (isMe) this.me = bean;
      }
      if (!this.me && this.beans.length) this.me = this.beans[0];
    } else {
      const myNick = this.getNick();
      const mySkinKey = this.getMySkinKey();
      const connectedPeers = (this.netRole === 'HOST' && window.CS_BRIDGE && !isPreview) ? window.CS_BRIDGE.getConnectedPeers() : [];
      const isTeam = this.isTeamRound(type);
      if (fgStats.bots === false && !isPreview) {
        count = isTeam ? Math.max(2, 1 + connectedPeers.length) : Math.max(1, 1 + connectedPeers.length);
        if (type === 'mountain') this.qualTarget = 1;
        else if (isTeam) this.qualTarget = Math.ceil(count / 2);
        else if (type === 'hexagone' || type === 'jumpclub') this.qualTarget = count <= 1 ? 0 : Math.min(this.qualTarget, Math.max(1, Math.floor(count / 2)));
        else this.qualTarget = Math.min(this.qualTarget, Math.max(1, Math.ceil(count / 2)));
      }
      // Free Team Selection per Friend in P2P Lobby + automatic balancing for 'auto' & bots!
      const teamsArr = new Array(count).fill(null);
      if (isTeam) {
        let bCnt = 0, pCnt = 0;
        const maxPerTeam = Math.ceil(count / 2);
        // Pass 1: honor explicit human choices (Host + every connected friend!)
        for (let i = 0; i < count; i++) {
          const pref = (i === 0)
            ? (fgStats.teamPick || 'auto')
            : (i - 1 < connectedPeers.length ? (this.peerTeams.get(connectedPeers[i - 1].cid) || 'auto') : 'auto');
          if (pref === 'blue' && bCnt < maxPerTeam) { teamsArr[i] = 'blue'; bCnt++; }
          else if (pref === 'pink' && pCnt < maxPerTeam) { teamsArr[i] = 'pink'; pCnt++; }
        }
        // Pass 2: balance remaining 'auto' humans and bots evenly
        for (let i = 0; i < count; i++) {
          if (teamsArr[i]) continue;
          let tm = (bCnt <= pCnt) ? 'blue' : 'pink';
          if (tm === 'blue' && bCnt >= maxPerTeam) tm = 'pink';
          if (tm === 'pink' && pCnt >= maxPerTeam) tm = 'blue';
          if (tm === 'blue') bCnt++; else pCnt++;
          teamsArr[i] = tm;
        }
      }
      const cols = Math.min(6, count);
      let blueIdx = 0, pinkIdx = 0;
      for (let i = 0; i < count; i++) {
        const isMe = (i === 0);
        const peer = (!isMe && i - 1 < connectedPeers.length) ? connectedPeers[i - 1] : null;
        const isHuman = isMe || !!peer;
        const row = Math.floor(i / cols), col = i % cols;
        const team = isTeam ? teamsArr[i] : null;
        let sx = (col - (cols - 1) * 0.5) * 2.6, sy = 0.8, sz = 2.0 - row * 2.2, syaw = 0;
        let hasTail = false;
        if (isTeam) {
          const ti = team === 'blue' ? blueIdx++ : pinkIdx++;
          const tTotal = teamsArr.filter(t => t === team).length;
          sx = (ti - (tTotal - 1) * 0.5) * 4.4;
          sy = 0.8;
          if (type === 'fallball') {
            sz = team === 'blue' ? (13.0 + (ti % 2) * 3.5) : (-13.0 - (ti % 2) * 3.5);
            syaw = team === 'pink' ? Math.PI : 0;
          } else if (type === 'tailtag') {
            sz = team === 'blue' ? 14.2 : -14.2;
            syaw = team === 'pink' ? Math.PI : 0;
            hasTail = (ti % 2 === 0);
          } else if (type === 'powerpaint' || type === 'hoopdaisy') {
            sz = team === 'blue' ? 14.5 : -14.5;
            syaw = team === 'pink' ? Math.PI : 0;
          }
        } else if (type === 'hexagone') {
          const ang = (i / count) * Math.PI * 2;
          sx = Math.cos(ang) * 7.8; sy = 25.0; sz = Math.sin(ang) * 7.8;
        } else if (type === 'jumpclub') {
          const ang = (i / count) * Math.PI * 2;
          sx = Math.cos(ang) * 10.8; sy = 0.8; sz = Math.sin(ang) * 10.8;
        } else if (type === 'mountain') {
          sx = (i - (count - 1) * 0.5) * 2.3; sy = 0.8; sz = 3.2;
        }
        const bName = isMe ? myNick : (peer ? peer.name : FG_BOT_NAMES[(i - 1) % FG_BOT_NAMES.length]);
        const sKey = isMe ? mySkinKey : FG_SKIN_KEYS[(i * 3 + 1) % FG_SKIN_KEYS.length];
        const bAcc = isMe ? (fgStats.acc || 'none') : (peer ? (this.peerAccs.get(peer.cid) || 'none') : (i % 4 === 0 ? 'halo' : 'none'));
        const bean = mkBean({
          id: i, isMe, isHuman, peerCid: isMe ? 'HOST' : (peer ? peer.cid : null),
          name: bName, skin: sKey, acc: bAcc, team, hasTail,
          hasCrown: /louis/i.test(bName) || (window.CS_BRIDGE && window.CS_BRIDGE.isAdminName && window.CS_BRIDGE.isAdminName(bName)) || (isMe && fgStats.crowns > 0),
          x: sx, y: sy, z: sz, tx: sx, ty: sy, tz: sz, yaw: syaw, tyaw: syaw,
          aiSeed: Math.random() * 100, aiLane: (Math.random() - 0.5) * 8,
        });
        this.beans.push(bean);
        if (isMe) this.me = bean;
      }
    }
    if (isPreview) this.phase = 'MENU';
  },

  getPlatformTopY(p, z) {
    if (p.isRamp) {
      const t = fgClamp((p.zFront - z) / Math.max(0.001, p.zFront - p.zBack), 0, 1);
      return fgLerp(p.yFront, p.yBack, t);
    }
    return p.y + p.sy * 0.5;
  },

  isInsidePlatXZ(p, x, z, pad = 0.34) {
    if (p.isCircle) return Math.hypot(x - p.x, z - p.z) <= p.radius + pad;
    return (x >= p.x - p.sx * 0.5 - pad && x <= p.x + p.sx * 0.5 + pad && z >= p.z - p.sz * 0.5 - pad && z <= p.z + p.sz * 0.5 + pad);
  },

  sampleFloorY(x, z, curY) {
    let best = -999, platRef = null;
    for (const p of this.platforms) {
      if (p.decorOnly || p.isWall) continue;
      if (this.isInsidePlatXZ(p, x, z, 0.34)) {
        const top = this.getPlatformTopY(p, z);
        if (top <= curY + 0.85 && top > best) { best = top; platRef = p; }
      }
    }
    for (const ss of this.seesaws) {
      const halfX = ss.sx * 0.5 * Math.cos(ss.tilt) + 0.32;
      if (Math.abs(x - ss.x) <= halfX && Math.abs(z - ss.z) <= ss.sz * 0.5 + 0.32) {
        const top = ss.y + ss.sy * 0.5 + (x - ss.x) * Math.tan(-ss.tilt);
        if (top <= curY + 1.15 && top > best) { best = top; platRef = ss; }
      }
    }
    for (const t of this.hexTiles) {
      if (t.state === 'GONE') continue;
      if (Math.hypot(x - t.x, z - t.z) <= t.r + 0.24) {
        const top = t.y + 0.28;
        if (top <= curY + 0.85 && top > best) { best = top; platRef = t; }
      }
    }
    for (const tt of this.tipTiles) {
      if (tt.state === 'BROKEN') continue;
      if (Math.abs(x - tt.x) <= tt.sx * 0.5 + 0.28 && Math.abs(z - tt.z) <= tt.sz * 0.5 + 0.28) {
        const top = tt.y + tt.sy * 0.5;
        if (top <= curY + 0.85 && top > best) { best = top; platRef = tt; }
      }
    }
    return { y: best, plat: platRef };
  },

  // AUTHENTIC FALL GUYS SUB-STEPPED 3D PHYSICS (Asymmetric Gravity + Ledge Climb + Belly Slide + Tumble + Moving Platforms + Tip Toe!)
  moveBeanSolid(b, sdt) {
    if (b.climbT > 0) return;
    const R = 0.46, H = 1.62;
    const prevY = b.y, prevZ = b.z;
    const wasOnGround = b.onGround;
    b.x += b.vx * sdt;
    b.z += b.vz * sdt;

    // 1. Horizontal Solid AABB Push-Out + Authentic Fall Guys Ledge Mantle / Auto-Climb!
    for (const p of this.platforms) {
      if (p.decorOnly || p.isCircle) continue;
      const top = this.getPlatformTopY(p, b.z);
      const bot = p.isRamp ? (top - p.sy) : (p.y - p.sy * 0.5);
      if (b.y + H > bot + 0.05 && b.y < top - 0.38) {
        const hx = p.sx * 0.5 + R, hz = p.sz * 0.5 + R;
        const dx = b.x - p.x, dz = b.z - p.z;
        if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
          const ox = hx - Math.abs(dx), oz = hz - Math.abs(dz);
          const canClimb = !p.isWall && !b.onGround && b.tumbleT <= 0 && b.climbT <= 0 && b.vy < 5.0
            && b.y >= top - 1.32 && b.y < top - 0.08;
          if (canClimb) {
            const inX = ox < oz ? -Math.sign(dx || 1) : 0;
            const inZ = ox < oz ? 0 : -Math.sign(dz || 1);
            const pushDot = b.wantMoveX * inX + b.wantMoveZ * inZ;
            if (pushDot > 0.25 || b.grabHold || b.diveState === 1) {
              this.releaseGrab(b, false);
              b.climbDur = 0.24;
              b.climbT = 0.24;
              b.climbSX = b.x; b.climbSY = b.y; b.climbSZ = b.z;
              b.climbEX = fgClamp(b.x + inX * 0.85, p.x - p.sx * 0.5 + 0.35, p.x + p.sx * 0.5 - 0.35);
              b.climbEZ = fgClamp(b.z + inZ * 0.85, p.z - p.sz * 0.5 + 0.35, p.z + p.sz * 0.5 - 0.35);
              b.climbEY = this.getPlatformTopY(p, b.climbEZ) + 0.02;
              b.vx = 0; b.vy = 0; b.vz = 0;
              b.diveState = 0; b.diveT = 0; b.canDive = true;
              b.yaw = Math.atan2(inX || Math.sin(b.yaw), -(inZ || -Math.cos(b.yaw)));
              b.squash = 1.22;
              if (b.isMe) FGSFX.playGrab();
              this.spawnParticles(b.x, top, b.z, [1, 1, 1], 4, 2.5, 0.14, 0.32);
              return;
            }
          }
          if (ox < oz) {
            b.x = p.x + (dx >= 0 ? hx : -hx);
            if ((dx >= 0 && b.vx < 0) || (dx < 0 && b.vx > 0)) b.vx = 0;
          } else {
            b.z = p.z + (dz >= 0 ? hz : -hz);
            if ((dz >= 0 && b.vz < 0) || (dz < 0 && b.vz > 0)) b.vz = 0;
          }
        }
      }
    }
    // 1b. Door Dash Doors (Real doors SHATTER! Fake doors BONK + Tumble!)
    for (const d of this.doors) {
      if (d.broken) continue;
      if (b.y < d.y + d.sy * 0.5 && b.y + H > 0) {
        const hx = d.sx * 0.5 + R * 0.7, hz = d.sz * 0.5 + R;
        if (Math.abs(b.x - d.x) < hx && Math.abs(b.z - d.z) < hz) {
          if (d.isReal) {
            d.broken = true;
            this.spawnParticles(d.x, d.y, d.z, d.col, 16, 10, 0.42, 0.9);
            this.spawnParticles(d.x, d.y, d.z, [1, 0.88, 0.25], 10, 12, 0.25, 0.7);
            if (b.isMe) { FGSFX.playDoorSmash(); this.camShake = 0.28; this.addFeed(`🚪 ${b.name} a défoncé une porte !`, 'qual'); }
            else if (b.peerCid && window.CS_BRIDGE) window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'doorsmash' });
          } else {
            const pushZ = prevZ >= d.z ? 1 : -1;
            b.z = d.z + pushZ * (hz + 0.18);
            this.triggerTumble(b, 0.36, b.vx * 0.35, 4.4, pushZ * 10.2);
            this.spawnParticles(d.x, b.y + 1.0, d.z + pushZ * 0.5, [1, 0.35, 0.45], 8, 6, 0.22, 0.5);
            if (b.isMe) { FGSFX.playDoorBonk(); this.camShake = 0.22; }
            else if (b.peerCid && window.CS_BRIDGE) window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'doorbonk' });
          }
        }
      }
    }
    if (this.roundType === 'mountain') b.x = fgClamp(b.x, -9.2, 9.2);

    // 2. Asymmetric Fall Guys Arcade Gravity (Floaty Apex Hang + Crisp Descent!)
    const grav = (!b.onGround && Math.abs(b.vy) < 2.4) ? 21.5 : (b.vy < -2.4 ? 33.5 : 27.5);
    b.vy = Math.max(b.vy - grav * sdt, -36.0);
    b.y += b.vy * sdt;

    let landed = false, bestTop = -999, bestPlat = null, bestTip = null;
    for (const p of this.platforms) {
      if (p.decorOnly || p.isWall) continue;
      if (this.isInsidePlatXZ(p, b.x, b.z, 0.34)) {
        const top = this.getPlatformTopY(p, b.z);
        const bot = p.isRamp ? (top - p.sy) : (p.y - p.sy * 0.5);
        const cameFromAbove = prevY >= top - 0.48;
        const strictlyInside = p.isCircle
          ? (Math.hypot(b.x - p.x, b.z - p.z) < p.radius)
          : (Math.abs(b.x - p.x) < p.sx * 0.5 && Math.abs(b.z - p.z) < p.sz * 0.5);
        const insideSlab = (b.y < top && b.y > bot - 0.15 && strictlyInside);
        if ((cameFromAbove && b.y <= top + 0.08 && b.vy <= 1.2) || insideSlab) {
          if (top > bestTop) { bestTop = top; bestPlat = p; bestTip = null; }
        } else if (b.vy > 0 && prevY + H <= bot + 0.25 && b.y + H > bot) {
          b.y = bot - H; b.vy = -1.0;
        }
      }
    }
    for (const t of this.hexTiles) {
      if (t.state === 'GONE') continue;
      if (Math.hypot(b.x - t.x, b.z - t.z) <= t.r + 0.25) {
        const top = t.y + 0.28;
        if (prevY >= top - 0.42 && b.y <= top + 0.08 && b.vy <= 0.5 && top > bestTop) {
          bestTop = top; bestPlat = t; bestTip = null;
        }
      }
    }
    for (const tt of this.tipTiles) {
      if (tt.state === 'BROKEN') continue;
      if (Math.abs(b.x - tt.x) <= tt.sx * 0.5 + 0.22 && Math.abs(b.z - tt.z) <= tt.sz * 0.5 + 0.22) {
        const top = tt.y + tt.sy * 0.5;
        if (prevY >= top - 0.44 && b.y <= top + 0.08 && b.vy <= 0.6 && top > bestTop) {
          if (tt.isReal) {
            bestTop = top; bestPlat = tt; bestTip = tt;
          } else {
            // Fake glass tile SHATTERS instantly under your feet!
            tt.state = 'BROKEN';
            this.spawnParticles(tt.x, top, tt.z, [0.75, 0.94, 1.0], 14, 8, 0.34, 0.72);
            if (b.isMe) { FGSFX.playDoorSmash(); this.camShake = 0.20; }
            else if (b.peerCid && window.CS_BRIDGE) window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'doorsmash' });
          }
        }
      }
    }
    if (bestPlat) {
      const impactVy = b.vy;
      b.y = bestTop;
      if (bestTip && bestTip.state === 'HIDDEN') {
        bestTip.state = 'REVEALED';
        this.spawnParticles(bestTip.x, bestTop + 0.15, bestTip.z, [1.0, 0.88, 0.24], 7, 4.5, 0.22, 0.45);
        if (b.isMe) FGSFX.playCheckpoint();
      }
      if (!wasOnGround && b.diveState === 1) {
        b.diveState = 2;
        b.diveT = 0.34;
        b.squash = 0.64;
        b.vy = 0;
        if (b.isMe) FGSFX.playLand();
        this.spawnParticles(b.x, bestTop + 0.12, b.z, [1, 0.96, 0.85], 7, 4.5, 0.18, 0.42);
      } else if (!wasOnGround && b.tumbleT > 0.16 && impactVy < -5.5) {
        b.vy = Math.min(4.8, Math.abs(impactVy) * 0.32);
        b.squash = 0.66;
        if (b.isMe) FGSFX.playLand();
        this.spawnParticles(b.x, bestTop + 0.1, b.z, [1, 1, 1], 5, 4.0, 0.18, 0.38);
      } else {
        if (!wasOnGround && impactVy < -5.5) {
          b.squash = 0.68;
          if (b.isMe) FGSFX.playLand();
          this.spawnParticles(b.x, bestTop + 0.1, b.z, [1, 1, 1], 5, 3.5, 0.18, 0.4);
        }
        if (b.vy < 0) b.vy = 0;
      }
      b.onGround = true;
      b.airTime = 0;
      if (b.diveState === 0) b.canDive = true;
      landed = true;
      if (bestPlat.convZ) b.z += bestPlat.convZ * sdt;
      if (bestPlat.dx) b.x += bestPlat.dx * (sdt / Math.max(0.001, this._curDt || 0.016));
      if (b.diveState === 2 && bestPlat.isRamp && b.vz > 0) b.vz += 8.5 * sdt;
      if (bestPlat.state === 'SOLID') {
        bestPlat.state = 'SHAKING';
        bestPlat.t = this.getDiffCfg().hexCrack;
        if (b.isMe) FGSFX.playTileCrack();
      }
    }
    if (!landed) b.onGround = false;
  },

  triggerEmote(b, kind) {
    if (!b || b.eliminated) return;
    b.emote = kind;
    b.emoteT = 1.8;
    b.squash = 1.26;
    if (b.isMe) FGSFX.playEmoteWoo(kind);
    this.spawnParticles(b.x, b.y + 1.8, b.z, [1, 0.88, 0.28], 8, 5, 0.2, 0.6);
  },

  triggerTumble(b, dur, vx, vy, vz) {
    if (!b || b.qualified || b.eliminated) return;
    this.releaseGrab(b, false);
    b.tumbleT = Math.max(b.tumbleT, dur);
    b.stunT = Math.max(b.stunT, dur * 0.88);
    b.diveState = 0; b.diveT = 0; b.climbT = 0; b.canDive = false;
    b.vx = vx; b.vy = vy; b.vz = vz;
    b.onGround = false;
    const hl = Math.hypot(vx, vz) || 1;
    b.tumbleDirX = vx / hl; b.tumbleDirZ = vz / hl;
    b.squash = 0.72;
  },

  triggerDive(b, dirX = 0, dirZ = 0) {
    if (!b || !b.canDive || b.diveState !== 0 || b.diveCd > 0 || b.tumbleT > 0 || b.stunT > 0 || b.climbT > 0) return;
    this.releaseGrab(b, false);
    const dl = Math.hypot(dirX, dirZ);
    let fx, fz;
    if (dl > 0.1) {
      fx = dirX / dl; fz = dirZ / dl;
      b.yaw = Math.atan2(fx, -fz);
    } else if (Math.hypot(b.wantMoveX, b.wantMoveZ) > 0.1) {
      const wl = Math.hypot(b.wantMoveX, b.wantMoveZ);
      fx = b.wantMoveX / wl; fz = b.wantMoveZ / wl;
      b.yaw = Math.atan2(fx, -fz);
    } else {
      fx = Math.sin(b.yaw); fz = -Math.cos(b.yaw);
    }
    b.diveState = 1; // 1 = Air Dive -> lands into 2 = Belly Slide -> 3 = Get-Up Recovery!
    b.diveT = 0.72;
    b.diveCd = 0.28;
    b.canDive = false;
    const curFwd = b.vx * fx + b.vz * fz;
    const diveSpd = Math.max(14.0, curFwd + 4.2);
    b.vx = fx * diveSpd;
    b.vz = fz * diveSpd;
    b.vy = b.onGround ? 5.6 : Math.max(b.vy * 0.30 + 4.9, 4.9);
    b.onGround = false;
    b.coyote = 0;
    b.squash = 1.30;
    if (b.isMe) { FGSFX.playDive(); this.camFov = Math.max(this.camFov, 67); this.diveBuf = 0; }
    this.spawnParticles(b.x, b.y + 0.6, b.z, [1, 0.92, 0.35], 7, 5, 0.2, 0.45);
  },

  releaseGrab(b, withPop = false) {
    if (!b || b.grabbedId < 0) return;
    const target = this.beans.find(o => o.id === b.grabbedId);
    b.grabbedId = -1;
    b.grabHoldT = 0;
    if (withPop && target && !target.qualified && !target.eliminated) {
      const dx = target.x - b.x, dz = target.z - b.z, l = Math.hypot(dx, dz) || 1;
      const nx = dx / l, nz = dz / l;
      target.vx += nx * 9.8; target.vz += nz * 9.8; target.vy = Math.max(target.vy, 4.2);
      target.stunT = Math.max(target.stunT, 0.24);
      target.squash = 0.74;
      b.vx -= nx * 4.2; b.vz -= nz * 4.2;
      b.grabBreakCd = 0.85;
      this.spawnParticles((b.x + target.x) * 0.5, b.y + 1.0, (b.z + target.z) * 0.5, [1, 0.86, 0.22], 12, 6.8, 0.24, 0.48);
      if (b.isMe || target.isMe) { FGSFX.playGrab(); this.camShake = 0.14; }
    } else if (withPop) {
      b.grabBreakCd = 0.45;
    }
  },

  updateBeanGrab(b, dt) {
    b.grabBreakCd = Math.max(0, b.grabBreakCd - dt);
    const canHold = b.grabHold && b.diveState === 0 && b.tumbleT <= 0 && b.stunT <= 0 && b.climbT <= 0;
    if (!canHold) {
      if (b.grabbedId >= 0) this.releaseGrab(b, b.grabHoldT >= 0.15);
      b.grabT = Math.max(0, b.grabT - dt);
      return;
    }
    b.grabT = 0.12;
    const fx = Math.sin(b.yaw), fz = -Math.cos(b.yaw);
    if (b.grabbedId < 0 && b.grabBreakCd <= 0) {
      let best = null, bestD = 1.92;
      for (const o of this.beans) {
        if (o.id === b.id || o.qualified || o.eliminated || o.climbT > 0) continue;
        if (this.isTeamRound(this.roundType) && b.team && o.team === b.team) continue;
        const dx = o.x - b.x, dy = o.y - b.y, dz = o.z - b.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < bestD && d > 0.01) {
          const dot = (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1);
          if (dot > 0.18) { bestD = d; best = o; }
        }
      }
      if (best) {
        b.grabbedId = best.id;
        b.grabHoldT = 0;
        if (b.isMe || best.isMe) FGSFX.playGrab();
        this.spawnParticles((b.x + best.x) * 0.5, b.y + 0.95, (b.z + best.z) * 0.5, [1, 0.9, 0.35], 5, 4, 0.18, 0.35);
      }
    }
    if (b.grabbedId >= 0) {
      const target = this.beans.find(o => o.id === b.grabbedId);
      if (!target || target.qualified || target.eliminated || target.diveState > 0 || target.tumbleT > 0) {
        this.releaseGrab(b, false);
        return;
      }
      const dist = Math.hypot(target.x - b.x, target.y - b.y, target.z - b.z);
      b.grabHoldT += dt;
      if (dist > 2.55 || b.grabHoldT >= 0.92) {
        this.releaseGrab(b, true);
        return;
      }
      // Elastic Fall Guys grab tether & mutual slowdown
      const idealX = b.x + fx * 1.02, idealZ = b.z + fz * 1.02;
      target.vx = fgLerp(target.vx, (idealX - target.x) * 8.0 + b.vx * 0.5, fgClamp(dt * 12, 0, 1));
      target.vz = fgLerp(target.vz, (idealZ - target.z) * 8.0 + b.vz * 0.5, fgClamp(dt * 12, 0, 1));
      b.vx *= Math.pow(0.28, dt);
      b.vz *= Math.pow(0.28, dt);
      if (Math.random() < dt * 10) {
        this.spawnParticles((b.x + target.x) * 0.5, b.y + 0.95, (b.z + target.z) * 0.5, [1, 0.9, 0.35], 1, 2.2, 0.14, 0.25);
      }
    }
  },

  triggerGrab(b) {
    if (!b || b.stunT > 0 || b.tumbleT > 0) return;
    b.grabHold = true;
    b.grabT = 0.28;
  },

  spawnConfetti(cx, cy, cz, count = 56) {
    const pal = [[1,0.3,0.6],[1,0.88,0.18],[0.2,0.88,1],[0.35,0.96,0.45],[0.8,0.4,1]];
    for (let i = 0; i < count; i++) {
      this.confetti.push({
        x: cx + (Math.random()-0.5)*4, y: cy + Math.random()*2.5, z: cz + (Math.random()-0.5)*4,
        vx: (Math.random()-0.5)*15, vy: 7 + Math.random()*11, vz: (Math.random()-0.5)*15,
        col: pal[i % pal.length], rot: Math.random()*6, life: 4.8
      });
    }
  },

  cycleSpectator(dir = 1) {
    const alive = this.beans.filter(b => !b.eliminated && !b.qualified);
    if (!alive.length) return;
    const cur = alive.findIndex(b => b.id === this.specIdx);
    const next = alive[(cur + dir + alive.length) % alive.length];
    this.specIdx = next.id;
  },

  finishRound(playerWon, isCrown = false, winnerName = '', teamMeta = null) {
    if (this.phase === 'RESULT') return;
    this.phase = 'RESULT';
    const sb = document.getElementById('fgSpecBar'); if (sb) sb.classList.remove('open');
    if (document.pointerLockElement === document.getElementById('fgCanvas')) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    const isTeam = this.isTeamRound(this.roundType);
    if (this.netRole === 'HOST' && window.CS_BRIDGE) {
      for (const b of this.beans) {
        if (!b.isHuman || b.isMe || !b.peerCid) continue;
        const peerWon = isTeam && teamMeta ? (b.team === teamMeta.winTeam) : !!b.qualified;
        window.CS_BRIDGE.sendToPeerEvent(b.peerCid, {
          type: 'FG_EVENT', sub: 'RESULT',
          playerWon: peerWon, isCrown, winnerName: winnerName || (this.me ? this.me.name : ''),
          teamMeta
        });
      }
    }

    const modal = document.getElementById('fgResultModal');
    const em = document.getElementById('fgResEmoji');
    const ti = document.getElementById('fgResTitle');
    const de = document.getElementById('fgResDesc');
    const nx = document.getElementById('fgResNextBtn');
    const hasNext = playerWon && !isCrown && (this.roundIdx + 1 < this.roundSeq.length);

    if (isTeam && teamMeta) {
      const winLbl = teamMeta.winTeam === 'blue' ? '🔵 ÉQUIPE BLEUE' : '🩷 ÉQUIPE ROSE';
      const scLbl = `Score final : 🔵 ${teamMeta.blue} — ${teamMeta.pink} 🩷`;
      if (playerWon) {
        if (isCrown) {
          fgStats.crowns++; fgStats.quals++; saveFgStats();
          if (window.CS_BRIDGE) window.CS_BRIDGE.recordFgProgress(true);
          FGSFX.playCrownWin();
          this.camShake = 0.35;
          if (this.me) this.spawnConfetti(this.me.x, this.me.y + 1.5, this.me.z, 90);
          em.textContent = '👑';
          ti.textContent = `${winLbl} CHAMPIONNE !`;
          de.textContent = `${scLbl} • Incroyable victoire d'équipe ! Couronne remportée !`;
        } else {
          fgStats.quals++; saveFgStats();
          if (window.CS_BRIDGE) window.CS_BRIDGE.recordFgProgress(false);
          FGSFX.playQualified();
          if (this.me) this.spawnConfetti(this.me.x, this.me.y + 1.5, this.me.z, 60);
          em.textContent = teamMeta.winTeam === 'blue' ? '🔵' : '🩷';
          ti.textContent = `VICTOIRE ${winLbl} !`;
          de.textContent = hasNext
            ? `${scLbl} • Direction la manche ${this.roundIdx + 2}/${this.roundSeq.length} !`
            : `${scLbl} • Bravo à toute ton équipe !`;
        }
      } else {
        FGSFX.playEliminated();
        em.textContent = '💥';
        ti.textContent = `${winLbl} L'EMPORTE !`;
        de.textContent = `${scLbl} • Prends ta revanche avec ton équipe !`;
      }
    } else if (isCrown && playerWon) {
      fgStats.crowns++; fgStats.quals++; saveFgStats();
      if (window.CS_BRIDGE) window.CS_BRIDGE.recordFgProgress(true);
      if (window.ARCADE_HUB && window.ARCADE_HUB.bumpChallenge) window.ARCADE_HUB.bumpChallenge('fg_crown', 1);
      FGSFX.playCrownWin();
      this.camShake = 0.35;
      if (this.me) this.spawnConfetti(this.me.x, this.me.y + 1.5, this.me.z, 90);
      em.textContent = '👑';
      ti.textContent = 'ROI ABSOLU — COURONNE REMPORTÉE !';
      de.textContent = `INCROYABLE ${this.me ? this.me.name : ''} ! Tu es le Roi de Fall Guys 3D ! Total : ${fgStats.crowns} Couronne${fgStats.crowns > 1 ? 's' : ''}.`;
    } else if (playerWon) {
      fgStats.quals++; saveFgStats();
      if (window.CS_BRIDGE) window.CS_BRIDGE.recordFgProgress(false);
      FGSFX.playQualified();
      em.textContent = '🎉';
      ti.textContent = 'QUALIFIÉ !';
      de.textContent = hasNext
        ? `Bravo ${this.me ? this.me.name : ''} ! Direction la manche ${this.roundIdx + 2}/${this.roundSeq.length} !`
        : `Bravo ${this.me ? this.me.name : ''} ! Tu t'es qualifié sur cette épreuve !`;
    } else {
      FGSFX.playEliminated();
      em.textContent = '💥';
      ti.textContent = isCrown && winnerName ? `👑 ${winnerName} A GAGNÉ !` : 'ÉLIMINÉ !';
      de.textContent = isCrown && winnerName
        ? `${winnerName} a attrapé la Couronne en premier ! Prends ta revanche !`
        : 'Tombé dans la slime ou trop lent... Prends ta revanche tout de suite !';
    }

    // 🏆 Animated 3D Victory Podium (Top 3 celebrating on Gold/Silver/Bronze pedestals!)
    if (isCrown && playerWon && teamMeta && window.ARCADE_HUB && window.ARCADE_HUB.bumpChallenge) {
      window.ARCADE_HUB.bumpChallenge('fg_crown', 1);
    }
    const showPodium = !!(isCrown || teamMeta || !hasNext);
    this.podiumActive = showPodium;
    this.podiumBeans = [];
    if (showPodium && this.beans.length) {
      const ranked = [...this.beans].sort((a, b) => {
        if (teamMeta && teamMeta.winTeam) {
          const aw = a.team === teamMeta.winTeam ? 1 : 0;
          const bw = b.team === teamMeta.winTeam ? 1 : 0;
          if (aw !== bw) return bw - aw;
        }
        if (a.qualified !== b.qualified) return a.qualified ? -1 : 1;
        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
        return a.z - b.z;
      });
      const slots = [
        { x: 0,    y: 53.0, z: 0, rank: 1 },
        { x: -3.2, y: 52.1, z: 0.4, rank: 2 },
        { x:  3.2, y: 51.5, z: 0.6, rank: 3 },
      ];
      for (let pi = 0; pi < Math.min(3, ranked.length); pi++) {
        const src = ranked[pi], sl = slots[pi];
        this.podiumBeans.push({
          ...src,
          x: sl.x, y: sl.y, z: sl.z, vx: 0, vy: 0, vz: 0, yaw: Math.PI,
          onGround: true, eliminated: false, diveState: 0, tumbleT: 0,
          hasCrown: src.hasCrown || pi === 0, podiumRank: sl.rank
        });
      }
      this.spawnConfetti(0, 56, 0, 120);
    }
    modal.classList.toggle('podium-mode', showPodium);

    if (this.netRole === 'CLIENT') {
      nx.disabled = true;
      nx.textContent = '⏳ En attente que l\'Hôte lance la suite...';
      nx.onclick = null;
    } else {
      nx.disabled = false;
      if (playerWon && !isCrown) {
        nx.textContent = hasNext ? '➡ Épreuve Suivante !' : '🔁 Rejouer l\'épreuve';
        nx.onclick = () => {
          if (hasNext) { this.roundIdx++; this.launchRound(this.roundSeq[this.roundIdx]); }
          else this.launchRound(this.roundType);
        };
      } else {
        nx.textContent = isCrown && playerWon ? '🔁 Rejouer un Show !' : '🔁 Réessayer !';
        nx.onclick = () => this.startShow();
      }
    }
    modal.classList.add('open');
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshStats();
  },

  onHostInput(cid, d) {
    const prev = this.peerInputs.get(cid) || {};
    const hasPose = (typeof d.x === 'number' && typeof d.y === 'number' && typeof d.z === 'number' && isFinite(d.x) && isFinite(d.y) && isFinite(d.z));
    this.peerInputs.set(cid, {
      hasPose,
      x: hasPose ? d.x : prev.x,
      y: hasPose ? d.y : prev.y,
      z: hasPose ? d.z : prev.z,
      vx: typeof d.vx === 'number' ? d.vx : (prev.vx || 0),
      vy: typeof d.vy === 'number' ? d.vy : (prev.vy || 0),
      vz: typeof d.vz === 'number' ? d.vz : (prev.vz || 0),
      yaw: typeof d.yaw === 'number' ? d.yaw : (prev.yaw || 0),
      fl: d.fl !== undefined ? d.fl : (prev.fl || 0),
      ds: d.ds !== undefined ? d.ds : (prev.ds || 0),
      mx: fgClamp(d.mx || 0, -1, 1), mz: fgClamp(d.mz || 0, -1, 1),
      jump: !!d.jump || !!prev.jump, dive: !!d.dive || !!prev.dive,
      grabHold: !!(d.grabHold || (d.fl & 4)),
      em: d.em || prev.em || 0,
      skin: (d.skin && FG_SKINS[d.skin]) ? d.skin : prev.skin
    });
  },
  onHostEvent(cid, ev) {
    if (!ev || typeof ev !== 'object') return;
    if (ev.sub === 'TEAM_PREF' && cid) {
      if (ev.team === 'blue' || ev.team === 'pink' || ev.team === 'auto') this.peerTeams.set(cid, ev.team);
      if (typeof ev.acc === 'string') this.peerAccs.set(cid, ev.acc);
      this.broadcastTeamRoster();
      this.syncMenuUI();
    }
  },
  onPeerLeft(cid, name, reason, msg) {
    if (this.running || window.ACTIVE_GAME === 'fallguys') {
      this.addFeed(msg || `🚪 ${name} a quitté la partie !`, 'elim');
    }
    if (this.netRole === 'HOST' && cid) {
      this.peerInputs.delete(cid);
      this.peerTeams.delete(cid);
      this.peerAccs.delete(cid);
      this.broadcastTeamRoster();
      const b = this.beans.find(x => x.peerCid === cid);
      if (b) {
        b.isHuman = false;
        b.peerCid = null;
      }
    }
  },
  onClientEvent(ev) {
    if (ev.sub === 'TEAM_ROSTER' && Array.isArray(ev.roster)) {
      this.peerRoster = ev.roster;
      this.syncMenuUI();
    } else if (ev.sub === 'LAUNCH_ROUND') {
      this.roundSeq = ev.roundSeq || [ev.roundType];
      this.roundIdx = ev.roundIdx || 0;
      this.launchRound(ev.roundType, ev);
    } else if (ev.sub === 'RESULT') {
      this.finishRound(!!ev.playerWon, !!ev.isCrown, ev.winnerName || '', ev.teamMeta || null);
    } else if (ev.sub === 'BANNER') {
      this.showBanner(ev.main || '', ev.subTxt || '', ev.dur || 1.6);
      if (ev.feed) this.addFeed(ev.feed, ev.cls || 'qual');
      if (ev.sfx === 'qual') FGSFX.playQualified();
      else if (ev.sfx === 'grab') FGSFX.playGrab();
      else if (ev.sfx === 'boing') FGSFX.playBoing();
    } else if (ev.sub === 'SFX') {
      if (ev.kind === 'bonk') { FGSFX.playBonk(); this.camShake = 0.2; }
      else if (ev.kind === 'boing') { FGSFX.playBoing(); this.camFov = 70; }
      else if (ev.kind === 'boost') { FGSFX.playBoost(); this.camFov = 68; }
      else if (ev.kind === 'doorsmash') { FGSFX.playDoorSmash(); this.camShake = 0.25; }
      else if (ev.kind === 'doorbonk') { FGSFX.playDoorBonk(); this.camShake = 0.2; }
      else if (ev.kind === 'cp') FGSFX.playCheckpoint();
      else if (ev.kind === 'splash') FGSFX.playSplash();
      else if (ev.kind === 'qual') FGSFX.playQualified();
      else if (ev.kind === 'grab') FGSFX.playGrab();
    }
  },
  onClientState(s) {
    if (this.netRole !== 'CLIENT') return;
    if (s.ph && this.phase !== 'RESULT') {
      if (this.phase === 'COUNTDOWN' && s.ph === 'PLAY') {
        FGSFX.playCountdown(true);
        this.showBanner('GO !!', 'MONTRE QUI EST LE ROI !', 1.0);
      }
      this.phase = s.ph;
    }
    if (typeof s.t === 'number') this.timer = s.t;
    if (typeof s.st === 'number') {
      const drift = s.st - this.simTime;
      if (Math.abs(drift) > 0.65) this.simTime = s.st;
      else if (Math.abs(drift) > 0.04) this.simTime += drift * 0.25;
    }
    if (typeof s.sy === 'number') this.slimeY = s.sy;
    if (typeof s.qc === 'number') this.qualCount = s.qc;
    if (typeof s.qt === 'number') this.qualTarget = s.qt;
    if (Array.isArray(s.ts)) { this.teamScores.blue = s.ts[0] || 0; this.teamScores.pink = s.ts[1] || 0; }
    if (s.ot !== undefined) this.overtime = !!s.ot;
    if (Array.isArray(s.hp) && this.hoops.length === s.hp.length) {
      for (let i = 0; i < s.hp.length; i++) {
        this.hoops[i].x = s.hp[i][0]; this.hoops[i].y = s.hp[i][1]; this.hoops[i].z = s.hp[i][2];
        this.hoops[i].gold = !!s.hp[i][3];
      }
    }
    if (Array.isArray(s.ss) && this.seesaws.length === s.ss.length) {
      for (let i = 0; i < s.ss.length; i++) {
        this.seesaws[i].tilt = fgLerp(this.seesaws[i].tilt, s.ss[i], 0.45);
      }
    }
    if (this.crown && s.ct !== undefined) this.crown.taken = !!s.ct;
    if (this.jumpClub && s.ja) {
      this.jumpClub.tAngLow = s.ja[0];
      this.jumpClub.tAngHigh = s.ja[1];
      if (s.ja.length > 2) this.jumpClub.tAngMid = s.ja[2];
    }
    if (Array.isArray(s.b)) {
      for (const row of s.b) {
        const b = this.beans[row[0]];
        if (!b) continue;
        const fl = row[7] || 0;
        b.hasTail = !!(fl & 128);
        if (b === this.me) {
          // Client-Authoritative Local Bean: NEVER overwrite local (x,y,z,vx,vy,vz,yaw) -> ZERO rollback!
          // Only sync Host-authoritative qualification / elimination / tail status!
          const nowQual = !!(fl & 8);
          const nowElim = !!(fl & 16);
          if (!b.qualified && nowQual) {
            b.qualified = true;
            FGSFX.playQualified();
            this.spawnConfetti(b.x, b.y + 1.6, b.z, 48);
            this.addFeed(`🎉 ${b.name} est qualifié !`, 'qual');
          }
          if (!b.eliminated && nowElim) {
            b.eliminated = true;
            FGSFX.playSplash();
            this.addFeed(`💥 ${b.name} est tombé dans la slime !`, 'elim');
          }
          continue;
        }
        b.tx = row[1]; b.ty = row[2]; b.tz = row[3];
        b.vx = row[4]; b.vz = row[5]; b.tyaw = row[6];
        b.onGround = !!(fl & 1);
        b.diveState = (fl & 2) ? 1 : 0;
        b.diveT = (fl & 2) ? 0.2 : 0;
        b.grabHold = !!(fl & 4);
        b.grabT = (fl & 4) ? 0.2 : 0;
        b.qualified = !!(fl & 8);
        b.eliminated = !!(fl & 16);
        b.tumbleT = (fl & 32) ? 0.25 : 0;
        b.climbT = (fl & 64) ? 0.15 : 0;
        if (row[8] && FG_SKINS[row[8]]) b.skin = row[8];
        if (row[9]) { b.emote = row[9]; b.emoteT = 0.8; }
      }
    }
    // Sync Fall Ball giant soccer balls
    if (Array.isArray(s.bl)) {
      while (this.balls.length < s.bl.length) {
        this.balls.push({ x: 0, y: 10, z: 0, vx: 0, vy: 0, vz: 0, r: 2.05, rotX: 0, rotZ: 0, gold: false, scored: false });
      }
      if (this.balls.length > s.bl.length) this.balls.length = s.bl.length;
      for (let i = 0; i < s.bl.length; i++) {
        const rb = s.bl[i], ball = this.balls[i];
        ball.tx = rb[0]; ball.ty = rb[1]; ball.tz = rb[2];
        ball.vx = rb[3] || 0; ball.vz = rb[4] || 0;
        ball.gold = !!rb[5];
        if (ball._initSync === undefined) { ball.x = ball.tx; ball.y = ball.ty; ball.z = ball.tz; ball._initSync = 1; }
      }
    }
    // Sync Power Paint 81 tiles
    if (typeof s.pt === 'string' && this.paintTiles.length === s.pt.length) {
      for (let i = 0; i < this.paintTiles.length; i++) {
        const ow = s.pt.charCodeAt(i) - 48;
        if (this.paintTiles[i].owner !== ow) {
          this.paintTiles[i].owner = ow;
          this.paintTiles[i].popT = 0.25;
        }
      }
    }
    // Monotonic tile sync (never revert locally cracked/revealed/broken tiles during in-flight RTT!)
    if (typeof s.hx === 'string' && this.hexTiles.length === s.hx.length) {
      for (let i = 0; i < this.hexTiles.length; i++) {
        const ch = s.hx.charCodeAt(i);
        const cur = this.hexTiles[i].state;
        if (ch === 50) this.hexTiles[i].state = 'GONE';
        else if (ch === 49 && cur === 'SOLID') { this.hexTiles[i].state = 'SHAKING'; this.hexTiles[i].t = this.getDiffCfg().hexCrack; }
      }
    }
    if (typeof s.tt === 'string' && this.tipTiles.length === s.tt.length) {
      for (let i = 0; i < this.tipTiles.length; i++) {
        const prev = this.tipTiles[i].state;
        const ch = s.tt.charCodeAt(i);
        const nxt = ch === 49 ? 'REVEALED' : (ch === 50 ? 'BROKEN' : 'HIDDEN');
        if (nxt === 'BROKEN' || (nxt === 'REVEALED' && prev === 'HIDDEN')) {
          this.tipTiles[i].state = nxt;
          if (prev !== 'BROKEN' && nxt === 'BROKEN') {
            const t = this.tipTiles[i];
            this.spawnParticles(t.x, t.y + 0.3, t.z, [0.75, 0.94, 1.0], 10, 7, 0.3, 0.65);
          }
        }
      }
    }
    if (typeof s.dr === 'string' && this.doors.length === s.dr.length) {
      for (let i = 0; i < this.doors.length; i++) {
        const wasB = this.doors[i].broken;
        if (s.dr.charCodeAt(i) === 49) {
          this.doors[i].broken = true;
          if (!wasB) this.spawnParticles(this.doors[i].x, this.doors[i].y, this.doors[i].z, this.doors[i].col, 14, 9, 0.4, 0.8);
        }
      }
    }
    if (Array.isArray(s.bd) && this.boulders.length === s.bd.length) {
      for (let i = 0; i < this.boulders.length; i++) {
        const bd = this.boulders[i];
        bd.tx = s.bd[i][0]; bd.ty = s.bd[i][1]; bd.tz = s.bd[i][2];
        if (bd._initSync === undefined) { bd.x = bd.tx; bd.y = bd.ty; bd.z = bd.tz; bd._initSync = 1; }
      }
    }
  },

  step(dt) {
    this._curDt = dt;
    this.simTime += dt;
    this.camShake = Math.max(0, this.camShake - dt * 1.4);
    this.camMouseCd = Math.max(0, this.camMouseCd - dt);
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    this.diveBuf = Math.max(0, this.diveBuf - dt);

    const cfg = this.getDiffCfg();
    const diffMult = cfg.bot;
    const obsMult = cfg.obs;

    // Dynamic Fall Guys Speed FOV (58 idle -> 61 running -> 68 diving/boosting)
    const meSpd = this.me ? Math.hypot(this.me.vx, this.me.vz) : 0;
    const wantFov = 58 + fgClamp(meSpd * 0.28, 0, 5.5) + (this.me && (this.me.diveState === 1 || this.me.boostT > 0) ? 4.5 : 0);
    this.camFov = fgLerp(this.camFov, wantFov, fgClamp(dt * 6.5, 0, 1));

    for (const cl of this.clouds) { cl.x += cl.sp * dt; if (cl.x > 130) cl.x = -130; }
    for (const bl of this.blimps) { bl.ang += bl.sp * dt; }
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const cf = this.confetti[i];
      cf.life -= dt; cf.vy -= 14 * dt;
      cf.x += cf.vx * dt; cf.y += cf.vy * dt; cf.z += cf.vz * dt; cf.rot += dt * 7;
      if (cf.life <= 0) this.confetti.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt; pt.vy -= 18 * dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt; pt.rot += dt * 9;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    // Animate Moving Platforms (synchronized by simTime on Host & Client)
    if (this.phase === 'PLAY' || this.phase === 'MENU') {
      for (const p of this.platforms) {
        if (p.moveAmp) {
          const nx = p.baseX + Math.sin(this.simTime * p.moveSpd * obsMult + (p.movePhase || 0)) * p.moveAmp;
          p.dx = nx - p.x;
          p.x = nx;
        }
      }
      if (this.crown && !this.crown.taken && this.crown.baseY !== undefined) {
        this.crown.y = this.crown.baseY + Math.sin(this.simTime * (this.crown.bobSpd || 2.4)) * (this.crown.bobAmp || 1.5);
      }
    }

    if (this.phase === 'MENU' || this.paused) return;

    // Gentle auto-align camera when strafing without mouse movement (just like real Fall Guys!)
    if (this.phase === 'PLAY' && this.me && !this.me.qualified && !this.me.eliminated && this.camMouseCd <= 0) {
      let strafe = 0;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) strafe += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) strafe -= 1;
      if (strafe !== 0 && Math.hypot(this.me.vx, this.me.vz) > 2.5) {
        this.camYaw += strafe * 0.42 * dt;
      }
    }

    // CLIENT MODE — Client-Authoritative Local Bean (0 ms input lag, ZERO rollback, identical to CS:Source!)
    if (this.netRole === 'CLIENT') {
      // Smoothly advance Jump Club beams & boulders between Host snapshots
      if (this.jumpClub && this.phase === 'PLAY') {
        const ka = 1 - Math.exp(-18 * dt);
        if (this.jumpClub.tAngLow !== undefined) this.jumpClub.angLow = fgLerp(this.jumpClub.angLow, this.jumpClub.tAngLow, ka);
        if (this.jumpClub.tAngHigh !== undefined) this.jumpClub.angHigh = fgLerp(this.jumpClub.angHigh, this.jumpClub.tAngHigh, ka);
        if (this.jumpClub.hasMid && this.jumpClub.tAngMid !== undefined) this.jumpClub.angMid = fgLerp(this.jumpClub.angMid, this.jumpClub.tAngMid, ka);
      }
      if (this.boulders.length) {
        const kb = 1 - Math.exp(-16 * dt);
        for (const bd of this.boulders) {
          if (bd.tx === undefined) continue;
          if (Math.hypot(bd.tx - bd.x, bd.ty - bd.y, bd.tz - bd.z) > 10) { bd.x = bd.tx; bd.y = bd.ty; bd.z = bd.tz; }
          else { bd.x = fgLerp(bd.x, bd.tx, kb); bd.y = fgLerp(bd.y, bd.ty, kb); bd.z = fgLerp(bd.z, bd.tz, kb); }
        }
      }
      if (this.balls.length) {
        const kb = 1 - Math.exp(-18 * dt);
        for (const bl of this.balls) {
          if (bl.tx !== undefined) {
            if (Math.hypot(bl.tx - bl.x, bl.ty - bl.y, bl.tz - bl.z) > 12) { bl.x = bl.tx; bl.y = bl.ty; bl.z = bl.tz; }
            else { bl.x = fgLerp(bl.x, bl.tx, kb); bl.y = fgLerp(bl.y, bl.ty, kb); bl.z = fgLerp(bl.z, bl.tz, kb); }
          }
          bl.rotX = (bl.rotX || 0) + (bl.vz || 0) * dt / (bl.r || 2);
          bl.rotZ = (bl.rotZ || 0) - (bl.vx || 0) * dt / (bl.r || 2);
        }
      }
      for (const pt of this.paintTiles) if (pt.popT > 0) pt.popT = Math.max(0, pt.popT - dt);
      // Advance shaking Hex tiles locally for smooth visuals
      for (const t of this.hexTiles) {
        if (t.state === 'SHAKING') {
          t.t = (t.t || cfg.hexCrack) - dt;
          if (t.t <= 0) {
            t.state = 'GONE';
            this.spawnParticles(t.x, t.y, t.z, t.col, 6, 4.5, 0.28, 0.55);
          }
        }
      }

      // Run full local physics for THIS.ME at 60 FPS!
      if (this.phase === 'PLAY' && this.me && !this.me.qualified && !this.me.eliminated) {
        if (this.pendingEmote) this.triggerEmote(this.me, this.pendingEmote);
        this.stepBeanLocal(this.me, dt, cfg, diffMult, obsMult, true);
        // Soft local crowd bump against remote beans (never snaps or teleports!)
        const me = this.me;
        if (me.climbT <= 0) {
          for (const o of this.beans) {
            if (o === me || o.qualified || o.eliminated || o.climbT > 0) continue;
            const dx = me.x - o.x, dz = me.z - o.z, d = Math.hypot(dx, dz);
            if (d < 0.88 && me.vy < -2.2 && me.y > o.y + 0.95 && me.y < o.y + 1.75) {
              me.vy = 7.6; me.onGround = false; me.canDive = true; me.squash = 1.24; o.squash = 0.68;
              FGSFX.playJump();
              continue;
            }
            if (Math.abs(me.y - o.y) <= 1.15 && d > 0.001 && d < 0.98) {
              const ov = (0.98 - d) * 0.45;
              const nx = dx / d, nz = dz / d;
              me.x += nx * ov; me.z += nz * ov;
              const push = o.diveState === 1 ? 3.8 : 1.5;
              me.vx += nx * push; me.vz += nz * push;
            }
          }
        }
      }

      // Smoothly interpolate ONLY remote beans (never touch this.me!)
      const kr = 1 - Math.exp(-16 * dt);
      const ky = 1 - Math.exp(-15 * dt);
      for (const b of this.beans) {
        if (b === this.me) continue;
        const tx = b.tx + (b.vx || 0) * 0.025;
        const tz = b.tz + (b.vz || 0) * 0.025;
        if (Math.hypot(b.tx - b.x, b.ty - b.y, b.tz - b.z) > 10) { b.x = b.tx; b.y = b.ty; b.z = b.tz; }
        else { b.x = fgLerp(b.x, tx, kr); b.y = fgLerp(b.y, b.ty, kr); b.z = fgLerp(b.z, tz, kr); }
        b.yaw = fgLerpAngle(b.yaw, b.tyaw, ky);
        const spd = Math.hypot(b.vx, b.vz);
        if (b.onGround && spd > 0.5) b.stepPhase += spd * dt * 1.45;
        else if (!b.onGround) b.stepPhase += dt * 14;
        b.divePitch = fgLerp(b.divePitch, b.diveState > 0 ? 1.40 : 0, ky);
        if (b.tumbleT > 0) b.tumbleRot += dt * 13; else b.tumbleRot = fgLerp(b.tumbleRot, 0, fgClamp(dt * 12, 0, 1));
        b.emoteT = Math.max(0, b.emoteT - dt);
        b.squash = fgLerp(b.squash, 1.0, fgClamp(dt * 10, 0, 1));
      }

      // Send local bean's authoritative pose to Host at 30 Hz
      this.netAcc += dt;
      if (this.netAcc >= 0.033 && window.CS_BRIDGE && this.me) {
        this.netAcc = 0;
        const me = this.me;
        const fl = (me.onGround ? 1 : 0) | (me.diveState > 0 ? 2 : 0) | (me.grabHold ? 4 : 0) |
          (me.tumbleT > 0 ? 32 : 0) | (me.climbT > 0 ? 64 : 0);
        window.CS_BRIDGE.sendFgInputToHost({
          _fg: 1,
          x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2),
          vx: +me.vx.toFixed(2), vy: +me.vy.toFixed(2), vz: +me.vz.toFixed(2),
          yaw: +me.yaw.toFixed(2), fl, ds: me.diveState || 0,
          em: this.pendingEmote, skin: this.getMySkinKey()
        });
        this.pendingDive = false; this.pendingGrab = false; this.pendingEmote = 0;
      }

      this.updateSpectatorUI();
      this.updateHud();
      return;
    }

    if (this.phase === 'COUNTDOWN') {
      this.phaseT -= dt;
      const n = Math.ceil(this.phaseT);
      if (n !== this._lastCd && n >= 1 && n <= 3) {
        this._lastCd = n;
        FGSFX.playCountdown(false);
        const subs = {
          course:     '250m DE CHAOS : PISTONS, PLATEFORMES MOBILES & YEETUS !',
          whirligig:  'HÉLICES 4 PALES & MUR DE VENTILOS — GARDE LE RYTHME !',
          doordash:   '9 RANGÉES DE PORTES — DÉFONCE LES VRAIES !',
          tiptoe:     'REPÈRE LES DALLES QUI TREMBLENT & TROUVE LE CHEMIN EN OR !',
          slimeclimb: 'LA SLIME MONTE NON-STOP ! 0 RESPAWN — GRIMPE VITE !',
          jumpclub:   cfg.extraBeam ? '3 POUTRES EN ROTATION — SAUTE AU BON MOMENT !' : 'SAUTE PAR-DESSUS LA POUTRE VERTE !',
          hexagone:   '5 ÉTAGES D\'HEXAGONES — NE TOMBE PAS DANS LA SLIME !',
          mountain:   '210m D\'ASCENSION + 10 BOULETS — ATTRAPE LA COURONNE !',
          fallball:   'PLONGE (SHIFT/CLIC D) DANS LE BALLON POUR TIRER DANS LA CAGE ADVERSE !',
          tailtag:    'ATTRAPE (E/CLIC G) OU PLONGE SUR TES RIVAUX POUR VOLER LEURS QUEUES 🦊 !',
          powerpaint: 'COURS & PLONGE (ZONE 3×3) POUR PEINDRE UN MAX DE DALLES !'
        };
        this.showBanner(String(n), subs[this.roundType] || 'FONCE !', 0.9);
      }
      if (this.phaseT <= 0) {
        this.phase = 'PLAY';
        FGSFX.playCountdown(true);
        this.showBanner('GO !!', 'MONTRE QUI EST LE ROI !', 1.0);
      }
      this.broadcastHostState(dt);
      this.updateHud();
      return;
    }

    if (this.phase !== 'PLAY') return;
    this.timer = Math.max(0, this.timer - dt);

    // Rising Slime in Slime Climb XL!
    if (this.roundType === 'slimeclimb' && this.slimeRise > 0) {
      this.slimeY = Math.min(24.5, this.slimeY + this.slimeRise * dt);
    }

    // Hex-A-Gone breaking tiles + shatter particles
    for (const t of this.hexTiles) {
      if (t.state === 'SHAKING') {
        t.t -= dt;
        if (t.t <= 0) {
          t.state = 'GONE';
          this.spawnParticles(t.x, t.y, t.z, t.col, 6, 4.5, 0.28, 0.55);
        }
      }
    }

    // Jump Showdown XL accelerating beams (+ 3rd beam in Tryhard/Extreme!)
    if (this.jumpClub) {
      const maxLow = 5.4 * Math.min(1.25, obsMult);
      this.jumpClub.spdLow = Math.min(maxLow, this.jumpClub.spdLow + dt * 0.055 * obsMult);
      this.jumpClub.angLow += this.jumpClub.spdLow * dt;
      this.jumpClub.angHigh += this.jumpClub.spdHigh * dt;
      if (this.jumpClub.hasMid) {
        this.jumpClub.spdMid = Math.max(-3.8 * obsMult, this.jumpClub.spdMid - dt * 0.025 * obsMult);
        this.jumpClub.angMid += this.jumpClub.spdMid * dt;
      }
    }

    // Rolling Boulders with REAL obstacle, trampoline & boulder-boulder collisions!
    if (this.boulders.length) {
      const bSpdM = Math.sqrt(obsMult);
      const targetVz = (this.roundType === 'slimeclimb') ? 14.0 : 16.5;
      for (const bd of this.boulders) {
        const minX = bd.minX !== undefined ? bd.minX : -8.25;
        const maxX = bd.maxX !== undefined ? bd.maxX : 8.25;
        const despawnZ = bd.despawnZ !== undefined ? bd.despawnZ : 10;
        const maxMove = Math.max(Math.abs(bd.vx * bSpdM), Math.abs(bd.vy), Math.abs(bd.vz * bSpdM)) * dt;
        const bSteps = Math.max(2, Math.min(6, Math.ceil(maxMove / 0.35)));
        const sdt = dt / bSteps;

        for (let bs = 0; bs < bSteps; bs++) {
          bd.vy -= 26 * sdt;
          if (bd.vz < targetVz) bd.vz = Math.min(targetVz, bd.vz + 14.5 * sdt);
          bd.vx *= Math.pow(0.90, sdt);
          bd.vx = fgClamp(bd.vx, -16, 16);
          bd.vz = fgClamp(bd.vz, -12, 24);

          bd.x += bd.vx * bSpdM * sdt;
          bd.y += bd.vy * sdt;
          bd.z += bd.vz * bSpdM * sdt;

          if (bd.x < minX) { bd.x = minX; bd.vx = Math.abs(bd.vx) * 0.8 + 1.2; }
          if (bd.x > maxX) { bd.x = maxX; bd.vx = -Math.abs(bd.vx) * 0.8 - 1.2; }

          const fl = this.sampleFloorY(bd.x, bd.z, bd.y + 1.5);
          if (fl.y > -50 && bd.y - bd.r < fl.y) {
            bd.y = fl.y + bd.r;
            bd.vy = Math.max(3.2, Math.abs(bd.vy) * 0.45);
            if (Math.random() < 0.08) this.spawnParticles(bd.x, fl.y + 0.1, bd.z, [1, 0.9, 0.95], 2, 3, 0.22, 0.4);
          }

          // Trampoline bounce pads!
          for (const pad of this.pads) {
            if (pad.kind !== 'bounce') continue;
            if (Math.hypot(bd.x - pad.x, bd.z - pad.z) < pad.r + bd.r * 0.7 && bd.y - bd.r <= pad.y + 0.6 && bd.y > pad.y - 1.2 && bd.vy < 10) {
              bd.y = pad.y + 0.35 + bd.r;
              bd.vy = 13.5;
              this.spawnParticles(pad.x, pad.y + 0.4, pad.z, [0.35, 1.0, 0.72], 5, 5, 0.22, 0.45);
            }
          }

          // Collisions against ALL track obstacles (Bumpers, Pistons, Sweepers, Hammers, Fan4)!
          for (const ob of this.obstacles) {
            if (ob.kind === 'bumper') {
              if (bd.y - bd.r < ob.y + 1.75 && bd.y + bd.r > ob.y - 1.35) {
                const dx = bd.x - ob.x, dz = bd.z - ob.z;
                const d = Math.hypot(dx, dz), minD = ob.r + bd.r;
                if (d < minD) {
                  const nx = d > 0.001 ? dx / d : (Math.random() < 0.5 ? 1 : -1);
                  const nz = d > 0.001 ? dz / d : 0;
                  bd.x = ob.x + nx * (minD + 0.04);
                  bd.z = ob.z + nz * (minD + 0.04);
                  const vn = bd.vx * nx + bd.vz * nz;
                  if (vn < 0) {
                    bd.vx -= 1.85 * vn * nx;
                    bd.vz -= 1.85 * vn * nz;
                  }
                  if (Math.abs(nx) < 0.28) bd.vx += (bd.x >= ob.x ? 1 : -1) * 5.2;
                  bd.vy = Math.max(bd.vy, 3.8);
                  this.spawnParticles(bd.x - nx * bd.r, ob.y + 0.6, bd.z - nz * bd.r, [1, 0.88, 0.28], 4, 5, 0.20, 0.4);
                }
              }
            } else if (ob.kind === 'piston') {
              const angP = this.simTime * ob.speed * obsMult + ob.phase;
              const px = ob.x + Math.sin(angP) * ob.amp;
              const pvx = Math.cos(angP) * ob.amp * ob.speed * obsMult;
              const hx = ob.sx * 0.5, hy = ob.sy * 0.5, hz = ob.sz * 0.5;
              const cx = fgClamp(bd.x, px - hx, px + hx);
              const cy = fgClamp(bd.y, ob.y - hy, ob.y + hy);
              const cz = fgClamp(bd.z, ob.z - hz, ob.z + hz);
              let dx = bd.x - cx, dy = bd.y - cy, dz = bd.z - cz;
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 < bd.r * bd.r) {
                let nx = 0, ny = 0, nz = 0;
                if (d2 > 0.0001) {
                  const d = Math.sqrt(d2);
                  nx = dx / d; ny = dy / d; nz = dz / d;
                  bd.x = cx + nx * (bd.r + 0.03);
                  bd.y = cy + ny * (bd.r + 0.03);
                  bd.z = cz + nz * (bd.r + 0.03);
                } else {
                  const penX = hx + bd.r - Math.abs(bd.x - px);
                  const penY = hy + bd.r - Math.abs(bd.y - ob.y);
                  const penZ = hz + bd.r - Math.abs(bd.z - ob.z);
                  if (penX <= penY && penX <= penZ) {
                    nx = bd.x >= px ? 1 : -1;
                    bd.x = px + nx * (hx + bd.r + 0.03);
                  } else if (penY <= penZ) {
                    ny = bd.y >= ob.y ? 1 : -1;
                    bd.y = ob.y + ny * (hy + bd.r + 0.03);
                  } else {
                    nz = bd.z >= ob.z ? 1 : -1;
                    bd.z = ob.z + nz * (hz + bd.r + 0.03);
                  }
                }
                const rvx = (bd.vx * bSpdM) - pvx, rvy = bd.vy, rvz = bd.vz * bSpdM;
                const rvn = rvx * nx + rvy * ny + rvz * nz;
                if (rvn < 0) {
                  bd.vx = (bd.vx - (1.65 * rvn * nx) / bSpdM) + (pvx * 0.35) / bSpdM;
                  bd.vy = Math.max(bd.vy - 1.5 * rvn * ny, 2.8);
                  bd.vz = bd.vz - (1.65 * rvn * nz) / bSpdM;
                }
                if (nz < -0.5) {
                  bd.vx += (bd.x >= px ? 1 : -1) * 4.2;
                  bd.vy = Math.max(bd.vy, 3.6);
                }
                this.spawnParticles(cx, cy, cz, [1, 0.55, 0.25], 3, 4.5, 0.18, 0.35);
              }
            } else if (ob.kind === 'sweeper' || ob.kind === 'hammer' || ob.kind === 'fan4') {
              // Central pillar collision
              if (bd.y - bd.r < ob.y + 1.35 && bd.y + bd.r > ob.y - 1.35) {
                const pdx = bd.x - ob.x, pdz = bd.z - ob.z;
                const pDist = Math.hypot(pdx, pdz);
                const pMin = (ob.kind === 'fan4' ? 0.75 : 0.58) + bd.r;
                if (pDist < pMin) {
                  const nx = pDist > 0.001 ? pdx / pDist : 1, nz = pDist > 0.001 ? pdz / pDist : 0;
                  bd.x = ob.x + nx * (pMin + 0.03);
                  bd.z = ob.z + nz * (pMin + 0.03);
                  const vn = bd.vx * nx + bd.vz * nz;
                  if (vn < 0) { bd.vx -= 1.7 * vn * nx; bd.vz -= 1.7 * vn * nz; }
                  if (Math.abs(nx) < 0.3) bd.vx += (bd.x >= ob.x ? 1 : -1) * 4.5;
                }
              }
              // Rotating blade(s) collision
              if (bd.y - bd.r < ob.y + 0.45 && bd.y + bd.r > ob.y - 0.45) {
                const omega = ob.speed * obsMult;
                const baseAng = this.simTime * omega + ob.phase;
                const bladeAngles = ob.kind === 'fan4' ? [baseAng, baseAng + Math.PI * 0.5] : [baseAng];
                const armMin = bd.r + 0.38;
                for (const ang of bladeAngles) {
                  const bx = Math.cos(ang), bz = Math.sin(ang);
                  const relX = bd.x - ob.x, relZ = bd.z - ob.z;
                  const proj = fgClamp(relX * bx + relZ * bz, -ob.len * 0.5, ob.len * 0.5);
                  const cx = ob.x + bx * proj, cz = ob.z + bz * proj;
                  const dx = bd.x - cx, dz = bd.z - cz;
                  const d = Math.hypot(dx, dz);
                  if (d < armMin) {
                    const nx = d > 0.001 ? dx / d : -bz;
                    const nz = d > 0.001 ? dz / d : bx;
                    bd.x = cx + nx * (armMin + 0.03);
                    bd.z = cz + nz * (armMin + 0.03);
                    const armVx = -bz * proj * omega, armVz = bx * proj * omega;
                    const rvx = (bd.vx * bSpdM) - armVx, rvz = (bd.vz * bSpdM) - armVz;
                    const rvn = rvx * nx + rvz * nz;
                    if (rvn < 0) {
                      bd.vx -= (1.75 * rvn * nx) / bSpdM;
                      bd.vz -= (1.75 * rvn * nz) / bSpdM;
                    }
                    bd.vy = Math.max(bd.vy, 3.2);
                    this.spawnParticles(cx, ob.y + 0.2, cz, [1, 0.4, 0.72], 3, 5, 0.18, 0.38);
                    break;
                  }
                }
              }
            }
          }
        }

        // Spin boulder visually according to actual roll velocity
        bd.rotX = (bd.rotX || 0) + (bd.vz * bSpdM * dt) / (bd.r || 1.5);
        bd.rotZ = (bd.rotZ || 0) - (bd.vx * bSpdM * dt) / (bd.r || 1.5);

        // Anti-stuck nudge & respawn
        if (Math.abs(bd.vz) < 1.2) bd.stuckT = (bd.stuckT || 0) + dt;
        else bd.stuckT = 0;
        if (bd.stuckT > 1.3 && bd.stuckT <= 3.5) {
          bd.vx += (bd.x >= 0 ? -7.5 : 7.5);
          bd.vy = Math.max(bd.vy, 5.5);
          bd.stuckT = 0.4;
        }
        if (bd.z > despawnZ || bd.y < -6 || bd.stuckT > 3.5) {
          bd.x = fgLerp(minX + 1.2, maxX - 1.2, Math.random());
          bd.y = bd.spawnY !== undefined ? bd.spawnY : 33.2;
          bd.z = bd.spawnZ !== undefined ? bd.spawnZ : -196;
          bd.vx = (Math.random() - 0.5) * 3.5;
          bd.vy = 0;
          bd.vz = (this.roundType === 'slimeclimb' ? 13.5 : 15.5) + Math.random() * 4.5;
          bd.stuckT = 0;
        }
      }

      // Boulder-vs-Boulder elastic collisions!
      for (let i = 0; i < this.boulders.length; i++) {
        const a = this.boulders[i];
        for (let j = i + 1; j < this.boulders.length; j++) {
          const b = this.boulders[j];
          const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
          const minD = a.r + b.r;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > 0.0001 && d2 < minD * minD) {
            const d = Math.sqrt(d2);
            const nx = dx / d, ny = dy / d, nz = dz / d;
            const overlap = (minD - d) * 0.5;
            a.x -= nx * overlap; a.y -= ny * overlap; a.z -= nz * overlap;
            b.x += nx * overlap; b.y += ny * overlap; b.z += nz * overlap;
            const rvx = b.vx - a.vx, rvy = b.vy - a.vy, rvz = b.vz - a.vz;
            const vn = rvx * nx + rvy * ny + rvz * nz;
            if (vn < 0) {
              const imp = -0.86 * vn;
              a.vx -= imp * nx; a.vy -= imp * ny; a.vz -= imp * nz;
              b.vx += imp * nx; b.vy += imp * ny; b.vz += imp * nz;
            }
          }
        }
      }
    }

    // Update every Bean with AUTHENTIC FALL GUYS MOVEMENT!
    for (const b of this.beans) {
      if (b.qualified || b.eliminated) continue;
      const isRemotePose = (this.netRole === 'HOST' && b.isHuman && !b.isMe && b.peerCid && this.peerInputs.get(b.peerCid)?.hasPose);
      if (isRemotePose) {
        this.applyRemoteHumanPose(b, this.peerInputs.get(b.peerCid), dt, cfg);
      } else {
        this.stepBeanLocal(b, dt, cfg, diffMult, obsMult, false);
      }
      // Slime Fall (Permanent elimination on Hex-A-Gone, Jump Showdown, AND Slime Climb!)
      if (b.y < this.slimeY) {
        this.releaseGrab(b, false);
        this.spawnParticles(b.x, this.slimeY + 0.4, b.z, [1.0, 0.36, 0.74], 12, 7.5, 0.28, 0.7);
        if (this.roundType === 'hexagone' || this.roundType === 'jumpclub' || this.roundType === 'slimeclimb') {
          b.eliminated = true;
          this.elimCount++;
          this.addFeed(`💥 ${b.name} est tombé dans la slime !`, 'elim');
          if (b.isMe) {
            FGSFX.playSplash();
            if (this.netRole === 'SOLO') this.finishRound(false, false);
          } else if (b.peerCid && window.CS_BRIDGE) {
            window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'splash' });
          }
        } else if (!isRemotePose) {
          const cp = this.checkpoints[b.cpIdx] || { x: 0, y: 1.5, z: 0 };
          b.x = cp.x + (Math.random() - 0.5) * 4; b.y = cp.y + 1.5; b.z = cp.z;
          b.vx = b.vy = b.vz = 0; b.stunT = 0.20; b.tumbleT = 0; b.diveState = 0; b.diveT = 0; b.canDive = true; b.climbT = 0;
          if (b.isMe) FGSFX.playSplash();
          else if (b.peerCid && window.CS_BRIDGE) window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'splash' });
        }
      }

      // Finish line / Crown capture
      if (this.isRaceRound(this.roundType) && b.z <= this.finishZ) {
        b.qualified = true;
        this.releaseGrab(b, false);
        this.qualCount++;
        this.spawnConfetti(b.x, b.y + 1.6, b.z, b.isHuman ? 48 : 16);
        this.addFeed(`🎉 ${b.name} est qualifié (#${this.qualCount}) !`, 'qual');
        if (b.isMe) {
          FGSFX.playQualified();
          if (this.netRole === 'SOLO') this.finishRound(true, false);
        } else if (b.peerCid && window.CS_BRIDGE) {
          window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'qual' });
        }
        const humansStillRunning = this.beans.some(h => h.isHuman && !h.qualified && !h.eliminated);
        if (this.qualCount >= this.qualTarget || (!humansStillRunning && this.netRole === 'HOST')) {
          this.finishRound(this.me ? this.me.qualified : false, false);
        }
      } else if (this.roundType === 'mountain' && this.crown && !this.crown.taken) {
        const dc = Math.hypot(b.x - this.crown.x, (b.y + 0.9) - this.crown.y, b.z - this.crown.z);
        const reach = b.grabHold ? 2.85 : 2.40;
        if (dc < reach) {
          this.crown.taken = true;
          b.qualified = true;
          this.qualCount = 1;
          this.finishRound(b.isMe, true, b.name);
        }
      }
    }

    // Bean-to-Bean Soft Bouncy Crowd Collisions + Authentic Head-Bonk Bounce!
    for (let i = 0; i < this.beans.length; i++) {
      const a = this.beans[i];
      if (a.qualified || a.eliminated || a.climbT > 0) continue;
      for (let j = i + 1; j < this.beans.length; j++) {
        const b = this.beans[j];
        if (b.qualified || b.eliminated || b.climbT > 0) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d < 0.88) {
          if (a.vy < -2.2 && a.y > b.y + 0.95 && a.y < b.y + 1.75) {
            a.vy = 7.6; a.onGround = false; a.canDive = true; a.squash = 1.24; b.squash = 0.68;
            if (a.isMe) FGSFX.playJump();
            continue;
          } else if (b.vy < -2.2 && b.y > a.y + 0.95 && b.y < a.y + 1.75) {
            b.vy = 7.6; b.onGround = false; b.canDive = true; b.squash = 1.24; a.squash = 0.68;
            if (b.isMe) FGSFX.playJump();
            continue;
          }
        }
        if (Math.abs(a.y - b.y) > 1.15) continue;
        if (d > 0.001 && d < 1.00) {
          const ov = (1.00 - d) * 0.5;
          const nx = dx / d, nz = dz / d;
          a.x -= nx * ov; a.z -= nz * ov; b.x += nx * ov; b.z += nz * ov;
          const pushA = b.diveState === 1 ? 4.8 : 2.1;
          const pushB = a.diveState === 1 ? 4.8 : 2.1;
          a.vx -= nx * pushA; a.vz -= nz * pushA; b.vx += nx * pushB; b.vz += nz * pushB;
        }
      }
    }

    // =========================================================================
    // TEAM MODES SIMULATION: Fall Ball (Foot 2v2), Tail Tag & Power Paint
    // =========================================================================
    const emitTeamBanner = (main, subTxt, dur, feed, cls, sfx) => {
      this.showBanner(main, subTxt, dur);
      if (feed) this.addFeed(feed, cls || 'qual');
      if (sfx === 'qual') FGSFX.playQualified();
      else if (sfx === 'grab') FGSFX.playGrab();
      else if (sfx === 'boing') FGSFX.playBoing();
      if (this.netRole === 'HOST' && window.CS_BRIDGE) {
        window.CS_BRIDGE.broadcastHubEvent({ type: 'FG_EVENT', sub: 'BANNER', main, subTxt, dur, feed, cls, sfx });
      }
    };
    const endTeamRound = (winTeam) => {
      const isFinalTeam = (this.showMode === 'teamshow' && this.roundIdx + 1 >= this.roundSeq.length);
      for (const b of this.beans) b.qualified = (b.team === winTeam);
      const myWon = this.me ? (this.me.team === winTeam) : false;
      this.finishRound(myWon, isFinalTeam, '', {
        winTeam, blue: this.teamScores.blue, pink: this.teamScores.pink
      });
    };

    // Safety respawn if a bean ever glitches off a team arena
    if (this.isTeamRound(this.roundType)) {
      for (const b of this.beans) {
        if (b.y < -3.5) {
          b.x = (Math.random() - 0.5) * 8;
          b.y = 2.5;
          b.z = b.team === 'pink' ? -11 : 11;
          b.vx = b.vy = b.vz = 0;
          b.tumbleT = 0; b.diveState = 0;
        }
      }
    }

    if (this.roundType === 'fallball' && this.phase === 'PLAY') {
      // Drop a Golden Bonus Ball (+2 pts!) at 30s remaining if not yet spawned
      if (this.timer <= 30 && !this.goldBallSpawned && !this.overtime) {
        this.goldBallSpawned = true;
        this.balls.push({
          x: (Math.random() - 0.5) * 4, y: 14, z: 0, vx: (Math.random() - 0.5) * 3, vy: 0, vz: (Math.random() - 0.5) * 3,
          r: 2.15, rotX: 0, rotZ: 0, gold: true, scored: false
        });
        emitTeamBanner('⭐ BALLON D\'OR !', 'IL VAUT +2 BUTS !', 1.9, '⭐ Un Ballon d\'Or (+2 pts) tombe au centre !', 'qual', 'boing');
      }

      if (this.goalResetT > 0) {
        this.goalResetT -= dt;
        if (this.goalResetT <= 0 && this.balls.length === 0) {
          this.balls.push({
            x: (Math.random() - 0.5) * 2, y: 12, z: 0, vx: (Math.random() - 0.5) * 2, vy: 0, vz: (Math.random() - 0.5) * 2,
            r: 2.05, rotX: 0, rotZ: 0, gold: false, scored: false
          });
        }
      }

      for (let bi = this.balls.length - 1; bi >= 0; bi--) {
        const bl = this.balls[bi];
        const bSteps = 3, sdt = dt / bSteps;
        for (let s = 0; s < bSteps; s++) {
          bl.vy -= 22.0 * sdt;
          bl.vx *= Math.pow(0.76, sdt);
          bl.vz *= Math.pow(0.76, sdt);
          bl.x += bl.vx * sdt;
          bl.y += bl.vy * sdt;
          bl.z += bl.vz * sdt;
          // Floor bounce
          if (bl.y - bl.r < 0.02) {
            bl.y = bl.r + 0.02;
            if (bl.vy < -2.2) bl.vy = -bl.vy * 0.62;
            else bl.vy = 0;
          }
          // Side walls (X = ±18.5)
          const maxX = 18.4 - bl.r;
          if (bl.x < -maxX) { bl.x = -maxX; bl.vx = Math.abs(bl.vx) * 0.78 + 1.0; }
          if (bl.x >  maxX) { bl.x =  maxX; bl.vx = -Math.abs(bl.vx) * 0.78 - 1.0; }
          // Back walls (Z = ±27.9) EXCEPT inside the 11m goal mouth (|x| < 5.3)
          const inGoalMouth = Math.abs(bl.x) < 5.35 && bl.y < 6.0;
          const maxZ = 27.9 - bl.r;
          if (!inGoalMouth) {
            if (bl.z < -maxZ) { bl.z = -maxZ; bl.vz = Math.abs(bl.vz) * 0.78 + 1.0; }
            if (bl.z >  maxZ) { bl.z =  maxZ; bl.vz = -Math.abs(bl.vz) * 0.78 - 1.0; }
          }
          // Bean-vs-Ball kicks & power dive-shots!
          for (const b of this.beans) {
            if (b.eliminated) continue;
            const dx = bl.x - b.x, dy = bl.y - (b.y + 0.85), dz = bl.z - b.z;
            const d = Math.hypot(dx, dy, dz);
            const minD = bl.r + 0.68;
            if (d < minD && d > 0.001) {
              const nx = dx / d, ny = dy / d, nz = dz / d;
              bl.x += nx * (minD - d);
              bl.y = Math.max(bl.r + 0.02, bl.y + ny * (minD - d) * 0.5);
              bl.z += nz * (minD - d);
              const isPower = (b.diveState === 1 || !b.onGround);
              const kickSpd = isPower ? 21.5 : 13.5;
              const hLen = Math.hypot(nx, nz) || 1;
              bl.vx = (nx / hLen) * kickSpd + b.vx * 0.55;
              bl.vz = (nz / hLen) * kickSpd + b.vz * 0.55;
              bl.vy = Math.max(bl.vy, isPower ? 8.8 : 4.2);
              this.spawnParticles(bl.x - nx * bl.r, bl.y, bl.z - nz * bl.r, bl.gold ? [1, 0.88, 0.2] : [1, 1, 1], isPower ? 10 : 5, 7, 0.24, 0.45);
              if (b.isMe) {
                FGSFX.playBoing();
                if (isPower) this.camShake = 0.16;
              } else if (b.peerCid && window.CS_BRIDGE) {
                window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'boing' });
              }
            }
          }
        }
        bl.rotX += (bl.vz * dt) / (bl.r || 2);
        bl.rotZ -= (bl.vx * dt) / (bl.r || 2);
        // Goal detection! (-Z = Pink goal -> Blue scores; +Z = Blue goal -> Pink scores)
        if (Math.abs(bl.x) < 5.5 && (bl.z < -28.6 || bl.z > 28.6)) {
          const scorer = bl.z < -28.6 ? 'blue' : 'pink';
          const pts = bl.gold ? 2 : 1;
          this.teamScores[scorer] += pts;
          if (this.me && this.me.team === scorer && window.ARCADE_HUB && window.ARCADE_HUB.bumpChallenge) {
            window.ARCADE_HUB.bumpChallenge('fg_goals', 1);
          }
          this.spawnConfetti(bl.x, 3.0, bl.z, 75);
          this.camShake = 0.32;
          const lbl = scorer === 'blue' ? '🔵 BUT BLEU !' : '🩷 BUT ROSE !';
          const sub = `${pts > 1 ? '⭐ BALLON D\'OR (+2) • ' : ''}Score : 🔵 ${this.teamScores.blue} — ${this.teamScores.pink} 🩷`;
          emitTeamBanner(lbl, sub, 2.0, `${lbl} (${this.teamScores.blue} - ${this.teamScores.pink})`, 'qual', 'qual');
          this.balls.splice(bi, 1);
          if (this.overtime) {
            endTeamRound(scorer);
            break;
          }
          if (this.balls.length === 0) this.goalResetT = 1.6;
        }
      }
      // Ball-vs-Ball collisions
      for (let i = 0; i < this.balls.length; i++) {
        for (let j = i + 1; j < this.balls.length; j++) {
          const a = this.balls[i], b = this.balls[j];
          const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
          const d = Math.hypot(dx, dy, dz), minD = a.r + b.r;
          if (d > 0.001 && d < minD) {
            const nx = dx / d, ny = dy / d, nz = dz / d, ov = (minD - d) * 0.5;
            a.x -= nx * ov; a.y -= ny * ov; a.z -= nz * ov;
            b.x += nx * ov; b.y += ny * ov; b.z += nz * ov;
            const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
            if (vn < 0) {
              const imp = -0.9 * vn;
              a.vx -= imp * nx; a.vy -= imp * ny; a.vz -= imp * nz;
              b.vx += imp * nx; b.vy += imp * ny; b.vz += imp * nz;
            }
          }
        }
      }
    } else if (this.roundType === 'tailtag' && this.phase === 'PLAY') {
      // 🦊 Tail Tag: +1 pt/sec per held tail + Steal enemy tails on Grab or Dive!
      for (const b of this.beans) {
        if (b.tailCd > 0) b.tailCd = Math.max(0, b.tailCd - dt);
        if (b.hasTail && b.team) {
          this.teamScoreRaw[b.team] += dt;
        }
      }
      for (const thief of this.beans) {
        if (thief.hasTail || thief.eliminated) continue;
        const tryingSteal = thief.grabHold || thief.grabT > 0 || thief.diveState === 1;
        if (!tryingSteal) continue;
        for (const victim of this.beans) {
          if (!victim.hasTail || victim.team === thief.team || victim.tailCd > 0) continue;
          const d = Math.hypot(victim.x - thief.x, victim.y - thief.y, victim.z - thief.z);
          if (d < 2.05) {
            victim.hasTail = false;
            thief.hasTail = true;
            thief.tailCd = 0.85;
            this.teamScoreRaw[thief.team] += 5;
            this.spawnParticles(thief.x, thief.y + 1.0, thief.z, [1.0, 0.72, 0.16], 16, 8, 0.28, 0.65);
            const tTag = thief.team === 'blue' ? '🔵' : '🩷';
            this.addFeed(`🦊 ${tTag} ${thief.name} a volé la queue de ${victim.name} (+5 pts) !`, 'qual');
            if (thief.isMe || victim.isMe) {
              FGSFX.playGrab();
              this.camShake = 0.2;
              this.showBanner(thief.isMe ? '🦊 QUEUE VOLÉE !' : '😱 QUEUE PERDUE !', thief.isMe ? '+5 PTS POUR TON ÉQUIPE !' : 'RATTRAPE-LE VITE !', 1.2);
            } else if (this.netRole === 'HOST' && window.CS_BRIDGE) {
              if (thief.peerCid) window.CS_BRIDGE.sendToPeerEvent(thief.peerCid, { type: 'FG_EVENT', sub: 'BANNER', main: '🦊 QUEUE VOLÉE !', subTxt: '+5 PTS POUR TON ÉQUIPE !', dur: 1.2, sfx: 'grab' });
              if (victim.peerCid) window.CS_BRIDGE.sendToPeerEvent(victim.peerCid, { type: 'FG_EVENT', sub: 'BANNER', main: '😱 QUEUE PERDUE !', subTxt: 'RATTRAPE-LE VITE !', dur: 1.2, sfx: 'bonk' });
            }
            break;
          }
        }
      }
      this.teamScores.blue = Math.floor(this.teamScoreRaw.blue);
      this.teamScores.pink = Math.floor(this.teamScoreRaw.pink);
    } else if (this.roundType === 'powerpaint' && this.phase === 'PLAY') {
      // 🎨 Power Paint: Step to flip tile, Dive-Slide for 3×3 paint burst!
      for (const pt of this.paintTiles) if (pt.popT > 0) pt.popT = Math.max(0, pt.popT - dt);
      for (const b of this.beans) {
        if (!b.team || b.eliminated) continue;
        const ownCode = b.team === 'blue' ? 1 : 2;
        const col = b.team === 'blue' ? [0.22, 0.78, 1.0] : [1.0, 0.34, 0.70];
        if (b.diveState === 0) b._divePainted = false;
        const doBurst = (b.diveState === 2 && !b._divePainted);
        if (doBurst) {
          b._divePainted = true;
          this.spawnParticles(b.x, 0.4, b.z, col, 16, 8.5, 0.32, 0.6);
          if (b.isMe) { FGSFX.playBoing(); this.camShake = 0.14; }
          else if (b.peerCid && window.CS_BRIDGE) window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'boing' });
        }
        if (b.y < 1.15 || doBurst) {
          const rad = doBurst ? 4.35 : 1.72;
          for (const pt of this.paintTiles) {
            if (Math.abs(b.x - pt.x) <= rad && Math.abs(b.z - pt.z) <= rad) {
              if (pt.owner !== ownCode) {
                pt.owner = ownCode;
                pt.popT = 0.28;
                if (!doBurst) this.spawnParticles(pt.x, 0.35, pt.z, col, 4, 4.5, 0.22, 0.35);
              }
            }
          }
        }
      }
      let bc = 0, pc = 0;
      for (const pt of this.paintTiles) { if (pt.owner === 1) bc++; else if (pt.owner === 2) pc++; }
      this.teamScores.blue = bc;
      this.teamScores.pink = pc;
    } else if (this.roundType === 'hoopdaisy' && this.phase === 'PLAY') {
      // ⭕ HOOP DAISY: Jump or dive through glowing rings (+1 pt normal, +5 pts Gold!)
      for (const hp of this.hoops) {
        hp.rot += dt * (hp.gold ? 2.6 : 1.4);
        if (hp.cd > 0) { hp.cd = Math.max(0, hp.cd - dt); continue; }
        for (const b of this.beans) {
          if (!b.team || b.eliminated) continue;
          const d = Math.hypot(b.x - hp.x, (b.y + 0.9) - hp.y, b.z - hp.z);
          if (d < hp.r + 0.42) {
            const pts = hp.gold ? 5 : 1;
            this.teamScores[b.team] += pts;
            this.spawnConfetti(hp.x, hp.y, hp.z, hp.gold ? 65 : 22);
            if (b.isMe) {
              FGSFX.playQualified();
              if (hp.gold) this.camShake = 0.25;
              if (window.ARCADE_HUB && window.ARCADE_HUB.bumpChallenge) window.ARCADE_HUB.bumpChallenge('fg_hoops', pts);
            } else if (b.peerCid && window.CS_BRIDGE) {
              window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'qual' });
            }
            if (hp.gold) {
              const tTag = b.team === 'blue' ? '🔵' : '🩷';
              emitTeamBanner('⭐ ANNEAU D\'OR (+5) !', `${tTag} ${b.name} marque +5 PTS !`, 1.7, `⭐ ${tTag} ${b.name} traverse l'Anneau d'Or (+5 pts) !`, 'qual', 'qual');
            }
            // Respawn ring at a fresh arena spot!
            const spots = [
              [-12, 4.6, -12], [12, 4.6, 12], [-12, 4.6, 12], [12, 4.6, -12],
              [0, 4.4, 0], [-7.2, 4.6, 0], [7.2, 4.6, 0], [0, 4.5, -12.5], [0, 4.5, 12.5],
              [-14, 2.2, 0], [14, 2.2, 0], [-5.5, 2.2, -7.5], [5.5, 2.2, 7.5]
            ];
            const pick = spots[Math.floor(Math.random() * spots.length)];
            hp.x = pick[0] + (Math.random() - 0.5) * 2.4;
            hp.y = pick[1];
            hp.z = pick[2] + (Math.random() - 0.5) * 2.4;
            hp.cd = 0.45;
            break;
          }
        }
      }
    }

    // ⚖️ SEE SAW PHYSICAL TORQUE & LATERAL SLOPE SLIDING!
    if (this.seesaws.length && this.phase === 'PLAY') {
      for (const ss of this.seesaws) {
        let torque = -ss.tilt * 1.45; // gentle restoring spring toward flat
        for (const b of this.beans) {
          if (b.eliminated || !b.onGround) continue;
          if (Math.abs(b.x - ss.x) <= ss.sx * 0.52 && Math.abs(b.z - ss.z) <= ss.sz * 0.54) {
            const surfY = ss.y + ss.sy * 0.5 + (b.x - ss.x) * Math.tan(-ss.tilt);
            if (Math.abs(b.y - surfY) < 0.85) {
              // Weight on right (+x) tilts right side down (+tilt)
              torque += (b.x - ss.x) * 0.24;
              // Steep seesaw causes realistic lateral slide!
              if (Math.abs(ss.tilt) > 0.13) {
                b.vx += Math.sin(ss.tilt) * 16.5 * dt;
              }
            }
          }
        }
        ss.angVel = (ss.angVel + torque * dt) * Math.pow(0.28, dt);
        ss.tilt = fgClamp(ss.tilt + ss.angVel * dt, -0.54, 0.54);
        if (Math.abs(ss.tilt) >= 0.539) ss.angVel *= -0.2;
      }
    }

    // Survival & Slime Climb completion checks
    if ((this.roundType === 'hexagone' || this.roundType === 'jumpclub') && this.phase === 'PLAY') {
      const alive = this.beans.filter(b => !b.eliminated);
      const aliveHumans = alive.filter(b => b.isHuman);
      if (alive.length <= this.qualTarget || aliveHumans.length === 0) {
        for (const a of alive) a.qualified = true;
        this.finishRound(this.me ? !this.me.eliminated : false, false);
      }
    } else if (this.roundType === 'slimeclimb' && this.phase === 'PLAY') {
      const running = this.beans.filter(b => !b.eliminated && !b.qualified);
      const humansRunning = running.filter(b => b.isHuman);
      if (running.length === 0 || (humansRunning.length === 0 && this.netRole === 'HOST')) {
        this.finishRound(this.me ? this.me.qualified : false, false);
      }
    }
    if (this.timer <= 0 && this.phase === 'PLAY') {
      if (this.isTeamRound(this.roundType)) {
        if (this.roundType === 'fallball' && this.teamScores.blue === this.teamScores.pink) {
          if (!this.overtime) {
            this.overtime = true;
            emitTeamBanner('⚡ PROLONGATION !', 'BUT EN OR — LE PROCHAIN BUT GAGNE !', 2.2, '⚡ Égalité ! Prolongation But en Or !', 'qual', 'boing');
          }
        } else {
          let winTeam = this.teamScores.blue >= this.teamScores.pink ? 'blue' : 'pink';
          if (this.roundType === 'tailtag' && this.teamScores.blue === this.teamScores.pink) {
            const bt = this.beans.filter(b => b.team === 'blue' && b.hasTail).length;
            const pt2 = this.beans.filter(b => b.team === 'pink' && b.hasTail).length;
            winTeam = bt >= pt2 ? 'blue' : 'pink';
          }
          endTeamRound(winTeam);
        }
      } else {
        const surv = (this.roundType === 'hexagone' || this.roundType === 'jumpclub');
        this.finishRound(this.me ? (surv ? !this.me.eliminated : this.me.qualified) : false, false);
      }
    }

    this.updateSpectatorUI();
    this.broadcastHostState(dt);
    this.updateHud();
  },

  stepBeanLocal(b, dt, cfg, diffMult, obsMult, isClientLocal) {
    b.diveCd = Math.max(0, b.diveCd - dt);
    b.stunT = Math.max(0, b.stunT - dt);
    b.boostT = Math.max(0, b.boostT - dt);
    b.emoteT = Math.max(0, b.emoteT - dt);
    b.dustCd = Math.max(0, b.dustCd - dt);
    b.squash = fgLerp(b.squash, 1.0, fgClamp(dt * 11, 0, 1));

    if (b.tumbleT > 0) {
      b.tumbleT = Math.max(0, b.tumbleT - dt);
      b.tumbleRot += dt * 13.5;
      if (b.tumbleT === 0) {
        b.tumbleRot = 0;
        b.squash = 1.20;
        if (b.onGround) b.canDive = true;
      }
    } else {
      b.tumbleRot = fgLerp(b.tumbleRot, 0, fgClamp(dt * 16, 0, 1));
    }

    // Ledge Mantle / Auto-Climb smooth interpolation!
    if (b.climbT > 0) {
      b.climbT = Math.max(0, b.climbT - dt);
      const u = 1 - b.climbT / Math.max(0.01, b.climbDur);
      const ease = u * u * (3 - 2 * u);
      b.x = fgLerp(b.climbSX, b.climbEX, ease);
      b.z = fgLerp(b.climbSZ, b.climbEZ, ease);
      b.y = fgLerp(b.climbSY, b.climbEY, Math.pow(u, 0.65)) + Math.sin(u * Math.PI) * 0.24;
      b.vx = 0; b.vy = 0; b.vz = 0;
      b.onGround = (b.climbT <= 0);
      if (b.climbT <= 0) {
        b.y = b.climbEY;
        b.onGround = true;
        b.canDive = true;
        b.squash = 0.80;
        const fx = Math.sin(b.yaw), fz = -Math.cos(b.yaw);
        b.vx = fx * 4.5; b.vz = fz * 4.5;
      }
      return;
    }

    // 3-Stage Fall Guys Dive State Machine
    if (b.diveState > 0) {
      b.diveT = Math.max(0, b.diveT - dt);
      if (b.diveState === 1) {
        if (b.onGround) { b.diveState = 2; b.diveT = 0.34; }
        else if (b.diveT <= 0) { b.diveState = 3; b.diveT = 0.16; }
      } else if (b.diveState === 2) {
        b.vx *= Math.pow(0.055, dt);
        b.vz *= Math.pow(0.055, dt);
        if (b.onGround && b.dustCd <= 0 && Math.hypot(b.vx, b.vz) > 3.2) {
          b.dustCd = 0.08;
          this.spawnParticles(b.x, b.y + 0.12, b.z, [1, 0.96, 0.88], 1, 2.8, 0.14, 0.28);
        }
        if (b.diveT <= 0) {
          b.diveState = 3;
          b.diveT = 0.18;
          b.squash = 1.18;
        }
      } else if (b.diveState === 3) {
        if (b.diveT <= 0) {
          b.diveState = 0;
          if (b.onGround) b.canDive = true;
        }
      }
    }

    // Read Controls (Local Player, P2P Friend, or Smart Bot AI across all 8 XL rounds!)
    let moveX = 0, moveZ = 0, wantJump = false, wantDive = false;
    if (b.isMe) {
      let fwd = 0, side = 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) fwd += 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) fwd -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) side += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) side -= 1;
      const fx = Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
      const rx = Math.cos(this.camYaw), rz = Math.sin(this.camYaw);
      moveX = fx * fwd + rx * side;
      moveZ = fz * fwd + rz * side;
      if (this.jumpBuf > 0) wantJump = true;
      if (this.diveBuf > 0) wantDive = true;
      b.grabHold = !!(this.keys['KeyE'] || this.lmbGrab);
    } else if (b.isHuman && b.peerCid) {
      const inp = this.peerInputs.get(b.peerCid);
      if (inp) {
        moveX = inp.mx || 0; moveZ = inp.mz || 0;
        wantJump = !!inp.jump; inp.jump = false;
        wantDive = !!inp.dive; inp.dive = false;
        b.grabHold = !!inp.grabHold;
        if (inp.skin && FG_SKINS[inp.skin]) b.skin = inp.skin;
        if (inp.em) { this.triggerEmote(b, inp.em); inp.em = 0; }
      }
    } else {
      b.grabHold = false;
      if (this.roundType === 'hexagone') {
        let bestT = null, bestSc = -1e9;
        for (const t of this.hexTiles) {
          if (t.state === 'GONE' || Math.abs(t.y - (b.y - 0.7)) > 2.6) continue;
          const d = Math.hypot(t.x - b.x, t.z - b.z);
          const sc = (t.state === 'SOLID' ? 14 : 1) - d * 1.15;
          if (sc > bestSc) { bestSc = sc; bestT = t; }
        }
        if (bestT) { moveX = bestT.x - b.x; moveZ = bestT.z - b.z; }
        if (b.onGround && Math.random() < dt * 2.0) wantJump = true;
      } else if (this.roundType === 'jumpclub' && this.jumpClub) {
        const aCur = Math.atan2(b.z, b.x);
        const wantR = 9.5 + Math.sin(this.simTime * 0.6 + b.aiSeed) * 3.0;
        const tx = Math.cos(aCur + 0.3) * wantR, tz = Math.sin(aCur + 0.3) * wantR;
        moveX = tx - b.x; moveZ = tz - b.z;
        const pAng = ((aCur % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const beamThreat = (ang) => {
          const bAng = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          let d1 = Math.abs(bAng - pAng); if (d1 > Math.PI) d1 = Math.PI * 2 - d1;
          let d2 = Math.abs(((bAng + Math.PI) % (Math.PI * 2)) - pAng); if (d2 > Math.PI) d2 = Math.PI * 2 - d2;
          return Math.min(d1, d2);
        };
        let minD = beamThreat(this.jumpClub.angLow);
        if (this.jumpClub.hasMid) minD = Math.min(minD, beamThreat(this.jumpClub.angMid));
        if (minD < 0.42 && b.onGround && Math.random() < 0.78 * Math.min(1.15, diffMult)) wantJump = true;
      } else if (this.roundType === 'doordash') {
        let targetX = b.aiLane * 0.85, targetZ = this.finishZ - 4;
        const nextRow = this.doors.filter(d => d.z < b.z + 1 && d.z > b.z - 24);
        const openDoor = nextRow.find(d => d.broken);
        if (openDoor) { targetX = openDoor.x; }
        else if (b.z < -185 && b.z > -202) { targetX = Math.round(b.x / 6.5) * 6.5; }
        else if (b.z <= -202) { targetX = b.x < 0 ? -4.2 : 4.2; }
        moveX = targetX - b.x; moveZ = targetZ - b.z;
        if (b.onGround && Math.random() < dt * 0.9) wantJump = true;
      } else if (this.roundType === 'tiptoe') {
        let targetX = 0, targetZ = this.finishZ - 4;
        if (b.z <= -118) {
          // Jump-Dive across the final gap!
          targetX = fgClamp(b.x, -7, 7);
          if (b.z <= -122.5 && b.onGround) wantJump = true;
          if (b.z <= -124.5 && !b.onGround && b.canDive) wantDive = true;
        } else {
          // Look at next row of Tip Toe tiles ahead
          const ahead = this.tipTiles.filter(t => t.state !== 'BROKEN' && t.z < b.z - 2.0 && t.z > b.z - 14.0);
          const rev = ahead.find(t => t.state === 'REVEALED');
          if (rev) {
            targetX = rev.x; targetZ = rev.z - 2.0;
          } else if (ahead.length) {
            const realTile = ahead.find(t => t.isReal);
            const pickTile = (realTile && Math.random() < 0.35 * diffMult) ? realTile : ahead[(b.id + Math.floor(this.simTime * 0.5)) % ahead.length];
            targetX = pickTile.x; targetZ = pickTile.z - 1.5;
          }
        }
        moveX = targetX - b.x; moveZ = targetZ - b.z;
        if (b.onGround && Math.random() < dt * 0.75) wantJump = true;
      } else if (this.roundType === 'whirligig') {
        const targetZ = this.finishZ - 4;
        let targetX = b.aiLane * 0.55 + Math.sin(this.simTime * 0.9 + b.aiSeed) * 2.2;
        if (b.z < -62 && b.z > -90) {
          const mp = this.platforms.find(p => p.moveAmp && p.z < b.z + 2 && p.z > b.z - 16);
          if (mp) targetX = mp.x;
          if (b.onGround && Math.random() < dt * 2.2) wantJump = true;
        } else if (b.z < -124 && b.z > -172) {
          targetX = (b.id % 3 === 0 ? -8.6 : (b.id % 3 === 1 ? 0 : 8.6));
        } else if (b.z <= -180) {
          targetX = fgClamp(Math.sin(this.simTime + b.aiSeed) * 3.0, -4.5, 4.5);
          if (b.z < -226 && b.z > -233) targetX = 0;
        }
        moveX = targetX - b.x; moveZ = targetZ - b.z;
        if (b.onGround && Math.random() < dt * 1.15) wantJump = true;
      } else if (this.roundType === 'slimeclimb') {
        const targetZ = this.finishZ - 4;
        let targetX = Math.sin(this.simTime * 1.1 + b.aiSeed) * 3.2;
        if (b.z < -56 && b.z > -94) targetX = fgClamp(Math.sin(this.simTime * 1.4 + b.aiSeed) * 3.4, -4.2, 4.2);
        else if (b.z < -130 && b.z > -159) targetX = (b.id % 2 === 0 ? -4.4 : 4.4);
        else if (b.z <= -159) targetX = fgClamp(Math.sin(this.simTime * 1.2 + b.aiSeed) * 4.5, -5.5, 5.5);
        moveX = targetX - b.x; moveZ = targetZ - b.z;
        if (b.onGround && Math.random() < dt * 1.2) wantJump = true;
      } else if (this.roundType === 'fallball') {
        // ⚽ Smart Fall Ball AI: attackers line up behind the ball toward enemy goal; 1 defender guards own half
        const goalZ = b.team === 'blue' ? -29.5 : 29.5;
        const ownZ  = b.team === 'blue' ?  22.0 : -22.0;
        let bestBall = null, bestD = 1e9;
        for (const bl of this.balls) {
          const d = Math.hypot(bl.x - b.x, bl.z - b.z) * (bl.gold ? 0.72 : 1.0);
          if (d < bestD) { bestD = d; bestBall = bl; }
        }
        if (bestBall) {
          const isKeeper = (b.id % 2 === 1) && ((b.team === 'blue' && bestBall.z < 2) || (b.team === 'pink' && bestBall.z > -2));
          if (isKeeper) {
            const tx = fgClamp(bestBall.x * 0.55, -5.0, 5.0);
            const tz = fgLerp(ownZ, bestBall.z, 0.25);
            moveX = tx - b.x; moveZ = tz - b.z;
          } else {
            const gdx = 0 - bestBall.x, gdz = goalZ - bestBall.z;
            const gl = Math.hypot(gdx, gdz) || 1;
            // Position 2.2m behind ball relative to enemy goal so bots shoot toward enemy goal!
            const ax = bestBall.x - (gdx / gl) * 2.1;
            const az = bestBall.z - (gdz / gl) * 2.1;
            const distToApproach = Math.hypot(ax - b.x, az - b.z);
            const distToBall = Math.hypot(bestBall.x - b.x, bestBall.z - b.z);
            const behindBall = ((b.team === 'blue' && b.z > bestBall.z + 0.5) || (b.team === 'pink' && b.z < bestBall.z - 0.5));
            if (behindBall && distToBall < 5.5) {
              moveX = bestBall.x - b.x; moveZ = bestBall.z - b.z;
              if (distToBall < 3.6 && b.canDive && Math.random() < dt * 6.5 * diffMult) wantDive = true;
            } else if (distToApproach > 1.2) {
              moveX = ax - b.x; moveZ = az - b.z;
            } else {
              moveX = bestBall.x - b.x; moveZ = bestBall.z - b.z;
            }
          }
        } else {
          moveX = -b.x; moveZ = (b.team === 'blue' ? 8 : -8) - b.z;
        }
      } else if (this.roundType === 'tailtag') {
        // 🦊 Smart Tail Tag AI: chasers hunt nearest enemy with tail & grab/dive; carriers flee & juke!
        if (!b.hasTail) {
          let prey = null, bestD = 1e9;
          for (const o of this.beans) {
            if (!o.hasTail || o.team === b.team || o.eliminated) continue;
            const d = Math.hypot(o.x - b.x, o.z - b.z);
            if (d < bestD) { bestD = d; prey = o; }
          }
          if (prey) {
            moveX = prey.x - b.x; moveZ = prey.z - b.z;
            if (bestD < 2.6) b.grabHold = true;
            if (bestD < 3.2 && bestD > 1.3 && b.canDive && Math.random() < dt * 2.4 * diffMult) wantDive = true;
            if (prey.y > b.y + 1.0 && b.onGround && Math.random() < dt * 2.0) wantJump = true;
          }
        } else {
          let fx = 0, fz = 0;
          for (const o of this.beans) {
            if (o.hasTail || o.team === b.team || o.eliminated) continue;
            const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz) || 1;
            const w = 1 / (d * d + 2);
            fx += (dx / d) * w; fz += (dz / d) * w;
          }
          // Soft steer back from arena walls so carriers loop cleanly around the stadium
          if (b.x > 14) fx -= 0.14; if (b.x < -14) fx += 0.14;
          if (b.z > 14) fz -= 0.14; if (b.z < -14) fz += 0.14;
          fx += Math.cos(this.simTime * 0.8 + b.aiSeed) * 0.04;
          fz += Math.sin(this.simTime * 0.8 + b.aiSeed) * 0.04;
          moveX = fx; moveZ = fz;
          if (b.onGround && Math.random() < dt * 1.4) wantJump = true;
        }
      } else if (this.roundType === 'hoopdaisy') {
        // ⭕ Smart Hoop Daisy AI: chase nearest golden (priority) or normal hoop & jump/dive through it!
        let bestH = null, bestSc = 1e9;
        for (const hp of this.hoops) {
          const d = Math.hypot(hp.x - b.x, hp.z - b.z) * (hp.gold ? 0.45 : 1.0);
          if (d < bestSc) { bestSc = d; bestH = hp; }
        }
        if (bestH) {
          moveX = bestH.x - b.x; moveZ = bestH.z - b.z;
          const hd = Math.hypot(moveX, moveZ);
          if (hd < 4.5 && bestH.y > b.y + 1.2 && b.onGround) wantJump = true;
          if (hd < 3.4 && !b.onGround && b.canDive && Math.random() < dt * 5.0 * diffMult) wantDive = true;
        }
      } else if (this.roundType === 'seesaw') {
        // ⚖️ Smart See Saw AI: aim toward the center/high side of the next seesaw to avoid sliding off!
        let targetX = Math.sin(this.simTime * 0.9 + b.aiSeed) * 2.2;
        for (const ss of this.seesaws) {
          if (b.z > ss.z - ss.sz * 0.6 && b.z < ss.z + 11.5) {
            targetX = ss.x - Math.sign(ss.tilt || 1) * Math.min(3.5, Math.abs(ss.tilt) * 8.0);
            break;
          }
        }
        moveX = targetX - b.x; moveZ = (this.finishZ - 5) - b.z;
        if (b.onGround && Math.random() < dt * 1.35) wantJump = true;
      } else if (this.roundType === 'powerpaint') {
        // 🎨 Smart Power Paint AI: target nearest enemy or neutral tile and dive-burst into clusters!
        const myCode = b.team === 'blue' ? 1 : 2;
        const oppCode = myCode === 1 ? 2 : 1;
        let bestTile = null, bestSc = -1e9;
        for (const pt of this.paintTiles) {
          if (pt.owner === myCode) continue;
          const d = Math.hypot(pt.x - b.x, pt.z - b.z);
          const sc = (pt.owner === oppCode ? 6.5 : 3.5) - d + Math.sin(pt.id + b.aiSeed) * 1.2;
          if (sc > bestSc) { bestSc = sc; bestTile = pt; }
        }
        if (bestTile) {
          moveX = bestTile.x - b.x; moveZ = bestTile.z - b.z;
          const d = Math.hypot(moveX, moveZ);
          if (d < 4.2 && b.canDive && b.onGround && Math.random() < dt * 1.15 * diffMult) wantDive = true;
        }
      } else {
        const targetZ = this.finishZ - 4;
        let targetX = b.aiLane * 0.5 + Math.sin(this.simTime * 0.9 + b.aiSeed) * 2.5;
        if (this.roundType === 'course') {
          if (b.z < -160 && b.z > -196) {
            const mp = this.platforms.find(p => p.moveAmp && p.z < b.z + 2 && p.z > b.z - 14);
            if (mp) targetX = mp.x;
            if (b.onGround && Math.random() < dt * 2.4) wantJump = true;
          } else if (b.z < -204 && b.z > -242) {
            targetX = (b.id % 3 === 0 ? -7.4 : (b.id % 3 === 1 ? 0 : 7.4));
          }
        } else if (this.roundType === 'mountain') {
          targetX = Math.sin(this.simTime * 1.2 + b.aiSeed) * 5.2;
          if (b.z < -194) targetX = 0;
        }
        moveX = targetX - b.x; moveZ = targetZ - b.z;
        if (b.onGround && Math.random() < dt * 1.05) wantJump = true;
        if (this.roundType === 'mountain' && b.z < -202 && !b.onGround && b.canDive) wantDive = true;
      }
    }

    const ml = Math.hypot(moveX, moveZ);
    const nx = ml > 0.05 ? moveX / ml : 0;
    const nz = ml > 0.05 ? moveZ / ml : 0;
    b.wantMoveX = nx; b.wantMoveZ = nz;

    if (wantDive) this.triggerDive(b, nx, nz);

    // Authentic Fall Guys Running, Turning, Snap-Pivot Skid, and Air Control!
    const isBeingGrabbed = this.beans.some(o => o.grabbedId === b.id);
    const boostMult = b.boostT > 0 ? 1.48 : 1.0;
    const grabMult = (b.grabHold ? (b.grabbedId >= 0 ? 0.56 : 0.80) : 1.0) * (isBeingGrabbed ? 0.54 : 1.0);
    const recMult = b.diveState === 3 ? 0.64 : 1.0;
    const maxSpd = (b.isHuman ? 11.2 : (10.2 * diffMult)) * boostMult * grabMult * recMult;

    let yawDelta = 0;
    if (b.stunT <= 0 && b.tumbleT <= 0 && (b.diveState === 0 || b.diveState === 3)) {
      if (ml > 0.05) {
        const targetYaw = Math.atan2(nx, -nz);
        const turnRate = b.onGround ? 15.0 : 6.5;
        const prevYaw = b.yaw;
        b.yaw = fgLerpAngle(b.yaw, targetYaw, fgClamp(turnRate * dt, 0, 1));
        yawDelta = fgAngleDiff(prevYaw, b.yaw) / Math.max(0.001, dt);

        const curSpd = Math.hypot(b.vx, b.vz);
        const alignDot = curSpd > 0.5 ? (b.vx * nx + b.vz * nz) / curSpd : 1;
        if (b.onGround && curSpd > 5.0 && alignDot < -0.25 && b.dustCd <= 0) {
          b.dustCd = 0.16;
          this.spawnParticles(b.x, b.y + 0.12, b.z, [1, 1, 1], 3, 2.8, 0.15, 0.30);
        }
        const accel = b.onGround ? (alignDot < -0.2 ? 62.0 : 42.0) : 16.5;
        const tvx = nx * maxSpd, tvz = nz * maxSpd;
        const dvx = tvx - b.vx, dvz = tvz - b.vz;
        const dl = Math.hypot(dvx, dvz);
        const maxDelta = accel * dt;
        if (dl <= maxDelta) { b.vx = tvx; b.vz = tvz; }
        else { b.vx += (dvx / dl) * maxDelta; b.vz += (dvz / dl) * maxDelta; }

        if (b.onGround && b.dustCd <= 0 && curSpd > 7.2) {
          b.dustCd = 0.20;
          this.spawnParticles(b.x, b.y + 0.1, b.z, b.boostT > 0 ? [0.3, 0.95, 1.0] : [1, 1, 1], 1, 2.2, 0.14, 0.30);
        }
      } else if (b.onGround) {
        const curSpd = Math.hypot(b.vx, b.vz);
        const brake = 55.0 * dt;
        if (curSpd <= brake) { b.vx = 0; b.vz = 0; }
        else { const s = (curSpd - brake) / curSpd; b.vx *= s; b.vz *= s; }
      } else {
        const airDrag = Math.pow(0.76, dt);
        b.vx *= airDrag; b.vz *= airDrag;
      }
    } else if (b.diveState === 2 && ml > 0.05) {
      b.vx += nx * 4.0 * dt;
      b.vz += nz * 4.0 * dt;
    } else if (b.tumbleT > 0 && b.onGround) {
      b.vx *= Math.pow(0.18, dt);
      b.vz *= Math.pow(0.18, dt);
    }

    this.updateBeanGrab(b, dt);

    if (b.onGround) {
      b.coyote = 0.14;
      b.airTime = 0;
    } else {
      b.coyote = Math.max(0, b.coyote - dt);
      b.airTime += dt;
    }

    const canJumpNow = (b.coyote > 0) && b.stunT <= 0 && b.tumbleT <= 0 && (b.diveState === 0 || (b.diveState === 3 && b.diveT < 0.10));
    if (wantJump && canJumpNow) {
      this.releaseGrab(b, false);
      b.diveState = 0; b.diveT = 0; b.canDive = true;
      b.vy = 11.9; b.onGround = false; b.coyote = 0; b.squash = 1.32;
      if (b.isMe) { FGSFX.playJump(); this.jumpBuf = 0; }
    }

    const hSpd = Math.hypot(b.vx, b.vz);
    const wantLeanFwd = (b.onGround && b.diveState === 0 && b.tumbleT <= 0) ? fgClamp(hSpd / 11.5, 0, 1) * 0.22 : (b.grabHold ? 0.18 : 0);
    const wantLeanSide = (b.onGround && b.diveState === 0) ? fgClamp(-yawDelta * 0.032, -0.26, 0.26) : 0;
    b.leanFwd = fgLerp(b.leanFwd, wantLeanFwd, fgClamp(dt * 12, 0, 1));
    b.leanSide = fgLerp(b.leanSide, wantLeanSide, fgClamp(dt * 10, 0, 1));
    const targetPitch = (b.diveState === 1) ? 1.36 : (b.diveState === 2 ? 1.48 : (b.diveState === 3 ? (b.diveT / 0.18) * 1.1 : 0));
    b.divePitch = fgLerp(b.divePitch, targetPitch, fgClamp(dt * 18, 0, 1));
    if (b.onGround && hSpd > 0.45 && b.diveState === 0) b.stepPhase += hSpd * dt * 1.45;
    else if (!b.onGround && b.diveState === 0 && b.tumbleT <= 0) b.stepPhase += dt * 15.0;

    // Sub-stepped solid movement (zero under-map clipping!)
    const maxDisp = Math.max(Math.abs(b.vx * dt), Math.abs(b.vy * dt), Math.abs(b.vz * dt));
    const steps = Math.max(2, Math.min(8, Math.ceil(maxDisp / 0.22)));
    const sdt = dt / steps;
    for (let si = 0; si < steps; si++) this.moveBeanSolid(b, sdt);

    // Interactive Trampolines & Turbo Speed Boost Pads!
    for (const pad of this.pads) {
      if (pad.kind === 'bounce') {
        if (Math.hypot(b.x - pad.x, b.z - pad.z) < pad.r + 0.45 && Math.abs(b.y - pad.y) < 1.1 && b.vy <= 6) {
          b.vy = pad.boostY;
          b.vz = Math.min(b.vz, pad.boostZ);
          b.onGround = false; b.canDive = true; b.diveState = 0; b.diveT = 0;
          b.squash = 1.42;
          this.spawnParticles(pad.x, pad.y + 0.3, pad.z, [0.3, 1.0, 0.7], 12, 7, 0.24, 0.55);
          if (b.isMe) { FGSFX.playBoing(); this.camFov = 70; }
          else if (b.peerCid && window.CS_BRIDGE) window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'boing' });
        }
      } else if (pad.kind === 'boost') {
        if (Math.abs(b.x - pad.x) < pad.sx * 0.5 + 0.3 && Math.abs(b.z - pad.z) < pad.sz * 0.5 + 0.3 && Math.abs(b.y - pad.y) < 1.1) {
          if (b.boostT < 0.2) {
            if (b.isMe) { FGSFX.playBoost(); this.camFov = 68; }
            else if (b.peerCid && window.CS_BRIDGE) window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'boost' });
          }
          b.boostT = 0.85;
          b.vz = Math.min(b.vz, -15.5);
        }
      }
    }

    // Jump Showdown XL Rotating Beams (2 or 3 beams!)
    if (this.jumpClub) {
      const hitBeam = (ang, by, hitRad, knock) => {
        const bx = Math.cos(ang), bz = Math.sin(ang);
        const proj = fgClamp(b.x * bx + b.z * bz, -this.jumpClub.r, this.jumpClub.r);
        const cx = bx * proj, cz = bz * proj;
        if (Math.hypot(b.x - cx, b.z - cz) < hitRad && Math.abs((b.y + 0.55) - by) < 0.72) {
          const tx = -bz * Math.sign(knock), tz = bx * Math.sign(knock);
          const rLen = Math.hypot(b.x, b.z) || 1;
          this.triggerTumble(b, 0.52, tx * Math.abs(knock) + (b.x / rLen) * 6.5, 6.4, tz * Math.abs(knock) + (b.z / rLen) * 6.5);
          this.spawnParticles(b.x, b.y + 0.7, b.z, [1, 0.9, 0.25], 10, 7, 0.24, 0.5);
          if (b.isMe) { FGSFX.playBonk(); this.camShake = 0.26; }
          else if (b.peerCid && window.CS_BRIDGE) window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'bonk' });
        }
      };
      hitBeam(this.jumpClub.angLow, 0.62, 0.86, 15.8);
      hitBeam(this.jumpClub.angHigh, 2.35, 1.05, -14.2);
      if (this.jumpClub.hasMid) hitBeam(this.jumpClub.angMid, 0.62, 0.86, -15.8);
    }

    // Obstacles collisions (scaled by obsMult difficulty!)
    for (const ob of this.obstacles) {
      if (ob.kind === 'bumper') {
        const dx = b.x - ob.x, dz = b.z - ob.z, d = Math.hypot(dx, dz);
        if (d < ob.r + 0.55 && Math.abs((b.y + 0.7) - ob.y) < 2.2) {
          const nx = dx / (d || 1), nz = dz / (d || 1);
          b.x = ob.x + nx * (ob.r + 0.58); b.z = ob.z + nz * (ob.r + 0.58);
          b.vx = nx * 13.8; b.vz = nz * 13.8; b.vy = Math.max(b.vy, 5.2); b.squash = 0.72; b.canDive = true;
          this.spawnParticles(b.x, b.y + 0.8, b.z, [1, 0.88, 0.25], 8, 6, 0.22, 0.45);
          if (b.isMe) { FGSFX.playBonk(); this.camShake = 0.18; }
          else if (b.peerCid && window.CS_BRIDGE) window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'bonk' });
        }
      } else if (ob.kind === 'sweeper' || ob.kind === 'hammer' || ob.kind === 'fan4') {
        const baseAng = this.simTime * ob.speed * obsMult + ob.phase;
        const bladeAngles = ob.kind === 'fan4' ? [baseAng, baseAng + Math.PI * 0.5] : [baseAng];
        for (const ang of bladeAngles) {
          const bx = Math.cos(ang), bz = Math.sin(ang);
          const relX = b.x - ob.x, relZ = b.z - ob.z;
          const proj = fgClamp(relX * bx + relZ * bz, -ob.len * 0.5, ob.len * 0.5);
          const cx = ob.x + bx * proj, cz = ob.z + bz * proj;
          if (Math.hypot(b.x - cx, b.z - cz) < 0.92 && Math.abs((b.y + 0.6) - ob.y) < 1.15) {
            const tx = -bz * Math.sign(ob.speed), tz = bx * Math.sign(ob.speed);
            const kb = ob.kind === 'hammer' ? 17.5 : 15.8;
            this.triggerTumble(b, 0.48, tx * kb, 6.9, tz * kb);
            this.spawnParticles(b.x, b.y + 0.8, b.z, [1, 0.4, 0.7], 10, 7, 0.24, 0.5);
            if (b.isMe) { FGSFX.playBonk(); this.camShake = 0.24; }
            else if (b.peerCid && window.CS_BRIDGE) window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'bonk' });
            break;
          }
        }
      } else if (ob.kind === 'piston') {
        const px = ob.x + Math.sin(this.simTime * ob.speed * obsMult + ob.phase) * ob.amp;
        const hx = ob.sx * 0.5 + 0.45, hz = ob.sz * 0.5 + 0.45;
        if (Math.abs(b.x - px) < hx && Math.abs(b.z - ob.z) < hz && Math.abs(b.y - (ob.y - ob.sy * 0.5)) < ob.sy + 0.6) {
          const push = b.x >= px ? 1 : -1;
          b.x = px + push * (hx + 0.12);
          this.triggerTumble(b, 0.36, push * 13.8, 4.8, b.vz * 0.5);
          if (b.isMe) { FGSFX.playBonk(); this.camShake = 0.18; }
        }
      }
    }

    if (this.boulders.length) {
      for (const bd of this.boulders) {
        const d = Math.hypot(b.x - bd.x, (b.y + 0.7) - bd.y, b.z - bd.z);
        if (d < bd.r + 0.58) {
          const nx = (b.x - bd.x) / (d || 1), nz = (b.z - bd.z) / (d || 1);
          this.triggerTumble(b, 0.56, nx * 13.0, 6.6, Math.max(10.0, nz * 14.0));
          this.spawnParticles(b.x, b.y + 0.8, b.z, [1, 0.35, 0.45], 10, 7, 0.26, 0.5);
          if (b.isMe) { FGSFX.playBonk(); this.camShake = 0.28; }
        }
      }
    }

    if (this.checkpoints.length > 1) {
      for (let ci = b.cpIdx + 1; ci < this.checkpoints.length; ci++) {
        if (b.z <= this.checkpoints[ci].z + 2) {
          b.cpIdx = ci;
          if (b.isMe) { FGSFX.playCheckpoint(); this.showBanner('CHECKPOINT ✓', 'CONTINUE !', 0.9); }
          else if (b.peerCid && window.CS_BRIDGE) window.CS_BRIDGE.sendToPeerEvent(b.peerCid, { type: 'FG_EVENT', sub: 'SFX', kind: 'cp' });
        }
      }
    }

    if (isClientLocal && b.y < this.slimeY && this.roundType !== 'hexagone' && this.roundType !== 'jumpclub' && this.roundType !== 'slimeclimb') {
      this.releaseGrab(b, false);
      this.spawnParticles(b.x, this.slimeY + 0.4, b.z, [1.0, 0.36, 0.74], 12, 7.5, 0.28, 0.7);
      const cp = this.checkpoints[b.cpIdx] || { x: 0, y: 1.5, z: 0 };
      b.x = cp.x + (Math.random() - 0.5) * 4; b.y = cp.y + 1.5; b.z = cp.z;
      b.vx = b.vy = b.vz = 0; b.stunT = 0.20; b.tumbleT = 0; b.diveState = 0; b.diveT = 0; b.canDive = true; b.climbT = 0;
      FGSFX.playSplash();
    }
  },

  applyRemoteHumanPose(b, inp, dt, cfg) {
    if (!inp) return;
    b.x = fgClamp(inp.x, -95, 95);
    b.y = fgClamp(inp.y, -28, 95);
    b.z = fgClamp(inp.z, -330, 65);
    b.vx = fgClamp(inp.vx || 0, -45, 45);
    b.vy = fgClamp(inp.vy || 0, -45, 45);
    b.vz = fgClamp(inp.vz || 0, -45, 45);
    b.yaw = inp.yaw || b.yaw;
    const fl = inp.fl || 0;
    b.onGround = !!(fl & 1);
    b.diveState = inp.ds !== undefined ? inp.ds : ((fl & 2) ? 1 : 0);
    b.diveT = b.diveState > 0 ? 0.2 : 0;
    b.grabHold = !!(fl & 4);
    b.tumbleT = (fl & 32) ? 0.25 : 0;
    b.climbT = (fl & 64) ? 0.15 : 0;
    if (inp.skin && FG_SKINS[inp.skin]) b.skin = inp.skin;
    if (inp.em) { this.triggerEmote(b, inp.em); inp.em = 0; }
    const hSpd = Math.hypot(b.vx, b.vz);
    if (b.onGround && hSpd > 0.45 && b.diveState === 0) b.stepPhase += hSpd * dt * 1.45;
    else if (!b.onGround && b.diveState === 0 && b.tumbleT <= 0) b.stepPhase += dt * 15.0;
    b.divePitch = fgLerp(b.divePitch, b.diveState > 0 ? 1.40 : 0, fgClamp(dt * 16, 0, 1));
    if (b.tumbleT > 0) b.tumbleRot += dt * 13; else b.tumbleRot = fgLerp(b.tumbleRot, 0, fgClamp(dt * 12, 0, 1));
    b.emoteT = Math.max(0, b.emoteT - dt);
    b.squash = fgLerp(b.squash, 1.0, fgClamp(dt * 10, 0, 1));
    // Host-authoritative shared world interactions at remote human position (doors, Tip Toe, Hex-A-Gone, checkpoints)
    for (const d of this.doors) {
      if (d.broken || !d.isReal) continue;
      if (b.y < d.y + d.sy * 0.5 && b.y + 1.62 > 0 && Math.abs(b.x - d.x) < d.sx * 0.5 + 0.55 && Math.abs(b.z - d.z) < d.sz * 0.5 + 0.75) {
        d.broken = true;
        this.spawnParticles(d.x, d.y, d.z, d.col, 16, 10, 0.42, 0.9);
      }
    }
    for (const tt of this.tipTiles) {
      if (tt.state === 'BROKEN') continue;
      const top = tt.y + tt.sy * 0.5;
      if (Math.abs(b.x - tt.x) <= tt.sx * 0.5 + 0.32 && Math.abs(b.z - tt.z) <= tt.sz * 0.5 + 0.32 && Math.abs(b.y - top) < 0.75) {
        if (tt.isReal && tt.state === 'HIDDEN') tt.state = 'REVEALED';
        else if (!tt.isReal) { tt.state = 'BROKEN'; this.spawnParticles(tt.x, top, tt.z, [0.75, 0.94, 1.0], 12, 7, 0.3, 0.65); }
      }
    }
    if (b.onGround) {
      for (const t of this.hexTiles) {
        if (t.state !== 'SOLID') continue;
        if (Math.hypot(b.x - t.x, b.z - t.z) <= t.r + 0.36 && Math.abs(b.y - (t.y + 0.28)) < 0.65) {
          t.state = 'SHAKING'; t.t = cfg.hex;
        }
      }
    }
    if (this.checkpoints.length > 1) {
      for (let ci = b.cpIdx + 1; ci < this.checkpoints.length; ci++) {
        if (b.z <= this.checkpoints[ci].z + 2) b.cpIdx = ci;
      }
    }
  },

  updateSpectatorUI() {
    const sb = document.getElementById('fgSpecBar');
    if (!sb) return;
    if (this.phase === 'PLAY' && this.me && (this.me.qualified || this.me.eliminated)) {
      let target = this.beans.find(b => b.id === this.specIdx && !b.eliminated && !b.qualified);
      if (!target) {
        target = this.beans.find(b => b.isHuman && !b.eliminated && !b.qualified) || this.beans.find(b => !b.eliminated && !b.qualified);
        this.specIdx = target ? target.id : -1;
      }
      if (target) {
        sb.classList.add('open');
        const sn = document.getElementById('fgSpecName');
        if (sn) sn.textContent = `👁 SPECTATEUR : ${target.name} ${this.me.qualified ? '(Tu es qualifié !)' : '(Éliminé)'}`;
        return;
      }
    }
    sb.classList.remove('open');
  },

  broadcastHostState(dt) {
    if (this.netRole !== 'HOST' || !window.CS_BRIDGE) return;
    this.netAcc += dt;
    if (this.netAcc < 0.04) return;
    this.netAcc = 0;
    const bArr = this.beans.map(b => [
      b.id, +b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2),
      +b.vx.toFixed(1), +b.vz.toFixed(1), +b.yaw.toFixed(2),
      (b.onGround ? 1 : 0) | (b.diveState > 0 ? 2 : 0) | (b.grabHold ? 4 : 0) | (b.qualified ? 8 : 0) | (b.eliminated ? 16 : 0) | (b.tumbleT > 0 ? 32 : 0) | (b.climbT > 0 ? 64 : 0) | (b.hasTail ? 128 : 0),
      b.skin, b.emoteT > 0 ? b.emote : 0
    ]);
    let hx = '';
    for (let i = 0; i < this.hexTiles.length; i++) {
      const s = this.hexTiles[i].state;
      hx += (s === 'SHAKING' ? '1' : (s === 'GONE' ? '2' : '0'));
    }
    let tt = '';
    for (let i = 0; i < this.tipTiles.length; i++) {
      const s = this.tipTiles[i].state;
      tt += (s === 'REVEALED' ? '1' : (s === 'BROKEN' ? '2' : '0'));
    }
    let dr = '';
    for (let i = 0; i < this.doors.length; i++) dr += this.doors[i].broken ? '1' : '0';
    let pt = '';
    for (let i = 0; i < this.paintTiles.length; i++) pt += String(this.paintTiles[i].owner || 0);
    const bl = this.balls.length ? this.balls.map(o => [+o.x.toFixed(2), +o.y.toFixed(2), +o.z.toFixed(2), +o.vx.toFixed(1), +o.vz.toFixed(1), o.gold ? 1 : 0]) : undefined;
    const bd = this.boulders.length ? this.boulders.map(o => [+o.x.toFixed(1), +o.y.toFixed(1), +o.z.toFixed(1)]) : undefined;
    const ja = this.jumpClub
      ? (this.jumpClub.hasMid ? [+this.jumpClub.angLow.toFixed(3), +this.jumpClub.angHigh.toFixed(3), +this.jumpClub.angMid.toFixed(3)] : [+this.jumpClub.angLow.toFixed(3), +this.jumpClub.angHigh.toFixed(3)])
      : undefined;
    const ts = this.isTeamRound(this.roundType) ? [this.teamScores.blue, this.teamScores.pink] : undefined;
    const hp = this.hoops.length ? this.hoops.map(h => [+h.x.toFixed(1), +h.y.toFixed(1), +h.z.toFixed(1), h.gold ? 1 : 0]) : undefined;
    const ss = this.seesaws.length ? this.seesaws.map(s => +s.tilt.toFixed(3)) : undefined;
    window.CS_BRIDGE.broadcastFgState({
      _fg: 1, ph: this.phase, t: +this.timer.toFixed(1), st: +this.simTime.toFixed(2),
      sy: +this.slimeY.toFixed(2),
      qc: this.qualCount, qt: this.qualTarget, ct: this.crown ? this.crown.taken : false,
      ts, ot: this.overtime ? 1 : 0, bl, pt: pt || undefined, hp, ss,
      b: bArr, hx: hx || undefined, tt: tt || undefined, dr: dr || undefined, bd, ja
    });
  },

  updateHud() {
    const mm = Math.floor(this.timer / 60), ss = Math.floor(this.timer % 60);
    document.getElementById('fgTopCenter').textContent = this.overtime ? '⚡ BUT EN OR' : `${String(mm).padStart(2,'0')}:${String(ss).padStart(2,'0')}`;
    if (this.isTeamRound(this.roundType)) {
      const myTeamLbl = (this.me && this.me.team === 'pink') ? '🩷 ÉQUIPE ROSE' : '🔵 ÉQUIPE BLEUE';
      if (this.roundType === 'fallball') {
        document.getElementById('fgQualBox').textContent = `⚽ 🔵 BLEUS ${this.teamScores.blue}  —  ${this.teamScores.pink} ROSES 🩷`;
        document.getElementById('fgPosBox').textContent = this.overtime ? '⚡ PROLONGATION !' : myTeamLbl;
      } else if (this.roundType === 'hoopdaisy') {
        document.getElementById('fgQualBox').textContent = `⭕ 🔵 ${this.teamScores.blue} PTS  —  ${this.teamScores.pink} PTS 🩷`;
        document.getElementById('fgPosBox').textContent = `${myTeamLbl} • OR = +5 PTS`;
      } else if (this.roundType === 'tailtag') {
        const bTails = this.beans.filter(b => b.team === 'blue' && b.hasTail).length;
        const pTails = this.beans.filter(b => b.team === 'pink' && b.hasTail).length;
        document.getElementById('fgQualBox').textContent = `🦊 🔵 ${this.teamScores.blue} pts (${bTails}🦊)  —  (${pTails}🦊) ${this.teamScores.pink} pts 🩷`;
        document.getElementById('fgPosBox').textContent = (this.me && this.me.hasTail) ? `🦊 TU AS UNE QUEUE !` : `${myTeamLbl} • CHASSE !`;
      } else {
        document.getElementById('fgQualBox').textContent = `🎨 🔵 ${this.teamScores.blue} DALLES  —  ${this.teamScores.pink} DALLES 🩷`;
        document.getElementById('fgPosBox').textContent = `${myTeamLbl} • PLONGE = 3×3`;
      }
    } else if (this.roundType === 'hexagone' || this.roundType === 'jumpclub') {
      const alive = this.beans.filter(b => !b.eliminated).length;
      document.getElementById('fgQualBox').textContent = `EN VIE : ${alive} (OBJ. ${this.qualTarget})`;
      document.getElementById('fgPosBox').textContent = `RESTANTS : ${alive}`;
    } else if (this.roundType === 'slimeclimb') {
      const alive = this.beans.filter(b => !b.eliminated).length;
      document.getElementById('fgQualBox').textContent = `QUALIFIÉS : ${this.qualCount}/${this.qualTarget} • 🌊 SLIME ${this.slimeY.toFixed(1)}m`;
      const sorted = [...this.beans].filter(b => !b.eliminated).sort((a, b) => a.z - b.z);
      const pos = this.me && !this.me.eliminated ? sorted.indexOf(this.me) + 1 : alive;
      document.getElementById('fgPosBox').textContent = `#${pos} / ${alive} EN VIE`;
    } else if (this.roundType === 'mountain') {
      document.getElementById('fgQualBox').textContent = `FINALE • 1 COURONNE 👑`;
      const sorted = [...this.beans].sort((a, b) => a.z - b.z);
      const pos = this.me ? sorted.indexOf(this.me) + 1 : 1;
      document.getElementById('fgPosBox').textContent = `#${pos} / ${this.beans.length}`;
    } else {
      document.getElementById('fgQualBox').textContent = `QUALIFIÉS : ${this.qualCount} / ${this.qualTarget}`;
      const sorted = [...this.beans].sort((a, b) => a.z - b.z);
      const pos = this.me ? sorted.indexOf(this.me) + 1 : 1;
      document.getElementById('fgPosBox').textContent = `#${pos} / ${this.beans.length}`;
    }
    const pf = document.getElementById('fgProgFill');
    if (pf && this.me && (this.isRaceRound(this.roundType) || this.roundType === 'mountain')) {
      const pct = fgClamp(((this.startZ - this.me.z) / Math.max(1, this.startZ - this.finishZ)) * 100, 0, 100);
      pf.style.width = `${pct.toFixed(1)}%`;
    }
  },

  drawBean(R, b) {
    const sk = FG_SKINS[b.skin] || FG_SKINS.pink;
    let bodyCol = sk.body;
    if (sk.rainbow) {
      const h = this.simTime * 2.8 + b.id;
      bodyCol = [0.55 + 0.45 * Math.sin(h), 0.55 + 0.45 * Math.sin(h + 2.1), 0.55 + 0.45 * Math.sin(h + 4.2)];
    }
    const spd = Math.hypot(b.vx, b.vz);
    const isDiving = (b.divePitch || 0) > 0.25 || b.diveState > 0;
    const isTumbling = (b.tumbleT || 0) > 0.01;
    const isClimbing = (b.climbT || 0) > 0.01;
    const isGrabbing = !!(b.grabHold || b.grabT > 0);
    const isAir = !b.onGround && !isDiving && !isTumbling && !isClimbing;

    const stepS = Math.sin(b.stepPhase || 0);
    const stepC = Math.cos(b.stepPhase || 0);
    const runAmp = b.onGround && !isDiving && !isTumbling ? fgClamp(spd / 9.5, 0, 1) : 0;
    const waddle = stepS * 0.24 * runAmp;
    const runBob = Math.abs(stepC) * 0.075 * runAmp;
    const grabShake = (b.grabbedId >= 0) ? Math.sin(this.simTime * 48) * 0.05 : 0;

    // Combine forward run lean + smooth dive/belly-slide pitch + full 360° ragdoll tumble!
    const bodyPitch = isTumbling ? (b.tumbleRot || 0) : ((b.divePitch || 0) + (b.leanFwd || 0) + (isClimbing ? 0.35 : 0));
    const bodyRoll  = isTumbling ? (b.tumbleRot || 0) * 0.55 : (waddle * 0.55 + (b.leanSide || 0));
    const spinExtra = (b.emote === 2 && b.emoteT > 0) ? (this.simTime * 12) : 0;
    const ry = -b.yaw + spinExtra;
    const sinY = Math.sin(b.yaw), cosY = Math.cos(b.yaw);
    const fx = sinY, fz = -cosY, rx = cosY, rz = sinY;
    const sqY = b.squash || 1.0, sqXZ = 1 / Math.sqrt(Math.max(0.5, sqY));
    const diveFrac = fgClamp((b.divePitch || 0) / 1.45, 0, 1);
    const by = b.y + fgLerp(0.86 * sqY + runBob, 0.46, diveFrac) + (isTumbling ? 0.14 : 0);

    // Only draw fallback shadow disc in Perf mode when real-time 2048px shadows are disabled
    if (!R.shadowPass && (!R.shadowReady || fgStats.gfx === 'perf')) {
      const fl = this.sampleFloorY(b.x, b.z, b.y + 0.5);
      if (fl.y > -50) R.cyl(b.x, fl.y + 0.03, b.z, 0, 0, 0, 0.96, 0.03, 0.96, [0.08, 0.06, 0.18], 0.24, 0);
    }

    // Chubby Squash & Stretch Bean Torso
    const bx = b.x + rx * grabShake, bz = b.z + rz * grabShake;
    R.sph(bx, by, bz, bodyPitch, ry, bodyRoll, 0.96 * sqXZ, 1.38 * sqY, 0.88 * sqXZ, bodyCol, 1, 0.72);
    R.sph(bx + fx * 0.22, by - 0.06, bz + fz * 0.22, bodyPitch, ry, bodyRoll * 0.5, 0.72 * sqXZ, 0.82 * sqY, 0.60 * sqXZ, sk.belly, 1, 0.55);
    const faceFwd = fgLerp(0.34, 0.56, diveFrac);
    const faceY = by + fgLerp(0.24 * sqY, 0.08, diveFrac);
    R.sph(bx + fx * faceFwd, faceY, bz + fz * faceFwd, bodyPitch, ry, 0, 0.56, 0.42, 0.26, sk.face, 1, sk.jetpack ? 0.95 : 0.35);
    if (!sk.jetpack && !isTumbling) {
      const eyeOff = 0.13;
      const eyeFwd = faceFwd + 0.11;
      R.sph(bx + fx * eyeFwd - rx * eyeOff, faceY + 0.04, bz + fz * eyeFwd - rz * eyeOff, 0, 0, 0, 0.09, 0.16, 0.08, [0.06, 0.06, 0.08], 1, 0.95);
      R.sph(bx + fx * eyeFwd + rx * eyeOff, faceY + 0.04, bz + fz * eyeFwd + rz * eyeOff, 0, 0, 0, 0.09, 0.16, 0.08, [0.06, 0.06, 0.08], 1, 0.95);
    }

    // Arms: Stretched forward on Dive/Grab, raised high on Jump/Climb/Wave, swinging on Run!
    const armFwd = (diveFrac > 0.3) ? 0.62 : (isGrabbing ? 0.52 : (isClimbing ? 0.42 : (0.06 + runAmp * 0.06)));
    const armUpBase = isClimbing ? 0.52 : (isAir ? 0.28 : (isGrabbing ? 0.10 : 0.04));
    const armSwing = isAir ? Math.sin(this.simTime * 18 + b.id) * 0.12 : waddle * 0.55;
    const waveUp = (b.emote === 1 && b.emoteT > 0) ? (0.48 + Math.sin(this.simTime * 22) * 0.18) : 0;
    const armPitch = (diveFrac > 0.3 || isGrabbing) ? 1.35 : (isClimbing ? 2.4 : 0);
    R.sph(bx - rx * 0.52 + fx * (armFwd - armSwing * 0.4), by + armUpBase + armSwing * 0.4, bz - rz * 0.52 + fz * (armFwd - armSwing * 0.4), armPitch, ry, 0, 0.25, 0.46, 0.25, bodyCol, 1, 0.6);
    R.sph(bx + rx * 0.52 + fx * (armFwd + armSwing * 0.4), by + armUpBase - armSwing * 0.4 + waveUp, bz + rz * 0.52 + fz * (armFwd + armSwing * 0.4), armPitch, ry, 0, 0.25, 0.46, 0.25, bodyCol, 1, 0.6);

    // Feet: Distance-driven alternating running steps, cartoon mid-air pedaling, or trailing behind on Dive!
    if (diveFrac > 0.45) {
      // Trailing feet behind the diving / belly-sliding bean!
      R.sph(bx - rx * 0.22 - fx * 0.68, by - 0.08, bz - rz * 0.22 - fz * 0.68, bodyPitch, ry, 0, 0.28, 0.30, 0.42, bodyCol, 1, 0.45);
      R.sph(bx + rx * 0.22 - fx * 0.68, by - 0.08, bz + rz * 0.22 - fz * 0.68, bodyPitch, ry, 0, 0.28, 0.30, 0.42, bodyCol, 1, 0.45);
    } else if (!isTumbling) {
      const footFwdL = isAir ? Math.sin(b.stepPhase) * 0.26 : stepS * 0.30 * runAmp;
      const footFwdR = -footFwdL;
      const footLiftL = isAir ? (0.14 + Math.max(0, Math.cos(b.stepPhase)) * 0.16) : Math.max(0, stepC) * 0.16 * runAmp;
      const footLiftR = isAir ? (0.14 + Math.max(0, -Math.cos(b.stepPhase)) * 0.16) : Math.max(0, -stepC) * 0.16 * runAmp;
      R.sph(bx - rx * 0.22 + fx * footFwdL, b.y + 0.18 + footLiftL, bz - rz * 0.22 + fz * footFwdL, 0, ry, 0, 0.30, 0.32, 0.42, bodyCol, 1, 0.45);
      R.sph(bx + rx * 0.22 + fx * footFwdR, b.y + 0.18 + footLiftR, bz + rz * 0.22 + fz * footFwdR, 0, ry, 0, 0.30, 0.32, 0.42, bodyCol, 1, 0.45);
    }

    // Costume Accessories!
    if (sk.locs) {
      for (let li = -2; li <= 2; li++) R.cyl(bx + rx * li * 0.11 - fx * 0.16, by + 0.52, bz + rz * li * 0.11 - fz * 0.16, 0.25 + bodyPitch * 0.5, ry, 0, 0.09, 0.46, 0.09, [0.09, 0.07, 0.06], 1, 0.2);
      R.cube(bx - fx * 0.48, by - 0.04, bz - fz * 0.48, bodyPitch, ry, 0, 0.54, 0.58, 0.28, sk.bag, 1, 0.45);
    } else if (sk.jetpack) {
      R.cyl(bx - fx * 0.48 - rx * 0.16, by, bz - fz * 0.48 - rz * 0.16, bodyPitch, ry, 0, 0.24, 0.66, 0.24, [0.76, 0.80, 0.90], 1, 0.85);
      R.cyl(bx - fx * 0.48 + rx * 0.16, by, bz - fz * 0.48 + rz * 0.16, bodyPitch, ry, 0, 0.24, 0.66, 0.24, [0.76, 0.80, 0.90], 1, 0.85);
    } else if (sk.ninja) {
      R.cyl(bx, by + 0.44, bz, bodyPitch * 0.4, ry, 0, 0.78, 0.14, 0.78, [0.96, 0.14, 0.22], 1, 0.4);
      R.cube(bx - fx * 0.45, by + 0.15, bz - fz * 0.45, bodyPitch * 0.5, ry, 0.55, 0.10, 1.05, 0.10, [0.85, 0.88, 0.95], 1, 0.9);
    } else if (sk.knight) {
      R.cube(bx, by + 0.72, bz - fz * 0.12, bodyPitch * 0.4, ry, 0, 0.14, 0.34, 0.58, [0.96, 0.18, 0.30], 1, 0.5);
    } else if (sk.pandaEars) {
      R.sph(bx - rx * 0.30, by + 0.62, bz - rz * 0.30, 0, 0, 0, 0.24, 0.24, 0.24, [0.1, 0.1, 0.12], 1, 0.3);
      R.sph(bx + rx * 0.30, by + 0.62, bz + rz * 0.30, 0, 0, 0, 0.24, 0.24, 0.24, [0.1, 0.1, 0.12], 1, 0.3);
    }

    if (b.hasCrown) {
      const cy = by + 0.78;
      R.cyl(bx, cy, bz, 0, this.simTime * 2, 0, 0.50, 0.18, 0.50, [1.0, 0.84, 0.12], 1, 0.95);
      for (let pi = 0; pi < 5; pi++) {
        const a = (pi / 5) * Math.PI * 2 + this.simTime * 2;
        R.sph(bx + Math.cos(a) * 0.20, cy + 0.14, bz + Math.sin(a) * 0.20, 0, 0, 0, 0.13, 0.18, 0.13, [1.0, 0.92, 0.24], 1, 0.98);
      }
    }
    // 🛍️ Crown Shop 3D Accessories (Halo, Angel Wings, Neon Aura, Viking Helmet, Top Hat, Fire Cape!)
    const bAcc = b.acc || 'none';
    if (bAcc === 'halo') {
      const hy = by + 0.96 + Math.sin(this.simTime * 5 + b.id) * 0.05;
      for (let hi = 0; hi < 8; hi++) {
        const a = (hi / 8) * Math.PI * 2 + this.simTime * 2.4;
        R.sph(bx + Math.cos(a) * 0.34, hy, bz + Math.sin(a) * 0.34, 0, 0, 0, 0.11, 0.08, 0.11, [1.0, 0.92, 0.32], 1, 0.95, null, 0, 1, 1, 0.45);
      }
    } else if (bAcc === 'wings') {
      const flap = Math.sin(this.simTime * 9 + b.id) * 0.32;
      R.cube(bx - fx * 0.42 - rx * 0.46, by + 0.12, bz - fz * 0.42 - rz * 0.46, bodyPitch, ry + 0.4 + flap, 0.25, 0.72, 0.38, 0.09, [0.98, 0.99, 1.0], 1, 0.9, null, 0, 1, 1, 0.28);
      R.cube(bx - fx * 0.42 + rx * 0.46, by + 0.12, bz - fz * 0.42 + rz * 0.46, bodyPitch, ry - 0.4 - flap, -0.25, 0.72, 0.38, 0.09, [0.98, 0.99, 1.0], 1, 0.9, null, 0, 1, 1, 0.28);
    } else if (bAcc === 'aura' && !R.shadowPass) {
      for (let ai = 0; ai < 6; ai++) {
        const a = (ai / 6) * Math.PI * 2 + this.simTime * 3.8;
        const ac = ai % 2 === 0 ? [0.22, 0.96, 1.0] : [1.0, 0.28, 0.86];
        R.sph(bx + Math.cos(a) * 0.74, by + Math.sin(a * 2 + this.simTime * 3) * 0.36, bz + Math.sin(a) * 0.74, 0, 0, 0, 0.16, 0.16, 0.16, ac, 0.9, 0.95, null, 0, 1, 1, 0.55);
      }
    } else if (bAcc === 'viking') {
      R.cyl(bx, by + 0.62, bz, 0, ry, 0, 0.76, 0.28, 0.76, [0.62, 0.66, 0.74], 1, 0.9);
      R.cyl(bx - rx * 0.46, by + 0.76, bz - rz * 0.46, 0, ry, 0.7, 0.14, 0.46, 0.14, [0.96, 0.92, 0.80], 1, 0.6);
      R.cyl(bx + rx * 0.46, by + 0.76, bz + rz * 0.46, 0, ry, -0.7, 0.14, 0.46, 0.14, [0.96, 0.92, 0.80], 1, 0.6);
    } else if (bAcc === 'tophat') {
      R.cyl(bx, by + 0.68, bz, 0, ry, 0, 0.86, 0.08, 0.86, [0.10, 0.10, 0.14], 1, 0.7);
      R.cyl(bx, by + 0.94, bz, 0, ry, 0, 0.52, 0.48, 0.52, [0.12, 0.12, 0.16], 1, 0.7);
      R.cyl(bx, by + 0.76, bz, 0, ry, 0, 0.55, 0.09, 0.55, [1.0, 0.82, 0.16], 1, 0.9, null, 0, 1, 1, 0.25);
    } else if (bAcc === 'cape') {
      const wave = Math.sin(this.simTime * 10 + b.id) * 0.18;
      R.cube(bx - fx * 0.52, by - 0.06, bz - fz * 0.52, 0.28 + wave, ry, 0, 0.68, 0.88, 0.08, [1.0, 0.30, 0.08], 1, 0.8, null, 0, 1, 1, 0.38);
    }
    // Team Color Belt + Subtle Halo Ring so teammates & opponents are unmistakable while keeping costumes!
    if (b.team && this.isTeamRound(this.roundType)) {
      const tCol = b.team === 'blue' ? [0.18, 0.78, 1.0] : [1.0, 0.26, 0.64];
      R.cyl(bx, by - 0.14, bz, bodyPitch, ry, bodyRoll * 0.5, 1.02 * sqXZ, 0.20, 0.94 * sqXZ, tCol, 1, 0.82, null, 0, 1, 1, 0.22);
      if (!R.shadowPass) {
        R.cyl(b.x, b.y + 0.05, b.z, 0, 0, 0, 1.38, 0.04, 1.38, tCol, 0.52, 0.4, null, 0, 1, 1, 0.32);
      }
    }
    // Animated Fluffy 3D Glowing Fox Tail for Tail Tag!
    if (b.hasTail) {
      const wag = Math.sin(this.simTime * 11 + b.id) * 0.22;
      const tCol1 = [1.0, 0.56, 0.12];
      const tCol2 = [1.0, 0.94, 0.72];
      R.sph(bx - fx * 0.62 + rx * (wag * 0.4), by - 0.10, bz - fz * 0.62 + rz * (wag * 0.4), 0, ry, 0, 0.34, 0.32, 0.44, tCol1, 1, 0.75, null, 0, 1, 1, 0.24);
      R.sph(bx - fx * 0.96 + rx * (wag * 0.9), by + 0.02, bz - fz * 0.96 + rz * (wag * 0.9), 0, ry, 0, 0.40, 0.38, 0.50, tCol1, 1, 0.78, null, 0, 1, 1, 0.28);
      R.sph(bx - fx * 1.28 + rx * (wag * 1.4), by + 0.14, bz - fz * 1.28 + rz * (wag * 1.4), 0, ry, 0, 0.32, 0.30, 0.36, tCol2, 1, 0.85, null, 0, 1, 1, 0.35);
    }
    if (b.isMe) {
      R.cyl(bx, by + 1.18 + Math.sin(this.simTime * 6) * 0.08, bz, 0, this.simTime * 3, 0, 0.28, 0.28, 0.28, [1.0, 0.96, 0.25], 0.95, 0.85);
    }
  },

  drawWorldGeometry(R, isShadow) {
    const obsMult = this.getDiffCfg().obs;
    // Platforms (Box, Ramp, Moving Platforms, and Circular Jump Showdown Arena)
    for (const p of this.platforms) {
      if (isShadow && p.decorOnly) continue;
      const tk = p.tex || 'track';
      const sc = tk === 'conveyor' ? 0.16 : (tk === 'checker' ? 0.26 : (tk === 'hazard' ? 0.22 : 0.14));
      const scrY = p.convZ ? (this.simTime * (p.convZ < 0 ? 0.95 : -0.95)) : 0;
      if (p.isCircle) {
        R.cyl(p.x, p.y, p.z, 0, 0, 0, p.radius * 2, p.sy, p.radius * 2, p.col, 1, 0.45, tk, 0.88, 4, 4);
        if (!isShadow && !p.decorOnly) R.cyl(p.x, p.y + p.sy * 0.5 + 0.04, p.z, 0, 0, 0, p.radius * 2 + 0.6, 0.22, p.radius * 2 + 0.6, [1.0, 0.34, 0.72], 1, 0.65, null, 0, 1, 1, 0.18);
      } else {
        const rx = p.isRamp ? Math.atan2(p.yBack - p.yFront, Math.max(0.01, p.zFront - p.zBack)) : 0;
        R.cube(p.x, p.y, p.z, rx, 0, 0, p.sx, p.sy, p.sz, p.col, 1, 0.40, tk, 0.88, sc, sc, 0, scrY, 1);
      }
    }

    // Power Paint 81 Interactive Glowing Neon Floor Tiles!
    if (!isShadow && this.paintTiles.length) {
      for (const pt of this.paintTiles) {
        const col = pt.owner === 1 ? [0.16, 0.78, 1.0] : (pt.owner === 2 ? [1.0, 0.28, 0.66] : [0.30, 0.32, 0.46]);
        const em = pt.owner === 0 ? 0.04 : (0.28 + (pt.popT > 0 ? 0.26 : 0));
        const py = pt.y + (pt.popT > 0 ? Math.sin((pt.popT / 0.28) * Math.PI) * 0.22 : 0);
        R.cube(pt.x, py, pt.z, 0, 0, 0, pt.sx, pt.sy, pt.sz, col, 1, 0.72, 'hex', 0.65, 0.25, 0.25, 0, 0, 1, em);
      }
    }

    // Interactive Trampolines & Turbo Speed Boost Pads (Glowing Bloom emissive!)
    if (!isShadow) {
      for (const pad of this.pads) {
        if (pad.kind === 'bounce') {
          const pulse = 1 + Math.sin(this.simTime * 7) * 0.06;
          R.cyl(pad.x, pad.y, pad.z, 0, this.simTime * 1.2, 0, pad.r * 2 * pulse, 0.36, pad.r * 2 * pulse, [0.45, 1.0, 0.72], 1, 0.85, 'bounce', 0.95, 1, 1, 0.26);
        } else if (pad.kind === 'boost') {
          const dirSign = (pad.dirZ || -1) < 0 ? 1.8 : -1.8;
          R.cube(pad.x, pad.y, pad.z, 0, 0, 0, pad.sx, 0.12, pad.sz, [0.35, 0.96, 1.0], 1, 0.80, 'boost', 0.95, 0.22, 0.22, 0, this.simTime * dirSign, 1, 0.28);
        }
      }
    }

    // Door Dash Destructible Doors (cast real crisp shadows onto track!)
    for (const d of this.doors) {
      if (d.broken) continue;
      R.cube(d.x, d.y, d.z, 0, 0, 0, d.sx, d.sy, d.sz, d.col, 1, 0.52, 'door', 0.95, 1, 1, 0, 0, 0);
    }

    // Tip Toe XL Glass Tiles (Fake tiles wobble subtly as hints; Real tiles glow bright GOLD!)
    for (const tt of this.tipTiles) {
      if (tt.state === 'BROKEN') continue;
      const isRev = tt.state === 'REVEALED';
      let wx = 0, wy = 0;
      if (!tt.isReal && !isRev && !isShadow) {
        const cyc = (this.simTime + tt.wobblePhase) % 5.4;
        if (cyc < 0.42) {
          wx = Math.sin(this.simTime * 46) * 0.07;
          wy = Math.cos(this.simTime * 38) * 0.04;
        }
      }
      const col = isRev ? [1.0, 0.88, 0.22] : tt.colBase;
      const em  = isRev ? 0.34 : 0.08;
      R.cube(tt.x + wx, tt.y + wy, tt.z, 0, 0, 0, tt.sx, tt.sy, tt.sz, col, 1, 0.75, isRev ? 'hex' : 'track', 0.88, 0.22, 0.22, 0, 0, 1, em);
    }

    // Jump Showdown XL Rotating Beams (+ 3rd golden counter-rotating beam on Tryhard/Extreme!)
    if (this.jumpClub) {
      R.cyl(0, 1.8, 0, 0, 0, 0, 3.2, 4.4, 3.2, [1.0, 0.86, 0.20], 1, 0.72, 'hazard', 0.7, 2, 1);
      R.cube(0, 0.62, 0, 0, -this.jumpClub.angLow, 0, this.jumpClub.r * 2.02, 0.64, 0.64, [0.28, 0.98, 0.56], 1, 0.75, 'hazard', 0.85, 0.5, 0.5, 0, 0, 0, 0.14);
      R.cube(0, 2.35, 0, 0, -this.jumpClub.angHigh, 0, this.jumpClub.r * 2.02, 1.05, 1.05, [1.0, 0.28, 0.68], 1, 0.70, 'hazard', 0.85, 0.5, 0.5, 0, 0, 0, 0.10);
      if (this.jumpClub.hasMid) {
        R.cube(0, 0.62, 0, 0, -this.jumpClub.angMid, 0, this.jumpClub.r * 2.02, 0.64, 0.64, [1.0, 0.72, 0.14], 1, 0.78, 'hazard', 0.85, 0.5, 0.5, 0, 0, 0, 0.20);
      }
    }

    // Hex-A-Gone Tiles (cast layered shadows onto lower hex floors!)
    for (const t of this.hexTiles) {
      if (t.state === 'GONE') continue;
      const shake = t.state === 'SHAKING' ? Math.sin(this.simTime * 48) * 0.12 : 0;
      const isSh = t.state === 'SHAKING';
      R.hex(t.x + shake, t.y, t.z, 0, 0.52, 0, t.r * 1.98, 0.54, t.r * 1.98, isSh ? [1.0, 0.92, 0.94] : t.col, 1, 0.72, isSh ? 'hexCrack' : 'hex', 0.92, isSh ? 0.35 : 0.10);
    }

    // Obstacles (Bumpers, Sweepers, 4-Blade Fans, Hammers, Pistons -> cast crisp real-time shadows!)
    for (const ob of this.obstacles) {
      if (ob.kind === 'bumper') {
        R.cyl(ob.x, ob.y, ob.z, 0, this.simTime * 0.6, 0, ob.r * 2, 2.5, ob.r * 2, ob.col, 1, 0.68, 'bumper', 0.85, 2, 1);
        R.sph(ob.x, ob.y + 1.25, ob.z, 0, 0, 0, ob.r * 1.85, 0.9, ob.r * 1.85, [1.0, 0.36, 0.68], 1, 0.85);
      } else if (ob.kind === 'sweeper' || ob.kind === 'hammer') {
        const ang = this.simTime * ob.speed * obsMult + ob.phase;
        R.cyl(ob.x, ob.y, ob.z, 0, 0, 0, 1.15, 2.5, 1.15, [0.98, 0.96, 1.0], 1, 0.58, 'bumper', 0.4, 1, 1);
        R.cube(ob.x, ob.y, ob.z, 0, -ang, 0, ob.len, 0.72, 0.72, ob.col, 1, 0.65, 'hazard', 0.85, 0.4, 0.4, 0, 0, 0);
      } else if (ob.kind === 'fan4') {
        const ang = this.simTime * ob.speed * obsMult + ob.phase;
        R.cyl(ob.x, ob.y, ob.z, 0, 0, 0, 1.5, 2.6, 1.5, [1.0, 0.95, 0.98], 1, 0.68, 'bumper', 0.5, 1, 1);
        R.cube(ob.x, ob.y, ob.z, 0, -ang, 0, ob.len, 0.74, 0.74, ob.col, 1, 0.68, 'hazard', 0.85, 0.4, 0.4, 0, 0, 0, 0.08);
        R.cube(ob.x, ob.y, ob.z, 0, -(ang + Math.PI * 0.5), 0, ob.len, 0.74, 0.74, ob.col, 1, 0.68, 'hazard', 0.85, 0.4, 0.4, 0, 0, 0, 0.08);
      } else if (ob.kind === 'piston') {
        const px = ob.x + Math.sin(this.simTime * ob.speed * obsMult + ob.phase) * ob.amp;
        R.cube(px, ob.y, ob.z, 0, 0, 0, ob.sx, ob.sy, ob.sz, ob.col, 1, 0.58, 'hazard', 0.88, 0.28, 0.28, 0, 0, 1);
      }
    }

    // Rolling Boulders (cast rolling shadows down Mountain XL & Slime Climb XL!)
    for (const bd of this.boulders) {
      R.sph(bd.x, bd.y, bd.z, bd.rotX !== undefined ? bd.rotX : (this.simTime * 5), 0, bd.rotZ || 0, bd.r * 2, bd.r * 2, bd.r * 2, [1.0, 0.30, 0.40], 1, 0.68, 'bumper', 0.72, 2, 2);
    }

    // Giant Fall Ball Soccer Balls (Checkered White/Cyan or Glowing Golden Bonus Ball!)
    for (const bl of this.balls) {
      const col = bl.gold ? [1.0, 0.86, 0.16] : [0.98, 0.99, 1.0];
      R.sph(bl.x, bl.y, bl.z, bl.rotX || 0, 0, bl.rotZ || 0, bl.r * 2, bl.r * 2, bl.r * 2, col, 1, 0.88, 'checker', 0.88, 3, 2, bl.gold ? 0.34 : 0.08);
      if (!isShadow) {
        R.cyl(bl.x, 0.04, bl.z, 0, 0, 0, bl.r * 1.9, 0.03, bl.r * 1.9, [0.06, 0.10, 0.14], 0.28, 0);
      }
    }

    // Giant Floating Bobbing Summit Crown (Glowing Golden Bloom!)
    if (this.crown && !this.crown.taken) {
      const cy = this.crown.y + Math.sin(this.simTime * 5) * 0.16;
      R.cyl(this.crown.x, cy, this.crown.z, 0, this.simTime * 2.2, 0, 2.5, 1.1, 2.5, [1.0, 0.86, 0.14], 1, 0.96, null, 0, 1, 1, 0.34);
      for (let pi = 0; pi < 6; pi++) {
        const a = (pi / 6) * Math.PI * 2 + this.simTime * 2.2;
        R.sph(this.crown.x + Math.cos(a) * 1.08, cy + 0.72, this.crown.z + Math.sin(a) * 1.08, 0, 0, 0, 0.48, 0.68, 0.48, [1.0, 0.94, 0.36], 1, 0.98, null, 0, 1, 1, 0.42);
      }
    }

    // ⭕ HOOP DAISY 3D GLOWING RINGS (+1 Cyan/White, +5 Golden!)
    if (!isShadow && this.hoops.length) {
      for (const hp of this.hoops) {
        const bob = Math.sin(this.simTime * 3.5 + hp.id) * 0.22;
        const col = hp.gold ? [1.0, 0.86, 0.14] : [0.22, 0.94, 1.0];
        const em = hp.gold ? 0.55 : 0.34;
        const segs = 12;
        for (let si = 0; si < segs; si++) {
          const a = (si / segs) * Math.PI * 2;
          const rxH = Math.cos(a) * hp.r;
          const ryH = Math.sin(a) * hp.r;
          const wx = hp.x + rxH * Math.cos(hp.rot);
          const wz = hp.z + rxH * Math.sin(hp.rot);
          R.sph(wx, hp.y + bob + ryH, wz, 0, 0, 0, 0.42, 0.42, 0.42, col, 1, 0.95, null, 0, 1, 1, em);
        }
      }
    }

    // ⚖️ SEE SAW TILTING PLATFORMS & CENTRAL METALLIC PIVOT BEAMS!
    if (this.seesaws.length) {
      for (const ss of this.seesaws) {
        R.cyl(ss.x, ss.y - 0.65, ss.z, Math.PI * 0.5, 0, 0, 1.15, ss.sz + 0.6, 1.15, [0.96, 0.88, 0.26], 1, 0.82);
        R.cube(ss.x, ss.y, ss.z, 0, 0, -ss.tilt, ss.sx, ss.sy, ss.sz, ss.col, 1, 0.52, 'track', 0.85, 0.18, 0.18, 0, 0, 1);
      }
    }

    // 🏆 ANIMATED 3D VICTORY PODIUM STAGE (Gold #1, Silver #2, Bronze #3 + Dancing Top 3 Beans!)
    if (this.podiumActive && this.phase === 'RESULT') {
      R.cyl(0, 49.4, 0, 0, 0, 0, 13.5, 1.0, 13.5, [0.24, 0.18, 0.52], 1, 0.72, 'checker', 0.85, 3, 3, 0.12);
      R.cube(0,    51.5, 0,   0, 0, 0, 2.7, 3.0, 2.7, [1.0, 0.84, 0.18], 1, 0.95, 'hex', 0.5, 0.4, 0.4, 0, 0, 1, 0.25); // 1st Gold
      R.cube(-3.2, 51.05, 0.4, 0, 0, 0, 2.5, 2.1, 2.5, [0.78, 0.84, 0.94], 1, 0.90, 'hex', 0.5, 0.4, 0.4, 0, 0, 1, 0.14); // 2nd Silver
      R.cube( 3.2, 50.75, 0.6, 0, 0, 0, 2.5, 1.5, 2.5, [0.88, 0.54, 0.28], 1, 0.88, 'hex', 0.5, 0.4, 0.4, 0, 0, 1, 0.14); // 3rd Bronze
      for (const pb of this.podiumBeans) {
        const hop = Math.abs(Math.sin(this.simTime * (pb.podiumRank === 1 ? 6.2 : 4.8) + pb.podiumRank)) * (pb.podiumRank === 1 ? 0.72 : 0.42);
        const origY = pb.y;
        pb.y = origY + hop;
        pb.yaw = Math.PI + Math.sin(this.simTime * 2.2 + pb.podiumRank) * 0.45;
        this.drawBean(R, pb);
        pb.y = origY;
      }
      if (!isShadow && Math.random() < 0.22) this.spawnConfetti((Math.random() - 0.5) * 8, 56, (Math.random() - 0.5) * 4, 8);
    }

    // Beans (cast real-time 3D character shadows onto floors & obstacles!)
    for (const b of this.beans) {
      if (b.eliminated) continue;
      this.drawBean(R, b);
    }
  },

  render(dt = 0.016) {
    const R = this.gl;
    if (!R || !R.gl) return;
    let cx, cy, cz, lx, ly, lz;
    const focusBean = (this.me && (this.me.qualified || this.me.eliminated) && this.specIdx >= 0)
      ? (this.beans.find(b => b.id === this.specIdx) || this.me)
      : this.me;

    if (this.phase === 'MENU' || !focusBean) {
      const t = this.simTime * 0.28;
      cx = Math.cos(t) * 28; cy = 16 + Math.sin(t * 1.4) * 2; cz = -44 + Math.sin(t) * 28;
      lx = 0; ly = 2; lz = -56;
      this.camInit = false;
    } else if (this.phase === 'RESULT' && this.podiumActive) {
      const t = this.simTime * 0.45;
      cx = Math.sin(t) * 6.5; cy = 54.6 + Math.sin(t * 1.8) * 0.6; cz = -9.8 + Math.cos(t) * 1.4;
      lx = 0; ly = 52.8; lz = 0.2;
    } else if (this.phase === 'RESULT' && this.crown && this.crown.taken) {
      const t = this.simTime * 1.2;
      cx = focusBean.x + Math.cos(t) * 8; cy = focusBean.y + 4.5; cz = focusBean.z + Math.sin(t) * 8;
      lx = focusBean.x; ly = focusBean.y + 1.4; lz = focusBean.z;
    } else {
      const tx = focusBean.x, ty = focusBean.y + 1.35, tz = focusBean.z;
      if (!this.camInit || Math.hypot(tx - this.camLookX, ty - this.camLookY, tz - this.camLookZ) > 14) {
        this.camLookX = tx; this.camLookY = ty; this.camLookZ = tz; this.camInit = true;
      } else {
        const kXZ = 1 - Math.exp(-16.0 * dt);
        const yRate = (ty < this.camLookY - 0.5) ? 14.0 : 7.5;
        const kY = 1 - Math.exp(-yRate * dt);
        this.camLookX = fgLerp(this.camLookX, tx, kXZ);
        this.camLookY = fgLerp(this.camLookY, ty, kY);
        this.camLookZ = fgLerp(this.camLookZ, tz, kXZ);
      }
      const dist = 10.6;
      const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
      const shk = this.camShake > 0 ? this.camShake * 0.45 : 0;
      lx = this.camLookX; ly = this.camLookY; lz = this.camLookZ;
      cx = lx - Math.sin(this.camYaw) * cp * dist + (Math.random() - 0.5) * shk;
      cy = Math.max(this.slimeY + 1.5, ly + 0.9 + sp * dist) + (Math.random() - 0.5) * shk;
      cz = lz + Math.cos(this.camYaw) * cp * dist;
    }

    // PASS 1: Real-Time 2048x2048 Soft Shadow Map centered on player/look target!
    if (R.beginShadow(lx, ly, lz)) {
      this.drawWorldGeometry(R, true);
      R.endShadow();
    }

    // PASS 2: Volumetric Sky Dome + Full PBR Soft-Shadowed World -> HDR/MSAA FBO
    R.begin(cx, cy, cz, lx, ly, lz, this.camFov, this.simTime);

    // Animated Bubbly Pink Slime Ocean (XL 420x680 horizon coverage for 250m courses & Slime Climb!)
    R.cube(0, this.slimeY - 1.5, -125, 0, 0, 0, 420, 1.0, 680, [1.0, 0.42, 0.78], 0.96, 0.78, 'slime', 0.95, 0.05, 0.05, this.simTime * 0.04, this.simTime * 0.03, 1, 0.14);

    // Stadium TV-Show Blimps & Arches
    for (const bl of this.blimps) {
      const bx = Math.cos(bl.ang) * bl.r, bz = bl.zc + Math.sin(bl.ang) * bl.r;
      const by = bl.y + Math.sin(this.simTime * 1.6 + bl.ang) * 1.4;
      R.sph(bx, by, bz, 0, -bl.ang, 0, 16, 7.2, 7.2, bl.col, 1, 0.65, 'bumper', 0.45, 2, 1);
      R.cube(bx, by - 4.2, bz, 0, -bl.ang, 0, 4.5, 1.6, 2.0, [1, 0.92, 0.3], 1, 0.5, null, 0, 1, 1, 0, 0, 0, 0.15);
    }
    for (const az of this.decorArches) {
      const bob = Math.sin(this.simTime * 2 + az) * 0.8;
      R.cyl(-19, 8 + bob, az, 0, 0, 0, 3.2, 18, 3.2, [1.0, 0.36, 0.74], 1, 0.52, 'hazard', 0.7, 1, 3);
      R.cyl( 19, 8 - bob, az, 0, 0, 0, 3.2, 18, 3.2, [0.24, 0.86, 1.0], 1, 0.52, 'hazard', 0.7, 1, 3);
      R.sph(-19, 18 + bob, az, 0, this.simTime * 1.5, 0, 5.2, 5.2, 5.2, [1.0, 0.88, 0.22], 1, 0.75, 'bumper', 0.6, 2, 2, 0.12);
      R.sph( 19, 18 - bob, az, 0, -this.simTime * 1.5, 0, 5.2, 5.2, 5.2, [1.0, 0.34, 0.68], 1, 0.75, 'bumper', 0.6, 2, 2, 0.12);
    }

    // Draw all shadow-receiving / shadow-casting world geometry & beans
    this.drawWorldGeometry(R, false);

    // 3D Particles & Confetti
    for (const pt of this.particles) {
      const a = fgClamp(pt.life / pt.maxLife, 0, 1);
      R.cube(pt.x, pt.y, pt.z, pt.rot, pt.rot * 0.6, 0, pt.s, pt.s, pt.s, pt.col, a, 0.5, null, 0, 1, 1, 0, 0, 0, 0.16);
    }
    for (const cf of this.confetti) {
      R.cube(cf.x, cf.y, cf.z, cf.rot, cf.rot * 0.7, 0, 0.28, 0.28, 0.08, cf.col, fgClamp(cf.life, 0, 1), 0.78, null, 0, 1, 1, 0, 0, 0, 0.22);
    }

    // PASS 3: Post-Processing Composite (MSAA Resolve + Bloom Glow + FXAA!)
    R.end();

    // Floating Nameplates + Emote Bubbles overlay
    const nl = document.getElementById('fgNameLayer');
    let nameHtml = '';
    const emIcons = { 1: '👋 WOO!', 2: '💃 DANCE!', 3: '🎺 WOO-WOO!' };
    const isTeamR = this.isTeamRound(this.roundType);
    for (const b of this.beans) {
      if (b.eliminated) continue;
      if (nl && this.phase !== 'MENU') {
        const showTag = b.isHuman || isTeamR;
        const showEmote = b.emoteT > 0 && emIcons[b.emote];
        if (showTag || showEmote) {
          const pr = R.project3D(b.x, b.y + 2.38, b.z);
          if (pr && pr.depth < 72) {
            if (showTag) {
              const tailIco = b.hasTail ? '🦊 ' : '';
              const badge = isTeamR && b.team ? (b.team === 'blue' ? '🔵 ' : '🩷 ') : (b.hasCrown ? '👑 ' : (b.isMe ? '★ ' : '👥 '));
              const tCls = isTeamR && b.team ? (b.team === 'blue' ? ' team-blue' : ' team-pink') : (b.isMe ? ' me' : '');
              nameHtml += `<div class="fg-nametag${tCls}" style="left:${pr.x.toFixed(0)}px;top:${pr.y.toFixed(0)}px;">${tailIco}${badge}${b.name.replace(/</g, '&lt;')}</div>`;
            }
            if (showEmote) {
              nameHtml += `<div class="fg-emote-bubble" style="left:${pr.x.toFixed(0)}px;top:${pr.y.toFixed(0)}px;">${emIcons[b.emote]}</div>`;
            }
          }
        }
      }
    }
    if (nl && this.phase !== 'MENU') nl.innerHTML = nameHtml;
  },

  togglePause(force) {
    if (this.phase !== 'PLAY' && this.phase !== 'COUNTDOWN') return;
    this.paused = (force !== undefined) ? !!force : !this.paused;
    document.getElementById('fgPauseModal').classList.toggle('open', this.paused);
    if (this.paused && document.pointerLockElement === document.getElementById('fgCanvas')) {
      try { document.exitPointerLock(); } catch (_) {}
    }
  },

  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    if (window.ACTIVE_GAME !== 'fallguys') { this.lastNow = now; this._fpsT = 0; this._fpsN = 0; return; }
    if (!this.lastNow) this.lastNow = now;
    const rawDt = Math.max(0.001, (now - this.lastNow) / 1000);
    const dt = fgClamp(rawDt, 0.001, 0.05);
    this.lastNow = now;
    this.step(dt);
    this.render(dt);
    // v28.0-lab: Smart 2-second real FPS detector ("Mode Lycée / Perf auto") — respects manual choice
    if (this.phase === 'PLAY' && !this.paused && !document.hidden && !fgStats.gfxPinned && fgStats.gfx !== 'perf') {
      this._fpsCd = Math.max(0, (this._fpsCd || 0) - Math.min(rawDt, 0.25));
      if (this._fpsCd <= 0) {
        this._fpsT = (this._fpsT || 0) + Math.min(rawDt, 0.25);
        this._fpsN = (this._fpsN || 0) + 1;
        if (this._fpsT >= 2.0) {
          const realFps = this._fpsN / this._fpsT;
          this._fpsT = 0; this._fpsN = 0;
          if (realFps < 28) {
            const prev = fgStats.gfx || 'ultra';
            fgStats.gfx = prev === 'ultra' ? 'high' : 'perf';
            this._fpsCd = 6.0;
            saveFgStats();
            if (FG.gl && FG.gl.post) FG.gl.post.w = 0;
            this.syncMenuUI();
            const lbl = fgStats.gfx === 'high' ? 'Élevé' : 'Perf Lycée';
            if (window.CS_BRIDGE && window.CS_BRIDGE.showToast) {
              window.CS_BRIDGE.showToast(`⚡ Mode Perf auto : Fall Guys réglé sur ${lbl} (${Math.round(realFps)} FPS détectés)`, 'info');
            }
          }
        }
      }
    } else {
      this._fpsT = 0; this._fpsN = 0;
    }
  }
};

/* -------------------- FALL GUYS INPUT LISTENERS (Authentic PC Controls v22.0) -------------------- */
const fgCanvas = document.getElementById('fgCanvas');
window.addEventListener('keydown', (e) => {
  if (window.ACTIVE_GAME !== 'fallguys') return;
  if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyD' || (e.key && e.key.toLowerCase() === 'd'))) e.preventDefault();
  FG.keys[e.code] = true;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault();
    if (FG.phase === 'PLAY' || FG.phase === 'COUNTDOWN') FG.togglePause();
    return;
  }
  if (e.key === 'm' || e.key === 'M') {
    fgStats.music = !fgStats.music; saveFgStats(); FG.syncMenuUI();
    if (fgStats.music) FGSFX.startMusic(); else FGSFX.stopMusic();
    return;
  }
  if (FG.phase !== 'PLAY' || FG.paused || !FG.me) return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) FG.jumpBuf = 0.16; // Fresh tap only: authentic Jump Buffer without auto-bunnyhop!
  }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ControlLeft' || e.code === 'ControlRight') {
    e.preventDefault();
    if (!e.repeat) {
      if (FG.netRole === 'CLIENT') { FG.pendingDive = true; FG.diveBuf = 0.14; FGSFX.playDive(); }
      else FG.diveBuf = 0.14;
    }
  }
  if (e.code === 'KeyE') {
    e.preventDefault();
  }
  if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
    const k = Number(e.code.slice(5));
    if (FG.netRole === 'CLIENT') { FG.pendingEmote = k; FGSFX.playEmoteWoo(k); }
    else FG.triggerEmote(FG.me, k);
  }
  if ((FG.me.qualified || FG.me.eliminated) && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) {
    FG.cycleSpectator(e.code === 'ArrowRight' ? 1 : -1);
  }
});
window.addEventListener('keyup', (e) => { if (FG.keys) FG.keys[e.code] = false; });
fgCanvas.addEventListener('mousedown', (e) => {
  if (window.ACTIVE_GAME !== 'fallguys' || FG.phase !== 'PLAY' || FG.paused) return;
  FGSFX.init();
  if (FG.me && (FG.me.qualified || FG.me.eliminated)) {
    if (e.button === 0) FG.cycleSpectator(1);
    return;
  }
  const wasLocked = (document.pointerLockElement === fgCanvas);
  if (!wasLocked && fgCanvas.requestPointerLock) {
    try { const p = fgCanvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
  }
  // Authentic Fall Guys PC mouse controls: Hold Left-Click = Grab, Right-Click = Dive (Jump-Dive!)
  if (e.button === 0 && FG.me && wasLocked) {
    FG.lmbGrab = true;
  }
  if (e.button === 2 && FG.me) {
    FG.rmbDrag = !wasLocked;
    if (wasLocked) {
      if (FG.netRole === 'CLIENT') { FG.pendingDive = true; FG.diveBuf = 0.14; FGSFX.playDive(); }
      else FG.diveBuf = 0.14;
    }
  }
});
fgCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) FG.lmbGrab = false;
  if (e.button === 2) FG.rmbDrag = false;
});
window.addEventListener('blur', () => { if (FG.keys) FG.keys = {}; FG.rmbDrag = false; FG.lmbGrab = false; });
window.addEventListener('mousemove', (e) => {
  if (window.ACTIVE_GAME !== 'fallguys' || FG.phase !== 'PLAY' || FG.paused) return;
  if (document.pointerLockElement === fgCanvas || FG.rmbDrag) {
    FG.camYaw += (e.movementX || 0) * 0.0038;
    FG.camPitch = fgClamp(FG.camPitch + (e.movementY || 0) * 0.0028, 0.08, 0.92);
    FG.camMouseCd = 1.25;
  }
});

/* -------------------- FALL GUYS UI BINDINGS -------------------- */
document.querySelectorAll('#fgModeGrid .fg-choice-btn').forEach(btn => {
  btn.onclick = () => { FG.showMode = btn.dataset.mode; FG.syncMenuUI(); };
});
document.querySelectorAll('#fgSkinRow .fg-skin-pill').forEach(btn => {
  btn.onclick = () => { fgStats.skin = btn.dataset.skin; FG._randSkin = null; saveFgStats(); FG.syncMenuUI(); };
});
document.querySelectorAll('#fgTeamSizeRow .fg-skin-pill').forEach(btn => {
  btn.onclick = () => { fgStats.teamSize = btn.dataset.tsize; saveFgStats(); FG.syncMenuUI(); };
});
document.querySelectorAll('#fgTeamPickRow .fg-skin-pill').forEach(btn => {
  btn.onclick = () => { fgStats.teamPick = btn.dataset.tpick; saveFgStats(); FG.sendLobbyTeamPref(); FG.syncMenuUI(); };
});
document.querySelectorAll('#fgDiffRow .fg-skin-pill').forEach(btn => {
  btn.onclick = () => { fgStats.diff = btn.dataset.diff; saveFgStats(); FG.syncMenuUI(); };
});
document.querySelectorAll('#fgGfxRow .fg-skin-pill').forEach(btn => {
  btn.onclick = () => { fgStats.gfx = btn.dataset.gfx; fgStats.gfxPinned = true; saveFgStats(); if (FG.gl && FG.gl.post) FG.gl.post.w = 0; FG.syncMenuUI(); };
});
document.querySelectorAll('#fgBotsRow .fg-skin-pill').forEach(btn => {
  btn.onclick = () => { fgStats.bots = (btn.dataset.bots === '1'); saveFgStats(); FG.syncMenuUI(); };
});
document.querySelectorAll('#fgEmoteBar .fg-emote-btn').forEach(btn => {
  btn.onclick = () => {
    const k = Number(btn.dataset.em || 1);
    if (FG.netRole === 'CLIENT') { FG.pendingEmote = k; FGSFX.playEmoteWoo(k); }
    else if (FG.me) FG.triggerEmote(FG.me, k);
  };
});
document.getElementById('fgSpecNextBtn').onclick = () => FG.cycleSpectator(1);
document.getElementById('fgStartBtn').onclick = () => FG.startShow();
document.getElementById('fgMenuMusicBtn').onclick = () => {
  fgStats.music = !fgStats.music; saveFgStats(); FG.syncMenuUI();
  if (!fgStats.music) FGSFX.stopMusic();
};
document.getElementById('fgMusicHudBtn').onclick = () => {
  fgStats.music = !fgStats.music; saveFgStats(); FG.syncMenuUI();
  if (fgStats.music) FGSFX.startMusic(); else FGSFX.stopMusic();
};
document.getElementById('fgPauseHudBtn').onclick = () => FG.togglePause(true);
document.getElementById('fgResumeBtn').onclick = () => FG.togglePause(false);
document.getElementById('fgRestartBtn').onclick = () => { if (FG.netRole !== 'CLIENT') FG.launchRound(FG.roundType); };
document.getElementById('fgPauseMenuBtn').onclick = () => FG.enter();
document.getElementById('fgResMenuBtn').onclick = () => FG.enter();

/* -------------------- TURBO TACOT 3D SANDBOX CONTROLLER (v27.4) -------------------- */
const TT_STORAGE_KEYS = ['turbo-tacot-records', 'turbo-tacot-ghosts', 'turbo-tacot-selection', 'turbo-tacot-bots'];
const TURBO_TACOT = {
  active: false,
  frame: null,
  _rawHtml: null,
  _enterSeq: 0,
  async _loadBaseHtml() {
    if (this._rawHtml) return this._rawHtml;
    const res = await fetch('turbo-tacot/index.html', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    this._rawHtml = await res.text();
    return this._rawHtml;
  },
  _buildSrcDoc(raw) {
    if (!raw) return '';
    const initStore = {};
    for (const k of TT_STORAGE_KEYS) {
      try {
        const v = localStorage.getItem(k);
        if (v !== null) initStore[k] = v;
      } catch (_) {}
    }
    const safeJson = JSON.stringify(initStore).replace(/<\//g, '<\\/');
    const bridgeScript = `<script>(function(){`
      + `var S=${safeJson};`
      + `window.__TT_LS__={`
      + `getItem:function(k){return Object.prototype.hasOwnProperty.call(S,k)?S[k]:null;},`
      + `setItem:function(k,v){S[k]=String(v);try{window.parent.postMessage({type:'TT_STORAGE_SET',key:String(k),value:String(v)},'*');}catch(_){}},`
      + `removeItem:function(k){delete S[k];try{window.parent.postMessage({type:'TT_STORAGE_REMOVE',key:String(k)},'*');}catch(_){}}`
      + `};`
      + `window.addEventListener('keydown',function(e){`
      
      + `if((e.ctrlKey||e.metaKey)&&(e.code==='KeyD'||(e.key&&e.key.toLowerCase()==='d'))){e.preventDefault();}`
      + `},true);`
      + `function injectHubBtn(){`
      + `['.screen-menu','.screen-pause'].forEach(function(sel){`
      + `var sc=document.querySelector(sel);if(!sc||sc.querySelector('.tt-hub-ret'))return;`
      + `var b=document.createElement('button');b.className='btn secondary tt-hub-ret';b.textContent='🕹️ Retour BilIbA';`
      + `b.style.marginTop='4px';b.onclick=function(){try{window.parent.postMessage({type:'TT_RETURN_HUB'},'*');}catch(_){}};`
      + `var hint=sc.querySelector('.hint');if(hint)sc.insertBefore(b,hint);else sc.appendChild(b);`
      + `});}`
      + `var obs=new MutationObserver(injectHubBtn);`
      + `window.addEventListener('DOMContentLoaded',function(){injectHubBtn();if(document.body)obs.observe(document.body,{childList:true,subtree:true});});`
      + `})();<` + `/script>`;
    return raw.replace(/<head>/i, '<head>' + bridgeScript);
  },
  async enter() {
    this.leave();
    const seq = ++this._enterSeq;
    const root = document.getElementById('ttRoot');
    const mount = document.getElementById('ttMount');
    if (!root || !mount) return;
    this.active = true;
    root.classList.add('open');
    mount.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#fff;font:700 15px system-ui,sans-serif;">Chargement de Turbo Tacot 3D…</div>';
    try {
      const raw = await this._loadBaseHtml();
      if (!this.active || seq !== this._enterSeq) return;
      const html = this._buildSrcDoc(raw);
      const iframe = document.createElement('iframe');
      iframe.id = 'ttFrame';
      iframe.setAttribute('allow', 'autoplay; fullscreen');
      iframe.setAttribute('allowfullscreen', '');
      iframe.srcdoc = html;
      iframe.onload = () => {
        try { if (iframe.contentWindow) iframe.contentWindow.focus(); } catch (_) {}
        this.pushPartyState();
      };
      mount.innerHTML = '';
      mount.appendChild(iframe);
      this.frame = iframe;
    } catch (err) {
      if (seq !== this._enterSeq) return;
      mount.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;height:100%;color:#fff;font:700 14px system-ui,sans-serif;"><span>Impossible de charger Turbo Tacot 3D (' + String(err.message || err) + ')</span><button onclick="window.HUB && window.HUB.returnToHub()" style="padding:8px 16px;border-radius:10px;border:0;background:#FFD166;color:#16181D;font-weight:800;cursor:pointer;">Retour BilIbA</button></div>';
    }
  },
  leave() {
    this._enterSeq++;
    this.active = false;
    const root = document.getElementById('ttRoot');
    const mount = document.getElementById('ttMount');
    if (this.frame) {
      try { this.frame.srcdoc = ''; } catch (_) {}
      try { this.frame.remove(); } catch (_) {}
      this.frame = null;
    }
    if (mount) mount.innerHTML = '';
    if (root) root.classList.remove('open');
  },
  postToFrame(msg) {
    if (!this.active || !this.frame || !this.frame.contentWindow) return;
    try { this.frame.contentWindow.postMessage(msg, '*'); } catch (_) {}
  },
  buildPartyPayload() {
    const p = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    const nickInp = document.getElementById('hubNickInput');
    const myNick = (nickInp && nickInp.value.trim()) || (window.CS_BRIDGE ? window.CS_BRIDGE.getNick() : 'Joueur');
    if (!p || p.role === 'SOLO') {
      return { role: 'SOLO', roomCode: '', myCid: 'HOST', myNick, players: [{ cid: 'HOST', name: myNick, isHost: true }] };
    }
    return {
      role: p.role,
      roomCode: p.roomCode || '',
      myCid: p.role === 'HOST' ? 'HOST' : (p.clientCid || ''),
      myNick,
      players: (p.players || []).map(pl => { const nm = pl.name || 'Joueur'; const isAdm = window.CS_BRIDGE && window.CS_BRIDGE.isAdminName && window.CS_BRIDGE.isAdminName(nm); return { cid: pl.cid || (pl.isHost ? 'HOST' : ''), name: (isAdm && !/louis|👑/i.test(nm)) ? ('👑 ' + nm) : nm, isHost: !!pl.isHost }; })
    };
  },
  pushPartyState() {
    if (!this.active) return;
    this.postToFrame({ type: 'TT_PARTY_STATE', party: this.buildPartyPayload() });
    if (window.CS_BRIDGE && window.CS_BRIDGE.getLeaderboardData) {
      const lb = window.CS_BRIDGE.getLeaderboardData();
      this.postToFrame({ type: 'TT_HUB_RECORDS', records: (lb && lb.records && lb.records.tt) || {} });
    }
  },
  onHostInput(cid, input) {
    this.postToFrame({ type: 'TT_HOST_INPUT', cid, input });
  },
  onHostEvent(cid, ev) {
    this.postToFrame({ type: 'TT_HOST_EVENT', cid, ev });
  },
  onClientState(state) {
    this.postToFrame({ type: 'TT_CLIENT_STATE', state });
  },
  onClientEvent(ev) {
    this.postToFrame({ type: 'TT_CLIENT_EVENT', ev });
  },
  onPeerLeft(cid, name, reason, msg) {
    this.postToFrame({ type: 'TT_PEER_LEFT', cid, name, reason, msg });
  },
  getSummary() {
    try {
      const rec = JSON.parse(localStorage.getItem('turbo-tacot-records') || '{}');
      const entries = Object.entries(rec).filter(([, v]) => v && typeof v.time === 'number' && isFinite(v.time));
      if (!entries.length) return '🏁 0 / 4 Records • ❄️ Glace-Néon • 👻 WR Fantôme • 🌐 Multi P2P';
      entries.sort((a, b) => a[1].time - b[1].time);
      const best = entries[0][1];
      const mm = Math.floor(best.time / 60);
      const ss = (best.time % 60).toFixed(2).padStart(5, '0');
      return `🏆 ${entries.length} / 4 Records • Meilleur : ${mm}:${ss} (${best.driver || 'Pilote'}) • 🌐 Multi P2P`;
    } catch (_) {
      return '🏁 4 Circuits (dont Glace-Néon) • 6 Pilotes • 🌐 Multi P2P';
    }
  }
};


/* -------------------- BOUÉE PROUT 3D COOP ONLINE SANDBOX CONTROLLER (v27.4) -------------------- */
const BP_STORAGE_KEYS = ['boueeprout_best_1','boueeprout_best_2','boueeprout_best_3','boueeprout_best_4','boueeprout_best_5','boueeprout_best_6','boueeprout_best_7','boueeprout_best_8','boueeprout_skin'];
const BOUEE_PROUT = {
  active: false,
  frame: null,
  _rawHtml: null,
  _enterSeq: 0,
  async _loadBaseHtml() {
    if (this._rawHtml) return this._rawHtml;
    const res = await fetch('bouee-prout/index.html', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    this._rawHtml = await res.text();
    return this._rawHtml;
  },
  _buildSrcDoc(raw) {
    if (!raw) return '';
    const initStore = {};
    for (const k of BP_STORAGE_KEYS) {
      try {
        const v = localStorage.getItem(k);
        if (v !== null) initStore[k] = v;
      } catch (_) {}
    }
    const safeJson = JSON.stringify(initStore).replace(/<\//g, '<\\/');
    const bridgeScript = '<script>(function(){'
      + 'var S=' + safeJson + ';'
      + 'window.__BP_LS__={'
      + 'getItem:function(k){return Object.prototype.hasOwnProperty.call(S,k)?S[k]:null;},'
      + 'setItem:function(k,v){S[k]=String(v);try{window.parent.postMessage({type:"BP_STORAGE_SET",key:String(k),value:String(v)},"*");}catch(_){}},'
      + 'removeItem:function(k){delete S[k];try{window.parent.postMessage({type:"BP_STORAGE_REMOVE",key:String(k)},"*");}catch(_){}}'
      + '};'
      + 'window.addEventListener("keydown",function(e){'
      
      + 'if((e.ctrlKey||e.metaKey)&&(e.code==="KeyD"||(e.key&&e.key.toLowerCase()==="d"))){e.preventDefault();}'
      + '},true);'
      + '})();<' + '/script>';
    return raw.replace(/<head>/i, '<head>' + bridgeScript);
  },
  async enter() {
    this.leave();
    const seq = ++this._enterSeq;
    const root = document.getElementById('bpRoot');
    const mount = document.getElementById('bpMount');
    if (!root || !mount) return;
    this.active = true;
    root.classList.add('open');
    mount.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#fff;font:700 15px system-ui,sans-serif;">Chargement de Bouée Prout 3D…</div>';
    try {
      const raw = await this._loadBaseHtml();
      if (!this.active || seq !== this._enterSeq) return;
      const htmlDoc = this._buildSrcDoc(raw);
      const iframe = document.createElement('iframe');
      iframe.id = 'bpFrame';
      iframe.setAttribute('allow', 'autoplay; fullscreen');
      iframe.setAttribute('allowfullscreen', '');
      iframe.srcdoc = htmlDoc;
      iframe.onload = () => {
        try { if (iframe.contentWindow) iframe.contentWindow.focus(); } catch (_) {}
        this.pushPartyState();
      };
      mount.innerHTML = '';
      mount.appendChild(iframe);
      this.frame = iframe;
    } catch (err) {
      if (seq !== this._enterSeq) return;
      mount.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;height:100%;color:#fff;font:700 14px system-ui,sans-serif;"><span>Impossible de charger Bouée Prout 3D (' + String(err.message || err) + ')</span><button onclick="window.HUB && window.HUB.returnToHub()" style="padding:8px 16px;border-radius:10px;border:0;background:#FFD166;color:#16181D;font-weight:800;cursor:pointer;">Retour BilIbA</button></div>';
    }
  },
  leave() {
    this._enterSeq++;
    this.active = false;
    this.frame = null;
    const root = document.getElementById('bpRoot');
    const mount = document.getElementById('bpMount');
    if (mount) mount.innerHTML = '';
    if (root) root.classList.remove('open');
  },
  postToFrame(msg) {
    if (!this.active || !this.frame || !this.frame.contentWindow) return;
    try { this.frame.contentWindow.postMessage(msg, '*'); } catch (_) {}
  },
  pushPartyState() {
    if (!this.active) return;
    this.postToFrame({ type: 'BP_PARTY_STATE', party: TURBO_TACOT.buildPartyPayload() });
    if (window.CS_BRIDGE && window.CS_BRIDGE.getLeaderboardData) {
      const lb = window.CS_BRIDGE.getLeaderboardData();
      this.postToFrame({ type: 'BP_HUB_RECORDS', records: (lb && lb.records && lb.records.bp) || {} });
    }
  },
  onHostInput(cid, input) { this.postToFrame({ type: 'BP_HOST_INPUT', cid, input }); },
  onHostEvent(cid, ev) { this.postToFrame({ type: 'BP_HOST_EVENT', cid, ev }); },
  onClientState(state) { this.postToFrame({ type: 'BP_CLIENT_STATE', state }); },
  onClientEvent(ev) { this.postToFrame({ type: 'BP_CLIENT_EVENT', ev }); },
  onPeerLeft(cid, name, reason, msg) { this.postToFrame({ type: 'BP_PEER_LEFT', cid, name, reason, msg }); },
  getSummary() {
    try {
      let best = Infinity, bestN = 0;
      for (let n = 1; n <= 8; n++) {
        const v = parseFloat(localStorage.getItem('boueeprout_best_' + n));
        if (v > 0 && v < best) { best = v; bestN = n; }
      }
      if (!isFinite(best)) return '🛟 7 Zones Piégées • 1–4 Local / 2–8 Coop Online';
      const mm = Math.floor(best / 60), ss = (best % 60).toFixed(2).padStart(5, '0');
      return '🏆 Meilleur temps : ' + mm + ':' + ss + ' (' + bestN + 'J) • 🌐 Coop Multi P2P';
    } catch (_) {
      return '🛟 7 Zones Piégées • 1–4 Local / 2–8 Coop Online';
    }
  }
};


/* -------------------- ROULÉ-BOULÉ 3D (NOUVEAU FALL GUYS) ONLINE SANDBOX CONTROLLER (v28.1) -------------------- */
const RB_STORAGE_KEYS = ['rb_save'];
const ROULE_BOULE = {
  active: false,
  frame: null,
  _rawHtml: null,
  _enterSeq: 0,
  async _loadBaseHtml() {
    if (this._rawHtml) return this._rawHtml;
    const res = await fetch('roule-boule/hub.html', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    this._rawHtml = await res.text();
    return this._rawHtml;
  },
  _buildSrcDoc(raw) {
    if (!raw) return '';
    const initStore = {};
    for (const k of RB_STORAGE_KEYS) {
      try {
        const v = localStorage.getItem(k);
        if (v !== null) initStore[k] = v;
      } catch (_) {}
    }
    const safeJson = JSON.stringify(initStore).replace(/<\//g, '<\\/');
    const bridgeScript = '<script>(function(){'
      + 'var S=' + safeJson + ';'
      + 'window.__RB_LS__={'
      + 'getItem:function(k){return Object.prototype.hasOwnProperty.call(S,k)?S[k]:null;},'
      + 'setItem:function(k,v){S[k]=String(v);try{window.parent.postMessage({type:"RB_STORAGE_SET",key:String(k),value:String(v)},"*");}catch(_){}},'
      + 'removeItem:function(k){delete S[k];try{window.parent.postMessage({type:"RB_STORAGE_REMOVE",key:String(k)},"*");}catch(_){}}'
      + '};'
      + 'window.addEventListener("keydown",function(e){'
      
      + 'if((e.ctrlKey||e.metaKey)&&(e.code==="KeyD"||(e.key&&e.key.toLowerCase()==="d"))){e.preventDefault();}'
      + '},true);'
      + '})();<' + '/script>';
    return raw.replace(/<head>/i, '<head>' + bridgeScript);
  },
  async enter() {
    this.leave();
    const seq = ++this._enterSeq;
    const root = document.getElementById('rbRoot');
    const mount = document.getElementById('rbMount');
    if (!root || !mount) return;
    this.active = true;
    root.classList.add('open');
    mount.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#fff;font:700 15px system-ui,sans-serif;">Chargement de Roulé-Boulé 3D…</div>';
    try {
      const raw = await this._loadBaseHtml();
      if (!this.active || seq !== this._enterSeq) return;
      const htmlDoc = this._buildSrcDoc(raw);
      const iframe = document.createElement('iframe');
      iframe.id = 'rbFrame';
      iframe.setAttribute('allow', 'autoplay; fullscreen');
      iframe.setAttribute('allowfullscreen', '');
      iframe.srcdoc = htmlDoc;
      iframe.onload = () => {
        try { if (iframe.contentWindow) iframe.contentWindow.focus(); } catch (_) {}
        this.pushPartyState();
      };
      mount.innerHTML = '';
      mount.appendChild(iframe);
      this.frame = iframe;
    } catch (err) {
      if (seq !== this._enterSeq) return;
      mount.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;height:100%;color:#fff;font:700 14px system-ui,sans-serif;"><span>Impossible de charger Roulé-Boulé 3D (' + String(err.message || err) + ')</span><button onclick="window.HUB && window.HUB.returnToHub()" style="padding:8px 16px;border-radius:10px;border:0;background:#FFD166;color:#16181D;font-weight:800;cursor:pointer;">Retour BilIbA</button></div>';
    }
  },
  leave() {
    this._enterSeq++;
    this.active = false;
    this.frame = null;
    const root = document.getElementById('rbRoot');
    const mount = document.getElementById('rbMount');
    if (mount) mount.innerHTML = '';
    if (root) root.classList.remove('open');
  },
  postToFrame(msg) {
    if (!this.active || !this.frame || !this.frame.contentWindow) return;
    try { this.frame.contentWindow.postMessage(msg, '*'); } catch (_) {}
  },
  pushPartyState() {
    if (!this.active) return;
    this.postToFrame({ type: 'RB_PARTY_STATE', party: TURBO_TACOT.buildPartyPayload() });
  },
  onHostInput(cid, input) { this.postToFrame({ type: 'RB_HOST_INPUT', cid, input }); },
  onHostEvent(cid, ev) { this.postToFrame({ type: 'RB_HOST_EVENT', cid, ev }); },
  onClientState(state) { this.postToFrame({ type: 'RB_CLIENT_STATE', state }); },
  onClientEvent(ev) { this.postToFrame({ type: 'RB_CLIENT_EVENT', ev }); },
  onPeerLeft(cid, name, reason, msg) { this.postToFrame({ type: 'RB_PEER_LEFT', cid, name, reason, msg }); },
  getSummary() {
    try {
      const s = JSON.parse(localStorage.getItem('rb_save') || '{}');
      const wins = Number(s.wins) || 0;
      const coins = Number(s.coins) || 0;
      const games = Number(s.games) || 0;
      if (wins > 0 || coins > 0 || games > 0) {
        return '👑 ' + wins + ' Victoire' + (wins > 1 ? 's' : '') + ' • 🪙 ' + coins + ' pièces • 15 Cartes • 🌐 Multi P2P';
      }
      return '👑 15 Cartes • 24 Boules • Garde-robe • 🌐 Multi P2P';
    } catch (_) {
      return '👑 15 Cartes • 24 Boules • Garde-robe • 🌐 Multi P2P';
    }
  }
};


/* -------------------- GUIMAUVES EN BAGARRE MULTI P2P SANDBOX CONTROLLER (v28.7) -------------------- */
const GUIMAUVES = {
  active: false,
  frame: null,
  _rawHtml: null,
  _enterSeq: 0,
  async _loadBaseHtml() {
    if (this._rawHtml) return this._rawHtml;
    const res = await fetch('guimauves/hub.html', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    this._rawHtml = await res.text();
    return this._rawHtml;
  },
  async enter() {
    this.leave();
    const seq = ++this._enterSeq;
    const root = document.getElementById('gmRoot');
    const mount = document.getElementById('gmMount');
    if (!root || !mount) return;
    this.active = true;
    root.classList.add('open');
    mount.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#fff;font:700 15px system-ui,sans-serif;">Chargement de Guimauves en bagarre…</div>';
    try {
      const raw = await this._loadBaseHtml();
      if (!this.active || seq !== this._enterSeq) return;
      const iframe = document.createElement('iframe');
      iframe.id = 'gmFrame';
      iframe.setAttribute('allow', 'autoplay; fullscreen');
      iframe.setAttribute('allowfullscreen', '');
      iframe.srcdoc = raw;
      iframe.onload = () => {
        try { if (iframe.contentWindow) iframe.contentWindow.focus(); } catch (_) {}
        this.pushPartyState();
      };
      mount.innerHTML = '';
      mount.appendChild(iframe);
      this.frame = iframe;
    } catch (err) {
      if (seq !== this._enterSeq) return;
      mount.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;height:100%;color:#fff;font:700 14px system-ui,sans-serif;"><span>Impossible de charger Guimauves (' + String(err.message || err) + ')</span><button onclick="window.ARCADE_HUB && window.ARCADE_HUB.openHub(true)" style="padding:8px 16px;border-radius:10px;border:0;background:#FFD166;color:#16181D;font-weight:800;cursor:pointer;">Retour Biliba</button></div>';
    }
  },
  leave() {
    this._enterSeq++;
    this.active = false;
    this.frame = null;
    const root = document.getElementById('gmRoot');
    const mount = document.getElementById('gmMount');
    if (mount) mount.innerHTML = '';
    if (root) root.classList.remove('open');
  },
  postToFrame(msg) {
    if (!this.active || !this.frame || !this.frame.contentWindow) return;
    try { this.frame.contentWindow.postMessage(msg, '*'); } catch (_) {}
  },
  pushPartyState() {
    if (!this.active) return;
    this.postToFrame({ type: 'GM_PARTY_STATE', party: TURBO_TACOT.buildPartyPayload() });
  },
  onHostInput(cid, input) { this.postToFrame({ type: 'GM_HOST_INPUT', cid, input }); },
  onHostEvent(cid, ev) { this.postToFrame({ type: 'GM_HOST_EVENT', cid, ev }); },
  onClientState(state) { this.postToFrame({ type: 'GM_CLIENT_STATE', state }); },
  onClientEvent(ev) { this.postToFrame({ type: 'GM_CLIENT_EVENT', ev }); },
  onPeerLeft(cid, name, reason, msg) { this.postToFrame({ type: 'GM_PEER_LEFT', cid, name, reason, msg }); }
};

/* -------------------- PANIQUE EN CUISINE COOP MULTI P2P SANDBOX CONTROLLER (v28.14) -------------------- */
const PANIQUE_CUISINE = {
  active: false,
  frame: null,
  _rawHtml: null,
  _enterSeq: 0,
  async _loadBaseHtml() {
    if (this._rawHtml) return this._rawHtml;
    const res = await fetch('panique-cuisine/index.html', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    this._rawHtml = await res.text();
    return this._rawHtml;
  },
  async enter() {
    this.leave();
    const seq = ++this._enterSeq;
    const root = document.getElementById('pcRoot');
    const mount = document.getElementById('pcMount');
    if (!root || !mount) return;
    this.active = true;
    root.classList.add('open');
    mount.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#fff;font:700 15px system-ui,sans-serif;">Chargement de Panique en Cuisine…</div>';
    try {
      const raw = await this._loadBaseHtml();
      if (!this.active || seq !== this._enterSeq) return;
      const iframe = document.createElement('iframe');
      iframe.id = 'pcFrame';
      iframe.setAttribute('allow', 'autoplay; fullscreen');
      iframe.setAttribute('allowfullscreen', '');
      iframe.srcdoc = raw;
      iframe.onload = () => {
        try { if (iframe.contentWindow) iframe.contentWindow.focus(); } catch (_) {}
        this.pushPartyState();
      };
      mount.innerHTML = '';
      mount.appendChild(iframe);
      this.frame = iframe;
    } catch (err) {
      if (seq !== this._enterSeq) return;
      mount.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;height:100%;color:#fff;font:700 14px system-ui,sans-serif;"><span>Impossible de charger Panique en Cuisine (' + String(err.message || err) + ')</span><button onclick="window.ARCADE_HUB && window.ARCADE_HUB.openHub(true)" style="padding:8px 16px;border-radius:10px;border:0;background:#FFD166;color:#16181D;font-weight:800;cursor:pointer;">Retour Biliba</button></div>';
    }
  },
  leave() {
    this._enterSeq++;
    this.active = false;
    this.frame = null;
    const root = document.getElementById('pcRoot');
    const mount = document.getElementById('pcMount');
    if (mount) mount.innerHTML = '';
    if (root) root.classList.remove('open');
  },
  postToFrame(msg) {
    if (!this.active || !this.frame || !this.frame.contentWindow) return;
    try { this.frame.contentWindow.postMessage(msg, '*'); } catch (_) {}
  },
  pushPartyState() {
    if (!this.active) return;
    this.postToFrame({ type: 'PC_PARTY_STATE', party: TURBO_TACOT.buildPartyPayload() });
  },
  onHostInput(cid, input) { this.postToFrame({ type: 'PC_HOST_INPUT', cid, input }); },
  onHostEvent(cid, ev) { this.postToFrame({ type: 'PC_HOST_EVENT', cid, ev }); },
  onClientState(state) { this.postToFrame({ type: 'PC_CLIENT_STATE', state }); },
  onClientEvent(ev) { this.postToFrame({ type: 'PC_CLIENT_EVENT', ev }); },
  onPeerLeft(cid, name, reason, msg) { this.postToFrame({ type: 'PC_PEER_LEFT', cid, name, reason, msg }); },
  KITCHENS: { bistrot: 'Bistrot Tranquille', tournant: 'Plateau Tournant', banquise: 'Banquise Givrée', rafiot: 'Rafiot Tangueur', camion: 'Camion à Frites', lune: 'Cuisine Lunaire', hante: 'Resto Hanté', foraine: 'Fête Foraine' },
  readSave() {
    try { const s = JSON.parse(localStorage.getItem('paniquecuisine_save') || '{}'); return (s && typeof s === 'object') ? s : {}; } catch (_) { return {}; }
  },
  getSummary() {
    const s = this.readSave();
    const stars = Object.values(s.stars || {}).reduce((n, v) => n + Math.max(0, Math.min(3, +v || 0)), 0);
    const max = Object.keys(this.KITCHENS).length * 3;
    return `⭐ ${stars}/${max} · 🍽️ ${s.served || 0} plats`;
  }
};

/* -------------------- KOFI RYTHMIQUE — JEU DE RYTHME MULTI P2P SANDBOX CONTROLLER (v28.15) -------------------- */
const KOFI_RYTHMIQUE = {
  active: false,
  frame: null,
  _rawHtml: null,
  _enterSeq: 0,
  async _loadBaseHtml() {
    if (this._rawHtml) return this._rawHtml;
    const res = await fetch('kofi-rythmique/index.html', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    this._rawHtml = await res.text();
    return this._rawHtml;
  },
  async enter() {
    this.leave();
    const seq = ++this._enterSeq;
    const root = document.getElementById('krRoot');
    const mount = document.getElementById('krMount');
    if (!root || !mount) return;
    this.active = true;
    root.classList.add('open');
    mount.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#fff;font:700 15px system-ui,sans-serif;">Chargement de Kofi Rythmique…</div>';
    try {
      const raw = await this._loadBaseHtml();
      if (!this.active || seq !== this._enterSeq) return;
      const iframe = document.createElement('iframe');
      iframe.id = 'krFrame';
      iframe.setAttribute('allow', 'autoplay; fullscreen; gamepad');
      iframe.setAttribute('allowfullscreen', '');
      iframe.srcdoc = raw;
      iframe.onload = () => {
        try { if (iframe.contentWindow) iframe.contentWindow.focus(); } catch (_) {}
        this.pushPartyState();
      };
      mount.innerHTML = '';
      mount.appendChild(iframe);
      this.frame = iframe;
    } catch (err) {
      if (seq !== this._enterSeq) return;
      mount.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;height:100%;color:#fff;font:700 14px system-ui,sans-serif;"><span>Impossible de charger Kofi Rythmique (' + String(err.message || err) + ')</span><button onclick="window.ARCADE_HUB && window.ARCADE_HUB.openHub(true)" style="padding:8px 16px;border-radius:10px;border:0;background:#FFD166;color:#16181D;font-weight:800;cursor:pointer;">Retour Biliba</button></div>';
    }
  },
  leave() {
    this._enterSeq++;
    this.active = false;
    this.frame = null;
    const root = document.getElementById('krRoot');
    const mount = document.getElementById('krMount');
    if (mount) mount.innerHTML = '';
    if (root) root.classList.remove('open');
  },
  postToFrame(msg) {
    if (!this.active || !this.frame || !this.frame.contentWindow) return;
    try { this.frame.contentWindow.postMessage(msg, '*'); } catch (_) {}
  },
  pushPartyState() {
    if (!this.active) return;
    this.postToFrame({ type: 'KR_PARTY_STATE', party: TURBO_TACOT.buildPartyPayload() });
  },
  onHostInput(cid, input) { this.postToFrame({ type: 'KR_HOST_INPUT', cid, input }); },
  onHostEvent(cid, ev) { this.postToFrame({ type: 'KR_HOST_EVENT', cid, ev }); },
  onClientState(state) { this.postToFrame({ type: 'KR_CLIENT_STATE', state }); },
  onClientEvent(ev) { this.postToFrame({ type: 'KR_CLIENT_EVENT', ev }); },
  onPeerLeft(cid, name, reason, msg) { this.postToFrame({ type: 'KR_PEER_LEFT', cid, name, reason, msg }); },
  getSummary() {
    try {
      const sv = JSON.parse(localStorage.getItem('kofi_rythmique_v1') || 'null');
      const best = sv && sv.best ? Object.values(sv.best) : [];
      if (!best.length) return '🎶 6 Morceaux procéduraux • ⚔️ Duel écran partagé • 🌐 Multi P2P';
      const top = best.reduce((a, b) => (b.score > a.score ? b : a));
      return '🏆 Meilleur score : ' + Number(top.score).toLocaleString('fr-FR') + ' (' + top.grade + ') • ' + (sv.plays || 0) + ' danses • 🌐 Multi P2P';
    } catch (_) {
      return '🎶 6 Morceaux procéduraux • ⚔️ Duel écran partagé • 🌐 Multi P2P';
    }
  }
};

window.addEventListener('message', (ev) => {
  const d = ev && ev.data;
  if (!d || typeof d !== 'object') return;
  if (d.type === 'RB_STORAGE_SET' && d.key === 'rb_save') {
    try { localStorage.setItem(d.key, String(d.value)); } catch (_) {}
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshStats();
  } else if (d.type === 'RB_STORAGE_REMOVE' && d.key === 'rb_save') {
    try { localStorage.removeItem(d.key); } catch (_) {}
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshStats();
  } else if (d.type === 'RB_PROGRESS') {
    if (window.CS_BRIDGE && window.CS_BRIDGE.recordFgProgress) {
      window.CS_BRIDGE.recordFgProgress(!!d.isCrown);
    }
    if (d.isCrown && window.ARCADE_HUB && window.ARCADE_HUB.bumpChallenge) {
      window.ARCADE_HUB.bumpChallenge('fg_crown', 1);
    }
    if (window.ARCADE_HUB) {
      window.ARCADE_HUB.refreshStats();
      window.ARCADE_HUB.refreshLeaderboardUI();
    }
  } else if (d.type === 'RB_RETURN_HUB') {
    if (window.ARCADE_HUB) window.ARCADE_HUB.openHub(true);
  } else if (d.type === 'RB_NET_READY') {
    ROULE_BOULE.pushPartyState();
  } else if (d.type === 'RB_SEND_STATE' && d.state && window.CS_BRIDGE) {
    window.CS_BRIDGE.broadcastRbState(d.state);
  } else if (d.type === 'RB_SEND_INPUT' && d.input && window.CS_BRIDGE) {
    window.CS_BRIDGE.sendRbInputToHost(d.input);
  } else if (d.type === 'RB_BROADCAST_EVENT' && d.ev && window.CS_BRIDGE) {
    window.CS_BRIDGE.broadcastHubEvent(d.ev);
  } else if (d.type === 'RB_SEND_PEER_EVENT' && d.cid && d.ev && window.CS_BRIDGE) {
    window.CS_BRIDGE.sendToPeerEvent(d.cid, d.ev);
  } else if (d.type === 'RB_SEND_HOST_EVENT' && d.ev && window.CS_BRIDGE) {
    window.CS_BRIDGE.sendToHostEvent(d.ev);
  } else if (d.type === 'GM_RETURN_HUB') {
    if (window.ARCADE_HUB) window.ARCADE_HUB.openHub(true);
  } else if (d.type === 'GM_STATE' && d.state && window.CS_BRIDGE) {
    window.CS_BRIDGE.broadcastGmState(d.state);
  } else if (d.type === 'GM_INPUT' && d.input && window.CS_BRIDGE) {
    window.CS_BRIDGE.sendGmInputToHost(d.input);
  } else if (d.type === 'GM_EVENT' && d.ev && window.CS_BRIDGE) {
    const p = window.CS_BRIDGE.getPartyState();
    if (p && p.role === 'HOST') window.CS_BRIDGE.broadcastHubEvent({ type: 'GM_EVENT', ev: d.ev });
    else if (p && p.role === 'CLIENT') window.CS_BRIDGE.sendToHostEvent({ type: 'GM_EVENT', ev: d.ev });
  } else if (d.type === 'KR_RETURN_HUB') {
    if (window.ARCADE_HUB) window.ARCADE_HUB.openHub(true);
  } else if (d.type === 'KR_NET_READY') {
    KOFI_RYTHMIQUE.pushPartyState();
  } else if (d.type === 'KR_STORAGE_SET' || d.type === 'KR_RESULT') {
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshStats();
  } else if (d.type === 'KR_STATE' && d.state && window.CS_BRIDGE) {
    window.CS_BRIDGE.broadcastKrState(d.state);
  } else if (d.type === 'KR_INPUT' && d.input && window.CS_BRIDGE) {
    window.CS_BRIDGE.sendKrInputToHost(d.input);
  } else if (d.type === 'KR_EVENT' && d.ev && window.CS_BRIDGE) {
    const p = window.CS_BRIDGE.getPartyState();
    if (p && p.role === 'HOST') window.CS_BRIDGE.broadcastHubEvent({ type: 'KR_EVENT', ev: d.ev });
    else if (p && p.role === 'CLIENT') window.CS_BRIDGE.sendToHostEvent({ type: 'KR_EVENT', ev: d.ev });
  } else if (d.type === 'PC_RETURN_HUB') {
    if (window.ARCADE_HUB) window.ARCADE_HUB.openHub(true);
  } else if (d.type === 'PC_NET_READY') {
    PANIQUE_CUISINE.pushPartyState();
  } else if (d.type === 'PC_STATE' && d.state && window.CS_BRIDGE) {
    window.CS_BRIDGE.broadcastPcState(d.state);
  } else if (d.type === 'PC_INPUT' && d.input && window.CS_BRIDGE) {
    window.CS_BRIDGE.sendPcInputToHost(d.input);
  } else if (d.type === 'PC_EVENT' && d.ev && window.CS_BRIDGE) {
    const p = window.CS_BRIDGE.getPartyState();
    if (p && p.role === 'HOST') window.CS_BRIDGE.broadcastHubEvent({ type: 'PC_EVENT', ev: d.ev });
    else if (p && p.role === 'CLIENT') window.CS_BRIDGE.sendToHostEvent({ type: 'PC_EVENT', ev: d.ev });
  } else if (d.type === 'PC_FINISHED') {
    if (window.CS_BRIDGE && window.CS_BRIDGE.syncGameRecords) window.CS_BRIDGE.syncGameRecords(true);
    if (window.ARCADE_HUB && window.ARCADE_HUB.bumpChallenge) {
      const sv = Math.max(0, Math.min(60, Math.round(+d.served || 0)));
      if (sv) window.ARCADE_HUB.bumpChallenge('pc_serve', sv);
      if ((+d.stars || 0) >= 3) window.ARCADE_HUB.bumpChallenge('pc_star3', 1);
      if (d.versusWin) window.ARCADE_HUB.bumpChallenge('pc_vs', 1);
    }
    if (window.ARCADE_HUB) { window.ARCADE_HUB.refreshStats(); window.ARCADE_HUB.refreshLeaderboardUI(); }
    if (window.HUB_AP && window.HUB_AP.renderAll) window.HUB_AP.renderAll();
  } else if (d.type === 'BP_STORAGE_SET' && typeof d.key === 'string' && d.key.startsWith('boueeprout_')) {
    try { localStorage.setItem(d.key, String(d.value)); } catch (_) {}
    if (window.CS_BRIDGE && window.CS_BRIDGE.syncGameRecords) window.CS_BRIDGE.syncGameRecords(true);
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshStats();
  } else if (d.type === 'BP_FINISHED') {
    if (window.CS_BRIDGE && window.CS_BRIDGE.syncGameRecords) window.CS_BRIDGE.syncGameRecords(true);
    if (window.ARCADE_HUB && window.ARCADE_HUB.bumpChallenge) window.ARCADE_HUB.bumpChallenge('bp_fin', 1);
    BOUEE_PROUT.pushPartyState();
  } else if (d.type === 'BP_STORAGE_REMOVE' && typeof d.key === 'string' && d.key.startsWith('boueeprout_')) {
    try { localStorage.removeItem(d.key); } catch (_) {}
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshStats();
  } else if (d.type === 'BP_RETURN_HUB') {
    if (window.ARCADE_HUB) window.ARCADE_HUB.openHub(true);
  } else if (d.type === 'BP_NET_READY') {
    BOUEE_PROUT.pushPartyState();
  } else if (d.type === 'BP_SEND_STATE' && d.state && window.CS_BRIDGE) {
    window.CS_BRIDGE.broadcastBpState(d.state);
  } else if (d.type === 'BP_SEND_INPUT' && d.input && window.CS_BRIDGE) {
    window.CS_BRIDGE.sendBpInputToHost(d.input);
  } else if (d.type === 'BP_BROADCAST_EVENT' && d.ev && window.CS_BRIDGE) {
    window.CS_BRIDGE.broadcastHubEvent(d.ev);
  } else if (d.type === 'BP_SEND_PEER_EVENT' && d.cid && d.ev && window.CS_BRIDGE) {
    window.CS_BRIDGE.sendToPeerEvent(d.cid, d.ev);
  } else if (d.type === 'BP_SEND_HOST_EVENT' && d.ev && window.CS_BRIDGE) {
    window.CS_BRIDGE.sendToHostEvent(d.ev);
  } else if (d.type === 'TT_STORAGE_SET' && typeof d.key === 'string' && d.key.startsWith('turbo-tacot-')) {
    try { localStorage.setItem(d.key, String(d.value)); } catch (_) {}
    if (d.key === 'turbo-tacot-records') {
      if (window.CS_BRIDGE && window.CS_BRIDGE.syncGameRecords) window.CS_BRIDGE.syncGameRecords(true);
      if (window.ARCADE_HUB && window.ARCADE_HUB.bumpChallenge) window.ARCADE_HUB.bumpChallenge('tt_rec', 1);
    }
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshStats();
  } else if (d.type === 'TT_RACE_FINISHED') {
    if (window.CS_BRIDGE && window.CS_BRIDGE.syncGameRecords) window.CS_BRIDGE.syncGameRecords(true);
    if (window.ARCADE_HUB && window.ARCADE_HUB.bumpChallenge) window.ARCADE_HUB.bumpChallenge('tt_rec', 1);
    TURBO_TACOT.pushPartyState();
  } else if (d.type === 'TT_STORAGE_REMOVE' && typeof d.key === 'string' && d.key.startsWith('turbo-tacot-')) {
    try { localStorage.removeItem(d.key); } catch (_) {}
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshStats();
  } else if (d.type === 'TT_RETURN_HUB') {
    if (window.ARCADE_HUB) window.ARCADE_HUB.openHub(true);
  } else if (d.type === 'TT_NET_READY') {
    TURBO_TACOT.pushPartyState();
  } else if (d.type === 'TT_SEND_STATE' && d.state && window.CS_BRIDGE) {
    window.CS_BRIDGE.broadcastTtState(d.state);
  } else if (d.type === 'TT_SEND_INPUT' && d.input && window.CS_BRIDGE) {
    window.CS_BRIDGE.sendTtInputToHost(d.input);
  } else if (d.type === 'TT_BROADCAST_EVENT' && d.ev && window.CS_BRIDGE) {
    window.CS_BRIDGE.broadcastHubEvent(d.ev);
  } else if (d.type === 'TT_SEND_PEER_EVENT' && d.cid && d.ev && window.CS_BRIDGE) {
    window.CS_BRIDGE.sendToPeerEvent(d.cid, d.ev);
  } else if (d.type === 'TT_SEND_HOST_EVENT' && d.ev && window.CS_BRIDGE) {
    window.CS_BRIDGE.sendToHostEvent(d.ev);
  }
});

/* -------------------- MULTI-GAME ARCADE HUB CONTROLLER (v21.0) -------------------- */
const ARCADE_HUB = {
  openHub(notifyParty = true) {
    const party = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    if (notifyParty && party && party.role === 'HOST' && window.ACTIVE_GAME !== 'hub') {
      window.CS_BRIDGE.broadcastHubEvent({ type: 'HUB_RETURN' });
    }
    if (window.CS_BRIDGE) window.CS_BRIDGE.leaveToHub(true);
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.leave();
    FG.leave();
    TURBO_TACOT.leave();
    BOUEE_PROUT.leave();
    ROULE_BOULE.leave();
    GUIMAUVES.leave();
    PANIQUE_CUISINE.leave();
    KOFI_RYTHMIQUE.leave();
    window.ACTIVE_GAME = 'hub';
    document.getElementById('gameHub').classList.add('open');
    if (window.CS_BRIDGE && window.CS_BRIDGE.refreshPublicRoom) window.CS_BRIDGE.refreshPublicRoom();
    if (window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
    this.refreshAll();
  },
  /* Ferme tous les jeux (historiques + plugins games/) avant d'en lancer un autre */
  leaveAllGames() {
    if (window.CS_BRIDGE) window.CS_BRIDGE.leaveToHub(true);
    FG.leave();
    TURBO_TACOT.leave();
    BOUEE_PROUT.leave();
    ROULE_BOULE.leave();
    GUIMAUVES.leave();
    PANIQUE_CUISINE.leave();
    KOFI_RYTHMIQUE.leave();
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
  launchCS(fromHostSignal = false) {
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (!this.ensureAccountAllowed()) return;
    const party = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    if (!fromHostSignal && party && party.role === 'CLIENT') {
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = '⏳ Seul l\'Hôte du salon peut choisir le jeu ! Quitte le salon pour jouer en Solo.'; hs.className = 'hub-status-msg err'; }
      return;
    }
    if (!fromHostSignal && party && party.role === 'HOST') {
      window.CS_BRIDGE.broadcastHubEvent({ type: 'HUB_LAUNCH', game: 'cs' });
    }
    FG.leave();
    TURBO_TACOT.leave();
    BOUEE_PROUT.leave();
    ROULE_BOULE.leave();
    GUIMAUVES.leave();
    PANIQUE_CUISINE.leave();
    KOFI_RYTHMIQUE.leave();
    document.getElementById('gameHub').classList.remove('open');
    document.getElementById('hubAcctModal').classList.remove('open');
    window.ACTIVE_GAME = 'cs';
    if (window.CS_BRIDGE && window.CS_BRIDGE.refreshPublicRoom) window.CS_BRIDGE.refreshPublicRoom();
    if (window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
    const _ni = document.getElementById('hubNickInput');
    const nick = (_ni && _ni.value.trim()) || 'Invité';
    if (window.CS_BRIDGE) window.CS_BRIDGE.enter(nick);
  },
  launchRouleBoule(fromHostSignal = false) {
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (!this.ensureAccountAllowed()) return;
    const party = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    if (!fromHostSignal && party && party.role === 'CLIENT') {
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = "⏳ Seul l'Hôte du salon peut choisir le jeu ! Quitte le salon pour jouer en Solo."; hs.className = 'hub-status-msg err'; }
      return;
    }
    if (!fromHostSignal && party && party.role === 'HOST') {
      window.CS_BRIDGE.broadcastHubEvent({ type: 'HUB_LAUNCH', game: 'rouleboule' });
    }
    if (window.CS_BRIDGE) window.CS_BRIDGE.leaveToHub(true);
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.leave();
    FG.leave();
    TURBO_TACOT.leave();
    BOUEE_PROUT.leave();
    GUIMAUVES.leave();
    PANIQUE_CUISINE.leave();
    KOFI_RYTHMIQUE.leave();
    document.getElementById('gameHub').classList.remove('open');
    document.getElementById('hubAcctModal').classList.remove('open');
    window.ACTIVE_GAME = 'rouleboule';
    if (window.CS_BRIDGE && window.CS_BRIDGE.refreshPublicRoom) window.CS_BRIDGE.refreshPublicRoom();
    if (window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
    ROULE_BOULE.enter();
  },
  launchGuimauves(fromHostSignal = false) {
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (!this.ensureAccountAllowed()) return;
    const party = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    if (!fromHostSignal && party && party.role === 'CLIENT') {
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = "⏳ Seul l'Hôte du salon peut choisir le jeu !"; hs.className = 'hub-status-msg err'; }
      return;
    }
    if (!fromHostSignal && party && party.role === 'HOST') {
      window.CS_BRIDGE.broadcastHubEvent({ type: 'HUB_LAUNCH', game: 'guimauves' });
    }
    if (window.CS_BRIDGE) window.CS_BRIDGE.leaveToHub(true);
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.leave();
    FG.leave();
    TURBO_TACOT.leave();
    BOUEE_PROUT.leave();
    ROULE_BOULE.leave();
    PANIQUE_CUISINE.leave();
    KOFI_RYTHMIQUE.leave();
    document.getElementById('gameHub').classList.remove('open');
    document.getElementById('hubAcctModal').classList.remove('open');
    window.ACTIVE_GAME = 'guimauves';
    if (window.CS_BRIDGE && window.CS_BRIDGE.refreshPublicRoom) window.CS_BRIDGE.refreshPublicRoom();
    if (window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
    GUIMAUVES.enter();
  },
  launchPaniqueCuisine(fromHostSignal = false) {
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (!this.ensureAccountAllowed()) return;
    const party = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    if (!fromHostSignal && party && party.role === 'CLIENT') {
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = "⏳ Seul l'Hôte du salon peut choisir le jeu !"; hs.className = 'hub-status-msg err'; }
      return;
    }
    if (!fromHostSignal && party && party.role === 'HOST') {
      window.CS_BRIDGE.broadcastHubEvent({ type: 'HUB_LAUNCH', game: 'paniquecuisine' });
    }
    if (window.CS_BRIDGE) window.CS_BRIDGE.leaveToHub(true);
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.leave();
    FG.leave();
    TURBO_TACOT.leave();
    BOUEE_PROUT.leave();
    ROULE_BOULE.leave();
    GUIMAUVES.leave();
    KOFI_RYTHMIQUE.leave();
    document.getElementById('gameHub').classList.remove('open');
    document.getElementById('hubAcctModal').classList.remove('open');
    window.ACTIVE_GAME = 'paniquecuisine';
    if (window.CS_BRIDGE && window.CS_BRIDGE.refreshPublicRoom) window.CS_BRIDGE.refreshPublicRoom();
    if (window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
    PANIQUE_CUISINE.enter();
  },
  launchKofiRythmique(fromHostSignal = false) {
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (!this.ensureAccountAllowed()) return;
    const party = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    if (!fromHostSignal && party && party.role === 'CLIENT') {
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = "⏳ Seul l'Hôte du salon peut choisir le jeu !"; hs.className = 'hub-status-msg err'; }
      return;
    }
    if (!fromHostSignal && party && party.role === 'HOST') {
      window.CS_BRIDGE.broadcastHubEvent({ type: 'HUB_LAUNCH', game: 'kofirythmique' });
    }
    if (window.CS_BRIDGE) window.CS_BRIDGE.leaveToHub(true);
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.leave();
    FG.leave();
    TURBO_TACOT.leave();
    BOUEE_PROUT.leave();
    ROULE_BOULE.leave();
    GUIMAUVES.leave();
    PANIQUE_CUISINE.leave();
    document.getElementById('gameHub').classList.remove('open');
    document.getElementById('hubAcctModal').classList.remove('open');
    window.ACTIVE_GAME = 'kofirythmique';
    if (window.CS_BRIDGE && window.CS_BRIDGE.refreshPublicRoom) window.CS_BRIDGE.refreshPublicRoom();
    if (window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
    KOFI_RYTHMIQUE.enter();
  },
  launchFallGuys(fromHostSignal = false) {
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (!this.ensureAccountAllowed()) return;
    const isAdminSess = !!(window.CS_BRIDGE && window.CS_BRIDGE.isSessionAdmin && window.CS_BRIDGE.isSessionAdmin());
    if (!isAdminSess) {
      const denyMsg = "⛔ L'ancien Fall Guys 3D est réservé aux Administrateurs ! Joue au nouveau Roulé-Boulé 3D.";
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = denyMsg; hs.className = 'hub-status-msg err'; }
      if (window.CS_BRIDGE && window.CS_BRIDGE.showToast) window.CS_BRIDGE.showToast(denyMsg, 'err');
      return;
    }
    const party = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    if (!fromHostSignal && party && party.role === 'CLIENT') {
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = '⏳ Seul l\'Hôte du salon peut choisir le jeu ! Quitte le salon pour jouer en Solo.'; hs.className = 'hub-status-msg err'; }
      return;
    }
    if (!fromHostSignal && party && party.role === 'HOST') {
      window.CS_BRIDGE.broadcastHubEvent({ type: 'HUB_LAUNCH', game: 'fallguys' });
    }
    if (window.CS_BRIDGE) window.CS_BRIDGE.leaveToHub(true);
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.leave();
    TURBO_TACOT.leave();
    BOUEE_PROUT.leave();
    ROULE_BOULE.leave();
    GUIMAUVES.leave();
    PANIQUE_CUISINE.leave();
    KOFI_RYTHMIQUE.leave();
    document.getElementById('gameHub').classList.remove('open');
    document.getElementById('hubAcctModal').classList.remove('open');
    window.ACTIVE_GAME = 'fallguys';
    if (window.CS_BRIDGE && window.CS_BRIDGE.refreshPublicRoom) window.CS_BRIDGE.refreshPublicRoom();
    if (window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
    FG.enter();
  },
  launchTurboTacot(fromHostSignal = false) {
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (!this.ensureAccountAllowed()) return;
    const party = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    if (!fromHostSignal && party && party.role === 'CLIENT') {
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = '⏳ Seul l\'Hôte du salon peut choisir le jeu ! Quitte le salon pour jouer en Solo.'; hs.className = 'hub-status-msg err'; }
      return;
    }
    if (!fromHostSignal && party && party.role === 'HOST') {
      window.CS_BRIDGE.broadcastHubEvent({ type: 'HUB_LAUNCH', game: 'turbotacot' });
    }
    if (window.CS_BRIDGE) window.CS_BRIDGE.leaveToHub(true);
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.leave();
    FG.leave();
    BOUEE_PROUT.leave();
    ROULE_BOULE.leave();
    GUIMAUVES.leave();
    PANIQUE_CUISINE.leave();
    KOFI_RYTHMIQUE.leave();
    document.getElementById('gameHub').classList.remove('open');
    document.getElementById('hubAcctModal').classList.remove('open');
    window.ACTIVE_GAME = 'turbotacot';
    if (window.CS_BRIDGE && window.CS_BRIDGE.refreshPublicRoom) window.CS_BRIDGE.refreshPublicRoom();
    if (window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
    TURBO_TACOT.enter();
  },
  launchBoueeProut(fromHostSignal = false) {
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (!this.ensureAccountAllowed()) return;
    const party = window.CS_BRIDGE ? window.CS_BRIDGE.getPartyState() : null;
    if (!fromHostSignal && party && party.role === 'CLIENT') {
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = "⏳ Seul l'Hôte du salon peut choisir le jeu ! Quitte le salon pour jouer en Solo."; hs.className = 'hub-status-msg err'; }
      return;
    }
    if (!fromHostSignal && party && party.role === 'HOST') {
      window.CS_BRIDGE.broadcastHubEvent({ type: 'HUB_LAUNCH', game: 'boueeprout' });
    }
    if (window.CS_BRIDGE) window.CS_BRIDGE.leaveToHub(true);
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.leave();
    FG.leave();
    TURBO_TACOT.leave();
    ROULE_BOULE.leave();
    GUIMAUVES.leave();
    PANIQUE_CUISINE.leave();
    KOFI_RYTHMIQUE.leave();
    document.getElementById('gameHub').classList.remove('open');
    document.getElementById('hubAcctModal').classList.remove('open');
    window.ACTIVE_GAME = 'boueeprout';
    if (window.CS_BRIDGE && window.CS_BRIDGE.refreshPublicRoom) window.CS_BRIDGE.refreshPublicRoom();
    if (window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
    BOUEE_PROUT.enter();
  },
  onHostLaunchedGame(ev) {
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (!this.ensureAccountAllowed()) return;
    if (ev.game === 'cs') this.launchCS(true);
    else if (ev.game === 'rouleboule') this.launchRouleBoule(true);
    else if (ev.game === 'guimauves') this.launchGuimauves(true);
    else if (ev.game === 'paniquecuisine') this.launchPaniqueCuisine(true);
    else if (ev.game === 'kofirythmique') this.launchKofiRythmique(true);
    else if (ev.game === 'fallguys') this.launchFallGuys(true);
    else if (ev.game === 'turbotacot') this.launchTurboTacot(true);
    else if (ev.game === 'boueeprout') this.launchBoueeProut(true);
    else if (typeof ev.game === 'string' && ev.game.startsWith('plugin:') && window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.launch(ev.game, true);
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
    const totCrowns = Math.max(fgStats.crowns, acc ? (acc.fgCrowns || 0) : 0);
    const totQuals = Math.max(fgStats.quals, acc ? (acc.fgQuals || 0) : 0);
    const fgEl = document.getElementById('hubFgStats');
    if (fgEl) fgEl.textContent = `👑 ${totCrowns} Couronne${totCrowns > 1 ? 's' : ''} • 🏅 ${totQuals} Qualifications • 13 Épreuves XL`;
    const ttEl = document.getElementById('hubTtStats');
    if (ttEl) ttEl.textContent = TURBO_TACOT.getSummary();
    const bpEl = document.getElementById('hubBpStats');
    if (bpEl) bpEl.textContent = BOUEE_PROUT.getSummary();
    const rbEl = document.getElementById('hubRbStats');
    if (rbEl) rbEl.textContent = ROULE_BOULE.getSummary();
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
      if (pr) { pr.textContent = acc.rank.tag; pr.style.background = acc.rank.bg; pr.style.color = acc.rank.fg; }
      const pid = document.getElementById('hubProfId'); if (pid) pid.textContent = '';
      const pn = document.getElementById('hubProfName'); if (pn) pn.textContent = (acc.isAdmin ? '👑 ' : '') + acc.name;
      const prb = document.getElementById('hubProfRoleBadge');
      if (prb) {
        if (acc.isFounder) { prb.textContent = '👑 FONDATEUR'; prb.className = 'hub-role-badge founder'; }
        else if (acc.isAdmin) { prb.textContent = '👑 ADMIN'; prb.className = 'hub-role-badge admin'; }
        else { prb.textContent = '👤 JOUEUR'; prb.className = 'hub-role-badge player'; }
      }
      const pt = document.getElementById('hubProfRankTitle'); if (pt) pt.textContent = acc.rank.name;
      const ps = document.getElementById('hubProfSub');
      if (ps) ps.textContent = `${acc.elo} ELO • ${acc.stats.wins || 0} Victoires CS • 👑 ${Math.max(fgStats.crowns, acc.fgCrowns || 0)} Couronne(s) Fall Guys`;
      const paBtn = document.getElementById('hubProfAdminOpenBtn');
      if (paBtn) paBtn.style.display = isAdminSess ? '' : 'none';
      const sr = document.getElementById('hubProfStatsRow');
      if (sr) {
        const kd = ((acc.stats.kills || 0) / Math.max(1, acc.stats.deaths || 0)).toFixed(2);
        sr.innerHTML = [
          [acc.elo, 'ELO CS:GO'],
          [acc.stats.kills || 0, 'Kills CS'],
          [kd, 'Ratio K/D'],
          [Math.max(fgStats.crowns, acc.fgCrowns || 0), '👑 Couronnes FG'],
        ].map(([v, l]) => `<div style="background:rgba(255,255,255,0.06);border-radius:9px;padding:7px 9px;text-align:center;"><div style="font-size:15px;font-weight:900;color:#ffe47a;">${v}</div><div style="font-size:10.5px;color:#9eb2d4;">${l}</div></div>`).join('');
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
            [${a.rank.tag}] ${a.elo} ELO • ${a.stats.kills || 0} Kills • 👑 ${a.fgCrowns || 0} FG • Créé le ${created} • Source: ${a.source}
            ${a.banned && safeReason ? ` • <span style="color:#DC2626;font-weight:700;">Motif : ${safeReason}</span>` : ''}
          </div>
        </div>
        <div class="hub-admin-acts">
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
        if (act === 'inspect') {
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
      `Stats CS : ${target.stats.kills || 0} Kills / ${target.stats.deaths || 0} Morts / ${target.stats.wins || 0} Victoires • Fall Guys : 👑 ${target.fgCrowns || 0} Couronnes / 🏅 ${target.fgQuals || 0} Qualifs`;
    document.getElementById('hubAdminEditElo').value = target.elo;
    document.getElementById('hubAdminEditCrowns').value = target.fgCrowns || 0;
    document.getElementById('hubAdminEditPwd').value = '';
    box.classList.add('open');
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
            const rTag = pl.rank ? `<span class="hub-acct-rank" style="background:${pl.rank.bg};color:${pl.rank.fg};margin-right:6px;">${pl.rank.tag}</span>` : '';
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
    if (window.ACTIVE_GAME === 'fallguys') FG.syncMenuUI();
    if (window.ACTIVE_GAME === 'rouleboule') ROULE_BOULE.pushPartyState();
    if (window.ACTIVE_GAME === 'guimauves') GUIMAUVES.pushPartyState();
    if (window.ACTIVE_GAME === 'paniquecuisine') PANIQUE_CUISINE.pushPartyState();
    if (window.ACTIVE_GAME === 'kofirythmique') KOFI_RYTHMIQUE.pushPartyState();
    if (String(window.ACTIVE_GAME).startsWith('plugin:') && window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.pushPartyState();
    if (window.ACTIVE_GAME === 'turbotacot') TURBO_TACOT.pushPartyState();
    if (window.ACTIVE_GAME === 'boueeprout') BOUEE_PROUT.pushPartyState();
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
        rPcW.textContent = (bestPc.holderAdmin ? '👑 ' : '') + (bestPc.holder || 'Chef') + ' • ' + (PANIQUE_CUISINE.KITCHENS[bestPc.kid] || bestPc.kid);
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
        subEl.innerHTML = Object.entries(PANIQUE_CUISINE.KITCHENS).map(([kid, kn]) => {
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
      const rankBadge = `<span class="hub-acct-rank" style="background:${p.rank.bg};color:${p.rank.fg};padding:2px 5px;font-size:9.5px;">${p.rank.tag}</span>`;
      const meTag = p.isMe ? '<span class="hub-lb-me-tag">TOI</span>' : '';
      const uBadge = p.badge || (p.isMe ? myLocalBadge : '');
      const badgeTag = uBadge ? `<span class="hub-user-badge">${esc(uBadge)}</span>` : '';
      let details = '', score = '';
      if (tab === 'global') {
        details = `<span class="hub-lb-chip">🔫 ${p.elo} ELO</span><span class="hub-lb-chip">👑 ${p.fgCrowns}</span>`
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
  _chKey: 'biliba_challenges_v28',
  _badgeKey: 'biliba_active_badge_v28',
  getChallengeDefs() {
    return [
      { id: 'cs_hs', title: '🎯 Sniper d\'Élite', desc: 'Réussir 5 Headshots sur CS:Source', target: 5, badge: '🎯 Sniper' },
      { id: 'fg_goals', title: '⚽ Buteur Fall Ball', desc: 'Marquer 2 buts en Fall Ball 2v2 / 3v3', target: 2, badge: '⚽ Buteur' },
      { id: 'fg_hoops', title: '⭕ As des Anneaux', desc: 'Marquer 5 pts dans Hoop Daisy', target: 5, badge: '⭕ Voltigeur' },
      { id: 'fg_crown', title: '👑 Roi Haricot', desc: 'Gagner 1 couronne Fall Guys 3D', target: 1, badge: '👑 Roi Haricot' },
      { id: 'tt_rec', title: '🏎️ Pilote Néon', desc: 'Signer 1 chrono sur Turbo Tacot 3D', target: 1, badge: '🏎️ Pilote Néon' },
      { id: 'bp_fin', title: '🛟 Prout Suprême', desc: 'Terminer 1 parcours Bouée Prout 3D', target: 1, badge: '🛟 Prout Pro' },
      { id: 'pc_serve', title: '👨‍🍳 Coup de Feu', desc: 'Servir 25 plats dans Panique en Cuisine', target: 25, badge: '👨‍🍳 Chef Panique' },
      { id: 'pc_star3', title: '⭐ Toque d\'Or', desc: 'Obtenir 3 étoiles sur une cuisine', target: 1, badge: '⭐ Toque d\'Or' },
      { id: 'pc_vs', title: '🥊 Duel aux Fourneaux', desc: 'Gagner 1 Versus 2v2 en cuisine', target: 1, badge: '🥊 Cuistot Rival' }
    ];
  },
  getChallengeState() {
    let st = { cs_hs: 0, fg_goals: 0, fg_hoops: 0, fg_crown: 0, tt_rec: 0, bp_fin: 0, pc_serve: 0, pc_star3: 0, pc_vs: 0 };
    try {
      const raw = JSON.parse(localStorage.getItem(this._chKey) || '{}');
      if (raw && typeof raw === 'object') st = { ...st, ...raw };
    } catch (_) {}
    // Sync cumulative stats automatically from active account / local records
    const acc = window.CS_BRIDGE && window.CS_BRIDGE.getActiveAccount ? window.CS_BRIDGE.getActiveAccount() : null;
    if (acc && acc.stats && typeof acc.stats.hs === 'number') st.cs_hs = Math.max(st.cs_hs, acc.stats.hs);
    const crowns = Math.max(fgStats.crowns || 0, acc ? (acc.fgCrowns || 0) : 0);
    st.fg_crown = Math.max(st.fg_crown, crowns);
    const ttRecs = (acc && acc.ttRecords) ? Object.keys(acc.ttRecords).length : 0;
    if (ttRecs > 0) st.tt_rec = Math.max(st.tt_rec, ttRecs);
    if (acc && acc.bpBest && acc.bpBest.time) st.bp_fin = Math.max(st.bp_fin, 1);
    const pcs = PANIQUE_CUISINE.readSave();
    st.pc_serve = Math.max(st.pc_serve, +pcs.served || 0);
    if (Object.values(pcs.stars || {}).some(v => +v >= 3)) st.pc_star3 = Math.max(st.pc_star3, 1);
    st.pc_vs = Math.max(st.pc_vs, +pcs.vsWins || 0);
    return st;
  },
  bumpChallenge(id, delta = 1) {
    const st = this.getChallengeState();
    const prev = st[id] || 0;
    st[id] = prev + delta;
    try { localStorage.setItem(this._chKey, JSON.stringify(st)); } catch (_) {}
    const def = this.getChallengeDefs().find(d => d.id === id);
    if (def && prev < def.target && st[id] >= def.target) {
      if (!this.getActiveBadge()) this.setActiveBadge(def.badge);
      if (window.CS_BRIDGE && window.CS_BRIDGE.showToast) {
        window.CS_BRIDGE.showToast(`🏅 Défi réussi : ${def.title} ! Badge "${def.badge}" débloqué !`, 'ok');
      }
    }
    this.refreshChallengesUI();
  },
  getActiveBadge() {
    try { return String(localStorage.getItem(this._badgeKey) || '').slice(0, 24); } catch (_) { return ''; }
  },
  setActiveBadge(badge) {
    const val = String(badge || '').slice(0, 24);
    try { localStorage.setItem(this._badgeKey, val); } catch (_) {}
    if (window.CS_BRIDGE && window.CS_BRIDGE.setAccountBadge) window.CS_BRIDGE.setAccountBadge(val);
    if (window.CS_BRIDGE && window.CS_BRIDGE.publishPresence) window.CS_BRIDGE.publishPresence(true);
    this.refreshChallengesUI();
    this.refreshAccountUI();
    this.refreshOnlineUsersUI();
    this.refreshLeaderboardUI();
  },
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
window.KR_BRIDGE = {
  KOFI_RYTHMIQUE,
  onHostInput: (cid, d) => KOFI_RYTHMIQUE.onHostInput(cid, d),
  onHostEvent: (cid, ev) => KOFI_RYTHMIQUE.onHostEvent(cid, ev),
  onClientEvent: (ev) => KOFI_RYTHMIQUE.onClientEvent(ev),
  onClientState: (s) => KOFI_RYTHMIQUE.onClientState(s),
  onPeerLeft: (cid, name, reason, msg) => KOFI_RYTHMIQUE.onPeerLeft(cid, name, reason, msg)
};
window.PC_BRIDGE = {
  PANIQUE_CUISINE,
  onHostInput: (cid, d) => PANIQUE_CUISINE.onHostInput(cid, d),
  onHostEvent: (cid, ev) => PANIQUE_CUISINE.onHostEvent(cid, ev),
  onClientEvent: (ev) => PANIQUE_CUISINE.onClientEvent(ev),
  onClientState: (s) => PANIQUE_CUISINE.onClientState(s),
  onPeerLeft: (cid, name, reason, msg) => PANIQUE_CUISINE.onPeerLeft(cid, name, reason, msg),
};
window.GM_BRIDGE = {
  GUIMAUVES,
  onHostInput: (cid, d) => GUIMAUVES.onHostInput(cid, d),
  onHostEvent: (cid, ev) => GUIMAUVES.onHostEvent(cid, ev),
  onClientEvent: (ev) => GUIMAUVES.onClientEvent(ev),
  onClientState: (s) => GUIMAUVES.onClientState(s),
  onPeerLeft: (cid, name, reason, msg) => GUIMAUVES.onPeerLeft(cid, name, reason, msg),
};
window.RB_BRIDGE = {
  ROULE_BOULE,
  onHostInput: (cid, d) => ROULE_BOULE.onHostInput(cid, d),
  onHostEvent: (cid, ev) => ROULE_BOULE.onHostEvent(cid, ev),
  onClientEvent: (ev) => ROULE_BOULE.onClientEvent(ev),
  onClientState: (s) => ROULE_BOULE.onClientState(s),
  onPeerLeft: (cid, name, reason, msg) => ROULE_BOULE.onPeerLeft(cid, name, reason, msg),
};
window.BP_BRIDGE = {
  BOUEE_PROUT,
  onHostInput: (cid, d) => BOUEE_PROUT.onHostInput(cid, d),
  onHostEvent: (cid, ev) => BOUEE_PROUT.onHostEvent(cid, ev),
  onClientEvent: (ev) => BOUEE_PROUT.onClientEvent(ev),
  onClientState: (s) => BOUEE_PROUT.onClientState(s),
  onPeerLeft: (cid, name, reason, msg) => BOUEE_PROUT.onPeerLeft(cid, name, reason, msg),
};
window.TT_BRIDGE = {
  TURBO_TACOT,
  onHostInput: (cid, d) => TURBO_TACOT.onHostInput(cid, d),
  onHostEvent: (cid, ev) => TURBO_TACOT.onHostEvent(cid, ev),
  onClientEvent: (ev) => TURBO_TACOT.onClientEvent(ev),
  onClientState: (s) => TURBO_TACOT.onClientState(s),
  onPeerLeft: (cid, name, reason, msg) => TURBO_TACOT.onPeerLeft(cid, name, reason, msg),
};
window.FG_BRIDGE = {
  FG, fgStats, FGSFX,
  onHostInput: (cid, d) => FG.onHostInput(cid, d),
  onHostEvent: (cid, ev) => FG.onHostEvent(cid, ev),
  onClientEvent: (ev) => FG.onClientEvent(ev),
  onClientState: (s) => FG.onClientState(s),
  onPeerLeft: (cid, name, reason, msg) => FG.onPeerLeft(cid, name, reason, msg),
};

// Hub Game & Utility Buttons (guarded for Arcade Pop dynamic menu)
const _bindClick = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
_bindClick('rbBackHubBtn', () => ARCADE_HUB.openHub(true));
_bindClick('ttBackHubBtn', () => ARCADE_HUB.openHub(true));
_bindClick('bpBackHubBtn', () => ARCADE_HUB.openHub(true));
_bindClick('fgBackToHubBtn', () => ARCADE_HUB.openHub(true));
_bindClick('fgPauseHubBtn', () => ARCADE_HUB.openHub(true));
_bindClick('fgResHubBtn', () => ARCADE_HUB.openHub(true));

/* -------------------- ARCADE POP MENU CONTROLLER (CLAIR & SOMBRE) (v28.4) -------------------- */
const HUB_AP = (() => {
  const THEME_KEY = 'biliba_arcade_theme';
  const SEL_KEY = 'biliba_arcade_selected_v1';
  const GAMES = [{"id":"cs","short":"CS:Source","name":"Counter-Strike: Source","genre":"FPS","desc":"FPS tactique sur 9 cartes et 8 modes.","categories":["p2p","fps"],"players":"1–8","accent":"#E07A2E","accentSoft":"#FFF0E3","launchUrl":"","isDirect":false,"isP2P":true,"adminOnly":false,"artSvg":"<svg viewBox=\"0 0 280 160\" preserveAspectRatio=\"xMidYMid slice\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\">\n        <rect width=\"280\" height=\"160\" fill=\"#F3E5D2\"/>\n        <path d=\"M0 118 L280 118 L280 160 L0 160 Z\" fill=\"#D9B991\"/>\n        <rect x=\"26\" y=\"64\" width=\"64\" height=\"58\" rx=\"4\" fill=\"#C49A6C\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <line x1=\"26\" y1=\"84\" x2=\"90\" y2=\"84\" stroke=\"#181A1F\" stroke-width=\"2\"/>\n        <line x1=\"26\" y1=\"102\" x2=\"90\" y2=\"102\" stroke=\"#181A1F\" stroke-width=\"2\"/>\n        <rect x=\"44\" y=\"34\" width=\"38\" height=\"30\" rx=\"4\" fill=\"#E07A2E\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <path d=\"M188 122 L208 42 L248 42 L264 122 Z\" fill=\"#E6C9A2\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <rect x=\"218\" y=\"68\" width=\"20\" height=\"54\" rx=\"10\" fill=\"#181A1F\"/>\n        <g class=\"svg-cs-reticle\"><circle cx=\"148\" cy=\"76\" r=\"34\" stroke=\"#181A1F\" stroke-width=\"2.5\" stroke-dasharray=\"8 6\"/><line x1=\"148\" y1=\"30\" x2=\"148\" y2=\"52\" stroke=\"#181A1F\" stroke-width=\"2.5\" stroke-linecap=\"round\"/><line x1=\"148\" y1=\"100\" x2=\"148\" y2=\"122\" stroke=\"#181A1F\" stroke-width=\"2.5\" stroke-linecap=\"round\"/><line x1=\"102\" y1=\"76\" x2=\"124\" y2=\"76\" stroke=\"#181A1F\" stroke-width=\"2.5\" stroke-linecap=\"round\"/><line x1=\"172\" y1=\"76\" x2=\"194\" y2=\"76\" stroke=\"#181A1F\" stroke-width=\"2.5\" stroke-linecap=\"round\"/><\/g>\n        <circle cx=\"148\" cy=\"76\" r=\"16\" stroke=\"#E07A2E\" stroke-width=\"3\"/>\n        <circle class=\"svg-cs-dot\" cx=\"148\" cy=\"76\" r=\"4.5\" fill=\"#E07A2E\"><\/circle>\n      <\/svg>"},{"id":"rb","short":"Roulé-Boulé","name":"Roulé-Boulé 3D","genre":"Course d’obstacles","desc":"Course d’obstacles sur 15 cartes avec skin Kofi 3D.","categories":["p2p","fun"],"players":"1–8","accent":"#2B8AE2","accentSoft":"#E3F2FF","launchUrl":"","isDirect":false,"isP2P":true,"adminOnly":false,"artSvg":"<svg viewBox=\"0 0 280 160\" preserveAspectRatio=\"xMidYMid slice\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\">\n        <rect width=\"280\" height=\"160\" fill=\"#DDF1FF\"/>\n        <circle class=\"svg-rb-sun\" cx=\"228\" cy=\"36\" r=\"22\" fill=\"#FFD166\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <path d=\"M16 132 L106 94 L264 132 L264 160 L16 160 Z\" fill=\"#5BB4FF\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <rect class=\"svg-rb-bumper\" x=\"44\" y=\"74\" width=\"46\" height=\"22\" rx=\"11\" fill=\"#FF6B9D\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <rect class=\"svg-rb-bumper\" x=\"190\" y=\"72\" width=\"46\" height=\"22\" rx=\"11\" fill=\"#FF6B9D\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <g class=\"svg-rb-bean\"><rect x=\"114\" y=\"54\" width=\"52\" height=\"66\" rx=\"26\" fill=\"#2B8AE2\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <rect x=\"125\" y=\"70\" width=\"30\" height=\"18\" rx=\"9\" fill=\"#FFFFFF\" stroke=\"#181A1F\" stroke-width=\"2\"/>\n        <circle cx=\"134\" cy=\"79\" r=\"3\" fill=\"#181A1F\"/>\n        <circle cx=\"146\" cy=\"79\" r=\"3\" fill=\"#181A1F\"/>\n        <path d=\"M124 46 L130 28 L140 38 L150 28 L156 46 Z\" fill=\"#FFD166\" stroke=\"#181A1F\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><\/g>\n      <\/svg>"},{"id":"tt","short":"Turbo Tacot","name":"Turbo Tacot 3D","genre":"Course","desc":"Course de karts sur 4 circuits avec drift turbo.","categories":["p2p","fun"],"players":"1–8","accent":"#E64833","accentSoft":"#FFE8E5","launchUrl":"","isDirect":false,"isP2P":true,"adminOnly":false,"artSvg":"<svg viewBox=\"0 0 280 160\" preserveAspectRatio=\"xMidYMid slice\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\">\n        <rect width=\"280\" height=\"160\" fill=\"#FFE8E2\"/>\n        <path d=\"M0 112 L280 76 L280 160 L0 160 Z\" fill=\"#2A2F3A\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <line class=\"svg-tt-road\" x1=\"-20\" y1=\"141\" x2=\"300\" y2=\"99\" stroke=\"#FFD166\" stroke-width=\"4.5\" stroke-dasharray=\"18 14\" stroke-linecap=\"round\"><\/line>\n        <g class=\"svg-tt-lines\"><line x1=\"24\" y1=\"54\" x2=\"82\" y2=\"54\" stroke=\"#E64833\" stroke-width=\"3.5\" stroke-linecap=\"round\"/>\n        <line x1=\"40\" y1=\"68\" x2=\"78\" y2=\"68\" stroke=\"#E64833\" stroke-width=\"3.5\" stroke-linecap=\"round\"/><\/g>\n        <g class=\"svg-tt-car\"><g transform=\"translate(94, 48) rotate(-7)\">\n          <rect x=\"0\" y=\"24\" width=\"118\" height=\"32\" rx=\"10\" fill=\"#E64833\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n          <path d=\"M26 24 L42 6 L84 6 L96 24 Z\" fill=\"#FFFFFF\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n          <circle cx=\"28\" cy=\"56\" r=\"14\" fill=\"#181A1F\"/>\n          <circle cx=\"28\" cy=\"56\" r=\"6\" fill=\"#FFD166\"/>\n          <circle cx=\"92\" cy=\"56\" r=\"14\" fill=\"#181A1F\"/>\n          <circle cx=\"92\" cy=\"56\" r=\"6\" fill=\"#FFD166\"/>\n        <\/g><\/g>\n      <\/svg>"},{"id":"bp","short":"Bouée Prout","name":"Bouée Prout 3D","genre":"Rapides","desc":"Descente de rapides en bouée avec skin Kofi 3D.","categories":["p2p","fun"],"players":"1–8","accent":"#0FA38A","accentSoft":"#DFF8F3","launchUrl":"","isDirect":false,"isP2P":true,"adminOnly":false,"artSvg":"<svg viewBox=\"0 0 280 160\" preserveAspectRatio=\"xMidYMid slice\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\">\n        <rect width=\"280\" height=\"160\" fill=\"#D9F7F0\"/>\n        <path class=\"svg-bp-wave\" d=\"M-24 98 Q35 80 90 98 T190 98 T304 98 L304 160 L-24 160 Z\" fill=\"#2EC4B6\" stroke=\"#181A1F\" stroke-width=\"2.5\"><\/path>\n        <path class=\"svg-bp-wave2\" d=\"M-24 124 Q45 110 110 124 T220 124 T304 124 L304 160 L-24 160 Z\" fill=\"#0FA38A\" stroke=\"#181A1F\" stroke-width=\"2.5\"><\/path>\n        <g class=\"svg-bp-buoy\"><circle cx=\"140\" cy=\"78\" r=\"36\" fill=\"#FF7B54\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <circle cx=\"140\" cy=\"78\" r=\"15\" fill=\"#D9F7F0\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <path d=\"M140 42 V63 M140 93 V114 M104 78 H125 M155 78 H176\" stroke=\"#FFFFFF\" stroke-width=\"5\" stroke-linecap=\"round\"/><\/g>\n        <circle cx=\"66\" cy=\"52\" r=\"8\" fill=\"#FFFFFF\" stroke=\"#181A1F\" stroke-width=\"2\"/>\n        <circle cx=\"216\" cy=\"56\" r=\"11\" fill=\"#FFFFFF\" stroke=\"#181A1F\" stroke-width=\"2\"/>\n      <\/svg>"},{"id":"bl","short":"Breachline","name":"Breachline","genre":"FPS","desc":"FPS rapide en 5v5 ou 2v2.","categories":["fps"],"players":"5v5","accent":"#5B6CE2","accentSoft":"#EAEFFF","launchUrl":"./breachline/","isDirect":true,"isP2P":false,"adminOnly":false,"artSvg":"<svg viewBox=\"0 0 280 160\" preserveAspectRatio=\"xMidYMid slice\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\">\n        <rect width=\"280\" height=\"160\" fill=\"#E8EEFF\"/>\n        <rect x=\"28\" y=\"24\" width=\"224\" height=\"112\" rx=\"10\" fill=\"#FFFFFF\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <path d=\"M28 80 H112 M168 80 H252 M140 24 V56 M140 104 V136\" stroke=\"#C7D2FE\" stroke-width=\"2.5\"/>\n        <rect x=\"52\" y=\"42\" width=\"54\" height=\"24\" rx=\"4\" fill=\"#5B6CE2\" opacity=\"0.22\" stroke=\"#5B6CE2\" stroke-width=\"2\"/>\n        <rect x=\"174\" y=\"94\" width=\"54\" height=\"24\" rx=\"4\" fill=\"#5B6CE2\" opacity=\"0.22\" stroke=\"#5B6CE2\" stroke-width=\"2\"/>\n        <g class=\"svg-bl-shield\"><polygon points=\"140,42 174,60 174,98 140,118 106,98 106,60\" fill=\"#5B6CE2\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <path d=\"M128 80 L137 89 L155 70\" stroke=\"#FFFFFF\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><\/g>\n      <\/svg>"},{"id":"gm","short":"Guimauves","name":"Guimauves en bagarre","genre":"Arène","desc":"Bagarre physique sur 4 arènes en solo ou multi P2P.","categories":["p2p","fun"],"players":"1–4","accent":"#E09B12","accentSoft":"#FFF5DB","launchUrl":"","isDirect":false,"isP2P":true,"adminOnly":false,"artSvg":"<svg viewBox=\"0 0 280 160\" preserveAspectRatio=\"xMidYMid slice\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\">\n        <rect width=\"280\" height=\"160\" fill=\"#FFF3D6\"/>\n        <ellipse cx=\"140\" cy=\"126\" rx=\"108\" ry=\"20\" fill=\"#F4C95D\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <g class=\"svg-gm-left\"><g transform=\"rotate(-10 91 85)\">\n          <rect x=\"64\" y=\"54\" width=\"54\" height=\"62\" rx=\"22\" fill=\"#FF92A5\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n          <circle cx=\"83\" cy=\"78\" r=\"3.2\" fill=\"#181A1F\"/>\n          <circle cx=\"99\" cy=\"78\" r=\"3.2\" fill=\"#181A1F\"/>\n          <path d=\"M84 90 Q91 96 98 90\" stroke=\"#181A1F\" stroke-width=\"2.5\" stroke-linecap=\"round\"/>\n        <\/g><\/g>\n        <g class=\"svg-gm-right\"><g transform=\"rotate(10 187 83)\">\n          <rect x=\"160\" y=\"52\" width=\"54\" height=\"62\" rx=\"22\" fill=\"#FFFFFF\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n          <circle cx=\"179\" cy=\"76\" r=\"3.2\" fill=\"#181A1F\"/>\n          <circle cx=\"195\" cy=\"76\" r=\"3.2\" fill=\"#181A1F\"/>\n          <path d=\"M180 88 Q187 94 194 88\" stroke=\"#181A1F\" stroke-width=\"2.5\" stroke-linecap=\"round\"/>\n        <\/g><\/g>\n        <path class=\"svg-gm-bolt\" d=\"M134 36 L146 52 L134 52 L144 68\" stroke=\"#E09B12\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n      <\/svg>"},{"id":"pc","short":"Panique en Cuisine","name":"Panique en Cuisine","genre":"Coop cuisine","desc":"Cuisine en coop ou en Versus 2v2 dans 8 cuisines folles, commis IA, garde-robe et skin Kofi.","categories":["p2p","fun"],"players":"1–4","accent":"#FF5A36","accentSoft":"#FFE9DF","launchUrl":"","isDirect":false,"isP2P":true,"adminOnly":false,"artSvg":"<svg viewBox=\"0 0 280 160\" preserveAspectRatio=\"xMidYMid slice\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\">\n        <rect width=\"280\" height=\"160\" fill=\"#FFE9DF\"/>\n        <path d=\"M0 124 L280 124 L280 160 L0 160 Z\" fill=\"#F2B8A2\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <g class=\"svg-pc-steam\"><path d=\"M112 58 Q106 48 112 38 Q118 28 112 18\" stroke=\"#FFFFFF\" stroke-width=\"4\" stroke-linecap=\"round\"/><path d=\"M146 60 Q140 50 146 40 Q152 30 146 20\" stroke=\"#FFFFFF\" stroke-width=\"4\" stroke-linecap=\"round\"/><\/g>\n        <g class=\"svg-pc-pan\"><ellipse cx=\"128\" cy=\"98\" rx=\"58\" ry=\"18\" fill=\"#2A2F3A\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <rect x=\"182\" y=\"91\" width=\"70\" height=\"12\" rx=\"6\" fill=\"#181A1F\"/><\/g>\n        <g class=\"svg-pc-egg\"><ellipse cx=\"128\" cy=\"84\" rx=\"30\" ry=\"11\" fill=\"#FFFFFF\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <circle cx=\"128\" cy=\"82\" r=\"8\" fill=\"#FFD166\" stroke=\"#181A1F\" stroke-width=\"2\"/><\/g>\n        <g transform=\"translate(26 50)\"><rect x=\"0\" y=\"22\" width=\"40\" height=\"52\" rx=\"18\" fill=\"#FF7B54\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <rect x=\"6\" y=\"4\" width=\"28\" height=\"20\" rx=\"8\" fill=\"#FFFFFF\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <circle cx=\"14\" cy=\"40\" r=\"2.8\" fill=\"#181A1F\"/><circle cx=\"26\" cy=\"40\" r=\"2.8\" fill=\"#181A1F\"/><\/g>\n        <text x=\"236\" y=\"52\" font-size=\"30\" text-anchor=\"middle\">🛎️<\/text>\n      <\/svg>"},{"id": "kr", "short": "Kofi Rythmique", "name": "Kofi Rythmique", "genre": "Rythme", "desc": "Fais danser Kofi en rythme : solo, duel écran partagé ou multi P2P.", "categories": ["p2p", "fun"], "players": "1–8", "accent": "#2E9E4F", "accentSoft": "#E6F8EA", "launchUrl": "", "isDirect": false, "isP2P": true, "adminOnly": false, "artSvg": "<svg viewBox=\"0 0 280 160\" preserveAspectRatio=\"xMidYMid slice\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\">\n        <rect width=\"280\" height=\"160\" fill=\"#E9FBE9\"/>\n        <rect x=\"0\" y=\"128\" width=\"280\" height=\"32\" fill=\"#7BE07B\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n        <g class=\"svg-kr-arrows\"><path d=\"M24 40 L38 28 L38 35 L52 35 L52 45 L38 45 L38 52 Z\" fill=\"#FF5D8F\" stroke=\"#181A1F\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/>\n        <path d=\"M228 34 L242 20 L256 34 L249 34 L249 48 L235 48 L235 34 Z\" fill=\"#FFC93C\" stroke=\"#181A1F\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><\/g>\n        <g class=\"svg-kr-notes\"><path d=\"M58 92 V66 L76 62 V86\" stroke=\"#181A1F\" stroke-width=\"3\" stroke-linecap=\"round\"/><circle cx=\"54\" cy=\"92\" r=\"6\" fill=\"#181A1F\"/><circle cx=\"72\" cy=\"88\" r=\"6\" fill=\"#181A1F\"/>\n        <path d=\"M218 96 V72\" stroke=\"#181A1F\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M218 72 Q228 76 226 86\" stroke=\"#181A1F\" stroke-width=\"3\" stroke-linecap=\"round\"/><circle cx=\"214\" cy=\"96\" r=\"6\" fill=\"#181A1F\"/><\/g>\n        <g class=\"svg-kr-kofi\">\n          <rect x=\"114\" y=\"66\" width=\"52\" height=\"52\" rx=\"14\" fill=\"#D7332B\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n          <rect x=\"120\" y=\"70\" width=\"40\" height=\"52\" rx=\"12\" fill=\"#2E9E4F\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n          <path d=\"M122 76 L100 50\" stroke=\"#5B3A24\" stroke-width=\"8\" stroke-linecap=\"round\"/>\n          <path d=\"M158 76 L180 50\" stroke=\"#5B3A24\" stroke-width=\"8\" stroke-linecap=\"round\"/>\n          <path d=\"M126 34 Q112 46 114 62 M132 30 Q120 46 122 60 M148 30 Q160 46 158 60 M154 34 Q168 46 166 62\" stroke=\"#2A1A10\" stroke-width=\"5\" stroke-linecap=\"round\"/>\n          <circle cx=\"140\" cy=\"48\" r=\"17\" fill=\"#5B3A24\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n          <path d=\"M123 42 Q140 22 157 42 Z\" fill=\"#2A1A10\"/>\n          <path d=\"M133 49 Q135 46 137 49 M143 49 Q145 46 147 49\" stroke=\"#181A1F\" stroke-width=\"2\" stroke-linecap=\"round\"/>\n          <path d=\"M134 55 Q140 61 146 55\" stroke=\"#181A1F\" stroke-width=\"2.5\" stroke-linecap=\"round\"/>\n          <path d=\"M128 122 L124 132 M152 122 L156 132\" stroke=\"#2B2F4A\" stroke-width=\"8\" stroke-linecap=\"round\"/>\n        <\/g>\n      <\/svg>"},{"id":"fg","short":"Fall Guys (Ancien)","name":"Fall Guys 3D (Ancien)","genre":"Admin","desc":"Ancienne version classique (13 épreuves, Admin).","categories":["p2p","fun"],"players":"Admin","accent":"#7C3AED","accentSoft":"#EFE7FF","launchUrl":"","isDirect":false,"isP2P":true,"adminOnly":true,"artSvg":"<svg viewBox=\"0 0 280 160\" preserveAspectRatio=\"xMidYMid slice\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\">\n  <rect width=\"280\" height=\"160\" fill=\"#EAE2FF\"/>\n  <path d=\"M0 124 L280 124 L280 160 L0 160 Z\" fill=\"#9A7BFF\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n  <rect x=\"34\" y=\"84\" width=\"44\" height=\"40\" rx=\"6\" fill=\"#C4B5FD\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n  <rect x=\"202\" y=\"74\" width=\"44\" height=\"50\" rx=\"6\" fill=\"#C4B5FD\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n  <g class=\"svg-fg-bean\"><rect x=\"108\" y=\"48\" width=\"64\" height=\"76\" rx=\"30\" fill=\"#7C3AED\" stroke=\"#181A1F\" stroke-width=\"2.5\"/>\n  <rect x=\"122\" y=\"68\" width=\"36\" height=\"20\" rx=\"10\" fill=\"#FFFFFF\" stroke=\"#181A1F\" stroke-width=\"2\"/>\n  <circle cx=\"133\" cy=\"78\" r=\"3\" fill=\"#181A1F\"/>\n  <circle cx=\"147\" cy=\"78\" r=\"3\" fill=\"#181A1F\"/>\n  <path d=\"M120 42 L128 22 L140 34 L152 22 L160 42 Z\" fill=\"#FFD166\" stroke=\"#181A1F\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><\/g>\n<\/svg>"}];

  let curView = 'games';
  let curFilter = 'all';
  let selectedId = 'rb';
  try {
    const saved = localStorage.getItem(SEL_KEY);
    if (saved && GAMES.some(g => g.id === saved)) selectedId = saved;
  } catch (_) {}

  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const getGame = id => GAMES.find(g => g.id === id) || GAMES[0];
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

  function filteredGames() {
    if (curFilter === 'all') return GAMES;
    return GAMES.filter(g => g.categories.includes(curFilter));
  }

  function launchGameById(id) {
    if (id === 'cs') return ARCADE_HUB.launchCS(false);
    if (id === 'rb') return ARCADE_HUB.launchRouleBoule(false);
    if (id === 'tt') return ARCADE_HUB.launchTurboTacot(false);
    if (id === 'bp') return ARCADE_HUB.launchBoueeProut(false);
    if (id === 'fg') return ARCADE_HUB.launchFallGuys(false);
    if (id === 'gm') return ARCADE_HUB.launchGuimauves(false);
    if (id === 'pc') return ARCADE_HUB.launchPaniqueCuisine(false);
    if (id === 'kr') return ARCADE_HUB.launchKofiRythmique(false);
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
    if (desc) desc.textContent = g.id === 'pc' ? (g.desc + ' ' + PANIQUE_CUISINE.getSummary() + '.') : (plSum ? g.desc + ' ' + plSum : g.desc);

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
      const adminTag = g.adminOnly ? ('<span class="ap-g-tag admin">' + (adm ? '👑 ADMIN' : '🔒 ADMIN') + '</span>') : '';
      return '<button type="button" class="ap-g-card' + (on ? ' selected' : '') + (locked ? ' locked-admin' : '') + '" data-gid="' + g.id + '" style="--card-accent:' + g.accent + ';" aria-pressed="' + on + '">'
        + '<div class="ap-g-thumb">' + g.artSvg + adminTag + '</div>'
        + '<div class="ap-g-meta">'
        + '<div><div class="ap-g-name">' + esc(g.short) + '</div><div class="ap-g-sub">' + esc(g.id === 'pc' ? PANIQUE_CUISINE.getSummary() : g.genre) + '</div></div>'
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
    const fgIdx = GAMES.findIndex(g => g.id === 'fg');
    if (fgIdx >= 0) GAMES.splice(fgIdx, 0, entry); else GAMES.push(entry);
    try { const saved = localStorage.getItem(SEL_KEY); if (saved === entry.id) selectedId = saved; } catch (_) {}
    renderAll();
  }

  renderAll();
  return { setTheme, setView, renderGrid, renderSpotlight, renderAll, launchGameById, registerGame };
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
    const ok = window.CS_BRIDGE.login(document.getElementById('hubAuthUser').value, document.getElementById('hubAuthPin').value);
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
    const ok = window.CS_BRIDGE.register(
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
document.getElementById('hubOwnPwdSaveBtn').onclick = () => {
  if (!window.CS_BRIDGE) return;
  const res = window.CS_BRIDGE.changeOwnPassword(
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
  const res = window.CS_BRIDGE.adminUpdateAccount(ARCADE_HUB._adminInspectKey, { elo, fgCrowns, newPwd });
  document.getElementById('hubAdminEditPwd').value = '';
  ARCADE_HUB.setAdminStatus(res.msg, res.ok ? 'ok' : 'err');
  ARCADE_HUB.refreshAll();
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

/* -------------------- GITHUB AUTO-UPDATE CHECKER (v28.19) -------------------- */
const HUB_UPDATER = (() => {
  const REPO = 'Loubafritz/biliba';
  const LOCAL_VER = (window.CS_BRIDGE && window.CS_BRIDGE.version) ? window.CS_BRIDGE.version : 'v28.19';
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
    const playUrl = (info && info.playUrl) || 'https://loubafritz.github.io/biliba/';
    const sep = playUrl.includes('?') ? '&' : '?';
    window.location.href = playUrl + sep + 'v=' + encodeURIComponent((info && info.version) || 'latest') + '&t=' + Date.now();
  }

  async function fetchRemoteInfo() {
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
            playUrl: 'https://loubafritz.github.io/biliba/'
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
requestAnimationFrame((t) => FG.loop(t));
})();
