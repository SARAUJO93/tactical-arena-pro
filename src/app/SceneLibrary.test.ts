import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getScenePreset } from './SceneComposer';
import { SceneLibrary } from './SceneLibrary';

class FakeStorage implements Storage {
  private values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

describe('SceneLibrary', () => {
  beforeEach(() => vi.stubGlobal('localStorage', new FakeStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('guarda, lista y elimina escenas', () => {
    const library = new SceneLibrary();
    const saved = library.save('Mi layout', 'cinematic', getScenePreset('cinematic'));

    expect(library.list()).toHaveLength(1);
    expect(library.list()[0].name).toBe('Mi layout');
    expect(library.remove(saved.id)).toBe(true);
    expect(library.list()).toHaveLength(0);
  });

  it('exporta e importa el formato versionado', () => {
    const library = new SceneLibrary();
    library.save('Replay layout', 'compact', getScenePreset('compact'));
    const imported = new SceneLibrary();

    expect(imported.importJson(library.exportJson())).toBe(1);
    expect(imported.list()[0].name).toBe('Replay layout');
  });
});
