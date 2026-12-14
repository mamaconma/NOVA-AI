# NOVA AI source directory

This directory contains discovery metadata, not API keys. Free hosted inference, trials, paid/unknown services, and downloadable weights are separate. Never assume a model has free inference just because its weights are public. No source is automatically activated.

| Source | Category | Documentation / discovery |
|---|---|---|
| OpenRouter | free_limited | [Source](https://openrouter.ai/collections/free-models) — Zero-priced variants with account quota; use :free only; no paid fallback. |
| Google Gemini | free_limited | [Source](https://ai.google.dev/gemini-api/docs/pricing) — Selected models and eligible projects; verify current quota and data terms. |
| Groq | free_limited | [Source](https://console.groq.com/docs/rate-limits) — Free plan quota; account eligibility and terms apply. |
| Cloudflare Workers AI | free_limited | [Source](https://developers.cloudflare.com/workers-ai/platform/pricing/) — Daily free allocation; certain models require paid Workers; paid overage possible. |
| NVIDIA NIM | development_trial | [Source](https://build.nvidia.com/explore) — Free development endpoints, not assumed production authorization. |
| Cohere | development_trial | [Source](https://docs.cohere.com/v2/docs/how-does-cohere-pricing-work) — Trial key limited; production terms differ. |
| Cerebras | development_trial | [Source](https://www.cerebras.ai/pricing) — Verify current trial/plan; do not treat as perpetual free. |
| SambaNova | unverified | [Source](https://cloud.sambanova.ai/) — Check current free tier, account eligibility and use rights. |
| Z.ai | unverified | [Source](https://docs.z.ai/) — Verify model-specific free pricing and quotas. |
| Mistral | unverified | [Source](https://docs.mistral.ai/) — Free/trial availability may change; check account and pricing. |
| Hugging Face Inference Providers | paid_possible | [Source](https://huggingface.co/docs/inference-providers/en/pricing) — Hosted inference may charge; downloadable weights are separate. |
| OpenAI | paid_possible | [Source](https://openai.com/api/pricing/) — Paid API; not included in free auto routing. |
| Anthropic | paid_possible | [Source](https://www.anthropic.com/pricing) — Paid API; credits are not ongoing free capacity. |
| DeepSeek API | paid_possible | [Source](https://api-docs.deepseek.com/quick_start/pricing) — Paid direct API; distinct from free router variants. |
| Together AI | paid_possible | [Source](https://www.together.ai/pricing) — Hosted usage charges may apply. |
| Fireworks AI | paid_possible | [Source](https://fireworks.ai/pricing) — Hosted inference charges may apply. |
| xAI | paid_possible | [Source](https://docs.x.ai/docs/models) — Paid models; check current pricing. |
| Ollama local | self_host | [Source](https://ollama.com/search?c=local) — Download models; hardware and electricity costs remain. |
| Hugging Face Hub | self_host | [Source](https://huggingface.co/models) — Download candidates; inspect license, model card and safety. |
| Public APIs | directory | [Source](https://github.com/public-apis/public-apis) — General API index, not necessarily AI or free inference. |
| free-llm-api-resources | directory | [Source](https://github.com/raullenchai/free-llm-api-resources) — Community index; verify official terms. |
| free-llm-listing | directory | [Source](https://github.com/richbrianx/free-llm-listing) — Community index; verify official terms. |
| awesome-free-llm-apis | directory | [Source](https://github.com/devanasolver/awesome-free-llm-apis) — Community index, includes trials/paid. |
| free-llm-api-hub | directory | [Source](https://github.com/pacocartones/free-llm-api-hub) — Community discovery; no unverified source activated. |

Run `python3 catalog/collect.py` to collect official OpenRouter model pricing and Hugging Face public model candidates with permissive license metadata into `catalog-output/`. The GitHub Actions `NOVA AI catalog` artifact contains CSV and JSON, counts and collection errors. Up to 1,500 unique self-host candidates, not 1,500 free hosted APIs. Verify model cards and actual license before use; no weights are downloaded or executed. Hosted API costs and permissions depend on the account. No network calls to unknown APIs. No automatic paid fallback.
