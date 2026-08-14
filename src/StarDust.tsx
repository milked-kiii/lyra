import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  opacity: number;
  opacityDir: number;
  hue: 'gold' | 'white' | 'teal';
}

const PARTICLE_COUNT = 45;
const BASE_OPACITY = 0.85;

function createParticle(width: number, height: number): Particle {
  const hues: Array<Particle['hue']> = ['gold', 'white', 'teal'];
  const weights = [0.45, 0.40, 0.15];
  const roll = Math.random();
  const hue = roll < weights[0] ? hues[0] : roll < weights[0] + weights[1] ? hues[1] : hues[2];

  return {
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * 0.12,
    vy: (Math.random() - 0.5) * 0.08 - 0.02,
    radius: 0.6 + Math.random() * 1.2,
    opacity: 0.08 + Math.random() * 0.25,
    opacityDir: Math.random() > 0.5 ? 1 : -1,
    hue,
  };
}

function getHueColor(hue: Particle['hue'], opacity: number): string {
  switch (hue) {
    case 'gold':
      return `rgba(212, 175, 100, ${opacity})`;
    case 'teal':
      return `rgba(100, 180, 165, ${opacity})`;
    case 'white':
    default:
      return `rgba(220, 215, 200, ${opacity})`;
  }
}

export function StarDust() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let disposed = false;
    let animFrame = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const particles: Particle[] = Array.from({ length: PARTICLE_COUNT }, () =>
      createParticle(window.innerWidth, window.innerHeight)
    );

    const draw = () => {
      if (disposed) return;

      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        // Drift
        p.x += p.vx;
        p.y += p.vy;

        // Wrap around edges with margin
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        if (p.y < -10) p.y = h + 10;
        if (p.y > h + 10) p.y = -10;

        // Gentle opacity breathing
        p.opacity += p.opacityDir * 0.0008;
        if (p.opacity > 0.35) p.opacityDir = -1;
        if (p.opacity < 0.06) p.opacityDir = 1;

        // Draw particle
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = getHueColor(p.hue, p.opacity);
        ctx.fill();

        // Subtle glow for brighter particles
        if (p.opacity > 0.18 && p.radius > 1) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 3, 0, Math.PI * 2);
          ctx.fillStyle = getHueColor(p.hue, p.opacity * 0.15);
          ctx.fill();
        }
      }

      animFrame = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      disposed = true;
      cancelAnimationFrame(animFrame);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="nebula-canvas"
      aria-hidden="true"
    />
  );
}
