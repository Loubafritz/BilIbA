// Visual effects: tracers, impacts, blood, muzzle flash, smoke, explosions
(function (BL) {
  'use strict';
  function spriteTex(kind) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    if (kind === 'flash') { gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.3, 'rgba(255,200,80,0.9)'); gr.addColorStop(1, 'rgba(255,120,0,0)'); }
    else if (kind === 'smoke') { gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); }
    else if (kind === 'blood') { gr.addColorStop(0, 'rgba(160,10,10,1)'); gr.addColorStop(1, 'rgba(90,0,0,0)'); }
    else { gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); }
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); return t;
  }

  class FX {
    constructor(scene) {
      this.scene = scene;
      this.items = [];
      this.decals = [];
      this.smokes = [];
      this.tex = { flash: spriteTex('flash'), smoke: spriteTex('smoke'), blood: spriteTex('blood'), spark: spriteTex('spark') };
      this.decalGeo = new THREE.PlaneGeometry(0.09, 0.09);
      this.decalMat = new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
      this.tracerMat = new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.8 });
    }

    add(obj, life, update) { this.scene.add(obj); this.items.push({ obj, life, max: life, update }); }

    tracer(a, b) {
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      if (len < 2) return;
      const start = a.clone().addScaledVector(dir, 1.2 / len);
      const geo = new THREE.BufferGeometry().setFromPoints([start, start.clone().addScaledVector(dir, Math.min(len, 6) / len)]);
      const line = new THREE.Line(geo, this.tracerMat.clone());
      const speed = 220;
      let travelled = 0;
      this.add(line, len / speed + 0.02, (it, dt) => {
        travelled += speed * dt;
        const p = geo.attributes.position;
        const s = Math.min(len, 1.2 + travelled), e = Math.min(len, s + 5);
        p.setXYZ(0, a.x + dir.x * s / len, a.y + dir.y * s / len, a.z + dir.z * s / len);
        p.setXYZ(1, a.x + dir.x * e / len, a.y + dir.y * e / len, a.z + dir.z * e / len);
        p.needsUpdate = true;
      });
    }

    impact(point, normal, color) {
      // decal
      if (normal) {
        const d = new THREE.Mesh(this.decalGeo, this.decalMat);
        d.position.copy(point).addScaledVector(normal, 0.01);
        d.lookAt(point.clone().add(normal));
        this.scene.add(d); this.decals.push(d);
        if (this.decals.length > 120) { const o = this.decals.shift(); this.scene.remove(o); }
      }
      // sparks / dust
      for (let i = 0; i < 5; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.spark, color: color || 0xcfb38a, transparent: true, depthWrite: false }));
        s.scale.setScalar(0.12 + Math.random() * 0.1);
        s.position.copy(point);
        const v = new THREE.Vector3((Math.random() - .5) * 2, Math.random() * 2, (Math.random() - .5) * 2);
        if (normal) v.addScaledVector(normal, 2);
        this.add(s, 0.35, (it, dt) => { s.position.addScaledVector(v, dt); v.y -= 6 * dt; s.material.opacity = it.life / it.max; });
      }
    }

    blood(point, dir) {
      for (let i = 0; i < 6; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.blood, transparent: true, depthWrite: false }));
        s.scale.setScalar(0.2 + Math.random() * 0.25);
        s.position.copy(point);
        const v = new THREE.Vector3((Math.random() - .5) * 1.5, Math.random() * 1.5, (Math.random() - .5) * 1.5).addScaledVector(dir || new THREE.Vector3(), 1.5);
        this.add(s, 0.5, (it, dt) => { s.position.addScaledVector(v, dt); v.y -= 5 * dt; s.scale.multiplyScalar(1 + dt * 1.5); s.material.opacity = it.life / it.max; });
      }
    }

    muzzle(pos, big) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.flash, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.scale.setScalar(big ? 0.9 : 0.55); s.position.copy(pos);
      s.material.rotation = Math.random() * Math.PI;
      this.add(s, 0.05);
    }

    explosion(pos) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.flash, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.position.copy(pos); s.position.y += 0.5;
      this.add(s, 0.45, (it) => { const k = 1 - it.life / it.max; s.scale.setScalar(1 + k * 7); s.material.opacity = 1 - k; });
      const light = new THREE.PointLight(0xffa040, 6, 18);
      light.position.copy(pos); light.position.y += 1;
      this.add(light, 0.3, (it) => { light.intensity = 6 * it.life / it.max; });
      for (let i = 0; i < 10; i++) {
        const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.smoke, color: 0x444444, transparent: true, depthWrite: false, opacity: 0.6 }));
        sm.position.copy(pos); const v = new THREE.Vector3((Math.random() - .5) * 4, Math.random() * 3, (Math.random() - .5) * 4);
        this.add(sm, 1.6, (it, dt) => { sm.position.addScaledVector(v, dt); v.multiplyScalar(0.96); sm.scale.setScalar(1 + (1 - it.life / it.max) * 3); sm.material.opacity = 0.6 * it.life / it.max; });
      }
    }

    flashPop(pos) {
      const light = new THREE.PointLight(0xffffff, 10, 25);
      light.position.copy(pos);
      this.add(light, 0.15, (it) => { light.intensity = 10 * it.life / it.max; });
    }

    // Smoke volume: blocks vision (bots use isSmoked)
    smoke(pos, dur) {
      const group = new THREE.Group(); group.position.copy(pos);
      const puffs = [];
      for (let i = 0; i < 34; i++) {
        const m = new THREE.SpriteMaterial({ map: this.tex.smoke, color: 0xb8bcc0, transparent: true, depthWrite: false, opacity: 0 });
        const s = new THREE.Sprite(m);
        const a = Math.random() * Math.PI * 2, r = Math.random() * 3.2;
        s.userData.target = new THREE.Vector3(Math.cos(a) * r, 0.6 + Math.random() * 2.6, Math.sin(a) * r);
        s.scale.setScalar(2.4 + Math.random() * 1.6);
        group.add(s); puffs.push(s);
      }
      const sm = { pos: pos.clone(), r: 3.8, life: dur, group };
      this.smokes.push(sm);
      this.add(group, dur, (it, dt) => {
        const age = it.max - it.life;
        const grow = Math.min(1, age / 1.2), fade = Math.min(1, it.life / 2.5);
        for (const s of puffs) {
          s.position.lerp(s.userData.target, Math.min(1, dt * 2));
          s.material.opacity = 0.92 * grow * fade;
          s.material.rotation += dt * 0.05;
        }
        sm.r = 3.8 * fade; sm.life = it.life;
      });
    }

    isSmoked(a, b) {
      for (const s of this.smokes) {
        if (s.life <= 0.5) continue;
        const c = s.pos.clone(); c.y = 1.5;
        // segment-sphere distance
        const ab = new THREE.Vector3().subVectors(b, a), ac = new THREE.Vector3().subVectors(c, a);
        const t = Math.max(0, Math.min(1, ac.dot(ab) / ab.lengthSq()));
        const p = a.clone().addScaledVector(ab, t);
        if (p.distanceTo(c) < s.r) return true;
      }
      return false;
    }

    update(dt) {
      for (let i = this.items.length - 1; i >= 0; i--) {
        const it = this.items[i];
        it.life -= dt;
        if (it.update) it.update(it, dt);
        if (it.life <= 0) {
          this.scene.remove(it.obj);
          if (it.obj.material && it.obj.material !== this.decalMat) it.obj.material.dispose && it.obj.material.dispose();
          if (it.obj.geometry && it.obj.geometry !== this.decalGeo) it.obj.geometry.dispose();
          this.items.splice(i, 1);
        }
      }
      this.smokes = this.smokes.filter(s => s.life > 0);
    }

    clear() {
      for (const it of this.items) this.scene.remove(it.obj);
      for (const d of this.decals) this.scene.remove(d);
      this.items = []; this.decals = []; this.smokes = [];
    }
  }
  BL.FX = FX;
})(window.BL);
