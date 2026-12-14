import { recordBenchmark, recordScore } from './brief.ts';
import type { BriefData } from './brief.ts';
import type { CoreOutlook, OutlookRow } from './core-schema.ts';

export type Tier = CoreOutlook['tiers'][number];
export type SizedRow = NonNullable<Tier['now']['best']>;
export type Projection = NonNullable<Tier['projection']>;
export type Horizon = Projection['horizons'][number];
export type Scenario = keyof Projection['uses'];
export const scenarios: Scenario[] = ['low', 'mid', 'high'];
export const scenarioName = { low: 'Low', mid: 'Middle', high: 'High' };

export type Comparison = {
  benchmark: { id: string; name: string; unit: string; url: string };
  rows: (OutlookRow | SizedRow)[];
  history?: Tier['more'][number];
  memory: number;
};

export type ProjectionDetail = {
  projection: Projection;
  horizon: Horizon;
  scenario: Scenario;
  hosted: CoreOutlook['hosted'];
  baseline: SizedRow;
};

export const points = (value: number) => value.toFixed(1);
export const difference = (value: number) =>
  `${value > 0 ? '+' : ''}${points(value)}`;

export function scoreText(row: OutlookRow, unit: string) {
  return points(row.score) + (unit === '%' ? '%' : '');
}

export function hostedLevel({ matches }: Horizon[Scenario]) {
  if (!matches) return 'Below the first hosted score';
  if ('monthsPast' in matches)
    return matches.monthsPast === null
      ? 'Above the hosted best'
      : `${points(matches.monthsPast)} months beyond the hosted best`;
  return matches.name;
}

export function paceFor(projection: Projection, scenario: Scenario) {
  const window = projection.uses[scenario];
  if (window === 'year') return projection.slowestYearGain;
  return (
    projection.paces.find((pace) => pace.months === window)?.pointsPerYear ??
    null
  );
}

// Historical releases outside the model list are source rows only. Neither
// a different benchmark nor another score for the model supports this result.
export function comparisonRecords(
  data: BriefData,
  { benchmark, rows }: Comparison,
) {
  const records = new Map<string, BriefData['measured'][number]>();
  for (const row of rows) {
    if (!row.modelId) continue;
    for (const record of data.measuredByModel.get(row.modelId) ?? []) {
      const score = recordScore(record);
      if (recordBenchmark(record) !== benchmark.id || score === null) continue;
      // The outlook rounds to tenths. The published Arena records round
      // the same ratings to integers.
      const tolerance = benchmark.unit === 'Arena rating' ? 0.5 : 0.05;
      if (Math.abs(score - row.score) <= tolerance + 1e-9)
        records.set(record.id, record);
    }
  }
  return Array.from(records.values());
}

export function backtestText(test: NonNullable<Projection['backtest']>) {
  const { origin, low, high, actual } = test.latest;
  const bias =
    test.meanError === 0
      ? 'had no average bias'
      : `ran ${points(Math.abs(test.meanError))} points ${test.meanError < 0 ? 'high' : 'low'} on average`;
  return `From ${origin} the 12-month range was ${points(low)}–${points(high)}. The result was ${points(actual)}. Across ${test.forecasts} forecasts the middle estimate ${bias}. ${test.inRange} of ${test.forecasts} results fell inside the range.`;
}
