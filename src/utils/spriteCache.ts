import type { NoteStyle, RoomTheme } from '../types/terrarium';
import { drawFloatingNoteIcon, drawPlacedItem } from './canvasArt';

export type SpriteSurface = OffscreenCanvas | HTMLCanvasElement;

export interface CachedSprite {
  surface: SpriteSurface;
  logicalW: number;
  logicalH: number;
  anchorX: number;
  anchorY: number;
  dpr: number;
}

export function getCappedDpr(): number {
  if (typeof window === 'undefined') return 1;
  return Math.min(window.devicePixelRatio || 1, 2);
}

function createSurface(pixelW: number, pixelH: number): SpriteSurface {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(pixelW, pixelH);
  }
  const el = document.createElement('canvas');
  el.width = pixelW;
  el.height = pixelH;
  return el;
}

class SpriteCacheManager {
  private cache = new Map<string, CachedSprite>();

  public getItemSprite(
    type: string,
    variant: 'day' | 'dusk' | 'night',
    growthStep = 0,
    scale = 1
  ): CachedSprite {
    const dpr = getCappedDpr();
    const key = `${type}_${variant}_g${growthStep}_${Math.round(scale * 100)}_dpr${dpr}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const logicalW = Math.round(96 * scale);
    const logicalH = Math.round(96 * scale);
    const pixelW = Math.max(1, Math.round(logicalW * dpr));
    const pixelH = Math.max(1, Math.round(logicalH * dpr));

    const surface = createSurface(pixelW, pixelH);
    const ctx = surface.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;

    const anchorX = logicalW / 2;
    const anchorY = logicalH / 2;

    if (ctx) {
      ctx.save();
      ctx.scale(dpr * scale, dpr * scale);
      // Bake procedural art + contact shadow into bitmap once (t=0, seed=0, no selection ring)
      drawPlacedItem(
        ctx as CanvasRenderingContext2D,
        type,
        logicalW / (2 * scale),
        logicalH / (2 * scale),
        false,
        0,
        0,
        variant,
        false,
        false,
        growthStep / 10
      );
      ctx.restore();
    }

    const entry: CachedSprite = { surface, logicalW, logicalH, anchorX, anchorY, dpr };
    this.cache.set(key, entry);
    return entry;
  }

  public getNoteSprite(
    noteStyle: NoteStyle,
    theme: RoomTheme,
    lighting: 'day' | 'dusk' | 'night',
    isLocked = false,
    scale = 1
  ): CachedSprite {
    const dpr = getCappedDpr();
    const variant = `${theme}-${lighting}-${isLocked ? 'locked' : 'open'}`;
    const key = `note_${noteStyle}_${variant}_${Math.round(scale * 100)}_dpr${dpr}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const logicalW = Math.round(76 * scale);
    const logicalH = Math.round(76 * scale);
    const pixelW = Math.max(1, Math.round(logicalW * dpr));
    const pixelH = Math.max(1, Math.round(logicalH * dpr));

    const surface = createSurface(pixelW, pixelH);
    const ctx = surface.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;

    const anchorX = logicalW / 2;
    const anchorY = logicalH / 2;

    if (ctx) {
      ctx.save();
      ctx.scale(dpr * scale, dpr * scale);
      drawFloatingNoteIcon(
        ctx as CanvasRenderingContext2D,
        logicalW / (2 * scale),
        logicalH / (2 * scale),
        theme,
        noteStyle,
        0,
        0,
        lighting,
        isLocked
      );
      ctx.restore();
    }

    const entry: CachedSprite = { surface, logicalW, logicalH, anchorX, anchorY, dpr };
    this.cache.set(key, entry);
    return entry;
  }

  public clear(): void {
    this.cache.clear();
  }
}

export const spriteCache = new SpriteCacheManager();
