import { CONFIG } from '../config.js';

const BLADE_LANDMARKS = CONFIG.handTracking.bladeLandmarks || [8, 12];

const VISION_VERSION = '0.10.14';
const VISION_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VERSION}`;
// Google's copy is usually fastest; the copy shipped with the game is a
// backup if Google is slow to answer or blocked. The service worker caches
// whichever one loads, so later visits skip the 7.5 MB download.
const MODEL_URLS = [
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  new URL('../../assets/models/hand_landmarker.task', import.meta.url).href,
];

/** Download progress of the hand model, for the status badge. */
export const modelDownload = { loaded: 0, total: 0, done: false, error: null };

async function readWithProgress(response) {
  const total = Number(response.headers.get('content-length')) || 7_819_105;
  modelDownload.total = total;
  modelDownload.loaded = 0;
  if (!response.body?.getReader) {
    const buf = await response.arrayBuffer();
    modelDownload.loaded = buf.byteLength;
    return buf;
  }
  const reader = response.body.getReader();
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    modelDownload.loaded += value.byteLength;
  }
  const out = new Uint8Array(modelDownload.loaded);
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.byteLength; }
  return out.buffer;
}

async function fetchModel() {
  let lastError;
  modelDownload.error = null;
  for (const url of MODEL_URLS) {
    try {
      const r = await fetch(url);
      if (r.ok) {
        const buf = await readWithProgress(r);
        modelDownload.done = true;
        return buf;
      }
      lastError = new Error(`Hand model download failed (${r.status})`);
    } catch (err) {
      lastError = err;
    }
  }
  modelDownload.error = lastError;
  throw lastError;
}

let prefetchPromise = null;

/** Which loading step is running, for the status badge and console. */
export const loadState = { library: 'idle', stage: '' };

function withTimeout(promise, ms, what) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms / 1000}s`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

function logStep(msg) {
  console.info(`[hand tracking] ${msg} (${Math.round(performance.now())}ms)`);
}

/**
 * Start downloading everything hand tracking needs (library, wasm, model)
 * once, as early as possible. Safe to call many times.
 */
export function prefetchHandModel() {
  if (!prefetchPromise) {
    loadState.library = 'loading';
    logStep('loading library + model');
    const library = withTimeout(
      import(`${VISION_URL}/+esm`).then(async (vision) => ({
        vision,
        fileset: await vision.FilesetResolver.forVisionTasks(`${VISION_URL}/wasm`),
      })),
      CONFIG.handTracking.libraryTimeoutMs ?? 30000,
      'Loading the hand tracking library'
    ).then(
      (lib) => { loadState.library = 'ready'; logStep('library ready'); return lib; },
      (err) => { loadState.library = 'error'; throw err; }
    );
    prefetchPromise = Promise.all([
      library,
      fetchModel().then((m) => { logStep('model downloaded'); return m; }),
    ]).then(([{ vision, fileset }, model]) => ({ vision, fileset, model: new Uint8Array(model) }));
    prefetchPromise.catch(() => { prefetchPromise = null; }); // allow retry
  }
  return prefetchPromise;
}

/**
 * One Euro filter: removes jitter when the hand is still or slow, but
 * follows closely (almost no lag) when it moves fast. Standard for
 * hand/pointer tracking.
 */
class OneEuro {
  constructor(minCutoff, beta, dCutoff = 1) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.x = null;
    this.dx = 0;
  }

  static alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(value, dt) {
    if (this.x === null) {
      this.x = value;
      return value;
    }
    const rawDx = (value - this.x) / dt;
    const aD = OneEuro.alpha(this.dCutoff, dt);
    this.dx = aD * rawDx + (1 - aD) * this.dx;
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    const a = OneEuro.alpha(cutoff, dt);
    this.x = a * value + (1 - a) * this.x;
    return this.x;
  }
}

/**
 * Real-time hand tracking using MediaPipe Hand Landmarker.
 * Tracks index + middle fingertip per hand (up to 4 blade trails).
 * Blade is inactive while the hand is in a fist (curled index + middle).
 */
export class HandTracker {
  constructor() {
    this.video = null;
    this.landmarker = null;
    this.running = false;
    this.hands = [];
    this.trails = new Map();
    this.velocityHistory = new Map();
    this.lastFrameTime = 0;
    this.mirror = true;
    this.calibrated = false;
    this.calibrationStart = 0;
    this.handsDetectedDuringCalibration = false;
    this.modelComplexity = CONFIG.handTracking.modelComplexity;
    this._modelProfileKey = null;
    this.lastBBoxRatio = 0;
    this.enablePointerFallback = false;
    this.pointerActive = false;
    this.pointerTrail = [];
    this._pointerCanvas = null;
    this._onPointerDown = null;
    this._onPointerMove = null;
    this._onPointerUp = null;
    this.detectMinIntervalMs = 0;
    this._lastDetectTime = 0;
    this.maxHands = CONFIG.handTracking.maxHands;
    // Hand tracks: stable ids matched by position frame to frame
    this.tracks = [];
    this._nextTrackId = 1;
    this._lastVideoTime = -1;
  }

  bindPointerFallback(canvas) {
    if (!canvas || this._pointerCanvas) return;
    this._pointerCanvas = canvas;

    this._onPointerDown = (e) => {
      if (!this.enablePointerFallback) return;
      this.pointerActive = true;
      this.pointerTrail = [];
      this._addPointerPoint(e);
    };
    this._onPointerMove = (e) => {
      if (!this.enablePointerFallback || !this.pointerActive) return;
      this._addPointerPoint(e);
    };
    this._onPointerUp = () => {
      this.pointerActive = false;
    };

    canvas.addEventListener('pointerdown', this._onPointerDown);
    canvas.addEventListener('pointermove', this._onPointerMove);
    canvas.addEventListener('pointerup', this._onPointerUp);
    canvas.addEventListener('pointercancel', this._onPointerUp);
  }

  _addPointerPoint(e) {
    const rect = this._pointerCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const now = performance.now();
    const prev = this.pointerTrail[this.pointerTrail.length - 1];
    let velocity = 0;
    if (prev) {
      const dt = Math.max((now - prev.time) / 1000, 0.001);
      const dx = x - prev.x;
      const dy = y - prev.y;
      velocity = Math.sqrt(dx * dx + dy * dy) / dt;
    }
    this.pointerTrail.push({ x, y, velocity, time: now });
    this._pointerPos = { x, y };
    this.updatePointer(now);
    this.handsDetectedDuringCalibration = true;
  }

  /**
   * Age out the mouse trail and refresh the pointer "hand". Called on every
   * pointer move AND every frame, so a swipe expires after the mouse is
   * released (or held still) instead of staying live forever.
   */
  updatePointer(now = performance.now()) {
    if (!this.enablePointerFallback) return;
    const maxAge = CONFIG.handTracking.trailMaxAge;
    while (this.pointerTrail.length > 0 && now - this.pointerTrail[0].time > maxAge) {
      this.pointerTrail.shift();
    }
    while (this.pointerTrail.length > CONFIG.handTracking.trailLength) {
      this.pointerTrail.shift();
    }

    if (this.pointerTrail.length === 0) {
      this.trails.delete('pointer-8');
      // Keep a resting cursor while the button is held; nothing after release
      this.hands = this.pointerActive && this._pointerPos
        ? [this._pointerHand(this._pointerPos.x, this._pointerPos.y, 0)]
        : [];
      return;
    }

    const last = this.pointerTrail[this.pointerTrail.length - 1];
    const maxV = this.pointerTrail.reduce((m, p) => Math.max(m, p.velocity || 0), 0);
    this.hands = [this._pointerHand(last.x, last.y, maxV)];
    this.trails.set('pointer-8', [...this.pointerTrail]);
  }

  _pointerHand(x, y, velocity) {
    return {
      index: 0,
      x,
      y,
      wristX: x,
      wristY: y,
      velocity,
      bladeActive: true,
      landmarks: null,
      bboxRatio: 0.2,
    };
  }

  getDetectionProfile() {
    const cfg = CONFIG.handTracking;
    return {
      minHandDetectionConfidence: cfg.minDetectionConfidence,
      minHandPresenceConfidence: cfg.minTrackingConfidence,
      minTrackingConfidence: cfg.minTrackingConfidence,
    };
  }

  getCameraConstraints() {
    const cfg = CONFIG.handTracking;
    return {
      facingMode: 'user',
      width: { ideal: cfg.cameraIdealWidth, min: cfg.cameraMinWidth },
      height: { ideal: cfg.cameraIdealHeight, min: cfg.cameraMinHeight },
      // Higher frame rate = shorter exposure = less motion blur on fast swipes
      frameRate: { ideal: cfg.cameraIdealFrameRate ?? 60 },
    };
  }

  setModelComplexity(complexity) {
    this.modelComplexity = complexity ?? CONFIG.handTracking.modelComplexity;
  }

  runtimeProfileKey(complexity = this.modelComplexity, maxHands = this.maxHands) {
    return `model-${complexity ?? CONFIG.handTracking.modelComplexity}-h${maxHands ?? CONFIG.handTracking.maxHands}`;
  }

  profileKeyForComplexity(complexity) {
    return this.runtimeProfileKey(complexity, this.maxHands);
  }

  async syncPerformanceProfile(modelComplexity) {
    const next = modelComplexity ?? CONFIG.handTracking.modelComplexity;
    this.setModelComplexity(next);
    const profile = this.getDetectionProfile();
    const profileKey = this.runtimeProfileKey(next, this.maxHands);
    if (this.landmarker && this._modelProfileKey !== profileKey) {
      // Change settings on the running model; reloading it took seconds
      await this.landmarker.setOptions({ numHands: this.maxHands, ...profile });
    }
    this._modelProfileKey = profileKey;
    return profile;
  }

  trailKey(handId, landmarkId) {
    return `${handId}-${landmarkId}`;
  }

  /**
   * Match this frame's hands to existing tracks by wrist position, so each
   * physical hand keeps one id (and one trail) even when MediaPipe reorders
   * the hands or flips its Left/Right label. Unmatched hands start a track.
   */
  matchTracks(landmarkSets, now) {
    const maxDist = CONFIG.handTracking.trackMatchDistance ?? 0.25;
    const pairs = [];
    landmarkSets.forEach((lms, h) => {
      const w = lms[0];
      this.tracks.forEach((t, ti) => {
        const d = Math.hypot(w.x - t.wx, w.y - t.wy);
        if (d <= maxDist) pairs.push({ h, ti, d });
      });
    });
    pairs.sort((a, b) => a.d - b.d);

    const assigned = new Array(landmarkSets.length).fill(null);
    const usedTracks = new Set();
    for (const { h, ti } of pairs) {
      if (assigned[h] || usedTracks.has(ti)) continue;
      assigned[h] = this.tracks[ti];
      usedTracks.add(ti);
    }

    return landmarkSets.map((lms, h) => {
      let track = assigned[h];
      if (!track) {
        track = {
          id: `t${this._nextTrackId++}`,
          filters: new Map(),
          fistSince: 0,
          bladeActive: true,
        };
        this.tracks.push(track);
      }
      track.wx = lms[0].x;
      track.wy = lms[0].y;
      track.lastSeen = now;
      return track;
    });
  }

  /** Smoothed canvas position for one landmark of one track. */
  filteredPoint(track, landmarkId, lm, now, canvasWidth, canvasHeight) {
    const cfg = CONFIG.handTracking;
    let f = track.filters.get(landmarkId);
    if (!f) {
      f = {
        x: new OneEuro(cfg.filterMinCutoff ?? 1.5, cfg.filterBeta ?? 0.02),
        y: new OneEuro(cfg.filterMinCutoff ?? 1.5, cfg.filterBeta ?? 0.02),
      };
      track.filters.set(landmarkId, f);
    }
    const dt = Math.min(Math.max((now - (f.t || now)) / 1000, 0.008), 0.1);
    f.t = now;
    const raw = this.toCanvas(lm, canvasWidth, canvasHeight);
    return { x: f.x.filter(raw.x, dt), y: f.y.filter(raw.y, dt) };
  }

  /**
   * Blade on/off with a short delay before switching off, so fingers that
   * briefly look curled mid-swipe (motion blur) don't cut the swipe.
   */
  updateBladeState(track, landmarks, now) {
    if (this.isBladeActive(landmarks)) {
      track.fistSince = 0;
      track.bladeActive = true;
    } else {
      if (!track.fistSince) track.fistSince = now;
      if (now - track.fistSince >= (CONFIG.handTracking.fistHoldMs ?? 120)) {
        track.bladeActive = false;
      }
    }
    return track.bladeActive;
  }

  /**
   * Speeds are measured in canvas pixels, so the same hand movement reads
   * slower in a small window. Scale to a reference size so swipes feel the
   * same at any window size.
   */
  velocityScale(canvasWidth, canvasHeight) {
    const ref = CONFIG.handTracking.velocityReferenceDiagonal ?? 1700;
    const diag = Math.hypot(canvasWidth, canvasHeight) || ref;
    return ref / diag;
  }

  landmarkDist(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = (a.z || 0) - (b.z || 0);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  isFingerCurled(landmarks, tipIdx, pipIdx) {
    const wrist = landmarks[0];
    const ratio = CONFIG.handTracking.fistCurledRatio ?? 0.92;
    const tipDist = this.landmarkDist(landmarks[tipIdx], wrist);
    const pipDist = this.landmarkDist(landmarks[pipIdx], wrist);
    return tipDist < pipDist * ratio;
  }

  isBladeActive(landmarks) {
    const indexCurled = this.isFingerCurled(landmarks, 8, 6);
    const middleCurled = this.isFingerCurled(landmarks, 12, 10);
    return !(indexCurled && middleCurled);
  }

  clearHandTrails(handId) {
    for (const landmarkId of BLADE_LANDMARKS) {
      const key = this.trailKey(handId, landmarkId);
      const trail = this.trails.get(key);
      if (trail) trail.length = 0;
      this.velocityHistory.delete(key);
    }
  }

  /** Hand bounding box area as fraction of normalized frame (0–1). */
  getHandBBoxRatio(landmarks) {
    if (!landmarks?.length) return 0;
    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;
    for (const lm of landmarks) {
      minX = Math.min(minX, lm.x);
      maxX = Math.max(maxX, lm.x);
      minY = Math.min(minY, lm.y);
      maxY = Math.max(maxY, lm.y);
    }
    return (maxX - minX) * (maxY - minY);
  }

  getDistanceHint(bboxRatio) {
    const cfg = CONFIG.handTracking;
    if (bboxRatio < (cfg.calibrationBBoxTooSmall ?? 0.08)) {
      return 'Move a little closer';
    }
    if (bboxRatio > (cfg.calibrationBBoxTooLarge ?? 0.38)) {
      return 'Move back slightly';
    }
    return '';
  }

  async startCamera(videoElement) {
    this.video = videoElement;
    const stream = await navigator.mediaDevices.getUserMedia({
      video: this.getCameraConstraints(),
      audio: false,
    });

    this.video.srcObject = stream;
    await this.video.play();
    this.running = true;
    this.lastFrameTime = performance.now();
  }

  async loadModel() {
    if (this.landmarker) return;
    if (!this._loading) {
      this.loadError = null;
      this._loading = this._createLandmarker()
        .catch((err) => {
          console.error('[hand tracking] failed to load:', err);
          this.loadError = err;
          throw err;
        })
        .finally(() => { this._loading = null; });
    }
    return this._loading;
  }

  /** Where hand tracking is: idle | downloading | starting | ready | error */
  get loadPhase() {
    if (this.landmarker) return 'ready';
    if (this.loadError) return 'error';
    if (modelDownload.total && !modelDownload.done && !modelDownload.error) return 'downloading';
    if (this._loading) return 'starting';
    return 'idle';
  }

  async _createLandmarker() {
    loadState.stage = 'download';
    const { vision, fileset, model } = await prefetchHandModel();
    const { HandLandmarker } = vision;

    const options = {
      baseOptions: { modelAssetBuffer: model },
      runningMode: 'VIDEO',
      numHands: this.maxHands,
      ...this.getDetectionProfile(),
    };

    const create = (delegate) =>
      HandLandmarker.createFromOptions(fileset, {
        ...options,
        baseOptions: { ...options.baseOptions, delegate },
      });

    let landmarker;
    try {
      // Some machines never finish starting the GPU path; don't wait forever
      loadState.stage = 'gpu';
      logStep('starting on GPU');
      landmarker = await withTimeout(create('GPU'), CONFIG.handTracking.gpuStartTimeoutMs ?? 12000, 'GPU start');
      this.delegate = 'GPU';
    } catch (gpuError) {
      console.warn('[hand tracking] GPU failed, falling back to CPU:', gpuError);
      loadState.stage = 'cpu';
      logStep('starting on CPU');
      landmarker = await withTimeout(create('CPU'), CONFIG.handTracking.cpuStartTimeoutMs ?? 20000, 'CPU start');
      this.delegate = 'CPU';
    }
    loadState.stage = 'ready';
    logStep(`ready on ${this.delegate}`);
    this.landmarker = landmarker;
    this._modelProfileKey = this.runtimeProfileKey();
  }

  /** Forget a failed load so the next loadModel() tries again. */
  clearLoadError() {
    this.loadError = null;
  }

  stop() {
    this.running = false;
    if (this.video?.srcObject) {
      this.video.srcObject.getTracks().forEach((t) => t.stop());
      this.video.srcObject = null;
    }
  }

  toCanvas(lm, canvasWidth, canvasHeight) {
    return {
      x: this.mirror ? (1 - lm.x) * canvasWidth : lm.x * canvasWidth,
      y: lm.y * canvasHeight,
    };
  }

  smoothVelocity(key, rawVelocity) {
    const window = CONFIG.handTracking.velocitySmoothWindow || 3;
    let hist = this.velocityHistory.get(key);
    if (!hist) {
      hist = [];
      this.velocityHistory.set(key, hist);
    }
    hist.push(rawVelocity);
    while (hist.length > window) hist.shift();
    return hist.reduce((a, b) => a + b, 0) / hist.length;
  }

  update(canvasWidth, canvasHeight) {
    if (this.enablePointerFallback && this.pointerActive) return;
    if (!this.running || !this.landmarker || this.video.readyState < 2) return;

    const now = performance.now();
    if (this.detectMinIntervalMs > 0 && now - this._lastDetectTime < this.detectMinIntervalMs) {
      return;
    }

    // The game loop runs at ~60fps but most webcams deliver 30. Running the
    // model twice on the same camera frame wastes time and produced fake
    // "stopped" readings every other frame, so only process new frames.
    const videoTime = this.video.currentTime;
    if (videoTime === this._lastVideoTime) return;
    this._lastVideoTime = videoTime;
    this._lastDetectTime = now;

    this.lastFrameTime = now;

    const results = this.landmarker.detectForVideo(this.video, now);
    const cfg = CONFIG.handTracking;
    const vScale = this.velocityScale(canvasWidth, canvasHeight);
    const activeKeys = new Set();

    this.hands = [];
    const landmarkSets = results.landmarks || [];
    const tracks = this.matchTracks(landmarkSets, now);

    for (let h = 0; h < landmarkSets.length; h++) {
      const landmarks = landmarkSets[h];
      const track = tracks[h];
      const handId = track.id;
      const wrist = this.toCanvas(landmarks[0], canvasWidth, canvasHeight);
      const bladeActive = this.updateBladeState(track, landmarks, now);
      let maxVelocity = 0;

      // Filter every frame (even with the blade off) so it stays warm
      const points = new Map();
      for (const landmarkId of new Set([8, ...BLADE_LANDMARKS])) {
        points.set(
          landmarkId,
          this.filteredPoint(track, landmarkId, landmarks[landmarkId], now, canvasWidth, canvasHeight)
        );
      }

      if (!bladeActive) {
        this.clearHandTrails(handId);
      } else {
        for (const landmarkId of BLADE_LANDMARKS) {
          const key = this.trailKey(handId, landmarkId);
          activeKeys.add(key);
          const { x, y } = points.get(landmarkId);

          let trail = this.trails.get(key);
          if (!trail) {
            trail = [];
            this.trails.set(key, trail);
          }

          const prev = trail[trail.length - 1];
          let rawVelocity = 0;
          if (prev) {
            const pdt = Math.max((now - prev.time) / 1000, 0.008);
            rawVelocity = (Math.hypot(x - prev.x, y - prev.y) / pdt) * vScale;
          }
          const velocity = this.smoothVelocity(key, rawVelocity);
          maxVelocity = Math.max(maxVelocity, velocity);

          trail.push({ x, y, velocity, time: now, landmarkId });
        }
      }

      const indexTip = points.get(8);
      const bboxRatio = this.getHandBBoxRatio(landmarks);
      this.lastBBoxRatio = Math.max(this.lastBBoxRatio * 0.85, bboxRatio);

      this.hands.push({
        index: h,
        x: indexTip.x,
        y: indexTip.y,
        wristX: wrist.x,
        wristY: wrist.y,
        velocity: bladeActive ? maxVelocity : 0,
        bladeActive,
        landmarks,
        bboxRatio,
      });
      this.handsDetectedDuringCalibration = true;
    }
    if (!landmarkSets.length) this.lastBBoxRatio *= 0.92;

    // A hand that drops out for a frame or two (motion blur on a fast swipe)
    // keeps its track and trail, so the swipe continues when it reappears.
    const grace = cfg.lostHandGraceMs ?? 150;
    this.tracks = this.tracks.filter((t) => now - t.lastSeen <= grace);
    const liveIds = new Set(this.tracks.map((t) => t.id));

    for (const [key, trail] of this.trails) {
      const id = key.slice(0, key.lastIndexOf('-'));
      if (!activeKeys.has(key) && !liveIds.has(id)) {
        trail.length = 0;
        this.velocityHistory.delete(key);
        continue;
      }
      while (trail.length > 0 && now - trail[0].time > cfg.trailMaxAge) trail.shift();
      while (trail.length > cfg.trailLength) trail.shift();
    }
  }

  updateCalibration() {
    const now = performance.now();
    if (!this.calibrationStart) this.calibrationStart = now;

    if (this.hands.length > 0) {
      this.handsDetectedDuringCalibration = true;
    }

    const elapsed = now - this.calibrationStart;
    const timeProgress = Math.min(1, elapsed / CONFIG.handTracking.calibrationDuration);
    const bboxRatio = Math.max(
      ...this.hands.map((h) => h.bboxRatio || 0),
      this.lastBBoxRatio
    );
    const bboxProgress = Math.min(1, bboxRatio / (CONFIG.handTracking.calibrationBBoxMinRatio || 0.15));
    const progress = Math.max(timeProgress, bboxProgress);

    const bboxReady = bboxRatio >= (CONFIG.handTracking.calibrationBBoxMinRatio || 0.15);
    const timeReady =
      this.handsDetectedDuringCalibration &&
      elapsed >= CONFIG.handTracking.calibrationDuration;
    const complete = this.hands.length > 0 && (bboxReady || timeReady);

    const distanceHint = this.hands.length > 0 ? this.getDistanceHint(bboxRatio) : '';

    return {
      progress,
      complete,
      handCount: this.hands.length,
      bboxRatio,
      distanceHint,
    };
  }

  resetCalibration() {
    this.calibrationStart = 0;
    this.handsDetectedDuringCalibration = false;
    this.calibrated = false;
    this.lastBBoxRatio = 0;
  }

  getAllTrails() {
    const trails = [];
    for (const trail of this.trails.values()) {
      if (trail.length >= 2) trails.push(trail);
    }
    return trails;
  }

  isSlicing(threshold = CONFIG.handTracking.sliceVelocityThreshold) {
    return this.hands.some(
      (h) => h.bladeActive !== false && h.velocity >= threshold
    );
  }
}
