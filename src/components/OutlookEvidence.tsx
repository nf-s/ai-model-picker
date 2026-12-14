import type { BriefData } from '../lib/brief';
import type { OutlookRow } from '../lib/core-schema';
import { memorySourceText } from '../lib/local';
import {
  backtestText,
  difference,
  hostedLevel,
  paceFor,
  points,
  scenarioName,
  scoreText,
} from '../lib/outlook';
import type { Comparison, ProjectionDetail, SizedRow } from '../lib/outlook';
import { modelHref } from '../lib/route';

function Source({ row }: { row: OutlookRow }) {
  return (
    <a href={row.url} target="_blank" rel="noreferrer">
      {row.name}
    </a>
  );
}

function Size({ row }: { row: SizedRow }) {
  return row.sizeUrl && row.needGb !== null ? (
    <a href={row.sizeUrl} target="_blank" rel="noreferrer">
      {row.needGb} GB
    </a>
  ) : (
    <>Unknown size</>
  );
}

export function ComparisonEvidence({
  comparison,
  data,
}: {
  comparison: Comparison;
  data: BriefData;
}) {
  const { rows, benchmark, history, memory } = comparison;
  return (
    <>
      {rows.map((row) => {
        const entry = row.modelId ? data.localById.get(row.modelId) : null;
        return (
          <article className="rd-record" key={row.name}>
            <header>
              <span className="rd-band-chip">
                {row.open ? 'Open weights' : 'Hosted'}
              </span>
              <time>
                Released{' '}
                <a
                  href={entry?.released.url ?? data.core.outlook.index.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {row.released}
                </a>
              </time>
            </header>
            <p>
              <Source row={row} /> ·{' '}
              <strong>{scoreText(row, benchmark.unit)}</strong>
              {benchmark.unit !== '%' && ` ${benchmark.unit}`}
            </p>
            {'needGb' in row && (
              <p>
                <Size row={row} />
                {entry && ` · ${memorySourceText(data.core.local, entry)}`}
              </p>
            )}
            {row.modelId && <a href={modelHref(row.modelId)}>Model records</a>}
          </article>
        );
      })}
      <p className="rd-note">
        <a href={benchmark.url} target="_blank" rel="noreferrer">
          {benchmark.name}
        </a>
        {' · '}Differences use unrounded scores.
      </p>
      {history && history.monthsCompared > 0 && (
        <>
          <h3 className="rd-h">Monthly best scores</h3>
          <p>
            {history.monthsAhead} of {history.monthsCompared} comparisons
            favoured the larger size. The largest lead was{' '}
            {points(history.largestGap ?? 0)} points.
          </p>
          <div className="rd-ol-wrap">
            <table className="rd-table rd-ol-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>{memory} GB</th>
                  <th>{history.gb ? `${history.gb} GB` : 'Any size'}</th>
                  <th>Lead</th>
                </tr>
              </thead>
              <tbody>
                {history.comparisons.map((row) => (
                  <tr key={row.date}>
                    <th scope="row">{row.date}</th>
                    <td>{points(row.base)}</td>
                    <td>{points(row.larger)}</td>
                    <td>
                      {row.ahead && row.larger - row.base < 0.05
                        ? '<0.1'
                        : difference(row.larger - row.base)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

function Records({ rows }: { rows: (OutlookRow | SizedRow)[] }) {
  return (
    <div className="rd-ol-wrap">
      <table className="rd-table rd-ol-table">
        <thead>
          <tr>
            <th>Release</th>
            <th>Model</th>
            <th>ECI</th>
            {rows.some((row) => 'needGb' in row) && <th>Memory</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td>{row.released}</td>
              <th scope="row">
                <Source row={row} />
              </th>
              <td>{points(row.score)}</td>
              {'needGb' in row && (
                <td>
                  <Size row={row} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ProjectionEvidence({ detail }: { detail: ProjectionDetail }) {
  const { projection, scenario, horizon, hosted, baseline } = detail;
  const { backtest, uses, paces, slowestYearGain } = projection;
  const pace = paceFor(projection, scenario);
  const value = horizon[scenario];
  const match = value.matches;
  return (
    <>
      <p>
        <strong>{points(value.score)} ECI</strong> · {horizon.date}
      </p>
      {pace !== null && (
        <p>
          {points(baseline.score)} for <Source row={baseline} /> +{' '}
          {points(pace)} points per year × {horizon.months / 12}{' '}
          {horizon.months === 12 ? 'year' : 'years'}. Figures are rounded after
          calculation.
        </p>
      )}
      <p>
        {hostedLevel(value)}
        {match &&
          'score' in match &&
          ` · ${points(match.score)} ECI · ${match.released}`}
      </p>
      {match && 'monthsPast' in match && (
        <p className="rd-note">
          The projected lead over {hosted.best.name} (
          {points(hosted.best.score)}) is converted to months at the hosted pace
          of {points(hosted.pointsPerYear)} points per year over 36 months.
        </p>
      )}
      <h3 className="rd-h">Pace in index points per year</h3>
      <p className="rd-note">
        Each line fits the monthly best score. Middle uses the slowest line and
        high uses the fastest. Low also considers the smallest annual gain over
        three years.
      </p>
      <div className="rd-ol-wrap">
        <table className="rd-table rd-ol-table">
          <thead>
            <tr>
              <th>Period</th>
              <th>Points per year</th>
              <th>Selected</th>
            </tr>
          </thead>
          <tbody>
            {paces.map(({ months, pointsPerYear }) => (
              <tr key={months}>
                <th scope="row">{months} months</th>
                <td>
                  {pointsPerYear === null
                    ? 'Too few results'
                    : points(pointsPerYear)}
                </td>
                <td>{uses[scenario] === months && scenarioName[scenario]}</td>
              </tr>
            ))}
            {slowestYearGain !== null && (
              <tr>
                <th scope="row">Slowest year</th>
                <td>{points(slowestYearGain)}</td>
                <td>{uses[scenario] === 'year' && scenarioName[scenario]}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <h3 className="rd-h">Open models that set the pace</h3>
      <Records rows={projection.records} />
      <h3 className="rd-h">Hosted records</h3>
      <p className="rd-note">
        Each projected score names the highest hosted record it reaches.
      </p>
      <Records rows={projection.hosted} />
      <h3 className="rd-h">12-month back-test</h3>
      {backtest ? (
        <>
          <p>{backtestText(backtest)}</p>
          <p className="rd-note">
            Each forecast uses only models released by its start date. Error is
            the result minus the middle estimate. Mean absolute error was{' '}
            {points(backtest.meanAbsError)} points.
          </p>
          <div className="rd-ol-wrap">
            <table className="rd-table rd-ol-table">
              <thead>
                <tr>
                  <th>From</th>
                  <th>Range</th>
                  <th>Middle</th>
                  <th>Result</th>
                  <th>Error</th>
                </tr>
              </thead>
              <tbody>
                {backtest.rows.map((row) => (
                  <tr key={row.origin}>
                    <th scope="row">{row.origin}</th>
                    <td>
                      {points(row.low)}–{points(row.high)}
                    </td>
                    <td>{points(row.mid)}</td>
                    <td>
                      {points(row.actual)} · <Source row={row.actualModel} />
                    </td>
                    <td>{difference(row.error)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p>Too little history for a back-test.</p>
      )}
    </>
  );
}
