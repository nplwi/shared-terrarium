import { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Clock,
  Droplets,
  Feather,
  Moon,
  Sparkles,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CatalogItem,
  ContainerStyle,
  FieldLogEntry,
  ItemCategory,
  LightingMode,
  RoomTheme,
} from '../types/terrarium';
import type { AmbientPreset } from '../utils/ambientSound';
import { getCatalogForTheme } from '../data/catalog';

interface ControlTrayProps {
  theme: RoomTheme;
  containerStyle: ContainerStyle;
  lighting: LightingMode;
  ambientPreset: AmbientPreset;
  ambientVolume: number;
  sfxEnabled: boolean;
  isExportingSnapshot?: boolean;
  logs: FieldLogEntry[];
  onAddItem: (item: CatalogItem) => void;
  onOpenWriteNote: () => void;
  onChangeLighting: (mode: LightingMode) => void;
  onChangeContainerStyle: (style: ContainerStyle) => void;
  onChangeAmbientPreset: (preset: AmbientPreset) => void;
  onChangeAmbientVolume: (volume: number) => void;
  onToggleSfx: () => void;
  onCareAction: () => void;
  onSnapshot: () => void;
}

type TrayTab = ItemCategory | 'note' | 'logs';

const TABS: { id: TrayTab; code: string; label: string }[] = [
  { id: 'stone_wood', code: 'I', label: 'Batu & Hardscape' },
  { id: 'plant', code: 'II', label: 'Tanaman & Flora' },
  { id: 'creature', code: 'III', label: 'Hewan & Fauna' },
  { id: 'note', code: 'IV', label: 'Tulis Catatan' },
  { id: 'logs', code: 'V', label: 'Arsip' },
];

const AMBIENT_PRESETS: { id: AmbientPreset; label: string }[] = [
  { id: 'off', label: 'Hening' },
  { id: 'aquarium', label: 'Gelembung' },
  { id: 'terrarium_rain', label: 'Hujan' },
  { id: 'night_garden', label: 'Jangkrik' },
];

const CONTAINER_STYLES: { id: ContainerStyle; label: string }[] = [
  { id: 'rimless_box', label: 'Kotak' },
  { id: 'apothecary_jar', label: 'Toples' },
  { id: 'suiban_bowl', label: 'Suiban' },
];

const LIGHTING_ORDER: LightingMode[] = ['auto', 'day', 'dusk', 'night'];

const LIGHTING_LABELS: Record<LightingMode, { label: string; icon: typeof Sun }> = {
  auto: { label: 'Otomatis', icon: Clock },
  day: { label: 'Siang', icon: Sun },
  dusk: { label: 'Senja', icon: Sunset },
  night: { label: 'Malam', icon: Moon },
};

export function ControlTray({
  theme,
  containerStyle,
  lighting,
  ambientPreset,
  ambientVolume,
  sfxEnabled,
  isExportingSnapshot = false,
  logs,
  onAddItem,
  onOpenWriteNote,
  onChangeLighting,
  onChangeContainerStyle,
  onChangeAmbientPreset,
  onChangeAmbientVolume,
  onToggleSfx,
  onCareAction,
  onSnapshot,
}: ControlTrayProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<TrayTab>('stone_wood');

  const cycleLighting = () => {
    const idx = LIGHTING_ORDER.indexOf(lighting);
    const next = LIGHTING_ORDER[(idx + 1) % LIGHTING_ORDER.length];
    onChangeLighting(next);
  };

  const LightingIcon = LIGHTING_LABELS[lighting].icon;
  const items =
    activeTab !== 'note' && activeTab !== 'logs' ? getCatalogForTheme(theme, activeTab) : [];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center px-3 pb-2.5">
      {/* Collapsed compact Collector's Tab when drawer is closed */}
      {!isOpen && (
        <div className="washi-card pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-sm px-2 py-1">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="letterpress-btn flex items-center gap-1.5 rounded-sm bg-[#4E6856] px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-[#F4EFE6]"
          >
            <ChevronUp className="h-3.5 w-3.5" />
            <span>Laci Kolektor</span>
          </button>

          <button
            type="button"
            onClick={onCareAction}
            title={theme === 'aquarium' ? 'Tabur Pakan Ikan' : 'Semprot Embun Kaca'}
            className="flex items-center gap-1 rounded-sm px-2 py-1 font-mono text-[11px] text-[#4E6856] transition hover:bg-[#4E6856]/10"
          >
            {theme === 'aquarium' ? (
              <Sparkles className="h-3.5 w-3.5" />
            ) : (
              <Droplets className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {theme === 'aquarium' ? 'Tabur Pakan' : 'Semprot Embun'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenWriteNote}
            title="Tulis Catatan"
            className="flex items-center gap-1 rounded-sm px-2 py-1 font-mono text-[11px] text-[#3A322A] transition hover:bg-[#3A322A]/8"
          >
            <Feather className="h-3.5 w-3.5 text-[#B86545]" />
            <span className="hidden sm:inline">Catatan</span>
          </button>

          <button
            type="button"
            onClick={cycleLighting}
            title={`Pencahayaan: ${LIGHTING_LABELS[lighting].label}`}
            className="flex items-center gap-1 rounded-sm px-2 py-1 font-mono text-[11px] text-[#6C5E50] transition hover:bg-[#3A322A]/8"
          >
            <LightingIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{LIGHTING_LABELS[lighting].label}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSfx}
            title={sfxEnabled ? 'Matikan efek suara' : 'Nyalakan efek suara'}
            className="rounded-sm p-1 text-[#6C5E50] transition hover:bg-[#3A322A]/8"
          >
            {sfxEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            disabled={isExportingSnapshot}
            onClick={onSnapshot}
            title="Simpan Kenangan (Kartu Pos PNG)"
            className="flex items-center gap-1 rounded-sm px-2 py-1 font-mono text-[11px] text-[#3A322A] transition hover:bg-[#3A322A]/8 disabled:opacity-50"
          >
            <Camera className="h-3.5 w-3.5 text-[#B86545]" />
            <span className="hidden sm:inline">
              {isExportingSnapshot ? 'Menyimpan kartu pos...' : 'Simpan Kenangan'}
            </span>
          </button>
        </div>
      )}

      {/* Expanded Collector's Wooden Drawer with Herbarium Index Tabs */}
      {isOpen && (
        <div className="pointer-events-auto w-full max-w-3xl">
          <div className="no-scrollbar flex items-end gap-1 overflow-x-auto px-2">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === 'note') {
                      onOpenWriteNote();
                    } else {
                      setActiveTab(tab.id);
                    }
                  }}
                  className={`flex shrink-0 items-center gap-1.5 rounded-t-sm border border-b-0 px-3 py-1.5 text-xs transition ${
                    active
                      ? 'border-[#3A322A]/28 bg-[#EFE8DA] font-medium text-[#3A322A]'
                      : 'border-[#3A322A]/16 bg-[#E5DDD0]/80 text-[#6C5E50] hover:bg-[#EFE8DA]/90'
                  }`}
                >
                  <span className="font-mono text-[10px] text-[#B86545]">{tab.code}.</span>
                  <span className="font-serif">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="wooden-drawer rounded-b-sm rounded-tr-sm p-3">
            {/* Drawer sub-header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3A322A]/15 pb-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#6C5E50]">
                  {activeTab === 'logs'
                    ? `ARSIP RUANG • ${logs.length} ENTRI`
                    : `${theme === 'aquarium' ? 'AKUARIUM' : 'TERARIUM'} • ${items.length} SPESIMEN`}
                </span>
                <button
                  type="button"
                  onClick={onCareAction}
                  className="flex items-center gap-1 rounded-sm border border-[#4E6856]/40 bg-[#4E6856]/10 px-2 py-0.5 font-mono text-[10px] text-[#3B5142] transition hover:bg-[#4E6856]/20"
                >
                  {theme === 'aquarium' ? (
                    <Sparkles className="h-3 w-3" />
                  ) : (
                    <Droplets className="h-3 w-3" />
                  )}
                  <span>{theme === 'aquarium' ? 'Tabur Pakan' : 'Semprot Embun'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={cycleLighting}
                  title={`Siklus cahaya: ${LIGHTING_LABELS[lighting].label}`}
                  className="flex items-center gap-1 rounded-sm px-2 py-1 font-mono text-[10px] uppercase text-[#6C5E50] transition hover:bg-[#3A322A]/8"
                >
                  <LightingIcon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{LIGHTING_LABELS[lighting].label}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleSfx}
                  title={sfxEnabled ? 'Efek suara aktif' : 'Efek suara nonaktif'}
                  className="flex items-center gap-1 rounded-sm px-1.5 py-1 font-mono text-[10px] uppercase text-[#6C5E50] transition hover:bg-[#3A322A]/8"
                >
                  {sfxEnabled ? (
                    <Volume2 className="h-3.5 w-3.5 text-[#4E6856]" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 text-[#9E3D36]" />
                  )}
                  <span className="hidden sm:inline">SFX</span>
                </button>

                <button
                  type="button"
                  disabled={isExportingSnapshot}
                  onClick={onSnapshot}
                  title="Simpan Kenangan (Kartu Pos PNG)"
                  className="flex items-center gap-1 rounded-sm px-2 py-1 font-mono text-[10px] uppercase text-[#3A322A] transition hover:bg-[#3A322A]/8 disabled:opacity-50"
                >
                  <Camera className="h-3.5 w-3.5 text-[#B86545]" />
                  <span className="hidden sm:inline">
                    {isExportingSnapshot ? 'Menyimpan...' : 'Simpan Kenangan'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Tutup laci"
                  className="ml-1 rounded-sm border border-[#3A322A]/20 bg-[#F4EFE6] p-1 text-[#3A322A] transition hover:bg-[#E5DDD0]"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Ambient preset + Vessel silhouette selector */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#3A322A]/12 pb-2">
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 font-mono text-[9px] uppercase tracking-wider text-[#6C5E50]">
                  SUASANA:
                </span>
                {AMBIENT_PRESETS.map((p) => {
                  const active = ambientPreset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onChangeAmbientPreset(p.id)}
                      className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] transition ${
                        active
                          ? 'border-[#4E6856] bg-[#4E6856] text-[#F4EFE6]'
                          : 'border-[#3A322A]/20 bg-[#F4EFE6] text-[#3A322A] hover:bg-[#E5DDD0]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
                {ambientPreset !== 'off' && (
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={ambientVolume}
                    onChange={(e) => onChangeAmbientVolume(Number(e.target.value))}
                    aria-label="Volume suasana"
                    className="ml-1.5 h-1.5 w-20 cursor-pointer accent-[#4E6856]"
                  />
                )}
              </div>

              <div className="flex items-center gap-1">
                <span className="mr-1 font-mono text-[9px] uppercase tracking-wider text-[#6C5E50]">
                  WADAH:
                </span>
                {CONTAINER_STYLES.map((cs) => {
                  const active = containerStyle === cs.id;
                  return (
                    <button
                      key={cs.id}
                      type="button"
                      onClick={() => onChangeContainerStyle(cs.id)}
                      className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] transition ${
                        active
                          ? 'border-[#B86545] bg-[#B86545] text-[#F4EFE6]'
                          : 'border-[#3A322A]/20 bg-[#F4EFE6] text-[#3A322A] hover:bg-[#E5DDD0]'
                      }`}
                    >
                      {cs.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Content area: either Specimen Strip or Field Logbook */}
            {activeTab === 'logs' ? (
              <div className="mt-2.5 max-h-28 overflow-y-auto pr-1">
                {logs.length === 0 ? (
                  <p className="py-3 text-center font-[family-name:var(--font-note)] text-xs italic text-[#6C5E50]">
                    Belum ada catatan jejak aktivitas di ruang ini.
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {logs.map((log) => (
                      <li
                        key={log.id}
                        className="border-b border-dashed border-[#3A322A]/15 pb-1 font-mono text-[11px] text-[#3A322A]"
                      >
                        {log.text}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div className="no-scrollbar mt-2.5 flex gap-2 overflow-x-auto pb-1">
                {items.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => onAddItem(item)}
                    className="letterpress-btn flex min-w-[144px] shrink-0 flex-col items-start rounded-sm bg-[#F8F4EC] px-2.5 py-2 text-left"
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-mono text-[9px] uppercase tracking-wider text-[#B86545]">
                        {item.code}
                      </span>
                      {theme === 'terrarium' && item.surface.stackable && (
                        <span className="font-mono text-[8px] uppercase text-[#4E6856]">
                          PIJAKAN
                        </span>
                      )}
                    </div>
                    <span className="mt-0.5 font-serif text-xs font-medium text-[#3A322A]">
                      {item.name}
                    </span>
                    <span className="mt-0.5 truncate font-mono text-[9px] text-[#6C5E50]">
                      {item.latinOrSubtitle}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
