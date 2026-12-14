import { useMemo } from 'react';
import { ArrowDown, X } from 'lucide-react';
import {
  buildMatrix,
  cellText,
  comparedRows,
  highest,
} from '../lib/benchmark-matrix';
import type {
  MatrixCell,
  MatrixColumn,
  MatrixRow,
} from '../lib/benchmark-matrix';
import { plural } from '../lib/brief';
import type { BriefData } from '../lib/brief';
import type { CoreModel } from '../lib/core-schema';
import { dollars } from '../lib/metrics';
import type { Mode } from '../lib/mode';
import type { Scope } from '../lib/model-filter';
import { modelHref, routeHref } from '../lib/route';
import type { Route } from '../lib/route';
import { measuredSpec } from './Bands';
import { EvidenceButton } from './EvidenceDrawer';
import { LocalFigures, LocalNote, MemorySelect } from './Memory';
import './benchmark-matrix.css';

export type MatrixRoute = Extract<Route, { view: 'benchmarks' }>;

// The most models "Compare the models shown" offers to put side by side.
const sideBySide = 12;

const go = (route: MatrixRoute) => {
  window.location.hash = routeHref(route);
};

const price = (value: number | null) => (value === null ? '—' : dollars(value));

const benchmarkHref = (column: MatrixColumn) =>
  routeHref({ view: 'benchmark', id: column.benchmark.id });

function Result({
  data,
  model,
  column,
  cell,
  marked,
}: {
  data: BriefData;
  model: CoreModel;
  column: MatrixColumn;
  cell: MatrixCell | null;
  marked: boolean;
}) {
  if (!cell) return <span className="rd-muted">—</span>;
  const text = cellText(cell.value.n, column.benchmark);
  return (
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
      {marked ? <strong>{text}</strong> : text}
    </EvidenceButton>
  );
}

// Models down the side, one column per benchmark.
function Table({
  data,
  route,
  columns,
  groups,
  rows,
}: {
  data: BriefData;
  route: MatrixRoute;
  columns: MatrixColumn[];
  groups: { job: string; label: string; columns: number }[];
  rows: MatrixRow[];
}) {
  const chosen = new Set(route.models);
  const toggle = (id: string) =>
    go({
      ...route,
      models: chosen.has(id)
        ? route.models.filter((entry) => entry !== id)
        : [...route.models, id],
    });
  return (
    <div
      className="rd-mx-wrap"
      role="region"
      aria-label="Models by benchmark"
      tabIndex={0}
    >
      <table className="rd-table rd-mx-table">
        <thead>
          <tr>
            <th scope="col" rowSpan={2} className="rd-mx-corner">
              Model
            </th>
            <th scope="col" rowSpan={2} className="rd-num rd-mx-price">
              In $/M
            </th>
            <th scope="col" rowSpan={2} className="rd-num rd-mx-price">
              Out $/M
            </th>
            {groups.map((group) => (
              <th
                key={group.job}
                scope="colgroup"
                colSpan={group.columns}
                className="rd-mx-group"
              >
                <div>
                  <span>{group.label}</span>
                </div>
              </th>
            ))}
          </tr>
          <tr>
            {columns.map((column) => {
              const sorted = route.sort === column.benchmark.id;
              return (
                <th
                  key={column.benchmark.id}
                  scope="col"
                  className="rd-mx-head"
                  aria-sort={sorted ? 'descending' : undefined}
                  title={column.benchmark.what}
                >
                  <a href={benchmarkHref(column)}>{column.benchmark.name}</a>
                  <div className="rd-note">{column.benchmark.unit}</div>
                  <button
                    type="button"
                    className="rd-mx-sort"
                    aria-pressed={sorted}
                    aria-label={`Order rows by ${column.benchmark.name}`}
                    title={
                      sorted
                        ? 'Rows are ordered by this benchmark, highest first'
                        : 'Order rows by this benchmark, highest first'
                    }
                    onClick={() =>
                      go({
                        ...route,
                        sort: sorted ? null : column.benchmark.id,
                      })
                    }
                  >
                    <ArrowDown size={12} aria-hidden="true" />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.model.id}>
              <th scope="row" className="rd-mx-model">
                <div className="rd-mx-pick">
                  <label>
                    <input
                      type="checkbox"
                      checked={chosen.has(row.model.id)}
                      onChange={() => toggle(row.model.id)}
                      aria-label={`Compare ${row.model.name}`}
                    />
                  </label>
                  <div>
                    <a href={modelHref(row.model.id)}>{row.model.name}</a>
                    <div className="rd-note">
                      {row.model.provider}
                      <span className="rd-mx-count">
                        {' '}
                        · {plural(row.results, 'result')}
                      </span>
                      {route.memory !== null && row.local && (
                        <>
                          {' · '}
                          <LocalFigures
                            local={data.core.local}
                            entry={row.local}
                          />
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </th>
              <td className="rd-num rd-mx-price">{price(row.model.input)}</td>
              <td className="rd-num rd-mx-price">{price(row.model.output)}</td>
              {columns.map((column, at) => (
                <td key={column.benchmark.id} className="rd-num">
                  <Result
                    data={data}
                    model={row.model}
                    column={column}
                    cell={row.cells[at] ?? null}
                    marked={false}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Benchmarks down the side, one column per model compared.
function Compare({
  data,
  route,
  columns,
  rows,
}: {
  data: BriefData;
  route: MatrixRoute;
  columns: MatrixColumn[];
  rows: MatrixRow[];
}) {
  const shown = columns
    .map((column, at) => ({ column, at }))
    .filter(({ at }) => rows.some((row) => row.cells[at]));
  const empty = columns.length - shown.length;
  return (
    <>
      <div
        className="rd-mx-wrap"
        role="region"
        aria-label="Models compared, by benchmark"
        tabIndex={0}
      >
        <table className="rd-table rd-mx-table rd-mx-compare">
          <thead>
            <tr>
              <th scope="col" className="rd-mx-corner">
                Benchmark
              </th>
              {rows.map((row) => (
                <th key={row.model.id} scope="col" className="rd-mx-head">
                  <a href={modelHref(row.model.id)}>{row.model.name}</a>
                  <div className="rd-note">{row.model.provider}</div>
                  <button
                    type="button"
                    className="rd-mx-sort"
                    aria-label={`Remove ${row.model.name}`}
                    title="Remove from the comparison"
                    onClick={() =>
                      go({
                        ...route,
                        models: route.models.filter(
                          (entry) => entry !== row.model.id,
                        ),
                      })
                    }
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th
                scope="row"
                className="rd-mx-model"
                title="Input price, US$ per million tokens"
              >
                Input $/M
              </th>
              {rows.map((row) => (
                <td key={row.model.id} className="rd-num">
                  {price(row.model.input)}
                </td>
              ))}
            </tr>
            <tr>
              <th
                scope="row"
                className="rd-mx-model"
                title="Output price, US$ per million tokens"
              >
                Output $/M
              </th>
              {rows.map((row) => (
                <td key={row.model.id} className="rd-num">
                  {price(row.model.output)}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="rd-mx-model">
                Context tokens
              </th>
              {rows.map((row) => (
                <td key={row.model.id} className="rd-num">
                  {row.model.contextTokens === null
                    ? '—'
                    : row.model.contextTokens.toLocaleString()}
                </td>
              ))}
            </tr>
            {shown.map(({ column, at }, index) => {
              const top = highest(rows, at);
              const first = shown[index - 1]?.column.job !== column.job;
              return [
                first && (
                  <tr key={`group ${column.job}`} className="rd-mx-group-row">
                    <th scope="rowgroup" colSpan={rows.length + 1}>
                      <span>
                        {data.jobById.get(column.job)?.label ?? 'General index'}
                      </span>
                    </th>
                  </tr>
                ),
                <tr key={column.benchmark.id}>
                  <th
                    scope="row"
                    className="rd-mx-model"
                    title={column.benchmark.what}
                  >
                    <a href={benchmarkHref(column)}>{column.benchmark.name}</a>
                    <div className="rd-note">
                      {column.benchmark.unit} · {plural(column.models, 'model')}
                    </div>
                  </th>
                  {rows.map((row) => {
                    const cell = row.cells[at] ?? null;
                    return (
                      <td key={row.model.id} className="rd-num">
                        <Result
                          data={data}
                          model={row.model}
                          column={column}
                          cell={cell}
                          marked={top.has(row.model.id)}
                        />
                        {cell && <div className="rd-note">#{cell.rank}</div>}
                      </td>
                    );
                  })}
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
      <p className="rd-note">
        Bold is the highest result of the models compared on that benchmark, and
        any result whose published interval overlaps the highest&rsquo;s: no
        measured difference between those. # is the place among every model with
        a result on that benchmark.
        {empty > 0 &&
          ` ${plural(empty, 'benchmark')} with no result for these models ${empty === 1 ? 'is' : 'are'} not listed.`}
      </p>
    </>
  );
}

export default function BenchmarkMatrix({
  data,
  route,
  scope,
  mode,
}: {
  data: BriefData;
  route: MatrixRoute;
  scope: Scope;
  mode: Mode;
}) {
  const matrix = useMemo(
    () =>
      buildMatrix(data, {
        inScope: scope.model,
        memory: route.memory,
        job: route.job,
        sort: route.sort,
      }),
    [data, scope, route.memory, route.job, route.sort],
  );
  const compared = useMemo(
    () => comparedRows(data, matrix.columns, route.models),
    [data, matrix.columns, route.models],
  );
  const comparing = route.compare && compared.length > 0;
  const job = route.job === null ? null : data.jobById.get(route.job);
  return (
    <section className="rd-panel rd-mx">
      <div className="rd-mx-bar">
        {compared.length > 0 && (
          <span className="rd-seg">
            <a
              className="rd-seg-link"
              href={routeHref({ ...route, compare: false })}
              aria-current={!comparing}
            >
              All models
            </a>
            <a
              className="rd-seg-link"
              href={routeHref({ ...route, compare: true })}
              aria-current={comparing}
            >
              Compare {compared.length}
            </a>
          </span>
        )}
        {!comparing && (
          <label className="rd-mx-memory">
            <span>On this machine</span>
            <MemorySelect
              local={data.core.local}
              value={route.memory}
              any
              label="On this machine"
              onChange={(memory) => go({ ...route, memory })}
            />
          </label>
        )}
        {!comparing &&
          matrix.rows.length > 1 &&
          matrix.rows.length <= sideBySide && (
            <button
              type="button"
              className="rd-button"
              onClick={() =>
                go({
                  ...route,
                  models: matrix.rows.map((row) => row.model.id),
                  compare: true,
                })
              }
            >
              Compare the {matrix.rows.length} shown
            </button>
          )}
        {compared.length > 0 && (
          <button
            type="button"
            className="rd-button"
            onClick={() => go({ ...route, models: [], compare: false })}
          >
            Clear selection
          </button>
        )}
      </div>
      <p className="rd-note">
        {comparing
          ? `${plural(compared.length, 'model')} side by side`
          : `${plural(matrix.rows.length, 'model')} by ${plural(matrix.columns.length, 'benchmark')}`}
        {job ? ` for ${job.label}` : ''}. Each number is the model&rsquo;s best
        result on that benchmark, in the benchmark&rsquo;s own unit, and opens
        its records. Benchmarks are not comparable with each other.
        {!comparing &&
          matrix.without > 0 &&
          ` ${plural(matrix.without, 'model')} within the filters ${matrix.without === 1 ? 'has' : 'have'} no result here.`}
      </p>
      {!comparing && route.memory !== null && (
        <LocalNote
          local={data.core.local}
          memory={route.memory}
          outlook={mode === 'advanced'}
        />
      )}
      {matrix.columns.length === 0 ? (
        <p className="rd-note">No benchmark has a result for this job.</p>
      ) : comparing ? (
        <Compare
          data={data}
          route={route}
          columns={matrix.columns}
          rows={compared}
        />
      ) : matrix.rows.length === 0 ? (
        <p className="rd-note">No model within the filters has a result.</p>
      ) : (
        <Table
          data={data}
          route={route}
          columns={matrix.columns}
          groups={matrix.groups}
          rows={matrix.rows}
        />
      )}
      {!comparing && compared.length > 0 && (
        <div className="rd-mx-picked">
          <span>{plural(compared.length, 'model')} selected</span>
          <a
            className="rd-button rd-button-primary"
            href={routeHref({ ...route, compare: true })}
          >
            Compare
          </a>
        </div>
      )}
    </section>
  );
}
