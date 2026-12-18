/* =========================================================================
   BILIBA CORE — version & identité partagée (core/version.js)
   Chargé en premier. BILIBA_VERSION est mis à jour par tools/bump-version.js.
   BILIBA_ME : pseudo et équipe préférée du joueur, partagés par le hub,
   le salon (core/net.js), les comptes (core/accounts.js) et les jeux.
   ========================================================================= */
window.BILIBA_VERSION = 'v28.19';
window.BILIBA_ME = window.BILIBA_ME || { name: 'Vous', teamPref: 'AUTO' };
