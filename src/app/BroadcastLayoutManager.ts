import {
  BroadcastLayoutId,
  getBroadcastLayout,
  isBroadcastLayoutId,
} from './BroadcastLayout';

const STORAGE_KEY = 'tactical_arena_broadcast_layout_v1';

export class BroadcastLayoutManager {
  private currentId: BroadcastLayoutId = 'vertical';

  constructor() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (isBroadcastLayoutId(saved)) this.currentId = saved;
    } catch {
      // El layout sigue usando el preset vertical.
    }
  }

  getCurrentId(): BroadcastLayoutId {
    return this.currentId;
  }

  apply(id: BroadcastLayoutId): void {
    this.currentId = id;
    const layout = getBroadcastLayout(id);
    const root = document.documentElement;
    root.dataset.broadcastLayout = id;
    root.style.setProperty('--broadcast-aspect-ratio', layout.aspectRatio);
    root.style.setProperty('--broadcast-safe-scale', String(layout.safeScale));
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Un bloqueo de storage no impide aplicar el layout.
    }
  }

  init(): void {
    this.apply(this.currentId);
  }
}
