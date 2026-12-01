export type AlertKind = 'mvp' | 'victory' | 'streak' | 'large_gift';

export interface AlertConfigEntry {
  enabled: boolean;
  durationMs: number;
  color: string;
  glyph: string;
  tag: string;
}

export type AlertConfig = Record<AlertKind, AlertConfigEntry>;

export const DEFAULT_ALERT_CONFIG: AlertConfig = {
  mvp: {
    enabled: true,
    durationMs: 3200,
    color: '#FBBF24',
    glyph: '👑',
    tag: 'MVP',
  },
  victory: {
    enabled: true,
    durationMs: 4200,
    color: '#22D3EE',
    glyph: '🏆',
    tag: 'VICTORIA',
  },
  streak: {
    enabled: true,
    durationMs: 3000,
    color: '#FB7185',
    glyph: '🔥',
    tag: 'Racha',
  },
  large_gift: {
    enabled: true,
    durationMs: 2600,
    color: '#C084FC',
    glyph: '🎁',
    tag: 'REGALO',
  },
};

export function normalizeAlertConfig(value: unknown): AlertConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return structuredClone(DEFAULT_ALERT_CONFIG);
  }
  const source = value as Partial<Record<AlertKind, Partial<AlertConfigEntry>>>;
  const result = structuredClone(DEFAULT_ALERT_CONFIG);
  for (const kind of Object.keys(DEFAULT_ALERT_CONFIG) as AlertKind[]) {
    const entry = source[kind];
    if (!entry) continue;
    if (typeof entry.enabled === 'boolean') result[kind].enabled = entry.enabled;
    if (typeof entry.durationMs === 'number') {
      result[kind].durationMs = Math.max(1000, Math.min(10000, Math.floor(entry.durationMs)));
    }
    if (typeof entry.color === 'string' && /^#[0-9a-f]{6}$/i.test(entry.color)) {
      result[kind].color = entry.color;
    }
    if (typeof entry.glyph === 'string' && entry.glyph.length <= 8) {
      result[kind].glyph = entry.glyph;
    }
    if (typeof entry.tag === 'string' && entry.tag.length <= 16) {
      result[kind].tag = entry.tag;
    }
  }
  return result;
}
