/* =========================================================================
   BILIBA GAME SDK — à inclure dans games/<id>/index.html :
     <script src="../_sdk/biliba-game.js"></script>
   Fonctionne dans le hub (iframe) ET ouvert seul (mode SOLO, pour tester).

   SALON & RÉSEAU (le canal unique de tous les jeux Biliba)
     BILIBA.onParty(fn)          fn(party) à chaque changement du salon
                                 party = { role:'SOLO'|'HOST'|'CLIENT', myCid, myNick, roomCode,
                                           players:[{cid,name,isHost}], account }
     BILIBA.party                dernier état du salon reçu
     BILIBA.isHost() / isClient() / isSolo()
     BILIBA.isSpectator()        vrai si on REGARDE la partie (party.spectator) : le jeu tourne comme un
                                 CLIENT dont myCid = le joueur regardé (sa caméra, son écran) ; le hub
                                 ignore tout ce qu'un spectateur envoie. Rien à coder pour que ça marche,
                                 mais un jeu peut masquer ses commandes tactiles si isSpectator().
     BILIBA.sendState(obj)       HÔTE → tous les clients (≈ 10–20 fois/s max)
     BILIBA.sendInput(obj)       CLIENT → hôte
     BILIBA.sendEvent(obj)       HÔTE → tous, ou CLIENT → hôte (messages ponctuels, fiables)
     BILIBA.sendEventTo(cid,obj) HÔTE → un seul joueur
     BILIBA.on('state', fn)      CLIENT : fn(state)
     BILIBA.on('input', fn)      HÔTE   : fn(cid, input)
     BILIBA.on('event', fn)      fn(ev, cid)  (cid = expéditeur côté hôte, null côté client)
     BILIBA.on('peerLeft', fn)   fn(cid, name)

   COMPTE, RECORDS, DÉFIS
     BILIBA.account              { name, isGuest, isAdmin, elo, rank, badge, skin } (aussi dans party.account)
     BILIBA.setSkin(nom)         skin préféré du joueur (partagé entre les jeux)
     BILIBA.result(score, { label:'pts', higherIsBetter:true })
                                 record affiché sur la carte du jeu + classement cloud (tableau « best »)
     BILIBA.submitRecord(tableau, valeur, { label, higherIsBetter })
                                 record synchronisé dans le classement cloud (records/plugins/<id>/<tableau>)
     BILIBA.submitRecord()       (sans argument) relit les sauvegardes locales des jeux historiques
                                 (Turbo Tacot, Bouée Prout, Panique…) et pousse leurs records (records/tt, bp, pc)
     BILIBA.worldRecords         records mondiaux connus ({ tt, bp, pc, … } + plugin = ceux de ce jeu)
     BILIBA.on('records', fn)    fn(worldRecords) à chaque mise à jour (fantômes / WR)
     BILIBA.challenge(id, n)     fait avancer un défi du jour (ids du hub : pc_serve, fg_crown…,
                                 ou ceux déclarés dans game.json "challenges")
     BILIBA.addProgress({ crown })  qualification (+ couronne) Roulé-Boulé / Fall Guys sur le compte

   DIVERS
     BILIBA.storage              localStorage préfixé par l'id du jeu : get/set/remove/getJSON/setJSON
     BILIBA.toast(msg)           petit message du hub
     BILIBA.setSummary(texte)    résumé affiché sous le jeu dans le menu (ex. « 🏆 3 records »)
     BILIBA.returnToHub()        revient au menu Biliba
     BILIBA.onLeave(fn)          fn() juste avant que le jeu soit fermé (sauvegarde, nettoyage)
   Règle : l'HÔTE fait autorité (il calcule la partie), les CLIENTS envoient leurs entrées.
   ========================================================================= */
(function () {
  'use strict';
  const inHub = window.parent && window.parent !== window;
  const handlers = { party: [], state: [], input: [], event: [], peerLeft: [], records: [] };
  const emit = (k, ...a) => { for (const f of handlers[k]) { try { f(...a); } catch (e) { console.error(e); } } };
  const send = msg => { if (inHub) { try { window.parent.postMessage(msg, '*'); } catch (_) {} } };
  const GAME_ID = (() => { const m = /\/games\/([^/]+)\//.exec(location.pathname); return m ? decodeURIComponent(m[1]) : 'jeu'; })();
  const GUEST = { name: 'Joueur', isGuest: true, isAdmin: false, elo: null, rank: null, badge: '', skin: 'kofi' };
  const SOLO = { role: 'SOLO', myCid: 'solo', myNick: 'Joueur', players: [{ cid: 'solo', name: 'Joueur', isHost: true }], account: GUEST };
  const prefix = GAME_ID + '_';
  const storage = {
    get(k) { try { return localStorage.getItem(prefix + k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(prefix + k, String(v)); } catch (_) {} },
    remove(k) { try { localStorage.removeItem(prefix + k); } catch (_) {} },
    getJSON(k, def = null) { try { const v = JSON.parse(localStorage.getItem(prefix + k) || 'null'); return v == null ? def : v; } catch (_) { return def; } },
    setJSON(k, v) { try { localStorage.setItem(prefix + k, JSON.stringify(v)); } catch (_) {} }
  };

  const api = {
    inHub,
    gameId: GAME_ID,
    party: SOLO,
    partyReceived: false,
    account: GUEST,
    worldRecords: {},
    storage,
    on(k, fn) { if (handlers[k]) handlers[k].push(fn); return api; },
    off(k, fn) { if (handlers[k]) handlers[k] = handlers[k].filter(f => f !== fn); return api; },
    onParty(fn) { handlers.party.push(fn); try { fn(api.party); } catch (e) { console.error(e); } return api; },
    isHost: () => api.party.role === 'HOST',
    isClient: () => api.party.role === 'CLIENT',
    isSolo: () => api.party.role !== 'HOST' && api.party.role !== 'CLIENT',
    isSpectator: () => !!api.party.spectator,
    sendState(state) { if (api.isHost()) send({ type: 'BG_STATE', state }); },
    sendInput(input) { if (api.isClient()) send({ type: 'BG_INPUT', input }); },
    sendEvent(ev, opt) { if (!api.isSolo()) send(Object.assign({ type: 'BG_EVENT', ev }, opt && opt.to ? { to: opt.to } : {}, opt && opt.exclude ? { exclude: opt.exclude } : {})); },
    sendEventTo(cid, ev) { if (api.isHost() && cid) send({ type: 'BG_EVENT', ev, to: cid }); },
    result(score, opt) { opt = opt || {}; send({ type: 'BG_RESULT', score: Number(score) || 0, label: opt.label || '', higherIsBetter: opt.higherIsBetter !== false, cloud: opt.cloud !== false }); },
    submitRecord(board, value, opt) {
      if (board === undefined) { send({ type: 'BG_SYNC_RECORDS' }); return; }
      opt = opt || {};
      send({ type: 'BG_RECORD', board: String(board), value: Number(value), label: opt.label || '', higherIsBetter: opt.higherIsBetter !== false });
    },
    challenge(id, n) { send({ type: 'BG_CHALLENGE', id: String(id), n: n == null ? 1 : Number(n) }); },
    addProgress(p) { send({ type: 'BG_PROGRESS', crown: !!(p && p.crown) }); },
    setSkin(skin) { api.account.skin = String(skin || ''); send({ type: 'BG_SET_SKIN', skin: api.account.skin }); },
    toast(msg, kind) { send({ type: 'BG_TOAST', msg: String(msg || ''), kind: kind || 'ok' }); },
    refreshHub() { send({ type: 'BG_REFRESH' }); },
    setSummary(text) { send({ type: 'BG_SUMMARY', text: String(text || '').slice(0, 160) }); },
    returnToHub() { if (inHub) send({ type: 'BG_RETURN_HUB' }); else history.back(); }
  };

  window.addEventListener('message', e => {
    if (!inHub || e.source !== window.parent) return;
    const d = e.data; if (!d || typeof d !== 'object') return;
    switch (d.type) {
      case 'BG_PARTY_STATE': {
        const p = d.party || {};
        api.account = Object.assign({}, GUEST, p.account || {});
        api.party = { role: p.role || 'SOLO', myCid: p.myCid || 'solo', myNick: p.myNick || 'Joueur', roomCode: p.roomCode, account: api.account, spectator: !!p.spectator, players: Array.isArray(p.players) && p.players.length ? p.players : [{ cid: p.myCid || 'solo', name: p.myNick || 'Joueur', isHost: true }] };
        api.partyReceived = true;
        emit('party', api.party); break;
      }
      case 'BG_HOST_INPUT': emit('input', d.cid, d.input); break;
      case 'BG_HOST_EVENT': emit('event', d.ev, d.cid); break;
      case 'BG_CLIENT_STATE': emit('state', d.state); break;
      case 'BG_CLIENT_EVENT': emit('event', d.ev, null); break;
      case 'BG_PEER_LEFT': emit('peerLeft', d.cid, d.name, d.reason, d.msg); break;
      case 'BG_RECORDS': api.worldRecords = Object.assign({}, d.records || {}, { plugin: d.plugin || {} }); emit('records', api.worldRecords); break;
    }
  });
  // Départ du jeu (retour au menu, fermeture) : le hub appelle __bilibaLeave avant de retirer l'iframe.
  const leaveFns = [];
  api.onLeave = fn => { if (typeof fn === 'function') leaveFns.push(fn); return api; };
  window.__bilibaLeave = () => { for (const f of leaveFns.splice(0)) { try { f(); } catch (e) { console.error(e); } } };
  window.addEventListener('pagehide', window.__bilibaLeave);
  window.BILIBA = api;
  if (inHub) {
    send({ type: 'BG_READY' });
    // (v1.5) Le salon n'a pas répondu (message perdu pendant le chargement) : on redemande.
    let tries = 0;
    const again = setInterval(() => { if (api.partyReceived || ++tries > 20) { clearInterval(again); return; } send({ type: 'BG_READY' }); }, 700);
  }
})();
