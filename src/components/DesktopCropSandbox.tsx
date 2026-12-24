import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Download,
  FolderOpen,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { CaptureRecord, WinShotConfig } from '../types/config';
import {
  computeQuickHash,
  formatBytes,
  formatHotkey,
  joinWinPath,
  renderFilename,
} from '../utils/format';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type HandleDir = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface DragState {
  mode: 'draw' | 'move' | 'resize';
  handle?: HandleDir;
  startX: number;
  startY: number;
  origin: Rect;
}

interface DesktopCropSandboxProps {
  config: WinShotConfig;
  isCropping: boolean;
  onSetCropping: (val: boolean) => void;
  records: CaptureRecord[];
  onAddRecord: (rec: CaptureRecord, isDuplicate?: boolean) => void;
  onDeleteRecord: (id: string) => void;
  onClearRecords: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warn') => void;
  realDirHandleName: string | null;
  onSaveToRealDir: (blob: Blob, filename: string) => Promise<boolean>;
  onPickRealDir: () => void;
  sequenceRef: React.MutableRefObject<number>;
  lastHashRef: React.MutableRefObject<string>;
}

const CANVAS_W = 1280;
const CANVAS_H = 720;
const HANDLE_SIZE = 10;
const WALLPAPER_SRC = '/src/assets/images/win7_desktop_wallpaper_1798076264256.jpg';

function normalizeRect(x0: number, y0: number, x1: number, y1: number): Rect {
  const x = Math.max(0, Math.min(CANVAS_W, Math.min(x0, x1)));
  const y = Math.max(0, Math.min(CANVAS_H, Math.min(y0, y1)));
  const w = Math.max(0, Math.min(CANVAS_W - x, Math.abs(x1 - x0)));
  const h = Math.max(0, Math.min(CANVAS_H - y, Math.abs(y1 - y0)));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

function getHandlePoints(r: Rect): Array<{ dir: HandleDir; x: number; y: number }> {
  return [
    { dir: 'nw', x: r.x, y: r.y },
    { dir: 'n', x: r.x + r.w / 2, y: r.y },
    { dir: 'ne', x: r.x + r.w, y: r.y },
    { dir: 'e', x: r.x + r.w, y: r.y + r.h / 2 },
    { dir: 'se', x: r.x + r.w, y: r.y + r.h },
    { dir: 's', x: r.x + r.w / 2, y: r.y + r.h },
    { dir: 'sw', x: r.x, y: r.y + r.h },
    { dir: 'w', x: r.x, y: r.y + r.h / 2 },
  ];
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = /:(.*?);/.exec(parts[0]);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(parts[1]);
  const len = binary.length;
  const arr = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    arr[i] = binary.charCodeAt(i);
  }
  return new Blob([arr], { type: mime });
}

export const DesktopCropSandbox: React.FC<DesktopCropSandboxProps> = ({
  config,
  isCropping,
  onSetCropping,
  records,
  onAddRecord,
  onDeleteRecord,
  onClearRecords,
  onNotify,
  realDirHandleName,
  onSaveToRealDir,
  onPickRealDir,
  sequenceRef,
  lastHashRef,
}) => {
  const sceneCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wallpaperImgRef = useRef<HTMLImageElement | null>(null);

  const [wallpaperLoaded, setWallpaperLoaded] = useState(false);
  const [selection, setSelection] = useState<Rect | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [cursorPt, setCursorPt] = useState<{ x: number; y: number } | null>(null);
  const [simClipSeed, setSimClipSeed] = useState(0);

  // Load wallpaper once
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      wallpaperImgRef.current = img;
      setWallpaperLoaded(true);
    };
    img.onerror = () => {
      setWallpaperLoaded(false);
    };
    img.src = WALLPAPER_SRC;
  }, []);

  // Draw crisp Win 7-style desktop scene into offscreen/base canvas
  const drawDesktopScene = useCallback(() => {
    const canvas = sceneCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Background wallpaper or fallback gradient
    if (wallpaperImgRef.current) {
      const img = wallpaperImgRef.current;
      const scale = Math.max(CANVAS_W / img.width, CANVAS_H / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (CANVAS_W - dw) / 2, (CANVAS_H - dh) / 2, dw, dh);
    } else {
      const grad = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
      grad.addColorStop(0, '#0E5A9E');
      grad.addColorStop(0.55, '#3E92CC');
      grad.addColorStop(1, '#1E6B52');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    // 2. Subtle Win 7 desktop icons on left column
    const icons = [
      { label: '计算机', color: '#3B82F6', type: 'pc' },
      { label: '回收站', color: '#94A3B8', type: 'bin' },
      { label: 'Screenshots', color: '#F59E0B', type: 'folder' },
      { label: 'WinShot7.exe', color: '#0063B1', type: 'app' },
    ];
    icons.forEach((icon, idx) => {
      const ix = 34;
      const iy = 28 + idx * 96;
      ctx.save();
      if (icon.type === 'folder') {
        ctx.fillStyle = '#F5B841';
        ctx.fillRect(ix + 6, iy + 8, 22, 8);
        ctx.fillStyle = '#FCD34D';
        ctx.fillRect(ix + 4, iy + 13, 46, 30);
        ctx.strokeStyle = 'rgba(15,23,42,0.28)';
        ctx.strokeRect(ix + 4.5, iy + 13.5, 45, 29);
      } else if (icon.type === 'pc') {
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(ix + 6, iy + 6, 42, 30);
        ctx.fillStyle = '#0284C7';
        ctx.fillRect(ix + 10, iy + 10, 34, 22);
        ctx.fillStyle = '#64748B';
        ctx.fillRect(ix + 22, iy + 36, 10, 6);
        ctx.fillRect(ix + 15, iy + 42, 24, 3);
      } else if (icon.type === 'bin') {
        ctx.fillStyle = 'rgba(241,245,249,0.92)';
        ctx.fillRect(ix + 14, iy + 12, 26, 32);
        ctx.fillStyle = '#94A3B8';
        ctx.fillRect(ix + 11, iy + 8, 32, 6);
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ix + 21, iy + 18);
        ctx.lineTo(ix + 21, iy + 38);
        ctx.moveTo(ix + 33, iy + 18);
        ctx.lineTo(ix + 33, iy + 38);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#0063B1';
        ctx.fillRect(ix + 7, iy + 6, 40, 40);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(ix + 16, iy + 15, 22, 22);
        ctx.beginPath();
        ctx.moveTo(ix + 11, iy + 20);
        ctx.lineTo(ix + 16, iy + 20);
        ctx.moveTo(ix + 20, iy + 10);
        ctx.lineTo(ix + 20, iy + 15);
        ctx.moveTo(ix + 34, iy + 37);
        ctx.lineTo(ix + 34, iy + 42);
        ctx.moveTo(ix + 38, iy + 32);
        ctx.lineTo(ix + 43, iy + 32);
        ctx.stroke();
      }

      ctx.font = '500 13px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 4;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(icon.label, ix + 27, iy + 64);
      ctx.restore();
    });

    // 3. Realistic open Notepad window showing live config.ini preview
    const wx = 780;
    const wy = 92;
    const ww = 432;
    const wh = 264;
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.34)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
    ctx.fillRect(wx, wy, ww, wh);
    ctx.restore();

    // Window outer border & title bar
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.lineWidth = 1;
    ctx.strokeRect(wx + 0.5, wy + 0.5, ww - 1, wh - 1);

    const tbGrad = ctx.createLinearGradient(0, wy, 0, wy + 34);
    tbGrad.addColorStop(0, 'rgba(226, 232, 240, 0.96)');
    tbGrad.addColorStop(1, 'rgba(203, 213, 225, 0.92)');
    ctx.fillStyle = tbGrad;
    ctx.fillRect(wx + 1, wy + 1, ww - 2, 33);

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 13px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('config.ini — 记事本', wx + 14, wy + 22);

    // Classic Win 7 window controls (min / max / close)
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(wx + ww - 44, wy + 6, 36, 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('×', wx + ww - 26, wy + 20);
    ctx.fillStyle = 'rgba(15,23,42,0.08)';
    ctx.fillRect(wx + ww - 76, wy + 6, 28, 20);
    ctx.fillRect(wx + ww - 108, wy + 6, 28, 20);
    ctx.fillStyle = '#334155';
    ctx.fillText('□', wx + ww - 62, wy + 20);
    ctx.fillText('–', wx + ww - 94, wy + 20);

    // Notepad white text area
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(wx + 1, wy + 34, ww - 2, wh - 35);

    ctx.textAlign = 'left';
    ctx.font = '13px "JetBrains Mono", Consolas, monospace';
    const iniLines = [
      '[General]',
      `OutputDir=${config.outputDir}`,
      `Format=${config.format}`,
      `ClipboardAutoSave=${config.clipboardAutoSave ? '1' : '0'}`,
      `DeduplicateByHash=${config.deduplicateByHash ? '1' : '0'}`,
      '',
      '[Hotkey]',
      `Combo=${formatHotkey(config.hotkey)}`,
      `Template=${config.filenameTemplate}`,
    ];
    iniLines.forEach((line, i) => {
      const ly = wy + 64 + i * 21;
      if (line.startsWith('[')) {
        ctx.fillStyle = '#0063B1';
      } else {
        ctx.fillStyle = '#1E293B';
      }
      ctx.fillText(line.slice(0, 48), wx + 18, ly);
    });

    // 4. Bottom Taskbar
    const th = 42;
    const ty = CANVAS_H - th;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.80)';
    ctx.fillRect(0, ty, CANVAS_W, th);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(0, ty, CANVAS_W, 1);

    // Start orb (clean geometric blue circle)
    ctx.save();
    ctx.fillStyle = '#0063B1';
    ctx.beginPath();
    ctx.arc(26, ty + th / 2, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(20, ty + 15, 5, 5);
    ctx.fillRect(27, ty + 15, 5, 5);
    ctx.fillRect(20, ty + 22, 5, 5);
    ctx.fillRect(27, ty + 22, 5, 5);
    ctx.restore();

    // Taskbar active item
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(60, ty + 5, 168, th - 10);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.strokeRect(60.5, ty + 5.5, 167, th - 11);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '500 12px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('config.ini — 记事本', 74, ty + 25);

    // Tray icons & clock
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const dateStr = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`;
    ctx.fillStyle = '#0063B1';
    ctx.fillRect(CANVAS_W - 112, ty + 13, 16, 16);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(CANVAS_W - 109, ty + 16, 10, 10);

    ctx.fillStyle = '#F1F5F9';
    ctx.font = '500 12px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${hh}:${mm}`, CANVAS_W - 14, ty + 18);
    ctx.font = '400 11px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(dateStr, CANVAS_W - 14, ty + 34);
  }, [config, wallpaperLoaded]);

  useEffect(() => {
    drawDesktopScene();
  }, [drawDesktopScene]);

  // Render overlay (dimmed mask, selection rect, handles, dimensions, loupe)
  useEffect(() => {
    const ov = overlayCanvasRef.current;
    const base = sceneCanvasRef.current;
    if (!ov || !base) return;
    const ctx = ov.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    if (!isCropping) return;

    // Dim mask using evenodd path to cut out clear rectangle
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.50)';
    ctx.beginPath();
    ctx.rect(0, 0, CANVAS_W, CANVAS_H);
    if (selection && selection.w > 0 && selection.h > 0) {
      ctx.rect(selection.x, selection.y, selection.w, selection.h);
    }
    ctx.fill('evenodd');
    ctx.restore();

    if (selection && selection.w > 0 && selection.h > 0) {
      // Crisp border
      ctx.save();
      ctx.strokeStyle = '#0078D4';
      ctx.lineWidth = 2;
      ctx.strokeRect(selection.x + 1, selection.y + 1, selection.w - 2, selection.h - 2);

      // Rule-of-thirds subtle crosshair when dragging
      if (dragState) {
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(selection.x + selection.w / 3, selection.y);
        ctx.lineTo(selection.x + selection.w / 3, selection.y + selection.h);
        ctx.moveTo(selection.x + (selection.w * 2) / 3, selection.y);
        ctx.lineTo(selection.x + (selection.w * 2) / 3, selection.y + selection.h);
        ctx.moveTo(selection.x, selection.y + selection.h / 3);
        ctx.lineTo(selection.x + selection.w, selection.y + selection.h / 3);
        ctx.moveTo(selection.x, selection.y + (selection.h * 2) / 3);
        ctx.lineTo(selection.x + selection.w, selection.y + (selection.h * 2) / 3);
        ctx.stroke();
      }
      ctx.restore();

      // Resize handles
      getHandlePoints(selection).forEach((hp) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#0078D4';
        ctx.lineWidth = 2;
        ctx.fillRect(hp.x - HANDLE_SIZE / 2, hp.y - HANDLE_SIZE / 2, HANDLE_SIZE, HANDLE_SIZE);
        ctx.strokeRect(hp.x - HANDLE_SIZE / 2, hp.y - HANDLE_SIZE / 2, HANDLE_SIZE, HANDLE_SIZE);
      });

      // Live dimension badge
      const label = `${selection.w} × ${selection.h} px  (${selection.x}, ${selection.y})`;
      ctx.font = '500 13px "JetBrains Mono", Consolas, monospace';
      const tw = ctx.measureText(label).width;
      const bw = tw + 18;
      const bh = 26;
      const bx = Math.min(CANVAS_W - bw - 8, Math.max(8, selection.x));
      const by = selection.y >= bh + 10 ? selection.y - bh - 8 : selection.y + 8;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.fillText(label, bx + 9, by + 17);
    }

    // Magnifier loupe while choosing/drawing region
    if (cursorPt && (!selection || dragState?.mode === 'draw' || dragState?.mode === 'resize')) {
      const loupeSize = 112;
      const radius = 11;
      let lx = cursorPt.x + 22;
      let ly = cursorPt.y + 22;
      if (lx + loupeSize > CANVAS_W - 10) lx = cursorPt.x - loupeSize - 22;
      if (ly + loupeSize + 38 > CANVAS_H - 10) ly = cursorPt.y - loupeSize - 56;

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(lx - 2, ly - 2, loupeSize + 4, loupeSize + 38);
      ctx.drawImage(
        base,
        cursorPt.x - radius,
        cursorPt.y - radius,
        radius * 2,
        radius * 2,
        lx,
        ly,
        loupeSize,
        loupeSize
      );

      // Loupe crosshair
      ctx.strokeStyle = 'rgba(0, 120, 212, 0.95)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(lx + loupeSize / 2, ly);
      ctx.lineTo(lx + loupeSize / 2, ly + loupeSize);
      ctx.moveTo(lx, ly + loupeSize / 2);
      ctx.lineTo(lx + loupeSize, ly + loupeSize / 2);
      ctx.stroke();

      // Pixel RGB hex readout
      const baseCtx = base.getContext('2d');
      let hex = '#000000';
      if (baseCtx) {
        const px = baseCtx.getImageData(
          Math.max(0, Math.min(CANVAS_W - 1, Math.round(cursorPt.x))),
          Math.max(0, Math.min(CANVAS_H - 1, Math.round(cursorPt.y))),
          1,
          1
        ).data;
        hex =
          '#' +
          [px[0], px[1], px[2]]
            .map((v) => v.toString(16).padStart(2, '0').toUpperCase())
            .join('');
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '500 12px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(hex, lx + loupeSize / 2, ly + loupeSize + 15);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '400 11px "JetBrains Mono", Consolas, monospace';
      ctx.fillText(`${Math.round(cursorPt.x)}, ${Math.round(cursorPt.y)}`, lx + loupeSize / 2, ly + loupeSize + 30);
      ctx.restore();
    }
  }, [isCropping, selection, cursorPt, dragState]);

  // Reset selection when closing crop mode
  useEffect(() => {
    if (!isCropping) {
      setSelection(null);
      setDragState(null);
      setCursorPt(null);
    }
  }, [isCropping]);

  const confirmCrop = useCallback(
    async (mode: 'saveAndCopy' | 'copyOnly') => {
      if (!selection || selection.w < 4 || selection.h < 4) return;
      const base = sceneCanvasRef.current;
      if (!base) return;

      const outCanvas = document.createElement('canvas');
      outCanvas.width = selection.w;
      outCanvas.height = selection.h;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) return;

      outCtx.drawImage(
        base,
        selection.x,
        selection.y,
        selection.w,
        selection.h,
        0,
        0,
        selection.w,
        selection.h
      );

      const mime =
        config.format === 'jpg'
          ? 'image/jpeg'
          : config.format === 'bmp'
          ? 'image/bmp'
          : 'image/png';
      const dataUrl =
        config.format === 'jpg'
          ? outCanvas.toDataURL(mime, config.jpegQuality / 100)
          : outCanvas.toDataURL(mime);
      const blob = dataUrlToBlob(dataUrl);
      const hash = computeQuickHash(dataUrl);

      let copiedToClipboard = false;
      if (mode === 'copyOnly' || config.autoCopyToClipboard) {
        try {
          if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
            const pngBlob: Blob = await new Promise((resolve) =>
              outCanvas.toBlob((b) => resolve(b || blob), 'image/png')
            );
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
            copiedToClipboard = true;
          }
        } catch {
          copiedToClipboard = false;
        }
      }

      const seq = sequenceRef.current++;
      const filename = renderFilename(config.filenameTemplate, config.format, 'crop', seq);
      let savedToRealDir = false;

      if (mode === 'saveAndCopy' && config.saveCaptureToDisk) {
        savedToRealDir = await onSaveToRealDir(blob, filename);
        lastHashRef.current = hash;
      }

      const record: CaptureRecord = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        filename,
        outputPath: joinWinPath(config.outputDir, filename),
        source: 'crop',
        width: selection.w,
        height: selection.h,
        format: config.format,
        sizeBytes: blob.size,
        hash,
        createdAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        dataUrl,
        savedToRealDir,
        copiedToClipboard,
      };

      onAddRecord(record, false);
      onSetCropping(false);

      if (mode === 'copyOnly') {
        onNotify(
          copiedToClipboard ? '已复制选区图片到系统剪贴板。' : '浏览器限制剪贴板写入，已添加到记录列表。',
          copiedToClipboard ? 'success' : 'info'
        );
      } else if (savedToRealDir) {
        onNotify(`已保存至绑定目录：${filename}${copiedToClipboard ? '，并同步复制到剪贴板' : ''}`, 'success');
      } else {
        onNotify(`截图已记录为 ${record.outputPath}${copiedToClipboard ? '，并已复制到剪贴板' : ''}`, 'success');
      }
    },
    [
      selection,
      config,
      onAddRecord,
      onNotify,
      onSaveToRealDir,
      onSetCropping,
      sequenceRef,
      lastHashRef,
    ]
  );

  // Esc / Enter keyboard shortcuts during crop mode
  useEffect(() => {
    if (!isCropping) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSetCropping(false);
        onNotify('已取消本次截图。', 'info');
      } else if (e.key === 'Enter' && selection && selection.w > 4 && selection.h > 4) {
        e.preventDefault();
        confirmCrop('saveAndCopy');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCropping, selection, confirmCrop, onSetCropping, onNotify]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    return {
      x: Math.max(0, Math.min(CANVAS_W, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(CANVAS_H, (e.clientY - rect.top) * scaleY)),
    };
  };

  const findHandle = (pt: { x: number; y: number }, r: Rect): HandleDir | null => {
    for (const hp of getHandlePoints(r)) {
      if (Math.abs(pt.x - hp.x) <= 10 && Math.abs(pt.y - hp.y) <= 10) return hp.dir;
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isCropping) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toCanvasCoords(e);

    if (selection && selection.w > 4 && selection.h > 4) {
      const h = findHandle(pt, selection);
      if (h) {
        setDragState({ mode: 'resize', handle: h, startX: pt.x, startY: pt.y, origin: selection });
        return;
      }
      if (
        pt.x >= selection.x &&
        pt.x <= selection.x + selection.w &&
        pt.y >= selection.y &&
        pt.y <= selection.y + selection.h
      ) {
        setDragState({ mode: 'move', startX: pt.x, startY: pt.y, origin: selection });
        return;
      }
    }

    setDragState({
      mode: 'draw',
      startX: pt.x,
      startY: pt.y,
      origin: { x: pt.x, y: pt.y, w: 0, h: 0 },
    });
    setSelection({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isCropping) return;
    const pt = toCanvasCoords(e);
    setCursorPt(pt);

    if (!dragState) return;
    const dx = pt.x - dragState.startX;
    const dy = pt.y - dragState.startY;
    const o = dragState.origin;

    if (dragState.mode === 'draw') {
      setSelection(normalizeRect(dragState.startX, dragState.startY, pt.x, pt.y));
    } else if (dragState.mode === 'move') {
      const nx = Math.max(0, Math.min(CANVAS_W - o.w, Math.round(o.x + dx)));
      const ny = Math.max(0, Math.min(CANVAS_H - o.h, Math.round(o.y + dy)));
      setSelection({ x: nx, y: ny, w: o.w, h: o.h });
    } else if (dragState.mode === 'resize' && dragState.handle) {
      let x0 = o.x;
      let y0 = o.y;
      let x1 = o.x + o.w;
      let y1 = o.y + o.h;
      if (dragState.handle.includes('w')) x0 += dx;
      if (dragState.handle.includes('e')) x1 += dx;
      if (dragState.handle.includes('n')) y0 += dy;
      if (dragState.handle.includes('s')) y1 += dy;
      setSelection(normalizeRect(x0, y0, x1, y1));
    }
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  const handleSimulateClipboardImage = async (repeatSame = false) => {
    if (!config.clipboardAutoSave) {
      onNotify('剪贴板自动保存已关闭，请先在「参数配置」中开启。', 'warn');
      return;
    }

    const base = sceneCanvasRef.current;
    if (!base) return;

    const sampleRegions: Rect[] = [
      { x: 780, y: 92, w: 432, h: 264 },
      { x: 380, y: 150, w: 360, h: 240 },
      { x: 24, y: 20, w: 200, h: 280 },
    ];
    const seedIndex = repeatSame ? simClipSeed : (simClipSeed + 1) % sampleRegions.length;
    if (!repeatSame) setSimClipSeed(seedIndex);
    const region = sampleRegions[seedIndex];

    const c = document.createElement('canvas');
    c.width = region.w;
    c.height = region.h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(base, region.x, region.y, region.w, region.h, 0, 0, region.w, region.h);

    const mime =
      config.format === 'jpg'
        ? 'image/jpeg'
        : config.format === 'bmp'
        ? 'image/bmp'
        : 'image/png';
    const dataUrl =
      config.format === 'jpg'
        ? c.toDataURL(mime, config.jpegQuality / 100)
        : c.toDataURL(mime);
    const hash = computeQuickHash(dataUrl);

    if (config.deduplicateByHash && hash === lastHashRef.current) {
      onNotify(`哈希去重生效：检测到重复剪贴板图片 (${hash.slice(0, 8)})，已跳过保存。`, 'warn');
      return;
    }

    const blob = dataUrlToBlob(dataUrl);
    const seq = sequenceRef.current++;
    const filename = renderFilename(config.filenameTemplate, config.format, 'clipboard', seq);
    const savedToRealDir = await onSaveToRealDir(blob, filename);
    lastHashRef.current = hash;

    const record: CaptureRecord = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      filename,
      outputPath: joinWinPath(config.outputDir, filename),
      source: 'clipboard',
      width: region.w,
      height: region.h,
      format: config.format,
      sizeBytes: blob.size,
      hash,
      createdAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      dataUrl,
      savedToRealDir,
    };
    onAddRecord(record, false);
    onNotify(
      savedToRealDir
        ? `剪贴板图片已自动落盘：${filename}`
        : `剪贴板监听捕获新图片，已保存为 ${record.outputPath}`,
      'success'
    );
  };

  const handleDownloadRecord = (rec: CaptureRecord) => {
    const a = document.createElement('a');
    a.href = rec.dataUrl;
    a.download = rec.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyRecord = async (rec: CaptureRecord) => {
    try {
      const img = new Image();
      img.onload = async () => {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        c.toBlob(async (b) => {
          if (b && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]);
            onNotify(`已复制 ${rec.filename} 到剪贴板。`, 'success');
          }
        }, 'image/png');
      };
      img.src = rec.dataUrl;
    } catch {
      onNotify('当前浏览器环境不支持直接写入图片到剪贴板。', 'warn');
    }
  };

  const toolbarPosStyle = (() => {
    if (!selection || selection.w < 16 || selection.h < 16 || dragState) return null;
    const leftPct = Math.min(72, Math.max(2, ((selection.x + selection.w - 280) / CANVAS_W) * 100));
    const topBelow = selection.y + selection.h + 10;
    const topPx = topBelow + 44 < CANVAS_H ? topBelow : Math.max(8, selection.y - 48);
    return {
      left: `${leftPct}%`,
      top: `${(topPx / CANVAS_H) * 100}%`,
    };
  })();

  return (
    <div className="space-y-8">
      {/* Intro row & primary actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold tracking-tight text-[#0F172A] leading-tight">
            Windows 7 全局截图与剪贴板自动归档
          </h1>
          <p className="text-[15px] text-[#475569] leading-relaxed">
            下方画布可直接使用快捷键{' '}
            <kbd className="px-1.5 py-0.5 text-[12px] font-mono bg-white border border-[#CBD5E1] rounded text-[#0F172A]">
              {formatHotkey(config.hotkey)}
            </kbd>{' '}
            或点击右侧按钮体验矩形裁剪、实时放大镜、输出目录记忆与剪贴板哈希去重保存。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onSetCropping(!isCropping)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0063B1] hover:bg-[#005294] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span>{isCropping ? '退出裁剪模式' : `唤起截图 (${formatHotkey(config.hotkey)})`}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSimulateClipboardImage(false)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium text-[#0F172A] bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ClipboardPaste className="w-4 h-4 text-[#475569]" />
            <span>模拟剪贴板新图片</span>
          </button>

          <button
            type="button"
            onClick={onPickRealDir}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium text-[#475569] hover:text-[#0F172A] bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-4 h-4" />
            <span>{realDirHandleName ? `已绑定: ${realDirHandleName}` : '绑定真实测试目录'}</span>
          </button>
        </div>
      </div>

      {/* Quiet metadata summary bar (zero pills) */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#64748B] border-y border-[#E2E8F0] py-3">
        <span className="font-mono text-[#0F172A] truncate max-w-[340px]" title={config.outputDir}>
          输出目录: {config.outputDir}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">
          格式: {config.format.toUpperCase()}
          {config.format === 'jpg' ? ` (${config.jpegQuality}%)` : ''}
        </span>
        <span aria-hidden="true">·</span>
        <span>剪贴板自动保存: {config.clipboardAutoSave ? '已开启' : '已暂停'}</span>
        <span aria-hidden="true">·</span>
        <span>哈希去重: {config.deduplicateByHash ? '开启' : '关闭'}</span>
        <span aria-hidden="true">·</span>
        <span>也可以在页面直接按 Ctrl+V 粘贴真实图片测试监听</span>
      </div>

      {/* Interactive Win 7 Desktop Preview & Crop Overlay */}
      <div className="relative bg-[#0F172A] rounded-lg overflow-hidden border border-[#CBD5E1] shadow-sm select-none">
        <canvas
          ref={sceneCanvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="block w-full h-auto"
        />

        <canvas
          ref={overlayCanvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onDoubleClick={() => {
            if (isCropping && selection && selection.w > 4 && selection.h > 4) {
              confirmCrop('saveAndCopy');
            }
          }}
          className={`absolute inset-0 w-full h-full touch-none ${
            isCropping ? 'cursor-crosshair pointer-events-auto' : 'pointer-events-none'
          }`}
        />

        {/* Subtle instruction ribbon when cropping and no selection yet */}
        {isCropping && (!selection || selection.w < 4) && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-[#0F172A]/88 text-white text-[13px] rounded-md border border-white/15 whitespace-nowrap">
            拖动鼠标框选矩形区域 · 双击或按 Enter 确认 · 按 Esc 取消
          </div>
        )}

        {/* Floating action strip anchored near selection */}
        {isCropping && toolbarPosStyle && (
          <div
            style={toolbarPosStyle}
            className="absolute z-10 flex items-center gap-1 p-1 bg-[#0F172A]/95 rounded-md border border-white/15 shadow-lg"
          >
            <button
              type="button"
              onClick={() => confirmCrop('saveAndCopy')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0063B1] hover:bg-[#005294] rounded cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              保存并复制
            </button>
            <button
              type="button"
              onClick={() => confirmCrop('copyOnly')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#E2E8F0] hover:bg-white/10 rounded cursor-pointer whitespace-nowrap"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              仅复制
            </button>
            <button
              type="button"
              onClick={() => setSelection(null)}
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-[#CBD5E1] hover:bg-white/10 rounded cursor-pointer whitespace-nowrap"
              title="重选"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重选
            </button>
            <button
              type="button"
              onClick={() => onSetCropping(false)}
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-[#CBD5E1] hover:bg-white/10 rounded cursor-pointer whitespace-nowrap"
              title="取消"
            >
              <X className="w-3.5 h-3.5" />
              取消
            </button>
          </div>
        )}
      </div>

      {/* Captured & Clipboard Auto-Saved History */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] pb-3">
          <div className="flex items-baseline gap-3">
            <h2 className="text-base font-semibold text-[#0F172A]">保存记录</h2>
            <span className="text-[13px] text-[#64748B] tabular-nums">
              共 {records.length} 条
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleSimulateClipboardImage(true)}
              className="text-[13px] text-[#0063B1] hover:underline cursor-pointer whitespace-nowrap"
            >
              测试重复图片去重
            </button>
            {records.length > 0 && (
              <button
                type="button"
                onClick={onClearRecords}
                className="text-[13px] text-[#64748B] hover:text-[#B91C1C] cursor-pointer whitespace-nowrap"
              >
                清空列表
              </button>
            )}
          </div>
        </div>

        {records.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-[#CBD5E1] rounded-lg bg-white">
            <p className="text-sm text-[#475569]">暂无截图或剪贴板自动保存记录</p>
            <p className="text-[13px] text-[#64748B] mt-1">
              点击上方「唤起截图」拖动裁剪，或按 Ctrl+V 粘贴任意图片即可查看输出效果。
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-medium text-[#64748B]">
                  <th className="py-2.5 px-4">预览</th>
                  <th className="py-2.5 px-4">文件名与记忆路径</th>
                  <th className="py-2.5 px-4">来源</th>
                  <th className="py-2.5 px-4 text-right">尺寸</th>
                  <th className="py-2.5 px-4 text-right">大小</th>
                  <th className="py-2.5 px-4">指纹</th>
                  <th className="py-2.5 px-4">时间</th>
                  <th className="py-2.5 px-4 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-2.5 px-4 w-20">
                      <img
                        src={rec.dataUrl}
                        alt={rec.filename}
                        className="w-16 h-10 object-cover rounded border border-[#E2E8F0] bg-[#0F172A]"
                      />
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-mono font-medium text-[#0F172A]">{rec.filename}</div>
                      <div className="font-mono text-[12px] text-[#64748B] truncate max-w-[300px]">
                        {rec.outputPath}
                        {rec.savedToRealDir ? ' (已写入真实目录)' : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-[#475569] whitespace-nowrap">
                      {rec.source === 'crop' ? '矩形裁剪' : '剪贴板监听'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#334155] whitespace-nowrap">
                      {rec.width} × {rec.height}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#334155] whitespace-nowrap">
                      {formatBytes(rec.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[12px] text-[#64748B]">
                      {rec.hash.slice(0, 8)}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                      {rec.createdAt}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyRecord(rec)}
                          className="p-1.5 text-[#475569] hover:text-[#0063B1] hover:bg-[#EFF6FF] rounded cursor-pointer"
                          title="复制图片"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadRecord(rec)}
                          className="p-1.5 text-[#475569] hover:text-[#0063B1] hover:bg-[#EFF6FF] rounded cursor-pointer"
                          title="下载图片"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(rec.id)}
                          className="p-1.5 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded cursor-pointer"
                          title="移除记录"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
