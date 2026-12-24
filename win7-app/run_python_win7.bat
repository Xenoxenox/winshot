@echo off
chcp 65001 >nul
echo [WinShot7 Python] 正在检查依赖...
python -m pip install -r requirements.txt
echo [WinShot7 Python] 启动中...
python winshot7.py
pause
