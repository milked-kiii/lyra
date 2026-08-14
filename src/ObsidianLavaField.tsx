import { useEffect, useRef } from 'react';

function hash2(x: number, y: number) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

function smooth(value: number) {
  return value * value * (3 - 2 * value);
}

function valueNoise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  const x1 = a + (b - a) * fx;
  const x2 = c + (d - c) * fx;
  return x1 + (x2 - x1) * fy;
}

function fbm(x: number, y: number) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;

  for (let octave = 0; octave < 5; octave += 1) {
    value += valueNoise(x * frequency, y * frequency) * amplitude;
    frequency *= 2.04;
    amplitude *= 0.52;
  }

  return value;
}

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getObsidianLavaColor(ember: number, amberHighlight: number): [number, number, number] {
  return [
    Math.round(38 + ember * 120 + amberHighlight * 88),
    Math.round(8 + ember * 50 + amberHighlight * 96),
    Math.round(2 + ember * 12 + amberHighlight * 42)
  ];
}

export function ObsidianLavaField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const context = canvas.getContext('2d', { alpha: true });
    if (!context) return undefined;

    let disposed = false;
    let frame = 0;
    let lastRender = 0;

    const resize = () => {
      const width = Math.min(520, Math.max(260, Math.floor(window.innerWidth * 0.36)));
      const height = Math.min(340, Math.max(220, Math.floor(window.innerHeight * 0.38)));
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
    };

    const render = (timestamp: number) => {
      if (disposed) return;

      if (timestamp - lastRender < 48) {
        frame = window.requestAnimationFrame(render);
        return;
      }

      lastRender = timestamp;
      const time = timestamp * 0.000018;
      const width = canvas.width;
      const height = canvas.height;
      const image = context.createImageData(width, height);
      const data = image.data;

      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const nx = (x / width - 0.5) * 2.35;
          const ny = (y / height - 0.5) * 1.82;
          const stretch = nx * 0.52 + ny * 0.18;
          const qx = fbm(nx * 0.92 + time * 1.7, ny * 1.22 - time * 0.7);
          const qy = fbm(nx * 1.08 - time * 1.1 + 9.4, ny * 0.9 + time * 0.9 + 3.1);
          const flowX = nx * 1.45 + qx * 2.7 + stretch * 0.7 + time * 2.1;
          const flowY = ny * 2.18 + qy * 2.2 - time * 1.35;
          const stream = fbm(flowX, flowY);
          const ridge = 1 - Math.abs(stream * 2 - 1);
          const vein = fbm(flowX * 1.8 + ridge * 0.7, flowY * 1.32 - qx * 0.8);
          const radius = Math.sqrt(nx * nx * 0.62 + ny * ny * 0.92);
          const fieldMask = 1 - smoothstep(0.32, 1.16, radius);
          const lava = smoothstep(0.74, 0.98, ridge * 0.9 + vein * 0.34) * fieldMask;
          const ember = Math.pow(lava, 1.34);
          const amberHighlight = smoothstep(0.42, 0.86, vein * 0.72 + ridge * 0.28) * ember;
          const index = (y * width + x) * 4;
          const [red, green, blue] = getObsidianLavaColor(ember, amberHighlight);

          data[index] = red;
          data[index + 1] = green;
          data[index + 2] = blue;
          data[index + 3] = ember * 174;
        }
      }

      context.putImageData(image, 0, 0);
      frame = window.requestAnimationFrame(render);
    };

    resize();
    window.addEventListener('resize', resize);
    frame = window.requestAnimationFrame(render);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="obsidian-lava-canvas" aria-hidden="true" />;
}
