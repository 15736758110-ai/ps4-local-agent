@echo off
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node 18+ 后重试。
  pause
  exit /b 1
)

rem 后台启动本地 Agent 服务
start "" /min node server.js

rem 等待服务起来后打开浏览器
timeout /t 1 /nobreak >nul
start "" http://127.0.0.1:8787

echo 已启动，浏览器即将打开 http://127.0.0.1:8787
echo 关闭本窗口不影响后台服务；要停止服务请在任务管理器结束 node 进程。
