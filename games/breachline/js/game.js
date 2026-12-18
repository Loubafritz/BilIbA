// Match: rounds, economy, bomb, network sync, HUD, stats
(function (BL) {
  'use strict';
  const V3 = THREE.Vector3;
  const $ = id => document.getElementById(id);
  const PLANT_T = 3.2, DEFUSE_T = 10, DEFUSE_KIT_T = 5, BOMB_T = 40, BUY_EXTRA = 20, END_T = 5.5;

  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

  class Match {
    constructor(cfg) {
      this.cfg = cfg;
      this.mode = BL.MODES[cfg.mode];
      this.ffa = !!this.mode.ffa;
      this.ff = !!cfg.settings.friendlyFire;
      this.host = cfg.host !== false;
      this.online = !!cfg.online;
      this.infinite = !!cfg.settings.infiniteMoney || this.ffa;
      this.now = 0; this.phase = 'freeze'; this.timeLeft = 0; this.roundNum = 1;
      this.score = { T: 0, CT: 0 }; this.losses = { T: 0, CT: 0 };
      this.bomb = { state: 'none', pos: new V3(), timer: 0, carrier: null, planter: null, mesh: null };
      this.entities = new Map();
      this.brains = [];
      this.grenades = []; this.pickups = new Map(); this.targets = [];
      this.stats = { shots: 0, hits: 0, hsKills: 0, kills: 0, deaths: 0, assists: 0, damage: 0, plants: 0, defuses: 0, knifeKills: 0, noscopes: 0, aces: 0, clutches: 0, mvps: 0, roundsWon: 0, maxMoney: 0, aimScore: 0, aimHits: 0, aimShots: 0 };
      this.killfeed = []; this.menuOpen = false; this.over = false; this.msgT = 0;
      this.netT = 0; this.rsT = 0; this.nadeSeq = 0; this.pickSeq = 0; this.timers = [];

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(BL.settings.fov, innerWidth / innerHeight, 0.05, 900);
      this.world = new BL.World(cfg.map, this.scene, BL.settings.quality);
      this.fx = new BL.FX(this.scene);

      // roster -> entities
      cfg.roster.forEach((r) => {
        const e = new BL.Entity({ id: r.id, name: r.name, team: this.ffa ? 'T' : r.team, bot: r.bot, local: r.id === BL.profile.id, level: r.level });
        if (this.ffa) e.team = r.id; // everyone is their own team
        this.entities.set(e.id, e);
        if (!e.isLocal) {
          e.model = BL.models.buildCharacter(this.ffa ? 'FFA' : r.team, null);
          this.scene.add(e.model);
          e.model.visible = false;
          if (!this.ffa && e.team === this.myTeam(cfg)) this.addTag(e);
        }
        if (e.isBot && this.host) { e.brain = new BL.BotBrain(this, e); this.brains.push(e.brain); }
        if (!e.isBot && !e.isLocal) e.net = { buf: [] };
      });
      this.me = this.entities.get(BL.profile.id);
      this.ctrl = new BL.LocalController(this, this.me);
      this.spectate = null;
      BL.game = this;
      this.bindNet();
      this.buildHUD();
      if (this.mode.aim) this.startAim(); else this.startRound(true);
    }
    myTeam(cfg) { const r = cfg.roster.find(x => x.id === BL.profile.id); return r ? r.team : 'CT'; }
    teamOf(e) { return this.ffa ? 'FFA' : e.team; }
    isMine(e) { return e.isLocal || (e.isBot && this.host); }
    hostId() { return this.cfg.hostId || BL.profile.id; }

    addTag(e) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 48;
      const g = c.getContext('2d'); g.font = 'bold 28px Rajdhani, sans-serif'; g.textAlign = 'center';
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillText(e.name, 129, 33); g.fillStyle = e.team === 'T' ? '#f3c070' : '#9cc8f5'; g.fillText(e.name, 128, 32);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
      s.scale.set(1.6, 0.3, 1); s.position.y = 2.15; s.renderOrder = 10;
      e.model.add(s); e.tag = s;
    }

    // ------------------------------------------------------------ rounds
    spawnAll() {
      const counters = { T: 0, CT: 0 };
      const list = [...this.entities.values()];
      for (const e of list) {
        if (!this.isMine(e) && this.online) { e.alive = true; e.hp = 100; continue; }
        this.spawn(e, counters[e.team] = (counters[e.team] || 0) + 1);
      }
    }
    spawn(e, i) {
      let p;
      if (this.ffa) p = this.world.randomOpenPoint(pt => { for (const o of this.entities.values()) if (o !== e && o.alive && o.pos.distanceTo(pt) < 12) return false; return true; });
      else p = this.world.spawnPoint(e.team, i || 0);
      e.pos.copy(p); e.vel.set(0, 0, 0); e.hp = 100; e.alive = true; e.crouch = 0; e.flash = 0;
      e.punch.x = e.punch.y = 0; e.reloadEnd = 0; e.reloading = null; e.scoped = 0; e.roundKills = 0; e.roundDmg = {};
      // face the map centre
      const c = new V3(this.world.W * BL.CS / 2, 0, this.world.H * BL.CS / 2);
      e.yaw = Math.atan2(-(c.x - p.x), -(c.z - p.z)); e.pitch = 0;
      if (e.model) { e.model.userData.dead = 0; }
      e.drawEnd = this.now + 0.5;
    }

    startRound(first) {
      const swap = !first && !this.ffa && this.mode.half && this.roundNum === this.mode.half + 1;
      if (swap) this.doSwap();
      this.phase = this.ffa ? 'live' : 'freeze';
      this.timeLeft = this.ffa ? this.mode.time : (this.cfg.settings.freeze != null ? this.cfg.settings.freeze : 10);
      this.roundStartAt = this.now;
      this.fx.clear();
      for (const g of this.grenades) this.scene.remove(g.mesh);
      this.grenades = [];
      this.clearPickups();
      this.bomb.state = 'none'; this.bomb.carrier = null; this.removeBombMesh();
      for (const e of this.entities.values()) {
        if (!this.isMine(e)) continue;
        const died = !e.alive;
        if (first || swap || died || this.ffa) e.resetLoadout(); else e.refill();
        if (this.infinite) e.money = BL.ECON.max;
        if (first || swap) e.money = this.infinite ? BL.ECON.max : (this.cfg.settings.startMoney || BL.ECON.start);
        e.slot = e.bestSlot();
      }
      this.spawnAll();
      if (this.host && this.mode.bomb) {
        const ts = [...this.entities.values()].filter(e => e.team === 'T');
        if (ts.length) {
          const humans = ts.filter(e => !e.isBot);
          const c = (Math.random() < 0.5 && humans.length ? humans : ts)[Math.floor(Math.random() * (Math.random() < 0.5 && humans.length ? humans.length : ts.length)) % ts.length] || ts[0];
          this.bomb.state = 'carried'; this.bomb.carrier = c.id;
        }
      }
      this.applyBombCarrier();
      for (const b of this.brains) { b.newRound(); b.buy(); }
      this.ctrl.vmWeapon = null;
      this.spectate = null;
      this.mvpCandidates = {};
      if (!first) BL.audio.play('ui', 'round');
      this.showCenter(this.ffa ? 'Deathmatch' : swap ? 'Halftime — teams switched' : 'Round ' + this.roundNum, this.ffa ? 'First to ' + this.mode.killLimit + ' kills' : this.mode.bomb ? (this.me.team === 'T' ? 'Plant the charge or eliminate the Wardens' : 'Defend the sites or eliminate the Raiders') : 'Eliminate the enemy', 2.5);
      if (this.host) this.broadcastRound(true);
      this.updateHUDStatic();
    }

    doSwap() {
      for (const e of this.entities.values()) {
        e.team = e.team === 'T' ? 'CT' : 'T';
        if (e.model) {
          const vis = e.model.visible;
          this.scene.remove(e.model);
          e.model = BL.models.buildCharacter(e.team, null); e.model.visible = vis; this.scene.add(e.model);
          if (e.team === this.me.team) this.addTag(e);
        }
        if (this.isMine(e)) { e.money = this.infinite ? BL.ECON.max : BL.ECON.start; }
      }
      const s = this.score.T; this.score.T = this.score.CT; this.score.CT = s;
      this.losses = { T: 0, CT: 0 };
    }

    applyBombCarrier() {
      for (const e of this.entities.values()) e.inv.bomb = this.bomb.state === 'carried' && this.bomb.carrier === e.id;
      if (this.me.slot === 'bomb' && !this.me.inv.bomb) this.me.slot = this.me.bestSlot();
    }

    endRound(winner, reason) {
      if (this.phase === 'end' || this.phase === 'over') return;
      this.phase = 'end'; this.timeLeft = END_T;
      this.score[winner]++;
      const loser = winner === 'T' ? 'CT' : 'T';
      this.losses[winner] = Math.max(0, this.losses[winner] - 1);
      this.losses[loser] = Math.min(4, this.losses[loser] + 1);
      // MVP: most kills on winning team
      let mvp = null, best = -1;
      for (const e of this.entities.values()) if (e.team === winner && (e.roundKills * 10 + (this.bomb.planter === e.id || this.bomb.defuser === e.id ? 15 : 0)) > best) { best = e.roundKills * 10 + (this.bomb.planter === e.id || this.bomb.defuser === e.id ? 15 : 0); mvp = e; }
      const msg = { winner, reason, mvp: mvp ? mvp.id : null, score: this.score, losses: this.losses, planted: this.bomb.planter ? true : false };
      this.onRoundEnd(msg);
      if (this.online) BL.net.send('g:rend', msg);
    }

    onRoundEnd(msg) {
      this.phase = 'end'; this.timeLeft = END_T;
      this.score = Object.assign({}, msg.score); this.losses = Object.assign({}, msg.losses);
      const ladder = BL.ECON.lossLadder;
      for (const e of this.entities.values()) {
        if (!this.isMine(e)) continue;
        if (e.team === msg.winner) e.money += msg.reason === 'bomb' ? BL.ECON.winBomb : BL.ECON.win;
        else {
          const streak = Math.max(0, (msg.losses[e.team] || 1) - 1);
          let bonus = ladder[Math.min(ladder.length - 1, streak)];
          if (msg.reason === 'time' && e.team === 'T' && e.alive) bonus = 0; // survivors of a failed attack get nothing
          if (e.team === 'T' && msg.planted) bonus += BL.ECON.plantBonus;
          e.money += bonus;
        }
        e.money = Math.min(BL.ECON.max, e.money);
        if (this.infinite) e.money = BL.ECON.max;
      }
      const me = this.me;
      const won = me.team === msg.winner;
      if (won) this.stats.roundsWon++;
      if (msg.mvp === me.id) { this.stats.mvps++; me.mvp++; }
      const mvpE = this.entities.get(msg.mvp); if (mvpE && mvpE !== me) mvpE.mvp++;
      // clutch: won as last alive vs 2+
      if (won && me.alive && this.clutchVs >= 2) this.stats.clutches++;
      if (me.roundKills >= 5) this.stats.aces++;
      if (me.money >= BL.ECON.max && !this.infinite) this.stats.maxMoney = 1;
      const reasons = { elim: 'Enemy team eliminated', bomb: 'The charge detonated', defuse: 'The charge was defused', time: 'Time ran out' };
      const tn = BL.TEAMS[msg.winner].name;
      this.banner(tn + ' win', reasons[msg.reason] + (mvpE ? ' · MVP: ' + mvpE.name : ''), msg.winner);
      BL.audio.play('ui', won ? 'win' : 'lose');
      this.clutchVs = 0;
      this.roundNum++;
      // match over?
      const half = this.mode.half;
      const winS = this.mode.win;
      if (this.score.T >= winS || this.score.CT >= winS || this.roundNum > this.mode.rounds) this.pendingOver = true;
      void half;
    }

    checkRoundEnd() {
      if (this.ffa || this.mode.aim || !this.host) return;
      if (this.phase !== 'live' && this.phase !== 'planted') return;
      const alive = { T: 0, CT: 0 };
      for (const e of this.entities.values()) if (e.alive) alive[e.team]++;
      const total = { T: 0, CT: 0 }; for (const e of this.entities.values()) total[e.team]++;
      if (total.T && total.CT) {
        if (alive.CT === 0) return this.endRound('T', 'elim');
        if (alive.T === 0 && this.phase !== 'planted') return this.endRound('CT', 'elim');
      }
    }

    // ------------------------------------------------------------ aim training
    startAim() {
      this.phase = 'live';
      this.me.resetLoadout();
      this.me.giveWeapon(this.cfg.settings.aimWeapon || 'ravager');
      this.me.slot = 'primary';
      this.infinite = true; this.me.money = BL.ECON.max;
      this.spawnAll();
      const range = this.world.spawns.R.length > 0;
      this.aimRange = range;
      this.timeLeft = range ? 60 : 99999;
      if (range) {
        const s = this.world.spawns.S[0]; const p = this.world.center(s[0], s[1]); this.me.pos.copy(p);
        this.me.yaw = 0;
        this.spawnTarget(); this.spawnTarget(); this.spawnTarget();
        this.showCenter('Aim drill — 60 seconds', 'Hit as many targets as you can. Fast hits score more.', 3);
      } else this.showCenter('Bot drill', 'Passive bots strafe and respawn. Practise your flicks.', 3);
      this.updateHUDStatic();
    }
    spawnTarget() {
      const r = this.world.spawns.R[Math.floor(Math.random() * this.world.spawns.R.length)];
      const p = this.world.center(r[0], r[1]);
      p.x += (Math.random() - .5) * 2.4; p.z += (Math.random() - .5) * 2.4; p.y = 0.6 + Math.random() * 2.4;
      const mesh = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 12), new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0x551010, roughness: 0.4 }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.04, 8, 24), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      mesh.add(disc); mesh.add(ring); mesh.position.copy(p);
      ring.lookAt(this.me.eye());
      this.scene.add(mesh);
      this.targets.push({ mesh, pos: p, born: this.now, life: 2.2, r: 0.34 });
    }

    // ------------------------------------------------------------ combat routing
    onShot(e, wid, o, d, t, heavy, res, first) {
      const w = BL.WEAPONS[wid];
      // aim targets
      if (this.targets.length && e.isLocal && wid !== 'knife') {
        let hitT = null, ht = t;
        for (const tg of this.targets) {
          const oc = new V3().subVectors(o, tg.pos); const b = oc.dot(d), c = oc.lengthSq() - tg.r * tg.r, h = b * b - c;
          if (h >= 0) { const tt = -b - Math.sqrt(h); if (tt > 0 && tt < ht) { ht = tt; hitT = tg; } }
        }
        if (first) this.stats.aimShots++;
        if (hitT) {
          const age = this.now - hitT.born;
          this.stats.aimScore += age < 0.5 ? 3 : age < 1 ? 2 : 1; this.stats.aimHits++;
          this.scene.remove(hitT.mesh); this.targets.splice(this.targets.indexOf(hitT), 1);
          this.fx.impact(hitT.pos, null, 0xff5050); BL.audio.play('hit', true); this.hitMarker(true);
          this.spawnTarget();
          t = ht;
        }
      }
      const end = o.clone().addScaledVector(d, t);
      if (wid === 'knife') { BL.audio.play('knife', e.isLocal ? null : e.pos, t < 1.9); }
      else {
        if (first !== false) BL.audio.play('shot', w.type, e.isLocal ? null : e.pos, wid);
        const muzzleWorld = e.isLocal && this.ctrl.vm.muzzle ? this.vmMuzzleWorld() : o.clone().addScaledVector(d, 0.6).add(new V3(0, -0.15, 0));
        if (Math.random() < 0.45 || w.type === 'sniper') this.fx.tracer(muzzleWorld, end);
        if (first !== false) this.fx.muzzle(e.isLocal ? muzzleWorld : muzzleWorld, w.type === 'rifle' || w.type === 'sniper');
        if (res && res.ent) this.fx.blood(res.point, d);
        else if (res && res.normal) this.fx.impact(res.point, res.normal);
      }
      if (e.isLocal || (e.isBot && this.host)) {
        this.noise(e, wid === 'knife' ? 4 : 45);
        if (this.online && first !== false) BL.net.send('g:fire', { id: e.id, w: wid, o: o.toArray().map(v => +v.toFixed(2)), d: d.toArray().map(v => +v.toFixed(3)), t: +t.toFixed(2), hit: !!(res && res.ent) });
      }
    }
    vmMuzzleWorld() {
      // approximate: project viewmodel muzzle into world in front of camera
      const cam = this.camera;
      const v = new V3(0.12, -0.1, -0.6).applyQuaternion(cam.quaternion).add(cam.position);
      return v;
    }

    noise(e, radius) {
      for (const b of this.brains) if (b.e.alive && b.e !== e && (this.ffa || b.e.team !== e.team) && b.e.pos.distanceTo(e.pos) < radius) b.hear(e.pos);
    }

    applyDamage(att, vic, dmg, head, wid, dir, ap, legs) {
      if (!vic.alive) return;
      if (att.isLocal) { this.hitMarker(head); BL.audio.play('hit', head); this.stats.hits++; }
      if (this.isMine(vic)) this.realDamage(att.id, vic, dmg, head, wid, ap == null ? 1 : ap, legs, dir);
      else if (this.online) BL.net.send('g:dmg', { to: vic.id, from: att.id, dmg, hs: head, w: wid, ap, legs, dir: dir ? dir.toArray() : null });
    }

    realDamage(attId, vic, dmg, head, wid, ap, legs, dir) {
      if (!vic.alive) return;
      if (this.phase === 'end' && !this.ffa) { /* post-round damage still counts */ }
      const att = this.entities.get(attId);
      const hp = Math.min(vic.hp, BL.armorCalc(vic, dmg, head, ap, legs));
      vic.hp -= hp;
      vic.roundDmg[attId] = (vic.roundDmg[attId] || 0) + hp;
      vic.lastHurt = this.now;
      if (att && att.isLocal) this.stats.damage += hp;
      if (vic.isLocal) {
        BL.audio.play('hurt');
        this.damageFlash(att ? att.pos : null);
        vic.punch.y += 0.012; // aim punch
        if (this.online && att && !att.isLocal) BL.net.send('g:hurtby', { to: attId, dmg: hp });
      }
      if (vic.brain && att) vic.brain.hear(att.pos);
      if (vic.hp <= 0) {
        vic.hp = 0;
        // assist: anyone else with 40+ dmg
        let assister = null;
        for (const id in vic.roundDmg) if (id !== attId && vic.roundDmg[id] >= 40) assister = id;
        const noscope = wid && BL.WEAPONS[wid] && BL.WEAPONS[wid].type === 'sniper' && att && !att.scoped;
        const msg = { v: vic.id, k: attId, w: wid, hs: head, as: assister, ns: noscope, pw: vic.inv.primary, pos: vic.pos.toArray(), dir: dir ? (dir.toArray ? dir.toArray() : dir) : null };
        this.onKill(msg);
        if (this.online) BL.net.send('g:kill', msg);
      }
    }

    onKill(msg) {
      const vic = this.entities.get(msg.v), kil = this.entities.get(msg.k);
      if (!vic) return;
      if (!vic.alive && vic.d && vic._lastKillMsg === msg) return;
      vic.alive = false; vic.hp = 0; vic._lastKillMsg = msg;
      if (msg.pos) vic.pos.fromArray(msg.pos);
      vic.d++;
      const sameTeam = kil && !this.ffa && kil.team === vic.team && kil !== vic;
      if (kil && kil !== vic) { if (sameTeam) kil.k--; else { kil.k++; kil.roundKills++; if (msg.hs) kil.hsk++; } }
      const as = msg.as && this.entities.get(msg.as); if (as) as.a++;
      // rewards for owned killers
      if (kil && this.isMine(kil) && kil !== vic && !sameTeam && !this.infinite) {
        const w = BL.WEAPONS[msg.w];
        kil.money = Math.min(BL.ECON.max, kil.money + (w ? w.rew : 300));
      }
      if (kil && kil.isLocal && kil !== vic) {
        if (!sameTeam) {
          this.stats.kills++; if (msg.hs) this.stats.hsKills++;
          if (msg.w === 'knife') this.stats.knifeKills++;
          if (msg.ns) this.stats.noscopes++;
          BL.profile.weaponKills[msg.w] = (BL.profile.weaponKills[msg.w] || 0) + 1;
          this.killNotice(vic, msg.hs);
        }
      }
      if (as && as.isLocal) this.stats.assists++;
      if (vic.isLocal) {
        this.stats.deaths++;
        this.deathAt = this.now;
        this.deathInfo(kil, msg);
        if (BL.input.locked) { /* keep lock for spectating */ }
      }
      // body animation
      if (vic.model) {
        vic.model.userData.dead = 0.001;
        const d = msg.dir ? new V3().fromArray(msg.dir) : new V3(0, 0, 1);
        const fwd = new V3(-Math.sin(vic.yaw), 0, -Math.cos(vic.yaw));
        BL.models.characterDeathDir(vic.model, d.dot(fwd) > 0 ? -1 : 1);
      }
      this.addKillfeed(kil, vic, msg);
      // bomb drop / weapon drop (host decides bomb; everyone renders weapon)
      if (this.host && this.bomb.state === 'carried' && this.bomb.carrier === vic.id) {
        this.bomb.state = 'dropped'; this.bomb.pos.copy(vic.pos); this.bomb.pos.y = 0; this.bomb.carrier = null;
        this.applyBombCarrier(); this.broadcastRound(true);
      }
      if (msg.pw && !this.ffa) this.addPickup(msg.pw, vic.pos, vic.id + ':' + (this.pickSeq++));
      // clutch tracking
      if (!this.ffa) {
        const myAlive = [...this.entities.values()].filter(e => e.team === this.me.team && e.alive);
        const enemyAlive = [...this.entities.values()].filter(e => e.team !== this.me.team && e.alive);
        if (myAlive.length === 1 && myAlive[0] === this.me && enemyAlive.length >= 2 && !this.clutchVs) this.clutchVs = enemyAlive.length;
      }
      // deathmatch respawn & score
      if (this.ffa) {
        if (this.isMine(vic)) this.later(this.mode.respawn, () => { if (this.over) return; vic.resetLoadout(); this.spawn(vic); if (vic.brain) vic.brain.buy(); else { vic.giveWeapon(this.lastDMWeapon || 'ravager'); vic.slot = 'primary'; vic.armor = 100; vic.helmet = true; } this.ctrl.vmWeapon = null; if (vic.isLocal) this.hideDeath(); });
        if (this.host && kil && kil.k >= this.mode.killLimit) this.finishMatch();
      }
      if (this.mode.aim && vic.isBot && this.host) this.later(0.7, () => { this.spawn(vic, Math.floor(Math.random() * 8)); vic.hp = 100; });
      if (this.mode.aim && vic.isLocal) this.later(1, () => { this.spawn(vic); this.hideDeath(); });
      this.renderScoreboard();
    }

    // ------------------------------------------------------------ buying
    canBuy(e) {
      if (this.ffa || this.mode.aim) return true;
      if (this.phase === 'freeze') return true;
      if (this.phase === 'live' && this.now - this.roundStartAt - (this.cfg.settings.freeze != null ? this.cfg.settings.freeze : 10) < BUY_EXTRA) return true;
      return false;
    }
    buy(e, id, silent) {
      if (!e.alive || !this.canBuy(e)) { if (!silent) BL.audio.play('ui', 'deny'); return false; }
      const w = BL.WEAPONS[id], g = BL.GEAR[id];
      const item = w || g; if (!item) return false;
      if (item.team && item.team !== 'both' && item.team !== e.team && !this.ffa) { if (!silent) BL.audio.play('ui', 'deny'); return false; }
      const price = this.infinite ? 0 : item.price;
      if (e.money < price) { if (!silent) BL.audio.play('ui', 'deny'); return false; }
      if (g) {
        if (id === 'vest') { if (e.armor >= 100) return false; e.armor = 100; }
        if (id === 'vesthelm') { if (e.armor >= 100 && e.helmet) return false; e.armor = 100; e.helmet = true; }
        if (id === 'kit') { if (e.kit) return false; e.kit = true; }
      } else if (w.type === 'grenade') {
        const before = e.inv.nades.length; e.giveWeapon(id); if (e.inv.nades.length === before) { if (!silent) BL.audio.play('ui', 'deny'); return false; }
      } else {
        if ((w.slot === 1 && e.inv.primary === id) || (w.slot === 2 && e.inv.secondary === id)) { e.ammo[id] = { mag: w.mag, res: w.res }; if (!this.infinite) return false; }
        e.giveWeapon(id);
        if (e.isLocal || e.isBot) e.switchTo(w.slot === 1 ? 'primary' : 'secondary', this.now);
        if (this.ffa && e.isLocal) this.lastDMWeapon = id;
      }
      e.money -= price;
      if (!silent) BL.audio.play('ui', 'buy');
      if (e.isLocal) { this.ctrl.vmWeapon = null; this.renderBuyMenu(); }
      return true;
    }
    dropCurrent(e) {
      const wid = e.weaponId(); const w = BL.WEAPONS[wid];
      if (wid === 'bomb' && e.inv.bomb) {
        if (this.host) { this.bomb.state = 'dropped'; this.bomb.pos.copy(e.pos).add(e.dir().setY(0).multiplyScalar(1.2)); this.bomb.pos.y = 0; this.bomb.carrier = null; this.applyBombCarrier(); this.broadcastRound(true); }
        else BL.net.send('g:bombdrop', { pos: e.pos.toArray() });
        e.slot = e.bestSlot(); return;
      }
      if (!w || w.type === 'knife' || w.type === 'grenade') return;
      const pid = e.id + ':' + (this.pickSeq++);
      const pos = e.pos.clone().add(e.dir().setY(0).normalize().multiplyScalar(1.4));
      this.addPickup(wid, pos, pid, e.ammo[wid]);
      if (this.online) BL.net.send('g:drop', { w: wid, p: pos.toArray(), id: pid, am: e.ammo[wid] });
      if (w.slot === 1) e.inv.primary = null; else e.inv.secondary = null;
      e.slot = e.bestSlot(); e.lastPickBlock = this.now + 1;
    }
    addPickup(wid, pos, id, ammo) {
      if (this.pickups.has(id)) return;
      const g = BL.models.buildGun(wid, null, true).group;
      g.scale.setScalar(1.3); g.rotation.set(0, Math.random() * 6, Math.PI / 2);
      const p = pos.clone ? pos.clone() : new V3().fromArray(pos); p.y = 0.06;
      g.position.copy(p);
      this.scene.add(g);
      this.pickups.set(id, { id, w: wid, pos: p, mesh: g, ammo: ammo ? Object.assign({}, ammo) : null });
    }
    removePickup(id) { const p = this.pickups.get(id); if (p) { this.scene.remove(p.mesh); this.pickups.delete(id); } }
    clearPickups() { for (const id of [...this.pickups.keys()]) this.removePickup(id); }

    // ------------------------------------------------------------ use: plant/defuse/pickup
    handleUse(e, holding, dt, now, ctrl) {
      const site = this.mode.bomb ? this.world.siteAt(e.pos.x, e.pos.z) : null;
      // pickups (auto when slot empty, E to swap)
      if (e.isLocal) {
        for (const p of this.pickups.values()) {
          if (p.pos.distanceTo(e.pos) > 1.3 || (e.lastPickBlock && now < e.lastPickBlock)) continue;
          const w = BL.WEAPONS[p.w];
          const empty = w.slot === 1 ? !e.inv.primary : !e.inv.secondary;
          if (empty || (BL.input.hit(BL.settings.keys.use))) {
            if (!empty) this.dropCurrentSlot(e, w.slot);
            e.giveWeapon(p.w); if (p.ammo) e.ammo[p.w] = p.ammo;
            this.removePickup(p.id);
            if (this.online) BL.net.send('g:pick', { id: p.id });
            e.switchTo(w.slot === 1 ? 'primary' : 'secondary', now); this.ctrl.vmWeapon = null;
            BL.audio.play('draw');
            return;
          }
        }
      }
      // planting
      if (e.inv.bomb && e.slot === 'bomb' && site && (this.phase === 'live') && holding && e.onGround) {
        e.plantProg = (e.plantProg || 0) + dt;
        if (ctrl) ctrl.planting = true;
        if (Math.floor(e.plantProg * 3) !== Math.floor((e.plantProg - dt) * 3)) BL.audio.play('plantTick', e.isLocal ? null : e.pos);
        if (e.plantProg >= PLANT_T) {
          e.plantProg = 0; if (ctrl) ctrl.planting = false;
          if (e.isLocal) this.stats.plants++;
          const pos = e.pos.clone(); pos.y = 0;
          if (this.host) this.plantBomb(e.id, pos); else BL.net.send('g:plant', { id: e.id, pos: pos.toArray() });
          e.inv.bomb = false; e.slot = e.bestSlot();
        }
      } else { e.plantProg = 0; if (ctrl) ctrl.planting = false; }
      // defusing
      if (e.team === 'CT' && this.bomb.state === 'planted' && holding && e.pos.distanceTo(this.bomb.pos) < 1.6) {
        const need = e.kit ? DEFUSE_KIT_T : DEFUSE_T;
        e.defProg = (e.defProg || 0) + dt;
        this.defusing = e.id;
        if (e.defProg >= need) {
          e.defProg = 0; this.defusing = null;
          if (e.isLocal) this.stats.defuses++;
          if (this.host) this.defuseBomb(e.id); else BL.net.send('g:defuse', { id: e.id });
        }
      } else if (e.defProg) { e.defProg = 0; if (this.defusing === e.id) this.defusing = null; }
      if (e.isLocal) {
        const p = e.plantProg ? e.plantProg / PLANT_T : e.defProg ? e.defProg / (e.kit ? DEFUSE_KIT_T : DEFUSE_T) : 0;
        this.progress(p, e.plantProg ? 'Planting charge…' : 'Defusing' + (e.kit ? ' (kit)' : '') + '…');
      }
    }
    dropCurrentSlot(e, slot) { const keep = e.slot; e.slot = slot === 1 ? 'primary' : 'secondary'; this.dropCurrent(e); e.slot = keep; }

    plantBomb(id, pos) {
      if (this.bomb.state === 'planted' || this.phase !== 'live') return;
      this.bomb.state = 'planted'; this.bomb.pos.copy(pos); this.bomb.timer = BOMB_T; this.bomb.planter = id; this.bomb.carrier = null;
      this.phase = 'planted'; this.timeLeft = BOMB_T;
      const pe = this.entities.get(id); if (pe && this.isMine(pe) && !this.infinite) pe.money = Math.min(BL.ECON.max, pe.money + 300);
      this.applyBombCarrier();
      this.broadcastRound(true);
    }
    defuseBomb(id) {
      if (this.bomb.state !== 'planted') return;
      this.bomb.state = 'defused'; this.bomb.defuser = id;
      this.broadcastRound(true);
      this.endRound('CT', 'defuse');
    }
    removeBombMesh() { if (this.bomb.mesh) { this.scene.remove(this.bomb.mesh); this.bomb.mesh = null; } }
    syncBombMesh() {
      const b = this.bomb;
      const show = b.state === 'planted' || b.state === 'dropped' || b.state === 'defused';
      if (!show) { this.removeBombMesh(); return; }
      if (!b.mesh) {
        const g = new THREE.Group();
        g.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.18, 0.3), BL.models.std(0x3a3226, 0.7, 0.1)));
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 })); led.position.set(0.1, 0.1, 0); g.add(led);
        g.userData.led = led;
        this.scene.add(g); b.mesh = g;
      }
      b.mesh.position.set(b.pos.x, 0.09, b.pos.z);
    }

    // ------------------------------------------------------------ grenades
    throwGrenade(e, power) {
      const type = e.weaponId();
      if (!type || !BL.WEAPONS[type] || BL.WEAPONS[type].type !== 'grenade') return;
      e.inv.nades.splice(e.inv.nades.indexOf(type), 1);
      const o = e.eye(); const d = e.dir();
      const v = d.clone().multiplyScalar(17 * power).add(new V3(0, 2.2 * power, 0)).add(new V3(e.vel.x, 0, e.vel.z).multiplyScalar(0.8));
      const id = e.id + ':' + (this.nadeSeq++);
      this.spawnGrenade(e.id, BL.WEAPONS[type].nade, o.addScaledVector(d, 0.4), v, id);
      if (this.online && this.isMine(e)) BL.net.send('g:nade', { id, owner: e.id, type: BL.WEAPONS[type].nade, p: o.toArray(), v: v.toArray() });
      e.slot = e.inv.nades.length ? 'nade' : e.bestSlot(); e.drawEnd = this.now + 0.5;
      if (e.isLocal) this.ctrl.vmWeapon = null;
    }
    spawnGrenade(owner, type, pos, vel, id) {
      this.grenades.push(new BL.Grenade(this, owner, type, pos, vel, id));
    }
    onGrenade(g) {
      const p = g.pos;
      if (g.type === 'he') {
        this.fx.explosion(p); BL.audio.play('explode', p);
        for (const e of this.entities.values()) {
          if (!e.alive || !this.isMine(e)) continue;
          const c = e.pos.clone(); c.y += 1;
          const dist = c.distanceTo(p);
          if (dist > 9 || !this.world.los(p.clone().add(new V3(0, 0.3, 0)), c)) continue;
          const owner = this.entities.get(g.owner);
          if (owner && !this.ffa && owner.team === e.team && owner !== e && !this.ff) continue;
          const dmg = 98 * Math.pow(1 - dist / 9, 1.4);
          if (dmg >= 1) this.realDamage(g.owner, e, dmg, false, 'he', 0.57, false, null);
        }
      } else if (g.type === 'flash') {
        this.fx.flashPop(p); BL.audio.play('flash', p);
        for (const e of this.entities.values()) {
          if (!e.alive) continue;
          const eye = e.eye(); const dist = eye.distanceTo(p);
          if (dist > 30 || !this.world.los(p.clone().add(new V3(0, 0.15, 0)), eye)) continue;
          const to = p.clone().sub(eye).normalize();
          const facing = e.dir().dot(to);
          let dur = (facing > 0.5 ? 4.2 : facing > 0 ? 2.2 : 0.9) * Math.max(0.25, 1 - dist / 30);
          if (e.isLocal) { this.flashLocal(dur); BL.audio.play('ring', Math.min(3, dur)); }
          if (e.isBot) e.flash = this.now + dur * 0.8;
        }
      } else if (g.type === 'smoke') {
        this.fx.smoke(p.clone().setY(0), 18); BL.audio.play('smoke', p);
      }
    }

    // ------------------------------------------------------------ network
    bindNet() {
      if (!this.online) return;
      const n = BL.net;
      const on = (t, fn) => { n.handlers[t] = [fn]; };
      on('g:st', (d, from) => {
        const e = this.entities.get(from); if (!e || e.isLocal) return;
        e.net.buf.push({ t: performance.now(), p: d.p, y: d.y, pi: d.pi });
        if (e.net.buf.length > 20) e.net.buf.shift();
        e.crouch = d.c; e.scoped = d.sc; e.netWeapon = d.w; e.team = this.ffa ? e.id : (d.tm || e.team);
        if (d.a && !e.alive && (this.ffa || this.mode.aim || this.phase === 'freeze')) { e.alive = true; e.hp = 100; if (e.model) e.model.userData.dead = 0; }
        e.hp = d.hp; e.armor = d.ar || 0; e.helmet = !!d.hm;
      });
      on('g:bots', (list) => {
        if (this.host) return;
        for (const b of list) {
          const e = this.entities.get(b.id); if (!e) continue;
          if (!e.net) e.net = { buf: [] };
          e.net.buf.push({ t: performance.now(), p: b.p, y: b.y, pi: b.pi });
          if (e.net.buf.length > 20) e.net.buf.shift();
          e.crouch = b.c; e.netWeapon = b.w; e.hp = b.hp;
          if (b.a && !e.alive) { e.alive = true; if (e.model) e.model.userData.dead = 0; }
          e.money = b.m;
        }
      });
      on('g:rs', (d) => { if (!this.host) this.applyRoundState(d); });
      on('g:fire', (d) => {
        const e = this.entities.get(d.id); if (!e) return;
        const o = new V3().fromArray(d.o), dir = new V3().fromArray(d.d);
        const end = o.clone().addScaledVector(dir, d.t);
        this.onShot(e, d.w, o, dir, d.t, false, d.hit ? { ent: true, point: end } : { normal: new V3(0, 1, 0).negate().multiplyScalar(-1), point: end });
      });
      on('g:dmg', (d) => {
        if (d.to !== BL.profile.id && !(this.host && this.entities.get(d.to) && this.entities.get(d.to).isBot)) return;
        const v = this.entities.get(d.to); if (!v) return;
        this.realDamage(d.from, v, d.dmg, d.hs, d.w, d.ap == null ? 1 : d.ap, d.legs, d.dir ? new V3().fromArray(d.dir) : null);
      });
      on('g:kill', (d) => this.onKill(d));
      on('g:nade', (d) => this.spawnGrenade(d.owner, d.type, new V3().fromArray(d.p), new V3().fromArray(d.v), d.id));
      on('g:plant', (d) => { if (this.host) this.plantBomb(d.id, new V3().fromArray(d.pos)); });
      on('g:defuse', (d) => { if (this.host) this.defuseBomb(d.id); });
      on('g:bombdrop', (d) => { if (this.host && this.bomb.state === 'carried') { this.bomb.state = 'dropped'; this.bomb.pos.fromArray(d.pos); this.bomb.pos.y = 0; this.bomb.carrier = null; this.applyBombCarrier(); this.broadcastRound(true); } });
      on('g:drop', (d) => this.addPickup(d.w, d.p, d.id, d.am));
      on('g:pick', (d) => this.removePickup(d.id));
      on('g:rend', (d) => { if (!this.host) this.onRoundEnd(d); });
      on('g:rstart', (d) => {
        if (this.host) return;
        this.roundNum = d.rn; this.score = d.score;
        this.startRoundClient(d);
      });
      on('g:over', (d) => { if (!this.host) this.finishMatch(d); });
      on('g:hurtby', () => {});
      n.on('peer-left', (id) => {
        const e = this.entities.get(id);
        if (e && !e.isBot) { e.alive = false; if (e.model) e.model.visible = false; this.addKillfeed(null, e, { w: 'left' }); this.entities.delete(id); this.renderScoreboard(); }
      });
      n.on('host-left', () => { this.showCenter('Host left the lobby', 'Returning to menu…', 3); setTimeout(() => BL.ui.leaveMatch(), 2500); });
    }

    startRoundClient(d) {
      // non-host mirror of startRound for own entity
      const swap = d.swap;
      if (swap) this.doSwap();
      this.score = d.score;
      this.phase = this.ffa ? 'live' : 'freeze';
      this.timeLeft = d.tl; this.roundStartAt = this.now;
      this.fx.clear(); this.grenades.forEach(g => this.scene.remove(g.mesh)); this.grenades = []; this.clearPickups();
      const e = this.me;
      const died = !e.alive;
      if (d.first || swap || died) e.resetLoadout(); else e.refill();
      if (d.first || swap) e.money = this.infinite ? BL.ECON.max : BL.ECON.start;
      if (this.infinite) e.money = BL.ECON.max;
      e.slot = e.bestSlot();
      const idx = [...this.entities.values()].filter(x => x.team === e.team).indexOf(e) + 1;
      this.spawn(e, idx);
      for (const o of this.entities.values()) if (!o.isLocal) { o.alive = true; o.hp = 100; if (o.model) o.model.userData.dead = 0; }
      this.ctrl.vmWeapon = null; this.spectate = null; this.hideDeath();
      this.showCenter(swap ? 'Halftime — teams switched' : 'Round ' + this.roundNum, this.mode.bomb ? (e.team === 'T' ? 'Plant the charge or eliminate the Wardens' : 'Defend the sites or eliminate the Raiders') : 'Eliminate the enemy', 2.5);
      BL.audio.play('ui', 'round');
      this.updateHUDStatic();
    }

    broadcastRound(force) {
      if (!this.online || !this.host) return;
      BL.net.send('g:rs', { ph: this.phase, tl: +this.timeLeft.toFixed(1), rn: this.roundNum, score: this.score, losses: this.losses, bomb: { s: this.bomb.state, p: this.bomb.pos.toArray(), c: this.bomb.carrier, pl: this.bomb.planter } });
      void force;
    }
    applyRoundState(d) {
      this.phase = d.ph; this.timeLeft = d.tl; this.roundNum = d.rn; this.score = d.score; this.losses = d.losses;
      const prev = this.bomb.state;
      this.bomb.state = d.bomb.s; this.bomb.pos.fromArray(d.bomb.p); this.bomb.carrier = d.bomb.c; this.bomb.planter = d.bomb.pl;
      if (prev !== this.bomb.state && this.bomb.state === 'planted') this.showCenter('Charge planted', '', 2);
      this.applyBombCarrier();
    }

    sendState() {
      const e = this.me;
      BL.net.send('g:st', { p: [+e.pos.x.toFixed(2), +e.pos.y.toFixed(2), +e.pos.z.toFixed(2)], y: +e.yaw.toFixed(3), pi: +e.pitch.toFixed(3), c: +e.crouch.toFixed(2), w: e.weaponId(), a: e.alive, hp: e.hp, ar: Math.round(e.armor), hm: e.helmet, sc: e.scoped, tm: e.team });
      if (this.host) {
        const list = [];
        for (const b of this.entities.values()) if (b.isBot) list.push({ id: b.id, p: [+b.pos.x.toFixed(2), +b.pos.y.toFixed(2), +b.pos.z.toFixed(2)], y: +b.yaw.toFixed(3), pi: +b.pitch.toFixed(3), c: +b.crouch.toFixed(2), w: b.weaponId(), a: b.alive, hp: b.hp, m: b.money });
        if (list.length) BL.net.send('g:bots', list);
      }
    }

    interpolate(e) {
      const buf = e.net && e.net.buf; if (!buf || !buf.length) return;
      const rt = performance.now() - 110;
      let a = buf[0], b = buf[buf.length - 1];
      for (let i = 0; i < buf.length - 1; i++) if (buf[i].t <= rt && buf[i + 1].t >= rt) { a = buf[i]; b = buf[i + 1]; break; }
      const k = b.t === a.t ? 1 : Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t)));
      const nx = a.p[0] + (b.p[0] - a.p[0]) * k, ny = a.p[1] + (b.p[1] - a.p[1]) * k, nz = a.p[2] + (b.p[2] - a.p[2]) * k;
      const dt = Math.max(0.001, this._dt || 0.016);
      e.vel.set((nx - e.pos.x) / dt, 0, (nz - e.pos.z) / dt);
      e.pos.set(nx, ny, nz);
      let dy = b.y - a.y; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      e.yaw = a.y + dy * k; e.pitch = a.pi + (b.pi - a.pi) * k;
    }

    later(sec, fn) { this.timers.push({ at: this.now + sec, fn }); }

    // ------------------------------------------------------------ main loop
    update(dt) {
      if (this.over) return;
      dt = Math.min(dt, 0.05);
      this._dt = dt;
      this.now += dt;
      const now = this.now;
      if (this.timers.length) { const due = this.timers.filter(t => t.at <= now); this.timers = this.timers.filter(t => t.at > now); due.forEach(t => t.fn()); }
      // timers (host authoritative, clients predict)
      this.timeLeft -= dt;
      if (this.host) this.hostTimers(now);
      else if (this.phase === 'end' && this.timeLeft < -2 && !this.pendingOver) { /* wait for host */ }

      // local
      this.ctrl.update(dt, now);
      // punch recovery
      for (const e of this.entities.values()) {
        const rec = dt * (e.shotsFired > 0 && (e.isLocal ? BL.input.mouse.l : true) ? 1.4 : 5);
        e.punch.x *= Math.max(0, 1 - rec); e.punch.y *= Math.max(0, 1 - rec);
        if (!e.isLocal) { if (now > e.nextFire + 0.35) e.shotsFired = 0; }
        e.spray = Math.max(0, e.spray - dt * (e.isLocal && BL.input.mouse.l ? 0 : 12));
      }
      // bots
      if (this.host) for (const b of this.brains) b.update(dt, now);
      // remote humans / bots (non-host)
      for (const e of this.entities.values()) if (!this.isMine(e)) this.interpolate(e);
      // grenades
      for (const g of this.grenades) g.update(dt);
      this.grenades = this.grenades.filter(g => !g.done);
      // host: bomb pickup
      if (this.host && this.bomb.state === 'dropped') {
        for (const e of this.entities.values()) if (e.alive && e.team === 'T' && e.pos.distanceTo(this.bomb.pos) < 1.2) { this.bomb.state = 'carried'; this.bomb.carrier = e.id; this.applyBombCarrier(); this.broadcastRound(true); if (e.isLocal) BL.audio.play('draw'); break; }
      }
      // bomb beeps
      if (this.bomb.state === 'planted') {
        this.bomb.beepT = (this.bomb.beepT || 0) - dt;
        const rem = this.phase === 'planted' ? this.timeLeft : 0;
        if (this.bomb.beepT <= 0 && rem > 0) { this.bomb.beepT = Math.max(0.12, rem / BOMB_T * 1.1); BL.audio.play('beep', this.bomb.pos, rem < 10); if (this.bomb.mesh) this.bomb.mesh.userData.led.visible = !this.bomb.mesh.userData.led.visible; }
      }
      this.syncBombMesh();
      // aim targets
      if (this.targets.length) {
        for (const t of [...this.targets]) if (now - t.born > t.life) { this.scene.remove(t.mesh); this.targets.splice(this.targets.indexOf(t), 1); this.spawnTarget(); }
        if (this.aimRange && this.timeLeft <= 0) this.finishMatch();
      }
      // models
      for (const e of this.entities.values()) {
        if (!e.model) continue;
        e.model.visible = e.alive || (e.model.userData.dead > 0 && e.model.userData.dead < 1) || (!e.alive && e.model.userData.dead >= 1 && this.phase !== 'freeze');
        if (!e.alive && !e.model.userData.dead) e.model.visible = false;
        e.model.position.copy(e.pos);
        e.model.rotation.y = e.yaw;
        BL.models.setCharacterWeapon(e.model, e.alive ? (this.isMine(e) ? e.weaponId() : (e.netWeapon || 'knife')) : null);
        BL.models.animateCharacter(e.model, { speed: Math.hypot(e.vel.x, e.vel.z) / BL.MOVE.RUN, crouch: e.crouch, pitch: e.pitch, dt, dead: !e.alive });
      }
      this.fx.update(dt);
      // network send
      if (this.online) {
        this.netT -= dt;
        if (this.netT <= 0) { this.netT = 0.05; this.sendState(); }
        if (this.host) { this.rsT -= dt; if (this.rsT <= 0) { this.rsT = 0.5; this.broadcastRound(); } }
      }
      if (this.host) this.checkRoundEnd();
      this.updateCamera(dt);
      this.updateHUD(dt);
      BL.input.endFrame();
    }

    hostTimers() {
      if (this.ffa) { if (this.timeLeft <= 0) this.finishMatch(); return; }
      if (this.mode.aim) return;
      if (this.phase === 'freeze' && this.timeLeft <= 0) { this.phase = 'live'; this.timeLeft = this.mode.round; this.broadcastRound(true); }
      else if (this.phase === 'live' && this.timeLeft <= 0) {
        if (this.mode.bomb) this.endRound('CT', 'time');
        else {
          // duel timeout: more HP left wins
          let hp = { T: 0, CT: 0 }; for (const e of this.entities.values()) if (e.alive) hp[e.team] += e.hp;
          this.endRound(hp.T > hp.CT ? 'T' : 'CT', 'time');
        }
      } else if (this.phase === 'planted' && this.timeLeft <= 0) {
        this.bomb.state = 'exploded';
        this.fx.explosion(this.bomb.pos); BL.audio.play('explode', this.bomb.pos);
        for (const e of this.entities.values()) if (e.alive && this.isMine(e)) { const d = e.pos.distanceTo(this.bomb.pos); if (d < 22) this.realDamage(this.bomb.planter || e.id, e, 500 * Math.pow(1 - d / 22, 2), false, 'bomb', 1, false, null); }
        this.removeBombMesh();
        this.endRound('T', 'bomb');
      } else if (this.phase === 'end' && this.timeLeft <= 0) {
        if (this.pendingOver) { this.finishMatch(); return; }
        this.startRound(false);
        if (this.online) BL.net.send('g:rstart', { rn: this.roundNum, score: this.score, tl: this.timeLeft, swap: this.mode.half && this.roundNum === this.mode.half + 1 });
      }
    }

    updateCamera(dt) {
      const cam = this.camera, e = this.me;
      let target = e;
      if (!e.alive && !this.ffa && !this.mode.aim && this.now - (this.deathAt || 0) > 2.5) {
        const mates = [...this.entities.values()].filter(x => x.alive && x.team === e.team);
        if (mates.length) {
          if (!this.spectate || !this.spectate.alive || BL.input.mouse.lp) {
            const i = this.spectate ? mates.indexOf(this.spectate) : -1;
            this.spectate = mates[(i + 1) % mates.length];
          }
          target = this.spectate;
        }
      }
      if (target === e && !e.alive) {
        // death cam: look down from above body
        const p = e.pos.clone().add(new V3(0, 2.6, 2.2));
        cam.position.lerp(p, Math.min(1, dt * 3));
        cam.lookAt(e.pos.x, e.pos.y + 0.4, e.pos.z);
      } else {
        const eye = target.eye();
        cam.position.copy(eye);
        const py = target === e ? e.punch.y * 0.55 : 0, px = target === e ? e.punch.x * 0.55 : 0;
        cam.rotation.set(0, 0, 0, 'YXZ');
        cam.rotation.order = 'YXZ';
        cam.rotation.y = target.yaw - px; cam.rotation.x = target.pitch + py;
      }
      if (target.model) target.model.visible = target !== this.spectate;
      const w = e.weapon();
      let fov = BL.settings.fov;
      if (e.alive && e.scoped && w && w.scope) fov = e.scoped === 2 ? 12 : (w.scope === 2 ? 32 : 30);
      if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
      const L = BL.audio.listener; L.x = cam.position.x; L.y = cam.position.y; L.z = cam.position.z; L.yaw = cam.rotation.y;
    }

    render(renderer) {
      renderer.autoClear = true;
      renderer.render(this.scene, this.camera);
      if (this.me.alive) {
        renderer.autoClear = false;
        renderer.clearDepth();
        const vm = this.ctrl.vm;
        if (Math.abs(vm.cam.fov - BL.settings.viewmodelFov) > 0.1) vm.setFov(BL.settings.viewmodelFov);
        vm.update(this._dt || 0.016, this.me, this.now);
        renderer.render(vm.scene, vm.cam);
        renderer.autoClear = true;
      }
    }
    resize(w, h) {
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      this.ctrl.vm.cam.aspect = w / h; this.ctrl.vm.cam.updateProjectionMatrix();
    }

    // ------------------------------------------------------------ end of match
    finishMatch(d) {
      if (this.over) return;
      this.over = true; this.phase = 'over';
      if (this.host && this.online && !d) BL.net.send('g:over', { score: this.score });
      if (d && d.score) this.score = d.score;
      BL.ui.matchEnded(this);
    }

    results() {
      const me = this.me, s = this.stats;
      let result = 'draw';
      if (this.mode.aim) result = 'practice';
      else if (this.ffa) {
        const sorted = [...this.entities.values()].sort((a, b) => b.k - a.k);
        result = sorted[0] === me ? 'win' : (sorted.indexOf(me) < sorted.length / 2 ? 'draw' : 'loss');
      } else {
        const my = this.score[me.team], their = this.score[me.team === 'T' ? 'CT' : 'T'];
        result = my > their ? 'win' : my < their ? 'loss' : 'draw';
      }
      return { result, k: me.k, d: me.d, a: me.a, hs: s.hsKills, adr: this.roundNum > 1 ? Math.round(s.damage / Math.max(1, this.roundNum - 1)) : s.damage, mvps: s.mvps, score: Object.assign({}, this.score), team: me.team };
    }

    // ------------------------------------------------------------ HUD
    buildHUD() {
      $('hud').classList.remove('hidden');
      $('hud').classList.toggle('ffa', this.ffa);
      $('hud').classList.toggle('aim', !!this.mode.aim);
      $('killfeed').innerHTML = '';
      this.drawCrosshair();
      this.radarCtx = $('radar').getContext('2d');
      this.renderScoreboard();
    }
    updateHUDStatic() {
      $('hud-mode').textContent = this.mode.name + ' · ' + this.world.map.name;
      this.renderScoreboard();
    }
    showCenter(a, b, t) {
      const el = $('center-msg');
      el.innerHTML = '<b>' + esc(a) + '</b>' + (b ? '<span>' + esc(b) + '</span>' : '');
      el.classList.add('show');
      clearTimeout(this._cm); this._cm = setTimeout(() => el.classList.remove('show'), (t || 2) * 1000);
    }
    banner(a, b, team) {
      const el = $('round-banner');
      el.className = 'show team-' + team;
      el.innerHTML = '<b>' + esc(a) + '</b><span>' + esc(b) + '</span>';
      clearTimeout(this._bn); this._bn = setTimeout(() => el.className = '', 4000);
    }
    progress(p, label) {
      const el = $('use-progress');
      if (p > 0) { el.classList.add('show'); el.querySelector('i').style.width = (p * 100) + '%'; el.querySelector('span').textContent = label; }
      else el.classList.remove('show');
    }
    hitMarker(head) {
      const el = $('hitmarker'); el.className = 'show' + (head ? ' head' : '');
      clearTimeout(this._hm); this._hm = setTimeout(() => el.className = '', 120);
    }
    killNotice(vic, hs) {
      const el = $('kill-notice');
      const n = this.me.roundKills;
      el.innerHTML = '<span class="skull">' + '✕'.repeat(Math.min(5, Math.max(1, this.ffa ? 1 : n))) + '</span>' + (hs ? ' <em>HEADSHOT</em>' : '') + '<small>' + esc(vic.name) + '</small>';
      el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    }
    damageFlash(fromPos) {
      const el = $('dmg-flash'); el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
      if (fromPos) {
        const d = new V3().subVectors(fromPos, this.me.pos);
        const ang = Math.atan2(d.x, d.z) - Math.atan2(-Math.sin(this.me.yaw), -Math.cos(this.me.yaw));
        const ind = $('dmg-dir'); ind.style.transform = 'translate(-50%,-50%) rotate(' + (-ang) + 'rad)';
        ind.classList.remove('show'); void ind.offsetWidth; ind.classList.add('show');
      }
    }
    flashLocal(dur) {
      const el = $('flash-overlay');
      el.style.transition = 'none'; el.style.opacity = 1;
      void el.offsetWidth;
      el.style.transition = 'opacity ' + dur + 's cubic-bezier(.7,0,.9,.6) ' + Math.min(1.2, dur * 0.3) + 's';
      el.style.opacity = 0;
      this.me.flash = this.now + dur;
    }
    deathInfo(kil, msg) {
      const el = $('death-info');
      const w = BL.WEAPONS[msg.w];
      el.innerHTML = kil && kil !== this.me ? '<span>Killed by</span><b>' + esc(kil.name) + '</b><small>' + esc(w ? w.name : msg.w === 'bomb' ? 'Charge' : msg.w) + (msg.hs ? ' · headshot' : '') + ' · ' + Math.max(0, kil.hp) + ' HP left</small>' : '<b>You died</b>';
      el.classList.add('show');
    }
    hideDeath() { $('death-info').classList.remove('show'); }
    addKillfeed(kil, vic, msg) {
      const kf = $('killfeed');
      const row = document.createElement('div');
      const cls = e => e ? (this.ffa ? (e.isLocal ? 'me' : 'ffa') : (e.team === 'T' ? 't' : 'ct')) : '';
      const w = BL.WEAPONS[msg.w];
      const wn = msg.w === 'left' ? 'left the game' : w ? w.name : msg.w === 'bomb' ? 'Charge' : (msg.w || '');
      row.className = 'kf' + ((kil && kil.isLocal) || vic.isLocal ? ' mine' : '');
      row.innerHTML = (kil && kil !== vic ? '<b class="' + cls(kil) + '">' + esc(kil.name) + '</b>' : '') +
        (msg.as && this.entities.get(msg.as) ? ' + <b class="' + cls(this.entities.get(msg.as)) + '">' + esc(this.entities.get(msg.as).name) + '</b>' : '') +
        '<i>' + esc(wn) + (msg.hs ? ' ◎' : '') + (msg.ns ? ' ⌀' : '') + '</i><b class="' + cls(vic) + '">' + esc(vic.name) + '</b>';
      kf.prepend(row);
      while (kf.children.length > 6) kf.lastChild.remove();
      setTimeout(() => row.classList.add('fade'), 6000);
      setTimeout(() => row.remove(), 7000);
    }

    drawCrosshair(spread) {
      const c = $('crosshair'), g = c.getContext('2d'), x = BL.settings.xhair;
      const S = c.width = c.height = 120; const m = S / 2;
      g.clearRect(0, 0, S, S);
      const gap = x.gap + (x.dynamic ? (spread || 0) : 0), len = x.size * 2, th = x.thick;
      const lines = [[m - th / 2, m - gap - len, th, len], [m - th / 2, m + gap, th, len], [m - gap - len, m - th / 2, len, th], [m + gap, m - th / 2, len, th]];
      if (x.tstyle) lines.shift();
      g.globalAlpha = x.alpha;
      if (x.style !== 'dot') {
        if (x.outline) { g.fillStyle = '#000'; for (const l of lines) g.fillRect(l[0] - 1, l[1] - 1, l[2] + 2, l[3] + 2); }
        g.fillStyle = x.color; for (const l of lines) g.fillRect(l[0], l[1], l[2], l[3]);
      }
      if (x.dot || x.style === 'dot') { if (x.outline) { g.fillStyle = '#000'; g.fillRect(m - th / 2 - 1, m - th / 2 - 1, th + 2, th + 2); } g.fillStyle = x.color; g.fillRect(m - th / 2, m - th / 2, th, th); }
    }

    updateHUD(dt) {
      const e = this.me;
      this.hudT = (this.hudT || 0) - dt;
      // crosshair dynamic gap
      const w = e.weapon();
      const spread = w ? Math.min(14, BL.inaccuracy(e, w) * 180) : 0;
      if (Math.abs(spread - (this._lastSpread || 0)) > 0.4) { this._lastSpread = spread; this.drawCrosshair(spread); }
      const scoped = e.alive && e.scoped && w && w.scope;
      $('scope').classList.toggle('show', !!scoped);
      $('crosshair').style.display = scoped || !e.alive || (w && w.type === 'sniper' && !BL.settings.xhair.sniper) ? 'none' : '';
      if (this.hudT > 0) return;
      this.hudT = 0.08;
      $('hp').textContent = Math.max(0, Math.ceil(e.hp));
      $('hp').parentElement.classList.toggle('low', e.hp <= 25);
      $('armor').textContent = Math.round(e.armor);
      $('helmet').style.opacity = e.helmet ? 1 : 0.25;
      $('money').textContent = '$' + e.money;
      $('money').parentElement.style.visibility = this.ffa || this.mode.aim ? 'hidden' : '';
      const am = w && e.ammo[w.id];
      $('ammo').innerHTML = w && w.mag ? '<b>' + am.mag + '</b><span>/ ' + am.res + '</span>' : w && w.type === 'grenade' ? '<b>' + e.inv.nades.length + '</b><span>nades</span>' : '<b>∞</b>';
      $('weapon-name').textContent = e.slot === 'bomb' ? 'Charge' : w ? (BL.equippedSkin(w.id) && w.type !== 'grenade' ? w.name + ' | ' + BL.equippedSkin(w.id).name : w.type === 'knife' ? (BL.equippedSkin('knife') ? BL.KNIVES[BL.equippedSkin('knife').knife].name + ' | ' + BL.equippedSkin('knife').name : 'Knife') : w.name) : '';
      $('kit-icon').style.display = e.kit ? '' : 'none';
      $('bomb-icon').style.display = e.inv.bomb ? '' : 'none';
      $('reloading').style.display = e.reloadEnd > this.now ? '' : 'none';
      // slots list
      const slots = [['1', e.inv.primary], ['2', e.inv.secondary], ['3', 'knife'], ['4', e.inv.nades.length ? e.inv.nades.join(' ') : null], ['5', e.inv.bomb ? 'bomb' : null]];
      const cur = { primary: '1', secondary: '2', knife: '3', nade: '4', bomb: '5' }[e.slot];
      $('slots').innerHTML = slots.filter(s => s[1]).map(s => '<div class="' + (s[0] === cur ? 'on' : '') + '"><kbd>' + s[0] + '</kbd>' + esc(s[1] === 'bomb' ? 'Charge' : s[0] === '4' ? s[1].split(' ').map(n => BL.WEAPONS[n].name.split(' ')[0]).join(' · ') : (BL.WEAPONS[s[1]] || {}).name || s[1]) + '</div>').join('');
      // timer & score
      const tl = this.phase === 'planted' ? null : this.timeLeft;
      $('timer').textContent = this.mode.aim && !this.aimRange ? '∞' : tl == null ? '' : fmtTime(tl);
      $('timer').classList.toggle('bomb', this.phase === 'planted');
      $('timer').classList.toggle('freeze', this.phase === 'freeze');
      if (this.ffa) {
        const sorted = [...this.entities.values()].sort((a, b) => b.k - a.k);
        $('score-t').textContent = e.k; $('score-ct').textContent = sorted[0] ? sorted[0].k : 0;
        $('score-t-label').textContent = 'You'; $('score-ct-label').textContent = 'Leader';
      } else if (this.mode.aim) {
        $('score-t').textContent = this.stats.aimScore; $('score-ct').textContent = this.stats.aimShots ? Math.round(this.stats.aimHits / this.stats.aimShots * 100) + '%' : '-';
        $('score-t-label').textContent = 'Score'; $('score-ct-label').textContent = 'Accuracy';
      } else {
        $('score-t').textContent = this.score.T; $('score-ct').textContent = this.score.CT;
        $('score-t-label').textContent = BL.TEAMS.T.name; $('score-ct-label').textContent = BL.TEAMS.CT.name;
        // alive pips
        const pip = team => [...this.entities.values()].filter(x => x.team === team).map(x => '<i class="' + (x.alive ? 'a' : '') + '"></i>').join('');
        $('alive-t').innerHTML = pip('T'); $('alive-ct').innerHTML = pip('CT');
      }
      $('bomb-status').className = this.phase === 'planted' ? 'show' : '';
      $('buy-hint').style.display = this.canBuy(e) && e.alive && !this.mode.aim && !this.menuOpen ? '' : 'none';
      if (this.phase === 'planted') $('bomb-status').textContent = 'Charge planted at ' + (this.world.siteAt(this.bomb.pos.x, this.bomb.pos.z) || '?') + (this.defusing ? ' — defusing' : '');
      $('fps').style.display = BL.settings.showFps ? '' : 'none';
      this.drawRadar();
      if (BL.input.down(BL.settings.keys.scores)) { $('scoreboard').classList.add('show'); this.renderScoreboard(); } else $('scoreboard').classList.remove('show');
    }

    drawRadar() {
      const g = this.radarCtx, wd = this.world, S = 180;
      const c = g.canvas; if (c.width !== S) { c.width = c.height = S; }
      const sc = S / Math.max(wd.W, wd.H);
      g.clearRect(0, 0, S, S);
      g.fillStyle = 'rgba(10,14,18,0.6)'; g.fillRect(0, 0, S, S);
      const ox = (S - wd.W * sc) / 2, oz = (S - wd.H * sc) / 2;
      for (let z = 0; z < wd.H; z++) for (let x = 0; x < wd.W; x++) {
        const ch = wd.ch(x, z);
        if (ch === '#') continue;
        g.fillStyle = ch === 'A' || ch === 'B' ? 'rgba(200,70,60,0.55)' : 'c'.includes(ch) || ch === 'C' || ch === 'h' ? 'rgba(120,120,110,0.7)' : 'rgba(170,170,160,0.35)';
        g.fillRect(ox + x * sc, oz + z * sc, sc + 0.5, sc + 0.5);
      }
      g.font = 'bold 12px Rajdhani,sans-serif'; g.fillStyle = 'rgba(255,255,255,0.8)';
      for (const k in wd.sites) { const s = wd.sites[k]; g.fillText(k, ox + s.center.x / BL.CS * sc - 4, oz + s.center.z / BL.CS * sc + 4); }
      const dot = (e, col, r) => { const x = ox + e.pos.x / BL.CS * sc, y = oz + e.pos.z / BL.CS * sc; g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); return [x, y]; };
      for (const e of this.entities.values()) {
        if (!e.alive || e === this.me) continue;
        const mate = !this.ffa && e.team === this.me.team;
        if (mate) dot(e, e.team === 'T' ? '#f0b24a' : '#6cb2f5', 3);
        else if (this.world.los(this.me.eye(), e.eye()) && !this.fx.isSmoked(this.me.eye(), e.eye())) dot(e, '#ff4040', 3);
      }
      if (this.bomb.state === 'dropped' || this.bomb.state === 'planted') { g.fillStyle = this.bomb.state === 'planted' ? '#ff3030' : '#ffd23f'; const x = ox + this.bomb.pos.x / BL.CS * sc, y = oz + this.bomb.pos.z / BL.CS * sc; g.fillRect(x - 3, y - 3, 6, 6); }
      if (this.me.alive) {
        const [x, y] = dot(this.me, '#ffffff', 3.5);
        g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.sin(this.me.yaw) * 10, y - Math.cos(this.me.yaw) * 10); g.stroke();
      }
    }

    renderScoreboard() {
      const sb = $('scoreboard'); if (!sb) return;
      const row = e => '<tr class="' + (e.isLocal ? 'me ' : '') + (e.alive ? '' : 'dead') + '"><td>' + esc(e.name) + (e.isBot ? ' <small>BOT</small>' : '') + (e.inv.bomb && e.team === this.me.team ? ' <small class="bomb">●</small>' : '') + '</td><td>' + (this.isMine(e) || (!this.ffa && e.team === this.me.team) ? '$' + e.money : '') + '</td><td>' + e.k + '</td><td>' + e.d + '</td><td>' + e.a + '</td><td>' + (e.mvp ? '★' + e.mvp : '') + '</td><td>' + (e.k ? Math.round(e.hsk / e.k * 100) : 0) + '%</td></tr>';
      const head = '<tr><th>Player</th><th>Money</th><th>K</th><th>D</th><th>A</th><th>MVP</th><th>HS</th></tr>';
      const sorted = arr => arr.sort((a, b) => b.k - a.k || a.d - b.d);
      if (this.ffa || this.mode.aim) {
        sb.innerHTML = '<h3>' + esc(this.mode.name) + ' · ' + esc(this.world.map.name) + '</h3><table>' + head + sorted([...this.entities.values()]).map(row).join('') + '</table>';
        return;
      }
      const t = sorted([...this.entities.values()].filter(e => e.team === 'T'));
      const ct = sorted([...this.entities.values()].filter(e => e.team === 'CT'));
      sb.innerHTML = '<h3>' + esc(this.mode.name) + ' · ' + esc(this.world.map.name) + ' · Round ' + Math.min(this.roundNum, this.mode.rounds) + '</h3>' +
        '<div class="sb-team ct"><div class="sb-head"><b>' + BL.TEAMS.CT.name + '</b><span>' + this.score.CT + '</span></div><table>' + head + ct.map(row).join('') + '</table></div>' +
        '<div class="sb-team t"><div class="sb-head"><b>' + BL.TEAMS.T.name + '</b><span>' + this.score.T + '</span></div><table>' + head + t.map(row).join('') + '</table></div>';
    }

    renderBuyMenu() {
      const el = $('buy-menu'); if (!el.classList.contains('show')) return;
      const e = this.me;
      const owned = id => e.inv.primary === id || e.inv.secondary === id || e.inv.nades.includes(id) || (id === 'vest' && e.armor >= 100) || (id === 'vesthelm' && e.armor >= 100 && e.helmet) || (id === 'kit' && e.kit);
      el.querySelector('.buy-money').textContent = this.infinite ? 'Unlimited money' : '$' + e.money;
      el.querySelector('.buy-cats').innerHTML = BL.BUY_MENU.map(cat => '<div class="buy-cat"><h4>' + cat.cat + '</h4>' + cat.items.map(id => {
        const it = BL.WEAPONS[id] || BL.GEAR[id];
        if (!this.ffa && it.team && it.team !== 'both' && it.team !== e.team) return '';
        const price = this.infinite ? 0 : it.price;
        const cant = e.money < price;
        const skin = BL.equippedSkin(id);
        return '<button class="buy-item' + (cant ? ' cant' : '') + (owned(id) ? ' owned' : '') + '" data-buy="' + id + '"><span class="bi-name">' + esc(it.name) + '</span>' + (skin ? '<span class="bi-skin" style="color:' + BL.RARITY[skin.rarity].color + '">' + esc(skin.name) + '</span>' : '') + '<span class="bi-price">$' + it.price + '</span>' + (it.dmg ? '<span class="bi-stats">DMG ' + it.dmg + (it.pellets ? '×' + it.pellets : '') + ' · ' + it.rpm + ' RPM · ' + (it.mag || '') + ' rds</span>' : '') + '</button>';
      }).join('') + '</div>').join('');
    }

    dispose() {
      this.world.dispose();
      this.fx.clear();
      $('hud').classList.add('hidden');
      for (const t of ['g:st', 'g:bots', 'g:rs', 'g:fire', 'g:dmg', 'g:kill', 'g:nade', 'g:plant', 'g:defuse', 'g:bombdrop', 'g:drop', 'g:pick', 'g:rend', 'g:rstart', 'g:over', 'g:hurtby', 'peer-left', 'host-left']) BL.net.off(t);
      if (BL.game === this) BL.game = null;
    }
  }
  BL.Match = Match;
  BL.esc = esc;
})(window.BL);
