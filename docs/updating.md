# Updating the data

Procedures for bringing each data source up to date and for publishing the site. They are written to be followed exactly, by a person, an agent or a script. The rules in [AGENTS.md](../AGENTS.md) apply to every step.

Nothing updates on its own. Each source is updated separately, and the published site changes only when it is built and uploaded.

| Source                                                                 | Procedure                                                                                     | Cost                                                  | Changes files in Git |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------- | -------------------- |
| Hacker News comments                                                   | [Hacker News comments](#hacker-news-comments)                                                 | Paid: about 5 US cents per 1,000 new comments         | No                   |
| arXiv metadata (a feed for reports reviewed by hand; nothing is shown) | [arXiv metadata](#arxiv-metadata)                                                             | Free                                                  | No                   |
| Benchmarks, prices, reports, the app guide                             | [Benchmarks, prices, reports and the app guide](#benchmarks-prices-reports-and-the-app-guide) | Free, but someone has to read the sources             | Yes                  |
| The model list                                                         | [When the model list changes](#when-the-model-list-changes)                                   | Free, then a paid Hacker News review of the new names | Yes                  |
| The job list                                                           | [When the job list changes](#when-the-job-list-changes)                                       | Free                                                  | Yes                  |
| LMArena ratings and Epoch runs                                         | [LMArena and Epoch runs](#lmarena-and-epoch-runs)                                             | Free                                                  | Yes                  |
| Open-weight model sizes for the local outlook                          | [Local models](#local-models)                                                                 | Free, but someone has to read the cards               | Yes                  |
| OpenRouter usage                                                       | [OpenRouter usage](#openrouter-usage)                                                         | Free with the configured OpenRouter key               | Yes                  |
| People: practitioners' use records and method advice                   | [People](#people)                                                                             | Paid: about 10 US cents per 1,000 passages            | No                   |
| Practitioner findings                                                  | [Practitioner findings](#practitioner-findings)                                               | Free for existing reviewed findings                   | Yes                  |
| Article catalog (person pages)                                         | [Article catalog](#article-catalog)                                                           | Free for existing verified articles                   | No                   |
| Published site                                                         | [Publish](#publish)                                                                           | Free                                                  | No                   |

The Hacker News, arXiv and people data live in the ignored `.local/` directory, and the published site carries its own publication time. An update of any of them therefore leaves nothing to commit. Do not edit the documentation to restate their counts: the app's Data page and the `status` commands below are the record.

## How to use these procedures

- Run every command from the repository root.
- A command block is one command. Some tools start a new shell for each command, so a block that sets a variable also uses it.
- Compare what you see with the expected result written under each step. If it differs and the step does not say what to do, stop and report the command and its output. Do not edit or delete state files to get past a step.
- The procedures need the working setup on the owner's Mac, in the main checkout: `node_modules/`, `.local/hn/venv/`, `.local/hn/threads/`, `.local/arxiv/`, `.local/people/`, `.local/restricted/`, `.local/expert-articles/` and, for publishing, `wrangler.jsonc`. A worktree has none of `.local/`; its records build reads the main checkout's with `-- --hn-root <main checkout>`. If one is missing, stop and report it. Do not run `npm run hn:setup` to recreate `.local/hn/venv/`: it also downloads a 16 GB model.

## Before any update

```sh
git status --short
```

```sh
pgrep -f '[h]n_pipeline|[a]rxiv_pipeline|[p]eople_pipeline'
```

Both must print nothing. Output from the first means someone has uncommitted work: leave those files alone and never stage them with yours. Output from the second is the process ID of a pipeline that is still running: wait for it to end. Each state directory takes one command at a time, and a second one stops with `already-running`.

## Hacker News comments

This reviews the comments posted since the last update and adds them to the served analysis. Reviews already made are kept. It needs the owner's Anthropic sign-in (see step 4) and is paid: the update of 19 November 2026 reviewed 2,680 new comments, two days' worth, for about 12 US cents in about 50 minutes.

### 1. Check that the run is finished

```sh
.local/hn/venv/bin/python -B scripts/hn_pipeline.py status --state-dir .local/hn/threads | python3 -c "import json,sys; s=json.load(sys.stdin); t=s['totals']; print(s['state'], s['reason'], s['endAt']); print({k: t[k] for k in ('commentsQueued','storiesPending','partitionsComplete','partitionsTotal','candidates','classified','classificationFailures','commentsAboutTargets')})"
```

Expected, with other numbers:

```text
blocked classification-unresolved 2026-11-19T10:40:14Z
{'commentsQueued': 0, 'storiesPending': 0, 'partitionsComplete': 122, 'partitionsTotal': 122, 'candidates': 190025, 'classified': 189714, 'classificationFailures': 311, 'commentsAboutTargets': 88309}
```

The run is finished when `commentsQueued` and `storiesPending` are 0 and `partitionsComplete` equals `partitionsTotal`. The first line is then `blocked classification-unresolved` or `complete None`. `blocked` with `classification-unresolved` is the normal finished state: a few hundred comments never get a valid review, and that does not stop the app or the export from using the run.

Keep these numbers for step 5. `candidates` is the comments collected, `classified` those with a valid review, `classificationFailures` those without one and `commentsAboutTargets` those listed in the app.

If the run is not finished, an earlier update was interrupted. Skip steps 2 and 3 and go to step 4, which resumes it.

### 2. Copy the checkpoint

```sh
BACKUP=.local/hn/threads-backup-$(date +%Y%m%d-%H%M%S) && mkdir "$BACKUP" && sqlite3 .local/hn/threads/checkpoint.sqlite3 ".backup '$BACKUP/checkpoint.sqlite3'" && cp .local/hn/threads/status.json .local/hn/threads/results.json "$BACKUP/" && ls -l "$BACKUP"
```

Expected: three files, with `checkpoint.sqlite3` at about 90 MB. Note the directory name. Do not delete older copies; the owner removes them.

### 3. Extend the run to the present

```sh
.local/hn/venv/bin/python -B scripts/hn_pipeline.py extend --state-dir .local/hn/threads
```

Expected: exit code 0 and one line of JSON that starts `{"state": "paused", "reason": null` and shows `storiesPending` above 0 and `partitionsTotal` above `partitionsComplete`. The command reads one number from the HN API and calls no model.

| Output                              | Meaning                                                                                                                       | What to do                                                             |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `checkpoint-configuration-mismatch` | The model list has changed since the run was reviewed, or no item has been posted since the last update. Nothing was changed. | Stop. See [When the model list changes](#when-the-model-list-changes). |
| `firebase-maxitem`                  | The HN API could not be read. Nothing was changed.                                                                            | Try again later.                                                       |
| `already-running`                   | Another command is using the directory.                                                                                       | Wait for it to end.                                                    |
| `no-checkpoint`                     | `.local/hn/threads/` holds no run.                                                                                            | Stop and report.                                                       |

From this step until step 4 finishes, the run is unfinished. The local app shows the older analysis kept in `.local/hn/`, and `npm run build:pages` stops with "Could not export the current Hacker News checkpoint." Do not publish in between.

### 4. Review the new comments

```sh
.local/hn/venv/bin/python -B scripts/hn_pipeline.py run --state-dir .local/hn/threads --backend anthropic >> .local/hn/update.log 2>&1; echo "exit $?"
```

This is the paid step. It sends the scrubbed text of the new comments to the Anthropic API, as described in the [pipeline instructions](hn-pipeline.md#review-through-the-anthropic-api). The one timed update took about 50 minutes for two days of comments; a longer gap takes longer. If your tool limits how long a command may run, start it in the background and read the log:

```sh
tail -n 2 .local/hn/update.log
```

Do not start a second copy. Stopping it is safe; batches already sent stay charged and are read by the next run.

| Exit code | Last lines of the log                                                                | Meaning                                                                         | What to do                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 0         | `"state": "complete"`                                                                | Every comment has a valid review.                                               | Go to step 5.                                                                                                                              |
| 1         | `"state": "blocked", "reason": "classification-unresolved"`                          | Finished. A few comments have no valid review. This is the usual end.           | Go to step 5.                                                                                                                              |
| 1         | `anthropic-api-credential-missing` or `anthropic-api-credential-failed`              | There is no usable sign-in. Nothing was sent.                                   | Ask the owner to run `ant auth login` in a terminal, which opens a browser. Then repeat step 4. Never ask for a key or token in a message. |
| 1         | `anthropic-api-unreachable`                                                          | The API could not be reached.                                                   | Repeat step 4 later.                                                                                                                       |
| 1         | `anthropic-api-status-400`                                                           | The API refused the request, which is not charged.                              | See [When the API refuses a review](#when-the-api-refuses-a-review).                                                                       |
| 1         | `clickhouse-read`, `firebase-item-request`, `firebase-item-range` or `request-limit` | A request to an HN source failed.                                               | Repeat step 4; it resumes from the checkpoint. After three failures in a row, stop and report.                                             |
| 1         | `checkpoint-configuration-mismatch`                                                  | The command differs from the one above, or the model list changed after step 3. | Check the command. If it is exact, stop and report; the owner may restore the copy from step 2.                                            |
| 1         | `already-running`                                                                    | Another copy is running.                                                        | Wait for it to end.                                                                                                                        |
| Other     | `"state": "paused"`                                                                  | The command was interrupted.                                                    | Repeat step 4.                                                                                                                             |

Repeating step 4 on a finished run is safe. It sends only the comments that have no valid review once more, for under one US cent, and most fail again.

### When the API refuses a review

The log keeps only the status code. One cause of `anthropic-api-status-400` is a usage limit on the API workspace: the API's message is then "You have reached your specified API usage limits" with the date access returns. What was not sent stays queued; batches sent before the refusal stay charged and are read by the next run. Tell the owner: only they can raise the limit, in the Anthropic Console, or wait for the date. Then repeat step 4. The [people review](#4-review-the-new-passages) stops the same way and its queue is kept too.

While the review cannot run, a run extended in step 3 stays unfinished, and the [retarget procedure](#when-the-model-list-changes), which starts from a finished run, waits for it. `npm run records:build` stops with `Could not read the Hacker News checkpoint: invalid-published-checkpoint`; `npm run records:build -- --hn-source export` builds from the last published export in `dist/` instead. `npm run build` empties `dist/`; after one, download `hn-snapshot.json` and the `hn-comments-N.json` parts it counts in `commentParts` from the published site into `dist/` before building the records this way.

### 5. Check the result

Run the command from step 1 again. Expected:

- The run is finished, as defined in step 1.
- The time on the first line is the time step 3 ran, in UTC.
- `candidates`, `classified` and `commentsAboutTargets` are at least what they were before.
- `classificationFailures` has grown by no more than 2% of the growth in `candidates`. On 19 November 2026, 6 of 2,680 new comments failed. If it grew by more, stop and report before anyone publishes.

Then rebuild the records, which Shortlist, Profiles, Brief, Model, Benchmarks, Search and the Data page count from:

```sh
npm run records:build
```

Expected: the coverage table, whose Hacker News column grows, and `Hacker News from the checkpoint: N comments.` with `N` equal to `commentsAboutTargets`. `… is not in the snapshot` means the model list changed: see [When the model list changes](#when-the-model-list-changes).

There is nothing to commit. The local app (`npm run dev`, then http://127.0.0.1:5186/#/data) shows the new range and counts. The published site does not change until someone follows [Publish](#publish).

The review also writes the [local HN failure report](#local-failure-reports), including when the run finishes with `classification-unresolved`.

### Restoring the copy

Restore only when the owner says so, with no pipeline command running. Batches sent after the copy was made are unknown to it, so their reviews are lost although they were charged.

```sh
BACKUP=.local/hn/threads-backup-YYYYMMDD-HHMMSS && sqlite3 .local/hn/threads/checkpoint.sqlite3 ".restore '$BACKUP/checkpoint.sqlite3'" && cp "$BACKUP/status.json" "$BACKUP/results.json" .local/hn/threads/
```

Replace `YYYYMMDD-HHMMSS` with the name noted in step 2, then run step 1 to confirm the earlier numbers are back.

### When the comment review changes

The Hacker News review's instructions are `SYSTEM` and the lists in `scripts/hn_local/classify.py`, which include each job's id and definition. A job's id in `research/jobs.json` is part of them: a test fails until the two agree. After a change, give the reviewer a new classifier ID in `BACKENDS` in `scripts/hn_pipeline.py`, and review every stored comment again; nothing is collected. It is paid: on 24 November 2026 the measured cost was about 4.3 US cents per 1,000 comments, so a run of about 195,000 comments costs about US$8.30. Ask the owner first.

1. Run step 1 of [Hacker News comments](#hacker-news-comments): the run must be finished. Then copy the checkpoint as in step 2 and note the folder.

2. Pilot the new instructions without touching the checkpoint. Draw about 2,000 comment IDs from it into a JSON list, label about 100 of them yourself into a JSON object of ID to `job`, `setting` and `run`, and keep both outside the repository. Then:

   ```sh
   .local/hn/venv/bin/python -B scripts/evaluate_hn_classifier.py --backend anthropic --ids <id list> --reference <labels> --output <file outside the repository>
   ```

   It reads the comments as `run` would, sends them in one batch, retries invalid replies once and writes each comment's job, setting, run and stances, with no comment text. Expected: a JSON summary with `reviewed`, `invalidFirstReplies`, `failed`, `reference` and `tokens`. Stop and report if more than 5% of first replies are invalid, or if the reference agrees with the new jobs less often than with the stored labels mapped through the crosswalk. Work out the cost per 1,000 comments from `tokens` at batch rates.

3. Run the stance check without `--ids` (about 45 requests, under one US cent), and write its holdout counts and the pilot's job agreement into `research/hn-classifier-check.json` with the new classifier ID. The export and the records build refuse a run whose classifier differs from that file's.

4. Queue every comment for the new reviewer:

   ```sh
   .local/hn/venv/bin/python -B scripts/hn_pipeline.py rereview --state-dir .local/hn/threads --backend anthropic
   ```

   Expected: exit code 0 and one line of JSON with `"state": "paused"`, `classified` 0 and `commentsQueued` equal to `candidates` in step 1. Each comment keeps its earlier labels until its new review is stored.

   | Output                              | Meaning                                                 | What to do                                                                   |
   | ----------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------- |
   | `run-unfinished`                    | Comments, stories or batches are still waiting.         | Finish the run with step 4 of [Hacker News comments](#hacker-news-comments). |
   | `classifier-unchanged`              | The run already has this classifier.                    | Give the reviewer a new ID, or nothing needs doing.                          |
   | `checkpoint-configuration-mismatch` | The model list changed since the scan. Nothing changed. | Retarget first: [When the model list changes](#when-the-model-list-changes). |
   | `already-running`                   | Another command is using the directory.                 | Wait for it to end.                                                          |

5. Read the queue without reviewing:

   ```sh
   .local/hn/venv/bin/python -B scripts/hn_pipeline.py run --state-dir .local/hn/threads --backend anthropic --collect-only >> .local/hn/update.log 2>&1; echo "exit $?"
   ```

   Expected: exit code 0 and a last log line with `"reason": "collect-only"`. Multiply `commentsQueued` by the pilot's cost per 1,000 and report it to the owner with the pilot's results.

6. With the owner's go-ahead, follow steps 4 and 5 of [Hacker News comments](#hacker-news-comments). The review sends about 40 batches of 5,000. Until it finishes, the local app shows the older analysis and `npm run records:build` stops with "Could not read the Hacker News checkpoint". `commentsAboutTargets` can fall: a comment whose new review finds no opinion is no longer listed.

## arXiv metadata

This reads the days of arXiv metadata published since the last harvest. The index is a feed for reports reviewed by hand: its failure shortlist points to studies worth reading, and one that controls its comparison is added to `research/reports.json` through [Benchmarks, prices, reports and the app guide](#benchmarks-prices-reports-and-the-app-guide). The app shows nothing from it and publishing exports nothing from it. It is free, needs no model and no sign-in, and is paced at one request every three seconds. The first harvest of 186 days took on the order of an hour, so a week of new days should take a few minutes; a short update has not been timed.

### 1. Check the state

```sh
python3 -B scripts/arxiv_pipeline.py status | python3 -c "import json,sys; s=json.load(sys.stdin); print(s['state'], s['reason'], s['lastDay']); print(s['totals'])"
```

Expected, with other numbers:

```text
complete None 2026-11-17
{'recordsScanned': 314096, 'recordsEligible': 206286, 'unavailable': 0, 'invalid': 71, 'recordsStored': 206286, 'papers': 11031, 'assessed': 1382, 'assessmentFailures': 1, 'results': 413, 'resultFailures': 1, 'daysComplete': 185, 'daysTotal': 186}
```

### 2. Harvest

```sh
npm run arxiv:run
```

Expected: JSON progress lines, then exit code 0. If the model list changed since the last harvest, the command first matches every stored paper again, without reading arXiv.

Never run two harvests at once, even in separate directories: arXiv allows one request every three seconds across all of them. If the command stops with a code that starts with `arxiv-oai-`, run it again later; it retries the unfinished days. The codes are listed in the [arXiv pipeline instructions](arxiv-pipeline.md#coverage). `already-running` means another command holds the directory.

### 3. Check the result

Run the command from step 1 again. Expected: `complete None` and today's or yesterday's date in UTC. `daysComplete` is one less than `daysTotal`, because the current UTC day stays open and is read again next time. `papers` is at least what it was. `assessed` and `results` can fall a little: a paper whose new version changes its title or abstract loses its label and result until labelling runs again. On 20 November 2026, 445 new papers took `papers` to 11,476 and 9 labels were dropped this way.

New papers have no label. Labelling runs a local model for about 3.5 seconds a paper and is done only when the owner asks; see [Labelling](arxiv-pipeline.md#labelling). There is nothing to commit.

The harvest also writes the [local paper failure report](#local-failure-reports). Newly matched papers are eligible as soon as their abstracts arrive.

## Local failure reports

Open `failure-review.json` in the state directory used for the update. With the commands above, the files are `.local/hn/threads/failure-review.json` and `.local/arxiv/failure-review.json`. Both jobs run locally as part of the scrape and use data already collected. They make no additional model or network requests.

Each report lists up to 50 of the most recent matching sources, the total candidate count, source links and suggested local checks. Zero matches is a valid result. The selection rules cover specific symptoms and can miss unfamiliar wording. Use the HN link to read the comment in its thread. For a paper, open the source to check which model, task, comparison and measurement support the observation. A model mentioned in a paper may have served as a judge or a baseline.

To test a finding, choose a representative task, fix the starting state and acceptance check, then compare runs at the relevant model and effort settings. Record the pass or failure, parent rework, elapsed time and total usage through acceptance, including retries. The reports stay local and do not change the model rankings.

## Benchmarks, prices, reports and the app guide

No command fetches this data. Someone reads each source again and edits the reviewed files, and the build script only normalises what the files say. Do it when the owner asks, or when a source is known to have changed.

| File                                | Holds                                                           | Reaches the app through                                     |
| ----------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------- |
| `research/pricing.json`             | Priced models and their API rates                               | `npm run data:build`                                        |
| `research/benchmarks.json`          | Three benchmarks and their results                              | `npm run data:build`                                        |
| `research/creative-benchmarks.json` | One benchmark and its results                                   | `npm run data:build`                                        |
| `research/reports.json`             | Published reports                                               | `npm run data:build`                                        |
| `.local/restricted/research.json`   | Benchmarks whose terms do not allow republishing. Never in Git. | `npm run data:build`, into `.local/restricted/payload.json` |
| `research/app-model-choices.json`   | The app guide                                                   | Imported directly by `src/lib/guide.ts`                     |

1. Open each URL in the `sources` list of the file you are refreshing and compare it with the file. Edit the JSON to match the source. Keep each value's unit, uncertainty, cost basis and exact configuration. Leave out what the source does not state; never estimate a value or copy one from a similar model. Keep a dated model version as its own model.
2. Set `checkedAt` at the top of each file you compared to today's date, also when nothing in it changed.
3. Build and read the summary line:

   ```sh
   npm run data:build
   ```

   Expected, with other numbers: `Saved 98 model identities, 4 benchmarks, 153 results, 15 reports, 28 sources; …`. It writes `src/lib/snapshot.json` and `.local/restricted/payload.json`. Check the new model names for duplicates of existing ones under another spelling; add each such spelling to the `aliases` table in `scripts/build-snapshot.py` and build again. If the number of model identities changed, or you renamed a model, follow [When the model list changes](#when-the-model-list-changes) after the remaining steps.

   Give every new model a status, which the filter bar's "Current models only" reads. A priced model has `status` in `research/pricing.json`; any other model gets an entry in `research/model-status.json` with a one-sentence reason. A model is `previous` when a newer model of its line is in the data or its provider names a replacement, and the model it replaces becomes `previous` too; `preview` when its name says so and nothing has replaced it; `current` when it is the newest of its line. Leave a model out when the data does not settle it. The build stops if an entry names an unknown model or a priced one.

   To give comments about a new model their short spellings, such as "6.2 Sol" for GPT-6.2 Sol, add them to `SHORT_NAMES` in `scripts/hn_local/classify.py`, and add a family such as "Gemini Neon" to `FAMILIES`. Avoid spellings that are ordinary words.

4. Run the tests:

   ```sh
   npm test
   ```

   `tests/data.test.ts` states the number of results and of priced models. When a count changed because the source changed, update the number there.

5. Update the text that quotes the old check date and counts. Find it with:

   ```sh
   grep -rn "16 November 2026" README.md docs src/lib/attribution.ts research/*.md
   ```

   Replace the date in the command with the previous `checkedAt`. Change a line only where the fact it states was checked again. The counts are in the first paragraphs of `README.md` under "Data in the app" and in [data provenance](data.md).

6. Rebuild the records, which read `src/lib/snapshot.json`:

   ```sh
   npm run records:build
   ```

   Expected: the coverage table and the lines described under [People](#5-check-the-result-1) and [LMArena and Epoch runs](#5-build-and-check). A result or a reviewed record that names a model no longer in the snapshot stops it with `… is not in the snapshot`: follow [When the model list changes](#when-the-model-list-changes).

7. Run the remaining checks, look at the brief of an affected job, one benchmark page and one model page in `npm run dev`, then commit the files you changed by name:

   ```sh
   npm run build && npm run format && npm run format:check
   ```

The names of the benchmarks in `.local/restricted/` must not appear in a tracked file, a commit message or a log.

### When the model list changes

The model list is the `models` array in `src/lib/snapshot.json`. It changes when a model is added to or removed from `research/pricing.json`, when a benchmark or report row names a model that was not in the list, when a model's `id`, `name`, `apiId` or `version` changes, and when the name tables or `MATCHER_VERSION` in `scripts/hn_local/classify.py` change. Raise `MATCHER_VERSION` whenever the matching rules change without a change to the names.

- **arXiv:** the next `npm run arxiv:run` matches every stored paper again, without reading arXiv, in a few minutes. A paper whose matched models change loses its label until labelling runs again: on 21 November 2026, 22 new models left 18 labelled papers unlabelled. Nothing else is needed.
- **Hacker News:** the reviewed run keeps being served, but `extend` refuses it with `checkpoint-configuration-mismatch` until it is retargeted, because it was scanned for the old names. Retargeting keeps every review, scans the six months again for the new names (free) and reviews only the comments that are new or that name a new model (paid). It does not work if a model `id` that some comment was reviewed for was removed: keep such models in the list.
- **LMArena and Epoch runs:** an imported result or alias that names a model no longer in the list stops `npm run records:build` and the importers. A new model has no imported results until its exact source name is added as an alias. In both cases, run [LMArena and Epoch runs](#lmarena-and-epoch-runs) again after the change.
- **OpenRouter usage:** rerun steps 2 to 5 of [OpenRouter usage](#openrouter-usage) on the last download after a model-list change. For a full data update, fetch the new window in step 1.
- **People:** a stored use record that names a model no longer in the list stops `npm run records:build` with `… is not in the snapshot`: keep such models in the list. A new model is matched only in passages reviewed after the change; the stored records keep the models they were reviewed with.
- **Search and the records:** run `npm run records:build` after the change; `core.json`, the search index and the named records follow the new list.

To retarget the Hacker News run, first make sure it is finished (step 1 of [Hacker News comments](#hacker-news-comments)) and copy the checkpoint (step 2). Then:

1. Retarget it:

   ```sh
   .local/hn/venv/bin/python -B scripts/hn_pipeline.py retarget --state-dir .local/hn/threads --backend anthropic
   ```

   Expected: exit code 0 and one line of JSON with `"state": "paused"` and `partitionsComplete` 0. The command finds the model list the run was scanned with in Git: it reads `src/lib/snapshot.json` and `scripts/hn_local/classify.py` at each of the last 50 commits that changed them, and uses the newest that matches the run. So commit each model-list change before the next one, or retarget in between.

   | Output                              | Meaning                                                                        | What to do                                                     |
   | ----------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------- |
   | `targets-unchanged`                 | The model list is the one the run was scanned with.                            | Nothing to do: use `extend`.                                   |
   | `previous-targets-not-found`        | No recent commit holds the list the run was scanned with. Nothing was changed. | Stop and report.                                               |
   | `removed-target-has-reviews`        | The new list removes a model or family that some review refers to.             | Put the model back in the research files, rebuild, and repeat. |
   | `checkpoint-configuration-mismatch` | The backend differs from the run's, or batches are still out. Nothing changed. | Check the command; finish step 4 of the HN procedure first.    |
   | `already-running`                   | Another command is using the directory.                                        | Wait for it to end.                                            |

   Retargeting again before the scan in step 2 has finished is safe: the targets of both changes are kept.

2. Scan again without the model. This is free and took about 50 minutes on 21 November 2026, because it reads all six months of items again; start it in the background as in step 4 of the Hacker News procedure:

   ```sh
   .local/hn/venv/bin/python -B scripts/hn_pipeline.py run --state-dir .local/hn/threads --backend anthropic --collect-only >> .local/hn/update.log 2>&1; echo "exit $?"
   ```

   Expected: exit code 0 and a last log line with `"state": "paused", "reason": "collect-only"` and `partitionsComplete` equal to `partitionsTotal`. Read `commentsQueued` there: at about 5 US cents per 1,000 comments, that is the cost of the next step. Report it to the owner and wait for their go-ahead if it is above US$1.

3. Review: run step 4 of [Hacker News comments](#hacker-news-comments), then step 5. `candidates` and `classified` grow; `commentsAboutTargets` can grow or fall a little, because some comments are reviewed again.

Until step 3 finishes, the local app shows the older analysis kept in `.local/hn/` and `npm run build:pages` stops with "Could not export the current Hacker News checkpoint." Do not publish in between.

A review of every comment again is needed only after a change to the review itself, such as its instructions or classifier: see [When the comment review changes](#when-the-comment-review-changes). Start one only when the owner asks.

### When the job list changes

The job list is `research/jobs.json` ([data](data.md#shared-records-and-the-job-list)). A change needs no download and no paid call; it changes what Brief orders and how records are counted.

1. Edit the file. Give each job its id, label, parent, benchmarks in priority order and guide task. Map every source label in `crosswalk` with its job and `fit` (`direct`, `loose` with a `note`, or `none`). For every job id that leaves the list, add it to `replaces` with its earlier `label` and either its new `job`, or `job: null` with the jobs it was split into (`into`) or the field it becomes (`setting` or `run`): stored reviews keep the ids they were reviewed with. Update the `guide` table so each App guide task links to the job whose `guideTask` names it, or to none with a note. Raise `version` and set `status`.
2. Build:

   ```sh
   npm run records:build
   ```

   Expected: the coverage table, with a row per job, then "Needs reading until the next review" with a row per earlier job it comes from, then a "No job: <tag>" row per tag rule with `noJob` (the drawing test), then "No job". In a worktree, add `-- --hn-root <main checkout>`.

   | Output                                            | Meaning                                                            | What to do                                                                  |
   | ------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------- |
   | `… is neither a job nor replaced`                 | A stored job id or crosswalk entry names a job that is not listed. | Add it to `replaces`, or map the crosswalk entry to a current job.          |
   | `… has fit none but gives a job` (or the reverse) | A crosswalk entry's fit does not agree with the job it gives.      | Correct the fit or the job.                                                 |
   | `… is a general index, which orders no job`       | A job lists the Epoch Capabilities Index.                          | Remove it from the job's benchmarks.                                        |
   | `guide: …`                                        | The guide table and the jobs' guide tasks disagree.                | Make each guide task link to the job that names it, or to none with a note. |

3. Compare the coverage with the last build's: a job that falls to zero, or records that move to "Needs reading" or "No job: Drawing test", should be explained by the change. A change to a tag rule's pattern moves records in and out of its row: read a sample of those it adds under a job other than Make or edit images before committing. Restricted benchmarks take their job from their category in `.local/restricted/research.json` through `benchmark-category`; tell the owner if a category no longer gives a job, without naming the benchmark.
4. Run the checks in `AGENTS.md`, look at Brief for every job and at the Data page's job coverage, and commit `research/jobs.json` with any test or fixture that names a job id.

The people review labels with the approved list since 24 November 2026, so no people record needs reading. A job's id or label is part of the people review's instructions: changing one makes `status` report `instructionsUnchanged: false`, and the people review needs [a new review of every passage](#when-the-review-instructions-change) (about US$2; ask the owner). The Hacker News review labels with the approved list since 24 November 2026 as well, so no Hacker News record needs reading. Its jobs are part of its instructions: changing a job's id needs [a new review of every comment](#when-the-comment-review-changes) (about US$8; ask the owner).

On 24 November 2026 one restricted benchmark's category in `.local/restricted/research.json` was `reasoning`, which gives no job under the approved list, so it orders no brief until the owner changes that category. The build does not stop for it.

## LMArena and Epoch runs

This imports the latest Arena leaderboard dataset from Hugging Face and the results of Epoch AI's own benchmark runs. Both are free, need no key and no sign-in, and change only tracked files: `research/lmarena.json`, `research/epoch-runs.json`, the local outlook's `research/lmarena-history.json` and `research/epoch-index.json` and, when you add names, `research/aliases/lmarena.json`, `research/aliases/epoch.json` and `research/aliases/local-outlook.json`. Neither importer adds a model or changes `src/lib/snapshot.json`: a name that has no alias is listed and left out. What each file holds is in [data provenance](data.md#lmarena-and-epoch-runs) and [the local outlook](data.md#local-outlook).

### 1. Import

```sh
python3 -B scripts/import_lmarena.py
```

```sh
python3 -B scripts/import_epoch.py
```

Expected for each: `Downloading into` and a new folder under `.local/imports/`, a table with the rows read and the results kept per leaderboard or file, `Wrote … N results.`, then the names that matched no alias, one per line. Then the LMArena import prints `Wrote …/research/lmarena-history.json: N rows of 8 leaderboards, every model, for the local outlook.`, and the Epoch import a second table (the index, the three run files read by model group and `model_metadata.csv`) and `Wrote …/research/epoch-index.json: N index rows (N undated left out), N run groups, N release dates.`, followed by any model versions `listed twice with different values`, which are left out. On 14 December 2026 these were 2,114 Arena rows, 269 index rows, 575 run groups and 594 release dates, with one version left out. The LMArena import makes about 50 requests to the Hugging Face datasets server, half a second apart; the Epoch import downloads one ZIP of about 2 MB. On 23 November 2026 the LMArena import kept 391 results from 16 leaderboards and the Epoch import 193 from 8 files. Leave the download folders in place; the owner removes old ones.

| Output                                                                                                                   | Meaning                                                                        | What to do                                                                          |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `HTTP 429`, `HTTP 5xx` or a connection error                                                                             | The source could not be read after four tries. Nothing was written.            | Run it again later.                                                                 |
| `the row count changed while paging`                                                                                     | The dataset was republished during the import. Nothing was written.            | Run it again. If it repeats, stop and report.                                       |
| `the dataset licence is now …`, `the README no longer gives the CC BY 4.0 licence` or `the README citation has changed`  | The source's terms or citation changed. Nothing was written.                   | Stop and report.                                                                    |
| `columns missing`, `is not a number`, `rows from N publish dates`, `no rows` or any other message naming a row or a file | The source's format changed. Nothing was written.                              | Stop and report.                                                                    |
| `… names <id>, which is not in the snapshot`                                                                             | An alias points to a model that has left the model list. Nothing was written.  | Remove that alias, or put the model back through the benchmark refresh, and repeat. |
| `… has an alias but is listed N times`                                                                                   | The leaderboard lists one name twice, so the alias cannot say which row it is. | Stop and report.                                                                    |

### 2. Add aliases for exact matches

Read the unmatched names. Add a name to the `aliases` table of `research/aliases/lmarena.json` or `research/aliases/epoch.json` only when it names exactly a model in `src/lib/snapshot.json`, read with the table's `rule`. The importer itself takes out the effort setting and harness of an LMArena name (`GPT-6.2 Sol (Max)` is looked up as `GPT-6.2 Sol`) and the reasoning setting of an Epoch version (`gpt-6.2-astra_high` as `gpt-6.2-astra`). Never take out anything else: a date, a version, a size, a quantisation, a provider suffix or a resolution marks a different release, which stays out. A model that is not in the model list stays out too. Adding one goes through [Benchmarks, prices, reports and the app guide](#benchmarks-prices-reports-and-the-app-guide) and then [When the model list changes](#when-the-model-list-changes).

For the local outlook, read the Arena names that appear in `research/lmarena-history.json` but not in `research/aliases/local-outlook.json`. Add a pair from an Arena name to the Epoch name whose release date it takes (an index row in `models` or a model group in `releases` of `research/epoch-index.json`) only when both name the same release, read with the table's `rule`: settings in brackets (effort, thinking, search, grounding, a harness) are the same release; a date, a snapshot code such as `(0125)`, a preview against a general release, another size, a quantisation or a variant is not. Where Epoch lists the release under a dated name (`GPT-4o (Aug 2024)` for `GPT-4o (2024-08-06)`), pair it with that name. A name with no pair is left out of the outlook and counted. This table needs no new import: `npm run records:build` reads it.

After changing `research/aliases/lmarena.json` or `research/aliases/epoch.json`, run the importer again on the same download, without fetching:

```sh
python3 -B scripts/import_lmarena.py --from .local/imports/lmarena/<folder from step 1>
```

```sh
python3 -B scripts/import_epoch.py --from .local/imports/epoch/<folder from step 1>
```

Expected: the same table, with more results kept and the added names gone from the unmatched list.

### 3. Review the import

```sh
git diff --stat research/lmarena.json research/epoch-runs.json research/lmarena-history.json research/epoch-index.json
```

Read the diff. Each leaderboard's `publishedAt` and `rows`, and each file's `rows`, say what the source published; a result that appears or disappears should follow from a new publication date, a new run or an alias you changed. Open three or more changed results at their source (each leaderboard's `url` opens the dataset viewer; each Epoch result has its `log` link or the file's `url`) and compare the score, interval, count, rank and date. For `research/epoch-index.json`, compare three or more new index rows (score, interval, release date, accessibility) with the index page at its `index.url`. Then set `checkedAt` at the top of each file you reviewed to today's date. The importer leaves it empty, and `npm run records:build` stops on an empty one.

### 4. Update the attribution lines

Each file's `source.attribution` must appear word for word as the `credit` of its entry in `src/lib/attribution.ts`: LMArena's names the publication dates of the leaderboards read, Epoch's the date of the download. Copy the new line into `src/lib/attribution.ts` when it changed. `npm test` fails until they agree.

### 5. Build and check

```sh
npm run records:build
```

Expected: the coverage table, which has an Arena column, then `LMArena: N records, fetched <date>, checked <date>.` and `Epoch runs: N records, …` with the counts from step 1 or 2, and `Local outlook (no records): N models of the list with a memory figure, 7 memory choices, as of <date of the Epoch download>, checked <date>.` In a worktree, add `-- --hn-root <main checkout>` (see [data provenance](data.md#shared-records-and-the-job-list)).

To read the outlook's figures without a build, run `python3 -B scripts/local_outlook.py`. Expected: the as-of date, the hosted best and its pace, how many open-weight index rows have no memory figure, then per memory choice its best model, the gap, the lag, the projection at 12, 24 and 36 months and the back-test line. Compare them with the previous figures: a change should follow from a new release, a new size in `research/local-models.json` or an alias you changed.

| Output                                                                                                  | Meaning                                                                   | What to do                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `checkedAt is not set`                                                                                  | Step 3 was skipped.                                                       | Do step 3.                                                                                                                                                            |
| `arena:… is not in the crosswalk` or `epoch-run:…`                                                      | The importer now reads a leaderboard or file the job file does not map.   | Add it to `arena-leaderboard` or `epoch-run` in `research/jobs.json` with its job (or `null`) and fit, and to a job's `benchmarks` if it should set that job's order. |
| `model … is not in the snapshot`                                                                        | The model list changed after the import.                                  | Run step 1 again.                                                                                                                                                     |
| `local-outlook.json: <name> is not an Arena name …` or `… names '<name>', which is not an Epoch name …` | A new import no longer lists a name that the alias table pairs.           | Read the new import: correct the pair to the name the source now uses, or remove it.                                                                                  |
| `local-models.json: <entry>: '<name>' is not an Epoch name …`                                           | A name that an entry carries is no longer in `research/epoch-index.json`. | Correct the name in that entry under [Local models](#local-models).                                                                                                   |
| `local-models.json: <entry>: modelId <id> is not in the model list`                                     | A model left the list.                                                    | Set that entry's `modelId` to `null`, or put the model back through the benchmark refresh.                                                                            |

```sh
npm test
```

```sh
npm run format && npm run format:check
```

Commit the changed files under `research/` and `src/lib/attribution.ts` by name. The site shows the new ratings and runs only after it is built and published.

## Local models

`research/local-models.json` records, for each open-weight model, its licence, its total and active parameters, the memory a 4-bit build needs and its release date, each with the link it was read from. It is kept by hand. Add an entry when a new open-weight model appears in `research/epoch-index.json` (an index row whose `accessibility` starts with `Open weights`) or in the Arena rows the outlook reads; correct one when a card changes. What each field holds is in [data provenance](data.md#local-outlook). Nothing here is paid or downloads anything.

### 1. Read the sources

For the model's card (Hugging Face or the developer's page), note the total parameters, the active parameters for a mixture of experts and the licence name. When the name states the size (`Qwen 3.8 27B`, `Qwen3.5 397B-A17B`), the name is the source: `parameters.basis` is `name` and the link is Epoch's index page. A memory figure goes in only when a page states it for a 4-bit or native quantised build. A figure without a link stays out; so does a figure measured on one machine.

### 2. Write the entry

Copy the nearest entry and change it. `names.epoch` lists the exact Epoch names (index rows and model groups) of this release; `names.arena` lists the exact Arena names that `research/aliases/local-outlook.json` pairs with one of them. If a release appears only in Arena, leave `names.epoch` empty, use the exact Arena name and link the developer’s dated announcement in `released`. This adds no index score. `modelId` is the model's id in `src/lib/snapshot.json` when its name is exactly that model's name or is mapped to it by the `aliases` table of `scripts/build-snapshot.py`; otherwise `null`. Two entries cannot share a `modelId`. `released.date` and `licence.class` normally come from Epoch's index (`unrestricted`, `restricted`, `non-commercial`, or `unknown` when Epoch gives none and no card was read). `licence.name` is `""` when no card or licence file was read. `memory` is `{"gb": <figure>, "basis": "stated", "url": …, "note": …}` for a stated figure, else `{"gb": null, "basis": "computed", "url": null, "note": ""}`: the build computes total parameters × `method.gbPerBillion` × `method.overhead`. When a card states no active count, either take it from a sibling's card and name that card in `parameters.note`, or leave it out of the entry.

### 3. Check

```sh
python3 -B scripts/local_outlook.py
```

Expected: the summary as in [LMArena and Epoch runs](#5-build-and-check). A message naming `local-models.json` and an entry says which value is missing or does not resolve; fix that entry and repeat. Then set `checkedAt` at the top of the file to today's date and run:

```sh
python3 -B -m unittest discover -s tests -p "test_records_local.py"
```

```sh
npm run format && npm run format:check
```

Expected: the tests pass and the format check is clean. Commit `research/local-models.json` and, if you changed it, `research/aliases/local-outlook.json` by name.

## OpenRouter usage

This imports how much public OpenRouter traffic each model carries: 30-day token shares and 7-day task tags. It is free but needs the owner's OpenRouter key, and changes only tracked files: `research/openrouter-usage.json` and, when you add names, `research/aliases/openrouter.json`. It never adds a model or changes `src/lib/snapshot.json`. Usage orders nothing: never use it to fill in a job that has no measure, to order a list or to break a tie. What the file holds is in [data provenance](data.md#openrouter-usage).

### 1. Download current usage

Run this step as part of every requested full data update. On the update machine the saved OpenRouter key is in `~/.config/ai-help/openrouter.key`. The command uses an existing `OPENROUTER_API_KEY` when supplied, otherwise it reads that single file. It passes the key to the importer for the two OpenRouter Data API requests. Keep shell tracing off and the key out of chat, Git and logs.

```sh
(
  set +x
  if [ -z "${OPENROUTER_API_KEY:-}" ]; then
    OPENROUTER_API_KEY=$(cat "$HOME/.config/ai-help/openrouter.key") || exit 1
    export OPENROUTER_API_KEY
  fi
  exec python3 -B scripts/import_openrouter.py
)
```

Expected: `Downloading into` and a new folder under `.local/imports/openrouter/`, a table with the rows read and kept for `rankings-daily (30 days)` and `classifications/task (7 days)`, `Wrote … N results.`, then the routes that matched no alias, one per line. The import makes two calls to the Data API, a few seconds apart; its limits are 30 requests a minute and 500 a day. On 23 November 2026 the same two responses gave 38 models with 30-day tokens and 29 task tags. Leave the download folder in place; the owner removes old ones.

| Output                                                                                                                  | Meaning                                                                       | What to do                                                                              |
| ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `OPENROUTER_API_KEY is not set` or the saved file cannot be read                                                        | The importer has no usable key.                                               | Run step 1 above. If the file is missing, empty or unreadable, report the file problem. |
| `HTTP 401` or `HTTP 403`                                                                                                | The key was refused. Nothing was written.                                     | Check the key in the OpenRouter settings and run it again.                              |
| `HTTP 429`, `HTTP 5xx` or a connection error                                                                            | The Data API could not be read after four tries. Nothing was written.         | Run it again later.                                                                     |
| `the response repeats the key, so it was not saved`                                                                     | A response contained the key. Nothing was written.                            | Stop and report the message only.                                                       |
| `no "other" row`, `is not a share`, `the window is …`, `request shares add up to …` or any other message naming a field | The Data API's format changed. Nothing was written.                           | Stop and report.                                                                        |
| `… names <id>, which is not in the snapshot`                                                                            | An alias points to a model that has left the model list. Nothing was written. | Remove that alias, or put the model back through the benchmark refresh, and repeat.     |

### 2. Add aliases for exact matches

Read the unmatched routes. Add a route to the `aliases` table of `research/aliases/openrouter.json` only when it names exactly a model in `src/lib/snapshot.json`, read with the table's `rule`. The importer takes out a `:free` suffix and nothing else. A date, a variant (`:batch`, `-contributor`, `-pro`) or an undated route that serves another release marks a different model, which stays out. Then run the importer again on the same download, without the key:

```sh
python3 -B scripts/import_openrouter.py --from .local/imports/openrouter/<folder from step 1>
```

Expected: the same table, with more rows kept and the added routes gone from the unmatched list.

### 3. Review the import

```sh
git diff --stat research/openrouter-usage.json
```

Read the diff. `tokens30d.meta` and `tasks7d.meta` say what was published and when; `tokens30d.period` should end the day before the download, and `tasks7d.period` should end on its `as_of`. A model that appears or disappears should follow from the new period or an alias you changed. Compare three models' shares and three tags' top models with [openrouter.ai/rankings](https://openrouter.ai/rankings), which shows the same data. Then set `checkedAt` at the top of the file to today's date. The importer leaves it empty, and `npm run records:build` stops on an empty one.

### 4. Update the attribution line

The file's `source.attribution` names `tokens30d`'s `as_of`. Copy it word for word into the `credit` of the "OpenRouter" entry in `src/lib/attribution.ts`. `npm test` fails until they agree.

### 5. Build and check

```sh
npm run records:build
```

Expected: the coverage table unchanged by this import, then `OpenRouter usage (orders nothing): N models with 30-day tokens as of <as_of>, N task tags as of <date>, checked <date>.` with the counts from step 1 or 2. In a worktree, add `-- --hn-root <main checkout>`.

| Output                                                         | Meaning                                  | What to do                                                                                                                     |
| -------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `checkedAt is not set`                                         | Step 3 was skipped.                      | Do step 3.                                                                                                                     |
| `OpenRouter task tags are not in the openrouter-tag crosswalk` | OpenRouter added or renamed a task tag.  | Add it to `openrouter-tag` in `research/jobs.json` with the job whose work it describes and its fit, or `null` and fit `none`. |
| `model is not in the snapshot` or `… is not in the snapshot`   | The model list changed after the import. | Run step 2 again on the last download.                                                                                         |

```sh
npm test
```

```sh
npm run format && npm run format:check
```

Commit `research/openrouter-usage.json`, any changed alias table, `research/jobs.json` if you changed it, and `src/lib/attribution.ts` by name. The site shows the new usage only after it is built and published.

## People

This collects new writing from the practitioners and outlets in `.local/people/people.json` and reviews it into use records and method advice. Collection is free; the review is paid and sends redacted passages to the Anthropic API. Nothing tracked changes. The named records are private: the build writes them only to the ignored `build/records/named-private.json`. How each step works is in the [people pipeline](people-pipeline.md).

### 1. Check the state

```sh
python3 -B scripts/people_pipeline.py status
```

Expected: JSON with `people`, `items` and `review`. `review.instructionsUnchanged` is `true`, `queued` is 0 and `batches` has only `collected` entries. `itemsNotPrepared` is 0 unless a collection ran without a review since.

| Output                                                | Meaning                                                     | What to do                                                                                                                                                                 |
| ----------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `missing-people.json`                                 | There is no `.local/people/` on this machine.               | Stop and report. Only the owner restores it.                                                                                                                               |
| `people-file-invalid: …` or `sources-file-invalid: …` | A local file breaks its format; the message names the rule. | Fix the file as [Adding or dropping a person](#adding-or-dropping-a-person) says, then repeat.                                                                             |
| `queued` above 0, or a `submitted` batch              | A review was stopped before it finished.                    | Go to step 3, then step 4, which finishes it.                                                                                                                              |
| `instructionsUnchanged` is `false`                    | The review instructions changed in code.                    | Stop and report. A changed prompt needs a new review of every passage: [When the review instructions change](#when-the-review-instructions-change), with the owner's word. |

### 2. Collect

```sh
python3 -B scripts/people_pipeline.py collect >> .local/people/collect.log 2>&1; echo "exit $?"
```

It makes one request every 3 seconds, so a run takes from a few minutes to about half an hour. If your tool limits how long a command may run, start it in the background and read the log:

```sh
tail -n 5 .local/people/collect.log
```

Expected: exit 0, `Found N links, M already handled`, progress lines, then a JSON summary with `new_items`, `exclusions` and `discovery_notes`. `new_items` may be 0. Exclusions for `outside window` and `byline unverified` are normal.

| Output                                                     | Meaning                                                   | What to do                                                                  |
| ---------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------- |
| A discovery note ending in `403`, `robots` or `not a feed` | A feed refused the request, is closed to robots or moved. | Report the feed. Do not change the client name or work around `robots.txt`. |
| Most links of one person excluded with `page status …`     | That site refused the pages.                              | Report it; the next run tries them again.                                   |
| `already-running`                                          | Another command uses `.local/people/`.                    | Wait for it to end.                                                         |
| `Stopped at the request limit`                             | `--max-requests` was given.                               | Run it again without the limit; it continues.                               |

### 3. Queue the new passages and read the estimate

```sh
python3 -B scripts/people_pipeline.py review --queue-only
```

Expected: JSON with `newItems`, `newPassages`, `blockedByPrivacyCheck`, `queued` and `estimatedUsd`. It sends nothing and needs no sign-in. Running it twice queues nothing new.

- If `estimatedUsd` is above 1, report `queued` and `estimatedUsd` and ask the owner before step 4.
- `blockedByPrivacyCheck` counts items whose redacted text still matched a private pattern; they are not sent. Report a number above 0.
- With `queued` at 0 there is nothing to review: go to step 5.

### 4. Review the new passages

```sh
.local/hn/venv/bin/python -B scripts/people_pipeline.py review --backend anthropic >> .local/people/review.log 2>&1; echo "exit $?"
```

This is the paid step. It uses the Hacker News environment's Python, which has Anthropic's package, and the same sign-in as the [Hacker News review](#4-review-the-new-comments). It waits for its batches, usually under an hour, writing a line per batch. If your tool limits how long a command may run, start it in the background and read the log:

```sh
tail -n 3 .local/people/review.log
```

Do not start a second copy. Stopping it is safe; batches already sent stay charged and are read by the next run.

| Exit code | Last lines of the log                                                     | Meaning                                                            | What to do                                                                                                                                 |
| --------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 0         | `{"passage_states": …, "use_records": …}`                                 | Every batch ended and its replies are stored.                      | Go to step 5.                                                                                                                              |
| 1         | `anthropic-api-credential-missing` or `anthropic-api-credential-failed`   | There is no usable sign-in. Nothing was sent.                      | Ask the owner to run `ant auth login` in a terminal, which opens a browser. Then repeat step 4. Never ask for a key or token in a message. |
| 1         | `anthropic-package-missing`                                               | The command ran with the system `python3`.                         | Run it exactly as above.                                                                                                                   |
| 1         | `anthropic-api-unreachable` or `anthropic-api-status-5…`                  | The API could not be reached.                                      | Repeat step 4 later.                                                                                                                       |
| 1         | `anthropic-api-status-400`                                                | The API refused the batch, which is not charged; it stays queued.  | See [When the API refuses a review](#when-the-api-refuses-a-review).                                                                       |
| 1         | `previous-submission-unconfirmed`                                         | A run stopped while creating a batch, which may have been charged. | Stop and report.                                                                                                                           |
| 1         | `review-checkpoint-methodology-mismatch` or `review-instructions-changed` | The checkpoint was made with other instructions.                   | Stop and report.                                                                                                                           |
| 1         | `already-running`                                                         | Another command uses `.local/people/`.                             | Wait for it to end.                                                                                                                        |
| 1         | `interrupted; …`                                                          | The command was stopped.                                           | Repeat step 4.                                                                                                                             |

### 5. Check the result

Run the command from step 1 again. Expected: `queued` 0, every batch `collected`, and `useRecords` and `methodAdvice` at least what they were before. Compare `review.passages.unresolved` with step 1: on 23 November 2026, 335 of 18,345 passages (1.8%) were unresolved, and on 24 November 2026, 237 (1.3%). If the unresolved passages grew by more than 3% of the passages sent in step 4, stop and report before anyone builds for publishing.

```sh
npm run records:build
```

Expected: the coverage table with a `Use (review)` column, then `Named records (private, behind sign-in): N use records (N left out as advice-only), N method advice, N people.` In a worktree, add `-- --hn-root <main checkout>`.

| Output                                                   | Meaning                                                            | What to do                                                             |
| -------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `The people review files differ from review-status.json` | The result files were written by another run than the status file. | Run `python3 -B scripts/people_pipeline.py export`, then build again.  |
| `… its person is not in people.json`                     | A person was removed from `people.json`.                           | Put them back with a `dropped` date and reason; never delete a person. |
| `… is not in the snapshot`                               | The model list changed since the review.                           | Stop and report.                                                       |
| `review:<label> is not in the crosswalk`                 | The job list changed without the `review-job` table.               | Add the label to `review-job` in `research/jobs.json` and build again. |

There is nothing to commit. Never copy `build/records/named-private.json` into `dist/` or a commit.

### When the review instructions change

A change to `scripts/people_local/review.py`, or to a job's id or label in `research/jobs.json`, changes the review's instructions, and the stored review no longer matches them. Every stored passage is then prepared and reviewed again; nothing is collected. It is paid (about US$2 on 24 November 2026): ask the owner first. Run step 1 first: `queued` 0 and only `collected` batches.

1. Copy the checkpoint and its result files into a dated folder. Use the date of the review being kept.

   ```sh
   mkdir .local/people/earlier-review-YYYY-MM-DD
   ```

   ```sh
   python3 -c "import sqlite3; s = sqlite3.connect('file:.local/people/review.sqlite3?mode=ro', uri=True); d = sqlite3.connect('.local/people/earlier-review-YYYY-MM-DD/review.sqlite3'); s.backup(d); d.close()"
   ```

   ```sh
   cp .local/people/use-records.jsonl .local/people/method-advice.jsonl .local/people/unresolved.jsonl .local/people/review-status.json .local/people/earlier-review-YYYY-MM-DD/
   ```

   Expected: no output. The next step checks the copy.

2. Before the whole review, try the new instructions on a few hundred passages in a separate state directory: a folder outside `.local/people/` with copies of `people.json` and `sources.json` and the lines of `items.jsonl` to try, reviewed with steps 3 and 4 and `--state-dir <folder>`. Compare its labels with labels you trust, and stop if they agree less often than the stored review's.

3. Replace the review and read the estimate:

   ```sh
   python3 -B scripts/people_pipeline.py review --queue-only --replace-review .local/people/earlier-review-YYYY-MM-DD
   ```

   Expected: the JSON of step 3 with `replacedReview` (the earlier review's passage states), `newItems` equal to `items` in step 1 and `blockedByPrivacyCheck` 0. Run it once; a second run stops with `no-earlier-review-to-replace` and changes nothing.

   | Output                                     | Meaning                                              | What to do                                                 |
   | ------------------------------------------ | ---------------------------------------------------- | ---------------------------------------------------------- |
   | `kept-copy-missing` or `kept-copy-differs` | The folder holds no copy, or one that differs.       | Repeat step 1 into a new folder. Nothing was changed.      |
   | `earlier-review-unfinished`                | A batch of the earlier review is still out.          | Finish it with the earlier code first, then copy it again. |
   | `no-earlier-review-to-replace`             | The checkpoint already has the current instructions. | Go on to the next step.                                    |

4. Report `queued` and `estimatedUsd` to the owner, then follow steps 4 and 5 above. Until step 4 ends, `npm run records:build` stops on the earlier result files (`A use record has other fields`).

### Adding or dropping a person

People are added and dropped only in the two local files, never in a tracked file, a test or a commit message.

- To add one, append them to `.local/people/people.json` with their feeds, `sourceClass`, `adviceOnly`, `trusted` and `added` (today's date and the reason), and to `.local/people/sources.json` with a new `key`, their `byline` words, `redact` (their name and handles) and a `discover` entry for each feed to read. The format is in the [people pipeline](people-pipeline.md#who-is-collected).
- To drop one, set `dropped` to today's date and the reason. Keep the entry: their records stay and the build needs their name.

Then run step 1, which checks both files, and the remaining steps.

## Practitioner findings

The reviewed file holds 13 hand-checked findings. The App guide shows the six workflow advice entries under their matching tasks in Coding agents mode. Update [the reviewed selection](../research/practitioner-findings.json) by hand from existing reviewed findings. Check each summary, condition, date, attribution and match against the original public comment and the reply context. Keep family or tool mentions at the level the source supports, and use short paraphrases. Set `checkedAt` to the date of the source check. Run `npm test` and `npm run build`, then open the App guide's Coding agents mode in `npm run dev` and verify the original and context links. The findings are not in the Data download.

## Article catalog

Person pages list the practitioners' articles from a private catalog, served to granted accounts by `/api/expert-articles`. An article belongs to a person when its site is one that only that person's records link to.

1. Check candidates against the existing verified article sources. Keep original publication dates and canonical HTTPS links. Require an attributable byline for team-blog posts. Exclude replies, interviews, reposts and unresolved matches.
2. Use the reviewed export at `.local/expert-articles/catalog.json`. It is a JSON object with an `articles` array of `{ title, date, url }` objects. Dates use `YYYY-MM-DD`. The file and the source material stay out of Git and public downloads.
3. Open a person page in the loopback dev app (`npm run dev`, which serves the catalog without sign-in) and check its articles and an original-post link. For a release, run the build and pre-upload checks below: the catalog and its links must be absent from the static output (`expertArticleLeaks: 0`). Compile the Pages Functions separately as described in [Google sign-in](../server/auth/README.md#verification).

## Publish

Publish only when the owner asks for it. A request to update data is not a request to publish.

Publish from the main checkout, never from a worktree: only the main checkout has `.local/` (the Hacker News checkpoint, the people data, the restricted benchmarks and the article catalog) and `wrangler.jsonc`, which the build, the checks and the Functions need. The upload uses the owner's Wrangler sign-in.

### 1. Check what will be published

```sh
git status --short && git fetch -q origin && git status -sb | head -n 1
```

Expected: one line, `## main...origin/main`, with nothing after it. A changed file, `[ahead …]` or `[behind …]` means the checkout is not the pushed `main`: stop and report.

```sh
pgrep -f '[h]n_pipeline|[a]rxiv_pipeline|[p]eople_pipeline'
```

Expected: nothing. A process ID means a pipeline is running: wait for it to end.

```sh
ls .local/hn/threads/checkpoint.sqlite3 .local/people/people.json .local/restricted/payload.json .local/restricted/research.json .local/expert-articles/catalog.json wrangler.jsonc
```

Expected: the six paths, with no `No such file or directory`. If one is missing, stop and report; never recreate it.

Run step 1 of [Hacker News comments](#hacker-news-comments): the run must be finished. Do not update or review anything as part of a publish. Then:

```sh
npm test && npm run hn:test && npm run arxiv:test && npm run format:check
```

Expected: every command passes, ending with `All matched files use Prettier code style!`. If a test fails, stop and report. The format check skips `.claude/worktrees/` (`.prettierignore`), so generated files in other worktrees do not count; if it lists files only under a folder that Git ignores, report it rather than changing or deleting files that are not yours.

### 2. Build

```sh
npm run build:pages
```

It runs the records build, the published-mode frontend build, the Hacker News export and the records export. Expected, with other numbers and with `<checkout>` standing for the repository's folder (24 November 2026 shown): first the records build's coverage table, which has a row per job, the records that need reading by earlier job, "No job" and "Total", with columns Benchmark, Arena, Report, Hacker News and Use (review); then:

```text
LMArena: 391 records, fetched 2026-11-23, checked 2026-11-23.
Epoch runs: 193 records, fetched 2026-11-23, checked 2026-11-23.
OpenRouter usage (orders nothing): 38 models with 30-day tokens as of 2026-11-23T02:56:32.003Z, 29 task tags as of 2026-11-22, checked 2026-11-23.
Hacker News from the checkpoint: 89,824 comments.
Named records (private, behind sign-in): 6,572 use records (28 left out as advice-only), 4,515 method advice, 16 people. Wrote <checkout>/build/records/named-private.json: 9,846,694 bytes.
Wrote <checkout>/build/records/core.json: 3,564,338 bytes, 573,715 gzipped.
Wrote the search index <checkout>/build/records/search: 90,576 public records in 3,111 files.
Wrote the local search index <checkout>/build/records/search-local.sqlite (private): 90,576 public records, 6,572 use records, 4,515 method advice.
```

then Vite's build lines, ending with `✓ built in …`, then:

```text
Exported 89,824 Hacker News comment records.
Exported core.json: 752 measured records, 89,824 Hacker News comments.
Exported the search index: 90,576 records in 3,111 files, 56,871,846 bytes.
```

The line `Hacker News from the checkpoint` must name the checkpoint, not `the export`, and the `Named records` line must be there: without `.local/people/` the Functions would have no named records to serve. The Hacker News count is the same in the three lines that state it. The search index's records are the measured records plus the Hacker News comments.

| Output                                                                                             | Meaning                                                                              | What to do                                                                                                                      |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `Could not export the current Hacker News checkpoint.`                                             | The Hacker News run is unfinished.                                                   | Stop. Finish [Hacker News comments](#hacker-news-comments) first; do not publish in between.                                    |
| `Could not export build/records/core.json and build/records/search. Run npm run build:pages again` | `core.json`, the comment export and the search index do not describe the same build. | Run `npm run build:pages` once more. If it repeats, report the output and stop.                                                 |
| A message naming a record, a crosswalk label, `checkedAt` or the snapshot                          | The records build refused its inputs.                                                | See the tables in [When the job list changes](#when-the-job-list-changes) and the import procedures; otherwise stop and report. |

Use this command, not `npm run build`: only this one builds the published mode and writes the data files into `dist/`. It exports nothing from arXiv.

### 3. Check the build

```sh
npm run check:pages
```

Expected, with other numbers where the counts are not 0 (24 November 2026 shown):

```text
commentFiles: 4
comments: 89,824
claimsAndTitles: 96,909
measuredRecords: 752
restrictedOnlyIdentifiers: 109
mixedReleases: 0
siteFiles: 3,131
oversizeFiles: 0
tooManyFiles: 0
personalDetails: 0
restrictedIdentifiers: 0
expertArticleLeaks: 0
localPaths: 0
namedRecords: 0
namedFiles: 0
personNames: 0
restrictedNames: 0
arxivExport: 0
searchRecords: 90,576
searchFiles: 3,111
searchBytes: 56,871,846
searchLargestFile: 110,737
searchWordBytes: 2,650,376
searchIndexMissing: 0
searchMixedReleases: 0
searchOverBudget: 0
The site build passed the checks.
```

Every count that is 0 here must be 0. They are comment files from different exports, files over the 25 MiB that Cloudflare Pages accepts, more files than the 20,000 Pages accepts on the Free plan, claims or story titles that still contain a link, an address, a handle or a phone number, identifiers that exist only in the restricted results, expert article catalog files or links, paths on this computer, named records, the private named file, names from the people file, names of restricted benchmarks (read from `.local/restricted/research.json`, matched as whole words and never printed) anywhere outside the Hacker News comment text, an `arxiv-snapshot.json` left from an older build, a missing search index, search files from two builds, and a search for the commonest word that would read more than 4 MiB.

- If the command ends with `Do not upload. These must be 0: …`, report the output and stop.
- If it ends with `Could not check the site build and private payloads.`, a file it reads is missing (`dist/`, `.local/people/people.json`, `.local/restricted/`): stop and report.
- `comments` must equal the Hacker News count printed in step 2, `measuredRecords` the measured count, and `searchRecords` must equal `comments` plus `measuredRecords`.
- If `siteFiles` is above 15,000, report it: the index needs larger record files before it reaches the limit.

Then confirm that no arXiv file is left:

```sh
ls dist/arxiv-snapshot.json
```

Expected: `ls: dist/arxiv-snapshot.json: No such file or directory`.

### 4. Upload

```sh
npx wrangler@4.163.0 pages deploy dist --project-name ai-model-picker --branch main
```

Run it from the repository root, so Wrangler compiles `functions/` with the files they bundle (`.local/restricted/payload.json`, `.local/expert-articles/catalog.json` and `build/records/named-private.json`). Expected: a line saying the Functions bundle was compiled, a line saying how many files were uploaded (files already on Cloudflare are skipped), a line uploading the Functions bundle, then `Deployment complete!` followed by an address ending in `.ai-model-picker.pages.dev`. Upload only `dist/`.

| Output                                                                                     | Meaning                                                      | What to do                                                                                 |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Wrangler says it is not signed in or not authenticated, or asks to log in                  | There is no usable Cloudflare sign-in. Nothing was uploaded. | Stop. Ask the owner to run `npx wrangler@4.163.0 login` in a terminal, then repeat step 4. |
| A message that the Functions bundle, a file or the number of files is too large or refused | Cloudflare refused the deployment.                           | Stop and report the message. Do not restructure anything or retry differently.             |
| An error compiling `functions/` (a file it imports could not be found)                     | A bundled file is missing.                                   | Stop and report.                                                                           |
| A project-not-found error                                                                  | The signed-in account does not hold the project.             | Stop and report.                                                                           |

Do not run `wrangler whoami`, which prints the account's email address. `wrangler pages deployment list` prints an address that contains the account identifier; keep its output out of commits, documents and messages.

### 5. Check the live site

Run each command from the repository root. If a live check fails after the upload, tell the owner at once and plainly what a visitor can now see. Do not upload again or roll back without the owner's word.

```sh
curl -s https://ai-model-picker.pages.dev/hn-snapshot.json | python3 -c "import json,sys; s=json.load(sys.stdin); print(s['publishedAt'], s['commentParts'], s['status']['endAt'], s['status']['totals']['commentsAboutTargets'])"
```

```sh
python3 -c "import json; s=json.load(open('dist/hn-snapshot.json')); print(s['publishedAt'], s['commentParts'], s['status']['endAt'], s['status']['totals']['commentsAboutTargets'])"
```

The two commands must print the same line. If the first still shows the earlier release, wait a minute and repeat it.

```sh
curl -s https://ai-model-picker.pages.dev/search/index.json | python3 -c "import json,sys; s=json.load(sys.stdin); print(s['builtAt'], s['records'])"
```

```sh
python3 -c "import json; s=json.load(open('dist/search/index.json')); print(s['builtAt'], s['records'])"
```

The two commands must print the same line; if the first shows the earlier build, wait a minute and repeat it. Then check that the live records file and a live search record file hold no practitioner record:

```sh
curl -s https://ai-model-picker.pages.dev/core.json | python3 -c "import json,sys; c=json.load(sys.stdin); m=c['measured']; print(len(m), sum(r['cls'] != 'measured' or bool(r.get('quote')) or bool(r.get('person')) for r in m), c['namedBehindSignIn'])"
```

Expected: the measured count from step 2, then `0 True`.

```sh
curl -s https://ai-model-picker.pages.dev/search/r/0.json | python3 -c "import json,sys; r=json.load(sys.stdin)['records']; print(len(r), sum(x['cls'] not in ('measured', 'crowd') or 'quote' in x or 'person' in x for x in r))"
```

Expected: `32 0`. A second number above 0 on either command means a practitioner record was published: tell the owner at once.

```sh
for endpoint in restricted expert-articles named named/advice; do curl -s -o /dev/null -w "$endpoint %{http_code}\n" "https://ai-model-picker.pages.dev/api/$endpoint"; done
```

Expected:

```text
restricted 401
expert-articles 401
named 401
named/advice 401
```

Any other status means a protected endpoint is open or broken: tell the owner at once. Keep the loop variable's name: in zsh, the macOS shell, a variable named `path` replaces the command search path, and `curl` is then not found. If any command here says `command not found`, its check did not run; open a new shell and run it again.

```sh
curl -s https://ai-model-picker.pages.dev/arxiv-snapshot.json | python3 -c "import json,sys; json.load(sys.stdin); print('json')" 2>/dev/null || echo 'not json'
```

Expected: `not json`. The address now answers with the app's page, as any unknown path does. `json` means the old arXiv export is still served. To tell a copy held in Cloudflare's edge cache from a deployed file:

```sh
curl -sI https://ai-model-picker.pages.dev/arxiv-snapshot.json | grep -i -E '^(cf-cache-status|age|cache-control)'
```

```sh
curl -s -o /dev/null -w '%{http_code} %{content_type}\n' 'https://ai-model-picker.pages.dev/arxiv-snapshot.json?check=1'
```

`cf-cache-status: HIT` with an `age` and a long `s-maxage` on the first, and `200 text/html` on the second (a query string bypasses the cached copy), mean the new deployment does not hold the file but the edge cache still serves the earlier release's copy. It stays fetchable at that address until the cached copy expires: the `s-maxage` in seconds minus the `age`, from the time of the request. Do not purge, roll back or upload again on your own. Record it in `docs/verification.md` as a dated failed check with that latest expiry time, tell the owner, and finish the remaining checks. Any other result for the second command is a failure of the deployment itself: stop and report.

A short cache lifetime does not prevent this. On 24 November 2026 the release that went from four comment files to three left `/hn-comments-4.json` answering from the edge cache (`cf-cache-status: HIT`, an `age` of about 11 hours) although its cached response carried `cache-control: no-store`; its headers give no expiry time.

The same applies to comment files. If `commentParts` in the live snapshot is lower than in the previous release (the last record in [verification](verification.md)), run the two commands above for each comment file above the new count, with `arxiv-snapshot.json` replaced by `hn-comments-<n>.json`. A cached copy that the query-string address answers with `200 text/html` is the same state: the app reads only the parts the snapshot names. Record each file's `age` and finish the checks. Any other result for the query-string address is a failure of the deployment itself: stop and report.

```sh
curl -sI https://ai-model-picker.pages.dev/hn-comments-1.json | grep -i -E '^(cache-control|x-robots-tag)'
```

Expected:

```text
cache-control: no-store
x-robots-tag: noindex, nofollow, noarchive, nosnippet
```

In a browser, signed out, with the network log open:

- https://ai-model-picker.pages.dev/ shows the Shortlist in Basic mode, with the navigation Shortlist, Profiles and App guide and the Basic/Advanced control in the header. Choose a job, pin two models and open Compare; open Profiles and the App guide.
- Choose Advanced. The navigation has nine entries: Shortlist, Profiles, Benchmarks, Brief, Models, People, Search, App guide and Data. Brief's job chooser at `#/brief` lists the jobs; open a brief, a model page from a card, "Compare with" (it opens the Benchmarks table with the two models side by side), a Benchmark page from a benchmark name and the Data page. The header shows the Hacker News range, and the Data page has no scan controls.
- https://ai-model-picker.pages.dev/#/search/claude%20code shows results under Measured and Crowd; a result opens in the drawer with its source link; the requests for it are under `/search/` only.
- People shows only the line saying practitioner records need sign-in, and every Named band shows the same line.
- An old Board link (`#/board`), an old Switch link (`#/switch/<a>/<b>`, with two model ids), an old Discussion link (`#/discussion/model:claude-opus-5-5`) and an old Papers link (`#/papers`) land on the Shortlist, the Benchmarks table with the two models side by side, the model page with its thread reader, and the Data page's line on papers.
- The console has no errors, and no request goes to `/api/`, `/auth/` or a local address.

Check at desktop width and at a phone's (390 CSS pixels): no page scrolls sideways. The checks a granted account needs are listed under [release verification](deployment.md#release-verification); only the owner can make them.

## Automating the updates

Nothing is scheduled today. These notes are for whoever sets that up.

- **Safe to run unattended:** [Before any update](#before-any-update), the Hacker News steps 1 to 5, the arXiv steps 1 to 3, the [People](#people) steps 1 to 3, step 1 of [LMArena and Epoch runs](#lmarena-and-epoch-runs), and step 1 of [OpenRouter usage](#openrouter-usage) with the configured key. Every decision in them is a comparison of printed values. The review in its step 3 needs a person.
- **Order:** arXiv and Hacker News are independent and can run one after the other in either order. Do not build for publishing while the Hacker News update is between steps 3 and 5.
- **People review:** step 4 of [People](#people) is paid and follows the same rules as the Hacker News review: an unattended job needs an API key for that one command and a cost limit the owner set, checked against step 3's estimate.
- **Exit codes:** for the Hacker News review, exit code 1 with `classification-unresolved` is success. Decide from the step 1 command, not from the exit code alone.
- **Sign-in:** the `ant auth login` sign-in needs a browser to renew, and the one made on 18 November 2026 stopped working two days later. An unattended job needs an API key supplied through the environment for that one command, as the [pipeline instructions](hn-pipeline.md#review-through-the-anthropic-api) show with the macOS keychain. Wrangler's sign-in can expire too.
- **Cost and time:** an update pays for the new comments and for one more attempt at the unresolved ones, so a weekly update costs about the same as seven daily ones. Each update also walks the threads of the last 30 days again and sends two batches, whatever the number of new comments, so frequent small updates repeat that work. Only one update has been timed.
- **Copies:** every Hacker News update leaves a 90 MB copy in `.local/hn/`. A job that runs often needs the owner's rule for removing old ones.
- **Not suitable for a script:** the benchmark, price, report and app guide refresh, which needs someone to read the sources; a new full Hacker News run; and labelling arXiv papers with the local model.
- **Publishing:** steps 1 to 5 of [Publish](#publish) can be scripted, but the upload makes the data public. Publish from a script only if the owner has decided that updates go out without being looked at.
