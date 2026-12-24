import { HotkeyConfig, ImageFormat, WinShotConfig } from '../types/config';

export function formatHotkey(hk: HotkeyConfig): string {
  const parts: string[] = [];
  if (hk.ctrl) parts.push('Ctrl');
  if (hk.alt) parts.push('Alt');
  if (hk.shift) parts.push('Shift');
  if (hk.win) parts.push('Win');
  parts.push(hk.key);
  return parts.join(' + ');
}

export function hotkeyToWin32Modifiers(hk: HotkeyConfig): number {
  let mod = 0x4000; // MOD_NOREPEAT (supported on Windows 7+)
  if (hk.alt) mod |= 0x0001;
  if (hk.ctrl) mod |= 0x0002;
  if (hk.shift) mod |= 0x0004;
  if (hk.win) mod |= 0x0008;
  return mod;
}

export function hotkeyToVkCode(key: string): string {
  const k = key.trim();
  const upper = k.toUpperCase();
  if (/^[A-Z]$/.test(upper)) {
    return `0x${upper.charCodeAt(0).toString(16).toUpperCase()}`;
  }
  if (/^[0-9]$/.test(upper)) {
    return `0x${upper.charCodeAt(0).toString(16).toUpperCase()}`;
  }
  const fMatch = /^F([1-9]|1[0-2])$/.exec(upper);
  if (fMatch) {
    const num = parseInt(fMatch[1], 10);
    return `0x${(0x6f + num).toString(16).toUpperCase()}`;
  }
  switch (upper) {
    case 'PRINTSCREEN':
    case 'PRTSC':
      return '0x2C';
    case 'INSERT':
      return '0x2D';
    case 'PAUSE':
      return '0x13';
    case 'SPACE':
      return '0x20';
    case 'HOME':
      return '0x24';
    case 'END':
      return '0x23';
    default:
      return '0x41'; // 'A'
  }
}

export function renderFilename(
  template: string,
  format: ImageFormat,
  source: 'crop' | 'clipboard',
  seq: number,
  date = new Date()
): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  const raw = template
    .replace(/\{yyyy\}/g, String(date.getFullYear()))
    .replace(/\{MM\}/g, pad(date.getMonth() + 1))
    .replace(/\{dd\}/g, pad(date.getDate()))
    .replace(/\{HH\}/g, pad(date.getHours()))
    .replace(/\{mm\}/g, pad(date.getMinutes()))
    .replace(/\{ss\}/g, pad(date.getSeconds()))
    .replace(/\{seq\}/g, pad(seq, 3))
    .replace(/[\\/:*?"<>|]/g, '_');

  const prefix = source === 'clipboard' ? 'Clip_' : '';
  const safeBase = raw.trim() || 'Shot';
  const finalBase =
    source === 'clipboard' && !safeBase.toLowerCase().includes('clip')
      ? `${prefix}${safeBase}`
      : safeBase;
  return `${finalBase}.${format}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function joinWinPath(dir: string, filename: string): string {
  const cleaned = dir.trim().replace(/[\\/]+$/, '');
  return cleaned ? `${cleaned}\\${filename}` : filename;
}

export function computeQuickHash(dataUrl: string): string {
  // Fast deterministic FNV-1a style hash across full data URL for deduplication preview
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < dataUrl.length; i++) {
    const ch = dataUrl.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).toUpperCase();
}

export function matchesHotkeyEvent(e: KeyboardEvent, hk: HotkeyConfig): boolean {
  if (e.ctrlKey !== hk.ctrl) return false;
  if (e.altKey !== hk.alt) return false;
  if (e.shiftKey !== hk.shift) return false;
  if (e.metaKey !== hk.win) return false;

  const target = hk.key.toUpperCase();
  const code = e.code.toUpperCase();
  const key = e.key.toUpperCase();

  if (/^[A-Z]$/.test(target)) {
    return code === `KEY${target}` || key === target;
  }
  if (/^[0-9]$/.test(target)) {
    return code === `DIGIT${target}` || key === target;
  }
  if (target === 'PRINTSCREEN' || target === 'PRTSC') {
    return key === 'PRINTSCREEN';
  }
  if (target === 'SPACE') {
    return code === 'SPACE';
  }
  return key === target || code === target;
}

export function sanitizeDirForDisplay(config: WinShotConfig): string {
  return config.outputDir.trim() || 'D:\\Screenshots';
}
