"use client";
import { useEffect, useRef } from "react";

export interface CloudPoint { day: number; logAmount: number; lane: number; accent: boolean }

/** Orbiting point cloud of a real ledger: x = day, y = log amount, z = category lane; accent = circular transfers.
 *  Canvas 2D, no dependencies. Each transaction is drawn as a small cluster so the shape reads at any zoom. */
export function LedgerCloud({ points, lanes }: { points: CloudPoint[]; lanes: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const maxDay = Math.max(1, ...points.map((p) => p.day));
    const minA = Math.min(...points.map((p) => p.logAmount));
    const maxA = Math.max(minA + 1, ...points.map((p) => p.logAmount));
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const per = points.length > 1200 ? 6 : 14;
    const cloud: number[] = [];
    for (const p of points) {
      const x = (p.day / maxDay) * 3 - 1.5, y = ((p.logAmount - minA) / (maxA - minA)) * 1.5, z = (p.lane / Math.max(1, lanes - 1)) * 1.6 - 0.8;
      for (let k = 0; k < per; k++) cloud.push(x + (rnd() - 0.5) * 0.05, y + (rnd() - 0.5) * 0.05, z + (rnd() - 0.5) * 0.12, p.accent ? 1 : 0);
    }
    const n = cloud.length / 4;
    let yaw = 0.75, pitch = 0.38, raf = 0;
    let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => { canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr; };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const project = (x: number, y: number, z: number, W: number, H: number) => {
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const x1 = x * cy - z * sy, z1 = x * sy + z * cy;
      const y2 = (y - 0.6) * cp - z1 * sp, z2 = (y - 0.6) * sp + z1 * cp + 4.4;
      const s = (Math.min(W, H) * 1.05) / z2;
      return [W / 2 + x1 * s, H / 2 - y2 * s, z2] as const;
    };
    const draw = () => {
      const W = canvas.width, H = canvas.height;
      ctx.fillStyle = "#0A0908";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(236,230,216,0.07)";
      ctx.lineWidth = dpr;
      for (let i = 0; i <= 12; i++) { // floor grid
        const t = -1.6 + (3.2 * i) / 12;
        const a = project(t, 0, -1.0, W, H), b = project(t, 0, 1.0, W, H);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
      for (let i = 0; i <= 6; i++) {
        const t = -1.0 + (2 * i) / 6;
        const a = project(-1.6, 0, t, W, H), b = project(1.6, 0, t, W, H);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
      for (let i = 0; i < n; i++) {
        const [px, py, z] = project(cloud[i * 4], cloud[i * 4 + 1], cloud[i * 4 + 2], W, H);
        const a = Math.max(0.42, Math.min(0.95, 1.9 - z * 0.25));
        ctx.fillStyle = cloud[i * 4 + 3] ? `rgba(134,182,240,${a})` : `rgba(236,230,216,${a * 0.85})`;
        { const sz = dpr * (cloud[i * 4 + 3] ? 1.9 : 1.4); ctx.fillRect(px, py, sz, sz); }
      }
    };
    const tick = () => { if (!drag && !reduce) yaw += 0.0016; draw(); raf = requestAnimationFrame(tick); };
    const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; };
    const move = (e: PointerEvent) => { if (!drag) return; yaw = drag.yaw + (e.clientX - drag.x) * 0.006; pitch = Math.max(0.05, Math.min(1.2, drag.pitch + (e.clientY - drag.y) * 0.004)); };
    const up = () => { drag = null; };
    canvas.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("resize", resize);
    resize(); tick();
    return () => { cancelAnimationFrame(raf); canvas.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("resize", resize); };
  }, [points, lanes]);
  return <canvas ref={ref} className="h-full w-full cursor-grab touch-none active:cursor-grabbing" aria-label="Point cloud of the ledger: days by amount by category" data-testid="ledger-cloud" />;
}
