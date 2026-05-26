#!/bin/zsh
cd "$(dirname "$0")/.."
clear
echo "Claude DeepSeek Bridge 卸载器"
echo
echo "开始卸载本地自启动服务..."
echo
./scripts/uninstall-launchd.sh
echo
echo "卸载完成。"
echo "如果 Claude Desktop 里还填着 127.0.0.1，请手动改回其他配置。"
echo
read -k 1 "?按任意键退出..."
