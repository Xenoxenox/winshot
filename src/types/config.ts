export type ImageFormat = 'png' | 'jpg' | 'bmp';
export type CodeLanguage = 'csharp' | 'python';
export type ActiveTab = 'sandbox' | 'config' | 'code' | 'guide';

export interface HotkeyConfig {
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  win: boolean;
  key: string; // e.g. 'A', 'S', 'Q', 'F1', 'PrintScreen'
}

export interface WinShotConfig {
  hotkey: HotkeyConfig;
  outputDir: string;
  filenameTemplate: string;
  format: ImageFormat;
  jpegQuality: number;
  autoCopyToClipboard: boolean;
  clipboardAutoSave: boolean;
  deduplicateByHash: boolean;
  saveCaptureToDisk: boolean;
  showBalloonTip: boolean;
  playSound: boolean;
  startWithWindows: boolean;
  includeCursor: boolean;
  codeLanguage: CodeLanguage;
}

export interface CaptureRecord {
  id: string;
  filename: string;
  outputPath: string;
  source: 'crop' | 'clipboard';
  width: number;
  height: number;
  format: ImageFormat;
  sizeBytes: number;
  hash: string;
  createdAt: string;
  dataUrl: string;
  savedToRealDir?: boolean;
  copiedToClipboard?: boolean;
}

export interface GeneratedFile {
  name: string;
  language: 'csharp' | 'python' | 'bat' | 'ini' | 'txt' | 'yaml';
  description: string;
  content: string;
}

export const DEFAULT_CONFIG: WinShotConfig = {
  hotkey: {
    ctrl: true,
    alt: true,
    shift: false,
    win: false,
    key: 'A',
  },
  outputDir: 'D:\\Screenshots',
  filenameTemplate: 'Shot_{yyyyMMdd}_{HHmmss}',
  format: 'png',
  jpegQuality: 92,
  autoCopyToClipboard: true,
  clipboardAutoSave: true,
  deduplicateByHash: true,
  saveCaptureToDisk: true,
  showBalloonTip: true,
  playSound: false,
  startWithWindows: false,
  includeCursor: false,
  codeLanguage: 'csharp',
};
