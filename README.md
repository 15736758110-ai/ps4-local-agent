# ps4-local-agent

**架构：PS4 上的 Garlic LLM 是唯一推理大脑；PC / iPhone / 安卓只做 Agent 执行端**——负责工具调用、长期记忆、界面、网页访问与 API 接入。三端不跑本地模型推理。

## 目录结构

```
ps4-local-agent/
├── pc/        # Windows 中控执行端（Node 零依赖，先打通）
├── ios/       # iPhone 执行端（WKWebView 套壳，XcodeGen 工程）
├── android/   # 安卓执行端（原生 WebView 套壳，Gradle 工程）
└── .github/workflows/   # GitHub Actions 免费云端构建产物
```

## 现状

| 端 | 状态 | 说明 |
|---|---|---|
| PC（Windows） | 已连通实测 | 对话流式、工具调用闭环、长期记忆、网页抓取、通用 HTTP 调用、扫码接入页；详见 `pc/README.md` |
| iOS | 骨架 + 编译流程就位 | 复用 `pc/public` 网页，WKWebView 套壳；Actions 出未签名 IPA |
| Android | 骨架 + 编译流程就位 | 复用 `pc/public` 网页，原生 WebView 套壳；Actions 出 debug APK |

## 云端构建（GitHub Actions）

| Workflow | 产物名 | 说明 |
|---|---|---|
| `build-pc.yml` | `local-agent-pc`（zip） | 打包 PC 端，排除记忆与日志 |
| `build-ios.yml` | `local-agent-ios`（IPA） | macOS runner，XcodeGen 生成工程后免签名编译，未签名 |
| `build-android.yml` | `local-agent-android`（APK） | Ubuntu runner，Gradle 出 debug 包 |

- iOS IPA 为**未签名**：需用本人 Apple ID 侧载（免费 ID 7 天重签），不能直接安装。
- 安卓 APK 为 **debug** 包，可直接安装到测试机。
- 三端均通过 PC 中控托管的网页接入，手机不直连 PS4 推理。

## 后端协议（三端共用）

- 大脑：OpenAI 兼容接口，`POST /v1/chat/completions`（支持 `stream`、`tools` / `tool_calls`、`role:tool` 回填）。
- 主控循环：组装系统提示 + 召回记忆 + 历史 → 请求大脑 → 有工具调用则本机执行并回填 → 再推理，直到纯文本，最多 8 轮。
- 记忆：JSON 文件持久化，按关键词召回；会话历史全量带上（大脑无状态）。

## 本地启动（PC）

见 [`pc/README.md`](pc/README.md)。
