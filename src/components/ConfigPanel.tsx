import React, { useState } from 'react';
import { FolderOpen, Keyboard, RotateCcw } from 'lucide-react';
import { HotkeyConfig, ImageFormat, WinShotConfig } from '../types/config';
import { formatHotkey, joinWinPath, renderFilename } from '../utils/format';

interface ConfigPanelProps {
  config: WinShotConfig;
  onChange: (next: WinShotConfig) => void;
  onReset: () => void;
  realDirHandleName: string | null;
  onPickRealDir: () => void;
  onGoToCode: () => void;
}

const HOTKEY_PRESETS: HotkeyConfig[] = [
  { ctrl: true, alt: true, shift: false, win: false, key: 'A' },
  { ctrl: true, alt: false, shift: true, win: false, key: 'S' },
  { ctrl: false, alt: true, shift: false, win: false, key: 'Q' },
  { ctrl: true, alt: true, shift: false, win: false, key: 'Z' },
  { ctrl: false, alt: false, shift: false, win: false, key: 'F1' },
  { ctrl: false, alt: false, shift: false, win: false, key: 'PrintScreen' },
];

const DIR_PRESETS = [
  'D:\\Screenshots',
  '%USERPROFILE%\\Pictures\\WinShot7',
  '%USERPROFILE%\\Desktop\\截图',
  'C:\\WinShot7\\Captures',
];

const TEMPLATE_TOKENS = ['{yyyy}', '{MM}', '{dd}', '{HH}', '{mm}', '{ss}', '{seq}'];

export const ConfigPanel: React.FC<ConfigPanelProps> = ({
  config,
  onChange,
  onReset,
  realDirHandleName,
  onPickRealDir,
  onGoToCode,
}) => {
  const [recording, setRecording] = useState(false);

  const handleKeyRecord = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();

    const ignoreKeys = ['Control', 'Alt', 'Shift', 'Meta'];
    if (ignoreKeys.includes(e.key)) return;

    let normalizedKey = e.key.toUpperCase();
    if (e.code.startsWith('Key')) normalizedKey = e.code.slice(3).toUpperCase();
    else if (e.code.startsWith('Digit')) normalizedKey = e.code.slice(5);
    else if (e.key === ' ') normalizedKey = 'Space';
    else if (e.key === 'PrintScreen') normalizedKey = 'PrintScreen';

    onChange({
      ...config,
      hotkey: {
        ctrl: e.ctrlKey,
        alt: e.altKey,
        shift: e.shiftKey,
        win: false,
        key: normalizedKey,
      },
    });
    setRecording(false);
  };

  const toggleBool = (key: keyof WinShotConfig) => {
    onChange({
      ...config,
      [key]: !config[key],
    });
  };

  const previewCrop = joinWinPath(
    config.outputDir,
    renderFilename(config.filenameTemplate, config.format, 'crop', 1)
  );
  const previewClip = joinWinPath(
    config.outputDir,
    renderFilename(config.filenameTemplate, config.format, 'clipboard', 2)
  );

  return (
    <div className="max-w-4xl space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">参数配置</h1>
          <p className="text-sm text-[#475569]">
            修改实时同步至「源码生成」中的 C# / Python 源码与 config.ini，同时保存在本地浏览器。
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm text-[#475569] hover:text-[#0F172A] border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] rounded-md cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            恢复默认
          </button>
          <button
            type="button"
            onClick={onGoToCode}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0063B1] hover:bg-[#005294] rounded-md cursor-pointer whitespace-nowrap"
          >
            查看生成的源码
          </button>
        </div>
      </div>

      {/* Section 1: Global Hotkey */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 border-b border-[#E2E8F0] pb-10">
        <div className="md:col-span-4 space-y-1">
          <h2 className="text-[15px] font-semibold text-[#0F172A]">01. 全局唤起快捷键</h2>
          <p className="text-[13px] text-[#64748B] leading-relaxed">
            Windows 7 下通过 Win32 RegisterHotKey 实现后台全局监听，任何全屏窗口之外均可直接唤起。
          </p>
        </div>
        <div className="md:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setRecording((v) => !v)}
              onKeyDown={handleKeyRecord}
              onBlur={() => setRecording(false)}
              className={`inline-flex items-center gap-2.5 px-4 py-2.5 text-sm font-mono font-medium rounded-md border transition-colors cursor-pointer min-w-[220px] justify-between ${
                recording
                  ? 'border-[#0063B1] bg-[#EFF6FF] text-[#0063B1]'
                  : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#94A3B8]'
              }`}
            >
              <span>{recording ? '请按下目标组合键...' : formatHotkey(config.hotkey)}</span>
              <Keyboard className="w-4 h-4 text-[#64748B]" />
            </button>
            <span className="text-[12px] text-[#64748B]">
              建议避免与 QQ / 微信默认的 Ctrl+Alt+A 冲突
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {HOTKEY_PRESETS.map((preset) => {
              const label = formatHotkey(preset);
              const active = formatHotkey(config.hotkey) === label;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => onChange({ ...config, hotkey: preset })}
                  className={`px-2.5 py-1.5 text-xs font-mono rounded border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[#0063B1] bg-[#0063B1] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-[#94A3B8]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section 2: Output Directory Memory & Filename */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 border-b border-[#E2E8F0] pb-10">
        <div className="md:col-span-4 space-y-1">
          <h2 className="text-[15px] font-semibold text-[#0F172A]">02. 输出目录记忆与命名</h2>
          <p className="text-[13px] text-[#64748B] leading-relaxed">
            目录路径写入同级 config.ini；若程序放在受保护目录（如 Program Files），会自动回退至 %APPDATA%\WinShot7。
          </p>
        </div>
        <div className="md:col-span-8 space-y-5">
          <div className="space-y-2">
            <label htmlFor="outputDirInput" className="block text-[13px] font-medium text-[#334155]">
              默认输出目录（支持 Windows 环境变量）
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="outputDirInput"
                type="text"
                value={config.outputDir}
                onChange={(e) => onChange({ ...config, outputDir: e.target.value })}
                placeholder="例如 D:\Screenshots"
                className="flex-1 px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#0063B1]"
              />
              <button
                type="button"
                onClick={onPickRealDir}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm text-[#334155] bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] rounded-md cursor-pointer whitespace-nowrap"
              >
                <FolderOpen className="w-4 h-4" />
                {realDirHandleName ? `在线已绑定: ${realDirHandleName}` : '浏览器测试目录'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {DIR_PRESETS.map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => onChange({ ...config, outputDir: dir })}
                  className="text-xs font-mono text-[#475569] hover:text-[#0063B1] underline-offset-4 hover:underline cursor-pointer"
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="templateInput" className="block text-[13px] font-medium text-[#334155]">
              文件名模板
            </label>
            <input
              id="templateInput"
              type="text"
              value={config.filenameTemplate}
              onChange={(e) => onChange({ ...config, filenameTemplate: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#0063B1]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] text-[#64748B]">插入变量:</span>
              {TEMPLATE_TOKENS.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onClick={() =>
                    onChange({ ...config, filenameTemplate: `${config.filenameTemplate}${tok}` })
                  }
                  className="px-2 py-0.5 text-xs font-mono bg-white border border-[#E2E8F0] hover:border-[#0063B1] text-[#334155] rounded cursor-pointer"
                >
                  {tok}
                </button>
              ))}
            </div>
          </div>

          {/* Live output preview */}
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-3.5 space-y-1.5 text-[12px] font-mono">
            <div className="flex flex-wrap gap-x-2">
              <span className="text-[#64748B] font-sans">手动截图示例:</span>
              <span className="text-[#0F172A] break-all">{previewCrop}</span>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <span className="text-[#64748B] font-sans">剪贴板自动保存:</span>
              <span className="text-[#0F172A] break-all">{previewClip}</span>
            </div>
          </div>

          {/* Image Format & Quality */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1">
            <div className="space-y-2">
              <span className="block text-[13px] font-medium text-[#334155]">保存格式</span>
              <div className="inline-flex p-1 bg-[#E2E8F0]/70 rounded-md">
                {(['png', 'jpg', 'bmp'] as ImageFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => onChange({ ...config, format: fmt })}
                    className={`px-4 py-1.5 text-xs font-mono font-medium rounded transition-colors cursor-pointer ${
                      config.format === fmt
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {fmt.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            {config.format === 'jpg' && (
              <div className="space-y-2">
                <div className="flex justify-between text-[13px]">
                  <span className="font-medium text-[#334155]">JPEG 压缩质量</span>
                  <span className="font-mono tabular-nums text-[#0F172A]">{config.jpegQuality}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={100}
                  value={config.jpegQuality}
                  onChange={(e) => onChange({ ...config, jpegQuality: Number(e.target.value) })}
                  className="w-full accent-[#0063B1]"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Section 3: Clipboard & System Behavior */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-4 space-y-1">
          <h2 className="text-[15px] font-semibold text-[#0F172A]">03. 剪贴板与系统行为</h2>
          <p className="text-[13px] text-[#64748B] leading-relaxed">
            C# 版本使用 Windows 7 原生 AddClipboardFormatListener 消息监听，相比旧式轮询更省 CPU 且不会破坏剪贴板链。
          </p>
        </div>
        <div className="md:col-span-8 divide-y divide-[#E2E8F0] border-t border-b border-[#E2E8F0]">
          <ToggleRow
            title="剪贴板图片自动保存"
            desc="后台监听剪贴板变化，只要出现新位图（例如 Alt+PrtSc、QQ/浏览器复制图片），立即自动落盘到记忆目录。"
            checked={config.clipboardAutoSave}
            onToggle={() => toggleBool('clipboardAutoSave')}
          />
          <ToggleRow
            title="启用 SHA-256 哈希去重"
            desc="忽略与上一张内容完全相同的图片，避免自身截图复制回剪贴板时触发二次重复保存。"
            checked={config.deduplicateByHash}
            onToggle={() => toggleBool('deduplicateByHash')}
          />
          <ToggleRow
            title="截图确认后同步复制到剪贴板"
            desc="矩形裁剪完成时自动写入系统剪贴板，方便直接 Ctrl+V 粘贴到邮件、文档或聊天窗口。"
            checked={config.autoCopyToClipboard}
            onToggle={() => toggleBool('autoCopyToClipboard')}
          />
          <ToggleRow
            title="截图确认后自动保存到目录"
            desc="若仅希望手动决定是否落盘，可关闭此项并在截图浮条中选择「保存并复制」或「仅复制」。"
            checked={config.saveCaptureToDisk}
            onToggle={() => toggleBool('saveCaptureToDisk')}
          />
          <ToggleRow
            title="截图时包含鼠标光标"
            desc="通过 Win32 GetCursorInfo 将当前鼠标指针绘制到截图中。"
            checked={config.includeCursor}
            onToggle={() => toggleBool('includeCursor')}
          />
          <ToggleRow
            title="保存时显示托盘气泡提醒"
            desc="在 Windows 7 任务栏右下角弹出简洁的保存路径提示。"
            checked={config.showBalloonTip}
            onToggle={() => toggleBool('showBalloonTip')}
          />
          <ToggleRow
            title="保存时播放提示音"
            desc="使用系统 Asterisk 短提示音确认截图已完成。"
            checked={config.playSound}
            onToggle={() => toggleBool('playSound')}
          />
          <ToggleRow
            title="随 Windows 7 开机自动启动"
            desc="写入当前用户 HKCU\...\Run 注册表项，无需管理员权限。"
            checked={config.startWithWindows}
            onToggle={() => toggleBool('startWithWindows')}
          />
        </div>
      </div>
    </div>
  );
};

interface ToggleRowProps {
  title: string;
  desc: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ title, desc, checked, onToggle }) => (
  <div className="py-4 flex items-start justify-between gap-6">
    <div className="space-y-0.5">
      <div className="text-sm font-medium text-[#0F172A]">{title}</div>
      <div className="text-[13px] text-[#64748B] leading-relaxed">{desc}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className={`relative mt-0.5 w-10 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
        checked ? 'bg-[#0063B1]' : 'bg-[#CBD5E1]'
      }`}
    >
      <span
        className={`block w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);
