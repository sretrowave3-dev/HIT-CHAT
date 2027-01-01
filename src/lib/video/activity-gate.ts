/**
 * Ultra-lightweight on-device Motion & Voice Activity Gate for WebRTC calls.
 *
 * Design goal: Avoid bloating the network when neither or only one side is moving/speaking,
 * while staying feather-light on potato PCs:
 * - Downscales video to a tiny 64x48 offscreen canvas (only ~768 sampled pixels per tick).
 * - Uses simple integer luma delta (|curr - prev|), zero ML/WASM overhead.
 * - Uses Web Audio RMS energy for voice activity detection (VAD).
 * - Dual-end gate: full video bitrate/FPS ramps up ONLY when activity is detected
 *   on both ends (with a smooth hold window so words/gestures never chop off).
 *
 * Realistic note: Local pixel/audio checks typically complete in <0.5–2 ms on desktop
 * CPUs (not literal nanoseconds across a network), keeping CPU and bandwidth minimal.
 */

export interface ActivitySample {
  videoActive: boolean;
  audioActive: boolean;
  motionDelta: number; // 0..255 average luminance delta
  audioRms: number; // 0..1 normalized energy
  computeMs: number; // local detector runtime in milliseconds
}

export interface ActivityGateConfig {
  motionThreshold: number; // default 7.5
  audioThreshold: number; // default 0.025
  holdMs: number; // keep active for 2500ms after last motion/voice
  sampleIntervalMs: number; // 120ms normal, 250ms potato PC mode
}

export const DEFAULT_GATE_CONFIG: ActivityGateConfig = {
  motionThreshold: 7.5,
  audioThreshold: 0.025,
  holdMs: 2500,
  sampleIntervalMs: 120,
};

export const POTATO_GATE_CONFIG: ActivityGateConfig = {
  motionThreshold: 9.0,
  audioThreshold: 0.03,
  holdMs: 3000,
  sampleIntervalMs: 250,
};

/**
 * Pure frame-differencing calculator (unit-testable in Node without a DOM).
 * Samples every 4th pixel (stride 16 bytes on RGBA) for extreme speed on weak CPUs.
 */
export function computeMotionDelta(prev: Uint8ClampedArray | null, curr: Uint8ClampedArray): number {
  if (!prev || prev.length !== curr.length || curr.length === 0) {
    return 0;
  }
  let sum = 0;
  let count = 0;
  for (let i = 0; i < curr.length; i += 16) {
    // Integer approximation of Rec.601 luminance: (R + 2G + B) >> 2
    const lPrev = (prev[i] + (prev[i + 1] << 1) + prev[i + 2]) >> 2;
    const lCurr = (curr[i] + (curr[i + 1] << 1) + curr[i + 2]) >> 2;
    sum += lCurr > lPrev ? lCurr - lPrev : lPrev - lCurr;
    count++;
  }
  return count === 0 ? 0 : sum / count;
}

/**
 * Pure RMS energy calculator for audio activity detection.
 */
export function computeAudioRms(samples: Uint8Array): number {
  if (samples.length === 0) return 0;
  let sq = 0;
  for (let i = 0; i < samples.length; i += 2) {
    const centered = (samples[i] - 128) / 128;
    sq += centered * centered;
  }
  return Math.sqrt(sq / Math.ceil(samples.length / 2));
}

/**
 * Dual-end gating policy: transmit full video when BOTH sides are engaged
 * (either moving or speaking) within the hold window, or immediately pause/throttle
 * bitrate when idle to save internet bandwidth.
 */
export function shouldTransmitFullVideo(params: {
  gateEnabled: boolean;
  localActive: boolean;
  remoteActive: boolean;
  lastBothActiveAt: number;
  now: number;
  holdMs: number;
}): boolean {
  if (!params.gateEnabled) return true;
  if (params.localActive && params.remoteActive) return true;
  return params.now - params.lastBothActiveAt < params.holdMs;
}

export class BrowserActivityGate {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private prevPixels: Uint8ClampedArray | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private audioBuf: Uint8Array<ArrayBuffer> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private config: ActivityGateConfig;

  constructor(config: ActivityGateConfig = DEFAULT_GATE_CONFIG) {
    this.config = config;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 64;
    this.canvas.height = 48;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  start(
    videoEl: HTMLVideoElement,
    stream: MediaStream,
    onSample: (sample: ActivitySample) => void
  ): void {
    this.stop();

    // Setup ultra-lightweight audio analyser if mic track is present
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length > 0 && typeof AudioContext !== 'undefined') {
      try {
        this.audioCtx = new AudioContext();
        const source = this.audioCtx.createMediaStreamSource(stream);
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 256;
        source.connect(this.analyser);
        this.audioBuf = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      } catch {
        // Continue with motion-only gating if audio context is blocked
      }
    }

    this.timer = setInterval(() => {
      const start = performance.now();
      let motionDelta = 0;
      let audioRms = 0;

      if (this.ctx && videoEl.readyState >= 2) {
        this.ctx.drawImage(videoEl, 0, 0, 64, 48);
        const frame = this.ctx.getImageData(0, 0, 64, 48).data;
        motionDelta = computeMotionDelta(this.prevPixels, frame);
        this.prevPixels = new Uint8ClampedArray(frame);
      }

      if (this.analyser && this.audioBuf) {
        this.analyser.getByteTimeDomainData(this.audioBuf);
        audioRms = computeAudioRms(this.audioBuf);
      }

      const computeMs = Math.round((performance.now() - start) * 100) / 100;
      onSample({
        videoActive: motionDelta >= this.config.motionThreshold,
        audioActive: audioRms >= this.config.audioThreshold,
        motionDelta: Math.round(motionDelta * 10) / 10,
        audioRms: Math.round(audioRms * 1000) / 1000,
        computeMs,
      });
    }, this.config.sampleIntervalMs);
  }

  updateConfig(config: ActivityGateConfig): void {
    this.config = config;
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.prevPixels = null;
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    this.audioBuf = null;
  }
}
