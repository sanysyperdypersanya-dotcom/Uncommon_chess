import * as THREE from 'three';

export function createSquareTexture(
  baseHex: string,
  isLight: boolean,
  maxAnisotropy: number,
  pattern: 'grain' | 'marble' | 'circuit' | 'linen' = 'grain',
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const baseColor = new THREE.Color(baseHex);
  const darker = baseColor.clone().multiplyScalar(0.84).getStyle();
  const lighter = baseColor.clone().lerp(new THREE.Color(0xffffff), isLight ? 0.16 : 0.12).getStyle();

  if (pattern === 'circuit') {
    ctx.globalAlpha = isLight ? 0.2 : 0.32;
    ctx.strokeStyle = isLight ? '#0ea5e9' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, size - 20, size - 20);
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const offset = 36 + i * 48;
      ctx.beginPath();
      ctx.moveTo(10, offset);
      ctx.lineTo(offset, offset);
      ctx.lineTo(offset + 28, offset + 28);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(offset + 28, offset + 28, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isLight ? '#0284c7' : '#38bdf8';
      ctx.fill();
    }
  } else if (pattern === 'marble') {
    ctx.globalAlpha = 0.24;
    for (let i = 0; i < 18; i++) {
      ctx.strokeStyle = i % 3 === 0 ? lighter : darker;
      ctx.lineWidth = 1 + (i % 3) * 0.8;
      ctx.beginPath();
      let x = (i * 41) % size;
      let y = 0;
      ctx.moveTo(x, y);
      for (let s = 1; s <= 6; s++) {
        x += Math.sin(i * 1.7 + s) * 26;
        y = (s / 6) * size;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (pattern === 'linen') {
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 1;
    for (let i = 0; i < size; i += 8) {
      ctx.strokeStyle = i % 16 === 0 ? lighter : darker;
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  } else {
    ctx.globalAlpha = 0.22;
    for (let i = 0; i < 28; i++) {
      ctx.strokeStyle = i % 2 === 0 ? darker : lighter;
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      const y = (i / 28) * size;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        size * 0.33,
        y + Math.sin(i * 1.3) * 8,
        size * 0.66,
        y - Math.cos(i * 0.9) * 8,
        size,
        y + Math.sin(i * 0.5) * 4,
      );
      ctx.stroke();
    }
  }

  // Subtle bevel inner edge
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = lighter;
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createFrameTexture(
  frameHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = frameHex;
  ctx.fillRect(0, 0, size, size);

  const baseColor = new THREE.Color(frameHex);
  const streak = baseColor.clone().multiplyScalar(0.75).getStyle();
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < 64; i++) {
    ctx.strokeStyle = streak;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const y = (i / 64) * size;
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + Math.sin(i) * 5);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createCoordinateLabelTexture(
  text: string,
  colorHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = colorHex;
  ctx.font = '700 68px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, size / 2, size / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createParticleGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.75)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
