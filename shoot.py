"""Take the three Token Radar screenshots with Playwright (headless Chromium).

1-board.jpg   : the board, default view
2-detail.jpg  : a protocol's detail drawer open (#p=steakhouse-financial)
3-filtered.jpg: a filtered view (#category=Dexs)

1440x900, JPEG. Run from the repo root; serves out/ on 127.0.0.1:8137.
"""
import os
import subprocess
import sys
import time

sys.path.insert(0, os.path.expanduser("~/.local/lib/python3.12/site-packages"))

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "out")
SHOTS = os.path.join(ROOT, "screenshots")
os.makedirs(SHOTS, exist_ok=True)

server = subprocess.Popen(
    [sys.executable, "-m", "http.server", "8137", "--bind", "127.0.0.1"],
    cwd=OUT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)
time.sleep(1.0)
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        jobs = [
            ("1-board.jpg", "http://127.0.0.1:8137/dashboard/index.html"),
            ("2-detail.jpg", "http://127.0.0.1:8137/dashboard/index.html#p=steakhouse-financial"),
            ("3-filtered.jpg", "http://127.0.0.1:8137/dashboard/index.html#category=Dexs"),
        ]
        for name, url in jobs:
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            page.goto(url, wait_until="networkidle")
            page.wait_for_timeout(600)
            page.screenshot(path=os.path.join(SHOTS, name), type="jpeg", quality=88)
            print(name, os.path.getsize(os.path.join(SHOTS, name)), "bytes")
            page.close()
        browser.close()
finally:
    server.terminate()
print("done")
