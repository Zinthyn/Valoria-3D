import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { createMoonTexture } from './ProceduralArt.js';

const SanitizeNaNShader = {
  uniforms: {
    tDiffuse: { value: null },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    float cleanVal(float v) {
      if (v != v) return 0.0;
      if (!(v >= 0.0 && v <= 65000.0)) return 0.0;
      return min(v, 5.5);
    }
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      gl_FragColor = vec4(cleanVal(tex.r), cleanVal(tex.g), cleanVal(tex.b), 1.0);
    }
  `,
};

const FilmicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    uVignette: { value: 0.16 },
    uSaturation: { value: 1.11 },
    uWarmth: { value: 0.024 },
    uSharpness: { value: 0.24 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uVignette;
    uniform float uSaturation;
    uniform float uWarmth;
    uniform float uSharpness;
    varying vec2 vUv;

    vec3 safeTex(vec2 uv) {
      vec3 c = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb;
      return vec3(
        (c.r >= 0.0 && c.r <= 16.0) ? c.r : 0.0,
        (c.g >= 0.0 && c.g <= 16.0) ? c.g : 0.0,
        (c.b >= 0.0 && c.b <= 16.0) ? c.b : 0.0
      );
    }

    void main() {
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 center = safeTex(vUv);

      vec3 blur = (
        safeTex(vUv + vec2(px.x, 0.0)) +
        safeTex(vUv - vec2(px.x, 0.0)) +
        safeTex(vUv + vec2(0.0, px.y)) +
        safeTex(vUv - vec2(0.0, px.y))
      ) * 0.25;
      vec3 detail = clamp(center - blur, -0.18, 0.18);
      vec3 col = max(center + detail * uSharpness, 0.0);

      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, uSaturation);
      col.r += uWarmth * (0.35 + 0.65 * luma);
      col.b -= uWarmth * 0.42 * luma;

      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * uVignette * 2.0;
      col *= clamp(vig, 0.72, 1.0);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export class SceneManager {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xb8dff4, 0.0024);

    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.15, 760);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this._buildOutdoorHDRIBL();

    const pr = this.renderer.getPixelRatio();
    const rtW = Math.floor(window.innerWidth * pr);
    const rtH = Math.floor(window.innerHeight * pr);
    const msaaTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      samples: 4,
    });

    this.composer = new EffectComposer(this.renderer, msaaTarget);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(window.innerWidth, window.innerHeight);

    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.sanitizePass = new ShaderPass(SanitizeNaNShader);
    this.composer.addPass(this.sanitizePass);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.22,
      0.52,
      0.92
    );
    this.composer.addPass(this.bloomPass);
    this.gradePass = new ShaderPass(FilmicGradeShader);
    this.gradePass.uniforms.uResolution.value.set(rtW, rtH);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(new OutputPass());
    this.smaaPass = new SMAAPass(rtW, rtH);
    this.composer.addPass(this.smaaPass);

    this.useComposer = true;

    this.yaw = Math.PI;
    this.pitch = 0.21;
    this.distance = 6.4;
    this.targetDistance = 6.4;
    this.currentLookAt = new THREE.Vector3(0, 1.5, 6);
    this.currentCamPos = new THREE.Vector3(0, 14, 28);

    this.titleOrbitActive = true;
    this.cinematicMode = null;
    this.cinematicTargetPos = new THREE.Vector3();
    this.cinematicLookAt = new THREE.Vector3();

    this.timeOfDay = 10.6;
    this.timeSpeed = 0.028;
    this.weatherMode = 'sunny';
    this.lanternLights = [];
    this._sunDir = new THREE.Vector3(0.55, 0.72, 0.42).normalize();

    this._setupLights();
    this._setupAtmosphericSkyAndMoons();

    window.addEventListener('resize', () => this.onResize());
  }

  _buildOutdoorHDRIBL() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(50, 32, 24);
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 zenith = vec3(0.22, 0.56, 1.05);
          vec3 horizon = vec3(0.95, 0.96, 1.02);
          vec3 ground = vec3(0.28, 0.42, 0.22);
          vec3 col = d.y >= 0.0
            ? mix(horizon, zenith, pow(clamp(d.y, 0.0, 1.0), 0.55))
            : mix(horizon * 0.75, ground, clamp(-d.y * 2.2, 0.0, 1.0));
          vec3 sunD = normalize(vec3(0.55, 0.68, 0.45));
          float s = max(dot(d, sunD), 0.0);
          col += vec3(3.8, 3.2, 2.3) * pow(s, 48.0);
          col += vec3(0.55, 0.45, 0.30) * pow(s, 6.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(envGeo, envMat));

    this.scene.environment = pmrem.fromScene(envScene, 0.025).texture;
    this.scene.environmentIntensity = 0.62;
    pmrem.dispose();
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xa8dcff, 0x5d7a42, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d4, 2.65);
    this.sunLight.position.set(55, 82, 42);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 180;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.022;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillLight = new THREE.DirectionalLight(0x8ecbff, 0.58);
    this.fillLight.position.set(-48, 32, -40);
    this.scene.add(this.fillLight);

    this.bounceLight = new THREE.DirectionalLight(0xd9b882, 0.24);
    this.bounceLight.position.set(18, -22, 24);
    this.scene.add(this.bounceLight);
  }

  _setupAtmosphericSkyAndMoons() {
    const skyGeo = new THREE.SphereGeometry(380, 48, 32);
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(0x1674d1) },
      uMidColor: { value: new THREE.Color(0x64bef7) },
      uHorizonColor: { value: new THREE.Color(0xdcf3ff) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.65, 0.45).normalize() },
      uSunColor: { value: new THREE.Color(0xfff3cf) },
      uCloudCover: { value: 0.48 },
      uCloudDark: { value: 0.0 },
      uNightFactor: { value: 0.0 },
      uAuroraFactor: { value: 0.0 },
      uTime: { value: 0.0 },
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uCloudCover;
        uniform float uCloudDark;
        uniform float uNightFactor;
        uniform float uAuroraFactor;
        uniform float uTime;
        varying vec3 vWorldPos;

        float hash2(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash2(i + vec2(0.0, 0.0)), hash2(i + vec2(1.0, 0.0)), u.x),
            mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.52;
          mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
          for (int i = 0; i < 5; i++) {
            v += a * noise2(p);
            p = rot * p * 2.04 + vec2(17.1, 31.7);
            a *= 0.5;
          }
          return v;
        }
        float hash3(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);

          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.30, h));
          col = mix(col, uTopColor, smoothstep(0.24, 0.86, h));

          float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
          float dayVis = (1.0 - uNightFactor * 0.88) * (1.0 - uCloudDark * 0.65);
          col += uSunColor * pow(sunAmt, 7.0) * 0.34 * dayVis;
          col += uSunColor * pow(sunAmt, 96.0) * 0.85 * dayVis;
          col += vec3(1.5, 1.42, 1.25) * smoothstep(0.9985, 0.9996, sunAmt) * dayVis;

          if (uNightFactor > 0.05 && h > 0.06) {
            vec3 grid = floor(dir * 195.0);
            float rnd = hash3(grid);
            if (rnd > 0.992) {
              float twinkle = 0.5 + 0.5 * sin(uTime * 2.8 + rnd * 95.0);
              col += vec3(0.88, 0.94, 1.0) * twinkle * uNightFactor * smoothstep(0.06, 0.28, h);
            }
          }

          if (uAuroraFactor > 0.02 && h > 0.12 && h < 0.78) {
            float wave1 = sin(dir.x * 5.2 + uTime * 0.45 + sin(dir.z * 3.5 + uTime * 0.25) * 1.4);
            float wave2 = cos(dir.x * 8.0 - uTime * 0.32 + dir.z * 4.2);
            float band = smoothstep(0.15, 0.95, 1.0 - abs(h - 0.38 - wave1 * 0.09) * 5.2);
            float shimmer = 0.55 + 0.45 * sin(dir.x * 16.0 + uTime * 1.5 + wave2 * 2.0);
            vec3 auroraCol = mix(vec3(0.18, 0.92, 0.85), vec3(0.68, 0.42, 0.98), clamp(wave2 * 0.5 + 0.5, 0.0, 1.0));
            col += auroraCol * band * shimmer * uAuroraFactor * 0.72;
          }

          if (h > 0.025) {
            vec2 cloudUV = dir.xz / (h + 0.18) * 0.85;
            cloudUV += vec2(uTime * 0.011, uTime * 0.004);
            float c1 = fbm(cloudUV * 1.45);
            float c2 = fbm(cloudUV * 2.9 - vec2(uTime * 0.008, 0.0));
            float density = c1 * 0.72 + c2 * 0.28;
            float thresh = mix(0.64, 0.34, uCloudCover);
            float cloudAlpha = smoothstep(thresh, thresh + 0.24, density) * smoothstep(0.025, 0.19, h);

            float edgeLight = smoothstep(thresh, thresh + 0.12, density) * (1.0 - smoothstep(thresh + 0.12, thresh + 0.30, density));
            vec3 litTop = mix(vec3(1.0, 0.99, 0.97), uSunColor, 0.32);
            vec3 shadowBase = mix(vec3(0.64, 0.74, 0.86), uMidColor * 0.75, 0.5);
            vec3 cloudCol = mix(shadowBase, litTop, smoothstep(0.45, 0.85, c1));
            cloudCol += uSunColor * pow(sunAmt, 4.0) * (0.28 + edgeLight * 0.45) * dayVis;
            cloudCol = mix(cloudCol, vec3(0.32, 0.38, 0.46), uCloudDark * 0.72);
            cloudCol = mix(cloudCol, vec3(0.16, 0.20, 0.34), uNightFactor * 0.78);

            col = mix(col, cloudCol, cloudAlpha * 0.86);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    const moonGroup = new THREE.Group();
    const moonTex = createMoonTexture('#e8f8ff', '#72bde8');
    this.bigMoonMat = new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, opacity: 0.42, fog: false, depthWrite: false });
    const bigMoon = new THREE.Mesh(new THREE.CircleGeometry(46, 48), this.bigMoonMat);
    bigMoon.position.set(-22, 108, -265);
    bigMoon.lookAt(0, 10, 0);
    moonGroup.add(bigMoon);

    this.smallMoonMat = new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, opacity: 0.54, fog: false, depthWrite: false });
    const smallMoon = new THREE.Mesh(new THREE.CircleGeometry(14, 32), this.smallMoonMat);
    smallMoon.position.set(-76, 98, -254);
    smallMoon.lookAt(0, 10, 0);
    moonGroup.add(smallMoon);
    this.scene.add(moonGroup);
  }

  registerLanternLight(light, emissiveMesh = null) {
    this.lanternLights.push({ light, emissiveMesh });
  }

  setWeatherMode(mode) {
    this.weatherMode = mode;
    if (mode === 'aurora') this.timeOfDay = 22.4;
    else if (mode === 'breeze') this.timeOfDay = 17.5;
    else if (mode === 'sunny' && (this.timeOfDay > 19.5 || this.timeOfDay < 6.5)) this.timeOfDay = 10.6;
  }

  cycleTimePreset() {
    const presets = [9.8, 14.0, 17.6, 22.3];
    let next = presets[0];
    for (const p of presets) {
      if (this.timeOfDay < p - 0.45) { next = p; break; }
    }
    this.timeOfDay = next;
  }

  getTimeInfo() {
    const h = Math.floor(this.timeOfDay) % 24;
    const m = Math.floor((this.timeOfDay % 1) * 60);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    const formatted = `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
    let period = 'Sunlit Day';
    if (this.timeOfDay >= 5 && this.timeOfDay < 8.5) period = 'Kilima Dawn';
    else if (this.timeOfDay >= 8.5 && this.timeOfDay < 12) period = 'Sunlit Morning';
    else if (this.timeOfDay >= 12 && this.timeOfDay < 16.8) period = 'Radiant Afternoon';
    else if (this.timeOfDay >= 16.8 && this.timeOfDay < 20) period = 'Golden Sunset';
    else period = 'Starry Flow Night';
    return { formatted, period, hours: this.timeOfDay };
  }

  setDialogueCamera(playerPos, npcPos, mode = 'dialogue') {
    this.cinematicMode = mode;
    const dir = new THREE.Vector3().subVectors(npcPos, playerPos).setY(0);
    if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);

    if (mode === 'tome') {
      this.cinematicTargetPos
        .copy(playerPos)
        .addScaledVector(dir, 2.55)
        .addScaledVector(side, -1.05)
        .add(new THREE.Vector3(0, 1.48, 0));
      this.cinematicLookAt
        .copy(playerPos)
        .addScaledVector(side, 0.94)
        .add(new THREE.Vector3(0, 1.18, 0));
    } else {
      const mid = new THREE.Vector3().addVectors(playerPos, npcPos).multiplyScalar(0.5);
      this.cinematicTargetPos
        .copy(playerPos)
        .addScaledVector(dir, -1.85)
        .addScaledVector(side, 2.0)
        .add(new THREE.Vector3(0, 1.78, 0));
      this.cinematicLookAt.copy(mid).add(new THREE.Vector3(0, 1.28, 0));
    }
  }

  setSelfTomeCamera(playerPos, playerFacingY) {
    const forward = new THREE.Vector3(Math.sin(playerFacingY), 0, Math.cos(playerFacingY));
    const virtual = new THREE.Vector3().copy(playerPos).addScaledVector(forward, 3.0);
    this.setDialogueCamera(playerPos, virtual, 'tome');
  }

  clearCinematicCamera() {
    this.cinematicMode = null;
  }

  togglePostFX() {
    this.useComposer = !this.useComposer;
    return this.useComposer;
  }

  update(dt, elapsed, playerPos, getTerrainHeight = null, speedBoost = false) {
    this.timeOfDay = (this.timeOfDay + dt * this.timeSpeed) % 24;
    this.skyUniforms.uTime.value = elapsed;

    const t = this.timeOfDay;
    const topDay = new THREE.Color(0x1470cc);
    const midDay = new THREE.Color(0x5ebcf5);
    const horDay = new THREE.Color(0xd8f3ff);
    const topSunset = new THREE.Color(0x2c3b7a);
    const midSunset = new THREE.Color(0xc96f98);
    const horSunset = new THREE.Color(0xffa963);
    const topNight = new THREE.Color(0x09132e);
    const midNight = new THREE.Color(0x1c2856);
    const horNight = new THREE.Color(0x3a376e);

    let nightFactor = 0;
    let sunsetFactor = 0;
    if (t >= 16.8 && t <= 20) {
      sunsetFactor = Math.sin(((t - 16.8) / 3.2) * Math.PI);
      nightFactor = Math.max(0, (t - 18.3) / 1.7);
    } else if (t > 20 || t < 5) {
      nightFactor = 1.0;
    } else if (t >= 5 && t <= 7.5) {
      sunsetFactor = Math.sin(((t - 5) / 2.5) * Math.PI) * 0.85;
      nightFactor = Math.max(0, 1 - (t - 5) / 1.6);
    }

    const top = topDay.clone().lerp(topSunset, sunsetFactor).lerp(topNight, nightFactor);
    const mid = midDay.clone().lerp(midSunset, sunsetFactor).lerp(midNight, nightFactor);
    const hor = horDay.clone().lerp(horSunset, sunsetFactor).lerp(horNight, nightFactor);

    const isRain = this.weatherMode === 'rain';
    const isSnow = this.weatherMode === 'snow';
    const isAurora = this.weatherMode === 'aurora';
    if (isRain) {
      top.lerp(new THREE.Color(0x2a394a), 0.72);
      mid.lerp(new THREE.Color(0x4b6075), 0.72);
      hor.lerp(new THREE.Color(0x7c90a3), 0.74);
    } else if (isSnow) {
      top.lerp(new THREE.Color(0x4f6d90), 0.52);
      mid.lerp(new THREE.Color(0x9ab8d6), 0.58);
      hor.lerp(new THREE.Color(0xddeaf5), 0.68);
    }

    const sunAngle = ((t - 6) / 12) * Math.PI;
    this._sunDir.set(Math.cos(sunAngle) * 0.82, Math.max(0.26, Math.sin(sunAngle) * 0.86), 0.42).normalize();

    this.skyUniforms.uTopColor.value.copy(top);
    this.skyUniforms.uMidColor.value.copy(mid);
    this.skyUniforms.uHorizonColor.value.copy(hor);
    this.skyUniforms.uSunDir.value.copy(this._sunDir);
    this.skyUniforms.uSunColor.value.setHex(sunsetFactor > 0.3 ? 0xffb36b : isSnow ? 0xedf6ff : 0xfff3d4);
    this.skyUniforms.uCloudCover.value = THREE.MathUtils.lerp(
      this.skyUniforms.uCloudCover.value,
      isRain ? 0.86 : isSnow ? 0.74 : this.weatherMode === 'breeze' ? 0.56 : 0.42,
      dt * 1.5
    );
    this.skyUniforms.uCloudDark.value = THREE.MathUtils.lerp(this.skyUniforms.uCloudDark.value, isRain ? 0.85 : 0.0, dt * 1.5);
    this.skyUniforms.uNightFactor.value = Math.max(nightFactor, isAurora ? 1.0 : 0.0);
    this.skyUniforms.uAuroraFactor.value = THREE.MathUtils.lerp(
      this.skyUniforms.uAuroraFactor.value,
      isAurora ? 1.0 : nightFactor * 0.25,
      1 - Math.exp(-dt * 2.0)
    );

    const fogTarget = hor.clone().lerp(mid, 0.25);
    this.scene.fog.color.lerp(fogTarget, 1 - Math.exp(-dt * 3.0));
    const targetFogDensity = isRain ? 0.0058 : isSnow ? 0.0050 : 0.0023;
    this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, targetFogDensity, 1 - Math.exp(-dt * 2.5));

    this.gradePass.uniforms.uWarmth.value = THREE.MathUtils.lerp(
      this.gradePass.uniforms.uWarmth.value,
      isSnow ? -0.018 : isRain ? -0.015 : sunsetFactor > 0.25 ? 0.045 : 0.022,
      dt * 2
    );

    const moonOp = isRain ? 0.1 : isAurora ? 0.72 : 0.40;
    this.bigMoonMat.opacity = THREE.MathUtils.lerp(this.bigMoonMat.opacity, moonOp, dt * 2);
    this.smallMoonMat.opacity = THREE.MathUtils.lerp(this.smallMoonMat.opacity, moonOp + 0.1, dt * 2);

    const focusX = this.titleOrbitActive ? 0 : playerPos.x;
    const focusZ = this.titleOrbitActive ? -4 : playerPos.z;
    const snap = 0.5;
    const sx = Math.round(focusX / snap) * snap;
    const sz = Math.round(focusZ / snap) * snap;
    this.sunLight.target.position.set(sx, 0, sz);
    this.sunLight.position.set(
      sx + this._sunDir.x * 76,
      this._sunDir.y * 76,
      sz + this._sunDir.z * 76
    );
    this.sunLight.target.updateMatrixWorld();

    let sunIntensity = THREE.MathUtils.lerp(2.65, 0.60, nightFactor);
    if (isRain) sunIntensity *= 0.48;
    if (isSnow) sunIntensity *= 0.80;
    this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, sunIntensity, dt * 3);
    this.sunLight.color.setHex(
      isSnow ? 0xe6f2ff : sunsetFactor > 0.35 ? 0xffb370 : nightFactor > 0.5 ? 0x99b8ff : 0xfff3d6
    );
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.82, 0.48, nightFactor);
    this.hemiLight.color.copy(mid);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(
      this.scene.environmentIntensity,
      isRain ? 0.38 : nightFactor > 0.5 ? 0.28 : 0.62,
      dt * 2.5
    );

    const lanternBoost = 0.72 + sunsetFactor * 0.55 + nightFactor * 1.35 + (isRain || isSnow ? 0.48 : 0);
    for (const item of this.lanternLights) {
      const flicker = item.light.userData.flicker
        ? 0.90 + Math.sin(elapsed * 9.5 + item.light.userData.phase) * 0.10 + Math.sin(elapsed * 17.3) * 0.04
        : 1.0;
      item.light.intensity = item.light.userData.baseIntensity * lanternBoost * flicker;
    }

    if (this.titleOrbitActive) {
      const a = elapsed * 0.12;
      this.camera.position.set(Math.sin(a) * 32, 13.5 + Math.sin(elapsed * 0.35) * 1.3, -2 + Math.cos(a) * 30);
      this.camera.lookAt(0, 3.0, -6);
      this.currentCamPos.copy(this.camera.position);
      this.currentLookAt.set(0, 3.0, -6);
    } else if (this.cinematicMode) {
      this.currentCamPos.lerp(this.cinematicTargetPos, 1 - Math.exp(-dt * 6.0));
      this.currentLookAt.lerp(this.cinematicLookAt, 1 - Math.exp(-dt * 6.5));
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentLookAt);
    } else {
      this.distance = THREE.MathUtils.lerp(this.distance, this.targetDistance, 1 - Math.exp(-dt * 7));
      const pitchClamped = THREE.MathUtils.clamp(this.pitch, -0.08, 0.90);
      const horiz = Math.cos(pitchClamped) * this.distance;
      const camOffset = new THREE.Vector3(
        Math.sin(this.yaw) * horiz,
        Math.sin(pitchClamped) * this.distance + 1.55,
        Math.cos(this.yaw) * horiz
      );
      const desiredPos = new THREE.Vector3().copy(playerPos).add(camOffset);
      const minCamGround = getTerrainHeight ? getTerrainHeight(desiredPos.x, desiredPos.z) + 0.82 : playerPos.y + 0.65;
      desiredPos.y = Math.max(desiredPos.y, minCamGround, playerPos.y + 0.65);

      const desiredLook = new THREE.Vector3(playerPos.x, playerPos.y + 1.42, playerPos.z);
      this.currentCamPos.lerp(desiredPos, 1 - Math.exp(-dt * 11));
      this.currentLookAt.lerp(desiredLook, 1 - Math.exp(-dt * 13));
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentLookAt);
    }

    const targetFov = this.cinematicMode ? 46 : speedBoost ? 57 : 52;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-dt * 6));
      this.camera.updateProjectionMatrix();
    }
  }

  render() {
    if (this.useComposer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = this.renderer.getPixelRatio();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.gradePass.uniforms.uResolution.value.set(w * pr, h * pr);
    if (this.smaaPass) this.smaaPass.setSize(w * pr, h * pr);
  }
}
