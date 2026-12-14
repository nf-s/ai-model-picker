import { useEffect, useState } from 'react';
import { jobFromAddress } from './job-rules.ts';
import { defaultMemory, memoryFrom } from './local.ts';
import type { Memory } from './local.ts';

// A model page names one exact model or one product line; a line's records
// are never merged into a model.
export type ModelTarget =
  { kind: 'model'; id: string } | { kind: 'line'; name: string };
// An address that named an old job that is no longer one carries its id as
// `retired`, so the page can say what became of it.
type Retired = { retired?: string };
export const shortlistRuns = ['any', 'local', 'priced'] as const;
export type ShortlistRuns = (typeof shortlistRuns)[number];
// Output price ceilings, in US$ per million tokens.
export const shortlistPrices = [1, 5, 15] as const;
export const shortlistPinLimit = 4;
export const profileSlots = 5;
export type Route =
  // The home page: the models left after its questions, in the order of one
  // benchmark for the job. `job` is 'any' for every job and null for the first
  // job in the list; `order` names the benchmark that orders the list, `pins`
  // the models chosen for the comparison sheet, which `compare` opens, and
  // `shared` keeps the benchmarks every pinned model has a result on.
  // `memory` is the usable memory Runs "On this machine" ('local') keeps
  // models to.
  | ({
      view: 'shortlist';
      job: string | null;
      runs: ShortlistRuns;
      memory: Memory;
      price: number | null;
      current: boolean;
      order: string | null;
      pins: string[];
      compare: boolean;
      shared: boolean;
    } & Retired)
  // One strip per benchmark for the pinned models. A slot keeps its marker,
  // so an empty slot between two models is null; no slots opens the default
  // set. `shared` keeps the benchmarks every pinned model has a result on;
  // `memory` is the usable memory of the "On this machine" set.
  | {
      view: 'profiles';
      slots: (string | null)[];
      shared: boolean;
      memory: Memory | null;
    }
  | ({
      view: 'brief';
      job: string | null;
      // The surface whose measure orders a job measured per surface.
      surface?: string;
    } & Retired)
  | ({
      view: 'model';
      // null lists the models.
      target: ModelTarget | null;
      // The job whose bands are shown; null for all jobs.
      job: string | null;
      // The thread reader is open under the Crowd band.
      comments: boolean;
    } & Retired)
  // The people list, or one person's page; the job filters their records.
  | ({ view: 'people'; name: string | null; job: string | null } & Retired)
  // Word search; the job filters the results.
  | ({ view: 'search'; words: string; job: string | null } & Retired)
  // The table of models against benchmarks. `job` limits its columns to one
  // job's benchmarks, `sort` names the benchmark that orders the rows,
  // `memory` keeps the models recorded as fitting that much usable memory
  // (null: any model), and `models` are the models chosen for the
  // side-by-side layout, which `compare` shows.
  | ({
      view: 'benchmarks';
      job: string | null;
      models: string[];
      compare: boolean;
      memory: Memory | null;
      sort: string | null;
    } & Retired)
  | { view: 'benchmark'; id: string }
  // What models of each size may fit a chosen amount of usable memory.
  | { view: 'outlook'; memory: Memory }
  | { view: 'apps' }
  // `papers` marks the line saying why arXiv papers were removed, where old
  // Papers links land.
  | { view: 'data'; section: 'papers' | null }
  | { view: 'account'; error: string | null };
export type ShortlistRoute = Extract<Route, { view: 'shortlist' }>;
export type ProfilesRoute = Extract<Route, { view: 'profiles' }>;
export type BenchmarksRoute = Extract<Route, { view: 'benchmarks' }>;
export type OutlookRoute = Extract<Route, { view: 'outlook' }>;

export const allBenchmarks: BenchmarksRoute = {
  view: 'benchmarks',
  job: null,
  models: [],
  compare: false,
  memory: null,
  sort: null,
};

export const home: ShortlistRoute = {
  view: 'shortlist',
  job: null,
  runs: 'any',
  memory: defaultMemory,
  price: null,
  current: true,
  order: null,
  pins: [],
  compare: false,
  shared: false,
};

export const defaultProfiles: ProfilesRoute = {
  view: 'profiles',
  slots: [],
  shared: false,
  memory: null,
};

export const defaultOutlook: OutlookRoute = {
  view: 'outlook',
  memory: defaultMemory,
};

// The memory choice of Shortlist, Benchmarks, Profiles and Local outlook is
// one field, `memory=<GB>`, on all four; a value that is not one of the
// choices is ignored.
export const memoryField = (query: URLSearchParams) =>
  memoryFrom(query.get('memory'));
function setMemory(query: URLSearchParams, memory: Memory | null) {
  if (memory !== null) query.set('memory', String(memory));
}

// Hashes from the redesign period (`#/redesign/model/...`) keep working.
// Those that opened the Board (`#/board`, `#/redesign/board`), like the root
// and unknown hashes, open the home page.
const legacyPrefix = 'redesign/';
const linePrefix = 'line/';

// A model page's target from the address. The older key forms
// (`model:<id>`, `family:<name>`) still land on the same page.
function modelTarget(detail: string): ModelTarget | null {
  if (!detail) return null;
  if (detail.startsWith(linePrefix)) {
    const name = decode(detail.slice(linePrefix.length));
    return name ? { kind: 'line', name } : null;
  }
  const value = decode(detail);
  if (value.startsWith('model:'))
    return value.length > 6 ? { kind: 'model', id: value.slice(6) } : null;
  if (value.startsWith('family:'))
    return value.length > 7 ? { kind: 'line', name: value.slice(7) } : null;
  return { kind: 'model', id: value };
}

function modelPath(target: ModelTarget | null) {
  if (target === null) return '#/model';
  return target.kind === 'model'
    ? `#/model/${encodeURIComponent(target.id)}`
    : `#/model/line/${encodeURIComponent(target.name)}`;
}

function jobQuery(job: string | null, comments = false) {
  const query = new URLSearchParams();
  if (job) query.set('job', job);
  if (comments) query.set('comments', 'open');
  const text = query.toString();
  return text ? `?${text}` : '';
}

function decode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// Keys are encoded, so the first literal `?` starts the query.
function splitQuery(path: string) {
  const mark = path.indexOf('?');
  return mark < 0
    ? { path, query: new URLSearchParams() }
    : {
        path: path.slice(0, mark),
        query: new URLSearchParams(path.slice(mark + 1)),
      };
}

export function parseRoute(hash: string): Route {
  const trimmed = hash.replace(/^#\/?/, '');
  const legacy = trimmed.startsWith(legacyPrefix);
  const { path, query } = splitQuery(
    legacy ? trimmed.slice(legacyPrefix.length) : trimmed,
  );
  const [view, ...rest] = path.split('/');
  const detail = rest.join('/');
  const value = detail ? decode(detail) : null;
  // Old job ids land on the job that replaced them (src/lib/job-rules.ts).
  const asked = jobFromAddress(query.get('job') || null);
  const job = asked.job;
  const retired = asked.retired ? { retired: asked.retired } : {};
  if (view === 'brief') {
    const found = jobFromAddress(value);
    const surface = query.get('surface');
    return {
      view,
      job: found.job,
      ...(found.retired ? { retired: found.retired } : {}),
      ...(surface && found.job ? { surface } : {}),
    };
  }
  if (view === 'model') {
    const target = modelTarget(detail);
    const comments = target !== null && query.get('comments') === 'open';
    return { view, target, job, comments, ...retired };
  }
  // Discussion left the app: its links open the same model or line page with
  // the thread reader open under the Crowd band.
  if (view === 'discussion') {
    const target = modelTarget(detail);
    return {
      view: 'model',
      target,
      job,
      comments: target !== null,
      ...retired,
    };
  }
  // Switch left the app: its links open the same two models side by side in
  // the Benchmarks table.
  if (view === 'switch') {
    const chosen = [...new Set(rest.map(decode).filter(Boolean))];
    return {
      ...allBenchmarks,
      job,
      models: chosen,
      compare: chosen.length > 0,
      ...retired,
    };
  }
  if (view === 'shortlist') {
    const runs = shortlistRuns.find((value) => value === query.get('runs'));
    const price = shortlistPrices.find(
      (value) => String(value) === query.get('price'),
    );
    const pins = [
      ...new Set((query.get('pins') ?? '').split(',').filter(Boolean)),
    ].slice(0, shortlistPinLimit);
    return {
      view,
      // An old job that is no longer one opens every job, with the notice.
      job: asked.retired ? 'any' : job,
      runs: runs ?? 'any',
      memory: memoryField(query) ?? defaultMemory,
      price: price ?? null,
      current: query.get('current') !== '0',
      order: query.get('order') || null,
      pins,
      compare: pins.length > 0 && query.get('compare') === '1',
      shared: query.get('shared') === '1',
      ...retired,
    };
  }
  if (view === 'profiles') {
    const named = query.get('m');
    const seen = new Set<string>();
    const slots = (named === null ? [] : named.split(','))
      .slice(0, profileSlots)
      .map((id) => {
        if (!id || seen.has(id)) return null;
        seen.add(id);
        return id;
      });
    return {
      view,
      slots,
      shared: query.get('shared') === '1',
      memory: memoryField(query),
    };
  }
  // arXiv papers left the app; old Papers links open the Data page at the
  // line that says why.
  if (view === 'papers') return { view: 'data', section: 'papers' };
  if (view === 'benchmarks' && value === null) {
    const chosen = [
      ...new Set((query.get('models') ?? '').split(',').filter(Boolean)),
    ];
    return {
      view,
      job,
      models: chosen,
      compare: chosen.length > 0 && query.get('compare') === '1',
      // The old Local use toggle (`local=1`) reads as the default memory.
      memory:
        memoryField(query) ??
        (query.get('local') === '1' ? defaultMemory : null),
      sort: query.get('sort') || null,
      ...retired,
    };
  }
  if (view === 'benchmark' && value) return { view, id: value };
  if (view === 'outlook')
    return { view, memory: memoryField(query) ?? defaultMemory };
  if (view === 'apps') return { view };
  if (view === 'people') return { view, name: value, job, ...retired };
  if (view === 'search') return { view, words: value ?? '', job, ...retired };
  // Expert articles moved onto person pages.
  if (view === 'expert-articles')
    return { view: 'people', name: null, job, ...retired };
  if (view === 'data')
    return { view, section: value === 'papers' ? value : null };
  if (view === 'account') return { view, error: query.get('error') };
  return home;
}

export function routeHref(route: Route) {
  if (route.view === 'shortlist') {
    const query = new URLSearchParams();
    if (route.job) query.set('job', route.job);
    if (route.runs !== 'any') query.set('runs', route.runs);
    // Always written with On this machine, so a link keeps its choice.
    if (route.runs === 'local') setMemory(query, route.memory);
    if (route.price !== null) query.set('price', String(route.price));
    if (!route.current) query.set('current', '0');
    if (route.order) query.set('order', route.order);
    if (route.pins.length > 0) query.set('pins', route.pins.join(','));
    if (route.compare && route.pins.length > 0) query.set('compare', '1');
    if (route.shared) query.set('shared', '1');
    const text = query.toString();
    return text ? `#/shortlist?${text}` : '#/';
  }
  if (route.view === 'profiles') {
    const slots = [...route.slots];
    while (slots.length > 0 && slots.at(-1) === null) slots.pop();
    const query = new URLSearchParams();
    if (slots.length > 0) query.set('m', slots.map((id) => id ?? '').join(','));
    if (route.shared) query.set('shared', '1');
    setMemory(query, route.memory);
    const text = query.toString();
    return `#/profiles${text ? `?${text}` : ''}`;
  }
  if (route.view === 'brief') {
    if (!route.job) return '#/brief';
    const surface = route.surface
      ? `?${new URLSearchParams({ surface: route.surface })}`
      : '';
    return `#/brief/${encodeURIComponent(route.job)}${surface}`;
  }
  if (route.view === 'benchmarks') {
    const query = new URLSearchParams();
    if (route.job) query.set('job', route.job);
    setMemory(query, route.memory);
    if (route.sort) query.set('sort', route.sort);
    if (route.models.length > 0) query.set('models', route.models.join(','));
    if (route.compare && route.models.length > 0) query.set('compare', '1');
    const text = query.toString();
    return `#/benchmarks${text ? `?${text}` : ''}`;
  }
  if (route.view === 'benchmark')
    return `#/benchmark/${encodeURIComponent(route.id)}`;
  if (route.view === 'outlook') {
    const query = new URLSearchParams();
    setMemory(query, route.memory);
    return `#/outlook?${query}`;
  }
  if (route.view === 'apps') return '#/apps';
  if (route.view === 'data')
    return route.section ? `#/data/${route.section}` : '#/data';
  if (route.view === 'people')
    return `#/people${route.name === null ? '' : `/${encodeURIComponent(route.name)}`}${jobQuery(route.job)}`;
  if (route.view === 'search')
    return `#/search${route.words ? `/${encodeURIComponent(route.words)}` : ''}${jobQuery(route.job)}`;
  if (route.view === 'account')
    return `#/account${route.error ? `?${new URLSearchParams({ error: route.error })}` : ''}`;
  return `${modelPath(route.target)}${jobQuery(route.job, route.comments && route.target !== null)}`;
}

// Two or more models side by side in the Benchmarks table.
export const compareHref = (
  ids: readonly string[],
  job: string | null = null,
) => routeHref({ ...allBenchmarks, job, models: [...ids], compare: true });

export const modelHref = (id: string, job: string | null = null) =>
  routeHref({
    view: 'model',
    target: { kind: 'model', id },
    job,
    comments: false,
  });
export const lineHref = (name: string, job: string | null = null) =>
  routeHref({
    view: 'model',
    target: { kind: 'line', name },
    job,
    comments: false,
  });

export const outlookHref = (memory: Memory) =>
  routeHref({ view: 'outlook', memory });

// A memory choice travels between the four views that understand it.
// The brand link always opens the unfiltered home page.
export function navigationHref(from: Route, to: Route) {
  if (
    !('memory' in from) ||
    from.memory === null ||
    (from.view === 'shortlist' && from.runs !== 'local')
  )
    return routeHref(to);
  const { memory } = from;
  if (to.view === 'shortlist')
    return routeHref({ ...to, runs: 'local', memory });
  if ('memory' in to) return routeHref({ ...to, memory });
  return routeHref(to);
}

export const personHref = (name: string, job: string | null = null) =>
  routeHref({ view: 'people', name, job });

export function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return hash;
}
