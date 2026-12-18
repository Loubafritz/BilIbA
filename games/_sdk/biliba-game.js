/* =========================================================================
   BILIBA GAME SDK — à inclure dans games/<id>/index.html :
     <script src="../_sdk/biliba-game.js"></script>
   Fonctionne dans le hub (iframe) ET ouvert seul (mode SOLO, pour tester).

   API :
     BILIBA.onParty(fn)          fn(party) à chaque changement du salon
                                 party = { role:'SOLO'|'HOST'|'CLIENT', myCid, myNick, players:[{cid,name,isHost}] }
     BILIBA.party                dernier état du salon reçu
     BILIBA.isHost() / isClient() / isSolo()
     BILIBA.sendState(obj)       HÔTE → tous les clients (≈ 10–20 fois/s max)
     BILIBA.sendInput(obj)       CLIENT → hôte
     BILIBA.sendEvent(obj)       HÔTE → tous, ou CLIENT → hôte (messages ponctuels)
     BILIBA.on('state', fn)      CLIENT : fn(state)
     BILIBA.on('input', fn)      HÔTE   : fn(cid, input)
     BILIBA.on('event', fn)      fn(ev, cid)  (cid = expéditeur côté hôte, null côté client)
     BILIBA.on('peerLeft', fn)   fn(cid, name)
     BILIBA.result(score, { label:'pts', higherIsBetter:true })  enregistre un record dans le hub
     BILIBA.returnToHub()        revient au menu Biliba
   Règle : l'HÔTE fait autorité (il calcule la partie), les CLIENTS envoient leurs entrées.
   ========================================================================= */
(function () {
  'use strict';
  const inHub = window.parent && window.parent !== window;
  const handlers = { party: [], state: [], input: [], event: [], peerLeft: [] };
  const emit = (k, ...a) => { for (const f of handlers[k]) { try { f(...a); } catch (e) { console.error(e); } } };
  const send = msg => { if (inHub) { try { window.parent.postMessage(msg, '*'); } catch (_) {} } };
  const SOLO = { role: 'SOLO', myCid: 'solo', myNick: 'Joueur', players: [{ cid: 'solo', name: 'Joueur', isHost: true }] };

  const api = {
    inHub,
    party: SOLO,
    on(k, fn) { if (handlers[k]) handlers[k].push(fn); return api; },
    onParty(fn) { handlers.party.push(fn); try { fn(api.party); } catch (e) { console.error(e); } return api; },
    isHost: () => api.party.role === 'HOST',
    isClient: () => api.party.role === 'CLIENT',
    isSolo: () => api.party.role !== 'HOST' && api.party.role !== 'CLIENT',
    sendState(state) { if (api.isHost()) send({ type: 'BG_STATE', state }); },
    sendInput(input) { if (api.isClient()) send({ type: 'BG_INPUT', input }); },
    sendEvent(ev) { if (!api.isSolo()) send({ type: 'BG_EVENT', ev }); },
    result(score, opt) { opt = opt || {}; send({ type: 'BG_RESULT', score: Number(score) || 0, label: opt.label || '', higherIsBetter: opt.higherIsBetter !== false }); },
    returnToHub() { if (inHub) send({ type: 'BG_RETURN_HUB' }); else history.back(); }
  };

  window.addEventListener('message', e => {
    if (!inHub || e.source !== window.parent) return;
    const d = e.data; if (!d || typeof d !== 'object') return;
    switch (d.type) {
      case 'BG_PARTY_STATE': {
        const p = d.party || {};
        api.party = { role: p.role || 'SOLO', myCid: p.myCid || 'solo', myNick: p.myNick || 'Joueur', roomCode: p.roomCode, players: Array.isArray(p.players) && p.players.length ? p.players : [{ cid: p.myCid || 'solo', name: p.myNick || 'Joueur', isHost: true }] };
        emit('party', api.party); break;
      }
      case 'BG_HOST_INPUT': emit('input', d.cid, d.input); break;
      case 'BG_HOST_EVENT': emit('event', d.ev, d.cid); break;
      case 'BG_CLIENT_STATE': emit('state', d.state); break;
      case 'BG_CLIENT_EVENT': emit('event', d.ev, null); break;
      case 'BG_PEER_LEFT': emit('peerLeft', d.cid, d.name); break;
    }
  });
  window.BILIBA = api;
  if (inHub) send({ type: 'BG_READY' });
})();
