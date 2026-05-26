#!/bin/zsh
cd "$(dirname "$0")/.."
clear
echo "Claude DeepSeek Bridge 状态检查"
echo
echo "仅支持 macOS / Mac。"
echo
echo "正在检查：http://127.0.0.1:8787/health"
echo
curl -sS http://127.0.0.1:8787/health
STATUS=$?
echo
if [[ "${STATUS}" -eq 0 ]]; then
  echo
  echo "如果上面看到 ok: true，说明工具正在运行。"
else
  echo
  echo "没有连上本地代理。请先双击 install.command 安装。"
fi

echo "最近日志："
tail -40 logs/launchd.out.log 2>/dev/null || true
echo
echo "常见判断："
echo "- 看到 mapped model：说明模型映射成功。"
echo "- 看到 401 Authentication Fails：说明 DeepSeek API Key 错误。"
echo "- 看到 ok: true：说明本地工具正常运行。"
echo
read -k 1 "?按任意键退出..."
