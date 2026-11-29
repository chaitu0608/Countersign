"use client";
// Point-cloud figure in the Norrvik "cf-stage" style: a real (synthetic) ledger drawn as points, orbit by drag or arrows,
// a crosshair cursor, a sweeping scan plane, and flag pills anchored to points. Four modes tell the Countersign story.
import { useEffect, useRef } from "react";
import type { Category } from "@/lib/types";

export type SceneMode = 0 | 1 | 2 | 3; // 0 read, 1 separate, 2 obligations, 3 seal
export interface ScenePoint { ts: string; amt: number; cat: Category }
export interface SceneFlag { id: string; text: string; pick: (p: ScenePoint, i: number) => boolean; modes: SceneMode[]; side?: "left" | "right" }

const LANES: Category[] = ["OPERATING_REVENUE", "SUPPLIER_COGS", "PROPRIETOR_PERSONAL_DRAWING", "INFORMAL_EMI_OBLIGATION", "STATUTORY_TAX_GST", "CIRCULAR_SELF_TRANSFER"];
const OBLIGATIONS = new Set<Category>(["INFORMAL_EMI_OBLIGATION", "PROPRIETOR_PERSONAL_DRAWING", "STATUTORY_TAX_GST"]);
const INK = [236, 230, 216], POINT = [216, 210, 196], SIGNAL = [134, 182, 240];

export function motionPaused(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "paused";
}

export function LedgerScene({ points, mode, flags = [], interactive = true, scanPlane = true, onYaw }: {
  points: ScenePoint[]; mode: SceneMode; flags?: SceneFlag[]; interactive?: boolean; scanPlane?: boolean; onYaw?: (yaw: number, pitch: number, scan: number) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const cross = useRef<HTMLDivElement>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const onYawRef = useRef(onYaw);
  onYawRef.current = onYaw;

  useEffect(() => {
    const st = stage.current, cv = canvas.current, lb = labels.current;
    const ctx = cv?.getContext("2d");
    if (!st || !cv || !lb || !ctx || points.length === 0) return;
    const base = points.length;
    const PER = base > 1500 ? 4 : base > 600 ? 9 : 16; // sub-points per transaction so the shape reads
    const n = base * PER;
    const src = (i: number) => Math.floor(i / PER);
    const t0 = new Date(points[0].ts).getTime();
    const days0 = points.map((p) => (new Date(p.ts).getTime() - t0) / 86_400_000);
    const maxDay = Math.max(1, ...days0);
    const logs0 = points.map((p) => Math.log10(Math.max(1, p.amt)));
    const minA = Math.min(...logs0), maxA = Math.max(minA + 1, ...logs0);
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // Layout A: day x log-amount x category lane. Layout B (seal): a lattice of leaves, one column per month.
    const A = new Float32Array(n * 3), B = new Float32Array(n * 3), P = new Float32Array(n * 3);
    const monthIdx0 = points.map((p) => { const d = new Date(p.ts); return d.getUTCFullYear() * 12 + d.getUTCMonth(); });
    const monthIdx = (i: number) => monthIdx0[src(i)];
    const m0 = Math.min(...monthIdx0), months = Math.max(...monthIdx0) - m0 + 1;
    const stack: number[] = new Array(months).fill(0);
    const perCol = Math.ceil(n / months / 4) + 1;
    for (let i = 0; i < n; i++) {
      const j = src(i), lane = Math.max(0, LANES.indexOf(points[j].cat));
      A[i * 3] = (days0[j] / maxDay) * 3 - 1.5 + (rnd() - 0.5) * 0.045;
      A[i * 3 + 1] = ((logs0[j] - minA) / (maxA - minA)) * 1.4 + (rnd() - 0.5) * 0.05;
      A[i * 3 + 2] = (lane / (LANES.length - 1)) * 1.6 - 0.8 + (rnd() - 0.5) * 0.16;
      const col = monthIdx(i) - m0, k = stack[col]++;
      B[i * 3] = (col / Math.max(1, months - 1)) * 3 - 1.5;
      B[i * 3] += ((Math.floor(k / perCol) % 4) - 1.5) * 0.035;
      B[i * 3 + 1] = ((k % perCol) / perCol) * 1.5 + 0.02;
      B[i * 3 + 2] = ((Math.floor(k / perCol) % 4) / 3) * 0.5 - 0.25;
    }
    P.set(A);
    // Flags as DOM nodes (cf-flag markup from the template stylesheet)
    lb.innerHTML = "";
    const flagEls = flags.map((f) => {
      const j = points.findIndex(f.pick), idx = j < 0 ? -1 : j * PER;
      const el = document.createElement("div");
      el.className = "cf-flag is-hidden";
      el.dataset.side = f.side ?? "right";
      el.innerHTML = `<span class="cf-flag__marker"></span><span class="cf-flag__leader"></span><span class="cf-flag__pill"><span class="cf-flag__id">${f.id}</span> ${f.text}</span>`;
      lb.appendChild(el);
      return { f, idx, el };
    });

    let yaw = 0.62, pitch = 0.34, vyaw = 0, raf = 0, last = performance.now(), scan = 0, morph = 0, W = 0, H = 0;
    let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => { W = st.clientWidth; H = st.clientHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = `${W}px`; cv.style.height = `${H}px`; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(st);
    const project = (x: number, y: number, z: number): [number, number, number] => {
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const x1 = x * cy - z * sy, z1 = x * sy + z * cy;
      const y1 = (y - 0.7) * cp - z1 * sp, z2 = (y - 0.7) * sp + z1 * cp;
      const f = Math.min(W * (W > 900 ? 0.6 : 1), H * 1.4) * 0.36, persp = 4.5 / (4.5 + z2);
      const ox = W > 900 ? W * 0.64 : W * 0.5;
      return [ox + x1 * f * persp, H * 0.56 - y1 * f * persp, z2];
    };
    const color = (i: number, m: SceneMode, revealed: boolean): [number[], number] => {
      const c = points[src(i)].cat;
      if (m === 0) return [POINT, revealed ? 0.78 : 0.12];
      if (m === 1) return c === "CIRCULAR_SELF_TRANSFER" ? [SIGNAL, 0.95] : [INK, c === "OPERATING_REVENUE" ? 0.75 : 0.38];
      if (m === 2) return OBLIGATIONS.has(c) ? [SIGNAL, 0.95] : [INK, 0.16];
      return [c === "CIRCULAR_SELF_TRANSFER" ? SIGNAL : INK, 0.62];
    };
    const frame = (now: number) => {
      const dt = Math.min(64, now - last); last = now;
      const paused = motionPaused();
      const m = modeRef.current;
      if (!drag && !paused) { yaw += 0.00006 * dt + vyaw; vyaw *= 0.94; }
      scan = paused || !scanPlane ? 1 : (m === 0 ? Math.min(1, scan + dt / 4200) : 1);
      const target = m === 3 ? 1 : 0;
      morph += (target - morph) * (paused ? 1 : Math.min(1, dt / 520));
      for (let i = 0; i < n * 3; i++) P[i] = A[i] + (B[i] - A[i]) * morph;
      ctx.clearRect(0, 0, W, H);
      // ground grid
      ctx.strokeStyle = "rgba(236,230,216,0.07)"; ctx.lineWidth = 1;
      for (let g = 0; g <= 12; g++) {
        const t = -1.5 + (3 * g) / 12;
        let a = project(t, 0, -0.95), b = project(t, 0, 0.95); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        if (g <= 6) { const u = -0.95 + (1.9 * g) / 6; a = project(-1.5, 0, u); b = project(1.5, 0, u); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      }
      const planeX = -1.5 + scan * 3;
      for (let i = 0; i < n; i++) {
        const [px, py, z] = project(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
        const [rgb, a0] = color(i, m, P[i * 3] <= planeX);
        const a = a0 * Math.max(0.35, Math.min(1, 1.25 - z * 0.25));
        const s = rgb === SIGNAL ? 1.9 : 1.4;
        ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
        ctx.fillRect(px - s / 2, py - s / 2, s, s);
      }
      if (m === 0 && scan < 1) { // scan plane
        const a = project(planeX, 0, -0.95), b = project(planeX, 0, 0.95), c = project(planeX, 1.6, 0.95), d = project(planeX, 1.6, -0.95);
        ctx.fillStyle = "rgba(134,182,240,0.045)"; ctx.strokeStyle = "rgba(134,182,240,0.5)";
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      for (const fl of flagEls) {
        if (fl.idx < 0) continue;
        const show = fl.f.modes.includes(m);
        const [x, y] = project(P[fl.idx * 3], P[fl.idx * 3 + 1], P[fl.idx * 3 + 2]);
        fl.el.style.transform = `translate(${x}px, ${y}px)`;
        fl.el.classList.toggle("is-hidden", !show);
        fl.el.classList.toggle("is-in", show);
      }
      onYawRef.current?.(yaw, pitch, scan);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const down = (e: PointerEvent) => { if (!interactive) return; drag = { x: e.clientX, y: e.clientY, yaw, pitch }; st.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      const r = st.getBoundingClientRect();
      if (cross.current) { cross.current.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px)`; cross.current.classList.add("is-on"); }
      if (!drag) return;
      yaw = drag.yaw + (e.clientX - drag.x) * 0.006;
      pitch = Math.max(0.05, Math.min(1.1, drag.pitch + (e.clientY - drag.y) * 0.004));
    };
    const up = () => { drag = null; };
    const leave = () => cross.current?.classList.remove("is-on");
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") vyaw -= 0.02; else if (e.key === "ArrowRight") vyaw += 0.02;
      else if (e.key === "ArrowUp") pitch = Math.max(0.05, pitch - 0.05); else if (e.key === "ArrowDown") pitch = Math.min(1.1, pitch + 0.05);
    };
    st.addEventListener("pointerdown", down); st.addEventListener("pointermove", move); st.addEventListener("pointerup", up);
    st.addEventListener("pointerleave", leave); st.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      st.removeEventListener("pointerdown", down); st.removeEventListener("pointermove", move); st.removeEventListener("pointerup", up);
      st.removeEventListener("pointerleave", leave); st.removeEventListener("keydown", key);
    };
  }, [points, flags, interactive, scanPlane]);

  return (
    <div ref={stage} className="absolute inset-0" tabIndex={interactive ? 0 : -1} data-testid="ledger-cloud">
      <canvas ref={canvas} className="absolute inset-0" />
      <div ref={labels} className="cf-labels z-[1]" aria-hidden="true" />
      <div ref={cross} className="cf-crosshair z-[3]" aria-hidden="true"><i /><i /><i /><i /></div>
    </div>
  );
}
