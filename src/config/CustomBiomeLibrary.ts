
const STORAGE_KEY = 'tactical_arena_custom_biomes_v1';
const MAX_CUSTOM_BIOMES = 12;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export interface CustomBiomeEntry {
  id: `custom:${string}`;
  name: string;
  icon: string;
  accent: string;
  sky: [string, string, string];
  ground: [string, string, string];
  water: [string, string, string];
  bank: string;
  bridge: [string, string, string];
  bridgeLine: string;
  tower: {
    platform: string;
    wall: string;
    roof: string;
    stroke: string;
    gem: string;
    trim: string;
  };
  savedAt: number;
}

function isHexTriplet(value: unknown): value is [string, string, string] {
  return Array.isArray(value)
    && value.length === 3
    && value.every((color) => typeof color === 'string' && HEX_COLOR.test(color));
}

export function sanitizeCustomBiome(value: unknown): CustomBiomeEntry | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  const id = typeof source.id === 'string' && /^custom:[a-z0-9_-]{1,32}$/i.test(source.id)
    ? source.id as `custom:${string}`
    : null;
  if (!id) return null;
  if (typeof source.name !== 'string' || source.name.trim().length === 0) return null;
  if (typeof source.icon !== 'string' || source.icon.length > 8) return null;
  if (typeof source.accent !== 'string' || !HEX_COLOR.test(source.accent)) return null;
  if (!isHexTriplet(source.sky) || !isHexTriplet(source.ground) || !isHexTriplet(source.water)) return null;
  if (typeof source.bank !== 'string' || !HEX_COLOR.test(source.bank)) return null;
  if (!isHexTriplet(source.bridge)) return null;
  if (typeof source.bridgeLine !== 'string' || source.bridgeLine.length > 64) return null;
  if (!source.tower || typeof source.tower !== 'object' || Array.isArray(source.tower)) return null;
  const tower = source.tower as Record<string, unknown>;
  const towerKeys = ['platform', 'wall', 'roof', 'stroke', 'gem', 'trim'] as const;
  if (!towerKeys.every((key) => typeof tower[key] === 'string' && HEX_COLOR.test(tower[key]))) return null;

  return {
    id,
    name: source.name.trim().slice(0, 48),
    icon: source.icon,
    accent: source.accent,
    sky: [...source.sky] as [string, string, string],
    ground: [...source.ground] as [string, string, string],
    water: [...source.water] as [string, string, string],
    bank: source.bank,
    bridge: [...source.bridge] as [string, string, string],
    bridgeLine: source.bridgeLine,
    tower: {
      platform: tower.platform as string,
      wall: tower.wall as string,
      roof: tower.roof as string,
      stroke: tower.stroke as string,
      gem: tower.gem as string,
      trim: tower.trim as string,
    },
    savedAt: typeof source.savedAt === 'number' ? source.savedAt : Date.now(),
  };
}

export class CustomBiomeLibrary {
  private entries: CustomBiomeEntry[] = [];

  constructor() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as unknown;
      if (Array.isArray(parsed)) {
        this.entries = parsed.map(sanitizeCustomBiome).filter((entry): entry is CustomBiomeEntry => !!entry)
          .slice(0, MAX_CUSTOM_BIOMES);
      }
    } catch {
      this.entries = [];
    }
  }

  list(): CustomBiomeEntry[] {
    return structuredClone(this.entries);
  }

  save(value: Omit<CustomBiomeEntry, 'savedAt'>): CustomBiomeEntry | null {
    const sanitized = sanitizeCustomBiome({ ...value, savedAt: Date.now() });
    if (!sanitized) return null;
    const index = this.entries.findIndex((entry) => entry.id === sanitized.id);
    if (index >= 0) this.entries[index] = sanitized;
    else this.entries.unshift(sanitized);
    this.entries = this.entries.slice(0, MAX_CUSTOM_BIOMES);
    this.persist();
    return structuredClone(sanitized);
  }

  remove(id: string): boolean {
    const next = this.entries.filter((entry) => entry.id !== id);
    if (next.length === this.entries.length) return false;
    this.entries = next;
    this.persist();
    return true;
  }

  exportJson(): string {
    return JSON.stringify({ version: 1, entries: this.entries }, null, 2);
  }

  importJson(raw: string): number {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return 0;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 0;
    const source = parsed as { version?: unknown; entries?: unknown };
    if (source.version !== 1 || !Array.isArray(source.entries)) return 0;
    const imported = source.entries.map(sanitizeCustomBiome).filter((entry): entry is CustomBiomeEntry => !!entry)
      .slice(0, MAX_CUSTOM_BIOMES);
    this.entries = imported;
    this.persist();
    return imported.length;
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.entries));
    } catch {
      // La biblioteca sigue disponible en memoria.
    }
  }
}
