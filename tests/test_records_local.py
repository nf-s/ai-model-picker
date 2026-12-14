"""Check the local outlook (scripts/local_outlook.py) on invented models, and that its blocks leave the rest of core.json alone."""

import copy
import datetime
import json
import runpy
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))

import local_outlook
from local_outlook import LocalError, Series, add_months, months

FIXTURES = ROOT / 'tests/fixtures/local'
JOBS = json.loads((ROOT / 'research/jobs.json').read_text(encoding='utf-8'))
LMARENA_ALIASES = {'Atlas 2': 'atlas-2'}
SPELLING = {}
day = datetime.date.fromisoformat


def fixture(name):
    return json.loads((FIXTURES / name).read_text(encoding='utf-8'))


def inputs(**changes):
    """Checked inputs from the fixtures, each replaced by `changes` where given."""
    data = {
        'local': fixture('local-models.json'),
        'index': fixture('epoch-index.json'),
        'arena': fixture('lmarena-history.json'),
        'aliases': fixture('aliases.json'),
        'snapshot': fixture('snapshot.json'),
    }
    data.update(changes)
    return local_outlook.Inputs(data['local'], data['index'], data['arena'], data['aliases'], data['snapshot'],
                                LMARENA_ALIASES, JOBS, SPELLING)


def point(name, date, score, is_open, need=None):
    return {'name': name, 'date': day(date), 'score': score, 'open': is_open, 'need': need, 'url': 'https://example.org',
            'arena': False}


class TestFit(unittest.TestCase):
    def setUp(self):
        self.inputs = inputs()
        self.points = {p['name']: p for p in self.inputs.index_points()}

    def test_memory_figure(self):
        # Computed: total parameters x 0.606 GB per billion x 1.10; stated: the source's figure.
        self.assertAlmostEqual(self.points['Cedar 30B']['need'], 30 * 0.606 * 1.1)
        self.assertEqual(self.points['Birch Mini']['need'], 15)
        # No entry, or a hosted model: no memory figure.
        self.assertIsNone(self.points['Elm']['need'])
        self.assertIsNone(self.points['Atlas 2']['need'])

    def test_open_weights(self):
        # Epoch's accessibility column, or an entry in local-models.json when Epoch gives none.
        self.assertTrue(self.points['Elm']['open'])
        self.assertTrue(self.points['Birch Mini']['open'])
        self.assertFalse(self.points['Atlas 3']['open'])

    def test_a_model_fits_at_or_below_the_choice(self):
        series = Series(self.points.values(), day('2025-12-01'))
        self.assertAlmostEqual(self.points['Oak 300B']['need'], 199.98)
        self.assertEqual(series.tier_best(200, day('2025-12-01'))['name'], 'Oak 300B')
        self.assertEqual(series.tier_best(100, day('2025-12-01'))['name'], 'Birch Mini')
        # A model without a memory figure never fits a choice, but counts for "any size".
        self.assertEqual(series.tier_best(400, day('2025-12-01'))['name'], 'Oak 300B')
        self.assertEqual(series.tier_best(None, day('2025-12-01'))['name'], 'Elm')

    def test_tier_best_by_date_and_ties(self):
        series = Series(self.points.values())
        self.assertEqual(series.tier_best(22, day('2025-06-01'))['name'], 'Cedar 30B')
        self.assertIsNone(series.tier_best(22, day('2024-02-01')))
        tied = Series([point('Early', '2025-01-01', 120, True, 10), point('Late', '2025-02-01', 120, True, 10)])
        self.assertEqual(tied.tier_best(22, day('2025-03-01'))['name'], 'Early')


class TestLag(unittest.TestCase):
    def setUp(self):
        self.series = Series(inputs().index_points())

    def test_months_since_the_hosted_frontier_reached_the_best(self):
        lag, record, reason = self.series.reached(22, day('2025-12-01'))
        self.assertEqual(record['name'], 'Atlas 2')
        self.assertAlmostEqual(lag, months(day('2025-12-01'), day('2024-09-01')))
        self.assertIsNone(reason)

    def test_below_the_first_hosted_score_has_no_lag(self):
        lag, record, reason = self.series.reached(22, day('2024-06-01'))
        self.assertIsNone(lag)
        self.assertIsNone(record)
        self.assertEqual(reason, 'below the first hosted result on record')

    def test_ahead_of_the_hosted_frontier_is_zero(self):
        self.assertEqual(self.series.lag(200, day('2025-07-01')), 0.0)
        self.assertEqual(self.series.lag(None, day('2025-12-01')), 0.0)

    def test_no_model_that_fits(self):
        self.assertEqual(self.series.reached(22, day('2024-01-01'))[2], 'no open model that fits has a result')


def steady(start='2022-01-31', count=48, slow=12):
    """Monthly open models: flat for the first `slow` months, then 2 points a month; one hosted model,
    which they all beat, so the lag is always measurable."""
    points = [point('Hosted', '2021-12-01', 90, False)]
    date = day(start)
    for n in range(count):
        score = 100 + max(0, n - slow) * 2
        points.append(point(f'Open {n}', date.isoformat(), score, True, 10))
        date = add_months(date, 1)
    return points


class TestPace(unittest.TestCase):
    def test_forecast_dates_follow_calendar_months(self):
        self.assertEqual(add_months(day('2026-12-14'), 24), day('2028-12-14'))
        self.assertEqual(add_months(day('2024-02-29'), -12), day('2023-02-28'))

    def test_low_mid_and_high(self):
        points = steady()
        origin = day('2025-12-31')
        series = Series(points, origin)
        made = local_outlook.paces(series, 22, origin)
        windows = made['windows']
        # The last two years rose 2 points a month; the 36-month line takes in the flat year.
        self.assertAlmostEqual(windows[12], 2.0, places=1)
        self.assertAlmostEqual(windows[24], 2.0, places=1)
        self.assertLess(windows[36], windows[24])
        self.assertEqual(made['mid'], (windows[36], 36))
        self.assertEqual(made['high'][1] in (12, 24), True)
        self.assertEqual(made['high'][0], max(windows.values()))
        # The slowest year is below the slowest line, so low takes it.
        self.assertEqual(made['low'][1], 'year')
        self.assertLess(made['low'][0], made['mid'][0])
        low, mid, high = local_outlook.project(series, 22, origin, 12)
        best = series.tier_best(22, origin)['score']
        self.assertAlmostEqual(mid, best + windows[36] * 12)
        self.assertLessEqual(low, mid)
        self.assertLessEqual(mid, high)

    def test_too_little_history(self):
        points = steady(start='2025-06-30', count=6)
        self.assertIsNone(local_outlook.paces(Series(points), 22, day('2025-12-31')))


class TestBacktest(unittest.TestCase):
    def test_uses_only_models_released_by_the_origin(self):
        points = steady(count=36)
        as_of = day('2025-12-31')
        before = local_outlook.backtest(points, as_of, 22)
        origin = before[-1]['origin']
        # A far better model released a day after the last origin changes the actual result, not the forecast.
        late = point('Late', (origin + datetime.timedelta(days=1)).isoformat(), 300, True, 10)
        after = local_outlook.backtest(points + [late], as_of, 22)
        self.assertEqual(len(after), len(before))
        for old, new in zip(before, after):
            self.assertEqual((old['low'], old['mid'], old['high']), (new['low'], new['mid'], new['high']))
        self.assertEqual(after[-1]['actual'], 300)
        self.assertEqual(after[-1]['actualModel']['name'], 'Late')
        self.assertNotEqual(before[-1]['actual'], 300)

    def test_origins_are_month_ends_with_a_year_to_spare(self):
        rows = local_outlook.backtest(steady(count=48), day('2025-12-31'), 22)
        self.assertEqual(rows[-1]['origin'], add_months(day('2025-12-31'), -12))
        self.assertTrue(all(row['origin'] >= day('2024-06-01') for row in rows))
        self.assertTrue(all(row['target'] == add_months(row['origin'], 12) for row in rows))


class TestBlocks(unittest.TestCase):
    def setUp(self):
        self.inputs = inputs()
        self.outlook = local_outlook.outlook_block(self.inputs)

    def test_local_block_has_the_contract_shape(self):
        local = local_outlook.local_block(self.inputs)
        self.assertEqual(set(local), {'checkedAt', 'method', 'tiers', 'models'})
        self.assertEqual(local['method'], {'gbPerBillion': 0.606, 'overhead': 1.1, 'bits': 4})
        self.assertEqual([m['modelId'] for m in local['models']], ['birch-mini', 'cedar-30b'])
        cedar = local['models'][1]
        self.assertEqual(set(cedar), {'modelId', 'released', 'licence', 'parameters', 'memory'})
        self.assertEqual(cedar['memory'], {'gb': 20.0, 'basis': 'computed', 'url': 'https://epoch.ai/eci', 'note': ''})
        self.assertEqual(local['models'][0]['memory']['url'], 'https://example.org/birch-mini')

    def test_outlook_now_and_choices(self):
        outlook = self.outlook
        self.assertEqual(outlook['asOf'], '2025-12-01')
        self.assertEqual(outlook['hosted']['best']['name'], 'Atlas 3')
        self.assertEqual([t['gb'] for t in outlook['tiers']], [22, 48, 75, 100, 200, 400, None])
        small = outlook['tiers'][0]
        self.assertEqual(small['now']['best']['name'], 'Birch Mini')
        self.assertEqual(small['now']['best']['needGb'], 15)
        self.assertEqual(small['now']['gap'], 12.0)
        self.assertEqual(small['now']['matched']['name'], 'Atlas 2')
        self.assertEqual(small['now']['matched']['modelId'], 'atlas-2')
        self.assertEqual([m['gb'] for m in small['more']], [48, 75, 100, 200, 400, None])
        self.assertEqual(outlook['tiers'][-1]['more'], [])
        self.assertEqual(outlook['openWithoutSize'], 1)

    def test_by_job_uses_the_alias_dates_and_counts_undated_hosted_rows(self):
        jobs = {entry['benchmark']['id']: entry for entry in self.outlook['tiers'][1]['byJob']}
        overall = jobs['lmarena-text_style_control-overall']
        self.assertEqual(overall['job'], {'id': 'chat', 'label': 'Everyday questions and advice'})
        self.assertEqual(overall['best']['name'], 'Cedar 30B')
        self.assertEqual(overall['best']['modelId'], 'cedar-30b')
        self.assertEqual(overall['hosted']['name'], 'Atlas 2 (High)')
        self.assertEqual(overall['hosted']['released'], '2024-09-01')
        self.assertEqual(overall['hostedLeftOut'], 1)
        search = jobs['lmarena-search_style_control-overall']
        self.assertIsNone(search['lagMonths'])
        self.assertEqual(search['reason'], 'no open model that fits has a result')
        self.assertEqual(jobs['epoch-gpqa_diamond']['best']['score'], 60.0)


class TestValidation(unittest.TestCase):
    def assertStops(self, message, **changes):
        with self.assertRaisesRegex(LocalError, message):
            inputs(**changes)

    def edited(self, name, change):
        data = fixture(name)
        change(data)
        return data

    def test_unreviewed_import(self):
        self.assertStops(r'epoch-index.json: checkedAt is not set',
                         index=self.edited('epoch-index.json', lambda d: d.update(checkedAt='')))
        self.assertStops(r'lmarena-history.json: checkedAt is not set',
                         arena=self.edited('lmarena-history.json', lambda d: d.update(checkedAt='')))

    def test_names_must_resolve_exactly(self):
        self.assertStops(r'unknown Arena name', local=self.edited(
            'local-models.json', lambda d: d['models'][0]['names'].update(epoch=[], arena=['Missing'])))
        self.assertStops(r"local-models.json: Cedar 30B: 'Cedar 30b' is not an Epoch name",
                         local=self.edited('local-models.json', lambda d: d['models'][1]['names'].update(epoch=['Cedar 30b'])))
        self.assertStops(r"local-outlook.json: Cedar 30B names 'Cedar'",
                         aliases=self.edited('aliases.json', lambda d: d['aliases'].update({'Cedar 30B': 'Cedar'})))
        self.assertStops(r'local-outlook.json: Nobody is not an Arena name',
                         aliases=self.edited('aliases.json', lambda d: d['aliases'].update({'Nobody': 'Atlas 1'})))
        self.assertStops(r"Pine 7B: Arena name 'Cedar 30B' takes the date of 'Cedar 30B'",
                         local=self.edited('local-models.json', lambda d: d['models'][0]['names'].update(arena=['Cedar 30B'])))

    def test_duplicates(self):
        def twice(data):
            data['models'].append(copy.deepcopy(data['models'][0]))
        self.assertStops(r'local-models.json: Pine 7B: no name, or listed twice', local=self.edited('local-models.json', twice))

        def same_id(data):
            data['models'][0]['modelId'] = 'cedar-30b'
        self.assertStops(r'modelId cedar-30b is given to two entries', local=self.edited('local-models.json', same_id))

    def test_every_value_has_its_link(self):
        def no_link(data):
            data['models'][3]['memory']['url'] = None
        self.assertStops(r'Birch Mini: a stated memory figure needs gb and its link', local=self.edited('local-models.json', no_link))

        def no_parameter_link(data):
            data['models'][0]['parameters']['url'] = ''
        self.assertStops(r'Pine 7B: parameters need a basis', local=self.edited('local-models.json', no_parameter_link))

    def test_unknown_model_id(self):
        self.assertStops(r'Oak 300B: modelId oak-300b is not in the model list',
                         local=self.edited('local-models.json', lambda d: d['models'][2].update(modelId='oak-300b')))


class TestTrackedFiles(unittest.TestCase):
    def test_arena_only_models_have_a_release_date_and_source(self):
        source = local_outlook.read_inputs()
        entries = {row['modelId']: row for row in local_outlook.local_block(source)['models']}
        for model in ('qwen3-8-flash-next', 'nemotron-3-5-super-vl', 'minimax-m3-1-flash',
                      'hy4-preview', 'tencent-hy4', 'mimo-v2-5-pro', 'mimo-v2-6-flash', 'mimo-v2-6-pro'):
            self.assertIn(model, entries)
        self.assertNotIn('mistral-large-4-preview', entries)
        self.assertIn('mistral-large-4', entries)
        board, _ = source.board_points('webdev/overall')
        row = next(p for p in board if p['name'] == 'Qwen3.8-Flash-Next')
        self.assertEqual(row['date'], day('2026-08-26'))
        self.assertTrue(row['open'])
        self.assertEqual(local_outlook.one(row['need']), 120.0)

    def test_new_picker_models_with_reviewed_sizes(self):
        source = local_outlook.read_inputs()
        entries = {row['modelId']: row for row in local_outlook.local_block(source)['models']}
        self.assertEqual(entries['qwen4-35b-a3b']['memory']['gb'], 35.2)
        self.assertIn('amazon-ergo-1-0', entries)
        self.assertIsNone(source.model_id('DeepSeek V4.1 Flash'))
        self.assertEqual(source.model_id('DeepSeek V4.1 Flash 1017'), 'deepseek-flash')
        self.assertEqual(source.model_id('DeepSeek-V4.1-Flash-20261017 (Max)', arena=True), 'deepseek-flash')
        self.assertEqual(source.model_id('Beam 1.0 501B A23B', arena=True), 'beam-1-0')

    def test_the_reviewed_files_resolve(self):
        local, outlook = local_outlook.build()
        self.assertEqual(len(local['tiers']), 6)
        self.assertEqual(len(outlook['tiers']), 7)
        ids = [model['modelId'] for model in local['models']]
        self.assertEqual(ids, sorted(set(ids)))
        for tier in outlook['tiers']:
            for row in tier['more']:
                self.assertEqual(row['monthsCompared'], len(row['comparisons']))
                self.assertEqual(row['monthsAhead'], sum(c['larger'] > c['base'] for c in row['comparisons']))


class TestCoreHook(unittest.TestCase):
    """The two blocks are added to core.json and change nothing else, the search index input included."""

    def test_existing_blocks_and_records_are_unchanged(self):
        build = runpy.run_path(str(ROOT / 'scripts/build-records.py'))
        records_test = runpy.run_path(str(ROOT / 'tests/test_records.py'))
        args = (records_test['SNAPSHOT'], records_test['GUIDE'], records_test['JOBS'], records_test['hn_export'](),
                records_test['IMPORTED'], records_test['USAGE'], False)
        blocks = local_outlook.build()
        with_local, with_records = build['build_core'](*args, blocks)
        without, without_records = build['build_core'](*args)
        self.assertEqual(with_records, without_records)
        self.assertEqual({k: v for k, v in with_local.items() if k not in ('local', 'outlook')},
                         {k: v for k, v in without.items() if k not in ('local', 'outlook')})
        self.assertEqual((with_local['local'], with_local['outlook']), blocks)
        self.assertIsNone(without['local'])
        self.assertIsNone(without['outlook'])


if __name__ == '__main__':
    unittest.main()
