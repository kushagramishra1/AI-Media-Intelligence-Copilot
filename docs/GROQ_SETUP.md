# Optional Groq configuration

The three POCs and report rendering run without an AI provider. For a guided-only meeting set FORCE_GUIDED_OFFLINE=true. No local Ollama process is used in cloud mode.

1. From the Groq console issue a key for the intended organization. Check the account rate limits and [model list](https://console.groq.com/docs/models).
2. In the single Vercel project's server environment set GROQ_API_KEY, AI_PROVIDER=groq, CLOUD_AI_ENABLED=true and FORCE_GUIDED_OFFLINE=false. Default GROQ_MODEL is openai/gpt-oss-20b. To use openai/gpt-oss-120b for report summaries set GROQ_REASONING_ENABLED=true and optionally override GROQ_REASONING_MODEL.
3. Redeploy. Sign into the authenticated synthetic demo as an administrator, select Cloud AI in Settings, save and test. The adapter checks /models before requesting a completion. Model listing does not guarantee free capacity on your account.
4. Only integer synthetic aggregates go to Groq. Raw questions, uploaded data and other scopes stay out of cloud prompts. The Copilot uses deterministic intent handling for free text in cloud mode. Reports can use validated model suggestions. SQL records usage, reserves budget, caps pending requests, enforces cooldowns and caches validated answers. On missing keys, timeout, quota exhaustion or malformed responses, verify guided fallback.
5. Rotate keys in Vercel. Never put them into source, public variables, browser requests or screenshots.
