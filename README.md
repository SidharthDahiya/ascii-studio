<p align="center">
  <img src="web/favicon.svg" alt="ASCII Studio Logo" width="160" height="160" />
</p>

<h1 align="center">ASCII Studio</h1>
<p align="center"><i>Instant Online Video-to-ASCII Converter — Turn any video into crisp, customizable real-time ASCII art directly in your browser.</i></p>

**Live App:** https://ascii-studio-574075533538.asia-south1.run.app

Convert any video into crisp, real-time ASCII art directly in your browser — with a live sample showcase, 2.5-second scatter-particle intro animation, side-by-side split comparison, live style controls, and video/PNG/text export. Includes an optional native Python/Pygame desktop player.

## Features

- **100% Client-Side & Instant**: Videos are decoded locally via HTML5 Canvas (`URL.createObjectURL`) — zero server upload wait and complete privacy.
- **Multi-Stage Upload & Conversion Progress**: Live progress bar and step tracker (`Upload successful` → `Analyzing frames` → `Converting to ASCII` → `Ready to play`) with automatic black-bar detection and 5th–95th percentile contrast calibration.
- **Live ASCII Engine**:
  - Adjustable resolution (`60`–`200` columns), contrast, brightness, auto-crop, scatter intro, and luminance invert.
  - 4 character ramps (`Classic .:-=+*#%@`, `Shaded Blocks`, `Binary Matrix`, `Minimal`).
  - 5 color styles (`Classic White`, `Original Video Color`, `Matrix Phosphor Green`, `Warm Amber CRT`, `Inverted Paper`).
- **Original vs ASCII Split Compare**: Interactive wipe slider (`C` key) to compare the source video side-by-side with the live ASCII output.
- **Export Suite**: Record & download ASCII video (`.mp4`/`.webm`), save high-DPI PNG snapshots, or copy the current ASCII frame as plain text.

## Run Locally

### Web Studio
Start the local Range-capable server (for smooth HTML5 video seeking & looping):

```bash
./serve.sh
```

Then open **http://127.0.0.1:8765/**.

### Desktop Pygame Player (Optional)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python ascii.py
```

Desktop controls: `Space` Play/Pause · `R` Replay Intro · `F` Fullscreen · `Esc` Quit.

## Deploy to Google Cloud Run

The `web/` static site is packaged with a lightweight Nginx `Dockerfile` supporting HTTP byte-range (`206`) video streaming:

```bash
gcloud run deploy ascii-studio \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated
```
