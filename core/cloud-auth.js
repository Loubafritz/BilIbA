/* =========================================================================
   BILIBA — Connexion Firebase Authentication des comptes (v1.3)
   Chaque compte Biliba a un utilisateur Firebase « pseudo@comptes.biliba »
   (adresse fictive, jamais utilisée pour envoyer un e-mail). Google vérifie
   le mot de passe ; la base n'accepte les écritures sur un compte que de son
   propriétaire (uid) ou d'un admin (voir tools/firebase/database.rules.json).
   - window.CLOUD_AUTH : signIn / signUp / setPassword / signOut / session.
   - Toutes les écritures (PUT, PATCH, POST, DELETE) vers la base Firebase
     reçoivent automatiquement le jeton ?auth=… de la session. Les lectures
     restent publiques et ne changent pas.
   La clé ci-dessous est la clé Web PUBLIQUE du projet Firebase (identifiant du
   projet, faite pour être dans le site) : ce n'est pas un secret.
   ========================================================================= */
(() => {
'use strict';
const PUBLIC_WEB_API_KEY = 'AIzaSyC2KHxg-ov8k23VLnuF-avdOzwU2VKWyqw';
const DOMAIN = 'comptes.biliba';
const LS_KEY = 'biliba_cloud_session_v1';
const IDT = 'https://identitytoolkit.googleapis.com/v1/accounts:';
const STS = 'https://securetoken.googleapis.com/v1/token?key=' + PUBLIC_WEB_API_KEY;
const DB_HOST_RE = /^https:\/\/[a-z0-9-]+\.(?:[a-z0-9-]+\.)?(firebasedatabase\.app|firebaseio\.com)\//i;
const origFetch = window.fetch.bind(window);

const ERR_FR = {
  EMAIL_EXISTS: 'Ce pseudo a déjà un compte en ligne.',
  INVALID_LOGIN_CREDENTIALS: 'Mot de passe incorrect.',
  INVALID_PASSWORD: 'Mot de passe incorrect.',
  EMAIL_NOT_FOUND: 'Compte en ligne introuvable.',
  USER_DISABLED: 'Ce compte a été désactivé.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Trop de tentatives : réessaie dans quelques minutes.',
  OPERATION_NOT_ALLOWED: 'Connexion en ligne désactivée sur le projet Firebase.',
  NETWORK: 'Connexion au serveur impossible (hors ligne ?).'
};

let session = null;
try { session = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (_) { session = null; }
const save = () => { try { if (session) localStorage.setItem(LS_KEY, JSON.stringify(session)); else localStorage.removeItem(LS_KEY); } catch (_) {} };

const emailFor = (key, gen) => (gen ? `${key}+${gen}` : String(key)) + '@' + DOMAIN;
// Firebase exige 6 caractères minimum : on préfixe (Biliba accepte 4).
const fbPwd = pwd => 'biliba:' + String(pwd || '');

async function call(url, body) {
  let res;
  try {
    res = await origFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch (_) { return { error: 'NETWORK', msg: ERR_FR.NETWORK }; }
  let j = null; try { j = await res.json(); } catch (_) {}
  if (!res.ok) {
    const code = String((j && j.error && j.error.message) || 'HTTP_' + res.status).split(' ')[0].split(':')[0];
    return { error: code, msg: ERR_FR[code] || ('Erreur de connexion (' + code + ').') };
  }
  return j || {};
}
function setSession(j, key, gen) {
  session = {
    uid: j.localId || j.user_id || (session && session.uid),
    email: j.email || (session && session.email),
    key, gen: gen || '',
    idToken: j.idToken || j.id_token,
    refreshToken: j.refreshToken || j.refresh_token,
    exp: Date.now() + (Number(j.expiresIn || j.expires_in || 3600) - 60) * 1000
  };
  save();
  return session;
}

const CLOUD_AUTH = {
  get session() { return session; },
  emailFor,
  uid() { return session ? session.uid : null; },
  key() { return session ? session.key : null; },
  isFor(key) { return !!(session && session.key === key && session.refreshToken); },
  async signIn(key, gen, pwd) {
    const j = await call(IDT + 'signInWithPassword?key=' + PUBLIC_WEB_API_KEY, { email: emailFor(key, gen), password: fbPwd(pwd), returnSecureToken: true });
    if (j.error) return j;
    return { ok: true, session: setSession(j, key, gen) };
  },
  async signUp(key, gen, pwd) {
    const j = await call(IDT + 'signUp?key=' + PUBLIC_WEB_API_KEY, { email: emailFor(key, gen), password: fbPwd(pwd), returnSecureToken: true });
    if (j.error) return j;
    return { ok: true, session: setSession(j, key, gen) };
  },
  async setPassword(newPwd) {
    const t = await this.token();
    if (!t) return { error: 'NO_SESSION', msg: 'Reconnecte-toi pour changer le mot de passe.' };
    const j = await call(IDT + 'update?key=' + PUBLIC_WEB_API_KEY, { idToken: t, password: fbPwd(newPwd), returnSecureToken: true });
    if (j.error) return j;
    setSession(j, session.key, session.gen);
    return { ok: true };
  },
  // Jeton valide (rafraîchi si besoin), ou null sans session.
  async token() {
    if (!session || !session.refreshToken) return null;
    if (session.idToken && Date.now() < session.exp) return session.idToken;
    if (this._refreshing) return this._refreshing;
    this._refreshing = (async () => {
      let res, j = null;
      try {
        res = await origFetch(STS, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(session.refreshToken) });
        j = await res.json();
      } catch (_) { return null; }
      if (!res.ok || !j || !j.id_token) {
        const code = j && j.error && j.error.message;
        if (/TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN/.test(String(code))) { session = null; save(); }
        return null;
      }
      setSession(j, session.key, session.gen);
      return session.idToken;
    })();
    try { return await this._refreshing; } finally { this._refreshing = null; }
  },
  signOut() { session = null; save(); }
};
window.CLOUD_AUTH = CLOUD_AUTH;

// Écritures vers la base Firebase : ajoute ?auth=<jeton> (sans attendre si le jeton est encore valide,
// pour que les envois « keepalive » de fermeture de page partent tout de suite).
function withAuth(url, tok) { return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'auth=' + encodeURIComponent(tok); }
window.fetch = function (input, init) {
  try {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    if (typeof input === 'string' && method !== 'GET' && DB_HOST_RE.test(url) && !/[?&]auth=/.test(url) && session && session.refreshToken) {
      if (session.idToken && Date.now() < session.exp) return origFetch(withAuth(url, session.idToken), init);
      return CLOUD_AUTH.token().then(t => origFetch(t ? withAuth(url, t) : url, init));
    }
  } catch (_) {}
  return origFetch(input, init);
};
// Jeton rafraîchi en avance (toutes les 10 min) tant que l'onglet est ouvert.
setInterval(() => { if (session && session.refreshToken && Date.now() > session.exp - 5 * 60 * 1000) CLOUD_AUTH.token(); }, 10 * 60 * 1000);
})();
