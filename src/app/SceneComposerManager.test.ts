import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SceneComposerManager } from './SceneComposerManager';

class FakeStorage implements Storage {
  private values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

describe('SceneComposerManager', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new FakeStorage());
    vi.stubGlobal('document', {
      documentElement: {
        dataset: {},
        style: { setProperty: vi.fn() },
      },
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('persiste la composición cinemática', () => {
    const manager = new SceneComposerManager();
    manager.apply('cinematic');
    expect(manager.getCurrentId()).toBe('cinematic');
    expect(localStorage.getItem('tactical_arena_scene_preset_v1')).toBe('cinematic');
  });

  it('aplica y resetea overrides editables', () => {
    const manager = new SceneComposerManager();
    manager.apply('arena');
    manager.setOverrides({ hudInset: 22, notificationTop: 12, victoryInset: 20 });
    expect(localStorage.getItem('tactical_arena_scene_override_v1')).toContain('22');

    manager.resetOverrides();
    expect(localStorage.getItem('tactical_arena_scene_override_v1')).toBeNull();
  });

  it('guarda y carga una escena en la biblioteca', () => {
    const manager = new SceneComposerManager();
    manager.apply('cinematic');
    manager.setOverrides({ hudInset: 25 });
    const saved = manager.saveScene('Mi emisión');

    expect(manager.library.list()).toHaveLength(1);
    manager.apply('arena');
    expect(manager.loadScene(saved.id)).toBe(true);
    expect(manager.getCurrentId()).toBe('cinematic');
  });
});
