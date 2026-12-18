/* =========================================================================
   BILIBA — ADAPTATEUR DES JEUX HISTORIQUES (v1)
   Les jeux d'avant la v1 (Turbo Tacot, Bouée Prout, Roulé-Boulé, Guimauves,
   Panique en Cuisine, Kofi Rythmique) parlaient au hub avec leur propre
   protocole « XX_… » (TT_SEND_STATE, PC_FINISHED…). Ce fichier traduit ce
   protocole vers le SDK commun (games/_sdk/biliba-game.js), sans réécrire les jeux :
     <script src="../_sdk/biliba-game.js"></script>
     <script src="../_sdk/biliba-legacy.js" data-legacy="TT"></script>
   et, dans le jeu, chaque `window.parent.postMessage(msg,'*')` devient
   `BILIBA_LEGACY.post(msg)`.
   NOUVEAU JEU : n'utilise PAS ce fichier, utilise directement le SDK.
   ========================================================================= */
(function () {
  'use strict';
  const B = window.BILIBA;
  if (!B) { console.error('[Biliba] biliba-legacy.js doit être chargé après biliba-game.js'); return; }
  const me = document.currentScript;
  const P = (me && me.dataset.legacy) || 'XX';

  const readJSON = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? def : v; } catch (_) { return def; } };
  const fmtTime = t => Math.floor(t / 60) + ':' + (t % 60).toFixed(2).padStart(5, '0');

  /* ---------- Réglages propres à chaque jeu (ce que faisait le hub avant la v1) ---------- */
  const GAMES = {
    TT: {
      lsName: '__TT_LS__', lsPrefix: 'turbo-tacot-', recordKey: 'turbo-tacot-records', recordChallenge: 'tt_rec',
      hubRecords: 'tt', backBar: 'right', hubButtons: ['.screen-menu', '.screen-pause'], blockCtrlD: true,
      summary() {
        const rec = readJSON('turbo-tacot-records', {}) || {};
        const entries = Object.entries(rec).filter(([, v]) => v && typeof v.time === 'number' && isFinite(v.time));
        if (!entries.length) return '🏁 0 / 4 Records • ❄️ Glace-Néon • 👻 WR Fantôme • 🌐 Multi P2P';
        entries.sort((a, b) => a[1].time - b[1].time);
        return `🏆 ${entries.length} / 4 Records • Meilleur : ${fmtTime(entries[0][1].time)} (${entries[0][1].driver || 'Pilote'}) • 🌐 Multi P2P`;
      }
    },
    BP: {
      lsName: '__BP_LS__', lsPrefix: 'boueeprout_', recordKey: /^boueeprout_best_/,
      hubRecords: 'bp', backBar: 'right', blockCtrlD: true,
      summary() {
        let best = Infinity, bestN = 0;
        for (let n = 1; n <= 8; n++) { const v = parseFloat(localStorage.getItem('boueeprout_best_' + n)); if (v > 0 && v < best) { best = v; bestN = n; } }
        if (!isFinite(best)) return '🛟 7 Zones Piégées • 1–4 Local / 2–8 Coop Online';
        return '🏆 Meilleur temps : ' + fmtTime(best) + ' (' + bestN + 'J) • 🌐 Coop Multi P2P';
      }
    },
    RB: {
      lsName: '__RB_LS__', lsPrefix: 'rb_', backBar: 'center', blockCtrlD: true,
      summary() {
        const s = readJSON('rb_save', {}) || {};
        const wins = Number(s.wins) || 0, coins = Number(s.coins) || 0, games = Number(s.games) || 0;
        if (wins > 0 || coins > 0 || games > 0) return '👑 ' + wins + ' Victoire' + (wins > 1 ? 's' : '') + ' • 🪙 ' + coins + ' pièces • 15 Cartes • 🌐 Multi P2P';
        return '👑 15 Cartes • 24 Boules • Garde-robe • 🌐 Multi P2P';
      }
    },
    GM: { wrapEvents: true, summary: () => '🥊 4 Arènes • Solo ou Multi P2P' },
    PC: {
      wrapEvents: true,
      summary() {
        const s = readJSON('paniquecuisine_save', {}) || {};
        const stars = Object.values(s.stars || {}).reduce((n, v) => n + Math.max(0, Math.min(3, +v || 0)), 0);
        return `⭐ ${stars}/24 · 🍽️ ${s.served || 0} plats`;
      }
    },
    KR: {
      wrapEvents: true,
      summary() {
        const sv = readJSON('kofi_rythmique_v1', null);
        const best = sv && sv.best ? Object.values(sv.best) : [];
        if (!best.length) return '🎶 6 Morceaux procéduraux • ⚔️ Duel écran partagé • 🌐 Multi P2P';
        const top = best.reduce((a, b) => (b.score > a.score ? b : a));
        return '🏆 Meilleur score : ' + Number(top.score).toLocaleString('fr-FR') + ' (' + top.grade + ') • ' + (sv.plays || 0) + ' danses • 🌐 Multi P2P';
      }
    }
  };
  const G = GAMES[P] || {};

  /* ---------- hub → jeu : messages « XX_… » rejoués dans la page du jeu ---------- */
  // Les messages sont gardés jusqu'au chargement complet du jeu (ses écouteurs n'existent pas encore avant).
  let domReady = document.readyState !== 'loading';
  const pending = [];
  const fire = msg => { try { window.dispatchEvent(new MessageEvent('message', { data: msg, source: window.parent || null })); } catch (e) { console.error(e); } };
  const deliver = msg => { if (domReady) fire(msg); else if (pending.length < 500) pending.push(msg); };
  const sendParty = () => deliver({ type: P + '_PARTY_STATE', party: B.party });
  const sendRecords = () => { if (G.hubRecords) deliver({ type: P + '_HUB_RECORDS', records: (B.worldRecords && B.worldRecords[G.hubRecords]) || {} }); };
  const refreshSummary = () => { try { if (G.summary) B.setSummary(G.summary()); } catch (_) {} };

  B.onParty(() => { if (B.partyReceived) sendParty(); });
  B.on('input', (cid, input) => deliver({ type: P + '_HOST_INPUT', cid, input }));
  B.on('state', state => deliver({ type: P + '_CLIENT_STATE', state }));
  B.on('event', (ev, cid) => {
    if (B.isHost()) deliver({ type: P + '_HOST_EVENT', cid, ev });
    else deliver({ type: P + '_CLIENT_EVENT', ev });
  });
  B.on('peerLeft', (cid, name, reason, msg) => deliver({ type: P + '_PEER_LEFT', cid, name, reason, msg }));
  B.on('records', sendRecords);

  /* ---------- jeu → hub : traduction vers le SDK ---------- */
  const afterRecord = challenge => { B.submitRecord(); if (challenge) B.challenge(challenge, 1); refreshSummary(); B.refreshHub(); };
  function post(m) {
    if (!m || typeof m !== 'object' || typeof m.type !== 'string') return;
    const t = m.type.slice(m.type.indexOf('_') + 1);
    switch (t) {
      case 'RETURN_HUB': refreshSummary(); B.returnToHub(); break;
      case 'NET_READY': sendParty(); sendRecords(); break;
      case 'SEND_STATE': case 'STATE': if (m.state != null) B.sendState(m.state); break;
      case 'SEND_INPUT': case 'INPUT': if (m.input != null) B.sendInput(m.input); break;
      case 'BROADCAST_EVENT': if (m.ev != null && B.isHost()) B.sendEvent(m.ev); break;
      case 'SEND_PEER_EVENT': if (m.ev != null && m.cid && B.isHost()) B.sendEventTo(m.cid, m.ev); break;
      case 'SEND_HOST_EVENT': if (m.ev != null && B.isClient()) B.sendEvent(m.ev); break;
      // GM/PC/KR : l'événement voyage emballé {type:'XX_EVENT', ev} (format d'origine conservé)
      case 'EVENT': if (m.ev != null) B.sendEvent(G.wrapEvents ? { type: P + '_EVENT', ev: m.ev } : m.ev); break;
      case 'PROGRESS': B.addProgress({ crown: !!m.isCrown }); refreshSummary(); break;
      case 'FINISHED':
        if (P === 'PC') {
          const sv = Math.max(0, Math.min(60, Math.round(+m.served || 0)));
          if (sv) B.challenge('pc_serve', sv);
          if ((+m.stars || 0) >= 3) B.challenge('pc_star3', 1);
          if (m.versusWin) B.challenge('pc_vs', 1);
          afterRecord(null);
        } else if (P === 'BP') afterRecord('bp_fin');
        else afterRecord(null);
        break;
      case 'RACE_FINISHED': afterRecord(G.recordChallenge); break;
      case 'RESULT': case 'STORAGE_SET': refreshSummary(); B.refreshHub(); break;
      default: break;
    }
  }

  /* ---------- Stockage : mêmes clés localStorage qu'avant (rien n'est perdu) ---------- */
  if (G.lsName) {
    window[G.lsName] = {
      getItem(k) { try { return localStorage.getItem(String(k)); } catch (_) { return null; } },
      setItem(k, v) {
        k = String(k);
        try { localStorage.setItem(k, String(v)); } catch (_) {}
        const isRec = G.recordKey && (typeof G.recordKey === 'string' ? k === G.recordKey : G.recordKey.test(k));
        if (isRec) afterRecord(G.recordChallenge || null); else refreshSummary();
      },
      removeItem(k) { try { localStorage.removeItem(String(k)); } catch (_) {} refreshSummary(); }
    };
  }

  /* ---------- Confort : Ctrl+D bloqué, bouton « Retour Biliba » ---------- */
  if (G.blockCtrlD) {
    window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyD' || (e.key && e.key.toLowerCase() === 'd'))) e.preventDefault(); }, true);
  }
  function addBackBar() {
    if (!B.inHub || !G.backBar || document.getElementById('bgLegacyBack')) return;
    const b = document.createElement('button');
    b.id = 'bgLegacyBack'; b.type = 'button'; b.textContent = '🕹️ Retour Biliba';
    b.style.cssText = 'position:fixed;top:10px;z-index:2147483000;' + (G.backBar === 'center' ? 'left:50%;transform:translateX(-50%);' : 'right:12px;')
      + 'background:rgba(12,16,32,.72);color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:10px;padding:6px 11px;font:800 12px system-ui,sans-serif;cursor:pointer;opacity:.88;backdrop-filter:blur(8px)';
    b.onclick = () => { refreshSummary(); B.returnToHub(); };
    document.body.appendChild(b);
  }
  function addHubButtons() {
    if (!B.inHub || !G.hubButtons) return;
    G.hubButtons.forEach(sel => {
      const sc = document.querySelector(sel); if (!sc || sc.querySelector('.tt-hub-ret')) return;
      const b = document.createElement('button'); b.className = 'btn secondary tt-hub-ret'; b.textContent = '🕹️ Retour Biliba'; b.style.marginTop = '4px';
      b.onclick = () => { refreshSummary(); B.returnToHub(); };
      const hint = sc.querySelector('.hint'); if (hint) sc.insertBefore(b, hint); else sc.appendChild(b);
    });
  }
  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      domReady = true;
      const q = pending.splice(0);
      if (B.partyReceived && !q.some(m => m.type === P + '_PARTY_STATE')) q.unshift({ type: P + '_PARTY_STATE', party: B.party });
      q.forEach(fire);
    }, 0);
    addBackBar(); addHubButtons(); refreshSummary();
    if (G.hubButtons && document.body) new MutationObserver(addHubButtons).observe(document.body, { childList: true, subtree: true });
  });

  window.BILIBA_LEGACY = { prefix: P, post };
})();
