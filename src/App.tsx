import { useCallback, useEffect, useMemo, useState } from 'react';
import Account from './components/Account';
import AppGuide from './components/AppGuide';
import Benchmark, { BenchmarkDirectory } from './components/Benchmark';
import Brief from './components/Brief';
import DataPage from './components/DataPage';
import EvidenceDrawer, { EvidenceContext } from './components/EvidenceDrawer';
import type { EvidenceSpec } from './components/EvidenceDrawer';
import FilterBar from './components/FilterBar';
import LocalOutlook from './components/LocalOutlook';
import Model from './components/Model';
import { OutsideFilter } from './components/ModelFilter';
import { NamedContext, useNamedView } from './components/Named';
import People from './components/People';
import Profiles from './components/Profiles';
import Search from './components/Search';
import Shortlist from './components/Shortlist';
import type { Access } from './lib/access';
import { useCoreData } from './lib/core-client';
import { checkedAt, models } from './lib/data';
import { formatHnRange, useHnPipeline } from './lib/hn-client';
import { hnPublished } from './lib/hn-published';
import { createScope, defaultFilterBar } from './lib/model-filter';
import type { ModelFilter } from './lib/model-filter';
import { modeLabels, modes } from './lib/mode';
import { retiredNotice } from './lib/job-rules';
import {
  allBenchmarks,
  defaultOutlook,
  defaultProfiles,
  home,
  navigationHref,
  parseRoute,
  routeHref,
  useHash,
} from './lib/route';
import type { ModelTarget, Route } from './lib/route';
import {
  benchmarkById,
  modelById,
  useHnData,
  useMode,
  useModelFilter,
} from './lib/site-data';

type View = Route['view'];
// Basic lists the pages marked `basic`; Advanced lists them all. Every
// address opens in either mode. The Board and Switch left the app: the
// Board's address opens the home page and Switch's the Benchmarks table.
// Discussion left for the thread reader under each model's Crowd band; its
// links open the model page. Expert articles moved onto person pages; their
// old address opens People.
const views: { route: Route; label: string; also?: View; basic?: true }[] = [
  { route: home, label: 'Shortlist', basic: true },
  { route: defaultProfiles, label: 'Profiles', basic: true },
  { route: allBenchmarks, label: 'Benchmarks', also: 'benchmark' },
  { route: defaultOutlook, label: 'Local outlook' },
  { route: { view: 'brief', job: null }, label: 'Brief' },
  {
    route: { view: 'model', target: null, job: null, comments: false },
    label: 'Models',
  },
  { route: { view: 'people', name: null, job: null }, label: 'People' },
  { route: { view: 'search', words: '', job: null }, label: 'Search' },
  { route: { view: 'apps' }, label: 'App guide', basic: true },
  { route: { view: 'data', section: null }, label: 'Data' },
];

// The comment-index key of a model page's target, for the model filter.
function targetKey(target: ModelTarget | null) {
  if (target === null) return null;
  return target.kind === 'model'
    ? `model:${target.id}`
    : `family:${target.name}`;
}

export default function App({ access }: { access: Access }) {
  const hash = useHash();
  const route = parseRoute(hash);
  const location = routeHref(route);
  const pipeline = useHnPipeline();
  const { mode, setMode } = useMode();
  const stored = useModelFilter();
  // Basic has no filter bar, so nothing a viewer cannot see filters a page.
  // Shortlist, Profiles and Local outlook keep their own answers in the
  // address.
  const filter = mode === 'basic' ? defaultFilterBar : stored.filter;
  const setFilter = stored.setFilter;
  const ownFilters =
    route.view === 'shortlist' ||
    route.view === 'profiles' ||
    route.view === 'outlook';
  const shown = views.filter((view) => mode === 'advanced' || view.basic);
  const coreData = useCoreData();
  const core = coreData.status === 'ready' ? coreData.core : null;
  // Named records are requested only with a session (or on the dev server).
  const named = useNamedView(access, core ? core.jobs.list : null);
  const [evidence, setEvidence] = useState<EvidenceSpec | null>(null);
  // The comment index is requested only when a drawer lists comments; every
  // view counts from core.json, and the model page's thread reader loads it
  // itself.
  const hn = useHnData(evidence?.kind === 'comments');
  const closeEvidence = useCallback(() => setEvidence(null), []);
  const setSelection = useCallback(
    (next: ModelFilter) => setFilter({ ...filter, ...next }),
    [filter, setFilter],
  );
  // A model or line opened by a direct link is shown even when the filter
  // leaves it out.
  const linked = route.view === 'model' ? targetKey(route.target) : null;
  const selection = useMemo(() => createScope(filter, models), [filter]);
  const outside =
    linked &&
    !selection.key(linked) &&
    (linked.startsWith('family:') || modelById.has(linked.slice(6)))
      ? linked
      : null;
  const scope = useMemo(
    () => (outside ? createScope(filter, models, outside) : selection),
    [filter, selection, outside],
  );
  const title =
    route.view === 'benchmark'
      ? (benchmarkById.get(route.id)?.name ??
        core?.benchmarks.find((entry) => entry.id === route.id)?.name ??
        'Benchmark')
      : route.view === 'model' && route.target
        ? route.target.kind === 'model'
          ? (modelById.get(route.target.id)?.name ?? 'Model')
          : route.target.name
        : route.view === 'people' && route.name !== null
          ? route.name
          : route.view === 'account'
            ? 'Account'
            : (views.find((view) => view.route.view === route.view)?.label ??
              'Shortlist');
  // Model, People, Search and Benchmarks keep the job in their own address;
  // elsewhere choosing a job opens its brief.
  const jobHref = (job: string | null) =>
    route.view === 'model' ||
    route.view === 'people' ||
    route.view === 'search' ||
    route.view === 'benchmarks'
      ? routeHref({ ...route, job })
      : routeHref({ view: 'brief', job });
  const full =
    route.view === 'brief' ||
    route.view === 'model' ||
    route.view === 'people' ||
    route.view === 'search' ||
    route.view === 'data';

  // A new page starts at the top; opening or closing the thread reader on the
  // same page does not move it, nor does choosing models, the row order or
  // the memory in the Benchmarks table, nor any answer on Shortlist,
  // Profiles or Local outlook.
  const page = routeHref(
    route.view === 'model'
      ? { ...route, comments: false }
      : route.view === 'benchmarks'
        ? { ...route, models: [], memory: null, sort: null }
        : route.view === 'shortlist'
          ? home
          : route.view === 'profiles'
            ? defaultProfiles
            : route.view === 'outlook'
              ? defaultOutlook
              : route,
  );
  useEffect(() => {
    // An old Papers link opens the Data page at the line on removed papers.
    const marked =
      route.view === 'data' && route.section
        ? document.getElementById(`data-${route.section}`)
        : null;
    if (marked) marked.scrollIntoView({ block: 'center' });
    else window.scrollTo(0, 0);
  }, [page]);
  useEffect(() => {
    document.title = `${title} · Model picker`;
  }, [title]);

  return (
    <NamedContext.Provider value={named}>
      <EvidenceContext.Provider value={setEvidence}>
        <div className="rd">
          <a
            className="skip-link"
            href={location}
            onClick={(event) => {
              event.preventDefault();
              document.getElementById('content')?.focus();
            }}
          >
            Skip to content
          </a>
          <header className="rd-top">
            <a className="rd-brand" href={routeHref(home)}>
              Model picker
            </a>
            <nav aria-label="Main">
              {shown.map((view) => (
                <a
                  key={view.label}
                  href={navigationHref(route, view.route)}
                  aria-current={
                    view.route.view === route.view
                      ? 'page'
                      : view.also === route.view
                        ? 'true'
                        : undefined
                  }
                >
                  {view.label}
                  {view.route.view === 'data' &&
                    pipeline.data?.runner.active && <span>Running</span>}
                </a>
              ))}
            </nav>
            <div className="rd-mode" role="group" aria-label="Mode">
              {modes.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                >
                  {modeLabels[value]}
                </button>
              ))}
            </div>
            <p className="rd-top-meta">
              {core && mode === 'advanced' && (
                <span>
                  HN{' '}
                  {formatHnRange(
                    core.sources.hn.startAt,
                    core.sources.hn.endAt,
                  )}{' '}
                  · {core.sources.hn.comments.toLocaleString()} comments
                </span>
              )}
              <span>Benchmarks checked {checkedAt}</span>
            </p>
            {access.kind !== 'local' && (
              <a
                className="rd-account-link"
                href={routeHref({ view: 'account', error: null })}
                aria-current={route.view === 'account' ? 'page' : undefined}
              >
                {access.kind === 'signed-in' ? 'Account' : 'Sign in'}
              </a>
            )}
          </header>
          {mode === 'advanced' && !ownFilters && (
            <FilterBar
              filter={filter}
              onChange={setFilter}
              jobs={core ? core.jobs.list : null}
              job={
                route.view === 'brief' ||
                route.view === 'model' ||
                route.view === 'people' ||
                route.view === 'search' ||
                route.view === 'benchmarks'
                  ? route.job
                  : null
              }
              jobHref={jobHref}
              full={full}
              named={named.state.status === 'ready'}
              end={core ? core.sources.hn.endAt.slice(0, 10) : null}
            />
          )}
          {hn.status === 'failed' && (
            <p className="rd-alert" role="alert">
              The comment index could not be loaded.{' '}
              {!hnPublished && (
                <>
                  Start the app with <code>npm run dev</code> so the local
                  analysis service is running.{' '}
                </>
              )}
              Benchmark data is still shown.
            </p>
          )}
          {route.view !== 'brief' && 'retired' in route && route.retired && (
            <p className="rd-notice" role="status">
              {retiredNotice(route.retired)} The page shows all jobs.
            </p>
          )}
          {outside && (
            <OutsideFilter
              target={outside}
              filter={filter}
              onChange={setSelection}
            />
          )}
          <main id="content" className="rd-main" tabIndex={-1}>
            {route.view === 'shortlist' && (
              <Shortlist route={route} coreData={coreData} mode={mode} />
            )}
            {route.view === 'profiles' && (
              <Profiles route={route} coreData={coreData} mode={mode} />
            )}
            {route.view === 'brief' && (
              <Brief
                job={route.job}
                surface={route.surface ?? null}
                retired={route.retired ?? null}
                coreData={coreData}
                filter={filter}
                onFilterChange={setFilter}
                scope={scope}
              />
            )}
            {route.view === 'model' && (
              <Model
                route={route}
                coreData={coreData}
                filter={filter}
                scope={scope}
              />
            )}
            {route.view === 'benchmarks' && (
              <BenchmarkDirectory
                route={route}
                coreData={coreData}
                scope={scope}
                mode={mode}
              />
            )}
            {route.view === 'outlook' && (
              <LocalOutlook route={route} coreData={coreData} />
            )}
            {route.view === 'benchmark' && (
              <Benchmark
                key={route.id}
                id={route.id}
                scope={scope}
                coreData={coreData}
              />
            )}
            {route.view === 'apps' && (
              <AppGuide coreData={coreData} scope={scope} />
            )}
            {route.view === 'people' && (
              <People
                route={route}
                coreData={coreData}
                filter={filter}
                scope={scope}
              />
            )}
            {route.view === 'search' && (
              <Search
                route={route}
                coreData={coreData}
                filter={filter}
                scope={scope}
              />
            )}
            {route.view === 'data' && (
              <DataPage
                pipeline={pipeline}
                section={route.section}
                coreData={coreData}
                filter={filter}
                scope={scope}
              />
            )}
            {route.view === 'account' && (
              <Account access={access} error={route.error} />
            )}
          </main>
          {evidence && (
            <EvidenceDrawer spec={evidence} hn={hn} onClose={closeEvidence} />
          )}
        </div>
      </EvidenceContext.Provider>
    </NamedContext.Provider>
  );
}
