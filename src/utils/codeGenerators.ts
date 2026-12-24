import { GeneratedFile, WinShotConfig } from '../types/config';
import { formatHotkey, hotkeyToVkCode } from './format';

function escapeCSharpString(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function escapePythonString(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function generateConfigIni(config: WinShotConfig): string {
  return `; WinShot7 配置文件 (Windows 7 全局截图工具)
; 修改后重启程序生效；在托盘菜单更改输出目录时会自动回写本文件。

[General]
OutputDir=${config.outputDir}
FilenameTemplate=${config.filenameTemplate}
Format=${config.format}
JpegQuality=${config.jpegQuality}
SaveCaptureToDisk=${config.saveCaptureToDisk ? '1' : '0'}
AutoCopyToClipboard=${config.autoCopyToClipboard ? '1' : '0'}
ClipboardAutoSave=${config.clipboardAutoSave ? '1' : '0'}
DeduplicateByHash=${config.deduplicateByHash ? '1' : '0'}
ShowBalloonTip=${config.showBalloonTip ? '1' : '0'}
PlaySound=${config.playSound ? '1' : '0'}
StartWithWindows=${config.startWithWindows ? '1' : '0'}
IncludeCursor=${config.includeCursor ? '1' : '0'}

[Hotkey]
Ctrl=${config.hotkey.ctrl ? '1' : '0'}
Alt=${config.hotkey.alt ? '1' : '0'}
Shift=${config.hotkey.shift ? '1' : '0'}
Win=${config.hotkey.win ? '1' : '0'}
Key=${config.hotkey.key.toUpperCase()}
`;
}

export function generateCSharpSource(config: WinShotConfig): string {
  const escDir = escapeCSharpString(config.outputDir);
  const escTpl = escapeCSharpString(config.filenameTemplate);
  const escKey = escapeCSharpString(config.hotkey.key.toUpperCase());
  const hkDisplay = formatHotkey(config.hotkey);

  return `// WinShot7.cs — Windows 7 全局截图工具 (纯 C# 4.0 / .NET Framework 4.0)
// 零第三方依赖，可直接使用 Win 7 内置 csc.exe 编译生成单文件 WinShot7.exe。
// 默认全局快捷键: ${hkDisplay}
// 特性: 全局热键唤起 · 多屏 DPI 矩形裁剪 · 实时放大镜 · 输出目录记忆 · 剪贴板图片自动保存(SHA-256去重)

using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Media;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace WinShot7
{
    static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        private static Mutex singleInstanceMutex;

        [STAThread]
        static void Main()
        {
            bool createdNew;
            singleInstanceMutex = new Mutex(true, "Local\\\\WinShot7_GlobalScreenshot_SingleInstance", out createdNew);
            if (!createdNew)
            {
                MessageBox.Show("WinShot7 已在系统托盘运行中。", "WinShot7", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }

            try
            {
                // 适配 Windows 7 高 DPI 缩放，防止截图区域偏移
                SetProcessDPIAware();
            }
            catch
            {
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new TrayHostForm());
        }
    }

    public class AppConfig
    {
        public string OutputDir = "${escDir}";
        public string FilenameTemplate = "${escTpl}";
        public string Format = "${config.format}";
        public int JpegQuality = ${config.jpegQuality};
        public bool SaveCaptureToDisk = ${config.saveCaptureToDisk ? 'true' : 'false'};
        public bool AutoCopyToClipboard = ${config.autoCopyToClipboard ? 'true' : 'false'};
        public bool ClipboardAutoSave = ${config.clipboardAutoSave ? 'true' : 'false'};
        public bool DeduplicateByHash = ${config.deduplicateByHash ? 'true' : 'false'};
        public bool ShowBalloonTip = ${config.showBalloonTip ? 'true' : 'false'};
        public bool PlaySound = ${config.playSound ? 'true' : 'false'};
        public bool StartWithWindows = ${config.startWithWindows ? 'true' : 'false'};
        public bool IncludeCursor = ${config.includeCursor ? 'true' : 'false'};

        public bool HotkeyCtrl = ${config.hotkey.ctrl ? 'true' : 'false'};
        public bool HotkeyAlt = ${config.hotkey.alt ? 'true' : 'false'};
        public bool HotkeyShift = ${config.hotkey.shift ? 'true' : 'false'};
        public bool HotkeyWin = ${config.hotkey.win ? 'true' : 'false'};
        public string HotkeyKey = "${escKey}";

        public static string GetConfigPath()
        {
            string exeDir = AppDomain.CurrentDomain.BaseDirectory;
            string localPath = Path.Combine(exeDir, "config.ini");
            try
            {
                string probe = Path.Combine(exeDir, ".winshot7_write_test");
                File.WriteAllText(probe, "1");
                File.Delete(probe);
                return localPath;
            }
            catch
            {
                string appData = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                    "WinShot7"
                );
                if (!Directory.Exists(appData)) Directory.CreateDirectory(appData);
                return Path.Combine(appData, "config.ini");
            }
        }

        public static string ExpandOutputDir(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyPictures), "WinShot7");
            return Environment.ExpandEnvironmentVariables(raw.Trim());
        }

        public static AppConfig Load()
        {
            AppConfig cfg = new AppConfig();
            string path = GetConfigPath();
            if (!File.Exists(path))
            {
                cfg.Save();
                return cfg;
            }

            try
            {
                string section = "";
                string[] lines = File.ReadAllLines(path, Encoding.UTF8);
                foreach (string rawLine in lines)
                {
                    string line = rawLine.Trim();
                    if (line.Length == 0 || line.StartsWith(";") || line.StartsWith("#")) continue;
                    if (line.StartsWith("[") && line.EndsWith("]"))
                    {
                        section = line.Substring(1, line.Length - 2).Trim();
                        continue;
                    }
                    int eq = line.IndexOf('=');
                    if (eq <= 0) continue;
                    string k = line.Substring(0, eq).Trim();
                    string v = line.Substring(eq + 1).Trim();

                    if (string.Equals(section, "General", StringComparison.OrdinalIgnoreCase))
                    {
                        if (k == "OutputDir") cfg.OutputDir = v;
                        else if (k == "FilenameTemplate") cfg.FilenameTemplate = v;
                        else if (k == "Format") cfg.Format = v.ToLowerInvariant();
                        else if (k == "JpegQuality")
                        {
                            int q;
                            if (int.TryParse(v, out q)) cfg.JpegQuality = Math.Max(10, Math.Min(100, q));
                        }
                        else if (k == "SaveCaptureToDisk") cfg.SaveCaptureToDisk = v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase);
                        else if (k == "AutoCopyToClipboard") cfg.AutoCopyToClipboard = v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase);
                        else if (k == "ClipboardAutoSave") cfg.ClipboardAutoSave = v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase);
                        else if (k == "DeduplicateByHash") cfg.DeduplicateByHash = v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase);
                        else if (k == "ShowBalloonTip") cfg.ShowBalloonTip = v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase);
                        else if (k == "PlaySound") cfg.PlaySound = v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase);
                        else if (k == "StartWithWindows") cfg.StartWithWindows = v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase);
                        else if (k == "IncludeCursor") cfg.IncludeCursor = v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase);
                    }
                    else if (string.Equals(section, "Hotkey", StringComparison.OrdinalIgnoreCase))
                    {
                        if (k == "Ctrl") cfg.HotkeyCtrl = v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase);
                        else if (k == "Alt") cfg.HotkeyAlt = v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase);
                        else if (k == "Shift") cfg.HotkeyShift = v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase);
                        else if (k == "Win") cfg.HotkeyWin = v == "1" || v.Equals("true", StringComparison.OrdinalIgnoreCase);
                        else if (k == "Key") cfg.HotkeyKey = v.ToUpperInvariant();
                    }
                }
            }
            catch
            {
            }
            return cfg;
        }

        public void Save()
        {
            try
            {
                StringBuilder sb = new StringBuilder();
                sb.AppendLine("; WinShot7 配置文件");
                sb.AppendLine("[General]");
                sb.AppendLine("OutputDir=" + OutputDir);
                sb.AppendLine("FilenameTemplate=" + FilenameTemplate);
                sb.AppendLine("Format=" + Format);
                sb.AppendLine("JpegQuality=" + JpegQuality);
                sb.AppendLine("SaveCaptureToDisk=" + (SaveCaptureToDisk ? "1" : "0"));
                sb.AppendLine("AutoCopyToClipboard=" + (AutoCopyToClipboard ? "1" : "0"));
                sb.AppendLine("ClipboardAutoSave=" + (ClipboardAutoSave ? "1" : "0"));
                sb.AppendLine("DeduplicateByHash=" + (DeduplicateByHash ? "1" : "0"));
                sb.AppendLine("ShowBalloonTip=" + (ShowBalloonTip ? "1" : "0"));
                sb.AppendLine("PlaySound=" + (PlaySound ? "1" : "0"));
                sb.AppendLine("StartWithWindows=" + (StartWithWindows ? "1" : "0"));
                sb.AppendLine("IncludeCursor=" + (IncludeCursor ? "1" : "0"));
                sb.AppendLine();
                sb.AppendLine("[Hotkey]");
                sb.AppendLine("Ctrl=" + (HotkeyCtrl ? "1" : "0"));
                sb.AppendLine("Alt=" + (HotkeyAlt ? "1" : "0"));
                sb.AppendLine("Shift=" + (HotkeyShift ? "1" : "0"));
                sb.AppendLine("Win=" + (HotkeyWin ? "1" : "0"));
                sb.AppendLine("Key=" + HotkeyKey);
                File.WriteAllText(GetConfigPath(), sb.ToString(), new UTF8Encoding(false));
            }
            catch
            {
            }
        }

        public string GetHotkeyDisplay()
        {
            List<string> parts = new List<string>();
            if (HotkeyCtrl) parts.Add("Ctrl");
            if (HotkeyAlt) parts.Add("Alt");
            if (HotkeyShift) parts.Add("Shift");
            if (HotkeyWin) parts.Add("Win");
            parts.Add(HotkeyKey);
            return string.Join(" + ", parts.ToArray());
        }

        public uint GetModifiers()
        {
            uint m = 0x4000; // MOD_NOREPEAT (Win 7+)
            if (HotkeyAlt) m |= 0x0001;
            if (HotkeyCtrl) m |= 0x0002;
            if (HotkeyShift) m |= 0x0004;
            if (HotkeyWin) m |= 0x0008;
            return m;
        }

        public uint GetVirtualKey()
        {
            string k = (HotkeyKey ?? "A").Trim().ToUpperInvariant();
            if (k.Length == 1 && ((k[0] >= 'A' && k[0] <= 'Z') || (k[0] >= '0' && k[0] <= '9')))
            {
                return (uint)k[0];
            }
            if (k.StartsWith("F"))
            {
                int fNum;
                if (int.TryParse(k.Substring(1), out fNum) && fNum >= 1 && fNum <= 12)
                {
                    return (uint)(0x6F + fNum);
                }
            }
            if (k == "PRINTSCREEN" || k == "PRTSC") return 0x2C;
            if (k == "INSERT") return 0x2D;
            if (k == "PAUSE") return 0x13;
            if (k == "SPACE") return 0x20;
            if (k == "HOME") return 0x24;
            if (k == "END") return 0x23;
            return 0x41; // 'A'
        }
    }

    public class TrayHostForm : Form
    {
        private const int WM_HOTKEY = 0x0312;
        private const int WM_CLIPBOARDUPDATE = 0x031D;
        private const int HOTKEY_ID = 9007;

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool UnregisterHotKey(IntPtr hWnd, int id);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool AddClipboardFormatListener(IntPtr hwnd);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool RemoveClipboardFormatListener(IntPtr hwnd);

        [DllImport("user32.dll")]
        private static extern bool DrawIcon(IntPtr hdc, int x, int y, IntPtr hIcon);

        [DllImport("user32.dll")]
        private static extern bool GetCursorInfo(out CURSORINFO pci);

        [StructLayout(LayoutKind.Sequential)]
        private struct POINT { public int x; public int y; }

        [StructLayout(LayoutKind.Sequential)]
        private struct CURSORINFO
        {
            public int cbSize;
            public int flags;
            public IntPtr hCursor;
            public POINT ptScreenPos;
        }

        private AppConfig config;
        private NotifyIcon trayIcon;
        private ToolStripMenuItem menuClipboardAutoSave;
        private ToolStripMenuItem menuAutoStart;
        private ToolStripMenuItem menuDirDisplay;
        private bool isCapturing = false;
        private bool suppressNextClipboard = false;
        private string lastSavedHash = "";
        private int sequenceNumber = 1;
        private System.Windows.Forms.Timer clipboardDebounceTimer;

        public TrayHostForm()
        {
            this.config = AppConfig.Load();
            ApplyStartupRegistry(this.config.StartWithWindows);

            this.ShowInTaskbar = false;
            this.WindowState = FormWindowState.Minimized;
            this.FormBorderStyle = FormBorderStyle.FixedToolWindow;
            this.Opacity = 0;

            clipboardDebounceTimer = new System.Windows.Forms.Timer();
            clipboardDebounceTimer.Interval = 220;
            clipboardDebounceTimer.Tick += delegate
            {
                clipboardDebounceTimer.Stop();
                TryAutoSaveClipboardImage();
            };

            BuildTrayMenu();
            EnsureOutputDir();
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            AddClipboardFormatListener(this.Handle);
            RegisterConfiguredHotkey();
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            this.Hide();
            if (config.ShowBalloonTip)
            {
                trayIcon.ShowBalloonTip(
                    2500,
                    "WinShot7 已就绪",
                    string.Format("按 {0} 唤起矩形截图；保存目录：{1}", config.GetHotkeyDisplay(), AppConfig.ExpandOutputDir(config.OutputDir)),
                    ToolTipIcon.Info
                );
            }
        }

        private void BuildTrayMenu()
        {
            ContextMenuStrip menu = new ContextMenuStrip();

            ToolStripMenuItem captureItem = new ToolStripMenuItem(string.Format("立即截图 ({0})", config.GetHotkeyDisplay()));
            captureItem.Font = new Font(captureItem.Font, FontStyle.Bold);
            captureItem.Click += delegate { StartCapture(); };
            menu.Items.Add(captureItem);

            menu.Items.Add(new ToolStripSeparator());

            menuClipboardAutoSave = new ToolStripMenuItem("剪贴板图片自动保存");
            menuClipboardAutoSave.Checked = config.ClipboardAutoSave;
            menuClipboardAutoSave.Click += delegate
            {
                config.ClipboardAutoSave = !config.ClipboardAutoSave;
                menuClipboardAutoSave.Checked = config.ClipboardAutoSave;
                config.Save();
            };
            menu.Items.Add(menuClipboardAutoSave);

            menuDirDisplay = new ToolStripMenuItem("打开输出目录");
            menuDirDisplay.Click += delegate { OpenOutputDir(); };
            menu.Items.Add(menuDirDisplay);

            ToolStripMenuItem changeDirItem = new ToolStripMenuItem("更改输出目录...");
            changeDirItem.Click += delegate { ChooseOutputDir(); };
            menu.Items.Add(changeDirItem);

            ToolStripMenuItem hotkeyItem = new ToolStripMenuItem("设置快捷键...");
            hotkeyItem.Click += delegate { ShowHotkeyDialog(); };
            menu.Items.Add(hotkeyItem);

            menu.Items.Add(new ToolStripSeparator());

            menuAutoStart = new ToolStripMenuItem("开机自动启动");
            menuAutoStart.Checked = config.StartWithWindows;
            menuAutoStart.Click += delegate
            {
                config.StartWithWindows = !config.StartWithWindows;
                menuAutoStart.Checked = config.StartWithWindows;
                ApplyStartupRegistry(config.StartWithWindows);
                config.Save();
            };
            menu.Items.Add(menuAutoStart);

            ToolStripMenuItem openConfigItem = new ToolStripMenuItem("编辑 config.ini");
            openConfigItem.Click += delegate
            {
                try { System.Diagnostics.Process.Start("notepad.exe", AppConfig.GetConfigPath()); } catch { }
            };
            menu.Items.Add(openConfigItem);

            menu.Items.Add(new ToolStripSeparator());

            ToolStripMenuItem exitItem = new ToolStripMenuItem("退出 WinShot7");
            exitItem.Click += delegate { Application.Exit(); };
            menu.Items.Add(exitItem);

            trayIcon = new NotifyIcon();
            trayIcon.Icon = CreateTrayIcon();
            trayIcon.Text = "WinShot7 - " + config.GetHotkeyDisplay();
            trayIcon.ContextMenuStrip = menu;
            trayIcon.Visible = true;
            trayIcon.DoubleClick += delegate { StartCapture(); };
        }

        private Icon CreateTrayIcon()
        {
            Bitmap bmp = new Bitmap(16, 16);
            using (Graphics g = Graphics.FromImage(bmp))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.Clear(Color.FromArgb(0, 99, 177));
                using (Pen p = new Pen(Color.White, 1.5f))
                {
                    g.DrawRectangle(p, 3, 3, 9, 9);
                    g.DrawLine(p, 1, 5, 3, 5);
                    g.DrawLine(p, 5, 1, 5, 3);
                    g.DrawLine(p, 12, 10, 14, 10);
                    g.DrawLine(p, 10, 12, 10, 14);
                }
            }
            return Icon.FromHandle(bmp.GetHicon());
        }

        private void RegisterConfiguredHotkey()
        {
            UnregisterHotKey(this.Handle, HOTKEY_ID);
            bool ok = RegisterHotKey(this.Handle, HOTKEY_ID, config.GetModifiers(), config.GetVirtualKey());
            if (!ok && trayIcon != null)
            {
                trayIcon.ShowBalloonTip(
                    3500,
                    "快捷键注册失败",
                    string.Format("{0} 可能已被其他程序占用，请在托盘菜单中更改快捷键。", config.GetHotkeyDisplay()),
                    ToolTipIcon.Warning
                );
            }
            if (trayIcon != null) trayIcon.Text = "WinShot7 - " + config.GetHotkeyDisplay();
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == WM_HOTKEY && m.WParam.ToInt32() == HOTKEY_ID)
            {
                StartCapture();
            }
            else if (m.Msg == WM_CLIPBOARDUPDATE)
            {
                if (config.ClipboardAutoSave && !isCapturing)
                {
                    if (suppressNextClipboard)
                    {
                        suppressNextClipboard = false;
                    }
                    else
                    {
                        clipboardDebounceTimer.Stop();
                        clipboardDebounceTimer.Start();
                    }
                }
            }
            base.WndProc(ref m);
        }

        private void EnsureOutputDir()
        {
            try
            {
                string dir = AppConfig.ExpandOutputDir(config.OutputDir);
                if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
            }
            catch
            {
            }
        }

        private void OpenOutputDir()
        {
            try
            {
                string dir = AppConfig.ExpandOutputDir(config.OutputDir);
                if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
                System.Diagnostics.Process.Start("explorer.exe", dir);
            }
            catch (Exception ex)
            {
                MessageBox.Show("无法打开输出目录: " + ex.Message, "WinShot7", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private void ChooseOutputDir()
        {
            using (FolderBrowserDialog dlg = new FolderBrowserDialog())
            {
                dlg.Description = "选择 WinShot7 截图与剪贴板图片默认保存目录";
                dlg.SelectedPath = AppConfig.ExpandOutputDir(config.OutputDir);
                dlg.ShowNewFolderButton = true;
                if (dlg.ShowDialog() == DialogResult.OK && !string.IsNullOrEmpty(dlg.SelectedPath))
                {
                    config.OutputDir = dlg.SelectedPath;
                    config.Save();
                    if (config.ShowBalloonTip)
                    {
                        trayIcon.ShowBalloonTip(2000, "输出目录已记住", config.OutputDir, ToolTipIcon.Info);
                    }
                }
            }
        }

        private void ShowHotkeyDialog()
        {
            using (HotkeyDialog dlg = new HotkeyDialog(config))
            {
                if (dlg.ShowDialog() == DialogResult.OK)
                {
                    config.HotkeyCtrl = dlg.Ctrl;
                    config.HotkeyAlt = dlg.Alt;
                    config.HotkeyShift = dlg.Shift;
                    config.HotkeyWin = dlg.Win;
                    config.HotkeyKey = dlg.KeyName;
                    config.Save();
                    RegisterConfiguredHotkey();
                }
            }
        }

        private void ApplyStartupRegistry(bool enable)
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey("SOFTWARE\\\\Microsoft\\\\Windows\\\\CurrentVersion\\\\Run", true))
                {
                    if (key == null) return;
                    if (enable)
                    {
                        key.SetValue("WinShot7", "\\"" + Application.ExecutablePath + "\\"");
                    }
                    else
                    {
                        key.DeleteValue("WinShot7", false);
                    }
                }
            }
            catch
            {
            }
        }

        private void StartCapture()
        {
            if (isCapturing) return;
            isCapturing = true;

            try
            {
                Rectangle bounds = SystemInformation.VirtualScreen;
                Bitmap screenBmp = new Bitmap(bounds.Width, bounds.Height, PixelFormat.Format32bppArgb);
                using (Graphics g = Graphics.FromImage(screenBmp))
                {
                    g.CopyFromScreen(bounds.Left, bounds.Top, 0, 0, bounds.Size, CopyPixelOperation.SourceCopy);
                    if (config.IncludeCursor)
                    {
                        CURSORINFO pci;
                        pci.cbSize = Marshal.SizeOf(typeof(CURSORINFO));
                        if (GetCursorInfo(out pci) && pci.flags == 1)
                        {
                            DrawIcon(g.GetHdc(), pci.ptScreenPos.x - bounds.Left, pci.ptScreenPos.y - bounds.Top, pci.hCursor);
                            g.ReleaseHdc();
                        }
                    }
                }

                using (OverlayForm overlay = new OverlayForm(screenBmp, bounds))
                {
                    DialogResult result = overlay.ShowDialog();
                    if (result == DialogResult.OK && overlay.CapturedImage != null)
                    {
                        using (Bitmap cropped = overlay.CapturedImage)
                        {
                            bool shouldSave = overlay.SaveToDisk && config.SaveCaptureToDisk;
                            bool shouldCopy = overlay.CopyToClipboard || config.AutoCopyToClipboard;
                            string savedPath = null;

                            if (shouldSave)
                            {
                                savedPath = SaveBitmapToDisk(cropped, false);
                            }

                            if (shouldCopy)
                            {
                                CopyBitmapToClipboardSafe(cropped, true);
                            }

                            if (config.PlaySound)
                            {
                                try { SystemSounds.Asterisk.Play(); } catch { }
                            }

                            if (config.ShowBalloonTip)
                            {
                                string tip = savedPath != null
                                    ? string.Format("已保存至 {0}", savedPath)
                                    : "截图已复制到剪贴板";
                                trayIcon.ShowBalloonTip(2200, "截图完成", tip, ToolTipIcon.Info);
                            }
                        }
                    }
                }
                screenBmp.Dispose();
            }
            catch (Exception ex)
            {
                trayIcon.ShowBalloonTip(3000, "截图失败", ex.Message, ToolTipIcon.Error);
            }
            finally
            {
                isCapturing = false;
            }
        }

        private void TryAutoSaveClipboardImage()
        {
            for (int attempt = 0; attempt < 4; attempt++)
            {
                try
                {
                    if (!Clipboard.ContainsImage()) return;
                    using (Image clipImg = Clipboard.GetImage())
                    {
                        if (clipImg == null) return;
                        using (Bitmap bmp = new Bitmap(clipImg))
                        {
                            string hash = ComputeBitmapHash(bmp);
                            if (config.DeduplicateByHash && hash == lastSavedHash)
                            {
                                return;
                            }
                            string savedPath = SaveBitmapToDisk(bmp, true);
                            lastSavedHash = hash;
                            if (config.ShowBalloonTip && savedPath != null)
                            {
                                trayIcon.ShowBalloonTip(2000, "剪贴板图片已自动保存", savedPath, ToolTipIcon.Info);
                            }
                        }
                    }
                    return;
                }
                catch (ExternalException)
                {
                    // 剪贴板可能被其他进程短暂占用，短暂等待后重试
                    Thread.Sleep(80);
                }
                catch
                {
                    return;
                }
            }
        }

        private void CopyBitmapToClipboardSafe(Bitmap bmp, bool suppressListener)
        {
            for (int attempt = 0; attempt < 4; attempt++)
            {
                try
                {
                    if (suppressListener) suppressNextClipboard = true;
                    Clipboard.SetImage(bmp);
                    if (config.DeduplicateByHash)
                    {
                        lastSavedHash = ComputeBitmapHash(bmp);
                    }
                    return;
                }
                catch (ExternalException)
                {
                    Thread.Sleep(60);
                }
            }
        }

        private string SaveBitmapToDisk(Bitmap bmp, bool fromClipboard)
        {
            string dir = AppConfig.ExpandOutputDir(config.OutputDir);
            if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);

            string ext = (config.Format ?? "png").ToLowerInvariant();
            if (ext != "png" && ext != "jpg" && ext != "bmp") ext = "png";

            string baseName = BuildFilename(config.FilenameTemplate, fromClipboard);
            string fullPath = Path.Combine(dir, baseName + "." + ext);
            int dup = 1;
            while (File.Exists(fullPath))
            {
                fullPath = Path.Combine(dir, string.Format("{0}_{1}.{2}", baseName, dup, ext));
                dup++;
            }

            if (ext == "jpg")
            {
                ImageCodecInfo jpgEncoder = GetEncoder(ImageFormat.Jpeg);
                EncoderParameters encParams = new EncoderParameters(1);
                encParams.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, (long)config.JpegQuality);
                bmp.Save(fullPath, jpgEncoder, encParams);
            }
            else if (ext == "bmp")
            {
                bmp.Save(fullPath, ImageFormat.Bmp);
            }
            else
            {
                bmp.Save(fullPath, ImageFormat.Png);
            }

            sequenceNumber++;
            return fullPath;
        }

        private string BuildFilename(string template, bool fromClipboard)
        {
            DateTime now = DateTime.Now;
            string name = string.IsNullOrEmpty(template) ? "Shot_{yyyyMMdd}_{HHmmss}" : template;
            name = name.Replace("{yyyy}", now.ToString("yyyy"));
            name = name.Replace("{MM}", now.ToString("MM"));
            name = name.Replace("{dd}", now.ToString("dd"));
            name = name.Replace("{HH}", now.ToString("HH"));
            name = name.Replace("{mm}", now.ToString("mm"));
            name = name.Replace("{ss}", now.ToString("ss"));
            name = name.Replace("{seq}", sequenceNumber.ToString("000"));
            foreach (char c in Path.GetInvalidFileNameChars())
            {
                name = name.Replace(c, '_');
            }
            if (fromClipboard && name.IndexOf("clip", StringComparison.OrdinalIgnoreCase) < 0)
            {
                name = "Clip_" + name;
            }
            return name;
        }

        private string ComputeBitmapHash(Bitmap bmp)
        {
            using (MemoryStream ms = new MemoryStream())
            {
                bmp.Save(ms, ImageFormat.Png);
                using (SHA256 sha = SHA256.Create())
                {
                    byte[] hash = sha.ComputeHash(ms.ToArray());
                    StringBuilder sb = new StringBuilder();
                    for (int i = 0; i < hash.Length; i++) sb.Append(hash[i].ToString("X2"));
                    return sb.ToString();
                }
            }
        }

        private ImageCodecInfo GetEncoder(ImageFormat format)
        {
            ImageCodecInfo[] codecs = ImageCodecInfo.GetImageDecoders();
            foreach (ImageCodecInfo codec in codecs)
            {
                if (codec.FormatID == format.Guid) return codec;
            }
            return null;
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            try
            {
                UnregisterHotKey(this.Handle, HOTKEY_ID);
                RemoveClipboardFormatListener(this.Handle);
                if (trayIcon != null)
                {
                    trayIcon.Visible = false;
                    trayIcon.Dispose();
                }
            }
            catch
            {
            }
            base.OnFormClosing(e);
        }
    }

    public class OverlayForm : Form
    {
        private Bitmap screenBitmap;
        private Rectangle selection = Rectangle.Empty;
        private bool isDrawing = false;
        private bool isMoving = false;
        private Point dragStart;
        private Point mousePos;
        private Rectangle moveOrigin;

        public Bitmap CapturedImage { get; private set; }
        public bool SaveToDisk { get; private set; }
        public bool CopyToClipboard { get; private set; }

        private Button btnSave;
        private Button btnCopyOnly;
        private Button btnCancel;
        private Panel toolbar;

        public OverlayForm(Bitmap screenBmp, Rectangle virtualBounds)
        {
            this.screenBitmap = screenBmp;
            this.SaveToDisk = true;
            this.CopyToClipboard = true;

            this.FormBorderStyle = FormBorderStyle.None;
            this.StartPosition = FormStartPosition.Manual;
            this.Location = virtualBounds.Location;
            this.Size = virtualBounds.Size;
            this.TopMost = true;
            this.DoubleBuffered = true;
            this.KeyPreview = true;
            this.Cursor = Cursors.Cross;

            toolbar = new Panel();
            toolbar.Height = 34;
            toolbar.Width = 248;
            toolbar.BackColor = Color.FromArgb(24, 30, 38);
            toolbar.Visible = false;

            btnSave = MakeBtn("保存并复制", 0, 88, Color.FromArgb(0, 99, 177), Color.White);
            btnSave.Click += delegate { ConfirmCapture(true, true); };

            btnCopyOnly = MakeBtn("仅复制", 92, 74, Color.FromArgb(51, 65, 85), Color.White);
            btnCopyOnly.Click += delegate { ConfirmCapture(false, true); };

            btnCancel = MakeBtn("取消", 170, 74, Color.FromArgb(71, 85, 105), Color.White);
            btnCancel.Click += delegate { CancelCapture(); };

            toolbar.Controls.Add(btnSave);
            toolbar.Controls.Add(btnCopyOnly);
            toolbar.Controls.Add(btnCancel);
            this.Controls.Add(toolbar);
        }

        private Button MakeBtn(string text, int x, int w, Color bg, Color fg)
        {
            Button b = new Button();
            b.Text = text;
            b.Left = x + 2;
            b.Top = 3;
            b.Width = w;
            b.Height = 28;
            b.FlatStyle = FlatStyle.Flat;
            b.FlatAppearance.BorderSize = 0;
            b.BackColor = bg;
            b.ForeColor = fg;
            b.Font = new Font("Microsoft YaHei", 9f);
            b.Cursor = Cursors.Hand;
            return b;
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Right)
            {
                if (!selection.IsEmpty)
                {
                    selection = Rectangle.Empty;
                    toolbar.Visible = false;
                    this.Invalidate();
                }
                else
                {
                    CancelCapture();
                }
                return;
            }

            if (e.Button == MouseButtons.Left)
            {
                if (!selection.IsEmpty && selection.Contains(e.Location))
                {
                    isMoving = true;
                    dragStart = e.Location;
                    moveOrigin = selection;
                    toolbar.Visible = false;
                }
                else
                {
                    isDrawing = true;
                    dragStart = e.Location;
                    selection = Rectangle.Empty;
                    toolbar.Visible = false;
                }
                this.Invalidate();
            }
        }

        protected override void OnMouseMove(MouseEventArgs e)
        {
            mousePos = e.Location;
            if (isDrawing)
            {
                selection = NormalizeRect(dragStart, e.Location);
            }
            else if (isMoving)
            {
                int dx = e.X - dragStart.X;
                int dy = e.Y - dragStart.Y;
                int nx = Math.Max(0, Math.Min(this.Width - moveOrigin.Width, moveOrigin.X + dx));
                int ny = Math.Max(0, Math.Min(this.Height - moveOrigin.Height, moveOrigin.Y + dy));
                selection = new Rectangle(nx, ny, moveOrigin.Width, moveOrigin.Height);
            }
            this.Invalidate();
        }

        protected override void OnMouseUp(MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left)
            {
                isDrawing = false;
                isMoving = false;
                if (selection.Width > 3 && selection.Height > 3)
                {
                    PositionToolbar();
                }
                this.Invalidate();
            }
        }

        protected override void OnDoubleClick(EventArgs e)
        {
            if (selection.Width > 3 && selection.Height > 3)
            {
                ConfirmCapture(true, true);
            }
        }

        protected override void OnKeyDown(KeyEventArgs e)
        {
            if (e.KeyCode == Keys.Escape)
            {
                CancelCapture();
            }
            else if (e.KeyCode == Keys.Enter && selection.Width > 3 && selection.Height > 3)
            {
                ConfirmCapture(true, true);
            }
        }

        private void PositionToolbar()
        {
            int x = selection.Right - toolbar.Width;
            if (x < 6) x = selection.Left;
            int y = selection.Bottom + 8;
            if (y + toolbar.Height > this.Height - 4) y = selection.Top - toolbar.Height - 8;
            if (y < 4) y = selection.Top + 8;
            toolbar.Location = new Point(x, y);
            toolbar.Visible = true;
        }

        private void ConfirmCapture(bool saveToDisk, bool copyToClipboard)
        {
            if (selection.Width <= 0 || selection.Height <= 0) return;
            Rectangle clamped = Rectangle.Intersect(selection, new Rectangle(0, 0, screenBitmap.Width, screenBitmap.Height));
            if (clamped.Width <= 0 || clamped.Height <= 0) return;

            this.CapturedImage = screenBitmap.Clone(clamped, PixelFormat.Format32bppArgb);
            this.SaveToDisk = saveToDisk;
            this.CopyToClipboard = copyToClipboard;
            this.DialogResult = DialogResult.OK;
            this.Close();
        }

        private void CancelCapture()
        {
            this.DialogResult = DialogResult.Cancel;
            this.Close();
        }

        private Rectangle NormalizeRect(Point a, Point b)
        {
            return new Rectangle(
                Math.Min(a.X, b.X),
                Math.Min(a.Y, b.Y),
                Math.Abs(a.X - b.X),
                Math.Abs(a.Y - b.Y)
            );
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.DrawImage(screenBitmap, 0, 0);

            using (SolidBrush maskBrush = new SolidBrush(Color.FromArgb(120, 15, 23, 42)))
            {
                if (selection.Width > 0 && selection.Height > 0)
                {
                    Region region = new Region(new Rectangle(0, 0, this.Width, this.Height));
                    region.Exclude(selection);
                    g.FillRegion(maskBrush, region);
                    region.Dispose();

                    using (Pen borderPen = new Pen(Color.FromArgb(0, 120, 212), 2f))
                    {
                        g.DrawRectangle(borderPen, selection);
                    }

                    // 实时尺寸与坐标标签
                    string dim = string.Format("{0} x {1} px  ({2}, {3})", selection.Width, selection.Height, selection.X, selection.Y);
                    using (Font f = new Font("Consolas", 9.5f))
                    {
                        SizeF sz = g.MeasureString(dim, f);
                        int ty = selection.Top - (int)sz.Height - 10;
                        if (ty < 4) ty = selection.Top + 6;
                        Rectangle labelRect = new Rectangle(selection.Left, ty, (int)sz.Width + 14, (int)sz.Height + 4);
                        using (SolidBrush bg = new SolidBrush(Color.FromArgb(220, 15, 23, 42)))
                        {
                            g.FillRectangle(bg, labelRect);
                        }
                        g.DrawString(dim, f, Brushes.White, selection.Left + 7, ty + 2);
                    }
                }
                else
                {
                    g.FillRectangle(maskBrush, 0, 0, this.Width, this.Height);
                }
            }

            if (isDrawing || selection.IsEmpty)
            {
                DrawLoupe(g, mousePos);
            }
        }

        private void DrawLoupe(Graphics g, Point pt)
        {
            int size = 96;
            int srcRadius = 10;
            int lx = pt.X + 18;
            int ly = pt.Y + 18;
            if (lx + size > this.Width - 8) lx = pt.X - size - 18;
            if (ly + size + 24 > this.Height - 8) ly = pt.Y - size - 42;

            Rectangle src = new Rectangle(pt.X - srcRadius, pt.Y - srcRadius, srcRadius * 2, srcRadius * 2);
            Rectangle dst = new Rectangle(lx, ly, size, size);

            g.InterpolationMode = InterpolationMode.NearestNeighbor;
            g.PixelOffsetMode = PixelOffsetMode.Half;
            g.DrawImage(screenBitmap, dst, src, GraphicsUnit.Pixel);

            using (Pen cross = new Pen(Color.FromArgb(200, 0, 120, 212), 1f))
            {
                g.DrawLine(cross, lx + size / 2, ly, lx + size / 2, ly + size);
                g.DrawLine(cross, lx, ly + size / 2, lx + size, ly + size / 2);
            }
            using (Pen frame = new Pen(Color.White, 1.5f))
            {
                g.DrawRectangle(frame, dst);
            }

            Color c = Color.Black;
            if (pt.X >= 0 && pt.Y >= 0 && pt.X < screenBitmap.Width && pt.Y < screenBitmap.Height)
            {
                c = screenBitmap.GetPixel(pt.X, pt.Y);
            }
            string hex = string.Format("#{0:X2}{1:X2}{2:X2}", c.R, c.G, c.B);
            Rectangle infoRect = new Rectangle(lx, ly + size, size, 22);
            using (SolidBrush bg = new SolidBrush(Color.FromArgb(230, 15, 23, 42)))
            {
                g.FillRectangle(bg, infoRect);
            }
            using (Font f = new Font("Consolas", 8.5f))
            {
                g.DrawString(hex, f, Brushes.White, lx + 18, ly + size + 4);
            }
        }
    }

    public class HotkeyDialog : Form
    {
        public bool Ctrl { get; private set; }
        public bool Alt { get; private set; }
        public bool Shift { get; private set; }
        public bool Win { get; private set; }
        public string KeyName { get; private set; }

        private CheckBox chkCtrl, chkAlt, chkShift;
        private ComboBox cmbKey;

        public HotkeyDialog(AppConfig cfg)
        {
            this.Text = "设置全局截图快捷键";
            this.Size = new Size(320, 180);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.MinimizeBox = false;

            chkCtrl = new CheckBox() { Text = "Ctrl", Left = 20, Top = 24, Width = 60, Checked = cfg.HotkeyCtrl };
            chkAlt = new CheckBox() { Text = "Alt", Left = 90, Top = 24, Width = 60, Checked = cfg.HotkeyAlt };
            chkShift = new CheckBox() { Text = "Shift", Left = 160, Top = 24, Width = 60, Checked = cfg.HotkeyShift };

            Label lbl = new Label() { Text = "按键:", Left = 20, Top = 62, Width = 44 };
            cmbKey = new ComboBox() { Left = 68, Top = 58, Width = 210, DropDownStyle = ComboBoxStyle.DropDownList };
            string[] keys = { "A", "S", "Q", "Z", "X", "C", "D", "F1", "F2", "F3", "F4", "F9", "F10", "PrintScreen" };
            cmbKey.Items.AddRange(keys);
            cmbKey.SelectedItem = keys[0];
            for (int i = 0; i < keys.Length; i++)
            {
                if (keys[i].Equals(cfg.HotkeyKey, StringComparison.OrdinalIgnoreCase)) cmbKey.SelectedIndex = i;
            }

            Button btnOk = new Button() { Text = "保存", Left = 112, Top = 100, Width = 80, DialogResult = DialogResult.OK };
            Button btnCancel = new Button() { Text = "取消", Left = 198, Top = 100, Width = 80, DialogResult = DialogResult.Cancel };
            btnOk.Click += delegate
            {
                this.Ctrl = chkCtrl.Checked;
                this.Alt = chkAlt.Checked;
                this.Shift = chkShift.Checked;
                this.Win = false;
                this.KeyName = cmbKey.SelectedItem.ToString();
            };

            this.Controls.AddRange(new Control[] { chkCtrl, chkAlt, chkShift, lbl, cmbKey, btnOk, btnCancel });
            this.AcceptButton = btnOk;
            this.CancelButton = btnCancel;
        }
    }
}
`;
}

export function generateBuildBat(): string {
  return `@echo off
setlocal
chcp 65001 >nul
echo [WinShot7] 正在查找 Windows 7 内置 .NET Framework 4.0 C# 编译器...

set "CSC="
if exist "%WINDIR%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe" (
    set "CSC=%WINDIR%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"
) else if exist "%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe" (
    set "CSC=%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe"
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
`;
}

export function generatePythonSource(config: WinShotConfig): string {
  const escDir = escapePythonString(config.outputDir);
  const escTpl = escapePythonString(config.filenameTemplate);
  const hkDisplay = formatHotkey(config.hotkey);
  const vkHex = hotkeyToVkCode(config.hotkey.key);

  let modExpr = '0x4000';
  if (config.hotkey.alt) modExpr += ' | 0x0001';
  if (config.hotkey.ctrl) modExpr += ' | 0x0002';
  if (config.hotkey.shift) modExpr += ' | 0x0004';
  if (config.hotkey.win) modExpr += ' | 0x0008';

  return `# -*- coding: utf-8 -*-
"""
winshot7.py — Windows 7 轻量全局截图工具 (Python 3.8 兼容版)
默认快捷键: ${hkDisplay}
功能: Win32 全局热键唤起 · 矩形裁剪 · config.ini 输出目录记忆 · 剪贴板图片自动保存(去重)
"""

import os
import sys
import time
import hashlib
import configparser
import threading
import ctypes
from ctypes import wintypes
from datetime import datetime
import tkinter as tk
from PIL import ImageGrab, ImageTk

CONFIG_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "config.ini")
WM_HOTKEY = 0x0312
HOTKEY_ID = 1007

DEFAULT_OUTPUT_DIR = "${escDir}"
DEFAULT_TEMPLATE = "${escTpl}"
DEFAULT_FORMAT = "${config.format}"
DEFAULT_JPEG_QUALITY = ${config.jpegQuality}
AUTO_COPY = ${config.autoCopyToClipboard ? 'True' : 'False'}
CLIPBOARD_AUTO_SAVE = ${config.clipboardAutoSave ? 'True' : 'False'}
DEDUP_BY_HASH = ${config.deduplicateByHash ? 'True' : 'False'}
SAVE_TO_DISK = ${config.saveCaptureToDisk ? 'True' : 'False'}


def load_config():
    cfg = configparser.ConfigParser()
    if not os.path.exists(CONFIG_FILE):
        cfg["General"] = {
            "OutputDir": DEFAULT_OUTPUT_DIR,
            "FilenameTemplate": DEFAULT_TEMPLATE,
            "Format": DEFAULT_FORMAT,
            "JpegQuality": str(DEFAULT_JPEG_QUALITY),
            "SaveCaptureToDisk": "1" if SAVE_TO_DISK else "0",
            "AutoCopyToClipboard": "1" if AUTO_COPY else "0",
            "ClipboardAutoSave": "1" if CLIPBOARD_AUTO_SAVE else "0",
            "DeduplicateByHash": "1" if DEDUP_BY_HASH else "0",
        }
        with open(CONFIG_FILE, "w", encoding="utf-8") as f:
            cfg.write(f)
    else:
        cfg.read(CONFIG_FILE, encoding="utf-8")
    return cfg


def expand_dir(raw_dir):
    path = os.path.expandvars(raw_dir.strip())
    if not os.path.exists(path):
        os.makedirs(path, exist_ok=True)
    return path


def build_filename(template, ext, from_clipboard=False, seq=1):
    now = datetime.now()
    name = (
        template.replace("{yyyy}", now.strftime("%Y"))
        .replace("{MM}", now.strftime("%m"))
        .replace("{dd}", now.strftime("%d"))
        .replace("{HH}", now.strftime("%H"))
        .replace("{mm}", now.strftime("%M"))
        .replace("{ss}", now.strftime("%S"))
        .replace("{seq}", f"{seq:03d}")
    )
    if from_clipboard and "clip" not in name.lower():
        name = "Clip_" + name
    return f"{name}.{ext}"


def image_hash(img):
    return hashlib.sha256(img.tobytes()).hexdigest()


def save_image(img, cfg, from_clipboard=False, seq=1):
    out_dir = expand_dir(cfg.get("General", "OutputDir", fallback=DEFAULT_OUTPUT_DIR))
    tpl = cfg.get("General", "FilenameTemplate", fallback=DEFAULT_TEMPLATE)
    ext = cfg.get("General", "Format", fallback=DEFAULT_FORMAT).lower()
    if ext not in ("png", "jpg", "bmp"):
        ext = "png"
    full_path = os.path.join(out_dir, build_filename(tpl, ext, from_clipboard, seq))
    if ext == "jpg":
        quality = cfg.getint("General", "JpegQuality", fallback=DEFAULT_JPEG_QUALITY)
        img.convert("RGB").save(full_path, "JPEG", quality=quality)
    elif ext == "bmp":
        img.save(full_path, "BMP")
    else:
        img.save(full_path, "PNG")
    return full_path


class WinShotApp:
    def __init__(self):
        self.cfg = load_config()
        self.last_hash = ""
        self.seq = 1
        self.capturing = False
        self.root = tk.Tk()
        self.root.withdraw()

        # Windows 7 DPI 感知
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass

        threading.Thread(target=self.hotkey_loop, daemon=True).start()
        if self.cfg.getboolean("General", "ClipboardAutoSave", fallback=CLIPBOARD_AUTO_SAVE):
            threading.Thread(target=self.clipboard_loop, daemon=True).start()

        print(f"[WinShot7 Python] 已启动，按 ${hkDisplay} 开始截图；保存目录: {self.cfg.get('General', 'OutputDir', fallback=DEFAULT_OUTPUT_DIR)}")

    def hotkey_loop(self):
        user32 = ctypes.windll.user32
        mod = ${modExpr}
        vk = ${vkHex}
        if not user32.RegisterHotKey(None, HOTKEY_ID, mod, vk):
            print("[警告] 全局快捷键注册失败，可能已被占用。")
            return
        msg = wintypes.MSG()
        while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) != 0:
            if msg.message == WM_HOTKEY and msg.wParam == HOTKEY_ID:
                self.root.after(0, self.start_capture)
            user32.TranslateMessage(ctypes.byref(msg))
            user32.DispatchMessageW(ctypes.byref(msg))
        user32.UnregisterHotKey(None, HOTKEY_ID)

    def clipboard_loop(self):
        dedup = self.cfg.getboolean("General", "DeduplicateByHash", fallback=DEDUP_BY_HASH)
        while True:
            time.sleep(0.6)
            if self.capturing:
                continue
            try:
                img = ImageGrab.grabclipboard()
                if img is not None and hasattr(img, "size"):
                    h = image_hash(img)
                    if dedup and h == self.last_hash:
                        continue
                    path = save_image(img, self.cfg, from_clipboard=True, seq=self.seq)
                    self.seq += 1
                    self.last_hash = h
                    print(f"[剪贴板自动保存] {path}")
            except Exception:
                pass

    def start_capture(self):
        if self.capturing:
            return
        self.capturing = True
        full_img = ImageGrab.grab(all_screens=True) if sys.version_info >= (3, 8) else ImageGrab.grab()
        overlay = tk.Toplevel(self.root)
        overlay.attributes("-fullscreen", True)
        overlay.attributes("-topmost", True)
        overlay.config(cursor="cross")

        canvas = tk.Canvas(overlay, highlightthickness=0)
        canvas.pack(fill=tk.BOTH, expand=True)
        tk_img = ImageTk.PhotoImage(full_img)
        canvas.create_image(0, 0, anchor=tk.NW, image=tk_img)
        # 半透明遮罩提示
        canvas.image = tk_img

        state = {"x0": 0, "y0": 0, "rect": None, "label": None}

        def on_down(event):
            state["x0"], state["y0"] = event.x, event.y
            if state["rect"]:
                canvas.delete(state["rect"])
            if state["label"]:
                canvas.delete(state["label"])

        def on_move(event):
            if state["rect"]:
                canvas.delete(state["rect"])
            if state["label"]:
                canvas.delete(state["label"])
            state["rect"] = canvas.create_rectangle(
                state["x0"], state["y0"], event.x, event.y, outline="#0078D4", width=2
            )
            w = abs(event.x - state["x0"])
            h = abs(event.y - state["y0"])
            state["label"] = canvas.create_text(
                min(state["x0"], event.x) + 4,
                max(14, min(state["y0"], event.y) - 12),
                anchor=tk.SW,
                fill="#FFFFFF",
                font=("Consolas", 10, "bold"),
                text=f"{w} x {h} px",
            )

        def on_up(event):
            x1, x2 = sorted([state["x0"], event.x])
            y1, y2 = sorted([state["y0"], event.y])
            overlay.destroy()
            if x2 - x1 > 4 and y2 - y1 > 4:
                cropped = full_img.crop((x1, y1, x2, y2))
                if self.cfg.getboolean("General", "SaveCaptureToDisk", fallback=SAVE_TO_DISK):
                    path = save_image(cropped, self.cfg, from_clipboard=False, seq=self.seq)
                    self.seq += 1
                    print(f"[截图已保存] {path}")
                if self.cfg.getboolean("General", "DeduplicateByHash", fallback=DEDUP_BY_HASH):
                    self.last_hash = image_hash(cropped)
            self.capturing = False

        def on_cancel(event=None):
            overlay.destroy()
            self.capturing = False

        canvas.bind("<ButtonPress-1>", on_down)
        canvas.bind("<B1-Motion>", on_move)
        canvas.bind("<ButtonRelease-1>", on_up)
        canvas.bind("<Button-3>", on_cancel)
        overlay.bind("<Escape>", on_cancel)

    def run(self):
        self.root.mainloop()


if __name__ == "__main__":
    WinShotApp().run()
`;
}

export function generatePythonRunBat(): string {
  return `@echo off
chcp 65001 >nul
echo [WinShot7 Python] 正在检查依赖...
python -m pip install -r requirements.txt
echo [WinShot7 Python] 启动中...
python winshot7.py
pause
`;
}

export function generateRequirementsTxt(): string {
  return `# Windows 7 最后支持的 Python 为 3.8.10，Pillow 9.5.0 可稳定安装
Pillow==9.5.0
`;
}

export function generateReadme(config: WinShotConfig): string {
  const hk = formatHotkey(config.hotkey);
  return `WinShot7 — Windows 7 全局截图工具
================================

一、当前预置参数（已在 config.ini 中写入）
- 全局快捷键: ${hk}
- 默认输出目录: ${config.outputDir}
- 命名模板: ${config.filenameTemplate}.${config.format}
- 剪贴板图片自动保存: ${config.clipboardAutoSave ? '开启' : '关闭'}
- 哈希去重防重复保存: ${config.deduplicateByHash ? '开启' : '关闭'}

二、推荐方式：C# 原生编译（零依赖，无需安装 Visual Studio）
1. 确保 WinShot7.cs、build_win7.bat 和 config.ini 在同一目录。
2. 双击运行 build_win7.bat（脚本会自动调用 Windows 7 内置的 .NET 4.0 csc.exe）。
3. 生成的 WinShot7.exe 为单文件绿色程序，双击即可常驻系统托盘。

三、备选方式：Python 3.8 运行
1. Windows 7 最高支持 Python 3.8.10（安装时勾选 Add Python to PATH）。
2. 双击运行 run_python_win7.bat 安装 Pillow==9.5.0 并启动。

四、操作说明
- 按 ${hk} 或双击托盘图标：进入全屏冻结矩形裁剪模式。
- 拖动选区内部可移动位置，拖动外部可重新框选。
- 双击选区、按 Enter 或点击“保存并复制”确认截图。
- 按 Esc 或鼠标右键取消截图。
- 托盘右键可随时暂停/恢复剪贴板自动保存、打开或更改输出目录、修改快捷键、设置开机自启。
`;
}

export function generateGithubWorkflow(): string {
  return `name: Build and Release WinShot7 (.exe)

on:
  push:
    branches:
      - main
    tags:
      - 'v*'
  workflow_dispatch:
    inputs:
      release_tag:
        description: '发布版本号标签（例如 v1.0.0；留空则仅构建产物不创建 Release）'
        required: false
        default: 'v1.0.0'
        type: string

permissions:
  contents: write

jobs:
  build-windows:
    runs-on: windows-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Compile WinShot7.exe with .NET Framework 4.0 csc.exe
        shell: pwsh
        run: |
          $ErrorActionPreference = 'Stop'

          $csc = "$env:WINDIR\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"
          if (-not (Test-Path $csc)) {
            $csc = "$env:WINDIR\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe"
          }
          if (-not (Test-Path $csc)) {
            throw "未找到 .NET Framework 4.0 csc.exe 编译器。"
          }

          $srcDir = if (Test-Path "win7-app\\WinShot7.cs") { "win7-app" } else { "." }
          $outDir = "dist-release"
          New-Item -ItemType Directory -Force -Path $outDir | Out-Null

          Write-Host "Using compiler: $csc"
          Write-Host "Source directory: $srcDir"

          & $csc /nologo /target:winexe /platform:anycpu /optimize+ /utf8output \`
            /reference:System.dll \`
            /reference:System.Drawing.dll \`
            /reference:System.Windows.Forms.dll \`
            /out:"$outDir\\WinShot7.exe" \`
            "$srcDir\\WinShot7.cs"

          if ($LASTEXITCODE -ne 0 -or -not (Test-Path "$outDir\\WinShot7.exe")) {
            throw "WinShot7.exe 编译失败 (exit code $LASTEXITCODE)"
          }

          if (Test-Path "$srcDir\\config.ini") {
            Copy-Item "$srcDir\\config.ini" "$outDir\\config.ini" -Force
          }
          if (Test-Path "$srcDir\\README.txt") {
            Copy-Item "$srcDir\\README.txt" "$outDir\\README.txt" -Force
          }

          Compress-Archive -Path "$outDir\\*" -DestinationPath "$outDir\\WinShot7-win7-bundle.zip" -Force

          $hashLines = Get-ChildItem -Path $outDir -File | Sort-Object Name | ForEach-Object {
            $h = (Get-FileHash -Path $_.FullName -Algorithm SHA256).Hash.ToLower()
            "$h  $($_.Name)"
          }
          $hashLines | Set-Content -Path "$outDir\\SHA256SUMS.txt" -Encoding ascii
          Get-Content "$outDir\\SHA256SUMS.txt"

      - name: Upload build artifact
        uses: actions/upload-artifact@v4
        with:
          name: WinShot7-win7-exe
          path: |
            dist-release/WinShot7.exe
            dist-release/config.ini
            dist-release/WinShot7-win7-bundle.zip
            dist-release/SHA256SUMS.txt
          retention-days: 30

      - name: Resolve release tag
        id: meta
        shell: pwsh
        env:
          EVENT_NAME: \${{ github.event_name }}
          INPUT_RELEASE_TAG: \${{ inputs.release_tag }}
        run: |
          $tag = ""
          if ($env:GITHUB_REF -like "refs/tags/*") {
            $tag = $env:GITHUB_REF -replace '^refs/tags/', ''
          } elseif ($env:EVENT_NAME -eq "workflow_dispatch" -and -not [string]::IsNullOrWhiteSpace($env:INPUT_RELEASE_TAG)) {
            $tag = $env:INPUT_RELEASE_TAG.Trim()
          }
          "tag=$tag" | Out-File -FilePath $env:GITHUB_OUTPUT -Append
          Write-Host "Resolved release tag: '$tag'"

      - name: Publish single-file EXE to GitHub Release
        if: steps.meta.outputs.tag != ''
        uses: softprops/action-gh-release@v2
        with:
          tag_name: \${{ steps.meta.outputs.tag }}
          name: WinShot7 \${{ steps.meta.outputs.tag }} (Windows 7)
          generate_release_notes: true
          make_latest: true
          files: |
            dist-release/WinShot7.exe
            dist-release/config.ini
            dist-release/WinShot7-win7-bundle.zip
            dist-release/SHA256SUMS.txt
          body: |
            ## WinShot7 单文件可执行程序（兼容 Windows 7 32/64 位）

            - **\`WinShot7.exe\`**：使用 \`.NET Framework 4.0\` 原生 \`csc.exe\`（AnyCPU）编译，零第三方依赖，双击即可运行。
            - **\`config.ini\`**：输出目录、全局快捷键与剪贴板自动保存配置文件（可选，缺失时程序会自动生成）。
            - **\`WinShot7-win7-bundle.zip\`**：包含可执行程序、配置文件与使用说明的完整压缩包。
            - **\`SHA256SUMS.txt\`**：发布文件 SHA-256 校验值。
`;
}

export function getGeneratedFilesForLanguage(config: WinShotConfig): GeneratedFile[] {
  if (config.codeLanguage === 'python') {
    return [
      {
        name: 'winshot7.py',
        language: 'python',
        description: 'Python 3.8 Windows 7 全局截图主脚本（ctypes 热键 + Pillow）',
        content: generatePythonSource(config),
      },
      {
        name: 'config.ini',
        language: 'ini',
        description: '输出目录、快捷键与剪贴板自动保存配置文件',
        content: generateConfigIni(config),
      },
      {
        name: 'run_python_win7.bat',
        language: 'bat',
        description: '一键安装依赖并启动 Python 版',
        content: generatePythonRunBat(),
      },
      {
        name: 'requirements.txt',
        language: 'txt',
        description: '适配 Windows 7 的 Pillow 版本锁定',
        content: generateRequirementsTxt(),
      },
      {
        name: 'README.txt',
        language: 'txt',
        description: '使用与部署说明',
        content: generateReadme(config),
      },
    ];
  }

  return [
    {
      name: 'WinShot7.cs',
      language: 'csharp',
      description: '零依赖 C# 4.0 WinForms 源码（含热键、矩形裁剪、放大镜、剪贴板监听）',
      content: generateCSharpSource(config),
    },
    {
      name: 'build_win7.bat',
      language: 'bat',
      description: '调用 Win 7 内置 csc.exe 一键编译为 WinShot7.exe',
      content: generateBuildBat(),
    },
    {
      name: 'config.ini',
      language: 'ini',
      description: '记忆输出目录、命名模板、快捷键与自动保存选项',
      content: generateConfigIni(config),
    },
    {
      name: '.github/workflows/release-winshot7.yml',
      language: 'yaml',
      description: 'GitHub Actions 自动编译 WinShot7.exe 并发布到 Release 的工作流',
      content: generateGithubWorkflow(),
    },
    {
      name: 'README.txt',
      language: 'txt',
      description: '使用与部署说明',
      content: generateReadme(config),
    },
  ];
}

export function getAllPackageFiles(config: WinShotConfig) {
  return [
    { name: 'win7-app/WinShot7.cs', content: generateCSharpSource(config), utf8Bom: true },
    { name: 'win7-app/build_win7.bat', content: generateBuildBat(), utf8Bom: false },
    { name: 'win7-app/config.ini', content: generateConfigIni(config), utf8Bom: false },
    { name: 'win7-app/winshot7.py', content: generatePythonSource(config), utf8Bom: true },
    { name: 'win7-app/run_python_win7.bat', content: generatePythonRunBat(), utf8Bom: false },
    { name: 'win7-app/requirements.txt', content: generateRequirementsTxt(), utf8Bom: false },
    { name: 'win7-app/README.txt', content: generateReadme(config), utf8Bom: true },
    { name: '.github/workflows/release-winshot7.yml', content: generateGithubWorkflow(), utf8Bom: false },
  ];
}
