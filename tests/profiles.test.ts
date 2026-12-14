import assert from 'node:assert/strict';
import test from 'node:test';
import { publishedInterval } from '../src/lib/benchmark-matrix.ts';
import { prepareBrief } from '../src/lib/brief.ts';
import { coreSchema } from '../src/lib/core-schema.ts';
import {
  addToSlots,
  axisPosition,
  defaultSet,
  intervalSpan,
  isSet,
  modelMatches,
  pins,
  place,
  profileColumns,
  profileGroups,
  profileSets,
  removeFromSlots,
  resolveSlots,
  resultCount,
  setSlots,
  sharedColumns,
  tickPositions,
} from '../src/lib/profiles.ts';
import type { EvidenceRecord } from '../src/lib/records.ts';
import recordFixtures from './fixtures/records.json' with { type: 'json' };

// A small invented core.json: models a to g (f previous, g a preview), a
// coding job and a writing job, and four benchmarks listed out of job order:
// a general index, an arena rating for writing, a percentage for coding and
// one without a result. a needs 19 GB to run locally, b 18 GB and c 40 GB;
// the others have no recorded size.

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
  options: { interval?: string; n?: number; cost?: number } = {},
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
      cost: options.cost ?? null,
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
  const status: Record<string, string> = { f: 'previous', g: 'preview' };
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
          { id: 'writing', label: 'Writing', benchmarks: ['arena'] },
        ],
        categories: { general: '', coding: 'code' },
        guide: [],
      },
      models: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => ({
        id,
        name: `Model ${id.toUpperCase()}`,
        provider: id === 'e' ? 'Other Lab' : 'Lab One',
        status: status[id] ?? 'current',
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
        benchmark('none', 'Solved (%)', 'percent'),
      ],
      measured: [
        // tb: a's best is its second configuration; b's interval runs past
        // the top of the axis, c's past the bottom.
        result('tb', 'code', 'a', 60, { interval: '±3 · 95%', n: 1 }),
        result('tb', 'code', 'a', 70, {
          interval: '±3 · 95% confidence interval',
          cost: 1.5,
        }),
        result('tb', 'code', 'b', 72, { interval: '±4 · 95%' }),
        result('tb', 'code', 'c', 40, { interval: '±5 · 95%' }),
        result('tb', 'code', 'f', 70),
        result('tb', 'code', 'g', 50),
        // arena: bounds as the source published them.
        result('arena', 'writing', 'c', 1300, {
          interval: '1290–1310 · bounds',
        }),
        result('arena', 'writing', 'a', 1250, { interval: '1240–1260' }),
        result('arena', 'writing', 'f', 1280),
        result('idx', '', 'a', 0.5),
        result('idx', '', 'f', 0.4),
      ],
      crowd: {
        stances: ['positive', 'critical', 'mixed', 'neutral'],
        cells: {},
        tags: {},
        pending: {},
        noJob: {},
        counts: {
          'model|a': { code: month([90, 10, 0, 0]) },
          'model|b': { code: month([20, 0, 0, 0]) },
          'model|c': { code: month([11, 0, 0, 0]) },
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

const ids = (columns: readonly { benchmark: { id: string } }[]) =>
  columns.map((column) => column.benchmark.id);

function column(data: ReturnType<typeof makeData>, id: string) {
  const found = profileColumns(data).find((entry) => entry.benchmark.id === id);
  assert.ok(found);
  return found;
}

function value(
  data: ReturnType<typeof makeData>,
  bench: string,
  model: string,
) {
  const found = column(data, bench).values.get(model);
  assert.ok(found);
  return found;
}

test('the strips are the benchmarks with a result, by job, a general index last', () => {
  const data = makeData();
  const columns = profileColumns(data);
  assert.deepEqual(ids(columns), ['tb', 'arena', 'idx']);
  assert.deepEqual(
    profileGroups(data, columns).map((group) => [
      group.label,
      ids(group.columns),
    ]),
    [
      ['Write code', ['tb']],
      ['Writing', ['arena']],
      ['General index', ['idx']],
    ],
  );
});

test('each strip runs from its lowest to its highest best result', () => {
  const data = makeData();
  const tb = column(data, 'tb');
  // a's best of two configurations is 70.
  assert.equal(tb.values.get('a')?.n, 70);
  assert.equal(tb.bottom, 40);
  assert.equal(tb.top, 72);
  const arena = column(data, 'arena');
  assert.deepEqual([arena.bottom, arena.top], [1250, 1300]);
  assert.equal(axisPosition(tb, 40), 0);
  assert.equal(axisPosition(tb, 72), 100);
  assert.equal(axisPosition(tb, 56), 50);
  // Past an end is held to it.
  assert.equal(axisPosition(tb, 80), 100);
  // One result sits in the middle.
  assert.equal(axisPosition({ bottom: 3, top: 3 }, 3), 50);
});

test('a grey tick for every model with a result', () => {
  const data = makeData();
  const ticks = tickPositions(column(data, 'tb'));
  assert.equal(ticks.length, 5);
  assert.deepEqual(
    [...ticks].sort((a, b) => a - b),
    [0, 31.25, 93.75, 93.75, 100],
  );
});

test('an interval past an axis end is cut there and marked open', () => {
  const data = makeData();
  const tb = column(data, 'tb');
  // b: 68 to 76 on an axis ending at 72.
  assert.deepEqual(intervalSpan(tb, value(data, 'tb', 'b')), {
    from: 87.5,
    to: 100,
    openLow: false,
    openHigh: true,
  });
  // c: 35 to 45 on an axis starting at 40.
  assert.deepEqual(intervalSpan(tb, value(data, 'tb', 'c')), {
    from: 0,
    to: 15.625,
    openLow: true,
    openHigh: false,
  });
  // a: 67 to 73 runs past the top too.
  assert.equal(intervalSpan(tb, value(data, 'tb', 'a'))?.openHigh, true);
  // No published interval, nothing drawn.
  assert.equal(intervalSpan(tb, value(data, 'tb', 'f')), null);
  const arena = column(data, 'arena');
  assert.deepEqual(intervalSpan(arena, value(data, 'arena', 'c')), {
    from: 80,
    to: 100,
    openLow: false,
    openHigh: true,
  });
});

test('the interval is printed as published, with its basis apart', () => {
  const data = makeData();
  assert.deepEqual(publishedInterval(value(data, 'tb', 'a')), {
    figure: '±3',
    basis: '95% confidence interval',
  });
  assert.deepEqual(publishedInterval(value(data, 'arena', 'c')), {
    figure: '1290–1310',
    basis: 'bounds',
  });
  assert.deepEqual(publishedInterval(value(data, 'arena', 'a')), {
    figure: '1240–1260',
    basis: '',
  });
  assert.equal(publishedInterval(value(data, 'tb', 'f')), null);
  // The cost is the best configuration's.
  assert.equal(value(data, 'tb', 'a').cost, 1.5);
});

test('places count the models with a result and equal results share one', () => {
  const data = makeData();
  const tb = column(data, 'tb');
  assert.deepEqual(place(tb, value(data, 'tb', 'b')), { rank: 1, of: 5 });
  assert.deepEqual(place(tb, value(data, 'tb', 'a')), { rank: 2, of: 5 });
  assert.deepEqual(place(tb, value(data, 'tb', 'f')), { rank: 2, of: 5 });
  assert.deepEqual(place(tb, value(data, 'tb', 'c')), { rank: 5, of: 5 });
});

test('the two sets are On this machine and the current models with most results', () => {
  const data = makeData();
  const columns = profileColumns(data);
  assert.equal(resultCount(columns, 'a'), 3);
  assert.equal(resultCount(columns, 'd'), 0);
  // At 22 GB c's 40 GB does not fit.
  assert.deepEqual(profileSets(data, columns, 22)[0]?.ids, ['a', 'b']);
  const sets = profileSets(data, columns, 48);
  assert.deepEqual(
    sets.map((set) => [set.id, set.label, set.ids]),
    [
      ['local', 'On this machine', ['a', 'c', 'b']],
      // f is previous and g a preview; d and e have no result, by name.
      ['current', 'Current, most benchmarks', ['a', 'c', 'b', 'd', 'e']],
    ],
  );
  assert.deepEqual(defaultSet(sets), ['a', 'c', 'b', 'd', 'e']);
});

test('slots keep their place, drop unknown ids and open the default set below two', () => {
  const data = makeData();
  const fallback = ['a', 'b', 'c'];
  assert.deepEqual(resolveSlots(data, ['c', null, 'zz', 'a'], fallback), [
    'c',
    null,
    null,
    'a',
    null,
  ]);
  assert.deepEqual(resolveSlots(data, ['c', 'zz'], fallback), [
    'a',
    'b',
    'c',
    null,
    null,
  ]);
  assert.deepEqual(resolveSlots(data, [], fallback), [
    'a',
    'b',
    'c',
    null,
    null,
  ]);
  // A repeated id counts once.
  assert.deepEqual(resolveSlots(data, ['c', 'c'], fallback)[0], 'a');
  assert.deepEqual(
    pins(data, ['c', null, 'a']).map((pin) => [pin.slot, pin.model.id]),
    [
      [0, 'c'],
      [2, 'a'],
    ],
  );
});

test('a model goes into the first empty slot and a removed slot stays empty', () => {
  assert.deepEqual(addToSlots(['a', null, 'c'], 'd'), [
    'a',
    'd',
    'c',
    null,
    null,
  ]);
  assert.deepEqual(addToSlots(['a', 'b', 'c', 'd', 'e'], 'f'), [
    'a',
    'b',
    'c',
    'd',
    'e',
  ]);
  assert.deepEqual(addToSlots(['a'], 'a'), ['a', null, null, null, null]);
  assert.deepEqual(removeFromSlots(['a', 'b', 'c'], 1), [
    'a',
    null,
    'c',
    null,
    null,
  ]);
  assert.deepEqual(setSlots(['b', 'c']), ['b', 'c', null, null, null]);
  assert.equal(isSet(['c', null, 'b'], ['b', 'c']), true);
  assert.equal(isSet(['c', 'a', 'b'], ['b', 'c']), false);
  assert.equal(isSet([null, null], []), false);
});

test('shared by all pinned keeps the benchmarks each pinned model has a result on', () => {
  const data = makeData();
  const columns = profileColumns(data);
  assert.deepEqual(ids(sharedColumns(columns, ['a', 'f'])), [
    'tb',
    'arena',
    'idx',
  ]);
  assert.deepEqual(ids(sharedColumns(columns, ['a', 'c'])), ['tb', 'arena']);
  assert.deepEqual(ids(sharedColumns(columns, ['a', 'd'])), []);
});

test('adding a model matches its name or provider, unpinned, most results first', () => {
  const data = makeData();
  const columns = profileColumns(data);
  const found = (query: string, slots: (string | null)[]) =>
    modelMatches(data, columns, query, slots).map((model) => model.id);
  assert.deepEqual(found('model', ['a', null, 'c']), ['f', 'b', 'g', 'd', 'e']);
  assert.deepEqual(found('other', []), ['e']);
  assert.deepEqual(found('  ', []), []);
  assert.deepEqual(found('nothing', []), []);
});
