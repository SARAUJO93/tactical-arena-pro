import { BiomeTheme } from '../config/biomes';
import { BiomeVoteSystem } from '../systems/BiomeVoteSystem';
import { WorldCupMatch } from '../systems/WorldCup';

export interface VictorySequenceDependencies {
  biomeVote: BiomeVoteSystem;
  celebrationMs: number;
  resetRound: () => void;
  startWorldCup: () => void;
  applyNextWorldCupMatch: (match: WorldCupMatch) => void;
  applyNextBiome: (biomeId: BiomeTheme['id']) => void;
  applyNextChallenger: () => void;
}

export class VictorySequenceController {
  private restartTimer: ReturnType<typeof setInterval> | null = null;
  private overlayTimer: ReturnType<typeof setTimeout> | null = null;
  private phaseTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly deps: VictorySequenceDependencies) {}

  cancel(): void {
    if (this.restartTimer) clearInterval(this.restartTimer);
    if (this.overlayTimer) clearTimeout(this.overlayTimer);
    if (this.phaseTimer) clearTimeout(this.phaseTimer);
    this.restartTimer = null;
    this.overlayTimer = null;
    this.phaseTimer = null;
  }

  schedule(options: {
    worldCupCompleted: boolean;
    nextWorldCupMatch: WorldCupMatch | null;
    hasNextChallenger: boolean;
  }): void {
    this.cancel();

    const countdown = document.getElementById('vicCountdown');
    if (countdown) countdown.textContent = '20';

    this.overlayTimer = setTimeout(() => {
      document.getElementById('hud')?.classList.add('victory-active');
      const overlay = document.getElementById('victoryOverlay');
      if (overlay) overlay.dataset.phase = 'celebration';

      document.getElementById('vicStageCelebration')?.classList.remove('hidden');
      document.getElementById('vicStageIntermission')?.classList.add('hidden');

      overlay?.classList.remove('hidden', 'show');
      if (overlay) void overlay.offsetWidth;
      overlay?.classList.add('show');
      this.overlayTimer = null;

      this.phaseTimer = setTimeout(() => {
        this.phaseTimer = null;
        if (overlay) overlay.dataset.phase = 'intermission';
        document.getElementById('vicStageCelebration')?.classList.add('hidden');
        document.getElementById('vicStageIntermission')?.classList.remove('hidden');

        let seconds = 20;
        if (countdown) countdown.textContent = String(seconds);
        this.restartTimer = setInterval(() => {
          seconds--;
          if (countdown) countdown.textContent = String(Math.max(0, seconds));
          if (seconds > 0) return;

          if (this.restartTimer) clearInterval(this.restartTimer);
          this.restartTimer = null;

          if (options.worldCupCompleted) {
            this.deps.startWorldCup();
            return;
          }

          const selectedBiome = this.deps.biomeVote.finish();
          if (selectedBiome) this.deps.applyNextBiome(selectedBiome.id);

          if (options.nextWorldCupMatch?.teamA && options.nextWorldCupMatch.teamB) {
            this.deps.applyNextWorldCupMatch(options.nextWorldCupMatch);
          } else if (options.hasNextChallenger) {
            this.deps.applyNextChallenger();
          }
          this.deps.resetRound();
        }, 1000);
      }, this.deps.celebrationMs);
    }, 650);
  }
}
