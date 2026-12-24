import * as THREE from 'three';

/**
 * Lightweight 3D particle bursts for sparkles, petting hearts, chicken feathers,
 * hearth embers, chimney smoke, fishing splashes & footsteps.
 */
export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.sphereGeo = new THREE.SphereGeometry(0.11, 6, 5);
  }

  burst(origin, colorHex = 0xffd56b, count = 14, speed = 3.6, life = 0.85, scale = 1.0, gravity = -3.8) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1.0 });
      const m = new THREE.Mesh(this.sphereGeo, mat);
      m.position.copy(origin);
      m.scale.setScalar((0.55 + Math.random() * 0.75) * scale);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.55;
      const v = speed * (0.45 + Math.random() * 0.75);
      const vel = new THREE.Vector3(
        Math.cos(theta) * Math.sin(phi) * v,
        Math.cos(phi) * v + 1.05,
        Math.sin(theta) * Math.sin(phi) * v
      );
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel,
        maxLife: life * (0.75 + Math.random() * 0.45),
        age: 0,
        gravity,
        grow: 0,
      });
    }
  }

  spawnSmokePuff(origin, colorHex = 0xf4f0e8, size = 1.9) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.42 });
    const m = new THREE.Mesh(this.sphereGeo, mat);
    m.position.copy(origin);
    m.scale.setScalar(size);
    this.scene.add(m);
    this.particles.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.45 + 0.35, 1.35 + Math.random() * 0.5, (Math.random() - 0.5) * 0.35),
      maxLife: 2.9,
      age: 0,
      gravity: 0.1,
      grow: 1.5,
    });
  }

  spawnFootDust(pos, snowCover = 0) {
    const col = snowCover > 0.35 ? 0xf2f8ff : 0xe4dcc2;
    this.burst(new THREE.Vector3(pos.x, pos.y + 0.08, pos.z), col, 2, 0.9, 0.38, 0.65, 0.4);
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxLife) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const frac = 1 - p.age / p.maxLife;
      p.mesh.material.opacity = frac * (p.grow ? 0.42 : 0.96);
      if (p.grow) {
        p.mesh.scale.addScalar(p.grow * dt);
      } else {
        p.mesh.scale.multiplyScalar(Math.max(0.05, 1 - dt * 0.78));
      }
    }
  }
}
