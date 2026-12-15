"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "../../providers/ThemeProvider";
import "./InkTrail.css";

const MAX_INK = 360;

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

function makeBranch(angle, length, depth) {
  const segments = depth === 0 ? 9 : 5;
  const wobble = [];
  let heading = angle;
  for (let i = 0; i < segments; i += 1) {
    heading += (Math.random() - 0.5) * (depth === 0 ? 0.14 : 0.32);
    wobble.push(heading);
  }
  const twigs = [];
  if (depth === 0) {
    for (let i = 2; i < segments - 1; i += 1) {
      if (Math.random() > 0.62) continue;
      const side = Math.random() < 0.5 ? -1 : 1;
      const twigAngle = wobble[i] + side * (0.62 + Math.random() * 0.38);
      twigs.push({
        at: (i + 0.2) / segments,
        spec: makeBranch(twigAngle, length * (0.16 + Math.random() * 0.22), 1),
      });
    }
  }
  return { length, wobble, twigs };
}

function makeFrost(x, y, scale, delay) {
  const turn = Math.random() * Math.PI * 2;
  const arms = [];
  const count = 6;
  for (let i = 0; i < count; i += 1) {
    const angle = turn + (i * Math.PI) / 3 + (Math.random() - 0.5) * 0.22;
    const length = (22 + Math.random() * 34) * scale;
    if (Math.random() < 0.12) continue;
    arms.push(makeBranch(angle, length, 0));
  }
  return {
    x,
    y,
    arms,
    growth: -delay,
    speed: 0.016 + Math.random() * 0.01,
    life: 1,
    decay: 0.0045,
    bloom: (8 + Math.random() * 6) * scale,
  };
}

function strokeBranch(ctx, x, y, spec, shown, width, rgb, alpha) {
  const count = spec.wobble.length;
  const visible = shown * count;
  if (visible < 0.15) return;
  ctx.beginPath();
  ctx.moveTo(x, y);
  let cx = x;
  let cy = y;
  const segment = spec.length / count;
  const last = Math.min(count, Math.ceil(visible));
  for (let i = 0; i < last; i += 1) {
    const portion = i < visible - 1 ? 1 : Math.max(visible - i, 0);
    cx += Math.cos(spec.wobble[i]) * segment * portion;
    cy += Math.sin(spec.wobble[i]) * segment * portion;
    ctx.lineTo(cx, cy);
  }
  ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
  ctx.lineWidth = width;
  ctx.stroke();
  spec.twigs.forEach((twig) => {
    if (shown < twig.at) return;
    const twigShown = Math.min((shown - twig.at) / (1 - twig.at), 1);
    const along = twig.at * count;
    let tx = x;
    let ty = y;
    const whole = Math.floor(along);
    for (let i = 0; i < whole; i += 1) {
      tx += Math.cos(spec.wobble[i]) * segment;
      ty += Math.sin(spec.wobble[i]) * segment;
    }
    const frac = along - whole;
    if (spec.wobble[whole] != null) {
      tx += Math.cos(spec.wobble[whole]) * segment * frac;
      ty += Math.sin(spec.wobble[whole]) * segment * frac;
    }
    strokeBranch(ctx, tx, ty, twig.spec, twigShown, width * 0.65, rgb, alpha * 0.9);
  });
}

function paintFrost(ctx, frost, rgb) {
  const shown = Math.max(frost.growth, 0);
  if (shown <= 0 || frost.life <= 0.02) return;
  const alpha = frost.life * (shown < 0.15 ? shown / 0.15 : 1);
  const radius = frost.bloom * (0.35 + shown * 1.15);
  const gradient = ctx.createRadialGradient(frost.x, frost.y, 0, frost.x, frost.y, radius);
  gradient.addColorStop(0, `rgba(${rgb}, ${alpha * 0.22})`);
  gradient.addColorStop(0.45, `rgba(${rgb}, ${alpha * 0.08})`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(frost.x, frost.y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  frost.arms.forEach((arm) => {
    strokeBranch(ctx, frost.x, frost.y, arm, shown, 1.15, rgb, Math.min(alpha * 0.88, 0.9));
  });
  ctx.restore();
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
      if (frosts.length > 10) frosts.splice(0, frosts.length - 8);
      frosts.push(makeFrost(x, y, 1, 0));
      const seeds = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < seeds; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const distance = 10 + Math.random() * 18;
        frosts.push(makeFrost(
          x + Math.cos(angle) * distance,
          y + Math.sin(angle) * distance,
          0.45 + Math.random() * 0.25,
          0.12 + Math.random() * 0.2,
        ));
      }
    };

    const onMouseDown = (event) => {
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
        frost.growth += frost.speed;
        if (frost.growth > 1) frost.life -= frost.decay;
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
  }, []);

  return <canvas ref={canvasRef} className="ink-trail" aria-hidden="true" />;
}
