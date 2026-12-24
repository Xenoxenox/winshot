import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Info } from 'lucide-react';
import {
  ActiveTab,
  CaptureRecord,
  DEFAULT_CONFIG,
  WinShotConfig,
} from './types/config';
import { DesktopCropSandbox } from './components/DesktopCropSandbox';
import { ConfigPanel } from './components/ConfigPanel';
import { CodeViewer } from './components/CodeViewer';
import { CompileGuide } from './components/CompileGuide';
import { getAllPackageFiles } from './utils/codeGenerators';
import {
  computeQuickHash,
  joinWinPath,
  matchesHotkeyEvent,
  renderFilename,
} from './utils/format';
import { createZipBlob, triggerDownload } from './utils/zip';

const STORAGE_KEY_CONFIG = 'winshot7_config_v1';
const STORAGE_KEY_RECORDS = 'winshot7_records_v1';

interface DirectoryHandleLike {
  name: string;
  getFileHandle: (
    name: string,
    opts?: { create?: boolean }
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

interface ToastState {
  message: string;
  tone: 'info' | 'success' | 'warn';
}

function loadSavedConfig(): WinShotConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CONFIG);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<WinShotConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      hotkey: {
        ...DEFAULT_CONFIG.hotkey,
        ...(parsed.hotkey || {}),
      },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function loadSavedRecords(): CaptureRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_RECORDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('sandbox');
  const [config, setConfig] = useState<WinShotConfig>(() => loadSavedConfig());
  const [records, setRecords] = useState<CaptureRecord[]>(() => loadSavedRecords());
  const [isCropping, setIsCropping] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [realDirHandle, setRealDirHandle] = useState<DirectoryHandleLike | null>(null);

  const sequenceRef = useRef<number>(records.length + 1);
  const lastHashRef = useRef<string>(records[0]?.hash || '');
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'warn' = 'info') => {
    setToast({ message, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  // Persist config in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  // Persist capture records safely (keep up to 12 to respect localStorage quota)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_RECORDS, JSON.stringify(records.slice(0, 12)));
    } catch {
      // Ignore storage quota errors
    }
  }, [records]);

  const handlePickRealDir = useCallback(async () => {
    const picker = (window as unknown as { showDirectoryPicker?: () => Promise<DirectoryHandleLike> })
      .showDirectoryPicker;
    if (typeof picker !== 'function') {
      notify('当前浏览器不支持直接写入本地目录，在线截图将仅保存至页面记录，下载源码包后可原生写入 Windows 目录。', 'warn');
      return;
    }
    try {
      const handle = await picker();
      setRealDirHandle(handle);
      notify(`已绑定在线测试目录：${handle.name}，后续截图与剪贴板图片将真实写入该文件夹。`, 'success');
    } catch {
      // User cancelled picker
    }
  }, [notify]);

  const handleSaveToRealDir = useCallback(
    async (blob: Blob, filename: string): Promise<boolean> => {
      if (!realDirHandle) return false;
      try {
        const fileHandle = await realDirHandle.getFileHandle(filename, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        return true;
      } catch {
        notify(`写入测试目录失败：${filename}（请重新授权文件夹权限）`, 'warn');
        return false;
      }
    },
    [realDirHandle, notify]
  );

  const handleAddRecord = useCallback((rec: CaptureRecord) => {
    setRecords((prev) => [rec, ...prev].slice(0, 24));
  }, []);

  const handleDeleteRecord = useCallback((id: string) => {
    setRecords((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleClearRecords = useCallback(() => {
    setRecords([]);
    lastHashRef.current = '';
    notify('已清空在线保存记录。', 'info');
  }, [notify]);

  const handleResetConfig = useCallback(() => {
    setConfig(DEFAULT_CONFIG);
    notify('已恢复默认配置参数。', 'info');
  }, [notify]);

  const handleDownloadZip = useCallback(() => {
    const files = getAllPackageFiles(config);
    const zipBlob = createZipBlob(files);
    triggerDownload(zipBlob, 'WinShot7_Source_Win7.zip');
    notify('已生成并下载 WinShot7_Source_Win7.zip（含 C# 与 Python 双版本及 config.ini）。', 'success');
  }, [config, notify]);

  // Global hotkey inside web preview
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isEditingText) return;

      if (matchesHotkeyEvent(e, config.hotkey)) {
        e.preventDefault();
        setActiveTab('sandbox');
        setIsCropping(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [config.hotkey]);

  // Real clipboard image paste listener (demonstrating clipboard auto-save)
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      if (!config.clipboardAutoSave) return;
      const items = e.clipboardData?.items;
      if (!items) return;

      let imgFile: File | null = null;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          imgFile = items[i].getAsFile();
          break;
        }
      }
      if (!imgFile) return;

      e.preventDefault();
      const reader = new FileReader();
      reader.onload = async () => {
        const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!rawDataUrl) return;

        const img = new Image();
        img.onload = async () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0);

          const mime =
            config.format === 'jpg'
              ? 'image/jpeg'
              : config.format === 'bmp'
              ? 'image/bmp'
              : 'image/png';
          const outUrl =
            config.format === 'jpg'
              ? canvas.toDataURL(mime, config.jpegQuality / 100)
              : canvas.toDataURL(mime);
          const hash = computeQuickHash(outUrl);

          if (config.deduplicateByHash && hash === lastHashRef.current) {
            notify(`哈希去重生效：粘贴图片与上一张相同 (${hash.slice(0, 8)})，已跳过保存。`, 'warn');
            return;
          }

          const blob: Blob = await new Promise((resolve) =>
            canvas.toBlob(
              (b) => resolve(b || imgFile!),
              mime,
              config.format === 'jpg' ? config.jpegQuality / 100 : undefined
            )
          );
          const seq = sequenceRef.current++;
          const filename = renderFilename(config.filenameTemplate, config.format, 'clipboard', seq);
          const savedToRealDir = await handleSaveToRealDir(blob, filename);
          lastHashRef.current = hash;

          const record: CaptureRecord = {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            filename,
            outputPath: joinWinPath(config.outputDir, filename),
            source: 'clipboard',
            width: img.width,
            height: img.height,
            format: config.format,
            sizeBytes: blob.size,
            hash,
            createdAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
            dataUrl: outUrl,
            savedToRealDir,
          };

          handleAddRecord(record);
          setActiveTab('sandbox');
          notify(
            savedToRealDir
              ? `粘贴图片已真实写入：${filename}`
              : `已从剪贴板自动捕获并记录：${record.outputPath}`,
            'success'
          );
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(imgFile);
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [config, handleAddRecord, handleSaveToRealDir, notify]);

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'sandbox', label: '在线体验' },
    { id: 'config', label: '参数配置' },
    { id: 'code', label: '源码生成' },
    { id: 'guide', label: '编译指南' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FA] text-[#0F172A]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E2E8F0]">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('sandbox')}
            className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            WinShot7
          </button>

          {/* Zone 2: 4 clean single-line text nav links */}
          <nav className="flex items-center gap-6 overflow-x-auto" aria-label="主导航">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? 'text-[#0063B1] border-[#0063B1]'
                      : 'text-[#475569] hover:text-[#0F172A] border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0063B1] hover:bg-[#005294] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>下载 Win7 源码包</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-6 py-10">
        {activeTab === 'sandbox' && (
          <DesktopCropSandbox
            config={config}
            isCropping={isCropping}
            onSetCropping={setIsCropping}
            records={records}
            onAddRecord={handleAddRecord}
            onDeleteRecord={handleDeleteRecord}
            onClearRecords={handleClearRecords}
            onNotify={notify}
            realDirHandleName={realDirHandle?.name || null}
            onSaveToRealDir={handleSaveToRealDir}
            onPickRealDir={handlePickRealDir}
            sequenceRef={sequenceRef}
            lastHashRef={lastHashRef}
          />
        )}

        {activeTab === 'config' && (
          <ConfigPanel
            config={config}
            onChange={setConfig}
            onReset={handleResetConfig}
            realDirHandleName={realDirHandle?.name || null}
            onPickRealDir={handlePickRealDir}
            onGoToCode={() => setActiveTab('code')}
          />
        )}

        {activeTab === 'code' && (
          <CodeViewer
            config={config}
            onChangeLanguage={(lang) => setConfig((prev) => ({ ...prev, codeLanguage: lang }))}
            onDownloadZip={handleDownloadZip}
          />
        )}

        {activeTab === 'guide' && (
          <CompileGuide config={config} onDownloadZip={handleDownloadZip} />
        )}
      </main>

      {/* Quiet minimal footer */}
      <footer className="border-t border-[#E2E8F0] bg-white">
        <div className="max-w-[1280px] mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-[13px] text-[#64748B]">
          <span>WinShot7 · Windows 7 全局截图工具源码与配置工作台</span>
          <span>C# 4.0 原生编译 · 零第三方依赖 · 支持 Python 3.8</span>
        </div>
      </footer>

      {/* Non-intrusive notification banner */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-50 max-w-md flex items-start gap-2.5 px-4 py-3 rounded-lg border shadow-md text-sm ${
            toast.tone === 'success'
              ? 'bg-white border-[#86EFAC] text-[#14532D]'
              : toast.tone === 'warn'
              ? 'bg-white border-[#FCD34D] text-[#78350F]'
              : 'bg-white border-[#CBD5E1] text-[#0F172A]'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 text-[#15803D] shrink-0" />
          ) : toast.tone === 'warn' ? (
            <AlertCircle className="w-4 h-4 mt-0.5 text-[#B45309] shrink-0" />
          ) : (
            <Info className="w-4 h-4 mt-0.5 text-[#0063B1] shrink-0" />
          )}
          <span className="leading-snug">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
