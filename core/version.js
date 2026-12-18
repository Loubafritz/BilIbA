/* =========================================================================
   BILIBA CORE — version & identité partagée (core/version.js)
   Chargé en premier. BILIBA_VERSION est mis à jour par tools/bump-version.js.
   BILIBA_ME : pseudo et équipe préférée du joueur, partagés par le hub,
   le salon (core/net.js), les comptes (core/accounts.js) et les jeux.
   ========================================================================= */
window.BILIBA_VERSION = 'v1.7';
// Site de cette copie de Biliba : la base Firebase est partagée avec l'ancien site (dépôt biliba) ;
// chaque site n'affiche que ses propres salons publics.
window.BILIBA_SITE = 'biliba-game';
window.BILIBA_ME = window.BILIBA_ME || { name: 'Vous', teamPref: 'AUTO' };

/* BILIBA_UI : le cœur (salon, comptes) écrit dans le DOM du hub ET dans celui du jeu
   ouvert (ex. le menu de CS:Source, dans son iframe games/cs-source/). Un jeu y
   inscrit son document à l'ouverture et le retire en partant. */
window.BILIBA_UI = window.BILIBA_UI || {
  docs: [document],
  add(doc) { if (doc && !this.docs.includes(doc)) this.docs.push(doc); },
  remove(doc) { this.docs = this.docs.filter(d => d !== doc); },
  byId(id) {
    for (const d of this.docs) { try { const e = d.getElementById(id); if (e) return e; } catch (_) {} }
    return null;
  }
};
