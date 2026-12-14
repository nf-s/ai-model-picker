import assert from 'node:assert/strict';
import test from 'node:test';
import { publishedInterval, sourceLabel } from '../src/lib/benchmark-matrix.ts';
import { prepareBrief } from '../src/lib/brief.ts';
import { coreSchema } from '../src/lib/core-schema.ts';
import type { EvidenceRecord } from '../src/lib/records.ts';
import recordFixtures from './fixtures/records.json' with { type: 'json' };
import { home } from '../src/lib/route.ts';
import type { ShortlistRoute } from '../src/lib/route.ts';
import {
  advice,
  barNote,
  barRange,
  barShare,
  briefBenchmark,
  buildShortlist,
  chosenJob,
  chosenOrder,
  comparison,
  contextText,
  measuresText,
  narrow,
  offeredBenchmarks,
  orderChoices,
  shortName,
  shortlistBase,
} from '../src/lib/shortlist.ts';

// A small invented core.json: models a to e, a coding job with a sub-job
// that has a benchmark and one that has none, a writing job, a job with no
// benchmark and no parent, and six benchmarks: a general index, an arena
// rating for writing and four percentages. mc's results carry the coding job
// but the job file does not list it, so Brief never orders by it although it
// covers the most models. Model c is a previous model, model d's only result
// is on mc, and model b has no API price. a needs 60 GB to run locally and b
// 30 GB; c, d and e have no recorded size.

function benchmark(
  id: string,
  unit: string,
  scale: 'percent' | 'index' | 'rating',
) {
  return {
    id,
    name: `Bench ${id}`,
    category: scale === 'index' ? 'general' : 'coding',
    general: scale === 'index',
    unit,
    scale,
    what: `What ${id} measures.`,
    methodology: '',
    costMethod: '',
    url: 'https://example.test/bench',
    source: scale === 'rating' ? 'lmarena' : 'snapshot',
    publishedAt: scale === 'rating' ? '2026-11-01' : '',
    attribution: '',
    rows: null,
  };
}

function result(
  bench: string,
  job: string,
  model: string,
  score: number,
  interval = '',
): EvidenceRecord {
  return {
    id: `bm:${bench}-${model}`,
    cls: 'measured',
    src: 'benchmark',
    keys: [[`model|${model}`, 'neutral']],
    job,
    how: job ? 'label' : '',
    via: job ? `benchmark:${bench}` : '',
    stance: 'neutral',
    text: `${model} on ${bench}`,
    quote: '',
    cond: '',
    tool: '',
    effort: '',
    setting: '',
    run: '',
    surface: '',
    date: '',
    person: '',
    url: 'https://example.test/result',
    title: bench,
    kind: 'benchmark result',
    x: { b: bench, score, config: `${model} config`, cost: null, interval },
    checked: '2026-11-01',
  };
}

const month = (counts: number[]) => ({ '2026-10': counts });

function model(
  id: string,
  status: string,
  input: number | null,
  output: number | null,
) {
  return {
    id,
    name: `Model ${id.toUpperCase()}`,
    provider: 'Lab One',
    status,
    input,
    output,
    priceUrl: '',
    contextTokens: null,
  };
}

function makeData() {
  const source = {
    fetchedAt: '2026-11-01',
    checkedAt: '2026-11-01',
    attribution: 'Synthetic.',
    records: 0,
  };
  return prepareBrief(
    coreSchema.parse({
      sources: {
        snapshot: '2026-11-01',
        lmarena: source,
        epoch: source,
        hn: {
          from: 'export',
          publishedAt: '',
          classifier: 'synthetic',
          startAt: '2026-05-01T00:00:00Z',
          endAt: '2026-11-20T00:00:00Z',
          comments: 0,
          labels: 0,
        },
      },
      jobs: {
        version: 2,
        status: 'approved',
        list: [
          { id: 'code', label: 'Write code', benchmarks: ['tb', 'ag'] },
          {
            id: 'debug',
            label: 'Fix bugs',
            parent: 'code',
            benchmarks: ['fix'],
          },
          {
            id: 'review',
            label: 'Review code',
            parent: 'code',
            benchmarks: [],
          },
          { id: 'writing', label: 'Writing', benchmarks: ['arena'] },
          { id: 'extraction', label: 'Extract data', benchmarks: [] },
        ],
        categories: { general: '', coding: 'code' },
        guide: [],
      },
      models: [
        model('a', 'current', 2, 10),
        model('b', 'current', null, null),
        model('c', 'previous', 0.1, 0.5),
        model('d', 'current', 1, 4),
        model('e', 'current', 5, 20),
      ],
      lines: [],
      benchmarks: [
        benchmark('idx', 'Index points', 'index'),
        benchmark('arena', 'Arena rating', 'rating'),
        benchmark('tb', 'Resolved tasks (%)', 'percent'),
        benchmark('ag', 'Agent tasks (%)', 'percent'),
        benchmark('fix', 'Fixed bugs (%)', 'percent'),
        benchmark('mc', 'Mirrored (%)', 'percent'),
      ],
      measured: [
        result('tb', 'code', 'a', 70, '±3 · 95% confidence interval'),
        result('tb', 'code', 'b', 68, '±3 · 95% confidence interval'),
        result('tb', 'code', 'c', 40),
        result('tb', 'code', 'e', 50),
        result('ag', 'code', 'a', 30),
        result('ag', 'code', 'c', 35),
        result('fix', 'debug', 'a', 50),
        result('fix', 'debug', 'b', 50),
        result('arena', 'writing', 'c', 1300, '1290–1310 · bounds'),
        result('arena', 'writing', 'a', 1250, '1240–1260 · bounds'),
        result('idx', '', 'a', 0.12),
        result('idx', '', 'e', 0.3),
        result('mc', 'code', 'a', 20),
        result('mc', 'code', 'b', 25),
        result('mc', 'code', 'd', 30),
        result('mc', 'code', 'e', 15),
      ],
      crowd: {
        stances: ['positive', 'critical', 'mixed', 'neutral'],
        cells: {},
        tags: {},
        pending: {},
        noJob: {},
        counts: {
          'model|a': { code: month([90, 10, 0, 0]) },
          'model|b': { code: month([15, 5, 0, 0]) },
        },
        themes: {},
        comments: {},
      },
      preferences: [],
      coverage: { sources: [], rows: [], pending: [], tagged: [] },
      usage: null,
      namedBehindSignIn: false,
      outlook: recordFixtures.outlook,
      local: {
        ...recordFixtures.local,
        models: recordFixtures.local.models.map((entry) => ({
          ...entry,
          memory: { ...entry.memory, gb: entry.modelId === 'a' ? 60 : 30 },
        })),
      },
    }),
  );
}

const route = (change: Partial<ShortlistRoute> = {}): ShortlistRoute => ({
  ...home,
  ...change,
});

const ids = (rows: readonly { model: { id: string } }[]) =>
  rows.map((row) => row.model.id);
const benchmarks = (columns: readonly { benchmark: { id: string } }[]) =>
  columns.map((column) => column.benchmark.id);

function bench(data: ReturnType<typeof makeData>, id: string) {
  const found = data.benchmarkById.get(id);
  assert.ok(found);
  return found;
}

test('each answer says how many models it removed', () => {
  const { rows } = shortlistBase(makeData());
  const first = narrow(rows, route());
  assert.equal(first.total, 5);
  assert.deepEqual(first.steps, [{ removed: 1, label: 'not current' }]);
  assert.deepEqual(ids(first.rows), ['a', 'b', 'd', 'e']);

  // On this machine keeps the default 48 GB: a is too large and d and e
  // have no recorded size.
  const local = narrow(rows, route({ runs: 'local' }));
  assert.deepEqual(local.steps, [
    { removed: 1, label: 'not current' },
    { removed: 3, label: 'not recorded as fitting 48 GB' },
  ]);
  assert.deepEqual(ids(local.rows), ['b']);
  assert.deepEqual(
    ids(narrow(rows, route({ runs: 'local', memory: 75 })).rows),
    ['a', 'b'],
  );
  const small = narrow(rows, route({ runs: 'local', memory: 22 }));
  assert.deepEqual(small.steps, [
    { removed: 1, label: 'not current' },
    { removed: 4, label: 'not recorded as fitting 22 GB' },
  ]);
  // The memory answers nothing unless the model runs on this machine.
  assert.deepEqual(narrow(rows, route({ memory: 22 })).steps, [
    { removed: 1, label: 'not current' },
  ]);

  // A ceiling removes the models over it, then those without a price.
  const cheap = narrow(rows, route({ price: 5 }));
  assert.deepEqual(cheap.steps, [
    { removed: 1, label: 'not current' },
    { removed: 2, label: 'over $5 output' },
    { removed: 1, label: 'no API price recorded' },
  ]);
  assert.deepEqual(ids(cheap.rows), ['d']);

  const priced = narrow(rows, route({ runs: 'priced', current: false }));
  assert.deepEqual(priced.steps, [
    { removed: 1, label: 'no API price recorded' },
  ]);
  assert.equal(priced.rows.length, 4);
});

test('with no model left, each answer that would leave some is named', () => {
  const { rows } = shortlistBase(makeData());
  const answers = route({ runs: 'local', price: 1 });
  assert.equal(narrow(rows, answers).rows.length, 0);
  assert.deepEqual(
    advice(rows, answers).map((entry) => [entry.label, entry.left]),
    [['setting Output price to Any', 1]],
  );
  // The smallest larger memory that leaves a model is offered.
  const small = route({ runs: 'local', memory: 22 });
  assert.deepEqual(
    advice(rows, small).map((entry) => [entry.label, entry.change, entry.left]),
    [
      ['choosing more memory (48 GB)', { memory: 48 }, 1],
      ['setting Runs to Any', { runs: 'any' }, 4],
    ],
  );
});

test('no job is the first job, any is every job, and an unknown id is never replaced', () => {
  const data = makeData();
  const job = (change: Partial<ShortlistRoute>) => {
    const choice = chosenJob(data, route(change));
    return choice.kind === 'job'
      ? choice.job.id
      : choice.kind === 'unknown'
        ? `unknown ${choice.id}`
        : 'any';
  };
  assert.equal(job({}), 'code');
  assert.equal(job({ job: 'any' }), 'any');
  assert.equal(job({ job: 'writing' }), 'writing');
  assert.equal(job({ job: 'nope' }), 'unknown nope');
  // An old job that is no longer one shows every job, as the notice says.
  assert.equal(job({ retired: 'old' }), 'any');
  const list = buildShortlist(
    data,
    shortlistBase(data),
    route({ job: 'nope' }),
  );
  assert.equal(list.offer, null);
  assert.equal(list.order, null);
});

test('a job offers its own benchmarks, else its parent’s, else the general index', () => {
  const data = makeData();
  const { columns } = shortlistBase(data);
  const offer = (id: string) => {
    const choice = chosenJob(data, route({ job: id }));
    assert.notEqual(choice.kind, 'unknown');
    if (choice.kind === 'unknown') return null;
    return offeredBenchmarks(data, columns, choice);
  };
  const code = offer('code');
  assert.deepEqual(benchmarks(code?.columns ?? []), ['tb', 'ag', 'mc']);
  assert.equal(code?.note, '');
  assert.equal(code?.label, 'Write code');
  const review = offer('review');
  assert.deepEqual(benchmarks(review?.columns ?? []), ['tb', 'ag', 'mc']);
  assert.equal(
    review?.note,
    'No benchmark is recorded for “Review code”; using the benchmarks for “Write code”.',
  );
  const extraction = offer('extraction');
  assert.deepEqual(benchmarks(extraction?.columns ?? []), ['idx']);
  assert.equal(
    extraction?.note,
    'No benchmark is recorded for “Extract data”; ordered by the general index.',
  );
  assert.deepEqual(benchmarks(offer('any')?.columns ?? []), ['idx']);
  assert.equal(offer('any')?.label, 'General index');
});

test('Brief’s benchmark orders the job; one asked for is kept while offered', () => {
  const data = makeData();
  const base = shortlistBase(data);
  const choice = chosenJob(data, route());
  assert.equal(choice.kind, 'job');
  if (choice.kind !== 'job') return;
  const offer = offeredBenchmarks(data, base.columns, choice);
  const left = narrow(base.rows, route()).rows;
  // mc covers the most models left, but Brief orders the job by tb.
  const preferred = briefBenchmark(data, choice.job, left)?.id ?? null;
  assert.equal(preferred, 'tb');
  const choices = orderChoices(base.columns, offer, left, preferred);
  assert.deepEqual(
    choices.map((entry) => [entry.column.benchmark.id, entry.covered]),
    [
      ['tb', 3],
      ['mc', 4],
      ['ag', 1],
    ],
  );
  assert.equal(
    chosenOrder(choices, null, preferred)?.column.benchmark.id,
    'tb',
  );
  assert.equal(
    buildShortlist(data, base, route()).order?.column.benchmark.id,
    'tb',
  );
  assert.equal(
    chosenOrder(choices, 'ag', preferred)?.column.benchmark.id,
    'ag',
  );
  // A benchmark the job does not offer is ignored.
  assert.equal(
    chosenOrder(choices, 'fix', preferred)?.column.benchmark.id,
    'tb',
  );
  // Changing another answer keeps the one asked for.
  const kept = buildShortlist(data, base, route({ order: 'ag', price: 15 }));
  assert.equal(kept.order?.column.benchmark.id, 'ag');
  assert.equal(kept.orderNote, '');
  // A sub-job whose own benchmark covers two of the models left is ordered,
  // as on Brief, by its parent's, which is offered with its own.
  const debug = buildShortlist(data, base, route({ job: 'debug' }));
  assert.equal(debug.order?.column.benchmark.id, 'tb');
  assert.deepEqual(
    debug.choices.map((entry) => entry.column.benchmark.id),
    ['tb', 'fix'],
  );
  assert.equal(
    debug.orderNote,
    'The benchmark of “Fix bugs” has results for only 2 models left, so, as on Brief, it is ordered by the benchmark of “Write code”.',
  );
});

test('without a result on Brief’s benchmark, the one covering the most models left orders', () => {
  const data = makeData();
  const base = shortlistBase(data);
  // Review code has no benchmark of its own, so Brief has no measure.
  const review = buildShortlist(data, base, route({ job: 'review' }));
  assert.equal(review.brief, null);
  assert.equal(review.order?.column.benchmark.id, 'mc');
  // Brief's benchmark with no model left on it gives way.
  const choice = chosenJob(data, route());
  if (choice.kind !== 'job') return;
  const offer = offeredBenchmarks(data, base.columns, choice);
  const onlyD = base.rows.filter((row) => row.model.id === 'd');
  const choices = orderChoices(base.columns, offer, onlyD, 'tb');
  assert.equal(chosenOrder(choices, null, 'tb')?.column.benchmark.id, 'mc');
  // Any job keeps the general index.
  const any = buildShortlist(data, base, route({ job: 'any' }));
  assert.equal(any.brief, null);
  assert.equal(any.order?.column.benchmark.id, 'idx');
});

test('the list is ordered by the benchmark, highest first, and models without a result are apart', () => {
  const data = makeData();
  const list = buildShortlist(data, shortlistBase(data), route());
  assert.deepEqual(ids(list.ordered), ['a', 'b', 'e']);
  assert.deepEqual(ids(list.without), ['d']);
  assert.deepEqual(
    list.extras.map((entry) => entry.column.benchmark.id),
    ['mc', 'ag'],
  );
  // a is highest and b's interval overlaps a's; e published none.
  assert.deepEqual([...list.marked], ['a', 'b']);
  // One result is not a comparison: nothing is marked.
  const one = buildShortlist(
    data,
    shortlistBase(data),
    route({ runs: 'local' }),
  );
  assert.deepEqual(ids(one.ordered), ['b']);
  assert.equal(one.marked.size, 0);
  // Each row carries the model's recorded size.
  assert.equal(one.ordered[0]?.local?.memory.gb, 30);
  assert.equal(list.without[0]?.local, null);
  // Places count every model, the previous one included.
  const at = list.order?.at ?? -1;
  assert.deepEqual(
    list.ordered.map((row) => row.cells[at]?.rank),
    [1, 2, 3],
  );
  assert.equal(list.order?.column.models, 4);
  const any = buildShortlist(
    data,
    shortlistBase(data),
    route({ job: 'any', current: false }),
  );
  assert.deepEqual(ids(any.ordered), ['e', 'a']);
  assert.deepEqual(ids(any.without), ['b', 'c', 'd']);
});

test('pins the records do not have are ignored and the order pinned is kept', () => {
  const data = makeData();
  const list = buildShortlist(
    data,
    shortlistBase(data),
    route({ pins: ['zz', 'c', 'a'] }),
  );
  assert.deepEqual(ids(list.pinned), ['c', 'a']);
});

test('an interval is printed as published and the bar spans the recorded results', () => {
  const data = makeData();
  const base = shortlistBase(data);
  const list = buildShortlist(data, base, route());
  const a = list.ordered[0]?.cells[list.order?.at ?? -1];
  assert.ok(a);
  assert.deepEqual(publishedInterval(a.value), {
    figure: '±3',
    basis: '95% confidence interval',
  });
  const e = list.ordered[2]?.cells[list.order?.at ?? -1];
  assert.ok(e);
  assert.equal(publishedInterval(e.value), null);
  assert.ok(list.order);
  if (!list.order) return;
  assert.deepEqual(barRange(base.rows, list.order), [0, 100]);
  assert.equal(barNote(bench(data, 'tb'), [0, 100]), 'Bar: 0 to 100%.');
  const writing = buildShortlist(
    data,
    base,
    route({ job: 'writing', current: false }),
  );
  assert.ok(writing.order);
  if (!writing.order) return;
  assert.deepEqual(barRange(base.rows, writing.order), [1250, 1300]);
  assert.equal(
    barNote(bench(data, 'arena'), [1250, 1300]),
    'Bar: lowest (1,250) to highest (1,300) recorded result.',
  );
  assert.equal(barShare(1275, [1250, 1300]), 50);
  assert.equal(barShare(120, [0, 100]), 100);
});

test('the comparison lists the job’s benchmarks first and says what it leaves out', () => {
  const data = makeData();
  const base = shortlistBase(data);
  const list = buildShortlist(
    data,
    base,
    route({ job: 'writing', pins: ['a', 'c'] }),
  );
  const shown = comparison(data, base.columns, list.offer, list.pinned, false);
  assert.deepEqual(
    shown.groups.map((group) => [
      group.label,
      benchmarks(group.entries.map((entry) => entry.column)),
    ]),
    [
      ['Writing', ['arena']],
      ['Write code', ['tb', 'ag', 'mc']],
      ['Fix bugs', ['fix']],
      ['General index', ['idx']],
    ],
  );
  assert.equal(shown.empty, 0);
  const shared = comparison(data, base.columns, list.offer, list.pinned, true);
  assert.deepEqual(
    shared.groups.map((group) => group.label),
    ['Writing', 'Write code'],
  );
  assert.equal(shared.unshared, 3);
  const d = buildShortlist(data, base, route({ pins: ['d'] }));
  assert.equal(
    comparison(data, base.columns, d.offer, d.pinned, false).empty,
    5,
  );
});

test('short names, sources and the stated limit of an arena rating', () => {
  const data = makeData();
  const named = (id: string, name: string) => ({ ...bench(data, id), name });
  assert.equal(
    shortName(named('arena', 'Text Arena · coding')),
    'Text: coding',
  );
  assert.equal(
    shortName(named('arena', 'Agent Arena · overall')),
    'Agent Arena',
  );
  assert.equal(
    shortName(named('tb', 'GPQA Diamond (Epoch run)')),
    'GPQA Diamond',
  );
  assert.equal(
    shortName(named('tb', 'SWE-rebench · May–July 2026')),
    'SWE-rebench',
  );
  assert.equal(shortName(bench(data, 'tb')), 'Bench tb');
  assert.equal(sourceLabel(bench(data, 'arena')), 'LMArena');
  assert.equal(sourceLabel(bench(data, 'tb')), 'Published results');
  assert.equal(
    measuresText(bench(data, 'arena')),
    'What arena measures. Preference votes, not a pass rate.',
  );
  assert.equal(measuresText(bench(data, 'tb')), 'What tb measures.');
  assert.equal(contextText(null), null);
  assert.equal(contextText(1_000_000), '1M tokens');
  assert.equal(contextText(200_000), '200K tokens');
});
