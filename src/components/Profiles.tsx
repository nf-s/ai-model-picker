import { useMemo, useState } from 'react';
import {
  cellText,
  publishedInterval,
  sourceLabel,
} from '../lib/benchmark-matrix';
import { costUnit, plural } from '../lib/brief';
import type { Benchmark, BriefData, SignalValue } from '../lib/brief';
import { useBriefData } from '../lib/core-client';
import type { CoreData } from '../lib/core-client';
import type { CoreModel } from '../lib/core-schema';
import { defaultMemory } from '../lib/local';
import { dollars } from '../lib/metrics';
import type { Mode } from '../lib/mode';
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
  profileMarkers,
  profileMinimum,
  profileSets,
  removeFromSlots,
  resolveSlots,
  resultCount,
  setSlots,
  sharedColumns,
  tickPositions,
} from '../lib/profiles';
import type { Pin, ProfileColumn } from '../lib/profiles';
import { profileSlots, routeHref } from '../lib/route';
import type { ProfilesRoute } from '../lib/route';
import { measuredSpec } from './Bands';
import { EvidenceButton } from './EvidenceDrawer';
import { LocalFigures, LocalNote, MemorySelect } from './Memory';
import './profiles.css';

const go = (route: ProfilesRoute) => {
  window.location.hash = routeHref(route);
};

const benchmarkHref = (benchmark: Benchmark) =>
  routeHref({ view: 'benchmark', id: benchmark.id });

const pct = (value: number) => `${value.toFixed(2)}%`;

// The pinned model's marker: its slot's shape and colour, ringed in white so
// it stays visible on a tick or another marker.
function MarkerIcon({ slot, label }: { slot: number; label?: string }) {
  const marker = profileMarkers[slot];
  if (!marker) return null;
  const { color, shape } = marker;
  const ring = { stroke: '#fff', strokeWidth: 2, paintOrder: 'stroke' };
  return (
    <svg
      className="rd-pf-icon"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      {...(label
        ? { role: 'img', 'aria-label': label }
        : { 'aria-hidden': true })}
    >
      {label && <title>{label}</title>}
      {shape === 'circle' && (
        <circle cx="7" cy="7" r="4.6" fill={color} {...ring} />
      )}
      {shape === 'square' && (
        <rect
          x="2.6"
          y="2.6"
          width="8.8"
          height="8.8"
          rx="1"
          fill={color}
          {...ring}
        />
      )}
      {shape === 'diamond' && (
        <path d="M7 1.2 12.8 7 7 12.8 1.2 7Z" fill={color} {...ring} />
      )}
      {shape === 'triangle' && (
        <path d="M7 1.4 12.9 11.9H1.1Z" fill={color} {...ring} />
      )}
      {shape === 'cross' && (
        <>
          <path
            d="M3 3 11 11M11 3 3 11"
            stroke="#fff"
            strokeWidth="5.2"
            strokeLinecap="round"
          />
          <path
            d="M3 3 11 11M11 3 3 11"
            stroke={color}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

function evidence(
  data: BriefData,
  model: CoreModel,
  column: ProfileColumn,
  value: SignalValue,
) {
  return () =>
    measuredSpec(
      data,
      `${model.name} · ${column.benchmark.name}`,
      value.records,
      `${column.benchmark.what} The best configuration is listed first.`,
    );
}

function Strip({
  data,
  column,
  pinned,
  advanced,
}: {
  data: BriefData;
  column: ProfileColumn;
  pinned: Pin[];
  advanced: boolean;
}) {
  const { benchmark } = column;
  const anyPinned = pinned.some((pin) => column.values.has(pin.model.id));
  const rankText = (value: SignalValue) => {
    const { rank, of } = place(column, value);
    return `rank ${rank} of ${of}`;
  };
  const unit =
    benchmark.scale === 'percent' && benchmark.unit === '%'
      ? ''
      : benchmark.unit;
  return (
    <article className="rd-panel rd-pf-strip" aria-label={benchmark.name}>
      <header className="rd-pf-strip-head">
        <h3>
          <a href={benchmarkHref(benchmark)}>{benchmark.name}</a>
        </h3>
        {advanced && (
          <span className="rd-note">
            {sourceLabel(benchmark)} · {plural(column.values.size, 'model')}{' '}
            with a result
          </span>
        )}
      </header>
      <div className="rd-pf-plot">
        <div className="rd-pf-ticks" aria-hidden="true">
          {tickPositions(column).map((at, index) => (
            <i key={index} style={{ left: pct(at) }} />
          ))}
        </div>
        {anyPinned &&
          pinned.map(({ slot, model }) => {
            const value = column.values.get(model.id);
            if (!value) return <div key={slot} className="rd-pf-lane" />;
            const span = intervalSpan(column, value);
            const label = `${model.name}: ${cellText(value.n, benchmark)}${advanced ? `, ${rankText(value)}` : ''}`;
            return (
              <div key={slot} className="rd-pf-lane">
                {span && (
                  <span
                    className={[
                      'rd-pf-int',
                      span.openLow ? 'rd-pf-open-low' : '',
                      span.openHigh ? 'rd-pf-open-high' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{
                      left: pct(span.from),
                      width: pct(Math.max(0, span.to - span.from)),
                      color: profileMarkers[slot]?.color,
                    }}
                    aria-hidden="true"
                  />
                )}
                <span
                  className="rd-pf-mk"
                  style={{ left: pct(axisPosition(column, value.n)) }}
                >
                  <EvidenceButton spec={evidence(data, model, column, value)}>
                    <MarkerIcon slot={slot} label={label} />
                  </EvidenceButton>
                </span>
              </div>
            );
          })}
      </div>
      <div className="rd-pf-axis">
        <span>
          <span className="rd-visually-hidden">Lowest result: </span>
          {cellText(column.bottom, benchmark)}
        </span>
        <span>{unit}</span>
        <span>
          <span className="rd-visually-hidden">Highest result: </span>
          {cellText(column.top, benchmark)}
        </span>
      </div>
      {!anyPinned && (
        <p className="rd-note">
          No pinned model has a result on this benchmark.
        </p>
      )}
      <div className="rd-pf-values">
        {pinned.map(({ slot, model }) => {
          const value = column.values.get(model.id);
          if (!value)
            return (
              <div key={slot} className="rd-pf-val rd-pf-none">
                <span className="rd-pf-val-main">
                  <MarkerIcon slot={slot} />
                  <span className="rd-pf-val-name">{model.name}</span>
                  <span className="rd-pf-val-num">No result</span>
                </span>
              </div>
            );
          const interval = advanced ? publishedInterval(value) : null;
          return (
            <div key={slot} className="rd-pf-val">
              <EvidenceButton spec={evidence(data, model, column, value)}>
                <span className="rd-pf-val-main">
                  <MarkerIcon slot={slot} />
                  <span className="rd-pf-val-name">{model.name}</span>
                  <span className="rd-pf-val-num">
                    <b>{cellText(value.n, benchmark)}</b>
                    {advanced && <span> · {rankText(value)}</span>}
                  </span>
                </span>
              </EvidenceButton>
              {interval && (
                <span className="rd-pf-val-more">
                  {interval.figure}
                  {interval.basis && (
                    <span className="rd-muted"> · {interval.basis}</span>
                  )}
                </span>
              )}
              {advanced && value.cost !== null && (
                <span className="rd-pf-val-more">
                  {dollars(value.cost)}{' '}
                  <span className="rd-muted">{costUnit(benchmark.id)}</span>
                </span>
              )}
            </div>
          );
        })}
      </div>
    </article>
  );
}

function Board({
  data,
  route,
  mode,
}: {
  data: BriefData;
  route: ProfilesRoute;
  mode: Mode;
}) {
  const advanced = mode === 'advanced';
  const columns = useMemo(() => profileColumns(data), [data]);
  const memory = route.memory ?? defaultMemory;
  const sets = useMemo(
    () => profileSets(data, columns, memory),
    [data, columns, memory],
  );
  const slots = useMemo(() => {
    const local = sets.find((set) => set.id === 'local');
    const fallback =
      route.memory !== null && local && local.ids.length >= profileMinimum
        ? local.ids
        : defaultSet(sets);
    return resolveSlots(data, route.slots, fallback);
  }, [data, route.slots, route.memory, sets]);
  const [query, setQuery] = useState('');
  const pinned = pins(data, slots);
  const base: ProfilesRoute = { ...route, slots };
  const full = pinned.length >= profileSlots;
  const canRemove = pinned.length > profileMinimum;
  const matches = full ? [] : modelMatches(data, columns, query, slots);
  const shared = sharedColumns(
    columns,
    pinned.map((pin) => pin.model.id),
  );
  const shown = route.shared ? shared : columns;
  const groups = profileGroups(data, shown);
  const add = (model: CoreModel) => {
    setQuery('');
    go({ ...base, slots: addToSlots(slots, model.id) });
  };
  return (
    <>
      <section className="rd-panel rd-pf-pick" aria-label="Pinned models">
        <div className="rd-pf-row">
          <h2 className="rd-h">
            Pinned ({pinned.length} of {profileSlots})
          </h2>
          <div className="rd-chips">
            {pinned.map(({ slot, model }) => {
              const entry =
                route.memory === null ? null : data.localById.get(model.id);
              return (
                <div className="rd-pf-model" key={slot}>
                  <button
                    type="button"
                    className="rd-chip rd-pf-pin"
                    disabled={!canRemove}
                    aria-label={canRemove ? `Remove ${model.name}` : undefined}
                    title={
                      canRemove
                        ? undefined
                        : `At least ${profileMinimum} models stay pinned`
                    }
                    onClick={() =>
                      go({ ...base, slots: removeFromSlots(slots, slot) })
                    }
                  >
                    <MarkerIcon slot={slot} />
                    <span>{model.name}</span>
                    {canRemove && (
                      <span className="rd-pf-x" aria-hidden="true">
                        ×
                      </span>
                    )}
                  </button>
                  {entry && (
                    <LocalFigures local={data.core.local} entry={entry} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="rd-pf-row">
          <label className="rd-h" htmlFor="rd-pf-q">
            Add a model
          </label>
          <input
            className="rd-input rd-pf-search"
            id="rd-pf-q"
            type="search"
            autoComplete="off"
            disabled={full}
            placeholder={
              full ? 'Remove a model to add another' : 'Search model names'
            }
            value={full ? '' : query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              const first = matches[0];
              if (event.key === 'Enter' && first) add(first);
            }}
          />
          {!full && query.trim() !== '' && (
            <ul className="rd-pf-results">
              {matches.length === 0 ? (
                <li className="rd-note rd-pf-nomatch">
                  No model name matches.
                </li>
              ) : (
                matches.map((model) => (
                  <li key={model.id}>
                    <button type="button" onClick={() => add(model)}>
                      <span>{model.name}</span>
                      <small>
                        {model.provider} · {resultCount(columns, model.id)} of{' '}
                        {columns.length} benchmarks
                      </small>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
        <div className="rd-pf-row">
          <h2 className="rd-h">Sets</h2>
          <div className="rd-chips">
            {sets.map((set) => (
              <span key={set.id} className="rd-pf-set-pick">
                <button
                  type="button"
                  className="rd-chip rd-pf-set"
                  aria-pressed={isSet(slots, set.ids)}
                  disabled={set.ids.length < profileMinimum}
                  onClick={() =>
                    go({
                      ...base,
                      slots: setSlots(set.ids),
                      memory: set.id === 'local' ? memory : null,
                    })
                  }
                >
                  {set.label}
                </button>
                {set.id === 'local' && (
                  <MemorySelect
                    local={data.core.local}
                    value={memory}
                    onChange={(memory) => {
                      if (memory === null) return;
                      // Choosing a memory pins its set when it has enough
                      // models.
                      const ids =
                        profileSets(data, columns, memory).find(
                          (entry) => entry.id === 'local',
                        )?.ids ?? [];
                      go({
                        ...base,
                        memory,
                        slots:
                          ids.length < profileMinimum ? slots : setSlots(ids),
                      });
                    }}
                  />
                )}
              </span>
            ))}
          </div>
          <LocalNote
            local={data.core.local}
            memory={route.memory}
            outlook={advanced}
          />
        </div>
      </section>

      <div className="rd-pf-controls">
        <span className="rd-seg" role="group" aria-label="Benchmarks shown">
          <a
            className="rd-seg-link"
            href={routeHref({ ...base, shared: false })}
            aria-current={!route.shared}
          >
            All benchmarks<span>{columns.length}</span>
          </a>
          <a
            className="rd-seg-link"
            href={routeHref({ ...base, shared: true })}
            aria-current={route.shared}
          >
            Shared by all pinned<span>{shared.length}</span>
          </a>
        </span>
      </div>

      <div className="rd-pf-board">
        <ul className="rd-pf-legend" aria-label="Markers">
          {pinned.map(({ slot, model }) => (
            <li key={slot}>
              <MarkerIcon slot={slot} />
              {model.name}
            </li>
          ))}
        </ul>
        {groups.length === 0 ? (
          <p className="rd-panel rd-pf-empty">
            {route.shared
              ? 'No benchmark has a result for every pinned model.'
              : 'No benchmark has a result.'}
          </p>
        ) : (
          groups.map((group) => (
            <section key={group.job} className="rd-pf-group">
              <h2 className="rd-h">
                {group.label}
                <small>{group.columns.length}</small>
              </h2>
              <div className="rd-pf-grid">
                {group.columns.map((column) => (
                  <Strip
                    key={column.benchmark.id}
                    data={data}
                    column={column}
                    pinned={pinned}
                    advanced={advanced}
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </>
  );
}

export default function Profiles({
  route,
  coreData,
  mode,
}: {
  route: ProfilesRoute;
  coreData: CoreData;
  mode: Mode;
}) {
  const data = useBriefData(coreData);
  return (
    <div className="rd-page rd-pf">
      <header className="rd-page-head">
        <h1>Profiles</h1>
        <p>
          One strip per benchmark, each on its own scale. Higher is better on
          every benchmark. Grey ticks: every model with a result.
        </p>
      </header>
      {data && <Board data={data} route={route} mode={mode} />}
      {coreData.status === 'loading' && (
        <p className="rd-note" role="status">
          Loading results…
        </p>
      )}
      {coreData.status === 'failed' && (
        <p className="rd-note" role="status">
          The results could not be loaded.
        </p>
      )}
    </div>
  );
}
