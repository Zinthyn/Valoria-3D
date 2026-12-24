import * as THREE from 'three';

/**
 * V5 Silky Third-Person Adventurer Controller:
 * - Powered by CollisionWorld for zero clipping against all 5 Buildings, 5 Structures, Trees, Rocks & Props!
 * - Camera-relative WASD/Arrows, Shift sprint, Space jump & Double-Space 3D Glider flight (with glide timer for Quest!)
 * - Glowing 3D Held Open Portfolio Book, Flow Lantern, Petting animation & Tool swings
 */
export class PlayerController {
  constructor(scene, world, collision, sound, particles) {
    this.scene = scene;
    this.world = world;
    this.collision = collision;
    this.sound = sound;
    this.particles = particles;

    this.root = new THREE.Group();
    this.root.position.set(0, 0, 9.2);
    this.scene.add(this.root);

    this.avatarMount = new THREE.Group();
    this.root.add(this.avatarMount);

    this.activeAvatar = null;
    this.facingY = Math.PI;
    this.lastFacingY = Math.PI;
    this.radius = 0.48;

    this.velocity = new THREE.Vector3();
    this.isGrounded = true;
    this.isGliding = false;
    this.isSprinting = false;
    this.lastSpaceTime = 0;
    this.stepTimer = 0;
    this.moveSpeedCurrent = 0;

    this.keys = { forward: false, backward: false, left: false, right: false, sprint: false };
    this.controlsLocked = false;

    this.equippedSlot = 0;
    this.holdingBook = false;
    this.toolSwingTimer = 0;
    this.emoteState = null;
    this.gliderTrailTimer = 0;

    this._buildGliderMesh();
    this._buildHeldBookMesh();
    this._buildFlowLanternMesh();
    this._buildToolPropMesh();
  }

  _buildGliderMesh() {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6c4223, roughness: 0.8 });
    const sail = new THREE.MeshStandardMaterial({ color: 0xf4e6c4, roughness: 0.72, side: THREE.DoubleSide });
    const stripe = new THREE.MeshStandardMaterial({ color: 0x4b87b8, roughness: 0.7, side: THREE.DoubleSide });

    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 1.45), wood));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.08, 0.12), wood);
    bar.position.z = -0.15;
    g.add(bar);

    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.25), sail);
      wing.rotation.x = -Math.PI / 2;
      wing.rotation.z = s * 0.14;
      wing.position.set(s * 0.72, 0.04, 0.05);
      wing.castShadow = true;
      g.add(wing);

      const band = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.24), stripe);
      band.rotation.x = -Math.PI / 2;
      band.position.set(s * 0.72, 0.055, 0.12);
      g.add(band);

      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.52, 6), wood);
      grip.position.set(s * 0.4, -0.25, -0.05);
      grip.rotation.z = s * 0.16;
      g.add(grip);
    }
    g.position.set(0, 2.22, 0);
    g.visible = false;
    this.root.add(g);
    this.gliderGroup = g;
  }

  _buildHeldBookMesh() {
    const g = new THREE.Group();
    const leather = new THREE.MeshStandardMaterial({ color: 0x5c2e1c, roughness: 0.72 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xe2b54d, metalness: 0.55, roughness: 0.35 });
    const pageMat = new THREE.MeshStandardMaterial({
      color: 0xfff6df,
      emissive: 0xffd27a,
      emissiveIntensity: 0.65,
      roughness: 0.8,
    });

    for (const s of [-1, 1]) {
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.028, 0.44), leather);
      cover.position.set(s * 0.16, 0, 0);
      cover.rotation.z = -s * 0.26;
      g.add(cover);

      const page = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.034, 0.4), pageMat);
      page.position.set(s * 0.15, 0.025, 0);
      page.rotation.z = -s * 0.24;
      g.add(page);
    }
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.45), gold);
    spine.position.y = -0.03;
    g.add(spine);

    const bookLight = new THREE.PointLight(0xffd780, 2.5, 5.5, 1.5);
    bookLight.position.set(0, 0.35, 0.1);
    g.add(bookLight);

    const rune = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.19, 20),
      new THREE.MeshBasicMaterial({ color: 0x8beeff, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
    );
    rune.rotation.x = -Math.PI / 2;
    rune.position.set(0, 0.24, 0);
    g.add(rune);
    this.bookRune = rune;

    g.position.set(0, 1.15, 0.56);
    g.rotation.x = 0.45;
    g.visible = false;
    this.root.add(g);
    this.heldBookGroup = g;
  }

  _buildFlowLanternMesh() {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.12, 0.32, 6),
      new THREE.MeshStandardMaterial({ color: 0xffe49e, emissive: 0xffaa38, emissiveIntensity: 1.8 })
    );
    g.add(frame);
    g.add(new THREE.PointLight(0xffbb5c, 5.0, 17, 1.4));
    g.position.set(0.55, 1.48, 0.35);
    g.visible = false;
    this.root.add(g);
    this.lanternGroup = g;
  }

  _buildToolPropMesh() {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.035, 0.95, 6),
      new THREE.MeshStandardMaterial({ color: 0x7a4c2a, roughness: 0.8 })
    );
    handle.position.y = 0.45;
    const tip = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.15, 0),
      new THREE.MeshStandardMaterial({ color: 0x73e2ff, emissive: 0x3596d4, emissiveIntensity: 1.1, metalness: 0.45 })
    );
    tip.position.y = 0.92;
    g.add(handle, tip);
    g.position.set(0.45, 1.05, 0.34);
    g.visible = false;
    this.root.add(g);
    this.toolPropGroup = g;
  }

  setAvatar(avatarData) {
    while (this.avatarMount.children.length > 0) {
      this.avatarMount.remove(this.avatarMount.children[0]);
    }
    this.activeAvatar = avatarData;
    this.avatarMount.add(avatarData.root);
    this.avatarMount.position.set(0, 0, 0);
    this.avatarMount.rotation.set(0, 0, 0);

    const h = avatarData.charDef?.targetHeight || 1.85;
    this.gliderGroup.position.y = Math.max(1.45, h + 0.35);
    this.heldBookGroup.position.y = Math.max(0.75, h * 0.62);

    if (this.particles) {
      this.particles.burst(
        new THREE.Vector3(this.root.position.x, this.root.position.y + 1.0, this.root.position.z),
        0x79e8ff, 18, 3.5, 0.9, 1.1, -2.2
      );
    }
  }

  setHoldingBook(active) {
    this.holdingBook = active;
    this.heldBookGroup.visible = active;
    if (active && this.particles) {
      const wp = new THREE.Vector3();
      this.heldBookGroup.getWorldPosition(wp);
      this.particles.burst(wp, 0xffe28a, 12, 2.2, 0.75, 0.75, -0.8);
    }
  }

  setEquippedSlot(slotIdx) {
    this.equippedSlot = slotIdx;
    this.lanternGroup.visible = slotIdx === 7;
    this.heldBookGroup.visible = this.holdingBook || slotIdx === 1;
  }

  triggerJumpOrGlider() {
    if (this.controlsLocked) return;
    const now = performance.now();
    const isDoubleTap = now - this.lastSpaceTime < 360;
    this.lastSpaceTime = now;

    if (this.isGrounded) {
      this.velocity.y = 8.6;
      this.isGrounded = false;
      this.isGliding = false;
      this.gliderGroup.visible = false;
      this.sound.playFootstep('grass', true);
    } else if (this.isGliding) {
      this.isGliding = false;
      this.gliderGroup.visible = false;
    } else if (
      isDoubleTap ||
      this.equippedSlot === 6 ||
      this.root.position.y - this.world.getWalkableHeight(this.root.position.x, this.root.position.z) > 1.1
    ) {
      this.isGliding = true;
      this.velocity.y = Math.max(this.velocity.y, -0.55);
      this.gliderGroup.visible = true;
      this.sound.playGliderOpen();
      if (this.particles) {
        this.particles.burst(
          new THREE.Vector3(this.root.position.x, this.root.position.y + 1.8, this.root.position.z),
          0xbaf5ff, 12, 2.6, 0.65, 0.8, -0.4
        );
      }
    }
  }

  triggerEmote(emoteId) {
    this.emoteState = { id: emoteId, timer: emoteId === 'pet' ? 1.15 : 2.2 };
    if (emoteId === 'heart' && this.particles) {
      this.particles.burst(
        new THREE.Vector3(this.root.position.x, this.root.position.y + 1.7, this.root.position.z),
        0xff6b9d, 14, 2.5, 1.0, 0.9, 0.8
      );
      this.sound.playGiftChime();
    } else if (emoteId !== 'pet') {
      this.sound.playClick();
    }
  }

  useEquippedTool() {
    if (this.controlsLocked) return null;
    const toolMap = { 2: 'fish', 3: 'bug', 4: 'mine', 5: 'chop' };
    const actionType = toolMap[this.equippedSlot];
    if (!actionType) return null;

    this.toolSwingTimer = 0.42;
    this.toolPropGroup.visible = true;

    let bestNode = null;
    let bestDist = Infinity;
    for (const node of this.world.interactNodes) {
      if (node.type !== actionType) continue;
      const d = this.root.position.distanceTo(node.position);
      if (d <= node.radius && d < bestDist) {
        bestDist = d;
        bestNode = node;
      }
    }

    if (actionType === 'fish') {
      if (bestNode) return { hit: true, startFishing: true, node: bestNode };
      this.sound.playClick();
      return { hit: false, message: 'Walk onto Whispering Brook Fishing Pier (South-West) to cast!' };
    }

    this.sound.playToolAction(actionType);
    if (bestNode) {
      const burstColor = actionType === 'mine' ? 0xffd75e : actionType === 'chop' ? 0xe3a857 : 0xe096ff;
      if (this.particles) this.particles.burst(bestNode.position, burstColor, 18, 4.0, 0.9, 1.0, -3.5);
      const rewardName =
        actionType === 'mine' ? '+1 Valoria Gold Ore & +20 Gold' :
        actionType === 'chop' ? '+2 Heartwood Timber & +12 Gold' :
        'Caught a Valoria Dusk Butterfly! (+20 Gold)';
      const goldGain = actionType === 'bug' ? 20 : actionType === 'mine' ? 20 : 12;
      return { hit: true, actionType, node: bestNode, message: rewardName, goldGain };
    }

    const hint =
      actionType === 'bug' ? 'Walk closer to a fluttering meadow butterfly and Left Click!' :
      actionType === 'mine' ? 'Stand near a shimmering 3D Gold Ore vein and Left Click to mine!' :
      'Stand beside an Ancient or Maple tree to chop Heartwood!';
    return { hit: false, message: hint, goldGain: 0 };
  }

  teleportTo(x, z, yaw = Math.PI) {
    const safe = this.collision.resolveCircle(x, z, this.radius, false);
    const y = this.world.getWalkableHeight(safe.x, safe.z);
    this.root.position.set(safe.x, y, safe.z);
    this.facingY = yaw;
    this.lastFacingY = yaw;
    this.root.rotation.y = yaw;
    this.velocity.set(0, 0, 0);
    this.isGrounded = true;
    this.isGliding = false;
    this.gliderGroup.visible = false;
    if (this.particles) {
      this.particles.burst(new THREE.Vector3(safe.x, y + 1.1, safe.z), 0x8beeff, 22, 4.2, 0.95, 1.1, -1.8);
    }
  }

  faceToward(targetPos) {
    this.facingY = Math.atan2(targetPos.x - this.root.position.x, targetPos.z - this.root.position.z);
  }

  update(dt, elapsed, cameraYaw, snowCover = 0) {
    let moveX = 0;
    let moveZ = 0;

    if (!this.controlsLocked) {
      const fwd = (this.keys.forward ? 1 : 0) - (this.keys.backward ? 1 : 0);
      const strafe = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      if (fwd !== 0 || strafe !== 0) {
        const fx = -Math.sin(cameraYaw);
        const fz = -Math.cos(cameraYaw);
        const rx = Math.cos(cameraYaw);
        const rz = -Math.sin(cameraYaw);
        moveX = fx * fwd + rx * strafe;
        moveZ = fz * fwd + rz * strafe;
        const len = Math.hypot(moveX, moveZ) || 1;
        moveX /= len;
        moveZ /= len;
      }
    }

    const isMoving = Math.hypot(moveX, moveZ) > 0.01;
    const sprinting = isMoving && this.keys.sprint && !this.isGliding;
    this.isSprinting = sprinting;
    const maxSpeed = this.isGliding ? 12.0 : sprinting ? 10.8 : 6.4;

    const accel = this.isGliding ? 4.5 : 14.0;
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, moveX * maxSpeed, 1 - Math.exp(-dt * accel));
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, moveZ * maxSpeed, 1 - Math.exp(-dt * accel));

    // Smooth sliding circle resolution against ALL buildings, structures, trees & rocks
    const resolved = this.collision.resolveCircle(
      this.root.position.x + this.velocity.x * dt,
      this.root.position.z + this.velocity.z * dt,
      this.radius,
      false
    );
    this.root.position.x = resolved.x;
    this.root.position.z = resolved.z;

    if (this.isGliding) {
      this.velocity.y = THREE.MathUtils.lerp(this.velocity.y, -1.55, 1 - Math.exp(-dt * 6));
      this.gliderTrailTimer += dt;
      if (this.gliderTrailTimer > 0.14 && this.particles) {
        this.gliderTrailTimer = 0;
        this.particles.burst(new THREE.Vector3(this.root.position.x, this.root.position.y + 2.1, this.root.position.z), 0xd6f7ff, 1, 0.5, 0.55, 0.6, 0.0);
      }
    } else {
      this.velocity.y -= 22.0 * dt;
    }

    this.root.position.y += this.velocity.y * dt;
    const groundY = this.world.getWalkableHeight(this.root.position.x, this.root.position.z);
    if (this.root.position.y <= groundY) {
      this.root.position.y = groundY;
      this.velocity.y = 0;
      if (!this.isGrounded && this.isGliding) {
        this.isGliding = false;
        this.gliderGroup.visible = false;
      }
      this.isGrounded = true;
    } else if (this.root.position.y > groundY + 0.12) {
      this.isGrounded = false;
    }

    this.lastFacingY = this.facingY;
    if (isMoving) {
      const targetAngle = Math.atan2(moveX, moveZ);
      let diff = targetAngle - this.facingY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingY += diff * (1 - Math.exp(-dt * 12));
    }
    this.root.rotation.y = this.facingY;

    let yawDelta = this.facingY - this.lastFacingY;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    const turnRate = dt > 0.0001 ? yawDelta / dt : 0;

    this.moveSpeedCurrent = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.isGrounded && this.moveSpeedCurrent > 1.0) {
      this.stepTimer += dt * (sprinting ? 1.55 : 1.0);
      if (this.stepTimer >= 0.36) {
        this.stepTimer = 0;
        const surf = this.world.getSurfaceType(this.root.position.x, this.root.position.z, snowCover);
        this.sound.playFootstep(surf, sprinting);
        if (surf !== 'wood' && this.particles) this.particles.spawnFootDust(this.root.position, snowCover);
      }
    }

    let activeEmoteId = null;
    if (this.emoteState) {
      this.emoteState.timer -= dt;
      activeEmoteId = this.emoteState.id;
      if (this.emoteState.timer <= 0) {
        this.emoteState = null;
        this.avatarMount.rotation.set(0, 0, 0);
      }
    }

    if (this.activeAvatar && this.activeAvatar.updateAnimation) {
      this.activeAvatar.updateAnimation(dt, elapsed, {
        speed: this.moveSpeedCurrent,
        sprinting,
        grounded: this.isGrounded,
        gliding: this.isGliding,
        talking: false,
        happy: activeEmoteId === 'heart' || activeEmoteId === 'cheer',
        emote: activeEmoteId,
        turnRate,
      });

      if (activeEmoteId === 'spin') {
        this.avatarMount.rotation.y += dt * 7.5;
      } else {
        this.avatarMount.rotation.y = THREE.MathUtils.lerp(this.avatarMount.rotation.y, 0, 1 - Math.exp(-dt * 10));
      }
    }

    if (this.heldBookGroup.visible) {
      const h = this.activeAvatar?.charDef?.targetHeight || 1.85;
      this.heldBookGroup.position.y = Math.max(0.75, h * 0.62) + Math.sin(elapsed * 2.6) * 0.03;
      if (this.bookRune) this.bookRune.rotation.z = elapsed * 1.4;
    }
    if (this.lanternGroup.visible) {
      this.lanternGroup.position.y = 1.46 + Math.sin(elapsed * 3.1) * 0.04;
    }
    if (this.toolSwingTimer > 0) {
      this.toolSwingTimer -= dt;
      const swing = Math.sin((this.toolSwingTimer / 0.42) * Math.PI);
      this.toolPropGroup.rotation.x = -0.3 + swing * 1.55;
      if (this.toolSwingTimer <= 0) this.toolPropGroup.visible = false;
    }
  }
}
