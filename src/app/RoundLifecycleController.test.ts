import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  makeBaseState,
  state,
  WORLD_ROSTER,
} from '../core/GameState';
import { RoundLifecycleController } from './RoundLifecycleController';

class FakeStorage implements Storage {
  private values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

function createController() {
  const deps = {
    resetPersonalProgress: vi.fn(),
    clearJoinAnnouncements: vi.fn(),
    renderTop3Mvp: vi.fn(),
    updateFactionHud: vi.fn(),
    renderTelemetry: vi.fn(),
    renderRosterChips: vi.fn(),
    applyTeamUi: vi.fn(),
    resetRound: vi.fn(),
    clearBiomeOverride: vi.fn(),
  };
  return { controller: new RoundLifecycleController(deps), deps };
}

describe('RoundLifecycleController', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new FakeStorage());
    state.teamA = makeBaseState(WORLD_ROSTER[0], true);
    state.teamB = makeBaseState(WORLD_ROSTER[1], false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reinicia contadores de la sesion sin borrar equipos', () => {
    state.teamA.wins = 4;
    state.teamB.streak = 3;
    const { controller, deps } = createController();

    controller.resetSession();

    expect(state.teamA.wins).toBe(0);
    expect(state.teamB.streak).toBe(0);
    expect(deps.resetPersonalProgress).toHaveBeenCalledOnce();
    expect(deps.clearJoinAnnouncements).toHaveBeenCalledOnce();
  });

  it('prepara y aplica un nuevo torneo', () => {
    const { controller, deps } = createController();

    controller.startNewTournament();

    expect(state.tournamentMode).toBe(true);
    expect(state.teamA.key).toBe(state.roster[0].key);
    expect(deps.renderRosterChips).toHaveBeenCalledOnce();
    expect(deps.resetRound).toHaveBeenCalledOnce();
  });

  it('prepara la Copa Mundial con el primer cruce', () => {
    const { controller, deps } = createController();

    controller.startWorldCup();

    expect(state.worldCup.status).toBe('in_progress');
    expect(state.teamA.key).toBe('MX');
    expect(state.teamB.key).toBe('QA');
    expect(deps.resetRound).toHaveBeenCalledOnce();
  });
});
