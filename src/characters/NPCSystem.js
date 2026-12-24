import * as THREE from 'three';
import { NPCS } from '../config/portfolioData.js';

function createNameplateSprite(icon, name, sub, accentHex = '#ffe47a', visited = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(13, 24, 38, 0.84)';
  ctx.strokeStyle = visited ? '#6ee8b2' : accentHex;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(14, 16, 532, 96, 46);
  ctx.fill();
  ctx.stroke();

  const statusMark = visited ? '✓' : '✦';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff7e0';
  ctx.font = 'bold 36px Georgia, serif';
  ctx.fillText(`${icon} ${name}  ${statusMark}`, 280, 52);

  ctx.fillStyle = visited ? '#7cf0bc' : accentHex;
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText(sub.toUpperCase(), 280, 88);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * ============================================================================
 *  V6 HD LIVING VILLAGER SYSTEM — 6 STRICTLY UNIQUE VILLAGERS (ZERO CLONES!)
 * ============================================================================
 *  - Clean AAA floating RPG Nameplates (zero chunky yellow diamonds or neon rings!)
 *  - Guided by CollisionWorld look-ahead steering AI — zero building clipping!
 */
export class NPCSystem {
  constructor(scene, world, collision, assets) {
    this.scene = scene;
    this.world = world;
    this.collision = collision;
    this.assets = assets;
    this.npcs = [];
    this.activeDialogueNpc = null;
  }

  async init(onStepProgress = null) {
    for (let i = 0; i < NPCS.length; i++) {
      const data = NPCS[i];
      try {
        const avatar = await this.assets.loadCharacterOrAnimal(data.modelConfig);

        const start = data.stationary ? { x: data.position.x, z: data.position.z } : this.collision.resolveCircle(data.position.x, data.position.z, 0.6, true);
        const y = this.world.getWalkableHeight(start.x, start.z);
        avatar.root.position.set(start.x, y, start.z);
        avatar.root.rotation.y = data.facingY || 0;

        // Clean AAA RPG Floating Nameplate (zero floating primitive polyhedra!)
        const shortRole = data.role.split(' ').slice(0, 2).join(' ');
        const badgeTex = createNameplateSprite(data.icon, data.name, shortRole, data.accentColor || '#ffe47a', false);
        const badgeMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthTest: false });
        const badge = new THREE.Sprite(badgeMat);
        badge.scale.set(2.35, 0.54, 1);
        const badgeBaseY = (data.modelConfig.targetHeight || 1.75) + 0.52;
        badge.position.y = badgeBaseY;
        avatar.root.add(badge);

        this.scene.add(avatar.root);

        this.npcs.push({
          id: data.id,
          data,
          shortRole,
          avatar,
          group: avatar.root,
          badge,
          badgeMat,
          badgeBaseY,
          radius: 0.58,
          patrol: data.patrol || [data.position],
          patrolIdx: 0,
          pauseTimer: 2.2 + Math.random() * 3.2,
          stuckTimer: 0,
          lastX: start.x,
          lastZ: start.z,
          velX: 0,
          velZ: 0,
          friendship: data.friendship || 2,
          friendshipXp: 45,
          visited: false,
        });
      } catch (err) {
        console.error(`[NPCSystem] Failed to spawn ${data.name} (${data.modelConfig.modelUrl}):`, err);
      }

      if (onStepProgress) onStepProgress((i + 1) / NPCS.length, data.name);
    }
  }

  getAgentDescriptors() {
    return this.npcs.map((n) => ({
      ref: n,
      x: n.group.position.x,
      z: n.group.position.z,
      r: n.radius,
    }));
  }

  getNearestNPC(playerPos, maxDist = 4.6) {
    let closest = null;
    let bestD = maxDist;
    for (const npc of this.npcs) {
      const d = playerPos.distanceTo(npc.group.position);
      if (d < bestD) { bestD = d; closest = npc; }
    }
    return closest;
  }

  markVisited(npcId) {
    const npc = this.npcs.find((n) => n.data.id === npcId);
    if (!npc) return false;
    const first = !npc.visited;
    if (first) {
      npc.visited = true;
      const newTex = createNameplateSprite(npc.data.icon, npc.data.name, npc.shortRole, npc.data.accentColor, true);
      if (npc.badgeMat.map) npc.badgeMat.map.dispose();
      npc.badgeMat.map = newTex;
      npc.badgeMat.needsUpdate = true;
    }
    return first;
  }

  addFriendship(npcId, amount = 45) {
    const npc = this.npcs.find((n) => n.data.id === npcId);
    if (!npc) return null;
    npc.friendshipXp += amount;
    if (npc.friendshipXp >= 100) {
      npc.friendshipXp -= 100;
      npc.friendship = Math.min(5, npc.friendship + 1);
    }
    return npc;
  }

  setTalkingNPC(npcObj) {
    this.activeDialogueNpc = npcObj;
  }

  update(dt, elapsed, playerPos, allDynamicAgents = [], animalsList = []) {
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      const pos = npc.group.position;
      const distToPlayer = pos.distanceTo(playerPos);
      const isTalking = npc === this.activeDialogueNpc;
      let moveSpeed = 0;

      if (npc.badge) {
        npc.badge.visible = !isTalking && distToPlayer < 30;
        npc.badge.material.opacity = THREE.MathUtils.clamp(1.15 - distToPlayer / 28, 0.2, 0.94);
        npc.badge.position.y = npc.badgeBaseY + Math.sin(elapsed * 2.2 + i) * 0.04;
      }

      if (isTalking || distToPlayer < 4.6) {
        npc.velX = THREE.MathUtils.lerp(npc.velX, 0, 1 - Math.exp(-dt * 10));
        npc.velZ = THREE.MathUtils.lerp(npc.velZ, 0, 1 - Math.exp(-dt * 10));
        const desiredYaw = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
        let diff = desiredYaw - npc.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        npc.group.rotation.y += diff * (1 - Math.exp(-dt * 7.0));
      } else if (!npc.data.stationary && npc.patrol.length > 1) {
        if (npc.pauseTimer > 0) {
          npc.pauseTimer -= dt;
          npc.velX = THREE.MathUtils.lerp(npc.velX, 0, 1 - Math.exp(-dt * 8));
          npc.velZ = THREE.MathUtils.lerp(npc.velZ, 0, 1 - Math.exp(-dt * 8));

          let lookTarget = null;
          let bestA = 9.0;
          for (const a of animalsList) {
            const da = pos.distanceTo(a.group.position);
            if (da < bestA) { bestA = da; lookTarget = a.group.position; }
          }
          if (lookTarget) {
            const yaw = Math.atan2(lookTarget.x - pos.x, lookTarget.z - pos.z);
            let diff = yaw - npc.group.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            npc.group.rotation.y += diff * (1 - Math.exp(-dt * 2.5));
          }
        } else {
          const wp = npc.patrol[npc.patrolIdx];
          const dx = wp.x - pos.x;
          const dz = wp.z - pos.z;
          const dist = Math.hypot(dx, dz);

          if (dist > 0.7) {
            const steer = this.collision.computeSteering(
              pos.x, pos.z,
              dx / dist, dz / dist,
              npc.radius,
              3.4,
              allDynamicAgents,
              npc,
              true
            );
            const targetSpeed = 1.85;
            npc.velX = THREE.MathUtils.lerp(npc.velX, steer.x * targetSpeed, 1 - Math.exp(-dt * 6.5));
            npc.velZ = THREE.MathUtils.lerp(npc.velZ, steer.z * targetSpeed, 1 - Math.exp(-dt * 6.5));

            const resolved = this.collision.resolveCircle(pos.x + npc.velX * dt, pos.z + npc.velZ * dt, npc.radius, true);
            pos.x = resolved.x;
            pos.z = resolved.z;
            pos.y = this.world.getWalkableHeight(pos.x, pos.z);

            moveSpeed = Math.hypot(npc.velX, npc.velZ);
            if (moveSpeed > 0.15) {
              const desiredYaw = Math.atan2(npc.velX, npc.velZ);
              let diff = desiredYaw - npc.group.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              npc.group.rotation.y += diff * (1 - Math.exp(-dt * 6.5));
            }

            const moved = Math.hypot(pos.x - npc.lastX, pos.z - npc.lastZ);
            if (moved < 0.015) npc.stuckTimer += dt;
            else npc.stuckTimer = 0;
            npc.lastX = pos.x;
            npc.lastZ = pos.z;

            if (npc.stuckTimer > 2.4) {
              npc.stuckTimer = 0;
              npc.patrolIdx = (npc.patrolIdx + 1) % npc.patrol.length;
              npc.pauseTimer = 1.5;
            }
          } else {
            npc.patrolIdx = (npc.patrolIdx + 1) % npc.patrol.length;
            npc.pauseTimer = 3.2 + Math.random() * 4.2;
          }
        }
      }

      npc.avatar.updateAnimation(dt, elapsed + i * 1.1, {
        speed: moveSpeed,
        grounded: true,
        talking: isTalking,
        happy: distToPlayer < 4.5,
      });
    }
  }
}
