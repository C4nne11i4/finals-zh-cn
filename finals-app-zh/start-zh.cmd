@echo off
setlocal
cd /d "%~dp0"

set "APP_DIR=%LOCALAPPDATA%\Finals.id Companion App"
if not exist "%APP_DIR%\finals-companion.exe" (
    echo [!] 未找到 finals.id Companion App 安装目录：
    echo     %APP_DIR%
    pause
    exit /b 1
)

rem 1) 生成或更新汉化副本（原件不动）
python "%~dp0patch-app.py"
if errorlevel 1 (
    echo [!] 生成副本失败，退出
    pause
    exit /b 1
)

rem 2) 后台启动注入器（无窗口）
where pythonw >nul 2>nul
if errorlevel 1 (
    start "" /min python "%~dp0inject.py"
) else (
    start "" pythonw "%~dp0inject.py"
)

rem 3) 启动汉化副本
start "" "%APP_DIR%\finals-companion.zhcn.exe"
exit /b 0
