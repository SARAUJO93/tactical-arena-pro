import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sanitizeCustomBiome, CustomBiomeLibrary } from './CustomBiomeLibrary';
import { registerCustomBiome, setActiveBiome, getActiveBiome, unregisterCustomBiome } from './biomes';

class FakeStorage implements Storage {
  private values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

const validBiome = {
  id: 'custom:test',
  name: 'Prueba',
  icon: '🧪',
  accent: '#22d3ee',
  sky: ['#111111', '#222222', '#333333'],
  ground: ['#444444', '#555555', '#666666'],
  water: ['#777777', '#888888', '#999999'],
  bank: '#aaaaaa',
  bridge: ['#bbbbbb', '#cccccc', '#dddddd'],
  bridgeLine: 'rgba(255,255,255,.5)',
  tower: {
    platform: '#101010',
    wall: '#202020',
    roof: '#303030',
    stroke: '#404040',
    gem: '#505050',
    trim: '#606060',
  },
};

describe('CustomBiomeLibrary', () => {
  beforeEach(() => vi.stubGlobal('localStorage', new FakeStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('rechaza IDs y colores no válidos', () => {
    expect(sanitizeCustomBiome({ ...validBiome, id: 'grove' })).toBeNull();
    expect(sanitizeCustomBiome({ ...validBiome, accent: 'red' })).toBeNull();
  });

  it('guarda y exporta/importa biomas personalizados', () => {
    const library = new CustomBiomeLibrary();
    expect(library.save({
      ...validBiome,
      id: 'custom:test' as `custom:${string}`,
      sky: [...validBiome.sky] as [string, string, string],
      ground: [...validBiome.ground] as [string, string, string],
      water: [...validBiome.water] as [string, string, string],
      bridge: [...validBiome.bridge] as [string, string, string],
    })).not.toBeNull();
    expect(library.list()).toHaveLength(1);

    const imported = new CustomBiomeLibrary();
    expect(imported.importJson(library.exportJson())).toBe(1);
  });

  it('registra y activa un tema personalizado', () => {
    const entry = sanitizeCustomBiome(validBiome);
    expect(entry).not.toBeNull();
    if (!entry) return;

    registerCustomBiome(entry);
    expect(setActiveBiome(entry.id).id).toBe('custom:test');
    expect(getActiveBiome().name).toBe('Prueba');
    unregisterCustomBiome(entry.id);
  });
});
