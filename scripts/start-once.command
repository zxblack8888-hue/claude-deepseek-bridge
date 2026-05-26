#!/bin/zsh
cd "$(dirname "$0")/.."
clear
echo "Claude DeepSeek Bridge 手动启动"
echo
echo "这个模式不会注册开机自启动。"
echo "请保持这个窗口打开；关闭窗口后，本机转发代理会停止。"
echo
echo "现在请粘贴你的 DeepSeek API Key。"
echo "注意：不是 Claude Key，不是 Anthropic Key，不是 DeepSeek 网页聊天 token。"
echo
read -r "?DeepSeek API Key: " DEEPSEEK_API_KEY
echo
if [[ -z "${DEEPSEEK_API_KEY}" ]]; then
  echo "没有填写 DeepSeek API Key，启动已停止。"
  echo
  read -k 1 "?按任意键退出..."
  exit 1
fi

NODE_BIN=""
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

if [[ -z "${NODE_BIN}" ]]; then
  echo "没有找到 Node.js。"
  echo "请先打开 https://nodejs.org/ 下载 LTS 版本并安装。"
  echo
  read -k 1 "?按任意键退出..."
  exit 1
fi

NODE_MAJOR="$("${NODE_BIN}" -v | sed 's/^v//' | cut -d. -f1)"
if [[ "${NODE_MAJOR}" -lt 18 ]]; then
  echo "你的 Node.js 版本太旧：$("${NODE_BIN}" -v)"
  echo "请打开 https://nodejs.org/ 安装 LTS 版本。"
  echo
  read -k 1 "?按任意键退出..."
  exit 1
fi

export DEEPSEEK_API_KEY
echo "正在启动本机转发代理..."
echo "Claude Desktop Gateway base URL: http://127.0.0.1:8787/anthropic"
echo "Claude Desktop Gateway API key: dummy"
echo
exec "${NODE_BIN}" server.js
