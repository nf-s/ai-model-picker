import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMatrix,
  cellText,
  comparedRows,
  highest,
  matrixColumns,
} from '../src/lib/benchmark-matrix.ts';
import type { MatrixFilters } from '../src/lib/benchmark-matrix.ts';
import { prepareBrief } from '../src/lib/brief.ts';
import { coreSchema } from '../src/lib/core-schema.ts';
import type { EvidenceRecord } from '../src/lib/records.ts';
import recordFixtures from './fixtures/records.json' with { type: 'json' };

// A small invented core.json: models a to d, a coding job with a sub-job, a
// writing job, and five benchmarks listed out of job order: a general index,
// an arena rating for writing, a percentage for each coding job and one
// without a result. Model d has no result. a needs 19 GB to run locally, b
// 18 GB and c 40 GB; d has no recorded size.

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
  options: { interval?: string; n?: number } = {},
): EvidenceRecord {
  return {
    id: `bm:${bench}-${model}-${options.n ?? 0}`,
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
    x: {
      b: bench,
      score,
      config: `${model} config`,
      cost: null,
      interval: options.interval ?? '',
    },
    checked: '2026-11-01',
  };
}

const month = (counts: number[]) => ({ '2026-10': counts });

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
          { id: 'code', label: 'Write code', benchmarks: ['tb'] },
          {
            id: 'debug',
            label: 'Fix bugs',
            parent: 'code',
            benchmarks: ['fix'],
          },
          { id: 'writing', label: 'Writing', benchmarks: ['arena'] },
        ],
        categories: { general: '', coding: 'code' },
        guide: [],
      },
      models: ['a', 'b', 'c', 'd'].map((id) => ({
        id,
        name: `Model ${id.toUpperCase()}`,
        provider: 'Lab One',
        status: 'current',
        input: null,
        output: null,
        priceUrl: '',
        contextTokens: null,
      })),
      lines: [],
      benchmarks: [
        benchmark('idx', 'Index points', 'index'),
        benchmark('arena', 'Arena rating', 'rating'),
        benchmark('tb', 'Resolved tasks (%)', 'percent'),
        benchmark('fix', 'Fixed bugs (%)', 'percent'),
        benchmark('none', 'Solved (%)', 'percent'),
      ],
      measured: [
        // tb: a leads with its second configuration lower; b's interval
        // overlaps a's; c is far below.
        result('tb', 'code', 'a', 60, { interval: '±3 · 95%', n: 1 }),
        result('tb', 'code', 'a', 70, { interval: '±3 · 95%' }),
        result('tb', 'code', 'b', 68, { interval: '±3 · 95%' }),
        result('tb', 'code', 'c', 40, { interval: '±3 · 95%' }),
        // fix: a tie with no interval.
        result('fix', 'debug', 'a', 50),
        result('fix', 'debug', 'b', 50),
        // arena: c leads and a's bounds stop short of c's.
        result('arena', 'writing', 'c', 1300, {
          interval: '1290–1310 · bounds',
        }),
        result('arena', 'writing', 'a', 1250, {
          interval: '1240–1260 · bounds',
        }),
        result('idx', '', 'a', 0.1234),
      ],
      crowd: {
        stances: ['positive', 'critical', 'mixed', 'neutral'],
        cells: {},
        tags: {},
        pending: {},
        noJob: {},
        counts: {
          'model|a': { code: month([90, 10, 0, 0]) },
          'model|b': { code: month([10, 5, 0, 0]), '': month([5, 0, 0, 0]) },
          'model|c': { code: month([20, 0, 0, 0]) },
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
        models: [
          ...recordFixtures.local.models,
          {
            ...recordFixtures.local.models[0],
            modelId: 'c',
            memory: {
              gb: 40,
              basis: 'stated',
              url: 'https://example.test/c/build',
              note: '',
            },
          },
        ],
      },
    }),
  );
}

const all: MatrixFilters = {
  inScope: () => true,
  memory: null,
  job: null,
  sort: null,
};

const ids = (rows: readonly { model: { id: string } }[]) =>
  rows.map((row) => row.model.id);
const benchmarks = (columns: readonly { benchmark: { id: string } }[]) =>
  columns.map((column) => column.benchmark.id);

test('the columns are the benchmarks with a result, in job order, a general index last', () => {
  const data = makeData();
  const matrix = buildMatrix(data, all);
  assert.deepEqual(benchmarks(matrix.columns), ['tb', 'fix', 'arena', 'idx']);
  assert.deepEqual(
    matrix.groups.map((group) => [group.label, group.columns]),
    [
      ['Write code', 1],
      ['Fix bugs', 1],
      ['Writing', 1],
      ['General index', 1],
    ],
  );
  assert.deepEqual(
    matrix.columns.map((column) => column.models),
    [3, 2, 2, 1],
  );
});

test('a job keeps its own benchmarks and its sub-jobs’', () => {
  const data = makeData();
  assert.deepEqual(benchmarks(matrixColumns(data, 'code')), ['tb', 'fix']);
  assert.deepEqual(benchmarks(matrixColumns(data, 'debug')), ['fix']);
  const writing = buildMatrix(data, { ...all, job: 'writing' });
  assert.deepEqual(benchmarks(writing.columns), ['arena']);
  assert.deepEqual(ids(writing.rows), ['a', 'c']);
  // b and d have no result on the writing benchmark.
  assert.equal(writing.without, 2);
});

test('a cell is the model’s best result and a model without one has an empty cell', () => {
  const matrix = buildMatrix(makeData(), all);
  const [a, b, c] = matrix.rows;
  assert.deepEqual(ids(matrix.rows), ['a', 'b', 'c']);
  assert.equal(matrix.without, 1);
  assert.deepEqual(
    a?.cells.map((cell) => cell?.value.n ?? null),
    [70, 50, 1250, 0.1234],
  );
  assert.deepEqual(
    b?.cells.map((cell) => cell?.value.n ?? null),
    [68, 50, null, null],
  );
  assert.equal(a?.results, 4);
  assert.equal(c?.results, 2);
});

test('rows are ordered by the chosen benchmark, a model without a result last', () => {
  const data = makeData();
  assert.deepEqual(ids(buildMatrix(data, { ...all, sort: 'arena' }).rows), [
    'c',
    'a',
    'b',
  ]);
  // A benchmark that is not a column leaves the order by number of results.
  assert.deepEqual(ids(buildMatrix(data, { ...all, sort: 'none' }).rows), [
    'a',
    'b',
    'c',
  ]);
});

test('places count every model, whatever the filters, and equal scores share one', () => {
  const data = makeData();
  const matrix = buildMatrix(data, {
    ...all,
    inScope: (id) => id !== 'a',
  });
  assert.deepEqual(ids(matrix.rows), ['b', 'c']);
  assert.deepEqual(
    matrix.rows.map((row) => row.cells[0]?.rank),
    [2, 3],
  );
  assert.equal(matrix.rows[0]?.cells[1]?.rank, 1);
});

test('a memory choice keeps the models recorded as fitting it', () => {
  const data = makeData();
  const rows = buildMatrix(data, all).rows;
  // Each row carries the model's recorded size, or null.
  assert.deepEqual(
    rows.map((row) => row.local?.memory.gb ?? null),
    [19, 18, 40],
  );
  const d = comparedRows(data, matrixColumns(data, null), ['d']);
  assert.equal(d[0]?.local, null);
  // c's 40 GB is over 22; d has no size and never fits.
  const small = buildMatrix(data, { ...all, memory: 22 });
  assert.deepEqual(ids(small.rows), ['a', 'b']);
  assert.equal(small.without, 0);
  assert.deepEqual(ids(buildMatrix(data, { ...all, memory: 48 }).rows), [
    'a',
    'b',
    'c',
  ]);
  assert.equal(buildMatrix(data, { ...all, memory: 400 }).without, 0);
});

test('the models compared keep the order chosen, with or without a result', () => {
  const data = makeData();
  const columns = matrixColumns(data, null);
  const rows = comparedRows(data, columns, ['c', 'unknown', 'd', 'a']);
  assert.deepEqual(ids(rows), ['c', 'd', 'a']);
  assert.equal(rows[1]?.results, 0);
});

test('the highest result is marked with every result whose interval overlaps it', () => {
  const data = makeData();
  const columns = matrixColumns(data, null);
  const marked = (models: string[], bench: string) => [
    ...highest(
      comparedRows(data, columns, models),
      benchmarks(columns).indexOf(bench),
    ),
  ];
  assert.deepEqual(marked(['c', 'b', 'a'], 'tb'), ['b', 'a']);
  assert.deepEqual(marked(['a', 'b'], 'fix'), ['a', 'b']);
  assert.deepEqual(marked(['a', 'c'], 'arena'), ['c']);
  // One result among the models compared is not a comparison.
  assert.deepEqual(marked(['a', 'd'], 'tb'), []);
  assert.deepEqual(marked(['a', 'b', 'c'], 'idx'), []);
});

test('a share keeps its sign and a rating or an index is a plain number', () => {
  const data = makeData();
  const bench = (id: string) => {
    const found = data.benchmarkById.get(id);
    assert.ok(found);
    return found;
  };
  assert.equal(cellText(38.46, bench('tb')), '38.5%');
  assert.equal(cellText(37, bench('tb')), '37%');
  assert.equal(cellText(1523.4, bench('arena')), '1,523.4');
  assert.equal(cellText(0.00712, bench('idx')), '0.007');
  assert.equal(cellText(-0.0381, bench('idx')), '-0.038');
});
