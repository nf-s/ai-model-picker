import type { ReactNode } from 'react';
import type { BriefData } from '../lib/brief';
import { useBriefData } from '../lib/core-client';
import type { CoreData } from '../lib/core-client';
import type { OutlookRow } from '../lib/core-schema';
import {
  backtestText,
  comparisonRecords,
  difference,
  hostedLevel,
  points,
  scenarioName,
  scenarios,
  scoreText,
} from '../lib/outlook';
import type {
  Comparison,
  ProjectionDetail,
  SizedRow,
  Tier,
} from '../lib/outlook';
import { home, routeHref } from '../lib/route';
import type { OutlookRoute } from '../lib/route';
import { EvidenceButton } from './EvidenceDrawer';
import type { EvidenceSpec } from './EvidenceDrawer';
import { MemorySelect } from './Memory';
import './local-outlook.css';

type Props = { data: BriefData; tier: Tier; memory: OutlookRoute['memory'] };

function measured(
  data: BriefData,
  title: string,
  comparison: Comparison,
  note: string,
) {
  return (): EvidenceSpec => ({
    kind: 'measured',
    title,
    note,
    data,
    comparison,
    records: comparisonRecords(data, comparison),
  });
}

function rowsOf(...rows: (OutlookRow | SizedRow | null)[]) {
  return rows
    .filter((row) => row !== null)
    .filter(
      (row, index, all) =>
        all.findIndex((other) => other.name === row.name) === index,
    );
}

function Table({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      className="rd-panel rd-ol-wrap"
      tabIndex={0}
      role="region"
      aria-label={label}
    >
      <table className="rd-table rd-ol-table">{children}</table>
    </div>
  );
}

function Now({ data, tier, memory }: Props) {
  const { index, hosted, asOf } = data.core.outlook;
  const { best, matched, lagMonths, gap, reason } = tier.now;
  const spec = measured(
    data,
    `${index.name} · ${memory} GB`,
    {
      benchmark: index,
      rows: rowsOf(best, matched, hosted.best),
      memory,
    },
    reason ??
      `Lag is the time from the first hosted score at least as high as the local best to ${asOf}, in months of 30.44 days. A local lead counts as zero lag.`,
  );
  return (
    <section className="rd-section" aria-labelledby="ol-now">
      <div className="rd-ol-head">
        <h2 className="rd-h" id="ol-now">
          Now
        </h2>
        <p className="rd-note">
          <a href={index.url} target="_blank" rel="noreferrer">
            {index.name}
          </a>{' '}
          (ECI) · {asOf}
        </p>
      </div>
      {best ? (
        <div className="rd-panel rd-ol-now">
          <div>
            <span>Best within {memory} GB</span>
            <EvidenceButton spec={spec}>
              <strong>{points(best.score)}</strong> {best.name}
            </EvidenceButton>
            <small>
              {best.needGb} GB · Released {best.released}
            </small>
          </div>
          <div>
            <span>First hosted match</span>
            {matched && matched.score >= best.score ? (
              <>
                <EvidenceButton spec={spec}>
                  <strong>{points(matched.score)}</strong> {matched.name}
                </EvidenceButton>
                <small>Released {matched.released}</small>
              </>
            ) : (
              <p>{reason ?? 'No hosted model has reached this score.'}</p>
            )}
          </div>
          <div>
            <span>Hosted best</span>
            <EvidenceButton spec={spec}>
              <strong>{points(hosted.best.score)}</strong> {hosted.best.name}
            </EvidenceButton>
            <small>Released {hosted.best.released}</small>
          </div>
          <div>
            <span>Local lag</span>
            {lagMonths !== null ? (
              <EvidenceButton spec={spec}>
                <strong>{points(lagMonths)}</strong> months
              </EvidenceButton>
            ) : (
              'Not measurable'
            )}
            {gap !== null && (
              <small>
                {points(Math.abs(gap))} points{' '}
                {gap >= 0 ? 'behind' : 'ahead of'} hosted best
              </small>
            )}
          </div>
        </div>
      ) : (
        <p>{reason}</p>
      )}
      <p className="rd-note">
        The index uses full-precision scores. A smaller build can score lower.
        Memory figures use published file sizes or estimates and exclude long
        contexts. Open models without size data on the index ·{' '}
        {data.core.outlook.openWithoutSize} of {data.core.outlook.openRows}.
      </p>
    </section>
  );
}

function ByJob({ data, tier, memory }: Props) {
  return (
    <section className="rd-section" aria-labelledby="ol-jobs">
      <h2 className="rd-h" id="ol-jobs">
        By job
      </h2>
      <Table label="Lag by job">
        <thead>
          <tr>
            <th>Job and benchmark</th>
            <th>Best within {memory} GB</th>
            <th>First hosted match</th>
            <th>Hosted best</th>
            <th className="rd-num">Lag (months)</th>
          </tr>
        </thead>
        <tbody>
          {tier.byJob.map(
            ({
              benchmark,
              job,
              best,
              hosted,
              hostedBest,
              lagMonths,
              reason,
              hostedLeftOut,
            }) => {
              const omission = hostedLeftOut
                ? ` ${hostedLeftOut} hosted rows had no matched release date and were left out.`
                : '';
              const spec = measured(
                data,
                benchmark.name,
                {
                  benchmark,
                  rows: rowsOf(best, hosted, hostedBest),
                  memory,
                },
                `As of ${benchmark.readAt}. ${reason ?? 'Lag starts when a hosted model first reached the local score.'}${omission}`,
              );
              const cell = (row: OutlookRow | null) =>
                row && (
                  <EvidenceButton spec={spec}>
                    <b>{scoreText(row, benchmark.unit)}</b> {row.name}
                  </EvidenceButton>
                );
              return (
                <tr key={benchmark.id}>
                  <th scope="row">
                    <EvidenceButton spec={spec}>
                      {job?.label ?? benchmark.name}
                    </EvidenceButton>
                    <small>
                      {job && `${benchmark.name} · `}
                      {benchmark.readAt}
                    </small>
                  </th>
                  {best ? (
                    <>
                      <td>{cell(best)}</td>
                      <td>
                        {hosted && hosted.score >= best.score
                          ? cell(hosted)
                          : (reason ?? 'Local score ahead')}
                      </td>
                    </>
                  ) : (
                    <td colSpan={2} className="rd-muted">
                      {reason ?? 'No local result'}
                    </td>
                  )}
                  <td>{cell(hostedBest) ?? 'No hosted result'}</td>
                  <td className="rd-num">
                    {lagMonths === null ? (
                      '—'
                    ) : (
                      <EvidenceButton spec={spec}>
                        {points(lagMonths)}
                      </EvidenceButton>
                    )}
                  </td>
                </tr>
              );
            },
          )}
        </tbody>
      </Table>
      <p className="rd-note">
        Lag runs from the first hosted match to the latest release on each
        benchmark. Arena scores are preference ratings. Rows without a matched
        release date are excluded.
      </p>
    </section>
  );
}

function More({ data, tier, memory }: Props) {
  return (
    <section className="rd-section" aria-labelledby="ol-more">
      <h2 className="rd-h" id="ol-more">
        What more memory adds
      </h2>
      <Table label="Larger memory choices">
        <thead>
          <tr>
            <th>Usable memory</th>
            <th>Best open model</th>
            <th className="rd-num">ECI</th>
            <th className="rd-num">Gain over {memory} GB</th>
            <th className="rd-num">Months ahead</th>
          </tr>
        </thead>
        <tbody>
          {tier.more.map((history) => {
            const { gb, best, gapNow, monthsAhead, monthsCompared } = history;
            const label = gb ? `${gb} GB` : 'Any size';
            const spec = measured(
              data,
              `${label} compared with ${memory} GB`,
              {
                benchmark: data.core.outlook.index,
                rows: rowsOf(best, tier.now.best),
                memory,
                history,
              },
              'Each comparison takes the highest index score available at each size by that date.',
            );
            return (
              <tr key={label}>
                <th scope="row">
                  <EvidenceButton spec={spec}>{label}</EvidenceButton>
                </th>
                <td>
                  {best ? (
                    <EvidenceButton spec={spec}>{best.name}</EvidenceButton>
                  ) : (
                    'No result'
                  )}
                </td>
                <td className="rd-num">
                  {best && (
                    <EvidenceButton spec={spec}>
                      {points(best.score)}
                    </EvidenceButton>
                  )}
                </td>
                <td className="rd-num">
                  {gapNow !== null && (
                    <EvidenceButton spec={spec}>
                      {difference(gapNow)}
                    </EvidenceButton>
                  )}
                </td>
                <td className="rd-num">
                  <EvidenceButton spec={spec}>
                    {monthsAhead} of {monthsCompared}
                  </EvidenceButton>
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      <p className="rd-note">
        Comparisons include month ends over the last 36 months and the current
        reading. Any size includes models without a recorded size.
      </p>
    </section>
  );
}

function ProjectedCell({ detail }: { detail: ProjectionDetail }) {
  const { scenario, horizon } = detail;
  const value = horizon[scenario];
  return (
    <td>
      <EvidenceButton
        spec={() => ({
          kind: 'projection',
          title: `Projection · ${horizon.months} months · ${scenarioName[scenario]}`,
          detail,
        })}
      >
        <strong>{points(value.score)}</strong> {hostedLevel(value)}
      </EvidenceButton>
    </td>
  );
}

function Forecast({ data, tier }: Props) {
  const {
    projection,
    now: { best },
  } = tier;
  return (
    <section
      className="rd-section rd-ol-projection"
      aria-labelledby="ol-projection"
    >
      <div className="rd-ol-head">
        <h2 className="rd-h" id="ol-projection">
          Projection
        </h2>
        {projection && (
          <span className="rd-note">
            Built from records to {projection.builtFrom}
          </span>
        )}
      </div>
      {projection && best ? (
        <>
          <Table label="Projected index scores and hosted equivalents">
            <thead>
              <tr>
                <th>Horizon</th>
                {scenarios.map((s) => (
                  <th key={s}>{scenarioName[s]} ECI</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projection.horizons.map((horizon) => (
                <tr key={horizon.months}>
                  <th scope="row">
                    {horizon.months} months<small>{horizon.date}</small>
                  </th>
                  {scenarios.map((scenario) => (
                    <ProjectedCell
                      key={scenario}
                      detail={{
                        scenario,
                        horizon,
                        projection,
                        baseline: best,
                        hosted: data.core.outlook.hosted,
                      }}
                    />
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>
          <p>
            Each figure names the highest hosted score it reaches, or the
            projected lead at the recent hosted pace.
          </p>
          <p>
            {projection.backtest
              ? backtestText(projection.backtest)
              : 'Too little history for a 12-month back-test.'}
          </p>
          <p className="rd-note">
            The 24- and 36-month projections are untested. Sizes are entered by
            hand. The ranges describe past rates of progress, not confidence
            intervals.
          </p>
          <h3 className="rd-h">What could change the projection</h3>
          <ul>
            <li>
              Labs could stop releasing small open models or change their
              licences.
            </li>
            <li>Epoch may revise scores for earlier models.</li>
            <li>Quantisation could reduce performance more than expected.</li>
            <li>
              The pace within this memory limit may change, as it did between
              2024 and 2025.
            </li>
          </ul>
        </>
      ) : (
        <p>Too little history for a projection at this size.</p>
      )}
    </section>
  );
}

export default function LocalOutlook({
  route,
  coreData,
}: {
  route: OutlookRoute;
  coreData: CoreData;
}) {
  const data = useBriefData(coreData);
  const { memory } = route;
  const tier = data?.core.outlook.tiers.find((row) => row.gb === memory);
  const props = data && tier ? { data, tier, memory } : null;
  return (
    <div className="rd-page rd-ol">
      <header className="rd-page-head rd-ol-head">
        <h1>Local outlook</h1>
        {data && (
          <div className="rd-ol-controls">
            <label>
              Usable memory
              <MemorySelect
                local={data.core.local}
                value={memory}
                onChange={(next) => {
                  if (next !== null)
                    window.location.hash = routeHref({
                      ...route,
                      memory: next,
                    });
                }}
              />
            </label>
            <a href={routeHref({ ...home, runs: 'local', memory })}>
              Shortlist
            </a>
          </div>
        )}
      </header>
      {props && (
        <>
          <Now {...props} />
          <ByJob {...props} />
          <More {...props} />
          <Forecast {...props} />
        </>
      )}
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
