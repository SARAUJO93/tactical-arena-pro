import { describe, expect, it } from 'vitest';
import { formatTeamHudName } from './TeamHudLabel';

describe('formatTeamHudName', () => {
  it('abbreviates long multi-word names for the compact match HUD', () => {
    expect(formatTeamHudName('NUEVA ZELANDA')).toBe('N. ZELANDA');
  });

  it('preserves short names and long single-word names', () => {
    expect(formatTeamHudName('ARGENTINA')).toBe('ARGENTINA');
    expect(formatTeamHudName('GUADALAJARA')).toBe('GUADALAJARA');
  });
});
