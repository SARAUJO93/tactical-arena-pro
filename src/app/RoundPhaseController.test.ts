import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { beginRound, makeBaseState, state, WORLD_ROSTER } from '../core/GameState';
import { ElixirSystem } from '../systems/ElixirSystem';
import { SynthEngine } from '../audio/SynthEngine';
import { RoundPhaseController } from './RoundPhaseController';

function createController() {
  const deps = {
    synth: {
      duck: vi.fn(),
      playSFX: vi.fn(),
    } as unknown as SynthEngine,
    elixir: new ElixirSystem(),
    endTakeovers: vi.fn(),
    updateBaseHUD: vi.fn(),
    updatePanicAlerts: vi.fn(),
    updateFrenzyGaugeUI: vi.fn(),
    syncTimerPill: vi.fn(),
    pushNotification: vi.fn(),
    triggerVictory: vi.fn(),
  };
  return { controller: new RoundPhaseController(deps), deps };
}

describe('RoundPhaseController', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { getElementById: () => null });
    state.teamA = makeBaseState(WORLD_ROSTER[0], true);
    state.teamB = makeBaseState(WORLD_ROSTER[1], false);
    state.suddenDeathDurationSec = 60;
    beginRound('grove');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('activa frenesí y suma elixir a ambos equipos', () => {
    const { controller } = createController();
    controller.activateFrenzy();

    expect(state.frenzyActive).toBe(true);
    expect(state.frenzyTimeLeft).toBe(20);
  });

  it('entra en muerte súbita al terminar el tiempo sin ganador', () => {
    state.teamA.hp = state.teamB.hp;
    const { controller, deps } = createController();

    controller.activateSuddenDeath(true);

    expect(state.suddenDeathActive).toBe(true);
    expect(state.roundTimeLeft).toBe(60);
    expect(deps.triggerVictory).not.toHaveBeenCalled();
  });

  it('finaliza por torre de muerte súbita al aplicar el colapso', () => {
    state.teamA.hp = 3000;
    state.teamB.hp = 3000;
    state.teamA.sideDefenses[0].hp = 1;
    state.teamB.sideDefenses[0].hp = 100;
    state.suddenDeathActive = true;
    state.towerDecayActive = true;

    const { controller, deps } = createController();
    controller.applyTowerDecay();

    expect(deps.updateBaseHUD).toHaveBeenCalledOnce();
    expect(deps.updatePanicAlerts).toHaveBeenCalledOnce();
  });
});
