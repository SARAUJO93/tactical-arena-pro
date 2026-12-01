export type BroadcastLayoutId = 'vertical' | 'wide' | 'compact';

export interface BroadcastLayoutPreset {
  id: BroadcastLayoutId;
  name: string;
  aspectRatio: '9 / 16' | '16 / 9' | '1 / 1';
  stageWidth: number;
  stageHeight: number;
  safeScale: number;
}

export const BROADCAST_LAYOUTS: BroadcastLayoutPreset[] = [
  {
    id: 'vertical',
    name: 'Vertical 9:16',
    aspectRatio: '9 / 16',
    stageWidth: 390,
    stageHeight: 693,
    safeScale: 1,
  },
  {
    id: 'wide',
    name: 'Horizontal 16:9',
    aspectRatio: '16 / 9',
    stageWidth: 560,
    stageHeight: 315,
    safeScale: 0.454545,
  },
  {
    id: 'compact',
    name: 'Compacto 1:1',
    aspectRatio: '1 / 1',
    stageWidth: 390,
    stageHeight: 390,
    safeScale: 0.562771,
  },
];

export function isBroadcastLayoutId(value: unknown): value is BroadcastLayoutId {
  return value === 'vertical' || value === 'wide' || value === 'compact';
}

export function getBroadcastLayout(id: BroadcastLayoutId): BroadcastLayoutPreset {
  return BROADCAST_LAYOUTS.find((layout) => layout.id === id) ?? BROADCAST_LAYOUTS[0];
}
