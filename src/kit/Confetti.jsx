import React, { useEffect, useRef } from 'react';
import { prefersReducedMotion } from './motion.js';

const COLORS = ['#FFC93C', '#FF8A3D', '#2EC4B6', '#5B7CFF', '#8B5CF6', '#34D399', '#FF6B8B'];

/**
 * Dependency-free canvas confetti. Renders a full-screen, click-through overlay,
 * plays once per `fireKey` change, then clears itself.
 *
 *   <Confetti fireKey={n} intensity="big" />   // bump n to fire again
 *
 * intensity: small | medium | big. Does nothing when the OS asks for reduced motion.
 * The canvas is aria-hidden: it is decoration only (the message is always in text).
 */
export function Confetti({ fireKey = 0, intensity = 'medium' }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!fireKey || prefersReducedMotion()) return undefined;
    const canvas = ref.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth; const H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    const count = { small: 60, medium: 120, big: 200 }[intensity] || 120;
    const rand = (a, b) => a + Math.random() * (b - a);
    // Two cannons from the lower corners, shooting up and inwards.
    const pieces = Array.from({ length: count }, (_, i) => {
      const left = i % 2 === 0;
      const angle = (left ? rand(-80, -50) : rand(-130, -100)) * (Math.PI / 180);
      const speed = rand(9, 17);
      return {
        x: left ? W * 0.08 : W * 0.92, y: H * 0.78,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        w: rand(6, 11), h: rand(4, 7), rot: rand(0, Math.PI * 2), vr: rand(-0.3, 0.3),
        color: COLORS[(Math.random() * COLORS.length) | 0], round: Math.random() < 0.25,
        wobble: rand(0, Math.PI * 2), life: rand(110, 170),
      };
    });

    let raf; let frame = 0;
    const tick = () => {
      frame += 1;
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      pieces.forEach((p) => {
        if (frame > p.life || p.y > H + 20) return;
        alive += 1;
        p.vy += 0.34; p.vx *= 0.992; p.vy *= 0.992; // gravity + air drag
        p.x += p.vx + Math.sin((p.wobble += 0.12)) * 0.9; p.y += p.vy; p.rot += p.vr;
        ctx.globalAlpha = Math.min(1, (p.life - frame) / 30);
        ctx.fillStyle = p.color;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w / 2.2, 0, Math.PI * 2); ctx.fill(); } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (alive) raf = requestAnimationFrame(tick); else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); ctx.clearRect(0, 0, W, H); };
  }, [fireKey, intensity]);

  return <canvas ref={ref} className="confetti-canvas" aria-hidden="true" />;
}
