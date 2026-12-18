# iOS 执行端（WebView 套壳骨架）

定位：iPhone 只做 Agent 执行端，大脑在 PS4 Garlic；界面复用 `pc/public` 这套网页。

## 结构

- `project.yml`：XcodeGen 工程定义（bundle id、iOS 16、Swift 5.0、免签名）。
- `Sources/LocalAgentIOS/App.swift`：App 入口。
- `Sources/LocalAgentIOS/ContentView.swift`：地址栏 + WebView 容器，地址存 `@AppStorage`。
- `Sources/LocalAgentIOS/AgentWebView.swift`：`UIViewRepresentable` 包 WKWebView，开启 JS。

## 构建说明

- 地址默认 `http://192.168.11.7:8787/`（PC 中控局域网地址），首屏可改。
- 工程用 XcodeGen 生成：`xcodegen generate`，再 `xcodebuild` 带 `CODE_SIGNING_ALLOWED=NO` 编译出未签名 IPA。
- GitHub Actions 在 macOS runner 出未签名 IPA；本人 Apple ID 侧载安装，免费 ID 7 天重签。
- 内网联调：手机与 PC 同一 Wi-Fi，或走 Tailscale。
