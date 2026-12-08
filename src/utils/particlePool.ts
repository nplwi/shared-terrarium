import type { RoomTheme } from '../types/terrarium';
import type { VesselRect } from './canvasArt';

export type ParticleType = 'bubble' | 'mote' | 'sand' | 'ripple' | 'pellet' | 'dew';

export interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  phase: number;
  type: ParticleType;
}

const POOL_SIZE = 80;

export class ParticlePool {
  private readonly pool: PooledParticle[];

  constructor() {
    this.pool = new Array<PooledParticle>(POOL_SIZE);
    for (let i = 0; i < POOL_SIZE; i++) {
      this.pool[i] = {
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 2,
        alpha: 0,
        phase: 0,
        type: 'bubble',
      };
    }
  }

  public spawn(
    type: ParticleType,
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    alpha: number,
    phase = 0
  ): boolean {
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active) {
        p.active = true;
        p.type = type;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.radius = radius;
        p.alpha = alpha;
        p.phase = phase;
        return true;
      }
    }
    return false;
  }

  public seedAmbient(theme: RoomTheme): void {
    for (let i = 0; i < POOL_SIZE; i++) {
      if (this.pool[i].type === 'bubble' || this.pool[i].type === 'mote') {
        this.pool[i].active = false;
      }
    }
    const type: ParticleType = theme === 'aquarium' ? 'bubble' : 'mote';
    for (let i = 0; i < 20; i++) {
      this.spawn(
        type,
        0.12 + Math.random() * 0.76,
        0.18 + Math.random() * 0.65,
        0,
        -(0.015 + Math.random() * 0.025),
        1.4 + Math.random() * 2.4,
        0.4,
        Math.random() * Math.PI * 2
      );
    }
  }

  public spawnSandPuff(normX: number, normY: number): void {
    for (let i = 0; i < 6; i++) {
      const dir = i % 2 === 0 ? -1 : 1;
      this.spawn(
        'sand',
        normX + (Math.random() - 0.5) * 0.03,
        normY,
        dir * (0.02 + Math.random() * 0.04),
        -(0.015 + Math.random() * 0.025),
        1.2 + Math.random() * 1.4,
        0.55,
        0
      );
    }
  }

  public spawnFoodPellets(count = 5): void {
    for (let i = 0; i < count; i++) {
      this.spawn(
        'pellet',
        0.24 + Math.random() * 0.52,
        0.15 + Math.random() * 0.03,
        (Math.random() - 0.5) * 0.008,
        0.022 + Math.random() * 0.012,
        2.6,
        0.95,
        Math.random() * Math.PI * 2
      );
    }
  }

  public spawnMistDroplets(count = 22): void {
    for (let i = 0; i < count; i++) {
      this.spawn(
        'dew',
        0.14 + Math.random() * 0.72,
        0.18 + Math.random() * 0.6,
        0,
        0.001 + Math.random() * 0.0015, // tiny downward slide on glass
        1.8 + Math.random() * 2.6,
        0.72,
        0
      );
    }
  }

  public getNearestActivePellet(x: number, y: number): { index: number; x: number; y: number } | null {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active || p.type !== 'pellet') continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) return null;
    return { index: bestIdx, x: this.pool[bestIdx].x, y: this.pool[bestIdx].y };
  }

  public consumePellet(index: number): void {
    if (index >= 0 && index < POOL_SIZE && this.pool[index].type === 'pellet') {
      this.pool[index].active = false;
    }
  }

  public update(dt: number, t: number): void {
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active) continue;

      if (p.type === 'bubble') {
        p.y += p.vy * dt * 1.6;
        if (p.y < 0.14) {
          p.y = 0.84;
          p.x = 0.14 + Math.random() * 0.72;
        }
      } else if (p.type === 'mote') {
        p.y += p.vy * dt * 0.55;
        p.x += Math.sin(t * 0.8 + p.phase) * 0.008 * dt;
        if (p.y < 0.1) {
          p.y = 0.82;
          p.x = 0.14 + Math.random() * 0.72;
        }
      } else if (p.type === 'sand') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.12 * dt;
        p.alpha -= 0.9 * dt;
        if (p.alpha <= 0.01) p.active = false;
      } else if (p.type === 'ripple') {
        p.radius += 55 * dt;
        p.alpha *= 0.93;
        if (p.alpha <= 0.02) p.active = false;
      } else if (p.type === 'pellet') {
        p.x += p.vx * dt + Math.sin(t * 2 + p.phase) * 0.003 * dt;
        p.y += p.vy * dt;
        if (p.y >= 0.84) {
          p.alpha -= 0.3 * dt;
          if (p.alpha <= 0.02) p.active = false;
        }
      } else if (p.type === 'dew') {
        p.y += p.vy * dt;
        // Evaporates gradually over ~30 seconds
        p.alpha -= (0.72 / 30) * dt;
        p.radius = Math.max(0.4, p.radius - (p.radius / 45) * dt);
        if (p.alpha <= 0.02 || p.y > 0.85) {
          p.active = false;
        }
      }
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    vessel: VesselRect,
    theme: RoomTheme,
    lighting: 'day' | 'dusk' | 'night',
    t: number
  ): void {
    // Batch 1: Ambient bubbles / motes
    ctx.beginPath();
    let hasAmbient = false;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      if (p.type === 'bubble') {
        hasAmbient = true;
        const px = (vessel.x + p.x * vessel.w + Math.sin(t * 2 + p.phase) * 5) | 0;
        const py = (vessel.y + p.y * vessel.h) | 0;
        ctx.moveTo(px + p.radius, py);
        ctx.arc(px, py, p.radius, 0, Math.PI * 2);
      } else if (p.type === 'mote') {
        hasAmbient = true;
        const px = (vessel.x + p.x * vessel.w) | 0;
        const py = (vessel.y + p.y * vessel.h) | 0;
        ctx.moveTo(px + p.radius, py);
        ctx.arc(px, py, p.radius * 0.85, 0, Math.PI * 2);
      }
    }
    if (hasAmbient) {
      if (theme === 'aquarium') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.50)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      } else {
        ctx.fillStyle =
          lighting === 'night' ? 'rgba(255, 224, 130, 0.42)' : 'rgba(255, 248, 225, 0.28)';
        ctx.fill();
      }
    }

    // Batch 2: Sand puffs
    ctx.beginPath();
    let hasSand = false;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active || p.type !== 'sand') continue;
      hasSand = true;
      const px = (vessel.x + p.x * vessel.w) | 0;
      const py = (vessel.y + p.y * vessel.h) | 0;
      ctx.moveTo(px + p.radius, py);
      ctx.arc(px, py, p.radius, 0, Math.PI * 2);
    }
    if (hasSand) {
      ctx.fillStyle =
        theme === 'aquarium' ? 'rgba(221, 208, 184, 0.55)' : 'rgba(102, 78, 63, 0.55)';
      ctx.fill();
    }

    // Batch 3: Fish food pellets
    ctx.beginPath();
    let hasPellets = false;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active || p.type !== 'pellet') continue;
      hasPellets = true;
      const px = (vessel.x + p.x * vessel.w) | 0;
      const py = (vessel.y + p.y * vessel.h) | 0;
      ctx.moveTo(px + p.radius, py);
      ctx.arc(px, py, p.radius, 0, Math.PI * 2);
    }
    if (hasPellets) {
      ctx.fillStyle = '#B86545';
      ctx.fill();
    }

    // Batch 4: Terrarium misting dew droplets
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active || p.type !== 'dew') continue;
      const px = (vessel.x + p.x * vessel.w) | 0;
      const py = (vessel.y + p.y * vessel.h) | 0;
      ctx.beginPath();
      ctx.arc(px, py, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${(p.alpha * 0.45).toFixed(2)})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 255, 255, ${(p.alpha * 0.7).toFixed(2)})`;
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    // Batch 5: Tap-the-glass ripples
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active || p.type !== 'ripple') continue;
      ctx.beginPath();
      ctx.arc(p.x | 0, p.y | 0, p.radius, 0, Math.PI * 2);
      ctx.strokeStyle =
        theme === 'aquarium'
          ? `rgba(255, 255, 255, ${p.alpha.toFixed(2)})`
          : `rgba(184, 101, 69, ${p.alpha.toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
}
