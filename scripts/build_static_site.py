#!/usr/bin/env python3
"""Build a clean, self-contained static dist/ bundle for Firebase Hosting & Nginx."""

from __future__ import annotations

import shutil
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT_DIR / "web"
DIST_DIR = ROOT_DIR / "dist"

REQUIRED_FILES = (
    "index.html",
    "styles.css",
    "app.js",
    "favicon.svg",
    "assets/eyes.mp4",
)


def format_size(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} B"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.1f} KB"
    return f"{num_bytes / (1024 * 1024):.2f} MB"


def build_static_site(web_dir: Path = WEB_DIR, dist_dir: Path = DIST_DIR) -> dict[str, int]:
    if not web_dir.is_dir():
        raise FileNotFoundError(f"Source directory not found: {web_dir}")

    if dist_dir.exists():
        shutil.rmtree(dist_dir)

    shutil.copytree(
        web_dir,
        dist_dir,
        ignore=shutil.ignore_patterns(".DS_Store", "*.map", "__pycache__"),
    )

    missing = [rel for rel in REQUIRED_FILES if not (dist_dir / rel).is_file()]
    if missing:
        raise FileNotFoundError(f"Missing required build artifacts in dist/: {', '.join(missing)}")

    sizes: dict[str, int] = {}
    for file_path in sorted(p for p in dist_dir.rglob("*") if p.is_file()):
        rel = file_path.relative_to(dist_dir).as_posix()
        sizes[rel] = file_path.stat().st_size

    return sizes


def main() -> int:
    sizes = build_static_site()
    total = sum(sizes.values())
    print(f"Built static bundle in {DIST_DIR} ({len(sizes)} files, {format_size(total)} total):")
    for rel, size in sizes.items():
        print(f"  - {rel:24s} {format_size(size)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
