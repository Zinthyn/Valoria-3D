import * as THREE from 'three';
import { createSoftGlowTexture } from '../engine/ProceduralArt.js';

/**
 * Full Real-Time 5-Mode Weather Engine:
 *  - 'sunny'  : Warm golden sunlight pollen motes
 *  - 'breeze' : Swirling autumn amber & gold maple leaves
 *  - 'rain'   : 2,400 crisp angled raindrop streaks + expanding ground puddle ripples
 *  - 'snow'   : 2,000 drifting soft snowflakes + smooth snowCover frost factor (0..1)
 *  - 'aurora' : Luminous cyan/violet rising Flow fireflies + Sky Aurora Borealis
 */
export class WeatherSystem {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.mode = 'sunny';
    this.snowCover = 0.0; // Smoothly lerps 0 -> 1 in snow mode so grass, ground & roofs frost cleanly!
    this.rainIntensity = 0.0;
    this.windStrength = 1.0;

    this._buildRainStreaks();
    this._buildRainRipples();
    this._buildSnowflakes();
    this._buildAutumnLeaves();
    this._buildPollenAndFireflies();
  }

  _buildRainStreaks() {
    const count = 2200;
    const positions = new Float32Array(count * 6); // 2 vertices per streak
    this.rainMeta = [];
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 68;
      const ry = Math.random() * 28;
      const rz = (Math.random() - 0.5) * 68;
      this.rainMeta.push({ x: rx, y: ry, z: rz, speed: 22 + Math.random() * 10 });
      const idx = i * 6;
      positions[idx] = rx;
      positions[idx + 1] = ry;
      positions[idx + 2] = rz;
      positions[idx + 3] = rx - 0.18;
      positions[idx + 4] = ry - 0.95;
      positions[idx + 5] = rz;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xc4e6ff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);
  }

  _buildRainRipples() {
    this.ripples = [];
    const geo = new THREE.RingGeometry(0.16, 0.24, 18);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd9f2ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.userData = { age: Math.random() * 1.2, life: 0.75 + Math.random() * 0.4 };
      this.scene.add(m);
      this.ripples.push(m);
    }
  }

  _buildSnowflakes() {
    const count = 2000;
    const positions = new Float32Array(count * 3);
    this.snowMeta = [];
    for (let i = 0; i < count; i++) {
      const sx = (Math.random() - 0.5) * 74;
      const sy = Math.random() * 26;
      const sz = (Math.random() - 0.5) * 74;
      this.snowMeta.push({ x: sx, y: sy, z: sz, speed: 2.0 + Math.random() * 1.8, phase: Math.random() * Math.PI * 2 });
      positions[i * 3] = sx;
      positions[i * 3 + 1] = sy;
      positions[i * 3 + 2] = sz;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const tex = createSoftGlowTexture('#ffffff', 'rgba(255,255,255,0)');
    const mat = new THREE.PointsMaterial({
      map: tex,
      color: 0xf5fbff,
      size: 0.42,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(geo, mat);
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);
  }

  _buildAutumnLeaves() {
    const count = 240;
    const geo = new THREE.PlaneGeometry(0.28, 0.18);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.7,
      side: THREE.DoubleSide,
    });
    this.leafMesh = new THREE.InstancedMesh(geo, mat, count);
    this.leafMeta = [];
    const palette = [0xe88b35, 0xf2b841, 0xd4553b, 0xf5cf5b];
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      this.leafMeta.push({
        x: (Math.random() - 0.5) * 72,
        y: 1 + Math.random() * 16,
        z: (Math.random() - 0.5) * 72,
        vx: 2.6 + Math.random() * 1.8,
        vy: -1.1 - Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
      });
      col.setHex(palette[i % palette.length]);
      this.leafMesh.setColorAt(i, col);
    }
    if (this.leafMesh.instanceColor) this.leafMesh.instanceColor.needsUpdate = true;
    this.leafMesh.visible = false;
    this.leafDummy = new THREE.Object3D();
    this.scene.add(this.leafMesh);
  }

  _buildPollenAndFireflies() {
    const count = 220;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    this.moteBase = [];
    const cGold = new THREE.Color(0xfff0a3);
    const cCyan = new THREE.Color(0x78f4ff);
    const cViolet = new THREE.Color(0xb484ff);

    for (let i = 0; i < count; i++) {
      const mx = (Math.random() - 0.5) * 95;
      const my = 1.0 + Math.random() * 9.5;
      const mz = (Math.random() - 0.5) * 90;
      this.moteBase.push({ x: mx, y: my, z: mz, phase: Math.random() * Math.PI * 2 });
      positions[i * 3] = mx;
      positions[i * 3 + 1] = my;
      positions[i * 3 + 2] = mz;
      const c = i % 3 === 0 ? cGold : i % 3 === 1 ? cCyan : cViolet;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const tex = createSoftGlowTexture('#ffffff', 'rgba(255,255,255,0)');
    this.moteMat = new THREE.PointsMaterial({
      map: tex,
      size: 0.48,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.motePoints = new THREE.Points(geo, this.moteMat);
    this.scene.add(this.motePoints);
  }

  setMode(modeId) {
    this.mode = modeId;
  }

  update(dt, elapsed, playerPos, isIndoors) {
    // Smooth environmental scalars used by grass, terrain & roof frost
    const targetSnow = this.mode === 'snow' ? 1.0 : 0.0;
    this.snowCover = THREE.MathUtils.lerp(this.snowCover, targetSnow, 1 - Math.exp(-dt * 0.9));
    this.rainIntensity = THREE.MathUtils.lerp(this.rainIntensity, this.mode === 'rain' ? 1.0 : 0.0, 1 - Math.exp(-dt * 2.5));
    this.windStrength = THREE.MathUtils.lerp(
      this.windStrength,
      this.mode === 'breeze' ? 2.4 : this.mode === 'rain' ? 2.1 : this.mode === 'snow' ? 1.35 : 1.0,
      1 - Math.exp(-dt * 2.0)
    );

    // 1. RAIN STREAKS + GROUND PUDDLE RIPPLES
    const showRain = this.mode === 'rain';
    this.rainLines.visible = showRain;
    if (showRain) {
      const posAttr = this.rainLines.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < this.rainMeta.length; i++) {
        const m = this.rainMeta[i];
        m.y -= m.speed * dt;
        m.x -= 3.2 * dt;
        if (m.y < -1) {
          m.y = 24 + Math.random() * 4;
          m.x = (Math.random() - 0.5) * 68;
          m.z = (Math.random() - 0.5) * 68;
        }
        const wx = playerPos.x + m.x;
        const wz = playerPos.z + m.z;
        // Hide rain right inside the Manor roof footprint so it never rains indoors!
        const insideManor = wx > -25 && wx < 25 && wz > -28.2 && wz < -5.6;
        const wy = insideManor ? -50 : m.y;
        const idx = i * 6;
        arr[idx] = wx;
        arr[idx + 1] = wy;
        arr[idx + 2] = wz;
        arr[idx + 3] = wx - 0.16;
        arr[idx + 4] = wy - 1.05;
        arr[idx + 5] = wz;
      }
      posAttr.needsUpdate = true;

      for (const rip of this.ripples) {
        rip.visible = !isIndoors;
        if (isIndoors) continue;
        rip.userData.age += dt;
        if (rip.userData.age >= rip.userData.life) {
          rip.userData.age = 0;
          const rx = playerPos.x + (Math.random() - 0.5) * 28;
          const rz = playerPos.z + (Math.random() - 0.5) * 28;
          const inManor = rx > -25 && rx < 25 && rz > -28.2 && rz < -5.6;
          if (inManor) {
            rip.visible = false;
            continue;
          }
          const ry = this.world.getWalkableHeight(rx, rz);
          rip.position.set(rx, Math.max(ry, -0.48) + 0.05, rz);
        }
        const p = rip.userData.age / rip.userData.life;
        rip.scale.setScalar(0.5 + p * 2.8);
        rip.material.opacity = (1 - p) * 0.55;
      }
    } else {
      for (const rip of this.ripples) rip.visible = false;
    }

    // 2. SNOWFLAKES
    const showSnow = this.mode === 'snow';
    this.snowPoints.visible = showSnow;
    if (showSnow) {
      const posAttr = this.snowPoints.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < this.snowMeta.length; i++) {
        const m = this.snowMeta[i];
        m.y -= m.speed * dt;
        m.x += Math.sin(elapsed * 1.4 + m.phase) * 0.9 * dt + 0.5 * dt;
        m.z += Math.cos(elapsed * 1.1 + m.phase) * 0.7 * dt;
        if (m.y < -1) {
          m.y = 24 + Math.random() * 3;
          m.x = (Math.random() - 0.5) * 74;
          m.z = (Math.random() - 0.5) * 74;
        }
        const wx = playerPos.x + m.x;
        const wz = playerPos.z + m.z;
        const insideManor = wx > -25 && wx < 25 && wz > -28.2 && wz < -5.6;
        arr[i * 3] = wx;
        arr[i * 3 + 1] = insideManor ? -50 : m.y;
        arr[i * 3 + 2] = wz;
      }
      posAttr.needsUpdate = true;
    }

    // 3. SWIRLING AUTUMN MAPLE LEAVES
    const showLeaves = this.mode === 'breeze';
    this.leafMesh.visible = showLeaves;
    if (showLeaves) {
      for (let i = 0; i < this.leafMeta.length; i++) {
        const m = this.leafMeta[i];
        m.x += m.vx * dt;
        m.y += (m.vy + Math.sin(elapsed * 2.5 + m.phase) * 0.6) * dt;
        m.z += Math.cos(elapsed * 1.8 + m.phase) * 1.1 * dt;
        if (m.y < 0.2 || m.x > 36) {
          m.x = -36 + Math.random() * 14;
          m.y = 9 + Math.random() * 10;
          m.z = (Math.random() - 0.5) * 68;
        }
        const wx = playerPos.x + m.x;
        const wz = playerPos.z + m.z;
        const insideManor = wx > -25 && wx < 25 && wz > -28.2 && wz < -5.6;
        this.leafDummy.position.set(wx, insideManor ? -50 : m.y, wz);
        this.leafDummy.rotation.set(elapsed * 2.2 + m.phase, elapsed * 1.7, Math.sin(elapsed * 3 + m.phase));
        this.leafDummy.updateMatrix();
        this.leafMesh.setMatrixAt(i, this.leafDummy.matrix);
      }
      this.leafMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. SUNLIT POLLEN / FLOW FIREFLIES
    const posAttr = this.motePoints.geometry.attributes.position;
    const arr = posAttr.array;
    const isAurora = this.mode === 'aurora';
    this.moteMat.opacity = isAurora ? 0.95 : this.mode === 'sunny' ? 0.58 : 0.24;
    this.moteMat.size = isAurora ? 0.62 : 0.36;
    for (let i = 0; i < this.moteBase.length; i++) {
      const b = this.moteBase[i];
      arr[i * 3] = b.x + Math.sin(elapsed * 0.45 + b.phase) * 1.6;
      arr[i * 3 + 1] = b.y + Math.sin(elapsed * 0.9 + b.phase * 2) * 0.85;
      arr[i * 3 + 2] = b.z + Math.cos(elapsed * 0.38 + b.phase) * 1.6;
    }
    posAttr.needsUpdate = true;
  }
}
