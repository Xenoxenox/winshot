import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode } from 'lucide-react';
import { CodeLanguage, WinShotConfig } from '../types/config';
import { getGeneratedFilesForLanguage } from '../utils/codeGenerators';
import { downloadTextFile } from '../utils/zip';

interface CodeViewerProps {
  config: WinShotConfig;
  onChangeLanguage: (lang: CodeLanguage) => void;
  onDownloadZip: () => void;
}

export const CodeViewer: React.FC<CodeViewerProps> = ({
  config,
  onChangeLanguage,
  onDownloadZip,
}) => {
  const files = useMemo(() => getGeneratedFilesForLanguage(config), [config]);
  const [selectedName, setSelectedName] = useState<string>(files[0].name);
  const [copied, setCopied] = useState(false);

  const activeFile = files.find((f) => f.name === selectedName) || files[0];
  const lines = useMemo(() => activeFile.content.split('\n'), [activeFile.content]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = activeFile.content;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownloadCurrent = () => {
    const baseName = activeFile.name.split('/').pop() || activeFile.name;
    const bom = baseName.endsWith('.cs') || baseName.endsWith('.py') || baseName.endsWith('.txt');
    downloadTextFile(activeFile.content, baseName, bom);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">源码生成</h1>
          <p className="text-sm text-[#475569]">
            推荐 C# 4.0 WinForms 原生版本：零外部依赖，直接用 Windows 7 自带{' '}
            <span className="font-mono text-[#0F172A]">csc.exe</span> 即可编译为单文件 EXE。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="inline-flex p-1 bg-[#E2E8F0]/70 rounded-md">
            <button
              type="button"
              onClick={() => {
                onChangeLanguage('csharp');
                setSelectedName('WinShot7.cs');
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                config.codeLanguage === 'csharp'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              C# 原生版（推荐）
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeLanguage('python');
                setSelectedName('winshot7.py');
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                config.codeLanguage === 'python'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Python 3.8 版
            </button>
          </div>

          <button
            type="button"
            onClick={onDownloadZip}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0063B1] hover:bg-[#005294] rounded-md cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            打包下载全部 (.zip)
          </button>
        </div>
      </div>

      {/* File tabs + code editor frame */}
      <div className="bg-white border border-[#CBD5E1] rounded-lg overflow-hidden">
        {/* Top tab bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] border-b border-[#E2E8F0] px-3 py-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            {files.map((f) => {
              const active = f.name === activeFile.name;
              return (
                <button
                  key={f.name}
                  type="button"
                  onClick={() => setSelectedName(f.name)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#0063B1] border border-[#CBD5E1] font-medium'
                      : 'text-[#475569] hover:text-[#0F172A] border border-transparent'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5" />
                  {f.name}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:text-[#0F172A] bg-white border border-[#CBD5E1] rounded cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? '已复制' : '复制代码'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCurrent}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:text-[#0F172A] bg-white border border-[#CBD5E1] rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>下载此文件</span>
            </button>
          </div>
        </div>

        {/* File description bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-[12px] text-[#64748B] border-b border-[#F1F5F9] bg-white">
          <span>{activeFile.description}</span>
          <span className="font-mono tabular-nums">{lines.length} 行</span>
        </div>

        {/* Dark crisp code surface */}
        <div className="winshot-scroll bg-[#0F172A] text-[#E2E8F0] overflow-auto max-h-[600px]">
          <pre className="p-4 text-[12.5px] leading-[1.65] font-mono">
            <code>
              {lines.map((line, idx) => (
                <div key={idx} className="table-row">
                  <span className="table-cell pr-5 text-right select-none text-[#475569] tabular-nums w-12">
                    {idx + 1}
                  </span>
                  <span className="table-cell whitespace-pre">{line || ' '}</span>
                </div>
              ))}
            </code>
          </pre>
        </div>
      </div>
    </div>
  );
};
