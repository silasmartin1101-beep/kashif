export function generateDesktopPythonApp(): string {
  return `#!/usr/bin/env python3
"""
PageVault Desktop — Facebook Page Video Downloader
Automatically discovers all videos on a Facebook Page and downloads them one by one
directly into your chosen computer folder.

Requirements:
  pip install yt-dlp
  (Python 3.9+ with built-in tkinter)
"""

import os
import queue
import threading
import tkinter as tk
from tkinter import filedialog, messagebox, ttk

try:
    import yt_dlp
except ImportError:
    yt_dlp = None


class PageVaultDesktopApp:
    def __init__(self, root: tk.Tk) -> None:
        self.root = root
        self.root.title("PageVault — Facebook Page Video Downloader")
        self.root.geometry("860x620")
        self.root.minsize(740, 520)
        self.root.configure(bg="#F8FAFC")

        self.videos: list[dict] = []
        self.stop_event = threading.Event()
        self.ui_queue: queue.Queue = queue.Queue()
        self.download_dir = tk.StringVar(
            value=os.path.join(os.path.expanduser("~"), "Downloads", "Facebook_Page_Videos")
        )
        self.page_url = tk.StringVar()
        self.quality_var = tk.StringVar(value="Best HD (MP4)")
        self.cookies_path = tk.StringVar()

        self._build_ui()
        self.root.after(100, self._process_ui_queue)

    def _build_ui(self) -> None:
        header = tk.Frame(self.root, bg="#FFFFFF", bd=0, highlightthickness=1, highlightbackground="#E2E8F0")
        header.pack(fill="x", padx=16, pady=(16, 10))

        title = tk.Label(
            header,
            text="PageVault Desktop",
            font=("Segoe UI", 16, "bold"),
            fg="#0F172A",
            bg="#FFFFFF",
        )
        title.pack(side="left", padx=14, pady=12)

        subtitle = tk.Label(
            header,
            text="Facebook Page Batch Video Downloader (One-by-One)",
            font=("Segoe UI", 10),
            fg="#64748B",
            bg="#FFFFFF",
        )
        subtitle.pack(side="left", padx=4, pady=12)

        input_frame = tk.Frame(self.root, bg="#FFFFFF", highlightthickness=1, highlightbackground="#E2E8F0")
        input_frame.pack(fill="x", padx=16, pady=(0, 10))

        tk.Label(
            input_frame,
            text="Facebook Page Link:",
            font=("Segoe UI", 10, "bold"),
            fg="#0F172A",
            bg="#FFFFFF",
        ).grid(row=0, column=0, sticky="w", padx=14, pady=(12, 4))

        url_entry = tk.Entry(
            input_frame,
            textvariable=self.page_url,
            font=("Segoe UI", 11),
            relief="solid",
            bd=1,
        )
        url_entry.grid(row=1, column=0, columnspan=2, sticky="ew", padx=14, pady=(0, 10), ipady=6)

        self.scan_btn = tk.Button(
            input_frame,
            text="Find Videos",
            command=self.start_scan,
            bg="#1877F2",
            fg="#FFFFFF",
            font=("Segoe UI", 10, "bold"),
            relief="flat",
            padx=18,
            pady=7,
            cursor="hand2",
        )
        self.scan_btn.grid(row=1, column=2, padx=(0, 14), pady=(0, 10))

        # Folder & options row
        tk.Label(
            input_frame,
            text="Save Folder:",
            font=("Segoe UI", 9),
            fg="#475569",
            bg="#FFFFFF",
        ).grid(row=2, column=0, sticky="w", padx=14, pady=(0, 12))

        folder_entry = tk.Entry(
            input_frame,
            textvariable=self.download_dir,
            font=("Segoe UI", 9),
            relief="solid",
            bd=1,
        )
        folder_entry.grid(row=2, column=1, sticky="ew", padx=(0, 8), pady=(0, 12), ipady=3)

        tk.Button(
            input_frame,
            text="Browse...",
            command=self.choose_folder,
            bg="#F1F5F9",
            fg="#0F172A",
            font=("Segoe UI", 9),
            relief="flat",
            padx=12,
            pady=4,
        ).grid(row=2, column=2, sticky="ew", padx=(0, 14), pady=(0, 12))

        tk.Label(
            input_frame,
            text="Cookies (.txt, optional):",
            font=("Segoe UI", 9),
            fg="#475569",
            bg="#FFFFFF",
        ).grid(row=3, column=0, sticky="w", padx=14, pady=(0, 12))

        cookies_entry = tk.Entry(
            input_frame,
            textvariable=self.cookies_path,
            font=("Segoe UI", 9),
            relief="solid",
            bd=1,
        )
        cookies_entry.grid(row=3, column=1, sticky="ew", padx=(0, 8), pady=(0, 12), ipady=3)

        tk.Button(
            input_frame,
            text="Select cookies.txt",
            command=self.choose_cookies,
            bg="#F1F5F9",
            fg="#0F172A",
            font=("Segoe UI", 9),
            relief="flat",
            padx=12,
            pady=4,
        ).grid(row=3, column=2, sticky="ew", padx=(0, 14), pady=(0, 12))

        input_frame.columnconfigure(1, weight=1)

        # Controls bar
        ctrl_frame = tk.Frame(self.root, bg="#F8FAFC")
        ctrl_frame.pack(fill="x", padx=16, pady=(0, 8))

        self.download_btn = tk.Button(
            ctrl_frame,
            text="Download All One-by-One",
            command=self.start_sequential_download,
            bg="#16A34A",
            fg="#FFFFFF",
            font=("Segoe UI", 10, "bold"),
            relief="flat",
            padx=16,
            pady=6,
            state="disabled",
            cursor="hand2",
        )
        self.download_btn.pack(side="left")

        self.stop_btn = tk.Button(
            ctrl_frame,
            text="Stop",
            command=self.stop_tasks,
            bg="#DC2626",
            fg="#FFFFFF",
            font=("Segoe UI", 10, "bold"),
            relief="flat",
            padx=14,
            pady=6,
            state="disabled",
        )
        self.stop_btn.pack(side="left", padx=(8, 0))

        self.status_label = tk.Label(
            ctrl_frame,
            text="Paste a Facebook page link and click Find Videos.",
            font=("Segoe UI", 9),
            fg="#475569",
            bg="#F8FAFC",
        )
        self.status_label.pack(side="right")

        # Video table
        table_frame = tk.Frame(self.root, bg="#FFFFFF", highlightthickness=1, highlightbackground="#E2E8F0")
        table_frame.pack(fill="both", expand=True, padx=16, pady=(0, 16))

        columns = ("idx", "title", "status", "progress")
        self.tree = ttk.Treeview(table_frame, columns=columns, show="headings", height=14)
        self.tree.heading("idx", text="#")
        self.tree.heading("title", text="Video Title")
        self.tree.heading("status", text="Status")
        self.tree.heading("progress", text="Progress")

        self.tree.column("idx", width=48, anchor="center")
        self.tree.column("title", width=480, anchor="w")
        self.tree.column("status", width=130, anchor="w")
        self.tree.column("progress", width=110, anchor="e")

        scrollbar = ttk.Scrollbar(table_frame, orient="vertical", command=self.tree.yview)
        self.tree.configure(yscrollcommand=scrollbar.set)
        self.tree.pack(side="left", fill="both", expand=True)
        scrollbar.pack(side="right", fill="y")

    def choose_folder(self) -> None:
        selected = filedialog.askdirectory(initialdir=self.download_dir.get())
        if selected:
            self.download_dir.set(selected)

    def choose_cookies(self) -> None:
        selected = filedialog.askopenfilename(
            title="Select Netscape cookies.txt",
            filetypes=[("Text files", "*.txt"), ("All files", "*.*")],
        )
        if selected:
            self.cookies_path.set(selected)

    def _ensure_yt_dlp(self) -> bool:
        if yt_dlp is None:
            messagebox.showerror(
                "Missing Dependency",
                "Please install yt-dlp first:\\n\\npip install yt-dlp",
            )
            return False
        return True

    def start_scan(self) -> None:
        if not self._ensure_yt_dlp():
            return
        url = self.page_url.get().strip()
        if not url:
            messagebox.showwarning("Missing URL", "Please paste a Facebook page link first.")
            return

        self.stop_event.clear()
        self.videos.clear()
        for row in self.tree.get_children():
            self.tree.delete(row)

        self.scan_btn.configure(state="disabled")
        self.download_btn.configure(state="disabled")
        self.stop_btn.configure(state="normal")
        self.status_label.configure(text="Scanning Facebook page for videos...")

        threading.Thread(target=self._scan_worker, args=(url,), daemon=True).start()

    def _scan_worker(self, url: str) -> None:
        target = url.rstrip("/")
        if "facebook.com/" in target and not any(
            k in target for k in ("/videos", "/reel", "/watch", "?v=")
        ):
            target = f"{target}/videos"

        opts: dict = {
            "extract_flat": True,
            "quiet": True,
            "ignoreerrors": True,
        }
        cookies = self.cookies_path.get().strip()
        if cookies and os.path.exists(cookies):
            opts["cookiefile"] = cookies

        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                info = ydl.extract_info(target, download=False)
            entries = info.get("entries") if isinstance(info, dict) else None
            if entries is None and isinstance(info, dict) and info.get("webpage_url"):
                entries = [info]

            found = []
            for idx, entry in enumerate(entries or [], start=1):
                if not entry:
                    continue
                video_url = entry.get("url") or entry.get("webpage_url")
                if not video_url:
                    continue
                if not str(video_url).startswith("http"):
                    video_url = f"https://www.facebook.com/watch/?v={video_url}"
                found.append(
                    {
                        "idx": idx,
                        "title": entry.get("title") or f"Facebook Video {idx}",
                        "url": video_url,
                    }
                )
            self.ui_queue.put(("scan_done", found))
        except Exception as exc:
            self.ui_queue.put(("scan_error", str(exc)))

    def start_sequential_download(self) -> None:
        if not self._ensure_yt_dlp() or not self.videos:
            return
        os.makedirs(self.download_dir.get(), exist_ok=True)
        self.stop_event.clear()
        self.scan_btn.configure(state="disabled")
        self.download_btn.configure(state="disabled")
        self.stop_btn.configure(state="normal")
        threading.Thread(target=self._download_worker, daemon=True).start()

    def _download_worker(self) -> None:
        out_dir = self.download_dir.get()
        cookies = self.cookies_path.get().strip()
        total = len(self.videos)

        for index, item in enumerate(self.videos):
            if self.stop_event.is_set():
                break

            row_id = item["row_id"]
            self.ui_queue.put(("row_update", row_id, "Downloading", "0%"))
            self.ui_queue.put(("status", f"Downloading {index + 1} of {total}..."))

            def progress_hook(d: dict, rid=row_id) -> None:
                if d.get("status") == "downloading":
                    total_bytes = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                    downloaded = d.get("downloaded_bytes") or 0
                    pct = f"{(downloaded / total_bytes * 100):.0f}%" if total_bytes else "..."
                    self.ui_queue.put(("row_update", rid, "Downloading", pct))
                elif d.get("status") == "finished":
                    self.ui_queue.put(("row_update", rid, "Merging", "100%"))

            ydl_opts: dict = {
                "format": "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
                "outtmpl": os.path.join(out_dir, "%(title).80s_%(id)s.%(ext)s"),
                "merge_output_format": "mp4",
                "quiet": True,
                "no_warnings": True,
                "progress_hooks": [progress_hook],
            }
            if cookies and os.path.exists(cookies):
                ydl_opts["cookiefile"] = cookies

            try:
                with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                    ydl.download([item["url"]])
                self.ui_queue.put(("row_update", row_id, "Saved", "100%"))
            except Exception:
                self.ui_queue.put(("row_update", row_id, "Failed", "—"))

        self.ui_queue.put(("download_finished", None))

    def stop_tasks(self) -> None:
        self.stop_event.set()
        self.status_label.configure(text="Stopping after current item...")

    def _process_ui_queue(self) -> None:
        try:
            while True:
                msg = self.ui_queue.get_nowait()
                kind = msg[0]
                if kind == "scan_done":
                    found = msg[1]
                    for item in found:
                        rid = self.tree.insert(
                            "",
                            "end",
                            values=(f"{item['idx']:02d}", item["title"], "Queued", "0%"),
                        )
                        item["row_id"] = rid
                        self.videos.append(item)
                    self.scan_btn.configure(state="normal")
                    self.stop_btn.configure(state="disabled")
                    if self.videos:
                        self.download_btn.configure(state="normal")
                        self.status_label.configure(
                            text=f"Found {len(self.videos)} videos. Ready to download one by one."
                        )
                    else:
                        self.status_label.configure(
                            text="No videos found. Try adding cookies.txt if the page requires login."
                        )
                elif kind == "scan_error":
                    self.scan_btn.configure(state="normal")
                    self.stop_btn.configure(state="disabled")
                    self.status_label.configure(text=f"Scan error: {msg[1]}")
                elif kind == "row_update":
                    _, rid, st, pct = msg
                    vals = list(self.tree.item(rid, "values"))
                    vals[2] = st
                    vals[3] = pct
                    self.tree.item(rid, values=vals)
                elif kind == "status":
                    self.status_label.configure(text=msg[1])
                elif kind == "download_finished":
                    self.scan_btn.configure(state="normal")
                    self.download_btn.configure(state="normal" if self.videos else "disabled")
                    self.stop_btn.configure(state="disabled")
                    self.status_label.configure(
                        text=f"Completed! Files saved in {self.download_dir.get()}"
                    )
        except queue.Empty:
            pass
        self.root.after(100, self._process_ui_queue)


if __name__ == "__main__":
    app_root = tk.Tk()
    PageVaultDesktopApp(app_root)
    app_root.mainloop()
`;
}
