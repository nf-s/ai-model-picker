"""The local outlook: what open-weight models that fit a given amount of memory can do, measured and projected.

Reads four reviewed files and the model list, and returns the two blocks scripts/build-records.py
adds to core.json (docs/data.md):

- research/local-models.json: open-weight models with their parameters and the memory a 4-bit build
  needs, the memory choices and the memory method. Every value has its source link.
- research/epoch-index.json: the Epoch Capabilities Index with release dates and accessibility, the
  model groups of three Epoch run files, and Epoch's release date for each model group.
- research/lmarena-history.json: every row of eight Arena leaderboards, with its licence column.
- research/aliases/local-outlook.json: exact Arena names to the Epoch name whose release date they take.

`local` holds recorded facts only. `outlook` holds measurements and the one projected value in the app.

Method. A benchmark gives dated points (model, release date, score, open weights or not). The hosted
frontier at a date is the best score of any model without open weights released by then. A memory
choice's best at a date is the best score of an open-weight model, released by then, whose memory
figure is at or below the choice; "any size" takes every open-weight model. The lag at a date is the
months since the hosted frontier first reached that best. The projection keeps a pace the choice has
shown: straight lines through its monthly best over the last 12, 24 and 36 months; mid is the
slowest, high the fastest, low the smaller of the slowest and the smallest gain in any of the last
three years. The back-test repeats it at each month end from June 2024 and at the cutoff one year
before the as-of date. It uses only models released by then and compares with the best 12 months on.
An origin needs at least six lag readings in the previous 24 months and a lag at the target.

Usage: python3 -B scripts/local_outlook.py   (prints a short dated summary)
"""

import ast
import calendar
import datetime
import json
import math
import re
import statistics
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    'local': ROOT / 'research/local-models.json',
    'index': ROOT / 'research/epoch-index.json',
    'arena': ROOT / 'research/lmarena-history.json',
    'aliases': ROOT / 'research/aliases/local-outlook.json',
}
SNAPSHOT = ROOT / 'src/lib/snapshot.json'
SNAPSHOT_SCRIPT = ROOT / 'scripts/build-snapshot.py'
LMARENA_ALIASES = ROOT / 'research/aliases/lmarena.json'
JOBS = ROOT / 'research/jobs.json'

MONTH = 30.4375  # days in an average month
HORIZONS = (12, 24, 36)
PACE_WINDOWS = (12, 24, 36)
MIN_MONTHS = 12  # months with a best a pace needs within its window
COMPARE_WINDOW = 36
BACKTEST_HORIZON = 12
BACKTEST_FROM = datetime.date(2024, 6, 1)
# A back-test origin counts only when the choice's lag could be measured at LAG_HISTORY_MIN or more month
# ends in the LAG_HISTORY_WINDOW months before it, and at the target.
LAG_HISTORY_WINDOW = 24
LAG_HISTORY_MIN = 6
TIER_COUNT = 6
ANY_LABEL = 'Open weights, any size'
LICENCE_CLASSES = ('unrestricted', 'restricted', 'non-commercial', 'unknown')
PARAMETER_BASES = ('card', 'name')
MEMORY_BASES = ('stated', 'computed')
OPEN_PREFIX = 'Open weights'
CLOSED_LICENCE = 'Proprietary'
URL = re.compile(r'https?://[^\s/?#]+[^\s]*')
DATE = re.compile(r'[0-9]{4}-[0-9]{2}-[0-9]{2}')
NAME = re.compile(r'(.*?) \((.*)\)')
LOCAL_FIELDS = {'checkedAt', 'method', 'tiers', 'models'}
METHOD_FIELDS = {'gbPerBillion', 'overhead', 'bits', 'basis'}
MODEL_FIELDS = {'name', 'modelId', 'names', 'released', 'licence', 'parameters', 'memory'}
INDEX_FIELDS = {'source', 'fetchedAt', 'checkedAt', 'index', 'models', 'files', 'groups', 'releases', 'conflicting'}
ARENA_FIELDS = {'source', 'fetchedAt', 'checkedAt', 'leaderboards', 'rows'}
ALIAS_FIELDS = {'version', 'rule', 'aliases'}
# Arena leaderboards and Epoch run files the by-job table reads, in its order.
ARENA_BOARDS = (
    'text_style_control/overall', 'text_style_control/coding', 'text_style_control/creative_writing',
    'text_style_control/math', 'webdev/overall', 'vision_style_control/overall', 'document_style_control/overall',
    'search_style_control/overall',
)
EPOCH_FILES = ('otis_mock_aime_2024_2025', 'gpqa_diamond', 'simpleqa_verified')
# Settings an Arena name carries in brackets; the research/aliases/lmarena.json lookup drops them.
EFFORTS = {'max', 'xhigh', 'high', 'medium', 'low', 'minimal'}
TOOLS = {'codex harness'}


class LocalError(ValueError):
    """A reviewed input of the local outlook does not have the expected shape or does not resolve."""


def need(condition, message):
    if not condition:
        raise LocalError(message)


def is_number(value):
    return type(value) in (int, float) and math.isfinite(value)


def is_date(value):
    if type(value) is not str or not DATE.fullmatch(value):
        return False
    try:
        datetime.date.fromisoformat(value)
    except ValueError:
        return False
    return True


def is_url(value):
    return type(value) is str and URL.fullmatch(value) is not None


def read_json(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


# ---- Dates ------------------------------------------------------------------------------


def day(text):
    return datetime.date.fromisoformat(text)


def months(later, earlier):
    return (later - earlier).days / MONTH


def add_months(date, count):
    years, month = divmod(date.month - 1 + count, 12)
    year = date.year + years
    last = calendar.monthrange(year, month + 1)[1]
    return datetime.date(year, month + 1, min(date.day, last))


def month_ends(first, last):
    """The last day of each month after `first` and before `last`, then `last` itself."""
    dates, year, month = [], first.year, first.month
    while True:
        month += 1
        if month == 13:
            year, month = year + 1, 1
        end = datetime.date(year, month, 1) - datetime.timedelta(days=1)
        if end >= last:
            break
        if end >= first:
            dates.append(end)
    return dates + [last]


def ols(xs, ys):
    """(slope, intercept) of the least-squares line, or (0, mean) for fewer than two x values."""
    if len(set(xs)) < 2:
        return 0.0, (statistics.fmean(ys) if ys else 0.0)
    mx, my = statistics.fmean(xs), statistics.fmean(ys)
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    return slope, my - slope * mx


def one(value):
    return None if value is None else round(value, 1)


# ---- Input checks -------------------------------------------------------------------------


def check_import(key, data, fields):
    name = FILES[key].name
    need(type(data) is dict and set(data) == fields, f'{name}: fields differ from {sorted(fields)}')
    source = data['source']
    need(type(source) is dict and type(source.get('attribution')) is str
         and source['attribution'].endswith('Licensed under CC BY 4.0.'), f'{name}: no CC BY 4.0 attribution line')
    need(is_date(data['fetchedAt']), f'{name}: fetchedAt is not a date')
    need(is_date(data['checkedAt']), f'{name}: checkedAt is not set; review the import and set it (docs/updating.md)')


def check_index(data):
    check_import('index', data, INDEX_FIELDS)
    name = FILES['index'].name
    index = data['index']
    need(type(index) is dict and all(type(index.get(f)) is str and index[f] for f in ('id', 'name', 'unit'))
         and is_url(index.get('url')), f'{name}: the index entry has no id, name, unit or link')
    seen = set()
    for row in data['models']:
        need(type(row) is dict and set(row) == {'name', 'released', 'accessibility', 'score', 'lower', 'upper'},
             f'{name}: an index row has other fields')
        need(type(row['name']) is str and row['name'] and row['name'] not in seen,
             f'{name}: index row {row.get("name")!r} has no name or is listed twice')
        seen.add(row['name'])
        need(is_date(row['released']) and is_number(row['score']) and type(row['accessibility']) is str,
             f'{name}: index row {row["name"]} has no release date, score or accessibility')
    files = {}
    for entry in data['files']:
        need(type(entry) is dict and type(entry.get('file')) is str and is_url(entry.get('url'))
             and type(entry.get('name')) is str and type(entry.get('id')) is str, f'{name}: a file entry has no file, name or link')
        files[entry['file']] = entry
    need(set(EPOCH_FILES) <= set(files), f'{name}: files missing: {", ".join(sorted(set(EPOCH_FILES) - set(files)))}')
    seen = set()
    for row in data['groups']:
        need(type(row) is dict and set(row) == {'file', 'name', 'released', 'accessibility', 'score'},
             f'{name}: a group row has other fields')
        where = f'{name}: group {row["file"]} {row["name"]}'
        need(row['file'] in files and (row['file'], row['name']) not in seen, f'{where}: unknown file or listed twice')
        seen.add((row['file'], row['name']))
        need(is_date(row['released']) and is_number(row['score']) and type(row['accessibility']) is str,
             f'{where}: no release date, score or accessibility')
    seen = set()
    for row in data['releases']:
        need(type(row) is dict and set(row) == {'name', 'released', 'accessibility'}, f'{name}: a release row has other fields')
        need(row['name'] not in seen and is_date(row['released']), f'{name}: release {row["name"]} has no date or is listed twice')
        seen.add(row['name'])


def check_arena(data):
    check_import('arena', data, ARENA_FIELDS)
    name = FILES['arena'].name
    boards = {}
    for board in data['leaderboards']:
        need(type(board) is dict and type(board.get('leaderboard')) is str and is_url(board.get('url'))
             and is_date(board.get('publishedAt')) and type(board.get('name')) is str and type(board.get('id')) is str,
             f'{name}: a leaderboard has no key, name, link or publish date')
        boards[board['leaderboard']] = board
    need(set(ARENA_BOARDS) <= set(boards), f'{name}: leaderboards missing: {", ".join(sorted(set(ARENA_BOARDS) - set(boards)))}')
    for row in data['rows']:
        need(type(row) is dict and set(row) == {'leaderboard', 'model', 'licence', 'rating', 'lower', 'upper'},
             f'{name}: a row has other fields')
        need(row['leaderboard'] in boards and type(row['model']) is str and row['model'] and type(row['licence']) is str,
             f'{name}: row {row.get("model")!r} has no leaderboard, name or licence')
        need(is_number(row['rating']), f'{name}: {row["leaderboard"]} {row["model"]} has no rating')


def check_aliases(data, arena_names, epoch_names):
    name = FILES['aliases'].name
    need(type(data) is dict and set(data) == ALIAS_FIELDS, f'{name}: fields differ from {sorted(ALIAS_FIELDS)}')
    need(type(data['version']) is int and type(data['rule']) is str and data['rule'], f'{name}: no version or rule')
    need(type(data['aliases']) is dict, f'{name}: aliases is not an object')
    for arena, epoch in data['aliases'].items():
        need(arena in arena_names, f'{name}: {arena} is not an Arena name in {FILES["arena"].name}')
        need(epoch in epoch_names, f'{name}: {arena} names {epoch!r}, which is not an Epoch name in {FILES["index"].name}')
    return data['aliases']


def check_local(data, model_ids, epoch_names, arena_names, aliases):
    """The checked local-models file; raises LocalError naming the entry."""
    name = FILES['local'].name
    need(type(data) is dict and set(data) == LOCAL_FIELDS, f'{name}: fields differ from {sorted(LOCAL_FIELDS)}')
    need(is_date(data['checkedAt']), f'{name}: checkedAt is not a date')
    method = data['method']
    need(type(method) is dict and set(method) == METHOD_FIELDS, f'{name}: method fields differ from {sorted(METHOD_FIELDS)}')
    need(is_number(method['gbPerBillion']) and method['gbPerBillion'] > 0 and is_number(method['overhead'])
         and method['overhead'] >= 1 and method['bits'] == 4 and type(method['basis']) is str and method['basis'],
         f'{name}: the method needs GB per billion, overhead, bits and a basis')
    tiers = data['tiers']
    need(type(tiers) is list and len(tiers) == TIER_COUNT, f'{name}: {TIER_COUNT} memory choices expected')
    for tier in tiers:
        need(type(tier) is dict and set(tier) == {'gb', 'label'} and type(tier['gb']) is int and tier['gb'] > 0
             and type(tier['label']) is str and tier['label'], f'{name}: a memory choice needs gb and a label')
    need([t['gb'] for t in tiers] == sorted({t['gb'] for t in tiers}), f'{name}: memory choices are not ascending')
    seen, ids, owner, arena_owner = set(), set(), {}, {}
    for entry in data['models']:
        need(type(entry) is dict and set(entry) == MODEL_FIELDS, f'{name}: {entry.get("name")!r} has other fields')
        where = f'{name}: {entry["name"]}'
        need(type(entry['name']) is str and entry['name'] and entry['name'] not in seen, f'{where}: no name, or listed twice')
        seen.add(entry['name'])
        model_id = entry['modelId']
        need(model_id is None or model_id in model_ids, f'{where}: modelId {model_id} is not in the model list')
        need(model_id is None or model_id not in ids, f'{where}: modelId {model_id} is given to two entries')
        ids.add(model_id)
        names = entry['names']
        need(type(names) is dict and set(names) == {'epoch', 'arena'} and type(names['epoch']) is list
             and type(names['arena']) is list and (names['epoch'] or names['arena']),
             f'{where}: names needs an Epoch or Arena name')
        for epoch in names['epoch']:
            need(epoch in epoch_names, f'{where}: {epoch!r} is not an Epoch name in {FILES["index"].name}')
            need(epoch not in owner, f'{where}: {epoch!r} is also listed under {owner.get(epoch)}')
            owner[epoch] = entry['name']
        for arena in names['arena']:
            need(arena in arena_names, f'{where}: unknown Arena name {arena!r}')
            if names['epoch'] or arena in aliases:
                need(arena in aliases, f'{where}: Arena name {arena!r} has no pair in {FILES["aliases"].name}')
                need(aliases[arena] in names['epoch'], f'{where}: Arena name {arena!r} takes the date of {aliases[arena]!r}, '
                     'which this entry does not list')
            need(arena not in arena_owner, f'{where}: Arena name {arena!r} is also listed under {arena_owner.get(arena)}')
            arena_owner[arena] = entry['name']
        released = entry['released']
        need(type(released) is dict and set(released) == {'date', 'url'} and is_date(released['date']) and is_url(released['url']),
             f'{where}: released needs a date and its link')
        licence = entry['licence']
        need(type(licence) is dict and set(licence) == {'class', 'name', 'url'} and licence['class'] in LICENCE_CLASSES
             and type(licence['name']) is str and is_url(licence['url']), f'{where}: licence needs a class, a name and its link')
        params = entry['parameters']
        need(type(params) is dict and set(params) == {'totalB', 'activeB', 'basis', 'url', 'note'},
             f'{where}: parameters fields differ')
        need(is_number(params['totalB']) and params['totalB'] > 0, f'{where}: totalB is not a positive number')
        need(params['activeB'] is None or is_number(params['activeB']) and 0 < params['activeB'] <= params['totalB'],
             f'{where}: activeB is not null or a number up to totalB')
        need(params['basis'] in PARAMETER_BASES and is_url(params['url']) and type(params['note']) is str,
             f'{where}: parameters need a basis ({", ".join(PARAMETER_BASES)}), a link and a note')
        memory = entry['memory']
        need(type(memory) is dict and set(memory) == {'gb', 'basis', 'url', 'note'} and memory['basis'] in MEMORY_BASES
             and type(memory['note']) is str, f'{where}: memory needs gb, basis ({", ".join(MEMORY_BASES)}), url and note')
        if memory['basis'] == 'stated':
            need(is_number(memory['gb']) and memory['gb'] > 0 and is_url(memory['url']), f'{where}: a stated memory figure needs gb and its link')
        else:
            need(memory['gb'] is None and memory['url'] is None, f'{where}: a computed memory figure has no gb or link of its own')
    return data


def need_gb(entry, method):
    """The memory figure of a local-models entry, in GB."""
    memory = entry['memory']
    if memory['basis'] == 'stated':
        return memory['gb']
    return entry['parameters']['totalB'] * method['gbPerBillion'] * method['overhead']


def snapshot_aliases(path=SNAPSHOT_SCRIPT):
    """The explicit spelling aliases of scripts/build-snapshot.py, read without running it."""
    tree = ast.parse(Path(path).read_text(encoding='utf-8'))
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'aliases' for t in node.targets):
            value = ast.literal_eval(node.value)
            need(type(value) is dict, f'{path}: aliases is not a table')
            return value
    raise LocalError(f'{path}: no aliases table')


def arena_key(name):
    """An Arena name with its effort and harness settings taken out, as scripts/import_lmarena.py does."""
    match = NAME.fullmatch(name)
    if not match:
        return name
    parts = [part.strip() for part in match.group(2).split(',')]
    rest = [part for part in parts if part.lower() not in EFFORTS and part.lower() not in TOOLS]
    return f'{match.group(1)} ({", ".join(rest)})' if rest else match.group(1)


# ---- Series -------------------------------------------------------------------------------


class Series:
    """Dated points of one benchmark, with the hosted record setters and each memory choice's best.

    A point: {'name', 'date', 'score', 'open', 'need' (GB or None), 'row' (its source row)}."""

    def __init__(self, points, as_of=None):
        self.points = sorted((p for p in points if as_of is None or p['date'] <= as_of), key=lambda p: (p['date'], -p['score']))
        self.hosted = self.records([p for p in self.points if not p['open']])
        self.start = self.hosted[0]['score'] if self.hosted else None

    @staticmethod
    def records(points):
        """The points that set a new best, in date order."""
        best, out = None, []
        for p in points:
            if best is None or p['score'] > best:
                best = p['score']
                out.append(p)
        return out

    def frontier(self, date):
        """The hosted record holder at `date`, or None."""
        held = [p for p in self.hosted if p['date'] <= date]
        return held[-1] if held else None

    def tier_best(self, gb, date):
        """The best open point released by `date` that fits `gb` (None: any size); ties go to the earlier."""
        fits = [p for p in self.points if p['open'] and p['date'] <= date
                and (gb is None or (p['need'] is not None and p['need'] <= gb))]
        return max(fits, key=lambda p: (p['score'], -p['date'].toordinal())) if fits else None

    def reached(self, gb, date):
        """(lag in months, the hosted record that first reached the choice's best, reason when no lag)."""
        best = self.tier_best(gb, date)
        if best is None:
            return None, None, 'no open model that fits has a result'
        if self.start is None:
            return None, None, 'no hosted model has a result'
        if best['score'] < self.start:
            return None, None, 'below the first hosted result on record'
        for record in self.hosted:
            if record['date'] > date:
                break
            if record['score'] >= best['score']:
                return months(date, record['date']), record, None
        return 0.0, self.frontier(date), None

    def lag(self, gb, date):
        return self.reached(gb, date)[0]

    def frontier_line(self, origin, window=COMPARE_WINDOW):
        """Points per month of a straight line through the monthly hosted frontier of the `window` months to `origin`."""
        pairs = [(months(date, origin), self.frontier(date)['score'])
                 for date in month_ends(add_months(origin, -window), origin) if self.frontier(date)]
        return ols([x for x, _ in pairs], [y for _, y in pairs])[0]


def measured_months(series, gb, origin, window=LAG_HISTORY_WINDOW):
    """Month ends in the `window` months to `origin` at which the choice's lag can be measured."""
    return sum(series.lag(gb, date) is not None for date in month_ends(add_months(origin, -window), origin))


def tier_line(series, gb, origin, window):
    """Points per month of the choice's monthly best over the `window` months to `origin`, or None when
    it has a best in fewer than MIN_MONTHS of them."""
    pairs = [(months(date, origin), series.tier_best(gb, date)['score'])
             for date in month_ends(add_months(origin, -window), origin) if series.tier_best(gb, date)]
    if len(pairs) < MIN_MONTHS:
        return None
    return ols([x for x, _ in pairs], [y for _, y in pairs])[0]


def yearly_gains(series, gb, origin):
    """Points the choice's best gained in each of the last three years to `origin`, oldest first."""
    bests = []
    for back in (36, 24, 12, 0):
        date = add_months(origin, -back)
        best = series.tier_best(gb, date)
        if best and series.frontier(date):
            bests.append(best['score'])
    return [later - earlier for earlier, later in zip(bests, bests[1:])]


def paces(series, gb, origin):
    """The projection's paces in points per month, or None when the choice has too little history.

    {'windows': {12: pace or None, 24: ..., 36: ...}, 'slowestYear': gain per month or None,
     'low': (pace, use), 'mid': (pace, use), 'high': (pace, use)}; `use` is a window in months or 'year'."""
    if series.tier_best(gb, origin) is None:
        return None
    windows = {window: tier_line(series, gb, origin, window) for window in PACE_WINDOWS}
    if windows[24] is None:
        return None
    known = {window: value for window, value in windows.items() if value is not None}
    slowest = min(known, key=lambda window: (known[window], window))
    fastest = max(known, key=lambda window: (known[window], -window))
    gains = [gain / 12 for gain in yearly_gains(series, gb, origin)]
    year = min(gains) if gains else None
    low = (year, 'year') if year is not None and year < known[slowest] else (known[slowest], slowest)
    return {'windows': windows, 'slowestYear': year, 'low': low, 'mid': (known[slowest], slowest),
            'high': (known[fastest], fastest)}


def project(series, gb, origin, horizon):
    """(low, mid, high) scores `horizon` months after `origin`, or None."""
    made = paces(series, gb, origin)
    if made is None:
        return None
    best = series.tier_best(gb, origin)['score']
    return tuple(best + made[key][0] * horizon for key in ('low', 'mid', 'high'))


def backtest(points, as_of, gb, horizon=BACKTEST_HORIZON):
    """One row per month end from BACKTEST_FROM and the final cutoff `horizon` months before `as_of`: the projection
    made then from models released by then, against the choice's actual best `horizon` months on."""
    full = Series(points, as_of)
    rows = []
    for origin in month_ends(BACKTEST_FROM, add_months(as_of, -horizon)):
        then = Series(points, origin)
        target = add_months(origin, horizon)
        actual = full.tier_best(gb, target)
        if measured_months(then, gb, origin) < LAG_HISTORY_MIN or actual is None or full.lag(gb, target) is None:
            continue
        made = project(then, gb, origin, horizon)
        if made is None:
            continue
        rows.append({'origin': origin, 'target': target, 'low': made[0], 'mid': made[1], 'high': made[2],
                     'actual': actual['score'], 'actualModel': actual, 'error': actual['score'] - made[1]})
    return rows


def advantage(series, gb, other, as_of, window=COMPARE_WINDOW):
    """How often and by how much the `other` choice's best beat this one's, month by month."""
    comparisons = []
    for date in month_ends(add_months(as_of, -window), as_of):
        mine, theirs = series.tier_best(gb, date), series.tier_best(other, date)
        if mine and theirs:
            comparisons.append({'date': date.isoformat(), 'base': mine['score'], 'larger': theirs['score'],
                                'ahead': theirs['score'] > mine['score']})
    return comparisons


# ---- Sources ------------------------------------------------------------------------------


class Inputs:
    """The checked inputs, with the lookups the outlook needs."""

    def __init__(self, local, index, arena, aliases, snapshot, lmarena_aliases, job_data, spelling):
        self.model_ids = {model['id'] for model in snapshot['models']}
        self.by_name = {model['name']: model['id'] for model in snapshot['models']}
        self.spelling = spelling
        self.lmarena_aliases = lmarena_aliases
        check_index(index)
        check_arena(arena)
        epoch_names = {row['name'] for row in index['models']} | {row['name'] for row in index['releases']} | {
            row['name'] for row in index['groups']}
        arena_names = {row['model'] for row in arena['rows']}
        self.aliases = check_aliases(aliases, arena_names, epoch_names)
        self.local = check_local(local, self.model_ids, epoch_names, arena_names, self.aliases)
        self.index, self.arena = index, arena
        self.method = local['method']
        self.entry_of, self.arena_entry_of = {}, {}
        for entry in local['models']:
            for name in entry['names']['epoch']:
                self.entry_of[name] = entry
            for name in entry['names']['arena']:
                self.arena_entry_of[name] = entry
        # The release date an Epoch name gives: the earliest of its index row and its model group.
        self.release_of = {}
        for row in index['models'] + index['releases']:
            known = self.release_of.get(row['name'])
            self.release_of[row['name']] = min(known, row['released']) if known else row['released']
        # An Arena release absent from Epoch can still have a dated
        # announcement. Keep it off the index and use it on its board only.
        for arena_name, entry in self.arena_entry_of.items():
            if not entry['names']['epoch']:
                self.release_of[arena_name] = entry['released']['date']
        crosswalk = job_data['crosswalk']
        labels = {job['id']: job['label'] for job in job_data['jobs']}
        self.jobs = {
            source: {entry['label']: {'id': entry['job'], 'label': labels[entry['job']]}
                     for entry in crosswalk[source]['labels'] if entry.get('job') in labels}
            for source in ('arena-leaderboard', 'epoch-run')
        }

    def model_id(self, name, arena=False):
        """The model-list id a source name names exactly, or None."""
        entry = self.entry(name, arena)
        # A reviewed null can distinguish an earlier release from a model
        # with the same display name in the picker.
        if entry is not None:
            return entry['modelId']
        if arena:
            return self.lmarena_aliases.get(name) or self.lmarena_aliases.get(arena_key(name))
        found = self.by_name.get(self.spelling.get(name, name))
        return found if found in self.model_ids else None

    def epoch_open(self, name, accessibility):
        """Open weights per Epoch's accessibility column, or listed in research/local-models.json."""
        return accessibility.startswith(OPEN_PREFIX) or name in self.entry_of

    def entry(self, name, arena=False):
        """The research/local-models.json entry that lists a source name, or None."""
        return (self.arena_entry_of if arena else self.entry_of).get(name)

    def point(self, name, date, score, is_open, url, arena=False):
        entry = self.entry(name, arena) if is_open else None
        return {'name': name, 'date': day(date), 'score': score, 'open': is_open,
                'need': None if entry is None else need_gb(entry, self.method), 'url': url, 'arena': arena}

    def index_points(self):
        url = self.index['index']['url']
        return [self.point(row['name'], row['released'], row['score'], self.epoch_open(row['name'], row['accessibility']), url)
                for row in self.index['models']]

    def file_points(self, file):
        url = next(entry['url'] for entry in self.index['files'] if entry['file'] == file)
        return [self.point(row['name'], row['released'], row['score'], self.epoch_open(row['name'], row['accessibility']), url)
                for row in self.index['groups'] if row['file'] == file]

    def board_points(self, board):
        """(points, hosted rows left out for want of a release date). Rows that take the same Epoch
        release are one model; its best row counts."""
        url = next(entry['url'] for entry in self.arena['leaderboards'] if entry['leaderboard'] == board)
        groups, left_out = {}, 0
        for row in self.arena['rows']:
            if row['leaderboard'] != board:
                continue
            epoch = self.aliases.get(row['model'])
            if epoch is None and row['model'] in self.arena_entry_of:
                epoch = row['model']
            if epoch is None:
                left_out += row['licence'] == CLOSED_LICENCE
                continue
            best = groups.get(epoch)
            if best is None or row['rating'] > best['rating']:
                groups[epoch] = row
        points = []
        for epoch, row in groups.items():
            is_open = row['licence'] != CLOSED_LICENCE or row['model'] in self.arena_entry_of
            points.append(self.point(row['model'], self.release_of[epoch], row['rating'], is_open, url, arena=True))
        return points, left_out

    def row(self, point, sized=False):
        """A point as a source row for the page; with `sized`, its memory figure and parameters."""
        out = {
            'name': point['name'],
            'modelId': self.model_id(point['name'], point['arena']),
            'released': point['date'].isoformat(),
            'score': one(point['score']),
            'url': point['url'],
            'open': point['open'],
        }
        if sized:
            entry = self.entry(point['name'], point['arena']) if point['open'] else None
            out['needGb'] = one(point['need'])
            out['sizeUrl'] = (entry['memory']['url'] or entry['parameters']['url']) if entry else None
            out['totalB'] = entry['parameters']['totalB'] if entry else None
            out['activeB'] = entry['parameters']['activeB'] if entry else None
        return out


# ---- The blocks -------------------------------------------------------------------------


def local_block(inputs):
    """core.json `local`: the entries of research/local-models.json that name a model of the list."""
    data, method = inputs.local, inputs.method
    models = []
    for entry in data['models']:
        if entry['modelId'] is None:
            continue
        params, memory = entry['parameters'], entry['memory']
        models.append({
            'modelId': entry['modelId'],
            'released': dict(entry['released']),
            'licence': dict(entry['licence']),
            'parameters': dict(params),
            'memory': {
                'gb': one(need_gb(entry, method)),
                'basis': memory['basis'],
                'url': memory['url'] if memory['basis'] == 'stated' else params['url'],
                'note': memory['note'],
            },
        })
    return {
        'checkedAt': data['checkedAt'],
        'method': {key: method[key] for key in ('gbPerBillion', 'overhead', 'bits')},
        'tiers': [dict(tier) for tier in data['tiers']],
        'models': sorted(models, key=lambda m: m['modelId']),
    }


def matches(series, score, origin):
    """Where a projected score sits against the hosted records known at `origin`: the last hosted record
    at or below it, {'monthsPast': n} beyond the best at `origin` on the hosted pace, or None below
    the first hosted record."""
    past = [p for p in series.hosted if p['date'] <= origin]
    if not past:
        return None
    if score > past[-1]['score']:
        slope = series.frontier_line(origin)
        return {'monthsPast': one((score - past[-1]['score']) / slope) if slope > 0 else None}
    below = [p for p in past if p['score'] <= score]
    return below[-1] if below else None


def projection(inputs, series, gb, as_of, points):
    made = paces(series, gb, as_of)
    if made is None:
        return None
    best = series.tier_best(gb, as_of)['score']
    named = []

    def named_row(found):
        if found is None or 'monthsPast' in found:
            return found
        named.append(found)
        return inputs.row(found)

    horizons = []
    for horizon in HORIZONS:
        entry = {'months': horizon, 'date': add_months(as_of, horizon).isoformat()}
        for key in ('low', 'mid', 'high'):
            score = best + made[key][0] * horizon
            entry[key] = {'score': one(score), 'matches': named_row(matches(series, score, as_of))}
        horizons.append(entry)
    start = add_months(as_of, -max(PACE_WINDOWS))
    fitting = [p for p in series.points if p['open'] and (gb is None or (p['need'] is not None and p['need'] <= gb))]
    records = [p for p in Series.records(fitting) if p['date'] <= as_of]
    shown = [p for i, p in enumerate(records) if p['date'] >= start or (i + 1 < len(records) and records[i + 1]['date'] > start)]
    hosted = [p for i, p in enumerate(series.hosted)
              if p['date'] >= start or (i + 1 < len(series.hosted) and series.hosted[i + 1]['date'] > start) or p in named]
    rows = backtest(points, as_of, gb)
    test = None
    if rows:
        latest = rows[-1]
        test = {
            'horizon': BACKTEST_HORIZON,
            'forecasts': len(rows),
            'meanError': one(statistics.fmean(row['error'] for row in rows)),
            'meanAbsError': one(statistics.fmean(abs(row['error']) for row in rows)),
            'inRange': sum(row['low'] <= row['actual'] <= row['high'] for row in rows),
            'ranHigh': sum(row['error'] < 0 for row in rows),
            'latest': backtest_row(inputs, latest),
            'rows': [backtest_row(inputs, row) for row in rows],
        }
    use = {key: made[key][1] for key in ('low', 'mid', 'high')}
    return {
        'builtFrom': series.points[-1]['date'].isoformat(),
        'paces': [{'months': window, 'pointsPerYear': one(None if value is None else value * 12)}
                  for window, value in made['windows'].items()],
        'slowestYearGain': one(None if made['slowestYear'] is None else made['slowestYear'] * 12),
        'uses': use,
        'horizons': horizons,
        'records': [inputs.row(p, sized=True) for p in shown],
        'hosted': [inputs.row(p) for p in hosted],
        'backtest': test,
    }


def backtest_row(inputs, row):
    return {
        'origin': row['origin'].isoformat(),
        'target': row['target'].isoformat(),
        'low': one(row['low']),
        'mid': one(row['mid']),
        'high': one(row['high']),
        'actual': one(row['actual']),
        'actualModel': inputs.row(row['actualModel']),
        'error': one(row['error']),
    }


def by_job(inputs, sources, gb, as_of):
    out = []
    for source in sources:
        series, benchmark = source['series'], source['benchmark']
        read_at = series.points[-1]['date']
        lag, record, reason = series.reached(gb, read_at)
        best = series.tier_best(gb, read_at)
        out.append({
            'benchmark': {**benchmark, 'readAt': read_at.isoformat()},
            'job': source['job'],
            'best': None if best is None else inputs.row(best, sized=True),
            'hosted': None if record is None else inputs.row(record),
            'hostedBest': inputs.row(series.hosted[-1]) if series.hosted else None,
            'lagMonths': one(lag),
            'reason': reason,
            'hostedLeftOut': source['leftOut'],
        })
    return out


def outlook_block(inputs):
    """core.json `outlook`: measured state, by-job lags, bigger choices and the projection per choice."""
    as_of = day(inputs.index['fetchedAt'])
    points = inputs.index_points()
    series = Series(points, as_of)
    need(series.hosted, f'{FILES["index"].name}: no hosted model on the index')
    hosted_best = series.frontier(as_of)
    sources = []
    for board in ARENA_BOARDS:
        entry = next(b for b in inputs.arena['leaderboards'] if b['leaderboard'] == board)
        found, left_out = inputs.board_points(board)
        sources.append({
            'series': Series(found, as_of),
            'benchmark': {'id': entry['id'], 'name': entry['name'], 'url': entry['url'], 'unit': 'Arena rating',
                          'source': 'lmarena', 'publishedAt': entry['publishedAt']},
            'job': inputs.jobs['arena-leaderboard'].get(board),
            'leftOut': left_out,
        })
    for file in EPOCH_FILES:
        entry = next(f for f in inputs.index['files'] if f['file'] == file)
        sources.append({
            'series': Series(inputs.file_points(file), as_of),
            'benchmark': {'id': entry['id'], 'name': entry['name'], 'url': entry['url'], 'unit': '%',
                          'source': 'epoch', 'publishedAt': None},
            'job': inputs.jobs['epoch-run'].get(file),
            'leftOut': None,
        })
    sources = [source for source in sources if source['series'].points]
    choices = [(tier['gb'], tier['label']) for tier in inputs.local['tiers']] + [(None, ANY_LABEL)]
    tiers = []
    for gb, label in choices:
        lag, record, reason = series.reached(gb, as_of)
        best = series.tier_best(gb, as_of)
        more = []
        for other, _ in choices:
            if gb is None or (other is not None and other <= gb):
                continue
            comparisons = advantage(series, gb, other, as_of)
            gaps = [row['larger'] - row['base'] for row in comparisons]
            theirs = series.tier_best(other, as_of)
            more.append({
                'gb': other,
                'best': None if theirs is None else inputs.row(theirs, sized=True),
                'gapNow': one(gaps[-1]) if gaps else None,
                'monthsAhead': sum(gap > 0 for gap in gaps),
                'monthsCompared': len(gaps),
                'comparisons': comparisons,
                'largestGap': one(max(gaps)) if gaps else None,
            })
        tiers.append({
            'gb': gb,
            'label': label,
            'now': {
                'best': None if best is None else inputs.row(best, sized=True),
                'gap': None if best is None else one(hosted_best['score'] - best['score']),
                'lagMonths': one(lag),
                'matched': None if record is None else inputs.row(record),
                'reason': reason,
            },
            'byJob': by_job(inputs, sources, gb, as_of),
            'more': more,
            'projection': projection(inputs, series, gb, as_of, points),
        })
    index = inputs.index
    open_rows = [p for p in series.points if p['open']]
    return {
        'asOf': as_of.isoformat(),
        'index': {**{key: index['index'][key] for key in ('id', 'name', 'url', 'unit')},
                  'attribution': index['source']['attribution'], 'fetchedAt': index['fetchedAt'], 'checkedAt': index['checkedAt']},
        'arena': {'attribution': inputs.arena['source']['attribution'], 'fetchedAt': inputs.arena['fetchedAt'],
                  'checkedAt': inputs.arena['checkedAt']},
        'hosted': {'best': inputs.row(hosted_best), 'pointsPerYear': one(series.frontier_line(as_of) * 12)},
        'openWithoutSize': sum(p['need'] is None for p in open_rows),
        'openRows': len(open_rows),
        'tiers': tiers,
    }


def read_inputs(files=None, snapshot=None):
    """The checked inputs from the reviewed files (paths by key, defaults FILES) and the model list."""
    paths = {**FILES, **(files or {})}
    try:
        data = {key: read_json(path) for key, path in paths.items()}
        lmarena = read_json(LMARENA_ALIASES)
        jobs = read_json(JOBS)
        snapshot = snapshot if snapshot is not None else read_json(SNAPSHOT)
    except (OSError, json.JSONDecodeError) as error:
        raise LocalError(f'Could not read an input of the local outlook: {error}') from None
    return Inputs(data['local'], data['index'], data['arena'], data['aliases'], snapshot, lmarena['aliases'], jobs,
                  snapshot_aliases())


def build(files=None, snapshot=None):
    """(local, outlook) for core.json, or raise LocalError naming the file and entry."""
    inputs = read_inputs(files, snapshot)
    return local_block(inputs), outlook_block(inputs)


def summary(local, outlook):
    hosted = outlook['hosted']
    lines = [
        f'Local outlook as of {outlook["asOf"]} ({outlook["index"]["name"]}).',
        f'Hosted best: {hosted["best"]["name"]}, {hosted["best"]["score"]}; hosted pace {hosted["pointsPerYear"]} points a year.',
        f'{len(local["models"])} models of the list have a memory figure; {outlook["openWithoutSize"]} of '
        f'{outlook["openRows"]} open-weight index rows have none.',
    ]
    for tier in outlook['tiers']:
        now = tier['now']
        name = 'any size' if tier['gb'] is None else f'{tier["gb"]} GB'
        if now['best'] is None:
            lines.append(f'{name}: no model.')
            continue
        best = now['best']
        lines.append(f'{name}: {best["name"]} {best["score"]} (needs {best["needGb"]} GB), {now["gap"]} behind, '
                     f'lag {now["lagMonths"]} months.')
        made = tier['projection']
        if made:
            lines.append('  projection ' + '; '.join(
                f'{h["months"]} months {h["low"]["score"]} / {h["mid"]["score"]} / {h["high"]["score"]}' for h in made['horizons']))
            test = made['backtest']
            if test:
                latest = test['latest']
                lines.append(f'  back-test at {test["horizon"]} months: {test["forecasts"]} forecasts, mean error '
                             f'{test["meanError"]}, mean absolute error {test["meanAbsError"]}, {test["inRange"]} in range, '
                             f'{test["ranHigh"]} high; from {latest["origin"]}: {latest["low"]} / {latest["mid"]} / '
                             f'{latest["high"]}, actual {latest["actual"]}.')
    return '\n'.join(lines)


def main():
    try:
        local, outlook = build()
    except LocalError as error:
        raise SystemExit(str(error)) from None
    print(summary(local, outlook))


if __name__ == '__main__':
    sys.exit(main())
