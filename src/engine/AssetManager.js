import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createContactShadowTexture } from './ProceduralArt.js';

let _sharedShadowTex = null;
function getShadowTex() {
  if (!_sharedShadowTex) _sharedShadowTex = createContactShadowTexture();
  return _sharedShadowTex;
}

export class AssetManager {
  constructor(renderer = null) {
    this.maxAnisotropy = renderer ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 8;

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('./draco/');
    this.dracoLoader.preload();

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    this.cache = new Map();
    this.inFlight = new Map();
  }

  async _fetchGLB(url) {
    if (this.cache.has(url)) return this.cache.get(url);
    if (this.inFlight.has(url)) return this.inFlight.get(url);

    const promise = new Promise((resolve, reject) => {
      this.gltfLoader.load(
        encodeURI(url),
        (gltf) => {
          const entry = { scene: gltf.scene, clips: gltf.animations || [] };
          this.cache.set(url, entry);
          this.inFlight.delete(url);
          resolve(entry);
        },
        undefined,
        (err) => {
          console.error(`[AssetManager] Failed to load ${url}:`, err);
          this.inFlight.delete(url);
          reject(err);
        }
      );
    });
    this.inFlight.set(url, promise);
    return promise;
  }

  _sanitizeGeometry(geo, mesh = null) {
    if (!geo || !geo.attributes) return;

    // 100% InterleavedBufferAttribute-safe sanitization via getX/Y/Z & setXYZ!
    if (!geo.userData._v6Sanitized) {
      geo.userData._v6Sanitized = true;

      const pos = geo.attributes.position;
      if (pos) {
        let dirty = false;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
            pos.setXYZ(i, Number.isFinite(x) ? x : 0, Number.isFinite(y) ? y : 0, Number.isFinite(z) ? z : 0);
            dirty = true;
          }
        }
        if (dirty) pos.needsUpdate = true;
      }

      const uv = geo.attributes.uv;
      if (uv) {
        let dirty = false;
        for (let i = 0; i < uv.count; i++) {
          const u = uv.getX(i), v = uv.getY(i);
          if (!Number.isFinite(u) || !Number.isFinite(v)) {
            uv.setXY(i, Number.isFinite(u) ? u : 0, Number.isFinite(v) ? v : 0);
            dirty = true;
          }
        }
        if (dirty) uv.needsUpdate = true;
      }

      const norm = geo.attributes.normal;
      if (!norm) {
        geo.computeVertexNormals();
      } else {
        let dirty = false;
        for (let i = 0; i < norm.count; i++) {
          const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
          const l2 = nx * nx + ny * ny + nz * nz;
          if (!Number.isFinite(l2) || l2 < 1e-6) {
            norm.setXYZ(i, 0, 1, 0);
            dirty = true;
          }
        }
        if (dirty) norm.needsUpdate = true;
      }

      const tan = geo.attributes.tangent;
      if (tan) {
        for (let i = 0; i < tan.count; i++) {
          if (
            !Number.isFinite(tan.getX(i)) || !Number.isFinite(tan.getY(i)) ||
            !Number.isFinite(tan.getZ(i)) || !Number.isFinite(tan.getW(i))
          ) {
            geo.deleteAttribute('tangent');
            break;
          }
        }
      }
    }

    if (mesh && mesh.isSkinnedMesh && mesh.skeleton && mesh.skeleton.bones.length > 0) {
      const maxBone = mesh.skeleton.bones.length - 1;
      const skinIdx = geo.attributes.skinIndex;
      const skinWgt = geo.attributes.skinWeight;

      if (skinIdx) {
        let dirty = false;
        for (let i = 0; i < skinIdx.count; i++) {
          const a = skinIdx.getX(i), b = skinIdx.getY(i), c = skinIdx.getZ(i), d = skinIdx.getW(i);
          const fa = Number.isFinite(a) && a >= 0 && a <= maxBone ? a : 0;
          const fb = Number.isFinite(b) && b >= 0 && b <= maxBone ? b : 0;
          const fc = Number.isFinite(c) && c >= 0 && c <= maxBone ? c : 0;
          const fd = Number.isFinite(d) && d >= 0 && d <= maxBone ? d : 0;
          if (fa !== a || fb !== b || fc !== c || fd !== d) {
            skinIdx.setXYZW(i, fa, fb, fc, fd);
            dirty = true;
          }
        }
        if (dirty) skinIdx.needsUpdate = true;
      }

      if (skinWgt) {
        let dirty = false;
        for (let i = 0; i < skinWgt.count; i++) {
          const w0 = Number.isFinite(skinWgt.getX(i)) && skinWgt.getX(i) > 0 ? skinWgt.getX(i) : 0;
          const w1 = Number.isFinite(skinWgt.getY(i)) && skinWgt.getY(i) > 0 ? skinWgt.getY(i) : 0;
          const w2 = Number.isFinite(skinWgt.getZ(i)) && skinWgt.getZ(i) > 0 ? skinWgt.getZ(i) : 0;
          const w3 = Number.isFinite(skinWgt.getW(i)) && skinWgt.getW(i) > 0 ? skinWgt.getW(i) : 0;
          const sum = w0 + w1 + w2 + w3;
          if (sum < 1e-4) {
            skinWgt.setXYZW(i, 1, 0, 0, 0);
            dirty = true;
          } else if (Math.abs(sum - 1.0) > 1e-3) {
            const inv = 1.0 / sum;
            skinWgt.setXYZW(i, w0 * inv, w1 * inv, w2 * inv, w3 * inv);
            dirty = true;
          }
        }
        if (dirty) skinWgt.needsUpdate = true;
      }
    }
  }

  _computeSafeBounds(root) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const tmp = new THREE.Box3();

    root.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      if (!obj.geometry.boundingBox || obj.geometry.boundingBox.isEmpty()) return;
      tmp.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
      if (
        Number.isFinite(tmp.min.x) && Number.isFinite(tmp.min.y) && Number.isFinite(tmp.min.z) &&
        Number.isFinite(tmp.max.x) && Number.isFinite(tmp.max.y) && Number.isFinite(tmp.max.z)
      ) {
        box.union(tmp);
      }
    });

    if (box.isEmpty()) {
      box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.8, 0.5));
    }
    return box;
  }

  _polishMaterials(root, { tintHex = null, roughnessMin = 0.42, metalnessMax = 0.42, emissiveBoost = 1.0 } = {}) {
    const aniso = this.maxAnisotropy;
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      this._sanitizeGeometry(obj.geometry, obj);
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const fixed = mats.map((orig) => {
        if (!orig) return new THREE.MeshStandardMaterial({ color: 0xe6d4b8, roughness: 0.78 });
        const m = tintHex ? orig.clone() : orig;
        for (const mapKey of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
          if (m[mapKey]) {
            m[mapKey].anisotropy = aniso;
            m[mapKey].needsUpdate = true;
          }
        }
        if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
        if (m.emissiveMap) {
          m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
          m.emissiveIntensity = Math.max(m.emissiveIntensity || 1.0, emissiveBoost);
        }
        if (m.normalScale) {
          m.normalScale.set(1.15, 1.15);
        }
        if (tintHex && m.color) {
          m.color.multiply(new THREE.Color(tintHex));
        }
        if (typeof m.roughness === 'number') m.roughness = Math.max(roughnessMin, Math.min(0.92, m.roughness));
        if (typeof m.metalness === 'number') m.metalness = Math.min(metalnessMax, m.metalness);
        m.envMapIntensity = 0.95;
        m.needsUpdate = true;
        return m;
      });
      obj.material = Array.isArray(obj.material) ? fixed : fixed[0];
    });
  }

  _synthesizeMixamoIdleClip(cloned, walkClip) {
    if (!walkClip) return null;
    const boneByName = new Map();
    cloned.traverse((o) => {
      if (o.isBone && o.name) boneByName.set(o.name, o);
    });
    if (boneByName.size === 0) return null;

    const armQuatMap = new Map();
    for (const tr of walkClip.tracks) {
      if (!tr.name.endsWith('.quaternion')) continue;
      const bName = tr.name.slice(0, -'.quaternion'.length);
      if (/Arm|Shoulder|Hand/i.test(bName) && tr.values.length >= 4) {
        const vals = tr.values;
        const count = vals.length / 4;
        const qAvg = new THREE.Quaternion(vals[0], vals[1], vals[2], vals[3]);
        const qTmp = new THREE.Quaternion();
        for (let k = 1; k < count; k++) {
          qTmp.set(vals[k * 4], vals[k * 4 + 1], vals[k * 4 + 2], vals[k * 4 + 3]);
          if (qAvg.dot(qTmp) < 0) qTmp.set(-qTmp.x, -qTmp.y, -qTmp.z, -qTmp.w);
          qAvg.x += qTmp.x; qAvg.y += qTmp.y; qAvg.z += qTmp.z; qAvg.w += qTmp.w;
        }
        qAvg.normalize();
        armQuatMap.set(bName, qAvg);
      }
    }

    const times = [0, 1.4, 2.8];
    const tracks = [];
    const qBase = new THREE.Quaternion();
    const qMid = new THREE.Quaternion();
    const qDelta = new THREE.Quaternion();
    const eul = new THREE.Euler();

    for (const [bName, bone] of boneByName.entries()) {
      if (armQuatMap.has(bName)) qBase.copy(armQuatMap.get(bName));
      else qBase.copy(bone.quaternion);

      eul.set(0, 0, 0);
      if (/Spine1|Spine2/i.test(bName)) eul.set(-0.028, 0.012, 0);
      else if (/Head/i.test(bName)) eul.set(0.02, 0.055, 0.015);
      else if (/LeftArm$/i.test(bName)) eul.set(0.025, 0, -0.02);
      else if (/RightArm$/i.test(bName)) eul.set(0.025, 0, 0.02);

      qDelta.setFromEuler(eul);
      qMid.copy(qBase).multiply(qDelta).normalize();

      tracks.push(
        new THREE.QuaternionKeyframeTrack(
          `${bName}.quaternion`,
          times,
          [
            qBase.x, qBase.y, qBase.z, qBase.w,
            qMid.x, qMid.y, qMid.z, qMid.w,
            qBase.x, qBase.y, qBase.z, qBase.w,
          ]
        )
      );

      if (/Hips$/i.test(bName)) {
        const p = bone.position;
        tracks.push(
          new THREE.VectorKeyframeTrack(
            `${bName}.position`,
            times,
            [p.x, p.y, p.z, p.x, p.y + 0.012, p.z, p.x, p.y, p.z]
          )
        );
      }
    }

    return tracks.length > 0 ? new THREE.AnimationClip('SynthesizedIdle', 2.8, tracks) : null;
  }

  async loadStaticAsset(url, { targetHeight = null, targetWidth = null, tintHex = null, emissiveBoost = 1.2 } = {}) {
    const entry = await this._fetchGLB(url);
    const cloned = entry.scene.clone(true);
    this._polishMaterials(cloned, { tintHex, roughnessMin: 0.45, metalnessMax: 0.45, emissiveBoost });

    const wrapper = new THREE.Group();
    wrapper.add(cloned);

    const rawBox = this._computeSafeBounds(cloned);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    let scale = 1.0;
    if (targetWidth) {
      scale = targetWidth / Math.max(rawSize.x, rawSize.z, 0.001);
    } else if (targetHeight) {
      scale = targetHeight / Math.max(rawSize.y, 0.001);
    }
    cloned.scale.multiplyScalar(scale);

    const sBox = this._computeSafeBounds(cloned);
    const sCenter = new THREE.Vector3();
    const sSize = new THREE.Vector3();
    sBox.getCenter(sCenter);
    sBox.getSize(sSize);

    cloned.position.x -= sCenter.x;
    cloned.position.z -= sCenter.z;
    cloned.position.y -= sBox.min.y;

    return { root: wrapper, size: sSize };
  }

  async loadCharacterOrAnimal(def) {
    const entry = await this._fetchGLB(def.modelUrl);
    const cloned = SkeletonUtils.clone(entry.scene);
    this._polishMaterials(cloned, { tintHex: def.tintHex || null, roughnessMin: 0.42, metalnessMax: 0.34 });

    const secondaryBones = { tail: [], ears: [] };
    cloned.traverse((obj) => {
      if (!obj.isBone) return;
      const m = obj.name.match(/^Bone_0(\d{2})$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n >= 5 && n <= 17) secondaryBones.tail.push({ bone: obj, baseRot: obj.rotation.clone(), idx: n - 5 });
        else if (n >= 45 && n <= 73) secondaryBones.ears.push({ bone: obj, baseRot: obj.rotation.clone(), idx: n - 45 });
      }
    });

    const wrapper = new THREE.Group();
    const pivot = new THREE.Group();
    pivot.add(cloned);
    wrapper.add(pivot);

    const rawBox = this._computeSafeBounds(cloned);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);
    const targetH = def.targetHeight || 1.82;
    const scale = targetH / Math.max(rawSize.y, 0.05);
    cloned.scale.multiplyScalar(scale);

    const sBox = this._computeSafeBounds(cloned);
    const sCenter = new THREE.Vector3();
    const sSize = new THREE.Vector3();
    sBox.getCenter(sCenter);
    sBox.getSize(sSize);

    cloned.position.x -= sCenter.x;
    cloned.position.z -= sCenter.z;
    cloned.position.y -= sBox.min.y;

    const baseYaw = def.rotationOffsetY || 0;
    if (baseYaw) pivot.rotation.y = baseYaw;

    const shadowSpan = Math.max(0.85, Math.min(2.4, Math.max(sSize.x, sSize.z) * 1.15));
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(shadowSpan, shadowSpan),
      new THREE.MeshBasicMaterial({ map: getShadowTex(), transparent: true, opacity: 0.72, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    wrapper.add(shadow);

    let mixer = null;
    const actions = {};
    const clips = entry.clips || [];

    if (clips.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      const findClip = (re) => clips.find((c) => re.test(c.name));

      const walkClip = findClip(/(^|_)(f?walk|walking|1hop)(_|$|\d)/i) || findClip(/walk/i);
      const runClip = findClip(/(running|f?run|canter|gallop|sprint)/i);
      const idleClip = findClip(/(idle1|idlealertbreathe|idle_01|idle$)/i) || findClip(/idle/i);
      const relaxClip = findClip(/(sit|liedown|chigouliang|xiuwen|sniffle|lookaround|yaoweiba|sajiao|shuijiao|beifumo|petting|squat)/i);

      if (walkClip) actions.walk = mixer.clipAction(walkClip);
      if (runClip) actions.run = mixer.clipAction(runClip);
      if (idleClip) actions.idle = mixer.clipAction(idleClip);
      if (relaxClip) actions.relax = mixer.clipAction(relaxClip);

      if (!actions.idle && !actions.relax && walkClip) {
        const synthIdle = this._synthesizeMixamoIdleClip(cloned, walkClip);
        if (synthIdle) actions.idle = mixer.clipAction(synthIdle);
      }

      const startAct = actions.idle || actions.relax || actions.walk || mixer.clipAction(clips[0]);
      startAct.play();
    }

    const hasRealIdle = Boolean(actions.idle || actions.relax);
    let currentAction = actions.idle || actions.relax || actions.walk || null;
    let walkPhase = Math.random() * Math.PI * 2;
    let wasGrounded = true;
    let landSquash = 0;

    const fadeTo = (targetAct, duration = 0.22) => {
      if (!targetAct || targetAct === currentAction) return;
      targetAct.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      if (currentAction) currentAction.crossFadeTo(targetAct, duration, false);
      currentAction = targetAct;
    };

    const updateAnimation = (dt, elapsed, opts = {}) => {
      const {
        speed = 0,
        sprinting = false,
        grounded = true,
        gliding = false,
        talking = false,
        happy = false,
        relaxed = false,
        emote = null,
        turnRate = 0,
      } = opts;

      if (grounded && !wasGrounded) landSquash = 1.0;
      wasGrounded = grounded;
      if (landSquash > 0.001) landSquash = Math.max(0, landSquash - dt * 5.5);

      const k = 1 - Math.exp(-dt * 12);

      if (mixer) {
        let desired = actions.idle || actions.walk;
        if (speed > 0.25 && grounded) {
          desired = (sprinting && actions.run) ? actions.run : (actions.walk || actions.run);
        } else if ((relaxed || happy) && actions.relax) {
          desired = actions.relax;
        } else if (actions.idle) {
          desired = actions.idle;
        } else {
          desired = actions.walk;
        }
        fadeTo(desired, 0.22);

        if (gliding) mixer.timeScale = 0.35;
        else if (!grounded) mixer.timeScale = 0.55;
        else if (speed > 0.25) {
          mixer.timeScale = sprinting
            ? THREE.MathUtils.clamp(speed / 5.5, 0.85, 1.55)
            : THREE.MathUtils.clamp(speed / 2.6, 0.7, 1.48);
        } else if (hasRealIdle) {
          mixer.timeScale = happy || talking ? 1.15 : 0.95;
        } else {
          mixer.timeScale = talking ? 0.28 : 0.06;
        }
        mixer.update(dt);

        const emoteHop = (emote === 'cheer' || happy) && speed < 0.3 ? Math.abs(Math.sin(elapsed * 9.5)) * (emote === 'cheer' ? 0.24 : 0.04) : 0;
        const talkBob = talking ? Math.sin(elapsed * 5.2) * 0.025 : 0;
        const targetPitch = gliding ? 0.22 : emote === 'pet' ? 0.28 : 0;
        const targetRoll = THREE.MathUtils.clamp(-turnRate * 0.14, -0.2, 0.2);

        pivot.position.y = THREE.MathUtils.lerp(pivot.position.y, emoteHop + talkBob, k);
        pivot.rotation.x = THREE.MathUtils.lerp(pivot.rotation.x, targetPitch, k);
        pivot.rotation.z = THREE.MathUtils.lerp(pivot.rotation.z, targetRoll, k);
      } else {
        const stride = grounded && speed > 0.25 ? Math.min(1, speed / 5.5) : 0;
        walkPhase += dt * (sprinting ? 12.6 : 8.8) * (stride > 0.04 ? 1 : 0);

        const bounce = stride > 0.04 ? Math.abs(Math.sin(walkPhase)) * (sprinting ? 0.11 : 0.068) * stride : Math.sin(elapsed * 2.4) * 0.018;
        const emoteHop = (emote === 'cheer' || happy) ? Math.abs(Math.sin(elapsed * 10.5)) * 0.22 : 0;
        const sway = stride > 0.04 ? Math.sin(walkPhase) * (sprinting ? 0.075 : 0.05) * stride : 0;
        const bank = THREE.MathUtils.clamp(-turnRate * 0.18, -0.26, 0.26);
        const lean = gliding ? 0.24 : !grounded ? -0.08 : emote === 'pet' ? 0.32 : stride * (sprinting ? 0.15 : 0.065);
        const snuffle = relaxed ? Math.sin(elapsed * 6.5) * 0.08 + 0.14 : 0;

        pivot.position.y = THREE.MathUtils.lerp(pivot.position.y, bounce + emoteHop, k);
        pivot.rotation.x = THREE.MathUtils.lerp(pivot.rotation.x, lean + snuffle, k);
        pivot.rotation.z = THREE.MathUtils.lerp(pivot.rotation.z, sway + bank, k);

        const twist = stride > 0.04 ? Math.sin(walkPhase) * 0.08 * stride : emote === 'wave' ? Math.sin(elapsed * 9) * 0.16 : 0;
        pivot.rotation.y = THREE.MathUtils.lerp(pivot.rotation.y, baseYaw + twist, k);
      }

      const squashY = 1 - Math.sin(landSquash * Math.PI) * 0.11 + (!grounded && !gliding ? 0.05 : 0);
      const squashXZ = 1 / Math.sqrt(Math.max(0.75, squashY));
      pivot.scale.set(
        THREE.MathUtils.lerp(pivot.scale.x, squashXZ, k),
        THREE.MathUtils.lerp(pivot.scale.y, squashY, k),
        THREE.MathUtils.lerp(pivot.scale.z, squashXZ, k)
      );

      if (secondaryBones.tail.length > 0) {
        const amp = 0.065 + Math.min(0.15, speed * 0.028) + (talking || happy ? 0.07 : 0);
        const freq = 3.4 + speed * 0.85;
        for (const item of secondaryBones.tail) {
          item.bone.rotation.y = item.baseRot.y + Math.sin(elapsed * freq - item.idx * 0.34) * amp;
          item.bone.rotation.x = item.baseRot.x + Math.cos(elapsed * freq * 0.72 - item.idx * 0.28) * amp * 0.4;
        }
      }
      if (secondaryBones.ears.length > 0) {
        const earAmp = 0.04 + (talking || happy ? 0.06 : 0);
        for (const item of secondaryBones.ears) {
          item.bone.rotation.z = item.baseRot.z + Math.sin(elapsed * 4.5 + item.idx * 0.8) * earAmp;
        }
      }
    };

    return {
      root: wrapper,
      pivot,
      size: sSize,
      mixer,
      hasSkeleton: clips.length > 0,
      updateAnimation,
      charDef: def,
    };
  }

  async loadFromFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['glb', 'gltf'].includes(ext)) {
      throw new Error('Please choose a .glb or .gltf 3D character file.');
    }
    const blobUrl = URL.createObjectURL(file);
    try {
      return await this.loadCharacterOrAnimal({
        id: `custom-${Date.now()}`,
        name: file.name.replace(/\.(glb|gltf)$/i, ''),
        modelUrl: blobUrl,
        targetHeight: 1.84,
        rotationOffsetY: 0,
      });
    } finally {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 12000);
    }
  }
}
