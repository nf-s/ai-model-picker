# Verified API pricing

Checked 14 December 2026. `pricing.json` contains 24 text-output models from five providers: eight OpenAI, five Anthropic, six Google, two DeepSeek and three xAI. Every record links to an official price table and model page. The figures reflect the check date unless a record gives an earlier date.

The base figures are USD per million tokens for standard provider API service and short prompts. DeepSeek uses peak rates as the comparison baseline. They are not subscription charges, measured task costs or estimates of how many reasoning tokens a model will consume.

## Sources

- [OpenAI pricing](https://developers.openai.com/api/docs/pricing) and the individual model pages establish GPT-6.3 Astra, GPT-6.2 Astra, GPT-6.2 Sol, GPT-6 Astra, GPT-6.1 Sol, GPT-6.1 Terra, GPT-6 Luna and GPT-6 Sol. The [OpenAI changelog](https://developers.openai.com/api/docs/changelog) dates GPT-6.3 Astra (`gpt-6.3-astra`) to 11 December 2026 and links a migration guide from GPT-6.2 Astra. The catalog features GPT-6.3 Astra, GPT-6.2 Sol, GPT-6.1 Terra and GPT-6 Luna. The pricing page lists no 6.3 Sol, Terra or Luna.
- [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing) and [model overview](https://platform.claude.com/docs/en/models/overview) establish Fable 5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5. [Fable 5.1](https://platform.claude.com/docs/en/models/fable-5-1/overview) is explicitly active but legacy. Claude Mythos 5.2 has the same rates as Fable 5.2 but is limited to verified organizations, so it is not included.
- [Gemini pricing](https://aistudio.google.com/docs/pricing) establishes Carbon, Argon, Neon, Hydrogen, 3.1 Flash-Lite and 3.1 Pro Preview. The Gemini changelog dates Neon to 18 November 2026. Its 11 December 2026 entry announces that from 12 January 2027 cache writes on all Gemini 4 models cost 1.25 times the base input rate; the 0.05× cache-read rate stays the same. The JSON preserves the preview label. Gemini 4 context limits are unified input and output; the older two pages specify an input limit instead.
- [DeepSeek pricing](https://api-docs.deepseek.com/quick_start/pricing/) identifies the actual served versions behind the Flash and Pro API names. The legacy Flash aliases now serve V4.1 Flash; historical benchmark results for older versions must not be relabelled as the current version.
- [Grok API pricing](https://docs.grok.com/developers/pricing) and the linked model pages establish Grok 4.7 and Grok 4.3. Grok Build 0.1 keeps the rates read on 16 November 2026; the [xAI release notes](https://docs.grok.com/developers/release-notes) say it reached end of life on 19 November 2026. The dataset groups these models under xAI.

## Status

`status` is `previous` when a newer model of the same line exists or the provider names a replacement. GPT-6.2 Astra became `previous` on 14 December 2026, replaced by GPT-6.3 Astra. Google has deprecated Gemini 4 Argon and will route its requests to Gemini 4 Carbon at Carbon rates from 15 December 2026. Models without a price record take their status from [model-status.json](model-status.json), with a reason for each. [Gemini 4 Argon pricing](https://aistudio.google.com/docs/pricing#gemini-4-argon)

## Data interpretation

`longContextPricing` records a threshold, its comparison operator and replacement token rates. `nextPricing` can carry an announced future rate. The Carbon and Argon base figures reflect the rates that took effect on 1 December 2026. `offPeakPricing` supplies DeepSeek's alternate rates.

Cache-read prices exclude separately charged writes and storage. Output allowances and context limits do not predict completion speed. Provider descriptions are explicitly labelled as provider positioning, not independent recommendations.

No scores, per-task duration, success rate or model ranking were inferred from these prices. No restricted-access models, private account data or personal attribution were added. The official GPT-6 Terra documentation path returned 404; it was omitted rather than inferred from GPT-6.1 Terra.

## Discrepancies between provider pages

- **xAI long-context threshold.** The pricing table, US regional endpoint and Grok 4.7 Fast rates apply long-context pricing from 200,000 input tokens. The snapshot uses that inclusive threshold for Grok 4.7 and Grok 4.3.
- **Grok Build 0.1.** Since 21 November 2026 the xAI pricing table has not listed `grok-build-0.1`, and its model page redirects to the model list. On 14 December 2026 the xAI release notes said it reached end of life on 19 November 2026 and is no longer served on the API. The record keeps its 16 November rates and says so in its notes. The May 2026 retirement guide routes `grok-code-fast-1` to Grok 4.3, which contradicts the earlier note that grok-code-fast aliases resolve to Grok Build 0.1; that note was removed.
- **Gemini 3.1 Flash-Lite.** The Gemini deprecations page names Gemini 3.5 Flash-Lite as the replacement. The snapshot marks 3.1 Flash-Lite as previous.

## Validation

The snapshot build validates identifiers, rates and links. Grok Build 0.1's model link redirects to the model list.
