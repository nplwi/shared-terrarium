import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { FlipHorizontal2, Lock, Tag, Trash2, Unlock } from 'lucide-react';
import type {
  ContainerStyle,
  FloatingNote,
  GlassTapEvent,
  LightingMode,
  PlacedItem,
  PresenceUser,
  RoomTheme,
} from '../types/terrarium';
import {
  buildVesselPath,
  computeGrowthStep,
  drawStageBackground,
  getVesselBoundsForStyle,
  getVesselRect,
  resolveEffectiveLighting,
} from '../utils/canvasArt';
import { getCatalogItem } from '../data/catalog';
import { ambientSound } from '../utils/ambientSound';
import { resolveTerrariumDropY } from '../utils/physics';
import { getCappedDpr, spriteCache } from '../utils/spriteCache';
import { ParticlePool } from '../utils/particlePool';
import { exportPostcardSnapshot } from '../utils/snapshotExport';

export interface CanvasStageHandle {
  captureSnapshot: (options: { roomId: string; authors?: string[] }) => Promise<void>;
  triggerFeedFish: () => void;
  triggerMistGlass: () => void;
}

interface CanvasStageProps {
  theme: RoomTheme;
  containerStyle: ContainerStyle;
  lighting: LightingMode;
  items: PlacedItem[];
  notes: FloatingNote[];
  remoteUsers: PresenceUser[];
  taps: GlassTapEvent[];
  currentUserId: string;
  isArrangementLocked: boolean;
  isReadOnly: boolean;
  onToggleArrangementLock: () => void;
  onUpdateItem: (item: PlacedItem) => void;
  onDeleteItem: (itemId: string) => void;
  onRenamePet: (item: PlacedItem, petName: string) => void;
  onSelectNote: (note: FloatingNote) => void;
  onCursorMove: (x: number, y: number) => void;
  onGlassDoubleTap: (x: number, y: number) => void;
}

interface CreatureSim {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingLeft: boolean;
  curiousUntil: number;
  targetX: number;
  targetY: number;
}

interface SettleAnim {
  visualY: number;
  vy: number;
  spawnedDust: boolean;
}

interface LerpedCursor {
  x: number;
  y: number;
  name: string;
  updatedAt: number;
}

const SWAY_PLANTS = new Set([
  'vallisneria',
  'anubias_nana',
  'maidenhair_fern',
  'ficus_bonsai',
  'maple_bonsai',
  'pine_bonsai',
]);

function hashSeed(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h % 1000) / 100;
}

export const CanvasStage = forwardRef<CanvasStageHandle, CanvasStageProps>(
  function CanvasStage(
    {
      theme,
      containerStyle,
      lighting,
      items,
      notes,
      remoteUsers,
      taps,
      currentUserId,
      isArrangementLocked,
      isReadOnly,
      onToggleArrangementLock,
      onUpdateItem,
      onDeleteItem,
      onRenamePet,
      onSelectNote,
      onCursorMove,
      onGlassDoubleTap,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const staticLayerRef = useRef<HTMLCanvasElement>(null);
    const dynamicLayerRef = useRef<HTMLCanvasElement>(null);
    const particleLayerRef = useRef<HTMLCanvasElement>(null);

    const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
    const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
    const [activeDragId, setActiveDragId] = useState<string | null>(null);
    const [namingItemId, setNamingItemId] = useState<string | null>(null);
    const [petNameDraft, setPetNameDraft] = useState('');
    const [flashActive, setFlashActive] = useState(false);
    const [stageSize, setStageSize] = useState({ width: 800, height: 600 });

    const propsRef = useRef({
      theme,
      containerStyle,
      lighting,
      items,
      notes,
      remoteUsers,
      selectedItemId,
      hoveredItemId,
      activeDragId,
    });
    propsRef.current = {
      theme,
      containerStyle,
      lighting,
      items,
      notes,
      remoteUsers,
      selectedItemId,
      hoveredItemId,
      activeDragId,
    };

    const isStaticDirtyRef = useRef(true);
    const particlePoolRef = useRef<ParticlePool>(new ParticlePool());
    const creaturesRef = useRef<Map<string, CreatureSim>>(new Map());
    const settleRef = useRef<Map<string, SettleAnim>>(new Map());
    const lerpedCursorsRef = useRef<Map<string, LerpedCursor>>(new Map());
    const seenTapIdsRef = useRef<Set<string>>(new Set());
    const lastCursorEmitRef = useRef<number>(0);

    // Rare ambient visitor (~8% chance on room load based on local hour)
    const rareVisitorRef = useRef<{
      kind: 'none' | 'morning_rainbow' | 'afternoon_dragonfly' | 'night_shooting_stars';
      startAt: number;
      nextStarAt: number;
      starActiveUntil: number;
      starX: number;
      starY: number;
    }>({
      kind: 'none',
      startAt: performance.now(),
      nextStarAt: performance.now() + 8000,
      starActiveUntil: 0,
      starX: 0.2,
      starY: 0.12,
    });

    useEffect(() => {
      if (Math.random() > 0.08) return;
      const hour = new Date().getHours();
      if (theme === 'aquarium' && hour >= 6 && hour < 10) {
        rareVisitorRef.current.kind = 'morning_rainbow';
      } else if (theme === 'terrarium' && hour >= 15 && hour < 18) {
        rareVisitorRef.current.kind = 'afternoon_dragonfly';
        rareVisitorRef.current.startAt = performance.now();
      } else if (hour >= 19 || hour < 4) {
        rareVisitorRef.current.kind = 'night_shooting_stars';
        rareVisitorRef.current.nextStarAt = performance.now() + 6000;
      }
    }, [theme]);
    const lastTapRef = useRef<{ time: number; x: number; y: number; itemId: string | null }>({
      time: 0,
      x: 0,
      y: 0,
      itemId: null,
    });

    const dragRef = useRef<{
      itemId: string;
      offsetX: number;
      offsetY: number;
      moved: boolean;
      currentX: number;
      currentY: number;
    } | null>(null);

    useEffect(() => {
      particlePoolRef.current.seedAmbient(theme);
    }, [theme]);

    // Process incoming remote/local glass tap events
    useEffect(() => {
      const vessel = getVesselRect(stageSize.width, stageSize.height);
      const now = Date.now();
      for (const tap of taps) {
        if (seenTapIdsRef.current.has(tap.id)) continue;
        seenTapIdsRef.current.add(tap.id);
        if (now - tap.createdAt > 4000) continue;

        const px = vessel.x + tap.x * vessel.w;
        const py = vessel.y + tap.y * vessel.h;

        // Concentric ripples + soft glass chime
        particlePoolRef.current.spawn('ripple', px, py, 0, 0, 4, 0.75, 0);
        particlePoolRef.current.spawn('ripple', px, py, 0, 0, 14, 0.5, 0);
        ambientSound.playPlaceSound('paper');

        // Nearby fish turn toward the tap
        const perfNow = performance.now();
        creaturesRef.current.forEach((sim) => {
          if (Math.hypot(sim.x - tap.x, sim.y - tap.y) < 0.45) {
            sim.targetX = tap.x;
            sim.targetY = tap.y;
            sim.curiousUntil = perfNow + 2400;
          }
        });
      }
    }, [taps, stageSize]);

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const updateSize = () => {
        const rect = container.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setStageSize({ width: rect.width, height: rect.height });
          isStaticDirtyRef.current = true;
        }
      };

      updateSize();
      const observer = new ResizeObserver(updateSize);
      observer.observe(container);
      return () => observer.disconnect();
    }, []);

    useEffect(() => {
      isStaticDirtyRef.current = true;
    }, [theme, containerStyle, lighting, items, stageSize, activeDragId]);

    // Layer 1: Static Background, Vessel Frame & Hardscape
    useEffect(() => {
      if (!isStaticDirtyRef.current) return;
      const staticCanvas = staticLayerRef.current;
      if (!staticCanvas) return;
      const ctx = staticCanvas.getContext('2d');
      if (!ctx) return;

      const dpr = getCappedDpr();
      const pixelW = Math.floor(stageSize.width * dpr);
      const pixelH = Math.floor(stageSize.height * dpr);
      if (staticCanvas.width !== pixelW || staticCanvas.height !== pixelH) {
        staticCanvas.width = pixelW;
        staticCanvas.height = pixelH;
      }

      const effectiveLight = resolveEffectiveLighting(lighting);

      ctx.save();
      ctx.scale(dpr, dpr);

      const vessel = drawStageBackground(
        ctx,
        stageSize.width,
        stageSize.height,
        theme,
        effectiveLight,
        0,
        containerStyle
      );

      ctx.save();
      buildVesselPath(ctx, vessel, containerStyle);
      ctx.clip();

      const hardscape = items
        .filter((it) => it.category === 'stone_wood' && it.id !== activeDragId)
        .sort((a, b) => a.y - b.y);

      for (const item of hardscape) {
        const cx = (vessel.x + item.x * vessel.w) | 0;
        const cy = (vessel.y + item.y * vessel.h) | 0;
        const growthStep = computeGrowthStep(item.createdAt);
        const sprite = spriteCache.getItemSprite(item.type, effectiveLight, growthStep, 1);

        ctx.save();
        ctx.translate(cx, cy);
        if (item.flipped) ctx.scale(-1, 1);
        ctx.drawImage(
          sprite.surface,
          (-sprite.anchorX) | 0,
          (-sprite.anchorY) | 0,
          sprite.logicalW,
          sprite.logicalH
        );
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();

      isStaticDirtyRef.current = false;
    }, [theme, containerStyle, lighting, items, stageSize, activeDragId]);

    // Expose Snapshot & Gentle Care Rituals
    useImperativeHandle(ref, () => ({
      captureSnapshot: async ({ roomId, authors }) => {
        const staticCanvas = staticLayerRef.current;
        const dynamicCanvas = dynamicLayerRef.current;
        const particleCanvas = particleLayerRef.current;
        if (!staticCanvas || !dynamicCanvas || !particleCanvas) return;

        ambientSound.unlock();
        ambientSound.playPlaceSound('paper');
        setFlashActive(true);
        window.setTimeout(() => setFlashActive(false), 260);

        await exportPostcardSnapshot({
          staticCanvas,
          dynamicCanvas,
          particleCanvas,
          roomId,
          ecosystemMode: propsRef.current.theme,
          authors,
        });
      },
      triggerFeedFish: () => {
        ambientSound.unlock();
        ambientSound.playPlaceSound('water');
        particlePoolRef.current.spawnFoodPellets(5);
      },
      triggerMistGlass: () => {
        ambientSound.unlock();
        ambientSound.playMistSound();
        particlePoolRef.current.spawnMistDroplets(24);
      },
    }));

    // Layer 2 (Dynamic Sprites) & Layer 3 (ParticlePool + Remote Co-Presence Cursors)
    useEffect(() => {
      const dynamicCanvas = dynamicLayerRef.current;
      const particleCanvas = particleLayerRef.current;
      if (!dynamicCanvas || !particleCanvas) return;

      const dynCtx = dynamicCanvas.getContext('2d');
      const partCtx = particleCanvas.getContext('2d');
      if (!dynCtx || !partCtx) return;

      const dpr = getCappedDpr();
      const pixelW = Math.floor(stageSize.width * dpr);
      const pixelH = Math.floor(stageSize.height * dpr);
      dynamicCanvas.width = pixelW;
      dynamicCanvas.height = pixelH;
      particleCanvas.width = pixelW;
      particleCanvas.height = pixelH;

      let rafId = 0;
      let lastTime = performance.now();

      const renderFrame = (now: number) => {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        const t = now / 1000;

        const {
          theme: curTheme,
          containerStyle: curStyle,
          lighting: curLighting,
          items: curItems,
          notes: curNotes,
          remoteUsers: curRemotes,
          selectedItemId: curSelected,
          hoveredItemId: curHovered,
          activeDragId: curDragId,
        } = propsRef.current;

        const effectiveLight = resolveEffectiveLighting(curLighting);
        const vessel = getVesselRect(stageSize.width, stageSize.height);
        const bounds = getVesselBoundsForStyle(curStyle);

        // --- Layer 2: Dynamic Flora, Fauna, Notes & Dragged Hardscape ---
        dynCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        dynCtx.clearRect(0, 0, stageSize.width, stageSize.height);

        dynCtx.save();
        buildVesselPath(dynCtx, vessel, curStyle);
        dynCtx.clip();

        const layerOrder = { stone_wood: 0, plant: 1, creature: 2 };
        const dynamicItems = curItems
          .filter((it) => it.category !== 'stone_wood' || it.id === curDragId)
          .sort((a, b) => {
            const diff = layerOrder[a.category] - layerOrder[b.category];
            return diff !== 0 ? diff : a.y - b.y;
          });

        for (const item of dynamicItems) {
          const cat = getCatalogItem(item.type);
          const seed = hashSeed(item.id);
          let normX = item.x;
          let normY = item.y;
          let flipped = item.flipped;

          if (dragRef.current && dragRef.current.itemId === item.id) {
            normX = dragRef.current.currentX;
            normY = dragRef.current.currentY;
            settleRef.current.set(item.id, { visualY: normY, vy: 0, spawnedDust: false });
          } else {
            if (curTheme === 'terrarium' && cat?.motion !== 'flyer') {
              const settle = settleRef.current.get(item.id);
              if (settle) {
                if (settle.visualY < item.y - 0.002) {
                  settle.vy += 1.9 * dt;
                  settle.visualY = Math.min(item.y, settle.visualY + settle.vy * dt);
                  normY = settle.visualY;
                } else {
                  if (!settle.spawnedDust && settle.vy > 0.1) {
                    particlePoolRef.current.spawnSandPuff(item.x, item.y + 0.02);
                    if (item.category === 'stone_wood') {
                      ambientSound.playPlaceSound('stone');
                    }
                  }
                  settle.visualY = item.y;
                  settle.vy = 0;
                  settle.spawnedDust = true;
                  normY = item.y;
                }
              } else {
                settleRef.current.set(item.id, { visualY: item.y, vy: 0, spawnedDust: true });
              }
            }

            if (item.category === 'creature') {
              const motion = cat?.motion ?? 'ground';
              if (motion === 'swimmer' || motion === 'flyer') {
                let sim = creaturesRef.current.get(item.id);
                if (!sim) {
                  sim = {
                    x: item.x,
                    y: item.y,
                    vx: (Math.random() - 0.5) * 0.04,
                    vy: (Math.random() - 0.5) * 0.02,
                    facingLeft: item.flipped,
                    curiousUntil: 0,
                    targetX: item.x,
                    targetY: item.y,
                  };
                  creaturesRef.current.set(item.id, sim);
                }

                // Steering: 1) Glass tap curiosity, 2) Fish food pellet, 3) Calm wandering
                const pellet =
                  motion === 'swimmer'
                    ? particlePoolRef.current.getNearestActivePellet(sim.x, sim.y)
                    : null;

                if (now < sim.curiousUntil) {
                  sim.vx += (sim.targetX - sim.x) * 0.35 * dt;
                  sim.vy += (sim.targetY - sim.y) * 0.35 * dt;
                } else if (pellet) {
                  const dx = pellet.x - sim.x;
                  const dy = pellet.y - sim.y;
                  const dist = Math.hypot(dx, dy);
                  if (dist < 0.03) {
                    particlePoolRef.current.consumePellet(pellet.index);
                  } else {
                    sim.vx += (dx / dist) * 0.14 * dt;
                    sim.vy += (dy / dist) * 0.14 * dt;
                  }
                } else {
                  sim.vx += Math.sin(t * 0.7 + seed) * 0.018 * dt;
                  sim.vy += Math.cos(t * 0.9 + seed * 2) * 0.012 * dt;
                }

                sim.vx *= 0.985;
                sim.vy *= 0.985;
                const maxV = now < sim.curiousUntil || pellet ? 0.11 : 0.048;
                const speed = Math.hypot(sim.vx, sim.vy);
                if (speed > maxV) {
                  sim.vx = (sim.vx / speed) * maxV;
                  sim.vy = (sim.vy / speed) * maxV;
                }

                sim.x += sim.vx * dt;
                sim.y += sim.vy * dt;

                const minY = curTheme === 'aquarium' ? Math.max(0.18, bounds.minY) : bounds.minY;
                const maxY = bounds.floorY - 0.05;
                if (sim.x < bounds.minX) {
                  sim.x = bounds.minX;
                  sim.vx = Math.abs(sim.vx) + 0.01;
                }
                if (sim.x > bounds.maxX) {
                  sim.x = bounds.maxX;
                  sim.vx = -Math.abs(sim.vx) - 0.01;
                }
                if (sim.y < minY) {
                  sim.y = minY;
                  sim.vy = Math.abs(sim.vy) + 0.005;
                }
                if (sim.y > maxY) {
                  sim.y = maxY;
                  sim.vy = -Math.abs(sim.vy) - 0.005;
                }

                if (Math.abs(sim.vx) > 0.004) {
                  sim.facingLeft = sim.vx < 0;
                }
                normX = sim.x;
                normY = sim.y;
                flipped = sim.facingLeft;
              } else {
                normX = item.x + Math.sin(t * 0.25 + seed) * 0.01;
              }
            }
          }

          const cx = (vessel.x + normX * vessel.w) | 0;
          const cy = (vessel.y + normY * vessel.h) | 0;
          const growthStep = computeGrowthStep(item.createdAt);
          const sprite = spriteCache.getItemSprite(item.type, effectiveLight, growthStep, 1);

          dynCtx.save();
          dynCtx.translate(cx, cy);
          if (flipped) dynCtx.scale(-1, 1);

          if (SWAY_PLANTS.has(item.type)) {
            const skew = Math.sin(t * 1.35 + seed) * 0.075;
            dynCtx.transform(1, 0, skew, 1, 0, 0);
          } else if (
            item.category === 'creature' &&
            (cat?.motion === 'swimmer' || cat?.motion === 'flyer')
          ) {
            const tilt = Math.sin(t * 3.2 + seed) * 0.06;
            dynCtx.rotate(tilt);
          }

          dynCtx.drawImage(
            sprite.surface,
            (-sprite.anchorX) | 0,
            (-sprite.anchorY) | 0,
            sprite.logicalW,
            sprite.logicalH
          );
          dynCtx.restore();
        }

        // Selection / hover ring + Pet Name floating label
        if (curSelected || curHovered) {
          for (const item of curItems) {
            if (item.id !== curSelected && item.id !== curHovered) continue;
            const sim = creaturesRef.current.get(item.id);
            const isDraggingThis = dragRef.current?.itemId === item.id;
            const ix = isDraggingThis ? dragRef.current!.currentX : sim ? sim.x : item.x;
            const iy = isDraggingThis ? dragRef.current!.currentY : sim ? sim.y : item.y;

            const cx = (vessel.x + ix * vessel.w) | 0;
            const cy = (vessel.y + iy * vessel.h) | 0;
            const isSel = item.id === curSelected;

            dynCtx.save();
            dynCtx.beginPath();
            dynCtx.arc(cx, cy, 34, 0, Math.PI * 2);
            dynCtx.setLineDash(isSel ? [4, 3] : [2, 4]);
            dynCtx.lineWidth = isSel ? 1.5 : 1;
            dynCtx.strokeStyle = isSel
              ? effectiveLight === 'night'
                ? '#F4EFE6'
                : '#B86545'
              : 'rgba(58, 50, 42, 0.35)';
            dynCtx.stroke();

            // Show floating petName tag on hover when not selected
            if (!isSel && item.petName) {
              dynCtx.font = '500 11px Newsreader, Lora, Georgia, serif';
              const labelW = dynCtx.measureText(item.petName).width + 14;
              dynCtx.fillStyle = 'rgba(248, 244, 236, 0.92)';
              dynCtx.strokeStyle = 'rgba(58, 50, 42, 0.28)';
              dynCtx.lineWidth = 1;
              dynCtx.beginPath();
              dynCtx.roundRect(cx - labelW / 2, cy - 48, labelW, 20, 3);
              dynCtx.fill();
              dynCtx.stroke();

              dynCtx.fillStyle = '#3A322A';
              dynCtx.textAlign = 'center';
              dynCtx.textBaseline = 'middle';
              dynCtx.fillText(item.petName, cx, cy - 38);
            }
            dynCtx.restore();
          }
        }

        // Floating Notes (with time-capsule lock check)
        const wallNow = Date.now();
        for (const note of curNotes) {
          const seed = hashSeed(note.id);
          const bob = (Math.sin(t * 1.6 + seed) * (curTheme === 'aquarium' ? 3.5 : 1)) | 0;
          const tilt = Math.sin(t * 1.1 + seed) * (curTheme === 'aquarium' ? 0.08 : 0.02);
          const nx = (vessel.x + note.x * vessel.w) | 0;
          const ny = ((vessel.y + note.y * vessel.h) | 0) + bob;
          const isLocked = Boolean(note.unlockAt && wallNow < note.unlockAt);

          const sprite = spriteCache.getNoteSprite(
            note.noteStyle || 'bottle',
            curTheme,
            effectiveLight,
            isLocked,
            1
          );

          dynCtx.save();
          dynCtx.translate(nx, ny);
          dynCtx.rotate(tilt);
          dynCtx.drawImage(
            sprite.surface,
            (-sprite.anchorX) | 0,
            (-sprite.anchorY) | 0,
            sprite.logicalW,
            sprite.logicalH
          );
          dynCtx.restore();
        }

        dynCtx.restore();

        // --- Layer 3: Object-Pooled Particles + Remote Co-Presence Cursors ---
        partCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        partCtx.clearRect(0, 0, stageSize.width, stageSize.height);

        partCtx.save();
        buildVesselPath(partCtx, vessel, curStyle);
        partCtx.clip();

        particlePoolRef.current.update(dt, t);
        particlePoolRef.current.render(partCtx, vessel, curTheme, effectiveLight, t);

        // Render remote friends' lerped cursors
        for (const u of curRemotes) {
          if (typeof u.cursorX !== 'number' || typeof u.cursorY !== 'number') continue;
          let lc = lerpedCursorsRef.current.get(u.id);
          if (!lc) {
            lc = {
              x: u.cursorX,
              y: u.cursorY,
              name: u.name,
              updatedAt: u.cursorUpdatedAt || wallNow,
            };
            lerpedCursorsRef.current.set(u.id, lc);
          } else {
            lc.x += (u.cursorX - lc.x) * Math.min(1, dt * 10);
            lc.y += (u.cursorY - lc.y) * Math.min(1, dt * 10);
            lc.name = u.name;
            lc.updatedAt = u.cursorUpdatedAt || lc.updatedAt;
          }

          const idleSec = (wallNow - lc.updatedAt) / 1000;
          if (idleSec > 12) continue;

          const labelAlpha = Math.max(0, Math.min(1, 1 - (idleSec - 2.5) / 3.5));
          const cx = (vessel.x + lc.x * vessel.w) | 0;
          const cy = (vessel.y + lc.y * vessel.h) | 0;

          partCtx.save();
          const pulse = 0.75 + Math.sin(t * 4) * 0.25;
          if (curTheme === 'terrarium') {
            // Warm firefly glow
            const glow = partCtx.createRadialGradient(cx, cy, 1, cx, cy, 16);
            glow.addColorStop(0, `rgba(255, 224, 130, ${(0.8 * pulse).toFixed(2)})`);
            glow.addColorStop(1, 'rgba(255, 224, 130, 0)');
            partCtx.fillStyle = glow;
            partCtx.beginPath();
            partCtx.arc(cx, cy, 16, 0, Math.PI * 2);
            partCtx.fill();

            partCtx.fillStyle = '#FFF7CC';
            partCtx.beginPath();
            partCtx.arc(cx, cy, 2.5, 0, Math.PI * 2);
            partCtx.fill();
          } else {
            // Water light ripple dot
            partCtx.strokeStyle = `rgba(255, 255, 255, ${(0.55 * pulse).toFixed(2)})`;
            partCtx.lineWidth = 1.2;
            partCtx.beginPath();
            partCtx.arc(cx, cy, 7 + Math.sin(t * 3) * 2, 0, Math.PI * 2);
            partCtx.stroke();

            partCtx.fillStyle = 'rgba(235, 250, 252, 0.85)';
            partCtx.beginPath();
            partCtx.arc(cx, cy, 2.5, 0, Math.PI * 2);
            partCtx.fill();
          }

          if (labelAlpha > 0.04) {
            partCtx.globalAlpha = labelAlpha;
            partCtx.font = '400 10px "IBM Plex Mono", monospace';
            partCtx.fillStyle = effectiveLight === 'night' ? '#F4EFE6' : '#3A322A';
            partCtx.textAlign = 'center';
            partCtx.fillText(lc.name, cx, cy - 14);
          }
          partCtx.restore();
        }

        partCtx.restore();

        // --- Rare Ambient Visitors (no intrusive popups) ---
        const rv = rareVisitorRef.current;
        if (rv.kind === 'morning_rainbow' && curTheme === 'aquarium') {
          partCtx.save();
          buildVesselPath(partCtx, vessel, curStyle);
          partCtx.clip();
          const rx = vessel.x + vessel.w * 0.12;
          const ry = vessel.y + vessel.h * 0.14;
          const grad = partCtx.createLinearGradient(rx, ry, rx + 110, ry + 130);
          grad.addColorStop(0, 'rgba(255, 190, 170, 0.12)');
          grad.addColorStop(0.33, 'rgba(255, 240, 170, 0.12)');
          grad.addColorStop(0.66, 'rgba(170, 230, 220, 0.12)');
          grad.addColorStop(1, 'rgba(180, 195, 245, 0)');
          partCtx.fillStyle = grad;
          partCtx.beginPath();
          partCtx.moveTo(rx, ry);
          partCtx.lineTo(rx + 42, ry);
          partCtx.lineTo(rx + 150, ry + 160);
          partCtx.lineTo(rx + 80, ry + 160);
          partCtx.closePath();
          partCtx.fill();
          partCtx.restore();
        } else if (rv.kind === 'afternoon_dragonfly' && curTheme === 'terrarium') {
          const elapsed = (now - rv.startAt) / 1000;
          // 0..4s fly in, 4..16s perch ~12s, 16..20s fly out
          if (elapsed <= 20) {
            let perchX = 0.5;
            let perchY = 0.48;
            const highest = curItems.reduce<PlacedItem | null>(
              (best, it) => (!best || it.y < best.y ? it : best),
              null
            );
            if (highest) {
              perchX = highest.x;
              perchY = Math.max(0.2, highest.y - 0.05);
            }
            let dx = perchX;
            let dy = perchY;
            let wingFlutter = 0;
            if (elapsed < 4) {
              const p = elapsed / 4;
              dx = 0.05 + (perchX - 0.05) * p;
              dy = 0.25 + (perchY - 0.25) * p + Math.sin(t * 5) * 0.02;
              wingFlutter = Math.sin(t * 28) * 3;
            } else if (elapsed > 16) {
              const p = (elapsed - 16) / 4;
              dx = perchX + (1.05 - perchX) * p;
              dy = perchY - 0.25 * p + Math.sin(t * 5) * 0.02;
              wingFlutter = Math.sin(t * 28) * 3;
            }
            const px = (vessel.x + dx * vessel.w) | 0;
            const py = (vessel.y + dy * vessel.h) | 0;
            partCtx.save();
            partCtx.translate(px, py);
            partCtx.strokeStyle = 'rgba(58, 50, 42, 0.7)';
            partCtx.lineWidth = 1.4;
            partCtx.beginPath();
            partCtx.moveTo(-9, 0);
            partCtx.lineTo(8, 0);
            partCtx.stroke();
            partCtx.fillStyle = 'rgba(248, 244, 236, 0.75)';
            partCtx.beginPath();
            partCtx.ellipse(1, -4 + wingFlutter * 0.3, 6, 2.2, -0.3, 0, Math.PI * 2);
            partCtx.ellipse(1, 4 - wingFlutter * 0.3, 6, 2.2, 0.3, 0, Math.PI * 2);
            partCtx.fill();
            partCtx.restore();
          }
        } else if (rv.kind === 'night_shooting_stars' && effectiveLight === 'night') {
          if (now >= rv.nextStarAt) {
            rv.starActiveUntil = now + 1800;
            rv.nextStarAt = now + 26000 + Math.random() * 14000;
            rv.starX = 0.15 + Math.random() * 0.6;
            rv.starY = 0.05 + Math.random() * 0.18;
          }
          if (now <= rv.starActiveUntil) {
            const prog = 1 - (rv.starActiveUntil - now) / 1800;
            const sx = stageSize.width * (rv.starX + prog * 0.22);
            const sy = stageSize.height * (rv.starY + prog * 0.12);
            partCtx.save();
            partCtx.strokeStyle = `rgba(255, 244, 214, ${(1 - prog) * 0.65})`;
            partCtx.lineWidth = 1.4;
            partCtx.beginPath();
            partCtx.moveTo(sx, sy);
            partCtx.lineTo(sx - 28, sy - 15);
            partCtx.stroke();
            partCtx.restore();
          }
        }

        rafId = requestAnimationFrame(renderFrame);
      };

      rafId = requestAnimationFrame(renderFrame);
      return () => cancelAnimationFrame(rafId);
    }, [stageSize]);

    const getNormalizedCoords = (e: ReactPointerEvent<HTMLCanvasElement>) => {
      const canvas = particleLayerRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const vessel = getVesselRect(stageSize.width, stageSize.height);
      const bounds = getVesselBoundsForStyle(containerStyle);
      const nx = Math.max(bounds.minX, Math.min(bounds.maxX, (px - vessel.x) / vessel.w));
      const ny = Math.max(0.14, Math.min(bounds.floorY + 0.04, (py - vessel.y) / vessel.h));
      return { px, py, nx, ny, vessel };
    };

    const findHitItem = (px: number, py: number, vessel: ReturnType<typeof getVesselRect>) => {
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        const sim = creaturesRef.current.get(item.id);
        const ix = vessel.x + (sim ? sim.x : item.x) * vessel.w;
        const iy = vessel.y + (sim ? sim.y : item.y) * vessel.h;
        if (Math.hypot(px - ix, py - iy) <= 34) {
          return item;
        }
      }
      return null;
    };

    const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
      const coords = getNormalizedCoords(e);
      if (!coords) return;
      const now = Date.now();

      for (let i = notes.length - 1; i >= 0; i--) {
        const note = notes[i];
        const nx = coords.vessel.x + note.x * coords.vessel.w;
        const ny = coords.vessel.y + note.y * coords.vessel.h;
        if (Math.hypot(coords.px - nx, coords.py - ny) <= 28) {
          ambientSound.unlock();
          ambientSound.playPlaceSound('paper');
          setSelectedItemId(null);
          setNamingItemId(null);
          onSelectNote(note);
          return;
        }
      }

      const hitItem = findHitItem(coords.px, coords.py, coords.vessel);
      if (hitItem) {
        if (isReadOnly || isArrangementLocked) {
          setSelectedItemId(hitItem.id);
          return;
        }

        // Double-tap / double-click on a creature opens Pet Naming input
        const isDoubleTapOnCreature =
          hitItem.category === 'creature' &&
          lastTapRef.current.itemId === hitItem.id &&
          now - lastTapRef.current.time < 340;

        lastTapRef.current = { time: now, x: coords.px, y: coords.py, itemId: hitItem.id };

        if (isDoubleTapOnCreature) {
          setSelectedItemId(hitItem.id);
          setNamingItemId(hitItem.id);
          setPetNameDraft(hitItem.petName || '');
          return;
        }

        setNamingItemId(null);
        setSelectedItemId(hitItem.id);

        if (hitItem.ownerId === currentUserId) {
          e.currentTarget.setPointerCapture(e.pointerId);
          const sim = creaturesRef.current.get(hitItem.id);
          setActiveDragId(hitItem.id);
          dragRef.current = {
            itemId: hitItem.id,
            offsetX: coords.nx - (sim ? sim.x : hitItem.x),
            offsetY: coords.ny - (sim ? sim.y : hitItem.y),
            moved: false,
            currentX: sim ? sim.x : hitItem.x,
            currentY: sim ? sim.y : hitItem.y,
          };
        }
        return;
      }

      // Empty glass tap / double-tap detection
      setSelectedItemId(null);
      setNamingItemId(null);

      const isInsideVessel =
        coords.px >= coords.vessel.x &&
        coords.px <= coords.vessel.x + coords.vessel.w &&
        coords.py >= coords.vessel.y &&
        coords.py <= coords.vessel.y + coords.vessel.h;

      if (isInsideVessel) {
        const isDoubleTapEmpty =
          lastTapRef.current.itemId === null &&
          now - lastTapRef.current.time < 340 &&
          Math.hypot(coords.px - lastTapRef.current.x, coords.py - lastTapRef.current.y) < 32;

        lastTapRef.current = { time: now, x: coords.px, y: coords.py, itemId: null };

        if (isDoubleTapEmpty) {
          ambientSound.unlock();
          onGlassDoubleTap(coords.nx, coords.ny);
        } else {
          ambientSound.unlock();
          ambientSound.playPlaceSound(theme === 'aquarium' ? 'water' : 'stone');
          particlePoolRef.current.spawn('ripple', coords.px, coords.py, 0, 0, 4, 0.7, 0);
          const perfNow = performance.now();
          creaturesRef.current.forEach((sim) => {
            sim.targetX = coords.nx;
            sim.targetY = coords.ny;
            sim.curiousUntil = perfNow + 2200;
          });
        }
      }
    };

    const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
      const coords = getNormalizedCoords(e);
      if (!coords) return;

      // Throttled ~60ms cursor co-presence broadcast
      const now = Date.now();
      if (now - lastCursorEmitRef.current >= 60) {
        lastCursorEmitRef.current = now;
        onCursorMove(coords.nx, coords.ny);
      }

      if (!dragRef.current) {
        const hit = findHitItem(coords.px, coords.py, coords.vessel);
        setHoveredItemId(hit ? hit.id : null);
        return;
      }

      const bounds = getVesselBoundsForStyle(containerStyle);
      const nextX = Math.max(
        bounds.minX,
        Math.min(bounds.maxX, coords.nx - dragRef.current.offsetX)
      );
      const nextY = Math.max(
        0.14,
        Math.min(bounds.floorY + 0.04, coords.ny - dragRef.current.offsetY)
      );

      if (
        Math.hypot(nextX - dragRef.current.currentX, nextY - dragRef.current.currentY) > 0.002
      ) {
        dragRef.current.moved = true;
      }
      dragRef.current.currentX = nextX;
      dragRef.current.currentY = nextY;

      const sim = creaturesRef.current.get(dragRef.current.itemId);
      if (sim) {
        sim.x = nextX;
        sim.y = nextY;
      }
    };

    const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
      if (!dragRef.current) return;
      const { itemId, moved, currentX, currentY } = dragRef.current;
      dragRef.current = null;
      setActiveDragId(null);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      if (moved) {
        const targetItem = items.find((it) => it.id === itemId);
        if (targetItem) {
          const dropX = Number(currentX.toFixed(4));
          const dropY = Number(currentY.toFixed(4));

          const settledY = resolveTerrariumDropY(
            { id: targetItem.id, type: targetItem.type, x: dropX, y: dropY },
            items,
            theme,
            containerStyle
          );

          if (settledY > dropY + 0.004) {
            settleRef.current.set(targetItem.id, {
              visualY: dropY,
              vy: 0.08,
              spawnedDust: false,
            });
          } else {
            particlePoolRef.current.spawnSandPuff(dropX, settledY + 0.02);
            if (targetItem.category === 'stone_wood') {
              ambientSound.playPlaceSound('stone');
            }
          }

          onUpdateItem({
            ...targetItem,
            x: dropX,
            y: settledY,
          });
        }
      }
    };

    const selectedItem = items.find((it) => it.id === selectedItemId) || null;
    const namingItem = items.find((it) => it.id === namingItemId) || null;
    const selectedCatalog = selectedItem ? getCatalogItem(selectedItem.type) : null;
    const vessel = getVesselRect(stageSize.width, stageSize.height);

    const getAnchorPos = (it: PlacedItem) => ({
      left: Math.max(
        110,
        Math.min(
          stageSize.width - 110,
          vessel.x + (creaturesRef.current.get(it.id)?.x ?? it.x) * vessel.w
        )
      ),
      top: Math.max(
        58,
        vessel.y + (creaturesRef.current.get(it.id)?.y ?? it.y) * vessel.h - 56
      ),
    });

    const pillPos = selectedItem ? getAnchorPos(selectedItem) : null;
    const namingPos = namingItem ? getAnchorPos(namingItem) : null;

    return (
      <div ref={containerRef} className="relative h-full w-full select-none overflow-hidden">
        <canvas
          ref={staticLayerRef}
          className="pointer-events-none absolute inset-0 block h-full w-full"
        />
        <canvas
          ref={dynamicLayerRef}
          className="pointer-events-none absolute inset-0 block h-full w-full"
        />
        <canvas
          ref={particleLayerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => setHoveredItemId(null)}
          className={`pointer-events-auto absolute inset-0 block h-full w-full touch-none ${
            hoveredItemId ? 'cursor-pointer' : 'cursor-default'
          } active:cursor-grabbing`}
        />

        {/* Soft analog camera flash overlay */}
        <div
          className={`pointer-events-none absolute inset-0 z-10 bg-[#FAF6EE] transition-opacity duration-200 ${
            flashActive ? 'opacity-45' : 'opacity-0'
          }`}
        />

        {/* Minimalist Lock Arrangement Toggle in vessel top-right */}
        {!isReadOnly && (
          <button
            type="button"
            onClick={onToggleArrangementLock}
            title={
              isArrangementLocked
                ? 'Tata letak terkunci (klik untuk membuka)'
                : 'Kunci tata letak agar tidak tergeser'
            }
            className={`washi-card absolute right-4 top-14 z-20 flex items-center gap-1 rounded-sm px-2 py-1 font-mono text-[10px] transition sm:right-10 sm:top-16 ${
              isArrangementLocked ? 'bg-[#9E3D36] text-[#F4EFE6]' : 'text-[#6C5E50]'
            }`}
          >
            {isArrangementLocked ? (
              <>
                <Lock className="h-3 w-3" />
                <span className="hidden sm:inline">Terkunci</span>
              </>
            ) : (
              <>
                <Unlock className="h-3 w-3" />
                <span className="hidden sm:inline">Kunci Tata</span>
              </>
            )}
          </button>
        )}

        {/* Pet Naming Paper Tag Popover */}
        {namingItem && namingPos && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onRenamePet(namingItem, petNameDraft.trim().slice(0, 18));
              setNamingItemId(null);
            }}
            style={{ left: namingPos.left, top: namingPos.top - 10 }}
            className="washi-card absolute z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-sm px-2.5 py-1.5"
          >
            <Tag className="h-3.5 w-3.5 text-[#B86545]" />
            <input
              autoFocus
              type="text"
              maxLength={18}
              value={petNameDraft}
              onChange={(e) => setPetNameDraft(e.target.value)}
              placeholder="Beri nama..."
              className="w-28 border-b border-[#3A322A]/30 bg-transparent px-1 py-0.5 font-serif text-xs text-[#3A322A] focus:border-[#4E6856] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-sm bg-[#4E6856] px-2 py-0.5 font-mono text-[10px] uppercase text-[#F4EFE6]"
            >
              Simpan
            </button>
          </form>
        )}

        {/* Contextual specimen handle */}
        {selectedItem && pillPos && !namingItem && (
          <div
            style={{ left: pillPos.left, top: pillPos.top }}
            className="washi-card absolute z-20 flex -translate-x-1/2 items-center gap-2 rounded-sm px-2.5 py-1 text-xs"
          >
            <div className="flex flex-col leading-tight">
              <span className="font-mono text-[9px] uppercase tracking-wider text-[#6C5E50]">
                {selectedCatalog?.code ?? 'SPC'} • {Math.round(selectedItem.x * 100)},
                {Math.round(selectedItem.y * 100)}
              </span>
              <span className="max-w-[130px] truncate font-serif text-xs font-medium text-[#3A322A]">
                {selectedItem.petName
                  ? `${selectedItem.petName} (${selectedCatalog?.name ?? selectedItem.type})`
                  : (selectedCatalog?.name ?? selectedItem.type)}
              </span>
            </div>

            <div className="flex items-center gap-1 border-l border-[#3A322A]/20 pl-1.5">
              {selectedItem.category === 'creature' && !isArrangementLocked && !isReadOnly && (
                <button
                  type="button"
                  onClick={() => {
                    setNamingItemId(selectedItem.id);
                    setPetNameDraft(selectedItem.petName || '');
                  }}
                  title="Beri nama hewan"
                  className="rounded-sm p-1 text-[#B86545] transition hover:bg-[#B86545]/12"
                >
                  <Tag className="h-3.5 w-3.5" />
                </button>
              )}

              {selectedItem.ownerId === currentUserId && !isArrangementLocked && !isReadOnly ? (
                <>
                  {selectedCatalog?.canFlip && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateItem({ ...selectedItem, flipped: !selectedItem.flipped })
                      }
                      title="Putar / Balik arah"
                      className="rounded-sm p-1 text-[#4E6856] transition hover:bg-[#4E6856]/12"
                    >
                      <FlipHorizontal2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteItem(selectedItem.id);
                      setSelectedItemId(null);
                    }}
                    title="Hapus spesimen"
                    className="rounded-sm p-1 text-[#9E3D36] transition hover:bg-[#9E3D36]/12"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <span className="pl-1 font-mono text-[10px] text-[#6C5E50]">
                  {selectedItem.ownerName}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }
);
