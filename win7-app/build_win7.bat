@echo off
setlocal
chcp 65001 >nul
echo [WinShot7] 正在查找 Windows 7 内置 .NET Framework 4.0 C# 编译器...

set "CSC="
if exist "%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" (
    set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
) else if exist "%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe" (
    set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
)

if "%CSC%"=="" (
    echo [错误] 未找到 .NET Framework 4.0 csc.exe，请先安装 .NET Framework 4.0 或更高版本。
    pause
    exit /b 1
)

echo [WinShot7] 使用编译器: %CSC%
"%CSC%" /nologo /target:winexe /optimize+ /utf8output ^
    /reference:System.dll ^
    /reference:System.Drawing.dll ^
    /reference:System.Windows.Forms.dll ^
    /out:WinShot7.exe WinShot7.cs

if errorlevel 1 (
    echo [错误] 编译失败，请检查 WinShot7.cs 是否有语法问题。
    pause
    exit /b 1
)

echo.
echo [成功] 已生成单文件程序: WinShot7.exe
echo 双击即可运行，程序将驻留在系统托盘并自动读取 config.ini。
pause
