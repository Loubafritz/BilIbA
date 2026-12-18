// Bot AI: perception, aiming, objectives, buying
(function (BL) {
  'use strict';
  const V3 = THREE.Vector3;
  const LEVELS = [
    null,
    { name: 'Easy', react: 0.65, err: 0.07, turn: 3.2, head: 0.1, comp: 0.2, burst: 3, fov: 0.35 },
    { name: 'Normal', react: 0.42, err: 0.04, turn: 5, head: 0.25, comp: 0.5, burst: 5, fov: 0.2 },
    { name: 'Hard', react: 0.27, err: 0.022, turn: 8, head: 0.45, comp: 0.75, burst: 8, fov: 0.05 },
    { name: 'Expert', react: 0.17, err: 0.012, turn: 13, head: 0.65, comp: 0.92, burst: 12, fov: -0.1 }
  ];
  BL.BOT_LEVELS = LEVELS;
  const NAMES = ['Ash', 'Brick', 'Cinder', 'Dax', 'Echo', 'Flint', 'Grit', 'Hex', 'Ivo', 'Jett', 'Kilo', 'Lux', 'Moss', 'Nyx', 'Onyx', 'Pike', 'Quill', 'Rook', 'Sable', 'Tank', 'Umbra', 'Vex', 'Wolf', 'Yuri', 'Zed'];
  BL.botName = i => 'BOT ' + NAMES[i % NAMES.length];

  function angleTo(from, to) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
  }
  function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

  class BotBrain {
    constructor(match, e) {
      this.m = match; this.e = e;
      this.L = LEVELS[e.level] || LEVELS[2];
      this.path = []; this.pi = 0; this.goal = null; this.goalKind = null;
      this.target = null; this.seenAt = 0; this.lastSeenPos = null; this.thinkT = Math.random() * 0.2;
      this.stuckT = 0; this.lastPos = new V3(); this.strafe = 0; this.strafeT = 0; this.burst = 0; this.burstPause = 0;
      this.holdLook = null; this.plantT = 0; this.defT = 0; this.site = Math.random() < 0.5 ? 'A' : 'B';
      this.hearPos = null; this.hearT = 0; this.crouchT = 0; this.lurk = Math.random() < 0.2;
    }

    newRound() {
      this.path = []; this.goal = null; this.goalKind = null; this.holdSpot = null; this.target = null; this.lastSeenPos = null; this.hearPos = null;
      this.plantT = 0; this.defT = 0; this.burst = 0;
      const sites = Object.keys(this.m.world.sites);
      this.site = sites.length ? sites[Math.floor(Math.random() * sites.length)] : null;
      this.lurk = Math.random() < 0.2;
      this.waitUntil = this.m.now + Math.random() * 3;
    }

    buy() {
      const e = this.e, m = this.m;
      if (m.mode.ffa) {
        const pick = ['ravager', 'sentinel', 'hornet', 'longbow', 'kestrel', 'rattler', 'jackal'];
        e.giveWeapon(pick[Math.floor(Math.random() * pick.length)]);
        e.armor = 100; e.helmet = true; e.slot = 'primary';
        return;
      }
      const rifle = e.team === 'T' ? 'ravager' : 'sentinel';
      const cheapRifle = e.team === 'T' ? 'jackal' : 'lancer';
      const tryBuy = (id) => m.buy(e, id, true);
      if (!e.inv.primary) {
        if (e.money >= 4750 + 1000 && Math.random() < 0.18) tryBuy('longbow');
        else if (e.money >= BL.WEAPONS[rifle].price + 1000) tryBuy(rifle);
        else if (e.money >= BL.WEAPONS[cheapRifle].price + 650) tryBuy(cheapRifle);
        else if (e.money >= 1900 && m.roundNum > 1) tryBuy(Math.random() < 0.5 ? 'wasp' : 'hornet');
      }
      if (e.money >= 1000 && !e.helmet) tryBuy('vesthelm'); else if (e.money >= 650 && e.armor < 50) tryBuy('vest');
      if (!e.inv.primary && e.money >= 700 && e.inv.secondary !== 'hammer' && Math.random() < 0.5) tryBuy('hammer');
      if (e.team === 'CT' && e.money >= 400 && !e.kit && Math.random() < 0.6) tryBuy('kit');
      for (const n of ['smoke', 'flash', 'he']) if (e.money >= 600 && Math.random() < 0.55) tryBuy(n);
      e.slot = e.bestSlot();
    }

    setGoal(p, kind) {
      if (!p) return;
      if (this.goal && this.goal.distanceTo(p) < 1 && this.goalKind === kind) return;
      this.goal = p.clone(); this.goalKind = kind;
      this.path = this.m.world.findPath(this.e.pos, p); this.pi = 0;
    }

    randomSitePoint(k) {
      const s = this.m.world.sites[k];
      if (!s) return this.m.world.randomOpenPoint();
      for (let i = 0; i < 10; i++) {
        const c = s.cells[Math.floor(Math.random() * s.cells.length)];
        if (this.m.world.walkable(c[0], c[1])) return this.m.world.center(c[0], c[1]);
      }
      return s.center.clone();
    }

    perceive() {
      const e = this.e, m = this.m;
      const eye = e.eye();
      const fwd = e.dir().setY(0).normalize();
      let best = null, bestD = 1e9;
      for (const t of m.entities.values()) {
        if (!t.alive || t === e || (!m.ffa && t.team === e.team)) continue;
        const to = new V3().subVectors(t.pos, e.pos); const dist = to.length();
        if (dist > 120) continue;
        to.y = 0; to.normalize();
        const inFov = fwd.dot(to) > this.L.fov || dist < 4;
        if (!inFov) continue;
        const head = t.eye(); const chest = t.pos.clone(); chest.y += 1.2 - t.crouch * 0.35;
        const vis = (m.world.los(eye, head) || m.world.los(eye, chest)) && !m.fx.isSmoked(eye, chest);
        if (vis && dist < bestD && !(e.flash > m.now)) { best = t; bestD = dist; }
      }
      if (best) {
        if (this.target !== best) { this.target = best; this.seenAt = m.now; }
        this.lastSeenPos = best.pos.clone(); this.lastSeenT = m.now;
      } else this.target = null;
    }

    hear(pos) { if (!this.target) { this.hearPos = pos.clone(); this.hearT = this.m.now; } }

    update(dt, now) {
      const e = this.e, m = this.m;
      if (!e.alive) return;
      if (e.reloading && now >= e.reloadEnd) BL.finishReload(e);
      this.thinkT -= dt;
      if (this.thinkT <= 0) { this.thinkT = 0.12; this.perceive(); }
      const frozen = m.phase === 'freeze' && !m.mode.ffa;
      let moveTo = null, wantSpeed = 1, look = null;

      if (m.mode.aim) {
        // passive training bot: strafe and crouch randomly
        this.strafeT -= dt;
        if (this.strafeT <= 0) { this.strafe = [-1, 0, 1][Math.floor(Math.random() * 3)]; this.strafeT = 0.4 + Math.random() * 1.2; }
        const me = m.me;
        if (me) look = me.eye();
        const right = new V3(Math.cos(e.yaw), 0, -Math.sin(e.yaw));
        moveTo = e.pos.clone().addScaledVector(right, this.strafe * 2);
        wantSpeed = 0.7;
        this.move(dt, moveTo, wantSpeed, look);
        return;
      }

      const t = this.target;
      if (t && t.alive) {
        // combat
        const aimPart = (this.aimPart && now - this.aimPick < 1) ? this.aimPart : (this.aimPick = now, this.aimPart = Math.random() < this.L.head ? 'head' : 'chest');
        const ap = aimPart === 'head' ? t.eye().add(new V3(0, -0.02, 0)) : t.pos.clone().add(new V3(0, 1.25 - t.crouch * 0.35, 0));
        look = ap;
        if (e.slot === 'knife' || e.slot === 'nade' || e.slot === 'bomb') e.switchTo(e.bestSlot(), now);
        const w = e.weapon();
        const dist = e.pos.distanceTo(t.pos);
        // strafe-peek
        this.strafeT -= dt;
        if (this.strafeT <= 0) { this.strafe = Math.random() < 0.5 ? -1 : 1; this.strafeT = 0.3 + Math.random() * 0.6; if (e.level >= 3 && Math.random() < 0.3) this.crouchT = 1.2; }
        const reacted = now - this.seenAt > this.L.react;
        const aligned = this.aimError(ap) < this.L.err * 3 + 0.02;
        if (w && w.type !== 'knife' && reacted && aligned && !frozen) {
          if (w.type === 'rifle' || w.type === 'sniper') wantSpeed = 0; // stop to shoot
          else wantSpeed = 0.35;
          if (w.type === 'knife' && dist > 2) wantSpeed = 1;
          if (this.burstPause > now) { /* resetting spray */ }
          else if (e.ammo[w.id] && e.ammo[w.id].mag === 0) BL.startReload(e, now);
          else {
            if (w.scope && !e.scoped) e.scoped = 1;
            const ok = BL.fire(m, e, now, { extraSpread: this.L.err * (dist > 30 ? 0.6 : 0.3) });
            if (ok) {
              this.burst++;
              if (!w.auto || this.burst >= this.L.burst + (dist < 8 ? 6 : 0)) { this.burst = 0; this.burstPause = now + 0.25 + Math.random() * 0.3; e.shotsFired = 0; }
            }
          }
        } else wantSpeed = 0.5;
        if (dist > 25 && wantSpeed > 0) moveTo = t.pos;
        else {
          const right = new V3(Math.cos(e.yaw), 0, -Math.sin(e.yaw));
          moveTo = e.pos.clone().addScaledVector(right, this.strafe * 2);
        }
      } else {
        e.scoped = 0;
        if (e.slot !== e.bestSlot() && e.slot !== 'bomb' && now > e.drawEnd) e.switchTo(e.bestSlot(), now);
        if (e.ammo[e.weaponId()] && e.ammo[e.weaponId()].mag < (BL.WEAPONS[e.weaponId()] || {}).mag * 0.4) BL.startReload(e, now);
        if (frozen) { this.move(dt, null, 0, null); return; }
        const obj = this.objective(now);
        if (obj) { moveTo = obj.pos; wantSpeed = obj.speed == null ? 1 : obj.speed; look = obj.look || null; }
        this.using = !!(obj && (obj.plant || obj.defuse));
      }
      if (t && t.alive) this.using = false;
      m.handleUse(e, !!this.using, dt, now, null);
      if (this.crouchT > 0) { this.crouchT -= dt; e.crouch = Math.min(1, e.crouch + dt * 8); } else e.crouch = Math.max(0, e.crouch - dt * 8);
      this.move(dt, moveTo, wantSpeed, look);
    }

    aimError(p) {
      const e = this.e, a = angleTo(e.eye(), p);
      return Math.abs(angDiff(e.yaw, a.yaw)) + Math.abs(a.pitch - e.pitch);
    }

    objective(now) {
      const e = this.e, m = this.m;
      if (m.mode.ffa || !m.mode.bomb) {
        // hunt: go toward nearest enemy (or random point)
        if (this.lastSeenPos && now - this.lastSeenT < 4) return { pos: this.lastSeenPos };
        if (this.hearPos && now - this.hearT < 5) return { pos: this.hearPos };
        if (!this.goal || e.pos.distanceTo(this.goal) < 2 || this.goalKind !== 'hunt') {
          let near = null, nd = 1e9;
          for (const t of m.entities.values()) if (t.alive && t !== e && (m.ffa || t.team !== e.team)) { const d = t.pos.distanceTo(e.pos); if (d < nd) { nd = d; near = t; } }
          const p = near && Math.random() < 0.7 ? near.pos : m.world.randomOpenPoint();
          this.setGoal(p, 'hunt');
        }
        return { pos: this.goal };
      }
      if (this.hearPos && now - this.hearT < 3 && e.pos.distanceTo(this.hearPos) < 20) return { pos: this.hearPos, speed: 0.6 };
      const bomb = m.bomb;
      if (e.team === 'T') {
        if (bomb.state === 'dropped') { this.setGoal(bomb.pos, 'bomb'); return { pos: bomb.pos }; }
        if (bomb.state === 'planted') {
          if (!this.holdSpot || this.goalKind !== 'post') { this.holdSpot = bomb.pos.clone().add(new V3((Math.random() - .5) * 10, 0, (Math.random() - .5) * 10)); this.setGoal(this.holdSpot, 'post'); }
          return { pos: this.goal, look: bomb.pos.clone().setY(1.2) };
        }
        if (now < this.waitUntil) return null;
        const carrier = [...m.entities.values()].find(x => x.inv.bomb && x.team === 'T' && x.alive);
        const site = carrier && carrier.brain ? carrier.brain.site : this.site;
        if (!site) return null;
        if (e.inv.bomb) {
          const here = m.world.siteAt(e.pos.x, e.pos.z);
          if (here) { if (e.slot !== 'bomb') e.switchTo('bomb', now); return { pos: null, speed: 0, plant: true }; }
          if (this.goalKind !== 'site:' + site) this.setGoal(this.randomSitePoint(site), 'site:' + site);
          return { pos: this.goal, speed: 0.9 };
        }
        if (this.goalKind !== 'site:' + site) this.setGoal(this.randomSitePoint(site), 'site:' + site);
        if (e.pos.distanceTo(this.goal) < 2.5) return { pos: null, look: m.world.sites[site].center.clone().setY(1.5) };
        return { pos: this.goal };
      }
      // CT
      if (bomb.state === 'planted') {
        if (e.pos.distanceTo(bomb.pos) > 1.2) { this.setGoal(bomb.pos, 'defuse'); return { pos: bomb.pos }; }
        return { pos: null, defuse: true, look: bomb.pos.clone() };
      }
      if (!this.site) return null;
      if (this.goalKind !== 'hold:' + this.site) {
        const p = this.randomSitePoint(this.site);
        this.setGoal(p, 'hold:' + this.site);
        const tsp = m.world.spawnPoint('T', 0);
        const path = m.world.findPath(p, tsp);
        this.holdLook = (path[1] || path[0] || tsp).clone(); this.holdLook.y = 1.5;
      }
      if (e.pos.distanceTo(this.goal) < 2) return { pos: null, look: this.holdLook };
      return { pos: this.goal };
    }

    move(dt, to, speed, look) {
      const e = this.e, m = this.m, M = BL.MOVE;
      let dir = new V3();
      if (to && speed > 0) {
        let target = to;
        if (this.goal && to === this.goal && this.path.length) {
          while (this.pi < this.path.length - 1 && e.pos.distanceTo(this.path[this.pi]) < 1.0) this.pi++;
          target = this.path[this.pi];
        }
        dir.set(target.x - e.pos.x, 0, target.z - e.pos.z);
        if (dir.length() < 0.3) dir.set(0, 0, 0); else dir.normalize();
      }
      const maxSp = M.RUN * e.speedMul() * speed * (e.crouch > 0.5 ? M.CROUCH_F : 1);
      e.vel.x += (dir.x * maxSp - e.vel.x) * Math.min(1, dt * 10);
      e.vel.z += (dir.z * maxSp - e.vel.z) * Math.min(1, dt * 10);
      e.vel.y -= M.GRAV * dt;
      m.world.moveEntity(e, e.vel.x * dt, e.vel.z * dt, M.R);
      e.pos.y += e.vel.y * dt;
      const g = m.world.groundAt(e.pos.x, e.pos.z, M.R, e.pos.y + 0.6);
      if (e.pos.y <= g) { e.pos.y = g; e.vel.y = 0; e.onGround = true; }
      // stuck detection
      if (dir.lengthSq() > 0) {
        this.stuckT += dt;
        if (this.stuckT > 0.8) {
          if (e.pos.distanceTo(this.lastPos) < 0.5) { if (this.goal) { this.path = m.world.findPath(e.pos, this.goal); this.pi = 0; } e.vel.x += (Math.random() - .5) * 6; e.vel.z += (Math.random() - .5) * 6; }
          this.lastPos.copy(e.pos); this.stuckT = 0;
        }
      }
      // look
      let ty = e.yaw, tp = 0;
      if (look) { const a = angleTo(e.eye(), look); ty = a.yaw; tp = a.pitch; }
      else if (dir.lengthSq() > 0) { ty = Math.atan2(-dir.x, -dir.z); tp = 0; }
      const turn = this.L.turn * dt;
      const dyaw = angDiff(e.yaw, ty), dp = tp - e.pitch;
      e.yaw += Math.sign(dyaw) * Math.min(Math.abs(dyaw), turn * (0.4 + Math.abs(dyaw)));
      e.pitch += Math.sign(dp) * Math.min(Math.abs(dp), turn * (0.4 + Math.abs(dp)));
      // aim error wobble & recoil compensation
      if (this.target) {
        e.yaw += (Math.random() - 0.5) * this.L.err * 0.35;
        e.pitch -= e.punch.y * this.L.comp * dt * 12;
      }
      // footsteps for hearing
      const hs = Math.hypot(e.vel.x, e.vel.z);
      if (hs > M.RUN * 0.6) { this.stepAcc = (this.stepAcc || 0) + hs * dt; if (this.stepAcc > 2.3) { this.stepAcc = 0; BL.audio.play('step', e.pos); m.noise(e, 18); } }
    }
  }
  BL.BotBrain = BotBrain;
})(window.BL);
