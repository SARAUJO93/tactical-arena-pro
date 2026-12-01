import { ArenaRuntime, ArenaRuntimeDependencies } from './ArenaRuntime';
import { installBrowserLifecycle } from './BrowserLifecycle';
import { registerOfflineCache } from './OfflineCache';
import {
  loadPersistentState,
  prepareWorldCup,
  resetIfNeeded,
  savePersistentState,
  state,
  STORAGE_KEY,
} from '../core/GameState';
import { SynthEngine } from '../audio/SynthEngine';
import { ExternalObservability } from '../monitoring/ExternalObservability';
import { PlatformManager } from '../platforms/PlatformManager';
import { BiomeRotationSystem } from '../systems/BiomeRotation';
import { FactionGoalSystem } from '../systems/FactionGoals';
import { logWsEvent } from '../systems/Telemetry';
import { setActiveBiome } from '../config/biomes';
import { getWeeklyEventForDate } from '../systems/WeeklySchedule';
import { installErrorMonitoring } from '../monitoring/ErrorMonitor';
import { readIndexedDbSnapshot } from './PersistenceStore';

interface BootstrapSettings {
  renderRosterChips: () => void;
  renderGiftMapperTable: () => void;
  syncControlButtons: () => void;
}

export interface ApplicationBootstrapDeps {
  synth: SynthEngine;
  elixir: ArenaRuntimeDependencies['elixir'];
  platformManager: PlatformManager;
  externalObservability: ExternalObservability;
  biomeRotation: BiomeRotationSystem;
  factionGoals: FactionGoalSystem;
  settings: BootstrapSettings;
  runtimeDependencies: ArenaRuntimeDependencies;
  applyTeamUI: () => void;
  updateBaseHUD: () => void;
  updateFactionHUD: () => void;
  syncTimerPill: () => void;
  elixirResetRound: () => void;
  announceActiveBiome: () => void;
  playBattleIntro: () => void;
  pushNotification: (
    title: string,
    detail: string,
    color: string,
    avatarUrl: string,
    user: string,
    icon: string,
    tag: string,
    ttl?: number
  ) => void;
  exposeDebugHooks: () => void;
  onWebSocketStatus?: () => void;
}

export function needsInitialWorldCupPreparation(
  hadSavedState: boolean,
  worldCupStatus: 'idle' | 'in_progress' | 'completed'
): boolean {
  return (!hadSavedState && worldCupStatus !== 'in_progress') || worldCupStatus === 'completed';
}

export async function restoreIndexedDbStateIfMissing(
  hadSavedState: boolean
): Promise<boolean> {
  if (hadSavedState) return false;
  const snapshot = await readIndexedDbSnapshot();
  if (!snapshot) return false;
  try {
    const parsed = JSON.parse(snapshot.payload) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    localStorage.setItem(STORAGE_KEY, snapshot.payload);
    return true;
  } catch {
    return false;
  }
}

export class ApplicationBootstrap {
  private started = false;

  constructor(private readonly deps: ApplicationBootstrapDeps) {}

  async boot(): Promise<ArenaRuntime> {
    if (this.started) {
      throw new Error('Application bootstrap can only run once');
    }
    this.started = true;

    window.addEventListener('pointerdown', () => this.deps.synth.unlock(), { passive: true });

    const hadSavedState = Boolean(localStorage.getItem(STORAGE_KEY));
    await restoreIndexedDbStateIfMissing(hadSavedState);
    loadPersistentState();
    this.deps.platformManager.init();
    this.deps.biomeRotation.restore(
      state.currentRoundBiome,
      state.biomeRotationRemaining
    );
    state.biomeRotationRemaining = this.deps.biomeRotation.getRemainingIds();
    setActiveBiome(state.currentRoundBiome);
    this.deps.externalObservability.start();
    resetIfNeeded();

    if (needsInitialWorldCupPreparation(hadSavedState, state.worldCup.status)) {
      prepareWorldCup();
    }

    const initialWeekly = getWeeklyEventForDate();
    this.deps.factionGoals.setTargetLikes(initialWeekly.factionGoalLikes);
    this.deps.settings.renderRosterChips();
    this.deps.settings.renderGiftMapperTable();
    this.deps.applyTeamUI();
    this.deps.updateBaseHUD();
    this.deps.updateFactionHUD();
    this.deps.syncTimerPill();
    this.deps.elixirResetRound();
    this.deps.synth.init();
    this.deps.synth.applyMusicMode();
    this.deps.announceActiveBiome();
    this.deps.playBattleIntro();
    savePersistentState();

    logWsEvent(
      `Tactical Arena V3.2.0 · ${this.deps.platformManager.getActivePreset().name} · ${
        state.worldCup.status === 'in_progress'
          ? 'Copa de 64 activa'
          : 'Torneo activo'
      } · ${initialWeekly.title}.`
    );

    void registerOfflineCache();
    installErrorMonitoring();
    installBrowserLifecycle({
      onOffline: () => {
        const wsTopText = document.getElementById('wsTopText');
        if (wsTopText) wsTopText.textContent = 'Sin conexión';
        this.deps.pushNotification(
          'Sin conexión',
          'Modo local activo',
          '#F59E0B',
          '',
          '',
          '📡',
          'OFFLINE',
          3000
        );
      },
      onOnline: () => {
        const wsTopText = document.getElementById('wsTopText');
        if (wsTopText) {
          wsTopText.textContent = this.deps.platformManager.isConnected
            ? 'Reconectando'
            : 'Online';
        }
        this.deps.pushNotification(
          'Online',
          'Conexión restaurada',
          '#34D399',
          '',
          '',
          '🌐',
          'ONLINE',
          2400
        );
      },
    });

    this.deps.exposeDebugHooks();
    this.deps.onWebSocketStatus?.();

    const runtime = new ArenaRuntime(this.deps.runtimeDependencies);
    runtime.start();
    return runtime;
  }
}
