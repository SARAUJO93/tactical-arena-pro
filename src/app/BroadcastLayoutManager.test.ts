import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BroadcastLayoutManager } from './BroadcastLayoutManager';

class FakeStorage implements Storage {
  private values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

describe('BroadcastLayoutManager', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new FakeStorage());
    vi.stubGlobal('document', {
      documentElement: {
        dataset: {},
        style: { setProperty: vi.fn() },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('aplica y persiste un layout horizontal', () => {
    const manager = new BroadcastLayoutManager();
    manager.apply('wide');

    expect(manager.getCurrentId()).toBe('wide');
    expect(localStorage.getItem('tactical_arena_broadcast_layout_v1')).toBe('wide');
  });
});
