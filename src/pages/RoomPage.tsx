import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, KeyRound, QrCode, Undo2 } from 'lucide-react';
import {
  addFloatingNote,
  appendFieldLog,
  createRoom,
  deleteFloatingNote,
  deleteItem,
  getRoomOnce,
  registerPresence,
  sendGlassTap,
  subscribeToRoom,
  updateContainerStyle,
  updatePresenceCursor,
  updateRoomLighting,
  upsertItem,
} from '../lib/firebase';
import type {
  CatalogItem,
  ContainerStyle,
  FloatingNote,
  LightingMode,
  NoteStyle,
  PlacedItem,
  RoomData,
} from '../types/terrarium';
import { formatRoomTitle, getClientId, getSavedNickname, saveNickname } from '../utils/identity';
import { ambientSound, type AmbientPreset } from '../utils/ambientSound';
import { recomputeStackedItems, resolveTerrariumDropY } from '../utils/physics';
import { getCatalogItem } from '../data/catalog';
import { hashPin, isPinVerifiedLocally, markPinVerifiedLocally } from '../utils/crypto';
import { useUndoHistory, type ItemDiff } from '../hooks/useUndoHistory';
import { CanvasStage, type CanvasStageHandle } from '../components/CanvasStage';
import { ControlTray } from '../components/ControlTray';
import { NoteModal } from '../components/NoteModal';
import { QrModal } from '../components/QrModal';

export function RoomPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const clientId = useMemo(() => getClientId(), []);

  const [nickname, setNickname] = useState(() => getSavedNickname());
  const [tempName, setTempName] = useState('');
  const [room, setRoom] = useState<RoomData | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [ambientPreset, setAmbientPreset] = useState<AmbientPreset>(() => ambientSound.getPreset());
  const [ambientVolume, setAmbientVolume] = useState(() => ambientSound.getVolume());
  const [sfxEnabled, setSfxEnabled] = useState(() => ambientSound.isSfxEnabled());

  const [selectedNote, setSelectedNote] = useState<FloatingNote | null>(null);
  const [writingNote, setWritingNote] = useState(false);
  const [isExportingSnapshot, setIsExportingSnapshot] = useState(false);
  const [isArrangementLocked, setIsArrangementLocked] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  // PIN verification state
  const [pinVerified, setPinVerified] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const { canUndo, undoCount, pushUndo, popUndo } = useUndoHistory();
  const stageRef = useRef<CanvasStageHandle>(null);

  useEffect(() => {
    if (!roomId) return;
    let active = true;

    getRoomOnce(roomId).then(async (existing) => {
      if (!active) return;
      if (!existing) {
        await createRoom(roomId, 'aquarium', 'rimless_box');
      }
      setLoading(false);
    });

    const unsub = subscribeToRoom(roomId, (data) => {
      if (data) {
        setRoom(data);
        setPinVerified(isPinVerifiedLocally(roomId, data.meta?.pinHash));
        setLoading(false);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [roomId]);

  useEffect(() => {
    if (!roomId || !nickname) return;
    return registerPresence(roomId, {
      id: clientId,
      name: nickname,
      lastSeen: Date.now(),
    });
  }, [roomId, clientId, nickname]);

  useEffect(() => {
    return () => {
      ambientSound.dispose();
    };
  }, []);

  const isReadOnly = Boolean(room?.meta?.pinHash && !pinVerified);
  const containerStyle: ContainerStyle = room?.meta?.containerStyle || 'rimless_box';

  const itemsList = useMemo(() => {
    if (!room?.items) return [];
    return Object.values(room.items);
  }, [room?.items]);

  const notesList = useMemo(() => {
    if (!room?.notes) return [];
    return Object.values(room.notes);
  }, [room?.notes]);

  const tapsList = useMemo(() => {
    if (!room?.taps) return [];
    return Object.values(room.taps);
  }, [room?.taps]);

  const logsList = useMemo(() => {
    if (!room?.logs) return [];
    return Object.values(room.logs).sort((a, b) => b.createdAt - a.createdAt);
  }, [room?.logs]);

  const activeFriends = useMemo(() => {
    if (!room?.presence) return [];
    const cutoff = Date.now() - 50_000;
    return Object.values(room.presence).filter(
      (u) => u.id !== clientId && u.lastSeen > cutoff
    );
  }, [room?.presence, clientId]);

  const contributors = useMemo(() => {
    const names = new Set<string>();
    itemsList.forEach((it) => {
      if (it.ownerName) names.add(it.ownerName);
    });
    notesList.forEach((nt) => {
      if (nt.authorName) names.add(nt.authorName);
    });
    if (nickname) names.add(nickname);
    return Array.from(names);
  }, [itemsList, notesList, nickname]);

  const handleUndo = useCallback(async () => {
    if (isReadOnly || !roomId) return;
    const entry = popUndo();
    if (!entry) return;

    ambientSound.unlock();
    ambientSound.playPlaceSound('paper');

    for (const diff of entry.diffs) {
      if (diff.prev) {
        await upsertItem(roomId, diff.prev);
      } else {
        await deleteItem(roomId, diff.id);
      }
    }
  }, [isReadOnly, roomId, popUndo]);

  // Ctrl+Z / Cmd+Z keyboard shortcut for Undo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo]);

  const handleSaveNickname = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tempName.trim();
    if (!cleaned) return;
    setNickname(saveNickname(cleaned));
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room?.meta?.pinHash) return;
    const digest = await hashPin(pinInput);
    if (digest === room.meta.pinHash) {
      markPinVerifiedLocally(roomId, room.meta.pinHash);
      setPinVerified(true);
      setShowPinModal(false);
      setPinInput('');
      setPinError('');
    } else {
      setPinError('PIN tidak cocok. Coba periksa kembali.');
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleAddItem = async (catalogItem: CatalogItem) => {
    if (isReadOnly || !roomId || !nickname || !room) return;
    ambientSound.unlock();
    ambientSound.playPlaceSound(catalogItem.category === 'stone_wood' ? 'stone' : 'water');

    const id = `it_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const x = Number((0.25 + Math.random() * 0.5).toFixed(4));
    const initialY = Number((catalogItem.defaultY + (Math.random() - 0.5) * 0.04).toFixed(4));

    const settledY = resolveTerrariumDropY(
      { id, type: catalogItem.type, x, y: initialY },
      itemsList,
      room.theme,
      containerStyle
    );

    const newItem: PlacedItem = {
      id,
      type: catalogItem.type,
      category: catalogItem.category,
      x,
      y: settledY,
      flipped: Math.random() > 0.5,
      ownerId: clientId,
      ownerName: nickname,
      createdAt: Date.now(),
    };
    pushUndo([{ id: newItem.id, prev: null, next: newItem }]);
    await upsertItem(roomId, newItem);
    await appendFieldLog(roomId, `${nickname} menambahkan ${catalogItem.name}`);
  };

  const handleUpdateItem = async (updated: PlacedItem) => {
    if (isReadOnly || !roomId || !room) return;
    const prevSelf = itemsList.find((it) => it.id === updated.id) || null;
    const diffs: ItemDiff[] = [{ id: updated.id, prev: prevSelf, next: updated }];

    await upsertItem(roomId, updated);

    if (room.theme === 'terrarium') {
      const nextList = itemsList.map((it) => (it.id === updated.id ? updated : it));
      const cascaded = recomputeStackedItems(nextList, room.theme, containerStyle);
      for (const item of cascaded) {
        if (item.id !== updated.id) {
          const prevOther = itemsList.find((it) => it.id === item.id) || null;
          diffs.push({ id: item.id, prev: prevOther, next: item });
          await upsertItem(roomId, item);
        }
      }
    }

    pushUndo(diffs);
  };

  const handleDeleteItem = async (itemId: string) => {
    if (isReadOnly || !roomId || !room) return;
    const prevSelf = itemsList.find((it) => it.id === itemId) || null;
    const diffs: ItemDiff[] = [{ id: itemId, prev: prevSelf, next: null }];

    await deleteItem(roomId, itemId);

    if (room.theme === 'terrarium') {
      const remaining = itemsList.filter((it) => it.id !== itemId);
      const cascaded = recomputeStackedItems(remaining, room.theme, containerStyle);
      for (const item of cascaded) {
        const prevOther = itemsList.find((it) => it.id === item.id) || null;
        diffs.push({ id: item.id, prev: prevOther, next: item });
        await upsertItem(roomId, item);
      }
    }

    pushUndo(diffs);
  };

  const handleRenamePet = async (item: PlacedItem, petName: string) => {
    if (isReadOnly || !roomId || !nickname) return;
    const cat = getCatalogItem(item.type);
    const nextItem: PlacedItem = { ...item, petName: petName || undefined };
    pushUndo([{ id: item.id, prev: item, next: nextItem }]);
    await upsertItem(roomId, nextItem);
    if (petName) {
      await appendFieldLog(
        roomId,
        `${nickname} menamai ${cat?.name ?? 'makhluk'}: "${petName}"`
      );
    }
  };

  const handleAddNote = async (text: string, noteStyle: NoteStyle, unlockAt?: number) => {
    if (isReadOnly || !roomId || !nickname || !room) return;
    ambientSound.unlock();
    ambientSound.playPlaceSound('paper');
    const isAquarium = room.theme === 'aquarium';
    const note: FloatingNote = {
      id: `nt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      text,
      noteStyle,
      ...(unlockAt ? { unlockAt } : {}),
      authorId: clientId,
      authorName: nickname,
      x: Number((0.18 + Math.random() * 0.64).toFixed(4)),
      y: isAquarium
        ? Number((0.16 + Math.random() * 0.08).toFixed(4))
        : Number((0.72 + Math.random() * 0.08).toFixed(4)),
      createdAt: Date.now(),
    };
    await addFloatingNote(roomId, note);
    await appendFieldLog(
      roomId,
      unlockAt
        ? `${nickname} menyegel kapsul waktu baru`
        : `${nickname} menitipkan catatan baru`
    );
  };

  const handleDeleteNote = async (noteId: string) => {
    if (isReadOnly || !roomId) return;
    await deleteFloatingNote(roomId, noteId);
  };

  const handleChangeLighting = async (mode: LightingMode) => {
    if (isReadOnly || !roomId) return;
    await updateRoomLighting(roomId, mode);
  };

  const handleChangeContainerStyle = async (style: ContainerStyle) => {
    if (isReadOnly || !roomId) return;
    await updateContainerStyle(roomId, style);
  };

  const handleChangeAmbientPreset = (preset: AmbientPreset) => {
    ambientSound.unlock();
    ambientSound.setPreset(preset);
    setAmbientPreset(preset);
  };

  const handleChangeAmbientVolume = (vol: number) => {
    ambientSound.unlock();
    ambientSound.setVolume(vol);
    setAmbientVolume(vol);
  };

  const handleToggleSfx = () => {
    ambientSound.unlock();
    const next = !sfxEnabled;
    ambientSound.setSfxEnabled(next);
    setSfxEnabled(next);
  };

  const handleCareAction = () => {
    if (!room || !stageRef.current) return;
    if (room.theme === 'aquarium') {
      stageRef.current.triggerFeedFish();
    } else {
      stageRef.current.triggerMistGlass();
    }
  };

  const handleCursorMove = useCallback(
    (x: number, y: number) => {
      if (!roomId || !nickname || isReadOnly) return;
      updatePresenceCursor(roomId, clientId, x, y).catch(() => {});
    },
    [roomId, clientId, nickname, isReadOnly]
  );

  const handleGlassDoubleTap = useCallback(
    (x: number, y: number) => {
      if (!roomId) return;
      sendGlassTap(roomId, {
        id: `tap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        x: Number(x.toFixed(3)),
        y: Number(y.toFixed(3)),
        senderId: clientId,
        createdAt: Date.now(),
      }).catch(() => {});
    },
    [roomId, clientId]
  );

  const handleSnapshot = async () => {
    if (isExportingSnapshot || !stageRef.current) return;
    setIsExportingSnapshot(true);
    try {
      await stageRef.current.captureSnapshot({
        roomId,
        authors: contributors,
      });
    } finally {
      window.setTimeout(() => setIsExportingSnapshot(false), 350);
    }
  };

  const roomTitle = formatRoomTitle(roomId);

  if (loading || !room) {
    return (
      <div className="washi-paper flex h-dvh w-screen items-center justify-center text-[#6C5E50]">
        <p className="font-mono text-xs uppercase tracking-widest">Membuka ruang kaca...</p>
      </div>
    );
  }

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#F4EFE6]">
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-3 pt-2.5 sm:px-6">
        <div className="washi-card pointer-events-auto flex items-center gap-2 rounded-sm px-2.5 py-1">
          <Link
            to="/"
            title="Kembali ke beranda"
            className="rounded-sm p-1 text-[#6C5E50] transition hover:bg-[#3A322A]/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
          <span className="font-serif text-xs font-medium text-[#3A322A] sm:text-sm">
            {roomTitle}
          </span>
          <span className="hidden border-l border-[#3A322A]/20 pl-2 font-mono text-[10px] uppercase text-[#6C5E50] sm:inline">
            {room.theme === 'aquarium' ? 'AQUA' : 'TERRA'}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {activeFriends.length > 0 && (
            <div className="washi-card hidden items-center gap-1.5 rounded-sm px-2.5 py-1 font-mono text-[11px] text-[#4E6856] sm:flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#4E6856]" />
              <span className="max-w-[120px] truncate">
                {activeFriends.map((f) => f.name).join(', ')}
              </span>
            </div>
          )}

          {!isReadOnly && canUndo && (
            <button
              type="button"
              onClick={handleUndo}
              title={`Urungkan (${undoCount}) • Ctrl+Z`}
              className="washi-card letterpress-btn flex items-center gap-1 rounded-sm px-2 py-1 font-mono text-[11px] text-[#3A322A]"
            >
              <Undo2 className="h-3.5 w-3.5 text-[#4E6856]" />
              <span className="hidden sm:inline">Undo</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            title="Tampilkan Kartu QR"
            className="washi-card letterpress-btn flex items-center gap-1 rounded-sm px-2 py-1 font-mono text-[11px] text-[#3A322A]"
          >
            <QrCode className="h-3.5 w-3.5 text-[#6C5E50]" />
            <span className="hidden md:inline">Kartu QR</span>
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="washi-card letterpress-btn flex items-center gap-1.5 rounded-sm px-2.5 py-1 font-mono text-[11px] text-[#3A322A]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#4E6856]" />
                <span className="text-[#4E6856]">Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#B86545]" />
                <span>Salin Tautan</span>
              </>
            )}
          </button>
        </div>
      </header>

      <CanvasStage
        ref={stageRef}
        theme={room.theme}
        containerStyle={containerStyle}
        lighting={room.lighting || 'auto'}
        items={itemsList}
        notes={notesList}
        remoteUsers={activeFriends}
        taps={tapsList}
        currentUserId={clientId}
        isArrangementLocked={isArrangementLocked}
        isReadOnly={isReadOnly}
        onToggleArrangementLock={() => setIsArrangementLocked((v) => !v)}
        onUpdateItem={handleUpdateItem}
        onDeleteItem={handleDeleteItem}
        onRenamePet={handleRenamePet}
        onSelectNote={(note) => setSelectedNote(note)}
        onCursorMove={handleCursorMove}
        onGlassDoubleTap={handleGlassDoubleTap}
      />

      {isReadOnly ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-3">
          <button
            type="button"
            onClick={() => setShowPinModal(true)}
            className="washi-card letterpress-btn pointer-events-auto flex items-center gap-2 rounded-sm bg-[#F8F4EC] px-4 py-2 font-mono text-xs text-[#3A322A]"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#9E3D36]" />
            <span>Mode Mengintip • Masukkan PIN untuk Membuka Akses Penuh</span>
          </button>
        </div>
      ) : (
        <ControlTray
          theme={room.theme}
          containerStyle={containerStyle}
          lighting={room.lighting || 'auto'}
          ambientPreset={ambientPreset}
          ambientVolume={ambientVolume}
          sfxEnabled={sfxEnabled}
          isExportingSnapshot={isExportingSnapshot}
          logs={logsList}
          onAddItem={handleAddItem}
          onOpenWriteNote={() => setWritingNote(true)}
          onChangeLighting={handleChangeLighting}
          onChangeContainerStyle={handleChangeContainerStyle}
          onChangeAmbientPreset={handleChangeAmbientPreset}
          onChangeAmbientVolume={handleChangeAmbientVolume}
          onToggleSfx={handleToggleSfx}
          onCareAction={handleCareAction}
          onSnapshot={handleSnapshot}
        />
      )}

      {selectedNote && (
        <NoteModal
          mode="read"
          note={selectedNote}
          theme={room.theme}
          currentUserId={clientId}
          isRoomPinLocked={isReadOnly}
          onRequestUnlockPin={() => setShowPinModal(true)}
          onClose={() => setSelectedNote(null)}
          onDelete={handleDeleteNote}
        />
      )}

      {writingNote && !isReadOnly && (
        <NoteModal
          mode="write"
          theme={room.theme}
          authorName={nickname || 'Tamu'}
          onClose={() => setWritingNote(false)}
          onSubmit={handleAddNote}
        />
      )}

      {showQrModal && (
        <QrModal
          url={window.location.href}
          roomTitle={roomTitle}
          onClose={() => setShowQrModal(false)}
        />
      )}

      {showPinModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3A322A]/35 p-4"
          onClick={() => setShowPinModal(false)}
        >
          <form
            onSubmit={handleVerifyPin}
            onClick={(e) => e.stopPropagation()}
            className="washi-card w-full max-w-xs rounded-sm p-6 text-left"
          >
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9E3D36]">
              KODE RAHASIA RUANG
            </p>
            <h2 className="mt-1 font-serif text-lg font-medium text-[#3A322A]">
              Masukkan 4-Digit PIN
            </h2>
            <p className="mt-1 font-[family-name:var(--font-note)] text-xs text-[#6C5E50]">
              Buka akses penuh untuk menata spesimen dan membaca catatan.
            </p>
            <input
              autoFocus
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) => {
                const raw = e.target.value;
                if (/\D/.test(raw)) {
                  setPinError('Harap isi PIN dengan angka (0–9).');
                } else {
                  setPinError('');
                }
                setPinInput(raw.replace(/\D/g, '').slice(0, 4));
              }}
              placeholder="••••"
              className="mt-4 w-full rounded-sm border border-[#3A322A]/25 bg-[#F4EFE6] px-3 py-2 text-center font-mono text-lg tracking-[0.4em] text-[#3A322A] focus:border-[#4E6856] focus:outline-none"
            />
            {pinError && <p className="mt-2 font-mono text-[10px] text-[#9E3D36]">{pinError}</p>}
            <button
              type="submit"
              disabled={pinInput.length !== 4}
              className="letterpress-btn mt-3 w-full rounded-sm bg-[#4E6856] py-2 font-mono text-xs uppercase tracking-wider text-[#F4EFE6] disabled:opacity-45"
            >
              Buka Akses Penuh
            </button>
          </form>
        </div>
      )}

      {!nickname && !isReadOnly && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3A322A]/35 p-4">
          <form
            onSubmit={handleSaveNickname}
            className="washi-card w-full max-w-xs rounded-sm p-6 text-left"
          >
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#B86545]">
              REGISTRASI TAMU
            </p>
            <h2 className="mt-1 font-serif text-lg font-medium text-[#3A322A]">
              Selamat Datang
            </h2>
            <p className="mt-1 font-[family-name:var(--font-note)] text-xs text-[#6C5E50]">
              Isi nama panggilanmu sebelum menata ruang bersama.
            </p>
            <input
              autoFocus
              type="text"
              maxLength={24}
              value={tempName}
              onChange={(e) => setTempName(e.target.value)}
              placeholder="Nama panggilan..."
              className="mt-4 w-full rounded-sm border border-[#3A322A]/25 bg-[#F4EFE6] px-3 py-2 font-serif text-sm text-[#3A322A] focus:border-[#4E6856] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!tempName.trim()}
              className="letterpress-btn mt-3 w-full rounded-sm bg-[#4E6856] py-2 font-mono text-xs uppercase tracking-wider text-[#F4EFE6] disabled:opacity-45"
            >
              Masuk ke Ruang
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
