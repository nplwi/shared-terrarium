const CLIENT_ID_KEY = 'lumut_kaca_client_id';
const NICKNAME_KEY = 'lumut_kaca_nickname';

export function getClientId(): string {
  let id = localStorage.getItem(CLIENT_ID_KEY);
  if (!id) {
    id = `u_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    localStorage.setItem(CLIENT_ID_KEY, id);
  }
  return id;
}

export function getSavedNickname(): string {
  return localStorage.getItem(NICKNAME_KEY) || '';
}

export function saveNickname(name: string): string {
  const cleaned = name.trim().slice(0, 24);
  localStorage.setItem(NICKNAME_KEY, cleaned);
  return cleaned;
}

const FIRST_WORDS = [
  'lumut',
  'embun',
  'riyak',
  'kaca',
  'senja',
  'teduh',
  'daun',
  'batu',
  'hujan',
  'angin',
  'teratai',
  'sunyi',
];

const SECOND_WORDS = [
  'pagi',
  'senja',
  'malam',
  'tenang',
  'jernih',
  'hangat',
  'rimbun',
  'lembut',
  'biru',
  'hijau',
  'sore',
  'hening',
];

export function generatePoeticSlug(): string {
  const w1 = FIRST_WORDS[Math.floor(Math.random() * FIRST_WORDS.length)];
  const w2 = SECOND_WORDS[Math.floor(Math.random() * SECOND_WORDS.length)];
  const num = Math.floor(10 + Math.random() * 89);
  return `${w1}-${w2}-${num}`;
}

export function formatRoomTitle(slug: string): string {
  return slug
    .split('-')
    .map((part) => (isNaN(Number(part)) ? part.charAt(0).toUpperCase() + part.slice(1) : `#${part}`))
    .join(' ');
}
