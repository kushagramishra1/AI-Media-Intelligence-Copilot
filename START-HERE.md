# AI Media Intelligence Copilot starter

This folder contains the build instructions and four UI references. Codex will create the application.

1. Extract the entire ZIP into a new, empty project folder. Leave design/references in place.
2. Open that folder in Codex. No API key or AI account is needed for the initial app build. Keep secrets out of chat.
3. Paste this instruction into Codex.

> Read Media-Intelligence-Suite-Codex.md in full, inspect all four PNGs in design/references and use .env.example as the configuration contract. Implement this independent product now. Keep the reference UI, central eight-agent graph and all three POCs. Start with a usable local dashboard and working guided-mode journeys. Complete the real Ollama and optional Groq adapters, verify fallback with no keys, and finish the rest of the specification. Run tests, compare screenshots, fix errors and give me the exact Windows startup and demo steps. Do not stop after planning.

## After Codex builds the application

- Start with the generated startup script and seeded demo. No external service is required for guided answers. Rehearse the full journey before switching providers.
- For optional local language generation, install Ollama, pull qwen3:4b and follow the generated docs/AI_SETUP.md to check connectivity. If the model is unavailable, the app should stay usable.
- For optional Groq on synthetic data, check free-plan access and account limits. Set the dedicated key only in the local server environment, enable cloud access there, restart the backend and worker, then opt in through Settings → AI providers. Never paste credentials into this example file or commit them.
- For the meeting, use the local or guided option if the network is uncertain. Guided mode supports defined questions and follow-ups. It cannot answer arbitrary questions.
