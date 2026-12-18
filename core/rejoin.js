/* =========================================================================
   BILIBA — Retour automatique dans le salon (v1.3)
   - Rechargement de la page (F5, appli mise en veille, téléphone qui coupe) :
     au départ, l'onglet note son salon dans sessionStorage (propre à l'onglet,
     effacé à la fermeture). À la réouverture (< 3 min), il revient tout seul :
       · hôte  → rouvre le salon avec le MÊME code (public ou privé comme avant) ;
       · client → rejoint le salon.
   - Hôte qui recharge : ses clients reçoivent HOST_LEFT { mayReturn: true } et
     réessaient de rejoindre le même code pendant ~75 s au lieu de tout perdre.
   - Quitter le salon avec le bouton (BILIBA_CORE.leaveParty) annule tout retour.
   ========================================================================= */
(() => {
'use strict';
const KEY = 'biliba_rejoin_v1';
const MAX_AGE = 3 * 60 * 1000;
const log = (m) => { try { if (window.BILIBA_LOG) window.BILIBA_LOG.add('salon', m); } catch (_) {} };
const toast = (m, kind) => { try { if (window.showGlobalNetToast) window.showGlobalNetToast(m, kind || 'ok'); } catch (_) {} };
const validCode = c => /^[0-9]{3,6}$/.test(String(c || ''));

const REJOIN = {
  _retry: null,
  save() {
    try {
      if (typeof NET === 'undefined' || NET.role === 'SOLO' || !validCode(NET.roomCode)) { sessionStorage.removeItem(KEY); return; }
      if (NET.role === 'CLIENT' && !NET.connected) return; // pas encore entré : rien à reprendre
      if (NET.spectating) { sessionStorage.removeItem(KEY); return; } // (v1.4) spectateur : pas de retour auto
      sessionStorage.setItem(KEY, JSON.stringify({ role: NET.role, code: String(NET.roomCode), isPublic: !!NET.isPublic, t: Date.now() }));
    } catch (_) {}
  },
  forget() { try { sessionStorage.removeItem(KEY); } catch (_) {} this.stopRetry(); },
  read() {
    try {
      const r = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (!r || !validCode(r.code) || (r.role !== 'HOST' && r.role !== 'CLIENT')) return null;
      if (!(Date.now() - Number(r.t) < MAX_AGE)) return null;
      return r;
    } catch (_) { return null; }
  },
  // Attend que le hub soit prêt (portail déverrouillé, compte chargé si besoin), puis reprend le salon.
  resumeAfterReload() {
    const r = this.read();
    try { sessionStorage.removeItem(KEY); } catch (_) {}
    if (!r) return;
    const t0 = Date.now();
    const tick = () => {
      if (typeof NET === 'undefined' || !window.BILIBA_CORE) return setTimeout(tick, 500);
      const unlocked = !window.HUB_LOCK || !window.HUB_LOCK.isUnlocked || window.HUB_LOCK.isUnlocked();
      const acc = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.getActive) ? ACCOUNTS.getActive() : null;
      const waited = Date.now() - t0;
      if (NET.role !== 'SOLO') return; // déjà dans un salon (action manuelle) : on ne touche à rien
      if ((!unlocked || !acc) && waited < 15000) return setTimeout(tick, 500);
      if (!unlocked) return;
      if (r.role === 'HOST') {
        log(`Retour automatique : réouverture du salon #${r.code}`);
        window.BILIBA_CORE.createPartyRoom(!!r.isPublic, r.code);
        toast(`🔁 Salon #${r.code} rouvert après le rechargement.`);
      } else {
        log(`Retour automatique : reconnexion au salon #${r.code}`);
        toast(`🔁 Reconnexion au salon #${r.code}…`);
        this.retryJoin(r.code, 45000);
      }
      if (window.ARCADE_HUB && window.ARCADE_HUB.refreshPartyUI) window.ARCADE_HUB.refreshPartyUI();
    };
    setTimeout(tick, 1200);
  },
  // Client : tente de (re)joindre un code jusqu'à réussir ou dépasser `forMs`.
  retryJoin(code, forMs) {
    this.stopRetry();
    const until = Date.now() + (forMs || 75000);
    let tries = 0;
    const step = () => {
      if (typeof NET === 'undefined') return;
      if (NET.role === 'CLIENT' && NET.connected) { this._retry = null; if (tries > 1) toast(`✅ De retour dans le salon #${code} !`); log(`Reconnecté au salon #${code}`); return; }
      if (NET.role === 'HOST' || (NET.role === 'CLIENT' && String(NET.roomCode) !== String(code))) { this._retry = null; return; } // autre salon choisi entre-temps
      if (Date.now() > until) { this._retry = null; toast(`Le salon #${code} n'est pas revenu.`, 'warn'); log(`Abandon du retour au salon #${code}`); return; }
      if (NET.role === 'SOLO') { tries++; window.BILIBA_CORE.joinPartyRoom(code); }
      this._retry = setTimeout(step, 2500);
    };
    step();
  },
  stopRetry() { if (this._retry) { clearTimeout(this._retry); this._retry = null; } },
  // Appelé par NET quand l'hôte annonce qu'il recharge sa page.
  onHostMayReturn(code) {
    if (!validCode(code)) return;
    toast(`⏳ L'hôte recharge sa page : reconnexion au salon #${code}…`, 'warn');
    log(`L'hôte recharge : nouvelle tentative sur #${code}`);
    setTimeout(() => this.retryJoin(code, 75000), 4000);
  }
};
window.BILIBA_REJOIN = REJOIN;

// La sauvegarde au départ est faite par core/api.js (pagehide / beforeunload), avant NET.leaveGracefully.
if (document.readyState === 'complete') REJOIN.resumeAfterReload();
else window.addEventListener('load', () => REJOIN.resumeAfterReload());
})();
