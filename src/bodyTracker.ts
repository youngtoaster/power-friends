import {
  BodyControlCommand,
  BodyPoseProcessorState,
  LM,
  PoseLandmark,
  createBodyPoseProcessorState,
  createNeutralMirrorPose,
  processBodyPoseFrame,
  resetBodyCalibration,
} from './bodyControlLogic';

export type BodyTrackerStatus =
  | 'idle'
  | 'starting'
  | 'loading_model'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'error';

export interface BodyTrackerUiState {
  enabled: boolean;
  running: boolean;
  status: BodyTrackerStatus;
  statusText: string;
  tracking: boolean;
  calibrated: boolean;
  walkSpeed: number;
  turnRate: number;
  activeGesture: BodyControlCommand['activeGesture'];
  gestureLabel: string;
}

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';
const POSE_MODEL_FULL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
const POSE_MODEL_LITE_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const SKELETON_EDGES: Array<[number, number, 'left_arm' | 'right_arm' | 'left_leg' | 'right_leg' | 'torso']> = [
  [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, 'torso'],
  [LM.LEFT_SHOULDER, LM.LEFT_ELBOW, 'left_arm'],
  [LM.LEFT_ELBOW, LM.LEFT_WRIST, 'left_arm'],
  [LM.RIGHT_SHOULDER, LM.RIGHT_ELBOW, 'right_arm'],
  [LM.RIGHT_ELBOW, LM.RIGHT_WRIST, 'right_arm'],
  [LM.LEFT_SHOULDER, LM.LEFT_HIP, 'torso'],
  [LM.RIGHT_SHOULDER, LM.RIGHT_HIP, 'torso'],
  [LM.LEFT_HIP, LM.RIGHT_HIP, 'torso'],
  [LM.LEFT_HIP, LM.LEFT_KNEE, 'left_leg'],
  [LM.LEFT_KNEE, LM.LEFT_ANKLE, 'left_leg'],
  [LM.RIGHT_HIP, LM.RIGHT_KNEE, 'right_leg'],
  [LM.RIGHT_KNEE, LM.RIGHT_ANKLE, 'right_leg'],
];

type PoseLandmarkerInstance = {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): {
    landmarks?: PoseLandmark[][];
    worldLandmarks?: PoseLandmark[][];
  };
  close?: () => void;
};

export class BodyCameraTracker {
  private processor: BodyPoseProcessorState = createBodyPoseProcessorState();
  private landmarker: PoseLandmarkerInstance | null = null;
  private landmarkerPromise: Promise<PoseLandmarkerInstance> | null = null;
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private previewCanvas: HTMLCanvasElement | null = null;
  private previewCtx: CanvasRenderingContext2D | null = null;

  private running = false;
  private startToken = 0;
  private status: BodyTrackerStatus = 'idle';
  private statusText = 'Standby';
  private lastVideoTime = -1;
  private lastDetectMs = 0;
  private lastLandmarks: PoseLandmark[] | null = null;

  private latestCommand: BodyControlCommand = {
    tracking: false,
    calibrated: false,
    walkSpeed: 0,
    turnRate: 0,
    punchSide: null,
    fireLaser: false,
    fireMissiles: false,
    triggerShield: false,
    triggerJump: false,
    activeGesture: 'idle',
    gestureLabel: 'BODY LINK STANDBY',
    mirrorPose: createNeutralMirrorPose(),
  };

  /** Attach the compact HUD preview canvas where mirrored webcam + hero skeleton are rendered. */
  public attachPreviewCanvas(canvas: HTMLCanvasElement | null): void {
    this.previewCanvas = canvas;
    this.previewCtx = canvas ? canvas.getContext('2d') : null;
  }

  public getStatus(): BodyTrackerStatus {
    return this.status;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public getUiState(enabled: boolean): BodyTrackerUiState {
    return {
      enabled,
      running: this.running,
      status: this.status,
      statusText: this.statusText,
      tracking: this.latestCommand.tracking,
      calibrated: this.latestCommand.calibrated,
      walkSpeed: this.latestCommand.walkSpeed,
      turnRate: this.latestCommand.turnRate,
      activeGesture: this.latestCommand.activeGesture,
      gestureLabel: this.latestCommand.gestureLabel,
    };
  }

  public recalibrate(): void {
    resetBodyCalibration(this.processor);
    this.latestCommand.calibrated = false;
    this.latestCommand.gestureLabel = 'CALIBRATING... STAND FACING CAMERA';
  }

  private async ensureLandmarker(): Promise<PoseLandmarkerInstance> {
    if (this.landmarker) return this.landmarker;
    if (this.landmarkerPromise) return this.landmarkerPromise;

    this.landmarkerPromise = (async () => {
      const vision = await import('@mediapipe/tasks-vision');
      const fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
      const attempts: Array<{ url: string; delegate: 'GPU' | 'CPU' }> = [
        { url: POSE_MODEL_FULL_URL, delegate: 'GPU' },
        { url: POSE_MODEL_LITE_URL, delegate: 'GPU' },
        { url: POSE_MODEL_LITE_URL, delegate: 'CPU' },
      ];
      let lastErr: unknown = null;
      for (const attempt of attempts) {
        try {
          const lm = await vision.PoseLandmarker.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: attempt.url,
              delegate: attempt.delegate,
            },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: 0.45,
            minPosePresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
          });
          this.landmarker = lm as unknown as PoseLandmarkerInstance;
          return this.landmarker;
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr ?? new Error('Unable to initialize PoseLandmarker');
    })();

    try {
      return await this.landmarkerPromise;
    } catch (err) {
      this.landmarkerPromise = null;
      throw err;
    }
  }

  public async start(): Promise<void> {
    if (this.running) return;
    const token = ++this.startToken;
    this.running = true;
    resetBodyCalibration(this.processor);
    this.lastLandmarks = null;
    this.lastVideoTime = -1;
    this.lastDetectMs = 0;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.status = 'unavailable';
      this.statusText = 'Camera unavailable on this device — keyboard & gamepad active.';
      this.drawPreview(null);
      return;
    }

    this.status = 'starting';
    this.statusText = 'Requesting camera access...';
    this.drawPreview(null);

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });
    } catch (err) {
      if (token !== this.startToken) return;
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.status = 'denied';
        this.statusText = 'Camera permission blocked — allow camera or use keyboard.';
      } else {
        this.status = 'unavailable';
        this.statusText = 'No webcam found — keyboard & gamepad remain active.';
      }
      this.drawPreview(null);
      return;
    }

    if (token !== this.startToken || !this.running) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    this.stream = stream;
    const video = document.createElement('video');
    video.srcObject = stream;
    video.playsInline = true;
    video.muted = true;
    video.autoplay = true;
    this.videoEl = video;

    try {
      await video.play();
    } catch {
      // Some browsers resolve play on metadata load
    }

    if (token !== this.startToken || !this.running) {
      this.stop();
      return;
    }

    this.status = 'loading_model';
    this.statusText = 'Loading body pose tracker...';
    this.drawPreview(null);

    try {
      await this.ensureLandmarker();
      if (token !== this.startToken || !this.running) return;
      this.status = 'active';
      this.statusText = 'Body Link Online';
    } catch {
      if (token !== this.startToken || !this.running) return;
      this.status = 'error';
      this.statusText = 'Pose model failed to load — check network or use keyboard.';
      this.drawPreview(null);
    }
  }

  public stop(): void {
    this.startToken++;
    this.running = false;
    this.status = 'idle';
    this.statusText = 'Standby';
    this.lastLandmarks = null;
    this.lastVideoTime = -1;

    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }

    this.latestCommand = {
      tracking: false,
      calibrated: false,
      walkSpeed: 0,
      turnRate: 0,
      punchSide: null,
      fireLaser: false,
      fireMissiles: false,
      triggerShield: false,
      triggerJump: false,
      activeGesture: 'idle',
      gestureLabel: 'BODY LINK STANDBY',
      mirrorPose: createNeutralMirrorPose(),
    };
  }

  /**
   * Advances tracking once per game frame.
   * Throttles MediaPipe inference to ~30 Hz while keeping output smooth and consuming one-shot triggers.
   */
  public poll(nowMs: number, dt: number): BodyControlCommand {
    if (!this.running) {
      return this.latestCommand;
    }

    // Consume one-shot triggers from previous frame unless a new detection runs right now
    let cmd: BodyControlCommand = {
      ...this.latestCommand,
      punchSide: null,
      fireLaser: false,
      fireMissiles: false,
      triggerShield: false,
      triggerJump: false,
    };

    if (
      this.status === 'active' &&
      this.landmarker &&
      this.videoEl &&
      this.videoEl.readyState >= 2 &&
      nowMs - this.lastDetectMs >= 28 &&
      this.videoEl.currentTime !== this.lastVideoTime
    ) {
      const detectDt = this.lastDetectMs > 0 ? Math.min(0.12, (nowMs - this.lastDetectMs) / 1000) : Math.max(dt, 1 / 30);
      this.lastDetectMs = nowMs;
      this.lastVideoTime = this.videoEl.currentTime;
      try {
        const result = this.landmarker.detectForVideo(this.videoEl, nowMs);
        const pose = result.landmarks && result.landmarks.length > 0 ? result.landmarks[0] : null;
        const worldPose =
          result.worldLandmarks && result.worldLandmarks.length > 0 ? result.worldLandmarks[0] : null;
        this.lastLandmarks = pose;
        cmd = processBodyPoseFrame(this.processor, pose, detectDt, worldPose);
        this.latestCommand = cmd;
      } catch {
        // Keep previous smooth state on transient video frame error
      }
      this.drawPreview(this.lastLandmarks);
    } else if (this.status !== 'active') {
      this.drawPreview(this.lastLandmarks);
    }

    return cmd;
  }

  /**
   * Injects a 33-landmark pose directly through the exact kinematics pipeline and skeleton preview.
   * Useful for deterministic automated tests when running headless without a physical webcam.
   */
  public injectSyntheticPose(landmarks: PoseLandmark[], dt = 1 / 30): BodyControlCommand {
    if (!this.running) {
      this.running = true;
    }
    this.status = 'active';
    this.statusText = 'Body Link Online';
    this.lastLandmarks = landmarks;
    const cmd = processBodyPoseFrame(this.processor, landmarks, dt);
    this.latestCommand = cmd;
    this.drawPreview(landmarks);
    return cmd;
  }

  private drawPreview(landmarks: PoseLandmark[] | null): void {
    const canvas = this.previewCanvas;
    const ctx = this.previewCtx;
    if (!canvas || !ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background: live mirrored webcam feed OR cyber-grid backdrop
    if (this.videoEl && this.videoEl.readyState >= 2) {
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(this.videoEl, 0, 0, w, h);
      ctx.restore();
      // Subtle dark vignette so glowing skeleton pops cleanly
      ctx.fillStyle = 'rgba(8, 14, 30, 0.28)';
      ctx.fillRect(0, 0, w, h);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0d1936');
      grad.addColorStop(1, '#070d1e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle holographic cockpit grid
      ctx.strokeStyle = 'rgba(82, 235, 255, 0.14)';
      ctx.lineWidth = 1;
      for (let gx = 24; gx < w; gx += 24) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 24; gy < h; gy += 24) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }
    }

    if (!landmarks || landmarks.length < 25) return;

    // Color-code skeleton by active Mega Zord gesture!
    const g = this.latestCommand.activeGesture;
    const boneColor =
      g === 'laser'
        ? '#ffd83b'
        : g === 'punch_left' || g === 'punch_right'
          ? '#ff5a36'
          : g === 'shield'
            ? '#38e8ff'
            : g === 'missiles'
              ? '#ff64b4'
              : g === 'walk'
                ? '#62ff8c'
                : '#52ebff';

    const px = (lm: PoseLandmark) => (1 - lm.x) * w; // mirrored selfie X
    const py = (lm: PoseLandmark) => lm.y * h;

    // Draw glowing limb-matched neon skeleton bones (Green Left Arm, Pink Right Arm, Yellow Left Leg, Blue Right Leg)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.5;
    ctx.shadowBlur = 8;

    const partColor = (part: 'left_arm' | 'right_arm' | 'left_leg' | 'right_leg' | 'torso'): string => {
      if (g === 'laser' || g === 'shield') return boneColor;
      if (part === 'left_arm') return '#38ff88';
      if (part === 'right_arm') return '#ff64b4';
      if (part === 'left_leg') return '#ffd83b';
      if (part === 'right_leg') return '#38b6ff';
      return boneColor;
    };

    for (const [aIdx, bIdx, part] of SKELETON_EDGES) {
      const a = landmarks[aIdx];
      const b = landmarks[bIdx];
      if (!a || !b) continue;
      if ((a.visibility ?? 1) < 0.3 || (b.visibility ?? 1) < 0.3) continue;
      const col = partColor(part);
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.beginPath();
      ctx.moveTo(px(a), py(a));
      ctx.lineTo(px(b), py(b));
      ctx.stroke();
    }

    // Draw head halo around nose
    const nose = landmarks[LM.NOSE];
    if (nose && (nose.visibility ?? 1) > 0.3) {
      ctx.strokeStyle = boneColor;
      ctx.shadowColor = boneColor;
      ctx.beginPath();
      ctx.arc(px(nose), py(nose), 11, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw crisp joint nodes (color-matched fists on wrists!)
    const keyJoints = [
      LM.LEFT_SHOULDER,
      LM.RIGHT_SHOULDER,
      LM.LEFT_ELBOW,
      LM.RIGHT_ELBOW,
      LM.LEFT_WRIST,
      LM.RIGHT_WRIST,
      LM.LEFT_HIP,
      LM.RIGHT_HIP,
      LM.LEFT_KNEE,
      LM.RIGHT_KNEE,
    ];
    for (const idx of keyJoints) {
      const pt = landmarks[idx];
      if (!pt || (pt.visibility ?? 1) < 0.3) continue;
      const isLeftWrist = idx === LM.LEFT_WRIST;
      const isRightWrist = idx === LM.RIGHT_WRIST;
      ctx.beginPath();
      ctx.arc(px(pt), py(pt), isLeftWrist || isRightWrist ? 5.5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isLeftWrist ? '#38ff88' : isRightWrist ? '#ff64b4' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#0e1220';
      ctx.stroke();
    }
    ctx.restore();
  }
}
