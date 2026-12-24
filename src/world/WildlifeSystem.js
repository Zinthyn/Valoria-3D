import * as THREE from 'three';
import { ANIMALS } from '../config/portfolioData.js';
import { createButterflyWingTexture } from '../engine/ProceduralArt.js';

/**
 * ============================================================================
 *  V5 LIVING WILDLIFE ECOSYSTEM — 6 UNIQUE 3D ANIMALS (ZERO CLONES!)
 * ============================================================================
 *  - Strictly 1 unique GLB per animal species:
 *      1. Biscuit the Plaza Pup       (Dog1.glb — dog_walk, dog_chigouliang)
 *      2. Barnaby the Meadow Stag     (Deer1.glb — deer_walk)
 *      3. Ember the Woodland Fox      (Fox1.glb — walk, run, sit, idle, xiuwen)
 *      4. Zephyr the Kilima Steed     (Horse1.glb — Idle1, Walk, Canter)
 *      5. Thistle the Clover Rabbit   (Rabbit1.glb — 1Hop, Walk, Gallop, IdleLieDown, IdleSniffleAround)
 *      6. Truffle the Forest Boar     (boar1.glb — lively procedural snuffle & waddle!)
 *  - Every animal uses CollisionWorld look-ahead obstacle avoidance + hard push-out
 *    so NO animal ever clips into buildings, trees, rocks, or water!
 *  - Plus ambient catchable meadow butterflies & swimming Whispering Brook koi!
 */
export class WildlifeSystem {
  constructor(scene, world, collision, assets, particles, sound) {
    this.scene = scene;
    this.world = world;
    this.collision = collision;
    this.assets = assets;
    this.particles = particles;
    this.sound = sound;

    this.animals = [];
    this.butterflies = [];
    this.fish = [];

    this._spawnButterflies();
    this._spawnBrookFish();
  }

  async init(onStepProgress = null) {
    for (let i = 0; i < ANIMALS.length; i++) {
      const def = ANIMALS[i];
      try {
      const avatar = await this.assets.loadCharacterOrAnimal(def);

      const safe = this.collision.resolveCircle(def.homeX, def.homeZ, def.radius, true);
      const y = this.world.getWalkableHeight(safe.x, safe.z);
      avatar.root.position.set(safe.x, y, safe.z);
      avatar.root.rotation.y = Math.random() * Math.PI * 2;
      this.scene.add(avatar.root);

      this.animals.push({
        id: def.id,
        name: def.name,
        species: def.species,
        icon: def.icon,
        def,
        avatar,
        group: avatar.root,
        radius: def.radius,
        homeX: safe.x,
        homeZ: safe.z,
        targetX: safe.x,
        targetZ: safe.z,
        velX: 0,
        velZ: 0,
        state: 'idle', // 'idle' | 'relax' | 'walk' | 'run' | 'happy'
        timer: 1.5 + Math.random() * 3.0,
        happyTimer: 0,
        phase: Math.random() * Math.PI * 2,
      });

      } catch (err) {
        console.error(`[WildlifeSystem] Failed to spawn ${def.name} (${def.modelUrl}):`, err);
      }
      if (onStepProgress) onStepProgress((i + 1) / ANIMALS.length, def.name);
    }
  }

  getAgentDescriptors() {
    return this.animals.map((a) => ({
      ref: a,
      x: a.group.position.x,
      z: a.group.position.z,
      r: a.radius,
    }));
  }

  getNearestPettableAnimal(playerPos, maxDist = 3.6) {
    let best = null;
    let bestD = maxDist;
    for (const a of this.animals) {
      const d = playerPos.distanceTo(a.group.position);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  petAnimal(animal) {
    animal.state = 'happy';
    animal.happyTimer = 2.8;
    animal.timer = 2.8;
    const pos = animal.group.position.clone().add(new THREE.Vector3(0, (animal.def.targetHeight || 1.0) * 0.85, 0));
    if (this.particles) this.particles.burst(pos, 0xff6b9d, 16, 2.6, 0.95, 0.9, 0.9);
    if (this.sound) this.sound.playAnimalChirp();
  }

  _pickSafeTarget(a) {
    for (let tries = 0; tries < 14; tries++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 2.2 + Math.random() * a.def.wanderRadius;
      const tx = a.homeX + Math.cos(ang) * dist;
      const tz = a.homeZ + Math.sin(ang) * dist;
      if (this.collision.overlaps(tx, tz, a.radius + 0.6, true)) continue;
      if (this.world.getTerrainHeight(tx, tz) < -0.1) continue;
      a.targetX = tx;
      a.targetZ = tz;
      return;
    }
    a.targetX = a.homeX;
    a.targetZ = a.homeZ;
  }

  _spawnButterflies() {
    // Hinge plane along inner edge so painted butterfly wings flap organically!
    const rightGeo = new THREE.PlaneGeometry(0.28, 0.28);
    rightGeo.translate(0.14, 0, 0);
    const leftGeo = new THREE.PlaneGeometry(0.28, 0.28);
    leftGeo.scale(-1, 1, 1);
    leftGeo.translate(-0.14, 0, 0);

    const wingMats = [
      new THREE.MeshBasicMaterial({ map: createButterflyWingTexture('#ff9233', '#ffd659'), transparent: true, alphaTest: 0.25, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ map: createButterflyWingTexture('#45c7ff', '#a8f0ff'), transparent: true, alphaTest: 0.25, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ map: createButterflyWingTexture('#ff6ba8', '#ffd1e8'), transparent: true, alphaTest: 0.25, side: THREE.DoubleSide }),
    ];

    for (let i = 0; i < 16; i++) {
      const mat = wingMats[i % wingMats.length];
      const b = new THREE.Group();
      const leftW = new THREE.Mesh(leftGeo, mat);
      const rightW = new THREE.Mesh(rightGeo, mat);
      b.add(leftW, rightW);

      const angle = (i / 16) * Math.PI * 2;
      const rad = 11 + (i % 4) * 7;
      const bx = Math.cos(angle) * rad;
      const bz = Math.sin(angle) * rad + 4;
      b.position.set(bx, this.world.getTerrainHeight(bx, bz) + 1.4, bz);
      b.userData = { originX: bx, originZ: bz, phase: Math.random() * Math.PI * 2, speed: 0.7 + Math.random() * 0.5, leftW, rightW };
      this.scene.add(b);
      this.butterflies.push(b);

      if (i < 8) {
        this.world.interactNodes.push({
          id: `bug-${i}`,
          type: 'bug',
          name: 'Golden Monarch Butterfly',
          position: b.position,
          radius: 4.2,
          mesh: b,
        });
      }
    }
  }

  _spawnBrookFish() {
    const fishColors = [0xff7d3b, 0xf7e36a, 0xff5a5a, 0x73e8ff, 0xf2a24c, 0xffffff];
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: fishColors[i], emissive: fishColors[i], emissiveIntensity: 0.28 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), mat);
      body.scale.set(0.55, 0.65, 1.85);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 4), mat);
      tail.rotation.x = Math.PI / 2;
      tail.position.z = -0.26;
      f.add(body, tail);
      f.userData = { baseX: -24 + i * 5.2, phase: i * 1.4, tail };
      this.scene.add(f);
      this.fish.push(f);
    }
  }

  update(dt, elapsed, playerPos, allDynamicAgents = []) {
    // 1. Update All 6 Unique Living 3D Animals with Steering AI
    for (let i = 0; i < this.animals.length; i++) {
      const a = this.animals[i];
      const pos = a.group.position;
      if (a.happyTimer > 0) a.happyTimer -= dt;
      a.timer -= dt;

      if (a.happyTimer <= 0 && a.timer <= 0) {
        if (a.state === 'walk' || a.state === 'run') {
          a.state = Math.random() > 0.42 ? 'relax' : 'idle';
          a.timer = 2.6 + Math.random() * 4.2;
        } else {
          this._pickSafeTarget(a);
          // Occasional playful gallop/canter burst for Horse, Fox & Rabbit!
          const canBurst = ['Horse', 'Fox', 'Rabbit'].includes(a.species) && Math.random() > 0.68;
          a.state = canBurst ? 'run' : 'walk';
          a.timer = 3.5 + Math.random() * 4.5;
        }
      }

      let moveSpeed = 0;
      const isMovingState = a.happyTimer <= 0 && (a.state === 'walk' || a.state === 'run');
      const nearPlayer = pos.distanceTo(playerPos) < 3.4;

      if (a.happyTimer > 0 || (nearPlayer && a.species === 'Dog')) {
        // Turn warmly toward player when petted or greeted
        a.velX = THREE.MathUtils.lerp(a.velX, 0, 1 - Math.exp(-dt * 9));
        a.velZ = THREE.MathUtils.lerp(a.velZ, 0, 1 - Math.exp(-dt * 9));
        const yaw = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
        let diff = yaw - a.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        a.group.rotation.y += diff * (1 - Math.exp(-dt * 6.5));
      } else if (isMovingState) {
        const dx = a.targetX - pos.x;
        const dz = a.targetZ - pos.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.75) {
          const steer = this.collision.computeSteering(
            pos.x, pos.z,
            dx / dist, dz / dist,
            a.radius,
            3.2,
            allDynamicAgents,
            a,
            true
          );
          const spd = a.state === 'run' ? a.def.runSpeed : a.def.walkSpeed;
          a.velX = THREE.MathUtils.lerp(a.velX, steer.x * spd, 1 - Math.exp(-dt * 6.5));
          a.velZ = THREE.MathUtils.lerp(a.velZ, steer.z * spd, 1 - Math.exp(-dt * 6.5));

          const resolved = this.collision.resolveCircle(pos.x + a.velX * dt, pos.z + a.velZ * dt, a.radius, true);
          pos.x = resolved.x;
          pos.z = resolved.z;
          pos.y = this.world.getWalkableHeight(pos.x, pos.z);

          moveSpeed = Math.hypot(a.velX, a.velZ);
          if (moveSpeed > 0.15) {
            const desiredYaw = Math.atan2(a.velX, a.velZ);
            let diff = desiredYaw - a.group.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            a.group.rotation.y += diff * (1 - Math.exp(-dt * 6.5));
          }
        } else {
          a.state = 'relax';
          a.timer = 2.8 + Math.random() * 3.8;
        }
      } else {
        a.velX = THREE.MathUtils.lerp(a.velX, 0, 1 - Math.exp(-dt * 8));
        a.velZ = THREE.MathUtils.lerp(a.velZ, 0, 1 - Math.exp(-dt * 8));
      }

      a.avatar.updateAnimation(dt, elapsed + a.phase, {
        speed: moveSpeed,
        sprinting: a.state === 'run',
        grounded: true,
        happy: a.happyTimer > 0,
        relaxed: a.state === 'relax',
      });
    }

    // 2. Fluttering Butterflies
    for (const b of this.butterflies) {
      const u = b.userData;
      const t = elapsed * u.speed + u.phase;
      b.position.x = u.originX + Math.sin(t) * 2.8;
      b.position.z = u.originZ + Math.cos(t * 0.8) * 2.8;
      b.position.y = Math.max(0.6, this.world.getTerrainHeight(b.position.x, b.position.z) + 1.35 + Math.sin(t * 2.4) * 0.35);
      b.rotation.y = Math.atan2(Math.cos(t), -Math.sin(t * 0.8));
      const flap = Math.sin(elapsed * 16 + u.phase) * 0.75;
      u.leftW.rotation.y = flap;
      u.rightW.rotation.y = -flap;
    }

    // 3. Swimming Brook Koi & Trout
    for (const f of this.fish) {
      const u = f.userData;
      const fx = u.baseX + Math.sin(elapsed * 0.55 + u.phase) * 4.5;
      const fz = 22.5 + Math.sin(fx * 0.08) * 4.5 + Math.cos(elapsed * 0.7 + u.phase) * 1.2;
      f.rotation.y = Math.atan2(fx - f.position.x, fz - f.position.z);
      f.position.set(fx, -0.78, fz);
      u.tail.rotation.y = Math.sin(elapsed * 11 + u.phase) * 0.45;
    }
  }
}
