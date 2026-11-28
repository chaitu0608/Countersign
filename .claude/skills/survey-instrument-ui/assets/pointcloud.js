// Survey-instrument point cloud. Own implementation, Canvas 2D, no dependencies.
// mountPointCloud(canvas, { points = 9000, accentShare = 0.04, speed = 0.00012 }) -> { destroy }
export function mountPointCloud(canvas, opts = {}) {
  const { points = 9000, accentShare = 0.04, speed = 0.00012 } = opts;
  const ctx = canvas.getContext("2d");
  const boxes = [[-1.2, 0, -0.7, 2.4, 0.9, 1.4], [-0.5, 0.9, -0.4, 1.4, 0.7, 0.8], [0.6, 0, 0.4, 0.5, 1.4, 0.4]];
  const area = boxes.map(([, , , w, h, d]) => 2 * (w * h + w * d + h * d));
  const total = area.reduce((a, b) => a + b, 0);
  const pts = new Float32Array(points * 4);
  for (let i = 0; i < points; i++) {
    let r = Math.random() * total, k = 0;
    while (r > area[k]) r -= area[k++];
    const [x, y, z, w, h, d] = boxes[k];
    const face = Math.floor(Math.random() * 6), u = Math.random(), v = Math.random();
    const p = [[x + u * w, y + v * h, z], [x + u * w, y + v * h, z + d], [x, y + u * h, z + v * d],
      [x + w, y + u * h, z + v * d], [x + u * w, y, z + v * d], [x + u * w, y + h, z + v * d]][face];
    const jitter = () => (Math.random() - 0.5) * 0.02;
    pts.set([p[0] + jitter(), p[1] + jitter(), p[2] + jitter(), Math.random() < accentShare ? 1 : 0], i * 4);
  }
  let yaw = 0.6, pitch = 0.42, raf = 0, drag = null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const resize = () => { canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr; };
  const draw = () => {
    const W = canvas.width, H = canvas.height, f = Math.min(W, H) * 0.9;
    ctx.fillStyle = "#0A0908"; ctx.fillRect(0, 0, W, H);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    for (let i = 0; i < points; i++) {
      const x = pts[i * 4], y = pts[i * 4 + 1] - 0.6, z = pts[i * 4 + 2];
      const x1 = x * cy - z * sy, z1 = x * sy + z * cy;
      const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp + 4.2;
      const s = f / z2, px = W / 2 + x1 * s, py = H / 2 - y2 * s;
      const a = Math.max(0.15, Math.min(0.9, 1.6 - z2 * 0.28));
      ctx.fillStyle = pts[i * 4 + 3] ? `rgba(134,182,240,${a})` : `rgba(236,230,216,${a})`;
      ctx.fillRect(px, py, dpr, dpr);
    }
  };
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tick = () => { if (!drag && !reduce) yaw += speed * 16; draw(); raf = requestAnimationFrame(tick); };
  const down = (e) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; };
  const move = (e) => { if (!drag) return; yaw = drag.yaw + (e.clientX - drag.x) * 0.006; pitch = Math.max(0.05, Math.min(1.2, drag.pitch + (e.clientY - drag.y) * 0.004)); };
  const up = () => { drag = null; };
  canvas.addEventListener("pointerdown", down); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  window.addEventListener("resize", resize); resize(); tick();
  return { destroy() { cancelAnimationFrame(raf); canvas.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("resize", resize); } };
}
