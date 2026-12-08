import { useEffect, useState } from 'react';
import { Lock, Trash2, X } from 'lucide-react';
import type { FloatingNote, NoteStyle, RoomTheme } from '../types/terrarium';

interface ReadNoteModalProps {
  mode: 'read';
  note: FloatingNote;
  theme: RoomTheme;
  currentUserId: string;
  isRoomPinLocked?: boolean;
  onRequestUnlockPin?: () => void;
  onClose: () => void;
  onDelete: (noteId: string) => void;
}

interface WriteNoteModalProps {
  mode: 'write';
  theme: RoomTheme;
  authorName: string;
  onClose: () => void;
  onSubmit: (text: string, noteStyle: NoteStyle, unlockAt?: number) => void;
}

type NoteModalProps = ReadNoteModalProps | WriteNoteModalProps;

const NOTE_STYLES: { id: NoteStyle; label: string; sub: string }[] = [
  { id: 'bottle', label: 'Botol Kaca', sub: 'Gabus klasik' },
  { id: 'scroll', label: 'Gulungan Pita', sub: 'Perkamen rami' },
  { id: 'origami', label: 'Perahu / Lentera', sub: 'Lipatan washi' },
];

const STYLE_TITLES: Record<NoteStyle, string> = {
  bottle: 'CATATAN BOTOL KACA',
  scroll: 'GULUNGAN PERKAMEN PITA',
  origami: 'LIPATAN KERTAS WASHI',
};

type LockChoice = '6h' | 'tomorrow_7am' | 'custom';

function computeUnlockTimestamp(choice: LockChoice, customStr: string): number | undefined {
  const now = new Date();
  if (choice === '6h') {
    return now.getTime() + 6 * 3600 * 1000;
  }
  if (choice === 'tomorrow_7am') {
    const tmr = new Date(now);
    tmr.setDate(tmr.getDate() + 1);
    tmr.setHours(7, 0, 0, 0);
    return tmr.getTime();
  }
  if (choice === 'custom' && customStr) {
    const parsed = new Date(customStr).getTime();
    if (!Number.isNaN(parsed) && parsed > Date.now()) {
      return parsed;
    }
  }
  return undefined;
}

function formatCountdown(msRemaining: number): string {
  const totalMin = Math.max(1, Math.ceil(msRemaining / 60000));
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin % (60 * 24)) / 60);
  const mins = totalMin % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} hari`);
  if (hours > 0) parts.push(`${hours} jam`);
  if (mins > 0 && days === 0) parts.push(`${mins} menit`);
  return parts.join(' ');
}

export function NoteModal(props: NoteModalProps) {
  const [text, setText] = useState('');
  const [noteStyle, setNoteStyle] = useState<NoteStyle>('bottle');
  const [isTimeLocked, setIsTimeLocked] = useState(false);
  const [lockChoice, setLockChoice] = useState<LockChoice>('6h');
  const [customDateTime, setCustomDateTime] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    if (props.mode !== 'read' || !props.note.unlockAt) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, [props]);

  if (props.mode === 'read') {
    const { note, currentUserId, isRoomPinLocked, onRequestUnlockPin, onClose, onDelete } = props;
    const style = note.noteStyle || 'bottle';
    const isLocked = Boolean(note.unlockAt && nowTick < note.unlockAt);
    const formattedTime = new Date(note.createdAt).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

    const unlockStr = note.unlockAt
      ? new Date(note.unlockAt).toLocaleString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#3A322A]/35 p-4"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={`washi-card relative w-full max-w-sm rounded-sm p-6 ${
            style === 'scroll' ? 'border-l-4 border-l-[#9E3D36]' : ''
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup catatan"
            className="absolute right-3.5 top-3.5 rounded-sm p-1 text-[#6C5E50] transition hover:bg-[#3A322A]/10"
          >
            <X className="h-4 w-4" />
          </button>

          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B86545]">
            {isLocked ? 'KAPSUL WAKTU TERSEGEL' : STYLE_TITLES[style]}
          </p>

          {isRoomPinLocked ? (
            <div className="mt-4 rounded-sm border border-[#3A322A]/20 bg-[#F4EFE6] p-4 text-center">
              <Lock className="mx-auto h-5 w-5 text-[#B86545]" />
              <p className="mt-2 font-serif text-sm text-[#3A322A]">
                Isi catatan disembunyikan dalam Mode Mengintip.
              </p>
              {onRequestUnlockPin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestUnlockPin();
                  }}
                  className="letterpress-btn mt-3 rounded-sm bg-[#4E6856] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#F4EFE6]"
                >
                  Masukkan PIN
                </button>
              )}
            </div>
          ) : isLocked && note.unlockAt ? (
            <div className="mt-4 rounded-sm border border-[#9E3D36]/25 bg-[#F4EFE6] p-4 text-center">
              <Lock className="mx-auto h-5 w-5 text-[#9E3D36]" />
              <p className="mt-2 font-serif text-sm text-[#3A322A]">
                Baru dapat dibuka pada <span className="font-medium">{unlockStr}</span>
              </p>
              <p className="mt-1 font-mono text-[11px] text-[#6C5E50]">
                Sekitar {formatCountdown(note.unlockAt - nowTick)} lagi
              </p>
            </div>
          ) : (
            <p className="mt-3 font-[family-name:var(--font-note)] text-lg leading-relaxed text-[#3A322A] whitespace-pre-wrap">
              “{note.text}”
            </p>
          )}

          <div className="mt-6 flex items-center justify-between border-t border-[#3A322A]/15 pt-3 font-mono text-[11px] text-[#6C5E50]">
            <div>
              <span className="font-medium text-[#3A322A]">{note.authorName}</span>
              <span className="mx-1.5">•</span>
              <span>{formattedTime}</span>
            </div>

            {note.authorId === currentUserId && !isRoomPinLocked && (
              <button
                type="button"
                onClick={() => {
                  onDelete(note.id);
                  onClose();
                }}
                className="flex items-center gap-1 rounded-sm px-2 py-0.5 text-[#9E3D36] transition hover:bg-[#9E3D36]/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Hapus</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const { authorName, onClose, onSubmit } = props;
  const remaining = 140 - text.length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    const unlockAt = isTimeLocked
      ? computeUnlockTimestamp(lockChoice, customDateTime)
      : undefined;
    onSubmit(trimmed.slice(0, 140), noteStyle, unlockAt);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3A322A]/35 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="washi-card relative w-full max-w-md rounded-sm p-6"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute right-3.5 top-3.5 rounded-sm p-1 text-[#6C5E50] transition hover:bg-[#3A322A]/10"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#6C5E50]">
          ENTRI CATATAN • {authorName}
        </p>
        <h3 className="mt-1 font-serif text-xl font-medium text-[#3A322A]">
          Tinggalkan Pesan di Wadah
        </h3>

        <div className="mt-4">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#6C5E50]">
            Pilih Wadah Pesan
          </span>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {NOTE_STYLES.map((st) => {
              const active = noteStyle === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setNoteStyle(st.id)}
                  className={`letterpress-btn flex flex-col items-start rounded-sm px-2.5 py-2 text-left ${
                    active ? 'bg-[#4E6856] text-[#F4EFE6]' : 'bg-[#F4EFE6] text-[#3A322A]'
                  }`}
                >
                  <span className="font-serif text-xs font-medium">{st.label}</span>
                  <span
                    className={`mt-0.5 font-mono text-[9px] ${
                      active ? 'text-[#F4EFE6]/80' : 'text-[#6C5E50]'
                    }`}
                  >
                    {st.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <textarea
          autoFocus
          maxLength={140}
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tulis pesan singkat yang tenang..."
          className="mt-4 w-full resize-none rounded-sm border border-[#3A322A]/25 bg-[#F4EFE6] p-3 font-[family-name:var(--font-note)] text-sm leading-relaxed text-[#3A322A] placeholder:text-[#6C5E50]/50 focus:border-[#4E6856] focus:outline-none"
        />

        {/* Optional Time-Locked Capsule */}
        <div className="mt-3 border-t border-[#3A322A]/15 pt-3">
          <label className="flex cursor-pointer items-center gap-2 font-mono text-[11px] text-[#3A322A]">
            <input
              type="checkbox"
              checked={isTimeLocked}
              onChange={(e) => setIsTimeLocked(e.target.checked)}
              className="accent-[#9E3D36]"
            />
            <Lock className="h-3.5 w-3.5 text-[#9E3D36]" />
            <span>Kunci sebagai Kapsul Waktu</span>
          </label>

          {isTimeLocked && (
            <div className="mt-2 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: '6h' as const, label: '6 jam lagi' },
                  { id: 'tomorrow_7am' as const, label: 'Besok 07:00' },
                  { id: 'custom' as const, label: 'Pilih waktu' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLockChoice(opt.id)}
                    className={`rounded-sm border px-2 py-1 font-mono text-[10px] ${
                      lockChoice === opt.id
                        ? 'border-[#9E3D36] bg-[#9E3D36] text-[#F4EFE6]'
                        : 'border-[#3A322A]/25 bg-[#F4EFE6] text-[#3A322A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {lockChoice === 'custom' && (
                <input
                  type="datetime-local"
                  value={customDateTime}
                  onChange={(e) => setCustomDateTime(e.target.value)}
                  className="w-full rounded-sm border border-[#3A322A]/25 bg-[#F4EFE6] px-2.5 py-1.5 font-mono text-xs text-[#3A322A]"
                />
              )}
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="font-mono text-[11px] text-[#6C5E50]">
            {remaining} / 140 KARAKTER
          </span>
          <button
            type="submit"
            disabled={!text.trim()}
            className="letterpress-btn rounded-sm bg-[#4E6856] px-4 py-1.5 font-mono text-xs uppercase tracking-wider text-[#F4EFE6] disabled:opacity-45"
          >
            {isTimeLocked ? 'Segel Kapsul' : 'Taruh Catatan'}
          </button>
        </div>
      </form>
    </div>
  );
}
