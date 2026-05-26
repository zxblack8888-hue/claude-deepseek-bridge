#!/bin/zsh
set -euo pipefail

SERVICE_ID="com.codex.claude-deepseek-model-proxy"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
NODE_BIN="${NODE_BIN:-}"
LAUNCH_AGENTS_DIR="${HOME}/Library/LaunchAgents"
PLIST_PATH="${LAUNCH_AGENTS_DIR}/${SERVICE_ID}.plist"
LOG_DIR="${ROOT_DIR}/logs"

mkdir -p "${LAUNCH_AGENTS_DIR}" "${LOG_DIR}"

if [[ -z "${NODE_BIN}" ]]; then
  for candidate in \
    "/opt/homebrew/bin/node" \
    "/usr/local/bin/node" \
    "/usr/bin/node"
  do
    if [[ -x "${candidate}" ]]; then
      NODE_BIN="${candidate}"
      break
    fi
  done
fi

if [[ ! -x "${NODE_BIN}" ]]; then
  echo "没有找到 Node.js。" >&2
  echo >&2
  echo "这是正常的：很多 Mac 默认没有安装 Node.js。" >&2
  echo >&2
  echo "请按下面步骤操作：" >&2
  echo "1. 打开 https://nodejs.org/" >&2
  echo "2. 下载 LTS 版本" >&2
  echo "3. 一路点继续 / 安装" >&2
  echo "4. 安装完成后，重新双击 install.command" >&2
  echo >&2
  echo "如果你已经安装 Node.js，但工具还是找不到，请联系卖家并截图这个窗口。" >&2
  exit 1
fi

NODE_MAJOR="$("${NODE_BIN}" -v | sed 's/^v//' | cut -d. -f1)"
if [[ "${NODE_MAJOR}" -lt 18 ]]; then
  echo "你的 Node.js 版本太旧：$("${NODE_BIN}" -v)" >&2
  echo "请打开 https://nodejs.org/ 安装 LTS 版本，然后重新双击 install.command。" >&2
  exit 1
fi

if launchctl print "gui/${UID}/${SERVICE_ID}" >/dev/null 2>&1; then
  launchctl bootout "gui/${UID}/${SERVICE_ID}" || true
fi

escape_xml() {
  local value="$1"
  value="${value//&/&amp;}"
  value="${value//</&lt;}"
  value="${value//>/&gt;}"
  value="${value//\"/&quot;}"
  value="${value//\'/&apos;}"
  printf "%s" "${value}"
}

write_env_entry() {
  local key="$1"
  local value="$2"
  cat <<ENV_ENTRY
    <key>$(escape_xml "${key}")</key>
    <string>$(escape_xml "${value}")</string>
ENV_ENTRY
}

cat > "${PLIST_PATH}" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${SERVICE_ID}</string>

  <key>ProgramArguments</key>
  <array>
    <string>${NODE_BIN}</string>
    <string>${ROOT_DIR}/server.js</string>
  </array>

  <key>WorkingDirectory</key>
  <string>${ROOT_DIR}</string>

  <key>EnvironmentVariables</key>
  <dict>
$(write_env_entry "PORT" "${PORT:-8787}")
$(if [[ -n "${UPSTREAM_BASE_URL:-}" ]]; then write_env_entry "UPSTREAM_BASE_URL" "${UPSTREAM_BASE_URL}"; fi)
$(if [[ -n "${MODEL_MAP:-}" ]]; then write_env_entry "MODEL_MAP" "${MODEL_MAP}"; fi)
$(if [[ -n "${DEEPSEEK_API_KEY:-}" ]]; then write_env_entry "DEEPSEEK_API_KEY" "${DEEPSEEK_API_KEY}"; fi)
$(if [[ -n "${DEBUG_AUTH:-}" ]]; then write_env_entry "DEBUG_AUTH" "${DEBUG_AUTH}"; fi)
  </dict>

  <key>RunAtLoad</key>
  <true/>

  <key>KeepAlive</key>
  <true/>

  <key>StandardOutPath</key>
  <string>${LOG_DIR}/launchd.out.log</string>

  <key>StandardErrorPath</key>
  <string>${LOG_DIR}/launchd.err.log</string>
</dict>
</plist>
PLIST

plutil -lint "${PLIST_PATH}"
launchctl bootstrap "gui/${UID}" "${PLIST_PATH}"
launchctl enable "gui/${UID}/${SERVICE_ID}"
launchctl kickstart -k "gui/${UID}/${SERVICE_ID}"

echo "Installed and started ${SERVICE_ID}"
echo "Plist: ${PLIST_PATH}"
echo "Node: ${NODE_BIN} ($("${NODE_BIN}" -v))"
echo "Logs:"
echo "  ${LOG_DIR}/launchd.out.log"
echo "  ${LOG_DIR}/launchd.err.log"
echo
echo "Claude Desktop Gateway base URL:"
echo "  http://127.0.0.1:8787/anthropic"
echo
if [[ -n "${DEEPSEEK_API_KEY:-}" ]]; then
  echo "DeepSeek API Key 已写入本机自启动服务。"
  echo "Claude Desktop 的 Gateway API key 请填 dummy，不要再填真实 key。"
fi
