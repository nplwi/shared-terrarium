import type { RoomTheme } from '../types/terrarium';

export interface SnapshotOptions {
  staticCanvas: HTMLCanvasElement;
  dynamicCanvas: HTMLCanvasElement;
  particleCanvas: HTMLCanvasElement;
  roomId: string;
  ecosystemMode: RoomTheme;
  authors?: string[];
}

function drawWashiBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scaleFactor: number
) {
  ctx.fillStyle = '#F4EFE6';
  ctx.fillRect(0, 0, width, height);

  // Subtle organic paper specks (deterministic pseudo-random)
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  ctx.fillStyle = 'rgba(58, 50, 42, 0.045)';
  const speckCount = Math.min(900, Math.floor((width * height) / 1400));
  for (let i = 0; i < speckCount; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const r = (0.6 + rand() * 1.1) * scaleFactor;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Thin curved washi fibers
  ctx.strokeStyle = 'rgba(108, 94, 80, 0.065)';
  ctx.lineWidth = 0.8 * scaleFactor;
  const fiberCount = 90;
  for (let i = 0; i < fiberCount; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const len = (10 + rand() * 18) * scaleFactor;
    const ang = rand() * Math.PI * 2;
    const cx = x + Math.cos(ang + 0.5) * (len * 0.5);
    const cy = y + Math.sin(ang + 0.5) * (len * 0.5);
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
  }

  // Outer postcard ink border
  const inset = 10 * scaleFactor;
  ctx.strokeStyle = 'rgba(58, 50, 42, 0.22)';
  ctx.lineWidth = 1.2 * scaleFactor;
  ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
}

function drawBotanicalPostmark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scaleFactor: number,
  shortDate: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-12 * Math.PI) / 180);

  const ink = 'rgba(168, 68, 58, 0.72)';
  const outerR = 38 * scaleFactor;
  const innerR = 32 * scaleFactor;

  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;

  // Double circle
  ctx.lineWidth = 1.8 * scaleFactor;
  ctx.beginPath();
  ctx.arc(0, 0, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 0.9 * scaleFactor;
  ctx.beginPath();
  ctx.arc(0, 0, innerR, 0, Math.PI * 2);
  ctx.stroke();

  // Horizontal date divider lines inside stamp
  const lineHalf = 25 * scaleFactor;
  const lineY = 9 * scaleFactor;
  ctx.beginPath();
  ctx.moveTo(-lineHalf, -lineY);
  ctx.lineTo(lineHalf, -lineY);
  ctx.moveTo(-lineHalf, lineY);
  ctx.lineTo(lineHalf, lineY);
  ctx.stroke();

  // Stamp text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `500 ${Math.round(6.5 * scaleFactor)}px "IBM Plex Mono", monospace`;
  ctx.fillText('LUMUT & KACA', 0, -18 * scaleFactor);

  ctx.font = `500 ${Math.round(7.5 * scaleFactor)}px "IBM Plex Mono", monospace`;
  ctx.fillText(shortDate.toUpperCase(), 0, 0);

  ctx.font = `500 ${Math.round(6.2 * scaleFactor)}px "IBM Plex Mono", monospace`;
  ctx.fillText('ARSIP RUANG', 0, 18 * scaleFactor);

  // 3 wavy postmark cancellation lines extending right
  ctx.lineWidth = 1.2 * scaleFactor;
  [-10, 0, 10].forEach((offsetY) => {
    const y = offsetY * scaleFactor;
    const startX = outerR + 6 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(startX, y);
    ctx.bezierCurveTo(
      startX + 12 * scaleFactor,
      y - 4 * scaleFactor,
      startX + 24 * scaleFactor,
      y + 4 * scaleFactor,
      startX + 38 * scaleFactor,
      y
    );
    ctx.stroke();
  });

  ctx.restore();
}

function formatAuthorsList(authors: string[]): string {
  const unique = Array.from(new Set(authors.map((a) => a.trim()).filter(Boolean)));
  if (unique.length === 0) return '';
  if (unique.length === 1) return unique[0];
  if (unique.length === 2) return `${unique[0]} & ${unique[1]}`;
  return `${unique.slice(0, -1).join(', ')} & ${unique[unique.length - 1]}`;
}

export async function exportPostcardSnapshot(options: SnapshotOptions): Promise<void> {
  const { staticCanvas, dynamicCanvas, particleCanvas, roomId, ecosystemMode, authors = [] } =
    options;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const srcW = staticCanvas.width;
  const srcH = staticCanvas.height;
  const scaleFactor = Math.max(1, srcW / 900);

  const pad = Math.round(44 * scaleFactor);
  const padBottom = Math.round(138 * scaleFactor);

  const outW = srcW + pad * 2;
  const outH = srcH + pad + padBottom;

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;

  const ctx = out.getContext('2d');
  if (!ctx) return;

  // 1. Washi paper background + outer border
  drawWashiBackground(ctx, outW, outH, scaleFactor);

  // 2. Composite 3 canvas layers inside clipped photo frame
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, srcW, srcH);
  ctx.clip();
  ctx.drawImage(staticCanvas, pad, pad);
  ctx.drawImage(dynamicCanvas, pad, pad);
  ctx.drawImage(particleCanvas, pad, pad);
  ctx.restore();

  // Photo frame ink border
  ctx.strokeStyle = 'rgba(58, 50, 42, 0.32)';
  ctx.lineWidth = 1.5 * scaleFactor;
  ctx.strokeRect(pad, pad, srcW, srcH);

  // 3. Bottom-left editorial caption
  const now = new Date();
  const formattedDate = now.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const shortDate = now.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  });

  const textX = pad;
  const textBaseY = pad + srcH + Math.round(36 * scaleFactor);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Line 1: Room title in italic serif
  const roomDisplay = `"${roomId.replace(/-/g, ' ')}"`;
  ctx.fillStyle = '#3A322A';
  ctx.font = `italic 500 ${Math.round(24 * scaleFactor)}px Newsreader, Lora, Georgia, serif`;
  ctx.fillText(roomDisplay, textX, textBaseY);

  // Line 2: Ecosystem & contributors
  const ecoLabel = ecosystemMode === 'aquarium' ? 'AKUARIUM KACA' : 'TERARIUM BONSAI';
  const authorStr = formatAuthorsList(authors);
  const metaLine = authorStr ? `${ecoLabel} • Dirawat oleh ${authorStr}` : ecoLabel;

  ctx.fillStyle = 'rgba(58, 50, 42, 0.68)';
  ctx.font = `400 ${Math.round(12 * scaleFactor)}px "IBM Plex Mono", monospace`;
  ctx.fillText(metaLine, textX, textBaseY + Math.round(34 * scaleFactor));

  // Line 3: Capture date
  ctx.fillStyle = 'rgba(58, 50, 42, 0.48)';
  ctx.font = `400 ${Math.round(11 * scaleFactor)}px "IBM Plex Mono", monospace`;
  ctx.fillText(
    `Diabadikan pada ${formattedDate}`,
    textX,
    textBaseY + Math.round(56 * scaleFactor)
  );

  // 4. Bottom-right botanical postmark stamp
  const stampX = outW - pad - Math.round(78 * scaleFactor);
  const stampY = pad + srcH + Math.round(padBottom * 0.5);
  drawBotanicalPostmark(ctx, stampX, stampY, scaleFactor, shortDate);

  // 5. Trigger PNG download
  const isoDate = now.toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.download = `lumut-kaca_${roomId}_${isoDate}.png`;
  link.href = out.toDataURL('image/png');
  link.click();
}
