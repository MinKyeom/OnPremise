"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "../../providers/ThemeProvider";
import "./InkTrail.css";

const MAX_DROPS = 420;

function spawnDrop(list, x, y, opts) {
  list.push({
    x,
    y,
    vx: opts.vx || 0,
    vy: opts.vy || 0,
    r: opts.r,
    grow: opts.grow || 0,
    life: opts.life ?? 1,
    decay: opts.decay,
  });
  if (list.length > MAX_DROPS) list.splice(0, list.length - MAX_DROPS);
}

function paintDrop(ctx, drop, rgb) {
  const alpha = Math.max(drop.life, 0);
  if (alpha <= 0.01) return;
  const radius = Math.max(drop.r, 0.5);
  const gradient = ctx.createRadialGradient(drop.x, drop.y, 0, drop.x, drop.y, radius);
  gradient.addColorStop(0, `rgba(${rgb}, ${alpha * 0.55})`);
  gradient.addColorStop(0.42, `rgba(${rgb}, ${alpha * 0.22})`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(drop.x, drop.y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export default function InkTrail() {
  const canvasRef = useRef(null);
  const { isDarkMode } = useTheme();
  const darkRef = useRef(isDarkMode);
  darkRef.current = isDarkMode;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return undefined;

    const ctx = canvas.getContext("2d");
    const drops = [];
    let frame = 0;
    let running = true;
    const pointer = { x: -999, y: -999, px: -999, py: -999, down: false };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const trail = (x, y, px, py) => {
      const dx = x - px;
      const dy = y - py;
      const dist = Math.hypot(dx, dy);
      if (dist < 1.5) return;
      const steps = Math.min(10, Math.ceil(dist / 8));
      const speed = Math.min(dist, 48);
      const thick = Math.max(7, 22 - speed * 0.28);
      for (let i = 0; i < steps; i += 1) {
        const t = (i + 1) / steps;
        const jx = (Math.random() - 0.5) * 6;
        const jy = (Math.random() - 0.5) * 6;
        spawnDrop(drops, px + dx * t + jx, py + dy * t + jy, {
          r: thick * (0.55 + Math.random() * 0.7),
          decay: 0.008 + Math.random() * 0.01,
        });
        if (Math.random() < 0.35) {
          spawnDrop(drops, px + dx * t + jx * 3, py + dy * t + jy * 3, {
            r: thick * (0.25 + Math.random() * 0.45),
            decay: 0.014 + Math.random() * 0.016,
            life: 0.7,
          });
        }
      }
    };

    const splash = (x, y) => {
      spawnDrop(drops, x, y, { r: 18, grow: 1.6, decay: 0.012, life: 1 });
      spawnDrop(drops, x, y, { r: 8, grow: 2.8, decay: 0.009, life: 0.9 });
      const count = 16 + Math.floor(Math.random() * 8);
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const force = 0.6 + Math.random() * 2.4;
        spawnDrop(drops, x, y, {
          vx: Math.cos(angle) * force,
          vy: Math.sin(angle) * force,
          r: 4 + Math.random() * 14,
          grow: 0.25 + Math.random() * 0.85,
          decay: 0.01 + Math.random() * 0.018,
          life: 0.75 + Math.random() * 0.25,
        });
      }
    };

    const onMove = (event) => {
      if (event.pointerType === "touch") return;
      pointer.px = pointer.x;
      pointer.py = pointer.y;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      if (pointer.px < -100) {
        pointer.px = pointer.x;
        pointer.py = pointer.y;
        return;
      }
      trail(pointer.x, pointer.y, pointer.px, pointer.py);
    };

    const onDown = (event) => {
      if (event.pointerType === "touch") return;
      if (event.button != null && event.button !== 0) return;
      splash(event.clientX, event.clientY);
    };

    const tick = () => {
      if (!running) return;
      frame = window.requestAnimationFrame(tick);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const rgb = darkRef.current ? "255,255,255" : "0,0,0";
      for (let i = drops.length - 1; i >= 0; i -= 1) {
        const drop = drops[i];
        drop.x += drop.vx;
        drop.y += drop.vy;
        drop.vx *= 0.96;
        drop.vy *= 0.96;
        drop.r += drop.grow;
        drop.grow *= 0.94;
        drop.life -= drop.decay;
        if (drop.life <= 0) {
          drops.splice(i, 1);
          continue;
        }
        paintDrop(ctx, drop, rgb);
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("resize", resize);
    frame = window.requestAnimationFrame(tick);

    return () => {
      running = false;
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="ink-trail" aria-hidden="true" />;
}
