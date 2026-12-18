# ps4-local-agent

**架构：PS4 上的 Garlic LLM 是唯一推理大脑；PC / iPhone / 安卓只做 Agent 执行端**——负责工具调用、长期记忆、界面、网页访问与 API 接入。三端不跑本地模型推理。

## 目录结构

```
ps4-local-agent/
├── pc/        # Windows 中控执行端（Node 零依赖，先打通）
├── ios/       # iPhone 执行端（待开工，WKWebView 套壳）
├── android/   # 安卓执行端（待开工，原生 WebView 套壳）
└── .github/workflows/   # GitHub Actions 免费云端构建产物
```

## 现状

| 端 | 状态 | 说明 |
|---|---|---|
| PC（Windows） | 已连通实测 | 对话流式、工具调用闭环、长期记忆、网页抓取、通用 HTTP 调用、扫码接入页；详见 `pc/README.md` |
| iOS | 待开工 | 复用 `pc/public` 网页，WKWebView 套壳 |
| Android | 待开工 | 复用 `pc/public` 网页，原生 WebView 套壳 |

## 后端协议（三端共用）

- 大脑：OpenAI 兼容接口，`POST /v1/chat/completions`（支持 `stream`、`tools` / `tool_calls`、`role:tool` 回填）。
- 主控循环：组装系统提示 + 召回记忆 + 历史 → 请求大脑 → 有工具调用则本机执行并回填 → 再推理，直到纯文本，最多 8 轮。
- 记忆：JSON 文件持久化，按关键词召回；会话历史全量带上（大脑无状态）。

## 本地启动（PC）

见 [`pc/README.md`](pc/README.md)。
