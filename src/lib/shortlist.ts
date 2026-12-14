import {
  cellText,
  comparedRows,
  groupLabel,
  highest,
  matrixColumns,
} from './benchmark-matrix.ts';
import type { MatrixColumn, MatrixRow } from './benchmark-matrix.ts';
import { benchmarkKind, computeBrief, plural } from './brief.ts';
import type { Benchmark, BriefData, BriefFilters } from './brief.ts';
import type { CoreJob } from './core-schema.ts';
import { openFields } from './fields.ts';
import { fits, memoryChoices } from './local.ts';
import type { ShortlistRoute } from './route.ts';

// The Shortlist: the models left after a few questions, in the order of one
// benchmark for the job. Each answer says how many models it removed, the
// ordering benchmark keeps its own scale, and a model without a result on it
// is listed apart, never placed.

export type Answers = Pick<
  ShortlistRoute,
  'runs' | 'memory' | 'price' | 'current'
>;
export type Step = { removed: number; label: string };
export type Narrowed = { total: number; steps: Step[]; rows: MatrixRow[] };

// Every row starts in the list; each answer given removes the rows that do
// not meet it, in this order, and says how many.
export function narrow(rows: readonly MatrixRow[], answers: Answers): Narrowed {
  let left = [...rows];
  const steps: Step[] = [];
  const step = (keep: (row: MatrixRow) => boolean, label: string) => {
    const kept = left.filter(keep);
    steps.push({ removed: left.length - kept.length, label });
    left = kept;
  };
  if (answers.current)
    step((row) => row.model.status === 'current', 'not current');
  // A model removed here may not be open-weight, may have no recorded size
  // or may be too large; the label is true of each.
  if (answers.runs === 'local')
    step(
      (row) => fits(row.local, answers.memory),
      `not recorded as fitting ${answers.memory} GB`,
    );
  if (answers.runs === 'priced')
    step((row) => row.model.output !== null, 'no API price recorded');
  const ceiling = answers.price;
  if (ceiling !== null) {
    step(
      (row) => row.model.output === null || row.model.output <= ceiling,
      `over $${ceiling} output`,
    );
    if (answers.runs !== 'priced')
      step((row) => row.model.output !== null, 'no API price recorded');
  }
  return { total: rows.length, steps, rows: left };
}

export type Advice = { label: string; change: Partial<Answers>; left: number };

// When no model meets the answers: each single answer that, set back to its
// default, would leave models, and how many; with On this machine, also the
// smallest larger memory choice that would.
export function advice(rows: readonly MatrixRow[], answers: Answers): Advice[] {
  const tries: { label: string; change: Partial<Answers> }[] = [];
  if (answers.price !== null)
    tries.push({
      label: 'setting Output price to Any',
      change: { price: null },
    });
  const more =
    answers.runs === 'local'
      ? memoryChoices.find(
          (memory) =>
            memory > answers.memory &&
            narrow(rows, { ...answers, memory }).rows.length > 0,
        )
      : undefined;
  if (more !== undefined)
    tries.push({
      label: `choosing more memory (${more} GB)`,
      change: { memory: more },
    });
  if (answers.runs !== 'any')
    tries.push({ label: 'setting Runs to Any', change: { runs: 'any' } });
  if (answers.current)
    tries.push({
      label: 'turning off Current models only',
      change: { current: false },
    });
  return tries
    .map((entry) => ({
      ...entry,
      left: narrow(rows, { ...answers, ...entry.change }).rows.length,
    }))
    .filter((entry) => entry.left > 0);
}

export type JobChoice =
  | { kind: 'any' }
  | { kind: 'job'; job: CoreJob }
  | { kind: 'unknown'; id: string };

// No job in the address is the first job in the list; an old job that is no
// longer one is every job, as the notice above the page says; an id no job
// has is never replaced by another job.
export function chosenJob(data: BriefData, route: ShortlistRoute): JobChoice {
  const first = data.jobs[0];
  if (route.job === null)
    return route.retired || !first
      ? { kind: 'any' }
      : { kind: 'job', job: first };
  if (route.job === 'any') return { kind: 'any' };
  const job = data.jobById.get(route.job);
  return job ? { kind: 'job', job } : { kind: 'unknown', id: route.job };
}

export type Offer = {
  // The group the benchmarks are listed under in the comparison.
  label: string;
  // Why the benchmarks are not the job's own; '' when they are.
  note: string;
  columns: MatrixColumn[];
};

// The benchmarks whose results carry the job. A sub-job without one takes its
// parent's; any job, or a job without one and no parent, the general index.
export function offeredBenchmarks(
  data: BriefData,
  columns: readonly MatrixColumn[],
  choice: Exclude<JobChoice, { kind: 'unknown' }>,
): Offer {
  const of = (job: string) => columns.filter((column) => column.job === job);
  const general = of('');
  if (choice.kind === 'any')
    return {
      label: groupLabel(data, ''),
      note: 'Any job: ordered by the general index.',
      columns: general,
    };
  const { job } = choice;
  const own = of(job.id);
  if (own.length > 0) return { label: job.label, note: '', columns: own };
  const parent = job.parent ? data.jobById.get(job.parent) : undefined;
  if (parent)
    return {
      label: parent.label,
      note: `No benchmark is recorded for “${job.label}”; using the benchmarks for “${parent.label}”.`,
      columns: of(parent.id),
    };
  return {
    label: groupLabel(data, ''),
    note: `No benchmark is recorded for “${job.label}”; ordered by the general index.`,
    columns: general,
  };
}

export type Choice = {
  column: MatrixColumn;
  // Its place among every column, as the rows' cells hold them.
  at: number;
  // Rows left with a result on it.
  covered: number;
};

// The benchmark Brief orders the job by, among the models left, on the
// job's default surface: Brief's own rule, so the two pages name the same
// one, and the parent job whose benchmark it is when a sub-job's own covers
// too few models. null when Brief orders the job by no benchmark.
export type BriefOrder = {
  id: string;
  borrowed: { parent: string; covered: number } | null;
};
export function briefBenchmark(
  data: BriefData,
  job: CoreJob,
  rows: readonly MatrixRow[],
): BriefOrder | null {
  const left = new Set(rows.map((row) => row.model.id));
  const filters: BriefFilters = {
    inScope: (id) => left.has(id),
    current: false,
    since: '',
    classes: ['measured', 'named', 'crowd'],
    basis: ['first', 'measured', 'second', 'vendor'],
    fields: openFields,
  };
  const brief = computeBrief(data, job, filters);
  if (brief.basis.kind !== 'benchmark' || brief.primary?.kind !== 'benchmark')
    return null;
  return {
    id: brief.primary.benchmark.id,
    borrowed: brief.borrowed
      ? {
          parent: brief.borrowed.parent.label,
          covered: brief.borrowed.covered,
        }
      : null,
  };
}

// The offered benchmarks with Brief's first, then the one covering the most
// rows left; on a tie, the one with more results overall, then the listed
// order. Brief's benchmark is offered even when the job's results do not
// carry it, as when a sub-job is ordered by its parent's benchmark.
export function orderChoices(
  columns: readonly MatrixColumn[],
  offer: Offer,
  rows: readonly MatrixRow[],
  preferred: string | null = null,
): Choice[] {
  const extra = columns.filter(
    (column) =>
      column.benchmark.id === preferred && !offer.columns.includes(column),
  );
  return [...offer.columns, ...extra]
    .map((column) => {
      const at = columns.indexOf(column);
      return {
        column,
        at,
        covered: rows.filter((row) => row.cells[at]).length,
      };
    })
    .map((choice, place) => ({ choice, place }))
    .sort(
      (a, b) =>
        Number(b.choice.column.benchmark.id === preferred) -
          Number(a.choice.column.benchmark.id === preferred) ||
        b.choice.covered - a.choice.covered ||
        b.choice.column.models - a.choice.column.models ||
        a.place - b.place,
    )
    .map(({ choice }) => choice);
}

// The benchmark asked for in the address while it is offered; else Brief's
// while a model left has a result on it; else the first.
export function chosenOrder(
  choices: readonly Choice[],
  order: string | null,
  preferred: string | null = null,
) {
  const find = (id: string | null) =>
    choices.find((choice) => choice.column.benchmark.id === id);
  const brief = find(preferred);
  return (
    find(order) ??
    (brief && brief.covered > 0 ? brief : undefined) ??
    choices.find((choice) => choice !== brief) ??
    choices[0] ??
    null
  );
}

// Rows with a result on the ordering benchmark, highest first, then those
// without one by name.
export function orderRows(rows: readonly MatrixRow[], at: number | null) {
  const value = (row: MatrixRow) => (at === null ? null : row.cells[at]);
  const byName = (a: MatrixRow, b: MatrixRow) =>
    a.model.name.localeCompare(b.model.name);
  const ordered = rows
    .filter((row) => value(row))
    .sort(
      (a, b) =>
        (value(b)?.value.n ?? 0) - (value(a)?.value.n ?? 0) || byName(a, b),
    );
  const without = rows.filter((row) => !value(row)).sort(byName);
  return { ordered, without };
}

// What the bar spans: 0 to 100 for a share, else the lowest to the highest
// result any model has.
export function barRange(
  rows: readonly MatrixRow[],
  choice: Choice,
): [number, number] {
  if (choice.column.benchmark.scale === 'percent') return [0, 100];
  const scores = rows.flatMap((row) => {
    const cell = row.cells[choice.at];
    return cell ? [cell.value.n] : [];
  });
  return scores.length > 0
    ? [Math.min(...scores), Math.max(...scores)]
    : [0, 1];
}

// The bar's filled share, in percent of its width.
export function barShare(score: number, [low, high]: [number, number]) {
  const share = ((score - low) / (high - low || 1)) * 100;
  return Math.max(0, Math.min(100, share));
}

export function barNote(benchmark: Benchmark, [low, high]: [number, number]) {
  if (benchmark.scale === 'percent') return 'Bar: 0 to 100%.';
  return `Bar: lowest (${cellText(low, benchmark)}) to highest (${cellText(high, benchmark)}) recorded result.`;
}

// A name short enough for a chip or a column heading on a phone: an arena's
// part after its family ("Text: coding"), the overall board as the arena, and
// no run or window note. The full name is beside it wherever it is shown.
export function shortName(benchmark: Benchmark) {
  const name = benchmark.name.replace(/ \(Epoch run\)$/, '');
  const mark = name.indexOf(' · ');
  if (mark < 0) return name;
  const head = name.slice(0, mark);
  const tail = name.slice(mark + 3);
  if (tail === 'overall' || !head.endsWith(' Arena')) return head;
  return `${head.slice(0, -' Arena'.length)}: ${tail}`;
}

// What the benchmark measures, with the limit of an arena rating stated when
// its own text does not state it.
export function measuresText(benchmark: Benchmark) {
  if (benchmark.scale !== 'rating' || /not a pass rate/i.test(benchmark.what))
    return benchmark.what;
  const kind = benchmarkKind(benchmark);
  return `${benchmark.what} ${kind.charAt(0).toUpperCase()}${kind.slice(1)}.`;
}

export type CompareGroup = {
  label: string;
  entries: { column: MatrixColumn; at: number }[];
};
export type Comparison = {
  groups: CompareGroup[];
  // Benchmarks with no result for any pinned model.
  empty: number;
  // Benchmarks left out by "Shared only" where a pinned model has none.
  unshared: number;
};

// Every benchmark for the pinned models: the offered ones first under the
// job, then the others by the job their results carry, the general index
// last.
export function comparison(
  data: BriefData,
  columns: readonly MatrixColumn[],
  offer: Offer | null,
  pinned: readonly MatrixRow[],
  shared: boolean,
): Comparison {
  const groups: CompareGroup[] = [];
  let empty = 0;
  let unshared = 0;
  const first = new Set(offer?.columns ?? []);
  const add = (label: string, column: MatrixColumn, at: number) => {
    const have = pinned.filter((row) => row.cells[at]).length;
    if (have === 0) {
      empty += 1;
      return;
    }
    if (shared && have < pinned.length) {
      unshared += 1;
      return;
    }
    const last = groups.at(-1);
    if (last && last.label === label) last.entries.push({ column, at });
    else groups.push({ label, entries: [{ column, at }] });
  };
  if (offer)
    for (const column of offer.columns)
      add(offer.label, column, columns.indexOf(column));
  columns.forEach((column, at) => {
    if (!first.has(column)) add(groupLabel(data, column.job), column, at);
  });
  return { groups, empty, unshared };
}

export type ShortlistList = {
  columns: MatrixColumn[];
  job: JobChoice;
  narrowed: Narrowed;
  advice: Advice[];
  // null for an id no job has.
  offer: Offer | null;
  choices: Choice[];
  // The benchmark Brief orders the job by among the models left, if any.
  brief: string | null;
  // Why a sub-job is ordered by its parent's benchmark; '' otherwise.
  orderNote: string;
  order: Choice | null;
  // The job's next two benchmarks, shown beside each row.
  extras: Choice[];
  // The models listed whose result is the highest or whose published
  // interval overlaps the highest's, as the Benchmarks table marks them: no
  // measured difference between those.
  marked: Set<string>;
  range: [number, number] | null;
  ordered: MatrixRow[];
  without: MatrixRow[];
  // The pinned models the records have, in the order pinned.
  pinned: MatrixRow[];
};

export type ShortlistBase = { columns: MatrixColumn[]; rows: MatrixRow[] };

// Every benchmark with a result and every model's row against them, read
// once; the answers only filter and order these.
export function shortlistBase(data: BriefData): ShortlistBase {
  const columns = matrixColumns(data, null);
  return {
    columns,
    rows: comparedRows(
      data,
      columns,
      data.models.map((model) => model.id),
    ),
  };
}

export function buildShortlist(
  data: BriefData,
  { columns, rows }: ShortlistBase,
  route: ShortlistRoute,
): ShortlistList {
  const job = chosenJob(data, route);
  const narrowed = narrow(rows, route);
  const offer =
    job.kind === 'unknown' ? null : offeredBenchmarks(data, columns, job);
  // Any job keeps the general index, which Brief never orders by.
  const brief =
    job.kind === 'job' && narrowed.rows.length > 0
      ? briefBenchmark(data, job.job, narrowed.rows)
      : null;
  const preferred = brief?.id ?? null;
  const choices = offer
    ? orderChoices(columns, offer, narrowed.rows, preferred)
    : [];
  const order = chosenOrder(choices, route.order, preferred);
  const borrowed =
    brief?.borrowed && order?.column.benchmark.id === brief.id
      ? brief.borrowed
      : null;
  const { ordered, without } = orderRows(narrowed.rows, order?.at ?? null);
  return {
    columns,
    job,
    narrowed,
    advice: narrowed.rows.length === 0 ? advice(rows, route) : [],
    offer,
    choices,
    brief: preferred,
    orderNote:
      borrowed && job.kind === 'job'
        ? `The benchmark of “${job.job.label}” has results for only ${plural(borrowed.covered, 'model')} left, so, as on Brief, it is ordered by the benchmark of “${borrowed.parent}”.`
        : '',
    order,
    extras: choices.filter((choice) => choice !== order).slice(0, 2),
    marked: order ? highest(ordered, order.at) : new Set<string>(),
    range: order ? barRange(rows, order) : null,
    ordered,
    without,
    pinned: route.pins.flatMap((id) =>
      rows.filter((row) => row.model.id === id),
    ),
  };
}

// A context window in thousands or millions of tokens.
export function contextText(tokens: number | null) {
  if (tokens === null) return null;
  const short = (value: number, digits: number) =>
    value.toLocaleString('en-US', { maximumFractionDigits: digits });
  return tokens >= 1e6
    ? `${short(tokens / 1e6, 2)}M tokens`
    : `${short(tokens / 1e3, 0)}K tokens`;
}
