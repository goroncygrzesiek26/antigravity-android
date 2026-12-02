# `modules/model_proxy/`

Pure Node.js (zero-Electron) loopback HTTP proxy integrated from `antigravity-add-model`.

## Architecture
- Runs on `127.0.0.1:50999` (release) / `127.0.0.1:50998` (dev) via `$PREFIX/bin/node` (requires Node.js ≥ 22.12).
- `liblanguage_server.so` is pointed at the proxy via `--api_server_url`, `--cloud_code_endpoint`, `--inference_api_server_url`, and `CLOUD_CODE_URL`.
- Built-in Google Cloud Code models are transparently forwarded; custom models are injected into `/v1internal:fetchAvailableModels` and translated on `/v1internal:streamGenerateContent` & `/v1internal:generateContent` (OpenAI, Anthropic, Google, Ollama, etc.).
- Management UI is served at `http://127.0.0.1:<port>/_addon/` and authenticated via a per-boot `0600` bearer token in `files/logs/model_proxy.token`.

## Files
- `android_entry.js` — Headless Node.js entrypoint (`--port`, `--data-dir`, `--token-file`).
- `electron_log_shim.js` — Minimal stdout/stderr logger replacing `electron-log`.
- `sync_from_upstream.sh` — Copies the required compiled JS modules from `antigravity-add-model/dist/` into `dist/`.
- `dist/` — Staged into APK `assets/runtime/model_proxy/` by `modules/builder/05_stage_assets.py`.
