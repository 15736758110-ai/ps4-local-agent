# iOS 执行端（待开工）

定位：iPhone 只做 Agent 执行端，大脑在 PS4 Garlic。

## 路线：网页 + WebView 套壳

- 界面直接复用 `pc/public` 这套网页（PC 中控托管），手机浏览器或 WebView 打开同一地址，不重写原生 UI。
- 套壳用原生 WebView（WKWebView）包一层：负责加载网页、扫码接入、全屏容器、必要的原生能力桥接。
- 接入 PC 中控地址（局域网 / Tailscale），手机不直连 PS4 推理。
- GitHub Actions 出未签名 IPA，本人 Apple ID 侧载安装。
