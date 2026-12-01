import { describe, expect, it } from 'vitest';
import {
  getBroadcastLayout,
  isBroadcastLayoutId,
} from './BroadcastLayout';

describe('BroadcastLayout', () => {
  it('rechaza IDs desconocidos y devuelve el layout por defecto', () => {
    expect(isBroadcastLayoutId('wide')).toBe(true);
    expect(isBroadcastLayoutId('cinema')).toBe(false);
    expect(getBroadcastLayout('vertical').aspectRatio).toBe('9 / 16');
  });

  it('define presets para horizontal y compacto', () => {
    expect(getBroadcastLayout('wide').stageWidth).toBe(560);
    expect(getBroadcastLayout('compact').stageHeight).toBe(390);
  });
});
