# Claude DeepSeek Bridge

A lightweight local proxy that connects **Claude Desktop** to **DeepSeek API** via the third-party inference gateway.

```
Claude Desktop → 127.0.0.1:8787 (proxy) → api.deepseek.com/anthropic
```

## Why This Exists

Claude Desktop's third-party inference accepts Claude model names (`claude-sonnet-4-6`, `claude-opus-4-7`), but DeepSeek API expects DeepSeek model IDs (`deepseek-v4-flash`, `deepseek-v4-pro`). This proxy sits in the middle and rewrites model names automatically.

Newer Claude Desktop versions also enforce a model ID allowlist — only names starting with `claude` or `anthropic` pass validation. This proxy handles that transparently.

## Quick Start

```bash
node server.js

# Or with your DeepSeek API key:
DEEPSEEK_API_KEY="sk-your-key-here" node server.js
```

Zero dependencies. Just Node.js 18+.

The proxy listens on `http://127.0.0.1:8787`.

## Claude Desktop Configuration

| Field | Value |
|-------|-------|
| Gateway base URL | `http://127.0.0.1:8787/anthropic` |
| Gateway API key | `dummy` (see below) |
| Gateway auth scheme | `bearer` |
| Model list | `claude-sonnet-4-6`, `claude-opus-4-7` |

> Put a placeholder (`dummy`) in Claude Desktop's Gateway API key. Your real DeepSeek API key is injected via `DEEPSEEK_API_KEY` environment variable — the proxy reads it and sends it to DeepSeek as `Authorization: Bearer`. This keeps your key out of Claude Desktop entirely.

## Model Mapping

| Claude name | DeepSeek model |
|-------------|---------------|
| `claude-opus-4-6` / `claude-opus-4-7` | `deepseek-v4-pro[1m]` |
| `claude-sonnet-4-6` / `claude-sonnet-4-5` | `deepseek-v4-flash` |
| `claude-3-5-haiku` | `deepseek-v4-flash` |

Customize with `MODEL_MAP`:

```bash
MODEL_MAP='claude-sonnet-4-6=deepseek-v4-pro,claude-3-5-haiku=deepseek-v4-flash' node server.js
```

## macOS LaunchAgent (Auto-start on Login)

```bash
# Install (with DeepSeek key):
DEEPSEEK_API_KEY="sk-your-key-here" ./scripts/install-launchd.sh

# Check status:
./scripts/status.command

# View logs:
tail -f logs/launchd.out.log
tail -f logs/launchd.err.log

# Uninstall:
./scripts/uninstall-launchd.sh
```

## Quick Checks

```bash
curl http://127.0.0.1:8787/health
curl http://127.0.0.1:8787/anthropic/v1/models
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `8787` | Proxy listen port |
| `DEEPSEEK_API_KEY` | — | Your DeepSeek API key (injected upstream) |
| `UPSTREAM_BASE_URL` | `https://api.deepseek.com/anthropic` | DeepSeek API endpoint |
| `MODEL_MAP` | (built-in) | Custom model name mappings |
| `DEBUG_AUTH` | `0` | Set to `1` to log auth key suffix for debugging |
| `CACHE_OPTIMIZE` | `1` | Set to `0` to disable cache optimization |

## License

MIT
