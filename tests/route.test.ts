import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allBenchmarks,
  compareHref,
  defaultOutlook,
  defaultProfiles,
  home,
  lineHref,
  memoryField,
  modelHref,
  navigationHref,
  outlookHref,
  parseRoute,
  profileSlots,
  routeHref,
  shortlistPinLimit,
} from '../src/lib/route.ts';
import { retiredNotice } from '../src/lib/job-rules.ts';
import type { ProfilesRoute, Route, ShortlistRoute } from '../src/lib/route.ts';

test('old Papers links open the Data page at the line on removed papers', () => {
  for (const hash of [
    '#/papers',
    '#/papers?area=coding',
    '#/papers/model%3Agpt-6-astra?area=domain',
    '#/papers/family%3AGPT',
    '#/redesign/papers/family%3AGPT?area=vision',
  ])
    assert.deepEqual(
      parseRoute(hash),
      { view: 'data', section: 'papers' },
      hash,
    );
  assert.equal(routeHref({ view: 'data', section: 'papers' }), '#/data/papers');
  assert.deepEqual(parseRoute('#/data'), { view: 'data', section: null });
  assert.deepEqual(parseRoute('#/data/other'), { view: 'data', section: null });
  for (const route of [
    { view: 'data', section: null },
    { view: 'data', section: 'papers' },
  ] satisfies Route[])
    assert.deepEqual(parseRoute(routeHref(route)), route);
});

test('the benchmark directory and detail links are bookmarkable', () => {
  assert.equal(routeHref(allBenchmarks), '#/benchmarks');
  assert.deepEqual(parseRoute('#/benchmarks'), allBenchmarks);
  assert.deepEqual(parseRoute('#/benchmark/swe'), {
    view: 'benchmark',
    id: 'swe',
  });
  const detail: Route = { view: 'benchmark', id: 'test / benchmark?' };
  assert.deepEqual(parseRoute(routeHref(detail)), detail);
});

test('the Benchmarks table keeps its job, order, memory and chosen models in the address', () => {
  const table: Route = {
    view: 'benchmarks',
    job: 'code',
    models: ['model-b', 'model-a'],
    compare: true,
    memory: 100,
    sort: 'test-bench',
  };
  assert.equal(
    routeHref(table),
    '#/benchmarks?job=code&memory=100&sort=test-bench&models=model-b%2Cmodel-a&compare=1',
  );
  assert.deepEqual(parseRoute(routeHref(table)), table);
  for (const route of [
    { ...allBenchmarks, job: 'code' },
    { ...allBenchmarks, memory: 22 },
    { ...allBenchmarks, memory: 400 },
    { ...allBenchmarks, sort: 'test-bench' },
    { ...allBenchmarks, models: ['model-a'] },
    { ...allBenchmarks, models: ['model-a', 'model-b'], compare: true },
  ] satisfies Route[])
    assert.deepEqual(parseRoute(routeHref(route)), route);
  // A model is listed once, and there is no side-by-side layout without one.
  assert.deepEqual(parseRoute('#/benchmarks?models=a,b,a&compare=1'), {
    ...allBenchmarks,
    models: ['a', 'b'],
    compare: true,
  });
  assert.deepEqual(parseRoute('#/benchmarks?compare=1'), allBenchmarks);
  assert.equal(routeHref({ ...allBenchmarks, compare: true }), '#/benchmarks');
});

test('an old Local use link on the Benchmarks table reads as the default memory', () => {
  assert.deepEqual(parseRoute('#/benchmarks?local=1'), {
    ...allBenchmarks,
    memory: 48,
  });
  assert.equal(
    routeHref(parseRoute('#/benchmarks?job=code&local=1')),
    '#/benchmarks?job=code&memory=48',
  );
  // A memory in the address wins over the old toggle; local=0 is off.
  assert.deepEqual(parseRoute('#/benchmarks?local=1&memory=200'), {
    ...allBenchmarks,
    memory: 200,
  });
  assert.deepEqual(parseRoute('#/benchmarks?local=0'), allBenchmarks);
  // A value that is not a memory choice is ignored.
  assert.deepEqual(parseRoute('#/benchmarks?memory=64'), allBenchmarks);
  assert.deepEqual(parseRoute('#/benchmarks?memory=64&local=1'), {
    ...allBenchmarks,
    memory: 48,
  });
});

test('one field holds the memory choice and ignores anything else', () => {
  const read = (text: string) => memoryField(new URLSearchParams(text));
  assert.equal(read('memory=22'), 22);
  assert.equal(read('memory=400'), 400);
  for (const text of [
    '',
    'memory=',
    'memory=64',
    'memory=48.0',
    'memory=048',
    'memory=48GB',
    'memory=-48',
  ])
    assert.equal(read(text), null, text);
});

test('Local outlook keeps its memory in the address, 48 GB by default', () => {
  assert.deepEqual(defaultOutlook, { view: 'outlook', memory: 48 });
  assert.equal(routeHref(defaultOutlook), '#/outlook?memory=48');
  assert.equal(outlookHref(100), '#/outlook?memory=100');
  assert.deepEqual(parseRoute('#/outlook'), defaultOutlook);
  assert.deepEqual(parseRoute('#/outlook?memory=nope'), defaultOutlook);
  assert.deepEqual(parseRoute('#/outlook?memory=200'), {
    view: 'outlook',
    memory: 200,
  });
  assert.deepEqual(parseRoute('#/redesign/outlook?memory=22'), {
    view: 'outlook',
    memory: 22,
  });
});

const model = (
  id: string,
  job: string | null = null,
  comments = false,
): Route => ({ view: 'model', target: { kind: 'model', id }, job, comments });
const line = (
  name: string,
  job: string | null = null,
  comments = false,
): Route => ({ view: 'model', target: { kind: 'line', name }, job, comments });

test('a model page is addressed by the model id and a line by its name', () => {
  assert.equal(modelHref('gpt-6-2-sol'), '#/model/gpt-6-2-sol');
  assert.equal(lineHref('Claude Opus'), '#/model/line/Claude%20Opus');
  assert.equal(
    modelHref('gpt-6-2-sol', 'debug'),
    '#/model/gpt-6-2-sol?job=debug',
  );
  assert.deepEqual(parseRoute('#/model'), {
    view: 'model',
    target: null,
    job: null,
    comments: false,
  });
  for (const route of [
    model('gpt-6-2-sol'),
    model('a b/c?d', 'code'),
    model('line'),
    line('Claude'),
    line('GPT ?&/', 'writing', true),
    { view: 'model', target: null, job: 'code', comments: false },
  ] satisfies Route[])
    assert.deepEqual(parseRoute(routeHref(route)), route);
});

test('old model, family and Discussion links land on the model or line page', () => {
  const cases: [string, Route][] = [
    ['#/model/model%3Agpt-6-2-sol', model('gpt-6-2-sol')],
    ['#/model/model:gpt-6-2-sol', model('gpt-6-2-sol')],
    ['#/redesign/model/model%3Aa', model('a')],
    ['#/model/family%3AClaude', line('Claude')],
    ['#/model/family%3AClaude%20Opus', line('Claude Opus')],
    ['#/redesign/model/family%3AGPT', line('GPT')],
    ['#/discussion/model%3Agpt-6-2-sol', model('gpt-6-2-sol', null, true)],
    ['#/discussion/family%3AClaude', line('Claude', null, true)],
    ['#/redesign/discussion/model%3Aa', model('a', null, true)],
    [
      '#/discussion',
      { view: 'model', target: null, job: null, comments: false },
    ],
    [
      '#/discussion/',
      { view: 'model', target: null, job: null, comments: false },
    ],
  ];
  for (const [hash, route] of cases)
    assert.deepEqual(parseRoute(hash), route, hash);
});

test('an unknown model id stays in the route for the page to report', () => {
  assert.deepEqual(parseRoute('#/model/no-such-model'), model('no-such-model'));
  assert.deepEqual(parseRoute('#/switch/a/no-such-model?job=code'), {
    ...allBenchmarks,
    job: 'code',
    models: ['a', 'no-such-model'],
    compare: true,
  });
});

test('old Switch addresses land on the Benchmarks table side by side', () => {
  assert.deepEqual(parseRoute('#/switch'), allBenchmarks);
  assert.deepEqual(parseRoute('#/switch/'), allBenchmarks);
  assert.deepEqual(parseRoute('#/switch?job=code'), {
    ...allBenchmarks,
    job: 'code',
  });
  assert.deepEqual(parseRoute('#/switch/a'), {
    ...allBenchmarks,
    models: ['a'],
    compare: true,
  });
  assert.deepEqual(parseRoute('#/switch/a/b?job=debug'), {
    ...allBenchmarks,
    job: 'debug',
    models: ['a', 'b'],
    compare: true,
  });
  assert.deepEqual(parseRoute('#/redesign/switch/a/b'), {
    ...allBenchmarks,
    models: ['a', 'b'],
    compare: true,
  });
  assert.deepEqual(parseRoute('#/switch/x%2Fy/z%20w'), {
    ...allBenchmarks,
    models: ['x/y', 'z w'],
    compare: true,
  });
  assert.deepEqual(parseRoute('#/switch/a/a'), {
    ...allBenchmarks,
    models: ['a'],
    compare: true,
  });
});

test('compareHref addresses two or more models side by side', () => {
  assert.equal(
    compareHref(['a', 'b'], 'code'),
    '#/benchmarks?job=code&models=a%2Cb&compare=1',
  );
  assert.equal(compareHref(['a', 'b']), '#/benchmarks?models=a%2Cb&compare=1');
  assert.equal(compareHref([]), '#/benchmarks');
  const cases: [string[], string | null][] = [
    [['a', 'b'], null],
    [['x/y', 'z w', 'c'], 'debug'],
  ];
  for (const [ids, job] of cases)
    assert.deepEqual(parseRoute(compareHref(ids, job)), {
      ...allBenchmarks,
      job,
      models: [...ids],
      compare: true,
    });
});

test('the account route carries a sign-in error code', () => {
  assert.deepEqual(parseRoute('#/account'), { view: 'account', error: null });
  assert.deepEqual(parseRoute('#/account?error=access_denied'), {
    view: 'account',
    error: 'access_denied',
  });
  assert.equal(
    routeHref({ view: 'account', error: 'invalid_state' }),
    '#/account?error=invalid_state',
  );
});

test('People and person pages are bookmarkable; Expert articles lands on People', () => {
  for (const route of [
    { view: 'people', name: null, job: null },
    { view: 'people', name: 'Ada Example', job: null },
    { view: 'people', name: 'Ada Example', job: 'code' },
    { view: 'people', name: null, job: 'debug' },
  ] satisfies Route[])
    assert.deepEqual(parseRoute(routeHref(route)), route);
  assert.equal(
    routeHref({ view: 'people', name: 'Ada Example', job: 'code' }),
    '#/people/Ada%20Example?job=code',
  );
  assert.deepEqual(parseRoute('#/expert-articles'), {
    view: 'people',
    name: null,
    job: null,
  });
});

test('Brief has its job chooser at #/brief and the job in the address', () => {
  assert.deepEqual(parseRoute('#/brief'), { view: 'brief', job: null });
  assert.deepEqual(parseRoute('#/brief/'), { view: 'brief', job: null });
  assert.deepEqual(parseRoute('#/brief/debug'), {
    view: 'brief',
    job: 'debug',
  });
  for (const route of [
    { view: 'brief', job: null },
    { view: 'brief', job: 'code' },
  ] satisfies Route[])
    assert.deepEqual(parseRoute(routeHref(route)), route);
  assert.equal(routeHref({ view: 'brief', job: null }), '#/brief');
  assert.equal(
    routeHref({ view: 'brief', job: 'interface' }),
    '#/brief/interface',
  );
});

test('an unknown job id stays in the route for Brief to report', () => {
  // Brief shows a notice for a job the job list does not have; the route
  // does not swap in another job.
  assert.deepEqual(parseRoute('#/brief/no-such-job'), {
    view: 'brief',
    job: 'no-such-job',
  });
});

test('old Board links and unknown addresses land on the Shortlist', () => {
  for (const hash of [
    '',
    '#',
    '#/',
    '#/redesign',
    '#/redesign/',
    '#/redesign/board',
    '#/redesign/unknown',
    '#/unknown',
    '#/board',
    '#/board?x=1',
  ])
    assert.deepEqual(parseRoute(hash), home, hash);
  assert.equal(routeHref(home), '#/');
  assert.deepEqual(parseRoute('#/redesign/model/model%3Aa'), model('a'));
});

test('the search route carries the words and the job', () => {
  assert.deepEqual(parseRoute('#/search'), {
    view: 'search',
    words: '',
    job: null,
  });
  const route: Route = {
    view: 'search',
    words: 'opus refactor / 5.5?',
    job: 'code',
  };
  const href = routeHref(route);
  assert.equal(href, '#/search/opus%20refactor%20%2F%205.5%3F?job=code');
  assert.deepEqual(parseRoute(href), route);
});

test('every old address lands as the old-links table says', () => {
  const cases: [string, Route][] = [
    // The Board, the redesign prefix and unknown addresses: the Shortlist.
    ['#/', home],
    ['#/board', home],
    ['#/redesign/board', home],
    ['#/redesign/', home],
    ['#/no-such-view', home],
    ['#/boards/x', home],
    // Switch: the Benchmarks table with the two models side by side.
    [
      '#/switch/a/b?job=code',
      { ...allBenchmarks, job: 'code', models: ['a', 'b'], compare: true },
    ],
    // Model and family keys: the model or line page.
    ['#/model/model:gpt-6-2-sol', model('gpt-6-2-sol')],
    ['#/model/model%3Agpt-6-2-sol', model('gpt-6-2-sol')],
    ['#/redesign/model/model%3Agpt-6-2-sol', model('gpt-6-2-sol')],
    ['#/model/family:Claude', line('Claude')],
    ['#/model/family%3AClaude%20Opus', line('Claude Opus')],
    ['#/redesign/model/family%3AClaude', line('Claude')],
    // Discussion: the same page, Crowd band's thread reader open.
    ['#/discussion/model%3Agpt-6-2-sol', model('gpt-6-2-sol', null, true)],
    ['#/discussion/model:gpt-6-2-sol', model('gpt-6-2-sol', null, true)],
    ['#/discussion/family%3AClaude', line('Claude', null, true)],
    ['#/redesign/discussion/family%3AGPT', line('GPT', null, true)],
    // Papers: the Data page's line on why papers were removed.
    ['#/papers', { view: 'data', section: 'papers' }],
    [
      '#/papers/model%3Agpt-6-astra?area=coding',
      { view: 'data', section: 'papers' },
    ],
    ['#/redesign/papers', { view: 'data', section: 'papers' }],
    // Expert articles: People.
    ['#/expert-articles', { view: 'people', name: null, job: null }],
    ['#/redesign/expert-articles', { view: 'people', name: null, job: null }],
    // Kept routes are unchanged.
    ['#/benchmark/epoch-eci', { view: 'benchmark', id: 'epoch-eci' }],
    ['#/redesign/benchmark/epoch-eci', { view: 'benchmark', id: 'epoch-eci' }],
    ['#/apps', { view: 'apps' }],
    ['#/redesign/apps', { view: 'apps' }],
    ['#/data', { view: 'data', section: null }],
    ['#/redesign/data', { view: 'data', section: null }],
    ['#/account', { view: 'account', error: null }],
  ];
  for (const [hash, route] of cases)
    assert.deepEqual(parseRoute(hash), route, hash);
});

test('a brief can name the surface whose measure orders it', () => {
  const route: Route = { view: 'brief', job: 'code', surface: 'chat-app' };
  assert.equal(routeHref(route), '#/brief/code?surface=chat-app');
  assert.deepEqual(parseRoute('#/brief/code?surface=chat-app'), route);
  // The chooser has no surface.
  assert.deepEqual(parseRoute('#/brief?surface=chat-app'), {
    view: 'brief',
    job: null,
  });
});

// Every job id of the earlier list in an old address: merged and renamed
// jobs land on their new job; jobs that were split or became a field land on
// the chooser (or the page with all jobs) and name the old job for a notice.
const oldJobs: [string, string | null][] = [
  ['coding', 'code'],
  ['bug-fix', 'debug'],
  ['refactor', 'code'],
  ['tests', 'code'],
  ['review', 'review'],
  ['interface', 'interface'],
  ['agents', null],
  ['delegation', null],
  ['planning', 'plan'],
  ['extraction', 'extraction'],
  ['research', 'research'],
  ['analysis', 'documents'],
  ['writing', 'writing'],
  ['reasoning', null],
  ['chat', 'chat'],
  ['images', null],
  ['local', null],
];

for (const [old, current] of oldJobs)
  test(`an old address with the job ${old} lands as the job list says`, () => {
    const retired = current === null ? { retired: old } : {};
    assert.deepEqual(parseRoute(`#/brief/${old}`), {
      view: 'brief',
      job: current,
      ...retired,
    });
    assert.deepEqual(parseRoute(`#/model/gpt-6-astra?job=${old}`), {
      view: 'model',
      target: { kind: 'model', id: 'gpt-6-astra' },
      job: current,
      comments: false,
      ...retired,
    });
    assert.deepEqual(parseRoute(`#/people?job=${old}`), {
      view: 'people',
      name: null,
      job: current,
      ...retired,
    });
    assert.deepEqual(parseRoute(`#/search/opus?job=${old}`), {
      view: 'search',
      words: 'opus',
      job: current,
      ...retired,
    });
    assert.deepEqual(parseRoute(`#/switch/a/b?job=${old}`), {
      ...allBenchmarks,
      job: current,
      models: ['a', 'b'],
      compare: true,
      ...retired,
    });
    assert.deepEqual(parseRoute(`#/shortlist?job=${old}`), {
      ...home,
      job: current === null ? 'any' : current,
      ...retired,
    });
    if (current === null) assert.match(retiredNotice(old), /no job until/);
  });

test('the notice says what became of a job that is no longer one', () => {
  assert.equal(
    retiredNotice('local'),
    '“Local or private use” is now the Setting filter (local), not a job. Its records have no job until the next review.',
  );
  assert.equal(
    retiredNotice('delegation'),
    '“Parallel agents and delegation” is now the Run filter (parallel), not a job. Its records have no job until the next review.',
  );
  assert.equal(
    retiredNotice('images'),
    '“Images and vision” was split into Read images, scans, audio or video and Make or edit images and video. Its records have no job until the next review.',
  );
  assert.equal(retiredNotice('code'), '');
});

const shortlist = (change: Partial<ShortlistRoute> = {}): ShortlistRoute => ({
  ...home,
  ...change,
});

test('the Shortlist with its defaults is the home address', () => {
  assert.equal(routeHref(home), '#/');
  assert.deepEqual(parseRoute('#/'), home);
  assert.deepEqual(parseRoute('#/shortlist'), home);
  assert.deepEqual(parseRoute('#/shortlist?'), home);
  assert.deepEqual(home, {
    view: 'shortlist',
    job: null,
    runs: 'any',
    memory: 48,
    price: null,
    current: true,
    order: null,
    pins: [],
    compare: false,
    shared: false,
  });
});

test('each Shortlist answer is one parameter in the address', () => {
  const cases: [Partial<ShortlistRoute>, string][] = [
    [{ job: 'code' }, '#/shortlist?job=code'],
    [{ job: 'any' }, '#/shortlist?job=any'],
    [{ runs: 'local' }, '#/shortlist?runs=local&memory=48'],
    [{ runs: 'local', memory: 22 }, '#/shortlist?runs=local&memory=22'],
    [{ runs: 'local', memory: 400 }, '#/shortlist?runs=local&memory=400'],
    [{ runs: 'priced' }, '#/shortlist?runs=priced'],
    [{ price: 1 }, '#/shortlist?price=1'],
    [{ price: 5 }, '#/shortlist?price=5'],
    [{ price: 15 }, '#/shortlist?price=15'],
    [{ current: false }, '#/shortlist?current=0'],
    [{ order: 'test-bench' }, '#/shortlist?order=test-bench'],
    [{ pins: ['a'] }, '#/shortlist?pins=a'],
    [{ pins: ['a', 'b'] }, '#/shortlist?pins=a%2Cb'],
    [{ pins: ['a'], compare: true }, '#/shortlist?pins=a&compare=1'],
    [{ shared: true }, '#/shortlist?shared=1'],
  ];
  for (const [change, href] of cases) {
    const route = shortlist(change);
    assert.equal(routeHref(route), href);
    assert.deepEqual(parseRoute(href), route, href);
    assert.deepEqual(parseRoute(routeHref(route)), route, href);
  }
  const all = shortlist({
    job: 'code',
    runs: 'local',
    memory: 75,
    price: 5,
    current: false,
    order: 'test-bench',
    pins: ['a', 'b'],
    compare: true,
    shared: true,
  });
  assert.equal(
    routeHref(all),
    '#/shortlist?job=code&runs=local&memory=75&price=5&current=0&order=test-bench&pins=a%2Cb&compare=1&shared=1',
  );
  assert.deepEqual(parseRoute(routeHref(all)), all);
  assert.deepEqual(parseRoute('#/shortlist?pins=a,b&compare=1'), {
    ...home,
    pins: ['a', 'b'],
    compare: true,
  });
});

test('Shortlist values that are not valid fall back to the defaults', () => {
  for (const hash of [
    '#/shortlist?runs=cloud',
    '#/shortlist?runs=',
    '#/shortlist?price=2',
    '#/shortlist?price=abc',
    '#/shortlist?price=',
    '#/shortlist?current=1',
    '#/shortlist?current=no',
    '#/shortlist?order=',
    '#/shortlist?pins=',
    '#/shortlist?pins=,,',
    '#/shortlist?compare=1',
    '#/shortlist?compare=yes',
    '#/shortlist?shared=0',
    '#/shortlist?shared=true',
    '#/shortlist?unknown=1',
    '#/redesign/shortlist',
  ])
    assert.deepEqual(parseRoute(hash), home, hash);
  assert.deepEqual(parseRoute('#/shortlist?pins=a&compare=2'), {
    ...home,
    pins: ['a'],
  });
  // A memory that is not a choice reads as the default.
  for (const hash of [
    '#/shortlist?runs=local&memory=64',
    '#/shortlist?runs=local&memory=',
    '#/shortlist?runs=local&memory=big',
  ])
    assert.deepEqual(parseRoute(hash), { ...home, runs: 'local' }, hash);
});

test('an old Local use link on the Shortlist opens On this machine at the default memory', () => {
  const old = parseRoute('#/shortlist?job=code&runs=local');
  assert.deepEqual(old, { ...home, job: 'code', runs: 'local', memory: 48 });
  assert.equal(routeHref(old), '#/shortlist?job=code&runs=local&memory=48');
  // The memory is written only with On this machine.
  assert.equal(routeHref({ ...home, memory: 100 }), '#/');
  assert.equal(
    routeHref({ ...home, runs: 'priced', memory: 100 }),
    '#/shortlist?runs=priced',
  );
});

test('Shortlist pins are listed once and capped', () => {
  assert.deepEqual(parseRoute('#/shortlist?pins=a,b,a,,b,c'), {
    ...home,
    pins: ['a', 'b', 'c'],
  });
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  assert.equal(shortlistPinLimit, 4);
  assert.deepEqual(parseRoute(`#/shortlist?pins=${ids.join(',')}`), {
    ...home,
    pins: ids.slice(0, shortlistPinLimit),
  });
  // Repeats do not use up the cap.
  assert.deepEqual(parseRoute('#/shortlist?pins=a,a,a,b,c,d,e'), {
    ...home,
    pins: ['a', 'b', 'c', 'd'],
  });
  const pinned = shortlist({ pins: ['x/y', 'z w'], compare: true });
  assert.deepEqual(parseRoute(routeHref(pinned)), pinned);
});

test('the Shortlist comparison needs a pinned model', () => {
  assert.deepEqual(parseRoute('#/shortlist?compare=1'), home);
  assert.deepEqual(parseRoute('#/shortlist?pins=&compare=1'), home);
  assert.equal(routeHref(shortlist({ compare: true })), '#/');
  assert.equal(
    routeHref(shortlist({ compare: true, job: 'code' })),
    '#/shortlist?job=code',
  );
});

test('a Shortlist for an old job opens every job and names the old one', () => {
  assert.deepEqual(parseRoute('#/shortlist?job=local'), {
    ...home,
    job: 'any',
    retired: 'local',
  });
  assert.deepEqual(parseRoute('#/shortlist?job=images&runs=local&price=1'), {
    ...home,
    job: 'any',
    runs: 'local',
    price: 1,
    retired: 'images',
  });
  // A job that was merged lands on the job that replaced it, with no notice.
  assert.deepEqual(parseRoute('#/shortlist?job=coding'), {
    ...home,
    job: 'code',
  });
});

const profiles = (
  slots: (string | null)[],
  shared = false,
  memory: ProfilesRoute['memory'] = null,
): ProfilesRoute => ({
  view: 'profiles',
  slots,
  shared,
  memory,
});

test('Profiles holds models in slots, and an empty slot keeps its place', () => {
  assert.equal(routeHref(defaultProfiles), '#/profiles');
  assert.deepEqual(parseRoute('#/profiles'), defaultProfiles);
  assert.deepEqual(defaultProfiles, profiles([]));
  assert.deepEqual(
    parseRoute('#/profiles?m=a,b,,d&shared=1'),
    profiles(['a', 'b', null, 'd'], true),
  );
  assert.deepEqual(parseRoute('#/profiles?m=a'), profiles(['a']));
  assert.deepEqual(parseRoute('#/profiles?m=,b'), profiles([null, 'b']));
  assert.deepEqual(parseRoute('#/profiles?shared=1'), profiles([], true));
  assert.deepEqual(parseRoute('#/profiles?shared=0'), profiles([]));
  assert.deepEqual(parseRoute('#/redesign/profiles?m=a'), profiles(['a']));
  assert.equal(
    routeHref(profiles(['a', 'b', null, 'd'], true)),
    '#/profiles?m=a%2Cb%2C%2Cd&shared=1',
  );
  assert.equal(routeHref(profiles([], true)), '#/profiles?shared=1');
});

test('main links carry an active memory choice without filtering unrelated views', () => {
  const start = parseRoute('#/shortlist?runs=local&memory=75');
  const profiles = navigationHref(start, defaultProfiles);
  assert.equal(profiles, '#/profiles?memory=75');
  const benchmarks = navigationHref(parseRoute(profiles), allBenchmarks);
  assert.equal(benchmarks, '#/benchmarks?memory=75');
  const outlook = navigationHref(parseRoute(benchmarks), defaultOutlook);
  assert.equal(outlook, '#/outlook?memory=75');
  assert.equal(navigationHref(parseRoute(outlook), home), routeHref(start));
  assert.equal(navigationHref(home, allBenchmarks), '#/benchmarks');
  assert.equal(navigationHref(defaultProfiles, home), '#/');
  assert.equal(navigationHref(start, { view: 'brief', job: null }), '#/brief');
});

test('Profiles distinguishes an explicit 48 GB choice from the default set', () => {
  assert.equal(
    routeHref(profiles(['a', 'b'], false, 100)),
    '#/profiles?m=a%2Cb&memory=100',
  );
  assert.equal(
    routeHref(profiles(['a', 'b'], false, 48)),
    '#/profiles?m=a%2Cb&memory=48',
  );
  assert.deepEqual(
    parseRoute('#/profiles?m=a,b&memory=200'),
    profiles(['a', 'b'], false, 200),
  );
  assert.deepEqual(parseRoute('#/profiles?memory=7'), profiles([]));
  for (const route of [
    profiles([], false, 22),
    profiles(['a', null, 'c'], true, 400),
  ])
    assert.deepEqual(parseRoute(routeHref(route)), route);
});

test('Profiles slots are capped, a repeated model is dropped and trailing empty slots are not written', () => {
  assert.equal(profileSlots, 5);
  assert.deepEqual(
    parseRoute('#/profiles?m=a,b,c,d,e,f,g'),
    profiles(['a', 'b', 'c', 'd', 'e']),
  );
  assert.deepEqual(
    parseRoute('#/profiles?m=a,b,a,b'),
    profiles(['a', 'b', null, null]),
  );
  assert.deepEqual(parseRoute('#/profiles?m='), profiles([null]));
  assert.equal(routeHref(profiles(['a', null, null])), '#/profiles?m=a');
  assert.equal(routeHref(profiles([null, null])), '#/profiles');
  assert.equal(routeHref(profiles([null, 'b', null])), '#/profiles?m=%2Cb');
  for (const route of [
    profiles([]),
    profiles([], true),
    profiles(['a']),
    profiles(['a', null, 'c']),
    profiles([null, 'b'], true),
    profiles(['x/y', 'z w', 'c', 'd', 'e']),
  ])
    assert.deepEqual(parseRoute(routeHref(route)), route);
});
