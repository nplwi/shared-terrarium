const PIN_VERIFIED_PREFIX = 'lumut_kaca_pin_ok_';

export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`lumut_kaca_pin:${pin.trim()}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Minimal deterministic fallback if crypto.subtle is unavailable (e.g. non-HTTPS local IP)
  let h = 2166136261;
  for (let i = 0; i < data.length; i++) {
    h ^= data[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export function isPinVerifiedLocally(roomId: string, pinHash?: string): boolean {
  if (!pinHash) return true;
  try {
    return localStorage.getItem(`${PIN_VERIFIED_PREFIX}${roomId}`) === pinHash;
  } catch {
    return false;
  }
}

export function markPinVerifiedLocally(roomId: string, pinHash: string): void {
  try {
    localStorage.setItem(`${PIN_VERIFIED_PREFIX}${roomId}`, pinHash);
  } catch {
    // ignore storage errors
  }
}
