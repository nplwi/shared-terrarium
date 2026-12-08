import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X } from 'lucide-react';

interface QrModalProps {
  url: string;
  roomTitle: string;
  onClose: () => void;
}

export function QrModal({ url, roomTitle, onClose }: QrModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      width: 240,
      margin: 2,
      color: {
        dark: '#3A322A',
        light: '#F4EFE6',
      },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3A322A]/35 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="washi-card relative w-full max-w-xs rounded-sm p-6 text-center"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup QR"
          className="absolute right-3 top-3 rounded-sm p-1 text-[#6C5E50] transition hover:bg-[#3A322A]/10"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B86545]">
          KARTU UNDANGAN RUANG
        </p>

        {/* Botanical stamp border around QR */}
        <div className="mx-auto mt-4 inline-block rounded-sm border border-[#3A322A]/25 bg-[#F4EFE6] p-2.5 shadow-[2px_2px_0px_rgba(58,50,42,0.12)]">
          <div className="border border-dashed border-[#9E3D36]/40 p-1.5">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code ${roomTitle}`}
                className="h-48 w-48 object-contain"
              />
            ) : (
              <div className="flex h-48 w-48 items-center justify-center font-mono text-[10px] text-[#6C5E50]">
                Membuat QR...
              </div>
            )}
          </div>
        </div>

        <h3 className="mt-4 font-serif text-lg font-medium text-[#3A322A]">{roomTitle}</h3>
        <p className="mt-1 font-mono text-[10px] text-[#6C5E50]">
          Pindai dari kamera ponsel teman untuk langsung masuk ke wadah ini.
        </p>
      </div>
    </div>
  );
}
