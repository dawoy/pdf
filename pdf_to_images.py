#!/usr/bin/env python3
"""
pdf_to_images.py
Windows 上的 PDF -> 图片（PNG/JPEG）工具
支持：命令行模式 & 简单 Tkinter GUI
依赖：pymupdf
Usage (CLI):
  python pdf_to_images.py --input "C:\path\file.pdf" --output "C:\out" --format png --dpi 300 --pages 1,3-5
Run without args to open GUI.
"""
import os
import argparse
import fitz  # PyMuPDF
import threading
import tkinter as tk
from tkinter import filedialog, messagebox, ttk


def parse_pages(pages_str, page_count):
    """解析页码字符串 like '1,3-5,7'，返回0-based页索引列表"""
    if not pages_str or pages_str.lower() == "all":
        return list(range(page_count))
    pages = set()
    for part in pages_str.split(','):
        part = part.strip()
        if not part:
            continue
        if '-' in part:
            a, b = part.split('-', 1)
            a = int(a); b = int(b)
            for p in range(a-1, b):
                if 0 <= p < page_count:
                    pages.add(p)
        else:
            p = int(part) - 1
            if 0 <= p < page_count:
                pages.add(p)
    return sorted(pages)


def save_pixmap(pix, out_path, fmt):
    if fmt.lower() in ('jpg', 'jpeg'):
        # convert to RGB if necessary
        if pix.n < 4:  # GRAY or RGB
            pix.save(out_path)
        else:
            pix2 = fitz.Pixmap(fitz.csRGB, pix)
            pix2.save(out_path)
            pix2 = None
    else:
        # PNG supports alpha
        pix.save(out_path)


def convert_pdf(input_path, output_dir, img_format='png', dpi=150, pages_spec='all', prefix='page'):
    if not os.path.isfile(input_path):
        raise FileNotFoundError(f"输入文件不存在: {input_path}")
    os.makedirs(output_dir, exist_ok=True)

    doc = fitz.open(input_path)
    page_count = doc.page_count
    pages = parse_pages(pages_spec, page_count)
    if not pages:
        raise ValueError("没有要导出的页码（检查 --pages 参数）")

    mat = fitz.Matrix(dpi / 72.0, dpi / 72.0)
    out_files = []
    for i in pages:
        page = doc.load_page(i)
        pix = page.get_pixmap(matrix=mat)
        out_name = f"{prefix}_{i+1:04d}.{img_format.lower()}"
        out_path = os.path.join(output_dir, out_name)
        save_pixmap(pix, out_path, img_format)
        out_files.append(out_path)
    doc.close()
    return out_files

# ---------------------------
# CLI 部分
# ---------------------------
def cli_main():
    parser = argparse.ArgumentParser(description="PDF -> 图片（PNG/JPEG）转换工具（Windows）")
    parser.add_argument('--input', '-i', help='输入 PDF 文件路径')
    parser.add_argument('--output', '-o', help='输出目录（默认：当前目录下 output_pdf_images）')
    parser.add_argument('--format', '-f', choices=['png', 'jpg', 'jpeg'], default='png', help='图片格式')
    parser.add_argument('--dpi', '-d', type=int, default=150, help='导出分辨率 DPI，默认150')
    parser.add_argument('--pages', '-p', default='all', help="要导出的页码，格式：all 或 1,3-5,7")
    parser.add_argument('--prefix', default='page', help='输出文件名前缀，默认 page')
    args = parser.parse_args()
    if not args.input:
        print("未指定输入文件，打开 GUI。")
        run_gui()
        return
    out_dir = args.output or os.path.join(os.getcwd(), 'output_pdf_images')
    print("开始转换...")
    files = convert_pdf(args.input, out_dir, img_format=args.format, dpi=args.dpi, pages_spec=args.pages, prefix=args.prefix)
    print(f"完成，共导出 {len(files)} 张图片，保存在: {out_dir}")

# ---------------------------
# 简单 GUI（Tkinter）
# ---------------------------
class App:
    def __init__(self, root):
        self.root = root
        root.title("PDF 转图片工具")
        root.geometry("520x260")
        self.input_var = tk.StringVar()
        self.output_var = tk.StringVar(value=os.path.join(os.getcwd(), 'output_pdf_images'))
        self.format_var = tk.StringVar(value='png')
        self.dpi_var = tk.IntVar(value=150)
        self.pages_var = tk.StringVar(value='all')
        self.prefix_var = tk.StringVar(value='page')

        frm = ttk.Frame(root, padding=10)
        frm.pack(fill='both', expand=True)

        ttk.Label(frm, text="PDF 文件:").grid(row=0, column=0, sticky='w')
        ttk.Entry(frm, textvariable=self.input_var, width=50).grid(row=0, column=1, padx=5)
        ttk.Button(frm, text="选择", command=self.select_input).grid(row=0, column=2)

        ttk.Label(frm, text="输出目录:").grid(row=1, column=0, sticky='w', pady=6)
        ttk.Entry(frm, textvariable=self.output_var, width=50).grid(row=1, column=1, padx=5)
        ttk.Button(frm, text="选择", command=self.select_output).grid(row=1, column=2)

        ttk.Label(frm, text="图片格式:").grid(row=2, column=0, sticky='w')
        ttk.Combobox(frm, textvariable=self.format_var, values=['png','jpg'], width=10).grid(row=2, column=1, sticky='w')

        ttk.Label(frm, text="DPI:").grid(row=3, column=0, sticky='w', pady=6)
        ttk.Entry(frm, textvariable=self.dpi_var, width=10).grid(row=3, column=1, sticky='w')

        ttk.Label(frm, text="页码 (all 或 1,3-5):").grid(row=4, column=0, sticky='w')
        ttk.Entry(frm, textvariable=self.pages_var, width=20).grid(row=4, column=1, sticky='w')

        ttk.Label(frm, text="文件名前缀:").grid(row=5, column=0, sticky='w')
        ttk.Entry(frm, textvariable=self.prefix_var, width=20).grid(row=5, column=1, sticky='w')

        self.progress = ttk.Progressbar(frm, length=400, mode='determinate')
        self.progress.grid(row=6, column=0, columnspan=3, pady=10)

        btn = ttk.Button(frm, text="开始转换", command=self.start_convert)
        btn.grid(row=7, column=1)

    def select_input(self):
        p = filedialog.askopenfilename(filetypes=[("PDF files","*.pdf"),("All files","*.*")])
        if p:
            self.input_var.set(p)

    def select_output(self):
        p = filedialog.askdirectory()
        if p:
            self.output_var.set(p)

    def start_convert(self):
        input_path = self.input_var.get().strip()
        if not input_path:
            messagebox.showwarning("警告", "请选择 PDF 文件")
            return
        try:
            dpi = int(self.dpi_var.get())
        except:
            messagebox.showwarning("警告", "DPI 必须是整数")
            return
        t = threading.Thread(target=self._convert_thread, args=(input_path, self.output_var.get(), self.format_var.get(), dpi, self.pages_var.get(), self.prefix_var.get()))
        t.daemon = True
        t.start()

    def _convert_thread(self, input_path, out_dir, fmt, dpi, pages, prefix):
        try:
            doc = fitz.open(input_path)
            page_count = doc.page_count
            pages_list = parse_pages(pages, page_count)
            total = len(pages_list)
            self.progress['maximum'] = total
            mat = fitz.Matrix(dpi/72.0, dpi/72.0)
            os.makedirs(out_dir, exist_ok=True)
            idx = 0
            for i in pages_list:
                page = doc.load_page(i)
                pix = page.get_pixmap(matrix=mat)
                out_name = f"{prefix}_{i+1:04d}.{fmt}"
                out_path = os.path.join(out_dir, out_name)
                save_pixmap(pix, out_path, fmt)
                idx += 1
                self.progress['value'] = idx
            doc.close()
            messagebox.showinfo("完成", f"导出完成，共 {total} 张图片，保存在：\n{out_dir}")
            self.progress['value'] = 0
        except Exception as e:
            messagebox.showerror("错误", str(e))
            self.progress['value'] = 0


def run_gui():
    root = tk.Tk()
    app = App(root)
    root.mainloop()

if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1:
        cli_main()
    else:
        run_gui()
