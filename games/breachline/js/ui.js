// Menus: play, lobby, inventory, cases, profile, settings, pause, results
(function (BL) {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ui = {};
  BL.ui = ui;

  const sel = { mode: 'comp', map: 'sandfort', bots: true, botLevel: 2, infiniteMoney: false, friendlyFire: false, side: 'CT', freeze: 10, aimWeapon: 'ravager' };
  try { Object.assign(sel, JSON.parse(localStorage.getItem('breachline.sel') || '{}')); } catch (e) { /* ignore */ }
  const saveSel = () => { try { localStorage.setItem('breachline.sel', JSON.stringify(sel)); } catch (e) { /* ignore */ } };

  // ------------------------------------------------------------ navigation
  ui.show = function (screen) {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'scr-' + screen));
    document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === screen));
    ui.current = screen;
    if (screen === 'play') ui.renderPlay();
    if (screen === 'inventory') ui.renderInventory();
    if (screen === 'profile') ui.renderProfile();
    if (screen === 'settings') ui.renderSettings();
    if (screen === 'lobby') ui.renderLobby();
    if (screen !== 'inventory') ui.stopPreview();
  };

  ui.refresh = function () {
    const p = BL.profile;
    $('top-name').textContent = p.name;
    $('top-level').textContent = 'LVL ' + p.level;
    $('top-credits').textContent = p.credits.toLocaleString() + ' cr';
    const r = BL.rankFor(p.rating.comp);
    $('top-rank').textContent = r.name; $('top-rank').style.color = r.color;
    $('top-xp').style.width = Math.round(p.xp / BL.xpNeeded() * 100) + '%';
    if (ui.current && ui.current !== 'lobby') ui.show(ui.current);
  };

  // ------------------------------------------------------------ play
  ui.renderPlay = function () {
    const modes = ['comp', 'wingman', 'duel', 'casual', 'dm', 'aim'];
    const blurbs = { comp: 'MR24 · first to 13 · full economy', wingman: '2v2 on compact maps · first to 9', duel: 'One on one · first to 9 · no charge', casual: 'Relaxed 5v5 · first to 9', dm: 'Free-for-all · instant respawn · free guns', aim: 'Target drills and passive bots' };
    $('mode-list').innerHTML = modes.map(m => {
      const md = BL.MODES[m];
      const rk = md.ranked ? BL.rankFor(BL.profile.rating[md.ranked]) : null;
      return '<button class="mode-card' + (sel.mode === m ? ' on' : '') + '" data-mode="' + m + '"><b>' + md.name + '</b><span>' + blurbs[m] + '</span>' + (rk ? '<em style="color:' + rk.color + '">' + rk.name + ' · ' + BL.profile.rating[md.ranked] + '</em>' : '') + '</button>';
    }).join('');
    const md = BL.MODES[sel.mode];
    if (!md.maps.includes(sel.map)) sel.map = md.maps[0];
    $('map-list').innerHTML = md.maps.map(id => {
      const m = BL.MAPS[id];
      return '<button class="map-card' + (sel.map === id ? ' on' : '') + '" data-map="' + id + '"><canvas data-mini="' + id + '" width="120" height="90"></canvas><b>' + m.name + '</b><span>' + esc(m.desc) + '</span></button>';
    }).join('');
    document.querySelectorAll('[data-mini]').forEach(c => drawMini(c, c.dataset.mini));
    const opts = [];
    if (!md.aim) {
      opts.push(toggle('bots', 'Bots', sel.bots));
      opts.push(select('botLevel', 'Bot difficulty', sel.botLevel, [[1, 'Easy'], [2, 'Normal'], [3, 'Hard'], [4, 'Expert']]));
    }
    if (!md.ffa && !md.aim) {
      opts.push(toggle('infiniteMoney', 'Unlimited money', sel.infiniteMoney));
      opts.push(toggle('friendlyFire', 'Friendly fire', sel.friendlyFire));
      opts.push(select('side', 'Your side', sel.side, [['CT', 'Wardens (defend)'], ['T', 'Raiders (attack)'], ['R', 'Random']]));
      opts.push(select('freeze', 'Buy / freeze time', sel.freeze, [[5, '5 s'], [10, '10 s'], [15, '15 s'], [20, '20 s']]));
    }
    if (md.aim) opts.push(select('aimWeapon', 'Weapon', sel.aimWeapon, ['ravager', 'sentinel', 'longbow', 'kestrel', 'hammer', 'p9', 'wasp'].map(w => [w, BL.WEAPONS[w].name])));
    $('play-opts').innerHTML = opts.join('');
    $('btn-lobby-create').style.display = md.aim ? 'none' : '';
  };
  function toggle(k, label, v) { return '<label class="opt"><span>' + label + '</span><input type="checkbox" data-opt="' + k + '"' + (v ? ' checked' : '') + '><i class="sw"></i></label>'; }
  function select(k, label, v, list) { return '<label class="opt"><span>' + label + '</span><select data-opt="' + k + '">' + list.map(([a, b]) => '<option value="' + a + '"' + (String(a) === String(v) ? ' selected' : '') + '>' + esc(b) + '</option>').join('') + '</select></label>'; }

  function drawMini(c, id) {
    const m = BL.MAPS[id], g = c.getContext('2d');
    const W = Math.max(...m.grid.map(r => r.length)), H = m.grid.length;
    const s = Math.min(c.width / W, c.height / H);
    const ox = (c.width - W * s) / 2, oy = (c.height - H * s) / 2;
    const th = BL.THEMES[m.theme];
    g.fillStyle = th.wall2; g.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ch = m.grid[y][x];
      if (ch === '#') continue;
      g.fillStyle = ch === 'A' || ch === 'B' ? '#c84a3c' : ch === 'T' ? '#e0a03a' : ch === 'D' ? '#5aa0e6' : ch === 'R' ? '#ff6b6b' : 'cCh'.includes(ch) ? th.crate : th.floor;
      g.fillRect(ox + x * s, oy + y * s, s + 0.3, s + 0.3);
    }
  }

  ui.buildRoster = function (settings, members) {
    const md = BL.MODES[settings.mode];
    const roster = [];
    let botI = 0;
    const lvl = +settings.botLevel || 2;
    if (md.aim) {
      roster.push({ id: BL.profile.id, name: BL.profile.name, team: 'CT' });
      if (!BL.MAPS[settings.map].grid.join('').includes('R')) for (let i = 0; i < 4; i++) roster.push({ id: 'bot' + i, name: BL.botName(i), team: 'T', bot: true, level: 1 });
      return roster;
    }
    members.forEach(m => roster.push({ id: m.id, name: m.name, team: m.team, level: m.level }));
    if (settings.bots !== false) {
      if (md.ffa) { while (roster.length < Math.max(md.teamSize, 2)) roster.push({ id: 'bot' + botI, name: BL.botName(botI++), team: 'T', bot: true, level: lvl }); }
      else for (const team of ['T', 'CT']) { while (roster.filter(r => r.team === team).length < md.teamSize) roster.push({ id: 'bot' + botI, name: BL.botName(botI++), team, bot: true, level: lvl }); }
    }
    return roster;
  };

  ui.startOffline = function () {
    const side = sel.side === 'R' ? (Math.random() < 0.5 ? 'T' : 'CT') : sel.side;
    const settings = Object.assign({}, sel);
    const roster = ui.buildRoster(settings, [{ id: BL.profile.id, name: BL.profile.name, team: side, level: BL.profile.level }]);
    const md = BL.MODES[sel.mode];
    if (!md.aim && !md.ffa && roster.filter(r => r.team !== side).length === 0) { toast('Turn bots on to play offline — or create a lobby to play with friends.'); return; }
    if (md.ffa && roster.length < 2) { toast('Turn bots on to play Deathmatch offline.'); return; }
    ui.startMatch({ mode: sel.mode, map: sel.map, roster, settings, host: true, online: false });
  };

  // ------------------------------------------------------------ lobby
  ui.createLobby = function (s) {
    const settings = Object.assign({ mode: sel.mode === 'aim' ? 'comp' : sel.mode, map: sel.map, bots: sel.bots, botLevel: sel.botLevel, infiniteMoney: sel.infiniteMoney, friendlyFire: sel.friendlyFire, freeze: sel.freeze }, s || {});
    if (!BL.MODES[settings.mode].maps.includes(settings.map)) settings.map = BL.MODES[settings.mode].maps[0];
    BL.net.createLobby({ settings });
    ui.chatLog = [];
    ui.show('lobby');
  };
  ui.joinLobby = function (code) {
    code = String(code || $('join-code').value || '').trim().toUpperCase();
    if (code.length < 4) { toast('Enter a lobby code'); return; }
    BL.net.joinLobby(code);
    ui.chatLog = [];
    ui.show('lobby');
  };
  ui.leaveLobby = function () { BL.net.leave(); ui.show('play'); };

  ui.renderLobby = function () {
    const n = BL.net, L = n.lobby;
    if (!L) { ui.show('play'); return; }
    const host = n.isHost;
    $('lobby-code').textContent = L.code;
    $('lobby-transport').textContent = { local: 'Local link (same browser tabs)', hub: 'Hub relay', ws: 'Online relay server' }[n.t ? n.t.name : 'local'];
    if (L.pending) { $('lobby-body').innerHTML = '<p class="muted">Connecting to lobby ' + esc(L.code) + '…</p>'; return; }
    const s = L.settings, md = BL.MODES[s.mode] || BL.MODES.comp;
    const team = t => L.members.filter(m => m.team === t).map(m => '<li><b>' + esc(m.name) + '</b>' + (m.id === L.host ? ' <small>HOST</small>' : '') + (m.id === BL.profile.id ? ' <small>YOU</small>' : '') + '<span class="rdy ' + (m.ready || m.id === L.host ? 'y' : '') + '">' + (m.ready || m.id === L.host ? 'Ready' : 'Not ready') + '</span>' + (host && m.id !== BL.profile.id ? '<button class="mini" data-kick="' + esc(m.id) + '">Kick</button>' : '') + (host ? '<button class="mini" data-swap="' + esc(m.id) + '">Swap</button>' : '') + '</li>').join('') || '<li class="muted">Empty — bots will fill' + '</li>';
    const disabled = host ? '' : ' disabled';
    const me = L.members.find(m => m.id === BL.profile.id) || {};
    $('lobby-body').innerHTML =
      '<div class="lobby-teams">' +
      (md.ffa ? '<div class="lt"><h4>Players</h4><ul>' + L.members.map(m => '<li><b>' + esc(m.name) + '</b></li>').join('') + '</ul></div>' :
        '<div class="lt ct"><h4>' + BL.TEAMS.CT.name + '</h4><ul>' + team('CT') + '</ul></div><div class="lt t"><h4>' + BL.TEAMS.T.name + '</h4><ul>' + team('T') + '</ul></div>') +
      '</div>' +
      '<div class="lobby-settings">' +
      '<label class="opt"><span>Mode</span><select data-lset="mode"' + disabled + '>' + ['comp', 'wingman', 'duel', 'casual', 'dm'].map(m => '<option value="' + m + '"' + (s.mode === m ? ' selected' : '') + '>' + BL.MODES[m].name + '</option>').join('') + '</select></label>' +
      '<label class="opt"><span>Map</span><select data-lset="map"' + disabled + '>' + md.maps.map(m => '<option value="' + m + '"' + (s.map === m ? ' selected' : '') + '>' + BL.MAPS[m].name + '</option>').join('') + '</select></label>' +
      '<label class="opt"><span>Fill with bots</span><input type="checkbox" data-lset="bots"' + (s.bots ? ' checked' : '') + disabled + '><i class="sw"></i></label>' +
      '<label class="opt"><span>Bot difficulty</span><select data-lset="botLevel"' + disabled + '>' + [[1, 'Easy'], [2, 'Normal'], [3, 'Hard'], [4, 'Expert']].map(([v, l]) => '<option value="' + v + '"' + (+s.botLevel === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
      '<label class="opt"><span>Unlimited money</span><input type="checkbox" data-lset="infiniteMoney"' + (s.infiniteMoney ? ' checked' : '') + disabled + '><i class="sw"></i></label>' +
      '<label class="opt"><span>Friendly fire</span><input type="checkbox" data-lset="friendlyFire"' + (s.friendlyFire ? ' checked' : '') + disabled + '><i class="sw"></i></label>' +
      '</div>' +
      '<div class="lobby-actions">' +
      (md.ffa ? '' : '<button class="btn ghost" id="btn-switch-team">Switch to ' + (me.team === 'T' ? BL.TEAMS.CT.name : BL.TEAMS.T.name) + '</button>') +
      (host ? '<button class="btn primary" id="btn-lobby-start">Start match</button>' : '<button class="btn primary" id="btn-ready">' + (me.ready ? 'Unready' : 'Ready') + '</button>') +
      '</div>';
    renderChat();
  };
  function renderChat() {
    const el = $('lobby-chat-log'); if (!el) return;
    el.innerHTML = (ui.chatLog || []).map(c => '<div><b>' + esc(c.name) + ':</b> ' + esc(c.text) + '</div>').join('');
    el.scrollTop = el.scrollHeight;
  }

  ui.hostStart = function () {
    const L = BL.net.lobby;
    const settings = Object.assign({}, L.settings);
    const roster = ui.buildRoster(settings, L.members);
    const md = BL.MODES[settings.mode];
    if (!md.ffa && (!roster.some(r => r.team === 'T') || !roster.some(r => r.team === 'CT'))) { toast('Both teams need at least one player — turn on bot fill or move a player.'); return; }
    if (md.ffa && roster.length < 2) { toast('Need at least 2 players for Deathmatch — enable bot fill.'); return; }
    const cfg = { mode: settings.mode, map: settings.map, roster, settings, hostId: BL.profile.id, online: true };
    BL.net.startMatch(cfg);
    ui.startMatch(Object.assign({}, cfg, { host: true }));
  };

  // network lobby events
  BL.net.on('lobby-update', () => { if (ui.current === 'lobby') ui.renderLobby(); });
  BL.net.on('lobby-chat', c => { (ui.chatLog = ui.chatLog || []).push(c); if (ui.chatLog.length > 60) ui.chatLog.shift(); renderChat(); });
  BL.net.on('lobby-timeout', () => { toast('No lobby found with that code. Check the code — local links only work between tabs of the same browser.'); BL.net.leave(); ui.show('play'); });
  BL.net.on('kicked', () => { toast('You were removed from the lobby'); ui.show('play'); });
  BL.net.on('host-left', () => { if (!BL.game) { toast('The host closed the lobby'); ui.show('play'); } });
  BL.net.on('match-start', cfg => { ui.startMatch(Object.assign({}, cfg, { host: false })); });
  BL.net.onHubJoin = code => ui.joinLobby(code);

  // ------------------------------------------------------------ match lifecycle
  ui.startMatch = function (cfg) {
    BL.audio.init();
    if (BL.game) BL.game.dispose();
    document.body.classList.add('in-game');
    $('menu').classList.add('hidden');
    $('results').classList.remove('show');
    $('loading').classList.add('show');
    setTimeout(() => {
      try {
        const m = new BL.Match(cfg);
        m.resize(innerWidth, innerHeight);
        $('loading').classList.remove('show');
        BL.input.enabled = true;
        ui.lockPointer();
        ui.enterFullscreen();
      } catch (err) {
        console.error(err);
        $('loading').classList.remove('show');
        toast('Could not start the match: ' + err.message);
        ui.leaveMatch();
      }
    }, 30);
  };

  ui.lockPointer = function () {
    const c = $('game');
    const plain = () => { try { const q = c.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch (e) { /* refused */ } };
    try { const p = c.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(err => { if (err && err.name === 'NotSupportedError') plain(); }); } catch (e) { plain(); }
  };
  ui.enterFullscreen = function () {
    if (!BL.settings.keyboardLock) return;
    const el = document.documentElement;
    if (document.fullscreenElement || !el.requestFullscreen) return;
    el.requestFullscreen().then(() => {
      if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyG', 'KeyB', 'KeyT', 'KeyN', 'KeyP', 'Tab', 'ControlLeft', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Space']).catch(() => {});
    }).catch(() => {});
  };

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === $('game');
    BL.input.locked = locked;
    if (!BL.game || BL.game.over) return;
    if (locked) { $('pause').classList.remove('show'); BL.game.menuOpen = false; }
    else if (!$('buy-menu').classList.contains('show')) { $('pause').classList.add('show'); BL.game.menuOpen = true; BL.input.reset(); }
  });
  document.addEventListener('pointerlockerror', () => { if (BL.game && !BL.game.over) { $('pause').classList.add('show'); BL.game.menuOpen = true; } });
  $('game') && $('game').addEventListener('click', () => { if (BL.game && !BL.game.over && !BL.input.locked) ui.resume(); });

  ui.resume = function () {
    $('pause').classList.remove('show');
    $('settings-overlay').classList.remove('show');
    if (BL.game) BL.game.menuOpen = false;
    ui.lockPointer();
  };

  ui.toggleBuy = function (open) {
    const g = BL.game; if (!g || g.over) return;
    const el = $('buy-menu');
    const show = open == null ? !el.classList.contains('show') : open;
    if (show && (!g.canBuy(g.me) || !g.me.alive || g.mode.aim)) { BL.audio.play('ui', 'deny'); return; }
    el.classList.toggle('show', show);
    g.menuOpen = show;
    if (show) { document.exitPointerLock && document.exitPointerLock(); g.renderBuyMenu(); }
    else ui.lockPointer();
  };

  ui.leaveMatch = function () {
    const g = BL.game;
    if (g && !g.over && !g.mode.aim && g.roundNum > 2) {
      // leaving early counts as a loss for ranked modes
      const md = g.mode;
      if (md.ranked) { BL.profile.rating[md.ranked] = Math.max(0, BL.profile.rating[md.ranked] - 25); BL.profile.stats.losses++; BL.profile.stats.matches++; BL.saveProfile(); }
    }
    if (g) g.dispose();
    BL.input.enabled = false; BL.input.reset();
    if (document.pointerLockElement) document.exitPointerLock();
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    document.body.classList.remove('in-game');
    $('pause').classList.remove('show'); $('buy-menu').classList.remove('show'); $('settings-overlay').classList.remove('show');
    $('results').classList.remove('show');
    $('menu').classList.remove('hidden');
    ui.refresh();
    ui.show(BL.net.lobby ? 'lobby' : 'play');
  };

  ui.matchEnded = function (m) {
    BL.input.enabled = false;
    if (document.pointerLockElement) document.exitPointerLock();
    $('pause').classList.remove('show'); $('buy-menu').classList.remove('show');
    const r = m.results(), p = BL.profile, st = p.stats, s = m.stats;
    // aggregate stats
    st.kills += s.kills; st.deaths += s.deaths; st.assists += s.assists; st.hsKills += s.hsKills;
    st.shots += s.shots; st.hits += s.hits; st.damage += s.damage; st.mvps += s.mvps;
    st.plants += s.plants; st.defuses += s.defuses; st.knifeKills += s.knifeKills; st.noscopes += s.noscopes;
    st.aces += s.aces; st.clutches += s.clutches; st.roundsWon += s.roundsWon; st.rounds += Math.max(0, m.roundNum - 1);
    if (s.maxMoney) st.maxedMoney = 1;
    let ratingDelta = 0, xp = 0, credits = 0;
    if (r.result === 'practice') {
      st.aimBest = Math.max(st.aimBest, m.aimRange ? s.aimScore : 0);
      xp = 100 + s.aimHits * 2; credits = 20;
    } else {
      st.matches++;
      if (r.result === 'win') st.wins++; else if (r.result === 'loss') st.losses++; else st.draws++;
      const md = m.mode;
      const pm = p.perMode[md.id] = p.perMode[md.id] || { matches: 0, wins: 0, kills: 0, deaths: 0 };
      pm.matches++; if (r.result === 'win') pm.wins++; pm.kills += s.kills; pm.deaths += s.deaths;
      if (md.ranked) {
        const kd = (s.kills + 1) / (s.deaths + 1);
        const perf = Math.max(-6, Math.min(8, Math.round((kd - 1) * 5)));
        ratingDelta = r.result === 'win' ? 24 + perf : r.result === 'loss' ? -20 + perf : perf;
        if (p.ratingMatches[md.ranked] < 5) ratingDelta = Math.round(ratingDelta * 2); // placement
        p.rating[md.ranked] = Math.max(0, p.rating[md.ranked] + ratingDelta * 10);
        p.ratingMatches[md.ranked]++;
      }
      xp = 200 + s.kills * 30 + s.roundsWon * 60 + (r.result === 'win' ? 400 : 0) + s.mvps * 50;
      credits = 50 + s.kills * 5 + (r.result === 'win' ? 120 : 0);
    }
    p.credits += credits;
    const levels = BL.addXP(xp);
    let drop = null;
    if (r.result !== 'practice' && Math.random() < 0.35) { p.cases++; drop = true; }
    p.history.unshift({ t: Date.now(), mode: m.mode.id, map: m.world.map.id, result: r.result, k: r.k, d: r.d, a: r.a, score: r.score, team: r.team, rd: ratingDelta * 10, aim: m.mode.aim ? s.aimScore : undefined });
    p.history = p.history.slice(0, 30);
    BL.saveProfile();
    const ach = BL.checkAchievements();
    // render results
    const titles = { win: 'Victory', loss: 'Defeat', draw: 'Draw', practice: 'Drill complete' };
    const el = $('results');
    const rk = m.mode.ranked ? BL.rankFor(p.rating[m.mode.ranked]) : null;
    el.innerHTML = '<div class="res-card ' + r.result + '"><h1>' + titles[r.result] + '</h1>' +
      (m.mode.aim ? '<div class="res-score"><b>' + s.aimScore + '</b><span>points · ' + s.aimHits + ' hits · ' + (s.aimShots ? Math.round(s.aimHits / s.aimShots * 100) : 0) + '% accuracy</span></div>' :
        m.ffa ? '<div class="res-score"><b>' + r.k + '</b><span>kills</span></div>' :
          '<div class="res-score"><b class="t-' + r.team + '">' + r.score[r.team] + '</b><i>:</i><b>' + r.score[r.team === 'T' ? 'CT' : 'T'] + '</b></div>') +
      '<div class="res-stats">' + [['Kills', r.k], ['Deaths', r.d], ['Assists', r.a], ['K/D', (r.k / Math.max(1, r.d)).toFixed(2)], ['HS kills', r.hs], ['MVPs', r.mvps], ['ADR', r.adr]].map(([a, b]) => '<div><span>' + a + '</span><b>' + b + '</b></div>').join('') + '</div>' +
      '<div class="res-rewards">' +
      (rk ? '<div><span>Rank</span><b style="color:' + rk.color + '">' + rk.name + '</b><small>' + p.rating[m.mode.ranked] + ' (' + (ratingDelta >= 0 ? '+' : '') + ratingDelta * 10 + ')</small></div>' : '') +
      '<div><span>XP</span><b>+' + xp + '</b><small>' + (levels.length ? 'Level up! ' + p.level : 'Level ' + p.level) + '</small></div>' +
      '<div><span>Credits</span><b>+' + credits + '</b><small>' + p.credits + ' total</small></div>' +
      (drop || levels.length ? '<div class="drop"><span>Drop</span><b>' + (levels.length + (drop ? 1 : 0)) + ' case' + (levels.length + (drop ? 1 : 0) > 1 ? 's' : '') + '</b><small>Open in Inventory</small></div>' : '') +
      '</div>' +
      (ach.length ? '<div class="res-ach">' + ach.map(a => '<div>🏆 <b>' + esc(a.name) + '</b> — ' + esc(a.desc) + '</div>').join('') + '</div>' : '') +
      '<div class="res-actions"><button class="btn primary" id="btn-res-continue">Continue</button></div></div>';
    el.classList.add('show');
    BL.audio.play('ui', r.result === 'loss' ? 'lose' : 'win');
  };

  // ------------------------------------------------------------ inventory
  let invTab = 'all', invSel = null, preview = null;
  ui.renderInventory = function () {
    const p = BL.profile;
    $('inv-credits').textContent = p.credits.toLocaleString() + ' credits · ' + p.cases + ' free case' + (p.cases === 1 ? '' : 's');
    const items = p.inventory.map(id => BL.SKINS[id]).filter(Boolean).filter(s => invTab === 'all' || (invTab === 'knife' && s.item === 'knife') || (invTab === 'glove' && s.item === 'glove') || (invTab === 'gun' && s.item !== 'knife' && s.item !== 'glove'));
    items.sort((a, b) => b.rarity - a.rarity);
    const isEq = s => s.item === 'knife' ? p.equipped.knife === s.id : s.item === 'glove' ? p.equipped.glove === s.id : p.equipped[s.item] === s.id;
    $('inv-grid').innerHTML = items.map(s => {
      const label = s.item === 'knife' ? BL.KNIVES[s.knife].name : s.item === 'glove' ? BL.GLOVES[s.glove].name : BL.WEAPONS[s.item].name;
      return '<button class="inv-item' + (invSel === s.id ? ' sel' : '') + (isEq(s) ? ' eq' : '') + '" data-inv="' + s.id + '" style="--rar:' + BL.RARITY[s.rarity].color + '"><canvas data-swatch="' + s.id + '" width="96" height="60"></canvas><b>' + esc(label) + '</b><span>' + esc(s.name) + '</span>' + (isEq(s) ? '<em>Equipped</em>' : '') + '</button>';
    }).join('') || '<p class="muted">No items here yet. Open a case!</p>';
    document.querySelectorAll('[data-swatch]').forEach(c => { const g = c.getContext('2d'); g.drawImage(BL.skinCanvas(BL.SKINS[c.dataset.swatch], 128), 0, 0, 96, 60); });
    $('case-list').innerHTML = BL.CASES.map(c => '<div class="case" style="--cc:' + c.color + '"><div class="case-box"></div><b>' + c.name + '</b><button class="btn" data-case="' + c.id + '">' + (p.cases > 0 ? 'Open (free)' : 'Open · ' + c.price + ' cr') + '</button></div>').join('');
    ui.renderInvDetail();
  };
  ui.renderInvDetail = function () {
    const s = invSel && BL.SKINS[invSel];
    const d = $('inv-detail');
    if (!s) { d.innerHTML = '<p class="muted">Select an item to preview and equip it.</p>'; ui.stopPreview(); return; }
    const label = s.item === 'knife' ? BL.KNIVES[s.knife].name : s.item === 'glove' ? BL.GLOVES[s.glove].name : BL.WEAPONS[s.item].name;
    const p = BL.profile;
    const eq = s.item === 'knife' ? p.equipped.knife === s.id : s.item === 'glove' ? p.equipped.glove === s.id : p.equipped[s.item] === s.id;
    d.innerHTML = '<canvas id="preview3d"></canvas><h3 style="color:' + BL.RARITY[s.rarity].color + '">' + esc(label) + ' | ' + esc(s.name) + '</h3><p class="muted">' + BL.RARITY[s.rarity].name + ' · ' + s.pattern + ' finish</p>' +
      '<button class="btn primary" data-equip="' + s.id + '">' + (eq ? 'Unequip' : 'Equip') + '</button>';
    ui.startPreview(s);
  };
  ui.startPreview = function (s) {
    ui.stopPreview();
    const c = $('preview3d'); if (!c) return;
    const w = c.clientWidth || 320, h = 200;
    const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio)); r.setSize(w, h, false);
    r.outputEncoding = THREE.sRGBEncoding;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xffffff, 0x333333, 1.1));
    const dl = new THREE.DirectionalLight(0xffffff, 1); dl.position.set(1, 2, 2); sc.add(dl);
    const cam = new THREE.PerspectiveCamera(35, w / h, 0.01, 10);
    let obj;
    if (s.item === 'knife') { obj = BL.models.buildKnife(s.knife, s.pattern === 'steel' ? null : s); obj.scale.setScalar(4); cam.position.set(0, 0, 1.4); }
    else if (s.item === 'glove') { obj = BL.models.buildArm(s, 0x444a52, s.glove); obj.scale.setScalar(4); cam.position.set(0, 0, 1.6); }
    else { obj = BL.models.buildGun(s.item, s).group; obj.scale.setScalar(2.2); cam.position.set(0, 0, 2.2); }
    const holder = new THREE.Group(); holder.add(obj); sc.add(holder);
    const box = new THREE.Box3().setFromObject(obj); const ctr = box.getCenter(new THREE.Vector3()); obj.position.sub(ctr);
    holder.rotation.y = Math.PI / 2;
    let raf = 0, t0 = performance.now();
    const loop = () => { raf = requestAnimationFrame(loop); holder.rotation.y = Math.PI / 2 + Math.sin((performance.now() - t0) / 1600) * 0.9; holder.rotation.x = 0.15; r.render(sc, cam); };
    loop();
    preview = { r, stop: () => { cancelAnimationFrame(raf); r.dispose(); } };
  };
  ui.stopPreview = function () { if (preview) { preview.stop(); preview = null; } };

  ui.equip = function (id) {
    const s = BL.SKINS[id], p = BL.profile;
    const key = s.item === 'knife' ? 'knife' : s.item === 'glove' ? 'glove' : s.item;
    if (p.equipped[key] === id) { if (key === 'knife') p.equipped.knife = 'knife-combat:vanilla'; else if (key === 'glove') p.equipped.glove = 'glove-sport:field-issue'; else delete p.equipped[key]; }
    else p.equipped[key] = id;
    BL.saveProfile(); BL.audio.init(); BL.audio.play('ui', 'buy');
    ui.renderInventory();
  };

  ui.openCase = function (caseId) {
    const c = BL.CASES.find(x => x.id === caseId), p = BL.profile;
    if (p.cases > 0) p.cases--;
    else if (p.credits >= c.price) p.credits -= c.price;
    else { toast('Not enough credits — play matches to earn more.'); return; }
    BL.audio.init();
    const win = BL.rollCase(caseId);
    // reel
    const reel = [];
    for (let i = 0; i < 44; i++) reel.push(i === 38 ? win : BL.rollCase(caseId));
    const ov = $('case-overlay');
    ov.innerHTML = '<div class="reel-wrap"><div class="reel-marker"></div><div class="reel" id="reel">' + reel.map(s => '<div class="reel-item" style="--rar:' + BL.RARITY[s.rarity].color + '"><canvas width="110" height="70" data-rs="' + s.id + '"></canvas><b>' + esc(s.item === 'knife' ? '★ ' + BL.KNIVES[s.knife].name : s.item === 'glove' ? '★ ' + BL.GLOVES[s.glove].name : BL.WEAPONS[s.item].name) + '</b><span>' + esc(s.name) + '</span></div>').join('') + '</div></div><div id="case-result"></div>';
    ov.classList.add('show');
    ov.querySelectorAll('[data-rs]').forEach(cv => cv.getContext('2d').drawImage(BL.skinCanvas(BL.SKINS[cv.dataset.rs], 128), 0, 0, 110, 70));
    const el = $('reel');
    const itemW = 130;
    const target = 38 * itemW - (ov.querySelector('.reel-wrap').clientWidth / 2) + itemW / 2 + (Math.random() - 0.5) * 80;
    el.style.transform = 'translateX(0)';
    let last = 0;
    const t0 = performance.now(), dur = 5200;
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / dur);
      const e = 1 - Math.pow(1 - k, 4);
      const x = target * e;
      el.style.transform = 'translateX(' + (-x) + 'px)';
      const idx = Math.floor(x / itemW); if (idx !== last) { last = idx; BL.audio.play('ui', 'tick'); }
      if (k < 1) requestAnimationFrame(tick);
      else {
        if (!p.inventory.includes(win.id)) p.inventory.push(win.id);
        else p.credits += 50 * (win.rarity + 1); // duplicate -> credits
        BL.saveProfile(); BL.checkAchievements();
        BL.audio.play('ui', 'reveal');
        const label = win.item === 'knife' ? '★ ' + BL.KNIVES[win.knife].name : win.item === 'glove' ? '★ ' + BL.GLOVES[win.glove].name : BL.WEAPONS[win.item].name;
        $('case-result').innerHTML = '<h2 style="color:' + BL.RARITY[win.rarity].color + '">' + esc(label) + ' | ' + esc(win.name) + '</h2><p>' + BL.RARITY[win.rarity].name + '</p><button class="btn primary" data-equip-close="' + win.id + '">Equip</button> <button class="btn" id="case-close">Close</button>';
        ui.refresh();
      }
    };
    requestAnimationFrame(tick);
  };

  // ------------------------------------------------------------ profile
  ui.renderProfile = function () {
    const p = BL.profile, s = p.stats;
    const kd = (s.kills / Math.max(1, s.deaths)).toFixed(2);
    const hs = s.kills ? Math.round(s.hsKills / s.kills * 100) : 0;
    const acc = s.shots ? Math.round(s.hits / s.shots * 100) : 0;
    const wr = s.matches ? Math.round(s.wins / s.matches * 100) : 0;
    const ranks = [['comp', 'Competitive'], ['wingman', 'Wingman'], ['duel', 'Duel']].map(([k, n]) => {
      const r = BL.rankFor(p.rating[k]); const next = BL.RANKS[BL.RANKS.indexOf(r) + 1];
      const prog = next ? Math.round((p.rating[k] - r.min) / (next.min - r.min) * 100) : 100;
      return '<div class="rank-card" style="--rc:' + r.color + '"><span>' + n + '</span><div class="rank-badge"><svg viewBox="0 0 60 60"><path d="M30 4 54 16v18c0 12-10 20-24 24C16 54 6 46 6 34V16z" fill="none" stroke="currentColor" stroke-width="3"/><path d="M30 14 44 22v10c0 8-6 13-14 16-8-3-14-8-14-16V22z" fill="currentColor" opacity=".35"/></svg></div><b>' + r.name + '</b><small>' + p.rating[k].toLocaleString() + (p.ratingMatches[k] < 5 ? ' · placement ' + p.ratingMatches[k] + '/5' : '') + '</small><div class="bar"><i style="width:' + prog + '%"></i></div></div>';
    }).join('');
    const stat = (a, b) => '<div class="stat"><span>' + a + '</span><b>' + b + '</b></div>';
    const fav = Object.entries(p.weaponKills).sort((a, b) => b[1] - a[1])[0];
    $('profile-body').innerHTML =
      '<div class="prof-head"><div class="avatar">' + esc(p.name.slice(0, 2).toUpperCase()) + '</div><div><input id="prof-name" maxlength="20" value="' + esc(p.name) + '" aria-label="Player name"><div class="muted">Level ' + p.level + ' · ' + p.xp + ' / ' + BL.xpNeeded() + ' XP · ID ' + esc(p.id) + '</div><div class="bar xp"><i style="width:' + Math.round(p.xp / BL.xpNeeded() * 100) + '%"></i></div></div></div>' +
      '<div class="rank-row">' + ranks + '</div>' +
      '<h3>Career</h3><div class="stat-grid">' +
      stat('Kills', s.kills.toLocaleString()) + stat('Deaths', s.deaths.toLocaleString()) + stat('K/D ratio', kd) + stat('Assists', s.assists) +
      stat('Headshot %', hs + '%') + stat('Accuracy', acc + '%') + stat('Matches', s.matches) + stat('Win rate', wr + '%') +
      stat('Wins', s.wins) + stat('MVPs', s.mvps) + stat('Aces', s.aces) + stat('Clutches', s.clutches) +
      stat('Plants', s.plants) + stat('Defuses', s.defuses) + stat('Damage', s.damage.toLocaleString()) + stat('Favourite weapon', fav ? BL.WEAPONS[fav[0]] ? BL.WEAPONS[fav[0]].name : fav[0] : '—') +
      stat('Best aim drill', s.aimBest) + stat('Knife kills', s.knifeKills) + '</div>' +
      '<h3>Achievements · ' + Object.keys(p.achievements).length + ' / ' + BL.ACHIEVEMENTS.length + '</h3><div class="ach-grid">' +
      BL.ACHIEVEMENTS.map(a => '<div class="ach' + (p.achievements[a.id] ? ' on' : '') + '"><b>' + esc(a.name) + '</b><span>' + esc(a.desc) + '</span></div>').join('') + '</div>' +
      '<h3>Recent matches</h3><div class="history">' + (p.history.length ? p.history.map(h => '<div class="hrow ' + h.result + '"><b>' + (h.result === 'practice' ? 'Drill' : h.result.toUpperCase()) + '</b><span>' + esc(BL.MODES[h.mode] ? BL.MODES[h.mode].name : h.mode) + ' · ' + esc(BL.MAPS[h.map] ? BL.MAPS[h.map].name : h.map) + '</span><span>' + (h.aim != null ? h.aim + ' pts' : h.score && h.team && !(BL.MODES[h.mode] || {}).ffa ? h.score[h.team] + ' : ' + h.score[h.team === 'T' ? 'CT' : 'T'] : '') + '</span><span>' + h.k + ' / ' + h.d + ' / ' + h.a + '</span><span>' + (h.rd ? (h.rd > 0 ? '+' : '') + h.rd : '') + '</span><small>' + new Date(h.t).toLocaleDateString() + '</small></div>').join('') : '<p class="muted">No matches yet.</p>') + '</div>' +
      '<div class="danger"><button class="btn ghost" id="btn-reset-profile">Reset profile</button></div>';
  };

  // ------------------------------------------------------------ settings
  let setTab = 'game';
  const KEY_LABELS = { fwd: 'Move forward', back: 'Move back', left: 'Strafe left', right: 'Strafe right', jump: 'Jump', crouch: 'Crouch', walk: 'Walk (silent)', reload: 'Reload', use: 'Use / plant / defuse', buy: 'Buy menu', scores: 'Scoreboard', inspect: 'Inspect weapon', drop: 'Drop weapon', slot1: 'Primary', slot2: 'Pistol', slot3: 'Knife', slot4: 'Grenades', slot5: 'Charge', lastWeapon: 'Last weapon' };
  ui.renderSettings = function (target) {
    const el = target || $('settings-body');
    const S = BL.settings, X = S.xhair;
    const range = (k, label, min, max, step, v, fmt) => '<label class="opt range"><span>' + label + '</span><input type="range" data-set="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '"><output>' + (fmt ? fmt(v) : v) + '</output></label>';
    const tog = (k, label, v, hint) => '<label class="opt"><span>' + label + (hint ? '<small>' + hint + '</small>' : '') + '</span><input type="checkbox" data-set="' + k + '"' + (v ? ' checked' : '') + '><i class="sw"></i></label>';
    const sel2 = (k, label, v, list) => '<label class="opt"><span>' + label + '</span><select data-set="' + k + '">' + list.map(([a, b]) => '<option value="' + a + '"' + (String(a) === String(v) ? ' selected' : '') + '>' + b + '</option>').join('') + '</select></label>';
    const tabs = [['game', 'Game'], ['xhair', 'Crosshair'], ['video', 'Video'], ['audio', 'Audio'], ['keys', 'Controls'], ['browser', 'Browser']];
    let body = '';
    if (setTab === 'game') body = range('sens', 'Mouse sensitivity', 0.1, 8, 0.01, S.sens, v => (+v).toFixed(2)) + range('zoomSens', 'Zoom sensitivity ratio', 0.2, 2, 0.01, S.zoomSens, v => (+v).toFixed(2)) + tog('invertY', 'Invert mouse Y', S.invertY) + range('fov', 'Field of view', 60, 100, 1, S.fov) + range('viewmodelFov', 'Viewmodel FOV', 54, 80, 1, S.viewmodelFov) + sel2('hand', 'Weapon hand', S.hand, [['right', 'Right'], ['left', 'Left']]) + tog('bob', 'Viewmodel bob', S.bob) + '<label class="opt"><span>Player name</span><input type="text" data-set="name" maxlength="20" value="' + esc(BL.profile.name) + '"></label>';
    if (setTab === 'xhair') body = '<div class="xh-preview"><canvas id="xh-canvas" width="240" height="160"></canvas></div>' + sel2('xhair.style', 'Style', X.style, [['classic', 'Classic'], ['dot', 'Dot only']]) + range('xhair.size', 'Length', 0, 15, 0.5, X.size) + range('xhair.gap', 'Gap', -3, 12, 0.5, X.gap) + range('xhair.thick', 'Thickness', 1, 6, 0.5, X.thick) + '<label class="opt"><span>Colour</span><input type="color" data-set="xhair.color" value="' + X.color + '"></label>' + range('xhair.alpha', 'Opacity', 0.2, 1, 0.05, X.alpha) + tog('xhair.dot', 'Centre dot', X.dot) + tog('xhair.outline', 'Outline', X.outline) + tog('xhair.tstyle', 'T-style (no top line)', X.tstyle) + tog('xhair.dynamic', 'Dynamic (shows spread)', X.dynamic) + '<div class="xh-presets">' + [['#4dff7a', 'Green'], ['#00e5ff', 'Cyan'], ['#ffeb3b', 'Yellow'], ['#ff3b3b', 'Red'], ['#ffffff', 'White'], ['#ff4fd8', 'Pink']].map(([c, n]) => '<button class="chip" data-xcolor="' + c + '" style="--c:' + c + '">' + n + '</button>').join('') + '</div><label class="opt"><span>Share code</span><input type="text" id="xh-code" value="' + esc(btoa(JSON.stringify(X))) + '"></label><div class="row"><button class="btn" id="xh-import">Import code</button></div>';
    if (setTab === 'video') body = sel2('quality', 'Quality', S.quality, [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']]) + tog('shadows', 'Shadows', S.shadows) + tog('showFps', 'Show FPS', S.showFps) + '<p class="muted">Quality and shadow changes apply on the next match.</p>';
    if (setTab === 'audio') body = range('volume', 'Master volume', 0, 1, 0.01, S.volume, v => Math.round(v * 100) + '%') + range('sfx', 'Effects volume', 0, 1, 0.01, S.sfx, v => Math.round(v * 100) + '%');
    if (setTab === 'keys') body = Object.keys(KEY_LABELS).map(k => '<label class="opt"><span>' + KEY_LABELS[k] + '</span><button class="keybind" data-bind="' + k + '">' + esc(prettyKey(S.keys[k])) + '</button></label>').join('') + '<p class="muted">Click a binding, then press a key. Escape cancels.</p>';
    if (setTab === 'browser') body = tog('blockShortcuts', 'Block browser shortcuts in game', S.blockShortcuts, 'Stops Ctrl+D (bookmark), Ctrl+S, Ctrl+F, Ctrl+R… from firing while you play, so Ctrl stays a clean crouch key.') + tog('keyboardLock', 'Fullscreen + keyboard lock', S.keyboardLock, 'In fullscreen, Chrome and Edge let the game capture Ctrl+W, Ctrl+T and Tab too. Escape still exits (hold it to leave fullscreen).') + '<p class="muted">Without fullscreen no website can block Ctrl+W, Ctrl+T or Ctrl+N — the game then asks for confirmation before the tab closes.</p>';
    el.innerHTML = '<div class="set-tabs">' + tabs.map(([k, n]) => '<button class="' + (setTab === k ? 'on' : '') + '" data-settab="' + k + '">' + n + '</button>').join('') + '</div><div class="set-body">' + body + '</div><div class="row end"><button class="btn ghost" id="btn-reset-settings">Reset to defaults</button></div>';
    if (setTab === 'xhair') drawXhPreview();
  };
  function prettyKey(c) { return (c || '').replace(/^Key/, '').replace(/^Digit/, '').replace('Left', ' L').replace('Right', ' R').replace('Space', 'Space'); }
  function drawXhPreview() {
    const c = $('xh-canvas'); if (!c) return;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 240, 160); gr.addColorStop(0, '#c9a66b'); gr.addColorStop(0.5, '#7b8288'); gr.addColorStop(1, '#2b3340');
    g.fillStyle = gr; g.fillRect(0, 0, 240, 160);
    const tmp = document.createElement('canvas'); tmp.id = 'crosshair-tmp';
    const real = $('crosshair');
    const fake = { drawCrosshair: BL.Match.prototype.drawCrosshair };
    const prev = real.width;
    fake.drawCrosshair.call(fake, 0);
    g.drawImage(real, 60, 20, 120, 120);
    void tmp; void prev;
  }
  function setPath(obj, path, val) { const ks = path.split('.'); let o = obj; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = val; }

  function onSettingInput(t) {
    const k = t.dataset.set;
    let v = t.type === 'checkbox' ? t.checked : t.type === 'range' ? +t.value : t.value;
    if (k === 'name') { BL.profile.name = String(v).slice(0, 20) || BL.profile.name; BL.saveProfile(); $('top-name').textContent = BL.profile.name; return; }
    setPath(BL.settings, k, v);
    BL.saveSettings();
    if (t.nextElementSibling && t.nextElementSibling.tagName === 'OUTPUT') t.nextElementSibling.textContent = k === 'volume' || k === 'sfx' ? Math.round(v * 100) + '%' : (k === 'sens' || k === 'zoomSens') ? (+v).toFixed(2) : v;
    if (k === 'volume') BL.audio.setVolume(v);
    if (k.startsWith('xhair')) { drawXhPreview(); if (BL.game) BL.game.drawCrosshair(); }
    if (k === 'fov' && BL.game) { BL.game.camera.fov = v; BL.game.camera.updateProjectionMatrix(); }
    if (k === 'hand' && BL.game) BL.game.ctrl.vmWeapon = null;
  }

  // ------------------------------------------------------------ toast
  function toast(msg) {
    const el = $('toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 3800);
  }
  ui.toast = toast;

  // ------------------------------------------------------------ events
  let binding = null;
  document.addEventListener('click', e => {
    const t = e.target.closest('button, [data-mode], [data-map]');
    if (!t) return;
    BL.audio.init();
    const d = t.dataset;
    if (d.nav) { ui.show(d.nav); BL.audio.play('ui'); }
    else if (d.mode) { sel.mode = d.mode; saveSel(); ui.renderPlay(); BL.audio.play('ui'); }
    else if (d.map) { sel.map = d.map; saveSel(); ui.renderPlay(); BL.audio.play('ui'); }
    else if (t.id === 'btn-play') ui.startOffline();
    else if (t.id === 'btn-lobby-create') ui.createLobby();
    else if (t.id === 'btn-lobby-join') ui.joinLobby();
    else if (t.id === 'btn-lobby-leave') ui.leaveLobby();
    else if (t.id === 'btn-lobby-start') ui.hostStart();
    else if (t.id === 'btn-ready') { const me = BL.net.lobby.members.find(m => m.id === BL.profile.id); BL.net.setReady(!(me && me.ready)); }
    else if (t.id === 'btn-switch-team') { const me = BL.net.lobby.members.find(m => m.id === BL.profile.id); BL.net.setTeam(me && me.team === 'T' ? 'CT' : 'T'); }
    else if (d.kick) BL.net.kick(d.kick);
    else if (d.swap) { const m = BL.net.lobby.members.find(x => x.id === d.swap); if (m) BL.net.setTeam(m.team === 'T' ? 'CT' : 'T', m.id); }
    else if (t.id === 'btn-copy-code') { const txt = BL.net.lobby ? BL.net.lobby.code : ''; copy(txt); }
    else if (t.id === 'btn-copy-link') { const url = location.href.split('#')[0] + '#join-' + (BL.net.lobby ? BL.net.lobby.code : ''); copy(url); }
    else if (t.id === 'btn-resume') ui.resume();
    else if (t.id === 'btn-pause-settings') { $('settings-overlay').classList.add('show'); ui.renderSettings($('settings-overlay-body')); }
    else if (t.id === 'btn-settings-close') $('settings-overlay').classList.remove('show');
    else if (t.id === 'btn-leave') ui.leaveMatch();
    else if (t.id === 'btn-res-continue') ui.leaveMatch();
    else if (d.buy) { if (BL.game) BL.game.buy(BL.game.me, d.buy); }
    else if (t.id === 'btn-buy-close') ui.toggleBuy(false);
    else if (d.invtab) { invTab = d.invtab; document.querySelectorAll('[data-invtab]').forEach(b => b.classList.toggle('on', b.dataset.invtab === invTab)); ui.renderInventory(); }
    else if (d.inv) { invSel = d.inv; ui.renderInventory(); }
    else if (d.equip) ui.equip(d.equip);
    else if (d.equipClose) { const id = d.equipClose; $('case-overlay').classList.remove('show'); invSel = id; const s = BL.SKINS[id]; const key = s.item === 'knife' ? 'knife' : s.item === 'glove' ? 'glove' : s.item; BL.profile.equipped[key] = id; BL.saveProfile(); ui.renderInventory(); }
    else if (t.id === 'case-close') { $('case-overlay').classList.remove('show'); ui.renderInventory(); }
    else if (d.case) ui.openCase(d.case);
    else if (d.settab) { setTab = d.settab; ui.renderSettings(t.closest('#settings-overlay-body') ? $('settings-overlay-body') : $('settings-body')); }
    else if (d.bind) { binding = d.bind; t.textContent = 'Press a key…'; t.classList.add('wait'); }
    else if (d.xcolor) { BL.settings.xhair.color = d.xcolor; BL.saveSettings(); ui.renderSettings(t.closest('#settings-overlay-body') ? $('settings-overlay-body') : $('settings-body')); if (BL.game) BL.game.drawCrosshair(); }
    else if (t.id === 'xh-import') { try { const v = JSON.parse(atob($('xh-code').value.trim())); BL.settings.xhair = Object.assign({}, BL.settings.xhair, v); BL.saveSettings(); ui.renderSettings(t.closest('#settings-overlay-body') ? $('settings-overlay-body') : $('settings-body')); toast('Crosshair imported'); } catch (err) { toast('That crosshair code is not valid'); } }
    else if (t.id === 'btn-reset-settings') { BL.resetSettings(); ui.renderSettings(t.closest('#settings-overlay-body') ? $('settings-overlay-body') : $('settings-body')); BL.audio.setVolume(BL.settings.volume); }
    else if (t.id === 'btn-reset-profile') { if (t.dataset.confirm) { BL.resetProfile(); ui.refresh(); toast('Profile reset'); } else { t.dataset.confirm = '1'; t.textContent = 'Click again to confirm reset'; } }
    else if (t.id === 'btn-chat-send') sendChat();
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.set) onSettingInput(t);
    if (t.dataset.opt) { const v = t.type === 'checkbox' ? t.checked : t.value; sel[t.dataset.opt] = isNaN(+v) || typeof v === 'boolean' ? v : +v; if (t.dataset.opt === 'side') sel.side = v; if (t.dataset.opt === 'aimWeapon') sel.aimWeapon = v; saveSel(); }
    if (t.dataset.lset && BL.net.isHost) {
      const v = t.type === 'checkbox' ? t.checked : t.value;
      BL.net.lobby.settings[t.dataset.lset] = t.dataset.lset === 'botLevel' ? +v : v;
      if (t.dataset.lset === 'mode') { const md = BL.MODES[v]; if (!md.maps.includes(BL.net.lobby.settings.map)) BL.net.lobby.settings.map = md.maps[0]; }
      BL.net.broadcastLobby();
    }
    if (t.id === 'prof-name') { BL.profile.name = t.value.slice(0, 20) || 'Player'; BL.saveProfile(); $('top-name').textContent = BL.profile.name; }
  });
  function sendChat() { const i = $('lobby-chat-input'); const v = i.value.trim(); if (v) { BL.net.chat(v); i.value = ''; } }
  document.addEventListener('keydown', e => {
    if (binding) {
      e.preventDefault(); e.stopPropagation();
      if (e.code !== 'Escape') { BL.settings.keys[binding] = e.code; BL.saveSettings(); }
      binding = null;
      ui.renderSettings($('settings-overlay').classList.contains('show') ? $('settings-overlay-body') : $('settings-body'));
      return;
    }
    if (e.target && e.target.id === 'lobby-chat-input' && e.key === 'Enter') sendChat();
    if (e.target && e.target.id === 'join-code' && e.key === 'Enter') ui.joinLobby();
    if (BL.game && !BL.game.over && BL.input.enabled) {
      if (e.code === BL.settings.keys.buy && !(document.activeElement && /INPUT|SELECT/.test(document.activeElement.tagName))) ui.toggleBuy();
      else if (e.code === 'Escape' && $('buy-menu').classList.contains('show')) ui.toggleBuy(false);
    }
  }, true);

  function copy(text) {
    const done = () => toast('Copied: ' + text);
    try { navigator.clipboard.writeText(text).then(done, () => fallback()); } catch (e) { fallback(); }
    function fallback() { const i = document.createElement('input'); i.value = text; document.body.appendChild(i); i.select(); try { document.execCommand('copy'); done(); } catch (e) { toast(text); } i.remove(); }
  }

  ui.init = function () {
    if (!BL.settings.name) BL.settings.name = BL.profile.name;
    ui.refresh();
    ui.show('play');
    // invite link: #join-CODE
    const m = location.hash.match(/^#join-([A-Z0-9]{4,8})$/i);
    if (m) setTimeout(() => ui.joinLobby(m[1]), 300);
    window.addEventListener('hashchange', () => { const mm = location.hash.match(/^#join-([A-Z0-9]{4,8})$/i); if (mm && !BL.game) ui.joinLobby(mm[1]); });
    // tell an embedding hub we're ready
    if (window.parent !== window) { try { window.parent.postMessage({ source: 'breachline', type: 'ready', data: { id: BL.profile.id, name: BL.profile.name } }, '*'); } catch (e) { /* none */ } }
  };
})(window.BL);
