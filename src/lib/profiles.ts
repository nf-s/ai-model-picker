import { matrixColumns, groupLabel } from './benchmark-matrix.ts';
import type { MatrixColumn } from './benchmark-matrix.ts';
import { benchmarkValue } from './brief.ts';
import type { BriefData, SignalValue } from './brief.ts';
import type { CoreModel } from './core-schema.ts';
import { fits } from './local.ts';
import type { Memory } from './local.ts';
import { profileSlots } from './route.ts';

// Profiles: one strip per benchmark for up to five pinned models. Each strip
// is on its own benchmark's axis, from the lowest to the highest best result
// of the models with a result. Nothing is summed, averaged or compared across
// strips, and a model without a result has no marker.

// Fewer valid pinned models than this opens the default set.
export const profileMinimum = 2;

export type MarkerShape =
  'circle' | 'square' | 'diamond' | 'triangle' | 'cross';
export type Marker = { color: string; shape: MarkerShape };

// Fixed per slot: a marker follows the pinned model, never its place. The
// shapes tell the slots apart without the colours.
export const profileMarkers: readonly Marker[] = [
  { color: '#2f63a6', shape: 'circle' },
  { color: '#c2551f', shape: 'square' },
  { color: '#9a7ed4', shape: 'diamond' },
  { color: '#d9a21b', shape: 'triangle' },
  { color: '#222b38', shape: 'cross' },
];

export type ProfileColumn = MatrixColumn & {
  // The best result of every model in the list that has one.
  values: Map<string, SignalValue>;
  // The axis ends: the lowest and the highest best result.
  bottom: number;
  top: number;
};

export type ProfileGroup = {
  job: string;
  label: string;
  columns: ProfileColumn[];
};

export type ProfileSet = {
  id: 'local' | 'current';
  label: string;
  ids: string[];
};

export type Pin = { slot: number; model: CoreModel };

// The benchmarks with a result, in job order, a general index last, each with
// every model's best result.
export function profileColumns(data: BriefData): ProfileColumn[] {
  return matrixColumns(data, null).flatMap((column) => {
    const values = new Map<string, SignalValue>();
    for (const model of data.models) {
      const value = benchmarkValue(data, model.id, column.benchmark);
      if (value) values.set(model.id, value);
    }
    const scores = [...values.values()].map((value) => value.n);
    if (scores.length === 0) return [];
    return [
      {
        ...column,
        values,
        bottom: Math.min(...scores),
        top: Math.max(...scores),
      },
    ];
  });
}

// Consecutive columns of one job form a group.
export function profileGroups(
  data: BriefData,
  columns: readonly ProfileColumn[],
): ProfileGroup[] {
  const groups: ProfileGroup[] = [];
  for (const column of columns) {
    const last = groups.at(-1);
    if (last && last.job === column.job) last.columns.push(column);
    else
      groups.push({
        job: column.job,
        label: groupLabel(data, column.job),
        columns: [column],
      });
  }
  return groups;
}

// How many of the benchmarks a model has a result on.
export function resultCount(
  columns: readonly ProfileColumn[],
  modelId: string,
) {
  return columns.filter((column) => column.values.has(modelId)).length;
}

const byResults =
  (columns: readonly ProfileColumn[]) => (a: CoreModel, b: CoreModel) =>
    resultCount(columns, b.id) - resultCount(columns, a.id) ||
    a.name.localeCompare(b.name);

// The sets that pin a group in one step, each the models with the most
// results that pass its rule. On this machine keeps the models recorded as
// fitting `memory`.
export function profileSets(
  data: BriefData,
  columns: readonly ProfileColumn[],
  memory: Memory,
): ProfileSet[] {
  const top = (keep: (model: CoreModel) => boolean) =>
    data.models
      .filter(keep)
      .sort(byResults(columns))
      .slice(0, profileSlots)
      .map((model) => model.id);
  return [
    {
      id: 'local',
      label: 'On this machine',
      ids: top((model) => fits(data.localById.get(model.id), memory)),
    },
    {
      id: 'current',
      label: 'Current, most benchmarks',
      ids: top((model) => model.status === 'current'),
    },
  ];
}

// The set a page opens with when the address pins too few models.
export const defaultSet = (sets: readonly ProfileSet[]) =>
  sets.find((set) => set.id === 'current')?.ids ?? [];

const fill = (ids: readonly (string | null)[]) =>
  Array.from({ length: profileSlots }, (_, at) => ids[at] ?? null);

// The slots to show: ids the model list does not have are dropped, an empty
// slot stays empty, and fewer valid models than the minimum opens the
// default set.
export function resolveSlots(
  data: BriefData,
  slots: readonly (string | null)[],
  fallback: readonly string[],
): (string | null)[] {
  const seen = new Set<string>();
  const valid = fill(slots).map((id) => {
    if (id === null || seen.has(id) || !data.modelById.has(id)) return null;
    seen.add(id);
    return id;
  });
  return seen.size < profileMinimum ? fill(fallback) : valid;
}

export function pins(
  data: BriefData,
  slots: readonly (string | null)[],
): Pin[] {
  return slots.flatMap((id, slot) => {
    const model = id === null ? undefined : data.modelById.get(id);
    return model ? [{ slot, model }] : [];
  });
}

// A model goes into the first empty slot; with none, nothing changes.
export function addToSlots(slots: readonly (string | null)[], id: string) {
  const filled = fill(slots);
  if (filled.includes(id)) return filled;
  const free = filled.indexOf(null);
  if (free < 0) return filled;
  filled[free] = id;
  return filled;
}

export function removeFromSlots(
  slots: readonly (string | null)[],
  slot: number,
) {
  return fill(slots).map((id, at) => (at === slot ? null : id));
}

export const setSlots = (ids: readonly string[]) => fill(ids);

// The same models, whatever their slots.
export function isSet(
  slots: readonly (string | null)[],
  ids: readonly string[],
) {
  const pinned = slots.filter((id) => id !== null);
  return (
    ids.length > 0 &&
    pinned.length === ids.length &&
    ids.every((id) => pinned.includes(id))
  );
}

// The benchmarks every pinned model has a result on.
export function sharedColumns(
  columns: readonly ProfileColumn[],
  ids: readonly string[],
) {
  return columns.filter((column) => ids.every((id) => column.values.has(id)));
}

// Models whose name or provider holds the words, not already pinned, those
// with the most results first.
export function modelMatches(
  data: BriefData,
  columns: readonly ProfileColumn[],
  query: string,
  slots: readonly (string | null)[],
  limit = 8,
) {
  const words = query.trim().toLowerCase();
  if (!words) return [];
  return data.models
    .filter(
      (model) =>
        !slots.includes(model.id) &&
        (model.name.toLowerCase().includes(words) ||
          model.provider.toLowerCase().includes(words)),
    )
    .sort(byResults(columns))
    .slice(0, limit);
}

// Where a value sits on the strip, in percent of its width, held to the axis.
export function axisPosition(
  column: Pick<ProfileColumn, 'bottom' | 'top'>,
  n: number,
) {
  if (column.top === column.bottom) return 50;
  const at = ((n - column.bottom) / (column.top - column.bottom)) * 100;
  return Math.max(0, Math.min(100, at));
}

// A grey tick for every model with a result.
export const tickPositions = (column: ProfileColumn) =>
  [...column.values.values()].map((value) => axisPosition(column, value.n));

export type Span = {
  from: number;
  to: number;
  // The published interval runs past this end of the axis and is cut there.
  openLow: boolean;
  openHigh: boolean;
};

// The published interval on the strip, cut at the axis ends.
export function intervalSpan(
  column: Pick<ProfileColumn, 'bottom' | 'top'>,
  value: SignalValue,
): Span | null {
  if (!value.range) return null;
  const [low, high] = value.range;
  return {
    from: axisPosition(column, low),
    to: axisPosition(column, high),
    openLow: low < column.bottom,
    openHigh: high > column.top,
  };
}

// Place among the models with a result; equal results share a place.
export function place(column: ProfileColumn, value: SignalValue) {
  let above = 0;
  for (const other of column.values.values()) if (other.n > value.n) above += 1;
  return { rank: above + 1, of: column.values.size };
}
