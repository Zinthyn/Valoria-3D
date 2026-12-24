import * as THREE from 'three';
import { PROJECTS } from '../config/portfolioData.js';
import {
  createHDTerrainPBRSets,
  createBotanicalWildflowerTexture,
} from '../engine/ProceduralArt.js';

function createSoftGlowSpriteTexture(innerHex, midHex, outerRgba) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0, innerHex);
  g.addColorStop(0.35, midHex);
  g.addColorStop(1.0, outerRgba);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * ============================================================================
 *  VALORIA LIVING WORLD V6 HD — UNREAL-INSPIRED 3D VILLAGE & PBR LANDSCAPE
 * ============================================================================
 *  - Multi-layer HD PBR Terrain: seamless 512px Albedo + Normal Maps for
 *    Hand-Laid Cobblestone Plaza, Packed Country Dirt Roads, Sunlit Meadow Grass & Sparkly Snow
 *  - ZERO primitive cones/triangles/sphere clouds anywhere!
 *  - Hand-painted botanical crossed-card alpha-cutout wildflowers swaying in wind
 *  - Sculpted natural mountain ridges & mossy rocky waterfall cliff (no cartoon cones!)
 *  - Custom GLSL Fresnel sparkling river & fountain water with shoreline foam
 *  - Soft volumetric additive fire sprites on every Brazier + 5 enchanted Flow Relics
 */
export class ValoriaWorld {
  constructor(sceneManager, collisionWorld, assetManager, particles) {
    this.sceneManager = sceneManager;
    this.scene = sceneManager.scene;
    this.collision = collisionWorld;
    this.assets = assetManager;
    this.particles = particles;

    this.interactNodes = [];
    this.collectibleRelics = [];
    this.animatedFlames = [];
    this.smokeEmitters = [];
    this.emberEmitters = [];
    this.smokeTimer = 0;
    this.emberTimer = 0;
    this.waterfallTex = null;

    this.pbrSets = createHDTerrainPBRSets();
    this.terrainUniforms = {
      uSnow: { value: 0.0 },
      uGrassMap: { value: this.pbrSets.grassMap },
      uGrassNormal: { value: this.pbrSets.grassNormal },
      uCobbleMap: { value: this.pbrSets.cobbleMap },
      uCobbleNormal: { value: this.pbrSets.cobbleNormal },
      uDirtMap: { value: this.pbrSets.dirtMap },
      uDirtNormal: { value: this.pbrSets.dirtNormal },
    };

    this.waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uSkyColor: { value: new THREE.Color(0x7cd2ff) },
    };

    this.grassUniforms = {
      uTime: { value: 0 },
      uWind: { value: 1.0 },
      uSnow: { value: 0.0 },
      uPlayerPos: { value: new THREE.Vector3() },
    };

    this._fireTex = createSoftGlowSpriteTexture('#fffbe0', 'rgba(255, 148, 42, 0.75)', 'rgba(255, 80, 10, 0)');
    this._relicTex = createSoftGlowSpriteTexture('#ffffff', 'rgba(110, 238, 255, 0.72)', 'rgba(80, 150, 255, 0)');

    this._buildHDTerrain();
    this._buildFresnelRiverAndWaterfall();
    this._buildSculptedMountains();
    this._buildWindGrassAndBotanicalFlowers();
  }

  getTerrainHeight(x, z) {
    const villageDist = Math.hypot(x * 0.72, (z + 6) * 0.85);
    const flatBlend = THREE.MathUtils.smoothstep(villageDist, 22, 38);

    let h =
      Math.sin(x * 0.042) * Math.cos(z * 0.042) * 1.9 +
      Math.sin(x * 0.085 + 1.1) * 0.55 +
      Math.cos(z * 0.08 - 0.5) * 0.45;

    // Windmill Glider Ridge (West Cliff: x = -38, z = -2)
    const dRidge = Math.hypot(x + 38, z + 2);
    let ridgeLift = 0;
    if (dRidge < 22) {
      ridgeLift = Math.pow(Math.cos((dRidge / 22) * (Math.PI * 0.5)), 1.45) * 7.2;
    }

    // East Flow Contact Shrine Plateau (x = 37, z = 4)
    const dShrine = Math.hypot(x - 37, z - 4);
    let shrineLift = 0;
    if (dShrine < 16) {
      shrineLift = Math.pow(Math.cos((dShrine / 16) * (Math.PI * 0.5)), 1.35) * 2.5;
    }

    // Distant organic valley rim
    const radial = Math.hypot(x, z);
    const rim = radial > 60 ? Math.pow((radial - 60) / 34, 1.7) * 14.0 : 0;

    let finalH = h * flatBlend + ridgeLift + shrineLift + rim;

    if (dRidge < 7.5) finalH = THREE.MathUtils.lerp(finalH, 7.0, 1 - dRidge / 7.5);
    if (dShrine < 8.5) finalH = THREE.MathUtils.lerp(finalH, 2.4, 1 - dShrine / 8.5);

    const brookZ = 22.5 + Math.sin(x * 0.08) * 4.5;
    const distBrook = Math.abs(z - brookZ);
    if (x < 24 && distBrook < 5.2) {
      const carve = Math.cos((distBrook / 5.2) * (Math.PI * 0.5)) * 1.45;
      finalH -= carve;
    }

    return finalH;
  }

  getWalkableHeight(x, z) {
    let y = this.getTerrainHeight(x, z);

    if (Math.abs(x) <= 2.6 && z >= 16.5 && z <= 28.5) {
      const localZ = z - 22.5;
      const archY = Math.cos((localZ / 6.3) * (Math.PI * 0.5)) * 1.05 + 0.25;
      return Math.max(y, archY);
    }

    if (x >= -20.5 && x <= -15.5 && z >= 14.5 && z <= 22.8) {
      return Math.max(y, 0.52);
    }

    return Math.max(y, -0.58);
  }

  getSurfaceType(x, z, snowCover = 0) {
    if (Math.abs(x) <= 2.6 && z >= 16.5 && z <= 28.5) return 'wood';
    if (x >= -20.5 && x <= -15.5 && z >= 14.5 && z <= 22.8) return 'wood';
    if (snowCover > 0.35) return 'snow';
    if (Math.hypot(x, z) < 12.2 || Math.hypot(x - 37, z - 4) < 9.0) return 'stone';
    if (Math.abs(x) < 3.0 && z > -24 && z < 20) return 'stone';
    return 'grass';
  }

  getCurrentZoneMeta(pos) {
    if (Math.hypot(pos.x, pos.z + 21) < 12) {
      return { id: 'gallery', name: 'Grand Market & Project Gallery', sub: 'North Square • Zinthyn’s Featured Works' };
    }
    if (Math.hypot(pos.x + 23, pos.z + 12) < 12) {
      return { id: 'forge', name: 'Grand Blacksmith Forge', sub: 'West District • Technical Skills & Crafting' };
    }
    if (Math.hypot(pos.x - 23, pos.z + 12) < 12) {
      return { id: 'tavern', name: 'The Hearthfire Tavern', sub: 'East District • Experience & Quest Chronicles' };
    }
    if (Math.hypot(pos.x - 37, pos.z - 4) < 11.5) {
      return { id: 'shrine', name: 'Ancient Flow Shrine', sub: 'East Hilltop • Contact & Ancient Relics' };
    }
    if (Math.hypot(pos.x + 38, pos.z + 2) < 13) {
      return { id: 'ridge', name: 'Windmill Glider Ridge', sub: 'West Cliff • Double-Space to Soar Over Valoria!' };
    }
    if (pos.z > 14 && pos.x < -8 && pos.x > -26) {
      return { id: 'pier', name: 'Whispering Brook Pier', sub: 'South Riverfront • Equip Slot 3 Rod to Fish!' };
    }
    if (pos.z > 25) {
      return { id: 'south_glade', name: 'Whispering South Glade', sub: 'Wild Meadow • Berry Bushes, Gold Ore & Wildlife' };
    }
    return { id: 'plaza', name: 'Valoria Village Plaza', sub: 'Sunlit Heart of Zinthyn’s Living World' };
  }

  /**
   * Multi-Layer HD PBR Terrain with Real Seamless Cobblestone, Dirt Road & Meadow Grass Albedo + Normal Maps!
   */
  _buildHDTerrain() {
    const geo = new THREE.PlaneGeometry(224, 224, 168, 168);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const splats = new Float32Array(pos.count * 3); // x = cobble, y = dirt, z = rock/sand

    const distSeg = (px, pz, x1, z1, x2, z2) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / l2));
      return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
    };

    const roads = [
      [0, -23, 0, 29, 2.75],
      [0, 0, -20, -10, 2.55],
      [0, 0, 20, -10, 2.55],
      [0, 2, 34, 4, 2.45],
      [0, 2, -34, -1, 2.35],
      [-4, 11, -18, 16, 2.25],
    ];

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = this.getTerrainHeight(x, z);
      pos.setY(i, y);

      let wCobble = 0;
      let wDirt = 0;
      let wRock = 0;

      // Central Plaza Cobblestone Circle
      const dPlaza = Math.hypot(x, z);
      if (dPlaza < 12.6) {
        wCobble = Math.max(wCobble, 1.0 - THREE.MathUtils.smoothstep(dPlaza, 9.6, 12.6));
      }
      // Shrine & Market stone terraces
      const dMarket = Math.hypot(x, z + 21);
      if (dMarket < 9.5) wCobble = Math.max(wCobble, (1.0 - THREE.MathUtils.smoothstep(dMarket, 6.2, 9.5)) * 0.85);
      const dShrine = Math.hypot(x - 37, z - 4);
      if (dShrine < 8.4) wCobble = Math.max(wCobble, (1.0 - THREE.MathUtils.smoothstep(dShrine, 5.2, 8.4)) * 0.9);

      // Packed dirt courtyards & connecting village roads
      const dForge = Math.hypot(x + 22, z + 11);
      if (dForge < 8.8) wDirt = Math.max(wDirt, 1.0 - THREE.MathUtils.smoothstep(dForge, 5.5, 8.8));
      const dTavern = Math.hypot(x - 22, z + 11);
      if (dTavern < 8.8) wDirt = Math.max(wDirt, 1.0 - THREE.MathUtils.smoothstep(dTavern, 5.5, 8.8));

      for (const [x1, z1, x2, z2, rw] of roads) {
        const d = distSeg(x, z, x1, z1, x2, z2);
        if (d < rw) {
          wDirt = Math.max(wDirt, 1.0 - THREE.MathUtils.smoothstep(d, rw * 0.42, rw));
        }
      }

      if (y < -0.15) wDirt = Math.max(wDirt, THREE.MathUtils.clamp((-0.15 - y) * 1.4, 0, 0.92));
      if (y > 8.2) wRock = THREE.MathUtils.clamp((y - 8.2) / 5.5, 0, 0.88);

      // Normalize weights so cobble takes priority over dirt on plaza edges
      wDirt = Math.min(wDirt, 1.0 - wCobble);
      splats[i * 3] = wCobble;
      splats[i * 3 + 1] = wDirt;
      splats[i * 3 + 2] = wRock;
    }

    geo.setAttribute('aSplat', new THREE.BufferAttribute(splats, 3));
    geo.computeVertexNormals();

    this.terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.02,
    });

    this.terrainMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.terrainUniforms);
      shader.vertexShader =
        `attribute vec3 aSplat;
varying vec3 vSplat;
varying vec3 vWorldP;
` +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vSplat = aSplat;
          vWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader =
        `
        uniform float uSnow;
        uniform sampler2D uGrassMap;
        uniform sampler2D uGrassNormal;
        uniform sampler2D uCobbleMap;
        uniform sampler2D uCobbleNormal;
        uniform sampler2D uDirtMap;
        uniform sampler2D uDirtNormal;
        varying vec3 vSplat;
        varying vec3 vWorldP;
        ` +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
            vec2 uvGrass  = vWorldP.xz * 0.16;
            vec2 uvCobble = vWorldP.xz * 0.28;
            vec2 uvDirt   = vWorldP.xz * 0.22;

            vec3 colGrass  = texture2D(uGrassMap, uvGrass).rgb;
            // Subtle macro-scale meadow tonal variation so grass never looks tiled!
            float macro = 0.88 + 0.24 * sin(vWorldP.x * 0.055) * cos(vWorldP.z * 0.055);
            colGrass *= macro;

            vec3 colCobble = texture2D(uCobbleMap, uvCobble).rgb;
            vec3 colDirt   = texture2D(uDirtMap, uvDirt).rgb;
            vec3 colRock   = mix(vec3(0.42, 0.48, 0.45), colCobble * 0.72, 0.45);

            float wC = clamp(vSplat.x, 0.0, 1.0);
            float wD = clamp(vSplat.y, 0.0, 1.0 - wC);
            float wR = clamp(vSplat.z, 0.0, 1.0);
            float wG = max(0.0, 1.0 - wC - wD);

            vec3 baseCol = colGrass * wG + colCobble * wC + colDirt * wD;
            baseCol = mix(baseCol, colRock, wR * 0.82);

            // Crisp micro-detailed sunlit snow drift with subtle ice-blue shadows
            float snowDetail = 0.92 + 0.08 * sin(vWorldP.x * 1.4 + vWorldP.z * 1.1);
            vec3 snowCol = vec3(0.88, 0.93, 0.98) * snowDetail;
            float snowAmt = uSnow * mix(0.84, 0.42, wC);
            diffuseColor.rgb *= mix(baseCol, snowCol, snowAmt);
            `
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
            vec3 nG = texture2D(uGrassNormal, vWorldP.xz * 0.16).xyz * 2.0 - 1.0;
            vec3 nC = texture2D(uCobbleNormal, vWorldP.xz * 0.28).xyz * 2.0 - 1.0;
            vec3 nD = texture2D(uDirtNormal, vWorldP.xz * 0.22).xyz * 2.0 - 1.0;
            float wnC = clamp(vSplat.x, 0.0, 1.0);
            float wnD = clamp(vSplat.y, 0.0, 1.0 - wnC);
            float wnG = max(0.0, 1.0 - wnC - wnD);
            vec3 detailN = normalize(nG * wnG + nC * wnC * 1.35 + nD * wnD);
            detailN.xy *= mix(0.55, 0.22, uSnow);
            normal = normalize(normal + vec3(detailN.x, 0.0, detailN.y));
            `
          );
    };

    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  /**
   * Custom GLSL Fresnel Sparkling River & Waterfall (replaces flat teal plane!)
   */
  _buildFresnelRiverAndWaterfall() {
    const waterGeo = new THREE.PlaneGeometry(116, 13.5, 72, 12);
    waterGeo.rotateX(-Math.PI / 2);
    const wp = waterGeo.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const wx = wp.getX(i) - 24;
      wp.setZ(i, wp.getZ(i) + 22.5 + Math.sin(wx * 0.08) * 4.5);
      wp.setX(i, wx);
    }

    this.waterMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: this.waterUniforms,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.y += sin(p.x * 0.55 + uTime * 2.1) * 0.035 + cos(p.z * 0.8 - uTime * 1.7) * 0.025;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSkyColor;
        varying vec3 vWorldPos;
        varying vec2 vUv;

        void main() {
          vec2 p = vWorldPos.xz;
          float r1 = sin(p.x * 1.9 + uTime * 2.2 + cos(p.y * 1.5 - uTime * 1.6));
          float r2 = cos(p.x * 3.1 - uTime * 1.8 + sin(p.y * 2.6 + uTime * 2.4));
          vec3 N = normalize(vec3((r1 + r2) * 0.08, 1.0, (r1 - r2) * 0.08));
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          // Physically inspired Fresnel reflection & shallow/deep turquoise absorption
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
          vec3 deepCol = vec3(0.07, 0.36, 0.52);
          vec3 shallowCol = vec3(0.18, 0.68, 0.78);
          float edgeDist = abs(vUv.y - 0.5) * 2.0;
          vec3 waterCol = mix(deepCol, shallowCol, smoothstep(0.25, 0.92, edgeDist));
          waterCol = mix(waterCol, uSkyColor * 1.05, clamp(fresnel * 0.78 + 0.14, 0.0, 0.85));

          // Sparkling sunlight specular highlights
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 96.0);
          waterCol += vec3(1.4, 1.32, 1.15) * spec;

          // Subtle frothy riverbank foam
          float foam = smoothstep(0.76, 0.96, edgeDist + r1 * 0.06);
          waterCol = mix(waterCol, vec3(0.92, 0.98, 1.0), foam * 0.55);

          gl_FragColor = vec4(waterCol, mix(0.84, 0.94, fresnel));
        }
      `,
    });
    const water = new THREE.Mesh(waterGeo, this.waterMat);
    water.position.y = -0.48;
    this.scene.add(water);

    // Subtle shimmering Fishing Ring & Bobber off Pier1.glb
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.86, 28),
      new THREE.MeshBasicMaterial({ color: 0xd8fbff, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(-18.0, -0.42, 23.8);
    this.scene.add(ripple);
    this.fishingRipple = ripple;

    const bobber = new THREE.Group();
    const redTop = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshStandardMaterial({ color: 0xe64545, roughness: 0.3 }));
    redTop.position.y = 0.05;
    const whiteBot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }));
    whiteBot.position.y = -0.04;
    bobber.add(redTop, whiteBot);
    bobber.position.set(-18.0, -0.44, 23.8);
    bobber.visible = false;
    this.scene.add(bobber);
    this.fishingBobber = bobber;

    this.interactNodes.push({
      id: 'fishing-pier',
      type: 'fish',
      name: 'Whispering Brook Fishing Pier',
      position: new THREE.Vector3(-18.0, 0.5, 21.4),
      radius: 6.2,
      mesh: ripple,
    });

    // Organic Sculpted Waterfall Cliff & Animated Cascading Waterfall
    const wfCanvas = document.createElement('canvas');
    wfCanvas.width = 256; wfCanvas.height = 512;
    const ctx = wfCanvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, 'rgba(72, 198, 236, 0.25)');
    grad.addColorStop(0.2, 'rgba(130, 224, 248, 0.85)');
    grad.addColorStop(0.5, 'rgba(225, 250, 255, 0.95)');
    grad.addColorStop(0.8, 'rgba(130, 224, 248, 0.85)');
    grad.addColorStop(1, 'rgba(72, 198, 236, 0.25)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 65; i++) {
      ctx.fillRect(28 + Math.random() * 200, Math.random() * 512, 5 + Math.random() * 9, 36 + Math.random() * 64);
    }
    const wfTex = new THREE.CanvasTexture(wfCanvas);
    wfTex.wrapS = THREE.RepeatWrapping;
    wfTex.wrapT = THREE.RepeatWrapping;
    wfTex.colorSpace = THREE.SRGBColorSpace;
    this.waterfallTex = wfTex;

    const waterfall = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 34),
      new THREE.MeshBasicMaterial({ map: wfTex, transparent: true, opacity: 0.90, depthWrite: false })
    );
    waterfall.position.set(48.5, 15.5, -14.5);
    waterfall.rotation.y = -0.82;
    this.scene.add(waterfall);

    const pool = new THREE.Mesh(new THREE.CircleGeometry(11.0, 36), this.waterMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(46, 0.24, -11);
    this.scene.add(pool);
  }

  /**
   * Sculpted Natural Alpine Mountain Range & East Waterfall Cliff (ZERO cartoon cones!)
   */
  _buildSculptedMountains() {
    const buildRidge = (cx, cz, width, depth, peakH, rotY = 0) => {
      const geo = new THREE.PlaneGeometry(width, depth, 42, 42);
      geo.rotateX(-Math.PI / 2);
      const p = geo.attributes.position;
      const colors = new Float32Array(p.count * 3);
      const cBase = new THREE.Color(0x3f6e38);
      const cSlate = new THREE.Color(0x5b6e7d);
      const cSnow = new THREE.Color(0xeef6fc);
      const tmp = new THREE.Color();

      for (let i = 0; i < p.count; i++) {
        const lx = p.getX(i);
        const lz = p.getZ(i);
        const nx = lx / (width * 0.5);
        const nz = lz / (depth * 0.5);
        const r = Math.hypot(nx, nz);
        const falloff = Math.max(0, 1 - r * r);
        // Multi-octave organic alpine crags
        const n1 = Math.sin(lx * 0.09 + cx * 0.1) * Math.cos(lz * 0.08 + cz * 0.1);
        const n2 = Math.sin(lx * 0.21 - lz * 0.17) * 0.35;
        const n3 = Math.cos(lx * 0.42 + lz * 0.38) * 0.14;
        const h = Math.pow(falloff, 1.35) * peakH * (0.76 + 0.24 * (n1 + n2 + n3));
        p.setY(i, Math.max(-2, h - 1.5));

        const tH = THREE.MathUtils.clamp(h / Math.max(peakH, 1), 0, 1);
        tmp.copy(cBase).lerp(cSlate, THREE.MathUtils.smoothstep(tH, 0.16, 0.58));
        if (tH > 0.62) tmp.lerp(cSnow, THREE.MathUtils.smoothstep(tH, 0.62, 0.90));
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, 0, cz);
      mesh.rotation.y = rotY;
      this.scene.add(mesh);
    };

    // Sculpted Alpine Backdrop Panorama (Dragon Peaks)
    buildRidge(0, -142, 130, 78, 56, 0.08);
    buildRidge(-74, -124, 110, 72, 44, 0.35);
    buildRidge(76, -120, 115, 74, 48, -0.30);
    buildRidge(-116, -68, 95, 85, 36, 0.72);
    buildRidge(118, -56, 95, 85, 38, -0.68);
    // Natural sculpted rocky cliff behind the East Waterfall
    buildRidge(64, -21, 56, 54, 34, -0.45);
  }

  /**
   * Lush Wind-Trampled Meadow Grass + HD Hand-Painted Botanical Wildflower Clusters (ZERO triangles/cones!)
   */
  _buildWindGrassAndBotanicalFlowers() {
    // 1. Wind-swaying grass tufts
    const bladeGeo = new THREE.BufferGeometry();
    const verts = [];
    const uvs = [];
    const indices = [];
    const addBlade = (angle, ox, oz, h, w) => {
      const base = verts.length / 3;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const lvls = [[0.0, w, 0.0], [0.36, w * 0.72, 0.04], [0.72, w * 0.42, 0.10], [1.0, 0.015, 0.18]];
      for (const [t, hw, bend] of lvls) {
        const y = t * h;
        const bx = ox + sa * bend;
        const bz = oz + ca * bend;
        verts.push(bx - ca * hw, y, bz + sa * hw, bx + ca * hw, y, bz - sa * hw);
        uvs.push(0, t, 1, t);
      }
      for (let i = 0; i < lvls.length - 1; i++) {
        const r = base + i * 2;
        indices.push(r, r + 1, r + 2, r + 1, r + 3, r + 2);
      }
    };
    addBlade(0.0, 0, 0, 0.46, 0.052);
    addBlade(2.1, 0.06, -0.04, 0.40, 0.048);
    addBlade(4.2, -0.06, 0.04, 0.44, 0.050);
    bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    bladeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    bladeGeo.setIndex(indices);
    bladeGeo.computeVertexNormals();

    const grassMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: this.grassUniforms,
      vertexShader: `
        uniform float uTime;
        uniform float uWind;
        uniform vec3 uPlayerPos;
        varying float vHeight;
        varying float vTint;
        void main() {
          vHeight = uv.y;
          vec4 wo = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vTint = fract(sin(dot(wo.xz, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 pos = position;
          float wave = sin(uTime * 2.0 + wo.x * 0.22 + wo.z * 0.18) + 0.45 * cos(uTime * 3.2 + wo.x * 0.4);
          float bend = uv.y * uv.y;
          pos.x += wave * 0.14 * uWind * bend;
          pos.z += wave * 0.08 * uWind * bend;
          vec2 toGrass = wo.xz - uPlayerPos.xz;
          float dist = length(toGrass);
          if (dist < 1.35 && dist > 0.001) {
            float push = (1.0 - dist / 1.35) * 0.55 * bend;
            vec2 dir = normalize(toGrass);
            pos.x += dir.x * push;
            pos.z += dir.y * push;
            pos.y -= push * 0.35;
          }
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uSnow;
        varying float vHeight;
        varying float vTint;
        void main() {
          vec3 rootCol = vec3(0.14, 0.34, 0.13);
          vec3 midCol  = mix(vec3(0.24, 0.52, 0.18), vec3(0.32, 0.58, 0.20), vTint);
          vec3 tipCol  = mix(vec3(0.45, 0.68, 0.22), vec3(0.58, 0.74, 0.26), vTint);
          vec3 col = mix(rootCol, midCol, smoothstep(0.0, 0.58, vHeight));
          col = mix(col, tipCol, smoothstep(0.48, 1.0, vHeight));
          col = mix(col, vec3(0.88, 0.94, 0.99), uSnow * (0.38 + 0.52 * vHeight));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const count = 4800;
    const inst = new THREE.InstancedMesh(bladeGeo, grassMat, count);
    const dummy = new THREE.Object3D();
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < 24000) {
      tries++;
      const x = (Math.random() - 0.5) * 118;
      const z = (Math.random() - 0.5) * 112;
      if (Math.hypot(x, z) < 12.6) continue;
      if (Math.hypot(x, z + 24) < 10.2) continue;
      if (Math.hypot(x + 24, z + 12) < 9.5) continue;
      if (Math.hypot(x - 24, z + 12) < 9.5) continue;
      if (Math.hypot(x - 37, z - 4) < 8.6) continue;
      if (Math.abs(x) < 3.2 && z > -24 && z < 28) continue;

      const y = this.getTerrainHeight(x, z);
      if (y < -0.05 || y > 9.0) continue;

      dummy.position.set(x, y - 0.02, z);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      const s = 0.72 + Math.random() * 0.72;
      dummy.scale.set(s, s * (0.85 + Math.random() * 0.5), s);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);

    // 2. HD Hand-Painted Botanical Wildflower Crossed-Card Clusters (ZERO ConeGeometry triangles!)
    const crossGeo = new THREE.BufferGeometry();
    const cw = 0.44;
    const ch = 0.62;
    const fVerts = new Float32Array([
      -cw, 0, 0,   cw, 0, 0,   cw, ch, 0,   -cw, ch, 0,
      0, 0, -cw,   0, 0, cw,   0, ch, cw,   0, ch, -cw,
    ]);
    const fUvs = new Float32Array([
      0, 0,  1, 0,  1, 1,  0, 1,
      0, 0,  1, 0,  1, 1,  0, 1,
    ]);
    crossGeo.setAttribute('position', new THREE.BufferAttribute(fVerts, 3));
    crossGeo.setAttribute('uv', new THREE.BufferAttribute(fUvs, 2));
    crossGeo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    crossGeo.computeVertexNormals();

    const palettes = [
      ['#fffdf2', '#ffe066', '#9b7eff'],
      ['#ff9eb8', '#fff5d6', '#74d6ff'],
    ];
    palettes.forEach((pal) => {
      const fTex = createBotanicalWildflowerTexture(pal);
      const fMat = new THREE.MeshStandardMaterial({
        map: fTex,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.85,
        metalness: 0.0,
      });
      const fCount = 190;
      const fInst = new THREE.InstancedMesh(crossGeo, fMat, fCount);
      let fp = 0;
      for (let t = 0; t < 1800 && fp < fCount; t++) {
        const x = (Math.random() - 0.5) * 108;
        const z = (Math.random() - 0.5) * 102;
        if (Math.hypot(x, z) < 13.0 || Math.hypot(x, z + 24) < 10.8 || Math.hypot(x + 24, z + 12) < 10 || Math.hypot(x - 24, z + 12) < 10) continue;
        const y = this.getTerrainHeight(x, z);
        if (y < 0.02 || y > 8.0) continue;
        dummy.position.set(x, y - 0.02, z);
        dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
        const s = 0.78 + Math.random() * 0.55;
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        fInst.setMatrixAt(fp, dummy.matrix);
        fp++;
      }
      fInst.count = fp;
      fInst.instanceMatrix.needsUpdate = true;
      this.scene.add(fInst);
    });
  }

  /**
   * ==========================================================================
   *  LOAD ALL 25 CUSTOM 3D BUILDINGS, STRUCTURES, NATURE & PROPS INTO VALORIA!
   * ==========================================================================
   */
  async loadCustomWorld(onProgress = null) {
    const place = async (url, x, z, opts = {}) => {
      try {
        const { targetHeight = null, targetWidth = null, rotY = 0, yOffset = -0.05, colliderR = 0, tintHex = null, tag = 'prop' } = opts;
        const { root } = await this.assets.loadStaticAsset(url, { targetHeight, targetWidth, tintHex });
        const y = opts.fixedY !== undefined ? opts.fixedY : this.getTerrainHeight(x, z);
        root.position.set(x, y + yOffset, z);
        root.rotation.y = rotY;
        this.scene.add(root);
        if (colliderR > 0) this.collision.addCircle(x, z, colliderR, tag);
        return root;
      } catch (err) {
        console.error(`[ValoriaWorld] Failed to place ${url}:`, err);
        return null;
      }
    };

    // ------------------------------------------------------------------------
    // 1. ALL NEW HERO BUILDINGS & STRUCTURES
    // ------------------------------------------------------------------------
    if (onProgress) onProgress(0.12, 'Constructing Custom Village Buildings, Gazebo, Workshop & Lodge...');

    // Central Plaza Gazebo (0, 0)
    await place('./models/structures/Gazebo1.glb', 0.0, 0.0, { targetWidth: 6.4, rotY: 0, colliderR: 3.1, tag: 'gazebo' });

    // Grand Workshop & Gallery Hall (North-Center — Sable's station!)
    await place('./models/structures/Workshop1.glb', 0.0, -27.0, { targetWidth: 15.0, rotY: 0, colliderR: 6.2, tag: 'building_workshop' });
    this._addWarmLight(0, 4.2, -20.5, 0xffd280, 4.2, 24, false, 0);

    // West Village Homes (House1 + ChibiHouse1 framing Craft Yard — Morel's station!)
    await place('./models/buildings/House1.glb', -25.0, -13.0, { targetWidth: 12.2, rotY: 0.72, colliderR: 5.2, tag: 'building_house1' });
    this.smokeEmitters.push(new THREE.Vector3(-24.0, 8.6, -14.0));
    this._addWarmLight(-20.5, 2.8, -10.0, 0xff9d45, 4.8, 22, true, 0.8);

    await place('./models/buildings/ChibiHouse1.glb', -18.5, -24.5, { targetWidth: 9.8, rotY: 0.45, colliderR: 4.4, tag: 'building_chibi' });

    // East Hearthfire Lodge & House2 (Bramble's station!)
    await place('./models/buildings/Lodge1.glb', 25.0, -13.0, { targetWidth: 13.0, rotY: -0.72, colliderR: 5.5, tag: 'building_lodge' });
    this.smokeEmitters.push(new THREE.Vector3(26.0, 9.4, -14.0));
    this._addWarmLight(20.5, 3.0, -10.0, 0xffb352, 5.0, 22, true, 2.1);

    await place('./models/buildings/House2.glb', 19.5, -25.0, { targetWidth: 11.2, rotY: -0.5, colliderR: 4.8, tag: 'building_house2' });

    // East Hilltop Watchtower & Ceremonial Cannon (Sylva's station!)
    await place('./models/buildings/Watchtower1.glb', 38.5, 4.0, { targetHeight: 15.5, rotY: -Math.PI / 2, colliderR: 4.4, tag: 'building_watchtower' });
    this._addWarmLight(34.5, 6.2, 4.0, 0x9b72ff, 5.2, 24, false, 1.4);
    await place('./models/structures/Cannon1.glb', 33.8, 7.6, { targetHeight: 1.65, rotY: -1.1, colliderR: 1.0, tag: 'cannon' });

    // West Cliff Windmill (Clover's station!)
    await place('./models/buildings/Windmill1.glb', -41.5, -3.0, { targetHeight: 15.0, rotY: 1.35, colliderR: 4.2, tag: 'building_windmill' });

    // ------------------------------------------------------------------------
    // 2. BAZAAR COUNTER, BOATHOUSE, BRIDGE, WATERWHEEL, POND & ARCHES
    // ------------------------------------------------------------------------
    if (onProgress) onProgress(0.35, 'Placing Bazaar Counter, Boathouse, Mossy Bridge & Waterwheel...');

    // Elena's Bazaar Counter (West Plaza — Elena stands cleanly behind it!)
    await place('./models/structures/Bazaar1.glb', -10.4, 5.6, { targetWidth: 6.2, rotY: 0.65, colliderR: 2.2, tag: 'bazaar' });
    await place('./models/props/Potiondisplay1.glb', -9.4, 2.6, { targetHeight: 1.9, rotY: 0.72, colliderR: 0.9, tag: 'potion_display' });
    this._addWarmLight(-8.8, 3.0, 4.8, 0xffc872, 3.6, 16, true, 1.2);

    // Merchant Cart & Scenic Pond (East Plaza / Lodge approach)
    await place('./models/buildings/Cart1.glb', 10.6, 5.2, { targetWidth: 4.8, rotY: -0.65, colliderR: 2.0, tag: 'cart' });
    await place('./models/buildings/Pond1.glb', 22.0, 1.5, { targetWidth: 7.4, rotY: 0.3, colliderR: 3.0, tag: 'pond' });

    // Climbing Rose Pergola Arch framing the North Gallery walkway (open walkthrough!)
    await place('./models/structures/ClimbingRose1.glb', 0.0, -11.4, { targetHeight: 6.0, rotY: 0, colliderR: 0 });
    this.collision.addCircle(-2.7, -11.4, 0.6, 'arch_pillar');
    this.collision.addCircle(2.7, -11.4, 0.6, 'arch_pillar');

    // Mossy Bridge spanning Whispering Brook
    await place('./models/props/Mossybridge.glb', 0.0, 22.5, { targetWidth: 12.6, rotY: Math.PI / 2, fixedY: -0.65, yOffset: 0, colliderR: 0 });
    this.collision.addBox(-3.2, -2.55, 17.0, 28.0, 'bridge_rail');
    this.collision.addBox(2.55, 3.2, 17.0, 28.0, 'bridge_rail');

    // Whispering Brook Boathouse & Timber Waterwheel (Finn's Fishing Station!)
    await place('./models/structures/Boathouse1.glb', -18.8, 19.2, { targetWidth: 8.6, rotY: 0.15, fixedY: -0.45, yOffset: 0, colliderR: 3.4, tag: 'boathouse' });
    await place('./models/structures/Timberwheel1.glb', -8.8, 22.2, { targetHeight: 4.4, rotY: 0.25, fixedY: -0.5, yOffset: 0, colliderR: 2.0, tag: 'waterwheel' });

    // Mossy Stairs leading up toward Watchtower Overlook
    await place('./models/props/MossyStairs.glb', 28.5, 4.0, { targetWidth: 4.6, rotY: -Math.PI / 2, colliderR: 0 });

    // ------------------------------------------------------------------------
    // 3. ALL NEW VILLAGE PROPS (WELL, NOTICEBOARD, SIGNPOST, LECTERN, GRINDSTONE, CRATES, FENCES, LANTERNS)
    // ------------------------------------------------------------------------
    if (onProgress) onProgress(0.58, 'Dressing Plaza, Bazaar, Workshop & Meadows with Custom Props...');

    // Wishing Well, Noticeboard & Directional Signpost in Plaza
    await place('./models/props/WishingWell1.glb', 7.2, -1.8, { targetHeight: 3.2, rotY: -0.4, colliderR: 1.5, tag: 'well' });
    await place('./models/props/Noticeboard1.glb', 4.6, 5.4, { targetHeight: 2.3, rotY: -0.55, colliderR: 0.85, tag: 'noticeboard' });
    await place('./models/props/Signpost1.glb', -3.8, 10.6, { targetHeight: 2.9, rotY: 0.3, colliderR: 0.5, tag: 'signpost' });

    // Reading Lectern beside Sable at Grand Workshop
    await place('./models/props/ReadingLectern1.glb', -0.4, -18.0, { targetHeight: 1.45, rotY: 0, colliderR: 0.7, tag: 'lectern' });

    // Grindstone Wheel & Water Trough at Morel's Craft Yard & Pasture
    await place('./models/props/GrindstoneWheel1.glb', -18.2, -11.4, { targetHeight: 1.4, rotY: 0.5, colliderR: 0.85, tag: 'grindstone' });
    await place('./models/props/Trough.glb', -24.0, 4.5, { targetHeight: 1.0, rotY: 0.4, colliderR: 0.9, tag: 'trough' });

    // Produce Crates around Bazaar, Workshop & Boathouse
    const crateSpots = [
      ['./models/props/Crate1.glb', -12.6, 6.2, 0.3],
      ['./models/props/Crate2.glb', -11.8, 7.6, -0.4],
      ['./models/props/Crate1.glb', 9.2, 7.0, 0.8],
      ['./models/props/Crate2.glb', -14.2, 16.5, 0.2],
      ['./models/props/Crate1.glb', 18.8, -8.5, -0.5],
    ];
    for (const [url, cx, cz, rot] of crateSpots) {
      await place(url, cx, cz, { targetHeight: 1.1, rotY: rot, colliderR: 0.75 });
    }

    // Split-Rail Fences framing West Pasture & Meadow
    const fenceSpots = [
      [-16.5, 2.5, 0.25], [-19.8, 3.4, 0.25], [-23.1, 4.3, 0.25],
      [15.5, 11.2, -0.35], [18.8, 12.4, -0.35],
    ];
    for (const [fx, fz, rot] of fenceSpots) {
      await place('./models/props/Fence1.glb', fx, fz, { targetWidth: 3.4, rotY: rot, colliderR: 0.8 });
    }

    // Street Lantern Posts with Flickering Warm PointLights
    const lampSpots = [
      [-7.4, -0.6, 0], [7.4, 1.2, Math.PI],
      [-4.2, 14.8, 0.3], [4.2, 14.8, -0.3],
      [-13.5, -2.5, 0.6], [13.5, -2.5, -0.6],
      [23.5, 2.5, 0], [-23.5, 1.5, Math.PI],
    ];
    for (const [lx, lz, rot] of lampSpots) {
      await place('./models/buildings/Lanternpost1.glb', lx, lz, { targetHeight: 3.85, rotY: rot, colliderR: 0.45 });
      const ly = this.getTerrainHeight(lx, lz);
      this._addWarmLight(lx, ly + 3.25, lz, 0xffbd5c, 2.6, 16, true, lx * 0.5);
    }

    // ------------------------------------------------------------------------
    // 4. NATURE (TREES, BUSHES, BERRY BUSHES & MINEABLE ORE DEPOSITS)
    // ------------------------------------------------------------------------
    if (onProgress) onProgress(0.76, 'Planting Valoria Trees, Berry Bushes & Mineable Ore Deposits...');

    const treeSpots = [
      [-16.5, 8.5, 8.6, 0.4, null], [16.5, 8.5, 8.4, 1.9, null],
      [-31.0, -14.0, 9.5, 0.8, null], [31.5, -14.5, 9.2, 2.4, '#f0c47a'],
      [-16.5, -33.0, 10.0, 1.2, null], [16.5, -33.0, 9.8, 2.8, '#f0c47a'],
      [-24.0, 32.0, 9.2, 0.3, null], [22.5, 31.5, 9.0, 1.7, null],
      [-46.0, 10.0, 9.6, 2.1, null], [42.0, -8.0, 9.0, 0.9, '#f0c47a'],
      [-12.5, -16.5, 7.6, 0.6, '#f0c47a'], [12.5, -16.5, 7.8, 2.1, null],
      [28.5, 14.5, 8.2, 1.2, null], [-31.5, 16.5, 8.0, 2.7, null],
      [0.0, -38.5, 9.4, 1.5, null],
    ];
    for (let i = 0; i < treeSpots.length; i++) {
      const [tx, tz, h, rot, tint] = treeSpots[i];
      const mesh = await place('./models/nature/Trees1.glb', tx, tz, { targetHeight: h, rotY: rot, colliderR: 1.35, tintHex: tint, tag: 'tree' });
      this.interactNodes.push({
        id: `tree-${i}`, type: 'chop', name: 'Valoria Heartwood Tree',
        position: new THREE.Vector3(tx, this.getTerrainHeight(tx, tz) + 1.2, tz), radius: 4.5, mesh,
      });
    }

    const bushSpots = [
      ['./models/nature/bushes1.glb', -12.5, 10.5],
      ['./models/props/BerryBush1.glb', 12.5, 10.5],
      ['./models/nature/bushes1.glb', -21.5, -3.5],
      ['./models/props/BerryBush1.glb', 21.5, -3.5],
      ['./models/nature/bushes1.glb', -35.5, 4.5],
      ['./models/props/BerryBush1.glb', 10.5, 29.5],
      ['./models/nature/bushes1.glb', 13.2, 32.5],
      ['./models/props/BerryBush1.glb', -9.2, 29.8],
      ['./models/nature/bushes1.glb', 28.5, 9.5],
      ['./models/props/BerryBush1.glb', -26.5, 13.5],
    ];
    for (const [url, bx, bz] of bushSpots) {
      await place(url, bx, bz, { targetHeight: 1.2, rotY: bx * 0.7, colliderR: 0.65 });
    }

    // 5 Mineable Ore Deposits (structures/Deposit1.glb) for Morel's Mission!
    const oreSpots = [
      { x: -16.5, z: 11.8, name: 'Sunlit Ore Deposit' },
      { x: -29.5, z: -7.5, name: 'Rich Valoria Ore Deposit' },
      { x: 18.5, z: 14.5, name: 'Riverbank Ore Deposit' },
      { x: -16.5, z: 31.0, name: 'Glade Ore Deposit' },
      { x: 27.5, z: -4.2, name: 'Hilltop Ore Deposit' },
    ];
    for (let i = 0; i < oreSpots.length; i++) {
      const o = oreSpots[i];
      const mesh = await place('./models/structures/Deposit1.glb', o.x, o.z, { targetHeight: 1.75, rotY: i * 1.1, colliderR: 1.15, tag: 'ore' });
      this.interactNodes.push({
        id: `ore-${i}`, type: 'mine', name: o.name,
        position: new THREE.Vector3(o.x, this.getTerrainHeight(o.x, o.z) + 0.8, o.z), radius: 4.2, mesh,
      });
    }

    // 5. 3D PROJECT SHOWCASE EASELS & 5 COLLECTIBLE TREASURE CHESTS!
    if (onProgress) onProgress(0.92, 'Setting up 3D Project Easels & 5 Hidden Treasure Chests...');
    this._buildProjectEasels();
    await this._buildCollectibleFlowRelics();
  }

  _addWarmLight(x, y, z, hex, intensity, dist, flicker = false, phase = 0) {
    const light = new THREE.PointLight(hex, intensity, dist, 1.4);
    light.position.set(x, y, z);
    light.userData = { baseIntensity: intensity, flicker, phase };
    this.scene.add(light);
    this.sceneManager.registerLanternLight(light);
  }

  /**
   * Volumetric Layered Additive Fire Sprites (replaces blocky ConeGeometry triangles!)
   */
  _addBrazierFlame(x, y, z) {
    const mat = new THREE.SpriteMaterial({
      map: this._fireTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(0.88, 1.18, 1);
    sprite.userData = { baseY: y, phase: x + z };
    this.scene.add(sprite);
    this.animatedFlames.push(sprite);
    this._addWarmLight(x, y + 0.35, z, 0xff8c34, 3.6, 16, true, x * 0.4);
  }

  _buildProjectEasels() {
    const wood = new THREE.MeshStandardMaterial({ color: 0x5c3820, roughness: 0.78 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xe0b352, metalness: 0.65, roughness: 0.28 });
    const spots = [
      { x: -9.2, z: -18.2, rotY: 0.42 },
      { x: -5.2, z: -19.8, rotY: 0.18 },
      { x: 5.2, z: -19.8, rotY: -0.18 },
      { x: 9.2, z: -18.2, rotY: -0.42 },
      { x: 0.0, z: -19.6, rotY: 0 },
    ];

    spots.forEach((s, idx) => {
      const proj = PROJECTS[idx % PROJECTS.length];
      const y = this.getTerrainHeight(s.x, s.z);
      const g = new THREE.Group();

      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.9, 0.14), wood);
      postL.position.set(-1.1, 1.45, 0);
      const postR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.9, 0.14), wood);
      postR.position.set(1.1, 1.45, 0);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.72, 0.14), brass);
      frame.position.set(0, 2.05, 0.06);
      frame.castShadow = true;
      g.add(postL, postR, frame);

      // HD 1024px Canvas2D project poster
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 680;
      const ctx = c.getContext('2d');
      const grd = ctx.createLinearGradient(0, 0, 1024, 680);
      grd.addColorStop(0, '#13263a');
      grd.addColorStop(1, proj.accent || '#4da6e8');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, 1024, 680);
      ctx.strokeStyle = '#f5d482';
      ctx.lineWidth = 12;
      ctx.strokeRect(32, 32, 960, 616);
      ctx.fillStyle = '#ffe5a3';
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText(proj.category.toUpperCase() + ' • ' + proj.year, 72, 124);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 62px Georgia, serif';
      const words = proj.title.split(' ');
      let line = '', ly = 264;
      for (const w of words) {
        if ((line + w).length > 21) { ctx.fillText(line, 72, ly); line = w + ' '; ly += 80; }
        else line += w + ' ';
      }
      ctx.fillText(line, 72, ly);
      ctx.fillStyle = 'rgba(255,248,230,0.94)';
      ctx.font = '36px sans-serif';
      ctx.fillText(proj.tech.slice(0, 3).join('  •  '), 72, 572);

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 16;
      const poster = new THREE.Mesh(
        new THREE.PlaneGeometry(2.32, 1.5),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38 })
      );
      poster.position.set(0, 2.05, 0.14);
      g.add(poster);

      g.position.set(s.x, y, s.z);
      g.rotation.y = s.rotY;
      this.scene.add(g);
      this.collision.addCircle(s.x, s.z, 1.2, 'easel');
    });
  }

  /**
   * 5 Enchanted Floating 3D Flow Relics using your real GoldOre.glb crystal + luminous Aura Sprite (ZERO primitive polyhedra!)
   */
  async _buildCollectibleFlowRelics() {
    const specs = [
      { id: 'relic-plaza', name: 'Plaza Treasure Chest', url: './models/structures/Chest1.glb', x: -4.4, z: 2.2 },
      { id: 'relic-forge', name: 'Craftsman’s Treasure Chest', url: './models/structures/Chest2.glb', x: -16.8, z: -13.5 },
      { id: 'relic-gallery', name: 'Curator’s Treasure Chest', url: './models/structures/Chest1.glb', x: 7.4, z: -20.8 },
      { id: 'relic-tavern', name: 'Lodge Treasure Chest', url: './models/structures/Chest2.glb', x: 18.8, z: -6.2 },
      { id: 'relic-shrine', name: 'Watchtower Treasure Chest', url: './models/structures/Chest1.glb', x: 34.5, z: 6.2 },
    ];

    for (let idx = 0; idx < specs.length; idx++) {
      const s = specs[idx];
      const y = this.getTerrainHeight(s.x, s.z);
      const g = new THREE.Group();

      try {
        const { root: chest } = await this.assets.loadStaticAsset(s.url, { targetHeight: 0.95 });
        g.add(chest);
      } catch {}

      const aura = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this._relicTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      aura.position.y = 0.75;
      aura.scale.set(1.6, 1.6, 1);
      g.add(aura);

      g.position.set(s.x, y, s.z);
      this.scene.add(g);

      this.collectibleRelics.push({
        id: s.id,
        name: s.name,
        mesh: g,
        aura,
        baseY: y,
        phase: idx * 1.3,
        position: new THREE.Vector3(s.x, y + 0.6, s.z),
        collected: false,
      });
    }
  }

  getNearestRelic(playerPos, maxDist = 3.2) {
    let best = null;
    let bestD = maxDist;
    for (const r of this.collectibleRelics) {
      if (r.collected) continue;
      const d = playerPos.distanceTo(r.position);
      if (d < bestD) { bestD = d; best = r; }
    }
    return best;
  }

  markRelicCollected(relicId, silent = false) {
    const r = this.collectibleRelics.find((x) => x.id === relicId);
    if (!r || r.collected) return false;
    r.collected = true;
    r.mesh.visible = false;
    if (!silent && this.particles) {
      this.particles.burst(r.position, 0x7ef2ff, 22, 4.4, 1.0, 1.0, -1.5);
      this.particles.burst(r.position, 0xffe47a, 14, 3.2, 0.9, 0.9, -1.2);
    }
    return true;
  }

  update(dt, elapsed, windStrength = 1.0, snowCover = 0.0, rainIntensity = 0.0, playerPos = null) {
    this.terrainUniforms.uSnow.value = snowCover;
    this.terrainMat.roughness = THREE.MathUtils.lerp(0.86, 0.36, rainIntensity);

    this.waterUniforms.uTime.value = elapsed;
    if (this.sceneManager._sunDir) this.waterUniforms.uSunDir.value.copy(this.sceneManager._sunDir);
    if (this.sceneManager.skyUniforms) this.waterUniforms.uSkyColor.value.copy(this.sceneManager.skyUniforms.uMidColor.value);

    this.grassUniforms.uTime.value = elapsed;
    this.grassUniforms.uWind.value = windStrength;
    this.grassUniforms.uSnow.value = snowCover;
    if (playerPos) this.grassUniforms.uPlayerPos.value.copy(playerPos);

    if (this.waterfallTex) this.waterfallTex.offset.y += dt * 0.92;
    if (this.fishingRipple) this.fishingRipple.scale.setScalar(0.85 + Math.sin(elapsed * 2.6) * 0.22);
    if (this.fishingBobber && this.fishingBobber.visible) {
      this.fishingBobber.position.y = -0.44 + Math.sin(elapsed * 4.2) * 0.05;
    }

    for (const fl of this.animatedFlames) {
      const p = fl.userData.phase;
      fl.scale.set(0.82 + Math.cos(elapsed * 11 + p) * 0.10, 1.10 + Math.sin(elapsed * 13 + p) * 0.20, 1);
      fl.position.y = fl.userData.baseY + Math.sin(elapsed * 14 + p) * 0.03;
    }

    for (const r of this.collectibleRelics) {
      if (r.collected) continue;
      const pulse = 1.45 + Math.sin(elapsed * 3.2 + r.phase) * 0.25;
      r.aura.scale.set(pulse, pulse, 1);
    }

    if (this.particles) {
      this.smokeTimer += dt;
      if (this.smokeTimer > 0.58) {
        this.smokeTimer = 0;
        for (const pt of this.smokeEmitters) this.particles.spawnSmokePuff(pt, 0xebe4da, 2.0);
      }
      this.emberTimer += dt;
      if (this.emberTimer > 0.36) {
        this.emberTimer = 0;
        for (const pt of this.emberEmitters) {
          this.particles.burst(
            new THREE.Vector3(pt.x + (Math.random() - 0.5) * 1.4, pt.y, pt.z + (Math.random() - 0.5) * 1.4),
            0xff9436, 2, 1.35, 1.1, 0.55, 1.25
          );
        }
      }
    }
  }
}
