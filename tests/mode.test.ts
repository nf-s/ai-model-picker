import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultMode,
  modeStorageKey,
  readStoredMode,
  writeStoredMode,
} from '../src/lib/mode.ts';

function memory(initial: string | null = null) {
  let value = initial;
  return {
    getItem: (key: string) => (key === modeStorageKey ? value : null),
    setItem: (key: string, next: string) => {
      if (key === modeStorageKey) value = next;
    },
    removeItem: (key: string) => {
      if (key === modeStorageKey) value = null;
    },
    read: () => value,
  };
}
const blocked = {
  getItem: (): string => {
    throw new Error('Storage is blocked.');
  },
  setItem: () => {
    throw new Error('Storage is blocked.');
  },
  removeItem: () => {
    throw new Error('Storage is blocked.');
  },
};

test('the mode is Basic until Advanced is chosen', () => {
  assert.equal(defaultMode, 'basic');
  assert.equal(readStoredMode(null), 'basic');
  assert.equal(readStoredMode(memory()), 'basic');
  assert.equal(readStoredMode(memory('')), 'basic');
  assert.equal(readStoredMode(memory('basic')), 'basic');
  assert.equal(readStoredMode(memory('advanced')), 'advanced');
  for (const stored of ['Advanced', 'expert', ' advanced', '1', 'null', '{}'])
    assert.equal(readStoredMode(memory(stored)), 'basic', stored);
});

test('unusable storage reads as the default mode', () => {
  assert.equal(readStoredMode(blocked), 'basic');
  assert.doesNotThrow(() => writeStoredMode(blocked, 'advanced'));
  assert.doesNotThrow(() => writeStoredMode(blocked, 'basic'));
  assert.doesNotThrow(() => writeStoredMode(null, 'advanced'));
});

test('the chosen mode survives a reload and the default is not stored', () => {
  const storage = memory();
  writeStoredMode(storage, 'advanced');
  assert.equal(storage.read(), 'advanced');
  assert.equal(readStoredMode(storage), 'advanced');
  writeStoredMode(storage, 'basic');
  assert.equal(storage.read(), null);
  assert.equal(readStoredMode(storage), 'basic');
  const unknown = memory('expert');
  writeStoredMode(unknown, 'basic');
  assert.equal(unknown.read(), null);
});
