#!/usr/bin/env python3
"""Build the Chrome Web Store submission ZIP (manifest.json at the ZIP root)."""
import os
import zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT_DIR = os.path.join(ROOT, "..", "downloads")
OUT = os.path.join(OUT_DIR, "tcg-profit-scanner-v1.0.0.zip")

RUNTIME_FILES = [
    "manifest.json",
    "background.js",
    "config.js",
    "content.js",
    "privacy.html",
    "lib/core.js",
    "lib/i18n.js",
    "lib/store.js",
    "popup/popup.html",
    "popup/popup.css",
    "popup/popup.js",
    "icons/icon16.png",
    "icons/icon48.png",
    "icons/icon128.png",
]


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel in RUNTIME_FILES:
            src = os.path.join(ROOT, rel)
            if not os.path.isfile(src):
                raise SystemExit(f"missing runtime file: {rel}")
            z.write(src, rel)
    with zipfile.ZipFile(OUT) as z:
        names = z.namelist()
        bad = z.testzip()
        if bad:
            raise SystemExit(f"corrupt zip entry: {bad}")
        print(f"wrote {OUT} ({os.path.getsize(OUT):,} bytes, {len(names)} files)")
        for n in names:
            print("  ", n)
        assert "manifest.json" in names and names[0] == "manifest.json"


if __name__ == "__main__":
    main()
