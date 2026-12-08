import type { ContainerStyle, LightingMode, NoteStyle, RoomTheme } from '../types/terrarium';

export function computeGrowthStep(createdAt: number): number {
  const ageDays = Math.max(0, (Date.now() - createdAt) / (1000 * 60 * 60 * 24));
  const growthFactor = Math.min(1, ageDays / 7);
  return Math.round(growthFactor * 10);
}

export function resolveEffectiveLighting(mode: LightingMode): 'day' | 'dusk' | 'night' {
  if (mode !== 'auto') return mode;
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

export interface VesselRect {
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
}

export function getVesselRect(width: number, height: number): VesselRect {
  const padX = Math.max(14, Math.min(44, width * 0.035));
  const topPad = Math.max(52, height * 0.075);
  const bottomPad = Math.max(66, height * 0.105);
  const w = Math.max(240, width - padX * 2);
  const h = Math.max(240, height - topPad - bottomPad);
  return {
    x: (width - w) / 2,
    y: topPad,
    w,
    h,
    radius: Math.min(20, w * 0.035),
  };
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function getVesselBoundsForStyle(style: ContainerStyle = 'rimless_box') {
  if (style === 'apothecary_jar') {
    return { minX: 0.14, maxX: 0.86, minY: 0.2, floorY: 0.835 };
  }
  if (style === 'suiban_bowl') {
    return { minX: 0.1, maxX: 0.9, minY: 0.22, floorY: 0.805 };
  }
  return { minX: 0.08, maxX: 0.92, minY: 0.16, floorY: 0.835 };
}

export function buildVesselPath(
  ctx: CanvasRenderingContext2D,
  v: VesselRect,
  style: ContainerStyle = 'rimless_box'
) {
  if (style === 'apothecary_jar') {
    const neckW = v.w * 0.44;
    const neckX = v.x + (v.w - neckW) / 2;
    const shoulderY = v.y + v.h * 0.14;
    const bodyTopY = v.y + v.h * 0.22;
    ctx.beginPath();
    ctx.moveTo(neckX, v.y + 18);
    ctx.lineTo(neckX + neckW, v.y + 18);
    ctx.lineTo(neckX + neckW, shoulderY);
    ctx.quadraticCurveTo(v.x + v.w * 0.92, shoulderY + 12, v.x + v.w * 0.92, bodyTopY + 30);
    ctx.lineTo(v.x + v.w * 0.92, v.y + v.h - 28);
    ctx.quadraticCurveTo(v.x + v.w * 0.92, v.y + v.h, v.x + v.w * 0.84, v.y + v.h);
    ctx.lineTo(v.x + v.w * 0.16, v.y + v.h);
    ctx.quadraticCurveTo(v.x + v.w * 0.08, v.y + v.h, v.x + v.w * 0.08, v.y + v.h - 28);
    ctx.lineTo(v.x + v.w * 0.08, bodyTopY + 30);
    ctx.quadraticCurveTo(v.x + v.w * 0.08, shoulderY + 12, neckX, shoulderY);
    ctx.closePath();
    return;
  }

  if (style === 'suiban_bowl') {
    const domeTop = v.y + 10;
    const bowlTopY = v.y + v.h * 0.72;
    ctx.beginPath();
    ctx.moveTo(v.x + v.w * 0.06, bowlTopY);
    ctx.quadraticCurveTo(v.x + v.w * 0.06, domeTop, v.x + v.w * 0.5, domeTop);
    ctx.quadraticCurveTo(v.x + v.w * 0.94, domeTop, v.x + v.w * 0.94, bowlTopY);
    ctx.lineTo(v.x + v.w * 0.88, v.y + v.h - 14);
    ctx.quadraticCurveTo(v.x + v.w * 0.86, v.y + v.h, v.x + v.w * 0.8, v.y + v.h);
    ctx.lineTo(v.x + v.w * 0.2, v.y + v.h);
    ctx.quadraticCurveTo(v.x + v.w * 0.14, v.y + v.h, v.x + v.w * 0.12, v.y + v.h - 14);
    ctx.closePath();
    return;
  }

  roundedRectPath(ctx, v.x, v.y, v.w, v.h, v.radius);
}

export function drawStageBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: RoomTheme,
  lighting: 'day' | 'dusk' | 'night',
  t: number,
  containerStyle: ContainerStyle = 'rimless_box'
): VesselRect {
  const bgColors = {
    day: '#F4EFE6',
    dusk: '#EDE2D2',
    night: '#24201C',
  };
  ctx.fillStyle = bgColors[lighting];
  ctx.fillRect(0, 0, width, height);

  // Subtle botanical journal grid / paper grain ticks
  ctx.fillStyle = lighting === 'night' ? 'rgba(244,239,230,0.03)' : 'rgba(58,50,42,0.035)';
  const step = 32;
  for (let gx = 16; gx < width; gx += step) {
    for (let gy = 16; gy < height; gy += step) {
      ctx.fillRect(gx, gy, 1.2, 1.2);
    }
  }

  const v = getVesselRect(width, height);

  // Wooden base plinth under vessel (Japanese craft stand)
  ctx.save();
  ctx.fillStyle = lighting === 'night' ? '#3A2E25' : '#6D5544';
  ctx.strokeStyle = lighting === 'night' ? 'rgba(244,239,230,0.18)' : 'rgba(58,50,42,0.35)';
  ctx.lineWidth = 1.5;
  const plinthMargin = containerStyle === 'rimless_box' ? 12 : v.w * 0.16;
  ctx.beginPath();
  ctx.roundRect(v.x + plinthMargin, v.y + v.h - 2, v.w - plinthMargin * 2, 12, 4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Clip inside vessel silhouette
  ctx.save();
  buildVesselPath(ctx, v, containerStyle);
  ctx.clip();

  if (theme === 'aquarium') {
    drawAquariumInterior(ctx, v, lighting, t);
  } else {
    drawTerrariumInterior(ctx, v, lighting);
  }

  // Suiban shallow ceramic dish overlay at bottom
  if (containerStyle === 'suiban_bowl') {
    const bowlTopY = v.y + v.h * 0.77;
    ctx.fillStyle = lighting === 'night' ? '#49423B' : '#7C6D5F';
    ctx.fillRect(v.x, bowlTopY + v.h * 0.12, v.w, v.h * 0.14);
    ctx.strokeStyle = lighting === 'night' ? 'rgba(244,239,230,0.2)' : 'rgba(58,50,42,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(v.x, bowlTopY + v.h * 0.12);
    ctx.lineTo(v.x + v.w, bowlTopY + v.h * 0.12);
    ctx.stroke();
  }

  ctx.restore();

  // Tactile ink + glass frame
  ctx.save();
  buildVesselPath(ctx, v, containerStyle);
  ctx.lineWidth = 2;
  ctx.strokeStyle =
    lighting === 'night' ? 'rgba(235, 226, 210, 0.35)' : 'rgba(58, 50, 42, 0.35)';
  ctx.stroke();

  // Apothecary jar cork stopper at top
  if (containerStyle === 'apothecary_jar') {
    const corkW = v.w * 0.36;
    const corkX = v.x + (v.w - corkW) / 2;
    ctx.fillStyle = '#B8845B';
    ctx.strokeStyle = 'rgba(58, 50, 42, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(corkX, v.y + 4, corkW, 20, 4);
    ctx.fill();
    ctx.stroke();
  }

  // Subtle glass reflection highlight
  ctx.beginPath();
  ctx.moveTo(v.x + (containerStyle === 'rimless_box' ? 14 : v.w * 0.13), v.y + v.h * 0.28);
  ctx.lineTo(v.x + (containerStyle === 'rimless_box' ? 14 : v.w * 0.13), v.y + v.h - 36);
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.stroke();
  ctx.restore();

  return v;
}

function drawAquariumInterior(
  ctx: CanvasRenderingContext2D,
  v: VesselRect,
  lighting: 'day' | 'dusk' | 'night',
  t: number
) {
  ctx.fillStyle = lighting === 'night' ? '#202629' : lighting === 'dusk' ? '#F2DDC5' : '#FAF6EE';
  ctx.fillRect(v.x, v.y, v.w, v.h);

  const waterTop = v.y + v.h * 0.12;
  const waterGrad = ctx.createLinearGradient(0, waterTop, 0, v.y + v.h);
  if (lighting === 'day') {
    waterGrad.addColorStop(0, '#D4E6E7');
    waterGrad.addColorStop(0.55, '#9EC3C6');
    waterGrad.addColorStop(1, '#759FA4');
  } else if (lighting === 'dusk') {
    waterGrad.addColorStop(0, '#E8C5A6');
    waterGrad.addColorStop(0.45, '#97AFB2');
    waterGrad.addColorStop(1, '#648085');
  } else {
    waterGrad.addColorStop(0, '#294047');
    waterGrad.addColorStop(0.6, '#1C3036');
    waterGrad.addColorStop(1, '#132126');
  }

  ctx.beginPath();
  ctx.moveTo(v.x, waterTop);
  for (let x = 0; x <= v.w; x += 18) {
    const wave = Math.sin(x * 0.025 + t * 1.4) * 3.2 + Math.cos(x * 0.015 - t) * 1.8;
    ctx.lineTo(v.x + x, waterTop + wave);
  }
  ctx.lineTo(v.x + v.w, v.y + v.h);
  ctx.lineTo(v.x, v.y + v.h);
  ctx.closePath();
  ctx.fillStyle = waterGrad;
  ctx.fill();

  ctx.beginPath();
  for (let x = 0; x <= v.w; x += 18) {
    const wave = Math.sin(x * 0.025 + t * 1.4) * 3.2 + Math.cos(x * 0.015 - t) * 1.8;
    if (x === 0) ctx.moveTo(v.x + x, waterTop + wave);
    else ctx.lineTo(v.x + x, waterTop + wave);
  }
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.stroke();

  // Soft light rays
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const rayX = v.x + v.w * (0.18 + i * 0.22) + Math.sin(t * 0.4 + i) * 12;
    const rayGrad = ctx.createLinearGradient(rayX, waterTop, rayX + 40, v.y + v.h * 0.85);
    const alpha = lighting === 'night' ? 0.06 : lighting === 'dusk' ? 0.14 : 0.17;
    const rayColor =
      lighting === 'dusk' ? `rgba(255, 224, 178, ${alpha})` : `rgba(255, 252, 240, ${alpha})`;
    rayGrad.addColorStop(0, rayColor);
    rayGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(rayX - 18, waterTop);
    ctx.lineTo(rayX + 20, waterTop);
    ctx.lineTo(rayX + 86, v.y + v.h * 0.85);
    ctx.lineTo(rayX + 8, v.y + v.h * 0.85);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  if (lighting === 'night') {
    const lampGrad = ctx.createRadialGradient(
      v.x + v.w * 0.5,
      v.y + 10,
      10,
      v.x + v.w * 0.5,
      v.y + v.h * 0.45,
      v.w * 0.55
    );
    lampGrad.addColorStop(0, 'rgba(255, 214, 150, 0.20)');
    lampGrad.addColorStop(1, 'rgba(255, 214, 150, 0)');
    ctx.fillStyle = lampGrad;
    ctx.fillRect(v.x, v.y, v.w, v.h);
  }

  // Sandy substrate
  const sandY = v.y + v.h * 0.84;
  ctx.beginPath();
  ctx.moveTo(v.x, sandY);
  for (let x = 0; x <= v.w; x += 24) {
    const hill = Math.sin(x * 0.018 + 1.2) * 5 + Math.cos(x * 0.035) * 2.5;
    ctx.lineTo(v.x + x, sandY + hill);
  }
  ctx.lineTo(v.x + v.w, v.y + v.h);
  ctx.lineTo(v.x, v.y + v.h);
  ctx.closePath();
  ctx.fillStyle = lighting === 'night' ? '#574C40' : '#DDD0B8';
  ctx.fill();

  ctx.fillStyle = lighting === 'night' ? 'rgba(36,30,24,0.35)' : 'rgba(58,50,42,0.16)';
  for (let i = 0; i < 48; i++) {
    const px = v.x + ((i * 73) % v.w);
    const py = sandY + 10 + ((i * 37) % Math.max(12, v.y + v.h - sandY - 14));
    ctx.beginPath();
    ctx.arc(px, py, (i % 3) + 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTerrariumInterior(
  ctx: CanvasRenderingContext2D,
  v: VesselRect,
  lighting: 'day' | 'dusk' | 'night'
) {
  const skyGrad = ctx.createLinearGradient(0, v.y, 0, v.y + v.h);
  if (lighting === 'day') {
    skyGrad.addColorStop(0, '#FAF7F0');
    skyGrad.addColorStop(0.7, '#EDF0E4');
    skyGrad.addColorStop(1, '#DAE1CF');
  } else if (lighting === 'dusk') {
    skyGrad.addColorStop(0, '#F4DEC6');
    skyGrad.addColorStop(0.65, '#DECAB7');
    skyGrad.addColorStop(1, '#B5AB9A');
  } else {
    skyGrad.addColorStop(0, '#212622');
    skyGrad.addColorStop(0.7, '#283029');
    skyGrad.addColorStop(1, '#1C221D');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(v.x, v.y, v.w, v.h);

  if (lighting !== 'day') {
    const halo = ctx.createRadialGradient(
      v.x + v.w * 0.5,
      v.y + v.h * 0.2,
      15,
      v.x + v.w * 0.5,
      v.y + v.h * 0.4,
      v.w * 0.55
    );
    halo.addColorStop(
      0,
      lighting === 'night' ? 'rgba(255, 206, 130, 0.18)' : 'rgba(255, 195, 130, 0.22)'
    );
    halo.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(v.x, v.y, v.w, v.h);
  }

  // Drainage pebble layer
  const pebbleY = v.y + v.h * 0.915;
  ctx.fillStyle = lighting === 'night' ? '#36322E' : '#C6BCA9';
  ctx.fillRect(v.x, pebbleY, v.w, v.y + v.h - pebbleY);

  // Pebble texture dots
  ctx.fillStyle = lighting === 'night' ? 'rgba(255,255,255,0.08)' : 'rgba(58,50,42,0.16)';
  for (let px = v.x + 10; px < v.x + v.w - 8; px += 18) {
    ctx.beginPath();
    ctx.ellipse(px, pebbleY + 10 + (px % 5), 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soil layer
  const soilY = v.y + v.h * 0.835;
  ctx.beginPath();
  ctx.moveTo(v.x, soilY);
  for (let x = 0; x <= v.w; x += 28) {
    const hill = Math.sin(x * 0.015 + 0.5) * 3.5;
    ctx.lineTo(v.x + x, soilY + hill);
  }
  ctx.lineTo(v.x + v.w, pebbleY);
  ctx.lineTo(v.x, pebbleY);
  ctx.closePath();
  ctx.fillStyle = lighting === 'night' ? '#3D3128' : '#664E3F';
  ctx.fill();

  // Moss carpet rim
  ctx.beginPath();
  ctx.moveTo(v.x, soilY);
  for (let x = 0; x <= v.w; x += 28) {
    const hill = Math.sin(x * 0.015 + 0.5) * 3.5;
    ctx.lineTo(v.x + x, soilY + hill);
  }
  ctx.lineTo(v.x + v.w, soilY + 10);
  ctx.lineTo(v.x, soilY + 10);
  ctx.closePath();
  ctx.fillStyle = lighting === 'night' ? '#394E3F' : '#4E6856';
  ctx.fill();
}

export function drawPlacedItem(
  ctx: CanvasRenderingContext2D,
  type: string,
  cx: number,
  cy: number,
  flipped: boolean,
  t: number,
  seed: number,
  lighting: 'day' | 'dusk' | 'night',
  isSelected: boolean,
  isHovered: boolean,
  growthFactor = 0
) {
  ctx.save();
  ctx.translate(cx, cy);

  if (isSelected || isHovered) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.setLineDash(isSelected ? [4, 3] : [2, 4]);
    ctx.lineWidth = isSelected ? 1.5 : 1;
    ctx.strokeStyle = isSelected
      ? lighting === 'night'
        ? '#F4EFE6'
        : '#B86545'
      : 'rgba(58, 50, 42, 0.35)';
    ctx.stroke();
    ctx.restore();
  }

  // Subtle contact shadow for non-flyers
  const isAirOrSwim =
    type === 'neon_tetra' ||
    type === 'betta_halfmoon' ||
    type === 'koi_kohaku' ||
    type === 'oranda_goldfish' ||
    type === 'moon_jellyfish' ||
    type === 'fan_guppy' ||
    type === 'firefly' ||
    type === 'paper_butterfly' ||
    type === 'floating_lotus';

  if (!isAirOrSwim) {
    ctx.fillStyle = lighting === 'night' ? 'rgba(0,0,0,0.32)' : 'rgba(58,50,42,0.14)';
    ctx.beginPath();
    ctx.ellipse(0, 16, 22, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (flipped) {
    ctx.scale(-1, 1);
  }

  const ink = lighting === 'night' ? 'rgba(244,239,230,0.32)' : 'rgba(58,50,42,0.55)';

  switch (type) {
    // ==========================================
    // BATU & HARDSCAPE (10)
    // ==========================================
    case 'river_pebble': {
      ctx.fillStyle = '#8F877D';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(-4, 4, 22, 14, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#A8A095';
      ctx.beginPath();
      ctx.ellipse(13, 8, 13, 9, 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(-8, -2, 10, 4, -0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'volcanic_seiryu': {
      ctx.fillStyle = '#5D5A58';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-26, 16);
      ctx.lineTo(-18, -12);
      ctx.lineTo(-4, -24);
      ctx.lineTo(12, -16);
      ctx.lineTo(26, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // White mineral veins
      ctx.strokeStyle = 'rgba(244,239,230,0.38)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-12, -6);
      ctx.lineTo(2, 4);
      ctx.lineTo(14, -4);
      ctx.stroke();
      break;
    }

    case 'flat_slate': {
      const slabs = [
        { x: 0, y: 11, w: 54, h: 10, c: '#746D65' },
        { x: -2, y: 2, w: 44, h: 9, c: '#867E75' },
        { x: 1, y: -6, w: 34, h: 8, c: '#9A9187' },
      ];
      slabs.forEach((s) => {
        ctx.fillStyle = s.c;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h, 4);
        ctx.fill();
        ctx.stroke();
      });
      break;
    }

    case 'moss_boulder': {
      ctx.fillStyle = '#7E766C';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 4, 26, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Thick moss cap (expands slightly with organic growth)
      const g = growthFactor;
      ctx.fillStyle = '#4E6856';
      ctx.beginPath();
      ctx.ellipse(-2, -6 + g * 1.5, 20 + g * 3.5, 9 + g * 2.5, -0.05, Math.PI, 0);
      ctx.quadraticCurveTo(14, 0, -2, -2);
      ctx.quadraticCurveTo(-16, 2, -22 - g * 2, -6);
      ctx.fill();
      ctx.fillStyle = '#6A876F';
      ctx.beginPath();
      ctx.arc(-8, -9, 5 + g * 1.2, 0, Math.PI * 2);
      ctx.arc(4, -10, 4 + g * 1.2, 0, Math.PI * 2);
      ctx.fill();
      if (g > 0.25) {
        ctx.fillStyle = '#EFE5C8';
        ctx.beginPath();
        ctx.arc(-10, -11, 1.3, 0, Math.PI * 2);
        ctx.arc(6, -12, 1.4, 0, Math.PI * 2);
        if (g > 0.65) ctx.arc(-1, -13, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'spider_driftwood': {
      ctx.strokeStyle = '#6A503E';
      ctx.lineCap = 'round';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(-26, 14);
      ctx.quadraticCurveTo(-6, 4, 24, -14);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-4, 4);
      ctx.quadraticCurveTo(-18, -10, -22, -20);
      ctx.moveTo(6, -2);
      ctx.quadraticCurveTo(18, 6, 26, 14);
      ctx.stroke();
      break;
    }

    case 'hollow_log': {
      ctx.fillStyle = '#6D5240';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(-28, -8, 56, 24, 9);
      ctx.fill();
      ctx.stroke();
      // Hollow opening
      ctx.fillStyle = '#3A2B21';
      ctx.beginPath();
      ctx.ellipse(-22, 4, 5, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      // Bark lines
      ctx.strokeStyle = 'rgba(58,43,33,0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(14, 0);
      ctx.moveTo(-6, 8);
      ctx.lineTo(18, 8);
      ctx.stroke();
      break;
    }

    case 'toro_lantern': {
      ctx.fillStyle = '#978E82';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.3;
      ctx.fillRect(-11, 10, 22, 7);
      ctx.strokeRect(-11, 10, 22, 7);
      ctx.fillRect(-4, -2, 8, 12);
      ctx.strokeRect(-4, -2, 8, 12);
      ctx.fillStyle = lighting === 'day' ? '#EADBC0' : '#FFD479';
      ctx.fillRect(-8, -15, 16, 13);
      ctx.strokeRect(-8, -15, 16, 13);
      if (lighting !== 'day') {
        const g = ctx.createRadialGradient(0, -8, 2, 0, -8, 36);
        g.addColorStop(0, 'rgba(255, 210, 120, 0.45)');
        g.addColorStop(1, 'rgba(255, 210, 120, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -8, 36, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#7A7166';
      ctx.beginPath();
      ctx.moveTo(-16, -15);
      ctx.lineTo(0, -27);
      ctx.lineTo(16, -15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'stone_arch': {
      ctx.fillStyle = '#9B9185';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 14, 28, Math.PI, 0, false);
      ctx.lineTo(28, 17);
      ctx.lineTo(14, 17);
      ctx.arc(0, 14, 14, 0, Math.PI, true);
      ctx.lineTo(-28, 17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'quartz_cluster': {
      const shards = [
        { x: -10, y: 14, h: 24, w: 8, rot: -0.25, c: '#E6ECEE' },
        { x: 0, y: 14, h: 32, w: 10, rot: 0.04, c: '#F4F7F8' },
        { x: 11, y: 14, h: 21, w: 8, rot: 0.3, c: '#D8E3E6' },
      ];
      shards.forEach((s) => {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = s.c;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-s.w / 2, 0);
        ctx.lineTo(-s.w / 2, -s.h + 6);
        ctx.lineTo(0, -s.h);
        ctx.lineTo(s.w / 2, -s.h + 6);
        ctx.lineTo(s.w / 2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
      break;
    }

    case 'zen_cairn': {
      const stones = [
        { y: 11, rx: 20, ry: 7, c: '#7A7268' },
        { y: 2, rx: 15, ry: 6, c: '#8B8278' },
        { y: -6, rx: 11, ry: 5, c: '#9C9388' },
        { y: -13, rx: 7, ry: 4, c: '#AEA599' },
      ];
      stones.forEach((st) => {
        ctx.fillStyle = st.c;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(0, st.y, st.rx, st.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      break;
    }

    // ==========================================
    // TANAMAN & FLORA (10)
    // ==========================================
    case 'ficus_bonsai':
    case 'maple_bonsai':
    case 'pine_bonsai': {
      // Ceramic bonsai pot
      ctx.fillStyle = type === 'maple_bonsai' ? '#7E6B5E' : '#58676B';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(-18, 22, 36, 12, 3);
      ctx.fill();
      ctx.stroke();

      // Trunk
      ctx.strokeStyle = '#5E4739';
      ctx.lineCap = 'round';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.quadraticCurveTo(-12, 8, -3, -6);
      ctx.quadraticCurveTo(8, -18, 2, -28);
      ctx.stroke();
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.quadraticCurveTo(-20, -6, -24, -14);
      ctx.moveTo(2, -14);
      ctx.quadraticCurveTo(18, -18, 22, -24);
      ctx.stroke();

      const sway = Math.sin(t * 0.9 + seed) * 1.2;
      const palette =
        type === 'maple_bonsai'
          ? ['#9E3D36', '#B85445', '#C86D51']
          : type === 'pine_bonsai'
            ? ['#354F3D', '#43604B', '#4F6E57']
            : ['#4E6856', '#5D7A65', '#6B8B73'];

      const pads = [
        { x: -24 + sway, y: -16, rx: 17 + growthFactor * 3, ry: 9 + growthFactor * 1.5, c: palette[0] },
        { x: 22 + sway, y: -26, rx: 16 + growthFactor * 3, ry: 9 + growthFactor * 1.5, c: palette[1] },
        { x: 2 + sway, y: -34, rx: 21 + growthFactor * 3.5, ry: 11 + growthFactor * 2, c: palette[2] },
      ];
      pads.forEach((p) => {
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1;
        ctx.stroke();
      });
      if (growthFactor > 0.3) {
        ctx.fillStyle = type === 'maple_bonsai' ? '#E5A188' : '#8FAE94';
        ctx.beginPath();
        ctx.arc(-18, -19, 2.2, 0, Math.PI * 2);
        ctx.arc(16, -28, 2.2, 0, Math.PI * 2);
        if (growthFactor > 0.7) ctx.arc(4, -39, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'vallisneria': {
      const sway = Math.sin(t * 1.4 + seed) * 7;
      [-12, -4, 4, 12].forEach((bx, idx) => {
        const h = 50 + (idx % 2) * 14;
        ctx.beginPath();
        ctx.moveTo(bx, 18);
        ctx.quadraticCurveTo(bx + sway * 0.5, 18 - h * 0.5, bx + sway + (idx - 1.5) * 3, 18 - h);
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.strokeStyle = idx % 2 === 0 ? '#4E6856' : '#65856D';
        ctx.stroke();
      });
      break;
    }

    case 'cushion_moss': {
      const g = growthFactor;
      ctx.fillStyle = '#4E6856';
      ctx.beginPath();
      ctx.ellipse(0, 6, 24 + g * 4, 10 + g * 2.5, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#6A876F';
      ctx.beginPath();
      ctx.ellipse(-6, 5, 13 + g * 2, 7 + g * 1.5, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      if (g > 0.25) {
        ctx.fillStyle = '#EFE5C8';
        ctx.beginPath();
        ctx.arc(-9, -1, 1.3, 0, Math.PI * 2);
        ctx.arc(5, -2, 1.4, 0, Math.PI * 2);
        if (g > 0.65) ctx.arc(12, 1, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'maidenhair_fern': {
      const sway = Math.sin(t * 1.2 + seed) * 2.5;
      [-0.65, -0.25, 0.15, 0.55].forEach((ang, i) => {
        ctx.save();
        ctx.rotate(ang + sway * 0.02);
        ctx.strokeStyle = '#4A3C31';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, 15);
        ctx.quadraticCurveTo(3, -6, 0, -26);
        ctx.stroke();
        for (let y = 5; y >= -20; y -= 6.5) {
          ctx.fillStyle = i % 2 === 0 ? '#55725D' : '#6A8B71';
          ctx.beginPath();
          ctx.ellipse(-4, y, 4, 2.2, -0.35, 0, Math.PI * 2);
          ctx.ellipse(4, y, 4, 2.2, 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });
      break;
    }

    case 'floating_lotus': {
      const bob = Math.sin(t * 1.2 + seed) * 2.2;
      ctx.translate(0, bob);
      ctx.fillStyle = '#648569';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0.25, Math.PI * 2 - 0.25);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E5A188';
      ctx.beginPath();
      ctx.arc(-3, -4, 5.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'anubias_nana': {
      const sway = Math.sin(t * 1.1 + seed) * 2.5;
      [
        { x: -11, y: -4, rot: -0.5 },
        { x: 10, y: -6, rot: 0.45 },
        { x: 0, y: -16, rot: 0.05 },
      ].forEach((lf) => {
        ctx.save();
        ctx.translate(lf.x + sway * 0.4, lf.y);
        ctx.rotate(lf.rot);
        ctx.fillStyle = '#47654E';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
      break;
    }

    case 'mycena_mushrooms': {
      const caps = [
        { x: -9, h: 16, r: 7 },
        { x: 0, h: 22, r: 9 },
        { x: 9, h: 13, r: 5.5 },
      ];
      caps.forEach((m) => {
        ctx.strokeStyle = '#E8DFCF';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(m.x, 14);
        ctx.lineTo(m.x, 14 - m.h);
        ctx.stroke();
        ctx.fillStyle = '#D9B99B';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(m.x, 14 - m.h, m.r, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
      break;
    }

    case 'echeveria': {
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 4);
        ctx.fillStyle = i % 2 === 0 ? '#799985' : '#8FAE99';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(0, -10, 5.5, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#B86545';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    // ==========================================
    // HEWAN & FAUNA (14)
    // ==========================================
    case 'neon_tetra': {
      const wag = Math.sin(t * 7 + seed) * 3;
      ctx.fillStyle = '#D7EAEB';
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#489FB5';
      ctx.fillRect(-7, -2.5, 15, 2.2);
      ctx.fillStyle = '#D96B52';
      ctx.beginPath();
      ctx.ellipse(-5, 1.5, 6.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(217, 107, 82, 0.85)';
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(-20, -5 + wag);
      ctx.lineTo(-20, 5 + wag);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3A322A';
      ctx.beginPath();
      ctx.arc(8, -1, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'betta_halfmoon': {
      const wag = Math.sin(t * 4.5 + seed) * 5;
      ctx.fillStyle = 'rgba(184, 101, 69, 0.82)';
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.quadraticCurveTo(-26, -18 + wag, -30, -3 + wag);
      ctx.quadraticCurveTo(-27, 16 + wag, -9, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#9E3D36';
      ctx.beginPath();
      ctx.ellipse(2, 0, 13, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#3A322A';
      ctx.beginPath();
      ctx.arc(10, -1.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'koi_kohaku': {
      const wag = Math.sin(t * 5 + seed) * 4;
      ctx.fillStyle = '#F6F3EB';
      ctx.beginPath();
      ctx.moveTo(-15, 0);
      ctx.lineTo(-26, -7 + wag);
      ctx.lineTo(-26, 7 + wag);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FAF7F0';
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#C85D43';
      ctx.beginPath();
      ctx.ellipse(5, -2, 6, 4, 0.2, 0, Math.PI * 2);
      ctx.ellipse(-6, 1, 5, 3.2, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3A322A';
      ctx.beginPath();
      ctx.arc(11, -2, 1.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'oranda_goldfish': {
      const wag = Math.sin(t * 5.2 + seed) * 4;
      ctx.fillStyle = 'rgba(227, 146, 86, 0.8)';
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(-23, -8 + wag);
      ctx.lineTo(-23, 8 + wag);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#E08D4F';
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.stroke();
      // Wen cap
      ctx.fillStyle = '#C85A3B';
      ctx.beginPath();
      ctx.arc(9, -5, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3A322A';
      ctx.beginPath();
      ctx.arc(9, -1, 1.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'moon_jellyfish': {
      const pulse = Math.sin(t * 2.5 + seed) * 2;
      ctx.strokeStyle = 'rgba(230, 244, 246, 0.55)';
      ctx.lineWidth = 1.4;
      [-6, -2, 2, 6].forEach((tx) => {
        ctx.beginPath();
        ctx.moveTo(tx, 2);
        ctx.quadraticCurveTo(tx + pulse, 12, tx - pulse, 20);
        ctx.stroke();
      });
      ctx.fillStyle = 'rgba(235, 247, 248, 0.55)';
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 2, 13 - pulse * 0.4, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'fan_guppy': {
      const wag = Math.sin(t * 6.5 + seed) * 4;
      ctx.fillStyle = '#6FA8B5';
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(-22, -9 + wag);
      ctx.lineTo(-22, 9 + wag);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#DFC48C';
      ctx.beginPath();
      ctx.ellipse(1, 0, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3A322A';
      ctx.beginPath();
      ctx.arc(7, -1, 1.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'firefly': {
      const pulse = 0.5 + Math.sin(t * 3.5 + seed) * 0.45;
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 18);
      glow.addColorStop(0, `rgba(255, 226, 122, ${0.88 * pulse})`);
      glow.addColorStop(1, 'rgba(255, 226, 122, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF6C8';
      ctx.beginPath();
      ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'paper_butterfly': {
      const flap = Math.abs(Math.sin(t * 6 + seed));
      ctx.fillStyle = '#FAF6EE';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      // Upper & lower wings
      ctx.beginPath();
      ctx.ellipse(-4, -5, 10 * flap + 3, 7, -0.35, 0, Math.PI * 2);
      ctx.ellipse(-3, 5, 7 * flap + 2, 5, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3A322A';
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.8, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'cherry_shrimp': {
      ctx.fillStyle = '#C94D43';
      ctx.beginPath();
      ctx.ellipse(0, 4, 10, 4, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#C94D43';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(9, 2);
      ctx.quadraticCurveTo(17, -4, 21, -2);
      ctx.stroke();
      break;
    }

    case 'nerite_snail': {
      ctx.fillStyle = '#D6C7B2';
      ctx.beginPath();
      ctx.ellipse(2, 10, 13, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#B88B68';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-2, 3, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'vampire_crab': {
      ctx.fillStyle = '#5F4B75';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 5, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Orange claws
      ctx.fillStyle = '#D47B4A';
      ctx.beginPath();
      ctx.arc(-12, 2, 4, 0, Math.PI * 2);
      ctx.arc(12, 2, 4, 0, Math.PI * 2);
      ctx.fill();
      // Yellow eyes
      ctx.fillStyle = '#F7DC6F';
      ctx.beginPath();
      ctx.arc(-4, -1, 1.6, 0, Math.PI * 2);
      ctx.arc(4, -1, 1.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'dwarf_tree_frog': {
      ctx.fillStyle = '#6A9461';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 6, 11, 7, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F4EFE6';
      ctx.beginPath();
      ctx.arc(7, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3A322A';
      ctx.beginPath();
      ctx.arc(7.5, 0, 1.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'baby_musk_turtle': {
      ctx.fillStyle = '#5A554C';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 7, 13, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7C7466';
      ctx.beginPath();
      ctx.ellipse(14, 6, 5, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'ladybug': {
      ctx.fillStyle = '#B84B3E';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 6, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3A322A';
      ctx.beginPath();
      ctx.arc(4, 4, 2.2, 0, Math.PI * 2);
      ctx.arc(-2, 7, 1.2, 0, Math.PI * 2);
      ctx.arc(-2, 4, 1.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    default: {
      ctx.fillStyle = '#4E6856';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function drawFloatingNoteIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  theme: RoomTheme,
  noteStyle: NoteStyle,
  t: number,
  seed: number,
  lighting: 'day' | 'dusk' | 'night',
  isLocked = false
) {
  ctx.save();
  const bob = Math.sin(t * 1.6 + seed) * (theme === 'aquarium' ? 3.5 : 1);
  const tilt =
    theme === 'terrarium' && noteStyle === 'bottle'
      ? -0.28 + Math.sin(t * 0.6 + seed) * 0.02
      : Math.sin(t * 1.1 + seed) * (theme === 'aquarium' ? 0.1 : 0.025);

  ctx.translate(cx, cy + bob);
  ctx.rotate(tilt);

  // Warm origami lantern glow at night
  if (noteStyle === 'origami' && lighting !== 'day') {
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 32);
    glow.addColorStop(0, 'rgba(255, 214, 130, 0.55)');
    glow.addColorStop(1, 'rgba(255, 214, 130, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
    halo.addColorStop(
      0,
      lighting === 'night' ? 'rgba(255, 224, 160, 0.24)' : 'rgba(184, 101, 69, 0.16)'
    );
    halo.addColorStop(1, 'rgba(184, 101, 69, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  const ink = 'rgba(58, 50, 42, 0.65)';

  if (noteStyle === 'bottle') {
    ctx.fillStyle = 'rgba(244, 239, 230, 0.78)';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(-8, -8, 16, 20, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#EFE2C4';
    ctx.fillRect(-4, -3, 8, 11);

    ctx.fillStyle = '#B86545';
    ctx.fillRect(-4, -13, 8, 5);
    ctx.strokeRect(-4, -13, 8, 5);
  } else if (noteStyle === 'scroll') {
    if (theme === 'aquarium') {
      // Bamboo/glass capsule around scroll in water
      ctx.fillStyle = 'rgba(218, 236, 238, 0.45)';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(-16, -9, 32, 18, 9);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#F3EAD5';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-13, -6, 26, 12, 4);
    ctx.fill();
    ctx.stroke();

    // Crimson ribbon tie
    ctx.fillStyle = '#9E3D36';
    ctx.fillRect(-2, -6.5, 4, 13);
  } else {
    // Origami Paper Boat / Folded Washi Lantern
    ctx.fillStyle = lighting === 'night' ? '#FFE7B3' : '#FAF6EE';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    // Boat hull
    ctx.beginPath();
    ctx.moveTo(-16, 2);
    ctx.lineTo(16, 2);
    ctx.lineTo(10, 10);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Folded sail/lantern peak
    ctx.fillStyle = lighting === 'night' ? '#FFD584' : '#EFE5D2';
    ctx.beginPath();
    ctx.moveTo(-9, 2);
    ctx.lineTo(0, -11);
    ctx.lineTo(9, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Time-capsule crimson wax seal badge when locked
  if (isLocked) {
    ctx.fillStyle = '#9E3D36';
    ctx.strokeStyle = '#F4EFE6';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(10, -10, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tiny keyhole dot
    ctx.fillStyle = '#F4EFE6';
    ctx.beginPath();
    ctx.arc(10, -10.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
