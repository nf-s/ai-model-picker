# Evidence snapshot

Retrieved 14 December 2026. `reports.json` contained 17 cited reports and 19 source entries. `creative-benchmarks.json` contained 11 numeric rows from one benchmark. All source links are primary publisher pages.

## Interpretation and integration

- `modelNames` identifies exactly the model versions discussed. Do not transfer older-version findings to a newer model.
- `configuration` retains effort or harness where the source states it. Missing effort remains unknown.
- `costType: api-equivalent` means observed token usage valued at list prices, including reported cache usage where applicable. TokenSave used paid subscriptions; these figures are not incremental subscription charges.
- `costType: reported-run-cost` means the publisher's run-level cost. Plato does not specify every billing inclusion in the visible results table. Do not combine its cost with a made-up token budget.
- Reports without a cost have no published cost captured here. Display a missing value, never zero.
- Plato replication percentages stay on their original scale. They are not comparable with the preference ratings or win rates in the reports.
- A report is evidence about a particular experiment. Do not turn a favorable summary into a general endorsement or a current measured quality score.

## Numeric benchmark coverage

| Dataset                                                             | Rows | Snapshot                                     | Selection                                                                                                |
| ------------------------------------------------------------------- | ---: | -------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [Plato Web Clone Bench](https://plato.so/research/web-clone-bench/) |   11 | Retrieved 14 Dec 2026; page dated 5 Oct 2026 | Highest-scoring effort for all ten models, plus Fable 5.2 Low, the configuration cited by the App guide. |

The source reports Fable 5.2 Max at 65.8%, $1,585.74 and 6 hours 39 minutes per run, and Low at 62%, $523.65 and 6 hours 7 minutes. Durations are shown rounded to minutes and stored in seconds. Max was appended to preserve the App guide's link to Low and existing result IDs.

The 3 December Contra report records a later round of the Frontier Design Benchmark and has its own entry. The November report keeps its dated results.

On 14 December 2026 none of the sources read on 5 December had published a report after 3 December, and none reported a measured result for GPT-6.3 Astra. All their values matched. One source was added: the [Vals AI evaluation of GPT-6.3 Astra](https://www.vals.ai/blogs/gpt-6-3-astra-evaluation), published 11 December 2026. It gives the Vals Index at five effort settings and compares Fable 5.2 at High only. The post states no intervals, harness or number of runs, and its page carries no reuse licence, so the entry holds a paraphrase, a few figures and the link. The index mixes several kinds of work and maps to no job.

## Access and limitations

The [GenPeach report](https://contralabs.com/research/genpeach-v1-preview-head-to-head) explicitly discloses commissioning by the evaluated vendor; that caveat is retained. The [Frontier Design report](https://contralabs.com/research/frontier-design-benchmark) was run with a research partner, and Contra states that it works with frontier labs and with the team behind Gestalt, an unreleased model whose provider is not disclosed. Its ratings are read from the report's chart images; its run costs are plotted without stated values, so none are recorded. The [Anthropic research-agent study](https://www.anthropic.com/research/multi-agent-research-system) is an internal vendor evaluation on earlier model versions. The [Google agent-scaling study](https://www.research.google/blog/towards-a-science-of-scaling-agent-systems-when-and-why-agent-systems-work/) informs task decomposition, not a particular model's current price or quality.

TokenSave datasets are linked with organizational attribution and their CC BY 4.0 notice in the catalog. Reports paraphrase findings and link to the original experiments; no personal author names, contact details or source-page prompt fixtures are copied. The source catalog distinguishes public pages and downloadable research datasets. No account or key was used.

## Validation

Both JSON files were parsed and checked for required fields, unique IDs, HTTPS source links, supported categories, finite nonnegative numeric metrics, and cost-context presence. Numeric benchmark rows were checked against the opened primary table. Unknown metrics are omitted rather than estimated.
