#!/bin/zsh
cd "$(dirname "$0")/.."
clear
echo "Claude DeepSeek Bridge 安装器"
echo
echo "仅支持 macOS / Mac。Windows 用户不能使用这个包。"
echo
echo "这个工具的作用："
echo "在你的 Mac 本机启动一个转发代理，把 Claude Desktop 的请求转发到 DeepSeek API。"
echo
echo "Claude Desktop 里请填写：http://127.0.0.1:8787/anthropic"
echo
echo "安装前请确认："
echo "1. 你已经安装 Claude Desktop。"
echo "2. 你已经有 DeepSeek 开放平台 API Key。"
echo "3. 你已经安装 Node.js 18 或更新版本。"
echo
echo "如果你没有安装 Node.js："
echo "请先打开 https://nodejs.org/ 下载 LTS 版本并安装。"
echo
echo "开始安装..."
echo
echo "现在请粘贴你的 DeepSeek API Key。"
echo "注意：不是 Claude Key，不是 Anthropic Key，不是 DeepSeek 网页聊天 token。"
echo "如果你还没有 DeepSeek API Key，请先去 DeepSeek 开放平台创建。"
echo
read -r "?DeepSeek API Key: " DEEPSEEK_API_KEY
echo
if [[ -z "${DEEPSEEK_API_KEY}" ]]; then
  echo "没有填写 DeepSeek API Key，安装已停止。"
  echo "请重新双击 install.command，并粘贴 DeepSeek API Key。"
  echo
  read -k 1 "?按任意键退出..."
  exit 1
fi

export DEEPSEEK_API_KEY
echo
echo "请选择运行方式："
echo
echo "1. 登录自启动（推荐）：Mac 登录后自动启动，不用每次手动打开"
echo "2. 只本次手动运行：不注册自启动；关闭窗口或重启 Mac 后，需要双击 start-once.command"
echo
read -r "?请输入 1 或 2，直接回车默认 1: " RUN_MODE
RUN_MODE="${RUN_MODE:-1}"
echo
if [[ "${RUN_MODE}" == "2" ]]; then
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

  echo "已选择：只本次手动运行。"
  echo
  echo "请保持这个窗口打开。关闭窗口后，本机转发代理也会停止。"
  echo "以后想再次使用，请双击 scripts/start-once.command。"
  echo
  echo "下一步：按 PDF 配置 Claude Desktop。"
  echo
  echo "正在启动本机转发代理..."
  echo
  exec "${NODE_BIN}" server.js
else
  ./scripts/install-launchd.sh
  echo
  echo "安装完成。已注册为 Mac 登录后自启动服务。"
  echo
  echo "下一步："
  echo "1. 打开 Claude Desktop -> Developer -> Configure Third-Party Inference"
  echo "2. Gateway base URL 填：http://127.0.0.1:8787/anthropic"
  echo "3. Gateway API key 填：dummy"
  echo "4. Gateway auth scheme 选 bearer"
  echo "5. Model list 填 claude-sonnet-4-6 和 claude-opus-4-6"
  echo "6. 点 Apply locally，然后完全重启 Claude Desktop"
fi
echo
read -k 1 "?按任意键退出..."
