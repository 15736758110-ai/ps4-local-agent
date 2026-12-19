# Android 执行端（WebView 套壳骨架）

定位：安卓只做 Agent 执行端，大脑在 PS4 Garlic；界面复用 `pc/public` 这套网页。

## 结构

- `settings.gradle` / `build.gradle`：工程与插件版本（AGP 8.5.2、Kotlin 1.9.24）。
- `app/build.gradle`：应用模块，compileSdk 34、minSdk 24。
- `app/src/main/AndroidManifest.xml`：联网权限、明文流量、主 Activity。
- `app/src/main/java/com/localagent/MainActivity.kt`：WebView 容器，开启 JS 与 DOM 存储。

## 构建说明

- 地址默认 `http://192.168.11.7:8787/`（PC 中控局域网地址），存在 SharedPreferences `agent/base_url`。
- 构建：debug 出 APK；仓库不带 gradle wrapper，CI 由 setup-gradle 提供 Gradle 8.9 执行 `:app:assembleDebug`；GitHub Actions 在 ubuntu runner 用 Android SDK 出包。
- 内网联调：手机与 PC 同一 Wi-Fi，或走 Tailscale。
