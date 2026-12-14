import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareBrief } from '../src/lib/brief.ts';
import { coreSchema } from '../src/lib/core-schema.ts';
import {
  calculationText,
  defaultMemory,
  fits,
  memoryFrom,
  memorySourceText,
  memoryText,
  parametersText,
  tierLabel,
} from '../src/lib/local.ts';
import recordFixtures from './fixtures/records.json' with { type: 'json' };

// The fixture's local block: a needs 19 GB as its source states, with 3.4B
// of 26.4B parameters active; b is a dense 27B model whose 18 GB is computed.

function core(local: unknown = recordFixtures.local) {
  const source = {
    fetchedAt: '2026-11-01',
    checkedAt: '2026-11-01',
    attribution: 'Synthetic.',
    records: 0,
  };
  return {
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
      version: 1,
      status: 'draft',
      list: [{ id: 'code', label: 'Write code', benchmarks: [] }],
      categories: {},
      guide: [],
    },
    models: ['a', 'b', 'c'].map((id) => ({
      id,
      name: `Model ${id.toUpperCase()}`,
      provider: 'Lab',
      status: 'current',
      input: null,
      output: null,
      priceUrl: '',
      contextTokens: null,
    })),
    lines: [],
    benchmarks: [],
    measured: [],
    crowd: {
      stances: ['positive', 'critical', 'mixed', 'neutral'],
      counts: {},
      themes: {},
      comments: {},
      cells: {},
      pending: {},
      noJob: {},
      tags: {},
    },
    preferences: [],
    coverage: { sources: [], rows: [], pending: [], tagged: [] },
    usage: null,
    namedBehindSignIn: false,
    outlook: recordFixtures.outlook,
    local,
  };
}

const data = () => prepareBrief(coreSchema.parse(core()));

function entry(id: string) {
  const found = data().localById.get(id);
  assert.ok(found);
  return found;
}

test('a model fits at its own figure and not one below; no entry never fits', () => {
  const a = entry('a');
  assert.equal(a.memory.gb, 19);
  assert.ok(fits(a, 19));
  assert.ok(fits(a, 22));
  assert.ok(!fits(a, 18));
  assert.ok(!fits(a, 18.9));
  assert.equal(data().localById.get('c'), undefined);
  for (const gb of [22, 48, 400]) {
    assert.ok(!fits(data().localById.get('c'), gb));
    assert.ok(!fits(null, gb));
  }
});

test('the row reads the memory needed, its source and the parameters', () => {
  const local = data().core.local;
  const a = entry('a');
  const b = entry('b');
  assert.equal(memoryText(a), '19 GB');
  assert.equal(parametersText(a), '3.4B active of 26.4B');
  assert.equal(parametersText(b), '27B');
  assert.equal(calculationText(local, a), '26.4B × 0.606 GB × 1.10');
  assert.equal(
    memorySourceText(local, a),
    'Published size for a quantised build.',
  );
  assert.match(
    memorySourceText(local, b),
    /^Computed: 27B × 0\.606 GB × 1\.10 = 18 GB\. /,
  );
});

test('each memory choice has its tier label, 48 GB by default', () => {
  const local = data().core.local;
  assert.equal(defaultMemory, 48);
  assert.equal(
    tierLabel(local, 48),
    '64 GB Mac at default settings, or two 24 GB cards',
  );
  assert.equal(tierLabel(local, 64), '');
  assert.equal(memoryFrom('100'), 100);
  assert.equal(memoryFrom('64'), null);
  assert.equal(memoryFrom(null), null);
});

test('core.json must carry a local block of the agreed shape', () => {
  assert.ok(coreSchema.safeParse(core()).success);
  const { local: _local, ...without } = core();
  assert.ok(!coreSchema.safeParse(without).success);
  const block = recordFixtures.local;
  const first = block.models[0];
  assert.ok(first);
  const rejected: [string, unknown][] = [
    ['an extra key', { ...block, outlook: {} }],
    [
      'tiers that are not the choices',
      { ...block, tiers: block.tiers.slice(1) },
    ],
    [
      'a model the list does not have',
      { ...block, models: [{ ...first, modelId: 'zz' }] },
    ],
    ['a repeated model', { ...block, models: [first, first] }],
    [
      'more active than total parameters',
      {
        ...block,
        models: [
          { ...first, parameters: { ...first.parameters, activeB: 30 } },
        ],
      },
    ],
    [
      'a memory basis that is not stated or computed',
      {
        ...block,
        models: [{ ...first, memory: { ...first.memory, basis: 'guessed' } }],
      },
    ],
    [
      'a source that is not a web address',
      {
        ...block,
        models: [{ ...first, memory: { ...first.memory, url: 'file:///x' } }],
      },
    ],
  ];
  for (const [why, local] of rejected)
    assert.ok(!coreSchema.safeParse(core(local)).success, why);
});
