# -*- coding: utf-8 -*-
"""
winshot7.py — Windows 7 轻量全局截图工具 (Python 3.8 兼容版)
默认快捷键: Ctrl + Alt + A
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

DEFAULT_OUTPUT_DIR = "D:\\Screenshots"
DEFAULT_TEMPLATE = "Shot_{yyyyMMdd}_{HHmmss}"
DEFAULT_FORMAT = "png"
DEFAULT_JPEG_QUALITY = 92
AUTO_COPY = True
CLIPBOARD_AUTO_SAVE = True
DEDUP_BY_HASH = True
SAVE_TO_DISK = True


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

        print(f"[WinShot7 Python] 已启动，按 Ctrl + Alt + A 开始截图；保存目录: {self.cfg.get('General', 'OutputDir', fallback=DEFAULT_OUTPUT_DIR)}")

    def hotkey_loop(self):
        user32 = ctypes.windll.user32
        mod = 0x4000 | 0x0001 | 0x0002
        vk = 0x41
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
