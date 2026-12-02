import {
  benchmarkValue,
  crowdTally,
  jobSet,
  modelKey,
  recordBenchmark,
  recordInterval,
  recordScore,
  tallyTotal,
} from './brief.ts';
import type { Benchmark, BriefData, SignalValue } from './brief.ts';
import { sourceNames } from './benchmark-page.ts';
import type { CoreModel } from './core-schema.ts';
import { openFields } from './fields.ts';

// The Benchmarks table: every model against every benchmark, each model's
// best result in the benchmark's own unit. Columns are grouped by the job
// their results carry. Nothing is summed, averaged or compared across
// columns, and a model without a result has an empty cell.

// The model list has no open-weights field. A model counts as discussed in
// local use when this many of its Hacker News labels are in a local setting
// and they are at least this share of its labels.
export const localUseRule = { labels: 10, share: 0.15 };

export type LocalUse = { local: number; total: number; passes: boolean };

export function localUse(data: BriefData, modelId: string): LocalUse {
  const key = modelKey(modelId);
  const total = tallyTotal(
    crowdTally(data, key, null, { since: '', fields: openFields }),
  );
  const local = tallyTotal(
    crowdTally(data, key, null, {
      since: '',
      fields: { ...openFields, setting: 'local' },
    }),
  );
  return {
    local,
    total,
    passes: local >= localUseRule.labels && local >= localUseRule.share * total,
  };
}

export type MatrixColumn = {
  benchmark: Benchmark;
  // The job its results carry; '' for a general index.
  job: string;
  // Models with a result, whatever the filters.
  models: number;
};
export type MatrixGroup = { job: string; label: string; columns: number };
export type MatrixCell = {
  value: SignalValue;
  // Place among every model with a result; equal scores share a place.
  rank: number;
};
export type MatrixRow = {
  model: CoreModel;
  // One per column, in column order.
  cells: (MatrixCell | null)[];
  results: number;
  local: LocalUse;
};
export type Matrix = {
  columns: MatrixColumn[];
  groups: MatrixGroup[];
  rows: MatrixRow[];
  // Models within the filters with no result in the columns shown.
  without: number;
};
export type MatrixFilters = {
  inScope: (modelId: string) => boolean;
  // Only models discussed in local use.
  local: boolean;
  // The job whose benchmarks are the columns; null for every benchmark.
  job: string | null;
  // The benchmark that orders the rows; null orders by number of results.
  sort: string | null;
};

// The benchmarks with a result, in job order, a general index last.
export function matrixColumns(
  data: BriefData,
  jobId: string | null,
): MatrixColumn[] {
  const jobs = new Map<string, Map<string, number>>();
  const models = new Map<string, Set<string>>();
  for (const record of data.measured) {
    const id = recordBenchmark(record);
    if (!id || recordScore(record) === null) continue;
    const votes = jobs.get(id) ?? new Map<string, number>();
    votes.set(record.job, (votes.get(record.job) ?? 0) + 1);
    jobs.set(id, votes);
    const named = models.get(id) ?? new Set<string>();
    for (const [key] of record.keys)
      if (key.startsWith('model|')) named.add(key.slice(6));
    models.set(id, named);
  }
  const order = [...data.jobs.map((job) => job.id), ''];
  const wanted = jobId === null ? null : jobSet(data, jobId);
  return data.benchmarks
    .flatMap((benchmark) => {
      const votes = [...(jobs.get(benchmark.id) ?? [])];
      if (votes.length === 0) return [];
      votes.sort((a, b) => b[1] - a[1]);
      const job = votes[0]?.[0] ?? '';
      return [{ benchmark, job, models: models.get(benchmark.id)?.size ?? 0 }];
    })
    .filter((column) => wanted === null || wanted.has(column.job))
    .map((column, at) => ({ column, at }))
    .sort(
      (a, b) =>
        order.indexOf(a.column.job) - order.indexOf(b.column.job) ||
        a.at - b.at,
    )
    .map(({ column }) => column);
}

export function groupLabel(data: BriefData, job: string) {
  return data.jobById.get(job)?.label ?? 'General index';
}

function ranks(values: readonly (SignalValue | null)[]) {
  const scores = values.flatMap((value) => (value ? [value.n] : []));
  return values.map((value) =>
    value ? 1 + scores.filter((score) => score > value.n).length : 0,
  );
}

// A row for every model in the list, in its order.
function everyRow(
  data: BriefData,
  columns: readonly MatrixColumn[],
): MatrixRow[] {
  // Places count every model in the list, so a filter never changes them.
  const byColumn = columns.map((column) => {
    const values = data.models.map((model) =>
      benchmarkValue(data, model.id, column.benchmark),
    );
    const places = ranks(values);
    return values.map((value, at) =>
      value ? { value, rank: places[at] ?? 0 } : null,
    );
  });
  return data.models.map((model, at) => {
    const cells = byColumn.map((column) => column[at] ?? null);
    return {
      model,
      cells,
      results: cells.filter((cell) => cell !== null).length,
      local: localUse(data, model.id),
    };
  });
}

// The models chosen for the side-by-side layout, in the order chosen,
// whatever the filters and with or without a result.
export function comparedRows(
  data: BriefData,
  columns: readonly MatrixColumn[],
  ids: readonly string[],
) {
  const rows = everyRow(data, columns);
  return ids.flatMap((id) => rows.filter((row) => row.model.id === id));
}

export function buildMatrix(data: BriefData, filters: MatrixFilters): Matrix {
  const columns = matrixColumns(data, filters.job);
  const groups: MatrixGroup[] = [];
  for (const column of columns) {
    const last = groups.at(-1);
    if (last && last.job === column.job) last.columns += 1;
    else
      groups.push({
        job: column.job,
        label: groupLabel(data, column.job),
        columns: 1,
      });
  }
  const all = everyRow(data, columns).filter(
    (row) =>
      filters.inScope(row.model.id) && (!filters.local || row.local.passes),
  );
  const rows = all.filter((row) => row.results > 0);
  const sorted = columns.findIndex(
    (column) => column.benchmark.id === filters.sort,
  );
  const score = (row: MatrixRow) => row.cells[sorted]?.value.n ?? -Infinity;
  rows.sort(
    (a, b) =>
      (sorted < 0 ? 0 : score(b) - score(a)) ||
      b.results - a.results ||
      a.model.name.localeCompare(b.model.name),
  );
  return { columns, groups, rows, without: all.length - rows.length };
}

// The models marked in one column of the rows compared: the highest result
// and, as Brief marks them, every result whose published interval overlaps
// the highest's. Empty where fewer than two of the rows have a result.
export function highest(rows: readonly MatrixRow[], column: number) {
  const values = rows.flatMap((row) => {
    const cell = row.cells[column];
    return cell ? [{ id: row.model.id, value: cell.value }] : [];
  });
  if (values.length < 2) return new Set<string>();
  const top = values.reduce((best, entry) =>
    entry.value.n > best.value.n ? entry : best,
  );
  const topRange = top.value.range;
  return new Set(
    values
      .filter(
        ({ value }) =>
          value.n === top.value.n ||
          (value.range !== null &&
            topRange !== null &&
            value.range[1] >= topRange[0]),
      )
      .map((entry) => entry.id),
  );
}

// A result in a table cell, rounded as the benchmark's own page rounds it: a
// share with its sign, a rating or an index as a plain number. The column
// heading names the unit.
export function cellText(score: number, benchmark: Benchmark) {
  if (benchmark.scale === 'percent')
    return `${score.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;
  return score.toLocaleString('en-US', { maximumFractionDigits: 3 });
}

// The interval of a result as its source published it: the figure, then
// what kind; null when none was published.
export function publishedInterval(value: SignalValue) {
  const best = value.records[0];
  const text = best ? recordInterval(best) : '';
  if (!text) return null;
  const mark = text.indexOf(' · ');
  return mark < 0
    ? { figure: text.trim(), basis: '' }
    : {
        figure: text.slice(0, mark).trim(),
        basis: text.slice(mark + 3).trim(),
      };
}

// Who published a benchmark's results, in a few words.
export function sourceLabel(benchmark: Benchmark) {
  if (benchmark.source === 'lmarena' || benchmark.source === 'epoch')
    return sourceNames[benchmark.source];
  if (benchmark.source === 'restricted') return benchmark.publisher;
  return 'Published results';
}
