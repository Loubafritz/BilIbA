/* Shared catalog, rich geometric SVG artwork (0 AI images), and prototype mock data for BilIbA menu prototypes */
window.BILIBA_DATA = (() => {
  const GAMES = [
    {
      id: 'cs',
      short: 'CS:Source',
      name: 'Counter-Strike: Source',
      genre: 'FPS Tactique',
      eyebrow: 'FPS TACTIQUE · 5V5 & SOLO',
      desc: '9 cartes emblématiques dont Dust 2, Inferno et Mirage, 8 modes de jeu, Forge de maps intégrée et multi P2P jusqu’à 8 joueurs.',
      shortDesc: '9 cartes, 8 modes, Forge intégrée et multi P2P.',
      tags: ['9 cartes', '8 modes', 'Forge', 'Multi P2P'],
      categories: ['p2p', 'fps'],
      players: '1–8',
      online: 14,
      launchUrl: '../',
      launchLabel: 'Jouer sur le Hub',
      modes: ['Bombe 5v5', 'Deathmatch', 'Course à l’armement', 'Forge'],
      accent: '#E07A2E',
      accentSoft: '#FFF0E3',
      accentDark: '#2A1D12',
      stats: [
        { label: 'Modes', val: '8' },
        { label: 'Cartes', val: '9 + Forge' },
        { label: 'Joueurs', val: '1–8' }
      ],
      // Crisp multi-layer vector scene (100% hand-coded geometric SVG)
      artSvg: `<svg viewBox="0 0 280 160" preserveAspectRatio="xMidYMid slice" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="280" height="160" fill="#F3E5D2"/>
        <path d="M0 118 L280 118 L280 160 L0 160 Z" fill="#D9B991"/>
        <rect x="26" y="64" width="64" height="58" rx="4" fill="#C49A6C" stroke="#181A1F" stroke-width="2.5"/>
        <line x1="26" y1="84" x2="90" y2="84" stroke="#181A1F" stroke-width="2"/>
        <line x1="26" y1="102" x2="90" y2="102" stroke="#181A1F" stroke-width="2"/>
        <rect x="44" y="34" width="38" height="30" rx="4" fill="#E07A2E" stroke="#181A1F" stroke-width="2.5"/>
        <path d="M188 122 L208 42 L248 42 L264 122 Z" fill="#E6C9A2" stroke="#181A1F" stroke-width="2.5"/>
        <rect x="218" y="68" width="20" height="54" rx="10" fill="#181A1F"/>
        <circle cx="148" cy="76" r="34" stroke="#181A1F" stroke-width="2.5" stroke-dasharray="6 5"/>
        <circle cx="148" cy="76" r="16" stroke="#E07A2E" stroke-width="3"/>
        <line x1="148" y1="30" x2="148" y2="54" stroke="#181A1F" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="148" y1="98" x2="148" y2="122" stroke="#181A1F" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="102" y1="76" x2="126" y2="76" stroke="#181A1F" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="170" y1="76" x2="194" y2="76" stroke="#181A1F" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="148" cy="76" r="3.5" fill="#E07A2E"/>
      </svg>`,
      iconSvg: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="16" cy="16" r="9"/><path d="M16 3v5M16 24v5M3 16h5M24 16h5"/><circle cx="16" cy="16" r="2" fill="currentColor" stroke="none"/></svg>`
    },
    {
      id: 'rb',
      short: 'Roulé-Boulé',
      name: 'Roulé-Boulé 3D',
      genre: 'Course d’obstacles',
      eyebrow: 'COURSE D’OBSTACLES · FALL GUYS',
      desc: '15 cartes variées, agrippe, plonge, garde-robe gratuite avec skin Kofi 3D et parties jusqu’à 8 amis en ligne.',
      shortDesc: '15 cartes, agrippe, plonge et skin Kofi 3D.',
      tags: ['15 cartes', 'Skin Kofi 3D', 'Garde-robe', 'Multi P2P'],
      categories: ['p2p', 'fun'],
      players: '1–8 + Bots',
      online: 19,
      launchUrl: '../roule-boule/',
      launchLabel: 'Jouer directement',
      modes: ['Course Royale', 'Survie', 'Équipe 2v2', 'Finale Couronne'],
      accent: '#2B8AE2',
      accentSoft: '#E3F2FF',
      accentDark: '#102236',
      stats: [
        { label: 'Cartes', val: '15' },
        { label: 'Modes', val: '6' },
        { label: 'Joueurs', val: '1–8 + Bots' }
      ],
      artSvg: `<svg viewBox="0 0 280 160" preserveAspectRatio="xMidYMid slice" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="280" height="160" fill="#DDF1FF"/>
        <circle cx="228" cy="36" r="22" fill="#FFD166" stroke="#181A1F" stroke-width="2.5"/>
        <path d="M16 132 L106 94 L264 132 L264 160 L16 160 Z" fill="#5BB4FF" stroke="#181A1F" stroke-width="2.5"/>
        <rect x="44" y="74" width="46" height="22" rx="11" fill="#FF6B9D" stroke="#181A1F" stroke-width="2.5"/>
        <rect x="190" y="72" width="46" height="22" rx="11" fill="#FF6B9D" stroke="#181A1F" stroke-width="2.5"/>
        <rect x="114" y="54" width="52" height="66" rx="26" fill="#2B8AE2" stroke="#181A1F" stroke-width="2.5"/>
        <rect x="125" y="70" width="30" height="18" rx="9" fill="#FFFFFF" stroke="#181A1F" stroke-width="2"/>
        <circle cx="134" cy="79" r="3" fill="#181A1F"/>
        <circle cx="146" cy="79" r="3" fill="#181A1F"/>
        <path d="M124 46 L130 28 L140 38 L150 28 L156 46 Z" fill="#FFD166" stroke="#181A1F" stroke-width="2.5" stroke-linejoin="round"/>
      </svg>`,
      iconSvg: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 23h22l-2-13-6 5-3-7-3 7-6-5-2 13Z"/><path d="M7 27h18"/></svg>`
    },
    {
      id: 'tt',
      short: 'Turbo Tacot',
      name: 'Turbo Tacot 3D',
      genre: 'Course Arcade',
      eyebrow: 'COURSE ARCADE · DRIFT & NITRO',
      desc: '4 circuits nerveux dont Glace-Néon, dérapages turbo, objets pièges et affrontements jusqu’à 8 pilotes en P2P.',
      shortDesc: '4 circuits nerveux, dérapages turbo et objets.',
      tags: ['4 circuits', 'Glace-Néon', 'Drift Turbo', 'Multi P2P'],
      categories: ['p2p', 'fun'],
      players: '1–8',
      online: 9,
      launchUrl: '../',
      launchLabel: 'Jouer sur le Hub',
      modes: ['Grand Prix', 'Contre-la-montre', 'Duel P2P'],
      accent: '#E64833',
      accentSoft: '#FFE8E5',
      accentDark: '#2E1310',
      stats: [
        { label: 'Circuits', val: '4' },
        { label: 'Vitesse', val: '300 cc' },
        { label: 'Joueurs', val: '1–8' }
      ],
      artSvg: `<svg viewBox="0 0 280 160" preserveAspectRatio="xMidYMid slice" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="280" height="160" fill="#FFE8E2"/>
        <path d="M0 112 L280 76 L280 160 L0 160 Z" fill="#2A2F3A" stroke="#181A1F" stroke-width="2.5"/>
        <line x1="20" y1="136" x2="260" y2="104" stroke="#FFD166" stroke-width="4" stroke-dasharray="18 14" stroke-linecap="round"/>
        <line x1="24" y1="54" x2="82" y2="54" stroke="#E64833" stroke-width="3.5" stroke-linecap="round"/>
        <line x1="40" y1="68" x2="78" y2="68" stroke="#E64833" stroke-width="3.5" stroke-linecap="round"/>
        <g transform="translate(94, 48) rotate(-7)">
          <rect x="0" y="24" width="118" height="32" rx="10" fill="#E64833" stroke="#181A1F" stroke-width="2.5"/>
          <path d="M26 24 L42 6 L84 6 L96 24 Z" fill="#FFFFFF" stroke="#181A1F" stroke-width="2.5"/>
          <circle cx="28" cy="56" r="14" fill="#181A1F"/>
          <circle cx="28" cy="56" r="6" fill="#FFD166"/>
          <circle cx="92" cy="56" r="14" fill="#181A1F"/>
          <circle cx="92" cy="56" r="6" fill="#FFD166"/>
        </g>
      </svg>`,
      iconSvg: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20h22l-2-7H11l-3 4H5v3Z"/><circle cx="10" cy="22" r="2.5"/><circle cx="22" cy="22" r="2.5"/><path d="M4 11h7M6 7h9"/></svg>`
    },
    {
      id: 'bp',
      short: 'Bouée Prout',
      name: 'Bouée Prout 3D',
      genre: 'Descente Rapides',
      eyebrow: 'DESCENTE RAPIDES · FUN & KOFI 3D',
      desc: '7 zones de rapides, courants boost, sauts de cascade et personnage Kofi 3D jouable en solo ou entre amis.',
      shortDesc: '7 zones de rapides, cascades et skin Kofi 3D.',
      tags: ['7 zones', 'Skin Kofi 3D', 'Rapides', 'Multi P2P'],
      categories: ['p2p', 'fun'],
      players: '1–8',
      online: 7,
      launchUrl: '../',
      launchLabel: 'Jouer sur le Hub',
      modes: ['Descente Libre', 'Chrono Rapides', 'Multi Amis'],
      accent: '#0FA38A',
      accentSoft: '#DFF8F3',
      accentDark: '#0D2924',
      stats: [
        { label: 'Zones', val: '7' },
        { label: 'Perso', val: 'Kofi 3D' },
        { label: 'Joueurs', val: '1–8' }
      ],
      artSvg: `<svg viewBox="0 0 280 160" preserveAspectRatio="xMidYMid slice" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="280" height="160" fill="#D9F7F0"/>
        <path d="M0 98 Q45 80 90 98 T180 98 T280 98 L280 160 L0 160 Z" fill="#2EC4B6" stroke="#181A1F" stroke-width="2.5"/>
        <path d="M0 124 Q55 110 110 124 T220 124 T280 124 L280 160 L0 160 Z" fill="#0FA38A" stroke="#181A1F" stroke-width="2.5"/>
        <circle cx="140" cy="78" r="36" fill="#FF7B54" stroke="#181A1F" stroke-width="2.5"/>
        <circle cx="140" cy="78" r="15" fill="#D9F7F0" stroke="#181A1F" stroke-width="2.5"/>
        <path d="M140 42 V63 M140 93 V114 M104 78 H125 M155 78 H176" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>
        <circle cx="66" cy="52" r="8" fill="#FFFFFF" stroke="#181A1F" stroke-width="2"/>
        <circle cx="216" cy="56" r="11" fill="#FFFFFF" stroke="#181A1F" stroke-width="2"/>
      </svg>`,
      iconSvg: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="16" cy="16" r="10"/><circle cx="16" cy="16" r="4"/><path d="M16 6v6M16 20v6M6 16h6M20 16h6"/></svg>`
    },
    {
      id: 'bl',
      short: 'Breachline',
      name: 'Breachline',
      genre: 'FPS Autonome',
      eyebrow: 'FPS AUTONOME · 5V5 & 2V2',
      desc: 'FPS tactique indépendant pensé pour des manches rapides en 5v5 ou 2v2, avec visée nette et lancement instantané.',
      shortDesc: 'FPS autonome nerveux en 5v5 ou 2v2.',
      tags: ['Autonome', '5v5 / 2v2', 'Accès direct'],
      categories: ['fps'],
      players: '2v2 / 5v5',
      online: 11,
      launchUrl: '../breachline/',
      launchLabel: 'Jouer directement',
      modes: ['Assaut 5v5', 'Duo 2v2', 'Entraînement'],
      accent: '#5B6CE2',
      accentSoft: '#EAEFFF',
      accentDark: '#161A33',
      stats: [
        { label: 'Format', val: '5v5 / 2v2' },
        { label: 'Accès', val: 'Direct' },
        { label: 'Genre', val: 'FPS' }
      ],
      artSvg: `<svg viewBox="0 0 280 160" preserveAspectRatio="xMidYMid slice" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="280" height="160" fill="#E8EEFF"/>
        <rect x="28" y="24" width="224" height="112" rx="10" fill="#FFFFFF" stroke="#181A1F" stroke-width="2.5"/>
        <path d="M28 80 H112 M168 80 H252 M140 24 V56 M140 104 V136" stroke="#C7D2FE" stroke-width="2.5"/>
        <rect x="52" y="42" width="54" height="24" rx="4" fill="#5B6CE2" opacity="0.22" stroke="#5B6CE2" stroke-width="2"/>
        <rect x="174" y="94" width="54" height="24" rx="4" fill="#5B6CE2" opacity="0.22" stroke="#5B6CE2" stroke-width="2"/>
        <polygon points="140,42 174,60 174,98 140,118 106,98 106,60" fill="#5B6CE2" stroke="#181A1F" stroke-width="2.5"/>
        <path d="M128 80 L137 89 L155 70" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
      iconSvg: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><polygon points="16,4 27,10 27,22 16,28 5,22 5,10"/><path d="M11 16l3.5 3.5L21 13"/></svg>`
    },
    {
      id: 'gm',
      short: 'Guimauves',
      name: 'Guimauves en bagarre',
      genre: 'Arène Brawl',
      eyebrow: 'ARÈNE BRAWL · PHYSIQUE DÉJANTÉE',
      desc: 'Combats d’arène tout en physique : éjecte tes adversaires sur 4 arènes avec skin Kofi débloqué d’office.',
      shortDesc: '4 arènes physiques et skin Kofi inclus.',
      tags: ['4 arènes', 'Skin Kofi', 'Accès direct'],
      categories: ['fun'],
      players: '1–4',
      online: 6,
      launchUrl: '../guimauves/',
      launchLabel: 'Jouer directement',
      modes: ['Bagarre Libre', 'Roi de l’arène', 'Duel 1v1'],
      accent: '#E09B12',
      accentSoft: '#FFF5DB',
      accentDark: '#2E230B',
      stats: [
        { label: 'Arènes', val: '4' },
        { label: 'Skin', val: 'Kofi' },
        { label: 'Accès', val: 'Direct' }
      ],
      artSvg: `<svg viewBox="0 0 280 160" preserveAspectRatio="xMidYMid slice" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="280" height="160" fill="#FFF3D6"/>
        <ellipse cx="140" cy="126" rx="108" ry="20" fill="#F4C95D" stroke="#181A1F" stroke-width="2.5"/>
        <rect x="64" y="54" width="54" height="62" rx="22" transform="rotate(-10 91 85)" fill="#FF92A5" stroke="#181A1F" stroke-width="2.5"/>
        <circle cx="82" cy="78" r="3" fill="#181A1F"/><circle cx="98" cy="76" r="3" fill="#181A1F"/>
        <path d="M84 90 Q92 96 99 88" stroke="#181A1F" stroke-width="2.5" stroke-linecap="round"/>
        <rect x="160" y="52" width="54" height="62" rx="22" transform="rotate(10 187 83)" fill="#FFFFFF" stroke="#181A1F" stroke-width="2.5"/>
        <circle cx="179" cy="76" r="3" fill="#181A1F"/><circle cx="195" cy="78" r="3" fill="#181A1F"/>
        <path d="M181 88 Q188 95 196 89" stroke="#181A1F" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M134 36 L146 52 L134 52 L144 68" stroke="#E09B12" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
      iconSvg: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="6" y="6" width="20" height="20" rx="8"/><circle cx="12.5" cy="14" r="1.5" fill="currentColor" stroke="none"/><circle cx="19.5" cy="14" r="1.5" fill="currentColor" stroke="none"/><path d="M12 19.5c1.5 1.8 6.5 1.8 8 0"/></svg>`
    }
  ];

  const ONLINE_FRIENDS = [
    { name: 'Louis', status: 'Dans Roulé-Boulé', gameId: 'rb', room: '3492', color: '#2B8AE2' },
    { name: 'Maxime', status: 'Salon CS:Source', gameId: 'cs', room: '7105', color: '#E07A2E' },
    { name: 'Inès', status: 'Dans Turbo Tacot', gameId: 'tt', room: null, color: '#E64833' },
    { name: 'Théo', status: 'Disponible', gameId: null, room: null, color: '#0FA38A' }
  ];

  const PUBLIC_ROOMS = [
    { code: '3492', host: 'Louis', gameId: 'rb', count: 4, max: 8 },
    { code: '7105', host: 'Maxime', gameId: 'cs', count: 5, max: 8 },
    { code: '8821', host: 'Inès', gameId: 'tt', count: 2, max: 8 }
  ];

  const LEADERBOARD = [
    { rank: 1, name: 'Louis', badge: 'Kofi Team', score: '14 820', wins: 48, fav: 'CS:Source' },
    { rank: 2, name: 'Inès', badge: 'Pro Drift', score: '13 190', wins: 41, fav: 'Turbo Tacot' },
    { rank: 3, name: 'Maxime', badge: 'Top Couronne', score: '11 940', wins: 36, fav: 'Roulé-Boulé' },
    { rank: 4, name: 'Théo', badge: 'Vague Pro', score: '9 850', wins: 29, fav: 'Bouée Prout' },
    { rank: 5, name: 'Vous', badge: 'Kofi Team', score: '8 420', wins: 24, fav: 'Roulé-Boulé', isMe: true }
  ];

  const STORAGE_KEY = 'biliba_proto_user_v2';

  function loadUser() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return { nick: s.nick || 'Vous', selectedId: s.selectedId || 'rb' };
    } catch (_) {
      return { nick: 'Vous', selectedId: 'rb' };
    }
  }

  function saveUser(patch) {
    try {
      const cur = loadUser();
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...cur, ...patch }));
    } catch (_) {}
  }

  function getGame(id) {
    return GAMES.find(g => g.id === id) || GAMES[0];
  }

  return { GAMES, ONLINE_FRIENDS, PUBLIC_ROOMS, LEADERBOARD, loadUser, saveUser, getGame };
})();
