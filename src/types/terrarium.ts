export type RoomTheme = 'aquarium' | 'terrarium';

export type LightingMode = 'auto' | 'day' | 'dusk' | 'night';

export type ContainerStyle = 'rimless_box' | 'apothecary_jar' | 'suiban_bowl';

export type ItemCategory = 'stone_wood' | 'plant' | 'creature';

export type MotionKind = 'static' | 'swimmer' | 'flyer' | 'ground';

export type NoteStyle = 'bottle' | 'scroll' | 'origami';

export interface SurfaceBox {
  halfWidth: number;
  topOffset: number;
  bottomOffset: number;
  stackable: boolean;
}

export interface CatalogItem {
  type: string;
  code: string;
  name: string;
  latinOrSubtitle: string;
  category: ItemCategory;
  themes: RoomTheme[];
  defaultY: number;
  canFlip: boolean;
  motion: MotionKind;
  surface: SurfaceBox;
}

export interface PlacedItem {
  id: string;
  type: string;
  category: ItemCategory;
  x: number;
  y: number;
  flipped: boolean;
  petName?: string;
  ownerId: string;
  ownerName: string;
  createdAt: number;
}

export interface FloatingNote {
  id: string;
  text: string;
  noteStyle?: NoteStyle;
  unlockAt?: number;
  authorId: string;
  authorName: string;
  x: number;
  y: number;
  createdAt: number;
}

export interface PresenceUser {
  id: string;
  name: string;
  lastSeen: number;
  cursorX?: number;
  cursorY?: number;
  cursorUpdatedAt?: number;
}

export interface GlassTapEvent {
  id: string;
  x: number;
  y: number;
  senderId: string;
  createdAt: number;
}

export interface FieldLogEntry {
  id: string;
  text: string;
  createdAt: number;
}

export interface RoomMeta {
  containerStyle?: ContainerStyle;
  pinHash?: string;
}

export interface RoomData {
  id: string;
  theme: RoomTheme;
  lighting: LightingMode;
  createdAt: number;
  meta?: RoomMeta;
  items?: Record<string, PlacedItem>;
  notes?: Record<string, FloatingNote>;
  presence?: Record<string, PresenceUser>;
  taps?: Record<string, GlassTapEvent>;
  logs?: Record<string, FieldLogEntry>;
}
