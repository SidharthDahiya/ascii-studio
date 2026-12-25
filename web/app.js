(() => {
  'use strict';

  // --- ASCII Engine Constants ---
  const CELL_W = 8;
  const CELL_H = 12;
  const FONT_SIZE = 11; // Crisp inside 8x12 cell across macOS Menlo & Windows Consolas
  const INTRO_DURATION = 2.5; // Seconds for scatter-to-frame cubic ease-out intro
  const SAMPLE_VIDEO_URL = 'assets/eyes.mp4';

  // Pre-measured contrast & crop calibration for the built-in sample clip (720x1280)
  const SAMPLE_CALIBRATION = {
    lo: 0,
    hi: 221,
    cropTop: 426 / 1280,
    cropBottom: 855 / 1280,
    cropLeft: 0,
    cropRight: 1,
    padRows: 7,
  };

  const CHARSETS = {
    classic: ' .:-=+*#%@',
    detailed: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
    blocks: ' ░▒▓█',
    binary: ' 01',
    minimal: ' .:+@#',
  };

  const THEMES = {
    white: { bg: '#050505', fg: '#f0f0f0', colorMode: false },
    color: { bg: '#050505', fg: '#f0f0f0', colorMode: true },
    matrix: { bg: '#030a05', fg: '#39ff7a', colorMode: false },
    amber: { bg: '#090602', fg: '#ffb347', colorMode: false },
    paper: { bg: '#f5f5f2', fg: '#111111', colorMode: false },
  };

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // --- DOM Elements ---
  const canvas = document.getElementById('ascii-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const video = document.getElementById('source-video');
  const viewportShell = document.getElementById('viewport-shell');

  const stageTitle = document.getElementById('stage-title');
  const sourceBadge = document.getElementById('source-badge');
  const metricGrid = document.getElementById('metric-grid');
  const metricFps = document.getElementById('metric-fps');
  const metricCells = document.getElementById('metric-cells');

  // Navigation & Banner Progress Elements
  const navSample = document.getElementById('nav-sample');
  const navCompare = document.getElementById('nav-compare');
  const navReplay = document.getElementById('nav-replay');
  const btnHeaderUpload = document.getElementById('btn-header-upload');
  const btnBannerUpload = document.getElementById('btn-banner-upload');
  const btnPanelSample = document.getElementById('btn-panel-sample');
  const btnReset = document.getElementById('btn-reset');

  const statusBanner = document.getElementById('status-banner');
  const bannerIdle = document.getElementById('banner-idle');
  const bannerProgress = document.getElementById('banner-progress');
  const progressHeadline = document.getElementById('progress-headline');
  const progressSub = document.getElementById('progress-sub');
  const progressPercent = document.getElementById('progress-percent');
  const conversionProgress = document.getElementById('conversion-progress');
  const progressIconCheck = document.getElementById('progress-icon-check');
  const progressIconSpin = document.getElementById('progress-icon-spin');
  const progressIconError = document.getElementById('progress-icon-error');
  const btnDismissProgress = document.getElementById('btn-dismiss-progress');
  const stepUpload = document.getElementById('step-upload');
  const stepAnalyze = document.getElementById('step-analyze');
  const stepConvert = document.getElementById('step-convert');
  const stepReady = document.getElementById('step-ready');

  const miniUploadStatus = document.getElementById('mini-upload-status');
  const miniUploadText = document.getElementById('mini-upload-text');

  const stagePill = document.getElementById('stage-pill');
  const stagePillText = document.getElementById('stage-pill-text');
  const dropOverlay = document.getElementById('drop-overlay');
  const uploadDropzone = document.getElementById('upload-dropzone');
  const uploadInput = document.getElementById('video-upload');
  const uploadError = document.getElementById('upload-error');

  const btnPlayPause = document.getElementById('btn-play-pause');
  const playPauseLabel = document.getElementById('play-pause-label');
  const iconPlay = document.getElementById('icon-play');
  const iconPause = document.getElementById('icon-pause');
  const btnReplayIntro = document.getElementById('btn-replay-intro');
  const seekSlider = document.getElementById('seek-slider');
  const timecodeEl = document.getElementById('timecode');
  const btnMute = document.getElementById('btn-mute');
  const iconMuted = document.getElementById('icon-muted');
  const iconUnmuted = document.getElementById('icon-unmuted');
  const btnCompare = document.getElementById('btn-compare');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const splitHandle = document.getElementById('split-handle');

  const colsSlider = document.getElementById('cols-slider');
  const colsValue = document.getElementById('cols-value');
  const charsetSelect = document.getElementById('charset-select');
  const themeSelect = document.getElementById('theme-select');
  const contrastSlider = document.getElementById('contrast-slider');
  const contrastValue = document.getElementById('contrast-value');
  const brightnessSlider = document.getElementById('brightness-slider');
  const brightnessValue = document.getElementById('brightness-value');
  const chkAutocrop = document.getElementById('chk-autocrop');
  const chkIntro = document.getElementById('chk-intro');
  const chkInvert = document.getElementById('chk-invert');

  const btnRecord = document.getElementById('btn-record');
  const recordLabel = document.getElementById('record-label');
  const btnSnapshot = document.getElementById('btn-snapshot');
  const btnCopyText = document.getElementById('btn-copy-text');
  const copyLabel = document.getElementById('copy-label');
  const announcer = document.getElementById('status-announcer');

  // --- Offscreen Working Canvases ---
  const sampleCanvas = document.createElement('canvas');
  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

  const analyzeCanvas = document.createElement('canvas');
  const analyzeCtx = analyzeCanvas.getContext('2d', { willReadFrequently: true });

  const atlasCanvas = document.createElement('canvas');
  const atlasCtx = atlasCanvas.getContext('2d');

  // --- Application State ---
  const state = {
    isSample: true,
    sourceName: 'eyes.mp4',
    objectUrl: null,
    loadSessionId: 0,

    cols: 140,
    rows: 56,
    padRows: 7,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    logicalW: 140 * CELL_W,
    logicalH: (56 + 14) * CELL_H,

    charsetKey: 'classic',
    chars: CHARSETS.classic,
    themeKey: 'white',
    contrast: 1.0,
    brightness: 0,
    autoCrop: true,
    playIntro: !prefersReducedMotion.matches,
    invert: false,

    // Calibrated per-video range & crop (normalized 0..1)
    lo: SAMPLE_CALIBRATION.lo,
    hi: SAMPLE_CALIBRATION.hi,
    needsAdaptiveCalibration: false,
    cropTop: SAMPLE_CALIBRATION.cropTop,
    cropBottom: SAMPLE_CALIBRATION.cropBottom,
    cropLeft: 0,
    cropRight: 1,

    // Playback & Intro Animation
    ready: false,
    isPlaying: true,
    isSeeking: false,
    introActive: false,
    introStartTime: 0,
    particles: [],
    lastIndices: null,
    lastVideoTime: -1,
    forceRender: true,

    // Split Compare
    compareMode: false,
    splitRatio: 0.5,

    // FPS Telemetry
    fpsFrames: 0,
    fpsLastStamp: performance.now(),

    // MediaRecorder Export
    mediaRecorder: null,
    recordedChunks: [],
    recordStartTime: 0,
    recordMimeType: 'video/webm',
  };

  if (prefersReducedMotion.matches) {
    chkIntro.checked = false;
  }

  // --- Helpers ---
  function announce(message) {
    announcer.textContent = '';
    requestAnimationFrame(() => {
      announcer.textContent = message;
    });
  }

  function showError(msg) {
    if (!msg) {
      uploadError.hidden = true;
      uploadError.textContent = '';
      return;
    }
    uploadError.textContent = msg;
    uploadError.hidden = false;
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function getTheme() {
    return THEMES[state.themeKey] || THEMES.white;
  }

  // --- Upload & ASCII Conversion Progress UI ---
  function setStepStates(activeStage) {
    // stages: 'upload' | 'analyze' | 'convert' | 'ready'
    const order = ['upload', 'analyze', 'convert', 'ready'];
    const els = [stepUpload, stepAnalyze, stepConvert, stepReady];
    const activeIdx = order.indexOf(activeStage);

    els.forEach((el, idx) => {
      el.classList.remove('is-done', 'is-active');
      if (activeStage === 'ready' || idx < activeIdx) {
        el.classList.add('is-done');
      } else if (idx === activeIdx) {
        el.classList.add('is-active');
      }
    });
  }

  function setProgressBanner({ mode, percent, headline, sub, stage }) {
    // mode: 'idle' | 'working' | 'complete' | 'error'
    statusBanner.classList.remove('is-complete', 'is-error');

    if (mode === 'idle') {
      bannerIdle.hidden = false;
      bannerProgress.hidden = true;
      miniUploadStatus.hidden = true;
      return;
    }

    bannerIdle.hidden = true;
    bannerProgress.hidden = false;

    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    conversionProgress.value = clamped;
    progressPercent.textContent = `${clamped}%`;
    progressHeadline.textContent = headline;
    progressSub.textContent = sub;
    progressSub.title = sub;

    if (stage) {
      setStepStates(stage);
    }

    const isWorking = mode === 'working';
    const isComplete = mode === 'complete';
    const isError = mode === 'error';

    if (isComplete) statusBanner.classList.add('is-complete');
    if (isError) statusBanner.classList.add('is-error');

    progressIconSpin.toggleAttribute('hidden', !isWorking);
    progressIconCheck.toggleAttribute('hidden', !isComplete);
    progressIconError.toggleAttribute('hidden', !isError);
    btnDismissProgress.hidden = isWorking;

    miniUploadStatus.hidden = isError;
    miniUploadStatus.classList.toggle('is-done', isComplete);
    const miniMsg = isComplete
      ? `Converted ${state.sourceName}`
      : `Converting to ASCII (${clamped}%)…`;
    miniUploadText.textContent = miniMsg;
    miniUploadText.title = miniMsg;
  }

  // --- Slider CSS Custom Property Sync (per Modern Web Guidance slider guide) ---
  function syncSliderVars(input) {
    input.style.setProperty('--attr-min', input.min || '0');
    input.style.setProperty('--attr-max', input.max || '100');
    input.style.setProperty('--control-value', input.value);
  }

  // --- Pre-render Crisp High-DPI Glyph Atlas ---
  function rebuildGlyphAtlas() {
    const chars = state.chars;
    const theme = getTheme();
    const dpr = state.dpr;
    const cellWpx = Math.round(CELL_W * dpr);
    const cellHpx = Math.round(CELL_H * dpr);

    atlasCanvas.width = chars.length * cellWpx;
    atlasCanvas.height = cellHpx;

    atlasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    atlasCtx.fillStyle = theme.bg;
    atlasCtx.fillRect(0, 0, chars.length * CELL_W, CELL_H);

    atlasCtx.font = `700 ${FONT_SIZE}px "JetBrains Mono", "Menlo", "SF Mono", "Consolas", ui-monospace, monospace`;
    atlasCtx.textAlign = 'center';
    atlasCtx.textBaseline = 'middle';
    atlasCtx.fillStyle = theme.fg;

    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ch === ' ') continue;
      atlasCtx.fillText(ch, i * CELL_W + CELL_W * 0.5, CELL_H * 0.54);
    }
  }

  // --- Compute Grid Geometry & Canvas Dimensions ---
  function updateGeometry() {
    if (!video.videoWidth || !video.videoHeight) return;

    const vw = video.videoWidth;
    const vh = video.videoHeight;

    let cropTop = 0;
    let cropBottom = 1;
    let cropLeft = 0;
    let cropRight = 1;

    if (state.autoCrop) {
      cropTop = state.cropTop;
      cropBottom = state.cropBottom;
      cropLeft = state.cropLeft;
      cropRight = state.cropRight;
    }

    const activeW = Math.max(1, vw * (cropRight - cropLeft));
    const activeH = Math.max(1, vh * (cropBottom - cropTop));
    const aspectRatio = activeH / activeW;

    state.rows = Math.max(8, Math.round(aspectRatio * state.cols * (CELL_W / CELL_H)));

    if (state.isSample && state.autoCrop) {
      state.padRows = Math.max(3, Math.round(state.rows * 0.12));
    } else if (state.autoCrop && aspectRatio < 0.72) {
      state.padRows = Math.max(2, Math.round(state.rows * 0.08));
    } else {
      state.padRows = 0;
    }

    sampleCanvas.width = state.cols;
    sampleCanvas.height = state.rows;

    state.logicalW = state.cols * CELL_W;
    state.logicalH = (state.rows + state.padRows * 2) * CELL_H;

    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(state.logicalW * state.dpr);
    canvas.height = Math.round(state.logicalH * state.dpr);

    rebuildGlyphAtlas();

    const totalCells = state.cols * state.rows;
    metricGrid.textContent = `${state.cols} × ${state.rows}`;
    metricCells.textContent = `${totalCells.toLocaleString()} cells`;
    state.forceRender = true;
  }

  // --- Instant Frame Analysis (Auto Letterbox Crop + 5th/95th Percentile Contrast) ---
  function analyzeUploadedFrame() {
    if (!video.videoWidth || !video.videoHeight) return;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const aw = 160;
    const ah = Math.max(32, Math.round((vh / vw) * aw));
    analyzeCanvas.width = aw;
    analyzeCanvas.height = ah;
    analyzeCtx.drawImage(video, 0, 0, aw, ah);

    const data = analyzeCtx.getImageData(0, 0, aw, ah).data;
    const hist = new Uint32Array(256);
    const rowMax = new Uint8Array(ah);
    const colMax = new Uint8Array(aw);

    for (let y = 0; y < ah; y++) {
      const rowOffset = y * aw * 4;
      for (let x = 0; x < aw; x++) {
        const i = rowOffset + x * 4;
        const lum = (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8;
        hist[lum]++;
        if (lum > rowMax[y]) rowMax[y] = lum;
        if (lum > colMax[x]) colMax[x] = lum;
      }
    }

    const total = aw * ah;
    const p5Target = total * 0.05;
    const p95Target = total * 0.95;
    let cum = 0;
    let lo = 0;
    let hi = 255;
    let foundLo = false;
    for (let v = 0; v < 256; v++) {
      cum += hist[v];
      if (!foundLo && cum >= p5Target) {
        lo = v;
        foundLo = true;
      }
      if (cum >= p95Target) {
        hi = v;
        break;
      }
    }

    if (hi - lo < 24) {
      state.lo = 0;
      state.hi = 220;
      state.needsAdaptiveCalibration = true;
      state.cropTop = 0;
      state.cropBottom = 1;
      state.cropLeft = 0;
      state.cropRight = 1;
      return;
    }

    state.lo = lo;
    state.hi = hi;
    state.needsAdaptiveCalibration = false;

    const threshold = 14;
    let top = 0;
    while (top < ah && rowMax[top] <= threshold) top++;
    let bottom = ah - 1;
    while (bottom > top && rowMax[bottom] <= threshold) bottom--;

    if (bottom - top >= ah * 0.18 && (top + (ah - 1 - bottom)) >= ah * 0.08) {
      state.cropTop = top / ah;
      state.cropBottom = (bottom + 1) / ah;
    } else {
      state.cropTop = 0;
      state.cropBottom = 1;
    }

    let left = 0;
    while (left < aw && colMax[left] <= threshold) left++;
    let right = aw - 1;
    while (right > left && colMax[right] <= threshold) right--;

    if (right - left >= aw * 0.25 && (left + (aw - 1 - right)) >= aw * 0.08) {
      state.cropLeft = left / aw;
      state.cropRight = (right + 1) / aw;
    } else {
      state.cropLeft = 0;
      state.cropRight = 1;
    }
  }

  // --- Sample Active Video Frame into ASCII Indices + RGB ---
  function sampleCurrentFrame() {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const sx = state.autoCrop ? vw * state.cropLeft : 0;
    const sy = state.autoCrop ? vh * state.cropTop : 0;
    const sw = state.autoCrop ? vw * (state.cropRight - state.cropLeft) : vw;
    const sh = state.autoCrop ? vh * (state.cropBottom - state.cropTop) : vh;

    sampleCtx.drawImage(video, sx, sy, sw, sh, 0, 0, state.cols, state.rows);
    const imgData = sampleCtx.getImageData(0, 0, state.cols, state.rows).data;

    if (state.needsAdaptiveCalibration) {
      let maxLum = 0;
      for (let i = 0; i < imgData.length; i += 16) {
        const l = (77 * imgData[i] + 150 * imgData[i + 1] + 29 * imgData[i + 2]) >> 8;
        if (l > maxLum) maxLum = l;
      }
      if (maxLum > 45) {
        analyzeUploadedFrame();
        updateGeometry();
      }
    }

    const total = state.cols * state.rows;
    const indices = new Uint8Array(total);
    const numChars = state.chars.length - 1;
    const invRange = 1 / Math.max(1, state.hi - state.lo);
    const contrast = state.contrast;
    const brightness = state.brightness;
    const invert = state.invert;

    for (let p = 0; p < total; p++) {
      const o = p * 4;
      let lum = (77 * imgData[o] + 150 * imgData[o + 1] + 29 * imgData[o + 2]) >> 8;
      lum += brightness;

      let norm = (lum - state.lo) * invRange;
      if (contrast !== 1.0) {
        norm = (norm - 0.5) * contrast + 0.5;
      }
      if (norm < 0) norm = 0;
      else if (norm > 1) norm = 1;

      if (invert) norm = 1 - norm;

      indices[p] = (norm * numChars) | 0;
    }

    return { indices, imgData, sx, sy, sw, sh };
  }

  // --- Build 2.5s Scatter Intro Particles ---
  function startScatterIntro() {
    if (!state.ready || !video.videoWidth) return;

    const { indices, imgData } = sampleCurrentFrame();
    const particles = [];
    const offsetY = state.padRows * CELL_H;
    const winW = state.logicalW;
    const winH = state.logicalH;

    for (let r = 0; r < state.rows; r++) {
      const targetY = offsetY + r * CELL_H;
      const rowStart = r * state.cols;
      for (let c = 0; c < state.cols; c++) {
        const p = rowStart + c;
        const ci = indices[p];
        if (ci === 0) continue;

        const targetX = c * CELL_W;
        const startX = Math.random() * (winW + 100) - 50;
        const startY = Math.random() * (winH + 100) - 50;
        const o = p * 4;

        particles.push({
          sx: startX,
          sy: startY,
          tx: targetX,
          ty: targetY,
          ci,
          r: imgData[o],
          g: imgData[o + 1],
          b: imgData[o + 2],
        });
      }
    }

    state.particles = particles;
    state.introActive = true;
    state.introStartTime = performance.now();
    video.pause();
    updateStagePill();
  }

  // --- Draw Intro Particle Frame (Cubic Ease-Out) ---
  function drawIntroFrame(now) {
    const elapsed = (now - state.introStartTime) / 1000;
    const t = Math.min(Math.max(elapsed / INTRO_DURATION, 0), 1);
    const ease = 1 - Math.pow(1 - t, 3);

    const theme = getTheme();
    const dpr = state.dpr;
    const cellWpx = Math.round(CELL_W * dpr);
    const cellHpx = Math.round(CELL_H * dpr);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const particles = state.particles;
    if (theme.colorMode) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `700 ${FONT_SIZE}px "JetBrains Mono", "Menlo", "SF Mono", "Consolas", ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        const x = pt.sx + (pt.tx - pt.sx) * ease;
        const y = pt.sy + (pt.ty - pt.sy) * ease;
        ctx.fillStyle = `rgb(${pt.r},${pt.g},${pt.b})`;
        ctx.fillText(state.chars[pt.ci], x + CELL_W * 0.5, y + CELL_H * 0.54);
      }
    } else {
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        const x = Math.round((pt.sx + (pt.tx - pt.sx) * ease) * dpr);
        const y = Math.round((pt.sy + (pt.ty - pt.sy) * ease) * dpr);
        ctx.drawImage(
          atlasCanvas,
          pt.ci * cellWpx,
          0,
          cellWpx,
          cellHpx,
          x,
          y,
          cellWpx,
          cellHpx
        );
      }
    }

    if (t >= 1) {
      state.introActive = false;
      state.forceRender = true;
      updateStagePill();
      if (state.isPlaying) {
        video.play().catch(() => {});
      }
    }
  }

  // --- Draw Live Video ASCII Frame (+ Optional Split Original Compare) ---
  function drawLiveAsciiFrame() {
    const { indices, imgData, sx, sy, sw, sh } = sampleCurrentFrame();
    const theme = getTheme();
    const dpr = state.dpr;
    const cellWpx = Math.round(CELL_W * dpr);
    const cellHpx = Math.round(CELL_H * dpr);
    const offsetY = state.padRows * CELL_H;
    const offsetYpx = Math.round(offsetY * dpr);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const startCol = state.compareMode
      ? Math.max(0, Math.floor(state.splitRatio * state.cols))
      : 0;

    if (theme.colorMode) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `700 ${FONT_SIZE}px "JetBrains Mono", "Menlo", "SF Mono", "Consolas", ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let r = 0; r < state.rows; r++) {
        const y = offsetY + r * CELL_H + CELL_H * 0.54;
        const rowStart = r * state.cols;
        for (let c = startCol; c < state.cols; c++) {
          const p = rowStart + c;
          const ci = indices[p];
          if (ci === 0) continue;
          const o = p * 4;
          ctx.fillStyle = `rgb(${imgData[o]},${imgData[o + 1]},${imgData[o + 2]})`;
          ctx.fillText(state.chars[ci], c * CELL_W + CELL_W * 0.5, y);
        }
      }
    } else {
      for (let r = 0; r < state.rows; r++) {
        const dy = offsetYpx + r * cellHpx;
        const rowStart = r * state.cols;
        for (let c = startCol; c < state.cols; c++) {
          const ci = indices[rowStart + c];
          if (ci === 0) continue;
          ctx.drawImage(
            atlasCanvas,
            ci * cellWpx,
            0,
            cellWpx,
            cellHpx,
            c * cellWpx,
            dy,
            cellWpx,
            cellHpx
          );
        }
      }
    }

    if (state.compareMode && state.splitRatio > 0.002) {
      const splitPx = Math.round(canvas.width * state.splitRatio);
      const videoDestH = Math.round(state.rows * CELL_H * dpr);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      ctx.rect(0, 0, splitPx, canvas.height);
      ctx.clip();
      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, splitPx, canvas.height);
      ctx.drawImage(video, sx, sy, sw, sh, 0, offsetYpx, canvas.width, videoDestH);
      ctx.restore();
    }

    state.lastIndices = indices;
  }

  // --- Main Render Loop ---
  function tick(now) {
    requestAnimationFrame(tick);

    if (!state.ready) return;

    if (state.mediaRecorder && state.mediaRecorder.state === 'recording') {
      const recSec = (now - state.recordStartTime) / 1000;
      const formatted = formatTime(recSec);
      recordLabel.textContent = `Stop & save (${formatted})`;
      stagePillText.textContent = `REC ${formatted}`;
    }

    if (state.introActive) {
      drawIntroFrame(now);
      updateFpsCounter(now);
      return;
    }

    const curTime = video.currentTime;
    if (state.forceRender || curTime !== state.lastVideoTime) {
      drawLiveAsciiFrame();
      state.lastVideoTime = curTime;
      state.forceRender = false;
      updateFpsCounter(now);
    }

    if (!state.isSeeking && Number.isFinite(video.duration) && video.duration > 0) {
      seekSlider.value = String(Math.round((curTime / video.duration) * 1000));
      timecodeEl.textContent = `${formatTime(curTime)} / ${formatTime(video.duration)}`;
      syncSliderVars(seekSlider);
    }
  }

  function updateFpsCounter(now) {
    state.fpsFrames++;
    const delta = now - state.fpsLastStamp;
    if (delta >= 600) {
      const fps = Math.round((state.fpsFrames * 1000) / delta);
      metricFps.textContent = `${Math.min(fps, 60)} FPS`;
      state.fpsFrames = 0;
      state.fpsLastStamp = now;
    }
  }

  // --- UI State Updaters ---
  function updatePlayPauseUI() {
    playPauseLabel.textContent = state.isPlaying ? 'Pause' : 'Play';
    iconPause.toggleAttribute('hidden', !state.isPlaying);
    iconPlay.toggleAttribute('hidden', state.isPlaying);
  }

  function updateMuteUI() {
    iconMuted.toggleAttribute('hidden', !video.muted);
    iconUnmuted.toggleAttribute('hidden', video.muted);
    btnMute.setAttribute('aria-label', video.muted ? 'Unmute video audio' : 'Mute video audio');
  }

  function updateStagePill() {
    const isRec = state.mediaRecorder && state.mediaRecorder.state === 'recording';
    if (isRec) {
      stagePill.hidden = false;
      stagePill.classList.add('is-recording');
      return;
    }
    stagePill.classList.remove('is-recording');
    if (state.introActive) {
      stagePill.hidden = false;
      stagePillText.textContent = 'SCATTER INTRO';
    } else {
      stagePill.hidden = true;
    }
  }

  function syncNavPills() {
    navSample.classList.toggle('is-active', state.isSample && !state.compareMode);
    navCompare.classList.toggle('is-active', state.compareMode);
  }

  function updateSplitPosition(ratio) {
    state.splitRatio = Math.min(Math.max(ratio, 0.02), 0.98);
    const pct = Math.round(state.splitRatio * 100);
    splitHandle.style.left = `${state.splitRatio * 100}%`;
    splitHandle.setAttribute('aria-valuenow', String(pct));
    state.forceRender = true;
  }

  function setCompareMode(enabled) {
    state.compareMode = enabled;
    btnCompare.setAttribute('aria-pressed', String(enabled));
    splitHandle.hidden = !enabled;
    syncNavPills();
    if (enabled) {
      if (state.introActive) {
        state.introActive = false;
        updateStagePill();
        if (state.isPlaying) {
          video.play().catch(() => {});
        }
      }
      updateSplitPosition(state.splitRatio);
    }
    state.forceRender = true;
  }

  // --- Video Source Loading (with Multi-Stage Upload & ASCII Conversion Progress Pipeline) ---
  function loadVideoSource({ url, name, isSample, fileSize = 0 }) {
    showError('');
    const sessionId = ++state.loadSessionId;
    state.ready = false;
    state.introActive = false;
    state.isSample = isSample;
    state.sourceName = name;
    state.lastVideoTime = -1;

    if (state.objectUrl && state.objectUrl !== url) {
      URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = null;
    }
    if (!isSample) {
      state.objectUrl = url;
    }

    const sizeLabel = fileSize ? ` (${formatBytes(fileSize)})` : '';

    if (isSample) {
      stageTitle.textContent = 'Sample Showcase';
      stageTitle.removeAttribute('title');
      sourceBadge.textContent = 'Sample Video';
      sourceBadge.classList.remove('is-custom');
      state.lo = SAMPLE_CALIBRATION.lo;
      state.hi = SAMPLE_CALIBRATION.hi;
      state.needsAdaptiveCalibration = false;
      state.cropTop = SAMPLE_CALIBRATION.cropTop;
      state.cropBottom = SAMPLE_CALIBRATION.cropBottom;
      state.cropLeft = SAMPLE_CALIBRATION.cropLeft;
      state.cropRight = SAMPLE_CALIBRATION.cropRight;
      video.muted = true;
      setProgressBanner({ mode: 'idle' });
    } else {
      stageTitle.textContent = name;
      stageTitle.title = name;
      sourceBadge.textContent = 'Custom Upload';
      sourceBadge.classList.add('is-custom');
      setProgressBanner({
        mode: 'working',
        percent: 24,
        headline: `Video uploaded successfully — Converting to ASCII…`,
        sub: `${name}${sizeLabel} loaded locally · Decoding video stream`,
        stage: 'upload',
      });
      announce(`Uploaded ${name}. Now converting to ASCII.`);
    }

    updateMuteUI();
    syncNavPills();

    const onLoadedData = async () => {
      video.removeEventListener('loadeddata', onLoadedData);
      video.removeEventListener('error', onLoadError);
      if (sessionId !== state.loadSessionId) return;

      if (!isSample) {
        // Stage 2: Frame & contrast analysis
        setProgressBanner({
          mode: 'working',
          percent: 54,
          headline: `Video uploaded successfully — Converting to ASCII…`,
          sub: `Analyzing ${video.videoWidth}×${video.videoHeight} frames & calibrating global contrast`,
          stage: 'analyze',
        });
        analyzeUploadedFrame();
        await sleep(prefersReducedMotion.matches ? 120 : 320);
        if (sessionId !== state.loadSessionId) return;

        // Stage 3: Build ASCII grid & high-DPI glyph atlas
        updateGeometry();
        setProgressBanner({
          mode: 'working',
          percent: 86,
          headline: `Converting to ASCII… (${state.cols} × ${state.rows} grid)`,
          sub: `Building high-DPI character atlas & ${ (state.cols * state.rows).toLocaleString() } ASCII cells`,
          stage: 'convert',
        });
        await sleep(prefersReducedMotion.matches ? 120 : 360);
        if (sessionId !== state.loadSessionId) return;
      } else {
        updateGeometry();
      }

      state.ready = true;
      state.isPlaying = true;
      updatePlayPauseUI();

      video.currentTime = 0;
      timecodeEl.textContent = `00:00 / ${formatTime(video.duration)}`;
      syncSliderVars(seekSlider);

      if (state.playIntro) {
        startScatterIntro();
      } else {
        state.forceRender = true;
        video.play().catch(() => {});
      }

      if (!isSample) {
        setProgressBanner({
          mode: 'complete',
          percent: 100,
          headline: `Upload complete & converted to ASCII!`,
          sub: `${name}${sizeLabel} · ${state.cols}×${state.rows} ASCII grid · ${formatTime(video.duration)} duration`,
          stage: 'ready',
        });
        announce(`${name} uploaded and converted to ASCII successfully.`);
      }
    };

    const onLoadError = () => {
      video.removeEventListener('loadeddata', onLoadedData);
      video.removeEventListener('error', onLoadError);
      if (sessionId !== state.loadSessionId) return;

      const errMsg = 'Could not decode this video format in your browser. Try MP4 (H.264) or WebM.';
      showError(errMsg);
      if (!isSample) {
        setProgressBanner({
          mode: 'error',
          percent: 100,
          headline: 'Video could not be converted',
          sub: errMsg,
          stage: 'upload',
        });
      }
      announce('Failed to decode uploaded video.');
    };

    video.addEventListener('loadeddata', onLoadedData);
    video.addEventListener('error', onLoadError);

    video.src = url;
    video.load();
  }

  function handleUploadedFile(file) {
    if (!file) return;
    if (!file.type.startsWith('video/') && !/\.(mp4|mov|webm|mkv|m4v|ogg)$/i.test(file.name)) {
      showError('Please upload a valid video file (MP4, MOV, or WebM).');
      return;
    }
    const url = URL.createObjectURL(file);
    loadVideoSource({ url, name: file.name, isSample: false, fileSize: file.size });
  }

  // --- Export: Record Live ASCII Video ---
  function toggleRecording() {
    if (state.mediaRecorder && state.mediaRecorder.state === 'recording') {
      state.mediaRecorder.stop();
      return;
    }

    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      showError('Video recording is not supported in this browser. Try Chrome, Edge, or Safari 14.5+.');
      return;
    }

    const candidates = [
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    try {
      const stream = canvas.captureStream(30);
      const options = mimeType
        ? { mimeType, videoBitsPerSecond: 8_000_000 }
        : { videoBitsPerSecond: 8_000_000 };
      const recorder = new MediaRecorder(stream, options);

      state.recordedChunks = [];
      state.recordMimeType = mimeType || 'video/webm';
      state.mediaRecorder = recorder;
      state.recordStartTime = performance.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          state.recordedChunks.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(state.recordedChunks, { type: state.recordMimeType });
        const ext = state.recordMimeType.includes('mp4') ? 'mp4' : 'webm';
        const base = state.sourceName.replace(/\.[^.]+$/, '');
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = `${base}-ascii.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);

        btnRecord.classList.remove('is-recording');
        recordLabel.textContent = 'Record ASCII video';
        state.mediaRecorder = null;
        updateStagePill();
        announce(`Saved ${base}-ascii.${ext}`);
      };

      recorder.start(250);
      btnRecord.classList.add('is-recording');
      recordLabel.textContent = 'Stop & save (00:00)';
      updateStagePill();

      if (!state.isPlaying) {
        state.isPlaying = true;
        updatePlayPauseUI();
        video.play().catch(() => {});
      }
      announce('Started recording ASCII video.');
    } catch (err) {
      showError(`Recording could not start: ${err.message}`);
    }
  }

  // --- Export: High-Res PNG Snapshot ---
  function downloadSnapshot() {
    if (!state.ready) return;
    const base = state.sourceName.replace(/\.[^.]+$/, '');
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${base}-ascii.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    announce('Downloaded ASCII PNG snapshot.');
  }

  // --- Export: Copy Plaintext ASCII Frame ---
  async function copyAsciiText() {
    if (!state.ready) return;
    const indices = state.lastIndices || sampleCurrentFrame().indices;
    const lines = [];
    for (let r = 0; r < state.rows; r++) {
      let line = '';
      const rowStart = r * state.cols;
      for (let c = 0; c < state.cols; c++) {
        line += state.chars[indices[rowStart + c]];
      }
      lines.push(line);
    }
    const text = lines.join('\n');

    try {
      await navigator.clipboard.writeText(text);
      copyLabel.textContent = 'Copied!';
      announce('Copied current ASCII frame text to clipboard.');
      setTimeout(() => {
        copyLabel.textContent = 'Copy text';
      }, 1800);
    } catch {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = 'ascii-frame.txt';
      a.click();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 2000);
      announce('Downloaded current ASCII frame as text file.');
    }
  }

  // --- Reset to Default Preset ---
  function resetDefaultPreset() {
    state.cols = 140;
    state.charsetKey = 'classic';
    state.chars = CHARSETS.classic;
    state.themeKey = 'white';
    state.contrast = 1.0;
    state.brightness = 0;
    state.autoCrop = true;
    state.playIntro = !prefersReducedMotion.matches;
    state.invert = false;

    colsSlider.value = '140';
    colsValue.textContent = '140 cols';
    charsetSelect.value = 'classic';
    themeSelect.value = 'white';
    contrastSlider.value = '1.0';
    contrastValue.textContent = '1.00×';
    brightnessSlider.value = '0';
    brightnessValue.textContent = '0';
    chkAutocrop.checked = true;
    chkIntro.checked = state.playIntro;
    chkInvert.checked = false;

    [colsSlider, contrastSlider, brightnessSlider].forEach(syncSliderVars);
    setCompareMode(false);
    updateGeometry();
    state.forceRender = true;
    announce('Reset to default ASCII preset.');
  }

  // --- Event Listeners ---
  btnHeaderUpload.addEventListener('click', () => uploadInput.click());
  btnBannerUpload.addEventListener('click', () => uploadInput.click());
  btnDismissProgress.addEventListener('click', () => setProgressBanner({ mode: 'idle' }));

  uploadInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleUploadedFile(e.target.files[0]);
      e.target.value = '';
    }
  });

  const loadSampleHandler = () => {
    setCompareMode(false);
    loadVideoSource({ url: SAMPLE_VIDEO_URL, name: 'eyes.mp4', isSample: true });
  };
  navSample.addEventListener('click', loadSampleHandler);
  btnPanelSample.addEventListener('click', loadSampleHandler);
  btnReset.addEventListener('click', resetDefaultPreset);

  navCompare.addEventListener('click', () => setCompareMode(!state.compareMode));
  navReplay.addEventListener('click', () => btnReplayIntro.click());

  // Full-window Drag & Drop
  let dragCounter = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragCounter++;
    dropOverlay.hidden = false;
    uploadDropzone.classList.add('is-dragover');
  });

  window.addEventListener('dragover', (e) => {
    e.preventDefault();
  });

  window.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) {
      dropOverlay.hidden = true;
      uploadDropzone.classList.remove('is-dragover');
    }
  });

  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragCounter = 0;
    dropOverlay.hidden = true;
    uploadDropzone.classList.remove('is-dragover');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) {
      handleUploadedFile(file);
    }
  });

  // Playback Controls
  function togglePlayPause() {
    if (!state.ready) return;
    if (state.introActive) {
      state.introActive = false;
      updateStagePill();
      state.isPlaying = false;
      video.pause();
      state.forceRender = true;
      updatePlayPauseUI();
      return;
    }

    state.isPlaying = !state.isPlaying;
    if (state.isPlaying) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
    updatePlayPauseUI();
  }

  btnPlayPause.addEventListener('click', togglePlayPause);

  btnReplayIntro.addEventListener('click', () => {
    if (!state.ready) return;
    const trigger = () => {
      video.removeEventListener('seeked', trigger);
      state.isPlaying = true;
      updatePlayPauseUI();
      startScatterIntro();
    };
    if (video.currentTime > 0.05) {
      video.addEventListener('seeked', trigger);
      video.currentTime = 0;
    } else {
      state.isPlaying = true;
      updatePlayPauseUI();
      startScatterIntro();
    }
  });

  seekSlider.addEventListener('input', () => {
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
    state.isSeeking = true;
    if (state.introActive) {
      state.introActive = false;
      updateStagePill();
    }
    const target = (Number(seekSlider.value) / 1000) * video.duration;
    video.currentTime = target;
    timecodeEl.textContent = `${formatTime(target)} / ${formatTime(video.duration)}`;
    syncSliderVars(seekSlider);
    state.forceRender = true;
  });

  seekSlider.addEventListener('change', () => {
    state.isSeeking = false;
  });

  btnMute.addEventListener('click', () => {
    video.muted = !video.muted;
    updateMuteUI();
  });

  btnCompare.addEventListener('click', () => {
    setCompareMode(!state.compareMode);
  });

  btnFullscreen.addEventListener('click', () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      viewportShell.requestFullscreen().catch(() => {});
    }
  });

  // Split Compare Pointer + Keyboard Drag
  let draggingSplit = false;

  function updateSplitFromClientX(clientX) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const rel = (clientX - rect.left) / rect.width;
    updateSplitPosition(rel);
  }

  splitHandle.addEventListener('pointerdown', (e) => {
    draggingSplit = true;
    splitHandle.setPointerCapture(e.pointerId);
    updateSplitFromClientX(e.clientX);
  });

  splitHandle.addEventListener('pointermove', (e) => {
    if (!draggingSplit) return;
    updateSplitFromClientX(e.clientX);
  });

  splitHandle.addEventListener('pointerup', (e) => {
    draggingSplit = false;
    if (splitHandle.hasPointerCapture(e.pointerId)) {
      splitHandle.releasePointerCapture(e.pointerId);
    }
  });

  splitHandle.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      updateSplitPosition(state.splitRatio - 0.04);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      updateSplitPosition(state.splitRatio + 0.04);
    }
  });

  // Parameter Controls
  colsSlider.addEventListener('input', () => {
    state.cols = Number(colsSlider.value);
    colsValue.textContent = `${state.cols} cols`;
    syncSliderVars(colsSlider);
    updateGeometry();
    if (state.introActive) {
      startScatterIntro();
    }
  });

  charsetSelect.addEventListener('change', () => {
    state.charsetKey = charsetSelect.value;
    state.chars = CHARSETS[state.charsetKey] || CHARSETS.classic;
    rebuildGlyphAtlas();
    state.forceRender = true;
  });

  themeSelect.addEventListener('change', () => {
    state.themeKey = themeSelect.value;
    rebuildGlyphAtlas();
    state.forceRender = true;
  });

  contrastSlider.addEventListener('input', () => {
    state.contrast = Number(contrastSlider.value);
    contrastValue.textContent = `${state.contrast.toFixed(2)}×`;
    syncSliderVars(contrastSlider);
    state.forceRender = true;
  });

  brightnessSlider.addEventListener('input', () => {
    state.brightness = Number(brightnessSlider.value);
    brightnessValue.textContent = `${state.brightness > 0 ? '+' : ''}${state.brightness}`;
    syncSliderVars(brightnessSlider);
    state.forceRender = true;
  });

  chkAutocrop.addEventListener('change', () => {
    state.autoCrop = chkAutocrop.checked;
    updateGeometry();
  });

  chkIntro.addEventListener('change', () => {
    state.playIntro = chkIntro.checked;
  });

  chkInvert.addEventListener('change', () => {
    state.invert = chkInvert.checked;
    state.forceRender = true;
  });

  // Export Listeners
  btnRecord.addEventListener('click', toggleRecording);
  btnSnapshot.addEventListener('click', downloadSnapshot);
  btnCopyText.addEventListener('click', copyAsciiText);

  // Global Keyboard Shortcuts
  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.code === 'Space') {
      e.preventDefault();
      togglePlayPause();
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      btnReplayIntro.click();
    } else if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      setCompareMode(!state.compareMode);
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      btnFullscreen.click();
    }
  });

  window.addEventListener('resize', () => {
    const newDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (newDpr !== state.dpr) {
      updateGeometry();
    }
  });

  // --- Boot ---
  [colsSlider, contrastSlider, brightnessSlider, seekSlider].forEach(syncSliderVars);
  requestAnimationFrame(tick);
  loadVideoSource({ url: SAMPLE_VIDEO_URL, name: 'eyes.mp4', isSample: true });
})();
