import argparse
import os
import random
import sys
from pathlib import Path

import cv2
import numpy as np
import pygame

# --- Configuration ---
BASE_DIR = Path(__file__).resolve().parent
DEFAULT_VIDEO_PATH = (
    BASE_DIR / "web" / "assets" / "eyes.mp4"
    if (BASE_DIR / "web" / "assets" / "eyes.mp4").exists()
    else BASE_DIR / "eyes.mp4"
)
COLS = 140                # Number of ASCII characters horizontally
CELL_W = 8                # Width of each character cell (pixels)
CELL_H = 12               # Height of each character cell (pixels)
FONT_SIZE = 12
FPS = 30
INTRO_DURATION = 2.5      # Seconds for the scatter-to-eyes intro animation
LETTERBOX_PAD_ROWS = 8    # Sleek black vertical margin when fitting letterboxed video

# Dark-to-bright ASCII characters
ASCII_CHARS = " .:-=+*#%@"
BG_COLOR = (5, 5, 5)      # Near-black background
FG_COLOR = (240, 240, 240)


def load_video_frames(path, cols):
    """Loads video frames, computes a global contrast range, and maps them to ASCII."""
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        print(f"Error: Could not open video '{path}'")
        sys.exit(1)

    raw_frames = []
    rows = None

    while True:
        ret, frame = cap.read()
        if not ret:
            break

        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        if rows is None:
            h, w = gray.shape
            # Adjust height for rectangular monospace character aspect ratio
            aspect_ratio = h / w
            rows = max(1, int(aspect_ratio * cols * (CELL_W / CELL_H)))

        small = cv2.resize(gray, (cols, rows), interpolation=cv2.INTER_AREA)
        raw_frames.append(small.astype(np.float32))

    cap.release()

    if not raw_frames:
        print("Error: No frames found in video.")
        sys.exit(1)

    # Fixed contrast range for the whole video (prevents flickering)
    stack = np.stack(raw_frames, axis=0)
    lo, hi = np.percentile(stack, 5), np.percentile(stack, 95)
    if hi - lo < 1e-5:
        hi = lo + 1.0

    num_chars = len(ASCII_CHARS) - 1
    normalized = np.clip((stack - lo) / (hi - lo), 0.0, 1.0)
    ascii_stack = (normalized * num_chars).astype(np.int32)

    return ascii_stack, rows


def trim_letterbox_rows(ascii_stack, max_window_h, pad_rows=LETTERBOX_PAD_ROWS):
    """Trim pure-black vertical letterbox bars when the full grid exceeds screen height.

    Preserves the exact ASCII characters computed from the original global contrast range,
    while framing the eyes cleanly on screen just like in the reel.
    """
    rows = ascii_stack.shape[1]
    if rows * CELL_H <= max_window_h:
        return ascii_stack, rows

    non_empty = np.any(ascii_stack > 0, axis=(0, 2))
    active_rows = np.where(non_empty)[0]
    if len(active_rows) == 0:
        return ascii_stack, rows

    top_active = int(active_rows[0])
    bottom_active = int(active_rows[-1]) + 1
    active_h = bottom_active - top_active
    max_rows = max(active_h, max_window_h // CELL_H)
    eff_pad = min(pad_rows, max(0, (max_rows - active_h) // 2))

    top = max(0, top_active - eff_pad)
    bottom = min(rows, bottom_active + eff_pad)
    trimmed = ascii_stack[:, top:bottom, :]
    return trimmed, trimmed.shape[1]


def load_monospace_font(font_size=FONT_SIZE):
    """Pick a crisp bold monospace font matching Consolas on Windows and Menlo on macOS."""
    if sys.platform == "darwin":
        # Menlo at 11pt matches Windows Consolas 12pt inside an 8x12 cell with no vertical overlap
        menlo_path = pygame.font.match_font("menlo", bold=True)
        if menlo_path:
            return pygame.font.Font(menlo_path, max(8, font_size - 1))
        return pygame.font.SysFont("couriernew,courier,monospace", font_size, bold=True)

    return pygame.font.SysFont("consolas,menlo,couriernew,courier,monospace", font_size, bold=True)


def build_intro_particles(first_frame, win_w, win_h):
    """Prepare random starting positions for the scatter-to-eyes intro animation."""
    rows, cols = first_frame.shape
    particles = []
    for r in range(rows):
        target_y = r * CELL_H
        row_data = first_frame[r]
        for c in range(cols):
            char_idx = int(row_data[c])
            if char_idx == 0:  # Skip blank space characters
                continue
            target_x = c * CELL_W
            start_x = random.randint(-50, win_w + 50)
            start_y = random.randint(-50, win_h + 50)
            particles.append((start_x, start_y, target_x, target_y, char_idx))
    return particles


def render_intro_frame(surface, char_surfaces, particles, elapsed, offset_x=0, offset_y=0):
    """Draw one frame of the cubic ease-out scatter-to-eyes intro."""
    surface.fill(BG_COLOR)
    t = min(max(elapsed / INTRO_DURATION, 0.0), 1.0)
    ease = 1.0 - (1.0 - t) ** 3

    blits = [
        (
            char_surfaces[char_idx],
            (int(sx + (tx - sx) * ease) + offset_x, int(sy + (ty - sy) * ease) + offset_y),
        )
        for sx, sy, tx, ty, char_idx in particles
    ]
    surface.blits(blits, doreturn=False)


def render_ascii_frame(surface, char_surfaces, grid, offset_x=0, offset_y=0):
    """Draw one frame of the ASCII video grid."""
    surface.fill(BG_COLOR)
    rs, cs = np.nonzero(grid)
    idxs = grid[rs, cs]
    blits = [
        (char_surfaces[int(ci)], (int(c) * CELL_W + offset_x, int(r) * CELL_H + offset_y))
        for r, c, ci in zip(rs, cs, idxs)
    ]
    surface.blits(blits, doreturn=False)


def parse_args():
    parser = argparse.ArgumentParser(description="ASCII Eyes — animated ASCII video player")
    parser.add_argument(
        "--video",
        type=Path,
        default=DEFAULT_VIDEO_PATH,
        help="Path to input video file (default: eyes.mp4)",
    )
    parser.add_argument(
        "--cols",
        type=int,
        default=COLS,
        help=f"Number of ASCII columns horizontally (default: {COLS})",
    )
    parser.add_argument(
        "--fullscreen",
        action="store_true",
        help="Start in fullscreen mode",
    )
    parser.add_argument(
        "--raw",
        action="store_true",
        help="Keep raw uncropped video height even if it exceeds screen height",
    )
    return parser.parse_args()


def main():
    args = parse_args()

    print("Loading and processing video frames...")
    ascii_stack, rows = load_video_frames(args.video, args.cols)

    os.environ.setdefault("SDL_VIDEO_CENTERED", "1")
    pygame.init()

    desktop_sizes = pygame.display.get_desktop_sizes()
    desk_w, desk_h = desktop_sizes[0] if desktop_sizes else (1920, 1080)

    if not args.raw:
        ascii_stack, rows = trim_letterbox_rows(ascii_stack, max_window_h=max(480, desk_h - 140))

    cols = args.cols
    win_w = cols * CELL_W
    win_h = rows * CELL_H

    fullscreen = args.fullscreen

    def create_screen(is_fullscreen):
        if is_fullscreen:
            return pygame.display.set_mode((desk_w, desk_h), pygame.FULLSCREEN)
        return pygame.display.set_mode((win_w, win_h))

    screen = create_screen(fullscreen)
    pygame.display.set_caption("ASCII Eyes")
    clock = pygame.time.Clock()

    font = load_monospace_font(FONT_SIZE)
    char_surfaces = [
        font.render(ch, True, FG_COLOR).convert_alpha() for ch in ASCII_CHARS
    ]

    particles = build_intro_particles(ascii_stack[0], win_w, win_h)

    running = True
    paused = False
    frame_idx = 0
    elapsed = 0.0
    num_frames = len(ascii_stack)

    # Prime clock so window creation time doesn't jump the intro animation
    clock.tick(FPS)

    while running:
        dt = min(clock.tick(FPS) / 1000.0, 0.05)

        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                running = False
            elif event.type == pygame.KEYDOWN:
                if event.key == pygame.K_ESCAPE:
                    running = False
                elif event.key == pygame.K_r:
                    elapsed = 0.0
                    frame_idx = 0
                    paused = False
                    particles = build_intro_particles(ascii_stack[0], win_w, win_h)
                elif event.key == pygame.K_SPACE:
                    paused = not paused
                elif event.key == pygame.K_f:
                    fullscreen = not fullscreen
                    screen = create_screen(fullscreen)

        if not paused:
            elapsed += dt

        sw, sh = screen.get_size()
        offset_x = (sw - win_w) // 2
        offset_y = (sh - win_h) // 2

        if elapsed < INTRO_DURATION:
            render_intro_frame(screen, char_surfaces, particles, elapsed, offset_x, offset_y)
        else:
            render_ascii_frame(screen, char_surfaces, ascii_stack[frame_idx], offset_x, offset_y)
            if not paused:
                frame_idx = (frame_idx + 1) % num_frames

        pygame.display.flip()

    pygame.quit()


if __name__ == "__main__":
    main()
