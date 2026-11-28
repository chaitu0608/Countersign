import type { ProofStep } from "./types";

/** Canonical JSON matching the server: keys sorted, no whitespace, non-ASCII kept as UTF-8. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v !== null && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}

function hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function fromHex(h: string): Uint8Array {
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16);
  return out;
}
async function sha(bytes: Uint8Array): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", bytes));
}

/** Leaf = SHA-256(0x00 || canonical(leaf_data)); node = SHA-256(0x01 || left || right). */
export async function leafHash(data: Record<string, string>): Promise<string> {
  const body = new TextEncoder().encode(canonical(data));
  const buf = new Uint8Array(body.length + 1);
  buf[0] = 0; buf.set(body, 1);
  return sha(buf);
}
export async function foldProof(leaf: string, proof: ProofStep[]): Promise<string> {
  let h = leaf;
  for (const step of proof) {
    const [l, r] = step.position === "left" ? [step.hash, h] : [h, step.hash];
    const buf = new Uint8Array(65);
    buf[0] = 1; buf.set(fromHex(l), 1); buf.set(fromHex(r), 33);
    h = await sha(buf);
  }
  return h;
}
