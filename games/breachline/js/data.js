// BREACHLINE — game data (original weapons, maps, skins, ranks, achievements)
window.BL = window.BL || {};
(function (BL) {
  'use strict';

  // ---------------------------------------------------------------- teams
  BL.TEAMS = {
    T: { id: 'T', name: 'Raiders', color: '#e0a03a', short: 'ATK' },
    CT: { id: 'CT', name: 'Wardens', color: '#5aa0e6', short: 'DEF' }
  };

  // ---------------------------------------------------------------- weapons
  // dmg: body damage, ap: armor penetration ratio, rpm, mag, res: reserve ammo,
  // rl: reload seconds, inacc: base inaccuracy (rad), move: moving inaccuracy, rec: recoil strength
  // fall: damage kept per 10m, spd: movement speed multiplier, rew: kill reward
  BL.WEAPONS = {
    knife:    { id: 'knife', name: 'Knife', type: 'knife', slot: 3, price: 0, dmg: 40, ap: 0.85, rpm: 120, spd: 1.0, rew: 1500, team: 'both' },
    vex18:    { id: 'vex18', name: 'Vex-18', type: 'pistol', slot: 2, price: 200, dmg: 28, ap: 0.47, rpm: 400, mag: 20, res: 120, rl: 2.2, inacc: 0.006, move: 0.03, rec: 0.6, fall: 0.85, spd: 0.96, rew: 300, team: 'T', hs: 4 },
    p9:       { id: 'p9', name: 'P-9 Warden', type: 'pistol', slot: 2, price: 200, dmg: 35, ap: 0.5, rpm: 352, mag: 12, res: 24, rl: 2.2, inacc: 0.005, move: 0.028, rec: 0.7, fall: 0.85, spd: 0.96, rew: 300, team: 'CT', hs: 4 },
    stinger:  { id: 'stinger', name: 'Stinger', type: 'pistol', slot: 2, price: 500, dmg: 33, ap: 0.7, rpm: 500, mag: 18, res: 90, rl: 2.2, inacc: 0.007, move: 0.03, rec: 0.75, fall: 0.85, spd: 0.96, rew: 300, team: 'both', hs: 4 },
    hammer:   { id: 'hammer', name: 'Hammer .50', type: 'pistol', slot: 2, price: 700, dmg: 53, ap: 0.93, rpm: 267, mag: 7, res: 35, rl: 2.2, inacc: 0.006, move: 0.06, rec: 1.9, fall: 0.81, spd: 0.92, rew: 300, team: 'both', hs: 4 },
    wasp:     { id: 'wasp', name: 'Wasp SMG', type: 'smg', slot: 1, price: 1050, dmg: 26, ap: 0.6, rpm: 800, mag: 30, res: 120, rl: 2.6, inacc: 0.012, move: 0.022, rec: 0.55, fall: 0.8, spd: 0.96, rew: 600, team: 'both', auto: true, hs: 4 },
    hornet:   { id: 'hornet', name: 'Hornet SMG', type: 'smg', slot: 1, price: 1250, dmg: 31, ap: 0.65, rpm: 750, mag: 25, res: 100, rl: 2.6, inacc: 0.012, move: 0.024, rec: 0.6, fall: 0.8, spd: 0.94, rew: 600, team: 'both', auto: true, hs: 4 },
    rattler:  { id: 'rattler', name: 'Rattler', type: 'shotgun', slot: 1, price: 1100, dmg: 24, ap: 0.5, rpm: 70, mag: 8, res: 32, rl: 3.2, inacc: 0.05, move: 0.06, rec: 2.4, fall: 0.5, spd: 0.88, rew: 900, team: 'both', pellets: 9, hs: 4 },
    jackal:   { id: 'jackal', name: 'Jackal AR', type: 'rifle', slot: 1, price: 1800, dmg: 30, ap: 0.77, rpm: 666, mag: 35, res: 90, rl: 3.0, inacc: 0.005, move: 0.12, rec: 0.85, fall: 0.94, spd: 0.86, rew: 300, team: 'T', auto: true, hs: 4 },
    lancer:   { id: 'lancer', name: 'Lancer AR', type: 'rifle', slot: 1, price: 2000, dmg: 30, ap: 0.7, rpm: 666, mag: 25, res: 75, rl: 3.0, inacc: 0.005, move: 0.12, rec: 0.8, fall: 0.94, spd: 0.86, rew: 300, team: 'CT', auto: true, hs: 4 },
    ravager:  { id: 'ravager', name: 'Ravager AR', type: 'rifle', slot: 1, price: 2700, dmg: 36, ap: 0.775, rpm: 600, mag: 30, res: 90, rl: 2.5, inacc: 0.004, move: 0.14, rec: 1.0, fall: 0.98, spd: 0.86, rew: 300, team: 'T', auto: true, hs: 4 },
    sentinel: { id: 'sentinel', name: 'Sentinel AR', type: 'rifle', slot: 1, price: 2900, dmg: 33, ap: 0.7, rpm: 666, mag: 30, res: 90, rl: 3.1, inacc: 0.0035, move: 0.13, rec: 0.85, fall: 0.97, spd: 0.88, rew: 300, team: 'CT', auto: true, hs: 4 },
    kestrel:  { id: 'kestrel', name: 'Kestrel Scout', type: 'sniper', slot: 1, price: 1700, dmg: 88, ap: 0.85, rpm: 48, mag: 10, res: 90, rl: 3.7, inacc: 0.002, move: 0.08, rec: 1.6, fall: 0.98, spd: 0.92, rew: 300, team: 'both', scope: 1, hs: 2.5 },
    longbow:  { id: 'longbow', name: 'Longbow', type: 'sniper', slot: 1, price: 4750, dmg: 115, ap: 0.97, rpm: 41, mag: 5, res: 30, rl: 3.7, inacc: 0.0015, move: 0.2, rec: 2.6, fall: 0.99, spd: 0.8, rew: 100, team: 'both', scope: 2, hs: 4, unscoped: 0.09 },
    he:       { id: 'he', name: 'Frag Grenade', type: 'grenade', slot: 4, price: 300, spd: 0.98, rew: 300, team: 'both', nade: 'he' },
    flash:    { id: 'flash', name: 'Flashbang', type: 'grenade', slot: 4, price: 200, spd: 0.98, rew: 300, team: 'both', nade: 'flash' },
    smoke:    { id: 'smoke', name: 'Smoke Grenade', type: 'grenade', slot: 4, price: 300, spd: 0.98, rew: 300, team: 'both', nade: 'smoke' }
  };

  BL.BUY_MENU = [
    { cat: 'Pistols', items: ['vex18', 'p9', 'stinger', 'hammer'] },
    { cat: 'Mid-tier', items: ['wasp', 'hornet', 'rattler'] },
    { cat: 'Rifles', items: ['jackal', 'lancer', 'ravager', 'sentinel', 'kestrel', 'longbow'] },
    { cat: 'Grenades', items: ['he', 'flash', 'smoke'] },
    { cat: 'Gear', items: ['vest', 'vesthelm', 'kit'] }
  ];
  BL.GEAR = {
    vest: { id: 'vest', name: 'Kevlar Vest', price: 650 },
    vesthelm: { id: 'vesthelm', name: 'Kevlar + Helmet', price: 1000 },
    kit: { id: 'kit', name: 'Defuse Kit', price: 400, team: 'CT' }
  };

  // ---------------------------------------------------------------- economy
  BL.ECON = {
    start: 800, max: 16000, win: 3250, winBomb: 3500, plantBonus: 300,
    lossLadder: [1400, 1900, 2400, 2900, 3400]
  };

  // ---------------------------------------------------------------- maps
  // Legend: # wall | . floor | c low crate | C tall crate | h low wall | A/B bomb sites
  // T attacker spawn | D defender spawn | S free spawn (deathmatch/aim) | R range target
  BL.MAPS = {
    sandfort: {
      id: 'sandfort', name: 'Sandfort', theme: 'desert', modes: ['comp', 'dm', 'casual'],
      desc: 'Sun-baked fortress town. Long lanes, a tight middle and two walled sites.',
      grid: [
        '####################################',
        '#AAAAAAAA...######DDDDDD######BBBBB#',
        '#AAcAAAAA...######DDDDDD######BBBBB#',
        '#AAAAACAA...######D....D......BBCBB#',
        '#AAAAAAAA..........D..D.......BBBBB#',
        '#AAAAAAAA...######......######BcBBB#',
        '#....h......######......######.....#',
        '#...........#....#......#....#.....#',
        '###..########....##....##....###..##',
        '#.....#.....................#......#',
        '#.....#..c.......#......#...#..c...#',
        '#..C..#......C...#......#...#......#',
        '#.....#####...####..hh..####....####',
        '#.........#...#............#.......#',
        '#.........#...#....####....#.......#',
        '####..#...#........####.......#....#',
        '#.....#...######...####...######...#',
        '#.....#........#..........#........#',
        '#..c..#........#....c.....#....C...#',
        '#.....####..####..........####..####',
        '#..........#.......####.......#....#',
        '#..........#..c....####.......#....#',
        '###...C....#.......####...c........#',
        '#..........#................#......#',
        '#....#######.....#TTTTTT#...######.#',
        '#................#TTTTTT#..........#',
        '#.......c........#TTTTTT#....c.....#',
        '#................#......#..........#',
        '####################################'
      ]
    },
    harbor: {
      id: 'harbor', name: 'Harbor', theme: 'harbor', modes: ['comp', 'dm', 'casual'],
      desc: 'Rain-soaked docks stacked with shipping containers. Close fights and long sightlines.',
      grid: [
        '##################################',
        '#BBBBBBB....#DDDDDDDD#....AAAAAAA#',
        '#BBCBBBB....#DDDDDDDD#....AAACAAA#',
        '#BBBBcBB....#........#....AAAAAAA#',
        '#BBBBBBB.........................#',
        '#BBBBBBB....###....###....AAcAAAA#',
        '#.......#....#......#....#.......#',
        '#.......#....#..CC..#....#.......#',
        '#..CC...#....#......#....#...CC..#',
        '#.......######.c..c.######.......#',
        '#............................h...#',
        '####...##...####..####...##...####',
        '#.......#...#........#...#.......#',
        '#..c....#...#..CCCC..#...#....c..#',
        '#.......#...#........#...#.......#',
        '#.......#......c..c......#.......#',
        '#..##...#####........#####...##..#',
        '#................................#',
        '#.....C......##....##......C.....#',
        '#............##....##............#',
        '######...#######TT#######...######',
        '#..........c...TTTTTT............#',
        '#..............TTTTTT.......c....#',
        '#....C.........TTTTTT.....C......#',
        '##################################'
      ]
    },
    foundry: {
      id: 'foundry', name: 'Foundry', theme: 'industrial', modes: ['comp', 'dm', 'casual'],
      desc: 'An abandoned steelworks. Heavy cover, short angles, smoke-friendly chokes.',
      grid: [
        '################################',
        '#DDDDDD...........#AAAAAAAAAAAA#',
        '#DDDDDD...........#AAAcAAAACAAA#',
        '#DDDDDD....###....#AAAAAAAAAAAA#',
        '#..........#.#.........AAAAAAAA#',
        '####...#####.#....#....AAAAAAAA#',
        '#BBBBBBB.....######....#########',
        '#BBCBBBB...............#.......#',
        '#BBBBcBB....C...h......#...c...#',
        '#BBBBBBB.......#####...........#',
        '#BBBBBBB.......#...#...........#',
        '#####..####....#...#...#####...#',
        '#..........#...#####...#.......#',
        '#..c.......#...........#...C...#',
        '#..........#....c......#.......#',
        '#....#######...####....###..####',
        '#..............#..#............#',
        '#...C..........####.......c....#',
        '#..........h.............#######',
        '#####...####..TTTTTT.....#.....#',
        '#.............TTTTTT...........#',
        '#.......c.....TTTTTT......c....#',
        '################################'
      ]
    },
    courtyard: {
      id: 'courtyard', name: 'Courtyard', theme: 'plaza', modes: ['wingman', 'duel', 'dm'],
      desc: 'Compact plaza built for 2v2. Two small sites, one fountain in the middle.',
      grid: [
        '########################',
        '#AAAAAA#DDDDDDDD#BBBBBB#',
        '#AACAAA#DDDDDDDD#BBBcBB#',
        '#AAAAAA..........BBBBBB#',
        '#AAAcAA..........BBBBBB#',
        '#......###.##.###......#',
        '#..h...#........#...h..#',
        '#......#..CCCC..#......#',
        '##..####..C..C..####..##',
        '#.........C..C.........#',
        '#.....c...CCCC...c.....#',
        '#......................#',
        '####..######..######..##',
        '#......................#',
        '#.....TTTTTTTTTTTT.....#',
        '#..c..TTTTTTTTTTTT..c..#',
        '########################'
      ]
    },
    canal: {
      id: 'canal', name: 'Canal', theme: 'harbor', modes: ['wingman', 'duel', 'dm'],
      desc: 'Narrow canal-side streets. One long bridge lane, one tight alley.',
      grid: [
        '##########################',
        '#BBBBBBBB#DDDDDD#AAAAAAAA#',
        '#BBCBBBBB#DDDDDD#AAAAcAAA#',
        '#BBBBBcBB........AAAAAAAA#',
        '#BBBBBBBB#......#AAACAAAA#',
        '#....#####......#####....#',
        '#....#..............#....#',
        '#.c..#..hhhh..hhhh..#..c.#',
        '#....#..............#....#',
        '###..####..C..C..####..###',
        '#........................#',
        '#..C....#........#....C..#',
        '#.......#........#.......#',
        '####..###TTTTTTTT###..####',
        '#.......TTTTTTTTTT.......#',
        '#..c....TTTTTTTTTT....c..#',
        '##########################'
      ]
    },
    pit: {
      id: 'pit', name: 'The Pit', theme: 'industrial', modes: ['duel', 'dm'],
      desc: 'Symmetric concrete arena for pure 1v1 duels.',
      grid: [
        '####################',
        '#TTTT..........DDDD#',
        '#TTTT..c....c..DDDD#',
        '#......#....#......#',
        '#..C...#....#...C..#',
        '#..........h.......#',
        '#....hh......hh....#',
        '#.......h..........#',
        '#..C...#....#...C..#',
        '#......#....#......#',
        '#TTTT..c....c..DDDD#',
        '#TTTT..........DDDD#',
        '####################'
      ]
    },
    crossfire: {
      id: 'crossfire', name: 'Aim: Crossfire', theme: 'aim', modes: ['duel', 'dm', 'aim'],
      desc: 'Classic symmetric aim map. Crates, lanes and nowhere to hide.',
      grid: [
        '##########################',
        '#TTTTTT............DDDDDD#',
        '#TTTTTT..C......C..DDDDDD#',
        '#........c......c........#',
        '#..CC......hhhh......CC..#',
        '#........................#',
        '#....C....C....C....C....#',
        '#........................#',
        '#..CC......hhhh......CC..#',
        '#........c......c........#',
        '#TTTTTT..C......C..DDDDDD#',
        '#TTTTTT............DDDDDD#',
        '##########################'
      ]
    },
    range: {
      id: 'range', name: 'Training Range', theme: 'aim', modes: ['aim'],
      desc: 'Target practice: flick, track and reflex drills.',
      grid: [
        '######################',
        '#....................#',
        '#.RRRRRRRRRRRRRRRRRR.#',
        '#.RRRRRRRRRRRRRRRRRR.#',
        '#.RRRRRRRRRRRRRRRRRR.#',
        '#.RRRRRRRRRRRRRRRRRR.#',
        '#....................#',
        '#....................#',
        '#....................#',
        '#.........hh.........#',
        '#....................#',
        '#.......SSSSSS.......#',
        '#.......SSSSSS.......#',
        '######################'
      ]
    }
  };

  BL.MODES = {
    comp:    { id: 'comp', name: 'Competitive 5v5', short: '5v5', teamSize: 5, rounds: 24, half: 12, win: 13, buy: 15, round: 115, bomb: true, ranked: 'comp', maps: ['sandfort', 'harbor', 'foundry'] },
    casual:  { id: 'casual', name: 'Casual 5v5', short: 'Casual', teamSize: 5, rounds: 16, half: 8, win: 9, buy: 15, round: 115, bomb: true, maps: ['sandfort', 'harbor', 'foundry'] },
    wingman: { id: 'wingman', name: 'Wingman 2v2', short: '2v2', teamSize: 2, rounds: 16, half: 8, win: 9, buy: 15, round: 90, bomb: true, ranked: 'wingman', maps: ['courtyard', 'canal'] },
    duel:    { id: 'duel', name: 'Duel 1v1', short: '1v1', teamSize: 1, rounds: 16, half: 8, win: 9, buy: 10, round: 75, bomb: false, ranked: 'duel', maps: ['pit', 'crossfire', 'courtyard', 'canal'] },
    dm:      { id: 'dm', name: 'Deathmatch', short: 'DM', teamSize: 6, ffa: true, time: 600, killLimit: 40, respawn: 2, maps: ['sandfort', 'harbor', 'foundry', 'courtyard', 'canal', 'pit', 'crossfire'] },
    aim:     { id: 'aim', name: 'Aim Training', short: 'Aim', teamSize: 1, aim: true, maps: ['range', 'crossfire'] }
  };

  BL.THEMES = {
    desert:     { sky: [0xf2c88a, 0x86b5e0], fog: 0xe7cfa6, floor: '#c9a66b', wall: '#d8b47a', wall2: '#b98d56', crate: '#8b6234', trim: '#7a5230', sun: 0xfff1d6, amb: 0.62, sunI: 1.15 },
    harbor:     { sky: [0x9aa8b4, 0x56677a], fog: 0x8796a3, floor: '#5d6266', wall: '#7b8288', wall2: '#59646d', crate: '#b3452f', crate2: '#2f6fa6', trim: '#3b4248', sun: 0xdce6f0, amb: 0.7, sunI: 0.85 },
    industrial: { sky: [0xb59a7a, 0x4a4f57], fog: 0x6e6862, floor: '#4b4a47', wall: '#7a6d60', wall2: '#5c534b', crate: '#6b7a3a', trim: '#33302c', sun: 0xffd9a8, amb: 0.6, sunI: 0.95 },
    plaza:      { sky: [0xf7d6b0, 0x9cc7e8], fog: 0xe3d6c4, floor: '#b8aa96', wall: '#e3d3bb', wall2: '#c6a983', crate: '#7d5a3c', trim: '#8a6a4c', sun: 0xfff4e0, amb: 0.65, sunI: 1.1 },
    aim:        { sky: [0xcfe0ee, 0x6d8fb3], fog: 0xb9c9d6, floor: '#8a8f96', wall: '#c7ccd2', wall2: '#9aa1a8', crate: '#e0e3e6', trim: '#4a5058', sun: 0xffffff, amb: 0.75, sunI: 0.9 }
  };

  // ---------------------------------------------------------------- cosmetics
  BL.RARITY = [
    { id: 0, name: 'Common', color: '#b0c3d9' },
    { id: 1, name: 'Uncommon', color: '#5e98d9' },
    { id: 2, name: 'Rare', color: '#4b69ff' },
    { id: 3, name: 'Epic', color: '#8847ff' },
    { id: 4, name: 'Legendary', color: '#d32ce6' },
    { id: 5, name: 'Mythic', color: '#eb4b4b' },
    { id: 6, name: 'Exotic', color: '#e4ae39' }
  ];

  // Pattern ids drawn procedurally in textures.js
  const SKIN_POOL = [
    ['Sandstorm Mesh', 'camo', ['#c8b07a', '#9a7d4d', '#6e5a37'], 0],
    ['Moss Rock', 'camo', ['#5f6b45', '#3e4730', '#8a8f62'], 0],
    ['Graphite', 'solid', ['#3a3d42', '#26282b'], 0],
    ['Bone Dry', 'digital', ['#d9d2c1', '#a89f8a', '#7c7462'], 1],
    ['Arctic Hex', 'hex', ['#dfe9f2', '#9fb4c7'], 1],
    ['Rusty Anchor', 'splatter', ['#6e3b22', '#a85b2e', '#2b2b2b'], 1],
    ['Cobalt Wave', 'waves', ['#1d3f8f', '#4f8de0', '#0f1f45'], 2],
    ['Copperhead', 'stripes', ['#b36a2e', '#3a1f10'], 2],
    ['Glacier Drift', 'marble', ['#e8f3fb', '#7fb2d9', '#3d6f99'], 2],
    ['Static Bloom', 'circuit', ['#151a22', '#38e0c2'], 3],
    ['Jade Serpent', 'waves', ['#0f5c45', '#3fbf8a', '#c9f2df'], 3],
    ['Carbon Weave', 'carbon', ['#1a1a1a', '#3c3c3c'], 3],
    ['Ember Veil', 'fade', ['#ffd23f', '#ff5e2b', '#6a1b9a'], 4],
    ['Midnight Circuit', 'circuit', ['#0b0e2a', '#9b5cff'], 4],
    ['Sakura Drift', 'marble', ['#ffe3ec', '#f59ab5', '#b23a64'], 4],
    ['Aurora', 'fade', ['#29ffc6', '#20e3b2', '#0cebeb', '#7a5cff'], 5],
    ['Ion Storm', 'galaxy', ['#05030f', '#5a2dff', '#ff3dbb'], 5],
    ['Solar Flare', 'fade', ['#fff07a', '#ff9a00', '#d10000'], 5],
    ['Toxic Spill', 'splatter', ['#1b1f12', '#9cff2e', '#e8ff7a'], 4],
    ['Velvet Night', 'galaxy', ['#0a0612', '#2a1a5e', '#c9b6ff'], 4],
    ['Lava Lamp', 'marble', ['#2a0505', '#ff4d1a', '#ffb347'], 5],
    ['Desert Bloom', 'stripes', ['#e9c46a', '#e76f51'], 2],
    ['Voltage', 'stripes', ['#111111', '#f7e01d'], 3],
    ['Coral Reef', 'hex', ['#ff7f6a', '#2ec4b6'], 3],
    ['Comet Tail', 'fade', ['#e0f7ff', '#5ac8fa', '#1d2b64'], 4],
    ['Royal Lattice', 'hex', ['#2a0f4a', '#d4af37'], 4],
    ['Candy Coat', 'fade', ['#ff9ad5', '#9ae6ff', '#fff6a3'], 3],
    ['Abyss', 'solid', ['#0b1d2e', '#04090f'], 2]
  ];

  BL.SKINS = {};
  const gunIds = ['vex18', 'p9', 'stinger', 'hammer', 'wasp', 'hornet', 'rattler', 'jackal', 'lancer', 'ravager', 'sentinel', 'kestrel', 'longbow'];
  // deterministic assignment: each gun gets 8 skins from the pool
  gunIds.forEach((g, gi) => {
    for (let k = 0; k < 8; k++) {
      const s = SKIN_POOL[(gi * 5 + k * 3) % SKIN_POOL.length];
      const id = g + ':' + s[0].toLowerCase().replace(/[^a-z]+/g, '-');
      if (BL.SKINS[id]) continue;
      BL.SKINS[id] = { id, item: g, name: s[0], pattern: s[1], colors: s[2], rarity: s[3] };
    }
  });

  BL.KNIVES = {
    combat:    { id: 'combat', name: 'Combat Knife', blade: 'straight' },
    bayonet:   { id: 'bayonet', name: 'Bayonet', blade: 'long' },
    karambit:  { id: 'karambit', name: 'Karambit', blade: 'curved' },
    butterfly: { id: 'butterfly', name: 'Butterfly Knife', blade: 'butterfly' },
    bowie:     { id: 'bowie', name: 'Bowie Knife', blade: 'bowie' },
    tanto:     { id: 'tanto', name: 'Tanto', blade: 'tanto' }
  };
  const KNIFE_FINISH = [
    ['Vanilla', 'steel', ['#c9ced4', '#8b939b'], 6],
    ['Sunset Melt', 'fade', ['#ffd23f', '#ff3d7f', '#6a3dff'], 6],
    ['Deep Ocean', 'marble', ['#021b3a', '#1e6fd9', '#9fd8ff'], 6],
    ['Tiger Claw', 'stripes', ['#f2a516', '#1a1206'], 6],
    ['Crimson Lattice', 'hex', ['#5a0a0a', '#ff2b2b'], 6],
    ['Nebula', 'galaxy', ['#05030f', '#7b2dff', '#2de2ff'], 6],
    ['Night Ops', 'solid', ['#1d2024', '#0c0d0f'], 6],
    ['Emerald Flow', 'waves', ['#013220', '#1fd17a', '#b9ffd9'], 6]
  ];
  Object.keys(BL.KNIVES).forEach(k => {
    KNIFE_FINISH.forEach(f => {
      const id = 'knife-' + k + ':' + f[0].toLowerCase().replace(/[^a-z]+/g, '-');
      BL.SKINS[id] = { id, item: 'knife', knife: k, name: f[0], pattern: f[1], colors: f[2], rarity: f[3] };
    });
  });

  BL.GLOVES = {
    sport:    { id: 'sport', name: 'Sport Gloves' },
    driver:   { id: 'driver', name: 'Driver Gloves' },
    wraps:    { id: 'wraps', name: 'Hand Wraps' },
    tactical: { id: 'tactical', name: 'Tactical Gloves' }
  };
  const GLOVE_FINISH = [
    ['Field Issue', 'solid', ['#3d3a33', '#2a2823'], 5],
    ['Neon Pulse', 'stripes', ['#111', '#39ff14'], 6],
    ['Crimson Grip', 'solid', ['#8b0f1a', '#2a0508'], 6],
    ['Arctic Camo', 'camo', ['#e9eef2', '#9aa8b3', '#5c6b77'], 6],
    ['Amethyst', 'fade', ['#2b0a3d', '#9b4dff', '#e0c3ff'], 6],
    ['Saddle', 'solid', ['#8a5a2b', '#5b3a1a'], 6]
  ];
  Object.keys(BL.GLOVES).forEach(g => {
    GLOVE_FINISH.forEach(f => {
      const id = 'glove-' + g + ':' + f[0].toLowerCase().replace(/[^a-z]+/g, '-');
      BL.SKINS[id] = { id, item: 'glove', glove: g, name: f[0], pattern: f[1], colors: f[2], rarity: f[3] };
    });
  });

  BL.CASES = [
    { id: 'origin', name: 'Origin Case', price: 250, color: '#e0a03a' },
    { id: 'night', name: 'Nightfall Case', price: 400, color: '#7b5cff' }
  ];

  // ---------------------------------------------------------------- ranks
  BL.RANKS = [
    { min: 0, name: 'Recruit', color: '#9aa4ad' },
    { min: 1000, name: 'Private', color: '#b0c3d9' },
    { min: 2500, name: 'Corporal', color: '#7fb2e5' },
    { min: 4000, name: 'Sergeant', color: '#4b8bff' },
    { min: 6000, name: 'Lieutenant', color: '#6a5cff' },
    { min: 8500, name: 'Captain', color: '#a34dff' },
    { min: 11000, name: 'Major', color: '#d32ce6' },
    { min: 14000, name: 'Colonel', color: '#ff4fa0' },
    { min: 17500, name: 'General', color: '#eb4b4b' },
    { min: 21000, name: 'Commander', color: '#ff9b2e' },
    { min: 25000, name: 'Legend', color: '#ffd23f' }
  ];
  BL.rankFor = function (r) {
    let out = BL.RANKS[0];
    for (const k of BL.RANKS) if (r >= k.min) out = k;
    return out;
  };

  BL.ACHIEVEMENTS = [
    { id: 'first_blood', name: 'First Blood', desc: 'Get your first kill.', test: s => s.kills >= 1 },
    { id: 'k100', name: 'Centurion', desc: 'Get 100 kills.', test: s => s.kills >= 100 },
    { id: 'k1000', name: 'Thousand Cuts', desc: 'Get 1,000 kills.', test: s => s.kills >= 1000 },
    { id: 'hs50', name: 'Headhunter', desc: 'Land 50 headshot kills.', test: s => s.hsKills >= 50 },
    { id: 'ace', name: 'Ace', desc: 'Kill the entire enemy team (5) in one round.', test: s => s.aces >= 1 },
    { id: 'clutch', name: 'Clutch King', desc: 'Win a round as the last one standing vs 2+.', test: s => s.clutches >= 1 },
    { id: 'plant10', name: 'Demolitionist', desc: 'Plant 10 charges.', test: s => s.plants >= 10 },
    { id: 'defuse10', name: 'Bomb Squad', desc: 'Defuse 10 charges.', test: s => s.defuses >= 10 },
    { id: 'knife', name: 'Up Close', desc: 'Get a knife kill.', test: s => s.knifeKills >= 1 },
    { id: 'noscope', name: 'No Scope Needed', desc: 'Kill with an unscoped sniper.', test: s => s.noscopes >= 1 },
    { id: 'win1', name: 'Victory', desc: 'Win a match.', test: s => s.wins >= 1 },
    { id: 'win10', name: 'Veteran', desc: 'Win 10 matches.', test: s => s.wins >= 10 },
    { id: 'mvp5', name: 'Most Valuable', desc: 'Earn 5 round MVPs.', test: s => s.mvps >= 5 },
    { id: 'collector', name: 'Collector', desc: 'Own 15 skins.', test: (s, p) => p.inventory.length >= 15 },
    { id: 'aim50', name: 'Sharpshooter', desc: 'Score 50+ in a 60s aim drill.', test: s => s.aimBest >= 50 },
    { id: 'wallet', name: 'Full Wallet', desc: 'Reach $16,000 in a match.', test: s => s.maxedMoney >= 1 }
  ];
})(window.BL);
