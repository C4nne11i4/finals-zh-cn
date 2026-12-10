@echo off
chcp 936 >nul
setlocal
cd /d "%~dp0"

set "APP_DIR=%LOCALAPPDATA%\Finals.id Companion App"
if not exist "%APP_DIR%\finals-companion.exe" (
    echo [!] 未找到客户端安装目录：
    echo     %APP_DIR%
    pause
    exit /b 1
)

echo [1/3] 检查汉化副本...
python "%~dp0patch-app.py"
if errorlevel 1 (
    echo [!] 生成副本失败，退出
    pause
    exit /b 1
)

echo [2/3] 拉起汉化守护（并注册开机自启）...
python "%~dp0install-autostart.py" --run

echo [3/3] 启动汉化副本...
start "" "%APP_DIR%\finals-companion.zhcn.exe"
exit /b 0
