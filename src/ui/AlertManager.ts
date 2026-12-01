import {
  AlertConfig,
  AlertKind,
  normalizeAlertConfig,
} from './AlertConfig';

const STORAGE_KEY = 'tactical_arena_alert_config_v1';

export class AlertManager {
  private config: AlertConfig;

  constructor() {
    let saved: unknown;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      saved = raw ? JSON.parse(raw) : null;
    } catch {
      saved = null;
    }
    this.config = normalizeAlertConfig(saved);
  }

  get(kind: AlertKind) {
    return this.config[kind];
  }

  setEnabled(kind: AlertKind, enabled: boolean): void {
    this.config[kind].enabled = enabled;
    this.persist();
  }

  setDuration(kind: AlertKind, durationMs: number): void {
    const normalized = normalizeAlertConfig({
      [kind]: {
        durationMs,
      },
    });
    this.config[kind].durationMs = normalized[kind].durationMs;
    this.persist();
  }

  exportConfig(): AlertConfig {
    return structuredClone(this.config);
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.config));
    } catch {
      // Las alertas siguen funcionando con la configuración en memoria.
    }
  }
}
