import { getCatalogItem } from '../data/catalog';
import type { ContainerStyle, PlacedItem, RoomTheme } from '../types/terrarium';
import { getVesselBoundsForStyle } from './canvasArt';

export const TERRARIUM_FLOOR_Y = 0.835;

/**
 * Returns true if the item is bound by gravity in the given theme
 * (non-flyers in terrarium mode cannot float in mid-air).
 */
export function isGravityBound(type: string, theme: RoomTheme): boolean {
  if (theme !== 'terrarium') return false;
  const cat = getCatalogItem(type);
  if (!cat) return false;
  return cat.motion !== 'flyer';
}

/**
 * Finds the highest valid supporting surface Y directly beneath (x, currentY).
 * Either the terrarium soil floor or the top surface of a stackable item.
 */
export function findSupportSurfaceY(
  x: number,
  currentY: number,
  excludeId: string | null,
  items: PlacedItem[],
  floorY = TERRARIUM_FLOOR_Y
): number {
  let bestTopY = floorY;

  for (const other of items) {
    if (other.id === excludeId) continue;
    const cat = getCatalogItem(other.type);
    if (!cat || !cat.surface.stackable) continue;

    // Horizontal footprint check
    if (Math.abs(x - other.x) <= cat.surface.halfWidth) {
      const surfaceTop = other.y - cat.surface.topOffset;
      // Only land on surfaces that are at or below the dropped item's center (with small tolerance)
      if (surfaceTop >= currentY - 0.035 && surfaceTop < bestTopY) {
        bestTopY = surfaceTop;
      }
    }
  }

  return bestTopY;
}

/**
 * Computes the settled Y position for an item dropped in Terrarium mode.
 */
export function resolveTerrariumDropY(
  item: Pick<PlacedItem, 'id' | 'type' | 'x' | 'y'>,
  allItems: PlacedItem[],
  theme: RoomTheme,
  containerStyle: ContainerStyle = 'rimless_box'
): number {
  if (!isGravityBound(item.type, theme)) return item.y;
  const cat = getCatalogItem(item.type);
  if (!cat) return item.y;

  const { floorY } = getVesselBoundsForStyle(containerStyle);
  const supportY = findSupportSurfaceY(item.x, item.y, item.id, allItems, floorY);
  const settledY = Math.max(0.18, supportY - cat.surface.bottomOffset);
  return Number(settledY.toFixed(4));
}

export function recomputeStackedItems(
  items: PlacedItem[],
  theme: RoomTheme,
  containerStyle: ContainerStyle = 'rimless_box'
): PlacedItem[] {
  if (theme !== 'terrarium') return [];

  const { floorY } = getVesselBoundsForStyle(containerStyle);
  const working = items.map((it) => ({ ...it }));
  working.sort((a, b) => b.y - a.y);

  const changed: PlacedItem[] = [];

  for (let i = 0; i < working.length; i++) {
    const item = working[i];
    if (!isGravityBound(item.type, theme)) continue;
    const cat = getCatalogItem(item.type);
    if (!cat) continue;

    const supportY = findSupportSurfaceY(item.x, item.y, item.id, working, floorY);
    const nextY = Number(Math.max(0.18, supportY - cat.surface.bottomOffset).toFixed(4));

    if (Math.abs(nextY - item.y) > 0.002) {
      item.y = nextY;
      changed.push({ ...item });
    }
  }

  return changed;
}
