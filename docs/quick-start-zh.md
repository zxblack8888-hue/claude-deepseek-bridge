# Claude DeepSeek Bridge 买家快速开始

这个小工具用于解决 Claude Desktop 第三方推理里不能直接填写 DeepSeek 模型名的问题。

Claude Desktop 仍然使用它认可的 Claude 模型名，本工具在本机把模型名转换为 DeepSeek 模型名，再转发到 DeepSeek API。

重要：本工具只支持 macOS / Mac，不支持 Windows。

本工具的本质是在你的 Mac 本机运行一个转发代理。你可以选择“登录自启动”，也可以选择“只本次手动运行”。

如果你是第一次使用，建议先打开同目录里的：

```text
Claude-DeepSeek-Bridge-Mac-Guide.pdf
```

PDF 里每一步都有图，适合完全按图操作。

## 你需要准备

- macOS
- Claude Desktop
- DeepSeek API Key

DeepSeek API Key 需要从 DeepSeek 开放平台创建。网页聊天账号的登录 token 不能用。

默认你还没有安装 Node.js，下面会从安装 Node.js 开始。

## 第一步：安装 Node.js

1. 打开：

```text
https://nodejs.org/
```

2. 下载 LTS 版本。
3. 打开下载好的安装包。
4. 一路点“继续 / 安装”。
5. 安装完成后继续下一步。

## 第二步：安装本工具

最简单方式：

```text
双击 scripts/install.command
```

安装过程中会出现：

```text
DeepSeek API Key:
```

请在这里粘贴你的 DeepSeek API Key。

这里才是真正填写 DeepSeek API Key 的地方。

不要填：

```text
Claude Key
Anthropic Key
DeepSeek 网页聊天 token
```

只填 DeepSeek 开放平台生成的 API Key。

随后安装器会让你选择运行方式：

```text
1. 登录自启动（推荐）
2. 只本次手动运行
```

选择 `1`：会注册为 macOS 登录后自启动服务，之后不用每次手动启动。

选择 `2`：不会注册自启动。本次会直接启动代理；关闭窗口或重启 Mac 后会停止。下次使用前需要双击：

```text
scripts/start-once.command
```

如果 macOS 提示无法打开：

```text
右键 install.command -> 打开 -> 再点打开
```

如果提示找不到 Node.js，请先安装 Node.js 18 或更新版本：

```text
https://nodejs.org/
```

安装后重新双击 `install.command`。

高级用户也可以用终端安装：

打开终端，进入工具目录：

```zsh
cd 工具所在目录
```

安装开机自启动服务：

```zsh
./scripts/install-launchd.sh
```

看到 `Installed and started` 就表示安装成功。

## 第三步：Claude Desktop 配置

### 1. 打开开发者模式

打开 Claude Desktop 后，先启用开发者模式：

```text
Help / 帮助
-> Troubleshooting / 故障排除
-> Enable Developer Mode / 启用开发者模式
```

启用后，完全退出 Claude Desktop，再重新打开。

### 2. 打开第三方推理配置

重新打开 Claude Desktop 后，进入：

```text
Developer -> Configure Third-Party Inference
```

### 3. 填写 Gateway

填写：

```text
Gateway base URL: http://127.0.0.1:8787/anthropic
Gateway API key: dummy
Gateway auth scheme: bearer
Model discovery: 开或关都可以
```

注意：Claude Desktop 里的 `Gateway API key` 这里只填 `dummy`。

真实 DeepSeek API Key 已经在双击 `install.command` 时写入本机代理服务。不要在 Claude Desktop 里填真实 key，避免混淆。

### 4. 填写模型列表

模型列表建议：

```text
claude-sonnet-4-6
claude-opus-4-6
```

### 5. 应用配置

点 `Apply locally`，完全退出 Claude Desktop 后重新打开。

如果配置页右上角有 Profile 下拉框，请确认你修改的是正在使用的那个 Profile。

## 模型映射

默认映射：

```text
claude-sonnet-4-6 -> deepseek-v4-flash
claude-opus-4-6   -> deepseek-v4-pro[1m]
claude-3-5-haiku  -> deepseek-v4-flash
```

建议把 `claude-sonnet-4-6` 放第一位，速度更快。

## 关于缓存命中

工具默认会做两件事，尽量减少无意义的缓存波动：

```text
1. 不把 cache-control / pragma / expires 这类 HTTP 缓存头转发给 DeepSeek。
2. 非图片请求里没有 metadata.user_id 时，自动补一个稳定的 user_id。
```

这只是优化，不是保证每次都命中缓存。DeepSeek 的缓存命中还取决于前面的请求内容是否一致；如果 Claude Desktop 每次发送的上下文、工具列表或系统提示发生变化，命中率仍然会下降。

注意：本工具不承诺稳定识图。Claude Desktop 会把图片发到本地桥接，但 DeepSeek 的 Anthropic 兼容接口不保证处理图片；需要看图请走 DeepSeek 官方 vision/OpenAI 兼容入口。

## 检查是否运行

最简单方式：

```text
双击 scripts/status.command
```

如果看到 `ok: true`，说明本地代理正在运行。

高级用户也可以用终端检查：

```zsh
curl http://127.0.0.1:8787/health
```

如果返回 `ok: true`，说明本地代理正在运行。

## 卸载

```zsh
./scripts/uninstall-launchd.sh
```

如果你选择的是“只本次手动运行”，没有注册自启动服务，关闭手动启动窗口即可停止。

## 常见问题

### 401 Authentication Fails

这是 DeepSeek 拒绝 API Key。

请去 DeepSeek 开放平台重新生成 API Key，然后重新双击：

```text
scripts/install.command
```

安装时粘贴新的 DeepSeek API Key。

不要使用 Claude/Anthropic key，也不要使用 DeepSeek 网页聊天 token。

### 找不到 Node.js

请安装 Node.js 18 或更新版本：

```text
https://nodejs.org/
```

安装完成后重新双击 `scripts/install.command`。

### macOS 提示无法打开 install.command

这是 macOS 的安全提示。请右键 `install.command`，选择“打开”，再点“打开”。

### 端口被占用

如果你手动运行过 `npm start`，先按 `Ctrl+C` 停掉，再安装自启动服务。

### Claude Desktop 没反应

确认点过 `Apply locally`，并且完全退出 Claude Desktop 后重新打开。

## 说明

本工具不是 Claude、Anthropic 或 DeepSeek 官方产品。使用者需要自行准备合法可用的 DeepSeek API Key，并自行承担 API 调用费用。
