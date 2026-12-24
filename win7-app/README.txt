WinShot7 — Windows 7 全局截图工具
================================

一、当前预置参数（已在 config.ini 中写入）
- 全局快捷键: Ctrl + Alt + A
- 默认输出目录: D:\Screenshots
- 命名模板: Shot_{yyyyMMdd}_{HHmmss}.png
- 剪贴板图片自动保存: 开启
- 哈希去重防重复保存: 开启

二、推荐方式：C# 原生编译（零依赖，无需安装 Visual Studio）
1. 确保 WinShot7.cs、build_win7.bat 和 config.ini 在同一目录。
2. 双击运行 build_win7.bat（脚本会自动调用 Windows 7 内置的 .NET 4.0 csc.exe）。
3. 生成的 WinShot7.exe 为单文件绿色程序，双击即可常驻系统托盘。

三、备选方式：Python 3.8 运行
1. Windows 7 最高支持 Python 3.8.10（安装时勾选 Add Python to PATH）。
2. 双击运行 run_python_win7.bat 安装 Pillow==9.5.0 并启动。

四、操作说明
- 按 Ctrl + Alt + A 或双击托盘图标：进入全屏冻结矩形裁剪模式。
- 拖动选区内部可移动位置，拖动外部可重新框选。
- 双击选区、按 Enter 或点击“保存并复制”确认截图。
- 按 Esc 或鼠标右键取消截图。
- 托盘右键可随时暂停/恢复剪贴板自动保存、打开或更改输出目录、修改快捷键、设置开机自启。
