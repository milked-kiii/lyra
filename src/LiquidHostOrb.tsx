import { useEffect, useRef, useState } from 'react';

const bubbleVideoUrl = '/lyra-speaking.mp4';

export type LiquidHostOrbMode = 'paused' | 'music' | 'speaking';
export type LiquidHostOrbState = LiquidHostOrbMode | 'silent';

export type LiquidHostOrbMotion = {
  mode: LiquidHostOrbState;
  voiceLevel?: number;
};

type LiquidHostOrbProps = {
  state?: LiquidHostOrbState;
  motion?: LiquidHostOrbMotion;
  renderMode?: 'hybrid' | 'canvas';
};

export type LiquidHostOrbMotionConfig = {
  scaleAmplitude: number;
  shapeAmplitude: number;
  speed: number;
  glow: number;
  baseAlpha: number;
};

const MOTION_CONFIG: Record<
  LiquidHostOrbMode,
  {
    scaleAmplitude: number;
    shapeAmplitude: number;
    speed: number;
    glow: number;
    baseAlpha: number;
  }
> = {
  paused: { scaleAmplitude: 0.014, shapeAmplitude: 0.022, speed: 0.14, glow: 0.42, baseAlpha: 0.92 },
  music: { scaleAmplitude: 0.052, shapeAmplitude: 0.038, speed: 0.58, glow: 0.54, baseAlpha: 0.96 },
  speaking: { scaleAmplitude: 0.058, shapeAmplitude: 0.036, speed: 1.24, glow: 0.62, baseAlpha: 1 }
};

type BlobPoint = {
  x: number;
  y: number;
};

type RenderMotion = LiquidHostOrbMotionConfig & {
  mode: LiquidHostOrbMode;
  voiceLevel: number;
};

export function normalizeLiquidHostOrbMotion(input: LiquidHostOrbState | LiquidHostOrbMotion): {
  mode: LiquidHostOrbMode;
  voiceLevel: number;
} {
  const rawMode = typeof input === 'string' ? input : input.mode;
  const mode: LiquidHostOrbMode = rawMode === 'silent' ? 'paused' : rawMode;

  if (typeof input !== 'string' && typeof input.voiceLevel === 'number') {
    return {
      mode,
      voiceLevel: clamp(input.voiceLevel, 0, 1)
    };
  }

  return {
    mode,
    voiceLevel: mode === 'speaking' ? 0.42 : mode === 'music' ? 0.28 : 0
  };
}

export function shouldUseSpeakingVideo(input: LiquidHostOrbState | LiquidHostOrbMotion): boolean {
  return normalizeLiquidHostOrbMotion(input).mode === 'speaking';
}

export function getGeneratedVideoPlayback(input: LiquidHostOrbState | LiquidHostOrbMotion): 'poster' | 'loop' {
  return shouldUseSpeakingVideo(input) ? 'loop' : 'poster';
}

export function getLiquidHostOrbMotionConfig(input: LiquidHostOrbState | LiquidHostOrbMotion): LiquidHostOrbMotionConfig {
  const motion = normalizeLiquidHostOrbMotion(input);
  const base = MOTION_CONFIG[motion.mode];
  const voiceBoost = motion.mode === 'speaking' ? motion.voiceLevel : motion.voiceLevel * 0.35;

  return {
    scaleAmplitude: base.scaleAmplitude * (1 + voiceBoost * 0.16),
    shapeAmplitude: base.shapeAmplitude * (1 + voiceBoost * 0.14),
    speed: base.speed * (1 + voiceBoost * 0.08),
    glow: base.glow + voiceBoost * 0.045,
    baseAlpha: base.baseAlpha
  };
}

export function shouldInitializeOrbVideo(renderMode: 'hybrid' | 'canvas'): boolean {
  return renderMode === 'hybrid';
}

export function LiquidHostOrb({ state = 'paused', motion, renderMode = 'hybrid' }: LiquidHostOrbProps) {
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isHoveringRef = useRef(false);
  const hoverLevelRef = useRef(0);
  const [isVideoKeyReady, setIsVideoKeyReady] = useState(false);
  const renderMotionRef = useRef<RenderMotion>({
    mode: 'paused',
    voiceLevel: 0,
    ...getLiquidHostOrbMotionConfig('paused')
  });
  const targetMotion = normalizeLiquidHostOrbMotion(motion ?? state);
  const displayState = targetMotion.mode;
  const isSpeakingVideo = shouldUseSpeakingVideo(motion ?? state);
  const generatedVideoPlayback = getGeneratedVideoPlayback(motion ?? state);

  useEffect(() => {
    const fallbackCanvas = fallbackCanvasRef.current;
    const videoCanvas = videoCanvasRef.current;
    if (!fallbackCanvas || !videoCanvas) return undefined;

    const context = fallbackCanvas.getContext('2d');
    if (!context) return undefined;

    const videoRenderer = shouldInitializeOrbVideo(renderMode)
      ? createVideoLumaKeyRenderer(videoCanvas, bubbleVideoUrl)
      : null;
    let animationFrame = 0;
    let disposed = false;
    let hasReportedVideoReady = false;

    const resize = () => {
      const rect = fallbackCanvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.max(1, Math.floor(rect.width * ratio));
      const pixelHeight = Math.max(1, Math.floor(rect.height * ratio));
      fallbackCanvas.width = pixelWidth;
      fallbackCanvas.height = pixelHeight;
      videoCanvas.width = pixelWidth;
      videoCanvas.height = pixelHeight;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(fallbackCanvas);

    const draw = (timestamp: number) => {
      if (disposed) return;

      const targetConfig = getLiquidHostOrbMotionConfig(motion ?? state);
      renderMotionRef.current = interpolateMotion(renderMotionRef.current, {
        mode: targetMotion.mode,
        voiceLevel: targetMotion.voiceLevel,
        ...targetConfig
      });
      hoverLevelRef.current = lerp(hoverLevelRef.current, isHoveringRef.current ? 1 : 0, 0.11);
      const interactiveMotion = applyHoverMotion(renderMotionRef.current, hoverLevelRef.current);
      const time = timestamp / 1000;
      drawSoftOrb(context, fallbackCanvas, interactiveMotion, time);

      if (videoRenderer?.render(interactiveMotion, time, hoverLevelRef.current, generatedVideoPlayback) && !hasReportedVideoReady) {
        hasReportedVideoReady = true;
        setIsVideoKeyReady(true);
      }

      animationFrame = window.requestAnimationFrame(draw);
    };

    draw(0);

    return () => {
      disposed = true;
      observer.disconnect();
      videoRenderer?.destroy();
      window.cancelAnimationFrame(animationFrame);
    };
  }, [motion, state, targetMotion.mode, targetMotion.voiceLevel, generatedVideoPlayback, renderMode]);

  return (
    <figure
      className="liquid-orb-shell"
      aria-label="Lyra 的声音形象"
      data-video-key-ready={isVideoKeyReady ? 'true' : 'false'}
      data-speaking-video={renderMode === 'hybrid' && isSpeakingVideo ? 'true' : 'false'}
      data-render-mode={renderMode}
      onPointerEnter={() => {
        isHoveringRef.current = true;
      }}
      onPointerLeave={() => {
        isHoveringRef.current = false;
      }}
      onPointerCancel={() => {
        isHoveringRef.current = false;
      }}
    >
      <canvas
        ref={fallbackCanvasRef}
        className="liquid-host-orb liquid-host-orb-fallback"
        data-testid="liquid-host-orb"
        data-motion-state={displayState}
      />
      <canvas
        ref={videoCanvasRef}
        className="liquid-host-orb liquid-host-orb-video"
        aria-hidden="true"
        data-motion-state={displayState}
      />
      <figcaption className="sr-only">
        Lyra 的透明虹彩玻璃气泡。主持人说话时波动更明显，音乐播放时轻微呼吸，停止时静止。
      </figcaption>
    </figure>
  );
}

function drawSoftOrb(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  motion: RenderMotion,
  time: number
) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.min(width, height) * 0.335;
  const emotionalPulse =
    Math.sin(time * motion.speed * 1.45) * 0.72 +
    Math.sin(time * motion.speed * 2.35 + 1.1) * 0.28;
  const pulse = 1 + emotionalPulse * motion.scaleAmplitude;
  const outlineAmplitude = Math.max(motion.shapeAmplitude, 0.09) + motion.voiceLevel * 0.008;
  const points = createOrbPoints(centerX, centerY, radius * pulse, outlineAmplitude, motion.speed, time);

  context.clearRect(0, 0, width, height);
  drawGlassShadow(context, centerX, centerY, radius, motion.glow, motion.baseAlpha);

  context.save();
  buildSmoothPath(context, points);
  context.clip();
  drawPrismaticCore(context, centerX, centerY, radius, motion.glow, motion.baseAlpha, time);
  drawIridescentBands(context, centerX, centerY, radius, motion.glow, motion.speed, time);
  drawSpecularHighlights(context, centerX, centerY, radius, motion.glow, time);
  context.restore();

  drawGlassRim(context, points, centerX, centerY, radius, motion.glow, time);
}

function createOrbPoints(
  centerX: number,
  centerY: number,
  radius: number,
  amplitude: number,
  speed: number,
  time: number
): BlobPoint[] {
  const radii = createSmoothedOutlineRadii(amplitude, speed, time);
  const points: BlobPoint[] = [];

  for (let index = 0; index < radii.length; index += 1) {
    const angle = (Math.PI * 2 * index) / radii.length;
    const glassWarp =
      Math.sin(angle * 2.1 + time * speed * 0.18 + 0.4) * amplitude * 0.5 +
      Math.cos(angle * 3.2 - time * speed * 0.12 - 1.1) * amplitude * 0.32;
    const variation = radii[index] + glassWarp;
    points.push({
      x: centerX + Math.cos(angle) * radius * variation,
      y: centerY + Math.sin(angle) * radius * variation
    });
  }

  return points;
}

export function createLiquidHostOrbOutlineRadii(
  input: LiquidHostOrbState | LiquidHostOrbMotion,
  time: number,
  count = 68
): number[] {
  const config = getLiquidHostOrbMotionConfig(input);
  return createSmoothedOutlineRadii(config.shapeAmplitude, config.speed, time, count);
}

function createSmoothedOutlineRadii(
  amplitude: number,
  speed: number,
  time: number,
  count = 68
): number[] {
  let radii = Array.from({ length: count }, (_, index) => {
    const angle = (Math.PI * 2 * index) / count;
    const organicNoise =
      Math.sin(angle * 1.05 + time * speed * 0.55) * 0.54 +
      Math.sin(angle * 1.85 - time * speed * 0.38 + 0.8) * 0.28 +
      Math.cos(angle * 2.55 + time * speed * 0.28) * 0.12;

    return 1 + organicNoise * amplitude;
  });

  for (let pass = 0; pass < 4; pass += 1) {
    radii = smoothCircularValues(radii);
  }

  return radii;
}

function smoothCircularValues(values: number[]): number[] {
  return values.map((value, index) => {
    const previous = values[(index - 1 + values.length) % values.length];
    const next = values[(index + 1) % values.length];
    return previous * 0.24 + value * 0.52 + next * 0.24;
  });
}

function buildSmoothPath(context: CanvasRenderingContext2D, points: BlobPoint[]) {
  context.beginPath();

  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    const controlX = (current.x + next.x) / 2;
    const controlY = (current.y + next.y) / 2;

    if (index === 0) {
      context.moveTo(controlX, controlY);
    } else {
      context.quadraticCurveTo(current.x, current.y, controlX, controlY);
    }
  }

  context.closePath();
}

function drawAmbientHalo(
  context: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
  glow: number,
  time: number
) {
  context.save();
  context.globalCompositeOperation = 'screen';

  const blueGold = context.createRadialGradient(
    centerX - radius * 0.18 + Math.sin(time * 0.22) * radius * 0.04,
    centerY - radius * 0.28,
    0,
    centerX,
    centerY,
    radius * 1.72
  );
  blueGold.addColorStop(0, `rgba(224, 182, 82, ${0.08 + glow * 0.11})`);
  blueGold.addColorStop(0.38, `rgba(21, 104, 143, ${0.08 + glow * 0.1})`);
  blueGold.addColorStop(0.72, `rgba(60, 86, 72, ${0.035 + glow * 0.04})`);
  blueGold.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = blueGold;
  context.fillRect(centerX - radius * 1.7, centerY - radius * 1.7, radius * 3.4, radius * 3.4);

  const edgeAura = context.createRadialGradient(centerX + radius * 0.2, centerY + radius * 0.12, 0, centerX, centerY, radius * 1.5);
  edgeAura.addColorStop(0, `rgba(255, 241, 190, ${0.05 + glow * 0.08})`);
  edgeAura.addColorStop(0.55, `rgba(45, 152, 126, ${0.04 + glow * 0.06})`);
  edgeAura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = edgeAura;
  context.fillRect(centerX - radius * 1.7, centerY - radius * 1.7, radius * 3.4, radius * 3.4);

  context.restore();
}

function drawGlassShadow(
  context: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
  glow: number,
  baseAlpha: number
) {
  const contact = context.createRadialGradient(centerX, centerY + radius * 0.36, radius * 0.18, centerX, centerY + radius * 0.28, radius * 1.18);
  contact.addColorStop(0, `rgba(0, 3, 5, ${0.58 * baseAlpha})`);
  contact.addColorStop(0.56, `rgba(0, 8, 10, ${(0.26 + glow * 0.05) * baseAlpha})`);
  contact.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = contact;
  context.beginPath();
  context.ellipse(centerX, centerY + radius * 0.32, radius * 1.08, radius * 0.84, 0, 0, Math.PI * 2);
  context.fill();
}

function drawPrismaticCore(
  context: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
  glow: number,
  baseAlpha: number,
  time: number
) {
  const body = context.createRadialGradient(centerX - radius * 0.08, centerY - radius * 0.08, radius * 0.04, centerX, centerY, radius * 1.04);
  body.addColorStop(0, `rgba(0, 5, 10, ${0.76 * baseAlpha})`);
  body.addColorStop(0.28, `rgba(3, 30, 46, ${0.68 * baseAlpha})`);
  body.addColorStop(0.52, `rgba(1, 14, 21, ${0.72 * baseAlpha})`);
  body.addColorStop(0.76, `rgba(14, 36, 33, ${(0.5 + glow * 0.07) * baseAlpha})`);
  body.addColorStop(1, `rgba(226, 203, 140, ${(0.18 + glow * 0.08) * baseAlpha})`);
  context.fillStyle = body;
  context.fillRect(centerX - radius * 1.12, centerY - radius * 1.12, radius * 2.24, radius * 2.24);

  context.globalCompositeOperation = 'screen';

  const blueWell = context.createRadialGradient(
    centerX + Math.sin(time * 0.28) * radius * 0.1,
    centerY + radius * 0.05,
    0,
    centerX,
    centerY,
    radius * 0.88
  );
  blueWell.addColorStop(0, `rgba(4, 91, 145, ${0.32 + glow * 0.2})`);
  blueWell.addColorStop(0.36, `rgba(4, 68, 117, ${0.26 + glow * 0.14})`);
  blueWell.addColorStop(0.72, `rgba(14, 110, 91, ${0.12 + glow * 0.08})`);
  blueWell.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = blueWell;
  context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);

  const amberPool = context.createRadialGradient(
    centerX - radius * 0.36 + Math.sin(time * 0.34) * radius * 0.08,
    centerY - radius * 0.46,
    0,
    centerX - radius * 0.2,
    centerY - radius * 0.28,
    radius * 0.7
  );
  amberPool.addColorStop(0, `rgba(255, 191, 65, ${0.42 + glow * 0.16})`);
  amberPool.addColorStop(0.42, `rgba(148, 82, 24, ${0.18 + glow * 0.08})`);
  amberPool.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = amberPool;
  context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);

  const deepPocket = context.createRadialGradient(centerX + radius * 0.18, centerY + radius * 0.06, radius * 0.08, centerX, centerY, radius * 0.76);
  deepPocket.addColorStop(0, `rgba(0, 0, 0, ${0.22 * baseAlpha})`);
  deepPocket.addColorStop(0.7, `rgba(0, 7, 11, ${0.16 * baseAlpha})`);
  deepPocket.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.globalCompositeOperation = 'multiply';
  context.fillStyle = deepPocket;
  context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);

  context.globalCompositeOperation = 'source-over';
}

function drawIridescentBands(
  context: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
  glow: number,
  speed: number,
  time: number
) {
  if (speed === 0) {
    return;
  }

  context.save();
  context.globalCompositeOperation = 'screen';

  for (let band = 0; band < 7; band += 1) {
    const phase = time * speed * 0.48 + band * 0.92;
    const y = centerY + (band - 3) * radius * 0.16 + Math.sin(phase) * radius * 0.075;
    const gradient = context.createLinearGradient(centerX - radius * 0.82, y, centerX + radius * 0.82, y + radius * 0.2);
    const alpha = 0.026 + glow * 0.052;
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(0.2, `rgba(255, 191, 57, ${alpha * 1.08})`);
    gradient.addColorStop(0.43, `rgba(5, 110, 180, ${alpha * 1.3})`);
    gradient.addColorStop(0.62, `rgba(38, 178, 132, ${alpha})`);
    gradient.addColorStop(0.82, `rgba(235, 222, 161, ${alpha * 0.9})`);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');

    context.strokeStyle = gradient;
    context.lineWidth = radius * (band === 1 || band === 5 ? 0.06 : 0.038);
    context.beginPath();
    for (let step = 0; step <= 64; step += 1) {
      const t = step / 64;
      const x = centerX - radius * 0.76 + t * radius * 1.52;
      const wave = Math.sin(t * Math.PI * 2.2 + phase) * radius * 0.04 + Math.sin(t * Math.PI * 4.4 - phase) * radius * 0.012;
      if (step === 0) {
        context.moveTo(x, y + wave);
      } else {
        context.lineTo(x, y + wave);
      }
    }
    context.stroke();
  }

  context.restore();
}

function drawSpecularHighlights(
  context: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
  glow: number,
  time: number
) {
  context.save();
  context.globalCompositeOperation = 'screen';

  const crown = context.createRadialGradient(
    centerX - radius * 0.42 + Math.sin(time * 0.28) * radius * 0.04,
    centerY - radius * 0.54,
    0,
    centerX - radius * 0.36,
    centerY - radius * 0.47,
    radius * 0.52
  );
  crown.addColorStop(0, `rgba(255, 247, 215, ${0.72 + glow * 0.18})`);
  crown.addColorStop(0.24, `rgba(255, 211, 117, ${0.32 + glow * 0.12})`);
  crown.addColorStop(0.62, `rgba(255, 255, 255, ${0.1 + glow * 0.04})`);
  crown.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = crown;
  context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);

  const sideSpark = context.createRadialGradient(centerX + radius * 0.62, centerY - radius * 0.1, 0, centerX + radius * 0.54, centerY - radius * 0.04, radius * 0.36);
  sideSpark.addColorStop(0, `rgba(255, 255, 244, ${0.34 + glow * 0.14})`);
  sideSpark.addColorStop(0.46, `rgba(138, 194, 204, ${0.16 + glow * 0.06})`);
  sideSpark.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = sideSpark;
  context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);

  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.lineWidth = radius * 0.035;
  context.strokeStyle = `rgba(255, 250, 220, ${0.18 + glow * 0.12})`;
  context.shadowBlur = radius * 0.08;
  context.shadowColor = `rgba(255, 236, 172, ${0.18 + glow * 0.12})`;
  context.beginPath();
  context.moveTo(centerX - radius * 0.52, centerY - radius * 0.5);
  context.bezierCurveTo(
    centerX - radius * 0.16,
    centerY - radius * 0.76,
    centerX + radius * 0.16,
    centerY - radius * 0.6,
    centerX + radius * 0.38,
    centerY - radius * 0.46
  );
  context.stroke();

  context.restore();
}

function interpolateMotion(current: RenderMotion, target: RenderMotion): RenderMotion {
  const ease = 0.075;

  return {
    mode: target.mode,
    voiceLevel: lerp(current.voiceLevel, target.voiceLevel, ease),
    scaleAmplitude: lerp(current.scaleAmplitude, target.scaleAmplitude, ease),
    shapeAmplitude: lerp(current.shapeAmplitude, target.shapeAmplitude, ease),
    speed: lerp(current.speed, target.speed, ease),
    glow: lerp(current.glow, target.glow, ease),
    baseAlpha: lerp(current.baseAlpha, target.baseAlpha, ease)
  };
}

function applyHoverMotion(motion: RenderMotion, hoverLevel: number): RenderMotion {
  if (hoverLevel <= 0.001 || motion.mode === 'speaking') {
    return motion;
  }

  const hoverBoost = clamp(hoverLevel, 0, 1);
  const hoverVoice = motion.mode === 'music' ? 0.12 : 0.2;

  return {
    ...motion,
    voiceLevel: Math.max(motion.voiceLevel, hoverVoice * hoverBoost),
    scaleAmplitude: motion.scaleAmplitude * (1 + hoverBoost * 0.1),
    shapeAmplitude: motion.shapeAmplitude * (1 + hoverBoost * 0.08),
    speed: motion.speed * (1 + hoverBoost * 2.8),
    glow: motion.glow + hoverBoost * 0.035
  };
}

function lerp(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function pickOrbTextureFrameTime(duration: number) {
  if (Number.isFinite(duration) && duration > 0.9) {
    return Math.min(duration - 0.12, Math.max(0.42, duration * 0.38));
  }

  if (Number.isFinite(duration) && duration > 0.18) {
    return duration * 0.5;
  }

  return 0;
}

type VideoLumaKeyRenderer = {
  render: (motion: RenderMotion, time: number, hoverLevel: number, playback: 'poster' | 'loop') => boolean;
  destroy: () => void;
};

const LUMA_KEY_VERTEX_SHADER = `
attribute vec2 a_position;
attribute vec2 a_uv;

varying vec2 v_uv;

void main() {
  v_uv = a_uv;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const LUMA_KEY_FRAGMENT_SHADER = `
precision highp float;

uniform sampler2D u_video;
uniform vec2 u_mediaScale;
uniform vec2 u_mediaOffset;
uniform vec2 u_texel;
uniform float u_videoAspect;
uniform float u_keyLow;
uniform float u_keyHigh;
uniform float u_subjectRadius;
uniform float u_subjectFeather;
uniform float u_alphaCurve;
uniform float u_glow;
uniform float u_opacity;
uniform float u_particleGate;
uniform float u_time;
uniform float u_motionEnergy;
uniform float u_shapeAmplitude;
uniform float u_scaleAmplitude;
uniform float u_speed;
uniform float u_hoverLevel;

varying vec2 v_uv;

float lumaOf(vec3 color) {
  return dot(color, vec3(0.2126, 0.7152, 0.0722));
}

float keyAt(vec2 uv) {
  vec3 color = texture2D(u_video, uv).rgb;
  return smoothstep(u_keyLow, u_keyHigh, lumaOf(color));
}

float insideMedia(vec2 uv) {
  vec2 lower = step(vec2(0.0), uv);
  vec2 upper = step(uv, vec2(1.0));
  return lower.x * lower.y * upper.x * upper.y;
}

void main() {
  vec2 mediaUv = (v_uv - u_mediaOffset) / u_mediaScale;
  if (insideMedia(mediaUv) < 0.5) {
    discard;
  }

  vec2 centeredUv = mediaUv - vec2(0.5);
  float pulse =
    1.0 +
    u_scaleAmplitude *
      u_motionEnergy *
      (sin(u_time * u_speed * 1.55) * 0.52 + sin(u_time * u_speed * 2.35 + 1.1) * 0.2);
  vec2 pulsedUv = vec2(0.5) + centeredUv / pulse;

  vec2 warpSpace = pulsedUv - vec2(0.5);
  vec2 aspectWarpSpace = warpSpace;
  aspectWarpSpace.x *= u_videoAspect;
  float angle = atan(aspectWarpSpace.y, aspectWarpSpace.x);
  float radius = length(aspectWarpSpace);
  float radialWave =
    sin(angle * 2.4 + u_time * u_speed * 0.85) * 0.48 +
    sin(angle * 4.7 - u_time * u_speed * 1.18 + 0.8) * 0.32 +
    cos(angle * 6.1 + u_time * u_speed * 0.58) * 0.2;
  vec2 radialDirection = normalize(warpSpace + vec2(0.0001));
  vec2 tangentDirection = vec2(-radialDirection.y, radialDirection.x);
  float outerInfluence = smoothstep(0.14, u_subjectRadius + u_subjectFeather, radius);
  float surfaceRipple =
    sin((warpSpace.x + warpSpace.y) * 28.0 + u_time * u_speed * 1.4) *
    u_shapeAmplitude *
    u_motionEnergy *
    0.08;
  vec2 sourceUv =
    pulsedUv +
    radialDirection * radialWave * u_shapeAmplitude * u_motionEnergy * outerInfluence * 0.48 +
    tangentDirection * surfaceRipple;

  vec2 clampedSourceUv = clamp(sourceUv, vec2(0.002), vec2(0.998));
  float mediaEdgeDistance = min(min(sourceUv.x, sourceUv.y), min(1.0 - sourceUv.x, 1.0 - sourceUv.y));
  float mediaEdgeMask = smoothstep(-0.012, 0.025, mediaEdgeDistance);

  vec4 source = texture2D(u_video, clampedSourceUv);
  float luma = lumaOf(source.rgb);
  float rawAlpha = smoothstep(u_keyLow, u_keyHigh, luma);
  float chroma = length(source.rgb - vec3(luma));

  float support = 0.0;
  support += step(0.12, keyAt(clampedSourceUv + u_texel * vec2(-1.5, -1.5)));
  support += step(0.12, keyAt(clampedSourceUv + u_texel * vec2( 0.0, -1.5)));
  support += step(0.12, keyAt(clampedSourceUv + u_texel * vec2( 1.5, -1.5)));
  support += step(0.12, keyAt(clampedSourceUv + u_texel * vec2(-1.5,  0.0)));
  support += step(0.12, keyAt(clampedSourceUv));
  support += step(0.12, keyAt(clampedSourceUv + u_texel * vec2( 1.5,  0.0)));
  support += step(0.12, keyAt(clampedSourceUv + u_texel * vec2(-1.5,  1.5)));
  support += step(0.12, keyAt(clampedSourceUv + u_texel * vec2( 0.0,  1.5)));
  support += step(0.12, keyAt(clampedSourceUv + u_texel * vec2( 1.5,  1.5)));

  float particleGate = max(smoothstep(u_particleGate, u_particleGate + 2.0, support), smoothstep(0.72, 0.96, rawAlpha));

  float spectralEvidence = smoothstep(0.055, 0.18, chroma);
  float highlightEvidence = smoothstep(0.18, 0.42, luma);
  float refractionAlpha = spectralEvidence * 0.34;

  float alpha = max(rawAlpha * particleGate, refractionAlpha);
  alpha *= max(spectralEvidence * 0.78, highlightEvidence);
  alpha = pow(clamp(alpha * mediaEdgeMask, 0.0, 1.0), u_alphaCurve) * u_opacity;

  if (alpha < 0.018) {
    discard;
  }

  vec3 color = source.rgb * (1.04 + u_glow * 0.1 + u_hoverLevel * 0.035);

  gl_FragColor = vec4(color, alpha);
}
`;

function createVideoLumaKeyRenderer(canvas: HTMLCanvasElement, videoUrl: string): VideoLumaKeyRenderer | null {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true
  });

  if (!gl) {
    return null;
  }

  const program = createProgram(gl, LUMA_KEY_VERTEX_SHADER, LUMA_KEY_FRAGMENT_SHADER);
  if (!program) {
    return null;
  }

  const vertexBuffer = gl.createBuffer();
  const texture = gl.createTexture();
  if (!vertexBuffer || !texture) {
    return null;
  }

  const vertices = new Float32Array([
    -1, -1, 0, 0,
    1, -1, 1, 0,
    -1, 1, 0, 1,
    1, 1, 1, 1
  ]);

  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const video = document.createElement('video');
  video.src = videoUrl;
  video.muted = true;
  video.defaultMuted = true;
  video.volume = 0;
  video.loop = true;
  video.autoplay = false;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';

  let isTextureFrameReady = false;

  const markTextureFrameReady = () => {
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      return;
    }

    isTextureFrameReady = true;
  };

  const handleLoadedData = () => {
    markTextureFrameReady();
  };

  video.addEventListener('loadeddata', handleLoadedData);
  video.addEventListener('canplay', markTextureFrameReady);
  video.load();

  const attributes = {
    position: gl.getAttribLocation(program, 'a_position'),
    uv: gl.getAttribLocation(program, 'a_uv')
  };
  const uniforms = getLumaKeyUniforms(gl, program);
  if (!uniforms) {
    gl.deleteTexture(texture);
    gl.deleteBuffer(vertexBuffer);
    gl.deleteProgram(program);
    return null;
  }

  return {
    render(motion, time, hoverLevel, playback) {
      if (!isTextureFrameReady || !video.videoWidth || !video.videoHeight) {
        return false;
      }

      if (playback === 'loop') {
        if (video.paused) {
          video.play().catch(() => {
            // A static first frame remains visible if playback is blocked.
          });
        }
      } else {
        if (!video.paused) {
          video.pause();
        }
        if (video.currentTime > 0.04) {
          video.currentTime = 0;
        }
      }

      const canvasWidth = Math.max(1, canvas.width);
      const canvasHeight = Math.max(1, canvas.height);
      const canvasAspect = canvasWidth / canvasHeight;
      const videoAspect = video.videoWidth / video.videoHeight;
      const mediaScale =
        canvasAspect > videoAspect
          ? { x: videoAspect / canvasAspect, y: 1 }
          : { x: 1, y: canvasAspect / videoAspect };
      const mediaOffset = {
        x: (1 - mediaScale.x) / 2,
        y: (1 - mediaScale.y) / 2
      };
      const voiceLift = motion.mode === 'speaking' ? motion.voiceLevel * 0.12 : 0;
      const musicLift = motion.mode === 'music' ? 0.04 : 0;
      const opacity = Math.min(1, 0.9 + voiceLift + musicLift);

      gl.viewport(0, 0, canvasWidth, canvasHeight);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);

      gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
      gl.enableVertexAttribArray(attributes.position);
      gl.vertexAttribPointer(attributes.position, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(attributes.uv);
      gl.vertexAttribPointer(attributes.uv, 2, gl.FLOAT, false, 16, 8);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      }

      const hoverBoost = 0;
      const motionEnergy = 0;
      const proceduralSpeed = 0;

      gl.uniform1i(uniforms.video, 0);
      gl.uniform2f(uniforms.mediaScale, mediaScale.x, mediaScale.y);
      gl.uniform2f(uniforms.mediaOffset, mediaOffset.x, mediaOffset.y);
      gl.uniform2f(uniforms.texel, 1 / video.videoWidth, 1 / video.videoHeight);
      gl.uniform1f(uniforms.videoAspect, videoAspect);
      gl.uniform1f(uniforms.keyLow, 0.052);
      gl.uniform1f(uniforms.keyHigh, 0.245);
      gl.uniform1f(uniforms.subjectRadius, 0.455 + Math.sin(time * motion.speed * 0.6) * motion.scaleAmplitude * 0.28);
      gl.uniform1f(uniforms.subjectFeather, 0.036);
      gl.uniform1f(uniforms.alphaCurve, 0.86);
      gl.uniform1f(uniforms.glow, motion.glow);
      gl.uniform1f(uniforms.opacity, opacity);
      gl.uniform1f(uniforms.particleGate, 2.6);
      gl.uniform1f(uniforms.time, time);
      gl.uniform1f(uniforms.motionEnergy, motionEnergy);
      gl.uniform1f(uniforms.shapeAmplitude, 0);
      gl.uniform1f(uniforms.scaleAmplitude, 0);
      gl.uniform1f(uniforms.speed, proceduralSpeed);
      gl.uniform1f(uniforms.hoverLevel, hoverBoost);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    },
    destroy() {
      video.removeEventListener('loadeddata', handleLoadedData);
      video.removeEventListener('canplay', markTextureFrameReady);
      video.pause();
      video.removeAttribute('src');
      video.load();
      gl.deleteTexture(texture);
      gl.deleteBuffer(vertexBuffer);
      gl.deleteProgram(program);
    }
  };
}

function createProgram(gl: WebGLRenderingContext, vertexSource: string, fragmentSource: string) {
  const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertexShader || !fragmentShader) {
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    return null;
  }

  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  return program;
}

function createShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) {
    return null;
  }

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }

  return shader;
}

function getLumaKeyUniforms(gl: WebGLRenderingContext, program: WebGLProgram) {
  const entries = {
    video: 'u_video',
    mediaScale: 'u_mediaScale',
    mediaOffset: 'u_mediaOffset',
    texel: 'u_texel',
    videoAspect: 'u_videoAspect',
    keyLow: 'u_keyLow',
    keyHigh: 'u_keyHigh',
    subjectRadius: 'u_subjectRadius',
    subjectFeather: 'u_subjectFeather',
    alphaCurve: 'u_alphaCurve',
    glow: 'u_glow',
    opacity: 'u_opacity',
    particleGate: 'u_particleGate',
    time: 'u_time',
    motionEnergy: 'u_motionEnergy',
    shapeAmplitude: 'u_shapeAmplitude',
    scaleAmplitude: 'u_scaleAmplitude',
    speed: 'u_speed',
    hoverLevel: 'u_hoverLevel'
  };
  const uniforms = {} as Record<keyof typeof entries, WebGLUniformLocation>;

  for (const key of Object.keys(entries) as Array<keyof typeof entries>) {
    const location = gl.getUniformLocation(program, entries[key]);
    if (!location) {
      return null;
    }
    uniforms[key] = location;
  }

  return uniforms;
}

function drawGlassRim(
  context: CanvasRenderingContext2D,
  points: BlobPoint[],
  centerX: number,
  centerY: number,
  radius: number,
  glow: number,
  time: number
) {
  context.save();
  context.globalCompositeOperation = 'screen';

  buildSmoothPath(context, points);
  context.lineWidth = radius * 0.15;
  context.strokeStyle = `rgba(210, 239, 226, ${0.06 + glow * 0.08})`;
  context.shadowBlur = radius * 0.16;
  context.shadowColor = `rgba(90, 183, 172, ${0.2 + glow * 0.18})`;
  context.stroke();

  buildSmoothPath(context, points);
  context.lineWidth = radius * 0.065;
  const rim = context.createLinearGradient(centerX - radius, centerY - radius, centerX + radius, centerY + radius);
  rim.addColorStop(0, `rgba(255, 248, 217, ${0.34 + glow * 0.18})`);
  rim.addColorStop(0.22, `rgba(255, 183, 64, ${0.18 + glow * 0.1})`);
  rim.addColorStop(0.46, `rgba(32, 116, 185, ${0.18 + glow * 0.12})`);
  rim.addColorStop(0.74, `rgba(255, 255, 246, ${0.22 + glow * 0.12})`);
  rim.addColorStop(1, `rgba(86, 220, 182, ${0.14 + glow * 0.1})`);
  context.strokeStyle = rim;
  context.shadowBlur = radius * 0.08;
  context.shadowColor = `rgba(255, 240, 185, ${0.24 + glow * 0.16})`;
  context.stroke();

  context.globalCompositeOperation = 'lighter';
  context.lineCap = 'round';
  context.lineWidth = radius * 0.03;
  context.strokeStyle = `rgba(255, 255, 245, ${0.22 + glow * 0.16})`;
  context.shadowBlur = radius * 0.08;
  context.shadowColor = `rgba(255, 255, 220, ${0.26 + glow * 0.18})`;
  context.beginPath();
  context.moveTo(centerX - radius * 0.72, centerY - radius * 0.54);
  context.bezierCurveTo(
    centerX - radius * 0.98,
    centerY - radius * 0.2,
    centerX - radius * 0.88,
    centerY + radius * 0.38,
    centerX - radius * 0.58,
    centerY + radius * 0.72
  );
  context.stroke();

  context.beginPath();
  context.moveTo(centerX + radius * 0.7, centerY - radius * 0.52);
  context.bezierCurveTo(
    centerX + radius * 0.98,
    centerY - radius * 0.14,
    centerX + radius * 0.9,
    centerY + radius * 0.28,
    centerX + radius * 0.72,
    centerY + radius * 0.52
  );
  context.stroke();

  context.restore();
}
