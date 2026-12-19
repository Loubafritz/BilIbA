/* =========================================================================
   BILIBA — Outils admin (v1.2) : 📜 Journal + 🧰 Dépannage dans le Panel Admin.
   - window.BILIBA_LOG : journal local (erreurs JS, salon, jeux lancés, actions admin),
     300 entrées max, copiable pour un rapport de bug.
   - Journal cloud des actions admin : arcade_hub_v26/adminLog/ (qui a banni / promu / supprimé…).
   - Dépannage : salons publics fantômes, présences fantômes, invitations périmées,
     signalisation / relais abandonnés, état réseau de l'onglet, diagnostic copiable.
   Aucun code propre à un jeu. Chargé avant le cœur pour capter les erreurs dès le départ.
   ========================================================================= */
(function () {
  'use strict';
  const MAX = 300;
  const entries = [];
  const listeners = [];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtT = t => { const d = new Date(t); return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
  const fmtAge = ms => { if (!isFinite(ms) || ms < 0) return '?'; const s = Math.round(ms / 1000); if (s < 90) return s + ' s'; const m = Math.round(s / 60); if (m < 90) return m + ' min'; const h = Math.round(m / 60); return h < 48 ? h + ' h' : Math.round(h / 24) + ' j'; };

  /* ---------------- Journal local ---------------- */
  const LOG = {
    entries,
    add(kind, msg, detail) {
      const e = { t: Date.now(), kind: String(kind || 'info'), msg: String(msg || '').slice(0, 300) };
      if (detail !== undefined) { try { e.detail = typeof detail === 'string' ? detail.slice(0, 600) : JSON.stringify(detail).slice(0, 600); } catch (_) {} }
      entries.push(e); if (entries.length > MAX) entries.splice(0, entries.length - MAX);
      for (const f of listeners) { try { f(e); } catch (_) {} }
      return e;
    },
    onAdd(fn) { listeners.push(fn); },
    clear() { entries.length = 0; for (const f of listeners) { try { f(null); } catch (_) {} } },
    text(n) { return entries.slice(-(n || MAX)).map(e => `[${new Date(e.t).toISOString()}] ${e.kind.toUpperCase()} ${e.msg}${e.detail ? ' — ' + e.detail : ''}`).join('\n'); }
  };
  window.BILIBA_LOG = LOG;

  window.addEventListener('error', e => {
    const src = e.filename ? String(e.filename).replace(location.origin, '') + ':' + (e.lineno || 0) : '';
    LOG.add('erreur', e.message || 'Erreur JS', src);
  });
  window.addEventListener('unhandledrejection', e => {
    const r = e.reason; LOG.add('erreur', 'Promesse rejetée : ' + (r && r.message ? r.message : String(r)).slice(0, 200));
  });
  ['error', 'warn'].forEach(level => {
    const orig = console[level];
    console[level] = function (...a) {
      try { LOG.add(level === 'error' ? 'erreur' : 'alerte', a.map(x => x instanceof Error ? x.message : (typeof x === 'object' ? (() => { try { return JSON.stringify(x); } catch (_) { return String(x); } })() : String(x))).join(' ').slice(0, 300)); } catch (_) {}
      return orig.apply(this, a);
    };
  });
  // Messages d'un jeu (iframe) : erreurs remontées par le SDK, s'il en envoie.
  window.addEventListener('message', e => {
    const d = e.data;
    if (d && typeof d === 'object' && d.type === 'BG_LOG') LOG.add('jeu', String(d.msg || '').slice(0, 200));
  });

  // Changements d'état observés (salon, jeu actif, compte) — relevés toutes les 2 s.
  let last = {};
  function watchState() {
    try {
      const N = window.NET, A = window.ACCOUNTS;
      const act = A && A.getActive ? A.getActive() : null;
      const cur = {
        game: window.ACTIVE_GAME || 'hub',
        role: N ? N.role : '?',
        room: N && N.roomCode ? String(N.roomCode) : '',
        transport: N ? (N.transport || '') : '',
        peers: N && N.peers ? Object.keys(N.peers).length : 0,
        acc: act ? act.name : ''
      };
      if (cur.game !== last.game) LOG.add('jeu', cur.game === 'hub' ? 'Retour au menu' : 'Jeu ouvert : ' + cur.game);
      if (cur.role !== last.role || cur.room !== last.room) LOG.add('salon', cur.role === 'SOLO' ? 'Hors salon (solo)' : `Salon ${cur.room} — rôle ${cur.role}`);
      if (cur.transport && cur.transport !== last.transport && cur.role !== 'SOLO') LOG.add('salon', 'Transport : ' + cur.transport);
      if (last.peers !== undefined && cur.peers !== last.peers && cur.role === 'HOST') LOG.add('salon', `Joueurs connectés : ${cur.peers}`);
      if (cur.acc !== last.acc) LOG.add('compte', cur.acc ? 'Connecté : ' + cur.acc : 'Déconnecté');
      last = cur;
    } catch (_) {}
  }
  setInterval(watchState, 2000);
  LOG.add('info', 'Page ouverte', navigator.userAgent);

  /* ---------------- Accès base ---------------- */
  const base = () => (window.ACCOUNTS && ACCOUNTS.getCloudUrl ? ACCOUNTS.getCloudUrl() : '') || '';
  const root = () => base() ? base() + '/arcade_hub_v26' : '';
  // (v1.8) Requêtes enchaînées vers la base : le navigateur réutilise parfois une connexion que Firebase
  // vient de fermer → « Failed to fetch » (environ une requête sur trois pendant les analyses).
  // On réessaie jusqu'à 3 fois une erreur RÉSEAU (jamais une réponse HTTP d'erreur).
  async function fetchRetry(url, opts) {
    let last;
    for (let a = 0; a < 3; a++) {
      try { return await fetch(url, opts); }
      catch (e) { last = e; await new Promise(r => setTimeout(r, 300 * (a + 1))); }
    }
    throw new Error('Réseau indisponible (' + (last && last.message || 'échec') + ')');
  }
  async function getJSON(path, query) {
    const r = root(); if (!r) throw new Error('Base cloud non configurée');
    const res = await fetchRetry(r + '/' + path + '.json' + (query ? '?' + query : ''), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }
  async function del(path) {
    const r = root(); if (!r) throw new Error('Base cloud non configurée');
    const res = await fetchRetry(r + '/' + path + '.json', { method: 'DELETE' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
  }
  const seg = s => encodeURIComponent(String(s));
  // Les clés « push » de Firebase commencent par l'heure d'écriture (8 caractères, base 64).
  const PUSH = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
  function pushTime(key) {
    if (typeof key !== 'string' || key.length < 12) return 0;
    let t = 0; for (let i = 0; i < 8; i++) { const v = PUSH.indexOf(key[i]); if (v < 0) return 0; t = t * 64 + v; }
    return (t > 1.4e12 && t < Date.now() + 864e5) ? t : 0;
  }
  const isAdmin = () => { try { return !!(window.ACCOUNTS && ACCOUNTS.isAdmin(ACCOUNTS.getActive())); } catch (_) { return false; } };
  const meName = () => { try { const a = ACCOUNTS.getActive(); return a ? a.name : '?'; } catch (_) { return '?'; } };

  /* ---------------- Journal cloud des actions admin ---------------- */
  function cloudLog(action, target, detail) {
    const r = root(); if (!r) return;
    const body = JSON.stringify({ t: { '.sv': 'timestamp' }, by: String(meName()).slice(0, 18), action: String(action).slice(0, 40), target: String(target || '').slice(0, 40), detail: String(detail || '').slice(0, 160), site: window.BILIBA_SITE || '' });
    try { fetch(r + '/adminLog.json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch(() => {}); } catch (_) {}
  }
  function wrapAdminActions() {
    const A = window.ACCOUNTS; if (!A || A.__bilibaAdminWrapped) return;
    A.__bilibaAdminWrapped = true;
    const nameOf = k => { try { const x = (A.adminListAccounts() || []).find(a => a.key === k); return x ? x.name : k; } catch (_) { return k; } };
    const wrap = (fn, describe) => {
      if (typeof A[fn] !== 'function') return;
      const orig = A[fn];
      A[fn] = function (...args) {
        const before = describe(...args);
        const res = orig.apply(this, args);
        const okRes = !(res && typeof res === 'object' && res.ok === false);
        if (okRes && before) { LOG.add('admin', before.msg); cloudLog(before.action, before.target, before.detail); }
        return res;
      };
    };
    wrap('adminSetRole', (k, role) => ({ action: 'role', target: nameOf(k), detail: role, msg: `Rôle de ${nameOf(k)} → ${role}` }));
    wrap('adminSetBan', (k, b, reason) => ({ action: b ? 'ban' : 'unban', target: nameOf(k), detail: reason || '', msg: `${b ? 'Bannissement' : 'Débannissement'} de ${nameOf(k)}${reason ? ' (' + reason + ')' : ''}` }));
    wrap('adminDeleteAccount', k => ({ action: 'delete', target: nameOf(k), detail: '', msg: `Compte supprimé : ${nameOf(k)}` }));
    wrap('adminCreateAccount', (u, p, role) => ({ action: 'create', target: String(u || ''), detail: role || 'player', msg: `Compte créé : ${u} (${role || 'player'})` }));
    wrap('adminSetPolicy', patch => ({ action: 'policy', target: '', detail: JSON.stringify(patch || {}), msg: 'Réglages du site : ' + JSON.stringify(patch || {}) }));
  }

  /* ---------------- Interface (onglets du Panel Admin) ---------------- */
  const CSS = `
  .bat-pane{display:none;flex-direction:column;gap:12px}
  .bat-card{border:2px solid var(--ap-soft-line);border-radius:14px;padding:12px;background:var(--ap-card);display:flex;flex-direction:column;gap:8px}
  .bat-card h4{margin:0;font-family:var(--ap-font-display);font-size:15px;color:var(--ap-ink);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
  .bat-sub{font-size:12px;color:var(--ap-muted);font-weight:600;line-height:1.45}
  .bat-acts{display:flex;gap:6px;flex-wrap:wrap}
  .bat-acts button,.bat-row button{padding:5px 10px;font-size:12px}
  .bat-list{display:flex;flex-direction:column;gap:4px;max-height:260px;overflow:auto}
  .bat-row{display:flex;align-items:center;gap:8px;font-size:12px;padding:5px 8px;border-radius:9px;background:var(--ap-soft, rgba(0,0,0,.03));color:var(--ap-ink)}
  .bat-row .grow{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .bat-tag{font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:99px;border:1.5px solid currentColor;white-space:nowrap}
  .bat-ok{color:#16a34a}.bat-bad{color:#dc2626}.bat-mid{color:#d97706}
  .bat-log{font:11.5px/1.45 var(--ap-font-mono, monospace);max-height:380px;overflow:auto;background:var(--ap-soft, rgba(0,0,0,.03));border-radius:10px;padding:8px;color:var(--ap-ink)}
  .bat-log div{padding:1px 0;border-bottom:1px dashed var(--ap-soft-line);word-break:break-word}
  .bat-log .k-erreur{color:#dc2626}.bat-log .k-alerte{color:#d97706}.bat-log .k-admin{color:#7c3aed}.bat-log .k-salon{color:#0891b2}
  .bat-kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px}
  .bat-kv div{font-size:11.5px;color:var(--ap-muted);font-weight:700}.bat-kv b{display:block;color:var(--ap-ink);font-size:13px}
  `;

  function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function status(msg, bad) {
    const s = document.getElementById('hubAdminStatus'); if (!s) return;
    s.style.display = 'block'; s.textContent = msg; s.className = 'hub-status-msg' + (bad ? ' err' : ' ok');
    clearTimeout(status._t); status._t = setTimeout(() => { s.style.display = 'none'; }, 5000);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); status('📋 Copié dans le presse-papiers.'); }
    catch (_) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); status('📋 Copié.'); } catch (_) { status('Copie impossible.', true); } ta.remove(); }
  }

  function buildUI() {
    const modal = document.getElementById('hubAdminModal');
    const tabsBar = document.getElementById('hubAdminTabCloud') && document.getElementById('hubAdminTabCloud').parentElement;
    const cloudPane = document.getElementById('hubAdminCloudPane');
    if (!modal || !tabsBar || !cloudPane || document.getElementById('hubAdminTabDebug')) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

    const tDebug = el('<button id="hubAdminTabDebug" class="hub-auth-tab" type="button">🧰 Dépannage</button>');
    const tLog = el('<button id="hubAdminTabLog" class="hub-auth-tab" type="button">📜 Journal</button>');
    tabsBar.appendChild(tDebug); tabsBar.appendChild(tLog);

    const pDebug = el(`<div id="hubAdminDebugPane" class="bat-pane">
      <div class="bat-card"><h4>📡 Mon onglet <span class="bat-acts"><button class="hub-btn-ghost" data-a="diag">📋 Copier le diagnostic</button><button class="hub-btn-ghost" data-a="reload">♻️ Recharger sans cache</button></span></h4>
        <div class="bat-kv" id="batNet"></div>
        <div class="bat-acts"><button class="hub-btn-ghost" data-a="republish">📣 Republier mon salon public</button><button class="hub-btn-danger" data-a="leave">🚪 Quitter / réinitialiser mon salon</button></div></div>
      <div class="bat-card"><h4>🏠 Salons publics <span class="bat-acts"><button class="hub-btn-ghost" data-a="rooms">🔄 Analyser</button><button class="hub-btn-danger" data-a="roomsClean">🧹 Supprimer les fantômes</button></span></h4>
        <div class="bat-sub">Un salon est « fantôme » si son hôte n'a plus donné signe de vie depuis 75 s (onglet fermé, crash). Les salons de l'ancien site Biliba sont affichés mais jamais nettoyés.</div>
        <div class="bat-list" id="batRooms"><div class="bat-sub">Clique sur Analyser.</div></div></div>
      <div class="bat-card"><h4>🟢 Présences <span class="bat-acts"><button class="hub-btn-ghost" data-a="pres">🔄 Analyser</button><button class="hub-btn-danger" data-a="presClean">🧹 Supprimer les fantômes</button></span></h4>
        <div class="bat-sub">Joueurs affichés « en ligne » alors que leur onglet ne répond plus depuis plus de 2 min.</div>
        <div class="bat-list" id="batPres"><div class="bat-sub">Clique sur Analyser.</div></div></div>
      <div class="bat-card"><h4>📨 Invitations et réseau <span class="bat-acts"><button class="hub-btn-ghost" data-a="net">🔄 Analyser</button><button class="hub-btn-danger" data-a="netClean">🧹 Purger l'abandonné</button></span></h4>
        <div class="bat-sub">Invitations de plus de 10 min, et messages de connexion (signalisation) ou de relais cloud sans activité depuis plus de 30 min. Les salons en cours ne sont pas touchés.</div>
        <div class="bat-list" id="batNetList"><div class="bat-sub">Clique sur Analyser.</div></div></div>
    </div>`);
    const pLog = el(`<div id="hubAdminLogPane" class="bat-pane">
      <div class="bat-card"><h4>📜 Journal de cet onglet <span class="bat-acts"><select id="batLogFilter" class="hub-input" style="width:auto;padding:4px 8px;font-size:12px"><option value="">Tout</option><option value="erreur">Erreurs</option><option value="salon">Salon</option><option value="jeu">Jeux</option><option value="admin">Admin</option><option value="compte">Compte</option></select><button class="hub-btn-ghost" data-a="logCopy">📋 Copier</button><button class="hub-btn-ghost" data-a="logClear">🗑️ Vider</button></span></h4>
        <div class="bat-sub">Erreurs, salon, jeux ouverts et actions admin depuis l'ouverture de la page (${MAX} lignes max). Utile pour un rapport de bug.</div>
        <div class="bat-log" id="batLog"></div></div>
      <div class="bat-card"><h4>👑 Actions des admins (cloud) <span class="bat-acts"><button class="hub-btn-ghost" data-a="alog">🔄 Charger</button></span></h4>
        <div class="bat-sub">Qui a banni, promu, supprimé ou créé un compte, ou changé les réglages du site (100 dernières actions).</div>
        <div class="bat-list" id="batALog" style="max-height:340px"><div class="bat-sub">Clique sur Charger.</div></div></div>
    </div>`);
    cloudPane.parentElement.insertBefore(pDebug, cloudPane.nextSibling);
    cloudPane.parentElement.insertBefore(pLog, pDebug.nextSibling);

    const mine = [[tDebug, pDebug], [tLog, pLog]];
    const show = which => {
      ['hubAdminTabUsers', 'hubAdminTabSettings', 'hubAdminTabCloud'].forEach(id => { const t = document.getElementById(id); if (t) t.classList.remove('active'); });
      ['hubAdminUsersPane', 'hubAdminSettingsPane', 'hubAdminCloudPane'].forEach(id => { const p = document.getElementById(id); if (p) p.style.display = 'none'; });
      for (const [t, p] of mine) { const on = t === which; t.classList.toggle('active', on); p.style.display = on ? 'flex' : 'none'; }
    };
    tDebug.addEventListener('click', () => { show(tDebug); renderNet(); });
    tLog.addEventListener('click', () => { show(tLog); renderLog(); });
    // Les onglets d'origine masquent les nôtres.
    ['hubAdminTabUsers', 'hubAdminTabSettings', 'hubAdminTabCloud'].forEach(id => {
      const t = document.getElementById(id);
      if (t) t.addEventListener('click', () => { for (const [tt, p] of mine) { tt.classList.remove('active'); p.style.display = 'none'; } });
    });

    modal.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b || !modal.contains(b)) return;
      if (!isAdmin()) { status('⛔ Réservé aux administrateurs.', true); return; }
      const a = b.dataset.a;
      const run = ACTIONS[a]; if (run) Promise.resolve(run(b)).catch(err => { status('❌ ' + err.message, true); LOG.add('erreur', 'Dépannage ' + a + ' : ' + err.message); });
    });
    const filt = document.getElementById('batLogFilter'); if (filt) filt.onchange = renderLog;
    LOG.onAdd(() => { if (pLog.style.display === 'flex') renderLog(); });
    setInterval(() => { if (pDebug.style.display === 'flex') renderNet(); }, 2000);
  }

  function renderNet() {
    const box = document.getElementById('batNet'); if (!box) return;
    const N = window.NET || {}; const ps = (window.BILIBA_CORE && BILIBA_CORE.getPartyState) ? BILIBA_CORE.getPartyState() : {};
    const s = N.stats || {};
    const kv = [
      ['Version', window.BILIBA_VERSION || '?'],
      ['Rôle', N.role || 'SOLO'], ['Salon', N.roomCode || '—'], ['Public', N.role && N.role !== 'SOLO' ? (N.isPublic ? 'oui' : 'non') : '—'],
      ['Transport', ps.transport || N.transport || '—'], ['Connecté', ps.connected ? 'oui' : 'non'],
      ['Joueurs', (ps.players || []).length || 1], ['Jeu', window.ACTIVE_GAME || 'hub'],
      ['États reçus/envoyés', (s.stateIn || 0) + ' / ' + (s.stateOut || 0)], ['Évts reçus/envoyés', (s.eventIn || 0) + ' / ' + (s.eventOut || 0)],
      ['Erreurs (journal)', entries.filter(e => e.kind === 'erreur').length]
    ];
    box.innerHTML = kv.map(([k, v]) => `<div>${esc(k)}<b>${esc(v)}</b></div>`).join('');
  }

  function renderLog() {
    const box = document.getElementById('batLog'); if (!box) return;
    const f = (document.getElementById('batLogFilter') || {}).value || '';
    const list = entries.filter(e => !f || e.kind === f).slice(-MAX).reverse();
    box.innerHTML = list.length ? list.map(e => `<div class="k-${esc(e.kind)}"><b>${fmtT(e.t)}</b> [${esc(e.kind)}] ${esc(e.msg)}${e.detail ? ' <span style="opacity:.65">— ' + esc(e.detail) + '</span>' : ''}</div>`).join('') : '<div>Rien pour l\'instant.</div>';
  }

  /* ---------------- Analyses ---------------- */
  const SEEN = {}; // code -> { upd, at } : âge mesuré avec l'horloge locale (indépendant des horloges des autres)
  let lastRooms = [], lastPres = [], lastNet = null;

  async function scanRooms() {
    const raw = (await getJSON('publicRooms')) || {};
    const now = Date.now(); const site = window.BILIBA_SITE || '';
    lastRooms = Object.entries(raw).map(([k, r]) => {
      r = (r && typeof r === 'object') ? r : {};
      const upd = Number(r.updatedAt || r.createdAt || 0);
      const age = upd ? now - upd : Infinity;
      let sn = SEEN[k]; if (!sn || sn.upd !== upd) sn = SEEN[k] = { upd, at: now };
      const otherSite = (r.site || '') !== site;
      const ghost = !otherSite && (age > 75000 || !upd || typeof raw[k] !== 'object');
      return { key: k, code: r.code || k, host: r.hostName || r.host || r.name || '?', players: r.players || r.count || (Array.isArray(r.roster) ? r.roster.length : ''), ver: r.ver || r.version || '', site: r.site || '(aucun)', age, ghost, otherSite };
    }).sort((a, b) => (b.ghost - a.ghost) || (a.age - b.age));
    const box = document.getElementById('batRooms');
    box.innerHTML = lastRooms.length ? lastRooms.map(r => `<div class="bat-row"><span class="bat-tag ${r.otherSite ? 'bat-mid' : r.ghost ? 'bat-bad' : 'bat-ok'}">${r.otherSite ? 'autre site' : r.ghost ? 'fantôme' : 'actif'}</span>
      <span class="grow"><b>${esc(r.code)}</b> · ${esc(r.host)}${r.players !== '' ? ' · ' + esc(r.players) + ' j.' : ''}${r.ver ? ' · ' + esc(r.ver) : ''} · vu il y a ${fmtAge(r.age)}</span>
      <button class="hub-btn-ghost" data-a="roomDel" data-k="${esc(r.key)}">🗑️</button></div>`).join('') : '<div class="bat-sub">Aucun salon public dans la base.</div>';
    return lastRooms;
  }
  async function scanPres() {
    const raw = (await getJSON('onlineUsers')) || {};
    const now = Date.now();
    lastPres = Object.entries(raw).map(([k, u]) => {
      u = (u && typeof u === 'object') ? u : {};
      const age = u.updatedAt ? now - Number(u.updatedAt) : Infinity;
      return { key: k, name: u.name || '?', game: u.game || '', ver: u.ver || '', age, ghost: age > 120000, me: window.ACCOUNTS && k === ACCOUNTS._presenceId };
    }).sort((a, b) => (b.ghost - a.ghost) || (a.age - b.age));
    const box = document.getElementById('batPres');
    const ghosts = lastPres.filter(p => p.ghost).length;
    box.innerHTML = `<div class="bat-sub">${lastPres.length} présence(s), dont ${ghosts} fantôme(s).</div>` + lastPres.map(p => `<div class="bat-row"><span class="bat-tag ${p.ghost ? 'bat-bad' : 'bat-ok'}">${p.ghost ? 'fantôme' : 'en ligne'}</span>
      <span class="grow"><b>${esc(p.name)}</b>${p.me ? ' (toi)' : ''} · ${esc(p.game)}${p.ver ? ' · ' + esc(p.ver) : ''} · il y a ${fmtAge(p.age)}</span>
      ${p.me ? '' : `<button class="hub-btn-ghost" data-a="presDel" data-k="${esc(p.key)}">🗑️</button>`}</div>`).join('');
    return lastPres;
  }
  async function newestIn(path) {
    // Dernière clé « push » sous path (ou sous ses sous-dossiers, pour le relais).
    const top = (await getJSON(path, 'shallow=true')) || {};
    let best = 0; const keys = Object.keys(top);
    for (const k of keys) { const t = pushTime(k); if (t) best = Math.max(best, t); }
    if (best || !keys.length) return { t: best, n: keys.length };
    for (const k of keys.slice(0, 8)) {
      const sub = await getJSON(path + '/' + seg(k), 'shallow=true');
      if (sub && typeof sub === 'object') for (const kk of Object.keys(sub)) { const t = pushTime(kk); if (t) best = Math.max(best, t); }
    }
    return { t: best, n: keys.length };
  }
  async function scanNet() {
    const now = Date.now();
    const inv = (await getJSON('invites')) || {};
    const oldInv = Object.entries(inv).filter(([, v]) => !v || typeof v !== 'object' || !(now - Number(v.ts || 0) < 600000)).map(([k]) => k);
    const myTopics = new Set([String((window.NET && NET.roomCode) || '')].filter(Boolean));
    const out = { invites: oldInv, invTotal: Object.keys(inv).length, sig: [], relay: [], sigTotal: 0, relayTotal: 0 };
    for (const kind of ['sig', 'relay']) {
      const top = (await getJSON(kind, 'shallow=true')) || {};
      const keys = Object.keys(top); out[kind + 'Total'] = keys.length;
      let i = 0;
      for (const k of keys.slice(0, 150)) {
        i++;
        if ([...myTopics].some(c => k.indexOf(c) >= 0)) continue;
        const box = document.getElementById('batNetList'); if (box) box.innerHTML = `<div class="bat-sub">Analyse ${kind === 'sig' ? 'signalisation' : 'relais'} : ${i} / ${Math.min(keys.length, 150)}…</div>`;
        try { const r = await newestIn(kind + '/' + seg(k)); const age = r.t ? now - r.t : Infinity; if (age > 1800000) out[kind].push({ k, age }); } catch (_) {}
        await new Promise(r => setTimeout(r, 40));
      }
    }
    lastNet = out;
    const box = document.getElementById('batNetList');
    box.innerHTML = `<div class="bat-row"><span class="grow">📨 Invitations : ${out.invTotal}, dont <b>${out.invites.length}</b> périmée(s)</span></div>
      <div class="bat-row"><span class="grow">🔌 Signalisation : ${out.sigTotal} sujet(s), dont <b>${out.sig.length}</b> abandonné(s)</span></div>
      <div class="bat-row"><span class="grow">☁️ Relais cloud : ${out.relayTotal} salon(s), dont <b>${out.relay.length}</b> abandonné(s)</span></div>`
      + out.sig.concat(out.relay).slice(0, 40).map(x => `<div class="bat-row"><span class="grow" style="opacity:.75">${esc(x.k)} · inactif depuis ${fmtAge(x.age)}</span></div>`).join('');
    return out;
  }

  const ACTIONS = {
    diag() {
      const N = window.NET || {}; const ps = (window.BILIBA_CORE && BILIBA_CORE.getPartyState) ? BILIBA_CORE.getPartyState() : {};
      const txt = ['Diagnostic Biliba', 'Version : ' + (window.BILIBA_VERSION || ''), 'Date : ' + new Date().toISOString(), 'Navigateur : ' + navigator.userAgent,
        'Écran : ' + innerWidth + '×' + innerHeight, 'Jeu : ' + (window.ACTIVE_GAME || 'hub'),
        'Salon : ' + (N.role || 'SOLO') + ' ' + (N.roomCode || '') + ' transport=' + (ps.transport || '') + ' joueurs=' + ((ps.players || []).length),
        'Stats réseau : ' + JSON.stringify(N.stats || {}), '', '--- Journal ---', LOG.text(120)].join('\n');
      return copy(txt);
    },
    reload() { const u = new URL(location.href); u.searchParams.set('r', Date.now().toString(36)); location.replace(u.toString()); },
    republish() { if (window.NET && NET.role === 'HOST' && NET.isPublic) { NET.publishPublicRoom(); status('📣 Salon republié.'); } else status('Tu n\'es pas l\'hôte d\'un salon public.', true); },
    leave() { if (!confirm('Quitter le salon et remettre le réseau à zéro dans cet onglet ?')) return; try { BILIBA_CORE.leaveParty(); } catch (_) {} LOG.add('admin', 'Salon quitté via Dépannage'); status('🚪 Salon quitté.'); },
    rooms: () => scanRooms().then(l => status(`🏠 ${l.length} salon(s), ${l.filter(r => r.ghost).length} fantôme(s).`)),
    async roomsClean() {
      const l = await scanRooms(); const g = l.filter(r => r.ghost);
      if (!g.length) return status('✅ Aucun salon fantôme.');
      if (!confirm(`Supprimer ${g.length} salon(s) fantôme(s) de la liste publique ?`)) return;
      for (const r of g) await del('publicRooms/' + seg(r.key));
      LOG.add('admin', `${g.length} salon(s) fantôme(s) supprimé(s)`); cloudLog('cleanRooms', '', g.map(r => r.code).join(',').slice(0, 150));
      if (window.ACCOUNTS && ACCOUNTS.publicRooms) for (const r of g) delete ACCOUNTS.publicRooms[r.key];
      if (window.ARCADE_HUB && ARCADE_HUB.refreshPublicRoomsUI) ARCADE_HUB.refreshPublicRoomsUI();
      await scanRooms(); status(`🧹 ${g.length} salon(s) supprimé(s).`);
    },
    async roomDel(b) {
      const k = b.dataset.k; const r = lastRooms.find(x => x.key === k);
      if (r && !r.ghost && !confirm(`Le salon ${r.code} semble actif. Le retirer quand même de la liste publique ?`)) return;
      await del('publicRooms/' + seg(k));
      LOG.add('admin', 'Salon public supprimé : ' + k); cloudLog('deleteRoom', k, r && r.ghost ? 'fantôme' : 'actif');
      if (window.ACCOUNTS && ACCOUNTS.publicRooms) delete ACCOUNTS.publicRooms[k];
      if (window.ARCADE_HUB && ARCADE_HUB.refreshPublicRoomsUI) ARCADE_HUB.refreshPublicRoomsUI();
      await scanRooms(); status('🗑️ Salon ' + k + ' supprimé.');
    },
    pres: () => scanPres().then(l => status(`🟢 ${l.length} présence(s), ${l.filter(p => p.ghost).length} fantôme(s).`)),
    async presClean() {
      const l = await scanPres(); const g = l.filter(p => p.ghost && !p.me);
      if (!g.length) return status('✅ Aucune présence fantôme.');
      if (!confirm(`Supprimer ${g.length} présence(s) fantôme(s) ?`)) return;
      for (const p of g) await del('onlineUsers/' + seg(p.key));
      LOG.add('admin', `${g.length} présence(s) fantôme(s) supprimée(s)`); cloudLog('cleanPresence', '', String(g.length));
      if (window.ACCOUNTS && ACCOUNTS.onlineUsers) for (const p of g) delete ACCOUNTS.onlineUsers[p.key];
      if (window.ARCADE_HUB && ARCADE_HUB.refreshOnlineUsersUI) ARCADE_HUB.refreshOnlineUsersUI();
      await scanPres(); status(`🧹 ${g.length} présence(s) supprimée(s).`);
    },
    async presDel(b) {
      const k = b.dataset.k; await del('onlineUsers/' + seg(k));
      LOG.add('admin', 'Présence supprimée : ' + k); cloudLog('deletePresence', k, '');
      if (window.ACCOUNTS && ACCOUNTS.onlineUsers) delete ACCOUNTS.onlineUsers[k];
      if (window.ARCADE_HUB && ARCADE_HUB.refreshOnlineUsersUI) ARCADE_HUB.refreshOnlineUsersUI();
      await scanPres(); status('🗑️ Présence supprimée.');
    },
    net: () => { status('🔄 Analyse en cours…'); return scanNet().then(o => status(`📨 ${o.invites.length} invitation(s) périmée(s), ${o.sig.length + o.relay.length} canal(aux) réseau abandonné(s).`)); },
    async netClean() {
      status('🔄 Analyse en cours…');
      const o = await scanNet(); const n = o.invites.length + o.sig.length + o.relay.length;
      if (!n) return status('✅ Rien à purger.');
      if (!confirm(`Purger ${o.invites.length} invitation(s) et ${o.sig.length + o.relay.length} canal(aux) réseau inactif(s) depuis plus de 30 min ?`)) return;
      for (const k of o.invites) await del('invites/' + seg(k));
      for (const x of o.sig) await del('sig/' + seg(x.k));
      for (const x of o.relay) await del('relay/' + seg(x.k));
      LOG.add('admin', `Purge réseau : ${o.invites.length} invitation(s), ${o.sig.length} signalisation(s), ${o.relay.length} relais`); cloudLog('cleanNetwork', '', `${o.invites.length}/${o.sig.length}/${o.relay.length}`);
      await scanNet(); status(`🧹 ${n} élément(s) purgé(s).`);
    },
    logCopy: () => copy(LOG.text()),
    logClear() { LOG.clear(); renderLog(); },
    async alog() {
      const raw = (await getJSON('adminLog', 'orderBy=%22%24key%22&limitToLast=100')) || {};
      const list = Object.entries(raw).map(([k, v]) => Object.assign({ k }, v && typeof v === 'object' ? v : {})).sort((a, b) => (Number(b.t) || pushTime(b.k)) - (Number(a.t) || pushTime(a.k)));
      const box = document.getElementById('batALog');
      box.innerHTML = list.length ? list.map(v => { const t = Number(v.t) || pushTime(v.k); return `<div class="bat-row"><span class="grow"><b>${t ? new Date(t).toLocaleString('fr-FR') : '?'}</b> · ${esc(v.by)} · ${esc(v.action)}${v.target ? ' → <b>' + esc(v.target) + '</b>' : ''}${v.detail ? ' <span style="opacity:.7">(' + esc(v.detail) + ')</span>' : ''}${v.site && v.site !== (window.BILIBA_SITE || '') ? ' <span class="bat-tag bat-mid">' + esc(v.site) + '</span>' : ''}</span></div>`; }).join('') : '<div class="bat-sub">Aucune action enregistrée pour l\'instant.</div>';
      status(`👑 ${list.length} action(s) chargée(s).`);
    }
  };

  function init() { buildUI(); wrapAdminActions(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.addEventListener('load', wrapAdminActions);
})();
