import * as THREE from 'three';
import type { ArenaFloorId } from '../types/stage';

function createHeadlessFallbackTexture(): THREE.CanvasTexture {
  const tex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  tex.needsUpdate = true;
  return tex as unknown as THREE.CanvasTexture;
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export interface ArenaFloorTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createArenaFloorPresetTextures(
  presetId: ArenaFloorId,
  maxAnisotropy: number,
  repeat = 22
): ArenaFloorTextureSet {
  if (typeof document === 'undefined') {
    return {
      map: createHeadlessFallbackTexture(),
      roughnessMap: createHeadlessFallbackTexture(),
      bumpMap: createHeadlessFallbackTexture(),
    };
  }

  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  switch (presetId) {
    case 'arena_marley': {
      ctx.fillStyle = '#0c0f16';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
      ctx.lineWidth = 2;
      const step = 128;
      for (let i = 0; i <= size; i += step) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
      }
      for (let i = 0; i < 800; i++) {
        const px = hash2d(i, 1.3) * size;
        const py = hash2d(i, 7.9) * size;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(px, py, 2, 2);
      }
      for (let i = 0; i < 420; i++) {
        const x = hash2d(i, 11.4) * size;
        const y = hash2d(i, 29.7) * size;
        const r = 10 + (i % 24);
        rctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(130,130,130,0.13)';
        rctx.beginPath(); rctx.arc(x, y, r, 0, Math.PI * 2); rctx.fill();
      }
      rctx.strokeStyle = '#ffffff';
      rctx.lineWidth = 3;
      bctx.strokeStyle = '#303030';
      bctx.lineWidth = 3;
      for (let i = 0; i <= size; i += step) {
        rctx.beginPath(); rctx.moveTo(i, 0); rctx.lineTo(i, size); rctx.stroke();
        rctx.beginPath(); rctx.moveTo(0, i); rctx.lineTo(size, i); rctx.stroke();
        bctx.beginPath(); bctx.moveTo(i, 0); bctx.lineTo(i, size); bctx.stroke();
        bctx.beginPath(); bctx.moveTo(0, i); bctx.lineTo(size, i); bctx.stroke();
      }
      break;
    }

    case 'festival_grass': {
      ctx.fillStyle = '#203b1e';
      ctx.fillRect(0, 0, size, size);
      // Organic soil & lush meadow patches
      for (let i = 0; i < 95; i++) {
        const x = hash2d(i, 2.1) * size;
        const y = hash2d(i, 5.4) * size;
        const r = 18 + (i % 46);
        const isWarm = i % 5 === 0;
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, isWarm ? 'rgba(72, 62, 34, 0.32)' : i % 2 === 0 ? 'rgba(54, 108, 44, 0.36)' : 'rgba(18, 44, 19, 0.34)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      // Dense grass blades & micro-relief
      for (let i = 0; i < 4200; i++) {
        const x = hash2d(i, 3.7) * size;
        const y = hash2d(i, 9.2) * size;
        const dx = (hash2d(i, 14.1) - 0.5) * 6;
        const dy = -3 - hash2d(i, 19.8) * 7;
        const shade = i % 4;
        ctx.strokeStyle =
          shade === 0 ? '#3b6f30' : shade === 1 ? '#295123' : shade === 2 ? '#4d8239' : '#1b3518';
        ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy); ctx.stroke();

        const bLum = shade === 2 ? 210 : shade === 0 ? 165 : 70;
        bctx.strokeStyle = `rgb(${bLum},${bLum},${bLum})`;
        bctx.beginPath(); bctx.moveTo(x, y); bctx.lineTo(x + dx, y + dy); bctx.stroke();
      }
      rctx.fillStyle = '#ededed';
      rctx.fillRect(0, 0, size, size);
      break;
    }

    case 'desert_sand': {
      ctx.fillStyle = '#9c774d';
      ctx.fillRect(0, 0, size, size);
      // Seamless wind-blown playa dune ripples
      const img = ctx.getImageData(0, 0, size, size);
      const bImg = bctx.getImageData(0, 0, size, size);
      const rImg = rctx.getImageData(0, 0, size, size);
      for (let y = 0; y < size; y++) {
        const ny = (y / size) * Math.PI * 2;
        for (let x = 0; x < size; x++) {
          const nx = (x / size) * Math.PI * 2;
          const warp = Math.sin(nx * 2 + Math.cos(ny * 2) * 0.9) * 0.65;
          const ripple = Math.sin(ny * 10 + nx * 2 + warp * 2.4) * 0.5 + 0.5;
          const grain = (hash2d(x * 0.7, y * 0.7) - 0.5) * 20;
          const idx = (y * size + x) * 4;
          const crest = Math.pow(ripple, 1.3);
          img.data[idx] = Math.max(0, Math.min(255, 126 + crest * 58 + grain));
          img.data[idx + 1] = Math.max(0, Math.min(255, 94 + crest * 46 + grain * 0.85));
          img.data[idx + 2] = Math.max(0, Math.min(255, 58 + crest * 32 + grain * 0.65));
          img.data[idx + 3] = 255;

          const bVal = Math.max(0, Math.min(255, 55 + crest * 185 + grain));
          bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bVal;
          bImg.data[idx + 3] = 255;

          const rVal = Math.max(175, Math.min(250, 232 - crest * 26 + grain * 0.5));
          rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rVal;
          rImg.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      bctx.putImageData(bImg, 0, 0);
      rctx.putImageData(rImg, 0, 0);
      break;
    }

    case 'raw_concrete': {
      ctx.fillStyle = '#3a4048';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 180; i++) {
        const x = hash2d(i, 4.1) * size;
        const y = hash2d(i, 8.7) * size;
        const r = 16 + (i % 52);
        const lum = 44 + (i % 34);
        ctx.fillStyle = `rgba(${lum},${lum + 2},${lum + 6},0.22)`;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        const rLum = 160 + (i % 80);
        rctx.fillStyle = `rgba(${rLum},${rLum},${rLum},0.22)`;
        rctx.beginPath(); rctx.arc(x, y, r, 0, Math.PI * 2); rctx.fill();
      }
      // Fine aggregate speckle
      for (let i = 0; i < 3200; i++) {
        const x = hash2d(i, 12.2) * size;
        const y = hash2d(i, 21.8) * size;
        const lum = i % 2 === 0 ? 110 : 32;
        ctx.fillStyle = `rgba(${lum},${lum},${lum + 4},0.26)`;
        ctx.fillRect(x, y, 2, 2);
        bctx.fillStyle = i % 2 === 0 ? 'rgba(200,200,200,0.35)' : 'rgba(60,60,60,0.35)';
        bctx.fillRect(x, y, 2, 2);
      }
      // Expansion slab joints
      ctx.strokeStyle = 'rgba(12, 14, 18, 0.72)';
      ctx.lineWidth = 4;
      bctx.strokeStyle = '#181818';
      bctx.lineWidth = 5;
      for (const p of [0, 256, 512]) {
        ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
        bctx.beginPath(); bctx.moveTo(p, 0); bctx.lineTo(p, size); bctx.stroke();
        bctx.beginPath(); bctx.moveTo(0, p); bctx.lineTo(size, p); bctx.stroke();
      }
      break;
    }

    case 'wet_asphalt': {
      ctx.fillStyle = '#161920';
      ctx.fillRect(0, 0, size, size);
      rctx.fillStyle = '#d8d8d8';
      rctx.fillRect(0, 0, size, size);
      // Tarmac mineral grit
      for (let i = 0; i < 4200; i++) {
        const x = hash2d(i, 6.2) * size;
        const y = hash2d(i, 15.9) * size;
        const lum = i % 3 === 0 ? 64 : i % 3 === 1 ? 36 : 14;
        ctx.fillStyle = `rgba(${lum},${lum + 2},${lum + 5},0.55)`;
        ctx.fillRect(x, y, 2, 2);
        const bLum = i % 2 === 0 ? 190 : 65;
        bctx.fillStyle = `rgba(${bLum},${bLum},${bLum},0.48)`;
        bctx.fillRect(x, y, 2, 2);
      }
      // Glossy rain puddles (very low roughness + slightly darker albedo + smooth bump)
      for (let i = 0; i < 16; i++) {
        const x = hash2d(i, 31.3) * size;
        const y = hash2d(i, 47.1) * size;
        const rx = 28 + (i % 5) * 18;
        const ry = 22 + ((i * 3) % 5) * 15;
        const grad = rctx.createRadialGradient(x, y, 4, x, y, Math.max(rx, ry));
        grad.addColorStop(0, 'rgba(18, 18, 18, 0.96)');
        grad.addColorStop(0.65, 'rgba(34, 34, 34, 0.78)');
        grad.addColorStop(1, 'rgba(216, 216, 216, 0)');
        rctx.fillStyle = grad;
        rctx.beginPath(); rctx.ellipse(x, y, rx, ry, (i * 0.7) % Math.PI, 0, Math.PI * 2); rctx.fill();

        ctx.fillStyle = 'rgba(5, 9, 16, 0.34)';
        ctx.beginPath(); ctx.ellipse(x, y, rx * 0.85, ry * 0.85, (i * 0.7) % Math.PI, 0, Math.PI * 2); ctx.fill();

        bctx.fillStyle = 'rgba(128, 128, 128, 0.85)';
        bctx.beginPath(); bctx.ellipse(x, y, rx * 0.85, ry * 0.85, (i * 0.7) % Math.PI, 0, Math.PI * 2); bctx.fill();
      }
      break;
    }

    case 'water_mirror': {
      // Seamless deep lagoon mirror surface with soft interfering wave caustics
      const img = ctx.createImageData(size, size);
      const bImg = bctx.createImageData(size, size);
      const rImg = rctx.createImageData(size, size);
      for (let y = 0; y < size; y++) {
        const ny = (y / size) * Math.PI * 2;
        for (let x = 0; x < size; x++) {
          const nx = (x / size) * Math.PI * 2;
          const w1 = Math.sin(nx * 4 + ny * 3);
          const w2 = Math.cos(nx * 6 - ny * 5 + w1 * 0.7);
          const w3 = Math.sin(nx * 11 + ny * 9) * 0.35;
          const h = (w1 * 0.45 + w2 * 0.4 + w3 * 0.15) * 0.5 + 0.5;
          const caustic = Math.pow(h, 4.0);
          const idx = (y * size + x) * 4;
          img.data[idx] = Math.min(255, 8 + h * 18 + caustic * 36);
          img.data[idx + 1] = Math.min(255, 32 + h * 46 + caustic * 84);
          img.data[idx + 2] = Math.min(255, 54 + h * 68 + caustic * 102);
          img.data[idx + 3] = 255;

          const bv = Math.max(0, Math.min(255, 80 + h * 110));
          bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
          bImg.data[idx + 3] = 255;

          const rv = Math.max(20, Math.min(90, 42 + (1 - h) * 32));
          rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
          rImg.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      bctx.putImageData(bImg, 0, 0);
      rctx.putImageData(rImg, 0, 0);
      break;
    }

    case 'stadium_turf': {
      // Mowed alternating stripe pitch turf + crisp painted white pitch line
      const stripeW = 128;
      for (let x = 0; x < size; x += stripeW) {
        const even = (x / stripeW) % 2 === 0;
        ctx.fillStyle = even ? '#1c4c24' : '#266130';
        ctx.fillRect(x, 0, stripeW, size);
      }
      for (let i = 0; i < 3400; i++) {
        const x = hash2d(i, 5.1) * size;
        const y = hash2d(i, 13.7) * size;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(95, 165, 82, 0.22)' : 'rgba(14, 38, 18, 0.24)';
        ctx.fillRect(x, y, 2, 4);
        bctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
        bctx.fillRect(x, y, 2, 3);
      }
      // Subtle painted yard/pitch line
      ctx.fillStyle = 'rgba(241, 245, 249, 0.58)';
      ctx.fillRect(0, 252, size, 8);
      rctx.fillStyle = '#e0e0e0';
      rctx.fillRect(0, 0, size, size);
      break;
    }

    case 'wood_planks': {
      ctx.fillStyle = '#4e331c';
      ctx.fillRect(0, 0, size, size);
      const rows = 8;
      const rowH = size / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rowH;
        const offset = (r % 2) * 160 + (r % 3) * 48;
        for (let seg = -1; seg <= 2; seg++) {
          const sx = seg * 256 + (offset % 256);
          const tone = hash2d(r, seg + 5);
          const cr = Math.round(64 + tone * 38);
          const cg = Math.round(41 + tone * 26);
          const cb = Math.round(22 + tone * 14);
          ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
          ctx.fillRect(sx, y, 256, rowH);

          // Wood grain streaks
          for (let g = 0; g < 16; g++) {
            const gy = y + 3 + (g / 16) * (rowH - 6);
            ctx.strokeStyle = g % 2 === 0 ? 'rgba(28,16,8,0.22)' : 'rgba(138,94,52,0.14)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(sx, gy);
            ctx.bezierCurveTo(sx + 80, gy + Math.sin(g + r) * 2.5, sx + 170, gy - Math.cos(g) * 2.5, sx + 256, gy);
            ctx.stroke();

            bctx.strokeStyle = g % 2 === 0 ? 'rgba(95,95,95,0.35)' : 'rgba(165,165,165,0.28)';
            bctx.beginPath(); bctx.moveTo(sx, gy); bctx.lineTo(sx + 256, gy); bctx.stroke();
          }

          // Vertical butt seam
          ctx.strokeStyle = 'rgba(18,10,5,0.85)';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx, y + rowH); ctx.stroke();
          bctx.strokeStyle = '#181818';
          bctx.lineWidth = 4;
          bctx.beginPath(); bctx.moveTo(sx, y); bctx.lineTo(sx, y + rowH); bctx.stroke();
        }
        // Horizontal plank gap
        ctx.strokeStyle = 'rgba(15, 9, 4, 0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke();
        bctx.strokeStyle = '#141414';
        bctx.lineWidth = 4;
        bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(size, y); bctx.stroke();
        rctx.strokeStyle = '#ffffff';
        rctx.lineWidth = 4;
        rctx.beginPath(); rctx.moveTo(0, y); rctx.lineTo(size, y); rctx.stroke();
      }
      break;
    }

    case 'snow_ice': {
      ctx.fillStyle = '#c5d7e8';
      ctx.fillRect(0, 0, size, size);
      rctx.fillStyle = '#d4d4d4';
      rctx.fillRect(0, 0, size, size);
      // Soft wind-drifted snowbanks + glossy blue-white frozen ice sheets
      for (let i = 0; i < 65; i++) {
        const x = hash2d(i, 1.9) * size;
        const y = hash2d(i, 8.3) * size;
        const r = 24 + (i % 54);
        const isIce = i % 4 === 0;
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, isIce ? 'rgba(130, 178, 214, 0.55)' : 'rgba(240, 248, 255, 0.52)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        if (isIce) {
          rctx.fillStyle = 'rgba(35, 35, 35, 0.72)';
          rctx.beginPath(); rctx.arc(x, y, r * 0.7, 0, Math.PI * 2); rctx.fill();
        }
      }
      // Sparkling crystalline snow micro-glints
      for (let i = 0; i < 1600; i++) {
        const x = hash2d(i, 22.1) * size;
        const y = hash2d(i, 33.7) * size;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(148,180,208,0.28)';
        ctx.fillRect(x, y, 2, 2);
        bctx.fillStyle = i % 2 === 0 ? '#c8c8c8' : '#686868';
        bctx.fillRect(x, y, 2, 2);
      }
      break;
    }

    case 'club_marble': {
      ctx.fillStyle = '#101319';
      ctx.fillRect(0, 0, size, size);
      rctx.fillStyle = '#484848';
      rctx.fillRect(0, 0, size, size);
      // Soft dark mineral clouds
      for (let i = 0; i < 48; i++) {
        const x = hash2d(i, 9.5) * size;
        const y = hash2d(i, 27.2) * size;
        const r = 30 + (i % 64);
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(42, 46, 56, 0.35)' : 'rgba(6, 7, 10, 0.45)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      // Subtle warm champagne-gold & silver marble veins
      for (let v = 0; v < 14; v++) {
        const isGold = v % 3 === 0;
        ctx.strokeStyle = isGold ? 'rgba(214, 174, 92, 0.42)' : 'rgba(180, 194, 212, 0.22)';
        ctx.lineWidth = isGold ? 1.8 : 1.1;
        let x = hash2d(v, 4.4) * size;
        let y = 0;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 1; s <= 12; s++) {
          x += (hash2d(v * 13 + s, 2.2) - 0.42) * 58;
          y = (s / 12) * size;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Luxury large-format tile grout seams
      ctx.strokeStyle = 'rgba(214, 174, 92, 0.22)';
      ctx.lineWidth = 2;
      bctx.strokeStyle = '#383838';
      bctx.lineWidth = 3;
      for (const p of [0, 256, 512]) {
        ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
        bctx.beginPath(); bctx.moveTo(p, 0); bctx.lineTo(p, size); bctx.stroke();
        bctx.beginPath(); bctx.moveTo(0, p); bctx.lineTo(size, p); bctx.stroke();
      }
      break;
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeat, repeat);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeat, repeat);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap, bumpMap };
}

export function createArenaFloorTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const set = createArenaFloorPresetTextures('arena_marley', maxAnisotropy, 22);
  set.bumpMap.dispose();
  return { map: set.map, roughnessMap: set.roughnessMap };
}

export function createStageDeckTexture(maxAnisotropy: number): THREE.CanvasTexture {
  if (typeof document === 'undefined') return createHeadlessFallbackTexture();
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#10141c';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  // Phenolic deck grip dots
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  for (let y = 16; y < size; y += 32) {
    for (let x = 16; x < size; x += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPolyureaBumpTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  if (typeof document === 'undefined') return createHeadlessFallbackTexture();
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Pro touring speaker textured polyurea coat (L-Acoustics / d&b stipple)
  for (let i = 0; i < 3600; i++) {
    const rx = Math.abs((Math.sin(i * 19.31 + 0.7) * 43758.5453) % 1);
    const ry = Math.abs((Math.sin(i * 63.17 + 1.3) * 24634.6345) % 1);
    const r = 1 + (i % 3);
    const lum = i % 2 === 0 ? 185 + (i % 45) : 65 + (i % 45);
    ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
    ctx.beginPath();
    ctx.arc(rx * size, ry * size, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createHexGrilleTextures(maxAnisotropy = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  if (typeof document === 'undefined') {
    return {
      map: createHeadlessFallbackTexture(),
      bumpMap: createHeadlessFallbackTexture(),
    };
  }
  const size = 256;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const mctx = mapCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  // Metallic powder-coated steel grille frame color
  mctx.fillStyle = '#313742';
  mctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#e5e5e5';
  bctx.fillRect(0, 0, size, size);

  // Perforated honeycomb hex holes revealing dark acoustic foam behind
  const hexR = 6.2;
  const dx = hexR * 2.15;
  const dy = hexR * 1.88;
  let row = 0;
  for (let y = -dy; y < size + dy; y += dy) {
    const xOff = (row % 2) * (dx * 0.5);
    for (let x = -dx; x < size + dx; x += dx) {
      const cx = x + xOff;
      const cy = y;
      // Draw hex hole on both albedo and bump maps
      for (const [ctx, fill] of [
        [mctx, '#090b0f'],
        [bctx, '#181818'],
      ] as const) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
          const px = cx + Math.cos(a) * hexR;
          const py = cy + Math.sin(a) * hexR;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    row++;
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createGlowSpriteTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') return createHeadlessFallbackTexture();
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    2,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.75)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.2)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDjFasciaTexture(maxAnisotropy: number): THREE.CanvasTexture {
  if (typeof document === 'undefined') return createHeadlessFallbackTexture();
  const w = 512;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#05070a';
  ctx.fillRect(0, 0, w, h);

  // Geometric stage LED pixel bars
  const cols = 32;
  const rows = 12;
  const cw = w / cols;
  const ch = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const distCenter = Math.abs(c - cols / 2 + 0.5) / (cols / 2);
      const distRow = Math.abs(r - rows / 2 + 0.5) / (rows / 2);
      const intensity = Math.max(0.08, 1 - (distCenter * 0.7 + distRow * 0.5));
      ctx.fillStyle = `rgba(255, 255, 255, ${(intensity * 0.85).toFixed(2)})`;
      ctx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSmokeCloudTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') return createHeadlessFallbackTexture();
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Layer soft turbulent off-center puffs for organic volumetric stage smoke
  const puffs = [
    { x: 0.5, y: 0.5, r: 0.44, a: 0.34 },
    { x: 0.38, y: 0.44, r: 0.31, a: 0.28 },
    { x: 0.62, y: 0.46, r: 0.29, a: 0.26 },
    { x: 0.46, y: 0.62, r: 0.32, a: 0.26 },
    { x: 0.58, y: 0.36, r: 0.26, a: 0.22 },
    { x: 0.34, y: 0.58, r: 0.24, a: 0.2 },
    { x: 0.65, y: 0.6, r: 0.25, a: 0.2 },
    { x: 0.5, y: 0.48, r: 0.22, a: 0.25 },
  ];

  for (const p of puffs) {
    const cx = p.x * size;
    const cy = p.y * size;
    const rad = p.r * size;
    const grad = ctx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
    grad.addColorStop(0, `rgba(255, 255, 255, ${p.a})`);
    grad.addColorStop(0.45, `rgba(240, 246, 255, ${(p.a * 0.62).toFixed(3)})`);
    grad.addColorStop(0.8, `rgba(220, 232, 248, ${(p.a * 0.18).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(200, 220, 245, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
