/* =========================================================================
   BILIBA — Profils des joueurs & mode spectateur (v1.4)
   - 👤 Profil : clic sur un pseudo (Personnes connectées, Amis, Classement) ou « Mon profil »
     dans le compte. Statut en ligne / dernière connexion, parties jouées et temps de jeu
     par jeu, jeu préféré, records, couronnes, stats CS.
   - 📈 Le hub compte tout seul les parties et le temps passé dans chaque jeu (compte du joueur),
     et note la dernière connexion (lastSeenAt). Aucun code à ajouter dans les jeux.
   - 👁️ Regarder : entre dans le salon PUBLIC du joueur comme spectateur (core/net.js, sans prendre
     de place) et affiche sa vue dans le jeu en cours. Marche pour tous les jeux games/<id>/ qui
     passent par le SDK, y compris les futurs : voir BILIBA.isSpectator() dans games/_sdk.
   Aucun code propre à un jeu.
   ========================================================================= */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = () => window.ACCOUNTS;
  const C = () => window.BILIBA_CORE;
  const acc = () => { try { return A() && A().getActive ? A().getActive() : null; } catch (_) { return null; } };
  const H = () => window.HUB_AP || {};
  const toast = (m, k) => { try { if (window.showGlobalNetToast) window.showGlobalNetToast(m, k || 'ok'); } catch (_) {} };
  const online = () => { try { return C() && C().getOnlineUsers ? C().getOnlineUsers() : []; } catch (_) { return []; } };
  const spectating = () => { try { return C() && C().isSpectating && C().isSpectating() ? C().getSpectating() : null; } catch (_) { return null; } };
  const gid = g => String(g || '').replace(/^plugin:/, '');
  const ginfo = id => { if (!id || id === 'hub') return null; const f = H().gameInfo; return f ? (f('plugin:' + gid(id)) || f(id)) : null; };
  const gname = id => { const g = ginfo(id); return g ? g.short : gid(id); };
  const MAX_SESSION_MS = 6 * 3600e3;

  /* ---------------- Suivi : parties, temps de jeu, dernière connexion ---------------- */
  function saveAcc(a) {
    try { a.updatedAt = Date.now(); A().saveDB(); if (A().getCloudUrl && A().getCloudUrl()) A().syncCloud(true); } catch (_) {}
  }
  let cur = { game: window.ACTIVE_GAME || 'hub', at: Date.now(), spec: false };
  function onGameChange(g) {
    const a = acc(); const now = Date.now();
    if (a && cur.game !== 'hub' && !cur.spec) {
      const ms = Math.min(MAX_SESSION_MS, Math.max(0, now - cur.at));
      if (ms > 5000) {
        if (!a.playMs || typeof a.playMs !== 'object') a.playMs = {};
        const k = gid(cur.game); a.playMs[k] = Math.round((a.playMs[k] || 0) + ms);
      }
    }
    const spec = !!spectating();
    if (a && g !== 'hub' && !spec) {
      if (!a.plays || typeof a.plays !== 'object') a.plays = {};
      const k = gid(g); a.plays[k] = (a.plays[k] || 0) + 1;
      a.lastGame = k; a.lastGameAt = now;
    }
    cur = { game: g, at: now, spec };
    if (a) { a.lastSeenAt = now; saveAcc(a); }
  }
  setInterval(() => { const g = window.ACTIVE_GAME || 'hub'; if (g !== cur.game) onGameChange(g); }, 1000);
  // Dernière connexion : petit envoi direct (sans relire toute la base) toutes les 4 minutes.
  function touchSeen(leaving) {
    const a = acc(); if (!a || (document.hidden && !leaving)) return;
    a.lastSeenAt = Date.now();
    try { A().saveDB(); } catch (_) {}
    const base = A() && A().getCloudUrl ? A().getCloudUrl() : '';
    if (!base || !window.CLOUD_AUTH || !CLOUD_AUTH.session || CLOUD_AUTH.key() !== a.key) return;
    fetch(base + '/arcade_hub_v26/accounts/' + encodeURIComponent(a.key) + '.json', {
      method: 'PATCH', keepalive: !!leaving, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lastSeenAt: a.lastSeenAt })
    }).catch(() => {});
  }
  setTimeout(touchSeen, 8000);
  setInterval(touchSeen, 4 * 60e3);
  window.addEventListener('pagehide', () => { try { if (cur.game !== 'hub') onGameChange('hub'); touchSeen(true); } catch (_) {} });
  document.addEventListener('visibilitychange', () => { if (document.hidden) touchSeen(true); });

  /* ---------------- Compte resté connecté sans session sécurisée (v1.5) ----------------
     Depuis la v1.3, la base n'accepte que les écritures d'un compte connecté à Firebase.
     Un compte resté « connecté » depuis avant n'a pas cette session : rien de ce qu'il fait
     n'est sauvegardé (dernière connexion, records…). On lui demande son mot de passe une fois. */
  let askedRelogin = false;
  function secureCheck() {
    const a = acc(); const CA = window.CLOUD_AUTH;
    if (!a || !CA || askedRelogin) return;
    if (window.HUB_LOCK && window.HUB_LOCK.isUnlocked && !window.HUB_LOCK.isUnlocked()) return; // écran d'accès encore affiché
    if (CA.isFor && CA.isFor(a.key)) return;
    try { if (A().getImpersonator && A().getImpersonator()) return; } catch (_) {}
    askedRelogin = true;
    const name = a.name;
    try { A().logout(); } catch (_) {}
    try { if (window.ARCADE_HUB && ARCADE_HUB.refreshAll) ARCADE_HUB.refreshAll(); } catch (_) {}
    const m = $('hubAcctModal'); if (m) m.classList.add('open');
    try { if (typeof window.switchHubAuthTab === 'function') window.switchHubAuthTab('login'); } catch (_) {}
    const u = $('hubAuthUser'); if (u) u.value = name;
    const st = $('hubAcctStatus');
    if (st) { st.style.display = 'block'; st.className = 'hub-status-msg err'; st.textContent = '🔐 Reconnecte-toi une fois (pseudo + mot de passe) pour que ta progression soit bien sauvegardée.'; }
    const pw = $('hubAuthPin'); if (pw) setTimeout(() => pw.focus(), 50);
  }
  setInterval(secureCheck, 6000);

  /* ---------------- Outils d'affichage ---------------- */
  function ago(t) {
    t = Number(t) || 0; if (!t) return 'jamais';
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 90) return 'à l’instant';
    if (s < 3600) return 'il y a ' + Math.round(s / 60) + ' min';
    if (s < 86400) return 'il y a ' + Math.round(s / 3600) + ' h';
    const d = Math.round(s / 86400);
    if (d === 1) return 'hier';
    if (d < 30) return 'il y a ' + d + ' jours';
    return 'le ' + new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  function dur(ms) {
    const m = Math.round((Number(ms) || 0) / 60000);
    if (m < 1) return '< 1 min';
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60); return h + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '');
  }
  const fmtSec = t => { t = Number(t) || 0; const m = Math.floor(t / 60); const s = (t - m * 60).toFixed(2).padStart(5, '0'); return m ? m + ':' + s : s + ' s'; };
  const fmtNum = v => (Math.round(Number(v) * 100) / 100).toLocaleString('fr-FR');
  const rankOf = elo => { try { return typeof getRankInfo === 'function' ? getRankInfo(elo || 920) : null; } catch (_) { return null; } };
  const isAdminAcc = a => { try { return !!(a && A().isAdmin && A().isAdmin(a)); } catch (_) { return false; } };

  /* ---------------- Regarder (spectateur) ---------------- */
  // u : entrée de « Personnes connectées ». Possible si le joueur est en jeu dans un salon public.
  // Un jeu peut refuser les spectateurs avec "spectate": false dans son game.json.
  const noSpecGame = g => { try { const m = window.BILIBA_PLUGINS && BILIBA_PLUGINS._manifests && BILIBA_PLUGINS._manifests.get(gid(g)); return !!(m && m.spectate === false); } catch (_) { return false; } };
  function canWatch(u) {
    if (!u || u.isMe || u.spec || !u.room || !u.rc || !u.game || u.game === 'hub' || noSpecGame(u.game)) return false;
    const net = window.NET; if (net && net.role !== 'SOLO' && String(net.roomCode) === u.room) return false;
    return true;
  }
  function watch(u) {
    if (!canWatch(u)) { toast('Ce joueur n’est pas dans une partie publique.', 'warn'); return; }
    if (window.ARCADE_HUB && ARCADE_HUB.ensureAccountAllowed && !ARCADE_HUB.ensureAccountAllowed()) return;
    const net = window.NET;
    if (net && net.role !== 'SOLO') { try { C().leaveParty(); } catch (_) {} }
    closeProfile();
    toast('👁️ Connexion à la partie de ' + u.name + '…');
    setTimeout(() => { try { C().spectateRoom(u.room, u.rc, u.name); } catch (e) { toast('Impossible de regarder cette partie.', 'err'); } renderBanner(); }, net && net.role !== 'SOLO' ? 250 : 0);
  }
  function stopWatching() {
    try { C().leaveParty(); } catch (_) {}
    if (window.ARCADE_HUB && window.ACTIVE_GAME !== 'hub') ARCADE_HUB.openHub(false);
    setTimeout(renderBanner, 120);
  }
  function renderBanner() {
    let b = $('bpSpecBar');
    const s = spectating();
    if (!s) { if (b) b.style.display = 'none'; return; }
    if (!b) {
      b = document.createElement('div'); b.id = 'bpSpecBar';
      b.innerHTML = '<span class="ey">👁️</span><span id="bpSpecTxt"></span><button type="button" id="bpSpecStop">Arrêter</button>';
      document.body.appendChild(b);
      $('bpSpecStop').onclick = e => { e.stopPropagation(); stopWatching(); };
      b.onclick = () => { b.classList.remove('mini'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.add('mini'), 6000); };
    }
    const net = window.NET || {};
    const p = C() && C().getPartyState ? C().getPartyState() : null;
    const here = p && (p.players || []).some(x => x.cid === s.cid || (s.name && String(x.name).replace(/^👑 /, '') === s.name));
    const txt = !net.connected ? 'Connexion à la partie de ' + s.name + '…'
      : (here ? 'Tu regardes ' + s.name + (window.ACTIVE_GAME === 'hub' ? ' · en attente du prochain jeu' : '') : s.name + ' a quitté le salon');
    if ($('bpSpecTxt').textContent !== txt) { $('bpSpecTxt').textContent = txt; b.classList.remove('mini'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.add('mini'), 6000); }
    b.style.display = 'flex';
  }
  setInterval(renderBanner, 1500);

  /* ---------------- Fiche profil ---------------- */
  async function fetchAccount(key) {
    const base = A() && A().getCloudUrl ? A().getCloudUrl() : '';
    if (!base || !key) return null;
    try {
      const r = await fetch(base + '/arcade_hub_v26/accounts/' + encodeURIComponent(key) + '.json', { cache: 'no-store' });
      if (!r.ok) return null; const j = await r.json(); return (j && typeof j === 'object') ? j : null;
    } catch (_) { return null; }
  }
  function closeProfile() { const m = $('bpProfModal'); if (m) m.classList.remove('open'); }
  function ensureModal() {
    let m = $('bpProfModal'); if (m) return m;
    m = document.createElement('div'); m.id = 'bpProfModal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="bp-box"><button type="button" class="bp-close" aria-label="Fermer">✕</button><div id="bpProfBody"></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', e => { if (e.target === m) closeProfile(); });
    m.querySelector('.bp-close').onclick = closeProfile;
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && m.classList.contains('open')) closeProfile(); });
    return m;
  }
  // who : clé de compte, ou { key, name, sid } (un invité connecté n'a pas de clé)
  async function open(who) {
    const w = typeof who === 'string' ? { key: who } : (who || {});
    const key = w.key ? (A() ? A().normKey(w.key) : String(w.key)) : '';
    const m = ensureModal(); m.classList.add('open');
    const body = $('bpProfBody');
    const local = key && A() && A().db && A().db.accounts ? A().db.accounts[key] : null;
    body.innerHTML = render(local || { name: w.name || 'Invité', key: '' }, w);
    wire(body, local, w);
    if (key) {
      const remote = await fetchAccount(key);
      if (!m.classList.contains('open')) return;
      const me = acc();
      // mon propre compte : la version locale est la plus récente
      const a = (me && me.key === key) ? Object.assign({}, remote || {}, me) : ((local && remote && (Number(local.updatedAt) || 0) > (Number(remote.updatedAt) || 0)) ? local : (remote || local)); // (v1.8) la plus récente gagne (modif admin pas encore synchronisée)
      if (a) { body.innerHTML = render(a, w); wire(body, a, w); }
      else if (!local) body.innerHTML = '<div class="bp-empty">Compte introuvable.</div>';
    }
  }
  function presenceOf(a, w) {
    const list = online();
    return list.find(u => a.key && u.key === a.key) || (w && w.sid ? list.find(u => u.sid === w.sid) : null) || null;
  }
  function render(a, w) {
    const u = presenceOf(a, w);
    const me = acc(); const isMe = !!(me && a.key && me.key === a.key);
    const admin = a.key ? isAdminAcc(a) || a.role === 'admin' : false;
    const r = (a.key && !window.BILIBA_CS_RETIRED) ? rankOf(a.elo) : null;
    const plays = (a.plays && typeof a.plays === 'object') ? a.plays : {};
    const playMs = (a.playMs && typeof a.playMs === 'object') ? a.playMs : {};
    const ids = [...new Set([...Object.keys(plays), ...Object.keys(playMs)])];
    const totPlays = ids.reduce((s, k) => s + (Number(plays[k]) || 0), 0);
    const totMs = ids.reduce((s, k) => s + (Number(playMs[k]) || 0), 0);
    ids.sort((x, y) => ((playMs[y] || 0) - (playMs[x] || 0)) || ((plays[y] || 0) - (plays[x] || 0)));
    const fav = ids[0];
    const lastSeen = Math.max(Number(a.lastSeenAt) || 0, Number(a.lastLoginAt) || 0, Number(a.updatedAt) || 0);
    let status;
    if (u) status = `<span class="bp-dot on"></span>En ligne · ${u.game && u.game !== 'hub' ? 'joue à <b>' + esc(gname(u.game)) + '</b>' : 'dans le menu'}${u.inRoom ? ' · en salon' + (u.room ? ' public #' + esc(u.room) : ' privé') : ''}${u.spec ? ' · regarde une partie' : ''}`;
    else status = `<span class="bp-dot"></span>Hors ligne · vu ${a.key ? esc(ago(lastSeen)) : 'récemment'}`;
    const st = a.stats || {};
    const tiles = [];
    if (a.key) {
      tiles.push([totPlays || '0', 'Parties lancées']);
      tiles.push([dur(totMs), 'Temps de jeu']);
      tiles.push([fav ? esc(gname(fav)) : '—', 'Jeu préféré']);
      if (a.lastGame) tiles.push([esc(gname(a.lastGame)), 'Dernier jeu · ' + esc(ago(a.lastGameAt))]);
      if (a.fgCrowns || a.fgQuals) tiles.push([(a.fgCrowns || 0) + ' 👑', (a.fgQuals || 0) + ' qualifications']);
      if (st.matches && !window.BILIBA_CS_RETIRED) tiles.push([(st.kills / Math.max(1, st.deaths)).toFixed(2), 'K/D CS · ' + st.wins + '/' + st.matches + ' victoires']);
    }
    const gamesRows = ids.slice(0, 6).map(k => `<div class="bp-row"><span>${esc(gname(k))}</span><span class="bp-mut">${plays[k] || 0} partie${(plays[k] || 0) > 1 ? 's' : ''} · ${dur(playMs[k])}</span></div>`).join('');
    const recs = [];
    const pr = (a.pluginRecords && typeof a.pluginRecords === 'object') ? a.pluginRecords : {};
    for (const [g, boards] of Object.entries(pr)) {
      if (!boards || typeof boards !== 'object' || g.startsWith('_')) continue;
      for (const [bd, e] of Object.entries(boards)) if (e && typeof e.value === 'number') recs.push([gname(g) + (bd !== 'best' ? ' · ' + bd : ''), fmtNum(e.value) + (e.label ? ' ' + e.label : '')]);
    }
    if (a.bpBest && a.bpBest.time) recs.push([gname('bouee-prout'), fmtSec(a.bpBest.time)]);
    { const tts = Object.values((a.ttRecords && typeof a.ttRecords === 'object') ? a.ttRecords : {}).map(r => r && r.time).filter(t => typeof t === 'number' && t > 0); // (v1.8) meilleur temps Turbo Tacot
      if (tts.length) recs.push([gname('turbo-tacot'), fmtSec(Math.min(...tts))]); }
    const recRows = recs.slice(0, 10).map(x => `<div class="bp-row"><span>${esc(x[0])}</span><b>${esc(x[1])}</b></div>`).join('');
    const isFriend = a.key && window.BILIBA_HUB_EXTRAS && BILIBA_HUB_EXTRAS.friends && !!BILIBA_HUB_EXTRAS.friends()[a.key];
    const btns = [];
    if (u && canWatch(u)) btns.push(`<button type="button" class="bp-btn main" data-bp="watch">👁️ Regarder</button>`);
    else if (u && u.game && u.game !== 'hub' && !u.isMe && u.room && noSpecGame(u.game)) btns.push(`<button type="button" class="bp-btn" disabled>🚫 Ce jeu ne se regarde pas</button>`);
    else if (u && u.game && u.game !== 'hub' && !u.isMe && !u.room) btns.push(`<button type="button" class="bp-btn" disabled title="On ne peut regarder que les parties des salons publics">🔒 Partie privée</button>`);
    if (u && u.room && !isMe && !(window.NET && String(NET.roomCode) === u.room)) btns.push(`<button type="button" class="bp-btn" data-bp="join">🚪 Rejoindre</button>`);
    if (a.key && !isMe && !isFriend && window.BILIBA_HUB_EXTRAS) btns.push(`<button type="button" class="bp-btn" data-bp="friend">➕ Ami</button>`);
    const initial = esc(String(a.name || '?').trim().charAt(0).toUpperCase() || '?');
    return `<div class="bp-head"><div class="bp-av">${initial}</div><div class="bp-id">
        <div class="bp-name">${admin ? '👑 ' : ''}${esc(a.name || 'Invité')}${isMe ? ' <span class="hub-lb-me-tag">TOI</span>' : ''}</div>
        <div class="bp-sub">${r ? `<span class="hub-acct-rank" style="background:${r.bg};color:${r.fg};padding:2px 6px;font-size:10px">${esc(r.tag)}</span> ${Math.round(a.elo || 920)} ELO` : (a.key ? '' : 'Invité (sans compte)')}${(window.CHALLENGES && CHALLENGES.visibleBadge ? CHALLENGES.visibleBadge(a.badge) : a.badge) ? ` <span class="hub-user-badge">${esc(window.CHALLENGES && CHALLENGES.visibleBadge ? CHALLENGES.visibleBadge(a.badge) : a.badge)}</span>` : ''}${a.banned ? ' <span class="bp-ban">banni</span>' : ''}</div>
      </div></div>
      <div class="bp-status">${status}</div>
      ${a.key && a.createdAt ? `<div class="bp-mut bp-since">Membre depuis le ${esc(new Date(a.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }))}</div>` : ''}
      ${btns.length ? `<div class="bp-btns">${btns.join('')}</div>` : ''}
      ${tiles.length ? `<div class="bp-tiles">${tiles.map(t => `<div class="bp-tile"><div class="v">${t[0]}</div><div class="l">${t[1]}</div></div>`).join('')}</div>` : ''}
      ${gamesRows ? `<div class="bp-sec">🎮 Jeux les plus joués</div>${gamesRows}` : (a.key ? '<div class="bp-mut bp-note">Les parties sont comptées à partir de maintenant.</div>' : '')}
      ${recRows ? `<div class="bp-sec">🏆 Records</div>${recRows}` : ''}`;
  }
  function wire(body, a, w) {
    body.querySelectorAll('[data-bp]').forEach(b => b.onclick = () => {
      const u = presenceOf(a || {}, w);
      if (b.dataset.bp === 'watch') watch(u);
      else if (b.dataset.bp === 'join' && u && u.room) {
        if (window.ARCADE_HUB && ARCADE_HUB.ensureAccountAllowed && !ARCADE_HUB.ensureAccountAllowed()) return;
        closeProfile(); try { C().joinPartyRoom(u.room); } catch (_) {}
        if (window.BILIBA_HUB_EXTRAS) BILIBA_HUB_EXTRAS.setTab('salon');
      } else if (b.dataset.bp === 'friend' && a) { BILIBA_HUB_EXTRAS.addFriend(a.key, a.name); b.remove(); }
    });
  }

  /* ---------------- Liens vers les profils dans le menu ---------------- */
  const keyFromName = n => { const k = A() ? A().normKey(String(n || '').replace(/^👑\s*/, '')) : ''; return k && A().db && A().db.accounts && A().db.accounts[k] ? k : ''; };
  function linkName(el, who) {
    if (!el || el.dataset.bpLinked) return;
    el.dataset.bpLinked = '1'; el.classList.add('bp-link'); el.title = 'Voir le profil'; el.setAttribute('role', 'button'); el.tabIndex = 0;
    el.addEventListener('click', e => { e.stopPropagation(); open(who()); });
    el.addEventListener('keydown', e => { if (e.key === 'Enter') open(who()); });
  }
  function decorateOnline() {
    const list = $('hubOnlineUsersList'); if (!list) return;
    const users = online();
    list.querySelectorAll('.hub-online-row').forEach((row, i) => {
      const u = users[i]; if (!u) return;
      linkName(row.querySelector('.nm'), () => ({ key: u.key, name: u.name, sid: u.sid }));
      const lbl = row.querySelector('.hub-online-game');
      if (lbl && u.game && u.game !== 'hub' && ginfo(u.game)) lbl.textContent = (u.spec ? '👁️ ' : '') + gname(u.game);
      if (canWatch(u) && !row.querySelector('.bp-watch')) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'hub-invite-btn bp-watch'; b.textContent = '👁️'; b.title = 'Regarder la partie de ' + u.name;
        b.onclick = e => { e.stopPropagation(); watch(u); };
        const meta = row.querySelector('.hub-online-meta'); if (meta) meta.insertBefore(b, meta.firstChild);
      }
    });
  }
  function decorateFriends() {
    const box = $('hxFriendsList'); if (!box) return;
    const users = online();
    box.querySelectorAll('.hub-online-row').forEach(row => {
      const del = row.querySelector('[data-hx-del]'); const key = del ? del.dataset.hxDel : '';
      if (!key) return;
      linkName(row.querySelector('.nm'), () => ({ key }));
      const u = users.find(x => x.key === key);
      if (u && canWatch(u) && !row.querySelector('.bp-watch')) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'hub-invite-btn bp-watch'; b.textContent = '👁️'; b.title = 'Regarder la partie de ' + u.name;
        b.onclick = e => { e.stopPropagation(); watch(u); };
        const meta = row.querySelector('.hub-online-meta'); if (meta) meta.insertBefore(b, meta.firstChild);
      }
    });
  }
  function decorateLeaderboard() {
    const list = $('hubLbList'); if (!list) return;
    list.querySelectorAll('.hub-lb-row .nm').forEach(nm => {
      const k = keyFromName(nm.textContent); if (k) linkName(nm, () => ({ key: k }));
    });
  }
  function addMyProfileBtn() {
    const close = $('hubAcctCloseBtn'); if (!close || $('bpMyProfBtn')) return;
    const b = document.createElement('button'); b.id = 'bpMyProfBtn'; b.type = 'button'; b.className = 'hub-btn-ghost'; b.textContent = '👤 Mon profil';
    b.onclick = () => { const a = acc(); if (a) open(a.key); };
    close.parentElement.insertBefore(b, close);
    const upd = () => { b.style.display = acc() ? '' : 'none'; };
    upd(); setInterval(upd, 3000);
  }

  const CSS = `
  .bp-link{cursor:pointer;text-decoration:underline dotted transparent;text-underline-offset:3px}
  .bp-link:hover{text-decoration-color:currentColor}
  #bpProfModal{position:fixed;inset:0;z-index:9500;display:none;align-items:center;justify-content:center;background:rgba(15,15,20,.55);padding:14px}
  #bpProfModal.open{display:flex}
  #bpProfModal .bp-box{position:relative;width:min(440px,100%);max-height:calc(100vh - 28px);overflow:auto;background:var(--ap-card,#fff);color:var(--ap-ink,#111);border:2.5px solid var(--ap-line,#111);border-radius:18px;padding:18px 18px 16px;box-shadow:0 6px 0 var(--ap-line,#111);font-family:var(--ap-font-sans,system-ui,sans-serif)}
  .bp-close{position:absolute;top:10px;right:10px;border:none;background:transparent;font-size:16px;cursor:pointer;color:var(--ap-muted,#666)}
  .bp-head{display:flex;gap:12px;align-items:center}
  .bp-av{flex:0 0 54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:900;background:var(--ap-pill-active-bg,#FFD166);color:var(--ap-pill-active-fg,#111);border:2.5px solid var(--ap-line,#111)}
  .bp-name{font-family:var(--ap-font-display,inherit);font-size:20px;font-weight:800;line-height:1.15;word-break:break-word}
  .bp-sub{margin-top:4px;font-size:12px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
  .bp-ban{background:#dc2626;color:#fff;border-radius:6px;padding:1px 6px;font-weight:800;font-size:10.5px}
  .bp-status{margin-top:12px;font-size:13px;display:flex;align-items:center;gap:7px;flex-wrap:wrap}
  .bp-dot{width:9px;height:9px;border-radius:50%;background:#9ca3af;display:inline-block}
  .bp-dot.on{background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.2)}
  .bp-mut{color:var(--ap-muted,#666);font-size:12px}
  .bp-since{margin-top:3px}
  .bp-note{margin-top:10px}
  .bp-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
  .bp-btn{border:2px solid var(--ap-line,#111);background:var(--ap-card,#fff);color:var(--ap-ink,#111);border-radius:11px;padding:7px 12px;font-weight:800;font-size:13px;cursor:pointer;font-family:inherit}
  .bp-btn.main{background:var(--ap-pill-active-bg,#FFD166);color:var(--ap-pill-active-fg,#111)}
  .bp-btn:disabled{opacity:.55;cursor:default}
  .bp-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px;margin-top:14px}
  .bp-tile{border:2px solid var(--ap-line,#111);border-radius:12px;padding:8px 10px}
  .bp-tile .v{font-weight:900;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .bp-tile .l{font-size:11px;color:var(--ap-muted,#666);margin-top:2px}
  .bp-sec{margin:14px 0 4px;font-weight:900;font-size:13px}
  .bp-row{display:flex;justify-content:space-between;gap:10px;padding:5px 2px;border-bottom:1px dashed var(--ap-line-soft,rgba(0,0,0,.15));font-size:13px}
  .bp-empty{padding:20px 4px;text-align:center;color:var(--ap-muted,#666)}
  #bpSpecBar{position:fixed;top:auto;bottom:12px;left:50%;transform:translateX(-50%);z-index:9400;display:none;align-items:center;gap:10px;background:rgba(17,17,24,.88);color:#fff;border-radius:999px;padding:6px 8px 6px 14px;font:700 13px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.35);max-width:calc(100vw - 20px)}
  #bpSpecBar .ey{font-size:16px}
  #bpSpecBar.mini{left:10px;transform:none;padding:4px 6px 4px 10px;gap:6px;opacity:.8;cursor:pointer}
  #bpSpecBar.mini #bpSpecTxt{display:none}
  #bpSpecBar.mini #bpSpecStop{padding:3px 9px;font-size:12px}
  #bpSpecTxt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #bpSpecStop{border:0;border-radius:999px;background:#FFD166;color:#111;font-weight:800;padding:5px 12px;cursor:pointer;font:inherit}`;

  function build() {
    if ($('bpProfCss')) return;
    const st = document.createElement('style'); st.id = 'bpProfCss'; st.textContent = CSS; document.head.appendChild(st);
    const ol = $('hubOnlineUsersList'); if (ol) new MutationObserver(decorateOnline).observe(ol, { childList: true });
    const fl = $('hxFriendsList'); if (fl) new MutationObserver(decorateFriends).observe(fl, { childList: true });
    const lb = $('hubLbList'); if (lb) new MutationObserver(decorateLeaderboard).observe(lb, { childList: true });
    addMyProfileBtn();
    decorateOnline(); decorateFriends(); decorateLeaderboard(); renderBanner();
  }
  window.BILIBA_PROFILES = { open, close: closeProfile, watch, stopWatching, canWatch };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
