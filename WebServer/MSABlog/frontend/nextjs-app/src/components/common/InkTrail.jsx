"use client";

import { useEffect, useState, useRef } from "react";
import { useTheme } from "../../providers/ThemeProvider";
import "./InkTrail.css";

const MAX_INK = 360;
const STORAGE_KEY = "inkTrailEnabled";

function isToggleTarget(event) {
  const node = event.target;
  return node instanceof Element && Boolean(node.closest(".ink-trail-toggle"));
}

function spawnInk(list, x, y, radius) {
  list.push({
    x,
    y,
    r: radius,
    life: 1,
    decay: 0.012 + Math.random() * 0.01,
  });
  if (list.length > MAX_INK) list.splice(0, list.length - MAX_INK);
}

function paintInk(ctx, drop, rgb) {
  const alpha = Math.max(drop.life, 0);
  if (alpha <= 0.01) return;
  const radius = Math.max(drop.r, 0.4);
  const gradient = ctx.createRadialGradient(drop.x, drop.y, 0, drop.x, drop.y, radius);
  gradient.addColorStop(0, `rgba(${rgb}, ${alpha * 0.58})`);
  gradient.addColorStop(0.6, `rgba(${rgb}, ${alpha * 0.14})`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(drop.x, drop.y, radius, 0, Math.PI * 2);
  ctx.fill();
}

const CRYSTAL_PATTERNS = [
  [
    { at: 0.36, len: 0.24 },
    { at: 0.56, len: 0.16 },
    { at: 0.74, len: 0.1 },
  ],
  [
    { at: 0.32, len: 0.2 },
    { at: 0.5, len: 0.14 },
    { at: 0.66, len: 0.1 },
  ],
  [
    { at: 0.42, len: 0.2 },
    { at: 0.64, len: 0.12 },
  ],
];

function makeFrost(x, y) {
  const arm = 14 + Math.random() * 2;
  return {
    x,
    y,
    turn: Math.random() * Math.PI * 2,
    arm,
    branches: CRYSTAL_PATTERNS[Math.floor(Math.random() * CRYSTAL_PATTERNS.length)],
    growth: 0,
    speed: 0.011,
    life: 1,
    decay: 0.0032,
    bloom: arm * 0.26,
  };
}

function taperedLine(ctx, x, y, angle, length, width, rgb, alpha) {
  if (length < 0.6) return;
  const steps = 4;
  let cx = x;
  let cy = y;
  let stroke = width;
  for (let i = 0; i < steps; i += 1) {
    const nx = x + Math.cos(angle) * length * ((i + 1) / steps);
    const ny = y + Math.sin(angle) * length * ((i + 1) / steps);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(nx, ny);
    ctx.lineWidth = stroke;
    ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
    ctx.stroke();
    cx = nx;
    cy = ny;
    stroke *= 0.93;
  }
}

function paintCrystal(ctx, frost, shown, scale, width, rgb, alpha) {
  const length = frost.arm * scale * shown;
  if (length < 1 || alpha <= 0.02) return;
  for (let i = 0; i < 6; i += 1) {
    const angle = frost.turn + (i * Math.PI) / 3;
    taperedLine(ctx, frost.x, frost.y, angle, length, width, rgb, alpha);
    frost.branches.forEach((branch) => {
      if (shown < branch.at) return;
      const grown = Math.min((shown - branch.at) / (1 - branch.at), 1);
      const bx = frost.x + Math.cos(angle) * frost.arm * scale * branch.at;
      const by = frost.y + Math.sin(angle) * frost.arm * scale * branch.at;
      const twig = frost.arm * scale * branch.len * grown;
      taperedLine(ctx, bx, by, angle + Math.PI / 3, twig, width * 0.78, rgb, alpha * 0.92);
      taperedLine(ctx, bx, by, angle - Math.PI / 3, twig, width * 0.78, rgb, alpha * 0.92);
    });
  }
}

function paintFrost(ctx, frost, rgb) {
  const shown = Math.max(frost.growth, 0);
  if (shown <= 0 || frost.life <= 0.02) return;
  const alpha = frost.life * Math.min(shown / 0.2, 1);
  const radius = frost.bloom * (0.25 + shown * 0.9);
  const gradient = ctx.createRadialGradient(frost.x, frost.y, 0, frost.x, frost.y, radius);
  gradient.addColorStop(0, `rgba(${rgb}, ${alpha * 0.16})`);
  gradient.addColorStop(0.55, `rgba(${rgb}, ${alpha * 0.05})`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(frost.x, frost.y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const echo = Math.max(shown - 0.12, 0);
  paintCrystal(ctx, frost, echo, 1, 1.85, rgb, alpha * 0.22);
  paintCrystal(ctx, frost, shown, 1, 2.35, rgb, Math.min(alpha * 0.92, 0.94));
  ctx.restore();
}

export default function InkTrail() {
  const canvasRef = useRef(null);
  const { isDarkMode } = useTheme();
  const darkRef = useRef(isDarkMode);
  darkRef.current = isDarkMode;
  const [enabled, setEnabled] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.localStorage.getItem(STORAGE_KEY) !== "off";
  });

  useEffect(() => {
    if (!enabled) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return undefined;

    const ctx = canvas.getContext("2d");
    const inks = [];
    const frosts = [];
    let frame = 0;
    let running = true;
    const fingers = new Map();
    let mouse = null;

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
      if (dist < 0.8) return;
      const steps = Math.min(32, Math.max(1, Math.ceil(dist / 2.8)));
      const speed = Math.min(dist, 48);
      const thick = Math.max(1.2, 3.1 - speed * 0.03);
      for (let i = 1; i <= steps; i += 1) {
        const t = i / steps;
        spawnInk(
          inks,
          px + dx * t + (Math.random() - 0.5) * 0.8,
          py + dy * t + (Math.random() - 0.5) * 0.8,
          thick * (0.72 + Math.random() * 0.28),
        );
      }
    };

    const frostAt = (x, y) => {
      if (frosts.length > 6) frosts.splice(0, frosts.length - 4);
      frosts.push(makeFrost(x, y));
    };

    const onMouseDown = (event) => {
      if (isToggleTarget(event)) return;
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      if (event.button !== 0) return;
      mouse = { x: event.clientX, y: event.clientY };
      frostAt(event.clientX, event.clientY);
    };

    const onMouseMove = (event) => {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      const next = { x: event.clientX, y: event.clientY };
      if (mouse) trail(next.x, next.y, mouse.x, mouse.y);
      mouse = next;
    };

    const onTouchStart = (event) => {
      if (isToggleTarget(event)) return;
      Array.from(event.changedTouches).forEach((touch) => {
        fingers.set(touch.identifier, { x: touch.clientX, y: touch.clientY });
        frostAt(touch.clientX, touch.clientY);
      });
    };

    const onTouchMove = (event) => {
      Array.from(event.touches).forEach((touch) => {
        const next = { x: touch.clientX, y: touch.clientY };
        const prev = fingers.get(touch.identifier);
        if (prev) trail(next.x, next.y, prev.x, prev.y);
        fingers.set(touch.identifier, next);
      });
    };

    const onTouchEnd = (event) => {
      Array.from(event.changedTouches).forEach((touch) => {
        fingers.delete(touch.identifier);
      });
    };

    const tick = () => {
      if (!running) return;
      frame = window.requestAnimationFrame(tick);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const rgb = darkRef.current ? "255,255,255" : "0,0,0";
      for (let i = frosts.length - 1; i >= 0; i -= 1) {
        const frost = frosts[i];
        frost.growth = Math.min(frost.growth + frost.speed, 1);
        if (frost.growth >= 1) frost.life -= frost.decay;
        if (frost.life <= 0) {
          frosts.splice(i, 1);
          continue;
        }
        paintFrost(ctx, frost, rgb);
      }
      for (let i = inks.length - 1; i >= 0; i -= 1) {
        const drop = inks[i];
        drop.life -= drop.decay;
        if (drop.life <= 0) {
          inks.splice(i, 1);
          continue;
        }
        paintInk(ctx, drop, rgb);
      }
    };

    const listen = { passive: true, capture: true };
    window.addEventListener("pointerdown", onMouseDown, listen);
    window.addEventListener("pointermove", onMouseMove, listen);
    window.addEventListener("touchstart", onTouchStart, listen);
    window.addEventListener("touchmove", onTouchMove, listen);
    window.addEventListener("touchend", onTouchEnd, listen);
    window.addEventListener("touchcancel", onTouchEnd, listen);
    window.addEventListener("resize", resize);
    frame = window.requestAnimationFrame(tick);

    return () => {
      running = false;
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pointerdown", onMouseDown, listen);
      window.removeEventListener("pointermove", onMouseMove, listen);
      window.removeEventListener("touchstart", onTouchStart, listen);
      window.removeEventListener("touchmove", onTouchMove, listen);
      window.removeEventListener("touchend", onTouchEnd, listen);
      window.removeEventListener("touchcancel", onTouchEnd, listen);
      window.removeEventListener("resize", resize);
    };
  }, [enabled]);

  const toggle = () => {
    setEnabled((prev) => {
      const next = !prev;
      window.localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
      return next;
    });
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        className={enabled ? "ink-trail" : "ink-trail is-off"}
        aria-hidden="true"
      />
      <button
        type="button"
        className={`ink-trail-toggle${enabled ? " is-on" : ""}${isDarkMode ? " is-dark" : " is-light"}`}
        aria-pressed={enabled}
        aria-label={enabled ? "Effect On" : "Effect Off"}
        onClick={toggle}
      >
        {enabled ? <span>Effect On</span> : <span>Effect Off</span>}
      </button>
    </>
  );
}
