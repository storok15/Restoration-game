// Player progress kept on this device: coins, shop purchases, daily reward streak, settings.

export interface SaveData {
  coins: number;
  owned: string[];
  /** Local date (YYYY-MM-DD) of the last daily reward claim. */
  lastClaim: string | null;
  /** Streak day of the last claim, 0..6. */
  streak: number;
  /** Sound effects off. */
  muted: boolean;
  musicMuted: boolean;
  /** Best star rating per level number; missing until it has been finished. */
  stars: Record<number, number>;
  /** The level finished most recently: the start screen shows that truck. */
  lastLevel: number;
  /** The player has agreed to the gallery's posting rules. */
  galleryRules?: boolean;
  /** Older saves (level 1 only). */
  level1Stars?: number;
}

const KEY = 'restoration-save-v1';
const DEFAULTS: SaveData = { coins: 100, owned: [], lastClaim: null, streak: -1, muted: false, musicMuted: false, stars: {}, lastLevel: 0 };

export function localDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d: SaveData = { ...DEFAULTS, stars: {}, ...JSON.parse(raw) };
      if (d.level1Stars) { d.stars[1] = Math.max(d.stars[1] ?? 0, d.level1Stars); d.lastLevel ||= 1; delete d.level1Stars; }
      return d;
    }
  } catch { /* storage unavailable: play without saving */ }
  return { ...DEFAULTS, stars: {} };
}

export const save: SaveData = load();

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* ignore */ }
}

export const owns = (id: string) => save.owned.includes(id);

// ---------- Restored truck ----------
// Kept under its own key: the paint job is a few hundred KB of PNG data.

const truckKey = (level: number) => `restoration-truck-l${level}`;

export function saveRestoredTruck(level: number, d: object): boolean {
  try { localStorage.setItem(truckKey(level), JSON.stringify(d)); return true; } catch { return false; }
}

/** Changes whenever the saved restored truck for a level changes (null if none). */
export function restoredTruckKey(level: number): string | null {
  try {
    const raw = localStorage.getItem(truckKey(level));
    return raw ? `${raw.length}:${raw.slice(-64)}` : null;
  } catch { return null; }
}

export function loadRestoredTruck<T>(level: number): T | null {
  try {
    const raw = localStorage.getItem(truckKey(level));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch { return null; }
}

// ---------- Daily reward ----------

export const DAILY_REWARDS = [50, 75, 100, 125, 150, 200, 300];

/** Which streak day (0..6) today's claim would be, and whether it is still available. */
export function dailyStatus(now = new Date()): { day: number; available: boolean } {
  const today = localDate(now);
  if (save.lastClaim === today) return { day: save.streak, available: false };
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  const continues = save.lastClaim === localDate(y);
  return { day: continues ? (save.streak + 1) % 7 : 0, available: true };
}

export function claimDaily(now = new Date()): number {
  const st = dailyStatus(now);
  if (!st.available) return 0;
  const coins = DAILY_REWARDS[st.day];
  save.coins += coins;
  save.streak = st.day;
  save.lastClaim = localDate(now);
  persist();
  return coins;
}

// ---------- Shop ----------

export interface ShopItem {
  id: string;
  name: string;
  desc: string;
  price: number;
  kind: 'paint' | 'tool' | 'finish';
  /** Paint items: the colors they unlock. */
  colors?: string[];
  /** Stars (all levels together) the player needs before they can buy it. */
  stars?: number;
}

/** Best stars of every level, added up. */
function starsEarned() {
  return Object.values(save.stars).reduce((a, b) => a + b, 0);
}

export const SHOP: ShopItem[] = [
  { id: 'hot-colors', name: 'Hot Rod Colors', desc: 'Lime, hot pink, sky blue and tangerine paint', price: 250, kind: 'paint', colors: ['#84cc16', '#ec4899', '#38bdf8', '#fb923c'] },
  { id: 'metallic-gold', name: 'Gold Paint', desc: 'A rich gold color for show trucks', price: 400, kind: 'paint', colors: ['#d4a017'] },
  { id: 'metallic-finish', name: 'Metallic Finish', desc: 'Sparkly metal-flake paint in any color. Earn 5 stars to unlock it.', price: 1500, kind: 'finish', stars: 5 },
  { id: 'wide-nozzle', name: 'Wide Airbrush Nozzle', desc: 'Paint covers 30% more with each pass', price: 300, kind: 'tool' },
  { id: 'turbo-blaster', name: 'Turbo Sandblaster', desc: 'Blasts rust away 40% faster', price: 350, kind: 'tool' },
  { id: 'power-scraper', name: 'Power Scraper', desc: 'Strips old paint 40% faster', price: 250, kind: 'tool' },
  { id: 'power-driver', name: 'Electric Screwdriver', desc: 'Turns screws twice as fast', price: 200, kind: 'tool' },
];

export function buy(item: ShopItem): boolean {
  if (owns(item.id) || save.coins < item.price || starsEarned() < (item.stars ?? 0)) return false;
  save.coins -= item.price;
  save.owned.push(item.id);
  persist();
  return true;
}

export function extraColors(): string[] {
  return SHOP.filter((i) => i.colors && owns(i.id)).flatMap((i) => i.colors!);
}
