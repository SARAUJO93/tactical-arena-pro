import { describe, expect, it } from 'vitest';
import { needsInitialWorldCupPreparation } from './ApplicationBootstrap';
import { restoreIndexedDbStateIfMissing } from './ApplicationBootstrap';

describe('ApplicationBootstrap', () => {
  it('no consulta IndexedDB si ya existe estado local', async () => {
    expect(await restoreIndexedDbStateIfMissing(true)).toBe(false);
  });
  it('prepara Copa Mundial para una sesión nueva sin estado guardado', () => {
    expect(needsInitialWorldCupPreparation(false, 'idle')).toBe(true);
  });

  it('no reemplaza una Copa Mundial ya activa al cargar estado guardado', () => {
    expect(needsInitialWorldCupPreparation(true, 'in_progress')).toBe(false);
  });

  it('prepara la siguiente Copa después de una Copa completada', () => {
    expect(needsInitialWorldCupPreparation(true, 'completed')).toBe(true);
  });
});
