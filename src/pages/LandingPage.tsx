import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Droplets, Sprout } from 'lucide-react';
import type { ContainerStyle, RoomTheme } from '../types/terrarium';
import { createRoom, isFirebaseConfigured } from '../lib/firebase';
import { generatePoeticSlug, getSavedNickname, saveNickname } from '../utils/identity';
import { hashPin, markPinVerifiedLocally } from '../utils/crypto';

const CONTAINER_OPTIONS: { id: ContainerStyle; label: string }[] = [
  { id: 'rimless_box', label: 'Kotak Kaca' },
  { id: 'apothecary_jar', label: 'Toples Tinggi' },
  { id: 'suiban_bowl', label: 'Pot Suiban' },
];

export function LandingPage() {
  const navigate = useNavigate();
  const [nickname, setNickname] = useState(() => getSavedNickname());
  const [theme, setTheme] = useState<RoomTheme>('aquarium');
  const [containerStyle, setContainerStyle] = useState<ContainerStyle>('rimless_box');
  const [pin, setPin] = useState('');
  const [pinHint, setPinHint] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = nickname.trim();
    if (!cleanedName) {
      setError('Tuliskan nama panggilan singkat terlebih dahulu.');
      return;
    }

    const cleanedPin = pin.replace(/\D/g, '');
    if (cleanedPin.length > 0 && cleanedPin.length !== 4) {
      setError('PIN harus terdiri dari 4 digit angka (atau kosongkan jika terbuka).');
      return;
    }

    setError('');
    setCreating(true);
    try {
      saveNickname(cleanedName);
      const slug = generatePoeticSlug();
      const pinHash = cleanedPin.length === 4 ? await hashPin(cleanedPin) : undefined;
      await createRoom(slug, theme, containerStyle, pinHash);
      if (pinHash) {
        markPinVerifiedLocally(slug, pinHash);
      }
      navigate(`/r/${slug}`);
    } catch {
      setError('Gagal membuat ruang. Periksa koneksi atau konfigurasi Firebase.');
      setCreating(false);
    }
  };

  const todayLabel = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="washi-paper flex min-h-dvh flex-col items-center justify-center px-4 py-10 text-[#3A322A]">
      <main className="washi-card relative w-full max-w-md rounded-sm p-7 sm:p-10">
        <div className="flex items-center justify-between border-b border-[#3A322A]/18 pb-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[#6C5E50]">
          <span>JURNAL NO. 01</span>
          <span>{todayLabel}</span>
        </div>

        <div className="mt-6">
          <h1 className="font-serif text-4xl font-medium tracking-tight text-[#3A322A]">
            Shared Terrarium
          </h1>
          <p className="mt-2.5 font-[family-name:var(--font-note)] text-sm italic leading-relaxed text-[#6C5E50]">
            Sebuah ruang tenang untuk menata akuarium atau terarium bonsai bersama teman. Tanpa
            skor, tanpa penghitung waktu, dan tanpa perlu masuk akun.
          </p>
        </div>

        <form onSubmit={handleCreate} className="mt-7 space-y-5 border-t border-[#3A322A]/15 pt-6">
          <div>
            <label
              htmlFor="nickname"
              className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#6C5E50]"
            >
              Nama Pengamat / Penulis
            </label>
            <input
              id="nickname"
              type="text"
              maxLength={24}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Misal: Senja, Raka, atau Ibu"
              className="mt-1.5 w-full rounded-sm border border-[#3A322A]/25 bg-[#F4EFE6] px-3 py-2 font-serif text-sm text-[#3A322A] placeholder:text-[#6C5E50]/45 focus:border-[#4E6856] focus:outline-none"
            />
          </div>

          <div>
            <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#6C5E50]">
              Ekosistem Awal
            </span>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTheme('aquarium')}
                className={`letterpress-btn flex flex-col items-start rounded-sm p-3 text-left ${
                  theme === 'aquarium' ? 'bg-[#93B9BC]/28' : 'bg-[#F4EFE6]'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <Droplets
                    className={`h-4 w-4 ${
                      theme === 'aquarium' ? 'text-[#3F6F75]' : 'text-[#6C5E50]'
                    }`}
                  />
                  <span className="font-mono text-[9px] text-[#6C5E50]">AQUA</span>
                </div>
                <span className="mt-2 font-serif text-sm font-medium text-[#3A322A]">
                  Akuarium Kaca
                </span>
                <span className="mt-0.5 font-mono text-[10px] text-[#6C5E50]">
                  Air &amp; ikan berenang
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTheme('terrarium')}
                className={`letterpress-btn flex flex-col items-start rounded-sm p-3 text-left ${
                  theme === 'terrarium' ? 'bg-[#4E6856]/18' : 'bg-[#F4EFE6]'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <Sprout
                    className={`h-4 w-4 ${
                      theme === 'terrarium' ? 'text-[#4E6856]' : 'text-[#6C5E50]'
                    }`}
                  />
                  <span className="font-mono text-[9px] text-[#6C5E50]">TERRA</span>
                </div>
                <span className="mt-2 font-serif text-sm font-medium text-[#3A322A]">
                  Terarium Bonsai
                </span>
                <span className="mt-0.5 font-mono text-[10px] text-[#6C5E50]">
                  Tumpukan batu &amp; lumut
                </span>
              </button>
            </div>
          </div>

          <div>
            <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#6C5E50]">
              Bentuk Wadah Kaca
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {CONTAINER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setContainerStyle(opt.id)}
                  className={`letterpress-btn rounded-sm px-2 py-1.5 font-mono text-[10px] ${
                    containerStyle === opt.id
                      ? 'bg-[#B86545] text-[#F4EFE6]'
                      : 'bg-[#F4EFE6] text-[#3A322A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="room-pin"
              className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#6C5E50]"
            >
              Lindungi dengan 4-Digit PIN (Opsional)
            </label>
            <input
              id="room-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pin}
              onChange={(e) => {
                const raw = e.target.value;
                if (/\D/.test(raw)) {
                  setPinHint('Harap isi PIN dengan angka (0–9).');
                } else {
                  setPinHint('');
                }
                setPin(raw.replace(/\D/g, '').slice(0, 4));
              }}
              placeholder="Kosongkan jika ruang terbuka"
              className="mt-1.5 w-full rounded-sm border border-[#3A322A]/25 bg-[#F4EFE6] px-3 py-2 font-mono text-sm tracking-[0.25em] text-[#3A322A] placeholder:tracking-normal placeholder:font-serif placeholder:text-[#6C5E50]/45 focus:border-[#4E6856] focus:outline-none"
            />
            {pinHint && <p className="mt-1 font-mono text-[10px] text-[#9E3D36]">{pinHint}</p>}
          </div>

          {error && <p className="font-mono text-[11px] text-[#9E3D36]">{error}</p>}

          <button
            type="submit"
            disabled={creating}
            className="letterpress-btn w-full rounded-sm bg-[#4E6856] py-2.5 font-mono text-xs uppercase tracking-[0.16em] text-[#F4EFE6] hover:bg-[#3B5142] disabled:opacity-60"
          >
            {creating ? 'MENYIAPKAN WADAH...' : 'Buat Ruang Baru'}
          </button>
        </form>

        {!isFirebaseConfigured && (
          <p className="mt-5 border-t border-[#3A322A]/15 pt-3 font-mono text-[10px] leading-relaxed text-[#6C5E50]">
            Mode lokal aktif (<code className="text-[#B86545]">VITE_FIREBASE_*</code> belum diisi).
            Sinkronisasi berjalan antar-tab pada perangkat ini.
          </p>
        )}
      </main>
    </div>
  );
}
