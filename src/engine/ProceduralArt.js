import * as THREE from 'three';

/**
 * Handcrafted Fantasy-RPG Procedural PBR Art Studio (V3 Master Edition)
 * Generates rich painterly diffuse + bump + alpha-cutout textures directly on Canvas2D
 * so terrain, bark, canopies, stonework, feathers, leaded windows, outfits, and stylized faces
 * look richly painted and never flat or plastic!
 */

function shadeHex(hex, amt) {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amt));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amt));
  const b = Math.min(255, Math.max(0, (num & 255) + amt));
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

function seededRand(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Rich painterly ground detail texture multiplied with terrain vertex colors so
 * grass meadows & warm village paths always have organic brushstroke texture!
 */
export function createPainterlyGroundDetailTexture(repeat = 26) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const rand = seededRand(4242);

  ctx.fillStyle = '#e8e6df';
  ctx.fillRect(0, 0, 512, 512);

  // Soft painterly dappled tonal washes
  for (let i = 0; i < 360; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 10 + rand() * 34;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,252,238,0.16)' : 'rgba(128,120,96,0.12)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine organic soil pebbles & blade dabs
  for (let i = 0; i < 900; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(92,84,64,0.16)' : 'rgba(255,252,240,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + rand() * 5, 1.5 + rand() * 3.5, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft Ambient-Occlusion Ground Contact Shadow Decal (grounds every character, chicken & prop!)
 */
export function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(18, 24, 16, 0.52)');
  g.addColorStop(0.55, 'rgba(18, 24, 16, 0.24)');
  g.addColorStop(1, 'rgba(18, 24, 16, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Ancient Gnarled Fantasy Tree Bark (Image 10) — deep twisting bark ridges, mossy hollows & optional glowing cyan runes!
 */
export function createGnarledBarkTexture(baseHex = '#5f4530', glowVeins = false) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const rand = seededRand(9001);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Deep twisted vertical bark furrows
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * 512;
    const isShadow = i % 2 === 0;
    ctx.strokeStyle = isShadow ? 'rgba(28, 18, 11, 0.62)' : 'rgba(156, 124, 92, 0.34)';
    ctx.lineWidth = 3 + (i % 5);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 512; y += 24) {
      ctx.lineTo(x + Math.sin(y * 0.024 + i * 0.6) * 12, y);
    }
    ctx.stroke();
  }

  // Moss patches clinging to ancient bark
  for (let m = 0; m < 32; m++) {
    ctx.fillStyle = 'rgba(62, 122, 66, 0.26)';
    ctx.beginPath();
    ctx.ellipse(rand() * 512, rand() * 512, 12 + rand() * 18, 18 + rand() * 30, rand(), 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing cyan Flow root veins (like Image 10 & Target Render!)
  if (glowVeins) {
    ctx.strokeStyle = 'rgba(84, 232, 255, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.shadowColor = '#3ce6ff';
    ctx.shadowBlur = 10;
    for (let v = 0; v < 5; v++) {
      const vx = 55 + v * 95;
      ctx.beginPath();
      ctx.moveTo(vx, 512);
      for (let y = 512; y >= 160; y -= 32) {
        ctx.lineTo(vx + Math.sin(y * 0.03 + v * 1.4) * 16, y);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Rich Fantasy Canopy Leaf Cluster (Image 10 & Target Render):
 * Hundreds of layered hand-painted painterly leaves transitioning from deep teal-emerald interior
 * to rich sunlit autumn amber-orange & golden crown highlights!
 */
export function createLeafClusterTexture(topHex = '#f5a638', midHex = '#c86828', deepHex = '#23594a') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  const rand = seededRand(2026);

  const layers = [
    { count: 58, rMin: 26, rMax: 48, spread: 158, color: deepHex, yOff: 32 },
    { count: 66, rMin: 20, rMax: 40, spread: 170, color: midHex, yOff: 2 },
    { count: 58, rMin: 15, rMax: 30, spread: 154, color: topHex, yOff: -28 },
  ];

  for (const layer of layers) {
    for (let i = 0; i < layer.count; i++) {
      const a = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * layer.spread;
      const cx = 256 + Math.cos(a) * dist;
      const cy = 256 + Math.sin(a) * dist * 0.88 + layer.yOff;
      const rx = layer.rMin + rand() * (layer.rMax - layer.rMin);
      const ry = rx * (0.48 + rand() * 0.28);
      const rot = a + (rand() - 0.5) * 1.3;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = shadeHex(layer.color, (rand() - 0.5) * 26);
      ctx.beginPath();
      ctx.moveTo(-rx, 0);
      ctx.quadraticCurveTo(0, -ry * 1.45, rx, 0);
      ctx.quadraticCurveTo(0, ry * 1.45, -rx, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 240, 200, 0.2)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.6, 0);
      ctx.lineTo(rx * 0.6, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Vibrant Pink -> Gold -> Turquoise Tropical Bird Wing Texture (Image 9!)
 */
export function createTropicalWingTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Draw 9 overlapping fanned feather plumes radiating from shoulder (left-bottom) to tip (right-top)
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const ang = -0.55 + t * 1.15;
    const len = 185 - Math.abs(t - 0.35) * 65;

    ctx.save();
    ctx.translate(28, 138);
    ctx.rotate(ang);

    const grad = ctx.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0.0, '#e31986'); // Hot magenta shoulder
    grad.addColorStop(0.45, '#ff3ca6');
    grad.addColorStop(0.68, '#ffd43b'); // Golden yellow mid-band
    grad.addColorStop(0.84, '#24d2c7'); // Electric turquoise tips!
    grad.addColorStop(1.0, '#189aa6');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.quadraticCurveTo(len * 0.65, -24, len, 0);
    ctx.quadraticCurveTo(len * 0.65, 24, 0, 10);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(92, 14, 62, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Quill shaft
    ctx.strokeStyle = 'rgba(255, 245, 210, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(len * 0.88, 0);
    ctx.stroke();

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Overlapping Plumage Texture for Plump Hens & Russet Rooster (Image 8!)
 */
export function createPlumageTexture(baseHex = '#faf4e8', tipHex = '#d9b58b') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const rows = 9;
  const cols = 8;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let k = -1; k <= cols; k++) {
      const cx = k * cw + off + cw / 2;
      const cy = r * rh + rh / 2;
      ctx.fillStyle = r < 3 ? tipHex : shadeHex(baseHex, ((r + k) % 3 - 1) * 9);
      ctx.beginPath();
      ctx.arc(cx, cy, cw * 0.52, 0, Math.PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(110, 72, 42, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Leaded Diamond-Pane Warm Cottage Window Texture (matches target render!)
 */
export function createLeadedWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 150);
  g.addColorStop(0, '#fff2bc');
  g.addColorStop(0.65, '#f2b85c');
  g.addColorStop(1, '#a66d32');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#3b2416';
  ctx.lineWidth = 6;
  for (let i = -256; i <= 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Striped Sleeve Texture for Bram the Gnome Bard (Image 6!)
 */
export function createStripedSleeveTexture(colA = '#84b868', colB = '#4f86a8') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? colA : colB;
    ctx.fillRect(0, i * 16, 128, 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Upgraded 512x256 High-Charm Pixar/Fantasy Character Face Texture!
 * Supports big sparkling eyes, distinct nose blush (Elouisa), freckles (Talia/Lyra),
 * goblin brow creases (Orin), goatee/beard (Bram), and natural blinking!
 */
export function createCharacterFaceTexture({
  skin = '#f2c7a4',
  eyeColor = '#28a878',
  hair = '#4a2e1f',
  rosyNose = false,
  goblin = false,
  freckles = false,
  goatee = false,
  blinking = false,
}) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle top-to-bottom facial warmth shading
  const faceGrad = ctx.createLinearGradient(0, 40, 0, 240);
  faceGrad.addColorStop(0, 'rgba(255,250,240,0.08)');
  faceGrad.addColorStop(1, 'rgba(92,48,30,0.12)');
  ctx.fillStyle = faceGrad;
  ctx.fillRect(0, 0, 512, 256);

  const cx = 256;
  const eyeY = 124;
  const eyeOff = goblin ? 37 : 34;

  // Warm rosy cheek blush
  for (const sx of [-1, 1]) {
    const blushCol = goblin ? 'rgba(130, 108, 42, 0.25)' : rosyNose ? 'rgba(235, 92, 105, 0.50)' : 'rgba(238, 120, 122, 0.36)';
    const blush = ctx.createRadialGradient(cx + sx * 50, eyeY + 26, 3, cx + sx * 50, eyeY + 26, 30);
    blush.addColorStop(0, blushCol);
    blush.addColorStop(1, 'rgba(235, 110, 110, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(cx + sx * 50, eyeY + 26, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // Big Expressive Fantasy Eyes
  for (const sx of [-1, 1]) {
    const ex = cx + sx * eyeOff;
    if (blinking) {
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, eyeY + 2, 15, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
      // Soft eye socket shading
      ctx.fillStyle = goblin ? 'rgba(72, 78, 30, 0.35)' : 'rgba(155, 95, 76, 0.18)';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + 1, 20, 15, 0, 0, Math.PI * 2);
      ctx.fill();

      // Crisp Sclera
      ctx.fillStyle = goblin ? '#f7f0cf' : '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 17, 13.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Multi-tone Glowing Stylized Iris
      const irisGrad = ctx.createRadialGradient(ex, eyeY + 2, 2, ex, eyeY, 11);
      irisGrad.addColorStop(0, shadeHex(eyeColor, 48));
      irisGrad.addColorStop(0.7, eyeColor);
      irisGrad.addColorStop(1, shadeHex(eyeColor, -55));
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.arc(ex, eyeY, 10.6, 0, Math.PI * 2);
      ctx.fill();

      // Deep Pupil
      ctx.fillStyle = '#14101a';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 5.4, 0, Math.PI * 2);
      ctx.fill();

      // Bright Pixar Double Catchlights!
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 3.8, eyeY - 3.8, 3.4, 0, Math.PI * 2);
      ctx.arc(ex + 3.6, eyeY + 3.2, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Bold Upper Lash Line
      ctx.strokeStyle = '#201412';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, eyeY + 2, 17, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }

    // Expressive Sculpted Eyebrow
    ctx.strokeStyle = hair;
    ctx.lineWidth = goblin ? 4.5 : 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - 18, eyeY - 20);
    ctx.quadraticCurveTo(ex, eyeY - (goblin ? 24 : 28), ex + 18, eyeY - 19);
    ctx.stroke();
  }

  // Goblin forehead wisdom creases (Orin — Image 5!)
  if (goblin) {
    ctx.strokeStyle = 'rgba(54, 68, 22, 0.45)';
    ctx.lineWidth = 2.5;
    for (const wy of [eyeY - 34, eyeY - 42]) {
      ctx.beginPath();
      ctx.moveTo(cx - 26, wy);
      ctx.quadraticCurveTo(cx, wy - 4, cx + 26, wy);
      ctx.stroke();
    }
  }

  // Cute Nose (extra rosy button nose for Elouisa — Image 3!)
  if (rosyNose) {
    ctx.fillStyle = '#e05a68';
    ctx.beginPath();
    ctx.ellipse(cx, eyeY + 20, 12, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 220, 225, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx - 3, eyeY + 17, 4, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = goblin ? 'rgba(92, 68, 38, 0.45)' : 'rgba(155, 88, 66, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx, eyeY + 22, 7.5, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle cute freckles (Talia & Lyra!)
  if (freckles) {
    ctx.fillStyle = 'rgba(138, 72, 46, 0.38)';
    for (const [fx, fy] of [[-26, 22], [-34, 26], [-20, 27], [26, 22], [34, 26], [20, 27]]) {
      ctx.beginPath();
      ctx.arc(cx + fx, eyeY + fy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Friendly expressive mouth
  ctx.strokeStyle = goblin ? '#3b4a1e' : '#a84b49';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (goblin) {
    ctx.moveTo(cx - 18, eyeY + 40);
    ctx.quadraticCurveTo(cx, eyeY + 44, cx + 18, eyeY + 39);
  } else {
    ctx.arc(cx, eyeY + 34, 18, 0.16 * Math.PI, 0.84 * Math.PI);
  }
  ctx.stroke();

  // Sculpted wispy mint-green goatee (Bram — Image 6!)
  if (goatee) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(cx - 16, eyeY + 48);
    ctx.quadraticCurveTo(cx, eyeY + 84, cx + 16, eyeY + 48);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createOakPlankTexture(baseHex = '#a67448', seamHex = '#59361c', rx = 8, ry = 5) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  const planks = 8;
  const ph = 512 / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    ctx.fillStyle = shadeHex(baseHex, ((i * 37) % 19) - 9);
    ctx.fillRect(0, y + 2, 512, ph - 3);
    ctx.fillStyle = 'rgba(255, 232, 194, 0.14)';
    ctx.fillRect(0, y + 3, 512, 4);
    ctx.strokeStyle = 'rgba(72, 40, 18, 0.18)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 6; g++) {
      ctx.beginPath();
      const gy = y + 9 + (g * (ph - 18)) / 5;
      ctx.moveTo(0, gy);
      for (let x = 0; x <= 512; x += 32) ctx.lineTo(x, gy + Math.sin((x + i * 95) * 0.022 + g) * 2.6);
      ctx.stroke();
    }
    ctx.fillStyle = seamHex;
    ctx.fillRect(0, y, 512, 3);
    const jx = ((i * 211 + 110) % 410) + 45;
    ctx.fillRect(jx, y, 3, ph);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBlueTimberWallTexture(baseHex = '#3e5e87', rx = 4, ry = 1) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  const boards = 10;
  const bw = 512 / boards;
  for (let i = 0; i < boards; i++) {
    const x = i * bw;
    ctx.fillStyle = shadeHex(baseHex, ((i * 29) % 17) - 8);
    ctx.fillRect(x + 2, 0, bw - 3, 512);
    ctx.fillStyle = 'rgba(18, 28, 48, 0.55)';
    ctx.fillRect(x, 0, 2.5, 512);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStuccoTexture(baseHex = '#f3e9d3', rx = 3, ry = 1, stoneMotif = false) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  const rand = seededRand(515);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,252,240,0.16)' : 'rgba(175,152,118,0.10)';
    ctx.beginPath();
    ctx.arc(rand() * 512, rand() * 512, 8 + rand() * 24, 0, Math.PI * 2);
    ctx.fill();
  }
  if (stoneMotif) {
    for (let i = 0; i < 28; i++) {
      const x = (i * 113) % 470 + 18;
      const y = (i * 179) % 460 + 20;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(148,142,162,0.26)' : 'rgba(184,168,146,0.22)';
      ctx.beginPath();
      ctx.roundRect(x, y, 34 + (i % 4) * 12, 24 + (i % 3) * 10, 8);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBrickTexture(rx = 2, ry = 2) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8b496';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8, cols = 4, rh = 32, cw = 64;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 32;
    for (let k = -1; k <= cols; k++) {
      ctx.fillStyle = shadeHex('#b85d3c', ((r * 7 + k * 13) % 25) - 12);
      ctx.beginPath();
      ctx.roundRect(k * cw + off + 3, r * rh + 3, cw - 6, rh - 6, 4);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFlagstoneTexture(baseHex = '#cfc4b2', rx = 4, ry = 4) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7e7162';
  ctx.fillRect(0, 0, 512, 512);
  const rows = 6, cols = 5, rh = 512 / rows, cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.45);
    for (let k = -1; k <= cols; k++) {
      ctx.fillStyle = shadeHex(baseHex, ((r * 19 + k * 23) % 22) - 11);
      ctx.beginPath();
      ctx.roundRect(k * cw + off + 4, r * rh + 4, cw - 8, rh - 8, 12);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createShingleRoofTexture(baseHex = '#466887', shade = '#2d455c', rx = 9, ry = 6) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8, cols = 6, rh = 32, cw = 256 / 6;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let k = -1; k <= cols; k++) {
      ctx.fillStyle = shadeHex(baseHex, ((r * 11 + k * 17) % 21) - 10);
      ctx.beginPath();
      ctx.roundRect(k * cw + off + 2, r * rh + 2, cw - 4, rh - 3, [2, 2, 10, 10]);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPaliaRugTexture(primary = '#2d7a85', border = '#e2b961', accent = '#9e4663') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = border;
  ctx.lineWidth = 16;
  ctx.strokeRect(20, 20, 472, 472);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(44, 44, 424, 424);
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(256, 110); ctx.lineTo(390, 256); ctx.lineTo(256, 402); ctx.lineTo(122, 256); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = border; ctx.lineWidth = 6; ctx.stroke();
  ctx.fillStyle = '#f8ecd0';
  ctx.beginPath(); ctx.arc(256, 256, 32, 0, Math.PI * 2); ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftGlowTexture(inner = '#ffffff', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMoonTexture(lightHex = '#e6f7ff', shadowHex = '#75bee9') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(92, 82, 18, 128, 128, 122);
  grad.addColorStop(0, lightHex);
  grad.addColorStop(0.65, shadowHex);
  grad.addColorStop(1, 'rgba(90,175,235,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(128, 128, 120, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(102, 108, 25, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(154, 152, 14, 0, Math.PI * 2); ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


/* ============================================================================
 *  V6 HD SEAMLESS PBR TERRAIN TEXTURES (ALBEDO + NORMAL MAPS) & FOLIAGE CARDS
 * ========================================================================== */

function _heightCanvasToNormalTexture(heightCanvas, strength = 2.4, repeat = 1) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const octx = outCanvas.getContext('2d');
  const outImg = octx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255.0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hD = sample(x, y - 1);
      const hU = sample(x, y + 1);
      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1.0;
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  octx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 16;
  return tex;
}

/**
 * Generates HD 512px seamless PBR Albedo + Normal textures for:
 *  - Lush Sunlit Kilima Meadow Grass
 *  - Hand-Laid Cobblestone Plaza Paving
 *  - Packed Country Dirt Road
 */
export function createHDTerrainPBRSets() {
  const S = 512;
  const makeTex = (canvas) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    return t;
  };

  // --- 1. LUSH MEADOW GRASS ---
  const gCol = document.createElement('canvas'); gCol.width = S; gCol.height = S;
  const gH = document.createElement('canvas'); gH.width = S; gH.height = S;
  const gc = gCol.getContext('2d');
  const gh = gH.getContext('2d');
  gc.fillStyle = '#4f8c36';
  gc.fillRect(0, 0, S, S);
  gh.fillStyle = '#787878';
  gh.fillRect(0, 0, S, S);

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const r = 16 + Math.random() * 44;
    const tone = Math.random();
    gc.fillStyle = tone > 0.6 ? 'rgba(116, 174, 62, 0.22)' : tone > 0.3 ? 'rgba(54, 108, 38, 0.22)' : 'rgba(92, 138, 48, 0.18)';
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        gc.beginPath(); gc.arc(x + ox, y + oy, r, 0, Math.PI * 2); gc.fill();
      }
    }
  }
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const len = 5 + Math.random() * 11;
    const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.1;
    const bright = Math.random() > 0.45;
    gc.strokeStyle = bright ? 'rgba(138, 196, 74, 0.45)' : 'rgba(38, 82, 28, 0.42)';
    gc.lineWidth = 1.2 + Math.random() * 1.3;
    gh.strokeStyle = bright ? 'rgba(210, 210, 210, 0.45)' : 'rgba(70, 70, 70, 0.4)';
    gh.lineWidth = gc.lineWidth;
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        if (x + ox < -15 || x + ox > S + 15 || y + oy < -15 || y + oy > S + 15) continue;
        gc.beginPath(); gc.moveTo(x + ox, y + oy); gc.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len); gc.stroke();
        gh.beginPath(); gh.moveTo(x + ox, y + oy); gh.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len); gh.stroke();
      }
    }
  }

  // --- 2. HAND-LAID COBBLESTONE PLAZA ---
  const cCol = document.createElement('canvas'); cCol.width = S; cCol.height = S;
  const cH = document.createElement('canvas'); cH.width = S; cH.height = S;
  const cc = cCol.getContext('2d');
  const ch = cH.getContext('2d');
  cc.fillStyle = '#7c715c';
  cc.fillRect(0, 0, S, S);
  ch.fillStyle = '#242424';
  ch.fillRect(0, 0, S, S);

  const rows = 8;
  const cols = 8;
  const cw = S / cols;
  const chh = S / rows;
  const stoneTones = ['#d8ccb4', '#cec0a5', '#c5b79c', '#dcd1bc', '#bfb096', '#d1c4aa'];
  for (let r = 0; r < rows; r++) {
    const rowOff = (r % 2) * (cw * 0.48);
    for (let c = 0; c < cols; c++) {
      const bx = (c * cw + rowOff) % S;
      const by = r * chh;
      const jx = (Math.sin(r * 13.7 + c * 7.3) * 0.5) * 4.0;
      const jy = (Math.cos(r * 5.9 + c * 11.1) * 0.5) * 4.0;
      const sw = cw - 7.5;
      const sh = chh - 7.5;
      const stoneHex = stoneTones[(r * 5 + c * 3) % stoneTones.length];

      for (const ox of [-S, 0, S]) {
        const rx = bx + ox + jx + 3.5;
        const ry = by + jy + 3.5;
        if (rx + sw < 0 || rx > S) continue;

        const hGrad = ch.createRadialGradient(rx + sw * 0.5, ry + sh * 0.5, 4, rx + sw * 0.5, ry + sh * 0.5, sw * 0.68);
        hGrad.addColorStop(0, '#f0f0f0');
        hGrad.addColorStop(0.75, '#c8c8c8');
        hGrad.addColorStop(1, '#444444');
        ch.fillStyle = hGrad;
        ch.beginPath();
        ch.roundRect(rx, ry, sw, sh, 10);
        ch.fill();

        cc.fillStyle = stoneHex;
        cc.beginPath();
        cc.roundRect(rx, ry, sw, sh, 10);
        cc.fill();

        cc.strokeStyle = 'rgba(255, 248, 232, 0.25)';
        cc.lineWidth = 2;
        cc.stroke();
      }
    }
  }
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    cc.fillStyle = Math.random() > 0.5 ? 'rgba(255,250,240,0.12)' : 'rgba(65,55,42,0.12)';
    cc.fillRect(x, y, 2, 2);
  }

  // --- 3. PACKED COUNTRY DIRT ROAD ---
  const dCol = document.createElement('canvas'); dCol.width = S; dCol.height = S;
  const dH = document.createElement('canvas'); dH.width = S; dH.height = S;
  const dc = dCol.getContext('2d');
  const dh = dH.getContext('2d');
  dc.fillStyle = '#bfa074';
  dc.fillRect(0, 0, S, S);
  dh.fillStyle = '#808080';
  dh.fillRect(0, 0, S, S);

  for (let i = 0; i < 360; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const r = 12 + Math.random() * 32;
    dc.fillStyle = Math.random() > 0.5 ? 'rgba(216, 188, 142, 0.22)' : 'rgba(154, 122, 82, 0.20)';
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        dc.beginPath(); dc.arc(x + ox, y + oy, r, 0, Math.PI * 2); dc.fill();
      }
    }
  }
  for (let i = 0; i < 950; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const pr = 1.5 + Math.random() * 4.2;
    dc.fillStyle = Math.random() > 0.45 ? 'rgba(176, 158, 134, 0.55)' : 'rgba(116, 94, 68, 0.45)';
    dh.fillStyle = 'rgba(220, 220, 220, 0.65)';
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        if (x + ox < -6 || x + ox > S + 6 || y + oy < -6 || y + oy > S + 6) continue;
        dc.beginPath(); dc.ellipse(x + ox, y + oy, pr, pr * 0.72, Math.random() * 3, 0, Math.PI * 2); dc.fill();
        dh.beginPath(); dh.ellipse(x + ox, y + oy, pr, pr * 0.72, 0, 0, Math.PI * 2); dh.fill();
      }
    }
  }

  return {
    grassMap: makeTex(gCol),
    grassNormal: _heightCanvasToNormalTexture(gH, 2.2, 1),
    cobbleMap: makeTex(cCol),
    cobbleNormal: _heightCanvasToNormalTexture(cH, 3.6, 1),
    dirtMap: makeTex(dCol),
    dirtNormal: _heightCanvasToNormalTexture(dH, 2.5, 1),
  };
}

/**
 * Hand-Painted Botanical Wildflower & Clover Alpha-Cutout Texture
 */
export function createBotanicalWildflowerTexture(palette = ['#fffdf2', '#ffd859', '#9f7eff']) {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  const stems = [
    { x0: 256, y0: 512, cx: 190, cy: 330, x1: 125, y1: 155, col: palette[0], r: 34 },
    { x0: 256, y0: 512, cx: 235, cy: 290, x1: 215, y1: 105, col: palette[1], r: 38 },
    { x0: 256, y0: 512, cx: 290, cy: 280, x1: 315, y1: 118, col: palette[2], r: 36 },
    { x0: 256, y0: 512, cx: 340, cy: 340, x1: 398, y1: 185, col: palette[0], r: 30 },
    { x0: 256, y0: 512, cx: 265, cy: 360, x1: 268, y1: 215, col: palette[1], r: 28 },
  ];

  for (let i = 0; i < 14; i++) {
    const spread = (i / 13 - 0.5) * 320;
    const h = 140 + (i % 3) * 65;
    ctx.strokeStyle = i % 2 === 0 ? '#3e7f2b' : '#589e38';
    ctx.lineWidth = 10 + (i % 3) * 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(256 + spread * 0.18, 512);
    ctx.quadraticCurveTo(256 + spread * 0.62, 512 - h * 0.55, 256 + spread, 512 - h);
    ctx.stroke();
  }

  for (const st of stems) {
    ctx.strokeStyle = '#478b31';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(st.x0, st.y0);
    ctx.quadraticCurveTo(st.cx, st.cy, st.x1, st.y1);
    ctx.stroke();

    ctx.fillStyle = '#5aa43a';
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate((st.cx + st.x1) * 0.5, (st.cy + st.y1) * 0.52);
      ctx.rotate(s * 0.75);
      ctx.beginPath();
      ctx.ellipse(s * 16, 0, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const petals = 7;
    for (let p = 0; p < petals; p++) {
      const a = (p / petals) * Math.PI * 2;
      ctx.save();
      ctx.translate(st.x1 + Math.cos(a) * st.r * 0.62, st.y1 + Math.sin(a) * st.r * 0.62);
      ctx.rotate(a);
      ctx.fillStyle = st.col;
      ctx.beginPath();
      ctx.ellipse(0, 0, st.r * 0.58, st.r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#f2a929';
    ctx.beginPath();
    ctx.arc(st.x1, st.y1, st.r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff5b8';
    ctx.beginPath();
    ctx.arc(st.x1 - 3, st.y1 - 3, st.r * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Hand-Painted Alpha-Cutout Butterfly Wing Texture
 */
export function createButterflyWingTexture(primary = '#ff9c38', accent = '#ffe47a') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.fillStyle = '#1e1612';
  ctx.beginPath();
  ctx.moveTo(6, 124);
  ctx.bezierCurveTo(60, 24, 210, 14, 242, 74);
  ctx.bezierCurveTo(248, 120, 170, 148, 8, 134);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(16, 122);
  ctx.bezierCurveTo(68, 42, 192, 34, 222, 78);
  ctx.bezierCurveTo(222, 112, 154, 134, 18, 128);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#1e1612';
  ctx.beginPath();
  ctx.moveTo(8, 132);
  ctx.bezierCurveTo(130, 142, 206, 178, 176, 226);
  ctx.bezierCurveTo(136, 252, 42, 222, 6, 146);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(18, 138);
  ctx.bezierCurveTo(118, 150, 180, 178, 158, 214);
  ctx.bezierCurveTo(126, 232, 52, 208, 18, 148);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  for (const [sx, sy, sr] of [[218, 66, 6], [228, 84, 5], [164, 204, 5]]) {
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
