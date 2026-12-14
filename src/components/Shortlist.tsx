import { useEffect, useMemo, useRef } from 'react';
import { Pin } from 'lucide-react';
import {
  cellText,
  highest,
  publishedInterval,
  sourceLabel,
} from '../lib/benchmark-matrix';
import type {
  MatrixCell,
  MatrixColumn,
  MatrixRow,
} from '../lib/benchmark-matrix';
import { plural } from '../lib/brief';
import type { BriefData } from '../lib/brief';
import { useBriefData } from '../lib/core-client';
import type { CoreData } from '../lib/core-client';
import type { CoreModel } from '../lib/core-schema';
import { dollars } from '../lib/metrics';
import type { Mode } from '../lib/mode';
import {
  modelHref,
  routeHref,
  shortlistPinLimit,
  shortlistPrices,
  shortlistRuns,
} from '../lib/route';
import type { ShortlistRoute, ShortlistRuns } from '../lib/route';
import {
  barNote,
  barShare,
  buildShortlist,
  comparison,
  contextText,
  measuresText,
  shortlistBase,
  shortName,
} from '../lib/shortlist';
import type { Choice, ShortlistList } from '../lib/shortlist';
import { measuredSpec } from './Bands';
import { EvidenceButton } from './EvidenceDrawer';
import { LocalFigures, LocalNote, MemorySelect } from './Memory';
import './shortlist.css';

const go = (route: ShortlistRoute) => {
  window.location.hash = routeHref(route);
};

const runLabels: Record<ShortlistRuns, string> = {
  any: 'Any',
  local: 'On this machine',
  priced: 'API price recorded',
};

const price = (value: number | null) => (value === null ? '—' : dollars(value));

const benchmarkHref = (column: MatrixColumn) =>
  routeHref({ view: 'benchmark', id: column.benchmark.id });

// A result that opens its records: the value in the benchmark's own unit and
// the interval as its source published it.
function Result({
  data,
  model,
  column,
  cell,
  marked = false,
  interval = true,
}: {
  data: BriefData;
  model: CoreModel;
  column: MatrixColumn;
  cell: MatrixCell | null;
  marked?: boolean;
  interval?: boolean;
}) {
  if (!cell) return <span className="rd-sl-none">No result</span>;
  const published = interval ? publishedInterval(cell.value) : null;
  return (
    <span className={`rd-sl-v${marked ? ' rd-sl-top' : ''}`}>
      <EvidenceButton
        spec={() =>
          measuredSpec(
            data,
            `${model.name} · ${column.benchmark.name}`,
            cell.value.records,
            `${column.benchmark.what} The best configuration is listed first.`,
          )
        }
      >
        <b>{cellText(cell.value.n, column.benchmark)}</b>
        {published && (
          <small title={published.basis || undefined}>{published.figure}</small>
        )}
      </EvidenceButton>
    </span>
  );
}

function Chip({
  pressed,
  onClick,
  className = '',
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  className?: string;
  children: string;
}) {
  return (
    <button
      type="button"
      className={`rd-chip rd-sl-chip ${className}`}
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

// The questions, and the line that says what each answer removed.
function Questions({
  data,
  route,
  list,
  mode,
  job,
}: {
  data: BriefData;
  route: ShortlistRoute;
  list: ShortlistList;
  mode: Mode;
  job: string;
}) {
  const jobRow = useRef<HTMLDivElement>(null);
  // A chosen job past the edge of the phone's row is scrolled into view; one
  // already in view leaves the row where it is.
  useEffect(() => {
    const row = jobRow.current;
    const chosen = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !chosen) return;
    const shown = row.getBoundingClientRect();
    const chip = chosen.getBoundingClientRect();
    if (chip.left < shown.left || chip.right > shown.right)
      row.scrollLeft += chip.left - shown.left - 12;
  }, [job]);
  const advanced = mode === 'advanced';
  const jobChip = (id: string, label: string, className = '') => (
    <Chip
      key={id}
      pressed={job === id}
      className={className}
      onClick={() => go({ ...route, job: id })}
    >
      {label}
    </Chip>
  );
  const { narrowed } = list;
  return (
    <section className="rd-panel rd-sl-narrow" aria-label="Narrow the models">
      {advanced && (
        <div className="rd-sl-q">
          <span className="rd-h">Runs</span>
          <div className="rd-chips">
            {shortlistRuns.map((runs) => (
              <Chip
                key={runs}
                pressed={route.runs === runs}
                onClick={() => go({ ...route, runs })}
              >
                {runLabels[runs]}
              </Chip>
            ))}
            {route.runs === 'local' && (
              <MemorySelect
                local={data.core.local}
                value={route.memory}
                onChange={(memory) => {
                  if (memory !== null) go({ ...route, memory });
                }}
              />
            )}
          </div>
          {route.runs === 'local' && (
            <div className="rd-sl-def">
              <LocalNote
                local={data.core.local}
                memory={route.memory}
                outlook={advanced}
              />
            </div>
          )}
        </div>
      )}
      <div className="rd-sl-q">
        <span className="rd-h">Job</span>
        <div className="rd-chips rd-sl-scroll" ref={jobRow}>
          {jobChip('any', 'Any job')}
          {data.jobs
            .filter((entry) => !entry.parent)
            .map((entry) => {
              const parts = data.jobs.filter(
                (part) => part.parent === entry.id,
              );
              if (parts.length === 0) return jobChip(entry.id, entry.label);
              return (
                <span
                  key={entry.id}
                  className="rd-sl-family"
                  role="group"
                  aria-label={`${entry.label} and its parts`}
                >
                  {jobChip(entry.id, entry.label)}
                  {parts.map((part) =>
                    jobChip(part.id, part.label, 'rd-sl-sub'),
                  )}
                </span>
              );
            })}
        </div>
      </div>
      {advanced && (
        <div className="rd-sl-q">
          <span className="rd-h">
            Output price{' '}
            <span className="rd-sl-unit">US$ per million tokens</span>
          </span>
          <div className="rd-chips">
            <Chip
              pressed={route.price === null}
              onClick={() => go({ ...route, price: null })}
            >
              Any
            </Chip>
            {shortlistPrices.map((ceiling) => (
              <Chip
                key={ceiling}
                pressed={route.price === ceiling}
                onClick={() => go({ ...route, price: ceiling })}
              >
                {`≤ $${ceiling}`}
              </Chip>
            ))}
          </div>
        </div>
      )}
      {advanced && (
        <label className="rd-sl-toggle">
          <input
            type="checkbox"
            checked={route.current}
            onChange={(event) =>
              go({ ...route, current: event.target.checked })
            }
          />
          Current models only
        </label>
      )}
      <p className="rd-sl-count" role="status">
        {plural(narrowed.total, 'model')}
        {narrowed.steps.map((step) => (
          <span key={step.label}>
            {' '}
            · {step.removed} {step.label}
          </span>
        ))}{' '}
        · <b>{narrowed.rows.length} remain</b>
      </p>
    </section>
  );
}

// The benchmark that orders the list, and the switch among the job's others.
function Order({
  route,
  list,
  order,
  range,
  mode,
}: {
  route: ShortlistRoute;
  list: ShortlistList;
  order: Choice;
  range: [number, number];
  mode: Mode;
}) {
  const { benchmark } = order.column;
  return (
    <section className="rd-panel rd-sl-order" aria-label="Order">
      {list.offer?.note && <p className="rd-note">{list.offer.note}</p>}
      {list.orderNote && <p className="rd-note">{list.orderNote}</p>}
      <p>
        Ordered by{' '}
        <a href={benchmarkHref(order.column)}>
          <strong>{benchmark.name}</strong>
        </a>{' '}
        · {sourceLabel(benchmark)} · {measuresText(benchmark)}
      </p>
      <p className="rd-note">
        Values: {benchmark.unit}.
        {mode === 'advanced' && ` ${barNote(benchmark, range)}`}
      </p>
      {list.marked.size > 0 && (
        <p className="rd-note">
          Bold is the highest result of the models listed on this benchmark, and
          any result whose published interval overlaps the highest&rsquo;s: no
          measured difference between those.
        </p>
      )}
      {mode === 'advanced' && list.choices.length > 1 && (
        <>
          <span className="rd-note">
            Order by · number of remaining models with a result
            {list.brief && '. First: the benchmark Brief orders this job by.'}
          </span>
          <div className="rd-seg" role="group" aria-label="Order by">
            {list.choices.map((choice) => (
              <button
                key={choice.column.benchmark.id}
                type="button"
                aria-pressed={choice === order}
                title={`${choice.column.benchmark.name}: ${choice.covered} of the remaining models have a result`}
                onClick={() =>
                  go({ ...route, order: choice.column.benchmark.id })
                }
              >
                {shortName(choice.column.benchmark)}
                <small>{choice.covered}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function PinButton({
  route,
  list,
  model,
}: {
  route: ShortlistRoute;
  list: ShortlistList;
  model: CoreModel;
}) {
  const pins = list.pinned.map((row) => row.model.id);
  const pinned = pins.includes(model.id);
  const full = !pinned && pins.length >= shortlistPinLimit;
  return (
    <button
      type="button"
      className="rd-sl-pin"
      aria-pressed={pinned}
      disabled={full}
      title={
        full
          ? `${shortlistPinLimit} models pinned; remove one to pin another`
          : pinned
            ? 'Unpin'
            : 'Pin to compare'
      }
      onClick={() => {
        const next = pinned
          ? pins.filter((id) => id !== model.id)
          : [...pins, model.id];
        go({ ...route, pins: next, compare: route.compare && next.length > 0 });
      }}
    >
      <span className="rd-visually-hidden">
        {pinned ? 'Unpin' : 'Pin'} {model.name}
      </span>
      <Pin size={18} aria-hidden="true" />
    </button>
  );
}

function Row({
  data,
  route,
  list,
  row,
  mode,
}: {
  data: BriefData;
  route: ShortlistRoute;
  list: ShortlistList;
  row: MatrixRow;
  mode: Mode;
}) {
  const { model } = row;
  const { order, range } = list;
  const cell = order ? (row.cells[order.at] ?? null) : null;
  const advanced = mode === 'advanced';
  const extras = advanced ? list.extras : [];
  return (
    <article className="rd-panel rd-sl-row">
      <PinButton route={route} list={list} model={model} />
      <div className="rd-sl-name">
        <a href={modelHref(model.id)}>{model.name}</a>
        <small>
          {model.provider}
          {model.status && model.status !== 'current' && ` · ${model.status}`}
        </small>
        {route.runs === 'local' && row.local && (
          <div className="rd-sl-local">
            <LocalFigures local={data.core.local} entry={row.local} />
          </div>
        )}
      </div>
      <div className="rd-sl-meta">
        {model.output === null ? (
          'No API price recorded'
        ) : advanced ? (
          `${price(model.input)} / ${price(model.output)}`
        ) : (
          <>
            {price(model.output)}
            <span className="rd-sl-meta-unit"> output per M tokens</span>
          </>
        )}
      </div>
      {order && cell && range && (
        <>
          <div className="rd-sl-val">
            <Result
              data={data}
              model={model}
              column={order.column}
              cell={cell}
              marked={list.marked.has(model.id)}
            />
          </div>
          {advanced && (
            <div
              className="rd-sl-rank"
              title={`Place among all ${order.column.models} models with a result on ${order.column.benchmark.name}`}
            >
              {cell.rank} of {order.column.models}
            </div>
          )}
          <div
            className="rd-sl-bar"
            title={barNote(order.column.benchmark, range)}
          >
            <i
              style={{ width: `${barShare(cell.value.n, range).toFixed(1)}%` }}
            />
          </div>
        </>
      )}
      {extras.length > 0 && (
        <div className="rd-sl-extra">
          {extras.map((extra) => (
            <span key={extra.column.benchmark.id}>
              {shortName(extra.column.benchmark)}{' '}
              <Result
                data={data}
                model={model}
                column={extra.column}
                cell={row.cells[extra.at] ?? null}
                interval={false}
              />
            </span>
          ))}
        </div>
      )}
      {extras.map((extra, at) => (
        <span
          key={extra.column.benchmark.id}
          className={`rd-sl-x rd-sl-x${at + 1}`}
        >
          <Result
            data={data}
            model={model}
            column={extra.column}
            cell={row.cells[extra.at] ?? null}
          />
        </span>
      ))}
    </article>
  );
}

function Rows({
  data,
  route,
  list,
  mode,
}: {
  data: BriefData;
  route: ShortlistRoute;
  list: ShortlistList;
  mode: Mode;
}) {
  const advanced = mode === 'advanced';
  const { order } = list;
  const label = order ? shortName(order.column.benchmark) : '';
  const rows = (entries: readonly MatrixRow[]) =>
    entries.map((row) => (
      <Row
        key={row.model.id}
        data={data}
        route={route}
        list={list}
        row={row}
        mode={mode}
      />
    ));
  const without = list.without.length;
  return (
    <div className={`rd-sl-list${advanced ? '' : ' rd-sl-basic'}`}>
      {order && list.ordered.length > 0 && (
        <div className="rd-sl-row-head" aria-hidden="true">
          <span />
          <span>Model</span>
          <span>{advanced ? 'API price in / out' : 'Output $/M'}</span>
          <span className="rd-sl-head-val">{label}</span>
          <span>Position</span>
          {advanced && <span className="rd-sl-head-num">Rank</span>}
          {advanced &&
            list.extras.map((extra) => (
              <span key={extra.column.benchmark.id} className="rd-sl-head-num">
                {shortName(extra.column.benchmark)}
              </span>
            ))}
        </div>
      )}
      {rows(list.ordered)}
      {without > 0 &&
        (advanced || !order ? (
          <>
            <h2 className="rd-sl-group">
              {order ? `No result on ${label}` : 'No benchmark result'} ·{' '}
              {without}
            </h2>
            {rows(list.without)}
          </>
        ) : (
          <details className="rd-sl-without">
            <summary>
              {plural(without, 'model')} with no result on {label}
            </summary>
            <div className="rd-sl-list">{rows(list.without)}</div>
          </details>
        ))}
    </div>
  );
}

function Empty({
  route,
  list,
}: {
  route: ShortlistRoute;
  list: ShortlistList;
}) {
  return (
    <p className="rd-panel rd-sl-empty">
      {list.advice.length === 0
        ? 'No model meets these answers; loosen more than one of them.'
        : 'No model meets these answers: '}
      {list.advice.map((entry, at) => (
        <span key={entry.label}>
          {at > 0 && '; '}
          <a href={routeHref({ ...route, ...entry.change })}>
            {entry.label}
          </a>{' '}
          leaves {entry.left}
        </span>
      ))}
      {list.advice.length > 0 && '.'}
    </p>
  );
}

// The pinned models, and the button that opens the comparison.
function Tray({ route, list }: { route: ShortlistRoute; list: ShortlistList }) {
  const pins = list.pinned.map((row) => row.model.id);
  return (
    <div className="rd-sl-tray" role="region" aria-label="Pinned models">
      <div className="rd-sl-tray-in">
        <div className="rd-sl-tray-names">
          {list.pinned.map((row) => (
            <button
              key={row.model.id}
              type="button"
              className="rd-chip"
              title={`Remove ${row.model.name}`}
              onClick={() => {
                const next = pins.filter((id) => id !== row.model.id);
                go({
                  ...route,
                  pins: next,
                  compare: route.compare && next.length > 0,
                });
              }}
            >
              {row.model.name} <span aria-hidden="true">×</span>
              <span className="rd-visually-hidden">Remove</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="rd-button rd-button-primary"
          onClick={() => go({ ...route, compare: true })}
        >
          {list.pinned.length} pinned · Compare
        </button>
      </div>
    </div>
  );
}

// The pinned models as columns and every benchmark with a result for one of
// them as a row.
function Sheet({
  data,
  route,
  list,
}: {
  data: BriefData;
  route: ShortlistRoute;
  list: ShortlistList;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const closed = routeHref({ ...route, compare: false });
  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    close.current?.focus();
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    // The evidence drawer opens over the sheet and closes first.
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('.rd-drawer'))
        window.location.hash = closed;
    };
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('keydown', escape);
      root.style.overflow = overflow;
      previous?.focus();
    };
  }, [closed]);
  const rows = list.pinned;
  const { groups, empty, unshared } = comparison(
    data,
    list.columns,
    list.offer,
    rows,
    route.shared,
  );
  const plain = (
    label: string,
    unit: string,
    missing: string,
    values: (string | null)[],
  ) => (
    <tr>
      <th scope="row">
        {label}
        {unit && <small>{unit}</small>}
      </th>
      {values.map((value, at) => (
        <td key={rows[at]?.model.id ?? at}>
          {value ?? <span className="rd-sl-none">{missing}</span>}
        </td>
      ))}
    </tr>
  );
  const group = (label: string) => (
    <tr key={`group ${label}`} className="rd-sl-cmp-group">
      <th scope="rowgroup" colSpan={rows.length + 1}>
        {label}
      </th>
    </tr>
  );
  return (
    <div
      className="rd-sl-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rd-sl-cmp-title"
    >
      <div className="rd-sl-sheet-in">
        <div className="rd-sl-sheet-head">
          <h2 id="rd-sl-cmp-title">Compare {rows.length} pinned</h2>
          <button
            type="button"
            className="rd-chip rd-sl-chip"
            aria-pressed={route.shared}
            onClick={() => go({ ...route, shared: !route.shared })}
          >
            Shared only
          </button>
          <button
            type="button"
            className="rd-button"
            ref={close}
            onClick={() => go({ ...route, compare: false })}
          >
            Close
          </button>
        </div>
        <p className="rd-note rd-sl-sheet-note">
          Bold is the highest result of the pinned models on that benchmark, and
          any result whose published interval overlaps the highest&rsquo;s: no
          measured difference between those. Each benchmark keeps its own scale.
          {empty > 0 &&
            ` ${plural(empty, 'benchmark')} with no result for any pinned model ${empty === 1 ? 'is' : 'are'} not shown.`}
          {unshared > 0 &&
            ` Shared only: ${plural(unshared, 'benchmark')} where a pinned model has no result ${unshared === 1 ? 'is' : 'are'} hidden.`}
        </p>
        <div
          className="rd-sl-sheet-body"
          role="region"
          aria-label="Pinned models by benchmark"
          tabIndex={0}
        >
          <table className="rd-sl-cmp">
            <thead>
              <tr>
                <th scope="col">Benchmark</th>
                {rows.map((row) => (
                  <th key={row.model.id} scope="col">
                    <a href={modelHref(row.model.id)}>{row.model.name}</a>
                    <small>{row.model.provider}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {group('Price and context')}
              {plain(
                'API price in',
                'US$ per M tokens',
                'No API price recorded',
                rows.map((row) =>
                  row.model.input === null ? null : price(row.model.input),
                ),
              )}
              {plain(
                'API price out',
                'US$ per M tokens',
                'No API price recorded',
                rows.map((row) =>
                  row.model.output === null ? null : price(row.model.output),
                ),
              )}
              {plain(
                'Context',
                '',
                'No context recorded',
                rows.map((row) => contextText(row.model.contextTokens)),
              )}
              {groups.map((entry) => [
                group(entry.label),
                ...entry.entries.map(({ column, at }) => {
                  const top = highest(rows, at);
                  const best = Math.max(
                    ...rows.flatMap((row) => {
                      const cell = row.cells[at];
                      return cell ? [cell.value.n] : [];
                    }),
                  );
                  return (
                    <tr key={column.benchmark.id}>
                      <th scope="row" title={column.benchmark.name}>
                        <a href={benchmarkHref(column)}>
                          {shortName(column.benchmark)}
                        </a>
                        <small>
                          {sourceLabel(column.benchmark)}
                          {column.benchmark.scale === 'rating'
                            ? ' · rating'
                            : column.benchmark.scale === 'index'
                              ? ' · points'
                              : ''}
                        </small>
                      </th>
                      {rows.map((row) => {
                        const cell = row.cells[at] ?? null;
                        const marked = top.has(row.model.id);
                        return (
                          <td key={row.model.id}>
                            <Result
                              data={data}
                              model={row.model}
                              column={column}
                              cell={cell}
                              marked={marked}
                            />
                            {marked && cell && cell.value.n < best && (
                              <span
                                className="rd-sl-ov"
                                title="This result's published interval overlaps the highest result's interval; the difference may not be real."
                              >
                                overlaps
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                }),
              ])}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Picker({
  data,
  route,
  mode,
}: {
  data: BriefData;
  route: ShortlistRoute;
  mode: Mode;
}) {
  // Every model's row is read once per load; the answers only filter them.
  const base = useMemo(() => shortlistBase(data), [data]);
  const list = buildShortlist(data, base, route);
  const job =
    list.job.kind === 'any'
      ? 'any'
      : list.job.kind === 'job'
        ? list.job.job.id
        : list.job.id;
  const remain = list.narrowed.rows.length;
  return (
    <>
      <Questions data={data} route={route} list={list} mode={mode} job={job} />
      {list.job.kind === 'unknown' ? (
        <p className="rd-notice rd-sl-notice" role="status">
          No job has the id &ldquo;{list.job.id}&rdquo;.
        </p>
      ) : remain === 0 ? (
        <Empty route={route} list={list} />
      ) : (
        <div className="rd-sl-main">
          {list.order && list.range ? (
            <Order
              route={route}
              list={list}
              order={list.order}
              range={list.range}
              mode={mode}
            />
          ) : (
            <p className="rd-panel rd-sl-empty">
              No benchmark has a result for this job.
            </p>
          )}
          <Rows data={data} route={route} list={list} mode={mode} />
        </div>
      )}
      {list.pinned.length > 0 && <Tray route={route} list={list} />}
      {route.compare && list.pinned.length > 0 && (
        <Sheet data={data} route={route} list={list} />
      )}
    </>
  );
}

export default function Shortlist({
  route,
  coreData,
  mode,
}: {
  route: ShortlistRoute;
  coreData: CoreData;
  mode: Mode;
}) {
  const data = useBriefData(coreData);
  return (
    <div
      className={`rd-page rd-sl${route.pins.length > 0 ? ' rd-sl-pinned' : ''}`}
    >
      <header className="rd-page-head">
        <h1>Shortlist</h1>
      </header>
      {data && <Picker data={data} route={route} mode={mode} />}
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
