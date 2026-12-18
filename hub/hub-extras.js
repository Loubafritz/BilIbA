/* =========================================================================
   BILIBA — Confort du menu (v1.3)
   - 📱 Téléphone : barre d'onglets en bas (Jeux · Salon · Classement · Compte),
     en-tête sur une seule ligne, salon et chat sur leur propre onglet.
   - ⭐ Favoris (étoile sur chaque carte) et 🕘 derniers jeux joués, en tête du menu.
   - 👫 Amis : ajout depuis « Personnes connectées » ou par pseudo, statut en ligne,
     bouton « Rejoindre » quand l'ami est dans un salon public.
   Favoris et amis sont rangés dans le compte (synchronisés entre appareils),
   ou dans le navigateur pour un invité. Aucun code propre à un jeu.
   ========================================================================= */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS_FAV = 'biliba_favs_v1', LS_RECENT = 'biliba_recent_v1', LS_FRIENDS = 'biliba_friends_v1', LS_TAB = 'biliba_mobile_tab_v1';
  const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (_) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const acc = () => { try { return window.ACCOUNTS && ACCOUNTS.getActive ? ACCOUNTS.getActive() : null; } catch (_) { return null; } };
  const H = () => window.HUB_AP || {};
  function saveAcc() {
    try { const a = acc(); if (!a) return; a.updatedAt = Date.now(); ACCOUNTS.saveDB(); if (ACCOUNTS.getCloudUrl && ACCOUNTS.getCloudUrl()) ACCOUNTS.syncCloud(true); } catch (_) {}
  }

  /* ---------------- Favoris & récents ---------------- */
  const favs = () => { const a = acc(); return Array.isArray(a && a.favGames) ? a.favGames : lsGet(LS_FAV, []); };
  function setFavs(list) {
    list = [...new Set(list)].slice(0, 24);
    const a = acc(); if (a) { a.favGames = list; saveAcc(); }
    lsSet(LS_FAV, list); renderShelf(); decorateGrid();
  }
  const toggleFav = id => { const f = favs(); setFavs(f.includes(id) ? f.filter(x => x !== id) : [id, ...f]); };
  const recents = () => lsGet(LS_RECENT, []);
  function pushRecent(id) { const r = [id, ...recents().filter(x => x !== id)].slice(0, 8); lsSet(LS_RECENT, r); renderShelf(); }
  let lastGame = window.ACTIVE_GAME || 'hub';
  setInterval(() => {
    const g = window.ACTIVE_GAME || 'hub';
    if (g !== lastGame) { lastGame = g; if (g !== 'hub') pushRecent(g); }
  }, 1200);

  function renderShelf() {
    const host = $('hubFavShelf'); if (!host || !H().gameInfo) return;
    const f = favs().map(id => ({ id, fav: true }));
    const r = recents().filter(id => !favs().includes(id)).map(id => ({ id, fav: false }));
    const hid = isAdm() ? [] : hiddenList();
    const items = f.concat(r).map(x => Object.assign(x, { g: H().gameInfo(x.id) })).filter(x => x.g && !hid.includes(x.g.id)).slice(0, 10);
    if (!items.length) { host.style.display = 'none'; host.innerHTML = ''; return; }
    host.style.display = '';
    host.innerHTML = `<div class="ap-shelf-head"><div class="ap-shelf-left"><span class="ap-grid-label">${f.length ? '⭐ Favoris' : ''}${f.length && r.length ? ' · ' : ''}${r.length ? '🕘 Joués récemment' : ''}</span></div></div>
      <div class="hx-shelf">${items.map(x => `<button type="button" class="hx-mini" data-gid="${esc(x.id)}" style="--card-accent:${esc(x.g.accent || '#888')}" title="${esc(x.g.short)} — double-clic pour jouer">
        <span class="hx-mini-art">${x.g.artSvg || ''}</span><span class="hx-mini-name">${x.fav ? '★ ' : ''}${esc(x.g.short)}</span></button>`).join('')}</div>`;
    host.querySelectorAll('.hx-mini').forEach(b => {
      b.onclick = () => { H().selectGame && H().selectGame(b.dataset.gid); const sp = $('hubSpotlight'); if (sp && sp.scrollIntoView) sp.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      b.ondblclick = () => H().launchGameById && H().launchGameById(b.dataset.gid);
    });
  }
  // (v1.5) Admins : 👁 sur chaque carte pour masquer un jeu à tout le monde (sauf aux admins)
  const isAdm = () => { try { return !!(window.CS_BRIDGE && CS_BRIDGE.isSessionAdmin && CS_BRIDGE.isSessionAdmin()); } catch (_) { return false; } };
  const hiddenList = () => { try { const p = CS_BRIDGE.getPolicy(); return Array.isArray(p.hiddenGames) ? p.hiddenGames : []; } catch (_) { return []; } };
  function toggleHidden(id) {
    if (!isAdm() || !window.ACCOUNTS || !ACCOUNTS.adminSetPolicy) return;
    const cur = hiddenList(); const on = cur.includes(id);
    const r = ACCOUNTS.adminSetPolicy({ hiddenGames: on ? cur.filter(x => x !== id) : cur.concat(id) });
    const g = H().gameInfo && H().gameInfo(id);
    if (r && r.ok) toast(on ? `👁 ${g ? g.short : id} est de nouveau visible pour tout le monde.` : `🙈 ${g ? g.short : id} est masqué (visible seulement par les admins).`);
    if (H().renderAll) H().renderAll();
  }
  function decorateGrid() {
    const grid = $('hubGamesGrid'); if (!grid) return;
    const adm = isAdm(), hid = hiddenList();
    grid.querySelectorAll('.ap-g-card[data-gid]').forEach(card => {
      const id = card.dataset.gid; let eye = card.querySelector('.hx-eye');
      if (!adm) { if (eye) eye.remove(); return; }
      if (!eye) {
        eye = document.createElement('span'); eye.className = 'hx-star hx-eye'; eye.setAttribute('role', 'button'); eye.tabIndex = 0;
        eye.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); toggleHidden(id); });
        eye.addEventListener('dblclick', e => { e.stopPropagation(); e.preventDefault(); });
        eye.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); toggleHidden(id); } });
        (card.querySelector('.ap-g-thumb') || card).appendChild(eye);
      }
      const h = hid.includes(id);
      eye.textContent = h ? '🙈' : '👁'; eye.classList.toggle('on', h);
      eye.title = h ? 'Masqué pour les joueurs : cliquer pour le rendre visible' : 'Masquer ce jeu pour tout le monde sauf les admins'; eye.setAttribute('aria-label', eye.title);
    });
    const f = favs();
    grid.querySelectorAll('.ap-g-card[data-gid]').forEach(card => {
      const id = card.dataset.gid; const on = f.includes(id);
      let st = card.querySelector('.hx-star:not(.hx-eye)');
      if (!st) {
        st = document.createElement('span'); st.className = 'hx-star'; st.setAttribute('role', 'button'); st.tabIndex = 0;
        st.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); toggleFav(id); });
        st.addEventListener('dblclick', e => { e.stopPropagation(); e.preventDefault(); });
        st.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); toggleFav(id); } });
        (card.querySelector('.ap-g-thumb') || card).appendChild(st);
      }
      st.textContent = on ? '★' : '☆'; st.classList.toggle('on', on);
      st.title = on ? 'Retirer des favoris' : 'Ajouter aux favoris'; st.setAttribute('aria-label', st.title);
    });
  }

  /* ---------------- Amis ---------------- */
  const friends = () => { const a = acc(); return (a && a.friends && typeof a.friends === 'object') ? a.friends : lsGet(LS_FRIENDS, {}); };
  function setFriends(map) {
    const a = acc(); if (a) { a.friends = map; saveAcc(); }
    lsSet(LS_FRIENDS, map); renderFriends(); decorateOnline();
  }
  function addFriend(key, name) {
    if (!key) return;
    const a = acc(); if (a && a.key === key) return;
    const m = Object.assign({}, friends()); m[key] = String(name || key).slice(0, 18); setFriends(m);
    toast(`👫 ${name || key} ajouté à tes amis.`);
  }
  function removeFriend(key) { const m = Object.assign({}, friends()); delete m[key]; setFriends(m); }
  function toast(msg, kind) { try { if (window.showGlobalNetToast) window.showGlobalNetToast(msg, kind || 'ok'); } catch (_) {} }
  const online = () => { try { return (window.BILIBA_CORE && BILIBA_CORE.getOnlineUsers) ? BILIBA_CORE.getOnlineUsers() : []; } catch (_) { return []; } };
  const gameName = id => { if (!id || id === 'hub') return 'au menu'; const g = H().gameInfo && H().gameInfo(id); return g ? 'joue à ' + g.short : 'en jeu'; };

  function renderFriends() {
    const box = $('hxFriendsList'); if (!box) return;
    const f = friends(); const keys = Object.keys(f);
    const on = new Map(online().filter(u => u.key).map(u => [u.key, u]));
    const cnt = $('hxFriendsCount'); if (cnt) cnt.textContent = `${keys.filter(k => on.has(k)).length} / ${keys.length}`;
    if (!keys.length) { box.innerHTML = '<div class="hub-pub-empty">Ajoute des amis avec ➕ dans « Personnes connectées » ou par pseudo ci-dessous.</div>'; return; }
    const myRoom = (window.NET && NET.role !== 'SOLO') ? String(NET.roomCode || '') : '';
    keys.sort((a, b) => (on.has(b) - on.has(a)) || String(f[a]).localeCompare(String(f[b])));
    box.innerHTML = keys.map(k => {
      const u = on.get(k);
      const st = u ? `<span class="hub-online-game">${esc(gameName(u.game))}${u.inRoom ? ' · en salon' : ''}</span>` : '<span class="hub-online-game" style="opacity:.6">hors ligne</span>';
      const join = (u && u.room && u.room !== myRoom) ? `<button type="button" class="hub-invite-btn" data-hx-join="${esc(u.room)}" title="Rejoindre le salon #${esc(u.room)}">🚪 Rejoindre</button>` : '';
      return `<div class="hub-online-row"><div class="hub-online-who"><span class="hub-online-dot" style="${u ? '' : 'background:#9ca3af;box-shadow:none'}"></span><span class="nm">${esc(u ? u.name : f[k])}</span></div>
        <div class="hub-online-meta">${join}${st}<button type="button" class="hx-x" data-hx-del="${esc(k)}" title="Retirer de mes amis">✕</button></div></div>`;
    }).join('');
    box.querySelectorAll('[data-hx-join]').forEach(b => b.onclick = () => {
      if (window.ARCADE_HUB && ARCADE_HUB.ensureAccountAllowed && !ARCADE_HUB.ensureAccountAllowed()) return;
      try { BILIBA_CORE.joinPartyRoom(b.dataset.hxJoin); } catch (_) {}
      if (window.ARCADE_HUB && ARCADE_HUB.refreshPartyUI) ARCADE_HUB.refreshPartyUI();
      setTab('salon');
    });
    box.querySelectorAll('[data-hx-del]').forEach(b => b.onclick = () => removeFriend(b.dataset.hxDel));
  }
  function decorateOnline() {
    const list = $('hubOnlineUsersList'); if (!list) return;
    const f = friends(); const users = online();
    list.querySelectorAll('.hub-online-row').forEach((row, i) => {
      if (row.querySelector('.hx-add')) return;
      const btn = row.querySelector('[data-inv-sid]');
      const u = btn ? users.find(x => x.sid === btn.dataset.invSid) : null;
      if (!u || !u.key || u.isGuest || u.isMe || f[u.key]) return;
      const add = document.createElement('button'); add.type = 'button'; add.className = 'hub-invite-btn hx-add'; add.textContent = '➕'; add.title = `Ajouter ${u.name} à mes amis`;
      add.onclick = () => addFriend(u.key, u.name);
      const meta = row.querySelector('.hub-online-meta'); if (meta) meta.insertBefore(add, meta.firstChild);
    });
  }
  function addByName() {
    const inp = $('hxFriendInput'); if (!inp) return;
    const raw = inp.value.trim(); if (!raw) return;
    const key = window.ACCOUNTS ? ACCOUNTS.normKey(raw) : raw.toLowerCase();
    const a = window.ACCOUNTS && ACCOUNTS.db && ACCOUNTS.db.accounts ? ACCOUNTS.db.accounts[key] : null;
    if (!a) { toast(`Aucun compte « ${raw} ».`, 'warn'); return; }
    inp.value = ''; addFriend(key, a.name);
  }

  /* ---------------- Téléphone : barre d'onglets ---------------- */
  const MQ = window.matchMedia ? window.matchMedia('(max-width: 760px)') : { matches: false, addEventListener() {} };
  let tab = lsGet(LS_TAB, 'games');
  function setTab(t) {
    const hub = $('gameHub'); if (!hub) return;
    if (t === 'account') { const p = $('hubAcctPill'); if (p) p.click(); return; }
    tab = (t === 'salon' || t === 'ranks') ? t : 'games'; lsSet(LS_TAB, tab);
    hub.classList.toggle('hx-tab-salon', tab === 'salon');
    if (H().setView) H().setView(tab === 'ranks' ? 'ranks' : 'games');
    document.querySelectorAll('#hxTabs [data-hx-tab]').forEach(b => { const on = b.dataset.hxTab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    if (MQ.matches) window.scrollTo({ top: 0 });
  }
  function updateTabs() {
    const hub = $('gameHub'); if (!hub) return;
    hub.classList.toggle('hx-mobile', !!MQ.matches);
    // Thème : icône seule sur téléphone (« ☀ Clair » → « ☀ »).
    document.querySelectorAll('#gameHub .ap-theme-opt').forEach(b => {
      if (!b.dataset.hxTxt) b.dataset.hxTxt = b.textContent;
      const t = MQ.matches ? b.dataset.hxTxt.trim().split(/\s+/)[0] : b.dataset.hxTxt;
      if (b.textContent !== t) b.textContent = t;
    });
    const badge = $('hxSalonBadge');
    if (badge) {
      const p = (window.BILIBA_CORE && BILIBA_CORE.getPartyState) ? BILIBA_CORE.getPartyState() : null;
      const n = p && p.role !== 'SOLO' ? (p.players || []).length : 0;
      badge.textContent = n ? String(n) : ''; badge.style.display = n ? '' : 'none';
    }
    const acctLbl = $('hxAcctLbl'); const a = acc();
    if (acctLbl) acctLbl.textContent = a ? String(a.name).slice(0, 10) : 'Compte';
    // La vue Classement peut aussi être ouverte par les boutons d'origine.
    if (H().getView && MQ.matches) {
      const v = H().getView();
      const want = v === 'ranks' ? 'ranks' : (tab === 'salon' ? 'salon' : 'games');
      if (want !== tab) setTab(want);
    }
  }

  /* ---------------- Construction ---------------- */
  const CSS = `
  .hx-shelf{display:flex;gap:10px;overflow-x:auto;padding:2px 2px 8px;scrollbar-width:thin}
  .hx-mini{flex:0 0 150px;display:flex;flex-direction:column;border:2.5px solid var(--ap-line);border-radius:14px;overflow:hidden;background:var(--ap-card);cursor:pointer;padding:0;text-align:left;box-shadow:var(--ap-shadow-sm,0 3px 0 var(--ap-line))}
  .hx-mini:hover{transform:translate(-1px,-1px)}
  .hx-mini-art{display:block;height:62px;overflow:hidden;border-bottom:2px solid var(--ap-line)}
  .hx-mini-art svg{width:100%;height:100%;display:block}
  .hx-mini-name{display:block;padding:6px 9px;font-weight:800;font-size:12.5px;color:var(--ap-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ap-g-thumb{position:relative}
  .hx-star{position:absolute;top:6px;right:7px;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:17px;line-height:1;background:var(--ap-card);border:2px solid var(--ap-line);color:var(--ap-muted);cursor:pointer;z-index:2;opacity:.85}
  .hx-star.on{color:#f5b301;opacity:1}
  .hx-eye{right:41px;font-size:14px}
  .hx-eye.on{background:#fde68a;opacity:1}
  .ap-g-card .hx-hidden-tag{top:auto;bottom:6px}
  .hx-star:hover{opacity:1;transform:scale(1.08)}
  .hx-x{border:none;background:transparent;color:var(--ap-muted);cursor:pointer;font-size:13px;padding:2px 4px}
  .hx-x:hover{color:#dc2626}
  #hxTabs{display:none}
  @media (max-width: 760px){
    #gameHub.hx-mobile{padding-bottom:84px}
    #gameHub.hx-mobile .ap-nav-pills,#gameHub.hx-mobile #hubAcctPill,#gameHub.hx-mobile .ap-ver-tag{display:none}
    #gameHub.hx-mobile .ap-topbar{flex-wrap:nowrap;gap:8px}
    #gameHub.hx-mobile .ap-top-left,#gameHub.hx-mobile .ap-top-right{flex-wrap:nowrap;gap:6px}
    #gameHub.hx-mobile .ap-theme-opt{padding:5px 9px}
    #gameHub.hx-mobile:not(.hx-tab-salon) .ap-right-col{display:none}
    #gameHub.hx-mobile.hx-tab-salon .ap-left-col{display:none}
    #gameHub.hx-mobile .hub-strip{font-size:12.5px}
    #hxTabs{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:900;background:var(--ap-card);border-top:2.5px solid var(--ap-line);padding:6px 6px calc(6px + env(safe-area-inset-bottom));gap:4px;justify-content:space-around}
    #hxTabs button{flex:1;display:flex;flex-direction:column;align-items:center;gap:1px;border:none;background:transparent;border-radius:12px;padding:6px 2px;font-family:var(--ap-font-sans);font-size:11px;font-weight:800;color:var(--ap-muted);cursor:pointer;position:relative}
    #hxTabs button .ic{font-size:20px;line-height:1.1}
    #hxTabs button.on{background:var(--ap-pill-active-bg);color:var(--ap-pill-active-fg)}
    #hxSalonBadge{position:absolute;top:2px;right:calc(50% - 22px);min-width:17px;height:17px;border-radius:9px;background:#ef4444;color:#fff;font-size:10.5px;line-height:17px;padding:0 4px}
  }`;

  function build() {
    const hub = $('gameHub'); const grid = $('hubGamesGrid');
    if (!hub || !grid || $('hxTabs')) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    // Étagère favoris / récents, juste avant la grille des jeux
    const shelf = document.createElement('div'); shelf.id = 'hubFavShelf'; shelf.style.display = 'none';
    const gridWrap = grid.parentElement; gridWrap.parentElement.insertBefore(shelf, gridWrap);
    // Boîte Amis, juste avant « Personnes connectées »
    const onl = $('hubOnlineUsersWrap');
    if (onl) {
      const fb = document.createElement('div'); fb.className = 'ap-box'; fb.id = 'hxFriendsWrap';
      fb.innerHTML = `<div class="ap-box-head"><span class="ap-box-title">👫 Amis</span><span class="ap-chip" id="hxFriendsCount">0 / 0</span></div>
        <div id="hxFriendsList" class="hub-online-list"></div>
        <div class="hub-row"><input id="hxFriendInput" class="hub-input" type="text" maxlength="16" placeholder="Ajouter par pseudo…" style="height:32px;font-size:12px;flex:1" /><button type="button" id="hxFriendAddBtn" class="hub-btn-ghost" style="height:32px;padding:0 10px">➕</button></div>`;
      onl.parentElement.insertBefore(fb, onl);
      $('hxFriendAddBtn').onclick = addByName;
      $('hxFriendInput').onkeydown = e => { if (e.key === 'Enter') addByName(); };
    }
    // Barre d'onglets (téléphone)
    const bar = document.createElement('nav'); bar.id = 'hxTabs'; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Navigation');
    bar.innerHTML = `<button type="button" data-hx-tab="games" role="tab"><span class="ic">🎮</span>Jeux</button>
      <button type="button" data-hx-tab="salon" role="tab"><span class="ic">👥</span>Salon<span id="hxSalonBadge" style="display:none"></span></button>
      <button type="button" data-hx-tab="ranks" role="tab"><span class="ic">🏆</span>Classement</button>
      <button type="button" data-hx-tab="account"><span class="ic">👤</span><span id="hxAcctLbl">Compte</span></button>`;
    hub.appendChild(bar);
    bar.querySelectorAll('[data-hx-tab]').forEach(b => b.onclick = () => setTab(b.dataset.hxTab));
    // « + Salon » / création ou entrée dans un salon : on montre l'onglet Salon sur téléphone.
    ['hubSpotQuickHostBtn', 'hubCreateRoomBtn', 'hubJoinRoomBtn'].forEach(id => { const b = $(id); if (b) b.addEventListener('click', () => { if (MQ.matches) setTimeout(() => setTab('salon'), 50); }); });

    new MutationObserver(decorateGrid).observe(grid, { childList: true });
    const ol = $('hubOnlineUsersList'); if (ol) new MutationObserver(() => { decorateOnline(); renderFriends(); }).observe(ol, { childList: true });
    if (MQ.addEventListener) MQ.addEventListener('change', () => { updateTabs(); setTab(tab); });
    decorateGrid(); renderShelf(); renderFriends(); decorateOnline(); updateTabs(); setTab(MQ.matches ? tab : 'games');
    setInterval(() => { updateTabs(); renderFriends(); }, 4000);
    if (window.ACCOUNTS && ACCOUNTS.onRender) ACCOUNTS.onRender(() => { renderShelf(); decorateGrid(); renderFriends(); updateTabs(); });
  }
  window.BILIBA_HUB_EXTRAS = { setTab, toggleFav, addFriend, removeFriend, favs, recents, friends };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
