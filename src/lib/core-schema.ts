import { z } from 'zod';
import { hnThemeSchema } from './hn-published.ts';
import { memoryChoices } from './local.ts';
import { recordSchema, stances } from './records.ts';

// build/records/core.json as `npm run records:build` writes it. The app reads
// it through this schema in development and in the published build.

const text = z.string().min(1);
const day = z.iso.date();
const jobId = z.string().regex(/^[a-z][a-z0-9-]*$/);
const count = z.number().int().nonnegative();
const tally = z.tuple([count, count, count, count]);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const targetKey = z.string().regex(/^(model|line|version|tool)\|\S(?:.*\S)?$/);
const share = z.number().min(0).max(1);
const surface = z.enum(['coding-agent', 'chat-app', 'api', 'local-runner']);
// A Hacker News count's setting and run: 'local|unattended'; '|' is the
// default and is never kept as a table of its own.
const cell = z
  .string()
  .regex(/^(local)?\|(unattended|parallel)?$/)
  .refine((value) => value !== '|');

const importedSource = z.strictObject({
  fetchedAt: day,
  checkedAt: day,
  attribution: text,
  records: count,
});

export const coreJobSchema = z.strictObject({
  id: jobId,
  label: text,
  parent: jobId.optional(),
  benchmarks: z.array(text),
  // The benchmarks that order the job on each surface, the default first.
  bySurface: z.partialRecord(surface, z.array(text).min(1)).optional(),
  guideTask: text.optional(),
});

export const coreBenchmarkSchema = z.strictObject({
  id: text,
  name: text,
  category: z.string(),
  general: z.boolean(),
  unit: text,
  scale: z.enum(['percent', 'index', 'rating']),
  what: text,
  methodology: z.string(),
  costMethod: z.string(),
  url: z.httpUrl(),
  source: text,
  publishedAt: z.union([z.literal(''), day]),
  attribution: z.string(),
  // The rows the source lists, for an imported leaderboard or run; null for
  // the snapshot's benchmarks.
  rows: count.nullable(),
});

// The brief each App guide task links to: a job, or none with the reason.
export const guideLinkSchema = z.union([
  z.strictObject({ task: text, job: jobId }),
  // A loose link says how the guide's task and the job differ.
  z.strictObject({
    task: text,
    job: jobId,
    fit: z.literal('loose'),
    note: text,
  }),
  z.strictObject({ task: text, job: z.null(), note: text }),
]);
const countsSchema = z.record(
  targetKey,
  z.record(z.union([z.literal(''), jobId]), z.record(month, tally)),
);
// The same counts for each theme of a label, toward that label's target.
const themesSchema = z.record(
  targetKey,
  z.record(
    z.union([z.literal(''), jobId]),
    z.record(month, z.partialRecord(hnThemeSchema, tally)),
  ),
);
const commentsSchema = z.record(
  z.union([z.literal(''), jobId]),
  z.array(z.number().int().positive()),
);
const sourceCounts = z.record(z.string(), count);

const usageTop = z.strictObject({
  modelId: z.string(),
  route: text,
  share,
});

const usageSchema = z.strictObject({
  source: text,
  url: z.httpUrl(),
  licence: text,
  terms: text,
  fetchedAt: day,
  checkedAt: day,
  note: text,
  tokens: z.strictObject({
    asOf: text,
    period: z.strictObject({ start: day, end: day }),
    meta: z.record(z.string(), z.union([z.string(), z.number()])),
    attribution: text,
    what: text,
    models: z.array(
      z.strictObject({
        modelId: text,
        share,
        tokens: count,
        days: count,
      }),
    ),
  }),
  tasks: z.strictObject({
    asOf: text,
    period: z.strictObject({ start: day, end: day }),
    meta: z.record(z.string(), z.union([z.string(), z.number()])),
    attribution: text,
    what: text,
    tags: z.array(
      z.strictObject({
        tag: text,
        label: text,
        job: z.union([z.literal(''), jobId]),
        share,
        top: z.array(usageTop),
      }),
    ),
  }),
});

// Open-weight models' recorded sizes from research/local-models.json, entered
// by hand from the linked sources. Every model here has a memory figure for a
// 4-bit build: stated by a source, or computed from the parameters by
// `method`.
const localSchema = z.strictObject({
  checkedAt: day,
  method: z.strictObject({
    gbPerBillion: z.number().positive(),
    overhead: z.number().positive(),
    bits: z.number().int().positive(),
  }),
  tiers: z.array(z.strictObject({ gb: z.number().positive(), label: text })),
  models: z.array(
    z.strictObject({
      modelId: text,
      released: z.strictObject({ date: day, url: z.httpUrl() }),
      licence: z.strictObject({
        class: z.enum([
          'unrestricted',
          'restricted',
          'non-commercial',
          'unknown',
        ]),
        name: z.string(),
        url: z.httpUrl(),
      }),
      parameters: z.strictObject({
        totalB: z.number().positive(),
        // null for a dense model.
        activeB: z.number().positive().nullable(),
        basis: z.enum(['card', 'name']),
        url: z.httpUrl(),
        note: z.string(),
      }),
      memory: z.strictObject({
        gb: z.number().positive(),
        basis: z.enum(['stated', 'computed']),
        url: z.httpUrl(),
        note: z.string(),
      }),
    }),
  ),
});

// The outlook uses source rows, including models outside the model list.
// Only open rows used to compare memory choices carry size fields.
const outlookRow = z.strictObject({
  name: text,
  modelId: text.nullable(),
  released: day,
  score: z.number(),
  url: z.httpUrl(),
});
const hostedRow = outlookRow.extend({ open: z.literal(false) });
const openRow = outlookRow.extend({ open: z.literal(true) });
const sizedRow = openRow
  .extend({
    needGb: z.number().positive().nullable(),
    sizeUrl: z.httpUrl().nullable(),
    totalB: z.number().positive().nullable(),
    activeB: z.number().positive().nullable(),
  })
  .refine(
    ({ needGb, sizeUrl, totalB, activeB }) =>
      (needGb === null) === (sizeUrl === null) &&
      (needGb === null) === (totalB === null) &&
      (activeB === null || (totalB !== null && activeB <= totalB)),
  );

const backtestRow = z.strictObject({
  origin: day,
  target: day,
  low: z.number(),
  mid: z.number(),
  high: z.number(),
  actual: z.number(),
  actualModel: openRow,
  error: z.number(),
});
const backtestSchema = z
  .strictObject({
    horizon: z.literal(12),
    forecasts: z.number().int().positive(),
    meanError: z.number(),
    meanAbsError: z.number().nonnegative(),
    inRange: count,
    ranHigh: count,
    latest: backtestRow,
    rows: z.array(backtestRow),
  })
  .refine(
    ({ forecasts, rows, inRange, ranHigh }) =>
      forecasts === rows.length && inRange <= forecasts && ranHigh <= forecasts,
  );
const projectedScore = z.strictObject({
  score: z.number(),
  // Below the first hosted record: null. Above the last: months past it,
  // which are themselves null when there is no positive hosted pace.
  matches: z
    .union([
      hostedRow,
      z.strictObject({ monthsPast: z.number().nonnegative().nullable() }),
    ])
    .nullable(),
});
const windowMonths = z.literal([12, 24, 36]);
const inWindowOrder = (rows: { months: number }[]) =>
  rows.map((row) => row.months).join() === '12,24,36';
const projectionSchema = z.strictObject({
  builtFrom: day,
  paces: z
    .array(
      z.strictObject({
        months: windowMonths,
        pointsPerYear: z.number().nonnegative().nullable(),
      }),
    )
    .refine(inWindowOrder),
  slowestYearGain: z.number().nonnegative().nullable(),
  uses: z.strictObject({
    low: z.union([windowMonths, z.literal('year')]),
    mid: windowMonths,
    high: windowMonths,
  }),
  horizons: z
    .array(
      z.strictObject({
        months: windowMonths,
        date: day,
        low: projectedScore,
        mid: projectedScore,
        high: projectedScore,
      }),
    )
    .refine(inWindowOrder),
  records: z.array(sizedRow),
  hosted: z.array(hostedRow),
  backtest: backtestSchema.nullable(),
});

const outlookBenchmark = z.strictObject({
  id: text,
  name: text,
  url: z.httpUrl(),
  readAt: day,
});
const outlookJob = z
  .strictObject({
    benchmark: z.union([
      outlookBenchmark.extend({
        source: z.literal('lmarena'),
        unit: z.literal('Arena rating'),
        publishedAt: day,
      }),
      outlookBenchmark.extend({
        source: z.literal('epoch'),
        unit: z.literal('%'),
        publishedAt: z.null(),
      }),
    ]),
    job: z.strictObject({ id: jobId, label: text }).nullable(),
    best: sizedRow.nullable(),
    hosted: hostedRow.nullable(),
    hostedBest: hostedRow.nullable(),
    lagMonths: z.number().nonnegative().nullable(),
    reason: text.nullable(),
    hostedLeftOut: count.nullable(),
  })
  .refine(
    ({ benchmark, hostedLeftOut }) =>
      (benchmark.source === 'epoch') === (hostedLeftOut === null),
  );
const outlookMemory = z.literal([...memoryChoices]).nullable();
const outlookTier = z.strictObject({
  gb: outlookMemory,
  label: text,
  now: z.strictObject({
    best: sizedRow.nullable(),
    gap: z.number().nullable(),
    lagMonths: z.number().nonnegative().nullable(),
    matched: hostedRow.nullable(),
    reason: text.nullable(),
  }),
  byJob: z.array(outlookJob),
  more: z.array(
    z
      .strictObject({
        gb: outlookMemory,
        best: sizedRow.nullable(),
        gapNow: z.number().nonnegative().nullable(),
        monthsAhead: count,
        monthsCompared: count,
        largestGap: z.number().nonnegative().nullable(),
        comparisons: z.array(
          z.strictObject({
            date: day,
            base: z.number(),
            larger: z.number(),
            ahead: z.boolean(),
          }),
        ),
      })
      .refine(
        ({ monthsAhead, monthsCompared, comparisons }) =>
          monthsCompared === comparisons.length &&
          monthsAhead === comparisons.filter((row) => row.ahead).length,
      ),
  ),
  projection: projectionSchema.nullable(),
});
const outlookSource = z.strictObject({
  attribution: text,
  fetchedAt: day,
  checkedAt: day,
});
export const coreOutlookSchema = z
  .strictObject({
    asOf: day,
    index: outlookSource.extend({
      id: text,
      name: text,
      url: z.httpUrl(),
      unit: text,
    }),
    arena: outlookSource,
    hosted: z.strictObject({
      best: hostedRow,
      pointsPerYear: z.number().nonnegative(),
    }),
    openWithoutSize: count,
    openRows: count,
    tiers: z
      .array(outlookTier)
      .refine(
        (tiers) =>
          tiers.map((tier) => tier.gb).join() ===
          [...memoryChoices, null].join(),
        'expected the memory choices followed by any size',
      ),
  })
  .refine(({ openWithoutSize, openRows }) => openWithoutSize <= openRows);

export const coreSchema = z
  .strictObject({
    sources: z.strictObject({
      snapshot: day,
      lmarena: importedSource,
      epoch: importedSource,
      hn: z.strictObject({
        from: z.enum(['checkpoint', 'export']),
        publishedAt: z.string(),
        classifier: text,
        startAt: z.iso.datetime(),
        endAt: z.iso.datetime(),
        comments: count,
        labels: count,
      }),
    }),
    jobs: z.strictObject({
      version: z.number().int().min(1),
      status: z.enum(['draft', 'approved']),
      list: z.array(coreJobSchema).min(1),
      categories: z.record(z.string(), z.union([z.literal(''), jobId])),
      guide: z.array(guideLinkSchema),
    }),
    models: z.array(
      z.strictObject({
        id: text,
        name: text,
        provider: text,
        status: z.string(),
        input: z.number().nonnegative().nullable(),
        output: z.number().nonnegative().nullable(),
        priceUrl: z.string(),
        contextTokens: z.number().int().positive().nullable(),
      }),
    ),
    lines: z.array(z.strictObject({ name: text, models: z.array(text) })),
    benchmarks: z.array(coreBenchmarkSchema),
    measured: z.array(recordSchema),
    crowd: z.strictObject({
      stances: z.tuple([
        z.literal(stances[0]),
        z.literal(stances[1]),
        z.literal(stances[2]),
        z.literal(stances[3]),
      ]),
      counts: countsSchema,
      themes: themesSchema,
      comments: commentsSchema,
      // The comments of each setting and run other than the default again,
      // so counts can be filtered by them.
      cells: z.record(
        cell,
        z.strictObject({
          counts: countsSchema,
          themes: themesSchema,
          comments: commentsSchema,
        }),
      ),
      // Comments with no job that need reading until the next review, by the
      // old job their label gave; they are also under '' in `comments`.
      pending: z.record(jobId, z.array(z.number().int().positive())),
      // Comments a tag rule gave no job, whatever job their label gave, by
      // tag; they are also under '' in `comments`.
      noJob: z.record(jobId, z.array(z.number().int().positive())),
      // Per tag, the comments its rule matched by the targets they name and
      // month.
      tags: z.record(
        jobId,
        z.record(
          targetKey,
          z.record(month, z.array(z.number().int().positive())),
        ),
      ),
    }),
    preferences: z.array(
      z.strictObject({
        winner: targetKey,
        loser: targetKey,
        job: z.union([z.literal(''), jobId]),
        setting: z.enum(['', 'local', 'hosted']),
        run: z.enum(['', 'interactive', 'unattended', 'parallel']),
        date: day,
        id: z.string().regex(/^hn:[1-9][0-9]*$/),
      }),
    ),
    coverage: z.strictObject({
      sources: z.array(text),
      rows: z.array(
        z.strictObject({
          job: z.union([z.literal(''), jobId]),
          counts: sourceCounts,
        }),
      ),
      // Records whose old job was split or became a field, by that old job:
      // no job until the next review, counted apart from records with none.
      pending: z.array(z.strictObject({ old: jobId, counts: sourceCounts })),
      // Records a tag rule gave no job, by tag, counted apart from records
      // whose label gave none.
      tagged: z.array(z.strictObject({ tag: jobId, counts: sourceCounts })),
    }),
    usage: usageSchema.nullable(),
    namedBehindSignIn: z.boolean(),
    local: localSchema,
    outlook: coreOutlookSchema,
  })
  .superRefine((core, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: 'custom', message });
    const jobs = new Set(core.jobs.list.map((job) => job.id));
    const benchmarks = new Set(core.benchmarks.map((entry) => entry.id));
    const models = new Set(core.models.map((model) => model.id));
    if (jobs.size !== core.jobs.list.length) issue('a job id is repeated');
    for (const link of core.jobs.guide)
      if (link.job !== null && !jobs.has(link.job))
        issue(`guide task ${link.task}: unknown job`);
    for (const job of core.jobs.list) {
      if (job.parent !== undefined && !jobs.has(job.parent))
        issue(`job ${job.id}: unknown parent`);
      for (const id of job.benchmarks)
        if (!benchmarks.has(id)) issue(`job ${job.id}: unknown benchmark`);
      for (const ids of Object.values(job.bySurface ?? {}))
        for (const id of ids ?? [])
          if (!job.benchmarks.includes(id))
            issue(`job ${job.id}: a surface's benchmark is not the job's`);
    }
    for (const record of core.measured) {
      if (record.cls !== 'measured') issue(`${record.id}: not measured`);
      for (const [key] of record.keys)
        if (key.startsWith('model|') && !models.has(key.slice(6)))
          issue(`${record.id}: unknown model`);
      const benchmark = record.x?.b;
      if (typeof benchmark === 'string' && !benchmarks.has(benchmark))
        issue(`${record.id}: unknown benchmark`);
    }
    // The pages offer these memory choices and label each with its tier.
    if (core.local.tiers.map((tier) => tier.gb).join() !== memoryChoices.join())
      issue(`local tiers: not the memory choices ${memoryChoices.join(', ')}`);
    const local = new Set<string>();
    for (const entry of core.local.models) {
      if (!models.has(entry.modelId))
        issue(`local ${entry.modelId}: unknown model`);
      if (local.has(entry.modelId)) issue(`local ${entry.modelId}: repeated`);
      local.add(entry.modelId);
      const { activeB, totalB } = entry.parameters;
      if (activeB !== null && activeB > totalB)
        issue(`local ${entry.modelId}: more active than total parameters`);
    }
  });

export type Core = z.infer<typeof coreSchema>;
export type CoreJob = z.infer<typeof coreJobSchema>;
export type CoreBenchmark = z.infer<typeof coreBenchmarkSchema>;
export type CoreModel = Core['models'][number];
export type CoreUsage = NonNullable<Core['usage']>;
export type Preference = Core['preferences'][number];
export type CoreLocal = Core['local'];
export type CoreOutlook = Core['outlook'];
export type OutlookRow = z.infer<typeof outlookRow> & { open: boolean };
export type LocalModel = CoreLocal['models'][number];
