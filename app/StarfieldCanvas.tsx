"use client";

import { useEffect, useRef } from "react";

interface Star {
  x: number;
  y: number;
  r: number;
  baseAlpha: number;
  color: string;
  phase: number;
  speed: number;
  bright: boolean;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STAR_PALETTE = [
  "#cddfff", // B/A blue-white
  "#e6efff", // A/F cool white
  "#f8f7f2", // G crisp white
  "#ffe8c2", // K warm gold
  "#ffd1a3", // M soft amber
];

export function StarfieldCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rand = mulberry32(20260722);

    const stars: Star[] = [];
    // Background field stars
    for (let i = 0; i < 310; i++) {
      const isCluster = i < 110;
      let x = rand();
      let y = rand();
      // Subtle diagonal Milky Way band concentration
      if (isCluster) {
        const t = rand();
        const spread = (rand() - 0.5) * 0.28 + (rand() - 0.5) * 0.14;
        x = t;
        y = Math.max(0, Math.min(1, 0.78 - t * 0.55 + spread));
      }
      const mag = rand();
      const bright = mag > 0.945;
      const r = bright ? 1.35 + rand() * 0.85 : 0.45 + Math.pow(mag, 2.6) * 1.15;
      stars.push({
        x,
        y,
        r,
        baseAlpha: bright ? 0.72 + rand() * 0.25 : 0.16 + Math.pow(mag, 1.8) * 0.55,
        color: STAR_PALETTE[Math.floor(rand() * STAR_PALETTE.length)],
        phase: rand() * Math.PI * 2,
        speed: 0.45 + rand() * 1.4,
        bright,
      });
    }

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    let rafId = 0;
    const render = (now: number) => {
      const t = now * 0.001;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Deep space subtle cosmic dust / Milky Way luminosity (very dark & refined)
      ctx.save();
      const mw = ctx.createLinearGradient(0, height * 0.9, width, height * 0.12);
      mw.addColorStop(0, "rgba(22, 36, 72, 0)");
      mw.addColorStop(0.28, "rgba(38, 62, 118, 0.08)");
      mw.addColorStop(0.52, "rgba(68, 92, 152, 0.10)");
      mw.addColorStop(0.76, "rgba(42, 54, 102, 0.06)");
      mw.addColorStop(1, "rgba(18, 28, 56, 0)");
      ctx.fillStyle = mw;
      ctx.fillRect(0, 0, width, height);

      // Subtle warm solar ambient dust glow on the far left
      const sunDust = ctx.createRadialGradient(width * 0.08, height * 0.51, 10, width * 0.08, height * 0.51, width * 0.42);
      sunDust.addColorStop(0, "rgba(255, 158, 54, 0.13)");
      sunDust.addColorStop(0.35, "rgba(220, 110, 32, 0.045)");
      sunDust.addColorStop(1, "rgba(20, 28, 50, 0)");
      ctx.fillStyle = sunDust;
      ctx.fillRect(0, 0, width, height);

      // Subtle cool deep-space nebula wash on the right
      const coolNebula = ctx.createRadialGradient(width * 0.78, height * 0.3, 20, width * 0.78, height * 0.3, width * 0.38);
      coolNebula.addColorStop(0, "rgba(74, 128, 214, 0.065)");
      coolNebula.addColorStop(1, "rgba(6, 10, 22, 0)");
      ctx.fillStyle = coolNebula;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      // Render stars with gentle realistic scintillation
      for (const s of stars) {
        const sx = s.x * width;
        const sy = s.y * height;
        const twinkle = reducedMotion ? 1 : 0.78 + 0.22 * Math.sin(t * s.speed + s.phase);
        const alpha = s.baseAlpha * twinkle;

        if (s.bright) {
          const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, s.r * 4.4);
          halo.addColorStop(0, s.color);
          halo.addColorStop(0.28, "rgba(210, 228, 255, 0.32)");
          halo.addColorStop(1, "rgba(210, 228, 255, 0)");
          ctx.globalAlpha = alpha * 0.75;
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(sx, sy, s.r * 4.4, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="starfield-canvas" aria-hidden="true" />;
}
