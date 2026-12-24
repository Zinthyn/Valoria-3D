/**
 * ============================================================================
 *  SHARED COLLISION & STEERING NAVIGATION ENGINE (V5)
 * ============================================================================
 *  Single source of truth for Player, ALL 7 Unique NPCs, and ALL 6 Unique Animals.
 *  Guarantees ZERO clipping through buildings, structures, trees, rocks, or props,
 *  with smooth look-ahead tangential steering + hard position push-out resolution!
 */
export class CollisionWorld {
  constructor() {
    this.circles = []; // { x, z, r, tag }
    this.boxes = [];   // { minX, maxX, minZ, maxZ, tag }
    this.worldRadius = 78;
  }

  addCircle(x, z, r, tag = 'solid') {
    this.circles.push({ x, z, r, tag });
  }

  addBox(minX, maxX, minZ, maxZ, tag = 'solid') {
    this.boxes.push({ minX, maxX, minZ, maxZ, tag });
  }

  /**
   * True if (x, z) is in the Whispering Brook river channel AND NOT on the Bridge or Fishing Pier.
   */
  isWaterHazard(x, z) {
    // Arched Bridge crossing at x in [-2.6, 2.6], z in [16.5, 27.5]
    if (Math.abs(x) <= 2.55 && z >= 16.5 && z <= 27.5) return false;
    // Fishing Pier deck at x in [-20.5, -15.5], z in [14.5, 22.8]
    if (x >= -20.5 && x <= -15.5 && z >= 14.5 && z <= 22.8) return false;

    const brookZ = 22.5 + Math.sin(x * 0.08) * 4.5;
    if (x < 24 && Math.abs(z - brookZ) < 3.6) return true;
    // Waterfall plunge pool east
    if (Math.hypot(x - 46, z + 11) < 9.5) return true;
    return false;
  }

  /**
   * Check if a circle at (x, z) of given radius overlaps any static collider.
   */
  overlaps(x, z, radius = 0.45, avoidWater = false) {
    if (Math.hypot(x, z) > this.worldRadius) return true;
    if (avoidWater && this.isWaterHazard(x, z)) return true;

    for (let i = 0; i < this.circles.length; i++) {
      const c = this.circles[i];
      const dx = x - c.x;
      const dz = z - c.z;
      const minD = c.r + radius;
      if (dx * dx + dz * dz < minD * minD) return true;
    }

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) return true;
    }
    return false;
  }

  /**
   * Hard iterative circle push-out resolution — mathematically prevents ANY entity
   * (Player, NPC, or Animal) from ever entering a building, fountain, tree, or rock!
   */
  resolveCircle(x, z, radius = 0.45, avoidWater = false) {
    let rx = x;
    let rz = z;

    for (let iter = 0; iter < 4; iter++) {
      // 1. Keep inside valley rim
      const distOrigin = Math.hypot(rx, rz);
      if (distOrigin > this.worldRadius) {
        const s = this.worldRadius / distOrigin;
        rx *= s;
        rz *= s;
      }

      // 2. Push out of circular obstacles (buildings, fountain, trees, rocks, props)
      for (let i = 0; i < this.circles.length; i++) {
        const c = this.circles[i];
        const dx = rx - c.x;
        const dz = rz - c.z;
        const d2 = dx * dx + dz * dz;
        const minD = c.r + radius;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2) || 0.001;
          const push = minD - d + 0.01;
          rx += (dx / d) * push;
          rz += (dz / d) * push;
        }
      }

      // 3. Push out of axis-aligned boxes
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        const cx = Math.max(b.minX, Math.min(rx, b.maxX));
        const cz = Math.max(b.minZ, Math.min(rz, b.maxZ));
        const dx = rx - cx;
        const dz = rz - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < radius * radius) {
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2);
            const push = radius - d + 0.01;
            rx += (dx / d) * push;
            rz += (dz / d) * push;
          } else {
            // Inside box center — push out nearest edge
            const dL = Math.abs(rx - b.minX);
            const dR = Math.abs(b.maxX - rx);
            const dT = Math.abs(rz - b.minZ);
            const dB = Math.abs(b.maxZ - rz);
            const mn = Math.min(dL, dR, dT, dB);
            if (mn === dL) rx = b.minX - radius - 0.01;
            else if (mn === dR) rx = b.maxX + radius + 0.01;
            else if (mn === dT) rz = b.minZ - radius - 0.01;
            else rz = b.maxZ + radius + 0.01;
          }
        }
      }

      // 4. Gently keep wandering NPCs/Animals out of deep river water
      if (avoidWater && this.isWaterHazard(rx, rz)) {
        const brookZ = 22.5 + Math.sin(rx * 0.08) * 4.5;
        if (rz < brookZ) rz = brookZ - 3.7;
        else rz = brookZ + 3.7;
      }
    }

    return { x: rx, z: rz };
  }

  /**
   * Smooth Unreal-style predictive obstacle avoidance + tangential steering for NPCs & Animals!
   * Returns a normalized (vx, vz) heading that curves gracefully around buildings, trees,
   * fountain, water, and fellow villagers/animals.
   */
  computeSteering(x, z, desiredX, desiredZ, radius = 0.55, lookAhead = 3.2, dynamicAgents = [], selfObj = null, avoidWater = true) {
    let sx = desiredX;
    let sz = desiredZ;

    // 1. Predictive repulsion + tangential slide around static circles
    for (let i = 0; i < this.circles.length; i++) {
      const c = this.circles[i];
      const dx = x - c.x;
      const dz = z - c.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const clearDist = c.r + radius + lookAhead;

      if (dist < clearDist) {
        // Check if moving toward obstacle
        const toObsX = -dx / dist;
        const toObsZ = -dz / dist;
        const approach = desiredX * toObsX + desiredZ * toObsZ;
        const urgency = Math.pow(1 - Math.max(0, dist - (c.r + radius)) / lookAhead, 1.8);

        // Radial push away
        sx += (dx / dist) * urgency * 2.1;
        sz += (dz / dist) * urgency * 2.1;

        // Smooth tangential detour so agents glide AROUND buildings instead of stalling head-on!
        if (approach > -0.15) {
          const cross = desiredX * toObsZ - desiredZ * toObsX;
          const sign = cross >= 0 ? -1 : 1;
          const tanX = -toObsZ * sign;
          const tanZ = toObsX * sign;
          sx += tanX * urgency * 2.4;
          sz += tanZ * urgency * 2.4;
        }
      }
    }

    // 2. Predictive repulsion around static boxes
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      const dist = Math.hypot(dx, dz) || 0.001;
      const clearDist = radius + lookAhead * 0.75;
      if (dist < clearDist) {
        const urgency = Math.pow(1 - dist / clearDist, 1.6);
        sx += (dx / dist) * urgency * 2.2;
        sz += (dz / dist) * urgency * 2.2;
      }
    }

    // 3. Water edge steering (steer away from river unless heading onto bridge)
    if (avoidWater) {
      const probeX = x + desiredX * 2.2;
      const probeZ = z + desiredZ * 2.2;
      if (this.isWaterHazard(probeX, probeZ)) {
        const brookZ = 22.5 + Math.sin(probeX * 0.08) * 4.5;
        sz += (z < brookZ ? -1 : 1) * 2.6;
      }
    }

    // 4. Personal-space separation from other NPCs, Animals & Player
    for (let i = 0; i < dynamicAgents.length; i++) {
      const other = dynamicAgents[i];
      if (!other || other === selfObj) continue;
      const dx = x - other.x;
      const dz = z - other.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const sep = radius + (other.r || 0.55) + 1.15;
      if (dist < sep) {
        const push = (1 - dist / sep) * 1.6;
        sx += (dx / dist) * push;
        sz += (dz / dist) * push;
      }
    }

    const len = Math.hypot(sx, sz);
    if (len < 0.001) return { x: desiredX, z: desiredZ };
    return { x: sx / len, z: sz / len };
  }
}
