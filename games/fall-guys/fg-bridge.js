/* =========================================================================
   FALL GUYS 3D (ancien) — PONT VERS LE HUB (v1)
   Le moteur (fall-guys.js) parlait au hub via window.CS_BRIDGE / window.FG_BRIDGE.
   Ici, ces appels passent par le SDK commun : états {_bg:'fall-guys'} et BG_EVENT.
   Réservé aux administrateurs (game.json "adminOnly", revérifié à l'ouverture).
   ========================================================================= */
(function () {
  'use strict';
  const B = window.BILIBA;
  const P = (() => { try { return (window.parent !== window && window.parent.BILIBA_CORE) ? window.parent : null; } catch (_) { return null; } })();

  if (!P) {
    // Ouvert seul : on charge le cœur ici (comptes, pour vérifier le rôle admin).
    for (const n of ['version', 'accounts', 'net', 'api']) document.write('<script src="../../core/' + n + '.js"><\/script>');
  } else {
    for (const k of ['BILIBA_ME', 'ACCOUNTS', 'CHALLENGES', 'ARCADE_HUB', 'HUB_LOCK', 'BILIBA_PLUGINS']) Object.defineProperty(window, k, { get: () => P[k], configurable: true });
  }
  const core = () => (P ? P.BILIBA_CORE : window.BILIBA_CORE);
  // Pour le moteur, le jeu actif s'appelle toujours 'fallguys'.
  if (P) Object.defineProperty(window, 'ACTIVE_GAME', { get: () => (P.ACTIVE_GAME === 'plugin:fall-guys' ? 'fallguys' : P.ACTIVE_GAME), set: () => {}, configurable: true });
  else window.ACTIVE_GAME = 'fallguys';

  // window.CS_BRIDGE vu par le moteur : le cœur, sauf le transport qui passe par le SDK.
  const OVERRIDES = {
    sendGameEvent: (gid, ev, opt) => B.sendEvent(ev, opt || {}),
    broadcastFgState: (s) => B.sendState(s),
    sendFgInputToHost: (i) => B.sendInput(i),
    // ouvert seul : pas de salon
    getPartyState: () => (P ? core().getPartyState() : { role: 'SOLO', players: [] })
  };
  Object.defineProperty(window, 'CS_BRIDGE', {
    configurable: true,
    get: () => new Proxy(core() || {}, {
      get(t, k) { if (Object.prototype.hasOwnProperty.call(OVERRIDES, k)) return OVERRIDES[k]; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; }
    })
  });
  if (!P) window.ARCADE_HUB = { bumpChallenge: (id, n) => { try { window.CHALLENGES.bump(id, n); } catch (_) {} }, refreshStats() {}, openHub() { history.back(); } };

  // Messages reçus → mêmes fonctions qu'avant (FG.onHostInput…), une fois le moteur prêt.
  let ready = false; const waiting = [];
  const run = fn => { if (ready) { try { fn(); } catch (e) { console.error(e); } } else if (waiting.length < 500) waiting.push(fn); };
  B.on('input', (cid, d) => run(() => FG.onHostInput(cid, d)));
  B.on('state', s => run(() => FG.onClientState(s)));
  B.on('event', (ev, cid) => run(() => { if (cid != null) FG.onHostEvent(cid, ev); else FG.onClientEvent(ev); }));
  B.on('peerLeft', (cid, name, reason, msg) => run(() => FG.onPeerLeft(cid, name, reason, msg)));
  B.onParty(() => run(() => { if (FG.syncMenuUI) FG.syncMenuUI(); }));
  B.onLeave(() => { try { FG.leave(); } catch (_) {} });

  window.FG_BRIDGE_V1 = {
    ready() {
      const c = core();
      if (!(c && c.isSessionAdmin && c.isSessionAdmin())) {
        document.body.innerHTML = '<div style="margin:18vh auto;max-width:460px;text-align:center;color:#fff;font:700 16px system-ui,sans-serif">⛔ L\'ancien Fall Guys 3D est réservé aux Administrateurs.<br>Joue au nouveau Roulé-Boulé 3D !<br><br><button id="fgDenyBack" style="padding:8px 16px;border-radius:10px;border:0;background:#FFD166;font-weight:800;cursor:pointer">🕹️ Retour Biliba</button></div>';
        document.getElementById('fgDenyBack').onclick = () => B.returnToHub();
        return;
      }
      ready = true;
      FG.enter();
      const q = waiting.splice(0); for (const fn of q) { try { fn(); } catch (e) { console.error(e); } }
    }
  };
})();
