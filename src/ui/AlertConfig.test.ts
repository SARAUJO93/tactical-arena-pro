import { describe, expect, it } from 'vitest';
import { normalizeAlertConfig } from './AlertConfig';

describe('AlertConfig', () => {
  it('normaliza duración y rechaza colores inválidos', () => {
    const config = normalizeAlertConfig({
      victory: {
        enabled: false,
        durationMs: 99999,
        color: 'red',
      },
    });

    expect(config.victory.enabled).toBe(false);
    expect(config.victory.durationMs).toBe(10000);
    expect(config.victory.color).toBe('#22D3EE');
  });

  it('crea una copia independiente con valores por defecto', () => {
    const a = normalizeAlertConfig(null);
    const b = normalizeAlertConfig(null);
    a.mvp.enabled = false;
    expect(b.mvp.enabled).toBe(true);
  });
});
