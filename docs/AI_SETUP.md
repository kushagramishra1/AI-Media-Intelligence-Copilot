# AI setup

## Zero keys

The shipped defaults use local preference with Guided offline fallback. Set FORCE_GUIDED_OFFLINE=true and restart the API and worker to prevent provider traffic and model-cache reads. Guided questions, comparisons, checks, review and exports work without model access. Unsupported language gets suggestions. A deterministic answer is labelled Guided offline even when an optional model is available.

## Optional local Ollama

Install Ollama manually on the host and run `ollama pull qwen3:4b` while online. Keep inference local. Windows uses http://127.0.0.1:11434 and Compose uses host.docker.internal. If the host gateway is unreachable, retain guided mode. For a private Compose Ollama service named ollama, change the Compose base URL to http://ollama:11434 without publishing its port. Preload the weights manually. Disable cloud features in the model server and avoid remote-backed models.

Select Local AI, save preferences and test the connection in Settings. Advanced accepts a locally installed model. Installed names are checked before chat. The adapter requests non-streaming JSON and validates a narrow metric or report-focus choice. It never runs model SQL. References are the [Ollama model list](https://docs.ollama.com/api/tags) and [chat contract](https://docs.ollama.com/api/chat).

## Optional Groq

Check access, current pricing, quotas and billing settings on a dedicated free-plan account first. Leave cloud off if eligibility is uncertain. See the [Groq model catalogue](https://console.groq.com/docs/models), [API](https://console.groq.com/docs/api-reference) and [rate limits](https://console.groq.com/docs/rate-limits). The application cannot guarantee a provider bill.

Set GROQ_API_KEY and CLOUD_AI_ENABLED=true only in a protected server environment. Restart the API and worker. As Admin on Synthetic data select Cloud AI, save and test. Only synthetic aggregate counts or a tiny connection example can be sent. Free-text questions and uploads stay local. The adapter checks active models before selecting GROQ_MODEL, normally openai/gpt-oss-20b. GROQ_REASONING_ENABLED separately enables GROQ_REASONING_MODEL for report focus selection. A model selects the emphasis of verified template sentences. It does not compute or validate figures.

The server counts model probes, tests and retries against the application request budgets. It reserves estimated token capacity for generation and records actual usage when provided. A 429 sets a shared cooldown. Provider availability, response validation and local fallback still apply. A key alone never opts in. To revoke access save Guided offline, disable CLOUD_AI_ENABLED and remove the key from the server environment, then restart. AI_PROVIDER=guided sets the initial guided preference. A Groq environment preference still requires the explicit workspace opt-in.

## Restart and network-off rehearsal

After a computer restart rerun start-demo.ps1. For Compose build images in advance with `docker compose build` and `docker compose pull postgres`. Start offline with `docker compose up -d --no-build --pull never`. Retain local dependencies and built web assets. Disconnect the meeting laptop, restart, open the dashboard and complete DEMO.md. Verify the files in desktop viewers before presenting. Automated tests simulate blocked external browser traffic. A physical network-off reboot has not been tested.
