import { z } from 'zod';

// Basic shows the pages and controls needed to pick and compare models;
// Advanced adds every other page, the filter bar and the detail on each page.
// Every address opens in either mode.
export const modes = ['basic', 'advanced'] as const;
export type Mode = (typeof modes)[number];
export const defaultMode: Mode = 'basic';
export const modeStorageKey = 'model-picker:mode';
export const modeLabels: Record<Mode, string> = {
  basic: 'Basic',
  advanced: 'Advanced',
};

const storedModeSchema = z.enum(modes);

type StorageReader = Pick<Storage, 'getItem'>;
type StorageWriter = Pick<Storage, 'setItem' | 'removeItem'>;

// Storage can be missing, blocked or hold anything, so every failure reads as
// the default mode and a failed write is ignored.
export function readStoredMode(storage: StorageReader | null): Mode {
  try {
    const parsed = storedModeSchema.safeParse(storage?.getItem(modeStorageKey));
    return parsed.success ? parsed.data : defaultMode;
  } catch {
    return defaultMode;
  }
}

export function writeStoredMode(storage: StorageWriter | null, mode: Mode) {
  try {
    if (mode === defaultMode) storage?.removeItem(modeStorageKey);
    else storage?.setItem(modeStorageKey, mode);
  } catch {
    // The mode still applies; it is only not remembered.
  }
}
