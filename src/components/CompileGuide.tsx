import React from 'react';
import { Download } from 'lucide-react';
import { WinShotConfig } from '../types/config';
import { formatHotkey } from '../utils/format';

interface CompileGuideProps {
  config: WinShotConfig;
  onDownloadZip: () => void;
}

export const CompileGuide: React.FC<CompileGuideProps> = ({ config, onDownloadZip }) => {
  const hk = formatHotkey(config.hotkey);

  return (
    <div className="max-w-4xl space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Windows 7 编译与使用指南</h1>
          <p className="text-sm text-[#475569]">
            无需安装 Visual Studio，利用系统自带 .NET Framework 4.0 编译器几秒内即可生成绿色单文件程序。
          </p>
        </div>
        <button
          type="button"
          onClick={onDownloadZip}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0063B1] hover:bg-[#005294] rounded-md cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          下载 Win7 源码包
        </button>
      </div>

      {/* Step 1-3 */}
      <div className="space-y-8 divide-y divide-[#E2E8F0]">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2">
          <div className="md:col-span-4">
            <h2 className="text-[15px] font-semibold text-[#0F172A]">01. 下载并解压源码包</h2>
          </div>
          <div className="md:col-span-8 space-y-2 text-sm text-[#475569] leading-relaxed">
            <p>
              点击右上角「下载 Win7 源码包」，将压缩包解压至任意可写文件夹（例如{' '}
              <code className="font-mono text-[#0F172A] bg-white px-1.5 py-0.5 border border-[#E2E8F0] rounded text-xs">
                D:\Tools\WinShot7
              </code>
              ）。包内已自动包含按当前配置生成的 <code className="font-mono text-[#0F172A]">config.ini</code>。
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-8">
          <div className="md:col-span-4">
            <h2 className="text-[15px] font-semibold text-[#0F172A]">02. 一键编译为单文件 EXE</h2>
          </div>
          <div className="md:col-span-8 space-y-3 text-sm text-[#475569] leading-relaxed">
            <p>
              直接双击运行{' '}
              <code className="font-mono text-[#0F172A] bg-white px-1.5 py-0.5 border border-[#E2E8F0] rounded text-xs">
                build_win7.bat
              </code>
              ，或在 cmd 中手动执行以下命令：
            </p>
            <div className="bg-[#0F172A] text-[#E2E8F0] font-mono text-[12.5px] p-4 rounded-md overflow-x-auto leading-relaxed">
              <div>%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe ^</div>
              <div className="pl-4">/target:winexe /optimize+ /utf8output ^</div>
              <div className="pl-4">/r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll ^</div>
              <div className="pl-4">/out:WinShot7.exe WinShot7.cs</div>
            </div>
            <p className="text-[13px] text-[#64748B]">
              如果是 32 位 Windows 7，脚本会自动切换到{' '}
              <code className="font-mono">Framework\v4.0.30319\csc.exe</code>。
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-8">
          <div className="md:col-span-4">
            <h2 className="text-[15px] font-semibold text-[#0F172A]">03. 日常操作与托盘控制</h2>
          </div>
          <div className="md:col-span-8">
            <table className="w-full text-sm border-collapse">
              <tbody className="divide-y divide-[#E2E8F0]">
                <tr>
                  <td className="py-2.5 pr-4 font-mono text-[#0F172A] whitespace-nowrap w-48">{hk}</td>
                  <td className="py-2.5 text-[#475569]">全局唤起全屏冻结矩形裁剪，支持多显示器拼接画面</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-mono text-[#0F172A] whitespace-nowrap">拖动选区内部</td>
                  <td className="py-2.5 text-[#475569]">整体平移已框选区域；拖动选区外部可重新拉框</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-mono text-[#0F172A] whitespace-nowrap">双击 / Enter</td>
                  <td className="py-2.5 text-[#475569]">确认截图并保存至记忆目录，同时写入系统剪贴板</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-mono text-[#0F172A] whitespace-nowrap">右键 / Esc</td>
                  <td className="py-2.5 text-[#475569]">右键首次清除当前选区，再次右键或按 Esc 退出截图</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-mono text-[#0F172A] whitespace-nowrap">右键托盘图标</td>
                  <td className="py-2.5 text-[#475569]">随时开关剪贴板自动保存、打开或更改输出目录、修改快捷键、设置开机自启</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-8">
          <div className="md:col-span-4">
            <h2 className="text-[15px] font-semibold text-[#0F172A]">04. 常见问题与 Win 7 细节</h2>
          </div>
          <div className="md:col-span-8 space-y-4 text-sm text-[#475569] leading-relaxed">
            <div>
              <h3 className="font-medium text-[#0F172A]">提示「快捷键注册失败」怎么办？</h3>
              <p className="mt-0.5 text-[13.5px]">
                Windows 7 的 <code className="font-mono text-[#0F172A]">Ctrl + Alt + A</code> 常被 QQ 或微信占用。右键系统托盘图标选择「设置快捷键...」，改为{' '}
                <code className="font-mono text-[#0F172A]">Ctrl + Shift + S</code> 或{' '}
                <code className="font-mono text-[#0F172A]">Alt + Q</code> 即可立即生效。
              </p>
            </div>
            <div>
              <h3 className="font-medium text-[#0F172A]">为什么剪贴板监听不会卡顿或重复保存？</h3>
              <p className="mt-0.5 text-[13.5px]">
                源码采用 Windows Vista/7 引入的 <code className="font-mono text-[#0F172A]">AddClipboardFormatListener</code> 事件通知（非轮询），搭配 220ms 防抖与 SHA-256 图像哈希比对，既能捕获第三方复制的位图，又不会在 WinShot7 自己写入剪贴板时重复落盘。
              </p>
            </div>
            <div>
              <h3 className="font-medium text-[#0F172A]">高分屏或 125% / 150% DPI 下截图偏移？</h3>
              <p className="mt-0.5 text-[13.5px]">
                程序启动时已调用 <code className="font-mono text-[#0F172A]">SetProcessDPIAware()</code> 并通过{' '}
                <code className="font-mono text-[#0F172A]">SystemInformation.VirtualScreen</code> 获取真实物理像素边界，兼容多显示器负坐标与缩放。
              </p>
            </div>
            <div>
              <h3 className="font-medium text-[#0F172A]">关于 Python 备选版</h3>
              <p className="mt-0.5 text-[13.5px]">
                Windows 7 官方最后支持的版本为 Python 3.8.10，源码包内已锁定{' '}
                <code className="font-mono text-[#0F172A]">Pillow==9.5.0</code>，避免新版本 wheel 无法安装的问题。
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
